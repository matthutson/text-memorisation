import { useEffect, useMemo, useState } from 'react';
import { loadLesson, planByEar, planLesson, saveLesson, SLOW } from '../utils/lesson';
import { track } from '../utils/usage';

/**
 * Being taken through the tune on show, a bit at a time: from the page, or by
 * ear with the page covered. Nothing moves on by itself.
 */
export function useLesson({ view, scoreId }) {
  const [now, setNow] = useState(null); // { scoreId, course, step, pace }, the course being 'page' or 'ear'
  const [isLooking, setIsLooking] = useState(false);
  const course = now?.course || 'page';
  const plans = useMemo(() => ({ page: planLesson(view.phrases), ear: planByEar(view.phrases) }), [view.phrases]);
  const steps = plans[course];
  // Where each was left is kept apart
  const placeOf = (which) => (which === 'ear' ? `ear:${scoreId}` : scoreId);
  const isOn = Boolean(now && now.scoreId === scoreId && view.phrases.length);
  const at = isOn ? Math.min(now.step, steps.length - 1) : 0;
  const step = isOn ? steps[at] : null;

  const paceOf = (item, pace) => (item.rate ? Math.round(view.writtenTempo * item.rate) : pace);

  const go = (index, from = now) => {
    const plan = plans[from.course];
    const next = Math.max(0, Math.min(plan.length - 1, index));
    // A speed set by hand on the slow steps is theirs, and is kept
    const pace = step && !step.rate && !step.isByHeart ? view.tempo : from.pace;
    setNow({ scoreId, course: from.course, step: next, pace });
    setIsLooking(false);
    saveLesson(placeOf(from.course), { step: next, pace });
    track(from.course === 'ear' ? 'ear' : 'lesson', String(next));
    const item = plan[next];
    if (item.isByHeart) view.pause();
    view.setHasGap(Boolean(item.hasGap));
    view.setIsRepeatOn(true);
    view.setLoopRange(item.range);
    view.setTempo(paceOf(item, pace));
  };

  const start = (which = 'page') => {
    const left = loadLesson(placeOf(which));
    const pace = left?.pace || Math.round(view.writtenTempo * SLOW);
    go(left?.step || 0, { course: which, pace });
    if (which === 'ear') view.play(); // with nothing to read, there is only listening
  };

  const stop = ({ isDone = false } = {}) => {
    if (isDone) saveLesson(placeOf(course), { step: 0, pace: now.pace }); // from the top, if it's ever wanted again
    setNow(null);
    view.pause();
    view.setHasGap(false);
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
    isCovered: Boolean((step?.isByHeart || step?.isByEar) && !isLooking), isLooking,
    cover: !step?.isByEar ? 'Covered. You know more of it than you think.' : !view.isPlaying ? 'Press play, and listen' : view.isYourTurn ? 'Your turn' : 'Listen', setIsLooking
  };
}
