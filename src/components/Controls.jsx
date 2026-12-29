import React from 'react';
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

/** A small caption over whatever it names */
export const Field = ({ label, wide = false, children }) => (
  <div className={`ctl-field${wide ? ' is-wide' : ''}`} role="group" aria-label={label}>
    <span className="ctl-label" aria-hidden="true">{label}</span>
    {children}
  </div>
);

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
export const Stepper = ({ label, value, isChanged = false, onLess, onMore, onReset, canLess = true, canMore = true, resetHint = 'Back to normal' }) => (
  <Field label={label}>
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
