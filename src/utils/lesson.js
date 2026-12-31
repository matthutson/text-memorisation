// The way people learn a tune from each other: a short bit, over and over, then
// the next bit, then the two joined up, until it's all there. The notes are
// never made simpler. Only the speed and how much is asked at once change.

const REPEAT_START = 0; // the score library's numbers for its repeat marks
const REPEAT_END = 2;
const DOUBLE_LINE = 1;
const TINY = 0.01;

/**
 * The tune cut into parts, and each part into short phrases, by the bars on the page:
 *  [{ part, bit, from, to, sameAs, startsOn, endsOn }], `sameAs` being an earlier phrase with the same notes
 */
export function splitPhrases(timeline, measures) {
  // Each bar of the page the first time it is played
  const seen = new Map();
  timeline.bars.forEach(bar => { if (!seen.has(bar.index)) seen.set(bar.index, bar); });
  const bars = [...seen.values()].sort((a, b) => a.index - b.index);
  if (!bars.length) return [];
  const lengths = bars.map(bar => bar.length).sort((a, b) => a - b);
  const full = lengths[lengths.length >> 1];
  const isWhole = (bar) => bar.length > full * 0.6; // the rest are upbeats

  // Where the page says a part ends
  const has = (list, type) => (list || []).some(mark => mark.type === type);
  const sections = [[]];
  bars.forEach((bar, i) => {
    const measure = measures[bar.index];
    if (i && has(measure.FirstRepetitionInstructions, REPEAT_START) && sections.at(-1).length) sections.push([]);
    sections.at(-1).push(bar);
    if (i < bars.length - 1 && (has(measure.LastRepetitionInstructions, REPEAT_END) || measure.endingBarStyleEnum === DOUBLE_LINE)) sections.push([]);
  });

  const total = bars.filter(isWhole).length;
  const size = total > 40 ? 4 : 2;
  const cut = (list, count) => {
    const pieces = [];
    let whole = Infinity;
    for (const bar of list) {
      // An upbeat goes with what it leads to
      if (whole >= count) { pieces.push([]); whole = 0; }
      pieces.at(-1).push(bar);
      if (isWhole(bar)) whole++;
    }
    // A bar or two left over belongs with what came before
    while (pieces.length > 1 && pieces.at(-1).filter(isWhole).length < count / 2 + TINY) pieces.at(-2).push(...pieces.pop());
    return pieces;
  };
  // Second endings and stray bars are not parts of their own
  const parts = sections.reduce((kept, list, i) => {
    const count = list.filter(isWhole).length;
    // An upbeat on its own, before a repeat sign, leads into the part after it
    if (i < sections.length - 1 && (!count || (!kept.length && count < size))) sections[i + 1].unshift(...list);
    else if (kept.length && count < size) kept.at(-1).push(...list);
    else kept.push([...list]);
    return kept;
  }, []).flatMap(list => cut(list, size * 4));

  const notesOf = (piece) => piece.map(bar => timeline.steps
    .filter(step => step.at >= bar.start - TINY && step.at < bar.start + bar.length - TINY)
    .map(step => `${(step.at - bar.start).toFixed(2)}:${step.notes.filter(note => !note.isGrace).map(note => note.midi).join('+')}`)
    .join(' ')).join('|');
  const known = new Map();
  return parts.flatMap((list, part) => cut(list, size).map((piece, i) => {
    const phrase = { part, bit: i + 1, from: piece[0].index, to: piece.at(-1).index, sameAs: null };
    const topNote = (step) => (step ? noteName(Math.max(...step.notes.filter(note => !note.isGrace).map(note => note.midi))) : '');
    const sounds = (step) => step.notes.some(note => !note.isGrace);
    const end = piece.at(-1).start + piece.at(-1).length;
    phrase.startsOn = topNote(timeline.steps.find(step => step.at >= piece[0].start - TINY && sounds(step)));
    phrase.endsOn = topNote(timeline.steps.findLast(step => step.at < end - TINY && sounds(step)));
    const notes = notesOf(piece);
    if (known.has(notes)) phrase.sameAs = known.get(notes);
    else known.set(notes, phrase);
    return phrase;
  }));
}

const noteName = (midi) => ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'][midi % 12];

export const partName = (part) => (part < 26 ? `Part ${String.fromCharCode(65 + part)}` : `Part ${part + 1}`);
const inWords = (part) => partName(part).replace('P', 'p');

/** "Bars 1–2", by the numbers printed on the page. An upbeat has none of its own. */
export const barsLabel = ({ from, to }, bars) => {
  const numbers = bars.filter(bar => bar.index >= from && bar.index <= to).map(bar => bar.number).filter(number => number > 0);
  if (!numbers.length) return 'The upbeat';
  const last = numbers.at(-1);
  return numbers[0] === last ? `Bar ${last}` : `Bars ${numbers[0]}–${last}`;
};

/**
 * What to do, in order: [{ title, note, range, rate, isByHeart }]
 * No rate means the learner's own pace. No range means the whole tune.
 */
export function planLesson(phrases) {
  const steps = [];
  const parts = [...new Set(phrases.map(phrase => phrase.part))];
  for (const part of parts) {
    const bits = phrases.filter(phrase => phrase.part === part);
    const name = parts.length > 1 ? partName(part) : 'The tune';
    bits.forEach((phrase, i) => {
      const isRepeat = Boolean(phrase.sameAs);
      if (!isRepeat) {
        steps.push({
          title: bits.length > 1 ? `${name}, bit ${phrase.bit}` : name,
          note: steps.length ? 'Listen first, then play along.' : 'It goes round and round. Listen as long as you like, then play along.',
          range: { from: phrase.from, to: phrase.to }
        });
      }
      if (i > 0) {
        const isAll = i === bits.length - 1;
        steps.push({
          title: isAll ? `All of ${name === 'The tune' ? 'it' : name.toLowerCase().replace(/ (.+)$/, (_, letter) => ` ${letter.toUpperCase()}`)}` : `${name}, bits 1 ${phrase.bit === 2 ? 'and' : 'to'} ${phrase.bit}`,
          note: isRepeat
            ? `You already know bit ${phrase.bit}. It’s the same as ${phrase.sameAs.part === part ? '' : `${partName(phrase.sameAs.part).replace('P', 'p')}, `}bit ${phrase.sameAs.bit}.`
            : 'The join is usually the hard part. It’s worth going over on its own.',
          range: { from: bits[0].from, to: phrase.to }
        });
      }
    });
  }
  if (parts.length > 1) steps.push({ title: 'The whole tune, slowly', note: 'All the parts, one after another.', range: null });
  steps.push(
    { title: 'A little faster', note: 'Three quarters of full speed. Go back a step whenever you want to.', range: null, rate: 0.75 },
    { title: 'Nearly there', note: 'If one spot trips you, slow down and mend just that.', range: null, rate: 0.9 },
    { title: 'Full speed', note: 'Keep it easy. Loose hands are quick hands.', range: null, rate: 1 },
    { title: 'Without looking', note: 'Try it from memory. Look whenever you need to.', range: null, isByHeart: true }
  );
  return steps;
}

/**
 * The way folk music has mostly been passed on: somebody plays a bit and you
 * play it back. The page stays covered, and there's a gap each time to answer in.
 * Each step says which part it belongs to, or none for the whole tune.
 */
export function planByEar(phrases) {
  const parts = [...new Set(phrases.map(phrase => phrase.part))];
  const steps = parts.flatMap((part) => {
    const bits = phrases.filter(phrase => phrase.part === part);
    const name = parts.length > 1 ? `${partName(part)}, bit` : 'Bit';
    const list = bits.filter(phrase => !phrase.sameAs).map((phrase) => {
      const isLast = phrase === bits.at(-1) && bits.length > 1;
      const hint = phrase === phrases[0] ? 'Listen as long as you like. Hum it, then find it in the gap.'
        : phrase.bit === 1 ? 'A new idea. Listen for how it differs from the part before.'
        : isLast ? `This one brings it home, to ${phrase.endsOn}.`
        : phrase.bit === 2 ? 'Listen for how this answers the bit before it.'
        : 'Listen for anything you’ve met already.';
      return { title: `${name} ${phrase.bit}`, note: `${hint} It starts on ${phrase.startsOn}.`, part, range: { from: phrase.from, to: phrase.to }, isByEar: true, hasGap: true };
    });
    if (parts.length > 1 && bits.length > 1) {
      const twin = bits.find(phrase => phrase.sameAs);
      const again = twin && `Bit ${twin.bit} is ${twin.sameAs.part === part ? '' : `${inWords(twin.sameAs.part)}, `}bit ${twin.sameAs.bit} again, so you know it already. `;
      list.push({ title: `All of ${inWords(part)}`, note: `${again || ''}Join in, and listen for how one bit leads to the next.`, part, range: { from: bits[0].from, to: bits.at(-1).to }, isByEar: true });
    }
    return list;
  });
  return [...steps, { title: 'The whole tune', note: 'You’ve heard every bit of it now. Join in wherever you can.', part: null, range: null, isByEar: true }];
}

export const SLOW = 0.6;

const KEY = 'lessons';
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};
/** Where somebody got to with a tune: { step, pace } */
export const loadLesson = (scoreId) => load()[scoreId] || null;
export const saveLesson = (scoreId, lesson) => localStorage.setItem(KEY, JSON.stringify({ ...load(), [scoreId]: lesson }));
