// How your car stops at the SWAT wall (Wall.ts is the rule: touch it and the run is over; this is only what the next second looks
// like). Driven into its front the car goes nose down into a barrier that gives half a metre, recoils a little and its tail comes
// round; brushed along its side it is dragged in: the nose turns into the barriers, sparks run along them, and it stands before
// they end. Nobody is reached: the barrier stops short of the team behind it.
//
// Written out as a path, not left to the tyres: the same every time, at any speed, and never through the wall or past its end.
// Game.simulate lays the car on it, show/swat.ts draws what flies, Game.updateCamera takes the jolt. Nothing allocated.

import type { Path } from '../world/Path';
import type { CarPhysics } from '../vehicle/Physics';
import { clamp } from '../util';
import { CHASE } from './table';
import type { Wall } from './Wall';

export const WRECK = {
  card: 0.8,                       // s the crash plays before the app's "watch an ad to continue" card
  rest: 0.4,                       // s from there to the results, where no card comes (1.2 s after the touch, as ever)
  give: 0.42,                      // m the front barrier is shoved in (the team's shields stand 0.6 m behind it)
  scrape: 0.16,                    // m the side's barriers are pushed in where you slide along them
  into: 0.3, recoil: 0.36,         // m the car goes in with it, and comes back
  tail: [0.2, 0.31] as const,      // rad its tail comes round: 11 to 18 degrees
  side: 0.24,                      // rad the nose turns into the wall from its side
  slide: [1.2, 13] as const,       // m it slides along the side before it stands, at least and at most (never past the wall's end)
};
const AT = { x: 0, y: 0, z: 0, h: 0 }, ease = (t: number, k: number) => 1 - Math.exp(-t / k);
/** how far a box of these half sizes reaches along the road, and across it, turned by `rel` */
const along = (rel: number, l: number, w: number) => Math.abs(Math.cos(rel)) * l + Math.abs(Math.sin(rel)) * w, across = (rel: number, l: number, w: number) => along(rel, w, l);
/** the same, but only of the part of it that lies before the wall: the most of `u` along (cu, cv) where `lo` <= the other axis <= `hi` (none: `all`) */
function part(rel: number, l: number, w: number, side: boolean, lo: number, hi: number, dir: number, all: number) {
  const c = Math.cos(rel), n = Math.sin(rel); let most = -1e9, u0 = 0, v0 = 0;
  for (let i = 0; i <= 4; i++) {
    const f = (i % 4 === 0 || i % 4 === 3 ? 1 : -1) * l, r = (i % 4 < 2 ? 1 : -1) * w, S = f * c + r * n, D = -f * n + r * c, u = side ? -D : S * dir, v = side ? S : D;
    if (v >= lo && v <= hi) most = Math.max(most, u);
    if (i) for (let e = lo, k = 0; k < 2; k++, e = hi) if ((v0 - e) * (v - e) < 0) most = Math.max(most, u0 + (u - u0) * (e - v0) / (v - v0));
    u0 = u; v0 = v;
  }
  return most < -1e8 ? all : most;
}

export class WallWreck {
  on = false;
  id = 0;                          // counts them (show/swat.ts: a new one bursts once)
  t = 0;                           // s since the touch
  side = false;                    // brushed along its side (not driven into its front)
  wall: Wall | null = null;
  cx = 0; cz = 0;                  // where it was touched, in the wall's own frame: m right of its middle, m towards you from its middle
  hard = 1;                        // 0.6 .. 1 by the speed
  v = 0;                           // m/s along the road, now
  private path: Path | null = null; private s0 = 0; private d0 = 0; private v0 = 0; private len = 0; private wid = 0; private far = 0; private turn = 0;
  private dir = 1; private rel0 = 0; private keep = 0; private slack = 0;      // the way it went along the road (-1: against it); the angle it had to the road, and what of that it keeps; m less than its whole reach that met the wall
  end = false;                     // driven the wrong way into the far end of it

  /** the touch: `p` as it stands in this step (some of it in the wall), `rel` rad to the road, at `v` m/s along it (against it: under 0) and `vd` across, in steps of `dt` */
  begin(w: Wall, p: CarPhysics, path: Path, rel: number, v: number, vd: number, dt: number, len: number, wid: number) {
    const S = CHASE.swat, face = w.d + w.wid / 2, l = len / 2, b = wid / 2, dir = this.dir = v < -0.5 ? -1 : 1; v = Math.abs(v);
    this.on = true; this.id++; this.t = 0; this.wall = w; this.path = path; this.v0 = this.v = v; this.len = len; this.wid = wid;
    this.hard = clamp(v / 70, 0.6, 1); this.rel0 = rel;
    // the angle it slid in at runs out; the more it lies across the road, the more of it stays (a car side on does not come straight)
    const f = rel - Math.PI * Math.round(rel / Math.PI), a = Math.abs(f), u = clamp(a - 0.2, 0, 1); this.keep = rel - f * (1 - u * u * (3 - 2 * u));
    // (from an end: it is no further in than a step takes it, and more than a hand's width of the car meets it. What counts is what of the car is before the wall)
    const F = part(rel, l, b, false, -1e9, face - p.d, dir, along(rel, l, b)), D = part(rel, l, b, true, w.s - p.s, w.s + S.long - p.s, 1, across(rel, l, b));
    const deep = (dir > 0 ? p.s - w.s : w.s + S.long - p.s) + F, over = face - p.d + D;
    this.side = !(a < 0.2 ? deep < v / 25 + 0.6 && over > 0.25 : deep < (v + Math.abs(vd)) * dt * 1.5 + 0.15 && over > 0.02); this.end = !this.side && dir < 0;
    const square = Math.abs(Math.cos(rel));                         // (side on it is not thrown round: it is round)
    if (this.side) {
      this.s0 = p.s; this.d0 = face + 0.02; this.slack = across(rel, l, b) - D;
      // (it stands with its nose before the wall's end; touched in the last metres its nose may look out past it, never its middle)
      const end = dir > 0 ? w.s + S.long - p.s : p.s - w.s;
      this.far = Math.min(clamp(end - along(this.keep, l, b) - 0.4, WRECK.slide[0], Math.min(WRECK.slide[1], 1.5 + v * 0.2)), Math.max(0.15, end - 1)); this.turn = dir * WRECK.side * this.hard * square;
    } else {
      this.s0 = dir > 0 ? w.s - 0.02 : w.s + S.long + 0.02; this.d0 = p.d; this.far = 0; this.slack = along(rel, l, b) - F;
      const off = clamp(1 - over / wid, 0, 1);                      // (caught by its left side alone it is thrown round further)
      this.turn = dir * (WRECK.tail[0] + (WRECK.tail[1] - WRECK.tail[0]) * off) * (0.7 + 0.3 * this.hard) * square;
    }
    this.s = this.s0; this.contact(p.d);
  }
  stop() { this.on = false; this.wall = null; this.path = null; }

  // where they touch, in the wall's frame
  private contact(d: number) {
    const w = this.wall!, L = CHASE.swat.long / 2;
    if (this.side) { this.cx = w.wid / 2; this.cz = L - clamp(this.s + this.dir * this.len / 2 - w.s, 0, 2 * L); }
    else { this.cx = clamp(d - w.d, -w.wid / 2 + 0.5, w.wid / 2 - 0.3); this.cz = this.end ? -L : L; }
  }
  private s = 0;

  /** one step on: the car laid where it is now, standing or sliding to a stand */
  step(dt: number, p: CarPhysics) {
    const q = this.path; if (!this.on || !q) return;
    this.t += dt; const t = this.t, l = this.len / 2, b = this.wid / 2, dir = this.dir; let d: number, rel: number;
    const base = this.keep + (this.rel0 - this.keep) * Math.exp(-t / 0.15);      // (what is left of the angle it came with)
    if (this.side) {
      const k = this.v0 / this.far, u = Math.exp(-k * t); this.s = this.s0 + dir * this.far * (1 - u); this.v = this.v0 * u;
      // the nose comes in as it slows, and the corner that leads stays on the wall: so the tail swings out
      rel = base + this.turn * ease(t, 0.15); d = this.d0 + across(rel, l, b) - this.slack * Math.exp(-t / 0.15); this.contact(d);
    } else {
      const h = this.hard, back = Math.max(0, t - 0.04); this.v = 0;
      this.s = this.s0 + dir * (h * (WRECK.into * clamp(t / 0.04, 0, 1) - WRECK.recoil * ease(back, 0.13)) - along(base, l, b) + this.slack);
      rel = base + this.turn * (1 - Math.exp(-t / 0.13) * Math.cos(6 * t)); d = this.d0 + dir * 0.7 * l * (Math.sin(rel) - Math.sin(this.rel0));      // (round its nose, not round its middle)
    }
    const at = q.at(clamp(this.s, 0, q.len), d, AT);
    p.x = at.x; p.y = at.y; p.z = at.z; p.psi = at.h + rel; p.s = this.s; p.d = d; p.vx = this.v * dir * Math.cos(rel); p.vy = -this.v * dir * Math.sin(base); p.r = 0;      // (sideways only as far as it came sliding: a brush does not squeal)
  }

  /** 1: its nose met it, 0: it lay side on, -1: its tail did */
  get nose() { return Math.cos(this.rel0) * this.dir; }
  /** m the front barrier has given, and the side's */
  get give() { return this.on && !this.side && !this.end ? WRECK.give * this.hard * clamp(this.t / 0.045, 0, 1) : 0; }
  get scrape() { return this.on && this.side ? WRECK.scrape * this.hard * clamp(this.t / 0.06, 0, 1) : 0; }
  /** 0..1: what is left of the blow, for the camera */
  get jolt() { return !this.on ? 0 : this.side ? 0.55 * Math.max(Math.exp(-this.t / 0.2), 0.6 * (this.v / Math.max(1, this.v0))) * this.hard : Math.exp(-this.t / 0.17) * this.hard; }
}
