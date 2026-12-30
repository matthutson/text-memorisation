import React from 'react';
import { Tap } from './Controls';

/** Somewhere to begin: projects to take on, then single pieces, each with what's lovely about it. It goes when it's asked to. */
export default function StarterShelf({ title = 'Good places to start', projects = [], onOpenProject, starters, link, onHide }) {
  return (
    <section className="shelf" aria-label={title}>
      <div className="shelf-head">
        <h2>{title}</h2>
        {onHide && <button type="button" onClick={onHide}>Hide<Tap /></button>}
      </div>
      <ul className="shelf-row">
        {projects.map(project => (
          <li key={project.id} className="shelf-card is-project home-card">
            <strong><button type="button" className="home-song-link" onClick={() => onOpenProject(project.id)}>{project.title}</button></strong>
            <span>{project.blurb || `${project.items.slice(0, 3).map(item => item.song.title).join(', ')}…`}</span>
          </li>
        ))}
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
