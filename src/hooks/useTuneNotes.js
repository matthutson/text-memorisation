import { useEffect, useState } from 'react';

// What is known about the imported tunes beyond the tunes themselves: each
// one's number and usual name at thesession.org, and the histories written so
// far. Fetched after the page is up, since nothing needs it to be drawn.
let notes = null;
let loading = null;

const load = () => {
  loading = loading || Promise.all([import('../data/tuneNotes.json'), import('../data/tuneHistories')])
    .then(([{ default: known }, { HISTORY_BY_ID, HISTORY_BY_SESSION }]) => {
      const bySession = {};
      for (const [id, [number]] of Object.entries(known)) (bySession[number] = bySession[number] || []).push(id);
      notes = {
        /** { url, name }: name only when it is not the name it has here */
        sessionOf: (id) => known[id] && { url: `https://thesession.org/tunes/${known[id][0]}`, name: known[id][1] || '' },
        historyOf: (song) => HISTORY_BY_ID[song?.id] || HISTORY_BY_SESSION[known[song?.id]?.[0]] || null,
        /** The ids of the same tune in the other collections here */
        sameTune: (id) => (bySession[known[id]?.[0]] || []).filter(other => other !== id)
      };
      return notes;
    })
    .catch(error => {
      loading = null; // tried again next time
      console.warn('Could not fetch the notes on tunes:', error?.message || error);
      return null;
    });
  return loading;
};

export function useTuneNotes() {
  const [ready, setReady] = useState(notes);
  useEffect(() => {
    let isGone = false;
    if (!ready) load().then(found => { if (!isGone && found) setReady(found); });
    return () => { isGone = true; };
  }, [ready]);
  return ready;
}
