// The Rovente's face, the answer to its transom (rovente-tail.ts): each side a deep dark slot between two red blades,
// three white arrows in it pointing to the middle under one bright brow line; a V beak; a red fang from the upper
// blade's inner end down to a stepped splitter; black honeycomb behind. The body's skin is cut along noseCut and
// everything here is placed by hand (rigid) in the car's frame, on skin(x, y), the depth of the uncut nose there.
import { BufferAttribute } from 'three';
import { clamp, curve, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
const front = () => v3(0, 0, -1);

// the bonnet's cut edge: from the beak up and out to the fender, |x| to y
const X1 = 0.905;
const brow = curve([[0, 0.335], [0.14, 0.362], [0.3, 0.408], [0.55, 0.486], [0.76, 0.562], [X1, 0.636]]);
// the fender's cut edge, y to |x|
const jamb = (y: number) => lerp(0.838, X1, sstep(0.08, 0.5, y));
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
const VZ0 = -2.09, VZ1 = -1.6, ventIn = (z: number) => creaseX(z) + 0.012, ventOut = (z: number) => {
  // (a teardrop: a needle ahead, widest near its round back end)
  const t = clamp((z - VZ0) / (VZ1 - VZ0), 0, 1);
  return ventIn(z) + 0.125 * t ** 1.25 * Math.sqrt(1 - t ** 5) / 0.8;
};
/** over 0 inside a bonnet vent's opening (from above) */
export const ventCut = (ax: number, z: number) => Math.min(ax - ventIn(z), ventOut(z) - ax, z - VZ0, VZ1 - z);
// the open slash down the fender's corner, which frees its front edge as a blade: y to z (before the warp) and half its width
const slashZ = (y: number) => lerp(-2.075, -1.955, clamp((y - 0.13) / 0.4, 0, 1)), slashW = (y: number) => 0.03 * (1 - sstep(0.3, 0.52, y)) ** 0.7;
const SY0 = 0.12, SY1 = 0.52;
/** over 0 inside the fender's slash (from the side) */
export const slashCut = (z: number, y: number) => Math.min(slashW(y) - Math.abs(z - slashZ(y)) - 0.001, y - SY0, SY1 - y);
/** over 0 inside the face's opening (front view, before the warp; metres, roughly), under 0 where the skin stays */
export const noseCut = (ax: number, y: number) => Math.min((brow(Math.min(ax, X1)) - y) * 0.94, jamb(y) - ax);

export function roventeNose(kit: Kit, skin: (ax: number, y: number) => number, top: (ax: number, z: number) => V3, side: (z: number, y: number) => V3, high: boolean, led: Strip, beam: V3) {
  const n = high ? 44 : 26;
  const row = (f: (u: number) => V3, count = n) => Array.from({ length: count + 1 }, (_, i) => f(i / count));
  // the depth of the brow's edge, and how far its blade stands out over the slot
  const zTop = row((u) => v3(0, 0, skin(X1 * u, brow(X1 * u) + 0.012)), 60).map((p) => p.z);
  const zBrow = (x: number) => { const t = clamp(x / X1, 0, 1) * 60, i = Math.min(59, Math.floor(t)); return lerp(zTop[i], zTop[i + 1], t - i); };
  const out = (x: number) => 0.058 + 0.05 * (1 - sstep(0, 0.26, x)) - 0.03 * sstep(0.7, X1, x);
  // the lower blade's crest, |x| to y, from its inner point to the fender
  const XI = 0.3, low = (x: number) => lerp(0.3, 0.392, (x - XI) / (X1 - XI));
  const zLow = (x: number) => skin(Math.min(x, 0.9), 0.4) - 0.034 + 0.02 * sstep(0.7, X1, x);
  // the winglets' leading edge in plan: their ends sweep back to a point
  const tipU = (x: number) => clamp((x - 0.76) / 0.18, 0, 1);
  const lipZ = (x: number) => -2.535 + 0.27 * Math.pow(x / 0.96, 1.7) + 0.27 * tipU(x) ** 1.8;

  for (const sd of [-1, 1]) {
    const p = (x: number, y: number, z: number) => v3(sd * x, y, z);
    const sheet = (key: string, rows: V3[][], uv = 0.24, reverse = false) => kit.add(key, gridGeo(rows, { flip: (sd > 0) !== reverse }), null, uv);
    // each band on its own, so the edge between two of them stays a crease
    const bands = (key: string, rows: V3[][], uv = 0.24, reverse = false) => { for (let i = 1; i < rows.length; i++) sheet(key, [rows[i - 1], rows[i]], uv, reverse); };

    const both = (key: string, rows: V3[][], uv = 0.24) => { sheet(key, rows, uv); sheet(key, rows, uv, true); };
    // the black inside the openings: its normals all face ahead: seen edge-on it mirrored the sky and the neon as grey and purple
    const black = (rows: V3[][]) => { for (const flip of [false, true]) { const g = gridGeo(rows, { flip }), q = g.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, 0, 0.05, -0.999); kit.add('rubber', g, null, 0.24); } };
    // the bonnet's vent: a black well under slats that lean back
    {
      const at = (u: number, v: number, dy: number) => { const z = lerp(VZ0, VZ1, v), q = top(lerp(ventIn(z), ventOut(z), u), z); return p(q.x, q.y + dy, q.z); };
      const g = (u0: number, u1: number, v0: number, v1: number, dy0: number, dy1: number, k = 6) => [0, 1].map((i) => Array.from({ length: k + 1 }, (_, j) => at(lerp(u0, u1, j / k), lerp(v0, v1, i ? 1 : 0), i ? dy1 : dy0)));
      const along = (u: number, dy: number) => Array.from({ length: 11 }, (_, j) => at(u, j / 10, dy));
      both('rubber', Array.from({ length: 9 }, (_, i) => Array.from({ length: 5 }, (_, j) => at(j / 4, i / 8, -0.055))));
      for (const u of [0, 1]) both('rubber', [along(u, 0.001), along(u, -0.055)]);
      for (const v of [0, 1]) both('rubber', g(0, 1, v, v, 0.001, -0.055));
    }

    // the black behind everything, from under the brow to the floor and in from the fender
    const back = (y: number, d: number) => row((u) => { const x = X1 * u, b = brow(x); return p(x, Math.min(y, b - 0.03), Math.max(zBrow(x) + 0.05, zBrow(x) * 0.35 + skin(0, 0.3) * 0.65 + d)); });
    black([row((u) => p(X1 * u, brow(X1 * u) - 0.02, zBrow(X1 * u) + 0.03)), back(1, 0.24), back(0.36, 0.25), back(0.1, 0.26)]);

    // the upper blade: the bonnet runs on past its cut to a thin edge over the slot
    const lip = (dy: number, d: number) => row((u) => { const x = X1 * u; return p(x, brow(x) + dy, zBrow(x) + d * out(x)); });
    const root = row((u) => { const x = X1 * u, y = brow(x) + 0.03; return p(x, y - 0.003, skin(x, y)); });
    // (outside the beak it folds down as a hard eyelid over the lamp, deepest at the nose, so the eye is cut at a slant)
    const lid = (x: number) => 0.012 + 0.05 * sstep(0.27, 0.36, x) * (1 - 0.62 * clamp((x - 0.36) / (X1 - 0.36), 0, 1));
    const fold = (d: number, dy = 0) => row((u) => { const x = X1 * u; return p(x, brow(x) - 0.006 - lid(x) + dy, zBrow(x) - (0.98 - 0.3 * sstep(0.27, 0.36, x)) * out(x) + d); });
    bands('paint', [root, lip(-0.006, -1), fold(0)], 1);
    black([fold(0), fold(0.012, -0.012), fold(0.14, 0.01)]);
    // the fender's own edge, turned in beside the slot and down to the splitter
    // (it closes to one point where the bonnet's blade meets it)
    const py = (u: number) => lerp(0.648, 0.085, u);
    const hl = (u: number) => { const y = py(u), x = Math.min(jamb(y) + 0.03, 0.925); return p(x, y, skin(x, y) + 0.002); };
    const heel = row(hl);
    const post = (dx: number, d: number) => row((u) => { const y = py(u), x = jamb(y); return hl(u).lerp(p(x + dx, y, skin(Math.min(x, 0.9), y) + d), sstep(0, 0.2, u)); });
    bands('paint', [heel, post(-0.004, -0.026), post(-0.03, 0.002)], 1);
    black([post(-0.03, 0.002), post(-0.035, 0.22).map((q, i) => v3(q.x, Math.min(q.y, 0.56 - 0.001 * i), q.z))]);

    // the slot's black wall, close behind the arrows, leaning back with the fender
    const wall = (t: number, d: number) => row((u) => { const x = lerp(XI, X1, u); return p(x, lerp(brow(x) - 0.03, low(x), t), lerp(zBrow(x) - 0.01, zLow(x) + 0.02, t) + d); });
    black([wall(0, 0.05), wall(1, 0.05)]);

    // the lower blade
    // (a straight hard edge, deepest by the fang and drawn out to a point at the fender, black under it)
    const bl = (dy: number, d: number) => row((u) => { const x = lerp(XI, X1, u); return p(x, low(x) + dy * lerp(1, 0.16, u), zLow(x) + d); });
    bands('paint', [bl(0.016, 0.12), bl(0, 0), bl(-0.042, 0.026)], 1);
    black([bl(-0.042, 0.026), bl(-0.046, 0.18)]);

    // the beak: two facets either side of a ridge, drawn down to a point
    const XB = 0.3, beak = (t: number) => row((u) => {
      const x = XB * u, y0 = brow(x) - 0.017, y1 = lerp(0.24, 0.382, u ** 0.8), z0 = zBrow(x) - 0.98 * out(x);
      return p(x, lerp(y0, y1, t), z0 + 0.05 * t * (1 - 0.5 * u));
    }, 14);
    sheet('paint', [beak(0), beak(1)], 1);
    black([beak(1), beak(1).map((q) => v3(q.x, q.y + 0.03, q.z + 0.2))]);

    // the fang
    const fang = (t: number) => {
      const x = lerp(0.315, 0.475, t ** 1.25), y = lerp(0.4, 0.05, t), w = lerp(0.062, 0.009, t ** 0.8);
      const z = lerp(zLow(0.33) - 0.012, lipZ(0.47) + 0.085, t ** 1.5);
      // a knife: a sharp ridge set to the outside, a broad facet in to the mouth, a narrow one and a bevel out from it,
      // black behind; the whole section closes to a point at the foot
      const k = lerp(1, 0.18, t ** 0.9);
      return [p(x - w * 0.2, y, z + 0.13 * k), p(x - w, y, z + 0.02 * k), p(x + w * 0.35, y, z - 0.055 * k), p(x + w * 0.72, y, z - 0.022 * k), p(x + w * 0.9, y, z + 0.035 * k), p(x + w * 0.2, y, z + 0.13 * k)];
    };
    const fr = Array.from({ length: 15 }, (_, i) => fang(i / 14));
    for (let j = 0; j < 5; j++) { const f = fr.map((r) => [r[j], r[j + 1]]); if (j % 4) sheet('paint', f, 1); else both('rubber', f); }

    // honeycomb: the middle mouth and the outer one
    const mesh = (x0: (t: number) => number, x1: (t: number) => number, y0: (x: number) => number, y1: (x: number) => number, d: number) => {
      const r = (t: number) => row((u) => { const x = lerp(x0(t), x1(t), u); return p(x, lerp(y0(x), y1(x), t), skin(Math.min(x, 0.88), 0.3) + d); }, 14);
      const rs = [r(0), r(0.33), r(0.66), r(1)];
      both('grille', rs, 1);
      black(rs.map((l) => l.map((q) => v3(q.x, q.y, q.z + 0.012))));   // (black close behind it: one dark shape)
    };
    mesh(() => 0, (t) => lerp(0.33, 0.48, t), () => 0.4, () => 0.058, 0.17);
    mesh((t) => lerp(0.33, 0.48, t), () => 0.87, (x) => low(x) - 0.04, (x) => 0.085 + 0.05 * clamp((x - 0.48) / 0.4, 0, 1), 0.15);
    // the middle mouth's foot: a thin carbon sill close over the road
    { const e = (y: number, d: number) => row((u) => { const x = 0.485 * u; return p(x, y, skin(x, 0.3) + d); }); bands('carbon', [e(0.072, 0.17), e(0.066, 0.135), e(0.056, 0.14), e(0.05, 0.3)], 0.4); }

    // a gold line: the badge's gold, which shows without light, and the lit line along its middle
    const goldLine = (f: (u: number) => V3, w: number | ((u: number) => number), lit: boolean) => {
      const pts = row(f, 30), side = pts.map((_, i) => { const t = pts[Math.min(30, i + 1)].clone().sub(pts[Math.max(0, i - 1)]); return v3(-t.y, t.x, 0).normalize().multiplyScalar((typeof w === 'number' ? w : w(i / 30)) / 2); });
      const a = pts.map((q, i) => q.clone().sub(side[i])), b = pts.map((q, i) => q.clone().add(side[i]));
      for (const flip of [false, true]) {
        const g = gridGeo([a, b], { flip }), q = g.attributes.normal;
        for (let c = 0; c < q.count; c++) { g.attributes.uv.setXY(c, 0.955, 0.5); q.setXYZ(c, 0, 0.42, -0.907); }
        kit.add('emblem', g);
      }
      if (lit) led(pts, front, 0.008, 0.003);
    };

    // the light: the arrows alone, as on the car's back, the largest outermost
    // each a flat piece between two edges, needle-sharp where they meet
    const light = (key: string, a: V3[], b: V3[]) => {
      let g = gridGeo([a, b], {});
      if (g.attributes.normal.getZ(1) > 0) g = gridGeo([a, b], { flip: true });
      // (lit as a glass that leans up at you: white also when it is off)
      for (let c = 0; c < a.length * 2; c++) { g.attributes.uv.setXY(c, 0.5, c < a.length ? 0.32 : 0.68); g.attributes.normal.setXYZ(c, 0, 0.6, -0.8); }
      g.setAttribute('across', new BufferAttribute(new Float32Array(a.length * 6), 3));
      kit.add(key, g);
    };
    // (open arrowheads, no stem, as the back's: three one behind the other, the largest outside, as tall as the slot)
    for (let j = 0; j < 3; j++) {
      const x = 0.888 - 0.128 * j + 0.004 * j * j, roof = brow(x) - 0.012 - lid(x), floor = low(x) + 0.006, mid = (roof + floor) / 2, h = ((roof - floor) / 2) * (1 - 0.06 * j);
      const dx = h * 0.9, tip = x - dx, y0 = mid - 0.004;
      const at = (q: number, y: number, lift: number) => { const t = (y - low(q)) / (brow(q) - 0.03 - low(q)); return p(q, y, lerp(zLow(q) + 0.02, zBrow(q) - 0.01, 0.5 + (t - 0.5) * 0.55) - 0.03 - lift); };
      const chevron = (key: string, w: number, lift: number) => {
        for (const a of [-1, 1]) {
          const ey = mid + a * h, L = Math.hypot(x - tip, ey - y0), m = (w / 2) * L / Math.abs(ey - y0), ts = [0, 0.5, 0.65, 0.8, 0.92, 1];
          // mitred at the point, an even width along the arm, and drawn out to a needle over its last part
          const edge = (k: number) => ts.map((t) => at(lerp(tip, x, t) + k * m * Math.min(1, (1 - t) / 0.5) ** 0.85, lerp(y0, ey, t), lift));
          light(key, edge(-1), edge(1));
        }
      };
      chevron('lamp', 0.034 - 0.005 * j, 0.001);
      chevron(sd < 0 ? 'sigL' : 'sigR', 0.038 - 0.005 * j, 0.005);
      if (sd > 0 && j === 0) beam.copy(at(tip, y0, 0.03));
    }

    // the splitter: a blade with the middle stepped up, a second tier set back on it, a gold line along its edge
    // the middle mouth stays open to the ground; under each side opening a carbon winglet of its own, rising to a point
    {
      const XA = 0.5, XB2 = 0.95, U = (x: number) => (x - XA) / (XB2 - XA);
      const wy = (x: number) => 0.066 + 0.135 * U(x) ** 1.7, wz = (x: number) => lipZ(x) + 0.05 * (1 - U(x)), chord = (x: number) => 0.004 + 0.3 * (1 - U(x)) ** 0.7;
      const e = (k: number, dy: number) => row((u) => { const x = lerp(XA, XB2, u); return p(x, wy(x) + dy * (1 - 0.8 * u) + 0.05 * k * k * (1 - u), wz(x) + k * chord(x)); });
      const top = [e(1, 0.004), e(0.5, 0.004), e(0.06, 0.002), e(0, -0.007)], bot = [e(0, -0.007), e(0.06, -0.016), e(1, -0.012)];
      bands('carbon', top, 0.4); bands('carbon', bot, 0.4);
      both('carbon', [top.map((r) => r[0]), [bot[2][0], bot[2][0], bot[1][0], bot[0][0]]], 0.4);
      // the black floor behind it, in to the fang and back under the car
      black([e(1, 0), row((u) => p(lerp(0.44, 0.93, u), 0.075 + 0.05 * u, -1.96))]);
      // a short gold edge on the point
      goldLine((u) => { const x = lerp(0.845, XB2, u); return p(x, wy(x) - 0.001, wz(x) - 0.003); }, (u) => 0.013 * (1 - u) ** 0.7 * Math.min(1, u * 6), false);
    }
    // the gold: round the middle mouth, up the fang's inner edge and along under the beak's V, as it lines the arch behind
    {
      const pb = (u: number) => { const q = beak(1)[Math.round(clamp(u, 0, 1) * 14)]; return q.clone().add(v3(0, 0.004, -0.006)); };
      const leg = (t: number) => fang(t)[1].clone().add(v3(0, 0, -0.006));
      goldLine((u) => (u < 0.4 ? pb(u / 0.4 * 0.86) : leg(lerp(0.12, 1, (u - 0.4) / 0.6))), 0.012, true);
    }
    // the slash's walls and floor
    {
      const line = (k: number, d: number) => row((u) => { const y = lerp(SY0, SY1, u), q = side(slashZ(y) + k * slashW(y), y); return p(q.x - d, q.y, q.z); }, 16);
      for (const k of [-1, 1]) both('rubber', [line(k, -0.001), line(k, 0.07)]);
      both('rubber', [line(-1, 0.07), line(1, 0.07)]);
    }
    // two dive blades on the fender's corner, sharp ahead and rising to the wheel
    for (const [y, w, z0] of [[0.235, 0.034, -1.985], [0.335, 0.028, -1.96]]) {
      const edge = (k: number, dy: number) => row((u) => { const q = side(lerp(z0, -1.79, u), y + 0.05 * u * u); return p(q.x - 0.012 + k * (0.012 + w * Math.min(1, u * 1.12)), q.y + dy + k * 0.012 * u, q.z + 0.03 * k * u); }, 12);
      both('rubber', [edge(0, 0.005), edge(1, 0.001)]); both('rubber', [edge(0, -0.006), edge(1, 0.001)]);
    }
    // three sabres in the car's paint hung over the outer mouth, broad at the root, hooked to a needle, black at the back
    for (const [x, len] of [[0.5, 0.2], [0.62, 0.225], [0.745, 0.215]]) {
      const y0 = low(x) + 0.004, z0 = zLow(x) + 0.012;
      const rib = (t: number) => {
        const w = 0.05 * (1 - t) ** 0.85, y = y0 - len * t, ax = x + -0.012 + 0.125 * t ** 1.8, z = z0 + 0.03 * Math.sin(t * 2.4) - 0.05 * t * t;
        return [p(ax - w, y, z + 0.07 * (1 - t)), p(ax + w * 0.3, y, z - 0.03 * (1 - t)), p(ax + w, y, z + 0.035 * (1 - t)), p(ax + w * 0.5, y, z + 0.09 * (1 - t))];
      };
      const rs = Array.from({ length: 13 }, (_, i) => rib(i / 12));
      for (const j of [0, 1]) both('paint', rs.map((r) => [r[j], r[j + 1]]), 1);
      black(rs.map((r) => [r[2], r[3]])); black(rs.map((r) => [r[3], r[0]]));
    }
  }
}
