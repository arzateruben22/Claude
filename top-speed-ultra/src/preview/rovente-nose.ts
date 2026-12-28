// The Rovente's face, the answer to its transom (rovente-tail.ts): each side a deep dark slot between two red blades,
// three white arrows in it pointing to the middle under a hard painted eyelid; a V beak; a red fang from the upper blade's
// inner end down to the ground, a gold line round the mouth between the two; sabres and a winglet outside each fang; black
// honeycomb behind. The body's skin is cut along noseCut and
// everything here is placed by hand (rigid) in the car's frame, on skin(x, y), the depth of the uncut nose there.
import { BufferAttribute } from 'three';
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
export const creaseX = (z: number) => lerp(0.25, 0.4, clamp((z + 2.4) / 1.05, 0, 1)) + 0.07 * clamp((z + 1.6) / 0.45, 0, 1);
export const creaseDrop = (z: number, a: number) => {
  const d = a - creaseX(z);
  if (d <= 0 || d > 0.27) return 0;
  return 0.036 * (1 - sstep(-1.62, -1.36, z)) * Math.min(1, d / 0.024) * (1 - sstep(0.1, 0.27, d));
};
// ---- the bonnet's folds: two crisp ridges on that crease, flat panels in from them to a sharp crease down the middle, and
// the fenders' tops folded to an edge. The nose's cut and everything placed on it lies ahead of where they begin.
const foldIn = (z: number) => sstep(-2.2, -1.95, z), RISE = 0.002, SPINE = 0.046, HOLLOW = 0.034;
const fendIn = (z: number) => sstep(-2.04, -1.88, z) * (1 - sstep(-1.0, -0.55, z));
/** the fender's edge, z to |x|, from the shoulder's half-width and its roll */
export const fenderEdge = (Ws: number, roll: number) => Ws - 0.62 * roll;
/** the deck's height ahead of the screen. C and Fh: its middle and its crest as they were; dome: the nose's middle ridge */
export const bonnet = (z: number, a: number, Ws: number, roll: number, drop: number, C: number, Fh: number, crown: number, dome: (a: number) => number) => {
  const xF = Ws - roll, xe = fenderEdge(Ws, roll), Ys = Fh - drop, wf = fendIn(z), wh = foldIn(z), xr = creaseX(z);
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
  const spine = SPINE * sstep(-2.0, -1.65, z) * (1 - sstep(-1.4, -1.16, z)) * Math.max(0, 1 - a / (0.8 * xr)) ** 1.25;
  const back = 1 - sstep(-1.3, -1.15, z);
  return lerp(y, lerp(C + dome(a), bowl(xr) + dome(a), a / xr) + rise * (a / xr) - HOLLOW * (1 - sstep(-1.5, -1.3, z)) * Math.sin(Math.PI * a / xr) - 0.007 * (a / xr) * (1 - sstep(-1.8, -1.6, z)), wh * back) + spine;
};
// the bonnet's nostrils: one black drop each side in that fold, its straight edge along the ridge, drawn out to a point toward
// the beak and round and wide at the back. z to the opening's width
const VZ0 = -2.14, VZ1 = -1.53, ventIn = (z: number) => creaseX(z) + 0.026;
const ventW = (z: number) => { const v = clamp((z - VZ0) / (VZ1 - VZ0), 0, 1); return 0.155 * (v ** 1.15 * (1 - v) ** 0.5) / 0.366; };
/** over 0 inside a nostril's hole in the skin (from above): a little inside its outline, which a black rim draws clean */
export const ventCut = (ax: number, z: number) => Math.min(ax - ventIn(z), ventIn(z) + ventW(z) - ax, z - VZ0, VZ1 - z) - 0.003 + 0.002 * (1 - sstep(VZ0, VZ0 + 0.05, z));
/** over 0 inside the face's opening (front view, before the warp; metres, roughly), under 0 where the skin stays */
export const noseCut = (ax: number, y: number) => Math.min((brow(Math.min(ax, X1)) - y) * 0.94, jamb(y) - ax);

// the black wedge from behind the lamp's outer end back over the fender: a slot from one point to another, broadest near the
// front (|x|, z)
const WT = [0.805, -1.5], WZ0 = -1.93, WI = [0.868, -1], WO = [0.868, 1];
const wedgeX = (e: number[], z: number) => { const v = clamp((z - WZ0) / (WT[1] - WZ0), 0, 1); return lerp(e[0], WT[0], v) + e[1] * 0.021 * Math.sin(Math.PI * v ** 0.62) ** 1.1; };
/** over 0 where the skin is taken away under that wedge (from above), a little inside its edges */
export const wedgeCut = (ax: number, z: number) => Math.min(ax - wedgeX(WI, z), wedgeX(WO, z) - ax, z - WZ0, WT[1] - z) - 0.0005;

// ---- the cheek ahead of the wheel. Its foot: one sweep from the wheel arch down and ahead to the winglet, z to y; the
// tyre shows behind it
const FZ0 = -2.26, FZ1 = -1.69;
const foot = (z: number) => 0.195 + 0.2 * clamp((z - FZ0) / (FZ1 - FZ0), 0, 1) ** 1.8;
// three slots over it, parallel, leaning back, pointed at both ends: each its front point (z, y) and its length
const SLOTS = [[-2.075, 0.435, 0.38], [-2.05, 0.347, 0.35], [-2.02, 0.262, 0.3]], SD = [0.826, 0.564];
const slotW = (u: number) => 0.045 * Math.sin(Math.PI * clamp(u, 0, 1) ** 0.8) ** 1.15, slotBow = (u: number) => -0.02 * Math.sin(Math.PI * clamp(u, 0, 1));
/** over 0 where the cheek's skin is taken away: under its foot, and in the slots (from the side: z, y) */
export const cheekFoot = foot(FZ1);
export const cheekCut = (z: number, y: number) => {
  let f = foot(z) - y;
  if (z > FZ1 + 0.1) return -1;
  for (const [z0, y0, len] of SLOTS) {
    const a = z - z0, b = y - y0, s = a * SD[0] + b * SD[1], u = s / len, h = b * SD[0] - a * SD[1] - slotBow(u);
    if (u > 0 && u < 1) f = Math.max(f, Math.min(h, slotW(u) - h, s, len - s) - 0.0005);
  }
  return f;
};

type Black = (rows: V3[][]) => void;
type Place = (x: number, y: number, z: number) => V3;

/** a nostril: a duct let into the bonnet. A lip in the car's paint rolls over the cut skin into it, its carbon walls lean in and
 *  go down about 10 cm to a honeycomb floor */
function nostril(p: Place, top: (ax: number, z: number) => V3, high: boolean, well: V3, add: (key: string, rows: V3[][], ring: boolean) => void) {
  const N = high ? 22 : 14, zs = Array.from({ length: N + 1 }, (_, i) => lerp(VZ0, VZ1, 0.5 - 0.5 * Math.cos(Math.PI * i / N)));
  // its outline moved in by `inset` (out if negative), `dy` over the skin there: up the ridge's side, back down the other
  const loop = (inset: number, dy: number) => {
    const side = (u: number) => zs.map((z) => {
      // (the back wall slopes forward and stays ahead of the wheel arch, whose radius is well.x, and the floor comes up toward the lamp's bowl)
      const deep = Math.max(0, -dy - 0.007), w = ventW(z), k = Math.min(inset, 0.42 * w);
      const zz = lerp(VZ0 + inset * 2.2, VZ1 - inset - 1.75 * deep, (z - VZ0) / (VZ1 - VZ0)), q = top(ventIn(z) + (u ? w - k : k), z);
      const o = p(q.x, q.y + dy + deep * 0.62 * (1 - sstep(-2.08, -1.84, zz)), zz), h = o.y - well.y;
      if (deep > 0 && h < well.x) o.z = Math.min(o.z, well.z - Math.sqrt(well.x * well.x - h * h));
      return o;
    });
    const a = side(0), b = side(1).reverse(); return [...a, ...b, a[0]];
  };
  add('paint', [loop(-0.009, -0.0015), loop(-0.005, 0.0035), loop(0, 0.0045), loop(0.004, 0.001), loop(0.0055, -0.007)], true);
  add('carbon', [loop(0.0055, -0.006), loop(0.0105, -0.034), loop(0.0145, -0.066), loop(0.02, -0.1)], true);
  const f = loop(0.0195, -0.097), M = 2 * N + 1;
  add('scoopMesh', [f.slice(0, N + 1), Array.from({ length: N + 1 }, (_, i) => f[M - i])], false);
}

type Sheet = (key: string, rows: V3[][], uv?: number) => void;

/** the cheek's three slots, sunk 2 cm: a fine dark rim over the cut, carbon walls, a black floor; and its foot's thickness */
function cheekParts(p: Place, side: (z: number, y: number) => V3, black: Black, one: Sheet, both: Sheet) {
  const N = 13;
  for (const [z0, y0, len] of SLOTS) {
    // h across the slot from its lower edge (k) and beyond (e), o out from the skin
    const line = (k: number, e: number, o: number) => Array.from({ length: N + 1 }, (_, i) => {
      const u = i / N, w = slotW(u), f = Math.min(1, w / 0.02), h = slotBow(u) + k * w + e * f, q = side(z0 + SD[0] * len * u - SD[1] * h, y0 + SD[1] * len * u + SD[0] * h);
      return p(q.x + (o < 0 ? o * f : o), q.y, q.z);
    });
    black([line(0, -0.0025, 0.0024), line(0, 0.002, -0.004)]);
    black([line(1, 0.0025, 0.0024), line(1, -0.002, -0.004)]);
    both('liner', [line(0, 0.002, -0.004), line(0, 0.004, -0.022)], 0.15);
    both('liner', [line(1, -0.002, -0.004), line(1, -0.004, -0.022)], 0.15);
    black([line(0, 0.002, -0.022), line(1, -0.002, -0.022)]);
  }
  // (from the fender's own front corner)
  let zf = -2.42; while (zf < -1.9 && Math.abs(side(zf, foot(zf) + 0.004).x) < 0.866) zf += 0.004;
  const at = (i: number) => { const z = lerp(zf, FZ1, i / 20); return side(z, foot(z) + 0.004).setY(foot(z)); };
  // (d: out from the skin, square to it in plan, as it turns round the corner)
  const edge = (d: number, dy: number) => Array.from({ length: 21 }, (_, i) => { const q = at(i), t = at(i + 1).sub(at(i - 1)).setY(0).normalize(); return p(q.x + d * t.z, q.y + dy, q.z - d * t.x); });
  one('paint', [edge(0.001, 0.007), edge(-0.0005, 0.001)], 1);
  both('paint', [edge(-0.0005, 0.001), edge(-0.024, 0)], 1);
  black([edge(-0.024, 0), edge(-0.028, 0.05)]);
  // the cheek's lower front corner, laid smooth over the skin where it turns under
  const turn = (v: number) => { const y = lerp(foot(zf) + 0.001, 0.4, v), x0 = 0.862 + 0.03 * sstep(0.2, 0.4, y); let z = -2.42; while (z < -2.14 && Math.abs(side(z, y).x) < x0) z += 0.003; return { y, z }; };
  const cols = Array.from({ length: 9 }, (_, i) => turn(i / 8));
  one('paint', Array.from({ length: 7 }, (_, k) => cols.map(({ y, z }) => {
    const at2 = (q: number) => side(q, Math.max(y, foot(q) + 0.001)), zz = lerp(z, -2.1, k / 6), q = at2(zz), t = at2(zz + 0.012).sub(at2(zz - 0.012)).setY(0).normalize(), d = 0.0022 * (1 - sstep(0.7, 1, k / 6));
    return p(q.x + d * t.z, q.y, q.z - d * t.x);
  })), 1);
}

/** the wedge behind the lamp: a slot too, sunk 2 cm, its walls carbon; both ends drawn to a point */
function lampWedge(p: Place, top: (ax: number, z: number) => V3, black: Black, both: Sheet) {
  const N = 13;
  const line = (k: number, e: number, o: number) => Array.from({ length: N + 1 }, (_, i) => {
    const v = i / N, z = lerp(WZ0, WT[1], v), a = wedgeX(WI, z), b = wedgeX(WO, z), f = Math.min(1, (b - a) / 0.02), q = top(lerp(a, b, k) + e * f, z);
    return p(q.x, q.y + (o < 0 ? o * f : o), q.z);
  });
  black([line(0, -0.003, 0.0015), line(0, 0.002, -0.004)]);
  black([line(1, 0.003, 0.0015), line(1, -0.002, -0.004)]);
  both('liner', [line(0, 0.002, -0.004), line(0, 0.004, -0.022)], 0.15);
  both('liner', [line(1, -0.002, -0.004), line(1, -0.004, -0.022)], 0.15);
  black([line(0, 0.002, -0.022), line(1, -0.002, -0.022)]);
}

export function roventeNose(kit: Kit, skin: (ax: number, y: number) => number, top: (ax: number, z: number) => V3, side: (z: number, y: number) => V3, high: boolean, led: Strip, beam: V3, well: V3) {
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
    nostril(p, top, high, well, (key, rows, ring) => {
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
    const flank = facing(sd, 0, -0.3), roof = facing(0, 1, -0.2);
    cheekParts(p, side, (rows) => flank('rubber', rows), flank, both);
    lampWedge(p, top, (rows) => roof('rubber', rows), both);

    // the black behind everything, from under the brow to the floor and in from the fender
    const back = (y: number, d: number) => row((u) => { const x = X1 * u, b = brow(x); return p(x, Math.max(Math.min(y, b - 0.03), x > 0.5 ? 0.075 + 0.128 * ((x - 0.5) / 0.375) ** 1.7 : 0), Math.max(zBrow(x) + 0.05, zBrow(x) * 0.35 + skin(0, 0.3) * 0.65 + d)); });
    black([row((u) => p(X1 * u, brow(X1 * u) - 0.02, zBrow(X1 * u) + 0.045)), back(1, 0.24), back(0.36, 0.25), back(0.1, 0.26)]);

    // the upper blade: the bonnet runs on past its cut to a thin edge over the slot
    const root = row((u) => { const x = X1 * u, y = brow(x) + 0.03; return p(x, y - 0.003, skin(x, y)); });
    // (outside the beak it folds down as a hard eyelid over the lamp, deepest at the nose, so the eye is cut at a slant)
    const fold = (d: number, dy = 0) => row((u) => { const x = X1 * u; return p(x, brow(x) - 0.006 - lid(x) + dy, zE(x) + (0.22 + 0.02 * clamp((x - 0.27) / 0.075, 0, 1)) * out(x) + d); });
    // (every crease with a narrow bevel, so the light catches it)
    const lipB = row((u) => { const x = X1 * u; return p(x, brow(x) - 0.0025, zE(x) + 0.004); }), lipC = row((u) => { const x = X1 * u; return p(x, brow(x) - 0.007, zE(x)); });
    bands('paint', [root, lipB, lipC, fold(0)], 1);
    black([fold(0), fold(0.032, -0.008), fold(0.24, 0.02)]);
    // the fender's own edge, turned in beside the slot and down to the splitter
    // (it closes to one point where the bonnet's blade meets it)
    const py = (u: number) => lerp(0.648, 0.195, u);
    const hl = (u: number) => { const y = py(u), x = Math.min(jamb(y) + 0.03, 0.925); return p(x, y, skin(x, y) + 0.002); };
    const heel = row(hl);
    const post = (dx: number, d: number) => row((u) => { const y = py(u), x = jamb(y); return hl(u).lerp(p(x + dx, y, skin(Math.min(x, 0.9), y) + d), sstep(0, 0.2, u)); });
    bands('paint', [heel, post(-0.004, -0.026), post(-0.03, 0.002)], 1);
    black([post(-0.03, 0.002), post(-0.035, 0.22).map((q, i) => v3(q.x, Math.min(q.y, 0.56 - 0.001 * i), q.z))]);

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
    black([beak(1), beak(1).map((q) => v3(q.x, q.y + 0.03, q.z + 0.2))]);

    // (its side closed back to the wall, so nothing shows between the brow, the fang and the bonnet)
    { const e = [-0.03, 0, 0.5, 1].map((t) => beak(t)[20]); const e2 = e.map((q) => v3(q.x, q.y, q.z + 0.07)); both('paint', [e, e2], 1); black([e2, e.map((q) => v3(q.x, q.y, q.z + 0.3))]); }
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
    for (let j = 0; j < 5; j++) { const f = fr.map((r) => [r[j], r[j + 1]]); if (j % 4) sheet('paint', f, 1); else both('rubber', f); }
    both('paint', [[fr[0][0], fr[0][1], fr[0][2]], [fr[0][5], fr[0][4], fr[0][3]]], 1);

    // honeycomb: the middle mouth and the outer one
    const mesh = (x0: (t: number) => number, x1: (t: number) => number, y0: (x: number) => number, y1: (x: number) => number, zs: (x: number) => number) => {
      const r = (t: number) => row((u) => { const x = lerp(x0(t), x1(t), u); return p(x, lerp(y0(x), y1(x), t), zs(x)); }, 14);
      const rs = [r(0), r(0.33), r(0.66), r(1)];
      both('grille', rs, 1);
      black(rs.map((l) => l.map((q) => v3(q.x, q.y, q.z + 0.012))));   // (black close behind it: one dark shape)
    };
    const zm = (x: number) => lerp(skin(0, 0.3), skin(0.485, 0.3), (x / 0.485) ** 2);
    mesh(() => 0, (t) => lerp(0.345, 0.45, t), (x) => wing(x) + 0.03, (x) => bladeY(x) - 0.004, (x) => zm(x) + 0.25);
    mesh((t) => lerp(0.345, 0.45, t), () => 0.87, (x) => wing(x) + 0.002, (x) => bladeY(x) - 0.004, (x) => skin(Math.min(x, 0.88), 0.3) + 0.17);
    // (no black hangs below the blade or the cheek's foot)
    const hem = (x: number, y: number) => Math.max(y, bladeY(x) + 0.02 * sstep(0.7, 0.8, x));
    black([0.2, 0.075].map((y) => row((u) => { const x = lerp(0.4, 0.86, u); return p(x, hem(x, y), skin(Math.min(x, 0.88), 0.3) + 0.175); })));
    // (one black wall behind both, and the step between the two closed at the fang)
    black([0.42, 0.2, 0.075].map((y) => row((u) => { const x = 0.85 * u; return p(x, Math.max(y, bladeY(x) + 0.2 * sstep(0.6, 0.78, x)), Math.max(zm(Math.min(x, 0.485)), skin(x, 0.3)) + 0.36); })));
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
      const e = (k: number, dy: number) => row((u) => { const x = XW * u, z0 = lead(x), c = Math.max(0.004, (inner(x) - z0) * (1 - sstep(0.74, 1, u))); return p(x, bladeY(x) + dy * (1 - 0.8 * sstep(0.7, 1, u)), z0 + k * c); }, N2);
      bands('carbon', [e(1, 0), e(0.3, 0), e(0.07, -0.002), e(0, -0.012)], 0.4);
      bands('carbon', [e(0, -0.012), e(0.1, -0.02), e(1, -0.02)], 0.4);
      // (black from its back edge in under the car)
      black([e(0.98, -0.004).map((q) => (Math.abs(q.x) > 0.66 ? v3(sd * 0.66, q.y, q.z) : q)), row((u) => p(0.6 * u, 0.1, -2), N2)]);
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
