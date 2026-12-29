import * as Soundfont from 'soundfont-player';

// The fiddle that plays the tune. The score player asks for whichever
// instrument the file names; here every part is the one fiddle.

const FIDDLE = 110; // its number in General MIDI

// The score counts from an octave under MIDI; the score player has already
// made that up by the time a note reaches schedule()
const SCORE_TO_MIDI = 12;
const OPEN_G = 55; // the lowest note on a fiddle, as a MIDI number

// The browser allows few audio contexts, and unpacking the sound takes a
// moment, so there is one of each however many scores are opened
let context = null;
let sound = null;

export const fiddleContext = () => {
  context ||= new (window.AudioContext || window.webkitAudioContext)();
  return context;
};

const loadSound = () => {
  sound ||= Soundfont.instrument(fiddleContext(), 'fiddle', { gain: 3 }).catch(error => {
    sound = null; // so that it is asked for again next time
    throw error;
  });
  return sound;
};

export class FiddlePlayer {
  instruments = [{ midiId: FIDDLE, name: 'Fiddle', loaded: false }];
  shift = 0;

  init() {}

  async load() { this.fiddle = await loadSound(); }

  stop() { this.fiddle?.stop(); }

  schedule(midiId, time, notes) {
    notes.forEach(({ note, duration, articulation }) => {
      const isShort = articulation === 1;
      this.fiddle.play(note + this.shift, time, {
        gain: 3,
        duration: isShort ? Math.min(duration * 0.4, 0.4) : duration,
        attack: 0.015,
        release: 0.12 // a bow leaves the string sooner than a piano fades
      });
    });
  }

  /**
   * Settle what is played, from the steps the score player has laid out. Tab
   * under written notes only repeats them, so its notes are dropped one by one:
   * the two often share a voice, and silencing that would silence the tune.
   */
  prepare(steps) {
    const isTab = (note) => Boolean(note.ParentStaff?.isTab);
    const isTuneWritten = steps.some(step => step.notes.some(note => !isTab(note)));
    let lowest = Infinity;
    steps.forEach(step => {
      if (isTuneWritten) step.notes = step.notes.filter(note => !isTab(note));
      step.notes.forEach(note => { if (!note.isRest()) lowest = Math.min(lowest, note.halfTone + SCORE_TO_MIDI); });
    });
    // A part written for a low voice or a guitar goes up by whole octaves
    this.shift = 0;
    while (lowest !== Infinity && lowest + this.shift < OPEN_G) this.shift += 12;
  }
}
