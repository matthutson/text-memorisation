// Small things to take on: half a dozen pieces that belong together, in an order
// that builds. What's said about each comes from reading its notes or its chords
// in the version named here. Tunes are found by id and songs by title; any that
// aren't here are left out.
export const PROJECTS = [
  {
    id: 'irish', title: 'Six for an Irish session', kind: 'tunes',
    about: 'A polka, an air, two jigs, a hornpipe and a reel. Get these under your fingers and you’ll have one of each to join in with.',
    items: [
      { id: 'oldtime-0212', why: 'A polka. Two notes rocking back and forth, then a run down.' },
      { id: 'oneill-0677', why: 'An O’Carolan air. The second part ends just like the first, so you learn that bit once.' },
      { id: 'oldtime-0040', why: 'Your jig to lead with. It climbs a step at a time, then bounces.' },
      { id: 'oneill-0795', why: 'A second jig, to follow the first. Its two parts share an ending as well.' },
      { id: 'oneill-1700', why: 'A hornpipe. It looks a lot, but only two bars of the second part are new.' },
      { id: 'oneill-1418', why: 'A reel to finish on. Its opening bar comes round three times in the first part.' }
    ]
  },
  {
    id: 'oldtime', title: 'Six old-time fiddle tunes', kind: 'tunes',
    about: 'These go round and round, and that’s the pleasure of them. Stay on one until it plays itself.',
    items: [
      { id: 'oldtime-0068', why: 'Only six different notes, with long ones to rest on.' },
      { id: 'oldtime-0238', why: 'Six notes again, and hardly a leap between them.' },
      { id: 'oldtime-0060', why: 'A slower one. Long notes, and time to make each of them sound good.' },
      { id: 'oldtime-0200', why: 'It runs up and down like water, with one note you won’t see coming.' },
      { id: 'oldtime-0165', why: 'It’s in A, with a G where your ear expects a G sharp. That’s where the bite comes from.' },
      { id: 'oldtime-0252', why: 'The big one, with quick runs in both parts. Worth every hour.' }
    ]
  },
  {
    id: 'scottish', title: 'Six from a Scottish book', kind: 'tunes',
    about: 'All from the Athole Collection, printed in 1884. The first one, you already know.',
    items: [
      { id: 'athole-0024', why: 'You can sing it, so you’re halfway there. Here it’s a strathspey, with a snap in the rhythm.' },
      { id: 'athole-0455', why: 'Only eight different notes, and it keeps coming home to the same one.' },
      { id: 'athole-0311', why: 'Short and bright. Four bars to each part.' },
      { id: 'athole-0713', why: 'Known elsewhere as Miss McLeod’s Reel. O’Neill’s Irish book has its two parts the other way round.' },
      { id: 'athole-0784', why: 'It plants its feet on three steady notes, then climbs.' },
      { id: 'athole-0247', why: 'A reel to finish. The first bar says the same thing twice, which gives your hands a head start.' }
    ]
  },
  {
    id: 'english', title: 'Six from old English notebooks', kind: 'tunes',
    about: 'Players wrote these down by hand, for themselves, about two hundred years ago. One of them was the poet John Clare.',
    items: [
      { id: 'vmp-gibbons-034', why: 'Nine quick beats to a bar, but only six different notes. The first three bars are all the same.' },
      { id: 'vmp-clare-103', why: 'From John Clare’s notebook. You may know it as The Girl I Left Behind Me.' },
      { id: 'vmp-moore-061', why: 'A jig that skips along: long, short, long, short.' },
      { id: 'vmp-clare-250', why: 'Another of Clare’s. The second part ends with something you’ve already learnt.' },
      { id: 'vmp-gibbons-113', why: 'Dotted and steady. The second part leaps up, then walks back down.' },
      { id: 'vmp-winder-317', why: 'The longest of the six, with a reach up to a high D.' }
    ]
  },
  {
    id: 'soldiers-joy', title: 'One tune, six ways', kind: 'tunes', blurb: 'Soldier’s Joy, from six different books.',
    about: 'Soldier’s Joy, as six different books have it, all in the same key. Play them one after another and listen for what each person changed. Then change something yourself.',
    items: [
      { id: 'vmp-gibbons-064', why: 'Lincolnshire, 1823. Written out by hand.' },
      { id: 'vmp-moore-022', why: 'Tyneside, 1841. Another handwritten book.' },
      { id: 'ryan-0914', why: 'America, 1883, from Ryan’s Mammoth Collection.' },
      { id: 'athole-0844', why: 'Scotland, 1884, from the Athole Collection.' },
      { id: 'oneill-1642', why: 'Ireland, from O’Neill’s big collection. He puts it with the hornpipes.' },
      { id: 'oldtime-0252', why: 'As old-time players have it now.' }
    ]
  },
  {
    id: 'singing', title: 'Six songs, three chords', kind: 'songs',
    about: 'Every one of these is G, C and D, or fewer. Once your hands know the changes you can look up and sing.',
    items: [
      { title: 'Tom Dooley', why: 'Two chords, G and D. A dark story to a plain tune.' },
      { title: 'My Home\'s Across The Smoky Mountains', why: 'The same two chords, so now you have two songs.' },
      { title: 'Worried Man Blues', why: 'Here’s C. It’s only needed once each time round.' },
      { title: 'Long Journey Home', why: 'All three chords, and a chorus people pick up straight away.' },
      { title: 'Swing Low Sweet Chariot', why: 'Take it slowly and leave room for other voices.' },
      { title: 'Angel Band', why: 'One to end the night on, quietly.' }
    ]
  }
];

/** The projects with the songs themselves in place, leaving out any that are mostly missing */
export const findProjects = (songs) => {
  const byId = new Map(songs.map(song => [song.id, song]));
  const byTitle = new Map(songs.filter(song => song.content?.trim()).map(song => [song.title.trim().toLowerCase(), song]));
  return PROJECTS.map(project => ({
    ...project,
    items: project.items.flatMap(({ id, title, why }) => {
      const song = id ? byId.get(id) : byTitle.get(title.toLowerCase());
      return song ? [{ song, why }] : [];
    })
  })).filter(project => project.items.length > 2);
};
