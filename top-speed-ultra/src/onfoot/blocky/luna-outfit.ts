// The wardrobe's sets on Luna (2026-12-22; src/ultra/wardrobe/outfits.ts). Her dress is sculpted with her, so the sets are cut to her
// figure here instead of being the toy figures' blocks. What each piece is and its colours come from the one table everybody
// uses (fit.ts). A top goes over her lace skirt and stops at the belt, a bottom takes the skirt's place, and her shoes keep
// their block heel in the set's colours (a boot or a high top has a shaft), because her walk is a walk in heels. Same mesh, same
// single draw call.
import * as THREE from 'three';
import type { MeshBuild, V3 } from './geo';
import type { Look } from './spec';
import { B } from '../people/body';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { put, rgb, mixc, mulc, Lod, RGB } from './luna-head';
import { torsoAt, tube, armSec, LEG, neckline, type ArmAt, type LunaFit, type LunaTones, type Sec } from './luna-body';
import { fitted } from '../../ultra/wardrobe/fit';
import type { Selection } from '../../ultra/wardrobe/outfits';

const F = { base: 0, u: 1 }, TAU = Math.PI * 2, AX = (p: V3): V3 => [0, p[1], 0];
/** what the wardrobe's table starts from; only the pieces a set names are used */
const BARE = { id: 'luna', skin: 0, acc: {}, outer: null, bottom: null, top: { kind: 'tee', color: 0xffffff, sleeve: 'short' }, shoes: { kind: 'sneakers', color: 0xffffff, sole: 0 } } as unknown as Look;
/** her look in what she has on from the wardrobe; null in her own dress and shoes */
export const lunaWears = (s?: Selection): Look | null => { const l = fitted(BARE, s); return l.pieces ? l : null; };

/** a place on her front at x and a height, `o` off the torso */
const front = (x: number, y: number, o: number): V3 => { const w = torsoAt(Math.PI / 2, y)[0] || 0.1, q = Math.asin(Math.min(1, Math.pow(Math.abs(x) / w, 1.125))) * Math.sign(x || 1); return torsoAt(q, y, o); };
/** a strip's section at each level: across, and how far out of its own height; farther off it is plainer and stands a little prouder,
 *  so that its longer pieces clear the curve under them */
const SECT: [number, number, number][][] = [[[-1, 0, 0], [-0.86, 1, 0], [0, 1, 0.0006], [0.86, 1, 0], [1, 0, 0]], [[-1, 0.2, 0], [0, 1, 0.001], [1, 0.2, 0]], [[-1, 1, 0.0025], [1, 1, 0.0025]]];
let level: Lod = 0;
/** a flat strip of cloth laid on her front along places (x, y), its half width at each */
function strip(M: MeshBuild, path: [number, number, number][], o: number, c: RGB, rough = 0.5, back = false) {
  const g = path.map(([x, y, h], i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    return SECT[level].map(([k, f, e]): V3 => { const d = o * f + e, p = front(x + nx * h * k, y + ny * h * k, 0.0085 + d); return back ? [p[0], p[1], torsoAt(Math.PI - Math.asin(Math.min(1, Math.abs(p[0]) / 0.125)), p[1], 0.0085 + d)[2]] : p; }); });
  put(M, F, g, { bone: B.chest, faces: [0, 0, back ? -1 : 1], rough, color: (_i, j) => mulc(c, !level && (j === 0 || j === 4) ? 0.7 : 1) });
}
const along = (a: [number, number, number], b: [number, number, number], n: number) => Array.from({ length: n + 1 }, (_, i): [number, number, number] => [0, 1, 2].map((d) => lerp(a[d], b[d], i / n)) as [number, number, number]);

/** the jackets that hang open, and by how much at the belt */
const OPEN: Record<string, number> = { navy_bomber_cobalt_wave: 0.02, black_crown_bomber: 0.026, muse_ivory_jacket: 0.03 };
/** the top over her bodice, from the belt to the collar */
export function lunaTop(M: MeshBuild, lod: Lod, L: Look) {
  const id = L.pieces!.top!, o = L.outer, n = [64, 20, 11][lod], m = [18, 6, 4][lod], inner = rgb(L.top.color), tank = L.top.kind === 'tank', HEM = 1.116, cut = [10, 3, 2][lod]; level = lod;
  const crew = (q: number) => 1.383 - 0.017 * Math.max(0, Math.cos(q)) ** 2;
  const shade = (q: number, y: number) => 1 - 0.2 * smooth(0.55, 1, Math.abs(Math.sin(q))) * smooth(1.14, 1.2, y) - 0.12 * Math.exp(-(((y - 1.196) / 0.02) ** 2)) * Math.max(0, Math.cos(q)) - 0.12 * smooth(1.135, 1.115, y);
  // what is worn under a jacket, or the tee itself
  // (under a jacket only the front of it can be seen)
  const N0 = o ? [26, 10, 4][lod] : n, qs = Array.from({ length: N0 + 1 }, (_, i) => (o ? (i / N0) * 2.2 - 1.1 : (i / n) * TAU)), top = (q: number) => (tank ? neckline(q) : crew(q));
  put(M, F, qs.map((q) => Array.from({ length: m + 1 }, (_, j) => torsoAt(q, lerp(HEM, top(q), j / m), o ? 0.003 : 0.0068))), { bone: B.chest, wrap: !o, about: AX, rough: 0.8, color: (i, _j, p) => mulc(inner, shade(qs[i], p[1])) });
  if (!o) {
    if (lod < 2) put(M, F, qs.map((q) => [[-0.004, 0.0068], [-0.002, 0.0086], [0.003, 0.0076], [0.004, 0.002]].map(([d, k]) => torsoAt(q, crew(q) + d, k))), { bone: B.chest, wrap: true, about: AX, rough: 0.8, color: (_i, j) => mulc(inner, [0.8, 0.95, 0.9, 0.6][j]) });
  } else {
    // the jacket: open in a V over what is under it, closed below
    const blazer = id === 'plum_double_breasted', open = OPEN[id] ?? 0, vy = blazer ? 1.2 : 1.3, col = rgb(o.color), rib = rgb(o.rib ?? o.color), half = (y: number) => 0.0004 + open + (blazer ? 0.05 : 0.034) * smooth(vy - 0.01, 1.385, y) ** (blazer ? 0.8 : 1), q0 = (y: number) => { const w = torsoAt(Math.PI / 2, y)[0]; return Math.asin(Math.min(0.95, Math.pow(half(y) / w, 1.125))); };
    const ys = [HEM, HEM + 0.004, ...Array.from({ length: m }, (_, j) => lerp(HEM + 0.026, 1.389, (j + 1) / m)).map((v, j) => (j ? v : HEM + 0.028))];
    const lift = (y: number) => 0.0085 + (blazer ? 0 : 0.0035 * smooth(HEM + 0.026, HEM + 0.05, y) * smooth(1.3, 1.2, y));
    put(M, F, Array.from({ length: n + 1 }, (_, i) => ys.map((y, j) => { const a = q0(y); return torsoAt(lerp(a, TAU - a, i / n), y, j ? lift(y) : 0.004); })), { bone: B.chest, about: AX, rough: blazer ? 0.62 : 0.5, color: (i, j, p) => mulc(!blazer && j < 3 ? rib : col, (j ? 1 : 0.6) * shade((i / n) * TAU, p[1])) });
    // its collar: a band that stands round the neck; a blazer's lapels, a bomber's zip
    const c1 = blazer ? mixc(col, [1, 1, 1], 0.06) : rib;
    put(M, F, Array.from({ length: n + 1 }, (_, i) => { const a = q0(1.389), q = lerp(a, TAU - a, i / n); return [[1.381, 0.009], [1.386, 0.0135], [1.396, 0.012], [1.403, 0.0085], [1.4, 0.003]].map(([y, k]) => torsoAt(q, y, k)); }), { bone: B.chest, about: AX, rough: 0.7, color: (_i, j) => mulc(c1, [0.7, 0.95, 1, 0.9, 0.5][j]) });
    const edge = (h: number, o: number, c: number, rough = 0.3, aside = 0) => { for (const sd of [-1, 1]) strip(M, along([sd * (half(HEM + 0.004) + aside), HEM + 0.004, h], [sd * (half(1.2) + aside), 1.2, h], cut).concat(along([sd * (half(1.22) + aside), 1.22, h], [sd * (half(1.375) + aside), 1.375, h], cut)), o, rgb(c), rough); };
    if (blazer) {                                                                         // rose-edged satin lapels, the scarf, six buttons
      for (const c of [0, 1]) for (const sd of [-1, 1]) strip(M, along([sd * 0.004, vy - 0.006, c ? 0.003 : 0.0048], [sd * 0.052, 1.345, c ? 0.015 : 0.0174], cut).concat(along([sd * 0.054, 1.352, 0.0125], [sd * 0.05, 1.386, 0.012], 3)), c ? 0.0045 : 0.003, rgb(c ? 0x6e2f56 : 0xe6b190), 0.34);
      for (const sd of [-1, 1]) strip(M, along([0, 1.262, 0.003], [sd * 0.024, 1.375, 0.013], 5), -0.003, rgb(0xb8577f), 0.35);
      if (lod < 2) for (const sd of [-1, 1]) for (const y of [1.135, 1.165, 1.195]) strip(M, along([sd * 0.026, y - 0.0045, 0.0045], [sd * 0.026, y + 0.0045, 0.0045], 2), 0.0035, rgb(0xe6b190), 0.3);
    }
    if (id === 'navy_bomber_cobalt_wave') edge(0.0022, 0.005, 0xbfd6ff);
    if (id === 'silver_race_jacket') { strip(M, along([0, HEM + 0.003, 0.0022], [0, vy, 0.0022], cut), 0.0058, rgb(0x202129), 0.3); for (const sd of [-1, 1]) { strip(M, along([sd * 0.03, HEM + 0.03, 0.013], [sd * 0.088, 1.24, 0.004], cut), 0.0062, rgb(0x23252e), 0.5); } }
    if (id === 'prism_moto') {                                                            // film lapels turned open, the slanted zip, its ring
      for (const sd of [-1, 1]) strip(M, along([sd * 0.006, 1.285, 0.004], [sd * 0.046, 1.372, 0.019], cut), 0.004, rgb(sd > 0 ? 0xc98cf2 : 0x8d8df0), 0.25);
      strip(M, along([0.004, 1.285, 0.0028], [-0.05, HEM + 0.02, 0.0028], cut), 0.0062, rgb(0xc9ced8), 0.25); if (lod < 2) strip(M, along([0.002, 1.262, 0.006], [0.002, 1.274, 0.006], 2), 0.005, rgb(0xc9ced8), 0.2);
      for (const sd of [-1, 1]) strip(M, along([sd * 0.052, 1.17, 0.0035], [sd * 0.092, 1.184, 0.0035], cut), 0.0062, rgb(0xa93bff), 0.4);
    }
    if (id === 'muse_ivory_jacket') {                                                     // gold down both fronts, laced loops, epaulettes, a jabot and its stone
      edge(0.0026, 0.0035, 0xe2b04c); if (!lod) { edge(0.0012, 0.0035, 0xe2b04c, 0.3, 0.017); for (let k = 0; k < 6; k++) { const y = 1.14 + k * 0.031, x = half(y); for (const sd of [-1, 1]) strip(M, along([sd * (x + 0.002), y, 0.0016], [sd * (x + 0.016), y + 0.004, 0.0016], 3), 0.0038, rgb(0xe2b04c), 0.3); } for (let k = 0; k < 4; k++) strip(M, along([-0.026, 1.145 + k * 0.03, 0.0013], [0.026, 1.145 + k * 0.03, 0.0013], 4), -0.004, rgb(0xe2b04c), 0.3); }
      strip(M, [[0, 1.265, 0.01], [0, 1.29, 0.022], [0, 1.315, 0.015], [0, 1.335, 0.021], [0, 1.358, 0.012]], -0.002, rgb(0xfff8ee), 0.6); strip(M, [[0, 1.356, 0.002], [0, 1.361, 0.0065], [0, 1.367, 0.0065], [0, 1.372, 0.002]], 0.001, rgb(0xb3122f), 0.15);
    }
    if (id === 'black_crown_bomber') { edge(0.0024, 0.0035, 0xdfe5ee); if (!lod) { edge(0.001, 0.0035, 0xdfe5ee, 0.3, 0.008); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) strip(M, along([sd * 0.012, 1.14 + k * 0.035, 0.0035], [sd * 0.012, 1.147 + k * 0.035, 0.0035], 2), -0.003, rgb(0xdfe5ee), 0.2); } }
    if (id === 'black_crown_bomber') {                                                    // the cream fleece collar over the shoulders
      const N = [44, 14, 7][lod], a = q0(1.36) + 0.12, cream = rgb(0xffefcf);
      put(M, F, Array.from({ length: N + 1 }, (_, i) => { const q = lerp(a, TAU - a, i / N), k = lod ? 1 : 1 + 0.1 * Math.sin(i * 2.4), e = Math.min(1, Math.min(i, N - i) / (N * 0.06) + 0.25), y = 1.362 + 0.018 * smooth(0.6, -0.4, Math.cos(q)); return Array.from({ length: 7 }, (_, j) => { const w = (j / 6) * Math.PI * 1.25 - 0.4; return torsoAt(q, y - Math.cos(w) * 0.02 * e * k, 0.006 + 0.019 * e * k * Math.max(0, Math.sin(w + 0.12))); }); }), { bone: B.chest, about: AX, rough: 0.95, color: (i, j) => mulc(cream, (j < 1 ? 0.72 : 1) * (i % 2 && !lod ? 0.93 : 1)) });
    }
  }
  // the tee's print: the sun going down in the sea; the bomber's wave runs across her back and its band round the sleeves
  if (id === 'ivory_tee_steel_wave') {
    const N = lod === 2 ? 6 : 20, wave = (y: number, w: number, h: number, c: number) => strip(M, Array.from({ length: N + 1 }, (_, i): [number, number, number] => { const s = (i / N) * 2 - 1; return [s * w, y + 0.004 * Math.sin(s * 5), h * (1 - 0.75 * s * s)]; }), 0.0008, rgb(c), 0.6);
    strip(M, Array.from({ length: 9 }, (_, i): [number, number, number] => { const y = 1.262 + i * 0.004; return [0, y, Math.sqrt(Math.max(0.000004, 0.033 ** 2 - (y - 1.262) ** 2))]; }), 0.0006, rgb(0x9db2c4), 0.6);
    wave(1.254, 0.062, 0.0055, 0x586f8b); wave(1.238, 0.05, 0.005, 0x2f4a68); wave(1.223, 0.036, 0.0042, 0x7f97ad);
  }
  if (id === 'navy_bomber_cobalt_wave') { const N = lod === 2 ? 8 : 26; for (const [y, h, c] of [[1.235, 0.013, 0x2860ff], [1.256, 0.0035, 0xbfd6ff]]) strip(M, Array.from({ length: N + 1 }, (_, i): [number, number, number] => { const x = lerp(-0.105, 0.105, i / N); return [x, y + 0.012 * Math.sin((x / 0.096) * Math.PI), h]; }), 0.005, rgb(c), 0.6, true); }
}

/** where a sleeve's place is along the arm from the shoulder's joint */
const downArm = (A: ArmAt) => { const o = A.P(0, 0, 0), e = A.P(1, 0, 0); return (p: V3) => (p[0] - o[0]) * (e[0] - o[0]) + (p[1] - o[1]) * (e[1] - o[1]) + (p[2] - o[2]) * (e[2] - o[2]); };
/** its sleeve, and her bare arm under a short one */
export function lunaArm(M: MeshBuild, A: ArmAt, lod: Lod, len: number, el: number, b: { arm: number; fore: number; chest: number }, L: Look, t: LunaTones) {
  const o = L.outer, id = L.pieces!.top!, long = !!o, col = rgb(o?.color ?? L.top.color), skin = rgb(t.skin), tOf = downArm(A), m = [20, 9, 6][lod], flip = A.sd > 0, end = long ? 0.985 : 0.37;
  const mix = (p: V3): [number, number] | null => { const v = tOf(p); return v < 0.08 ? [b.chest, 0.75 * (1 - smooth(-0.035, 0.06, v))] : [b.fore, smooth(el - 0.036, el + 0.036, v)]; };
  const S = [-0.09, -0.075, -0.05, -0.025, 0.01, 0.06, 0.13, 0.22, 0.31, 0.4, 0.46, 0.5, 0.535, 0.57, 0.62, 0.7, 0.8, 0.88, 0.92].filter((s, i) => s < end - 0.02 && (lod === 0 || (lod === 1 ? i % 2 === 0 : i % 4 === 0))).concat(end - 0.012, end), rib = o?.rib;
  const k = (s: number) => (long ? 0.0075 + 0.003 * smooth(0.6, 0.8, s) * smooth(0.95, 0.86, s) : 0.006 + 0.004 * smooth(0.1, 0.37, s));
  tube(M, [...S.map((s) => armSec(A, len, s * len, k(s))), armSec(A, len, (end - 0.004) * len, 0.0004)], m, { bone: b.arm, mix, flip, rough: 0.6, color: (i, _j, p) => { const s = tOf(p) / len; return mulc(rib !== undefined && rib !== null && s > 0.9 ? rgb(rib) : col, (i > S.length - 1 ? 0.5 : 1) * (1 - 0.16 * Math.exp(-(((s - 0.535) / 0.03) ** 2)) - 0.3 * smooth(-0.02, -0.085, s))); }, bump: lod ? undefined : (q, i) => { const s = S[Math.min(i, S.length - 1)]; return 0.03 * Math.sin(s * 90 + 2 * Math.cos(q)) * Math.exp(-(((s - 0.535) / 0.09) ** 2)); } });
  const s0 = long ? 0.95 : 0.3, sk = [s0, 0.42, 0.48, 0.535, 0.6, 0.7, 0.8, 0.92, 1, 1.03].filter((s, i) => i === 0 || (s > s0 + 0.02 && (lod < 2 || i % 2)));
  tube(M, sk.map((s) => armSec(A, len, s * len, 0)), m, { bone: b.arm, mix, flip, soft: 1, rough: 0.56, color: () => mulc(skin, 0.97) });
  // the set's bands and cuffs, in the colours the driver sees (ultra/wardrobe/sleeves.ts)
  const band = (s: number, h: number, c: number, o = 0.0022) => { const K = k(s); tube(M, (lod ? [-1, 1] : [-1, -0.9, 0.9, 1]).map((d, i) => armSec(A, len, s * len + d * h, K + (lod || i % 3 ? o : -0.001))), m, { bone: b.arm, mix, flip, rough: 0.5, color: () => rgb(c) }); };
  for (const [s, h, c, o] of BANDS[id] ?? []) if (!lod || h > (lod === 1 ? 0.0045 : 0.01)) band(s, h, c, o);
}
const BANDS: Record<string, [number, number, number, number?][]> = {
  navy_bomber_cobalt_wave: [[0.3, 0.018, 0x2860ff], [0.345, 0.004, 0xbfd6ff]],
  prism_moto: [[0.36, 0.008, 0xa93bff], [0.76, 0.009, 0x15121f], [0.93, 0.02, 0xb56cf0], [0.885, 0.004, 0x7f9cf5, 0.003]],
  silver_race_jacket: [[0.06, 0.02, 0x23252e], [0.27, 0.017, 0x23252e], [0.32, 0.004, 0xa6ecff], [0.92, 0.02, 0x23252e], [0.875, 0.004, 0xa6ecff, 0.003]],
  black_crown_bomber: [[0.92, 0.024, 0xf3e4c7, 0.003], [0.87, 0.004, 0xdfe5ee, 0.0045]],
  muse_ivory_jacket: [[0.02, 0.012, 0xe2b04c, 0.006], [0.92, 0.024, 0x8a1029, 0.003], [0.87, 0.004, 0xe2b04c, 0.0045]],
  plum_double_breasted: [[0.915, 0.02, 0x6a2350], [0.87, 0.004, 0xe0a98c, 0.0035]],
};

/** the hips under a waistband: y; half the width; the front; the back */
const HIPS = [[0.68, 0.142, 0.083, -0.088], [0.76, 0.149, 0.083, -0.092], [0.845, 0.158, 0.082, -0.098], [0.9, 0.156, 0.083, -0.104], [0.95, 0.146, 0.082, -0.101], [1, 0.128, 0.078, -0.09], [1.05, 0.105, 0.072, -0.074], [1.09, 0.089, 0.067, -0.063], [1.134, 0.085, 0.066, -0.06]];
const hipsAt = (q: number, y: number, o = 0): V3 => { const c = Math.cos(q), s = Math.sin(q), e = 2 / 2.3, w = at(HIPS, y, 1) + o, z = c > 0 ? at(HIPS, y, 2) + o : -at(HIPS, y, 3) + o; return [Math.sign(s) * Math.abs(s) ** e * w, y, Math.sign(c) * Math.abs(c) ** e * z]; };
/** her ruby skirt's pleats: close at the waist, wide at the hem (the owner's remade set, 2026-12-22) */
const PLEATS = 14;
/** trousers, or the pleated skirt over tights; the vertices that follow both thighs are [from, to) */
export function lunaBottom(M: MeshBuild, y: LunaFit, lod: Lod, L: Look): [number, number] {
  const id = L.pieces!.bottom!, wrap = id === 'muse_wrap_skirt_tights', col = rgb(wrap ? 0x8a1029 : L.bottom!.color), n = wrap ? [112, 28, 10][lod] : [56, 24, 10][lod], low = wrap ? 0.69 : 0.845, m = [16, wrap ? 6 : 8, wrap ? 3 : 4][lod], v0 = M.verts;
  const ys = Array.from({ length: m + 1 }, (_, j) => lerp(1.13, low, j / m)), under = wrap ? [low + 0.004] : [0.825, 0.81], flare = (q: number, v: number) => (wrap ? 0.0025 + 0.042 * smooth(1.1, 0.66, v) + (lod < 2 ? 0.0075 * Math.cos(q * PLEATS) * smooth(1.09, 0.8, v) : 0) : 0.0025);
  put(M, F, Array.from({ length: n + 1 }, (_, i) => { const q = (i / n) * TAU; return [...ys.map((v) => hipsAt(q, v, flare(q, v))), ...under.map((v, j): V3 => { const p = hipsAt(q, low, wrap ? flare(q, low) - 0.004 : 0), c = Math.exp(-((p[0] / 0.05) ** 4)); return wrap ? [p[0], v, p[2]] : [p[0] * (j ? 0.85 : 0.97), v - 0.028 * c, p[2] * (j ? 0.12 : lerp(0.6, 0.995, c))]; })]; }), { bone: B.hips, wrap: true, about: AX, rough: wrap ? 0.36 : 0.74, color: (i, j, p) => mulc(col, (j > m ? (wrap ? 0.6 : 0.85) : 1) * (wrap ? 1 + 0.16 * Math.cos(((i / n) * TAU) * PLEATS) * smooth(1.08, 0.95, p[1]) : 1) * (1 - 0.14 * Math.abs(Math.sin((i / n) * TAU)) ** 3 - (wrap ? 0 : 0.18 * Math.exp(-((p[0] / 0.012) ** 2)) * smooth(0.95, 0.85, p[1])))) });
  const v1 = M.verts;
  // the waistband
  const w1 = wrap ? rgb(0xe8bd78) : mulc(col, 0.82);
  put(M, F, Array.from({ length: n + 1 }, (_, i) => [[1.096, 0.003], [1.098, 0.0062], [1.124, 0.0062], [1.126, 0.003]].map(([v, o]) => hipsAt((i / n) * TAU, v, o))), { bone: B.spine, wrap: true, about: AX, rough: wrap ? 0.25 : 0.7, color: () => w1 });
  if (wrap) return [v0, v1];
  // the legs: close at the thigh, straight from the knee, to the ankle
  const X = (v: number) => (v > y.kneeY ? lerp(y.kneeX, y.hipX, (v - y.kneeY) / (y.hipY - y.kneeY)) : lerp(y.footX, y.kneeX, (v - y.ankleY) / (y.kneeY - y.ankleY))), s0 = 0.178, legs = [s0 + 0.002, s0, s0 + 0.006, 0.22, 0.27, 0.32, 0.37, 0.42, 0.455, 0.48, 0.505, 0.53, 0.57, 0.63, 0.7, 0.78, 0.862].filter((_, i) => lod === 0 || i < 2 || (lod === 1 ? i % 2 === 0 : i % 4 === 0));
  for (const sd of [1, -1]) {
    const th = sd > 0 ? B.thighL : B.thighR, sh = sd > 0 ? B.shinL : B.shinR, thigh = (p: V3): [number, number] | null => (p[1] > y.kneeY - 0.05 ? [th, smooth(y.kneeY - 0.045, y.kneeY + 0.045, p[1])] : null), sec = (v: number, k: number): Sec => ({ c: [sd * X(v), v, at(LEG, v, 3) * 0.8], u: [sd, 0, 0], w: [0, 0, 1], a: Math.max(0.047, at(LEG, v, 1)) + k, b: Math.max(0.053, at(LEG, v, 2)) + k, p: 2.1 });
    tube(M, legs.map((v, i) => sec(v, i ? 0.006 : -0.006)), [22, 11, 6][lod], { bone: sh, flip: sd < 0, rough: 0.74, mix: thigh, color: (i, j) => mulc(col, (i ? 1 : 0.45) * (1 - 0.1 * Math.max(0, -Math.cos((j / [22, 11, 6][lod]) * TAU)))), bump: lod ? undefined : (q, i) => 0.03 * Math.sin(legs[i] * 95 + 2 * Math.sin(q)) * (Math.exp(-(((legs[i] - 0.49) / 0.05) ** 2)) + 0.6 * smooth(0.27, 0.19, legs[i])) });
    // a cargo pocket and its tab; a track stripe
    const side = (v: number, q: number, k: number): V3 => { const s = sec(v, k); return [s.c[0] + sd * Math.cos(q) * s.a, v, s.c[2] + Math.sin(q) * s.b]; };
    const patch = (y0: number, y1: number, q: number, h: number, k: number, c: number) => { const N = lod === 2 ? 2 : Math.max(2, Math.round((y1 - y0) / 0.03)); put(M, F, Array.from({ length: N + 1 }, (_, i) => [-1, -0.92, 0, 0.92, 1].map((d, j) => side(lerp(y0, y1, i / N), q + h * d, j === 0 || j === 4 ? 0.004 : k))), { bone: sh, faces: [sd, 0, 0], rough: 0.7, mix: thigh, color: () => rgb(c) }); };
    if (id === 'prism_cargo') { patch(0.6, 0.7, 0.1, 0.62, 0.014, 0x171522); patch(0.685, 0.7, 0.1, 0.64, 0.0165, 0xa32dff); }
    if (id === 'graphite_track_pants') patch(0.19, 0.85, 0, 0.16, 0.0105, 0xdde1e4);
  }
  return [v0, v1];
}

/** a boot's or a high top's shaft, over the shoe */
export function lunaShaft(M: MeshBuild, y: LunaFit, lod: Lod, L: Look, sd: number) {
  const boot = L.pieces!.shoes === 'muse_ruby_knee_boots'; if (!boot && L.pieces!.shoes !== 'prism_high_tops') return;
  const top = boot ? 0.452 : 0.245, col = rgb(L.shoes.color), edge = rgb(boot ? 0xa11d3b : 0xa633ff), foot = sd > 0 ? B.footL : B.footR, sh = sd > 0 ? B.shinL : B.shinR, n = [14, 7, 3][lod], X = (v: number) => lerp(y.footX, y.kneeX, (v - y.ankleY) / (y.kneeY - y.ankleY));
  const vs = [...Array.from({ length: n + 1 }, (_, i) => lerp(0.112, top, i / n)), top + 0.001], S = vs.map((v, i): Sec => ({ c: [sd * X(v), v, at(LEG, Math.max(0.12, v), 3) + 0.004 * smooth(0.17, 0.12, v)], u: [sd, 0, 0], w: [0, 0, 1], a: at(LEG, Math.max(0.12, v), 1) + (i > n ? 0.001 : 0.0065), b: at(LEG, Math.max(0.12, v), 2) + (i > n ? 0.001 : 0.0065), p: 2.05 }));
  tube(M, S, [22, 11, 6][lod], { bone: sh, flip: sd < 0, rough: 0.34, mix: (p) => (p[1] < y.ankleY + 0.02 ? [foot, smooth(y.ankleY + 0.02, y.ankleY - 0.02, p[1])] : null), color: (i) => (i > n ? mulc(col, 0.5) : i > n - (lod === 2 ? 1 : 2) + 0.5 ? edge : col) });
}
/** her shoes' colours in a set */
export const shoeTones = (t: LunaTones, L: Look): LunaTones => { const s = L.pieces!.shoes; return { ...t, pearl: L.shoes.color, lace: L.shoes.laces ?? L.shoes.color, sole: L.shoes.sole, skin: s === 'muse_ruby_knee_boots' || s === 'prism_high_tops' ? L.shoes.color : L.pieces!.bottom === 'muse_wrap_skirt_tights' ? L.bottom!.color : t.skin }; };
void THREE;
