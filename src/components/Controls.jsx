import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hasSwitchTaps, tick } from '../utils/haptics';
import './controls.css';

//
// The one set of controls every menu is built from, so a thing that looks the
// same works the same wherever it is:
//
//  - everything that can be pressed is at least 44px tall
//  - a stepper is always minus, value, plus, and pressing the value puts it
//    back to normal; a value that has been changed is shown in blue
//  - blue otherwise means "on"
//  - choosing one of a few is always <Segments>, whose blue slides across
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

/**
 * What makes a button tap back under the finger on an iPhone: a real switch
 * laid over it, unseen. Its own click stops here, so the button hears one.
 */
export const Tap = () => (hasSwitchTaps ? (
  <label className="tap-switch" aria-hidden="true">
    <input type="checkbox" switch="" tabIndex={-1} onClick={event => event.stopPropagation()} />
  </label>
) : null);

/** One button, or one cell of a row of them */
export const ControlButton = ({ isOn, className = '', children, ...props }) => (
  <button
    type="button"
    className={`ctl-button${isOn ? ' is-on' : ''} ${className}`}
    aria-pressed={typeof isOn === 'boolean' ? isOn : undefined}
    {...props}
  >
    {children}
    <Tap />
  </button>
);

/** Buttons that belong together, sharing one outline */
export const ControlRow = ({ children }) => <div className="ctl-row">{children}</div>;

/**
 * One choice out of a few. The blue slides to what is pressed, and can be
 * dragged across too. With `canClear`, pressing what is on turns it off.
 */
export const Segments = ({ options, value, onChange, canClear = false, className = '', ...props }) => {
  // Shown at once, however long the page takes to catch up with the choice
  const [shown, setShown] = useState(value);
  const [given, setGiven] = useState(value);
  if (given !== value) { setGiven(value); setShown(value); }
  const [over, setOver] = useState(null); // where the blue is while it is dragged
  const rowRef = useRef(null);
  const thumbRef = useRef(null);
  const dragRef = useRef(null);
  const wasDraggedRef = useRef(false);

  const at = options.findIndex(option => option.id === shown);
  const place = useCallback((isMoving) => {
    const cell = rowRef.current?.querySelectorAll('.ctl-button')[at];
    const thumb = thumbRef.current;
    if (!thumb) return;
    thumb.classList.toggle('is-still', !isMoving);
    thumb.style.opacity = cell ? 1 : 0;
    if (!cell) return;
    thumb.style.width = `${cell.offsetWidth}px`;
    thumb.style.transform = `translateX(${cell.offsetLeft}px)`;
  }, [at]);

  const isPlacedRef = useRef(false);
  useLayoutEffect(() => {
    place(isPlacedRef.current);
    isPlacedRef.current = true;
  }, [place]);
  // Turning the phone, or a longer label, moves the cells without a choice
  useEffect(() => {
    let isFirst = true;
    const observer = new ResizeObserver(() => { if (!isFirst) place(false); isFirst = false; });
    observer.observe(rowRef.current);
    return () => observer.disconnect();
  }, [place]);

  const choose = (id) => {
    if (id === shown && !canClear) return;
    setShown(id === shown ? null : id);
    onChange(id);
  };

  // Only the blue itself is picked up, so a swipe that starts elsewhere still
  // belongs to the page
  const start = (event) => {
    wasDraggedRef.current = false;
    const cell = event.target.closest('.ctl-button');
    if (!cell?.classList.contains('is-on') || event.button > 0) return;
    dragRef.current = { x: event.clientX, left: cell.offsetLeft, id: shown };
  };
  const move = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const by = event.clientX - drag.x;
    if (!drag.isMoving) {
      if (Math.abs(by) < 6) return;
      drag.isMoving = true;
      rowRef.current.setPointerCapture(event.pointerId);
    }
    const thumb = thumbRef.current;
    const left = Math.max(0, Math.min(rowRef.current.clientWidth - thumb.offsetWidth, drag.left + by));
    thumb.classList.add('is-still');
    thumb.style.transform = `translateX(${left}px)`;
    const middle = left + thumb.offsetWidth / 2;
    const cells = [...rowRef.current.querySelectorAll('.ctl-button')];
    const under = options[cells.findIndex(cell => middle <= cell.offsetLeft + cell.offsetWidth)]?.id;
    if (under !== undefined && under !== drag.id) {
      drag.id = under;
      setOver(under);
      tick();
    }
  };
  const end = (event) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag?.isMoving) return;
    wasDraggedRef.current = true;
    setOver(null);
    if (event.type === 'pointerup' && drag.id !== shown) choose(drag.id);
    else place(true); // let go where it began
  };

  return (
    <div
      ref={rowRef}
      className={`ctl-row ctl-segments ${className}`}
      role="group"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onClickCapture={(event) => {
        // The click that follows a drag was not a press
        if (wasDraggedRef.current) event.stopPropagation();
        wasDraggedRef.current = false;
      }}
      {...props}
    >
      <span ref={thumbRef} className="ctl-thumb is-still" aria-hidden="true" />
      {options.map(option => (
        <ControlButton
          key={option.id}
          isOn={option.id === (over ?? shown)}
          onClick={() => choose(option.id)}
          title={option.title}
          aria-label={option.title}
        >
          {option.label}
        </ControlButton>
      ))}
    </div>
  );
};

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
