import { useEffect, useRef, useState } from 'react';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { scoreXml } from '../utils/transposeXml';
import { leadSheetXml } from '../utils/leadSheet';
import { audioContext, loadFiddle } from '../utils/fiddle';
import { TunePlayer, layOut } from '../utils/tunePlayer';
import { inPulses, joinTunes, pulseOf } from '../utils/setTimeline';
import { MAX_TEMPO, MIN_TEMPO, naturalZoomFor, sourceAt } from './useScore';

/**
 * A set drawn one tune under another, with one player going through them all.
 * `scores` is one score for each tune. Give each a place to be drawn in with
 * `sheetRef(index)`.
 */
export function useSet({ scores, setKey, rounds }) {
  const sheetsRef = useRef([]);
  const drawnRef = useRef([]); // { osmd, tune } for each
  const playerRef = useRef(null);
  const tempoRef = useRef(null);
  const clickRef = useRef(false);
  const [readyKey, setReadyKey] = useState(null);
  const [errors, setErrors] = useState({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [part, setPart] = useState(0);
  const [change, setChange] = useState(null); // which one is being gone over
  const [writtenTempo, setWrittenTempo] = useState(null);
  const [tempo, setTempoState] = useState(null);
  const [hasClick, setHasClick] = useState(() => localStorage.getItem('scoreMetronome') === 'on');
  useEffect(() => { clickRef.current = hasClick; }, [hasClick]);

  // ---- Drawing them ----

  useEffect(() => {
    if (!setKey) return undefined;
    let isStale = false;
    const made = [];
    drawnRef.current = [];

    const draw = async (score, sheet) => {
      sheet.innerHTML = '';
      const osmd = new OpenSheetMusicDisplay(sheet, {
        autoResize: true, backend: 'svg', drawTitle: false, drawComposer: false, drawCredits: false,
        drawingParameters: 'compacttight', followCursor: false, drawPartNames: false, drawPartAbbreviations: false,
        drawMeasureNumbers: false, drawTimeSignatures: true,
        cursorsOptions: [{ type: 1, color: '#e5484d', alpha: 1, follow: false }]
      });
      made.push(osmd);
      const { xml } = leadSheetXml(await scoreXml(score), { isTabShown: false });
      if (isStale) return null;
      const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
      try { await osmd.load(url); } finally { URL.revokeObjectURL(url); }
      if (isStale) return null;
      osmd.EngravingRules.ChordSymbolTextHeight = 2.6;
      osmd.Zoom = naturalZoomFor(window.innerWidth < 768 ? 'phone' : 'desktop');
      osmd.render();
      osmd.EngravingRules.RestoreCursorAfterRerender = true;
      const measures = osmd.Sheet.SourceMeasures;
      const pulse = pulseOf(measures[0].ActiveTimeSignature);
      const bpm = Math.round((osmd.Sheet.HasBPMInfo && osmd.Sheet.DefaultStartTempoInBpm) || 100);
      return { osmd, tune: inPulses(layOut(osmd), pulse), tempo: Math.round(bpm / pulse.pulse) };
    };

    (async () => {
      const drawn = [];
      const failed = {};
      for (let i = 0; i < scores.length; i++) {
        try {
          drawn[i] = await draw(scores[i], sheetsRef.current[i]);
        } catch (cause) {
          console.error('Error loading a tune in the set:', cause);
          failed[i] = true;
        }
        if (isStale) return;
      }
      try {
        await loadFiddle();
      } catch (cause) {
        console.warn('The set is drawn but cannot be played:', cause);
        return;
      }
      if (isStale) return;
      drawnRef.current = drawn;
      setErrors(failed);
      // One speed for all of it: the first tune's
      const first = drawn.find(Boolean)?.tempo ?? null;
      tempoRef.current = first;
      setWrittenTempo(first);
      setTempoState(first);
      setReadyKey(first ? setKey : null);
    })();

    return () => {
      isStale = true;
      made.forEach(osmd => osmd.setOptions({ autoResize: false }));
    };
    // setKey stands for scores, which is a new list every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey]);

  // ---- Playing them as one ----

  const isReady = Boolean(setKey) && readyKey === setKey;

  const pointAt = (step) => {
    const place = playerRef.current?.timeline.steps[step];
    if (!place) return;
    drawnRef.current.forEach((item, index) => { if (item && index !== place.part) item.osmd.cursor?.hide(); });
    const { cursor } = drawnRef.current[place.part].osmd;
    cursor.iterator = place.iterator;
    cursor.show();
    setPart(place.part);
    const element = cursor.cursorElement;
    const box = element?.getBoundingClientRect();
    // Clear of the bar at the top and the player at the bottom
    if (box?.height && (box.top < 72 || box.bottom > window.innerHeight - 150)) {
      window.scrollBy({ top: box.top - 120, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (!isReady) return undefined;
    let player = null;
    let isGone = false;
    // Any that couldn't be opened are passed over
    const kept = drawnRef.current.map((item, index) => ({ item, index })).filter(({ item }) => item);
    const timeline = joinTunes(kept.map(({ item }) => item.tune), rounds);
    [timeline.steps, timeline.bars].forEach(list => list.forEach(entry => { entry.part = kept[entry.part].index; }));
    loadFiddle().then(fiddle => {
      if (isGone) return;
      player = new TunePlayer({
        audio: audioContext(), fiddle, timeline, bpm: tempoRef.current,
        onStep: pointAt,
        onEnd: () => { drawnRef.current.forEach(item => item?.osmd.cursor?.hide()); setIsPlaying(false); setPart(0); }
      });
      player.hasClick = clickRef.current;
      playerRef.current = player;
    });
    return () => {
      isGone = true;
      if (player?.isPlaying) player.pause();
      if (playerRef.current === player) playerRef.current = null;
      setIsPlaying(false);
      setChange(null);
    };
  }, [isReady, setKey, rounds]);

  const play = async () => {
    const player = playerRef.current;
    if (!player) return;
    setIsPlaying(true);
    try {
      await player.play();
    } catch (cause) {
      console.error('Error playing the set:', cause);
      setIsPlaying(false);
    }
  };
  const pause = () => {
    if (playerRef.current?.isPlaying) playerRef.current.pause();
    setIsPlaying(false);
  };
  const goTo = (step) => {
    playerRef.current?.goTo(step);
    pointAt(step);
  };

  /** Round and round the end of one tune and the start of the next, or null to stop */
  const practise = (index) => {
    const player = playerRef.current;
    if (!player) return;
    setChange(index);
    player.loop = index === null ? null : player.timeline.changes[index];
    if (index === null) return;
    goTo(player.firstStep());
    if (!player.isPlaying) play();
  };

  const setTempo = (next) => {
    const bpm = Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(next)));
    tempoRef.current = bpm;
    playerRef.current?.setBpm(bpm);
    setTempoState(bpm);
  };

  const toggleClick = () => {
    localStorage.setItem('scoreMetronome', hasClick ? 'off' : 'on');
    if (playerRef.current) playerRef.current.hasClick = !hasClick;
    setHasClick(!hasClick);
  };

  /** Pressing a note goes to it, the first time that tune comes round */
  const press = (index) => (event) => {
    const player = playerRef.current;
    const osmd = drawnRef.current[index]?.osmd;
    const source = osmd && sourceAt(osmd, sheetsRef.current[index], event);
    if (!player || source === null || source === undefined) return;
    const step = player.timeline.steps.findIndex(item => item.part === index && Math.abs(item.source - source) < 1e-3);
    if (step < 0) return;
    player.loop = null;
    setChange(null);
    goTo(step);
  };

  return {
    sheetRef: (index) => (element) => { sheetsRef.current[index] = element; },
    isReady, errors, isPlaying, part, change, practise, play, pause, press,
    toStart: () => goTo(playerRef.current?.firstStep() ?? 0),
    tempo, writtenTempo, setTempo, hasClick, toggleClick
  };
}
