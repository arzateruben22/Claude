// The SWAT wall (owner, 2026-12-27: "for level 5 heat, let's make it where a swat team appears on the outer left side barricading
// as a swat team every mile or so to make the game mode harder and if they bump into it, game over"). At Heat 5, about every mile,
// the paved left shoulder and most of the far left lane are shut: barriers, two armoured trucks at an angle and a team with
// shields behind them. Touch it and the run is over. The lane beside it is always open.
//
// It takes its place a mile ahead, out of sight, so everything else on the road can keep clear of it from then on: the traffic
// leaves the lane (Traffic.shut), the roadblocks, the spikes and the jets keep a few seconds away (Squad, Chase), nothing to pick
// up lies there (Cans, pickups, ring). It is called some five seconds ahead: its lights come up, the radio says where, the HUD
// marks it. Where it may stand: `fit`. Its picture is show/swat.ts.
// Deterministic from its own seed (no other part's draws change); nothing allocated while driving.

import type { Path } from '../world/Path';
import type { Hit, Network } from '../world/Network';
import type { PlayerView, Traffic } from '../traffic/Traffic';
import { sweptContact, type ContactOut } from '../traffic/contact';
import { clamp, rng } from '../util';
import { CHASE } from './table';
import type { Squad } from './Squad';

const S = CHASE.swat, MILE = 1609.344, STEP = 25, NEVER = [1e6, 1e6] as const, HITS: Hit[] = [], AT = { x: 0, y: 0, z: 0, h: 0 }, PR = { s: 0, d: 0 };

export interface Wall {
  live: boolean; path: Path | null; s: number;                 // s: its front, the end you come to first
  d: number; wid: number; x: number; y: number; z: number; h: number; v: 0;      // its box on the road: `long` by `wid`, the middle of it
  seen: boolean; called: boolean; passed: boolean; hit: boolean; gap: number;     // gap: m you had beside it (large before you are there)
  id: number; born: number; lit: number; secs: number;         // the run time it took its place, and was called; how many s ahead that was
}

export class SwatWall {
  readonly list: Wall[] = Array.from({ length: 2 }, () => ({ live: false, path: null, s: 0, d: 0, wid: 0, x: 0, y: 0, z: 0, h: 0, v: 0 as const, seen: false, called: false, passed: false, hit: false, gap: 99, id: 0, born: 0, lit: 0, secs: 0 }));
  rush = false;                            // Unstoppable Heat: they come sooner (CHASE.six.park.walls)
  room: ((p: Path, s: number) => boolean) | null = null;      // (Chase) no parked row stands near it
  slow = false;                            // few frames a second (Game): it is called earlier
  count = 0;                               // how many have stood on this run's road
  log: { t: number; road: string; s: number; after: number }[] = [];             // (tests) each one, and how far after the one before
  readonly touch: ContactOut = { speed: 0, nx: 0, nz: 0, depth: 0 };
  private gone = 0; private last = 0;      // m driven, and where on that count the last one stood
  private to = 1e9; private span = 0;      // m to the stretch the next is due in, and its length
  private k = 0; private n = 0; private at = 0;         // the search: its step, how many places were fit so far, the one of them that is drawn
  private on: Path | null = null; private was = 0;
  private r = rng(1);

  reset(seed: number) { this.r = rng(seed); this.count = this.gone = 0; this.log = []; this.on = null; this.slow = this.rush = false; for (const w of this.list) w.live = false; this.arm(false); }
  /** Heat 5 came: the first one, well after it; it went: the ones you have not seen leave */
  arm(on: boolean) {
    for (const w of this.list) if (!w.seen) w.live = false;
    this.last = this.gone; this.due(on ? S.first : NEVER, 0);
  }
  private due([a, b]: readonly [number, number], from: number) { this.to = from + a * MILE; this.span = (b - a) * MILE; this.k = this.n = 0; }

  /** the next one you come to on this road, or null */
  next(v: PlayerView) { for (const w of this.list) if (w.live && !w.passed && w.path === v.path) return w; return null; }

  /**
   * One step. `on`: Heat 5, the police not held off; `calm`: nothing new on the road here; `squad`: what the police have out already.
   * Returns the wall that has just been called, or passed.
   */
  tick(dt: number, t: number, v: PlayerView, T: Traffic, net: Network, on: boolean, calm: boolean, squad: Squad): Wall | null {
    const p = v.path, go = p === this.on ? v.s - this.was : Math.max(0, v.v * dt); if (p !== this.on) this.k = this.n = 0;
    this.on = p; this.was = v.s; this.gone += go; this.to -= go;
    let news: Wall | null = null, one = false;
    for (const w of this.list) {
      if (!w.live) continue;
      const m = w.s - v.s;
      if (w.path !== p) { if (!w.seen || Math.hypot(w.x - v.x, w.z - v.z) > (w.passed ? S.gone : S.see)) w.live = false; continue; }      // (you took another road)
      if (m < S.see) w.seen = true;
      if (m < -S.long - S.gone) w.live = false;
      if (w.passed) continue;
      one = true;
      if (!w.called && m < clamp(v.v * (S.call + (this.slow ? S.slow : 0)), S.callM[0], S.callM[1])) { w.called = true; w.lit = t; w.secs = m / Math.max(1, v.v); news = w; }
      if (m < v.len / 2) { if (m > -S.long - v.len / 2) w.gap = Math.min(w.gap, v.d - v.wid / 2 - (w.d + w.wid / 2)); else { w.passed = true; news = w; } }
    }
    if (on && !calm && !one && p.main && p.lanes >= 4) this.place(t, v, T, net, squad);
    return news;
  }

  // the next one's place, one look a step: any one of the fit ones in the stretch it is due in, else the first fit one past it
  private place(t: number, v: PlayerView, T: Traffic, net: Network, squad: Squad) {
    if (this.to + this.span < S.ahead || this.k * STEP > this.span + MILE) { this.to = Math.max(this.to, S.ahead); this.k = this.n = 0; }      // (long due: from here on)
    const x = this.k * STEP, m = this.to + x + this.r() * STEP;
    if (x <= this.span || !this.n) {
      this.k++; if (m >= S.ahead && !this.fit(v.path, v.s + m, net) && this.r() * ++this.n < 1) this.at = v.s + m;
      if (x + STEP <= this.span || !this.n) return;
    }
    if (this.at - v.s < S.ahead) { this.to = S.ahead; this.k = this.n = 0; return; }
    if (!squad.freeAt(v, this.at) || this.room && !this.room(v.path, this.at) || !this.empty(T, v.path, this.at)) return;
    const w = this.list.find((k) => !k.live); if (w) this.put(w, v.path, this.at, t, this.at - v.s);
  }
  /** one on `p` at `s`, `m` m ahead (its own placing, and the tests') */
  put(w: Wall, p: Path, s: number, t: number, m: number) {
    const a = p.wallL, b = p.edgeL + S.wide, at = p.at(s + S.long / 2, (a + b) / 2, AT);
    w.live = true; w.path = p; w.s = s; w.d = (a + b) / 2; w.wid = b - a; w.x = at.x; w.y = at.y; w.z = at.z; w.h = at.h; w.seen = w.called = w.passed = w.hit = false; w.gap = 99; w.id = ++this.count; w.born = t; w.lit = w.secs = 0;
    this.log.push({ t, road: p.label, s, after: this.gone + m - this.last }); if (this.log.length > 60) this.log.shift();
    this.last = this.gone + m; this.due(this.rush ? CHASE.six.park.walls : S.every, m);
    return w;
  }
  // nobody of the traffic on the spot, or so close before it in its lane that he could not leave it in time
  private empty(T: Traffic, p: Path, s: number) {
    for (const c of T.cars) if (c.path === p && (c.lane === 0 || c.to === 0) && c.s < s + S.long + 12 && c.s > s - S.outS * c.v - 12) return false;
    return true;
  }

  /** why one may not stand at `s` ('' where it may): a ramp near, no room, a bend, something overhead, a bridge, a crest that hides it */
  fit(p: Path, s: number, net: Network): string {
    const C = S.clear, a = s - 100, b = s + S.long + 40, mid = s + S.long / 2;
    if (!p.main || p.id < 0 || p.lanes < 4 || p.edgeL - p.paveL < 2) return 'road';
    if (s < C.sight || b + C.end > p.end) return 'end';
    for (let o = 0; o < 2; o++) for (const j of o ? p.inc : p.out) {
      if (Math.abs(j.s - mid) > C.left) continue;
      if (Math.abs(j.s - mid) < C.right || this.left(p, j.to, j.s, j.toS, o ? -1 : 1)) return 'ramp';
    }
    for (let q = s - 60; q < b; q += 20) if (Math.abs(turn(p, q, q + 20)) > C.bend * 20) return 'bend';
    if (Math.abs(turn(p, s - C.sight, s)) > C.turn) return 'bend';
    const step = p.len / (p.n - 1);
    for (let i = Math.floor(a / step); i <= Math.ceil(b / step); i++) if (!net.hasWall(p, i, 'L')) return 'edge';
    for (let q = s; q <= s + S.long; q += S.long / 2) {
      const at = p.at(q, p.paveL + 2, AT);
      if (Math.abs(at.y - net.ground(at.x, at.z)) > C.deck) return 'bridge';
      for (const h of net.near(at.x, at.z, 6, HITS)) if (h.path !== p && h.s > -5 && h.s < h.path.len + 5 && h.d > h.path.paveL - 1 && h.d < h.path.paveR + 1 && h.path.height(clamp(h.s, 0, h.path.len)) > at.y - 4) return 'other';
    }
    const at = p.at(mid, p.edgeL, AT);
    for (const o of net.overpasses) {
      const ex = o.bx - o.ax, ez = o.bz - o.az, u = clamp(((at.x - o.ax) * ex + (at.z - o.az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      if (Math.hypot(at.x - o.ax - ex * u, at.z - o.az - ez * u) < o.w / 2 + S.long / 2 + C.over) return 'over';
    }
    // from any place in the last stretch before it a driver's eye (1.1 m) meets its trucks (2 m) over the road between
    const top = p.height(mid) + 2;
    for (let q = s - C.sight; q < s - 60; q += 60) { const y = p.height(q) + 1.1; for (let g = q + 30; g < s; g += 30) if (p.height(g) + 0.2 > y + ((top - y) * (g - q)) / (mid - q)) return 'crest'; }
    return '';
  }
  // does the road that leaves (or joins) at `s` lie on the left of this one?
  private left(p: Path, q: Path, s: number, qs: number, way: number) {
    const e = q.sample(clamp(qs + way * 80, 0, q.len)); return p.project(e.x, e.z, clamp(s + way * 80, 0, p.len), PR).d < 0;
  }

  /** the car's box, swept over the step just taken, against every wall: true where it meets one (`touch`: how) */
  hit(v: PlayerView, dt: number): Wall | null {
    for (const w of this.list) if (w.live && sweptContact(v, w, S.long, w.wid, S.high, dt, this.touch)) return w;
    return null;
  }
}
const turn = (p: Path, a: number, b: number) => { const h = p.heading(b) - p.heading(a); return Math.atan2(Math.sin(h), Math.cos(h)); };
