// The Schefller's lobby: the glass front under the sign box, two sliding doors, and one long bright room. Straight
// ahead the concierge's desk in front of an oak wall with the building's name; a lounge under the mural to the west;
// the mail wall and two armchairs to the east; the four storeys' colours on the four columns and on the directory by
// the lift. y is 0 at the finished floor (local 0.15).
import { boxMM, circ, type Collider } from '../lot57/collide';
import type { Seat } from '../lot57/venue';
import { ACCENT, CREAM, DARK, LAMP, landingWall, OAK, STEEL, wall, WHITE } from './core';
import { UV } from './atlas';
import { STAIR_A } from './levels';
import { SCHEFLLER } from './plan';
import { GLYPH, POLISH, Room, SLATS, TERRAZZO } from './room';

const L = SCHEFLLER.lobby, D = SCHEFLLER.doors;
export const LOBBY = { x0: L.x0, x1: L.x1, z0: L.z0, z1: L.z1, front: -91, ceiling: 4.32, ax1: 2, az1: -98, alcove: 3.0, door0: D.x0, door1: D.x1, doorTop: D.top - 0.15 };
export const DESK = { x: -20, z: -101.4, staffZ: -102.35 };
const COLUMNS = [-29, -24.5, -15.5, -11].map((x, i) => ({ x, z: -95.4, hex: ACCENT[i + 1] }));
const LINES = [-30.5, -25.5, -20, -14.5, -9.5];
/** the ceiling lamps the terrazzo mirrors (x, z, half sizes) */
export const LOBBY_RECTS = [...LINES.map((x) => [x, -98, 0.09, 4.2]), [-3.4, -101, 1.6, 0.09], [-4.6, -99.2, 0.5, 0.09], [-20, -93.2, 1.4, 0.09]];
const SOFA_N = { x: -30.6, z: -100.9 }, SOFA_S = { x: -30.6, z: -96.9 };

export function lobby() {
  const r = new Room('lobby', 0.36, 0.17), { x0, x1, z0, z1, front, ceiling: H, ax1, az1, alcove: A } = LOBBY, F = { kind: TERRAZZO, step: 1.4 };
  r.flat(x0, z0, x1, front, 0, 0xf3efe7, F); r.flat(x1, z0, ax1, az1, 0, 0xf3efe7, F); r.flat(-5.2, az1, -4, az1 + 0.13, 0, STEEL); r.flat(STAIR_A.dx0, az1, STAIR_A.dx1, az1 + 0.13, 0, STEEL);
  // a well for wet shoes inside the doors
  r.flat(-21.7, -93.6, -18.3, -91.5, 0.006, 0x4c5054, { step: 1 });
  r.flat(x0, z0, x1, front, H, WHITE, { step: 2 }, false); r.flat(x1, z0, ax1, az1, A, WHITE, { step: 1.4 }, false);
  // four lines in the floor, the storeys' colours: from the doors to the lift
  for (let k = 0; k < 4; k++) { const a = -19.1 + k * 0.17, b = -99.05 + k * 0.17, o = { kind: POLISH, step: 1.4 }; r.flat(a, b, a + 0.1, -93.7, 0.006, ACCENT[k + 1], o); r.flat(a + 0.1, b, -5.25, b + 0.1, 0.006, ACCENT[k + 1], o); }
  // the ceiling's long lamps, and the alcove's
  for (const x of LINES) { r.box(x - 0.09, H - 0.1, -102.2, x + 0.09, H, -93.8, 0xffffff, { faces: 'nsew', light: false }); r.flat(x - 0.09, -102.2, x + 0.09, -93.8, H - 0.1, LAMP, { emit: 1 }, false); for (const z of [-101, -98.2, -95.4]) r.lampAt(x, H - 0.3, z, 2.7, 8.5, 0.3); }
  r.flat(-5, -101.09, -1.8, -100.91, A - 0.012, LAMP, { emit: 1 }, false); r.flat(-5.1, -99.29, -4.1, -99.11, A - 0.012, LAMP, { emit: 1 }, false); r.lampAt(-3.4, A - 0.25, -101, 2.1, 7, 0.3); r.lampAt(-4.6, A - 0.25, -99.3, 1.5, 5, 0.3); r.lampAt(0.4, A - 0.25, -99.6, 1.4, 5, 0.3);
  // west: the mural. Its wall is the deep blue-green of the evening outside
  const S = { step: 1.2 }, base = (axis: 'x' | 'z', at: number, f: 1 | -1, a: number, b: number) => wall(r, axis, at + f * 0.012, f, a, b, 0, 0.12, DARK, [], { step: 3 });
  wall(r, 'x', x0, 1, z0, z1, 0, H, 0x24444a, [], S); wall(r, 'x', x0, 1, z1, front, 0, H, WHITE, [], S); base('x', x0, 1, z0, front);
  r.box(x0, 0.95, -101.6, x0 + 0.06, 2.75, -95.4, OAK, { faces: 'udnse', light: false, step: 1.2 }); r.quad([x0 + 0.065, 1.0, -95.45], [x0 + 0.065, 1.0, -101.55], [x0 + 0.065, 2.7, -101.55], [x0 + 0.065, 2.7, -95.45], 0xffffff, { uv: UV.mural, emit: 0.06, step: 1.2 });
  // more of the neighbours' pictures: three over the lounge, two by the armchairs
  const art = (x: number, z: number, turn: number, storey: number, second: boolean, w: number) => r.at(x, 1.72, z, turn, () => { const h = w * 0.75; r.box(-w - 0.05, -h - 0.05, 0, w + 0.05, h + 0.05, 0.04, OAK, { faces: 'udsew', light: false, step: 1 }); r.quad([-w, -h, 0.045], [w, -h, 0.045], [w, h, 0.045], [-w, h, 0.045], 0xffffff, { uv: UV.picture(storey, second), emit: 0.06, step: 1 }); });
  art(-31.7, z0, 0, 2, false, 0.8); art(-29.7, z0, 0, 3, false, 0.8); art(-27.7, z0, 0, 4, true, 0.8); art(x1, -96.5, -Math.PI / 2, 4, false, 0.95); art(x1, -94.1, -Math.PI / 2, 5, true, 0.95);
  // three globes hung over the low table
  for (const [x, z, y] of [[-31.0, -99.1, 2.55], [-30.5, -98.6, 2.85], [-30.1, -99.15, 2.7]]) { r.cyl(x, z, y, H, 0.008, 0.008, 4, DARK, { cap: false, light: false }); r.ball(x, y - 0.1, z, 0.15, 10, LAMP, { emit: 0.95 }); } r.lampAt(-30.5, 2.4, -98.9, 0.9, 4.5);
  // north: white, oak ribs behind the desk with the name on a dark band, then the mail wall
  wall(r, 'z', z0, 1, x0, -24.6, 0, H, WHITE, [], S); wall(r, 'z', z0, 1, -15.4, ax1, 0, A, WHITE, [], S); wall(r, 'z', z0, 1, -15.4, x1, A, H, WHITE, [], S); base('z', z0, 1, x0, -24.6); base('z', z0, 1, -15.4, ax1);
  wall(r, 'z', z0 + 0.12, 1, -24.6, -15.4, 0, H, 0xcf9a62, [], { kind: SLATS, step: 0.9 }); r.quad([-24.6, 0, z0], [-24.6, 0, z0 + 0.12], [-24.6, H, z0 + 0.12], [-24.6, H, z0], OAK); r.quad([-15.4, 0, z0 + 0.12], [-15.4, 0, z0], [-15.4, H, z0], [-15.4, H, z0 + 0.12], OAK);
  r.box(-23, 2.34, z0 + 0.12, -17, 3.38, z0 + 0.2, 0x8e1040, { faces: 'udsew', step: 1 }); r.quad([-22.8, 2.42, z0 + 0.21], [-17.2, 2.42, z0 + 0.21], [-17.2, 3.3, z0 + 0.21], [-22.8, 3.3, z0 + 0.21], 0x8e1040, { kind: GLYPH, uv: UV.name, emit: 0.5 });
  r.lampAt(-20, 3.7, z0 + 1.2, 1.4, 4);
  // the desk: terrazzo top, ribbed front, a lamp, a bell, a bowl for the cat at its west end
  const dx = DESK.x, dz = DESK.z;
  r.box(dx - 1.9, 0, dz - 0.32, dx + 1.9, 1.02, dz + 0.32, 0x8e1040, { faces: 'nsew', kind: SLATS, step: 0.7 }); r.box(dx - 2, 1.02, dz - 0.42, dx + 2, 1.1, dz + 0.42, 0xf6f2ea, { faces: 'udnsew', kind: POLISH, step: 0.7 });
  r.cyl(dx - 1.45, dz, 1.1, 1.13, 0.11, 0.11, 10, DARK, { light: false }); r.cyl(dx - 1.45, dz, 1.13, 1.5, 0.012, 0.012, 5, 0xc9a66b, { light: false }); r.cyl(dx - 1.45, dz, 1.42, 1.62, 0.17, 0.11, 10, 0xffdca6, { emit: 0.75, light: false }); r.lampAt(dx - 1.45, 1.55, dz + 0.05, 0.35, 2.4);
  r.ball(dx + 0.55, 1.1, dz + 0.2, 0.06, 8, 0xd9b65a, {}, 0.8); r.box(dx + 0.9, 1.1, dz - 0.2, dx + 1.35, 1.42, dz - 0.17, DARK, { light: false }); r.quad([dx + 1.33, 1.13, dz - 0.205], [dx + 0.92, 1.13, dz - 0.205], [dx + 0.92, 1.4, dz - 0.205], [dx + 1.33, 1.4, dz - 0.205], 0x7fb7c9, { emit: 0.6 });
  r.plant(dx + 1.65, dz, 1.1, 0.5, 0xecb51f, 9, 2);
  r.cyl(dx - 2.5, dz + 0.2, 0, 0.055, 0.12, 0.14, 10, 0x1c9a98, { light: false }); r.flat(dx - 2.76, dz, dx - 2.24, dz + 0.42, 0.008, 0xe8dfcc);
  // the lounge: a striped rug, two sofas face to face, a low table with fruit, a lamp you could read by
  r.flat(-32.9, -100.7, -28.2, -97.1, 0.012, 0xf6efe0, { uv: UV.rug, step: 1 });
  const sofa = (x: number, z: number, turn: number, hex: number, c1: number, c2: number) => r.at(x, 0, z, turn, () => {
    r.box(-1.25, 0.1, -0.42, 1.25, 0.32, 0.42, hex, { faces: 'nsewd', step: 0.7 }); r.box(-1.25, 0.32, -0.46, 1.25, 0.86, -0.22, hex, { step: 0.7 });
    for (const s of [-1, 1]) { r.box(s * 1.17 - 0.1, 0.1, -0.46, s * 1.17 + 0.1, 0.64, 0.44, hex, { step: 0.7 }); r.box(s * 0.53 - 0.52, 0.32, -0.22, s * 0.53 + 0.52, 0.47, 0.44, hex, { faces: 'unsew', step: 0.6 }); for (const zz of [-0.36, 0.34]) r.cyl(s * 1.1, zz, 0, 0.1, 0.03, 0.04, 6, OAK, { cap: false, light: false }); }
    r.box(-0.98, 0.48, -0.2, -0.6, 0.84, -0.08, c1, { light: false }); r.box(0.55, 0.48, -0.2, 0.95, 0.84, -0.08, c2, { light: false });
  });
  sofa(SOFA_N.x, SOFA_N.z, 0, 0xd9673a, 0xecb51f, 0xf4ecd8); sofa(SOFA_S.x, SOFA_S.z, Math.PI, 0xd9673a, 0x2a62b8, 0x1c9a98);
  r.box(-31.3, 0.32, -99.35, -29.9, 0.38, -98.45, OAK, { step: 0.5 }); for (const [a, b] of [[-31.2, -99.25], [-30.06, -99.25], [-31.2, -98.6], [-30.06, -98.6]]) r.box(a, 0, b, a + 0.06, 0.32, b + 0.06, DARK, { faces: 'nsew', light: false });
  r.cyl(-30.3, -98.9, 0.38, 0.47, 0.13, 0.2, 10, 0xf4f0e6, { cap: false, light: false }); for (let k = 0; k < 5; k++) r.ball(-30.3 + Math.sin(k * 1.26) * 0.09, 0.49, -98.9 + Math.cos(k * 1.26) * 0.09, 0.055, 6, 0xf08a1f); r.ball(-30.3, 0.55, -98.9, 0.055, 6, 0xf39a2c);
  for (const [i, c] of [0x2a62b8, 0xf4ecd8, 0xc9252b].entries()) r.at(-30.95, 0.38 + i * 0.03, -98.85, i * 0.22 - 0.1, () => r.box(-0.14, 0, -0.1, 0.14, 0.028, 0.1, c, { light: false }));
  r.cyl(-33.3, -102.9, 0, 0.03, 0.18, 0.18, 10, DARK, { light: false }); r.cyl(-33.3, -102.9, 0.03, 1.55, 0.015, 0.015, 5, DARK, { light: false }); r.cyl(-33.3, -102.9, 1.42, 1.78, 0.26, 0.17, 12, 0xffdca6, { emit: 0.8, light: false }); r.lampAt(-33.2, 1.6, -102.6, 0.6, 3.5);
  r.plant(-33.2, -93.2, 0, 2.1, 0xf2efe8, 14, 1); r.plant(-26.4, -103.4, 0, 1.5, 0x24282c, 12, 6); r.plant(-14.6, -103.3, 0, 1.6, 0x24282c, 12, 3);
  // the columns, one in each storey's colour, white from the shoulder up
  for (const c of COLUMNS) { r.cyl(c.x, c.z, 0, 1.4, 0.26, 0.26, 14, c.hex, { cap: false, step: 0.8 }); r.cyl(c.x, c.z, 1.4, 1.45, 0.275, 0.275, 14, CREAM, { cap: false, light: false }); r.cyl(c.x, c.z, 1.45, H, 0.26, 0.26, 14, WHITE, { cap: false, step: 1.2 }); }
  // the mail: four banks of boxes over a shelf, letters on it, the noticeboard beside them
  r.box(-12.9, 0.85, z0, -8.1, 2.3, z0 + 0.2, 0x5d4a38, { faces: 'udsew', step: 1 });
  for (let k = 0; k < 4; k++) { const a = -12.85 + k * 1.19; r.quad([a, 0.9, z0 + 0.21], [a + 1.13, 0.9, z0 + 0.21], [a + 1.13, 2.25, z0 + 0.21], [a, 2.25, z0 + 0.21], 0xffffff, { uv: UV.boxes, step: 0.7 }); }
  r.box(-12.9, 0.78, z0, -8.1, 0.84, z0 + 0.42, OAK, { faces: 'udsew', step: 0.9 }); r.box(-11.6, 0.84, z0 + 0.16, -11.3, 0.86, z0 + 0.36, 0xfdf8ec, { light: false }); r.box(-9.6, 0.84, z0 + 0.1, -9.2, 1.06, z0 + 0.38, 0xb98a58, { light: false });
  r.quad([-10.95, 2.42, z0 + 0.014], [-10.05, 2.42, z0 + 0.014], [-10.05, 2.76, z0 + 0.014], [-10.95, 2.76, z0 + 0.014], 0x24444a, { kind: GLYPH, uv: UV.mail, emit: 0.2 });
  r.box(-7.6, 1.05, z0, -6.4, 1.98, z0 + 0.04, OAK, { faces: 'udsew', light: false }); r.quad([-7.55, 1.1, z0 + 0.045], [-6.45, 1.1, z0 + 0.045], [-6.45, 1.93, z0 + 0.045], [-7.55, 1.93, z0 + 0.045], 0xffffff, { uv: UV.notices, emit: 0.05 });
  // two armchairs in the window at the east end, a round table, the newspaper
  const chair = (x: number, z: number, turn: number, hex: number) => r.at(x, 0, z, turn, () => { r.box(-0.4, 0.14, -0.38, 0.4, 0.44, 0.4, hex, { faces: 'unsew', step: 0.6 }); r.box(-0.4, 0.44, -0.42, 0.4, 0.95, -0.22, hex, { step: 0.6 }); for (const s of [-1, 1]) { r.box(s * 0.36 - 0.07, 0.3, -0.4, s * 0.36 + 0.07, 0.62, 0.36, hex, { step: 0.6 }); for (const zz of [-0.3, 0.3]) r.cyl(s * 0.32, zz, 0, 0.14, 0.02, 0.03, 5, DARK, { cap: false, light: false }); } });
  chair(-9.6, -93.7, Math.PI, 0xecb51f); chair(-7.5, -93.7, Math.PI, 0x1c9a98);
  r.cyl(-8.55, -93.5, 0, 0.5, 0.05, 0.05, 6, DARK, { cap: false, light: false }); r.cyl(-8.55, -93.5, 0.5, 0.53, 0.3, 0.3, 14, 0xf6f2ea, { step: 0 }); r.at(-8.5, 0.53, -93.5, 0.4, () => r.box(-0.16, 0, -0.11, 0.16, 0.012, 0.11, 0xf4f0e6, { light: false }));
  r.plant(-6.6, -92.6, 0, 1.7, 0xf2efe8, 12, 8);
  // east wall of the big room; the alcove with the lift, the stairs, and the directory in the storeys' colours
  wall(r, 'x', x1, -1, az1, front, 0, H, WHITE, [], S); base('x', x1, -1, az1, front); wall(r, 'x', x1, -1, z0, az1, A, H, WHITE, [], S); r.quad([x1, A, az1], [x1, A, z0], [x1, H, z0], [x1, H, az1], WHITE);
  const sign = landingWall(r, x1, ax1, A, { stairs: STAIR_A }); sign(-4.6, 2.5, UV.liftWord, 0.28, 0.21); sign(-0.4, 2.32, UV.stairsWord, 0.3, 0.22);
  wall(r, 'x', ax1, -1, z0, az1, 0, A, 0xffffff, [], { accent: 1, step: 1.2 }); base('x', ax1, -1, z0, az1);
  for (let k = 0; k < 4; k++) {
    const a = -5.3 + k * 1.62, hex = ACCENT[k + 1]; r.box(a, 0.95, z0, a + 1.5, 2.55, z0 + 0.05, hex, { faces: 'udsew', step: 0.8, light: false });
    r.quad([a + 0.36, 1.32, z0 + 0.055], [a + 1.14, 1.32, z0 + 0.055], [a + 1.14, 2.5, z0 + 0.055], [a + 0.36, 2.5, z0 + 0.055], hex, { kind: GLYPH, uv: UV.digit(k + 2), emit: 0.12 });
    r.quad([a + 0.56, 1.0, z0 + 0.055], [a + 0.78, 1.0, z0 + 0.055], [a + 0.78, 1.3, z0 + 0.055], [a + 0.56, 1.3, z0 + 0.055], hex, { kind: GLYPH, uv: UV.stairs }); r.quad([a + 0.78, 1.0, z0 + 0.055], [a + 0.98, 1.0, z0 + 0.055], [a + 0.98, 1.3, z0 + 0.055], [a + 0.78, 1.3, z0 + 0.055], hex, { kind: GLYPH, uv: UV.up });
  }
  r.plant(1.5, -103.4, 0, 1.3, 0xf2efe8, 11, 5);
  // what stops the light: the walls' other side; and the daylight, all along the front
  r.block(x0 - 1, 0, z0 - 1, ax1 + 1, H, z0); r.block(x0 - 1, 0, z0, x0, H, front); r.block(x1, 0, az1, ax1 + 1, H, front); r.block(ax1, 0, z0, ax1 + 1, H, az1); r.block(x0, H, z0, x1, H + 0.4, front); r.block(x1, A, z0, ax1, H, az1); r.block(x0, -0.4, z0, ax1, 0, front);
  for (let k = 0; k < 5; k++) r.openings.push({ p: [x0 + k * 5.6, 0.2, front], u: [5.6, 0, 0], v: [0, 4.0, 0], n: [0, 0, -1], i: 6.5 });
  return r;
}

/** the front's steel: mullions every 2.8 m, the rail at 3 m, the doors' portal. Seen from the street and the room */
export function frontFrame() {
  const r = new Room('front', 0.5, 0.5), z = LOBBY.front, { x0, x1, ceiling: H, door0: a, door1: b, doorTop: T } = LOBBY;
  const bar = (p: number, q: number, y0: number, y1: number, d = 0.06) => r.box(p, y0, z - d, q, y1, z + d, DARK, { light: false, step: 2.8 });
  for (let k = 0; k <= 10; k++) { const x = x0 + k * 2.8, p = Math.max(x0, x - 0.05), q = Math.min(x1, x + 0.05); if (x > a - 0.2 && x < b + 0.2) bar(p, q, 2.86, H + 0.03); else bar(p, q, 0, H + 0.03); }
  bar(x0, a, 0, 0.12); bar(b, x1, 0, 0.12); bar(x0, a, 2.81, 2.89); bar(b, x1, 2.81, 2.89); bar(a - 0.14, b + 0.14, T, T + 0.34, 0.1); bar(a - 0.14, a, 0, T, 0.08); bar(b, b + 0.14, 0, T, 0.08); bar(x0, x1, H - 0.03, H + 0.08);
  // the building's name over the doors, both ways
  r.quad([a + 0.5, T + 0.04, z + 0.105], [b - 0.5, T + 0.04, z + 0.105], [b - 0.5, T + 0.3, z + 0.105], [a + 0.5, T + 0.3, z + 0.105], DARK, { kind: GLYPH, uv: UV.name, emit: 0.7 });
  return r;
}
/** the glass between the bars: x0, x1, y0, y1 (the page makes one mesh of it) */
export const PANES: number[][] = [[LOBBY.x0, LOBBY.door0 - 0.14, 0.1, LOBBY.ceiling], [LOBBY.door1 + 0.14, LOBBY.x1, 0.1, LOBBY.ceiling], [LOBBY.door0 - 0.14, LOBBY.door1 + 0.14, LOBBY.doorTop + 0.34, LOBBY.ceiling]];
/** one sliding door's frame, 1.6 m wide from its meeting edge outward (`hand` 1: the east one) */
export function doorLeaf(hand: 1 | -1) {
  const r = new Room('door', 0.5, 0.5), T = LOBBY.doorTop, W = 1.6, bar = (a: number, b: number, y0: number, y1: number, hex = DARK) => r.box(hand > 0 ? a : -b, y0, -0.025, hand > 0 ? b : -a, y1, 0.025, hex, { light: false, step: 1.2 });
  bar(0, 0.06, 0.01, T); bar(W - 0.06, W, 0.01, T); bar(0.06, W - 0.06, 0.01, 0.12); bar(0.06, W - 0.06, T - 0.08, T); bar(0.06, W - 0.06, 1.02, 1.05, STEEL); return r;
}

export function lobbyWalls(): Collider[] {
  const { x0, x1, z0, front, ax1, az1, door0, door1 } = LOBBY, w = 'wall';
  return [
    boxMM(x0 - 1, z0 - 0.8, ax1 + 1, z0, w, true), boxMM(x0 - 0.8, z0, x0, front, w, true), boxMM(ax1, z0, ax1 + 0.8, az1 + 0.4, w, true), boxMM(x1, az1, -5.9, front + 0.2, w, true), boxMM(2.05, az1, ax1 + 1, az1 + 0.4, w, true),
    boxMM(x0, front - 0.06, door0, front + 0.06, 'glass', true), boxMM(door1, front - 0.06, x1, front + 0.06, 'glass', true),
    ...COLUMNS.map((c) => circ(c.x, c.z, 0.27, 'pole')),
    boxMM(DESK.x - 2, DESK.z - 0.42, DESK.x + 2, DESK.z + 0.42, 'counter'), boxMM(-24.6, z0, -15.4, z0 + 0.12, w, true),
    boxMM(SOFA_N.x - 1.28, SOFA_N.z - 0.46, SOFA_N.x + 1.28, SOFA_N.z + 0.44, 'bench'), boxMM(SOFA_S.x - 1.28, SOFA_S.z - 0.44, SOFA_S.x + 1.28, SOFA_S.z + 0.46, 'bench'), boxMM(-31.3, -99.35, -29.9, -98.45, 'table'),
    circ(-33.3, -102.9, 0.2, 'pole'), circ(-33.2, -93.2, 0.32, 'planter'), circ(-26.4, -103.4, 0.27, 'planter'), circ(-14.6, -103.3, 0.27, 'planter'), circ(-6.6, -92.6, 0.29, 'planter'), circ(1.5, -103.4, 0.25, 'planter'),
    boxMM(-12.9, z0, -8.1, z0 + 0.42, 'counter'), boxMM(-10.03, -94.1, -9.17, -93.28, 'bench'), boxMM(-7.93, -94.1, -7.07, -93.28, 'bench'), circ(-8.55, -93.5, 0.3, 'table'),
    // the pavement outside, seen from this level: the walls each side of the doors
    boxMM(-24.6, front + 0.06, -24.1, front + 3.4, 'edge', false), boxMM(-15.9, front + 0.06, -15.4, front + 3.4, 'edge', false),
  ];
}
let id = 9010;
const seat = (x: number, z: number, y: number, face: number, ax: number, az: number): Seat => ({ id: id++, x, z, y, face, kind: 'bench', at: 'schefller', ax, az });
export const LOBBY_SEATS: Seat[] = [
  ...[-0.55, 0.55].map((d) => seat(SOFA_N.x + d, SOFA_N.z + 0.1, 0.47, 0, SOFA_N.x + d, SOFA_N.z + 0.85)), ...[-0.55, 0.55].map((d) => seat(SOFA_S.x + d, SOFA_S.z - 0.1, 0.47, Math.PI, SOFA_S.x + d, SOFA_S.z - 0.85)),
  seat(-9.6, -93.78, 0.45, Math.PI, -9.6, -94.6), seat(-7.5, -93.78, 0.45, Math.PI, -7.5, -94.6),
];
