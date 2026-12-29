// The words this music uses, each in plain ones. They are shown where the word
// is met, to anyone who presses it. Nobody has to say they don't know.
//
//  { id, title, says, more, scale, source }
//
// `says` is the one sentence that would do on its own. `more` is what it is
// good to know next. What can be heard is in wordSounds.json, the opening of a
// tune that is here, or is worked out from `scale`. Anything that is history
// rather than a description has its source.
import SOUNDS from './wordSounds.json';

// Steps up from the first note, in semitones
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];

export const WORD_GROUPS = [
  {
    id: 'kinds',
    title: 'Kinds of tune',
    words: [
      { id: 'Reels', title: 'Reel', says: 'A fast, running tune counted in two or four. It’s the one you’ll hear most.', more: 'The notes come in even groups of four. Players lean on some more than others, and that is where the lift comes from.' },
      { id: 'Jigs', title: 'Jig', says: 'A bouncing tune where each beat splits into three.', more: 'Two beats to the bar. Try saying “jiggety jiggety” along with it.' },
      { id: 'Slip jigs', title: 'Slip jig', says: 'A jig with three beats to the bar instead of two.', more: 'The extra beat makes it feel as if it glides round rather than marching on.' },
      { id: 'Hornpipes', title: 'Hornpipe', says: 'Counted like a reel, but slower and with more swagger.', more: 'Books often print the notes even, as this one does. Many players make them long and short, which is what you’ll hear here.' },
      { id: 'Polkas', title: 'Polka', says: 'A quick, plain two in a bar, with few notes and a strong beat.', more: 'The dance came from Bohemia, now in the Czech Republic, in the 1800s, and players elsewhere made it their own.', source: { title: 'The Polka as a Czech National Symbol, Open Book Publishers', url: 'https://books.openbookpublishers.com/10.11647/obp.0174/ch5.xhtml' } },
      { id: 'Slides', title: 'Slide', says: 'A quick tune in threes, like a jig with longer strides.', more: 'You’ll hear them most from players in Cork and Kerry.' },
      { id: 'Strathspeys', title: 'Strathspey', says: 'A Scottish tune counted in four, full of short notes snapping into long ones.', more: 'That short-long snap is called a Scotch snap. The name is from the strath, or valley, of the River Spey.', source: { title: 'Strathspey, A Dictionary of Music and Musicians', url: 'https://en.wikisource.org/wiki/A_Dictionary_of_Music_and_Musicians/Strathspey' } },
      { id: 'Waltzes', title: 'Waltz', says: 'Three beats to the bar, with the weight on the first.', more: 'Count one, two, three and sway on the one.' },
      { id: 'Marches', title: 'March', says: 'A steady tune you could walk to.' },
      { id: 'Airs', title: 'Air', says: 'A tune played for its melody rather than for dancing.', more: 'Many are the tunes of songs. Slow ones are often played freely, breathing where a singer would.' },
      { id: 'O’Carolan', title: 'O’Carolan', says: 'Tunes by Turlough O’Carolan, an Irish harper who lived from 1670 to 1738.', more: 'He lost his sight to smallpox at about 18, and travelled Ireland with his harp. Many of his tunes are named after the people he wrote them for.', source: { title: 'Turlough O’Carolan, Comhaltas', url: 'https://comhaltas.ie/turlough_ocarolan_irish_harper/' } },
      { id: 'Other dances', title: 'Other dances', says: 'Tunes made for one particular dance, or for dances that are met less often now.', more: 'Country dances, minuets, quadrilles and the like.' }
    ]
  },
  {
    id: 'keys',
    title: 'Keys and modes',
    words: [
      { id: 'Key', title: 'Key', says: 'The note a tune feels at home on.', more: 'A tune “in D” usually comes to rest on D. Hum the last note and you have probably found it.' },
      { id: 'Mode', title: 'Mode', says: 'The set of notes a tune is made from, which gives it its colour.', more: 'Start on the same note, change one or two of the others, and the whole mood moves. Major and minor are the two people know best.' },
      { id: 'Major', title: 'Major', says: 'The bright, familiar one: do, re, mi.', scale: MAJOR },
      { id: 'Minor', title: 'Minor', says: 'Darker than major, because three of its notes are a little lower.', scale: [0, 2, 3, 5, 7, 8, 10, 12] },
      { id: 'Dorian', title: 'Dorian', says: 'Minor, but with one brighter note in it: the sixth.', more: 'Most tunes from Ireland and Scotland that people call minor are really this.', scale: [0, 2, 3, 5, 7, 9, 10, 12], source: { title: 'A Brief Tutorial on Musical Modes, John Chambers', url: 'https://trillian.mit.edu/~jc/doc/abc/Modes.html' } },
      { id: 'Mixolydian', title: 'Mixolydian', says: 'Major, but with the seventh note lowered, so it never quite settles.', more: 'It’s the natural scale of the Highland pipes, so you’ll hear it often in Scottish and Irish tunes.', scale: [0, 2, 4, 5, 7, 9, 10, 12], source: { title: 'A Brief Tutorial on Musical Modes, John Chambers', url: 'https://trillian.mit.edu/~jc/doc/abc/Modes.html' } },
      { id: 'Lydian', title: 'Lydian', says: 'Major, but with the fourth note raised, which leaves it floating.', scale: [0, 2, 4, 6, 7, 9, 11, 12] },
      { id: 'Phrygian', title: 'Phrygian', says: 'Minor, but with the second note lowered, which makes it brood.', scale: [0, 1, 3, 5, 7, 8, 10, 12] }
    ]
  },
  {
    id: 'playing',
    title: 'Learning and playing',
    words: [
      { id: 'Tune', title: 'Tune and song', says: 'A song has words. A tune doesn’t need any.', more: 'People at a session will usually be pleased you asked for either.' },
      { id: 'Part', title: 'Part', says: 'A section of a tune, usually eight bars, usually played twice.', more: 'Most dance tunes have two, called the A part and the B part. “Going to the B” means starting the second.' },
      { id: 'Bar', title: 'Bar', says: 'A small, equal stretch of music, marked off by upright lines.', more: 'In American English it’s a measure.' },
      { id: 'Speed', title: 'Beats a minute', says: 'How fast it goes: the number of times your foot would tap in a minute.', more: 'Slow is how everyone learns. Speed arrives by itself once your hands know the way.' },
      { id: 'Transpose', title: 'Moving the key', says: 'The same tune, started from a higher or lower note.', more: 'Each step here is one fret on a guitar. It’s useful for matching a singer, another version, or an instrument.' },
      { id: 'Tab', title: 'Tab', says: 'Music for guitar written as which string and which fret, rather than as notes.' },
      { id: 'Backing track', title: 'Backing track', says: 'A recording to play along with, split so you can turn each part up or down.', more: 'Each of the separate parts is called a stem.' }
    ]
  },
  {
    id: 'sessions',
    title: 'At a session',
    words: [
      { id: 'Session', title: 'Session', says: 'People meeting to play tunes and songs together, usually in a pub.', more: 'Someone starts, and whoever knows it joins in. Coming only to listen is part of it.', source: { title: 'Irish traditional music session, Wikipedia', url: 'https://en.wikipedia.org/wiki/Irish_traditional_music_session' } },
      { id: 'Set', title: 'Set', says: 'A few tunes played one after another without stopping.', more: 'Often two or three, each played two or three times round.' },
      { id: 'Changes', title: 'The changes', says: 'The moment a set moves from one tune to the next.', more: 'Watch whoever started it. A nod, a raised foot or a shout usually comes first. With guitarists, “the changes” can also mean the chords.' },
      { id: 'By ear', title: 'By ear', says: 'Learning by listening rather than from the page.', more: 'It’s a skill that grows with use, like any other. Reading music is a skill too, and neither one is cheating.' },
      { id: 'Bodhrán', title: 'Bodhrán', says: 'A round, handheld Irish frame drum. Say it “bow-rawn”, with bow as in cow.', source: { title: 'Bodhrán, Wikipedia', url: 'https://en.wikipedia.org/wiki/Bodhr%C3%A1n' } },
      { id: 'Common', title: 'Standard to rare', says: 'A guess at how likely other people are to know it.', more: 'It isn’t a mark of how good a tune is. A standard gets you joining in, and a rare one is a chance to bring something new.' },
      { id: 'Old-time', title: 'Old-time', says: 'Dance and home music of the American South, often fiddle and banjo together.', more: 'It grew from African, British, Irish and other traditions meeting.', source: { title: 'Old-time music, Wikipedia', url: 'https://en.wikipedia.org/wiki/Old-time_music' } }
    ]
  }
];

const WORDS = Object.fromEntries(WORD_GROUPS.flatMap(group => group.words.map(word => [word.id, word])));
export const wordFor = (id) => WORDS[id] || null;

const beatsUpTo = (length, beat, upbeat, bar) => {
  const beats = [];
  // Counted from the first full bar, back into the upbeat
  for (let at = upbeat - Math.floor(upbeat / beat + 1e-6) * beat; at < length - 1e-3; at += beat) {
    const inBar = (((at - upbeat) % bar) + bar) % bar;
    beats.push({ at, isFirst: inBar < 1e-3 || bar - inBar < 1e-3, length: beat });
  }
  return beats;
};

/** What a word sounds like, ready for the tune player, or null */
export const soundOf = (id) => {
  const word = wordFor(id);
  if (word?.scale) {
    // Up and down from D, resting on the last note
    const up = word.scale.map(step => 62 + step);
    const notes = [...up, ...up.slice(0, -1).reverse()].map((midi, i, all) => [midi, i === all.length - 1 ? 2 : 1]);
    return { ...timelineOf(notes), bpm: 150, hasClick: false, from: 'Up and down from D' };
  }
  const tune = SOUNDS[id];
  if (!tune) return null;
  const line = timelineOf(tune.notes);
  return {
    ...line,
    timeline: { ...line.timeline, beats: beatsUpTo(line.timeline.length, tune.beat, tune.upbeat, tune.bar) },
    bpm: tune.bpm,
    hasClick: true,
    song: tune.song,
    from: `The start of ${tune.title}`
  };
};

function timelineOf(notes) {
  let at = 0;
  const steps = notes.map(([midi, length]) => {
    const step = { at, source: at, notes: [{ midi, length, isGrace: false, isJoined: false, isShort: false }] };
    at += length;
    return step;
  });
  return { timeline: { steps, bars: [{ index: 0, start: 0, length: at }], beats: [], length: at } };
}
