// The far left (the brief's section 3): where a driver can hide. On the map's freeways the far left travel lane has
// ordinary traffic; the lane with no cars is the paved left shoulder beside it, 2.4 m wide, where nothing is ever in the
// way (measured 2026-12-21: 450 s at 165 mph without lifting). So "the far left" is both: the car's middle left of the
// first lane line. This is the clock: `sit` s there at a stretch, or `sum` of the last `of` s, and the police lay spikes
// (Strips.ts). Each time you go back the wait is shorter; staying away lengthens it again. Pure logic, no allocation.

import { LANE_W } from '../world/Path';
import { CHASE } from './table';

const SLOT = 0.25, SLOTS = Math.round(CHASE.spikes.of / SLOT);   // the last 20 s in quarter seconds

export class FarLeft {
  at = 0;                     // s there at a stretch
  away = 0;                   // s away since
  level = 0;                  // how many times the wait has been shortened
  private ring = new Float32Array(SLOTS);
  private i = 0;
  private slotT = 0;
  sum = 0;                    // s there in the last `of`
  stay = 0;                   // s there, less twice the s away: how much of a hiding place it is

  reset() { this.at = this.away = this.level = this.i = this.slotT = this.sum = this.stay = 0; this.ring.fill(0); }

  /** is the car's middle in the far left: the first lane or the shoulder left of it */
  static in(d: number, edgeL: number) { return d < edgeL + LANE_W; }
  /** on the shoulder: more than half the car is over the edge line */
  static shoulder(d: number, edgeL: number) { return d < edgeL; }

  /** s at a stretch before the next set, now */
  get wait() { const S = CHASE.spikes; return Math.max(S.soonest, S.sit * Math.pow(S.sooner, this.level)); }
  /** and the share of the last 20 s */
  get most() { const S = CHASE.spikes; return Math.max(S.soonest + 1, S.sum * Math.pow(S.sooner, this.level)); }

  /** one step; `held`: no strip may be laid now (the clock waits, full). Returns true when a strip is due. */
  tick(dt: number, inside: boolean, held: boolean) {
    this.slotT += dt; this.stay = Math.max(0, Math.min(CHASE.spikes.idleMost, this.stay + (inside ? dt : -2 * dt)));
    if (inside) { this.ring[this.i] += dt; this.sum += dt; this.at += dt; this.away = 0; }
    else {
      this.at = Math.max(0, this.at - 2 * dt); this.away += dt;
      if (this.away >= CHASE.spikes.forgive && this.level > 0) { this.level--; this.away = 0; }
    }
    while (this.slotT >= SLOT) {
      this.slotT -= SLOT; this.i = (this.i + 1) % SLOTS;
      this.sum = Math.max(0, this.sum - this.ring[this.i]); this.ring[this.i] = 0;
    }
    if (!inside || held || (this.at < this.wait && this.sum < this.most)) return false;
    this.laid();
    return true;
  }
  /** a strip went down: the clock starts again, and the next one comes sooner */
  laid() { this.at = 0; this.sum = 0; this.ring.fill(0); this.level = Math.min(6, this.level + 1); }
}
