// The Founder Edition's own part of its card (owner, 2026-12-27: "Founder edition make it way more seamless and aesthetic and
// interesting"): the wheel's emblem and the numbered plate across the frame's metal rule, then "Only on this car": a speed dial
// that burns from 150 mph to the car's top speed with the real flames switch, its two tunes, its lights with a button that
// wakes them on the live car, and four pictures. Every number is the game's own (figures(), FOUNDER_LIMIT, the plaque).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FOUNDER_LIMIT, FOUNDER_ICE, GLACIER_SILVER, founderSerial, plaqueNumber } from '../../game/founder';
import { drawEmblem, emblemDesign } from '../../preview/founder-emblem';
import { reduced as reducedMotion } from '../../ultra/pearl';
import { GxIco } from './icons';
import fire from './art/fire-ring.webp';
import lights from './art/lights.webp';
import wheel from './art/emblem-wheel.webp';
import silver from './art/glacier.webp';

/** the 1-of-1 emblem, the design the steering wheel wears, drawn flat from the same number (`size`: CSS px a side) */
function Emblem({ size, label }: { size: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null), n = founderSerial();
  useLayoutEffect(() => {
    const cv = ref.current, g = cv?.getContext('2d'); if (!cv || !g) return;
    cv.width = cv.height = Math.round(size * Math.min(3, window.devicePixelRatio || 1));
    drawEmblem(g, emblemDesign(n), 0, 0, cv.width);
  }, [n, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} role="img" aria-label={label} />;
}
export function FounderPlate() {
  const n = founderSerial();
  return <div className="fe-crest" data-crest={n ?? 'test'}>
    <Emblem size={116} label={`The one of one emblem on this car's steering wheel. ${plaqueNumber(n)}`} />
    <p className="fe-cap"><small>Founder Edition</small><b className="car-plate">{plaqueNumber(n)}</b></p>
  </div>;
}

// the dial: 0 to 420 in blocks of 10 mph on a half circle, drawn at 393 x 214 (the fire picture's own box)
const CX = 196.5, CY = 203, R = 141, MAX = 420, FIRE_FROM = 150;
const at = (mph: number, r: number) => { const a = Math.PI * (1 - mph / MAX); return [CX + Math.cos(a) * r, CY - Math.sin(a) * r] as const; };
const xy = (mph: number, r: number) => at(mph, r).map((v) => v.toFixed(2)).join(' ');
const ice = (k: number) => '#' + [[0x2f, 0xd9], [0x7f, 0xf1], [0xd0, 0xff]].map(([a, b]) => Math.round(a + (b - a) * k).toString(16).padStart(2, '0')).join('');
function Dial({ top, burning }: { top: number; burning: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(reducedMotion);
  useEffect(() => {
    if (up || !ref.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setUp(true); }, { threshold: 0.6 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [up]);
  return <div ref={ref} className="gx-dial" data-up={up ? 1 : 0} data-fire={burning ? 1 : 0} role="img" aria-label={`Top speed ${top} mph. ${burning ? `Past ${FIRE_FROM} mph it runs on fire` : 'Its flames are off'}`}>
    <svg viewBox="0 0 393 214" aria-hidden="true">
      {Array.from({ length: MAX / 10 }, (_, i) => i * 10).map((m) => {
        const lit = m < top - 1, end = Math.min(m + 8.4, lit ? Math.max(top, m + 2) : MAX);
        return <path key={m} className={lit && m >= FIRE_FROM ? 'hot' : undefined} fill={lit ? ice(Math.min(1, m / FIRE_FROM)) : 'rgba(255,255,255,0.13)'}
          d={`M${xy(m + 1, R)}A${R} ${R} 0 0 1 ${xy(end, R)}L${xy(end, R + 9)}A${R + 9} ${R + 9} 0 0 0 ${xy(m + 1, R + 9)}Z`} />;
      })}
      {Array.from({ length: 41 }, (_, i) => i * 10).map((m) => { const big = m % 50 === 0; return <path key={m} d={`M${xy(m, R - 5)}L${xy(m, R - (big ? 17 : 10))}`} stroke="#fff" strokeOpacity={big ? 0.85 : 0.34} strokeWidth={big ? 1.6 : 1} />; })}
      {[0, 100, 200, 300, 400].map((m) => <text key={m} x={at(m, R - (m === 400 ? 40 : 33))[0]} y={at(m, R - 33)[1] + 5} textAnchor="middle">{m}</text>)}
      <text className="from" x={at(FIRE_FROM, R - 33)[0] + 3} y={at(FIRE_FROM, R - 33)[1] + 6} textAnchor="middle">{FIRE_FROM}</text>
      <path className="from" d={`M${xy(FIRE_FROM, R - 4)}L${xy(FIRE_FROM, R - 19)}`} strokeWidth="2.4" />
    </svg>
    <img className="gx-fire" src={fire} alt="" draggable={false} />
    <svg viewBox="0 0 393 214" aria-hidden="true"><path className="gx-needle" style={{ transform: `rotate(${up ? (180 * top) / MAX : 0}deg)` }} fill="#fff"
      d={`M${CX - R + 21} ${CY - 1.2}L${CX - R - 11} ${CY - 2.7}L${CX - R - 11} ${CY + 2.7}L${CX - R + 21} ${CY + 1.2}Z`} /></svg>
    <p><b>{top}</b><span>mph top speed</span></p>
  </div>;
}

export function OnlyThisCar({ top, flames, onFlames, onWake }: { top: number; flames: boolean; onFlames: (on: boolean) => void; onWake: () => void }) {
  return <section className="gx-only" aria-label="Only on this car">
    <h3 className="gx-h"><span>Only on this car</span><i /></h3>
    <Dial top={top} burning={flames} />
    <div className="gx-flames"><p><b>Past {FIRE_FROM} mph it runs on fire</b><span>Hotter the faster you go</span></p>
      <button type="button" role="switch" className="gx-switch" aria-checked={flames} aria-label="Founder flames" onClick={() => onFlames(!flames)}><i /></button></div>
    <div className="gx-tunes">
      <div><small>Free Drive</small><b>Unleashed</b><span>All-wheel drive, fan downforce</span></div>
      <div><small>Pursuit</small><b>Race tune</b><span>At the Tempesta’s level</span></div>
    </div>
    <div className="gx-shot gx-lights"><img src={lights} alt="" loading="lazy" draggable={false} />
      <button type="button" className="gx-pill" onClick={onWake} aria-label={`Play the ${FOUNDER_ICE.name} lights`}><span><GxIco name="play" size={14} />Play</span></button></div>
    <div className="gx-cap"><b>{FOUNDER_ICE.name} lights</b><p>On this car only. They wake in a sweep when you choose it and on the start line</p></div>
    <div className="gx-pair"><div>{founderSerial() === null ? <img src={wheel} alt="" loading="lazy" draggable={false} /> : <Emblem size={180} label="Your emblem" />}</div>
      <div className="gx-sill"><p aria-hidden="true"><small>OC Hypercar</small><b>Founder Edition</b><span>{plaqueNumber()}</span></p></div></div>
    <div className="gx-caps"><div className="gx-cap"><b>1 of 1 emblem</b><p>On the wheel, grown from your number: no two are the same</p></div>
      <div className="gx-cap"><b>Your number</b><p>On the sill and the console{founderSerial() === null ? '. Only the store’s server gives a real one' : ''}</p></div></div>
    <div className="gx-pair"><div><img src={silver} alt="" loading="lazy" draggable={false} /></div><div className="gx-made"><b aria-hidden="true">{FOUNDER_LIMIT}</b></div></div>
    <div className="gx-caps"><div className="gx-cap"><b>{GLACIER_SILVER.name}</b><p>Paint, on this car only</p></div>
      <div className="gx-cap"><b>Ever made</b><p>{FOUNDER_LIMIT}, numbered, in the Store</p></div></div>
  </section>;
}
