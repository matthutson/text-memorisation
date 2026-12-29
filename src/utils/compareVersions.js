import { getCachedTexts } from './storage';
import { readKey } from '../data/facets';

const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const heightOf = (key) => {
  const tonic = readKey(key)?.tonic;
  return tonic ? NOTES[tonic[0]] + (tonic[1] === '♯' ? 1 : tonic[1] === '♭' ? -1 : 0) : null;
};
/** Frets from one key to another by the shorter way, or null if either isn't known */
export const stepsBetween = (from, to) => {
  const [a, b] = [heightOf(from), heightOf(to)];
  if (a === null || b === null) return null;
  return ((b - a + 18) % 12) - 6;
};

/** Everything here that is this tune: its own versions, then the other books' */
export const versionsToCompare = (song, versions, sameTune) => {
  const book = (item) => (item.artist || '').split(' · ')[0];
  const own = versions.map(version => ({
    id: version.id, score: version, key: version.key,
    label: versions.length > 1 ? version.name : 'The one on this page'
  }));
  if (!sameTune) return own;
  const ids = new Set(sameTune(song.id));
  const others = (getCachedTexts() || []).filter(item => ids.has(item.id)).flatMap(item => (item.scores || []).map(score => ({
    id: score.id, score, key: item.tuneVersions?.[score.id]?.key || '',
    label: `${book(item) || item.title}${item.title.toLowerCase() === song.title.toLowerCase() ? '' : `: ${item.title}`}`
  })));
  // Two from one book are told apart by number
  const count = {};
  return [...own, ...others].map(option => {
    count[option.label] = (count[option.label] || 0) + 1;
    return count[option.label] > 1 ? { ...option, label: `${option.label} (${count[option.label]})` } : option;
  });
};
