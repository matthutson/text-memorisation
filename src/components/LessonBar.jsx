import React, { useState } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton } from './Controls';
import Sheet from './Sheet';

/** Which bit is being learnt, what to do with it, and the way on and back */
export default function LessonBar({ lesson, onCanPlay }) {
  const [isListOpen, setIsListOpen] = useState(false);
  const { step, steps, at, go, stop } = lesson;
  const isLast = at === steps.length - 1;
  return (
    <section className="lesson" aria-label="Learning this tune">
      <div className="lesson-track" aria-hidden="true"><span style={{ width: `${((at + 1) / steps.length) * 100}%` }} /></div>
      <div className="lesson-head">
        <button type="button" className="lesson-title" onClick={() => setIsListOpen(true)} aria-label={`${step.title}. Step ${at + 1} of ${steps.length}. Choose another`}>
          <strong>{step.title}</strong>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        <button type="button" className="sheet-close" onClick={() => stop()} aria-label="Stop learning for now">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <p className="lesson-note" aria-live="polite">{step.note}</p>
      <div className="lesson-foot">
        <ControlButton disabled={at === 0} onClick={() => go(at - 1)}>Back</ControlButton>
        {(step.isByHeart || step.isByEar) && <ControlButton onClick={() => lesson.setIsLooking(!lesson.isLooking)}>{lesson.isLooking ? 'Cover it' : 'Look'}</ControlButton>}
        <ControlButton isOn onClick={() => { if (isLast) { stop({ isDone: true }); onCanPlay?.(); } else go(at + 1); }}>{isLast ? 'I can play this' : 'Next'}</ControlButton>
      </div>
      <Dialog.Root open={isListOpen} onOpenChange={setIsListOpen}>
        {isListOpen && (
          <Sheet title="Start from anywhere" maxWidth="440px" onClose={() => setIsListOpen(false)}>
            <ol className="lesson-list">
              {steps.map((item, i) => (
                <li key={item.title + i}>
                  <button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => { go(i); setIsListOpen(false); }}>{item.title}</button>
                </li>
              ))}
            </ol>
          </Sheet>
        )}
      </Dialog.Root>
    </section>
  );
}
