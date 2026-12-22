// The rest of the county (Pursuit, crazier, 2026-12-22; owner: "HOTTER PURSUIT MODE"): police that are only seen. They
// are not in the traffic, they take no part in the rules and nothing ever touches them, so each has a place where you
// can't be: over the median, on a bridge over the road, half up on the kerb of a side street, or well behind you. None of
// them is ever on your own pavement in front of you or beside you, shoulders included.
//   (the one that waits and the nearer of Heat 2's two are in the median's dirt itself, right behind your barrier, wherever it
//   is wide enough, else on the shoulder across it)
//   wait   Heat 1: one, dark in or across the median ahead; it lights up as you come, pulls out as you go by and
//          hangs behind you over there; at Heat 2 it is one of the two that race
//   run    racing your way on the opposite carriageway, in its lanes nearest you: Heat 2 two (they come past from behind),
//          Heat 3 three, Heat 4 five, Heat 5 ten (eight on Retro Low); they leave to behind or far ahead
//   back   Heat 4 and 5: at least 25 m behind you, a file on the left shoulder, and only the lights of another on the right one
//   park   Heat 4 and 5: standing on the shoulder across the median with flares, passing by
//   over   Heat 4 and 5: on the street bridges over the road
//   mouth  Anaheim: in the mouths of the side streets and on the kerbs of your own: Heat 1 one, Heat 2 two (dark till you
//          are near), from Heat 3 eight (six on Low)
// None is made or let go within CLEAR_M of you. The oncoming traffic is drawn (only drawn: Traffic.aside) out of the
// convoy's lanes. Everything comes from a fixed pool; nothing is allocated in a frame.

import * as THREE from 'three';
import { STEP, type Path } from '../../world/Path';
import type { Hit, Network, Overpass } from '../../world/Network';
import type { StreetGraph } from '../../anaheim/StreetGraph';
import type { PlayerView, Traffic } from '../../traffic/Traffic';
import { clamp } from '../../util';
import { Build, BLACK, DARK, STEEL, WHITE, GLASS, RED, BLUE } from './groundModels';

/** how many run beside you at each heat; Retro Low's top is LOW_MOST */
export const CONVOY = [0, 0, 2, 3, 5, 10] as const;
/** and how many wait dark across the median; the most on Anaheim's kerbs at each heat (Low: LOW_KERBS) */
export const WAIT = [0, 1, 0, 0, 0, 0] as const, KERBS = [0, 1, 2, 8, 8, 8] as const;
export const LOW_KERBS = 6;
export const LOW_MOST = 8;
export const CLEAR_M = 150;
const BACK = [0, 0, 0, 0, 2, 3] as const, BACK_LIGHTS = [0, 0, 0, 0, 0, 4] as const, PARK_GAP = [0, 0, 0, 0, 330, 200] as const;
const SLOTS = [[36, 54, 72, 92, 112], [28, 45, 63, 82, 102]] as const;      // m ahead of you, from the rear, by file
const BACK_AT = [[-40, -55, -70], [-66, -82, -100, -120]] as const;
const FROM_BEHIND = -172, FROM_AHEAD = 320, GONE_BEHIND = -182, GONE_AHEAD = 345;
const WAIT_AHEAD = 176, WAIT_BEHIND = -38, WAIT_S = 9, WAIT_GAP_S = 9;       // m ahead where one stands; where it hangs behind you then, and for how long; s to the next
const LAUNCH = 18, HOLD_S = 3, PAIR_GAP = 11;     // m/s2 as it pulls out; s it runs level with you first; m between the two of Heat 2
const NEAR_M = 95, NEAR_S = 2.6;           // one that waits lights up when you are this near, in m or in s
const OWN_LEFT = 2.1, MID = 1.0;           // m: the left shoulder a parked car needs, and its middle from that shoulder's outer edge
const N = 30;

export type SceneKind = 'run' | 'back' | 'park' | 'wait' | 'over' | 'mouth';
export interface SceneUnit {
  on: boolean; kind: SceneKind; body: boolean; suv: boolean; id: number;
  path: Path | null; dir: 1 | -1; s: number; d: number; v: number; file: number;
  u: number;                               // m ahead of you along the road
  leaving: boolean; flares: number;
  hot: boolean; lit: number; out: number;  // (one that waits: it has seen you; its lights, 0..1; s since it pulled out)
  med: boolean; ends: boolean; look: number;                       // in the median's dirt; the dirt runs out ahead; s to its next look
  x: number; y: number; z: number; h: number; pitch: number;       // where it is (world), the way it points
}
export interface SceneCtx { dt: number; low: boolean; traffic: Traffic; net?: Network | null; streets?: StreetGraph | null;
  edge?: number; back?: number }           // how far to the side the view reaches (its tangent, short of the edge), and how far behind you it stands: the ones to be seen at Heat 1 and 2 drive as near as that shows them

const DIRT = 2.15, DIRT_M = 4.5, DOWN_M = 0.12;      // m from your pavement's edge to its middle (the barrier's back is at 0.95); the least width between the two pavements; how much lower the dirt is
const P2 = { s: 0, d: 0 }, A2 = { x: 0, y: 0, z: 0, h: 0 }, HITS: Hit[] = [];
const PR = { s: 0, d: 0 }, AT = { x: 0, y: 0, z: 0, h: 0 }, SP = { x: 0, y: 0, z: 0, h: 0, k: 0, slope: 0 };

export class Convoy {
  readonly list: SceneUnit[] = Array.from({ length: N }, (_, i) => ({ on: false, kind: 'run', body: true, suv: false, id: i, path: null, dir: 1, s: 0, d: 0, v: 0, file: 0, u: 0, leaving: false, flares: 0, hot: true, lit: 1, out: 0, med: false, ends: false, look: 0, x: 0, y: 0, z: 0, h: 0, pitch: 0 }));
  /** the other carriageway (null: none here), and where you are along it */
  twin: Path | null = null; private own: Path | null = null; private sT = 0; private away = 0; private lost = 0;
  private spawnT = 0; private backT = 0; private front = false; private nextPark = 0; private waitT = 0; private heat = 0; private net: Network | null = null; private edge = 0.35; private back = 8; private ownS = 0; private lookT = 0; private t = 0;
  private lx = 0; private lz = 0; private seen = false; private seq = 0;
  readonly aside: NonNullable<Traffic['aside']> = { path: null, s: 0, files: 2, k: 0 };

  /** everybody gone at once: a new run, or you have been moved somewhere else */
  clear() { for (const c of this.list) c.on = false; this.twin = this.own = null; this.spawnT = 1; this.backT = this.lookT = this.lost = 0; this.nextPark = this.waitT = 0; this.aside.path = null; this.aside.k = 0; this.seen = false; }
  /** somebody is still to be seen, or the oncoming traffic is still drawn aside */
  get any() { if (this.aside.path) return true; for (const c of this.list) if (c.on) return true; return false; }
  count(kind: SceneKind) { let n = 0; for (const c of this.list) if (c.on && c.kind === kind && !c.leaving) n++; return n; }

  private take(kind: SceneKind): SceneUnit | null {
    for (const c of this.list) if (!c.on) {
      c.on = true; c.kind = kind; c.body = true; c.leaving = false; c.flares = 0; c.hot = true; c.lit = 1; c.out = 0; c.med = c.ends = false; c.look = 0; c.path = null; c.v = 0; c.pitch = 0; c.id = this.seq++; c.suv = c.id % 3 === 1; return c;
    }
    return null;
  }

  // the carriageway of the same freeway that runs the other way
  private find(net: Network, p: Path) {
    for (const q of net.mains) if (q !== p && q.route === p.route && Math.abs(q.id - p.id) === 1 && (q.id >> 1) === (p.id >> 1)) return q;
    return null;
  }
  private nearest(p: Path, x: number, z: number) {
    let best = Infinity, at = 0; for (let i = 0; i < p.n; i += 30) { const d = (p.xs[i] - x) ** 2 + (p.zs[i] - z) ** 2; if (d < best) { best = d; at = i; } } return at * STEP;
  }

  /** once a frame. `heat` 0: everybody leaves (the run is over) */
  frame(v: PlayerView, heat: number, c: SceneCtx) {
    const dt = c.dt; if (dt <= 0) return; this.heat = heat; this.net = c.net ?? null; this.edge = c.edge ?? 0.35; this.back = c.back ?? 8;
    if (this.seen && Math.abs(v.x - this.lx) + Math.abs(v.z - this.lz) > 60) this.clear();
    this.seen = true; this.lx = v.x; this.lz = v.z; this.t += dt; this.ownS = v.s;
    const city = !!c.streets, fwd = Math.cos(v.psi - v.path.heading(v.s)) > 0.5, road = !city && !!c.net && v.path.main && fwd;
    // which carriageway is across the median, and is it level with this one and close enough to see?
    if (road && v.path !== this.own) {
      this.own = v.path; const t = this.find(c.net!, v.path);
      if (t !== this.twin) { for (const o of this.list) if (o.on && (o.kind === 'run' || o.kind === 'wait')) o.leaving = true; this.twin = t; if (t) this.sT = this.nearest(t, v.x, v.z); }
    }
    const T = this.twin; let level = false;
    if (T) { T.project(v.x, v.z, this.sT, PR); this.sT = PR.s; this.away = -PR.d + T.edgeL; level = road && PR.d < T.paveL && this.away < 62 && Math.abs(T.height(PR.s) - v.path.height(v.s)) < 6; }
    this.lost = level ? 0 : this.lost + dt;
    const files = T && T.lanes >= 4 ? 2 : 1, want = level || this.lost < 1.2 ? Math.min(CONVOY[heat], c.low ? LOW_MOST : 99, files * 5) : 0;
    this.trim('run', want); this.trim('back', road ? 99 : 0);
    // the one that waited joins the race at the next heat; another heat, or the run's end, and it lets go
    for (const o of this.list) if (o.on && o.kind === 'wait' && !o.leaving && heat !== 1) { if (heat && level && o.path === T && this.count('run') < want) { o.kind = 'run'; o.file = 1; o.hot = true; } else o.leaving = true; }
    this.waitT -= dt; if (level && T && this.waitT <= 0 && this.count('wait') < WAIT[heat]) this.ambush(T);
    this.spawnT -= dt; this.backT -= dt;
    if (level && T && this.spawnT <= 0 && this.count('run') < want) { this.join(T, files, v); this.spawnT = 0.45; }
    if (road && this.backT <= 0) { this.follow(v, heat, c.low); this.backT = 0.6; }
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = 0.25; if (road && heat >= 4) { if (level && T) this.shoulder(T, v, heat); this.bridges(c.net!, v, c.low); } else if (city && heat) this.mouths(c.streets!, v, c.low ? Math.min(LOW_KERBS, KERBS[heat]) : KERBS[heat]); }
    this.move(v, dt);
    // the oncoming traffic is drawn clear of the convoy's lanes
    const a = this.aside; let any = false; for (const o of this.list) if (o.on && o.kind === 'run' && o.path === T) any = true;
    if (T && (any || want > 0)) { if (a.path !== T) { a.path = T; a.k = 0; } a.files = files; a.k = Math.min(1, a.k + dt * 0.4); } else a.k = Math.max(0, a.k - dt * 0.4);
    a.s = this.sT; if (a.k <= 0) a.path = null;
    c.traffic.aside = a.path ? a : null;
  }

  // too many: the one furthest back lets go
  private trim(kind: SceneKind, want: number) {
    let n = this.count(kind);
    while (n > want) { let last: SceneUnit | null = null; for (const c of this.list) if (c.on && c.kind === kind && !c.leaving && (!last || c.u < last.u)) last = c; if (!last) return; last.leaving = true; n--; }
  }

  private join(T: Path, files: number, v: PlayerView) {
    let a = 0, b = 0; for (const c of this.list) if (c.on && c.kind === 'run' && !c.leaving) { if (c.file) b++; else a++; }
    const file = files > 1 && (this.heat === 2 ? !b : b < a) ? 1 : 0;      // (Heat 2: one on the shoulder nearest you, one in the lane beside it) this.front = !this.front && this.heat > 2;
    const u = this.front ? FROM_AHEAD : FROM_BEHIND, s = this.sT - u;
    if (s < 420 || s > T.end - 60) return;
    for (const c of this.list) if (c.on && c.path === T && (c.leaving || c.file === file) && Math.abs(c.s - s) < (c.leaving ? 90 : 16)) return;      // (one that is on its way out is not run into)
    const c = this.take('run'); if (!c) return;
    c.path = T; c.dir = -1; c.file = file; c.s = s; c.u = u; if (this.heat === 2 && file) { const d = this.run(T, s, u, 480); c.med = d === d; c.d = d; }
    c.d = this.lane(c, T); c.v = Math.max(0, v.v + (this.front ? -30 : 30)); c.u = u; this.place(c);
  }

  // Heat 1: dark on the inner shoulder of the other carriageway, pointing your way
  private ambush(T: Path) {
    const s = this.sT - WAIT_AHEAD; if (s < 420) return; const room = this.run(T, s, WAIT_AHEAD, 260); if (room !== room && T.edgeL - T.paveL < OWN_LEFT) return;
    const c = this.take('wait'); if (!c) return;
    c.path = T; c.dir = -1; c.s = s; c.u = WAIT_AHEAD; c.suv = false; c.hot = false; c.lit = 0;
    c.med = room === room; c.d = c.med ? room : T.paveL + MID; this.place(c);
    this.waitT = WAIT_GAP_S;
  }

  // the median's dirt beside `s` of the other carriageway, right behind your own barrier: where across that road it is, or NaN
  // where there is no room (a barrier shared by both, another road in it, a bridge's open air, or the roads at two levels)
  private dirt(T: Path, s: number, u: number, all: boolean) {
    const p = this.own, net = this.net; if (!p || !net || s < 30 || s > T.end - 30) return NaN;
    T.at(s, T.paveL, A2); p.project(A2.x, A2.z, this.ownS + u, P2); const gap = p.paveL - P2.d;
    if (P2.s < 5 || P2.s > p.end - 5 || gap < DIRT_M || gap > 60 || Math.abs(p.height(P2.s) - A2.y) > 0.8) return NaN;
    const d = T.paveL - (gap - DIRT); if (!all) return d;
    T.at(s, d, A2); if (A2.y - net.ground(A2.x, A2.z) > 3) return NaN;
    HITS.length = 0; net.near(A2.x, A2.z, 1.2, HITS);
    for (const h of HITS) if (h.path.height(clamp(h.s, 0, h.path.len)) < A2.y + 4) return NaN;      // (one well overhead is no matter)
    return d;
  }
  // ... and the same if it goes on for `m` metres from there, your way
  private run(T: Path, s: number, u: number, m: number) {
    const d = this.dirt(T, s, u, true); for (let k = 12; k <= m && d === d; k += 12) { const e = this.dirt(T, s - k, u + k, true); if (e !== e) return NaN; } return d;
  }
  // where one that races drives: its own lane; at Heat 2 the nearer of the two on the shoulder beside your median
  private lane(c: SceneUnit, p: Path) { if (c.med) { const d = this.dirt(p, c.s, c.u, false); return d === d ? d : c.d; } return this.heat === 2 && c.file && p === this.twin ? p.paveL + MID + 0.15 : p.laneCenter(c.file); }

  private follow(v: PlayerView, heat: number, low: boolean) {
    const p = v.path; let l = 0, r = 0; for (const c of this.list) if (c.on && c.kind === 'back' && !c.leaving) { if (c.file) r++; else l++; }
    const left = p.edgeL - p.paveL > 2.1 && l < BACK[heat] - (low ? 1 : 0), s = v.s + FROM_BEHIND;
    if ((!left && r >= BACK_LIGHTS[heat]) || s < 10) return;
    const file = left ? 0 : 1; for (const c of this.list) if (c.on && c.kind === 'back' && c.file === file && Math.abs(c.s - s) < 14) return;
    const c = this.take('back'); if (!c) return;
    c.path = p; c.dir = 1; c.file = file; c.body = left; c.s = s; c.d = left ? p.paveL + 1.02 : p.paveR - 1.05; c.v = v.v + 20; c.u = FROM_BEHIND; this.place(c);
  }

  // one or two standing on the other carriageway's inner shoulder, pointing your way, flares behind them; none by a ramp
  private shoulder(T: Path, v: PlayerView, heat: number) {
    const s = v.s + 350, at = this.sT - 350; if (this.nextPark < v.s || this.nextPark > v.s + 2000) this.nextPark = s;
    if (s < this.nextPark || v.v < 8 || at < 60 || T.edgeL - T.paveL < OWN_LEFT) return;
    for (const j of T.out) if (Math.abs(j.s - at) < 60) return;
    for (const j of T.inc) if (Math.abs(j.toS - at) < 60) return;
    for (const o of this.list) if (o.on && o.kind !== 'over' && o.path === T && Math.abs(o.s - at) < 24 && o.kind !== 'run') return;
    const two = heat === 5 && this.seq % 2 === 0;
    for (let i = two ? 1 : 0; i >= 0; i--) {
      const c = this.take('park'); if (!c) return;
      c.path = T; c.dir = -1; c.s = at - i * 9.5; c.d = T.paveL + MID; c.u = this.sT - c.s; c.flares = i ? 0 : 3; this.place(c);
    }
    this.nextPark = s + PARK_GAP[heat];
  }

  // on the deck of a street bridge ahead, along its edge on your side
  private bridges(net: Network, v: PlayerView, low: boolean) {
    const p = v.path;
    for (const o of net.overpasses) {
      const mx = (o.ax + o.bx) / 2, mz = (o.az + o.bz) / 2, dx = mx - v.x, dz = mz - v.z, r = Math.hypot(dx, dz);
      if (r > 760 || r < 250 || dx * Math.sin(v.psi) + dz * Math.cos(v.psi) < 200) continue;
      let had = false; for (const c of this.list) if (c.on && c.kind === 'over' && c.file === o.id) had = true; if (had) continue;
      this.cross(p, v.s, o, low);
    }
  }
  private cross(p: Path, s0: number, o: Overpass, low: boolean) {
    const L = Math.hypot(o.bx - o.ax, o.bz - o.az), ex = (o.bx - o.ax) / L, ez = (o.bz - o.az) / L; let was = 0;
    for (let s = s0 + 230; s < Math.min(p.end, s0 + 720); s += 6) {
      const at = p.at(s, 0, AT), side = (at.x - o.ax) * ez - (at.z - o.az) * ex, t = (at.x - o.ax) * ex + (at.z - o.az) * ez;
      if (was && side * was < 0) {
        if (s - s0 < CLEAR_M + 90 || t < 0 || t > L || o.y < at.y + 4) return;
        const near = Math.sign(was) * (o.w / 2 - 1.75);              // (its edge that faces you)
        for (let i = 0; i < (low ? 2 : 3); i++) {
          const k = t + (i - (low ? 0.5 : 1)) * 8.5; if (k < 5 || k > L - 5) continue;
          const c = this.take('over'); if (!c) return;
          c.file = o.id; c.x = o.ax + ex * k + ez * near; c.z = o.az + ez * k - ex * near; c.y = o.y; c.h = Math.atan2(ex, ez); c.u = s - s0;
        }
        return;
      }
      was = side;
    }
  }

  // Anaheim: half up on the kerb of the streets that cross yours, facing you, on the corners you have not reached yet
  private mouths(g: StreetGraph, v: PlayerView, most: number) {
    let p = v.path, link = g.links[(-p.id - 1) >> 1], far = p.len - v.s; if (!link) return;
    this.kerb(g, p, -v.s);
    for (let step = 0; step < 6 && far < 520; step++) {
      const node = p.id % 2 === 0 ? link.from : link.to, joins = g.nodes.get(node); if (!joins) return;
      const h = p.heading(p.len); let next: Path | null = null;
      for (const road of joins) {
        if (road === link) continue;
        const starts = road.from === node, q = road.path(), t = Math.cos(q.heading(starts ? 0 : q.len) - h) * (starts ? 1 : -1);
        if (t > 0.9 && (starts || road.twoWay) && road.label === link.label) next = road.path(!starts);
        else if (Math.abs(t) < 0.6 && far > CLEAR_M + 25 && this.count('mouth') < most) for (let e = -1; e <= 1; e += 2) if (e > 0 || road.twoWay) this.mouth(g, road.id, q, starts, e, road.width);
      }
      if (!next) return; this.kerb(g, next, far); p = next; link = g.links[(-p.id - 1) >> 1]; far += p.len;
    }
  }
  // and on the kerb of your own street, on your right, between its palms and lamps; `to`: m to where this piece of it begins
  private kerb(g: StreetGraph, p: Path, to: number) {
    const link = g.links[(-p.id - 1) >> 1]; if (!link || link.departure) return;
    const back = p.id % 2 === 0, q = link.path();
    for (let k = 0, s = 26.5; s < q.len - 24; k += 1, s += 19) {
      const away = to + (back ? q.len - s : s); if ((k + link.id) % 3 || away < CLEAR_M + 25 || away > 420) continue;
      let n = 0; for (const c of this.list) if (c.on && c.kind === 'mouth' && c.file >= 1e6) n++; if (n >= Math.min(4, KERBS[this.heat])) return;
      this.stand(g, 1e6 + link.id * 1000 + k, link.id, q, s, back ? -1 : 1, link.width, !back);
    }
  }
  private mouth(g: StreetGraph, id: number, q: Path, starts: boolean, right: number, width: number) {
    const k = Math.round(((starts ? 24 : q.len - 24) - 26.5) / 19), s = 26.5 + 19 * k; if (s < 20 || s > q.len - 20) return;
    this.stand(g, id * 4 + (starts ? 1 : 0) + (right > 0 ? 2 : 0), id, q, s, (starts ? 1 : -1) * right, width, starts);
  }
  private stand(g: StreetGraph, key: number, id: number, q: Path, s: number, side: number, width: number, starts: boolean) {
    for (const c of this.list) if (c.on && c.kind === 'mouth' && c.file === key) return;
    // (between the palms and the lamps, which stand every 19 m from 17: Blocks.streetside)
    const d = side * (width + 0.42), at = q.at(s, d, AT), x = at.x, z = at.z, y = at.y;
    for (const o of g.near(x, z)) if (o.id !== id && o.gap(x, z) < 2.6) return;
    if (g.onReturn(x, z, 2)) return;
    const c = this.take('mouth'); if (!c) return;
    c.file = key; c.x = x; c.z = z; c.y = y; c.h = q.heading(s) + (starts ? Math.PI : 0); c.u = 200; if (this.heat < 3) { c.hot = false; c.lit = 0; }
  }

  private place(c: SceneUnit) {
    const p = c.path!; p.at(c.s, c.d, AT); p.sample(c.s, SP); c.x = AT.x; c.y = AT.y; c.z = AT.z; c.h = AT.h + (c.dir < 0 ? Math.PI : 0); c.pitch = Math.atan(SP.slope) * c.dir;
    if (c.med && this.own) c.y = Math.min(c.y, this.own.height(clamp(this.ownS + c.u, 0, this.own.len))) - DOWN_M;
  }
  // its place in its file: a convoy's counted from the rear, those behind you from the front
  private rank(c: SceneUnit) { let k = 0; for (const o of this.list) if (o.on && o !== c && o.kind === c.kind && o.file === c.file && !o.leaving && (c.kind === 'back' ? o.u > c.u : o.u < c.u || (o.u === c.u && o.id < c.id))) k++; return k; }

  private move(v: PlayerView, dt: number) {
    const sn = Math.sin(v.psi), cs = Math.cos(v.psi), run = Math.max(0, v.v);
    for (const c of this.list) {
      if (!c.on) continue;
      const along = (c.x - v.x) * sn + (c.z - v.z) * cs, dist = Math.hypot(c.x - v.x, c.z - v.z);
      const star = c.kind === 'wait' || c.kind === 'mouth' || (this.heat === 2 && c.kind === 'run'), near = !star ? 0 : clamp(Math.abs((c.x - v.x) * cs - (c.z - v.z) * sn) / this.edge - this.back, 12, 75), go = !star ? 0 : (run * run) / (2 * LAUNCH) + near;   // (as near ahead as the view still shows it, and from where it has to pull out to be there)
      if (!c.hot && along > 0 && along < Math.min(145, Math.max(NEAR_M, run * NEAR_S, go + 25))) c.hot = true;
      if (c.hot && c.lit < 1) c.lit = Math.min(1, c.lit + dt * 4);
      if (c.kind === 'run' || c.kind === 'back' || c.kind === 'wait') {
        const p = c.path!, ref = c.kind !== 'back' && p === this.twin ? this.sT : c.kind === 'back' && p === v.path ? v.s : NaN;
        c.u = ref === ref ? c.dir * (c.s - ref) : Math.sign(along || 1) * dist;
        // towards its place: quicker the further off it is, a few metres of drift about it, never a jump
        let to: number;
        if (c.leaving || ref !== ref) to = run < 20 ? run + 24 : Math.max(0, run - 38);
        else if (c.kind === 'wait') {                                      // (it stands till you are nearly there, pulls out, runs level with you, then falls in behind you)
          if (c.hot && (c.out > 0 || c.u < go)) c.out += dt;
          const past = c.out - run / LAUNCH - HOLD_S;
          to = c.out <= 0 ? 0 : past < 0 ? run + clamp((near - c.u) * 0.55, -20, 12) : Math.max(0, Math.min(run + clamp((WAIT_BEHIND - c.u) * 0.55, -34, 30), run + Math.sqrt(30 * Math.max(0, -26 - c.u))));
          if (past > WAIT_S || (c.u < 0 && !c.hot)) { c.leaving = true; this.waitT = WAIT_GAP_S; }
        } else if (c.kind === 'run') {
          const two = this.heat === 2, D = this.lane(c, p); let clear = true;
          if (Math.abs(D - c.d) > 0.05) for (const o of this.list) if (o.on && o !== c && o.kind === 'run' && o.path === p && Math.abs(o.s - c.s) < 8.5) clear = false;      // (it changes lanes only with nobody beside it)
          if (clear && !c.med) c.d += clamp(D - c.d, -2.6 * dt, 2.6 * dt);
          const S = SLOTS[c.file], at = (two ? near + (c.file ? 0 : PAIR_GAP * (1 + this.rank(c))) : S[Math.min(S.length - 1, this.rank(c))] + clamp((this.away - 12) * 0.6, 0, 18)) + (two ? 1.2 : 3.2) * Math.sin(this.t * (0.31 + 0.04 * (c.id % 5)) + c.id * 2.4);
          to = Math.max(0, run + clamp((at - c.u) * 0.55, -34, two && c.u < 0 ? 58 : 40));
        } else {
          const S = BACK_AT[c.file], at = S[Math.min(S.length - 1, this.rank(c))] + 2 * Math.sin(this.t * 0.4 + c.id * 1.7);
          to = Math.max(0, Math.min(run + clamp((at - c.u) * 0.55, -34, 30), run + Math.sqrt(30 * Math.max(0, -34 - c.u))));
        }
        // (in the dirt it keeps along your barrier; where the dirt ends it stands on its brakes and is left behind)
        if (c.med && p === this.twin && c.v > 1) {
          c.d += clamp(this.lane(c, p) - c.d, -6 * dt, 6 * dt); c.look -= dt;
          if (c.look <= 0 && !c.ends) { c.look = 0.08; for (let k = 0; k < 2 && !c.ends; k++) { const m = 10 + k * 5 + (c.v * c.v) / 100, d = this.dirt(p, c.s - m, c.u + m, true); if (d !== d || Math.abs(d - c.d) > 1 + m * 0.12) c.ends = true; } if (c.ends && c.kind === 'wait') this.waitT = 2; }
        }
        if (c.med && (c.ends || c.leaving || p !== this.twin || (c.kind === 'run' && this.heat > 2))) { to = 0; c.leaving = true; }
        const left = c.dir < 0 ? c.s : p.end - c.s;                        // (its road runs out: it brakes in good time)
        if (left < 30 + (c.v * c.v) / 26) { to = 0; c.leaving = true; }
        // (and never into the one in front of it, whatever either is doing)
        let hard = c.kind === 'back' ? 60 : c.ends ? 55 : 26;
        for (const o of this.list) if (o.on && o !== c && o.path === p && o.kind === c.kind && o.file === c.file) { const gap = c.dir * (o.s - c.s); if (gap > 0 && gap < 60) { const top = o.v + Math.sqrt(36 * Math.max(0, gap - 9)); if (to > top) { to = top; hard = 90; } } }
        c.v += clamp(to - c.v, -hard * dt, (c.kind === 'wait' ? LAUNCH : 34) * dt); if (left < 4) c.v = 0;
        c.s += c.dir * c.v * dt; this.place(c);
      } else c.u = Math.sign(along || 1) * dist;
      if (c.u < GONE_BEHIND || c.u > (c.kind === 'over' || c.kind === 'mouth' ? 900 : c.kind === 'park' ? 420 : GONE_AHEAD)) c.on = false;
    }
  }
}

// ------------------------------------------------------------------------------------------------------- the unit
// One geometry for every unit's light bar and marks, and for the whole of a unit that is only seen. Two shapes on one
// set of triangles (the patrol car, the heavy SUV: `aSuv`), told apart by the instance; what an instance does not want
// folds to a point. aPart: 0 body, 1 the bar's red half, 2 its blue half, 3 the bar's foot, 4 doors and push bar,
// 5 the roof's white panel, 6 tail lamps, 7 headlamps (1, 2, 3 and 5 stand on the roof: y from it, z from the bar).
interface Shape { l: number; w: number; sill: number; belt: number; hood: number; deck: number; roof: number; ws0: number; ws1: number; bl0: number; bl1: number; ax: readonly [number, number]; r: number; door: readonly [number, number, number, number]; bar: number }
const PATROL: Shape = { l: 2.44, w: 0.82, sill: 0.28, belt: 0.92, hood: 0.86, deck: 0.98, roof: 1.42, ws0: -0.95, ws1: -0.25, bl0: 0.85, bl1: 1.5, ax: [-1.565, 1.265], r: 0.34, door: [-0.84, 0.86, 0.36, 0.88], bar: 0.36 };
const SUV: Shape = { l: 2.3, w: 0.84, sill: 0.4, belt: 1.08, hood: 1.04, deck: 1.1, roof: 1.68, ws0: -1, ws1: -0.38, bl0: 1.9, bl1: 2.1, ax: [-1.495, 1.195], r: 0.37, door: [-0.86, 0.72, 0.46, 1.03], bar: 0.42 };
/** where a scenery unit's bar stands: on its own roof */
export const ROOF = [PATROL.roof, SUV.roof] as const;

function shape(b: Build, q: Shape) {
  const { l, w, sill, belt, hood, deck, roof, ws0, ws1, bl0, bl1 } = q, t = w - 0.17, n = w - 0.08;
  b.mark = 0;
  for (const s of [-1, 1]) {
    const f = (a: number[], c: number[], d: number[], e: number[], col = BLACK) => (s > 0 ? b.quad(a, c, d, e, col) : b.quad(e, d, c, a, col));
    f([s * w, sill, l - 0.06], [s * w, sill, -l + 0.12], [s * w, hood - 0.1, -l + 0.12], [s * w, belt, l - 0.06]);      // the flank
    f([s * w, belt, bl1], [s * w, hood - 0.08, ws0], [s * t, roof - 0.04, ws1], [s * t, roof - 0.04, bl0], GLASS);          // the side windows
    for (const z of q.ax) { const x = s * (w + 0.012), k = q.r; f([x, 0, z + k * 0.6], [x, 0, z - k * 0.6], [x, 1.7 * k, z - k], [x, 1.7 * k, z + k], DARK); }
  }
  b.quad([-n, hood - 0.16, -l], [n, hood - 0.16, -l], [w, hood, ws0], [-w, hood, ws0], BLACK);                    // the bonnet
  b.quad([-n, sill, -l], [n, sill, -l], [n, hood - 0.16, -l], [-n, hood - 0.16, -l], BLACK);                              // the nose
  b.quad([-w, hood, ws0], [w, hood, ws0], [t, roof, ws1], [-t, roof, ws1], GLASS);
  b.quad([-t, roof, ws1], [t, roof, ws1], [t, roof, bl0], [-t, roof, bl0], BLACK);
  b.quad([-t, roof, bl0], [t, roof, bl0], [w, deck, bl1], [-w, deck, bl1], GLASS);
  b.quad([-w, deck, bl1], [w, deck, bl1], [w, deck - 0.03, l], [-w, deck - 0.03, l], BLACK);
  b.quad([-w, deck - 0.03, l], [w, deck - 0.03, l], [w, sill, l], [-w, sill, l], BLACK);                                  // the tail
  for (const s of [-1, 1]) {
    const x0 = Math.min(s * 0.42, s * 0.78), x1 = Math.max(s * 0.42, s * 0.78);
    b.mark = 6; b.quad([x0, deck - 0.12, l + 0.015], [x1, deck - 0.12, l + 0.015], [x1, deck - 0.26, l + 0.015], [x0, deck - 0.26, l + 0.015], RED);
    b.mark = 7; b.quad([x0, hood - 0.34, -l - 0.015], [x1, hood - 0.34, -l - 0.015], [x1, hood - 0.2, -l - 0.015], [x0, hood - 0.2, -l - 0.015], WHITE);
  }
  // black and white: two doors a side and the roof, and a push bar
  b.mark = 4; const [z0, z1, y0, y1] = q.door, mid = (z0 + z1) / 2, x = w + 0.012;
  for (const s of [-1, 1]) for (const [a, c] of [[z0, mid - 0.02], [mid + 0.02, z1]]) { if (s > 0) b.quad([x, y0, c], [x, y0, a], [x, y1, a], [x, y1, c], WHITE); else b.quad([-x, y1, c], [-x, y1, a], [-x, y0, a], [-x, y0, c], WHITE); }
  b.box(-0.5, 0.5, q.bar + 0.24, q.bar + 0.36, -l - 0.2, -l - 0.1, STEEL, 0, 0); b.quad([-0.4, q.bar - 0.06, -l - 0.12], [0.4, q.bar - 0.06, -l - 0.12], [0.4, q.bar + 0.24, -l - 0.12], [-0.4, q.bar + 0.24, -l - 0.12], STEEL);
  b.mark = 5; b.quad([-0.56, 0.02, 0.24], [0.56, 0.02, 0.24], [0.52, 0.012, bl0 + 0.06], [-0.52, 0.012, bl0 + 0.06], WHITE);
  // the light bar: a dark foot, three cells of red on the left and three of blue on the right
  b.mark = 3; b.box(-0.7, 0.7, 0, 0.075, -0.17, 0.17, DARK, 0, 0);
  for (let i = 0; i < 2; i++) { b.mark = 1 + i; b.box(i ? 0.02 : -0.69, i ? 0.69 : -0.02, 0.075, 0.2, -0.16, 0.16, i ? BLUE : RED, 0.02, 0.03); }
}

export function unitGeometry() {
  const a = new Build(), b = new Build(); shape(a, PATROL); shape(b, SUV);
  const g = a.done('aPart'), o = b.done(); g.setAttribute('aSuv', o.getAttribute('position')); return g;
}

/** the units' paint, their bars' light with it (aFlash: red, blue), and what folds away. aUnit: 1 the SUV, what the instance
 * is (0 all of it, 1 a real patrol car's or SUV's marks and bar, 2 only the bar), the roof's height, the bar's place along it */
export function unitMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart;\nattribute vec3 aSuv;\nattribute vec4 aUnit;\nattribute vec2 aFlash;\nvarying vec3 vLamp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
	transformed = mix( position, aSuv, aUnit.x );
	bool onRoof = ( aPart > 0.5 && aPart < 3.5 ) || ( aPart > 4.5 && aPart < 5.5 );
	if ( onRoof ) { transformed.y += aUnit.z; transformed.z += aUnit.w; }
	if ( ( aUnit.y > 0.5 && ( aPart < 0.5 || aPart > 5.5 ) ) || ( aUnit.y > 1.5 && aPart > 3.5 ) ) transformed = vec3( 0.0 );
	vLamp = vec3( 0.0 );
	if ( aPart > 0.5 && aPart < 1.5 ) vLamp = vec3( 2.6, 0.1, 0.07 ) * ( 0.04 + aFlash.x );
	else if ( aPart > 1.5 && aPart < 2.5 ) vLamp = vec3( 0.08, 0.42, 3.0 ) * ( 0.04 + aFlash.y );
	else if ( aPart > 5.5 && aPart < 6.5 ) vLamp = vec3( 0.8, 0.02, 0.02 );
	else if ( aPart > 6.5 ) vLamp = vec3( 1.2, 1.18, 1.05 );`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLamp;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vLamp;');
  };
  m.customProgramCacheKey = () => 'ground-unit';
  return m;
}
