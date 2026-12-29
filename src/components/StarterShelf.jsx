import React from 'react';
import { Tap } from './Controls';

/** A few to begin with, each with what's lovely about it. It goes when it's asked to. */
export default function StarterShelf({ title = 'Good ones to start with', starters, link, onHide }) {
  return (
    <section className="shelf" aria-label={title}>
      <div className="shelf-head">
        <h2>{title}</h2>
        {onHide && <button type="button" onClick={onHide}>Hide<Tap /></button>}
      </div>
      <ul className="shelf-row">
        {starters.map(({ song, why }) => (
          <li key={song.id} className="shelf-card home-card">
            <strong>{link(song)}</strong>
            <span>{why}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
