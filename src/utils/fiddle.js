// The fiddle that plays the tune: a real solo violin, recorded a few semitones
// apart (public/fiddle), warmed a little and put in a small room.

const SAMPLES = { G3: 55, A3: 57, C4: 60, E4: 64, G4: 67, A4: 69, C5: 72, E5: 76, G5: 79, A5: 81, C6: 84, E6: 88 };
// How far each recording is from true, in hundredths of a semitone
const OUT_OF_TUNE = { C4: -16, A4: 20, E5: 22, E6: 24, G4: 8, G5: 8 };

export const OPEN_G = 55; // the lowest note on a fiddle, as a MIDI number

// The browser allows few audio contexts, and unpacking the sound takes a
// moment, so there is one of each however many scores are opened
let context = null;
let sound = null;

export const audioContext = () => {
  context ||= new (window.AudioContext || window.webkitAudioContext)();
  return context;
};

/** Where the sound starts: packing it as an MP3 puts a little silence first */
const startOf = (buffer) => {
  const data = buffer.getChannelData(0);
  let at = 0;
  while (at < data.length && Math.abs(data[at]) < 0.01) at++;
  return at < data.length ? Math.max(0, at / buffer.sampleRate - 0.003) : 0;
};

/** The echo of a small room, made from fading noise */
const roomEcho = (audio) => {
  const seconds = 0.9;
  const buffer = audio.createBuffer(2, seconds * audio.sampleRate, audio.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side);
    let smooth = 0;
    for (let i = 0; i < data.length; i++) {
      // Softened as it goes, since a room swallows the high notes first
      smooth += (Math.random() * 2 - 1 - smooth) * 0.35;
      data[i] = smooth * (1 - i / data.length) ** 3;
    }
  }
  const echo = audio.createConvolver();
  echo.buffer = buffer;
  return echo;
};

/** Everything a note passes through on its way out */
const buildRoom = (audio) => {
  const input = audio.createGain();
  input.gain.value = 2.2;
  // The recordings are close to the bow; this takes the edge off them
  const edge = audio.createBiquadFilter();
  Object.assign(edge, { type: 'highshelf' });
  edge.frequency.value = 2600;
  edge.gain.value = -7;
  const top = audio.createBiquadFilter();
  Object.assign(top, { type: 'lowpass' });
  top.frequency.value = 6500;
  top.Q.value = 0.5;
  const wet = audio.createGain();
  wet.gain.value = 0.22;
  const level = audio.createDynamicsCompressor(); // keeps double stops from distorting
  level.threshold.value = -12;
  level.ratio.value = 4;
  const echo = roomEcho(audio);
  input.connect(edge).connect(top);
  top.connect(level);
  top.connect(echo).connect(wet).connect(level);
  level.connect(audio.destination);
  return input;
};

export const loadFiddle = () => {
  const audio = audioContext();
  sound ||= Promise.all(Object.entries(SAMPLES).map(async ([name, midi]) => {
    const response = await fetch(`/fiddle/${name}.mp3`);
    if (!response.ok) throw new Error(`The fiddle sound could not be fetched (${response.status})`);
    const packed = await response.arrayBuffer();
    const buffer = await new Promise((resolve, reject) => audio.decodeAudioData(packed, resolve, reject));
    return { midi: midi + (OUT_OF_TUNE[name] || 0) / 100, buffer, start: startOf(buffer) };
  })).then(samples => new Fiddle(audio, samples, buildRoom(audio))).catch(error => {
    sound = null; // so that it is asked for again next time
    throw error;
  });
  return sound;
};

class Fiddle {
  voices = new Set();

  constructor(audio, samples, output) {
    this.audio = audio;
    this.samples = samples;
    this.output = output;
  }

  /**
   * One note. `isJoined` is a note slurred from the one before: the bow is
   * already moving, so it starts past the bite of it and runs on smoothly.
   */
  play({ midi, time, seconds, isJoined = false, isShort = false }) {
    const sample = this.samples.reduce((best, item) => (Math.abs(item.midi - midi) < Math.abs(best.midi - midi) ? item : best));
    const source = this.audio.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = 2 ** ((midi - sample.midi) / 12);
    const envelope = this.audio.createGain();
    const attack = isJoined ? 0.035 : 0.012;
    const release = isShort ? 0.05 : 0.09;
    const held = Math.max(attack, isShort ? Math.min(seconds * 0.45, 0.25) : seconds - (isJoined ? 0 : 0.01));
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(isJoined ? 0.8 : 0.9, time + attack);
    envelope.gain.setValueAtTime(isJoined ? 0.8 : 0.9, time + held);
    envelope.gain.setTargetAtTime(0, time + held, release / 3);
    source.connect(envelope).connect(this.output);
    source.start(time, sample.start + (isJoined ? 0.14 : 0));
    source.stop(time + held + release * 2);
    const voice = { source, envelope };
    this.voices.add(voice);
    source.onended = () => { this.voices.delete(voice); envelope.disconnect(); };
  }

  wake() {
    clearTimeout(this.idle);
    return this.audio.resume();
  }

  /** Let go of the speaker once the echo has died away */
  rest() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.audio.suspend(), 1200);
  }

  /** Quiet at once, but not so sharply that it clicks */
  stop() {
    const now = this.audio.currentTime;
    this.voices.forEach(({ source, envelope }) => {
      envelope.gain.cancelScheduledValues(now);
      envelope.gain.setTargetAtTime(0, now, 0.015);
      try { source.stop(now + 0.1); } catch { /* it had not started */ }
    });
    this.voices.clear();
  }

  /** The metronome: a dry tap, higher on the first beat of the bar */
  click(time, isFirst) {
    const tap = this.audio.createOscillator();
    const envelope = this.audio.createGain();
    tap.type = 'triangle';
    tap.frequency.setValueAtTime(isFirst ? 1760 : 1100, time);
    envelope.gain.setValueAtTime(isFirst ? 0.5 : 0.32, time);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    tap.connect(envelope).connect(this.audio.destination);
    tap.start(time);
    tap.stop(time + 0.06);
    const voice = { source: tap, envelope };
    this.voices.add(voice);
    tap.onended = () => { this.voices.delete(voice); envelope.disconnect(); };
  }
}
