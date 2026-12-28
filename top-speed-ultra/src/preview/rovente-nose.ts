// The Rovente's face, the answer to its transom (rovente-tail.ts): each side a deep dark slot between two red blades,
// three white arrows in it pointing to the middle under one bright brow line; a V beak; a red fang from the upper
// blade's inner end down to a stepped splitter; black honeycomb behind. The body's skin is cut along noseCut and
// everything here is placed by hand (rigid) in the car's frame, on skin(x, y), the depth of the uncut nose there.
import * as THREE from 'three';
import { clamp, curve, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
const front = () => v3(0, 0, -1);

// the bonnet's cut edge: from the beak up and out to the fender, |x| to y
const X1 = 0.905;
const brow = curve([[0, 0.335], [0.14, 0.362], [0.3, 0.408], [0.55, 0.482], [0.76, 0.553], [X1, 0.622]]);
// the fender's cut edge, y to |x|
const jamb = (y: number) => lerp(0.838, X1, sstep(0.08, 0.5, y));
/** over 0 inside the face's opening (front view, before the warp; metres, roughly), under 0 where the skin stays */
export const noseCut = (ax: number, y: number) => Math.min((brow(Math.min(ax, X1)) - y) * 0.94, jamb(y) - ax);

export function roventeNose(kit: Kit, skin: (ax: number, y: number) => number, high: boolean, led: Strip, beam: V3) {
  const n = high ? 44 : 26;
  const row = (f: (u: number) => V3, count = n) => Array.from({ length: count + 1 }, (_, i) => f(i / count));
  // the depth of the brow's edge, and how far its blade stands out over the slot
  const zTop = row((u) => v3(0, 0, skin(X1 * u, brow(X1 * u) + 0.012)), 60).map((p) => p.z);
  const zBrow = (x: number) => { const t = clamp(x / X1, 0, 1) * 60, i = Math.min(59, Math.floor(t)); return lerp(zTop[i], zTop[i + 1], t - i); };
  const out = (x: number) => 0.058 + 0.05 * (1 - sstep(0, 0.26, x)) - 0.03 * sstep(0.7, X1, x);
  // the lower blade's crest, |x| to y, from its inner point to the fender
  const XI = 0.27, low = curve([[XI, 0.352], [0.45, 0.378], [0.68, 0.425], [0.86, 0.478], [X1, 0.496]]);
  const zLow = (x: number) => skin(Math.min(x, 0.9), 0.4) - 0.034 + 0.02 * sstep(0.7, X1, x);
  // the splitter's edge in plan and its height (the middle a step up)
  const lipZ = (x: number) => -2.535 + 0.27 * Math.pow(x / 0.96, 1.7);
  const lipY = (x: number) => 0.086 + 0.036 * (1 - sstep(0.3, 0.42, x));

  for (const sd of [-1, 1]) {
    const p = (x: number, y: number, z: number) => v3(sd * x, y, z);
    const sheet = (key: string, rows: V3[][], uv = 0.24, reverse = false) => kit.add(key, gridGeo(rows, { flip: (sd > 0) !== reverse }), null, uv);
    // each band on its own, so the edge between two of them stays a crease
    const bands = (key: string, rows: V3[][], uv = 0.24, reverse = false) => { for (let i = 1; i < rows.length; i++) sheet(key, [rows[i - 1], rows[i]], uv, reverse); };

    // the black behind everything, from under the brow to the floor and in from the fender
    const back = (y: number, d: number) => row((u) => p(X1 * u, Math.min(y, brow(X1 * u) - 0.02), zBrow(X1 * u) * 0.35 + skin(0, 0.3) * 0.65 + d));
    sheet('rubber', [row((u) => p(X1 * u, brow(X1 * u) - 0.02, zBrow(X1 * u) + 0.03)), back(1, 0.24), back(0.36, 0.25), back(0.08, 0.26)]);

    // the upper blade: the bonnet runs on past its cut to a thin edge over the slot
    const lip = (dy: number, d: number) => row((u) => { const x = X1 * u; return p(x, brow(x) + dy, zBrow(x) + d * out(x)); });
    bands('paint', [lip(0.014, 0.02), lip(-0.006, -1), lip(-0.017, -0.98)], 1);
    sheet('carbon', [lip(-0.017, -0.98), lip(-0.036, 1.2)], 0.4);
    // the fender's own edge, turned in beside the slot and down to the splitter
    const post = (dx: number, d: number) => row((u) => { const y = lerp(0.625, 0.085, u), x = jamb(y); return p(x + dx, y, skin(Math.min(x, 0.9), y) + d); });
    const flip = true;
    bands('paint', [post(0.014, 0.012), post(-0.008, -0.022), post(-0.03, 0.002)], 1, flip);
    sheet('rubber', [post(-0.03, 0.002), post(-0.035, 0.22)], 0.24, flip);

    // the lower blade
    const bl = (dy: number, d: number, k = 1) => row((u) => { const x = lerp(XI, X1, u); return p(x, low(x) + dy * (0.35 + 0.65 * sstep(0, 0.4, u)) * k, zLow(x) + d); });
    bands('paint', [bl(0.016, 0.12), bl(0, 0), bl(-0.05, 0.022)], 1);
    sheet('carbon', [bl(-0.05, 0.022), bl(-0.062, 0.18)], 0.4);

    // the beak: two facets either side of a ridge, drawn down to a point
    const XB = 0.3, beak = (t: number) => row((u) => {
      const x = XB * u, y0 = brow(x) - 0.017, y1 = lerp(0.222, 0.375, u ** 0.8), z0 = zBrow(x) - 0.98 * out(x);
      return p(x, lerp(y0, y1, t), z0 + 0.05 * t * (1 - 0.5 * u));
    }, 14);
    sheet('paint', [beak(0), beak(1)], 1);
    sheet('carbon', [beak(1), beak(1).map((q) => v3(q.x, q.y + 0.03, q.z + 0.2))], 0.4);

    // the fang
    const fang = (t: number) => {
      const x = lerp(0.315, 0.475, t ** 1.25), y = lerp(0.4, lipY(0.47) + 0.004, t), w = lerp(0.062, 0.009, t ** 0.8);
      const z = lerp(zLow(0.33) - 0.012, lipZ(0.47) + 0.085, t ** 1.5);
      return [p(x - w * 0.7, y, z + 0.15), p(x - w, y, z + 0.012), p(x + w * 0.1, y, z - 0.028 * (1 - 0.5 * t)), p(x + w, y, z + 0.016), p(x + w * 0.7, y, z + 0.15)];
    };
    const fr = Array.from({ length: 15 }, (_, i) => fang(i / 14));
    for (let j = 0; j < 4; j++) sheet('paint', fr.map((r) => [r[j], r[j + 1]]), 1);

    // honeycomb: the middle mouth and the outer one
    const mesh = (x0: (t: number) => number, x1: (t: number) => number, y0: (x: number) => number, d: number) => {
      const r = (t: number) => row((u) => { const x = lerp(x0(t), x1(t), u); return p(x, lerp(y0(x), 0.1, t), skin(Math.min(x, 0.88), 0.3) + d); }, 14);
      sheet('scoopMesh', [r(0), r(0.33), r(0.66), r(1)], 1);
    };
    mesh(() => 0, (t) => lerp(0.33, 0.48, t), () => 0.4, 0.13);
    mesh((t) => lerp(0.33, 0.48, t), () => 0.87, (x) => low(x) - 0.04, 0.13);

    // the light: the brow line on the blade's edge, and the arrows in the slot, the largest outermost
    const line = row((u) => { const x = lerp(0.3, 0.893, u); return p(x, brow(x) - 0.0245, zBrow(x) - 0.93 * out(x)); });
    led(line, front, 0.013, 0.001, 'lamp', true);
    for (let j = 0; j < 3; j++) {
      const u = j / 2, x = 0.868 - 0.158 * j + 0.006 * j * j, h = 0.05 - 0.013 * j, dx = 0.066 - 0.012 * j;
      const y = (brow(x - dx * 0.5) + low(x - dx * 0.5)) / 2 - 0.012;
      const zA = (q: number) => zLow(q) + 0.035 - 0.012 * u;
      const elbow = p(x - dx, y - 0.012, zA(x - dx));
      const half = (a: number) => row((t) => elbow.clone().lerp(p(x, y + a * h + 0.008, zA(x)), t), 5);
      const arrow = [...half(-1).reverse(), ...half(1).slice(1)];
      const stem = row((t) => elbow.clone().lerp(p(x - dx - 0.055, y - 0.026, zA(x - dx - 0.055)), 1.1 * t - 0.1), 6);
      led(arrow, front, 0.024, 0.001, 'lamp', true);
      led(stem, front, 0.02, 0.002, 'lamp', true);
      led(arrow, front, 0.027, 0.006, sd < 0 ? 'sigL' : 'sigR', true);
      if (sd > 0 && j === 0) beam.set(x - dx, y, zA(x - dx) - 0.06);
    }

    // the splitter: a blade with the middle stepped up, a second tier set back on it, a gold line along its edge
    const tier = (w: number, dz: number, dy: number, th: number) => {
      const e = (b: number, y: number) => row((u) => { const x = w * u; return p(x, lipY(x) + dy + y, lipZ(x) + dz + b); });
      const zb = -1.98, b = (y: number) => row((u) => p(w * u, lipY(w * u) + dy + y, zb));
      sheet('carbon', [b(0.004), e(0.05, 0.002), e(0.006, 0)], 0.4);
      sheet('carbon', [e(0.006, 0), e(0, -th * 0.5), e(0.006, -th)], 0.4);
      sheet('carbon', [e(0.006, -th), b(-th)], 0.4);
      const end = [e(0.006, 0)[n], b(0.004)[n]], endB = [e(0.006, -th)[n], b(-th)[n]];
      sheet('carbon', [end, endB], 0.4);
    };
    tier(0.95, 0, 0, 0.016);
    tier(0.87, 0.06, 0.024, 0.024);
    led(row((u) => p(0.95 * u, lipY(0.95 * u) - 0.008, lipZ(0.95 * u))), front, 0.012, 0.003);
    // three claws standing on it across the outer mouth, raked back
    for (const x of [0.585, 0.695, 0.8]) {
      const y0 = lipY(x) + 0.02, z0 = lipZ(x) + 0.075, w = 0.011, h = 0.165 - 0.04 * (x - 0.585) / 0.215;
      const claw = (t: number, a: number) => { const lean = 0.05 * t + 0.09 * t * t; return p(x + a * w * (1 - t) - 0.03 * t * t, y0 + h * t, z0 + lean + (a ? 0.022 : 0)); };
      const bk = (t: number) => p(x - 0.03 * t * t, y0 + h * t, z0 + 0.2 - 0.05 * t);
      const ts = [0, 0.3, 0.6, 0.85, 1];
      sheet('carbon', ts.map((t) => [claw(t, -1), claw(t, 0)]).reverse(), 0.4);
      sheet('carbon', ts.map((t) => [claw(t, 0), claw(t, 1)]).reverse(), 0.4);
      sheet('carbon', ts.map((t) => [claw(t, 1), bk(t)]).reverse(), 0.4);
      sheet('carbon', ts.map((t) => [bk(t), claw(t, -1)]).reverse(), 0.4);
    }
  }
}
