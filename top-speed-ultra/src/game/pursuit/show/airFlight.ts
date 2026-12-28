// How the aircraft fly (pure: no picture, nothing allocated while driving). A helicopter holds a place over the road
// ahead of you and swings toward it like a thing with weight; the two jets keep the clock of the rules (pursuit/Air.ts):
// overhead exactly at the boom. Places are world metres; `car` is where your car is drawn.

import type { Path } from '../../world/Path';
import { clamp, lerp } from '../../util';

export interface Car { x: number; y: number; z: number; psi: number; v: number; path: Path; s: number; d: number }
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
export const STATIONS: Record<'road' | 'street' | 'roadWide' | 'streetWide', { news: Station; news4: Station; cop: Station }> = {
  road: { news: { ahead: 122, side: -30, up: 20.5, sway: 9, crab: -1.0 }, news4: { ahead: 160, side: -42, up: 27, sway: 10, crab: -1.0 }, cop: { ahead: 46, side: 3, up: 13.8, sway: 4, crab: 1.2 } },
  street: { news: { ahead: 122, side: -8, up: 36, sway: 5, crab: -1.0 }, news4: { ahead: 160, side: -11, up: 46, sway: 5, crab: -1.0 }, cop: { ahead: 46, side: 1.5, up: 15, sway: 3, crab: 1.15 } },
  // (upright the news flies low enough to be seen under the rear view and the radio's line)
  // a phone on its side: the mirror hangs over the middle of the sky and the heat box stands to its right, so on a freeway they keep to
  // the gap between the two (GAP, slot()); in Anaheim they fly under them between the buildings
  roadWide: { news: { ahead: 122, side: 62, up: 38, sway: 5, crab: -1.0 }, news4: { ahead: 160, side: 112, up: 50, sway: 5, crab: -1.0 }, cop: { ahead: 46, side: 25, up: 14.5, sway: 3, crab: 1.2 } },
  streetWide: { news: { ahead: 122, side: -8, up: 24, sway: 4, crab: -1.0 }, news4: { ahead: 160, side: -11, up: 29, sway: 4, crab: -1.0 }, cop: { ahead: 46, side: 3, up: 11.5, sway: 3, crab: 1.15 } },
};

/** the free sky of a phone on its side when nobody has measured it: from the rear view's right edge to the heat box's left one, -1..1 of the picture */
export const GAP = { l: 0.2, r: 0.55 };
const ROTOR_M = 6.6, NEWS_IN = 0.8, COP_IN = 0.38;    // m: half of what is seen of one; where in the gap each keeps, 0 its left edge, 1 its right one (the police one a little left of the middle: its tail is on the right)
/** metres to the right of your own line that keep a helicopter `ahead` m on in the gap, and how far it may swing there. `side`: the
 * tangent from the picture's middle to its edge; `back`: how far behind you the camera is */
export function slot(st: Station, news: boolean, gap: { l: number; r: number }, side: number, back: number, out: { at: number; sway: number }) {
  const w = side * (st.ahead + back), mid = lerp(gap.l, gap.r, news ? NEWS_IN : COP_IN);
  out.at = mid * w; out.sway = clamp(Math.min(mid - gap.l, gap.r - mid) * w - ROTOR_M, 0, st.sway); return out;
}

export class Heli {
  on = false; here = false;                          // wanted; still in the picture
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0; roll = 0; // its pose
  private rx = 0; private ry = 0; private rz = 0; private vx = 0; private vy = 0; private vz = 0;   // from your car, and how that moves
  private t = 0; private gone = 0;
  constructor(private seed: number, private from: { ahead: number; side: number; up: number }) {}
  clear() { this.on = this.here = false; this.gone = 0; }
  /** `aside` 0..1: out of the jets' way, up and outward. `keep`: it holds its place in the picture (slot()), not over a lane: whichever
   * lane you take and wherever the road bends, it is in the same piece of sky; there it goes up for the jets, not behind the heat box */
  tick(dt: number, want: boolean, c: Car, st: Station, aside = 0, keep: { at: number; sway: number } | null = null) {
    if (want && !this.here) {                         // it joins from where it was waiting
      over(c, this.from.ahead, this.from.side, P);
      this.rx = P.x - c.x; this.ry = P.y - c.y + this.from.up; this.rz = P.z - c.z; this.vx = this.vy = this.vz = 0; this.yaw = c.psi; this.pitch = this.roll = 0; this.here = true; this.gone = 0;
    }
    this.on = want; if (!this.here) return;
    this.t += dt; const t = this.t + this.seed;
    this.gone = want ? 0 : this.gone + dt;            // called off: up, back and away, then gone
    if (this.gone > 4.5) { this.here = false; return; }
    const g = this.gone, swing = Math.sin(t * 0.31) * 0.7 + Math.sin(t * 0.17 + 1.3) * 0.3;
    const far = st.ahead * (1 + (keep ? 0.04 : 0.09) * Math.sin(t * 0.23)) + g * 40, off = g * 22 * Math.sign(st.side || 1);
    over(c, far, st.side + st.sway * swing + off + aside * 17 * Math.sign(st.side || 1), P);
    if (keep) { const h = c.path.heading(clamp(c.s, 0, c.path.len)), l = keep.at + keep.sway * swing + off, sn = Math.sin(h), cs = Math.cos(h); P.x = c.x + sn * far - cs * l; P.z = c.z + cs * far + sn * l; }
    const wx = P.x - c.x, wz = P.z - c.z, wy = Math.max(P.y, c.y) - c.y + st.up + aside * (keep ? 2.5 : 9) + 1.6 * Math.sin(t * 0.7) + g * g * 9;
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

// The pass. They come from behind and go away in front of you, every time: two jets this fast coming at you are over your
// roof within a second of being big enough to know, where two going your way, held back for a moment, stand in the
// windscreen for three and more. So: over you on the boom, down low over the road ahead, their fire toward you; then up and apart.
export const PASS = { up: { road: 27, street: 34 }, low: { road: 13, street: 20 }, lowSeat: { road: 10.2, street: 14.5 }, rise: 2.9, side: { road: 10.5, street: 9.5 }, leadB: 13, apart: 3.8, after: 5.2, size: 1.6 };
/** metres they are ahead of you, `u` s from the boom: quick over the roof, then held in front of you, then gone */
export const lead = (u: number, low = false) => (u < 0 ? 80 * u : (low ? 21 * u + 97 * (1 - Math.exp(-2.8 * u)) : 29 * u + 47 * (1 - Math.exp(-2.3 * u))) + (u > PASS.apart ? 55 * (u - PASS.apart) ** 2 : 0));
/** s after the boom that they are down over the road in front of you: in the windscreen, and under the mirror of a phone on its side, within half a second */
export const DOWN_S = 0.6, DOWN_LOW_S = 0.46;
const HOLD = 0.8;                                     // s at most that the pass waits over a bridge you are under at the boom
const ON: Car = { x: 0, y: 0, z: 0, psi: 0, v: 0, path: null as unknown as Path, s: 0, d: 0 }, N2 = { x: 0, y: 0, z: 0, h: 0 };
/** the pair: each has its place and its attitude; `u`: s from the boom (negative: still coming) */
export class Pair {
  state: 'none' | 'in' | 'out' = 'none';
  u = 0;
  readonly a = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }; readonly b = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  boomed = false;                                     // true for the one frame of the boom
  private passes = 0; private held = 0; low = false;
  clear(passes = 0) { this.state = 'none'; this.passes = passes; this.boomed = false; }
  /** `low`: a view with little sky (the seat, a phone on its side): they are down and further out sooner. `under`: a deck is over you.
   * `called`, `left`, `passes`: the rules' own clock (Jets.called, Jets.in, Jets.passes) */
  tick(dt: number, called: boolean, left: number, passes: number, c: Car, street: boolean, low = false, under = false) {
    this.boomed = false;
    if (called && this.state !== 'in') { this.state = 'in'; this.u = -left; this.passes = passes; this.held = 0; this.low = low; }
    if (this.state === 'none') return;
    this.u += dt;
    if (this.state === 'in') {
      if (called) this.u = Math.min(-0.001, this.u + (-left - this.u) * Math.min(1, dt * 8));   // (the frames' clock kept on the rules')
      ON.path = c.path; ON.s = c.s; ON.d = street ? 0 : c.d;
      if (passes > this.passes) { this.passes = passes; this.state = 'out'; this.u = 0; this.boomed = true; }
      else if (!called) { this.state = 'none'; return; }                                      // (called off while still behind you: they never come)
    } else {
      // over the road as it was under you at the boom, wherever you turn off; measured from you, so braking or a nitro does not lose them
      ON.s += c.v * dt;
      if (under && this.held < HOLD && this.u < 0.3) { this.held += dt; this.u -= dt; }          // (a deck over you hides them: they wait for you to come out of it)
      if (this.u > PASS.after) { this.state = 'none'; return; }
    }
    this.place(this.a, 0, -1, street); this.place(this.b, PASS.leadB, 1, street);
  }
  private place(o: Pair['a'], lag: number, side: number, street: boolean) {
    const u = this.u, k = street ? 'street' : 'road', w = Math.max(0, u - PASS.apart), at = lead(u, this.low) - lag * (u > 0 ? (this.low ? 0.5 : 1) : 0.4) , down = clamp(u / (this.low ? DOWN_LOW_S : DOWN_S), 0, 1);
    over(ON, at, ON.d + side * (PASS.side[k] + w * w * 16), N2); const h = N2.h; over(ON, at + 45, 0, P); const bend = turn(P.h - h);
    o.x = N2.x; o.z = N2.z;
    o.y = N2.y + lerp(PASS.up[k], (this.low ? PASS.lowSeat : PASS.low)[k], down * down * (3 - 2 * down)) + (this.low ? PASS.rise * clamp((u - 0.8) / 1.8, 0, 1) : 0) + (u < 0 ? 5 * u * u : 0) + (side > 0 ? (this.low ? 0.9 : 1.8) : 0) + 0.35 * Math.sin(u * 3.1 + side) + 13 * w * w + 9 * w * w * w;
    o.yaw = h + bend * 0.4 - side * Math.min(0.5, w * 0.5);
    o.pitch = -0.05 + 0.1 * Math.sin(Math.PI * down) - Math.min(0.5, w * 0.55);              // (nose down is +)
    o.roll = clamp(-bend * 2.2, -0.5, 0.5) + 0.05 * Math.sin(u * 2.3 + side) + side * Math.min(1.2, w * 1.5);   // (into the bend; then away from each other)
  }
}
