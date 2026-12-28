// Leila's head (owner, 2026-12-28; owner-refs/images/leila-jessica-target-2026-12-28/): a soft rounded face with large dark eyes, and
// long full dark brown hair swept up and over from a parting on her left, falling in big soft waves past the chest on both sides and
// to the middle of her back; gold hoops. The ruler is leila.ts PX: x out from the middle (her left +), y up from the chin, z forward
// from the middle of the neck.
import { MeshBuild, V3 } from './geo';
import { rgb, mixc, mulc, clamp, put, type Lod, type Frame } from './luna-cloth';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { KIND, PLAIN_UV, STUFF } from './luna-paint';
import { faceUV, inEye, inMouth, inNose, EYE, EX, linerTop, WING, LIPS, shutLine } from './leila-paint';

const G = (v: number, s: number) => Math.exp(-((v / s) ** 2)), TAU = Math.PI * 2;
export interface LeilaHair { hair: number; light: number; dark: number; gold: number }
// ------------------------------------------------------------------------------------------------ the face
/** the mask's rings: y; half its width; how far forward its front is */
const MASK = [[-1, 3, 38], [0, 9, 48], [1, 14, 53], [2.5, 19, 57], [5, 25.6, 60], [8, 29.6, 61.4], [12, 35, 62], [16, 39.4, 62.4], [20, 43, 63], [25, 46.6, 63.8], [30, 49.4, 64.6], [36, 51.6, 65], [44, 52.8, 65], [52, 53.4, 64.6], [60, 53.4, 64], [70, 53, 64], [78, 52.4, 65.2], [88, 51.6, 67.2], [98, 50.2, 67.8], [108, 47.8, 66.8], [118, 44, 64.4], [128, 38.6, 60.4], [142, 27, 50]];
/** the nose: small, its tip turned up a little: y; how far it stands out; half its width */
const NOSE = [[37, 0, 7], [39.4, 2.6, 7.2], [41.4, 6.8, 7.6], [43.6, 6.8, 7.4], [46, 7.8, 7.2], [49, 6.8, 7], [52.6, 7.2, 6.8], [57, 4.4, 7.2], [62, 2.4, 8], [68, 1, 9], [76, 0.2, 9], [84, 0, 10]];
const P_FACE = 2.55;
function relief(x: number, y: number, down = false): number {
  const X = Math.abs(x); let z = 0;
  if (y > 37 && y < 84) { const h = at(NOSE, y, 1), w = at(NOSE, y, 2); z += h * Math.pow(Math.max(0, 1 - smooth(0, 1.4, X / w)), 1.2); z += 1.9 * G(X - 5.6, 2.8) * G(y - 43.4, 3) - 0.4 * G(X - 9.6, 1.6) * G(y - 43.2, 3); }
  z -= 0.5 * G(X, 1.6) * smooth(32, 34, y) * smooth(39, 36.5, y);
  if (X < 24 && y > 14 && y < 38) {
    const k = Math.min(18.2, X), top = at(LIPS, k, 1), m = at(LIPS, k, 2), bot = at(LIPS, k, 3), s = 1 - (k / 18.2) ** 2.4, up = clamp((y - m) / Math.max(0.4, top - m)), lo = clamp((m - y) / Math.max(0.4, m - bot));
    if (y >= m) z += (0.2 + 2.5 * s) * Math.sqrt(Math.max(0, 1 - (up * 0.98 - 0.12) ** 2)) * smooth(top + 1.8, top - 0.4, y) * smooth(20, 16.4, X); else z += (0.2 + 2.7 * s) * Math.sqrt(Math.max(0, 1 - ((lo - 0.38) / 0.66) ** 2)) * smooth(bot - 2, bot + 0.6, y) * smooth(20, 16.4, X);
    z -= (0.8 * s + 0.4) * G(y - m, 1.1) * smooth(19.6, 16.8, X) + 0.6 * G(X, 12) * G(y - 16.6, 2.8) + 0.5 * G(X - 19.4, 2.4) * G(y - 32.8, 2.8);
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
  const grid = (down: boolean) => cols.map((c) => ys.map((y): V3 => { const x = (c / 50) * at(MASK, y, 1), p = faceAt(x, y, 0, down), side = 1 - p[2] / Math.max(1, at(MASK, y, 2)); return [p[0] * (y < 0 ? 0.7 : 1), y + 2.4 * G(x - 30, 20) * G(y - 97, 8) - 1.2 * G(x + 26, 18) * G(y - 96, 7) + 1.9 * G(x - 17, 8) * G(y - 31, 7) + (y < 0 ? 0.6 : 0) + 3 * smooth(0.3, 0.95, side) * smooth(26, 2, y), p[2] + y * (y < 0 ? 16 : 0)]; })), P = grid(false), from = M.verts, S = new MeshBuild(PLAIN_UV);
  const box = (i: number, j: number, t: (x: number, y: number) => boolean) => { for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) if (!t(P[a][b][0], P[a][b][1])) return false; return true; };
  const kind = P.map((c, i) => c.map((_, j) => (i > P.length - 2 || j > ys.length - 2 ? 0 : box(i, j, inEye) ? 1 : box(i, j, inNose) ? 3 : box(i, j, inMouth) ? 2 : 0))), map = [faceUV.front, faceUV.eye, faceUV.mouth, faceUV.nose].map((g) => (p: V3) => g(p[0], p[1]));
  for (const [m, g] of [[M, P], [S, grid(true)]] as const) put(m, f, g, { bone, soft: 1, about: [0, 60, 0], color: () => [1, 1, 1], uv: (i, j) => map[kind[i][j]], face: (i, j) => kind[i][j] === 1 || kind[i][j] === 2, rough: (i, j) => { const [x, y] = P[i][j], X = Math.abs(x); return X > 13 && X < 40 && y > at(EYE, X, 1) && y < at(EYE, X, 2) ? 0.9 : 0.66; } });
  // (what looks down under the jaw is lit as if it looked ahead: a soft turn, not a dark edge)
  for (const [m, a] of [[M, from], [S, 0]] as const) for (let v = a; v < m.pos.length / 3; v++) { const n = m.nrm, i = v * 3, low = lerp(-0.6, -1, smooth(-4, 44, (m.pos[i + 1] - f.base) / f.u)); if (n[i + 1] < low) { const k = Math.hypot(n[i], n[i + 2]) || 1, w = Math.sqrt(1 - low * low) / k; n[i + 1] = low; if (k < 0.05) { n[i] = 0; n[i + 2] = Math.sqrt(1 - low * low); } else { n[i] *= w; n[i + 2] *= w; } } }
  // the lashes: a thick soft fringe at the outer half of the lid, and where each lies when the lid is down
  const ink = rgb(0x120c0e), nl = [4, 3, 0][lod], rows = lod ? [0, 0.5, 1] : [0, 0.3, 0.65, 1];
  for (const sd of [1, -1]) for (let i = 0; i < nl; i++) {
    const s = (i + 0.5) / nl, x = lerp(36, 47, s), y = (x > EX[1] ? WING(x) : linerTop(x)) - 0.6, len = lerp(3.4, 7.6, smooth(0, 0.8, s)) * [1, 0.9, 1.05][i % 3], out = lerp(0.3, 0.95, s), w = lerp(0.75, 1.15, s), kx = clamp(x, 12, 43), a = faceAt(sd * x, y, 0.15), b = faceAt(sd * kx, shutLine(kx), 0.35, true);
    const open = rows.map((t): V3 => [a[0] + sd * out * len * (0.3 * t + 0.6 * t * t), a[1] + lerp(0.9, 0.6, s) * len * (0.42 * t + 0.5 * t * t), a[2] + len * 0.5 * Math.sin(t * 1.5)]), shut = rows.map((t): V3 => [b[0] + sd * out * len * 0.75 * (0.4 * t + 0.5 * t * t), b[1] - len * (0.6 * t - 0.3 * t * t), b[2] + len * 0.6 * Math.sin(t * 1.3)]);
    const rib = (L: V3[]) => [-1, 1].map((g) => L.map((q, j): V3 => { const p = L[Math.max(0, j - 1)], n = L[Math.min(L.length - 1, j + 1)], dx = n[0] - p[0], dy = n[1] - p[1], l = Math.hypot(dx, dy) || 1, h = w * (1 - rows[j] ** 1.5) * g; return [q[0] + (dy / l) * h * sd, q[1] - (dx / l) * h * sd, q[2]]; }));
    for (const flip of [sd < 0, sd > 0]) { const o = { bone, flip, rough: 0.9, color: () => ink }; put(M, f, rib(open), o); put(S, f, rib(shut), o); }
  }
  return { from, pos: S.pos, nrm: S.nrm };
}
/** an ear, half under the hair: a shell with its rim and its hollow */
function ear(M: MeshBuild, f: Frame, lod: Lod, bone: number, sd: number, skin: ReturnType<typeof rgb>) {
  if (lod === 2) return; const n = lod ? 10 : 22, R = lod ? [0, 0.8, 1, 0.9] : [0, 0.45, 0.72, 0.88, 1, 0.98, 0.86], H = lod ? [-1, 3.4, 3, -3] : [-0.6, -0.8, 1.2, 4, 3.6, 1.4, -4];
  put(M, f, Array.from({ length: n + 1 }, (_, i) => R.map((r, j): V3 => { const q = (i / n) * TAU, u = Math.cos(q) * (Math.sin(q) > 0 ? 9.4 : 7), v = Math.sin(q) * (Math.sin(q) > 0 ? 13 : 14.5), o = H[j] * (0.7 + 0.3 * Math.sin(q)) * 1.7 + 1.5 - 0.25 * u * r; return [sd * (52 + o + 0.16 * -(u * r - 4)), 58 + v * r, 1 - u * r - 0.12 * v * r]; })), { bone, wrap: true, faces: [sd, 0, 0.2], soft: 1, rough: 0.62, color: (_i, j) => mulc(skin, [0.78, 0.76, 0.9, 1, 1, 0.94, 0.8][lod ? j * 2 : j]) });
}

// ------------------------------------------------------------------------------------------------ the hair
const unit = (p: V3): V3 => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; }, add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => add(a, b, -1), cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** a smooth line through places */
const curve = (K: V3[]) => (s: number): V3 => { const u = s * (K.length - 1), i = Math.max(0, Math.min(K.length - 2, Math.floor(u))), t = u - i, p = (k: number) => K[clamp(k, 0, K.length - 1)]; return [0, 1, 2].map((d) => { const a = p(i - 1)[d], q = p(i)[d], r = p(i + 1)[d], z = p(i + 2)[d]; return 0.5 * (2 * q + (r - a) * t + (2 * a - 5 * q + 4 * r - z) * t * t + (3 * q - a - 3 * r + z) * t * t * t); }) as V3; };
/** the way her hair goes, seven lines a side from the parting (on her left) over the head and down to its ends: from the one along her
 *  forehead (first) to the one down the middle of her back (last, the same for both sides). Ten places a line */
const BACK: V3[] = [[11, 184, -22], [5, 184, -50], [1, 168, -84], [0, 134, -112], [0, 90, -127], [0, 42, -130], [0, -4, -143], [0, -58, -158], [0, -122, -162], [0, -212, -140]];
const RIGHT: V3[][] = [
  [[25, 122, 64], [6, 127, 70], [-19, 120, 69.5], [-41, 104, 61], [-54, 81, 36], [-60, 54, 2], [-62, 14, -18], [-76, -40, -54], [-94, -92, -74], [-92, -146, -84]],
  [[25, 135, 63], [2, 148, 68], [-31, 143, 62], [-65, 119, 46], [-88, 85, 24], [-93, 48, 2], [-98, 6, -16], [-118, -38, -52], [-122, -88, -74], [-116, -150, -86]],
  [[24, 152, 52], [-3, 169, 50], [-41, 161, 38], [-80, 131, 18], [-108, 91, -8], [-108, 45, -30], [-118, 3, -50], [-140, -42, -74], [-136, -96, -88], [-124, -160, -95]],
  [[21, 167, 32], [-9, 183, 22], [-50, 171, 4], [-86, 138, -22], [-108, 95, -46], [-104, 48, -66], [-114, 2, -86], [-132, -47, -104], [-122, -107, -114], [-104, -172, -112]],
  [[17, 177, 10], [-11, 189, -8], [-47, 176, -34], [-75, 141, -62], [-89, 95, -86], [-84, 46, -98], [-92, -1, -118], [-100, -52, -136], [-88, -112, -144], [-72, -196, -128]],
  [[13, 183, -8], [-7, 188, -32], [-29, 173, -66], [-44, 137, -98], [-52, 92, -118], [-50, 44, -122], [-54, -3, -137], [-56, -56, -154], [-48, -119, -158], [-37, -208, -138]], BACK];
const LEFT: V3[][] = [
  [[25, 122, 64], [35, 118, 61.5], [44, 108, 54], [49, 95, 42], [51, 78, 24], [54, 50, -10], [59, 8, -26], [72, -34, -52], [88, -84, -70], [92, -140, -82]],
  [[25, 135, 63], [43, 140, 57], [63, 124, 43], [81, 99, 23], [92, 70, 0], [90, 38, -22], [94, 3, -38], [112, -38, -60], [118, -88, -78], [112, -146, -88]],
  [[24, 152, 52], [47, 159, 42], [73, 139, 23], [93, 107, 0], [104, 70, -24], [98, 36, -46], [106, -2, -62], [128, -45, -82], [130, -97, -94], [118, -155, -98]],
  [[21, 167, 32], [47, 173, 15], [75, 151, -8], [95, 113, -32], [102, 70, -54], [96, 34, -72], [106, -6, -90], [124, -50, -106], [116, -110, -114], [98, -168, -110]],
  [[17, 177, 10], [41, 179, -14], [63, 157, -42], [79, 117, -70], [84, 72, -90], [80, 32, -104], [88, -8, -122], [96, -56, -138], [84, -116, -144], [70, -193, -126]],
  [[13, 183, -8], [25, 181, -36], [37, 160, -72], [46, 120, -102], [50, 76, -118], [48, 33, -126], [52, -9, -141], [54, -61, -156], [46, -123, -158], [36, -206, -136]], BACK];
/** what the hair is wrapped round, by the height: which way is out */
const axis = (p: V3): V3 => [clamp(p[0], -30, 30) * 0.3, Math.min(p[1] - 2, 84), lerp(-62, -26, smooth(-40, 90, p[1]))];
export interface LeilaBones { head: number; chest: number; hang: [number, number, number] }
/** where the three bones of the hair down her back are, in the head's ruler */
export const HANG_AT: V3[] = [[0, -6, -112], [0, -64, -140], [0, -122, -148]];
type Tan = [number, V3, number];

export function leilaHead(M: MeshBuild, f: Frame, lod: Lod, b: LeilaBones, t: LeilaHair & { skin: number }) {
  const lids = face(M, f, lod, b.head), skin = rgb(t.skin); for (const sd of [1, -1]) ear(M, f, lod, b.head, sd, skin);
  // the back of her head under the hair: skin below, the hair's own shade where it is covered
  { const D = [[-1, 8, 6], [2, 15, 14], [8, 26, 24], [16, 37, 34], [28, 46, 46], [44, 52, 58], [62, 53.4, 66], [84, 52.4, 68], [106, 48.4, 64], [124, 40.6, 54], [140, 28, 36], [148, 10, 12]].filter((_, i) => lod < 2 || i % 2 || !i), n = [16, 8, 6][lod], hc = mulc(rgb(t.dark), 0.9);
    put(M, f, Array.from({ length: n + 1 }, (_, i) => D.map(([y, a, d]): V3 => { const q = (i / n) * Math.PI; return [Math.cos(q) * a * 0.99, y + (y < 0 ? 3 : 0), 11 - Math.sin(q) ** 0.8 * d]; })), { bone: b.head, about: [0, 70, 10], soft: 1, rough: 0.7, color: (_i, _j, p) => (p[1] > 66 || p[2] < -36 ? hc : mulc(skin, 0.96)) }); }
  const mid = rgb(t.hair), light = rgb(t.light), dark = rgb(t.dark), tangents: Tan[] = [], h0 = M.verts;
  const tangent = (L: V3[], j: number) => unit(sub(L[Math.min(L.length - 1, j + 1)], L[Math.max(0, j - 1)]));
  // the hair itself: broad locks side by side, low and smooth over the head, round and waving where they hang, each to its own soft end
  const ns = [44, 16, 7][lod], per = [7, 4, 2][lod], ss = Array.from({ length: ns + 1 }, (_, i) => i / ns);
  const wave = (s: number) => smooth(0.36, 0.56, s), sway = (s: number, k: number) => 13 * wave(s) * Math.sin(s * 23 + k);
  const lines = (sd: number) => (sd > 0 ? LEFT : RIGHT);
  /** a layer of them: how many a side, where the first starts, how far in it lies, how long its ends are */
  const layer = (sd: number, count: number, from: number, deep: number, ends: number[], s0: number, uv: number) => {
    const cols: { l: number; q: number }[] = []; for (let l = 0; l < count; l++) for (let i = 0; i <= per; i++) cols.push({ l, q: i / per });
    const ts = ss.map((s) => lerp(s0, 1, s)), P = cols.map(({ l, q }) => ts.map((s): V3 => {
      const pin = (lod === 2 ? 0.25 : 0.82) * (1 - Math.sqrt(Math.max(0, 1 - clamp((s - 0.7) / 0.3) ** 2.2))), U = l + from + lerp(q, 0.5, pin), G0 = lines(U > 6 ? -sd : sd), K = G0[0].map((_, j) => curve(G0.map((g) => g[j]))((U > 6 ? 12 - U : U) / 6)), end = lerp(1, ends[l], smooth(0.6, 1, s)), C = curve(K), p = C(s * end), o = unit(sub(p, axis(p))), r = Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 2)), w = wave(s), T = unit(sub(C(Math.min(1, s * end + 0.02)), C(Math.max(0, s * end - 0.02)))), side = cross(T, o), ph = l * 1.4 + deep * 0.1 + (sd > 0 ? 0.7 : 0);
      const start = smooth(0, 0.05, s), up = (lod === 2 ? 2 : lerp(4.4, 15, w) * (1 - pin) * (r - 0.55) * lerp(0.4, 1, start)) + 5 * w * Math.cos(s * 23 + ph) - deep;
      return add(add(p, o, up), side, sway(s, ph - 0.9) * (lod === 2 ? 0.7 : 1) * (l + from + q < 0.01 ? smooth(0.5, 0.7, s) : 1)); }));
    put(M, f, P, { bone: b.head, about: axis, rough: 0.6, uvij: (i, j) => [KIND.hair + uv + ((cols[i].l * 3) % 7) + cols[i].q * 14, ts[j] * 1.5], color: (i, j) => {
      const { l, q } = cols[i], gap = lod === 2 ? 1 : smooth(0, 0.34, Math.min(q, 1 - q)), s = ts[j], w = wave(s), bow = 0.5 + 0.5 * Math.cos(s * 23 + l * 1.4 + deep * 0.1 + (sd > 0 ? 0.7 : 0)); tangents.push([M.verts, tangent(P[i], j), 0.62 * gap * smooth(0.02, 0.12, s) * lerp(1, 0.45 + 0.55 * bow, w)]);
      return mulc(mixc(mixc(dark, mid, lerp(0.34, 1, gap)), light, gap * (0.3 + 0.2 * ((l * 5) % 3) / 2) * lerp(0.6 + 0.4 * G(s - 0.24, 0.14), bow, w)), (deep ? 0.8 : 1) * lerp(0.7, 1, smooth(0, 0.05, s)) * lerp(1, 0.8 + 0.2 * bow, w)); } });
  };
  for (const sd of [1, -1]) {
    const G0 = lines(sd); layer(sd, 6, 0, 0, [0.95, 1, 0.97, 1, 0.98, 1.0], 0, sd > 0 ? -30 : -27);
    // (under them a second row, each behind where two of the first meet; the last goes across the middle of her back)
    if (lod < 2) layer(sd, sd > 0 ? 6 : 5, 0.5, 13, [0.95, 0.97, 0.97, 0.96, 0.97, 0.98], 0.36, sd > 0 ? -9 : -6);
    // the hair's under side, dark, seen beside her neck and under the ends
    const kn = [10, 4, 3][lod], sn = [16, 7, 4][lod], I = Array.from({ length: kn + 1 }, (_, i) => Array.from({ length: sn + 1 }, (_, j): V3 => { const s = lerp(0.02, lerp(0.8, 0.985, smooth(0, 0.5, i / kn)), j / sn), p = curve(G0[0].map((_, k) => curve(G0.map((g) => g[k]))(i / kn)))(s), o = unit(sub(p, axis(p))); return add(p, o, lerp(-5, -27, smooth(0.15, 0.5, s)) + 5 * smooth(0.75, 0.94, s) - 3 * Math.min(1, i / 2)); }));
    put(M, f, I, { bone: b.head, about: (p) => add(p, unit(sub(p, axis(p))), 100), rough: 0.8, uvij: (i, j) => [KIND.hair + 28 + i * 0.3, j * 0.12], color: (_i, j) => { tangents.push([M.verts, [0, -1, 0], 0]); return mulc(mid, lerp(1.05, 0.55, smooth(0.6, 0.85, j / sn))); } });
  }
  /** a lock of its own: along a line of places, so wide and so thick, flat side out, thinning to its tip */
  const lock = (L: V3[], w: (s: number) => number, th: number, o: { seed: number; out?: (p: V3) => V3; tone?: number; m?: number }) => {
    const m = o.m ?? [9, 6, 4][lod], T = L.map((_, j) => tangent(L, j)), P = L.map((p, j) => { const s = j / (L.length - 1), n0 = unit(o.out ? o.out(p) : sub(p, axis(p))), sx = unit(cross(T[j], n0)), n = cross(sx, T[j]), W = w(s); return Array.from({ length: m + 1 }, (_, i): V3 => { const q = (i / m) * TAU, x = Math.cos(q) * W, y = Math.sin(q) * W * th * (1 + 0.14 * Math.cos(q * 3 + o.seed)); return add(add(p, sx, x), n, y); }); });
    put(M, f, P, { bone: b.head, wrapJ: true, about: ((p: V3) => { let best = L[0], d = 1e9; for (const q of L) { const e = Math.hypot(...sub(p, q)); if (e < d) { d = e; best = q; } } return best; }), rough: 0.6, uvij: (i, j) => [KIND.hair + 2 + o.seed * 0.7 + Math.abs(j / m - 0.5) * 18, (i / (L.length - 1)) * 1.1 + o.seed * 0.2], color: (i, j) => {
      const q = (j / m) * TAU, up = 0.5 + 0.5 * Math.sin(q); tangents.push([M.verts, T[i], 0.6 * up]); return mulc(mixc(mixc(dark, mid, 0.3 + 0.7 * up), light, 0.42 * up), o.tone ?? 1); } });
  };
  const line = (n: number, g: (s: number) => V3) => Array.from({ length: n + 1 }, (_, i) => g(i / n)), N = [30, 11, 6][lod];
  // the locks of their own: two swept off the forehead, the big one that falls over her right shoulder to the chest, the wide waves outside
  const own: [number, V3[], number, number][] = [
    [15, [[24, 127, 60], [6, 137, 68], [-20, 132, 68], [-45, 114, 58], [-68, 92, 36], [-90, 70, 12], [-104, 44, -4], [-99, 14, -14], [-112, -20, -32]], 0.42, 1],
    [17, [[23, 146, 54], [-4, 161, 58], [-38, 154, 49], [-72, 130, 32], [-99, 98, 8], [-121, 66, -10], [-108, 34, -24], [-118, 0, -40], [-147, -34, -60], [-146, -72, -74], [-130, -106, -80], [-142, -138, -84]], 0.42, 2],
    [23, [[-72, 102, -8], [-79, 74, -16], [-81, 42, -9], [-73, 8, 14], [-47, -26, 42], [-37, -58, 62], [-54, -92, 80], [-50, -118, 88], [-18, -132, 86]], 0.5, 3],
    [15, [[-84, 60, -10], [-94, 20, -6], [-92, -14, 12], [-74, -48, 46], [-66, -76, 66], [-72, -104, 78], [-60, -124, 82]], 0.5, 4],
    [13, [[25, 128, 60], [40, 132, 60], [59, 119, 47], [78, 96, 28], [97, 70, 6], [106, 44, -12], [99, 14, -28], [110, -16, -44]], 0.42, 5],
    [16, [[60, 60, -14], [72, 36, -20], [82, 8, -28], [100, -20, -42], [130, -50, -62], [139, -84, -76], [122, -116, -84], [134, -148, -86]], 0.55, 6]];
  for (const [w, K, th, k] of own) if (lod < 2 || k < 4) lock(line(N, curve(K)), (s) => w * lerp(k === 4 || k === 6 ? 0.5 : k === 3 ? 0.12 : 0.3, 1, smooth(0, 0.25, s)) * Math.max(0.03, 1 - smooth(0.6, 1.02, s) ** 1.5), th, { seed: k * 3, tone: 1, m: k === 3 ? [18, 8, 5][lod] : undefined });
  const h1 = M.verts;
  // the hoops: gold, a little open rings hanging from the lobes
  if (lod < 2) for (const sd of [1, -1]) { const n = lod ? 10 : 22, m = lod ? 4 : 7, c: V3 = [sd * 58.5, 38, 1]; put(M, f, Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = (i / n) * TAU, r = (j / m) * TAU, R = 7.4 + 1.75 * Math.cos(r), a = Math.sin(q) * R; return [c[0] + sd * (0.62 * a + 1.75 * Math.sin(r) * 0.78), c[1] + Math.cos(q) * R, c[2] + 0.78 * a - 1.75 * Math.sin(r) * 0.62]; })), { bone: b.head, wrap: true, wrapJ: true, rough: 0.3, about: (p) => { const d = sub(p, c), a = d[0] * sd * 0.62 + d[2] * 0.78, l = Math.hypot(a, d[1]) || 1; return [c[0] + sd * 0.62 * (a / l) * 7.4, c[1] + (d[1] / l) * 7.4, c[2] + 0.78 * (a / l) * 7.4]; }, uvij: () => [KIND.plain + 0.5, STUFF.gold], color: () => rgb(t.gold) }); }
  // (over her head it goes with the head; lower, with her chest, and what hangs behind her swings)
  const share = (p: V3): [number, number][] => { const w = smooth(24, -52, p[1]); if (w <= 0) return [[b.head, 1]]; if (p[2] > 4 - 0.25 * Math.max(0, -p[1])) return [[b.head, 1 - w], [b.chest, w]]; const s = clamp((-6 - p[1]) / 58, 0, 2), i = Math.min(1, Math.floor(s)), k = s - i; return ([[b.head, 1 - w], [b.hang[i], w * (1 - k)], [b.hang[i + 1], w * k]] as [number, number][]).filter((e) => e[1] > 0.002); };
  return { tangents, lids, hair: [h0, h1] as [number, number], share };
}
