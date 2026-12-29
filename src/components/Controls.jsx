import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import './controls.css';

//
// The one set of controls every menu is built from, so a thing that looks the
// same works the same wherever it is:
//
//  - everything that can be pressed is at least 44px tall
//  - a stepper is always minus, value, plus, and pressing the value puts it
//    back to normal; a value that has been changed is shown in blue
//  - blue otherwise means "on"
//

const Preview = createContext({ active: null, touch: () => {} });

/**
 * The song's settings. On a phone they lie over the page, so while a control
 * marked isPreviewed is in use the others fade and what it changes can be seen.
 */
export const SettingsPanel = ({ isOpen, children, ...props }) => {
  const [active, setActive] = useState(null);
  const timerRef = useRef(0);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  const touch = (label) => {
    setActive(label);
    clearTimeout(timerRef.current);
    if (label) timerRef.current = setTimeout(() => setActive(null), 1500);
  };
  return (
    <Preview.Provider value={{ active, touch }}>
      <div className={`practice-settings ctl-grid${isOpen ? ' is-open' : ''}${active ? ' is-previewing' : ''}`}
        onClick={(event) => { if (event.target === event.currentTarget) touch(null); }}
        {...props}
      >
        {children}
      </div>
    </Preview.Provider>
  );
};

/** A small caption over whatever it names */
export const Field = ({ label, wide = false, isPreviewed = false, children }) => {
  const { active, touch } = useContext(Preview);
  const use = () => touch(isPreviewed ? label : null);
  return (
    <div
      className={`ctl-field${wide ? ' is-wide' : ''}${active === label ? ' is-active' : ''}`}
      role="group"
      aria-label={label}
      onPointerDownCapture={use}
      onPointerMoveCapture={(event) => { if (isPreviewed && event.buttons) use(); }}
      onKeyDownCapture={use}
    >
      <span className="ctl-label" aria-hidden="true">{label}</span>
      {children}
    </div>
  );
};

/** One button, or one cell of a row of them */
export const ControlButton = ({ isOn, className = '', children, ...props }) => (
  <button
    type="button"
    className={`ctl-button${isOn ? ' is-on' : ''} ${className}`}
    aria-pressed={typeof isOn === 'boolean' ? isOn : undefined}
    {...props}
  >
    {children}
  </button>
);

/** Buttons that belong together, sharing one outline */
export const ControlRow = ({ children }) => <div className="ctl-row">{children}</div>;

/** Minus, value, plus. Pressing the value resets it. */
export const Stepper = ({ label, value, isChanged = false, onLess, onMore, onReset, canLess = true, canMore = true, resetHint = 'Back to normal', isPreviewed = false }) => (
  <Field label={label} isPreviewed={isPreviewed}>
    <ControlRow>
      <ControlButton onClick={onLess} disabled={!canLess} aria-label={`${label}: less`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
      </ControlButton>
      <ControlButton
        className={`ctl-value${isChanged ? ' is-changed' : ''}`}
        onClick={onReset}
        title={resetHint}
        aria-label={`${label}: ${value}. ${resetHint}`}
      >
        {value}
      </ControlButton>
      <ControlButton onClick={onMore} disabled={!canMore} aria-label={`${label}: more`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </ControlButton>
    </ControlRow>
  </Field>
);
