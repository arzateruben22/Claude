// Kate's body and clothes (owner, 2026-12-28; owner-refs/images/cast-targets-2026-12-28/04-Kate-*.png): the navy and white boat-neck
// jersey, its sleeves pushed up under the elbow, white turned-up shorts, bare athletic legs, canvas deck shoes and a thin leather
// bracelet. The stripes and the shorts' seams are on her page (kate-paint.ts). Metres, her rest pose.
import type { MeshBuild, V3 } from './geo';
import { B } from '../people/body';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { put, rgb, mulc, clamp, type Lod, type SurfO } from './luna-cloth';
import { clothUV, PERIOD } from './kate-paint';
import { figureHand } from './figure-hands';
import { calm } from './kate-head';

export interface KateFit { a: number; armX: number; pivY: number; upper: number; fore: number; hand: number; hipX: number; kneeX: number; footX: number; hipY: number; kneeY: number; ankleY: number; ankleZ: number; chinY: number }
export interface KateTones { skin: number; navy: number; white: number; shorts: number; canvas: number; sole: number; lace: number; leather: number; nails: number }
export const HAND_GROW = 0.86;
type UV = (p: V3) => [number, number];
const F = { base: 0, u: 1 }, G = (v: number, s: number) => Math.exp(-((v / s) ** 2)), TAU = Math.PI * 2, AX = (p: V3): V3 => [0, p[1], 0], pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

// ---- the torso: y; half its width; its front; its back
const TORSO = [[0.98, 0.15, 0.108, -0.116], [1.01, 0.144, 0.106, -0.106], [1.06, 0.128, 0.101, -0.088], [1.11, 0.108, 0.095, -0.077], [1.16, 0.101, 0.092, -0.072], [1.21, 0.113, 0.096, -0.079], [1.26, 0.129, 0.095, -0.089], [1.31, 0.142, 0.087, -0.097], [1.35, 0.15, 0.073, -0.098], [1.375, 0.153, 0.061, -0.092], [1.39, 0.148, 0.054, -0.083], [1.402, 0.126, 0.049, -0.073], [1.415, 0.09, 0.045, -0.063], [1.43, 0.066, 0.043, -0.054], [1.45, 0.0525, 0.043, -0.047], [1.48, 0.048, 0.045, -0.043], [1.55, 0.05, 0.05, -0.044]];
const P_T = 2.3, HEM = 1.003;
export function torsoAt(q: number, y: number, o = 0): V3 {
  const w = at(TORSO, y, 1) + o, c = Math.cos(q), x = pw(Math.sin(q), 2 / P_T) * w; let z = pw(c, 2 / P_T) * (c > 0 ? at(TORSO, y, 2) + o : o - at(TORSO, y, 3));
  if (c > 0) z += c ** 0.5 * 0.043 * (G(Math.abs(x) - 0.052, 0.045) + 0.5 * G(x, 0.036)) * G(y - 1.27, y > 1.27 ? 0.055 : 0.05);
  else z -= 0.006 * G(Math.abs(x) - 0.06, 0.035) * G(y - 1.31, 0.05) - 0.008 * G(x, 0.018) * smooth(1.07, 1.14, y) * smooth(1.39, 1.33, y);
  return [x, y, z];
}
/** the boat neck: nearly level, a little lower in front */
const neckline = (q: number) => { const c = Math.cos(q), s = Math.abs(Math.sin(q)); return c > 0 ? lerp(1.389, 1.404, s ** 2.4) : lerp(1.392, 1.404, s ** 2); };

export function torso(M: MeshBuild, lod: Lod, t: KateTones) {
  const n = [56, 26, 12][lod], qs = span(0, TAU, n), m = [30, 14, 6][lod], skin = rgb(t.skin), navy = rgb(t.navy);
  /** the hem dips in front, and the stripes over it with it */
  const dip = (q: number, y: number) => 0.015 * Math.max(0, Math.cos(q)) ** 1.5 * smooth(1.13, HEM, y), sag = (q: number, p: V3): V3 => [p[0], p[1] - dip(q, p[1]), p[2]];
  const shade = (q: number, p: V3) => 1 - 0.22 * smooth(0.6, 1, Math.abs(Math.sin(q))) * smooth(1.18, 1.26, p[1]) * smooth(1.36, 1.3, p[1]) - 0.08 * G(p[1] - 1.196, 0.02) * Math.max(0, Math.cos(q)) - 0.12 * smooth(1.03, HEM, p[1]);
  const mix = (p: V3): [number, number] | null => (p[1] < 1.17 ? [B.hips, smooth(1.17, 1.03, p[1])] : null);
  put(M, F, qs.map((q) => [sag(q, torsoAt(q, HEM + 0.004, -0.004)), ...Array.from({ length: m + 1 }, (_, j) => {
    // (soft creases at the waist, where the cloth gathers on the hips)
    const y = lerp(HEM, neckline(q), j / m), cr = lod === 2 ? 0 : 0.0016 * Math.sin(y * 150 + 3 * Math.sin(q * 2)) * G(y - 1.1, 0.055) * smooth(0.35, 0.9, Math.abs(Math.sin(q))); return sag(q, torsoAt(q, y, 0.003 + cr + 0.004 * smooth(1.05, HEM, y)));
  })]), { bone: B.chest, wrap: true, about: AX, rough: 0.86, mix, uvij: (i, j) => clothUV.jersey(Math.min(i, n - i) / (n / 2), j ? lerp(0, neckline(qs[i]) - HEM, (j - 1) / m) : 0.003), color: (i, j, p) => mulc([1, 1, 1], j ? shade(qs[i], p) : 0.5) });
  // the neck's binding: a navy cord
  put(M, F, qs.map((q) => { const y = neckline(q); return (lod === 2 ? [[-0.007, 0.0034], [0.001, 0.001]] : [[-0.0085, 0.003], [-0.007, 0.0052], [-0.002, 0.0056], [0.0012, 0.0036], [0.0014, 0.0004]]).map(([d, o]) => torsoAt(q, y + d, o)); }), { bone: B.chest, wrap: true, about: AX, rough: 0.86, color: () => navy });
  // the skin above it: collar bones, the slope of the shoulders, the neck up into the head
  const ys = [[-0.02, -0.004, 0.008], [-0.02, 0.004], [-0.02]][lod], up = [[1.414, 1.424, 1.436, 1.45, 1.468, 1.49, 1.515, 1.542], [1.416, 1.432, 1.452, 1.48, 1.512, 1.542], [1.42, 1.45, 1.535]][lod];
  put(M, F, qs.map((q) => { const y = neckline(q); return [...ys.map((d) => torsoAt(q, y + d, d < 0 ? -0.002 : 0)), ...up.map((v) => torsoAt(q, v, 0))].map((p): V3 => { const x = Math.abs(p[0]), f = Math.max(0, Math.cos(q)); return [p[0], p[1], p[2] + f * (0.004 * G(p[1] - 1.4 - 0.1 * Math.max(0, x - 0.03), 0.006) * smooth(0.012, 0.03, x) - 0.004 * G(x, 0.012) * G(p[1] - 1.408, 0.012) + 0.002 * G(x - 0.022 - (p[1] - 1.41) * 0.25, 0.008) * smooth(1.4, 1.42, p[1]))]; }); }), { bone: B.chest, wrap: true, about: AX, soft: 1, rough: 0.6,
    mix: (p) => (p[1] < 1.4 ? null : p[1] < 1.45 ? [B.neck, smooth(1.4, 1.45, p[1])] : [B.head, smooth(1.45, 1.51, p[1])]), color: (_i, _j, p) => mulc(skin, 1 - 0.24 * smooth(1.43, 1.49, p[1]) * smooth(-0.03, 0.02, p[2]) - 0.14 * smooth(1.46, 1.52, p[1])) });
}

// ------------------------------------------------------------------------------------------------ the limbs
interface Sec { c: V3; u: V3; w: V3; a: number; b: number; p?: number }
const tube = (M: MeshBuild, S: Sec[], m: number, o: Omit<SurfO, 'wrapJ'> & { bump?: (q: number, i: number) => number }) =>
  put(M, F, S.map((s, i) => Array.from({ length: m + 1 }, (_, j): V3 => { const q = ((j % m) / m) * TAU, e = 2 / (s.p ?? 2.1), k = 1 + (o.bump?.(q, i) ?? 0), x = pw(Math.cos(q), e) * s.a * k, z = pw(Math.sin(q), e) * s.b * k; return [0, 1, 2].map((d) => s.c[d] + s.u[d] * x + s.w[d] * z) as V3; })), { ...o, wrapJ: true });
/** the arm: how far down it from the shoulder's joint (m); half its width; its depth */
const ARM = [[-0.052, 0.012, 0.014], [-0.045, 0.03, 0.033], [-0.03, 0.041, 0.046], [-0.008, 0.0465, 0.052], [0.03, 0.0475, 0.053], [0.08, 0.0455, 0.05], [0.14, 0.042, 0.046], [0.2, 0.0395, 0.0425], [0.235, 0.039, 0.0415], [0.27, 0.042, 0.0435], [0.31, 0.0415, 0.043], [0.36, 0.037, 0.0395], [0.405, 0.0302, 0.0335], [0.44, 0.0265, 0.0305], [0.47, 0.026, 0.032]];
const CUFF = 0.272;
/** how far the pushed-up sleeve stands off the arm: three soft rolls, the last its band */
const roll = (v: number) => 0.0035 + 0.0085 * smooth(0.165, 0.2, v) + 0.0068 * (Math.abs(Math.sin(((v - 0.187) / 0.0285) * Math.PI)) ** 0.6 - 0.35) * smooth(0.18, 0.192, v);
interface ArmAt { P(t: number, o: number, z: number): V3; N: V3; W: V3; sd: number }
/** her arm's section at a distance down it */
export const armSecAt = (y: KateFit, sd: number) => { const sn = Math.sin(y.a), cs = Math.cos(y.a), N: V3 = [sd * cs, sn, 0]; return (v: number, k = 0): Sec => { const o = -0.026 * (1 - smooth(-0.05, 0.1, v)); return { c: [sd * y.armX + sd * sn * v + N[0] * o, y.pivY - cs * v + N[1] * o, 0.004 * G(v - 0.3, 0.08) - 0.006], u: N, w: [0, 0, 1], a: at(ARM, v, 1) + k, b: at(ARM, v, 2) + k }; }; };
/** `part`: her own sleeve and arm too, or (in a top of the wardrobe) only the hand */
export function arm(M: MeshBuild, y: KateFit, lod: Lod, t: KateTones, sd: number, hands: (sd: number) => number, part: 'all' | 'hand' = 'all', glove: { color: number; trim: 'race' | 'santa' } | null = null) {
  const L = sd > 0, sn = Math.sin(y.a), cs = Math.cos(y.a), D: V3 = [sd * sn, -cs, 0], N: V3 = [sd * cs, sn, 0], W: V3 = [0, 0, 1], wr = y.upper + y.fore, el = y.upper, m = [22, 12, 7][lod], skin = rgb(t.skin);
  const A: ArmAt = { sd, N, W, P: (v, o, z) => [sd * y.armX + D[0] * v + N[0] * o, y.pivY + D[1] * v + N[1] * o, z] }, b = { arm: L ? B.armL : B.armR, fore: L ? B.foreL : B.foreR };
  const tOf = (p: V3) => (p[0] - sd * y.armX) * D[0] + (p[1] - y.pivY) * D[1], sec = armSecAt(y, sd);
  const mix = (p: V3): [number, number] | null => { const v = tOf(p); return v < 0.06 ? [B.chest, 0.72 * (1 - smooth(-0.03, 0.05, v))] : [b.fore, smooth(el - 0.04, el + 0.034, v)]; };
  if (part === 'all') {
  // the sleeve; its cloth goes on round the band and up inside
  const vs = [[-0.052, -0.048, -0.041, -0.03, -0.015, 0.005, 0.03, 0.06, 0.095, 0.13, 0.16, 0.175, 0.184, 0.19, 0.196, 0.203, 0.209, 0.214, 0.218, 0.224, 0.231, 0.237, 0.242, 0.247, 0.253, 0.26, 0.266, 0.27, CUFF], [-0.052, -0.044, -0.025, 0.01, 0.06, 0.12, 0.17, 0.188, 0.202, 0.215, 0.23, 0.244, 0.258, CUFF], [-0.05, -0.02, 0.06, 0.17, 0.2, 0.255, CUFF]][lod];
  const S = [...vs.map((v) => sec(v, lod === 2 ? 0.0035 + 0.0095 * smooth(0.165, 0.2, v) : roll(v))), sec(CUFF - 0.004, 0.0005)], uvS: UV = (p) => clothUV.jersey(0.5 + 0.45 * Math.sin(Math.atan2(p[2], (p[0] - A.P(tOf(p), 0, 0)[0]) * sd)), clamp(CUFF + 0.0045 - tOf(p), 0.002, PERIOD * 7));
  tube(M, S, m, { bone: b.arm, mix, about: (p) => A.P(Math.max(0, tOf(p)), 0, 0), rough: 0.86, uv: () => uvS, color: (i, _j, p) => { const v = tOf(p); return mulc([1, 1, 1], (i >= vs.length ? 0.45 : 1) * (1 - 0.2 * smooth(0.001, -0.005, roll(v) - 0.0105) * smooth(0.185, 0.2, v) - 0.25 * smooth(-0.03, -0.05, v) - 0.16 * smooth(0, -0.03, (p[0] - A.P(v, 0, 0)[0]) * sd) * smooth(0.12, 0.02, v))); }, bump: lod === 2 ? undefined : (q, i) => { const v = vs[i] ?? CUFF; return 0.035 * Math.sin(q * 3 + v * 60 + (L ? 0 : 2)) * smooth(0.17, 0.2, v) * smooth(CUFF + 0.01, 0.25, v) + 0.012 * Math.sin(q * 2 + v * 70) * smooth(0.02, 0.1, v); } });
  // the forearm, down to the hand
  const fs = [[0.255, 0.27, 0.285, 0.3, 0.32, 0.342, 0.366, 0.39, 0.41, 0.425], [0.255, 0.29, 0.33, 0.375, 0.425], [0.255, 0.33, 0.43]][lod];
  tube(M, fs.map((v) => sec(v)), m, { bone: b.fore, about: (p) => A.P(tOf(p), 0, 0), soft: 1, rough: 0.6, color: (_i, _j, p) => mulc(skin, 1 - 0.3 * smooth(0.286, 0.268, tOf(p))) });
  }
  const h0 = M.verts; figureHand(M, A, { id: 'kate-morgan', lod, wr, grow: HAND_GROW, hand: L ? B.handL : B.handR, first: hands(sd), fore: b.fore, skin: t.skin, nail: t.nails, glove: glove?.color ?? null, trim: glove?.trim, tone: 1, soft: 1, rough: 0.6, wrist: (v) => { const s = sec(Math.min(v, 0.465)); return { a: s.a, b: s.b, o: 0, z: -0.006, p: 2.1 }; } });
  calm(M.nrm, h0 * 3, M.nrm.length, -0.2);
  if (L && lod < 2 && part === 'all' && !glove) { const lr = rgb(t.leather); tube(M, [[0.398, 0], [0.3985, 0.0022], [0.4, 0.003], [0.406, 0.003], [0.4075, 0.0022], [0.408, 0]].map(([v, k]) => sec(v, k + 0.0008)), m, { bone: b.fore, about: (p) => A.P(tOf(p), 0, 0), rough: 0.5, color: (i) => mulc(lr, i === 0 || i === 5 ? 0.6 : 1) }); }
}

// ---- the leg: y; half its width; half its depth; forward
export const LEG = [[0.08, 0.033, 0.041, -0.012], [0.12, 0.0325, 0.042, -0.013], [0.16, 0.0335, 0.0425, -0.014], [0.2, 0.0365, 0.0455, -0.017], [0.26, 0.0455, 0.0535, -0.022], [0.32, 0.0555, 0.062, -0.027], [0.38, 0.0618, 0.0665, -0.028], [0.43, 0.062, 0.0655, -0.024], [0.48, 0.055, 0.0595, -0.015], [0.53, 0.0498, 0.056, -0.006], [0.56, 0.0502, 0.0568, -0.002], [0.6, 0.057, 0.062, 0], [0.66, 0.0695, 0.0735, 0.001], [0.73, 0.081, 0.085, 0], [0.8, 0.0865, 0.0925, -0.003], [0.88, 0.0865, 0.098, -0.008]];
export const legX = (y: KateFit, v: number) => (v > y.kneeY ? lerp(y.kneeX, y.hipX, clamp((v - y.kneeY) / (y.hipY - y.kneeY))) : lerp(y.footX, y.kneeX, clamp((v - y.ankleY) / (y.kneeY - y.ankleY)))) + 0.008 * G(v - 0.42, 0.09);
/** `upTo`: only as far as that (inside trousers); `slim`: her thigh is drawn in where a skirt hides it, so no fold ever meets it */
export function leg(M: MeshBuild, y: KateFit, lod: Lod, t: KateTones, sd: number, upTo = 1, slim = false) {
  const skin = rgb(t.skin), L = sd > 0, vs = [[0.08, 0.1, 0.125, 0.15, 0.175, 0.2, 0.23, 0.265, 0.3, 0.335, 0.37, 0.4, 0.43, 0.46, 0.49, 0.515, 0.535, 0.553, 0.57, 0.59, 0.615, 0.65, 0.69, 0.73, 0.77, 0.81, 0.85], [0.08, 0.13, 0.18, 0.24, 0.31, 0.38, 0.44, 0.495, 0.55, 0.6, 0.67, 0.75, 0.84], [0.08, 0.18, 0.38, 0.54, 0.67, 0.83]][lod].filter((v) => v < upTo), thin = (v: number) => (slim ? 1 - 0.5 * smooth(0.71, 0.8, v) : 1);
  tube(M, vs.map((v): Sec => ({ c: [sd * legX(y, v), v, at(LEG, v, 3)], u: [sd, 0, 0], w: [0, 0, 1], a: at(LEG, v, 1) * thin(v), b: at(LEG, v, 2) * thin(v), p: 2.08 })), [24, 12, 7][lod], { bone: L ? B.shinL : B.shinR, about: (p) => [sd * legX(y, p[1]), p[1], 0], soft: 1, rough: 0.58, mix: (p) => (p[1] > y.kneeY - 0.055 ? [L ? B.thighL : B.thighR, smooth(y.kneeY - 0.05, y.kneeY + 0.05, p[1])] : p[1] < y.ankleY + 0.03 ? [L ? B.footL : B.footR, smooth(y.ankleY + 0.03, y.ankleY - 0.02, p[1])] : null),
    bump: lod === 2 ? undefined : (q, i) => { const v = vs[i], f = Math.max(0, Math.sin(q)), bk = Math.max(0, -Math.sin(q)); return 0.065 * f * G(v - 0.562, 0.022) - 0.045 * f * G(v - 0.522, 0.017) - 0.045 * bk * G(v - 0.55, 0.035) + 0.03 * bk * Math.abs(Math.cos(q)) * G(v - 0.41, 0.06) + 0.02 * f * Math.abs(Math.cos(q)) * G(v - 0.615, 0.03) + 0.05 * G(Math.abs(Math.cos(q)) - 1, 0.25) * G(v - 0.12, 0.014); },
    color: (_i, _j, p) => mulc(skin, 1 - 0.14 * smooth(0.02, 0.05, p[2]) * G(p[1] - 0.512, 0.012) - 0.1 * smooth(0.02, 0.05, p[2]) * G(Math.abs(p[0] - sd * legX(y, p[1])) - 0.03, 0.008) * G(p[1] - 0.555, 0.03) - 0.07 * smooth(-0.03, -0.06, p[2]) * G(p[1] - 0.55, 0.012) - 0.3 * smooth(0.785, 0.83, p[1])) });
}

// ---- the shorts: y; half their width; front; back
const HIPS = [[0.62, 0.17, 0.1, -0.115], [0.72, 0.18, 0.1, -0.124], [0.8, 0.186, 0.1, -0.13], [0.86, 0.188, 0.104, -0.134], [0.91, 0.184, 0.108, -0.134], [0.95, 0.172, 0.108, -0.127], [0.985, 0.153, 0.106, -0.114], [1.01, 0.1435, 0.104, -0.104], [1.036, 0.135, 0.1, -0.094]];
/** round her hips over the shorts' cloth (the wardrobe's trousers, skirts and tails are measured off it) */
export const hipsAt = (q: number, v: number): V3 => { const c = Math.cos(q), s = Math.sin(q), x = pw(s, 2 / 2.25) * at(HIPS, v, 1); let z = pw(c, 2 / 2.25) * (c > 0 ? at(HIPS, v, 2) : -at(HIPS, v, 3)); if (c < 0) z += c * (0.012 * G(Math.abs(x) - 0.07, 0.045) - 0.006 * G(x, 0.02)) * G(v - 0.905, 0.05); return [x, v, z]; };
export const CROTCH = 0.858; const LEGS = 0.812, TURN = 0.036;
export function shorts(M: MeshBuild, y: KateFit, lod: Lod, t: KateTones): [number, number] {
  const v0 = M.verts, m = [44, 22, 12][lod], hip = (u: number, v: number): V3 => { const q = u * Math.PI, c = Math.cos(q), x = pw(Math.sin(q), 2 / 2.25) * at(HIPS, v, 1); let z = pw(c, 2 / 2.25) * (c > 0 ? at(HIPS, v, 2) : -at(HIPS, v, 3)); if (c < 0) z -= -c * (0.012 * G(x - 0.07, 0.045) - 0.014 * G(x, 0.02)) * G(v - 0.905, 0.05); if (c > 0) z -= 0.022 * smooth(0.925, 0.865, v) * G(x, 0.05); return [x, v, z]; };
  const cut = (sd: number, v: number, u: number, k = 0): V3 => {
    // (round one leg from the middle of her front, out and back again; above the crotch it opens into the half of her hips)
    const q = Math.PI - u * TAU, c = Math.cos(q), e = 2 / (c < 0 ? lerp(2.12, 3.8, smooth(0, 0.4, -c)) : 2.12), s = Math.sin(q), a = at(LEG, v, 1) + 0.0085 + k, b = at(LEG, v, 2) + 0.009 + k, X = legX(y, v), join = smooth(CROTCH - 0.035, CROTCH, v), aa = c < 0 ? lerp(a, Math.max(a, X), join) : a, fd = lod ? 0 : 0.012 * Math.sin(v * 130 + 2.2 * Math.sin(q)) * Math.max(0, -c * 0.7 + 0.3) * G(v - 0.86, 0.03), lx = X + pw(c, e) * aa * (1 + fd), lz = at(LEG, v, 3) + pw(s, e) * b * (1 + fd); if (v <= CROTCH) return [sd * Math.max(0.0015, lx), v, lz];
    const h = hip(u, v), f = smooth(CROTCH, 0.945, v), edge = Math.abs(Math.sin(u * Math.PI)), g = lerp(Math.sqrt(1 - (1 - Math.min(1, (v - CROTCH) / (0.012 + 0.05 * edge))) ** 2), f, 0);
    return [sd * lerp(lx, h[0], u === 0 || u === 1 ? 1 : lerp(g, f, 0.5)), v, lerp(lz, h[2], g)];
  };
  const up = [[0.83, 0.845, CROTCH, 0.861, 0.866, 0.873, 0.882, 0.893, 0.906, 0.92, 0.936, 0.954, 0.97, 0.985, 1.0, 1.018, 1.034], [0.83, CROTCH, 0.868, 0.885, 0.905, 0.93, 0.96, 0.99, 1.034], [0.83, CROTCH, 0.9, 0.96, 1.03]][lod];
  const frontUV: UV = (p) => clothUV.front(p[0], p[1]), backUV: UV = (p) => clothUV.back(p[0], p[1]);
  for (const sd of [1, -1]) {
    const P = up.map((v) => Array.from({ length: m + 1 }, (_, j) => cut(sd, v, j / m)));
    put(M, F, P, { bone: B.hips, about: (p) => [sd * lerp(legX(y, p[1]), 0.03, smooth(0.86, 0.93, p[1])), p[1], 0], rough: 0.88, uv: (_i, j) => ((j + 0.5) / m < 0.5 ? frontUV : backUV), color: (_i, j, p) => mulc([1, 1, 1], 1 - 0.1 * G(p[0], 0.012) * smooth(0.9, 0.862, p[1]) - 0.1 * smooth(0.99, 1.01, p[1]) - 0.08 * smooth(0, 0.3, Math.sin((j / m) * Math.PI) < 0.25 ? 0.3 : 0) * smooth(0.89, 0.86, p[1])) });
    // the turned-up hem: a band standing off the leg, rolled under and up inside
    const R: [number, number, number][] = lod === 2 ? [[LEGS + TURN, 0.001, 1], [LEGS, 0.004, 1], [LEGS + 0.012, -0.006, 0.5]] : [[LEGS + TURN - 0.002, -0.001, 0.72], [LEGS + TURN, 0.0028, 0.9], [LEGS + TURN - 0.003, 0.0048, 1], [LEGS + TURN / 2, 0.0055, 1], [LEGS + 0.003, 0.0055, 1], [LEGS, 0.0035, 0.9], [LEGS + 0.001, -0.001, 0.6], [LEGS + 0.02, -0.006, 0.4]], flat: UV = (p) => clothUV.front(0.05 + Math.abs(p[2]) * 0.3, 0.87 + (p[1] - LEGS) * 0.6);
    put(M, F, R.map(([v, k]) => Array.from({ length: m + 1 }, (_, j) => cut(sd, Math.min(v, CROTCH - 0.001), j / m, k))), { bone: B.hips, wrapJ: true, about: (p) => [sd * legX(y, p[1]), p[1], 0], rough: 0.88, uv: () => flat, color: (i) => mulc([1, 1, 1], R[i][2]) });
  }
  // (the belt loops stand a little off the band)
  if (!lod) for (const x of [0.066, -0.066]) { const z = (yy: number) => hip(0.5 * (Math.asin((Math.abs(x) / at(HIPS, yy, 1)) ** (2.25 / 2)) / (Math.PI / 2)), yy)[2]; put(M, F, [-0.0058, -0.005, 0.005, 0.0058].map((dx, i) => [0.978, 0.981, 0.99, 1.008].map((yy, j): V3 => [x + dx, yy, z(yy) + (i % 3 && j ? 0.0042 : 0)])), { bone: B.hips, faces: [0, 0, 1], rough: 0.88, color: (i) => mulc(rgb(t.shorts), i % 3 ? 1 : 0.75) }); }
  calm(M.nrm, v0 * 3, M.nrm.length, -0.12); return [v0, M.verts];
}

// ---- the deck shoe, on the foot's bone; z from the ankle's middle, x from its line (outward +)
const SOLE = [[-0.078, 0.001], [-0.075, 0.017], [-0.066, 0.029], [-0.045, 0.0385], [-0.015, 0.041], [0.03, 0.0415], [0.075, 0.0475], [0.115, 0.0515], [0.15, 0.049], [0.178, 0.0405], [0.194, 0.0275], [0.202, 0.013], [0.204, 0.001]];
export function shoe(M: MeshBuild, y: KateFit, lod: Lod, t: KateTones, sd: number) {
  const bone = sd > 0 ? B.footL : B.footR, canvas = rgb(t.canvas), sole = rgb(t.sole), lace = rgb(t.lace), n = [40, 20, 10][lod], ta = 8 * Math.PI / 180, z0 = y.ankleZ, x0 = sd * y.footX;
  const X = (x: number, h: number, z: number): V3 => [x0 + sd * (x * Math.cos(ta) + z * Math.sin(ta)), h, z0 + z * Math.cos(ta) - x * Math.sin(ta)];
  // round the outline: 0 the toe's tip, through the outside to the heel and back
  const out = (i: number, k = 0): [number, number] => { const q = (i / n) * TAU, s = Math.cos(q), z = 0.063 + (0.141 + k) * pw(s, 0.86), c = Math.sin(q); return [(Math.abs(c) < 0.01 ? 0 : Math.sign(c) * (at(SOLE, clamp(z, -0.078, 0.204), 1) + k)) + 0.004 * smooth(0.05, 0.2, z) * -1, z]; };
  const about = (p: V3): V3 => { const c = X(0, 0, clamp((p[2] - z0), -0.03, 0.14)); return [c[0], Math.min(p[1], 0.04), c[2]]; };
  put(M, F, Array.from({ length: n + 1 }, (_, i) => (lod === 2 ? [[0, 0.002], [0.03, 0.003]] : [[0, -0.002], [0.002, 0.002], [0.013, 0.0035], [0.0135, 0.0028], [0.0148, 0.0028], [0.0155, 0.0035], [0.027, 0.003], [0.0295, 0.001], [0.03, -0.004]]).map(([h, k]) => { const [x, z] = out(i, k); return X(x, h + (z > 0.12 ? 0.003 * smooth(0.12, 0.2, z) : 0), z); })), { bone, wrap: true, about, rough: 0.8, color: (_i, j) => mulc(sole, lod === 2 ? 1 : [0.6, 0.85, 0.98, 0.72, 0.72, 0.98, 1, 0.95, 0.7][j]) });
  put(M, F, Array.from({ length: n + 1 }, (_, i) => { const [x, z] = out(i, -0.002); return [X(x, 0.0004, z), X(0, 0.0004, clamp(z, -0.04, 0.15))]; }), { bone, wrap: true, faces: [0, -1, 0], rough: 0.9, color: () => mulc(sole, 0.45) });
  // the upper: from the sole up and over to the opening round her ankle
  const vs = [[0, 0.1, 0.22, 0.36, 0.42, 0.48, 0.6, 0.74, 0.88, 0.96, 1], [0, 0.25, 0.45, 0.7, 1], [0, 0.45, 1]][lod], rim = (i: number): V3 => { const q = (i / n) * TAU, f = Math.cos(q); return [Math.sin(q) * 0.0385, 0.094 + 0.027 * smooth(0.35, 1, f) + 0.006 * smooth(-0.4, -1, f), f > 0 ? -0.008 + f * 0.062 : -0.008 + f * 0.056]; };
  const up = (i: number, v: number, o = 0): V3 => { const [ex, ez] = out(i, -0.002), r = rim(i), f = smooth(0.05, 0.19, ez), a: V3 = [ex, 0.027, ez], b: V3 = [lerp(Math.max(Math.abs(ex), Math.abs(r[0])) * Math.sign(ex || 1) * 1.04, ex * 0.94, f), lerp(0.07, 0.064, f), lerp(lerp(ez, r[2], 0.35), ez * 0.99, f)], q = 1 - v, p = [0, 1, 2].map((d) => q * q * a[d] + 2 * q * v * b[d] + v * v * r[d]) as V3; const l = Math.hypot(p[0], p[1] - 0.03, 0.03); return [p[0] + (p[0] / l) * o, p[1] + ((p[1] - 0.03) / l) * o, p[2] + f * o * 0.4]; };
  put(M, F, Array.from({ length: n + 1 }, (_, i) => [...vs.map((v) => up(i, v, lod ? 0 : 0.0016 * (smooth(0.5, 0.42, v) * smooth(0.01, 0.2, out(i)[1]) + 2 * smooth(0.86, 0.94, v) * smooth(0.06, 0.02, out(i)[1])))), rim(i).map((d, k) => (k === 1 ? d - 0.012 : d * 0.88)) as V3].map((p) => X(...p))), { bone, wrap: true, about, rough: 0.92, color: (i, j) => { const v = vs[j] ?? 2, z = out(i)[1]; return v === 2 ? mulc(canvas, 0.35) : mulc(canvas, (1 - 0.16 * smooth(0.12, 0, v)) * (lod ? 1 : 1 - 0.42 * G(v - 0.48, 0.035) * smooth(0.02, 0.07, z) - 0.34 * G(v - 0.88, 0.03) * smooth(0.05, 0.02, z)) * (v > 0.93 ? 1.05 : 1)); } });
  if (lod === 2) return;
  // the laces: bars across the instep and a bow
  const top = (u: number, z: number): V3 => { let a = 0, b = 1; const i = (u * n) / 2; void i; for (let k = 0; k < 14; k++) { const v = (a + b) / 2; if (up(0, v)[2] > z) a = v; else b = v; } const p = up(0, a), w = lerp(0.044, 0.03, clamp((p[1] - 0.06) / 0.05)); return [u * w, p[1] - 0.012 * u * u, p[2] - 0.004 * u * u]; };
  const cord = (L: V3[], r = 0.0038) => { const m = lod ? 4 : 6; put(M, F, L.map((p, i) => { const q = L[Math.min(L.length - 1, i + 1)], o = L[Math.max(0, i - 1)], d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = Math.hypot(...d) || 1, a: V3 = Math.abs(d[1]) > 0.8 * l ? [1, 0, 0] : [0, 1, 0], s = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]], sl = Math.hypot(...s) || 1, su = s.map((v) => v / sl), w = [su[1] * d[2] - su[2] * d[1], su[2] * d[0] - su[0] * d[2], su[0] * d[1] - su[1] * d[0]].map((v) => v / l); return Array.from({ length: m + 1 }, (_, j): V3 => { const t = (j / m) * TAU, c = Math.cos(t) * r * 1.25, e = Math.sin(t) * r; return X(p[0] + su[0] * c + w[0] * e, p[1] + su[1] * c + w[1] * e, p[2] + su[2] * c + w[2] * e); }); }), { bone, wrapJ: true, about: (p) => { let b = L[0], k = 1e9; for (const q of L) { const x = X(...q), g = Math.hypot(x[0] - p[0], x[1] - p[1], x[2] - p[2]); if (g < k) { k = g; b = x; } } return b; }, rough: 0.9, color: () => lace }); };
  const cn = lod ? 4 : 8;
  for (const z of lod ? [0.07, 0.092] : [0.066, 0.081, 0.097]) for (const s of lod ? [1] : [1, -1]) cord(span(-0.62, 0.62, cn).map((u) => { const p = top(u, z + 0.007 * s * u); return [p[0], p[1] + 0.0026 + (s > 0 ? 0.0012 : 0), p[2] + 0.001]; }));
  const k0 = top(0, 0.058); for (const s of [1, -1]) {
    cord(span(0, 1, lod ? 6 : 12).map((h) => { const q = h * TAU, r = 0.5 - 0.5 * Math.cos(q); return [k0[0] + s * 0.046 * r, k0[1] + 0.007 + 0.006 * Math.sin(h * Math.PI) - 0.03 * r * r + 0.004 * Math.sin(q), k0[2] + 0.006 + 0.015 * Math.sin(q) + 0.018 * r]; }), 0.0042);
    if (!lod) cord(span(0, 1, 6).map((h) => { const u = s * h * 0.9, p = top(u, 0.066 + 0.03 * h); return [p[0], p[1] + 0.0045, p[2] + 0.002]; }), 0.0028);
  }
  if (!lod) cord([-0.006, -0.003, 0, 0.003, 0.006].map((x) => [k0[0] + x, k0[1] + 0.0065, k0[2] + 0.004]), 0.0042);
}

/** all of her below the chin; the shorts' vertices (they follow both thighs) and the shoes' (their fronts bend with the toes) */
export function kateBody(M: MeshBuild, y: KateFit, lod: Lod, t: KateTones, hands: (sd: number) => number) {
  torso(M, lod, t); const hips = shorts(M, y, lod, t); for (const sd of [1, -1]) { arm(M, y, lod, t, sd, hands); leg(M, y, lod, t, sd); }
  const s0 = M.verts; for (const sd of [1, -1]) shoe(M, y, lod, t, sd); return { hips, shoes: [s0, M.verts] as [number, number] };
}
