// The Neon HUD's speed gauge (owner, 2026-12-22): a slim arc of light over the big number. It fills with the speed and
// heats on the way, cyan to violet to magenta to hot red, so how fast you are going reads without reading the number.
//
// The whole arc, its glow and its colours are drawn once, into a box that is cut off at the speed: the box slides right
// as the inside slides left. So a phone only ever moves layers it already has (transform and opacity, no repaint, no
// blur, no canvas). The game's ten updates a second are joined up by a 100 ms transition.
//
// It also marks the drive's state for hud-neon.css on .app: data-heat="1".."5" through a Pursuit (the edge light turns
// police red and blue), keeps the rear view's frame (HUD.tsx .hud-rear) on the picture, and carries the heat's minimum speed as a mark on the arc.

import { forwardRef, useImperativeHandle, useRef, type RefObject } from 'react';
import type { Hud } from '../game/Game';

const W = 166, CX = W / 2, R = 342, TOP = 8, CY = TOP + R, END = 78;   // the arc: 2 x END wide, a circle of radius R
const y = (dx: number) => CY - Math.sqrt(R * R - dx * dx);
const ARC = `M${CX - END} ${y(END).toFixed(2)}A${R} ${R} 0 0 1 ${CX + END} ${y(END).toFixed(2)}`;
/** how full the arc is at a speed: 280 mph (the fastest car you can earn tops 286) is four fifths, the last fifth is for
 *  the hypercars (402; full at 420) */
export const arcFill = (mph: number) => Math.min(1, Math.max(0, mph < 280 ? mph / 350 : 0.8 + (mph - 280) / 700));
// a fill as a place on the arc: its x from the box's left, and its angle from the top of the circle
const xAt = (f: number) => CX - END + 2 * END * f;
const degAt = (f: number) => Math.asin((xAt(f) - CX) / R) * 180 / Math.PI;

export interface NeonHandle { set: (h: Hud) => void }

export const NeonSpeed = forwardRef<NeonHandle, { rear: RefObject<HTMLElement> }>(function NeonSpeed({ rear }, ref) {
  const root = useRef<HTMLDivElement>(null), cut = useRef<HTMLDivElement>(null), lit = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLElement>(null), min = useRef<HTMLElement>(null), glow = useRef<HTMLElement>(null);
  const last = useRef({ mph: -1, floor: -1, rear: '' });
  useImperativeHandle(ref, () => ({
    set(h) {
      const app = root.current?.closest<HTMLElement>('.app'), pu = h.pursuit, L = last.current;
      const heat = pu ? String(pu.heat) : undefined;
      if (app && app.dataset.heat !== heat) { if (heat) app.dataset.heat = heat; else delete app.dataset.heat; }
      if (L.mph !== h.speed && cut.current && lit.current && tip.current && glow.current) {
        L.mph = h.speed;
        const f = arcFill(h.speed), dx = xAt(f) - W;
        cut.current.style.transform = `translateX(${dx.toFixed(1)}px)`;
        lit.current.style.transform = `translateX(${(-dx).toFixed(1)}px)`;
        tip.current.style.transform = `rotate(${degAt(f).toFixed(2)}deg)`;
        glow.current.style.opacity = Math.max(0, f * 2 - 1).toFixed(2);
      }
      // the rear view's frame, where the game drew it
      const q = h.rear, at = q ? `${q.x},${q.top},${q.w},${q.h}` : '';
      if (L.rear !== at && rear.current) {
        L.rear = at; rear.current.hidden = !q;
        app?.style.setProperty('--rear-b', q ? `${q.top + q.h + 4}px` : '0px');   // (the frame's bottom edge: the police radio's line hangs under it)
        if (q) { const s = rear.current.style; s.transform = `translate(${q.x - 4}px, ${q.top - 4}px)`; s.width = `${q.w + 8}px`; s.height = `${q.h + 8}px`; }
      }
      const floor = pu && !pu.street ? pu.floor : 0;
      if (L.floor !== floor && min.current) {
        L.floor = floor; min.current.hidden = !floor;
        if (floor) min.current.style.transform = `rotate(${degAt(arcFill(floor)).toFixed(2)}deg)`;
      }
    },
  }), []);
  return (
    <div className="nx-arc" ref={root}>
      <i className="nx-glow" ref={glow} />
      <svg viewBox={`0 0 ${W} 36`} width={W} height={36}><path className="nx-track" d={ARC} /></svg>
      <div className="nx-cut" ref={cut}><div className="nx-lit" ref={lit}>
        <svg viewBox={`0 0 ${W} 36`} width={W} height={36}>
          <defs><linearGradient id="nx-heat" gradientUnits="userSpaceOnUse" x1={CX - END} y1="0" x2={CX + END} y2="0">
            <stop offset="0" stopColor="#2fe6ff" /><stop offset="0.36" stopColor="#8a63ff" /><stop offset="0.6" stopColor="#ff3fd0" /><stop offset="0.82" stopColor="#ff2d46" />
          </linearGradient></defs>
          <path d={ARC} strokeWidth="13" opacity="0.16" /><path d={ARC} strokeWidth="8.5" opacity="0.28" /><path d={ARC} strokeWidth="5" /><path className="nx-core" d={ARC} strokeWidth="1.4" />
        </svg>
      </div></div>
      <i className="nx-min" ref={min} hidden />
      <i className="nx-tip" ref={tip} />
    </div>
  );
});
