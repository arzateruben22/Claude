// The ground show's solid things (Pursuit, crazier, 2026-12-22): what a unit wears over the traffic's own body (the SUV's
// push bar and lamps, the armoured truck's plates and striped rear), the light bar, the spike strip and the nitro
// canister. Plain geometry with vertex colours, built once when the game starts, so nothing is loaded or made in a run.
// Model frame as the traffic's: -z forward, +x right, y up, origin on the ground at the middle. Our own designs: no
// real agency's livery, badge or lettering.

import * as THREE from 'three';

type RGB = readonly [number, number, number];
const STEEL: RGB = [0.05, 0.055, 0.065], PLATE: RGB = [0.16, 0.18, 0.205], EDGE: RGB = [0.34, 0.37, 0.41], DARK: RGB = [0.02, 0.022, 0.026];
const YELLOW: RGB = [0.95, 0.6, 0.04], WHITE: RGB = [0.85, 0.87, 0.9], RED: RGB = [0.75, 0.02, 0.02], BLUE: RGB = [0.02, 0.12, 0.9];

/** triangles with a flat normal and a colour each: small, exact, and no index to merge */
class Build {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private k: number[] = [];
  /** what the next triangles are marked (the light bar's halves: 1 red, 2 blue, 0 the dark body) */
  mark = 0;
  get tris() { return this.p.length / 9; }
  tri(a: readonly number[], b: readonly number[], d: readonly number[], col: RGB) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]);
    for (let i = 0; i < 3; i++) { this.n.push(x, y, z); this.c.push(col[0], col[1], col[2]); this.k.push(this.mark); }
  }
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], col: RGB) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** a box from corner to corner; `tx`, `tz`: how much its top is drawn in at each side; `floor`: draw its underside */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: RGB, tx = 0, tz = 0, floor = false) {
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y0, z1], d = [x0, y0, z1];
    const e = [x0 + tx, y1, z0 + tz], f = [x1 - tx, y1, z0 + tz], g = [x1 - tx, y1, z1 - tz], h = [x0 + tx, y1, z1 - tz];
    this.quad(e, h, g, f, col); this.quad(a, e, f, b, col); this.quad(c, g, h, d, col); this.quad(b, f, g, c, col); this.quad(d, h, e, a, col);
    if (floor) this.quad(a, b, c, d, col);
  }
  /** a surface of revolution about y: rows of [radius, height, colour of the band above it] */
  lathe(rows: readonly (readonly [number, number, RGB])[], seg: number, cx = 0, cz = 0) {
    for (let i = 0; i + 1 < rows.length; i++) {
      const [r0, y0, col] = rows[i], [r1, y1] = rows[i + 1];
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * 2 * Math.PI, b = ((k + 1) / seg) * 2 * Math.PI;
        const A = [cx + r0 * Math.cos(a), y0, cz + r0 * Math.sin(a)], B = [cx + r0 * Math.cos(b), y0, cz + r0 * Math.sin(b)];
        const C = [cx + r1 * Math.cos(b), y1, cz + r1 * Math.sin(b)], D = [cx + r1 * Math.cos(a), y1, cz + r1 * Math.sin(a)];
        if (r1 > 1e-4) this.tri(A, D, C, col);
        if (r0 > 1e-4) this.tri(A, C, B, col);
      }
    }
  }
  done(marks = false, smooth?: (x: number, y: number, z: number) => [number, number, number]) {
    if (smooth) for (let i = 0; i < this.p.length; i += 3) { const q = smooth(this.p[i], this.p[i + 1], this.p[i + 2]); this.n[i] = q[0]; this.n[i + 1] = q[1]; this.n[i + 2] = q[2]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (marks) g.setAttribute('aHalf', new THREE.Float32BufferAttribute(this.k, 1));
    return g;
  }
}

/** The light bar: a low dark unit with three red cells on the left and three blue on the right, its foot at y = 0. */
export function barGeometry() {
  const b = new Build();
  b.box(-0.62, 0.62, 0, 0.05, -0.13, 0.13, DARK);
  b.box(-0.72, 0.72, 0.05, 0.075, -0.19, 0.19, STEEL, 0, 0, true);
  for (let i = 0; i < 6; i++) {
    const x0 = -0.71 + i * 0.238; b.mark = i < 3 ? 1 : 2;
    b.box(x0, x0 + 0.222, 0.075, 0.185, -0.17, 0.17, i < 3 ? RED : BLUE, i === 0 || i === 5 ? 0.03 : 0.008, 0.035);
  }
  return b.done(true);
}

/** What the heavy SUV wears (traffic's `suv`: 4.6 x 1.86 m, bonnet 1.04 m, roof 1.68 m): a steel push bar that wraps the
 * nose, a skid plate, flared arches, roof rails and a rear bumper: the unit that nudges you, readable as heavier. */
export function suvGeometry() {
  const b = new Build(), F = -2.3, R = 2.3;
  // the push bar: two uprights, three rails, the wings round the lamps
  for (const x of [-0.42, 0.42]) b.box(x - 0.06, x + 0.06, 0.34, 1.12, F - 0.34, F - 0.2, STEEL, 0.01, 0.02, true);
  for (const [y, w, h] of [[0.42, 0.9, 0.17], [0.72, 0.62, 0.08], [1.03, 0.62, 0.09]] as const) b.box(-w, w, y, y + h, F - 0.31, F - 0.21, y < 0.5 ? PLATE : STEEL, 0.01, 0.01, true);
  for (const s of [-1, 1]) {
    b.box(s * 0.79 - 0.12, s * 0.79 + 0.12, 0.42, 1.0, F - 0.29, F - 0.22, STEEL, 0.02, 0, true);
    b.box(s * 0.94 - 0.035, s * 0.94 + 0.035, 0.42, 0.6, F - 0.28, F + 0.35, PLATE, 0, 0, true);
    // the arches, and the step between them
    for (const z of [-1.345, 1.345]) b.box(s * 0.945 - 0.05, s * 0.945 + 0.05, 0.62, 0.8, z - 0.5, z + 0.5, STEEL, 0.02, 0.16, true);
    b.box(s * 0.95 - 0.09, s * 0.95 + 0.09, 0.27, 0.33, -0.75, 0.8, STEEL, 0, 0, true);
    b.box(s * 0.66 - 0.025, s * 0.66 + 0.025, 1.66, 1.74, -0.3, 1.75, STEEL, 0, 0.05);
  }
  b.box(-0.7, 0.7, 0.22, 0.4, F - 0.2, F + 0.1, EDGE, 0, 0.06, true);             // the skid plate
  b.box(-0.93, 0.93, 0.4, 0.6, R - 0.05, R + 0.14, PLATE, 0.03, 0.02, true);      // the rear bumper
  b.box(-0.55, 0.55, 1.0, 1.03, F + 0.3, F + 0.95, EDGE, 0.04, 0.04);             // a raised plate on the bonnet
  return b.done();
}

/** What the armoured truck wears (traffic's `boxTruck`: 7.4 x 2.3 m, its box from z -1.55 to 3.7, 3.45 m tall): a ram in
 * front, plates down the box, a hatch, and the rear you come up behind: ribbed doors, a deep bumper striped yellow. */
export function truckGeometry() {
  const b = new Build(), F = -3.7, R = 3.7, W = 1.15;
  // the ram: a wedge as wide as the truck, two teeth on it
  b.quad([-W, 0.32, F - 0.2], [-W, 1.15, F - 0.12], [0, 1.15, F - 0.62], [0, 0.32, F - 0.75], PLATE);
  b.quad([0, 0.32, F - 0.75], [0, 1.15, F - 0.62], [W, 1.15, F - 0.12], [W, 0.32, F - 0.2], PLATE);
  b.tri([-W, 1.15, F - 0.12], [W, 1.15, F - 0.12], [0, 1.15, F - 0.62], EDGE);
  b.box(-0.06, 0.06, 0.3, 1.2, F - 0.82, F - 0.4, STEEL, 0, 0.03, true);
  // the visor over the windscreen
  b.box(-1.0, 1.0, 2.35, 2.5, -2.95, -2.45, STEEL, 0.05, 0.1, true);
  // a dark skin over the white box: its front, its rear, its roof and its sides
  b.box(-W - 0.03, W + 0.03, 3.4, 3.462, -1.6, R + 0.06, STEEL, 0.01, 0.01);
  b.quad([-W - 0.03, 1.0, -1.6], [-W - 0.03, 3.42, -1.6], [W + 0.03, 3.42, -1.6], [W + 0.03, 1.0, -1.6], STEEL);
  b.quad([W + 0.03, 0.88, R + 0.05], [W + 0.03, 3.42, R + 0.05], [-W - 0.03, 3.42, R + 0.05], [-W - 0.03, 0.88, R + 0.05], STEEL);
  for (const s of [-1, 1]) {
    const o = s * (W + 0.025);
    if (s > 0) b.quad([o, 0.86, -1.6], [o, 3.42, -1.6], [o, 3.42, R + 0.05], [o, 0.86, R + 0.05], STEEL);
    else b.quad([o, 0.86, R + 0.05], [o, 3.42, R + 0.05], [o, 3.42, -1.6], [o, 0.86, -1.6], STEEL);
    // five plates down each side of the box, a skirt over the wheels, a rail with a yellow line
    for (let i = 0; i < 5; i++) { const z0 = -1.5 + i * 1.04; b.box(Math.min(o, o + s * 0.06), Math.max(o, o + s * 0.06), 1.16, 3.28, z0 + 0.04, z0 + 0.98, PLATE, 0.02, 0.05); }
    b.box(Math.min(o, o + s * 0.09), Math.max(o, o + s * 0.09), 0.5, 0.98, -1.5, 0.95, STEEL, 0.01, 0.03, true);
    b.box(Math.min(o, o + s * 0.085), Math.max(o, o + s * 0.085), 1.0, 1.09, -1.5, R, YELLOW, 0, 0, true);
  }
  b.box(-0.45, 0.45, 3.45, 3.62, 1.6, 2.5, PLATE, 0.08, 0.08);                    // the roof hatch
  // the rear: two doors with ribs, the slot windows, the hinges
  for (const s of [-1, 1]) {
    b.box(s * 0.56 - 0.5, s * 0.56 + 0.5, 1.05, 3.25, R + 0.04, R + 0.11, PLATE, 0.03, 0.02);
    for (const y of [1.35, 1.85]) b.box(s * 0.56 - 0.42, s * 0.56 + 0.42, y, y + 0.12, R + 0.09, R + 0.16, EDGE, 0.02, 0.01, true);
    b.box(s * 0.56 - 0.3, s * 0.56 + 0.3, 2.45, 2.75, R + 0.09, R + 0.13, DARK, 0.02, 0.01, true);
    b.box(s * 0.1 - 0.03, s * 0.1 + 0.03, 1.25, 3.0, R + 0.1, R + 0.17, EDGE, 0, 0, true);
  }
  // the bumper, 0.44 m deep, its yellow and black stripes leaning the way round
  b.box(-1.2, 1.2, 0.44, 0.9, R - 0.05, R + 0.26, DARK, 0.02, 0.01, true);
  for (let i = 0; i < 7; i++) {
    const m = -1.05 + i * 0.35, l = m > 0.01 ? 0.12 : m < -0.01 ? -0.12 : 0, z = R + 0.272;
    b.quad([m - 0.085 - l, 0.47, z], [m + 0.085 - l, 0.47, z], [m + 0.085 + l, 0.87, z], [m - 0.085 + l, 0.87, z], YELLOW);
  }
  return b.done();
}

/** A spike strip one lane wide (x from -0.5 to 0.5, scaled to its width) and `deep` m along the road: a dark ribbed mat,
 * two rows of steel teeth standing 0.24 m, and an orange edge on the side you come from (+z). */
export function stripGeometry(deep: number) {
  const b = new Build(), h = deep / 2, N = 12;
  b.box(-0.5, 0.5, 0, 0.045, -h, h, DARK, 0.004, 0.05);
  b.box(-0.5, 0.5, 0, 0.075, h - 0.02, h + 0.1, [0.95, 0.24, 0.02], 0, 0.02);
  b.box(-0.5, 0.5, 0, 0.075, -h - 0.1, -h + 0.02, [0.95, 0.24, 0.02], 0, 0.02);
  for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) {
    const x = -0.5 + (i + (r % 2 ? 0.75 : 0.25)) / N, z = (r - 0.5) * deep * 0.42, w = 0.3 / N, t = 0.055, top = [x, 0.24, z + 0.03];
    const a = [x - w, 0.04, z - t], c = [x + w, 0.04, z - t], d = [x + w, 0.04, z + t], e = [x - w, 0.04, z + t];
    b.tri(a, top, c, EDGE); b.tri(c, top, d, WHITE); b.tri(d, top, e, WHITE); b.tri(e, top, a, EDGE);
  }
  return b.done();
}

/** The nitro canister, 1.25 m tall about its own middle: a blue bottle with a white band and shoulders, a steel valve. */
export function canGeometry() {
  const b = new Build(), S = 12, B: RGB = [0.01, 0.16, 0.85], L: RGB = [0.06, 0.42, 1], N: RGB = [0.62, 0.66, 0.72];
  b.lathe([[0, -0.62, B], [0.22, -0.6, B], [0.31, -0.5, B], [0.31, -0.16, WHITE], [0.315, 0.06, B], [0.31, 0.2, L], [0.26, 0.34, L], [0.14, 0.43, N], [0.075, 0.45, N], [0.075, 0.53, N], [0, 0.53, N]], S);
  b.box(-0.15, 0.15, 0.53, 0.59, -0.035, 0.035, WHITE, 0, 0, true);              // the valve's bar
  b.box(-0.035, 0.035, 0.53, 0.64, -0.035, 0.035, N, 0.01, 0.01);
  return b.done(false, (x, y, z) => {
    if (y > 0.5) return y > 0.6 ? [0, 1, 0] : [x * 2, 0.6, z > 0 ? 0.8 : -0.8];
    const r = Math.hypot(x, z) || 1, u = y < -0.5 ? -0.75 : y > 0.18 ? 0.55 : 0, k = Math.sqrt(1 - u * u); return [(x / r) * k, u, (z / r) * k];
  });
}

export const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
