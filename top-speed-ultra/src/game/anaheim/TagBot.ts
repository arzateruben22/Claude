// Cops & Robbers' computer driver (owner-refs/briefs/cops-and-robbers-2026-12-21.md, "Computer drivers"): one Coast
// Patrol car for the whole round. As Cop it chases you through LocalTraffic.pursue (the street chase's intercept search)
// and drives into your bumper rather than queueing behind it; as Robber it runs (LocalTraffic.flee) with its light bar
// dark. Same signals, same lanes and same collisions as every other car on the street.
//
// It never teleports in view: when it has fallen more than 150 m away for 6 s, or has been stuck for 4 s out of your
// view, or the street traffic culled it (beyond 330 m), it re-enters out of sight: behind you as Cop, 120-180 m ahead
// as Robber. No score changes at a re-entry.
import { isVenueRoad } from '../venue-names';
import type { PlayerView, TrafficCar } from '../traffic/Traffic';
import type { Path } from '../world/Path';
import { clamp } from '../util';
import type { FleeFrom, LocalTraffic } from './LocalTraffic';
import type { Link, StreetGraph } from './StreetGraph';
import { travelLane } from './Turnaround';

export type Role = 'cop' | 'robber';
/** what the bot needs from Traffic (a plain fake in the node tests) */
export interface Fleet { cars: TrafficCar[]; readonly cops: TrafficCar[]; addPatrol(p: Path, s: number, lane: number, v: number): boolean }
export interface Streets { graph: StreetGraph; traffic: LocalTraffic }

export const BOT = {
  START_HOLD: 3,       // s the Cop waits at the start of a round
  SWAP_HOLD: 1.5,      // s a new Cop waits after a swap
  APART_M: 150, APART_S: 6,
  STUCK_S: 4,
  COP_BASE: 16, COP_CAP: 26,
  ROBBER_MIN: 17, ROBBER_MAX: 21,
  BEHIND: [60, 85, 110] as readonly number[],
  AHEAD: [120, 150, 180] as readonly number[],
  START_AHEAD: [70, 90, 110] as readonly number[],
};

const linkOf = (g: StreetGraph, p: Path): Link | undefined => g.links[Math.floor((-p.id - 1) / 2)];
const startNode = (l: Link, p: Path) => (p.id % 2 === 0 ? l.to : l.from);
const endNode = (l: Link, p: Path) => (p.id % 2 === 0 ? l.from : l.to);
const turn = (a: number, b: number) => Math.cos(a - b);

/** the road that runs into `p`'s start most nearly straight (null: none, or only venue roads) */
function before(g: StreetGraph, p: Path) {
  const l = linkOf(g, p); if (!l) return null;
  const node = startNode(l, p);
  let best: Path | null = null, top = 0.3;
  for (const e of g.nodes.get(node) ?? []) {
    if (e === l || isVenueRoad(e.label) || e.departure) continue;
    const q = e.to === node ? e.path(false) : e.twoWay && e.from === node ? e.path(true) : null;
    if (!q) continue;
    const c = turn(q.heading(q.len), p.heading(0));
    if (c > top) { top = c; best = q; }
  }
  return best;
}
/** the road on from `p`'s end most nearly straight */
function after(g: StreetGraph, p: Path) {
  const l = linkOf(g, p); if (!l) return null;
  const node = endNode(l, p);
  let best: Path | null = null, top = 0.3;
  for (const e of g.nodes.get(node) ?? []) {
    if (e === l || isVenueRoad(e.label) || e.departure) continue;
    const q = e.from === node ? e.path(false) : e.twoWay && e.to === node ? e.path(true) : null;
    if (!q) continue;
    const c = turn(q.heading(0), p.heading(p.len));
    if (c > top) { top = c; best = q; }
  }
  return best;
}
/** a station `dist` metres back (dir -1) or on (dir 1) from `s` on `p`, through the straightest junctions, 15 m clear
 * of either end of its road */
export function walk(g: StreetGraph, p: Path, s: number, dist: number, dir: -1 | 1): { path: Path; s: number } | null {
  let at = s + dir * dist, q: Path | null = p;
  for (let k = 0; k < 6 && q; k++) {
    if (at >= 15 && at <= q.len - 15) return { path: q, s: at };
    if (dir < 0 && at < 15) { const b = before(g, q); if (!b) return null; at += b.len; q = b; }
    else if (dir > 0 && at > q.len - 15) { const a = after(g, q); if (!a) return null; at -= q.len; q = a; }
    else return null;
  }
  return null;
}

export class TagBot {
  unit?: TrafficCar;
  role: Role;
  hold: number;
  apart = 0; stuck = 0; reentries = 0;
  /** what the Robber runs from (mutated each tick; LocalTraffic.flee reads it at each junction) */
  readonly from: FleeFrom;
  private mercyUsed = false;
  private lastX = 0; private lastZ = 0;
  constructor(readonly city: Streets, readonly fleet: Fleet, role: Role, ring: { x: number; z: number; r: number }) {
    this.role = role;
    this.hold = role === 'cop' ? BOT.START_HOLD : 0;
    this.from = { x: 0, z: 0, ring, drop: null, straight: 0 };
  }

  /** the bag moved: the bot's new role (a new Cop waits 1.5 s) */
  setRole(role: Role) {
    if (role === this.role) return;
    this.role = role;
    this.hold = role === 'cop' ? BOT.SWAP_HOLD : 0;
    if (this.unit) this.apply(this.unit, true);
  }

  private apply(c: TrafficCar, replan: boolean) {
    const local = this.city.traffic;
    c.lightsOff = this.role === 'robber';
    if (this.role === 'robber') { if (local.chaser === c) local.chaser = undefined; local.flee(c, this.from); }
    else { local.chaser = c; if (replan) local.steerBy(c, null); }
  }

  private spot(view: PlayerView, start: boolean) {
    const g = this.city.graph, fleet = this.fleet, ring = this.from.ring;
    const fx = Math.sin(view.psi), fz = Math.cos(view.psi);
    const list = this.role === 'cop' ? BOT.BEHIND.map((d) => [d, -1] as const)
      : (start ? BOT.START_AHEAD : BOT.AHEAD).map((d) => [d, 1] as const);
    for (const [d, dir] of list) {
      const w = walk(g, view.path, view.s, d, dir);
      if (!w) continue;
      const link = linkOf(g, w.path);
      if (!link || isVenueRoad(link.label)) continue;
      const lane = travelLane(link), pt = w.path.at(w.s, w.path.laneCenter(lane));
      // out of sight behind you (the Cop), and in the arena (the Robber would lose the bag outside it)
      if (dir < 0 && (pt.x - view.x) * fx + (pt.z - view.z) * fz > -50) continue;
      if (dir > 0 && Math.hypot(pt.x - ring.x, pt.z - ring.z) > ring.r - 20) continue;
      if (fleet.cars.some((c) => Math.hypot(pt.x - c.x, pt.z - c.z) < 22)) continue;
      if (fleet.addPatrol(w.path, w.s, lane, this.role === 'cop' ? Math.min(Math.max(0, view.v), 14) : 12)) return fleet.cops[fleet.cops.length - 1];
    }
    return undefined;
  }

  /** put the car on the street (the round's start, or a re-entry); false where no spot works this tick */
  enter(view: PlayerView, start = false) {
    this.leave();
    const c = this.spot(view, start);
    if (!c) return false;
    this.unit = c; this.apart = this.stuck = 0; this.lastX = c.x; this.lastZ = c.z;
    if (!start) this.reentries++;
    this.apply(c, false);
    if (this.role === 'cop') this.city.traffic.pursue(c, view.path);
    return true;
  }

  /** take the car off the street */
  leave() {
    const c = this.unit;
    if (!c) return;
    this.unit = undefined;
    const i = this.fleet.cars.indexOf(c);
    if (i >= 0) this.fleet.cars.splice(i, 1);
    const k = this.fleet.cops.indexOf(c);
    if (k >= 0) (this.fleet.cops as TrafficCar[]).splice(k, 1);
    this.city.traffic.steerBy(c, null);
    if (this.city.traffic.chaser === c) this.city.traffic.chaser = undefined;
  }

  /** one tick: `lead` is the player's cash minus the bot's; `drop` the cash drop; `mercy` the player has gone 25 s
   * without the bag */
  step(dt: number, view: PlayerView, lead: number, drop: { x: number; z: number } | null, mercy: boolean) {
    // the street traffic culls every car beyond 330 m, the patrol included
    if (this.unit && !this.fleet.cars.includes(this.unit)) { this.unit = undefined; }
    if (!this.unit) { this.enter(view); return; }
    const c = this.unit;
    this.hold = Math.max(0, this.hold - dt);
    const dx = c.x - view.x, dz = c.z - view.z, dist = Math.hypot(dx, dz);
    const fx = Math.sin(view.psi), fz = Math.cos(view.psi), ahead = dx * fx + dz * fz;
    // far apart for 6 s, or stuck for 4 s out of view: re-enter out of sight
    this.apart = dist > BOT.APART_M ? this.apart + dt : 0;
    const moved = Math.hypot(c.x - this.lastX, c.z - this.lastZ);
    this.lastX = c.x; this.lastZ = c.z;
    const inView = ahead > 0 && dist < 90;
    this.stuck = this.hold <= 0 && moved < 0.5 * dt && !inView && dist > 30 ? this.stuck + dt : 0;
    if (this.apart >= BOT.APART_S || this.stuck >= BOT.STUCK_S) { this.enter(view); return; }
    if (this.role === 'cop') {
      this.city.traffic.chaser = c;
      this.city.traffic.pursue(c, view.path);
      const behind = -ahead;
      c.v0 = this.hold > 0 ? 0 : Math.min(BOT.COP_CAP, BOT.COP_BASE + clamp((behind - 30) * 0.08, 0, 5) + clamp(lead / 100, -2, 3));
    } else {
      const f = this.from;
      f.x = view.x; f.z = view.z; f.drop = drop;
      if (mercy && !this.mercyUsed) { this.mercyUsed = true; f.straight = 2; }
      if (!mercy) this.mercyUsed = false;
      // the reverse rubber band: full pace with you close, easing off when it is well clear
      c.v0 = BOT.ROBBER_MIN + (BOT.ROBBER_MAX - BOT.ROBBER_MIN) * clamp((120 - dist) / 80, 0, 1);
    }
  }
}
