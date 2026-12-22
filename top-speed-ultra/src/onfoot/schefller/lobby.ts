// The Schefller's lobby: the glass front under the sign box, two sliding doors, and one long warm room. Straight ahead
// the concierge's desk before an oak wall that runs on up over the ceiling, with the building's name on it and a ring
// chandelier over a sunburst in the stone; a lounge on boards under the mural to the west; a coffee corner in the east
// window; the mail wall and the parcel shelves; two palms you can sit round; the four storeys' colours on the four
// columns and on the directory by the lift. y is 0 at the finished floor (local 0.15).
import { boxMM, circ, type Collider } from '../lot57/collide';
import type { Seat } from '../lot57/venue';
import { ACCENT, BRASS, DARK, LAMP, landingWall, OAKS, SAND, SCONCE_Y, sconce, STAIR_DOOR, STEEL, STEELS, STONES, tableLamp, wall, WALNUT, WHITE } from './core';
import { UV } from './atlas';
import { STAIR_A } from './levels';
import { SCHEFLLER } from './plan';
import { BEAD, COVE, GLYPH, LINEN, METAL, PLANK, PLASTER, POLISH, Room, SHADE, SLATS, STONE, WOOD } from './room';

const L = SCHEFLLER.lobby, D = SCHEFLLER.doors;
export const LOBBY = { x0: L.x0, x1: L.x1, z0: L.z0, z1: L.z1, front: -91, ceiling: 4.32, ax1: 2, az1: -98, alcove: 3.0, door0: D.x0, door1: D.x1, doorTop: D.top - 0.15 };
export const DESK = { x: -20, z: -101.4, staffZ: -102.35 };
const COLUMNS = [-29, -24.5, -15.5, -11].map((x, i) => ({ x, z: -95.4, hex: ACCENT[i + 1] }));
/** the timber raft over the middle of the room, and the ring lamps under it */
const RAFT = { x0: -24.6, x1: -15.4, z1: -92.6, y: 4.02 }, SUN = { x: -20, z: -97.7, r: 2.15 };
/** the ceiling's sunk lamps: x by z */
const SPOTS_X = [-32.6, -29.6, -26.6, -13.4, -10.4, -7.4], SPOTS_Z = [-102, -98.4, -94.8];
/** the lamps the stone mirrors (x, z, half sizes) */
export const LOBBY_RECTS = [[-24.75, -98.2, 0.05, 5.6], [-15.25, -98.2, 0.05, 5.6], [SUN.x, SUN.z, 1.1, 1.1], [-20, -93.2, 1.4, 0.09], [-31, -98.8, 0.7, 0.5], [-7.2, -95.8, 0.2, 0.9], [-3.4, -101, 1.6, 0.09], [-4.6, -99.2, 0.5, 0.09]];
const SOFA_N = { x: -30.6, z: -100.9 }, SOFA_S = { x: -30.6, z: -96.9 };
/** the round benches with a palm in the middle; the coffee counter; the parcel shelves; the low bookcase */
const ISLES = [{ x: -26.75, z: -93.75, r: 0.95 }, { x: -13.25, z: -93.75, r: 0.95 }], BAR = { x: -6.62, z0: -97.5, z1: -94.5 }, PARCELS = { x0: -15.2, x1: -13.25, d: 0.46 }, CASE = { x0: -32.5, x1: -27.0, d: 0.36, h: 0.92 };
const POUFS = [[-25.1, -93.0], [-28.3, -92.9], [-14.95, -93.0], [-11.75, -94.4]];
/** the troughs of green along the glass: from, to */
const TROUGHS: [number, number][] = [[-32.4, -27.6], [-26.4, -23.4], [-16.6, -12.0]];

/** what throws a soft shade on the floor (room.ts, footShade) */
export const LOBBY_SHADES: number[][] = [[DESK.x - 1.9, DESK.z - 0.32, DESK.x + 1.9, DESK.z + 0.1, 0.5], ...ISLES.map((c) => [c.x - 0.8, c.z - 0.8, c.x + 0.8, c.z + 0.8, 0.45]), [BAR.x, BAR.z0, -6, BAR.z1, 0.4], [PARCELS.x0, -104, PARCELS.x1, -104 + PARCELS.d, 0.35], [CASE.x0, -104, CASE.x1, -104 + CASE.d, 0.35], [SOFA_N.x - 1.2, SOFA_N.z - 0.4, SOFA_N.x + 1.2, SOFA_N.z + 0.36, 0.3], [SOFA_S.x - 1.2, SOFA_S.z - 0.36, SOFA_S.x + 1.2, SOFA_S.z + 0.4, 0.3], [-31.2, -99.25, -30, -98.55, 0.3], ...COLUMNS.map((c) => [c.x - 0.2, c.z - 0.2, c.x + 0.2, c.z + 0.2, 0.4]), ...TROUGHS.map(([a, b]) => [a, -91.5, b, -91.16, 0.35]), ...POUFS.map(([x, z]) => [x - 0.15, z - 0.15, x + 0.15, z + 0.15, 0.25]), [-10, -94.05, -9.2, -93.3, 0.28], [-7.9, -94.05, -7.1, -93.3, 0.28], [-33.4, -93.4, -33, -93, 0.35], [-6.75, -92.7, -6.35, -92.3, 0.3], [1.3, -103.6, 1.7, -103.2, 0.3], [-34, -104, -33.9, -91, 0.3], [-24.6, -104, -15.4, -103.95, 0.35], [-12.9, -104, 2, -103.95, 0.35]];
/** the lobby in two meshes that share one light: the room itself, and what stands in it */
export function lobbyRooms(): [Room, Room] {
  const shell = new Room('lobby', 0.33, 0.17), things = new Room('lobby-things', 0.36, 0.17, shell); lobbyParts(shell, things); return [shell, things];
}
export const lobby = () => lobbyRooms()[0];
function lobbyParts(shell: Room, things: Room) {
  let r = shell; const { x0, x1, z0, front, ceiling: H, ax1, az1, alcove: A } = LOBBY, F = { kind: STONE, step: 1.3 }, W = { kind: WOOD }, WU = { kind: WOOD, up: true }, M = { kind: METAL };
  // ---- the floor: travertine, with the glow of the desk's foot on it
  const dx = DESK.x, dz = DESK.z, d0 = dz + 0.32, d1 = d0 + 1.3;
  r.flat(x0, z0, dx - 1.9, front, 0, STONES, F); r.flat(dx + 1.9, z0, x1, front, 0, STONES, F); r.flat(dx - 1.9, d1, dx + 1.9, front, 0, STONES, F); r.flat(dx - 1.9, z0, dx + 1.9, d0, 0, STONES, F); r.flat(dx - 1.9, d0, dx + 1.9, d1, 0, STONES, { ...F, up: true, uv: [d1 - d0, 0, 0, 1] });
  r.flat(x1, z0, ax1, az1, 0, STONES, F); r.flat(-5.2, az1, -4, az1 + 0.13, 0, STEELS, M); r.flat(STAIR_A.dx0, az1, STAIR_A.dx1, az1 + 0.13, 0, OAKS, W);
  // the lounge's and the coffee corner's oak boards, let into it with a brass edge
  for (const [a, c, b, d] of [[x0, z0, -27.4, -94.6], [-11.6, -98.6, x1, front]]) { r.flat(a, c, b, d, 0.004, OAKS, { kind: PLANK, step: 1.5 }); if (a > x0) r.flat(a - 0.03, c - 0.03, a, d, 0.005, BRASS); else r.flat(b, c, b + 0.03, d, 0.005, BRASS); if (d < front) r.flat(a, d, b + 0.03, d + 0.03, 0.005, BRASS); else r.flat(a, c - 0.03, b, c, 0.005, BRASS); }
  // a well for wet shoes inside the doors
  r.flat(-21.75, -93.65, -18.25, -91.45, 0.004, BRASS); r.flat(-21.7, -93.6, -18.3, -91.5, 0.007, 0x4a4238, { step: 1, kind: LINEN });
  // a darker stone let in all round the middle of the room, under the edge of the raft
  { const { x0: a, x1: b } = RAFT, c = -99.95, d = -94.15, k = 0.16, o = { kind: STONE, step: 2.4 }, y = 0.004; r.flat(a, c, b, c + k, y, 0x8a6a4c, o); r.flat(a, d - k, b, d, y, 0x8a6a4c, o); r.flat(a, c + k, a + k, d - k, y, 0x8a6a4c, o); r.flat(b - k, c + k, b, d - k, y, 0x8a6a4c, o); }
  // the sunburst in the stone under the lamps, and from it four lines in the storeys' colours to the lift
  { const { x, z, r: q } = SUN, P = (a: number, k: number) => [x + Math.sin(a) * k, 0.006, z + Math.cos(a) * k], n = 32, S = { kind: POLISH }, dark = 0x5e3420; r.disc(x, 0.005, z, q, 32, dark, S);
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832; r.quad(P(a, 0.5), P(a, q - 0.32), P(b, q - 0.32), P(b, 0.5), [0xf0ddb8, 0xd98b3f, 0xf0ddb8, 0xb9512b][k % 4], S); r.quad(P(a, q - 0.2), P(a, q - 0.1), P(b, q - 0.1), P(b, q - 0.2), 0x1d7a74, S); }
    r.disc(x, 0.007, z, 0.44, 16, 0xe9b04a, S); }
  for (let k = 0; k < 4; k++) { const b = -98.94 + k * 0.17; r.flat(SUN.x + Math.sqrt(SUN.r ** 2 - (b + 0.05 - SUN.z) ** 2) + 0.05, b, -5.25, b + 0.1, 0.008, ACCENT[k + 1], { kind: POLISH, step: 2 }); }

  // ---- the ceiling: warm plaster, a raft of the desk wall's oak ribs let down over the middle with light spilling round it
  r.flat(x0, z0, RAFT.x0, front, H, WHITE, { kind: COVE, step: 1.9, uv: [x0 * -1 + RAFT.x0, 0, 0, 1] }, false); r.flat(RAFT.x1, z0, x1, front, H, WHITE, { kind: COVE, step: 1.9, uv: [0, 0, x1 - RAFT.x1, 1] }, false); r.flat(RAFT.x0, RAFT.z1, RAFT.x1, front, H, WHITE, { kind: COVE, step: 1.9, up: true, uv: [0, 0, front - RAFT.z1, 1] }, false); r.flat(x1, z0, ax1, az1, A, WHITE, { kind: COVE, step: 1.4, uv: [0.9, 0, 0.9, 1] }, false);
  r.flat(RAFT.x0, z0, RAFT.x1, RAFT.z1, RAFT.y, 0xcf9a62, { kind: SLATS, step: 1.3 }, false); for (const [a, c, b, d] of [[RAFT.x0 - 0.04, z0, RAFT.x0, RAFT.z1], [RAFT.x1, z0, RAFT.x1 + 0.04, RAFT.z1], [RAFT.x0 - 0.04, RAFT.z1, RAFT.x1 + 0.04, RAFT.z1 + 0.04]]) { r.box(a, RAFT.y - 0.03, c, b, RAFT.y + 0.15, d, WALNUT, { faces: 'dsew', light: false, kind: WOOD }); r.box(a, RAFT.y + 0.15, c, b, RAFT.y + 0.22, d, LAMP, { faces: 'sew', light: false, emit: 1 }); }
  for (const x of SPOTS_X) for (const z of SPOTS_Z) { r.disc(x, H - 0.012, z, 0.13, 8, BRASS, {}, false); r.disc(x, H - 0.016, z, 0.095, 8, LAMP, { emit: 1 }, false); r.lampAt(x, H - 0.3, z, 3.1, 7, 1.6); }
  for (const z of [-102, -98.6, -95.2]) for (const x of [RAFT.x0 - 0.6, RAFT.x1 + 0.6]) r.lampAt(x, H - 0.45, z, 1.1, 5);
  r.flat(-5, -101.09, -1.8, -100.91, A - 0.012, LAMP, { emit: 1 }, false); r.flat(-5.1, -99.29, -4.1, -99.11, A - 0.012, LAMP, { emit: 1 }, false); r.lampAt(-3.4, A - 0.25, -101, 2.3, 7, 0.3); r.lampAt(-4.6, A - 0.25, -99.3, 1.7, 5, 0.3); r.lampAt(0.4, A - 0.25, -99.6, 1.6, 5, 0.3);
  // timber beams across the two sides
  for (const z of [-100.2, -96.6, -93.0]) for (const [a, b] of [[x0, RAFT.x0 - 0.45], [RAFT.x1 + 0.45, x1]]) r.box(a, H - 0.2, z - 0.09, b, H, z + 0.09, WALNUT, { faces: 'dnsew', step: 3, kind: WOOD, light: false });
  // the chandelier: three brass rings with light inside them, hung at three heights
  for (const [x, z, y, q] of [[SUN.x, SUN.z, 3.12, 1.3], [SUN.x + 0.28, SUN.z - 0.2, 3.42, 0.92], [SUN.x - 0.22, SUN.z + 0.12, 3.68, 0.58]]) {
    const n = 20; r.cyl(x, z, y, y + 0.1, q, q, n, BRASS, { ...M, cap: false, light: false }); for (let k = 0; k < n; k++) { const P = (j: number, k2: number, yy: number) => [x + Math.sin(j / n * 6.2832) * k2, yy, z + Math.cos(j / n * 6.2832) * k2]; r.quad(P(k, q, y), P(k, q - 0.06, y), P(k + 1, q - 0.06, y), P(k + 1, q, y), LAMP, { emit: 1 }); r.quad(P(k + 1, q - 0.06, y), P(k, q - 0.06, y), P(k, q - 0.06, y + 0.1), P(k + 1, q - 0.06, y + 0.1), LAMP, { emit: 0.8 }); }
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + q; r.cyl(x + Math.sin(a) * (q - 0.03), z + Math.cos(a) * (q - 0.03), y + 0.1, RAFT.y, 0.006, 0.006, 3, BRASS, { cap: false, light: false }); }
  }
  r.lampAt(SUN.x, 2.9, SUN.z, 3.2, 8);

  // ---- west: the mural on the deep blue-green of the evening outside, a lamp over it; boards to the elbow under it
  const S = { step: 1.6, kind: PLASTER }, B = { step: 1.6, kind: BEAD }, foot = (axis: 'x' | 'z', at: number, f: 1 | -1, a: number, b: number) => wall(r, axis, at + f * 0.014, f, a, b, 0, 0.14, WALNUT, [], W);
  const railed = (axis: 'x' | 'z', at: number, f: 1 | -1, a: number, b: number, top: number, low: number, high: number, L: [number, number][]) => { wall(r, axis, at, f, a, b, 0, 0.9, low, [], B, L); wall(r, axis, at, f, a, b, 0.9, top, high, [], S, L); wall(r, axis, at + f * 0.016, f, a, b, 0.88, 0.93, OAKS, [], W); foot(axis, at, f, a, b); };
  railed('x', x0, 1, z0, front, H, 0x1d4a4e, 0x24595c, [[-102.6, SCONCE_Y], [-98.5, 2.98], [-94.3, SCONCE_Y]]); for (const z of [-102.6, -94.3]) r.at(x0, 0, z, Math.PI / 2, () => sconce(r, 0, SCONCE_Y, 0.6));
  r.box(x0, 1.0, -101.5, x0 + 0.06, 2.8, -95.5, WALNUT, { faces: 'udnse', light: false, kind: WOOD }); r.quad([x0 + 0.065, 1.05, -95.55], [x0 + 0.065, 1.05, -101.45], [x0 + 0.065, 2.75, -101.45], [x0 + 0.065, 2.75, -95.55], 0xffffff, { uv: UV.mural, emit: 0.1, step: 1.5 });
  r.box(x0 + 0.12, 2.93, -99.9, x0 + 0.17, 2.98, -97.1, BRASS, { faces: 'udens', ...M, light: false }); for (const z of [-99.6, -97.4]) r.box(x0, 2.94, z, x0 + 0.12, 2.96, z + 0.02, BRASS, { faces: 'udns', light: false }); for (const z of [-99.3, -97.7]) r.lampAt(x0 + 0.42, 2.8, z, 0.7, 3);
  const art = (x: number, z: number, turn: number, uv: readonly number[], w: number, y = 1.95, q = 0.75) => r.at(x, y, z, turn, () => { const h = w * q; r.box(-w - 0.05, -h - 0.05, 0, w + 0.05, h + 0.05, 0.04, WALNUT, { faces: 'udsew', light: false, ...W }); r.quad([-w, -h, 0.045], [w, -h, 0.045], [w, h, 0.045], [-w, h, 0.045], 0xffffff, { uv, emit: 0.08 }); });
  r = things;
  // north of the lounge: three of the neighbours' pictures over a low bookcase, a lamp at each end of it
  const { x0: c0, x1: c1, d: cd, h: ch } = CASE, n3 = 4, cw = (c1 - c0) / n3; railed('z', z0, 1, x0, -24.6, H, 0xb98a58, SAND, [[-33.3, SCONCE_Y], [-31.2, 2.75], [-29.3, 2.75], [-26.0, SCONCE_Y]]);
  art(-31.5, z0, 0, UV.picture(2), 0.7); art(-29.75, z0, 0, UV.picture(3), 0.7); art(-28.0, z0, 0, UV.picture(4, true), 0.7); r.at(-25.7, 0, z0, 0, () => sconce(r, 0, SCONCE_Y, 0.6));
  r.box(c0, ch - 0.04, z0, c1, ch, z0 + cd, WALNUT, { faces: 'udsew', ...W, step: 1.4 }); r.box(c0, 0, z0, c1, 0.08, z0 + cd, WALNUT, { faces: 'usew', ...W }); r.box(c0 + 0.02, 0.48, z0, c1 - 0.02, 0.51, z0 + cd - 0.02, OAKS, { faces: 'uds', ...W, light: false }); r.block(c0, 0, z0, c1, ch, z0 + cd - 0.12);
  for (let i = 0; i <= n3; i++) r.box(c0 + i * cw - 0.02, 0.08, z0, c0 + i * cw + 0.02, ch - 0.04, z0 + cd - 0.01, WALNUT, { faces: 'sew', light: false, ...WU });
  for (let i = 0; i < n3; i++) for (const [j, y] of [0.08, 0.51].entries()) { const a = c0 + i * cw + 0.02, b = a + cw - 0.04, k = i * 2 + j; if (k === 3) { r.quad([a, y, z0 + 0.06], [b, y, z0 + 0.06], [b, y + 0.38, z0 + 0.06], [a, y + 0.38, z0 + 0.06], 0x2a1c12); r.plant((a + b) / 2, z0 + 0.2, y, 0.22, 0xd9673a, 6, 2); continue; } r.quad([a, y, z0 + cd - 0.08], [b, y, z0 + cd - 0.08], [b, y + 0.38, z0 + cd - 0.08], [a, y + 0.38, z0 + cd - 0.08], 0xffffff, { uv: UV.books(k), emit: 0.03 }); }
  tableLamp(r, c0 + 0.35, ch, z0 + 0.18, 0x1d7a74, 1.05, 0.6); tableLamp(r, c1 - 0.35, ch, z0 + 0.18, 0xd9673a, 1.05, 0.6); r.plant(-29.7, z0 + 0.17, ch, 0.3, 0xf4ead6, 7, 4); r.cyl(-30.6, z0 + 0.17, ch, ch + 0.2, 0.09, 0.05, 8, 0x27527f, { light: false }); r.at(-28.8, ch, z0 + 0.18, 0.1, () => { r.box(-0.15, 0, -0.1, 0.15, 0.04, 0.1, 0xa3302b, { faces: 'usew', light: false }); r.box(-0.13, 0.04, -0.09, 0.13, 0.075, 0.09, 0xecb51f, { faces: 'usew', light: false }); });
  // globes hung over the low table
  for (const [x, z, y] of [[-31.0, -99.2, 2.5], [-30.5, -98.6, 2.8], [-30.05, -99.2, 2.62], [-30.75, -98.3, 3.1]]) { r.cyl(x, z, y, H, 0.007, 0.007, 3, BRASS, { cap: false, light: false }); r.ball(x, y - 0.1, z, 0.15, 8, LAMP, { emit: 0.9 }); } r.lampAt(-30.5, 2.35, -98.9, 1.5, 5);

  r = shell;
  // ---- north: the desk's oak wall with the name on it, washed from above; lit niches either side
  wall(r, 'z', z0 + 0.12, 1, -24.6, -15.4, 0, H, 0xcf9a62, [[-24.2, -23.1, 0.5, 3.2], [-16.9, -15.8, 0.5, 3.2]], { kind: SLATS, step: 0.95 }); r.quad([-24.6, 0, z0], [-24.6, 0, z0 + 0.12], [-24.6, H, z0 + 0.12], [-24.6, H, z0], WALNUT, WU); r.quad([-15.4, 0, z0 + 0.12], [-15.4, 0, z0], [-15.4, H, z0], [-15.4, H, z0 + 0.12], WALNUT, WU);
  r = things; for (const [i, a] of [-24.2, -16.9].entries()) {
    const b = a + 1.1, zf = z0 + 0.3, back = z0 + 0.03; r.quad([a, 0.5, back], [b, 0.5, back], [b, 3.2, back], [a, 3.2, back], 0x8a4c22, { emit: 0.16 }); for (const x of [a, b]) r.box(x - 0.03, 0.47, back, x + 0.03, 3.23, zf, WALNUT, { faces: 'sew', ...WU, light: false });
    for (const [j, y] of [0.5, 1.18, 1.86, 2.54, 3.2].entries()) { r.box(a, y - 0.03, back, b, y, zf, WALNUT, { faces: 'uds', ...W, light: false }); if (j) { r.flat(a + 0.04, zf - 0.07, b - 0.04, zf - 0.03, y - 0.034, LAMP, { emit: 1 }, false); r.lampAt((a + b) / 2, y - 0.12, zf + 0.02, 0.2, 1.3); } }
    const y = [0.5, 1.18, 1.86, 2.54], bk = (x: number, yy: number, w: number, k: number) => r.quad([x, yy, zf - 0.09], [x + w, yy, zf - 0.09], [x + w, yy + 0.36, zf - 0.09], [x, yy + 0.36, zf - 0.09], 0xffffff, { uv: UV.books(k), emit: 0.05 });
    r.plant(a + (i ? 0.75 : 0.32), z0 + 0.18, y[3], 0.32, 0xf4ead6, 7, i + 1); bk(a + (i ? 0.08 : 0.55), y[3], 0.46, i); r.cyl(a + (i ? 0.3 : 0.8), z0 + 0.18, y[2], y[2] + 0.3, 0.1, 0.05, 8, i ? 0xa3302b : 0x1d7a74, { light: false }); bk(a + (i ? 0.56 : 0.06), y[2], 0.46, i + 2); r.plant(a + (i ? 0.32 : 0.78), z0 + 0.18, y[1], 0.24, 0xd9673a, 6, i + 5); bk(a + (i ? 0.56 : 0.06), y[1], 0.46, i + 4); bk(a + 0.06, y[0], 0.98, i + 1);
  }
  r = shell; r.box(-22.62, 2.3, z0 + 0.12, -17.38, 3.32, z0 + 0.2, BRASS, { faces: 'udew', ...M, light: false }); r.quad([-22.62, 2.3, z0 + 0.2], [-17.38, 2.3, z0 + 0.2], [-17.38, 3.32, z0 + 0.2], [-22.62, 3.32, z0 + 0.2], BRASS, M); r.quad([-22.56, 2.36, z0 + 0.204], [-17.44, 2.36, z0 + 0.204], [-17.44, 3.26, z0 + 0.204], [-22.56, 3.26, z0 + 0.204], 0x7e1230, { step: 1 }); r.quad([-22.45, 2.4, z0 + 0.21], [-17.55, 2.4, z0 + 0.21], [-17.55, 3.22, z0 + 0.21], [-22.45, 3.22, z0 + 0.21], 0x7e1230, { kind: GLYPH, uv: UV.name, emit: 0.62 });
  for (const x of [-22.2, -20, -17.8]) { r.lampAt(x, 3.62, z0 + 0.5, 0.75, 3); r.lampAt(x, 2.05, z0 + 0.45, 0.45, 2.4); }
  // the desk: fluted oak under a stone top, a glow at its foot, a lamp, a bell, a bowl for the cat at its west end
  r.box(dx - 1.84, 0, dz - 0.28, dx + 1.84, 0.13, dz + 0.26, LAMP, { faces: 'sew', emit: 0.9, light: false }); r.box(dx - 1.9, 0.13, dz - 0.32, dx + 1.9, 1.02, dz + 0.32, 0xc98f55, { faces: 'nsew', kind: SLATS, step: 0.7 }); r.box(dx - 1.92, 0.94, dz - 0.33, dx + 1.92, 0.975, dz + 0.34, BRASS, { faces: 'sew', ...M, light: false }); r.box(dx - 2, 1.02, dz - 0.42, dx + 2, 1.1, dz + 0.42, 0xf4e6cb, { faces: 'udnsew', kind: POLISH, step: 0.7 });
  r.lampAt(dx, 0.1, dz + 0.55, 0.3, 1.8); tableLamp(r, dx - 1.5, 1.1, dz, BRASS, 1.1, 0.6);
  r.ball(dx + 0.55, 1.1, dz + 0.2, 0.06, 6, BRASS, {}, 0.8); r.box(dx + 0.9, 1.1, dz - 0.2, dx + 1.35, 1.42, dz - 0.17, DARK, { light: false }); r.quad([dx + 1.33, 1.13, dz - 0.205], [dx + 0.92, 1.13, dz - 0.205], [dx + 0.92, 1.4, dz - 0.205], [dx + 1.33, 1.4, dz - 0.205], 0x7fb7c9, { emit: 0.6 });
  r.plant(dx + 1.68, dz, 1.1, 0.5, 0xecb51f, 9, 2); r.at(dx - 0.55, 1.1, dz + 0.16, 0.1, () => r.box(-0.16, 0, -0.11, 0.16, 0.025, 0.11, 0x24464a, { faces: 'usew', light: false }));
  r.cyl(dx - 2.5, dz + 0.2, 0, 0.055, 0.12, 0.14, 10, 0x1c9a98, { light: false }); r.flat(dx - 2.76, dz, dx - 2.24, dz + 0.42, 0.008, 0xe8dfcc, { kind: LINEN });

  r = things;
  // ---- the lounge: a big rug, two sofas face to face, a low table with fruit, two tub chairs closing the square
  r.flat(-33.0, -101.0, -28.0, -96.8, 0.014, 0xffffff, { uv: UV.kilim, step: 1.3 });
  const sofa = (x: number, z: number, turn: number, hex: number, c1: number, c2: number) => r.at(x, 0, z, turn, () => {
    const O = { kind: LINEN, step: 0.9 }; r.box(-1.25, 0.1, -0.42, 1.25, 0.32, 0.42, hex, { faces: 'nsew', ...O }); r.box(-1.25, 0.32, -0.46, 1.25, 0.86, -0.22, hex, O);
    for (const s of [-1, 1]) { r.box(s * 1.17 - 0.1, 0.1, -0.46, s * 1.17 + 0.1, 0.64, 0.44, hex, O); r.box(s * 0.53 - 0.51, 0.32, -0.22, s * 0.53 + 0.51, 0.47, 0.44, hex, { faces: 'unsew', kind: LINEN, step: 0.6 }); for (const zz of [-0.36, 0.34]) r.cyl(s * 1.1, zz, 0, 0.1, 0.03, 0.04, 5, WALNUT, { cap: false, light: false }); }
    r.box(-0.98, 0.48, -0.2, -0.6, 0.84, -0.08, c1, { faces: 'usew', kind: LINEN, light: false }); r.box(0.55, 0.48, -0.2, 0.95, 0.84, -0.08, c2, { faces: 'usew', kind: LINEN, light: false }); r.at(-0.42, 0.47, -0.1, 0.35, () => r.box(-0.16, 0, -0.06, 0.16, 0.3, 0.06, 0xf4ead6, { faces: 'usew', kind: LINEN, light: false })); r.box(1.0, 0.64, -0.3, 1.29, 0.665, 0.3, 0xe9dcc0, { faces: 'usew', kind: LINEN, light: false });
  });
  sofa(SOFA_N.x, SOFA_N.z, 0, 0xdd6a35, 0xecb51f, 0x1c9a98); sofa(SOFA_S.x, SOFA_S.z, Math.PI, 0xdd6a35, 0x2a62b8, 0xecb51f);
  r.box(-31.3, 0.32, -99.35, -29.9, 0.38, -98.45, WALNUT, { step: 0.7, ...W }); for (const [a, b] of [[-31.2, -99.25], [-30.06, -99.25], [-31.2, -98.6], [-30.06, -98.6]]) r.box(a, 0, b, a + 0.06, 0.32, b + 0.06, BRASS, { faces: 'nsew', light: false });
  r.cyl(-30.3, -98.9, 0.38, 0.47, 0.13, 0.2, 10, 0xf4f0e6, { cap: false, light: false }); for (let k = 0; k < 4; k++) r.ball(-30.3 + Math.sin(k * 1.57) * 0.08, 0.49, -98.9 + Math.cos(k * 1.57) * 0.08, 0.06, 5, 0xf08a1f);
  for (const [i, c] of [0x2a62b8, 0xf4ecd8, 0xc9252b].entries()) r.at(-30.95, 0.38 + i * 0.03, -98.85, i * 0.22 - 0.1, () => r.box(-0.14, 0, -0.1, 0.14, 0.028, 0.1, c, { faces: 'usew', light: false }));
  r.cyl(-33.3, -102.9, 0, 0.03, 0.18, 0.18, 10, BRASS, { light: false }); r.cyl(-33.3, -102.9, 0.03, 1.55, 0.015, 0.015, 4, BRASS, { cap: false, light: false }); r.cyl(-33.3, -102.9, 1.42, 1.8, 0.28, 0.18, 12, LAMP, { kind: SHADE, emit: 0.85, cap: false, light: false }); r.disc(-33.3, 1.45, -102.9, 0.26, 8, LAMP, { emit: 0.9 }, false); r.lampAt(-33.2, 1.6, -102.6, 1.0, 4);
  r.plant(-33.2, -93.2, 0, 2.1, 0xd9673a, 13, 1);
  r = shell;
  // ---- the round benches: slatted oak round a drum of earth, a palm with a light at its foot
  for (const [i, c] of ISLES.entries()) {
    r.cyl(c.x, c.z, 0, 0.09, c.r - 0.12, c.r - 0.12, 14, LAMP, { emit: 0.55, cap: false, light: false }); r.cyl(c.x, c.z, 0.09, 0.42, c.r - 0.05, c.r - 0.05, 16, OAKS, { ...WU, cap: false }); r.cyl(c.x, c.z, 0.42, 0.47, c.r, c.r, 16, WALNUT, { ...W }); r.cyl(c.x, c.z, 0.47, 0.82, 0.45, 0.5, 12, i ? 0x1c7f7d : 0xb9512b, { cap: false }); r.disc(c.x, 0.78, c.z, 0.49, 12, 0x3a2c22);
    r.palm(c.x, c.z, 0.78, 1.5, 1.2, 11, i * 2 + 1); r.lampAt(c.x + 0.3, 1.0, c.z + 0.3, 0.5, 3); for (let k = 0; k < 5; k++) { const a = k * 1.257 + i, x = c.x + Math.sin(a) * 0.34, z = c.z + Math.cos(a) * 0.34; for (const t of [0, 1.6]) { const u = Math.sin(a + t) * 0.12, v = Math.cos(a + t) * 0.12; r.quad([x - u, 0.78, z - v], [x + u, 0.78, z + v], [x + u * 1.6, 1.06, z + v * 1.6], [x - u * 0.4, 1.02, z - v * 0.4], 0x4f8f4a); r.quad([x + u, 0.78, z + v], [x - u, 0.78, z - v], [x - u * 0.4, 1.02, z - v * 0.4], [x + u * 1.6, 1.06, z + v * 1.6], 0x4f8f4a); } }
    r.at(c.x, 0.47, c.z, i ? 0.6 : -0.5, () => r.box(-0.2, 0, 0.55, 0.2, 0.13, 0.86, [0xecb51f, 0xdd6a35][i], { faces: 'unsew', kind: LINEN, light: false }));
  }
  r = things;
  // dark wicker poufs about the palms, as on the deck
  for (const [x, z] of POUFS) { r.cyl(x, z, 0, 0.17, 0.2, 0.27, 10, 0x4c3524, { kind: LINEN, cap: false, light: false }); r.cyl(x, z, 0.17, 0.4, 0.27, 0.22, 10, 0x5a4030, { kind: LINEN, light: false }); }
  // the columns: oak to the shoulder with a band in each storey's colour, light thrown up from a brass collar
  for (const c of COLUMNS) { const o = { cap: false, light: false }; r.cyl(c.x, c.z, 0, 0.14, 0.28, 0.28, 12, WALNUT, o); r.cyl(c.x, c.z, 0.14, 1.12, 0.25, 0.25, 12, OAKS, { ...WU, cap: false, step: 1 }); r.cyl(c.x, c.z, 1.12, 1.62, 0.262, 0.262, 12, c.hex, o); r.cyl(c.x, c.z, 1.62, 2.5, 0.25, 0.25, 12, OAKS, { ...WU, ...o }); r.cyl(c.x, c.z, 2.5, 2.58, 0.29, 0.29, 12, BRASS, { ...M, ...o }); r.disc(c.x, 2.58, c.z, 0.285, 12, LAMP, { emit: 0.9 }); r.cyl(c.x, c.z, 2.58, H, 0.24, 0.24, 12, WHITE, { cap: false, light: false, step: 0.9 }); r.block(c.x - 0.18, 0, c.z - 0.18, c.x + 0.18, H, c.z + 0.18); for (const s of [-1, 1]) r.lampAt(c.x + s * 0.42, 2.7, c.z, 0.5, 2.6); }

  // ---- the parcels: oak shelves, everybody's boxes on them; then the mail wall and the noticeboard
  railed('z', z0, 1, -15.4, x1, H, 0xb98a58, SAND, [[-14.2, 2.6], [-12.95, SCONCE_Y], [-10.5, 2.95], [-7.95, SCONCE_Y], [-7.0, 2.5]]); railed('z', z0, 1, x1, ax1, A, 0xb98a58, SAND, []);
  r = things; { const { x0: a, x1: b, d } = PARCELS, zf = z0 + d; r.quad([a, 0, z0 + 0.03], [b, 0, z0 + 0.03], [b, 2.1, z0 + 0.03], [a, 2.1, z0 + 0.03], 0x6b4426, { step: 0.9 }); for (const x of [a, (a + b) / 2, b]) r.box(x - 0.025, 0, z0, x + 0.025, 2.12, zf, WALNUT, { faces: 'sew', ...WU, light: x !== a && x !== b ? false : undefined }); for (const y of [0.12, 0.62, 1.12, 1.62, 2.12]) r.box(a, y - 0.035, z0, b, y, zf, OAKS, { faces: 'uds', ...W, light: false }); r.block(a, 0, z0, b, 2.12, z0 + 0.2);
    const box = (x: number, y: number, w: number, h: number, hex: number, tape: number) => { r.box(x, y, z0 + 0.06, x + w, y + h, zf - 0.05, hex, { faces: 'usew', kind: LINEN, light: false }); r.quad([x + w * 0.42, y, zf - 0.046], [x + w * 0.56, y, zf - 0.046], [x + w * 0.56, y + h, zf - 0.046], [x + w * 0.42, y + h, zf - 0.046], tape); if (w > 0.3) r.quad([x + 0.03, y + h * 0.3, zf - 0.044], [x + 0.17, y + h * 0.3, zf - 0.044], [x + 0.17, y + h * 0.3 + 0.1, zf - 0.044], [x + 0.03, y + h * 0.3 + 0.1, zf - 0.044], 0xffffff, { uv: UV.label }); };
    const K = 0xc89a62, k2 = 0xb07f4a, T = 0xead9b0; for (const v of [[0.05, 0.12, 0.42, 0.34, K, T], [0.5, 0.12, 0.38, 0.26, k2, 0xc9252b], [1.02, 0.12, 0.6, 0.3, K, T], [1.04, 0.42, 0.3, 0.12, 0xf4ead6, 0x2a62b8], [0.06, 0.62, 0.3, 0.24, 0xf4ead6, 0xc9252b], [0.4, 0.62, 0.46, 0.36, k2, T], [1.03, 0.62, 0.34, 0.4, K, T], [1.42, 0.62, 0.42, 0.22, 0x27527f, 0xecb51f], [0.05, 1.12, 0.52, 0.22, K, T], [0.12, 1.34, 0.3, 0.14, k2, T], [1.02, 1.12, 0.36, 0.3, k2, T], [1.42, 1.12, 0.4, 0.38, K, 0xc9252b], [0.08, 1.62, 0.36, 0.3, K, T], [0.5, 1.62, 0.36, 0.2, 0xdd6a35, 0xf4ead6], [1.05, 1.62, 0.5, 0.26, K, T]]) box(a + v[0], v[1], v[2], v[3], v[4], v[5]);
    r.box(a + 0.45, 2.24, z0, b - 0.45, 2.52, z0 + 0.03, 0x1d4a4e, { faces: 'udsew', light: false }); r.quad([a + 0.47, 2.27, z0 + 0.034], [b - 0.47, 2.27, z0 + 0.034], [b - 0.47, 2.5, z0 + 0.034], [a + 0.47, 2.5, z0 + 0.034], 0x1d4a4e, { kind: GLYPH, uv: UV.parcels, emit: 0.3 }); r.lampAt((a + b) / 2, 2.5, zf + 0.4, 0.6, 3); }
  r.box(-12.9, 0.95, z0, -8.1, 2.4, z0 + 0.2, WALNUT, { faces: 'udsew', step: 1.2, ...W }); for (let k = 0; k < 4; k++) { const a = -12.85 + k * 1.19; r.quad([a, 1.0, z0 + 0.21], [a + 1.13, 1.0, z0 + 0.21], [a + 1.13, 2.35, z0 + 0.21], [a, 2.35, z0 + 0.21], 0xffffff, { uv: UV.boxes, step: 0.7 }); }
  r.box(-12.9, 0.88, z0, -8.1, 0.94, z0 + 0.42, OAKS, { faces: 'udsew', step: 1.2, ...W }); r.box(-11.6, 0.94, z0 + 0.22, -11.3, 0.96, z0 + 0.4, 0xfdf8ec, { faces: 'usew', light: false }); r.box(-9.6, 0.94, z0 + 0.22, -9.25, 1.12, z0 + 0.4, 0xb98a58, { faces: 'usew', light: false }); r.plant(-12.6, z0 + 0.3, 0.94, 0.26, 0xf4ead6, 6, 3);
  r.box(-10.98, 2.5, z0, -10.02, 2.84, z0 + 0.03, 0x1d4a4e, { faces: 'udsew', light: false }); r.quad([-10.95, 2.5, z0 + 0.034], [-10.05, 2.5, z0 + 0.034], [-10.05, 2.84, z0 + 0.034], [-10.95, 2.84, z0 + 0.034], 0x1d4a4e, { kind: GLYPH, uv: UV.mail, emit: 0.3 }); r.box(-12.4, 2.98, z0 + 0.12, -8.6, 3.03, z0 + 0.17, BRASS, { faces: 'udsew', ...M, light: false }); for (const x of [-11.8, -9.2]) r.lampAt(x, 2.85, z0 + 0.45, 0.7, 3);
  for (const x of [-13.05, -7.9]) r.at(x, 0, z0, 0, () => sconce(r, 0, SCONCE_Y, 0.5));
  r.box(-7.62, 1.15, z0, -6.38, 2.1, z0 + 0.04, WALNUT, { faces: 'udsew', light: false, ...W }); r.quad([-7.55, 1.2, z0 + 0.045], [-6.45, 1.2, z0 + 0.045], [-6.45, 2.03, z0 + 0.045], [-7.55, 2.03, z0 + 0.045], 0xffffff, { uv: UV.notices, emit: 0.05 });

  // ---- the coffee corner: a counter along the east wall, its board, two domes over it; two armchairs in the window
  r = shell;
  railed('x', x1, -1, az1, front, H, 0x1d4a4e, 0x24595c, [[-97.55, SCONCE_Y], [-96, 3.0], [-94.1, SCONCE_Y], [-92.0, SCONCE_Y]]); wall(r, 'x', x1, -1, z0, az1, A, H, SAND, [], S); r.at(x1, 0, -92.0, -Math.PI / 2, () => sconce(r, 0, SCONCE_Y, 0.6));
  r = things; { const { x, z0: a, z1: b } = BAR, zc = (a + b) / 2; r.box(x, 0, a, x1, 0.92, b, 0xc98f55, { faces: 'nsw', kind: SLATS, step: 0.8 }); r.box(x - 0.05, 0.92, a - 0.04, x1, 0.98, b + 0.04, 0xf4e6cb, { faces: 'udnsw', kind: POLISH, step: 0.8 }); r.box(x - 0.01, 0, a, x, 0.1, b, WALNUT, { faces: 'w', light: false });
    // the machine, its cups, a grinder, a jar of biscuits, a dome with a cake under it
    r.box(x + 0.12, 0.98, a + 0.35, x1 - 0.08, 1.1, a + 1.05, STEELS, { faces: 'uwns', ...M }); r.box(x + 0.3, 1.1, a + 0.35, x1 - 0.08, 1.42, a + 1.05, 0xb9302b, { faces: 'uwns' }); r.box(x + 0.12, 1.34, a + 0.37, x + 0.3, 1.42, a + 1.03, STEELS, { faces: 'udwns', ...M, light: false }); for (const k of [0.5, 0.88]) { r.cyl(x + 0.2, a + k, 1.27, 1.34, 0.035, 0.035, 6, DARK, { light: false, cap: false }); r.cyl(x + 0.2, a + k, 1.1, 1.17, 0.03, 0.045, 7, 0xf6efe0, { light: false }); } for (let k = 0; k < 6; k++) r.cyl(x + 0.38 + (k % 2) * 0.1, a + 0.45 + Math.floor(k / 2) * 0.22, 1.42, 1.49, 0.035, 0.045, 6, [0xf6efe0, 0xecb51f, 0x1c9a98][k % 3], { light: false });
    r.box(x + 0.3, 0.98, a + 0.12, x + 0.45, 1.3, a + 0.26, DARK, { faces: 'uwns', light: false }); r.cyl(x + 0.375, a + 0.19, 1.3, 1.44, 0.05, 0.08, 7, 0x6b4426, { light: false }); r.cyl(x + 0.3, b - 0.95, 0.98, 1.2, 0.08, 0.08, 8, 0xe8c48a, { light: false }); r.cyl(x + 0.3, b - 0.95, 1.2, 1.24, 0.085, 0.06, 8, WALNUT, { light: false });
    r.cyl(x + 0.3, b - 0.5, 0.98, 1.04, 0.06, 0.18, 10, 0xf6efe0, { light: false }); r.cyl(x + 0.3, b - 0.5, 1.04, 1.13, 0.13, 0.13, 10, 0x7a3b22, { light: false }); r.cyl(x + 0.3, b - 0.5, 1.13, 1.15, 0.13, 0.12, 10, 0xf6e2c4, { light: false }); r.plant(x + 0.35, b - 0.13, 0.98, 0.28, 0xd9673a, 6, 3);
    // the board, two shelves of mugs and jars
    r.box(x1 - 0.04, 1.62, a + 0.05, x1, 2.82, a + 1.25, WALNUT, { faces: 'udnsw', light: false, ...W }); r.quad([x1 - 0.045, 1.67, a + 0.1], [x1 - 0.045, 1.67, a + 1.2], [x1 - 0.045, 2.77, a + 1.2], [x1 - 0.045, 2.77, a + 0.1], 0xffffff, { uv: UV.coffee, emit: 0.14 });
    for (const [j, y] of [1.72, 2.2].entries()) { r.box(x1 - 0.24, y - 0.035, a + 1.42, x1, y, b - 0.05, WALNUT, { faces: 'udnsw', ...W }); for (let k = 0; k < 6; k++) { const z = a + 1.55 + k * 0.23, c = [0xf6efe0, 0xc9252b, 0x1c9a98, 0xecb51f, 0x2a62b8, 0xe8c48a][(k + j * 2) % 6]; if (j && k === 2) { r.plant(x1 - 0.12, z, y, 0.24, 0xf4ead6, 6, 8); continue; } r.cyl(x1 - 0.12, z, y, y + (k % 3 === 1 ? 0.18 : 0.09), 0.05, 0.055, 7, c, { light: false }); } }
    for (const z of [zc - 0.75, zc + 0.75]) { r.cyl(x - 0.05, z, 2.5, H, 0.007, 0.007, 3, BRASS, { cap: false, light: false }); r.cyl(x - 0.05, z, 2.24, 2.5, 0.27, 0.06, 12, 0xd9673a, { cap: false, light: false }); r.disc(x - 0.05, 2.26, z, 0.245, 10, LAMP, { emit: 1 }, false); r.lampAt(x - 0.1, 2.1, z, 1.15, 4, 0.4); } }
  r.disc(-8.55, 0.014, -94.0, 1.55, 24, 0xffffff, { uv: UV.round });
  const chair = (x: number, z: number, turn: number, hex: number, cushion: number) => r.at(x, 0, z, turn, () => { const O = { kind: LINEN, step: 0.8 }; r.box(-0.4, 0.14, -0.38, 0.4, 0.44, 0.4, hex, { faces: 'unsew', ...O }); r.box(-0.4, 0.44, -0.42, 0.4, 0.95, -0.22, hex, O); for (const s of [-1, 1]) { r.box(s * 0.36 - 0.07, 0.3, -0.4, s * 0.36 + 0.07, 0.62, 0.36, hex, O); for (const zz of [-0.3, 0.3]) r.cyl(s * 0.32, zz, 0, 0.14, 0.02, 0.03, 4, WALNUT, { cap: false, light: false }); } r.box(-0.2, 0.45, -0.22, 0.2, 0.75, -0.12, cushion, { faces: 'usew', kind: LINEN, light: false }); });
  chair(-9.6, -93.7, Math.PI, 0xecb51f, 0x27527f); chair(-7.5, -93.7, Math.PI, 0x1c9a98, 0xdd6a35);
  r.cyl(-8.55, -93.5, 0, 0.5, 0.05, 0.05, 6, BRASS, { cap: false, light: false }); r.cyl(-8.55, -93.5, 0.5, 0.53, 0.3, 0.3, 14, WALNUT, { light: false }); r.at(-8.44, 0.532, -93.5, 0.4, () => r.flat(-0.17, -0.12, 0.17, 0.12, 0.004, 0xffffff, { uv: UV.page })); r.cyl(-8.7, -93.55, 0.53, 0.6, 0.03, 0.045, 7, 0xf6efe0, { light: false });
  r.plant(-6.55, -92.5, 0, 1.8, 0xf2efe8, 12, 8);
  // ---- green along the glass, in oak troughs
  for (const [i, [a, b]] of TROUGHS.entries()) { r.box(a, 0.05, front - 0.52, b, 0.5, front - 0.16, OAKS, { kind: PLANK, step: 1.6 }); r.box(a - 0.01, 0, front - 0.5, b + 0.01, 0.05, front - 0.18, DARK, { faces: 'nsew', light: false }); const n = Math.round((b - a) / 0.42); for (let k = 0; k < n; k++) { const x = a + (k + 0.5) * (b - a) / n, t = 0.42 + 0.3 * Math.abs(Math.sin(k * 2.7 + i)); for (let j = 0; j < 4; j++) { const u = j * 1.57 + k, o = 0.2 + 0.1 * Math.sin(k + j), w = 0.05, dx2 = Math.sin(u), dz2 = Math.cos(u) * 0.55, hex = [0x4f8f4a, 0x2f6a3c, 0x7aa65a, 0x3c7d52][(k + j) % 4], P = [[x - dz2 * w, 0.5, front - 0.34 + dx2 * w], [x + dz2 * w, 0.5, front - 0.34 - dx2 * w], [x + dx2 * o + dz2 * w * 0.5, 0.5 + t, front - 0.34 + dz2 * o - dx2 * w * 0.5], [x + dx2 * o - dz2 * w, 0.5 + t * 0.92, front - 0.34 + dz2 * o + dx2 * w]]; r.quad(P[0], P[1], P[2], P[3], hex); r.quad(P[1], P[0], P[3], P[2], hex); } } }

  r = shell;
  // ---- the alcove with the lift, the stairs, and the directory in the storeys' colours
  r.box(x1 - 0.03, A - 0.06, z0, x1 + 0.05, A + 0.02, az1, WALNUT, { faces: 'dwe', ...W, light: false });
  const sign = landingWall(r, x1, ax1, A, { stairs: STAIR_A }); sign(-4.6, 2.55, UV.liftWord, 0.28, 0.21); sign(-0.4, STAIR_DOOR + 0.17, UV.stairsWord, 0.3, 0.22);
  wall(r, 'x', ax1, -1, z0, az1, 0.9, A, 0xffffff, [], { accent: 1, step: 1.2, kind: PLASTER }, [[-101, SCONCE_Y]]); wall(r, 'x', ax1, -1, z0, az1, 0, 0.9, 0xffffff, [], { accent: 1, step: 1.2, kind: BEAD }); wall(r, 'x', ax1 - 0.016, -1, z0, az1, 0.88, 0.93, OAKS, [], W); foot('x', ax1, -1, z0, az1); r.at(ax1, 0, -101, -Math.PI / 2, () => sconce(r, 0, SCONCE_Y, 0.6)); art(ax1, -102.3, -Math.PI / 2, UV.shapes, 0.62, 1.75, 0.375);
  for (let k = 0; k < 4; k++) {
    const a = -5.3 + k * 1.62, hex = ACCENT[k + 1]; r.box(a - 0.03, 0.97, z0, a + 1.53, 2.63, z0 + 0.03, WALNUT, { faces: 'udsew', light: false, ...W }); r.box(a, 1.0, z0 + 0.03, a + 1.5, 2.6, z0 + 0.05, hex, { faces: 'udsew', step: 0.8, light: false });
    r.quad([a + 0.36, 1.37, z0 + 0.055], [a + 1.14, 1.37, z0 + 0.055], [a + 1.14, 2.55, z0 + 0.055], [a + 0.36, 2.55, z0 + 0.055], hex, { kind: GLYPH, uv: UV.digit(k + 2), emit: 0.16 });
    r.quad([a + 0.56, 1.05, z0 + 0.055], [a + 0.78, 1.05, z0 + 0.055], [a + 0.78, 1.35, z0 + 0.055], [a + 0.56, 1.35, z0 + 0.055], hex, { kind: GLYPH, uv: UV.stairs, emit: 0.1 }); r.quad([a + 0.78, 1.05, z0 + 0.055], [a + 0.98, 1.05, z0 + 0.055], [a + 0.98, 1.35, z0 + 0.055], [a + 0.78, 1.35, z0 + 0.055], hex, { kind: GLYPH, uv: UV.up, emit: 0.1 });
    if (k < 3) r.lampAt(a + 1.56, 2.75, z0 + 0.5, 0.35, 2.4);
  }
  r.plant(1.5, -103.4, 0, 1.3, 0xd9673a, 11, 5);
  r = shell;
  // what stops the light: the walls' other side; and the daylight, all along the front
  r.block(x0 - 1, 0, z0 - 1, ax1 + 1, H, z0); r.block(x0 - 1, 0, z0, x0, H, front); r.block(x1, 0, az1, ax1 + 1, H, front); r.block(ax1, 0, z0, ax1 + 1, H, az1); r.block(x0, H, z0, x1, H + 0.4, front); r.block(x1, A, z0, ax1, H, az1); r.block(x0, -0.4, z0, ax1, 0, front);
  for (let k = 0; k < 5; k++) r.openings.push({ p: [x0 + k * 5.6, 0.2, front], u: [5.6, 0, 0], v: [0, 4.0, 0], n: [0, 0, -1], i: 6.5 });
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
    circ(-33.3, -102.9, 0.2, 'pole'), circ(-33.2, -93.2, 0.32, 'planter'), circ(-6.55, -92.5, 0.29, 'planter'),
    ...ISLES.map((c) => circ(c.x, c.z, c.r, 'bench')), ...POUFS.map(([x, z]) => circ(x, z, 0.28, 'table')), boxMM(BAR.x - 0.05, BAR.z0 - 0.04, x1, BAR.z1 + 0.04, 'counter'), boxMM(PARCELS.x0, z0, PARCELS.x1, z0 + PARCELS.d, 'counter'), boxMM(CASE.x0, z0, CASE.x1, z0 + CASE.d, 'counter'), ...TROUGHS.map(([a, b]) => boxMM(a, front - 0.52, b, front - 0.16, 'planter')),
    circ(1.5, -103.4, 0.25, 'planter'),
    boxMM(-12.9, z0, -8.1, z0 + 0.42, 'counter'), boxMM(-10.03, -94.1, -9.17, -93.28, 'bench'), boxMM(-7.93, -94.1, -7.07, -93.28, 'bench'), circ(-8.55, -93.5, 0.3, 'table'),
    // the pavement outside, seen from this level: the walls each side of the doors
    boxMM(-24.6, front + 0.06, -24.1, front + 3.4, 'edge', false), boxMM(-15.9, front + 0.06, -15.4, front + 3.4, 'edge', false),
  ];
}
let id = 9010;
const seat = (x: number, z: number, y: number, face: number, ax: number, az: number): Seat => ({ id: id++, x, z, y, face, kind: 'bench', at: 'schefller', ax, az });
export const LOBBY_SEATS: Seat[] = [
  ...[-0.55, 0.55].map((d) => seat(SOFA_N.x + d, SOFA_N.z + 0.1, 0.47, 0, SOFA_N.x + d, SOFA_N.z + 0.85)), ...[-0.55, 0.55].map((d) => seat(SOFA_S.x + d, SOFA_S.z - 0.1, 0.47, Math.PI, SOFA_S.x + d, SOFA_S.z - 0.85)),
  // round the palms
  ...ISLES.flatMap((c) => [0, Math.PI].map((a) => seat(c.x + Math.sin(a) * 0.76, c.z + Math.cos(a) * 0.76, 0.47, a, c.x + Math.sin(a) * 1.4, c.z + Math.cos(a) * 1.4))),
  seat(-9.6, -93.78, 0.45, Math.PI, -9.6, -94.6), seat(-7.5, -93.78, 0.45, Math.PI, -7.5, -94.6),
];
