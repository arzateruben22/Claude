// Luna's body and clothes (owner, 2026-12-22; brief owner-refs/briefs/luna-2026-12-22.md): the ivory lace dress over its nude
// lining, sheer lace sleeves to the wrist, a satin belt, a full pleated skirt above the knee with a scalloped hem, and pearl
// Mary Janes on a block heel with a gold buckle and a daisy. The lace is one small repeating tile (luna-paint.ts) laid over the
// skin or the lining: opaque, so nothing has to be sorted and the whole of her is one draw call. Metres, her rest pose.
import type { MeshBuild, V3 } from './geo';
import * as THREE from 'three';
import { B } from '../people/body';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { KIND, STUFF } from './luna-paint';
import { type LunaTones } from './luna-cloth';
import { put, daisy, rgb, mixc, mulc, clamp, Lod, SurfO } from './luna-head';
import type { Look } from './spec';
import { lunaTop, lunaArm, lunaBottom, lunaShaft, shoeTones, SKIRTS } from './luna-outfit';
import { lunaTails } from './luna-trim';

export interface LunaFit { a: number; armX: number; pivY: number; upper: number; fore: number; hand: number; hipX: number; kneeX: number; footX: number; hipY: number; kneeY: number; ankleY: number; chinY: number; belt: number; hem: number }
export { TONES, type LunaTones } from './luna-cloth';
/** pearl, gold and satin: what luna.ts draws there (the pearl's grain by the place on the shoe) */
const PEARL = (_i: number, _j: number, p: V3): [number, number] => [KIND.plain + (p[0] + p[1]) * 20, STUFF.pearl + 0.3 + p[2] * 3.4];
const GOLD = () => [KIND.plain + 0.5, STUFF.gold] as [number, number], SATIN = () => [KIND.plain + 0.5, STUFF.satin] as [number, number];
const F = { base: 0, u: 1 }, G = (v: number, s: number) => Math.exp(-((v / s) ** 2)), TAU = Math.PI * 2;
/** away from her middle */
const AX = (p: V3): V3 => [0, p[1], 0];
const pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
/** the tile's repeats a metre: a flower is about 4 cm */
const LACE = 5.4;

// ---- the torso: y; half its width; its front; its back
const TORSO = [[1.06, 0.094, 0.07, -0.07], [1.105, 0.0825, 0.063, -0.058], [1.14, 0.0845, 0.066, -0.058], [1.18, 0.092, 0.074, -0.064], [1.22, 0.099, 0.081, -0.071], [1.26, 0.105, 0.084, -0.077], [1.3, 0.113, 0.077, -0.08], [1.33, 0.122, 0.065, -0.077], [1.35, 0.121, 0.055, -0.071], [1.366, 0.103, 0.047, -0.063], [1.38, 0.077, 0.042, -0.055], [1.395, 0.055, 0.04, -0.048], [1.415, 0.0435, 0.04, -0.041], [1.44, 0.0405, 0.0405, -0.038], [1.475, 0.0405, 0.044, -0.036], [1.51, 0.041, 0.046, -0.036]];
const P_T = 2.25;
export function torsoAt(q: number, y: number, o = 0): V3 {
  const w = at(TORSO, y, 1) + o, c = Math.cos(q), x = pw(Math.sin(q), 2 / P_T) * w, f = at(TORSO, y, 2) + o, b = -at(TORSO, y, 3) + o; let z = pw(c, 2 / P_T) * (c > 0 ? f : b);
  if (c > 0) z += c ** 0.5 * (0.034 * (G(Math.abs(x) - 0.047, 0.036) + 0.32 * G(x, 0.03)) * G(y - 1.243, y > 1.243 ? 0.046 : 0.034));
  else z -= 0.006 * G(Math.abs(x) - 0.05, 0.03) * G(y - 1.29, 0.05) - 0.007 * G(x, 0.016) * smooth(1.1, 1.16, y) * smooth(1.38, 1.3, y);
  return [x, y, z];
}
/** the torso's front straight ahead at x */
export const chestZ = (x: number, y: number) => { let a = 0, b = Math.PI / 2; for (let i = 0; i < 18; i++) { const q = (a + b) / 2; if (torsoAt(q, y)[0] < Math.abs(x)) a = q; else b = q; } return torsoAt(a, y)[2]; };
/** the dress's neckline: a wide scoop in front, high at the back */
export const neckline = (q: number) => { const c = Math.cos(q), s = Math.abs(Math.sin(q)); return c > 0 ? 1.308 + 0.068 * s ** 2.6 : 1.374 - 0.022 * smooth(0.2, 1, -c); };

function torso(M: MeshBuild, lod: Lod, t: LunaTones, wears: Look | null) {
  const n = [56, 24, 10][lod], lace = rgb(t.lace), lining = rgb(t.lining), skin = rgb(t.skin), satin = rgb(t.satin), qs = Array.from({ length: n + 1 }, (_, i) => (i / n) * TAU);
  if (wears?.pieces!.top) lunaTop(M, lod, wears); else {
  // the bodice, waist to neckline
  const m = [22, 9, 4][lod], bod = qs.map((q) => Array.from({ length: m + 1 }, (_, j) => torsoAt(q, lerp(1.1, neckline(q), j / m), 0.0022)));
  put(M, F, bod, { bone: B.chest, wrap: true, about: AX, soft: 0.25, rough: 0.72, uvij: (i, _j, p) => [KIND.lined + (i / n) * 3, p[1] * LACE], color: (i, _j, p) => { const k = 1 - 0.2 * smooth(0.55, 1, Math.abs(Math.sin(qs[i]))) * smooth(1.14, 1.2, p[1]) - 0.05 * G(p[1] - 1.196, 0.018) * Math.max(0, Math.cos(qs[i])) - 0.1 * smooth(1.13, 1.11, p[1]); return mulc(mixc(lining, lace, 0.35), k); } });
  // its edge: a cord, and the little loops that stand up from it
  if (lod < 2) {
    const N = lod ? 48 : 150, ring = Array.from({ length: N + 1 }, (_, i) => { const q = (i / N) * TAU, y = neckline(q), a = torsoAt(q, y - 0.007, 0.0028), b = torsoAt(q, y - 0.0035, 0.0052), c = torsoAt(q, y, 0.0036), d = torsoAt(q, y + 0.001, 0.0006); return [a, b, c, d]; });
    put(M, F, ring, { bone: B.chest, wrap: true, about: AX, rough: 0.7, color: (_i, j) => mulc(lace, [0.82, 1, 0.95, 0.6][j]) });
    if (!lod) { const K = 76, per = 6; put(M, F, Array.from({ length: K * per + 1 }, (_, i) => { const q = (i / (K * per)) * TAU, y = neckline(q), h = 0.0065 * Math.sqrt(Math.abs(Math.sin((i / per) * Math.PI))); return [torsoAt(q, y - 0.001, 0.003), torsoAt(q, y + h, 0.0026)]; }), { bone: B.chest, about: AX, rough: 0.7, color: (i, j) => mulc(lace, j ? 1 : i % per === 3 ? 0.62 : 0.86) }); }
  }
  }
  // the skin above it: the chest, the shoulders' tops, the neck up into the head
  const ys = [[-0.03, -0.006, 0.006, 0.02, 0.034], [-0.03, 0, 0.026], [-0.02, 0.02]][lod], up = [[1.4, 1.415, 1.435, 1.46, 1.49], [1.405, 1.43, 1.485], [1.42, 1.48]][lod];
  put(M, F, qs.map((q) => { const y = neckline(q); return [...ys.map((d) => torsoAt(q, Math.min(1.392, y + d), d < 0 ? -0.002 : 0)), ...up.map((v) => torsoAt(q, Math.max(v, 1.393), 0))]; }), { bone: B.chest, wrap: true, about: AX, soft: 1, rough: 0.56,
    mix: (p) => (p[1] < 1.385 ? null : p[1] < 1.43 ? [B.neck, smooth(1.385, 1.43, p[1])] : null),
    color: (i, _j, p) => { const c = Math.cos(qs[i]), x = Math.abs(p[0]), front = Math.max(0, c); const collar = G(p[1] - (1.352 + 0.12 * Math.max(0, x - 0.02)), 0.006) * smooth(0.012, 0.03, x) * front, throat = G(x, 0.012) * G(p[1] - 1.362, 0.012) * front; return mulc(skin, 1 + 0.02 * collar - 0.05 * throat - 0.44 * smooth(1.395, 1.445, p[1])); } });
  // the satin belt
  if (wears?.pieces!.bottom) return;
  const bn = [48, 20, 10][lod], prof = lod === 2 ? [[1.099, 0.009], [1.133, 0.008]] : [[1.0985, 0.002], [1.099, 0.0058], [1.1055, 0.0066], [1.1265, 0.0062], [1.1325, 0.0052], [1.133, 0.0015]];
  put(M, F, Array.from({ length: bn + 1 }, (_, i) => { const q = (i / bn) * TAU; return prof.map(([y, o]) => torsoAt(q, y, o)); }), { bone: B.spine, wrap: true, about: AX, rough: 0.38, uvij: SATIN, color: (_i, j) => mulc(satin, lod === 2 ? 1 : [0.6, 0.86, 1, 1, 0.9, 0.6][j]) });
}

// ---- the skirt: how far it stands out, by how far below the belt
const FLARE = [[0, 0.082], [0.02, 0.095], [0.045, 0.113], [0.085, 0.134], [0.14, 0.158], [0.2, 0.18], [0.28, 0.208], [0.36, 0.235], [0.43, 0.257], [0.48, 0.272]];
export const PLEATS = 16;
/** the skirt at an angle and a depth below the belt; `o` off it */
export function skirtAt(q: number, d: number, belt: number, o = 0): V3 {
  const w = (q / TAU) * PLEATS, f = w - Math.floor(w), fold = Math.pow(Math.abs(Math.sin(Math.PI * f)), 0.62), r0 = at(FLARE, d, 1), deep = 0.23 * smooth(0, 0.12, d) * (0.62 + 0.38 * smooth(0.1, 0.4, d)), k = 1 + deep * (fold - 0.62) * (0.85 + 0.15 * Math.sin(q * 5 + 1)), r = r0 * k + o;
  return [Math.sin(q) * r, belt - d, Math.cos(q) * r * lerp(0.76, 0.95, smooth(0, 0.16, d))];
}
/** a skirt's inside, down to `H` below the belt (`lip`: its last row lies on the cloth this far above the hem, so no edge of the hem shows as a thread) */
function inside(M: MeshBuild, y: LunaFit, lod: Lod, H: number, lining: ReturnType<typeof rgb>, lip = 0) {
  const ln = [lip > 0.01 ? 96 : 48, 20, 9][lod], ld = lod === 2 ? [0.02, H - 0.02] : [0.02, 0.12, 0.25, H - 0.03, H - 0.012];
  put(M, F, Array.from({ length: ln + 1 }, (_, i) => ld.map((d, j): V3 => { const q = (i / ln) * TAU; if (lip && lod < 2 && j === ld.length - 1) return skirtAt(q, H - lip, y.belt, -0.0025); const r = at(FLARE, d, 1) * (1 - 0.1 * smooth(0, 0.12, d)) - 0.004; return [Math.sin(q) * r, y.belt - d, Math.cos(q) * r * lerp(0.76, 0.95, smooth(0, 0.16, d))]; })), { bone: B.hips, wrap: true, about: (p) => [2 * p[0], p[1], 2 * p[2]], rough: 0.85, color: (_i, j) => mulc(lining, lerp(0.42, 0.8, j / (ld.length - 1))) });
}
/** the ruby satin skirt of the wardrobe's top set (2026-12-22): the lace one's pleats and cloth, plainer and shorter, a gold line over its hem;
 *  the later sets' skirts are the same in their own colours, one tier over another (`share` of its length, `off` the one below; nothing of it is made above `from`, where the tier over it hides it) */
function pleated(M: MeshBuild, y: LunaFit, lod: Lod, base = 0x8a1029, line = 0xe2b04c, share = 1, off = 0.001, from = 0) {
  const ruby = rgb(base), gold = rgb(line), n = PLEATS * [8, 4, 2][lod], hem = (y.belt - y.hem - 0.035) * share;
  const ds = [[0, 0.006, 0.016, 0.03, 0.05, 0.075, 0.105, 0.14, 0.18, 0.22, 0.26, 0.3, 0.34, 0.38], [0, 0.05, 0.1, 0.17, 0.25, 0.33], [0, 0.06, 0.2]][lod].filter((d) => d < hem - 0.03 && !(lod === 1 && share < 1 && d === 0.05) && d >= from * (y.belt - y.hem - 0.035) - (from ? (lod === 2 ? 0.13 : 0.09) : 0)).concat(lod === 2 ? [hem] : [hem - 0.022, hem - 0.014, hem]);
  const valley = (q: number) => { const w = (q / TAU) * PLEATS, f = w - Math.floor(w); return 1 - Math.pow(Math.abs(Math.sin(Math.PI * f)), 0.5); };
  put(M, F, Array.from({ length: n + 1 }, (_, i) => { const q = (i / n) * TAU; return ds.map((d) => skirtAt(q, d, y.belt, off * smooth(0, 0.03, d) + 0.001)); }), { bone: B.hips, wrap: true, about: AX, soft: 0.25, rough: 0.42,
    color: (i, j) => mulc(lod < 2 && j === ds.length - 2 ? gold : ruby, 1 - 0.42 * valley((i / n) * TAU) * smooth(0, 0.05, ds[j])) });
  if (share === 1) inside(M, y, lod, hem, mulc(ruby, 0.8), 0.001);
}
function skirt(M: MeshBuild, y: LunaFit, lod: Lod, t: LunaTones) {
  const lining = rgb(t.lining), H = y.belt - y.hem, per = [8, 4, 2][lod], n = PLEATS * per, band = 0.043, body = H - band;
  const ds = [[0, 0.006, 0.016, 0.03, 0.05, 0.075, 0.105, 0.14, 0.18, 0.22, 0.26, 0.3, 0.34, 0.38], [0, 0.015, 0.05, 0.1, 0.17, 0.25, 0.33], [0, 0.06, 0.2]][lod].filter((d) => d < body - 0.012).concat(body);
  const valley = (q: number) => { const w = (q / TAU) * PLEATS, f = w - Math.floor(w); return 1 - Math.pow(Math.abs(Math.sin(Math.PI * f)), 0.5); };
  const shadeAt = (q: number, d: number) => 1 - 0.36 * valley(q) * smooth(0, 0.05, d) - 0.12 * smooth(0.03, 0, d);
  const g = Array.from({ length: n + 1 }, (_, i) => ds.map((d) => skirtAt((i / n) * TAU, d, y.belt)));
  put(M, F, g, { bone: B.hips, wrap: true, about: AX, soft: 0.25, rough: 0.74, uvij: (i, _j, p) => [KIND.lined + (i / n) * 7, p[1] * LACE], color: (i, j) => mulc(lining, shadeAt((i / n) * TAU, ds[j])) });
  // the border: eyelets, a cord over them, and the scallops themselves cut in the cloth
  const scal = lod === 0 ? 72 : lod === 1 ? 36 : 0, sp = lod === 0 ? 5 : 4, bn = scal ? scal * sp : n, foot = (u: number) => 0.02 + 0.26 * (1 - Math.sqrt(Math.max(0, 1 - (u * 0.98) ** 2)));
  const rows = scal ? [0, 0.12, 0.55, 1] : [0, 1], bg = Array.from({ length: bn + 1 }, (_, i) => { const q = (i / bn) * TAU, u = scal ? 2 * ((i / sp) % 1) - 1 : 0, end = scal ? foot(i % sp === 0 ? 1 : u) : 0.1; return rows.map((r): V3 => skirtAt(q, body + band * (1 - end) * r, y.belt, r === 0 ? 0.0006 : 0.0016)); });
  const uvAt = (i: number, j: number): [number, number] => { const u = scal ? 2 * ((i / sp) % 1) - 1 : 0, end = scal ? foot(i % sp === 0 ? 1 : u) : 0.1; return [KIND.border + (scal ? i / sp / 4 : (i / bn) * 18), (1 - end) * rows[j] + 0.004]; };
  put(M, F, bg, { bone: B.hips, wrap: true, about: AX, rough: 0.72, uvij: uvAt, color: (i, j) => mulc(lining, shadeAt((i / bn) * TAU, H) * (j === 0 ? 0.86 : 1)) });
  // its inside: the nude lining, seen when she sits and when it swings; the scallops hang below it, so close up they have a back too
  if (lod === 0) put(M, F, bg.map((_, i) => [0.1, 0.55, 1].map((r): V3 => { const q = (i / bn) * TAU, u = 2 * ((i / sp) % 1) - 1; return skirtAt(q, body + band * (1 - foot(i % sp === 0 ? 1 : u)) * r, y.belt, 0.0004); })), { bone: B.hips, wrap: true, about: (p) => [2 * p[0], p[1], 2 * p[2]], rough: 0.8, uvij: (i, j) => [uvAt(i, 0)[0], uvAt(i, 3)[1] * [0.1, 0.55, 1][j]], color: () => mulc(lining, 0.8) });
  inside(M, y, lod, H, lining, lod ? 0 : band - 0.008);
}

// ------------------------------------------------------------------------------------------------ the limbs
/** a round section: its middle, half its size across `u` and `w`, how square it is */
export interface Sec { c: V3; u: V3; w: V3; a: number; b: number; p?: number }
export const tube = (M: MeshBuild, S: Sec[], m: number, o: Omit<SurfO, 'wrapJ'> & { bump?: (q: number, i: number) => number }) =>
  put(M, F, S.map((s, i) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = (j % m / m) * TAU, e = 2 / (s.p ?? 2), k = 1 + (o.bump?.(q, i) ?? 0), x = pw(Math.cos(q), e) * s.a * k, z = pw(Math.sin(q), e) * s.b * k; return [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; })), { ...o, wrapJ: true });
/** the arm, by how far down it from the shoulder's joint (as a share of the whole to the wrist): its half width, its depth */
const ARM = [[-0.09, 0.012, 0.014], [-0.075, 0.026, 0.028], [-0.05, 0.034, 0.038], [-0.01, 0.0385, 0.0435], [0.05, 0.0385, 0.043], [0.12, 0.0365, 0.0405], [0.22, 0.034, 0.037], [0.34, 0.0318, 0.0335], [0.46, 0.0292, 0.0305], [0.535, 0.0282, 0.0295], [0.6, 0.0288, 0.031], [0.68, 0.0275, 0.0305], [0.8, 0.0232, 0.026], [0.92, 0.0182, 0.0215], [1, 0.0168, 0.0205], [1.06, 0.018, 0.024]];

/** where her arm is: a place t down it from the shoulder's joint, o out from its line, z forward */
export interface ArmAt { P(t: number, o: number, z: number): V3; N: V3; W: V3; sd: number }
/** her arm's section at a distance down it (`len`: to the wrist), `k` off her skin */
export const armSec = (A: ArmAt, len: number, tt: number, k = 0): Sec => { const s = tt / len; return { c: A.P(tt, -0.02 * (1 - smooth(-0.05, 0.3, s)), 0.003 * G(s - 0.66, 0.2)), u: A.N, w: A.W, a: at(ARM, s, 1) + k, b: at(ARM, s, 2) + k, p: 2.1 }; };
/** a sleeve and a hand along a straight arm (her own arm, or the driver's: `ArmAt` says where) */
export function lunaSleeve(M: MeshBuild, A: ArmAt, lod: Lod, len: number, el: number, bones: { arm: number; fore: number; chest: number | null }, t: LunaTones, from = -0.09) {
  const lace = rgb(t.lace), skin = rgb(t.skin), end = len - 0.012, m = [22, 11, 6][lod];
  const tOf = (p: V3) => { const o = A.P(0, 0, 0), e = A.P(1, 0, 0); return (p[0] - o[0]) * (e[0] - o[0]) + (p[1] - o[1]) * (e[1] - o[1]) + (p[2] - o[2]) * (e[2] - o[2]); };
  const sec = (tt: number, k = 0) => armSec(A, len, tt, k);
  const mix = (p: V3): [number, number] | null => { const v = tOf(p); return bones.chest !== null && v < 0.08 ? [bones.chest, 0.75 * (1 - smooth(-0.035, 0.06, v))] : [bones.fore, smooth(el - 0.036, el + 0.036, v)]; };
  const ss = ([[-0.09, -0.082, -0.07, -0.05, -0.025, 0.01, 0.05, 0.1, 0.16, 0.23, 0.31, 0.39, 0.45, 0.5, 0.535, 0.57, 0.62, 0.69, 0.77, 0.85, 0.92], [-0.09, -0.07, -0.03, 0.04, 0.14, 0.3, 0.45, 0.535, 0.62, 0.78, 0.92], [-0.08, -0.02, 0.16, 0.45, 0.62]][lod]).filter((v) => v >= from).map((v) => v * len), cuffTop = end - 0.02;
  const S = [...ss.filter((v) => v < cuffTop - 0.01), cuffTop].map((v) => sec(v, 0.0015));
  const uv = (p: V3): [number, number] => { const v = tOf(p), o = A.P(v, 0, 0), a = Math.atan2((p[0] - o[0]) * A.W[0] + (p[1] - o[1]) * A.W[1] + (p[2] - o[2]) * A.W[2], ((p[0] - o[0]) * A.N[0] + (p[1] - o[1]) * A.N[1] + (p[2] - o[2]) * A.N[2])); return [KIND.lace + (A.sd > 0 ? 0.4 : 0) + Math.abs(a) / Math.PI * 0.62, v * LACE * 0.9]; };
  tube(M, S, m, { bone: bones.arm, mix, flip: A.sd > 0, soft: 0.7, rough: 0.66, uvij: (_i, _j, p) => uv(p), color: (_i, _j, p) => { const v = tOf(p) / len; return mulc(skin, 0.94 - 0.2 * G(v - 0.535, 0.03) - 0.3 * smooth(-0.02, -0.085, v)); }, bump: lod === 2 ? undefined : (q, i) => { const v = S[i] ? tOf(S[i].c) / len : 0; return 0.02 * Math.sin(v * 90 + 2 * Math.cos(q)) * G(v - 0.535, 0.09); } });
  // the cuff: a cord and a scalloped edge over the hand
  const scal = [14, 7, 0][lod], n = scal ? scal * 4 : m, foot = (u: number) => 0.02 + 0.26 * (1 - Math.sqrt(Math.max(0, 1 - (u * 0.98) ** 2))), rows = [0, 0.3, 1];
  if (lod < 2) {
    const g = rows.map((r) => Array.from({ length: n + 1 }, (_, j): V3 => { const q = ((j % n) / n) * TAU, u = 2 * ((j / 4) % 1) - 1, e = 1 - foot(j % 4 === 0 ? 1 : u), v = cuffTop + 0.026 * e * r, s = sec(v, 0.0022 + 0.0022 * r), x = Math.cos(q) * s.a, z = Math.sin(q) * s.b; return [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; }));
    put(M, F, g, { bone: bones.fore, wrapJ: true, flip: A.sd > 0, rough: 0.7, uvij: (i, j) => { const u = 2 * ((j / 4) % 1) - 1, e = 1 - foot(j % 4 === 0 ? 1 : u); return [KIND.border + j / 16, e * rows[i] + 0.004]; }, color: () => mulc(skin, 0.86) });
    tube(M, [sec(cuffTop - 0.003, 0.0012), sec(cuffTop - 0.001, 0.0042), sec(cuffTop + 0.0025, 0.0042), sec(cuffTop + 0.004, 0.0018)], m, { bone: bones.fore, flip: A.sd > 0, rough: 0.7, color: (i) => mulc(lace, i === 0 || i === 3 ? 0.75 : 1) });
  }
  // the wrist
  tube(M, [sec(cuffTop - 0.004, -0.0008), sec(len, 0), sec(len + 0.012, 0)], m, { bone: bones.fore, flip: A.sd > 0, soft: 1, rough: 0.56, color: () => mulc(skin, 0.97) });
}

/** a hand along the arm: a slim palm, four fingers a little curled, the thumb in front, short pink nails. `curl` closes it (radians a joint) */
export function lunaHand(M: MeshBuild, A: ArmAt, lod: Lod, wr: number, b: { hand: number; fing: number; thumb: number }, t: LunaTones) {
  const skin = rgb(t.skin), nail = rgb(t.nails), flip = A.sd > 0, sec = (v: number, a: number, bb: number, o = 0, z = 0, p = 2.3): Sec => ({ c: A.P(wr + v, o, z), u: A.N, w: A.W, a, b: bb, p });
  const tOf = (p: V3) => { const o = A.P(wr, 0, 0), e = A.P(wr + 1, 0, 0); return (p[0] - o[0]) * (e[0] - o[0]) + (p[1] - o[1]) * (e[1] - o[1]) + (p[2] - o[2]) * (e[2] - o[2]); };
  const pal = [sec(0.004, 0.0168, 0.0205), sec(0.018, 0.0168, 0.0262, 0, 0.002), sec(0.036, 0.0163, 0.031, 0, 0.003, 2.5), sec(0.054, 0.0152, 0.0335, -0.001, 0.003, 2.7), sec(0.068, 0.0135, 0.0338, -0.002, 0.002, 2.8), sec(0.077, 0.0105, 0.0325, -0.003, 0.002, 2.8), sec(0.083, 0.004, 0.027, -0.004, 0.002, 2.6)];
  if (lod === 2) { tube(M, [pal[0], pal[3], sec(0.115, 0.012, 0.028, -0.008), sec(0.155, 0.005, 0.016, -0.022)], 6, { bone: b.hand, flip, soft: 1, rough: 0.56, mix: (p) => [b.fing, smooth(0.07, 0.09, tOf(p))], color: () => skin }); return; }
  tube(M, lod ? [pal[0], pal[2], pal[4], pal[6]] : pal, lod ? 10 : 18, { bone: b.hand, flip, soft: 1, rough: 0.54, bump: (q, i) => (lod ? 0 : 0.05 * smooth(3, 5, i) * Math.cos(q * 1) * Math.max(0, Math.sin(q * 4 + 0.6)) * (Math.cos(q) > 0 ? 1 : 0)), color: (_i, _j, p) => mulc(skin, 1 - 0.05 * smooth(0.074, 0.084, tOf(p))) });
  const finger = (bone: number, J: V3[], r: number[], mixTo: number | null, nailAt: boolean, back: V3) => {
    const nn = J.length - 1, S: Sec[] = J.map((j, i) => { const a = J[Math.max(0, i - 1)], c = J[Math.min(nn, i + 1)], d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize(), u = new THREE.Vector3(...back), w = new THREE.Vector3().crossVectors(d, u).normalize(); u.crossVectors(w, d).normalize(); if (w.x * A.W[0] + w.y * A.W[1] + w.z * A.W[2] < 0) w.negate(); return { c: j, u: [u.x, u.y, u.z], w: [w.x, w.y, w.z], a: r[i] * 0.94, b: r[i] }; });
    const e = J[nn], q = J[nn - 1], l = Math.hypot(e[0] - q[0], e[1] - q[1], e[2] - q[2]) || 1, tip = (k: number, s: number): Sec => ({ ...S[nn], c: [0, 1, 2].map((d) => e[d] + ((e[d] - q[d]) / l) * k * r[nn]) as V3, a: S[nn].a * s, b: S[nn].b * s });
    const all = lod ? [...S, tip(0.7, 0.05)] : [...S, tip(0.5, 0.82), tip(0.85, 0.45), tip(0.98, 0.03)];
    tube(M, all, lod ? 6 : 10, { bone, flip, soft: 1, rough: 0.54, mix: mixTo === null ? undefined : (p) => [mixTo, 1 - smooth(0.068, 0.084, tOf(p))], color: (i) => mulc(skin, i === 0 ? 0.95 : i >= nn ? 1.03 : 0.99) });
    if (nailAt && !lod) {
      const s = S[nn], P = (v: number, w: number, o: number): V3 => [0, 1, 2].map((d) => e[d] + ((e[d] - q[d]) / l) * v * r[nn] + s.w[d] * w * s.b + s.u[d] * (s.a * Math.sqrt(Math.max(0.05, 1 - w * w * 0.8)) + o)) as V3;
      put(M, F, [-0.72, -0.4, 0, 0.4, 0.72].map((w) => [-0.75, -0.6, 0.35, 0.9, 1.28].map((v, j): V3 => P(v - (j === 4 ? 0.35 * w * w : 0), w * (j === 4 ? 0.82 : 1), j === 0 ? -0.0003 : Math.abs(w) > 0.7 ? 0.0002 : 0.0007 - (j === 4 ? 0.0012 : 0)))), { bone, flip: A.sd > 0, rough: 0.2, color: (_i, j) => (j === 4 ? mixc(nail, [1, 0.94, 0.88], 0.5) : nail) });
    }
  };
  const P = (v: number, o: number, z: number) => A.P(wr + v, o, z);
  [[0.0245, 0.93, 0.0026, 0.0082], [0.0085, 1.02, 0.001, 0.0085], [-0.008, 0.96, -0.0008, 0.0081], [-0.0232, 0.76, -0.0032, 0.0071]].forEach(([z, l, dz, r], q) => {
    const cu = 1 + 0.14 * q, J = [P(0.066, -0.001, z), P(0.08, -0.002, z), P(0.08 + 0.018 * l, -0.0045 * cu, z + dz * 0.5), P(0.08 + 0.036 * l, -0.0095 * cu, z + dz), P(0.08 + 0.049 * l, -0.0155 * cu, z + dz * 1.4), P(0.08 + 0.061 * l, -0.023 * cu, z + dz * 1.6), P(0.08 + 0.071 * l, -0.0315 * cu, z + dz * 1.7)], R = [1.0, 1.04, 0.95, 1, 0.88, 0.86, 0.72].map((k) => k * r);
    const pick = lod ? [0, 1, 3, 6] : [0, 1, 2, 3, 4, 5, 6]; finger(b.fing, pick.map((k) => J[k]), pick.map((k) => R[k]), b.hand, true, A.N);
  });
  const J = [P(0.012, -0.003, 0.0155), P(0.026, -0.006, 0.026), P(0.044, -0.0095, 0.036), P(0.06, -0.0125, 0.0415), P(0.074, -0.0155, 0.0435), P(0.083, -0.0175, 0.0435)], R = [0.0125, 0.0118, 0.0096, 0.0096, 0.0085, 0.0068], pick = lod ? [0, 2, 3, 5] : [0, 1, 2, 3, 4, 5], bk: V3 = unit3([A.N[0] * 0.75 + A.W[0] * 0.66, A.N[1] * 0.75 + A.W[1] * 0.66, A.N[2] * 0.75 + A.W[2] * 0.66]);
  finger(b.thumb, pick.map((k) => J[k]), pick.map((k) => R[k]), b.hand, true, bk);
}
const unit3 = (p: V3): V3 => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };

// ---- the leg: y; half its width; half its depth; forward
export const LEG = [[0.12, 0.0266, 0.0375, 0.0035], [0.14, 0.0262, 0.037, 0.001], [0.165, 0.0258, 0.0335, -0.005], [0.2, 0.0285, 0.0365, -0.008], [0.25, 0.0375, 0.0445, -0.013], [0.31, 0.0482, 0.0555, -0.0185], [0.36, 0.0528, 0.0595, -0.0195], [0.41, 0.0522, 0.0575, -0.0135], [0.46, 0.0498, 0.0535, -0.004], [0.495, 0.0498, 0.053, 0.001], [0.53, 0.0518, 0.0545, 0.002], [0.6, 0.0575, 0.061, 0], [0.7, 0.0645, 0.07, -0.002], [0.8, 0.07, 0.078, -0.005], [0.88, 0.072, 0.081, -0.008]];
function leg(M: MeshBuild, y: LunaFit, lod: Lod, t: LunaTones, sd: number, upTo = 1) {
  const skin = rgb(t.skin), L = sd > 0, th = L ? B.thighL : B.thighR, sh = L ? B.shinL : B.shinR, X = (v: number) => (v > y.kneeY ? lerp(y.kneeX, y.hipX, (v - y.kneeY) / (y.hipY - y.kneeY)) : lerp(y.footX, y.kneeX, (v - y.ankleY) / (y.kneeY - y.ankleY)));
  const ys = [[0.166, 0.18, 0.196, 0.214, 0.234, 0.256, 0.28, 0.305, 0.34, 0.38, 0.42, 0.45, 0.475, 0.495, 0.515, 0.54, 0.58, 0.64, 0.7, 0.78, 0.86], [0.166, 0.21, 0.27, 0.34, 0.41, 0.46, 0.495, 0.53, 0.6, 0.72, 0.85], [0.12, 0.2, 0.34, 0.45, 0.54, 0.72]][lod].filter((v) => v < upTo), m = [22, 11, 6][lod];
  // (from the ankle down the tube turns forward and goes on as the top of her foot, into the shoe under the strap)
  const turn = lod === 2 ? [] : [[0.09, 0.0325, 47, 0.024, 0.0205], [0.108, 0.0165, 42, 0.026, 0.0293], [0.1245, 0.0055, 31, 0.0256, 0.0308], [0.14, -0.0008, 17, 0.0254, 0.032], [0.153, -0.0037, 7, 0.0255, 0.0328]].filter((_, i) => !lod || i % 2 === 0), vs = [...turn.map((r) => r[0]), ...ys];
  const S = [...turn.map(([v, z, q, a, b]): Sec => ({ c: [sd * X(Math.max(v, y.ankleY)), v, z], u: [sd, 0, 0], w: [0, Math.sin(q * Math.PI / 180), Math.cos(q * Math.PI / 180)], a, b, p: 2.05 })), ...ys.map((v): Sec => ({ c: [sd * X(v), v, at(LEG, v, 3)], u: [sd, 0, 0], w: [0, 0, 1], a: at(LEG, v, 1), b: at(LEG, v, 2), p: 2.05 }))];
  tube(M, S, m, { bone: sh, flip: sd < 0, soft: 1, rough: 0.5, mix: (p) => (p[1] > y.kneeY - 0.05 ? [th, smooth(y.kneeY - 0.045, y.kneeY + 0.045, p[1])] : p[1] < y.ankleY + 0.02 ? [L ? B.footL : B.footR, smooth(y.ankleY + 0.02, y.ankleY - 0.02, p[1])] : null),
    bump: lod === 2 ? undefined : (q, i) => { const v = vs[i], f = Math.max(0, Math.sin(q)), bk = Math.max(0, -Math.sin(q)); return 0.045 * f * G(v - 0.497, 0.022) - 0.03 * f * G(v - 0.462, 0.016) - 0.05 * bk * G(v - 0.49, 0.03) + 0.05 * bk * Math.max(0, Math.cos(q * 2 - Math.PI)) * G(v - 0.34, 0.05) + 0.07 * G(Math.abs(Math.cos(q)) - 1, 0.25) * G(v - 0.168, 0.012) - 0.06 * G(Math.abs(Math.sin(q)) - 0.75, 0.2) * bk * G(v - 0.17, 0.03); },
    color: (_i, _j, p) => { const f = smooth(-0.02, 0.05, p[2]); return mulc(skin, 1 - 0.04 * f * G(p[1] - 0.46, 0.014) - 0.4 * smooth(0.66, 0.78, p[1])); } });
}

// ---- the shoe, on the foot's own bone. z from the heel's back (-0.05) to the toe (0.165)
/** the sole's line: z; its height; half its width */
const SOLE = [[-0.05, 0.071, 0.005], [-0.044, 0.07, 0.0185], [-0.03, 0.068, 0.0255], [-0.008, 0.0625, 0.0275], [0.015, 0.052, 0.026], [0.035, 0.0375, 0.027], [0.055, 0.0215, 0.031], [0.07, 0.0125, 0.0345], [0.085, 0.0082, 0.0372], [0.102, 0.0068, 0.0385], [0.122, 0.0066, 0.0375], [0.14, 0.0074, 0.0338], [0.154, 0.0088, 0.0268], [0.163, 0.0102, 0.0165], [0.1665, 0.0112, 0.005]];
/** the foot's top inside it: z; height; half its width there */
const FOOT = [[-0.047, 0.15, 0.01], [-0.03, 0.15, 0.021], [0, 0.146, 0.025], [0.02, 0.126, 0.0258], [0.035, 0.119, 0.0268], [0.05, 0.1045, 0.0278], [0.06, 0.092, 0.0288], [0.08, 0.0655, 0.031], [0.0905, 0.0528, 0.032], [0.1, 0.044, 0.033], [0.125, 0.036, 0.03], [0.15, 0.024, 0.018]];
/** the opening's rim, half of it, heel to throat: x, y, z */
const RIM = [[0, 0, 0.138, -0.046], [0.12, 0.0145, 0.135, -0.0415], [0.24, 0.0225, 0.126, -0.029], [0.38, 0.0262, 0.111, -0.004], [0.52, 0.0268, 0.0945, 0.022], [0.66, 0.0272, 0.0755, 0.046], [0.78, 0.0272, 0.0605, 0.065], [0.88, 0.0225, 0.0535, 0.0795], [0.95, 0.0135, 0.0525, 0.0875], [1, 0, 0.0525, 0.0905]];
function shoe(M: MeshBuild, y: LunaFit, lod: Lod, t: LunaTones, sd: number, own = true) {
  const pearl = rgb(t.pearl), sole = rgb(t.sole), skin = rgb(t.skin), gold = rgb(t.gold), lace = rgb(t.lace), bone = sd > 0 ? B.footL : B.footR, x0 = sd * y.footX, zf = (v: number) => at(SOLE, clamp(v, -0.05, 0.1665), 1);
  // (the toe turns in a little toward the other foot, as a shoe's last does)
  const X = (x: number, z: number) => x0 + x - sd * 0.006 * smooth(0.06, 0.165, z) + sd * 0.002 * smooth(0.02, 0.1, z);
  const n = [30, 13, 6][lod];
  const half = (s: number) => { // a place round the outline, 0 the heel's back, 1 the toe's tip: the sole's edge there, the rim, how far the leather swells between
    const z = lerp(-0.05, 0.1665, s < 0.12 ? 0.055 * Math.sqrt(s / 0.12) * 1.0 : s > 0.8 ? lerp(0.78, 1, Math.sin(((s - 0.8) / 0.2) * Math.PI / 2)) : lerp(0.055, 0.78, (s - 0.12) / 0.68)); return { z, w: s === 1 ? 0 : at(SOLE, z, 2), h: zf(z), r: [at(RIM, s, 1), at(RIM, s, 2), at(RIM, s, 3)] }; };
  const vs = [[0, 0.08, 0.2, 0.35, 0.52, 0.7, 0.86, 0.96, 1], [0, 0.18, 0.45, 0.75, 1], [0, 0.5, 1]][lod], ring: V3[][] = [];
  for (let i = -n; i <= n; i++) {
    const s = Math.abs(i) / n, k = i < 0 ? -1 : 1, e = half(s), toe = smooth(0.72, 1, s);
    ring.push(vs.map((v): V3 => {
      // (a curve from the sole's edge up and over to the rim: full at the toes, upright at the heel)
      const a: V3 = [k * e.w, e.h, e.z], c: V3 = [k * e.r[0], e.r[1], e.r[2]], mx = lerp(k * Math.max(e.w, e.r[0]) * 1.13, k * e.w * 0.98, toe), my = lerp(lerp(e.h, e.r[1], 0.5), 0.05, toe), mz = lerp(lerp(e.z, e.r[2], 0.5) - (s < 0.12 ? 0.0075 * (1 - s / 0.12) : 0), lerp(e.z, 0.158, 0.7), toe), q = 1 - v;
      const p = [0, 1, 2].map((d) => q * q * a[d] + 2 * q * v * [mx, my, mz][d] + v * v * c[d]) as V3; return [X(p[0], p[2]), p[1], p[2]];
    }));
  }
  put(M, F, ring, { bone, wrap: true, about: (p) => [x0, Math.min(p[1], 0.03), Math.min(p[2], 0.1)], rough: 0.4, uvij: PEARL, color: (_i, j) => mulc(pearl, (vs[j] > 0.95 ? 0.92 : 1) * lerp(0.86, 1, smooth(0, 0.14, vs[j]))) });
  const RP = (s: number, k: number): V3 => { const z = at(RIM, s, 3); return [X(k * at(RIM, s, 1), z), at(RIM, s, 2), z]; };
  if (lod < 2) {
    // the piping round the opening, the tan inside of it, the scallops across the toes
    const pn = lod ? 11 : 26, path = Array.from({ length: 2 * pn + 1 }, (_, i) => RP(Math.abs(i - pn) / pn, i < pn ? -1 : 1));
    put(M, F, path.map((p) => { const cx = x0, d = unit3([p[0] - cx, 0, p[2] - 0.02]); const o = (a: number, h: number): V3 => [p[0] + d[0] * a, p[1] + h, p[2] + d[2] * a]; return lod ? [o(0.0018, -0.0016), o(0.0003, 0.0014), o(-0.0022, -0.014)] : [o(0.0016, -0.0022), o(0.0019, 0.0003), o(0.0002, 0.0014), o(-0.0016, 0.0002), o(-0.0022, -0.014)]; }), { bone, about: (p) => { const d = unit3([p[0] - x0, 0, p[2] - 0.02]); return [p[0] - d[0] * 0.001, p[1] - 0.01, p[2] - d[2] * 0.001]; }, rough: 0.36, color: (_i, j) => (j === (lod ? 2 : 4) ? mulc(sole, 0.7) : mulc(lace, j === 0 ? 0.8 : 1)) });
    // (the little lace collar inside the opening: it lies on the foot, up and in from the piping, in scallops)
    const top = (x: number, z: number) => { const w = at(FOOT, z, 2) - 0.0015, bb = zf(z) + 0.004, k = clamp(Math.abs(x) / w, 0, 0.999); return bb + Math.pow(1 - k * k, 0.41) * (at(FOOT, z, 1) - bb); };
    const sc = lod ? 10 : 27, per = lod ? 2 : 6, m = sc * per; put(M, F, Array.from({ length: m + 1 }, (_, i) => {
      const u = (i / m) * 2 - 1, k = u < 0 ? -1 : 1, s = 1 - Math.abs(u) * 0.52, rx = k * at(RIM, s, 1), ry = at(RIM, s, 2), rz = at(RIM, s, 3), h = 0.0046 * Math.abs(Math.sin((i / per) * Math.PI)) ** 0.5 + 0.0014, l = Math.hypot(rx, (rz - 0.035) * 0.55) || 1, dx = -rx / l, dz = (-(rz - 0.035) * 0.55) / l;
      // (as far up over the foot as the scallop is tall, measured along it)
      const on = (d: number): V3 => { const x = rx + dx * d, z = rz + dz * d; return [x, Math.max(ry + 0.0004, top(x, z) + 0.0012), z]; }; let d = 0, gone = 0, p = on(0); const out: V3[] = [[rx, ry - 0.0006, rz], p];
      for (const goal of [0.5 * h, h]) { while (gone < goal && d < 0.012) { const q = on(d + 0.0003), g = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), t = Math.min(1, (goal - gone) / g); p = [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)]; gone += g * t; d += 0.0003 * t; } out.push(p); }
      return (lod ? [out[1], out[3]] : out).map((q): V3 => [X(q[0], q[2]), q[1], q[2]]);
    }), { bone, faces: [0, 1, 0.35], rough: 0.65, color: (i, j) => mulc(lace, j < 2 && !(lod && j) ? 0.86 : j === 2 ? (i % per === per / 2 ? 0.8 : 0.97) : 1.02) });
  }
  // the foot in it
  const fs = [[-0.03, -0.012, 0.005, 0.02, 0.034, 0.048, 0.062, 0.076, 0.09, 0.104, 0.118], [-0.02, 0.015, 0.045, 0.075, 0.11], [0, 0.05, 0.1]][lod], fm = [14, 7, 4][lod];
  put(M, F, fs.map((z) => Array.from({ length: fm + 1 }, (_, j): V3 => { const q = (j / fm) * Math.PI, w = at(FOOT, z, 2) - 0.0015, h = at(FOOT, z, 1), b = zf(z) + 0.004; return [X(-Math.cos(q) * w, z), b + pw(Math.sin(q), 0.82) * (h - b), z]; })), { bone, about: (p) => [x0, 0.02, p[2]], soft: 1, rough: 0.52, color: (_i, _j, p) => mulc(skin, 1 - 0.16 * smooth(0.07, 0.1, p[2])) });
  // the strap over the instep, its gold buckle and the daisy on her outer side
  const sm = [22, 8, 4][lod], st = (q: number, dz: number, o: number): V3 => { const c = Math.cos(q), s = Math.sin(q), z = 0.049 + dz * 0.8 - 0.004 * (1 - s), h = at(FOOT, z, 1) + 0.0014 + o, w = 0.0288 + o; return [X(-sd * c * w, z), 0.073 + pw(s, 0.82) * (h - 0.073), z]; };
  const q0 = 0.02, q1 = Math.PI - 0.02;
  put(M, F, Array.from({ length: sm + 1 }, (_, i) => { const q = lerp(q0, q1, i / sm); return lod === 2 ? [st(q, -0.007, 0.0025), st(q, 0.007, 0.0025)] : lod ? [st(q, -0.0072, 0), st(q, -0.0058, 0.0028), st(q, 0.0058, 0.0028), st(q, 0.0072, 0)] : [st(q, -0.0072, 0), st(q, -0.0068, 0.0022), st(q, -0.005, 0.0028), st(q, 0.005, 0.0028), st(q, 0.0068, 0.0022), st(q, 0.0072, 0)]; }), { bone, about: [x0, 0.08, 0.045], rough: 0.4, uvij: PEARL, color: (_i, j) => mulc(pearl, lod === 2 ? 1 : (lod ? [0.7, 1, 1, 0.7] : [0.7, 0.86, 1, 1, 0.86, 0.7])[j]) });
  const qb = Math.PI - 0.26, c0 = st(qb, 0, 0.0036), n0 = unit3([sd * 0.88, 0.42, 0.22]), c = st(qb - 0.5, 0, 0.0034), nb = unit3([sd * 0.72, 0.62, 0.3]);
  if (lod < 2) {
    // (a small frame with round corners, thin and round in section, and its pin)
    const up = unit3([-nb[0] * nb[1], 1 - nb[1] * nb[1], -nb[2] * nb[1]]), sdw: V3 = [up[1] * nb[2] - up[2] * nb[1], up[2] * nb[0] - up[0] * nb[2], up[0] * nb[1] - up[1] * nb[0]], P = (u: number, v: number, o: number): V3 => [0, 1, 2].map((d) => c[d] + up[d] * u + sdw[d] * v + nb[d] * o) as V3;
    const bn = lod ? 8 : 28, fr = (i: number, k: number, o: number) => { const q = ((i + 0.5) / bn) * TAU; return P(pw(Math.cos(q), 0.5) * (0.0056 + k), pw(Math.sin(q), 0.5) * (0.0084 + k), o); };
    put(M, F, Array.from({ length: bn + 1 }, (_, i) => [fr(i, 0.0012, -0.0012), fr(i, 0.0013, 0.0004), fr(i, 0.0004, 0.0014), fr(i, -0.0006, 0.0004), fr(i, -0.0006, -0.0012)]), { bone, wrap: true, faces: nb, rough: 0.24, uvij: GOLD, color: (_i, j) => mulc(gold, [0.6, 0.95, 1.3, 1, 0.5][j]) });
    if (!lod) put(M, F, [-0.0008, 0, 0.0008].map((v) => [-0.0056, 0, 0.0058].map((u) => P(u, v, v ? 0.0006 : 0.0015))), { bone, faces: nb, rough: 0.24, uvij: GOLD, color: () => gold });
  }
  if (own) daisy(M, F, lod, bone, [c0[0] + n0[0] * 0.0034, c0[1] + n0[1] * 0.0034, c0[2] + n0[2] * 0.0034], n0, 0.0128, 0.2);
  // the block heel, a little flared, its tip tan; the sole's tan edge and its underside
  const H = [[0.069, -0.0475, 0.001, 0.0245], [0.054, -0.045, -0.007, 0.0215], [0.038, -0.0435, -0.0108, 0.02], [0.021, -0.0438, -0.0105, 0.0202], [0.0062, -0.0455, -0.0075, 0.0212]], tip = [[0.0062, -0.0462, -0.0068, 0.0218], [0.0004, -0.0462, -0.0068, 0.0218]], hh = (R: number[][]) => { const m = [16, 8, 4][lod]; return Array.from({ length: m + 1 }, (_, i) => R.map(([yy, zb, zfr, w]): V3 => { const q = ((i + 0.5) / m) * TAU, e = 2 / 5, cz = (zb + zfr) / 2, dz = (zfr - zb) / 2, lift = yy > 0.065 ? (pw(Math.cos(q), e) > 0 ? -0.004 : 0.002) : 0; return [X(pw(Math.sin(q), e) * w, 0), yy + lift, cz + pw(Math.cos(q), e) * dz]; })); };
  put(M, F, hh(lod === 2 ? [H[0], H[2], H[4]] : H), { bone, about: (p) => [x0, p[1], -0.026], wrap: true, rough: 0.4, uvij: PEARL, color: (_i, j) => mulc(pearl, j === 0 ? 0.72 : 0.97) });
  put(M, F, hh(tip), { bone, about: (p) => [x0, p[1], -0.026], wrap: true, rough: 0.5, color: () => sole });
  put(M, F, hh([[0.0004, -0.0462, -0.0068, 0.0218], [0.0004, -0.027, -0.0265, 0.0005]]), { bone, faces: [0, -1, 0], wrap: true, rough: 0.7, color: () => mulc(sole, 0.6) });
  const us = lod === 2 ? [0, 0.4, 0.7, 1] : Array.from({ length: (lod ? 10 : 24) + 1 }, (_, i) => i / (lod ? 10 : 24)); const g: V3[][] = us.map((s) => { const e = half(s), w = (s === 1 ? 0 : e.w + 0.0012), z = e.z + (s > 0.9 ? 0.0012 * (s - 0.9) * 10 : 0), th = lerp(0.0025, 0.0062, smooth(0.045, 0.09, e.z)), yb = Math.max(0.0005, e.h - th); return [[-w, e.h + 0.0008], [-w, yb + 0.0008], [-w * 0.94, yb], [w * 0.94, yb], [w, yb + 0.0008], [w, e.h + 0.0008]].map(([x, yy]): V3 => [X(x, z), yy, z]); });
  put(M, F, g, { bone, about: (p) => [x0, zf(p[2]), p[2]], rough: 0.5, color: (_i, j) => mulc(sole, j === 2 || j === 3 ? 0.62 : 1) });
}

/** her body, dress and shoes, or what she `wears` from the wardrobe; the skirt's vertices are [from, to) (its cloth has its own bones:
 *  luna-motion.ts), a pair of trousers' or a wrap skirt's hips are `hips` (they follow both thighs) */
export function lunaBody(M: MeshBuild, y: LunaFit, lod: Lod, t: LunaTones, wears: Look | null = null) {
  const on = wears?.pieces ?? {}, glove = on.gloves ? { ...t, skin: wears!.gloves!, nails: wears!.gloves! } : t, skirted = !on.bottom || SKIRTS[on.bottom] !== undefined, legs = on.bottom && skirted ? { ...t, skin: wears!.bottom!.color } : t;
  torso(M, lod, t, wears);
  const hips = on.bottom ? lunaBottom(M, y, lod, wears!) : null, s0 = M.verts; if (!on.bottom) skirt(M, y, lod, t); else if (!hips) { if (on.bottom === 'muse_santa_ana_wrap') { pleated(M, y, lod, 0x6b2a1a, 0xdcae5c, 1, 0.001, 0.68); pleated(M, y, lod, 0xf0a52e, 0xdcae5c, 0.68, 0.008); } else if (on.bottom === 'muse_high_tide_skirt') { pleated(M, y, lod, 0x083e4c, 0x9af5e6, 1, 0.001, 0.72); pleated(M, y, lod, 0x0f6f78, 0x9af5e6, 0.72, 0.007, lod < 2 ? 0.44 : 0); if (lod < 2) pleated(M, y, lod, 0x35a9a8, 0xe8fffb, 0.44, 0.014); } else pleated(M, y, lod); }
  if (on.top) lunaTails(M, y, lod, on.top, skirted); const s1 = M.verts;
  for (const sd of [1, -1]) {
    const L = sd > 0, sn = Math.sin(y.a), cs = Math.cos(y.a), D: V3 = [sd * sn, -cs, 0], N: V3 = [sd * cs, sn, 0], W: V3 = [0, 0, 1], A: ArmAt = { sd, N, W, P: (v, o, z) => [sd * y.armX + D[0] * v + N[0] * o, y.pivY + D[1] * v + N[1] * o, z] };
    const b = { arm: L ? B.armL : B.armR, fore: L ? B.foreL : B.foreR, chest: B.chest as number };
    if (on.top) lunaArm(M, A, lod, y.upper + y.fore, y.upper, b, wears!, t); else lunaSleeve(M, A, lod, y.upper + y.fore, y.upper, b, t);
    lunaHand(M, A, lod, y.upper + y.fore, { hand: L ? B.handL : B.handR, fing: L ? B.fingL : B.fingR, thumb: L ? B.thumbL : B.thumbR }, glove);
    leg(M, y, lod, legs, sd, skirted ? 1 : 0.26); shoe(M, y, lod, on.shoes ? shoeTones(t, wears!) : legs, sd, !on.shoes); if (on.shoes) lunaShaft(M, y, lod, wears!, sd);
  }
  return { skirt: [s0, s1] as [number, number], hips };
}
