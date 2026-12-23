// What makes each wardrobe set itself, on Luna (2026-12-22): Black Crown's crown-patterned vest, chains, laurel, fringe, clasp and
// coat tails; Orange Grove's print; Pier Club's stripes and badge; Santa Ana's coat, scarf and goggles; High Tide's lapels, pearls,
// shells and cape. The toy figures' own (ultra/wardrobe/crown.ts, coast.ts, santa.ts, tide.ts) lie on blocks; these are laid on her
// curves, in the same colours. All of it is in her one mesh. Near she has everything, in the middle distance the large parts,
// far off only what makes the outline.
import * as THREE from 'three';
import type { MeshBuild, V3 } from './geo';
import { B } from '../people/body';
import { ease as smooth, between as lerp } from './sculpt';
import { put, rgb, mulc, mixc, type Lod, type RGB } from './luna-cloth';
import { torsoAt, tube, armSec, skirtAt, type ArmAt, type LunaFit, type Sec } from './luna-body';
import { hipsAt } from './luna-outfit';

const F = { base: 0, u: 1 }, TAU = Math.PI * 2, AX = (p: V3): V3 => [0, p[1], 0];
const PLAT = 0xdfe5ee, CHAMP = 0xf5c070, ONYX = 0x1d1c27, IVORY = 0xf3e4c7, GOLD = 0xe9bb62, BRASS = 0xdcae5c, HIDE = 0x4a2c1a, SEA = 0x0f6f78, DEEP = 0x083e4c, AQUA = 0x7ff0e0, PEARL = 0xfdf6ec;
const C3 = (c: RGB, k = 1) => new THREE.Color(c[0] * k, c[1] * k, c[2] * k);

/** a place on her front at x and a height, `o` off the torso; `back`: on her back */
export const front = (x: number, y: number, o: number, back = false): V3 => { const w = torsoAt(Math.PI / 2, y)[0] || 0.1, q = Math.asin(Math.min(1, Math.pow(Math.abs(x) / w, 1.125))) * Math.sign(x || 1); return torsoAt(back ? Math.PI - q : q, y, o); };
/** the same on her hips' front */
const hipFront = (x: number, y: number, o: number): V3 => { const w = hipsAt(Math.PI / 2, y)[0], q = Math.asin(Math.min(1, Math.pow(Math.abs(x) / w, 1.15))) * Math.sign(x || 1); return hipsAt(q, y, o); };
/** somewhere to lay a piece: across, up, out of it */
export type Place = (u: number, v: number, o: number) => V3;
type P2 = [number, number];
/** flat shapes and cut stones on a place, on one bone */
export class Trim {
  constructor(private M: MeshBuild, private bone: number, private P: Place, private inside: (p: V3) => V3 = AX) {}
  poly(p: P2[], o: number, c: number | RGB, rough = 0.5) { const g = p.map(([u, v]) => this.P(u, v, o)); this.M.facet(this.bone, g, this.inside(g[0]), C3(typeof c === 'number' ? rgb(c) : c), rough); }
  /** a cut stone, a bead or a leaf: its outline, drawn up to a peak `h` high; lit from above */
  peak(p: P2[], mid: P2, o: number, h: number, c: number, rough = 0.28) {
    const k = rgb(c), top = this.P(mid[0], mid[1], o + h), g = p.map(([u, v]) => this.P(u, v, o));
    p.forEach((a, i) => { const j = (i + 1) % p.length, up = (a[1] + p[j][1]) / 2 - mid[1], l = Math.hypot((a[0] + p[j][0]) / 2 - mid[0], up) || 1; this.M.facet(this.bone, [g[i], g[j], top], this.inside(g[i]), C3(k, 0.86 + 0.3 * (up / l)), rough); });
  }
  gem(u: number, v: number, r: number, o: number, c: number, n = 6, ry = r, h = r * 0.8) { this.peak(Array.from({ length: n }, (_, i): P2 => { const a = ((i + 0.5) / n) * TAU; return [u + Math.cos(a) * r, v + Math.sin(a) * ry]; }), [u, v], o, h, c, 0.2); }
  leaf(u: number, v: number, a: number, l: number, w: number, o: number, c: number, h = 0.0016) { const c0 = Math.cos(a), s0 = Math.sin(a), at = (x: number, y: number): P2 => [u + c0 * x - s0 * y, v + s0 * x + c0 * y]; this.peak([at(0, 0), at(l * 0.42, w), at(l, 0), at(l * 0.42, -w)], at(l * 0.45, 0), o, h, c, 0.34); }
  /** links or beads hung from one place to another */
  hang(a: P2, b: P2, sag: number, n: number, r: number, o: number, c: number, link = 1.5) {
    for (let i = 0; i <= n; i++) { const t = i / n, u = lerp(a[0], b[0], t), v = lerp(a[1], b[1], t) - 4 * sag * t * (1 - t), m = (b[1] - a[1] - 4 * sag * (1 - 2 * t)) / (b[0] - a[0] || 1), q = Math.atan(m), k = link > 1 ? (i % 2 ? 0.62 : 1) : 1, cs = Math.cos(q), sn = Math.sin(q), at = (x: number, y: number): P2 => [u + cs * x - sn * y, v + sn * x + cs * y];
      this.peak(link > 1 ? [at(-r * link, 0), at(-r * 0.7, r * k), at(r * 0.7, r * k), at(r * link, 0), at(r * 0.7, -r * k), at(-r * 0.7, -r * k)] : Array.from({ length: 6 }, (_, j) => at(Math.cos(j * TAU / 6) * r, Math.sin(j * TAU / 6) * r)), [u, v], o, r * 0.9, c, 0.22); }
  }
  /** a little three-pointed crown */
  crown(u: number, v: number, w: number, o: number, c: number, rough = 0.4) {
    this.poly([[u - w, v], [u + w, v], [u + w, v + w * 0.36], [u - w, v + w * 0.36]], o, c, rough);
    for (const k of [-1, 0, 1]) this.poly([[u + k * w * 0.68 - w * 0.34, v + w * 0.36], [u + k * w * 0.68 + w * 0.34, v + w * 0.36], [u + k * w * 0.82, v + w * (k ? 1.05 : 1.25)]], o, c, rough);
  }
}
const disc = (x: number, y: number, r: number, n = 24): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r]);
/** a soft roll or a cord along places on her: how thick it is at each */
function roll(M: MeshBuild, bone: number, p: V3[], r: (t: number) => number, m: number, c: (i: number, j: number) => RGB, rough: number, closed = false, flat = 1) {
  const n = p.length, v = (a: V3) => new THREE.Vector3(...a), S = p.map((q, i): Sec => { const a = v(p[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]), b = v(p[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]), d = b.sub(a).normalize(), u = v([q[0], 0, q[2]]).normalize(); u.addScaledVector(d, -u.dot(d)).normalize(); const w = new THREE.Vector3().crossVectors(d, u), k = r(i / Math.max(1, n - 1)); return { c: q, u: [u.x, u.y, u.z], w: [w.x, w.y, w.z], a: k * flat, b: k }; });
  tube(M, closed ? [...S, S[0]] : S, m, { bone, rough, flip: true, color: c });
}
/** a belt over the join of a top and what is under it: rows of a height, how far off, its colour */
function belt(M: MeshBuild, lod: Lod, rows: [number, number, number][], rough = 0.42) {
  const n = [56, 20, 8][lod]; put(M, F, Array.from({ length: n + 1 }, (_, i) => rows.map(([y, o]) => { const q = (i / n) * TAU, a = hipsAt(q, y, o), b = torsoAt(q, y, o + 0.002); return Math.hypot(a[0], a[2]) > Math.hypot(b[0], b[2]) ? a : b; })), { bone: B.spine, wrap: true, about: AX, rough, color: (_i, j) => rgb(rows[j][2]) });
}
const banded = (lod: Lod, y0: number, y1: number, o: number, c: number, edge: number): [number, number, number][] => (lod === 2 ? [[y0, o, c], [y1, o, c]] : lod ? [[y0, o, edge], [y0 + 0.0035, o + 0.0006, edge], [y0 + 0.004, o, c], [y1 - 0.004, o, c], [y1 - 0.0035, o + 0.0006, edge], [y1, o, edge]] : [[y0 - 0.0006, o - 0.006, edge], [y0, o, edge], [y0 + 0.0024, o + 0.0006, edge], [y0 + 0.0026, o, c], [y1 - 0.0026, o, c], [y1 - 0.0024, o + 0.0006, edge], [y1, o, edge], [y1 + 0.0006, o - 0.006, edge]]);

/** the sets' own parts over the plain top (luna-outfit.ts lunaTop); `half`: half the width a jacket stands open at a height */
export function trimTop(M: MeshBuild, lod: Lod, id: string, half: (y: number) => number) {
  const near = lod === 0, T = new Trim(M, B.chest, (u, v, o) => front(u, v, o)), H = new Trim(M, B.spine, hipFront), VEST = 0.0042, OUT = 0.0128;
  const sides = (f: (s: 1 | -1) => void) => { f(1); f(-1); };
  if (id === 'black_crown_bomber') {
    if (near) {
      // the damask vest: rows of little crowns; stones down its middle
      for (let r = 0; r < 15; r++) { const y = 1.131 + r * 0.0158; for (let k = -5; k <= 5; k++) { const x = (k + (r % 2 ? 0.5 : 0)) * 0.0125; if (Math.abs(x) < half(y) - 0.0065 && Math.abs(x) > 0.004) T.crown(x, y, 0.0036, VEST, 0xaeb2c6); } }
      for (const y of [1.146, 1.178, 1.21, 1.242]) T.gem(0, y, 0.0042, VEST, 0xf4f7ff, 8);
      // a wide platinum border and laurel worked beside it
      sides((s) => { const N = 11, X = (y: number) => s * (half(y) + 0.019); for (let i = 0; i < N; i++) { const y = 1.146 + i * 0.0105, x = X(y); T.poly([[x - 0.0006, y - 0.001], [x + 0.0006, y - 0.001], [X(y + 0.0105) + 0.0006, y + 0.0105], [X(y + 0.0105) - 0.0006, y + 0.0105]], OUT, PLAT, 0.3); for (const e of [-1, 1]) T.leaf(x, y, Math.PI / 2 - e * 0.75, 0.0125, 0.003, OUT, PLAT); } T.leaf(X(1.26), 1.26, Math.PI / 2, 0.014, 0.003, OUT, PLAT); });
      // the pin and its two chains across the vest
      T.hang([-0.032, 1.262], [0.032, 1.262], 0.026, 22, 0.0019, 0.0125, PLAT); T.hang([-0.033, 1.264], [0.033, 1.264], 0.046, 24, 0.0026, 0.0125, 0xffc85a);
      T.gem(-0.034, 1.264, 0.005, OUT, CHAMP, 8); T.crown(0.036, 1.262, 0.0085, OUT + 0.002, PLAT, 0.25);
    }
    // the ivory roll of its collar, down both fronts
    if (lod < 2) sides((s) => { const n = near ? 22 : 5, p = Array.from({ length: n }, (_, i): V3 => { const t = i / (n - 1), y = lerp(1.268, 1.385, t); return front(s * (half(y) + lerp(0.006, 0.016, t)), y, 0.012 + 0.004 * t); }); roll(M, B.chest, p, (t) => lerp(0.0035, 0.0125, smooth(0, 0.6, t)) * (near ? 1 + 0.07 * Math.sin(t * 60) : 1), near ? 10 : 4, (i, j) => mulc(rgb(0xffefcf), near ? 0.93 + 0.07 * Math.sin(i * 2.4 + j * 1.7) : 1), 0.95, false, 0.75); });
    belt(M, lod, banded(lod, 1.1, 1.13, 0.0118, 0x131218, PLAT));
    if (lod < 2) { H.poly([[-0.021, 1.1005], [0.021, 1.1005], [0.0265, 1.115], [0.021, 1.1295], [-0.021, 1.1295], [-0.0265, 1.115]], 0.0158, PLAT, 0.24); if (near) { H.poly([[-0.0175, 1.1035], [0.0175, 1.1035], [0.0215, 1.115], [0.0175, 1.1265], [-0.0175, 1.1265], [-0.0215, 1.115]], 0.0164, 0x8d93a3, 0.3); H.gem(0, 1.115, 0.0085, 0.0168, 0xf4f7ff, 10, 0.0085, 0.005); sides((s) => H.gem(s * 0.0148, 1.115, 0.0036, 0.0168, 0xffe3b0, 8)); for (let k = 0; k < 9; k++) sides((s) => H.gem(s * (0.034 + k * 0.0062), 1.115, 0.0017, 0.0122, k % 2 ? CHAMP : 0xf4f7ff)); } }
  }
  if (id === 'orange_grove_tee' && lod < 2) {
    const x = 0, y = 1.238, R = 0.03, o = 0.0076; T.poly(disc(x, y, R, near ? 28 : 12), o, 0xee7f1d, 0.7);
    if (near) { T.poly(disc(x, y, R * 0.88, 28), o + 0.0004, 0xffe3b3, 0.7); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, p = (r: number, d: number): P2 => [x + Math.cos(a + d) * R * r, y + Math.sin(a + d) * R * r]; T.poly([p(0.14, 0), p(0.74, -0.31), p(0.8, 0), p(0.74, 0.31)], o + 0.0008, 0xf79a35, 0.7); } }
    T.leaf(x + 0.004, y + R - 0.001, 0.45, 0.032, 0.0075, o, 0x4e8a3a, 0.0012);
  }
  if (id === 'muse_orange_grove_tee' && lod < 2) {
    const o = 0.0076, bloom = (x: number, y: number, r: number) => { for (let i = 0; i < 5; i++) T.leaf(x, y, (i / 5) * TAU + 0.3, r, r * 0.4, o + 0.0008, 0xfffaf0, 0.0014); if (near) T.gem(x, y, r * 0.24, o + 0.0022, 0xee7f1d, 8); };
    for (const [x, y, a] of [[-0.013, 1.248, 2.7], [0.019, 1.222, -0.5], [0, 1.26, 1.2], [-0.019, 1.222, 3.9]]) T.leaf(x, y, a, 0.026, 0.007, o, 0x4e8a3a, 0.0008);
    bloom(0.005, 1.242, 0.0225); bloom(-0.027, 1.232, 0.015); bloom(0.03, 1.257, 0.0125);
  }
  if (id === 'pier_club_jacket' || id === 'muse_pier_club_jacket') {
    const m = id !== 'pier_club_jacket', RIB = m ? 0x1d3f63 : 0x103d2f, LINE = m ? 0xf0c04e : 0xe5a92f;
    belt(M, lod, lod === 2 ? [[1.099, 0.0125, RIB], [1.132, 0.0125, RIB]] : [[1.098, 0.004, RIB], [1.099, 0.0115, RIB], [1.1065, 0.0125, RIB], [1.107, 0.013, LINE], [1.111, 0.013, LINE], [1.1115, 0.0125, RIB], [1.1175, 0.0125, RIB], [1.118, 0.013, LINE], [1.122, 0.013, LINE], [1.1225, 0.0125, RIB], [1.131, 0.0115, RIB], [1.132, 0.004, RIB]], 0.85);
    if (near) {
      sides((s) => { for (let i = 0; i < 12; i++) { const a = lerp(1.134, 1.3, i / 12), b = lerp(1.134, 1.3, (i + 1) / 12), X = (y: number) => s * (half(y) + 0.004); T.poly([[X(a) - 0.0012, a], [X(a) + 0.0012, a], [X(b) + 0.0012, b], [X(b) - 0.0012, b]], OUT + 0.0006, LINE, 0.4); } });
      if (!m) for (const y of [1.15, 1.185, 1.22, 1.255]) T.gem(0.009, y, 0.0048, OUT, BRASS, 10, 0.0048, 0.0024);
      // the badge, ours: a pier over the water
      const badge = (D: Trim, x: number, y: number, k: number, o: number) => { const q = (p: P2[], h: number, c: number) => D.poly(p.map(([a, b]): P2 => [x + a * k, y + b * k]), o + h, c, 0.8), ink = m ? 0x1d3f63 : 0xf2e6cd; q(disc(0, 0, 1.12, 28), 0, LINE); q(disc(0, 0, 1, 28), 0.0005, m ? 0xffffff : 0x0d3528); q([[-0.72, 0.2], [0.72, 0.2], [0.72, 0.34], [-0.72, 0.34]], 0.001, ink); for (const a of [-0.55, -0.18, 0.18, 0.55]) q([[a - 0.06, -0.32], [a + 0.06, -0.32], [a + 0.06, 0.22], [a - 0.06, 0.22]], 0.001, ink); q([[0.08, 0.34], [0.5, 0.34], [0.5, 0.56], [0.29, 0.74], [0.08, 0.56]], 0.001, m ? 0xe2603c : LINE); for (const [b, w] of [[-0.46, 0.66], [-0.66, 0.44]]) q([[-w, b - 0.05], [w, b - 0.05], [w, b + 0.05], [-w, b + 0.05]], 0.001, LINE); };
      badge(T, 0.048, 1.205, 0.0145, OUT);
    }
  }
  if (id === 'santa_ana_coat' || id === 'muse_santa_ana_coat') {
    const m = id !== 'santa_ana_coat', SC = rgb(m ? 0xf0a52e : 0xd23a22);
    // the storm flap in leather, the slung strap, the buttons
    if (lod < 2) {
      T.poly([[-0.052, 1.29], [-0.03, 1.352], [0.084, 1.345], [0.09, 1.292], [0.03, 1.266]].reverse() as P2[], OUT + 0.0005, HIDE, 0.55);
      const N = near ? 14 : 5; for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, P = (t: number, k: number): P2 => [lerp(-0.092, 0.07, t) + k * 0.006, lerp(1.35, 1.135, t) + k * 0.0045]; T.poly([P(a, -1), P(b, -1), P(b, 1), P(a, 1)], OUT + 0.003, HIDE, 0.5); if (near) for (const k of [-1, 1]) T.poly([P(a, k), P(b, k), P(b, k * 0.8), P(a, k * 0.8)], OUT + 0.0034, 0x87583a, 0.5); }
    }
    if (near) { for (const y of [1.15, 1.182, 1.214]) sides((s) => T.gem(s * 0.02 + 0.006, y, 0.0046, OUT, BRASS, 10, 0.0046, 0.0024)); T.poly([[-0.018, 1.243], [-0.003, 1.231], [0.004, 1.242], [-0.011, 1.254]], OUT + 0.004, BRASS, 0.28); }
    belt(M, lod, banded(lod, 1.099, 1.13, 0.0135, HIDE, 0x87583a), 0.5);
    if (lod < 2) { H.poly([[-0.017, 1.1], [0.017, 1.1], [0.017, 1.129], [-0.017, 1.129]], 0.0168, BRASS, 0.28); if (near) { H.poly([[-0.011, 1.105], [0.011, 1.105], [0.011, 1.124], [-0.011, 1.124]], 0.0174, HIDE, 0.5); H.poly([[-0.0015, 1.103], [0.0015, 1.103], [0.0015, 1.126], [-0.0015, 1.126]], 0.018, BRASS, 0.28); } }
    // the scarf: twice round her neck, one end down her front
    for (const [y, r, dy] of near ? [[1.374, 0.0135, 0.014], [1.396, 0.0115, 0.008]] : [[1.384, 0.02, 0.012]]) { const n = [36, 9, 6][lod]; roll(M, B.chest, Array.from({ length: n }, (_, i) => { const q = (i / n) * TAU; return torsoAt(q, y - dy * Math.cos(q), 0.009); }), () => r, [9, 4, 3][lod], (i, j) => mulc(SC, near ? 0.86 + 0.14 * Math.sin(i * 0.9 + j * 2.1) : 0.95), 0.85, true); }
    if (lod < 2) { const n = near ? 14 : 5; put(M, F, Array.from({ length: n + 1 }, (_, i) => { const t = i / n, y = lerp(1.368, 1.19, t), x = 0.018 + 0.016 * t, w = 0.013 + 0.007 * t; return (near ? [-1, -0.6, -0.2, 0.2, 0.6, 1] : [-1, 0, 1]).map((k, j) => front(x + k * w, y, OUT + 0.006 + (near ? (j % 2 ? 0.0028 : 0) : 0))); }), { bone: B.chest, faces: [0, 0, 1], rough: 0.85, color: (i, j) => mulc(SC, (i / n > 0.9 ? 0.6 : 1) * (j % 2 ? 1.04 : 0.84)) }); }
    goggles(M, lod, m);
  }
  if (id === 'high_tide_coat' || id === 'muse_high_tide_jacket') {
    const m = id !== 'high_tide_coat', LAP = m ? 0xf1ece4 : SEA;
    if (near) { for (const y of [1.145, 1.175, 1.205, 1.235]) T.gem(0, y, 0.0046, VEST, PEARL, 8, 0.0046, 0.004); if (m) for (let i = -3; i <= 3; i++) for (let k = 0; k < 9; k++) { const y0 = 1.13 + k * 0.026, y1 = y0 + 0.026; if (Math.abs(i) * 0.0085 < half(y0) - 0.003) T.poly([[i * 0.0085 - 0.0014, y0], [i * 0.0085 + 0.0014, y0], [i * 0.0085 + 0.0014, y1], [i * 0.0085 - 0.0014, y1]], VEST, i % 2 ? 0xd9f3ee : PEARL, 0.4); } }
    // lapels cut like a wave, edged in gold
    if (lod < 2) sides((s) => { const w: [number, number][] = [[1.236, 0.004], [1.252, 0.013], [1.265, 0.018], [1.276, 0.014], [1.293, 0.028], [1.305, 0.0235], [1.325, 0.038], [1.337, 0.0335], [1.36, 0.043]];
      for (let i = 0; i < w.length - 1; i++) { const [a, p] = w[i], [b, q] = w[i + 1], X = (y: number, k: number) => s * (half(y) + k); T.poly([[X(a, 0), a], [X(a, p), a], [X(b, q), b], [X(b, 0), b]], OUT + 0.0012, LAP, 0.36); T.poly([[X(a, p - 0.0014), a], [X(a, p + 0.0014), a], [X(b, q + 0.0014), b], [X(b, q - 0.0014), b]], OUT + 0.0018, GOLD, 0.28); }
      if (near) for (let i = 0; i < 9; i++) { const a = 1.134 + i * 0.0115, X = (y: number) => s * (half(y) + 0.0012); T.poly([[X(a) - 0.0015, a], [X(a) + 0.0015, a], [X(a + 0.0115) + 0.0015, a + 0.0115], [X(a + 0.0115) - 0.0015, a + 0.0115]], OUT + 0.0012, GOLD, 0.28); } });
    if (near) {
      T.gem(0, 1.345, 0.0098, 0.0055, AQUA, 12, 0.0115, 0.006); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; T.gem(Math.cos(a) * 0.0125, 1.345 + Math.sin(a) * 0.0142, 0.0021, 0.0055, GOLD); }
      for (const [g, r] of [[0.022, 0.0028], [0.04, 0.0023]]) T.hang([-0.052, 1.282], [0.052, 1.282], g, r > 0.0025 ? 21 : 27, r, OUT + 0.0035, PEARL, 1); sides((s) => T.gem(s * 0.054, 1.283, 0.0062, OUT + 0.003, AQUA, 10));
    }
    belt(M, lod, banded(lod, 1.099, 1.13, 0.0125, LAP, GOLD), 0.36);
    if (lod < 2) { H.poly(disc(0, 1.1145, 0.0195, near ? 24 : 10), 0.0158, GOLD, 0.26); if (near) { H.gem(0, 1.1145, 0.0098, 0.0164, AQUA, 12, 0.0098, 0.006); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; H.gem(Math.cos(a) * 0.0155, 1.1145 + Math.sin(a) * 0.0155, 0.0027, 0.0162, PEARL); } } }
  }
}

/** what sits on her shoulders and sleeves, by the arm (luna-outfit.ts lunaArm); s: how far down it, a share of the whole */
export function trimArm(M: MeshBuild, A: ArmAt, lod: Lod, len: number, bone: number, id: string, mix: (p: V3) => [number, number] | null) {
  const near = lod === 0, at = (s: number, q: number, k: number): V3 => { const e = armSec(A, len, s * len, k); return [0, 1, 2].map((d) => e.c[d] + e.u[d] * Math.cos(q) * e.a + e.w[d] * Math.sin(q) * e.b) as V3; }, mid = (p: V3): V3 => { const o = A.P(0.03, 0, 0); return [o[0], p[1] - 0.05, o[2]]; };
  const cap = (rows: [number, number, number][], rough: number) => tube(M, rows.map(([s, k]) => armSec(A, len, s * len, k)), [22, 10, 6][lod], { bone, mix, flip: A.sd > 0, rough, color: (i) => rgb(rows[i][2]) });
  if (id === 'black_crown_bomber' && lod < 2) {
    cap(near ? [[-0.045, 0.0085, ONYX], [-0.04, 0.0125, 0x3a3846], [0.018, 0.0125, ONYX], [0.0185, 0.0142, PLAT], [0.034, 0.0142, PLAT], [0.036, 0.008, PLAT]] : [[-0.04, 0.0115, ONYX], [0.018, 0.0125, PLAT], [0.036, 0.0135, PLAT]], 0.45);
    const D = new Trim(M, bone, (u, v, o) => at(v, u, o), mid), n = near ? 23 : 9; for (let i = 0; i < n; i++) { const q = lerp(-1.75, 1.75, i / (n - 1)), w = near ? 0.055 : 0.13; D.poly([[q - w, 0.034], [q + w, 0.034], [q + w * 0.8, 0.105], [q - w * 0.8, 0.105]], 0.0122, i % 2 ? PLAT : CHAMP, 0.32); }
    // laurel down the outside of the sleeve
    if (near) for (let i = 0; i < 11; i++) for (const e of [-1, 1]) { const s = 0.16 + i * 0.03, q = 0.1, l = (a: number, b: number): [number, number] => [q + e * a, s + b]; D.peak([l(0, 0), l(0.2, -0.012), l(0.42, -0.034), l(0.13, -0.026)], l(0.2, -0.018), k0(s), 0.0014, PLAT, 0.32); }
  }
  if ((id === 'high_tide_coat' || id === 'muse_high_tide_jacket') && lod < 2) {
    // a ribbed gold shell, a row of pearls under it
    const n = near ? 9 : 4, D = new Trim(M, bone, (u, v, o) => at(v, u, o), mid); cap([[-0.05, 0.009, GOLD], [-0.03, 0.0125, GOLD], [0.03, 0.0125, GOLD], [0.034, 0.006, GOLD]], 0.28);
    for (let i = 0; i < n; i++) { const a = lerp(-1.6, 1.6, i / n), b = lerp(-1.6, 1.6, (i + 1) / n), c = (a + b) / 2, e = 0.085 - 0.035 * (c / 1.6) ** 2; D.peak([[a, -0.02], [b, -0.02], [b, e * 0.8], [c, e], [a, e * 0.8]], [c, e * 0.4], 0.0128, 0.0045, GOLD, 0.26); if (near) D.peak(disc(0, 0, 1, 7).map(([x, y]): P2 => [c + x * 0.085, e + 0.016 + y * 0.0085]), [c, e + 0.016], 0.0095, 0.0036, PEARL, 0.2); }
  }
  if ((id === 'santa_ana_coat' || id === 'muse_santa_ana_coat') && lod < 2) cap(lod ? [[-0.035, 0.0125, 0x87583a], [0.06, 0.0128, HIDE], [0.072, 0.0142, BRASS]] : [[-0.05, 0.008, HIDE], [-0.035, 0.0125, 0x87583a], [-0.03, 0.0128, HIDE], [0.062, 0.0128, HIDE], [0.064, 0.0142, BRASS], [0.072, 0.0142, BRASS], [0.074, 0.007, HIDE]], 0.5);
}
const k0 = (_s: number) => 0.0084;

/** the coats' skirts and tails, and High Tide's cape: cloth that hangs from her belt (or her shoulders) with the skirt's own bones, over her
 *  lace skirt or her trousers. Lined; both sides of it are drawn */
export function lunaTails(M: MeshBuild, y: LunaFit, lod: Lod, id: string, skirted: boolean) {
  const ruby = (o: Tail) => tail(M, y, lod, o, skirted), wave = (q: number, d: number, k: number) => k * smooth(0, 0.2, d) * Math.sin(q * 15);
  if (id === 'black_crown_bomber') ruby({ from: 0.5, to: 0.985, hem: (t) => lerp(0.2, 0.43, smooth(0.05, 0.75, t)), out: 0.018, flare: 0.03, wave: (q, d) => wave(q, d, 0.004), color: () => rgb(ONYX), edge: rgb(PLAT), lining: rgb(IVORY) });
  if (id === 'santa_ana_coat' || id === 'muse_santa_ana_coat') { const m = id !== 'santa_ana_coat', c = rgb(m ? 0x9c3f22 : 0xb98a56); ruby({ from: 0.2, to: 0.99, hem: (t) => (m ? lerp(0.24, 0.4, t) : lerp(0.36, 0.43, t)), out: m ? 0.013 : 0.024, flare: 0.05, wave: (q, d) => wave(q, d, 0.006), color: (q, d) => mulc(c, 0.95 + 0.12 * Math.sin(q * 15) * smooth(0, 0.2, d)), edge: rgb(HIDE), lining: rgb(m ? 0xf0a52e : 0xd23a22) }); }
  if (id === 'high_tide_coat') ruby({ from: 0.27, to: 0.98, hem: (t) => lerp(0.16, 0.27, smooth(0, 0.6, t)), out: 0.012, flare: 0.02, wave: (q, d) => wave(q, d, 0.003), color: () => rgb(0xf1ece4), edge: rgb(GOLD), lining: rgb(SEA) });
  if (id === 'high_tide_coat' || id === 'muse_high_tide_jacket') ruby({ from: 0.68, to: 1, up: 0.25, hem: () => 0.5, out: 0.03, flare: 0.05, wave: (q, d) => wave(q, d + 0.2, 0.006), color: (q, d) => { const v = (d + 0.25) / 0.75; return mulc(v < 0.6 ? mixc(rgb(DEEP), rgb(0x159099), v / 0.6) : mixc(rgb(0x159099), rgb(0x9af5e6), (v - 0.6) / 0.4), 0.92 + 0.16 * Math.sin(q * 15)); }, edge: rgb(0xe8fffb), lining: rgb(PEARL) });
}
interface Tail { from: number; to: number; hem: (t: number) => number; up?: number; out: number; flare: number; wave: (q: number, d: number) => number; color: (q: number, d: number) => RGB; edge: RGB; lining: RGB }
function tail(M: MeshBuild, y: LunaFit, lod: Lod, o: Tail, skirted: boolean) {
  const top = -(o.up ?? 0.006), inner = Array.from({ length: [15, 5, 2][lod] - 1 }, (_, i, a = [15, 5, 2][lod]) => (i + 1) / a), us = lod === 2 ? [0, ...inner, 1] : lod ? [0, 0.046, 0.3, 0.65, 1] : [0, 0.045, 0.05, ...inner.filter((u) => u > 0.06), 1], vs = lod === 2 ? [0, 0.5, 1] : [0, ...Array.from({ length: lod ? 2 : 10 }, (_, i) => (i + 1) / (lod ? 3 : 11)), ...(lod ? [0.955, 0.967] : [0.965, 0.968]), 1];
  const at = (sd: number, k: number) => (u: number, v: number): V3 => { const q = lerp(o.from, o.to, u) * Math.PI, d = lerp(top, o.hem(u), v), yy = y.belt - d, off = o.out + o.wave(q, d) + k; let p: V3;
    if (d < 0) { const a = torsoAt(q, yy, off + 0.004), b = hipsAt(q, yy, off); p = Math.hypot(a[0], a[2]) > Math.hypot(b[0], b[2]) ? a : b; }
    else { p = hipsAt(q, yy, off + o.flare * smooth(0, 0.45, d)); if (skirted) { const s = skirtAt(q, d, y.belt, off + [0.017, 0.032, 0.05][lod] * smooth(0, 0.06, d)); if (Math.hypot(s[0], s[2]) > Math.hypot(p[0], p[2])) p = [s[0], p[1], s[2]]; } }
    return [sd * p[0], p[1], p[2]]; };
  // (away from the camera, over a skirt, nothing of the lining is seen)
  for (const sd of [1, -1]) for (const side of lod && skirted ? [0] : [0, 1]) {
    const P = at(sd, side ? -0.003 : 0); put(M, F, us.map((u) => vs.map((v) => P(u, v))), { bone: B.hips, about: side ? (p) => [2 * p[0], p[1], 2 * p[2]] : AX, rough: side ? 0.5 : 0.6, color: (i, j) => { const u = us[i], v = vs[j], q = lerp(o.from, o.to, u) * Math.PI, d = lerp(top, o.hem(u), v); return side ? mulc(o.lining, 0.75 + 0.2 * v) : (lod < 2 && u < 0.047) || v > 0.966 && lod < 2 ? o.edge : o.color(q, d); } });
  }
}

/** goggles pushed up on her hair, their strap round it */
function goggles(M: MeshBuild, lod: Lod, muse: boolean) {
  const yy = 1.7, R = new Float32Array(24); let z = 0;
  for (let v = 0; v < M.verts; v++) { const x = M.pos[v * 3], h = M.pos[v * 3 + 1], w = M.pos[v * 3 + 2]; if (Math.abs(h - yy) > 0.03) continue; const k = Math.floor(((Math.atan2(x, w) / TAU + 1) % 1) * 24); R[k] = Math.max(R[k], Math.hypot(x, w)); if (Math.abs(x) < 0.05) z = Math.max(z, w); }
  for (let k = 0; k < 24; k++) R[k] = Math.min(R[k], k > 2 && k < 21 ? 0.12 : 1); // (a daisy at her temple does not hold it off)
  const n = [24, 12, 6][lod], at = (i: number, h: number, o: number): V3 => { const q = (i / n) * TAU, a = Math.round((i % n) * 24 / n), r = Math.max(R[a], R[(a + 23) % 24], 0.05) + o; return [Math.sin(q) * r, yy + h, Math.cos(q) * r]; };
  if (lod < 2) put(M, F, Array.from({ length: n + 1 }, (_, i) => (lod ? [at(i, -0.009, 0.002), at(i, 0.009, 0.002)] : [at(i, -0.0095, -0.002), at(i, -0.009, 0.003), at(i, 0.009, 0.003), at(i, 0.0095, -0.002)])), { bone: B.head, wrap: true, about: AX, rough: 0.55, color: () => rgb(HIDE) });
  for (const s of [-1, 1]) {
    const c: V3 = [s * 0.031, yy, z + 0.006], T = new Trim(M, B.head, (u, v, o) => [c[0] + u, c[1] + v, c[2] + o - 0.5 * Math.abs(c[0] + u) ** 1.5], (p) => [p[0], p[1], p[2] - 1]), N = [18, 8, 5][lod], el = (r: number): P2[] => Array.from({ length: N }, (_, i) => { const q = (i / N) * TAU, e = 0.8; return [Math.sign(Math.cos(q)) * Math.abs(Math.cos(q)) ** e * 0.028 * r, Math.sign(Math.sin(q)) * Math.abs(Math.sin(q)) ** e * 0.0205 * r]; });
    const a = el(1), b = el(0.92), d = el(0.76), P = (q: P2, o: number): V3 => [c[0] + q[0], c[1] + q[1], c[2] + o - 0.5 * Math.abs(c[0] + q[0]) ** 1.5];
    if (lod < 2) put(M, F, Array.from({ length: N + 1 }, (_, i) => [P(a[i % N], -0.02), P(a[i % N], 0.003), P(b[i % N], 0.0075), P(d[i % N], 0.004)]), { bone: B.head, wrap: true, about: (p) => [c[0], c[1], p[2] - 0.004], rough: 0.28, color: (_i, j) => mulc(rgb(BRASS), [0.6, 0.95, 1.1, 0.5][j]) });
    T.peak(lod === 2 ? a : d, [0, 0], 0.0042, 0.003, muse ? 0xff8a4a : 0xffb347, 0.1);
  }
  if (lod < 2) { const T = new Trim(M, B.head, (u, v, o) => [u, yy + v, z + 0.006 + o], (p) => [p[0], p[1], p[2] - 1]); T.poly([[-0.007, -0.005], [0.007, -0.005], [0.007, 0.005], [-0.007, 0.005]], 0.002, HIDE, 0.5); }
}
