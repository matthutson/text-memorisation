import React, { useEffect, useRef, useState } from 'react';
import { Dialog, Slider } from '@radix-ui/themes';
import { ControlButton, ControlRow, Field, Stepper, Tap } from './Controls';
import { MAX_TEMPO, MAX_ZOOM, MIN_TEMPO, MIN_ZOOM } from '../hooks/useScore';
import { formatSteps } from '../utils/chords';
import { track } from '../utils/usage';
import { Explain } from './Words';
import AppearanceField from './AppearanceField';
import { StatusMenu } from './StatusMenu';
import './sessions.css';

const FilePicker = ({ label, onChange, disabled }) => (
  <label className="ctl-button ctl-file" aria-disabled={disabled}>
    <input type="file" accept=".xml,.musicxml,.mxl" multiple onChange={onChange} disabled={disabled} />
    {label}
  </label>
);

const barsLabel = ({ from, to }) => (from === to ? `Bar ${from + 1}` : `Bars ${from + 1}–${to + 1}`);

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
    {view.isLoopNarrowed && (
      <Field label="Repeating" wide>
        <ControlRow>
          <ControlButton onClick={() => { view.setLoopRange(null); track('music.loop', 'whole'); }}>
            {barsLabel(view.loop)}: back to the whole tune
          </ControlButton>
        </ControlRow>
      </Field>
    )}
    {!isGuest && <Field label="Sheet music" wide>
      <ControlRow>
        <FilePicker label={isSaving ? 'Saving…' : 'Add'} onChange={onAdd} disabled={isSaving} />
        <ControlButton onClick={onDownload}>Download</ControlButton>
        <ControlButton className="ctl-remove" onClick={onRemove}>Remove</ControlButton>
      </ControlRow>
    </Field>}
    <AppearanceField />
  </>
);

/** Plays the tune: repeat, metronome and start on the left, tempo on the right */
export const ScoreTransport = ({ view }) => {
  const { isReady, isPlaying, play, pause, toStart, isRepeatOn, setIsRepeatOn, hasClick, toggleClick, tempo, writtenTempo, setTempo } = view;
  return (
  <div className="player score-transport" role="group" aria-label="Play the tune">
    <div>
      <button
        type="button"
        className={`tp-btn${isRepeatOn ? ' is-on' : ''}`}
        onClick={() => { setIsRepeatOn(!isRepeatOn); track('music.repeat', isRepeatOn ? 'off' : 'on'); }}
        title={isRepeatOn ? 'Stop repeating' : 'Repeat the tune, or drag the handles to repeat part of it'}
        aria-label="Repeat the tune"
        aria-pressed={isRepeatOn}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" /></svg>
        <Tap />
      </button>
      <button
        type="button"
        className={`tp-btn${hasClick ? ' is-on' : ''}`}
        onClick={() => { toggleClick(); track('music.metronome', hasClick ? 'off' : 'on'); }}
        title={hasClick ? 'Turn the metronome off' : 'Click along with the tune'}
        aria-label="Metronome"
        aria-pressed={hasClick}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3h6l4 18H5zM6.5 15h11M12 15l6.5-9" /></svg>
        <Tap />
      </button>
      <button type="button" className="tp-btn" onClick={toStart} disabled={!isReady} title="Back to the start" aria-label="Back to the start">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 5h2.5v14H5zM19 5v14L8.5 12z" /></svg>
        <Tap />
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
      <Tap />
    </button>
    <ControlRow>
      <ControlButton onClick={() => { setTempo(tempo - 5); track('music.tempo', 'slower'); }} disabled={!isReady || tempo <= MIN_TEMPO} aria-label="Slower">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
      </ControlButton>
      <ControlButton
        className={`ctl-value${tempo !== writtenTempo ? ' is-changed' : ''}`}
        onClick={() => setTempo(writtenTempo)}
        disabled={!isReady}
        title="Speed, in beats a minute. Press for the written speed"
        aria-label={`Tempo: ${tempo} beats a minute. Back to the written tempo`}
      >
        {tempo ?? '–'}
      </ControlButton>
      <ControlButton onClick={() => { setTempo(tempo + 5); track('music.tempo', 'faster'); }} disabled={!isReady || tempo >= MAX_TEMPO} aria-label="Faster">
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

/**
 * What is being repeated, shaded, with a handle at each end to drag to another
 * bar. They work like the handles on selected text.
 */
const LoopHandles = ({ bars, loop, barAt, onChange, scrollerRef }) => {
  const [draft, setDraft] = useState(null); // where they are while one is held
  const holdRef = useRef(null);
  useEffect(() => () => cancelAnimationFrame(holdRef.current?.frame), []);
  const shown = draft || loop;
  const inside = bars.filter(bar => bar.index >= shown.from && bar.index <= shown.to);
  if (!inside.length) return null;

  const lines = [];
  inside.forEach(bar => {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.top - bar.top) < 4) line.right = bar.right;
    else lines.push({ left: bar.left, right: bar.right, top: bar.top, bottom: bar.bottom });
  });

  const move = (end, bar, from) => (end === 'from'
    ? { from: Math.min(bar, from.to), to: from.to }
    : { from: from.from, to: Math.max(bar, from.from) });

  const follow = () => {
    const hold = holdRef.current;
    if (!hold) return;
    // Held near the top or bottom, the page comes along
    const view = scrollerRef.current.getBoundingClientRect();
    const over = Math.min(0, hold.y - view.top - 48) + Math.max(0, hold.y - view.bottom + 48);
    if (over) scrollerRef.current.scrollTop += Math.max(-12, Math.min(12, over / 4));
    const bar = barAt(hold.x, hold.y - hold.offset);
    if (bar !== null) {
      const next = move(hold.end, bar, hold.range);
      if (next.from !== hold.range.from || next.to !== hold.range.to) { hold.range = next; setDraft(next); }
    }
    hold.frame = requestAnimationFrame(follow);
  };
  const letGo = (isKept) => {
    const hold = holdRef.current;
    if (!hold) return;
    cancelAnimationFrame(hold.frame);
    holdRef.current = null;
    setDraft(null);
    if (isKept && (hold.range.from !== loop.from || hold.range.to !== loop.to)) { onChange(hold.range); track('music.loop', 'drag'); }
  };

  const handle = (end) => {
    const bar = end === 'from' ? inside[0] : inside[inside.length - 1];
    const x = end === 'from' ? bar.left : bar.right;
    return (
      <div
        key={end}
        className={`loop-handle is-${end}`}
        style={{ left: x, top: bar.top, height: bar.bottom - bar.top }}
        role="slider"
        tabIndex={0}
        aria-label={end === 'from' ? 'Repeat from' : 'Repeat to'}
        aria-valuemin={1}
        aria-valuemax={bars[bars.length - 1].index + 1}
        aria-valuenow={shown[end] + 1}
        aria-valuetext={`Bar ${shown[end] + 1}`}
        onPointerDown={(event) => {
          if (event.button > 0 || holdRef.current) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          const box = event.currentTarget.getBoundingClientRect();
          // The finger is on the knob, above or below the line it moves along
          holdRef.current = { end, id: event.pointerId, x: event.clientX, y: event.clientY, offset: event.clientY - (box.top + (end === 'from' ? 32 : 6) + (bar.bottom - bar.top) / 2), range: loop };
          follow();
        }}
        onPointerMove={(event) => {
          if (holdRef.current?.id === event.pointerId) Object.assign(holdRef.current, { x: event.clientX, y: event.clientY });
        }}
        onPointerUp={(event) => { if (holdRef.current?.id === event.pointerId) letGo(true); }}
        onPointerCancel={(event) => { if (holdRef.current?.id === event.pointerId) letGo(false); }}
        onKeyDown={(event) => {
          const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
          if (!by) return;
          event.preventDefault();
          event.stopPropagation();
          onChange(move(end, Math.max(0, Math.min(bars[bars.length - 1].index, loop[end] + by)), loop));
        }}
      />
    );
  };

  return (
    <>
      {lines.map(line => (
        <div key={line.top} className="loop-shade" style={{ left: line.left, top: line.top - 6, width: line.right - line.left, height: line.bottom - line.top + 12 }} />
      ))}
      {handle('from')}
      {handle('to')}
      {draft && <div className="loop-label" role="status" style={{ top: lines[0].top - 44 }}>{barsLabel(shown)}</div>}
    </>
  );
};

/** The page of music, as wide as the screen allows */
export const ScorePage = ({ view, scrollerRef, sheetRef, error, onPress, title, artist, about = [], scores, activeScore, onChoose, isSaving, onAdd, isGuest = false, onOrigins, onVote, onDescribe, lesson, song, onStatus, onCompare }) => {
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
        background: var(--paper);
        color: var(--ink);
        /* One finger scrolls; two are ours, not the browser's page zoom */
        touch-action: pan-y;
        -webkit-overflow-scrolling: touch;
      }
      .score-paper { max-width: 1200px; margin: 0 auto; padding: 16px 8px 40vh; }
      .score-title { margin: 0 8px; font-size: 17px; line-height: 24px; font-weight: 600; }
      .score-about { display: flex; flex-wrap: wrap; gap: 0 16px; margin: 4px 8px 0; font-size: 14px; line-height: 20px; color: var(--ink-soft); }
      .score-about > .explain { margin: 0; }
      .score-artist { margin: 0 8px; font-size: 14px; line-height: 20px; color: var(--ink-soft); }
      /* Its own layer, so the playhead sits behind the notes but over the paper */
      .score-stage { position: relative; isolation: isolate; margin-top: 8px; }
      .score-sheet { position: relative; z-index: 1; min-height: 200px; cursor: pointer; }
      .loop-shade { position: absolute; z-index: 0; background: var(--loop-shade); border-radius: 4px; pointer-events: none; }
      .loop-handle { position: absolute; z-index: 2; width: 0; touch-action: none; cursor: ew-resize; outline: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
      /* What can be taken hold of, a good deal bigger than what is seen */
      .loop-handle { width: 44px; box-sizing: content-box; }
      .loop-handle.is-from { padding: 32px 0 6px; transform: translate(-16px, -32px); }
      .loop-handle.is-to { padding: 6px 0 32px; transform: translate(-28px, -6px); }
      .loop-handle::before { content: ''; position: absolute; top: 0; bottom: 0; width: 2px; background: var(--loop); }
      .loop-handle::after { content: ''; position: absolute; width: 16px; height: 16px; border-radius: 50%; background: var(--loop); box-shadow: 0 1px 4px #0000004d; }
      .loop-handle.is-from::before { left: 15px; top: 20px; }
      .loop-handle.is-from::after { left: 8px; top: 8px; }
      .loop-handle.is-to::before { left: 27px; bottom: 20px; }
      .loop-handle.is-to::after { left: 20px; bottom: 8px; }
      .loop-handle:focus-visible::after { outline: 2px solid var(--loop); outline-offset: 3px; }
      .loop-label { position: absolute; z-index: 3; left: 50%; transform: translateX(-50%); padding: 4px 12px; border-radius: 14px; background: var(--ink); color: var(--paper); font-size: 14px; line-height: 20px; white-space: nowrap; pointer-events: none; }
      .score-head { display: flex; align-items: flex-start; gap: 8px; margin-right: 8px; }
      .score-head > div { flex: 1; min-width: 0; }
      .score-head .ctl-button { flex: 0 0 auto; padding: 0 14px; background: var(--paper-button); color: var(--ink); }
      .score-choice { display: flex; gap: 8px; margin: 12px 8px 0; overflow-x: auto; }
      .score-choice .ctl-button { flex: 0 0 auto; background: var(--paper-button); color: var(--ink); }
      .score-choice .ctl-button.is-on { background: var(--accent-9); color: #fff; }
      .score-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; height: 100%; padding: 24px; text-align: center; background: var(--gray-1); color: var(--gray-12); }
      .score-empty .ctl-button { flex: 0 0 44px; padding: 0 20px; background: var(--accent-9); color: #fff; }
    `}</style>
    {!activeScore ? (
      <div className="score-empty">
        <div>
          <div className="score-title">No tune yet</div>
          <div className="ctl-note">{isGuest ? 'There is no sheet music for this one.' : 'Add its sheet music to read and play it here. The file is called MusicXML (.xml, .musicxml or .mxl), and most music apps can save one.'}</div>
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
            {about.length > 0 && (
              <p className="score-about">
                {about.map(({ word, label }) => <Explain key={label} word={word} onAsk={view.pause}>{label}</Explain>)}
              </p>
            )}
          </div>
          {isPlain && info}
          <ControlButton onClick={onOrigins}>Origins</ControlButton>
        </div>
        {!lesson?.isOn && (
          <div className="score-tools">
            <ControlButton className="is-main" disabled={!lesson?.canStart} onClick={lesson?.start}>{lesson?.hasBegun ? 'Carry on learning' : 'Learn this'}</ControlButton>
            {onCompare && <ControlButton onClick={onCompare} aria-label="Compare versions">Compare</ControlButton>}
            {onStatus && <StatusMenu song={song} onChange={onStatus} />}
          </div>
        )}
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
        {error && <p role="alert" style={{ margin: 16, color: 'var(--red-11)' }}>{error}</p>}
        <div className={`score-stage${lesson?.isCovered ? ' is-covered' : ''}`}>
          <div ref={sheetRef} className="score-sheet" onClick={onPress} />
          {view.loop && !view.isStretching && (
            <LoopHandles bars={view.bars} loop={view.loop} barAt={view.barAt} onChange={view.setLoopRange} scrollerRef={scrollerRef} />
          )}
        </div>
      </div>
    )}
  </div>
);
};
