import { audioContext } from './fiddle';
import { songContext } from './songAudio';
import { STATUSES, statusOf } from './myTunes';

// A playlist opens one song after another and plays each as it comes: the
// backing track where there is one, the tune on the fiddle where there isn't.

/** How a song can be heard: 'track', 'score', or null when it has neither */
export const playsBy = (song) => {
  if (song?.stems?.length) return 'track';
  return song?.scores?.length ? 'score' : null;
};
export const playable = (songs) => songs.filter(playsBy);

/** The list a song belongs to. One that is on none goes with what's being learnt */
export const listAround = (song, songs) => {
  const { id, label } = statusOf(song) || STATUSES.find(status => status.id === 'learning');
  return { name: label, ids: playable(songs.filter(item => item.status === id)).map(item => item.id) };
};

/**
 * Called from the press that starts a playlist. An iPhone only lets sound begin
 * from a press, and there isn't one when the next song comes round by itself.
 */
export const wakeSound = () => [audioContext(), songContext()].forEach(context => context.resume().catch(() => {}));
