import React from 'react';
import { Slider } from '@radix-ui/themes';
import { ControlButton, ControlRow, Field, Stepper } from './Controls';
import { MAX_ZOOM, MIN_ZOOM } from '../hooks/useScore';
import { formatSteps } from '../utils/chords';
import { track } from '../utils/usage';

const FilePicker = ({ label, onChange, disabled }) => (
  <label className="ctl-button ctl-file" aria-disabled={disabled}>
    <input type="file" accept=".xml,.musicxml,.mxl" multiple onChange={onChange} disabled={disabled} />
    {label}
  </label>
);

/** The score's settings, laid out like the settings for the words */
export const ScoreSettings = ({ view, transpose, onTranspose, isSaving, onAdd, onDownload, onRemove }) => (
  <>
    <Field label="Size" wide>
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
    <Stepper
      label="Score tempo"
      value={view.tempo ?? '–'}
      isChanged={view.tempo !== view.writtenTempo}
      canLess={view.isReady && view.tempo > 20}
      canMore={view.isReady && view.tempo < 300}
      onLess={() => { view.setTempo(view.tempo - 5); track('music.tempo', 'slower'); }}
      onMore={() => { view.setTempo(view.tempo + 5); track('music.tempo', 'faster'); }}
      onReset={() => view.setTempo(view.writtenTempo)}
      resetHint="Back to the written tempo"
    />
    <Field label="Score file" wide>
      <ControlRow>
        <FilePicker label={isSaving ? 'Saving…' : 'Add'} onChange={onAdd} disabled={isSaving} />
        <ControlButton onClick={onDownload}>Download</ControlButton>
        <ControlButton className="ctl-remove" onClick={onRemove}>Remove</ControlButton>
      </ControlRow>
    </Field>
    <div className="ctl-field is-wide">
      <ControlButton onClick={view.toStart} disabled={!view.isReady}>Back to the start</ControlButton>
    </div>
  </>
);

/** The page of music, as wide as the screen allows */
export const ScorePage = ({ scrollerRef, sheetRef, error, onPress, title, artist, scores, activeScore, onChoose, isSaving, onAdd }) => (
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
      .score-choice { display: flex; gap: 8px; margin: 12px 8px 0; overflow-x: auto; }
      .score-choice .ctl-button { flex: 0 0 auto; background: #f0f0f3; color: #1c2024; }
      .score-choice .ctl-button.is-on { background: var(--accent-9); color: #fff; }
      .score-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; height: 100%; padding: 24px; text-align: center; background: var(--gray-1); color: var(--gray-12); }
      .score-empty .ctl-button { flex: 0 0 44px; padding: 0 20px; background: var(--accent-9); color: #fff; }
    `}</style>
    {!activeScore ? (
      <div className="score-empty">
        <div>
          <div className="score-title">No sheet music yet</div>
          <div className="ctl-note">Add a MusicXML file (.xml, .musicxml or .mxl) to read and play it here.</div>
        </div>
        <FilePicker label={isSaving ? 'Saving…' : 'Choose a file'} onChange={onAdd} disabled={isSaving} />
      </div>
    ) : (
      <div className="score-paper">
        {title && <h1 className="score-title">{title}</h1>}
        {artist && <p className="score-artist">{artist}</p>}
        {scores.length > 1 && (
          <div className="score-choice" role="group" aria-label="Scores">
            {scores.map(item => (
              <ControlButton key={item.id} isOn={item.id === activeScore.id} onClick={() => onChoose(item.id)}>{item.name}</ControlButton>
            ))}
          </div>
        )}
        {error && <p role="alert" style={{ margin: 16, color: '#ce2c31' }}>{error}</p>}
        <div ref={sheetRef} className="score-sheet" onClick={onPress} />
      </div>
    )}
  </div>
);
