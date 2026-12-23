// The Schefller's rooftop deck: where everything stands, how high the floor is under every step, what stops you and
// where you can sit (phase 3; owner-refs/briefs/schefller-interior-rooftop-2026-12-21.md, sections 3, 5 and 6; the
// owner's three rooftop pictures are in owner-refs). x and z are local metres; every height here is measured from
// the deck (levels.ts ROOF_Y), so 0 is the paving, -1.2 the pool's floor and 4.8 the Overlook.
//
// No Three.js and no page objects: it runs in Node (tests/schefller-roof.mjs).
import { boxMM, circ, seg, type Collider } from '../../lot57/collide';
import type { Seat } from '../../lot57/venue';

export interface Rect { x0: number; x1: number; z0: number; z1: number }
const R = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });
export const within = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

export const DECK = R(-34, 14, -139, -91);
/** the water's surface, a hand below the paving, in both pools */
export const WATER = -0.1;
/** the lap pool: 25 m north to south, 1.2 m deep, wider over its northern 7 m; striped steps down its whole west side */
export const POOL = { ...R(-20, -14, -126, -101), depth: 1.2, steps: 4, tread: 0.45 };
export const POOL_WIDE = R(-14, -12.5, -126, -119);
/** the sun shelf north of it, a quarter metre deep */
export const SHELF = { ...R(-20, -12.5, -131, -126), depth: 0.25 };
/** the jacuzzi: steps on its west side, a bench round the other three */
export const JACUZZI = { ...R(-3, 0.5, -121, -115), depth: 0.9, steps: 3, tread: 0.3, bench: 0.45, benchDepth: 0.5 };
/** every hole in the paving */
export const BASINS: Rect[] = [POOL, POOL_WIDE, SHELF, JACUZZI];
export const inBasin = (x: number, z: number) => BASINS.some((b) => within(b, x, z, 0.001));

/** the gym you look into; its roof (and the store beside it) is the Overlook, up a straight stair behind the mural panel */
export const GYM = R(-34, -26, -125, -104);
export const OVERLOOK = { ...R(-34, -26, -125, -99), y: 4.8 };
export const CLIMB = { ...R(-34, -26, -99, -97.5), top: -32.4 };       // it climbs from x -26 westward to the landing at `top`
export const BED = R(-26, -25, -125, -102);                             // the planted strip before the gym's glass
export const LAWN = R(-33.6, -26.8, -138.6, -126);
export const TURF = R(3.2, 13.4, -133, -103);
export const PERGOLA = { ...R(-26, -14, -138.6, -133), top: 2.9 };
export const MURAL = { ...R(-14, 1, -139, -133.4), top: 3.2 };
/** the bar under the pergola: you stand (or sit) west of its counter, whoever serves stands east of it */
export const BAR = { x: -16.9, z0: -138.2, z1: -134, depth: 0.6, top: 1.08, post: -15.6 };
export const SCREEN = { x: -19.5, z: -97.4, w: 8, h: 4.5, foot: 1.25 };
export const CABANA = { ...R(-13, -8.8, -99.6, -95.4), top: 2.75 };
/** the lift's and stair A's head; both open north */
export const CORE = { ...R(-6, 2, -98, -91.6), top: 2.8 };
/** the doors a level needs clear: the lift, stair A and stair B (levels.ts LIFT, STAIR_A, STAIR_B) */
export const DOORS = { lift: { x0: -5.2, x1: -4, z: -98 }, stairA: { x0: -1.1, x1: 0.3, z: -98 }, stairB: { x0: -2.7, x1: -1.3, z: -133.4 } };
const SHAFTS: Rect[] = [R(-5.8, -3.4, -98, -95.6), R(-2.8, 2, -98, -92.4), R(-4.4, 0.4, -139, -133.4)];

// ------------------------------------------------------------------------------------------------------ the floor
/** how far down a basin's floor is at (x, z); 0 outside. The steps are walked as a slope: no jolt a step */
export function depthAt(x: number, z: number): number {
  if (within(SHELF, x, z) && z <= SHELF.z1) return Math.min(SHELF.depth, 0.9 * Math.min(x - SHELF.x0, SHELF.x1 - x, z - SHELF.z0));
  if (within(POOL, x, z) || within(POOL_WIDE, x, z)) {
    const west = ((x - POOL.x0) / (POOL.steps * POOL.tread)) * POOL.depth, north = SHELF.depth + ((z - POOL.z0) / 1.4) * (POOL.depth - SHELF.depth);
    return Math.max(0, Math.min(POOL.depth, west, north));
  }
  if (within(JACUZZI, x, z)) return Math.min(JACUZZI.depth, ((x - JACUZZI.x0) / (JACUZZI.steps * JACUZZI.tread)) * JACUZZI.depth);
  return 0;
}
/** the floor's height above (or below) the deck */
export function floorAt(x: number, z: number): number {
  if (within(OVERLOOK, x, z) && z <= OVERLOOK.z1) return OVERLOOK.y;
  if (within(CLIMB, x, z)) return OVERLOOK.y * Math.min(1, Math.max(0, (CLIMB.x1 - x) / (CLIMB.x1 - CLIMB.top)));
  return -depthAt(x, z);
}
/** how much of you is under water, standing here: 0 dry, else metres */
export const wade = (x: number, z: number) => Math.max(0, WATER - floorAt(x, z));

// ------------------------------------------------------------------------------------------------- what stands on it
export interface Lounger { x: number; z: number; rot: number; color: number; water?: boolean }
const face = (dx: number, dz: number) => Math.atan2(dx, dz);
const EAST = face(1, 0), NORTH = face(0, -1), SOUTH = face(0, 1), WEST = face(-1, 0);
/** the bolsters, in the pictures' order */
const BOLSTERS = [0xd8323c, 0x2f6fd0, 0xf2c230, 0xa6cf3a, 0xf07a2a, 0x2bb7c9];
export const LOUNGERS: Lounger[] = [];
for (let i = 0; i < 8; i++) LOUNGERS.push({ x: -22.7, z: -122.6 + i * 2.6 + (i % 2 ? -0.35 : 0.35), rot: EAST, color: BOLSTERS[i % 6] });
for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) LOUNGERS.push({ x: 5 + i * 2.2 + (i % 2 ? -0.25 : 0.25), z: row ? -112 : -126, rot: NORTH, color: BOLSTERS[(i + row * 3 + 1) % 6] });
// three more on the paving between the sun shelf and the jacuzzi, under one umbrella, as in the day picture
for (const [i, x] of [-10.4, -8.2, -6].entries()) LOUNGERS.push({ x, z: -122.4, rot: NORTH, color: BOLSTERS[(i + 3) % 6] });
// two rows out in front of the lift, their bolsters towards you as you step out, and a row along the lap pool's east side
for (const [row, z] of [-106, -110.6].entries()) for (const [i, x] of [-2.6, -0.4, 1.8].entries()) LOUNGERS.push({ x, z: z + (i % 2 ? 0.25 : 0), rot: NORTH, color: BOLSTERS[(i + row * 3 + 2) % 6] });
for (let i = 0; i < 4; i++) LOUNGERS.push({ x: -11.75, z: -113.6 + i * 2.6, rot: WEST, color: BOLSTERS[(i + 4) % 6] });
for (const x of [-17.7, -15]) LOUNGERS.push({ x, z: -128.6, rot: SOUTH, color: 0xffffff, water: true });
/** cream daybeds with bright cushions, between the lap pool and the jacuzzi */
export const DAYBEDS = [-113.4, -109.6, -105.8].map((z, i) => ({ x: -8.6, z, w: 2.1, d: 1.9, a: BOLSTERS[(i * 2) % 6], b: BOLSTERS[(i * 2 + 3) % 6] }));
/** black square umbrellas: between the pairs of loungers, one by the three near the shelf. None by the daybeds: from the jacuzzi they stood in front of the big screen */
export const UMBRELLAS = [...[-121.3, -116.1, -110.9, -105.7].map((z) => ({ x: -23.9, z })), { x: 6.1, z: -124.4 }, { x: 10.5, z: -124.4 }, { x: 6.1, z: -110.4 }, { x: 10.5, z: -110.4 }, { x: -9.3, z: -120.8 }, { x: 0.7, z: -104.3 }, { x: -1.5, z: -109 }];
/** a row of wicker poufs along the jacuzzi's far side, clear of its steps, as in the sunset picture */
export const POUFS = [-120, -118.7, -117.3, -116].map((z) => ({ x: 1.75, z, r: 0.36 }));
export const PALMS = [
  { x: -24.6, z: -96.2, h: 7.2 }, { x: -14.3, z: -96.4, h: 7.8 }, { x: -30.2, z: -132.2, h: 6.6 }, { x: 12.2, z: -101, h: 7.4 },
  { x: 12.4, z: -135.8, h: 6.8 }, { x: 4.2, z: -94, h: 6.2 }, { x: -9.6, z: -130.6, h: 6.9 },
  // the row behind the screen and the cabana, as in the sunset pictures
  { x: -21.8, z: -92, h: 7.6 }, { x: -17.2, z: -92, h: 6.9 }, { x: -12.2, z: -92.3, h: 8 }, { x: -9.9, z: -92.3, h: 6.6 },
];
/** dark planters (and the palms' tubs): [x, z, width, depth] */
export const PLANTERS: [number, number, number, number][] = [
  [-24.6, -96.2, 1.3, 1.3], [-14.3, -96.4, 1.3, 1.3], [12.2, -101, 1.5, 1.5], [12.4, -135.8, 1.5, 1.5], [4.2, -94, 1.5, 1.5], [-9.6, -130.6, 1.4, 1.4],
  [9, -92, 6, 0.8], [-20, -92, 8, 0.8], [7, -137.8, 6, 0.8], [2.9, -98.6, 0.8, 2.6],
  [-11, -92.3, 4.4, 1], [SCREEN.x, -98.1, 7.6, 0.7], [13.1, -121.6, 1.3, 2], [13.1, -115.2, 1.3, 2],
  [-8, -102.5, 2.8, 0.9], [2.2, -102.3, 1.6, 0.9],
];
/** small trees in them (lot57/trees.ts): `s` as there */
export const TREES = [{ x: 7.2, z: -92, s: 0.34 }, { x: 10.8, z: -92, s: 0.4 }, { x: 5, z: -137.8, s: 0.4 }, { x: 9, z: -137.8, s: 0.34 }, { x: 2.9, z: -99.2, s: 0.34 }, { x: 13.1, z: -121.6, s: 0.44 }, { x: 13.1, z: -115.2, s: 0.4 }, { x: -8.5, z: -102.5, s: 0.36 }, { x: 2.3, z: -102.3, s: 0.38 }, { x: -30.4, z: -140, s: 0.4 }, { x: -24.6, z: -140, s: 0.34 }, { x: -17.4, z: -140, s: 0.42 }, { x: 6, z: -140, s: 0.36 }];
/** the hedge beyond the north rail, in the same dark tubs: [x, width], out of reach */
export const HEDGE: [number, number][] = [[-29, 9.6], [-19, 9.6], [7.5, 12.6]];
/** the lounge under the pergola: two sofas face to face, a low table between */
export const SOFAS = [{ x: -24.9, z: -135.8, w: 0.95, d: 3, rot: Math.PI / 2 }, { x: -21.3, z: -135.8, w: 0.95, d: 3, rot: -Math.PI / 2 }];
export const TABLE = { x: -23.1, z: -135.8, r: 0.34 };
/** the dark ring seat round the lawn's palm */
export const RING = { x: -30.2, z: -132.2, r0: 0.75, r1: 1.35, y: 0.45 };
export const LAMPS: [number, number][] = [[-25.2, -127.4], [-11.2, -103], [-11.2, -124], [2.4, -124], [2.4, -109], [13.2, -118], [-3, -128], [-8, -93.4], [-28.5, -94]];
export const RAILS = [{ z: -121.2 }, { z: -108.4 }];                   // the stainless handrails into the lap pool
export const STOOLS = [-137.4, -136.4, -135.4, -134.5].map((z) => ({ x: BAR.x - 0.62, z }));

// ------------------------------------------------------------------------------------------------------- what stops you
export function roofColliders(): Collider[] {
  const c: Collider[] = [], wall = (x0: number, z0: number, x1: number, z1: number, tag = 'wall', tall = true, t = 0.12) => c.push(seg(x0, z0, x1, z1, t, tag, tall));
  // the edge: a glass balustrade on a low kerb, all the way round (it stops at the building's own west wall)
  const D = DECK;
  wall(D.x0, D.z0, D.x1, D.z0, 'glass', false); wall(D.x1, D.z0, D.x1, D.z1, 'glass', false); wall(D.x1, D.z1, D.x0, D.z1, 'glass', false); wall(D.x0, D.z1, D.x0, D.z0);
  // the lap pool: in and out by the west steps and by the shelf; a rail's height of nothing elsewhere would be a drop
  const P = POOL, W = POOL_WIDE, J = JACUZZI, lip = (a: number, b: number, x: number, z: number) => wall(a, b, x, z, 'pool edge', false, 0.08);
  lip(P.x1, W.z1, P.x1, P.z1); lip(P.x0 + 0.5, P.z1, P.x1, P.z1); lip(W.x1, W.z0, W.x1, W.z1); lip(W.x0, W.z1, W.x1, W.z1);
  for (const r of RAILS) wall(P.x0 - 0.15, r.z, P.x0 + 1.5, r.z, 'rail', false, 0.06);
  // the jacuzzi: the bench stops your legs, its back is the edge
  c.push(boxMM(J.x1 - J.bench, J.z0, J.x1 + 0.05, J.z1, 'bench'), boxMM(J.x0 + 0.95, J.z0 - 0.05, J.x1, J.z0 + J.bench, 'bench'), boxMM(J.x0 + 0.95, J.z1 - J.bench, J.x1, J.z1 + 0.05, 'bench'));
  // the gym, the store and the stair up to the Overlook (the platform's rails are its walls below)
  const O = OVERLOOK, K = CLIMB;
  wall(O.x1, O.z0, O.x1, O.z1); wall(O.x0, O.z0, O.x1, O.z0); wall(K.top + 0.1, O.z1, O.x1, O.z1); wall(K.x0, K.z1 + 0.1, K.x1, K.z1 + 0.1);
  c.push(boxMM(BED.x0, BED.z0, BED.x1, BED.z1, 'planter'));
  // the mural block, stair B and the core: walls round each shaft with its door left open
  const M = MURAL, d = DOORS;
  wall(M.x0, M.z1, d.stairB.x0, M.z1); wall(d.stairB.x1, M.z1, M.x1, M.z1); wall(M.x0, M.z0, M.x0, M.z1); wall(M.x1, M.z0, M.x1, M.z1);
  wall(-4.45, M.z0, -4.45, M.z1); wall(0.45, M.z0, 0.45, M.z1);
  const C = CORE;
  wall(C.x0, C.z0, d.lift.x0, C.z0); wall(d.lift.x1, C.z0, d.stairA.x0, C.z0); wall(d.stairA.x1, C.z0, C.x1, C.z0);
  wall(C.x0, C.z0, C.x0, C.z1); wall(C.x1, C.z0, C.x1, C.z1); wall(C.x1, C.z1, C.x0, C.z1); wall(-5.87, C.z0, -5.87, C.z1); wall(-3.3, C.z0, -3.3, C.z1); wall(-2.87, C.z0, -2.87, C.z1); wall(C.x0, -95.5, -3.3, -95.5);
  // the pergola: four posts, the counter and the back bar
  const G = PERGOLA;
  for (const x of [G.x0 + 0.2, -20, G.x1 - 0.2]) for (const z of [G.z0 + 0.2, G.z1 - 0.2]) if (x < -14.5 || z < -138) c.push(boxMM(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 'post', false));
  c.push(boxMM(BAR.x - 0.05, BAR.z0, BAR.x + BAR.depth, BAR.z1, 'counter'));
  // the screen's frame, the cabana's back and side
  c.push(boxMM(SCREEN.x - SCREEN.w / 2 - 0.15, SCREEN.z - 0.15, SCREEN.x + SCREEN.w / 2 + 0.15, SCREEN.z + 0.35, 'sign', true));
  const B = CABANA;
  wall(B.x0, B.z1, B.x1, B.z1); wall(B.x1, B.z0 + 0.2, B.x1, B.z1); c.push(boxMM(B.x0 + 0.5, B.z1 - 1.05, B.x1 - 0.3, B.z1 - 0.1, 'bench'), boxMM(B.x0 - 0.1, B.z0 - 0.1, B.x0 + 0.1, B.z0 + 0.1, 'post'));
  for (const l of LOUNGERS) { const ns = Math.abs(Math.cos(l.rot)) > 0.5; c.push(boxMM(l.x - (ns ? 0.36 : 0.98), l.z - (ns ? 0.98 : 0.36), l.x + (ns ? 0.36 : 0.98), l.z + (ns ? 0.98 : 0.36), 'lounger')); }
  for (const b of DAYBEDS) c.push(boxMM(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, 'daybed'));
  for (const b of SOFAS) c.push(boxMM(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, 'bench'));
  c.push(circ(TABLE.x, TABLE.z, TABLE.r, 'stool'));
  for (const u of UMBRELLAS) c.push(circ(u.x, u.z, 0.08, 'pole'));
  for (const p of POUFS) c.push(circ(p.x, p.z, p.r, 'stool'));
  for (const s of STOOLS) c.push(circ(s.x, s.z, 0.18, 'stool'));
  for (const [x, z, w, dd] of PLANTERS) c.push(boxMM(x - w / 2, z - dd / 2, x + w / 2, z + dd / 2, 'planter'));
  for (const [x, z] of LAMPS) c.push(circ(x, z, 0.08, 'pole'));
  c.push(circ(RING.x, RING.z, RING.r1, 'bench'));
  return c;
}

/** the cells a body may stand on: the deck, the pools, the Overlook and its stair; `rect` is WalkGrid.rect. The lift's cab
 *  and both stairs are in it too, flat at the deck: the inside's own code owns the heights in there (levels.ts) */
export function paintRegion(rect: (x0: number, z0: number, x1: number, z1: number, v?: 0 | 1) => void) {
  const D = DECK, z = (r: Rect, v: 0 | 1) => rect(r.x0, r.z0, r.x1, r.z1, v);
  z(D, 1);
  z(MURAL, 0); z(CORE, 0); for (const s of SHAFTS) z(s, 1);
}

// ------------------------------------------------------------------------------------------------------------- seats
/** where you can lie, sit and soak; kind 'lawn' is the page's reclined seat. Heights are given here from the deck (-0.5 is
 *  the jacuzzi's bench) and kept in the Seat from the floor you sit down from, because the player stays at that floor's
 *  height while seated (lot57/player.ts sit). Ids start at 9000, clear of Diamond Boulevard's own */
export function roofSeats(): Seat[] {
  const out: Seat[] = [], put = (x: number, z: number, y: number, f: number, kind: Seat['kind'], at: string, ax: number, az: number) => out.push({ id: 9000 + out.length, x, z, y: y - floorAt(ax, az), face: f, kind, at, ax, az });
  for (const l of LOUNGERS) {
    // get on from the foot of a poolside one (its sides are its neighbours'), from the side of the rest
    const fx = Math.sin(l.rot), fz = Math.cos(l.rot), poolside = l.rot === EAST, lapside = l.rot === WEST, side = l.water ? (l.x < -16 ? -0.85 : 0.85) : Math.round((l.x - 5) / 2.2) % 2 ? 0.8 : -0.8;
    put(l.x - fx * 0.15, l.z - fz * 0.15, l.water ? 0.1 : 0.4, l.rot, 'lawn', l.water ? 'sun shelf' : 'loungers', l.x + (poolside ? 1.4 : lapside ? -1.4 : side), l.z);
  }
  for (const b of DAYBEDS) for (const s of [-0.45, 0.45]) put(b.x - 0.1, b.z + s, 0.48, WEST, 'lawn', 'daybeds', b.x - b.w / 2 - 0.5, b.z + s);
  const J = JACUZZI;
  for (const z of [-119.6, -118, -116.4]) put(J.x1 - 0.26, z, -J.benchDepth, WEST, 'bench', 'jacuzzi', J.x1 - 1.0, z);
  for (const x of [-1.2, -0.4]) { put(x, J.z0 + 0.26, -J.benchDepth, SOUTH, 'bench', 'jacuzzi', x, J.z0 + 1.0); put(x, J.z1 - 0.26, -J.benchDepth, NORTH, 'bench', 'jacuzzi', x, J.z1 - 1.0); }
  for (const p of POUFS) put(p.x, p.z, 0.42, WEST, 'bench', 'jacuzzi side', p.x + 0.85, p.z);
  for (const b of SOFAS) for (const z of [-0.8, 0.8]) put(b.x, b.z + z, 0.46, b.rot, 'bench', 'pergola', b.x + Math.sin(b.rot) * 0.95, b.z + z);
  for (const s of STOOLS) put(s.x, s.z, 0.78, EAST, 'stool', 'pergola bar', s.x - 0.6, s.z);
  for (const x of [-11.9, -10.9, -9.9]) put(x, CABANA.z1 - 0.62, 0.46, NORTH, 'bench', 'cabana', x, CABANA.z1 - 1.5);
  for (const a of [0, 1, 2, 3, 4, 5]) { const t = a * Math.PI / 3 + 0.3, s = Math.sin(t), k = Math.cos(t); put(RING.x + s * 1.08, RING.z + k * 1.08, RING.y, t, 'bench', 'lawn', RING.x + s * 1.8, RING.z + k * 1.8); }
  return out;
}
/** the pergola bar in the page's own shape (lot57/venue.ts CounterSpot, whose ids are Lot 57's) */
export const ROOF_BAR = { label: 'the pergola bar', x: BAR.x, z0: BAR.z0 + 0.2, z1: BAR.z1 - 0.2, side: -1 as const, setX: BAR.x + 0.18, setY: BAR.top, staff: { x: BAR.post, workX: BAR.post + 0.5, y: 0, z: -136, z0: BAR.z0 + 0.4, z1: BAR.z1 - 0.4, face: WEST, workFace: EAST } };
/** the plan's proof frames, as [eye above the deck, bearing in degrees east of north] */
export const VIEWS = {
  overlook: { x: -26.5, z: -100, y: 6.5, bearing: 37 }, south: { x: -17, z: -128, y: 1.65, bearing: 184 }, southwest: { x: -1, z: -117, y: 1.65, bearing: 222 },
};
