import React from 'react';
import { DropdownMenu } from '@radix-ui/themes';
import { ControlButton } from './Controls';
import { STATUSES, statusOf } from '../utils/myTunes';

/** The same choices wherever a song's place on the list is set */
export const StatusItems = ({ song, onChange }) => (
  <>
    {STATUSES.map(status => (
      <DropdownMenu.CheckboxItem
        key={status.id}
        checked={song.status === status.id}
        onSelect={() => onChange(song, song.status === status.id ? '' : status.id)}
      >
        {status.label}
      </DropdownMenu.CheckboxItem>
    ))}
  </>
);

export const StatusMenu = ({ song, onChange }) => (
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      <ControlButton aria-label={`Your list: ${statusOf(song)?.label || 'not on it'}`}>
        {statusOf(song)?.label || 'Add to my list'}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </ControlButton>
    </DropdownMenu.Trigger>
    <DropdownMenu.Content size="2"><StatusItems song={song} onChange={onChange} /></DropdownMenu.Content>
  </DropdownMenu.Root>
);
