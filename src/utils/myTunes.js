import { loadOpened } from './recentlyOpened';

// Somebody's own list: what they want to learn, are learning, and can play.
// There are no scores. The only thing worked out is which tunes have been left
// alone long enough to be worth another look.
export const STATUSES = [
  { id: 'want', label: 'Want to learn' },
  { id: 'learning', label: 'Learning' },
  { id: 'learned', label: 'Can play' }
];
export const statusOf = (song) => STATUSES.find(status => status.id === song?.status) || null;

const SINCE_KEY = 'songStatusSince';
const REST = 30 * 24 * 60 * 60 * 1000;

const loadSince = () => {
  try {
    return JSON.parse(localStorage.getItem(SINCE_KEY)) || {};
  } catch {
    return {};
  }
};
export const markStatus = (songId) => localStorage.setItem(SINCE_KEY, JSON.stringify({ ...loadSince(), [songId]: Date.now() }));

/** The list in the order it is useful in, leaving out what is empty */
export const groupMine = (songs, now = Date.now()) => {
  const opened = loadOpened();
  const since = loadSince();
  const lastSeen = (song) => Math.max(opened[song.id] || 0, since[song.id] || 0);
  // One never opened on this device may have been played yesterday on another
  const isResting = (song) => song.status === 'learned' && lastSeen(song) > 0 && now - lastSeen(song) > REST;
  return [
    { id: 'learning', title: 'Learning', songs: songs.filter(song => song.status === 'learning') },
    { id: 'again', title: 'Worth another look', note: 'You can play these, and it’s been a while. They come back quickly.', songs: songs.filter(isResting).sort((a, b) => lastSeen(a) - lastSeen(b)) },
    { id: 'want', title: 'Want to learn', songs: songs.filter(song => song.status === 'want') },
    { id: 'learned', title: 'Can play', songs: songs.filter(song => song.status === 'learned' && !isResting(song)) }
  ].filter(group => group.songs.length);
};

/** Up to three to go on to: the kinds somebody already plays, that others are likely to know */
export const mightLike = (songs, facetsOf, sameTune = () => []) => {
  const mine = songs.filter(statusOf);
  const skip = new Set(mine.flatMap(song => [song.id, ...sameTune(song.id)]));
  const played = {};
  for (const song of mine) for (const type of facetsOf(song).type) played[type] = (played[type] || 0) + 1;
  const kinds = Object.keys(played).filter(type => !type.startsWith('Other')).sort((a, b) => played[b] - played[a]);
  const found = [];
  for (let turn = 0; found.length < 3 && turn < 3; turn++) {
    for (const type of kinds) {
      const next = found.length < 3 && songs.find(song => !skip.has(song.id) && facetsOf(song).type.includes(type) && facetsOf(song).level.includes('standard'));
      if (!next) continue;
      skip.add(next.id);
      sameTune(next.id).forEach(id => skip.add(id));
      found.push({ song: next, why: `You have ${type.toLowerCase().replace('o’c', 'O’C')} on your list, and plenty of people know this one.` });
    }
  }
  return found;
};
