// The Founder Edition's 1-of-1 wheel emblem, drawn flat beside the plaque line on its garage card (owner, 2026-12-21).
// The design the steering wheel wears (src/preview/founder-emblem.ts), from the same number and the same functions, so the
// card and the wheel always match. With no number from the store: the TEST pattern, as the plaque says.
import { useLayoutEffect, useRef } from 'react';
import { founderSerial, plaqueNumber } from '../game/founder';
import { drawEmblem, emblemDesign } from '../preview/founder-emblem';

const SIZE = 88;   // CSS px a side (styles.css .fe-crest canvas)
export function FounderCrest() {
  const ref = useRef<HTMLCanvasElement>(null), n = founderSerial();
  useLayoutEffect(() => {
    const cv = ref.current, g = cv?.getContext('2d'); if (!cv || !g) return;
    const px = Math.round(SIZE * Math.min(3, window.devicePixelRatio || 1));
    cv.width = cv.height = px; drawEmblem(g, emblemDesign(n), 0, 0, px);
  }, [n]);
  return (
    <div className="fe-crest" data-crest={n ?? 'test'}>
      <canvas ref={ref} role="img" aria-label={`The one of one emblem on this car's steering wheel. ${plaqueNumber(n)}`} />
      <div><small>1 of 1 wheel emblem</small><p className="car-plate" aria-hidden="true">{plaqueNumber(n)}</p></div>
    </div>
  );
}
