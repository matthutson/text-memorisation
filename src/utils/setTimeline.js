// Several tunes as one, so that a set can be played through without a break.
//
// Each tune is counted in its own way on paper: a jig in dotted crotchets, a
// reel in two or in four. Here they are all counted in the beat a foot taps, so
// that it stays the same from one tune into the next.

const TINY = 0.02;

/** How long the tapped beat is, in quarter notes, and how many make a bar */
export const pulseOf = (signature) => {
  const { Numerator: top = 4, Denominator: bottom = 4 } = signature || {};
  const bar = (4 * top) / bottom;
  let pulse = 4 / bottom;
  if (bottom === 8 && top % 3 === 0) pulse = 1.5;
  else if (top === 4 && bottom === 4) pulse = 2;
  return { pulse, perBar: Math.max(1, Math.round(bar / pulse)) };
};

/** A tune's timeline counted in tapped beats */
export function inPulses(timeline, { pulse, perBar }) {
  const steps = timeline.steps.map(step => ({ ...step, at: step.at / pulse, notes: step.notes.map(note => ({ ...note, length: note.length / pulse })) }));
  const bars = timeline.bars.map(bar => ({ ...bar, start: bar.start / pulse, length: bar.length / pulse }));
  // Clicks closer together than that are left out, counting from the first of each bar
  const beats = timeline.beats.map(beat => ({ ...beat, at: beat.at / pulse, length: 1 }));
  const firsts = beats.filter(beat => beat.isFirst).map(beat => beat.at);
  const kept = beats.filter(beat => {
    const first = firsts.findLast(at => at <= beat.at + TINY) ?? firsts[0] ?? 0;
    const away = Math.abs(beat.at - first);
    return Math.abs(away - Math.round(away)) < TINY;
  });
  return { steps, bars, beats: kept, firsts, length: timeline.length / pulse, perBar };
}

/**
 * Every tune in turn, each as many times as it is played:
 *  { steps, bars, beats, length, changes }
 * where each step and bar says which `part` it is in, and `changes` has the last
 * four bars of each tune with the first four of the next.
 */
export function joinTunes(tunes, rounds) {
  const joined = { steps: [], bars: [], beats: [], length: 0, changes: [] };
  const order = tunes.flatMap((tune, part) => Array.from({ length: rounds }, () => ({ tune, part })));
  let start = 0;
  let before = null;

  order.forEach(({ tune, part }) => {
    if (before) {
      // From the first beat of the last bar to the first beat of this tune is a
      // whole bar, upbeat and all. Written tunes don't always leave it so.
      const last = before.start + (before.tune.firsts.at(-1) ?? 0);
      const over = start - last + (tune.firsts[0] ?? 0) - before.tune.perBar;
      const lastNote = joined.steps.findLast(step => step.notes.length);
      if (over > TINY && lastNote && (over <= 0.5 + TINY || lastNote.at < start - over - 0.1)) {
        // Players let go of the end early to get the next tune's upbeat in
        start -= over;
        const end = start;
        joined.steps = joined.steps.filter(step => step.at < end - TINY)
          .map(step => ({ ...step, notes: step.notes.map(note => ({ ...note, length: Math.min(note.length, end - step.at) })) }));
        joined.beats = joined.beats.filter(beat => beat.at < start - TINY);
      } else if (over > TINY) start += Math.ceil(over - TINY) - over;
      else start -= over; // short of a bar, so it is waited out
      // The foot goes on tapping through any wait
      const next = start + (tune.beats[0]?.at ?? 0);
      for (let at = (joined.beats.at(-1)?.at ?? next) + 1; at < next - 0.5; at += 1) joined.beats.push({ at, isFirst: false, length: 1 });
    }
    const shift = start;
    joined.steps.push(...tune.steps.map(step => ({ ...step, at: step.at + shift, part })));
    joined.bars.push(...tune.bars.map(bar => ({ ...bar, start: bar.start + shift, part })));
    joined.beats.push(...tune.beats.map(beat => ({ ...beat, at: beat.at + shift })));
    if (before && before.part !== part) {
      const leaving = before.tune.firsts;
      joined.changes.push({
        start: before.start + (leaving.at(-4) ?? 0),
        end: shift + (tune.firsts[4] ?? tune.length)
      });
    }
    before = { tune, part, start: shift };
    start = shift + tune.length;
  });
  joined.length = start;
  return joined;
}
