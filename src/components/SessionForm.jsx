import React, { useState } from 'react';
import { ControlButton, Field, Segments } from './Controls';
import { PageBar } from './SessionsPage';
import { BASICS, CHOICES, HOUSE_RULES, NOTES } from '../data/sessionChoices';

const Input = ({ label, rows, ...props }) => (
  <label className="ses-input">
    <span>{label}</span>
    {rows ? <textarea rows={rows} {...props} /> : <input type="text" {...props} />}
  </label>
);

const linesOf = (text) => text.split('\n').map(line => line.trim()).filter(Boolean);

/** Everything a session says about itself. Only the name is needed. */
export default function SessionForm({ session, onSave, onCancel, onDelete }) {
  const [name, setName] = useState(session.name);
  const [details, setDetails] = useState(session.details);
  const [dos, setDos] = useState((session.details.dos || []).join('\n'));
  const [donts, setDonts] = useState((session.details.donts || []).join('\n'));
  const [isSaving, setIsSaving] = useState(false);

  const set = (key, value) => setDetails(current => ({ ...current, [key]: value }));
  const text = (key) => ({ value: details[key] || '', onChange: event => set(key, event.target.value) });
  const note = (key) => ({
    value: details.notes?.[key] || '',
    onChange: event => set('notes', { ...details.notes, [key]: event.target.value })
  });

  const save = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    const isSaved = await onSave({ name: name.trim(), details: { ...details, dos: linesOf(dos), donts: linesOf(donts) } });
    if (!isSaved) setIsSaving(false);
  };

  // Pressing the choice that is on clears it, and it is left off the page
  const choice = (key) => (
    <Field key={key} label={CHOICES[key].label}>
      <Segments
        canClear
        aria-label={CHOICES[key].label}
        options={CHOICES[key].options.map(option => ({ id: option, label: option }))}
        value={details[key]}
        onChange={option => set(key, details[key] === option ? '' : option)}
      />
    </Field>
  );

  return (
    <div className="ses-page">
      <PageBar title="Edit session" onBack={onCancel} backLabel="Leave without saving">
        <ControlButton isOn onClick={save} disabled={!name.trim() || isSaving} style={{ flex: '0 0 auto' }}>{isSaving ? 'Saving…' : 'Save'}</ControlButton>
      </PageBar>
      <main className="ses-main ses-form">
        <section>
          <h2>The basics</h2>
          <Input label="Name" value={name} onChange={event => setName(event.target.value)} />
          <Input label="What it’s like" rows={2} placeholder="What gets played: traditions, styles, moods" {...text('flavour')} />
          <Input label="When" placeholder="Every other Tuesday, 7.30 to 10.30" {...text('when')} />
          <Input label="Where" placeholder="Pub and street" {...text('venue')} />
          <Input label="Run by" {...text('host')} />
          <Input label="Who to say hello to" placeholder="Someone a newcomer can look for" {...text('greeter')} />
          {BASICS.map(choice)}
        </section>
        <section>
          <h2>House rules</h2>
          {HOUSE_RULES.map(choice)}
          {Object.entries(NOTES).map(([key, item]) => (
            <Input key={key} label={item.label} rows={3} placeholder={item.placeholder} {...note(key)} />
          ))}
        </section>
        <section>
          <h2>Etiquette</h2>
          <Input label="Do, one to a line" rows={6} value={dos} onChange={event => setDos(event.target.value)} />
          <Input label="Don’t, one to a line" rows={6} value={donts} onChange={event => setDonts(event.target.value)} />
          <Input label="For anyone new to sessions" rows={5} {...text('beginners')} />
        </section>
        <section>
          <h2>Getting there</h2>
          <Input label="Finding the room" rows={2} placeholder="Which door, which corner" {...text('finding')} />
          <Input label="Access" rows={2} placeholder="Steps, toilets, seating, noise" {...text('access')} />
          <Input label="At the bar" rows={2} placeholder="Food, buying drinks, last orders" {...text('bar')} />
        </section>
        <ControlButton className="ctl-remove ses-delete" onClick={onDelete}>Delete session</ControlButton>
      </main>
    </div>
  );
}
