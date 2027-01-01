// Unstoppable Heat's parked police (owner, 2026-12-31: "make they're be more swat cars stationary and police cars in the freeway. The
// whole point is to make it difficult to Maneuver"): rows of patrol cars, SUVs and armoured SWAT trucks standing turned across some of the
// lanes, one row after the other, closer together the longer it lasts. A row closes the lane you are in or make for, so you have to move;
// two lanes or more are always open, one of them within reach from the last row's, and that one is kept clear of traffic.
// A row takes its place out of sight. The traffic leaves its lanes and the police behind you go round it (Traffic.blocks); running into one
// is a crash like any other. Deterministic from its own seed; nothing allocated while driving but the units themselves.

import type { Path } from '../world/Path';
import type { PlayerView, Traffic, TrafficCar, UnitKind } from '../traffic/Traffic';
import type { Pickups } from '../pickups';
import { clamp, lerp, rng } from '../util';
import { crowd, onItem } from './ahead';
import type { Wall } from './Wall';
import { CHASE } from './table';

const P = CHASE.six.park, H = CHASE.six.charge;
/** `mask`: the lanes it closes; `open`: the one kept clear; `left`/`right`: the shoulders the police behind you may not use */
export interface ParkedRow { live: boolean; path: Path | null; s: number; mask: number; open: number; left: boolean; right: boolean; passed: boolean; lanes: number; units: TrafficCar[]; charge: boolean; swung: boolean }

export class Parked {
  readonly rows: ParkedRow[] = Array.from({ length: 5 }, () => ({ live: false, path: null, s: 0, mask: 0, open: 0, left: true, right: true, passed: false, lanes: 0, units: [], charge: false, swung: false }));
  count = 0;                               // rows this run
  log: { path: string; s: number; mask: number; lanes: number; open: number; gap: number; charge: boolean }[] = [];
  private last = 0; private lane = 0; private on: Path | null = null;      // where the last one stands, and the lane it left open
  private r = rng(1);

  reset(seed: number) { this.will = false; this.r = rng(seed); this.count = 0; this.log = []; this.on = null; for (const k of this.rows) { k.live = false; k.units.length = 0; } }
  /** the next one you come to, or null */
  next(v: PlayerView) { let b: ParkedRow | null = null; for (const k of this.rows) if (k.live && !k.passed && k.path === v.path && (!b || k.s < b.s)) b = k; return b; }
  /** the lanes closed where you will be between `a` and `b` s from now (the nitro asks) */
  closed(v: PlayerView, a: number, b: number) { let m = 0; const sp = Math.max(20, v.v); for (const k of this.rows) if (k.live && k.path === v.path && k.s > v.s + a * sp && k.s < v.s + b * sp) m |= k.mask; return m; }
  /** none stands within `m` of `s` (the SWAT wall asks) */
  free(p: Path, s: number, m: number) { for (const k of this.rows) if (k.live && k.path === p && Math.abs(k.s - s) < m) return false; return true; }

  /** one step; `t`: s of the heat so far; `on`: new ones may be put down here; `walls`: the SWAT walls on the road */
  tick(dt: number, t: number, v: PlayerView, T: Traffic, roads: Pickups, on: boolean, walls: readonly Wall[]) {
    const p = v.path; T.blocks = this.rows;
    for (const k of this.rows) {
      if (!k.live) continue;
      if (k.charge) this.charge(k, v, dt, walls);
      const u = k.units[0], away = k.path === p ? v.s - k.s : Math.hypot(u.x - v.x, u.z - v.z) - P.gone;
      if (k.path === p && away > 0) k.passed = true;
      if (away > P.gone) this.drop(k);
    }
    const n = this.next(v), sp = Math.max(60, v.v);
    if (n) { T.keep.path = p; T.keep.lane = n.open; T.keep.a = v.s + 6; T.keep.b = n.s + 40; } else if (T.keep.path === p) T.keep.path = null;
    if (!on || !p.main || p.lanes < 4) return;
    if (p !== this.on) { this.on = p; this.last = 0; this.lane = p.laneOf(v.d); }
    const k = this.rows.find((q) => !q.live); if (!k) return;
    const every = lerp(P.every[0], P.every[1], clamp(t / P.ramp, 0, 1)) * sp;
    // (one that comes at you is put down as much further on as it drives before you meet, and never further off than the others: the traffic
    // keeps no car much further out)
    const on6 = this.will ? P.ahead * H.v / (sp + H.v) : 0, far = P.ahead - on6, s = Math.max(v.s + far, this.last + every);
    if (s > v.s + far + 60 || s > p.end - P.end) return;
    for (const w of walls) if (w.live && w.path === p && s > w.s - P.wall && s < w.s + P.wall) { this.last = Math.max(this.last, w.s + P.wall - every); return; }
    if (roads.byJunction(p, s) || !this.put(k, p, s, T, roads, clamp(t / P.ramp, 0, 1), sp, on6)) this.last = Math.max(this.last, s - every + 40);
    this.will = t > H.after && this.r() < H.share;
  }

  // one that comes at you: it drives (Traffic.wrongWay), and stands on its brakes as you get there
  private charge(k: ParkedRow, v: PlayerView, dt: number, walls: readonly Wall[]) {
    const p = k.path!; let s = 1e9, halt = k.passed;
    // (it stops short of the row or the SWAT wall before it: you were held up, and it would drive into them)
    for (const q of this.rows) if (q !== k && q.live && q.path === p && q.s < k.s && k.s - q.s < H.short) halt = true;
    for (const w of walls) if (w.live && w.path === p && w.s < k.s && k.s - w.s < H.short * 1.5) halt = true;
    const you = p.laneOf(v.d), near = k.s - v.s < H.turn * (v.v + this.closing(k));
    if (near && !k.swung && !k.passed) {
      k.swung = true;
      if (you !== k.open && !(k.mask & (1 << you))) for (const u of k.units) if (u.roll && Math.abs(u.lane - you) === 1) { k.mask = (k.mask & ~(1 << u.lane)) | (1 << you); u.lane = you; u.order!.d = p.laneCenter(you); break; }
    }
    for (const u of k.units) {
      const go = u.order!.d - u.d; u.d += clamp(go, -H.lat * dt, H.lat * dt);
      const m = u.s - v.s; if (u.roll && (halt || m < H.stop * (v.v + u.roll))) u.roll = Math.max(0, u.roll - H.g * dt);
      const a = p.at(u.s, u.d, this.at); u.x = a.x; u.y = a.y; u.z = a.z; u.h = a.h + Math.PI - (u.roll ? clamp(go, -1, 1) * Math.min(0.3, H.lat / Math.max(8, u.roll)) : 0); if (u.s < s) s = u.s;
    }
    k.s = s;
  }
  private will = false;                    // the next one comes at you
  private at = { x: 0, y: 0, z: 0, h: 0 };
  /** m/s the next row comes at you */
  closing(k: ParkedRow) { return k.charge ? k.units[0]?.roll ?? 0 : 0; }

  /** a row at `s`; false where the road is taken */
  put(k: ParkedRow, p: Path, s: number, T: Traffic, roads: Pickups, hard: number, sp: number, on6 = 0) {
    const n = p.lanes, was = clamp(this.lane, 0, n - 1), shut = clamp(n - 2 - (this.r() < P.wide * (1 - hard) ? 1 : 0), 1, n - 2);
    // the lane left open: another than the last row's, at most two over, where the least traffic will be
    let open = -1, best = 1e9;
    for (let i = 0; i < n; i++) { const far = Math.abs(i - was); if (!far || far > 2) continue; const c = crowd(T, p, i, s, 6, 40) + this.r() * 1.5; if (c < best) { best = c; open = i; } }
    // it closes the last one's open lane first, then its neighbours
    let m = 0, left = shut; for (let d = 0; d < n && left > 0; d++) for (const i of d ? [was - d, was + d] : [was]) if (i >= 0 && i < n && i !== open && left > 0 && !(m & (1 << i))) { m |= 1 << i; left--; }
    if (onItem(roads.list, p, s, m, 30)) return false;
    const from = s + on6, charge = on6 > 0 && from < p.end - P.end / 2;
    k.units.length = 0; const swat = !charge && this.r() < P.swat, first = this.r() < 0.5 ? 1 : -1; let j = 0;
    for (let i = 0; i < n; i++) if (m & (1 << i)) {
      const kind: UnitKind = swat && !j ? 'truck' : this.r() < 0.5 ? 'suv' : 'patrol', c = T.addKind(kind, p, (charge ? from : s) + (j % 2) * P.step, i, 0);
      if (!c) { for (const u of k.units) u.v = -1; k.units.length = 0; return false; }
      // turned across its lane, one the one way and the next the other
      const yaw = (kind === 'truck' ? P.turn * 0.6 : P.turn) * (j % 2 ? -first : first);
      c.parked = true; c.order = { v: 0, d: c.d, lat: 0 }; if (charge) { c.roll = H.v; c.h += Math.PI; } else c.h += yaw; k.units.push(c); j++;
    }
    k.charge = charge; k.swung = false; k.live = true; k.path = p; k.s = charge ? from : s; k.mask = m; k.open = open; k.passed = false; k.lanes = n; this.count++;
    this.log.push({ path: p.label, s, mask: m, lanes: n, open, gap: this.last ? (s - this.last) / sp : 0, charge }); if (this.log.length > 80) this.log.shift();
    this.last = s; this.lane = open; return true;
  }
  private drop(k: ParkedRow) { for (const u of k.units) u.v = -1; k.units.length = 0; k.live = false; }
}
