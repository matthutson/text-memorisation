// What a session says about itself. The choices are the questions a newcomer
// has before walking in; everything is optional, and what is left empty is
// left off the page.
export const CHOICES = {
  joining: { label: 'Joining', options: ['Open to all', 'Invite only'] },
  level: { label: 'Experience', options: ['All levels', 'Beginners', 'Improvers', 'Experienced'] },
  pace: { label: 'Pace', options: ['Slow', 'Steady', 'Mixed', 'Fast'] },
  music: { label: 'Tunes or songs', options: ['Instrumental only', 'Songs welcome', 'Mostly songs'] },
  listeners: { label: 'Just listening', options: ['Welcome', 'Players only'] },
  sheetMusic: { label: 'Sheet music and phones', options: ['Fine', 'Keep it discreet', 'By ear only'] },
  recording: { label: 'Recording', options: ['Fine', 'Ask first', 'No recording'] }
};

export const BASICS = ['joining', 'level', 'pace', 'music', 'listeners'];
export const HOUSE_RULES = ['sheetMusic', 'recording'];

// The written parts, in the order they are read
export const NOTES = {
  sets: { label: 'Starting tunes and sets', placeholder: 'Who starts, how long sets are, how the next tune is chosen' },
  instruments: { label: 'Instruments', placeholder: 'Anything there is a limit on, such as one guitar or bodhrán at a time' }
};

const DOS = [
  'Say hello and ask before you join in',
  'Tune up before you sit down, or ask someone for a note. People are glad to give one',
  'Listen first, and play at a volume where you can hear everyone else',
  'Let whoever started the set choose the next tune',
  'Leave room for quieter players to start something'
];
const DONTS = [
  'Feel you have to play every tune. Sitting one out to listen is how everyone learns them',
  'Start a new tune while a set is still going, as the player leading it has the next one ready',
  'Practise between tunes. The quiet is when people talk, tune up and think of the next one',
  'Comment on someone’s playing or tuning unless they ask. It takes nerve to play in front of people',
  'Sit down before asking if the seat is free. Some people have had the same one for years'
];
// How these were first put. Sessions saved with them show the new words,
// unless they were changed by hand.
const REWORDED = Object.fromEntries([
  'Play along to a tune you don’t know: sit it out and listen',
  'Start another tune while a set is still going',
  'Noodle between tunes',
  'Comment on someone’s playing or tuning unless they ask',
  'Take a seat without checking whose it is'
].map((old, i) => [old, DONTS[i]]));
const BEGINNERS =
  'Come once just to listen. Learn two or three tunes from the list below well enough to play without stopping, ' +
  'then ask someone to start one with you. Nobody minds a mistake, and sitting out is always fine.';

/** A session's details, with any of the first wording brought up to date */
export const reworded = (details = {}) => {
  const renew = (list) => list?.map(line => (Object.hasOwn(REWORDED, line) ? REWORDED[line] : line === 'Tune up before you sit down' ? DOS[1] : line));
  return { ...details, dos: renew(details.dos), donts: renew(details.donts) };
};

export const newSessionDetails = () => ({
  joining: 'Open to all',
  level: 'All levels',
  listeners: 'Welcome',
  recording: 'Ask first',
  dos: DOS,
  donts: DONTS,
  beginners: BEGINNERS,
  notes: {
    sets: 'Usually two or three tunes, played three times each. Whoever starts the set leads the changes.',
    instruments: 'One guitar or drum at a time, so the tune can be heard.'
  }
});

export const brixtonHill = () => ({
  name: 'Brixton Hill session',
  details: {
    ...newSessionDetails(),
    music: 'Songs welcome',
    flavour: 'A wide range of fiddle tunes from a variety of traditions'
  }
});
