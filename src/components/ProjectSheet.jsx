import React, { useState } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton } from './Controls';
import Sheet from './Sheet';
import { statusOf } from '../utils/myTunes';
import { playable } from '../utils/playlist';

/** A project laid out in order: what each piece gives you, and where you are with it */
export default function ProjectSheet({ project, link, onPlay, onAdd, onClose }) {
  const [isAdding, setIsAdding] = useState(false);
  const songs = project.items.map(item => item.song);
  const heard = playable(songs);
  const toAdd = songs.filter(song => !statusOf(song));
  const add = async () => {
    setIsAdding(true);
    await onAdd(toAdd);
    setIsAdding(false);
  };
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Sheet
        title={project.title}
        onClose={onClose}
        foot={(
          <>
            <ControlButton onClick={add} disabled={isAdding || !toAdd.length}>
              {isAdding ? 'Adding…' : toAdd.length ? 'Add to my list' : 'On my list'}
            </ControlButton>
            {heard.length > 1 && <ControlButton isOn onClick={() => onPlay(project.title, heard)}>Play them through</ControlButton>}
          </>
        )}
      >
        <p className="project-about">{project.about}</p>
        <ol className="project-list">
          {project.items.map(({ song, why }) => (
            <li key={song.id} className="home-song">
              <div>
                <div className="project-name"><strong>{link(song)}</strong>{statusOf(song) && <em>{statusOf(song).label}</em>}</div>
                <span>{why}</span>
              </div>
            </li>
          ))}
        </ol>
      </Sheet>
    </Dialog.Root>
  );
}
