// Sets other people play, each from somewhere it was written down or recorded.
// Which tunes go together is theirs; the version of each tune is one from here.
const SHREWSBURY = { name: 'Tuneworks, Shrewsbury Folk Festival, 2016', url: 'https://shrewsburyfolkfestival.co.uk/wp-content/uploads/TuneworksBook2016ed.pdf' };
const FINBARRS = { name: 'Finbarr’s Tune Sets, John Sullivan, 2010', url: 'https://users.wpi.edu/~sullivan/IrishWebPages/Finbarr\'s%20Sets/FinbarrsTuneBookComplete0310.pdf' };

export const COMMON_SETS = [
  { id: 'kesh', name: 'Two jigs to join in with', ids: ['oldtime-0040', 'ryan-0191'], from: SHREWSBURY },
  { id: 'california', name: 'Two hornpipes', ids: ['oneill-1628', 'oneill-1700'], from: FINBARRS },
  { id: 'banish', name: 'Two bigger jigs', ids: ['oneill-0776', 'oneill-0861'], from: FINBARRS },
  { id: 'washerwoman', name: 'Two old jigs', ids: ['oldtime-0039', 'ryan-0906'], from: SHREWSBURY },
  { id: 'plough', name: 'Two English reels', ids: ['vmp-clare-076', 'vmp-moore-045'], from: SHREWSBURY, note: 'The book carries on into Winster Gallop, which isn’t here yet.' },
  { id: 'judy', name: 'Three reels from all over', ids: ['oldtime-0161', 'ryan-0317', 'oldtime-0256'], from: SHREWSBURY, note: 'The book has the first one by its other name, The Maid Behind the Bar.' },
  {
    id: 'four-reels', name: 'Four Scottish reels', ids: ['vmp-winder-298', 'athole-0247', 'athole-0844', 'ryan-0230'],
    from: { name: 'A fiddler recorded in May 1962, Tobar an Dualchais', url: 'https://www.tobarandualchais.co.uk/track/79226?l=en' }
  },
  {
    id: 'linton', name: 'Charlie Bremner’s reels', ids: ['athole-0311', 'oldtime-0178', 'ryan-0230'],
    from: { name: 'The Caledonian Companion, Topic Records', url: 'https://www.topicrecords.co.uk/2013/06/various-artists-the-caledonian-companion-tsdl266/' },
    note: 'On the record there’s a fourth, Timour the Tartar, which isn’t here yet.'
  }
].map(({ ids, ...set }) => ({ ...set, id: `common-${set.id}`, items: ids.map(songId => ({ songId, versionId: null })) }));
