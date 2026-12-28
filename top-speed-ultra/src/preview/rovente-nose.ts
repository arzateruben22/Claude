// The Rovente's face, the answer to its transom (rovente-tail.ts): each side a deep dark slot between two red blades,
// three white arrows in it pointing to the middle under a hard painted eyelid; a V beak; a red fang from the upper blade's
// inner end down to the ground, a gold line round the mouth between the two; sabres and a winglet outside each fang; black
// honeycomb behind. The body's skin is cut along noseCut and
// everything here is placed by hand (rigid) in the car's frame, on skin(x, y), the depth of the uncut nose there.
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import { clamp, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
const front = () => v3(0, 0, -1);
// straight runs between hard corners (the owner, 2026-12-27: "structured not curved")
const poly = (k: [number, number][]) => (x: number) => { let i = 0; while (i < k.length - 2 && x > k[i + 1][0]) i++; return lerp(k[i][1], k[i + 1][1], clamp((x - k[i][0]) / (k[i + 1][0] - k[i][0]), 0, 1)); };

// the bonnet's cut edge: from the beak up and out to the fender, |x| to y
const X1 = 0.905;
const brow = poly([[0, 0.332], [0.33, 0.412], [0.62, 0.508], [X1, 0.638]]);
// the fender's cut edge, y to |x|
const jamb = (y: number) => lerp(0.838, X1, clamp((y - 0.08) / 0.42, 0, 1));
// the lower blade's crest, |x| to y, from its inner point to the fender; and how far the painted eyelid hangs under the brow
const XI = 0.3, low = (x: number) => lerp(0.318, 0.38, (x - XI) / (X1 - XI));
// the wing line's height, |x| to y: from the nose's tip up and out, under the beak and on under the lower blade to its end
const XB = 0.345, wing = poly([[0, 0.218], [XB, 0.303], [X1, 0.366]]);
const lid = poly([[0.27, 0.011], [XB, 0.045], [X1, 0.018]]);
// the three arrows in the bowl (front view, metres), the largest outside, all three on one line: barbs, thickest at the elbow
// (its point at tip, its inner corner at tip + T), the arms run out to points at x, y0 + up and y0 - dn
const axis = (x: number) => lerp(0.332, 0.462, (x - 0.33) / 0.42);
const arrow = (j: number) => {
  const tip = [0.722, 0.594, 0.488][j], y0 = axis(tip), x = tip + [0.108, 0.082, 0.056][j];
  return { x, tip, y0, up: brow(x) - 0.042 - lid(x) - y0, dn: y0 - low(x) - 0.022, T: [0.036, 0.029, 0.023][j] };
};
const NEEDLE = 0.35;
/** the arrows' soft glow on the bowl behind them, 0 to 1, at u across the bowl (from the nose out) and t up it: one field for
 *  all three, dying away toward the arms' points and before the bowl's edges (car-body.ts paints it into the lamp map's right half) */
export const lampGlow = (u: number, t: number) => {
  const x = lerp(XI, X1, u), y = lerp(low(x), brow(x) - 0.03, t); let g = 0;
  // (a to b, the glow's strength from 1 at a to e at b)
  const seg = (ax: number, ay: number, bx: number, by: number, e: number) => { const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); g = Math.max(g, 0.8 * lerp(1, e, k) * Math.exp(-Math.hypot(x - ax - k * dx, y - ay - k * dy) / lerp(0.013, 0.007, k))); };
  for (let j = 0; j < 3; j++) { const a = arrow(j), m = a.tip + a.T / 2; seg(m, a.y0, a.x, a.y0 + a.up, 0.25); seg(m, a.y0, a.x, a.y0 - a.dn, 0.25); if (j === 2) seg(m, a.y0, NEEDLE, axis(NEEDLE), 0.2); }
  return g * sstep(0, 0.12, u) * (1 - sstep(0.88, 0.96, u)) * sstep(0, 0.16, t) * (1 - sstep(0.84, 1, t));
};
// the bonnet's crease each side, from over the fang's root back to the windscreen's foot: z to |x|; the skin folds down
// outboard of it, and the vent lies in that fold
// (ahead of the screen it bears out a little, to the screen's own corner)
export const creaseX = (z: number) => lerp(0.25, 0.47, clamp((z + 2.4) / 1.25, 0, 1));
export const creaseDrop = (z: number, a: number) => {
  const d = a - creaseX(z);
  if (d <= 0 || d > 0.27 || z < CREST) return 0;
  return 0.036 * (1 - sstep(-1.62, -1.36, z)) * Math.max(ahead(z), foldIn(z), 0.12) * Math.min(1, d / 0.024) * (1 - sstep(0.1, 0.27, d));
};
// ---- the bonnet's folds: two crisp ridges on that crease, flat panels in from them to a sharp crease down the middle, and
// the fenders' tops folded to an edge. The nose's cut and everything placed on it lies ahead of where they begin.
// The driver's line of sight touches the bonnet across z -2.1 to -1.92: there it is one smooth surface, so the hood's outline
// against the road is one curve. The ridges run on through it only 4 mm high (under a pixel from the seat); the deep folds, fenders' edges and ducts begin behind it
// and stay under the line of sight.
const ahead = (z: number) => 1 - sstep(-2.2, -2.06, z);
const foldIn = (z: number) => sstep(-1.93, -1.77, z), RISE = 0.002, SPINE = 0.046, HOLLOW = 0.034, ROUND = 0.13;
const fendIn = (z: number) => sstep(-1.93, -1.75, z) * (1 - sstep(-1.0, -0.55, z));
/** the fender's edge, z to |x|, from the shoulder's half-width and its roll */
export const fenderEdge = (Ws: number, roll: number, z: number) => (z < CREST ? Ws - 0.62 * roll : lerp(0.83, 0.735, (z - CREST) / 1.5));
/** The bonnet in flat planes (the owner, 2026-12-27: "structured not curved"): five straight fold lines a side, each a line
 *  from its place on the crest to its place at the screen's foot, and a plane between each two. CREST: the one straight
 *  line across the car where the bonnet turns down to the nose; the driver sees the road over it, and everything behind it
 *  stays under that line of sight. */
export const CREST = -2.0, PEAK = -1.35;
const FOOT = -1.2;
export const innerX = (z: number) => lerp(0.2, 0.1, clamp((z - CREST) / (FOOT - CREST), 0, 1));
const TIP = -2.42, LAMP = -2.33;
const planes = (z: number, a: number, xe: number, Ws: number, Fh: number) => {
  // (each line's height at the nose, on the crest and at the screen's foot)
  const n = z < CREST, t = n ? clamp((z - TIP) / (CREST - TIP), 0, 1) : (z - CREST) / (FOOT - CREST), y = (tip: number, crest: number, foot: number) => (n ? lerp(tip, crest, t) : lerp(crest, foot, t));
  const P = [[0, y(0.388, 0.506, 0.632)], [innerX(z), y(0.364, 0.4985, 0.608)], [creaseX(z), y(0.35, 0.501, 0.713)], [xe, Fh - 0.012], [Ws, Fh - 0.1]];
  // (a hint of crown, 1.5 mm: a dead flat glossy face takes a lamp's light as a whole and flashes)
  for (let i = 1; i < 5; i++) if (a <= P[i][0] || i === 4) { const u = clamp((a - P[i - 1][0]) / (P[i][0] - P[i - 1][0]), 0, 1); return lerp(P[i - 1][1], P[i][1], u) + 0.006 * u * (1 - u) + 0.006 * t * (1 - t); }
  return 0;
};
/** the fender's top line in the side view: straight from the crest up over the wheel, and straight down to the mirror */
export const fenderTop = (z: number, at: (z: number) => number) => (z <= LAMP || z >= -0.6 ? at(z) : z < CREST ? lerp(at(LAMP), at(CREST), (z - LAMP) / (CREST - LAMP)) : z < PEAK ? lerp(at(CREST), 0.866, (z - CREST) / (PEAK - CREST)) : lerp(0.866, at(-0.6), (z - PEAK) / (-0.6 - PEAK)));
export const bonnet = (z: number, a: number, Ws: number, roll: number, drop: number, C: number, Fh: number, crown: number, dome: (a: number) => number) => {
  const w = sstep(TIP - 0.05, TIP, z) * (1 - sstep(FOOT - 0.03, FOOT + 0.07, z));
  const xe = fenderEdge(Ws, roll, z), old = w < 1 ? round(z, a, Ws, roll, drop, C, Fh, crown, dome) : 0;
  return w > 0 ? lerp(old, planes(z, a, xe, Ws, Fh), w) : old;
};
/** the deck's height ahead of the screen. C and Fh: its middle and its crest as they were; dome: the nose's middle ridge */
const round = (z: number, a: number, Ws: number, roll: number, drop: number, C: number, Fh: number, crown: number, dome: (a: number) => number) => {
  const xF = Ws - roll, xe = fenderEdge(Ws, roll, z), Ys = Fh - drop, wf = fendIn(z), wh = foldIn(z), xr = creaseX(z);
  const cap = (x: number) => Ys + drop * Math.sqrt(Math.max(0, 1 - clamp((x - xF) / roll, 0, 1) ** 2));
  const was = (x: number) => (x <= xF ? C + (Fh - C) * (x / xF) ** crown : cap(x));
  const Fe = cap(xe) - 0.004;
  const now = (x: number) => (x <= xe ? C + (Fe - C) * (x / xe) ** (crown + 0.1) : lerp(Fe, Ys, (x - xe) / (Ws - xe)));
  const bowl = (x: number) => (wf > 0 ? lerp(was(x), now(x), wf) : was(x));
  const y = bowl(a) + dome(a), rise = RISE + 0.012 * sstep(-1.75, -1.5, z) * (1 - sstep(-1.35, -1.18, z));
  if (a >= xr) {
    const d = a - xr, fall = (0.036 + 0.022 * sstep(-1.6, -1.48, z)) * wh * (1 - sstep(-1.38, -1.16, z)) * (d < 0.27 ? Math.min(1, d / 0.024) * (1 - sstep(0.1, 0.27, d)) : 0);
    return y - Math.max(creaseDrop(z, a), fall) + (rise - 0.007 * (1 - sstep(-1.8, -1.6, z))) * wh * (1 - Math.min(1, d / 0.024));
  }
  // (the middle crease rounded over ROUND each side: sharp, it split the bonnet into two halves that mirrored different things)
  // (a quartic: slope and bend both meet the flat panel's, so no edge where the rounding begins)
  if (a < ROUND) { const t = (a / ROUND) ** 2; a = lerp(a, ROUND * (3 + 6 * t - t * t) / 8, sstep(-2.42, -2.2, z)); }
  const spine = SPINE * sstep(-2.0, -1.65, z) * (1 - sstep(-1.4, -1.16, z)) * Math.max(0, 1 - a / (0.8 * xr)) ** 1.25;
  const back = 1 - sstep(-1.3, -1.15, z);
  return lerp(bowl(a) + dome(a), lerp(C + dome(a), bowl(xr) + dome(a), a / xr) + rise * (a / xr) - HOLLOW * (1 - sstep(-1.5, -1.3, z)) * Math.sin(Math.PI * a / xr) - 0.007 * (a / xr) * (1 - sstep(-1.8, -1.6, z)), wh * back) + spine;
};
// the bonnet's ducts: a long arrowhead each side, pointing at the beak, one edge along the ridge: its point, its inner barb,
// the notch between the barbs, its outer barb (|x|, z)
const VENT = [[0.369, -1.89], [0.442, -1.515], [0.535, -1.59], [0.665, -1.515]];
// each edge's inward normal, and the outline moved in by d (mitred)
const VN = VENT.map(([x, z], i) => { const [X, Z] = VENT[(i + 1) % 4], l = Math.hypot(X - x, Z - z); return [(Z - z) / l, (x - X) / l]; });
const ventAt = (d: number) => VENT.map(([x, z], i) => { const a = VN[(i + 3) % 4], b = VN[i], k = d / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [x + (a[0] + b[0]) * k, z + (a[1] + b[1]) * k]; });
/** over 0 inside a duct's hole in the skin (from above): a little inside its outline, which its lip draws clean */
export const ventCut = (ax: number, z: number) => { const d = VENT.map(([x, y], i) => (ax - x) * VN[i][0] + (z - y) * VN[i][1]); return Math.min(d[0], d[3], Math.max(d[1], d[2])) - 0.001; };
/** over 0 inside the face's opening (front view, before the warp; metres, roughly), under 0 where the skin stays */
export const noseCut = (ax: number, y: number) => Math.min((brow(Math.min(ax, X1)) - y) * 0.94, jamb(y) - ax);

// the slash from behind the lamp's outer end back over the fender: straight edges, slanted ends, four hard corners (|x|, z)
const WT = [0.808, -1.53], WZ0 = -1.88, WI = -0.0155, WO = 0.0155, WS = 1.5;
const wedgeX = (e: number, z: number) => lerp(0.868, WT[0], (z - WZ0) / (WT[1] - WZ0)) + e;
/** over 0 where the skin is taken away under that slash (from above), a little past its edges */
export const wedgeCut = (ax: number, z: number) => { const e = ax - wedgeX(0, z), q = z - WS * e; return Math.min(e - WI, WO - e, q - WZ0, WT[1] - q) + 0.0008; };

// ---- the cheek ahead of the wheel: three flat facets between hard corners, folded like sheet metal (the owner, 2026-12-27:
// "structured not curved"). Its corners, |x|, y, z in the car's own frame: the front edge (F), the crease (C), the wheel's side (B)
const F0 = v3(0.907, 0.634, -1.9), F1 = v3(0.89, 0.44, -2.122), F2 = v3(0.86, 0.198, -2.108);
const C0 = v3(0.969, 0.606, -1.868), C1 = v3(0.94, 0.42, -2.055), C2 = v3(0.94, 0.203, -2.05);
const B0 = v3(1.002, 0.588, -1.702), B1 = v3(1.0045, 0.4, -1.697);
// (the uncut skin's z before the nose's warp, to the car's frame)
const zCar = poly([[-2.5, -2.3], [-2.4, -2.2], [-2.3, -2.123], [-2.2, -2.062], [-2.1, -2.01], [-2, -1.955], [-1.9, -1.889], [-1.8, -1.8], [-1.6, -1.6]]);
const foot = (z: number) => lerp(C2.y, B1.y, clamp((z - C2.z) / (B1.z - C2.z), 0, 1));
export const cheekFoot = B1.y;
/** over 0 where the skin is taken away: behind the cheek's facets, and under its foot (|x|, z before the warp, y) */
const edgeX = poly([[F2.y, F2.x], [F1.y, F1.x], [F0.y, F0.x]]);
export const cheekCut = (ax: number, zb: number, y: number) => {
  const z = zCar(zb); if (z > -1.6) return -1;
  const head = z < C0.z ? lerp(C0.y, F0.y, clamp((z - C0.z) / (F0.z - C0.z), 0, 1)) : lerp(C0.y, B0.y, clamp((z - C0.z) / (B0.z - C0.z), 0, 1));
  return Math.max(foot(z) - y, Math.min(head - (z < C0.z ? 0.006 : 0.001) - y, brow(Math.min(ax, X1)) - y, B0.z - 0.012 - z, ax - edgeX(y) + 0.06));
};

type Black = (rows: V3[][]) => void;
type Place = (x: number, y: number, z: number) => V3;

/** a duct let into the bonnet: a narrow bevelled lip in the car's paint, flat carbon walls down about 10 cm, a honeycomb floor */
function nostril(p: Place, top: (ax: number, z: number) => V3, well: V3, add: (key: string, rows: V3[][], ring: boolean) => void) {
  const N = 5;
  // the outline moved in by `inset` (out if negative), `dy` over the skin there: one row of points an edge
  const loop = (inset: number, dy: number) => { const v = ventAt(inset); return v.map(([x, z], i) => Array.from({ length: N + 1 }, (_, k) => {
    // (shallower toward the back; the back walls slope forward and stay ahead of the wheel arch, whose radius is well.x)
    const [X, Z] = v[(i + 1) % 4], q = top(lerp(x, X, k / N), lerp(z, Z, k / N)), o = p(q.x, q.y + (dy < -0.01 ? dy * lerp(1, 0.4, sstep(-1.75, -1.55, q.z)) : dy), q.z), h = o.y - well.y;
    if (dy < -0.01 && h < well.x) o.z = Math.min(o.z, well.z - Math.sqrt(well.x * well.x - h * h));
    return o;
  })); };
  const ring = (key: string, rows: V3[][][]) => { for (let i = 0; i < 4; i++) for (let k = 1; k < rows.length; k++) add(key, [rows[k - 1][i], rows[k][i]], true); };
  ring('paint', [loop(-0.012, -0.002), loop(-0.001, 0.0035), loop(0.0025, 0.001), loop(0.003, -0.008)]);
  ring('carbon', [loop(0.003, -0.007), loop(0.005, -0.04), loop(0.008, -0.07), loop(0.012, -0.1)]);
  const [ai, , , oa] = loop(0.01, -0.096);
  add('scoopMesh', [ai, oa.reverse()], false);
}

type Sheet = (key: string, rows: V3[][], uv?: number) => void;

/** the cheek: its three facets with a bevel along every crease, three straight slashes sunk 2 cm through the side one, its edges
 *  turned in, and the black undertray behind its foot. Built for x > 0; put() places it, mirrored on the other side */
function cheekParts(put: (key: string, pos: V3[], nor: V3[], idx: number[]) => void) {
  const mid = (q: V3[]) => q.reduce((a, b) => a.add(b), v3(0, 0, 0)).multiplyScalar(1 / q.length);
  const normal = (q: V3[]) => { const n = v3(0, 0, 0); q.forEach((a, i) => n.add(a.clone().cross(q[(i + 1) % q.length]))); n.normalize(); return n.x < 0 ? n.negate() : n; };
  // a flat piece with holes. Its normals lean out a little to its edges, a hint of crown, so it never flashes as a whole
  const flat = (key: string, ring: V3[], holes: V3[][] = [], crown = 0.12) => {
    const n = normal(ring), u = v3(0, 1, 0).cross(n).normalize(), v = n.clone().cross(u), d2 = (q: V3) => new Vector2(q.dot(u), q.dot(v)), c = mid(ring), r = Math.max(...ring.map((q) => q.distanceTo(c)));
    const all = [ring, ...holes].flat(), tri = ShapeUtils.triangulateShape(ring.map(d2), holes.map((h) => h.map(d2)));
    const idx: number[] = []; for (const [a, b, e] of tri) idx.push(...(all[b].clone().sub(all[a]).cross(all[e].clone().sub(all[a])).dot(n) > 0 ? [a, b, e] : [a, e, b]));
    put(key, all, all.map((q) => n.clone().addScaledVector(q.clone().sub(c), crown / r).normalize()), idx);
  };
  // a four-sided strip that faces `out`
  const strip = (key: string, a: V3, b: V3, c: V3, d: V3, out: V3, n?: V3) => {
    const m = b.clone().sub(a).cross(d.clone().sub(a)); if (m.lengthSq() < 1e-14) m.copy(c.clone().sub(b).cross(d.clone().sub(b))); m.normalize();
    const f = m.dot(out) < 0; if (f) m.negate();
    put(key, [a, b, c, d], [0, 1, 2, 3].map(() => n ?? m), f ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
  };
  const to = (a: V3, b: V3, d: number) => a.clone().add(b.clone().sub(a).setLength(d)), G = 0.0022;
  // (each facet stands back from its creases by half a bevel)
  const c0f = to(C0, F0, G), c1a = to(C1, F1, G).add(v3(0, G, 0)), c1b = to(C1, F1, G).add(v3(0, -G, 0)), f1a = to(F1, F0, G), f1b = to(F1, F2, G), c2f = to(C2, F2, G);
  const c0s = to(C0, B0, G), c1s = to(C1, B1, G), c2s = to(C2, B1, G);
  const upper = [F0, f1a, c1a, c0f], lower = [f1b, F2, c2f, c1b], sideN = normal([c0s, c1s, c2s, B1, B0]);
  flat('paint', upper); flat('paint', lower);
  const nU = normal(upper), nL = normal(lower), half = (a: V3, b: V3) => a.clone().add(b).normalize();
  strip('paint', f1a, c1a, c1b, f1b, nU, half(nU, nL)); strip('paint', c0f, c0s, c1s, c1a, nU, half(nU, sideN)); strip('paint', c1b, c1s, c2s, c2f, nL, half(nL, sideN));
  put('paint', [c1a, c1b, c1s], [0, 1, 2].map(() => half(nU, sideN)), [0, 1, 2]); put('paint', [c1a, c1b, c1s], [0, 1, 2].map(() => half(nU, sideN)), [0, 2, 1]);
  // the slashes, all along the foot's own line, their ends cut long and sharp
  const o = c2s, at = (z: number, y: number) => v3(o.x - (sideN.y * (y - o.y) + sideN.z * (z - o.z)) / sideN.x, y, z), k = (B1.y - C2.y) / (B1.z - C2.z);
  const slash = (z0: number, z1: number, up: number, g: number, deep = 0) => {
    const W = 0.031, lean = 1.6, y = (z: number, t: number) => foot(C2.z) + k * (z - C2.z) + up + t;
    return ([[z0, -W / 2 - g], [z1, -W / 2 - g], [z1, W / 2 + g], [z0, W / 2 + g]] as number[][]).map(([z, t], i) => { const zz = z + lean * t + (i === 0 || i === 3 ? -g : g); return at(zz, y(zz, t)).addScaledVector(sideN, -deep); });
  };
  const cuts: [number, number, number][] = [[-1.99, -1.757, 0.06], [-1.99, -1.757, 0.124], [-1.965, -1.8, 0.188]];
  flat('paint', [c0s, c1s, c2s, B1, B0], cuts.map(([a, b, h]) => slash(a, b, h, 0.0022)));
  for (const [a, b, h] of cuts) {
    const rim = slash(a, b, h, 0.0022), lip = slash(a, b, h, 0, 0.0025), floor = slash(a, b, h, 0, 0.022), c = mid(floor.map((q) => q.clone()));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, inn = c.clone().sub(rim[i].clone().add(rim[j]).multiplyScalar(0.5)); inn.addScaledVector(sideN, -inn.dot(sideN)).normalize();
      strip('paint', rim[i], rim[j], lip[j], lip[i], half(sideN, inn)); strip('liner', lip[i], lip[j], floor[j], floor[i], inn);
    }
    strip('rubber', floor[0], floor[1], floor[2], floor[3], sideN, v3(0, 0.05, -0.999));
  }
  // its edges turned in: the foot (2.4 cm of visible thickness), the wheel's side and the top (over the skin's cut), the front
  const turn = (a: V3, b: V3, n: V3, inward: V3, depth: number, back = false) => {
    const e = inward.clone().multiplyScalar(0.0025).addScaledVector(n, -0.0025), a1 = a.clone().add(e), b1 = b.clone().add(e), d = n.clone().multiplyScalar(-depth), out = inward.clone().negate();
    strip('paint', a, b, b1, a1, half(n, out)); strip('paint', a1, b1, b1.clone().add(d), a1.clone().add(d), out); if (back) strip('rubber', a1, b1, b1.clone().add(d), a1.clone().add(d), inward);
  };
  const up = v3(0, 1, 0), down = v3(0, -1, 0);
  turn(C2, B1, sideN, up, 0.024, true); turn(F2, C2, nL, up, 0.024, true);
  turn(B0, B1, sideN, v3(0, 0, -1), 0.02); turn(C0, B0, sideN, down, 0.03); turn(F0, C0, nU, down, 0.03);
  // (the front edge: a bevel, a return in the paint, and black from it back beside the lamp and the mouth)
  for (const [a, b, n] of [[F0, F1, nU], [F1, F2, nL]] as V3[][]) {
    const i = v3(-1, 0, 0), a1 = a.clone().add(v3(-0.003, 0, 0.001)), b1 = b.clone().add(v3(-0.003, 0, 0.001)), g = v3(-0.022, 0, 0.03), h = v3(-0.03, 0, 0.23);
    strip('paint', a, b, b1, a1, half(n, v3(-0.4, 0, -1))); strip('paint', a1, b1, b1.clone().add(g), a1.clone().add(g), i);
    const a2 = a1.clone().add(g), b2 = b1.clone().add(g), low = (q: V3) => q.clone().add(h).setY(Math.min(q.y, 0.56)); for (const w of [i, v3(1, 0, 0)]) strip('rubber', a2, b2, low(b2), low(a2), w, v3(0, 0.05, -0.999));
  }
  // the undertray: black from inside the foot across to the tyre's inner side, and down there to one straight edge from the
  // blade back to the wheel's well
  const T = [[F2, C2], [C2, B1]].map(([a, b]) => [a, b].map((q) => [v3(q.x - 0.026, q.y + 0.03, q.z + (q === F2 ? 0.02 : 0)), v3(0.665, q.y + 0.07, q.z), v3(0.665, lerp(0.078, 0.17, clamp((q.z + 2.11) / 0.41, 0, 1)), q.z + (q === B1 ? 0.02 : 0))]));
  for (const [a, b] of T) for (let i = 0; i < 2; i++) for (const w of [1, -1]) strip('rubber', a[i], b[i], b[i + 1], a[i + 1], i ? v3(w, 0, 0) : v3(0, w, 0), v3(0, 0.05, -0.999));
}

/** the slash behind the lamp: sunk 2 cm too, a fine bevel round it in the paint */
function lampWedge(p: Place, top: (ax: number, z: number) => V3, black: Black, both: Sheet) {
  const N = 6, at = (e: number, v: number, o: number) => { const z = lerp(WZ0, WT[1], v) + WS * e, q = top(wedgeX(e, z), z); return p(q.x, q.y + o, q.z); };
  const line = (e: number, o: number, g = 0) => Array.from({ length: N + 1 }, (_, i) => at(e, lerp(-g, 1 + g, i / N), o)), end = (v: number, o: number, g = 0) => [WI - g, WO + g].map((e) => at(e, v, o));
  for (const [e, s] of [[WI, -1], [WO, 1]]) { both('paint', [line(e + s * 0.0035, 0.001, 0.01), line(e, -0.0015)], 1); both('liner', [line(e, -0.0015), line(e - s * 0.002, -0.022)], 0.15); }
  for (const [v, s] of [[0, -1], [1, 1]]) { both('paint', [end(v + s * 0.01, 0.001, 0.0035), end(v, -0.0015)], 1); both('liner', [end(v, -0.0015), end(v, -0.022)], 0.15); }
  black([line(WI, -0.021), line(WO, -0.021)]);
}

export function roventeNose(kit: Kit, skin: (ax: number, y: number) => number, top: (ax: number, z: number) => V3, high: boolean, led: Strip, beam: V3, well: V3) {
  const n = high ? 44 : 26;
  const row = (f: (u: number) => V3, count = n) => Array.from({ length: count + 1 }, (_, i) => f(i / count));
  // the depth of the brow's edge, and how far its blade stands out over the slot
  const zTop = row((u) => v3(0, 0, skin(X1 * u, brow(X1 * u) + 0.012)), 60).map((p) => p.z);
  const zBrow = (x: number) => { const t = clamp(x / X1, 0, 1) * 60, i = Math.min(59, Math.floor(t)); return lerp(zTop[i], zTop[i + 1], t - i); };
  const out = (x: number) => 0.058 + 0.046 * (1 - sstep(0.03, 0.3, x)) - 0.03 * sstep(0.7, X1, x);
  const zAt = (x: number) => skin(Math.min(x, 0.9), 0.4) - 0.034 + 0.02 * sstep(0.7, X1, x);
  const zLow = poly([0.3, 0.6, X1].map((x) => [x, zAt(x) - (x === 0.6 ? 0.012 : 0)]));
  // the bonnet blade's front edge in plan: straight from the nose's tip to the lamp, and straight on to the fender
  const zE = poly([0, XB, 0.62, 0.79, X1].map((x) => [x, zBrow(x) - out(x) - (x > 0.6 && x < 0.8 ? 0.008 : 0)]));
  // the blade under the face, a bat's wing in plan: forward in a V under the beak, a notch at each fang, a second point under
  // the lamp and the ends swept back; its height, rising to the outer points
  const XW = 0.885;
  const lead = poly([[0, -2.555], [0.47, -2.35], [0.59, -2.425], [XW, -2.07]]);
  const bladeY = poly([[0, 0.07], [0.62, 0.075], [XW, 0.195]]);

  for (const sd of [-1, 1]) {
    const p = (x: number, y: number, z: number) => v3(sd * x, y, z);
    // (a flat painted face is shaded with a hint of crown, a few degrees from end to end: a lamp's glint runs along it, where a
    // dead flat one flashed white as a whole)
    const crowned = (key: string, g: ReturnType<typeof gridGeo>, rows: V3[][]) => {
      const R = rows.length, C = rows[0].length; if (key !== 'paint') return g;
      const q = g.attributes.normal, tr = rows[R - 1][C >> 1].clone().sub(rows[0][C >> 1]).normalize(), tc = rows[R >> 1][C - 1].clone().sub(rows[R >> 1][0]).normalize(), v = v3(0, 0, 0);
      if (q.count === R * C) for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const k = i * C + j; v.fromBufferAttribute(q, k).addScaledVector(tr, 0.14 * (2 * i / (R - 1) - 1)).addScaledVector(tc, 0.14 * (2 * j / (C - 1) - 1)).normalize(); q.setXYZ(k, v.x, v.y, v.z); }
      return g;
    };
    const sheet = (key: string, rows: V3[][], uv = 0.24, reverse = false) => kit.add(key, crowned(key, gridGeo(rows, { flip: (sd > 0) !== reverse }), rows), null, uv);
    // each band on its own, so the edge between two of them stays a crease
    const bands = (key: string, rows: V3[][], uv = 0.24, reverse = false) => { for (let i = 1; i < rows.length; i++) sheet(key, [rows[i - 1], rows[i]], uv, reverse); };

    const both = (key: string, rows: V3[][], uv = 0.24) => { sheet(key, rows, uv); sheet(key, rows, uv, true); };
    // the black inside the openings: its normals all face ahead: seen edge-on it mirrored the sky and the neon as grey and purple
    const black = (rows: V3[][]) => { for (const flip of [false, true]) { const g = gridGeo(rows, { flip }), q = g.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, 0, 0.05, -0.999); kit.add('rubber', g, null, 0.24); } };
    nostril(p, top, well, (key, rows, ring) => {
      const g = gridGeo(rows, { flip: sd > 0 });
      if (!ring) { const q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i), q.getZ(i)); }
      // (the walls shaded as upright faces: a sloping one caught the sun as a white glint)
      if (key === 'carbon') { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const v = v3(n.getX(i), Math.min(n.getY(i), 0) - 0.25, n.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
      kit.add(key, g, null, key === 'carbon' ? 0.24 : key === 'paint' ? 1 : 'keep');
    });
    // (the cheek's slots, seen from outside only: one side of each sheet, the one that faces (nx, ny, nz))
    const facing = (nx: number, ny: number, nz: number) => (key: string, rows: V3[][], uv = 0.24) => {
      const g = (flip: boolean) => gridGeo(rows, { flip });
      const probe = g(false), q = probe.attributes.normal, k = rows[0].length >> 1, d = q.getX(k) * nx + q.getY(k) * ny + q.getZ(k) * nz;
      const o = d < 0 ? g(true) : probe; if (key === 'rubber') { const w = o.attributes.normal; for (let i = 0; i < w.count; i++) w.setXYZ(i, 0, 0.05, -0.999); }
      kit.add(key, o, null, uv);
    };
    const roof = facing(0, 1, -0.2);
    cheekParts((key, pos, nor, idx) => {
      const g = new BufferGeometry(), flat = (q: V3[]) => new BufferAttribute(new Float32Array(q.flatMap((w) => [sd * w.x, w.y, w.z])), 3);
      g.setAttribute('position', flat(pos)); g.setAttribute('normal', flat(nor)); g.setIndex(sd > 0 ? idx : [...idx].reverse()); kit.add(key, g, null, key === 'paint' ? 1 : 0.24);
    });
    lampWedge(p, top, (rows) => roof('rubber', rows), both);

    // the black behind everything, from under the brow to the floor and in from the fender
    const back = (y: number, d: number) => row((u) => { const x = X1 * u, b = brow(x); return p(x, Math.max(Math.min(y, b - 0.03), x > 0.5 ? bladeY(x) + 0.22 * sstep(0.56, 0.68, x) : 0), Math.max(zBrow(x) + 0.05, zBrow(x) * 0.35 + skin(0, 0.3) * 0.65 + d)); });
    black([row((u) => p(X1 * u, brow(X1 * u) - 0.02, zBrow(X1 * u) + 0.045)), back(1, 0.24), back(0.36, 0.25), back(0.1, 0.26)]);

    // the upper blade: the bonnet runs on past its cut to a thin edge over the slot
    const root = row((u) => { const x = X1 * u, y = brow(x) + 0.03; return p(x, y - 0.003, skin(x, y)); });
    // (outside the beak it folds down as a hard eyelid over the lamp, deepest at the nose, so the eye is cut at a slant)
    const fold = (d: number, dy = 0) => row((u) => { const x = X1 * u; return p(x, brow(x) - 0.006 - lid(x) + dy, zE(x) + (0.22 + 0.02 * clamp((x - 0.27) / 0.075, 0, 1)) * out(x) + d); });
    // (every crease with a narrow bevel, so the light catches it)
    const lipB = row((u) => { const x = X1 * u; return p(x, brow(x) - 0.0025, zE(x) + 0.004); }), lipC = row((u) => { const x = X1 * u; return p(x, brow(x) - 0.007, zE(x)); });
    bands('paint', [root, lipB, lipC, fold(0)], 1);
    black([fold(0), fold(0.032, -0.008), fold(0.24, 0.02)]);
    // the bowl's black wall, a hand deep behind the arrows
    const wall = (t: number, d: number) => row((u) => { const x = lerp(XI, X1, u); return p(x, lerp(brow(x) - 0.01, low(x) - 0.01, t), lerp(zBrow(x) - 0.01, zLow(x) + 0.02, t) + d); });
    black([wall(0, 0.15), wall(1, 0.15)]);

    // the lower blade
    // (a straight hard edge grown out of the beak and the fang's root, drawn thin to its outer end, which lies inside the
    // cheek, well under its skin; black under it)
    const bl = (k: number, d: number) => row((u) => { const x = lerp(XB - 0.03, X1 - 0.024, u); return p(x, lerp(low(x), wing(x), k), zLow(x) + d + 0.05 * sstep(0.9, 1, u)); });
    bands('paint', [bl(-0.3, 0.045), bl(-0.06, 0.003), bl(0.1, 0), bl(1, 0.012)], 1);
    black([bl(-0.3, 0.045), bl(-0.1, 0.2)]);
    black([bl(1, 0.012), bl(1.1, 0.18)]);

    // the beak: two facets either side of a ridge, drawn down to a point
    // (its lower edge is the wing line, and it comes back to the lower blade's face at its outer end)
    const beak = (t: number) => row((u) => {
      const x = XB * u, y0 = brow(x) - 0.007, z0 = lerp(zE(x) - 0.0008, lerp(zE(0) + 0.05, zLow(XB) - 0.002, u), t);
      return p(x, lerp(y0, wing(x), t), z0);
    }, 20);
    bands('paint', [beak(0).map((q) => v3(q.x, q.y + 0.004, q.z + 0.007)), beak(0), beak(1)], 1);
    // (its underside in paint too, straight back to the honeycomb: from the side a solid keel, from ahead hidden behind its edge)
    sheet('paint', [beak(1), beak(1).map((q) => v3(q.x, q.y, Math.max(q.z + 0.05, skin(0, 0.3) + 0.24)))], 1);

    // (its side closed back to the wall, so nothing shows between the brow, the fang and the bonnet)
    { const e = [-0.03, 0, 0.5, 1].map((t) => beak(t)[20]); const e2 = e.map((q) => v3(q.x, q.y, q.z + 0.018)); both('paint', [e, e2], 1); black([e2, e.map((q) => v3(q.x, q.y, q.z + 0.3))]); }
    // the fang
    const zF = zLow(0.36) + 0.03;
    const fang = (t: number) => {
      const x = lerp(0.352, 0.45, t), w = lerp(0.1, 0.007, t), y = lerp(wing(0.352) + 0.006, 0.074, t);
      const z = lerp(zF, lead(0.45) + 0.016, t);
      // a knife: a sharp ridge set to the outside, a broad facet in to the mouth, a narrow one and a bevel out from it,
      // black behind; the whole section closes to a point at the foot
      const k = lerp(1, 0.14, t);
      return [p(x - w * 0.2, y, z + 0.13 * k), p(x - w, y, z + 0.02 * k), p(x + w * 0.35, y, z - 0.055 * k * sstep(-0.1, 0.3, t)), p(x + w * 0.72, y, z - 0.022 * k), p(x + w * 0.9, y, z + 0.035 * k), p(x + w * 0.2, y, z + 0.13 * k)];
    };
    const fr = Array.from({ length: 15 }, (_, i) => fang(i / 14));
    for (let j = 0; j < 5; j++) { const f = fr.map((r) => [r[j], r[j + 1]]); if (j) sheet('paint', f, 1); else both('rubber', f); }   // (painted to its back edge outside: a wedge, no board behind it)
    both('paint', [[fr[0][0], fr[0][1], fr[0][2]], [fr[0][5], fr[0][4], fr[0][3]]], 1);

    // honeycomb: the middle mouth and the outer one
    const mesh = (x0: (t: number) => number, x1: (t: number) => number, y0: (x: number) => number, y1: (x: number) => number, zs: (x: number) => number) => {
      const r = (t: number) => row((u) => { const x = lerp(x0(t), x1(t), u); return p(x, lerp(y0(x), y1(x), t), zs(x)); }, 14);
      const rs = [r(0), r(0.33), r(0.66), r(1)];
      both('grille', rs, 1);
      // (a smooth black frame along its foot, over the comb's cut cells)
      facing(0, 0, -1)('rubber', [r(1).map((q) => v3(q.x, q.y + 0.02, q.z - 0.004)), r(1).map((q) => v3(q.x, q.y, q.z - 0.007))]);
      black(rs.map((l) => l.map((q) => v3(q.x, q.y, q.z + 0.012))));   // (black close behind it: one dark shape)
    };
    const zm = (x: number) => lerp(skin(0, 0.3), skin(0.485, 0.3), (x / 0.485) ** 2);
    // (the outer mouth's mesh comes forward toward the cheek until it stands on the blade: nothing hangs in sight behind either)
    const outerZ = (x: number) => { const z = skin(Math.min(x, 0.88), 0.3) + 0.17; return lerp(z, Math.min(z, lead(x) + 0.13), sstep(0.5, 0.82, x)); };
    mesh(() => 0, (t) => lerp(0.345, 0.45, t), (x) => wing(x) + 0.03, (x) => bladeY(x) - 0.004, (x) => zm(x) + 0.25);
    mesh((t) => lerp(0.345, 0.37, t), () => 0.828, (x) => wing(x) + 0.002, (x) => bladeY(x) - 0.004, outerZ);
    // (no black hangs below the blade or the cheek's foot)
    const hem = (x: number, y: number) => Math.max(y, bladeY(x) + 0.02 * sstep(0.7, 0.8, x));
    black([0.2, 0.075].map((y) => row((u) => { const x = lerp(0.37, 0.826, u); return p(x, hem(x, y), outerZ(x) + 0.005); })));
    // (one black wall behind both, and the step between the two closed at the fang)
    black([0.42, 0.2, 0.17].map((y) => row((u) => { const x = 0.65 * u; return p(x, y, Math.max(zm(Math.min(x, 0.485)), skin(x, 0.3)) + 0.36); })));
    { const e = (d: number, k: number) => Array.from({ length: 5 }, (_, i) => { const t = i / 4, x = lerp(0.345, 0.45, t); return p(x, lerp(0.4, 0.06, t), lerp(zm(x) + 0.25, skin(x, 0.3) + 0.17, k) + d); }); black([e(-0.002, 0), e(-0.002, 1), e(0.06, 1)]); }

    // a gold line: the badge's gold, which shows without light, and the lit line along its middle
    // (one ribbon from end to end across the nose, so it is closed at the tip; a point at each end)
    const goldLine = (half: V3[], w: (u: number) => number) => {
      const m = half.length - 1, all = [...half.slice(1).reverse().map((q) => v3(-q.x, q.y, q.z)), ...half];
      const wide = (k: number) => all.map((q, i) => { const t = all[Math.min(2 * m, i + 1)].clone().sub(all[Math.max(0, i - 1)]); return q.clone().add(v3(-t.y, t.x, 0).normalize().multiplyScalar(k * w(Math.abs(i - m) / m) / 2)); });
      for (const flip of [false, true]) {
        const g = gridGeo([wide(-1), wide(1)], { flip }), q = g.attributes.normal;
        for (let c = 0; c < q.count; c++) { g.attributes.uv.setXY(c, 0.955, 0.5); q.setXYZ(c, 0, 0.42, -0.907); }
        kit.add('emblem', g);
      }
      led(all.slice(2, -2), front, 0.013, 0.003, 'led', true);
    };

    // the light: the arrows alone, as on the car's back, the largest outermost
    // each a flat piece between two edges, needle-sharp where they meet
    // (the lamp map's left half is the tube's section; the signals' own maps take it whole)
    const light = (key: string, a: V3[], b: V3[], s = 0.25) => {
      let g = gridGeo([a, b], {});
      if (g.attributes.normal.getZ(1) > 0) g = gridGeo([a, b], { flip: true });
      for (let c = 0; c < a.length * 2; c++) { g.attributes.uv.setXY(c, key === 'lamp' ? s : 0.5, c < a.length ? 0.02 : 0.98); g.attributes.normal.setXYZ(c, 0, 0.6, -0.8); }
      g.setAttribute('across', new BufferAttribute(new Float32Array(a.length * 6), 3));
      kit.add(key, g);
    };
    // (three light tubes in the bowl, the barbs of the car's back; the innermost runs out as a long needle toward the nose)
    {
      const g = gridGeo(Array.from({ length: 6 }, (_, k) => row((u) => { const x = lerp(XI, X1, u), t = k / 5; return p(x, lerp(low(x), brow(x) - 0.03, t), lerp(zLow(x) + 0.02, zBrow(x) - 0.01, 0.5 + (t - 0.5) * 0.55) + 0.052); }, 24)), { flip: sd < 0 });
      for (let c = 0; c < g.attributes.position.count; c++) { g.attributes.uv.setXY(c, 0.505 + 0.49 * (c % 25) / 24, Math.floor(c / 25) / 5); g.attributes.normal.setXYZ(c, 0, -0.5, -0.86); }
      g.setAttribute('across', new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      kit.add('lamp', g);
    }
    for (let j = 0; j < 3; j++) {
      const { x, tip, y0, up, dn, T } = arrow(j);
      const at = (q: number, y: number, lift: number) => { const t = (y - low(q)) / (brow(q) - 0.03 - low(q)); return p(q, y, lerp(zLow(q) + 0.02, zBrow(q) - 0.01, 0.5 + (t - 0.5) * 0.55) + 0.03 - lift); };
      const barb = (key: string, lift: number, s: number) => {
        const ts = [0, 0.2, 0.4, 0.6, 0.8, 1];
        for (const e of [up, -dn]) {
          // from the elbow's point and its inner corner to one point at the arm's end, a little bowed
          const edge = (q0: number, bow: number) => ts.map((t) => at(lerp(q0, x, t), y0 + e * (t + bow * t * (1 - t)), lift));
          light(key, edge(tip, 0), edge(tip + T, 0), s);
        }
        if (j === 2) { const nd = (k: number) => ts.map((t) => { const q = lerp(tip + T * 0.5, NEEDLE, t); return at(q, lerp(y0, axis(NEEDLE), t) + k * 0.0075 * (1 - t) ** 0.7, lift + 0.001); }); light(key, nd(-1), nd(1), s); }
      };
      barb('lamp', 0.001, 0.25);
      barb(sd < 0 ? 'sigL' : 'sigR', 0.005, 0.5);
      if (sd > 0 && j === 0) beam.copy(at(tip, y0, 0.03));
    }

    // the blade: one piece of dark carbon, thin, its edge a bevel, the fangs and the sabres standing on it
    {
      const N2 = high ? 48 : 30, inner = (x: number) => Math.max(zm(Math.min(x, 0.485)), skin(Math.min(x, 0.88), 0.3)) + 0.27;
      const e = (k: number, dy: number) => row((u) => { const x = XW * u, z0 = lead(x), c = Math.max(0.004, inner(x) - z0), t = clamp((u - 0.8) / 0.2, 0, 1);
        const q = p(x, bladeY(x) + dy, z0 + k * c); if (!t) return q;
        // (its end runs up into the cheek's foot, one closed piece as wide as the car)
        // (straight up along the cheek's foot: its front edge to the foot's front corner, its back edge to the wheel's side)
        const a = k < 0.3 ? F2.clone().lerp(C2, k / 0.3) : C2.clone().lerp(B1, (k - 0.3) / 0.7 * 0.62);
        return q.lerp(p(a.x - 0.002, a.y + 0.002 + dy * 0.9, a.z - 0.003 * (1 - k)), t); }, N2);
      // (its top matt black, its edge carbon; shaded as if leaning to the viewer, so it doesn't mirror the sky as a slate-grey tray; car.ts darkens it too)
      const deck = [e(1, 0), e(0.3, 0), e(0.07, -0.002), e(0, -0.012)];
      for (let i = 1; i < 3; i++) { const g = gridGeo([deck[i - 1], deck[i]], { flip: sd > 0 }), q = g.attributes.normal; for (let c = 0; c < q.count; c++) q.setXYZ(c, 0, 0.62, -0.785); kit.add('liner', g, null, 0.4); }
      sheet('carbon', [deck[2], deck[3]], 0.4);
      bands('carbon', [e(0, -0.012), e(0.1, -0.02), e(1, -0.02)], 0.4);
      // (the last gap between the outer mouth, the blade and the cheek's foot, closed in black)
      { const a = 0.8; black([[p(a, 0.34, outerZ(a) + 0.03), p(F2.x - 0.02, 0.34, F2.z + 0.08)], [p(a, bladeY(a) - 0.004, outerZ(a) + 0.03), p(F2.x - 0.02, F2.y - 0.01, F2.z + 0.08)]]); }
      // (black from its back edge in under the car)
      black([row((u) => { const x = 0.64 * u; return p(x, bladeY(x) - 0.004, lerp(lead(x), inner(x), 0.98)); }, 12), row((u) => p(0.66 * u, 0.15, -1.93), 12), row((u) => p(0.66 * u, 0.19, -1.8), 12)]);
    }
    // the gold: one line like spread wings, a single dip at the nose's tip, out along the beak's lower edge and the lower
    // blade's to the cheeks
    if (sd > 0) {
      const bk = beak(1), low2 = bl(0, 0), half = row((u) => {
        const x = 0.868 * u, of = (r: V3[], a: number, b: number) => { const k = clamp((x - a) / (b - a), 0, 1) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(k)); return lerp(r[i].z, r[i + 1].z, k - i); };
        return v3(x, wing(x) + 0.003, Math.min(x <= XB ? of(bk, 0, XB) : 9, x >= XB - 0.03 ? of(low2, XB - 0.03, X1 - 0.024) : 9) - 0.014);
      }, 36);
      // (its depth drawn smooth over the joint of the two)
      for (let k = 0; k < 2; k++) { const zz = half.map((q) => q.z); half.forEach((q, i) => { if (i > 1 && i < half.length - 1) q.z = Math.min(q.z + 0.002, (zz[i - 1] + zz[i] + zz[i + 1]) / 3); }); }
      goldLine(half, (u) => 0.021 * (1 - 0.92 * sstep(0.8, 1, u)));
    }
    // a warm film of the lamps' own colour on the paint beside them, shown when they are lit (the back's spill, 'ember')
    const spill = (a: V3[], b: V3[]) => {
      for (const flip of [false, true]) { const g = gridGeo([a, b], { flip }), q = g.attributes.uv; for (let c = 0; c < q.count; c++) q.setXY(c, 0.5 + 0.48 * (c % a.length) / (a.length - 1), c < a.length ? 0.5 : 0.85); kit.add('ember', g); }
    };
    spill(fr.map((r) => r[3].clone().add(v3(sd * 0.002, 0, -0.003))), fr.map((r) => r[2].clone().add(v3(sd * 0.002, 0, -0.003))));
    // two sabres in the car's paint grown out of the lamp's lower edge: each a wide root that draws in to a curved,
    // three-sided spike, black behind, its point on the blade
    for (const [x, W, sweep] of [[0.575, 0.078, 0.06], [0.745, 0.084, 0.082]]) {
      const xt = x + sweep, yt = bladeY(xt) - 0.002;
      const rib = (t: number) => {
        const w = W * (1 - t), ax = x + sweep * t, y = lerp(wing(x) + 0.004, yt, t), r = 1 - t;
        const z = lerp(zLow(x) + 0.026, lead(xt) + 0.06, t), l = zLow(ax - w) - zLow(ax), q = zLow(ax + w) - zLow(ax);
        return [p(ax - w, lerp(wing(x - W) + 0.004, yt, t), z + 0.03 * r + l), p(ax - w * 0.05, y, z - 0.04 * r), p(ax + w, lerp(wing(x + W) + 0.004, yt, t), z + 0.03 * r + q), p(ax + w * 0.1, y, z + 0.075 * r)];
      };
      const rs = Array.from({ length: 9 }, (_, i) => rib(i / 8)), col = (j: number, d = 0) => rs.map((r) => r[j].clone().add(v3(0, 0, -d)));
      // (three-sided: two flat faces and a narrow bevel down the edge between them)
      const eg = (k: number) => rs.map((r) => r[1].clone().lerp(r[k], 0.09).add(v3(0, 0, -0.001)));
      for (const [a, b] of [[col(0), eg(0)], [eg(0), eg(2)], [eg(2), col(2)]]) both('paint', a.map((q, i) => [q, b[i]]), 1);
      black(rs.map((r) => [r[2], r[3]])); black(rs.map((r) => [r[3], r[0]]));
      spill(col(1, 0.003), col(2, 0.003)); spill(col(1, 0.003), col(0, 0.003));
    }
  }
}
