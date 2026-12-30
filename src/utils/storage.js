// Storage utility for managing texts and folders in Supabase
import { db, pb, resolveTrackUrl, POCKETBASE_URL } from './db';
import { reworded } from '../data/sessionChoices';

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
export const getCachedTexts = () => getCachedList()?.data || null;

// The whole list has to fit in the few megabytes a phone gives a site, and it
// has thousands of tunes in it, so a song is kept without what it does not have,
// under one-letter names, with its scores as only their file names.
const SHORT_NAMES = {
  id: 'i', title: 't', artist: 'a', content: 'c', scores: 's', tagIds: 'g', createdAt: 'd', updatedAt: 'u',
  commonness: 'l', tuneVersions: 'v', key: 'k', origins: 'o'
};
const LONG_NAMES = Object.fromEntries(Object.entries(SHORT_NAMES).map(([long, short]) => [short, long]));
const packText = (text) => {
  const slim = { ...text };
  if (slim.updatedAt === slim.createdAt) delete slim.updatedAt;
  slim.scores = (text.scores || []).map(score => score.file || score);
  // Most tunes have one score, and only its key is known about it
  const notes = Object.entries(text.tuneVersions || {});
  if (notes.length === 1 && notes[0][0] === slim.scores[0] && Object.keys(notes[0][1]).join() === 'key') {
    slim.key = notes[0][1].key;
    delete slim.tuneVersions;
  }
  const kept = {};
  for (const [name, value] of Object.entries(slim)) {
    const isNothing = value === null || value === undefined || value === '' || (typeof value === 'object' && !Object.keys(value).length);
    if (!isNothing && !(name === 'status' && value === 'new') && !(name === 'folderId' && value === 'default')) kept[SHORT_NAMES[name] || name] = value;
  }
  return kept;
};
const unpackText = (kept) => {
  const { key, ...slim } = Object.fromEntries(Object.entries(kept).map(([name, value]) => [LONG_NAMES[name] || name, value]));
  return {
    commonness: '', origins: null, content: '', artist: '', status: 'new', folderId: 'default',
    stems: [], scrollMap: [], tagIds: [], updatedAt: slim.createdAt,
    tuneVersions: key ? { [slim.scores[0]]: { key } } : {},
    ...slim,
    scores: (slim.scores || []).map(score => (typeof score === 'string' ? storedScore(slim.id, score) : score))
  };
};
const LIST_KEY = 'texts_all.v3';
const LIST_CHANGED = 'texts_all.changed';
['cache_texts_all', 'cache_texts_all.v2'].forEach(name => localStorage.removeItem(name)); // how it was kept before
// Unpacked once, however often it is asked for
let unpacked = null;
const getCachedList = () => {
  const cached = getCache(LIST_KEY);
  if (!cached) return null;
  if (unpacked?.timestamp !== cached.timestamp) unpacked = { timestamp: cached.timestamp, data: cached.data.map(unpackText) };
  return { data: unpacked.data, isStale: cached.isStale || localStorage.getItem(LIST_CHANGED) !== null };
};
// After a change the list is fetched again, but the old one is still there to
// look at while it comes
const invalidateList = () => localStorage.setItem(LIST_CHANGED, '1');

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
  invalidateList();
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
  invalidateList();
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

  invalidateList();
  invalidateCache(`text_${textId}`);
};

/** Map of text id -> tag ids, for every song or just one */
const getTagsByText = async (textId) => {
  if (tagsTableMissing) return null;

  const links = db.from('text_tags').select('text_id, tag_id');
  const { data, error } = await (textId ? links.eq('text_id', textId) : links);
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

const storedScore = (textId, file) => ({
  id: file,
  name: scoreName(file),
  url: `${POCKETBASE_URL}/api/files/texts/${encodeURIComponent(textId)}/${encodeURIComponent(file)}`,
  file
});

/**
 * Every score kept for a song: the MusicXML files uploaded to it, and the one
 * score songs could hold before there could be several.
 */
const scoresOf = (text) => {
  const scores = (Array.isArray(text.notation) ? text.notation : []).map(file => storedScore(text.id, file));
  if (text.music_xml) scores.unshift({ id: 'inline', name: 'Score', xml: text.music_xml });
  return scores;
};

// ---- What is known about a song beyond its words ----
//
// How commonly it is played, where it came from, and the notes and votes on
// its versions. The columns are newer than the database, so until it has them
// (python3 pocketbase/setup.py schema) these are kept in this browser, and move
// up to the song by themselves the first time the database can hold them.

const FACT_COLUMNS = { commonness: 'commonness', origins: 'origins', tuneVersions: 'tune_versions' };
const FACTS_KEY = 'repertoire.song-facts.v1';

const readLocal = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
};
const writeLocal = (key, value) => localStorage.setItem(key, JSON.stringify(value));

const factsOf = (text) => {
  const local = readLocal(FACTS_KEY)[text.id] || {};
  return {
    commonness: local.commonness ?? (text.commonness || ''),
    origins: local.origins ?? (text.origins || null),
    tuneVersions: local.tuneVersions ?? (text.tune_versions || {})
  };
};

/**
 * Keep one or more facts about a song. PocketBase quietly ignores a field it
 * does not have, so the row that comes back is what says whether it was kept.
 */
export const saveSongFacts = async (id, facts) => {
  const row = { updated_at: Date.now() };
  for (const [name, value] of Object.entries(facts)) row[FACT_COLUMNS[name]] = value;
  const { data, error } = await db.from('texts').update(row).eq('id', id).select().single();
  if (error) throw error;

  const store = readLocal(FACTS_KEY);
  const local = { ...store[id] };
  for (const [name, value] of Object.entries(facts)) {
    if (FACT_COLUMNS[name] in data) delete local[name];
    else local[name] = value;
  }
  if (Object.keys(local).length) store[id] = local;
  else delete store[id];
  writeLocal(FACTS_KEY, store);

  invalidateCache(`text_${id}`);
  invalidateList();
};

const promoteFacts = async (rows) => {
  if (!rows.length || !(FACT_COLUMNS.commonness in rows[0])) return;
  const known = new Set(rows.map(row => row.id));
  for (const [id, facts] of Object.entries(readLocal(FACTS_KEY))) {
    if (known.has(id)) await saveSongFacts(id, facts);
  }
};

const mapText = (text) => ({
  id: text.id,
  ...factsOf(text),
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
  const cached = getCachedList();
  if (cached && !cached.isStale) return cached.data;

  const [{ data, error }, tagsByText] = await Promise.all([
    db.from('texts').select('*').order('created_at', { ascending: false }),
    getTagsByText()
  ]);

  if (error) {
    console.error('Error fetching texts:', error);
    return cached?.data || [];
  }

  const result = data.map(row => {
    const text = mapText(row);
    // Before the migration the old folder stands in as the song's one tag
    text.tagIds = tagsByText
      ? (tagsByText[row.id] || [])
      : (row.folder_id && row.folder_id !== 'default' ? [row.folder_id] : []);
    return text;
  });
  localStorage.removeItem(LIST_CHANGED);
  setCache(LIST_KEY, result.map(packText));
  promoteFacts(data).catch(problem => console.warn('Song notes stay in this browser for now:', problem?.message || problem));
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
    return getCachedTexts()?.find(text => text.id === id) || null;
  }

  const result = mapText(data);
  const tagsByText = await getTagsByText(id);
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
  invalidateList();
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
  invalidateList();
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
  invalidateList();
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
  invalidateList();
  return mapText(record);
};

/** Take a score off a song: an uploaded file, or the older single score */
export const removeScore = async (textId, score) => {
  const changes = score.file ? { 'notation-': [score.file] } : { music_xml: '' };
  const record = await pb.collection('texts').update(textId, { ...changes, updated_at: Date.now() });
  invalidateCache(`text_${textId}`);
  invalidateList();
  return mapText(record);
};

// ---- Sessions ----
//
// A session is { id, name, details, sets }, where details is what it says about
// itself and sets is [{ id, name, items: [{ songId, versionId }] }]. A missing
// versionId means whichever version has the most votes. Kept in this browser
// until the database has somewhere to put them, like the facts above.

const SESSIONS_KEY = 'repertoire.sessions.v1';
// Whether the database has the collection: unknown until it has been asked
let hasSessions = null;

const mapSession = (row) => ({
  id: row.id,
  name: row.name,
  details: reworded(row.details || {}),
  sets: Array.isArray(row.sets) ? row.sets : [],
  createdAt: row.created_at
});
const sessionRow = (session) => ({
  id: session.id,
  name: session.name,
  details: session.details,
  sets: session.sets,
  created_at: session.createdAt,
  updated_at: Date.now()
});
const byAge = (list) => [...list].sort((a, b) => a.createdAt - b.createdAt);

// Sets made on their own are kept as one more record beside the sessions,
// which already have sets in them, and left out wherever sessions are listed
const MY_SETS = 'my-sets';
const isSession = (session) => session.id !== MY_SETS;
const cachedSessions = () => byAge([...(getCache('sessions')?.data || []), ...Object.values(readLocal(SESSIONS_KEY))]);
export const getCachedSessions = () => cachedSessions().filter(isSession);

/** Whether sessions are only on this device; null before the database is asked */
export const sessionsAreLocal = () => (hasSessions === null ? null : !hasSessions);

export const getSessions = async () => (await loadSessions()).filter(isSession);

const loadSessions = async () => {
  const { data, error } = await db.from('sessions').select('*');
  if (error) {
    if (error.status === 404) hasSessions = false;
    else console.error('Error fetching sessions:', error);
    return cachedSessions();
  }
  hasSessions = true;

  const result = data.map(mapSession);
  const waiting = readLocal(SESSIONS_KEY);
  for (const session of Object.values(waiting)) {
    const { error: refused } = await db.from('sessions').insert([sessionRow(session)]);
    if (refused) continue;
    result.push(session);
    delete waiting[session.id];
  }
  writeLocal(SESSIONS_KEY, waiting);
  setCache('sessions', result);
  return byAge([...result, ...Object.values(waiting)]);
};

export const createSession = async ({ id = `session-${Date.now()}`, name, details = {}, sets = [] }) => {
  const session = { id, name, details, sets, createdAt: Date.now() };
  if (hasSessions === null) await getSessions();
  if (hasSessions) {
    const { error } = await db.from('sessions').insert([sessionRow(session)]);
    if (error) throw error;
    setCache('sessions', [...(getCache('sessions')?.data || []), session]);
  } else {
    writeLocal(SESSIONS_KEY, { ...readLocal(SESSIONS_KEY), [session.id]: session });
  }
  return session;
};

export const saveSession = async (session) => {
  const local = readLocal(SESSIONS_KEY);
  if (local[session.id]) {
    writeLocal(SESSIONS_KEY, { ...local, [session.id]: session });
    return;
  }
  const { error } = await db.from('sessions').update(sessionRow(session)).eq('id', session.id);
  if (error) throw error;
  setCache('sessions', (getCache('sessions')?.data || []).map(item => (item.id === session.id ? session : item)));
};

// ---- Sets of your own: [{ id, name, items: [{ songId, versionId }] }] ----

const setsIn = (sessions) => sessions.find(session => session.id === MY_SETS)?.sets || [];
export const newSetId = () => `mine-${Date.now()}`;
export const getCachedMySets = () => setsIn(cachedSessions());
export const getMySets = async () => setsIn(await loadSessions());

/** Change one set, add it if it's new, or with nothing given take it away */
let lastSave = Promise.resolve();
export const saveMySet = (id, set) => {
  // One at a time, or two quick changes would each undo the other
  const saving = lastSave.catch(() => {}).then(() => writeMySet(id, set));
  lastSave = saving;
  return saving;
};

const writeMySet = async (id, set) => {
  // Read again first, since another device may have changed the others
  const record = (await loadSessions()).find(session => session.id === MY_SETS);
  const sets = record?.sets || [];
  const isThere = sets.some(item => item.id === id);
  const next = !set ? sets.filter(item => item.id !== id) : isThere ? sets.map(item => (item.id === id ? set : item)) : [...sets, set];
  if (record) await saveSession({ ...record, sets: next });
  else await createSession({ id: MY_SETS, name: 'My sets', sets: next });
};

export const deleteSession = async (id) => {
  const local = readLocal(SESSIONS_KEY);
  if (local[id]) {
    delete local[id];
    writeLocal(SESSIONS_KEY, local);
    return;
  }
  const { error } = await db.from('sessions').delete().eq('id', id);
  if (error) throw error;
  setCache('sessions', (getCache('sessions')?.data || []).filter(item => item.id !== id));
};
