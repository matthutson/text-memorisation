import { useCallback, useEffect, useRef, useState } from 'react';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { scoreXml, transposeMusicXml } from '../utils/transposeXml';
import { leadSheetXml } from '../utils/leadSheet';
import { audioContext, loadFiddle } from '../utils/fiddle';
import { TunePlayer, layOut } from '../utils/tunePlayer';
import { splitPhrases } from '../utils/lesson';

//
// A MusicXML score on screen as a lead sheet: drawn, zoomed, and played.
//
// Zooming has two halves. While the fingers are down the drawing is only
// stretched, which costs nothing and keeps up with them. When they lift, the
// music is laid out again at its new size, so the bars re-wrap to fill the
// width instead of running off the side, and the page is scrolled so that the
// bar that was under the fingers is still under them.
//

export const MIN_TEMPO = 20;
export const MAX_TEMPO = 240;
export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2;
// Small enough on a phone for two or three bars to a line
const NATURAL_ZOOM = { phone: 0.5, compare: 0.5, desktop: 0.9 };

// The layout is measured in units of ten pixels at a zoom of 1
const UNIT_PX = 10;

/** The size music opens at on this kind of screen: what was last chosen, or what suits it */
export const naturalZoomFor = (screenKind) => clampZoom(Number(localStorage.getItem(`scoreZoom.${screenKind}`)) || NATURAL_ZOOM[screenKind]);

const clampZoom = (zoom) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Every bar as a box, in pixels from the corner of the sheet */
const measureBoxes = (osmd) => {
  const px = UNIT_PX * osmd.Zoom;
  const list = osmd.GraphicSheet?.MeasureList || [];
  const isUpbeat = (staves) => Boolean(staves.find(measure => measure)?.parentSourceMeasure.ImplicitMeasure);
  const hasCounted = !list.every(isUpbeat); // without a time signature none of them is
  return list.flatMap((staves, index) => {
    const drawn = staves.filter(measure => measure?.PositionAndShape);
    if (!drawn.length) return [];
    const first = drawn[0].PositionAndShape;
    const last = drawn[drawn.length - 1].PositionAndShape;
    return [{
      index,
      // As printed on the page. An upbeat isn't counted.
      number: hasCounted && isUpbeat(drawn) ? null : drawn[0].parentSourceMeasure.getPrintedMeasureNumber(),
      staves: drawn,
      left: first.AbsolutePosition.x * px,
      right: (first.AbsolutePosition.x + first.Size.width) * px,
      top: first.AbsolutePosition.y * px,
      bottom: (last.AbsolutePosition.y + 4) * px // a staff is four spaces tall
    }];
  });
};

const nearestMeasure = (osmd, x, y) => {
  const away = (value, from, to) => Math.max(from - value, 0, value - to);
  let best = null;
  for (const box of measureBoxes(osmd)) {
    // Which line of music comes before which bar of it
    const distance = away(y, box.top, box.bottom) * 1000 + away(x, box.left, box.right);
    if (!best || distance < best.distance) best = { ...box, distance };
  }
  return best;
};

/** Where in the music a press on the page landed, in quarter notes from its start */
export const sourceAt = (osmd, sheet, event) => {
  const box = sheet.getBoundingClientRect();
  const x = event.clientX - box.left;
  const measure = nearestMeasure(osmd, x, event.clientY - box.top);
  if (!measure) return null;
  const px = UNIT_PX * osmd.Zoom;
  let nearest = null;
  measure.staves.forEach(staff => (staff.staffEntries || []).forEach(entry => {
    const distance = Math.abs(entry.PositionAndShape.AbsolutePosition.x * px - x);
    if (!nearest || distance < nearest.distance) {
      nearest = { distance, time: staff.parentSourceMeasure.AbsoluteTimestamp.RealValue + entry.relInMeasureTimestamp.RealValue };
    }
  }));
  return nearest && nearest.time * 4;
};

export function useScore({ score, scoreKey, isShown, transpose, screenKind, onPlay, onEnd, rounds = 1 }) {
  const scrollerRef = useRef(null);
  const sheetRef = useRef(null);
  const osmdRef = useRef(null);
  const playerRef = useRef(null);
  const pinchRef = useRef(null);
  const barWatchersRef = useRef(new Set());
  // Which bar was being looked at, so a redraw in another key or without the
  // tab comes back to it
  const placeRef = useRef(null);
  const onPlayRef = useRef(onPlay);
  onPlayRef.current = onPlay;
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  // How many times through before it's over, and how many have been
  const roundsRef = useRef(rounds);
  roundsRef.current = rounds;
  const roundRef = useRef(1);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState('');
  // Speeds are in beats a minute, a beat being what the metronome clicks: two
  // to a bar of a jig or of cut time, however the score counts it
  const [tempo, setTempoState] = useState(null);
  const [writtenTempo, setWrittenTempo] = useState(null);
  const beatRef = useRef(1); // in quarter notes, which the player counts in
  const [hasClick, setHasClick] = useState(() => localStorage.getItem('scoreMetronome') === 'on');
  // Repeating goes round the bars between two handles, which start out at
  // either end of the tune. No range is the whole of it.
  const [isRepeatOn, setIsRepeatOn] = useState(false);
  const [chosen, setChosen] = useState(null); // { scoreKey, from, to }
  const [bars, setBars] = useState([]);
  const [phrases, setPhrases] = useState([]); // the tune cut into bits short enough to learn
  const [isStretching, setIsStretching] = useState(false);
  // Leaving a gap after each time round, as long as what was played, to play it back in
  const [hasGap, setHasGapState] = useState(false);
  const hasGapRef = useRef(false);
  const [isYourTurn, setIsYourTurn] = useState(false);
  const lastBar = bars.length ? bars[bars.length - 1].index : 0;
  const range = chosen?.scoreKey === scoreKey && chosen.to <= lastBar ? chosen : null;
  const loop = isRepeatOn && bars.length ? { from: range?.from ?? 0, to: range?.to ?? lastBar } : null;
  const loopRef = useRef(null);
  loopRef.current = loop;
  const hasClickRef = useRef(false);
  hasClickRef.current = hasClick;
  // A lead sheet is the tune and its chords, so tab waits to be asked for
  const [hasTab, setHasTab] = useState(false);
  const [isTabShown, setIsTabShown] = useState(() => localStorage.getItem('scoreTab') === 'shown');

  // How big the music reads best depends on the screen and the eyes, not on
  // the song, so one size is kept for each kind of screen
  const naturalZoom = NATURAL_ZOOM[screenKind] || NATURAL_ZOOM.desktop;
  const zoomKey = `scoreZoom.${screenKind}`;
  const [zoom, setZoom] = useState(() => clampZoom(Number(localStorage.getItem(zoomKey)) || naturalZoom));
  const zoomRef = useRef(zoom);

  // ---- Drawing and loading ------------------------------------------------

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!isShown || !score || !sheet) return undefined;

    let isStale = false;
    let objectUrl = null;
    let player = null;
    sheet.innerHTML = '';
    setError('');
    setIsReady(false);
    setIsPlaying(false);
    setBars([]);
    setPhrases([]);

    const osmd = new OpenSheetMusicDisplay(sheet, {
      autoResize: true,
      backend: 'svg',
      drawTitle: false,
      drawComposer: false,
      drawCredits: false,
      drawingParameters: 'compacttight',
      followCursor: false, // it is followed below, a line at a time
      drawPartNames: false,
      drawPartAbbreviations: false,
      drawMeasureNumbers: true,
      drawTimeSignatures: true,
      cursorsOptions: [{ type: 1, color: '#e5484d', alpha: 1, follow: false }]
    });

    // Wherever a redraw comes from, the handles have to follow the bars
    const draw = osmd.render.bind(osmd);
    osmd.render = () => { draw(); if (!isStale) setBars(measureBoxes(osmd)); };

    const load = async () => {
      try {
        const sheetXml = leadSheetXml(transposeMusicXml(await scoreXml(score), transpose), { isTabShown });
        if (isStale) return;
        setHasTab(sheetXml.hasTab);
        // A Blob is OSMD's most robust path
        objectUrl = URL.createObjectURL(new Blob([sheetXml.xml], { type: 'application/xml' }));
        await osmd.load(objectUrl);
        if (isStale) return;
        // The chords are half of a lead sheet, and are read from further off
        osmd.EngravingRules.ChordSymbolTextHeight = 2.6;
        // Loading puts the zoom back to 1, so it is set afterwards
        osmd.Zoom = zoomRef.current;
        osmd.render();
        osmdRef.current = osmd;
        const place = placeRef.current;
        const seen = place?.scoreKey === scoreKey && measureBoxes(osmd).find(box => box.index === place.index);
        if (seen && scrollerRef.current) {
          scrollerRef.current.scrollTop += sheet.getBoundingClientRect().top + seen.top - place.y;
        }
      } catch (cause) {
        console.error('Error loading music notation:', cause);
        if (!isStale) setError(`This sheet music couldn’t be opened. The file may be damaged. (${cause.message})`);
        return;
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }

      // The sound comes after, and without it the music can still be read
      try {
        const fiddle = await loadFiddle();
        if (isStale) return;
        // Every redraw makes a new cursor in the old one's place, so it is
        // looked up each time rather than kept
        osmd.EngravingRules.RestoreCursorAfterRerender = true;
        const bpm = Math.round((osmd.Sheet.HasBPMInfo && osmd.Sheet.DefaultStartTempoInBpm) || 100);
        player = new TunePlayer({
          audio: audioContext(),
          fiddle,
          timeline: layOut(osmd),
          bpm,
          onTurn: (isTheirs) => { if (!isStale) setIsYourTurn(isTheirs); },
          onBar: (bar) => { if (!isStale) barWatchersRef.current.forEach(tell => tell(bar)); },
          onStep: (step) => { if (!isStale) { pointAt(player, step); keepCursorInView(); } },
          goesAgain: () => (roundRef.current < roundsRef.current ? Boolean(++roundRef.current) : false),
          onEnd: () => {
            if (isStale) return;
            osmd.cursor.hide();
            setIsPlaying(false);
            roundRef.current = 1;
            onEndRef.current?.();
          }
        });
        player.hasClick = hasClickRef.current;
        player.hasGap = hasGapRef.current;
        player.setLoop(loopRef.current);
        beatRef.current = player.timeline.beats[0]?.length || 1;
        setWrittenTempo(Math.round(bpm / beatRef.current));
        setTempoState(Math.round(bpm / beatRef.current));
        playerRef.current = player;
        setPhrases(splitPhrases(player.timeline, osmd.Sheet.SourceMeasures));
        setIsReady(true);
      } catch (cause) {
        console.warn('The score is drawn but cannot be played:', cause);
      }
    };
    load();

    return () => {
      isStale = true;
      osmd.setOptions({ autoResize: false });
      if (player?.isPlaying) player.pause();
      const view = scrollerRef.current?.getBoundingClientRect();
      if (view && osmdRef.current === osmd) {
        const top = sheet.getBoundingClientRect().top;
        const held = nearestMeasure(osmd, 0, view.top + view.height / 3 - top);
        placeRef.current = held && scrollerRef.current.scrollTop > 0 ? { scoreKey, index: held.index, y: top + held.top } : null;
      }
      playerRef.current = null;
      osmdRef.current = null;
    };
    // scoreKey stands for score, which is a new object every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isShown, scoreKey, transpose, isTabShown]);

  /** Stand the playhead on a step of the tune */
  const pointAt = (player, step) => {
    const cursor = osmdRef.current?.cursor;
    const place = player.timeline.steps[step];
    if (!cursor || !place) return;
    cursor.iterator = place.iterator;
    cursor.show();
  };

  const loopFrom = loop?.from;
  const loopTo = loop?.to;
  useEffect(() => {
    playerRef.current?.setLoop(loopFrom === undefined ? null : { from: loopFrom, to: loopTo });
  }, [loopFrom, loopTo, isReady]);

  /** Scroll on when the playhead reaches a line that is not comfortably in view */
  const keepCursorInView = () => {
    const scroller = scrollerRef.current;
    const element = osmdRef.current?.cursor?.cursorElement;
    if (!scroller || !element || pinchRef.current) return;
    if (getComputedStyle(element).visibility === 'hidden') return; // covered up, so there is nothing to follow
    const view = scroller.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    if (!box.height || (box.top >= view.top + 8 && box.bottom <= view.bottom - view.height * 0.15)) return;
    scroller.scrollTo({ top: scroller.scrollTop + box.top - view.top - 32, behavior: 'smooth' });
  };

  // ---- Zooming --------------------------------------------------------------

  /** Take hold of the page at a point on the screen */
  const holdAt = useCallback((clientX, clientY) => {
    const sheet = sheetRef.current;
    const osmd = osmdRef.current;
    if (!sheet || !osmd) return false;
    const box = sheet.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    const measure = nearestMeasure(osmd, x, y);
    pinchRef.current = {
      startX: clientX, startY: clientY, clientX, clientY,
      index: measure?.index,
      offset: measure ? y - measure.top : 0,
      fromZoom: zoomRef.current,
      zoom: zoomRef.current
    };
    sheet.style.transformOrigin = `${x}px ${y}px`;
    sheet.style.willChange = 'transform';
    setIsStretching(true);
    return true;
  }, []);

  const stretchTo = useCallback((nextZoom, clientX, clientY) => {
    const pinch = pinchRef.current;
    if (!pinch) return;
    pinch.zoom = clampZoom(nextZoom);
    pinch.clientX = clientX ?? pinch.clientX;
    pinch.clientY = clientY ?? pinch.clientY;
    sheetRef.current.style.transform =
      `translate(${pinch.clientX - pinch.startX}px, ${pinch.clientY - pinch.startY}px) scale(${pinch.zoom / pinch.fromZoom})`;
    setZoom(pinch.zoom);
  }, []);

  const letGo = useCallback(() => {
    const pinch = pinchRef.current;
    const sheet = sheetRef.current;
    const osmd = osmdRef.current;
    pinchRef.current = null;
    setIsStretching(false);
    if (!pinch || !sheet) return;
    sheet.style.transform = '';
    sheet.style.willChange = '';
    if (!osmd) return;
    const next = Math.round(pinch.zoom * 100) / 100;
    zoomRef.current = next;
    setZoom(next);
    localStorage.setItem(zoomKey, String(next));
    if (next !== osmd.Zoom) {
      osmd.Zoom = next;
      osmd.render();
    }
    // Put the bar that was held back under the fingers
    const box = measureBoxes(osmd).find(item => item.index === pinch.index);
    const scroller = scrollerRef.current;
    if (box && scroller) {
      const now = sheet.getBoundingClientRect().top + box.top + pinch.offset * (next / pinch.fromZoom);
      scroller.scrollTop += now - pinch.clientY;
    }
  }, [zoomKey]);

  /** Zoom from a control rather than the fingers: about the middle of the page */
  const slideZoom = (next) => {
    if (!pinchRef.current) {
      const view = scrollerRef.current?.getBoundingClientRect();
      if (!view || !holdAt(view.left + view.width / 2, view.top + view.height / 3)) return;
    }
    stretchTo(next);
  };
  const zoomTo = (next) => { slideZoom(next); letGo(); };

  // Two fingers on glass, or a pinch on a trackpad, which the browser reports
  // as a wheel with ctrl held. The listeners are our own because React's
  // cannot stop the browser zooming the whole page instead.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!isShown || !score || !scroller) return undefined;

    let spread = 0;
    let wheelTimer = 0;
    const between = (touches) => ({
      x: (touches[0].clientX + touches[1].clientX) / 2,
      y: (touches[0].clientY + touches[1].clientY) / 2,
      distance: Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)
    });
    const onStart = (event) => {
      if (event.touches.length !== 2) return;
      event.preventDefault();
      const fingers = between(event.touches);
      spread = holdAt(fingers.x, fingers.y) ? fingers.distance : 0;
    };
    const onMove = (event) => {
      if (event.touches.length !== 2 || !spread || !pinchRef.current) return;
      if (event.cancelable) event.preventDefault();
      const fingers = between(event.touches);
      stretchTo(pinchRef.current.fromZoom * (fingers.distance / spread), fingers.x, fingers.y);
    };
    const onEnd = (event) => {
      if (!spread || event.touches.length > 1) return;
      spread = 0;
      letGo();
    };
    const onWheel = (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (!pinchRef.current && !holdAt(event.clientX, event.clientY)) return;
      stretchTo(pinchRef.current.zoom * Math.exp(-event.deltaY * 0.01));
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(letGo, 180);
    };

    scroller.addEventListener('touchstart', onStart, { passive: false });
    scroller.addEventListener('touchmove', onMove, { passive: false });
    scroller.addEventListener('touchend', onEnd);
    scroller.addEventListener('touchcancel', onEnd);
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      clearTimeout(wheelTimer);
      scroller.removeEventListener('touchstart', onStart);
      scroller.removeEventListener('touchmove', onMove);
      scroller.removeEventListener('touchend', onEnd);
      scroller.removeEventListener('touchcancel', onEnd);
      scroller.removeEventListener('wheel', onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isShown, scoreKey, holdAt, stretchTo, letGo]);

  // ---- Playing ----------------------------------------------------------------

  const play = async () => {
    const player = playerRef.current;
    if (!player) return;
    onPlayRef.current?.();
    setIsPlaying(true);
    try {
      await player.play();
    } catch (cause) {
      console.error('Error playing music:', cause);
      setIsPlaying(false);
    }
  };

  const pause = useCallback(() => {
    if (playerRef.current?.isPlaying) playerRef.current.pause();
    setIsPlaying(false);
  }, []);

  /** Back to the first note, or the first of the loop, and on playing if it was */
  const toStart = () => {
    const player = playerRef.current;
    if (!player) return;
    const step = player.firstStep();
    roundRef.current = 1;
    player.goTo(step);
    pointAt(player, step);
    if (step === 0) scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    else keepCursorInView();
  };

  const toggleClick = () => {
    const next = !hasClick;
    localStorage.setItem('scoreMetronome', next ? 'on' : 'off');
    setHasClick(next);
    if (playerRef.current) playerRef.current.hasClick = next;
  };

  const setHasGap = (next) => {
    hasGapRef.current = next;
    setHasGapState(next);
    if (playerRef.current) playerRef.current.hasGap = next;
  };

  /** Be told each time another bar is reached, without the whole page being drawn again for it */
  const watchBar = useCallback((tell) => {
    const watchers = barWatchersRef.current;
    watchers.add(tell);
    return () => watchers.delete(tell);
  }, []);

  /** The bar under a point on the screen, for a handle being dragged */
  const barAt = (clientX, clientY) => {
    const sheet = sheetRef.current;
    if (!sheet || !osmdRef.current) return null;
    const box = sheet.getBoundingClientRect();
    return nearestMeasure(osmdRef.current, clientX - box.left, clientY - box.top)?.index ?? null;
  };
  const setLoopRange = (next) => {
    const isWhole = !next || (next.from <= 0 && next.to >= lastBar);
    setChosen(isWhole ? null : { scoreKey, from: next.from, to: next.to });
  };

  const toggleTab = () => {
    localStorage.setItem('scoreTab', isTabShown ? 'hidden' : 'shown');
    setIsTabShown(!isTabShown);
  };

  const setTempo = (bpm) => {
    const next = Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(bpm)));
    playerRef.current?.setBpm(next * beatRef.current);
    setTempoState(next);
  };

  /** Pressing a note takes the playhead to it */
  const goToPoint = (event) => {
    const player = playerRef.current;
    const osmd = osmdRef.current;
    if (!player || !osmd) return;
    const source = sourceAt(osmd, sheetRef.current, event);
    if (source === null) return;
    const step = player.stepAt(source);
    if (step < 0) return;
    player.goTo(step);
    pointAt(player, step);
  };

  return {
    scrollerRef, sheetRef, error, isReady, isPlaying,
    play, pause, toStart, goToPoint,
    tempo, writtenTempo, setTempo, hasGap, setHasGap, isYourTurn,
    isRepeatOn, setIsRepeatOn, hasClick, toggleClick,
    bars, phrases, watchBar, isStretching, loop, isLoopNarrowed: Boolean(loop && range), setLoopRange, barAt, hasTab, isTabShown, toggleTab,
    zoom, naturalZoom, slideZoom, commitZoom: letGo, zoomTo
  };
}
