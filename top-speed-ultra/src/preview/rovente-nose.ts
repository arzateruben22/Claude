// The Rovente's face, the answer to its transom (rovente-tail.ts): each side a deep dark slot between two red blades,
// three white arrows in it pointing to the middle under one bright brow line; a V beak; a red fang from the upper
// blade's inner end down to a stepped splitter; black honeycomb behind. The body's skin is cut along noseCut and
// everything here is placed by hand (rigid) in the car's frame, on skin(x, y), the depth of the uncut nose there.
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
export const creaseX = (z: number) => lerp(0.25, 0.4, clamp((z + 2.4) / 1.05, 0, 1));
export const creaseDrop = (z: number, a: number) => {
  const d = a - creaseX(z);
  if (d <= 0 || d > 0.27) return 0;
  return 0.036 * (1 - sstep(-1.62, -1.36, z)) * Math.min(1, d / 0.024) * (1 - sstep(0.1, 0.27, d));
};
const VZ0 = -2.09, VZ1 = -1.6, ventIn = (z: number) => creaseX(z) + 0.012, ventOut = (z: number) => lerp(creaseX(z) + 0.09, 0.466, sstep(VZ0, VZ1, z));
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
  const XI = 0.3, low = curve([[XI, 0.352], [0.45, 0.356], [0.68, 0.384], [0.86, 0.43], [X1, 0.445]]);
  const zLow = (x: number) => skin(Math.min(x, 0.9), 0.4) - 0.034 + 0.02 * sstep(0.7, X1, x);
  // the splitter's edge in plan and its height (the middle a step up)
  const lipZ = (x: number) => -2.535 + 0.27 * Math.pow(x / 0.96, 1.7);
  const lipY = (x: number) => 0.086 + 0.036 * (1 - sstep(0.3, 0.42, x));

  for (const sd of [-1, 1]) {
    const p = (x: number, y: number, z: number) => v3(sd * x, y, z);
    const sheet = (key: string, rows: V3[][], uv = 0.24, reverse = false) => kit.add(key, gridGeo(rows, { flip: (sd > 0) !== reverse }), null, uv);
    // each band on its own, so the edge between two of them stays a crease
    const bands = (key: string, rows: V3[][], uv = 0.24, reverse = false) => { for (let i = 1; i < rows.length; i++) sheet(key, [rows[i - 1], rows[i]], uv, reverse); };

    const both = (key: string, rows: V3[][], uv = 0.24) => { sheet(key, rows, uv); sheet(key, rows, uv, true); };
    // the bonnet's vent: a black well under slats that lean back
    {
      const at = (u: number, v: number, dy: number) => { const z = lerp(VZ0, VZ1, v), q = top(lerp(ventIn(z), ventOut(z), u), z); return p(q.x, q.y + dy, q.z); };
      const g = (u0: number, u1: number, v0: number, v1: number, dy0: number, dy1: number, k = 6) => [0, 1].map((i) => Array.from({ length: k + 1 }, (_, j) => at(lerp(u0, u1, j / k), lerp(v0, v1, i ? 1 : 0), i ? dy1 : dy0)));
      const along = (u: number, dy: number) => Array.from({ length: 11 }, (_, j) => at(u, j / 10, dy));
      both('rubber', Array.from({ length: 9 }, (_, i) => Array.from({ length: 5 }, (_, j) => at(j / 4, i / 8, -0.055))));
      for (const u of [0, 1]) both('rubber', [along(u, 0.001), along(u, -0.055)]);
      for (const v of [0, 1]) both('rubber', g(0, 1, v, v, 0.001, -0.055));
      for (let k = 0; k < 4; k++) { const v = 0.17 + k * 0.215; both('trim', g(0, 1, v, v + 0.075, -0.004, -0.026), 0.4); }
    }

    // the black behind everything, from under the brow to the floor and in from the fender
    const back = (y: number, d: number) => row((u) => p(X1 * u, Math.min(y, brow(X1 * u) - 0.02), zBrow(X1 * u) * 0.35 + skin(0, 0.3) * 0.65 + d));
    both('rubber', [row((u) => p(X1 * u, brow(X1 * u) - 0.02, zBrow(X1 * u) + 0.03)), back(1, 0.24), back(0.36, 0.25), back(0.08, 0.26)]);

    // the upper blade: the bonnet runs on past its cut to a thin edge over the slot
    const lip = (dy: number, d: number) => row((u) => { const x = X1 * u; return p(x, brow(x) + dy, zBrow(x) + d * out(x)); });
    const root = row((u) => { const x = X1 * u, y = brow(x) + 0.03; return p(x, y - 0.003, skin(x, y)); });
    bands('paint', [root, lip(-0.006, -1), lip(-0.017, -0.98)], 1);
    sheet('carbon', [lip(-0.017, -0.98), lip(-0.036, 1.2)], 0.4);
    // the fender's own edge, turned in beside the slot and down to the splitter
    const post = (dx: number, d: number) => row((u) => { const y = lerp(0.625, 0.085, u), x = jamb(y); return p(x + dx, y, skin(Math.min(x, 0.9), y) + d); });
    const heel = row((u) => { const y = lerp(0.625, 0.085, u), x = Math.min(jamb(y) + 0.03, 0.925); return p(x, y, skin(x, y) + 0.002); });
    bands('paint', [heel, post(-0.004, -0.026), post(-0.03, 0.002)], 1);
    both('rubber', [post(-0.03, 0.002), post(-0.035, 0.22)]);

    // the slot's black wall, close behind the arrows, leaning back with the fender
    const wall = (t: number, d: number) => row((u) => { const x = lerp(XI, X1, u); return p(x, lerp(brow(x) - 0.03, low(x), t), lerp(zBrow(x) - 0.01, zLow(x) + 0.02, t) + d); });
    both('rubber', [wall(0, 0.05), wall(1, 0.05)]);

    // the lower blade
    const bl = (dy: number, d: number, k = 1) => row((u) => { const x = lerp(XI, X1, u); return p(x, low(x) + dy * (0.35 + 0.65 * sstep(0, 0.4, u)) * k, zLow(x) + d); });
    bands('paint', [bl(0.016, 0.12), bl(0, 0), bl(-0.044, 0.022)], 1);
    sheet('carbon', [bl(-0.044, 0.022), bl(-0.056, 0.18)], 0.4);

    // the beak: two facets either side of a ridge, drawn down to a point
    const XB = 0.3, beak = (t: number) => row((u) => {
      const x = XB * u, y0 = brow(x) - 0.017, y1 = lerp(0.222, 0.375, u ** 0.8), z0 = zBrow(x) - 0.98 * out(x);
      return p(x, lerp(y0, y1, t), z0 + 0.05 * t * (1 - 0.5 * u));
    }, 14);
    sheet('paint', [beak(0), beak(1)], 1);
    both('rubber', [beak(1), beak(1).map((q) => v3(q.x, q.y + 0.03, q.z + 0.2))], 0.4);

    // the fang
    const fang = (t: number) => {
      const x = lerp(0.315, 0.475, t ** 1.25), y = lerp(0.4, lipY(0.47) + 0.004, t), w = lerp(0.062, 0.009, t ** 0.8);
      const z = lerp(zLow(0.33) - 0.012, lipZ(0.47) + 0.085, t ** 1.5);
      // a knife: a sharp ridge set to the outside, a broad facet in to the mouth, a narrow one and a bevel out from it,
      // black behind; the whole section closes to a point at the foot
      const k = lerp(1, 0.18, t ** 0.9);
      return [p(x - w * 0.2, y, z + 0.13 * k), p(x - w, y, z + 0.02 * k), p(x + w * 0.35, y, z - 0.055 * k), p(x + w * 0.72, y, z - 0.022 * k), p(x + w * 0.9, y, z + 0.035 * k), p(x + w * 0.2, y, z + 0.13 * k)];
    };
    const fr = Array.from({ length: 15 }, (_, i) => fang(i / 14));
    for (let j = 0; j < 5; j++) { const f = fr.map((r) => [r[j], r[j + 1]]); if (j % 4) sheet('paint', f, 1); else both('rubber', f); }

    // honeycomb: the middle mouth and the outer one
    const mesh = (x0: (t: number) => number, x1: (t: number) => number, y0: (x: number) => number, d: number) => {
      const r = (t: number) => row((u) => { const x = lerp(x0(t), x1(t), u); return p(x, lerp(y0(x), 0.1, t), skin(Math.min(x, 0.88), 0.3) + d); }, 14);
      both('grille', [r(0), r(0.33), r(0.66), r(1)], 1);
    };
    mesh(() => 0, (t) => lerp(0.33, 0.48, t), () => 0.4, 0.17);
    mesh((t) => lerp(0.33, 0.48, t), () => 0.87, (x) => low(x) - 0.04, 0.15);

    // the light: the brow line on the blade's edge, and the arrows in the slot, the largest outermost
    const line = row((u) => { const x = lerp(0.3, 0.893, u); return p(x, brow(x) - 0.0255, zBrow(x) - 0.93 * out(x)); });
    led(line, front, 0.015, 0.001, 'lamp', true);
    // (plain chevrons, no stem, as the back's: the three nested one behind the other, pointed at every end)
    for (let j = 0; j < 3; j++) {
      const x = 0.882 - 0.1 * j + 0.003 * j * j, dx = 0.1 - 0.012 * j, h = 0.07 - 0.0125 * j, tip = x - dx;
      const mid = (q: number) => (brow(q) - 0.034 + low(q)) / 2;
      const at = (q: number, y: number, lift: number) => { const t = (y - low(q)) / (brow(q) - 0.03 - low(q)); return p(q, y, lerp(zLow(q) + 0.02, zBrow(q) - 0.01, t) - 0.022 - lift); };
      const chevron = (key: string, w: number, lift: number) => {
        for (const a of [-1, 1]) {
          const ex = x, ey = mid(x) + a * h * (a > 0 ? 0.93 : 1), y0 = lerp(mid(x), mid(tip), 0.45), L = Math.hypot(ex - tip, ey - y0), ux = (ex - tip) / L, uy = (ey - y0) / L;
          // mitred on the line through the point, half a width either side along the arm, drawn out to a needle
          const m = (w / 2) * Math.hypot(dx, h) / h, nx = -uy * a * w / 2, ny = ux * a * w / 2;
          const pt = (t: number, o: number) => [tip + (ex - tip) * t + nx * o, y0 + (ey - y0) * t + ny * o];
          const inner = [[tip + m, y0], pt(0.62, -1), pt(1, -0.12)], outer = [[tip - m, y0], pt(0.62, 1), pt(1, 0.12)];
          const rows = [outer, inner].map((r) => r.map(([q, y]) => at(q, y, lift)));
          const g = gridGeo(rows, { flip: (sd > 0) !== (a > 0) });
          for (let c = 0; c < 6; c++) g.attributes.uv.setXY(c, 0.5, c < 3 ? 0.35 : 0.65);
          if (g.attributes.normal.getZ(1) > 0) { const ix = g.index!; for (let c = 0; c < ix.count; c += 3) { const b = ix.getX(c + 1); ix.setX(c + 1, ix.getX(c + 2)); ix.setX(c + 2, b); } g.computeVertexNormals(); }
          g.setAttribute('across', g.attributes.position.clone()); (g.attributes.across.array as Float32Array).fill(0);
          kit.add(key, g);
        }
      };
      chevron('lamp', 0.019, 0.001);
      chevron(sd < 0 ? 'sigL' : 'sigR', 0.022, 0.006);
      if (sd > 0 && j === 0) { const b = at(tip, lerp(mid(x), mid(tip), 0.45), 0.06); beam.copy(b); }
    }

    // the splitter: a blade with the middle stepped up, a second tier set back on it, a gold line along its edge
    const tier = (w: number, dz: number, dy: number, th: number) => {
      const e = (b: number, y: number) => row((u) => { const x = w * u; return p(x, lipY(x) + dy + y, lipZ(x) + dz + b); });
      const zb = -1.98, b = (y: number) => row((u) => p(w * u, lipY(w * u) + dy + y, zb));
      sheet('rubber', [b(0.004), e(0.07, 0.002)]);
      sheet('carbon', [e(0.07, 0.002), e(0.006, 0)], 0.4);
      sheet('carbon', [e(0.006, 0), e(0, -th * 0.5), e(0.006, -th)], 0.4);
      sheet('carbon', [e(0.006, -th), b(-th)], 0.4);
      const end = [e(0.006, 0)[n], b(0.004)[n]], endB = [e(0.006, -th)[n], b(-th)[n]];
      sheet('carbon', [end, endB], 0.4);
    };
    tier(0.95, 0, 0, 0.016);
    tier(0.87, 0.06, 0.024, 0.024);
    led(row((u) => p(0.95 * u, lipY(0.95 * u) - 0.008, lipZ(0.95 * u))), front, 0.012, 0.003);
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
    // three claws standing on it across the outer mouth: thin tall blades swept back to a point, as the diffuser's
    for (const [x, h] of [[0.57, 0.215], [0.685, 0.205], [0.795, 0.19]]) {
      const y0 = lipY(x) + 0.018, z0 = lipZ(x) + 0.07, w = 0.0075;
      const sweep = (t: number) => 0.012 * t + 0.125 * t ** 2.3, chord = (t: number) => 0.085 * (1 - t) ** 0.75;
      const lean = (t: number) => x - 0.028 * t * t;
      const edge = (t: number, a: number, d: number) => p(lean(t) + a * w * (1 - t) ** 0.6, y0 + h * t, z0 + sweep(t) + d * chord(t));
      const ts = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1].reverse();
      for (const a of [-1, 1]) {
        both('carbon', ts.map((t) => [edge(t, 0, 0), edge(t, a, 0.3)]), 0.044);
        both('carbon', ts.map((t) => [edge(t, a, 0.3), edge(t, 0, 1)]), 0.044);
      }
    }
  }
}
