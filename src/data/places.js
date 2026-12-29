// Where a song or tune is from, as somewhere to look rather than as a finding:
// most tunes are here because one country's collection printed them, and tunes
// have always crossed the water. A place chosen in the app always comes first.
import { titleKey } from './commonness';

export const PLACES = [
  { id: 'Ireland', people: 'Irish' },
  { id: 'Scotland', people: 'Scottish Scots' },
  { id: 'England', people: 'English' },
  { id: 'America', people: 'American USA United States' },
  { id: 'Canada', people: 'Canadian' },
  { id: 'Wales', people: 'Welsh' }
];

// The collections tunes were brought in from. An imported tune's id starts with
// its collection.
const VILLAGE = 'The Village Music Project';
const COLLECTIONS = [
  {
    start: 'oneill-', places: ['Ireland'],
    printed: 'Printed in Francis O’Neill’s Music of Ireland, Chicago, 1903, a collection of 1,850 pieces.',
    source: { title: 'Wikipedia: Francis O’Neill', url: 'https://en.wikipedia.org/wiki/Francis_O%27Neill' }
  },
  {
    start: 'athole-', places: ['Scotland'],
    printed: 'Printed in James Stewart-Robertson’s Athole Collection of the Dance Music of Scotland, Edinburgh, 1884.',
    source: { title: 'IMSLP: The Athole Collection', url: 'https://imslp.org/wiki/The_Athole_Collection_of_the_Dance_Music_of_Scotland_(Stewart-Robertson%2C_James)' }
  },
  {
    start: 'ryan-', places: ['America'],
    printed: 'Printed in William Bradbury Ryan’s Mammoth Collection, Boston, 1883.',
    source: { title: 'IMSLP: Ryan’s Mammoth Collection', url: 'https://imslp.org/wiki/Ryan%27s_Mammoth_Collection_(Ryan%2C_William_Bradbury)' }
  },
  {
    start: 'vmp-clare-', places: ['England'], county: 'Northamptonshire',
    printed: 'Written out by hand in the tune book of John Clare, Northamptonshire.',
    source: { title: `${VILLAGE}: John Clare`, url: 'https://www.village-music-project.org.uk/?page_id=396' }
  },
  {
    start: 'vmp-gibbons-', places: ['England'], county: 'Lincolnshire',
    printed: 'Written out by hand in the tune book of Joshua Gibbons, Lincolnshire.',
    source: { title: `${VILLAGE}: Joshua Gibbons`, url: 'https://www.village-music-project.org.uk/?page_id=492' }
  },
  {
    start: 'vmp-winder-', places: ['England'], county: 'Lancashire',
    printed: 'Written out by hand in the tune book of James Winder, Lancashire.',
    source: { title: `${VILLAGE}: James Winder`, url: 'https://www.village-music-project.org.uk/?page_id=713' }
  },
  {
    start: 'vmp-moore-', places: ['England'], county: 'Tyneside Northumberland',
    printed: 'Written out by hand in the tune book of John Moore, Tyneside.',
    source: { title: `${VILLAGE}: John Moore`, url: 'https://www.village-music-project.org.uk/?page_id=596' }
  },
  {
    start: 'oldtime-', places: ['America'],
    printed: 'From John Chambers’s collection of old-time tunes, which does not say where each was learned.',
    source: { title: 'John Chambers: Old-Timey Collection', url: 'http://trillian.mit.edu/~jc/music/abc/OldTime/' }
  }
];
export const collectionOf = (song) => COLLECTIONS.find(({ start }) => song?.id?.startsWith(start)) || null;

// Tunes from somewhere other than their collection. Ryan's marks its own
// ("Scotch"); the old-time ones are by judgement, being well-known Irish and
// Scottish tunes.
const listed = (start, numbers) => numbers.split(' ').map(number => start + number);
const ELSEWHERE = {
  Scotland: [
    ...listed('ryan-', '0048 0076 0095 0111 0144 0178 0222 0268 0294 0458 0481 0486 0503 0574 0575 0587 0597 0598 0609 0610 0660 0831 0937 0972 0980 1012 1014'),
    ...listed('oldtime-', '0152 0156 0178 0181')
  ],
  Ireland: [
    ...listed('ryan-', '0854'),
    ...listed('oldtime-', '0026 0039 0040 0042 0044 0048 0049 0050 0051 0052 0054 0061 0081 0109 0120 0161 0168 0177 0187 0212 0213 0214 0216 0236 0250 0259 0280')
  ]
};
const byId = Object.fromEntries(Object.entries(ELSEWHERE).flatMap(([place, ids]) => ids.map(id => [id, [place]])));

// The songs that were here first, by title and by judgement. What is not listed
// is American, apart from a few with no place to give.
const SONGS = [
  [['Ireland'], ['Be Good Or Be Gone', 'Down By The Salley Gardens', 'She Moved Through The Fair', 'The Lark in The Clear Air', 'The Rising of the Moon', 'The Wind That Shakes Barley']],
  [['England'], ['Beeswing', 'Cushie Butterfield', 'Hares on The Mountain', 'John Barley Corn (must die)', 'Place To Be', 'Spencer The Rover', 'The Lambton Worm', 'To be or not to be']],
  [['Scotland'], ['Tam Lin (Child 39)', 'Sir Patrick Spens (Child 58)', 'Willie O Winsbury']],
  [['Scotland', 'England'], ['The Water Is Wide', 'The Low Low Lands of Holland']],
  [['America', 'Scotland'], ['Black is The Colour Of My True Loves Hair']],
  [['America', 'Ireland'], ['Down in The Willow Garden']],
  [['America', 'England'], ['Pretty Polly']],
  [['Canada'], ['Peggy Gordon']],
  [[], ['May You Never', 'For Your Love', 'How Long Have I Been Waiting for You', 'Undertow', 'Sleeping Dogs', 'Firewalking', 'test']]
];
const byTitle = Object.fromEntries(SONGS.flatMap(([places, titles]) => titles.map(title => [titleKey(title), places])));
// A song added later has no place until it is given one
const wasHereFirst = (song) => Number(song.id?.match(/^text-(\d+)/)?.[1]) <= 1797061224524;

/** The places a song is from: chosen in the app, else worked out from the above */
export const placesOf = (song) =>
  song?.origins?.places ||
  byId[song?.id] ||
  collectionOf(song)?.places ||
  (song && wasHereFirst(song) ? byTitle[titleKey(song.title)] || ['America'] : []);

/** Everything a search for a place might say: "Ireland", "Irish", "Lancashire" */
export const placeWords = (song) => [
  ...placesOf(song).map(place => `${place} ${PLACES.find(item => item.id === place)?.people || ''}`),
  collectionOf(song)?.county || ''
].join(' ');
