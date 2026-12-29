// A light tap under the finger when a control is used.
//
// Android has an API for it. iPhones have none, but a real switch
// (<input type="checkbox" switch>) taps when it is toggled, so pressing one is
// the way to ask for it. A script could press it up to iOS 26.4; from 26.5 it
// has to be a finger, which is what <Tap> in Controls.jsx is for.

export const hasSwitchTaps = typeof window !== 'undefined' &&
  navigator.maxTouchPoints > 0 && 'switch' in HTMLInputElement.prototype;

let label = null;
/** One tick now. It only works while a touch or click is being handled. */
export const tick = () => {
  if (navigator.vibrate) { navigator.vibrate(8); return; }
  if (!hasSwitchTaps) return;
  if (!label) {
    label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.className = 'tap-switch';
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.append(input);
    document.head.append(label);
  }
  label.click();
};

const PRESSED = '.ctl-button, .tp-btn, .tp-play, .rt-Button, .rt-IconButton, [role="menuitemcheckbox"], [role="menuitemradio"]';

/** Every button in the app ticks, without each having to ask */
export const startHaptics = () => {
  document.addEventListener('click', (event) => {
    // A press on a <Tap> has already been felt on an iPhone
    if (!event.isTrusted || (hasSwitchTaps && event.target.closest('.tap-switch'))) return;
    if (event.target.closest(PRESSED)) tick();
  }, { capture: true });
  // Safari only shows a press (:active) on pages that listen for touches
  document.addEventListener('touchstart', () => {}, { passive: true });
};
