// Leila's body and clothes (owner, 2026-12-28; owner-refs/images/leila-jessica-target-2026-12-28/): the ribbed sage top with its square
// neck, scalloped edges and pearl buttons, cream high-waisted tapered trousers with a crease, a brown belt with a small brass buckle,
// black pumps on a low block heel, a fine gold chain and the tan bag at her right hip. The ribs and the seams are on her page
// (leila-paint.ts). Metres, her rest pose.
import type { MeshBuild, V3 } from './geo';
import { B } from '../people/body';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { put, rgb, mulc, clamp, type Lod, type SurfO } from './luna-cloth';
import { KIND, STUFF } from './luna-paint';
import { clothUV, TOP } from './leila-paint';
import { figureHand } from './figure-hands';

export interface LeilaFit { a: number; armX: number; pivY: number; upper: number; fore: number; hand: number; hipX: number; kneeX: number; footX: number; hipY: number; kneeY: number; ankleY: number; ankleZ: number; chinY: number }
export interface LeilaTones { skin: number; sage: number; cream: number; belt: number; bag: number; shoe: number; gold: number; pearl: number; nails: number }
export const HAND_GROW = 0.84;
type UV = (p: V3) => [number, number];
const F = { base: 0, u: 1 }, G = (v: number, s: number) => Math.exp(-((v / s) ** 2)), TAU = Math.PI * 2, AX = (p: V3): V3 => [0, p[1], 0], pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), stuff = (k: number) => (): [number, number] => [KIND.plain + 0.5, k];
type V = [number, number, number]; const unit = (d: number[]): V => { const l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l]; }, cross = (a: number[], b: number[]): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const near = (L: V3[]) => (p: V3) => { let b = L[0], k = 1e9; for (const q of L) { const g = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (g < k) { k = g; b = q; } } return b; };
/** a cord or a strap along a line: `a` its half width along `flat`'s side, `b` its half thickness */
function cord(M: MeshBuild, L: V3[], a: number, b: number, m: number, o: Omit<SurfO, 'wrapJ' | 'about'>, out?: (p: V3) => number[], closed = false, e = 1) {
  const n = L.length; put(M, F, L.map((p, i) => { const q = L[closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)], r = L[closed ? (i - 1 + n - 1) % (n - 1) : Math.max(0, i - 1)], d = unit([q[0] - r[0], q[1] - r[1], q[2] - r[2]]), w0 = out ? out(p) : Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], s = unit(cross(d, w0)), w = cross(s, d); return Array.from({ length: m + 1 }, (_, j): V3 => { const t = ((j % m) / m) * TAU + (e < 1 ? Math.PI / m : 0), c = pw(Math.cos(t), e) * a, k = pw(Math.sin(t), e) * b; return [p[0] + s[0] * c + w[0] * k, p[1] + s[1] * c + w[1] * k, p[2] + s[2] * c + w[2] * k]; }); }), { ...o, wrapJ: true, wrap: closed, about: near(L) });
}
const rounded = (w: number, h: number, r: number, n: number, at0: (x: number, y: number) => V3): V3[] => Array.from({ length: n * 4 + 1 }, (_, i) => { const k = (i % (n * 4)) / n, c = Math.floor(k), t = (c + (k - c) * (n / (n - 1 || 1))) * (Math.PI / 2), sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1; return at0(sx * (w - r) + Math.cos(t) * r, sy * (h - r) + Math.sin(t) * r); });

// ---- the torso: y; half its width; its front; its back
const TORSO = [[1.04, 0.102, 0.089, -0.079], [1.065, 0.0965, 0.0865, -0.0745], [1.09, 0.0935, 0.084, -0.071], [1.12, 0.0945, 0.084, -0.07], [1.16, 0.1005, 0.086, -0.073], [1.2, 0.109, 0.089, -0.078], [1.24, 0.1165, 0.089, -0.084], [1.28, 0.1225, 0.082, -0.088], [1.31, 0.1255, 0.071, -0.088], [1.335, 0.124, 0.06, -0.084], [1.352, 0.115, 0.052, -0.077], [1.365, 0.098, 0.0465, -0.069], [1.378, 0.074, 0.042, -0.06], [1.392, 0.053, 0.038, -0.051], [1.41, 0.0405, 0.036, -0.043], [1.435, 0.0365, 0.037, -0.039], [1.47, 0.036, 0.041, -0.038], [1.51, 0.036, 0.044, -0.038]];
const P_T = 2.25, HEM = 1.066;
export function torsoAt(q: number, y: number, o = 0): V3 {
  const w = at(TORSO, y, 1) + o, c = Math.cos(q), x = pw(Math.sin(q), 2 / P_T) * w; let z = pw(c, 2 / P_T) * (c > 0 ? at(TORSO, y, 2) + o : o - at(TORSO, y, 3));
  if (c > 0) z += c ** 0.5 * 0.032 * (G(Math.abs(x) - 0.047, 0.04) + 0.5 * G(x, 0.032)) * G(y - 1.238, y > 1.238 ? 0.052 : 0.05);
  else z -= 0.005 * G(Math.abs(x) - 0.052, 0.032) * G(y - 1.28, 0.05) - 0.007 * G(x, 0.016) * smooth(1.07, 1.14, y) * smooth(1.35, 1.29, y);
  return [x, y, z];
}
/** the square neck: level in front, straight up beside it to the shoulders, a shallow scoop behind */
const neckline = (q: number) => { const c = Math.cos(q), s = Math.abs(Math.sin(q)); return c > 0 ? lerp(1.293 - 0.004 * (1 - s), 1.3655, smooth(0.6, 0.74, s)) : lerp(1.338, 1.3655, smooth(0.35, 0.8, s)); };
/** round her: closer together where the neck turns its corners */
const round = (n: number) => span(0, 1, n).map((u) => { const q = u * TAU; return q - 0.17 * Math.sin(4 * q) * smooth(0.2, 0.5, Math.cos(q)); });

function torso(M: MeshBuild, lod: Lod, t: LeilaTones) {
  const n = [60, 28, 12][lod], qs = round(n), m = [22, 13, 5][lod], skin = rgb(t.skin), uv: UV = (p) => clothUV.top(Math.abs(Math.atan2(p[0], p[2])) / Math.PI, p[1] - HEM), sage = rgb(t.sage);
  const shade = (q: number, p: V3) => 1 - 0.2 * smooth(0.6, 1, Math.abs(Math.sin(q))) * smooth(1.15, 1.22, p[1]) * smooth(1.33, 1.28, p[1]) - 0.07 * G(p[1] - 1.17, 0.02) * Math.max(0, Math.cos(q)) - 0.12 * smooth(1.085, HEM, p[1]);
  const mix = (p: V3): [number, number] | null => (p[1] < 1.17 ? [B.hips, smooth(1.17, 1.05, p[1])] : null);
  put(M, F, qs.map((q) => [torsoAt(q, HEM - 0.004, -0.002), ...Array.from({ length: m + 1 }, (_, j) => { const y = lerp(HEM, neckline(q), j / m); return torsoAt(q, y, 0.003 - 0.002 * smooth(1.08, HEM, y)); })]), { bone: B.chest, wrap: true, about: AX, rough: 0.9, mix, uv: () => uv, color: (i, j, p) => mulc([1, 1, 1], j ? shade(qs[i], p) : 0.5) });
  // its scalloped edge: a soft roll and a row of small round points over the skin
  if (lod < 2) { const k = lod ? 68 : 288, w = round(k), sc = (i: number) => (lod ? 0.003 : 0.0008 + 0.0046 * Math.abs(Math.sin((i / 6) * Math.PI)) ** 0.7);
    put(M, F, w.map((q, i) => { const y = neckline(q), s = Math.abs(Math.sin(q)), side = Math.cos(q) > 0 ? smooth(0.58, 0.64, s) * smooth(0.78, 0.72, s) : 0, e = sc(i), P = (d: number, o: number): V3 => { const p = torsoAt(q, y + d * (1 - side), o); return [p[0] - Math.sign(p[0]) * d * side, p[1], p[2]]; }; return [P(-0.0055, 0.0028), P(-0.004, 0.0052), P(-0.0005, 0.0055), P(e * 0.6, 0.0044), P(e, 0.0022)]; }), { bone: B.chest, wrap: true, about: AX, rough: 0.9, color: (_i, j) => mulc(sage, [0.7, 0.95, 1.08, 1, 0.86][j]) }); }
  // the skin above it: collar bones, the slope of the shoulders, the slim neck up into the head
  const up = [16, 9, 4][lod];
  put(M, F, qs.map((q) => { const y0 = neckline(q) - 0.014; return Array.from({ length: up + 1 }, (_, j) => { const p = torsoAt(q, lerp(y0, 1.505, (j / up) ** 1.15), j < 1 ? -0.003 : 0), x = Math.abs(p[0]), f = Math.max(0, Math.cos(q)); return [p[0], p[1], p[2] + f * (0.0035 * G(p[1] - 1.362 - 0.09 * Math.max(0, x - 0.025), 0.0055) * smooth(0.01, 0.028, x) - 0.0035 * G(x, 0.01) * G(p[1] - 1.37, 0.011) + 0.0015 * G(x - 0.019 - (p[1] - 1.38) * 0.2, 0.007) * smooth(1.37, 1.39, p[1]))] as V3; }); }), { bone: B.chest, wrap: true, about: AX, soft: 1, rough: 0.6,
    mix: (p) => (p[1] < 1.36 ? null : p[1] < 1.41 ? [B.neck, smooth(1.36, 1.41, p[1])] : [B.head, smooth(1.41, 1.465, p[1])]), color: (_i, _j, p) => mulc(skin, 1 - 0.2 * smooth(1.4, 1.46, p[1]) - 0.06 * G(p[0], 0.008) * smooth(1.33, 1.295, p[1])) });
  // the pearl buttons down the front
  if (lod < 2) for (const y of [1.278, 1.24, 1.198, 1.155, 1.112]) { const c = torsoAt(0, y, 0.0045), r = 0.0062, a = lod ? 6 : 12, k = lod ? 3 : 5; put(M, F, span(0, 1, a).map((u) => span(0, 1, k).map((v): V3 => { const h = v * Math.PI * 0.55, s = Math.sin(h) * r; return [c[0] + Math.cos(u * TAU) * s, c[1] + Math.sin(u * TAU) * s, c[2] + (Math.cos(h) * 0.72 + 0.05) * r]; })), { bone: B.chest, mix, wrap: true, faces: [0, 0, 1], rough: 0.35, uvij: stuff(STUFF.pearl), color: () => rgb(t.pearl) }); }
  // the fine gold chain, from the back of the neck down to its small round pendant
  if (!lod) { const L = span(-1, 1, 36).map((u): V3 => { const s = Math.abs(u), q = Math.sign(u) * lerp(0, 2.2, s ** 0.85), y = lerp(1.337, 1.394, Math.min(1, Math.abs(q) / 1.5) ** 0.85); return torsoAt(q, y, 0.0016); }); cord(M, L, 0.00095, 0.00095, 5, { bone: B.chest, rough: 0.3, uvij: stuff(STUFF.gold), color: () => rgb(t.gold) });
    const c = torsoAt(0, 1.331, 0.003); put(M, F, span(0, 1, 16).map((u) => [[0, 0.0016], [0.0064, 0.0014], [0.0074, 0.0006], [0.0074, -0.0012]].map(([r, z]): V3 => [c[0] + Math.cos(u * TAU) * r, c[1] + Math.sin(u * TAU) * r - 0.002, c[2] + z])), { bone: B.chest, wrap: true, about: [c[0], c[1] - 0.002, c[2] - 0.01], rough: 0.3, uvij: stuff(STUFF.gold), color: () => [1, 0.7, 0.26] }); }
}

// ------------------------------------------------------------------------------------------------ the arms
interface Sec { c: V3; u: V3; w: V3; a: number; b: number; p?: number }
const tube = (M: MeshBuild, S: Sec[], m: number, o: Omit<SurfO, 'wrapJ'>) =>
  put(M, F, S.map((s) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = ((j % m) / m) * TAU, e = 2 / (s.p ?? 2.1), x = pw(Math.cos(q), e) * s.a, z = pw(Math.sin(q), e) * s.b; return [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; })), { ...o, wrapJ: true });
/** the arm: how far down it from the shoulder's joint (m); half its width; its depth */
const ARM = [[-0.045, 0.013, 0.015], [-0.039, 0.029, 0.033], [-0.026, 0.0365, 0.042], [-0.006, 0.0385, 0.0445], [0.03, 0.039, 0.045], [0.08, 0.0365, 0.042], [0.14, 0.0335, 0.038], [0.2, 0.0315, 0.035], [0.235, 0.031, 0.034], [0.27, 0.0318, 0.0345], [0.31, 0.0305, 0.033], [0.36, 0.0265, 0.0295], [0.4, 0.0225, 0.0265], [0.435, 0.0212, 0.026], [0.465, 0.0215, 0.027]];
const CUFF = 0.108;
interface ArmAt { P(t: number, o: number, z: number): V3; N: V3; W: V3; sd: number }
function arm(M: MeshBuild, y: LeilaFit, lod: Lod, t: LeilaTones, sd: number, hands: (sd: number) => number) {
  const L = sd > 0, sn = Math.sin(y.a), cs = Math.cos(y.a), D: V3 = [sd * sn, -cs, 0], N: V3 = [sd * cs, sn, 0], W: V3 = [0, 0, 1], wr = y.upper + y.fore, el = y.upper, m = [22, 12, 7][lod], skin = rgb(t.skin), sage = rgb(t.sage);
  const A: ArmAt = { sd, N, W, P: (v, o, z) => [sd * y.armX + D[0] * v + N[0] * o, y.pivY + D[1] * v + N[1] * o, z] }, b = { arm: L ? B.armL : B.armR, fore: L ? B.foreL : B.foreR };
  const tOf = (p: V3) => (p[0] - sd * y.armX) * D[0] + (p[1] - y.pivY) * D[1], sec = (v: number, k = 0): Sec => ({ c: A.P(v, -0.022 * (1 - smooth(-0.045, 0.085, v)), 0.003 * G(v - 0.3, 0.08) - 0.008), u: N, w: W, a: at(ARM, v, 1) + k, b: at(ARM, v, 2) + k });
  const mix = (p: V3): [number, number] | null => { const v = tOf(p); return v < 0.06 ? [B.chest, 0.72 * (1 - smooth(-0.03, 0.05, v))] : [b.fore, smooth(el - 0.04, el + 0.034, v)]; }, about = (p: V3) => A.P(Math.max(0, tOf(p)), 0, 0);
  // the short sleeve, its ribs down it, and its scalloped hem
  const vs = [[-0.045, -0.042, -0.036, -0.027, -0.014, 0.004, 0.024, 0.046, 0.068, 0.088, 0.1, CUFF], [-0.045, -0.038, -0.02, 0.01, 0.05, 0.09, CUFF], [-0.044, -0.015, 0.05, CUFF]][lod], off = (v: number) => 0.0045 + 0.004 * G(v - 0.02, 0.04);
  const uvS: UV = (p) => { const v = tOf(p), c = A.P(v, 0, 0); return clothUV.top(0.5 + 0.32 * (Math.atan2(p[2], (p[0] - c[0]) * sd) / Math.PI), clamp(0.12 + v, 0.004, TOP - 0.004)); };
  tube(M, [...vs.map((v) => sec(v, off(v))), sec(CUFF - 0.004, 0.0008)], m, { bone: b.arm, mix, about, rough: 0.9, uv: () => uvS, color: (i, _j, p) => { const v = tOf(p); return mulc([1, 1, 1], (i >= vs.length ? 0.45 : 1) * (1 - 0.24 * smooth(-0.026, -0.044, v) - 0.14 * smooth(0, -0.03, (p[0] - A.P(v, 0, 0)[0]) * sd) * smooth(0.1, 0.02, v) - 0.14 * G(v - 0.096, 0.004))); } });
  if (lod < 2) { const k = lod ? 24 : 112, R: [number, number, number][] = [[-0.003, 0.0056, 0.9], [0.0005, 0.0066, 1.08], [0.6, 0.0056, 1], [1, 0.003, 0.84]]; put(M, F, span(0, 1, k).map((u, i) => { const q = u * TAU, sc = lod ? 0.003 : 0.0006 + 0.0048 * Math.abs(Math.sin((i / 7) * Math.PI)) ** 0.7; return R.map(([v, o]): V3 => { const s = sec(CUFF + (v > 0.5 ? v * sc : v), o), e = 2 / 2.1, x = pw(Math.cos(q), e) * s.a, z = pw(Math.sin(q), e) * s.b; return [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; }); }), { bone: b.arm, mix, wrap: true, about, rough: 0.9, color: (_i, j) => mulc(sage, R[j][2]) }); }
  // the bare arm, down to the hand
  const fs = [[0.09, 0.115, 0.14, 0.165, 0.19, 0.212, 0.232, 0.252, 0.275, 0.3, 0.325, 0.35, 0.375, 0.4, 0.42], [0.09, 0.14, 0.19, 0.235, 0.28, 0.33, 0.38, 0.42], [0.09, 0.235, 0.32, 0.425]][lod];
  tube(M, fs.map((v) => sec(v)), m, { bone: b.arm, mix, about, soft: 1, rough: 0.6, color: (_i, _j, p) => mulc(skin, 1 - 0.28 * smooth(0.124, 0.106, tOf(p))) });
  figureHand(M, A, { id: 'leila-farahani', lod, wr, grow: HAND_GROW, hand: L ? B.handL : B.handR, first: hands(sd), fore: b.fore, skin: t.skin, nail: t.nails, tone: 1, soft: 1, rough: 0.6, wrist: (v) => { const s = sec(Math.min(v, 0.46)); return { a: s.a, b: s.b, o: 0, z: -0.008, p: 2.1 }; } });
}

// ------------------------------------------------------------------------------------------------ the trousers
/** a leg of them: y; half its width; half its depth; forward */
const LEG = [[0.13, 0.049, 0.06, -0.008], [0.2, 0.0495, 0.0605, -0.008], [0.3, 0.053, 0.0645, -0.01], [0.4, 0.057, 0.069, -0.009], [0.5, 0.0605, 0.073, -0.004], [0.6, 0.067, 0.08, -0.001], [0.7, 0.0745, 0.0875, -0.003], [0.8, 0.0805, 0.0945, -0.008], [0.88, 0.083, 0.098, -0.01]];
const HIPS = [[0.8, 0.171, 0.095, -0.121], [0.87, 0.171, 0.1, -0.115], [0.92, 0.166, 0.103, -0.12], [0.96, 0.152, 0.102, -0.115], [1, 0.13, 0.097, -0.099], [1.03, 0.1125, 0.0925, -0.0865], [1.055, 0.1035, 0.0905, -0.0815], [1.085, 0.1, 0.0895, -0.0795]];
export const CROTCH = 0.85; const LEGS = 0.137, WAIST = 1.079, P_H = 2.2;
const legX = (y: LeilaFit, v: number) => (v > y.kneeY ? lerp(y.kneeX, y.hipX, clamp((v - y.kneeY) / (y.hipY - y.kneeY))) : lerp(y.footX, y.kneeX, clamp((v - y.ankleY) / (y.kneeY - y.ankleY))));
const hip = (q: number, v: number, o = 0): V3 => { const c = Math.cos(q), x = pw(Math.sin(q), 2 / P_H) * (at(HIPS, v, 1) + o), X = Math.abs(x); let z = pw(c, 2 / P_H) * (c > 0 ? at(HIPS, v, 2) + o : o - at(HIPS, v, 3)); if (c < 0) z -= -c * (0.014 * G(X - 0.066, 0.042) - 0.013 * G(X, 0.018)) * G(v - 0.918, 0.045); if (c > 0) z -= 0.01 * smooth(0.915, 0.857, v) * G(X, 0.04); return [x, v, z]; };
function trousers(M: MeshBuild, y: LeilaFit, lod: Lod, t: LeilaTones): [number, number] {
  const v0 = M.verts, m = [40, 24, 10][lod], cream = rgb(t.cream);
  const cut = (sd: number, v: number, u: number, k = 0): V3 => {
    // (round one leg from the middle of her front, out and back again; above the crotch it opens into the half of her hips. The crease stands a little, front and back)
    const q = Math.PI - u * TAU, c = Math.cos(q), e = 2 / (c < 0 ? lerp(2.12, 6, smooth(0, 0.35, -c) * smooth(0.72, CROTCH, v)) : 2.12), s = Math.sin(q), a = at(LEG, v, 1) + k, b = at(LEG, v, 2) + k, X = legX(y, v), join = smooth(CROTCH - 0.035, CROTCH, v), aa = c < 0 ? lerp(a, Math.max(a, X), join) : a, fd = lod ? 0 : 0.011 * Math.sin(v * 130 + 2.2 * Math.sin(q)) * Math.max(0, -c * 0.7 + 0.3) * G(v - 0.845, 0.03) + 0.006 * Math.sin(v * 90 + 3 * c) * G(v - y.kneeY, 0.06), cr = 0.0055 * (G(u - 0.25, 0.028) + 0.7 * G(u - 0.75, 0.028)) * smooth(0.86, 0.78, v), lx = X + pw(c, e) * aa * (1 + fd), lz = at(LEG, v, 3) + pw(s, e) * b * (1 + fd) + Math.sign(s) * cr; if (v <= CROTCH) return [sd * Math.max(0.0015, lx), v, lz];
    // (above it each point lies on the hips where it stands, so the two shapes meet without a fold; only the crotch itself turns quickly)
    const x = lerp(lx, Math.abs(hip(u * Math.PI, v, k)[0]), smooth(CROTCH, 0.955, v)), q1 = Math.asin(clamp(x / (at(HIPS, v, 1) + k)) ** (P_H / 2)), edge = Math.abs(Math.sin(u * Math.PI)), t1 = Math.min(1, (v - CROTCH) / lerp(0.02, 0.1, smooth(0.1, 0.9, edge))), g = lerp(Math.sqrt(1 - (1 - t1) ** 2), smooth(0, 1, t1), smooth(0.05, 0.6, edge));
    return [sd * x, v, lerp(lz, hip(u > 0.5 ? Math.PI - q1 : q1, v, k)[2], g)];
  };
  const up = [[LEGS, 0.142, 0.17, 0.21, 0.26, 0.31, 0.36, 0.41, 0.45, 0.48, 0.51, 0.54, 0.58, 0.63, 0.68, 0.73, 0.77, 0.8, 0.82, 0.836, CROTCH, 0.853, 0.858, 0.865, 0.874, 0.885, 0.898, 0.912, 0.928, 0.946, 0.964, 0.982, 1.0, 1.018, 1.033, 1.04, 1.06, WAIST], [LEGS, 0.2, 0.3, 0.4, 0.46, 0.51, 0.57, 0.66, 0.74, 0.8, 0.83, CROTCH, 0.86, 0.876, 0.9, 0.93, 0.965, 1.0, 1.033, WAIST], [LEGS, 0.32, 0.5, 0.68, 0.8, CROTCH, 0.9, 0.96, 1.02, WAIST]][lod];
  const frontUV: UV = (p) => clothUV.front(p[0], p[1]), backUV: UV = (p) => clothUV.back(p[0], p[1]), plain: UV = (p) => clothUV.front(0.03 + 0.02 * Math.abs(Math.sin(p[2] * 9)), 0.84 + 0.02 * Math.abs(Math.sin(p[1] * 7)));
  for (const sd of [1, -1]) {
    const P = up.map((v) => Array.from({ length: m + 1 }, (_, j) => cut(sd, v, j / m)));
    put(M, F, P, { bone: B.hips, about: (p) => [sd * lerp(legX(y, p[1]), 0.03, smooth(0.86, 0.93, p[1])), p[1], 0], rough: 0.88, uv: (i, j) => (up[i] < 0.799 ? plain : (j + 0.5) / m < 0.5 ? frontUV : backUV), color: (_i, j, p) => { const u = j / m, low = smooth(0.8, 0.74, p[1]); return mulc([1, 1, 1], (1 - 0.1 * G(p[0], 0.012) * smooth(0.9, 0.855, p[1])) * (1 - low * (0.13 * (Math.abs(u - 0.25) < 0.4 / m ? 1 : 0) + 0.1 * (Math.abs(u - 0.75) < 0.4 / m ? 1 : 0))) * (1 - 0.1 * smooth(0.08, 0, Math.min(u, 1 - u)) * smooth(0.4, 0.8, p[1])) * (p[1] < LEGS + 0.001 ? 0.86 : 1)); } });
    // (the hem's inside)
    if (lod < 2) put(M, F, [[LEGS, 0], [LEGS + 0.0005, -0.004], [LEGS + 0.03, -0.006]].map(([v, k]) => Array.from({ length: m + 1 }, (_, j) => cut(sd, v, j / m, k))), { bone: B.hips, wrapJ: true, about: (p) => [p[0] * 2 - sd * legX(y, p[1]), p[1], p[2] * 2], rough: 0.9, color: (i) => mulc(cream, i ? 0.4 : 0.8) });
  }
  return [v0, M.verts];
}
/** the belt, its loops and its brass buckle */
function belt(M: MeshBuild, lod: Lod, t: LeilaTones) {
  const n = [48, 24, 10][lod], c = rgb(t.belt), Y = 1.0555, h = 0.0125, z = (x: number, y: number, o: number) => { const q = Math.asin(clamp((Math.abs(x) / at(HIPS, y, 1)) ** (P_H / 2), 0, 1)); return hip(q, y, o)[2]; };
  put(M, F, span(0, TAU, n).map((q) => (lod === 2 ? [[-h, 0.011], [h, 0.011]] : [[-h, 0], [-h, 0.003], [-h + 0.0022, 0.0045], [h - 0.0022, 0.0045], [h, 0.003], [h, 0]]).map(([d, o]) => hip(q, Y + d, o))), { bone: B.hips, wrap: true, about: AX, rough: 0.55, color: (_i, j) => mulc(c, lod === 2 ? 1 : [0.5, 0.75, 1.05, 1, 0.75, 0.5][j]) });
  if (lod === 2) return;
  const gold = { bone: B.hips, rough: 0.3, uvij: stuff(STUFF.gold), color: () => rgb(t.gold) };
  cord(M, rounded(0.0175, 0.0145, 0.005, lod ? 3 : 6, (x, yy) => [x, Y + yy, z(x, Y, 0.007)]), 0.0022, 0.0022, lod ? 4 : 6, gold, () => [0, 0, 1], true);
  if (!lod) cord(M, span(-0.017, 0.004, 4).map((x): V3 => [x, Y, z(x, Y, 0.0078)]), 0.0013, 0.0013, 5, gold);
  if (!lod) for (const x of [0.056, -0.056]) put(M, F, [-0.0056, -0.0048, 0.0048, 0.0056].map((dx, i) => [Y - 0.019, Y - 0.017, Y - 0.006, Y + 0.008, Y + 0.02].map((yy, j): V3 => [x + dx, yy, z(x + dx, yy, i % 3 && j ? 0.0072 : 0)])), { bone: B.hips, faces: [0, 0, 1], rough: 0.88, color: (i) => mulc(rgb(t.cream), i % 3 ? 1 : 0.75) });
  if (!lod) for (const x of [0, 0.07, -0.07]) { const zb = (yy: number, o: number) => hip(Math.PI - Math.asin(clamp((Math.abs(x) / at(HIPS, yy, 1)) ** (P_H / 2), 0, 1)), yy, o)[2]; put(M, F, [-0.0056, -0.0048, 0.0048, 0.0056].map((dx, i) => [Y - 0.019, Y - 0.017, Y - 0.006, Y + 0.008, Y + 0.02].map((yy, j): V3 => [x + dx, yy, zb(yy, i % 3 && j ? 0.0072 : 0)])), { bone: B.hips, faces: [0, 0, -1], rough: 0.88, color: (i) => mulc(rgb(t.cream), i % 3 ? 1 : 0.75) }); }
}

// ------------------------------------------------------------------------------------------------ the pump, on the foot's bone
const SOLE = [[-0.052, 0.001], [-0.049, 0.016], [-0.04, 0.026], [-0.02, 0.0325], [0.01, 0.034], [0.05, 0.0355], [0.09, 0.0425], [0.12, 0.0445], [0.15, 0.0415], [0.172, 0.033], [0.186, 0.021], [0.193, 0.009], [0.195, 0.001]];
function shoe(M: MeshBuild, y: LeilaFit, lod: Lod, t: LeilaTones, sd: number) {
  const bone = sd > 0 ? B.footL : B.footR, c = rgb(t.shoe), skin = rgb(t.skin), n = [36, 18, 8][lod], ta = 9 * Math.PI / 180, z0 = y.ankleZ, x0 = sd * y.footX;
  const X = (x: number, h: number, z: number): V3 => [x0 + sd * (x * Math.cos(ta) + z * Math.sin(ta)), h, z0 + z * Math.cos(ta) - x * Math.sin(ta)], lift = (z: number) => 0.004 + 0.042 * smooth(0.085, -0.02, z) + 0.004 * smooth(0.14, 0.195, z);
  const out = (i: number, k = 0): [number, number] => { const q = (i / n) * TAU, s = Math.cos(q), z = 0.0715 + (0.1235 + k) * pw(s, 0.88), e = Math.sin(q); return [(Math.abs(e) < 0.01 ? 0 : Math.sign(e) * (at(SOLE, clamp(z, -0.052, 0.195), 1) + k)) - 0.004 * smooth(0.06, 0.19, z), z]; };
  const about = (p: V3): V3 => { const q = X(0, 0, clamp(p[2] - z0, -0.02, 0.14)); return [q[0], Math.min(p[1], lift(p[2] - z0) + 0.02), q[2]]; };
  // where the shoe opens: high at the heel, low along the sides, a round cut over the toes
  const rim = (i: number): V3 => { const q = (i / n) * TAU, f = Math.cos(q), z = 0.0365 + 0.0855 * f, [ex] = out(i); return [Math.sin(q) * lerp(0.0265, 0.034, smooth(0, 0.8, f)) * (Math.abs(ex) > 0 ? 1 : 0), lift(z) + lerp(0.034, 0.052, smooth(-0.2, -1, f)) + 0.002 * smooth(0.6, 1, f), z]; };
  const vs = [[0, 0.12, 0.28, 0.46, 0.64, 0.82, 0.94, 1], [0, 0.3, 0.7, 1], [0, 0.5, 1]][lod];
  put(M, F, Array.from({ length: n + 1 }, (_, i) => { const [ex, ez] = out(i, -0.0015), r = rim(i), f = smooth(0.06, 0.18, ez), a: V3 = [ex, lift(ez) + 0.003, ez], b: V3 = [ex * 1.06, lift(ez) + lerp(0.03, 0.036, f), lerp(ez * 1.02 - 0.001, ez * 1.0, f)]; return [...vs.map((v) => { const q = 1 - v; return [0, 1, 2].map((d) => q * q * a[d] + 2 * q * v * b[d] + v * v * r[d]) as V3; }), [r[0] * 0.95, r[1] - 0.006, r[2] * 0.985 + 0.0005] as V3].map((p) => X(...p)); }), { bone, wrap: true, about, rough: 0.42, color: (_i, j) => mulc(c, j >= vs.length ? 0.5 : vs[j] > 0.9 ? 1.25 : 1) });
  // the sole's edge and its underside
  put(M, F, Array.from({ length: n + 1 }, (_, i) => { const [x, z] = out(i, 0.0008), l = lift(z); return [X(x, l + 0.0035, z), X(x, l - 0.0035, z), X(0, l - 0.0035, clamp(z, -0.03, 0.16))]; }), { bone, wrap: true, about, rough: 0.6, color: (_i, j) => mulc(c, [0.8, 0.7, 0.5][j]) });
  // the block heel
  const hn = [14, 8, 6][lod], heel = (q: number, k: number): [number, number] => { const s = Math.cos(q), e = Math.sin(q); return [pw(e, 0.6) * (0.0285 - k), -0.0245 + (s < 0 ? pw(s, 0.75) * (0.0265 - k) : pw(s, 0.4) * (0.0225 - k))]; };
  put(M, F, span(0, TAU, hn).map((q) => [[0.05, 0], [0.006, 0.0025], [0, 0.0032]].map(([h, k]) => { const [x, z] = heel(q, k); return X(x, h, z); })), { bone, wrap: true, about: (p) => { const q = X(0, 0, -0.0245); return [q[0], p[1], q[2]]; }, rough: 0.5, color: (_i, j) => mulc(c, [0.85, 0.95, 0.6][j]) });
  // the foot: from inside the opening up over the instep to the ankle and into the trouser leg
  const as = [[0, 0.16, 0.34, 0.54, 0.76, 1], [0, 0.34, 0.68, 1], [0, 0.5, 1]][lod], L: V3 = [sd * legX(y, 0.16), 0.16, 0];
  put(M, F, Array.from({ length: n + 1 }, (_, i) => { const q = (i / n) * TAU, r = rim(i), a = X(r[0] * 0.97, r[1] - 0.004, r[2] - 0.0015), f = Math.max(0, Math.cos(q)), e: V3 = [L[0] + sd * Math.sin(q) * 0.0275, 0.165, -0.008 + Math.cos(q) * 0.033]; const b: V3 = [lerp(a[0], e[0], 0.55), lerp(a[1] + 0.016, 0.098, f), lerp(e[2] * 0.95, lerp(a[2], e[2], 0.72), f)]; return as.map((v) => { const k = 1 - v; return [0, 1, 2].map((d) => k * k * a[d] + 2 * k * v * b[d] + v * v * e[d]) as V3; }); }), { bone, wrap: true, about: (p) => [lerp(x0, L[0], clamp(p[1] / 0.15)), Math.min(p[1] - 0.004, 0.09), lerp(0.03, -0.008, clamp((p[1] - 0.04) / 0.06))], soft: 1, rough: 0.6, mix: (p) => (p[1] > y.ankleY - 0.01 ? [sd > 0 ? B.shinL : B.shinR, smooth(y.ankleY - 0.01, y.ankleY + 0.035, p[1])] : null), color: (_i, _j, p) => mulc(skin, 1 - 0.3 * smooth(0.12, 0.145, p[1])) });
}

// ------------------------------------------------------------------------------------------------ the bag on its strap
function bag(M: MeshBuild, lod: Lod, t: LeilaTones) {
  const c = rgb(t.bag), C: V3 = [-0.193, 0.893, -0.088], hh = 0.08, w = 0.074, bx = (dx: number, dy: number, dz: number): V3 => [C[0] + dx + dy * 0.1, C[1] + dy, C[2] + dz], n = [36, 18, 8][lod];
  // its body: a soft pouch, narrower at the top, round at the bottom corners
  const outl = (q: number, k: number): [number, number] => { const s = Math.sin(q), e = Math.cos(q), zz = pw(e, 0.62) * w * k, yy = pw(s, s < 0 ? 0.7 : 0.5) * hh * k; return [zz * lerp(1, 0.8, smooth(-0.02, 0.08, yy)), yy]; }, body = (tones: number) => (_i: number, j: number) => mulc(c, tones * [0.9, 0.96, 1, 0.86, 1, 0.96, 0.9][Math.min(6, j)]);
  const R = lod === 2 ? [[-0.9, 0.7], [-0.7, 1], [0.7, 1], [0.9, 0.7]] : [[-1, 0.55], [-0.95, 0.84], [-0.72, 0.99], [0, 1.01], [0.72, 0.99], [0.95, 0.84], [1, 0.55]], th = 0.027;
  put(M, F, span(0, TAU, n).map((q) => [bx(R[0][0] * th, 0, 0), ...R.map(([x, k]) => { const [z, yy] = outl(q, k); return bx(x * th, yy, z); }), bx(R[R.length - 1][0] * th, 0, 0)]), { bone: B.hips, wrap: true, about: C, rough: 0.62, color: (i, j) => body(1)(i, clamp(j - 1, 0, 6)) });
  if (lod < 2) {
    // the flap over its outer side, a little proud, its edge stitched
    const fn = lod ? 12 : 24, fl = (q: number, k: number): [number, number] => { const s = Math.sin(q), e = Math.cos(q), yy = s > 0 ? pw(s, 0.5) * hh * 1.01 * k : pw(s, 0.62) * 0.03 * k; return [pw(e, 0.55) * w * 0.97 * k * lerp(1, 0.8, smooth(-0.02, 0.08, yy)), yy]; };
    put(M, F, span(0, TAU, fn).map((q) => [[-1.2, 0], [-1.18, 0.5], [-1.16, 0.86], [-1.13, 0.93], [-1.13, 0.96], [-1.06, 1.02], [-0.7, 1.03]].map(([x, k]) => { const [z, yy] = fl(q, k); return bx(x * th * lerp(1, 0.86, smooth(0.045, 0.08, yy)), yy + 0.012 * (1 - k), z); })), { bone: B.hips, wrap: true, about: C, rough: 0.6, color: (_i, j) => mulc(c, [1.08, 1.08, 1.04, 0.78, 1.04, 0.92, 0.6][j]) });
  }
  // the strap: from the bag's front end up over her shoulder and down behind to its back end
  const S: V3[] = [bx(0.004, 0.07, 0.052), [-0.168, 1.03, -0.03], [-0.146, 1.12, 0.018], [-0.124, 1.2, 0.05], [-0.113, 1.27, 0.066], [-0.108, 1.325, 0.054], [-0.107, 1.362, 0.022], [-0.108, 1.374, -0.018], [-0.11, 1.36, -0.058], [-0.114, 1.32, -0.09], [-0.126, 1.24, -0.108], [-0.15, 1.12, -0.13], [-0.172, 1.03, -0.15], bx(0.004, 0.07, -0.052)];
  const cr = (u: number): V3 => { const i = Math.min(S.length - 2, Math.floor(u)), k = u - i, p = (j: number) => S[clamp(j, 0, S.length - 1)]; return [0, 1, 2].map((d) => { const a = p(i - 1)[d], q = p(i)[d], r = p(i + 1)[d], z = p(i + 2)[d]; return 0.5 * (2 * q + (r - a) * k + (2 * a - 5 * q + 4 * r - z) * k * k + (3 * q - a - 3 * r + z) * k * k * k); }) as V3; };
  const L = span(0, S.length - 1, [44, 20, 9][lod]).map(cr), hang = (p: V3): [number, number] | null => [B.chest, smooth(0.98, 1.16, p[1])];
  cord(M, L, 0.0118, 0.0021, lod ? 4 : 8, { bone: B.hips, mix: hang, rough: 0.6, color: (_i, j) => mulc(c, lod ? 1 : [0.72, 0.98, 1.02, 0.98][j % 4]) }, (p) => (p[1] > 1.3 ? [0, (p[1] - 1.3) * 12, p[2] > -0.018 ? 1 : -1] : p[1] > 1.1 ? [-0.3, 0, p[2] > -0.018 ? 1 : -1] : [-1, 0, 0.25 * (p[2] > -0.1 ? 1 : -1)]), false, 0.6);
  if (!lod) for (const u of [1.6, 11.4]) { const p = cr(u), g = cr(u + 0.05), d = unit([g[0] - p[0], g[1] - p[1], g[2] - p[2]]), o: V = [-1, 0, 0.1], s = unit(cross(d, o)), k = unit(cross(s, d)); cord(M, rounded(0.0148, 0.0125, 0.004, 5, (x, yy) => [p[0] + s[0] * x + d[0] * yy + k[0] * 0.003, p[1] + s[1] * x + d[1] * yy + k[1] * 0.003, p[2] + s[2] * x + d[2] * yy + k[2] * 0.003]), 0.0018, 0.0018, 6, { bone: B.hips, mix: hang, rough: 0.3, uvij: stuff(STUFF.gold), color: () => rgb(t.gold) }, () => k, true); }
}

/** all of her below the chin; the trousers' vertices (they follow both legs) and the shoes' (their fronts bend with the toes) */
export function leilaBody(M: MeshBuild, y: LeilaFit, lod: Lod, t: LeilaTones, hands: (sd: number) => number) {
  torso(M, lod, t); const hips = trousers(M, y, lod, t); belt(M, lod, t); bag(M, lod, t); for (const sd of [1, -1]) arm(M, y, lod, t, sd, hands);
  const s0 = M.verts; for (const sd of [1, -1]) shoe(M, y, lod, t, sd); return { hips, shoes: [s0, M.verts] as [number, number] };
}
