// The Schefller, floors 2 to 5: one hallway, built once and stood on whichever storey you are on. Its paint, its
// numerals and its pictures change with the storey (Room's accent, NUMERAL and PICTURE); what the neighbours have left
// outside their doors is each storey's own small mesh. y is 0 at the finished floor. Plan (build plan, section 3):
//   south hall  x -26..14, z -100..-98   lift and stair A on its south side, doors 09-16 along it, the window at x 14
//   long hall   x -3..-1,  z -133.4..-100   doors 01-04 west, 05-08 east, stair B at its north end
import { boxMM, circ, type Collider } from '../lot57/collide';
import type { Seat } from '../lot57/venue';
import { landingWall, wall, ACCENT, CREAM, DARK, LAMP, OAK, STAIR_DOOR, STEEL, WHITE, type Hole } from './core';
import { UV } from './atlas';
import { STAIR_A, STAIR_B } from './levels';
import { CARPET, GLYPH, NUMERAL, PICTURE, Room, TERRAZZO } from './room';

export const HALL = { ceiling: 2.72, x0: -26, x1: 14, z0: -100, z1: -98, lx0: -3, lx1: -1, lz: -133.4 };
export const WINDOW = { z0: -99.8, z1: -98.2, sill: 0.42, head: 2.42 };
/** the sixteen doors: number, where, and the way it faces ('e' into the long hall from its west side ...) */
export interface Door { n: number; x: number; z: number; face: 'n' | 'e' | 'w' }
export const DOORS: Door[] = [
  ...[-105.5, -113, -120.5, -128].map((z, i) => ({ n: 1 + i, x: HALL.lx0, z, face: 'e' as const })),
  ...[-105.5, -113, -120.5, -128].map((z, i) => ({ n: 5 + i, x: HALL.lx1, z, face: 'w' as const })),
  ...[-8, -10.9, -13.8, -16.7, -19.6, -22.45, -24.9].map((x, i) => ({ n: 9 + i, x, z: HALL.z1, face: 'n' as const })),
  { n: 16, x: 5.2, z: HALL.z1, face: 'n' },
];
const HALF = 0.5, TOP = 2.12;                   // a door's opening
/** turn a door's own frame (facing +z, x to its right) to the way it faces */
const TURN = { n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
const LIGHTS_S = [-24, -19.5, -15, -10.5, -4.6, 1.4, 6.4, 11.4], LIGHTS_L = [-103, -107, -111, -115, -119, -123, -127, -131.4];
/** the ceiling lamps a polished floor mirrors (x, z, half sizes) */
export const HALL_RECTS = LIGHTS_S.map((x) => [x, -99, 0.7, 0.14]);

export function hall() {
  const r = new Room('hall', 0.34, 0.1), { ceiling: H, x0, x1, z0, z1, lx0, lx1, lz } = HALL, R = 1.06;
  // floors: terrazzo at the landing, a wool runner in the storey's colour with a pale border elsewhere
  const runner = (a0: number, b0: number, a1: number, b1: number, along: 'x' | 'z') => {
    const m = 0.24, o = { kind: CARPET, step: 1.1 };
    if (along === 'x') { r.flat(a0, b0, a1, b0 + m, 0, 0x6b6a66, o); r.flat(a0, b1 - m, a1, b1, 0, 0x6b6a66, o); r.flat(a0, b0 + m, a1, b1 - m, 0, 0xc4c0b8, { ...o, accent: 0.72 }); }
    else { r.flat(a0, b0, a0 + m, b1, 0, 0x6b6a66, o); r.flat(a1 - m, b0, a1, b1, 0, 0x6b6a66, o); r.flat(a0 + m, b0, a1 - m, b1, 0, 0xc4c0b8, { ...o, accent: 0.72 }); }
  };
  runner(x0, z0, -7, z1, 'x'); r.flat(-7, z0, 2.6, z1, 0, 0xf0ece4, { kind: TERRAZZO, step: 1 }); runner(2.6, z0, x1, z1, 'x'); runner(lx0, lz, lx1, z0, 'z');
  r.flat(-5.2, z1, -4, z1 + 0.13, 0, STEEL); r.flat(STAIR_A.dx0, z1, STAIR_A.dx1, z1 + 0.13, 0, STEEL); r.flat(STAIR_B.dx0, lz - 0.13, STAIR_B.dx1, lz, 0, STEEL);
  r.flat(x0, z0, x1, z1, H, WHITE, { step: 1.4 }, false); r.flat(lx0, lz, lx1, z0, H, WHITE, { step: 1.4 }, false);
  // lamps set in the ceiling
  const lamp = (x: number, z: number, a: number, b: number) => { r.flat(x - a, z - b, x + a, z + b, H - 0.012, LAMP, { emit: 1 }, false); r.lampAt(x, H - 0.18, z, 1.75, 6.5, 0.35); };
  for (const x of LIGHTS_S) lamp(x, -99, 0.7, 0.14); for (const z of LIGHTS_L) lamp(-2, z, 0.14, 0.7);
  // walls: the storey's colour to shoulder height under a cream rail, white above; the colour goes all the way up at
  // the landing, at the ends and round the numeral
  const band = (axis: 'x' | 'z', at: number, f: 1 | -1, a: number, b: number, holes: Hole[] = [], full = false) => {
    const o = { step: 1 };
    if (full) { wall(r, axis, at, f, a, b, 0, H, 0xffffff, holes, { ...o, accent: 1 }); } else {
      wall(r, axis, at, f, a, b, 0.1, R, 0xffffff, holes, { ...o, accent: 1 }); wall(r, axis, at, f, a, b, R + 0.05, H, WHITE, holes, o);
      wall(r, axis, at + f * 0.012, f, a, b, R, R + 0.05, CREAM, holes, { step: 2 });
    }
    wall(r, axis, at + f * 0.012, f, a, b, 0, 0.1, DARK, holes, { step: 2 });
  };
  const holes = (f: Door['face'], a: number, b: number): Hole[] => DOORS.filter((d) => d.face === f).map((d) => (f === 'n' ? d.x : d.z)).filter((v) => v > a && v < b).map((v) => [v - HALF, v + HALF, 0, TOP]);
  band('z', z0, 1, x0, -9.2); band('z', z0, 1, -9.2, lx0, [], true); band('z', z0, 1, lx1, x1);
  band('z', z1, -1, x0, -6.4, holes('n', x0, -6.4)); const sign = landingWall(r, -6.4, 2.6, H, { stairs: STAIR_A }); band('z', z1, -1, 2.6, x1, holes('n', 2.6, x1));
  band('x', lx0, 1, lz, z0, holes('e', lz, z0)); band('x', lx1, -1, lz, z0, holes('w', lz, z0));
  band('x', x0, 1, z0, z1, [], true);
  wall(r, 'x', x1, -1, z0, z1, 0, H, 0xffffff, [[WINDOW.z0, WINDOW.z1, WINDOW.sill, WINDOW.head]], { accent: 1, step: 0.8 });
  wall(r, 'z', lz, 1, lx0, lx1, 0, H, 0xffffff, [[STAIR_B.dx0, STAIR_B.dx1, 0, STAIR_DOOR]], { accent: 1, step: 0.8 });
  // what the light can't go through: everything that isn't hall, from just behind the doors (they stand back 13 cm)
  const d = 0.14;
  r.block(x0 - 1, 0, z0 - 1, lx0 - d, H, z0); r.block(x0 - 1, 0, lz - 1, lx0 - d, H, z0); r.block(lx1 + d, 0, lz - 1, x1 + 1, H, z0); r.block(x0 - 1, 0, z1 + d, x1 + 1, H, z1 + 1); r.block(x0 - 1, 0, z0, x0, H, z1);
  r.block(lx0 - 0.1, 0, lz - 1, lx1 + 0.1, H, lz); r.block(x0, H, lz, x1, H + 0.3, z1); r.block(x0, -0.3, lz, x1, 0, z1);
  r.block(x1, 0, z0, x1 + 0.4, WINDOW.sill, z1); r.block(x1, WINDOW.head, z0, x1 + 0.4, H, z1);
  // the numeral, 1.2 m tall, facing the lift; which way the doors go under it
  const glyph = (x: number, y: number, w: number, h: number, uv: readonly number[], kind = GLYPH, em = 0.1) => r.quad([x - w / 2, y, z0 + 0.014], [x + w / 2, y, z0 + 0.014], [x + w / 2, y + h, z0 + 0.014], [x - w / 2, y + h, z0 + 0.014], 0xffffff, { kind, uv, accent: 1, emit: em });
  glyph(-4.6, 1.0, 0.92, 1.36, UV.numeral, NUMERAL, 0.22);
  const pair = (x: number, y: number, n: number, s: number) => { glyph(x, y, s * 0.62, s, UV.digit(Math.floor(n / 10))); glyph(x + s * 0.55, y, s * 0.62, s, UV.digit(n % 10)); };
  const to = (x: number, y: number, s: number) => r.quad([x - s, y - 0.018, z0 + 0.014], [x + s, y - 0.018, z0 + 0.014], [x + s, y + 0.018, z0 + 0.014], [x - s, y + 0.018, z0 + 0.014], 0xf2efe6, { emit: 0.08 });
  glyph(-6.65, 1.5, 0.26, 0.36, UV.left); pair(-6.37, 1.52, 9, 0.3); to(-6.07, 1.67, 0.04); pair(-5.9, 1.52, 15, 0.3);
  glyph(-3.9, 1.62, 0.22, 0.31, UV.right); pair(-3.68, 1.64, 1, 0.26); to(-3.43, 1.77, 0.03); pair(-3.3, 1.64, 8, 0.26);
  glyph(-3.9, 1.26, 0.22, 0.31, UV.right); pair(-3.68, 1.28, 16, 0.26);
  sign(-4.6, 2.47, UV.liftWord, 0.24, 0.18); sign(-0.4, 2.27, UV.stairsWord, 0.26, 0.19);
  { const zz = lz + 0.014, f = (x: number, y: number, w: number, h: number, uv: readonly number[], kind: number) => r.quad([x - w, y, zz], [x + w, y, zz], [x + w, y + h, zz], [x - w, y + h, zz], 0xffffff, { kind, uv, accent: 1, emit: 0.12 }); f(-2, 2.27, 0.26, 0.19, UV.stairsWord, GLYPH); for (const s of [-1, 1]) { r.box(-2 + s * 0.745 - 0.045, 0, lz, -2 + s * 0.745 + 0.045, STAIR_DOOR + 0.09, lz + 0.05, DARK, { faces: 'sewu', light: false }); } r.box(-2.7, STAIR_DOOR, lz, -1.3, STAIR_DOOR + 0.09, lz + 0.05, DARK, { faces: 'sud', light: false }); }
  // the doors
  for (const d of DOORS) r.at(d.x, 0, d.z, TURN[d.face], () => {
    const D = -0.13, q = (a: number, b: number, y0: number, y1: number, z: number, hex: number, o: Parameters<Room['quad']>[5] = {}) => r.quad([a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], hex, o);
    q(-HALF, HALF, 0, TOP, D, 0xf2efe8, { accent: 0.8, step: 0.75 });
    for (const [y0, y1] of [[0.22, 0.95], [1.12, 1.92]]) { q(-0.36, 0.36, y0, y1, D + 0.012, 0xcfcbc3, { accent: 0.8 }); q(-0.33, 0.33, y0 + 0.03, y1 - 0.03, D + 0.016, 0xffffff, { accent: 0.78 }); }
    r.quad([-HALF, 0, 0], [-HALF, 0, D], [-HALF, TOP, D], [-HALF, TOP, 0], WHITE); r.quad([HALF, 0, D], [HALF, 0, 0], [HALF, TOP, 0], [HALF, TOP, D], WHITE); r.flat(-HALF, D, HALF, 0, TOP, WHITE, {}, false); r.flat(-HALF, D, HALF, 0, 0.002, DARK);
    for (const s of [-1, 1]) r.box(s * (HALF + 0.045) - 0.045, 0, 0, s * (HALF + 0.045) + 0.045, TOP + 0.09, 0.03, WHITE, { faces: 'sewu', light: false });
    r.box(-HALF, TOP, 0, HALF, TOP + 0.09, 0.03, WHITE, { faces: 'sud', light: false });
    // the lever, the eye, and the number on a dark plate with a small lamp over it
    q(0.36, 0.42, 0.9, 1.12, D + 0.02, STEEL); r.box(0.26, 1.0, D + 0.02, 0.41, 1.03, D + 0.06, STEEL, { light: false }); q(-0.018, 0.018, 1.5, 1.54, D + 0.024, DARK);
    const px = HALF + 0.36;
    q(px - 0.17, px + 0.17, 1.42, 1.64, 0.014, DARK); r.box(px - 0.1, 1.7, 0, px + 0.1, 1.735, 0.07, STEEL, { faces: 'sewud', light: false }); q(px - 0.17, px + 0.17, 1.64, 1.69, 0.013, LAMP, { emit: 0.7 });
    q(px - 0.155, px - 0.06, 1.45, 1.61, 0.018, DARK, { kind: NUMERAL, uv: UV.numeral }); q(px - 0.055, px + 0.04, 1.45, 1.61, 0.018, DARK, { kind: GLYPH, uv: UV.digit(Math.floor(d.n / 10)) }); q(px + 0.045, px + 0.14, 1.45, 1.61, 0.018, DARK, { kind: GLYPH, uv: UV.digit(d.n % 10) });
  });
  // pictures between them, framed in oak, a small lamp on each
  const art = (x: number, z: number, turn: number, uv: readonly number[], w = 0.78) => r.at(x, 0, z, turn, () => {
    const h = w * 0.75, y = 1.62; r.box(-w - 0.05, y - h - 0.05, 0, w + 0.05, y + h + 0.05, 0.035, OAK, { faces: 'sewud', light: false, step: 0.9 });
    r.quad([-w, y - h, 0.04], [w, y - h, 0.04], [w, y + h, 0.04], [-w, y + h, 0.04], 0xffffff, { kind: PICTURE, uv, emit: 0.08, step: 0.8 });
  });
  art(-12.35, z0, 0, UV.pictureA); art(-20.8, z0, 0, UV.pictureB); art(5.2, z0, 0, UV.pictureB); art(lx1, -109.2, -Math.PI / 2, UV.pictureA, 0.62); art(lx0, -116.8, Math.PI / 2, UV.pictureB, 0.62); art(lx1, -124.2, -Math.PI / 2, UV.pictureB, 0.62); art(x0, -99, Math.PI / 2, UV.pictureA, 0.62);
  // on the painted wall: a picture where the west hall begins, and three stripes that run past the numeral to it
  art(-8.2, z0, 0, UV.pictureB, 0.7);
  for (const [i, y] of [0.86, 0.79, 0.72].entries()) r.quad([-9.2, y - 0.02, z0 + 0.013], [lx0, y - 0.02, z0 + 0.013], [lx0, y + 0.02, z0 + 0.013], [-9.2, y + 0.02, z0 + 0.013], 0xf2efe6, { step: 1.5, accent: i * 0.3 });
  // the window at the end: a deep reveal, the frame, daylight; beside it a bench built along the wall
  const W = WINDOW, out = x1 + 0.34;
  r.flat(x1 - 0.12, W.z0, out, W.z1, W.sill, OAK, { step: 0.8 }); r.quad([x1 - 0.12, W.sill - 0.06, W.z0], [x1 - 0.12, W.sill - 0.06, W.z1], [x1 - 0.12, W.sill, W.z1], [x1 - 0.12, W.sill, W.z0], OAK);
  r.flat(x1, W.z0, out, W.z1, W.head, WHITE, {}, false); r.quad([x1, W.sill, W.z0], [out, W.sill, W.z0], [out, W.head, W.z0], [x1, W.head, W.z0], WHITE); r.quad([out, W.sill, W.z1], [x1, W.sill, W.z1], [x1, W.head, W.z1], [out, W.head, W.z1], WHITE);
  for (const z of [W.z0, W.z1 - 0.05]) r.quad([out - 0.02, W.sill, z], [out - 0.02, W.sill, z + 0.05], [out - 0.02, W.head, z + 0.05], [out - 0.02, W.head, z], DARK);
  r.openings.push({ p: [x1, W.sill, W.z0], u: [0, 0, W.z1 - W.z0], v: [0, W.head - W.sill, 0], n: [-1, 0, 0], i: 4.2 });
  r.box(11.2, 0.05, z1 - 0.5, 13.3, 0.4, z1, OAK, { faces: 'nwe', step: 0.7 }); r.box(11.16, 0.4, z1 - 0.54, 13.34, 0.45, z1, 0xa9713f, { faces: 'nweu', step: 0.7 });
  for (const [a, b] of [[11.22, 12.24], [12.26, 13.28]]) r.box(a, 0.45, z1 - 0.52, b, 0.53, z1 - 0.02, 0xeeeae2, { faces: 'nweu', accent: 0.8, step: 0.6, light: false });
  r.at(11.5, 0.72, z1 - 0.12, 0.2, () => r.box(-0.2, -0.19, -0.07, 0.2, 0.19, 0.07, 0xf0e2c0, { light: false })); r.at(12.95, 0.72, z1 - 0.12, -0.15, () => r.box(-0.2, -0.19, -0.07, 0.2, 0.19, 0.07, 0xc21550, { light: false }));
  r.plant(10.82, z1 - 0.32, 0, 1.25, 0xf2efe8, 12, 2); r.plant(x0 + 0.42, z0 + 0.42, 0, 1.1, 0x24282c, 11, 4);
  return r;
}

/** what the neighbours leave outside: each storey's own (2 to 5), lit as the hall is */
export function neighbours(storey: number, like: Room) {
  const r = new Room(`neighbours-${storey}`, like.ambient, like.ambientDay);
  r.lamps.push(...like.lamps); r.openings.push(...like.openings);
  const door = (n: number, draw: () => void) => { const d = DOORS[n - 1]; r.at(d.x, 0, d.z, TURN[d.face], draw); };
  const mat = (home = false) => r.flat(-0.42, 0.06, 0.42, 0.5, 0.012, 0xffffff, { uv: home ? UV.home : UV.hello });
  const parcel = (x: number, z: number, w: number, h: number, y = 0) => { r.box(x - w / 2, y, z - w / 3, x + w / 2, y + h, z + w / 3, 0xb98a58, { faces: 'usew' }); r.flat(x - 0.03, z - w / 3, x + 0.03, z + w / 3, y + h + 0.003, 0xe9d9b0); };
  const shoes = (x: number, hex: number) => { for (const s of [0, 0.13]) { r.box(x + s, 0, 0.08, x + s + 0.1, 0.06, 0.36, hex, { faces: 'usew', light: false }); r.box(x + s, 0.06, 0.08, x + s + 0.1, 0.12, 0.2, hex, { faces: 'usew', light: false }); } };
  const pot = (x: number, tall: number, hex: number, k: number) => r.plant(x, 0.22, 0, tall, hex, 9, k);
  const brolly = (x: number, hex: number) => { r.cyl(x, 0.2, 0, 0.42, 0.1, 0.12, 8, DARK, { cap: false }); r.cyl(x + 0.02, 0.2, 0.25, 0.86, 0.05, 0.015, 6, hex, { light: false }); };
  const board = (x: number, a: string, hex: number) => { void a; r.at(x, 0, 0.12, 0, () => { r.box(-0.11, 0.06, 0, 0.11, 0.8, 0.03, hex, { faces: 'usewn', light: false }); for (const y of [0.16, 0.7]) r.box(-0.13, y, 0.03, 0.13, y + 0.06, 0.08, 0xf4f0e6, { light: false }); }); };
  const [A, B, C, D] = ACCENT.slice(1);
  // which doors have what, a different set on every storey
  if (storey === 2) { door(1, () => { mat(); pot(-0.85, 0.8, A, 1); }); door(5, () => mat(true)); door(6, () => { mat(); shoes(-0.95, 0xf2efe8); shoes(-1.28, C); }); door(9, () => { mat(); parcel(-0.85, 0.3, 0.5, 0.34); parcel(-0.8, 0.3, 0.34, 0.2, 0.34); }); door(12, () => { mat(true); brolly(-0.75, B); }); door(16, () => { mat(); pot(-0.8, 0.95, 0xf2efe8, 6); pot(-1.2, 0.5, D, 2); }); door(3, () => board(-0.8, '', D)); }
  if (storey === 3) { door(2, () => { mat(); board(-0.85, '', A); }); door(7, () => { mat(true); pot(-0.8, 1.0, C, 3); }); door(8, () => { mat(); parcel(-0.85, 0.28, 0.44, 0.4); }); door(10, () => { mat(); shoes(-0.95, DARK); }); door(13, () => { mat(true); pot(-0.8, 0.7, A, 5); brolly(-1.15, C); }); door(16, () => { mat(true); shoes(-0.98, 0xc21550); shoes(-1.3, 0xc21550); }); }
  if (storey === 4) { door(1, () => { mat(true); brolly(-0.75, A); brolly(-1.05, B); }); door(4, () => { mat(); pot(-0.8, 1.1, B, 2); }); door(6, () => { mat(); board(-0.82, '', B); board(-1.12, '', 0xf2efe8); }); door(9, () => mat(true)); door(11, () => { mat(); pot(-0.8, 0.8, 0xf2efe8, 4); }); door(14, () => { mat(); parcel(-0.9, 0.3, 0.6, 0.28); shoes(-1.6, 0x7a3b2e); }); door(16, () => { mat(); pot(-0.82, 0.6, A, 7); }); }
  if (storey === 5) { door(2, () => { mat(); pot(-0.8, 0.9, 0xe06a1c, 1); pot(-1.2, 0.55, 0xf2efe8, 3); }); door(3, () => mat(true)); door(5, () => { mat(); shoes(-0.95, B); }); door(8, () => { mat(true); brolly(-0.75, D); }); door(10, () => { mat(); parcel(-0.85, 0.3, 0.42, 0.42); }); door(12, () => { mat(); board(-0.8, '', 0xc21550); }); door(15, () => { mat(true); pot(-0.8, 0.8, B, 8); }); door(16, () => { mat(true); pot(-0.85, 1.2, D, 9); pot(-1.3, 0.7, A, 4); }); }
  return r;
}

/** the hallway's walls (what you slide along and what stops the camera) */
export function hallWalls(): Collider[] {
  const { x0, x1, z0, z1, lx0, lx1, lz } = HALL, w = 'wall';
  const out = [
    boxMM(x0 - 1, z0 - 0.6, lx0, z0, w, true), boxMM(lx1, z0 - 0.6, x1 + 1, z0, w, true), boxMM(x0 - 0.6, z0 - 0.6, x0, z1 + 0.6, w, true), boxMM(x1, z0 - 0.6, x1 + 0.6, z1 + 0.6, w, true),
    boxMM(lx0 - 0.6, lz - 0.1, lx0, z0, w, true), boxMM(lx1, lz - 0.1, lx1 + 0.6, z0, w, true),
    boxMM(x0 - 0.6, z1, -5.9, z1 + 0.6, w, true), boxMM(2.05, z1, x1 + 0.6, z1 + 0.6, w, true),
    boxMM(11.16, z1 - 0.54, 13.34, z1, 'bench'), circ(10.82, z1 - 0.32, 0.24, 'planter'), circ(x0 + 0.42, z0 + 0.42, 0.24, 'planter'),
  ];
  return out;
}
/** the window bench: two places, facing the hall; you turn your head to the window */
export const BENCH: Seat[] = [11.75, 12.75].map((x, i) => ({ id: 9000 + i, x, z: HALL.z1 - 0.28, y: 0.5, face: Math.PI, kind: 'bench', at: 'schefller', ax: x, az: -99.05 }));
