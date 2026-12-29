// Well known, well loved, and kind to the hands: few leaps, plenty that comes
// round again, and all of them played by people who have been at it for years.
// Tunes are found by id and songs by title, and any not here are left out.
export const STARTERS = [
  { id: 'oldtime-0068', why: 'Only six different notes, and it never stops moving.' },
  { id: 'oldtime-0212', why: 'It opens on two notes, rocking back and forth. The rest grows out of that.' },
  { title: 'The Water Is Wide', why: 'Slow and roomy. There’s time to mean every word.' },
  { id: 'oldtime-0060', why: 'Long, stately notes to lean on. It sounds grand at any speed.' },
  { id: 'oldtime-0040', why: 'A jig with a real bounce. Play it anywhere and somebody will join in.' },
  { title: 'Will The Circle Be Unbroken', why: 'By the second chorus the whole room is singing.' },
  { id: 'oldtime-0052', why: 'Dark and swinging. The opening keeps falling back to one low note.' },
  { id: 'oldtime-0200', why: 'Runs up and down like water, with one note you won’t see coming.' },
  { id: 'oneill-0677', why: 'A harper’s tune by O’Carolan. It mostly moves by step, so it sings.' },
  { id: 'oneill-0058', why: 'The one for the end of the night. Slow, so every note has its moment.' },
  { title: 'Down By The Salley Gardens', why: 'Short and tender, and lovely with just one voice.' },
  { id: 'oldtime-0252', why: 'It’s in the Irish, Scottish, English and old-time books here. Everyone wanted it.' }
];

export const findStarters = (songs) => {
  const byId = new Map(songs.map(song => [song.id, song]));
  const byTitle = new Map(songs.filter(song => song.content?.trim()).map(song => [song.title.trim().toLowerCase(), song]));
  return STARTERS.flatMap(({ id, title, why }) => {
    const song = id ? byId.get(id) : byTitle.get(title.toLowerCase());
    return song ? [{ song, why }] : [];
  });
};
