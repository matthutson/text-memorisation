import React, { useState } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton } from './Controls';
import { originsOf } from '../data/origins';
import { saveSongFacts } from '../utils/storage';
import { track } from '../utils/usage';

const PARTS = [
  { id: 'summary', label: 'Where it comes from', rows: 5 },
  { id: 'earliest', label: 'Earliest known', rows: 2 },
  { id: 'otherNames', label: 'Other names', rows: 2 },
  { id: 'travelled', label: 'How it travelled', rows: 4 },
  { id: 'recordings', label: 'Recordings worth hearing', rows: 3 }
];

// Sources are typed one to a line: a link, with a name in front if it has one
const sourcesToText = (sources = []) => sources.map(({ title, url }) => (title ? `${title} ${url}` : url)).join('\n');
const textToSources = (text) => text.split('\n').flatMap(line => {
  const url = line.match(/https?:\/\/\S+/)?.[0];
  return url ? [{ title: line.replace(url, '').trim(), url }] : [];
});

/**
 * Where a tune comes from. Guests only ever see what has been approved, since
 * a wrong history repeated by a session is hard to take back.
 */
export default function OriginsDialog({ song, isOpen, onOpenChange, isGuest = false, onSaved }) {
  const [draft, setDraft] = useState(null); // the words being edited, or null
  const [saved, setSaved] = useState(null); // what was just saved, until the song catches up
  const [isSaving, setIsSaving] = useState(false);
  const origins = saved || originsOf(song);
  if (!song) return null;

  const close = (open) => {
    if (!open) { setDraft(null); setSaved(null); }
    onOpenChange(open);
  };

  const keep = async (next) => {
    setIsSaving(true);
    try {
      await saveSongFacts(song.id, { origins: next });
      setSaved(next);
      setDraft(null);
      onSaved?.({ origins: next });
      track('origins', next.isApproved ? 'approve' : 'edit');
    } catch (error) {
      console.error('Could not save the origins:', error);
      alert('Could not save this. Check the connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const startEditing = () => setDraft({ ...origins, sourcesText: sourcesToText(origins?.sources) });
  const saveDraft = () => {
    const { sourcesText, ...words } = draft;
    // A change made by hand still needs a deliberate yes before guests see it
    keep({ ...words, sources: textToSources(sourcesText), isApproved: false });
  };

  const isVisible = origins && (!isGuest || origins.isApproved);

  return (
    <Dialog.Root open={isOpen} onOpenChange={close}>
      <Dialog.Content maxWidth="560px" aria-describedby={undefined}>
        <Dialog.Title mb="1">Origins</Dialog.Title>
        <p className="ses-muted">{song.title}</p>

        {draft ? (
          <div className="ses-form">
            {PARTS.map(part => (
              <label key={part.id} className="ses-input">
                <span>{part.label}</span>
                <textarea rows={part.rows} value={draft[part.id] || ''} onChange={event => setDraft({ ...draft, [part.id]: event.target.value })} />
              </label>
            ))}
            <label className="ses-input">
              <span>Sources, one link to a line</span>
              <textarea rows={3} value={draft.sourcesText} onChange={event => setDraft({ ...draft, sourcesText: event.target.value })} />
            </label>
            <div className="ses-actions">
              <ControlButton onClick={() => setDraft(null)}>Cancel</ControlButton>
              <ControlButton isOn onClick={saveDraft} disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</ControlButton>
            </div>
          </div>
        ) : (
          <>
            {!isVisible && <p className="ses-text">Nothing written about this one yet.</p>}
            {isVisible && (
              <>
                {!origins.isApproved && (
                  <p className="ses-note">Draft. Guests can’t see this until you approve it.</p>
                )}
                {PARTS.filter(part => origins[part.id]).map(part => (
                  <section key={part.id} className="ses-part">
                    <h3>{part.label}</h3>
                    <p className="ses-text">{origins[part.id]}</p>
                  </section>
                ))}
                {origins.sources?.length > 0 && (
                  <section className="ses-part">
                    <h3>Sources</h3>
                    {origins.sources.map(source => (
                      <a key={source.url} className="ses-source" href={source.url} target="_blank" rel="noopener noreferrer">{source.title || source.url}</a>
                    ))}
                  </section>
                )}
              </>
            )}
            <div className="ses-actions">
              {!isGuest && <ControlButton onClick={startEditing}>{origins ? 'Edit' : 'Write it'}</ControlButton>}
              {!isGuest && origins && !origins.isApproved && (
                <ControlButton onClick={() => keep({ ...origins, isApproved: true })} disabled={isSaving}>Approve</ControlButton>
              )}
              <ControlButton isOn onClick={() => close(false)}>Close</ControlButton>
            </div>
          </>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}
