// Luna's rings (owner, 2026-12-23: "add multiple diamond and gold rings to Lunas fingers"), our own designs, as real metal and cut
// stones on a finger: each is a hoop turned round the finger's own outline, so it touches the skin all the way round and neither
// sinks in nor floats, with a wall you can see the thickness of, a setting (a collar and claws) and faceted stones (blocky/watch.ts
// cutStone). Which finger wears which is data (blocky/real-hands.ts); the driving arms and the figure on foot both build them here.
import * as THREE from 'three';
import type { MeshBuild, SheetPoint, V3 } from '../onfoot/blocky/geo';
import type { RingSpec } from '../onfoot/blocky/real-hands';
import { cutStone } from '../onfoot/blocky/watch';

export interface RingBed {
  /** the ring's middle on the bone's line, the way to the fingertip, out of the finger's back (metres or any unit) */
  o: V3; d: V3; n: V3;
  /** how far the skin is from that line, evenly round the finger from its back, toward d x n (the same unit) */
  round: ArrayLike<number>;
  /** a millimetre in that unit */
  mm: number;
}
export interface RingCut {
  /** places round the hoop, a stone's sides, claws and collars, and (the driving arm's material) each part's metal and glint in the vertices */
  round: number; sides: number; fine: boolean; metal: boolean;
  /** the metal's tone lifted (the arms' cloth takes half the sky's reflection) */
  lift: number;
}
export const RING_DRIVE: RingCut = { round: 28, sides: 8, fine: true, metal: true, lift: 1.5 };
export const RING_NEAR: RingCut = { round: 18, sides: 6, fine: true, metal: false, lift: 1 };
export const RING_ROOM: RingCut = { round: 10, sides: 4, fine: false, metal: false, lift: 1 };

/** adds the ring to M on `bone`; its vertices are the ones from M.verts before the call to M.verts after it */
export function ring(M: MeshBuild, bone: number, spec: RingSpec, bed: RingBed, cut: RingCut, seed = 0) {
  const { mm } = bed, side: V3 = [bed.d[1] * bed.n[2] - bed.d[2] * bed.n[1], bed.d[2] * bed.n[0] - bed.d[0] * bed.n[2], bed.d[0] * bed.n[1] - bed.d[1] * bed.n[0]], N = bed.round.length, W = (spec.wide / 2) * mm, T = spec.thick * mm;
  // the hoop is stiffer than skin: the finger's outline, evened out
  const soft = Array.from({ length: N }, (_, i) => { let s = 0, t = 0; for (let k = -4; k <= 4; k++) { const w = 5 - Math.abs(k); s += w * bed.round[(i + k + N) % N]; t += w; } return Math.max(s / t, bed.round[i] - 0.12 * mm); });
  const rad = (q: number) => { const u = (((q / (Math.PI * 2)) % 1) + 1) % 1 * N, i = Math.floor(u) % N, f = u - Math.floor(u); return soft[i] * (1 - f) + soft[(i + 1) % N] * f; };
  /** q round the finger from its back, a along it, h off the skin */
  const at = (q: number, a: number, h: number): V3 => { const r = rad(q) + h, c = Math.cos(q) * r, s = Math.sin(q) * r; return [0, 1, 2].map((k) => bed.o[k] + bed.d[k] * a + bed.n[k] * c + side[k] * s) as V3; };
  const out = (q: number): V3 => [0, 1, 2].map((k) => bed.n[k] * Math.cos(q) + side[k] * Math.sin(q)) as V3, round = (q: number): V3 => [0, 1, 2].map((k) => side[k] * Math.cos(q) - bed.n[k] * Math.sin(q)) as V3;
  const gold = new THREE.Color(spec.metal).multiplyScalar(cut.lift), gleam = cut.metal ? 0.92 : 0, tone = (f: number) => gold.clone().multiplyScalar(f), n = cut.round;
  const hoop = (rows: [number, number, number, number][], swirl?: (q: number) => [number, number]) => {
    const P = rows.map(([a, h, f, r]) => Array.from({ length: n + 1 }, (_, i): SheetPoint => { const q = ((i % n) / n) * Math.PI * 2, s = swirl ? swirl(q) : [0, 0]; return { p: at(q, a * W + s[0], h * T + s[1]), c: tone(f), rough: r, m: gleam }; }));
    // (the way out, whichever hand and frame it is)
    const mid = Math.floor(P.length / 2) - 1, a = P[mid][0].p, b = P[mid + 1][0].p, c = P[mid][1].p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], o = bed.n;
    M.sheet(bone, P, { flip: w[0] * o[0] + w[1] * o[1] + w[2] * o[2] < 0 });
  };
  // (from the skin up one side, over and down the other: a little deeper in tone where it meets the skin, so the wall reads)
  const domed: [number, number, number, number][] = [[-1, -0.35, 0.4, 0.3], [-1, 0.45, 0.75, 0.2], [-0.8, 0.82, 1.1, 0.16], [-0.3, 1, 0.95, 0.14], [0.3, 1, 0.95, 0.14], [0.8, 0.82, 1.1, 0.16], [1, 0.45, 0.75, 0.2], [1, -0.35, 0.4, 0.3]];
  const slim = cut.fine ? domed : [domed[0], domed[2], domed[5], domed[7]];
  const stone = (q: number, a: number, h: number, r: number, s: number, tiers: 1 | 2 = 1) => cutStone(M, bone, at(q, a, h), out(q), round(q), r, cut.sides, seed * 11 + s, cut.metal, cut.fine ? tiers : 1);
  /** what holds a stone up: a collar open like a cup under it, and claws over its edge */
  const setting = (q: number, a: number, h0: number, h1: number, r: number, claws: number) => {
    const o = out(q), x = round(q), y = bed.d, p = (e: number, k: number, h: number): V3 => { const b = at(q, a, h), c = Math.cos(e) * k * r, s = Math.sin(e) * k * r; return [0, 1, 2].map((i) => b[i] + x[i] * c + y[i] * s) as V3; }, m = cut.fine ? 12 : 6, core = at(q, a, h0);
    for (let i = 0; i < m; i++) { const e = (i / m) * Math.PI * 2, f = ((i + 1) / m) * Math.PI * 2; M.facet(bone, [p(e, 0.5, h0), p(f, 0.5, h0), p(f, 1.02, h1), p(e, 1.02, h1)], core, tone(i % 2 ? 0.5 : 0.8), 0.2, gleam); M.facet(bone, [p(e, 1.02, h1), p(f, 1.02, h1), p(f, 0.9, h1 + 0.1 * r), p(e, 0.9, h1 + 0.1 * r)], at(q, a, h0 - r), tone(1.15), 0.14, gleam); }
    if (cut.fine) for (let i = 0; i < claws; i++) {
      const e = ((i + 0.5) / claws) * Math.PI * 2, w = 0.17, b = [p(e - w, 0.98, h1 - 0.25 * r), p(e + w, 0.98, h1 - 0.25 * r), p(e + w, 1.14, h1 - 0.2 * r), p(e - w, 1.14, h1 - 0.2 * r)], t = [p(e - w * 0.8, 0.8, h1 + 0.36 * r), p(e + w * 0.8, 0.8, h1 + 0.36 * r), p(e + w * 0.8, 1.02, h1 + 0.4 * r), p(e - w * 0.8, 1.02, h1 + 0.4 * r)], c = [0, 1, 2].map((k) => (b[0][k] + b[2][k] + t[0][k] + t[2][k]) / 4 - o[k] * 0) as V3;
      for (let k = 0; k < 4; k++) M.facet(bone, [b[k], b[(k + 1) % 4], t[(k + 1) % 4], t[k]], c, tone([0.6, 0.8, 1.2, 0.8][k]), 0.15, gleam); M.facet(bone, t, c, tone(1.3), 0.12, gleam);
    }
  };
  const R = (spec.stone ?? 1) * mm;
  switch (spec.kind) {
    case 'band': hoop(slim); break;
    case 'knife': hoop([[-1, -0.35, 0.4, 0.3], [-1, 0.25, 0.7, 0.2], [-0.12, 1.05, 1.15, 0.14], [0.12, 1.05, 0.8, 0.14], [1, 0.25, 0.55, 0.2], [1, -0.35, 0.4, 0.3]]); break;
    case 'twist': {
      // two strands laid round each other
      const turns = 5, k = 6, tube = W * 0.52;
      for (const s of cut.fine ? [0, Math.PI] : [0]) hoop(Array.from({ length: k + 1 }, (_, i): [number, number, number, number] => { const e = (i / k) * Math.PI * 2 + Math.PI; return [Math.sin(e) * 0.55, 0.42 + Math.cos(e) * tube / T * 1.05, 0.75 + 0.35 * Math.cos(e), 0.16]; }), (q) => [Math.sin(q * turns + s) * W * 0.42, Math.cos(q * turns + s) * T * 0.2]);
      break;
    }
    case 'solitaire': hoop(slim); setting(0, 0, T * 0.7, T * 0.8 + R * 0.75, R * 0.98, 6); stone(0, 0, T * 0.8 + R * 0.75, R, 1, 2); break;
    case 'halo': {
      hoop(slim); const h = T * 0.8 + R * 0.45, m = cut.fine ? 12 : 6, r2 = R * 0.3; setting(0, 0, T * 0.6, h, R * 1.5, 0); setting(0, 0, h - R * 0.1, h + R * 0.28, R * 0.92, 4); stone(0, 0, h + R * 0.28, R * 0.94, 2, 2);
      const x = round(0), b = at(0, 0, h + R * 0.06); for (let i = 0; i < m; i++) { const e = ((i + 0.5) / m) * Math.PI * 2, c = [0, 1, 2].map((k) => b[k] + (x[k] * Math.cos(e) + bed.d[k] * Math.sin(e)) * R * 1.26) as V3; cutStone(M, bone, c, bed.n, x, r2, cut.fine ? 6 : 4, seed * 11 + 20 + i, cut.metal); }
      break;
    }
    case 'eternity': {
      hoop([[-1, -0.35, 0.4, 0.3], [-1, 0.72, 0.95, 0.18], [-0.78, 0.8, 1.15, 0.14], [-0.7, 0.55, 0.45, 0.25], [0.7, 0.55, 0.45, 0.25], [0.78, 0.8, 1.15, 0.14], [1, 0.72, 0.95, 0.18], [1, -0.35, 0.4, 0.3]]);
      const step = (R * 2.06) / (rad(0) + T), half = Math.floor(1.95 / step); for (let i = -half; i <= half; i++) stone(i * step, 0, T * 0.6, R, 40 + i);
      break;
    }
    case 'spaced': {
      // stones set apart along a slim band, each in its own cup
      hoop(slim); const step = (R * 3.1) / (rad(0) + T); for (let i = -2; i <= 2; i++) { setting(i * step, 0, T * 0.4, T * 0.85 + R * 0.2, R * 1.02, 0); stone(i * step, 0, T * 0.85 + R * 0.2, R, 60 + i); }
      break;
    }
    case 'trio': {
      hoop(slim); const r1 = R * 0.72, g = (R + r1) * 1.04 / (rad(0) + T); setting(0, 0, T * 0.6, T * 0.8 + R * 0.5, R * 0.98, 4); stone(0, 0, T * 0.8 + R * 0.5, R, 3, 2);
      for (const s of [-1, 1]) { setting(s * g, 0, T * 0.6, T * 0.75 + r1 * 0.45, r1 * 0.98, 4); stone(s * g, 0, T * 0.75 + r1 * 0.45, r1, 5 + s, 1); }
      break;
    }
  }
}
