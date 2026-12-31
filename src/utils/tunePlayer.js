import { OPEN_G } from './fiddle';

//
// Plays a tune with the metronome, and round and round any stretch of it.
//
// Both come off one timeline, laid out once from the score with its repeats
// written out, and everything is handed to the sound card a moment ahead with
// the exact time it is due. So the click stays with the tune, and the end of a
// loop runs into its start without a gap.
//
// Positions are in quarter notes from the start of the tune as it is played.
//

const LOOK_AHEAD = 0.22;       // seconds of music handed over at a time
const LOOK_AHEAD_HIDDEN = 1.5; // a page out of sight only gets to run once a second
const EVERY = 25;              // milliseconds between looks
const GRACE = 0.07;            // seconds a grace note takes
const GRACES = 0.13;           // and the most that a run of them takes
const TINY = 1e-6;

// The score counts from an octave under MIDI
const SCORE_TO_MIDI = 12;
// The score library's numbers for its repeat marks
const MARK = { repeatStart: 0, repeatEnd: 2, ending: 3 };

const quarters = (fraction) => fraction.RealValue * 4;

/** How far apart the clicks come: jigs beat in threes, cut time in halves */
const beatOf = (signature) => {
  if (!signature?.Denominator) return 1;
  const { Numerator: top, Denominator: bottom } = signature;
  return bottom === 8 && top > 3 && top % 3 === 0 ? 1.5 : 4 / bottom;
};

/** Where the walker is now, kept to put the playhead back there later */
const snapshot = (walker) => {
  const copy = Object.assign(Object.create(Object.getPrototypeOf(walker)), walker);
  copy.currentVoiceEntries = [...(walker.CurrentVoiceEntries || [])];
  copy.currentTimeStamp = walker.currentTimeStamp.clone();
  return copy;
};

/**
 * The bars in the order they are played. The score library reads repeat signs
 * and first and second endings but does not follow them.
 */
export function playingOrder(measures) {
  const has = (list, type) => (list || []).some(mark => mark.type === type);
  const endingAt = (index) => (measures[index]?.FirstRepetitionInstructions || []).find(mark => mark.type === MARK.ending)?.endingIndices;
  const order = [];
  let from = 0; // where the next repeat sign goes back to
  let pass = 1;
  for (let i = 0; i < measures.length && order.length < 5000;) {
    if (has(measures[i].FirstRepetitionInstructions, MARK.repeatStart) && i !== from) { from = i; pass = 1; }
    const ending = endingAt(i);
    if (ending?.length && !ending.includes(pass)) {
      // Another time's ending: on to the end of it
      while (i < measures.length - 1 && !has(measures[i].LastRepetitionInstructions, MARK.ending) && !has(measures[i].LastRepetitionInstructions, MARK.repeatEnd)) i++;
      i++;
      continue;
    }
    order.push(i);
    const isBack = has(measures[i].LastRepetitionInstructions, MARK.repeatEnd);
    if (isBack && (pass < 2 || endingAt(i + 1)?.includes(pass + 1))) {
      pass++;
      i = from;
      continue;
    }
    // Past the last time through, a sign further on comes back only to here
    if (isBack || (pass > 1 && has(measures[i].LastRepetitionInstructions, MARK.ending))) { from = i + 1; pass = 1; }
    i++;
  }
  return order;
}

/** What each step sounds: tied notes joined up, tab dropped, all of it in a fiddle's range */
function settleNotes(steps) {
  const slurs = new Set(); // those the bow is in the middle of
  // Tab under written notes only repeats them, so its notes are dropped one by
  // one: the two often share a voice, and dropping that would drop the tune
  const isTab = (note) => Boolean(note.ParentStaff?.isTab);
  const isTuneWritten = steps.some(step => step.entries.some(entry => entry.Notes.some(note => !isTab(note))));
  let lowest = Infinity;
  steps.forEach(step => {
    step.notes = step.entries.flatMap(entry => entry.Notes.flatMap(note => {
      if (note.isRest() || (isTuneWritten && isTab(note))) return [];
      const isJoined = slurs.size > 0;
      (note.NoteSlurs || []).forEach(slur => { slurs[slur.StartNote === note ? 'add' : 'delete'](slur); });
      const tie = note.NoteTie;
      if (tie && tie.StartNote !== note) return []; // still sounding
      const midi = note.halfTone + SCORE_TO_MIDI;
      lowest = Math.min(lowest, midi);
      return [{
        midi,
        length: quarters(tie ? tie.Duration : note.Length),
        isGrace: Boolean(entry.IsGrace),
        isJoined,
        isShort: (entry.Articulations || []).some(mark => [6, 7, 8].includes(mark.articulationEnum ?? mark)) // staccato and its kin
      }];
    }));
    delete step.entries;
  });
  // A part written for a low voice or a guitar goes up by whole octaves
  let shift = 0;
  while (lowest !== Infinity && lowest + shift < OPEN_G) shift += 12;
  steps.forEach(step => step.notes.forEach(note => { note.midi += shift; }));
}

/**
 * The upbeat of a part and the short bar at the end of the one before should
 * make a whole bar between them. Often they do not as written, and followed to
 * the letter the beat would trip there. Players hold or clip the last note
 * instead, and so does this: it says how much longer that bar has to be.
 */
const evenOut = (bars, isUpbeat, beatIn, fullLength, lastNoteAt) => {
  const main = bars.map((_, i) => i).filter(i => !isUpbeat[i]);
  main.forEach((i, k) => {
    // From this first beat to the next one, which may be the first of the tune again
    const isLast = k === main.length - 1;
    const after = isLast ? [...bars.slice(i + 1), ...bars.slice(0, main[0])] : bars.slice(i + 1, main[k + 1]);
    const span = after.reduce((sum, bar) => sum + bar.length, bars[i].length);
    const beat = beatIn(bars[i]);
    const over = span - Math.floor(span / beat + TINY) * beat;
    if (over < 0.01 || beat - over < 0.01) return;
    const isClipped = over < beat / 2 - TINY || (Math.abs(over - beat / 2) < TINY && span > fullLength(bars[i]));
    if (!isClipped) bars[i].length += beat - over;
    else if (lastNoteAt(bars[i]) < bars[i].length - over - 0.2) bars[i].length -= over;
    else if (after.length) bars[i].length += beat - over; // no room to clip it, so hold it
  });
};

/**
 * The tune as it is played:
 *  steps: { at, source, notes, iterator }, one for each place the playhead stands.
 *         `source` is where it is on the page, which a repeat comes back to
 *  bars:  { index, start, length }, once for every time a bar is played
 *  beats: { at, isFirst, length }
 */
export function layOut(osmd) {
  const measures = osmd.Sheet.SourceMeasures;
  // First as it is on the page, each bar once
  const page = measures.map(() => []);
  const walker = osmd.cursor.Iterator.clone();
  while (!walker.EndReached) {
    const index = walker.CurrentMeasureIndex;
    const source = quarters(walker.CurrentSourceTimestamp);
    page[index].push({
      offset: source - quarters(measures[index].AbsoluteTimestamp),
      source,
      entries: walker.CurrentVoiceEntries || [],
      iterator: snapshot(walker)
    });
    walker.moveToNextVisibleVoiceEntry(false);
  }
  settleNotes(page.flat());

  // Then as it is played
  const bars = playingOrder(measures).map(index => ({ index, length: quarters(measures[index].Duration) }));
  const fullLength = (bar) => {
    const signature = measures[bar.index].ActiveTimeSignature;
    return signature?.Denominator ? (4 * signature.Numerator) / signature.Denominator : bar.length;
  };
  const isShort = (bar) => Boolean(bar) && bar.length < fullLength(bar) - TINY;
  let isPartEnd = false; // the bar before was a short one with its upbeat still to come
  const isUpbeat = bars.map((bar, i) => {
    // A short bar is an upbeat, counted from its end, or the last of a part,
    // cut short to leave room for the upbeat that comes after it
    const isOne = isShort(bar) && (i === 0 || isPartEnd || (measures[bar.index].ImplicitMeasure && Boolean(bars[i + 1]) && !isShort(bars[i + 1])));
    isPartEnd = isShort(bar) && !isOne;
    return isOne;
  });
  const beatIn = (bar) => beatOf(measures[bar.index].ActiveTimeSignature);
  const written = bars.map(bar => bar.length);
  evenOut(bars, isUpbeat, beatIn, fullLength, bar => Math.max(0, ...page[bar.index].filter(step => step.notes.length).map(step => step.offset)));

  let start = 0;
  bars.forEach(bar => { bar.start = start; start += bar.length; });
  const steps = bars.flatMap((bar, i) => page[bar.index].map(step => {
    // The last note of a bar made longer or shorter goes with it
    const notes = bar.length === written[i] ? step.notes : step.notes.map(note => {
      const isLast = Math.abs(step.offset + note.length - written[i]) < 0.01;
      return { ...note, length: isLast ? bar.length - step.offset : Math.min(note.length, bar.length - step.offset) };
    });
    return { ...step, notes, at: bar.start + step.offset };
  }));

  const beats = [];
  bars.forEach((bar, i) => {
    const missing = isUpbeat[i] ? fullLength(bar) - bar.length : 0;
    const beat = beatIn(bar);
    for (let at = Math.ceil(missing / beat - TINY) * beat; at < missing + bar.length - TINY; at += beat) {
      beats.push({ at: bar.start + at - missing, isFirst: at < TINY, length: beat });
    }
  });

  // In the odd bar that is written too long, a click hard up against the first
  // of the next bar sounds like a stumble, so it is left out
  const clicks = beats.filter((beat, i) => beat.isFirst || !beats[i + 1] || beats[i + 1].at - beat.at >= beat.length / 2 - TINY);

  const end = bars[bars.length - 1];
  return { steps, bars, beats: clicks, length: end ? end.start + end.length : 0 };
}

export class TunePlayer {
  isPlaying = false;
  hasClick = false;
  hasGap = false; // whether to leave room after each time round the loop to play it back
  loop = null;   // { start, end } in quarter notes
  step = 0;      // where the playhead stands
  bar = null;    // the bar of the page being heard

  constructor({ audio, fiddle, timeline, bpm, onStep, onEnd, onTurn, onBar, goesAgain }) {
    Object.assign(this, { audio, fiddle, timeline, bpm, onStep, onEnd, onTurn, onBar, goesAgain });
  }

  // ---- What is heard when ----

  timeAt(position) { return this.origin.time + ((position - this.origin.position) * 60) / this.bpm; }

  beginAt(position, time) {
    this.origin = { position, time };
    this.reached = position; // everything before this has been handed over
    const from = (list) => { const i = list.findIndex(item => item.at >= position - TINY); return i < 0 ? list.length : i; };
    this.nextStep = from(this.timeline.steps);
    this.nextBeat = from(this.timeline.beats);
  }

  handOver = () => {
    const { steps, beats, length } = this.timeline;
    const now = this.audio.currentTime;
    const until = now + (document.hidden ? LOOK_AHEAD_HIDDEN : LOOK_AHEAD);
    while (this.endsAt === null) {
      const end = this.loop ? this.loop.end : length;
      const step = steps[this.nextStep];
      const beat = beats[this.nextBeat];
      const next = Math.min(step?.at ?? Infinity, beat?.at ?? Infinity, end);
      const time = this.timeAt(next);
      if (time > until) break;
      this.reached = next;
      if (next >= end - TINY) {
        if (this.loop) this.beginAt(this.loop.start, this.hasGap ? this.leaveGap(time) : this.comeRound(time));
        else if (this.goesAgain?.()) this.beginAt(0, this.comeRound(time)); // straight on, without losing the beat
        else this.endsAt = time;
        continue;
      }
      if (beat && beat.at <= next + TINY) {
        this.nextBeat++;
        if (this.hasClick) this.fiddle.click(time, beat.isFirst);
      }
      if (step && step.at <= next + TINY) {
        this.sound(step, time, end);
        this.shown.push({ time, index: this.nextStep });
        this.nextStep++;
      }
    }

    // Whose turn it is changes when it is heard to
    const isTheirs = Boolean(this.gap && now >= this.gap.from - 0.02 && now < this.gap.to - 0.05);
    if (isTheirs !== this.isTheirs) { this.isTheirs = isTheirs; this.onTurn?.(isTheirs); }

    // The playhead follows what is being heard, not what has been handed over
    let arrived = null;
    while (this.shown.length && this.shown[0].time <= now + 0.02) arrived = this.shown.shift();
    if (arrived) { this.step = arrived.index; this.onStep?.(this.step); }
    if (this.onBar) this.tellBar(now);
    if (this.endsAt !== null && now >= this.endsAt) {
      this.halt();
      this.fiddle.rest();
      this.step = 0;
      this.onEnd?.();
    }
  };

  /** Say which bar of the page is being heard, or in the gap, answered */
  tellBar(now) {
    const { steps, bars } = this.timeline;
    const at = this.isTheirs
      ? this.loop.start + Math.max(0, ((now + 0.02 - this.gap.begin) * this.bpm) / 60)
      : steps[this.step]?.at ?? 0;
    const bar = bars.findLast(item => item.start <= at + TINY)?.index ?? null;
    if (bar !== this.bar) { this.bar = bar; this.onBar(bar); }
  }

  /**
   * When the loop starts again after ending at `time`. The bars gone round may
   * not add up to whole beats, an upbeat being left out say, so the start waits
   * for the beat, and any click in the wait is made.
   */
  comeRound(time) {
    const { start, end } = this.loop || { start: 0, end: this.timeline.length };
    const inside = this.timeline.beats.filter(beat => beat.at >= start - TINY && beat.at < end - TINY);
    if (!inside.length) return time;
    const last = inside[inside.length - 1];
    const gap = end - last.at + inside[0].at - start;
    const whole = Math.ceil(gap / last.length - 0.01) * last.length;
    for (let at = last.at + last.length; at < last.at + whole - TINY; at += last.length) {
      if (this.hasClick && at >= end - TINY) this.fiddle.click(time + ((at - end) * 60) / this.bpm, false);
    }
    return time + (Math.max(0, whole - gap) * 60) / this.bpm;
  }

  /** The loop's length again with nothing in it but the metronome, and when that is over */
  leaveGap(time) {
    const from = this.comeRound(time);
    const { start, end } = this.loop;
    const perQuarter = 60 / this.bpm;
    if (this.hasClick) {
      this.timeline.beats.filter(beat => beat.at >= start - TINY && beat.at < end - TINY)
        .forEach(beat => this.fiddle.click(from + (beat.at - start) * perQuarter, beat.isFirst));
    }
    const to = from + (end - start) * perQuarter + from - time;
    this.gap = { from: time, begin: from, to };
    return to;
  }

  /** Grace notes come before the beat, out of the note before, so the note itself is on it */
  gracesOf(step) {
    const graces = (step?.notes || []).filter(note => note.isGrace);
    const each = Math.min(GRACE, GRACES / Math.max(1, graces.length));
    return { graces, each, seconds: graces.length * each };
  }

  sound(step, time, end) {
    const perQuarter = 60 / this.bpm;
    const { graces, each, seconds: before } = this.gracesOf(step);
    graces.forEach((note, i) => this.fiddle.play({ midi: note.midi, time: time - before + i * each, seconds: each, isJoined: i > 0 }));
    const next = this.timeline.steps[this.nextStep + 1];
    const taken = next && next.at < end ? this.gracesOf(next).seconds : 0;
    step.notes.forEach(note => {
      if (note.isGrace) return;
      const length = Math.min(note.length, end - step.at);
      const isCut = next && step.at + length > next.at - TINY;
      const seconds = length * perQuarter - (isCut ? taken : 0);
      if (seconds > 0.02) this.fiddle.play({ midi: note.midi, time, seconds, isJoined: note.isJoined || before > 0, isShort: note.isShort });
    });
  }

  halt() {
    clearInterval(this.timer);
    this.isPlaying = false;
    this.shown = [];
    this.endTurn();
    this.bar = null;
    this.onBar?.(null);
  }

  endTurn() {
    this.gap = null;
    if (this.isTheirs) { this.isTheirs = false; this.onTurn?.(false); }
  }

  // ---- What can be asked of it ----

  async play() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    await this.fiddle.wake();
    if (!this.isPlaying) return; // paused before it could start
    this.restart(this.placeToStart());
  }

  /** Where the playhead stands, or the start of the loop when it is outside it */
  placeToStart() {
    const at = this.timeline.steps[this.step]?.at ?? 0;
    const isInside = !this.loop || (at >= this.loop.start - TINY && at < this.loop.end - TINY);
    return isInside ? at : this.loop.start;
  }

  restart(position) {
    clearInterval(this.timer);
    this.fiddle.stop();
    this.shown = [];
    this.endTurn();
    this.endsAt = null;
    // Time for the bow to start, and for any grace notes before the first beat
    const first = this.timeline.steps.find(step => step.at >= position - TINY);
    this.beginAt(position, this.audio.currentTime + 0.07 + this.gracesOf(first).seconds);
    this.timer = setInterval(this.handOver, EVERY);
    this.handOver();
  }

  pause() {
    this.halt();
    this.fiddle.stop();
    this.fiddle.rest();
  }

  goTo(step) {
    this.step = step;
    if (this.isPlaying) this.restart(this.placeToStart());
  }

  setBpm(bpm) {
    // Carry on from what has been handed over, at the new speed
    if (this.isPlaying && this.origin) this.origin = { position: this.reached, time: this.timeAt(this.reached) };
    this.bpm = bpm;
  }

  /** The first step of the tune, or of the loop */
  firstStep() {
    if (!this.loop) return 0;
    return Math.max(0, this.timeline.steps.findIndex(step => step.at >= this.loop.start - TINY));
  }

  /** The step at a place on the page: the time through it that is in the loop, if there is one */
  stepAt(source) {
    const { steps } = this.timeline;
    const isThere = (step) => Math.abs(step.source - source) < 1e-3;
    if (!this.loop) return steps.findIndex(isThere);
    const inside = steps.findIndex(step => isThere(step) && step.at >= this.loop.start - TINY && step.at < this.loop.end - TINY);
    return inside < 0 ? this.firstStep() : inside;
  }

  /**
   * Go round the bars from one to another, with whatever repeats fall inside
   * them, or null not to. Bars either side of a repeat sign only run on into
   * each other the last time through, so that is the time that is used.
   */
  setLoop(range) {
    const { bars } = this.timeline;
    let found = null;
    bars.forEach((bar, first) => {
      if (!range || found?.isWhole || bar.index !== range.from) return;
      let last = first;
      let end = -1;
      for (; bars[last] && bars[last].index >= range.from && bars[last].index <= range.to; last++) {
        if (bars[last].index === range.to) end = last;
      }
      if (end >= 0) found = { first, last: end, isWhole: true };
      else if (!found) found = { first, last: last - 1 };
    });
    const start = found ? bars[found.first].start : 0;
    const end = found ? bars[found.last].start + bars[found.last].length : 0;
    this.loop = end - start > TINY ? { start, end } : null;
    if (!this.loop) return;
    if (!this.isPlaying || !this.origin) return;
    this.endsAt = null;
    if (this.reached < this.loop.start - TINY || this.reached >= this.loop.end - TINY) this.restart(this.loop.start);
  }
}
