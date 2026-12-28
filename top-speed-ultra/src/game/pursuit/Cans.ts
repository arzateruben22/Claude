// Nitro on the road (the brief's section 4): a canister over a lane, seen from far off. Swing through it and it fires at
// once (Burn, drive.ts). One comes along every 12 to 16 s, where it is a small dare: beside a truck, between two cars, in
// a spike strip's own lane just past it, past a roadblock's gap; now and then two in a row, which chain. Never where
// taking it means a crash: nobody may be on the spot when you get there, and the road after it must be open for a while,
// in its lane or the one beside it; one that a car has since moved into goes out. Found on the road, never sold.
// The three items you hold and use (pickups.ts) are untouched. A pool, nothing allocated while driving.

import type { Path } from '../world/Path';
import type { Network } from '../world/Network';
import type { PlayerView, Traffic } from '../traffic/Traffic';
import { clamp, lerp, rng } from '../util';
import type { Pickups } from '../pickups';
import { CHASE } from './table';
import { busy, open } from './ahead';
import type { Strips } from './Strips';

export type Dare = 'truck' | 'gap' | 'strip' | 'block' | 'pair' | 'open';
export interface Can {
  live: boolean; path: Path | null; s: number; lane: number; d: number; x: number; y: number; z: number;
  born: number; gone: number; was: number; dare: Dare; id: number;       // gone: when it left the road, -1 while on it
}
/** the lanes police hardware will be in when you are between `a` and `b` s on (Squad.closed) */
export type Closed = (a: number, b: number, follow?: boolean) => number;
const POP = 0.35;
const SPOT = { x: 0, y: 0, z: 0, h: 0 };

export class Cans {
  readonly list: Can[] = Array.from({ length: 5 }, () => ({ live: false, path: null, s: 0, lane: 0, d: 0, x: 0, y: 0, z: 0, born: 0, gone: -1, was: 0, dare: 'open' as Dare, id: 0 }));
  next = 0;                                // the run time the next is due to be placed
  stats = { placed: 0, taken: 0, passed: 0, out: 0, tries: 0, truck: 0, gap: 0, strip: 0, block: 0, pair: 0, open: 0 };
  comes: number[] = [];                    // (tests) when each came along, at your speed when it was placed (pairs count once)
  private r = rng(1);
  private check = 0;
  strict = true;                           // false on the streets: they are placed by Street.ts, by its own rule
  private fs = 0; private fl = -1; private fd: Dare = 'open';   // seek()'s find

  reset(seed: number) {
    for (const c of this.list) c.live = false;
    this.r = rng(seed); this.next = lerp(CHASE.nitro.first[0], CHASE.nitro.first[1], this.r()); this.check = 0; this.comes.length = 0;
    this.stats = { placed: 0, taken: 0, passed: 0, out: 0, tries: 0, truck: 0, gap: 0, strip: 0, block: 0, pair: 0, open: 0 };
  }
  get on() { let n = 0; for (const c of this.list) if (c.live && c.gone < 0) n++; return n; }
  /** the next one ahead, or null */
  ahead(v: PlayerView) { let b: Can | null = null; for (const c of this.list) if (c.live && c.gone < 0 && c.path === v.path && c.s > v.s && (!b || c.s < b.s)) b = c; return b; }

  /** One step. `t`: the run's time; `quiet`: no new ones now (off the freeway, the police held off). Returns the one you just swung through. */
  tick(t: number, v: PlayerView, T: Traffic, net: Network, roads: Pickups, strips: Strips, closed: Closed, quiet: boolean): Can | null {
    let got: Can | null = null;
    if (t >= this.check) { this.check = t + 0.25; this.recheck(t, v, T, closed); }
    if (!quiet && t >= this.next) this.place(t, v, T, net, roads, strips, closed);
    for (const c of this.list) {
      if (!c.live) continue;
      if (c.gone >= 0) { if (t - c.gone > POP) c.live = false; continue; }
      if (c.path !== v.path) { c.live = false; continue; }
      const ds = c.s - v.s;
      if (c.was > 0 && ds <= 0) {
        if (Math.abs(v.d - c.d) < CHASE.nitro.take && v.altitude < 1.5) { c.gone = t; this.stats.taken++; got = c; continue; }
        this.stats.passed++;
      }
      c.was = ds;
      if (ds < -30) c.live = false;
    }
    return got;
  }

  // the lanes a canister may not be in, `eta` s on: where police hardware is as you get to it, and where taking it would
  // carry you into hardware while it burns (a truck that still follows your lane: any lane)
  private shut(closed: Closed, eta: number) { return closed(eta - 1.3, eta + 1.3) | closed(eta, eta + CHASE.nitro.burn + 1.5, true); }
  // the road after a canister at `s` in `lane`, `eta` s on, at the speed it gives from `sp`: open in its lane, or in one beside it
  private after(T: Traffic, p: Path, lane: number, s: number, eta: number, sp: number) {
    const N = CHASE.nitro, fast = sp + N.fast, o = open(T, p, lane, s, eta, fast);
    if (o < 1) return false;
    return o >= N.clear || Math.max(lane > 0 ? open(T, p, lane - 1, s - 12, eta, fast) : 0, lane < p.lanes - 1 ? open(T, p, lane + 1, s - 12, eta, fast) : 0) >= N.clear;
  }
  // how much a spot is worth less for the bends in the road it fires you along at `v` m/s: nothing on a straight or an easy
  // sweep, `bendCost` for each m/s2 over `bendG` that the tightest of it asks of the tyres (a spot is still found on a winding road)
  private bend(p: Path, s: number, v: number) {
    const N = CHASE.nitro, to = Math.min(p.len, s + v * N.burn); let k = 0;
    for (let a = s + 40; a <= to; a += 40) { const h = p.heading(a) - p.heading(a - 40); k = Math.max(k, Math.abs(Math.atan2(Math.sin(h), Math.cos(h))) / 40); }
    return Math.max(0, v * v * k - N.bendG) * N.bendCost;
  }
  // one a car has moved into, or will be in as you get there, goes out; so does one the road has closed behind: police
  // hardware in its lane, or no open road after it any more (not in the last second: then it is yours to judge)
  private recheck(t: number, v: PlayerView, T: Traffic, closed: Closed) {
    for (const c of this.list) {
      if (!c.live || c.gone >= 0 || c.path !== v.path) continue;
      const sp = Math.max(8, v.v), eta = (c.s - v.s) / sp;
      let on = false;
      for (const o of T.cars) if (o.path === c.path && Math.abs(o.d - c.d) < 2.2 && Math.abs(o.s - c.s) < T.classes[o.cls].len / 2 + 1.2) { on = true; break; }
      if (!on && eta > 1 && this.strict) on = (eta < 2.6 && busy(T, c.path!, c.lane, c.s, eta, 1.5)) || !!(this.shut(closed, eta) & (1 << c.lane)) || !this.after(T, c.path!, c.lane, c.s, eta, sp);
      if (on) { c.gone = t; this.stats.out++; }
    }
  }

  // the best dare round `s0` (reached in `eta0` s at `sp` m/s): spots 24 m apart, every lane (`by`: only the lanes next to it)
  private seek(v: PlayerView, T: Traffic, net: Network, roads: Pickups, strips: Strips, closed: Closed, s0: number, eta0: number, sp: number, by: number) {
    const p = v.path, mine = p.laneOf(v.d);
    let best = -1e9; this.fl = -1;
    for (let k = -3; k <= 3; k++) {
      const s = s0 + k * 24, eta = eta0 + (k * 24) / sp;
      if (s < 80 || s > p.end - 420 || s < v.s + 90 || roads.byJunction(p, s)) continue;
      const shut = this.shut(closed, eta), past = closed(eta - 2.5, eta - 0.1);
      const bend = this.bend(p, s, sp + CHASE.nitro.fast);
      for (let lane = 0; lane < p.lanes; lane++) {
        if ((shut & (1 << lane)) || (by >= 0 && Math.abs(lane - by) !== 1) || (lane === 0 && T.bare(p, s))) continue;
        // not under a strip, and not so close behind one that the spikes come first
        let before = 1e9, under = false;
        for (const q of strips.list) if (q.live && q.path === p && (q.mask & (1 << lane))) { const gap = s - q.s; if (gap > -14 && gap < 34) under = true; else if (gap > 0) before = Math.min(before, gap); }
        if (under || busy(T, p, lane, s, eta, 7) || busy(T, p, lane, s, 0, 4)) continue;
        // the road after it, at the speed it gives: open in its lane, or in the one beside it
        if (!this.after(T, p, lane, s, eta, sp)) continue;
        let score = this.r() * 1.2 - Math.abs(lane - mine) * 0.35 + (lane === mine ? -1.2 : 0), why: Dare = 'open', near = 0, truck = false;
        for (const c of T.cars) {
          if (c.path !== p || c.cop || (Math.abs(c.lane - lane) !== 1 && Math.abs(c.to - lane) !== 1)) continue;
          if (Math.abs(c.s + c.v * eta - s) < T.classes[c.cls].len / 2 + 6) { near++; if (c.cls >= 5) truck = true; }
        }
        if (truck) { score += 3; why = 'truck'; } else if (near) { score += near > 1 ? 2.6 : 1.4; why = 'gap'; }
        if (before < 80) { score += 3.2; why = 'strip'; }
        if (past) { score += 2.4; if (why === 'open') why = 'block'; }
        score -= bend;
        if (score > best && !roads.onOtherRoad(p, p.at(s, p.laneCenter(lane), SPOT), net)) { best = score; this.fs = s; this.fl = lane; this.fd = why; }
      }
    }
    return this.fl >= 0;
  }
  private place(t: number, v: PlayerView, T: Traffic, net: Network, roads: Pickups, strips: Strips, closed: Closed) {
    const N = CHASE.nitro, p = v.path;
    this.next = t + 0.4;
    if (!p.main || p.lanes < 3 || v.v < 14 || this.on >= 3) return;
    this.stats.tries++;
    const sp = Math.max(18, v.v), at = clamp(sp * N.lead, N.near, N.far);
    if (!this.seek(v, T, net, roads, strips, closed, v.s + at, at / sp, sp, -1)) return;
    const s = this.fs, lane = this.fl, eta = (s - v.s) / sp;
    this.set(v, s, lane, this.fd, t);
    this.comes.push(t + eta);
    // now and then a second one, a lane over, `pairS` s on at the speed the first gives: two in a row chain
    if (this.r() < N.pair) {
      const fast = sp + 18, eta2 = eta + N.pairS;
      if (this.seek(v, T, net, roads, strips, closed, s + fast * N.pairS, eta2, fast, lane)) this.set(v, this.fs, this.fl, 'pair', t);
    }
    this.next = Math.max(t + 0.5, t + eta + lerp(N.every[0], N.every[1], this.r()) - N.lead);
  }
  private set(v: PlayerView, s: number, lane: number, dare: Dare, t: number) {
    const c = this.list.find((x) => !x.live); if (!c) return null;
    const p = v.path, d = p.laneCenter(lane), w = p.at(s, d, SPOT);
    c.live = true; c.path = p; c.s = s; c.lane = lane; c.d = d; c.x = w.x; c.y = w.y; c.z = w.z; c.born = t; c.gone = -1; c.was = s - v.s; c.dare = dare; c.id = ++this.stats.placed;
    this.stats[dare]++;
    return c;
  }
  /** one as soon as there is a place for it: the road the jets open */
  gift(t: number) { this.next = Math.min(this.next, t); }
  /** (tests) one `ahead` m in front of you in `lane` */
  put(v: PlayerView, ahead: number, lane: number, t: number) { return this.set(v, v.s + ahead, lane, 'open', t); }
}
