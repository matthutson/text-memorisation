import { useCallback, useEffect, useRef, useState } from 'react';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import AudioPlayer from 'osmd-audio-player';
import { scoreXml, transposeMusicXml } from '../utils/transposeXml';
import { leadSheetXml } from '../utils/leadSheet';
import { FiddlePlayer, fiddleContext } from '../utils/fiddle';

//
// A MusicXML score on screen as a lead sheet: drawn, zoomed, and played.
//
// Zooming has two halves. While the fingers are down the drawing is only
// stretched, which costs nothing and keeps up with them. When they lift, the
// music is laid out again at its new size, so the bars re-wrap to fill the
// width instead of running off the side, and the page is scrolled so that the
// bar that was under the fingers is still under them.
//

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2;
// Small enough on a phone for two or three bars to a line
const NATURAL_ZOOM = { phone: 0.5, desktop: 0.9 };

// The layout is measured in units of ten pixels at a zoom of 1
const UNIT_PX = 10;

const clampZoom = (zoom) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Every bar as a box, in pixels from the corner of the sheet */
const measureBoxes = (osmd) => {
  const px = UNIT_PX * osmd.Zoom;
  return (osmd.GraphicSheet?.MeasureList || []).flatMap((staves, index) => {
    const drawn = staves.filter(measure => measure?.PositionAndShape);
    if (!drawn.length) return [];
    const first = drawn[0].PositionAndShape;
    const last = drawn[drawn.length - 1].PositionAndShape;
    return [{
      index,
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

/** Stop and stand before the first note, ready to sound it without a pause */
const rewind = (player) => {
  // The player loses track of its own timer when it stops
  clearInterval(player.scheduler.schedulerIntervalHandle);
  player.stop();
  player.scheduler.setIterationStep(0);
};

/**
 * Play from where the player stands. Left to its own timer it looks for the
 * first note up to a fifth of a second late, which puts that note out of time.
 */
const start = async (player) => {
  await player.play();
  if (player.state === 'PLAYING') player.scheduler.scheduleIterationStep();
};

export function useScore({ score, scoreKey, isShown, transpose, screenKind, onPlay }) {
  const scrollerRef = useRef(null);
  const sheetRef = useRef(null);
  const osmdRef = useRef(null);
  const playerRef = useRef(null);
  const pinchRef = useRef(null);
  // The moment in the music each step of the player falls on
  const stepTimesRef = useRef([]);
  // The playhead already stands on the next note to be played, so the
  // player's first move on from it has to be let go by
  const isCursorAheadRef = useRef(false);
  const endTimerRef = useRef(0);
  // Which bar was being looked at, so a redraw in another key or without the
  // tab comes back to it
  const placeRef = useRef(null);
  const onPlayRef = useRef(onPlay);
  onPlayRef.current = onPlay;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState('');
  const [tempo, setTempoState] = useState(null);
  const [writtenTempo, setWrittenTempo] = useState(null);
  const [isRepeatOn, setIsRepeatOn] = useState(false);
  const isRepeatOnRef = useRef(false);
  isRepeatOnRef.current = isRepeatOn;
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
        if (!isStale) setError(`Could not open this score: ${cause.message}`);
        return;
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }

      // The sound comes after, and without it the music can still be read
      try {
        const fiddle = new FiddlePlayer();
        player = new AudioPlayer(fiddleContext(), fiddle);
        // Every part is the fiddle's, whatever the file asks for
        osmd.Sheet.Instruments.forEach(part => { part.MidiInstrumentId = fiddle.instruments[0].midiId; });
        await player.loadScore(osmd);
        if (isStale) return;
        player.scheduler.stepQueue.sort();
        fiddle.prepare(player.scheduler.stepQueue.steps);

        // Every redraw makes a new cursor in the old one's place, so it is
        // looked up each time rather than kept
        osmd.EngravingRules.RestoreCursorAfterRerender = true;
        player.cursor = {
          show: () => osmd.cursor.show(),
          hide: () => osmd.cursor.hide(),
          reset: () => { isCursorAheadRef.current = false; osmd.cursor.reset(); },
          next: () => {
            if (isCursorAheadRef.current) { isCursorAheadRef.current = false; return; }
            osmd.cursor.next();
          },
          get Iterator() { return osmd.cursor.Iterator; }
        };

        const times = [];
        const walker = osmd.cursor.Iterator.clone();
        while (!walker.EndReached) {
          times.push(walker.CurrentSourceTimestamp.RealValue);
          walker.moveToNextVisibleVoiceEntry(false);
        }
        stepTimesRef.current = times;
        const lastMeasure = osmd.Sheet.SourceMeasures[osmd.Sheet.SourceMeasures.length - 1];
        const lastLength = Math.max(0, lastMeasure.AbsoluteTimestamp.RealValue + lastMeasure.Duration.RealValue - times[times.length - 1]);

        const finish = () => {
          clearTimeout(endTimerRef.current);
          if (isStale || player.state !== 'PLAYING') return;
          rewind(player);
          if (isRepeatOnRef.current) {
            scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            start(player);
          } else {
            setIsPlaying(false);
          }
        };

        player.on('iteration', () => {
          if (isStale || player.state !== 'PLAYING') return;
          keepCursorInView();
          // The player never says when it has finished. Its last step is the
          // end of the last note; the timer is there in case that is missed.
          clearTimeout(endTimerRef.current);
          const count = player.scheduler.stepQueue.steps.length;
          if (player.currentIterationStep >= count) finish();
          else if (player.scheduler.stepQueueIndex >= count) {
            endTimerRef.current = setTimeout(finish, lastLength * player.wholeNoteLength + 500);
          }
        });

        const bpm = Math.round(player.playbackSettings.bpm);
        setWrittenTempo(bpm);
        setTempoState(bpm);
        player.scheduler.setIterationStep(0);
        playerRef.current = player;
        setIsReady(true);
      } catch (cause) {
        console.warn('The score is drawn but cannot be played:', cause);
      }
    };
    load();

    return () => {
      isStale = true;
      clearTimeout(endTimerRef.current);
      osmd.setOptions({ autoResize: false });
      if (player) {
        clearInterval(player.scheduler?.schedulerIntervalHandle);
        if (player.state === 'PLAYING') player.pause();
      }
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

  /** Scroll on when the playhead reaches a line that is not comfortably in view */
  const keepCursorInView = () => {
    const scroller = scrollerRef.current;
    const element = osmdRef.current?.cursor?.cursorElement;
    if (!scroller || !element || pinchRef.current) return;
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
      await start(player);
      keepCursorInView();
    } catch (cause) {
      console.error('Error playing music:', cause);
      setIsPlaying(false);
    }
  };

  const pause = useCallback(() => {
    clearTimeout(endTimerRef.current);
    if (playerRef.current?.state === 'PLAYING') playerRef.current.pause();
    setIsPlaying(false);
  }, []);

  /** Back to the first note, and on playing from there if it was playing */
  const toStart = () => {
    const player = playerRef.current;
    if (!player) return;
    const wasPlaying = player.state === 'PLAYING';
    clearTimeout(endTimerRef.current);
    rewind(player);
    scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (wasPlaying) play();
  };

  const toggleTab = () => {
    localStorage.setItem('scoreTab', isTabShown ? 'hidden' : 'shown');
    setIsTabShown(!isTabShown);
  };

  const setTempo = (bpm) => {
    const next = Math.min(300, Math.max(20, bpm));
    playerRef.current?.setBpm(next);
    setTempoState(next);
  };

  /** Pressing a note takes the playhead to it */
  const goToPoint = (event) => {
    const player = playerRef.current;
    const osmd = osmdRef.current;
    if (!player || !osmd) return;
    const box = sheetRef.current.getBoundingClientRect();
    const x = event.clientX - box.left;
    const measure = nearestMeasure(osmd, x, event.clientY - box.top);
    if (!measure) return;

    const px = UNIT_PX * osmd.Zoom;
    let nearest = null;
    measure.staves.forEach(staff => (staff.staffEntries || []).forEach(entry => {
      const distance = Math.abs(entry.PositionAndShape.AbsolutePosition.x * px - x);
      if (!nearest || distance < nearest.distance) {
        nearest = { distance, time: staff.parentSourceMeasure.AbsoluteTimestamp.RealValue + entry.relInMeasureTimestamp.RealValue };
      }
    }));
    if (!nearest) return;
    const step = stepTimesRef.current.findIndex(time => Math.abs(time - nearest.time) < 1e-4);
    if (step < 0) return;

    const wasPlaying = player.state === 'PLAYING';
    clearTimeout(endTimerRef.current);
    isCursorAheadRef.current = false;
    player.jumpToStep(step);
    // Left to itself the player goes on from the note after
    player.scheduler.setIterationStep(step);
    isCursorAheadRef.current = step > 0;
    osmd.cursor.show();
    if (wasPlaying) play();
  };

  return {
    scrollerRef, sheetRef, error, isReady, isPlaying,
    play, pause, toStart, goToPoint,
    tempo, writtenTempo, setTempo,
    isRepeatOn, setIsRepeatOn, hasTab, isTabShown, toggleTab,
    zoom, naturalZoom, slideZoom, commitZoom: letGo, zoomTo
  };
}
