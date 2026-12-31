import React, { useEffect, useRef, useState } from 'react';
import { barsLabel, partName } from '../utils/lesson';

const within = (bar, { from, to }) => bar !== null && bar >= from && bar <= to;

/**
 * The tune laid out in its parts and bits, showing which is being learnt and
 * the bar that is sounding now. Pressing a bit goes to it.
 */
export default function TuneMap({ view, lesson }) {
  const { phrases, bars, watchBar } = view;
  const [now, setNow] = useState(null); // the bar on the page being heard, or answered
  useEffect(() => watchBar(setNow), [watchBar]);

  // With the page covered this is what there is to see, so it's brought up to the top
  const mapRef = useRef(null);
  const { step, isCovered } = lesson;
  useEffect(() => {
    if (isCovered) mapRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [isCovered, step.title]);

  const { parts } = lesson.sections;
  const playing = phrases.find(phrase => within(now, phrase));
  const part = step.part ?? playing?.part ?? 0;
  // A tune with many parts would push everything else off the screen
  const shown = parts.length > 3 ? [part] : parts;
  const range = step.range || { from: bars[0]?.index ?? 0, to: bars[bars.length - 1]?.index ?? 0 };
  // Going through the whole tune, say which part has been reached
  const row = phrases.filter(phrase => phrase.part === part);
  const heard = !step.range && playing && parts.length > 1 ? { from: row[0].from, to: row[row.length - 1].to } : range;
  const isWhole = !step.range && heard === range;
  const isIn = (phrase) => phrase.from >= range.from && phrase.to <= range.to;

  return (
    <div ref={mapRef} className="tune-map">
      <p className="tune-map-now">
        <strong>{parts.length > 1 && !isWhole ? partName(part) : step.title}</strong>
        <span>{barsLabel(heard, bars)}</span>
        <span className="tune-map-bar">{playing && `Now: ${barsLabel({ from: now, to: now }, bars).toLowerCase()}`}</span>
      </p>
      {shown.map(each => (
        <div key={each} className="tune-map-row" role="group" aria-label={partName(each)}>
          {parts.length > 1 && <span className="tune-map-part" aria-hidden="true">{partName(each).replace('Part ', '')}</span>}
          {phrases.filter(phrase => phrase.part === each).map(phrase => (
            <button
              key={phrase.from}
              type="button"
              className={isIn(phrase) ? 'is-in' : ''}
              aria-current={isIn(phrase) ? 'true' : undefined}
              aria-label={`${barsLabel(phrase, bars)}${phrase.sameAs ? `, the same as ${barsLabel(phrase.sameAs, bars).toLowerCase()}` : ''}`}
              onClick={() => lesson.goTo(phrase)}
            >
              <span>{barsLabel(phrase, bars).replace(/^Bars? /, '')}</span>
              {phrase.sameAs && <small>same as {barsLabel(phrase.sameAs, bars).replace(/^Bars? /, '')}</small>}
              <i aria-hidden="true">
                {bars.filter(bar => within(bar.index, phrase)).map(bar => <b key={bar.index} className={bar.index === now ? 'is-now' : ''} />)}
              </i>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
