// The Schefller, floors 2 to 5: one hallway, built once and stood on whichever storey you are on. Its paint, its
// numerals and its pictures change with the storey (Room's accent, NUMERAL and PICTURE); what the neighbours have left
// outside their doors is each storey's own small mesh. y is 0 at the finished floor. Plan (build plan, section 3):
//   south hall  x -26..14, z -100..-98   lift and stair A on its south side, doors 09-16 along it, the window at x 14
//   long hall   x -3..-1,  z -133.4..-100   doors 01-04 west, 05-08 east, stair B at its north end
import { boxMM, circ, type Collider } from '../lot57/collide';
import type { Seat } from '../lot57/venue';
import { landingWall, wall, ACCENT, BRASS, DARK, drum, LAMP, OAKS, SCONCE_Y, sconce, STAIR_DOOR, STEELS, tableLamp, WALNUT, WHITE, type Hole } from './core';
import { UV } from './atlas';
import { STAIR_A, STAIR_B } from './levels';
import { BEAD, CEIL, CUT, CUT_NUMERAL, GLYPH, LINEN, METAL, NUMERAL, PAPER, PICTURE, PLANK, Room, RUNNER, TERRAZZO, WASH, WOOD } from './room';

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
const HALF = 0.5, TOP = 2.12, LAP = 0.012;       // a door's opening; how far its recess runs on behind the frame
/** a door's own light and number stand this far from its middle, on the handle's side; a picture's light hangs this high */
const SIDE = 0.86, PICK = 2.34;
/** turn a door's own frame (facing +z, x to its right) to the way it faces */
const TURN = { n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
const LIGHTS_S = [-24, -19.5, -15, -10.5, -4.6, 1.4, 6.4, 11.4], LIGHTS_L = [-103, -107, -111, -115, -119, -123, -127, -131.4];
/** the ceiling lamps a polished floor mirrors (x, z, half sizes) */
export const HALL_RECTS = LIGHTS_S.map((x) => [x, -99, 0.17, 0.17]);

export function hall() {
  const r = new Room('hall', 0.4, 0.1), { ceiling: H, x0, x1, z0, z1, lx0, lx1, lz } = HALL, R = 1.06;
  // floors: terrazzo at the landing; elsewhere oak boards with a woven runner in the storey's colour laid down the middle
  const runner = (a0: number, a1: number, c: number, along: 'x' | 'z') => {
    const o = { kind: PLANK, step: 1.6 }, w = 0.75;
    if (along === 'x') { r.flat(a0, c - 1, a1, c - w, 0, OAKS, o); r.flat(a0, c + w, a1, c + 1, 0, OAKS, o); r.flat(a0, c - w, a1, c + w, 0.004, 0xffffff, { kind: RUNNER, accent: 1, step: 1, uv: [-w, a0, w, a1], up: true }); }
    else { r.flat(c - 1, a0, c - w, a1, 0, OAKS, { ...o, up: true }); r.flat(c + w, a0, c + 1, a1, 0, OAKS, { ...o, up: true }); r.flat(c - w, a0, c + w, a1, 0.004, 0xffffff, { kind: RUNNER, accent: 1, step: 1, uv: [-w, a0, w, a1] }); }
  };
  runner(x0, -7, -99, 'x'); r.flat(-7, z0, 2.6, z1, 0, 0xf4e2c6, { kind: TERRAZZO, step: 1 }); runner(2.6, x1, -99, 'x'); runner(lz, z0, -2, 'z');
  for (const x of [-7, 2.6]) r.flat(x - 0.025, z0, x + 0.025, z1, 0.005, BRASS); r.flat(lx0, z0 - 0.05, lx1, z0, 0.005, BRASS);
  r.flat(-5.2, z1, -4, z1 + 0.13, 0, STEELS, { kind: METAL }); r.flat(STAIR_A.dx0, z1, STAIR_A.dx1, z1 + 0.13, 0, OAKS, { kind: WOOD }); r.flat(STAIR_B.dx0, lz - 0.13, STAIR_B.dx1, lz, 0, OAKS, { kind: WOOD });
  // the ceiling: a band of the storey's colour down both sides, a warm round of light at every lamp
  const ceil = (at: number[], a0: number, a1: number, c: number, along: 'x' | 'z') => {
    const L = [...at].sort((p, q) => p - q), cut = [a0, ...L.slice(1).map((v, i) => (v + L[i]) / 2), a1]; L.forEach((l, i) => { const p = cut[i], q = cut[i + 1], o = { kind: CEIL, step: 1.9 };
      if (along === 'x') r.quad([p, H, c + 1], [p, H, c - 1], [q, H, c - 1], [q, H, c + 1], WHITE, { ...o, uv: [1, p - l, -1, q - l] }); else r.quad([c - 1, H, p], [c + 1, H, p], [c + 1, H, q], [c - 1, H, q], WHITE, { ...o, uv: [-1, p - l, 1, q - l] }); });
  };
  ceil(LIGHTS_S, x0, x1, -99, 'x'); ceil(LIGHTS_L, lz, z0, -2, 'z');
  for (const x of LIGHTS_S) drum(r, x, -99, H, 0.24, 1.7); for (const z of LIGHTS_L) drum(r, -2, z, H, 0.24, 1.7);
  // walls: tongue and groove in the storey's colour to shoulder height under an oak rail, its wallpaper above; the colour
  // goes all the way up at the landing, at the ends and round the numeral. The panels run down behind the skirting to the floor: stopped short, you saw past them from above. A wall light by every door, one over every picture
  const band = (axis: 'x' | 'z', at: number, f: 1 | -1, a: number, b: number, holes: Hole[] = [], lights: [number, number][] = [], full = false) => {
    const t = { kind: WOOD, step: 2.4 };
    wall(r, axis, at, f, a, b, 0, R, 0xffffff, holes, { step: 1.8, accent: 1, kind: BEAD }, lights); wall(r, axis, at, f, a, b, R, H, full ? 0xffffff : WHITE, holes, { step: 1.8, accent: full ? 1 : 0.1, kind: full ? WASH : PAPER }, lights);
    wall(r, axis, at + f * 0.02, f, a, b, R - 0.01, R + 0.05, OAKS, holes, t); wall(r, axis, at + f * 0.014, f, a, b, 0, 0.12, WALNUT, holes, t);
  };
  const holes = (f: Door['face'], a: number, b: number): Hole[] => DOORS.filter((d) => d.face === f).map((d) => (f === 'n' ? d.x : d.z)).filter((v) => v > a && v < b).map((v) => [v - HALF - 0.03, v + HALF + 0.03, 0, TOP + 0.03]);   // (its edges are behind the frame, never in the recess)
  /** beside each door's number, on the handle's side */
  const by = (f: Door['face'], a = -200, b = 200) => DOORS.filter((d) => d.face === f && (f === 'n' ? d.x : d.z) > a && (f === 'n' ? d.x : d.z) < b).map((d) => [f === 'n' ? d.x - SIDE : f === 'e' ? d.z - SIDE : d.z + SIDE, SCONCE_Y] as [number, number]);
  const ART_N: [number, number][] = [[-20.8, 0], [-12.35, 0], [5.2, 0]], over = (v: [number, number][]) => v.map(([a]) => [a, PICK] as [number, number]);
  const northW: [number, number][] = [[-24.6, SCONCE_Y], ...over([ART_N[0]]), [-16.6, SCONCE_Y], ...over([ART_N[1]])], northE: [number, number][] = [[1.6, SCONCE_Y], ...over([ART_N[2]]), [9.0, SCONCE_Y], [12.6, SCONCE_Y]];
  band('z', z0, 1, x0, -9.2, [], northW); band('z', z0, 1, -9.2, lx0, [], [[-8.2, PICK], [-5.45, 2.3]], true); band('z', z0, 1, lx1, x1, [], northE);
  band('z', z1, -1, x0, -6.4, holes('n', x0, -6.4), by('n', x0, -6.4)); const sign = landingWall(r, -6.4, 2.6, H, { stairs: STAIR_A }); band('z', z1, -1, 2.6, x1, holes('n', 2.6, x1), [...by('n', 2.6, x1), [10.2, SCONCE_Y]]);
  const westL: [number, number][] = [...by('e'), [-116.8, PICK], [-109.2, SCONCE_Y], [-124.2, SCONCE_Y], [-131.6, SCONCE_Y]], eastL: [number, number][] = [...by('w'), [-109.2, PICK], [-124.2, PICK], [-116.8, SCONCE_Y], [-131.6, SCONCE_Y]];
  band('x', lx0, 1, lz, z0, holes('e', lz, z0), westL); band('x', lx1, -1, lz, z0, holes('w', lz, z0), eastL);
  for (const [axis, at, L] of [['s', z0, [...northW, ...northE]], ['e', lx0, westL], ['w', lx1, eastL], ['n', z1, [[10.2, SCONCE_Y]]]] as ['s' | 'e' | 'w' | 'n', number, [number, number][]][]) for (const [a, y] of L) {
    const own = DOORS.some((d) => (d.face === axis) && Math.abs(Math.abs((axis === 'n' ? d.x : d.z) - a) - SIDE) < 0.01); r.at(axis === 'e' || axis === 'w' ? at : a, 0, axis === 'e' || axis === 'w' ? a : at, axis === 's' ? 0 : axis === 'n' ? Math.PI : axis === 'e' ? Math.PI / 2 : -Math.PI / 2, () => {
      if (y === SCONCE_Y) { if (!own) sconce(r, 0, y, 0.45); } else { r.box(-0.3, PICK - 0.03, 0.1, 0.3, PICK + 0.02, 0.15, BRASS, { faces: 'udsew', kind: METAL, light: false }); r.box(-0.015, PICK - 0.02, 0, 0.015, PICK + 0.01, 0.1, BRASS, { faces: 'uew', light: false }); r.flat(-0.28, 0.105, 0.28, 0.145, PICK - 0.032, LAMP, { emit: 1 }, false); r.lampAt(0, PICK - 0.1, 0.3, 0.4, 2.6); } });
  }
  band('x', x0, 1, z0, z1, [], [[-99, PICK]], true);
  wall(r, 'x', x1, -1, z0, z1, 0, H, 0xffffff, [[WINDOW.z0, WINDOW.z1, WINDOW.sill, WINDOW.head]], { accent: 1, step: 0.8, kind: WASH });
  wall(r, 'z', lz, 1, lx0, lx1, 0, H, 0xffffff, [[STAIR_B.dx0, STAIR_B.dx1, 0, STAIR_DOOR]], { accent: 1, step: 0.8, kind: WASH });
  { const j = 0.07, x = x1 - 0.03, { z0: a, z1: b, sill, head } = WINDOW; for (const [p, q, y0, y1] of [[a - j, b + j, sill - j, sill], [a - j, b + j, head, head + j], [a - j, a, sill, head], [b, b + j, sill, head]]) r.box(x, y0, p, x1, y1, q, OAKS, { faces: 'udnsw', kind: WOOD, light: false }); }
  // what the light can't go through: everything that isn't hall, from just behind the doors (they stand back 13 cm)
  const d = 0.14;
  r.block(x0 - 1, 0, z0 - 1, lx0 - d, H, z0); r.block(x0 - 1, 0, lz - 1, lx0 - d, H, z0); r.block(lx1 + d, 0, lz - 1, x1 + 1, H, z0); r.block(x0 - 1, 0, z1 + d, x1 + 1, H, z1 + 1); r.block(x0 - 1, 0, z0, x0, H, z1);
  r.block(lx0 - 0.1, 0, lz - 1, lx1 + 0.1, H, lz); r.block(x0, H, lz, x1, H + 0.3, z1); r.block(x0, -0.3, lz, x1, 0, z1);
  r.block(x1, 0, z0, x1 + 0.4, WINDOW.sill, z1); r.block(x1, WINDOW.head, z0, x1 + 0.4, H, z1);
  // the numeral, 1.2 m tall, facing the lift; which way the doors go under it
  const glyph = (x: number, y: number, w: number, h: number, uv: readonly number[], kind = CUT, em = 0.1) => r.quad([x - w / 2, y, z0 + 0.014], [x + w / 2, y, z0 + 0.014], [x + w / 2, y + h, z0 + 0.014], [x - w / 2, y + h, z0 + 0.014], 0xffffff, { kind, uv, accent: 1, emit: em });
  glyph(-4.6, 1.12, 0.88, 1.3, UV.numeral, CUT_NUMERAL, 0.3);
  const pair = (x: number, y: number, n: number, s: number) => { glyph(x, y, s * 0.62, s, UV.digit(Math.floor(n / 10))); glyph(x + s * 0.55, y, s * 0.62, s, UV.digit(n % 10)); };
  const to = (x: number, y: number, s: number) => r.quad([x - s, y - 0.018, z0 + 0.014], [x + s, y - 0.018, z0 + 0.014], [x + s, y + 0.018, z0 + 0.014], [x - s, y + 0.018, z0 + 0.014], 0xf2efe6, { emit: 0.08 });
  glyph(-6.65, 1.5, 0.26, 0.36, UV.left); pair(-6.37, 1.52, 9, 0.3); to(-6.07, 1.67, 0.04); pair(-5.9, 1.52, 15, 0.3);
  glyph(-3.9, 1.62, 0.22, 0.31, UV.right); pair(-3.68, 1.64, 1, 0.26); to(-3.43, 1.77, 0.03); pair(-3.3, 1.64, 8, 0.26);
  glyph(-3.9, 1.26, 0.22, 0.31, UV.right); pair(-3.68, 1.28, 16, 0.26);
  sign(-4.6, 2.47, UV.liftWord, 0.24, 0.18); sign(-0.4, 2.27, UV.stairsWord, 0.26, 0.19);
  { const zz = lz + 0.014, f = (x: number, y: number, w: number, h: number, uv: readonly number[], kind: number) => r.quad([x - w, y, zz], [x + w, y, zz], [x + w, y + h, zz], [x - w, y + h, zz], 0xffffff, { kind, uv, accent: 1, emit: 0.12 }); f(-2, 2.27, 0.26, 0.19, UV.stairsWord, CUT); for (const s of [-1, 1]) { r.box(-2 + s * 0.745 - 0.045, 0, lz, -2 + s * 0.745 + 0.045, STAIR_DOOR + 0.09, lz + 0.05, WALNUT, { faces: 'sewu', light: false, kind: WOOD, up: true }); } r.box(-2.7, STAIR_DOOR, lz, -1.3, STAIR_DOOR + 0.09, lz + 0.05, WALNUT, { faces: 'sud', light: false, kind: WOOD }); r.at(-2, 0, lz, 0, () => { for (const s of [-1, 1]) sconce(r, s * 0.9, SCONCE_Y, 0.4); }); }
  // the doors
  for (const d of DOORS) r.at(d.x, 0, d.z, TURN[d.face], () => {
    const D = -0.13, q = (a: number, b: number, y0: number, y1: number, z: number, hex: number, o: Parameters<Room['quad']>[5] = {}) => r.quad([a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], hex, o);
    q(-HALF - LAP, HALF + LAP, 0, TOP + LAP, D, 0xf6efe0, { accent: 0.86, step: 0.75 });
    // two sunk panels with a lit edge below and a shaded one above
    for (const [y0, y1] of [[0.26, 0.92], [1.1, 1.94]]) { q(-0.36, 0.36, y0, y1, D + 0.01, 0xa8a49c, { accent: 0.86 }); q(-0.36, 0.36, y0, y0 + 0.022, D + 0.014, 0xffffff, { accent: 0.6 }); q(-0.335, 0.335, y0 + 0.022, y1 - 0.025, D + 0.016, 0xffffff, { accent: 0.84 }); }
    // the frame in walnut, a stone step, a brass kick plate. The recess's sides and top stand 4 mm behind the frame's own
    // faces and run on past every corner: faces that only met at an edge left pinholes, a dotted line of the wall behind
    const J = HALF + 0.004, T = TOP + LAP, B = D - 0.004, F = 0.02;
    r.quad([-J, 0, F], [-J, 0, B], [-J, T, B], [-J, T, F], WALNUT, { kind: WOOD, up: true }); r.quad([J, 0, B], [J, 0, F], [J, T, F], [J, T, B], WALNUT, { kind: WOOD, up: true }); r.flat(-HALF - LAP, B, HALF + LAP, F, TOP + 0.004, WALNUT, {}, false); r.flat(-HALF - LAP, B, HALF + LAP, 0.006, 0.003, 0x8c7c66);
    for (const s of [-1, 1]) r.box(s * (HALF + 0.045) - 0.045, 0, 0, s * (HALF + 0.045) + 0.045, TOP + 0.09, 0.035, WALNUT, { faces: 'sewu', light: false, kind: WOOD, up: true });
    r.box(-HALF, TOP, 0, HALF, TOP + 0.09, 0.035, WALNUT, { faces: 'sud', light: false, kind: WOOD }); q(-0.46, 0.46, 0.02, 0.17, D + 0.012, BRASS, { kind: METAL });
    // the lever, the eye, and the number on a dark plate under the door's own light
    q(0.37, 0.43, 0.9, 1.12, D + 0.02, BRASS, { kind: METAL, up: true }); r.box(0.27, 1.0, D + 0.02, 0.42, 1.03, D + 0.065, BRASS, { faces: 'udsew', kind: METAL, light: false }); q(-0.024, 0.024, 1.5, 1.548, D + 0.02, BRASS); q(-0.013, 0.013, 1.511, 1.537, D + 0.023, DARK);
    const px = HALF + 0.36;
    q(px - 0.185, px + 0.185, 1.405, 1.655, 0.012, BRASS, { kind: METAL }); q(px - 0.17, px + 0.17, 1.42, 1.64, 0.015, 0x1d2022); sconce(r, px, SCONCE_Y, 0.5);
    q(px - 0.155, px - 0.06, 1.45, 1.61, 0.018, 0x1d2022, { kind: NUMERAL, uv: UV.numeral, emit: 0.12 }); q(px - 0.055, px + 0.04, 1.45, 1.61, 0.018, 0x1d2022, { kind: GLYPH, uv: UV.digit(Math.floor(d.n / 10)), emit: 0.12 }); q(px + 0.045, px + 0.14, 1.45, 1.61, 0.018, 0x1d2022, { kind: GLYPH, uv: UV.digit(d.n % 10), emit: 0.12 });
  });
  // pictures between them, framed in oak, a small lamp on each
  const art = (x: number, z: number, turn: number, uv: readonly number[], w = 0.78) => r.at(x, 0, z, turn, () => {
    const h = w * 0.75, y = 1.66; r.box(-w - 0.05, y - h - 0.05, 0, w + 0.05, y + h + 0.05, 0.035, WALNUT, { faces: 'sewud', light: false, kind: WOOD });
    r.quad([-w, y - h, 0.04], [w, y - h, 0.04], [w, y + h, 0.04], [-w, y + h, 0.04], 0xffffff, { kind: PICTURE, uv, emit: 0.08, step: 0.8 });
  });
  art(-12.35, z0, 0, UV.pictureA); art(-20.8, z0, 0, UV.pictureB); art(5.2, z0, 0, UV.pictureB); art(lx1, -109.2, -Math.PI / 2, UV.pictureA, 0.62); art(lx0, -116.8, Math.PI / 2, UV.pictureB, 0.62); art(lx1, -124.2, -Math.PI / 2, UV.pictureB, 0.62); art(x0, -99, Math.PI / 2, UV.pictureA, 0.62);
  // small ones between: a pair hung a little unevenly, as people do; under one of them a narrow shelf with a lamp on it
  const small = (x: number, z: number, turn: number, y: number, uv: readonly number[], w: number, h: number, hex = OAKS) => r.at(x, 0, z, turn, () => { r.box(-w - 0.025, y - h - 0.025, 0, w + 0.025, y + h + 0.025, 0.025, hex, { faces: 'sewud', light: false }); r.quad([-w, y - h, 0.028], [w, y - h, 0.028], [w, y + h, 0.028], [-w, y + h, 0.028], 0xffffff, { uv, emit: 0.06 }); });
  small(-17.7, z0, 0, 1.62, UV.leaves, 0.3, 0.225); small(-15.55, z0, 0, 1.58, UV.shapes, 0.42, 0.158, WALNUT); small(8.0, z0, 0, 1.66, UV.shapes, 0.42, 0.158); small(10.0, z0, 0, 1.58, UV.leaves, 0.32, 0.24, WALNUT); small(lx0, -108.2, Math.PI / 2, 1.62, UV.leaves, 0.3, 0.225); small(lx0, -110.2, Math.PI / 2, 1.56, UV.shapes, 0.4, 0.15, WALNUT); small(lx1, -117.8, -Math.PI / 2, 1.6, UV.shapes, 0.42, 0.158); small(lx1, -115.8, -Math.PI / 2, 1.62, UV.leaves, 0.28, 0.21, WALNUT); small(lx0, -125.3, Math.PI / 2, 1.6, UV.leaves, 0.3, 0.225, WALNUT); small(lx0, -123.1, Math.PI / 2, 1.6, UV.shapes, 0.4, 0.15);
  const shelf = (x: number, z: number, turn: number, foot: number, book: number) => r.at(x, 0, z, turn, () => {
    r.box(-0.5, 0.78, 0, 0.5, 0.82, 0.21, OAKS, { kind: WOOD }); for (const s of [-0.4, 0.37]) r.box(s, 0, 0.02, s + 0.03, 0.78, 0.19, WALNUT, { faces: 'sew', light: false }); r.box(-0.5, 0.2, 0.01, 0.5, 0.23, 0.2, OAKS, { kind: WOOD, light: false });
    tableLamp(r, -0.3, 0.82, 0.11, foot, 0.72, 0.35); r.box(-0.05, 0.23, 0.04, 0.34, 0.45, 0.17, 0xffffff, { faces: 'sew', uv: UV.books(book), light: false }); r.plant(0.32, 0.11, 0.82, 0.26, 0xf4ead6, 6, book); r.at(0.03, 0.82, 0.11, 0.3, () => r.box(-0.11, 0, -0.07, 0.11, 0.03, 0.07, 0xa3302b, { faces: 'unsew', light: false }));
    r.box(-0.36, 0.23, 0.03, -0.12, 0.4, 0.18, 0xb98a58, { faces: 'usew', kind: LINEN, light: false }); });
  shelf(-23.3, z0, 0, 0x1d7a74, 1); shelf(9.0, z0, 0, 0xa3302b, 3); shelf(lx0, -109.2, Math.PI / 2, 0xd99a2b, 2); shelf(lx1, -131.2, -Math.PI / 2, 0x27527f, 4);
  // on the painted wall: a picture where the west hall begins, and three stripes that run past the numeral to it
  art(-8.2, z0, 0, UV.pictureB, 0.64);
  for (const [i, y] of [0.8, 0.73, 0.66].entries()) r.quad([-9.2, y - 0.02, z0 + 0.013], [lx0, y - 0.02, z0 + 0.013], [lx0, y + 0.02, z0 + 0.013], [-9.2, y + 0.02, z0 + 0.013], 0xf2efe6, { step: 1.5, accent: i * 0.3 });
  // the window at the end: a deep reveal, the frame, daylight; beside it a bench built along the wall
  const W = WINDOW, out = x1 + 0.34;
  r.flat(x1 - 0.12, W.z0, out, W.z1, W.sill, OAKS, { step: 0.8, kind: PLANK, up: true }); r.quad([x1 - 0.12, W.sill - 0.06, W.z0], [x1 - 0.12, W.sill - 0.06, W.z1], [x1 - 0.12, W.sill, W.z1], [x1 - 0.12, W.sill, W.z0], OAKS, { kind: WOOD });
  r.flat(x1, W.z0, out, W.z1, W.head, WHITE, {}, false); r.quad([x1, W.sill, W.z0], [out, W.sill, W.z0], [out, W.head, W.z0], [x1, W.head, W.z0], WHITE); r.quad([out, W.sill, W.z1], [x1, W.sill, W.z1], [x1, W.head, W.z1], [out, W.head, W.z1], WHITE);
  for (const z of [W.z0, W.z1 - 0.05]) r.quad([out - 0.02, W.sill, z], [out - 0.02, W.sill, z + 0.05], [out - 0.02, W.head, z + 0.05], [out - 0.02, W.head, z], DARK);
  r.openings.push({ p: [x1, W.sill, W.z0], u: [0, 0, W.z1 - W.z0], v: [0, W.head - W.sill, 0], n: [-1, 0, 0], i: 4.2 });
  r.box(11.2, 0.05, z1 - 0.5, 13.3, 0.4, z1, OAKS, { faces: 'nwe', step: 0.7, kind: PLANK }); r.box(11.16, 0.4, z1 - 0.54, 13.34, 0.45, z1, WALNUT, { faces: 'nweu', step: 0.7, kind: WOOD });
  for (const [a, b] of [[11.22, 12.24], [12.26, 13.28]]) r.box(a, 0.45, z1 - 0.52, b, 0.53, z1 - 0.02, 0xf4ead8, { faces: 'nweu', accent: 0.7, step: 0.6, light: false, kind: LINEN });
  r.at(11.5, 0.72, z1 - 0.12, 0.2, () => r.box(-0.2, -0.19, -0.07, 0.2, 0.19, 0.07, 0xf0e2c0, { light: false, kind: LINEN })); r.at(12.95, 0.72, z1 - 0.12, -0.15, () => r.box(-0.2, -0.19, -0.07, 0.2, 0.19, 0.07, 0xd9673a, { light: false, kind: LINEN }));
  r.plant(10.82, z1 - 0.32, 0, 1.25, 0xf2efe8, 12, 2); r.plant(x0 + 0.42, z0 + 0.42, 0, 1.3, 0xd9673a, 11, 4); r.plant(x1 - 0.02, W.z0 + 0.24, W.sill, 0.3, 0xf2efe8, 7, 5);
  return r;
}

/** what the neighbours leave outside: each storey's own (2 to 5), lit as the hall is */
export function neighbours(storey: number, like: Room) {
  const r = new Room(`neighbours-${storey}`, like.ambient, like.ambientDay);
  r.lamps.push(...like.lamps); r.openings.push(...like.openings);
  const door = (n: number, draw: () => void) => { const d = DOORS[n - 1]; r.at(d.x, 0, d.z, TURN[d.face], draw); };
  const mat = (home: boolean | number = false) => r.flat(-0.44, 0.05, 0.44, 0.49, 0.012, 0xffffff, { uv: typeof home === 'number' ? UV.mat(home) : home ? UV.home : UV.hello });
  const parcel = (x: number, z: number, w: number, h: number, y = 0) => { r.box(x - w / 2, y, z - w / 3, x + w / 2, y + h, z + w / 3, 0xc89a62, { faces: 'usew', kind: LINEN }); r.flat(x - 0.03, z - w / 3, x + 0.03, z + w / 3, y + h + 0.003, 0xe9d9b0); r.quad([x - w * 0.42, y + h * 0.3, z + w / 3 + 0.004], [x + w * 0.05, y + h * 0.3, z + w / 3 + 0.004], [x + w * 0.05, y + h * 0.85, z + w / 3 + 0.004], [x - w * 0.42, y + h * 0.85, z + w / 3 + 0.004], 0xffffff, { uv: UV.label }); };
  const shoes = (x: number, hex: number) => { for (const s of [0, 0.13]) { r.box(x + s, 0, 0.08, x + s + 0.1, 0.06, 0.36, hex, { faces: 'usew', light: false }); r.box(x + s, 0.06, 0.08, x + s + 0.1, 0.12, 0.2, hex, { faces: 'usew', light: false }); } };
  const pot = (x: number, tall: number, hex: number, k: number) => r.plant(x, 0.22, 0, tall, hex, 9, k);
  const brolly = (x: number, hex: number) => { r.cyl(x, 0.2, 0, 0.42, 0.1, 0.12, 8, DARK, { cap: false }); r.cyl(x + 0.02, 0.2, 0.25, 0.86, 0.05, 0.015, 6, hex, { light: false }); };
  const board = (x: number, a: string, hex: number) => { void a; r.at(x, 0, 0.12, 0, () => { r.box(-0.11, 0.06, 0, 0.11, 0.8, 0.03, hex, { faces: 'usewn', light: false }); for (const y of [0.16, 0.7]) r.box(-0.13, y, 0.03, 0.13, y + 0.06, 0.08, 0xf4f0e6, { light: false }); }); };
  const [A, B, C, D] = ACCENT.slice(1), DZ = -0.112;
  // on the door itself: a wreath, a child's drawing under tape, a string of small lamps round the frame
  const wreath = (hex: number) => { for (let k = 0; k < 10; k++) { const a = k * 0.6283, x = Math.sin(a) * 0.17, y = 1.6 + Math.cos(a) * 0.17, u = a + 0.9, w = 0.1; r.quad([x - Math.cos(u) * w, y + Math.sin(u) * w, DZ + 0.012], [x - Math.sin(u) * 0.045, y - Math.cos(u) * 0.045, DZ + 0.022], [x + Math.cos(u) * w, y - Math.sin(u) * w, DZ + 0.012], [x + Math.sin(u) * 0.045, y + Math.cos(u) * 0.045, DZ + 0.035], [0x4f8f4a, 0x2f6a3c, 0x7aa65a][k % 3]); if (k % 2) r.box(x - 0.018, y - 0.018, DZ + 0.02, x + 0.018, y + 0.018, DZ + 0.05, hex, { faces: 'sudew', light: false }); } };
  const draw = (i: number, x = 0, y = 1.44, w = 0.13, t = 0) => { const c = Math.cos(t) * w, s = Math.sin(t) * w, P = (a: number, b: number) => [x + a * c - b * s, y + a * s + b * c, DZ + 0.018]; r.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), 0xffffff, { uv: UV.drawing(i), emit: 0.04 }); r.quad([x - 0.03, y + w - 0.015, DZ + 0.022], [x + 0.03, y + w - 0.015, DZ + 0.022], [x + 0.03, y + w + 0.02, DZ + 0.022], [x - 0.03, y + w + 0.02, DZ + 0.022], 0x9fd0d6); };
  const lamps = (hexes: number[]) => { let k = 0; const dot = (x: number, y: number) => r.box(x - 0.017, y - 0.02, 0.04, x + 0.017, y + 0.02, 0.07, hexes[k++ % hexes.length], { faces: 'sudew', emit: 0.95, light: false }); for (let y = 0.5; y < 2.2; y += 0.28) { dot(-0.58, y); dot(0.5 + 0.09, y); } for (let x = -0.45; x < 0.5; x += 0.225) dot(x, 2.22 - 0.03 * Math.cos(x * 6)); };
  const rack = (x: number) => { r.box(x - 0.34, 0.16, 0.04, x + 0.34, 0.19, 0.32, OAKS, { kind: WOOD }); r.box(x - 0.34, 0.4, 0.04, x + 0.34, 0.43, 0.32, OAKS, { kind: WOOD, light: false }); for (const s of [x - 0.34, x + 0.31]) r.box(s, 0, 0.04, s + 0.03, 0.43, 0.32, WALNUT, { faces: 'sewn', light: false }); for (const [i, h] of [0xf2efe8, 0x27527f, 0xc65f2e].entries()) for (const s of [0, 0.095]) { const a = x - 0.31 + i * 0.215 + s; r.box(a, 0.19, 0.07, a + 0.08, 0.25, 0.3, h, { faces: 'usew', light: false }); r.box(a, 0.25, 0.07, a + 0.08, 0.3, 0.17, h, { faces: 'usew', light: false }); } r.plant(x + 0.2, 0.18, 0.43, 0.28, 0xecb51f, 6, x); r.box(x - 0.28, 0.43, 0.08, x - 0.02, 0.51, 0.28, 0xe9dcc0, { faces: 'usew', kind: LINEN, light: false }); };
  const stool = (x: number, hex: number) => { r.cyl(x, 0.24, 0.4, 0.44, 0.17, 0.17, 10, OAKS, { light: false }); for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; r.cyl(x + Math.sin(a) * 0.11, 0.24 + Math.cos(a) * 0.11, 0, 0.4, 0.018, 0.018, 4, WALNUT, { cap: false, light: false }); } r.box(x - 0.11, 0.44, 0.15, x + 0.1, 0.475, 0.31, hex, { faces: 'usew', light: false }); r.box(x - 0.09, 0.475, 0.16, x + 0.11, 0.505, 0.3, 0xe9dcc0, { faces: 'usew', light: false }); r.cyl(x + 0.03, 0.23, 0.505, 0.59, 0.035, 0.04, 8, 0xf6efe0, { light: false }); };
  const surf = (x: number, hex: number, band: number) => r.at(x, 0, 0.1, 0, () => { const P = [[0.05, 0.02], [0.14, 0.18], [0.2, 0.5], [0.23, 0.95], [0.2, 1.42], [0.12, 1.8], [0.02, 2.02]]; for (let i = 0; i < 6; i++) { const [a, y0] = P[i], [b, y1] = P[i + 1], z = (y: number) => 0.14 - y * 0.06; r.quad([-a, y0, z(y0)], [a, y0, z(y0)], [b, y1, z(y1)], [-b, y1, z(y1)], i === 3 ? band : hex); r.quad([a, y0, z(y0)], [a, y0, z(y0) - 0.03], [b, y1, z(y1) - 0.03], [b, y1, z(y1)], WALNUT); r.quad([-a, y0, z(y0) - 0.03], [-a, y0, z(y0)], [-b, y1, z(y1)], [-b, y1, z(y1) - 0.03], WALNUT); } r.quad([-0.012, 0.06, 0.142], [0.012, 0.06, 0.142], [0.012, 1.98, 0.03], [-0.012, 1.98, 0.03], 0x5a3a20); });
  const basket = (x: number, hex: number) => { r.cyl(x, 0.24, 0, 0.3, 0.15, 0.19, 10, 0xb98a4e, { kind: LINEN, cap: false }); r.disc(x, 0.27, 0.24, 0.17, 10, hex); for (let k = 0; k < 4; k++) r.ball(x + Math.sin(k * 1.6) * 0.08, 0.3, 0.24 + Math.cos(k * 1.6) * 0.08, 0.065, 5, k % 2 ? hex : 0xf0e2c0); };
  // which doors have what, a different set on every storey (the handle and the number are on the right, so things stand on
  // the left or beyond the light)
  if (storey === 2) {
    door(1, () => { mat(0); pot(-0.85, 0.9, A, 1); draw(0); }); door(2, () => { mat(3); rack(-1.05); }); door(3, () => { mat(5); board(-0.8, '', D); lamps([0xffd27a, 0xff9d5c]); }); door(4, () => { mat(2); basket(-0.85, A); }); door(5, () => { mat(true); wreath(0xc9252b); }); door(6, () => { mat(7); shoes(-0.95, 0xf2efe8); shoes(-1.28, C); draw(1, -0.05, 1.46, 0.13, 0.08); }); door(7, () => { mat(1); stool(-0.9, B); }); door(8, () => { mat(4); pot(-0.85, 1.1, 0xf4ead6, 4); });
    door(9, () => { mat(); parcel(-0.85, 0.3, 0.5, 0.34); parcel(-0.8, 0.3, 0.34, 0.2, 0.34); }); door(10, () => { mat(6); wreath(0xecb51f); pot(-0.8, 0.7, D, 3); }); door(11, () => { mat(5); surf(-0.85, 0xf4ead6, A); }); door(12, () => { mat(true); brolly(-0.75, B); stool(-1.1, C); }); door(13, () => { mat(2); draw(3); lamps([0xffd27a]); }); door(14, () => { mat(1); rack(-1.0); }); door(15, () => { mat(0); basket(-0.75, C); }); door(16, () => { mat(3); pot(-0.8, 0.95, 0xf2efe8, 6); pot(-1.2, 0.5, D, 2); wreath(0xf4ead6); });
  }
  if (storey === 3) {
    door(1, () => { mat(1); wreath(0xe06a1c); pot(-0.85, 0.75, 0xd9673a, 2); }); door(2, () => { mat(5); board(-0.85, '', A); basket(-1.25, B); }); door(3, () => { mat(0); rack(-1.05); draw(2); }); door(4, () => { mat(7); shoes(-0.95, D); }); door(5, () => { mat(2); surf(-0.9, B, 0xf4ead6); }); door(6, () => { mat(4); stool(-0.9, A); lamps([0xffd27a, 0xffb347]); }); door(7, () => { mat(true); pot(-0.8, 1.0, C, 3); }); door(8, () => { mat(); parcel(-0.85, 0.28, 0.44, 0.4); draw(0, 0.02, 1.44, 0.12, -0.06); });
    door(9, () => { mat(6); lamps([0xffd27a]); pot(-0.8, 0.85, 0x1c9a98, 7); }); door(10, () => { mat(1); shoes(-0.95, DARK); wreath(0xc9252b); }); door(11, () => { mat(3); stool(-0.9, C); }); door(12, () => { mat(0); basket(-0.8, 0xf4ead6); draw(1); }); door(13, () => { mat(true); pot(-0.8, 0.7, A, 5); brolly(-1.15, C); }); door(14, () => { mat(5); rack(-1.0); }); door(15, () => { mat(2); pot(-0.75, 1.1, 0xf4ead6, 8); }); door(16, () => { mat(7); shoes(-0.98, 0xc21550); shoes(-1.3, 0xc21550); draw(3); });
  }
  if (storey === 4) {
    door(1, () => { mat(true); brolly(-0.75, A); brolly(-1.05, B); draw(2); }); door(2, () => { mat(4); surf(-0.9, 0xf4ead6, C); surf(-1.4, B, A); }); door(3, () => { mat(1); pot(-0.85, 0.9, 0xd9673a, 6); wreath(0xf4ead6); }); door(4, () => { mat(2); pot(-0.8, 1.1, B, 2); }); door(5, () => { mat(5); rack(-1.05); }); door(6, () => { mat(); board(-0.82, '', B); board(-1.12, '', 0xf2efe8); draw(1); }); door(7, () => { mat(6); basket(-0.85, D); lamps([0xffd27a, 0x9fe0ff]); }); door(8, () => { mat(0); stool(-0.9, A); });
    door(9, () => { mat(3); wreath(0xecb51f); basket(-0.75, 0xd9673a); }); door(10, () => { mat(0); surf(-0.85, A, 0xf4ead6); }); door(11, () => { mat(7); pot(-0.8, 0.8, 0xf2efe8, 4); draw(0); }); door(12, () => { mat(1); rack(-1.0); }); door(13, () => { mat(5); lamps([0xffd27a]); stool(-0.85, B); }); door(14, () => { mat(); parcel(-0.9, 0.3, 0.6, 0.28); shoes(-1.6, 0x7a3b2e); }); door(15, () => { mat(4); wreath(0xc9252b); pot(-0.75, 0.6, B, 3); }); door(16, () => { mat(2); pot(-0.82, 0.6, A, 7); basket(-1.25, B); draw(3); });
  }
  if (storey === 5) {
    door(1, () => { mat(6); lamps([0xffd27a]); basket(-0.85, 0xecb51f); }); door(2, () => { mat(3); pot(-0.8, 0.9, 0xe06a1c, 1); pot(-1.2, 0.55, 0xf2efe8, 3); draw(3); }); door(3, () => { mat(true); wreath(0xe06a1c); stool(-0.9, A); }); door(4, () => { mat(5); surf(-0.9, D, 0xf4ead6); }); door(5, () => { mat(7); shoes(-0.95, B); draw(0); }); door(6, () => { mat(0); rack(-1.05); }); door(7, () => { mat(2); pot(-0.85, 1.15, 0xf4ead6, 5); wreath(0xf4ead6); }); door(8, () => { mat(true); brolly(-0.75, D); basket(-1.1, A); });
    door(9, () => { mat(1); pot(-0.8, 0.7, 0xd9673a, 2); draw(1); }); door(10, () => { mat(4); parcel(-0.85, 0.3, 0.42, 0.42); }); door(11, () => { mat(0); lamps([0xffd27a, 0xff9d5c]); stool(-0.85, D); }); door(12, () => { mat(5); board(-0.8, '', 0xc21550); wreath(0xc9252b); }); door(13, () => { mat(2); rack(-1.0); }); door(14, () => { mat(6); basket(-0.8, C); draw(2); }); door(15, () => { mat(true); pot(-0.8, 0.8, B, 8); }); door(16, () => { mat(3); pot(-0.85, 1.2, D, 9); pot(-1.3, 0.7, A, 4); wreath(0xecb51f); });
  }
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
