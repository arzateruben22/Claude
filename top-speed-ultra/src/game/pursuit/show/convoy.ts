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
import { clamp, fbm2 } from '../../util';
import { Build, BLACK, DARK, STEEL, WHITE, GLASS, RED, BLUE } from './groundModels';

/** how many run beside you at each heat; Retro Low's top is LOW_MOST */
export const CONVOY = [0, 0, 2, 3, 5, 10] as const;
/** and how many wait dark across the median; the most on Anaheim's kerbs at each heat (Low: LOW_KERBS) */
export const WAIT = [0, 1, 0, 0, 0, 0] as const, KERBS = [0, 2, 3, 8, 8, 8] as const;
export const LOW_KERBS = 6;
export const LOW_MOST = 8;
export const CLEAR_M = 150;
const BACK = [0, 0, 0, 0, 2, 3] as const, BACK_LIGHTS = [0, 0, 0, 0, 0, 4] as const, PARK_GAP = [0, 0, 0, 0, 330, 200] as const;
const SLOTS = [[36, 54, 72, 92, 112], [28, 45, 63, 82, 102]] as const;      // m ahead of you, from the rear, by file
const BACK_AT = [[-40, -55, -70], [-66, -82, -100, -120]] as const;
const FROM_BEHIND = -172, GONE_BEHIND = -182, GONE_AHEAD = 345;
const WAIT_AHEAD = 176, WAIT_BEHIND = -38, WAIT_S = 6, WAIT_GAP_S = 5;       // m ahead where one stands; where it hangs behind you then, and for how long; s to the next
const LAUNCH = 18, HOLD_S = 6, PAIR_GAP = 10;     // m/s2 as it pulls out; s it runs level with you first; m between the two of Heat 2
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
  med: boolean; ends: boolean; look: number;                       // in the dirt right behind your own barrier; the dirt runs out ahead; s to its next look
  side: -1 | 0 | 1; slip: boolean; big: boolean;                   // that dirt is on your left or your right (0: it is not in it); it slides with its tail out; one of Heat 1's and 2's: a heavy unit with a big light bar
  near: number; held: number; yaw: number;                         // m ahead of you where it shows best; s it has been there; rad its nose is turned towards the road
  x: number; y: number; z: number; h: number; pitch: number;       // where it is (world), the way it points
  show: number;                            // (Low, ground.ts) how much of its body is drawn, 0..1; -1: out of reach
  rest: boolean;                           // (it made room for a SWAT wall: back when you are past that)
}
export interface SceneCtx { dt: number; low: boolean; traffic: Traffic; net?: Network | null; streets?: StreetGraph | null;
  edge?: number; edgeL?: number; back?: number }           // how far to the side the view reaches (its tangent, short of the edge), and how far behind you it stands: the ones to be seen at Heat 1 and 2 drive as near as that shows them

const DIRT = 2.3, DIRT_SLIP = 2.75, DIRT_R = 2.6, DOWN_M = 0.12;      // m from your pavement's edge to its middle (the barrier's back is at 0.95): on the left, with its tail out, on the right (past the lamp posts at 1.25); how much lower the dirt is
const FREE_M = 480, AGAIN = 1.6;           // m of free dirt wanted ahead; how much further the other side of you may be for the second of a pair
export const BIG = 1.35;                   // the ones of Heat 1 and 2 are this much larger than the show's plain unit: 6.2 m long, 2.3 m wide and high, a tenth over a full-size police SUV
export const NOSE = 0.85; const NOSE_D = 3.2;          // in Anaheim they wait across the kerb with their nose out to the lanes: rad; m from the kerb to the middle
export const HALF_W = 0.84 * BIG, HALF_L = 2.3 * BIG; const SLIP = 0.14;      // rad the tail hangs out in the dirt
const A2 = { x: 0, y: 0, z: 0, h: 0 }, HITS: Hit[] = [];
const PR = { s: 0, d: 0 }, AT = { x: 0, y: 0, z: 0, h: 0 }, SP = { x: 0, y: 0, z: 0, h: 0, k: 0, slope: 0 };

export class Convoy {
  readonly list: SceneUnit[] = Array.from({ length: N }, (_, i) => ({ on: false, kind: 'run', body: true, show: -1, rest: false, suv: false, id: i, path: null, dir: 1, s: 0, d: 0, v: 0, file: 0, u: 0, leaving: false, flares: 0, hot: true, lit: 1, out: 0, med: false, ends: false, look: 0, side: 0, slip: false, big: false, near: 20, held: 0, yaw: 0, x: 0, y: 0, z: 0, h: 0, pitch: 0 }));
  /** the other carriageway (null: none here), and where you are along it */
  twin: Path | null = null; private own: Path | null = null; private sT = 0; private away = 0; private lost = 0;
  private to: -1 | 0 | 1 = 0; private toSlip = false; private edgeL = 0.35; private openT = 0; private sideT = 0; private spawnT = 0; private backT = 0; private nextPark = 0; private waitT = 0; private heat = 0; private net: Network | null = null; private edge = 0.35; private back = 8; private lookT = 0; private t = 0;
  private lx = 0; private lz = 0; private seen = false; private seq = 0;
  private walls: Traffic['walls'] = [];
  readonly aside: NonNullable<Traffic['aside']> = { path: null, s: 0, files: 2, k: 0 };

  /** everybody gone at once: a new run, or you have been moved somewhere else */
  clear() { for (const c of this.list) c.on = false; this.twin = this.own = null; this.spawnT = 1; this.backT = this.lookT = this.lost = 0; this.nextPark = this.waitT = 0; this.aside.path = null; this.aside.k = 0; this.seen = false; }
  /** somebody is still to be seen, or the oncoming traffic is still drawn aside */
  get any() { if (this.aside.path) return true; for (const c of this.list) if (c.on) return true; return false; }
  count(kind: SceneKind) { let n = 0; for (const c of this.list) if (c.on && c.kind === kind && !c.leaving) n++; return n; }

  private take(kind: SceneKind): SceneUnit | null {
    for (const c of this.list) if (!c.on) {
      c.on = true; c.kind = kind; c.body = true; c.show = -1; c.rest = false; c.leaving = false; c.flares = 0; c.hot = true; c.lit = 1; c.out = 0; c.med = c.ends = c.slip = c.big = false; c.side = 0; c.near = 20; c.held = c.yaw = 0; c.look = 0; c.path = null; c.v = 0; c.pitch = 0; c.id = this.seq++; c.suv = c.id % 3 === 1; return c;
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
    const dt = c.dt; if (dt <= 0) return; this.heat = heat; this.walls = c.traffic.walls; this.net = c.net ?? null; this.edge = c.edge ?? 0.4; this.edgeL = c.edgeL ?? this.edge; this.back = c.back ?? 9;
    if (this.seen && Math.abs(v.x - this.lx) + Math.abs(v.z - this.lz) > 60) this.clear();
    this.seen = true; this.lx = v.x; this.lz = v.z; this.t += dt;
    const city = !!c.streets, fwd = Math.cos(v.psi - v.path.heading(v.s)) > 0.5, road = !city && !!c.net && v.path.main && fwd;
    // which carriageway is across the median, and is it level with this one and close enough to see?
    if (road && v.path !== this.own) {
      for (const o of this.list) if (o.on && o.side) o.leaving = true;
      this.own = v.path; const t = this.find(c.net!, v.path);
      if (t !== this.twin) { for (const o of this.list) if (o.on && (o.kind === 'run' || o.kind === 'wait')) o.leaving = true; this.twin = t; if (t) this.sT = this.nearest(t, v.x, v.z); }
    }
    const T = this.twin; let level = false;
    if (T) { T.project(v.x, v.z, this.sT, PR); this.sT = PR.s; this.away = -PR.d + T.edgeL; level = road && PR.d < T.paveL && this.away < 62 && Math.abs(T.height(PR.s) - v.path.height(v.s)) < 6; }
    this.lost = level ? 0 : this.lost + dt; this.openT = road ? 0 : this.openT + dt; const early = heat > 0 && heat < 3;      // (Heat 1 and 2 drive beside your own road: they need no other carriageway)
    if (this.lost > 1.2 && early) for (const o of this.list) if (o.on && !o.side && (o.kind === 'run' || o.kind === 'wait')) o.leaving = true;
    const files = T && T.lanes >= 4 ? 2 : 1, want = (early ? this.openT < 1.2 : level || this.lost < 1.2) ? Math.min(CONVOY[heat], c.low ? LOW_MOST : 99, files * 5) : 0;
    this.trim('run', want); this.trim('back', road ? 99 : 0);
    // the one that waited joins the race at the next heat; another heat, or the run's end, and it lets go
    for (const o of this.list) if (o.on && o.kind === 'wait' && !o.leaving && heat !== 1) { if (heat && (level && o.path === T || (heat === 2 && o.side && o.path === v.path)) && this.count('run') < want) { o.kind = 'run'; o.hot = true; } else o.leaving = true; }
    this.waitT -= dt; if (road && this.waitT <= 0 && this.count('wait') < WAIT[heat]) this.ambush(level ? T : null, v);
    this.spawnT -= dt; this.backT -= dt;
    if (road && (level || early) && this.spawnT <= 0 && this.count('run') < want) { this.spawnT = 0.45; this.join(level ? T : null, files, v); }
    this.sideT -= dt; if (road && early && this.sideT <= 0) { this.sideT = 1; this.across(level ? T : null, v); }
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

  // you have crossed the road and one of the pair is far off now: it lets go, and another comes up on your nearer side
  private across(T: Path | null, v: PlayerView) {
    for (const c of this.list) if (c.on && !c.leaving && c.kind === 'run' && c.held > 5) {
      const lat = Math.abs(c.side ? c.d - v.d : this.away - 1); if (lat < 15 || !this.choose(T, v, FROM_BEHIND)) continue;
      if (this.to !== c.side && this.to !== 0 && Math.abs(this.off(this.own!, this.to, this.toSlip) - v.d) < lat * 0.55) { c.leaving = true; return; }
    }
  }

  // too many: the one furthest back lets go
  private trim(kind: SceneKind, want: number) {
    let n = this.count(kind);
    while (n > want) { let last: SceneUnit | null = null; for (const c of this.list) if (c.on && c.kind === kind && !c.leaving && (!last || c.u < last.u)) last = c; if (!last) return; last.leaving = true; n--; }
  }

  private join(T: Path | null, files: number, v: PlayerView) {
    if (this.heat < 3) return this.pair(T, v);
    let a = 0, b = 0; for (const c of this.list) if (c.on && c.kind === 'run' && !c.leaving) { if (c.file) b++; else a++; }
    const file = files > 1 && b < a ? 1 : 0;
    if (!T) return; const s = this.sT - FROM_BEHIND; if (s < 420 || s > T.end - 60) return;
    for (const c of this.list) if (c.on && c.path === T && (c.leaving || c.file === file) && Math.abs(c.s - s) < (c.leaving ? 90 : 16)) return;      // (one that is on its way out is not run into)
    const c = this.take('run'); if (!c) return;
    c.path = T; c.dir = -1; c.file = file; c.s = s; c.u = FROM_BEHIND; c.d = this.lane(c, T); c.v = Math.max(0, v.v + 30); this.place(c);
  }
  // Heat 2: one of the pair comes up from behind, off the road on the side where you will see it best; with no room back there
  // (or one that has just braked to a stop in the way) it is met rolling along ahead
  private pair(T: Path | null, v: PlayerView) { if (!this.enter(T, v, FROM_BEHIND) && !this.enter(T, v, WAIT_AHEAD)) this.spawnT = 0.5; }
  private enter(T: Path | null, v: PlayerView, u: number) {
    if (!this.choose(T, v, u)) return false; const own = this.to !== 0, p = own ? this.own! : T!, s = own ? v.s + u : this.sT - u;
    if (s < 30 || s > p.end - 60) return false;
    for (const c of this.list) if (c.on && c.path === p && c.side === this.to && ((c.leaving && c.u > u - 90) || Math.abs(c.s - s) < 16)) { if (u < 0 || Math.abs(c.s - s) < 90) return false; }
    const c = this.take('run'); if (!c) return true; this.set(c, p, s, u); c.v = Math.max(0, v.v + (u < 0 ? 30 : -24)); this.place(c); return true;
  }

  // Heat 1: dark beside the road ahead, pointing your way
  private ambush(T: Path | null, v: PlayerView) {
    if (!this.choose(T, v, WAIT_AHEAD)) { this.waitT = 0.5; return; } const own = this.to !== 0, p = own ? this.own! : T!, s = own ? v.s + WAIT_AHEAD : this.sT - WAIT_AHEAD;
    if (s < 420 || s > p.end - 60) return; const c = this.take('wait'); if (!c) return;
    this.set(c, p, s, WAIT_AHEAD); c.hot = false; c.lit = 0; this.place(c); this.waitT = WAIT_GAP_S;
  }
  private set(c: SceneUnit, p: Path, s: number, u: number) {
    c.path = p; c.side = this.to; c.med = c.side !== 0; c.dir = c.side ? 1 : -1; c.slip = c.side < 0 && this.toSlip; c.file = c.side > 0 ? 1 : 0; c.s = s; c.u = u; c.big = c.suv = true; c.d = c.side ? this.off(p, c.side, c.slip) : p.paveL + MID + 0.15; c.near = 20;
  }
  // where the ones of Heat 1 and 2 drive: the dirt right behind your own barrier, on the left or on the right, whichever is
  // nearer to you and goes on for longer; or the inner shoulder of the other carriageway. The second of a pair takes the
  // other side of you unless that is much further off
  private choose(T: Path | null, v: PlayerView, u: number) {
    const p = this.own; let best = 1e9; this.to = 0; this.toSlip = false; if (!p) return false;
    let l = false, r = false, t = false; for (const c of this.list) if (c.on && c.kind === 'run' && !c.leaving) { if (c.side < 0) l = true; else if (c.side > 0) r = true; else t = true; }
    for (let side: -1 | 1 = -1; ; side = 1) {
      const slip = side < 0 && this.room(p, v.s + u, side, true), m = this.free(p, v.s + u, side, slip);
      if (m >= (u < 0 ? 330 : 220)) { const c = Math.abs(this.off(p, side, slip) - v.d) * ((side < 0 ? l || t : r) ? AGAIN : 1) + Math.max(0, FREE_M - m) / 30; if (c < best) { best = c; this.to = side; this.toSlip = slip; } }
      if (side > 0) break;
    }
    if (T && T.edgeL - T.paveL >= OWN_LEFT) { const c = (this.away - (T.edgeL - T.paveL) + MID) * (l || t ? AGAIN : 1) + 3; if (c < best) { best = c; this.to = 0; this.toSlip = false; } }
    return best < 60;
  }
  private off(p: Path, side: number, slip: boolean) { return side > 0 ? p.paveR + DIRT_R : p.paveL - (slip ? DIRT_SLIP : DIRT); }
  // is there room there: your own barrier between you and it, level ground, no other road (one well overhead is no matter),
  // and on the right none of the tall block walls that would hide it (Roads.ts builds them by the same sum)
  private room(p: Path, s: number, side: -1 | 1, slip: boolean) {
    const net = this.net; if (!net || s < 30 || s > p.end - 30 || !net.hasWall(p, Math.round(s / STEP), side < 0 ? 'L' : 'R')) return false;
    if (side > 0) for (let k = 0; k < 2; k++) { p.at(k ? s : Math.floor(s / 160) * 160, 0, A2); if (fbm2(A2.x * 0.0021, A2.z * 0.0021, 2, 13) > 0.45 && net.ground(A2.x, A2.z) < 162) return false; }
    p.at(s, this.off(p, side, slip), A2); const g = net.ground(A2.x, A2.z); if (A2.y - g > 3 || g - A2.y > 3) return false;      // (beside a road the ground is graded to it, Terrain.ts: a bank up to 3 m over it starts further out)
    const w = (slip ? 1.65 : 1.1) + 0.95; HITS.length = 0; net.near(A2.x, A2.z, w + 0.5, HITS);
    for (const h of HITS) if (h.path !== p && h.d > h.path.paveL - w && h.d < h.path.paveR + w && h.path.height(clamp(h.s, 0, h.path.len)) < A2.y + 4) return false;
    return true;
  }
  private free(p: Path, s: number, side: -1 | 1, slip: boolean) { let m = 0; while (m < FREE_M && this.room(p, s + m, side, slip)) m += 12; return m; }
  // where one that races drives: its own lane; at Heat 1 and 2 beside your road
  private lane(c: SceneUnit, p: Path) { return c.side ? this.off(p, c.side, c.slip) : this.heat < 3 && p === this.twin ? p.paveL + MID + 0.15 : p.laneCenter(c.file); }

  private follow(v: PlayerView, heat: number, low: boolean) {
    const p = v.path; let l = 0, r = 0; for (const c of this.list) if (c.on && c.kind === 'back' && !c.leaving) { if (c.file) r++; else l++; }
    const s = v.s + FROM_BEHIND, left = p.edgeL - p.paveL > 2.1 && l < BACK[heat] - (low ? 1 : 0) && this.toWall(p, s) > 900;
    if ((!left && r >= BACK_LIGHTS[heat]) || s < 10) return;
    const file = left ? 0 : 1; for (const c of this.list) if (c.on && c.kind === 'back' && c.file === file && Math.abs(c.s - s) < 14) return;
    const c = this.take('back'); if (!c) return;
    c.path = p; c.dir = 1; c.file = file; c.body = left; c.s = s; c.d = left ? p.paveL + 1.02 : p.paveR - 1.05; c.v = v.v + 20; c.u = FROM_BEHIND; this.place(c);
  }

  // m from `s` to the cones of the next SWAT wall on this road, which shut its left shoulder
  private toWall(p: Path, s: number) { let m = 1e9; for (const w of this.walls) if (w.live && w.path === p && w.s + 40 > s) m = Math.min(m, w.s - 100 - s); return m; }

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
        else if (this.heat > 2 && Math.abs(t) < 0.6 && far > CLEAR_M + 25 && this.count('mouth') < most) for (let e = -1; e <= 1; e += 2) if (e > 0 || road.twoWay) this.mouth(g, road.id, q, starts, e, road.width);
      }
      if (!next) return; this.kerb(g, next, far); p = next; link = g.links[(-p.id - 1) >> 1]; far += p.len;
    }
  }
  // and on the kerb of your own street, on your right, between its palms and lamps; `to`: m to where this piece of it begins
  private kerb(g: StreetGraph, p: Path, to: number) {
    const link = g.links[(-p.id - 1) >> 1]; if (!link || link.departure) return;
    const back = p.id % 2 === 0, q = link.path();
    for (let k = 0, s = 26.5; s < q.len - 24; k += 1, s += 19) {
      const away = to + (back ? q.len - s : s); if ((k + link.id) % (this.heat < 3 ? 2 : 3) || away < CLEAR_M + 25 || away > 420) continue;
      let n = 0; for (const c of this.list) if (c.on && c.kind === 'mouth' && c.file >= 1e6 && (this.heat > 2 || c.u > 0)) n++; if (n >= Math.min(4, KERBS[this.heat])) return;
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
    const nose = this.heat < 3, d = side * (width + (nose ? NOSE_D : 0.42)), at = q.at(s, d, AT), x = at.x, z = at.z, y = at.y;
    for (const o of g.near(x, z)) if (o.id !== id && o.gap(x, z) < (nose ? 3.6 : 2.6)) return;
    if (g.onReturn(x, z, 2)) return;
    const c = this.take('mouth'); if (!c) return;
    c.file = key; c.x = x; c.z = z; c.y = y; c.h = q.heading(s) + (starts ? Math.PI : 0); c.u = 200; if (nose) { c.hot = false; c.lit = 0; c.big = c.suv = true; c.h -= NOSE; }
  }

  private place(c: SceneUnit) {
    const p = c.path!; p.at(c.s, c.d, AT); p.sample(c.s, SP); c.x = AT.x; c.y = AT.y; c.z = AT.z; c.h = AT.h + (c.dir < 0 ? Math.PI : 0); c.pitch = Math.atan(SP.slope) * c.dir;
    if (c.side) { c.y -= DOWN_M; c.yaw = c.slip ? clamp(c.v / 25, 0, 1) * (SLIP + 0.035 * Math.sin(this.t * 1.7 + c.id * 2)) : 0; c.h += c.side * c.yaw; }
  }
  // (two on the same side take turns: the one behind level with your view's edge, then the one in front)
  private alone(c: SceneUnit) { for (const o of this.list) if (o.on && o !== c && o.kind === 'run' && !o.leaving && o.side === c.side) return false; return true; }
  // its place in its file: a convoy's counted from the rear, those behind you from the front
  private rank(c: SceneUnit) { let k = 0; for (const o of this.list) if (o.on && o !== c && o.kind === c.kind && o.file === c.file && !o.leaving && (c.kind === 'back' ? o.u > c.u : o.u < c.u || (o.u === c.u && o.id < c.id))) k++; return k; }

  private move(v: PlayerView, dt: number) {
    const sn = Math.sin(v.psi), cs = Math.cos(v.psi), run = Math.max(0, v.v);
    for (const c of this.list) {
      if (!c.on) continue;
      const along = (c.x - v.x) * sn + (c.z - v.z) * cs, dist = Math.hypot(c.x - v.x, c.z - v.z);
      const star = c.kind === 'wait' || c.kind === 'mouth' || (this.heat < 3 && c.kind === 'run');
      // (as near ahead as the view still shows all of it, and from where it has to pull out to be there)
      if (star) { const lat = c.side && c.path === v.path ? c.d - v.d : (c.x - v.x) * -cs + (c.z - v.z) * sn, e = lat < 0 ? this.edgeL : this.edge, to = clamp((Math.abs(lat) + HALF_W + HALF_L * c.yaw) / e + HALF_L - this.back, 4, 75); c.near += clamp(to - c.near, -14 * dt, 14 * dt); }
      const near = c.near, go = !star ? 0 : (run * run) / (2 * LAUNCH) + near;
      if (!c.hot && along > 0 && along < Math.min(145, Math.max(NEAR_M, run * NEAR_S, go + 25))) c.hot = true;
      if (c.hot && c.lit < 1) c.lit = Math.min(1, c.lit + dt * 4);
      if (c.kind === 'run' || c.kind === 'back' || c.kind === 'wait') {
        const p = c.path!, ref = c.kind !== 'back' && p === this.twin ? this.sT : (c.kind === 'back' || c.side) && p === v.path ? v.s : NaN;
        c.u = ref === ref ? c.dir * (c.s - ref) : Math.sign(along || 1) * dist;
        // towards its place: quicker the further off it is, a few metres of drift about it, never a jump
        let to: number; if (c.kind !== 'back' && Math.abs(c.u - near) < 9) c.held += dt;
        if (c.leaving || ref !== ref) to = run < 20 && c.kind !== 'back' ? run + 24 : Math.max(0, run - 38);      // (you are nearly standing: it goes on ahead, but for one behind you on your own shoulder: that one stands till you are off)
        else if (c.kind === 'wait') {                                      // (it stands till you are nearly there, pulls out, runs level with you, then falls in behind you)
          if (c.hot && (c.out > 0 || c.u < go)) c.out += dt;
          const past = Math.max(c.held - HOLD_S, c.out - 25);
          to = c.out <= 0 ? 0 : past < 0 ? run + clamp((near - c.u) * 0.55, -20, 18) : Math.max(0, Math.min(run + clamp((WAIT_BEHIND - c.u) * 0.55, -34, 30), run + Math.sqrt(30 * Math.max(0, -26 - c.u))));
          if (past > WAIT_S || (c.u < 0 && !c.hot)) { c.leaving = true; this.waitT = WAIT_GAP_S; }
        } else if (c.kind === 'run') {
          const two = this.heat < 3, D = this.lane(c, p); let clear = true;
          if (Math.abs(D - c.d) > 0.05) for (const o of this.list) if (o.on && o !== c && o.kind === 'run' && o.path === p && Math.abs(o.s - c.s) < 8.5) clear = false;      // (it changes lanes only with nobody beside it)
          if (clear && !c.side) c.d += clamp(D - c.d, -2.6 * dt, 2.6 * dt);
          const S = SLOTS[c.file], at = (two ? near + PAIR_GAP * (this.rank(c) - (this.alone(c) || this.t % 16 < 9 ? 0 : 1)) : S[Math.min(S.length - 1, this.rank(c))] + clamp((this.away - 12) * 0.6, 0, 18)) + (two ? 0.8 : 3.2) * Math.sin(this.t * (0.31 + 0.04 * (c.id % 5)) + c.id * 2.4);
          to = Math.max(0, run + clamp((at - c.u) * 0.55, -34, two && c.u < 0 ? 72 : 40));
        } else {
          const S = BACK_AT[c.file], at = S[Math.min(S.length - 1, this.rank(c))] + 2 * Math.sin(this.t * 0.4 + c.id * 1.7);
          to = Math.max(0, Math.min(run + clamp((at - c.u) * 0.55, -34, 30), run + Math.sqrt(30 * Math.max(0, -34 - c.u))));
        }
        // (in the dirt it keeps along your barrier; where the dirt ends it stands on its brakes and is left behind)
        if (c.side && c.v > 1) {
          c.look -= dt;
          if (c.look <= 0 && !c.ends) { c.look = 0.08; for (let k = 0; k < 2 && !c.ends; k++) { if (!this.room(p, c.s + 10 + k * 5 + (c.v * c.v) / 100, c.side, c.slip)) c.ends = true; } if (c.ends && c.kind === 'wait') this.waitT = 2; }
        }
        if (c.side && (c.ends || c.leaving || p !== v.path || (c.kind === 'run' && this.heat > 2))) { to = 0; c.leaving = true; }
        const left = c.dir < 0 ? c.s : c.kind === 'back' && !c.file ? Math.min(p.end - c.s, this.toWall(p, c.s)) : p.end - c.s;                        // (its road runs out, or the SWAT wall stands on its shoulder: it brakes in good time)
        if (left < 30 + (c.v * c.v) / 26) { to = 0; c.leaving = true; }
        // (and never into the one in front of it, whatever either is doing)
        // (one behind you brakes as hard as it takes to stay there when a crash stops you dead, and as you roll back it rolls back too)
        let hard = c.kind !== 'back' ? (c.ends ? 55 : 26) : ref === ref && c.v > run ? Math.max(60, (c.v - run) ** 2 / (2 * Math.max(1, -29 - c.u))) : 60;
        if (c.kind === 'back' && ref === ref && c.u > -32 && v.v < 0) to = Math.max(-8, v.v);
        for (const o of this.list) if (o.on && o !== c && o.path === p && o.kind === c.kind && o.file === c.file) { const gap = c.dir * (o.s - c.s); if (gap > 0 && gap < 60) { const top = o.v + Math.sqrt(36 * Math.max(0, gap - 9)); if (c.v > top) hard = 90; if (to > top) to = top; } }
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
	if ( aUnit.y < 0.0 && aPart > 0.5 && aPart < 3.5 ) transformed *= vec3( 1.08, 1.8, 1.5 );      // (Heat 1 and 2: a bigger light bar)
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
