import { useEffect, useMemo, useState } from 'react';
import { loadLesson, planLesson, saveLesson, SLOW } from '../utils/lesson';
import { track } from '../utils/usage';

/** Being taken through the tune on show, a bit at a time. Nothing moves on by itself. */
export function useLesson({ view, scoreId }) {
  const [now, setNow] = useState(null); // { scoreId, step, pace }
  const [isLooking, setIsLooking] = useState(false);
  const steps = useMemo(() => planLesson(view.phrases), [view.phrases]);
  const isOn = Boolean(now && now.scoreId === scoreId && view.phrases.length);
  const at = isOn ? Math.min(now.step, steps.length - 1) : 0;
  const step = isOn ? steps[at] : null;

  const paceOf = (item, pace) => (item.rate ? Math.round(view.writtenTempo * item.rate) : pace);

  const go = (index, from = now) => {
    const next = Math.max(0, Math.min(steps.length - 1, index));
    // A speed set by hand on the slow steps is theirs, and is kept
    const pace = step && !step.rate && !step.isByHeart ? view.tempo : from.pace;
    setNow({ scoreId, step: next, pace });
    setIsLooking(false);
    saveLesson(scoreId, { step: next, pace });
    track('lesson', String(next));
    const item = steps[next];
    if (item.isByHeart) view.pause();
    view.setIsRepeatOn(true);
    view.setLoopRange(item.range);
    view.setTempo(paceOf(item, pace));
  };

  const start = () => {
    const left = loadLesson(scoreId);
    const pace = left?.pace || Math.round(view.writtenTempo * SLOW);
    go(left?.step || 0, { pace });
  };

  const stop = ({ isDone = false } = {}) => {
    if (isDone) saveLesson(scoreId, { step: 0, pace: now.pace }); // from the top, if it's ever wanted again
    setNow(null);
    view.pause();
    view.setIsRepeatOn(false);
    view.setLoopRange(null);
    view.setTempo(view.writtenTempo);
  };

  // A redraw, in another key say, starts at the written speed again
  const { isReady } = view;
  const wanted = step ? paceOf(step, now.pace) : null;
  useEffect(() => {
    if (isReady && wanted) view.setTempo(wanted);
    // Only when it's ready again or the step changes: a speed set by hand stays
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, wanted]);

  return {
    canStart: view.isReady && view.phrases.length > 0, isOn, steps, at, step, go, start, stop,
    hasBegun: Boolean(loadLesson(scoreId)?.step),
    isCovered: Boolean(step?.isByHeart && !isLooking), isLooking, setIsLooking
  };
}
