// The 1-of-1 emblem in the centre of the Founder Edition's steering wheel (owner, 2026-12-21: "a 1-of-1 custom logo
// emblem in the center of the steering wheel - make it chromatic or have like an aura mist etc. just something hella
// crazy"; owner-refs/briefs/founder-flames-emblem-2026-12-21.md, part B). This is the "new one" for the place the
// owner's 2026-12-03 render left empty. The paid Founder Edition's wheel alone; the earned standard car keeps its plain
// cushion.
//
// ONE OF ONE. The whole crest is grown from the founder's number, which the store's server gives out once each
// (src/game/founder.ts founderSerial). Nothing here makes a number up: with none, the crest is the TEST pattern, as the
// plaque reads "No. 0000 · TEST".
//   emblemDesign(n)   the number's design, a pure function: the ring code, the symmetry, the blades, hooks and gaps of
//                     the sigil, the pair of colours, the engraving. The same number always gives the same crest
//   readRing(ring)    the ring read back into its number (null: not a founder's ring, the TEST pattern among them)
//   buildEmblem(...)  the crest on the wheel: one mesh of cut facets in a chromatic metal, and the mist round it
//   drawEmblem(...)   the same design flat, on a 2D canvas (the Founder card in the garage)
//
// THE RING. 32 facets round the edge, long and short, clockwise from twelve o'clock: 20 carry the number and 12 check
// them. The number is scrambled first (a reversible shuffle), so neighbours like 41 and 42 look nothing alike, and its
// bits are dealt round the ring with the checks between them. Every number to 1,048,575 has its own ring, because the
// shuffle can be undone; the checks tell a founder's ring from any other pattern of 32.
//
// COST (phone): two draw calls (the crest, the mist), under 3,000 triangles on High and about half that on phones, and
// one 256 px texture made once (the engraving and the mist's noise).
//
// Our own design: no bull, horse, trident, star, shield or stripes, and no maker's shape. Lengths in millimetres in the
// design, metres on the wheel; the wheel's frame is x right, y up, z toward the driver.

import { NO_NUMBER } from '../game/founder';
import * as THREE from 'three';
import { OC_MARK, OC_MARK_BOX, drawOcMark } from './oc-mark';
import { canvas, once } from './car-tex';
import { rng, smoothstep } from '../game/util';

// ------------------------------------------------------------------------------------------------ the ring code
export const RING = 32, RING_DATA = 20, RING_CHECK = 12;
/** the highest number the ring can carry */
export const RING_MAX = (1 << RING_DATA) - 1;
const MASK = RING_MAX, MUL_A = 0x9e375, MUL_B = 0x6b2d9, MIX = 0x5a3c7, SPREAD = 11;     // (both multipliers odd: each can be undone)
const inverse = (a: number) => { let x = 1; for (let i = 0; i < 5; i++) x = Math.imul(x, 2 - Math.imul(a, x)); return x & MASK; };   // (Newton's: the odd number's inverse mod 2^20)
const INV_A = inverse(MUL_A), INV_B = inverse(MUL_B);
function shuffle(n: number) {
  let v = (Math.imul(n, MUL_A) ^ MIX) & MASK;
  v ^= v >>> 9;
  v = Math.imul(v, MUL_B) & MASK;
  return v ^ (v >>> 11);
}
function unshuffle(v: number) {
  v ^= v >>> 11;                                                     // (11 of 20 bits: one pass undoes it)
  v = Math.imul(v, INV_B) & MASK;
  v = v ^ (v >>> 9) ^ (v >>> 18);
  return Math.imul((v ^ MIX) & MASK, INV_A) & MASK;
}
function check12(v: number) {                                        // a 12-bit cyclic check over the 20 data bits
  let c = 0x5a5;
  for (let i = RING_DATA - 1; i >= 0; i--) { const top = ((c >> 11) ^ (v >> i)) & 1; c = ((c << 1) & 0xfff) ^ (top ? 0x80f : 0); }
  return c;
}
const isNumber = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= RING_MAX;
/** the ring of a founder's number: 32 facets, true = long, clockwise from twelve o'clock (no number: the TEST ring) */
export function ringOf(n: number | null): boolean[] {
  if (!isNumber(n)) return Array.from({ length: RING }, (_, i) => i % 2 === 0);
  const v = shuffle(n), word = [v, check12(v)], out = new Array<boolean>(RING);
  for (let i = 0; i < RING; i++) out[(i * SPREAD) % RING] = i < RING_DATA ? !!((word[0] >> i) & 1) : !!((word[1] >> (i - RING_DATA)) & 1);
  return out;
}
/** the number a ring carries, or null if its checks do not hold (the TEST ring, any other pattern) */
export function readRing(ring: readonly boolean[]): number | null {
  if (ring.length !== RING) return null;
  let v = 0, c = 0;
  for (let i = 0; i < RING; i++) if (ring[(i * SPREAD) % RING]) { if (i < RING_DATA) v |= 1 << i; else c |= 1 << (i - RING_DATA); }
  if (check12(v) !== c) return null;
  const n = unshuffle(v);
  return isNumber(n) ? n : null;
}

// ------------------------------------------------------------------------------------------------ the design
/** a cut blade: its ridge as points [x, y] in mm, its half-width and its ridge's height at each, in mm */
export interface Blade { p: [number, number][]; w: number[]; h: number[]; tone: number }
export interface EmblemDesign {
  n: number | null;
  ring: boolean[];
  fold: number;                     // the sigil's symmetry, 3 to 9
  blades: Blade[];
  gaps: { a: number; half: number }[];   // the breaks in the collar round the gem (the middle and half-width of each, radians)
  a: [number, number, number]; b: [number, number, number];   // its pair of colours (hue 0..1, saturation, lightness)
  text: string;                     // the engraving
}
/** the crest's radii, mm: the edge, the engraved band, the ring's facets (long and short ones' inner ends), the sigil, the gem */
export const R = { edge: 29, band: [28.5, 26.3], ring: 25.7, long: 21.7, short: 23.9, sigil: [12.7, 20.9], gem: 12.2, mark: 26 } as const;
const FLAT_R = 35.5;                 // (the flat picture's half-width, mm: the crest and its mist)
const TAU = Math.PI * 2;
const polar = (r: number, a: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];     // (clockwise from twelve)

export function emblemDesign(num: number | null): EmblemDesign {
  const n = isNumber(num) ? num : null;
  const r = rng(n === null ? 90210 : (shuffle(n) * 4001 + 17) | 0);
  const pick = (a: number, b: number) => a + (b - a) * r();
  const fold = n === null ? 6 : 3 + (shuffle(n) % 7);
  const [r0, r1] = R.sigil, sector = TAU / fold, blades: Blade[] = [];
  // the sigil: one motif, turned `fold` times. It holds a great blade, and as many lesser pieces as its sector has room for
  const curl = (n === null ? 0.5 : pick(0.16, 0.95)) * (r() < 0.5 ? -1 : 1) * Math.min(1, 0.55 + sector * 0.5), bow = pick(0.8, 1.9), steps = 6;
  const blade = (at: number, inner: number, outer: number, width: number, bend: number, belly: number, tone: number, tip = 0): Blade => {
    const p: [number, number][] = [], w: number[] = [], h: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, rad = inner + (outer - inner) * t;
      p.push(polar(rad, at + bend * Math.pow(t, bow) + tip * Math.max(0, t - 0.7)));
      const k = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(0.999, 0.10 + 0.90 * t), belly)), 0.85);
      w.push(i === steps ? 0 : Math.max(0, width * k)); h.push(Math.max(0, width * k) * 0.62);
    }
    return { p, w, h, tone };
  };
  const room = (rad: number) => rad * sector;                        // mm of arc a sector has at a radius
  const great = Math.min(3.5, room(16) * 0.17 + 0.9) * pick(0.85, 1.12), belly = pick(0.62, 1.15), hook = pick(-0.5, 0.5) * (r() < 0.5 ? 1 : 0);
  const lesser = Math.max(1, Math.min(4, Math.round(sector / pick(0.42, 0.62)))) - (fold >= 8 && r() < 0.35 ? 1 : 0);
  // each lesser piece's kind: a counter-blade curling the other way, a thorn from the ring inward, a cut stone, a crescent
  const kinds = Array.from({ length: lesser }, () => Math.floor(r() * 4)), sizes = kinds.map(() => pick(0.62, 1)), out = kinds.map(() => pick(0, 1)), phase = pick(0, sector);
  for (let f = 0; f < fold; f++) {
    const at = phase + f * sector;
    blades.push(blade(at, r0, r1, great, curl, belly, 0, hook));
    for (let k = 0; k < lesser; k++) {
      const a = at + (sector * (k + 1)) / (lesser + 1) + curl * 0.42, z = sizes[k], w = Math.min(great * 0.78, room(17) / (lesser + 1) * 0.30) * z;
      if (kinds[k] === 0) blades.push(blade(a, r0 + 0.3, r0 + (r1 - r0) * (0.55 + 0.35 * out[k]), w, -curl * 0.8, 0.8, 1));
      else if (kinds[k] === 1) { const b = blade(a + curl * 0.3, r1, r0 + (r1 - r0) * (0.18 + 0.3 * out[k]), w * 1.05, -curl * 0.3, 0.55, 2); blades.push(b); }
      else if (kinds[k] === 2) { const m = r0 + (r1 - r0) * (0.35 + 0.4 * out[k]), q = 1.0 + 1.5 * z; blades.push({ p: [polar(m - q, a), polar(m, a), polar(m + q, a)], w: [0, q * 0.62, 0], h: [0, q * 0.55, 0], tone: 3 }); }
      else {                                                          // a crescent: an arc lying round the ring's way
        const m = r0 + (r1 - r0) * (0.3 + 0.5 * out[k]), half = Math.min(sector * 0.24, 0.42) * z, p: [number, number][] = [], ww: number[] = [], hh: number[] = [];
        for (let i = 0; i <= steps; i++) { const t = i / steps * 2 - 1, c = Math.sqrt(Math.max(0, 1 - t * t)); p.push(polar(m + 0.9 * c * Math.sign(curl), a + half * t)); ww.push(1.05 * z * c); hh.push(0.7 * z * c); }
        blades.push({ p, w: ww, h: hh, tone: 1 });
      }
    }
  }
  const half = pick(0.05, 0.16), shift = pick(0, sector);
  const gaps = Array.from({ length: fold }, (_, f) => ({ a: phase + shift + f * sector, half }));
  // its two colours: the first hue from the number round the wheel by the golden ratio, the second a wide step from it
  const hue = n === null ? 0.575 : (n * 0.61803398875 + 0.09) % 1, step = n === null ? 0.315 : pick(0.24, 0.46) * (r() < 0.5 ? -1 : 1);
  return { n, ring: ringOf(n), fold, blades, gaps, a: [hue, 0.95, 0.56], b: [(hue + step + 1) % 1, 0.95, 0.54],
    text: n === null ? NO_NUMBER : `No. ${String(n).padStart(4, '0')} · 1 OF 1` };
}
/** a design's outlines for a picture: each blade's left edge, ridge and right edge (mm) */
export function bladeEdges(b: Blade) {
  const L: [number, number][] = [], Q: [number, number][] = [];
  b.p.forEach(([x, y], i) => {
    const a = b.p[Math.max(0, i - 1)], c = b.p[Math.min(b.p.length - 1, i + 1)], tx = c[0] - a[0], ty = c[1] - a[1], l = Math.hypot(tx, ty) || 1;
    L.push([x - (ty / l) * b.w[i], y + (tx / l) * b.w[i]]); Q.push([x + (ty / l) * b.w[i], y - (tx / l) * b.w[i]]);
  });
  return { left: L, right: Q };
}
/** one facet of the ring as four corners in mm: inner left, inner right, outer right, outer left */
export function facetCorners(k: number, long: boolean, inset = 0): [number, number][] {
  const a = (k / RING) * TAU, inner = (long ? R.long : R.short) + inset, outer = R.ring - inset, hw = (r: number) => (Math.PI / RING) * r * 0.80 - inset;
  const at = (r: number, s: number): [number, number] => [Math.sin(a) * r + Math.cos(a) * s, Math.cos(a) * r - Math.sin(a) * s];
  return [at(inner, -hw(inner)), at(inner, hw(inner)), at(outer, hw(outer)), at(outer, -hw(outer))];
}

// ------------------------------------------------------------------------------------------------ the crest's geometry
const PART = { metal: 0, floor: 1, facet: 2, blade: 3, gem: 4, mark: 5 } as const;
class Cut {
  pos: number[] = []; nor: number[] = []; P: number[] = [];
  // one flat triangle in mm, counter-clockwise seen from the driver (turned round if it is not); its own normal, or one a corner
  // (P: the part's four numbers, one set for the triangle, or one a corner)
  tri(a: number[], b: number[], c: number[], p: number[], n?: [number[], number[], number[]], P?: [number[], number[], number[]]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const flip = nz < 0, q = flip ? [a, c, b] : [a, b, c], m = n ? (flip ? [n[0], n[2], n[1]] : n) : null, o = P ? (flip ? [P[0], P[2], P[1]] : P) : null;
    q.forEach((v, i) => { this.pos.push(v[0] / 1000, v[1] / 1000, v[2] / 1000); const w = m ? m[i] : [flip ? -nx : nx, flip ? -ny : ny, flip ? -nz : nz]; this.nor.push(w[0], w[1], w[2]); this.P.push(...(o ? o[i] : p)); });
  }
  quad(a: number[], b: number[], c: number[], d: number[], p: number[], n?: [number[], number[], number[], number[]], P?: [number[], number[], number[], number[]]) {
    this.tri(a, b, c, p, n && [n[0], n[1], n[2]], P && [P[0], P[1], P[2]]); this.tri(a, c, d, p, n && [n[0], n[2], n[3]], P && [P[0], P[2], P[3]]);
  }
  // a turned surface: the profile [radius, height] from the outside in; each band's own normal, eased into the next where `smooth`
  turn(profile: [number, number][], segs: number, p: number[], smooth: boolean) {
    const N = profile.slice(1).map(([r1, z1], i) => { const [r0, z0] = profile[i], dr = r0 - r1, dz = z1 - z0, l = Math.hypot(dr, dz) || 1; return [dz / l, dr / l]; });   // (outward, up)
    const at = (i: number, k: number): [number, number] => { if (!smooth) return N[k] as [number, number]; const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i)], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    for (let k = 0; k < profile.length - 1; k++) for (let j = 0; j < segs; j++) {
      const a0 = (j / segs) * TAU, a1 = ((j + 1) / segs) * TAU, [r0, z0] = profile[k], [r1, z1] = profile[k + 1], n0 = at(k, k), n1 = at(k + 1, k);
      const v = (r: number, z: number, a: number) => [Math.sin(a) * r, Math.cos(a) * r, z], m = (q: [number, number], a: number) => [Math.sin(a) * q[0], Math.cos(a) * q[0], q[1]];
      this.quad(v(r0, z0, a0), v(r0, z0, a1), v(r1, z1, a1), v(r1, z1, a0), p, [m(n0, a0), m(n0, a1), m(n1, a1), m(n1, a0)]);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(this.P, 4));
    g.computeBoundingSphere();
    return g;
  }
}
// a polyline with its small wiggles taken out (Douglas-Peucker), closed
function simplify(p: [number, number][], tol: number): [number, number][] {
  const keep = (a: number, b: number, out: number[]) => {
    let best = -1, d = tol; const [ax, ay] = p[a], [bx, by] = p[b % p.length], l = Math.hypot(bx - ax, by - ay) || 1e-6;
    for (let i = a + 1; i < b; i++) { const e = Math.abs((p[i][0] - ax) * (by - ay) - (p[i][1] - ay) * (bx - ax)) / l; if (e > d) { d = e; best = i; } }
    if (best > 0) { keep(a, best, out); keep(best, b, out); } else out.push(a);
  };
  const out: number[] = [], mid = Math.floor(p.length / 2); keep(0, mid, out); keep(mid, p.length, out);
  return out.map((i) => p[i]);
}
function buildCrest(d: EmblemDesign, high: boolean): THREE.BufferGeometry {
  const c = new Cut(), seg = high ? 60 : 34, floor = 0.9;
  // the bezel: a bevelled edge, the engraved band leaning a little outward, a lip down to the floor
  c.turn([[R.edge, 0], [R.edge - 0.2, 1.3], [R.band[0], 2.1], [R.band[1], 2.75], [R.band[1] - 0.35, 2.55], [R.band[1] - 0.5, floor]], seg, [PART.metal, 0, 0, 0], false);
  c.turn([[R.band[1] - 0.5, floor], [R.gem - 0.2, floor]], seg, [PART.floor, 0, 0, 0], false);
  // the ring: 32 cut stones, long and short
  d.ring.forEach((long, k) => {
    const lo = facetCorners(k, long).map(([x, y]) => [x, y, floor]), hi = facetCorners(k, long, 0.42).map(([x, y]) => [x, y, long ? 2.25 : 1.75]), p = [PART.facet, long ? 1 : 0, k / RING, 0];
    c.quad(hi[0], hi[1], hi[2], hi[3], [PART.facet, long ? 1 : 0, k / RING, 1]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; c.quad(lo[i], lo[j], hi[j], hi[i], p); }
  });
  // the collar round the gem, broken where the number breaks it
  const cs = high ? 72 : 36;
  for (let j = 0; j < cs; j++) {
    const a = ((j + 0.5) / cs) * TAU; if (d.gaps.some((g) => { const e = Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a)); return Math.abs(e) < Math.max(g.half, Math.PI / cs * 1.01); })) continue;
    const a0 = (j / cs) * TAU, a1 = ((j + 1) / cs) * TAU, v = (r: number, z: number, q: number) => [Math.sin(q) * r, Math.cos(q) * r, z], p = [PART.metal, 1, 0, 0];
    c.quad(v(R.gem + 0.75, floor, a0), v(R.gem + 0.75, floor, a1), v(R.gem + 0.3, 1.9, a1), v(R.gem + 0.3, 1.9, a0), p);
    c.quad(v(R.gem + 0.3, 1.9, a0), v(R.gem + 0.3, 1.9, a1), v(R.gem - 0.1, 1.5, a1), v(R.gem - 0.1, 1.5, a0), p);
  }
  // the sigil's blades: a ridge down the middle and one polished face either side of it, its light running along it unbroken
  for (const b of d.blades) {
    const { left, right } = bladeEdges(b), n = b.p.length, stride = !high && n > 4 ? 2 : 1, idx: number[] = [], z = floor + 0.05;
    for (let i = 0; i < n; i += stride) idx.push(i); if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
    const ridge = (q: number) => [b.p[q][0], b.p[q][1], z + 0.35 + b.h[q]];
    for (const side of [left, right]) {
      const face = idx.map((q, k) => {                                // a face's normal at each station: the way along by the way down to the edge
        const a = ridge(idx[Math.max(0, k - 1)]), e = ridge(idx[Math.min(idx.length - 1, k + 1)]), wide = b.w[q] > 0.05 ? q : idx[k === 0 ? 1 : k - 1], t = [e[0] - a[0], e[1] - a[1], 0], m = ridge(wide), s = [side[wide][0] - m[0], side[wide][1] - m[1], z - m[2]];
        let x = t[1] * s[2] - t[2] * s[1], y = t[2] * s[0] - t[0] * s[2], w = t[0] * s[1] - t[1] * s[0]; const l = (Math.hypot(x, y, w) || 1) * (w < 0 ? -1 : 1); x /= l; y /= l; w /= l; return [x, y, w];
      });
      for (let k = 0; k < idx.length - 1; k++) {
        const i = idx[k], j = idx[k + 1], lo = (q: number) => [side[q][0], side[q][1], z], p = [PART.blade, b.tone, (i + 0.5) / n, 0], top = [PART.blade, b.tone, (i + 0.5) / n, 1];
        c.quad(lo(i), ridge(i), ridge(j), lo(j), p, [face[k], face[k], face[k + 1], face[k + 1]], [p, top, top, p]);
      }
    }
  }
  // the gem: a dark dome with a light travelling in it
  const dome: [number, number][] = [], rows = high ? 5 : 3;
  for (let i = 0; i <= rows; i++) { const t = i / rows; dome.push([(R.gem - 0.15) * Math.cos(t * Math.PI / 2 * 0.999), 1.2 + 1.7 * Math.sin(t * Math.PI / 2)]); }
  c.turn(dome, high ? 40 : 22, [PART.gem, 0, 0, 0], true);
  // the OC mark over it, in liquid chrome: a face and one bevel round it
  const S = R.mark / (OC_MARK_BOX.x1 - OC_MARK_BOX.x0), cx = (OC_MARK_BOX.x0 + OC_MARK_BOX.x1) / 2, cy = (OC_MARK_BOX.y0 + OC_MARK_BOX.y1) / 2;
  const loops = OC_MARK.map((P) => { const q: [number, number][] = []; for (let i = 0; i < P.length; i += 2) q.push([(P[i] - cx) * S, -(P[i + 1] - cy) * S]); return simplify(q, high ? 0.045 : 0.13); });
  const top = 3.45, under = 2.55, V = (q: [number, number]) => new THREE.Vector2(q[0], q[1]);
  const all = loops.flat(), faces = THREE.ShapeUtils.triangulateShape(loops[0].map(V), loops.slice(1).map((l) => l.map(V)));
  for (const [i, j, k] of faces) c.tri([...all[i], top], [...all[j], top], [...all[k], top], [PART.mark, 0, 0, 1]);
  loops.forEach((l, q) => {
    const area = l.reduce((s, p, i) => { const e = l[(i + 1) % l.length]; return s + p[0] * e[1] - e[0] * p[1]; }, 0), side = (q === 0 ? 1 : -1) * Math.sign(area || 1);
    const way = (i: number) => { const a = l[(i - 1 + l.length) % l.length], b = l[(i + 1) % l.length], tx = b[0] - a[0], ty = b[1] - a[1], m = Math.hypot(tx, ty) || 1; return [PART.mark, (ty / m) * side, (-tx / m) * side, 0]; };   // (outward: the dark edge it gets at a small size grows this way)
    const outAt = (i: number) => { const a = l[(i - 1 + l.length) % l.length], b = l[(i + 1) % l.length], tx = b[0] - a[0], ty = b[1] - a[1], m = Math.hypot(tx, ty) || 1; return [l[i][0] + (ty / m) * side * 0.42, l[i][1] - (tx / m) * side * 0.42, under]; };
    for (let i = 0; i < l.length; i++) { const j = (i + 1) % l.length; c.quad(outAt(i), outAt(j), [...l[j], top], [...l[i], top], [PART.mark, 0, 0, 0], undefined, [way(i), way(j), [PART.mark, 0, 0, 0], [PART.mark, 0, 0, 0]]); }
  });
  return c.geometry();
}

// ------------------------------------------------------------------------------------------------ its one texture
// 256 x 256: red the engraving (a band 40 rows tall, once round a quarter of the bezel), green and blue the mist's two
// noises, tiling
const TEX = 256, BAND = 40;
function emblemTexture(text: string): THREE.DataTexture {
  return once('founder-emblem-tex' + text, () => {
    const d = new Uint8Array(TEX * TEX * 4), r = rng(777), G: [number, number][] = Array.from({ length: 512 }, () => { const a = r() * TAU; return [Math.cos(a), Math.sin(a)]; });
    const noise = (x: number, y: number, p: number, s: number) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, g = (i: number, j: number) => G[((((xi + i) % p) * 71 + ((yi + j) % p) * 157 + s * 211) & 511)];
      const f = (t: number) => t * t * (3 - 2 * t), a = g(0, 0), b = g(1, 0), c = g(0, 1), e = g(1, 1), u = f(fx), v = f(fy);
      const m = (p0: number, p1: number, t: number) => p0 + (p1 - p0) * t;
      return m(m(a[0] * fx + a[1] * fy, b[0] * (fx - 1) + b[1] * fy, u), m(c[0] * fx + c[1] * (fy - 1), e[0] * (fx - 1) + e[1] * (fy - 1), u), v);
    };
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
      const u = x / TEX, v = y / TEX, i = (y * TEX + x) * 4; let a = 0, b = 0, amp = 1;
      for (let o = 0; o < 4; o++) { const p = 4 << o; a += amp * noise(u * p, v * p, p, o); b += amp * (0.42 - Math.abs(noise(u * p, v * p, p, o + 9))) * 1.5; amp *= 0.5; }
      d[i + 1] = Math.max(0, Math.min(255, Math.round((0.5 + a * 0.62) * 255))); d[i + 2] = Math.max(0, Math.min(255, Math.round((0.32 + b * 0.62) * 255))); d[i + 3] = 255;
    }
    const [c, g] = canvas(TEX, BAND), line = text + '  ·  ';
    g.fillStyle = '#000'; g.fillRect(0, 0, TEX, BAND); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = `700 30px Arial, Helvetica, sans-serif`; const w = g.measureText(line).width || 1;
    g.save(); g.scale(TEX / w, 1); g.fillText(line, 0, BAND / 2 + 1); g.restore();
    const px = g.getImageData(0, 0, TEX, BAND).data;
    for (let y = 0; y < BAND; y++) for (let x = 0; x < TEX; x++) d[((BAND - 1 - y) * TEX + x) * 4] = px[(y * TEX + x) * 4] ?? 0;     // (row 0 is the band's foot)
    void c;
    const t = new THREE.DataTexture(d, TEX, TEX, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.name = 'founder-emblem'; t.needsUpdate = true;
    return t;
  });
}

// ------------------------------------------------------------------------------------------------ the chromatic metal
// Everything is worked out in the wheel's own frame with the eye brought into it, then the mirror direction is turned
// into the car's (uTurn): so the light slides over the facets as the wheel turns and as the driver's head moves, and
// the film's colour runs with both, as oil on water or a beetle's shell does.
const LIGHT = /* glsl */`
uniform vec3 uA, uB, uFireA, uFireB;
uniform float uClock, uDay, uRetro, uFire, uRevs, uSpin, uSmall, uCalm;
uniform mat3 uTurn;
// the cabin as polished metal sees it: the bright windscreen ahead and above, the dark roof and seats, the displays'
// glow low ahead, two small lamps overhead that give every edge its spark
float cabin(vec3 d, out vec3 tint) {
  float glass = smoothstep(-0.12, 0.10, d.y) * (1.0 - smoothstep(0.62, 0.92, d.y)) * smoothstep(-0.05, 0.45, -d.z);
  float side = smoothstep(0.72, 0.95, abs(d.x)) * smoothstep(-0.05, 0.2, d.y) * 0.6;
  float dash = exp(-pow((d.y + 0.16) / 0.16, 2.0)) * smoothstep(0.0, 0.7, -d.z);
  float lamp = smoothstep(0.955, 0.985, dot(d, normalize(vec3(-0.42, 0.86, 0.30)))) + 0.8 * smoothstep(0.962, 0.988, dot(d, normalize(vec3(0.62, 0.70, 0.36))));
  float back = 0.10 + 0.10 * smoothstep(0.2, 0.9, d.z);
  tint = mix(vec3(0.75, 0.88, 1.15), vec3(1.0), clamp(lamp, 0.0, 1.0));
  return back + mix(0.16, 1.9, uDay) * (glass + side) + mix(0.75, 0.25, uDay) * dash + mix(1.7, 2.4, uDay) * lamp;
}
// turned metal: two lamps drawn out into fans by the lathe's rings, bright where the ring's way lies across the light;
// t: which way the ring runs here (the wheel's frame), v: toward the eye
float fans(vec2 t, vec3 v, float tight) {
  vec3 h1 = normalize(normalize(vec3(-0.42, 0.62, 0.66)) * uTurn + v), h2 = normalize(normalize(vec3(0.70, 0.30, 0.64)) * uTurn + v);
  float a = dot(vec3(t, 0.0), h1), b = dot(vec3(t, 0.0), h2);
  float f = exp(-a * a * tight) + 0.55 * exp(-b * b * tight);
  return uRetro > 0.5 ? floor(f * 3.0 + 0.4) / 3.0 : f;
}
// the film: the pair of colours by a phase, with a finer rainbow riding on it
vec3 film(float ph) {
  if (uRetro > 0.5) ph = floor(ph * 5.0 + 0.5) / 5.0;
  vec3 c = mix(uA, uB, 0.5 + 0.5 * cos(6.2832 * ph));
  return max(vec3(0.0), c * (0.86 + 0.28 * cos(6.2832 * (ph * 2.0 + vec3(0.0, 0.33, 0.67)))));
}`;
export const MARK_GROW = 0.32;               // (26 mm across becomes 34)
const CREST_VERT = /* glsl */`
attribute vec4 aP;
varying vec3 vPos; varying vec3 vN; varying vec4 vPart;
uniform float uSmall;
void main() {
  vec3 q = position; vPart = aP;
  // the mark at the size it has from the seat: a third larger, with a dark edge about a millimetre wide round its letters
  if (aP.x > 4.5) { q.xy = q.xy * (1.0 + ${MARK_GROW.toFixed(2)} * uSmall) + aP.yz * 0.00075 * uSmall; vPart.yz = vec2(length(aP.yz), 0.0); }
  vPos = q; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
}`;
const CREST_FRAG = /* glsl */`
uniform sampler2D uTex;
uniform vec3 uEye;
varying vec3 vPos; varying vec3 vN; varying vec4 vPart;
${LIGHT}
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vPos), mm = vPos * 1000.0, col;
  float part = vPart.x, r = length(mm.xy), th = atan(mm.x, mm.y), nv = clamp(dot(n, v), 0.0, 1.0);
  vec3 d = uTurn * reflect(-v, n), tint; float e = cabin(d, tint);
  // the phase: how far the eye is off the facet, which way the facet leans, the wheel's turn, a slow drift of its own
  float ph = 1.35 * (1.0 - nv) + 0.24 * dot(n.xy, vec2(0.6, 0.8)) + uSpin * 0.42 + uClock * 0.021;
  float pulse = fract(uClock * 0.085), slow = 0.5 + 0.5 * cos(th - uClock * 0.53);   // the light that travels inside it, once round in twelve seconds
  if (part < 0.5) {                                                   // the bezel and the collar
    vec3 f = film(ph + r * 0.02 + vPart.y * 0.3);
    float fan = fans(vec2(cos(th), -sin(th)), v, 70.0);
    col = f * (0.05 + e * 0.42) + mix(f, vec3(1.0), 0.45) * fan * mix(0.75, 1.1, uDay) + vec3(0.92, 0.96, 1.0) * pow(e * 0.42, 3.0) * 0.25;
    if (r > ${R.band[1].toFixed(1)} && r < ${R.band[0].toFixed(1)}) {
      float q = (r - ${(R.band[1] + 0.18).toFixed(2)}) / ${(R.band[0] - R.band[1] - 0.36).toFixed(2)};
      float ink = texture2D(uTex, vec2(th / 6.2832 * 4.0, clamp(q, 0.02, 0.98) * ${(BAND / TEX).toFixed(5)})).r * step(0.0, q) * step(q, 1.0);
      vec3 cut = mix(col * 0.34 + vec3(0.002), mix(uA, vec3(1.0), 0.45) * (0.50 + 0.45 * e + 0.5 * fan), ink);
      col = mix(cut, col * 0.55, uSmall);                             // (letters under four pixels tall are a grey smear: plain metal there)
    }
  } else if (part < 1.5) {                                            // the dark enamel floor, lit from inside
    vec3 g = mix(uB, uA, smoothstep(13.0, 25.0, r));                  // (a watch dial's sunburst under dark enamel)
    float up = smoothstep(15.0, 25.5, r);                             // (nearly black under the blades, so they stand out; the ring's light on it at its edge)
    col = g * (0.006 + up * (0.05 + 0.07 * slow * slow + 0.10 * uRevs) + (0.03 + 0.12 * up) * fans(vec2(cos(th), -sin(th)), v, 26.0)) + vec3(0.002);
  } else if (part < 2.5) {                                            // the ring: the number, written in light
    float at = vPart.z, run = abs(fract(at - pulse + 0.5) - 0.5), lit = exp(-run * run * 90.0);
    vec3 f = film(ph + at * 0.35);
    // (a long stone burns in the first colour, whitest at its outer end; a short one glows in the second)
    float up = clamp((r - ${R.long.toFixed(1)}) / ${(R.ring - R.long).toFixed(1)}, 0.0, 1.0);
    vec3 glow = vPart.y > 0.5 ? mix(uA, vec3(1.0), 0.06 + 0.34 * up * up + 0.35 * lit) * (0.62 + 0.45 * up + 0.95 * lit + 0.4 * uRevs) : uB * (0.30 + 0.55 * lit + 0.2 * uRevs);
    col = mix(f * (0.08 + 0.60 * e), glow, vPart.w > 0.5 ? 0.80 : 0.34) + tint * pow(e * 0.42, 3.0) * 0.35;
  } else if (part < 3.5) {                                            // the sigil's blades
    vec3 f = film(ph + vPart.y * 0.22 + r * 0.045);
    // (its ridge and its edge catch the light, as cut glass does)
    float ridge = smoothstep(0.84, 1.0, vPart.w), rim = 1.0 - smoothstep(0.0, 0.12, vPart.w);
    if (uRetro > 0.5) { ridge = step(0.86, vPart.w); rim = 0.0; }
    col = f * (0.10 + 1.05 * e + 0.34 * slow * slow) + tint * pow(e * 0.44, 3.0) * 0.6 + mix(f, vec3(1.0), 0.35) * (0.40 * ridge + 0.16 * rim) * (0.55 + 0.45 * slow);
    col *= 1.0 - 0.62 * uSmall;                                       // (quiet behind the mark, from the seat)
  } else if (part < 4.5) {                                            // the gem: noise and a wandering light seen through its depth
    vec2 q = mm.xy / ${R.gem.toFixed(1)}, sink = q - v.xy / max(v.z, 0.3) * 0.34;
    float w = texture2D(uTex, sink * 0.30 + vec2(uClock * 0.006, -uClock * 0.004)).g, w2 = texture2D(uTex, sink * 0.62 - vec2(uClock * 0.009, 0.0) + w * 0.12).b;
    vec2 at = vec2(sin(uClock * 0.53), cos(uClock * 0.53)) * 0.46;
    float spark = exp(-dot(sink - at, sink - at) * 5.0);
    if (uRetro > 0.5) { w2 = floor(w2 * 4.0) / 4.0; spark = floor(spark * 3.0 + 0.3) / 3.0; }
    // (darkest behind the mark, brighter round its rim, so the chrome stands out at the size it has on a phone)
    float rim = 0.30 + 0.90 * smoothstep(0.30, 1.0, length(q * vec2(0.72, 1.35)));
    col = mix(uB, uA, smoothstep(0.3, 0.7, w)) * rim * (0.03 + 0.42 * w2 * w2 + 0.70 * spark + 0.25 * uRevs * w2) + film(ph + 0.4) * pow(1.0 - nv, 3.0) * 0.7 + tint * pow(e * 0.4, 3.0) * 0.45;
    col *= 1.0 - 0.72 * uSmall;
  } else {                                                            // the OC mark: liquid chrome, a horizon across it
    float y = mm.y / 4.2 + d.y * 0.55 + (n.y - n.x * 0.3) * 0.8 + 0.10 * sin(mm.x * 0.42 + uClock * 0.6) * (1.0 - uSmall);
    float hz = smoothstep(-0.05, 0.02, y);
    float c = mix(mix(0.80, 0.03, smoothstep(-1.0, -0.05, y)), mix(1.75, 0.60, smoothstep(0.0, 1.1, y)), hz) * mix(0.85, 1.2, uDay);
    // (from the seat: no dark horizon through the letters, bright from top to bottom, dark only round them)
    c = mix(c, mix(0.62, 1.55, smoothstep(-0.9, 0.9, mm.y / 5.5 + d.y * 0.25)), uSmall);
    if (uRetro > 0.5) c = floor(c * 4.0 + 0.5) / 4.0;
    vec3 f = film(ph + y * 0.18);
    col = mix(vec3(0.93, 0.97, 1.03), f * 1.35, 0.30 - 0.18 * uSmall) * c + f * 0.10 + tint * pow(e * 0.42, 3.0) * 0.35 + vec3(0.02);
    col *= 1.0 - 0.985 * uSmall * smoothstep(0.0, 0.25, 1.0 - vPart.w);
  }
  // past 150 mph the fire is in the metal too
  col += uFireA * uFire * (part > 1.5 && part < 3.5 ? 0.12 : 0.02) * (0.3 + e * 0.5);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// ------------------------------------------------------------------------------------------------ the mist
// three thin sheets of it at different heights over the cushion, each turning at its own pace, so it has a depth and
// curls round the crest; nothing over the crest's middle but a wisp from the topmost
const MIST_R = 39, CUSHION_TOP = 30.2;   // (the cushion's upper edge over the crest's centre, mm: the mist thins out before it)
const MIST_VERT = /* glsl */`
attribute vec2 aM;
varying vec2 vXY; varying vec2 vM;
void main() { vXY = position.xy * 1000.0; vM = aM; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const MIST_FRAG = /* glsl */`
uniform sampler2D uTex;
varying vec2 vXY; varying vec2 vM;
${LIGHT}
void main() {
  float r = length(vXY), th = atan(vXY.x, vXY.y), k = vM.x, t = uClock * (0.055 + 0.025 * k) * (k < 0.5 || k > 1.5 ? 1.0 : -1.0);
  // polar: once round is a whole number of tiles, twisted more the nearer the crest, so the wisps trail round it
  float turn = th / 6.2832 + t + uSpin * 0.10 * (1.0 + k) + 0.55 * log(max(r, 4.0) / 26.0) * (k < 0.5 || k > 1.5 ? 1.0 : -1.0);
  float a = textureLod(uTex, vec2(turn * 2.0 + k * 0.37, r * 0.016 - uClock * (0.014 + 0.004 * k)), 1.0).g;
  float b = textureLod(uTex, vec2(turn * 3.0 + a * 0.35, r * 0.034 - uClock * 0.026 + k * 0.21), 0.5).b;
  float breath = mix(0.80 + 0.20 * sin(uClock * 0.85 + k), 0.9, uCalm);
  float ring = smoothstep(k > 1.5 ? 21.0 : 25.0, 31.0, r) * (1.0 - smoothstep(30.0, ${MIST_R.toFixed(1)} - 2.0 * k, r));
  float wisp = smoothstep(mix(0.48, 0.60, uFire), 0.94, a * 0.62 + b * 0.62);
  float m = ring * (0.025 + 1.15 * wisp * wisp) * breath * mix(0.55 + 0.85 * uRevs, 0.75 + 0.30 * uRevs, uFire) * (k > 1.5 ? 0.42 : k > 0.5 ? 0.75 : 1.0);
  // the crest's own light on the gloss under it, close round its edge
  if (k < 0.5) m += mix(0.20, 0.12, uFire) * exp(-pow((r - 29.2) / 2.6, 2.0)) * breath * (0.8 + 0.5 * uRevs);
  m *= 1.0 - smoothstep(-6.5, 1.0, vXY.y - ${CUSHION_TOP.toFixed(1)});
  if (uRetro > 0.5) m = m > 0.42 ? 0.62 : m > 0.20 ? 0.30 : 0.0;      // (two flat levels, and clear gaps between the wisps)
  vec3 c = mix(uA, uB, smoothstep(0.30, 0.70, a + 0.18 * sin(th * 2.0 + uClock * 0.2)));
  c = mix(c, mix(uFireA, uFireB, 0.75 * smoothstep(0.50, 0.92, b)), uFire);
  gl_FragColor = vec4(c * m * mix(0.62, 0.85, uDay) * (1.0 - 0.3 * uFire), 1.0);
  #ifdef TONE_MAPPING
    gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
  #endif
  gl_FragColor = linearToOutputTexel(gl_FragColor);
}`;
function buildMist(high: boolean): THREE.BufferGeometry {
  const pos: number[] = [], m: number[] = [], idx: number[] = [], n = high ? 28 : 18;
  [1.0, 6.0, 11.0].forEach((z, k) => {
    const o = pos.length / 3, R1 = MIST_R - 2 * k, R0 = k === 2 ? 14 : 22;
    for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; for (const r of [R0, R1]) { pos.push(Math.sin(a) * r / 1000, Math.cos(a) * r / 1000, z / 1000); m.push(k, 0); } }
    for (let i = 0; i < n; i++) { const q = o + i * 2; idx.push(q, q + 3, q + 1, q, q + 2, q + 3); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(m, 2)); g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

export interface FounderEmblem {
  group: THREE.Group;
  design: EmblemDesign;
  /** one frame: its clock (dt 0 holds it still), the wheel's angle, the revs (0..1 of the redline) */
  update(dt: number, wheel: THREE.Object3D, revs: number): void;
  /** the hour (0 night .. 1 day) and whether the Retro look is on */
  light(day: number, retro: boolean): void;
  /** the phone asks for less motion: the light and the mist at a fifth of their speed, no breathing; the colour still turns with the wheel */
  calm(on: boolean): void;
  /** Founder Fire's level (0 out .. 1) and its two colours, scene light */
  fire(level: number, a?: THREE.Vector3, b?: THREE.Vector3): void;
}
/** the crest and its mist, for the wheel's mount: centred on the cushion, its foot on the cushion's face (wheel-sport 'plain') */
export const CREST_AT = new THREE.Vector3(0, 0.0062, 0.0006);
export function buildEmblem(n: number | null, q: 'phone' | 'high'): FounderEmblem {
  const design = emblemDesign(n), high = q === 'high', col = (c: [number, number, number]) => new THREE.Vector3(...(light(c) as [number, number, number]));
  const U: Record<string, THREE.IUniform> = {
    uTex: { value: emblemTexture(design.text) }, uA: { value: col(design.a) }, uB: { value: col(design.b) }, uFireA: { value: new THREE.Vector3() }, uFireB: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3(0, 0, 0.5) },
    uClock: { value: 0 }, uDay: { value: 1 }, uRetro: { value: 0 }, uFire: { value: 0 }, uRevs: { value: 0 }, uSpin: { value: 0 }, uSmall: { value: 0 }, uCalm: { value: 0 }, uTurn: { value: new THREE.Matrix3() },
  };
  const crest = new THREE.Mesh(buildCrest(design, high), new THREE.ShaderMaterial({ name: 'founder-crest', uniforms: U, vertexShader: CREST_VERT, fragmentShader: CREST_FRAG }));
  const mist = new THREE.Mesh(buildMist(high), new THREE.ShaderMaterial({ name: 'founder-mist', uniforms: U, vertexShader: MIST_VERT, fragmentShader: MIST_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  crest.name = 'founder-emblem'; mist.name = 'founder-mist'; mist.renderOrder = 3;
  for (const m of [crest, mist]) { m.castShadow = m.receiveShadow = false; }
  // the eye in the crest's own frame, for whichever camera draws it
  const inv = new THREE.Matrix4();
  // and how large the crest is there: device pixels a millimetre (uSmall: 1 at under 3 px, 0 from 6)
  const buf = new THREE.Vector2(), eye = U.uEye.value as THREE.Vector3;
  crest.onBeforeRender = (r, _s, cam) => {
    eye.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv.copy(crest.matrixWorld).invert());
    const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(buf).y, px = cam.projectionMatrix.elements[5] * h / 2000 / ((cam as THREE.OrthographicCamera).isOrthographicCamera ? 1 : Math.max(0.01, eye.length()));
    U.uSmall.value = 1 - smoothstep(3, 6, px);
  };
  const group = new THREE.Group(); group.name = 'founder-crest'; group.position.copy(CREST_AT); group.add(crest, mist);
  let clock = 0, revs = 0, level = 0, want = 0, slow = 1;
  return {
    group, design,
    update(dt, wheel, r) {
      clock = (clock + dt * slow) % 10000; revs += (Math.max(0, Math.min(1, (r - 0.25) / 0.7)) - revs) * Math.min(1, dt * 5); level += (want - level) * Math.min(1, dt * 6);
      U.uClock.value = clock; U.uRevs.value = revs * revs; U.uSpin.value = wheel.rotation.z; U.uFire.value = level;
      wheel.updateMatrix(); (U.uTurn.value as THREE.Matrix3).setFromMatrix4(wheel.matrix);
    },
    light(day, retro) { U.uDay.value = Math.max(0, Math.min(1, day)); U.uRetro.value = retro ? 1 : 0; },
    calm(on) { slow = on ? 0.2 : 1; U.uCalm.value = on ? 1 : 0; },
    fire(l, a, b) { want = l; if (l > 0 && a && b) { (U.uFireA.value as THREE.Vector3).copy(a); (U.uFireB.value as THREE.Vector3).copy(b); } },
  };
}

// ------------------------------------------------------------------------------------------------ the same crest, flat
/** a design's pair of colours in scene light (linear RGB): what the metal, the mist and the flat picture all start from */
const light = ([h, s, l]: [number, number, number]) => { const c = new THREE.Color().setHSL(h, s, l, THREE.LinearSRGBColorSpace); return [c.r, c.g, c.b]; };
/** the design drawn flat in a square `size` px on a side at (x, y): the garage's Founder card. Its colours are worked out
 *  as the wheel's are (LIGHT's film() above), so the two match */
export function drawEmblem(g: CanvasRenderingContext2D, d: EmblemDesign, x: number, y: number, size: number) {
  const mm = size / (2 * FLAT_R), A = light(d.a), B = light(d.b);
  const enc = (v: number) => { const c = Math.max(0, Math.min(1, v)); return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); };
  const css = (c: number[], k = 1, white = 0, a = 1) => `rgba(${c.map((v) => enc(v * k + white)).join(',')},${a})`;
  const film = (ph: number) => A.map((a, i) => Math.max(0, (a + (B[i] - a) * (0.5 + 0.5 * Math.cos(TAU * ph))) * (0.86 + 0.28 * Math.cos(TAU * (ph * 2 + i * 0.335)))));
  const poly = (p: number[][]) => { g.beginPath(); p.forEach(([px, py], i) => (i ? g.lineTo(px, -py) : g.moveTo(px, -py))); g.closePath(); };
  const disc = (r: number, fill: string | CanvasGradient) => { g.fillStyle = fill; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
  const rad = (r0: number, r1: number, stops: [number, string][], cx = 0, cy = 0) => { const k = g.createRadialGradient(cx, cy, r0, cx, cy, r1); for (const [t, c] of stops) k.addColorStop(t, c); return k; };
  g.save(); g.translate(x + size / 2, y + size / 2); g.scale(mm, mm);
  // the mist: wisps in its two colours trailing round the crest, over a soft glow close to its edge
  disc(FLAT_R, rad(R.edge - 3, FLAT_R, [[0, css(A, 0.55, 0, 0.75)], [0.35, css(B, 0.55, 0, 0.30)], [1, css(B, 0.5, 0, 0)]]));
  const r = rng(d.n === null ? 5 : d.n * 7919);
  for (let i = 0; i < 34; i++) {
    const a0 = r() * TAU, span = 0.5 + r() * 1.0, r0 = R.edge - 0.5 + r() * 2.5, grow = 1 + r() * 3.6, w = 0.25 + r() * 0.75, c = r() < 0.5 ? A : B, dim = 0.16 + r() * 0.34;
    const out: number[][] = [], back: number[][] = [];                // (a tapered trail, spiralling out)
    for (let k = 0; k <= 14; k++) { const t = k / 14, at = Math.min(FLAT_R - 0.8, r0 + grow * t), half = w * Math.sin(Math.PI * t), a = a0 + span * t; out.push([Math.cos(a) * (at + half), Math.sin(a) * (at + half)]); back.unshift([Math.cos(a) * (at - half), Math.sin(a) * (at - half)]); }
    poly([...out, ...back]); g.fillStyle = css(c, 0.95, 0.02, dim); g.fill();
  }
  // the bezel: turned metal, two fans of light across it, the film running round
  const sweep = typeof g.createConicGradient === 'function' ? g.createConicGradient(-Math.PI / 2, 0, 0) : g.createLinearGradient(-R.edge, -R.edge, R.edge, R.edge);
  for (let i = 0; i <= 24; i++) { const t = i / 24, fan = Math.pow(0.5 + 0.5 * Math.cos((t * 2 - 0.22) * TAU), 5); sweep.addColorStop(t, css(film(t + 0.12), 0.20 + 0.85 * fan, 0.42 * fan)); }
  disc(R.edge, sweep); disc(R.edge - 0.6, '#05060a');
  g.strokeStyle = sweep; g.lineWidth = 0.4; g.beginPath(); g.arc(0, 0, R.band[1] - 0.15, 0, TAU); g.stroke();
  // the engraving, twice round
  g.fillStyle = css(A, 0.75, 0.22); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 1.75px Arial, Helvetica, sans-serif';
  const line = `${d.text}  ·  ${d.text}  ·  `, rt = (R.band[0] + R.band[1]) / 2 - 0.1;
  for (let i = 0; i < line.length; i++) { g.save(); g.rotate(((i + 0.5) / line.length - 0.25) * TAU); g.fillText(line[i], 0, -rt); g.restore(); }
  // the enamel; the ring's stones, the long ones burning in the first colour, the short ones low in the second
  disc(R.ring + 0.3, rad(R.gem, R.ring, [[0, css(B, 0.05)], [1, css(A, 0.035)]]));
  d.ring.forEach((long, k) => {
    poly(facetCorners(k, long)); g.fillStyle = long ? css(A, 0.34) : css(B, 0.12); g.fill();
    poly(facetCorners(k, long, 0.4)); g.fillStyle = long ? css(A, 0.92, 0.16) : css(B, 0.36); g.fill();
  });
  // the sigil's blades: a facet either side of the ridge, lit from the upper left, the film running along them
  for (const b of d.blades) {
    const { left, right } = bladeEdges(b), e = b.p[0], z = b.p[b.p.length - 1], tx = z[0] - e[0], ty = z[1] - e[1], l = Math.hypot(tx, ty) || 1, lean = (ty * 0.6 + tx * 0.8) / l;
    for (const [side, s] of [[left, 1], [right, -1]] as [number[][], number][]) {
      const lit = 0.5 + 0.5 * lean * s, along = g.createLinearGradient(e[0], -e[1], z[0], -z[1]);
      for (const t of [0, 0.5, 1]) { const q = b.p[Math.round(t * (b.p.length - 1))]; along.addColorStop(t, css(film(0.30 + 0.15 * lean * s + b.tone * 0.22 + Math.hypot(q[0], q[1]) * 0.045), 0.16 + 1.05 * lit * lit, 0.22 * Math.pow(lit, 6))); }
      poly([...b.p, ...side.slice().reverse()]); g.fillStyle = along; g.fill();
    }
  }
  // the collar, broken where the number breaks it
  g.strokeStyle = css(film(0.1), 0.8, 0.25); g.lineWidth = 0.7;
  const gaps = d.gaps.map((q) => [((q.a - q.half) % TAU + TAU) % TAU, q.half * 2]).sort((p, q) => p[0] - q[0]);
  gaps.forEach(([a, w], i) => { const next = gaps[(i + 1) % gaps.length][0] + (i === gaps.length - 1 ? TAU : 0); g.beginPath(); g.arc(0, 0, R.gem + 0.35, a + w - Math.PI / 2, next - Math.PI / 2); g.stroke(); });
  // the gem, its two colours drifting in the dark, and the mark
  disc(R.gem, '#04050a');
  disc(R.gem, rad(0, 10, [[0, css(A, 0.55, 0, 0.9)], [1, css(A, 0.3, 0, 0)]], -5.2, -6.2)); disc(R.gem, rad(0, 10, [[0, css(B, 0.55, 0, 0.9)], [1, css(B, 0.3, 0, 0)]], 5.2, 6.2));
  const chrome = g.createLinearGradient(0, -4.3, 0, 4.3); for (const [t, c] of [[0, '#7f8ea6'], [0.30, '#f7fbff'], [0.48, '#ffffff'], [0.52, '#1c2636'], [0.72, '#8fa3c0'], [1, '#eef4fb']] as [number, string][]) chrome.addColorStop(t, c);
  drawOcMark(g, -R.mark / 2, -4.6, R.mark, 9.2, chrome);
  g.restore();
}
