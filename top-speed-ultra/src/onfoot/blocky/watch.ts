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
}
/** the figure at its near level, the figure across a room, the driving arm */
export const NEAR: WatchCut = { round: 20, stones: 16, cut: 6, bars: 16, set: 5, pave: [2, 3], marks: 4, metal: false };
export const ROOM: WatchCut = { round: 8, stones: 10, cut: 4, bars: 0, set: 3, pave: [1, 2], marks: 0, metal: false };
export const DRIVE: WatchCut = { round: 28, stones: 20, cut: 8, bars: 20, set: 6, pave: [2, 4], marks: 12, metal: true };

const rgb = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
/** a stone's facets in turn: bright and dark side by side, all of them cool but for one warm flash */
const FIRE = [rgb(2.6, 2.75, 3), rgb(0.5, 0.62, 0.85), rgb(1.7, 1.85, 2.1), rgb(0.16, 0.22, 0.36), rgb(2.2, 2.3, 2.5), rgb(0.85, 1, 1.3), rgb(1.5, 1.32, 1.02), rgb(0.26, 0.34, 0.52)];
const TABLE = [rgb(1.5, 1.62, 1.85), rgb(2.4, 2.5, 2.7), rgb(0.95, 1.08, 1.32)];

/**
 * a round cut stone on a surface: its middle, the surface's way out and one way along it, its radius; `s` picks its turn and
 * its facets' tones, `metal` is the driving arm's (watch cut), `tiers` 2 a second row of facets up to a smaller table
 */
export function cutStone(M: MeshBuild, bone: number, c: V3, up: V3, along: V3, r: number, sides: number, s: number, metal = false, tiers: 1 | 2 = 1) {
  const side: V3 = [up[1] * along[2] - up[2] * along[1], up[2] * along[0] - up[0] * along[2], up[0] * along[1] - up[1] * along[0]], k0 = metal ? 1.5 : 1;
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
}
