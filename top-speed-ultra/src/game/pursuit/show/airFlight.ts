// How the aircraft fly (pure: no picture, nothing allocated while driving). A helicopter holds a place over the road
// ahead of you and swings toward it like a thing with weight; the two jets keep the clock of the rules (pursuit/Air.ts):
// overhead exactly at the boom. Places are world metres; `car` is where your car is drawn.

import type { Path } from '../../world/Path';
import { clamp, lerp } from '../../util';

export interface Car { x: number; y: number; z: number; psi: number; v: number; path: Path; s: number }
const P = { x: 0, y: 0, z: 0, h: 0 };
/** a place over the road `ahead` of you, `d` across it; past the road's end it runs straight on */
export function over(c: Car, ahead: number, d: number, out: { x: number; y: number; z: number; h: number }) {
  const s = c.s + ahead, e = clamp(s, 0, c.path.len); c.path.at(e, d, out);
  if (s !== e) { out.x += Math.sin(out.h) * (s - e); out.z += Math.cos(out.h) * (s - e); }
  return out;
}
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface Station { ahead: number; side: number; up: number; sway: number; crab: number }
/** where each helicopter flies: metres ahead of you, across the road, over it; how far it swings; how it stands across its way */
export const STATIONS: Record<'road' | 'street', { news: Station; news4: Station; cop: Station }> = {
  road: { news: { ahead: 210, side: -64, up: 58, sway: 26, crab: -1.0 }, news4: { ahead: 300, side: -105, up: 84, sway: 30, crab: -1.0 }, cop: { ahead: 84, side: 9, up: 27, sway: 10, crab: 0.85 } },
  street: { news: { ahead: 170, side: -16, up: 74, sway: 10, crab: -1.0 }, news4: { ahead: 230, side: -20, up: 92, sway: 10, crab: -1.0 }, cop: { ahead: 72, side: 3, up: 27, sway: 5, crab: 0.8 } },
};

export class Heli {
  on = false; here = false;                          // wanted; still in the picture
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0; roll = 0; // its pose
  private rx = 0; private ry = 0; private rz = 0; private vx = 0; private vy = 0; private vz = 0;   // from your car, and how that moves
  private t = 0; private gone = 0;
  constructor(private seed: number, private from: { ahead: number; side: number; up: number }) {}
  clear() { this.on = this.here = false; this.gone = 0; }
  tick(dt: number, want: boolean, c: Car, st: Station) {
    if (want && !this.here) {                         // it joins from where it was waiting
      over(c, this.from.ahead, this.from.side, P);
      this.rx = P.x - c.x; this.ry = P.y - c.y + this.from.up; this.rz = P.z - c.z; this.vx = this.vy = this.vz = 0; this.yaw = c.psi; this.pitch = this.roll = 0; this.here = true; this.gone = 0;
    }
    this.on = want; if (!this.here) return;
    this.t += dt; const t = this.t + this.seed;
    this.gone = want ? 0 : this.gone + dt;            // called off: up, back and away, then gone
    if (this.gone > 4.5) { this.here = false; return; }
    const g = this.gone, swing = Math.sin(t * 0.31) * 0.7 + Math.sin(t * 0.17 + 1.3) * 0.3;
    over(c, st.ahead + 9 * Math.sin(t * 0.23) + g * 40, st.side + st.sway * swing + g * 22 * Math.sign(st.side || 1), P);
    const wx = P.x - c.x, wz = P.z - c.z, wy = Math.max(P.y, c.y) - c.y + st.up + 1.6 * Math.sin(t * 0.7) + g * g * 9;
    // critically damped, 1.1 rad/s: settled in about 4 s, never past its place. In small steps, so a slow frame is no jolt
    const w = 1.5, n = Math.max(1, Math.ceil(dt / 0.034)), h = dt / n; let ax = 0, az = 0;
    for (let i = 0; i < n; i++) {
      ax = w * w * (wx - this.rx) - 2 * w * this.vx; const ay = w * w * (wy - this.ry) - 2 * w * this.vy; az = w * w * (wz - this.rz) - 2 * w * this.vz;
      this.vx += ax * h; this.vy += ay * h; this.vz += az * h; this.rx += this.vx * h; this.ry += this.vy * h; this.rz += this.vz * h;
    }
    this.x = c.x + this.rx; this.y = c.y + this.ry; this.z = c.z + this.rz;
    const yaw = P.h + st.crab * (0.8 + 0.2 * Math.sin(t * 0.13));                     // it crabs along, its flank to the road
    this.yaw += turn(yaw - this.yaw) * (1 - Math.exp(-dt * 1.4));
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), lean = clamp(c.v / 70, 0, 1) * 0.16, k = 1 - Math.exp(-dt * 2.5), dy = P.h - this.yaw;
    const fwd = clamp((ax * sy + az * cy) * 0.02, -0.16, 0.16), left = clamp((ax * cy - az * sy) * 0.02, -0.2, 0.2);
    this.pitch += (lean * Math.cos(dy) + fwd - this.pitch) * k; this.roll += (-lean * Math.sin(dy) - left - this.roll) * k;   // (nose down to go: into its way, whichever way it faces)
  }
}

export const PASS = { own: 175, faster: 150, up: { road: 34, street: 66 }, leadB: 26, sideA: -7, sideB: 11, after: 4.2 };
/** the pair: each has its place and its attitude; `u`: s from the boom (negative: still coming) */
export class Pair {
  state: 'none' | 'in' | 'out' = 'none';
  u = 0; dir = 1;                                     // 1: over you from behind, going your way; -1: at you from ahead
  y0 = 0; hx = 0; hz = 1; psi = 0;
  readonly a = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }; readonly b = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  boomed = false;                                     // true for the one frame of the boom
  private passes = 0; private vx = 0; private vz = 0; private ox = 0; private oy = 0; private oz = 0; private up = 34;
  clear(passes = 0) { this.state = 'none'; this.passes = passes; this.boomed = false; }
  /** `called`, `left`, `passes`: the rules' own clock (Jets.called, Jets.in, Jets.passes) */
  tick(dt: number, called: boolean, left: number, passes: number, c: Car, street: boolean) {
    this.boomed = false;
    if (called && this.state !== 'in') {
      // the first comes at you from ahead (you see it all the way in), the next from behind (you see its fire go): in turn
      this.state = 'in'; this.dir = passes % 2 === 0 ? -1 : 1; this.u = -left; this.psi = c.psi; this.up = PASS.up[street ? 'street' : 'road']; this.passes = passes;
    }
    if (this.state === 'none') return;
    this.u += dt;
    if (this.state === 'in') {
      if (called) this.u = Math.min(-0.001, this.u + (-left - this.u) * Math.min(1, dt * 8));   // (the frames' clock kept on the rules')
      const h = c.path.heading(clamp(c.s, 0, c.path.len));
      this.psi += turn(h - this.psi) * (1 - Math.exp(-dt * 3));
      this.hx = Math.sin(this.psi); this.hz = Math.cos(this.psi);
      this.ox = c.x; this.oy = c.y; this.oz = c.z;
      const go = this.dir > 0 ? c.v + PASS.faster : -PASS.own; this.vx = this.hx * go; this.vz = this.hz * go;
      if (passes > this.passes) { this.passes = passes; this.state = 'out'; this.u = 0; this.boomed = true; }
      else if (!called) { this.state = 'out'; this.u = 1.2; this.ox -= this.vx * 1.2; this.oz -= this.vz * 1.2; }        // (called off: they pull up and go)
    }
    if (this.state === 'out' && this.u > PASS.after) { this.state = 'none'; return; }
    this.place(this.a, 0, PASS.sideA, c, street); this.place(this.b, PASS.leadB, street ? 4 : PASS.sideB, c, street);
  }
  private place(o: Pair['a'], lag: number, side: number, c: Car, street: boolean) {
    const D = this.dir, u = this.u, out = this.state === 'out';
    // on the way in: measured from you, so they are over you on the beat; after it: at their own speed
    const rel = D > 0 ? PASS.faster : PASS.own + c.v, sd = street ? side * 0.5 : side;
    const along = out ? -D * lag : D * (rel * u - lag);
    o.x = this.ox + (out ? this.vx * u : 0) + this.hx * along - this.hz * sd; o.z = this.oz + (out ? this.vz * u : 0) + this.hz * along + this.hx * sd;
    const climb = out ? 5 * u * u + 2.2 * u * u * u : 0, dive = out ? 0 : 5.5 * u * u;
    o.y = this.oy + this.up + (side > 0 ? 3 : 0) + climb + dive;
    o.yaw = this.psi + (D > 0 ? 0 : Math.PI);
    o.pitch = out ? -Math.min(0.5, 0.06 + 0.13 * u) : lerp(0, 0.16, clamp(-u / 3, 0, 1));    // (nose down is +)
    const s = side > 0 ? 1 : -1;
    o.roll = out ? s * D * Math.min(1.25, Math.max(0, u - 0.5) * 0.9) : 0.05 * Math.sin(u * 5 + side);   // (they break away from each other)
    if (out && u > 0.5) { const w = (u - 0.5) ** 2 * 14 * s; o.x -= this.hz * w; o.z += this.hx * w; }
  }
}
