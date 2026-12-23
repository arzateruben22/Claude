// The hand of Luna and Chad on foot, as a distance field at rest (owner, 2026-12-23: "more realistic hands like we had in the first
// versions"): the driver's hand of those versions (src/preview/hands-sdf.ts, whose field and proportions this uses), opened out flat enough
// to paint and to bend. Millimetres, a man's left hand: x toward the thumb, y down the arm from the wrist to the fingertips, z out of
// its back. bake.mjs meshes it, paints it and writes src/onfoot/blocky/hand-data.ts and decals/hand.webp; nothing here is in the game.
import { Field, V3, add, sub, mul, madd, dot, cross, len, norm, rot } from '../../src/preview/hands-sdf';
export { add, sub, mul, madd, dot, cross, len, norm, rot }; export type { V3 };
const DEG = Math.PI / 180;
export const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export interface Seg { at: V3; d: V3; u: V3; l: V3; L: number; w: number; dors: number; palm: number }
/** index, middle, ring, little, thumb: three bones each; `l` points toward the thumb's side */
export const digits: Seg[][] = [];
const P = {
  len: [[43, 25.8, 21.5], [47.5, 29, 23.5], [44, 27, 22.5], [34.5, 20.5, 19.5]],
  halfW: [[9.9, 9.0, 8.1], [10.1, 9.2, 8.3], [9.4, 8.5, 7.7], [8.1, 7.3, 6.7]],
  dors: [[8.2, 6.9, 5.6], [8.4, 7.1, 5.8], [7.8, 6.6, 5.5], [6.8, 5.8, 4.9]],
  palm: [[9.8, 8.4, 7.4], [10.1, 8.6, 7.6], [9.5, 8.2, 7.2], [8.4, 7.2, 6.4]],
  mcp: [[27.5, 86, -1], [8.2, 88.5, 1.2], [-10.8, 83.5, 0], [-27.5, 75, -3.6]] as V3[],
  splay: [6.5, 1.2, -4.5, -11.5], flex: [[11, 15, 9], [12, 17, 10], [13, 19, 11], [14, 20, 11]],
  roll: [6, 1, -5, -11],
};
for (let f = 0; f < 4; f++) {
  const s = P.splay[f] * DEG, segs: Seg[] = []; let at = P.mcp[f], d: V3 = [Math.sin(s), Math.cos(s), 0], u: V3 = rot([0, 0, 1], d, -P.roll[f] * DEG * -1); let l = cross(d, u); if (l[0] < 0) l = mul(l, -1);
  for (let k = 0; k < 3; k++) { const a = P.flex[f][k] * DEG; const nd = norm(add(mul(d, Math.cos(a)), mul(u, -Math.sin(a)))); u = norm(add(mul(u, Math.cos(a)), mul(d, Math.sin(a)))); d = nd; segs.push({ at, d, u, l, L: P.len[f][k], w: P.halfW[f][k], dors: P.dors[f][k], palm: P.palm[f][k] }); at = madd(at, d, P.len[f][k]); }
  digits.push(segs);
}
{ // the thumb: lying beside the hand, its nail out to the side
  const D: V3[] = [norm([0.6, 0.72, -0.35]), norm([0.24, 0.94, -0.25]), norm([0.06, 0.985, -0.17])], L = [44, 37, 32], up: V3 = norm([0.8, -0.25, 0.6]); let at: V3 = [18.5, 17, -8]; const segs: Seg[] = [];
  for (let k = 0; k < 3; k++) { const d = D[k], u = norm(madd(up, d, -dot(up, d))); let l = cross(d, u); segs.push({ at, d, u, l, L: L[k], w: [12.6, 9.9, 9.8][k], dors: [8.6, 7.4, 6][k], palm: [11.5, 9.1, 8.4][k] }); at = madd(at, d, L[k]); }
  digits.push(segs);
}
const G = (v: number, s: number) => Math.exp(-((v / s) ** 2));

export const field = new Field(); field.rim = false; field.kThumb = 9; field.kWeb = 6.5; field.kFF = 1.2;
const Z: V3 = [0, 0, 1], Y: V3 = [0, 1, 0];
/** a bone: its section between the skin over it and under it */
const bone = (s: Seg, g: number, r0: number, r1: number, k: number, from = 0, to = 1) => { const h = (s.dors + s.palm) / 2, off = (s.dors - s.palm) / 2, a = madd(madd(s.at, s.d, s.L * from), s.u, off), b = madd(madd(s.at, s.d, s.L * to), s.u, off * (to === 1 ? r1 : 1)); field.cone(a, b, h * r0, h * r1, s.u, 1, s.w / h, g, k); };
/** the thumb: one long shape through its sections (the driver's, src/preview/hands-sdf.ts addThumb): full at its root, a waist, a broader end
 *  joint, a pad a little flattened, and a tip that narrows. Which bone and how far along it; half across; over and under the bone's line */
function thumb(S: Seg[]) {
  const at = ([[1, 0, 10.9, 8.2, 10.4], [1, 0.5, 9.3, 7.0, 8.8], [2, 0, 9.9, 7.3, 8.5], [2, 0.38, 9.9, 6.5, 8.2], [2, 0.68, 8.7, 5.5, 7.4], [2, 0.84, 6.6, 4.2, 5.6]] as const).map(([k, t, w, d, p]) => { const s = S[k]; return { p: madd(madd(s.at, s.d, s.L * t), s.u, (d - p) / 2), h: (d + p) / 2, w, s }; });
  for (let i = 0; i + 1 < at.length; i++) { const a = at[i], b = at[i + 1]; field.cone(a.p, b.p, a.h, b.h, a.s.u, 1, a.w / a.h, 1, 5, 0, b.w / b.h); }
  const e = S[2], q = S[1]; field.ell(madd(madd(e.at, e.d, e.L * 0.5), e.u, -4.2), e.d, e.u, 11.5, 4.6, 8.4, 1, 4.5); field.ell(madd(e.at, e.u, 0.5), e.d, e.u, 7, 7.3, 9.9, 1, 5); field.ell(madd(madd(q.at, q.d, q.L * 0.42), q.u, -4.6), q.d, q.u, 13, 4.4, 7.6, 1, 6);
}
for (let f = 0; f < 5; f++) {
  const S = digits[f], g = f === 4 ? 1 : 2 + f, T = f === 4;
  if (T) { thumb(S); break; }
  for (let k = 0; k < 3; k++) {
    const s = S[k], tip = k === 2; bone(s, g, k === 0 ? 1.03 : 1.0, tip ? 0.8 : 0.93, 5, k === 0 ? -0.12 : 0, tip ? 0.7 : 1);
    // the pads under the bones, the fingertip's fuller one, and its round end
    if (!tip) field.ell(madd(madd(s.at, s.d, s.L * (k === 0 ? 0.56 : 0.5)), s.u, -s.palm * 0.52), s.d, s.u, s.L * 0.34, s.palm * 0.56, s.w * 0.84, g, 5);
    else { field.ell(madd(madd(s.at, s.d, s.L * 0.55), s.u, -s.palm * 0.36), s.d, s.u, s.L * 0.46, s.palm * 0.72, s.w * 0.93, g, 5); field.ell(madd(madd(s.at, s.d, s.L * 0.68), s.u, -0.6), s.d, s.u, s.L * 0.33, s.dors * 0.86, s.w * 0.86, g, 4); }
    // the knuckles: a little wider and higher than the bones between them
    if (k > 0) field.ell(madd(s.at, s.u, (s.dors - s.palm) / 2 + 0.7), s.d, s.u, s.w * 0.92, (s.dors + s.palm) / 2 + 0.25, s.w * 1.055, g, 4);
  }
}
// ---- the thumb's own metacarpal and the ball of it
{ const s = digits[4][0], q = digits[4][1]; field.cone(madd(s.at, s.d, 2), madd(madd(s.at, s.d, s.L), s.u, -1), 11.5, 9.4, s.u, 0.9, 1.08, 1, 8); void q;
  field.ell([20.5, 34, -14.5], norm([0.42, 0.88, -0.08]), Z, 29, 12.5, 15, 1, 12); field.ell([27, 47, -13], norm([0.55, 0.8, -0.1]), Z, 19, 9.5, 11, 1, 10); }
// ---- the palm: the wrist, the bones to each knuckle, the heel on the little finger's side, the pads under the fingers
const wr = (y: number, w: number, d: number, z: number) => ({ y, w, d, z });
const W = [wr(-34, 27.8, 20.2, 0), wr(-14, 26.6, 18.6, 0), wr(0, 27.0, 18.2, -0.4), wr(14, 28.8, 17.2, -1.6), wr(28, 31, 15.2, -2.6)];
for (let i = 0; i < W.length - 1; i++) { const a = W[i], b = W[i + 1]; field.cone([0, a.y, a.z], [0, b.y, b.z], a.d, b.d, Z, 1, a.w / a.d, 0, 10, 0, b.w / b.d); }
const MC0: V3[] = [[15, 16, 0.5], [5, 15, 2], [-6, 14.5, 1.5], [-15.5, 14, -1]];
P.mcp.forEach((m, f) => {
  field.cone(MC0[f], [m[0], m[1] - 5, m[2] - 4.2], 11.5, [10.8, 11.2, 10.4, 9.2][f], Z, 1, 1.12, 0, 9);
  field.ell(add(m, [0, -1, 0.1]), digits[f][0].d, digits[f][0].u, 11.5, [9.2, 9.7, 8.9, 7.7][f], [9.6, 9.8, 9, 8][f], 0, 6);
  field.ell(add(m, [0, 5, -7.5]), Y, Z, 11, 6.6, [10.2, 10.4, 9.6, 8.4][f], 0, 7);
  // the tendon to it, just under the skin
  const a = add(MC0[f], [0, 0, 11.0]), b = add(m, [0, -7, [7.6, 8.2, 7.4, 6.2][f]]); field.cone(a, b, 1.5, 1.9, Z, 1, 1.1, 0, 3.4);
});
field.ell([-20, 34, -10.5], norm([-0.18, 1, 0]), Z, 31, 12, 12.6, 0, 12);
field.ell([3, 52, -4], Y, Z, 34, 10.4, 30, 0, 10);
// the first web: the muscle between thumb and forefinger on the back, the fold under it
field.ell([30, 53, -5.5], norm([0.28, 0.95, 0]), Z, 19, 7.2, 9.2, 0, 9); field.ell([36, 55, -11], norm([0.5, 0.82, -0.2]), Z, 12.5, 5, 8.2, 0, 8);
// the wrist's own bones: the ulna's head on the little finger's side, the hollow by the thumb
field.ell([-17, -13, 11.5], Y, Z, 10, 7.6, 7.6, 0, 8);
field.finalize();

/** a point's place on a bone: along it from its joint, aside (toward the thumb), out of its back */
export const on = (s: Seg, p: V3): V3 => { const q = sub(p, s.at); return [dot(q, s.d), dot(q, s.l), dot(q, s.u)]; };
/** which digit a point is nearest, and how far: 0..3 the fingers, 4 the thumb */
export const near = (p: V3) => { let b = 0, d = 1e9; for (let f = 0; f < 5; f++) { const g = field.groupDist(f === 4 ? 1 : 2 + f, p[0], p[1], p[2]); if (g < d) { d = g; b = f; } } return { f: b, d }; };
export const palmDist = (p: V3) => field.groupDist(0, p[0], p[1], p[2]);

// ---- the nails
export const NAIL = [0.5, 0.5, 0.5, 0.5, 0.47].map((v, f) => { const s = digits[f][2]; return { half: s.w * (f === 4 ? 0.7 : 0.76), from: s.L * (0.94 - v), to: s.L * 0.93 }; });
/** how far inside a nail's outline (1 in the middle, 0 at its edge), rounded at its root */
export const nailIn = (f: number, a: number, c: number) => { const n = NAIL[f], v = (a - n.from) / (n.to - n.from), root = n.from + (n.half * 0.42) * (c / n.half) ** 2; return Math.min((n.half - Math.abs(c)), a - root, v > 1.3 ? -1 : 9); };

/** a line through its points, eased round its corners, and how it dies away toward its ends */
const curves = new Map<number[][], number[][]>();
const curve = (P: number[][]) => { const key = JSON.stringify(P) as unknown as number[][]; const had = curves.get(key); if (had) return had; let Q = P; for (let r = 0; r < 3; r++) { const R = [Q[0]]; for (let i = 0; i < Q.length - 1; i++) { const [a, b] = [Q[i], Q[i + 1]]; R.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } R.push(Q[Q.length - 1]); Q = R; } curves.set(key, Q); return Q; };
const ends = (P: number[][], p: V3) => Math.min(1, ease(0, 9, Math.hypot(p[0] - P[P.length - 1][0], p[1] - P[P.length - 1][1])) + 0.05) * Math.min(1, ease(0, 6, Math.hypot(p[0] - P[0][0], p[1] - P[0][1])) + 0.3);

/** the skin with its folds: what the first field has, less the lines a hand bends along */
const lines = (v: number, at: number[], w: number) => { let m = 0; for (const a of at) m = Math.max(m, G(v - a, w)); return m; };
export function detail(p: V3): { cut: number; line: number; red: number; h: number } {
  const n = near(p), T = n.f === 4; let cut = 0, line = 0, red = 0, h = 0;
  const web = T ? ease(1, 7, palmDist(p)) : ease(-2, 3, palmDist(p));
  if (n.d < 3.5) for (let k = T ? 1 : 0; k < 3; k++) {
    const s = digits[n.f][k], [a, c, z] = on(s, p), q = c / s.w, back = ease(-0.1, 0.45, z / s.dors), front = ease(0.05, -0.5, z / s.palm) * (k === (T ? 1 : 0) ? web : 1) * (0.55 + 0.45 * ease(1, 0.2, Math.abs(q)));
    if (k > 0 && Math.abs(a) < 12) {
      // the slack skin over a finger's joint: short curved folds, closest over its middle
      const big = k === 1, arc = a + Math.sign(a || 1) * 0.16 * c * c / s.w + 0.25 * Math.sin(c * 0.9 + n.f), side = ease(1.02, 0.55, Math.abs(q));
      const L = big ? lines(arc, [-4.6, -2.5, -0.7, 1.1, 3.0], 0.42) * G(a, 5.2) : lines(arc, [-2.4, -0.5, 1.5], 0.4) * G(a, 3.4);
      line = Math.max(line, L * back * side * (big ? 1 : 0.72)); cut += L * back * side * (big ? 0.34 : 0.22); red = Math.max(red, back * G(a, big ? 6.5 : 5) * (big ? 0.6 : 0.42) * side);
      // underneath, the deep line it closes on (the middle joint has two)
      const u = big ? lines(a, [-1.5, 1.9], 0.5) : lines(a, [-0.6], 0.5); line = Math.max(line, u * front * 0.5); cut += (u * 0.32 + G(a, 3.6) * 0.5) * front;
    }
    if (k === 0) { const u = lines(a, [s.L * 0.44, s.L * 0.44 + 2.4], 0.5) * front; line = Math.max(line, u * 0.42); cut += u * 0.28 + G(a - s.L * 0.46, 3.6) * front * 0.45; }
    if (k === 2) {
      red = Math.max(red, ease(s.L * 0.45, s.L * 0.95, a) * 0.5 * (T ? 0.8 : 1));
      const i = nailIn(n.f, a, c); if (z > 0) { cut += 0.85 * ease(-0.15, 0.55, i) - 0.42 * G(i + 0.75, 0.75) * (a < NAIL[n.f].to - 0.5 ? 1 : 0); line = Math.max(line, 0.5 * G(i + 0.1, 0.34)); }
    }
  }
  // the knuckles of the hand: pink, a few soft wrinkles; the hollows between
  for (let f = 0; f < 4; f++) { const s = digits[f][0], [a, c, z] = on(s, p); if (z > 0 && Math.abs(a) < 16 && Math.abs(c) < 14) { const g = G(a, 7.5) * G(c, 7); red = Math.max(red, g * 0.5); const arc = a + 0.05 * c * c; line = Math.max(line, lines(arc, [-3.4, -0.6, 2.4], 0.42) * G(a, 4.4) * G(c, 5) * 0.34); } }
  // the palm's lines
  const palmar = palmDist(p) < 3.2 && !(T && n.d < palmDist(p) - 1.5) ? ease(97, 80, p[1]) : 0;
  if (p[2] < -4 && palmar > 0) {
    const poly = (P0: number[][]) => { const P = curve(P0); let d = 1e9; for (let i = 0; i < P.length - 1; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - ay) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(p[0] - ax - ex * t, p[1] - ay - ey * t)); } return d; };
    const f = ease(-3, -9, p[2]); for (const [P, k] of [[[[-34, 66], [-20, 72], [-4, 76], [10, 81], [17, 88]], 1], [[[33, 66], [20, 65], [4, 60], [-12, 52], [-22, 45]], 0.85], [[[33, 66], [22, 60], [12, 48], [6, 34], [4, 20], [6, 10]], 1]] as [number[][], number][]) { const g = G(poly(P), 0.75) * f * k * palmar * ends(P, p); line = Math.max(line, g * 0.8); cut += g * 0.55; }
    red = Math.max(red, 0.3 * ease(-6, -14, p[2]) * palmar);
  }
  // where the hand bends at the wrist, underneath
  if (p[2] < 0) { const g = lines(p[1] + 0.004 * p[0] * p[0], [-3.5, 2.5], 0.6) * ease(-2, -10, p[2]); line = Math.max(line, g * 0.6); cut += g * 0.3; }
  // the veins over the back
  if (p[2] > 2 && p[1] > -20 && p[1] < 78) { for (const V of [[[-16, 0], [-20, 28], [-19, 52], [-19, 70]], [[-19, 40], [-6, 56], [-1, 72]], [[14, 4], [12, 26], [18, 48], [18, 70]], [[12, 26], [0, 44], [-6, 56]]]) { let d = 1e9; for (let i = 0; i < V.length - 1; i++) { const ex = V[i + 1][0] - V[i][0], ey = V[i + 1][1] - V[i][1], t = Math.max(0, Math.min(1, ((p[0] - V[i][0]) * ex + (p[1] - V[i][1]) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(p[0] - V[i][0] - ex * t + Math.sin(p[1] * 0.21) * 0.9, p[1] - V[i][1] - ey * t)); } h = Math.max(h, G(d, 1.7) * ease(2, 6, p[2])); } }
  return { cut, line, red, h };
}
export const skin = (x: number, y: number, z: number) => field.free(x, y, z, null, 0);
/** two fingers that lie together are still two: past the web a hair's gap is kept between them, so they part cleanly as they move */
const apart = (p: V3) => { let a = 1e9, b = 1e9, f0 = 0; for (let f = 0; f < 4; f++) { const g = field.groupDist(2 + f, p[0], p[1], p[2]); if (g < a) { b = a; a = g; f0 = f; } else if (g < b) b = g; } if (b > 4) return -9; const s = digits[f0][0], along = dot(sub(p, s.at), s.d); return (0.75 - (b - a) * 0.7) - 6 * (1 - ease(s.L * 0.5, s.L * 0.72, along)); };
export function solid(p: V3) { const d = skin(p[0], p[1], p[2]); if (d > 4 || d < -5) return d; const e = detail(p); return Math.max(d + e.cut - 0.3 * e.h, apart(p)); }
