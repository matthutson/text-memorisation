import React from 'react';
import { ControlButton, Tap } from './Controls';

const IconPress = ({ label, path, ...props }) => (
  <button type="button" className="tp-btn" aria-label={label} title={label} {...props}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>
    <Tap />
  </button>
);

/** Which list is going round, where it has got to, and what's next */
export default function PlaylistBar({ playlist, hasRounds, isPlaying }) {
  const { name, at, count, next, rounds, setRounds, step, stop } = playlist;
  return (
    <section className="playlist" aria-label={`Playlist: ${name}`}>
      <div className="playlist-words">
        <strong><b>{name}</b><span>{at + 1} of {count}</span></strong>
        <span>Next: {next}</span>
      </div>
      {/* A tune is over in half a minute, so it can go round more than once */}
      {hasRounds && (
        <ControlButton className="playlist-rounds" onClick={() => setRounds(rounds % 3 + 1)} title="How many times to play each tune" aria-label={`Each tune plays ${['once', 'twice', 'three times'][rounds - 1]}. Change it`}>
          {rounds}×
        </ControlButton>
      )}
      <IconPress label="Previous in the playlist" onClick={() => step(-1, isPlaying)} path={<path d="M18 6v12l-9-6zM6 6v12" />} />
      <IconPress label="Next in the playlist" onClick={() => step(1, isPlaying)} path={<path d="M6 6v12l9-6zM18 6v12" />} />
      <IconPress label="Stop the playlist" onClick={stop} path={<path d="M7 7l10 10M17 7L7 17" />} />
    </section>
  );
}
