// Pursuit's heat bar (the brief's section 1). It always fills with time and fills faster for driving like you mean it:
// over the floor, clean passes and near misses, passing close between two cars, nitro. Heat 5 is the plateau the player
// tries to hold: the clock runs there, each second is worth more while a unit is close behind, and nobody on you for
// `hold.cool` s cools it to Heat 4 (a warning first). Pure logic: no three.js, nothing allocated while driving.

import { clamp } from '../util';
import { CHASE } from './table';

export type Feat = 'pass' | 'near' | 'thread' | 'nitro' | 'chain';

export class HeatBar {
  bar = 1;                    // 1..5: the heat and how far along to the next
  peak = 1;                   // the highest heat this run has reached
  held = 0;                   // s at Heat 5 this run (the clock: it waits while the heat is cooled)
  best = 0;                   // s of the longest stretch at Heat 5
  stretch = 0;                // s of the stretch running now
  worth = 1;                  // what a second at Heat 5 is worth (x1 to x hold.most)
  lost = 0;                   // s with nobody on you at Heat 5
  cools = 0;                  // times it cooled
  cooled = false;             // on the way back up from a cooling
  since = 0;                  // s since this heat came
  reachedAt = -1;             // the run's time Heat 5 first came

  get heat() { return Math.min(5, Math.floor(this.bar + 1e-9)); }
  /** 0..1 of the way to the next heat (1 at Heat 5) */
  get frac() { return this.heat >= 5 ? 1 : this.bar - this.heat; }
  /** s left before the heat cools, once the warning is up; -1 while nobody needs warning */
  get losing() { return this.heat >= 5 && this.lost >= CHASE.hold.warn ? Math.max(0, CHASE.hold.cool - this.lost) : -1; }

  reset(heat = 1) {
    this.bar = this.peak = heat; this.held = this.best = this.stretch = this.lost = this.cools = this.since = 0;
    this.worth = 1; this.cooled = false; this.reachedAt = heat >= 5 ? 0 : -1;
  }
  /** the heat set from outside (the suite, a difficulty): the bar follows it */
  set(heat: number) {
    if (heat === this.heat) return;
    this.bar = heat; this.since = 0; this.lost = 0; this.cooled = false; this.peak = Math.max(this.peak, heat);
  }

  // the most the bar may show this long into a heat: a heat lasts at least bar.minHeat s
  private cap(to: number) {
    const h = this.heat;
    if (h >= 5) return 5;
    const min = this.cooled ? CHASE.bar.minHeat * 0.6 : CHASE.bar.minHeat;
    return Math.min(to, h + (this.since < min ? 0.999 : 1));
  }

  /** a feat: the bar jumps, up to a hair short of the next heat: the step itself is always tick's, so nobody misses it */
  feat(f: Feat) { const h = this.heat; if (h < 5) this.bar = Math.max(this.bar, Math.min(h + 0.999, this.bar + CHASE.bar[f])); }

  /**
   * One step. `over`: m/s over the floor (negative under it), `floorOn` false where no floor applies (it then counts as
   * driving at it); `near`: m to the nearest unit behind or beside you (-1 none); `t`: the run's time.
   * `idle`: hiding: the clock waits and the seconds are worth nothing more.
   * Returns +1 when the heat went up, -1 when it cooled, else 0.
   */
  tick(dt: number, t: number, over: number, near: number, idle = false): number {
    const B = CHASE.bar, H = CHASE.hold, was = this.heat;
    this.since += dt;
    if (was >= 5) {
      if (!idle) { this.held += dt; this.stretch += dt; } this.best = Math.max(this.best, this.stretch);
      const on = !idle && near >= 0 && near <= H.follow;
      this.worth = clamp(this.worth + (on ? H.grow : -H.fade) * dt, 1, H.most);
      if (near >= 0 && near <= H.lose) this.lost = 0;
      else this.lost += dt;
      if (this.lost >= H.cool) {
        this.bar = B.backFrom; this.cooled = true; this.cools++; this.lost = 0; this.since = 0; this.stretch = 0; this.worth = 1;
        return -1;
      }
      return 0;
    }
    this.lost = 0;
    let rate = this.cooled ? (5 - B.backFrom) / B.back : 4 / B.slow;
    if (over >= 0) rate += B.over + B.overMore * clamp(over / (B.overMph / 2.236936), 0, 1);
    // (time alone is never held back: only what driving adds waits for the heat's shortest time)
    this.bar = Math.max(this.bar, this.cap(this.bar + rate * dt));
    const h = this.heat;
    if (h > was) {
      this.bar = h; this.since = 0; this.peak = Math.max(this.peak, h);
      if (h >= 5) { this.cooled = false; this.stretch = 0; this.worth = 1; if (this.reachedAt < 0) this.reachedAt = t; }
      return 1;
    }
    return 0;
  }

  /** points a second for staying ahead */
  get rate() { return CHASE.hold.points * this.heat * (this.heat >= 5 ? this.worth : 1); }
}

/** the clock as the player reads it: 1:24 */
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
