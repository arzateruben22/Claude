// Chad's diamond watch (owner, 2026-12-21: "Also make Chad have a diamond watch"): a chunky dress watch of our own design (no
// maker's bezel, bracelet, crown or name): a round white-metal case, a bezel set with a ring of cut stones, a pale icy dial
// with two dark hands, and a bracelet of plain polished bars, the ones nearest the case set with stones too. The same watch
// on the figure's wrist (figure.ts) and on the driving arm (arms.ts), where it is seen all the time and carries more cuts.
//
// The stones are real facets, each flat and in its own tone: a cut stone reads as a stone because the facets beside each
// other are very bright and quite dark, in any light and in the Low look's flat colours, and as the wrist turns each takes
// the lamps and the sun in its own moment (a low roughness, a normal of its own). Some tones are brighter than white
// (vertex colours aren't clamped), so they stay sparks in a dim bar. No texture, no draw call.
import * as THREE from 'three';
import type { MeshBuild, SheetPoint, V3 } from './geo';

/** where the watch sits: the wrist's middle under the dial, the way along the arm to the hand, out of the wrist's back (the
 *  dial's way), and toward the thumb (a x n) */
export interface Wrist { o: V3; a: V3; n: V3; t: V3 }
export interface WatchSize {
  /** the wrist's half-sizes toward the dial and toward the thumb (what the bracelet closes round) */
  hn: number; ht: number;
  /** the case's radius, the bracelet's width along the arm, how thick its bars are */
  r: number; band: number; thick: number;
}
/** how finely it is cut */
export interface WatchCut {
  /** the case's sides; the stones on the bezel and their facets round */
  round: number; stones: number; cut: number;
  /** the bracelet's bars, how many of them either side of the case are paved with stones, and the paving (along the band,
   *  across it) */
  bars: number; set: number; pave: [number, number];
  /** the hour marks on the dial */
  marks: number;
  /** the driving arm's material reads how metal each part is (and each facet's own phase, for its glint); the figure's doesn't */
  metal: boolean;
  /** (owner, 2026-12-28, "made finer") cut as a real dress watch is: small stones in a polished channel, three-part links, a turned dial */
  fine?: boolean;
}
/** the figure at its near level, the figure across a room, the driving arm */
export const NEAR: WatchCut = { round: 20, stones: 16, cut: 6, bars: 16, set: 5, pave: [2, 3], marks: 4, metal: false };
export const ROOM: WatchCut = { round: 8, stones: 10, cut: 4, bars: 0, set: 3, pave: [1, 2], marks: 0, metal: false };
export const DRIVE: WatchCut = { round: 28, stones: 20, cut: 8, bars: 20, set: 6, pave: [2, 4], marks: 12, metal: true };
/** the driving arm beside a hand out of the owner's picture (picture-arms.ts): cut finer */
export const DRIVE_FINE: WatchCut = { ...DRIVE, fine: true };

const TAU2 = Math.PI * 2;
const rgb = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
/** a stone's facets in turn: bright and dark side by side, all of them cool but for one warm flash */
const FIRE = [rgb(2.6, 2.75, 3), rgb(0.5, 0.62, 0.85), rgb(1.7, 1.85, 2.1), rgb(0.16, 0.22, 0.36), rgb(2.2, 2.3, 2.5), rgb(0.85, 1, 1.3), rgb(1.5, 1.32, 1.02), rgb(0.26, 0.34, 0.52)];
const TABLE = [rgb(1.5, 1.62, 1.85), rgb(2.4, 2.5, 2.7), rgb(0.95, 1.08, 1.32)];

/**
 * a round cut stone on a surface: its middle, the surface's way out and one way along it, its radius; `s` picks its turn and
 * its facets' tones, `metal` is the driving arm's (watch cut), `tiers` 2 a second row of facets up to a smaller table
 */
export function cutStone(M: MeshBuild, bone: number, c: V3, up: V3, along: V3, r: number, sides: number, s: number, metal = false, tiers: 1 | 2 = 1, glow = 1) {
  const side: V3 = [up[1] * along[2] - up[2] * along[1], up[2] * along[0] - up[0] * along[2], up[0] * along[1] - up[1] * along[0]], k0 = (metal ? 1.5 : 1) * glow;
  const ring = (k: number, h: number, turn: number) => Array.from({ length: sides }, (_, i) => { const q = ((i + turn) / sides) * Math.PI * 2, x = Math.cos(q) * k * r, y = Math.sin(q) * k * r; return c.map((v, j) => v + along[j] * x + side[j] * y + up[j] * h * r) as V3; });
  const deep = c.map((v, j) => v - up[j] * r * 3) as V3, fire = (i: number) => FIRE[i % FIRE.length].clone().multiplyScalar(k0);
  // (each facet's phase: arms.ts reads it for the glint that runs over the stones as the wheel turns)
  const phase = (i: number) => (metal ? 2 + (((s * 7 + i) * 0.61803) % 1) * 0.98 : 0);
  const rows = tiers === 2 ? [ring(1, 0, s * 0.37), ring(0.8, 0.36, s * 0.37 + 0.5), ring(0.5, 0.58, s * 0.37)] : [ring(1, 0, s * 0.37), ring(0.56, 0.55, s * 0.37)];
  if (tiers === 1) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; M.facet(bone, [rows[0][i], rows[0][j], rows[1][j], rows[1][i]], deep, fire(i * 3 + s * 5), 0.09, phase(i)); }
  else for (let t = 0; t < 2; t++) for (let i = 0; i < sides; i++) {
    // (two rows of triangles, each half a facet round from the last: a brilliant's kites)
    const a = rows[t], b = rows[t + 1], j = (i + 1) % sides, o = t === 0 ? 0 : 1, m = (i + o) % sides, n = (j + o) % sides;
    M.facet(bone, t === 0 ? [a[i], a[j], b[i]] : [a[i], a[j], b[n]], deep, fire(i * 3 + s * 5 + t * 2), 0.08, phase(i + t * 16));
    M.facet(bone, t === 0 ? [a[j], b[j], b[i]] : [a[i], b[n], b[m]], deep, fire(i * 5 + s * 3 + 1 + t * 3), 0.08, phase(i + t * 16 + 8));
  }
  M.facet(bone, rows[rows.length - 1], deep, TABLE[s % TABLE.length].clone().multiplyScalar(k0), 0.06, phase(sides));
}

export function diamondWatch(M: MeshBuild, bone: number, w: Wrist, z: WatchSize, cut: WatchCut, band: number, face: number) {
  const at = (a: number, t: number, n: number): V3 => [0, 1, 2].map((k) => w.o[k] + w.a[k] * a + w.t[k] * t + w.n[k] * n) as V3;
  // (the sleeves' material takes half the sky's reflection, for cloth: the polished parts and the stones make it up)
  const gleam = cut.metal ? 0.92 : 0, lift = cut.metal ? 1.7 : 1, steel = new THREE.Color(band).multiplyScalar(lift), dark = steel.clone().multiplyScalar(0.12), ink = rgb(0.012, 0.018, 0.04);
  let seed = 0;
  const fire = (i: number) => FIRE[i % FIRE.length].clone().multiplyScalar(cut.metal ? 1.5 : 1);
  /** a cut stone on a surface: its middle, the surface's way out and one way along it, its radius */
  const stone = (c: V3, up: V3, along: V3, r: number, sides: number) => cutStone(M, bone, c, up, along, r, sides, seed++, cut.metal);

  /** paving: a bar's top (its four corners in turn, the first side along the band) covered edge to edge with four-sided stones */
  const pave = (q: V3[], up: V3, [nu, nv]: [number, number]) => {
    const on = (u: number, v: number): V3 => [0, 1, 2].map((k) => (q[0][k] * (1 - u) + q[1][k] * u) * (1 - v) + (q[3][k] * (1 - u) + q[2][k] * u) * v) as V3;
    const len = (p: V3, r: V3) => Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]), h = 0.42 * Math.min(len(q[0], q[1]) / nu, len(q[0], q[3]) / nv);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const s = seed++, c = [on(i / nu, j / nv), on((i + 1) / nu, j / nv), on((i + 1) / nu, (j + 1) / nv), on(i / nu, (j + 1) / nv)], m = on((i + 0.5) / nu, (j + 0.5) / nv), peak = m.map((v, k) => v + up[k] * h) as V3, deep = m.map((v, k) => v - up[k] * h * 4) as V3;
      for (let k = 0; k < 4; k++) M.facet(bone, [c[k], c[(k + 1) % 4], peak], deep, fire(k * 3 + s * 5), 0.08, cut.metal ? 2 + (((s * 7 + k) * 0.61803) % 1) * 0.98 : 0);
    }
  };

  // ---- the bracelet: polished bars round the wrist (a rounded box), a dark link showing between them
  const gap = z.thick * 0.35, HT = z.ht + gap, HN = z.hn + gap, rc = Math.min(HT, HN) * 0.42, flatT = HT - rc, flatN = HN - rc, arc = (Math.PI / 2) * rc, half = 2 * flatT + 2 * flatN + 2 * arc;
  /** the loop's place `s` along it from under the dial toward the thumb: t, n, and the way out there */
  const loop = (s: number): [number, number, number, number] => {
    const S = ((s % (2 * half)) + 2 * half) % (2 * half), m = S > half, q = m ? 2 * half - S : S;
    const legs = [flatT, arc, 2 * flatN, arc, flatT]; let k = 0, d = q; while (k < 4 && d > legs[k]) d -= legs[k++];
    const c = k === 1 || k === 3 ? d / rc : 0;
    const p: [number, number, number, number] = k === 0 ? [d, HN, 0, 1] : k === 1 ? [flatT + rc * Math.sin(c), flatN + rc * Math.cos(c), Math.sin(c), Math.cos(c)] : k === 2 ? [HT, flatN - d, 1, 0] : k === 3 ? [flatT + rc * Math.cos(c), -flatN - rc * Math.sin(c), Math.cos(c), -Math.sin(c)] : [flatT - d, -HN, 0, -1];
    return m ? [-p[0], p[1], -p[2], p[3]] : p;
  };
  const on = (s: number, a: number, h: number): V3 => { const [t, n, ut, un] = loop(s); return at(a, t + ut * h, n + un * h); };
  const hb = z.band / 2, core = at(0, 0, 0), s0 = z.r * 0.8, span = 2 * half - 2 * s0;
  const out = (q: number): V3 => { const [, , ut, un] = loop(q); return [0, 1, 2].map((k) => w.t[k] * ut + w.n[k] * un) as V3; };
  if (cut.fine) { fineWatch(); return; }
  if (cut.bars > 0) {
    const pitch = span / cut.bars, slit = pitch * 0.12, brow = z.thick * 0.62, edge = hb * 0.68;
    for (let i = 0; i < cut.bars; i++) {
      const a0 = s0 + i * pitch + slit / 2, a1 = s0 + (i + 1) * pitch - slit / 2, lit = Math.min(i, cut.bars - 1 - i) < cut.set;
      const strip = (x0: number, h0: number, x1: number, h1: number, c: number, r: number) => M.facet(bone, [on(a0, x0, h0), on(a1, x0, h0), on(a1, x1, h1), on(a0, x1, h1)], core, steel.clone().multiplyScalar(c), r, gleam);
      // (a bar: its two sides, then its top: paved, or a flat between two bevels, one bright and one deep, as polished metal
      // takes the light above it and the dark below; every other bar a shade deeper)
      const deep = i % 2 ? 0.78 : 1, h = lit ? z.thick * 0.8 : brow;
      strip(-hb, 0, -hb, h, 0.42, 0.22); strip(hb, h, hb, 0, 0.6, 0.22);
      if (lit) pave([on(a0, -hb, h), on(a1, -hb, h), on(a1, hb, h), on(a0, hb, h)], out((a0 + a1) / 2), cut.pave);
      else { strip(-hb, brow, -edge, z.thick, 1.35 * deep, 0.16); strip(-edge, z.thick, edge, z.thick, 0.82 * deep, 0.2); strip(edge, z.thick, hb, brow, 0.4 * deep, 0.16); }
      for (const [p, q] of [[a0, 1], [a1, -1]]) M.facet(bone, [on(p, -hb, 0), on(p, hb, 0), on(p, hb, h), on(p, -hb, h)], on(p + q * pitch, 0, z.thick / 2), dark, 0.4, gleam);
      M.facet(bone, [on(a1, -hb * 0.94, z.thick * 0.3), on(a1 + slit, -hb * 0.94, z.thick * 0.3), on(a1 + slit, hb * 0.94, z.thick * 0.3), on(a1, hb * 0.94, z.thick * 0.3)], core, dark, 0.5, gleam);
    }
  } else {
    // (across a room: one band, eight-sided, paved on the sides either way from the case)
    const S = [flatT, flatT + arc, flatT + arc + 2 * flatN, half - flatT, half + flatT, half + flatT + arc, half + flatT + arc + 2 * flatN, 2 * half - flatT];
    S.forEach((a0, i) => { const a1 = i < 7 ? S[i + 1] : 2 * half + S[0]; M.facet(bone, [on(a0, -hb, z.thick), on(a1, -hb, z.thick), on(a1, hb, z.thick), on(a0, hb, z.thick)], core, steel.clone().multiplyScalar(i % 2 ? 0.7 : 1), 0.2, gleam); });
    const l = (flatT + arc + 2 * flatN - s0) / cut.set;
    for (const sg of [1, -1]) for (let k = 0; k < cut.set; k++) { const a0 = sg * (s0 + k * l), a1 = sg * (s0 + (k + 0.94) * l), h = z.thick * 1.05; pave([on(a0, -hb, h), on(a1, -hb, h), on(a1, hb, h), on(a0, hb, h)], out((a0 + a1) / 2), cut.pave); }
  }

  // ---- the case: turned round the dial's axis (radius, height over the wrist), a crisp edge at every step
  const R = z.r, h0 = HN + z.thick * 0.2, H = z.thick * 1.1 + R * 0.24, lathe: [number, number, THREE.Color, number][] = cut.metal || cut.round > 8
    ? [[0.9, 0, dark, 0.4], [1, 0.3, steel, 0.18], [1, 0.8, steel, 0.18], [0.96, 0.96, steel, 0.14], [0.93, 0.9, dark, 0.3], [0.7, 0.98, dark, 0.3], [0.68, 1.06, steel, 0.14], [0.65, 1.02, steel, 0.14], [0.64, 0.84, dark, 0.3]]
    : [[0.96, 0, steel, 0.2], [1, 0.8, steel, 0.2], [0.95, 0.9, dark, 0.3], [0.66, 0.96, dark, 0.3]];
  const disc = (r: number, h: number, q: number): V3 => at(Math.cos(q) * r * R, Math.sin(q) * r * R, h0 + h * H), turn = (i: number) => (i / cut.round) * Math.PI * 2;
  for (let k = 0; k < lathe.length - 1; k++) {
    const [r0, y0, c0, g0] = lathe[k], [r1, y1, c1, g1] = lathe[k + 1], pt = (r: number, y: number, c: THREE.Color, g: number) => Array.from({ length: cut.round + 1 }, (_, i): SheetPoint => ({ p: disc(r, y, turn(i)), c, rough: g, m: gleam }));
    M.sheet(bone, [pt(r0, y0, c0 === dark && c1 !== dark ? c1 : c0, g0), pt(r1, y1, c1 === dark && c0 !== dark ? c0 : c1, g1)], { flip: true });
  }
  // the bezel's stones, leaning a little outward, shoulder to shoulder
  const rm = 0.815, sr = Math.min(cut.cut > 4 ? 0.128 : 0.19, (Math.PI * rm) / cut.stones) * R;
  for (let i = 0; i < cut.stones; i++) {
    const q = (i / cut.stones) * Math.PI * 2, ca = Math.cos(q), st = Math.sin(q), lean = 0.22;
    const way = [0, 1, 2].map((k) => w.a[k] * ca + w.t[k] * st), up = [0, 1, 2].map((k) => w.n[k] * Math.cos(lean) + way[k] * Math.sin(lean)) as V3, along = [0, 1, 2].map((k) => way[k] * Math.cos(lean) - w.n[k] * Math.sin(lean)) as V3;
    stone(disc(rm, 0.95, q), up, along, sr, cut.cut);
  }
  // ---- the dial: pale ice, a little deeper at its edge; the hour marks; two hands at ten past ten; the winding knob
  const ice = new THREE.Color(face), under = at(0, 0, 0), dy = 0.86, rim = Array.from({ length: cut.round }, (_, i) => disc(0.64, dy, turn(i)));
  const deepIce = ice.clone().multiply(rgb(0.62, 0.78, 0.95));
  M.sheet(bone, [Array.from({ length: cut.round + 1 }, (_, i): SheetPoint => ({ p: rim[i % cut.round], c: deepIce, rough: 0.3, m: 0 })), Array.from({ length: cut.round + 1 }, (): SheetPoint => ({ p: disc(0, dy, 0), c: ice, rough: 0.25, m: 0 }))], { flip: true });
  // (twelve is away from the thumb and three toward the hand, as a watch on a left wrist reads to its wearer)
  const clock = (deg: number, r: number, side: number, h: number): V3 => { const q = (deg * Math.PI) / 180, x = Math.sin(q), y = Math.cos(q); return at((x * r + y * side) * R, -(y * r - x * side) * R, h0 + h * H); };
  for (let i = 0; i < cut.marks; i++) { const d = (i * 360) / cut.marks, l = i % 3 === 0 ? 0.13 : 0.09; M.facet(bone, [clock(d, 0.59, -0.022, dy + 0.03), clock(d, 0.59, 0.022, dy + 0.03), clock(d, 0.59 - l, 0.022, dy + 0.03), clock(d, 0.59 - l, -0.022, dy + 0.03)], under, i % 3 === 0 || !cut.metal ? ink : rgb(1.8, 1.95, 2.2), 0.2); }
  if (cut.round >= 8) for (const [d, l, wd, h] of [[304, 0.36, 0.05, 0.05], [60, 0.54, 0.036, 0.07]]) M.facet(bone, [clock(d, -0.09, -wd * 0.6, dy + h), clock(d, l * 0.62, -wd, dy + h), clock(d, l, 0, dy + h), clock(d, l * 0.62, wd, dy + h), clock(d, -0.09, wd * 0.6, dy + h)], under, ink, 0.25);
  if (cut.bars > 0) {
    const knob = (r: number, x: number) => Array.from({ length: 6 }, (_, i) => { const q = (i / 6) * Math.PI * 2; return at(R * x, Math.cos(q) * r * R, h0 + H * 0.5 + Math.sin(q) * r * R); }), k0 = knob(0.11, 0.97), k1 = knob(0.11, 1.13), mid = at(R, 0, h0 + H * 0.5);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; M.facet(bone, [k0[i], k0[j], k1[j], k1[i]], mid, steel.clone().multiplyScalar(i % 2 ? 0.6 : 1), 0.2, gleam); }
    M.facet(bone, k1, mid, steel, 0.16, gleam);
  }

  // ---- cut as a real one is (the driving arm's, seen all the time): the bracelet of three-part links, the outer two brushed and rounded, the
  // middle one polished, set with small stones near the case; the case with a channel of small stones between two polished rims; a
  // dial turned with a sunburst, a minute track, standing hour marks and three hands
  function fineWatch() {
    const tone = (v: number) => steel.clone().multiplyScalar(v), R = z.r, links = 29, pitch = span / links, slit = pitch * 0.1, mid = hb * 0.36, seam = hb * 0.035, th = z.thick * 0.86;
    const q4 = (a: V3, b: V3, c: V3, d: V3, k: number, r: number) => M.facet(bone, [a, b, c, d], core, tone(k), r, gleam);
    /** a rounded bar over the band from `a0` to `a1`, `x0` to `x1` across it */
    const pillow = (a0: number, a1: number, x0: number, x1: number, h: number, rough: number, k: number, sides = 0) => {
      const e = (a1 - a0) * 0.24, w = Math.min(0.0007, (x1 - x0) * 0.2), A = [a0, a0 + e, a1 - e, a1], Hh = [h * 0.55, h, h, h * 0.55];
      for (let i = 0; i < 3; i++) q4(on(A[i], x0 + w, Hh[i]), on(A[i + 1], x0 + w, Hh[i + 1]), on(A[i + 1], x1 - w, Hh[i + 1]), on(A[i], x1 - w, Hh[i]), k * [1.55, 0.92, 0.42][i], rough);
      // (`sides`: the bracelet's own edges, -1 and 1; between two links nobody sees one)
      if (sides < 0) q4(on(a0, x0, 0), on(a1, x0, 0), on(a1 - e, x0 + w, h), on(a0 + e, x0 + w, h), k * 0.5, rough); if (sides > 0) q4(on(a0, x1, 0), on(a1, x1, 0), on(a1 - e, x1 - w, h), on(a0 + e, x1 - w, h), k * 1.15, rough);
    };
    for (let i = 0; i < links; i++) {
      const a0 = s0 + i * pitch + slit / 2, a1 = a0 + pitch - slit, lit = Math.min(i, links - 1 - i) < 8;
      // (round the inside of the wrist, which the driver doesn't see on the wheel: one plain link)
      if (Math.min(i, links - 1 - i) > 7) { q4(on(a0, -hb, th * 0.8), on(a1, -hb, th * 0.8), on(a1, hb, th * 0.8), on(a0, hb, th * 0.8), i % 2 ? 0.7 : 0.95, 0.26); continue; }
      M.facet(bone, [on(a0 - slit, -hb * 0.96, th * 0.22), on(a1, -hb * 0.96, th * 0.22), on(a1, hb * 0.96, th * 0.22), on(a0 - slit, hb * 0.96, th * 0.22)], core, dark, 0.5, gleam);
      pillow(a0, a1, -hb, -mid - seam, th, 0.3, 0.86, -1); pillow(a0, a1, mid + seam, hb, th, 0.3, 0.86, 1);
      if (!lit) { pillow(a0 + pitch * 0.5, a1 + pitch * 0.5, -mid, mid, th * 1.04, 0.13, 1.12); continue; }
      // (two small stones side by side, in a polished setting)
      const c0 = a0 + pitch * 0.5, c1 = a1 + pitch * 0.5, h = th * 0.92, u = out((c0 + c1) / 2); q4(on(c0, -mid, h), on(c1, -mid, h), on(c1, mid, h), on(c0, mid, h), 0.9, 0.3);
      const along = ((): V3 => { const p = on(c0, 0, h), q = on(c1, 0, h), l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l]; })();
      for (const x of [-0.5, 0.5]) cutStone(M, bone, on((c0 + c1) / 2, x * mid, h), u, along, Math.min(mid * 0.5, pitch * 0.47), 4, seed++, true, 1, 1.05);
    }
    // the case
    const N = 28, h0 = HN + z.thick * 0.15, H = z.thick * 0.95 + R * 0.2, turn = (i: number) => (i / N) * TAU2, disc = (r: number, h: number, q: number): V3 => at(Math.cos(q) * r * R, Math.sin(q) * r * R, h0 + h * H);
    const prof: [number, number, number, number][] = [[0.98, 0.02, 0.6, 0.3], [1, 0.58, 1.1, 0.24], [0.955, 0.84, 1.3, 0.12], [0.955, 0.8, 0.8, 0.3], [0.79, 0.93, 1.2, 0.1], [0.772, 0.95, 1.25, 0.1], [0.757, 0.64, 0.3, 0.2]];
    for (let k = 0; k < prof.length - 1; k++) { const [r0, y0, c0, g0] = prof[k], [r1, y1, c1, g1] = prof[k + 1], row = (r: number, y: number, c: number, g: number) => Array.from({ length: N + 1 }, (_, i): SheetPoint => ({ p: disc(r, y, turn(i)), c: tone(c), rough: g, m: gleam })); M.sheet(bone, [row(r0, y0, c0, g0), row(r1, y1, c1, g1)], { flip: true }); }
    // (owner, 2026-12-28, the watch read as plain on a phone: the bezel's stones larger and at their full fire, each a brilliant with two rows of facets)
    const stones = 24, rm = 0.875;
    for (let i = 0; i < stones; i++) { const q = (i / stones) * TAU2, way = [0, 1, 2].map((k) => w.a[k] * Math.cos(q) + w.t[k] * Math.sin(q)) as V3; cutStone(M, bone, disc(rm, 0.86, q), w.n, way, ((Math.PI * rm) / stones) * R * 1.02, 6, seed++, true, 2, 1.1); }
    // the dial: the sunburst's rays go round it light and deep, deeper to its edge
    const ice = new THREE.Color(face), dy = 0.66, S = 28, ray = (i: number) => { const a = turn(i * (N / S)); return 0.62 + 0.4 * Math.abs(Math.cos(a - 0.7)) ** 6 + 0.1 * Math.abs(Math.cos(a + 0.87)) ** 10; }, tint = (k: number, i: number) => ice.clone().multiply(rgb(0.74, 0.76, 0.8)).multiplyScalar(k * ray(i));
    M.sheet(bone, [[0.757, 0.62], [0.55, 0.86], [0, 1.05]].map(([r, k]) => Array.from({ length: S + 1 }, (_, i): SheetPoint => ({ p: disc(r, dy, turn(i * (N / S))), c: tint(k, i), rough: 0.3, m: 0.05 }))), { flip: true });
    // (the dial paved: rings of small stones from its edge to its middle, the marks and the hands standing over them)
    for (const [r, n] of [[0.615, 22], [0.475, 17], [0.335, 12], [0.195, 7]] as [number, number][]) for (let i = 0; i < n; i++) { const q = ((i + (n % 2 ? 0.5 : 0)) / n) * TAU2, way = [0, 1, 2].map((k) => w.a[k] * Math.cos(q) + w.t[k] * Math.sin(q)) as V3; cutStone(M, bone, disc(r, dy + 0.005, q), w.n, way, Math.min(0.068, (Math.PI * r) / n * 0.98) * R, 4, seed++, true, 1, 0.8); }
    const under = at(0, 0, 0), clock = (deg: number, r: number, side: number, h: number): V3 => { const q = (deg * Math.PI) / 180, x = Math.sin(q), y = Math.cos(q); return at((x * r + y * side) * R, -(y * r - x * side) * R, h0 + h * H); };
    for (let i = 0; i < 60; i++) if (i % 5) M.facet(bone, [clock(i * 6, 0.735, -0.0055, dy + 0.02), clock(i * 6, 0.735, 0.0055, dy + 0.02), clock(i * 6, 0.7, 0.0055, dy + 0.02), clock(i * 6, 0.7, -0.0055, dy + 0.02)], under, ink, 0.5, 0);
    /** a standing bar with a ridge down its middle: one side in the light, one not */
    const bar = (deg: number, r0: number, r1: number, w0: number, w1: number, h: number, a: THREE.Color, b: THREE.Color, m: number) => { for (const e of [1, -1]) M.facet(bone, [clock(deg, r0, 0, h + 0.05), clock(deg, r1, 0, h + 0.05), clock(deg, r1, e * w1, h), clock(deg, r0, e * w0, h)], under, e > 0 ? a : b, 0.14, m); };
    for (let i = 0; i < 12; i++) for (const o of i ? [0] : [-3.4, 3.4]) bar(i * 30 + o, i % 3 ? 0.57 : 0.52, 0.74, i ? 0.024 : 0.02, i ? 0.024 : 0.02, dy + 0.1, tone(1.5), tone(0.34), gleam);
    const lit = rgb(0.075, 0.1, 0.17); bar(304, -0.08, 0.42, 0.052, 0.012, dy + 0.16, lit, ink, 0); bar(60, -0.1, 0.64, 0.042, 0.01, dy + 0.21, lit, ink, 0);
    M.facet(bone, [clock(205, -0.16, -0.006, dy + 0.26), clock(205, 0.68, -0.003, dy + 0.26), clock(205, 0.68, 0.003, dy + 0.26), clock(205, -0.16, 0.006, dy + 0.26)], under, tone(0.5), 0.3, gleam);
    M.facet(bone, Array.from({ length: 10 }, (_, i) => disc(0.045, dy + 0.28, (i / 10) * TAU2)), under, tone(1.2), 0.12, gleam);
    // the winding knob, fluted
    const knob = (r: number, x: number) => Array.from({ length: 10 }, (_, i) => { const q = (i / 10) * TAU2, f = i % 2 ? 0.9 : 1; return at(R * x, Math.cos(q) * r * f * R, h0 + H * 0.42 + Math.sin(q) * r * f * R); }), k0 = knob(0.095, 0.98), k1 = knob(0.095, 1.09), km = at(R * 1.03, 0, h0 + H * 0.42);
    for (let i = 0; i < 10; i++) M.facet(bone, [k0[i], k0[(i + 1) % 10], k1[(i + 1) % 10], k1[i]], km, tone(i % 2 ? 0.5 : 1.1), 0.2, gleam); M.facet(bone, k1, km, tone(1), 0.14, gleam);
  }
}

// ------------------------------------------------------------------------------------------------ everybody else's plain ones
// (owner, 2026-12-23: Chad's diamond watch is his alone; everyone keeps the watch, band or bangle they wore on their blocky wrist.) They
// close round the sculpted wrist (shape.ts wristHand): neither sunk in it nor standing off it
/** where on an arm: a place `t` down it, `n` out of the hand's back, `z` toward the thumb; its section there; the middle of what is worn; one size for all; `metal` the paint that takes the light as gold does (figure-hands.ts PAINT) */
export interface Seat { P(t: number, n: number, z: number): V3; sec(t: number): { a: number; b: number; p: number }; up: number; k: number; lod: 0 | 1 | 2; bone: number; metal: number }
const TAU = Math.PI * 2, pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
/** round the wrist at a turn from its back, `off` its skin: a stiff thing lies on the widest place under it (`wide` either way along the arm) */
function round(s: Seat, wide: number) {
  const w = [-1, 0, 1].map((d) => s.sec(s.up + d * wide)), a = Math.max(...w.map((x) => x.a)), b = Math.max(...w.map((x) => x.b)), e = 2 / Math.min(2.6, w[1].p);
  return (q: number, t: number, off: number) => s.P(s.up + t, pow(Math.cos(q), e) * a + Math.cos(q) * off, pow(Math.sin(q), e) * b + Math.sin(q) * off);
}
/** a smooth skin over rows of points round the arm (each closed on itself), facing out of `mid` */
function hoop(M: MeshBuild, s: Seat, rows: V3[][], mid: V3[], c: (i: number, j: number) => THREE.Color, rough: number, metal: boolean) {
  const v0 = M.verts, n = rows[0].length - 1, d = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], x = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  rows.forEach((r, i) => r.forEach((p, j) => { let m = x(d(rows[Math.min(rows.length - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]), d(r[(j + 1) % n], r[(j + n - 1) % n])); const l = Math.hypot(...m) || 1, g = (dot(m, d(p, mid[i])) < 0 ? -1 : 1) / l; m = [m[0] * g, m[1] * g, m[2] * g]; const k = c(i, j); M.pos.push(...p); M.nrm.push(...m); M.col.push(k.r, k.g, k.b); if (metal) M.uv.push(s.metal + 0.5, 0.5); else M.uv.push(M.whiteUV[0], M.whiteUV[1]); M.lod.push(rough, 0); M.bone.push(s.bone); }));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = v0 + i * (n + 1) + j, q = [a, a + n + 1, a + n + 2, a + 1], out = dot(x(d(rows[i + 1][j + 1], rows[i][j]), d(rows[i][j + 1], rows[i + 1][j])), d(rows[i][j], mid[i])) > 0; if (out) M.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else M.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
}
const turns = (n: number) => Array.from({ length: n + 1 }, (_, j) => (j / n) * TAU);
/** a band with a profile: how far along the arm and off the skin each of its rows is */
function strap(M: MeshBuild, s: Seat, prof: [number, number][], n: number, c: (i: number, j: number) => THREE.Color, rough: number, metal: boolean) {
  const wide = Math.max(...prof.map((p) => Math.abs(p[0]))), on = round(s, wide); hoop(M, s, prof.map(([t, h]) => turns(n).map((q) => on(q, t, h))), prof.map(() => s.P(s.up, 0, 0)), c, rough, metal);
}
/** a plain steel (or gold) watch: a bracelet of links, a round case, a pale dial with two hands and four marks */
export function bandWatch(M: MeshBuild, s: Seat, band: number, face: number) {
  const { k, lod } = s, steel = new THREE.Color(band), h = 0.0088 * k, th = 0.0026 * k, r = 0.0178 * k, mm = 0.001 * k;
  if (lod === 2) { strap(M, s, [[-h, th], [h, th]], 8, () => steel, 0.3, true); return; }
  if (lod === 1) strap(M, s, [[-h, -0.0004], [-h, th], [h, th], [h, -0.0004]], 14, (i, j) => steel.clone().multiplyScalar((i === 0 || i === 3 ? 0.5 : 1) * (j % 2 ? 0.82 : 1)), 0.3, true);
  else {
    // (each link three bars across, a dark line between it and the next)
    const L = 26, on = round(s, h), v0 = M.verts, mid = s.P(s.up, 0, 0), rim: [number, number, number][] = [[-h, -h * 0.4, 0.86], [-h * 0.34, h * 0.34, 1.12], [h * 0.4, h, 0.86]];
    strap(M, s, [[-h * 0.97, -0.0004], [-h * 0.97, th * 0.6], [h * 0.97, th * 0.6], [h * 0.97, -0.0004]], 52, () => steel.clone().multiplyScalar(0.16), 0.5, false);
    const v1 = M.verts;
    for (let i = 0; i < L; i++) for (const [t0, t1, g] of rim) { const f = g > 1 ? 0.5 : 0, q0 = ((i + f + 0.06) / L) * TAU, q1 = ((i + f + 0.94) / L) * TAU, top = steel.clone().multiplyScalar(g), side = steel.clone().multiplyScalar(0.5), H = g > 1 ? th : th * 0.88; M.facet(s.bone, [on(q0, t0, H), on(q1, t0, H), on(q1, t1, H), on(q0, t1, H)], mid, top, 0.22); if (g < 1) { const t = t0 < 0 ? t0 : t1; M.facet(s.bone, [on(q0, t, 0), on(q1, t, 0), on(q1, t, H), on(q0, t, H)], s.P(s.up, 0, 0), side, 0.3); } }
    void v0; for (let v = v1; v < M.verts; v++) { M.uv[v * 2] = s.metal + 0.5; M.uv[v * 2 + 1] = 0.5; }
  }
  // the case, round about the dial's axis: up its side, over a turned bezel, down to the dial
  const w = [-1, 0, 1].map((d) => s.sec(s.up + d * r * 0.6).a), top = Math.max(...w), base = top - 1.2 * mm, n = lod ? 14 : 32, at = (rad: number, hi: number, q: number) => s.P(s.up + Math.cos(q) * rad, base + hi, Math.sin(q) * rad), H = 6.6 * mm;
  const prof: [number, number, number][] = lod ? [[r, 0, 0.6], [r, H * 0.8, 1], [r * 0.93, H, 1.15], [r * 0.82, H * 0.9, 0.5]] : [[r * 0.96, 0, 0.45], [r, H * 0.18, 0.85], [r, H * 0.74, 1], [r * 0.965, H * 0.86, 1.1], [r * 0.95, H, 1.2], [r * 0.85, H * 1.02, 1.1], [r * 0.82, H * 0.88, 0.35]];
  const v2 = M.verts, core = s.P(s.up, base - r, 0); hoop(M, s, prof.map(([a, b]) => turns(n).map((q) => at(a, b, q))), prof.map((_, i) => (i > prof.length - 2 ? s.P(s.up, base + H * 3, 0) : s.P(s.up, base, 0))), (i) => steel.clone().multiplyScalar(prof[i][2]), 0.22, true); void v2;
  const dial = new THREE.Color(face), ink = new THREE.Color(0x15171c), D = H * 0.9; M.facet(s.bone, turns(n).slice(0, n).map((q) => at(r * 0.825, D, q)), core, dial, 0.35);
  if (lod) return;
  /** (twelve is away from the thumb, as a watch on a left wrist reads to its wearer) */
  const bar = (deg: number, r0: number, r1: number, wd: number, up: number) => { const q = (deg * Math.PI) / 180, x = Math.sin(q), y = Math.cos(q), pt = (a: number, b: number) => s.P(s.up + (x * a + y * b) * r, base + D + up * mm, -(y * a - x * b) * r); M.facet(s.bone, [pt(r0, -wd), pt(r1, -wd * 0.7), pt(r1, wd * 0.7), pt(r0, wd)], core, ink, 0.3); };
  for (let i = 0; i < 12; i++) bar(i * 30, i % 3 ? 0.68 : 0.6, 0.76, i % 3 ? 0.013 : 0.026, 0.12);
  bar(304, -0.1, 0.42, 0.036, 0.3); bar(60, -0.1, 0.64, 0.026, 0.45);
}
/** a thin fitness band: soft rubber, a small dark screen with its light on the back of the wrist (our own, no mark) */
export function fitBand(M: MeshBuild, s: Seat, band: number, face: number) {
  const { k, lod } = s, rubber = new THREE.Color(band), h = 0.0074 * k, th = 0.0022 * k, dim = rubber.clone().multiplyScalar(0.6);
  if (lod === 2) { strap(M, s, [[-h, th], [h, th]], 8, (_i, j) => (j === 0 || j === 8 ? new THREE.Color(face) : rubber), 0.5, false); return; }
  strap(M, s, lod ? [[-h, -0.0004], [-h, th], [h, th], [h, -0.0004]] : [[-h, -0.0004], [-h, th * 0.55], [-h * 0.8, th], [0, th * 1.08], [h * 0.8, th], [h, th * 0.55], [h, -0.0004]], lod ? 14 : 40, (i) => (i === 0 || i === (lod ? 3 : 6) ? dim : rubber), 0.55, false);
  // (the screen follows the wrist's round: a dark glass a little proud of the band, its picture inside a black edge)
  const m = lod ? 4 : 12, on = round(s, h), mid = s.P(s.up, 0, 0), glass = (Q: number, T: number, o0: number, c: THREE.Color, rough: number) => { const P = Array.from({ length: m + 1 }, (_, i) => { const q = (i / m - 0.5) * 2 * Q, e = Math.abs(i / m - 0.5) * 2, t = T * (e > 0.99 ? 0.72 : 1); return [on(q, -t, o0), on(q, t, o0)]; }); for (let i = 0; i < m; i++) M.facet(s.bone, [P[i][0], P[i + 1][0], P[i + 1][1], P[i][1]], mid, c, rough); return P; };
  const black = new THREE.Color(0x0b0d12), o1 = th + 0.0014 * k, edge = glass(0.62, h * 1.06, o1, black, 0.12); glass(0.5, h * 0.78, o1 + 0.00035 * k, new THREE.Color(face).multiplyScalar(0.85), 0.2);
  if (!lod) for (const e of [0, 1]) for (let i = 0; i < m; i++) { const a = edge[i][e], b = edge[i + 1][e], q = (v: number) => (v / m - 0.5) * 2 * 0.62, t = (e ? 1 : -1) * h * 1.0; M.facet(s.bone, [a, b, on(q(i + 1), t, 0), on(q(i), t, 0)], mid, black, 0.3); }
}
/** a plain round bangle, a hand's breadth of nothing looser than the wrist */
export function bangle(M: MeshBuild, s: Seat, color: number) {
  const { k, lod } = s, gold = new THREE.Color(color), r = 0.0026 * k, m = [10, 5, 2][lod];
  if (lod === 2) { strap(M, s, [[-r * 1.4, r * 1.6], [r * 1.4, r * 1.6]], 8, () => gold, 0.3, true); return; }
  strap(M, s, Array.from({ length: m + 1 }, (_, i): [number, number] => { const q = Math.PI * 0.5 + (0.5 - i / m) * TAU * 0.86; return [Math.cos(q) * r, r * 0.9 + Math.sin(q) * r]; }), lod ? 16 : 44, (i) => gold.clone().multiplyScalar(i === 0 || i === m ? 0.5 : 1), 0.25, true);
}
