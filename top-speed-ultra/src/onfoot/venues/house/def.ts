// The Orangewood Studio at level 1 as a VenueDef (PROJECT_OC_HOUSE.md §16.2, slice 2: "a venue as data"): Mara's tyre
// shop on the ground floor of the drive.json building at game (-4968.6, -8355.2), an outside stair to a landing, and
// one rented room on the roof, about 6 x 8 m. Everything is ours: the shop, its name and sign, Mara, the room.
//
// One frame serves the driving exterior (src/game/anaheim/House.ts, in the street batch) and the walking page
// (./main.ts): u runs along the building's west face (north positive), v runs into the building (east positive), the
// origin is the middle of that face at ground level. Both draw from the numbers below, so the shop you step out at
// is the one you drove up to. This file has no three.js and no page code: the game imports it.
import type { VenueDef, Budget, Room, P2, Placement, Wall } from '../../engine/venue-def';
import type { Emitter } from '../../engine/geom';

export const HOUSE_NAME = 'The Orangewood Studio';
export const SHOP_NAME = "Mara's Tyres";
/** the hand-painted board over the bays (our own name; to be searched against real OC businesses before release, §18 Q10) */
export const SHOP_SIGN = "MARA'S TYRES";
/** the building in src/data/anaheim/drive.json that the house replaces: x, z (dm), width, depth (dm), height (dm), angle (mrad) */
export const HOUSE_BLD = [-49686, -83552, 473, 380, 58, 1814] as const;

const CX = HOUSE_BLD[0] / 10, CZ = HOUSE_BLD[1] / 10, W = HOUSE_BLD[2] / 10, D = HOUSE_BLD[3] / 10;
/** the street batch's box angle for this footprint (Blocks.ts building(): width along the face) */
export const ANGLE = -HOUSE_BLD[5] / 1000;
const C = Math.cos(ANGLE), S = Math.sin(ANGLE);
export const HALF_W = W / 2, DEPTH = D;
/** the frame: U along the west face (north), V into the building (east), O the face's middle (game x, z) */
export const U: P2 = [-C, S], V: P2 = [-S, -C];
export const O: P2 = [CX + (D / 2) * S, CZ + (D / 2) * C];
export const toGame = (a: number, b: number): P2 => [O[0] + a * U[0] + b * V[0], O[1] + a * U[1] + b * V[1]];
export const toFrame = (x: number, z: number): P2 => { const dx = x - O[0], dz = z - O[1]; return [dx * U[0] + dz * U[1], dx * V[0] + dz * V[1]]; };
/** the car's heading (Physics psi: forward is sin, cos) when it faces the shop */
export const FACE_SHOP = Math.atan2(V[0], V[1]);

/** the venue prompt's point and radius (§16.2: 30 m round the forecourt point; Diamond Boulevard's 48 m is 115 m away) */
export const FORECOURT = { x: -5026, z: -8358, r: 30 };
/** South Dupont Drive's east leg (drive.json link 632), which the forecourt opens off */
export const DUPONT_X = -5031.6;

/** the layout, in frame metres ([u, v]); heights in metres */
export const L = {
  /** the shop storey; its flat roof is the studio's floor and the landing's */
  floorY: 4.0,
  /** the studio's ceiling above its floor, and the top of the studio's roof (two storeys, about 7.6 m) */
  ceil: 2.75, top: 7.6,
  /** the front of the shop you can walk into by day: the bay with the lift and the counter */
  front: { a0: -6, a1: 8, b0: 0, b1: 9 },
  /** the roll-up door (open by day), a second bay that stays shut, the shop's side door (lit at night) */
  bay: { a0: -5, a1: -1, h: 3.4 },
  bay2: { a0: -14, a1: -10, h: 3.4 },
  door: { a0: 4.4, a1: 5.4, h: 2.2 },
  /** Mara's counter (along the face) and where she stands behind it */
  counter: { a0: 2.2, a1: 7.0, b: 5.6 },
  mara: [4.6, 6.5] as P2,
  /** where you stand to talk to her, and the side door's step (where she waits after dark for the key) */
  talk: [4.6, 4.3] as P2,
  sideStep: [4.9, -0.8] as P2,
  /** the outside stair (rising north along the face), the landing (the porch, empty in slice 2), the studio */
  stair: { a0: 8.4, a1: 14.5, b0: -1.35, b1: -0.15 },
  landing: { a0: 14.5, a1: 18.0, b0: -1.75, b1: 0.4 },
  studio: { a0: 12, a1: 20, b0: 0.4, b1: 6.4 },
  studioDoor: { a0: 15.6, a1: 16.6 },
  /** the window east toward the 57, over the desk */
  eastWindow: { a0: 13.4, a1: 16.4, y0: 0.95, y1: 2.25 },
  /** the window west over the forecourt (Diamond Boulevard's lights a block west) */
  westWindow: { a0: 17.2, a1: 19.4, y0: 1.0, y1: 2.2 },
  /** the gate at the foot of the stair: locked until Mara gives you the key */
  gate: [8.15, -0.75] as P2,
  mailbox: [7.55, -2.0] as P2,
  /** the dark neon spot over the side door (the Restored TYRES Neon is a later Legendary card) */
  neon: { a0: 3.6, a1: 6.2, y: 3.0 },
  /** the sign board over the bays */
  sign: { a: -7.6, w: 8.4, y: 4.47, h: 1.3 },
  /** your car's stall in the forecourt, facing the shop, and the drivable apron round it */
  car: { a: 0.6, b: -8.5 },
  apron: { half: 6.0, end: -9.0 },
  /** the forecourt's concrete, from the Dupont kerb to the face */
  forecourt: { a0: -16, a1: 21 },
};

/** the drivable apron from South Dupont Drive into the forecourt, ending short of the shop (game metres, x0 z0 x1 z1) */
export function apronLine(): [number, number, number, number] {
  const [bx] = toGame(L.car.a, 0);
  const b0 = (DUPONT_X - bx) / V[0];
  const [x0, z0] = toGame(L.car.a, b0), [x1, z1] = toGame(L.car.a, L.apron.end);
  return [x0, z0, x1, z1];
}
/** the stall your car is staged at (game metres; psi faces the shop) */
export function carStall() { const [x, z] = toGame(L.car.a, L.car.b); return { x, z, psi: FACE_SHOP }; }

/** the shop's hours (ours, placeholders: TODO confirm with the owner): Mon-Fri 8-18, Sat 8-16, Sun shut */
export const SHOP_HOURS: [number, number][] = [[0, 0], [8, 18], [8, 18], [8, 18], [8, 18], [8, 18], [8, 16]];
/** the shop is open (Mara at the counter, the roll-up up) by this clock; the game's venueClock decides the clock */
export function shopOpen(day: number, hour: number) { const [a, b] = SHOP_HOURS[((day % 7) + 7) % 7]; return hour >= a && hour < b; }
export const shopHoursText = (day: number) => { const [a, b] = SHOP_HOURS[((day % 7) + 7) % 7]; return a === b ? 'Shut today' : `Open ${a} to ${b > 12 ? b - 12 : b}`; };

/** Mara's lines (her idle at the counter, two lines), and the key scene (§4.2) */
export const MARA = {
  name: 'Mara',
  lines: ['Pressures are free. Tyres are not.', 'Third step on your stair creaks. I keep meaning to fix it.'],
  key: "You've been parking out front for a week. Here.",
  night: 'Shop’s shut. Your stair’s round the side.',
};
/** the active miles before Mara has a word (§4.2); Auto-drive miles don't count (progress.ts tick) */
export const KEY_MILES = 5;
/** the two first-visit hints, each shown once (localStorage 'house.seen') */
export const HINTS = { stairs: "Mara's shop is downstairs. Your door is up the stairs.", drive: 'Tap Drive to go back to your car.' } as const;

const wall = (id: string, a: P2, b: P2, openings: Wall['openings'] = []): Wall => ({ id, a, b, t: 0.2, glazed: false, openings });
const rect = (r: { a0: number; a1: number; b0: number; b1: number }): P2[] => [[r.a0, r.b0], [r.a1, r.b0], [r.a1, r.b1], [r.a0, r.b1]];
const ROOMS: Room[] = [
  { id: 'shop', outer: rect(L.front), inner: rect({ a0: L.front.a0 + 0.2, a1: L.front.a1 - 0.2, b0: 0.2, b1: L.front.b1 - 0.2 }), floorY: 0, ceilingM: 3.6, roofM: L.floorY,
    walls: [wall('shop-face', [L.front.a0, 0], [L.front.a1, 0], [
      { s0: L.bay.a0 - L.front.a0, s1: L.bay.a1 - L.front.a0, kind: 'door', y0: 0, y1: L.bay.h, id: 'rollup' },
      { s0: L.door.a0 - L.front.a0, s1: L.door.a1 - L.front.a0, kind: 'door', y0: 0, y1: L.door.h, id: 'side-door' }]),
    wall('shop-south', [L.front.a0, 0], [L.front.a0, L.front.b1]), wall('shop-north', [L.front.a1, 0], [L.front.a1, L.front.b1]), wall('shop-back', [L.front.a0, L.front.b1], [L.front.a1, L.front.b1])] },
  { id: 'studio', outer: rect(L.studio), inner: rect({ a0: L.studio.a0 + 0.15, a1: L.studio.a1 - 0.15, b0: L.studio.b0 + 0.15, b1: L.studio.b1 - 0.15 }), floorY: L.floorY, ceilingM: L.ceil, roofM: L.top,
    walls: [wall('studio-west', [L.studio.a0, L.studio.b0], [L.studio.a1, L.studio.b0], [
      { s0: L.studioDoor.a0 - L.studio.a0, s1: L.studioDoor.a1 - L.studio.a0, kind: 'door', y0: 0, y1: 2.1, id: 'studio-door' },
      { s0: L.westWindow.a0 - L.studio.a0, s1: L.westWindow.a1 - L.studio.a0, kind: 'window', y0: L.westWindow.y0, y1: L.westWindow.y1 }]),
    wall('studio-east', [L.studio.a0, L.studio.b1], [L.studio.a1, L.studio.b1], [
      { s0: L.eastWindow.a0 - L.studio.a0, s1: L.eastWindow.a1 - L.studio.a0, kind: 'window', y0: L.eastWindow.y0, y1: L.eastWindow.y1, id: 'east-window' }]),
    wall('studio-south', [L.studio.a0, L.studio.b0], [L.studio.a0, L.studio.b1]), wall('studio-north', [L.studio.a1, L.studio.b0], [L.studio.a1, L.studio.b1])] },
];

const P = (type: string, id: string, at: P2, rot = 0, opts?: Placement['opts']): Placement => ({ type, id, at, rot, opts });
/** what's in it: the studio's furniture and the six fixed starter pieces (plain props, not cards: no crate bench, no card
 *  book, no decor spots in slice 2), the shop's counter, lift and tyres, the forecourt's stacks and the mailbox.
 *  rot turns the piece about y (0: its front faces -v, toward the forecourt); opts.y raises it off its floor. */
const OBJECTS: Placement[] = [
  // the studio (floor at L.floorY)
  P('bed', 'bed', [19.0, 5.2], Math.PI / 2),
  P('couch', 'couch', [17.15, 2.7], -Math.PI / 2),
  P('rug', 'rug', [15.9, 2.9]),
  P('coffee-table', 'coffee-table', [15.6, 2.9]),
  P('kitchenette', 'kitchenette', [12.45, 3.9], Math.PI / 2),
  P('desk', 'desk', [14.9, 5.95], Math.PI),
  P('chair', 'desk-chair', [14.9, 5.2]),
  P('starter', 'doormat', [16.1, -0.25], 0, { piece: 'doormat' }),
  P('starter', 'desk-lamp', [14.3, 6.0], 0, { piece: 'desk-lamp', y: 0.76 }),
  P('starter', 'key-hook', [15.1, 0.55], 0, { piece: 'key-hook', y: 1.45 }),
  P('starter', 'cork-board', [13.2, 0.55], 0, { piece: 'cork-board', y: 1.25 }),
  P('starter', 'wall-clock', [12.15, 2.6], Math.PI / 2, { piece: 'wall-clock', y: 2.05 }),
  P('starter', 'potted-plant', [12.55, 5.9], 0, { piece: 'potted-plant' }),
  // the shop (ground floor)
  P('counter', 'counter', [(L.counter.a0 + L.counter.a1) / 2, L.counter.b], 0, { len: L.counter.a1 - L.counter.a0 }),
  P('lift', 'lift', [-3.0, 5.0], Math.PI / 2),
  P('tyre-rack', 'rack-back', [0.6, 8.4], Math.PI, { len: 5 }),
  P('tyre-rack', 'rack-side', [-5.5, 6.0], -Math.PI / 2, { len: 4 }),
  P('compressor', 'compressor', [7.3, 7.8]),
  // the forecourt
  P('tyres', 'stack-1', [-8.0, -1.0], 0, { n: 5 }), P('tyres', 'stack-2', [-8.9, -1.1], 0, { n: 4 }), P('tyres', 'stack-3', [-8.4, -2.0], 0, { n: 6 }),
  P('tyres', 'stack-4', [-15.2, -1.0], 0, { n: 5 }), P('tyres', 'stack-5', [-16.1, -1.3], 0, { n: 3 }),
  P('tyres', 'stack-6', [2.6, -0.9], 0, { n: 4 }),
  P('mailbox', 'mailbox', L.mailbox),
  P('air', 'air-pump', [-6.8, -0.7]),
];

/** the lights (frame u, v as x, z): the studio's pendant and the desk lamp, the shop's tubes, the side door's lamp and
 *  the forecourt's pole (ch 1: on after dark; ch 0: on while lit inside; ch 2: the shop's, on while it's open) */
const LIGHTS: Emitter[] = [
  { x: 16.0, y: L.floorY + 2.55, z: 3.4, i: 7, ch: 0, reach: 7 },
  { x: 14.3, y: L.floorY + 1.15, z: 6.0, i: 3, ch: 0, reach: 3 },
  { x: -2.5, y: 3.4, z: 4.5, i: 8, ch: 2, reach: 9 }, { x: 4.6, y: 3.4, z: 4.5, i: 8, ch: 2, reach: 9 },
  { x: 4.9, y: 2.55, z: -0.35, i: 6, ch: 1, reach: 6, down: 2.5 },
  { x: 16.2, y: L.floorY + 2.3, z: -0.4, i: 4, ch: 1, reach: 5, down: 2.3 },
  { x: -11.0, y: 6.2, z: -14.0, i: 9, ch: 1, reach: 16, down: 6.2 },
];

const budget = (calls: number, tris: number, frameCalls: number, frameTris: number): Budget => ({
  calls, tris, frameCalls, frameTris, live: 1, staff: 1,
  drawn: { inside: { lod0: 0, lod1: 1, atLod: 1 }, outside: { lod0: 0, lod1: 1, atLod: 1 }, overhead: { lod0: 0, lod1: 1, atLod: 1 } },
  cars: { inside: { near: 0, yours: 'standin' }, outside: { near: 6, yours: 'detailed' }, overhead: { near: 6, yours: 'detailed' } },
  castPeople: 1, fillerMinM: 6,
});

const inRect = (r: { a0: number; a1: number; b0: number; b1: number }, u: number, v: number) => u > r.a0 && u < r.a1 && v > r.b0 && v < r.b1;

export const HOUSE_DEF: VenueDef = {
  id: 'house',
  name: HOUSE_NAME,
  template: 'house-studio',
  // (the street slice is Diamond Boulevard's, a block west: the page builds the block with lot57/data.ts buildStreets)
  slice: () => Promise.resolve(null),
  frame: { origin: O, u: U, v: V },
  anchor: [CX, CZ],
  groundM: 0,
  // (the real footprint at the spot is dropped from the street slice and the generic box from the driving batch)
  site: { dropBld: [HOUSE_BLD[0], HOUSE_BLD[1]] },
  // where you can walk outside: the forecourt from the Dupont kerb to the face, and along it
  edge: [[L.forecourt.a0, -40], [L.forecourt.a1, -40], [L.forecourt.a1, 0], [L.forecourt.a0, 0]],
  schedule: { capacity: 2, hours: SHOP_HOURS, bands: [], events: [], weather: { rain: 0, fog: 0 }, noiseSeed: 57 },
  rooms: ROOMS,
  indoor: (u, v) => inRect(L.front, u, v) || inRect(L.studio, u, v),
  ceilingM: L.ceil,
  zones: [],
  slots: [],
  objects: OBJECTS,
  lights: LIGHTS,
  staff: { posts: [{ id: 'mara', at: L.mara }], maxDrawn: { low: 1, hd: 1, ultra: 1 } },
  trees: [],
  parking: { stalls: [{ x: L.car.a, z: L.car.b, face: 0, row: 0, mine: true, ada: false }], yours: 0 },
  lines: [...MARA.lines, MARA.key],
  sim: 'light',
  palette: { stucco: '#d8c6a2', trim: '#2e4a3c', sign: '#f1e6cc', letters: '#a8352a', rollup: '#8c9298', siding: '#e9dfc9', door: '#3a5a76', steel: '#3b4045', concrete: '#a39d92' },
  budgets: { low: budget(150, 250e3, 150, 250e3), hd: budget(350, 700e3, 500, 1.1e6), ultra: budget(600, 1.5e6, 1400, 3.6e6) },
};
