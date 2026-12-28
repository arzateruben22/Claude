// What the chase does to your own car: the tyres after a spike strip, and nitro. Both act through forces the physics
// already takes (CarPhysics.ext, a yaw rate, the grip), written each step after the car's own systems, so nothing in
// Physics.ts changes. Pure logic, no allocation.

import { clamp, MPH } from '../util';
import { CHASE } from './table';
import type { CarPhysics } from '../vehicle/Physics';

/** the tyres: gone for `flat` s after a strip, then back (run-flats). It hurts; it never ends a run by itself. */
export class Tyres {
  flat = 0;                   // s left without them
  immune = 0;                 // s left that a strip can't hit the new ones
  hits = 0;
  cap = 0;                    // m/s: a lower top than the car's share of it, for who keeps hiding (0: none)
  private w = 0;              // the wobble's clock
  private side = 1;
  private was = -1; private own = 0;                    // the speed at the last step and what this took off it then (m/s2)
  reset() { this.flat = this.immune = this.hits = this.w = this.cap = 0; this.side = 1; this.was = -1; this.own = 0; }
  /** over a strip: false when nothing happens (already on the rims, or just back) */
  hit(secs = CHASE.spikes.flat, cap = 0) {
    if (this.flat > 0 || this.immune > 0) return false;
    this.flat = secs; this.cap = cap; this.w = 0; this.was = -1; this.own = 0; this.hits++; this.side = this.hits % 2 ? 1 : -1;
    return true;
  }
  tick(dt: number) {
    if (this.flat > 0) { this.flat -= dt; if (this.flat <= 0) { this.flat = 0; this.immune = CHASE.spikes.immune; } }
    else if (this.immune > 0) this.immune = Math.max(0, this.immune - dt);
  }
  /** One step's forces: slows the car to `top` of its own top speed at up to `drag` whatever its engine does, wobbles it,
   * takes some grip. What the engine (or a thruster) still gains is measured from the last step and taken off as well:
   * rims put no power down, in the slowest car and the quickest alike. The brakes and the air are left as they are. */
  drive(dt: number, p: CarPhysics, mass: number, topOwn: number, top = CHASE.spikes.top) {
    if (this.flat <= 0) return;
    const S = CHASE.spikes, cap = this.cap > 0 ? Math.min(this.cap, topOwn * top) : topOwn * top;
    this.w += dt;
    const pull = this.was >= 0 && dt > 0 ? clamp((p.vx - this.was) / dt + this.own, 0, S.pull) : 0;
    this.own = p.vx > cap ? Math.min(S.drag, (p.vx - cap) * S.ease) + pull : 0;
    p.ext.fx -= mass * this.own; this.was = p.vx;
    p.grip *= S.grip;
    // (a beat that comes and goes, so it can be held: it averages to nothing and never grows)
    if (p.vx > 8 && !p.airborne) p.r += this.side * S.wobble * Math.sin(2 * Math.PI * S.wobbleHz * this.w) * Math.min(1, this.flat) * dt;
  }
}

/** how planted a car is at this speed in Pursuit, times its own grip. A bend asks for v squared: at 160 to 200 mph an ordinary freeway
 *  bend took nearly all of a full thumb, so nothing was left to change lanes with (owner, 2026-12-23: "the steering sometimes gets hard to
 *  sway when on pursuit mode super fast"). The same for every car; nothing under `from`, and never on top of the nitro's, which is more */
export function planted(v: number) { const H = CHASE.planted, t = clamp((v - H.from) / (H.full - H.from), 0, 1); return 1 + (H.grip - 1) * t * t * (3 - 2 * t); }

/** nitro: a canister swung through fires at once. Another while it burns, or within `chain` s after, chains and burns hotter. */
export class Burn {
  left = 0;                   // s of it left
  link = 0;                   // 1 the first, 2 and 3 the links of a chain (0 none)
  cold = 0;                   // s since it went out
  taken = 0; chains = 0;
  reset() { this.left = this.link = this.taken = this.chains = 0; this.cold = 1e9; }
  /** out for good: the run is over (nothing counts it down any more) */
  out() { this.left = this.link = 0; this.cold = 1e9; }
  /** fires; true when it chained */
  fire(burn = CHASE.nitro.burn) {
    const N = CHASE.nitro, on = this.left > 0 || this.cold <= N.chain;
    this.taken++;
    if (on) { this.link = Math.min(N.links, this.link + 1); this.left = Math.min(burn * 2, this.left + burn); this.chains++; }
    else { this.link = 1; this.left = burn; }
    this.cold = 0;
    return on;
  }
  tick(dt: number) {
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) { this.left = 0; this.cold = 0; } }
    else { this.cold += dt; if (this.cold > CHASE.nitro.chain) this.link = 0; }
  }
  /** its grip is on: it burns, or went out less than `glow` s ago */
  get grips() { return this.left > 0 || this.cold < CHASE.nitro.glow; }
  /** how fast it can push this car (m/s) */
  most(topOwn: number, mph = CHASE.nitro.mph) { return topOwn + (mph + CHASE.nitro.moreMph * Math.max(0, this.link - 1)) / MPH; }
  /** one step's push: brutal, and gone by the top it allows */
  drive(p: CarPhysics, mass: number, topOwn: number, push = CHASE.nitro.push, mph = CHASE.nitro.mph, brake = 0) {
    // (planted while it burns and just after, so the lane change that comes with it is still yours)
    if (this.grips) p.grip *= CHASE.nitro.grip;
    if (this.left <= 0) return;
    const a = push + CHASE.nitro.more * (this.link - 1);
    if (brake > 0.3) return;                                      // (your foot on the brake holds it back: it burns on, but does not push)
    p.ext.fx += mass * a * clamp((this.most(topOwn, mph) - p.vx) / 6, 0, 1);
  }
}
