import React, { useEffect, useState } from 'react';
import { ControlButton } from './Controls';
import { createSession, getCachedSessions, getSessions, sessionsAreLocal } from '../utils/storage';
import { brixtonHill, newSessionDetails } from '../data/sessionChoices';
import { track } from '../utils/usage';
import './sessions.css';

const BackIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
);

export const PageBar = ({ title, onBack, backLabel, children }) => (
  <header className="ses-bar">
    {onBack && <ControlButton className="ctl-icon ctl-plain" onClick={onBack} aria-label={backLabel} title={backLabel}><BackIcon /></ControlButton>}
    <span className="ses-bar-title">{title}</span>
    {children}
  </header>
);

/** Always there in guest view, so it can't be mistaken for the real thing */
export const GuestBar = ({ onLeave }) => (
  <div className="guest-bar">
    <span>Guest view</span>
    <button type="button" onClick={onLeave}>Back to admin</button>
  </div>
);

export default function SessionsPage({ isGuest, onOpen, onBack, onViewAsGuest }) {
  const [sessions, setSessions] = useState(getCachedSessions);
  const [isLocal, setIsLocal] = useState(sessionsAreLocal);
  const [isCreating, setIsCreating] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getSessions().then(list => {
      if (cancelled) return;
      setSessions(list);
      setIsLocal(sessionsAreLocal());
    });
    return () => { cancelled = true; };
  }, []);

  const create = async (start) => {
    setIsCreating(true);
    try {
      const session = await createSession(start);
      track('session', 'new');
      onOpen(session.id, { isNew: true });
    } catch (error) {
      console.error('Could not create the session:', error);
      alert('Could not create the session. Check the connection and try again.');
      setIsCreating(false);
    }
  };

  return (
    <div className="ses-page">
      <PageBar title="Sessions" onBack={isGuest ? undefined : onBack} backLabel="Back to the songs">
        {!isGuest && <ControlButton onClick={onViewAsGuest} style={{ flex: '0 0 auto' }}>Guest view</ControlButton>}
        {!isGuest && (
          <ControlButton isOn disabled={isCreating} style={{ flex: '0 0 auto' }} onClick={() => create({ name: 'New session', details: newSessionDetails() })}>
            New
          </ControlButton>
        )}
      </PageBar>
      <main className="ses-main">
        {!isGuest && isLocal && (
          <p className="ses-note">For now, sessions are kept on this device only.</p>
        )}
        <p className="ses-muted">
          A session is people meeting to play tunes and songs together, usually in a pub and usually from memory. Coming only to listen is part of it.
        </p>
        {sessions.length === 0 && (
          <div className="ses-empty">
            <p className="ses-text">{isGuest ? 'No sessions yet.' : 'Keep a page for each session you go to: what gets played there, how it runs, and what a newcomer would want to know.'}</p>
            {!isGuest && (
              <ControlButton isOn disabled={isCreating} onClick={() => create(brixtonHill())}>Start with Brixton Hill session</ControlButton>
            )}
          </div>
        )}
        {sessions.map(session => {
          const count = session.sets.reduce((sum, set) => sum + set.items.length, 0);
          const { when, venue, joining, level } = session.details;
          return (
            <button key={session.id} type="button" className="ses-card" onClick={() => onOpen(session.id)}>
              <strong>{session.name}</strong>
              {(when || venue) && <span>{[when, venue].filter(Boolean).join(' · ')}</span>}
              <span>{[joining, level, `${count} ${count === 1 ? 'song' : 'songs'}`].filter(Boolean).join(' · ')}</span>
            </button>
          );
        })}
      </main>
    </div>
  );
}
