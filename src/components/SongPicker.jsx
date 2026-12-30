import React, { useMemo, useState } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton } from './Controls';
import { CommonnessLabel } from './Commonness';
import { useGrowingList } from '../hooks/useGrowingList';
import { COMMONNESS, commonnessOf } from '../data/commonness';

/** Choose songs from the library to put in a set, the best known first */
export default function SongPicker({ songs, inSession, setName, thing = 'tunes or songs', isOpen, onOpenChange, onAdd }) {
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState([]);

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rank = (song) => COMMONNESS.indexOf(commonnessOf(song) || {});
    const order = (song) => (rank(song) === -1 ? COMMONNESS.length : rank(song));
    return songs
      .filter(song => `${song.title} ${song.artist || ''}`.toLowerCase().includes(query))
      .sort((a, b) => order(a) - order(b) || a.title.localeCompare(b.title));
  }, [songs, search]);

  const { drawn, moreRef } = useGrowingList(shown);

  const close = (open) => {
    if (!open) { setChosen([]); setSearch(''); }
    onOpenChange(open);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={close}>
      <Dialog.Content maxWidth="560px" aria-describedby={undefined}>
        <Dialog.Title>Add {thing} to {setName}</Dialog.Title>
        <div className="ses-input"><input type="search" placeholder="Search" aria-label={`Search ${thing}`} value={search} onChange={event => setSearch(event.target.value)} /></div>
        <div className="ses-picker">
          {drawn.map(song => {
            const at = chosen.indexOf(song.id);
            return (
              <label key={song.id} className="ses-pick">
                <input
                  type="checkbox"
                  checked={at !== -1}
                  onChange={() => setChosen(at === -1 ? [...chosen, song.id] : chosen.filter(id => id !== song.id))}
                />
                <span className="ses-pick-name">
                  {song.title}
                  <small>{[song.artist, inSession.has(song.id) && 'already in it'].filter(Boolean).join(' · ')}</small>
                </span>
                <CommonnessLabel song={song} />
              </label>
            );
          })}
          {drawn.length < shown.length && <div ref={moreRef} style={{ height: 1 }} />}
          {shown.length === 0 && <p className="ses-text">Nothing matches “{search}”</p>}
        </div>
        <div className="ses-actions">
          <ControlButton onClick={() => close(false)}>Cancel</ControlButton>
          <ControlButton isOn disabled={!chosen.length} onClick={() => { onAdd(chosen); close(false); }}>
            {chosen.length ? `Add ${chosen.length}` : 'Add'}
          </ControlButton>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}
