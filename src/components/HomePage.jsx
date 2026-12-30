import React, { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { track } from '../utils/usage';
import { downloadScore } from '../utils/transposeXml';
import {
  Badge,
  Box,
  Button,
  Card,
  Dialog,
  DropdownMenu,
  Flex,
  Grid,
  Heading,
  IconButton,
  Select,
  Separator,
  Text,
  TextField,
  Tooltip
} from '@radix-ui/themes';
import {
  getTexts,
  createText,
  updateText,
  deleteText,
  setTextTags,
  getTags,
  createTag,
  updateTag,
  deleteTag,
  getCachedTags,
  getCachedTexts,
  queueBackingTrack,
  addScore,
  saveSongFacts
} from '../utils/storage';
import QuillEditor from './QuillEditor';
import TallyMarks from './TallyMarks';
import JukeboxView from './JukeboxView';
import { loadSettings } from '../utils/practiceSettings';
import { exportCard } from '../utils/printCard';
import { songPath, wantsNewTab } from '../utils/songLinks';
import { countFor as tallyFor, forgetPractice, loadTally } from '../utils/practiceTally';
import { PRACTICE_MINUTES } from '../hooks/usePracticeSession';
import { useGrowingList } from '../hooks/useGrowingList';
import { loadOpened } from '../utils/recentlyOpened';
import { CommonnessMenu } from './Commonness';
import OriginsDialog from './OriginsDialog';
import FilterSheet from './FilterSheet';
import StarterShelf from './StarterShelf';
import WhyDialog from './WhyDialog';
import AppearanceField from './AppearanceField';
import { StatusItems } from './StatusMenu';
import { playable } from '../utils/playlist';
import { groupMine, markStatus, mightLike, statusOf } from '../utils/myTunes';
import { findStarters } from '../data/starters';
import { findProjects } from '../data/projects';
import ProjectSheet from './ProjectSheet';
import { commonnessOf } from '../data/commonness';
import { FACETS, NO_FILTERS, passes, facetReader } from '../data/facets';
import { isTuneOnly } from '../utils/tuneVersions';
import { useTuneNotes } from '../hooks/useTuneNotes';
import { ControlButton, Segments, Tap } from './Controls';
import { useWords } from '../hooks/useWords';
import './sessions.css';

// Renamed when Recently opened became the default, so it is everyone's start
const SORT_STORAGE_KEY = 'songSort.v2';
const VIEW_STORAGE_KEY = 'homeView';
// Songs have words. Tunes have only their sheet music.
const KINDS = [
  { id: 'all', label: 'Everything', includes: () => true },
  { id: 'songs', label: 'Songs', includes: (song) => !isTuneOnly(song) },
  { id: 'tunes', label: 'Tunes', includes: isTuneOnly },
  { id: 'mine', label: 'Mine', includes: (song) => Boolean(statusOf(song)) }
];

const VIEWS = [
  { id: 'cards', title: 'Song cards', icon: 'cards' },
  { id: 'list', title: 'Song list', icon: 'list' },
  { id: 'player', title: 'Player', icon: 'disc' }
];

const barsOf = (song) => commonnessOf(song)?.bars || 0;
const SORTS = {
  opened: {
    label: 'Recently opened',
    // Songs never opened here fall to the end, newest first among themselves
    compare: (a, b, tally, opened) => (opened[b.id] || 0) - (opened[a.id] || 0) || b.createdAt - a.createdAt
  },
  recent: { label: 'Recently added', compare: (a, b) => b.createdAt - a.createdAt },
  name: { label: 'Name (A–Z)', compare: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) },
  common: {
    label: 'Most commonly played',
    compare: (a, b) => barsOf(b) - barsOf(a) || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  },
  practised: { label: 'Most practised', compare: (a, b, tally) => tallyFor(tally, b.id) - tallyFor(tally, a.id) }
};

// A subgroup is a tag named under its group: "Bluegrass / Gospel" sits under
// Bluegrass, and a song in it is in Bluegrass too
const GROUP_SEPARATOR = ' / ';
const leafName = (name = '') => {
  const at = name.lastIndexOf(GROUP_SEPARATOR);
  return at === -1 ? name : name.slice(at + GROUP_SEPARATOR.length);
};

const icons = {
  filter: <path d="M4 7h16M7 12h10M10 17h4" />,
  search: <path d="M21 21l-4.35-4.35M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: <path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth="3" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </>
  ),
  moon: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />,
  // A little waveform: the song has backing tracks to play against
  waveform: (
    <>
      <line x1="4" y1="10" x2="4" y2="14" /><line x1="8" y1="6" x2="8" y2="18" />
      <line x1="12" y1="9" x2="12" y2="15" /><line x1="16" y1="4" x2="16" y2="20" />
      <line x1="20" y1="10" x2="20" y2="14" />
    </>
  ),
  // A quaver: the song has the tune written out as notation
  note: (
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" fill="currentColor" /><circle cx="17" cy="16" r="3" fill="currentColor" />
    </>
  ),
  list: (
    <>
      <line x1="9" y1="6" x2="20" y2="6" /><line x1="9" y1="12" x2="20" y2="12" /><line x1="9" y1="18" x2="20" y2="18" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" /><circle cx="4.5" cy="12" r="1" fill="currentColor" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" />
    </>
  ),
  menu: (
    <>
      <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
    </>
  ),
  heart: <path d="M12 20s-8-4.9-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.100 12 20 12 20z" />,
  book: <path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" />,
  // The practice tally: bars of different heights, read at a glance
  chart: (
    <>
      <line x1="4" y1="20" x2="4" y2="12" /><line x1="10" y1="20" x2="10" y2="5" />
      <line x1="16" y1="20" x2="16" y2="9" /><line x1="21" y1="20" x2="3" y2="20" />
    </>
  ),
  // Player-first view: a play triangle inside its bezel
  disc: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9l6 3-6 3z" fill="currentColor" stroke="none" />
    </>
  ),
  cards: (
    <>
      <rect x="3" y="4" width="7" height="7" rx="1.5" /><rect x="14" y="4" width="7" height="7" rx="1.5" />
      <rect x="3" y="13" width="7" height="7" rx="1.5" /><rect x="14" y="13" width="7" height="7" rx="1.5" />
    </>
  )
};

const Icon = ({ name, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {icons[name]}
  </svg>
);

const emptyDraft = {
  title: '',
  artist: '',
  youtubeUrl: '',
  ultimateGuitarUrl: '',
  soundsliceUrl: '',
  content: '',
  tagIds: [],
  scoreFiles: [],
  fetchBackingTrack: false
};

// An emptied editor still holds a blank paragraph, which is not words
const wordsIn = (html) => (html.replace(/<[^>]+>|&nbsp;/g, '').trim() ? html : '');

const isYouTubeLink = (url) => /(?:youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts)/.test(url || '');

/** Play a group from the top, one after another. Some may have nothing to play yet */
const PlayGroup = ({ group, onPlay }) => {
  const songs = playable(group.songs);
  if (songs.length < 2) return null;
  const label = songs.length === group.songs.length ? 'Play all' : `Play ${songs.length}`;
  return (
    <ControlButton onClick={() => { onPlay(group.title, songs); track('playlist', group.id); }} aria-label={`${label}: ${group.title}${songs.length === group.songs.length ? '' : '. The others have nothing to play yet'}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5l12 7-12 7z" /></svg>
      {label}
    </ControlButton>
  );
};

export default function HomePage({ onPracticeText, selectedTagId = 'all', onSelectTag, onOpenSessions, onOpenSets, onPlayList, isDarkMode, onToggleDarkMode }) {
  const [tags, setTags] = useState(() => getCachedTags() || []);
  const [songs, setSongs] = useState(() => getCachedTexts() || []);
  const [search, setSearch] = useState('');
  // The bar is one row on a wide screen and two on a phone (the search
  // drops below), so the drawer and its scrim start at its measured height
  const topBarRef = useRef(null);
  const [topBarHeight, setTopBarHeight] = useState(61);
  useEffect(() => {
    const bar = topBarRef.current;
    if (!bar) return undefined;
    const observer = new ResizeObserver(() => setTopBarHeight(bar.offsetHeight));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const [sortKey, setSortKey] = useState(() => {
    const stored = localStorage.getItem(SORT_STORAGE_KEY);
    return stored && SORTS[stored] ? stored : 'opened';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({});
  // Cards to browse by, or the player to put a folder on with
  const [viewMode, setViewMode] = useState(() => localStorage.getItem(VIEW_STORAGE_KEY) || 'cards');
  // How many times each song has been opened to practise
  // Marks earned in the practice view land while this page is away, so the
  // tally is read again when the page comes back to the front
  const [tally, setTally] = useState(() => loadTally());
  // When each song was last opened here, for the Recently opened sort
  const [opened, setOpened] = useState(() => loadOpened());
  useEffect(() => {
    const refresh = () => { setTally(loadTally()); setOpened(loadOpened()); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const [isTallyOpen, setIsTallyOpen] = useState(false);
  const [originsSong, setOriginsSong] = useState(null);
  // Not kept for next time: songs missing for a forgotten reason look lost
  const [filters, setFilters] = useState(NO_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const activeFilters = FACETS.flatMap(facet => facet.options
    .filter(option => filters[facet.id].includes(option.id))
    .map(option => ({ ...option, facetId: facet.id })));
  const dropFilter = ({ facetId, id }) => setFilters(now => ({ ...now, [facetId]: now[facetId].filter(item => item !== id) }));
  const explain = useWords();
  const [isShelfShown, setIsShelfShown] = useState(() => localStorage.getItem('starters') !== 'hidden');
  const showShelf = (isShown) => {
    setIsShelfShown(isShown);
    localStorage.setItem('starters', isShown ? 'shown' : 'hidden');
    track('starters', isShown ? 'show' : 'hide');
  };
  const tuneNotes = useTuneNotes();
  const [kindId, setKindId] = useState(() => localStorage.getItem('homeKind') || 'all');
  const kind = KINDS.find(item => item.id === kindId) || KINDS[0];
  // The list can take its time: the control has already moved
  const chooseKind = (id) => {
    startTransition(() => setKindId(id));
    localStorage.setItem('homeKind', id);
    track('home.kind', id);
  };

  const [draft, setDraft] = useState(emptyDraft);
  const [editingSong, setEditingSong] = useState(null);
  const [isSongDialogOpen, setIsSongDialogOpen] = useState(false);
  const [isSavingSong, setIsSavingSong] = useState(false);

  const [tagDialog, setTagDialog] = useState(null); // { mode: 'new' | 'edit', id, name }


  const loadData = async () => {
    const [tagsData, songsData] = await Promise.all([getTags(), getTexts()]);
    setTags(tagsData);
    setSongs(songsData);
  };

  // First load: state is set from the promise, not synchronously in the effect
  useEffect(() => {
    let cancelled = false;
    Promise.all([getTags(), getTexts()]).then(([tagsData, songsData]) => {
      if (cancelled) return;
      setTags(tagsData);
      setSongs(songsData);
    });
    return () => { cancelled = true; };
  }, []);

  const changeSort = (key) => {
    setSortKey(key);
    localStorage.setItem(SORT_STORAGE_KEY, key);
  };

  const changeView = (mode) => {
    startTransition(() => setViewMode(mode));
    localStorage.setItem(VIEW_STORAGE_KEY, mode);
    track('home.view', mode);
  };

  const tagsById = useMemo(
    () => Object.fromEntries(tags.map(tag => [tag.id, tag])),
    [tags]
  );

  // Each group's subgroups: the tags named under it
  const subgroupsOf = useMemo(() => {
    const byName = Object.fromEntries(tags.map(tag => [tag.name, tag]));
    const groups = {};
    for (const tag of tags) {
      const at = tag.name.lastIndexOf(GROUP_SEPARATOR);
      const parent = at === -1 ? null : byName[tag.name.slice(0, at)];
      if (parent) (groups[parent.id] = groups[parent.id] || []).push(tag);
    }
    for (const list of Object.values(groups)) list.sort((a, b) => a.name.localeCompare(b.name));
    return groups;
  }, [tags]);

  // A tag stands for itself and everything under it, so a song counts towards
  // its own tags and each one above them
  const { inTag, countFor } = useMemo(() => {
    const above = {};
    for (const [id, children] of Object.entries(subgroupsOf)) children.forEach(child => { above[child.id] = id; });
    const lineage = {};
    const lineOf = (id) => {
      if (!lineage[id]) lineage[id] = [id, ...(above[id] ? lineOf(above[id]) : [])];
      return lineage[id];
    };
    const isIn = (song, tagId) => {
      if (tagId === 'all') return true;
      if (tagId === 'untagged') return (song.tagIds || []).length === 0;
      return (song.tagIds || []).some(id => lineOf(id).includes(tagId));
    };
    const counts = { all: songs.length, untagged: 0 };
    songs.forEach(song => {
      const ids = song.tagIds || [];
      if (!ids.length) counts.untagged++;
      new Set(ids.flatMap(lineOf)).forEach(id => { counts[id] = (counts[id] || 0) + 1; });
    });
    return { inTag: isIn, countFor: (tagId) => counts[tagId] || 0 };
  }, [songs, subgroupsOf]);

  // What each song is, worked out once and only when it is first asked for
  const facetsOf = useMemo(() => facetReader(tagsById, tuneNotes), [tagsById, tuneNotes]);

  // Search covers the title, the artist, the tags, where the song is from and
  // the other names it goes by. Every word has to be there, in any order.
  const query = useDeferredValue(search);
  const foundSongs = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return songs.filter(kind.includes).filter(song => words.every(word => facetsOf(song).words.includes(word)));
  }, [songs, kind, query, facetsOf]);
  const visibleSongs = useMemo(() => foundSongs
    .filter(song => inTag(song, selectedTagId) && passes(facetsOf(song), filters))
    .sort((a, b) => (SORTS[sortKey] || SORTS.opened).compare(a, b, tally, opened)),
  [foundSongs, selectedTagId, sortKey, filters, facetsOf, tally, opened, inTag]);
  const { drawn: drawnSongs, moreRef } = useGrowingList(visibleSongs);

  // The player can only play what has a backing track; the rest are counted
  // at the foot of the queue rather than sitting in it as dead ends
  const playableSongs = useMemo(
    () => visibleSongs.filter(song => (song.stems || []).length > 0),
    [visibleSongs]
  );

  const folderName = selectedTagId === 'all'
    ? (kind.id === 'tunes' ? 'All tunes' : 'All songs')
    : selectedTagId === 'untagged'
      ? 'Untagged'
      : leafName(tagsById[selectedTagId]?.name) || 'Songs';

  // ---- Songs ----

  const openNewSong = () => {
    track('song.new');
    setEditingSong(null);
    setDraft({
      ...emptyDraft,
      tagIds: selectedTagId !== 'all' && selectedTagId !== 'untagged' ? [selectedTagId] : []
    });
    setIsSongDialogOpen(true);
  };

  const openEditSong = (song) => {
    setEditingSong(song);
    setDraft({
      title: song.title || '',
      artist: song.artist || '',
      youtubeUrl: song.youtubeUrl || '',
      ultimateGuitarUrl: song.ultimateGuitarUrl || '',
      soundsliceUrl: song.soundsliceUrl || '',
      content: song.content || '',
      tagIds: song.tagIds || [],
      scoreFiles: [],
      fetchBackingTrack: false
    });
    setIsSongDialogOpen(true);
  };

  const saveSong = async () => {
    if (!draft.title.trim() || isSavingSong) return;
    setIsSavingSong(true);
    try {
      await keepSong();
    } catch (error) {
      console.error('[HomePage] Could not save the song:', error);
      alert('That couldn’t be saved. Nothing you typed is lost, so check the connection and try again.');
    } finally {
      setIsSavingSong(false);
    }
  };

  const keepSong = async () => {
    const content = wordsIn(draft.content);
    let id = editingSong?.id;

    if (editingSong) {
      await updateText(editingSong.id, {
        title: draft.title.trim(),
        artist: draft.artist.trim(),
        youtubeUrl: draft.youtubeUrl.trim(),
        ultimateGuitarUrl: draft.ultimateGuitarUrl.trim(),
        soundsliceUrl: draft.soundsliceUrl.trim(),
        content
      });
      await withTagErrors(() => setTextTags(editingSong.id, draft.tagIds));
      if (draft.fetchBackingTrack && isYouTubeLink(draft.youtubeUrl)) {
        await requestBackingTrack(editingSong.id, draft.youtubeUrl.trim());
      }
    } else {
      const created = await createText({
        title: draft.title.trim(),
        content,
        artist: draft.artist.trim(),
        youtubeUrl: draft.youtubeUrl.trim(),
        ultimateGuitarUrl: draft.ultimateGuitarUrl.trim(),
        soundsliceUrl: draft.soundsliceUrl.trim(),
        tagIds: draft.tagIds
      });
      id = created.id;
      // It should be there to see once it's saved
      if (!kind.includes({ content, stems: [] })) chooseKind('all');
      if (draft.fetchBackingTrack && isYouTubeLink(draft.youtubeUrl)) {
        await requestBackingTrack(created.id, draft.youtubeUrl.trim());
      }
    }

    try {
      for (const file of draft.scoreFiles) await addScore(id, file);
    } catch (error) {
      console.error('[HomePage] Could not save the sheet music:', error);
      alert('The rest is saved, but the sheet music couldn’t be. Open it and add the file there to try again.');
    }

    setIsSongDialogOpen(false);
    setEditingSong(null);
    setDraft(emptyDraft);
    await loadData();
  };

  // The download runs on your own machine, so this only queues the work
  const requestBackingTrack = async (textId, url) => {
    try {
      await queueBackingTrack(textId, url);
    } catch (error) {
      console.error('[HomePage] Could not queue the backing track:', error);
      alert('The song is saved, but the backing track couldn’t be asked for. You can try again from the song’s Tracks.');
    }
  };

  const removeSong = async (song) => {
    if (!confirm(`Delete "${song.title}"?`)) return;
    await deleteText(song.id);
    forgetPractice(song.id);
    setTally(loadTally());
    await loadData();
  };

  const toggleDraftTag = (tagId) => {
    setDraft(current => ({
      ...current,
      tagIds: current.tagIds.includes(tagId)
        ? current.tagIds.filter(id => id !== tagId)
        : [...current.tagIds, tagId]
    }));
  };

  /** Tag a song straight from its card */
  const toggleSongTag = async (song, tagId) => {
    const current = song.tagIds || [];
    const next = current.includes(tagId) ? current.filter(id => id !== tagId) : [...current, tagId];
    setSongs(list => list.map(item => item.id === song.id ? { ...item, tagIds: next } : item));
    await withTagErrors(() => setTextTags(song.id, next));
  };

  // The card is printed as the song was last practised: its key, and how much
  // of the words were hidden
  const printSong = (song) => {
    const settings = loadSettings(song.id);
    const transpose = Number(settings.transpose) || 0;
    const visibility = Number.isFinite(Number(settings.visibility)) ? Number(settings.visibility) : 100;
    const anchorWords = Number.isFinite(Number(settings.anchorWords)) ? Number(settings.anchorWords) : 2;
    exportCard(song, {
      transpose: Math.max(-11, Math.min(11, Math.round(transpose))),
      scoreTranspose: Math.max(-11, Math.min(11, Math.round(Number(settings.scoreTranspose) || 0))),
      visibility,
      anchorWords
    });
    track('song.print', 'list');
  };

  const setStatus = async (song, next) => {
    const previous = song.status;
    const put = (value) => setSongs(list => list.map(item => (item.id === song.id ? { ...item, status: value } : item)));
    put(next || 'new');
    markStatus(song.id);
    track('song.status', next || 'off');
    try {
      await updateText(song.id, { status: next || 'new' });
    } catch (error) {
      console.error('[HomePage] Could not save the list:', error);
      put(previous);
      alert('That couldn’t be saved. Check the connection and try again.');
    }
  };

  /** Several at once, onto the list of what to learn. Says so once if any don't keep */
  const addToList = async (list) => {
    const kept = [];
    for (const song of list) {
      try {
        await updateText(song.id, { status: 'want' });
        markStatus(song.id);
        kept.push(song.id);
      } catch (error) {
        console.error('[HomePage] Could not save the list:', error);
      }
    }
    setSongs(now => now.map(item => (kept.includes(item.id) ? { ...item, status: 'want' } : item)));
    track('song.status', 'want.project');
    if (kept.length < list.length) alert('Some of those couldn’t be saved. Check the connection and press it again.');
  };

  const setCommonness = async (song, next) => {
    const previous = song.commonness;
    const put = (value) => setSongs(list => list.map(item => (item.id === song.id ? { ...item, commonness: value } : item)));
    put(next);
    track('song.commonness', next);
    try {
      await saveSongFacts(song.id, { commonness: next });
    } catch (error) {
      console.error('[HomePage] Could not save how commonly it is played:', error);
      put(previous);
      alert('Could not save that. Check the connection and try again.');
    }
  };

  const practiseSong = (song) => {
    track('song.practice');
    onPracticeText(song);
  };

  // A song in a tab of its own, leaving this list where it is
  const openSongInNewTab = (song) => {
    track('song.practice', 'new-tab');
    window.open(songPath(song), '_blank', 'noopener');
  };

  // The Practice link opens in place, unless asked for a new tab
  const handlePracticeClick = (event, song) => {
    if (wantsNewTab(event)) {
      track('song.practice', 'new-tab');
      return;
    }
    event.preventDefault();
    practiseSong(song);
  };

  // From the player, the song has already been counted as opened, so going to
  // its words is a change of view rather than a second practice
  const goToPractice = (song) => {
    track('song.practice', 'from-player');
    onPracticeText(song);
  };

  // ---- Tags ----

  // Say so when a tag isn't kept, rather than failing quietly
  const withTagErrors = async (action) => {
    try {
      await action();
    } catch (error) {
      console.error('[HomePage] Tag update failed:', error);
      alert('The tag couldn’t be saved. Check the connection and try again.');
    }
  };

  const saveTag = async () => {
    const name = tagDialog?.name.trim();
    if (!name) return;
    await withTagErrors(async () => {
      const prefix = tagDialog.parent ? tagDialog.parent + GROUP_SEPARATOR : '';
      if (tagDialog.mode === 'edit') {
        const old = tagsById[tagDialog.id]?.name || '';
        const full = prefix + name;
        await updateTag(tagDialog.id, full);
        // Its subgroups keep their place under it
        for (const tag of tags) {
          if (tag.name.startsWith(old + GROUP_SEPARATOR)) {
            await updateTag(tag.id, full + tag.name.slice(old.length));
          }
        }
      } else {
        await createTag(prefix + name);
      }
    });
    setTagDialog(null);
    await loadData();
  };

  const removeTag = async (tag) => {
    if (!confirm(`Delete the tag "${tag.name}"? The songs themselves are kept.`)) return;
    await withTagErrors(() => deleteTag(tag.id));
    if (selectedTagId === tag.id) onSelectTag('all');
    await loadData();
  };

  // Only for somebody looking around: once something is asked for, that is all there is
  const starters = useMemo(() => findStarters(songs).filter(({ song }) => kind.includes(song)), [songs, kind]);
  const projects = useMemo(() => findProjects(songs), [songs]);
  const shownProjects = projects.filter(project => kind.id === 'all' || kind.id === project.kind);
  // Kept while one of its tunes is looked at, so that Back comes back to it
  const [projectId, setProjectId] = useState(() => sessionStorage.getItem('project'));
  const openProject = (id) => {
    setProjectId(id);
    if (id) { sessionStorage.setItem('project', id); track('project', id); } else sessionStorage.removeItem('project');
  };
  const project = projects.find(item => item.id === projectId);
  const suggestions = useMemo(
    () => (kind.id === 'mine' && !query && tuneNotes ? mightLike(songs, facetsOf, tuneNotes.sameTune) : []),
    [kind, query, songs, facetsOf, tuneNotes]
  );
  const [isWhyOpen, setIsWhyOpen] = useState(false);
  const hasShelf = isShelfShown && kind.id !== 'mine' && (starters.length > 0 || shownProjects.length > 0) && !search && !activeFilters.length && selectedTagId === 'all';

  // ---- Rendering ----

  const songMenu = (song) => (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <IconButton className="home-song-menu" size="3" variant="ghost" color="gray" aria-label={`Options for ${song.title}`}>
          <Icon name="more" size={18} />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content size="2">
        <DropdownMenu.Item onSelect={() => openEditSong(song)}>Edit</DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => openSongInNewTab(song)}>Open in new tab</DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => setOriginsSong(song)}>Origins</DropdownMenu.Item>
        <DropdownMenu.Sub>
          <DropdownMenu.SubTrigger>My list{statusOf(song) ? `: ${statusOf(song).label}` : ''}</DropdownMenu.SubTrigger>
          <DropdownMenu.SubContent><StatusItems song={song} onChange={setStatus} /></DropdownMenu.SubContent>
        </DropdownMenu.Sub>
        <DropdownMenu.Item onSelect={() => printSong(song)}>Print a small card (A5)</DropdownMenu.Item>
        {(song.scores || []).length > 0 && (
          <DropdownMenu.Item onSelect={() => downloadTune(song)}>
            Download the sheet music{song.scores.length > 1 ? ` (${song.scores.length} files)` : ''}
          </DropdownMenu.Item>
        )}
        {song.ultimateGuitarUrl && (
          <DropdownMenu.Item asChild>
            <a href={song.ultimateGuitarUrl} target="_blank" rel="noopener noreferrer">Chords at Ultimate Guitar</a>
          </DropdownMenu.Item>
        )}
        {song.soundsliceUrl && (
          <DropdownMenu.Item asChild>
            <a href={song.soundsliceUrl} target="_blank" rel="noopener noreferrer">Notes at Soundslice</a>
          </DropdownMenu.Item>
        )}
        {tags.length > 0 && (
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger>Tags</DropdownMenu.SubTrigger>
            <DropdownMenu.SubContent>
              {tags.map(tag => (
                <DropdownMenu.CheckboxItem
                  key={tag.id}
                  checked={(song.tagIds || []).includes(tag.id)}
                  onSelect={(event) => {
                    event.preventDefault();
                    toggleSongTag(song, tag.id);
                  }}
                >
                  {tag.name}
                </DropdownMenu.CheckboxItem>
              ))}
            </DropdownMenu.SubContent>
          </DropdownMenu.Sub>
        )}
        <DropdownMenu.Separator />
        <DropdownMenu.Item color="red" onSelect={() => removeSong(song)}>Delete</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );

  // Save every score the song has as MusicXML files
  const downloadTune = async (song) => {
    try {
      for (const score of song.scores || []) await downloadScore(score, { title: song.title });
      track('home.score', 'download');
    } catch (error) {
      alert(`Could not download the tune: ${error.message}`);
    }
  };

  // What the song has to play along with. Only what is there is shown: a
  // greyed-out icon is one more thing to look at that says nothing.
  const songAssets = (song) => (
    <Flex align="center" gap="2" className="home-assets">
      {(song.scores || []).length > 0 && (
        <span role="img" aria-label="Has sheet music" title="Has sheet music"><Icon name="note" size={16} /></span>
      )}
      {(song.stems || []).length > 0 && (
        <span role="img" aria-label="Has backing tracks" title={`${song.stems.length} backing tracks`}><Icon name="waveform" size={16} /></span>
      )}
    </Flex>
  );

  const tagBadges = (song) => (song.tagIds || []).map(tagId => tagsById[tagId] && (
    <Badge
      key={tagId}
      variant="soft"
      color="gray"
      radius="full"
      style={{ cursor: 'pointer' }}
      onClick={() => onSelectTag(tagId)}
    >
      {leafName(tagsById[tagId].name)}
    </Badge>
  ));

  // The title is the link, and it is stretched over the whole card, so the
  // song opens wherever it is pressed and a screen reader still hears one link
  const songLink = (song) => (
    <a
      className="home-song-link"
      href={songPath(song)}
      onClick={(event) => handlePracticeClick(event, song)}
      onAuxClick={(event) => { if (event.button === 1) handlePracticeClick(event, song); }}
    >
      {song.title}
    </a>
  );

  const songList = (list) => (viewMode === 'list' ? (
      <Card size="1" style={{ padding: 0 }}>
        {list.map((song, index) => (
          <Flex
            key={song.id}
            align="center"
            gap="3"
            pl="4"
            pr="2"
            py="2"
            className="home-song home-list-row"
            style={{ borderTop: index ? '1px solid var(--gray-a4)' : 'none' }}
          >
            <Box style={{ flex: '1 1 200px', minWidth: 0 }}>
              <Text as="div" size="3" weight="medium" truncate>{songLink(song)}</Text>
              {song.artist && <Text as="div" size="2" color="gray" truncate>{song.artist}</Text>}
            </Box>
            <Flex gap="1" wrap="wrap" className="home-list-tags" style={{ flex: '1 1 160px', minWidth: 0 }}>
              {tagBadges(song)}
            </Flex>
            <Box className="home-list-tally"><TallyMarks count={tallyFor(tally, song.id)} color="var(--gray-11)" /></Box>
            <Box className="home-list-assets">{songAssets(song)}</Box>
            <CommonnessMenu song={song} onChange={setCommonness} />
            {songMenu(song)}
          </Flex>
        ))}
      </Card>
    ) : (
      <Grid columns={{ initial: '1', xs: '2', md: '3', xl: '4' }} gap="3">
        {list.map(song => (
          <Card key={song.id} size="2" className="home-song home-card">
            <Flex align="start" gap="2">
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text as="div" size="3" weight="medium" truncate>{songLink(song)}</Text>
                <Text as="div" size="2" color="gray" truncate>{song.artist || '\u00a0'}</Text>
              </Box>
              {songMenu(song)}
            </Flex>
            <Flex align="center" gap="2" className="home-card-foot">
              <CommonnessMenu song={song} onChange={setCommonness} />
              <Flex gap="1" className="home-card-tags">{tagBadges(song)}</Flex>
              {songAssets(song)}
            </Flex>
          </Card>
        ))}
      </Grid>
    ));

  const placed = new Set(Object.values(subgroupsOf).flat().map(tag => tag.id));
  // The tags at the top are the genres. A subgroup chosen at the side shows as itself.
  const genres = tags.filter(tag => !placed.has(tag.id) || tag.id === selectedTagId).map(tag => ({ id: tag.id, name: leafName(tag.name) }));
  const genreId = selectedTagId;
  // A group is folded until it is opened, or something in it is chosen
  const holdsChosen = (tag) => (subgroupsOf[tag.id] || []).some(child => child.id === selectedTagId || holdsChosen(child));
  const isOpenGroup = (tag) => openGroups[tag.id] ?? holdsChosen(tag);
  const withSubgroups = (tag, depth) => [
    { ...tag, depth, label: leafName(tag.name), isGroup: Boolean(subgroupsOf[tag.id]), isOpen: isOpenGroup(tag) },
    ...(isOpenGroup(tag) ? subgroupsOf[tag.id] || [] : []).flatMap(child => withSubgroups(child, depth + 1))
  ];
  const sidebarRows = [
    { id: 'all', name: 'All songs', label: 'All songs', depth: 0 },
    ...tags.filter(tag => !placed.has(tag.id)).flatMap(tag => withSubgroups(tag, 0)),
    { id: 'untagged', name: 'Untagged', label: 'Untagged', depth: 0 }
  ];

  // Where a tag sits, for renaming just its own part of the name
  const parentName = (tag) => {
    const at = tag.name.lastIndexOf(GROUP_SEPARATOR);
    return at === -1 || !placed.has(tag.id) ? '' : tag.name.slice(0, at);
  };

  const sidebar = (
    <Flex direction="column" gap="1" p="3">
      {/* First, so that however many tags there are it's always to hand */}
      <Box pb="4"><AppearanceField /></Box>
      <Flex align="center" justify="between" px="2" pb="2">
        <Text size="1" weight="bold" color="gray" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Tags
        </Text>
        <Tooltip content="New tag">
          <IconButton size="1" variant="soft" onClick={() => setTagDialog({ mode: 'new', name: '' })}>
            <Icon name="plus" size={14} />
          </IconButton>
        </Tooltip>
      </Flex>

      {sidebarRows.map(filter => {
        const isSelected = selectedTagId === filter.id;
        const isRealTag = filter.id !== 'all' && filter.id !== 'untagged';
        const count = countFor(filter.id);
        if (filter.id === 'untagged' && count === 0) return null;

        return (
          <Flex
            key={filter.id}
            align="center"
            justify="between"
            gap="1"
            px="2"
            py="1"
            style={{
              borderRadius: 'var(--radius-3)',
              cursor: 'pointer',
              background: isSelected ? 'var(--accent-a4)' : 'transparent',
              marginLeft: filter.depth * 14
            }}
            onClick={() => {
              onSelectTag(filter.id);
              setIsSidebarOpen(false);
            }}
          >
            <Text size="2" weight={isSelected ? 'bold' : 'regular'} color={filter.depth ? 'gray' : undefined} truncate>
              {filter.label}
            </Text>
            <Flex align="center" gap="1">
              {filter.isGroup && (
                <button
                  type="button"
                  className={`home-fold${filter.isOpen ? ' is-open' : ''}`}
                  aria-expanded={filter.isOpen}
                  aria-label={`Groups in ${filter.label}`}
                  onClick={(event) => { event.stopPropagation(); setOpenGroups(groups => ({ ...groups, [filter.id]: !filter.isOpen })); }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
                </button>
              )}
              <Text size="1" color="gray" style={{ fontVariantNumeric: 'tabular-nums' }}>{count}</Text>
              {isRealTag && (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger onClick={(event) => event.stopPropagation()}>
                    <IconButton size="1" variant="ghost" color="gray" aria-label={`Edit ${filter.label}`}>
                      <Icon name="more" size={14} />
                    </IconButton>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Content size="1">
                    <DropdownMenu.Item onSelect={() => setTagDialog({ mode: 'new', parent: filter.name, name: '' })}>
                      New subgroup
                    </DropdownMenu.Item>
                    <DropdownMenu.Item onSelect={() => setTagDialog({ mode: 'edit', id: filter.id, parent: parentName(filter), name: filter.label })}>
                      Rename
                    </DropdownMenu.Item>
                    <DropdownMenu.Item color="red" onSelect={() => removeTag(filter)}>
                      Delete
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Root>
              )}
            </Flex>
          </Flex>
        );
      })}

      <Separator size="4" my="2" />

      <Flex
        align="center"
        justify="between"
        gap="1"
        px="2"
        py="1"
        style={{ borderRadius: 'var(--radius-3)', cursor: 'pointer' }}
        onClick={() => { setIsTallyOpen(true); setIsSidebarOpen(false); track('tally.open', 'sidebar'); }}
      >
        <Flex align="center" gap="2">
          <Box style={{ display: 'flex', color: 'var(--gray-10)' }}><Icon name="chart" size={15} /></Box>
          <Text size="2">Practice tally</Text>
        </Flex>
        <Text size="1" color="gray" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {Object.values(tally).reduce((sum, entry) => sum + (entry?.count || 0), 0)}
        </Text>
      </Flex>
      <button type="button" className="home-side-row" onClick={() => { setIsSidebarOpen(false); explain('all'); }}>
        <Icon name="book" size={15} />
        What the words mean
      </button>
      <button type="button" className="home-side-row" onClick={() => { setIsSidebarOpen(false); setIsWhyOpen(true); }}>
        <Icon name="heart" size={15} />
        Why this exists
      </button>
      {!isShelfShown && (
        <button type="button" className="home-side-row" onClick={() => { setIsSidebarOpen(false); showShelf(true); window.scrollTo({ top: 0 }); }}>
          <Icon name="note" size={15} />
          Good places to start
        </button>
      )}
    </Flex>
  );

  return (
    <Box style={{ minHeight: '100vh', background: 'var(--gray-2)', '--home-bar-height': `${topBarHeight}px` }}>
      {/* Top bar */}
      <Box
        ref={topBarRef}
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: 'var(--color-panel-solid)',
          borderBottom: '1px solid var(--gray-a5)'
        }}
      >
        <Flex align="center" gap="3" wrap="wrap" className="home-topbar" px={{ initial: '3', md: '5' }} py="3">
          <IconButton
            size="3"
            variant="ghost"
            color="gray"
            className="home-menu-button"
            onClick={() => setIsSidebarOpen(open => !open)}
            aria-label="Show tags"
          >
            <Icon name="menu" />
          </IconButton>

          <Heading size="4" style={{ letterSpacing: '-0.01em', whiteSpace: 'nowrap' }}>
            THE FOLK
          </Heading>

          <Box className="home-row-break" style={{ display: 'none' }} />

          <Flex className="home-search" gap="2" style={{ flex: 1, minWidth: 0, maxWidth: 420 }}>
            <TextField.Root
              style={{ flex: 1, minWidth: 0 }}
              size="3"
              placeholder="Name, person or place"
              aria-label="Search by name, artist, tag or place"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            >
              <TextField.Slot>
                <Icon name="search" size={15} />
              </TextField.Slot>
              {search && (
                <TextField.Slot>
                  <IconButton size="1" variant="ghost" color="gray" onClick={() => setSearch('')} aria-label="Clear search">
                    ✕
                  </IconButton>
                </TextField.Slot>
              )}
            </TextField.Root>
            <IconButton
              size="3"
              className="home-filter"
              variant={activeFilters.length ? 'solid' : 'soft'}
              color={activeFilters.length ? undefined : 'gray'}
              onClick={() => { setIsFilterOpen(true); track('home.filter', 'open'); }}
              aria-label={activeFilters.length ? `Filter: ${activeFilters.length} on` : 'Filter'}
            >
              <Icon name="filter" />
              <Tap />
            </IconButton>
          </Flex>

          <Box className="home-sort">
            <Select.Root value={sortKey} onValueChange={changeSort} size="3">
              <Select.Trigger variant="soft" color="gray" aria-label="Sort the songs" />
              <Select.Content>
                {Object.entries(SORTS).map(([key, sort]) => (
                  <Select.Item key={key} value={key}>{sort.label}</Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </Box>

          {/* Cards to browse by, or the player to put a folder on with */}
          <Segments
            className="home-view-switch"
            aria-label="How to show the songs"
            options={VIEWS.map(view => ({ id: view.id, title: view.title, label: <Icon name={view.icon} /> }))}
            value={viewMode}
            onChange={changeView}
          />

          <Tooltip content="Practice tally">
            <IconButton size="3" className="home-tally-button" variant="soft" color="gray" onClick={() => { setIsTallyOpen(true); track('tally.open'); }} aria-label="Practice tally">
              <Icon name="chart" />
            </IconButton>
          </Tooltip>

          <Tooltip content={isDarkMode ? 'Light mode' : 'Dark mode'}>
            <IconButton size="3" className="home-theme-button" variant="soft" color="gray" onClick={() => { onToggleDarkMode(); track('theme.toggle'); }} aria-label="Toggle theme">
              <Icon name={isDarkMode ? 'sun' : 'moon'} />
            </IconButton>
          </Tooltip>

          <Button size="3" className="home-new" onClick={openNewSong} aria-label="New song or tune">
            <Icon name="plus" size={18} />
            <span className="home-new-label">New</span>
          </Button>
        </Flex>
      </Box>

      <Flex align="start">
        {/* Dim the songs behind the drawer on a phone */}
        {isSidebarOpen && (
          <Box
            onClick={() => setIsSidebarOpen(false)}
            className="home-scrim"
            style={{ position: 'fixed', inset: 'var(--home-bar-height) 0 0 0', background: 'var(--black-a6)', zIndex: 18 }}
          />
        )}

        {/* Tag sidebar */}
        <Box
          className={`home-sidebar${isSidebarOpen ? ' is-open' : ''}`}
          style={{
            width: 232,
            flexShrink: 0,
            borderRight: '1px solid var(--gray-a5)',
            background: 'var(--color-panel-solid)',
            minHeight: 'calc(100vh - var(--home-bar-height))'
          }}
        >
          {sidebar}
        </Box>

        {/* Songs: cards to browse by, or the player to put a folder on with */}
        <Box p={viewMode === 'player' ? '0' : { initial: '3', md: '5' }} style={{ flex: 1, minWidth: 0 }}>
          {viewMode === 'player' ? (
            <JukeboxView
              songs={playableSongs}
              folderName={folderName}
              isDarkMode={isDarkMode}
              onPractised={setTally}
              onOpenPractice={goToPractice}
              practicePath={songPath}
              onDataChanged={loadData}
              silentCount={visibleSongs.length - playableSongs.length}
            />
          ) : (
          <>
          <div className="home-kinds">
            <Segments options={KINDS} value={kind.id} onChange={chooseKind} aria-label="What to show" />
          </div>
          {activeFilters.length > 0 && (
            <div className="home-having" role="group" aria-label="Filters">
              {activeFilters.map(item => (
                <ControlButton key={`${item.facetId} ${item.id}`} onClick={() => dropFilter(item)} aria-label={`Stop filtering by ${item.label}`}>
                  {item.label} <span aria-hidden="true">✕</span>
                </ControlButton>
              ))}
            </div>
          )}
          {hasShelf && <StarterShelf projects={shownProjects} onOpenProject={openProject} starters={starters} link={songLink} onHide={() => showShelf(false)} />}
          <Flex align="center" justify="between" mb="4" gap="3" wrap="wrap">
            <Heading size="3" color="gray" weight="medium">
              {selectedTagId === 'all'
                ? ({ tunes: 'All tunes', mine: 'My list' }[kind.id] || 'All songs')
                : selectedTagId === 'untagged'
                  ? 'Untagged'
                  : leafName(tagsById[selectedTagId]?.name) || 'Songs'}
              <Text size="2" color="gray" ml="2">
                {visibleSongs.length.toLocaleString()}
              </Text>
            </Heading>
            <Flex gap="2" className="home-heading-end">
              <Button size="3" variant="soft" onClick={() => { onOpenSets(); track('sets.open'); }}>Sets</Button>
              <Button size="3" variant="soft" onClick={() => { onOpenSessions(); track('sessions.open'); }}>Sessions</Button>
            </Flex>
          </Flex>

          {/* A new choice fades in rather than snapping */}
          <div key={`${kind.id} ${viewMode} ${selectedTagId}`} className="home-results">
          {kind.id === 'mine' && !visibleSongs.length && !search && !activeFilters.length && selectedTagId === 'all' ? (
            <p className="mine-empty">This is for the ones you want to learn, are learning, or can already play. Open a tune and press “Add to my list”, or use the menu on any card.</p>
          ) : visibleSongs.length === 0 ? (
            <Flex direction="column" align="center" gap="2" py="9">
              <Text size="3" color="gray">
                {search ? `Nothing matches “${search}”` : activeFilters.length ? 'Nothing here fits all of those filters. Try taking one off' : kind.id === 'tunes' ? 'No tunes without words here yet' : 'Nothing here yet'}
              </Text>
              {!search && !activeFilters.length && kind.id !== 'tunes' && (
                <Button variant="soft" onClick={openNewSong}>Add one</Button>
              )}
            </Flex>
          ) : kind.id === 'mine' ? (
            <>
              {groupMine(visibleSongs).map(group => (
                <section key={group.id} className="mine-group">
                  <div className="mine-head">
                    <h2>{group.title}<span>{group.songs.length}</span></h2>
                    <PlayGroup group={group} onPlay={onPlayList} />
                  </div>
                  {group.note && <p>{group.note}</p>}
                  {songList(group.songs)}
                </section>
              ))}
              {suggestions.length > 0 && <StarterShelf title="You might like these next" starters={suggestions} link={songLink} />}
            </>
          ) : songList(drawnSongs)}
          {drawnSongs.length < visibleSongs.length && <div ref={moreRef} style={{ height: 1 }} />}
          </div>
          </>
          )}
        </Box>
      </Flex>

      {project && (
        <ProjectSheet
          project={project}
          link={songLink}
          onPlay={(name, list) => { onPlayList(name, list); track('playlist', `project.${project.id}`); }}
          onAdd={addToList}
          onClose={() => openProject(null)}
        />
      )}
      {isWhyOpen && <WhyDialog onClose={() => setIsWhyOpen(false)} />}

      {/* Song dialog */}
      <Dialog.Root
        open={isSongDialogOpen}
        onOpenChange={(open) => {
          setIsSongDialogOpen(open);
          if (!open) { setEditingSong(null); setDraft(emptyDraft); }
        }}
      >
        <Dialog.Content maxWidth="640px">
          <Dialog.Title>{editingSong ? `Edit “${editingSong.title}”` : 'New song or tune'}</Dialog.Title>
          <Flex direction="column" gap="3" mt="4">
            <TextField.Root
              size="3"
              placeholder="Title"
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              autoFocus
            />
            <TextField.Root
              size="3"
              placeholder="Who it’s from (optional)"
              value={draft.artist}
              onChange={(event) => setDraft({ ...draft, artist: event.target.value })}
            />
            <Box>
              <TextField.Root
                size="3"
                placeholder="YouTube link (optional)"
                value={draft.youtubeUrl}
                onChange={(event) => setDraft(current => ({
                  ...current,
                  youtubeUrl: event.target.value,
                  // Offer the fetch as soon as the link looks right, for new songs
                  fetchBackingTrack: !editingSong && isYouTubeLink(event.target.value)
                }))}
              />
              {isYouTubeLink(draft.youtubeUrl) && (
                <Text as="label" size="2" mt="2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={draft.fetchBackingTrack}
                    onChange={(event) => setDraft({ ...draft, fetchBackingTrack: event.target.checked })}
                  />
                  Make a backing track from this, with the singing kept separate
                </Text>
              )}
            </Box>
            <Grid columns={{ initial: '1', sm: '2' }} gap="3">
              <TextField.Root
                size="3"
                placeholder="Ultimate Guitar link (chords)"
                value={draft.ultimateGuitarUrl}
                onChange={(event) => setDraft({ ...draft, ultimateGuitarUrl: event.target.value })}
              />
              <TextField.Root
                size="3"
                placeholder="Soundslice link (notes)"
                value={draft.soundsliceUrl}
                onChange={(event) => setDraft({ ...draft, soundsliceUrl: event.target.value })}
              />
            </Grid>

            <QuillEditor
              value={draft.content}
              onChange={(value) => setDraft(current => ({ ...current, content: value }))}
              placeholder="Words and chords, if it has any…"
              isDarkMode={isDarkMode}
            />

            <Box>
              <label className="ctl-button ctl-file">
                <input type="file" accept=".xml,.musicxml,.mxl" multiple onChange={(event) => { const scoreFiles = [...event.target.files]; setDraft(current => ({ ...current, scoreFiles })); }} />
                {draft.scoreFiles.length ? draft.scoreFiles.map(file => file.name).join(', ') : 'Add sheet music'}
              </label>
              <Text as="div" size="2" color="gray" mt="2">A MusicXML file, which most music apps can save. Only the title is needed, and the rest can come later.</Text>
            </Box>

            <Box>
              <Text as="div" size="1" weight="bold" color="gray" mb="2" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Tags
              </Text>
              <Flex gap="2" wrap="wrap">
                {tags.map(tag => {
                  const isOn = draft.tagIds.includes(tag.id);
                  return (
                    <Badge
                      key={tag.id}
                      variant={isOn ? 'solid' : 'soft'}
                      color={isOn ? undefined : 'gray'}
                      radius="full"
                      size="2"
                      style={{ cursor: 'pointer' }}
                      onClick={() => toggleDraftTag(tag.id)}
                    >
                      {tag.name}
                    </Badge>
                  );
                })}
                <Badge
                  variant="outline"
                  color="gray"
                  radius="full"
                  size="2"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setTagDialog({ mode: 'new', name: '' })}
                >
                  + New tag
                </Badge>
              </Flex>
            </Box>

            <Separator size="4" />

            <Flex gap="3" justify="end">
              <Dialog.Close>
                <Button variant="soft" color="gray">Cancel</Button>
              </Dialog.Close>
              <Button onClick={saveSong} disabled={!draft.title.trim() || isSavingSong}>
                {isSavingSong ? 'Saving…' : 'Save'}
              </Button>
            </Flex>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>

      <FilterSheet
        isOpen={isFilterOpen}
        onOpenChange={setIsFilterOpen}
        songs={foundSongs}
        facetsOf={facetsOf}
        filters={filters}
        onChange={(next, what) => { setFilters(next); track('home.filter', what); }}
        genres={genres}
        genreId={genreId}
        onGenre={onSelectTag}
        inGenre={inTag}
        shownCount={visibleSongs.length}
      />

      <OriginsDialog
        song={originsSong}
        isOpen={!!originsSong}
        onOpenChange={(open) => { if (!open) setOriginsSong(null); }}
        onSaved={(facts) => setSongs(list => list.map(item => (item.id === originsSong.id ? { ...item, ...facts } : item)))}
      />

      {/* The practice tally, all in one place */}
      <Dialog.Root open={isTallyOpen} onOpenChange={setIsTallyOpen}>
        <Dialog.Content maxWidth="560px">
          <Dialog.Title>Practice tally</Dialog.Title>
          <Text as="div" size="2" color="gray" mb="3">
            A mark for each time you spent {PRACTICE_MINUTES} minutes or more with something, on this device. It’s a record, not a target.
          </Text>

          {(() => {
            const counted = songs
              .map(song => ({ song, count: tallyFor(tally, song.id) }))
              .filter(row => row.count > 0)
              .sort((a, b) => b.count - a.count);
            const total = counted.reduce((sum, row) => sum + row.count, 0);

            if (counted.length === 0) {
              return <Text size="2" color="gray">Nothing here yet. Spend {PRACTICE_MINUTES} minutes with any song or tune and it gets a mark.</Text>;
            }

            return (
              <Box>
                <Flex direction="column" gap="2" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
                  {counted.map(({ song, count }) => (
                    <Flex key={song.id} align="center" justify="between" gap="3">
                      <Box style={{ minWidth: 0, flex: '0 0 40%' }}>
                        <Text as="div" size="2" truncate>{song.title}</Text>
                        {song.artist && <Text as="div" size="1" color="gray" truncate>{song.artist}</Text>}
                      </Box>
                      <Box style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                        <TallyMarks count={count} max={6} color="var(--accent-11)" />
                      </Box>
                      <Text size="2" weight="bold" style={{ fontVariantNumeric: 'tabular-nums', minWidth: 28, textAlign: 'right' }}>
                        {count}
                      </Text>
                    </Flex>
                  ))}
                </Flex>

                <Separator size="4" my="3" />
                <Flex justify="between">
                  <Text size="2" color="gray">
                    {counted.length} {counted.length === 1 ? 'song' : 'songs'} practised
                  </Text>
                  <Text size="2" weight="bold" style={{ fontVariantNumeric: 'tabular-nums' }}>{total} in all</Text>
                </Flex>
              </Box>
            );
          })()}

          <Flex justify="end" mt="4">
            <Dialog.Close>
              <Button variant="soft" color="gray">Close</Button>
            </Dialog.Close>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>

      {/* Tag dialog */}
      <Dialog.Root open={!!tagDialog} onOpenChange={(open) => { if (!open) setTagDialog(null); }}>
        <Dialog.Content maxWidth="400px">
          <Dialog.Title>
            {tagDialog?.mode === 'edit' ? 'Rename tag' : tagDialog?.parent ? `New subgroup of ${leafName(tagDialog.parent)}` : 'New tag'}
          </Dialog.Title>
          <Flex direction="column" gap="4" mt="4">
            <TextField.Root
              size="3"
              placeholder="Tag name"
              value={tagDialog?.name || ''}
              onChange={(event) => setTagDialog(current => ({ ...current, name: event.target.value }))}
              onKeyDown={(event) => { if (event.key === 'Enter') saveTag(); }}
              autoFocus
            />
            <Flex gap="3" justify="end">
              <Dialog.Close>
                <Button variant="soft" color="gray">Cancel</Button>
              </Dialog.Close>
              <Button onClick={saveTag} disabled={!tagDialog?.name.trim()}>
                {tagDialog?.mode === 'edit' ? 'Save' : 'Create'}
              </Button>
            </Flex>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>

      <style>{`
        /* The sidebar is a drawer on a phone and a column from md up */
        .home-sidebar {
          position: fixed;
          top: var(--home-bar-height);
          bottom: 0;
          left: 0;
          z-index: 19;
          transform: translateX(-100%);
          overflow-y: auto;
          overscroll-behavior: contain;
          /* Room to bring the last row up past a browser's own toolbar */
          padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
          transition: transform 320ms var(--ctl-ease);
        }
        .home-sidebar.is-open { transform: translateX(0); }
        @media (min-width: 768px) {
          .home-sidebar { position: sticky; top: var(--home-bar-height); transform: none; overflow: visible; padding-bottom: 0; }
          .home-menu-button { display: none !important; }
          .home-scrim { display: none !important; }
        }
        /* The whole card opens the song; what sits on it is lifted above */
        .home-song { position: relative; }
        .home-song-link { color: inherit; text-decoration: none; }
        .home-song-link::after { content: ''; position: absolute; inset: 0; border-radius: inherit; }
        .home-song-link:focus-visible { outline: none; }
        .home-song-link:focus-visible::after { outline: 2px solid var(--accent-8); outline-offset: -2px; }
        .home-song-menu, .home-status, .home-song .rt-Badge { position: relative; z-index: 1; }
        .home-song-menu { width: 44px !important; height: 44px !important; margin: 0 !important; padding: 0 !important; flex-shrink: 0; }
        .home-card { padding: 12px 8px 4px 16px !important; }
        .home-card .home-song-menu { margin-top: -4px !important; }
        .home-card-foot { padding-right: 12px; }
        .home-card-tags { flex: 1; min-width: 0; overflow: hidden; }
        .home-side-row {
          display: flex;
          align-items: center;
          gap: 8px;
          height: 44px;
          padding: 0 8px;
          border: 0;
          background: none;
          color: var(--gray-12);
          font: inherit;
          font-size: 14px;
          cursor: pointer;
        }
        .home-assets { color: var(--gray-10); }
        .home-assets span { display: flex; }
        /* Fixed widths, so the columns of the list line up down the page */
        .home-list-assets { width: 40px; display: flex; justify-content: flex-end; }
        .home-list-tally { width: 72px; display: flex; justify-content: flex-end; }
        .home-sort { margin-left: auto; }
        .home-status {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-width: 44px;
          height: 44px;
          margin: 0;
          padding: 0;
          border: 0;
          background: none;
          color: var(--gray-11);
          font: inherit;
          font-size: 13px;
          cursor: pointer;
          flex-shrink: 0;
        }
        .home-list-row .home-status { width: 108px; }
        .home-kinds { max-width: 420px; margin-bottom: 16px; }
        .home-view-switch { flex: none; }
        .home-view-switch .ctl-button { width: 44px; padding: 0; }
        /* Quiet: how the songs look matters less than which are shown */
        .home-view-switch .ctl-button.is-on { color: var(--gray-12); }
        .home-view-switch .ctl-thumb { background: var(--gray-a5); }
        .home-results { animation: fade-in 200ms ease-out; }
        .home-scrim { animation: fade-in 200ms ease-out; }
        .home-having .ctl-button { animation: fade-in 200ms ease-out; }
        .home-card { transition: transform 260ms var(--ctl-ease); }
        .home-card:has(.home-song-link:active) { transform: scale(0.98); transition-duration: 60ms; }
        @media (prefers-reduced-motion: reduce) {
          .home-sidebar { transition: none; }
          .home-view-switch .ctl-button.is-on { background: var(--gray-a5) !important; }
          .home-card:has(.home-song-link:active) { transform: none; background: var(--gray-a3); }
        }
        .home-fold { display: flex; align-items: center; justify-content: center; width: 44px; height: 36px; margin: -4px 0; border: 0; background: none; color: var(--gray-11); cursor: pointer; }
        .home-fold svg { transition: transform 0.15s; }
        .home-fold.is-open svg { transform: rotate(90deg); }
        .home-having { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
        .home-having .ctl-button { padding: 0 14px; gap: 8px; }
        .home-search .home-filter { width: 44px; height: 44px; flex: none; }
        /* Rows off the screen are not laid out, so a thousand tunes scroll like ten */
        .home-song { content-visibility: auto; contain-intrinsic-size: auto 64px; }
        .home-heading-end .rt-Button, .home-heading-end .rt-SelectTrigger { height: 44px; }
        .home-status:focus-visible { outline: 2px solid var(--accent-8); border-radius: 6px; }
        @media (hover: hover) { .home-song:hover { background: var(--gray-a2); } }
        .home-topbar .rt-IconButton, .home-topbar .home-new, .home-topbar .rt-SelectTrigger, .home-topbar .rt-TextFieldRoot { height: 44px; }
        .home-topbar .rt-IconButton:not(.home-search *) { width: 44px; margin: 0; padding: 0; }
        @media (max-width: 640px) {
          .home-new-label { display: none; }
          .home-new { width: 44px; padding: 0 !important; }
          /* Everything after the name sits against the right-hand edge */
          .home-topbar { column-gap: 8px !important; }
          .home-topbar .rt-Heading { flex: 1; }
          /* The bar has room for the view switch or the tally, not both; the
             tally is in the drawer, which is a tap away either way. */
          .home-tally-button, .home-theme-button { display: none !important; }
          /* The lines of the icon, not its empty edge, meet the margin */
          .home-menu-button { margin-left: -12px !important; }
          .home-sidebar .rt-Flex .rt-Flex { min-height: 44px; }
          /* A list row on a phone keeps the title, status and the way in */
          .home-list-tags, .home-list-tally { display: none !important; }
          .home-list-assets { display: none; }
          .home-list-row .home-status { width: 44px; justify-content: center; }
          .home-list-row .home-status .common-word { display: none; }
          /* A phone bar has no width left for the search box beside the
             buttons, so it gets a row of its own under them */
          .home-topbar { row-gap: var(--space-2) !important; }
          /* The search and the sort share it, after a break in the row */
          .home-row-break { display: block !important; order: 9; flex-basis: 100%; height: 0; }
          .home-search { order: 10; flex: 1 1 0 !important; max-width: none !important; }
          .home-sort { order: 11; margin-left: 0; }
          /* 16px stops iOS zooming the page when the box is tapped */
          .home-search input { font-size: 16px; }
        }
      `}</style>
    </Box>
  );
}
