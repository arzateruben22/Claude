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

  /** the touch: `p` as it stands in this step (its nose or its side in the wall), at `v` m/s */
  begin(w: Wall, p: CarPhysics, path: Path, v: number, len: number, wid: number) {
    const S = CHASE.swat, face = w.d + w.wid / 2;
    this.on = true; this.id++; this.t = 0; this.wall = w; this.path = path; this.v0 = this.v = v; this.len = len; this.wid = wid;
    this.hard = clamp(v / 70, 0.6, 1);
    // (from the front: the nose is no further in than a step takes it, and more than a hand's width of the car meets it)
    const deep = p.s + len / 2 - w.s, over = face - (p.d - wid / 2);
    this.side = !(deep < v / 25 + 0.6 && over > 0.25);
    if (this.side) {
      this.s0 = p.s; this.d0 = face + wid / 2 + 0.02;
      // (it stands with its nose before the wall's end; touched in the last metres its nose may look out past it, never its middle)
      const end = w.s + S.long - p.s;
      this.far = Math.min(clamp(end - len / 2 - 0.4, WRECK.slide[0], Math.min(WRECK.slide[1], 1.5 + v * 0.2)), Math.max(0.15, end - 1)); this.turn = WRECK.side * this.hard;
    } else {
      this.s0 = w.s - len / 2 - 0.02; this.d0 = p.d; this.far = 0;
      const off = clamp(1 - over / wid, 0, 1);                      // (caught by its left side alone it is thrown round further)
      this.turn = (WRECK.tail[0] + (WRECK.tail[1] - WRECK.tail[0]) * off) * (0.7 + 0.3 * this.hard);
    }
    this.contact(p.d);
  }
  stop() { this.on = false; this.wall = null; this.path = null; }

  // where they touch, in the wall's frame
  private contact(d: number) {
    const w = this.wall!, L = CHASE.swat.long / 2;
    if (this.side) { this.cx = w.wid / 2; this.cz = L - clamp(this.s + this.len / 2 - w.s, 0, 2 * L); }
    else { this.cx = clamp(d - w.d, -w.wid / 2 + 0.5, w.wid / 2 - 0.3); this.cz = L; }
  }
  private s = 0;

  /** one step on: the car laid where it is now, standing or sliding to a stand */
  step(dt: number, p: CarPhysics) {
    const q = this.path; if (!this.on || !q) return;
    this.t += dt; const t = this.t; let d: number, rel: number;
    if (this.side) {
      const k = this.v0 / this.far, u = Math.exp(-k * t); this.s = this.s0 + this.far * (1 - u); this.v = this.v0 * u;
      // the nose comes in as it slows, and the corner that leads stays on the wall: so the tail swings out
      rel = this.turn * ease(t, 0.15); d = this.d0 - this.wid / 2 + (this.wid / 2) * Math.cos(rel) + (this.len / 2) * Math.sin(rel); this.contact(d);
    } else {
      const h = this.hard, back = Math.max(0, t - 0.04); this.v = 0;
      this.s = this.s0 + h * (WRECK.into * clamp(t / 0.04, 0, 1) - WRECK.recoil * ease(back, 0.13));
      rel = this.turn * (1 - Math.exp(-t / 0.13) * Math.cos(6 * t)); d = this.d0 + 0.7 * (this.len / 2) * Math.sin(rel);      // (round its nose, not round its middle)
    }
    const at = q.at(clamp(this.s, 0, q.len), d, AT);
    p.x = at.x; p.y = at.y; p.z = at.z; p.psi = at.h + rel; p.s = this.s; p.d = d; p.vx = this.v; p.vy = 0; p.r = 0;
  }

  /** m the front barrier has given, and the side's */
  get give() { return this.on && !this.side ? WRECK.give * this.hard * clamp(this.t / 0.045, 0, 1) : 0; }
  get scrape() { return this.on && this.side ? WRECK.scrape * this.hard * clamp(this.t / 0.06, 0, 1) : 0; }
  /** 0..1: what is left of the blow, for the camera */
  get jolt() { return !this.on ? 0 : this.side ? 0.55 * Math.max(Math.exp(-this.t / 0.2), 0.6 * (this.v / Math.max(1, this.v0))) * this.hard : Math.exp(-this.t / 0.17) * this.hard; }
}
