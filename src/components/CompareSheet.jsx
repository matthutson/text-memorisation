import React, { useEffect, useState } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton, Tap } from './Controls';
import Sheet from './Sheet';
import { useScore } from '../hooks/useScore';
import { stepsBetween } from '../utils/compareVersions';
import { readKey } from '../data/facets';
import { track } from '../utils/usage';

const Pane = ({ options, chosen, onChoose, transpose, name, playing, onPlay }) => {
  const option = options.find(item => item.id === chosen);
  const view = useScore({
    score: option.score,
    scoreKey: `${option.id}:${option.score.url || option.score.xml?.length}`,
    isShown: true,
    transpose,
    screenKind: 'compare',
    onPlay: () => onPlay(name)
  });
  // Starting one stops the other
  const { pause, play, isPlaying, isReady, error, scrollerRef, sheetRef, goToPoint } = view;
  useEffect(() => { if (playing !== name) pause(); }, [playing, name, pause]);
  return (
    <section className="compare-pane" aria-label={option.label}>
      <div className="compare-head">
        <button type="button" className="tp-play" disabled={!isReady} onClick={() => (isPlaying ? pause() : play())} aria-label={isPlaying ? `Pause ${option.label}` : `Play ${option.label}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={isPlaying ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M7 5l12 7-12 7z'} /></svg>
          <Tap />
        </button>
        <select value={chosen} onChange={event => onChoose(event.target.value)} aria-label="Which version">
          {options.map(item => <option key={item.id} value={item.id}>{item.label}{item.key ? `, in ${item.key}` : ''}</option>)}
        </select>
      </div>
      <div ref={scrollerRef} className="compare-page">
        {error && <p role="alert">{error}</p>}
        <div ref={sheetRef} onClick={goToPoint} />
      </div>
    </section>
  );
};

/** Two versions of one tune, to look at and hear against each other */
export default function CompareSheet({ options, startId, onClose, onAdd, isSaving }) {
  const [top, setTop] = useState(options.some(item => item.id === startId) ? startId : options[0].id);
  const [bottom, setBottom] = useState(() => options.find(item => item.id !== startId)?.id || options[0].id);
  const [isSameKey, setIsSameKey] = useState(true);
  const [playing, setPlaying] = useState(null);
  const keyOf = (id) => options.find(item => item.id === id)?.key;
  const apart = stepsBetween(keyOf(bottom), keyOf(top));
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Sheet
        title="Compare versions"
        className="is-tall"
        maxWidth="1100px"
        onClose={onClose}
        foot={(
          <>
            {Boolean(apart) && (
              <ControlButton isOn={isSameKey} onClick={() => { setIsSameKey(!isSameKey); track('compare.key', isSameKey ? 'own' : 'same'); }}>
                {isSameKey ? `Both in ${readKey(keyOf(top)).tonic}` : 'Put both in one key'}
              </ControlButton>
            )}
            {onAdd && (
              <label className="ctl-button ctl-file" aria-disabled={isSaving}>
                <input type="file" accept=".xml,.musicxml,.mxl" multiple onChange={onAdd} disabled={isSaving} />
                {isSaving ? 'Saving…' : 'Add yours'}
              </label>
            )}
          </>
        )}
      >
        <p className="compare-note">None of these is the right one. Each is how somebody played it, and yours can sit beside them.</p>
        <div className="compare-panes">
          <Pane name="top" options={options} chosen={top} onChoose={setTop} transpose={0} playing={playing} onPlay={setPlaying} />
          <Pane name="bottom" options={options} chosen={bottom} onChoose={setBottom} transpose={isSameKey && apart ? apart : 0} playing={playing} onPlay={setPlaying} />
        </div>
      </Sheet>
    </Dialog.Root>
  );
}
