import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SongAudio from '../utils/songAudio';
import { peaksFromBuffer } from '../utils/peaks';
import { ControlButton, ControlRow, Field, Stepper } from './Controls';
import { boolOr, loadSettings, numberOr, saveSettings } from '../utils/practiceSettings';
import { snapLoop, stickySnap, secondsPerBeat, gridUnit, findOnsets, nearestOnset } from '../utils/beatGrid';
import { track } from '../utils/usage';

const waveformHeight = () => (window.innerWidth < 768 ? 64 : 96);

const formatTime = (seconds, { signed = false, tenths: showTenths = true } = {}) => {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return showTenths ? '--:--.-' : '--:--';
  const total = Math.max(0, seconds);
  const mins = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  const tenths = Math.floor((total * 10) % 10);
  return `${signed ? '-' : ''}${mins}:${secs.toString().padStart(2, '0')}${showTenths ? `.${tenths}` : ''}`;
};

// The transport's clock gives up its tenths on a phone, so the buttons
// between the two readings can be a size a thumb finds easily
const clockOptions = (extra = {}) => ({ ...extra, tenths: window.innerWidth > 640 });

// Icons are drawn on a 24 unit grid so they line up at any button size
const glyphs = {
  play: <path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none" />,
  pause: <path d="M8 4h3v16H8zM13 4h3v16h-3z" fill="currentColor" stroke="none" />,
  back5: <><path d="M12 6l-8 6 8 6z" fill="currentColor" stroke="none" /><path d="M21 6l-8 6 8 6z" fill="currentColor" stroke="none" /></>,
  fwd5: <><path d="M12 6l8 6-8 6z" fill="currentColor" stroke="none" /><path d="M3 6l8 6-8 6z" fill="currentColor" stroke="none" /></>,
  repeat: <><path d="M17 2l3 3-3 3" /><path d="M20 5H8a4 4 0 0 0-4 4v1" /><path d="M7 22l-3-3 3-3" /><path d="M4 19h12a4 4 0 0 0 4-4v-1" /></>,
  cross: <path d="M6 6l12 12M18 6L6 18" />,
  arrowLeft: <path d="M15 5l-7 7 7 7" />,
  arrowRight: <path d="M9 5l7 7-7 7" />,
  sliders: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronUp: <path d="M6 15l6-6 6 6" />
};

const Glyph = ({ name, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {glyphs[name]}
  </svg>
);

/**
 * The practice transport: waveform, A-B looping, speed and key.
 */
export default function SongPlayer({
  songId,
  stems = [],
  isDarkMode,
  isStemsPanelOpen,
  onToggleStemsPanel,
  onEngineReady,
  bpm = 0,
  meter = 4,
  // Another panel wants the screen: fold down until it is done with, and say
  // so when the fold button is pressed instead of opening on top of it
  isYielding = false,
  onReclaim
}) {
  // How this song was left last time: its speed, key, loop and zoom
  const saved = useMemo(() => loadSettings(songId), [songId]);

  const [engineState, setEngineState] = useState('idle'); // idle | loading | ready | error
  const [duration, setDuration] = useState(0);
  // The clock is written straight to the page every frame. Putting every tick
  // in state re-rendered the transport a dozen times a second, and a rebuild
  // that lands under a thumb is a tap that never happened.
  const [displayTime, setDisplayTime] = useState(0);
  const elapsedLabelRef = useRef(null);
  const remainingLabelRef = useRef(null);
  const showTimeRef = useRef(() => {});
  const [isPlaying, setIsPlaying] = useState(false);
  const [peaks, setPeaks] = useState(null);
  const [loopA, setLoopA] = useState(() => numberOr(saved.loopA, null, { min: 0 }));
  const [loopB, setLoopB] = useState(() => numberOr(saved.loopB, null, { min: 0 }));
  const [isLoopOn, setIsLoopOn] = useState(() => boolOr(saved.isLoopOn, false));
  // Keep the loop a whole number of beats long, so the pulse carries over the wrap
  const [isSnapOn, setIsSnapOn] = useState(() => boolOr(saved.isSnapOn, false));
  // Play the whole song again from the top each time it finishes
  const [isRepeatOn, setIsRepeatOn] = useState(() => boolOr(saved.isRepeatOn, false));
  const repeatRef = useRef(isRepeatOn);
  repeatRef.current = isRepeatOn;
  const [speed, setSpeed] = useState(() => numberOr(saved.speed, 1, { min: 0.25, max: 2 }));
  const [pitch, setPitch] = useState(() => numberOr(saved.pitch, 0, { min: -12, max: 12 }));
  const [zoom, setZoom] = useState(() => numberOr(saved.zoom, 1, { min: 1, max: 32 }));
  const [dragging, setDragging] = useState(null);
  const [height] = useState(waveformHeight);
  // Folded down to one row of transport, to give the words the screen; the
  // choice holds for every song, since it is about reading, not the song
  const [isFolded, setIsFolded] = useState(() => localStorage.getItem('player_collapsed') === '1');
  const isCollapsed = isFolded || isYielding;
  const toggleCollapsed = () => {
    const next = !isCollapsed;
    if (isYielding) onReclaim?.();
    setIsFolded(next);
    localStorage.setItem('player_collapsed', next ? '1' : '0');
    track('player.collapse', next ? 'collapse' : 'expand');
  };

  const engineRef = useRef(null);
  const canvasRef = useRef(null);
  const trackRef = useRef(null);
  const timeRef = useRef(0);
  const drawRef = useRef(() => {});

  // The canvas needs real colours; everything else takes the theme's own
  const colors = useMemo(() => ({
    wave: isDarkMode ? '#5a6169' : '#c1c8cd',
    played: '#0090ff',
    head: '#e5484d',
    loopFill: isDarkMode ? 'rgba(0,144,255,0.18)' : 'rgba(0,144,255,0.12)'
  }), [isDarkMode]);

  const sources = useMemo(() => stems.map(stem => stem.src).join('|'), [stems]);

  // ---- Engine ------------------------------------------------------------
  useEffect(() => {
    if (!stems.length) return undefined;

    const engine = new SongAudio();
    engineRef.current = engine;
    let cancelled = false;
    setEngineState('loading');

    engine.load(stems)
      .then(() => {
        if (cancelled) return;
        setDuration(engine.duration);
        const first = engine.tracks[0];
        if (first) setPeaks(peaksFromBuffer(first.src, first.buffer).peaks);
        setEngineState('ready');
        if (onEngineReady) onEngineReady(engine);
      })
      .catch(error => {
        console.warn('[SongPlayer] Could not load the tracks:', error?.message || error);
        if (!cancelled) setEngineState('error');
      });

    const offPlay = engine.on('play', () => setIsPlaying(true));
    const offPause = engine.on('pause', () => setIsPlaying(false));
    // A seek from elsewhere still moves the readout and the playhead
    // An A-B loop never reaches the end, so this only ever repeats the song
    const offEnd = engine.on('end', () => {
      if (!repeatRef.current) return;
      engine.seek(0);
      engine.play();
    });
    // The words under a finger: the playhead goes along with them, drawn
    // straight to the page so nothing gets in the way of the scroll
    const offScrub = engine.on('scrub', (at) => {
      timeRef.current = at;
      showTimeRef.current(at);
      drawRef.current();
    });
    const offSeek = engine.on('seek', (at) => {
      timeRef.current = at;
      setDisplayTime(at);
      showTimeRef.current(at);
      drawRef.current();
    });

    return () => {
      cancelled = true;
      offPlay();
      offPause();
      offSeek();
      offScrub();
      offEnd();
      engine.destroy();
      engineRef.current = null;
      if (onEngineReady) onEngineReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources]);

  /** Write the clock without going through React */
  const showTime = useCallback((at) => {
    if (elapsedLabelRef.current) elapsedLabelRef.current.textContent = formatTime(at, clockOptions());
    if (remainingLabelRef.current) {
      remainingLabelRef.current.textContent = formatTime(duration ? duration - at : 0, clockOptions({ signed: true }));
    }
  }, [duration]);

  useEffect(() => { showTimeRef.current = showTime; }, [showTime]);

  // Follow the playhead while it moves
  useEffect(() => {
    if (!isPlaying) return undefined;
    let frame;
    let lastShown = -1;
    let lastDrawn = 0;
    // Zoomed in, the marks and the loop handles move with the playhead, and
    // those are drawn by React; zoomed out they sit still and the clock alone
    // needs to keep up.
    const rerenderEvery = zoom > 1 ? 0.1 : 0.5;

    const tick = () => {
      const engine = engineRef.current;
      if (engine) {
        // The smoothed clock, so the playhead glides rather than hops
        const t = engine.scrubTime ?? engine.smoothTime;
        timeRef.current = t;
        showTime(t);
        if (Math.abs(t - lastShown) >= rerenderEvery) {
          lastShown = t;
          setDisplayTime(t);
        }
      }
      // Thirty times a second is past the point where a moving line looks
      // smooth, and it halves the work of redrawing the whole waveform.
      const now = performance.now();
      if (now - lastDrawn > 32) {
        lastDrawn = now;
        drawRef.current();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, zoom, showTime]);

  // ---- Settings that the engine owns -------------------------------------
  // engineState is a dependency so a remembered speed or key is applied again
  // once the tracks have finished loading, not just when the control is used.
  useEffect(() => { engineRef.current?.setTempo(speed); }, [speed, engineState]);
  useEffect(() => { engineRef.current?.setSemitones(pitch); }, [pitch, engineState]);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isLoopOn && loopA !== null && loopB !== null && loopB > loopA) engine.setLoop(loopA, loopB);
    else engine.setLoop(null, null);
  }, [isLoopOn, loopA, loopB, engineState]);

  // Keep the song's settings for next time
  useEffect(() => {
    saveSettings(songId, { speed, pitch, zoom, loopA, loopB, isLoopOn, isSnapOn, isRepeatOn });
  }, [songId, speed, pitch, zoom, loopA, loopB, isLoopOn, isSnapOn, isRepeatOn]);

  // ---- Waveform ----------------------------------------------------------
  const windowFor = useCallback((atTime) => {
    const total = duration || 1;
    const span = total / zoom;
    const start = Math.min(Math.max(0, atTime - span / 2), Math.max(0, total - span));
    return { start, span: Math.min(span, total) };
  }, [duration, zoom]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth;
    const boxHeight = canvas.clientHeight;
    if (!width || !boxHeight) return;

    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(boxHeight * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(boxHeight * ratio);
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, boxHeight);

    const view = windowFor(timeRef.current);
    const xOf = (seconds) => ((seconds - view.start) / view.span) * width;
    const middle = boxHeight / 2;

    if (loopA !== null && loopB !== null && loopB > loopA) {
      ctx.fillStyle = colors.loopFill;
      ctx.fillRect(xOf(loopA), 0, xOf(loopB) - xOf(loopA), boxHeight);
    }

    if (peaks && peaks.length) {
      const playedX = xOf(timeRef.current);
      const step = 3;
      const total = duration || 1;
      for (let x = 0; x < width; x += step) {
        const seconds = view.start + (x / width) * view.span;
        const index = Math.floor((seconds / total) * peaks.length);
        const peak = peaks[Math.min(Math.max(0, index), peaks.length - 1)] || 0;
        const barHeight = Math.max(1.5, peak * (boxHeight - 10));
        ctx.fillStyle = x <= playedX ? colors.played : colors.wave;
        ctx.fillRect(x, middle - barHeight / 2, 2, barHeight);
      }
    }

    ctx.lineWidth = 2;
    [loopA, loopB].forEach(point => {
      if (point === null) return;
      ctx.strokeStyle = colors.played;
      ctx.beginPath();
      ctx.moveTo(xOf(point), 0);
      ctx.lineTo(xOf(point), boxHeight);
      ctx.stroke();
    });

    const headX = xOf(timeRef.current);
    ctx.strokeStyle = colors.head;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(headX, 0);
    ctx.lineTo(headX, boxHeight);
    ctx.stroke();
  }, [colors, duration, loopA, loopB, peaks, windowFor]);

  useEffect(() => {
    drawRef.current = draw;
    draw();
  }, [draw, displayTime, isCollapsed]);

  useEffect(() => {
    const onResize = () => drawRef.current();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // ---- Transport ---------------------------------------------------------
  const seek = useCallback((seconds) => {
    const engine = engineRef.current;
    if (!engine || !duration) return;
    const at = engine.seek(seconds);
    timeRef.current = at;
    setDisplayTime(at);
    drawRef.current();
  }, [duration]);

  const timeFromEvent = useCallback((event) => {
    const track = trackRef.current;
    if (!track || !duration) return 0;
    const rect = track.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    const view = windowFor(timeRef.current);
    return Math.min(Math.max(0, view.start + ratio * view.span), duration);
  }, [duration, windowFor]);

  const handlePointerDown = (event) => {
    if (!duration) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    seek(timeFromEvent(event));
    setDragging('playhead');
  };

  const handlePointerMove = (event) => {
    if (!dragging) return;
    const t = timeFromEvent(event);
    if (dragging === 'playhead') seek(t);
    // While dragging the grid is sticky, not strict: a point only lands on a
    // beat when it is already close to one, so it can still be placed by hand
    const beat = isSnapOn ? secondsPerBeat(bpm) : 0;
    const pull = (time, origin) => {
      if (!isSnapOn) return time;
      // A transition under the finger wins; otherwise the beat grid does
      const onset = nearestOnset(onsets, time, (beat || 0.35) / 4);
      if (onset !== null) return onset;
      if (!beat || origin === null) return time;
      const unit = gridUnit(Math.abs(time - origin), bpm, meter) || beat;
      return stickySnap(time, origin, unit, beat / 4);
    };
    if (dragging === 'A') setLoopA(Math.min(pull(t, loopB), (loopB ?? duration) - 0.1));
    if (dragging === 'B') setLoopB(Math.max(pull(t, loopA), (loopA ?? 0) + 0.1));
  };

  const togglePlay = () => {
    const engine = engineRef.current;
    if (!engine) return;
    track('transport.play', isPlaying ? 'pause' : 'play');
    if (isPlaying) engine.pause();
    else engine.play();
  };

  // With the grid on, the loop moves by whole beats so it stays in phase
  const step = isSnapOn && bpm > 0 ? secondsPerBeat(bpm) : 0.5;
  const stepLabel = (direction) => isSnapOn && bpm > 0
    ? `Nudge the loop one beat ${direction}`
    : `Nudge the loop half a second ${direction}`;

  const nudge = (delta) => {
    track('loop.nudge', delta < 0 ? 'earlier' : 'later');
    if (loopA === null || loopB === null) {
      seek(timeRef.current + delta);
      return;
    }
    const width = loopB - loopA;
    const start = Math.min(Math.max(0, loopA + delta), Math.max(0, duration - width));
    setLoopA(start);
    setLoopB(start + width);
  };

  // A loop squared off to whole beats, when the grid is on and a tempo is known
  const squared = (start, end, anchor = 'start') =>
    isSnapOn ? snapLoop(start, end, { bpm, meter, anchor, duration }) : { start, end };

  // Where the music turns over. A tempo cannot say where beat one falls, so
  // the start of a loop is placed by the sound rather than by the count.
  const onsets = useMemo(() => findOnsets(peaks, duration), [peaks, duration]);
  // How far a point may be pulled: a beat when there is a tempo, otherwise
  // close enough that it still reads as the spot that was asked for
  const snapWindow = isSnapOn ? (bpm > 0 ? secondsPerBeat(bpm) : 0.35) : 0;
  const onTransition = (time) => (isSnapOn ? nearestOnset(onsets, time, snapWindow) ?? time : time);

  const scaleLoop = (factor) => {
    if (loopA === null || loopB === null) return;
    track('loop.scale', factor < 1 ? 'half' : 'double');
    const wanted = Math.min(duration, loopA + Math.max(0.2, (loopB - loopA) * factor));
    setLoopB(squared(loopA, wanted).end);
  };

  const setA = () => {
    track('loop.setA');
    const start = onTransition(timeRef.current);
    setLoopA(start);
    // The loop keeps its whole number of beats, now counted from the new start
    if (loopB !== null && loopB > start) setLoopB(squared(start, loopB).end);
    if (loopB !== null && loopB <= start) setLoopB(null);
  };

  const setB = () => {
    track('loop.setB');
    const t = onTransition(timeRef.current);
    if (loopA === null || t <= loopA) return;
    setLoopB(squared(loopA, t).end);
    setIsLoopOn(true);
  };

  const clearLoop = () => {
    track('loop.clear');
    setLoopA(null);
    setLoopB(null);
    setIsLoopOn(false);
  };

  // ---- Rendering ---------------------------------------------------------
  if (!stems.length) {
    return (
      <div className="player ctl-line" style={{ padding: '6px 12px' }}>
        <ControlButton isOn={!!isStemsPanelOpen} onClick={onToggleStemsPanel}>
          <Glyph name="sliders" /> Add a backing track
        </ControlButton>
      </div>
    );
  }

  const view = windowFor(displayTime);
  const positionPercent = (seconds) => `${((seconds - view.start) / view.span) * 100}%`;
  const isInView = (seconds) => seconds >= view.start && seconds <= view.start + view.span;

  return (
    <div className="player">
      {/* Waveform */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragging(null)}
        onPointerCancel={() => setDragging(null)}
        style={{ position: 'relative', height, cursor: 'pointer', touchAction: 'none', display: isCollapsed ? 'none' : 'block' }}
      >
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />

        {engineState !== 'ready' && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: 'var(--gray-11)' }}>
            {engineState === 'error' ? 'Could not load the backing track' : 'Loading the track…'}
          </div>
        )}

        {[['A', loopA], ['B', loopB]].map(([name, point]) => (point === null || !isInView(point)) ? null : (
          <div
            key={name}
            onPointerDown={(event) => { event.stopPropagation(); setDragging(name); trackRef.current?.setPointerCapture?.(event.pointerId); }}
            style={{
              position: 'absolute', top: 0, left: positionPercent(point), transform: 'translateX(-50%)',
              height: '100%', width: 18, display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
              cursor: 'ew-resize', touchAction: 'none'
            }}
          >
            <span style={{ background: colors.played, color: '#fff', fontSize: 10, fontWeight: 700, lineHeight: '14px', padding: '0 5px', borderRadius: 3 }}>
              {name}
            </span>
          </div>
        ))}

      </div>

      {/* Transport: play in the middle, a skip either side of it, the clocks
          beyond them, and repeat and fold matching each other at the ends. A
          grid keeps the middle in the middle whatever the clocks say. */}
      <div className="player-transport">
        <button
          type="button"
          className={`tp-btn${isRepeatOn ? ' is-on' : ''}`}
          onClick={() => { setIsRepeatOn(!isRepeatOn); track('transport.repeat', isRepeatOn ? 'off' : 'on'); }}
          title={isRepeatOn ? 'Stop repeating the song' : 'Play the song again each time it ends'}
          aria-label="Repeat the song"
          aria-pressed={isRepeatOn}
        >
          <Glyph name="repeat" size={20} />
        </button>
        <span ref={elapsedLabelRef} className="tp-clock">
          {formatTime(displayTime, clockOptions())}
        </span>
        <div className="player-buttons">
          <button type="button" className="tp-btn" onClick={() => seek(timeRef.current - 5)} title="Back five seconds" aria-label="Back five seconds">
            <Glyph name="back5" size={22} />
          </button>
          <button type="button" className="tp-play" onClick={togglePlay} title={isPlaying ? 'Pause' : 'Play'} aria-label={isPlaying ? 'Pause' : 'Play'}>
            <Glyph name={isPlaying ? 'pause' : 'play'} size={24} />
          </button>
          <button type="button" className="tp-btn" onClick={() => seek(timeRef.current + 5)} title="Forward five seconds" aria-label="Forward five seconds">
            <Glyph name="fwd5" size={22} />
          </button>
        </div>
        <span ref={remainingLabelRef} className="tp-clock" style={{ textAlign: 'right' }}>
          {formatTime(duration ? duration - displayTime : 0, clockOptions({ signed: true }))}
        </span>
        <button
          type="button"
          className="tp-btn"
          onClick={toggleCollapsed}
          title={isCollapsed ? 'Show the full player' : 'Fold the player away to read'}
          aria-label={isCollapsed ? 'Show the full player' : 'Fold the player away'}
          aria-expanded={!isCollapsed}
        >
          <Glyph name={isCollapsed ? 'chevronUp' : 'chevronDown'} size={20} />
        </button>
      </div>

      {!isCollapsed && (
        <div className="ctl-grid">
          <Stepper
            label="Speed"
            value={`${Math.round(speed * 100)}%`}
            isChanged={speed !== 1}
            canLess={speed > 0.25}
            canMore={speed < 2}
            onLess={() => { setSpeed(Math.max(0.25, Math.round((speed - 0.05) * 100) / 100)); track('speed', 'slower'); }}
            onMore={() => { setSpeed(Math.min(2, Math.round((speed + 0.05) * 100) / 100)); track('speed', 'faster'); }}
            onReset={() => setSpeed(1)}
            resetHint="Back to normal speed"
          />
          <Stepper
            label="Pitch"
            value={`${pitch > 0 ? '+' : ''}${pitch}`}
            isChanged={pitch !== 0}
            canLess={pitch > -12}
            canMore={pitch < 12}
            onLess={() => { setPitch(Math.max(-12, pitch - 1)); track('pitch', 'down'); }}
            onMore={() => { setPitch(Math.min(12, pitch + 1)); track('pitch', 'up'); }}
            onReset={() => setPitch(0)}
            resetHint="Back to the original key"
          />

          <Field label="Loop" wide>
            <ControlRow>
              <ControlButton isOn={loopA !== null} onClick={setA} title="Start the loop at the playhead" aria-label="Start the loop here">A</ControlButton>
              <ControlButton isOn={loopB !== null} onClick={setB} disabled={loopA === null} title="End the loop at the playhead" aria-label="End the loop here">B</ControlButton>
              <ControlButton
                isOn={isLoopOn && loopB !== null}
                onClick={() => { setIsLoopOn(!isLoopOn); track('loop.toggle', isLoopOn ? 'off' : 'on'); }}
                disabled={loopA === null || loopB === null}
                title="Repeat from A to B"
                aria-label="Repeat from A to B"
              >{isLoopOn && loopB !== null ? 'On' : 'Off'}</ControlButton>
              <ControlButton
                isOn={isSnapOn}
                onClick={() => {
                  const next = !isSnapOn;
                  setIsSnapOn(next);
                  track('loop.beatGrid', next ? 'on' : 'off');
                  // Square off the loop that is already set, so the change is audible at once
                  if (next && loopA !== null && loopB !== null && bpm > 0) {
                    const { end } = snapLoop(loopA, loopB, { bpm, meter, duration });
                    setLoopB(end);
                  }
                }}
                title={bpm > 0
                  ? `Keep the loop a whole number of beats long at ${bpm} BPM`
                  : 'Set the metronome tempo to snap the loop to the beat'}
                disabled={!(bpm > 0)}
              >Snap</ControlButton>
              <ControlButton onClick={clearLoop} disabled={loopA === null} title="Clear the loop" aria-label="Clear the loop"><Glyph name="cross" size={18} /></ControlButton>
              <span className="player-advanced">
                <ControlButton onClick={() => nudge(-step)} title={stepLabel('earlier')} aria-label={stepLabel('earlier')}><Glyph name="arrowLeft" /></ControlButton>
                <ControlButton onClick={() => nudge(step)} title={stepLabel('later')} aria-label={stepLabel('later')}><Glyph name="arrowRight" /></ControlButton>
                <ControlButton onClick={() => scaleLoop(0.5)} title="Halve the loop" aria-label="Halve the loop">½</ControlButton>
                <ControlButton onClick={() => scaleLoop(2)} title="Double the loop" aria-label="Double the loop">×2</ControlButton>
              </span>
            </ControlRow>
          </Field>

          <Stepper
            label="Zoom"
            value={`${zoom}×`}
            isChanged={zoom > 1}
            canLess={zoom > 1}
            canMore={zoom < 32}
            onLess={() => { setZoom(current => Math.max(1, current / 2)); track('zoom', 'out'); }}
            onMore={() => { setZoom(current => Math.min(32, current * 2)); track('zoom', 'in'); }}
            onReset={() => setZoom(1)}
            resetHint="Show the whole track"
          />
          <Field label="Tracks">
            <ControlButton isOn={!!isStemsPanelOpen} onClick={onToggleStemsPanel} title="Add, split and mix the backing tracks">
              <Glyph name="sliders" size={18} /> Mixer
            </ControlButton>
          </Field>
        </div>
      )}

      <style>{`
        .player {
          flex-shrink: 0;
          border-top: 1px solid var(--gray-a5);
          background: var(--color-panel-solid);
          color: var(--gray-12);
          user-select: none;
          -webkit-user-select: none;
        }
        .player-transport {
          display: grid;
          grid-template-columns: 44px minmax(0, 1fr) auto minmax(0, 1fr) 44px;
          align-items: center;
          gap: 8px;
          padding: 8px 12px;
        }
        .player-buttons { display: flex; align-items: center; gap: 12px; }
        .tp-btn, .tp-play {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          width: 44px;
          height: 44px;
          margin: 0;
          padding: 0;
          border: 0;
          border-radius: 50%;
          background: transparent;
          color: var(--gray-12);
          cursor: pointer;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
        }
        /* Only play is filled in: it is the one the eye should go to */
        .tp-play { width: 72px; height: 48px; border-radius: 24px; background: var(--accent-9); color: #fff; }
        .tp-btn.is-on { background: var(--accent-a4); color: var(--accent-11); }
        .tp-btn:active { background: var(--gray-a4); }
        .tp-play:active { background: var(--accent-10); }
        .tp-btn:focus-visible, .tp-play:focus-visible { outline: 2px solid var(--accent-8); outline-offset: 2px; }
        .tp-clock { font-size: 13px; font-variant-numeric: tabular-nums; color: var(--gray-11); white-space: nowrap; }
        .player-advanced { display: flex; }
        @media (max-width: 767px) { .player-advanced { display: none; } }
      `}</style>
    </div>
  );
}
