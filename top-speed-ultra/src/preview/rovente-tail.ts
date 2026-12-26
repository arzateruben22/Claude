// The Rovente's transom. Coordinates are in the unwarped car frame. The
// lower shell, diffuser and fins all receive the same tuck as the haunch.
import * as THREE from 'three';
import { curve, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';
import type { ShapeParams } from './car-shape';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
const back = () => v3(0, 0, 1);

export function roventeTail(kit: Kit, P: ShapeParams, section: V3[], high: boolean, led: Strip) {
  const z = P.ZR,
    mid = (section.length - 1) / 2;
  const c = P.chevrons!,
    n = high ? 48 : 32;
  // Clockwise along the perimeter from the deck's centre to the sill.
  const edge = section.slice(0, mid + 1).reverse();
  const shoulder = mid + 1 - P.skinS![high ? 0 : 1];
  const rim = edge.slice(0, shoulder + 1);
  const wall = edge.slice(shoulder);
  const xEnd = rim[shoulder].x;
  const span = P.diffuser.half;
  const arch = curve([
    [0, 0.471],
    [0.24, 0.477],
    [0.49, 0.496],
    [0.71, 0.515],
    [0.79, 0.51],
    [0.84, 0.47],
    [0.858, 0.39],
    [span, 0.071],
  ]);
  const gold = curve([
    [0, 0.366],
    [0.22, 0.392],
    [0.49, 0.402],
    [0.581, 0.396],
    [0.66, 0.35],
    [0.74, 0.245],
    [0.827, 0.118],
    [span, 0.071],
  ]);
  // A recessed black liner closes the shell even looking up the ducts.
  const liner = new THREE.ShapeGeometry(new THREE.Shape(section.map((p) => new THREE.Vector2(p.x, p.y))));
  kit.add('rubber', liner.translate(0, 0, z - 0.145), null, 0.14);
  for (const sd of [-1, 1]) {
    const p = (x: number, y: number, d: number) => v3(sd * x, y, z + d);
    const row = (f: (u: number) => V3, count = n) => Array.from({ length: count + 1 }, (_, i) => f(i / count));
    const sheet = (key: string, rows: V3[][], uv = 0.24, reverse = false) =>
      kit.add(key, gridGeo(rows, { flip: (sd < 0) !== reverse }), null, uv);
    // Fold the actual last station of the skin over the top of the dark
    // opening. Its return runs forward, casting a deep shadow above the lamps.
    const roll = (dy: number, d: number) => rim.map((v) => p(v.x, v.y - dy, d - 0.055 * (v.x / xEnd) ** 2));
    sheet('rearPaint', [
      rim.map((v) => p(v.x, v.y, 0)),
      roll(0.009, 0.046),
      roll(0.024, 0.066),
      roll(0.039, 0.062),
      roll(0.048, 0.042),
    ]);
    sheet('carbon', [roll(0.048, 0.042), roll(0.065, -0.035), roll(0.096, -0.15)]);
    const jamb = (inset: number, d: number) =>
      wall.map((v) => {
        const a = sstep(0.075, 0.21, v.y),
          b = sstep(0.47, 0.55, v.y);
        const inner = lerp(lerp(0.861, 0.839, a), v.x - 0.037, b);
        return p(lerp(v.x, inner, inset), v.y, d * a);
      });
    sheet('rearPaint', [jamb(0, 0), jamb(0.29, 0.02), jamb(0.69, 0.016), jamb(1, -0.011)]);
    sheet('rubber', [jamb(1, -0.011), jamb(1, -0.15)]);
    // At the upper corners the lip rolls down while the jamb rolls in.
    // Close each corner back to the liner, including at oblique angles.
    const top = (dy: number, d: number) => roll(dy, d)[shoulder];
    sheet('rubber', [
      [top(0.009, 0.046), jamb(0.29, 0.02)[0]],
      [top(0.048, 0.042), jamb(1, -0.011)[0]],
      [top(0.096, -0.15), jamb(1, -0.15)[0]],
    ]);
    // The central honeycomb flares downwards behind the two exhausts.
    const grille = (t: number) =>
      row((u) => {
        const x = u * (0.217 + 0.477 * t * t),
          y = lerp(0.723 - 0.05 * u, 0.446 + 0.056 * u, t);
        return p(x, y, -0.056 + 0.018 * u);
      });
    sheet('scoopMesh', [grille(0), grille(0.32), grille(0.55), grille(0.72), grille(0.86), grille(1)], 1);
    // The underside of the bonnet lip splits into two long, tapered blades.
    const blade = (v: number, d: number) =>
      row((u) => {
        const x = 0.242 + 0.644 * u,
          r = Math.sin(Math.PI * u);
        return p(x, 0.645 + 0.092 * u ** 1.6 + v * (0.007 + 0.094 * r + 0.027 * u), d - 0.034 * u);
      });
    sheet('rearPaint', [
      blade(0.75, -0.131),
      blade(0.48, -0.061),
      blade(0.24, 0.002),
      blade(0.09, 0.031),
      blade(0.015, 0.033),
      blade(-0.045, 0.024),
    ]);
    sheet('carbon', [blade(-0.045, 0.024), blade(-0.11, -0.022), blade(-0.18, -0.14)]);
    const slot = (v: number, d: number) =>
      row((u) => {
        const x = 0.263 + 0.627 * u;
        return p(x, lerp(0.65 + 0.097 * u ** 1.7, 0.464 + 0.024 * u, v), d - 0.017 * u);
      });
    sheet('rubber', [slot(0, -0.074), slot(1, -0.074)]);
    // The shallow saddle between the tips and the deck.
    const saddle = (v: number, d: number) =>
      row((u) => {
        const x = 0.512 * u;
        return p(x, lerp(0.837 + 0.015 * u, 0.694 + 0.153 * u ** 0.8, v), d - 0.049 * u);
      });
    sheet('rubber', [saddle(0, -0.055), saddle(0.42, -0.011), saddle(0.88, 0.004), saddle(1, 0.018)], 0.055);
    // A deep return under the lamp slot rolls over into the painted bridge.
    const bridge = (v: number, d: number) =>
      row((u) => {
        const x = span * u;
        return p(x, lerp(arch(x), gold(x), v), d - 0.039 * u * u);
      });
    sheet('rearPaint', [
      bridge(-0.04, -0.12),
      bridge(-0.04, -0.022),
      bridge(0, 0.038),
      bridge(0.1, 0.058),
      bridge(0.27, 0.061),
      bridge(0.54, 0.047),
      bridge(0.86, 0.026),
    ]);
    sheet('carbon', [bridge(0.86, 0.026), bridge(1, 0.032), bridge(1.045, 0.029)], 0.048);
    const border = row((u) => {
      const x = span * u;
      return p(x, gold(x), 0.042 - 0.02 * u * u);
    });
    led(border, back, 0.007, 0.002);
    // Tunnel roof and swept-out end plates. The three keels are separate
    // solids, so their open channels survive a low three-quarter camera.
    const channel = (t: number) =>
      row((u) => {
        const x = span * u;
        return p(x * (1 - 0.24 * t), lerp(gold(x), 0.075, t), 0.028 - 0.028 * u * u - 0.41 * t);
      });
    sheet('carbon', [channel(0), channel(0.24), channel(1)], 0.055);
    const under = row((u) => p(u * span, 0.066, -0.03));
    sheet('carbon', [channel(1), under], 0.045);
    const sideWall = (k: number) =>
      row((u) => {
        const x = lerp(0.56, span, u),
          h = lerp(gold(x), 0.067, k);
        return p(x, h, lerp(0.022, -0.265, k));
      });
    sheet('carbon', [sideWall(0), sideWall(0.31), sideWall(1)], 0.044);
    // Each arrow uses the existing distance-correct LED profile. The signal
    // and white reverse strokes follow the lens instead of a bumper lamp.
    for (let j = 0; j < c.n; j++) {
      const u = j / (c.n - 1),
        x = c.x1 - u * (c.x1 - c.x0),
        y = c.y - 0.009 * u;
      const h = (c.h * (1 - 0.43 * u)) / 2,
        dx = 0.082 - 0.021 * u,
        depth = -0.014 + 0.024 * u;
      const elbow = p(x - dx, y, depth),
        tip = p(x - dx - (0.055 + 0.045 * u), y, depth);
      // One continuous fold at the point keeps a dark seam out of the core.
      const half = (a: number) => row((t) => elbow.clone().lerp(p(x, y + a * h, depth - 0.006), t), 5);
      const arrow = [...half(-1).reverse(), ...half(1).slice(1)];
      const stem = row((t) => elbow.clone().lerp(tip, 1.11 * t - 0.11), 6);
      led(arrow, back, 0.028, 0.001, 'tail', true);
      led(stem, back, 0.023, 0.002, 'tail', true);
      led(arrow, back, 0.031, 0.006, sd < 0 ? 'sigL' : 'sigR', true);
      led(stem, back, 0.027, 0.007, 'reverse', true);
      const centre = sd * (x - dx * 0.75);
      kit.add('brakeGlow', new THREE.PlaneGeometry(0.34, 0.24).translate(centre, y, z + 0.025));
      kit.add('ember', new THREE.PlaneGeometry(0.3, 0.17).translate(centre, y, z - 0.042));
    }
    // One batched draw at night. Glints inside the four channels, and
    // softer footprints below, all using the existing additive lamp map.
    for (const x of [0.185, 0.599]) {
      kit.add('ember', new THREE.PlaneGeometry(0.4, 0.131).translate(sd * x, 0.129, z - 0.043));
      kit.add('ember', new THREE.PlaneGeometry(0.63, 0.92).rotateX(-Math.PI / 2).translate(sd * x, 0.037, z + 0.113));
    }
    // Flattened hexagon, with a rolled machined rim and a deep black bore.
    const hex = (r: number, d: number) =>
      Array.from({ length: 7 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return p(0.108 + 0.096 * r * Math.cos(a), 0.608 + 0.082 * r * Math.sin(a), d);
      });
    sheet('aero', [hex(1.095, -0.133), hex(1.064, 0.019), hex(1, 0.073)], 0.12, true);
    sheet('machined', [hex(1, 0.073), hex(0.965, 0.079), hex(0.909, 0.082)], 0.11, true);
    sheet('chrome', [hex(0.909, 0.082), hex(0.886, 0.078)], 0.1, true);
    sheet('rubber', [hex(0.886, 0.078), hex(0.82, -0.022), hex(0.72, -0.027), hex(0, -0.032)], 0.1, true);
  }
  for (const x of P.diffuser.fins) {
    const spine = x * 0.68;
    const rib = (side: number, t: number) => {
      const w = lerp(0.088, 0.002, t ** 0.5);
      const y = lerp(gold(Math.abs(spine)) + 0.007, 0.048, t);
      const axis = lerp(spine, x, t);
      return [
        v3(axis + side * w, y, z - 0.343 + 0.443 * t ** 2),
        v3(axis + side * w, y, z + 0.009 + 0.093 * t),
        v3(axis, y, z + 0.028 + 0.078 * t),
      ];
    };
    for (const sd of [-1, 1])
      kit.add(
        'carbon',
        gridGeo([rib(sd, 0), rib(sd, 0.09), rib(sd, 0.24), rib(sd, 0.52), rib(sd, 0.77), rib(sd, 0.9), rib(sd, 1)], { flip: sd > 0 }),
        null,
        0.044
      );
  }
}
