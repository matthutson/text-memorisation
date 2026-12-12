// Transposing a MusicXML score by semitones: its notes, key signatures and
// chord symbols move, and any guitar tab is fingered afresh so every fret
// stays playable.

const STEP_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
const FLAT_NAMES = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
// Standard guitar tuning, string 1 (high E) to 6 (low E), as MIDI numbers
const STANDARD_TUNING = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
// Frets above this are left to tab that was already up there
const COMFORTABLE_FRET = 12;

const mod = (n, m) => ((n % m) + m) % m;
const child = (el, name) => el && Array.from(el.children).find(c => c.localName === name);
const text = (el, name) => child(el, name)?.textContent?.trim();

/** A key signature moved by semitones: the plainer of the two spellings, Db over C#, F# over Gb */
export const transposeFifths = (fifths, semitones) => {
  const moved = mod(fifths + 7 * semitones, 12);
  return moved > 6 ? moved - 12 : moved;
};

const setChild = (doc, el, name, value, before) => {
  let node = child(el, name);
  if (value === null) { node?.remove(); return; }
  if (!node) {
    node = doc.createElementNS(el.namespaceURI, name);
    const anchor = before && child(el, before);
    anchor ? el.insertBefore(node, anchor) : el.appendChild(node);
  }
  node.textContent = String(value);
};

// The spelling for a pitch class in a key that leans sharp or flat
const spell = (pc, flats) => (flats ? FLAT_NAMES : SHARP_NAMES)[mod(pc, 12)];

/** Move one <pitch> (or <root>/<bass>, with a prefix) by semitones, spelled for the key */
const movePitch = (doc, el, semitones, flats, prefix = '') => {
  const step = text(el, `${prefix}step`);
  if (!(step in STEP_PC)) return null;
  const alter = Number(text(el, `${prefix}alter`) || 0);
  const octave = text(el, 'octave');
  const midi = (octave !== undefined ? (Number(octave) + 1) * 12 : 0) + STEP_PC[step] + alter + semitones;
  const [newStep, newAlter] = spell(midi, flats);
  setChild(doc, el, `${prefix}step`, newStep);
  setChild(doc, el, `${prefix}alter`, newAlter || null, octave !== undefined ? 'octave' : null);
  if (octave !== undefined) {
    // B#3 and Cb4 aside, the octave follows the letter: C4 is MIDI 60
    const newOctave = Math.floor((midi - STEP_PC[newStep] - newAlter) / 12) - 1;
    setChild(doc, el, 'octave', newOctave);
  }
  return midi;
};

/** The tuning of a tab staff, from its staff-details, else standard tuning */
const tuningOf = (attributes) => {
  const details = attributes && child(attributes, 'staff-details');
  const lines = Number(text(details, 'staff-lines')) || 6;
  const tuning = {};
  Array.from(details?.children || []).filter(c => c.localName === 'staff-tuning').forEach(t => {
    const line = Number(t.getAttribute('line'));
    const step = text(t, 'tuning-step');
    const alter = Number(text(t, 'tuning-alter') || 0);
    const octave = Number(text(t, 'tuning-octave'));
    // Lines count up from the bottom; strings count down from the top
    tuning[lines - line + 1] = (octave + 1) * 12 + STEP_PC[step] + alter;
  });
  return Object.keys(tuning).length ? tuning : STANDARD_TUNING;
};

/**
 * Choose a string for a note: the one it was on if the fret there still makes
 * sense, else the nearest string where it sits low on the neck, avoiding
 * strings another note of the chord already holds.
 */
const chooseString = (midi, wasString, wasFret, tuning, taken) => {
  const options = Object.entries(tuning)
    .map(([string, open]) => ({ string: Number(string), fret: midi - open }))
    .filter(o => o.fret >= 0 && o.fret <= 20 && !taken.has(o.string));
  if (!options.length) return null;
  // Tab in open position stays there: an open string where there is one,
  // else the lowest fret, as a guitarist would finger it in the new key
  if (wasFret <= 4) {
    const open = options.filter(o => o.fret <= 4);
    if (open.length) {
      return open.sort((a, b) => (a.fret !== 0) - (b.fret !== 0) || a.fret - b.fret || Math.abs(a.string - wasString) - Math.abs(b.string - wasString))[0];
    }
  }
  const same = options.find(o => o.string === wasString);
  if (same && (same.fret <= COMFORTABLE_FRET || same.fret <= wasFret)) return same;
  return options.sort((a, b) => {
    const reach = (o) => (o.fret > COMFORTABLE_FRET ? 100 : 0) + Math.abs(o.fret - Math.min(wasFret, COMFORTABLE_FRET)) + Math.abs(o.string - wasString) * 0.5;
    return reach(a) - reach(b);
  })[0];
};

/** A MusicXML document (as text) moved by semitones; the same text when there is nothing to move */
export function transposeMusicXml(xml, semitones) {
  const shift = Math.round(Number(semitones) || 0);
  if (!shift) return xml;
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('This score could not be read as MusicXML');

  for (const part of Array.from(doc.getElementsByTagName('part'))) {
    let flats = false;
    let tuning = STANDARD_TUNING;
    let isTab = false;
    let chordStrings = new Set();

    for (const measure of Array.from(part.children).filter(c => c.localName === 'measure')) {
      for (const el of Array.from(measure.children)) {
        if (el.localName === 'attributes') {
          for (const key of Array.from(el.children).filter(c => c.localName === 'key')) {
            const fifths = Number(text(key, 'fifths'));
            if (Number.isFinite(fifths)) {
              const moved = transposeFifths(fifths, shift);
              setChild(doc, key, 'fifths', moved);
              flats = moved < 0;
            }
          }
          const clef = child(el, 'clef');
          if (child(el, 'staff-details') || text(clef, 'sign') === 'TAB') {
            isTab = true;
            tuning = tuningOf(el);
          }
        } else if (el.localName === 'harmony') {
          const root = child(el, 'root');
          if (root) movePitch(doc, root, shift, flats, 'root-');
          const bass = child(el, 'bass');
          if (bass) movePitch(doc, bass, shift, flats, 'bass-');
        } else if (el.localName === 'note') {
          const pitch = child(el, 'pitch');
          if (!pitch) continue;
          const midi = movePitch(doc, pitch, shift, flats);
          // The renderer works out accidentals from the key; old ones would lie
          child(el, 'accidental')?.remove();

          const technical = child(child(el, 'notations'), 'technical');
          const stringEl = child(technical, 'string');
          const fretEl = child(technical, 'fret');
          if (!stringEl || !fretEl || midi === null) continue;
          if (!child(el, 'chord')) chordStrings = new Set();
          const wasString = Number(stringEl.textContent);
          const wasFret = Number(fretEl.textContent);
          const tabTuning = isTab ? tuning : STANDARD_TUNING;
          // A notation staff for guitar is written an octave above the sound
          const sounding = isTab ? midi : midi - 12;
          const choice = chooseString(sounding, wasString, wasFret, tabTuning, chordStrings);
          if (choice) {
            stringEl.textContent = String(choice.string);
            fretEl.textContent = String(choice.fret);
            chordStrings.add(choice.string);
          }
        }
      }
    }
  }
  return new XMLSerializer().serializeToString(doc);
}

/**
 * The MusicXML text of a score: inline, or fetched from its address and,
 * for a compressed .mxl, unpacked.
 */
export async function scoreXml(score) {
  if (score.xml) return score.xml;
  const response = await fetch(score.url);
  if (!response.ok) throw new Error(`Could not load the score (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) return new TextDecoder().decode(bytes);

  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  const container = await zip.file('META-INF/container.xml')?.async('string');
  const rootPath = container?.match(/full-path="([^"]+)"/)?.[1];
  const entry = (rootPath && zip.file(rootPath))
    || Object.values(zip.files).find(f => !f.dir && !f.name.startsWith('META-INF') && /\.(xml|musicxml)$/i.test(f.name));
  if (!entry) throw new Error('No score inside this .mxl file');
  return entry.async('string');
}

/**
 * Save a score to the device as a .musicxml file, in the key it is shown in.
 */
export async function downloadScore(score, { title = '', transpose = 0 } = {}) {
  const xml = transposeMusicXml(await scoreXml(score), transpose);
  const base = (title || score.name || 'score').replace(/[\\/:*?"<>|]+/g, '').trim() || 'score';
  const same = (a, b) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
  const extra = score.name && score.name !== 'Score' && title && !same(score.name, title) ? ` - ${score.name}` : '';
  const blob = new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${base}${extra.replace(/[\\/:*?"<>|]+/g, '')}.musicxml`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
