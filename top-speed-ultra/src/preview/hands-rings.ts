// Luna's rings (owner, 2026-12-23: "add multiple diamond and gold rings to Lunas fingers"; 2026-12-27: "make Luna have more rings across
// her fingers like gold, diamond, etc."), our own designs, as real metal and cut stones on a finger: each is a hoop turned round the
// finger's own outline, so it touches the skin all the way round and neither sinks in nor floats, with a wall you can see the thickness
// of, claws, and stones cut in facets. Which finger wears which is data (blocky/real-hands.ts). `forge` makes one; the driving arms
// (`ring`) and the figure on foot (blocky/figure-hands.ts) each lay what it makes into their own mesh, so she wears the same ones in both.
import * as THREE from 'three';
import type { MeshBuild, SheetPoint, V3 } from '../onfoot/blocky/geo';
import type { GemCut, RingSpec } from '../onfoot/blocky/real-hands';

export interface RingBed {
  /** the ring's middle on the bone's line, the way to the fingertip, out of the finger's back (metres or any unit) */
  o: V3; d: V3; n: V3;
  /** how far the skin is from that line, evenly round the finger from its back, toward d x n (the same unit) */
  round: ArrayLike<number>;
  /** a millimetre in that unit */
  mm: number;
}
/** places round the hoop, closer together on the finger's back than in the palm; `fine` every claw and facet, or (across a room) the half that shows, in a few faces; `plain`: only the claws' tips, and small stones four-cornered */
export interface RingCut { round: number; fine: boolean; plain?: boolean }
/** at the wheel; on foot, close by; the same under an outfit that leaves the figure less room (its triangles: tests/wardrobe.mjs); on foot, across a room */
export const RING_DRIVE: RingCut = { round: 24, fine: true }, RING_NEAR: RingCut = { round: 18, fine: true }, RING_LIGHT: RingCut = { round: 12, fine: true, plain: true }, RING_ROOM: RingCut = { round: 3, fine: false };
/** what a ring is made into: a point of metal (how bright beside its own gold, how rough), a point of a stone (which of its eight tones, 8 its table; when in a turn it flashes, 0..1), a triangle facing out */
export interface RingSink { metal(p: V3, n: V3, tone: number, rough: number): number; stone(p: V3, n: V3, tone: number, flash: number): number; tri(a: number, b: number, c: number): void }

const TAU = Math.PI * 2, plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const poly = (n: number, f: (e: number) => [number, number]) => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
/** a stone's outline from above, anticlockwise: across the finger, along it; a round one of the same weight has radius 1. And where its claws are (their place in the outline) */
const CUTS: Record<GemCut, { rim: [number, number][]; claws: number[]; step?: true }> = {
  round: { rim: poly(8, (e) => [Math.cos(e), Math.sin(e)]), claws: [0.5, 1.83, 3.17, 4.5, 5.83, 7.17] },
  oval: { rim: poly(10, (e) => [0.82 * Math.cos(e), 1.2 * Math.sin(e)]), claws: [1.5, 3.5, 6.5, 8.5] },
  cushion: { rim: [[0.98, -0.5], [0.98, 0.5], [0.5, 0.98], [-0.5, 0.98], [-0.98, 0.5], [-0.98, -0.5], [-0.5, -0.98], [0.5, -0.98]], claws: [1.5, 3.5, 5.5, 7.5] },
  emerald: { rim: [[0.8, -0.86], [0.8, 0.86], [0.52, 1.16], [-0.52, 1.16], [-0.8, 0.86], [-0.8, -0.86], [-0.52, -1.16], [0.52, -1.16]], claws: [1.5, 3.5, 5.5, 7.5], step: true },
  marquise: { rim: [[0, 1.5], [-0.42, 0.94], [-0.68, 0.34], [-0.68, -0.34], [-0.42, -0.94], [0, -1.5], [0.42, -0.94], [0.68, -0.34], [0.68, 0.34], [0.42, 0.94]], claws: [0, 2.5, 5, 7.5] },
  pear: { rim: [[0, 1.45], [-0.4, 0.86], [-0.76, 0.2], [-0.84, -0.4], [-0.48, -0.9], [0, -1.02], [0.48, -0.9], [0.84, -0.4], [0.76, 0.2], [0.4, 0.86]], claws: [0, 2.5, 4.4, 5.6, 7.5] },
};
/** half a hoop's section: along the finger (half-widths), off the skin (thicknesses), how bright, how rough; `true` where it turns sharply */
type Row = [a: number, h: number, tone: number, rough: number, sharp?: boolean];

export function forge(spec: RingSpec, bed: RingBed, cut: RingCut, seed: number, to: RingSink) {
  const { mm, d } = bed, side = cross(d, bed.n), N = bed.round.length, W = (spec.wide / 2) * mm, T = spec.thick * mm, R = (spec.stone ?? 1) * mm, turn = ((spec.turn ?? 0) * Math.PI) / 180, fine = cut.fine, plain = !!cut.plain, lean = plain ? 0.2 : 0.34;
  // the hoop is stiffer than skin: the finger's outline, evened out
  const soft = Array.from({ length: N }, (_, i) => { let s = 0, t = 0; for (let k = -4; k <= 4; k++) { const w = 5 - Math.abs(k); s += w * bed.round[(i + k + N) % N]; t += w; } return Math.max(s / t, bed.round[i] - 0.12 * mm); });
  const rad = (q: number) => { const u = ((((q + turn) / TAU) % 1) + 1) % 1 * N, i = Math.floor(u) % N, f = u - Math.floor(u); return soft[i] * (1 - f) + soft[(i + 1) % N] * f; };
  // q round the finger from the ring's own top, a along the finger, h off the skin; the way out there, and the way round
  const out = (q: number): V3 => plus(plus([0, 0, 0], bed.n, Math.cos(q + turn)), side, Math.sin(q + turn)), round = (q: number): V3 => plus(plus([0, 0, 0], side, Math.cos(q + turn)), bed.n, -Math.sin(q + turn));
  const at = (q: number, a: number, h: number): V3 => plus(plus(bed.o, d, a), out(q), rad(q) + h);

  /** metal over rows of points, P[i][j] (i on the way round or along, j across): each strip across it faces its own way at a sharp row and runs smoothly into the next at the others */
  const lay = (P: V3[][], core: (i: number) => V3, rows: Row[], closed: boolean, dim: (i: number) => number = () => 1) => {
    const ni = P.length, nj = P[0].length, face = P.map((r, i) => Array.from({ length: nj - 1 }, (_, j) => { const a = P[i ? i - 1 : closed ? ni - 2 : 0], b = P[i < ni - 1 ? i + 1 : closed ? 1 : i], w = unit(cross(less(mid(b[j], b[j + 1]), mid(a[j], a[j + 1])), less(r[j + 1], r[j]))); return dot(w, less(mid(r[j], r[j + 1]), core(i))) < 0 ? plus([0, 0, 0], w, -1) : w; }));
    const id = P.map((r, i) => r.map((p, j) => { const [, , tone, rough, sharp] = rows[j], f = face[i], put = (n: V3) => to.metal(p, n, tone * dim(i), rough); if (!j) { const v = put(f[0]); return [v, v]; } if (j === nj - 1) { const v = put(f[j - 1]); return [v, v]; } if (sharp) return [put(f[j - 1]), put(f[j])]; const v = put(unit(plus(f[j - 1], f[j]))); return [v, v]; }));
    for (let j = 0; j < nj - 1; j++) for (let i = 0; i < ni - 1; i++) {
      const A = P[i][j], B = P[i + 1][j], C = P[i + 1][j + 1], D = P[i][j + 1], w = dot(cross(less(C, A), less(D, B)), face[i][j]) > 0, q = [id[i][j][1], id[i + 1][j][1], id[i + 1][j + 1][0], id[i][j + 1][0]];
      if (w) { to.tri(q[0], q[1], q[2]); to.tri(q[0], q[2], q[3]); } else { to.tri(q[0], q[2], q[1]); to.tri(q[0], q[3], q[2]); }
    }
  };
  // (a ring is lighter toward the palm; and where another finger lies against it, 1 at the most, thin and without stones: both sides of the middle two, one of the first and the last, none of the thumb)
  const [near0, near1] = [[0, 1], [1, 1], [1, 1], [1, 0], [0, 0]][spec.finger], press = (q: number) => { const s = Math.sin(q + turn); return (s > 0 ? near0 : near1) * s * s; };
  const light = (q: number): number[] => { const c = 0.5 + 0.5 * Math.cos(q); return [0.82 + 0.18 * c, (0.6 + 0.4 * c) * (1 - 0.42 * press(q))]; };
  const turns = Array.from({ length: cut.round + 1 }, (_, i) => { const s = (i / cut.round) * TAU - Math.PI; return s - lean * Math.sin(s); });
  /** a hoop of that section; `f`: how wide and thick it is at a place on the way round, and how far its middle lies along the finger and off the skin there */
  const hoop = (rows: Row[], f: (q: number) => number[] = light, qs = turns, closed = true, inner = 0.3) => {
    const at2 = (q: number, a: number, h: number) => { const [w, t, da = 0, dh = 0] = f(q); return at(q, a * W * w + da, h * T * t + dh); };
    lay(qs.map((q) => rows.map(([a, h]) => at2(q, a, h))), (i) => at2(qs[i], 0, inner), rows, closed);
  };
  const facet = (P: V3[], deep: V3, tone: number, flash: number) => { let n = unit(cross(less(P[1], P[0]), less(P[P.length - 1], P[0]))); const o = dot(n, less(P[0], deep)) > 0; if (!o) n = plus([0, 0, 0], n, -1); const v = P.map((p) => to.stone(p, n, tone, flash)); for (let k = 1; k < v.length - 1; k++) if (o) to.tri(v[0], v[k], v[k + 1]); else to.tri(v[0], v[k + 1], v[k]); };
  let stones = 0;
  /**
   * a cut stone: its girdle's middle, out of the finger, across it; its outline and size (across, along); `big`: a brilliant's kites and
   * stars and the cone under it, or one row of facets. Bright and deep facets lie side by side: that is what reads as a diamond from afar
   */
  const gem = (c: V3, up: V3, x: V3, rim: [number, number][], r: number, ry: number, big: boolean, step = false) => {
    const n = rim.length, s = seed * 11 + stones++ * 3, p = (i: number, k: number, h: number, half = 0): V3 => { const [x0, y0] = rim[i % n], [x1, y1] = rim[(i + 1) % n], u = x0 + (x1 - x0) * half, v = y0 + (y1 - y0) * half; return plus(plus(plus(c, x, u * k * r), d, v * k * ry), up, h * r); };
    const deep = plus(c, up, -3 * r), tone = (i: number) => (i * 3 + s * 5) % 8, flash = (i: number) => ((s * 7 + i) * 0.61803) % 1, all = (k: number, h: number, half = 0) => Array.from({ length: n }, (_, i) => p(i, k, h, half));
    // (its flat top shows the facets under it: rays, bright and deep by turns, each leaning a little its own way)
    const star = (k: number, h: number) => { for (let i = 0; i < n; i++) facet([p(i, k, h), p(i + 1, k, h), plus(c, up, (h - 0.07) * r)], deep, i % 2 ? [5, 1, 7, 5][(i >> 1) % 4] : [0, 8, 4, 8][(i >> 1) % 4], flash(i + 50)); };
    if (big) for (let i = 0; i < n; i++) facet([p(i, 1, 0), p(i + 1, 1, 0), plus(c, up, -0.54 * r)], plus(c, up, 0), tone(i + 1), flash(i + 40));
    if (step || !big) { const L: [number, number][] = big ? [[1, 0], [0.8, 0.26], [0.58, 0.42]] : [[1, 0], [0.58, 0.42]]; for (let t = 0; t < L.length - 1; t++) for (let i = 0; i < n; i++) facet([p(i, ...L[t]), p(i + 1, ...L[t]), p(i + 1, ...L[t + 1]), p(i, ...L[t + 1])], deep, tone(i + t * 3), flash(i + t * n)); if (big) star(...L[2]); else facet(all(...L[1]), deep, 8, flash(50)); return; }
    for (let i = 0; i < n; i++) { const j = i + n - 1; facet([p(i, 1, 0), p(i + 1, 1, 0), p(i, 0.88, 0.28, 0.5)], deep, tone(i), flash(i)); facet([p(i, 1, 0), p(i, 0.88, 0.28, 0.5), p(i, 0.56, 0.46), p(j, 0.88, 0.28, 0.5)], deep, tone(i * 2 + 1), flash(i + 9)); facet([p(i, 0.88, 0.28, 0.5), p(i + 1, 0.56, 0.46), p(i, 0.56, 0.46)], deep, tone(i + 5), flash(i + 21)); }
    star(0.56, 0.46);
  };
  const CLAW: Row[] = [[0, 0, 0.7, 0.2], [0, 0, 1.35, 0.12, true], [0, 0, 0.9, 0.2]];
  /** a stone of a cut standing on claws, its girdle `h` off the skin, at a place on the way round */
  const mount = (q: number, h: number, r: number, kind: GemCut = 'round', four = false) => {
    const { rim, step } = CUTS[kind], claws = four && kind === 'round' ? [1, 3, 5, 7] : CUTS[kind].claws, up = out(q), x = round(q), c = at(q, 0, h), n = rim.length, e = Math.max(0.26 * mm, r * 0.085);
    gem(c, up, x, rim, r, r, true, step);
    for (const k of claws) {
      // (up from the band beside the cone, out round the girdle and a little way over it)
      const i = Math.floor(k), f = k - i, a = rim[i % n], b = rim[(i + 1) % n], v = plus(plus([0, 0, 0], x, a[0] + (b[0] - a[0]) * f), d, a[1] + (b[1] - a[1]) * f), w = unit(cross(up, v)), l = Math.hypot(...v) * r, u = unit(v), foot = Math.min(0.34 * l, W * 0.9);
      lay([[foot, -0.54 * r - 0.12 * T], [l * 0.84, -0.1 * r], [l + 0.55 * e, 0.06 * r], [l * 0.86, 0.32 * r]].map(([o, z], t) => [-1, 0, 1].map((s) => plus(plus(plus(c, u, o + (s ? 0 : t === 3 ? 0 : 0.7 * e)), up, z + (s || t < 3 ? 0 : 0.7 * e)), w, s * e))).slice(plain ? 2 : 0), () => c, CLAW, false);
    }
  };
  /** a small stone sunk in the band's top, `h` its girdle: across the finger, along it */
  const set = (q: number, a: number, h: number, r: number, rim: [number, number][], ry = r) => gem(at(q, a, h), out(q), round(q), rim, r, ry, false);
  const BLOCK: [number, number][] = [[1, -1], [1, 1], [-1, 1], [-1, -1]], SIX: [number, number][] = plain ? BLOCK.map(([x, y]) => [x * 0.84, y * 0.84]) : poly(6, (e) => [Math.cos(e), Math.sin(e)]);

  if (!fine) {
    // across a room: the half of the band that shows, its stones as light and dark along it, and the main stone as a small bright point
    const gems = spec.kind === 'eternity' || spec.kind === 'baguette' || spec.kind === 'pave', P = Array.from({ length: cut.round + 1 }, (_, i) => i - cut.round / 2).map((q) => [at(q, -W, 0), at(q, 0, T * 1.05), at(q, W, 0)]);
    if (gems) for (let i = 0; i < cut.round; i++) for (const j of [0, 1]) facet([P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]], bed.o, (i + j) % 2 ? 1 : 0, 0.3 * i + 0.4 * j);
    else lay(P, () => bed.o, [[-1, 0, 0.7, 0.22], [0, 1, 1.05, 0.2, true], [1, 0, 0.7, 0.22]], false);
    if (R > 1.7 * mm && !gems) { const c = at(0, 0, T + 0.3 * R), up = out(0), x = round(0), tip = plus(c, up, 0.5 * R), p = BLOCK.map(([a, b]) => plus(plus(c, x, a * 0.8 * R), d, b * 0.8 * R)); for (let i = 0; i < 4; i++) facet([p[i], p[(i + 1) % 4], tip], plus(c, up, -3 * R), [0, 4, 8, 2][i], 0.25 * i); }
    return;
  }
  // (from the skin up one side, over and down the other: a little deeper in tone where it meets the skin, so the wall reads, and a bright line where the top turns)
  const slim: Row[] = [[-1, -0.3, 0.45, 0.28], [-0.96, 0.6, 0.95, 0.18], [0, 1, 1.15, 0.13], [0.96, 0.6, 0.95, 0.18], [1, -0.3, 0.45, 0.28]];
  const channel: Row[] = [[-1, -0.3, 0.45, 0.28], [-1, 0.78, 1.1, 0.16, true], [-0.8, 0.78, 1.25, 0.14, true], [0.8, 0.78, 1.25, 0.14, true], [1, 0.78, 1.1, 0.16, true], [1, -0.3, 0.45, 0.28]];
  const wall: Row[] = [[-1, -0.3, 0.45, 0.28], [-1, 0.76, 1.2, 0.14, true], [1, 0.76, 1.2, 0.14, true], [1, -0.3, 0.45, 0.28]];
  /** how many of a size stand shoulder to shoulder over the back of the finger and down both sides of it, and the step between them */
  const along = (size: number, h: number, reach: number) => { const s = size / (rad(0) + h), n = Math.floor(reach / s); return Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * s).filter((q) => press(q) < 0.72); };
  switch (spec.kind) {
    case 'flat': hoop([[-1, -0.3, 0.45, 0.28], [-1, 0.72, 0.9, 0.18, true], [-0.72, 1, 1.35, 0.12, true], [0.72, 1, 1, 0.13, true], [1, 0.72, 0.8, 0.18, true], [1, -0.3, 0.45, 0.28]]); break;
    case 'dome': hoop([[-1, -0.3, 0.4, 0.28], [-0.98, 0.3, 0.75, 0.2], [-0.62, 0.84, 1.2, 0.13], [0, 1.04, 1.1, 0.1], [0.62, 0.84, 0.95, 0.13], [0.98, 0.3, 0.65, 0.2], [1, -0.3, 0.4, 0.28]]); break;
    case 'knife': hoop([[-1, -0.3, 0.45, 0.28], [-1, 0.25, 0.9, 0.18, true], [0, 1.15, 1.4, 0.12, true], [1, 0.25, 0.75, 0.18, true], [1, -0.3, 0.45, 0.28]]); break;
    case 'twist': {
      // two cords laid round each other (their undersides, against the skin, are left out)
      const n = Math.round(cut.round * 1.5), qs = Array.from({ length: n + 1 }, (_, i) => (i / n) * TAU - Math.PI), rows: Row[] = [-1.3, -0.5, 0.5, 1.3].map((e): Row => [Math.sin(e) * 0.56, 0.42 + Math.cos(e) * 0.54, 0.5 + 0.9 * Math.cos(e) ** 2, 0.15]);
      for (const s of [0, Math.PI]) hoop(rows, (q) => { const [w, t] = light(q); return [w, t, Math.sin(q * 5 + s) * W * 0.44 * w, Math.cos(q * 5 + s) * T * 0.24 * t]; }, qs, true, 0.42);
      break;
    }
    case 'bead': {
      // beads of gold, shoulder to shoulder
      const m = 12, n = m * (plain ? 2 : 4); hoop([[-1, -0.2, 0.5, 0.25], [-0.74, 0.66, 1, 0.14], [0, 1.1, 1.35, 0.1], [0.74, 0.66, 0.9, 0.14], [1, -0.2, 0.5, 0.25]], (q) => { const [w, t] = light(q), b = Math.abs(Math.cos((q * m) / 2)); return [w * (0.5 + 0.5 * b), t * (0.36 + 0.64 * b)]; }, Array.from({ length: n + 1 }, (_, i) => (i / n) * TAU - Math.PI));
      break;
    }
    case 'wrap': {
      // one slim wire twice round the finger, its two ends passing each other on top, a stone on the one that comes last
      const n = Math.round(cut.round * 1.8), span = TAU * 1.94, qs = Array.from({ length: n + 1 }, (_, i) => (i / n - 0.5) * span), k = 0.42;
      hoop([[-k, 0, 0.5, 0.25], [-k * 0.86, 0.72, 1.05, 0.15], [k * 0.86, 0.72, 1.2, 0.13], [k, 0, 0.5, 0.25]], (q) => { const e = 1 - 0.5 * Math.max(0, Math.abs(q) / (span / 2) - 0.8) / 0.2; return [e, (0.75 + 0.25 * e) * (1 - 0.42 * press(q)), (q / (span / 2)) * W * 0.58]; }, qs, false);
      for (const s of [-1, 1]) set((s * span) / 2, s * W * 0.58, T * 0.72, R, SIX);
      break;
    }
    case 'signet': {
      // its shoulders widen into a flat oval face; on it a crescent moon, set in stones
      const shoulder = (q: number) => { const [w, t] = light(q), b = Math.max(0, Math.cos(q)) ** 3; return [w * (1 + 0.55 * b), t * (1 + 0.1 * b)]; }; hoop(slim, shoulder);
      const up = out(0), x = round(0), h = T * 1.5, c = at(0, 0, h), oval = poly(plain ? 12 : 16, (e) => [Math.cos(e), Math.sin(e)]), p = (e: [number, number], k: number, z: number) => plus(plus(plus(c, x, e[0] * k * R * 1.04), d, e[1] * k * R * 1.16), up, z), rows: [number, number, number, boolean?][] = [[0.72, -h * 0.72, 0.5], [1, -0.16 * R, 0.8], [1, 0, 1.3, true], [0.86, 0.09 * R, 1.35, true], [0.8, 0.03 * R, 0.55, true]];
      lay([...oval, oval[0]].map((e) => rows.map(([k, z]) => p(e, k, z))), () => plus(c, up, -h * 0.5), rows.map(([, , t, s]): Row => [0, 0, t, 0.13, s]), true);
      const deep = plus(c, up, -h), v = oval.map((e) => to.metal(p(e, 0.8, 0.03 * R), up, 1.05, 0.2)); for (let i = 1; i < v.length - 1; i++) to.tri(v[0], v[i], v[i + 1]);
      // (inside one circle and outside another, so it is full in the middle; it opens toward the fingertip. A ridge runs along it: each stone has two faces)
      const m = 9, C = Math.cos(0.75), S = Math.sin(0.75), arc = (r: number, o: number, horn: number) => Array.from({ length: m + 1 }, (_, i): [number, number] => { const e = horn + (TAU - 2 * horn) * (i / m), u = o + r * Math.cos(e), v = r * Math.sin(e); return [u * C - v * S, u * S + v * C]; });
      const outer = arc(0.66, 0.1, 0.9017), inner = arc(0.52, 0.46, 1.4757), moon = outer.map((o, i) => [p(o, 1, 0.08 * R), p([(o[0] + inner[i][0]) / 2, (o[1] + inner[i][1]) / 2], 1, 0.17 * R), p(inner[i], 1, 0.08 * R)]);
      for (let i = 0; i < m; i++) for (const j of [0, 1]) facet([moon[i][j], moon[i + 1][j], moon[i + 1][j + 1], moon[i][j + 1]], deep, [[0, 4, 2, 0, 8, 4, 0, 2, 4], [5, 2, 0, 4, 5, 0, 2, 4, 5]][j][i], (0.13 * i + 0.41 * j) % 1);
      break;
    }
    case 'solitaire': hoop(slim, (q) => { const [w, t] = light(q); return [w * (1 - 0.2 * Math.max(0, Math.cos(q)) ** 6), t]; }); mount(0, T * 0.86 + R * 0.52, R, spec.cut); break;
    case 'halo': {
      // a stone in a ring of small ones, on a rim of gold
      hoop(slim); const h = T * 0.9 + R * 0.58, up = out(0), x = round(0), c = at(0, 0, h), m = 10, k = 1.3, p = (e: number, r: number, z: number) => plus(plus(plus(c, x, Math.cos(e) * r * R), d, Math.sin(e) * r * R), up, z * R);
      const rows: [number, number, number][] = [[0.5, -0.55, 0.5], [k + 0.32, -0.16, 0.9], [k + 0.36, 0, 1.3], [0.86, 0.06, 1]]; lay(Array.from({ length: m + 1 }, (_, i) => rows.map(([r, z]) => p((i / m) * TAU, r, z))), () => plus(c, up, -0.3 * R), rows.map(([, , t], j): Row => [0, 0, t, 0.14, j === 2]), true);
      for (let i = 0; i < m; i++) gem(p(((i + 0.5) / m) * TAU, k - 0.02, 0.02), up, x, SIX, R * 0.38, R * 0.38, false); mount(0, h + R * 0.12, R, spec.cut);
      break;
    }
    case 'trio': { hoop(slim); const r1 = R * 0.74, g = ((R + r1) * 1.03) / (rad(0) + T + R * 0.4); mount(0, T * 0.86 + R * 0.5, R, spec.cut, true); for (const s of [-1, 1]) mount(s * g, T * 0.86 + r1 * 0.5, r1, spec.cut, true); break; }
    case 'spaced': {
      // stones set apart along a slim band, each in its own cup
      hoop(slim); for (const q of along(R * 3, T, 1.5)) { const up = out(q), x = round(q), c = at(q, 0, T * 0.95 + R * 0.15), m = 6, rows: [number, number, number][] = [[0.7, -0.5, 0.5], [1.2, 0.02, 1.25], [0.94, 0.12, 0.9]]; lay(Array.from({ length: m + 1 }, (_, i) => rows.map(([r, z]) => plus(plus(plus(c, x, Math.cos((i / m) * TAU) * r * R), d, Math.sin((i / m) * TAU) * r * R), up, z * R))), () => plus(c, up, -R), rows.map(([, , t], j): Row => [0, 0, t, 0.15, j === 1]), true); set(q, 0, T * 0.95 + R * 0.2, R * 0.96, SIX); }
      break;
    }
    case 'eternity': hoop(W < 1.6 * mm ? wall : channel); for (const q of along(R * 2.04, T, 2.05)) set(q, 0, T * 0.74, R, R < 1.5 * mm ? SIX : CUTS.round.rim); break;
    case 'baguette': hoop(W < 1.6 * mm ? wall : channel); for (const q of along(R * 2.1, T, 2.05)) set(q, 0, T * 0.74, R * 0.96, BLOCK, W * 0.84); break;
    case 'pave': {
      // a rounded band covered in small stones, row beside row
      const rows: Row[] = [[-1, -0.3, 0.45, 0.28], [-1, 0.5, 1.2, 0.15, true], [-0.86, 0.58, 0.8, 0.2, true], [0, 0.86, 0.6, 0.3], [0.86, 0.58, 0.8, 0.2, true], [1, 0.5, 1.2, 0.15, true], [1, -0.3, 0.45, 0.28]]; hoop(rows);
      const n = 3, r = (W * 0.86) / n, high = (a: number) => T * (0.88 - 0.28 * (a / (W * 0.86)) ** 2);
      for (let k = 0; k < n; k++) for (const q of along(r * 2.1, T, 2)) {
        const o = q + (k % 2 ? r / (rad(0) + T) : 0), e = r / (rad(0) + T), a = (k - (n - 1) / 2) * 2 * r, P = [[o - e, a - r], [o + e, a - r], [o + e, a + r], [o - e, a + r]].map(([u, v]) => at(u, v, high(v))), top = at(o, a, high(a) + r * 0.62), deep = at(o, a, -2 * r), s = seed * 11 + stones++ * 3;
        for (let i = 0; i < 4; i++) facet([P[i], P[(i + 1) % 4], top], deep, (i * 3 + s * 5) % 8, ((s * 7 + i) * 0.61803) % 1);
      }
      break;
    }
  }
}

/** a stone's eight tones on the driving arms, bright and deep side by side, all cool but for one warm flash, and the light on a small one's flat top */
const FIRE = [[2.3, 2.4, 2.55], [0.42, 0.5, 0.68], [1.35, 1.46, 1.66], [0.17, 0.22, 0.35], [1.8, 1.88, 2], [0.62, 0.8, 1.1], [1.3, 1.14, 0.9], [0.27, 0.34, 0.5], [1.45, 1.55, 1.75]];
/** adds the ring to M on `bone`; its vertices are the ones from M.verts before the call to M.verts after it. (`aLod.y`, for arms.ts: Luna's gold 1.2, her stones 3 and over, the fraction a facet's own phase) */
export function ring(M: MeshBuild, bone: number, spec: RingSpec, bed: RingBed, cut: RingCut, seed = 0) {
  if (spec.kind === 'band') return plain(M, bone, spec, bed);
  const g = new THREE.Color(spec.metal).multiplyScalar(1.5), put = (p: V3, n: V3, r: number, gr: number, b: number, rough: number, m: number) => { M.pos.push(...p); M.nrm.push(...n); M.col.push(r, gr, b); M.uv.push(M.whiteUV[0], M.whiteUV[1]); M.lod.push(rough, m); M.bone.push(bone); return M.verts - 1; };
  forge(spec, bed, cut, seed, { metal: (p, n, t, rough) => put(p, n, g.r * t ** 0.8, g.g * t, g.b * t ** 1.3, rough, 1.2), stone: (p, n, t, f) => { const c = FIRE[t]; return put(p, n, c[0], c[1], c[2], 0.07, 3 + (((f % 1) + 1) % 1) * 0.98); }, tri: (a, b, c) => { M.idx.push(a, b, c); } });
}
/** the plain gold band others wear: 28 places round, a slim domed section (as it always was, to the last number) */
function plain(M: MeshBuild, bone: number, spec: RingSpec, bed: RingBed) {
  const { mm } = bed, side: V3 = [bed.d[1] * bed.n[2] - bed.d[2] * bed.n[1], bed.d[2] * bed.n[0] - bed.d[0] * bed.n[2], bed.d[0] * bed.n[1] - bed.d[1] * bed.n[0]], N = bed.round.length, W = (spec.wide / 2) * mm, T = spec.thick * mm, n = 28;
  const soft = Array.from({ length: N }, (_, i) => { let s = 0, t = 0; for (let k = -4; k <= 4; k++) { const w = 5 - Math.abs(k); s += w * bed.round[(i + k + N) % N]; t += w; } return Math.max(s / t, bed.round[i] - 0.12 * mm); });
  const rad = (q: number) => { const u = (((q / (Math.PI * 2)) % 1) + 1) % 1 * N, i = Math.floor(u) % N, f = u - Math.floor(u); return soft[i] * (1 - f) + soft[(i + 1) % N] * f; };
  const at = (q: number, a: number, h: number): V3 => { const r = rad(q) + h, c = Math.cos(q) * r, s = Math.sin(q) * r; return [0, 1, 2].map((k) => bed.o[k] + bed.d[k] * a + bed.n[k] * c + side[k] * s) as V3; };
  const gold = new THREE.Color(spec.metal).multiplyScalar(1.5), rows = [[-1, -0.35, 0.4, 0.3], [-1, 0.45, 0.75, 0.2], [-0.8, 0.82, 1.1, 0.16], [-0.3, 1, 0.95, 0.14], [0.3, 1, 0.95, 0.14], [0.8, 0.82, 1.1, 0.16], [1, 0.45, 0.75, 0.2], [1, -0.35, 0.4, 0.3]];
  const P = rows.map(([a, h, f, r]) => Array.from({ length: n + 1 }, (_, i): SheetPoint => { const q = ((i % n) / n) * Math.PI * 2; return { p: at(q, a * W + 0, h * T + 0), c: gold.clone().multiplyScalar(f), rough: r, m: 0.92 }; }));
  // (the way out, whichever hand and frame it is)
  const m = Math.floor(P.length / 2) - 1, a = P[m][0].p, b = P[m + 1][0].p, c = P[m][1].p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], o = bed.n;
  M.sheet(bone, P, { flip: w[0] * o[0] + w[1] * o[1] + w[2] * o[2] < 0 });
}
