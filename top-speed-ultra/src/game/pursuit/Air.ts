// What is overhead (the brief's section 2, "in the air"), as rules; the pictures and the sounds come after.
//
// The searchlight (Heat 4 on). A light hunts for you on the road: it follows where you were a moment ago, so a hard weave
// leaves it behind, and it can't see through an overpass or into a truck's shadow. Locked on you, the units close in
// quicker; shaken off, slower, until it finds you again. At Heat 5 it is quicker, wider and back sooner.
//
// The jets (Heat 5). Two of them come over low every 35 to 50 s, called on the radio 3 s ahead. The boom shakes the car,
// sends the traffic to the shoulders and makes the police back off: for a few seconds the road is open. Nothing explodes
// and nobody is hurt.
// Pure logic, nothing allocated while driving.

import type { Path } from '../world/Path';
import type { Network } from '../world/Network';
import type { PlayerView, Traffic } from '../traffic/Traffic';
import { clamp, lerp, rng } from '../util';
import { CHASE } from './table';

export type LightState = 'off' | 'hunting' | 'locked' | 'lost';
export type Shaken = 'weave' | 'bridge' | 'truck';

export class Searchlight {
  state: LightState = 'off';
  d = 0; ds = 0;                 // its middle on the road: the offset across it, metres ahead of you
  r = 0;                         // its radius
  why: Shaken | '' = '';         // what shook it off last
  locks = 0; shakes = 0; lockedS = 0;
  private t = 0; private on = 0; private shade = 0; private seen = 0; private check = 0; private under = false;

  reset() { this.state = 'off'; this.d = this.ds = this.r = 0; this.why = ''; this.locks = this.shakes = this.lockedS = 0; this.t = this.on = this.shade = this.seen = this.check = 0; this.under = false; }
  /** the road under it changed (a street corner): its offsets with it */
  shift(d: number) { this.d += d; this.seen += d; }
  /** the units' closing speed against their own */
  get close() { return this.state === 'locked' ? CHASE.light.close : this.state === 'lost' ? CHASE.light.dark : 1; }

  tick(dt: number, heat: number, v: PlayerView, T: Traffic, net: Network | null, r = CHASE.light.r[heat], shake = CHASE.light.shake[heat]) {
    const L = CHASE.light;
    if (heat < L.from) { this.state = 'off'; return; }
    this.r = r;
    if (this.state === 'off') { this.state = 'hunting'; this.d = v.d + 14; this.ds = 30; this.seen = v.d; this.on = 0; }
    this.t += dt;
    // where it thinks you are: your place across the road, `lag` s late
    this.seen += (v.d - this.seen) * (1 - Math.exp(-dt / L.lag));
    this.check -= dt;
    if (this.check <= 0) { this.check = 0.1; this.under = this.covered(v, net); }
    // a truck beside you, or right ahead or behind in the next lane: its shadow
    let truck = false;
    for (const c of T.cars) if (c.path === v.path && c.cls >= 5 && !c.cop && Math.abs(c.s - v.s) < T.classes[c.cls].len / 2 + 3 && Math.abs(c.d - v.d) < 5.4) { truck = true; break; }
    this.shade = truck ? this.shade + dt : Math.max(0, this.shade - 2 * dt);
    if (this.state === 'lost') {
      this.on += dt;
      this.d += clamp(v.d + 9 * Math.sin(this.t * 1.1) - this.d, -L.speed * dt, L.speed * dt); this.ds = 26 * Math.sin(this.t * 0.8);
      if (this.on >= L.lost[heat] && !this.under) { this.state = 'hunting'; this.on = 0; }
      return;
    }
    const want = this.state === 'locked' ? this.seen : this.seen + 7 * Math.sin(this.t * 1.7) * Math.max(0, 1 - this.t * 0.05);
    this.d += clamp(want - this.d, -L.speed * dt, L.speed * dt);
    this.ds += (0 - this.ds) * (1 - Math.exp(-dt * 0.9));
    const off = Math.abs(v.d - this.d), hid = this.under ? 'bridge' : this.shade > L.truck ? 'truck' : '';
    if (this.state === 'hunting') {
      this.on = !hid && Math.hypot(off, this.ds) < r ? this.on + dt : 0;
      if (this.on >= L.lock[heat]) { this.state = 'locked'; this.on = 0; this.locks++; }
    } else {
      this.lockedS += dt;
      if (hid || off > shake) { this.state = 'lost'; this.on = 0; this.shakes++; this.why = hid || 'weave'; }
    }
  }
  private hits = [];
  // is a street bridge or another road's deck over you?
  private covered(v: PlayerView, net: Network | null) {
    if (!net) return false;
    const y = v.y - v.altitude;
    for (const o of net.overpasses) {
      if (Math.abs((o.ax + o.bx) / 2 - v.x) > 90 || Math.abs((o.az + o.bz) / 2 - v.z) > 90) continue;
      const ex = o.bx - o.ax, ez = o.bz - o.az, L2 = ex * ex + ez * ez || 1, u = clamp(((v.x - o.ax) * ex + (v.z - o.az) * ez) / L2, 0, 1);
      if (Math.hypot(v.x - (o.ax + ex * u), v.z - (o.az + ez * u)) < o.w / 2 + 2 && o.y - y > 3 && o.y - y < 30) return true;
    }
    for (const h of net.near(v.x, v.z, 6, this.hits)) {
      const q: Path = h.path;
      if (q === v.path || h.s < 0 || h.s > q.len || h.d < q.paveL || h.d > q.paveR) continue;
      const up = q.height(h.s) - y;
      if (up > 3 && up < 30) return true;
    }
    return false;
  }
}

export class Jets {
  next = 1e9;                    // the run time of the next pass overhead
  called = false;                // the radio has called it
  passes = 0;
  open = 0;                      // s the road is still open
  private r = rng(1);
  reset(seed: number) { this.r = rng(seed); this.next = 1e9; this.called = false; this.passes = 0; this.open = 0; }
  /** Heat 5 came: the first pass soon after; it went: none */
  arm(t: number, on: boolean) { const [a, b] = this.passes ? CHASE.jets.every : CHASE.jets.first; this.next = on ? t + lerp(a, b, this.r()) * (this.passes ? 0.6 : 1) : 1e9; this.called = false; }
  /** s to the pass (large when none is near) */
  in(t: number) { return this.next - t; }
  /** 'call' the moment it is announced, 'boom' the moment they are overhead. `busy`: a wave is at its worst: they wait. */
  tick(dt: number, t: number, busy: boolean): 'call' | 'boom' | '' {
    if (this.open > 0) this.open = Math.max(0, this.open - dt);
    if (!this.called && t >= this.next - CHASE.jets.warn) {
      if (busy) { this.next = t + CHASE.jets.warn + 0.25; return ''; }
      this.called = true; return 'call';
    }
    if (this.called && t >= this.next) {
      this.passes++; this.called = false; this.open = CHASE.jets.open; this.next = t + lerp(CHASE.jets.every[0], CHASE.jets.every[1], this.r());
      return 'boom';
    }
    return '';
  }
}
