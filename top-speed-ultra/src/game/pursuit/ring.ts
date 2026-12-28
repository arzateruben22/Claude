// The Autopilot's ring on the road (owner-refs/briefs/pursuit-drops-2026-12-21.md section 1): a glowing white hoop over a lane with
// a steering wheel in it, seen from far off. Swing through it and the car takes over at once: no button, nothing to hold.
//
// When: from Heat 2, about one every 60 to 75 s, counted from the end of the last ride (or from the ring that was passed by).
// Never two in a row: another pickup has to have come along in between, and the player has to have steered for himself since, so
// it can't be used to sit back. Where: over a lane no car is about to reach, clear of ramps, other pickups and anything lying on
// the road, and only before a clean stretch (cleanStretch): ten seconds flat out and the hand-over fit in it, with no end of the
// road, no hairpin, and no other freeway sharing the lanes.
import * as THREE from 'three';
import { ORIGIN, type Path } from '../world/Path';
import type { Hit, Network } from '../world/Network';
import type { PlayerView, Traffic } from '../traffic/Traffic';
import type { Pickups } from '../pickups';
import type { Hazard } from './autopilot';
import type { Chase } from './Chase';
import { clamp, lerp, rng, smoothstep } from '../util';
import { DROPS } from './drops-table';
import { CHASE } from './table';
import { ringMesh, type RingMesh } from './drops-look';

const R = DROPS.ring;
const HITS: Hit[] = [];

/** the next `room` m of this freeway are fit to be driven flat out: no end, no bend tighter than R.bend, nobody else's lanes in these */
export function cleanStretch(net: Network, path: Path, s: number, room: number) {
  if (!path.main || path.id < 0 || path.lanes < R.lanes || s < 0 || s + room > path.end) return false;
  for (let a = s; a <= s + room; a += 20) {
    const bend = (path.heading(Math.min(path.len, a + 14)) - path.heading(Math.max(0, a - 14))) / 28;
    if (Math.abs(bend) > 1 / R.bend) return false;
  }
  for (let a = s; a <= s + room; a += 40) {
    const at = path.at(a, 0, AT);
    for (const h of net.near(at.x, at.z, path.edgeR + 1, HITS)) {
      const q = h.path;
      if (q !== path && q.main && h.s > 0 && h.s < q.len && Math.abs(h.d) < q.edgeR + path.edgeR + 0.5 && Math.abs(q.height(h.s) - at.y) < 2.5) return false;
    }
  }
  return true;
}
const AT = { x: 0, y: 0, z: 0, h: 0 };
/** a car at `v` m/s at `s` has the room to slow for every bend ahead (nobody could save it from one it is upon already) */
export function roomToSlow(path: Path, s: number, v: number) {
  for (let a = 0; a <= 400; a += 20) {
    const at = s + a, bend = (path.heading(Math.min(path.len, at + 14)) - path.heading(Math.max(0, at - 14))) / 28;
    if (Math.abs(bend) * (v * v - 2 * R.slow * a) > R.hold) return false;
  }
  return true;
}

export interface RingLog { placedT: number; road: string; s: number; lane: number; ahead: number; reachedT: number; end: '' | 'taken' | 'passed' | 'police' }

export class Ring {
  readonly group = new THREE.Group();
  on = false;
  t = 0;                                   // the run's time, Pursuit's steps only
  live = false; path: Path | null = null; s = 0; lane = 0; x = 0; y = 0; z = 0;
  due = Infinity;                          // the run time the next one should come along at
  steered = 0;                             // s the player has steered for himself since the last ride
  rides = 0;
  log: RingLog[] = [];
  why = { road: 0, clean: 0, junction: 0, other: 0, busy: 0, near: 0, idle: 0 };   // (tests) why a spot was turned down
  private born = 0; private gone = -1;
  private tryAt = 0; private others = 0;
  private r = rng(1);
  private look: RingMesh | null = null;
  private eye = new THREE.Vector3();

  constructor() { this.group.name = 'autopilot-ring'; this.group.visible = false; }

  /** a new run. `on`: Pursuit on the freeways */
  reset(on: boolean, seed = 1) {
    this.on = on; this.t = 0; this.live = false; this.path = null; this.due = Infinity; this.steered = 1e9; this.rides = 0; this.others = 0; this.tryAt = 0; this.gone = -1;
    this.log = []; this.r = rng(seed); this.group.visible = false;
    this.why = { road: 0, clean: 0, junction: 0, other: 0, busy: 0, near: 0, idle: 0 };
  }
  private wait(range: readonly number[]) { return lerp(range[0], range[1], this.r()); }
  /** a ride is over: the next is counted from here, and only for a player who steers in between */
  rideOver(pickups: Pickups) { this.rides++; this.steered = 0; this.others = seen(pickups); this.due = this.t + this.wait(R.every); }

  /** one step. `busy`: the Autopilot has the wheel (or is handing it back). Returns true as the car swings through the ring */
  tick(dt: number, v: PlayerView, T: Traffic, net: Network, pickups: Pickups, heat: number, steering: boolean, busy: boolean, lying: readonly Hazard[], X: Chase | null = null) {
    if (!this.on) return false;
    this.t += dt;
    if (steering && !busy) this.steered += dt;
    if (this.due === Infinity && heat >= R.heat) this.due = this.t + this.wait(R.first);
    if (!this.live) {
      if (!busy && this.t >= this.tryAt && this.t >= this.due - R.lead) { this.tryAt = this.t + R.retry; this.place(v, T, net, pickups, lying, X, heat); }
      return false;
    }
    const l = this.log[this.log.length - 1], dx = this.x - v.x, dz = this.z - v.z, along = dx * Math.sin(v.psi) + dz * Math.cos(v.psi);
    if (dx * dx + dz * dz < R.take * R.take && Math.abs(v.y - this.y) < 3) {
      this.off(); l.end = 'taken'; l.reachedT = this.t;
      return true;
    }
    if (along < -R.behind || dx * dx + dz * dz > 1500 * 1500) {
      this.off(); l.end = 'passed'; l.reachedT = this.t; this.others = seen(pickups);
      this.due = this.t + this.wait(R.every);
    }
    // (traffic drives through it and leaves it there. The police put something in its lane meanwhile: it goes out, never a dare to take)
    else if (X) {
      // (nearly there: no new wave is met in the ride's first seconds, and slowing a little puts no ring out)
      const eta = (this.s - v.s) / Math.max(20, v.v), near = eta < R.sure;
      if (this.shut(v, lying, X, this.s, this.lane, R.keep[0], near ? R.keepNear : R.keep[1])) { this.off(); l.end = 'police'; this.due = this.t + this.wait(R.again); }
      else if (eta < R.lead + 0.5) X.squad.ring = eta + R.keep[1] + R.spare;
    }
    return false;
  }
  private off() { this.live = false; this.gone = this.t; }

  // spikes near it in its lane, or a roadblock, a truck or a wedge that is there as you come through it or soon after
  shut(v: PlayerView, lying: readonly Hazard[], X: Chase, s: number, lane: number, before: number = R.police, after: number = R.after) {
    const d = v.path.laneCenter(lane), eta = (s - v.s) / Math.max(20, v.v);
    for (const h of lying) if (h.path === v.path && Math.abs(h.s - s) < R.apart && Math.abs(h.d - d) < h.hw + 1.5) return true;
    return !!(X.squad.closed(eta - before, eta + after, true) & (1 << lane));
  }
  // s until police hardware nobody can know of yet could be on you, at the soonest: the next wave goes out as the last row of this one is
  // met, and its first row is there no sooner than the air after that and a moment to read it
  private unseen(v: PlayerView, X: Chase, heat: number) {
    if (heat < 3 || !X.rules.waves || v.path.lanes < 4) return 1e9;
    let last = -1; for (const k of X.squad.rows) if (k.live && !k.met) last = Math.max(last, k.eta);
    return last < 0 ? X.squad.air + R.unseen : last + CHASE.waves.breath[0] + R.unseen;
  }
  private place(v: PlayerView, T: Traffic, net: Network, pickups: Pickups, lying: readonly Hazard[], X: Chase | null, heat = 0) {
    const p = v.path, W = this.why;
    if (!p.main || p.lanes < R.lanes) { W.road++; return false; }
    // never two in a row, and never for a player who only sat there
    if (this.rides && (this.steered < R.own || seen(pickups) === this.others)) { W.idle++; return false; }
    const lead = clamp(Math.max(20, v.v) * R.lead, R.near, R.far);
    // (where the next wave can't be yet: in the lane this one leaves, or just behind it)
    const sp = Math.max(20, v.v), known = X ? (this.unseen(v, X, heat) - R.keep[1] - 0.2) * sp : 1e9;
    for (let k = 0; k < 8; k++) {
      const ahead = lead + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 45, s = v.s + ahead;
      if (ahead > known) { W.near++; continue; }
      if (ahead < R.near * 0.8 || pickups.byJunction(p, s)) { W.junction++; continue; }
      if (pickups.list.some((o) => o.gone < 0 && o.path === p && Math.abs(o.s - s) < R.apart)) { W.near++; continue; }
      // (not in a bend you are already at the tyres' limit in: it would take over a car that is sliding)
      const turn = (p.heading(Math.min(p.len, s + 40)) - p.heading(Math.max(0, s - 40))) / 80;
      if (Math.abs(turn) * v.v * v.v > R.push || !roomToSlow(p, s, v.v)) { W.clean++; continue; }
      const first = Math.floor(this.r() * p.lanes);
      for (let i = 0; i < p.lanes; i++) {
        const lane = (first + i) % p.lanes, d = p.laneCenter(lane);
        if (lane === 0 && p.lanes > 3) continue;                    // (the free ride on the far left is no dare)
        if (X && (this.shut(v, lying, X, s, lane) || X.cans.list.some((c) => c.live && c.path === p && Math.abs(c.s - s) < R.apart))) { W.near++; continue; }
        const at = p.at(s, d);
        if (pickups.onOtherRoad(p, at, net)) { W.other++; continue; }
        if (pickups.laneBusy(p, s, lane, at, v, T)) { W.busy++; continue; }
        if (!cleanStretch(net, p, s, Math.max(R.room, (v.v + 25) * 12.5))) { W.clean++; return false; }        // (no other lane here will do either)
        this.put(p, s, lane, ahead);
        return true;
      }
    }
    return false;
  }
  /** one over `lane` of `p` at `s` (the game's own placing, and the tests') */
  put(p: Path, s: number, lane: number, ahead = 0) {
    const at = p.at(s, p.laneCenter(lane));
    this.live = true; this.path = p; this.s = s; this.lane = lane; this.x = at.x; this.y = at.y; this.z = at.z; this.born = this.t; this.gone = -1;
    this.log.push({ placedT: this.t, road: p.label, s: Math.round(s), lane, ahead: Math.round(ahead), reachedT: -1, end: '' });
    if (this.log.length > 40) this.log.shift();
  }

  /** its picture, made before the drive (Drops.begin), never while driving */
  ready() { if (!this.look) { this.look = ringMesh(); this.group.add(this.look.mesh); } return this.look; }
  /** draws it: turned to the camera, breathing; hidden the moment it is taken (you are through it) */
  frame(cam: THREE.Camera, night: number, show: boolean, still: boolean) {
    const on = show && this.on && (this.live || (this.gone >= 0 && this.t - this.gone < 0.35 && this.log[this.log.length - 1]?.end !== 'taken' && this.log[this.log.length - 1]?.end !== 'passed'));
    this.group.visible = on;
    if (!on) return;
    const look = this.ready();
    cam.getWorldPosition(this.eye);
    const grow = smoothstep(0, 0.6, this.t - this.born) * (this.live ? 1 : 1 - (this.t - this.gone) / 0.35);
    look.set(this.x - ORIGIN.x, this.y, this.z - ORIGIN.z, this.eye, grow, still ? 0 : this.t, night);
  }
}
/** how many other pickups have come and gone */
const seen = (p: Pickups) => p.stats.taken + p.stats.passed + p.stats.missed + p.stats.car;
