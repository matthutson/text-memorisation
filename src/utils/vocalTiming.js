//
// The scroll, timed by the singing.
//
// Pacing the words by the length of the track moves the page from the first
// second, through the intro and every instrumental break, so on a phone the
// opening lines are half off the screen before anyone has sung them. Most
// songs here have a lead vocal split out on its own, and that track says
// exactly when there are words to read: the page waits while it is quiet and
// spreads its travel over the parts that are sung.
//
// What comes out is the same kind of anchors a hand teaches (see
// scrollTiming.js), so anything taught or bookmarked still wins.
//
import { roleFor } from './stemRoles';

const WINDOW = 0.05; // seconds of audio per loudness reading
const BRIDGE = 4; // a quiet stretch shorter than this is a breath, not a break
const SHORTEST = 0.4; // a sung stretch shorter than this is bleed or a click

/** The stem that carries the lead vocal, or null when the song has none */
export const leadVocalTrack = (tracks = []) => {
  const roles = tracks.map(track => roleFor(track).id);
  const lead = roles.indexOf('leadVocal');
  return lead >= 0 ? tracks[lead] : null;
};

const percentile = (sorted, share) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] : 0;

/**
 * The stretches of the song that are sung, as [{ start, end }] in seconds.
 * A split vocal is never quite silent, since the splitter lets some of the band
 * through, so "quiet" is judged against this track's own levels rather than a
 * fixed number.
 */
export const singingSpans = (buffer) => {
  if (!buffer?.length) return [];
  const rate = buffer.sampleRate;
  const size = Math.max(1, Math.floor(rate * WINDOW));
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  const count = Math.floor(buffer.length / size);
  if (!count) return [];

  // Loudness of each window, both channels together
  const levels = new Float32Array(count);
  for (let w = 0; w < count; w += 1) {
    let sum = 0;
    const from = w * size;
    // Every other sample is plenty to hear how loud a twentieth of a second is
    for (let i = from; i < from + size; i += 2) {
      for (let c = 0; c < channels.length; c += 1) sum += channels[c][i] * channels[c][i];
    }
    levels[w] = Math.sqrt(sum / ((size / 2) * channels.length));
  }

  const sorted = Array.from(levels).sort((a, b) => a - b);
  const floor = percentile(sorted, 0.1);
  const loud = percentile(sorted, 0.95);
  // A track with nothing in it, or nothing but bleed, has no singing to find
  if (loud < 0.01 || loud - floor < 0.005) return [];
  const threshold = floor + (loud - floor) * 0.15;

  const spans = [];
  let start = null;
  for (let w = 0; w <= count; w += 1) {
    const isSung = w < count && levels[w] >= threshold;
    if (isSung && start === null) start = w;
    if (!isSung && start !== null) {
      spans.push({ start: start * WINDOW, end: w * WINDOW });
      start = null;
    }
  }

  // Join stretches separated by a breath, then drop the stray blips
  const joined = [];
  spans.forEach(span => {
    const last = joined[joined.length - 1];
    if (last && span.start - last.end < BRIDGE) last.end = span.end;
    else joined.push({ ...span });
  });
  return joined.filter(span => span.end - span.start >= SHORTEST);
};

/**
 * Anchors that hold the page still through the intro and every break, and
 * share its travel out over the sung time. Before the first word the page
 * sits at the start; after the last it sits at the end.
 */
export const anchorsFromSinging = (spans) => {
  const total = spans.reduce((sum, span) => sum + (span.end - span.start), 0);
  if (!total) return [];
  const anchors = [];
  let sung = 0;
  spans.forEach(span => {
    anchors.push({ time: span.start, at: sung / total });
    sung += span.end - span.start;
    anchors.push({ time: span.end, at: sung / total });
  });
  return anchors;
};

// One reading per recording: it is the same every time the song is opened
const cache = new Map();

/** Anchors for a loaded engine, or null when no track is a lead vocal */
export const vocalAnchors = (engine) => {
  const track = leadVocalTrack(engine?.tracks);
  if (!track?.buffer) return null;
  if (cache.has(track.src)) return cache.get(track.src);
  const anchors = anchorsFromSinging(singingSpans(track.buffer));
  const result = anchors.length ? anchors : null;
  cache.set(track.src, result);
  return result;
};
