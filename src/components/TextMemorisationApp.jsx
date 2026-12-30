import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Flex, Button, IconButton, Slider as RadixSlider, Text, Tooltip } from '@radix-ui/themes';
import { addScore, getCachedTags, isMissingColumn, removeScore, updateText, saveSongFacts } from '../utils/storage';
import StemPlayerWrapper from './StemPlayerWrapper';
import SongPlayer from './SongPlayer';
import { ControlButton, ControlRow, Field, Segments, SettingsPanel, Stepper } from './Controls';
import { boolOr, loadSettings, numberOr, saveSettings } from '../utils/practiceSettings';
import { hasTiming, positionAt, timeAt, toAnchors, withAnchors } from '../utils/scrollTiming';
import { vocalAnchors } from '../utils/vocalTiming';
import { isChord, transposeChordText, prefersFlats, formatSteps } from '../utils/chords';
import { track } from '../utils/usage';
import { versionsOf, versionToOpen, withVote } from '../utils/tuneVersions';
import OriginsDialog from './OriginsDialog';
import usePracticeSession from '../hooks/usePracticeSession';
import { exportCard } from '../utils/printCard';
import { downloadScore } from '../utils/transposeXml';
import { useScore } from '../hooks/useScore';
import { useLesson } from '../hooks/useLesson';
import AppearanceField from './AppearanceField';
import PlaylistBar from './PlaylistBar';
import { playsBy } from '../utils/playlist';
import LessonBar from './LessonBar';
import CompareSheet from './CompareSheet';
import { versionsToCompare } from '../utils/compareVersions';
import { markStatus } from '../utils/myTunes';
import { useTuneNotes } from '../hooks/useTuneNotes';
import { aboutTune } from '../data/facets';
import { ScorePage, ScoreSettings, ScoreTransport } from './ScoreView';

/** 74.3 seconds as 1:14 */
const formatClock = (seconds) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export default function TextMemorisationApp({ initialText = '', isGuest = false, openVersionId = null, textData, onExit, onTextDataUpdate, isDarkMode, onToggleDarkMode, playlist = null }) {
  // How this song was left last time it was practised
  const songId = textData?.id;
  const stored = useMemo(() => loadSettings(songId), [songId]);
  // A size chosen by hand on a laptop means nothing on a phone, so sizes only
  // come back on the kind of screen they were set on
  const screenKind = window.innerWidth < 768 ? 'phone' : 'desktop';
  const saved = stored.screenKind && stored.screenKind !== screenKind
    ? { ...stored, fontSize: undefined, columnWidth: undefined, autoFit: undefined }
    : stored;

  // Five minutes with this song on the screen earns it a mark on the home page
  usePracticeSession(isGuest ? null : songId);
  // Guests never have the words, and some tunes never had any. Either way the
  // page is the tune and nothing else.
  const hasTuneOnly = isGuest || (!textData?.content?.trim() && !textData?.stems?.length);

  const [text] = useState(initialText);
  const [stems, setStems] = useState(isGuest ? [] : textData?.stems || []);

  // Sync stems from textData when it changes (e.g., after database update)
  useEffect(() => {
    console.log('[TextMemorisationApp] textData changed:', textData);
    console.log('[TextMemorisationApp] textData.stems:', textData?.stems);
    if (!isGuest && textData?.stems && textData.stems.length > 0) {
      console.log('[TextMemorisationApp] Loading stems from textData:', textData.stems);
      setStems(textData.stems);
    } else {
      console.log('[TextMemorisationApp] No stems found in textData');
    }
  }, [textData?.id, textData?.stems]); // Re-run when textData or stems change
  const [isStemPlayerVisible, setIsStemPlayerVisible] = useState(false);
  const [isControlsExpanded, setIsControlsExpanded] = useState(false);
  const [visibility, setVisibility] = useState(() => numberOr(saved.visibility, 100, { min: 0, max: 100 }));
  const [fontSize, setFontSize] = useState(() => numberOr(saved.fontSize, window.innerWidth < 768 ? 10 : 12, { min: 8, max: 40 }));
  // Words kept visible at the start of every line
  const [anchorWords, setAnchorWords] = useState(() => numberOr(saved.anchorWords, 2, { min: 0, max: 5 }));
  // Semitones the chord lines are shifted by
  const [transpose, setTranspose] = useState(() => numberOr(saved.transpose, 0, { min: -11, max: 11 }));
  // Semitones the notation is shifted by, apart from the words: a score is
  // often in another key than the chords written over the words
  const [scoreTranspose, setScoreTranspose] = useState(() => numberOr(saved.scoreTranspose, 0, { min: -11, max: 11 }));
  const [engine, setEngine] = useState(null); // the audio engine, owned by the transport bar
  // The transport bar owns playback; the mixer needs the same engine
  const handleEngineReady = useCallback((instance) => setEngine(instance), []);
  // null means "not decided for this song", which reads as on once a track is
  // loaded: with a recording there is a right answer, so it need not be asked for
  const [autoScrollChoice, setAutoScrollChoice] = useState(
    () => (typeof saved.autoScroll === 'boolean' ? saved.autoScroll : null)
  );
  // A loaded track paces the scroll
  const isTrackTimed = !!engine?.duration;
  const isAutoAdvancing = autoScrollChoice === null ? !!engine?.duration : autoScrollChoice;
  // A song that already fits the window has nothing to scroll, and saying so
  // is better than a button that looks broken
  const [hasOverflow, setHasOverflow] = useState(false);
  // The scroll as taught: where the page should be at particular moments
  // The song's own timing where the database can hold it, and this browser's
  // copy where it cannot: the column is a migration away and a phone is a poor
  // place to run one.
  const [scrollMap, setScrollMap] = useState(() => (
    (textData?.scrollMap?.length ? textData.scrollMap : stored.scrollMap) || []
  ));
  const [timingIsLocal, setTimingIsLocal] = useState(false);
  const [isTeaching, setIsTeaching] = useState(false);
  // A map taught before anchors existed is a list of holds, and turning those
  // into anchors needs to know how long the song is
  const taughtAnchors = useMemo(() => toAnchors(scrollMap, engine?.duration || 0), [scrollMap, engine?.duration]);
  // Untaught, the page is timed by the singing: it waits through the intro and
  // the instrumental breaks, read from the song's lead vocal when it has one
  const [vocalTiming, setVocalTiming] = useState(null);
  useEffect(() => {
    setVocalTiming(null);
    if (!engine?.duration) return undefined;
    // Reading a whole track takes a moment, so not in the way of the first frame
    const timer = setTimeout(() => {
      try {
        setVocalTiming(vocalAnchors(engine));
      } catch (error) {
        console.warn('[TextMemorisationApp] Could not read the vocal timing:', error?.message || error);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [engine]);
  // Without a vocal track, one tap says when the words begin, and the page
  // waits until then
  const [wordsStart, setWordsStart] = useState(() => numberOr(saved.wordsStart, null, { min: 0 }));
  const automaticAnchors = useMemo(() => {
    if (vocalTiming) return vocalTiming;
    const duration = engine?.duration || 0;
    if (wordsStart !== null && duration && wordsStart < duration) return [{ time: wordsStart, at: 0 }];
    return [];
  }, [vocalTiming, wordsStart, engine?.duration]);
  // What the page is paced by: a hand's teaching first, then the singing
  const anchors = hasTiming(taughtAnchors) ? taughtAnchors : automaticAnchors;
  const pacedBy = hasTiming(taughtAnchors) ? 'taught'
    : vocalTiming ? 'singing'
      : hasTiming(automaticAnchors) ? 'start' : 'track';
  // Whether the song is playing, for the prompt to mark where the words begin
  const [isSongPlaying, setIsSongPlaying] = useState(false);
  useEffect(() => {
    setIsSongPlaying(!!engine?.isPlaying);
    if (!engine) return undefined;
    const offPlay = engine.on('play', () => setIsSongPlaying(true));
    const offPause = engine.on('pause', () => setIsSongPlaying(false));
    return () => { offPlay(); offPause(); };
  }, [engine]);

  const teachRef = useRef(null); // the finger's hold on the page, while teaching
  // A hand scrolling the words: { down, moved, lastScroll }, or null when the
  // song has them
  const handRef = useRef(null);
  const measuredRef = useRef({ at: 0, furthest: 0 }); // how far the page can scroll
  const [columnWidth, setColumnWidth] = useState(() => numberOr(saved.columnWidth, window.innerWidth < 768 ? 100 : 160, { min: 60, max: 2000 }));
  // Size the text to fill the window. A song sized by hand keeps that size.
  const [autoFit, setAutoFit] = useState(() => boolOr(saved.autoFit, true));
  const [autoScrollSpeed, setAutoScrollSpeed] = useState(() => numberOr(saved.autoScrollSpeed, 5, { min: 1, max: 10 })); // Speed from 1-10
  // The progress bar is written to directly. Putting it in state re-rendered
  // the whole practice view, and a view this size takes long enough to build
  // that a tap landing in the middle of one is simply lost.
  const progressBarRef = useRef(null);
  const showProgress = (percent) => {
    const bar = progressBarRef.current;
    if (bar) bar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  };
  const [scrollPosition, setScrollPosition] = useState(0);
  const [isMetronomeActive, setIsMetronomeActive] = useState(false);
  const [metronomeBPM, setMetronomeBPM] = useState(() => numberOr(saved.metronomeBPM, 120, { min: 30, max: 300 }));
  const [metronomeMeter, setMetronomeMeter] = useState(() => numberOr(saved.metronomeMeter, 4, { min: 1, max: 12 }));
  // 'text' or 'music'. A guest has the tune but not the words, and a version a
  // session picked is a tune, so both start there.
  const [currentTab, setCurrentTab] = useState(hasTuneOnly || openVersionId || (playlist?.isOn && playsBy(textData) === 'score') ? 'music' : 'text');
  const [isOriginsOpen, setIsOriginsOpen] = useState(false);
  // The song's MusicXML scores, and the one on show in the Tune tab
  const [scores, setScores] = useState(() => textData?.scores || []);
  const [activeScoreId, setActiveScoreId] = useState(null);
  const [isSavingScore, setIsSavingScore] = useState(false);
  useEffect(() => { setScores(textData?.scores || []); }, [textData]);
  // Notes and votes on each version, and the version that opens because of them
  const [versionNotes, setVersionNotes] = useState(() => textData?.tuneVersions || {});
  useEffect(() => { setVersionNotes(textData?.tuneVersions || {}); }, [textData]);
  const voter = isGuest ? 'guest' : 'admin';
  const versions = useMemo(() => versionsOf(scores, versionNotes, voter), [scores, versionNotes, voter]);
  const activeScore = versionToOpen(versions, activeScoreId || openVersionId);
  const tuneNotes = useTuneNotes();
  const about = useMemo(() => (textData ? aboutTune({ ...textData, tuneVersions: versionNotes }, activeScore, getCachedTags() || [], tuneNotes) : []), [textData, versionNotes, activeScore, tuneNotes]);
  const activeScoreKey = activeScore ? `${activeScore.id}:${activeScore.url || activeScore.xml?.length}` : '';
  const scrollContainerRef = useRef(null);
  const headerRef = useRef(null);
  const measureRef = useRef(null);
  const columnHostRef = useRef(null);
  const textHostRef = useRef(null);
  const fitDataRef = useRef({ lineTexts: [], groupSizes: [] });
  const timeoutRef = useRef(null);
  const countdownRef = useRef(null);
  const audioContextRef = useRef(null);

  // Metronome refs
  const metronomeWorkerRef = useRef(null);
  const currentTwelveletNoteRef = useRef(0);
  const nextNoteTimeRef = useRef(0.0);
  const notesInQueueRef = useRef([]);

  // Helper function to detect if a line is a chord line
  const isChordLine = (line) => {
    // Empty lines are not chord lines
    if (!line.trim()) return false;

    // Read by the same rules as transposing and printing, so a chord written
    // "Em5*" or "A7sus4" is a chord everywhere
    const tokens = line.trim().split(/\s+/);
    const chordCount = tokens.filter(isChord).length;

    // If more than 60% of tokens are chords, treat it as a chord line
    return chordCount / tokens.length > 0.6;
  };

  // Helper function to detect section markers like [Chorus], [Verse], etc.
  const isSectionMarker = (line) => {
    return /^\[.*\]$/.test(line.trim());
  };

  // Per-line tracker: reports whether a character belongs to the first `wordCount`
  // words of that line. Those words stay visible at every reveal level so each
  // line keeps a starting cue.
  const createAnchorTracker = (wordCount) => {
    let wordsSeen = 0;
    let inWord = false;
    return (char) => {
      if (/\s/.test(char)) {
        inWord = false;
        return wordsSeen < wordCount;
      }
      if (!inWord) {
        inWord = true;
        wordsSeen += 1;
      }
      return wordsSeen <= wordCount;
    };
  };

  /**
   * A chord chart aligns chords by column: the chord sits at the same character
   * position as the syllable it belongs to. That only survives while the line
   * fits on one row. On a phone the words wrap and the chords, being a line of
   * their own, wrap somewhere else entirely.
   *
   * So the pair is rebuilt as a row of units, one per word, each carrying the
   * chords that were written above that word. A unit never breaks, so a line
   * only ever wraps between words, and every chord travels with its own word
   * however narrow the column gets.
   */
  const chordWordUnits = (chordText, lyricText) => {
    const chords = [];
    let cursor = 0;
    while (cursor < chordText.length) {
      if (/\s/.test(chordText[cursor])) { cursor += 1; continue; }
      const from = cursor;
      while (cursor < chordText.length && !/\s/.test(chordText[cursor])) cursor += 1;
      chords.push({ column: from, chord: chordText.slice(from, cursor) });
    }
    if (!chords.length) return null;

    // Each word, with the spaces that follow it, is one unbreakable unit
    const words = [];
    let at = 0;
    while (at < lyricText.length) {
      const from = at;
      while (at < lyricText.length && !/\s/.test(lyricText[at])) at += 1;
      const wordEnd = at;
      while (at < lyricText.length && /\s/.test(lyricText[at])) at += 1;
      words.push({ from, wordEnd, to: at, lead: [], chords: [] });
    }
    if (!words.length) words.push({ from: 0, wordEnd: 0, to: 0, lead: [], chords: [] });

    // A chord in the gap between two words belongs to the word it points at
    const trailing = [];
    chords.forEach(({ column, chord }) => {
      const inside = words.find(word => column >= word.from && column < word.wordEnd);
      if (inside) {
        inside.chords.push({ offset: column - inside.from, chord });
        return;
      }
      const next = words.find(word => word.from > column);
      if (next) next.lead.push(chord);
      else trailing.push(chord);
    });

    const units = words.flatMap(word => {
      const text = lyricText.slice(word.from, word.to);
      // Of a run of chords before a word, the last is played on it. The others
      // stand alone, so a long run can wrap rather than leave the column.
      const alone = word.lead.slice(0, -1).map(chord => [{ chord, words: '' }]);
      if (word.lead.length) word.chords.unshift({ offset: 0, chord: word.lead.at(-1) });
      if (!word.chords.length) return [[{ chord: '', words: text }]];

      const cells = word.chords[0].offset > 0 ? [{ chord: '', words: text.slice(0, word.chords[0].offset) }] : [];
      word.chords.forEach((held, index) => {
        const next = word.chords[index + 1];
        cells.push({ chord: held.chord, words: text.slice(held.offset, next ? next.offset : undefined) });
      });
      return [...alone, cells];
    });

    // Chords written past the end of the words still have to be seen
    if (trailing.length) units.push(...trailing.map(chord => [{ chord, words: '' }]));
    return units;
  };

  // Spread the visible characters evenly across all hideable ones
  const buildVisibleSet = (total, percentage) => {
    const visible = new Set();
    const count = Math.ceil(total * (percentage / 100));
    if (total <= 0 || count <= 0) return visible;
    const step = total / count;
    for (let i = 0; i < count; i++) {
      visible.add(Math.floor(i * step));
    }
    return visible;
  };

  // Sharps or flats: the new key's, or the song's own when it is not moved
  const useFlats = useMemo(() => prefersFlats(text, transpose), [text, transpose]);

  const processedText = useMemo(() => {
    if (!text) return [];

    // Check if text is HTML (starts with < and contains tags)
    const isHtml = /^\s*<[^>]+>/.test(text) || text.includes('</p>') || text.includes('</div>');

    if (isHtml) {
      try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/html');

        // Only leaf blocks are lines. Quill wraps a pasted chord chart in a
        // code-block container, and counting that wrapper as a line makes the
        // whole song look like one enormous line to the fitter.
        const blockSelector = 'p, div, li, h1, h2, h3, h4, h5, h6';
        const blocks = Array.from(doc.body.querySelectorAll(blockSelector))
          .filter(block => !block.querySelector(blockSelector));
        const lineTexts = [];
        let hasChords = false;
        blocks.forEach((block, index) => {
          const textContent = block.textContent.trim();
          block.setAttribute('data-line-index', String(index));
          lineTexts[index] = textContent;
          if (!textContent) return;
          if (isChordLine(textContent)) {
            hasChords = true;
            block.setAttribute('data-chord-line', 'true');
            block.style.color = '#3b82f6';
            block.style.fontWeight = '400';
            if (transpose) {
              // One debt tally per line, so chords split over several nodes stay aligned
              const spacing = { debt: 0 };
              const chordWalker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null, false);
              while (chordWalker.nextNode()) {
                const node = chordWalker.currentNode;
                node.textContent = transposeChordText(node.textContent, transpose, useFlats, spacing);
              }
              lineTexts[index] = block.textContent.trim();
            }
          } else if (isSectionMarker(textContent)) {
            block.setAttribute('data-always-visible', 'true');
          }
        });

        // Text nodes inside chord lines and section markers are never hidden
        const makeWalker = () => document.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
          acceptNode: (node) => {
            const parent = node.parentElement;
            if (parent && parent.closest('[data-chord-line="true"], [data-always-visible="true"]')) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
          }
        }, false);

        // A "line" is the nearest block element, so the anchor words reset per line
        const lineOf = (node) => node.parentElement?.closest('p, div, li, h1, h2, h3, h4, h5, h6') || doc.body;

        // 1. Count the characters eligible to be hidden (excludes whitespace and anchor words)
        let hideableCount = 0;
        let currentLine = null;
        let isAnchor = createAnchorTracker(anchorWords);
        const countWalker = makeWalker();
        while (countWalker.nextNode()) {
          const node = countWalker.currentNode;
          const line = lineOf(node);
          if (line !== currentLine) {
            currentLine = line;
            isAnchor = createAnchorTracker(anchorWords);
          }
          const content = node.textContent;
          for (let i = 0; i < content.length; i++) {
            const char = content[i];
            const anchored = isAnchor(char);
            if (!/\s/.test(char) && !anchored) hideableCount++;
          }
        }

        // 2. Pick which of them stay visible
        const visiblePositions = buildVisibleSet(hideableCount, visibility);

        // 3. Apply hiding logic
        let hideableIndex = 0;
        currentLine = null;
        isAnchor = createAnchorTracker(anchorWords);
        const processWalker = makeWalker();
        while (processWalker.nextNode()) {
          const node = processWalker.currentNode;
          const line = lineOf(node);
          if (line !== currentLine) {
            currentLine = line;
            isAnchor = createAnchorTracker(anchorWords);
          }
          const content = node.textContent;
          let newContent = '';

          for (let i = 0; i < content.length; i++) {
            const char = content[i];
            const anchored = isAnchor(char);
            if (/\s/.test(char) || anchored) {
              newContent += char;
            } else {
              newContent += visiblePositions.has(hideableIndex) ? char : '·';
              hideableIndex++;
            }
          }

          node.textContent = newContent;
        }

        const isChordBlock = (block) => block?.getAttribute('data-chord-line') === 'true';
        const isSectionBlock = (block) => block?.hasAttribute('data-always-visible');

        // Fold each chord line into the words underneath it, so the two travel
        // together through a wrap instead of drifting apart
        const children = [];
        for (let at = 0; at < blocks.length; at += 1) {
          const block = blocks[at];
          const words = blocks[at + 1];
          // A chord line over a blank line stays a line of its own: folding it
          // into nothing would close up the gaps between its chords
          const units = isChordBlock(block) && words && words.textContent.trim() && !isChordBlock(words) && !isSectionBlock(words)
            ? chordWordUnits(block.textContent, words.textContent)
            : null;

          if (!units) {
            children.push(block);
            continue;
          }

          const line = doc.createElement('div');
          line.setAttribute('data-line-index', words.getAttribute('data-line-index'));
          line.setAttribute('data-chord-index', block.getAttribute('data-line-index'));
          line.setAttribute('data-chord-row', '');
          units.forEach(cells => {
            // One word, and whatever chords were written above it. Nothing
            // inside a unit can break, so words stay whole.
            const unit = doc.createElement('span');
            unit.className = 'chord-word';
            // A word with no chord takes no room for one, so a wrapped row
            // without chords closes up instead of leaving a blank line
            const isChorded = cells.some(cell => cell.chord);
            cells.forEach(({ chord: name, words: text }) => {
              const cell = doc.createElement('span');
              cell.className = 'chord-cell';
              const chord = doc.createElement('span');
              chord.className = 'chord-cell-chord';
              chord.textContent = name || '\u00a0';
              if (name) chord.setAttribute('data-named', '');
              const lyric = doc.createElement('span');
              lyric.className = 'chord-cell-words';
              lyric.textContent = text;
              if (isChorded) cell.append(chord);
              cell.append(lyric);
              unit.appendChild(cell);
            });
            line.appendChild(unit);
          });
          children.push(line);
          at += 1; // the words have been taken along with the chords
        }

        // A chord line and the words under it are one unit: wrap them so a
        // column break can never land between them. A section heading takes
        // the line that follows it along too, so it is never left dangling.
        // Grouping the leaves also flattens away any wrapper they sat in.

        const groupSizes = [];
        const wrapped = [];
        let index = 0;
        while (index < children.length) {
          const block = children[index];
          let size = 1;
          if (isSectionBlock(block) && children[index + 1]) {
            size = 2;
          } else if (isChordBlock(block) && children[index + 1]) {
            // A chord line with no words under it still leads the next line
            size = 2;
          }

          const group = doc.createElement('div');
          group.setAttribute('data-lyric-group', '');
          group.style.breakInside = 'avoid';
          group.style.pageBreakInside = 'avoid';
          for (let taken = 0; taken < size && index < children.length; taken++) {
            group.appendChild(children[index]);
            index += 1;
          }
          wrapped.push(group);
          groupSizes.push(size);
        }
        doc.body.replaceChildren(...wrapped);

        return { isHtml: true, content: doc.body.innerHTML, lineTexts, groupSizes, hasChords };
      } catch (e) {
        console.error('Error parsing HTML:', e);
        // Fallback to plain text processing if parsing fails
      }
    }

    // Legacy Plain Text Processing
    // Split text into lines
    const lines = text.split('\n');

    // Classify every character: chord lines, section markers, whitespace and the
    // first `anchorWords` words of each lyric line are always visible
    const lineMeta = lines.map(line => {
      if (isChordLine(line)) return { type: 'chord' };
      if (isSectionMarker(line)) return { type: 'section' };

      const isAnchor = createAnchorTracker(anchorWords);
      const hideable = [];
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const anchored = isAnchor(char);
        hideable.push(char !== ' ' && char !== '\t' && !anchored);
      }
      return { type: 'lyric', hideable };
    });

    const hideableCount = lineMeta.reduce(
      (sum, meta) => meta.type === 'lyric' ? sum + meta.hideable.filter(Boolean).length : sum,
      0
    );

    const lineTexts = lines.map(line => line.trim());

    // Distribute visible characters uniformly across the hideable ones
    const visiblePositions = buildVisibleSet(hideableCount, visibility);

    // Build the output as React elements
    const result = [];
    let hideableIndex = 0;

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx];
      const meta = lineMeta[lineIdx];
      let lineContent = '';

      if (meta.type === 'chord') {
        // Keep chord lines fully visible with special styling
        const chords = transposeChordText(line, transpose, useFlats);
        result.push(
          <div key={lineIdx} data-line-index={lineIdx} style={{ color: '#3b82f6', fontWeight: '400', lineHeight: '1.1', marginBottom: 0, paddingBottom: 0 }}>
            {chords || ' '}
          </div>
        );
      } else if (meta.type === 'section') {
        // Style section markers
        result.push(
          <div key={lineIdx} data-line-index={lineIdx} style={{ fontWeight: '500', marginTop: '1em', marginBottom: '0.5em' }}>
            {line}
          </div>
        );
      } else {
        // Process lyric lines with hiding
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          if (!meta.hideable[i]) {
            lineContent += char;
          } else {
            lineContent += visiblePositions.has(hideableIndex) ? char : '·';
            hideableIndex++;
          }
        }
        result.push(<div key={lineIdx} data-line-index={lineIdx}>{lineContent || ' '}</div>);
      }
    }

    // Group the rendered lines the same way, so nothing splits mid-pair
    const groupSizes = [];
    const grouped = [];
    let cursor = 0;
    while (cursor < result.length) {
      const type = lineMeta[cursor]?.type;
      let size = 1;
      if (type === 'section') {
        if (lineMeta[cursor + 1]?.type === 'chord') size = 3;
        else if (result[cursor + 1]) size = 2;
      } else if (type === 'chord' && result[cursor + 1]) {
        size = 2;
      }
      grouped.push(
        <div key={`group-${cursor}`} data-lyric-group="" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          {result.slice(cursor, cursor + size)}
        </div>
      );
      groupSizes.push(size);
      cursor += size;
    }

    return {
      isHtml: false,
      content: grouped,
      lineTexts,
      groupSizes,
      hasChords: lineMeta.some(meta => meta.type === 'chord')
    };
  }, [text, visibility, anchorWords, transpose, useFlats]);

  // ---- Fitting the song to the window ------------------------------------
  //
  // Columns are only useful if a line never wraps and a chord never parts from
  // its words, so the column has to be at least as wide as the longest line.
  // Given that, the largest font that still fits every column on screen is
  // found by measuring rather than guessing.

  // Measured from the words themselves, never the hidden version, so moving
  // the reveal slider cannot change the layout
  useEffect(() => {
    fitDataRef.current = {
      lineTexts: processedText.lineTexts || [],
      groupSizes: processedText.groupSizes || []
    };
  }, [processedText]);

  const longestLineWidth = useCallback((size) => {
    const canvas = measureRef.current || (measureRef.current = document.createElement('canvas'));
    const context = canvas.getContext('2d');
    context.font = `600 ${size}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif`;
    let widest = 0;
    for (const line of fitDataRef.current.lineTexts) {
      const width = context.measureText(line || '').width;
      if (width > widest) widest = width;
    }
    return widest;
  }, []);

  /**
   * Try a size against the real layout rather than a model of it: set the font
   * and column width, read back whether the columns still overflow, and binary
   * search for the largest size that does not.
   */
  const fitToWindow = useCallback(() => {
    const container = scrollContainerRef.current;
    const columnHost = columnHostRef.current;
    const textHost = textHostRef.current;
    if (!container || !columnHost || !textHost || !fitDataRef.current.lineTexts.length) return;

    // A phone cannot hold a whole song at a readable size, and shrinking the
    // words until it does makes them unreadable. So a narrow screen gets one
    // column the width of the screen at a comfortable size, and the song runs
    // off to the right for the track to scroll through. Chords now wrap with
    // their own words, so a line that will not fit costs nothing.
    const available = container.clientWidth - 64;
    if (window.innerWidth < 768) {
      // Measured on a phone rather than reasoned about: nine point text in
      // columns about a quarter of the screen wide puts two verses in front of
      // you with the next one starting at the edge, which is what a hand held
      // at reading distance wants.
      setFontSize(9);
      setColumnWidth(Math.max(90, Math.round(container.clientWidth * 0.272)));
      return;
    }

    const previousFont = textHost.style.fontSize;
    const previousWidth = columnHost.style.columnWidth;
    const previousMax = columnHost.style.getPropertyValue('--column-max');

    // The column has to hold the longest line, or lines wrap and the chords
    // stop lining up with the words. The wrap limit has to move with the trial
    // width, or every size is measured against the width of the last one.
    const tryTheSize = (size) => {
      const width = Math.ceil(longestLineWidth(size)) + 4;
      textHost.style.fontSize = `${size}px`;
      columnHost.style.columnWidth = `${width}px`;
      columnHost.style.setProperty('--column-max', `${width}px`);
      const overflow = container.scrollWidth - container.clientWidth; // forces layout
      return { fits: overflow <= 1, width };
    };

    let best = null;
    let low = 8;
    let high = 40;
    while (low <= high) {
      const size = Math.floor((low + high) / 2);
      const attempt = tryTheSize(size);
      if (attempt.fits) {
        best = { size, width: attempt.width };
        low = size + 1;
      } else {
        high = size - 1;
      }
    }

    textHost.style.fontSize = previousFont;
    columnHost.style.columnWidth = previousWidth;
    columnHost.style.setProperty('--column-max', previousMax);

    // Songs too long for the window keep the smallest readable size and
    // scroll, but never wider than the window itself
    const chosen = best || {
      size: 8,
      width: Math.min(Math.ceil(longestLineWidth(8)) + 4, Math.max(120, available))
    };
    setFontSize(chosen.size);
    setColumnWidth(chosen.width);
  }, [longestLineWidth]);

  useEffect(() => {
    // Keyed on the song, not on how much of it is hidden
    if (!autoFit || currentTab !== 'text' || !text) return undefined;

    let frame = requestAnimationFrame(fitToWindow);
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fitToWindow);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, [autoFit, currentTab, text, fitToWindow, isStemPlayerVisible]);

  // Keep the way this song is set up for next time. The sizes only matter when
  // the fitter is off, but they cost nothing to carry.
  useEffect(() => {
    saveSettings(songId, {
      visibility,
      anchorWords,
      transpose,
      scoreTranspose,
      autoScroll: autoScrollChoice,
      screenKind,
      autoFit,
      fontSize,
      columnWidth,
      autoScrollSpeed,
      metronomeBPM,
      metronomeMeter,
      wordsStart
    });
  }, [songId, visibility, anchorWords, transpose, scoreTranspose, autoScrollChoice, screenKind, autoFit,
      fontSize, columnWidth, autoScrollSpeed, metronomeBPM, metronomeMeter, wordsStart]);

  const fitText = () => { setAutoFit(true); fitToWindow(); track('text.fit'); };

  // An A5 card, in the key it is being played in
  const printCard = () => {
    exportCard({ ...textData, content: text }, { transpose, scoreTranspose, visibility, anchorWords });
    track('song.print', 'practice');
  };

  const handleReset = () => {
    // Stop metronome when exiting
    if (isMetronomeActive) {
      setIsMetronomeActive(false);
    }
    onExit?.();
  };

  // Metronome functionality - sophisticated version with Web Worker
  const maxBeats = () => metronomeMeter * 12;

  const nextTwelvelet = () => {
    const secondsPerBeat = 60.0 / metronomeBPM;
    nextNoteTimeRef.current += 0.08333 * secondsPerBeat;
    currentTwelveletNoteRef.current++;

    if (currentTwelveletNoteRef.current === maxBeats()) {
      currentTwelveletNoteRef.current = 0;
    }
  };

  const scheduleNote = (beatNumber, time) => {
    if (!audioContextRef.current) return;

    notesInQueueRef.current.push({ note: beatNumber, time: time });

    const osc = audioContextRef.current.createOscillator();
    const gainNode = audioContextRef.current.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioContextRef.current.destination);

    const masterVolume = 0.5;
    const noteLength = 0.02;

    if (beatNumber % maxBeats() === 0) {
      // Accent (first beat of measure) - higher pitch click
      osc.frequency.value = 2000;
      osc.type = 'square';
      gainNode.gain.setValueAtTime(0.7 * masterVolume, time);
      gainNode.gain.exponentialRampToValueAtTime(0.01, time + noteLength);
    } else if (beatNumber % 12 === 0) {
      // Quarter notes - regular click
      osc.frequency.value = 1500;
      osc.type = 'square';
      gainNode.gain.setValueAtTime(0.5 * masterVolume, time);
      gainNode.gain.exponentialRampToValueAtTime(0.01, time + noteLength);
    } else {
      gainNode.gain.value = 0; // Silence other subdivisions
    }

    osc.start(time);
    osc.stop(time + noteLength);
  };

  const metronomeScheduler = () => {
    if (!audioContextRef.current) return;

    const scheduleAheadTime = 0.1;
    while (nextNoteTimeRef.current < audioContextRef.current.currentTime + scheduleAheadTime) {
      scheduleNote(currentTwelveletNoteRef.current, nextNoteTimeRef.current);
      nextTwelvelet();
    }
  };

  // The score and the backing track are two ways to hear one song, so
  // starting either stops the other
  const scoreView = useScore({
    score: activeScore,
    scoreKey: activeScoreKey,
    isShown: currentTab === 'music',
    transpose: scoreTranspose,
    screenKind,
    onPlay: () => engine?.pause(),
    rounds: playlist?.isOn ? playlist.rounds : 1,
    onEnd: playlist?.isOn ? () => playlist.step(1, true) : undefined
  });
  // In a playlist the song starts itself, once, as soon as it can be heard
  const isDueRef = useRef(Boolean(playlist?.isDue));
  const canBeHeard = currentTab === 'music' ? scoreView.isReady : Boolean(engine);
  useEffect(() => {
    if (!isDueRef.current || !canBeHeard) return;
    isDueRef.current = false;
    if (currentTab === 'music') scoreView.play();
    else engine.play().catch(cause => console.warn('The next song could not start by itself:', cause));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canBeHeard]);
  // One that can't be opened is passed over, after long enough to see why
  const missRef = useRef(null);
  missRef.current = playlist?.isOn && isDueRef.current ? playlist.miss : null;
  const scoreError = scoreView.error;
  useEffect(() => {
    if (!scoreError) return undefined;
    const timer = setTimeout(() => missRef.current?.(), 2500);
    return () => clearTimeout(timer);
  }, [scoreError]);
  // A guest only sees what's in a session, so only this song's own versions
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const comparable = useMemo(() => (textData ? versionsToCompare(textData, versions, isGuest ? null : tuneNotes?.sameTune) : []), [textData, versions, isGuest, tuneNotes]);
  const lesson = useLesson({ view: scoreView, scoreId: activeScore?.id });
  // Where it is on the list of what's being learnt
  const [status, setStatus] = useState(textData?.status);
  useEffect(() => { setStatus(textData?.status); }, [textData?.id, textData?.status]);
  const saveStatus = async (song, next) => {
    const before = status;
    setStatus(next || 'new');
    markStatus(song.id);
    track('song.status', next || 'off');
    try {
      await updateText(song.id, { status: next || 'new' });
      onTextDataUpdate?.();
    } catch (error) {
      console.error('Could not save the list:', error);
      setStatus(before);
      alert('That couldn’t be saved. Check the connection and try again.');
    }
  };
  const startLesson = (course) => {
    playlist?.stop();
    lesson.start(course);
    if (!isGuest && status !== 'learning' && status !== 'learned') saveStatus(textData, 'learning');
  };

  /** The words come with the backing track, the tune with its own player */
  const showTab = (tab) => {
    if (tab === 'music') engine?.pause();
    setIsControlsExpanded(false);
    setCurrentTab(tab);
    track(`tab.${tab}`);
  };

  const pauseScore = scoreView.pause;
  useEffect(() => { if (isSongPlaying) pauseScore(); }, [isSongPlaying, pauseScore]);

  // Add MusicXML scores to the song: .xml, .musicxml or compressed .mxl
  const handleMusicXMLUpload = async (event) => {
    const files = Array.from(event.target.files || []);
    // Reset the input so the same file can be chosen again
    event.target.value = '';
    if (!files.length || !textData?.id) return;

    setIsSavingScore(true);
    try {
      let song = null;
      for (const file of files) song = await addScore(textData.id, file);
      setScores(song.scores);
      setActiveScoreId(song.scores[song.scores.length - 1]?.id || null);
      track('music.score', 'add');
      onTextDataUpdate?.();
    } catch (error) {
      console.error('Could not save the score:', error);
      alert('That sheet music couldn’t be saved. Check the connection, and that the file is a MusicXML one.');
    } finally {
      setIsSavingScore(false);
    }
  };

  // Take the score on show off the song
  const handleRemoveMusicXML = async () => {
    if (!activeScore || !textData?.id) return;
    if (!confirm(`Remove the score "${activeScore.name}"?`)) return;
    scoreView.pause();
    try {
      const song = await removeScore(textData.id, activeScore);
      setScores(song.scores);
      setActiveScoreId(null);
      track('music.score', 'remove');
      onTextDataUpdate?.();
    } catch (error) {
      console.error('Could not remove the score:', error);
      alert('Could not remove the score.');
    }
  };

  const saveVersionNotes = async (next) => {
    const before = versionNotes;
    // The version being read stays on show even if the vote changes which is first
    setActiveScoreId(activeScore.id);
    setVersionNotes(next);
    // Trying the buttons in guest view should not count as somebody voting
    if (isGuest) return true;
    try {
      await saveSongFacts(textData.id, { tuneVersions: next });
      onTextDataUpdate?.();
      return true;
    } catch (error) {
      console.error('Could not save the version:', error);
      setVersionNotes(before);
      alert('Could not save that. Check the connection and try again.');
      return false;
    }
  };

  const handleDownloadScore = () => {
    downloadScore(activeScore, { title: textData?.title, transpose: scoreTranspose })
      .then(() => track('music.score', 'download'))
      .catch(error => alert(`Could not download the score: ${error.message}`));
  };

  // Initialize metronome worker
  useEffect(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }

    if (!metronomeWorkerRef.current) {
      metronomeWorkerRef.current = new Worker('/metronome-worker.js');

      metronomeWorkerRef.current.onmessage = (e) => {
        if (e.data === "tick") {
          metronomeScheduler();
        }
      };

      metronomeWorkerRef.current.postMessage({ interval: 25.0 });
    }

    return () => {
      if (metronomeWorkerRef.current) {
        metronomeWorkerRef.current.postMessage("stop");
        metronomeWorkerRef.current.terminate();
        metronomeWorkerRef.current = null;
      }
    };
  }, []);

  // Control metronome playback
  useEffect(() => {
    if (!metronomeWorkerRef.current || !audioContextRef.current) return;

    if (isMetronomeActive) {
      currentTwelveletNoteRef.current = 0;
      nextNoteTimeRef.current = audioContextRef.current.currentTime;
      metronomeWorkerRef.current.postMessage("start");
    } else {
      metronomeWorkerRef.current.postMessage("stop");
    }
  }, [isMetronomeActive]);

  // Auto-advance columns with countdown
  useEffect(() => {
    // Clear any existing timers
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (countdownRef.current) cancelAnimationFrame(countdownRef.current);

    if (!isAutoAdvancing || isTrackTimed) {
      showProgress(100);
      return;
    }

    // Start countdown and scrolling
    // Speed 1 = 36s (slowest), Speed 10 = 4s (fastest)
    // Formula: delayMs = 39556 - (speed * 3556)
    const delayMs = 39556 - (autoScrollSpeed * 3556);
    const startTime = Date.now();

    // Animate the countdown bar
    const updateCountdown = () => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 100 - (elapsed / delayMs) * 100);
      showProgress(remaining);

      if (remaining > 0) {
        countdownRef.current = requestAnimationFrame(updateCountdown);
      }
    };

    updateCountdown();

    // Scroll after delay
    timeoutRef.current = setTimeout(() => {
      if (scrollContainerRef.current) {
        const container = scrollContainerRef.current;
        const columnWithGap = columnWidth + 48;
        const currentScroll = container.scrollLeft;
        const maxScroll = container.scrollWidth - container.clientWidth;

        if (currentScroll + columnWithGap <= maxScroll) {
          container.scrollTo({ left: currentScroll + columnWithGap, behavior: 'smooth' });
        } else {
          container.scrollTo({ left: 0, behavior: 'smooth' });
        }

        // Trigger re-run of this effect
        setScrollPosition(prev => prev + 1);
      }
    }, delayMs);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (countdownRef.current) cancelAnimationFrame(countdownRef.current);
    };
  }, [isAutoAdvancing, autoScrollSpeed, columnWidth, scrollPosition, isTrackTimed]);

  // Auto-scroll paced by the track itself: the first word sits at the start of
  // the recording and the last at the end, so the words arrive as they are
  // sung without anyone having to pick a speed.
  useEffect(() => {
    if (!isAutoAdvancing || !isTrackTimed) return undefined;

    let frame;
    const follow = () => {
      // One bad frame must not end the loop. A thrown error here would stop
      // the words for the rest of the session with no way back but a reload.
      try {
        moveWithTheTrack();
      } catch (error) {
        console.warn('[TextMemorisationApp] Skipped a scroll frame:', error?.message || error);
      }
      frame = requestAnimationFrame(follow);
    };

    const moveWithTheTrack = () => {
      const container = scrollContainerRef.current;
      const duration = engine?.duration || 0;
      if (container && duration > 0) {
        // A hand on the words has the page until they come to rest: nothing
        // here may move it meanwhile, or the phone's own glide is cut short
        if (handRef.current) {
          const hand = handRef.current;
          if (hand.down || performance.now() - hand.lastScroll < 150) {
            if (hand.moved) showProgress(((engine.scrubTime ?? engine.smoothTime) / duration) * 100);
            return;
          }
          // Come to rest: the song goes to where the words were left
          handRef.current = null;
          if (hand.moved && engine.scrubTime !== null) engine.seek(engine.scrubTime);
        }

        const now = engine.smoothTime;

        // Asking how wide the page is forces the browser to lay out every
        // column and every word to answer, which is far too much to do sixty
        // times a second on a phone. It only changes when the words or the
        // window do, so it is worth asking twice a second at most.
        const clock = performance.now();
        if (clock - measuredRef.current.at > 500) {
          measuredRef.current = { at: clock, furthest: container.scrollWidth - container.clientWidth };
          setHasOverflow(measuredRef.current.furthest > 4);
        }
        // The bar shows how far through the song we are, whether or not there
        // is anything to scroll
        showProgress((now / duration) * 100);

        const furthest = measuredRef.current.furthest;
        if (furthest <= 0) return;

        // A hold in progress counts as an open pause, so the page stops under
        // the finger exactly as it will when this is played back
        // Fractions matter: rounding to whole pixels is itself a stutter when
        // a song crawls along at a fifth of a pixel a frame
        const target = positionAt(anchors, now, duration, furthest);
        // A scroll offset lands on whole pixels, and at a fifth of a pixel a
        // frame that means moving once every few frames: the stutter you see.
        // So the whole pixels are scrolled and the fraction is carried by a
        // transform, which is free and has no such limit.
        // While a finger is teaching, the page belongs to it
        if (!teachRef.current) {
          const whole = Math.floor(target);
          if (Math.abs(container.scrollLeft - whole) > 0.5) container.scrollLeft = whole;
          const host = columnHostRef.current;
          if (host) host.style.transform = `translateX(${-(target - whole).toFixed(3)}px)`;
        }
      }
    };

    const host = columnHostRef.current;
    frame = requestAnimationFrame(follow);
    return () => {
      cancelAnimationFrame(frame);
      // Scrolling switched off mid-glide: the playhead goes back to the song
      if (handRef.current) {
        handRef.current = null;
        if (engine && engine.scrubTime !== null) engine.seek(engine.scrubTime);
      }
      // Hand the sub-pixel offset back when the words stop being paced
      if (host) host.style.transform = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutoAdvancing, isTrackTimed, engine, anchors]);

  // Scrolling the words by hand is left to the browser: it does it off the
  // main thread, exactly under the finger, and glides on after a flick. The
  // frame loop above lets go of the page meanwhile, the playhead points at
  // wherever the words have got to, and the song joins them when they rest.
  // Not while teaching: there a hold means "wait here", not "move the song"
  const canScrub = isTrackTimed && isAutoAdvancing && !isTeaching;

  const takeHold = (down) => {
    if (!canScrub) return;
    handRef.current = { down, moved: handRef.current?.moved || false, lastScroll: performance.now() };
  };

  const letGo = () => {
    if (!handRef.current) return;
    handRef.current.down = false;
    handRef.current.lastScroll = performance.now();
  };

  const handleScroll = () => {
    const hand = handRef.current;
    const container = scrollContainerRef.current;
    // The page also scrolls because the song moves it; only a hand counts
    if (!hand || !container || !engine?.duration) return;
    hand.moved = true;
    hand.lastScroll = performance.now();
    const furthest = measuredRef.current.furthest;
    if (furthest > 0) engine.scrub(timeAt(anchors, container.scrollLeft, engine.duration, furthest));
  };

  // A mouse has no scrolling of its own to leave to the browser, so holding
  // the button and pulling moves the page
  const mouseRef = useRef(null);
  const startMouseDrag = (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !canScrub) return;
    takeHold(true);
    mouseRef.current = { fromX: event.clientX, fromScroll: scrollContainerRef.current.scrollLeft };
    scrollContainerRef.current.setPointerCapture?.(event.pointerId);
  };
  const moveMouseDrag = (event) => {
    if (!mouseRef.current || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollLeft = mouseRef.current.fromScroll - (event.clientX - mouseRef.current.fromX);
  };
  const endMouseDrag = () => {
    if (!mouseRef.current) return;
    mouseRef.current = null;
    letGo();
  };

  // A trackpad scrolls sideways natively too. An ordinary wheel only goes up
  // and down, so that is turned sideways; it has to be a listener of our own
  // because React's cannot cancel the browser's.
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !canScrub) return undefined;
    const onWheel = (event) => {
      if (!event.deltaX && !event.deltaY) return;
      handRef.current = { down: false, moved: handRef.current?.moved || false, lastScroll: performance.now() };
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        container.scrollLeft += event.deltaY;
      }
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, [canScrub, currentTab]);

  // A finger lifted outside the words has to end the hold too. Without this
  // the page waits for a hand that is never coming back.
  useEffect(() => {
    const finish = () => {
      if (teachRef.current) endTeaching();
      mouseRef.current = null;
      if (handRef.current?.down) letGo();
    };
    const events = ['pointerup', 'touchend', 'touchcancel', 'blur'];
    events.forEach(name => window.addEventListener(name, finish));
    return () => events.forEach(name => window.removeEventListener(name, finish));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTeaching, engine, scrollMap]);

  // Anything that changes the shape of the page makes the measurement stale
  useEffect(() => {
    measuredRef.current = { at: 0, furthest: measuredRef.current.furthest };
    const onResize = () => { measuredRef.current = { at: 0, furthest: measuredRef.current.furthest }; };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [columnWidth, fontSize, text, currentTab, visibility, anchorWords]);

  // Timing kept here while the column was missing moves up to the song as soon
  // as the database can hold it, without anyone having to teach it again
  useEffect(() => {
    const local = loadSettings(songId).scrollMap;
    if (!songId || !local?.length || textData?.scrollMap?.length) return;
    updateText(songId, { scrollMap: local })
      .then(() => {
        setTimingIsLocal(false);
        if (onTextDataUpdate) onTextDataUpdate();
      })
      .catch(() => setTimingIsLocal(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId]);

  /**
   * While teaching, a finger on the words takes the page over. Held still, the
   * page waits where the song waits. Pushed along, it catches up with music
   * that has run ahead of it. Either way, letting go leaves an anchor: this is
   * where the page should be at this moment.
   */
  const startTeaching = (event) => {
    const container = scrollContainerRef.current;
    if (!isTeaching || !container || !engine?.duration || !engine.isPlaying) return;
    event.preventDefault();
    const furthest = container.scrollWidth - container.clientWidth;
    teachRef.current = {
      pointerId: event.pointerId,
      fromTime: engine.smoothTime,
      fromAt: furthest > 0 ? container.scrollLeft / furthest : 0,
      fromX: event.clientX,
      fromScroll: container.scrollLeft,
      moved: false,
      lastMove: performance.now()
    };
    try {
      container.setPointerCapture?.(event.pointerId);
    } catch {
      // The window listeners below still see the end of the gesture
    }
  };

  const moveTeaching = (event) => {
    const teaching = teachRef.current;
    const container = scrollContainerRef.current;
    if (!teaching || !container || event.pointerId !== teaching.pointerId) return;

    teaching.lastMove = performance.now();
    const travelled = event.clientX - teaching.fromX;
    if (!teaching.moved && Math.abs(travelled) < 4) return;
    teaching.moved = true;

    // The music carries on: this is the page catching up with it, not a seek
    const furthest = container.scrollWidth - container.clientWidth;
    container.scrollLeft = Math.min(furthest, Math.max(0, teaching.fromScroll - travelled));
  };

  const endTeaching = () => {
    const teaching = teachRef.current;
    const container = scrollContainerRef.current;
    teachRef.current = null;
    if (!teaching || !container || !engine) return;
    try {
      container.releasePointerCapture?.(teaching.pointerId);
    } catch {
      // Already gone
    }

    const furthest = container.scrollWidth - container.clientWidth;
    const at = furthest > 0 ? container.scrollLeft / furthest : 0;
    const now = engine.smoothTime;
    // A tap that neither waited nor moved has taught nothing
    if (!teaching.moved && now <= teaching.fromTime + 0.05) return;

    // Teaching refines what the page was already doing, the singing's timing
    // included, rather than starting over from a steady pace
    setScrollMap(current => {
      const base = toAnchors(current, engine.duration);
      return withAnchors(base.length ? base : automaticAnchors, [
      { time: teaching.fromTime, at: teaching.fromAt },
      { time: now, at }
      ]);
    });
  };

  /** Stop teaching and keep what was taught with the song */
  const finishTeaching = async () => {
    endTeaching();
    setIsTeaching(false);
    const taught = toAnchors(scrollMap, engine?.duration || 0);
    if (!songId) return;
    try {
      await updateText(songId, { scrollMap: taught });
      setTimingIsLocal(false);
      if (onTextDataUpdate) await onTextDataUpdate();
    } catch (error) {
      if (isMissingColumn(error)) {
        // Kept here instead, and it will move to the song once the column exists
        saveSettings(songId, { scrollMap: taught });
        setTimingIsLocal(true);
        return;
      }
      console.error('[TextMemorisationApp] Could not save the taught scroll:', error);
      alert('The timing works for now but couldn’t be saved. Check the connection and try again.');
    }
  };

  const forgetTeaching = async () => {
    teachRef.current = null;
    setScrollMap([]);
    setIsTeaching(false);
    if (!songId) return;
    saveSettings(songId, { scrollMap: [] });
    try {
      await updateText(songId, { scrollMap: [] });
      if (onTextDataUpdate) await onTextDataUpdate();
    } catch (error) {
      if (!isMissingColumn(error)) console.error('[TextMemorisationApp] Could not clear the taught scroll:', error);
    }
  };


  return (
    <div className={`fixed inset-0 transition-colors ${isDarkMode ? 'bg-gray-900' : 'bg-white'}`}
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif',
        // The guest bar sits above, and has already cleared the notch
        ...(isGuest
          ? { top: 'calc(44px + env(safe-area-inset-top, 0px))' }
          : { paddingTop: 'env(safe-area-inset-top, 0px)' })
      }}>
      <OriginsDialog
        song={textData}
        isOpen={isOriginsOpen}
        onOpenChange={setIsOriginsOpen}
        isGuest={isGuest}
        onSaved={() => onTextDataUpdate?.()}
      />
      <div className="flex flex-col h-full">
          <div className="flex flex-col h-full overflow-hidden">
            {/* Unified Control Bar — visible on all screen sizes */}
            <div className="practice-header">
              <style>{`
                .practice-header {
                  position: relative;
                  z-index: 15;
                  flex-shrink: 0;
                  background: var(--color-panel-solid);
                  border-bottom: 1px solid var(--gray-a5);
                }
                .header-row { display: flex; align-items: center; gap: 12px; padding: 4px 12px; }
                .header-slider { display: flex; align-items: center; height: 44px; width: 160px; }
                .header-end { display: flex; margin-left: auto; }
                .header-gap { flex: 1; }
                .header-tablature { flex: 0 0 64px; }
                .header-tabs .ctl-button { flex: 0 0 auto; padding: 0 14px; }
                /* Quiet, since it sits beside what is being read */
                .header-tabs .ctl-button.is-on { color: var(--gray-12); }
                .header-tabs .ctl-thumb { background: var(--gray-a5); }
                @media (prefers-reduced-motion: reduce) {
                  .header-tabs .ctl-button.is-on { background: var(--gray-a5) !important; }
                }
                .practice-settings { border-top: 1px solid var(--gray-a4); }
                .phone-only { display: none !important; }
                @media (max-width: 767px) {
                  .phone-only { display: flex !important; }
                  .desktop-only { display: none !important; }
                  .header-row { gap: 8px; padding: 4px 8px; }
                  .header-tabs .ctl-button { min-width: 48px; padding: 0 8px; }
                  .header-label { display: none; }
                  .header-slider { flex: 1 1 0; width: auto; min-width: 40px; padding: 0 8px; }
                  /* Laid over the words rather than pushing them down, so the
                     page stays put and a change of size can be seen as it is made */
                  .practice-settings {
                    position: absolute;
                    top: 100%;
                    left: 0;
                    right: 0;
                    max-height: 60vh;
                    overflow-y: auto;
                    background: var(--color-panel-solid);
                    border-bottom: 1px solid var(--gray-a5);
                    box-shadow: 0 12px 24px rgba(0, 0, 0, 0.25);
                  }
                }
              `}</style>

              <div className="header-row">
                <ControlButton className="ctl-icon ctl-plain" onClick={handleReset} title="Back to the songs" aria-label="Back to the songs">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
                </ControlButton>

                {/* On a phone the tabs only earn their width once the song
                    has sheet music to switch to */}
                {hasTuneOnly && <span className="header-gap" />}
                {!hasTuneOnly && <div className={scores.length || currentTab === 'music' ? undefined : 'desktop-only'}>
                  <Segments
                    className="header-tabs"
                    aria-label="Show"
                    options={[{ id: 'text', label: 'Words' }, { id: 'music', label: 'Tune' }]}
                    value={currentTab}
                    onChange={showTab}
                  />
                </div>}

                {currentTab === 'text' && (
                  <>
                    <span className="ctl-label header-label">Words shown</span>
                    <div className="header-slider" role="group" aria-label="How much of the words is shown" title={`${visibility}% of the words shown`}>
                      <RadixSlider value={[visibility]} onValueChange={(val) => setVisibility(val[0])} min={0} max={100} step={5} size="3" />
                    </div>
                    <ControlButton
                      isOn={isAutoAdvancing}
                      onClick={() => { setAutoScrollChoice(!isAutoAdvancing); track('text.autoScroll', isAutoAdvancing ? 'stop' : 'start'); }}
                      title={isAutoAdvancing ? 'Stop the words moving on their own' : 'Move the words along with the song'}
                      aria-label="Auto-scroll"
                      style={{ flex: '0 0 auto' }}
                    >
                      Auto
                    </ControlButton>
                  </>
                )}

                {currentTab === 'music' && activeScore && scoreView.hasTab && (
                  <ControlButton
                    className="header-tablature"
                    isOn={scoreView.isTabShown}
                    onClick={() => { scoreView.toggleTab(); track('music.tab', scoreView.isTabShown ? 'hide' : 'show'); }}
                    title={scoreView.isTabShown ? 'Hide the guitar tab' : 'Show the guitar tab'}
                    aria-label="Guitar tab"
                  >
                    Tab
                  </ControlButton>
                )}

                <div className="header-end">
                  {textData && !isGuest && (
                    <ControlButton className="ctl-icon ctl-plain desktop-only" onClick={printCard} title="Print as an A5 card" aria-label="Print as an A5 card">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></svg>
                    </ControlButton>
                  )}
                  <ControlButton className="ctl-icon ctl-plain desktop-only" onClick={onToggleDarkMode} title={isDarkMode ? 'Light mode' : 'Dark mode'} aria-label={isDarkMode ? 'Light mode' : 'Dark mode'}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      {isDarkMode
                        ? <><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
                        : <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />}
                    </svg>
                  </ControlButton>
                  {(currentTab === 'text' || activeScore) && (
                    <ControlButton
                      className="ctl-icon ctl-plain phone-only"
                      onClick={() => { setIsControlsExpanded(!isControlsExpanded); track('text.controls', isControlsExpanded ? 'collapse' : 'expand'); }}
                      title={isControlsExpanded ? 'Close the settings' : 'Settings'}
                      aria-label={isControlsExpanded ? 'Close the settings' : 'Settings'}
                      aria-expanded={isControlsExpanded}
                      aria-controls="practice-settings"
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        {isControlsExpanded
                          ? <path d="M6 6l12 12M18 6L6 18" />
                          : <><path d="M4 8h9M19 8h1M4 16h1M11 16h9" /><circle cx="16" cy="8" r="2.5" /><circle cx="8" cy="16" r="2.5" /></>}
                      </svg>
                    </ControlButton>
                  )}
                </div>
              </div>

              {currentTab === 'music' && activeScore && (
                <SettingsPanel id="practice-settings" isOpen={isControlsExpanded}>
                  <ScoreSettings
                    view={scoreView}
                    transpose={scoreTranspose}
                    onTranspose={setScoreTranspose}
                    isSaving={isSavingScore}
                    onAdd={handleMusicXMLUpload}
                    onDownload={handleDownloadScore}
                    onRemove={handleRemoveMusicXML}
                    isGuest={isGuest}
                  />
                </SettingsPanel>
              )}

              {/* The settings: always there on a wide screen, called up on a phone */}
              {currentTab === 'text' && (
                <SettingsPanel id="practice-settings" isOpen={isControlsExpanded}>
                  <Stepper
                    label="Text size"
                    isPreviewed
                    value={fontSize}
                    isChanged={!autoFit}
                    canLess={fontSize > 8}
                    canMore={fontSize < 40}
                    onLess={() => { setAutoFit(false); setFontSize(Math.max(8, fontSize - 1)); track('text.font', 'smaller'); }}
                    onMore={() => { setAutoFit(false); setFontSize(Math.min(40, fontSize + 1)); track('text.font', 'larger'); }}
                    onReset={fitText}
                    resetHint="Fit the text to the screen"
                  />
                  <Stepper
                    label="Column width"
                    isPreviewed
                    value={columnWidth}
                    isChanged={!autoFit}
                    canLess={columnWidth > 80}
                    canMore={columnWidth < 900}
                    onLess={() => { setAutoFit(false); setColumnWidth(Math.max(80, columnWidth - 20)); track('text.width', 'narrower'); }}
                    onMore={() => { setAutoFit(false); setColumnWidth(Math.min(900, columnWidth + 20)); track('text.width', 'wider'); }}
                    onReset={fitText}
                    resetHint="Fit the text to the screen"
                  />
                  <Stepper
                    label="First words kept"
                    isPreviewed
                    value={anchorWords}
                    isChanged={anchorWords !== 2}
                    canLess={anchorWords > 0}
                    canMore={anchorWords < 5}
                    onLess={() => setAnchorWords(Math.max(0, anchorWords - 1))}
                    onMore={() => setAnchorWords(Math.min(5, anchorWords + 1))}
                    onReset={() => setAnchorWords(2)}
                    resetHint="Back to two words"
                  />
                  {/* Only a song with chords has a key to shift */}
                  {processedText.hasChords && (
                    <Stepper
                      label="Move the chords"
                      value={formatSteps(transpose)}
                      isChanged={transpose !== 0}
                      canLess={transpose > -11}
                      canMore={transpose < 11}
                      onLess={() => { setTranspose(Math.max(-11, transpose - 1)); track('text.transpose', 'down'); }}
                      onMore={() => { setTranspose(Math.min(11, transpose + 1)); track('text.transpose', 'up'); }}
                      onReset={() => { setTranspose(0); track('text.transpose', 'reset'); }}
                      resetHint="Back to the written key"
                    />
                  )}

                  {isAutoAdvancing && !isTrackTimed && (
                    <Stepper
                      label="Scroll speed"
                      value={autoScrollSpeed}
                      isChanged={autoScrollSpeed !== 5}
                      canLess={autoScrollSpeed > 1}
                      canMore={autoScrollSpeed < 10}
                      onLess={() => setAutoScrollSpeed(Math.max(1, autoScrollSpeed - 1))}
                      onMore={() => setAutoScrollSpeed(Math.min(10, autoScrollSpeed + 1))}
                      onReset={() => setAutoScrollSpeed(5)}
                    />
                  )}

                  {isTrackTimed && !isTeaching && (
                    <Field label="Auto-scroll timing" wide>
                      <div className="ctl-line">
                        <span className="ctl-note">
                          {isAutoAdvancing && !hasOverflow ? 'The whole song fits' : {
                            taught: timingIsLocal ? 'Your timing, on this device' : 'Your timing',
                            singing: 'Follows the singing',
                            start: `Starts at ${formatClock(wordsStart)}`,
                            track: 'Steady, start to end'
                          }[pacedBy]}
                        </span>
                        {pacedBy === 'start' && (
                          <ControlButton onClick={() => { setWordsStart(null); track('text.wordsStart', 'clear'); }}>Reset</ControlButton>
                        )}
                        {pacedBy === 'taught' && <ControlButton onClick={forgetTeaching}>Reset</ControlButton>}
                        <ControlButton
                          onClick={() => { setAutoScrollChoice(true); setIsTeaching(true); setIsControlsExpanded(false); }}
                          title="Show the words how to move by hand while the song plays"
                        >
                          Adjust
                        </ControlButton>
                      </div>
                    </Field>
                  )}

                  <Field label="Metronome" wide>
                    <div className="ctl-line">
                      <ControlButton isOn={isMetronomeActive} onClick={() => { setIsMetronomeActive(prev => !prev); track('metronome', isMetronomeActive ? 'off' : 'on'); }} aria-label="Metronome">
                        {isMetronomeActive ? 'On' : 'Off'}
                      </ControlButton>
                      <input
                        className="ctl-number"
                        type="number"
                        inputMode="numeric"
                        aria-label="Beats a minute"
                        key={`bpm-${metronomeBPM}`}
                        defaultValue={metronomeBPM}
                        min="20"
                        max="250"
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        onBlur={(e) => setMetronomeBPM(Math.max(20, Math.min(250, parseInt(e.target.value) || metronomeBPM)))}
                      />
                      <span className="ctl-note" style={{ flex: '0 0 auto' }}>beats a minute,</span>
                      <input
                        className="ctl-number"
                        style={{ width: 48 }}
                        type="number"
                        inputMode="numeric"
                        aria-label="Beats in a bar"
                        key={`meter-${metronomeMeter}`}
                        defaultValue={metronomeMeter}
                        min="1"
                        max="12"
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        onBlur={(e) => setMetronomeMeter(Math.max(1, Math.min(12, parseInt(e.target.value) || metronomeMeter)))}
                      />
                      <span className="ctl-note" style={{ flex: '0 0 auto' }}>in a bar</span>
                    </div>
                  </Field>

                  {textData && (
                    <div className="ctl-field is-wide phone-only">
                      <ControlButton onClick={printCard} style={{ flex: '0 0 44px' }}>Print a small card (A5)</ControlButton>
                    </div>
                  )}
                  <AppearanceField />
                </SettingsPanel>
              )}
            </div>

            {/* How far through the words we are */}
            {isAutoAdvancing && currentTab === 'text' && (
              <div style={{ height: 3, flexShrink: 0, background: 'var(--gray-a4)' }}>
                <div
                  ref={progressBarRef}
                  style={{ width: '0%', height: '100%', background: 'var(--accent-9)' }}
                />
              </div>
            )}

            {/* Main Content Area */}
            <div className="flex-1 flex overflow-hidden">
              <div className="flex-1 flex flex-col overflow-hidden">
                <style>{`
                  /* The words and the mixer share a row on a desktop, so the
                     mixer sits beside the song rather than on top of the
                     transport. A narrow screen has no width to give away, so
                     there they stack as before. */
                  .practice-body { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; overflow: hidden; }
                  @media (min-width: 768px) { .practice-body { flex-direction: row; } }
                `}</style>
                <div className="practice-body">
                {/* Text Display */}
                <div className={`flex-1 min-w-0 overflow-hidden relative transition-colors ${isDarkMode ? 'bg-gray-900' : 'bg-gray-50'
                  }`}>

                  {/* Text Tab Content */}
                  {currentTab === 'text' && (
                    <>
                    {isTeaching && (
                      <div style={{ position: 'absolute', top: 12, left: 12, right: 12, zIndex: 5, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
                        <div className="ctl-line" style={{ pointerEvents: 'auto', padding: '6px 6px 6px 16px', borderRadius: 16, background: 'var(--color-panel-solid)', border: '1px solid var(--gray-a5)', boxShadow: '0 8px 24px rgba(0,0,0,0.25)' }}>
                          <span className="ctl-note">Play the song. Hold the words to make them wait, push them to catch up.</span>
                          <ControlButton isOn onClick={finishTeaching}>Done</ControlButton>
                        </div>
                      </div>
                    )}
                    {/* A song with no vocal track to read: one tap says when the
                        words begin, and the page waits for it from then on */}
                    {isAutoAdvancing && isTrackTimed && pacedBy === 'track' && isSongPlaying && !isTeaching && (
                      <Button
                        size="3"
                        radius="full"
                        onClick={() => {
                          setWordsStart(Math.max(0, engine.currentTime));
                          track('text.wordsStart', 'set');
                        }}
                        style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 5, boxShadow: '0 2px 10px rgba(0,0,0,0.18)' }}
                      >
                        Words start here
                      </Button>
                    )}
                    <style>{`
                      /* One chord over the words it belongs to, wrapping as a unit */
                      .chord-word { display: inline-block; vertical-align: bottom; white-space: pre; }
                      .chord-cell { display: inline-block; vertical-align: bottom; white-space: pre; }
                      .chord-cell-chord { display: block; color: #3b82f6; font-weight: 400; line-height: 1.2; }
                      /* Keeps neighbouring chords apart */
                      .chord-cell-chord[data-named] { padding-right: 0.35em; }
                      .chord-cell-words { display: block; line-height: 1.35; }
                      /* A chord past the end of the words still needs a line to sit on */
                      .chord-cell-words:empty::after { content: "\\00a0"; }
                      [data-chord-row] { margin-bottom: 0.15em; }
                      /* Lines wrap inside their column rather than running off
                         the edge of it, which is what a narrow screen needs */
                      [data-lyric-group] { max-width: var(--column-max, none); }
                    `}</style>
                    <div
                      ref={scrollContainerRef}
                      onScroll={handleScroll}
                      onTouchStart={() => takeHold(true)}
                      onTouchEnd={(event) => { if (!event.touches.length) letGo(); }}
                      onTouchCancel={letGo}
                      onPointerDown={(event) => { startTeaching(event); startMouseDrag(event); }}
                      onPointerMove={(event) => { moveTeaching(event); moveMouseDrag(event); }}
                      onPointerUp={() => { endTeaching(); endMouseDrag(); }}
                      onPointerCancel={() => { endTeaching(); endMouseDrag(); }}
                      onPointerLeave={() => { endTeaching(); endMouseDrag(); }}
                      className={`h-full overflow-x-auto overflow-y-hidden ${isDarkMode ? 'dark-scrollbar' : ''}`}
                      style={{
                        WebkitOverflowScrolling: 'touch',
                        backgroundColor: 'var(--gray-1)',
                        padding: '2rem',
                        // On a phone the first column starts a little further
                        // in, so it is still on screen a while after the
                        // singing starts and the page begins to move
                        paddingLeft: screenKind === 'phone' ? 'calc(2rem + 1cm)' : '2rem',
                        paddingBottom: '2rem',
                        userSelect: isTeaching || canScrub ? 'none' : undefined,
                        touchAction: isTeaching ? 'none' : 'pan-x',
                        overscrollBehaviorX: 'contain',
                        cursor: isTeaching ? 'grab' : (canScrub ? 'ew-resize' : 'default')
                      }}>
                      <div
                        ref={columnHostRef}
                        className={`transition-colors ${isDarkMode ? 'text-white' : 'text-black'}`}
                        style={{
                          '--column-max': `${columnWidth}px`,
                          columnWidth: `${columnWidth}px`,
                          columnGap: '3rem',
                          columnRule: '1px solid var(--gray-a5)',
                          columnFill: 'auto',
                          width: 'max-content',
                          minWidth: '100%',
                          height: 'calc(100% - 20px)',
                          paddingBottom: '20px'
                        }}>
                        {/* Song info header */}
                        {textData && (textData.title || textData.artist) && (
                          <div ref={headerRef} style={{
                            maxWidth: 'var(--column-max, none)',
                            marginBottom: '2rem',
                            paddingBottom: '1rem',
                            borderBottom: '1px solid var(--gray-a5)',
                            breakInside: 'avoid'
                          }}>
                            {textData.title && (
                              <div style={{ fontSize: screenKind === 'phone' ? '1.1em' : '1.5em', lineHeight: 1.3, fontWeight: '500', marginBottom: '0.25rem' }}>
                                {textData.title}
                              </div>
                            )}
                            {textData.artist && (
                              <div style={{
                                fontSize: '1.1em',
                                fontWeight: '300',
                                color: isDarkMode ? '#9ca3af' : '#6b7280',
                                marginBottom: '0.5rem'
                              }}>
                                {textData.artist}
                              </div>
                            )}
                            {/* External Links */}
                            <div className="flex gap-2 mt-3" style={{ flexWrap: 'wrap' }}>
                              {/* Ultimate Guitar Button */}
                              {textData.ultimateGuitarUrl && (
                              <a
                                href={textData.ultimateGuitarUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`no-underline px-2 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg border-[1.5px] transition-all shadow-sm whitespace-nowrap ${(isDarkMode ? 'bg-blue-600 text-white border-blue-500 hover:bg-blue-500 hover:shadow-md' : 'bg-black text-white border-black hover:bg-gray-800 hover:shadow-md')}`}
                                style={{ textDecoration: 'none' }}
                              >
                                <span className="hidden sm:inline">Ultimate Guitar</span>
                                <span className="sm:hidden">UG</span>
                              </a>
                              )}
                              {/* Soundslice Button */}
                              {textData.soundsliceUrl && (
                              <a
                                href={textData.soundsliceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`no-underline px-2 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg border-[1.5px] transition-all shadow-sm whitespace-nowrap ${(isDarkMode ? 'bg-blue-600 text-white border-blue-500 hover:bg-blue-500 hover:shadow-md' : 'bg-black text-white border-black hover:bg-gray-800 hover:shadow-md')}`}
                                style={{ textDecoration: 'none' }}
                              >
                                <span className="hidden sm:inline">Soundslice</span>
                                <span className="sm:hidden">SS</span>
                              </a>
                              )}
                              <button
                                type="button"
                                onClick={() => { setIsOriginsOpen(true); track('origins', 'open'); }}
                                className={`px-2 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg border-[1.5px] transition-all shadow-sm whitespace-nowrap ${isDarkMode ? 'bg-blue-600 text-white border-blue-500 hover:bg-blue-500 hover:shadow-md' : 'bg-black text-white border-black hover:bg-gray-800 hover:shadow-md'}`}
                              >
                                Origins
                              </button>
                            </div>
                          </div>
                        )}
                        <div ref={textHostRef} style={{
                          fontFamily: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif',
                          fontSize: `${fontSize}px`,
                          lineHeight: '1.3',
                          margin: 0,
                          fontWeight: '600',
                          whiteSpace: 'pre-wrap'
                        }}>
                          {processedText.isHtml ? (
                            <div dangerouslySetInnerHTML={{ __html: processedText.content }} />
                          ) : (
                            processedText.content
                          )}
                        </div>

                      </div>
                    </div>
                    </>
                  )}

                  {/* Music Tab Content */}
                  {currentTab === 'music' && (
                    <ScorePage
                      view={scoreView}
                      scrollerRef={scoreView.scrollerRef}
                      sheetRef={scoreView.sheetRef}
                      error={scoreView.error}
                      onPress={scoreView.goToPoint}
                      title={textData?.title}
                      artist={textData?.artist}
                      about={about}
                      lesson={{ ...lesson, start: startLesson }}
                      song={{ ...textData, status }}
                      onStatus={isGuest ? undefined : saveStatus}
                      scores={versions}
                      isGuest={isGuest}
                      onOrigins={() => setIsOriginsOpen(true)}
                      onCompare={comparable.length > 1 ? () => { scoreView.pause(); setIsCompareOpen(true); track('compare', 'open'); } : undefined}
                      onVote={() => { saveVersionNotes(withVote(versionNotes, activeScore.id, voter)); track('music.version', 'vote'); }}
                      onDescribe={(words) => saveVersionNotes({ ...versionNotes, [activeScore.id]: { ...versionNotes[activeScore.id], ...words } })}
                      activeScore={activeScore}
                      onChoose={(id) => { setActiveScoreId(id); track('music.score', 'switch'); }}
                      isSaving={isSavingScore}
                      onAdd={handleMusicXMLUpload}
                    />
                  )}
                </div>

                {/* Stems: mounted at all times so audio survives, shown on demand */}
                <StemPlayerWrapper
                  stems={stems}
                  setStems={setStems}
                  textId={textData?.id}
                  youtubeUrl={textData?.youtubeUrl || ''}
                  isDarkMode={isDarkMode}
                  isVisible={isStemPlayerVisible && currentTab === 'text'}
                  onStemsUpdate={onTextDataUpdate}
                  engine={engine}
                />
                </div>

                {isCompareOpen && comparable.length > 1 && (
                  <CompareSheet options={comparable} startId={activeScore?.id} onClose={() => setIsCompareOpen(false)} onAdd={isGuest ? undefined : handleMusicXMLUpload} isSaving={isSavingScore} />
                )}
                {currentTab === 'music' && activeScore && lesson.isOn && (
                  <LessonBar lesson={lesson} onCanPlay={isGuest ? undefined : () => saveStatus(textData, 'learned')} />
                )}
                {playlist?.isOn && !(lesson.isOn && currentTab === 'music') && (
                  <PlaylistBar playlist={playlist} hasRounds={currentTab === 'music'} isPlaying={isSongPlaying || scoreView.isPlaying} />
                )}
                {currentTab === 'music' && activeScore && <ScoreTransport view={scoreView} playlist={playlist} />}

                {/* Backing track transport: waveform, A-B loop, speed and pitch.
                    It belongs to the words; out of sight it keeps its place */}
                <div style={{ display: currentTab === 'text' ? undefined : 'none', flexShrink: 0 }}>
                <SongPlayer
                  songId={textData?.id}
                  stems={stems}
                  isDarkMode={isDarkMode}
                  isYielding={isControlsExpanded && screenKind === 'phone'}
                  onReclaim={() => setIsControlsExpanded(false)}
                  isStemsPanelOpen={isStemPlayerVisible}
                  onToggleStemsPanel={() => { setIsStemPlayerVisible(!isStemPlayerVisible); track('stems.panel', isStemPlayerVisible ? 'close' : 'open'); }}
                  onEngineReady={handleEngineReady}
                  playlist={playlist}
                  onEnd={() => playlist?.step(1, true)}
                  onFail={() => missRef.current?.()}
                  bpm={metronomeBPM}
                  meter={metronomeMeter}
                />
                </div>
              </div>
            </div>
          </div>
      </div>
    </div>
  );
}
