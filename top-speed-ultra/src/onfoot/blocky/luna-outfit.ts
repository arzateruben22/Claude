// The wardrobe's sets on Luna (2026-12-22; src/ultra/wardrobe/outfits.ts). Her dress is sculpted with her, so the sets are cut to her
// figure here instead of being the toy figures' blocks. What each piece is and its colours come from the one table everybody
// uses (fit.ts). A top goes over her lace skirt and stops at the belt, a bottom takes the skirt's place, and her shoes keep
// their block heel in the set's colours (a boot or a high top has a shaft), because her walk is a walk in heels. Same mesh, same
// single draw call.
import { handFrom } from './figure-hands';
import * as THREE from 'three';
import type { MeshBuild, V3 } from './geo';
import type { Look } from './spec';
import { B } from '../people/body';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { put, rgb, mixc, mulc, Lod, RGB } from './luna-head';
import { Trim, trimTop, trimArm, front } from './luna-trim';
import { torsoAt, tube, armSec, LEG, neckline, type ArmAt, type LunaFit, type LunaTones, type Sec } from './luna-body';

const F = { base: 0, u: 1 }, TAU = Math.PI * 2, AX = (p: V3): V3 => [0, p[1], 0];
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
const OPEN: Record<string, number> = { navy_bomber_cobalt_wave: 0.02, black_crown_bomber: 0.03, high_tide_coat: 0.022, muse_high_tide_jacket: 0.026, muse_pier_club_jacket: 0.026, muse_ivory_jacket: 0.03 };
/** the top over her bodice, from the belt to the collar */
export function lunaTop(M: MeshBuild, lod: Lod, L: Look) {
  const id = L.pieces!.top!, o = L.outer, n = [64, 20, 11][lod], m = [18, 6, 4][lod], inner = rgb(L.top.color), tank = L.top.kind === 'tank', HEM = 1.116, cut = [10, 3, 2][lod]; level = lod;
  const crew = (q: number) => 1.383 - 0.017 * Math.max(0, Math.cos(q)) ** 2;
  const shade = (q: number, y: number) => 1 - 0.2 * smooth(0.55, 1, Math.abs(Math.sin(q))) * smooth(1.14, 1.2, y) - 0.12 * Math.exp(-(((y - 1.196) / 0.02) ** 2)) * Math.max(0, Math.cos(q)) - 0.12 * smooth(1.135, 1.115, y);
  // what is worn under a jacket, or the tee itself
  // (under a jacket only the front of it can be seen)
  const N0 = o ? [26, 10, 4][lod] : n, qs = Array.from({ length: N0 + 1 }, (_, i) => (o ? (i / N0) * 2.2 - 1.1 : (i / n) * TAU)), top = (q: number) => (tank ? neckline(q) : crew(q));
  put(M, F, qs.map((q) => Array.from({ length: m + 1 }, (_, j) => torsoAt(q, lerp(HEM, top(q), j / m), o ? 0.003 - [0, 0.009, 0.017][lod] * (1 - smooth(m - 1.6, m - 0.6, j)) : 0.0068))), { bone: B.chest, wrap: !o, about: AX, rough: 0.8, color: (i, _j, p) => mulc(inner, shade(qs[i], p[1])) });
  if (!o) {
    if (lod < 2) put(M, F, qs.map((q) => [[-0.004, 0.0068], [-0.002, 0.0086], [0.003, 0.0076], [0.004, 0.002]].map(([d, k]) => torsoAt(q, crew(q) + d, k))), { bone: B.chest, wrap: true, about: AX, rough: 0.8, color: (_i, j) => mulc(id === 'orange_grove_tee' ? rgb(0xee7f1d) : id === 'muse_orange_grove_tee' ? rgb(0xfff4e2) : inner, [0.8, 0.95, 0.9, 0.6][j]) });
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
    if (id === 'black_crown_bomber') edge(0.0036, 0.0035, 0xdfe5ee);
    if (id === 'black_crown_bomber') {                                                    // the cream fleece collar over the shoulders
      const N = [44, 14, 7][lod], a = q0(1.36) + 0.12, cream = rgb(0xffefcf);
      put(M, F, Array.from({ length: N + 1 }, (_, i) => { const q = lerp(a, TAU - a, i / N), k = lod ? 1 : 1 + 0.1 * Math.sin(i * 2.4), e = Math.min(1, Math.min(i, N - i) / (N * 0.06) + 0.25), y = 1.362 + 0.018 * smooth(0.6, -0.4, Math.cos(q)); return Array.from({ length: 7 }, (_, j) => { const w = (j / 6) * Math.PI * 1.25 - 0.4; return torsoAt(q, y - Math.cos(w) * 0.02 * e * k, 0.006 + 0.019 * e * k * Math.max(0, Math.sin(w + 0.12))); }); }), { bone: B.chest, about: AX, rough: 0.95, color: (i, j) => mulc(cream, (j < 1 ? 0.72 : 1) * (i % 2 && !lod ? 0.93 : 1)) });
    }
  }
  trimTop(M, lod, id, (y) => (o ? 0.0004 + (OPEN[id] ?? 0) + 0.034 * smooth(1.29, 1.385, y) : 0));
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
  const o = L.outer, id = L.pieces!.top!, long = !!o, col = rgb(o?.sleeves ?? o?.color ?? L.top.color), skin = rgb(t.skin), tOf = downArm(A), m = [20, 9, 6][lod], flip = A.sd > 0, end = long ? 0.985 : 0.37;
  const mix = (p: V3): [number, number] | null => { const v = tOf(p); return v < 0.08 ? [b.chest, 0.75 * (1 - smooth(-0.035, 0.06, v))] : [b.fore, smooth(el - 0.036, el + 0.036, v)]; };
  const S = [-0.09, -0.075, -0.05, -0.025, 0.01, 0.06, 0.13, 0.22, 0.31, 0.4, 0.46, 0.5, 0.535, 0.57, 0.62, 0.7, 0.8, 0.88, 0.92].filter((s, i) => s < end - 0.02 && (lod === 0 || (lod === 1 ? i % 2 === 0 : i % 4 === 0))).concat(end - 0.012, end), rib = o?.rib;
  const k = (s: number) => (long ? 0.0075 + 0.003 * smooth(0.6, 0.8, s) * smooth(0.95, 0.86, s) : 0.006 + 0.004 * smooth(0.1, 0.37, s));
  tube(M, [...S.map((s) => armSec(A, len, s * len, k(s))), armSec(A, len, (end - 0.004) * len, 0.0004)], m, { bone: b.arm, mix, flip, rough: 0.6, color: (i, _j, p) => { const s = tOf(p) / len; return mulc(rib !== undefined && rib !== null && s > 0.9 ? rgb(rib) : col, (i > S.length - 1 ? 0.5 : 1) * (1 - 0.16 * Math.exp(-(((s - 0.535) / 0.03) ** 2)) - 0.3 * smooth(-0.02, -0.085, s))); }, bump: lod ? undefined : (q, i) => { const s = S[Math.min(i, S.length - 1)]; return 0.03 * Math.sin(s * 90 + 2 * Math.cos(q)) * Math.exp(-(((s - 0.535) / 0.09) ** 2)); } });
  const s0 = long ? 0.95 : 0.3, sk = [s0, 0.42, 0.48, 0.535, 0.6, 0.7, 0.8, 0.9].filter((s, i) => i === 0 || (s > s0 + 0.02 && (lod < 2 || i % 2))), last = len - handFrom('luna');
  // (down to where her hand's own skin begins, and a little way under it: figure-hands.ts)
  if (!lod || !long) tube(M, [...sk.map((s) => armSec(A, len, Math.min(s * len, last - 0.004), 0)), ...(lod === 2 ? [] : [armSec(A, len, last, 0)]), armSec(A, len, last + 0.006, -0.0012)], m, { bone: b.arm, mix, flip, soft: 1, rough: 0.56, color: () => mulc(skin, 0.97) });
  // the set's bands and cuffs, in the colours the driver sees (ultra/wardrobe/sleeves.ts)
  const band = (s: number, h: number, c: number, o = 0.0022) => { const K = k(s); tube(M, (lod ? [-1, 1] : [-1, -0.9, 0.9, 1]).map((d, i) => armSec(A, len, s * len + d * h, K + (lod || i % 3 ? o : -0.001))), m, { bone: b.arm, mix, flip, rough: 0.5, color: () => rgb(c) }); };
  for (const [s, h, c, o] of BANDS[id] ?? []) if (!lod || h > (lod === 1 ? 0.0045 : 0.01)) band(s, h, c, o);
  trimArm(M, A, lod, len, b.arm, id, mix);
}
const BANDS: Record<string, [number, number, number, number?][]> = {
  navy_bomber_cobalt_wave: [[0.3, 0.018, 0x2860ff], [0.345, 0.004, 0xbfd6ff]],
  prism_moto: [[0.36, 0.008, 0xa93bff], [0.76, 0.009, 0x15121f], [0.93, 0.02, 0xb56cf0], [0.885, 0.004, 0x7f9cf5, 0.003]],
  silver_race_jacket: [[0.06, 0.02, 0x23252e], [0.27, 0.017, 0x23252e], [0.32, 0.004, 0xa6ecff], [0.92, 0.02, 0x23252e], [0.875, 0.004, 0xa6ecff, 0.003]],
  black_crown_bomber: [[0.92, 0.024, 0xf3e4c7, 0.003], [0.87, 0.004, 0xdfe5ee, 0.0045]],
  muse_ivory_jacket: [[0.02, 0.012, 0xe2b04c, 0.006], [0.92, 0.024, 0x8a1029, 0.003], [0.87, 0.004, 0xe2b04c, 0.0045]],
  orange_grove_tee: [[0.355, 0.007, 0xee7f1d, 0.0022]], muse_orange_grove_tee: [[0.355, 0.007, 0xfff4e2, 0.0022]],
  pier_club_jacket: [[0.92, 0.022, 0x103d2f, 0.003], [0.9, 0.0035, 0xe5a92f, 0.0042], [0.935, 0.0035, 0xe5a92f, 0.0042]],
  muse_pier_club_jacket: [[0.92, 0.022, 0x1d3f63, 0.003], [0.9, 0.0035, 0xf0c04e, 0.0042], [0.935, 0.0035, 0xf0c04e, 0.0042], [-0.01, 0.014, 0x1d3f63, 0.003]],
  santa_ana_coat: [[0.83, 0.052, 0x4a2c1a, 0.003], [0.755, 0.0055, 0x24150c, 0.0048], [0.89, 0.0055, 0x24150c, 0.0048]], muse_santa_ana_coat: [[0.83, 0.052, 0x4a2c1a, 0.003], [0.755, 0.0055, 0x24150c, 0.0048], [0.89, 0.0055, 0x24150c, 0.0048]],
  high_tide_coat: [[0.88, 0.032, 0x0f6f78, 0.0035], [0.808, 0.0045, 0xe9bb62, 0.0055], [0.97, 0.006, 0xfdf6ec, 0.0015]], muse_high_tide_jacket: [[0.88, 0.032, 0xf1ece4, 0.0035], [0.808, 0.0045, 0xe9bb62, 0.0055]],
  plum_double_breasted: [[0.915, 0.02, 0x6a2350], [0.87, 0.004, 0xe0a98c, 0.0035]],
};

/** the hips under a waistband: y; half the width; the front; the back */
const HIPS = [[0.68, 0.142, 0.083, -0.088], [0.76, 0.149, 0.083, -0.092], [0.845, 0.158, 0.082, -0.098], [0.9, 0.156, 0.083, -0.104], [0.95, 0.146, 0.082, -0.101], [1, 0.128, 0.078, -0.09], [1.05, 0.105, 0.072, -0.074], [1.09, 0.089, 0.067, -0.063], [1.134, 0.085, 0.066, -0.06]];
export const hipsAt = (q: number, y: number, o = 0): V3 => { const c = Math.cos(q), s = Math.sin(q), e = 2 / 2.3, w = at(HIPS, y, 1) + o, z = c > 0 ? at(HIPS, y, 2) + o : -at(HIPS, y, 3) + o; return [Math.sign(s) * Math.abs(s) ** e * w, y, Math.sign(c) * Math.abs(c) ** e * z]; };
/** trousers; the vertices that follow the hips and both thighs are [from, to). Of a skirt only the waistband: its cloth is hers
 *  (luna-body.ts `pleated`), on the lace skirt's own bones, so it swings and lies on her lap the same way */
export const SKIRTS: Record<string, number> = { muse_wrap_skirt_tights: 0xe2b04c, muse_santa_ana_wrap: 0x4a2c1a, muse_high_tide_skirt: 0x0f6f78 };
/** where the two legs of a pair of trousers part (m from the ground) */
export const CROTCH = 0.802;
export function lunaBottom(M: MeshBuild, y: LunaFit, lod: Lod, L: Look): [number, number] | null {
  const id = L.pieces!.bottom!, band = SKIRTS[id], col = rgb(L.bottom!.color), n = [56, 24, 10][lod];
  // the waistband
  const w1 = band !== undefined ? rgb(band) : mulc(col, 0.82);
  put(M, F, Array.from({ length: n + 1 }, (_, i) => (lod === 2 ? [[1.098, 0.0062], [1.126, 0.0062]] : [[1.096, 0.003], [1.098, 0.0062], [1.124, 0.0062], [1.126, 0.003]]).map(([v, o]) => hipsAt((i / n) * TAU, v, o))), { bone: B.spine, wrap: true, about: AX, rough: band === 0xe2b04c ? 0.25 : 0.7, color: () => w1 });
  if (band !== undefined) return null;
  // (cut as trousers are: a left and a right piece, each from the waist to the ankle in one, closed round the leg below and open
  // above it, where the two meet down the front, under her and up the back. Until 2026-12-22 the hips were a piece of their own
  // that closed in front of the legs, and its lower edge showed)
  const v0 = M.verts, X = (v: number) => (v > y.kneeY ? lerp(y.kneeX, y.hipX, (v - y.kneeY) / (y.hipY - y.kneeY)) : lerp(y.footX, y.kneeX, (v - y.ankleY) / (y.kneeY - y.ankleY))), s0 = 0.178, m = [40, 20, 10][lod];
  const legs = [s0 + 0.002, s0, s0 + 0.006, 0.22, 0.27, 0.32, 0.37, 0.42, 0.455, 0.48, 0.505, 0.53, 0.57, 0.63, 0.69, 0.74, 0.775].filter((_, i) => lod === 0 || (lod === 1 ? i < 2 || i % 2 === 0 : i === 1 || (i > 1 && i % 4 === 0))).concat([[CROTCH, 0.806, 0.812, 0.82, 0.83, 0.842, 0.856, 0.872, 0.89, 0.91, 0.935, 0.965, 1, 1.035, 1.07, 1.1, 1.13], [CROTCH, 0.812, 0.83, 0.855, 0.89, 0.94, 1.01, 1.07, 1.13], [CROTCH, 0.83, 0.89, 1.0, 1.13]][lod]);
  const sec = (sd: number, v: number, k: number): Sec => ({ c: [sd * X(v), v, at(LEG, v, 3) * 0.8], u: [sd, 0, 0], w: [0, 0, 1], a: Math.max(0.047, at(LEG, v, 1)) + k, b: Math.max(0.053, at(LEG, v, 2)) + k, p: 2.1 });
  const fold = (q: number, v: number) => (lod ? 0 : 0.03 * Math.sin(v * 95 + 2 * Math.sin(q)) * (Math.exp(-(((v - 0.49) / 0.05) ** 2)) + 0.6 * smooth(0.27, 0.19, v)));
  /** round one piece, u 0 to 1: the inside of the leg (or the middle of her front), the front, the outside, the back, round again */
  const cut = (sd: number, v: number, u: number, first: boolean): V3 => {
    const s = sec(sd, v, first ? -0.006 : 0.006), q = Math.PI - u * TAU, e = 2 / 2.1, k = 1 + fold(q, v), c = Math.cos(q), z = Math.sin(q), join = smooth(0.72, CROTCH, v), a = c < 0 ? lerp(s.a, Math.abs(s.c[0]), join) : s.a;
    const lx = Math.abs(s.c[0]) + Math.sign(c) * Math.abs(c) ** e * a * k, lz = s.c[2] + Math.sign(z) * Math.abs(z) ** e * s.b * k; if (v <= CROTCH) return [sd * lx, v, lz];
    // (from the legs into the hips: the seam under her first, a curve; the thighs' fronts and sides over a longer way)
    const h = hipsAt(u * Math.PI, v, 0.0025), f = smooth(CROTCH, 0.955, v), edge = Math.abs(Math.sin(u * Math.PI)), g = lerp(Math.sqrt(1 - (1 - Math.min(1, (v - CROTCH) / 0.085)) ** 2), f, smooth(0, 0.62, edge));
    return [sd * lerp(lx, h[0], u === 0 || u === 1 ? 1 : lerp(g, f, 0.5)), v, lerp(lz, h[2], g)];
  };
  for (const sd of [1, -1]) {
    const th = sd > 0 ? B.thighL : B.thighR, sh = sd > 0 ? B.shinL : B.shinR, thigh = (p: V3): [number, number] | null => (p[1] > y.kneeY - 0.05 ? [th, smooth(y.kneeY - 0.045, y.kneeY + 0.045, p[1])] : null);
    put(M, F, legs.map((v, i) => Array.from({ length: m + 1 }, (_, j) => cut(sd, v, j / m, i === 0 && lod < 2))), { bone: (p: V3) => (p[1] > 1.05 ? B.hips : sh), about: (p) => [p[1] > 0.88 ? 0 : sd * X(p[1]), p[1], 0], rough: 0.74, mix: thigh, color: (i, j, p) => mulc(col, (i || lod === 2 ? 1 : 0.45) * (1 - 0.1 * Math.max(0, -Math.sin(Math.PI - (j / m) * TAU)) - 0.12 * Math.exp(-((p[0] / 0.03) ** 2)) * smooth(0.8, 0.835, p[1]) * smooth(0.9, 0.83, p[1]))) });
    // a cargo pocket and its tab; a track stripe; Black Crown's satin stripe and its laurel, High Tide's between gold lines
    const side = (v: number, q: number, k: number): V3 => { const s = sec(sd, v, k); return [s.c[0] + sd * Math.cos(q) * s.a, v, s.c[2] + Math.sin(q) * s.b]; };
    const patch = (y0: number, y1: number, q: number, h: number, k: number, c: number) => { const N = lod === 2 ? 1 : Math.max(2, Math.round((y1 - y0) / (lod ? 0.05 : 0.03))); put(M, F, Array.from({ length: N + 1 }, (_, i) => (lod === 2 ? [-1, 0, 1] : [-1, -0.92, 0, 0.92, 1]).map((d) => side(lerp(y0, y1, i / N), q + h * d, lod < 2 && Math.abs(d) === 1 ? 0.004 : k))), { bone: sh, faces: [sd, 0, 0], rough: 0.7, mix: thigh, color: () => rgb(c) }); };
    if (id === 'prism_cargo') { patch(0.6, 0.7, 0.1, 0.62, 0.014, 0x171522); patch(0.685, 0.7, 0.1, 0.64, 0.0165, 0xa32dff); }
    if (id === 'graphite_track_pants') patch(0.19, 0.8, 0, 0.16, 0.0105, 0xdde1e4);
    if (id === 'onyx_trousers' && lod < 2) { patch(0.19, 0.8, 0, 0.2, 0.009, 0x34323e); patch(0.182, 0.194, 0, 3.1, 0.0095, 0xdfe5ee); }
    if (id === 'high_tide_trousers' && lod < 2) { patch(0.19, 0.8, 0, 0.3, 0.0085, 0xe9bb62); patch(0.19, 0.8, 0, 0.21, 0.01, 0x0f6f78); }
    if (id === 'santa_ana_trousers' && lod < 2) patch(0.46, 0.555, Math.PI / 2, 0.7, 0.0125, 0x4a2c1a);
    if (id === 'onyx_trousers' && !lod) for (const [bone, a, b] of [[sh, 0.2, 0.44], [th, 0.55, 0.79]]) { const T = new Trim(M, bone, (u, v, o) => side(v, -sd * u / 0.06, o), (p) => [sd * X(p[1]), p[1], 0]); for (let v = a; v < b; v += 0.02) for (const e of [-1, 1]) T.leaf(0, v, Math.PI / 2 - e * 0.7, 0.017, 0.0036, 0.0098, 0xdfe5ee); }
  }
  weld(M, v0); return [v0, M.verts];
}
/** one light over a seam: points of the two sides of it that lie in one place get one way to face */
function weld(M: MeshBuild, from: number) {
  const at = new Map<string, number[]>(); for (let v = from; v < M.verts; v++) { const k = [0, 1, 2].map((d) => Math.round(M.pos[v * 3 + d] * 2e4)).join(); (at.get(k) ?? at.set(k, []).get(k)!).push(v); }
  for (const g of at.values()) { if (g.length < 2) continue; const n = [0, 1, 2].map((d) => g.reduce((s, v) => s + M.nrm[v * 3 + d], 0)), l = Math.hypot(...n); if (l > 0.2) for (const v of g) for (let d = 0; d < 3; d++) M.nrm[v * 3 + d] = n[d] / l; }
}

/** a boot's or a high top's shaft, over the shoe */
export function lunaShaft(M: MeshBuild, y: LunaFit, lod: Lod, L: Look, sd: number) {
  const S0 = SHAFTS[L.pieces!.shoes!]; if (!S0) return;
  // (inside a trouser leg it ends just over the hem)
  const under = !!L.pieces!.bottom && SKIRTS[L.pieces!.bottom] === undefined, top = under ? 0.2 : S0[0], col = rgb(L.shoes.color), edge = rgb(S0[1]), foot = sd > 0 ? B.footL : B.footR, sh = sd > 0 ? B.shinL : B.shinR, n = [14, 7, 3][lod], X = (v: number) => lerp(y.footX, y.kneeX, (v - y.ankleY) / (y.kneeY - y.ankleY));
  if (under && lod === 2) return;
  const vs = [...Array.from({ length: n + 1 }, (_, i) => lerp(0.112, top, i / n)), top + 0.001], S = vs.map((v, i): Sec => ({ c: [sd * X(v), v, at(LEG, Math.max(0.12, v), 3) + 0.004 * smooth(0.17, 0.12, v)], u: [sd, 0, 0], w: [0, 0, 1], a: at(LEG, Math.max(0.12, v), 1) + (i > n ? 0.001 : 0.0065), b: at(LEG, Math.max(0.12, v), 2) + (i > n ? 0.001 : 0.0065), p: 2.05 }));
  tube(M, S, [22, 11, 6][lod], { bone: sh, flip: sd < 0, rough: 0.34, mix: (p) => (p[1] < y.ankleY + 0.02 ? [foot, smooth(y.ankleY + 0.02, y.ankleY - 0.02, p[1])] : null), color: (i) => (i > n ? mulc(col, 0.5) : i > n - (lod === 2 ? 1 : 2) + 0.5 ? edge : col) });
  // Santa Ana's straps and their buckles
  if (!lod && !under && /santa_ana/.test(L.pieces!.shoes!)) for (const v of [0.215, 0.275, 0.335]) { const R = (w: number, k: number): Sec => ({ c: [sd * X(w), w, at(LEG, w, 3)], u: [sd, 0, 0], w: [0, 0, 1], a: at(LEG, w, 1) + k, b: at(LEG, w, 2) + k, p: 2.05 }); tube(M, [R(v - 0.0085, 0.006), R(v - 0.008, 0.0095), R(v + 0.008, 0.0095), R(v + 0.0085, 0.006)], 22, { bone: sh, flip: sd < 0, rough: 0.5, color: () => rgb(0x24150c) }); const T = new Trim(M, sh, (a, b, o) => { const s = R(b, 0.0095 + o); return [s.c[0] + sd * Math.sin(a / 0.045 + 0.5) * s.a, b, s.c[2] + Math.cos(a / 0.045 + 0.5) * s.b]; }, (p) => [sd * X(p[1]), p[1], 0]); T.poly([[-0.009, v - 0.011], [0.009, v - 0.011], [0.009, v + 0.011], [-0.009, v + 0.011]], 0.0008, 0xdcae5c, 0.28); T.poly([[-0.0055, v - 0.007], [0.0055, v - 0.007], [0.0055, v + 0.007], [-0.0055, v + 0.007]], 0.0013, 0x24150c, 0.5); }
}
/** how high a boot's or a high top's shaft goes, and its top edge's colour */
const SHAFTS: Record<string, [number, number]> = { muse_ruby_knee_boots: [0.452, 0xa11d3b], prism_high_tops: [0.245, 0xa633ff], santa_ana_boots: [0.4, 0x87583a], muse_santa_ana_boots: [0.4, 0x87583a], high_tide_shoes: [0.225, 0xe9bb62], muse_high_tide_shoes: [0.225, 0xe9bb62] };
/** her shoes' colours in a set */
export const shoeTones = (t: LunaTones, L: Look): LunaTones => { const s = L.pieces!.shoes; return { ...t, pearl: L.shoes.color, lace: L.shoes.laces ?? L.shoes.color, sole: L.shoes.sole, skin: SHAFTS[s!] ? L.shoes.color : SKIRTS[L.pieces!.bottom!] !== undefined ? L.bottom!.color : t.skin }; };
void THREE;
