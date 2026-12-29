import React from 'react';
import { DropdownMenu } from '@radix-ui/themes';
import { COMMONNESS, commonnessOf } from '../data/commonness';

/** Five bars, lit by how commonly the tune is played */
export const CommonnessBars = ({ level }) => (
  <span className="common-bars" aria-hidden="true">
    {[1, 2, 3, 4, 5].map(bar => (
      <span key={bar} className={bar <= (level?.bars || 0) ? 'is-lit' : undefined} style={{ height: 3 + bar * 2 }} />
    ))}
  </span>
);

/** The bars and the word, for reading rather than pressing */
export const CommonnessLabel = ({ song }) => {
  const level = commonnessOf(song);
  if (!level) return null;
  return (
    <span className="common-label" title={level.hint}>
      <CommonnessBars level={level} />
      <span>{level.label}</span>
    </span>
  );
};

/** The same, as a button that offers the five levels */
export const CommonnessMenu = ({ song, onChange }) => {
  const level = commonnessOf(song);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <button
          type="button"
          className="home-status"
          title="How commonly it is played"
          aria-label={`${song.title}: ${level ? `${level.label}. ${level.hint}` : 'not rated'}. Change how commonly it is played`}
        >
          <CommonnessBars level={level} />
          <span className="common-word">{level?.label || 'Not rated'}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content size="2">
        <DropdownMenu.Label>How commonly it is played</DropdownMenu.Label>
        <DropdownMenu.RadioGroup value={level?.id || ''} onValueChange={(id) => onChange(song, id)}>
          {COMMONNESS.map(item => (
            <DropdownMenu.RadioItem key={item.id} value={item.id}>
              {item.label}<span className="common-hint">{item.hint}</span>
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
};
