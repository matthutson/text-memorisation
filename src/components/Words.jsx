import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton } from './Controls';
import { soundOf, wordFor, WORD_GROUPS } from '../data/words';
import { audioContext, loadFiddle } from '../utils/fiddle';
import { TunePlayer } from '../utils/tunePlayer';
import { songPath } from '../utils/songLinks';
import { useWords, Words } from '../hooks/useWords';
import { track } from '../utils/usage';
import './sessions.css';

//
// What the words mean, wherever they are met. <Explain> is the thing to press
// and the sheet it opens says it plainly, with something to hear if hearing it
// is the better answer.
//

/** Plays one thing at a time */
const useSounds = () => {
  const [playing, setPlaying] = useState(null);
  const [isBroken, setIsBroken] = useState(false);
  const playerRef = useRef(null);
  const wantedRef = useRef(null);

  const stop = useCallback(() => {
    wantedRef.current = null;
    if (playerRef.current?.isPlaying) playerRef.current.pause();
    playerRef.current = null;
    setPlaying(null);
  }, []);
  useEffect(() => stop, [stop]);

  const hear = async (id) => {
    const isStopping = playing === id;
    stop();
    if (isStopping) return;
    const sound = soundOf(id);
    if (!sound) return;
    wantedRef.current = id;
    setPlaying(id);
    setIsBroken(false);
    track('words.hear', id);
    try {
      audioContext().resume(); // while the press still counts as one
      const fiddle = await loadFiddle();
      if (wantedRef.current !== id) return;
      const player = new TunePlayer({ audio: audioContext(), fiddle, timeline: sound.timeline, bpm: sound.bpm, onEnd: () => setPlaying(null) });
      player.hasClick = sound.hasClick;
      playerRef.current = player;
      await player.play();
    } catch (error) {
      console.warn('Could not play it:', error);
      setIsBroken(true);
      setPlaying(null);
    }
  };
  return { playing, hear, stop, isBroken };
};

const Word = ({ word, sounds, isAlone, onGo }) => {
  const sound = soundOf(word.id);
  const isPlaying = sounds.playing === word.id;
  return (
    <section className="word">
      {!isAlone && <h3>{word.title}</h3>}
      <p className="ses-text">{word.says}</p>
      {word.more && <p className="ses-text word-more">{word.more}</p>}
      {sound && (
        <div className="word-hear">
          <ControlButton isOn={isPlaying} onClick={() => sounds.hear(word.id)} aria-label={isPlaying ? `Stop ${word.title}` : `Hear ${word.title}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={isPlaying ? 'M6 6h12v12H6z' : 'M7 5l12 7-12 7z'} /></svg>
            {isPlaying ? 'Stop' : 'Hear it'}
          </ControlButton>
          {sound.song ? <a href={songPath({ id: sound.song })} onClick={onGo}>{sound.from}</a> : <span>{sound.from}</span>}
        </div>
      )}
      {word.source && <a className="word-source" href={word.source.url} target="_blank" rel="noopener noreferrer">{word.source.title}</a>}
    </section>
  );
};

const WordSheet = ({ asked, onClose }) => {
  const sounds = useSounds();
  const close = () => { sounds.stop(); onClose(); };
  const groups = asked === 'all' ? WORD_GROUPS : [{ id: 'asked', words: asked.map(wordFor).filter(Boolean) }];
  const only = groups.length === 1 && groups[0].words.length === 1 ? groups[0].words[0] : null;
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) close(); }}>
      <Dialog.Content maxWidth="520px" className="filter-sheet" aria-describedby={undefined} onOpenAutoFocus={event => event.preventDefault()}>
        <Dialog.Title mb="0" className="filter-title">{only ? only.title : 'What the words mean'}</Dialog.Title>
        <div className="filter-body">
          {sounds.isBroken && <p className="ses-note">The sound couldn’t be fetched. Check the connection and press it again.</p>}
          {groups.map(group => (
            <div key={group.id} className="word-group">
              {group.title && <h2>{group.title}</h2>}
              {group.words.map(word => <Word key={word.id} word={word} sounds={sounds} isAlone={!!only} onGo={sounds.stop} />)}
            </div>
          ))}
        </div>
        <div className="filter-foot"><ControlButton isOn onClick={close}>Close</ControlButton></div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

/** Holds the sheet for the whole app: useWords()('Dorian'), a list of words, or 'all' */
export const WordsProvider = ({ children }) => {
  const [asked, setAsked] = useState(null);
  const explain = useCallback((ids) => {
    setAsked(ids === 'all' ? 'all' : [].concat(ids));
    track('words', String(ids));
  }, []);
  return (
    <Words.Provider value={explain}>
      {children}
      {asked && <WordSheet asked={asked} onClose={() => setAsked(null)} />}
    </Words.Provider>
  );
};

/** A word that can be pressed to find out what it means */
export const Explain = ({ word, children, onAsk, className = '' }) => {
  const explain = useWords();
  const ids = useMemo(() => [].concat(word).filter(wordFor), [word]);
  if (!ids.length) return <span className={className}>{children}</span>;
  return (
    <button type="button" className={`explain ${className}`} onClick={() => { onAsk?.(); explain(ids); }} aria-label={typeof children === 'string' ? `${children}: what this means` : undefined}>
      {children}
    </button>
  );
};
