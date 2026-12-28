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
  /** where a finger runs wide into the palm at its root: how much further out the skin is there for each unit nearer the palm, at the same places round it. The band lies on it with both its edges (none: a straight hoop) */
  flare?: ArrayLike<number>;
}
/** places round the hoop, closer together on the finger's back than in the palm (`high`: round a slim one past the middle joint); `fine` every claw and facet, or (across a room) the half that shows, in a few faces; `plain`: only the claws' tips, small stones four-cornered, and a band's section in three faces */
export interface RingCut { round: number; high?: number; fine: boolean; plain?: boolean }
/** at the wheel; on foot, close by; the same under an outfit that leaves the figure less room (its triangles: tests/wardrobe.mjs); on foot, across a room */
export const RING_DRIVE: RingCut = { round: 20, high: 16, fine: true }, RING_NEAR: RingCut = { round: 16, high: 12, fine: true }, RING_LIGHT: RingCut = { round: 12, high: 10, fine: true, plain: true }, RING_ROOM: RingCut = { round: 3, fine: false };
/** what a ring is made into: a point of metal (how bright beside its own gold, how rough), a point of a stone (which of its eight tones, 8 its table; when in a turn it flashes, 0..1), a triangle facing out */
export interface RingSink { metal(p: V3, n: V3, tone: number, rough: number): number; stone(p: V3, n: V3, tone: number, flash: number): number; /** the night-blue face of the moon signet (plain metal where there is none) */ enamel?(p: V3, n: V3): number; tri(a: number, b: number, c: number): void }

const TAU = Math.PI * 2, plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const poly = (n: number, f: (e: number) => [number, number]) => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
/** a stone's outline from above, anticlockwise: across the finger, along it; a round one of the same weight has radius 1. And where its claws are (their place in the outline) */
const CUTS: Record<GemCut, { rim: [number, number][]; claws: number[]; step?: true }> = {
  round: { rim: poly(8, (e) => [Math.cos(e), Math.sin(e)]), claws: [1, 3, 5, 7] },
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
  const read = (R: ArrayLike<number>, q: number) => { const u = ((((q + turn) / TAU) % 1) + 1) % 1 * N, i = Math.floor(u) % N, f = u - Math.floor(u); return R[i] * (1 - f) + R[(i + 1) % N] * f; }, rad = (q: number) => read(soft, q), flare = bed.flare;
  // q round the finger from the ring's own top, a along the finger, h off the skin; the way out there, and the way round
  const out = (q: number): V3 => plus(plus([0, 0, 0], bed.n, Math.cos(q + turn)), side, Math.sin(q + turn)), round = (q: number): V3 => plus(plus([0, 0, 0], side, Math.cos(q + turn)), bed.n, -Math.sin(q + turn));
  const at = (q: number, a: number, h: number): V3 => plus(plus(bed.o, d, a), out(q), rad(q) + h - (flare ? a * read(flare, q) : 0));
  /** the way the band faces there (a finger is not round: beside its back that is not straight out of the bone), so a stone lies flat on it */
  const face = (q: number): V3 => { const k = (rad(q + 0.12) - rad(q - 0.12)) / 0.24; return unit(plus(plus([0, 0, 0], out(q), rad(q)), round(q), -k)); }, across = (q: number): V3 => cross(d, face(q));

  /** metal over rows of points, P[i][j] (i on the way round or along, j across): each strip across it faces its own way at a sharp row and runs smoothly into the next at the others */
  const lay = (P: V3[][], core: (i: number) => V3, rows: Row[], closed: boolean, dim: (i: number) => number = () => 1) => {
    const ni = P.length, nj = P[0].length, face = P.map((r, i) => Array.from({ length: nj - 1 }, (_, j) => { const a = P[i ? i - 1 : closed ? ni - 2 : 0], b = P[i < ni - 1 ? i + 1 : closed ? 1 : i], w = unit(cross(less(mid(b[j], b[j + 1]), mid(a[j], a[j + 1])), less(r[j + 1], r[j]))); return dot(w, less(mid(r[j], r[j + 1]), core(i))) < 0 ? plus([0, 0, 0], w, -1) : w; }));
    const id = P.map((r, i) => r.map((p, j) => { const [, , tone, rough, sharp] = rows[j], f = face[i], put = (n: V3) => to.metal(p, n, tone * dim(i), rough); if (!j) { const v = put(f[0]); return [v, v]; } if (j === nj - 1) { const v = put(f[j - 1]); return [v, v]; } if (sharp) return [put(f[j - 1]), put(f[j])]; const v = put(unit(plus(f[j - 1], f[j]))); return [v, v]; }));
    for (let j = 0; j < nj - 1; j++) for (let i = 0; i < ni - 1; i++) {
      const A = P[i][j], B = P[i + 1][j], C = P[i + 1][j + 1], D = P[i][j + 1], w = dot(cross(less(C, A), less(D, B)), face[i][j]) > 0, q = [id[i][j][1], id[i + 1][j][1], id[i + 1][j + 1][0], id[i][j + 1][0]];
      if (w) { to.tri(q[0], q[1], q[2]); to.tri(q[0], q[2], q[3]); } else { to.tri(q[0], q[2], q[1]); to.tri(q[0], q[3], q[2]); }
    }
  };
  // (a ring is lighter toward the palm; and where another finger lies against it, 1 at the most, thin and without stones: both sides of the middle two, one of the first and the last, none of the thumb.
  // Past the middle joint fingers bent round a wheel lie apart, and that side is what the driver sees: half as much there, and the stones go on)
  const [near0, near1] = [[0, 1], [1, 1], [1, 1], [1, 0], [0, 0]][spec.finger], high = spec.joint ? 0.5 : 1, press = (q: number) => { const s = Math.sin(q + turn); return (s > 0 ? near0 : near1) * high * s * s; };
  const light = (q: number): number[] => { const c = spec.joint ? 0.72 + 0.28 * Math.cos(q) : 0.5 + 0.5 * Math.cos(q); return [0.82 + 0.18 * c, (0.6 + 0.4 * c) * (1 - 0.42 * press(q))]; };
  const m0 = spec.joint ? cut.high ?? cut.round : cut.round, turns = Array.from({ length: m0 + 1 }, (_, i) => { const s = (i / m0) * TAU - Math.PI; return s - lean * Math.sin(s); });
  /** a hoop of that section; `f`: how wide and thick it is at a place on the way round, and how far its middle lies along the finger and off the skin there */
  const hoop = (rows: Row[], f: (q: number) => number[] = light, qs = turns, closed = true, inner = 0.3) => {
    const at2 = (q: number, a: number, h: number) => { const [w, t, da = 0, dh = 0] = f(q); return at(q, a * W * w + da, h * T * t + dh); };
    lay(qs.map((q) => rows.map(([a, h]) => at2(q, a, h))), (i) => at2(qs[i], 0, inner), rows, closed);
  };
  const facet = (P: V3[], deep: V3, tone: number, flash: number) => { let n = unit(cross(less(P[1], P[0]), less(P[P.length - 1], P[0]))); const o = dot(n, less(P[0], deep)) > 0; if (!o) n = plus([0, 0, 0], n, -1); const v = P.map((p) => to.stone(p, n, tone, flash)); for (let k = 1; k < v.length - 1; k++) if (o) to.tri(v[0], v[k], v[k + 1]); else to.tri(v[0], v[k + 1], v[k]); };
  let stones = 0;
  /**
   * a cut stone: its girdle's middle, out of the finger, across it; its outline and size (across, along); `big`: a brilliant's kites and
   * stars, or one row of facets. Bright and deep facets lie side by side: that is what reads as a diamond from afar; on one too small for
   * that (three pixels of a phone) they were only noise, so its facets are nearer to each other and its flat top is the bright spot
   */
  const gem = (c: V3, up: V3, x: V3, rim: [number, number][], r: number, ry: number, big: boolean, step = false, y = d) => {
    const n = rim.length, s = seed * 11 + stones++ * 3, p = (i: number, k: number, h: number, half = 0): V3 => { const [x0, y0] = rim[i % n], [x1, y1] = rim[(i + 1) % n], u = x0 + (x1 - x0) * half, v = y0 + (y1 - y0) * half; return plus(plus(plus(c, x, u * k * r), y, v * k * ry), up, h * r); };
    const deep = plus(c, up, -3 * r), calm = !big && r < 2.3 * mm, tone = (i: number) => (calm ? [2, 5, 8, 2, 6, 8, 5, 2][(i * 3 + s * 5) % 8] : (i * 3 + s * 5) % 8), flash = (i: number) => ((s * 7 + i) * 0.61803) % 1, all = (k: number, h: number, half = 0) => Array.from({ length: n }, (_, i) => p(i, k, h, half));
    // (its flat top shows the facets under it: rays, bright and deep by turns, each leaning a little its own way)
    const star = (k: number, h: number) => { for (let i = 0; i < n; i++) facet([p(i, k, h), p(i + 1, k, h), plus(c, up, (h - 0.07) * r)], deep, i % 2 ? [5, 1, 7, 5][(i >> 1) % 4] : [0, 8, 4, 8][(i >> 1) % 4], flash(i + 50)); };
    if (step || !big) { const L: [number, number][] = big ? [[1, 0], [0.8, 0.26], [0.58, 0.42]] : [[1, 0], [0.58, 0.42]]; for (let t = 0; t < L.length - 1; t++) for (let i = 0; i < n; i++) facet([p(i, ...L[t]), p(i + 1, ...L[t]), p(i + 1, ...L[t + 1]), p(i, ...L[t + 1])], deep, tone(i + t * 3), flash(i + t * n)); if (big) star(...L[2]); else facet(all(...L[1]), deep, calm ? 0 : 8, flash(50)); return; }
    for (let i = 0; i < n; i++) { const j = i + n - 1; facet([p(i, 1, 0), p(i + 1, 1, 0), p(i, 0.88, 0.28, 0.5)], deep, tone(i), flash(i)); facet([p(i, 1, 0), p(i, 0.88, 0.28, 0.5), p(i, 0.56, 0.46), p(j, 0.88, 0.28, 0.5)], deep, tone(i * 2 + 1), flash(i + 9)); facet([p(i, 0.88, 0.28, 0.5), p(i + 1, 0.56, 0.46), p(i, 0.56, 0.46)], deep, tone(i + 5), flash(i + 21)); }
    star(0.56, 0.46);
  };
  const CLAW: Row[] = [[0, 0, 0.7, 0.2], [0, 0, 1.35, 0.12, true], [0, 0, 0.9, 0.2]];
  /** a stone of a cut in a cup of gold that stands in the band (nothing of it hangs in the air, from whichever side the light comes), its girdle `h` off the skin, at a place on the way round; four claws reach over its edge */
  const mount = (q: number, h: number, r: number, kind: GemCut = 'round', cupped = true, clawed = true) => {
    const { rim, step, claws } = CUTS[kind], up = out(q), x = round(q), c = at(q, 0, h), n = rim.length, e = Math.max(0.3 * mm, r * 0.09), on = (i: number, k: number, z: number) => plus(plus(plus(c, x, rim[i % n][0] * k * r), d, rim[i % n][1] * k * r), up, z);
    gem(c, up, x, rim, r, r, true, step);
    const cup = ([[0.5, -h + 0.25 * T, 0.5, 0.25], [0.94, -0.14 * r, 0.95, 0.16], [1.07, 0.02 * r, 1.4, 0.12, true], [0.98, 0.07 * r, 0.9, 0.16]] as Row[]).slice(0, plain ? 3 : 4); if (cupped) lay(Array.from({ length: n + 1 }, (_, i) => cup.map(([k, z]) => on(i, k, z))), () => plus(c, up, -0.4 * r), cup, true);
    if (clawed) for (const k of claws) {
      // (from the cup's edge out round the girdle and a little way over it)
      const i = Math.floor(k), f = k - i, a = rim[i % n], b = rim[(i + 1) % n], v = plus(plus([0, 0, 0], x, a[0] + (b[0] - a[0]) * f), d, a[1] + (b[1] - a[1]) * f), w = unit(cross(up, v)), l = Math.hypot(...v) * r, u = unit(v);
      lay([[l + 0.35 * e, -0.1 * r], [l + 0.6 * e, 0.12 * r], [l * 0.84, 0.36 * r]].map(([o, z], t) => [-1, 0, 1].map((s) => plus(plus(plus(c, u, o + (s ? 0 : t === 2 ? 0 : 0.7 * e)), up, z + (s || t < 2 ? 0 : 0.7 * e)), w, s * e))).slice(plain ? 1 : 0), () => c, CLAW, false);
    }
  };
  /** a small stone sunk in the band's top where that is on the way round: as thin and as narrow there as the band is, and lying as it lies */
  const set = (q: number, r: number, rim: [number, number][], ry = r) => { const [w, t] = light(q); gem(at(q, 0, T * 0.74 * t), face(q), across(q), rim, r * w, ry * w, false); };
  const BLOCK: [number, number][] = [[1, -1], [1, 1], [-1, 1], [-1, -1]], SIX: [number, number][] = plain ? BLOCK.map(([x, y]) => [x * 0.84, y * 0.84]) : poly(6, (e) => [Math.cos(e), Math.sin(e)]);

  if (!fine) {
    // across a room: the half of the band that shows, its stones as light and dark along it, and the main stone as a small bright point
    const gems = spec.kind === 'eternity' || spec.kind === 'baguette', P = Array.from({ length: cut.round + 1 }, (_, i) => i - cut.round / 2).map((q) => [at(q, -W, 0), at(q, 0, T * 1.05), at(q, W, 0)]);
    if (gems) for (let i = 0; i < cut.round; i++) for (const j of [0, 1]) facet([P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]], bed.o, (i + j) % 2 ? 1 : 0, 0.3 * i + 0.4 * j);
    else lay(P, () => bed.o, [[-1, 0, 0.7, 0.22], [0, 1, 1.05, 0.2, true], [1, 0, 0.7, 0.22]], false);
    if (R > 1.7 * mm && !gems) { const c = at(0, 0, T + 0.3 * R), up = out(0), x = round(0), tip = plus(c, up, 0.5 * R), p = BLOCK.map(([a, b]) => plus(plus(c, x, a * 0.8 * R), d, b * 0.8 * R)); for (let i = 0; i < 4; i++) facet([p[i], p[(i + 1) % 4], tip], plus(c, up, -3 * R), [0, 4, 8, 2][i], 0.25 * i); }
    return;
  }
  // (from the skin up one side, over and down the other: a little deeper in tone where it meets the skin, so the wall reads, and a bright line where the top turns)
  const wall: Row[] = [[-1, -0.3, 0.45, 0.28], [-1, 0.76, 1.2, 0.14, true], [1, 0.76, 1.2, 0.14, true], [1, -0.3, 0.45, 0.28]], soft3: Row[] = [[-1, -0.3, 0.42, 0.28], [-0.78, 0.82, 1.15, 0.14], [0.78, 0.82, 1, 0.14], [1, -0.3, 0.42, 0.28]];
  const slim: Row[] = plain ? soft3 : [[-1, -0.3, 0.45, 0.28], [-0.96, 0.6, 0.95, 0.18], [0, 1, 1.15, 0.13], [0.96, 0.6, 0.95, 0.18], [1, -0.3, 0.45, 0.28]];
  // (a band for stones: a wall of gold on each side of them where it is wide enough)
  const channel: Row[] = plain || W < 1.7 * mm ? wall : [[-1, -0.3, 0.45, 0.28], [-1, 0.78, 1.1, 0.16, true], [-0.8, 0.78, 1.25, 0.14, true], [0.8, 0.78, 1.25, 0.14, true], [1, 0.78, 1.1, 0.16, true], [1, -0.3, 0.45, 0.28]];
  /** how many of a size stand shoulder to shoulder over the back of the finger and down both sides of it, and the step between them */
  const along = (size: number, h: number) => { const s = size / (rad(0) + h), n = Math.floor((spec.joint ? 1.75 : 2.05) / s); return Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * s).filter((q) => press(q) < 0.72); };
  switch (spec.kind) {
    case 'flat': hoop(plain ? wall : [[-1, -0.3, 0.45, 0.28], [-1, 0.72, 0.9, 0.18, true], [-0.72, 1, 1.35, 0.12, true], [0.72, 1, 1, 0.13, true], [1, 0.72, 0.8, 0.18, true], [1, -0.3, 0.45, 0.28]]); break;
    case 'dome': hoop(plain ? soft3 : [[-1, -0.3, 0.4, 0.28], [-0.98, 0.3, 0.75, 0.2], [-0.62, 0.84, 1.2, 0.13], [0, 1.04, 1.1, 0.1], [0.62, 0.84, 0.95, 0.13], [0.98, 0.3, 0.65, 0.2], [1, -0.3, 0.4, 0.28]]); break;
    case 'knife': hoop([[-1, -0.3, 0.45, 0.28], [-1, 0.25, 0.9, 0.18, true], [0, 1.15, 1.4, 0.12, true], [1, 0.25, 0.75, 0.18, true], [1, -0.3, 0.45, 0.28]]); break;
    case 'twist': {
      // two cords laid round each other, on a slim band that closes them against the skin
      const n = Math.round(m0 * 1.25), qs = Array.from({ length: n + 1 }, (_, i) => (i / n) * TAU - Math.PI), rows: Row[] = [-1.3, -0.45, 0.45, 1.3].map((e): Row => [Math.sin(e) * 0.56, 0.42 + Math.cos(e) * 0.54, 0.5 + 0.9 * Math.cos(e) ** 2, 0.15]);
      hoop([[-0.92, -0.3, 0.35, 0.3], [0, 0.62, 0.55, 0.25], [0.92, -0.3, 0.35, 0.3]]);
      for (const s of [0, Math.PI]) hoop(rows, (q) => { const [w, t] = light(q); return [w, t, Math.sin(q * 5 + s) * W * 0.44 * w, Math.cos(q * 5 + s) * T * 0.24 * t]; }, qs, true, 0.42);
      break;
    }
    case 'bead': {
      // beads of gold, shoulder to shoulder
      const m = 11, n = m * (plain ? 2 : 3); hoop([[-1, -0.3, 0.5, 0.25], [-0.74, 0.66, 1, 0.14], [0, 1.1, 1.35, 0.1], [0.74, 0.66, 0.9, 0.14], [1, -0.3, 0.5, 0.25]], (q) => { const [w, t] = light(q), b = Math.abs(Math.cos((q * m) / 2)); return [w * (0.5 + 0.5 * b), t * (0.36 + 0.64 * b)]; }, Array.from({ length: n + 1 }, (_, i) => (i / n) * TAU - Math.PI));
      break;
    }
    case 'signet': {
      // its shoulders widen into an oval face, rimmed in gold; in it, night-blue enamel, and on that a crescent moon set in stones
      const shoulder = (q: number) => { const [w, t] = light(q), b = Math.max(0, Math.cos(q)) ** 3; return [w * (1 + 0.55 * b), t * (1 + 0.1 * b)]; }; hoop(slim, shoulder);
      const up = out(0), x = round(0), h = T * 1.35, c = at(0, 0, h), oval = poly(plain ? 12 : 16, (e) => [Math.cos(e), Math.sin(e)]), p = (e: [number, number], k: number, z: number) => plus(plus(plus(c, x, e[0] * k * R * 1.04), d, e[1] * k * R * 1.16), up, z), rows: [number, number, number, boolean?][] = [[0.72, -h * 0.75, 0.5], [1, -0.16 * R, 0.8], [1.02, 0.02 * R, 1.35, true], [0.86, 0.07 * R, 1.3, true], [0.83, 0.03 * R, 0.8, true]];
      lay([...oval, oval[0]].map((e) => rows.map(([k, z]) => p(e, k, z))), () => plus(c, up, -h * 0.5), rows.map(([, , t, s]): Row => [0, 0, t, 0.13, s]), true);
      const deep = plus(c, up, -h), v = oval.map((e) => { const o = p(e, 0.84, 0.035 * R); return to.enamel?.(o, up) ?? to.metal(o, up, 0.5, 0.2); }); for (let i = 1; i < v.length - 1; i++) to.tri(v[0], v[i], v[i + 1]);
      // (inside one circle and outside another, so it is full in the middle; it opens toward the fingertip. A ridge runs along it: each stone has two faces, the inner one the brighter)
      const m = 8, C = Math.cos(0.75), S = Math.sin(0.75), arc = (r: number, o: number, horn: number) => Array.from({ length: m + 1 }, (_, i): [number, number] => { const e = horn + (TAU - 2 * horn) * (i / m), u = o + r * Math.cos(e), v = r * Math.sin(e); return [u * C - v * S, u * S + v * C]; });
      const outer = arc(0.7, 0.08, 0.9017), inner = arc(0.5, 0.5, 1.4757), moon = outer.map((o, i) => [p(o, 1, 0.09 * R), p([(o[0] + inner[i][0]) / 2, (o[1] + inner[i][1]) / 2], 1, 0.2 * R), p(inner[i], 1, 0.09 * R)]);
      for (let i = 0; i < m; i++) for (const j of [0, 1]) facet([moon[i][j], moon[i + 1][j], moon[i + 1][j + 1], moon[i][j + 1]], deep, [[2, 4, 8, 4, 2, 4, 8, 4], [0, 0, 4, 0, 0, 4, 0, 0]][j][i], (0.13 * i + 0.41 * j) % 1);
      break;
    }
    case 'solitaire': hoop(slim, (q) => { const [w, t] = light(q); return [w * (1 - 0.2 * Math.max(0, Math.cos(q)) ** 6), t]; }); mount(0, T * 0.84 + R * 0.38, R, spec.cut); break;
    case 'halo': {
      // a stone in a ring of small ones, on a rim of gold
      hoop(slim); const h = T * 0.88 + R * 0.4, up = out(0), x = round(0), c = at(0, 0, h), m = plain ? 8 : 10, k = 1.3, p = (e: number, r: number, z: number) => plus(plus(plus(c, x, Math.cos(e) * r * R), d, Math.sin(e) * r * R), up, z * R);
      const rows: [number, number, number][] = [[0.6, (0.25 * T - h) / R, 0.5], [k + 0.3, -0.18, 0.9], [k + 0.37, 0, 1.35], [0.86, 0.06, 1]]; lay(Array.from({ length: m + 1 }, (_, i) => rows.map(([r, z]) => p((i / m) * TAU, r, z))), () => plus(c, up, -0.3 * R), rows.map(([, , t], j): Row => [0, 0, t, 0.14, j === 2]), true);
      for (let i = 0; i < m; i++) { const e = ((i + 0.5) / m) * TAU, w = plus(plus([0, 0, 0], x, Math.cos(e)), d, Math.sin(e)); gem(p(e, k - 0.02, 0.02), up, w, BLOCK, R * 0.3, (R * 3.7) / m, false, false, cross(up, w)); } mount(0, h + R * 0.12, R, spec.cut, false);
      break;
    }
    case 'trio': { hoop(slim); const r1 = R * 0.74, g = ((R + r1) * 1.1) / (rad(0) + T + R * 0.3); mount(0, T * 0.84 + R * 0.4, R, spec.cut); for (const s of [-1, 1]) mount(s * g, T * 0.8 + r1 * 0.38, r1, spec.cut, true, false); break; }
    case 'eternity': hoop(channel); for (const q of along(R * 2.04, T)) set(q, R, R < 1.5 * mm || plain ? SIX : CUTS.round.rim); break;
    case 'baguette': hoop(channel); for (const q of along(R * 2.1, T)) set(q, R * 0.94, BLOCK, W * (channel === wall ? 0.9 : 0.78)); break;
  }
}

/** a stone's eight tones on the driving arms, bright and deep side by side, all cool but for one warm flash, and the light on a small one's flat top */
const FIRE = [[2.3, 2.4, 2.55], [0.42, 0.5, 0.68], [1.35, 1.46, 1.66], [0.17, 0.22, 0.35], [1.8, 1.88, 2], [0.62, 0.8, 1.1], [1.3, 1.14, 0.9], [0.27, 0.34, 0.5], [1.45, 1.55, 1.75]];
/** adds the ring to M on `bone`; its vertices are the ones from M.verts before the call to M.verts after it. (`aLod.y`, for arms.ts: Luna's gold 1.2, her stones 3 and over, the fraction a facet's own phase, enamel 0.6) */
export function ring(M: MeshBuild, bone: number, spec: RingSpec, bed: RingBed, cut: RingCut, seed = 0) {
  if (spec.kind === 'band') return plain(M, bone, spec, bed);
  const g = new THREE.Color(spec.metal).multiplyScalar(1.5), put = (p: V3, n: V3, r: number, gr: number, b: number, rough: number, m: number) => { M.pos.push(...p); M.nrm.push(...n); M.col.push(r, gr, b); M.uv.push(M.whiteUV[0], M.whiteUV[1]); M.lod.push(rough, m); M.bone.push(bone); return M.verts - 1; };
  forge(spec, bed, cut, seed, { metal: (p, n, t, rough) => put(p, n, g.r * t ** 0.8, g.g * t, g.b * t ** 1.3, rough, 1.2), stone: (p, n, t, f) => { const c = FIRE[t]; return put(p, n, c[0], c[1], c[2], 0.07, 3 + (((f % 1) + 1) % 1) * 0.98); }, enamel: (p, n) => put(p, n, 0.03, 0.075, 0.36, 0.12, 0.6), tri: (a, b, c) => { M.idx.push(a, b, c); } });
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
