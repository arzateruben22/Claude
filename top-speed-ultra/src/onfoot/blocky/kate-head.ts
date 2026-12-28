// Kate's head (owner, 2026-12-28; owner-refs/images/cast-targets-2026-12-28/04-Kate-*.png): a soft face with large blue-grey eyes,
// and sandy hair swept back from a parting on her left into a low, wavy ponytail, two loose strands beside the face. The ruler is
// kate.ts PX: x out from the middle (her left +), y up from the chin, z forward from the middle of the neck.
import { MeshBuild, V3 } from './geo';
import { rgb, mixc, mulc, clamp, put, type Lod, type Frame } from './luna-cloth';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { KIND, PLAIN_UV } from './luna-paint';
import { faceUV, inEye, inMouth, inNose, EYE, EX, linerTop, WING, LIPS, shutLine } from './kate-paint';

const G = (v: number, s: number) => Math.exp(-((v / s) ** 2)), TAU = Math.PI * 2;
export interface KateHair { hair: number; light: number; dark: number; tie: number }
// ------------------------------------------------------------------------------------------------ the face
/** the mask's rings: y; half its width; how far forward its front is */
const MASK = [[-1, 3, 40], [0, 9, 50], [1, 13, 54.5], [2.5, 17, 58], [5, 23, 60.4], [8, 28, 61.6], [12, 33.4, 62.4], [16, 37.4, 63], [20, 40.4, 63.6], [25, 43.2, 64.4], [30, 45.4, 65.1], [36, 46.6, 65.4], [44, 48.6, 65.2], [52, 49.8, 64.6], [60, 50.2, 64], [70, 50, 64], [78, 49.6, 65.2], [88, 49, 67.2], [98, 48, 67.8], [108, 46, 66.8], [118, 42.6, 64.4], [128, 37.6, 60.4], [142, 27, 50]];
/** the nose: small, its tip turned up a little: y; how far it stands out; half its width */
const NOSE = [[37, 0, 7], [39.4, 2.6, 7.2], [41.4, 6.8, 7.6], [44, 9.8, 7.6], [46.8, 11.2, 7.2], [49.4, 10, 6.8], [52.6, 7.2, 6.8], [57, 4.4, 7.2], [62, 2.4, 8], [68, 1, 9], [76, 0.2, 9], [84, 0, 10]];
const P_FACE = 2.55;
function relief(x: number, y: number, down = false): number {
  const X = Math.abs(x); let z = 0;
  if (y > 37 && y < 84) { const h = at(NOSE, y, 1), w = at(NOSE, y, 2); z += h * Math.pow(Math.max(0, 1 - smooth(0, 1.4, X / w)), 1.2); z += 1.9 * G(X - 5.6, 2.8) * G(y - 43.4, 3) - 0.4 * G(X - 9.6, 1.6) * G(y - 43.2, 3); }
  z -= 0.5 * G(X, 1.6) * smooth(32, 34, y) * smooth(39, 36.5, y);
  if (X < 24 && y > 14 && y < 38) {
    const k = Math.min(20.6, X), top = at(LIPS, k, 1), m = at(LIPS, k, 2), bot = at(LIPS, k, 3), s = 1 - (k / 20.6) ** 2.4, up = clamp((y - m) / Math.max(0.4, top - m)), lo = clamp((m - y) / Math.max(0.4, m - bot));
    if (y >= m) z += (0.2 + 2.5 * s) * Math.sqrt(Math.max(0, 1 - (up * 0.98 - 0.12) ** 2)) * smooth(top + 1.8, top - 0.4, y) * smooth(22.5, 18.5, X); else z += (0.2 + 2.7 * s) * Math.sqrt(Math.max(0, 1 - ((lo - 0.38) / 0.66) ** 2)) * smooth(bot - 2, bot + 0.6, y) * smooth(22.5, 18.5, X);
    z -= (0.8 * s + 0.4) * G(y - m, 1.1) * smooth(22, 19, X) + 0.6 * G(X, 12) * G(y - 16.6, 2.8) + 0.5 * G(X - 21.8, 2.6) * G(y - 32.8, 2.8);
  }
  z += 1.4 * G(X, 12) * G(y - 7.5, 6) + 2.6 * G(X - 30, 14) * G(y - 41, 14) + 0.8 * G(X - 28, 11) * G(y - 24, 12);
  if (y > 40 && y < 108) {
    z -= 1.2 * G(X - 13, 8) * G(y - 70, 9) + 1.8 * G(X - 27, 14) * G(y - 72, 11); z += 0.7 * G(X - 26, 19) * G(y - 95, 7);
    if (X > 8 && X < 48) {
      const k = clamp(X, EX[0], EX[1]), lo = at(EYE, k, 1), up = at(EYE, k, 2), ball = 4.8 * Math.max(0, 1 - ((X - 25) / 23) ** 2) ** 1.5 * Math.max(0, 1 - ((y - 66) / 24) ** 2) ** 2; z += ball * smooth(8.4, 14, X) * smooth(48, 40, X);
      if (down) return z + 0.5 * smooth(-0.5, 1, y - shutLine(X)) * G(y - shutLine(X) - 1, 6) * smooth(11, 16, X) * smooth(47, 40, X);
      z -= 1.3 * smooth(lo - 0.6, lo + 0.5, y) * smooth(up + 0.7, up - 0.4, y) * smooth(9.8, 12.4, X) * smooth(41.6, 38.6, X);
      z += (0.9 * G(y - up - 1.6, 1.6) - 0.9 * G(y - up - 4.6, 1)) * smooth(11, 16, X) * smooth(47, 40, X) + 0.4 * G(y - lo + 1.2, 1.1) * smooth(12, 17, X) * smooth(43, 38, X);
    }
  }
  return z;
}
export function faceAt(x: number, y: number, off = 0, down = false): V3 { const a = at(MASK, y, 1), f = at(MASK, y, 2), k = Math.min(0.999, Math.abs(x) / a); return [x, y, f * Math.pow(1 - Math.pow(k, P_FACE), 1 / P_FACE) + relief(x, y, down) + off]; }

/** her face's and lashes' points: the first of them, and where all of them are and look with the eyes shut */
export interface Lids { from: number; pos: number[]; nrm: number[] }
function face(M: MeshBuild, f: Frame, lod: Lod, bone: number): Lids {
  const half = lod === 0 ? [0, 1.3, 2.6, 3.9, 5.2, 6.5, 7.8, 9.2, 10.6, 12, 13.6, 15.2, 16.8, 18.4, 20, 21.8, 23.6, 25.4, 27.2, 29, 30.8, 32.6, 34.4, 36.2, 38, 39.8, 41.4, 43, 44.6, 46.2, 47.6, 48.8, 49.5, 49.95] : lod === 1 ? [0, 3, 6, 8.5, 11, 14.5, 18, 22, 26, 30, 34, 38, 41.5, 45, 48, 49.9] : [0, 7, 12, 22, 34, 43, 49.9];
  const ys = lod === 0 ? [-1, -0.4, 0, 0.6, 1.4, 2.4, 3.6, 5, 6.6, 8.4, 10.4, 12.6, 14.8, 16.8, 18.4, 19.8, 21.4, 23, 24.4, 25.6, 26.6, 27.4, 28.2, 29.2, 30.4, 31.6, 32.8, 34.2, 35.8, 37.4, 38.8, 40.2, 41.6, 43.2, 45, 47, 49.2, 51.6, 53.2, 54.4, 55.4, 56.6, 58, 60, 62.4, 64.8, 67.2, 69.6, 71.8, 73.4, 74.8, 76, 77, 78, 79.2, 80.4, 81.8, 83.6, 86, 88.6, 91.4, 95, 99, 104, 109, 114, 119, 124, 129, 135, 142] : lod === 1 ? [-1, 0, 2.5, 8, 14.5, 19, 24, 27.2, 29.5, 32.5, 36, 39.5, 42.5, 46.5, 51, 55, 60, 65, 70, 74, 77, 80.5, 86, 92, 100, 110, 121, 131, 142] : [-1, 2.5, 12, 24, 34, 46, 54, 66, 78, 100, 116, 142];
  const cols = [...half.slice(1).reverse().map((v) => -v), ...half];
  const grid = (down: boolean) => cols.map((c) => ys.map((y): V3 => { const x = (c / 50) * at(MASK, y, 1), p = faceAt(x, y, 0, down), side = 1 - p[2] / Math.max(1, at(MASK, y, 2)); return [p[0] * (y < 0 ? 0.7 : 1), y + (y < 0 ? 0.6 : 0) + 3 * smooth(0.3, 0.95, side) * smooth(26, 2, y), p[2] + y * (y < 0 ? 16 : 0)]; })), P = grid(false), from = M.verts, S = new MeshBuild(PLAIN_UV);
  const box = (i: number, j: number, t: (x: number, y: number) => boolean) => { for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) if (!t(P[a][b][0], P[a][b][1])) return false; return true; };
  const kind = P.map((c, i) => c.map((_, j) => (i > P.length - 2 || j > ys.length - 2 ? 0 : box(i, j, inEye) ? 1 : box(i, j, inNose) ? 3 : box(i, j, inMouth) ? 2 : 0))), map = [faceUV.front, faceUV.eye, faceUV.mouth, faceUV.nose].map((g) => (p: V3) => g(p[0], p[1]));
  for (const [m, g] of [[M, P], [S, grid(true)]] as const) put(m, f, g, { bone, soft: 1, about: [0, 60, 0], color: () => [1, 1, 1], uv: (i, j) => map[kind[i][j]], face: (i, j) => kind[i][j] === 1 || kind[i][j] === 2, rough: (i, j) => { const [x, y] = P[i][j], X = Math.abs(x); return X > 13 && X < 40 && y > at(EYE, X, 1) && y < at(EYE, X, 2) ? 0.9 : 0.66; } });
  // the lashes: a thick soft fringe at the outer half of the lid, and where each lies when the lid is down
  const ink = rgb(0x120c0e), nl = [5, 2, 0][lod], rows = lod ? [0, 0.5, 1] : [0, 0.3, 0.65, 1];
  for (const sd of [1, -1]) for (let i = 0; i < nl; i++) {
    const s = (i + 0.5) / nl, x = lerp(35, 45, s), y = (x > EX[1] ? WING(x) : linerTop(x)) - 0.6, len = lerp(1.6, 4.4, smooth(0, 0.8, s)) * [1, 0.8, 1.1][i % 3], out = lerp(0.3, 0.95, s), w = lerp(0.42, 0.62, s), kx = clamp(x, 12, 42), a = faceAt(sd * x, y, 0.15), b = faceAt(sd * kx, shutLine(kx), 0.35, true);
    const open = rows.map((t): V3 => [a[0] + sd * out * len * (0.3 * t + 0.6 * t * t), a[1] + lerp(0.9, 0.6, s) * len * (0.42 * t + 0.5 * t * t), a[2] + len * 0.5 * Math.sin(t * 1.5)]), shut = rows.map((t): V3 => [b[0] + sd * out * len * 0.75 * (0.4 * t + 0.5 * t * t), b[1] - len * (0.6 * t - 0.3 * t * t), b[2] + len * 0.6 * Math.sin(t * 1.3)]);
    const rib = (L: V3[]) => [-1, 1].map((g) => L.map((q, j): V3 => { const p = L[Math.max(0, j - 1)], n = L[Math.min(L.length - 1, j + 1)], dx = n[0] - p[0], dy = n[1] - p[1], l = Math.hypot(dx, dy) || 1, h = w * (1 - rows[j] ** 1.5) * g; return [q[0] + (dy / l) * h * sd, q[1] - (dx / l) * h * sd, q[2]]; }));
    for (const flip of [sd < 0, sd > 0]) { const o = { bone, flip, rough: 0.9, color: () => ink }; put(M, f, rib(open), o); put(S, f, rib(shut), o); }
  }
  return { from, pos: S.pos, nrm: S.nrm };
}
/** an ear, half under the hair: a shell with its rim and its hollow */
function ear(M: MeshBuild, f: Frame, lod: Lod, bone: number, sd: number, skin: ReturnType<typeof rgb>) {
  if (lod === 2) return; const n = lod ? 10 : 22, R = lod ? [0, 0.8, 1, 0.9] : [0, 0.45, 0.72, 0.88, 1, 0.98, 0.86], H = lod ? [-1, 3.4, 3, -3] : [-0.6, -0.8, 1.2, 4, 3.6, 1.4, -4];
  put(M, f, Array.from({ length: n + 1 }, (_, i) => R.map((r, j): V3 => { const q = (i / n) * TAU, u = Math.cos(q) * (Math.sin(q) > 0 ? 9.4 : 7), v = Math.sin(q) * (Math.sin(q) > 0 ? 13 : 14.5), o = H[j] * (0.7 + 0.3 * Math.sin(q)); return [sd * (48.5 + o + 0.16 * -(u * r - 4)), 57 + v * r, 1 - u * r - 0.12 * v * r]; })), { bone, wrap: true, faces: [sd, 0, 0.2], soft: 1, rough: 0.62, color: (_i, j) => mulc(skin, [0.78, 0.76, 0.9, 1, 1, 0.94, 0.8][lod ? j * 2 : j]) });
}

// ------------------------------------------------------------------------------------------------ the hair
/** the hair's outer shape over the head: y; half its width; its front; its back */
const HULL = [[-8, 26, -4, -50], [4, 36, -4, -62], [16, 45, -3, -70], [32, 54, 6, -76], [50, 63, 26, -80], [70, 70, 46, -82], [90, 71.5, 62, -82], [106, 68.5, 66.5, -79], [122, 62.5, 68, -73], [136, 53, 62, -63], [146, 41, 49, -50], [153, 26.5, 32, -34], [157, 8, 8, -12]];
const C0: V3 = [0, 72, -10], unit = (p: V3): V3 => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; }, add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => add(a, b, -1), cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const inHull = (p: V3) => { if (p[1] > 156.8 || p[1] < -7.9) return false; const d = p[2] - C0[2], r = d > 0 ? at(HULL, p[1], 2) - C0[2] : C0[2] - at(HULL, p[1], 3); return (Math.abs(p[0]) / at(HULL, p[1], 1)) ** 2.15 + (Math.abs(d) / Math.max(2, r)) ** 2.15 < 1; };
const onHull = (d: V3): V3 => { let a = 8, b = 200; for (let i = 0; i < 20; i++) { const r = (a + b) / 2; if (inHull(add(C0, d, r))) a = r; else b = r; } return add(C0, d, a); };
/** the parting, on her left, from the crown to the forehead (0 to PARTED), then where the hair starts round the face to the nape (to 1) */
const PARTED = 0.26, KNOT: V3 = [0, 12, -72], FRONT = [20, 120.5], CROWN: V3 = unit([2, 88, -34]);
const EDGE_R = [[0.26, -20, 120.5], [0.32, -10, 121.5], [0.39, 5, 119], [0.46, 20, 112.5], [0.52, 32, 102.5], [0.57, 40, 91], [0.61, 45.5, 78]], EDGE_L = [[0.26, 20, 120.5], [0.32, 23, 118.5], [0.39, 28, 113.5], [0.46, 33.5, 106.5], [0.52, 38, 98], [0.57, 43, 87], [0.61, 46, 77]], NAPE = [[0.61, 46, 77, 8], [0.67, 50.5, 72, 0], [0.74, 51, 62, -10], [0.81, 48, 45, -23], [0.88, 38, 24, -38], [0.94, 24, 9, -46], [1, 0, 4, -50]];
const edgeAt = (sd: number, e: number): V3 => {
  if (e <= PARTED) { const k = e / PARTED, f = unit(sub(faceAt(FRONT[0], FRONT[1], 1), C0)), d = unit([0, 1, 2].map((i) => lerp(CROWN[i], f[i], k)) as V3), o = onHull(d), g = add(o, unit(sub(o, C0)), -2.5), q = faceAt(FRONT[0], FRONT[1], 0.4), w = smooth(0.86, 1, k); return [lerp(g[0], q[0], w), lerp(g[1], q[1], w), lerp(g[2], q[2], w)]; }
  const T = sd > 0 ? EDGE_L : EDGE_R; if (e <= 0.61) return faceAt(sd * at(T, e, 1), at(T, e, 2), 0.4);
  const p: V3 = [sd * at(NAPE, e, 1), at(NAPE, e, 2), at(NAPE, e, 3)], q = faceAt(sd * T[6][1], T[6][2], 0.4), k = smooth(0.61, 0.67, e); return [lerp(q[0], p[0], k), lerp(q[1], p[1], k), lerp(q[2], p[2], k)];
};
/** the side of the head each lock goes round, by where it starts: how far out, up, forward */
const ROUND = [[0, 0, 0.45, -0.9], [0.05, 0.3, 0.45, -0.85], [0.13, 0.75, 0.5, -0.5], [0.26, 1, 0.3, 0.3], [0.4, 1, 0.02, 0.26], [0.5, 1, -0.12, 0.12], [0.61, 1, -0.22, -0.06], [0.74, 0.85, -0.3, -0.4], [0.88, 0.5, -0.5, -0.7], [1, 0, -0.55, -0.75]];
export interface KateBones { head: number; tail: [number, number, number] }
type Tan = [number, V3, number];

export function kateHead(M: MeshBuild, f: Frame, lod: Lod, b: KateBones, t: KateHair & { skin: number }) {
  const lids = face(M, f, lod, b.head), skin = rgb(t.skin); for (const sd of [1, -1]) ear(M, f, lod, b.head, sd, skin);
  // the back of her head under the hair: skin below, the hair's own shade where it is covered
  { const D = [[-1, 8, 6], [2, 15, 14], [8, 25, 24], [16, 34, 34], [28, 43, 46], [44, 48.5, 58], [62, 50, 66], [84, 49.6, 68], [106, 46.4, 64], [124, 39.6, 54], [140, 28, 36], [148, 10, 12]], n = [16, 8, 6][lod], hc = mulc(rgb(t.dark), 0.9);
    put(M, f, Array.from({ length: n + 1 }, (_, i) => D.map(([y, a, d]): V3 => { const q = (i / n) * Math.PI; return [Math.cos(q) * a * 0.99, y + (y < 0 ? 3 : 0), 11 - Math.sin(q) ** 0.8 * d]; })), { bone: b.head, about: [0, 70, 10], soft: 1, rough: 0.7, color: (_i, _j, p) => (p[1] > 60 || p[2] < -34 ? hc : mulc(skin, 0.96)) }); }
  const mid = rgb(t.hair), light = rgb(t.light), dark = rgb(t.dark), tangents: Tan[] = [], h0 = M.verts;
  /** the way a lock goes: from the edge round the face, up and over with a little sweep to its own side, to the knot */
  const way = (sd: number, e: number, h: number, lift = 0): V3 => {
    const s = edgeAt(sd, e), a = unit(sub(s, C0)), z = unit(sub(KNOT, C0)), m = unit([sd * at(ROUND, e, 1), at(ROUND, e, 2), at(ROUND, e, 3)]);
    const u = 1 - h, d = unit([0, 1, 2].map((k) => u * u * a[k] + 2 * u * h * m[k] * 1.05 + h * h * z[k]) as V3), o = onHull(d), up = smooth(0, 0.13, h) ** 0.7, pull = smooth(0.8, 1, h), n = unit(sub(o, C0)), q = add(o, n, lift * smooth(0.02, 0.24, h) * (1 - pull)), r: V3 = [lerp(s[0], q[0], up), lerp(s[1], q[1], up), lerp(s[2], q[2], up)];
    return [lerp(r[0], KNOT[0] + (r[0] - KNOT[0]) * 0.16, pull), lerp(r[1], KNOT[1] + (r[1] - KNOT[1]) * 0.16, pull), lerp(r[2], KNOT[2], pull * 0.9)];
  };
  const tangent = (L: V3[], j: number) => unit(sub(L[Math.min(L.length - 1, j + 1)], L[Math.max(0, j - 1)]));
  // the hair over the head: broad soft locks side by side, dark where two meet
  const hs = [[0, 0.02, 0.045, 0.08, 0.13, 0.19, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.96, 1], [0, 0.05, 0.13, 0.26, 0.42, 0.58, 0.74, 0.9, 1], [0, 0.12, 0.35, 0.65, 1]][lod];
  const locks: [number, number][] = [[0, 0.09], [0.09, 0.18], [0.18, 0.26], [0.26, 0.36], [0.36, 0.46], [0.46, 0.54], [0.54, 0.62], [0.62, 0.72], [0.72, 0.85], [0.85, 1]], per = [6, 3, 1][lod];
  for (const sd of [1, -1]) {
    const cols: { e: number; q: number; l: number }[] = []; locks.forEach(([a, z], l) => { for (let i = 0; i <= per; i++) if (i || !l) cols.push({ e: lerp(a, z, i / per), q: i / per, l }); });
    const P = cols.map(({ e, q, l }) => hs.map((h): V3 => way(sd, e, h, lod === 2 ? 1 : 3.4 * Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 2)) * (0.8 + 0.4 * ((l * 7) % 3) / 2) - 1 + 1.8 * Math.sin(h * 9 + l * 2.1) * smooth(0.2, 0.5, h))));
    put(M, f, P, { bone: b.head, about: C0, rough: 0.6, uvij: (i, j) => [KIND.hair + (sd > 0 ? 0 : 8) + cols[i].e * 2.8, hs[j] * 0.8], color: (i, j) => {
      const { q, l } = cols[i], gap = lod === 2 ? 1 : smooth(0, 0.3, Math.min(q, 1 - q)), h = hs[j]; tangents.push([M.verts, tangent(P[i], j), 0.5 * gap * smooth(0.05, 0.3, h) * smooth(1, 0.7, h)]);
      return mulc(mixc(mixc(dark, mid, lerp(0.45, 1, gap)), light, (0.36 + 0.3 * (((l * 5) % 4) / 3)) * G(h - 0.36, 0.24) * gap), lerp(0.82, 1, smooth(0, 0.08, h)) * lerp(1, 0.82, smooth(0.78, 1, h))); } });
  }
  /** a lock of its own: along a line of places, so wide and so thick, flat side out, thinning to its tip */
  const lock = (L: V3[], w: (s: number) => number, th: number, o: { bone?: number | ((p: V3) => number); mix?: (p: V3) => [number, number] | null; seed: number; out?: (p: V3) => V3; tone?: number; m?: number }) => {
    const m = o.m ?? [8, 5, 3][lod], T = L.map((_, j) => tangent(L, j)), P = L.map((p, j) => { const s = j / (L.length - 1), n0 = unit(o.out ? o.out(p) : sub(p, C0)), sx = unit(cross(T[j], n0)), n = cross(sx, T[j]), W = w(s); return Array.from({ length: m + 1 }, (_, i): V3 => { const q = (i / m) * TAU, x = Math.cos(q) * W, y = Math.sin(q) * W * th * (1 + 0.16 * Math.cos(q * 3 + o.seed)); return add(add(p, sx, x), n, y); }); });
    put(M, f, P, { bone: o.bone ?? b.head, mix: o.mix, wrapJ: true, about: ((p: V3) => { let best = L[0], d = 1e9; for (const q of L) { const e = Math.hypot(...sub(p, q)); if (e < d) { d = e; best = q; } } return best; }), rough: 0.6, uvij: (i, j) => [KIND.hair + 16 + o.seed * 0.37 + Math.abs(j / m - 0.5) * 0.75, (i / (L.length - 1)) * 0.6 + o.seed * 0.2], color: (i, j) => {
      const q = (j / m) * TAU, s = i / (L.length - 1), up = 0.5 + 0.5 * Math.sin(q); tangents.push([M.verts, T[i], 0.6 * up]); return mulc(mixc(mixc(dark, mid, 0.4 + 0.6 * up), light, clamp((0.24 + 0.34 * smooth(0.2, 1, s)) * up)), o.tone ?? 1); } });
  };
  const line = (n: number, g: (s: number) => V3) => Array.from({ length: n + 1 }, (_, i) => g(i / n)), N = [16, 8, 4][lod];
  // the loose strands beside the face, one longer and one short each side, in an easy S
  const loose: [number, number, V3[], number][] = [[-1, 6.6, [[-40, 100, 50], [-51, 82, 45], [-56, 58, 40], [-52, 34, 41], [-46, 12, 44], [-47, -8, 46], [-55, -24, 45]], 1], [1, 6.2, [[42, 99, 48], [54, 80, 44], [59, 56, 39], [57, 32, 40], [51, 10, 43], [51, -10, 46], [45, -28, 47]], 2], [-1, 3.4, [[-46, 86, 38], [-56, 66, 38], [-56, 42, 38], [-52, 20, 39], [-55, 4, 40]], 3], [1, 3.2, [[46, 86, 38], [56, 64, 38], [57, 42, 38], [55, 22, 39], [60, 8, 38]], 4]];
  const curve = (K: V3[]) => (s: number): V3 => { const u = s * (K.length - 1), i = Math.min(K.length - 2, Math.floor(u)), t = u - i, p = (k: number) => K[clamp(k, 0, K.length - 1)]; return [0, 1, 2].map((d) => { const a = p(i - 1)[d], q = p(i)[d], r = p(i + 1)[d], z = p(i + 2)[d]; return 0.5 * (2 * q + (r - a) * t + (2 * a - 5 * q + 4 * r - z) * t * t + (3 * q - a - 3 * r + z) * t * t * t); }) as V3; };
  // the big swept locks: from the parting up, over the forehead and round the side in a wave, back to the tie. They give her hair its body
  const swept: [number, V3[]][] = [
    [13.5, [[19, 126, 57], [0, 148, 50], [-31, 145, 42], [-54, 126, 32], [-70, 100, 16], [-74, 77, -6], [-67, 54, -30], [-46, 33, -56], [-12, 15, -71]]],
    [13, [[20, 123, 60], [5, 137, 67], [-17, 134, 66], [-38, 117, 57], [-55, 96, 42], [-65, 75, 20], [-61, 54, -8], [-47, 34, -38], [-16, 16, -67]]],
    [10, [[20, 121, 61], [5, 127, 68], [-15, 121, 68], [-33, 104, 62], [-47, 85, 49], [-58, 68, 28], [-57, 51, 4], [-46, 33, -28], [-20, 15, -62]]],
    [12, [[20, 126, 57], [34, 143, 46], [50, 132, 35], [67, 106, 17], [73, 81, -5], [66, 57, -30], [44, 33, -56], [12, 15, -71]]],
    [10, [[21, 121.5, 60], [30, 129, 60], [42, 121, 54], [53, 105, 45], [63, 84, 28], [64, 64, 6], [56, 45, -20], [40, 27, -48], [14, 14, -68]]],
  ];
  swept.forEach(([w, K], k) => lock(line(N + (lod ? 0 : 8), curve(K)), (s) => w * smooth(-0.03, 0.2, s) * lerp(1, 0.4, smooth(0.62, 1, s)) * (1 + 0.1 * Math.sin(s * 11 + k * 2)) + 0.3, 0.44, { seed: 31 + k, tone: 1.02 }));
  for (const [sd, w, K, k] of loose) if (lod < 2 || k < 3) lock(line(N, curve(K)), (s) => w * Math.min(1, 0.5 + s * 3) * Math.max(0.04, 1 - s ** 2.4), 0.42, { seed: k * 3, out: () => [sd * 0.7, 0, 0.7], tone: 1.06 });
  const h1 = M.verts;
  // the ponytail: from the tie it opens, then falls in waves that gather to loose tips; a few locks round a full middle
  const TAIL: V3[] = [[0, 12, -72], [-3, 6, -86], [-7, -14, -101], [-9, -42, -106], [-9, -72, -104], [-10, -102, -104], [-11, -134, -110]], ct = curve(TAIL), share = (p: V3): [number, number][] => { const s = clamp((10 - p[1]) / 120); return s < 0.12 ? [[b.head, 1 - s / 0.12], [b.tail[0], s / 0.12]] : s < 0.45 ? [[b.tail[0], 1 - (s - 0.12) / 0.33], [b.tail[1], (s - 0.12) / 0.33]] : [[b.tail[1], 1 - Math.min(1, (s - 0.45) / 0.4)], [b.tail[2], Math.min(1, (s - 0.45) / 0.4)]]; };
  const set = lod === 2 ? [[0, 0, 34, 1, 0]] : [[0, 0, 29, 0.94, 0], [-19, 2, 17, 0.98, 1], [19, 2, 17, 0.92, 2], [-10, -13, 17, 1, 3], [11, -13, 16, 0.96, 4], [-28, 4, 11, 0.84, 5], [28, 4, 11, 0.8, 6], [0, -17, 13, 0.9, 7]];
  for (const [dx, dz, w, len, k] of set) lock(line(N + (lod ? 0 : 4), (s) => { const p = ct(s * len), open = smooth(0, 0.32, s) * (1 - 0.42 * smooth(0.6, 1, s)), wv = smooth(0.12, 0.4, s); return [p[0] + dx * open + 4.2 * wv * Math.sin(s * 8.5 + k * 0.7), p[1], p[2] + dz * open + 2.6 * wv * Math.cos(s * 8.5 + k)]; }), (s) => w * lerp(0.32, 1, smooth(0, 0.3, s)) * Math.max(0.03, 1 - smooth(0.52, 1.02, s) ** 1.25), k ? 0.55 : 0.62, { seed: 20 + k, out: () => [dx * 0.05, 0.1, -1], tone: k ? 1.02 : 0.84, m: k ? undefined : [12, 7, 5][lod] });
  const h2 = M.verts;
  // the tie: two turns of a dark band
  const tn = [14, 8, 5][lod]; for (const o of lod ? [0] : [-1.7, 1.7]) { const c = add(KNOT, [-0.6, -1.4, -4.5 + o], 1), ax = unit([-0.15, -0.4, -1]), sx = unit(cross(ax, [0, 1, 0])), sy = cross(sx, ax); put(M, f, Array.from({ length: tn + 1 }, (_, i) => Array.from({ length: 6 }, (_, j): V3 => { const q = (i / tn) * TAU, r = (j / 5) * TAU, R = 9.4 + 2 * Math.cos(r); return add(add(add(c, sx, Math.cos(q) * R), sy, Math.sin(q) * R), ax, 2 * Math.sin(r)); })), { bone: b.head, wrap: true, wrapJ: true, about: (p) => { const d = sub(p, c), a = d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2], r = unit(sub(d, [ax[0] * a, ax[1] * a, ax[2] * a])); return add(c, r, 9.4); }, rough: 0.8, color: () => rgb(t.tie) }); }
  return { tangents, lids, hair: [h0, h2] as [number, number], tail: [h1, h2] as [number, number], share };
}
/** where the tail's three bones are, in the head's ruler */
export const TAIL_AT: V3[] = [[0, 10, -76], [-6, -24, -100], [-9, -66, -102]];
