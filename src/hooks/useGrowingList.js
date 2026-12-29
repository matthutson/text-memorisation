import { useCallback, useEffect, useRef, useState } from 'react';

const STEP = 60;

/**
 * The start of a long list, and more of it whenever its end comes near. There
 * are thousands of tunes, and drawing them all takes a phone several seconds.
 * Put `moreRef` on something after the last one drawn.
 */
export function useGrowingList(list) {
  const [size, setSize] = useState({ list, count: STEP });
  // Another list starts from its top again
  const count = size.list === list ? size.count : STEP;
  const listRef = useRef(list);
  useEffect(() => { listRef.current = list; }, [list]);

  const observerRef = useRef(null);
  useEffect(() => () => observerRef.current?.disconnect(), []);
  const moreRef = useCallback((element) => {
    observerRef.current?.disconnect();
    if (!element) return;
    observerRef.current = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      setSize(now => ({ list: listRef.current, count: (now.list === listRef.current ? now.count : STEP) + STEP }));
      // Looked at afresh, in case the end is still in view after growing
      const observer = observerRef.current;
      observer.unobserve(element);
      requestAnimationFrame(() => { if (observerRef.current === observer) observer.observe(element); });
    }, { rootMargin: '1200px' });
    observerRef.current.observe(element);
  }, []);

  return { drawn: list.slice(0, count), moreRef };
}
