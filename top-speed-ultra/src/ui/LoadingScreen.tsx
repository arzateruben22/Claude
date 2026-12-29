// The loading screen (owner, 2026-12-01: "make this the new loading screen as well too", with
// owner-refs/images/loading-2026-12-01/loading-screen-mockup.webp): the dark relief map of the Orange County coast, the
// route lighting up from the dot near the coast into the hills as the game loads, and on the left the OC ULTRA lockup,
// what is loading and the percent. The map is the owner's picture (its baked text filled in; tools/loading/clean.py);
// the route, its head and the percent are drawn here, so they follow the real progress (Game.ev.loading). With no
// measured progress (a step that cannot count its work) the route breathes and no number is shown.
import { useEffect, useState } from 'react';
import art from './assets/loading-oc.webp';
// an upright phone shows the owner's car in the police lights instead of the map (owner, 2026-12-28, from the iPhone app:
// "Still showing this ?" of the map; the picture is owner-refs/images/chatgpt-launch-2026-12-28/07-launch-screen/)
import car from './assets/loading-car.webp';
import { ART_W, ART_H, ROUTE } from './loadingRoute';
import { OcLockup } from './Mark';

// the route as a path, and its cumulative lengths for placing the head
const D = 'M' + ROUTE.map(([x, y]) => `${x} ${y}`).join('L');
const CUM: number[] = [0];
for (let i = 1; i < ROUTE.length; i++) CUM.push(CUM[i - 1] + Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]));
const LEN = CUM[CUM.length - 1];
function pointAt(t: number): [number, number] {
  const s = Math.max(0, Math.min(1, t)) * LEN;
  let i = 1; while (i < CUM.length - 1 && CUM[i] < s) i++;
  const k = (s - CUM[i - 1]) / Math.max(1e-6, CUM[i] - CUM[i - 1]);
  return [ROUTE[i - 1][0] + (ROUTE[i][0] - ROUTE[i - 1][0]) * k, ROUTE[i - 1][1] + (ROUTE[i][1] - ROUTE[i - 1][1]) * k];
}

// which part of the picture the screen shows: all of it on a wide screen; on an upright phone a window round the dot and
// the route's start (the slice fill keeps the window's middle in the middle of the screen), and the picture slides left
// under it as the route lights, so the head of the light stays on the screen (PAN_MAX: the picture's right edge reaches
// the window's)
const UPRIGHT_VB = `760 0 780 ${ART_H}`, UPRIGHT_MID = 1150, PAN_MAX = 359;
function viewBoxFor(w: number, h: number) {
  return w / Math.max(1, h) >= 1.15 ? `0 0 ${ART_W} ${ART_H}` : UPRIGHT_VB;
}
// how far the picture may slide in the upright window before its right edge comes into view: the slice fill shows the
// window's width of the picture, centred on UPRIGHT_MID (owner, 2026-12-06: in a near-square desktop window the fixed
// PAN_MAX, right for an upright phone, slid the picture past its edge and left a black band down the right side)
function panMaxFor(w: number, h: number) {
  const s = Math.max(w / 780, h / ART_H), seen = w / s;
  return Math.max(0, Math.min(PAN_MAX, ART_W - (UPRIGHT_MID + seen / 2)));
}
function useViewBox() {
  const read = () => (typeof window === 'undefined' ? { vb: `0 0 ${ART_W} ${ART_H}`, panMax: PAN_MAX } : { vb: viewBoxFor(window.innerWidth, window.innerHeight), panMax: panMaxFor(window.innerWidth, window.innerHeight) });
  const [v, setV] = useState(read);
  useEffect(() => { const on = () => setV(read()); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return v;
}

// (tuning: the first visit's graphics check, the last step, runs to its end: App.tsx)
export function LoadingScreen({ text, progress, leaving, tuning = false }: { text: string; progress: number | null; leaving: boolean; tuning?: boolean }) {
  const { vb, panMax } = useViewBox();
  const p = progress === null ? null : Math.max(0, Math.min(1, progress));
  const pct = p === null ? null : Math.round(p * 100);
  const [hx, hy] = pointAt(p ?? 0);
  const upright = vb === UPRIGHT_VB;
  const pan = vb === UPRIGHT_VB ? Math.max(0, Math.min(panMax, hx + 70 - UPRIGHT_MID)) : 0;
  return (
    <div className={'overlay loading-screen' + (upright ? ' car' : '') + (leaving ? ' leaving' : '')} aria-hidden={leaving ? true : undefined} data-progress={pct ?? ''} data-bench={tuning ? '1' : undefined}>
      {upright && <img className="ls-car" src={car} alt="" draggable={false} />}
      <svg className="ls-art" style={upright ? { display: 'none' } : undefined} viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <filter id="ls-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter>
          <filter id="ls-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.2" /></filter>
          <radialGradient id="ls-head"><stop offset="0" stopColor="#fff6e6" /><stop offset="0.35" stopColor="#ffb766" stopOpacity="0.9" /><stop offset="1" stopColor="#ff7a1a" stopOpacity="0" /></radialGradient>
        </defs>
        <g className="ls-pan" style={{ transform: `translate(${-pan.toFixed(1)}px, 0px)` }}>
        <image href={art} x="0" y="0" width={ART_W} height={ART_H} preserveAspectRatio="none" />
        {/* the road not yet driven: the picture's glow damped to a dark road, a faint line still showing the way */}
        <path className="ls-unlit" d={D} pathLength={1} strokeDasharray="1 1" strokeDashoffset={-(p ?? 0)} filter="url(#ls-soft)" />
        <path className="ls-ahead" d={D} pathLength={1} strokeDasharray="1 1" strokeDashoffset={-(p ?? 0)} />
        {/* the road driven: the picture's own glow, with a hot core over it */}
        <path className="ls-lit-glow" d={D} pathLength={1} strokeDasharray={`${p ?? 0} 2`} filter="url(#ls-glow)" />
        <path className="ls-lit" d={D} pathLength={1} strokeDasharray={`${p ?? 0} 2`} />
        <g className={'ls-head' + (p === null ? ' idle' : '')} transform={`translate(${hx.toFixed(1)} ${hy.toFixed(1)})`}>
          <circle r="30" fill="url(#ls-head)" />
          <circle r="5.5" className="ls-head-core" />
        </g>
        </g>
      </svg>
      <div className="ls-scrim" aria-hidden="true" />
      <div className="ls-copy">
        <OcLockup heading />
        <p className="ls-what">{text}</p>
        {pct !== null
          ? <p className="ls-pct" role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>{pct}<span>%</span></p>
          : <p className="ls-pct ls-wait" aria-label={text}><span /><span /><span /></p>}
        {/* (the thin bar the suite and the tour scripts wait on: .loadbar is up while anything is loading) */}
        {p === null ? <div className="loadbar"><i /></div>
          : <div className="loadbar det"><i style={{ width: `${pct}%` }} /></div>}
      </div>
    </div>
  );
}
