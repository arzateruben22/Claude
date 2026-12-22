// Autopilot (owner, 2026-12-21: "Make a power up to have auto drive as well too for like 10 seconds and let's you collect some
// gems too"; owner-refs/briefs/pursuit-drops-2026-12-21.md section 1): for ten seconds the car drives itself, better than you.
//
// This file is the driver: what it sees (look), the line it takes (planner.ts), its hands and feet (hold), and how it gives the
// car back. It drives the real car through the real physics with the same stick and pedals a player has: the wheel in the
// cockpit turns because the car is being steered. While it drives, the cars near you keep their lanes and the police ease off
// (calm): a plan is only as good as the world's word, and this is the player's moment.
//
//   take()    it has the wheel, from wherever the car is
//   drive()   one 1/120 s step: writes the controls
//   give()    the player touches the brake: straightened and yours within half a second
// It ends by itself after its ten seconds, in a lane that stays clear, straight and fast: at most a second and a half later if
// the way ahead is not clear yet. Nothing random: the proof drives it for hours (tests/pursuit-autopilot.mjs).
import { clamp } from '../util';
import type { Controls } from '../input';
import type { Path } from '../world/Path';
import type { Traffic } from '../traffic/Traffic';
import { CarPhysics, SPEC } from '../vehicle/Physics';
import { DROPS } from './drops-table';
import { KNOTS, Planner, sweep, type Wish } from './planner';

const A = DROPS.autopilot, P = A.plan, G = 9.81;

/** something lying across the road, in that road's own frame: a spike strip */
export interface Hazard { path: Path; s: number; d: number; hl: number; hw: number }
export type PilotEnd = '' | 'done' | 'brake' | 'off';

export class Autopilot {
  on = false;
  t = 0;                                   // seconds since it took the wheel
  giving = -1;                             // seconds since the player asked for the car back (-1: he has not)
  ended: PilotEnd = '';
  coast = -1;                              // seconds since it let go with nobody steering yet (-1: somebody is, or long since)
  hazards: Hazard[] = [];                  // filled by whoever lays them (the crazier Pursuit's spikes)
  readonly plan = new Planner();
  readonly wish: Wish = { lean: 0, left: 0, gems: [], at: 0 };
  private since = 1e9;                     // since the plan in force was made
  private now = { d: 0, vd: 0, ad: 0, jd: 0, v: 0, s: 0 };
  private soon = { d: 0, vd: 0, ad: 0, jd: 0, v: 0, s: 0 };
  private pr = { s: 0, d: 0 };
  private at = { x: 0, y: 0, z: 0, h: 0 };
  // (tests) how it went: the furthest the car was from its line, the closest pass, plans that found nothing clear
  readonly seen = { off: 0, blind: 0 };

  take() {
    this.on = true; this.t = 0; this.giving = this.coast = -1; this.since = 1e9; this.ended = ''; this.on1 = null;
    this.wish.lean = 0; this.wish.gems.length = 0; this.plan.ready = false;
    this.seen.off = this.seen.blind = 0;
  }
  give() { if (this.on && this.giving < 0) this.giving = 0; }
  stop(why: PilotEnd) { this.on = false; this.ended = why; this.coast = why === 'off' ? -1 : 0; }

  /** seconds it still has the wheel for (0 once it is only waiting for a clear lane) */
  get left() { return this.giving >= 0 ? Math.max(0, A.give - this.giving) : Math.max(0, A.secs - this.t); }
  /** the last second: the chime, the lit wheel (0..1) */
  get handing() { return this.on ? clamp(1 - this.left / A.end, 0, 1) : 0; }

  /** the world holds still for the trick: near you nobody starts a lane change, and no patrol car taps or boxes you in */
  calm(T: Traffic, path: Path, s: number) {
    for (const c of T.cars) {
      if (c.path === path && (c.s < s - 90 || c.s > s + 520)) continue;
      if (c.decide < 2) c.decide = 2;                             // (one just finishing a change too: it would start the next as it lands)
      if (c.cop) { c.ram = 0; if (c.ramT !== undefined && c.ramT < 2) c.ramT = 2; }
    }
  }

  /** may `lane` be the only one left open past something laid across the road at `s`, while it drives? Nobody in it that it would have to go
   *  round first, and nobody there as it comes: a way back in behind a car at the last moment is no way. (For whoever lays spikes) */
  fair(T: Traffic, path: Path, p: CarPhysics, lane: number, s: number) {
    const t = (s - p.s) / Math.max(10, p.vx);
    for (const c of T.cars) {
      if (c.path !== path || (path.laneOf(c.d) !== lane && !(c.t >= 0 && c.to === lane))) continue;
      const then = c.s + c.v * t;
      if (then > s - 45 && then < s + 45 || (c.s > p.s - 8 && then < s + 45)) return false;
    }
    return true;
  }

  /** what is on the road: every car on it (or on a road that shares its lanes here), and what lies on it */
  private look(plan: Planner, p: CarPhysics, path: Path, T: Traffic, scale: number) {
    const far = Math.min(900, 160 + p.vx * 7.5), sin = Math.sin(p.psi), cos = Math.cos(p.psi);
    for (const c of T.cars) {
      const cl = T.classes[c.cls];
      if (c.path !== path) {
        const dx = c.x - p.x, dz = c.z - p.z, along = dx * sin + dz * cos;
        if (along < -60 || along > far || Math.abs(dx * cos - dz * sin) > 45 || Math.abs(c.y - (p.y - p.altitude)) > 8) continue;
        this.foreign(plan, p, path, c, along, scale, cl.len / 2, cl.wid / 2);
        continue;
      }
      const ds = c.s - p.s;
      if (ds < -70 || ds > far) continue;
      if (c.t >= 0) {
        // (a long one swings its corners out as it crosses over)
        const takes = c.cop ? 1.1 : c.bold ? 2 : 3, to = path.laneCenter(c.to), swing = (cl.len / 2) * Math.min(0.15, (1.5 * Math.abs(to - c.d)) / (takes * Math.max(8, c.v)));
        plan.add(ds, c.d, c.v * scale, c.acc * scale * scale, cl.len / 2, cl.wid / 2 + Math.min(1.2, swing), to, c.t, Math.max(0, c.sigT) / scale, takes / scale);
      }
      else plan.add(ds, c.d, c.v * scale, clamp(c.acc, -10, 4) * scale * scale, cl.len / 2, cl.wid / 2);
    }
    for (const h of this.hazards) if (h.path === path && h.s > p.s - 5 && h.s < p.s + far) plan.add(h.s - p.s, h.d, 0, 0, h.hl, h.hw, h.d, 0, 0, 0, 0, true);
  }
  // a car on another road: run along that road, and seen from this one. One that never comes near these lanes is left out
  private kS = new Float32Array(KNOTS.length); private kD = new Float32Array(KNOTS.length);
  private foreign(plan: Planner, p: CarPhysics, path: Path, c: Traffic['cars'][number], along: number, scale: number, hl: number, hw: number) {
    let near = false, guess = clamp(p.s + along, 0, path.len);
    for (let j = 0; j < KNOTS.length; j++) {
      const s = Math.min(c.path.len, c.s + c.v * scale * KNOTS[j]), a = c.path.at(s, c.d, this.at), q = path.project(a.x, a.z, guess, this.pr);
      this.kS[j] = q.s - p.s; this.kD[j] = q.d; guess = clamp(q.s, 0, path.len);
      if (q.d > path.edgeL - 2.5 && q.d < path.edgeR + 2.5 && Math.abs(path.height(guess) - a.y) < 2.5) near = true;
      else if (Math.abs(path.height(guess) - a.y) >= 2.5) this.kD[j] += q.d < 0 ? -40 : 40;      // (over or under this road there: not on it)
    }
    if (near) plan.addAlong(this.kS, this.kD, hl, hw + Math.min(1.5, hl * Math.abs(Math.sin(c.h - path.heading(guess)))));
  }
  /** what the engine gives at `v` with the pedal down (the physics' own numbers) */
  readonly pull = (v: number) => Math.min(9, (SPEC.power * SPEC.eff) / (SPEC.mass * Math.max(12, v))) - (0.5 * 1.225 * SPEC.CdA * v * v) / SPEC.mass - SPEC.crr * G;

  /** one step at the wheel. `scale`: the world's pace (Focus Time slows everybody else). Returns false once it has let go */
  drive(dt: number, c: Controls, p: CarPhysics, path: Path, T: Traffic, scale = 1) {
    if (!this.on) return false;
    this.t += dt; this.since += dt;
    if (this.giving >= 0) this.giving += dt;
    // the road under the car as a driver feels it: its direction over a car's length or two, its bend over the next third of a second
    const h = (path.sample(clamp(p.s - 7, 0, path.len), this.rp).h + path.sample(clamp(p.s, 0, path.len), this.rp).h + path.sample(clamp(p.s + 7, 0, path.len), this.rp).h) / 3;
    const rel = Math.atan2(Math.sin(p.psi - h), Math.cos(p.psi - h));
    const v = Math.max(3, p.vx), k = sweep(path, p.s + v * (A.lead + Autopilot.lag(v, p.handling)), Math.max(8, v * 0.16), this.rp), vd = -p.vx * Math.sin(rel) - p.vy * Math.cos(rel);
    this.wish.left = this.left; this.vd = vd;
    if (path !== this.on1) { this.on1 = path; this.plan.ready = false; this.since = 1e9; }      // (another road: another frame)
    if (!this.plan.ready) this.path = v * p.r;
    if (this.since >= P.every) this.replan(p, path, T, scale, vd);
    this.round = this.giving >= 0 && this.clearAhead(p, path) < A.pastIn; if (this.giving < 0) this.rounded = false; else if (this.round) this.rounded = true;
    if (this.over(p, path, k, rel, vd)) return false;
    this.hold(dt, c, p, v, vd, k);
    return true;
  }
  /** the car is the player's again, and he has not turned the wheel yet: it holds its lane for him, its hand opening over the last half
   *  second. The pedals are his. A straight car let go of in a bend would otherwise be in the wall before he has looked up */
  coasting(dt: number, c: Controls, p: CarPhysics, path: Path, T: Traffic, scale: number) {
    if (this.on || this.coast < 0) return;
    this.coast += dt;
    if (this.coast >= A.coast || path !== this.on1) { this.coast = -1; c.steer = 0; return; }
    const gas = c.throttle, brake = c.brake, hand = c.handbrake, t = this.t;
    this.on = true; this.giving = -1; this.t = Math.min(t, A.secs - 1e-3) - dt;       // (not over yet: over() would let go again)
    this.drive(dt, c, p, path, T, scale);
    this.on = false; this.t = t; this.giving = -1;
    c.throttle = gas; c.brake = brake; c.handbrake = hand;
    c.steer *= clamp((A.coast - this.coast) / 0.5, 0, 1);
  }
  private rp = { x: 0, y: 0, z: 0, h: 0, k: 0, slope: 0 };

  /** the plan in force is this old (s) */
  get age() { return this.since; }
  /** what lies ahead, laid out for `plan`, and how the car would start on a new line: from the old one, not from where the car is, so
   *  the line never jumps; from the car itself when that is off its line */
  survey(plan: Planner, p: CarPhysics, path: Path, T: Traffic, scale: number, vd: number) {
    const n = this.now;
    if (this.plan.ready && this.since < 1) this.plan.at(this.since, n); else { n.d = p.d; n.vd = vd; n.ad = 0; }
    if (Math.abs(n.d - p.d) > 0.6) { n.d = p.d; n.vd = vd; n.ad = 0; }
    n.v = Math.max(3, p.vx);
    plan.carriageway(path, p.s, 400);
    plan.lag = Autopilot.lag(Math.max(20, p.vx), p.handling);
    this.look(plan, p, path, T, scale);
    return n;
  }
  /** the same for somebody else's plan (the gem line's scout) */
  scan(plan: Planner, p: CarPhysics, path: Path, T: Traffic, scale: number) { return this.survey(plan, p, path, T, scale, this.vd); }
  private rounded = false; private round = false;                   // asked for the car back just as it goes round somebody: it finishes that first
  private vd = 0;                          // m/s sideways, to the right
  private on1: Path | null = null;         // the road the plan in force is drawn on
  private replan(p: CarPhysics, path: Path, T: Traffic, scale: number, vd: number) {
    const n = this.survey(this.plan, p, path, T, scale, vd);
    this.wish.at = p.s;
    const on = this.plan.ready && this.since < 1 && Math.abs(this.plan.at(this.since, this.soon).d - n.d) < 1e-3;      // (still on its line)
    if (!this.plan.plan(n.d, n.vd, n.ad, n.v, this.pull, SPEC.halfL, SPEC.halfW, this.wish, on ? this.since : -1)) this.seen.blind++;
    this.since = 0;
  }
  /** its time is up and the car can be given back: straight, in its lane, nobody close ahead */
  private over(p: CarPhysics, path: Path, k: number, rel: number, vd: number) {
    const early = this.giving >= 0;
    if (early ? this.giving < 0.12 : this.t < A.secs) return false;
    const last = early ? this.giving >= A.give + (this.rounded || Math.abs(rel) > 0.03 ? A.giveMore : 0) : this.t >= A.secs + A.more;
    if (!last && !(early ? !this.round && Math.abs(rel) < 0.02 && Math.abs(vd) < 0.6 : this.settled(p, path, k, rel, vd))) return false;
    this.stop(early ? 'brake' : 'done');
    return true;
  }
  settled(p: CarPhysics, path: Path, k: number, rel: number, vd: number) {
    const mid = path.laneCenter(path.laneOf(p.d));
    return Math.abs(rel) < 0.02 && Math.abs(vd) < 0.35 && Math.abs(p.d - mid) < 0.5 && Math.abs(k) * p.vx * p.vx < 4.5 && this.clearAhead(p, path) > 2.6;
  }
  /** seconds until the car would meet anything in its own lane, as things are now */
  clearAhead(p: CarPhysics, path: Path, T: Traffic | null = this.T) {
    let best = 99;
    if (T) for (const c of T.cars) {
      if (c.path !== path || c.s < p.s) continue;
      const cl = T.classes[c.cls], w = cl.wid / 2 + SPEC.halfW + 0.25;
      if (Math.abs(c.d - p.d) > w && !(c.t >= 0 && Math.abs(path.laneCenter(c.to) - p.d) < w)) continue;
      const gap = c.s - p.s - cl.len / 2 - SPEC.halfL, dv = p.vx - c.v;
      best = Math.min(best, dv > 0.5 ? gap / dv : gap < 8 ? 0 : 99);
    }
    for (const h of this.hazards) if (h.path === path && h.s > p.s && Math.abs(h.d - p.d) < h.hw + SPEC.halfW + 0.2) best = Math.min(best, (h.s - p.s) / Math.max(1, p.vx));
    return best;
  }
  T: Traffic | null = null;

  // ------------------------------------------------------------------------------------------------- hands and feet
  // A car turns its nose at once and its path a quarter to a third of a second later, while it settles onto its tyres: longer the
  // heavier and the faster it is (the physics' own numbers: the weight on its tyres' stiffness, and the stability control's hand
  // on the slide). A good driver turns in early by exactly that. `path` follows how far the car's path has come round.
  static lag(v: number, handling: number) { return 1 / ((SPEC.Cf + SPEC.Cr) / (SPEC.mass * Math.max(20, v)) + 2.2 * (1 - handling) * (1 - handling)); }
  private path = 0;
  private hold(dt: number, c: Controls, p: CarPhysics, v: number, vd: number, k: number) {
    const t = this.since, now = this.plan.at(t, this.now), soon = this.plan.at(t + A.lead, this.soon), lag = Autopilot.lag(v, p.handling);
    const off = Math.abs(now.d - p.d);
    if (off > this.seen.off) this.seen.off = off;
    // (asked for the car back: no more line, only straight along the road from where it is)
    if (this.giving >= 0 && !this.round) { soon.d = p.d + vd * A.lead; soon.vd = soon.ad = soon.jd = 0; }
    // sideways, the line's own push, turned in early for its change, and what brings the car back onto it: its place, its speed and
    // its push against the line's, weighed so an error dies away at `firm` a second without a swing
    const w = A.firm, bend = k * v * v, push = soon.ad + lag * soon.jd + lag * w * w * w * (soon.d - p.d - vd * A.lead) + 3 * lag * w * w * (soon.vd - vd) + (3 * lag * w - 1) * (soon.ad - (bend - this.path));
    const left = clamp(bend - push, -A.most, A.most);                // to the left, as the physics counts it
    this.path += (dt / lag) * (left - this.path);
    const lock = p.fastLock(v), turn = (left / p.fastG) * lock;      // the front wheels' angle for it (Physics.fastLock: the lock is the angle for fastG)
    c.steer = clamp(-turn / p.steerLock(turn >= 0 ? 1 : -1, v), -1, 1);
    // the feet: the speed the plan has a moment from now (hard braking and hard steering draw on the same grip: the steering comes first)
    const need = (this.plan.at(t + 0.2, this.soon).v - p.vx) / 0.2, spare = Math.sqrt(1 - Math.min(0.96, (left / (p.fastG * 1.05)) ** 2));
    c.brake = need < -1.2 ? Math.min(spare, clamp(-need / (SPEC.brakeG * G * 0.8), 0, 1)) : 0;
    c.throttle = c.brake > 0 ? 0 : need > -0.4 ? 1 : 0.25;
    if (this.giving >= 0) { c.throttle = 0; c.brake = Math.max(c.brake, 0.4 * spare); }      // (he touched the brake: it slows as it straightens)
    c.handbrake = false; c.noLine = true;
  }
}
