// The Rovente's face (the owner, 2026-12-27: "go off something more like this. but keep the agressive front hood we have"):
// one smooth skin with three openings cut into it each side, a slim lamp with three arrows, the wide mouth, a corner intake;
// the painted strut between the last two is the skin that is left. One gold line under the lamps, a thin carbon lip. The bonnet
// in flat planes with its two ducts. Everything set into the skin is placed by hand (rigid) in the car's frame, on
// skin(x, y), the depth of the uncut nose there.
import { cornerCut, lipLine, lowerFace, mouthCut } from './rovente-mouth';
import { BufferAttribute } from 'three';
import { clamp, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
// one smooth sweep through its points
const sweep = (k: [number, number][]) => {
  const n = k.length, h = k.slice(1).map((p, i) => p[0] - k[i][0]), d = k.slice(1).map((p, i) => (p[1] - k[i][1]) / h[i]);
  const m = k.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : (d[i - 1] * h[i] + d[i] * h[i - 1]) / (h[i - 1] + h[i])));
  return (x: number) => { let i = 0; while (i < n - 2 && x > k[i + 1][0]) i++; const t = clamp((x - k[i][0]) / h[i], 0, 1), u = 1 - t; return k[i][1] * u * u * (1 + 2 * t) + k[i + 1][1] * t * t * (3 - 2 * t) + h[i] * (m[i] * t * u * u - m[i + 1] * t * t * u); };
};

// ---- the openings, in the front view (|x|, y, metres)
/** the gold line's height: one calm arc under the nose's edge, lowest in the middle, and out under the lamp */
export const gold = (ax: number) => 0.286 + 0.03 * (1 - Math.exp(-(Math.sqrt(ax * ax + 0.02) - 0.1414) / 0.16)) + 0.034 * clamp(ax / 0.88, 0, 1) ** 1.5;
const GOLD1 = 0.885;
// the lamp: pointed at both ends, its lower edge along the gold line, its outer end drawn up over the fender
export const LX0 = 0.3, LX1 = 0.935;
export const lampLo = sweep([[LX0, 0.334], [0.45, 0.34], [0.6, 0.349], [0.74, 0.364], [0.85, 0.406], [LX1, 0.502]]);
export const lampUp = sweep([[LX0, 0.335], [0.4, 0.377], [0.55, 0.425], [0.72, 0.464], [0.85, 0.489], [LX1, 0.5035]]);
/** each over 0 inside its opening, under 0 where the skin stays (metres, roughly the distance to its edge) */
export const lampCut = (ax: number, y: number) => Math.min(lampUp(ax) - y, y - lampLo(ax), ax - LX0, LX1 - ax) * 0.95;
/** over 0 where the face's skin is taken away (before the nose's warp, which moves z alone) */
export const faceCut = (ax: number, y: number, z: number) => (z > -1.6 ? -1 : Math.max(lampCut(ax, y), mouthCut(ax, y), cornerCut(ax, y), z < -1.66 ? lipLine(ax) - y : -1));
/** the lamps' soft glow on the bowl behind the arrows, 0 to 1 (car-body.ts paints it into the lamp map's right half) */
export const lampGlow = (u: number, t: number) => {
  const x = lerp(LX0, LX1, u), y = lerp(lampLo(x), lampUp(x), t); let g = 0;
  // (a to b, the glow's strength from 1 at a to e at b)
  const seg = (ax: number, ay: number, bx: number, by: number, e: number) => { const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); g = Math.max(g, 0.7 * lerp(1, e, k) * Math.exp(-Math.hypot(x - ax - k * dx, y - ay - k * dy) / 0.011)); };
  for (let j = 0; j < 3; j++) { const a = arrow(j), m = a.tip + a.T / 2; for (const e of [a.h, -a.h]) seg(m, a.y0, a.x, a.y0 + e, 0.25); }
  return g * sstep(0, 0.12, u) * (1 - sstep(0.88, 0.97, u)) * sstep(0, 0.14, t) * (1 - sstep(0.86, 1, t));
};
// the three arrows: one clean upright chevron three times, evenly spaced, growing outward, pointing to the nose: its tip and
// thickness T, and the arms' ends at x, h above and below y0; clear of the lamp's edge all round
const arrow = (j: number) => { const tip = [0.69, 0.57, 0.455][j], x = tip + [0.078, 0.066, 0.048][j]; return { x, tip, y0: (lampLo(x) + lampUp(x)) / 2, h: (lampUp(x) - lampLo(x)) / 2 - 0.011, T: [0.029, 0.025, 0.019][j] }; };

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
/** The bonnet in flat planes (the owner, 2026-12-27: "structured not curved"): three straight fold lines a side, each running
 *  from the badge to the screen's foot, and a plane between each two. CREST: where the bonnet turns down to the nose; the
 *  driver sees the road over it, and everything behind it stays under that line of sight. No line across the car there (the
 *  owner's target has none): every fold rolls over it in one arc, ARC metres each way, under where the two straight runs met. */
export const CREST = -2.0;
const FOOT = -1.2;
const ARC = 0.27;
// two straight runs that meet on CREST with slopes a (ahead) and b (behind), as one arc: slope and bend are both even at its ends
const over = (z: number, a: number, b: number) => { const d = z - CREST, u = clamp((d + ARC) / (2 * ARC), 0, 1); return d <= -ARC ? a * d : d >= ARC ? b * d : a * d + (b - a) * 2 * ARC * u * u * u * (1 - u / 2); };
export const innerX = (z: number) => 0.2 + over(Math.min(z, FOOT), 0, -0.1 / (FOOT - CREST));
const TIP = -2.42, SOFT = 0.82, SMOOTH = 0.07;
const broad = (z: number) => 1 - sstep(-1.0, -0.55, z);
const planes = (z: number, a: number, fender: (a: number) => number) => {
  // (each line's height at the nose, on the crest and at the screen's foot)
  const n = z < CREST, t = n ? clamp((z - TIP) / (CREST - TIP), 0, 1) : (z - CREST) / (FOOT - CREST), y = (tip: number, crest: number, foot: number) => crest + over(clamp(z, TIP, FOOT), (crest - tip) / (CREST - TIP), (foot - crest) / (FOOT - CREST));
  const P = [[0, y(0.318, 0.506, 0.632)], [innerX(z), y(0.326, 0.4985, 0.608)], [creaseX(z), y(0.338, 0.501, 0.713)]];
  // (outboard of the outer crease the round fender, its foot drawn to that crease and easing out of it before its crown)
  const xr = P[2][0];
  if (a > xr) { const u = clamp((a - xr) / (SOFT - xr), 0, 1);
    return fender(a) + (P[2][1] - fender(xr)) * (1 - u) * (1 - u) * (1 + 2 * u); }
  // (a hint of crown, 1.5 mm: a dead flat glossy face takes a lamp's light as a whole and flashes)
  for (let i = 1; i < 3; i++) if (a <= P[i][0] || i === 2) { const u = clamp((a - P[i - 1][0]) / (P[i][0] - P[i - 1][0]), 0, 1); return lerp(P[i - 1][1], P[i][1], u) + 0.006 * u * (1 - u) + 0.006 * t * (1 - t) * sstep(0, ARC, Math.abs(z - CREST)); }
  return 0;
};
export const bonnet = (z: number, a: number, Ws: number, roll: number, drop: number, C: number, Fh: number, crown: number, dome: (a: number) => number) => {
  const w = sstep(TIP - 0.05, TIP, z) * (1 - sstep(FOOT - 0.03, FOOT + 0.07, z));
  const old = w < 1 ? round(z, a, Ws, roll, drop, C, Fh, crown, dome) : 0;
  return w > 0 ? lerp(old, planes(z, a, (x) => fender(x, Ws, roll, drop, C, Fh, crown, broad(z)) + dome(x)), w) : old;
};
/** the round fender: v118's slope up from the bonnet, so the driver sees as much road past it, and a broad shoulder down to
 *  the car's side, the two run together in one soft crown (broad 1; 0 behind the wheel, the car's own shoulder) */
const fender = (x: number, Ws: number, roll: number, drop: number, C: number, Fh: number, crown: number, broad: number) => {
  const cap = (r: number) => Fh - drop + drop * Math.sqrt(Math.max(0, 1 - clamp((x - Ws + r) / r, 0, 1) ** 2)), up = C + (Fh - C) * (x / (Ws - roll)) ** crown;
  const own = x <= Ws - roll ? up : cap(roll);
  if (!broad) return own;
  const c = cap(0.3), h = Math.max(0, SMOOTH - Math.abs(up - c)) / SMOOTH;
  return lerp(own, Math.min(up, c) - h * h * SMOOTH / 4, broad);
};
/** the deck's height ahead of the screen. C and Fh: its middle and its crest as they were; dome: the nose's middle ridge */
const round = (z: number, a: number, Ws: number, roll: number, drop: number, C: number, Fh: number, crown: number, dome: (a: number) => number) => {
  const wh = foldIn(z), xr = creaseX(z), bowl = (x: number) => fender(x, Ws, roll, drop, C, Fh, crown, broad(z));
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
// the bonnet's ducts, each a leaf (the owner's target, 2026-12-27): its inner edge along the ridge, a slim rounded point ahead,
// its outer edge bowed, a rounded back; the corners |x|, z, their radius, and how far the edge after each bows out
const LEAF = [[0.366, -1.895, 0.014, 0.004], [0.447, -1.528, 0.045, 0.012], [0.63, -1.502, 0.03, 0.022]];
const VENT = (() => {
  const E = LEAF.map(([x, z, , bow], i) => { const [X, Z] = LEAF[(i + 1) % 3], l = Math.hypot(X - x, Z - z); return (t: number): [number, number] => { const b = 4 * bow * t * (1 - t); return [lerp(x, X, t) - (Z - z) / l * b, lerp(z, Z, t) + (X - x) / l * b]; }; });
  // (each corner an arc from the edge before to the edge after it, through where a circle of its radius would touch them)
  const out: [number, number][] = [], cut = LEAF.map(([x, z, r], i) => { const p = LEAF[(i + 2) % 3], n = LEAF[(i + 1) % 3], a = Math.hypot(p[0] - x, p[1] - z), b = Math.hypot(n[0] - x, n[1] - z), c = ((p[0] - x) * (n[0] - x) + (p[1] - z) * (n[1] - z)) / (a * b), d = r * Math.sqrt((1 + c) / (1 - c)); return [d / a, d / b]; });
  for (let i = 0; i < 3; i++) {
    const A = E[(i + 2) % 3](1 - cut[i][0]), B = E[i](cut[i][1]), O = LEAF[i], K = 6;
    for (let k = 0; k <= K; k++) { const t = k / K, w = [(1 - t) ** 2, 1.4 * t * (1 - t), t * t], q = w[0] + w[1] + w[2]; out.push([(w[0] * A[0] + w[1] * O[0] + w[2] * B[0]) / q, (w[0] * A[1] + w[1] * O[1] + w[2] * B[1]) / q]); }
    const n = i === 1 ? 3 : 5; for (let k = 1; k < n; k++) out.push(E[i](lerp(cut[i][1], 1 - cut[(i + 1) % 3][0], k / n)));
  }
  return out;
})();
const VM = VENT.length;
// each point's inward normal, and the outline moved in by d
const VN = VENT.map((_, i) => { const a = VENT[(i + VM - 1) % VM], b = VENT[(i + 1) % VM], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; });
const ventAt = (d: number) => VENT.map(([x, z], i) => [x + VN[i][0] * d, z + VN[i][1] * d]);
/** over 0 inside a duct's hole in the skin (from above): a little inside its outline, which its lip draws clean */
export const ventCut = (ax: number, z: number) => {
  let d = 1e9, inside = false;
  for (let i = 0, j = VM - 1; i < VM; j = i++) {
    const [x0, z0] = VENT[j], [x1, z1] = VENT[i], dx = x1 - x0, dz = z1 - z0, t = clamp(((ax - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1);
    d = Math.min(d, Math.hypot(ax - x0 - dx * t, z - z0 - dz * t)); if ((z0 > z) !== (z1 > z) && ax < x0 + dx * (z - z0) / dz) inside = !inside;
  }
  return (inside ? d : -d) - 0.001;
};

type Place = (x: number, y: number, z: number) => V3;

/** a duct let into the bonnet: one rolled lip in the car's paint, flat carbon walls down about 10 cm, a honeycomb floor */
function nostril(p: Place, top: (ax: number, z: number) => V3, well: V3, add: (key: string, rows: V3[][], ring: boolean) => void) {
  // the outline moved in by `inset` (out if negative), `dy` over the skin there
  const loop = (inset: number, dy: number) => { const v = ventAt(inset); return [...v, v[0]].map(([x, z]) => {
    // (shallower toward the back; the back walls slope forward and stay ahead of the wheel arch, whose radius is well.x)
    const q = top(x, z), o = p(q.x, q.y + (dy < -0.01 ? dy * lerp(1, 0.4, sstep(-1.75, -1.55, q.z)) : dy), q.z), h = o.y - well.y;
    if (dy < -0.01 && h < well.x) o.z = Math.min(o.z, well.z - Math.sqrt(well.x * well.x - h * h));
    return o;
  }); };
  add('paint', [loop(-0.013, -0.0015), loop(-0.005, 0.0022), loop(0, 0.0016), loop(0.004, -0.004), loop(0.005, -0.009)], true);
  add('carbon', [loop(0.0045, -0.008), loop(0.007, -0.05), loop(0.011, -0.1)], true);
  // (the outer edge's wall in the paint as far down as the driver looks into it, who saw it as a dark sliver under the bonnet's edge)
  const side = (inset: number, dy: number) => { const l = loop(inset, dy); return Array.from({ length: 10 }, (_, k) => l[(24 + k) % VM]); };
  add('wall', [side(0.0042, -0.006), side(0.0062, -0.022), side(0.0082, -0.042)], true);
  // (the floor: from its point back, the outline's two sides paired)
  const f = loop(0.0105, -0.096), A = 3, half = Math.floor(VM / 2);
  add('scoopMesh', [Array.from({ length: half + 1 }, (_, k) => f[(A + k) % VM]), Array.from({ length: half + 1 }, (_, k) => f[(A + VM - k) % VM])], false);
}

export function roventeNose(kit: Kit, skin: (ax: number, y: number) => number, top: (ax: number, z: number) => V3, high: boolean, led: Strip, beam: V3, well: V3) {
  lowerFace(kit, skin, high);
  // a point of the uncut skin seen from ahead (x > 0), moved `off` out along its normal (in, if negative)
  const on = (x: number, y: number, off = 0) => {
    const e = 0.004, z = skin(x, y), a = Math.max(0, x - e), n = v3((skin(x + e, y) - skin(a, y)) / (x + e - a), (skin(x, y + e) - skin(x, y - e)) / (2 * e), -1).normalize();
    const q = v3(x, y, z).addScaledVector(n, off);
    // (what is set in stays behind the skin all round, also where the bonnet's edge turns down)
    if (off < -0.006) q.z = Math.max(q.z, skin(Math.max(0, q.x), q.y) + 0.006 + 0.2 * (-off - 0.006));
    return q;
  };
  for (const sd of [-1, 1]) {
    const p = (x: number, y: number, z: number) => v3(sd * x, y, z), P = (x: number, y: number, off = 0) => { const q = on(x, y, off); q.x *= sd; return q; };
    const lamp = high ? 32 : 20;
    // ---- the lamp: a rolled edge in the paint, black walls down to a black bowl, the three arrows in it
    {
      const ring: [number, number][] = [];
      const at = (i: number) => { const u = i / lamp; return lerp(LX0, LX1, u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)); };
      for (let i = 0; i <= lamp; i++) { const x = at(i); ring.push([x, lampLo(clamp(x, LX0, LX1))]); }
      for (let i = lamp - 1; i > 0; i--) { const x = at(i); ring.push([x, lampUp(clamp(x, LX0, LX1))]); }
      const M = ring.length, out = ring.map((_, i) => { const a = ring[(i + M - 1) % M], b = ring[(i + 1) % M], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
      const w = ring.map(([x], i) => sstep(0, 0.018, lampUp(clamp(x, LX0, LX1)) - lampLo(clamp(x, LX0, LX1))) * (i <= lamp ? lerp(0.4, 1, sstep(0.45, 0.6, x)) : 1));
      const loop = (g0: number, off: number) => Array.from({ length: M + 1 }, (_, i) => { const k = i % M, g = g0 > 0 ? g0 * w[k] : g0 * Math.min(1, w[k] * 2); return P(ring[k][0] + out[k][0] * g, ring[k][1] + out[k][1] * g, off); });
      // (the paint ends on the edge and shades as the skin it lies on: rolled on down inside, a strip 3 mm wide that faced the
      // street lights, it crawled along the lamp's lower side at night as a row of bright dots)
      const out1 = loop(0.004, 0.02), rim = gridGeo([loop(0.008, -0.0012), loop(0.0055, 0.0008), loop(0, 0.001)], { flip: sd < 0 }), rn = rim.attributes.normal, face = loop(0.004, 0).map((q, i) => out1[i].clone().sub(q).normalize());
      for (let i = 0; i < rn.count; i++) { const v = face[i % (M + 1)]; rn.setXYZ(i, v.x, v.y, v.z); }
      kit.add('paint', rim, null, 1);
      for (const flip of [false, true]) { const g = gridGeo([loop(0, 0.0009), loop(-0.001, -0.05)], { flip }), q = g.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, 0, 0.05, -0.999); kit.add('rubber', g, null, 0.24); }
    }
    {
      const C = 28, R = 6, g = gridGeo(Array.from({ length: R + 1 }, (_, k) => Array.from({ length: C + 1 }, (_, i) => { const x = lerp(LX0, LX1, i / C); return P(x, lerp(lampLo(x) - 0.004, lampUp(x) + 0.004, k / R), -0.036); })), { flip: sd < 0 });
      for (let c = 0; c < g.attributes.position.count; c++) { g.attributes.uv.setXY(c, 0.505 + 0.49 * (c % (C + 1)) / C, Math.floor(c / (C + 1)) / R); g.attributes.normal.setXYZ(c, 0, -0.5, -0.86); }
      g.setAttribute('across', new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); kit.add('lamp', g);
    }
    // (its two points, too fine to cut in the skin: black on it)
    for (const [a, b] of [[LX0, LX0 + 0.03], [LX1 - 0.036, LX1]]) for (const flip of [false, true]) {
      const g = gridGeo([lampLo, lampUp].map((f, k) => Array.from({ length: 9 }, (_, i) => { const x = lerp(a, b, i / 8), h = lampUp(x) - lampLo(x); return P(x, f(x) + (k ? -1 : 1) * Math.min(0.0012 + (k ? 0.007 : 0) * (a === LX0 ? i / 8 : 1 - i / 8) ** 2, h / 2), 0.0007); })), { flip }), q = g.attributes.normal;
      for (let i = 0; i < q.count; i++) q.setXYZ(i, 0, 0.05, -0.999); kit.add('rubber', g, null, 0.24);
    }
    // each arrow a flat piece between two edges, needle-sharp where they meet
    // (the lamp map's left half is the tube's section; the signals' own maps take it whole)
    const light = (key: string, a: V3[], b: V3[]) => {
      let g = gridGeo([a, b], {}); if (g.attributes.normal.getZ(1) > 0) g = gridGeo([a, b], { flip: true });
      for (let c = 0; c < a.length * 2; c++) { g.attributes.uv.setXY(c, key === 'lamp' ? 0.25 : 0.5, c < a.length ? 0.02 : 0.98); g.attributes.normal.setXYZ(c, 0, 0.6, -0.8); }
      g.setAttribute('across', new BufferAttribute(new Float32Array(a.length * 6), 3)); kit.add(key, g);
    };
    for (let j = 0; j < 3; j++) {
      const { x, tip, y0, h, T } = arrow(j), ts = [0, 0.2, 0.4, 0.6, 0.8, 1];
      for (const [key, off] of [['lamp', -0.019], [sd < 0 ? 'sigL' : 'sigR', -0.015]] as const) {
        for (const e of [h, -h]) { const edge = (q0: number) => ts.map((t) => P(lerp(q0, x, t), y0 + e * t, off)); light(key, edge(tip), edge(tip + T)); }
      }
      if (sd > 0 && j === 0) beam.copy(P(tip, y0, 0.012));
    }
    nostril(p, top, well, (key, rows, ring) => {
      const g = gridGeo(rows, { flip: sd > 0 });
      if (!ring) { const q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i), q.getZ(i)); }
      // (the walls shaded as upright faces: a sloping one caught the sun as a white glint)
      if (key === 'carbon') { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const v = v3(n.getX(i), Math.min(n.getY(i), 0) - 0.25, n.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
      // (the lip shades nearly as the skin it lies on, its inner side wholly: on its own it lit up at night as a dotted line)
      if (key === 'paint') { const n = g.attributes.normal, w = VM + 1; for (let i = 0; i < n.count; i++) { const [x, z] = VENT[i % w % VM], e = 0.01, a = top(x, z), v = top(x, z + e).sub(a).cross(top(x + e, z).sub(a)).normalize(); v.x *= sd; v.lerp(v3(n.getX(i), n.getY(i), n.getZ(i)), i < 2 * w ? 0.35 : 0).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
      if (key === 'wall') { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const v = v3(n.getX(i), Math.abs(n.getY(i)) + 0.9, n.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
      kit.add(key === 'wall' ? 'paint' : key, g, null, key === 'carbon' ? 0.24 : ring ? 1 : 'keep');
    });
   }
  // ---- the gold line, one ribbon across the car: the badge's gold, which shows without light, and the lit line along its middle
  {
    const m = high ? 48 : 30, half = Array.from({ length: m + 1 }, (_, i) => { const x = GOLD1 * i / m; return [x, gold(x), 1 - 0.93 * sstep(0.9, 1, i / m)]; });
    // (its middle and its lean drawn smooth, so it runs on in one line where it crosses the bonnet's edge)
    const soft = (h: V3[]) => { for (let t = 0; t < 10; t++) { const c = h.map((q) => q.clone()); for (let i = 1; i < m; i++) h[i].addScaledVector(c[i - 1].add(c[i + 1]).multiplyScalar(0.5).sub(c[i]), 0.5); } return h; };
    const mid = soft(half.map(([x, y]) => { const q = on(x, y); q.z = Math.min(q.z, on(x, y - 0.004).z + 0.004); return q; }));
    // (drawing it smooth pulls it back into the nose's round tip, where paint broke through the bar: never behind the skin)
    mid.forEach((q, i) => { q.z = Math.min(q.z, on(half[i][0], half[i][1]).z); });
    const lean = soft(half.map(([x, y]) => on(x, y + 0.006).sub(on(x, y - 0.006)).normalize())), face = soft(half.map(([x, y]) => on(x, y, 1).sub(on(x, y))));
    const row = (k: number, off: number) => { const h = mid.map((q, i) => q.clone().addScaledVector(lean[i], k * half[i][2]).addScaledVector(face[i], off)); return [...h.slice(1).reverse().map((q) => v3(-q.x, q.y, q.z)), ...h]; };
    // (a low bar, its upper side sunk in the paint: lying on it, it came and went where the skin's facets are coarse; it ends under the lit line, whose lower edge it broke into gold dashes from above)
    const g = gridGeo([row(-0.0052, 0.0035), row(0.0082, 0.0035), row(0.0098, -0.005)], {});
    const q = g.attributes.normal; if (q.getZ(2 * m + 1 + m) > 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } }
    for (let c = 0; c < q.count; c++) { g.attributes.uv.setXY(c, 0.955, 0.5); q.setXYZ(c, 0, 0.42, -0.907); }
    kit.add('emblem', g); led(row(0, 0.004), () => v3(0, 0, -1), 0.012, 0.002, 'led', true);
  }
}
