// Slicked, side-parted hair, sculpted as one shell over a blocky head (Chad from 2026-12-21; the owner: "The hair needs too
// look better and have black hair", owner-refs/briefs/chad-fans-2026-12-21.md, "Hair, second take"). The owner's sheets
// draw hair as smooth locks laid over one another with a crisp seam between; this is that, for a cut the clump helpers in
// figure.ts can't make: a crisp part on his left, a roll off it, long locks combed back and to his right that end in one
// soft layer over the crown's back, and short matte sides and a nape clipped down to the skin in thin steps.
//
// How it is laid out. A half of the head runs from the part (u = 0) outward to the ear's edge, along guide lines that each
// run front to back (v): 0 the hairline, 1 the lift over the forehead, 2 the top's front, 3 its middle, 4 the crown, 5 just
// over the back's edge, 6 and 7 down the back, 8 the nape. A guide gives, at those nine stations, a place on the head
// (shares of it: x -1..1 across, his left +; y 0..1 up; z -1..1 back to front) and the hair's thickness there (millimetres
// on Chad, 1.88 m). A point between is a smooth curve through the guides, set on the head's rounded box and stood off it by
// its thickness. Two shells: the short hair (sides, back, nape) and over it the locks, each laid over the next one away
// from the part with a lip. One bone, one colour a vertex, in the figure's one mesh: no texture, no draw call.
import * as THREE from 'three';
import type { MeshBuild, SheetPoint, V3 } from './geo';

/** the head's rounded box: its size, its corners' radius, its bottom (m), and the figure's scale (1 at 1.75 m) */
export interface Skull { W: number; Hh: number; D: number; r: number; base: number; s: number }
export interface HairTones {
  /** the hair, and the cooler, lighter tone its raised strands take */
  hair: number; sheen: number;
  /** the scalp showing in the part */
  scalp: number;
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => { const f = clamp((v - a) / (b - a)); return f * f * (3 - 2 * f); };
/** a curve from y0 to y1 at t (0..1), given the values either side of them: through a row of these it meets every value and
 *  never overshoots one */
function curve(before: number, y0: number, y1: number, after: number, t: number) {
  const d = y1 - y0, a = y0 - before, b = after - y1, m0 = a * d > 0 ? (2 * a * d) / (a + d) : 0, m1 = b * d > 0 ? (2 * b * d) / (b + d) : 0, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1;
}
/** a guide's nine values read at the station v */
function at9(a: number[], v: number) {
  const i = Math.max(0, Math.min(7, Math.floor(v))), y0 = a[i], y1 = a[i + 1];
  return curve(i > 0 ? a[i - 1] : 2 * y0 - y1, y0, y1, i < 7 ? a[i + 2] : 2 * y1 - y0, v - i);
}

// ------------------------------------------------------------------------------------------------ the groom
interface Guide { x: number[]; y: number[]; z: number[]; t: number[] }
/** the stations over the top and down the back (a top guide's y and z; its hairline is `hairline`, its nape rises outward) */
const TOP_Y = [0, 1, 1, 1, 1, 0.86, 0.61, 0.415, 0.225], TOP_Z = [1, 0.84, 0.44, -0.1, -0.64, -1, -1, -1, -1];
/** the part: where it runs, how wide its line of scalp is (mm) and how open its groove (it closes at the crown) */
const PART = [0.46, 0.46, 0.45, 0.42, 0.385, 0.355, 0.335, 0.31, 0.3], PART_W = [9, 7.5, 5.5, 4, 0, 0, 0, 0, 0], PART_OPEN = [1, 1, 1, 0.85, 0, 0, 0, 0, 0];
/** the seams across the top on his right: x at the hairline, how far they bend to his right over the top, x at the nape;
 *  the thickness at the part's lip and along each (the roll: tallest beside the part, falling to his right and the crown) */
const SEAMS = [[0.14, 0.26, -0.02], [-0.2, 0.36, -0.33], [-0.54, 0.3, -0.62], [-0.86, 0.1, -0.8]];
const RIGHT_T = [[12, 46, 46, 39, 29, 23, 15, 8, 3], [15, 75, 71, 58, 42, 28, 16, 8, 3], [15, 74, 71, 59, 43, 28, 16, 8, 3], [13, 56, 56, 49, 37, 25, 15, 7.8, 3], [10, 32, 35, 34, 29, 21, 13.5, 7.2, 3]];
/** his left: the part's lip and the top's edge */
const LEFT_X = [0.86, 0.9, 0.92, 0.9, 0.82, 0.73, 0.65, 0.6, 0.56];
const LEFT_T = [[8, 18, 20, 21, 25, 22, 14, 8, 3], [8, 14, 16, 17, 18, 17, 12.5, 7.2, 3]];
/** the side's guides (y, z at each station; x is the head's side): the line the locks end on, from the temple's corner back
 *  and down to the crown's back; two over the ear; the sideburn's front and round the ear; the hair's edge at the ear */
const SIDE: [number, number][][] = [
  [[0.895, 0.67], [0.905, 0.56], [0.89, 0.3], [0.85, -0.08], [0.785, -0.52], [0.68, -1], [0.545, -1], [0.405, -1], [0.26, -1]],
  [[0.76, 0.49], [0.785, 0.43], [0.79, 0.25], [0.765, -0.08], [0.7, -0.5], [0.59, -0.82], [0.475, -0.95], [0.385, -0.985], [0.285, -1]],
  [[0.605, 0.385], [0.665, 0.36], [0.695, 0.22], [0.69, -0.08], [0.635, -0.42], [0.54, -0.62], [0.445, -0.76], [0.368, -0.88], [0.291, -0.965]],
  [[0.455, 0.3], [0.54, 0.3], [0.605, 0.18], [0.615, -0.08], [0.585, -0.33], [0.5, -0.46], [0.418, -0.6], [0.362, -0.75], [0.302, -0.88]],
  [[0.455, 0.095], [0.5, 0.095], [0.546, 0.08], [0.551, -0.08], [0.546, -0.21], [0.465, -0.29], [0.402, -0.45], [0.357, -0.62], [0.318, -0.78]],
];
/** the first side guide's x (it turns the head's back corner; the others stay on the side) */
const SIDE_X = [1, 1, 1, 1, 1, 0.99, 0.93, 0.88, 0.8];
/** the locks' thickness at the line they end on; the short hair's from there to the ear, and on the back under the locks */
const LINE_T = [7.5, 11, 12.5, 13, 13.5, 13, 10.5, 7, 3];
const SHORT_T = [[6, 7.5, 8, 8.2, 8.5, 8.5, 7.5, 5.2, 2.8], [5, 6.4, 7.2, 7.8, 8.2, 8.2, 7, 4.8, 2.6], [3.4, 4.2, 4.8, 5.4, 6, 6.2, 5.4, 3.8, 2.4], [2.4, 3, 3.4, 3.8, 4, 4, 3.6, 3, 2.2], [2.2, 2.2, 2.4, 2.6, 2.6, 2.6, 2.4, 2.2, 2]];
const BACK_T = [6, 8, 9, 10, 10, 10, 8.6, 5.6, 2.8];
/** how far a lock's lip stands over the next lock (mm), by station; each lock's guides from the part and share of it */
const LIP = [3, 8, 9, 8.5, 6.5, 4, 2.6, 2, 1];
const RIGHT_LOCKS: [number, number, number][] = [[0, 1, 1], [1, 2, 1], [2, 3, 0.85], [3, 5, 0.6]], LEFT_LOCKS: [number, number, number][] = [[0, 2, 0.5]];
/** where the locks end across the back: the station at the middle and how much sooner they end out at the sides */
const END = 6.42, END_UP = 0.62;
/** a lock's cross-section: [across it 0..1, height 0..1]: tucked under the last lock, up over a fine comb line to its crest,
 *  down to its lip. The first lock's rolls up off the part; the wide ones turn over the top's edge */
type Section = [number, number][];
const ROLL: Section = [[0, 0], [0.05, 0.25], [0.13, 0.5], [0.24, 0.74], [0.37, 0.87], [0.45, 0.8], [0.52, 0.9], [0.68, 0.98], [0.82, 1], [0.93, 0.9], [1, 0.62]];
const LOCK: Section = [[0, 0], [0.13, 0.34], [0.3, 0.68], [0.42, 0.82], [0.5, 0.75], [0.58, 0.88], [0.7, 0.97], [0.82, 1], [0.93, 0.9], [1, 0.62]];
const OVER: Section = [[0, 0], [0.07, 0.34], [0.17, 0.66], [0.27, 0.84], [0.33, 0.78], [0.39, 0.88], [0.47, 0.95], [0.55, 0.98], [0.62, 1], [0.7, 1], [0.78, 1], [0.86, 0.99], [0.94, 0.88], [1, 0.62]];
const LEFT: Section = [[0, 0], [0.04, 0.25], [0.1, 0.5], [0.18, 0.74], [0.27, 0.86], [0.36, 0.92], [0.45, 0.96], [0.52, 0.98], [0.59, 0.99], [0.66, 1], [0.74, 1], [0.83, 1], [0.93, 0.9], [1, 0.62]];
const ROLL1: Section = [[0, 0], [0.16, 0.58], [0.42, 0.9], [0.8, 1], [1, 0.62]], LOCK1: Section = [[0, 0.06], [0.4, 0.8], [0.82, 1], [1, 0.62]];
const OVER1: Section = [[0, 0.04], [0.22, 0.76], [0.45, 0.95], [0.62, 1], [0.8, 1], [1, 0.62]], LEFT1: Section = [[0, 0], [0.1, 0.5], [0.3, 0.88], [0.48, 0.97], [0.66, 1], [0.84, 1], [1, 0.62]];
/** the rows along the locks (6: the lock's end) and along the short hair: [station, share of the thickness (the rims)] */
type Rows = [number, number][];
const LONG_ROWS: Rows[] = [
  [[0, 0], [0.012, 0.5], [0.05, 0.82], [0.14, 1], [0.32, 1], [0.52, 1], [0.74, 1], [0.98, 1], [1.25, 1], [1.6, 1], [2, 1], [2.4, 1], [2.8, 1], [3.2, 1], [3.6, 1], [3.95, 1], [4.18, 1], [4.35, 1], [4.5, 1], [4.65, 1], [4.8, 1], [4.97, 1], [5.25, 1], [5.55, 1], [5.78, 0.94], [5.92, 0.7], [6, 0]],
  [[0, 0], [0.03, 0.75], [0.18, 1], [0.55, 1], [0.98, 1], [1.7, 1], [2.6, 1], [3.5, 1], [4.05, 1], [4.4, 1], [4.75, 1], [5.1, 1], [5.72, 0.95], [6, 0]],
];
const SHORT_ROWS: Rows[] = [
  [[0, 0], [0.02, 0.6], [0.1, 1], [0.5, 1], [1, 1], [1.6, 1], [2.3, 1], [3, 1], [3.7, 1], [4.3, 1], [4.8, 1], [5.2, 1], [5.6, 1], [6, 1], [6.5, 1], [7, 1], [7.4, 1], [7.68, 1], [7.75, 1], [7.85, 1], [7.89, 1], [7.965, 0.66], [8, 0]],
  [[0, 0], [0.1, 1], [1, 1], [2.1, 1], [3.2, 1], [4.1, 1], [4.5, 1], [4.9, 1], [5.5, 1], [6.4, 1], [7.3, 1], [7.72, 1], [7.9, 1], [8, 0]],
];

/** the hairline over the forehead: a low arch, higher at the temples, and a small widow's peak just off the middle */
function hairline(x: number) {
  const d = Math.abs(x - 0.03);
  return lerp(0.872, 0.938, Math.pow(clamp(d / 0.8), 1.5)) - 0.04 * Math.pow(clamp(1 - d / 0.3), 1.15);
}
const topGuide = (x: number[], t: number[]): Guide => ({ x, y: TOP_Y.map((y, k) => (k === 0 ? hairline(x[0]) : k === 8 ? y + 0.05 * x[8] * x[8] : y)), z: TOP_Z, t });
const sideGuide = (sd: 1 | -1, k: number, t: number[]): Guide => ({ x: SIDE_X.map((x, j) => sd * (k === 0 ? x : k === 1 && j === 8 ? 0.985 : 1)), y: SIDE[k].map((p) => p[0]), z: SIDE[k].map((p) => p[1]), t });

interface Vtx { q: V3; n: V3; t: number; c: THREE.Color; rough: number }

/** the hair of one level of detail, onto the head's bone */
export function slickHair(M: MeshBuild, bone: number, h: Skull, lod: 0 | 1 | 2, tones: HairTones) {
  const mm = 0.001 * h.s * (1.75 / 1.88);
  const black = new THREE.Color(tones.hair), tuck = black.clone().multiplyScalar(0.7), sheen = new THREE.Color(tones.sheen), scalp = new THREE.Color(tones.scalp);
  const stubble = black.clone().lerp(new THREE.Color(0x8a8380), 0.24), wall = { c: black.clone().multiplyScalar(0.3), rough: 0.95 };

  // ---- the head's rounded box: the point of it under a place given in shares, and how far a point is outside it
  const core: V3 = [h.W / 2 - h.r, h.Hh / 2 - h.r, h.D / 2 - h.r], midY = h.base + h.Hh / 2;
  const hold = (v: number, c: number) => Math.max(-c, Math.min(c, v));
  const onHead = (x: number, y: number, z: number): { q: V3; n: V3 } => {
    const px = (x * h.W) / 2, py = (y - 0.5) * h.Hh, pz = (z * h.D) / 2, kx = hold(px, core[0]), ky = hold(py, core[1]), kz = hold(pz, core[2]);
    const ex = px - kx, ey = py - ky, ez = pz - kz, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1, n: V3 = [ex / l, ey / l, ez / l];
    return { q: [kx + n[0] * h.r, ky + n[1] * h.r + midY, kz + n[2] * h.r], n };
  };
  const outside = (x: number, y: number, z: number) => {
    const a = Math.abs(x) - core[0], b = Math.abs(y - midY) - core[1], c = Math.abs(z) - core[2], a0 = Math.max(0, a), b0 = Math.max(0, b), c0 = Math.max(0, c);
    return Math.sqrt(a0 * a0 + b0 * b0 + c0 * c0) + Math.min(0, Math.max(a, b, c)) - h.r;
  };
  const pos = (v: Vtx): V3 => [v.q[0] + v.n[0] * v.t * mm, v.q[1] + v.n[1] * v.t * mm, v.q[2] + v.n[2] * v.t * mm];
  /** the sheet of these points; first, wherever a face cuts a corner of the head (the coarser levels), its points stand
   *  further off until it clears the skin */
  const lay = (P: Vtx[][], o: Parameters<MeshBuild['sheet']>[2] = {}) => {
    for (let pass = 0, moved = true; pass < 3 && moved; pass++) {
      moved = false;
      const at = P.map((c) => c.map(pos));
      const mid = (p: V3, q: V3) => outside((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < P[0].length - 1; j++) {
        const q = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]];
        if (q[0].t <= 0 || q[1].t <= 0 || q[2].t <= 0 || q[3].t <= 0 || o.hide?.(i, j)) continue;
        const a = at[i][j], b = at[i][j + 1], c = at[i + 1][j + 1], d = at[i + 1][j], gap = 1.2 - Math.min(mid(a, c), mid(a, b), mid(b, c), mid(c, d), mid(d, a)) / mm;
        if (gap > 0.01) { moved = true; for (const v of q) { v.t += gap * 1.15; } at[i][j] = pos(q[0]); at[i][j + 1] = pos(q[1]); at[i + 1][j + 1] = pos(q[2]); at[i + 1][j] = pos(q[3]); }
      }
    }
    M.sheet(bone, P.map((c) => c.map((v): SheetPoint => ({ p: pos(v), c: v.c, rough: v.rough, n: v.n }))), o);
  };

  /** (far away) the two halves and the scalp between them meet at one height: the scalp's in the part, the hair's behind it */
  const seam = (v: number) => lerp((at9(LEFT_T[0], v) + at9(RIGHT_T[0], v)) / 2, 1.2, at9(PART_OPEN, v));
  const half = (k: number) => (PART_W[k] * (lod === 2 ? 1.6 : 1) * mm) / h.W;
  const right = [topGuide(PART.map((x, k) => x - half(k)), RIGHT_T[0]), ...SEAMS.map(([x0, bend, x8], k) => {
    const x3 = x0 - bend;
    return topGuide([x0, x0 - bend * 0.4, x0 - bend * 0.8, x3, lerp(x3, x8, 0.3), lerp(x3, x8, 0.7), lerp(x3, x8, 0.92), x8, x8 * 0.96], RIGHT_T[k + 1]);
  })];
  const left = [topGuide(PART.map((x, k) => x + half(k)), LEFT_T[0]), topGuide(LEFT_X, LEFT_T[1])];

  for (const [sd, tops, locks] of [[1, left, LEFT_LOCKS], [-1, right, RIGHT_LOCKS]] as [1 | -1, Guide[], [number, number, number][]][]) {
    const flip = sd === 1, n = tops.length, m = n + 4;                        // (guide n: the side line the locks end on; m: the ear's edge)
    const sides = SIDE.map((_, k) => sideGuide(sd, k, SHORT_T[k]));
    const long = [...tops, { ...sides[0], t: LINE_T }, ...sides.slice(1)], short = [...tops.map((g) => ({ ...g, t: BACK_T })), ...sides];
    const read = (G: Guide[], f: 'x' | 'y' | 'z' | 't', u: number, v: number) => {
      const i = Math.max(0, Math.min(m - 1, Math.floor(u))), y0 = at9(G[i][f], v), y1 = at9(G[i + 1][f], v);
      return curve(i > 0 ? at9(G[i - 1][f], v) : 2 * y0 - y1, y0, y1, i < m - 1 ? at9(G[i + 2][f], v) : 2 * y1 - y0, u - i);
    };
    const spot = (u: number, v: number) => onHead(read(long, 'x', u, v), read(long, 'y', u, v), read(long, 'z', u, v));
    /** the short hair's thickness and colour: clipped down to the ear and the nape in two thin steps, a little of the skin
     *  showing through each; the temple and the sideburn thin and plain (the sunglasses' arm lies on them) */
    const clipped = (u: number, v: number) => {
      const t = read(short, 't', u, v), edge = Math.min((m - u) * 30, (8 - v) * 80), one = smooth(9, 12, edge), two = smooth(20, 24, edge), nape = smooth(1.2, 2.6, v);
      return { t: Math.max(1.6, lerp(t, 2 + 1.7 * one + 2 * two + Math.max(0, t - 5.7) * smooth(26, 60, edge), nape)), c: black.clone().lerp(stubble, (1 - 0.62 * one - 0.38 * two) * nape) };
    };
    /** the shine: soft on the lift, the sides and the back, matte on the flat of the crown, which is only ever seen edge-on,
     *  where a glossy black turns pale */
    const shine = (n: V3) => lerp(0.48, 0.82, smooth(0.5, 0.97, n[1]));

    if (lod === 2) {
      // ---- far away: one coarse sheet a half, the roll and the part still in it
      const us = sd === 1 ? [0, 0.55, 1.35, 2, 6] : [0, 0.9, 2.3, 3.5, 4.35, 5, 9], vs: Rows = [[0, 0], [0.07, 1], [0.6, 1], [1.3, 1], [4.1, 1], [4.6, 1], [5.05, 1], [8, 1]];
      lay(us.map((u) => vs.map(([v, rim]): Vtx => {
        const s = spot(u, v), t = u === 0 ? seam(v) : u < n + 0.01 ? read(long, 't', u, v) : 3;
        return { ...s, t: rim ? t : -1.5, c: u > 0 && u < n && v < 7 ? black.clone().lerp(sheen, 0.35) : black, rough: u < n + 0.01 ? shine(s.n) : 0.86 };
      })), { flip });
      continue;
    }

    // ---- the short sides, back and nape: one smooth shell, left out where the locks cover it
    {
      const tops1 = Array.from({ length: n - 1 }, (_, k) => k + 1);
      const us = lod === 0 ? [0, 0.5, ...tops1, n - 0.35, n - 0.1, n + 0.2, n + 0.5, n + 0.8, n + 1.15, n + 1.5, n + 1.9, n + 2.3, n + 2.7, n + 3, m - 0.8, m - 0.67, m - 0.4, m - 0.3, m - 0.1, m - 0.03, m] : [0, ...tops1, n - 0.1, n + 0.5, n + 1.2, n + 2, n + 2.8, m - 0.55, m - 0.1, m];
      const vs = SHORT_ROWS[lod], under = END - END_UP - 0.57;
      lay(us.map((u) => vs.map(([v, rim]): Vtx => {
        const s = spot(u, v), k = clipped(u, v), f = Math.min(rim, u >= m ? 0 : u > m - 0.05 ? 0.6 : 1);
        return { ...s, t: f > 0 ? k.t * f : -1.5, c: k.c, rough: 0.86 };
      })), { flip, hide: (i, j) => us[i + 1] <= n - 0.09 && vs[j + 1][0] <= under });
    }

    // ---- the locks
    const cols: { u: number; s: number; h: number; k: number }[] = [{ u: 0, s: 0, h: -1, k: 0 }], creases: number[] = [];
    locks.forEach(([u0, u1], k) => {
      const wide = u1 - u0 > 1, sec = lod === 0 ? (sd === 1 ? LEFT : k === 0 ? ROLL : wide ? OVER : LOCK) : sd === 1 ? LEFT1 : k === 0 ? ROLL1 : wide ? OVER1 : LOCK1;
      creases.push(cols.length);
      for (const [s, hh] of sec) cols.push({ u: lerp(u0, u1, s), s, h: hh, k });
      creases.push(cols.length - 1);
    });
    creases.push(cols.length); cols.push({ u: n, s: 1, h: -2, k: locks.length - 1 });
    lay(cols.map((c) => LONG_ROWS[lod].map(([vn, rim]): Vtx => {
      // (the locks end in one curve across the back, each with a slight round of its own)
      const [u0, u1, share] = locks[c.k], xb = read(long, 'x', c.u, 6);
      const end = END - END_UP * xb * xb + 0.07 * (1.6 * Math.sin(Math.PI * c.s) - 1) - (u1 === n ? 0.2 * Math.pow(clamp((c.s - 0.7) / 0.3), 2) : 0), v = vn + (end - 6) * smooth(3.4, 6, vn), tip = vn > 5.7;
      const s = spot(c.u, v), base = read(long, 't', c.u, v), open = at9(PART_OPEN, v);
      if (c.h === -1) return { ...s, t: lerp(base * 0.5, 1, open), c: tuck, rough: 0.8 };                       // (the part's side, down to the scalp)
      if (c.h === -2) return { ...s, t: rim > 0 || tip ? 0 : -1.5, c: tuck, rough: 0.8 };                          // (the last lip, down through the short hair)
      let t = base + (c.h - 0.62) * at9(LIP, v) * share;
      if (c.k === 0) t = lerp(Math.min(base, lerp(base, 9, open)), t, Math.pow(Math.sin((clamp((c.s * (u1 - u0)) / 0.62) * Math.PI) / 2), 0.75));   // (the roll off the part)
      // (the lighter tone on the crest alone: thin lines that show in a dim bar and leave the hair black in the sun)
      const crest = c.h < 0.5 ? 0 : Math.pow((c.h - 0.5) * 2, 3) * smooth(0, 0.2, rim) * (1 - 0.7 * smooth(4.6, 6, vn));
      return { ...s, t: lerp(tip ? 0 : -1.5, Math.max(1.6, t), rim), c: c.h < 0.5 ? tuck.clone().lerp(black, c.h * 2) : black.clone().lerp(sheen, crest), rough: shine(s.n) };
    })), { flip, creases, wall });
  }

  // ---- the part: a line of scalp between the two lips, running out toward the crown
  {
    const vs = lod === 2 ? [0.02, 0.6, 1.3, 4.1] : LONG_ROWS[lod].map(([v]) => v).filter((v) => v <= 4.2);
    lay([left[0], right[0]].map((g) => vs.map((v): Vtx => ({ ...onHead(at9(g.x, v), at9(g.y, v), at9(g.z, v)), t: lod === 2 ? seam(v) : lerp(at9(g.t, v) * 0.5, 1.2, at9(PART_OPEN, v)), c: scalp.clone().lerp(black, smooth(2.2, 3.3, v)), rough: 0.8 }))));
  }
}
