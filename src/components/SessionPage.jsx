import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DropdownMenu } from '@radix-ui/themes';
import { ControlButton, Segments } from './Controls';
import { PageBar } from './SessionsPage';
import SessionForm from './SessionForm';
import SongPicker from './SongPicker';
import { CommonnessLabel } from './Commonness';
import { Explain } from './Words';
import { BASICS, CHOICES, HOUSE_RULES, NOTES } from '../data/sessionChoices';
import { deleteSession, getCachedSessions, getCachedTexts, getSessions, getTexts, saveSession } from '../utils/storage';
import { versionsOf, versionToOpen } from '../utils/tuneVersions';
import { track } from '../utils/usage';
import './sessions.css';

const newId = () => `set-${Date.now()}`;

const Part = ({ title, children }) => (
  <section className="ses-part"><h3>{title}</h3>{children}</section>
);
const Written = ({ title, text }) => (text ? <Part title={title}><p className="ses-text">{text}</p></Part> : null);
const Points = ({ title, items, mark }) => (items?.length ? (
  <Part title={title}>
    <ul className={`ses-points is-${mark}`}>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
  </Part>
) : null);

export default function SessionPage({ sessionId, isNew, isGuest, onBack, onOpenSong, onPlaySet, onViewAsGuest }) {
  const [session, setSession] = useState(() => getCachedSessions().find(item => item.id === sessionId) || null);
  const [songs, setSongs] = useState(() => getCachedTexts() || []);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isEditing, setIsEditing] = useState(!!isNew);
  const [pickingFor, setPickingFor] = useState(null); // the set being added to
  // Coming back from a song should come back to the songs
  const tabKey = `sessionTab.${sessionId}`;
  const [tab, setTab] = useState(() => sessionStorage.getItem(tabKey) || 'about');
  const showTab = (next) => { setTab(next); sessionStorage.setItem(tabKey, next); };

  // A change made before the first load lands must not be undone by it
  const isChanged = useRef(false);
  useEffect(() => {
    let cancelled = false;
    Promise.all([getSessions(), getTexts()]).then(([sessions, texts]) => {
      if (cancelled) return;
      if (!isChanged.current) setSession(sessions.find(item => item.id === sessionId) || null);
      setSongs(texts);
      setIsLoaded(true);
    });
    return () => { cancelled = true; };
  }, [sessionId]);

  const songsById = useMemo(() => Object.fromEntries(songs.map(song => [song.id, song])), [songs]);

  if (!session) {
    return (
      <div className="ses-page">
        <PageBar title="Session" onBack={onBack} backLabel="Back to the sessions" />
        <main className="ses-main"><p className="ses-text">{isLoaded ? 'This session could not be found.' : 'Loading…'}</p></main>
      </div>
    );
  }

  const change = async (changes) => {
    const before = session;
    const next = { ...session, ...changes };
    isChanged.current = true;
    setSession(next);
    try {
      await saveSession(next);
      return true;
    } catch (error) {
      console.error('Could not save the session:', error);
      setSession(before);
      alert('Could not save that change. Check the connection and try again.');
      return false;
    }
  };

  const remove = async () => {
    if (!confirm(`Delete "${session.name}"? The songs themselves are kept.`)) return;
    try {
      await deleteSession(session.id);
      onBack();
    } catch (error) {
      console.error('Could not delete the session:', error);
      alert('Could not delete the session.');
    }
  };

  if (isEditing && !isGuest) {
    return (
      <SessionForm
        session={session}
        onCancel={() => setIsEditing(false)}
        onDelete={remove}
        onSave={async (changes) => {
          const isSaved = await change(changes);
          if (isSaved) setIsEditing(false);
          return isSaved;
        }}
      />
    );
  }

  const { details, sets } = session;
  const updateSet = (id, update) => change({ sets: sets.map(set => (set.id === id ? { ...set, ...update(set) } : set)) });

  const addSongs = (ids) => {
    const items = ids.map(songId => ({ songId, versionId: null }));
    track('session', 'add-songs');
    if (pickingFor === 'new') change({ sets: [...sets, { id: newId(), name: `Set ${sets.length + 1}`, items }] });
    else updateSet(pickingFor, set => ({ items: [...set.items, ...items] }));
  };
  const move = (set, index, by) => {
    const items = [...set.items];
    const [item] = items.splice(index, 1);
    items.splice(index + by, 0, item);
    updateSet(set.id, () => ({ items }));
  };
  const renameSet = (set) => {
    const name = prompt('Name of the set', set.name)?.trim();
    if (name) updateSet(set.id, () => ({ name }));
  };
  const removeSet = (set) => {
    if (set.items.length && !confirm(`Remove "${set.name}" from this session? The songs themselves are kept.`)) return;
    change({ sets: sets.filter(item => item.id !== set.id) });
  };

  const facts = [
    ['When', details.when], ['Where', details.venue], ['Run by', details.host], ['Say hello to', details.greeter],
    ...BASICS.map(key => [CHOICES[key].label, details[key]])
  ].filter(([, value]) => value);
  const rules = HOUSE_RULES.map(key => [CHOICES[key].label, details[key]]).filter(([, value]) => value);
  const factList = (list) => (
    <dl className="ses-facts">
      {list.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );

  const total = sets.reduce((sum, set) => sum + set.items.filter(item => songsById[item.songId]).length, 0);
  const picking = pickingFor === 'new' ? { name: 'a new set' } : sets.find(set => set.id === pickingFor);

  const songRow = (set, item, index) => {
    const song = songsById[item.songId];
    if (!song) return null;
    const versions = versionsOf(song.scores, song.tuneVersions);
    const picked = versions.find(version => version.id === item.versionId);
    const opens = versionToOpen(versions, item.versionId);
    return (
      <li key={`${item.songId}-${index}`} className="ses-song">
        <button type="button" className="ses-song-open" onClick={() => onOpenSong(song, picked?.id)}>
          <span>{song.title}</span>
          <small>
            {[song.artist, picked ? `Plays: ${picked.name}` : versions.length > 1 && (opens.isDefinitive ? `Most voted: ${opens.name}` : `${versions.length} versions`)].filter(Boolean).join(' · ')}
          </small>
        </button>
        <CommonnessLabel song={song} />
        {!isGuest && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger>
              <button type="button" className="ctl-button ctl-icon ctl-plain" aria-label={`Options for ${song.title}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M12 5h.01M12 12h.01M12 19h.01" /></svg>
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content size="2">
              {versions.length > 1 && (
                <>
                  <DropdownMenu.Label>Version this session plays</DropdownMenu.Label>
                  <DropdownMenu.RadioGroup
                    value={picked?.id || 'most-voted'}
                    onValueChange={(id) => updateSet(set.id, () => ({
                      items: set.items.map((other, at) => (at === index ? { ...other, versionId: id === 'most-voted' ? null : id } : other))
                    }))}
                  >
                    <DropdownMenu.RadioItem value="most-voted">Whichever has most votes</DropdownMenu.RadioItem>
                    {versions.map(version => <DropdownMenu.RadioItem key={version.id} value={version.id}>{version.name}</DropdownMenu.RadioItem>)}
                  </DropdownMenu.RadioGroup>
                  <DropdownMenu.Separator />
                </>
              )}
              <DropdownMenu.Item disabled={index === 0} onSelect={() => move(set, index, -1)}>Move up</DropdownMenu.Item>
              <DropdownMenu.Item disabled={index === set.items.length - 1} onSelect={() => move(set, index, 1)}>Move down</DropdownMenu.Item>
              <DropdownMenu.Item color="red" onSelect={() => updateSet(set.id, () => ({ items: set.items.filter((_, at) => at !== index) }))}>
                Remove from the set
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        )}
      </li>
    );
  };

  return (
    <div className="ses-page">
      <PageBar title="" onBack={onBack} backLabel="Back to the sessions">
        {!isGuest && <ControlButton onClick={onViewAsGuest} style={{ flex: '0 0 auto' }}>Guest view</ControlButton>}
        {!isGuest && <ControlButton onClick={() => setIsEditing(true)} style={{ flex: '0 0 auto' }}>Edit</ControlButton>}
      </PageBar>
      <main className="ses-main">
        <h1 className="ses-name">{session.name}</h1>
        {details.flavour && <p className="ses-flavour">{details.flavour}</p>}
        <div className="ses-tabs">
          <Segments
            aria-label="Show"
            options={[{ id: 'about', label: 'About' }, { id: 'songs', label: `Songs${total ? ` (${total})` : ''}` }]}
            value={tab}
            onChange={showTab}
          />
        </div>

        {tab === 'about' ? (
          <>
            {facts.length > 0 && factList(facts)}
            <p className="ses-muted ses-words">
              New to any of this? <Explain word="Session">Session</Explain> <Explain word="Set">Set</Explain> <Explain word="Changes">The changes</Explain> <Explain word="By ear">By ear</Explain> <Explain word="Bodhrán">Bodhrán</Explain>
            </p>
            <Points title="Do" items={details.dos} mark="do" />
            <Points title="Don’t" items={details.donts} mark="dont" />
            <Written title="New to sessions?" text={details.beginners} />
            {rules.length > 0 && <Part title="House rules">{factList(rules)}</Part>}
            {Object.entries(NOTES).map(([key, item]) => <Written key={key} title={item.label} text={details.notes?.[key]} />)}
            <Written title="Finding the room" text={details.finding} />
            <Written title="Access" text={details.access} />
            <Written title="At the bar" text={details.bar} />
          </>
        ) : (
          <>
            {total === 0 && <p className="ses-text" style={{ marginBottom: 16 }}>No tunes or songs in this session yet.</p>}
            {sets.map(set => (!isGuest || set.items.length > 0) && (
              <section key={set.id} className="ses-set">
                <div className="ses-set-head">
                  <h3>{set.name}</h3>
                  {set.items.some(item => songsById[item.songId]?.scores?.length) && (
                    <ControlButton className="ctl-plain" onClick={() => onPlaySet(set.id)} aria-label={`Play ${set.name}`} style={{ flex: '0 0 auto' }}>Play</ControlButton>
                  )}
                  {!isGuest && (
                    <>
                      <ControlButton className="ctl-plain" onClick={() => setPickingFor(set.id)} style={{ flex: '0 0 auto' }}>Add tunes or songs</ControlButton>
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger>
                          <button type="button" className="ctl-button ctl-icon ctl-plain" aria-label={`Options for ${set.name}`}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M12 5h.01M12 12h.01M12 19h.01" /></svg>
                          </button>
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Content size="2">
                          <DropdownMenu.Item onSelect={() => renameSet(set)}>Rename</DropdownMenu.Item>
                          <DropdownMenu.Item color="red" onSelect={() => removeSet(set)}>Remove set</DropdownMenu.Item>
                        </DropdownMenu.Content>
                      </DropdownMenu.Root>
                    </>
                  )}
                </div>
                <ol>{set.items.map((item, index) => songRow(set, item, index))}</ol>
              </section>
            ))}
            {!isGuest && (
              <ControlButton isOn={sets.length === 0} aria-pressed={undefined} onClick={() => setPickingFor('new')} style={{ flex: '0 0 auto', width: '100%' }}>
                {sets.length ? 'Add another set' : 'Add tunes or songs'}
              </ControlButton>
            )}
          </>
        )}
      </main>

      {!isGuest && (
        <SongPicker
          songs={songs}
          inSession={new Set(sets.flatMap(set => set.items.map(item => item.songId)))}
          setName={picking?.name || ''}
          isOpen={!!pickingFor}
          onOpenChange={(open) => { if (!open) setPickingFor(null); }}
          onAdd={addSongs}
        />
      )}
    </div>
  );
}
