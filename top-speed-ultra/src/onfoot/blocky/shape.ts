// The body under Chad's sculpted head (owner, 2026-12-21: "Keep him realistic, I want him to stand out"): his black suit, white
// open collar, silver buttons and diamond watch of the third take, on a shaped figure instead of blocks, so that head, neck,
// collar, shoulders and hands are one man. The skeleton is the one every figure has, joint for joint: the same animations. The
// cloth bends over the elbows, the knees and the waist (two bones a vertex there) instead of opening at the seams.
// Metres, the figure's rest pose. One mesh with the head: one draw call.
import * as THREE from 'three';
import { B } from '../people/body';
import type { MeshBuild, V3 } from './geo';
import { surf, rowAt, ease, between } from './sculpt';
import { diamondWatch, NEAR, ROOM } from './watch';

export interface BodyFit { H: number; a: number; armX: number; pivY: number; upper: number; fore: number; hand: number; legX: number; hipY: number; kneeY: number; ankleY: number; headBase: number; footLen: number }
export interface BodyTones { cloth: number; satin: number; edge: number; shirt: number; skin: number; buttons: number; shoe: number; square?: number; cuff: number; rough: number; watch?: { band: number; face: number; side: 'L' | 'R' } }
type RGB = [number, number, number];
const rgb = (h: number): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mix = (a: RGB, b: RGB, f: number): RGB => [between(a[0], b[0], f), between(a[1], b[1], f), between(a[2], b[2], f)];
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const F = { base: 0, u: 1 };

/** the jacket: y, half its width, its front and its back, for a figure 1.88 m tall */
const COAT = [[0.7, 0.25, 0.15, -0.15], [0.78, 0.246, 0.144, -0.146], [0.88, 0.226, 0.128, -0.126], [0.97, 0.208, 0.12, -0.109], [1.06, 0.216, 0.13, -0.113], [1.16, 0.24, 0.146, -0.124], [1.26, 0.264, 0.154, -0.134], [1.34, 0.29, 0.147, -0.138], [1.39, 0.322, 0.133, -0.134], [1.42, 0.342, 0.122, -0.127], [1.441, 0.336, 0.112, -0.12], [1.456, 0.27, 0.107, -0.117], [1.469, 0.188, 0.106, -0.113], [1.492, 0.126, 0.106, -0.11]];
const P_COAT = 2.5;

export function shapedBody(M: MeshBuild, y: BodyFit, lod: 0 | 1 | 2, t: BodyTones) {
  const k = y.H / 1.88, cloth = rgb(t.cloth), edge = rgb(t.edge), satin = rgb(t.satin), white = rgb(t.shirt), skin = rgb(t.skin), near = lod === 0, far = lod === 2;
  const T = (yy: number, c: number) => rowAt(COAT, yy / k, c) * k;
  /** the jacket's front (or back) straight ahead at (x, y), `o` off it */
  const front = (x: number, yy: number, o = 0, back = false): V3 => { const w = T(yy, 1), z0 = T(yy, back ? 3 : 2), s = Math.min(0.995, Math.abs(x) / w); return [x, yy, z0 * Math.pow(1 - Math.pow(s, P_COAT), 1 / P_COAT) + (back ? -o : o)]; };
  const cut = (v: number[]) => (near ? v : v.filter((_, i) => i % (far ? 3 : 2) === 0 || i === v.length - 1));
  // (below the hip's joint the skirt gives a little to the thigh under it, so a step or a chair doesn't push the leg through)
  const waist = (p: V3): [number, number] | null => (p[1] < 0.93 * k ? null : [B.hips, 1 - ease(0.93 * k, 1.05 * k, p[1])]);
  const coat = (p: V3) => (p[1] < 0.93 * k ? B.hips : B.chest), skirt = (p: V3): [number, number] | null => (p[1] < 0.93 * k ? [p[0] > 0 ? B.thighL : B.thighR, 0.5 * (1 - ease(0.7 * k, 0.84 * k, p[1])) * ease(0, 0.1 * k, Math.abs(p[0]))] : waist(p));
  // (the cloth's own light: a little up its edges and folds, dark under the arms and at the seams)
  const wool = (p: V3, c = 1): RGB => { const s = Math.abs(p[0]) / T(Math.max(0.7 * k, Math.min(1.49 * k, p[1])), 1); return mul(mix(cloth, edge, 0.04 + 0.12 * ease(0.55, 0.85, s) * (1 - ease(0.88, 1, s)) + 0.1 * ease(1.38 * k, 1.44 * k, p[1])), c * (1 - 0.35 * ease(0.86, 1, s) * ease(1.02 * k, 1.2 * k, p[1]) * (1 - ease(1.34 * k, 1.4 * k, p[1])))); };

  // (the V: closed at the chest, open to the neck; half its width)
  const vB = 1.165, vT = 1.478, hw = (v: number) => between(0.004, 0.09, Math.pow(Math.max(0, v), 0.9));

  // ---- the jacket, hem to collar
  const n = [36, 20, 10][lod], ys = cut([0.7, 0.703, 0.73, 0.78, 0.83, 0.88, 0.925, 0.97, 1.015, 1.06, 1.11, 1.16, 1.21, 1.26, 1.3, 1.34, 1.37, 1.39, 1.405, 1.418, 1.43, 1.44, 1.45, 1.458, 1.47, 1.48]).map((v) => v * k);
  const pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  surf(M, F, Array.from({ length: n + 1 }, (_, i) => ys.map((yy, j): V3 => {
    const q = (i / n) * Math.PI * 2, x = pw(Math.sin(q), 2 / P_COAT) * T(yy, 1), c = -pw(Math.cos(q), 2 / P_COAT), z = c * (c > 0 ? T(yy, 2) : -T(yy, 3)), in0 = j === 0 ? 0.93 : 1;
    return [x * in0, yy, z * in0];
  })), { bone: coat, mix: skirt, wrap: true, flip: true, rough: t.rough, hide: (_i, _j, p) => !far && p[2] > 0 && p[1] > 1.24 * k && Math.abs(p[0]) < 0.8 * hw((p[1] / k - vB) / (vT - vB)) * k, color: (_i, j, p) => (j === 0 ? mul(cloth, 0.4) : wool(p)) });
  // (its lining: the hem closed over, dark)
  surf(M, F, Array.from({ length: n + 1 }, (_, i) => { const q = (i / n) * Math.PI * 2, x = pw(Math.sin(q), 0.8) * T(ys[0], 1) * 0.93, c = -pw(Math.cos(q), 0.8), z = c * T(ys[0], 2) * 0.93; return [[x * 0.1, ys[0] + 0.05 * k, z * 0.1], [x, ys[0], z]] as V3[]; }), { bone: B.hips, wrap: true, flip: true, rough: 0.9, color: () => mul(cloth, 0.35) });

  /** a piece of cloth laid on the front: its two long edges at v in 0..1, cut into nu by nv, `th` thick with a soft rim */
  const lay = (a: (v: number) => [number, number], b: (v: number) => [number, number], nu: number, vs: number[], th: number, col: (u: number, v: number) => RGB, rough: number, o: { back?: boolean; roll?: number } = {}) => {
    const us = far ? [0, 1] : [0, 0.03, ...Array.from({ length: nu - 1 }, (_, i) => 0.03 + (0.94 * (i + 1)) / nu), 0.97, 1];
    const g = us.map((u) => vs.map((v): V3 => { const p = a(v), q = b(v), rim = !far && (u === 0 || u === 1); return front(between(p[0], q[0], u), between(p[1], q[1], u), rim ? 0.0002 : th * (far ? 2.2 : 1) + (far ? 0.004 : 0) + (o.roll ?? 0) * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.1)), o.back); }));
    const p0 = g[0][0], p1 = g[us.length - 1][0], p3 = g[0][vs.length - 1], up = (p1[0] - p0[0]) * (p3[1] - p0[1]) - (p1[1] - p0[1]) * (p3[0] - p0[0]) > 0;
    surf(M, F, g, { bone: coat, mix: skirt, flip: up === !!o.back, rough, color: (i, j) => col(us[i], vs[j]) });
  };
  const steps = (m: number) => Array.from({ length: m + 1 }, (_, i) => i / m), poly = (P: number[][]) => (v: number): [number, number] => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < v) i++; const a = P[i], b = P[i + 1], f = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0]))); return [between(a[1], b[1], f) * k, between(a[2], b[2], f) * k]; };

  // ---- the white shirt in the V, open at the throat; its two collar leaves
  lay((v) => [-hw(v) * k, between(vB, vT, v) * k], (v) => [hw(v) * k, between(vB, vT, v) * k], 6, steps(far ? 2 : 8), 0.0022, (u, v) => mul(white, 1 - 0.16 * ease(0.7, 1, v) - 0.14 * (1 - ease(0, 0.25, Math.min(u, 1 - u)))), 0.7);
  const sk = 1.318, tw = (v: number) => between(0.001, 0.052, Math.pow(v, 0.8));
  lay((v) => [-tw(v) * k, between(sk, vT, v) * k], (v) => [tw(v) * k, between(sk, vT, v) * k], 4, steps(far ? 1 : 6), 0.0062, (_u, v) => mul(skin, 0.92 - 0.3 * v), 0.6);
  if (!far) {
    for (const sd of [1, -1]) lay(poly([[0, sd * 0.026, 1.372], [0.5, sd * 0.043, 1.43], [1, sd * 0.066, 1.482]]), poly([[0, sd * 0.072, 1.376], [0.5, sd * 0.083, 1.43], [1, sd * 0.104, 1.482]]), 3, steps(4), 0.0085, (u, v) => mul(white, 1 - 0.1 * v - 0.12 * ease(0.8, 1, u)), 0.65);
    for (const yy of [1.275, 1.215]) { const p = front(0, yy * k, 0.0026); M.button(B.chest, p, 0.0048 * k, 0.0022, near ? 8 : 6, 0xd9dce2, 0.3); }
    lay(() => [0.0008 * k, vB * k], () => [0.0008 * k, sk * k], 1, [0, 1], 0.0026, () => mul(white, 0.7), 0.7);
  }

  // ---- the lapels: satin, rolled over from the fold, a peak at the shoulder; his left over his right
  const inner = poly([[0, -0.004, 1.156], [0.35, 0.034, 1.27], [0.7, 0.066, 1.372], [1, 0.094, 1.462]]), outer = poly([[0, 0.004, 1.15], [0.22, 0.056, 1.196], [0.5, 0.108, 1.29], [0.74, 0.15, 1.374], [0.86, 0.178, 1.416], [0.861, 0.139, 1.402], [1, 0.128, 1.428]]);
  const lv = far ? [0, 0.5, 0.86, 1] : near ? [0, 0.08, 0.22, 0.36, 0.5, 0.62, 0.74, 0.86, 0.861, 0.93, 1] : [0, 0.22, 0.5, 0.74, 0.86, 0.861, 1];
  for (const sd of [-1, 1]) lay((v) => { const p = inner(v); return [sd * p[0], p[1]]; }, (v) => { const p = outer(v); return [sd * p[0], p[1]]; }, 4, lv, sd > 0 ? 0.0078 : 0.0052, (u, v) => (u === 0 || u === 1 ? mul(edge, 0.55) : mix(satin, edge, 0.1 + 0.5 * Math.exp(-(((u - 0.12) / 0.14) ** 2)) * ease(0, 0.3, v) + (u > 0.9 ? 0.35 : 0))), 0.36, { roll: far ? 0 : 0.0035 });

  // ---- the collar: the shirt's band and the jacket's collar round the neck, standing close to it
  const cn = [22, 12, 6][lod], ring = (deg: number, rx: number, rz: number, yy: number): V3 => { const q = (deg * Math.PI) / 180; return [pw(Math.sin(q), 0.87) * rx * k, yy * k, pw(Math.cos(q), 0.87) * rz * k - 0.001]; };
  const round = (from: number, prof: (f: number) => [number, number][], col: (j: number) => RGB, rough: number) => { const m = 2 * cn; surf(M, F, Array.from({ length: m + 1 }, (_, i) => { const d = from + ((360 - 2 * from) * i) / m, f = ease(from, from + 60, Math.min(d, 360 - d)); return prof(f).map(([o, yy]) => ring(d, 0.119 + o, 0.106 + o, yy)); }), { bone: B.chest, rough, flip: true, color: (_i, j) => col(j) }); };
  if (!far) round(38, (f) => [[0.001, 1.46], [0.0015, between(1.478, 1.518, f)], [0.005, between(1.479, 1.519, f)], [0.0075, 1.46]], (j) => mul(white, j === 0 ? 0.6 : j === 3 ? 0.8 : 1), 0.65);
  round(50, (f) => [[0.007, between(1.45, 1.47, f)], [0.0085, between(1.468, 1.508, f)], [0.014, between(1.469, 1.51, f)], [0.022, between(1.458, 1.497, f)], [between(0.034, 0.04, f), between(1.44, 1.456, f)], [between(0.034, 0.041, f), between(1.43, 1.444, f)]], (j) => (j === 0 ? mul(cloth, 0.5) : mix(cloth, edge, [0, 0.3, 0.5, 0.22, 0.4, 0.1][j])), 0.5);

  // ---- the front: its edge down his right side, six silver buttons, flap pockets, the breast pocket's white square; the back seam
  const line = (P: number[][], w: number, c: RGB, back = false, vs?: number[]) => { const f = poly(P), m = far ? 2 : 8; if (!far) lay((v) => { const p = f(v); return [p[0] - w * k, p[1]]; }, (v) => { const p = f(v); return [p[0] + w * k, p[1]]; }, 1, vs ?? steps(m), 0.0012, () => c, t.rough, { back }); };
  line([[0, -0.006, 1.15], [0.12, -0.062, 1.118], [0.2, -0.078, 1.08], [1, -0.082, 0.704]], 0.0013, mul(edge, 0.7));
  // (the back seam is cut at the coat's own rows, so it lies along them and never dips under)
  const by = ys.filter((v) => v > 0.704 * k && v < 1.445 * k).reverse(), b0 = by[0], b1 = by[by.length - 1];
  line([[0, 0, b0 / k], [1, 0, b1 / k]], 0.001, mul(cloth, 0.45), true, by.map((v) => (b0 - v) / (b0 - b1)));
  for (const sd of [1, -1]) {
    if (!far) for (const [x, yy] of [[0.066, 1.105], [0.062, 1.02], [0.062, 0.935]]) { const p = front(sd * x * k, yy * k, 0.001); M.button(yy > 0.96 ? B.chest : B.hips, p, 0.0105 * k, 0.005, near ? 12 : 8, t.buttons); }
    lay(poly([[0, sd * 0.1, 0.868], [1, sd * 0.182, 0.878]]), poly([[0, sd * 0.1, 0.842], [1, sd * 0.183, 0.852]]), 1, steps(far ? 1 : 3), 0.0045, (u) => (u < 0.1 ? mul(cloth, 0.6) : mix(cloth, edge, u > 0.9 ? 0.5 : 0.16)), t.rough);
  }
  lay(poly([[0, 0.138, 1.262], [1, 0.206, 1.27]]), poly([[0, 0.137, 1.247], [1, 0.205, 1.255]]), 1, steps(2), 0.004, (u) => mix(cloth, edge, u > 0.9 ? 0.1 : 0.35), t.rough);
  if (t.square !== undefined) { const w = rgb(t.square); lay(poly([[0, 0.143, 1.262], [1, 0.2, 1.269]]), poly(far ? [[0, 0.15, 1.285], [1, 0.19, 1.292]] : [[0, 0.143, 1.272], [0.22, 0.156, 1.296], [0.4, 0.165, 1.281], [0.6, 0.176, 1.302], [0.78, 0.185, 1.284], [1, 0.199, 1.29]]), 1, far ? [0, 1] : [0, 0.22, 0.4, 0.6, 0.78, 1], 0.005, (_u, v) => mul(w, Math.abs(v - 0.4) < 0.05 || Math.abs(v - 0.78) < 0.05 ? 0.78 : 1), 0.7); }

  // ------------------------------------------------------------------------------------------------ the limbs
  /** a limb of round sections along a line: each its middle, half its size across `u` and `w`, and how square it is */
  type Sec = { c: V3; u: V3; w: V3; a: number; b: number; p?: number };
  const tube = (S: Sec[], m: number, o: { bone: number; mix?: (p: V3) => [number, number] | null; color: (i: number, j: number, p: V3) => RGB; rough: number; bump?: (deg: number, i: number) => number; flip?: boolean }) =>
    surf(M, F, S.map((s, i) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = (j / m) * Math.PI * 2, e = 2 / (s.p ?? 2.2), bb = 1 + (o.bump?.((q * 180) / Math.PI, i) ?? 0), x = pw(Math.cos(q), e) * s.a * bb, z = pw(Math.sin(q), e) * s.b * bb; return [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; })), { bone: o.bone, mix: o.mix, rough: o.rough, flip: o.flip, color: o.color, wrapJ: true });
  const Z: V3 = [0, 0, 1];
  for (const sd of [1, -1] as const) {
    const L = sd === 1, arm = L ? B.armL : B.armR, fore = L ? B.foreL : B.foreR, hand = L ? B.handL : B.handR, fing = L ? B.fingL : B.fingR, thumb = L ? B.thumbL : B.thumbR, sn = Math.sin(y.a), cs = Math.cos(y.a), flip = sd === 1;
    const D: V3 = [sd * sn, -cs, 0], N: V3 = [sd * cs, sn, 0], el = y.upper, wr = y.upper + y.fore;
    /** a place on the arm: t down it from the shoulder's pivot, o out from its line, z forward */
    const P = (tt: number, o: number, z: number): V3 => [sd * y.armX + D[0] * tt + N[0] * o, y.pivY + D[1] * tt + N[1] * o, z];
    const tOf = (p: V3) => (p[0] - sd * y.armX) * D[0] + (p[1] - y.pivY) * D[1];
    const sec = (tt: number, a: number, b: number, o = 0, z = 0, p = 2.2): Sec => ({ c: P(tt, o, z), u: N, w: Z, a: a * k, b: b * k, p });
    // the sleeve: a full shoulder, closer down to the cuff; it bends at the elbow (its folds inside it)
    const gems = t.watch && (t.watch.side === 'L') === L ? t.watch : null, end = wr - (gems ? 0.062 : 0.012) * k;
    const arcs = cut([-0.037, -0.035, -0.028, -0.016, 0.002, 0.02, 0.055, 0.1, 0.15, 0.2, 0.235, 0.262, 0.282, 0.302, 0.33, 0.37, 0.42]).map((v) => v * k).filter((v) => v < end - 0.02 * k), A: Sec[] = arcs.map((v) => {
      const R = rowAt([[-0.037, 0.004, 0.004], [-0.035, 0.045, 0.036], [-0.028, 0.067, 0.062], [-0.016, 0.08, 0.081], [0.002, 0.089, 0.092], [0.025, 0.094, 0.098], [0.06, 0.094, 0.096], [0.11, 0.085, 0.09], [0.18, 0.077, 0.082], [0.25, 0.072, 0.076], [0.282, 0.071, 0.075], [0.32, 0.071, 0.074], [0.4, 0.065, 0.068], [0.5, 0.057, 0.06], [0.53, 0.055, 0.058]], v / k, 1), R2 = rowAt([[-0.037, 0.004], [-0.035, 0.04], [-0.028, 0.064], [-0.016, 0.08], [0.002, 0.092], [0.025, 0.098], [0.06, 0.096], [0.11, 0.09], [0.18, 0.082], [0.25, 0.076], [0.282, 0.075], [0.32, 0.074], [0.4, 0.068], [0.5, 0.06], [0.53, 0.058]], v / k, 1);
      return sec(v, R, R2, (-0.056 * (1 - ease(-0.02, 0.27, v / k))) * k);
    });
    const re = between(0.065, 0.056, ease(0.4, 0.52, end / k)); A.push(sec(end - 0.004 * k, re, re * 1.05), sec(end, re * 0.97, re * 1.02), sec(end - 0.002 * k, re * 0.8, re * 0.85));
    const m = [18, 11, 6][lod], last = A.length - 1;
    tube(A, m, { bone: arm, flip, mix: (p) => { const v = tOf(p); return v < 0.1 * k ? [B.chest, 0.7 * (1 - ease(-0.04 * k, 0.08 * k, v))] : [fore, ease(el - 0.042 * k, el + 0.042 * k, v)]; }, rough: t.rough, bump: far ? undefined : (dg, i) => { const v = tOf(A[i].c) / k; return 0.035 * Math.sin((v * 1000) / 7 + 2 * Math.cos((dg * Math.PI) / 180)) * Math.exp(-(((v - 0.282) / 0.05) ** 2)); },
      color: (i, _j, p) => { const v = tOf(p) / k; return i === last ? mul(cloth, 0.4) : i === last - 1 ? mix(cloth, edge, 0.5) : mul(mix(cloth, edge, 0.06 + 0.12 * ease(0, -0.03, v)), 1 - 0.22 * Math.exp(-(((v - 0.282) / 0.03) ** 2))); } });
    // the white cuff, the wrist
    const cf = rgb(t.cuff), cr = re * 0.84;
    tube([sec(end - 0.014 * k, cr, cr * 1.04), sec(end + 0.013 * k, cr * 0.98, cr * 1.02), sec(end + 0.0145 * k, cr * 0.95, cr), sec(end + 0.012 * k, cr * 0.8, cr * 0.85)], m, { bone: fore, flip, rough: 0.7, color: (i) => mul(cf, i === 3 ? 0.5 : i === 0 ? 0.7 : 1) });
    if (!far || gems) tube([sec(end - 0.01 * k, 0.042, 0.05), sec(wr - 0.03 * k, 0.039, 0.048), sec(wr + 0.012 * k, 0.037, 0.048)], m, { bone: fore, flip, rough: 0.58, color: () => mul(skin, 0.96) });
    if (gems) {
      const o = P(wr - 0.012 * k, 0, 0), v0: V3 = [0, 0, 1];
      if (far) tube([sec(wr - 0.036 * k, 0.05, 0.058), sec(wr - 0.006 * k, 0.05, 0.058)], 6, { bone: fore, flip, rough: 0.15, color: () => rgb(0xb4cbe6) });
      else diamondWatch(M, fore, { o, a: D, n: N, t: v0 }, { hn: 0.0405 * k, ht: 0.0505 * k, r: 0.0385 * k, band: 0.036 * k, thick: 0.0075 * k }, near ? NEAR : ROOM, gems.band, gems.face);
    }
    // the hand: the back of it broad at the knuckles, four fingers a little curled in to the palm, the thumb in front
    const pal: Sec[] = [sec(wr + 0.002 * k, 0.034, 0.045, 0, 0, 2.3), sec(wr + 0.02 * k, 0.033, 0.052, 0, 0.002, 2.5), sec(wr + 0.05 * k, 0.031, 0.06, -0.001 * k, 0.003, 2.8), sec(wr + 0.08 * k, 0.029, 0.063, -0.002 * k, 0.003, 3), sec(wr + 0.098 * k, 0.025, 0.061, -0.004 * k, 0.003, 3), sec(wr + 0.108 * k, 0.014, 0.05, -0.006 * k, 0.003, 3)];
    const palm = far ? [pal[0], pal[3], { ...sec(wr + 0.155 * k, 0.024, 0.054, -0.012 * k), p: 3 }, { ...sec(wr + 0.186 * k, 0.012, 0.04, -0.022 * k), p: 3 }] : near ? pal : [pal[0], pal[2], pal[4], pal[5]];
    tube(palm, [16, 10, 6][lod], { bone: hand, flip, mix: far ? (p) => [fing, ease(wr + 0.09 * k, wr + 0.11 * k, tOf(p))] : undefined, rough: 0.58, color: (_i, _j, p) => mul(skin, 1 - 0.1 * ease(wr + 0.085 * k, wr + 0.11 * k, tOf(p))) });
    /** a finger: joints along the arm (t, out, z), its thickness at each; round at its tip */
    const finger = (bone: number, J: V3[], r: number, mixTo: number | null) => {
      const S: Sec[] = [], nn = J.length - 1; J.forEach((j, i) => { const a = J[Math.max(0, i - 1)], b = J[Math.min(nn, i + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), w = new THREE.Vector3(...(Math.abs(d.z) > 0.7 ? [0, 1, 0] : [0, 0, 1]) as V3), u = new THREE.Vector3().crossVectors(w, d).normalize(); if (u.x * sd < 0) u.negate(); w.crossVectors(d, u).normalize(); if (w.z < 0) w.negate(); const rr = r * [1.04, 1.08, 1, 0.98, 0.86, 0.5][Math.min(5, i + (nn < 5 ? 6 - J.length : 0))]; S.push({ c: j, u: [u.x, u.y, u.z], w: [w.x, w.y, w.z], a: rr * k, b: rr * k }); });
      const e = J[nn], q = J[nn - 1]; S.push({ ...S[nn], c: [e[0] + (e[0] - q[0]) * 0.12, e[1] + (e[1] - q[1]) * 0.12, e[2] + (e[2] - q[2]) * 0.12], a: 0.0008, b: 0.0008 });
      tube(S, near ? 9 : 6, { bone, flip, mix: mixTo === null ? undefined : (p) => [mixTo, 1 - ease(wr + 0.088 * k, wr + 0.108 * k, tOf(p))], rough: 0.58, color: (i) => mul(skin, i === 0 ? 0.82 : i >= nn - 1 ? 1.02 : 0.97) });
    };
    if (!far) {
      [[0.0465, 0.9, 0.002], [0.0165, 1, 0.0015], [-0.0135, 0.95, 0], [-0.042, 0.8, -0.003]].forEach(([z, l, dz], q) => {
        const f = (v: number, o: number, zz: number) => P(wr + v * k, o * k, (z + zz) * k), len = l as number, cu = 1 + q * 0.12;
        const J = [f(0.088, -0.002, 0), f(0.104, -0.003, 0), f(0.104 + 0.034 * len, -0.009 * cu, dz), f(0.104 + 0.052 * len, -0.017 * cu, dz * 1.5), f(0.104 + 0.072 * len, -0.03 * cu, dz * 2), f(0.104 + 0.082 * len, -0.039 * cu, dz * 2)];
        finger(fing, near ? J : [J[0], J[1], J[2], J[4], J[5]], q === 3 ? 0.0128 : 0.0147, hand);
      });
      const f = (v: number, o: number, zz: number) => P(wr + v * k, o * k, zz * k), J = [f(0.018, -0.004, 0.032), f(0.036, -0.008, 0.05), f(0.062, -0.013, 0.066), f(0.082, -0.017, 0.071), f(0.1, -0.021, 0.071), f(0.11, -0.023, 0.069)];
      finger(thumb, near ? J : [J[0], J[1], J[2], J[3], J[5]], 0.0168, null);
    }

    // ---- the trouser leg, a pressed crease down the front, a satin stripe down the outside
    const th = L ? B.thighL : B.thighR, sh = L ? B.shinL : B.shinR, ft = L ? B.footL : B.footR, lx = y.legX;
    const LEG = [[0.055, 0.079, 0.082, 0.126, -0.002], [0.1, 0.077, 0.08, 0.126, -0.004], [0.2, 0.08, 0.085, 0.125, -0.008], [0.32, 0.086, 0.092, 0.124, -0.008], [0.42, 0.09, 0.095, 0.124, -0.002], [0.5, 0.095, 0.1, 0.123, 0], [0.58, 0.103, 0.109, 0.12, 0], [0.68, 0.106, 0.112, 0.117, 0], [0.76, 0.1, 0.106, 0.112, 0]];
    const lys = cut([0.052, 0.056, 0.075, 0.12, 0.2, 0.3, 0.38, 0.43, 0.468, 0.498, 0.528, 0.57, 0.63, 0.7, 0.76]).map((v) => v * k);
    const LS = lys.map((yy, i): Sec => { const v = Math.max(0.055, yy / k), g = (c: number) => rowAt(LEG, v, c) * k; return { c: [sd * (g(3) + (lx - 0.1248 * k)), yy, g(4)], u: [sd, 0, 0], w: Z, a: g(1) * (i ? 1 : 0.9), b: g(2) * (i ? 1 : 0.9), p: 2.3 }; });
    const knee = (p: V3): [number, number] => [th, ease(y.kneeY - 0.045 * k, y.kneeY + 0.045 * k, p[1])], ln = [24, 14, 8][lod];
    const crease = (dg: number) => 0.05 * Math.exp(-(((dg - 90) / 7) ** 2)) + 0.025 * Math.exp(-(((dg - 270) / 8) ** 2));
    tube(LS, ln, { bone: sh, flip: !flip, mix: knee, rough: t.rough, bump: far ? undefined : (dg, i) => crease(dg) + 0.03 * Math.sin((lys[i] / k) * 90 + 1.6 * Math.cos((dg * Math.PI) / 180)) * Math.exp(-(((lys[i] / k - 0.1) / 0.05) ** 2)), color: (i, j, p) => (i === 0 ? mul(cloth, 0.4) : mul(mix(cloth, edge, 0.05 + 0.4 * Math.exp(-((((j / ln) * 360 - 90) / 9) ** 2)) + (i === 1 ? 0.3 : 0)), 1 - 0.3 * ease(0.66 * k, 0.74 * k, p[1]))) });
    if (!far) surf(M, F, [-1, 1].map((e) => LS.slice(1).map((s): V3 => { const q = (e * 5.2 * Math.PI) / 180, ex = 2 / 2.3; return [s.c[0] + sd * (pw(Math.cos(q), ex) * s.a + 0.0014), s.c[1], s.c[2] + pw(Math.sin(q), ex) * s.b * 0.55]; })), { bone: sh, mix: knee, flip: sd === -1, rough: 0.34, color: () => mix(satin, edge, 0.3) });

    // ---- the shoe: polished black, a low heel, a rounded cap to the toe
    const zb = -0.092 * k, FL = 0.305 * k, SH = [[-0.004, 0.002, 0.03], [0, 0.03, 0.05], [0.03, 0.04, 0.074], [0.12, 0.045, 0.092], [0.3, 0.046, 0.098], [0.46, 0.048, 0.082], [0.62, 0.053, 0.062], [0.76, 0.054, 0.051], [0.88, 0.047, 0.044], [0.96, 0.031, 0.036], [0.995, 0.012, 0.026], [1, 0.002, 0.018]];
    const st = near ? SH : SH.filter((_, i) => (far ? [0, 2, 4, 6, 8, 11].includes(i) : i !== 2 && i !== 6)), sm = [14, 9, 6][lod], shoe = rgb(t.shoe), cx = sd * (lx + 0.004 * k), y0 = 0.013 * k;
    surf(M, F, st.map(([f, w, h]) => Array.from({ length: sm + 1 }, (_, j): V3 => { const q = (j / sm) * Math.PI, x = -pw(Math.cos(q), 0.8) * w * k; return [cx + x + sd * 0.006 * k * f, y0 + pw(Math.sin(q), 0.75) * (h * k - y0), zb + f * FL]; })), { bone: ft, flip: false, rough: 0.2, color: (i, j) => mix(shoe, edge, (j === 0 || j === sm ? 0.05 : 0.12) + (Math.abs(st[i][0] - 0.76) < 0.02 && near ? 0.35 : 0)) });
    const so: V3[][] = st.map(([f, w]) => { const e = (w + Math.min(0.003, w * 0.3)) * k, z = zb + f * FL + (f - 0.5) * 0.006, x = cx + sd * 0.006 * k * f; return [[x - e * 0.9, 0.0005, z], [x - e, 0.004, z], [x - e, y0, z], [x + e, y0, z], [x + e, 0.004, z], [x + e * 0.9, 0.0005, z], [x - e * 0.9, 0.0005, z]]; });
    surf(M, F, so, { bone: ft, flip: true, rough: 0.5, color: (_i, j) => mul(shoe, j === 2 || j === 3 ? 1.6 : 0.7) });
  }
}
