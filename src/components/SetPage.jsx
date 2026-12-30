import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ControlButton, Tap } from './Controls';
import { PageBar } from './SessionsPage';
import { ScoreTransport } from './ScoreView';
import SongPicker from './SongPicker';
import { COMMON_SETS } from '../data/commonSets';
import { getCachedMySets, getCachedSessions, getCachedTexts, getMySets, getSessions, getTexts, newSetId, saveMySet } from '../utils/storage';
import { versionsOf, versionToOpen } from '../utils/tuneVersions';
import { useSet } from '../hooks/useSet';
import { track } from '../utils/usage';
import './sessions.css';

const TIMES = { 1: 'once', 2: 'twice', 3: 'three times' };
const Icon = ({ path }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
);

/** Every set there is: other people's, your own, and those in the sessions */
const findSet = (id, mine, sessions) =>
  COMMON_SETS.find(set => set.id === id) ||
  mine.find(set => set.id === id) ||
  sessions.flatMap(session => session.sets).find(set => set.id === id) || null;

/** A set to play through: every tune under the last, and one player for them all */
export default function SetPage({ setId, isNew, isGuest, onBack, onOpenSet, onOpenSong }) {
  const [songs, setSongs] = useState(() => getCachedTexts() || []);
  const [mine, setMine] = useState(getCachedMySets);
  const [sessions, setSessions] = useState(getCachedSessions);
  const [draft, setDraft] = useState(null); // the set as last changed here
  const [isLoaded, setIsLoaded] = useState(false);
  const [isEditing, setIsEditing] = useState(!!isNew);
  const [isPicking, setIsPicking] = useState(false);
  const [rounds, setRounds] = useState(() => Number(localStorage.getItem('setRounds')) || 3);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getMySets(), getSessions(), getTexts()]).then(([sets, list, texts]) => {
      if (cancelled) return;
      setMine(sets);
      setSessions(list);
      setSongs(texts);
      setIsLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const found = draft || findSet(setId, mine, sessions);
  const set = found || (isNew ? { id: setId, name: 'New set', items: [] } : null);
  const isMine = !isGuest && Boolean(set) && (Boolean(draft) || isNew || mine.some(item => item.id === setId));

  // Songs with no music are left out: there is nothing here to play them from
  const songsById = useMemo(() => Object.fromEntries(songs.map(song => [song.id, song])), [songs]);
  const tunes = (set?.items || []).map((item, index) => {
    const song = songsById[item.songId];
    const version = song && versionToOpen(versionsOf(song.scores, song.tuneVersions), item.versionId);
    return song && { song, version, item, index };
  }).filter(Boolean);
  const playable = tunes.filter(tune => tune.version);
  const setKey = !isEditing && playable.length ? playable.map(({ version }) => `${version.id}:${version.url || version.xml?.length}`).join('|') : null;
  const view = useSet({ scores: playable.map(tune => tune.version), setKey, rounds });

  const nameRef = useRef(null);
  const save = async (next) => {
    const before = draft;
    setDraft(next);
    try {
      await saveMySet(next.id, next);
      return true;
    } catch (error) {
      console.error('Could not save the set:', error);
      setDraft(before);
      alert('Could not save that change. Check the connection and try again.');
      return false;
    }
  };
  const rename = () => {
    const name = nameRef.current?.value.trim();
    if (name && name !== set.name) save({ ...set, name });
  };
  const change = (items) => save({ ...set, name: nameRef.current?.value.trim() || set.name, items });
  const move = (index, by) => {
    const items = [...set.items];
    const [item] = items.splice(index, 1);
    items.splice(index + by, 0, item);
    change(items);
  };
  const remove = async () => {
    if (!confirm(`Delete “${set.name}”? The tunes themselves are kept.`)) return;
    try {
      await saveMySet(set.id, null);
      onBack();
    } catch (error) {
      console.error('Could not delete the set:', error);
      alert('Could not delete the set. Check the connection and try again.');
    }
  };
  const copy = async () => {
    const id = newSetId();
    try {
      await saveMySet(id, { id, name: set.name, items: set.items });
      track('set', 'copy');
      onOpenSet(id, { replace: true });
    } catch (error) {
      console.error('Could not copy the set:', error);
      alert('Could not save the set. Check the connection and try again.');
    }
  };
  const nextRounds = () => {
    const next = (rounds % 3) + 1;
    setRounds(next);
    localStorage.setItem('setRounds', String(next));
  };

  if (!set) {
    return (
      <div className="ses-page">
        <PageBar title="Set" onBack={onBack} backLabel="Back" />
        <main className="ses-main"><p className="ses-text">{isLoaded ? 'That set isn’t here any more.' : 'Loading…'}</p></main>
      </div>
    );
  }

  if (isEditing && isMine) {
    return (
      <div className="ses-page">
        <PageBar title="Your set" onBack={onBack} backLabel="Back">
          <ControlButton isOn aria-pressed={undefined} disabled={!playable.length} style={{ flex: '0 0 auto' }} onClick={() => { rename(); setIsEditing(false); }}>Done</ControlButton>
        </PageBar>
        <main className="ses-main">
          <label className="ses-input" style={{ marginTop: 0 }}>
            <span>Name</span>
            <input ref={nameRef} type="text" defaultValue={set.name} onBlur={() => { if (set.items.length) rename(); }} />
          </label>
          {tunes.length > 0 && (
            <ol className="set-edit">
              {tunes.map(({ song, version, index }) => (
                <li key={`${song.id}-${index}`}>
                  <div>{song.title}{!version && <small>No sheet music, so it’s passed over</small>}</div>
                  <ControlButton className="ctl-icon ctl-plain" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${song.title} up`}><Icon path="M12 19V5M6 11l6-6 6 6" /></ControlButton>
                  <ControlButton className="ctl-icon ctl-plain" disabled={index === set.items.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${song.title} down`}><Icon path="M12 5v14M6 13l6 6 6-6" /></ControlButton>
                  <ControlButton className="ctl-icon ctl-plain" onClick={() => change(set.items.filter((_, at) => at !== index))} aria-label={`Take ${song.title} out`}><Icon path="M6 6l12 12M18 6L6 18" /></ControlButton>
                </li>
              ))}
            </ol>
          )}
          <ControlButton isOn={!tunes.length} aria-pressed={undefined} style={{ width: '100%', marginTop: 16 }} onClick={() => setIsPicking(true)}>Add tunes</ControlButton>
          <p className="ses-muted" style={{ marginTop: 16 }}>Tunes of the same kind that sit well at one speed usually go together, two or three of them. Try a change of key for a lift.</p>
          {mine.some(item => item.id === setId) || draft ? <ControlButton className="ctl-remove ses-delete" onClick={remove}>Delete this set</ControlButton> : null}
        </main>
        <SongPicker
          songs={songs.filter(song => song.scores?.length)}
          inSession={new Set(set.items.map(item => item.songId))}
          setName="your set"
          thing="tunes"
          isOpen={isPicking}
          onOpenChange={setIsPicking}
          onAdd={(ids) => { change([...set.items, ...ids.map(songId => ({ songId, versionId: null }))]); track('set', 'add'); }}
        />
      </div>
    );
  }

  // The changes are between the tunes that could be opened
  const openable = playable.map((_, index) => index).filter(index => !view.errors[index]);
  return (
    <div className="ses-page set-page">
      <PageBar title="" onBack={onBack} backLabel="Back">
        {isMine
          ? <ControlButton style={{ flex: '0 0 auto' }} onClick={() => setIsEditing(true)}>Edit</ControlButton>
          : !isGuest && <ControlButton style={{ flex: '0 0 auto' }} onClick={copy}>Save to my sets</ControlButton>}
      </PageBar>
      <main className="ses-main">
        <h1 className="ses-name">{set.name}</h1>
        <p className="set-about">Each tune {TIMES[rounds]}, then straight into the next.{set.note ? ` ${set.note}` : ''}</p>
        {set.from && <p className="set-about"><a href={set.from.url} target="_blank" rel="noreferrer">Source: {set.from.name}</a></p>}
        {!playable.length && <p className="ses-text">Nothing in this set has sheet music to play from.</p>}
        {playable.map(({ song, version }, index) => {
          const change = openable.indexOf(index);
          return (
            <React.Fragment key={`${song.id}-${index}`}>
              <section className={`set-tune${view.isReady && view.part === index ? ' is-now' : ''}`} aria-label={song.title}>
                <div className="set-tune-head">
                  <button type="button" onClick={() => onOpenSong(song, version.id)}>{index + 1}. {song.title}</button>
                  {version.key && <span>{version.key}</span>}
                </div>
                {view.errors[index] && <p className="ses-text">This one wouldn’t open, so it’s passed over.</p>}
                <div className="score-sheet" ref={view.sheetRef(index)} onClick={view.press(index)} />
              </section>
              {view.isReady && change >= 0 && change < openable.length - 1 && (
                <div className="set-change">
                  <ControlButton
                    isOn={view.change === change}
                    onClick={() => { view.practise(view.change === change ? null : change); track('set', 'change'); }}
                  >
                    {view.change === change ? 'Going over the change' : 'Practise the change'}
                  </ControlButton>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </main>
      {playable.length > 0 && (
        <ScoreTransport
          view={view}
          leading={(
            <button type="button" className="tp-btn set-rounds" onClick={nextRounds} title="How many times each tune is played" aria-label={`Each tune ${TIMES[rounds]}. Change`}>
              {rounds}×<Tap />
            </button>
          )}
        />
      )}
    </div>
  );
}
