// The body under Chad's sculpted head (owner, 2026-12-21: "Keep him realistic, I want him to stand out"): his black suit, white
// open collar, silver buttons and diamond watch of the third take, on a shaped figure instead of blocks, so that head, neck,
// collar, shoulders and hands are one man. The skeleton is the one every figure has, joint for joint: the same animations. The
// cloth bends over the elbows, the knees and the waist (two bones a vertex there) instead of opening at the seams.
// Metres, the figure's rest pose. One mesh with the head: one draw call.
import * as THREE from 'three';
import { B } from '../people/body';
import type { MeshBuild, V3 } from './geo';
import { surf, rowAt, ease, between } from './sculpt';
import { bangle, bandWatch, diamondWatch, fitBand, NEAR, ROOM } from './watch';
import { HANDS, type HandsId } from './real-hands';
import { buildOf, figureHand, handFrom, PAINT } from './figure-hands';

export interface BodyFit { H: number; a: number; armX: number; pivY: number; upper: number; fore: number; hand: number; legX: number; hipY: number; kneeY: number; ankleY: number; headBase: number; footLen: number }
export interface BodyTones { cloth: number; satin: number; edge: number; shirt: number; skin: number; buttons: number; shoe: number; square?: number; cuff: number; rough: number; watch?: { band: number; face: number; side: 'L' | 'R' }; /** the first of each hand's finger bones */ hands: (sd: number) => number }
type RGB = [number, number, number];
const rgb = (h: number): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mix = (a: RGB, b: RGB, f: number): RGB => [between(a[0], b[0], f), between(a[1], b[1], f), between(a[2], b[2], f)];
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const F = { base: 0, u: 1 };
const pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

/** the jacket: y, half its width, its front and its back, for a figure 1.88 m tall. From the neck it slopes down to the shoulders, which
 *  are the sleeves' own (2026-12-28: one surface with them, no seam and no step); a chest and a back, a narrow waist, open again over the hips */
const COAT = [[0.67, 0.247, 0.16, -0.176], [0.76, 0.233, 0.157, -0.172], [0.82, 0.214, 0.15, -0.153], [0.88, 0.199, 0.142, -0.133], [0.94, 0.19, 0.138, -0.121], [1, 0.193, 0.142, -0.124], [1.05, 0.203, 0.15, -0.138], [1.1, 0.222, 0.161, -0.158], [1.16, 0.246, 0.172, -0.182], [1.22, 0.264, 0.178, -0.196], [1.28, 0.278, 0.179, -0.2], [1.33, 0.287, 0.173, -0.196], [1.37, 0.289, 0.161, -0.188], [1.395, 0.281, 0.15, -0.177], [1.415, 0.265, 0.138, -0.164], [1.435, 0.24, 0.127, -0.149], [1.455, 0.204, 0.117, -0.134], [1.475, 0.164, 0.11, -0.12], [1.494, 0.126, 0.1, -0.106]];
const P_COAT = 2.35;
/** the sleeve: how far down it from the shoulder's joint; half its width; half its depth; how far in from the joints' line it hangs; forward */
const SLEEVE = [[-0.08, 0.083, 0.1, -0.106, 0], [0.02, 0.086, 0.103, -0.102, 0], [0.07, 0.09, 0.106, -0.09, 0.001], [0.12, 0.091, 0.107, -0.077, 0.002], [0.17, 0.0885, 0.102, -0.064, 0.002], [0.22, 0.085, 0.094, -0.052, 0], [0.262, 0.0825, 0.088, -0.039, -0.002], [0.285, 0.0815, 0.0865, -0.034, -0.002], [0.32, 0.0805, 0.0855, -0.027, -0.001], [0.36, 0.077, 0.082, -0.016, 0.001], [0.42, 0.065, 0.071, -0.003, 0.001], [0.45, 0.058, 0.066, 0, 0], [0.48, 0.053, 0.062, 0, 0], [0.53, 0.05, 0.059, 0, 0]];
/** where its round top begins, and how high that stands */
const CAP = [0.12, 0.15];
/** the arm the sleeve's table was drawn on (m, a man 1.88 m tall): from where its upper arm is its own, its elbow, its wrist. On arms of his own (spec.ts
 *  `frame`) it is drawn out between them: `to` a place down his arm in the table's measure and how fast that goes, `of` the other way */
const DRAWN = [0.1, 0.282, 0.5264];
const drawn = (y: Pick<BodyFit, 'upper' | 'fore'>, k: number) => {
  const [a, e0, w0] = DRAWN, e = y.upper / k, w = (y.upper + y.fore) / k, f1 = (e0 - a) / (e - a), f2 = (w0 - e0) / (w - e);
  return { to: (v: number): [number, number] => (v <= a ? [v, 1] : v <= e ? [a + (v - a) * f1, f1] : [e0 + (v - e) * f2, f2]), of: (t: number) => (t <= a ? t : t <= e0 ? a + (t - a) / f1 : e + (t - e0) / f2) };
};
/** wool: it takes the light softly and gives nothing back; the lapels' cloth is a little closer woven (2026-12-28; before, the suit shone) */
const WOOL = 0.94, FACING = 0.56;
/** a table read every 2 mm and rounded off, with its slope */
const curve = (T: number[][], c: number, y0: number, y1: number, r = 0.016) => { const n = Math.round((y1 - y0) / 0.002), v = Array.from({ length: n + 1 }, (_, i) => { let s = 0; for (let j = -4; j <= 4; j++) s += rowAt(T, y0 + i * 0.002 + (j / 4) * r, c) * (5 - Math.abs(j)); return s / 25; }); return (y: number): [number, number] => { const q = Math.max(0, Math.min(n - 1e-6, (y - y0) / 0.002)), i = Math.floor(q), d = v[i + 1] - v[i]; return [v[i] + d * (q - i), d / 0.002]; }; };
const CW = curve(COAT, 1, 0.65, 1.5, 0.018), CF = curve(COAT, 2, 0.65, 1.5), CB = curve(COAT, 3, 0.65, 1.5), SA = curve(SLEEVE, 1, -0.1, 0.56), SB = curve(SLEEVE, 2, -0.1, 0.56), SO = curve(SLEEVE, 3, -0.1, 0.56), SZ = curve(SLEEVE, 4, -0.1, 0.56);
type Near = { d: number; g: V3 };
/** how far a place is from the jacket's trunk and from the sleeve on its side, and which way out: both for a man 1.88 m tall */
const trunk = ([x, y, z]: V3): Near => {
  const [w, dw] = CW(y), [e, de] = z > 0 ? CF(y) : CB(y), A = Math.abs(x) / w, C = Math.abs(z / e), P = P_COAT, r = Math.max(1e-4, Math.pow(Math.pow(A, P) + Math.pow(C, P), 1 / P)), q = Math.pow(r, 1 - P), gx = (q * Math.pow(A, P - 1)) / w, gz = (q * Math.pow(C, P - 1)) / Math.abs(e), gy = -q * ((Math.pow(A, P) * dw) / w + (Math.pow(C, P) * de) / e), l = Math.max(1.2, Math.hypot(gx, gy, gz));
  return { d: (r - 1) / l, g: [(Math.sign(x) * gx) / l, gy / l, (Math.sign(z) * gz) / l] };
};
const sleeveAt = (p: V3, y: BodyFit, k: number): Near & { v: number } => {
  const sd = p[0] < 0 ? -1 : 1, sn = Math.sin(y.a), cs = Math.cos(y.a), X = sd * p[0] - y.armX / k, Y = p[1] - y.pivY / k, v = X * sn - Y * cs, n = X * cs + Y * sn, cap = v < CAP[0], [at, f] = drawn(y, k).to(v), ta = SA(at), tb = SB(at), to = SO(at), tz = SZ(at), a = ta[0], da = ta[1] * f, b = tb[0], db = tb[1] * f, o = to[0], od = to[1] * f, zc = tz[0], zd = tz[1] * f;
  const N = (n - o) / a, Z = (p[2] - zc) / b, V = cap ? (v - CAP[0]) / CAP[1] : 0, r = Math.max(1e-4, Math.hypot(N, Z, V)), gn = N / (a * r), gz = Z / (b * r), gv = V / (CAP[1] * r) - (N * (N * da + od) / a + Z * (Z * db + zd) / b) / r, l = Math.hypot(gn, gz, gv) || 1;
  return { d: (r - 1) / l, g: [(sd * (gn * cs + gv * sn)) / l, (gn * sn - gv * cs) / l, gz / l], v: at };
};
/** polished leather, not a mirror: at 0.2 the lots' lamps and the ground lay in them at night as in glass (2026-12-23) */
const SHOE_ROUGH = 0.46;

/** how much bigger his sculpted hands are on this body (2026-12-28: fuller, for its arms) */
export const SUIT_GROW = 1.2, SUIT_SNUG = -26;
/** his wrist against the one the sculpted hand came with (across the back's way, across the thumb's): as full as his hands (figure-hands.ts FULL) */
const WRIST = [1.2, 1.12];
/** half his wrist's section `tt` down an arm whose wrist's joint is at `wr`, for a hand `k` times the sculpted one */
const wristOf = (tt: number, wr: number, k: number): [number, number] => { const f = ease(wr - 0.085 * k, wr - 0.02 * k, tt); return [between(0.034, 0.0275, f) * k * WRIST[0], between(0.044, 0.0385, f) * k * WRIST[1]]; };

export function shapedBody(M: MeshBuild, y: BodyFit, lod: 0 | 1 | 2, t: BodyTones) {
  const k = y.H / 1.88, edge = mix(rgb(t.edge), [0.1, 0.098, 0.1], 0.6), cloth = mix(rgb(t.cloth), edge, 0.3), satin = mix(rgb(t.satin), edge, 0.4), white = rgb(t.shirt), skin = rgb(t.skin), near = lod === 0, far = lod === 2;
  const T = (yy: number, c: number) => (c === 1 ? CW : c === 2 ? CF : CB)(yy / k)[0] * k;
  /** the jacket, trunk and sleeves run into one another: softly over the shoulder, in a closer fold under the arm */
  const suit = (p: V3): Near => { const q: V3 = [p[0] / k, p[1] / k, p[2] / k], a = trunk(q); if (q[1] < 1.02 || Math.abs(q[0]) < 0.12) return { d: a.d * k, g: a.g }; const b = sleeveAt(q, y, k), r = between(0.016, 0.1, ease(1.27, 1.42, q[1])), h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b.d - a.d)) / r)); return { d: (between(b.d, a.d, h) - r * h * (1 - h)) * k, g: [0, 1, 2].map((i) => between(b.g[i], a.g[i], h)) as V3 }; };
  /** a place brought onto it: its trunk's cloth and its sleeves' meet there on one surface, and go with the arm by one rule (`pull`), so they
   *  stay together however he moves; null: too far inside to be seen */
  const onSuit = (p: V3, deep = 0.05): V3 | null => { let q: V3 = [...p]; for (let i = 0; i < 9; i++) { const s = suit(q); if (i === 0 && s.d < -deep * k) return null; if (Math.abs(s.d) < 1e-4) break; const l = Math.hypot(...s.g) || 1; q = [0, 1, 2].map((j) => q[j] - (s.g[j] / l) * s.d * 0.92) as V3; } return q; };
  const out = (p: V3): V3 => { const g = suit(p).g, l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  /** how much of a place on it goes with the arm, and how deep in the fold under the arm it lies */
  const pull = (p: V3): [number, number] => { const q: V3 = [p[0] / k, p[1] / k, p[2] / k]; if (q[1] < 1.06 || Math.abs(q[0]) < 0.14) return [0, 0]; const a = trunk(q).d, b = sleeveAt(q, y, k), e = a - b.d, s = ease(-0.055, 0.05, e); return [s + (1 - s) * ease(0.1, 0.19, b.v) * ease(0.004, 0.024, e), Math.exp(-((e / 0.024) ** 2)) * (1 - ease(1.25, 1.36, q[1])) * ease(1.12, 1.2, q[1])]; };
  /** the jacket's front (or back) straight ahead at (x, y), `o` off it */
  const front = (x: number, yy: number, o = 0, back = false): V3 => { let z = (back ? -0.24 : 0.24) * k; const s = back ? -1 : 1; for (let i = 0; i < 12; i++) { const f = suit([x, yy, z]); if (Math.abs(f.d) < 5e-5) break; z = s * Math.max(0.01 * k, s * z - f.d / Math.max(0.35, s * f.g[2])); } const n = out([x, yy, z]); return [x + n[0] * o, yy + n[1] * o, z + n[2] * o]; };
  type Cloth = Omit<Parameters<typeof surf>[3], 'wrap' | 'wrapJ'> & { /** its light: the surface's own at a place, and how much of it (the rest from the folds of the points themselves) */ lit?: (p: V3) => [V3, number] };
  // (below the hip's joint the skirt gives a little to the thigh under it, so a step or a chair doesn't push the leg through)
  const waist = (p: V3): [number, number] | null => (p[1] < 0.93 * k ? null : [B.hips, 1 - ease(0.93 * k, 1.05 * k, p[1])]);
  const coat = (p: V3) => (p[1] < 0.93 * k ? B.hips : B.chest), skirt = (p: V3): [number, number] | null => (p[1] > 1.06 * k ? [p[0] > 0 ? B.armL : B.armR, pull(p)[0]] : p[1] < 0.93 * k ? [p[0] > 0 ? B.thighL : B.thighR, 0.5 * (1 - ease(0.7 * k, 0.84 * k, p[1])) * ease(0, 0.1 * k, Math.abs(p[0]))] : waist(p));
  // (the cloth's own light: charcoal, a little up over the shoulders and the chest, dark in the fold under the arms)
  const wool = (p: V3, c = 1): RGB => mul(mix(cloth, edge, 0.05 * ease(1.36 * k, 1.44 * k, p[1])), c * (1 - 0.5 * pull(p)[1]));

  // (the V: closed at the chest, open to the neck; half its width)
  const vB = 1.178, vT = 1.478, hw = (v: number) => between(0.004, 0.09, Math.pow(Math.max(0, v), 0.9));

  // ---- the jacket, hem to collar: its trunk
  const n = [68, 24, 10][lod], ys = (near ? [0.67, 0.673, 0.69, 0.72, 0.755, 0.79, 0.83, 0.87, 0.905, 0.935, 0.96, 0.983, 1.006, 1.03, 1.055, 1.09, 1.125, 1.16, 1.195, 1.225, 1.25, 1.27, 1.29, 1.31, 1.33, 1.35, 1.37, 1.385, 1.4, 1.412, 1.424, 1.436, 1.448, 1.46, 1.47, 1.48, 1.494] : far ? [0.67, 0.84, 1, 1.13, 1.26, 1.35, 1.4, 1.44, 1.48] : [0.67, 0.673, 0.76, 0.84, 0.92, 1, 1.07, 1.14, 1.21, 1.27, 1.32, 1.37, 1.405, 1.43, 1.455, 1.48, 1.494]).map((v) => v * k);
  // (where the open collar shows the shirt and the throat, there is no jacket)
  const yOpen = [1.435, 1.435, 1.43][lod] * k, open = (p: V3) => { if (far || p[2] <= 0) return false; if (p[1] > yOpen) return Math.abs(p[0]) < between(0.084, 0.118, ease(1.43, 1.47, p[1] / k)) * k; return p[1] > 1.24 * k && Math.abs(p[0]) < 0.8 * hw((p[1] / k - vB) / (vT - vB)) * k; };
  const lost = new Set<V3>(), brought = (p: V3): V3 => { const q = p[1] < 1.05 * k ? p : onSuit(p, [0.05, 0.036, 0.024][lod]); if (q) return q; const r = (far && onSuit(p, 9)) || p; lost.add(r); return r; };
  /** a grid of cloth with the surface's own light on it: where trunk and sleeve lie over each other nothing shows */
  const weave = (P: V3[][], o: Cloth & { wrap?: boolean; wrapJ?: boolean }) => {
    const v0 = M.verts, hide = (i: number, j: number, p: V3) => !!o.hide?.(i, j, p) || (lost.has(P[i][j]) && lost.has(P[i + 1][j]) && lost.has(P[i + 1][j + 1]) && lost.has(P[i][j + 1]));
    surf(M, F, P, { ...o, hide });
    for (let v = v0; o.lit && v < M.verts; v++) { const [g, s] = o.lit([M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]]); if (s <= 0) continue; const m = [0, 1, 2].map((i) => between(M.nrm[v * 3 + i], g[i], s)), l = Math.hypot(...m) || 1; for (let i = 0; i < 3; i++) M.nrm[v * 3 + i] = m[i] / l; }
  };
  // (soft folds: across the waist from the buttons, down the back into its small)
  const fold = (x: number, yy: number, c: number) => (far ? 0 : 0.0014 * Math.sin(yy * 95 + Math.abs(x) * 24) * Math.exp(-(((yy - 1.035) / 0.075) ** 2)) * ease(0.05, 0.13, Math.abs(x)) * (c > 0 ? 1 : 0.8));
  weave(Array.from({ length: n + 1 }, (_, i) => ys.map((yy, j): V3 => {
    const q = (i / n) * Math.PI * 2, c0 = -Math.cos(q), f = fold(pw(Math.sin(q), 0.9) * 0.2, yy / k, c0) * k, x = pw(Math.sin(q), 2 / P_COAT) * (T(yy, 1) + f), c = pw(c0, 2 / P_COAT), z = c * (c > 0 ? T(yy, 2) : -T(yy, 3)) + Math.sign(c) * f, in0 = j === 0 ? 0.93 : 1;
    // (across a room there is no opening: the cloth sinks behind the throat instead)
    if (far && z > 0 && yy > 1.42 * k && Math.abs(x) < 0.1 * k) return [x, yy, z - 0.06 * k];
    return brought([x * in0, yy > 1.49 * k ? yy - 0.022 * k * ease(-0.03 * k, 0.04 * k, z) : yy, z * in0]);
  })), { bone: coat, mix: skirt, wrap: true, flip: true, rough: WOOL, lit: (p) => [out(p), ease(1.08 * k, 1.16 * k, p[1])], hide: (_i, _j, p) => open(p), color: (_i, j, p) => (j === 0 ? mul(cloth, 0.4) : wool(p)) });
  // (its lining: the hem closed over, dark)
  surf(M, F, Array.from({ length: n + 1 }, (_, i) => { const q = (i / n) * Math.PI * 2, x = pw(Math.sin(q), 0.8) * T(ys[0], 1) * 0.93, c = -pw(Math.cos(q), 0.8), z = c * T(ys[0], 2) * 0.93; return [[x * 0.1, ys[0] + 0.05 * k, z * 0.1], [x, ys[0], z]] as V3[]; }), { bone: B.hips, mix: skirt, wrap: true, flip: true, rough: 0.9, color: () => mul(cloth, 0.35) });   // (it gives with the hem it closes: left behind, it stood out under a sitting man's jacket as a torn black flap)

  /** a piece of cloth laid on the front: its two long edges at v in 0..1, cut into nu by nv, `th` thick with a soft rim */
  const lay = (a: (v: number) => [number, number], b: (v: number) => [number, number], nu: number, vs: number[], th: number, col: (u: number, v: number) => RGB, rough: number, o: { back?: boolean; roll?: number } = {}) => {
    const us = far ? [0, 1] : [0, 0.03, ...Array.from({ length: nu - 1 }, (_, i) => 0.03 + (0.94 * (i + 1)) / nu), 0.97, 1];
    const g = us.map((u) => vs.map((v): V3 => { const p = a(v), q = b(v), rim = !far && (u === 0 || u === 1); return front(between(p[0], q[0], u), between(p[1], q[1], u), rim ? 0.0002 : th * (far ? 1.4 : 1) + (far ? 0.006 : 0) + (o.roll ?? 0) * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.1)), o.back); }));
    const h = (vs.length - 1) >> 1, p0 = g[0][h], p1 = g[us.length - 1][h], p3 = g[0][h + 1], up = (p1[0] - p0[0]) * (p3[1] - p0[1]) - (p1[1] - p0[1]) * (p3[0] - p0[0]) > 0;
    surf(M, F, g, { bone: coat, mix: skirt, flip: up === !!o.back, rough, color: (i, j) => col(us[i], vs[j]) });
  };
  const steps = (m: number) => Array.from({ length: m + 1 }, (_, i) => i / m), poly = (P: number[][]) => (v: number): [number, number] => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < v) i++; const a = P[i], b = P[i + 1], f = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0]))); return [between(a[1], b[1], f) * k, between(a[2], b[2], f) * k]; };

  // ---- the white shirt in the V, open at the throat; its two collar leaves
  // (the throat's skin: over the shirt below, and at its top in under the neck's own, so that neck and chest are one)
  const sk = 1.318, TW = [[1.318, 0.001], [1.36, 0.015], [1.41, 0.032], [1.462, 0.056], [1.505, 0.084]], throat = (x: number, yy: number): V3 => { const p = front(x, yy, [-0.002, 0.0035, 0.0125][lod]), a = 0.106 * k, q = Math.min(0.98, Math.abs(x) / a), z = (between(0.106, 0.092, ease(1.44, 1.51, yy / k)) * Math.pow(1 - q ** 2.25, 1 / 2.25) - between(-0.005, 0.01, ease(1.462, 1.505, yy / k))) * k; return [between(p[0], x, ease(1.42, 1.47, yy / k)), between(p[1], yy, ease(1.42, 1.47, yy / k)), between(p[2], z, ease(far ? 1.43 : 1.4, 1.475, yy / k))]; };
  { const v0 = M.verts, vs = far ? [1.318, 1.41, 1.5] : near ? [1.318, 1.34, 1.36, 1.385, 1.41, 1.43, 1.448, 1.464, 1.48, 1.5] : [1.318, 1.36, 1.41, 1.445, 1.475, 1.5], us = far ? [-1, 0, 1] : near ? [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1] : [-1, -0.5, 0, 0.5, 1];
    surf(M, F, us.map((u) => vs.map((yy) => throat(u * (rowAt(TW, yy, 1) + 0.007) * k, yy * k))), { bone: B.chest, rough: 0.6, flip: false, color: (_i, _j, p) => mul([skin[0] * 0.985, skin[1] * 0.955, skin[2] * 0.94], 0.98 - 0.2 * ease(1.33 * k, 1.47 * k, p[1])) });
    // (its light turns into the neck's)
    for (let v = v0; v < M.verts; v++) { const x = M.pos[v * 3] / (0.106 * k), f = 0.9 * ease(1.38 * k, 1.47 * k, M.pos[v * 3 + 1]), m = [between(M.nrm[v * 3], x * 0.85, f), between(M.nrm[v * 3 + 1], 0.02, f), between(M.nrm[v * 3 + 2], Math.sqrt(Math.max(0.1, 1 - x * x * 0.72)), f)], l = Math.hypot(...m) || 1; for (let i = 0; i < 3; i++) M.nrm[v * 3 + i] = m[i] / l; } }
  const SW = [[1.178, 0.012], [1.22, 0.029], [1.285, 0.05], [1.385, 0.08], [1.455, 0.09], [1.478, 0.07]];
  // (the shirt's two fronts, turned back at the throat)
  for (const sd of [1, -1]) {
    const vs = far ? [vB, sk, 1.41, vT] : near ? [vB, 1.21, 1.245, 1.28, sk, 1.35, 1.38, 1.41, 1.43, 1.445] : [vB, 1.24, sk, 1.37, 1.41, 1.445], us = far ? [0, 1] : [-0.02, 0, 0.12, 0.55, 1];
    surf(M, F, us.map((u) => vs.map((yy): V3 => { const a = yy > sk ? rowAt(TW, yy, 1) : 0, b = far && yy === vT ? 0.1 : rowAt(SW, yy, 1), p = front(sd * between(a, b, Math.max(0, u)) * k, yy * k, far ? 0.0115 : u < 0 ? -0.006 : u === 0 ? (lod ? 0.0055 : 0.0035) : u === 1 ? 0.0015 : lod ? 0.0064 : 0.0048); return p; })), { bone: B.chest, mix: skirt, rough: 0.7, flip: sd === -1, color: (i, _j, p) => mul(white, us[i] < 0 ? 0.6 : 1 - 0.14 * ease(0.5, 1, us[i]) - 0.05 * ease(1.3, 1.2, p[1] / k) - (far ? 0 : 0.2 * ease(1.375, 1.41, p[1] / k))) });
  }
  if (!far) {
    for (const yy of [1.275, 1.215]) { const p = front(0, yy * k, 0.0026); M.button(B.chest, p, 0.0048 * k, 0.0022, near ? 8 : 6, 0xd9dce2, 0.3); }
    lay(() => [0.0008 * k, vB * k], () => [0.0008 * k, sk * k], 1, [0, 1], 0.0026, () => mul(white, 0.7), 0.7);
  }

  // ---- the lapels: satin, rolled over from the fold, a peak at the shoulder; his left over his right
  // (his left one crosses the middle and runs out into the front's edge; the right one goes under it)
  const lap = (sd: number) => (sd > 0 ? [[0, -0.034, 1.168], [0.1, 0.001, 1.2]] : [[0, 0.012, 1.168], [0.1, 0.012, 1.205]]), foot = (sd: number) => (sd > 0 ? [[0, -0.05, 1.146], [0.1, 0.004, 1.158]] : [[0, 0.004, 1.152], [0.1, 0.022, 1.168]]);
  const lv = far ? [0, 0.1, 0.5, 0.86, 1] : near ? [0, 0.05, 0.1, 0.16, 0.24, 0.36, 0.48, 0.6, 0.7, 0.79, 0.86, 0.861, 0.93, 1] : [0, 0.1, 0.24, 0.5, 0.74, 0.86, 0.861, 1];
  for (const sd of [-1, 1]) { const inner = poly([...lap(sd), [0.35, 0.037, 1.285], [0.7, 0.074, 1.375], [0.86, 0.09, 1.41], [1, 0.102, 1.436]]), outer = poly([...foot(sd), [0.24, 0.06, 1.205], [0.5, 0.115, 1.29], [0.74, 0.163, 1.362], [0.86, 0.192, 1.402], [0.861, 0.19, 1.404], [1, 0.108, 1.434]]);
    lay((v) => { const p = inner(v); return [sd * p[0], p[1]]; }, (v) => { const p = outer(v); return [sd * p[0], p[1]]; }, 6, lv, sd > 0 ? 0.0078 : 0.0052, (u, v) => (u === 0 || u === 1 ? mul(cloth, 0.8) : mul(mix(satin, edge, 0.28 * ease(0.1, 0.8, v)), 1 - 0.18 * ease(0.86, 0.97, u))), FACING, { roll: far ? 0 : 0.0035 }); }

  // ---- the collar: the shirt's band and the jacket's collar round the neck, standing close to it
  const ring = (deg: number, o: number, yy: number): V3 => { const q = (deg * Math.PI) / 180; return [pw(Math.sin(q), 0.87) * (0.111 + o) * k, yy * k, pw(Math.cos(q), 0.87) * (0.106 + o) * k - 0.001]; };
  const CD = near ? [180, 165, 150, 135, 120, 107, 95, 84, 74, 65, 57, 50, 43, 36, 30] : far ? [180, 140, 100, 60, 30] : [180, 150, 120, 95, 76, 60, 45, 30];
  /** a turned-down collar: how high its fold stands by how far round from the front, where it lies on the chest at its front end, and its lower edge there and round the back */
  const collar = (FY: number[][], o: number, end: [number, number], LY: number[][], lo: [number, number, number], th: number, lie: number, on: boolean, col: (j: number, d: number) => RGB, rough: number) => {
    const js = far ? [1, 3, 5] : near ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 4, 6];
    for (const sd of [1, -1]) {
      const g = CD.map((d) => {
        const c = 1 - ease(30, on ? 62 : 52, d), r = ring(d, o + (far ? 0.006 : 0), rowAt(FY, d, 1)), e = front(end[0] * k, end[1] * k, lie), F0 = [0, 1, 2].map((i) => between(r[i], e[i], c)) as V3;
        // (its lower edge: laid on the jacket all round)
        const q = ring(d, rowAt(LY, d, 1), rowAt(LY, d, 2)), l0 = (on && onSuit(q, 9)) || q, ln = out(l0), h1 = far ? 0.016 : near ? th : th * 1.7, l1: V3 = [l0[0] + ln[0] * h1, l0[1] + ln[1] * h1 - (far && on ? 0.03 * k : 0), l0[2] + ln[2] * h1], e1 = front(lo[0] * k, lo[1] * k, lie), L0 = [0, 1, 2].map((i) => between(l1[i], e1[i], c)) as V3;
        const w = Math.hypot(F0[0], F0[2]) || 1, up = th * 0.5;
        const mid = (f: number, b: number): V3 => { const h = front(between(end[0], lo[0], f) * k, between(end[1], lo[1], f) * k, lie), g = [0, 1, 2].map((i) => between(r[i], l1[i], f)), p = [0, 1, 2].map((i) => between(g[i], h[i], c)) as V3; return [p[0] + (F0[0] / w) * b, p[1] + b * 0.7, p[2] + (F0[2] / w) * b]; };
        const G: V3[] = [[F0[0] - (F0[0] / w) * 0.003, F0[1] - between(0.05, 0.012, c) * k, F0[2] - (F0[2] / w) * 0.003], [F0[0] - (F0[0] / w) * 0.001, F0[1] - 0.001, F0[2] - (F0[2] / w) * 0.001], mid(0.03, up), mid(0.3, lo[2] * (1 - 0.4 * c)), mid(0.68, lo[2] * 0.8 * (1 - 0.4 * c)), L0, [L0[0] - ln[0] * th * 0.9, L0[1] - ln[1] * th * 0.9 - 0.001, L0[2] - ln[2] * th * 0.9]];
        return js.map((j) => G[j]).map(([x, yy, z]): V3 => [sd * x, yy, z]);
      });
      surf(M, F, g, { bone: B.chest, mix: skirt, rough, flip: sd === -1, color: (i, j) => col(js[j], CD[i]) });
    }
  };
  collar([[30, 1.462], [45, 1.487], [60, 1.504], [80, 1.518], [110, 1.524], [180, 1.524]], 0.0015, [0.05, 1.452], [[30, 0.004, 1.44], [60, 0.003, 1.455], [180, 0.003, 1.47]], [0.07, 1.436, 0.002], 0.001, 0.005, false, (j, d) => mul(white, j === 0 ? 0.62 : j === 6 ? 0.6 : 1 - 0.05 * ease(60, 30, d)), 0.65);
  collar([[30, 1.45], [45, 1.476], [60, 1.492], [80, 1.505], [110, 1.511], [180, 1.51]], 0.0085, [0.114, 1.464], [[30, 0.04, 1.45], [60, 0.045, 1.462], [90, 0.04, 1.472], [130, 0.026, 1.466], [180, 0.02, 1.462]], [0.158, 1.45, 0.002], 0.007, far ? 0.026 : 0.004, true, (j) => (j === 0 || j === 6 ? mul(cloth, 0.5) : mix(cloth, edge, [0, 0.1, 0.16, 0.08, 0.05, 0.02][j])), WOOL);

  /** a polished silver button: a solid dome with a thin rim round it */
  const dome = (bone: number, c: V3, r: number, h: number) => { const m = near ? 16 : 8, R = near ? [[1, 0], [1, 0.4], [0.86, 0.62], [0.8, 0.56], [0.52, 0.86], [0, 1]] : [[1, 0], [0.92, 0.5], [0.5, 0.88], [0, 1]], b = mul(rgb(t.buttons), 1.25); surf(M, F, R.map(([q, z]) => Array.from({ length: m + 1 }, (_, i): V3 => { const a = (i / m) * Math.PI * 2; return [c[0] + Math.cos(a) * r * q, c[1] + Math.sin(a) * r * q, c[2] + z * h]; })), { bone, flip: true, rough: 0.34, wrapJ: true, color: (i) => mul(b, i === 0 ? 0.35 : near && i === 3 ? 0.62 : 1) }); };
  // (their front ends, each its own piece laid on the chest: the shirt's long points, the jacket's collar over the lapel's peak with the notch between)
  if (!far) for (const sd of [1, -1]) {
    const two = (a: number[], b: number[]) => poly([[0, sd * a[0], a[1]], [0.5, (sd * (a[0] + b[0])) / 2, (a[1] + b[1]) / 2 + 0.002], [1, sd * b[0], b[1]]]), vs = near ? [0, 0.2, 0.4, 0.6, 0.8, 0.97, 1] : [0, 0.5, 1];
    lay(two([0.1, 1.496], [0.044, 1.446]), two([0.118, 1.468], [0.067, 1.39]), 4, vs, 0.0088, (u, v) => mul(white, u === 0 || u === 1 ? 0.72 : 1 - 0.1 * ease(0.3, 0, u) + 0.02 * v), 0.65, { roll: 0.0035 });
    lay(two([0.113, 1.492], [0.1, 1.441]), two([0.15, 1.483], [0.167, 1.421]), 4, vs, 0.0105, (u) => (u === 0 || u === 1 ? mul(cloth, 0.55) : mix(cloth, edge, 0.12)), WOOL, { roll: 0.002 });
  }

  // ---- the front: its edge down his right side, six silver buttons, flap pockets, the breast pocket's white square; the back seam
  const line = (P: number[][], w: number, c: RGB, back = false, vs?: number[]) => { const f = poly(P), m = far ? 2 : 8; if (!far) lay((v) => { const p = f(v); return [p[0] - w * k, p[1]]; }, (v) => { const p = f(v); return [p[0] + w * k, p[1]]; }, 1, vs ?? steps(m), 0.0012, () => c, WOOL, { back }); };
  line([[0, -0.046, 1.149], [0.05, -0.066, 1.128], [0.1, -0.076, 1.1], [0.2, -0.079, 1.06], [1, -0.083, 0.674]], 0.0016, mul(cloth, 0.42), false, near ? [0, 0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] : undefined);
  // (where the sleeve is set in: a fine line down from the shoulder, front and back)
  if (near) for (const sd of [1, -1]) for (const bk of [false, true]) line([[0, sd * 0.25, 1.4], [0.35, sd * 0.252, 1.365], [0.7, sd * 0.248, 1.315], [1, sd * 0.245, 1.275]], 0.0011, mul(cloth, 0.6), bk, steps(14));
  // (the back seam is cut at the coat's own rows, so it lies along them and never dips under)
  const by = ys.filter((v) => v > 0.674 * k && v < 1.445 * k).reverse(), b0 = by[0], b1 = by[by.length - 1];
  line([[0, 0, b0 / k], [1, 0, b1 / k]], 0.001, mul(cloth, 0.5), true, by.map((v) => (b0 - v) / (b0 - b1)));
  for (const sd of [1, -1]) {
    if (far) for (const yy of [1.108, 1.026, 0.942]) { const p = front(sd * 0.065 * k, yy * k, 0.006), q = 0.011 * k; M.facet(yy > 0.96 ? B.chest : B.hips, [[p[0], p[1] - q, p[2]], [p[0] + q, p[1], p[2]], [p[0], p[1] + q, p[2]], [p[0] - q, p[1], p[2]]], [p[0], p[1], 0], new THREE.Color(t.buttons), 0.4); }
    else for (const [x, yy] of [[0.066, 1.108], [0.064, 1.026], [0.064, 0.942]]) { const p = front(sd * x * k, yy * k, 0.001); dome(yy > 0.96 ? B.chest : B.hips, p, 0.0135 * k, 0.0075 * k); }
    if (!far) lay(poly([[0, sd * 0.1, 0.868], [1, sd * 0.182, 0.878]]), poly([[0, sd * 0.1, 0.842], [1, sd * 0.183, 0.852]]), 1, steps(far ? 1 : 3), 0.0012, (u) => mul(cloth, u === 0 ? 0.72 : u === 1 ? 0.9 : 1.02), WOOL);
  }
  lay(poly([[0, 0.138, 1.262], [1, 0.206, 1.27]]), poly([[0, 0.137, 1.247], [1, 0.205, 1.255]]), 1, steps(2), 0.004, (u) => mul(cloth, u === 0 || u === 1 ? 0.5 : 1.1), WOOL);
  if (t.square !== undefined) { const w = rgb(t.square); lay(poly([[0, 0.143, 1.262], [1, 0.2, 1.269]]), poly(far ? [[0, 0.15, 1.285], [1, 0.19, 1.292]] : [[0, 0.143, 1.272], [0.22, 0.156, 1.296], [0.4, 0.165, 1.281], [0.6, 0.176, 1.302], [0.78, 0.185, 1.284], [1, 0.199, 1.29]]), 1, far ? [0, 1] : [0, 0.22, 0.4, 0.6, 0.78, 1], 0.005, (_u, v) => mul(w, Math.abs(v - 0.4) < 0.05 || Math.abs(v - 0.78) < 0.05 ? 0.78 : 1), 0.7); }

  // ------------------------------------------------------------------------------------------------ the limbs
  /** a limb of round sections along a line: each its middle, half its size across `u` and `w`, and how square it is */
  type Sec = { c: V3; u: V3; w: V3; a: number; b: number; p?: number };
  const tube = (S: Sec[], m: number, o: { bone: number; mix?: (p: V3) => [number, number] | null; color: (i: number, j: number, p: V3) => RGB; rough: number; bump?: (deg: number, i: number) => number; flip?: boolean }) =>
    surf(M, F, S.map((s, i) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = (j / m) * Math.PI * 2, e = 2 / (s.p ?? 2.2), bb = 1 + (o.bump?.((q * 180) / Math.PI, i) ?? 0), x = pw(Math.cos(q), e) * s.a * bb, z = pw(Math.sin(q), e) * s.b * bb; return [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; })), { bone: o.bone, mix: o.mix, rough: o.rough, flip: o.flip, color: o.color, wrapJ: true });
  const Z: V3 = [0, 0, 1];
  for (const sd of [1, -1] as const) {
    const L = sd === 1, arm = L ? B.armL : B.armR, fore = L ? B.foreL : B.foreR, sn = Math.sin(y.a), cs = Math.cos(y.a), flip = sd === 1;
    const D: V3 = [sd * sn, -cs, 0], N: V3 = [sd * cs, sn, 0], el = y.upper, wr = y.upper + y.fore;
    /** a place on the arm: t down it from the shoulder's pivot, o out from its line, z forward */
    const P = (tt: number, o: number, z: number): V3 => [sd * y.armX + D[0] * tt + N[0] * o, y.pivY + D[1] * tt + N[1] * o, z];
    const tOf = (p: V3) => (p[0] - sd * y.armX) * D[0] + (p[1] - y.pivY) * D[1];
    const sec = (tt: number, a: number, b: number, o = 0, z = 0, p = 2.02): Sec => ({ c: P(tt, o, z), u: N, w: Z, a: a * k, b: b * k, p });
    // the sleeve: out of the jacket's shoulder without a seam, full over the arm, close at the elbow, down to the cuff; it bends at the elbow
    const gems = t.watch && (t.watch.side === 'L') === L ? t.watch : null, end = wr - (gems ? 0.064 : 0.014) * k, m = [30, 12, 6][lod], dr = drawn(y, k), shoulderEnd = dr.of(0.21) * k;
    const arcs = (near ? [-0.045, -0.03, -0.012, 0.008, 0.028, 0.048, 0.068, 0.088, 0.108, 0.13, 0.155, 0.18, 0.205, 0.226, 0.244, 0.258, 0.27, 0.281, 0.292, 0.303, 0.316, 0.332, 0.352, 0.376, 0.402, 0.43, 0.46, 0.49] : far ? [-0.03, 0, 0.045, 0.115, 0.2, 0.285, 0.37] : [-0.04, -0.005, 0.03, 0.065, 0.1, 0.145, 0.195, 0.24, 0.27, 0.297, 0.33, 0.38, 0.44]).map((v) => dr.of(Math.max(v, CAP[0] - CAP[1] + 0.001)) * k).filter((v) => v < end - 0.02 * k);
    const at = (v: number, off = 0): Sec => { const u = dr.to(v / k)[0]; return { c: P(v, SO(u)[0] * k, SZ(u)[0] * k), u: N, w: Z, a: SA(u)[0] * k + off, b: SB(u)[0] * k + off, p: 2 }; };
    const A: Sec[] = [...arcs.map((v) => { const s = at(v), q = Math.min(0, (v / k - CAP[0]) / CAP[1]), f = Math.sqrt(Math.max(far ? 0.4 : 0.02, 1 - q * q)); return { ...s, a: s.a * f, b: s.b * f }; }), at(end - 0.004 * k), at(end, -0.0015 * k), at(end - 0.002 * k, -0.011 * k)], re = SA(dr.to(end / k)[0])[0], last = A.length - 1;
    // (the folds of a bent arm: across the inside of the elbow, dying out round it)
    const crush = (dg: number, i: number) => { const v = dr.to(tOf(A[i].c) / k)[0], q = (dg * Math.PI) / 180; return far ? 0 : (0.032 * Math.sin(v * 150 + 1.7 * Math.cos(q) + 0.8 * Math.sin(2 * q)) * Math.exp(-(((v - 0.282) / 0.042) ** 2)) + 0.02 * Math.sin(v * 95 + 2.2 * Math.sin(q)) * Math.exp(-(((v - 0.42) / 0.06) ** 2))) * (0.7 + 0.3 * Math.sin(q)); };
    weave(A.map((s, i) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = ((j % m) / m) * Math.PI * 2, f = 1 + crush((q * 180) / Math.PI, i), x = Math.cos(q) * s.a * f, z = Math.sin(q) * s.b * f, p = [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; return far && i === 0 ? [p[0] - sd * 0.05 * k, p[1] - 0.005 * k, p[2] * 0.7] : tOf(s.c) < shoulderEnd ? brought(p) : p; })), { wrapJ: true, flip, rough: WOOL,
      bone: (p) => (tOf(p) < dr.of(0.2) * k ? B.chest : arm), mix: (p) => { const v = tOf(p); return v < dr.of(0.2) * k ? [arm, pull(p)[0]] : [fore, ease(el - 0.06 * k, el + 0.06 * k, v)]; }, lit: (p) => [out(p), 1 - ease(dr.of(0.15) * k, dr.of(0.21) * k, tOf(p))],
      color: (i, _j, p) => { const v = dr.to(tOf(p) / k)[0]; return i === last ? mul(cloth, 0.4) : i === last - 1 ? mix(cloth, edge, 0.22) : wool(p, 1 - 0.14 * Math.exp(-(((v - 0.282) / 0.03) ** 2))); } });
    // the white cuff, the wrist: close round it, the sleeve's end over that
    const cf = rgb(t.cuff), wk = k * SUIT_GROW, [wa, wb] = wristOf(end + 0.013 * k, wr, wk), ca = Math.max(re * 0.87, wa / k + 0.0045), cb = Math.max(ca * 1.04, wb / k + 0.0045);
    tube(far ? [sec(end - 0.014 * k, ca, cb), sec(end + 0.013 * k, ca * 0.98, cb * 0.98)] : [sec(end - 0.014 * k, ca, cb), sec(end + 0.013 * k, ca * 0.98, cb * 0.98), sec(end + 0.0145 * k, ca * 0.95, cb * 0.96), sec(end + 0.012 * k, (wa / k) * 0.9, (wb / k) * 0.9)], m, { bone: fore, flip, rough: 0.7, color: (i) => mul(cf, far ? 1 : i === 3 ? 0.5 : i === 0 ? 0.7 : 1) });
    wristHand(M, 'chad', y, sd, lod, { from: end - 0.01 * k, grow: SUIT_GROW, skin: t.skin, on: { gems }, hands: t.hands });

    // ---- the trouser leg, a pressed crease down the front
    const th = L ? B.thighL : B.thighR, sh = L ? B.shinL : B.shinR, ft = L ? B.footL : B.footR, lx = y.legX;
    // (y; half its width; half its depth; its middle across; forward: a calf behind, a knee before, a full thigh)
    const LEG = [[0.055, 0.08, 0.088, 0.1265, -0.013], [0.1, 0.082, 0.09, 0.126, -0.018], [0.19, 0.09, 0.098, 0.125, -0.028], [0.29, 0.096, 0.104, 0.1245, -0.03], [0.37, 0.093, 0.1, 0.124, -0.02], [0.44, 0.094, 0.098, 0.1245, -0.008], [0.5, 0.1, 0.102, 0.1245, -0.007], [0.58, 0.113, 0.116, 0.1235, -0.013], [0.68, 0.119, 0.128, 0.12, -0.017], [0.76, 0.112, 0.125, 0.114, -0.015]];
    const lys = (near ? [0.052, 0.056, 0.07, 0.09, 0.11, 0.135, 0.17, 0.21, 0.25, 0.29, 0.33, 0.37, 0.4, 0.425, 0.447, 0.465, 0.482, 0.5, 0.52, 0.545, 0.58, 0.62, 0.66, 0.7, 0.76] : far ? [0.052, 0.17, 0.3, 0.44, 0.56, 0.76] : [0.052, 0.056, 0.12, 0.2, 0.29, 0.37, 0.43, 0.47, 0.51, 0.57, 0.65, 0.76]).map((v) => v * k);
    const LS = lys.map((yy, i): Sec => { const v = Math.max(0.055, yy / k), g = (c: number) => rowAt(LEG, v, c) * k; return { c: [sd * (g(3) + (lx - 0.1248 * k)), yy, g(4)], u: [sd, 0, 0], w: Z, a: g(1) * (i ? (far && v > 0.6 ? 0.9 : 1) : 0.9), b: g(2) * (i ? 1 : 0.9), p: 2.15 }; });   // (across a room the jacket's hem has two rows: the thigh's top keeps inside it)
    if (!far) { const e = LS[LS.length - 1]; LS.push({ ...e, c: [e.c[0], e.c[1] + 0.012 * k, e.c[2]], a: e.a * 0.72, b: e.b * 0.72 }, { ...e, c: [e.c[0], e.c[1] + 0.014 * k, e.c[2]], a: e.a * 0.05, b: e.b * 0.05 }); lys.push(LS[LS.length - 2].c[1], LS[LS.length - 1].c[1]); }   // (closed at its top: a sitting man seen from behind and below has no hole there)
    const knee = (p: V3): [number, number] => [th, ease(y.kneeY - 0.045 * k, y.kneeY + 0.045 * k, p[1])], ln = [24, 14, 8][lod];
    const crease = (dg: number) => 0.016 * Math.exp(-(((dg - 90) / 8) ** 2)) + 0.01 * Math.exp(-(((dg - 270) / 8) ** 2));
    tube(LS, ln, { bone: sh, flip: !flip, mix: knee, rough: WOOL, bump: far ? undefined : (dg, i) => crease(dg) + 0.014 * Math.sin((lys[i] / k) * 90 + 1.6 * Math.cos((dg * Math.PI) / 180)) * Math.exp(-(((lys[i] / k - 0.1) / 0.05) ** 2)) + 0.02 * Math.sin((lys[i] / k) * 130 + 1.5 * Math.cos((dg * Math.PI) / 90)) * Math.exp(-(((lys[i] / k - 0.46) / 0.035) ** 2)), color: (i, j, p) => (i === 0 ? mul(cloth, 0.4) : mul(mix(cloth, edge, 0.05 * Math.exp(-((((j / ln) * 360 - 90) / 9) ** 2)) + (i === 1 ? 0.08 : 0)), 1 - 0.1 * ease(0.66 * k, 0.72 * k, p[1]))) });

    // ---- the shoe: polished black, a low heel, a rounded cap to the toe
    const zb = -0.092 * k, FL = 0.305 * k, SH = [[-0.004, 0.002, 0.03], [0, 0.03, 0.05], [0.03, 0.04, 0.074], [0.12, 0.045, 0.092], [0.3, 0.046, 0.098], [0.46, 0.048, 0.082], [0.62, 0.053, 0.062], [0.76, 0.054, 0.051], [0.88, 0.047, 0.044], [0.96, 0.031, 0.036], [0.995, 0.012, 0.026], [1, 0.002, 0.018]];
    const st = near ? SH : SH.filter((_, i) => (far ? [0, 2, 4, 6, 8, 11].includes(i) : i !== 2 && i !== 6)), sm = [14, 9, 6][lod], shoe = rgb(t.shoe), cx = sd * (lx + 0.004 * k), y0 = 0.013 * k;
    surf(M, F, st.map(([f, w, h]) => Array.from({ length: sm + 1 }, (_, j): V3 => { const q = (j / sm) * Math.PI, x = -pw(Math.cos(q), 0.8) * w * k; return [cx + x + sd * 0.006 * k * f, y0 + pw(Math.sin(q), 0.75) * (h * k - y0), zb + f * FL]; })), { bone: ft, flip: false, rough: SHOE_ROUGH, color: (i, j) => mix(shoe, edge, (j === 0 || j === sm ? 0.05 : 0.12) + (Math.abs(st[i][0] - 0.76) < 0.02 && near ? 0.35 : 0)) });
    const so: V3[][] = st.map(([f, w]) => { const e = (w + Math.min(0.003, w * 0.3)) * k, z = zb + f * FL + (f - 0.5) * 0.006, x = cx + sd * 0.006 * k * f; return [[x - e * 0.9, 0.0005, z], [x - e, 0.004, z], [x - e, y0, z], [x + e, y0, z], [x + e, 0.004, z], [x + e * 0.9, 0.0005, z], [x - e * 0.9, 0.0005, z]]; });
    surf(M, F, so, { bone: ft, flip: true, rough: 0.5, color: (_i, j) => mul(shoe, j === 2 || j === 3 ? 1.6 : 0.7) });
  }
}

/** what somebody wears on this wrist */
export interface OnWrist { gems?: { band: number; face: number } | null; watch?: { band: number; face: number } | null; fit?: { band: number; face: number } | null; bangle?: number | null }
/** a wrist and a hand, the sculpted one (figure-hands.ts), and what is worn over the wrist: on Chad's own suit's shaped arm, and on block
 *  arms, his (a size up there, `grow`) and everybody else's. `from`: how far down the arm the skin starts; `block`: a bare forearm, a block
 *  at the elbow that turns into the wrist */
export function wristHand(M: MeshBuild, id: HandsId, y: Pick<BodyFit, 'H' | 'a' | 'armX' | 'pivY' | 'upper' | 'fore'>, sd: 1 | -1, lod: 0 | 1 | 2, o: { from: number; grow: number; /** a rounder hand across a room: his heaviest outfits have no room for it */ round?: boolean; skin: number; glove?: number | null; trim?: 'race' | 'santa'; block?: { a: number; b: number }; on: OnWrist; hands: (sd: number) => number }) {
  type Sec = { c: V3; a: number; b: number; p: number };
  // (the wrist: Chad's, and everybody else's against his by the builds of the two hands)
  const chad = id === 'chad', w0 = buildOf('chad'), w1 = buildOf(id), S = HANDS[id].shape, C = HANDS.chad.shape, big = w1.size / w0.size, slim = (d: 'sw' | 'sd') => (chad ? 1 : ((w1.bones[0][d] / w0.bones[0][d]) * (S.wrist ?? 1)) / (C.wrist ?? 1));
  const k = chad ? (y.H / 1.88) * o.grow : (big * w1.bones[0].sl) / w0.bones[0].sl, ka = chad ? k : big * slim('sd'), kb = chad ? k : big * slim('sw'), tone = chad ? 0.96 : 1;
  const L = sd === 1, fore = L ? B.foreL : B.foreR, sn = Math.sin(y.a), cs = Math.cos(y.a), D: V3 = [sd * sn, -cs, 0], N: V3 = [sd * cs, sn, 0], Z: V3 = [0, 0, 1], wr = y.upper + y.fore, skin = mul(rgb(o.block ? o.skin : o.glove ?? o.skin), tone), near = lod === 0;   // (a bare forearm keeps its own skin over a glove)
  const P = (tt: number, u: number, z: number): V3 => [sd * y.armX + D[0] * tt + N[0] * u, y.pivY + D[1] * tt + N[1] * u, z];
  const wrist = (tt: number) => { const f = ease(wr - 0.085 * k, wr - 0.02 * k, tt); let [a, b] = chad ? wristOf(tt, wr, k) : [between(0.034, 0.0275, f) * ka, between(0.044, 0.0385, f) * kb], p = 2.3; if (o.block) { const g = ease(wr - 0.045 * k, y.upper + 0.03 * k, tt) ** 0.8; a = between(a, o.block.a, g); b = between(b, o.block.b, g); p = between(p, 7, g); } return { a, b, p }; };
  const from = wr - handFrom(id, o.grow, chad), at = (tt: number, off = 0): Sec => { const w = wrist(tt); return { c: P(tt, 0, 0), a: w.a + off, b: w.b + off, p: w.p }; };
  const tube = (S: Sec[], m: number, c: RGB, rough: number) => surf(M, F, S.map((s) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = (j / m) * Math.PI * 2, e = 2 / s.p, x = pw(Math.cos(q), e) * s.a, z = pw(Math.sin(q), e) * s.b; return [0, 1, 2].map((d) => s.c[d] + N[d] * x + Z[d] * z) as V3; })), { bone: fore, rough, flip: L, color: () => c, wrapJ: true });
  const mid = o.block ? (near ? [0.12, 0.25, 0.4, 0.55, 0.7, 0.85] : lod === 1 ? [0.3, 0.65] : [0.45]) : [];
  // (a bent elbow shows the forearm's own end: round, not hollow; inside the upper arm while it hangs straight)
  const elbow: Sec[] = !o.block ? [] : (near ? [[0.03, 0], [0.029, 0.5], [0.024, 0.78], [0.014, 0.93], [0.005, 0.99]] : lod === 1 ? [[0.028, 0], [0.024, 0.74], [0.01, 0.96]] : [[0.024, 0], [0.016, 0.88]]).map(([up, f]) => { const e = at(o.from); return { c: P(o.from - up, 0, 0), a: Math.max(1e-4, e.a * f), b: Math.max(1e-4, e.b * f), p: between(3, e.p, f) }; });
  if (o.from < from - 0.004) tube([...elbow, at(o.from), ...mid.map((v) => at(between(o.from, from, v))), ...(chad ? [at(from), at(from + 0.007, -0.0014)] : [at(from - 0.002), at(from), at(from + 0.006, -0.0007)])], [o.block ? 28 : 22, o.block ? 12 : 9, 6][lod], skin, 0.58);
  if (o.on.gems) {
    const up = wr - 0.031 * k, w = wrist(up), q = P(up, 0, 0);
    if (lod === 2) tube([-1, 1].map((v) => ({ c: P(up + v * 0.014 * k, 0, 0), a: 0.037 * k, b: 0.048 * k, p: 2.2 })), 6, rgb(0xb4cbe6), 0.15);
    else diamondWatch(M, fore, { o: q, a: D, n: N, t: Z }, { hn: w.a + 0.0008, ht: w.b + 0.0008, r: 0.0285 * k, band: 0.0265 * k, thick: 0.0052 * k }, near ? NEAR : ROOM, o.on.gems.band, o.on.gems.face);
  } else {
    const seat = { P, sec: wrist, up: wr - 0.029 * k, k, lod, bone: fore, metal: PAINT.metal };
    if (o.on.watch) bandWatch(M, seat, o.on.watch.band, o.on.watch.face); else if (o.on.fit) fitBand(M, seat, o.on.fit.band, o.on.fit.face); else if (o.on.bangle != null) bangle(M, seat, o.on.bangle);
  }
  figureHand(M, { P, N, W: Z, sd }, { id, grow: o.grow, full: chad, lod, round: o.round ?? true, wr, hand: L ? B.handL : B.handR, first: o.hands(sd), fore, skin: o.skin, nail: HANDS[id].nail, glove: o.glove, trim: o.trim, bare: !!(o.on.gems || o.on.watch || o.on.fit || o.on.bangle != null), tone, rough: 0.56, wrist });
}

/** the jacket's skirt when he sits: standing and walking it gives half way to the thigh under it all round; on a seat the thighs turn a
 *  quarter circle, and the back of it would be swept under them. There it stays with the hips, the more the further back it is, and hangs */
export function sittingSkirt(g: THREE.BufferGeometry, H: number) {
  const P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight as THREE.BufferAttribute, at: [number, number, number][] = [], k = H / 1.88; let was = 0;
  for (let v = 0; v < P.count; v++) { const b = I.getY(v), w = W.getY(v); if (I.getX(v) === B.hips && (b === B.thighL || b === B.thighR) && w > 0 && P.getY(v) < 0.93 * k) at.push([v, w, ease(SIT[0] * k, SIT[1] * k, P.getZ(v))]); }
  return (sat: number) => { const s = ease(0, 1, sat); if (Math.abs(s - was) < 0.004 && !(s !== was && (s === 0 || s === 1))) return; was = s; for (const [v, w, f] of at) { const q = w * (1 + (f - 1) * s); W.setXY(v, 1 - q, q); } W.needsUpdate = true; };
}
const SIT = [-0.09, 0.1];
