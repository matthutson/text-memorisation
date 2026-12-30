import React from 'react';
import { Tap } from './Controls';
import { track } from '../utils/usage';

const ICONS = {
  one: <path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" />,
  list: <><path d="M3 6h18M3 12h9M3 18h9" /><path d="M16 11.5v8l5.5-4z" fill="currentColor" /></>
};

/**
 * What happens at the end: stop, this again, or on to the next on the list. One
 * button goes round all three; without a list to go to it is on or off.
 */
export default function RepeatButton({ isRepeatOn, setIsRepeatOn, playlist, thing = 'song' }) {
  const mode = playlist?.isOn ? 'list' : isRepeatOn ? 'one' : 'off';
  const now = { off: 'off', one: `this ${thing}`, list: `playlist, ${playlist?.name}` }[mode];
  const next = {
    off: `Repeat this ${thing}`,
    one: playlist?.canStart ? `Play through your list: ${playlist.name}` : `Stop repeating this ${thing}`,
    list: 'Stop the playlist'
  }[mode];
  const press = () => {
    if (mode === 'off') setIsRepeatOn(true);
    else if (mode === 'one') { setIsRepeatOn(false); if (playlist?.canStart) playlist.start(); }
    else playlist.stop();
    track('repeat', mode);
  };
  return (
    <button type="button" className={`tp-btn${mode !== 'off' ? ' is-on' : ''}`} onClick={press} title={next} aria-label={`Repeat: ${now}. ${next}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[mode] || ICONS.one}</svg>
      <Tap />
    </button>
  );
}
