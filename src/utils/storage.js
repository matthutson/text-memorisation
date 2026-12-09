// Storage utility for managing texts and folders in Supabase
import { db, pb, resolveTrackUrl, POCKETBASE_URL } from './db';

// ---- Local cache helpers ----
const CACHE_PREFIX = 'cache_';
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes before background refresh

const getCache = (key) => {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const { data, timestamp } = JSON.parse(raw);
    return { data, timestamp, isStale: Date.now() - timestamp > CACHE_TTL };
  } catch {
    return null;
  }
};

const setCache = (key, data) => {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, timestamp: Date.now() }));
  } catch (e) {
    // localStorage full — clear old caches and retry once
    clearOldCaches();
    try {
      localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, timestamp: Date.now() }));
    } catch {
      // Still full, skip caching
    }
  }
};

const invalidateCache = (key) => {
  localStorage.removeItem(CACHE_PREFIX + key);
};

const clearOldCaches = () => {
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
  }
  // Remove oldest entries (by timestamp)
  const entries = keys.map(k => {
    try {
      const { timestamp } = JSON.parse(localStorage.getItem(k));
      return { key: k, timestamp };
    } catch {
      return { key: k, timestamp: 0 };
    }
  }).sort((a, b) => a.timestamp - b.timestamp);
  // Remove oldest half
  const toRemove = entries.slice(0, Math.ceil(entries.length / 2));
  toRemove.forEach(e => localStorage.removeItem(e.key));
};

// Synchronous cache getters — return cached data instantly (or null if no cache)
export const getCachedTexts = () => getCache('texts_all')?.data || null;

// ---- Tag operations ----
//
// A song has any number of tags, joined through text_tags. Installations that
// haven't run the tags migration yet fall back to reading folders as tags, so
// the app keeps working until the SQL is applied.

const mapTag = (tag) => ({
  id: tag.id,
  name: tag.name,
  createdAt: tag.created_at
});

let tagsTableMissing = false;

const isMissingTable = (error) =>
  error?.code === '42P01' || error?.code === 'PGRST205' || /does not exist/i.test(error?.message || '');

export const getCachedTags = () => getCache('tags')?.data || null;

export const getTags = async () => {
  const cached = getCache('tags');
  if (cached && !cached.isStale) return cached.data;

  const { data, error } = await db
    .from('tags')
    .select('*')
    .order('name', { ascending: true });

  if (error) {
    if (isMissingTable(error)) {
      // Before the migration: show the old folders as tags
      tagsTableMissing = true;
      const folders = await getFolders();
      return folders.filter(folder => folder.id !== 'default');
    }
    console.error('Error fetching tags:', error);
    return cached?.data || [];
  }

  const result = data.map(mapTag);
  setCache('tags', result);
  return result;
};

export const createTag = async (name) => {
  const newTag = {
    id: `tag-${Date.now()}`,
    name,
    created_at: Date.now()
  };

  const { data, error } = await db
    .from('tags')
    .insert([newTag])
    .select()
    .single();

  if (error) {
    console.error('Error creating tag:', error);
    throw error;
  }

  invalidateCache('tags');
  return mapTag(data);
};

export const updateTag = async (id, name) => {
  const { data, error } = await db
    .from('tags')
    .update({ name, updated_at: Date.now() })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating tag:', error);
    throw error;
  }

  invalidateCache('tags');
  invalidateCache('texts_all');
  return mapTag(data);
};

export const deleteTag = async (id) => {
  // Songs simply lose the tag: its links go with it
  const { error: linkError } = await db.from('text_tags').delete().eq('tag_id', id);
  if (linkError) console.error('Error clearing the tag from songs:', linkError);
  const { error } = await db.from('tags').delete().eq('id', id);

  if (error) {
    console.error('Error deleting tag:', error);
    throw error;
  }

  invalidateCache('tags');
  invalidateCache('texts_all');
};

/** Replace the whole tag set for one song */
export const setTextTags = async (textId, tagIds) => {
  const { error: deleteError } = await db
    .from('text_tags')
    .delete()
    .eq('text_id', textId);

  if (deleteError) {
    console.error('Error clearing tags:', deleteError);
    throw deleteError;
  }

  if (tagIds.length > 0) {
    const { error } = await db
      .from('text_tags')
      .insert(tagIds.map(tagId => ({ text_id: textId, tag_id: tagId })));

    if (error) {
      console.error('Error saving tags:', error);
      throw error;
    }
  }

  invalidateCache('texts_all');
  invalidateCache(`text_${textId}`);
};

/** Map of text id -> tag ids */
const getTagsByText = async () => {
  if (tagsTableMissing) return null;

  const { data, error } = await db.from('text_tags').select('text_id, tag_id');
  if (error) {
    if (isMissingTable(error)) tagsTableMissing = true;
    else console.error('Error fetching tag links:', error);
    return null;
  }

  const byText = {};
  for (const row of data) {
    (byText[row.text_id] = byText[row.text_id] || []).push(row.tag_id);
  }
  return byText;
};

// ---- Folder operations (superseded by tags, kept for the fallback) ----

const mapFolder = (folder) => ({
  id: folder.id,
  name: folder.name,
  createdAt: folder.created_at,
  updatedAt: folder.updated_at
});

export const getFolders = async () => {
  // Return cached data immediately if available
  const cached = getCache('folders');
  if (cached && !cached.isStale) return cached.data;

  const { data, error } = await db
    .from('folders')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching folders:', error);
    // Return stale cache on error
    return cached?.data || [];
  }

  const result = data.map(mapFolder);
  setCache('folders', result);
  return result;
};

// ---- Text operations ----

// A stored score's name reads as its file name, without the random tag the
// server adds to keep names unique: "Blackberry_Blossom_x1y2z3w4v5.musicxml"
// reads "Blackberry Blossom"
const scoreName = (fileName) => fileName
  .replace(/_[a-z0-9]{10}(\.[a-z]+)$/i, '$1')
  .replace(/\.(musicxml|mxl|xml)$/i, '')
  .replace(/[_]+/g, ' ')
  .trim() || 'Score';

/**
 * Every score kept for a song: the MusicXML files uploaded to it, and the one
 * score songs could hold before there could be several.
 */
const scoresOf = (text) => {
  const scores = (Array.isArray(text.notation) ? text.notation : []).map(file => ({
    id: file,
    name: scoreName(file),
    url: `${POCKETBASE_URL}/api/files/texts/${encodeURIComponent(text.id)}/${encodeURIComponent(file)}`,
    file
  }));
  if (text.music_xml) scores.unshift({ id: 'inline', name: 'Score', xml: text.music_xml });
  return scores;
};

const mapText = (text) => ({
  id: text.id,
  title: text.title,
  artist: text.artist,
  content: text.content,
  youtubeUrl: text.youtube_url,
  strummingPattern: text.strumming_pattern,
  imageData: text.image_data,
  musicXML: text.music_xml,
  scores: scoresOf(text),
  // Tracks kept on the home server are stored by path; give the player a full address
  stems: Array.isArray(text.stems)
    ? text.stems.map(stem => (stem && typeof stem === 'object' ? { ...stem, src: resolveTrackUrl(stem.src) } : stem))
    : text.stems,
  bookmarks: text.bookmarks,
  // Where the song has got to: 'new', 'learning' or 'learned'
  status: text.status || 'new',
  // Moments where the scroll was held while the song was taught
  scrollMap: Array.isArray(text.scroll_map) ? text.scroll_map : [],
  tagIds: text.tagIds || [],
  ultimateGuitarUrl: text.ultimate_guitar_url,
  soundsliceUrl: text.soundslice_url,
  folderId: text.folder_id,
  createdAt: text.created_at,
  updatedAt: text.updated_at
});

export const getTexts = async () => {
  const cacheKey = 'texts_all';
  const cached = getCache(cacheKey);
  if (cached && !cached.isStale) return cached.data;

  const { data, error } = await db
    .from('texts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching texts:', error);
    return cached?.data || [];
  }

  const tagsByText = await getTagsByText();
  const result = data.map(row => {
    const text = mapText(row);
    // Before the migration the old folder stands in as the song's one tag
    text.tagIds = tagsByText
      ? (tagsByText[row.id] || [])
      : (row.folder_id && row.folder_id !== 'default' ? [row.folder_id] : []);
    return text;
  });
  setCache(cacheKey, result);
  return result;
};

/** `refresh` skips the cache, for when something outside the app has changed */
export const getText = async (id, { refresh = false } = {}) => {
  const cacheKey = `text_${id}`;
  const cached = getCache(cacheKey);
  if (!refresh && cached && !cached.isStale) return cached.data;

  const { data, error } = await db
    .from('texts')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching text:', error);
    if (cached?.data) return cached.data;
    // A song opened in a new tab has no copy of its own yet, but the song
    // list kept from the last visit has every song in it
    return getCache('texts_all')?.data?.find(text => text.id === id) || null;
  }

  const result = mapText(data);
  const tagsByText = await getTagsByText();
  result.tagIds = tagsByText
    ? (tagsByText[data.id] || [])
    : (data.folder_id && data.folder_id !== 'default' ? [data.folder_id] : []);
  setCache(cacheKey, result);
  return result;
};

export const createText = async ({
  title,
  content,
  artist = '',
  youtubeUrl = '',
  ultimateGuitarUrl = '',
  soundsliceUrl = '',
  tagIds = []
}) => {
  const newText = {
    id: `text-${Date.now()}`,
    title,
    artist,
    content,
    youtube_url: youtubeUrl,
    ultimate_guitar_url: ultimateGuitarUrl,
    soundslice_url: soundsliceUrl,
    // texts.folder_id is NOT NULL and no longer read; tags do the organising
    folder_id: 'default',
    created_at: Date.now(),
    updated_at: Date.now()
  };

  const { data, error } = await db
    .from('texts')
    .insert([newText])
    .select()
    .single();

  if (error) {
    console.error('Error creating text:', error);
    throw error;
  }

  if (tagIds.length > 0) {
    await setTextTags(data.id, tagIds);
  }

  const result = mapText(data);
  result.tagIds = tagIds;
  invalidateCache('texts_all');
  return result;
};

/**
 * A column the app knows about but the database has not had added yet. The two
 * newest features work without their migration by keeping what they know in
 * the browser, so this is worth telling apart from a real failure.
 */
export const isMissingColumn = (error) =>
  error?.code === '42703' || /column .* does not exist/i.test(error?.message || '');

export const updateText = async (id, updates) => {
  // Convert camelCase to snake_case for Supabase
  const dbUpdates = {
    updated_at: Date.now()
  };

  if (updates.title !== undefined) dbUpdates.title = updates.title;
  if (updates.artist !== undefined) dbUpdates.artist = updates.artist;
  if (updates.content !== undefined) dbUpdates.content = updates.content;
  if (updates.youtubeUrl !== undefined) dbUpdates.youtube_url = updates.youtubeUrl;
  if (updates.strummingPattern !== undefined) dbUpdates.strumming_pattern = updates.strummingPattern;
  if (updates.imageData !== undefined) dbUpdates.image_data = updates.imageData;
  if (updates.musicXML !== undefined) dbUpdates.music_xml = updates.musicXML;
  if (updates.stems !== undefined) dbUpdates.stems = updates.stems;
  if (updates.bookmarks !== undefined) dbUpdates.bookmarks = updates.bookmarks;
  if (updates.ultimateGuitarUrl !== undefined) dbUpdates.ultimate_guitar_url = updates.ultimateGuitarUrl;
  if (updates.soundsliceUrl !== undefined) dbUpdates.soundslice_url = updates.soundsliceUrl;
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.scrollMap !== undefined) dbUpdates.scroll_map = updates.scrollMap;

  const { data, error } = await db
    .from('texts')
    .update(dbUpdates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating text:', error);
    throw error;
  }

  const result = mapText(data);
  invalidateCache(`text_${id}`);
  invalidateCache('texts_all');
  return result;
};

export const deleteText = async (id) => {
  // Its tag links go with it
  const { error: linkError } = await db.from('text_tags').delete().eq('text_id', id);
  if (linkError) console.error('Error clearing the song\'s tags:', linkError);

  const { error } = await db
    .from('texts')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Error deleting text:', error);
    throw error;
  }

  invalidateCache(`text_${id}`);
  invalidateCache('texts_all');
};

// ---- Backing track jobs ----
//
// A job asks for a YouTube link to be turned into stems. The work happens in
// scripts/song-fetcher.mjs, running on a machine YouTube will talk to.

const mapJob = (job) => ({
  id: job.id,
  textId: job.text_id,
  sourceUrl: job.source_url,
  status: job.status,
  stage: job.stage,
  message: job.message,
  createdAt: job.created_at,
  updatedAt: job.updated_at
});

export const queueBackingTrack = async (textId, sourceUrl) => {
  const job = {
    id: `job-${Date.now()}`,
    text_id: textId,
    source_url: sourceUrl,
    status: 'queued',
    stage: 'Waiting for the helper',
    created_at: Date.now(),
    updated_at: Date.now()
  };

  const { data, error } = await db.from('jobs').insert([job]).select().single();

  if (error) {
    console.error('Error queueing backing track:', error);
    throw error;
  }
  return mapJob(data);
};

/** The most recent job for a song, or null */
export const getJobForText = async (textId) => {
  const { data, error } = await db
    .from('jobs')
    .select('*')
    .eq('text_id', textId)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) {
    if (!isMissingTable(error)) console.error('Error fetching job:', error);
    return null;
  }
  return data.length ? mapJob(data[0]) : null;
};

// ---- Scores ----
//
// MusicXML notation for a song, kept as files on the song so it can have
// several: the tune, a harmony, a break.

/** Add a MusicXML (.xml, .musicxml or .mxl) file to a song */
export const addScore = async (textId, file) => {
  const record = await pb.collection('texts').update(textId, { 'notation+': file, updated_at: Date.now() });
  invalidateCache(`text_${textId}`);
  invalidateCache('texts_all');
  return mapText(record);
};

/** Take a score off a song: an uploaded file, or the older single score */
export const removeScore = async (textId, score) => {
  const changes = score.file ? { 'notation-': [score.file] } : { music_xml: '' };
  const record = await pb.collection('texts').update(textId, { ...changes, updated_at: Date.now() });
  invalidateCache(`text_${textId}`);
  invalidateCache('texts_all');
  return mapText(record);
};
