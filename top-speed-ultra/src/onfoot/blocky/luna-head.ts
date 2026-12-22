// Luna's head (owner, 2026-12-22; brief owner-refs/briefs/luna-2026-12-22.md): the face, its lashes, the neck and the long
// waves, sculpted against the owner's picture of her. The ruler is the picture's own pixel, one of 970 from the ground to the
// top of her hair: x out from the middle (her left +), y up from the chin, z forward from the middle of the neck.
//   the face    a mask of rings from under the chin to the hairline; its make-up is paint (luna-paint.ts), its lashes real
//   the hair    from the middle parting over the crown, then down in heavy waves: one mass behind the shoulders to the waist,
//               a tress in front of each; every lock ends in its own tip
//   the daisies nine petals and a gold middle: one over each ear, three in the front lengths
import * as THREE from 'three';
import { MeshBuild, V3 } from './geo';
import { surf, rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { faceUV, inEye, inMouth, inNose, EYE, EX, linerTop, WING, LIPS, KIND, PLAIN_UV } from './luna-paint';

export type Lod = 0 | 1 | 2;
export type RGB = [number, number, number];
export const rgb = (h: number): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const mixc = (a: RGB, b: RGB, f: number): RGB => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
export const mulc = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const G = (v: number, s: number) => Math.exp(-((v / s) ** 2));
/** the frame the picture's pixels sit in: the chin's height (m) and the size of one (m) */
export interface Frame { base: number; u: number }
export type SurfO = Parameters<typeof surf>[3] & { /** how much light goes through (skin 1) */ soft?: number; /** the paint by a point's place in the grid */ uvij?: (i: number, j: number, p: V3) => [number, number]; /** a place it faces away from (or a direction it faces, `faces`): which side is out is worked out from it */ about?: V3 | ((p: V3) => V3); faces?: V3 };
/** a surface; `soft` for skin; plainly coloured unless its paint is given */
export function put(M: MeshBuild, f: Frame, P: V3[][], o: SurfO) {
  if (o.about || o.faces) {
    let s = 0; for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < P[0].length - 1; j++) { const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1], e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], g = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], q = typeof o.about === 'function' ? o.about(a) : o.about, n = o.faces ?? [a[0] - q![0], a[1] - q![1], a[2] - q![2]]; s += (e[1] * g[2] - e[2] * g[1]) * n[0] + (e[2] * g[0] - e[0] * g[2]) * n[1] + (e[0] * g[1] - e[1] * g[0]) * n[2]; }
    o = { ...o, flip: s < 0 };
  }
  const v0 = M.verts; let I = 0, J = 0; const own = o.uvij, by = own ? (p: V3) => own(I, J, p) : null;
  // (the emitter asks for a point's colour, then for its paint: the place is kept between the two)
  surf(M, f, P, by ? { ...o, uv: () => by, color: (i, j, p) => { I = i; J = j; return o.color(i, j, p); } } : o.uv ? o : { ...o }); if (o.soft) for (let v = v0; v < M.verts; v++) M.lod[v * 2 + 1] = o.soft; return v0;
}

// ------------------------------------------------------------------------------------------------ the face
/** the mask's rings: y; half its width; how far forward its front is */
const MASK = [[-1, 3, 40], [0, 9, 50], [1, 13.5, 55], [2.5, 17.6, 58.6], [5, 21.8, 61], [8, 26, 62.2], [12, 31.4, 62.7], [16, 36, 63.1], [20, 39.8, 63.9], [25, 43.3, 65], [30, 45.8, 65.9], [36, 47.9, 66.3], [44, 49.4, 66], [52, 50.2, 65], [60, 50.2, 64.1], [70, 49.6, 63.9], [78, 48.8, 65.4], [88, 48.2, 68], [98, 47.2, 68.8], [108, 45.6, 68.1], [118, 42.6, 66], [128, 38, 62.4], [142, 28, 52]];
/** the nose: y; how far it stands out; half its width */
const NOSE = [[36.6, 0, 8], [39, 2.8, 8.4], [41, 6.2, 8.8], [43.6, 10.2, 8.9], [46.4, 12.7, 8.4], [49, 12.8, 7.8], [52, 10.2, 7.6], [56, 6.6, 7.8], [61, 3.6, 8.6], [67, 1.4, 9.4], [74, 0.3, 8.6], [84, 0, 10]];
const P_FACE = 2.7;
/** how far a place on the face stands out from its ring: the nose, the lips, the lids, the cheekbones */
function relief(x: number, y: number, down = false): number {
  const X = Math.abs(x); let z = 0;
  if (y > 36.6 && y < 84) {
    const h = at(NOSE, y, 1), w = at(NOSE, y, 2), k = X / w;
    z += h * Math.pow(Math.max(0, 1 - smooth(0, 1.35, k)), 1.25);
    z += 3.4 * G(X - 6.8, 2.7) * G(y - 43.8, 3.2);                                       // the wings
    z -= 0.5 * G(X - 11, 1.6) * G(y - 43.6, 3.2) + 0.8 * G(X - 5.2, 1.7) * G(y - 41.4, 1); // the crease round them, the nostrils
  }
  z -= 0.9 * G(X, 1.5) * smooth(34.5, 36.5, y) * smooth(41, 38.5, y);
  if (X < 26 && y > 13 && y < 40) {
    const k = Math.min(22.6, X), top = at(LIPS, k, 1), m = at(LIPS, k, 2), bot = at(LIPS, k, 3), s = 1 - (k / 22.6) ** 2.4;
    const up = clamp((y - m) / Math.max(0.4, top - m)), lo = clamp((m - y) / Math.max(0.4, m - bot));
    if (y >= m) z += (0.3 + 6 * s) * Math.sqrt(Math.max(0, 1 - (up * 0.98 - 0.12) ** 2)) * smooth(top + 1.6, top - 0.4, y) * smooth(24.5, 20.5, X);
    else z += (0.3 + 4.6 * s) * Math.sqrt(Math.max(0, 1 - ((lo - 0.38) / 0.66) ** 2)) * smooth(bot - 1.8, bot + 0.6, y) * smooth(24.5, 20.5, X);
    z -= (1.5 * s + 0.4) * G(y - m, 1.1) * smooth(24, 21, X);
    z -= 0.3 * G(X - 23.6, 2.6) * G(y - 32.6, 2.6);
    z -= 0.9 * G(X, 13) * G(y - 14.6, 3);
  }
  z += 1.6 * G(X, 13) * G(y - 7.5, 6);                                                  // the chin
  z += 2.6 * G(X - 31, 14) * G(y - 45, 15) + 1.4 * G(X - 30, 11) * G(y - 24, 12);        // a full round cheek, down to the jaw
  if (y > 44 && y < 104) {
    z -= 1.8 * G(X - 14, 9) * G(y - 72, 8) + 2.6 * G(X - 27, 13) * G(y - 72, 9.5);       // the socket
    z += 0.9 * G(X - 26, 19) * G(y - 91, 7);                 // the brow's ridge
    if (X > 9 && X < 47) {
      const k = clamp(X, EX[0], EX[1]), lo = at(EYE, k, 1), up = at(EYE, k, 2), mid = 25, ball = 4.4 * Math.max(0, 1 - ((X - mid) / 23) ** 2) ** 1.5 * Math.max(0, 1 - ((y - 68.5) / 22) ** 2) ** 2;
      z += ball * smooth(9, 14, X) * smooth(47, 40, X);
      if (down) return z + 0.5 * smooth(-0.5, 1, y - SHUT(X)) * G(y - SHUT(X) - 1, 6) * smooth(11, 16, X) * smooth(47, 40, X);
      const inside = smooth(lo - 0.6, lo + 0.5, y) * smooth(up + 0.7, up - 0.4, y) * smooth(10.7, 13, X) * smooth(41, 38, X);
      z -= 1.7 * inside;                                                                 // (the lids lie over the eye)
      z += (0.8 * G(y - up - 1.6, 1.5) - 1.3 * G(y - up - 4.9, 1)) * smooth(11, 16, X) * smooth(47, 40, X) + 0.5 * G(y - lo + 1.2, 1.1) * smooth(12, 17, X) * smooth(43, 38, X);
    }
  }
  return z;
}
/** the face at x across and y up: `off` out from it */
export function faceAt(x: number, y: number, off = 0, down = false): V3 { const a = at(MASK, y, 1), f = at(MASK, y, 2), k = Math.min(0.999, Math.abs(x) / a); return [x, y, f * Math.pow(1 - Math.pow(k, P_FACE), 1 / P_FACE) + relief(x, y, down) + off]; }

/** the closed lid's line (luna-paint.ts draws the same one) */
const SHUT = (x: number) => { const X = clamp(x, 11, 43); return 65.4 - 3.4 * Math.sin(((X - 11) / 32) * Math.PI) ** 0.8 + 6.4 * smooth(26, 43, X); };
/** her face's and lashes' points: the first of them, and where all of them are and look with the eyes shut (one after another) */
export interface Lids { from: number; pos: number[]; nrm: number[] }
function face(M: MeshBuild, f: Frame, lod: Lod, bone: number): Lids {
  // (columns close together over the eyes and the mouth, wide at the sides)
  const half = lod === 0 ? [0, 1.2, 2.4, 3.6, 4.8, 6, 7.2, 8.4, 9.6, 10.8, 12, 13.2, 14.5, 15.8, 17.2, 18.6, 20, 21.4, 22.8, 24.2, 25.7, 27.2, 28.7, 30.2, 31.7, 33.2, 34.7, 36.2, 37.7, 39.2, 40.7, 42.2, 43.7, 45.2, 46.6, 47.8, 48.8, 49.5, 49.95] : lod === 1 ? [0, 3, 6, 8.5, 11, 14.5, 18, 22, 26, 30, 34, 38, 41.5, 45, 48, 49.9] : [0, 7, 12, 22, 34, 43, 49.9];
  const ys = lod === 0 ? [-1, -0.4, 0, 0.6, 1.4, 2.4, 3.6, 5, 6.6, 8.2, 10, 11.8, 13.6, 15.4, 17, 18.4, 19.8, 21.4, 23, 24.6, 26.2, 27.6, 28.7, 29.6, 30.3, 31.2, 32.2, 33.3, 34.4, 35.5, 36.8, 38.2, 39.4, 40.4, 41.6, 43, 44.6, 46.4, 48.4, 50.6, 53, 55.4, 57.6, 59.4, 60.8, 61.8, 62.8, 63.9, 65.2, 66.6, 68, 69.4, 70.8, 72, 73.1, 74.1, 75.1, 76.2, 77.4, 78.6, 79.8, 81.2, 83, 85, 87.2, 89.6, 92, 95, 99, 104, 109, 114, 119, 124, 129, 135, 142] : lod === 1 ? [-1, 0, 2.5, 8, 14.5, 19, 24, 28, 30, 32.5, 35.5, 39, 42, 46, 52, 57.5, 61.5, 65, 69, 73, 76, 80, 86, 92, 100, 110, 121, 131, 142] : [-1, 2.5, 12, 24, 34, 46, 57.5, 68, 78, 98.5, 114, 142];
  const cols = [...half.slice(1).reverse().map((v) => -v), ...half];
  const grid = (down: boolean) => cols.map((c) => ys.map((y): V3 => {
    const s = c / 50, x = s * at(MASK, y, 1), p = faceAt(x, y, 0, down), side = 1 - p[2] / Math.max(1, at(MASK, y, 2));
    // (the jaw climbs toward the ear)
    return [p[0], y + (y < 0 ? -y * 2.4 : 0) + 3 * smooth(0.3, 0.95, side) * smooth(26, 2, y), p[2]];
  })), P = grid(false), from = M.verts, S = new MeshBuild(PLAIN_UV);
  const box = (i: number, j: number, t: (x: number, y: number) => boolean) => { for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) if (!t(P[a][b][0], P[a][b][1])) return false; return true; };
  const kind = P.map((c, i) => c.map((_, j) => (i > P.length - 2 || j > ys.length - 2 ? 0 : box(i, j, inEye) ? 1 : box(i, j, inNose) ? 3 : box(i, j, inMouth) ? 2 : 0)));
  const map = [faceUV.front, faceUV.eye, faceUV.mouth, faceUV.nose].map((g) => (p: V3) => g(p[0], p[1]));
  for (const [m, g] of [[M, P], [S, grid(true)]] as const) put(m, f, g, { bone, soft: 1, about: [0, 60, 0], color: () => [1, 1, 1], uv: (i, j) => map[kind[i][j]], face: (i, j) => kind[i][j] === 1 || kind[i][j] === 2,
    rough: (i, j) => { const [x, y] = P[i][j], X = Math.abs(x); if (X < 22 && y > at(LIPS, Math.min(22.6, X), 3) && y < at(LIPS, Math.min(22.6, X), 1)) return y > at(LIPS, Math.min(22.6, X), 2) ? 0.6 : 0.42; if (X > 13 && X < 40 && y > at(EYE, X, 1) && y < at(EYE, X, 2)) return 0.9; return 0.62 - 0.06 * G(X, 5) * G(y - 49, 6); } });
  // the beauty mark, on her left cheek
  if (lod < 2) { const c = faceAt(38.6, 51.4, 0.16), n = lod ? 5 : 9, q = (r: number, o: number) => Array.from({ length: n + 1 }, (_, i): V3 => { const t = (i / n) * Math.PI * 2, x = 38.6 + Math.cos(t) * r, y = 51.4 + Math.sin(t) * r; return faceAt(x, y, o); }), a = q(0.7, 0.2), b = a.map((): V3 => [c[0], c[1], c[2] + 0.12]); for (const m of [M, S]) put(m, f, a.map((p, i) => [p, b[i]]), { bone, faces: [0, 0, 1], rough: 0.5, color: () => rgb(0x6a2a1c) }); }
  // the lashes: fine hairs along the upper lid, each a curve out and up that thins to nothing, leaning together in threes, longer
  // toward the wing; and where each lies when the lid is down
  const ink = rgb(0x0b0809), nl = [33, 8, 0][lod], rows = lod ? [0, 0.5, 1] : [0, 0.22, 0.46, 0.72, 1];
  for (const sd of [1, -1]) for (let i = 0; i < nl; i++) {
    const s = (i + 0.5) / nl, x = lerp(15, 47, s ** 0.92), y = (x > EX[1] ? WING(x) : linerTop(x)) - 0.5, r = ((i * 13) % 7) / 6 - 0.5, tuft = lod ? 0 : 1 - (i % 3), big = [0.9, 1, 0.72, 0.8, 1.08, 0.7][i % 6] * [1, 0.86, 1.1, 0.95][Math.floor(i / 3) % 4];
    const len = lerp(3.4, 9.2, smooth(0, 0.72, s)) * (1 - 0.32 * smooth(0.84, 1, s)) * big, out = lerp(-0.05, 0.95, s) + 0.1 * r, w = lod ? 1 : lerp(0.24, 0.34, s), up = lerp(0.98, 0.62, s), kx = clamp(x, 12, 42), a = faceAt(sd * x, y, 0.15), b = faceAt(sd * kx, SHUT(kx), 0.35, true);
    const open = rows.map((t): V3 => [a[0] + sd * (out * len * (0.3 * t + 0.62 * t * t) + tuft * 0.55 * t), a[1] + up * len * (0.42 * t + 0.5 * t * t), a[2] + len * 0.62 * Math.sin(t * 1.5) * (1 - 0.35 * s)]);
    const shut = rows.map((t): V3 => [b[0] + sd * (out * len * 0.75 * (0.4 * t + 0.5 * t * t) + tuft * 0.45 * t), b[1] - len * (0.62 * t - 0.3 * t * t), b[2] + len * 0.6 * Math.sin(t * 1.3)]);
    // (as wide across its own way as it is long: a ribbon that faces you)
    const rib = (L: V3[]) => [-1, 1].map((g) => L.map((q, j): V3 => { const p = L[Math.max(0, j - 1)], n = L[Math.min(L.length - 1, j + 1)], dx = n[0] - p[0], dy = n[1] - p[1], l = Math.hypot(dx, dy) || 1, h = w * (1 - rows[j] ** 1.5) * g; return [q[0] + (dy / l) * h * sd, q[1] - (dx / l) * h * sd, q[2]]; }));
    for (const flip of [sd < 0, sd > 0]) { const o = { bone, flip, rough: 0.9, color: () => ink }; put(M, f, rib(open), o); put(S, f, rib(shut), o); }
  }
  return { from, pos: S.pos, nrm: S.nrm };
}

// ------------------------------------------------------------------------------------------------ the hair
/** the hair's outer shape: y; half its width; its front; its back */
const HULL = [[-190, 56, 0, -104], [-150, 84, 0, -118], [-110, 97, 0, -124], [-60, 100, 0, -129], [-30, 99, 8, -126], [0, 93, 22, -123], [28, 90, 36, -119], [50, 87, 46, -113], [72, 83, 54, -109], [90, 80.5, 60, -108], [106, 77, 64, -106], [124, 71, 65.5, -103], [142, 62, 63, -96], [156, 51.5, 51, -83], [166, 38, 35, -66], [173, 23, 16, -46], [176.5, 6, -8, -30]];
/** where the lengths' own middle is, front to back, at a height: behind the shoulders below the chin */
const mid = (y: number) => -16 - 22 * smooth(30, -40, y);
const inHull = (x: number, y: number, z: number) => { if (y > 176.3) return false; const m = mid(y), d = z - m, r = d > 0 ? at(HULL, y, 2) - m : m - at(HULL, y, 3); return (x / at(HULL, y, 1)) ** 2 + (d / Math.max(2, r)) ** 2 < 1; };
const hullAt = (az: number, y: number): V3 => { const m = mid(y), c = Math.cos(az), z = c > 0 ? c * (at(HULL, y, 2) - m) : c * (m - at(HULL, y, 3)); return [Math.sin(az) * at(HULL, y, 1), y, m + z]; };
const C0: V3 = [0, 74, -16];
const onHull = (d: V3): V3 => { let a = 10, b = 220; for (let i = 0; i < 22; i++) { const r = (a + b) / 2; if (inHull(C0[0] + d[0] * r, C0[1] + d[1] * r, C0[2] + d[2] * r)) a = r; else b = r; } return [C0[0] + d[0] * a, C0[1] + d[1] * a, C0[2] + d[2] * a]; };
const unit = (p: V3): V3 => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
const slerp = (a: V3, b: V3, t: number): V3 => { const w = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)); if (w < 1e-4) return a; const s = Math.sin(w), p = Math.sin((1 - t) * w) / s, q = Math.sin(t * w) / s; return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]; };
/** the hair's edge round the face, from the parting down: x, y (it lies on the skin) */
const EDGE = [[0, 0.5, 127], [0.1, 9, 126.6], [0.22, 20, 123.4], [0.36, 31, 116.4], [0.5, 38.6, 107], [0.64, 43.6, 95.5], [0.8, 45.8, 82], [1, 48.1, 66]];
/** the front tress, side by side with the picture: y; its middle; half its width; how far forward (from the chest up) */
const TRESS_R = [[-168, 46, 12, 70], [-150, 47, 15, 72], [-120, 49, 19, 76], [-90, 54, 22, 77], [-60, 45, 27, 55], [-34, 51, 26, 34], [-8, 52, 26, 14], [8, 56, 27, 8], [20, 62, 25, 10], [44, 69, 22, 15], [66, 67, 20, 20]];
const TRESS_L = [[-160, 73, 12, 60], [-144, 73, 15, 62], [-120, 74, 18, 66], [-90, 75, 21, 69], [-60, 63, 22, 50], [-34, 60, 24, 34], [-8, 54, 26, 14], [8, 56, 27, 8], [20, 62, 25, 10], [44, 69, 22, 15], [66, 67, 20, 20]];
const SPLIT = 0.36, Y1 = 66;
/** the wave the whole head of hair shares: how far sideways and how far out at a height */
const wave = (y: number, ph: number): [number, number] => { const g = smooth(68, 14, y), w = ((y - 6) / 79) * Math.PI * 2 + ph; return [g * 8.6 * Math.sin(w), g * 6 * Math.cos(w + 0.5)]; };

export interface HairBones { head: number; chest: number; front: [number, number]; back: [number, number, number] }
export interface HairTones { hair: number; sheen: number }

function hair(M: MeshBuild, f: Frame, lod: Lod, b: HairBones, t: HairTones) {
  const dark = rgb(t.hair), sheen = rgb(t.sheen), tangents: [number, V3, number][] = [], parting: V3[] = [];
  /** one part of it: columns of e (0 the face's edge, 1 the middle of the back), its locks, its lengths */
  const part = (sd: number, group: 'front' | 'back', inner: boolean) => {
    const front = group === 'front', locks = front ? (lod === 2 ? 1 : 3) : lod === 2 ? 3 : 5, per = inner ? [4, 2, 2][lod] : [front ? 12 : 13, front ? 5 : 5, 3][lod];
    const T = sd > 0 ? TRESS_L : TRESS_R, headRows = inner ? [] : [[0, 0.025, 0.06, 0.1, 0.15, 0.2, 0.26, 0.32, 0.39, 0.46, 0.53, 0.6, 0.67, 0.74, 0.81, 0.88, 0.94], [0, 0.06, 0.2, 0.4, 0.6, 0.8], [0, 0.2, 0.5, 0.8]][lod], fall = inner ? [16, 7, 4][lod] : [46, 17, 8][lod];
    const cols: { e: number; lock: number; q: number }[] = []; for (let l = 0; l < locks; l++) for (let i = 0; i <= per; i++) cols.push({ e: (l + i / per) / locks, lock: l, q: i / per });
    const info: { y: number; crest: number; q: number }[][] = [];
    const grid = cols.map(({ e, lock, q }) => {
      const E = front ? e * SPLIT : SPLIT + e * (1 - SPLIT), seed = (lock * 37 + (front ? 11 : 5) + (sd > 0 ? 3 : 0)) % 17, r1 = inner ? 0 : ((seed * 7) % 17) / 17 - 0.5, r2 = inner ? 0 : ((seed * 11) % 17) / 17 - 0.5;   // (inside, one unbroken sheet that meets at the middle of the back: nothing shows between two locks)
      // the parting: from the hairline to the crown, then every lock from one place at the back
      const z0 = lerp(60, -56, Math.min(1, E / 0.62)), d0 = unit([sd * 0.55 * smooth(1, 0.7, E), (z0 > 20 ? lerp(171, 129, ((z0 - 20) / 40) ** 1.6) : z0 < -28 ? lerp(174, 164, (-28 - z0) / 28) : 174) - C0[1], z0 - C0[2]]);
      const az = (front ? lerp(50, 92, e) : lerp(92, 180, e)) * (Math.PI / 180), endY = front ? (inner ? -60 : sd > 0 ? -150 : -158) : lerp(-166, -178, e) + 11 * r1 * (1 - 0.6 * e), info1: typeof info[0] = [];
      const lobe = Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 2)), fine = lobe * Math.sin(q * Math.PI * (front ? 5 : 4) + seed);
      const d1 = unit([sd * Math.sin(az) * at(HULL, Y1, 1), Y1 - C0[1], hullAt(az, Y1)[2] - C0[2]]), phase = (front ? 0.2 : 0.5) * r2 + (front ? 0 : 0.9 * (1 - e)) + (sd > 0 ? 0.35 : 0);
      const col: V3[] = headRows.map((h) => {
        const p = onHull(slerp(d0, d1, h)), roll = E / 0.1, ed = Math.min(1, roll);
        // the edge round the face lies on the skin; the hair climbs from it to its full height (at the cheek it stands forward of it, over the skin)
        const lift = h < 0.12 ? 1 - 0.022 * (1 - smooth(0, 0.12, h)) : 1, k = 0.9 * lobe * smooth(0.25, 1, h) + 0.35 * fine * smooth(0.1, 0.5, h);
        let o: V3 = [C0[0] + (p[0] - C0[0]) * lift, C0[1] + (p[1] - C0[1]) * lift, C0[2] + (p[2] - C0[2]) * lift]; const n = unit([o[0] - C0[0], o[1] - C0[1], o[2] - C0[2]]); o = [o[0] + n[0] * k, o[1] + n[1] * k, o[2] + n[2] * k];
        if (ed < 1) { const x = at(EDGE, h, 1), y = at(EDGE, h, 2), s0 = faceAt(x, y, lerp(-0.4, 1.2, Math.min(1, ed * 6))), fw = smooth(0.16, 0.7, h) * Math.min(1, ed * 6), s: V3 = [s0[0] + 0.8 * fw, s0[1], s0[2] + 9 * fw], c = Math.sqrt(1 - (1 - ed) ** 2), v = 1 - (1 - ed) ** 1.6; o = [lerp(sd * s[0], o[0], v), lerp(s[1], o[1], c), lerp(s[2], o[2], c)]; }
        info1.push({ y: o[1], crest: 0, q }); return o;
      });
      for (let j = 0; j <= fall; j++) {
        const s = j / fall, y = lerp(inner ? 58 : Y1, endY + (inner ? 10 : 0) + (front ? 0 : 12 * (1 - Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 2 * 0.97)))), s), tip = smooth(0.84, 1, s) ** 1.6, [wx, wo] = wave(y, phase), g = smooth(70, 6, y), keep = 1 - 0.06 * tip;
        const qc = lerp(0.5, q, keep), ec = (lock + qc) / locks, lift = (lerp(0.9, front ? 5.4 : 7.5, g) * lobe + 0.7 * fine * (1 - tip)) * (1 - 0.3 * tip) * (inner ? -0.6 : 1), out = wo + lift - (inner ? lerp(8, 3, tip) : 0) - (front ? 0 : 6) * tip * tip;
        const A = (front ? lerp(50, 92, ec) : lerp(92 - 30 * smooth(66, 18, y) * smooth(-84, -24, y), 180, ec)) * (Math.PI / 180); let o = hullAt(A, y); o = [sd * o[0], y, o[2]];
        const m = mid(y), nn = unit([o[0], 0, o[2] - m]);
        if (front) {
          // (into the tress in front of the shoulder: half round, its face forward)
          const a = lerp(-0.1, lerp(1.28, 1.9, smooth(-20, -100, y)), ec) * Math.PI, cx = at(T, Math.max(-168, y), 1), shut = Math.sqrt(Math.max(0.002, 1 - clamp((s - 0.9) / 0.1) ** 2)), hw = at(T, Math.max(-168, y), 2) * shut, cz = at(T, Math.max(-168, y), 3), to: V3 = [sd * (cx - Math.cos(a) * hw), y, cz + Math.sin(a) * hw * 0.66 - 16 * Math.max(0, -Math.cos(a)) * smooth(-90, -20, y)], k = smooth(64, 14, y), n2: V3 = [sd * -Math.cos(a) * 0.75, 0, Math.sin(a)];
          const ed = Math.min(1, E / 0.1), sk: V3 = [sd * at([[-40, 40], [0, 44], [24, 47], [40, 49], [66, 49]], clamp(y, -40, 66), 1), y, faceAt(48.1, 66, 1.2)[2] + 9 * Math.min(1, ed * 6) - 18 * smooth(70, 10, y)]; if (ed < 1) { const v = 1 - (1 - ed) ** 1.6, c = Math.sqrt(1 - (1 - ed) ** 2); o = [lerp(sk[0], o[0], v), y, lerp(sk[2], o[2], c)]; }
          o = [lerp(o[0], to[0], k), y, lerp(o[2], to[2], k)]; const n = unit([lerp(nn[0], n2[0], k), 0, lerp(nn[2], n2[2], k)]);
          o = [o[0] + n[0] * out * shut + sd * (wx * 0.95 - 5 * (1 - shut)), o[1], o[2] + n[2] * out * shut];
        } else {
          const side = Math.cos(A) * (inner ? 1 - smooth(0.6, 0.95, ec) : 1), tuck = 1 - 0.5 * (1 - smooth(0, 0.16, ec)) ** 2 * smooth(48, 4, y); o = [o[0] * tuck, o[1], m + (o[2] - m) * tuck]; o = [o[0] + nn[0] * out - sd * side * wx, o[1], o[2] + nn[2] * out + sd * nn[0] * wx * 0.3];
          // (over the shoulder blades it lies on her back, never in it)
        }
         info1.push({ y, crest: wo / 5, q }); col.push(o);
      }
      info.push(info1); return col;
    });
    const V = (i: number, j: number) => { let l = 0; for (let k = 1; k <= j; k++) l += Math.hypot(grid[i][k][0] - grid[i][k - 1][0], grid[i][k][1] - grid[i][k - 1][1], grid[i][k][2] - grid[i][k - 1][2]); return l; }, len = grid.map((c, i) => c.map((_, j) => V(i, j)));
    const uv = (i: number, j: number): [number, number] => { return [KIND.hair + (front ? 0 : 3) + cols[i].e * (front ? 1.15 : 2.5) * 0.8, 0.5 + len[i][j] / 170]; };
    const strand = (i: number, j: number): V3 => { const a = grid[i][Math.max(0, j - 1)], b = grid[i][Math.min(grid[i].length - 1, j + 1)]; return unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); };
    if (sd > 0 && !inner) parting.push(...grid.map((c) => c[0]));
    const cx = (y: number) => (front ? at(T, clamp(y, -168, 66), 1) * sd * smooth(66, 10, y) : 0), cz = (y: number) => (front ? lerp(-16, at(T, clamp(y, -168, 66), 3) - 6, smooth(66, 10, y)) : mid(y));
    put(M, f, grid, { bone: b.head, about: (p) => { const c: V3 = [cx(p[1]), Math.min(p[1], 80), cz(p[1])]; return inner ? [2 * p[0] - c[0], p[1], 2 * p[2] - c[2]] : c; }, uvij: uv, hide: (i, j) => !front && cols[i].lock !== cols[i + 1].lock && (j + 1 - headRows.length) / fall > 0.97,
      rough: inner ? 0.85 : 0.56,
      color: (i, j) => {
        const c = info[i][j], h = j < headRows.length ? headRows[j] : 1; if (inner) { tangents.push([M.verts, strand(i, j), 0]); return mulc(dark, 0.45); }
        // a band of light round the crown and one on every wave; dark between two locks and at the parting
        const crown = G(h - 0.42, 0.16) * (j < headRows.length ? 1 : 0), crest = clamp(0.5 + 0.62 * c.crest) ** 2 * smooth(80, 40, c.y), gap = smooth(0, 0.16, Math.min(c.q, 1 - c.q));
        const k = (0.22 * crown + 0.42 * crest) * lerp(0.35, 1, gap);
        tangents.push([M.verts, strand(i, j), (j < headRows.length ? smooth(0.04, 0.3, h) * smooth(1, 0.62, h) : clamp(0.42 + 0.62 * c.crest) ** 1.3 * smooth(62, 34, c.y)) * lerp(0.4, 1, gap) * (front && j >= headRows.length ? lerp(1, 0.5, smooth(-20, -50, c.y)) : 1)]); const deep = lerp(1, lerp(0.3, 1, gap), smooth(74, 20, c.y)) * lerp(0.55, 1, smooth(0, 0.07, h)), q = mulc(mixc(dark, sheen, k), deep); return [q[0], q[1] * lerp(0.84, 1, deep), q[2] * lerp(0.74, 1, deep)];
      } });
  };
  for (const sd of [1, -1]) { part(sd, 'front', false); part(sd, 'back', false); if (lod < 2) { part(sd, 'front', true); part(sd, 'back', true); } }
  return { tangents, parting };
}

// ------------------------------------------------------------------------------------------------ the daisies
/** a daisy: its middle, the way it looks, its size (all in the frame's units) */
export function daisy(M: MeshBuild, f: Frame, lod: Lod, bone: number, c: V3, look: V3, r: number, turn = 0) {
  const n = new THREE.Vector3(...look).normalize(), a = new THREE.Vector3(0, 1, 0); if (Math.abs(n.y) > 0.9) a.set(0, 0, 1);
  const x = new THREE.Vector3().crossVectors(a, n).normalize(), y = new THREE.Vector3().crossVectors(n, x);
  const P = (u: number, v: number, o: number): V3 => [c[0] + x.x * u + y.x * v + n.x * o, c[1] + x.y * u + y.y * v + n.y * o, c[2] + x.z * u + y.z * v + n.z * o];
  const white = rgb(0xf6ecdd), warm = rgb(0xe2cba8), gold = rgb(0xe09a1c), deep = rgb(0x9c5a10), petals = lod === 2 ? 0 : 9;
  if (!petals) { const R = Array.from({ length: 7 }, (_, i) => { const q = (i / 6) * Math.PI * 2; return [P(Math.cos(q) * r, Math.sin(q) * r, 0), P(Math.cos(q) * r * 0.36, Math.sin(q) * r * 0.36, r * 0.25), P(0, 0, r * 0.3)] as V3[]; }); put(M, f, R, { bone, rough: 0.6, faces: look, color: (_i, j) => (j ? gold : white) }); return; }
  // (near: each petal is a whole little body, plump above and closed below, its tip round; from further off a leaf over one white back)
  if (lod) {
    const us = [-1, 0, 1], vs = [0.2, 0.62, 1];
    for (let k = 0; k < petals; k++) { const q = turn + (k / petals) * Math.PI * 2, cs = Math.cos(q), sn = Math.sin(q); put(M, f, us.map((u) => vs.map((v): V3 => { const w = 0.35 * Math.sqrt(Math.max(0, 1 - ((v - 0.62) / 0.42) ** 2)) * (v < 0.62 ? 0.55 : 1), s = u * w * r, l = v * r; return P(cs * l - sn * s, sn * l + cs * s, r * (0.1 + 0.17 * Math.sin(v * 2.6) * (1 - 0.75 * u * u) - (u || v === 1 ? 0.1 : 0))); })), { bone, rough: 0.55, soft: 0.5, faces: look, color: (i, j) => mixc(white, warm, 0.75 * (1 - smooth(0.2, 0.6, vs[j])) + (us[i] ? 0.22 : 0)) }); }
    put(M, f, Array.from({ length: 6 }, (_, i) => { const q = (i / 5) * Math.PI * 2; return [P(Math.cos(q) * r * 0.9, Math.sin(q) * r * 0.9, 0), P(0, 0, -0.06 * r)] as V3[]; }), { bone, rough: 0.6, faces: [-look[0], -look[1], -look[2]], color: () => warm });
  } else for (let k = 0; k < petals; k++) {
    const q = turn + (k / petals) * Math.PI * 2, cs = Math.cos(q), sn = Math.sin(q), up = k % 2 ? 0.05 : 0, vs = [0.12, 0.34, 0.56, 0.74, 0.88, 0.97, 1.005], R = [[-1, 0], [-0.62, 1], [0, 1.12], [0.62, 1], [1, 0], [0, -0.55]];
    const g = [...R, R[0]].map(([u, h]) => vs.map((v): V3 => { const e = Math.sqrt(Math.max(0, 1 - (Math.max(0, v - 0.66) / 0.345) ** 2)), w = 0.335 * e * lerp(0.5, 1, smooth(0.1, 0.62, v)), s = u * w * r, l = v * r; return P(cs * l - sn * s, sn * l + cs * s, r * (up + 0.07 + 0.09 * Math.sin(v * 2.4) + 0.13 * h * e - (u === 0 && h > 0 ? 0.045 * smooth(0.2, 0.5, v) * smooth(0.98, 0.8, v) : 0))); }));
    const cq = P(cs * r * 0.6, sn * r * 0.6, r * (up + 0.13)); put(M, f, g, { bone, rough: 0.5, soft: 0.5, wrap: true, about: cq, color: (i, j) => mixc(white, warm, clamp(0.85 * (1 - smooth(0.2, 0.6, vs[j])) + (i % 6 === 0 || i === 4 ? 0.3 : i === 2 ? 0.1 : i === 5 ? 0.5 : 0))) });
  }
  const m = lod ? 6 : 12, rs = lod ? [1, 0.6, 0] : [1, 0.86, 0.6, 0.3, 0];
  put(M, f, Array.from({ length: m + 1 }, (_, i) => rs.map((k): V3 => { const q = (i / m) * Math.PI * 2; return P(Math.cos(q) * k * r * 0.31, Math.sin(q) * k * r * 0.31, r * (0.14 + 0.27 * Math.sqrt(1 - k * k * 0.96))); })), { bone, rough: 0.5, wrap: true, about: [c[0] - look[0] * r, c[1] - look[1] * r, c[2] - look[2] * r], color: (_i, j) => mixc(gold, deep, rs[j] ** 3 * 0.8) });
}

export interface HeadTones extends HairTones { skin: number }
/** the head on its bones: `chin` its bottom (m), `u` the picture's pixel (m) */
export function lunaHead(M: MeshBuild, f: Frame, lod: Lod, b: HairBones, t: HeadTones) {
  const skin = rgb(t.skin), lids = face(M, f, lod, b.head);
  const h0 = M.verts, { tangents, parting } = hair(M, f, lod, b, t), h1 = M.verts;
  // the parting: a fine line of skin from the hairline over the crown, going dark toward the back, on a dark strip that closes the hair under it
  if (lod < 2) {
    const L = parting.filter((p, i) => !i || Math.hypot(p[1] - parting[i - 1][1], p[2] - parting[i - 1][2]) > 0.4).filter((_, i, a) => !lod || i % 4 === 0 || i === a.length - 1);
    put(M, f, [-2.4, -0.7, -0.5, 0.5, 0.7, 2.4].map((x) => L.map((p): V3 => [x, p[1] - 0.3 - Math.abs(x) * 0.5, p[2] - 0.2])), { bone: b.head, soft: 0, rough: 0.8, about: [0, 60, 0], hide: (i, j) => j < 2 && i !== 2, color: (i, j) => (i === 2 || i === 3 ? mixc(mulc(skin, 0.7), mulc(rgb(t.hair), 0.8), smooth(48, 8, L[j][2])) : mulc(rgb(t.hair), 0.5)) });
  }
  // the daisies: over each ear, and three in the front lengths
  const D: [V3, V3, number, number][] = [[[82, 93, 13], [1, 0.12, 0.42], 14.4, 0.1], [[-82, 91, 13], [-1, 0.1, 0.42], 14.4, 0.4], [[-60, -10, 41], [-0.3, 0.1, 1], 11.2, 0.2], [[-32, -55, 76], [0.12, 0.05, 1], 11, 0.5], [[62, -37, 59], [0.2, 0.08, 1], 11, 0.8]];
  const d0 = M.verts; for (const [c, n, r, q] of D) daisy(M, f, lod, b.head, c, n, r, q);
  return { hair: [h0, h1] as [number, number], daisies: [d0, M.verts] as [number, number], lids, tangents };
}
