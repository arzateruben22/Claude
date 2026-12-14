// Fit-out of the Shed. These are existing venue batches: no extra scene, materials or passes.
import type { Batch, Kit } from './geom';
import { ATLAS, MURAL } from './tex';
import { stoolTread } from '../people/furniture';

type Hall = {
  wood: Batch; steel: Batch; stainless: Batch; paint: Batch; enamel: Batch; screen: Batch; mural: Batch;
  loPaint: Batch; hqSteel: Batch; hqPaint: Batch; uSteel: Batch; uPaint: Batch; windowGlow: Batch;
};

export function tapWall(b: Hall, kit: Kit, x: number) {
  const { screen, steel, enamel, stainless, wood, uSteel, loPaint, uPaint, windowGlow, mural } = b;
  // The back bar, with the stainless run inset into deep-blue joinery.
  enamel.box(x + 0.06, 2.92, -25, 0.11, 5.84, 16.2, 0x00638b);
  enamel.box(x + 0.13, 2.12, -25, 0.04, 3.12, 10.66, 0x161e25);
  wood.boxMM(x, 0, -33, x + 0.62, 0.92, -17, 0x654230);
  stainless.boxMM(x, 0.92, -33, x + 0.64, 0.96, -17, 0xc9ccd0);
  // Eight banks of five. The shallow facets catch the individual lights at night.
  stainless.emit = [0, 0, 0.44];
  for (let i = 0; i < 8; i++) {
    const z = -29.375 + 1.25 * i;
    stainless.box(x + 0.167, 1.38, z, 0.035, 0.84, 1.246, 0xd3d6da);
    steel.box(x + 0.32, 3.52, z, 0.26, 0.09, 0.24, 0x242721);
    windowGlow.panel(x + 0.454, 3.50, z, 0.17, 0.04, 1, 0, ATLAS.wall);
    kit.light({ x: x + 0.5, y: 3.4, z, i: 4.2, ch: 2, reach: 3.8, down: 0.85 });
  }
  stainless.boxMM(x + 0.18, 1.32, -30, x + 0.26, 1.43, -20, 0xc4cacc);
  const pulls = [0xffae40, 0xb64b2a, 0xf5e4b6, 0x914225, 0x92cab9, 0xf79510, 0x6aab79, 0xd9ae79];
  for (let i = 0; i < 40; i++) {
    const z = -20.125 - i * 0.25, c = pulls[Math.floor(i / 5)];
    stainless.box(x + 0.315, 1.36, z, 0.14, 0.065, 0.065, 0xe6e6dc);
    loPaint.box(x + 0.34, 1.56, z, 0.064, 0.34, 0.064, c);
    uSteel.cyl(x + 0.34, 1.39, z, 0.022, 0.022, 0.055, 6, 0xd8dadc, false);
    uPaint.cyl(x + 0.34, 1.445, z, 0.021, 0.037, 0.28, 8, c, false);
    uPaint.cyl(x + 0.34, 1.725, z, 0.037, 0.025, 0.025, 8, c);
    uSteel.tube([x + 0.37, 1.36, z], [x + 0.4, 1.26, z], 0.015, 5, 0xe0e2e4);
  }
  stainless.emit = null;
  uSteel.boxMM(x + 0.2, 0.96, -30, x + 0.48, 0.99, -20, 0xb4b8bc);
  for (let z = -29.95; z < -20; z += 0.05) {
    uSteel.quad([x + 0.21, 0.991, z], [x + 0.21, 0.991, z + 0.02], [x + 0.47, 0.991, z + 0.02], [x + 0.47, 0.991, z], 0x3d4145);
  }
  screen.panel(x + 0.175, 2.62, -25, 10, 1.58, 1, 0, ATLAS.tapCards);
  steel.box(x + 0.16, 3.68, -25, 0.5, 0.12, 10.7, 0x111920);
  screen.panel(x + 0.124, 4.72, -25, 5.44, 1.92, 1, 0, ATLAS.wall);
  // Two illustrated scenes from our own game and this device's local leaderboard.
  for (const side of [-1, 1]) for (const upper of [false, true]) {
    const y = upper ? 4.69 : 2.79, z = -25 + side * (upper ? 4.06 : 6.67);
    const art = upper ? (side < 0 ? ATLAS.pursuit : ATLAS.freeway) : ATLAS.board;
    steel.box(x + 0.2, y, z, 0.16, 1.37, 2.34, 0x10151d);
    screen.panel(x + 0.286, y, z, 2.24, 1.26, 1, 0, art);
  }

  // Double kitchen swing doors with kick plates, push pads and wired windows.
  steel.box(x + 0.04, 1.2, -34.23, 0.08, 2.4, 2.06, 0x1d2832);
  for (const s of [-1, 1]) {
    const z = -34.23 + s * 0.475;
    stainless.box(x + 0.09, 1.16, z, 0.05, 2.32, 0.935, 0xbfcdd5);
    stainless.box(x + 0.124, 0.19, z, 0.02, 0.37, 0.91, 0x8e9ba0);
    stainless.box(x + 0.124, 1.08, z - s * 0.31, 0.02, 0.32, 0.17, 0x9ea7aa);
    steel.box(x + 0.124, 1.64, z, 0.02, 0.44, 0.27, 0x0a171d);
    enamel.box(x + 0.136, 1.64, z, 0.01, 0.38, 0.21, 0x50656c);
  }
  // Reveal the full painting beyond the taps, and frame details in the gaps between the doors.
  mural.emit = [0, 0, 1.08];
  mural.panel(x + 0.017, 2.8, -39.55, 8.16, 3.84, 1, 0, MURAL.hall);
  mural.panel(x + 0.017, 2.8, -7.15, 14, 3.84, 1, 0, MURAL.hall);
  mural.panel(x + 0.017, 2.8, 3.8, 7.63, 3.84, 1, 0, MURAL.orange);
  mural.panel(-34, 5.31, -43.84, 12.6, 3.1, 0, 1, MURAL.hall);
  for (const [z, art] of [[-33.7, MURAL.sun], [-24.7, MURAL.orange]] as const)
    mural.panel(-20.17, 2.82, z, 4.57, 3.72, -1, 0, art);
  mural.emit = null;
}

// Dark herringbone facing. Each slat has its own grain direction and narrow recessed joint.
export function herringbone(wood: Batch, x: number, z0: number, z1: number) {
  const hues = [0x825741, 0x60463b, 0x624232, 0x75503d, 0x513c34];
  const pitch = (z1 - z0) / 42;
  for (let i = 0; i < 42; i++) {
    const z = z0 + i * pitch, a = z + 0.003, d = z + pitch - 0.003;
    for (let j = -2; j < 6; j++) {
      const base = j * 0.16, height = 0.154, sign = i % 2 ? -1 : 1;
      // Clip the diagonal strip to the face and keep the grain running with the wood.
      const point = (p: number, dy: number) => [x, base + dy + p * 0.32, sign > 0 ? a + p * (d - a) : d - p * (d - a)];
      const path: number[][] = [];
      for (const dy of [0, height]) {
        const lo = Math.max(0, (0.12 - base - dy) / 0.32), hi = Math.min(1, (1.01 - base - dy) / 0.32);
        if (hi > lo) path.push(point(dy ? hi : lo, dy), point(dy ? lo : hi, dy));
      }
      if (path.length !== 4) continue;
      if (sign > 0) path.reverse();
      wood.uvQuad(path[0], path[1], path[2], path[3],
        { u0: i * 0.19, u1: i * 0.19 + 0.48, v0: j / 6 + 0.01, v1: (j + 1) / 6 - 0.01 }, hues[(i + 6 + j * 2) % hues.length]);
    }
  }
}

// Pressed steel seat, flared legs and a loop back. The stool keeps its foot plate and mount pose.
export function cafeChair(paint: Batch, steel: Batch, x: number, z: number, face: number, colour: number, tall: boolean) {
  const c = Math.cos(face), s = Math.sin(face), h = tall ? 0.78 : 0.47;
  const p = (across: number, y: number, forward: number) => [x + c * across + s * forward, y, z - s * across + c * forward];
  paint.box(x, h - 0.023, z, 0.387, 0.046, 0.38, colour, face);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) paint.tube(p(0.206 * side, 0, end * 0.2), p(0.153 * side, h - 0.035, end * 0.151), 0.029, 3, colour);
    paint.tube(p(0.179 * side, h - 0.025, -0.164), p(0.208 * side, h + 0.29, -0.225), 0.015, 3, colour);
    paint.tube(p(0.208 * side, h + 0.29, -0.225), p(0.153 * side, h + 0.356, -0.234), 0.015, 3, colour);
    paint.quad(p(-side * 0.051, h, -0.18), p(side * 0.051, h, -0.18),
      p(side * 0.084, h + 0.35, -0.234), p(-side * 0.084, h + 0.35, -0.234), colour);
  }
  paint.tube(p(-0.155, h + 0.356, -0.234), p(0.155, h + 0.356, -0.234), 0.015, 3, colour);
  if (tall) stoolTread(steel, x, 0, z, face, colour);
}

// Spiral-seamed supply trunks and branch runs. Low draws only the trunks.
export function ventilation(b: Hall) {
  const { stainless, hqSteel, uSteel } = b;
  stainless.emit = [0, 0, 0.68];
  for (const x of [-43, -34, -25]) {
    // Roll-formed facets catch the warm roof and cool skylights, including between pendant pools.
    for (let i = 0; i < 12; i++) {
      const a = Math.PI / 6, p = (k: number, z: number) => [x + 0.34 * Math.sin(k * a), 6.14 + 0.34 * Math.cos(k * a), z];
      const c = [0x887266, 0x9c8e83, 0xf9ece2, 0x87a6bd, 0xe4ecf0, 0xb4c9d6, 0x718799];
      stainless.quad(p(i, -43.86), p(i, 7.86), p(i + 1, 7.86), p(i + 1, -43.86), c[Math.min(i, 11 - i)]);
    }
    for (let z = -42; z < 8; z += 3.6) hqSteel.tube([x, 6.14, z], [x, 6.14, z + 0.07], 0.36, 8, 0xc2c8ce);
    for (let i = 0; i < 680; i++) {
      const p = (k: number) => [x + Math.sin(k * Math.PI / 5) * 0.343, 6.14 + Math.cos(k * Math.PI / 5) * 0.343, -43.8 + k * 0.076];
      if (p(i)[1] > 6.4) continue;
      const q = p(i), r = p(i + 1);
      uSteel.quad(q, [q[0], q[1], q[2] + 0.015], [r[0], r[1], r[2] + 0.015], r, 0x72787f);
    }
  }
  for (const z of [-35.5, -23.2, -11.6, 1.4]) {
    stainless.tube([-43, 6.14, z], [-25, 6.14, z], 0.218, 10, 0xcad3d8);
    for (const x of [-38.5, -29.5]) {
      stainless.cyl(x, 5.68, z, 0.21, 0.21, 0.46, 10, 0xbdc6cb, false);
      hqSteel.cyl(x, 5.6, z, 0.33, 0.22, 0.09, 12, 0xb5bdbe);
      uSteel.cyl(x, 5.57, z, 0.22, 0.25, 0.03, 16, 0x71787f);
      uSteel.cyl(x, 5.55, z, 0.14, 0.17, 0.02, 16, 0xcbd7df);
    }
  }
  stainless.emit = null;
}
