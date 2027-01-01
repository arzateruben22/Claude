// Cops & Robbers' computer driver (owner-refs/briefs/cops-and-robbers-2026-12-21.md, "Computer drivers"): one Coast
// Patrol car for the whole round. Blue hunts along the street graph, gold flees with its light bar dark.
// If you part beyond paint range, get the chase back on your street. Keep a car that's closing or still close
// in the windscreen. A re-entry never changes the score.
import { isVenueRoad } from '../venue-names';
import type { PlayerView, TrafficCar } from '../traffic/Traffic';
import type { Path } from '../world/Path';
import { clamp, rng } from '../util';
import type { FleeFrom, LocalTraffic } from './LocalTraffic';
import type { Link, StreetGraph } from './StreetGraph';
import { travelLane } from './Turnaround';

export type Role = 'cop' | 'robber';
const ROBBER_PAINT = 0xffbb19, COP_PAINT = 0x178cff;
/** what the bot needs from Traffic (a plain fake in the node tests) */
export interface Fleet { cars: TrafficCar[]; readonly cops: TrafficCar[]; addPatrol(p: Path, s: number, lane: number, v: number): boolean }
export interface Streets { graph: StreetGraph; traffic: LocalTraffic }

export const BOT = {
  START_HOLD: 0.35,     // s the Cop waits at the start of a round
  SWAP_HOLD: 1.85,     // s a new Cop waits after a swap
  RECOVERY_S: 19,      // s for one change of possession to fully settle
  FOLLOW_S: 6,         // s at most matching a fast getaway before closing
  APART_M: 115, APART_S: 3.5,
  COP_APART_M: 78, COP_APART_S: 2,
  STUCK_S: 2.5, RETRY_S: 0.4,
  COP_BASE: 28, COP_CAP: 34,   // (tuning: the fun check's chases; see PROJECT_OC_PROGRESS.md 2026-12-21)
  CLOSE_FROM: 25, CLOSE_K: 0.15, CLOSE_MAX: 7,   // the catch-up: +0.15 m/s a metre past 25 m behind, at most +7
  LUNGE_M: 60, LUNGE_V: 10,   // the last 60 m: your speed + 10 m/s
  GAP_M: 10,           // enough braking room for a slow or stopped driver to move again
  ROBBER_MIN: 11, ROBBER_MAX: 19, ROBBER_WAIT: 6, RUN_RED_M: 20,
  MERCY_V: 11,         // m/s at most under mercy (tuning: the brief's mercy was the straight way only)
  BEHIND: [50, 56, 64, 76, 90] as readonly number[],
  LOST_S: 2,           // s going the wrong way out of view (the street graph has no U-turns)
  AHEAD: [91, 99, 107] as readonly number[],
  START_AHEAD: [44, 48, 52, 56, 60, 68, 75] as readonly number[],
};

/** Scatter (m), seconds between splashes in each role, chase and escape pace, and opening speed and time.
 *  Patience adds up to this many seconds between splashes for a slower driver in the first round. */
export interface Tune { scatter: number; copEvery: number; robberEvery: number; base: number; ease: number; open: number; openS: number; patience?: number }
export const TUNE: Tune = { scatter: 0.8, copEvery: 0.72, robberEvery: 3, base: BOT.COP_BASE, ease: 1.045, open: 6, openS: 8 };
export const FIRST_TUNE: Tune = { ...TUNE, ease: 1.17, patience: .8 };

const linkOf = (g: StreetGraph, p: Path): Link | undefined => g.links[Math.floor((-p.id - 1) / 2)];
const startNode = (l: Link, p: Path) => (p.id % 2 === 0 ? l.to : l.from);
const endNode = (l: Link, p: Path) => (p.id % 2 === 0 ? l.from : l.to);
const turn = (a: number, b: number) => Math.cos(a - b);

/** the road that runs into `p`'s start most nearly straight (null: none, or only venue roads) */
function before(g: StreetGraph, p: Path) {
  const l = linkOf(g, p); if (!l) return null;
  const node = startNode(l, p);
  let best: Path | null = null, top = -0.2;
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
  let best: Path | null = null, top = -0.2;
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

/**
 * Where the computer Cop waits for a Robber gone on foot (the Diamond Boulevard stash): on the street 12 m short of the
 * junction where a lot aisle (`label`) meets it, the entrance nearest `near`. The bot cannot route into the lot, so it
 * waits outside, as the brief has it ("the computer Cop drives to the lot entrance").
 */
export function lotDoor(g: StreetGraph, label: string, near: { x: number; z: number }): { path: Path; s: number; x: number; z: number } | null {
  let best: { path: Path; s: number; x: number; z: number } | null = null, bd = Infinity;
  for (const l of g.links) {
    if (l.label !== label) continue;
    for (const node of [l.from, l.to]) {
      for (const e of g.nodes.get(node) ?? []) {
        if (e === l || isVenueRoad(e.label) || e.departure) continue;
        const q = e.to === node ? e.path(false) : e.twoWay && e.from === node ? e.path(true) : null;
        if (!q || q.len < 20) continue;
        const s = Math.max(8, q.len - 12), pt = q.at(s, q.laneCenter(travelLane(e))), d = Math.hypot(pt.x - near.x, pt.z - near.z);
        if (d < bd) { bd = d; best = { path: q, s, x: pt.x, z: pt.z }; }
      }
    }
  }
  return best;
}

export class TagBot {
  unit?: TrafficCar;
  role: Role;
  hold: number;
  apart = 0; stuck = 0; lost = 0; reentries = 0;
  /** why it re-entered (the fun check and the suite read these) */
  readonly why = { apart: 0, stuck: 0, lost: 0, culled: 0 };
  /** what the Robber runs from (mutated each tick; LocalTraffic.flee reads it at each junction) */
  readonly from: FleeFrom;
  /** what the Cop hunts: the player's road and position (mutated each tick) */
  readonly to: { x: number; z: number; path?: Path } = { x: 0, z: 0 };
  private mercyUsed = false;
  private recovery = 0; private room = 0; private followUntil = 0;
  private next = 1.5; private age = 0; private chasePace = 0;
  /** Ends the gentle start on the first splash or a change of sides. */
  splashed = false;
  private lastX = 0; private lastZ = 0;
  constructor(readonly city: Streets, readonly fleet: Fleet, role: Role, ring: { x: number; z: number; r: number }, readonly tune: Tune = TUNE) {
    this.role = role;
    this.hold = role === 'cop' ? BOT.START_HOLD : 0;
    this.from = { x: 0, z: 0, ring, drop: null, straight: 0 };
  }

  /** its button this step: about one ball every `copEvery` or `robberEvery` seconds (30 % either way) while you are in reach */
  splash(dt: number, fair: boolean) {
    this.next -= dt;
    if (!fair || this.next > 0 || this.hold > 0) return false;
    // In the lesson, match the tempo of a slower getaway, giving a new driver time to splash back.
    // This only changes how often the computer taps its button. Both tanks and arcs are identical.
    const wait = (this.tune.patience ?? 0) * clamp((20 - this.chasePace) / 5, 0, 1);
    this.next = (this.role === 'cop' ? this.tune.copEvery + wait : this.tune.robberEvery) * (0.7 + 0.6 * this.random());
    return true;
  }

  /** The bag moved. Give the new Robber a head start. */
  setRole(role: Role) {
    if (role === this.role) return;
    this.role = role;
    this.splashed = true;   // the gentle start only applies to the opening Robber
    this.apart = this.lost = this.stuck = this.retry = 0;
    // Several quick exchanges at speed deserve a little more room on the next block.
    // A long possession winds this back to zero. Neither driver loses the ability to splash.
    this.room = clamp((this.recovery - 7) / 5, 0, 1) * clamp((this.chasePace - 12) / 7, 0, 1);
    this.recovery = Math.min(45, this.recovery + BOT.RECOVERY_S);
    this.hold = role === 'cop' ? BOT.SWAP_HOLD : 0;
    this.followUntil = this.age + this.hold + BOT.FOLLOW_S * this.room;
    if (this.unit) this.apply(this.unit);
  }

  private apply(c: TrafficCar) {
    const local = this.city.traffic;
    c.lightsOff = this.role === 'robber';
    c.color?.setHex(this.role === 'robber' ? ROBBER_PAINT : COP_PAINT);
    local.passer = c;
    if (this.role === 'robber') { if (local.chaser === c) local.chaser = undefined; local.flee(c, this.from); }
    else { local.chaser = c; local.hunt(c, this.to); }
  }

  private spot(view: PlayerView, start: boolean) {
    const g = this.city.graph, fleet = this.fleet, ring = this.from.ring, cop = this.role === 'cop';
    const fx = Math.sin(view.psi), fz = Math.cos(view.psi), dir = cop ? -1 : 1;
    const clear = (x: number, z: number, m: number) => !fleet.cars.some((c) => Math.hypot(x - c.x, z - c.z) < m);
    const put = (path: Path, s: number, lane: number, v: number) => (fleet.addPatrol(path, s, lane, v) ? fleet.cops[fleet.cops.length - 1] : undefined);
    const at = (d: number, room: number, every: boolean) => {
      const w = walk(g, view.path, view.s, d, dir);
      const link = w && linkOf(g, w.path);
      if (!w || !link || isVenueRoad(link.label)) return undefined;
      const mid = travelLane(link), n = w.path.lanes;
      for (let k = 0; k < (every ? n : 1); k++) {
        const lane = every ? (mid + k) % n : mid, pt = w.path.at(w.s, w.path.laneCenter(lane));
        if (link.twoWay && w.path.laneCenter(lane) * w.path.laneCenter(mid) <= 0) continue;   // (its own side of the road)
        // out of sight behind you (the Cop), and in the arena (the Robber would lose the bag outside it)
        // (behind the view plane: 50 m back, or anywhere behind you once round a corner 60 m off)
        const along = (pt.x - view.x) * fx + (pt.z - view.z) * fz;
        const distance = Math.hypot(pt.x - view.x, pt.z - view.z);
        // A temporary path through a junction may share a street id. Never send the car to a distant
        // link that the street traffic would immediately discard on the next tick.
        if (distance > d + 30) continue;
        if (cop && along > -(every ? 38 : 50) && !(along < 0 && distance > 60)) continue;
        if (!cop && Math.hypot(pt.x - ring.x, pt.z - ring.z) > ring.r - 20) continue;
        if (!clear(pt.x, pt.z, room)) continue;
        // Start the Robber already at the lesson pace, and a returning Cop close to the pace of the chase.
        const v = cop ? clamp(view.v, 0, start ? 14 : 24) : start && this.tune.openS ? this.tune.open : 12;
        const c = put(w.path, w.s, lane, v);
        if (c) return c;
      }
      return undefined;
    };
    for (const d of cop ? BOT.BEHIND : start ? BOT.START_AHEAD : BOT.AHEAD) {
      const c = at(d, 22, false) ?? at(d, 10, true);
      if (c) return c;
    }
    // (a busy street: every few metres of the same way, in any lane, with a car's length and a half to spare)
    for (let d = cop ? 40 : 45; d <= 120; d += 6) { const c = at(d, 9, true); if (c) return c; }
    // Near the edge the whole stretch ahead can be outside the ring. Keep a live Robber on the road
    // and retry as the chase moves on. A distant replacement here can jump from side to side of a median.
    if (!cop && this.unit && Math.hypot(view.x - ring.x, view.z - ring.z) > ring.r - 120) return undefined;
    // nowhere on your own way (a dead end, a road out of the arena): a street in the arena 90-200 m from you that
    // you cannot see (behind you, or round the block); of those, the Cop takes the one that points at you best
    const far = 200 + 20 * Math.min(5, this.misses);
    // No street can fit both limits. Wait for a new ring or for the player to come back.
    if (Math.hypot(view.x - ring.x, view.z - ring.z) > ring.r - 30 + far) { this.misses++; return undefined; }
    const list: { p: Path; s: number; lane: number; score: number }[] = [];
    const look = (link: Link | undefined, back: boolean, k: number) => {
      if (!link || link.departure || isVenueRoad(link.label)) return;
      const p = link.path(back);
      if (p.len < 40) return;
      const s = p.len * k, lane = travelLane(link), pt = p.at(s, p.laneCenter(lane));
      const dx = pt.x - view.x, dz = pt.z - view.z, d = Math.hypot(dx, dz), along = dx * fx + dz * fz;
      // (the window widens while nothing works, e.g. with you outside the arena)
      if (d < 90 || d > far || Math.hypot(pt.x - ring.x, pt.z - ring.z) > ring.r - 30 || (along > 0 && d < 140)) return;
      if (!clear(pt.x, pt.z, 14)) return;
      const h = p.heading(s);
      list.push({ p, s, lane, score: cop ? -(dx * Math.sin(h) + dz * Math.cos(h)) / d - d / 200 : this.random() });
    };
    for (let k = 0; k < 60; k++) { const link = g.links[Math.floor(this.random() * g.links.length)]; look(link, !!link?.twoWay && this.random() > 0.5, 0.3 + 0.4 * this.random()); }
    // (none of those: every street there is)
    if (!list.length) for (const link of g.links) for (const k of [0.3, 0.5, 0.7]) { look(link, false, k); if (link.twoWay) look(link, true, k); }
    list.sort((a, b) => b.score - a.score);
    for (const q of list) { const c = put(q.p, q.s, q.lane, 12); if (c) return c; }
    this.misses++;
    return undefined;
  }
  private readonly random = rng(4242);
  private misses = 0;
  private retry = 0;
  private lastD = 0;

  /** put the car on the street (the round's start, or a re-entry); false where no spot works this tick */
  enter(view: PlayerView, start = false) {
    // (the old car stays on the street until a new spot is found: with you far outside the arena there may be none, and
    // a rival that vanished for 20 s left the HUD's arrow pointing at nothing)
    const old = this.unit;
    let c = this.spot(view, start);
    if (!c && start) { this.misses = 5; c = this.spot(view, start); }   // (a round never opens without it: the widest window at once)
    if (!c) { this.retry = BOT.RETRY_S; return false; }
    this.retry = 0;
    if (old) this.leave();
    this.unit = c; this.apart = this.stuck = this.lost = this.misses = 0; this.lastX = c.x; this.lastZ = c.z;
    if (!start) this.reentries++;
    this.to.x = view.x; this.to.z = view.z; this.to.path = view.path;
    this.apply(c);
    return true;
  }

  /** put the car at a given street spot (the lot entrance, after the Robber's walk); false where it will not fit.
   *  `waited`: it has been standing there while you were on the walking page, so nobody else is in its place */
  enterAt(path: Path, s: number, waited = false) {
    const link = linkOf(this.city.graph, path);
    if (!link) return false;
    const lane = travelLane(link), old = this.unit;
    if (old) this.leave();
    if (waited) for (let i = this.fleet.cars.length - 1; i >= 0; i--) { const c = this.fleet.cars[i]; if (c.path === path && Math.abs(c.s - s) < 20) this.fleet.cars.splice(i, 1); }
    // (somebody waiting at the junction: behind them, back along the same street)
    let at = s;
    while (!this.fleet.addPatrol(path, at, lane, 0)) { at -= 6; if (at < 8 || at < s - 60) { if (old) this.unit = undefined; return false; } }
    const c = this.fleet.cops[this.fleet.cops.length - 1];
    this.unit = c; this.apart = this.stuck = this.lost = this.misses = 0; this.lastX = c.x; this.lastZ = c.z;
    this.apply(c);
    return true;
  }

  /** the round is over: it stops where it is, no siren run, no chase */
  rest() {
    const c = this.unit, local = this.city.traffic;
    if (local.chaser) local.chaser = undefined;
    local.runReds = false;
    if (c) c.v0 = 0;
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
    if (this.city.traffic.passer === c) this.city.traffic.passer = undefined;
  }

  /** One tick. `lead` is the player's cash minus the bot's. Mercy starts after TAG.MERCY_S without the bag. */
  step(dt: number, view: PlayerView, lead: number, drop: { x: number; z: number; roadId?: number; laneIndex?: number } | null, mercy: boolean, slow = false) {
    this.recovery = Math.max(0, this.recovery - dt);
    this.age += dt; this.retry = Math.max(0, this.retry - dt);
    this.chasePace = Math.max(Math.abs(view.v), this.chasePace - dt * 0.5);   // one corner doesn't change the pace
    // The street traffic can cull the patrol too. Never rescan the graph on every tick if no space fits.
    if (this.unit && !this.fleet.cars.includes(this.unit)) { this.leave(); this.why.culled++; }
    if (!this.unit) { if (!this.retry) this.enter(view); return; }
    const c = this.unit;
    this.hold = Math.max(0, this.hold - dt);
    const dx = c.x - view.x, dz = c.z - view.z, dist = Math.hypot(dx, dz);
    const fx = Math.sin(view.psi), fz = Math.cos(view.psi), ahead = dx * fx + dz * fz;
    // A car approaching the player already has a way back. Restarting it repeatedly keeps it from ever arriving.
    const cop = this.role === 'cop';
    const coming = this.lastD - dist > 2 * dt; this.lastD = dist;
    this.apart = dist > (cop ? BOT.COP_APART_M : BOT.APART_M) && !coming ? this.apart + dt : 0;
    const moved = Math.hypot(c.x - this.lastX, c.z - this.lastZ);
    this.lastX = c.x; this.lastZ = c.z;
    const inView = ahead > 0 && dist < 90;
    this.stuck = this.hold <= 0 && moved < 0.5 * dt && !inView && dist > 30 ? this.stuck + dt : 0;
    // Also catch a missed turn while the drivers are still on the same block.
    const away = (-dx * Math.sin(c.h) - dz * Math.cos(c.h)) / Math.max(1, dist);
    const wrongWay = cop ? away < -0.3 : ahead < 0 && view.v > 3;
    this.lost = this.hold <= 0 && dist > 45 && wrongWay && !coming && !inView ? this.lost + dt : 0;
    // Let a fast getaway play out a few seconds longer before calling the driver back.
    const apart = this.apart >= (cop ? BOT.COP_APART_S : BOT.APART_S) + 2 * this.room;
    const lost = this.lost >= BOT.LOST_S + 3 * this.room;
    if (!this.retry && !inView && (apart || this.stuck >= BOT.STUCK_S || lost)) {
      const why = apart ? 'apart' : this.stuck >= BOT.STUCK_S ? 'stuck' : 'lost';
      if (this.enter(view)) { this.why[why]++; return; }
    }
    if (this.role === 'cop') {
      this.city.traffic.chaser = c;
      const t = this.to;
      t.x = view.x; t.z = view.z;
      // a new road for the player: plan the next junction again (LocalTraffic.pursue's rule: not inside the last 8 m)
      if (t.path !== view.path) { t.path = view.path; this.city.traffic.steerBy(c, null); this.city.traffic.hunt(c, t); }
      const behind = -ahead;
      const pace = this.tune.base + clamp((behind - BOT.CLOSE_FROM) * BOT.CLOSE_K, 0, BOT.CLOSE_MAX) + clamp(lead / 100, -2, 3);
      // Close from behind to stay within paint range.
      const lunge = dist < BOT.LUNGE_M ? Math.max(0, view.v) + BOT.LUNGE_V : 0;
      c.v0 = this.hold > 0 ? 0 : Math.min(BOT.COP_CAP, Math.max(pace, lunge));
      if (this.age < this.followUntil) c.v0 = Math.min(c.v0, Math.max(8, view.v - 1));
      // The old contact game drove straight at your bumper. When you slow down to find a turn, leave
      // enough braking room to keep the chase going without pinning a car against the kerb.
      if (behind > 0 && away > 0.8) {
        const closing = Math.sqrt(10 * Math.max(0, dist - BOT.GAP_M));
        c.v0 = Math.min(c.v0, Math.max(0, view.v) + closing);
      }
      // lights and siren: the Cop goes through a red once it is moving (tuning, 2026-12-21: a Cop that waited at
      // every red could not catch a player who does not; the cross traffic is not stopped for it)
      this.city.traffic.runReds = this.hold <= 0;
    } else {
      const f = this.from;
      f.x = view.x; f.z = view.z; f.drop = drop;
      // Take the same $150 lane offered to a human Robber. LocalTraffic eases the passer
      // across at its usual rate. Wait for space, and only on the actual signed road.
      if (drop?.roadId === c.path.id && drop.laneIndex !== undefined && drop.laneIndex !== c.lane
        && c.s + 10 < c.path.len && (drop.x - c.x) * Math.sin(c.h) + (drop.z - c.z) * Math.cos(c.h) > 5) {
        const to = c.path.laneCenter(drop.laneIndex), lo = Math.min(c.d, to), hi = Math.max(c.d, to);
        const across = (d: number) => d >= lo - 2 && d <= hi + 2;
        if (!(view.path === c.path && Math.abs(view.s - c.s) < 10 && across(view.d))
            && !this.fleet.cars.some(o => o !== c && o.path === c.path && Math.abs(o.s - c.s) < 12 && across(o.d)))
          c.lane = c.to = c.from = drop.laneIndex;
      }
      if (mercy && !this.mercyUsed) { this.mercyUsed = true; f.straight = 2; }
      if (!mercy) this.mercyUsed = false;
      // the reverse rubber band: full pace with you close, easing off when it is well clear, and hardly moving once it
      // is out past the return distance.
      c.v0 = dist > BOT.APART_M ? BOT.ROBBER_WAIT : BOT.ROBBER_MIN + (BOT.ROBBER_MAX - BOT.ROBBER_MIN) * clamp((110 - dist) / 70, 0, 1);
      // mercy (you have gone a while without the bag): it eases off as well, so a chase ends in a catch
      if (mercy) c.v0 = Math.min(c.v0, BOT.MERCY_V);
      // a getaway: with the Cop right on it, it goes through a red (not under mercy)
      this.city.traffic.runReds = dist < BOT.RUN_RED_M && !mercy;
      c.v0 *= this.tune.ease;
      if (!this.splashed && this.age < this.tune.openS) c.v0 = Math.min(c.v0, this.tune.open);
    }
    if (slow) c.v0 *= 0.8;   // (SPLASH.SLOW: it was splashed as the Cop)
  }
}
