// The ways songs can be narrowed down. They are the ones tune archives and
// session players both sort by: kind of tune, place, key and mode, with how
// commonly it is played added, since that is what decides if a set will work.
import { COMMONNESS, commonnessOf } from './commonness';
import { originsOf } from './origins';
import { PLACES, placesOf, placeWords } from './places';
import { hasChords } from '../utils/chords';

// Each collection names its kinds of tune in its own way. These are the kinds a
// player would ask for, whichever genre the tune is in.
const TYPES = [
  { id: 'Reels', tags: ['Reels', 'Reels and breakdowns'] },
  { id: 'Jigs', tags: ['Jigs', 'Double jigs', 'Single jigs'] },
  { id: 'Slip jigs', tags: ['Slip jigs'] },
  { id: 'Hornpipes', tags: ['Hornpipes', 'Clogs'] },
  { id: 'Polkas', tags: ['Polkas'] },
  { id: 'Slides', tags: ['Slides'] },
  { id: 'Strathspeys', tags: ['Strathspeys', 'Flings'] },
  { id: 'Waltzes', tags: ['Waltzes'] },
  { id: 'Marches', tags: ['Marches'] },
  { id: 'Airs', tags: ['Airs and songs', 'Airs'] },
  { id: 'O’Carolan', tags: ["O'Carolan"] },
  { id: 'Other dances', tags: ['Country dances', 'Minuets and court dances', 'Quadrilles', 'Long dances', 'Walkarounds'] },
  { id: 'Other tunes', tags: ['Other tunes'] }
];
const typeByTag = Object.fromEntries(TYPES.flatMap(type => type.tags.map(tag => [tag, type.id])));

const TONICS = ['A', 'B♭', 'B', 'C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭'];
const MODES = [
  { id: 'Major', starts: /^(maj|ion|$)/ },
  { id: 'Minor', starts: /^(m$|min|aeo)/ },
  { id: 'Dorian', starts: /^dor/ },
  { id: 'Mixolydian', starts: /^mix/ },
  { id: 'Lydian', starts: /^lyd/ },
  { id: 'Phrygian', starts: /^phr/ }
];
/** "A minor", "Am" and "Bb" as a note and a mode, or null if it says neither */
export const readKey = (key = '') => {
  const [, note, sign = '', rest = ''] = key.trim().match(/^([A-Ga-g])([♭♯b#]?)\s*(.*)$/) || [];
  if (!note) return null;
  const mode = MODES.find(item => item.starts.test(rest === 'M' ? '' : rest.toLowerCase()));
  return { tonic: note.toUpperCase() + sign.replace('b', '♭').replace('#', '♯'), mode: mode?.id };
};

export const HAVING = [
  { id: 'lyrics', label: 'Lyrics', has: (song) => Boolean(song.content?.trim()) },
  { id: 'chords', label: 'Chords', has: (song) => hasChords(song.content) },
  { id: 'tune', label: 'Sheet music', has: (song) => (song.scores || []).length > 0 },
  { id: 'track', label: 'Backing track', has: (song) => (song.stems || []).length > 0 },
  { id: 'origins', label: 'A history', has: (song, notes) => Boolean(originsOf(song, notes)) }
];

const named = (ids) => ids.map(id => ({ id, label: id }));
export const FACETS = [
  { id: 'type', label: 'Kind of tune', options: named(TYPES.map(type => type.id)) },
  { id: 'place', label: 'Where it’s from', options: named(PLACES.map(place => place.id)) },
  { id: 'level', label: 'How common at sessions', options: COMMONNESS.map(({ id, label }) => ({ id, label })) },
  { id: 'tonic', label: 'Key', options: named(TONICS) },
  { id: 'mode', label: 'Mode', options: named(MODES.map(mode => mode.id)) },
  // Two of these ask for both; two of anything above ask for either
  { id: 'has', label: 'It has', needsAll: true, options: HAVING.map(({ id, label }) => ({ id, label })) }
];
export const NO_FILTERS = Object.fromEntries(FACETS.map(facet => [facet.id, []]));

/** What a song is under each heading, and the words a search looks through */
const readFacets = (song, tagNames, notes) => {
  const keys = Object.values(song.tuneVersions || {}).map(note => readKey(note?.key)).filter(Boolean);
  const origins = originsOf(song, notes);
  return {
    type: tagNames.map(name => typeByTag[name.split(' / ').pop()]).filter(Boolean),
    place: placesOf(song),
    level: [commonnessOf(song)?.id],
    tonic: keys.map(key => key.tonic),
    mode: keys.map(key => key.mode),
    has: HAVING.filter(item => item.has(song, notes)).map(item => item.id),
    words: [
      song.title, song.artist, ...tagNames, placeWords(song), notes?.sessionOf(song.id)?.name, origins?.otherNames
    ].filter(Boolean).join(' ').toLowerCase()
  };
};

/** Reads each song the first time it is asked about, and remembers it */
export const facetReader = (tagsById, notes) => {
  const known = new WeakMap();
  return (song) => {
    if (!known.has(song)) known.set(song, readFacets(song, (song.tagIds || []).map(id => tagsById[id]?.name || ''), notes));
    return known.get(song);
  };
};

/** `except` leaves one heading out, to count what each of its choices would show */
export const passes = (facets, filters, except = null) => FACETS.every(({ id, needsAll }) => {
  const wanted = filters[id];
  if (id === except || !wanted.length) return true;
  return needsAll ? wanted.every(item => facets[id].includes(item)) : wanted.some(item => facets[id].includes(item));
});

const SINGULAR = { Reels: 'Reel', Jigs: 'Jig', 'Slip jigs': 'Slip jig', Hornpipes: 'Hornpipe', Polkas: 'Polka', Slides: 'Slide', Strathspeys: 'Strathspey', Waltzes: 'Waltz', Marches: 'March', Airs: 'Air' };
/** What a tune is, in a few words that can each be asked about: { word, label } */
export const aboutTune = (song, version, tags, notes) => {
  const tagsById = Object.fromEntries(tags.map(tag => [tag.id, tag]));
  const facets = facetReader(tagsById, notes)(song);
  const kind = facets.type.find(type => type !== 'Other tunes');
  const key = readKey(version?.key);
  const level = commonnessOf(song);
  return [
    kind && { word: kind, label: SINGULAR[kind] || kind },
    key && { word: key.mode === 'Major' ? 'Key' : ['Key', key.mode], label: key.mode === 'Major' ? `In ${key.tonic}` : `In ${key.tonic} ${key.mode}` },
    level && { word: 'Common', label: level.label }
  ].filter(Boolean);
};
