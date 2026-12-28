// The rooftop deck's solid things: paving, coping, the gym behind its glass, the Overlook, the mural block, the lift
// head, pergola and bar, cabana, screen frame, furniture and planting. All of it goes into the page's own batches and
// materials (one draw call a material), heights from the deck. A generator, so the page builds it a few milliseconds at
// a time; nothing is fetched and no texture is made here.
import type { Batch, Emitter, Kit } from '../../lot57/geom';
import { rand } from '../../lot57/geom';
import type { Mats } from '../../lot57/mats';
import { buildTrees } from '../../lot57/trees';
import { BAR, BED, CABANA, CLIMB, CORE, DAYBEDS, DECK, DOORS, GYM, HEDGE, JACUZZI, LAMPS, LAWN, LOUNGERS, MURAL, OVERLOOK, PERGOLA, PLANTERS, POOL, POOL_WIDE, POUFS, RAILS, RING, SCREEN, SHELF, SOFAS, STOOLS, TABLE, TREES, TURF, UMBRELLAS, within, type Rect } from './plan';

const PAVE = 0xcfb69c, COPE = 0x77706c, TUB = 0x68625e, WICKER = 0x4c4038, WHITE = 0xf3f1ec, BLACK = 0x1b1c1f, GREY = 0x8d9093, CHAR = 0x4b4e54, CREAM = 0xefe6d6, STEEL = 0xd4d8dc, ROOF = 0x9d9484, WOOD = 0x9a6b42, LEAF = 0x4c7a3a, PINK = 0xe0378c;

/** the paving round every hole and lawn, in rectangles no longer than `step` */
function pave(b: Batch, area: Rect, holes: Rect[], y: number, hex: number, step: number) {
  const cuts = (lo: number, hi: number, at: number[]) => {
    const s = [lo, ...at.filter((v) => v > lo && v < hi), hi].sort((p, q) => p - q), out = [s[0]];
    for (let i = 1; i < s.length; i++) { const d = s[i] - s[i - 1]; if (d < 1e-4) continue; const n = Math.ceil(d / step); for (let k = 1; k <= n; k++) out.push(s[i - 1] + d * k / n); }
    return out;
  };
  const xs = cuts(area.x0, area.x1, holes.flatMap((h) => [h.x0, h.x1])), zs = cuts(area.z0, area.z1, holes.flatMap((h) => [h.z0, h.z1]));
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2;
    if (!holes.some((h) => within(h, x, z))) b.quad([xs[i], y, zs[j]], [xs[i], y, zs[j + 1]], [xs[i + 1], y, zs[j + 1]], [xs[i + 1], y, zs[j]], hex);
  }
}

export function* buildRoof(kit: Kit, mats: Mats, stone: Mats['paint'], make: (uv: number) => Batch, low: boolean): Generator<void> {
  const r = rand(5160), lights: Emitter[] = kit.emitters, lamp = (x: number, y: number, z: number, i: number, reach = 12, down = 0) => lights.push({ x, y, z, i, ch: 1, reach, down });
  const floor = kit.get('roof-paving', stone, { uv: 1 }), paint = kit.get('roof-paint', mats.paint, { cast: true }), steel = paint;
  const cloth = kit.get('roof-cloth', mats.canvas, { cast: true, uv: 1 }), turf = kit.get('roof-turf', mats.turf), plant = kit.get('roof-plants', mats.plant, { cast: true });
  const glass = kit.get('roof-glass', mats.glass, { glow: false, receive: false, order: 6 }), wood = low ? paint : kit.get('roof-wood', mats.wood, { cast: true, uv: 1.2 });
  const seg = low ? 6 : 10;

  // ---- the ground: paving round the pools, lawns and shafts; dark coping round the water; the rest of the building's roof
  const shafts: Rect[] = [{ x0: -5.8, x1: -3.4, z0: -98, z1: -95.6 }, { x0: -2.8, x1: 2, z0: -98, z1: -92.4 }, { x0: -4.4, x1: 0.4, z0: -139, z1: -133.4 }];
  const c = 0.5, P = POOL, W = POOL_WIDE, S = SHELF, J = JACUZZI;
  const stoneRing: Rect[] = [{ x0: P.x0 - c, x1: W.x1 + c, z0: S.z0 - c, z1: W.z1 + c }, { x0: P.x0 - c, x1: P.x1 + c, z0: W.z1, z1: P.z1 + c }, { x0: J.x0 - c, x1: J.x1 + c, z0: J.z0 - c, z1: J.z1 + c }];
  pave(floor, DECK, [...stoneRing, ...shafts, LAWN, TURF, GYM], 0, PAVE, low ? 2.4 : 1.4);
  yield;
  for (const t of [LAWN, TURF]) pave(turf, t, [], 0.015, 0xb9c98a, 1.6);
  const cope = (x0: number, z0: number, x1: number, z1: number) => floor.boxMM(Math.min(x0, x1) - 0.03, -0.06, Math.min(z0, z1) - 0.03, Math.max(x0, x1) + 0.03, 0.025, Math.max(z0, z1) + 0.03, COPE);
  cope(P.x0 - c, S.z0 - c, P.x0, P.z1 + c); cope(P.x0, P.z1, P.x1 + c, P.z1 + c); cope(P.x1, W.z1 + c, P.x1 + c, P.z1); cope(P.x1, W.z1, W.x1 + c, W.z1 + c); cope(W.x1, S.z0, W.x1 + c, W.z1); cope(P.x0, S.z0 - c, W.x1 + c, S.z0);
  cope(J.x0 - c, J.z0 - c, J.x0, J.z1 + c); cope(J.x1, J.z0 - c, J.x1 + c, J.z1 + c); cope(J.x0, J.z0 - c, J.x1, J.z0); cope(J.x0, J.z1, J.x1, J.z1 + c);
  for (const [x0, x1, z0, z1] of [[-56, DECK.x0, -270, -91], [DECK.x0, 14, -270, DECK.z0]]) {
    // ballast in bays, each a shade of its own, a dark seam between them
    const bay = (a: number, b: number) => { const n = Math.max(1, Math.round((b - a) / 7.5)), v = [a]; for (let i = 1; i < n; i++) { const m = a + (b - a) * i / n; v.push(m - 0.14, m + 0.14); } return [...v, b]; }, xs = bay(x0, x1), zs = bay(z0, z1);
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) paint.quad([xs[i], 0, zs[j]], [xs[i], 0, zs[j + 1]], [xs[i + 1], 0, zs[j + 1]], [xs[i + 1], 0, zs[j]], i % 2 || j % 2 ? 0x6d675e : ROOF, i % 2 || j % 2 ? 1 : 0.88 + 0.24 * r());
  }
  yield;
  // its parapet, a walkway of pale pavers to the plant, and the plant itself on kerbs
  for (const [a, e, q, s] of [[-56, -55.7, -270, -91], [13.7, 14, -270, -139.2], [-56, 14, -270, -269.7]]) paint.boxMM(a, 0, q, e, 0.95, s, WHITE);
  for (let i = 0; i < 26; i++) paint.boxMM(-20.6, 0.02, -144 - i * 2.4 - 2, -19.2, 0.07, -144 - i * 2.4, 0xd8d0bf);
  for (let i = 0; i < 9; i++) { const x = -48 + (i % 3) * 22 + r() * 4, z = -160 - Math.floor(i / 3) * 34 - r() * 8; plantBox(paint, x, z); }
  paint.boxMM(-34.25, 0, DECK.z0, -34, 1.9, DECK.z1, WHITE);
  // the edge: a white kerb, posts and a glass balustrade
  const rail = (x0: number, z0: number, x1: number, z1: number, y: number, kerb: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / (low ? 4 : 2))), dx = (x1 - x0) / n, dz = (z1 - z0) / n;
    paint.boxMM(Math.min(x0, x1) - 0.12, y, Math.min(z0, z1) - 0.12, Math.max(x0, x1) + 0.12, y + kerb, Math.max(z0, z1) + 0.12, WHITE);
    for (let i = 0; i <= n; i++) steel.box(x0 + dx * i, y + (kerb + 1.12) / 2, z0 + dz * i, 0.045, 1.12 - kerb, 0.045, BLACK);
    steel.box((x0 + x1) / 2, y + 1.13, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.04, 0.035, Math.abs(z1 - z0) + 0.04, BLACK);
    glass.quad([x0, y + kerb, z0], [x1, y + kerb, z1], [x1, y + 1.1, z1], [x0, y + 1.1, z0], 0xffffff);
  };
  rail(14, DECK.z0, 14, DECK.z1, 0, 0.3); rail(-34, DECK.z1, 14, DECK.z1, 0, 0.3); rail(-34, DECK.z0, MURAL.x0, DECK.z0, 0, 0.3); rail(MURAL.x1, DECK.z0, 14, DECK.z0, 0, 0.3);
  yield;

  // ---- the gym: a lit room behind glass, and its roof, the Overlook
  const G = GYM, O = OVERLOOK, K = CLIMB, top = O.y, clear = 3.7;
  paint.quad([G.x0, 0.01, G.z0], [G.x0, 0.01, G.z1], [G.x1, 0.01, G.z1], [G.x1, 0.01, G.z0], 0x4a4c50);
  for (let z = G.z0 + 1; z < G.z1; z += 2) paint.quad([G.x0, clear, z], [G.x1, clear, z], [G.x1, clear, z + 2 > G.z1 ? G.z1 : z + 2], [G.x0, clear, z + 2 > G.z1 ? G.z1 : z + 2], 0xe9e6df);
  // (channel c is an indoor light, on by day too: the gym is lit before dark, as in the sunset pictures)
  paint.emit = [0, 7, 9];
  for (let z = G.z0 + 2.5; z < G.z1 - 1; z += 4) paint.box(-30, clear - 0.04, z, 5.6, 0.05, 0.14, 0xfff4e0);
  paint.emit = [0, 0.4, 1.5];
  paint.boxMM(G.x0, 0, G.z0, G.x0 + 0.1, clear, G.z1, 0xd9d2c6); paint.boxMM(G.x0, 0, G.z1 - 0.1, G.x1, clear, G.z1, 0x2b8288); paint.boxMM(G.x0, 0, G.z0, G.x1, clear, G.z0 + 0.1, 0x2b8288);
  paint.emit = null;
  for (let z = G.z0 + 2.5; z < G.z1; z += 4) lamp(-29.4, clear - 0.2, z, 13, 11);
  yield;
  paint.boxMM(O.x0, clear + 0.02, O.z0, O.x1 + 0.25, top - 0.02, G.z1, WHITE);                                 // its roof slab, with a black fascia line
  paint.boxMM(O.x1 + 0.25, clear + 0.35, O.z0, O.x1 + 0.3, clear + 0.55, G.z1, BLACK);
  paint.boxMM(O.x0, 0, G.z1, O.x1, top - 0.02, O.z1, WHITE); paint.boxMM(O.x0, 0, O.z0 - 0.15, O.x1, top - 0.02, O.z0, WHITE);
  gymMural(paint);
  paint.box(G.x1, 2.75, -114.5, 0.1, 0.09, 21, BLACK);
  pave(floor, O, [], top, PAVE, low ? 2.6 : 2);
  for (let z = G.z0; z <= G.z1 + 0.01; z += 3) paint.box(G.x1, clear / 2, Math.min(G.z1 - 0.05, z), 0.1, clear, 0.08, BLACK);
  paint.box(G.x1, 0.06, -114.5, 0.12, 0.12, 21, BLACK); glass.quad([G.x1, 0.1, G.z0], [G.x1, 0.1, G.z1], [G.x1, clear, G.z1], [G.x1, clear, G.z0], 0xffffff);
  yield;
  // inside it: treadmills at the glass, racks and dumbbells on the back wall, balls, benches
  for (let i = 0; i < 5; i++) {
    const z = -123 + i * 2, x = -28;
    paint.box(x, 0.14, z, 1.8, 0.2, 0.78, BLACK); paint.box(x, 0.25, z, 1.5, 0.02, 0.5, 0x3d4045); for (const s of [-0.36, 0.36]) steel.tube([x + 0.7, 0.2, z + s], [x + 0.9, 1.25, z + s], 0.03, 5, STEEL);
    paint.box(x + 0.92, 1.3, z, 0.12, 0.34, 0.8, BLACK); paint.emit = [0, 3, 0]; paint.box(x + 0.85, 1.32, z, 0.02, 0.2, 0.44, 0x59c7ff); paint.emit = null;
  }
  for (const y of [0.35, 0.75, 1.15]) { steel.box(-33.4, y, -116, 0.5, 0.05, 7, STEEL); for (let i = 0; i < 12; i++) paint.box(-33.4, y + 0.12, -119.2 + i * 0.58, 0.42, 0.18, 0.2, i % 4 ? BLACK : 0xc7522f); }
  for (const [x, z, h] of [[-28, -110, 0x2f6fd0], [-28.9, -109.1, 0xd8323c], [-27.6, -108.6, 0xf2c230]]) for (let k = 0; k < 4; k++) { const a = -Math.PI / 2 + k * Math.PI / 4, b = a + Math.PI / 4; paint.cyl(x, 0.33 + 0.32 * Math.sin(a), z, 0.32 * Math.cos(a) + 1e-3, 0.32 * Math.cos(b) + 1e-3, 0.32 * (Math.sin(b) - Math.sin(a)), 8, h, false); }
  for (const z of [-113, -107]) { paint.box(-31, 0.45, z, 1.4, 0.1, 0.36, BLACK); paint.box(-31, 0.2, z, 1, 0.4, 0.08, GREY); steel.tube([-31.4, 1.05, z - 0.8], [-31.4, 1.05, z + 0.8], 0.02, 5, STEEL); for (const s of [-0.72, 0.72]) paint.box(-31.4, 1.05, z + s, 0.4, 0.4, 0.08, BLACK); }
  yield;
  // two power racks with their plates, kettlebells
  for (const z of [-121, -118.4]) { for (const x of [-32.6, -31.4]) for (const s of [-0.6, 0.6]) paint.box(x, 1.15, z + s, 0.08, 2.3, 0.08, BLACK); for (const x of [-32.6, -31.4]) paint.box(x, 2.27, z, 0.08, 0.08, 1.2, BLACK); for (const s of [-0.6, 0.6]) paint.box(-32, 2.27, z + s, 1.2, 0.08, 0.08, BLACK); steel.tube([-31.4, 1.4, z - 1.05], [-31.4, 1.4, z + 1.05], 0.02, 5, STEEL); for (const s of [-0.88, 0.88]) paint.box(-31.4, 1.4, z + s, 0.44, 0.44, 0.1, s > 0 ? 0xd8323c : 0x2f6fd0); }
  for (let i = 0; i < 6; i++) { paint.cyl(-27, 0.02, -113.6 + i * 0.5, 0.12, 0.09, 0.2, 7, [0xf2c230, 0x2bb7c9, 0xf07a2a][i % 3]); paint.box(-27, 0.28, -113.6 + i * 0.5, 0.16, 0.05, 0.04, BLACK); }
  yield;
  // the stair to the Overlook, the mural panel that hides it, the rails up there
  const steps = low ? 14 : 27, run = K.x1 - K.top;
  for (let i = 0; i < steps; i++) { const x = K.x1 - run * i / steps, y = top * (i + 1) / steps; paint.boxMM(x - run / steps, i ? y - 2 * top / steps : 0, K.z0, x, y, K.z1, 0xcfcac0); }
  floor.quad([K.x0, top, K.z0], [K.x0, top, K.z1], [K.top, top, K.z1], [K.top, top, K.z0], PAVE);
  paint.boxMM(K.x0, 0, K.z1, K.x1, top + 1.05, K.z1 + 0.2, WHITE); paint.boxMM(K.x0 - 0.15, 0, K.z0, K.x0, top + 1.05, K.z1 + 0.2, WHITE);
  steel.tube([K.x1, 0.95, K.z0 + 0.06], [K.top, top + 0.95, K.z0 + 0.06], 0.025, seg, STEEL);
  rail(O.x1, O.z0, O.x1, O.z1, top, 0.12); rail(O.x0, O.z0, O.x1, O.z0, top, 0.12); rail(K.top + 0.1, O.z1, O.x1, O.z1, top, 0.12); rail(O.x0, O.z0, O.x0, O.z1, top, 0.12);
  lamp(-30, top + 2.6, -114, 7, 14);

  // ---- the mural block (stair B's head behind its door) and the lift's head
  const block = (B: Rect & { top: number }, hex: number, face: 'n' | 's', doors: { x0: number; x1: number; top?: number }[]) => {
    const T = B.top, f = face === 'n' ? B.z0 : B.z1, q = (x0: number, x1: number, y0: number, y1: number, h = hex, d = 0) => paint.quadTo([x0, y0, f + d], [x1, y0, f + d], [x1, y1, f + d], [x0, y1, f + d], [0, 0, face === 'n' ? -1 : 1], h);
    let x = B.x0; for (const d of doors) { q(x, d.x0, 0, T); q(d.x0, d.x1, d.top ?? 2.15, T); x = d.x1; } q(x, B.x1, 0, T);
    const o = face === 'n' ? B.z1 : B.z0;
    paint.quadTo([B.x0, 0, o], [B.x1, 0, o], [B.x1, T, o], [B.x0, T, o], [0, 0, face === 'n' ? 1 : -1], hex);
    for (const [a, s] of [[B.x0, -1], [B.x1, 1]]) paint.quadTo([a, 0, B.z0], [a, 0, B.z1], [a, T, B.z1], [a, T, B.z0], [s, 0, 0], hex);
    paint.quad([B.x0, T, B.z0], [B.x0, T, B.z1], [B.x1, T, B.z1], [B.x1, T, B.z0], hex);
    for (const d of doors) for (const a of [d.x0, d.x1]) paint.box(a, (d.top ?? 2.15) / 2, f + (face === 'n' ? -0.03 : 0.03), 0.09, d.top ?? 2.15, 0.09, BLACK);
    for (const d of doors) paint.box((d.x0 + d.x1) / 2, (d.top ?? 2.15) + 0.045, f + (face === 'n' ? -0.03 : 0.03), d.x1 - d.x0 + 0.18, 0.09, 0.09, BLACK);
  };
  block(MURAL, WHITE, 's', [DOORS.stairB]); block(CORE, GREY, 'n', [{ ...DOORS.lift, top: 2.35 }, DOORS.stairA]);
  mural(paint);
  // black slats on the lift's head, as on the cabana
  const slats = (x0: number, z0: number, x1: number, z1: number, h: number, gap: number, y0 = 0.1) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / gap); for (let i = 0; i <= n; i++) paint.box(x0 + (x1 - x0) * i / n, (h + y0) / 2, z0 + (z1 - z0) * i / n, 0.05, h - y0, 0.05, BLACK); };
  const g = low ? 0.34 : 0.17;
  slats(CORE.x0 - 0.05, CORE.z0, CORE.x0 - 0.05, CORE.z1, 2.8, g); slats(CORE.x1 + 0.05, CORE.z0, CORE.x1 + 0.05, CORE.z1, 2.8, g); slats(-3.8, CORE.z0 - 0.05, -1.3, CORE.z0 - 0.05, 2.8, g);
  lamp(-4.6, 2.7, -99, 5, 7); lamp(-0.4, 2.7, -99, 5, 7); lamp(-2, 2.7, -132.4, 5, 7); lamp(-9, 3.6, -131.6, 7, 9);
  yield;

  // ---- the pergola and its bar, bougainvillea over it
  const Q = PERGOLA;
  for (const x of [Q.x0 + 0.2, -20, Q.x1 - 0.2]) for (const z of [Q.z0 + 0.2, Q.z1 - 0.2]) paint.box(x, Q.top / 2, z, 0.16, Q.top, 0.16, BLACK);
  for (const z of [Q.z0 + 0.2, Q.z1 - 0.2]) paint.box(-20, Q.top + 0.08, z, 12.3, 0.2, 0.14, BLACK);
  for (let x = Q.x0; x <= Q.x1; x += low ? 0.8 : 0.4) paint.box(x, Q.top + 0.24, -135.8, 0.07, 0.14, 6, BLACK);
  wood.boxMM(BAR.x, 0, BAR.z0, BAR.x + BAR.depth, BAR.top - 0.06, BAR.z1, WOOD); paint.boxMM(BAR.x - 0.12, BAR.top - 0.06, BAR.z0 - 0.05, BAR.x + BAR.depth + 0.04, BAR.top, BAR.z1 + 0.05, WHITE);
  for (const y of [1.1, 1.55, 2]) { wood.box(-14.35, y, -136.3, 0.35, 0.05, 4, WOOD); for (let i = 0; i < 11; i++) paint.cyl(-14.35, y + 0.03, -138.1 + i * 0.36, 0.045, 0.03, 0.24 + 0.08 * ((i * 7) % 3), 6, [0x2e7d4f, 0xc98a2b, 0x9fc6d4, 0xb23a3a][(i + (y > 1.5 ? 1 : 0)) % 4]); }
  for (const s of STOOLS) { wood.cyl(s.x, 0.72, s.z, 0.19, 0.19, 0.06, seg, WOOD); steel.tube([s.x, 0, s.z], [s.x, 0.72, s.z], 0.03, 5, STEEL); steel.cyl(s.x, 0, s.z, 0.18, 0.16, 0.03, seg, STEEL); }
  for (const [x, z] of [[-24, -135.8], [-20, -135.8], [-17.3, -135.8]]) { lamp(x, Q.top - 0.2, z, 6, 8); paint.emit = [0, 9, 0]; paint.cyl(x, Q.top - 0.42, z, 0.1, 0.07, 0.2, 8, 0xffe2b0); paint.emit = null; }
  const leaf = (x: number, y: number, z: number, s: number, hex: number) => { const a = r() * 6.3, t = r() * 1.4 - 0.3, dx = Math.cos(a) * s, dz = Math.sin(a) * s, uy = Math.cos(t) * s; plant.quad([x - dx, y, z - dz], [x + dx, y, z + dz], [x + dx * 0.6 - dz * t, y + uy, z + dz * 0.6 + dx * t], [x - dx * 0.6 - dz * t, y + uy, z - dz * 0.6 + dx * t], hex, 0.75 + r() * 0.4); };
  for (let i = 0, n = low ? 320 : 1700; i < n; i++) {
    const along = r(), side = r(), drop = r() * r() * 1.5, x = side < 0.62 ? Q.x0 + 12 * along : Q.x0 + r() * 0.5, z = side < 0.62 ? Q.z1 - 0.1 + r() * 0.35 : Q.z0 + 5.6 * along, thick = 0.4 + 0.6 * Math.abs(Math.sin(along * 9));
    if (i % 150 === 149) yield;
    leaf(x, Q.top + 0.35 - drop * thick, z, low ? 0.15 : 0.07, r() < 0.72 ? (r() < 0.5 ? PINK : 0xf05aa6) : LEAF);
  }
  yield;

  // ---- the cabana: black slats, white curtains, a sofa
  const B = CABANA, bx = (B.x0 + B.x1) / 2;
  paint.boxMM(B.x0 - 0.1, B.top, B.z0 - 0.1, B.x1 + 0.1, B.top + 0.16, B.z1 + 0.1, BLACK);
  for (const x of [B.x0, B.x1]) for (const z of [B.z0, B.z1]) paint.box(x, B.top / 2, z, 0.14, B.top, 0.14, BLACK);
  slats(B.x0, B.z1, B.x1, B.z1, B.top, g); slats(B.x1, B.z0, B.x1, B.z1, B.top, g);
  const curtain = (x: number, z: number, dx: number, dz: number, w: number) => { const n = low ? 6 : 12; for (let i = 0; i < n; i++) { const p = (k: number) => [x + dx * w * k / n + (k % 2 ? dz : -dz) * 0.06, z + dz * w * k / n + (k % 2 ? dx : -dx) * 0.06], a = p(i), b = p(i + 1); cloth.quad([a[0], 0.05, a[1]], [b[0], 0.05, b[1]], [b[0], B.top, b[1]], [a[0], B.top, a[1]], 0xfaf8f3); } };
  curtain(B.x0 + 0.1, B.z0, 1, 0, 0.7); curtain(B.x1 - 0.8, B.z0, 1, 0, 0.7); curtain(B.x0, B.z0 + 0.1, 0, 1, 0.7); curtain(B.x0, B.z1 - 0.8, 0, 1, 0.7);
  cloth.boxMM(B.x0 + 0.5, 0.12, B.z1 - 1.05, B.x1 - 0.3, 0.44, B.z1 - 0.3, CREAM); cloth.boxMM(B.x0 + 0.5, 0.12, B.z1 - 0.32, B.x1 - 0.3, 0.95, B.z1 - 0.1, CREAM);
  for (let i = 0; i < 4; i++) cloth.box(B.x0 + 1 + i * 0.85, 0.62, B.z1 - 0.42, 0.42, 0.36, 0.14, [0xf07a2a, 0x2bb7c9, 0xf2c230, 0xd8323c][i], 0.1);
  paint.cyl(bx, 0, B.z0 + 1.2, 0.32, 0.32, 0.4, seg, BLACK); lamp(bx, B.top - 0.2, B.z0 + 1.8, 6, 7);
  yield;
  // the big screen's frame, on two posts
  const V = SCREEN;
  paint.boxMM(V.x - V.w / 2 - 0.14, V.foot - 0.14, V.z, V.x + V.w / 2 + 0.14, V.foot + V.h + 0.14, V.z + 0.28, BLACK);
  for (const s of [-2.6, 2.6]) paint.box(V.x + s, V.foot / 2, V.z + 0.14, 0.3, V.foot, 0.24, BLACK);

  yield;
  // ---- furniture: one of each, stamped where the plan says (its forward is +z)
  const stamp = (n: number, f: (b: Batch) => void) => { const b = make(n); f(b); return b; };
  const lounger = stamp(1, (b) => { b.box(0, 0.27, 0.28, 0.66, 0.08, 1.36, CHAR); b.quad([-0.33, 0.32, -0.4], [0.33, 0.32, -0.4], [0.33, 0.78, -0.98], [-0.33, 0.78, -0.98], CHAR); b.quad([0.33, 0.24, -0.4], [-0.33, 0.24, -0.4], [-0.33, 0.7, -0.98], [0.33, 0.7, -0.98], CHAR); for (const x of [-0.28, 0.28]) for (const z of [-0.35, 0.85]) b.box(x, 0.12, z, 0.05, 0.24, 0.05, BLACK); });
  const shelfLounger = stamp(1, (b) => { b.box(0, -0.06, 0.35, 0.7, 0.2, 1.3, 0xfdfdfb); b.quad([-0.35, 0.04, -0.3], [0.35, 0.04, -0.3], [0.35, 0.62, -0.95], [-0.35, 0.62, -0.95], 0xfdfdfb); b.quad([0.35, -0.16, -0.3], [-0.35, -0.16, -0.3], [-0.35, 0.5, -0.95], [0.35, 0.5, -0.95], 0xe8ebea); for (const s of [-0.35, 0.35]) b.quadTo([s, -0.16, -0.3], [s, 0.04, -0.3], [s, 0.62, -0.95], [s, 0.5, -0.95], [s, 0, 0], 0xf2f4f2); });
  for (const l of LOUNGERS) {
    const s = Math.sin(l.rot), k = Math.cos(l.rot);
    if (l.water) { paint.add(shelfLounger, l.x, 0, l.z, l.rot); continue; }
    cloth.add(lounger, l.x, 0, l.z, l.rot);
    cloth.add(stamp(1, (b) => { b.cyl(0, 0, 0, 0.09, 0.09, 0.6, seg, l.color); const p = b.pos, n = b.nor; for (let i = 0; i < p.length; i += 3) { const y = p[i + 1], ny = n[i + 1]; p[i + 1] = p[i]; p[i] = y - 0.3; n[i + 1] = n[i]; n[i] = ny; } }), l.x - s * 0.82, 0.79, l.z - k * 0.82, l.rot);
  }
  // a thrown cushion: a soft square, fat in the middle, leaning back by `tilt`
  const pillow = stamp(1, (b) => { const q = 0.23, k = 0.09; for (const f of [1, -1]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [X, Y] = [-y * 1, x * 1], tri = [[x * q, y * q, 0], [X * q, Y * q, 0], [0, 0, k * f]]; if (f > 0) b.tri(tri[0], tri[1], tri[2], 0xffffff); else b.tri(tri[1], tri[0], tri[2], 0xffffff); } });
  const throwOn = (x: number, y: number, z: number, rot: number, tilt: number, hex: number) => { const b = make(1), s = Math.sin(tilt), k = Math.cos(tilt); b.add(pillow); for (let i = 0; i < b.pos.length; i += 3) { for (const a of [b.pos, b.nor]) { const Y = a[i + 1], Z = a[i + 2]; a[i + 1] = Y * k + Z * s; a[i + 2] = Z * k - Y * s; } } const c = lin(hex); for (let i = 0; i < b.col.length; i++) b.col[i] *= c[i % 3]; cloth.add(b, x, y, z, rot); };
  yield;
  for (const d of DAYBEDS) {
    paint.box(d.x, 0.17, d.z, d.w, 0.26, d.d, WICKER); for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) paint.box(d.x + x * d.w * 0.95, 0.03, d.z + z * d.d * 0.95, 0.08, 0.06, 0.08, WOOD);
    cloth.box(d.x - 0.06, 0.38, d.z, d.w - 0.16, 0.17, d.d - 0.06, CREAM); paint.box(d.x + d.w / 2 - 0.06, 0.52, d.z, 0.12, 0.5, d.d, WICKER);
    for (const [z, h, t] of [[-0.6, d.a, 0.3], [-0.12, d.b, 0.12], [0.24, 0x3c3a3f, 0.2], [0.62, d.a, 0.42]]) throwOn(d.x + d.w / 2 - 0.27, 0.68, d.z + z, -Math.PI / 2 + (z - 0.1) * 0.3, t, h);
  }
  for (const f of SOFAS) {
    const s = Math.sign(Math.sin(f.rot)); paint.box(f.x, 0.17, f.z, f.w, 0.28, f.d, WICKER); paint.box(f.x - s * (f.w / 2 - 0.06), 0.5, f.z, 0.12, 0.56, f.d, WICKER); for (const e of [-1, 1]) paint.box(f.x, 0.42, f.z + e * (f.d / 2 - 0.06), f.w, 0.3, 0.12, WICKER);
    for (const e of [-0.7, 0.7]) cloth.box(f.x + s * 0.05, 0.38, f.z + e, f.w - 0.12, 0.14, 1.36, CREAM);
    for (const [e, h] of [[-1.05, 0xd8323c], [-0.35, 0xf2c230], [0.4, 0x2bb7c9], [1.05, 0xf07a2a]]) throwOn(f.x - s * 0.24, 0.66, f.z + e, f.rot, 0.3, h);
  }
  paint.cyl(TABLE.x, 0, TABLE.z, 0.16, 0.12, 0.34, 8, BLACK); wood.cyl(TABLE.x, 0.34, TABLE.z, TABLE.r, TABLE.r, 0.05, seg + 4, WOOD);
  yield;
  for (const p of POUFS) { for (let k = 0; k < 4; k++) { const w = [0.84, 0.98, 1, 0.9, 0.74]; cloth.cyl(p.x, k * 0.1, p.z, p.r * w[k], p.r * w[k + 1], 0.1, low ? 10 : 18, k % 2 ? 0x57463c : 0x453730, k === 3); } cloth.cyl(p.x, 0.4, p.z, 0.09, 0.09, 0.012, 8, BLACK); }
  for (const u of UMBRELLAS) {
    steel.tube([u.x, 0, u.z], [u.x, 2.62, u.z], 0.03, 6, 0x4a4c50); paint.box(u.x, 0.05, u.z, 0.5, 0.1, 0.5, BLACK);
    const h = 1.4, y = 2.22, t = [u.x, 2.92, u.z], q = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [u.x + a, y, u.z + b]);
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; cloth.tri(a, t, b, [0x2c2d31, 0x26272b, 0x303136, 0x292a2e][i]); steel.tube([a[0], a[1] + 0.012, a[2]], [t[0], t[1] + 0.012, t[2]], 0.012, 3, BLACK); cloth.quad(a, b, [b[0], y - 0.14, b[2]], [a[0], y - 0.14, a[2]], 0x1b1c1f); }
  }
  yield;
  // the handrails: a polished arch each, one foot on the paving and one on the steps
  for (const { z } of RAILS) for (const s of [-0.28, 0.28]) {
    const at = (t: number) => [P.x0 - 0.35 + 1.75 * t, -0.95 * Math.max(0, t - 0.2) + 0.92 * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.45, z + s], n = low ? 7 : 14;
    for (let i = 0; i < n; i++) steel.tube(at(i / n), at((i + 1) / n), 0.024, low ? 5 : 8, STEEL);
  }
  for (const s of [-0.75, 0.75]) {
    const at = (t: number) => [J.x0 - 0.34 + 1.35 * t, -0.62 * Math.max(0, t - 0.3) / 0.7 + 0.95 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.5, -118 + s], n = low ? 8 : 16;
    for (let i = 0; i < n; i++) steel.tube(at(i / n), at((i + 1) / n), 0.026, low ? 5 : 8, STEEL);
    steel.cyl(J.x0 - 0.34, 0.025, -118 + s, 0.07, 0.07, 0.02, 10, STEEL);
  }
  // lamps
  for (const [x, z] of LAMPS) { paint.cyl(x, 0, z, 0.06, 0.045, 2.9, 6, BLACK); paint.emit = [0, 12, 0]; paint.cyl(x, 2.9, z, 0.13, 0.13, 0.3, 8, 0xffe9c6); paint.emit = null; paint.cyl(x, 3.2, z, 0.17, 0.17, 0.05, 8, BLACK); lamp(x, 3.05, z, 14, 13); }
  yield;
  // planters, the bed before the gym, the ring seat round the lawn's palm
  const tuft = (x: number, z: number, y: number, h: number, hex: number) => { const n = low ? 3 : 6; for (let i = 0; i < n; i++) { const a = r() * 6.3, l = 0.12 + r() * 0.2, w = low ? 0.07 : 0.035, X = x + Math.cos(a) * 0.08, Z = z + Math.sin(a) * 0.08; plant.tri([X - Math.sin(a) * w, y, Z + Math.cos(a) * w], [X + Math.sin(a) * w, y, Z - Math.cos(a) * w], [X + Math.cos(a) * l, y + h * (0.7 + r() * 0.5), Z + Math.sin(a) * l], hex, 0.8 + r() * 0.4); } };
  const tub = (x: number, z: number, w: number, d: number, h = 0.55) => { paint.boxMM(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, TUB); paint.emit = [0, 3, 0]; if (w > 3) for (const e of [-0.3, 0.3]) paint.box(x + w * e, h * 0.55, z - d / 2 - 0.004, 0.16, 0.12, 0.02, 0xffdfae); paint.emit = null; paint.quad([x - w / 2 + 0.07, h + 0.005, z - d / 2 + 0.07], [x - w / 2 + 0.07, h + 0.005, z + d / 2 - 0.07], [x + w / 2 - 0.07, h + 0.005, z + d / 2 - 0.07], [x + w / 2 - 0.07, h + 0.005, z - d / 2 + 0.07], 0x4b3a2a); const n = Math.round(w * d * (low ? 9 : 22)); for (let i = 0; i < n; i++) tuft(x + (r() - 0.5) * (w - 0.3), z + (r() - 0.5) * (d - 0.3), h, 0.6, r() < 0.7 ? 0x76ad45 : 0xa3c750); };
  yield;
  for (const [x, z, w, d] of PLANTERS) { tub(x, z, w, d); yield; }
  for (const [x, w] of HEDGE) { tub(x, -140, w, 1.1, 0.75); yield; }
  tub((BED.x0 + BED.x1) / 2, (BED.z0 + BED.z1) / 2, 1, BED.z1 - BED.z0, 0.4);
  // small trees in the planters: the page's own leaves and bark, only the crown this preset draws
  const scrap = make(1), kept: Record<string, Batch> = low ? { 'phone-leaves': kit.get('roof-leaves', mats.leaves, { uv: 1, cast: true, ao: false }), 'phone-bark': kit.get('roof-bark', mats.bark, { uv: 1, cast: true, ao: false }) } : { 'high-leaves': kit.get('roof-leaves', mats.leaves, { uv: 1, cast: true, ao: false }), 'hq-bark': kit.get('roof-bark', mats.bark, { uv: 1, cast: true, ao: false }) };
  for (const t of TREES) { buildTrees({ get: (name: string) => kept[name] ?? scrap } as unknown as Kit, mats, [{ ...t, y: 0.55, kind: 'olive' }]); scrap.pos.length = scrap.nor.length = scrap.col.length = scrap.uv.length = 0; yield; }
  // (a fresher green than the lawn's olives)
  { const c = kept[low ? 'phone-leaves' : 'high-leaves'].col; for (let i = 0; i < c.length; i += 3) { c[i] *= 1.15; c[i + 1] *= 1.5; c[i + 2] *= 0.8; } }
  const n = low ? 12 : 24, ring = (rr: number) => Array.from({ length: n }, (_, i) => [RING.x + Math.cos(i / n * Math.PI * 2) * rr, RING.z + Math.sin(i / n * Math.PI * 2) * rr] as [number, number]);
  paint.walls(ring(RING.r1), 0, RING.y, CHAR); paint.cap(ring(RING.r1), RING.y, 0x4a4d52, [ring(RING.r0)]); paint.cap(ring(RING.r0), RING.y - 0.06, 0x4b3a2a); for (let i = 0; i < 14; i++) { const a = r() * 6.3, q = r() * 0.6; tuft(RING.x + Math.cos(a) * q, RING.z + Math.sin(a) * q, RING.y - 0.06, 0.5, LEAF); }
}

/** an air handler on the roof beyond the rail: a kerb, a grey case with dark louvres, two fans on top */
function plantBox(b: Batch, x: number, z: number) {
  b.boxMM(x - 0.15, 0, z - 0.15, x + 2.55, 0.25, z + 3.35, CHAR); b.boxMM(x, 0.25, z, x + 2.4, 1.6, z + 3.2, 0xb9bdbb);
  for (let i = 0; i < 4; i++) b.boxMM(x + 0.2, 0.5 + i * 0.24, z + 3.2, x + 2.2, 0.62 + i * 0.24, z + 3.23, CHAR);
  for (const f of [0.85, 2.35]) b.cyl(x + 1.2, 1.6, z + f, 0.56, 0.56, 0.16, 8, CHAR);
}
/** a flat facet of a mural, without the triangles that have no area (a corner given twice; the palm's upright leaf, whose width is
 *  measured up and down). Such a triangle has no normal: where rounding left it one pixel, its light was 0 / 0, and the bloom spread
 *  that pixel into a black block over half of the picture (2026-12-27) */
function facet(b: Batch, p: number[], q: number[], r: number[], s: number[], facing: number[], hex: number) {
  for (const [c, d] of [[q, r], [r, s]]) {
    const u = c.map((v, i) => v - p[i]), w = d.map((v, i) => v - p[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (Math.hypot(...n) < 2e-8) continue;
    // (each triangle turned to its face by itself: at a leaf's tip the first has no area, and can't say which way the quad looks)
    if (n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2] < 0) b.tri(p, d, c, hex); else b.tri(p, c, d, hex);
  }
}
/** the mural on the white block: an orange palm before a low sun, ours, in flat shapes on its south face */
function mural(b: Batch) {
  const z = MURAL.z1, at = (x: number, y: number, d: number) => [x, y, z + d], tri = (a: number[], c: number[], e: number[], hex: number, d: number) => facet(b, at(a[0], a[1], d), at(c[0], c[1], d), at(e[0], e[1], d), at(e[0], e[1], d), [0, 0, 1], hex);
  const cx = -8.6, disc = (x: number, y: number, q: number, hex: number, d: number) => { for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, e = (i + 1) / 20 * Math.PI * 2; tri([x, y], [x + Math.cos(a) * q, y + Math.sin(a) * q], [x + Math.cos(e) * q, y + Math.sin(e) * q], hex, d); } };
  // big flat shapes behind it, as on the wall in the owner's picture: blue, orange and yellow cut across each other
  const T3 = (pts: number[][], hex: number, d: number) => { for (let i = 1; i + 1 < pts.length; i++) tri(pts[0], pts[i], pts[i + 1], hex, d); };
  T3([[-13.9, 0.1], [-12.1, 0.1], [-13.9, 1.6]], 0xf5a13a, 0.006); T3([[-13.9, 1.6], [-12.1, 0.1], [-10.9, 0.1], [-13.9, 2.6]], 0x1f6fd0, 0.006); T3([[-13.9, 2.6], [-13.9, 3.1], [-12.6, 3.1], [-11.5, 1.6], [-12.42, 1.35]], 0x35b7d8, 0.006);
  T3([[-12.6, 3.1], [-10.6, 3.1], [-11.5, 1.6]], 0xf7c84a, 0.006); T3([[-6.1, 0.1], [-4.1, 0.1], [-3.1, 1.5], [-5.2, 2.1]], 0xf7c84a, 0.006); T3([[-5.2, 2.1], [-3.1, 1.5], [-3.1, 3.1], [-4.6, 3.1]], 0x1f6fd0, 0.006);
  disc(cx - 1.5, 1.35, 1.05, 0xf7c84a, 0.012); disc(cx - 1.5, 1.35, 0.78, 0xf5a13a, 0.018);
  for (const [y, w, h] of [[0.12, 8.6, 0x1f8f9c], [0.34, 7.4, 0x37b3b5], [0.55, 6, 0x9bdcd6]]) facet(b, at(cx - w / 2, y, 0.024), at(cx + w / 2, y, 0.024), at(cx + w / 2, y + 0.13, 0.024), at(cx - w / 2, y + 0.13, 0.024), [0, 0, 1], h);
  const O = 0xee6b1f, T = [[1.5, 0.1], [1.35, 0.8], [1.1, 1.5], [0.75, 2.15]];
  for (let i = 0; i < 3; i++) { const w = 0.17 - i * 0.03; facet(b, at(cx + T[i][0] - w, T[i][1], 0.03), at(cx + T[i][0] + w, T[i][1], 0.03), at(cx + T[i + 1][0] + w - 0.03, T[i + 1][1], 0.03), at(cx + T[i + 1][0] - w + 0.03, T[i + 1][1], 0.03), [0, 0, 1], O); }
  for (let f = 0; f < 9; f++) {
    const a = -0.55 + f * (Math.PI + 1.1) / 8, L = 1.35 - 0.25 * Math.max(0, Math.sin(a)), X = cx + 0.75, Y = 2.15, p = (t: number) => [X + Math.cos(a) * L * t, Math.min(3.1, Y + Math.sin(a) * L * 0.75 * t - 0.75 * t * t * (0.35 + 0.4 * Math.abs(Math.cos(a))))];
    for (let i = 0; i < 5; i++) { const q = p(i / 5), e = p((i + 1) / 5), w0 = 0.16 * Math.sin(Math.PI * (i / 5 * 0.9 + 0.1)), w1 = 0.16 * Math.sin(Math.PI * ((i + 1) / 5 * 0.9 + 0.1)); facet(b, at(q[0], q[1] - w0, 0.036), at(e[0], e[1] - w1, 0.036), at(e[0], e[1] + w1 * 0.6, 0.036), at(q[0], q[1] + w0 * 0.6, 0.036), [0, 0, 1], f % 2 ? O : 0xf58a3c); }
  }
}

/** the panel at the end of the gym's glass, which hides the stair to the Overlook: facets of teal, blue, orange and cream */
function gymMural(b: Batch) {
  const x = GYM.x1 + 0.012, z0 = GYM.z1 + 0.05, w = 4.9, h = 4.4, nx = 4, ny = 4, hue = [0xf07a2a, 0x1c7f8e, 0xf4d58a, 0x2bb7c9, 0x1b5fa8, 0xf7ead0, 0xe9552b, 0x0f5866];
  const at = (i: number, j: number) => [x, 0.08 + h * Math.min(1, Math.max(0, (j + (i > 0 && i < nx && j > 0 && j < ny ? 0.32 * Math.sin(i * 5.1 + j * 2.3) : 0)) / ny)), z0 + w * (i + (i > 0 && i < nx && j > 0 && j < ny ? 0.34 * Math.sin(i * 2.7 + j * 4.1) : 0)) / nx];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const a = at(i, j), c = at(i + 1, j), d = at(i + 1, j + 1), e = at(i, j + 1), k = (i * 3 + j * 5) % 8;
    if ((i + j) % 2) { facet(b, a, c, d, d, [1, 0, 0], hue[k]); facet(b, a, d, e, e, [1, 0, 0], hue[(k + 3) % 8]); } else { facet(b, a, c, e, e, [1, 0, 0], hue[k]); facet(b, c, d, e, e, [1, 0, 0], hue[(k + 3) % 8]); }
  }
}
/** a colour as the batches hold it: linear, 0 to 1 */
const lin = (hex: number) => [16, 8, 0].map((s) => { const v = ((hex >> s) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
