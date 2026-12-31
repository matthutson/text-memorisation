import React, { useEffect, useRef, useState } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton, Segments } from './Controls';
import Sheet from './Sheet';
import AboutByEar from './AboutByEar';
import { partName } from '../utils/lesson';

/** Which bit is being learnt, what to do with it, and the way on and back */
export default function LessonBar({ lesson, onCanPlay }) {
  const [isListOpen, setIsListOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const { step, steps, at, go, stop } = lesson;
  const isLast = at === steps.length - 1;
  const { parts, goToPart } = lesson.sections;
  // A long row of parts slides along, so the one in hand is kept in sight
  const rowRef = useRef(null);
  useEffect(() => {
    rowRef.current?.querySelector('.is-on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [step.part]);
  const hasRoom = parts.length <= 2;
  const nextPart = step.isByEar && !isLast && steps[at + 1].part !== step.part ? steps[at + 1].part : undefined;
  const onward = nextPart === undefined ? 'Next' : nextPart === null ? 'Whole tune' : `On to ${partName(nextPart).replace('P', 'p')}`;
  return (
    <section className="lesson" aria-label="Learning this tune">
      <div className="lesson-track" aria-hidden="true"><span style={{ width: `${((at + 1) / steps.length) * 100}%` }} /></div>
      <div className="lesson-head">
        <button type="button" className="lesson-title" onClick={() => setIsListOpen(true)} aria-label={`${step.title}. Step ${at + 1} of ${steps.length}. Choose another`}>
          <strong>{step.title}</strong>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {step.isByEar && <button type="button" className="lesson-about" onClick={() => setIsAboutOpen(true)}>How this works</button>}
        <button type="button" className="sheet-close" onClick={() => stop()} aria-label="Stop learning for now">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {step.isByEar && parts.length > 1 && (
        <div ref={rowRef} className="lesson-parts">
          <Segments
            className={parts.length > 6 ? 'is-many' : ''}
            aria-label="Which part to work on"
            options={[...parts.map(part => ({ id: part, label: hasRoom ? partName(part) : partName(part).replace('Part ', ''), title: partName(part) })), { id: 'all', label: hasRoom ? 'Whole tune' : 'All', title: 'Whole tune' }]}
            value={step.part ?? 'all'}
            onChange={(id) => goToPart(id === 'all' ? null : id)}
          />
        </div>
      )}
      <p className="lesson-note" aria-live="polite">{step.note}</p>
      <div className="lesson-foot">
        <ControlButton disabled={at === 0} onClick={() => go(at - 1)}>Back</ControlButton>
        {(step.isByHeart || step.isByEar) && <ControlButton onClick={() => lesson.setIsLooking(!lesson.isLooking)}>{lesson.isLooking ? 'Cover it' : 'Look'}</ControlButton>}
        <ControlButton isOn onClick={() => { if (isLast) { stop({ isDone: true }); onCanPlay?.(); } else go(at + 1); }}>{isLast ? 'I can play this' : onward}</ControlButton>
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
      {isAboutOpen && <AboutByEar onClose={() => setIsAboutOpen(false)} />}
    </section>
  );
}
