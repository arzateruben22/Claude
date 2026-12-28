// The wardrobe's sets on Kate (owner, 2026-12-28: "And will clothes fit accordingly?"). Every piece is cut once, on Luna (luna-outfit.ts,
// luna-trim.ts), and re-cut here to Kate: each point keeps its place on the garment and how far it stands off the body, and the body
// under it becomes hers: her longer waist and wider shoulders, her arms, her hips and legs. A set's shoes are her own flat shoe in the
// set's colours, a boot's shaft over it. What a set leaves out she keeps: her striped jersey, her white shorts, her deck shoes.
import { MeshBuild, type V3 } from './geo';
import type { Look } from './spec';
import { B } from '../people/body';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';
import { clamp, TONES as LUNA, type LunaTones } from './luna-cloth';
import { LEG as LEG0, armSec, pleated, torso as lunaTorso, torsoAt as torso0, type LunaFit } from './luna-body';
import { hipsAt as hips0, lunaArm, lunaBottom, lunaShaft, SKIRTS } from './luna-outfit';
import { lunaTails } from './luna-trim';
import { FIT as FIT0 } from './luna';
import { calm } from './kate-head';
import { arm, armSecAt, hipsAt, leg, LEG, legX, shoe, shorts, torso, torsoAt, type KateFit, type KateTones } from './kate-body';

const TAU = Math.PI * 2, L0: LunaFit = FIT0;
/** heights: Luna's, and where that part of a garment is on Kate (the belt goes down to her shorts' band; the crotch, the knee, the hem) */
const DOWN = [[0.1, 0.05], [0.178, 0.083], [0.25, 0.185], [0.36, 0.385], [0.42, 0.468], [0.492, 0.55], [0.6, 0.66], [0.72, 0.778], [0.802, 0.858], [0.9, 0.915], [1, 0.962], [1.098, 1.008], [1.126, 1.034], [1.17, 1.115], [1.215, 1.21], [1.243, 1.262], [1.3, 1.32], [1.35, 1.376], [1.366, 1.394], [1.384, 1.413], [1.4, 1.434], [1.4425, 1.489], [1.51, 1.556], [1.6, 1.646]];
const heights = (y: number) => (y <= 0.1 ? y * 0.5 : at(DOWN, y, 1));

// ---- how far out each body is, by height and by the way round (a table: it is asked for every point of a coat)
const NA = 96, Y0 = 0.6, DY = 0.01, NY = 96;
function radii(P: (q: number, y: number) => V3) {
  const T = new Float32Array((NA + 1) * NY), R = 720;
  for (let i = 0; i < NY; i++) {
    const y = Y0 + i * DY, a: number[] = [], r: number[] = [];
    for (let k = 0; k <= R / 2; k++) { const p = P((k / R) * TAU, y); a.push(Math.atan2(Math.max(0, p[0]), p[2])); r.push(Math.hypot(p[0], p[2])); }
    for (let j = 0, k = 0; j <= NA; j++) { const w = (j / NA) * Math.PI; while (k < a.length - 2 && a[k + 1] < w) k++; T[i * (NA + 1) + j] = lerp(r[k], r[k + 1], clamp((w - a[k]) / (a[k + 1] - a[k] || 1))); }
  }
  return (w: number, y: number) => { const u = clamp((y - Y0) / DY, 0, NY - 1.001), v = clamp(Math.abs(w) / Math.PI) * NA, i = u | 0, j = Math.min(NA - 1, v | 0), g = (a: number, b: number) => T[a * (NA + 1) + b]; return lerp(lerp(g(i, j), g(i, j + 1), v - j), lerp(g(i + 1, j), g(i + 1, j + 1), v - j), u - i); };
}
let R0: ReturnType<typeof radii>, R1: typeof R0;
const ready = () => { R0 ??= radii((q, y) => (y < 1.09 ? hips0(q, y) : y > 1.13 ? torso0(q, y) : (() => { const a = hips0(q, y), b = torso0(q, y), f = smooth(1.09, 1.13, y); return [lerp(a[0], b[0], f), y, lerp(a[2], b[2], f)] as V3; })())); R1 ??= radii((q, y) => (y < 1 ? hipsAt(q, y) : y > 1.03 ? torsoAt(q, y) : (() => { const a = hipsAt(q, y), b = torsoAt(q, y), f = smooth(1, 1.03, y); return [lerp(a[0], b[0], f), y, lerp(a[2], b[2], f)] as V3; })())); };
/** out from one body to as far out from the other; what is inside it stays inside */
const off = (r: number, a: number, b: number) => (r < a ? (r * b) / a : b + r - a);
type Warp = (p: V3) => V3;
const G = (v: number, s: number) => Math.exp(-((v / s) ** 2));
const over = (flare: number, add = 0): Warp => (p) => { const y = heights(p[1]), w = Math.atan2(p[0], p[2]), r = Math.hypot(p[0], p[2]); if (r < 1e-6) return [p[0], y, p[2]]; const a = R0(w, p[1]), b = R1(w, y), f = lerp(1, flare, smooth(1.09, 1.02, p[1])), g = r - a, k = (r < a ? off(r, a, b) : b + g * f * (1 - 0.75 * G(p[1] - 1.4, 0.011)) + (p[1] < 1.127 && flare === 1 && g < 0.05 ? add : 0)) / r; return [p[0] * k, y, p[2] * k]; };
const round = over(1), /** a skirt stands less far out: her hands hang where Luna's would not */ flared = over(0.5);
/** a waistband lies over the top's hem, a coat's tails over the hips; the plainer the figure, the more it takes */
const band = [0.0025, 0.004, 0.008].map((o) => over(1, o)), tails = [0, 0.004, 0.012].map((o) => over(1, o));
/** out from a limb's middle line: an oval's radius that way */
const oval = (x: number, z: number, a: number, b: number) => (Math.abs(x / a) ** 2.1 + Math.abs(z / b) ** 2.1) ** (-1 / 2.1);
const limb = (x: number, z: number, a0: number, b0: number, a1: number, b1: number): [number, number] => { const r = Math.hypot(x, z); if (r < 1e-6) return [x, z]; const u = x / r, w = z / r, k = off(r, oval(u, w, a0, b0), oval(u, w, a1, b1)); return [u * k, w * k]; };
/** what trousers are cut round: her leg with its curves evened out, so they fall straight; half the width, half the depth, forward */
const CUT = [[0.08, 0.034, 0.044, -0.012], [0.26, 0.0505, 0.058, -0.02], [0.4, 0.0625, 0.069, -0.022], [0.55, 0.065, 0.071, -0.012], [0.66, 0.0725, 0.077, -0.003], [0.73, 0.081, 0.086, 0], [0.8, 0.0865, 0.0925, -0.003], [0.88, 0.0865, 0.098, -0.008]];
const X0 = (v: number) => (v > L0.kneeY ? lerp(L0.kneeX, L0.hipX, (v - L0.kneeY) / (L0.hipY - L0.kneeY)) : lerp(L0.footX, L0.kneeX, (v - L0.ankleY) / (L0.kneeY - L0.ankleY)));
const onLeg = (y: KateFit, sd: number, T = LEG): Warp => (p) => {
  const v = p[1], w = heights(v), o = limb(p[0] * sd - X0(v), p[2] - at(LEG0, Math.max(0.12, v), 3), at(LEG0, Math.max(0.12, v), 1), at(LEG0, Math.max(0.12, v), 2), at(T, w, 1), at(T, w, 2));
  if (T === CUT && o[1] < 0) o[1] *= 1 + 0.2 * smooth(0.6, 0.87, w);
  let x = legX(y, w) + o[0]; if (v > 0.7) x = Math.max(0, x) * smooth(0, 0.012, p[0] * sd); return [sd * x, w, at(T, w, 3) + o[1]];
};
/** trousers: round each leg, and over the hips round her */
const onHips = (y: KateFit, lod: number): Warp => { const a = [onLeg(y, 1, CUT), onLeg(y, -1, CUT)]; return (p) => { const l = a[p[0] < 0 ? 1 : 0](p); if (p[1] < 0.8) return l; const h = band[lod](p), f = smooth(0.8, 0.875, p[1]); return [lerp(l[0], h[0], f), l[1], lerp(l[2], h[2], f)]; }; };
const onArm = (y: KateFit, sd: number): Warp => {
  const s = Math.sin(L0.a), c = Math.cos(L0.a), len = L0.upper + L0.fore, S1 = armSecAt(y, sd), A0 = { sd, N: [sd * c, s, 0] as V3, W: [0, 0, 1] as V3, P: (v: number, o: number, z: number): V3 => [sd * L0.armX + sd * s * v + sd * c * o, L0.pivY - c * v + s * o, z] };
  return (p) => {
    const t = (p[0] - sd * L0.armX) * sd * s - (p[1] - L0.pivY) * c, u = t < 0.05 ? lerp(-0.052, 0.05, (t + 0.04) / 0.09) : t * ((y.upper + y.fore) / len), a = armSec(A0, len, t), b = S1(u);
    const n = limb((p[0] - a.c[0]) * sd * c + (p[1] - a.c[1]) * s, p[2] - a.c[2], a.a, a.b, b.a, b.b); return [b.c[0] + b.u[0] * n[0], b.c[1] + b.u[1] * n[0], b.c[2] + n[1]];
  };
};
/** the points from `from` on, and which way each faces, moved to her */
function recut(M: MeshBuild, from: number, W: Warp, under: ((p: V3) => V3) | null = null) {
  const e = 0.0008; for (let v = from; v < M.verts; v++) {
    const k = v * 3, p: V3 = [M.pos[k], M.pos[k + 1], M.pos[k + 2]]; if (p[1] > 1.6) continue;  if (under && M.lod[v * 2 + 1] === 1) { const u = under(p); p[0] = u[0]; p[1] = u[1]; p[2] = u[2]; } const n: V3 = [M.nrm[k], M.nrm[k + 1], M.nrm[k + 2]], h: V3 = Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0];
    const a: V3 = [n[1] * h[2] - n[2] * h[1], n[2] * h[0] - n[0] * h[2], n[0] * h[1] - n[1] * h[0]], b: V3 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], o = W(p), D = (d: V3) => { const f = W([p[0] + d[0] * e, p[1] + d[1] * e, p[2] + d[2] * e]), g = W([p[0] - d[0] * e, p[1] - d[1] * e, p[2] - d[2] * e]); return [f[0] - g[0], f[1] - g[1], f[2] - g[2]]; }, x = D(a), z = D(b);
    const m = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]], l = Math.hypot(...m), s = l > 1e-12 ? 1 / l : 0; for (let d = 0; d < 3; d++) { M.pos[k + d] = o[d]; if (s) M.nrm[k + d] = m[d] * s; }
  }
}

export interface Dressed { hips: [number, number] | null; trousers: [number, number] | null; hang: [number, number]; shoes: [number, number] }
/** all of her below the chin in what she `wears`: her shorts are `hips`; trousers; a skirt and a coat's tails `hang` from the belt over both thighs */
export function kateWears(M: MeshBuild, y: KateFit, lod: 0 | 1 | 2, t: KateTones, hands: (sd: number) => number, wears: Look): Dressed {
  ready(); const on = wears.pieces ?? {}, skirted = !!on.bottom && SKIRTS[on.bottom] !== undefined, tl: LunaTones = { ...LUNA, skin: t.skin }, glove = on.gloves ? { color: wears.gloves!, trim: on.gloves === 'santa_ana_gloves' ? 'santa' as const : 'race' as const } : null;
  const cut = (make: () => void, W: Warp, under: Parameters<typeof recut>[3] = null) => { const v = M.verts; make(); recut(M, v, W, under); };
  if (on.top) cut(() => lunaTorso(M, lod, tl, on.bottom ? wears : { ...wears, pieces: { ...on, bottom: 'none' } } as unknown as Look), round,
    // (her own skin is drawn in where the cloth lies over it: all of it but the neck, and the throat in front)
    (p) => { const top = lerp(1.367, wears.outer ? 1.402 : 1.384, smooth(0.5, 1.1, Math.abs(Math.atan2(p[0], p[2])))), f = smooth(top + 0.004, top - 0.012, p[1]), e = 1 - [0.09, 0.13, 0.2][lod] * f; return [p[0] * e, p[1] - [0.003, 0.007, 0.012][lod] * f, p[2] * e]; }); else torso(M, lod, t);
  let hips: Dressed['hips'] = null, trousers: Dressed['trousers'] = null;
  if (!on.bottom) hips = shorts(M, y, lod, t); else { let r: [number, number] | null = null; cut(() => { r = lunaBottom(M, L0, lod, wears); }, onHips(y, lod)); trousers = r; if (r) calm(M.nrm, r[0] * 3, r[1] * 3, -0.1); }
  const h0 = M.verts;
  if (skirted) cut(() => { const P = (base?: number, line?: number, share?: number, o?: number, from?: number, over?: number) => pleated(M, L0, lod, base, line, share, o, from, over);
    if (on.bottom === 'muse_santa_ana_wrap') { P(0x6b2a1a, 0xdcae5c, 1, 0.001, 0.68, 0.008); P(0xf0a52e, 0xdcae5c, 0.68, 0.008); } else if (on.bottom === 'muse_high_tide_skirt') { P(0x083e4c, 0x9af5e6, 1, 0.001, 0.72, 0.007); P(0x0f6f78, 0x9af5e6, 0.72, 0.007, lod < 2 ? 0.44 : 0); if (lod < 2) P(0x35a9a8, 0xe8fffb, 0.44, 0.014); } else P(); }, flared);
  if (on.top) cut(() => lunaTails(M, L0, lod, on.top!, skirted), skirted ? flared : tails[lod]);
  const h1 = M.verts;
  const sh: KateTones = on.shoes ? { ...t, canvas: wears.shoes.color, sole: wears.shoes.sole, lace: wears.shoes.laces ?? wears.shoes.color } : t;
  for (const sd of [1, -1]) {
    const L = sd > 0;
    if (on.top) {
      const s = Math.sin(L0.a), c = Math.cos(L0.a), A = { sd, N: [sd * c, s, 0] as V3, W: [0, 0, 1] as V3, P: (v: number, o: number, z: number): V3 => [sd * L0.armX + sd * s * v + sd * c * o, L0.pivY - c * v + s * o, z] };
      cut(() => lunaArm(M, A, lod, L0.upper + L0.fore, L0.upper, { arm: L ? B.armL : B.armR, fore: L ? B.foreL : B.foreR, chest: B.chest }, wears, tl), onArm(y, sd));
    }
    arm(M, y, lod, t, sd, hands, on.top ? 'hand' : 'all', glove);
    const l0 = M.verts;
    if (!trousers) leg(M, y, lod, skirted ? { ...t, skin: wears.bottom!.color } : t, sd, 1, skirted); else leg(M, y, lod, t, sd, 0.21);
    // (inside a boot's shaft her leg is slimmer than the leather)
    const boot = trousers ? 0 : on.shoes === 'muse_ruby_knee_boots' ? 0.49 : /santa_ana_boots/.test(on.shoes ?? '') ? 0.42 : 0; if (boot) for (let v = l0; v < M.verts; v++) { const w = M.pos[v * 3 + 1]; if (w < boot) { const k = [0.94, 0.88, 0.78][lod], x = sd * legX(y, w), z = at(LEG, w, 3); M.pos[v * 3] = x + (M.pos[v * 3] - x) * k; M.pos[v * 3 + 2] = z + (M.pos[v * 3 + 2] - z) * k; } }
    if (on.shoes) cut(() => lunaShaft(M, L0, lod, wears, sd), onLeg(y, sd));
  }
  const s0 = M.verts; for (const sd of [1, -1]) shoe(M, y, lod, sh, sd); return { hips, trousers, hang: [h0, h1], shoes: [s0, M.verts] };
}
