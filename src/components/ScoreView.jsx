import React, { useState } from 'react';
import { Dialog, Slider } from '@radix-ui/themes';
import { ControlButton, ControlRow, Field, Stepper } from './Controls';
import { MAX_ZOOM, MIN_ZOOM } from '../hooks/useScore';
import { formatSteps } from '../utils/chords';
import { track } from '../utils/usage';
import './sessions.css';

const FilePicker = ({ label, onChange, disabled }) => (
  <label className="ctl-button ctl-file" aria-disabled={disabled}>
    <input type="file" accept=".xml,.musicxml,.mxl" multiple onChange={onChange} disabled={disabled} />
    {label}
  </label>
);

/** The score's settings, laid out like the settings for the words */
export const ScoreSettings = ({ view, transpose, onTranspose, isSaving, onAdd, onDownload, onRemove, isGuest = false }) => (
  <>
    <Field label="Size" wide isPreviewed>
      <div className="ctl-line score-size">
        <Slider
          value={[Math.round(view.zoom * 100)]}
          min={MIN_ZOOM * 100}
          max={MAX_ZOOM * 100}
          step={5}
          size="3"
          onValueChange={([value]) => view.slideZoom(value / 100)}
          onValueCommit={() => { view.commitZoom(); track('music.zoom', 'slider'); }}
        />
        <ControlButton
          className={`ctl-value${Math.abs(view.zoom - view.naturalZoom) > 0.01 ? ' is-changed' : ''}`}
          onClick={() => view.zoomTo(view.naturalZoom)}
          title="Back to the usual size"
          aria-label={`Size: ${Math.round(view.zoom * 100)}%. Back to the usual size`}
        >
          {Math.round(view.zoom * 100)}%
        </ControlButton>
      </div>
    </Field>
    <Stepper
      label="Key"
      value={formatSteps(transpose)}
      isChanged={transpose !== 0}
      canLess={transpose > -11}
      canMore={transpose < 11}
      onLess={() => { onTranspose(Math.max(-11, transpose - 1)); track('music.transpose', 'down'); }}
      onMore={() => { onTranspose(Math.min(11, transpose + 1)); track('music.transpose', 'up'); }}
      onReset={() => { onTranspose(0); track('music.transpose', 'reset'); }}
      resetHint="Back to the written key"
    />
    {!isGuest && <Field label="Sheet music" wide>
      <ControlRow>
        <FilePicker label={isSaving ? 'Saving…' : 'Add'} onChange={onAdd} disabled={isSaving} />
        <ControlButton onClick={onDownload}>Download</ControlButton>
        <ControlButton className="ctl-remove" onClick={onRemove}>Remove</ControlButton>
      </ControlRow>
    </Field>}
  </>
);

/** Plays the tune: repeat and start on the left, tempo on the right */
export const ScoreTransport = ({ view }) => {
  const { isReady, isPlaying, play, pause, toStart, isRepeatOn, setIsRepeatOn, tempo, writtenTempo, setTempo } = view;
  return (
  <div className="player score-transport" role="group" aria-label="Play the tune">
    <div>
      <button
        type="button"
        className={`tp-btn${isRepeatOn ? ' is-on' : ''}`}
        onClick={() => { setIsRepeatOn(!isRepeatOn); track('music.repeat', isRepeatOn ? 'off' : 'on'); }}
        title={isRepeatOn ? 'Stop repeating the tune' : 'Play the tune over and over'}
        aria-label="Repeat the tune"
        aria-pressed={isRepeatOn}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" /></svg>
      </button>
      <button type="button" className="tp-btn" onClick={toStart} disabled={!isReady} title="Back to the start" aria-label="Back to the start">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 5h2.5v14H5zM19 5v14L8.5 12z" /></svg>
      </button>
    </div>
    <button
      type="button"
      className="tp-play"
      disabled={!isReady}
      onClick={() => { isPlaying ? pause() : play(); track('music.play', isPlaying ? 'pause' : 'play'); }}
      aria-label={isPlaying ? 'Pause' : 'Play'}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={isPlaying ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M7 5l12 7-12 7z'} /></svg>
    </button>
    <ControlRow>
      <ControlButton onClick={() => { setTempo(tempo - 5); track('music.tempo', 'slower'); }} disabled={!isReady || tempo <= 20} aria-label="Slower">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
      </ControlButton>
      <ControlButton
        className={`ctl-value${tempo !== writtenTempo ? ' is-changed' : ''}`}
        onClick={() => setTempo(writtenTempo)}
        disabled={!isReady}
        title="Beats a minute. Press for the written tempo"
        aria-label={`Tempo: ${tempo} beats a minute. Back to the written tempo`}
      >
        {tempo ?? '–'}
      </ControlButton>
      <ControlButton onClick={() => { setTempo(tempo + 5); track('music.tempo', 'faster'); }} disabled={!isReady || tempo >= 300} aria-label="Faster">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </ControlButton>
    </ControlRow>
  </div>
  );
};

/** What is known about the version on show, and a vote for it */
const VersionInfo = ({ version, canVote, isGuest, onVote, onDescribe }) => {
  const [draft, setDraft] = useState(null);
  const words = [
    isGuest && version.isMine && 'Just a preview: this vote isn’t kept',
    version.isDefinitive && canVote && 'Most voted',
    version.key && `Key: ${version.key}`,
    version.learnedFrom && `Learned from ${version.learnedFrom}`
  ].filter(Boolean).join(' · ');
  const input = (id, label, placeholder) => (
    <label className="ses-input">
      <span>{label}</span>
      <input type="text" placeholder={placeholder} value={draft?.[id] || ''} onChange={event => setDraft({ ...draft, [id]: event.target.value })} />
    </label>
  );
  const save = async () => {
    const words = Object.fromEntries(Object.entries(draft).map(([id, value]) => [id, value.trim()]));
    if (await onDescribe(words)) setDraft(null);
  };
  return (
    <div className="version-info">
      <span>{words}</span>
      {canVote && (
        <ControlButton isOn={version.isMine} onClick={onVote} aria-label={`Vote for ${version.name}. ${version.votes} ${version.votes === 1 ? 'vote' : 'votes'}`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 5l9 14H3z" /></svg>
          {version.votes}
        </ControlButton>
      )}
      {!isGuest && (
        <ControlButton onClick={() => setDraft({ name: version.name, key: version.key, learnedFrom: version.learnedFrom })}>Details</ControlButton>
      )}
      <Dialog.Root open={!!draft} onOpenChange={(open) => { if (!open) setDraft(null); }}>
        <Dialog.Content maxWidth="440px" aria-describedby={undefined}>
          <Dialog.Title>This version</Dialog.Title>
          {input('name', 'Name', 'Such as: Session version, Tony Rice’s')}
          {input('key', 'Key', 'Such as: D')}
          {input('learnedFrom', 'Learned from', 'A person, recording or book')}
          <div className="ses-actions">
            <ControlButton onClick={() => setDraft(null)}>Cancel</ControlButton>
            <ControlButton isOn onClick={save}>Save</ControlButton>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
};

/** The page of music, as wide as the screen allows */
export const ScorePage = ({ scrollerRef, sheetRef, error, onPress, title, artist, scores, activeScore, onChoose, isSaving, onAdd, isGuest = false, onOrigins, onVote, onDescribe }) => {
  const info = activeScore && (
    <VersionInfo key={activeScore.id} version={activeScore} canVote={scores.length > 1} isGuest={isGuest} onVote={onVote} onDescribe={onDescribe} />
  );
  // One version with nothing said about it needs no line of its own
  const isPlain = scores.length === 1 && !activeScore?.key && !activeScore?.learnedFrom;
  return (
  <div ref={scrollerRef} className="score-scroller">
    <style>{`
      .score-scroller {
        height: 100%;
        overflow-x: hidden;
        overflow-y: auto;
        background: #fff;
        color: #1c2024;
        /* One finger scrolls; two are ours, not the browser's page zoom */
        touch-action: pan-y;
        -webkit-overflow-scrolling: touch;
      }
      .score-paper { max-width: 1200px; margin: 0 auto; padding: 16px 8px 40vh; }
      .score-title { margin: 0 8px; font-size: 17px; line-height: 24px; font-weight: 600; }
      .score-artist { margin: 0 8px; font-size: 14px; line-height: 20px; color: #60646c; }
      /* Its own layer, so the playhead sits behind the notes but over the paper */
      .score-sheet { position: relative; z-index: 0; margin-top: 8px; min-height: 200px; cursor: pointer; }
      .score-head { display: flex; align-items: flex-start; gap: 8px; margin-right: 8px; }
      .score-head > div { flex: 1; min-width: 0; }
      .score-head .ctl-button { flex: 0 0 auto; padding: 0 14px; background: #f0f0f3; color: #1c2024; }
      .score-choice { display: flex; gap: 8px; margin: 12px 8px 0; overflow-x: auto; }
      .score-choice .ctl-button { flex: 0 0 auto; background: #f0f0f3; color: #1c2024; }
      .score-choice .ctl-button.is-on { background: var(--accent-9); color: #fff; }
      .score-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; height: 100%; padding: 24px; text-align: center; background: var(--gray-1); color: var(--gray-12); }
      .score-empty .ctl-button { flex: 0 0 44px; padding: 0 20px; background: var(--accent-9); color: #fff; }
    `}</style>
    {!activeScore ? (
      <div className="score-empty">
        <div>
          <div className="score-title">No tune yet</div>
          <div className="ctl-note">{isGuest ? 'There is no sheet music for this one.' : 'Add a MusicXML file (.xml, .musicxml or .mxl) to read and play it here.'}</div>
        </div>
        {isGuest
          ? <ControlButton onClick={onOrigins}>Origins</ControlButton>
          : <FilePicker label={isSaving ? 'Saving…' : 'Choose a file'} onChange={onAdd} disabled={isSaving} />}
      </div>
    ) : (
      <div className="score-paper">
        <div className="score-head">
          <div>
            {title && <h1 className="score-title">{title}</h1>}
            {artist && <p className="score-artist">{artist}</p>}
          </div>
          {isPlain && info}
          <ControlButton onClick={onOrigins}>Origins</ControlButton>
        </div>
        {scores.length > 1 && (
          <div className="score-choice" role="group" aria-label="Versions">
            {scores.map(item => (
              <ControlButton key={item.id} isOn={item.id === activeScore.id} onClick={() => onChoose(item.id)}>
                {item.name}{item.votes > 0 && <span aria-label={`${item.votes} ${item.votes === 1 ? 'vote' : 'votes'}`}>▲ {item.votes}</span>}
              </ControlButton>
            ))}
          </div>
        )}
        {!isPlain && info}
        {error && <p role="alert" style={{ margin: 16, color: '#ce2c31' }}>{error}</p>}
        <div ref={sheetRef} className="score-sheet" onClick={onPress} />
      </div>
    )}
  </div>
);
};
