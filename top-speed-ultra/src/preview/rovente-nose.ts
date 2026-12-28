// The Rovente's face (the owner, 2026-12-27: "go off something more like this. but keep the agressive front hood we have"):
// one smooth skin with three openings cut into it each side, a slim lamp with three arrows, the wide mouth, a corner intake;
// the painted strut between the last two is the skin that is left. One gold line under the lamps, a thin carbon lip. The bonnet
// in flat planes with its two ducts. Everything set into the skin is placed by hand (rigid) in the car's frame, on
// skin(x, y), the depth of the uncut nose there.
import { clamp, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
// one smooth sweep through its points
const sweep = (k: [number, number][]) => {
  const n = k.length, h = k.slice(1).map((p, i) => p[0] - k[i][0]), d = k.slice(1).map((p, i) => (p[1] - k[i][1]) / h[i]);
  const m = k.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : (d[i - 1] * h[i] + d[i] * h[i - 1]) / (h[i - 1] + h[i])));
  return (x: number) => { let i = 0; while (i < n - 2 && x > k[i + 1][0]) i++; const t = clamp((x - k[i][0]) / h[i], 0, 1), u = 1 - t; return k[i][1] * u * u * (1 + 2 * t) + k[i + 1][1] * t * t * (3 - 2 * t) + h[i] * (m[i] * t * u * u - m[i + 1] * t * t * u); };
};

// ---- the openings, in the front view (|x|, y, metres)
/** the gold line's height: a V under the nose's point, its corner rounded, and out under the lamp */
export const gold = (ax: number) => 0.262 + 0.05 * (1 - Math.exp(-Math.max(0, Math.sqrt(ax * ax + 0.0036) - 0.06) / 0.16)) + 0.042 * clamp(ax / 0.88, 0, 1) ** 1.5;
// the lamp: pointed at both ends, its lower edge along the gold line, its outer end drawn up over the fender
export const LX0 = 0.3, LX1 = 0.915;
export const lampLo = sweep([[LX0, 0.33], [0.45, 0.338], [0.6, 0.35], [0.74, 0.372], [0.84, 0.413], [LX1, 0.474]]);
export const lampUp = sweep([[LX0, 0.331], [0.4, 0.374], [0.55, 0.418], [0.72, 0.452], [0.84, 0.47], [LX1, 0.476]]);
/** each over 0 inside its opening, under 0 where the skin stays (metres, roughly the distance to its edge) */
export const lampCut = (ax: number, y: number) => Math.min(lampUp(ax) - y, y - lampLo(ax), ax - LX0, LX1 - ax) * 0.95;
export const mouthCut = (_ax: number, _y: number) => -1;
export const cornerCut = (_ax: number, _y: number) => -1;
/** over 0 where the face's skin is taken away (before the nose's warp, which moves z alone) */
export const faceCut = (ax: number, y: number, z: number) => (z > -1.6 ? -1 : Math.max(lampCut(ax, y), mouthCut(ax, y), cornerCut(ax, y)));
/** the lamps' soft glow on the bowl behind the arrows, 0 to 1 (car-body.ts paints it into the lamp map's right half) */
export const lampGlow = (_u: number, _t: number) => 0;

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
const TIP = -2.42;
const planes = (z: number, a: number, xe: number, Ws: number, Fh: number) => {
  // (each line's height at the nose, on the crest and at the screen's foot)
  const n = z < CREST, t = n ? clamp((z - TIP) / (CREST - TIP), 0, 1) : (z - CREST) / (FOOT - CREST), y = (tip: number, crest: number, foot: number) => (n ? lerp(tip, crest, t) : lerp(crest, foot, t));
  const P = [[0, y(0.388, 0.506, 0.632)], [innerX(z), y(0.364, 0.4985, 0.608)], [creaseX(z), y(0.35, 0.501, 0.713)], [xe, Fh - 0.012], [Ws, Fh - 0.1]];
  // (a hint of crown, 1.5 mm: a dead flat glossy face takes a lamp's light as a whole and flashes)
  for (let i = 1; i < 5; i++) if (a <= P[i][0] || i === 4) { const u = clamp((a - P[i - 1][0]) / (P[i][0] - P[i - 1][0]), 0, 1); return lerp(P[i - 1][1], P[i][1], u) + 0.006 * u * (1 - u) + 0.006 * t * (1 - t); }
  return 0;
};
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
  // (the outer edge's wall, i 3, in the paint all the way down: it faces the driver, who saw it as a dark sliver under the bonnet's edge)
  const ring = (key: string, rows: V3[][][]) => { for (let i = 0; i < 4; i++) for (let k = 1; k < rows.length; k++) add(i === 3 ? 'paint' : key, [rows[k - 1][i], rows[k][i]], true); };
  ring('paint', [loop(-0.012, -0.002), loop(-0.001, 0.0035), loop(0.0025, 0.001), loop(0.003, -0.008)]);
  ring('carbon', [loop(0.003, -0.007), loop(0.005, -0.04), loop(0.008, -0.07), loop(0.012, -0.1)]);
  const [ai, , , oa] = loop(0.01, -0.096);
  add('scoopMesh', [ai, oa.reverse()], false);
}

export function roventeNose(kit: Kit, _skin: (ax: number, y: number) => number, top: (ax: number, z: number) => V3, _high: boolean, _led: Strip, _beam: V3, well: V3) {
  for (const sd of [-1, 1]) {
    const p = (x: number, y: number, z: number) => v3(sd * x, y, z);
    nostril(p, top, well, (key, rows, ring) => {
      const g = gridGeo(rows, { flip: sd > 0 });
      if (!ring) { const q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i), q.getZ(i)); }
      // (the walls shaded as upright faces: a sloping one caught the sun as a white glint)
      if (key === 'carbon') { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const v = v3(n.getX(i), Math.min(n.getY(i), 0) - 0.25, n.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
      kit.add(key, g, null, key === 'carbon' ? 0.24 : key === 'paint' ? 1 : 'keep');
    });
  }
}
