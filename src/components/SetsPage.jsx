import React, { useEffect, useMemo, useState } from 'react';
import { ControlButton } from './Controls';
import { PageBar } from './SessionsPage';
import { COMMON_SETS } from '../data/commonSets';
import { getCachedMySets, getCachedTexts, getMySets, getTexts, newSetId } from '../utils/storage';
import './sessions.css';

/** Sets of your own, then some that other people play */
export default function SetsPage({ onOpen, onBack }) {
  const [mine, setMine] = useState(getCachedMySets);
  const [songs, setSongs] = useState(() => getCachedTexts() || []);
  useEffect(() => {
    let cancelled = false;
    getMySets().then(list => { if (!cancelled) setMine(list); });
    getTexts().then(list => { if (!cancelled) setSongs(list); });
    return () => { cancelled = true; };
  }, []);

  const titles = useMemo(() => Object.fromEntries(songs.map(song => [song.id, song.title])), [songs]);
  const tunesIn = (set) => set.items.map(item => titles[item.songId]).filter(Boolean);
  const card = (set) => (
    <button key={set.id} type="button" className="ses-card" onClick={() => onOpen(set.id)}>
      <strong>{set.name}</strong>
      <span>{tunesIn(set).join(' / ') || 'Nothing in it yet'}</span>
    </button>
  );
  const common = COMMON_SETS.filter(set => tunesIn(set).length > 1);

  return (
    <div className="ses-page">
      <PageBar title="Sets" onBack={onBack} backLabel="Back to the songs">
        <ControlButton isOn aria-pressed={undefined} style={{ flex: '0 0 auto' }} onClick={() => onOpen(newSetId(), { isNew: true })}>New</ControlButton>
      </PageBar>
      <main className="ses-main">
        <p className="ses-muted">
          A set is two or three tunes played one after another without stopping. The change from one to the next is often the hardest part, so you can go over that on its own.
        </p>
        {mine.length > 0 && <h2 className="sets-heading">Mine</h2>}
        {mine.map(card)}
        {common.length > 0 && <h2 className="sets-heading">Sets people play</h2>}
        {common.length > 0 && <p className="ses-muted">Each is from a tunebook or a recording. The same tunes go together differently from one session to the next, so none of these is the right way.</p>}
        {common.map(card)}
      </main>
    </div>
  );
}
