// Vega & Vinnie’s (once Stoppage Time) layout in the building frame (PROJECT_OC_SPORTS_BAR.md, "Inside", "The patio's layout", "The
// front", "The bartenders' lane path" and "Site plan"). Every number is the plan's; frame metres, u along the arm from
// the tip toward the spine, v from the arm's south wall toward the courtyard. tools/anaheim/sportsbar_zones.py holds
// the same numbers: change both together.
import type { P2, SlotDef, Zone } from '../../engine/venue-def';

export const UNIT = { u1: 36, partyFace: 35.8, wallT: 0.25, partyT: 0.2, floor: 0.15, ceiling: 3.6, roof: 4.3, band: 5.4 };

/** the front's own frame: d out from the front wall's outer face, s along it from the south-east corner */
export const FN: P2 = [-0.932, 0.362], FS: P2 = [0.362, 0.932];
export const fd = (d: number, s: number): P2 => [d * FN[0] + s * FS[0], d * FN[1] + s * FS[1]];
/** a point d_in metres in from the front wall's inner face, at frame v (the zones script's front_u) */
export const frontU = (v: number, dIn: number) => { const v0 = v + 0.362 * dIn; return 0.388 * v0 + 0.27 + 0.932 * dIn; };

export const FRONT = {
  // (owner, 2026-12-08: "Move it to two doors") the door that stood here at s 8.05 to 9.85 is closed: the storefront's
  // glazing runs on to s 9.85 (glassTo), the black mural wall north of it as before. The ways in are MAIN_DOOR (the
  // freeway side, by the sign, onto the patio) and BACK_DOOR (the lot side)
  len: 17.73, glassTo: 9.85,
  walk: { d0: 0, d1: 3.3, s0: -0.5, s1: 18.2 }, clear: 1.5, kerbD: 3.3, gutter: [3.3, 3.75] as [number, number],
  aisle: { d0: 3.75, d1: 8.25, w: 4.5 },
  ramp: { s0: 8.05, s1: 9.85, d0: 1.5, d1: 3.3, flare: 0.5 },
  planters: [{ d0: 2.1, d1: 2.7, s0: 2.5, s1: 3.7 }, { d0: 2.1, d1: 2.7, s0: 16.4, s1: 17.6 }],
  bikes: { d0: 1.9, d1: 2.9, s0: 12.5, s1: 15.5 },
  rideshare: { s0: 6, s1: 12 },
  blade: { s: 0.5, y0: 2.8, y1: 4.0 },
};
/** the board on our unit's courtyard wall, the wall you face from your stall (ours): between the wall packs at u 12
 *  and u 24, its bottom 2.25 m up, over the cars parked along the wall and the accessible stalls' sign posts (2.1 m)
 *  as seen from the lot; its top is then 5.35 m, under that wall's 5.4 m parapet; its height follows the art's shape
 *  (tex.ts LOT_SIGN_ASPECT) */
export const LOT_SIGN = { u0: 13.0, u1: 23.0, y0: 2.25, v: 16.5 };
/** aisle 416 as we draw it (game coordinates): the mapped line round the tip to (-6616.2, -9323.6), then eased out
 *  and parallel to the front 6.0 m out, then straight to the courtyard junction */
export const AISLE416_TAIL: P2[] = [[-6613.4, -9324.8], [-6611.6, -9327.3], [-6610.7, -9330.5], [-6609.2, -9357.2], [-6613.2, -9374.9]];
export const ROUTES_END: P2 = [-6613.2, -9374.9];

/** the host stand and the host behind it (ours). 2026-12-01: off the door's line (it stood at v 7.95 to 8.45, dead
 *  ahead of the door at v 8.2, with the host beside it: the first thing a phone saw on walking in was the host's chest
 *  and a block of wood). Now 1.8 m to the side, the host behind the stand facing the door, the way in clear. */
// (2026-12-08, two doors) beside the main door now: just west of the way in from the patio, the host behind it facing
// the door; the way in (u 3.4 to 5.2) clear
export const HOST_STAND = { u0: 5.8, u1: 6.4, v0: 2.4, v1: 2.9 };
export const HOST_AT: P2 = [6.9, 2.65];
/** the way the host faces: toward the main door's inside (u 4.3, v 0.6) */
export const HOST_FACE: P2 = (() => { const du = 4.3 - HOST_AT[0], dv = 0.6 - HOST_AT[1], l = Math.hypot(du, dv); return [du / l, dv / l] as P2; })();

/** the two doors (owner, 2026-12-08: "one by the front where the Vegas and vinnies sign is, and one by the parking lot
 *  in the back"; answered "Move it to two doors"): the main door in the south wall by the pylon, opening onto the
 *  patio, and a back door in the north wall by the lot, near the tip. Frame u spans; each 1.4 to 1.8 m, a pair of
 *  sliding glass leaves */
export const MAIN_DOOR = { u0: 3.4, u1: 5.2 };
export const BACK_DOOR = { u0: 6.85, u1: 8.65 };
/** the north wall's outer face at u (it runs from (36, 16.185) to the north-east corner (6.437, 16.518)) */
export const northWallV = (u: number) => 16.185 + ((36 - u) * 0.333) / 29.563;
/** a point just outside each door (the patio side of the main door, the lot side of the back door), the main door's
 *  patio gate's outside, and a point just inside each */
export const MAIN_OUT: P2 = [(MAIN_DOOR.u0 + MAIN_DOOR.u1) / 2, -1.0];
export const MAIN_GATE_OUT: P2 = [(MAIN_DOOR.u0 + MAIN_DOOR.u1) / 2, -6.7];
export const BACK_OUT: P2 = [(BACK_DOOR.u0 + BACK_DOOR.u1) / 2, 17.4];

/** the darts (2026-12-08, two doors: 1.15 m west and 0.35 m narrower, clear of the back door at u 6.85 to 8.65 and
 *  short of the bar's first gap at u 13.75; they ran u 7.6 to 12.6, the boards 1.7 m apart at 8.4, 10.1 and 11.8, now
 *  1.55 m apart) and the shuffleboard's throwing end (2026-12-08: u 3.2 to 6.2, clear of the main door;
 *  its bed runs 6.7 m west from here) */
export const DARTS = { u0: 8.75, u1: 13.4 };
export const SHUFFLE_U0 = 6.2;
/** a shuffleboard point given as it was before 2026-12-08 (bed from u 3.2): the same point on the moved bed */
export const sbU = (u: number) => u - 3.2 + SHUFFLE_U0;

export const ZONES: Zone[] = ([
  ['darts', DARTS.u0, DARTS.u1, 11.5, 15.8], ['pool', 8.9, 17.4, 4.3, 9.5], ['shuffleboard', SHUFFLE_U0, SHUFFLE_U0 + 6.7, 1.15, 1.75],
  ['bar', 14.0, 27.6, 13.3, 15.8], ['restrooms', 27.6, 31.0, 11.6, 15.8], ['kitchen', 31.0, 35.8, 9.0, 15.8],
  ['tv wall', 35.6, 35.8, 0.8, 9.0], ['standing floor', 31.5, 35.5, 0.8, 8.6], ['booths', 20.5, 31.3, 0.75, 2.35],
  ['high-tops', 19.5, 31.0, 3.0, 10.0], ['water station', 29.0, 29.6, 11.2, 11.6], ['host stand', HOST_STAND.u0, HOST_STAND.u1, HOST_STAND.v0, HOST_STAND.v1],
] as [string, number, number, number, number][]).map(([id, u0, u1, v0, v1]) => ({ id, room: 'inside' as const, u0, u1, v0, v1 }));

/** the patio (the owner, 2026-11-16: "Bar inside size should be about 3-4x as much as the patio"): the fence's inner
 *  faces at u 2.05 and u 19.48 and v -5.45 (its centreline at u 2.0, u 19.53 and v -5.5), so the patio runs u 2-19.5 (u 2-27 until 2026-12-08)
 *  (it ran to u 24 before the owner's rule: 121 m2, 4.2x the inside). It grew along u, away from aisle 416 and the
 *  driveway (seg 418), whose closest points to the patio stay where they were (u 20; see "Site plan") */
// (owner, 2026-12-08: "reduce the length of the patio by 30%") 24.9 m long to 17.43 m, keeping its end by the bar's
// front tip and the drive; the patio door moved 1.8 m toward the tip (16.2 to 18.0) so it stays inside the shorter patio
// (2026-12-08, two doors) a gate in the south fence in line with the main door (gate, u), the way from the frontage
// road and the sign
export const PATIO = { u0: 2.05, u1: 19.48, v0: -5.45, fenceT: 0.1, fenceH: 1.1, door: [16.2, 18.0] as [number, number], gate: [3.4, 5.2] as [number, number], out: { u0: 2.0, u1: 19.53, v0: -5.5 } };
/** the south wall's outer face in the frame: v at u (the arm's south wall isn't exactly on v = 0) */
export const southWallV = (u: number) => 0.012 * u;
/** the patio's area inside its fence (the fence's inner faces to the south wall's outer face), m2 */
export const patioArea = () => { const { u0, u1, v0 } = PATIO; return ((u1 - u0) * (southWallV(u0) - v0 + southWallV(u1) - v0)) / 2; };
/** the patio's café plan (the owner's night photos, 2026-11-23 repair): seven round butcher-block tables on black
 *  pedestals in two staggered rows (centre u, v), four mesh bistro chairs each on the diagonals 0.64 m out, facing the
 *  table; one collider circle of PT_R covers the table and its chairs (the walk weaves between the rows) */
// (2026-12-08, the patio 30% shorter) six tables, not seven, in the same two staggered rows; the high-top and the heaters
// moved with them; the door's approach (u 16.2 to 18.0, v -1.5 to 0) kept clear
// (2026-12-08, two doors) the front row's three moved west (4.3, 8.4, 12.5 to 6.6, 9.75, 12.9) to clear the walk from
// the gate to the main door (u 3.4 to 5.2), the back row as it was
export const PATIO_TABLES: P2[] = [[6.6, -1.3], [6.35, -4.0], [9.75, -1.3], [10.45, -4.0], [12.9, -1.3], [14.55, -4.0]];
export const PT_CHAIRS: { id: string; d: P2 }[] = [{ id: 'ne', d: [0.45, 0.45] }, { id: 'nw', d: [-0.45, 0.45] }, { id: 'sw', d: [-0.45, -0.45] }, { id: 'se', d: [0.45, -0.45] }];
export const PT_R = 0.85;
/** the two pyramid flame heaters on their wood-topped planter pedestals against the slat planter wall, and the
 *  stainless mushroom heater beside it (the owner's patio photos) */
export const HEATERS: P2[] = [[2.55, -3.6], [12.3, -4.55], [16.6, -4.5]];   // (2026-12-08, two doors) the first by the east fence, out of the walk from the gate   // (2026-12-08) the first at the open west end, clear of the back row's chairs
/** the patio's high-top: a tall butcher-block table, four black stools (one a side), near the heaters at the east end */
export const PATIO_HIGHTOP = { at: [17.6, -2.7] as P2, stools: [[17.05, -2.7], [18.15, -2.7], [17.6, -2.15], [17.6, -3.25]] as P2[] };
export const PATIO_PLANTERS: [number, number, number, number][] = [[2.1, 2.9, -5.4, -4.4], [17.0, 17.6, -5.45, -4.95], [18.9, 19.4, -5.45, -4.95]];
// (owner, 2026-12-08, the patio's bushes level with the rail) the two boxes beside the middle heaters gone: they
// pinched the walk to the back row's chairs on the shorter patio
export const PZONES: Zone[] = ([
  ['patio door', 16.2, 18.0, -1.5, 0.0], ['main door', MAIN_DOOR.u0, MAIN_DOOR.u1, -1.5, 0.0], ['patio gate', PATIO.gate[0], PATIO.gate[1], -5.45, -4.2],
  ...HEATERS.map(([u, v], k) => [`heater ${k + 1}`, u - 0.3, u + 0.3, v - 0.3, v + 0.3]),
  ...PATIO_PLANTERS.map((p, i) => [`planter ${i + 1}`, ...p]),
  ...PATIO_TABLES.map(([u, v], k) => [`patio table ${k + 1}`, u - 0.95, u + 0.95, v - 0.95, v + 0.95]),
  ['patio high-top', 16.4, 18.8, -3.95, -1.55],
] as [string, number, number, number, number][]).map(([id, u0, u1, v0, v1]) => ({ id, room: 'patio' as const, u0, u1, v0, v1 }));

export const POOL_TABLES: P2[] = [[11.0, 6.9], [15.3, 6.9]];
export const DART_BOARDS = [DARTS.u0 + 0.75, DARTS.u0 + 2.3, DARTS.u0 + 3.85];
export const HIGHTOPS: P2[] = [[21.0, 4.6], [24.6, 4.6], [28.2, 4.6], [21.0, 8.6], [24.6, 8.6], [28.2, 8.6]];
export const RAIL_V = [2.9, 3.95, 5.0, 6.05, 10.6, 11.65, 12.7, 13.75];
export const BAR = { u0: 14.0, u1: 26.8, edge: 13.3, top: 14.05, lane: 15.2, back: 15.8, backU1: 27.6, flap: [26.8, 27.6] as [number, number] };
export const BAR_SCREENS_U = [15.5, 18.7, 21.9, 25.1];
export const LANE_PATH: P2[] = [[14.6, 14.625], [27.2, 14.625], [27.2, 13.3], [27.2, 10.9]];
export const HANDOFF: P2 = [27.2, 10.9];
export const DOOR_START: P2 = [4.3, 1.2];   // just inside the main door (it was [5.0, 8.2], inside the front door)
export const JUKEBOX: P2 = [32.0, 0.95];

const SEAT = 0.45, STAND = 0.3;
const S = (id: string, zone: string, group: string | undefined, seat: SlotDef['seat'], at: P2, face: P2, y: number, stand: P2): SlotDef => ({ id, zone, group, kind: 'seat', seat, at, face, y, stand, r: SEAT });
const P = (id: string, zone: string, at: P2, face: P2, kind: 'stand' | 'staff' = 'stand'): SlotDef => ({ id, zone, kind, at, face, y: 0, stand: at, r: STAND });
const norm = (x: number, y: number): P2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
// seat heights above the ground: Lot 57's (stools 0.78, benches 0.47) plus the 0.15 m slab or patio
const STOOL_Y = 0.93, BENCH_Y = 0.62;

/** every slot: the 93 seats, the 41 standing spots, and the staff and service spots */
export function slots(): SlotDef[] {
  const out: SlotDef[] = [];
  for (let k = 0; k < 9; k++) { const u = 14.6 + 1.05 * k; out.push(S(`bar stool ${k + 1}`, 'bar', undefined, 'stool', [u, 12.85], [0, 1], STOOL_Y, [u, 12.25])); }
  [13.75, 23.8, 24.45, 25.1].forEach((u, k) => out.push(P(`bar gap ${k + 1}`, 'bar', [u, 12.95], [0, 1])));
  out.push(P('server pick-up', 'bar', [26.15, 12.95], [0, 1], 'staff'));
  for (const v of RAIL_V) out.push(S(`rail stool v ${v}`, '', undefined, 'stool', [frontU(v, 0.6), v], FN, STOOL_Y, [frontU(v, 1.2), v]));
  HIGHTOPS.forEach(([cu, cv], t) => {
    for (const [du, dv] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]] as P2[]) {
      out.push(S(`high-top ${t + 1} ${du > 0 ? 'w' : du < 0 ? 'e' : dv > 0 ? 'n' : 's'}`, 'high-tops', `ht${t}`, 'hightop', [cu + du, cv + dv], norm(-du, -dv), STOOL_Y, [cu + (1.3 * du) / 0.7, cv + (1.3 * dv) / 0.7]));
    }
  });
  for (let b = 0; b < 5; b++) {
    const u0 = 20.5 + 2.15 * b;
    for (const [side, su, f] of [['east', u0 + 0.35, 1], ['west', u0 + 1.8, -1]] as [string, number, number][]) {
      for (const sv of [1.15, 1.95]) out.push(S(`booth ${b + 1} ${side} ${sv}`, 'booths', 'booth run', 'bench', [su, sv], [f, 0], BENCH_Y, [su, 2.85]));
    }
  }
  out.push(P('shuffleboard thrower', 'shuffleboard', [sbU(2.7), 1.45], [1, 0]), P('shuffleboard side 1', 'shuffleboard', [sbU(5.0), 2.1], [0, -1]), P('shuffleboard side 2', 'shuffleboard', [sbU(7.0), 2.1], [0, -1]));
  out.push(P('water', 'water station', [29.3, 10.85], [0, 1]));
  out.push(P('pass server 1', 'kitchen', [30.6, 10.35], [1, 0], 'staff'), P('pass server 2', 'kitchen', [30.6, 11.0], [1, 0], 'staff'));
  out.push(P('host', 'host stand', HOST_AT, HOST_FACE, 'staff'));
  // the standing floor: 20 spots about 0.9 m apart, facing the big screen
  for (const u of [32.2, 33.1, 34.0, 34.9]) for (const v of [2.75, 3.65, 4.55, 5.45, 6.35]) out.push(P(`standing ${u} ${v}`, 'standing floor', [u, v], [1, 0]));
  // 8 pool watchers round the two tables, 6 darts watchers behind the oche
  for (const [u, v] of [[9.2, 4.6], [9.2, 6.9], [9.2, 9.2], [13.15, 4.6], [13.15, 9.2], [17.1, 4.6], [17.1, 6.9], [17.1, 9.2]] as P2[]) out.push(P(`pool watcher ${u} ${v}`, 'pool', [u, v], norm(13.15 - u, 6.9 - v)));
  for (const u of [0.35, 1.15, 1.95, 2.75, 3.55, 4.3].map((d) => DARTS.u0 + d)) out.push(P(`darts watcher ${u}`, 'darts', [u, 11.85], [0, 1]));
  // the patio: four bistro chairs round each round table, facing it, you stand beside your chair 1.25 m out along u
  // (clear of the table's ring, the wall and the fence); the high-top's four stools (one a side), the stand-to-sit
  // points 0.55 m further out
  PATIO_TABLES.forEach(([u, v], k) => {
    for (const c of PT_CHAIRS) out.push(S(`patio table ${k + 1} ${c.id}`, `patio table ${k + 1}`, `pt${k}`, 'picnic', [u + c.d[0], v + c.d[1]], norm(-c.d[0], -c.d[1]), BENCH_Y, [u + Math.sign(c.d[0]) * 1.25, v + c.d[1]]));
  });
  PATIO_HIGHTOP.stools.forEach(([su, sv], k) => { const f = norm(PATIO_HIGHTOP.at[0] - su, PATIO_HIGHTOP.at[1] - sv); out.push(S(`patio high-top ${k + 1}`, 'patio high-top', 'pht', 'hightop', [su, sv], f, STOOL_Y, [su - f[0] * 0.55, sv - f[1] * 0.55])); });
  return out;
}

/** furniture colliders in frame metres, each with the zone it belongs to ('' for none): boxes [u0, u1, v0, v1],
 *  circles [u, v, r] and polygons; the same sizes the zones script models */
export type FCol = { zone: string; tag: string; tall?: boolean } & ({ k: 'box'; b: [number, number, number, number] } | { k: 'circ'; c: [number, number, number] } | { k: 'poly'; p: P2[] });
export function furniture(): FCol[] {
  const out: FCol[] = [];
  const bx = (zone: string, tag: string, u0: number, u1: number, v0: number, v1: number, tall = false) => out.push({ zone, tag, tall, k: 'box', b: [u0, u1, v0, v1] });
  const ci = (zone: string, tag: string, u: number, v: number, r: number, tall = false) => out.push({ zone, tag, tall, k: 'circ', c: [u, v, r] });
  bx('bar', 'counter', 14.0, 26.8, 13.3, 14.05); bx('bar', 'counter', 14.0, 14.15, 14.05, 15.2); bx('bar', 'shelf', 14.0, 27.6, 15.2, 15.8, true);
  bx('bar', 'gate', 26.8, 27.6, 13.25, 13.35);
  bx('restrooms', 'wall', 27.6, 31.0, 11.6, 15.8, true); bx('kitchen', 'wall', 31.0, 35.8, 9.0, 15.8, true);
  bx('water station', 'stand', 29.0, 29.6, 11.2, 11.6); bx('darts', 'board', DARTS.u0, DARTS.u1, 15.75, 16.3, true);
  bx('shuffleboard', 'table', SHUFFLE_U0, SHUFFLE_U0 + 6.7, 1.15, 1.75); bx('booths', 'bench', 20.5, 31.3, 0.75, 2.35); bx('host stand', 'stand', HOST_STAND.u0, HOST_STAND.u1, HOST_STAND.v0, HOST_STAND.v1);
  bx('tv wall', 'wall', 35.6, 35.8, 0.8, 9.0, true); bx('standing floor', 'jukebox', 31.65, 32.35, 0.7, 1.2);
  for (const [u, v] of POOL_TABLES) bx('pool', 'table', u - 0.625, u + 0.625, v - 1.12, v + 1.12);
  for (let k = 0; k < 9; k++) ci('bar', 'stool', 14.6 + 1.05 * k, 12.85, 0.2);
  for (const [cu, cv] of HIGHTOPS) { ci('high-tops', 'table', cu, cv, 0.35); for (const [du, dv] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) ci('high-tops', 'stool', cu + du, cv + dv, 0.2); }
  for (const v of RAIL_V) ci('', 'stool', frontU(v, 0.6), v, 0.2);
  for (const [v0, v1] of [[2.5, 6.3], [10.0, 15.0]]) out.push({ zone: '', tag: 'rail', k: 'poly', p: [[frontU(v0, 0), v0], [frontU(v1, 0), v1], [frontU(v1, 0.3), v1], [frontU(v0, 0.3), v0]] });
  PATIO_TABLES.forEach(([u, v], k) => ci(`patio table ${k + 1}`, 'table', u, v, PT_R));
  HEATERS.forEach(([u, v], k) => ci(`heater ${k + 1}`, 'heater', u, v, 0.36, true));
  ci('patio high-top', 'table', PATIO_HIGHTOP.at[0], PATIO_HIGHTOP.at[1], 0.4);
  for (const [u, v] of PATIO_HIGHTOP.stools) ci('patio high-top', 'stool', u, v, 0.2);
  PATIO_PLANTERS.forEach(([u0, u1, v0, v1], k) => bx(`planter ${k + 1}`, 'planter', u0, u1, v0, v1));
  return out;
}

/** the screens: the big one and four 50-inch beside it on the party wall, four 65-inch over the back bar, one above
 *  the darts, two on the patio wall (12) */
export const SCREENS: { id: string; at: P2; y: number; face: P2; w: number; h: number; channel: 'featured' | 1 | 2 | 3 }[] = [
  { id: 'big', at: [35.78, 4.75], y: 2.35, face: [-1, 0], w: 3.2, h: 1.8, channel: 'featured' },
  { id: 'tv-l-lo', at: [35.78, 2.45], y: 1.85, face: [-1, 0], w: 1.1, h: 0.62, channel: 1 },
  { id: 'tv-l-hi', at: [35.78, 2.45], y: 2.6, face: [-1, 0], w: 1.1, h: 0.62, channel: 2 },
  { id: 'tv-r-lo', at: [35.78, 7.05], y: 1.85, face: [-1, 0], w: 1.1, h: 0.62, channel: 3 },
  { id: 'tv-r-hi', at: [35.78, 7.05], y: 2.6, face: [-1, 0], w: 1.1, h: 0.62, channel: 1 },
  ...BAR_SCREENS_U.map((u, i) => ({ id: `bar-${i + 1}`, at: [u, 15.95] as P2, y: 2.75, face: [0, -1] as P2, w: 1.43, h: 0.81, channel: ((i % 3) + 1) as 1 | 2 | 3 })),
  { id: 'darts', at: [DARTS.u0 + 2.3, 16.12], y: 2.95, face: [0, -1], w: 1.1, h: 0.62, channel: 2 },
  { id: 'patio-1', at: [6.0, -0.02], y: 2.45, face: [0, -1], w: 1.1, h: 0.62, channel: 'featured' },
  { id: 'patio-2', at: [14.0, 0.12], y: 2.45, face: [0, -1], w: 1.1, h: 0.62, channel: 1 },
];

/** our 10 street trees (frame), as tools/anaheim/sportsbar_sets.py places them: 6 palms 10.1 m out from the front wall
 *  every 6 m from s -6 to s 24, and 4 shade trees south of the arm at v -19 every 6 m from u -2 to u 16 */
export const TREES: { kind: 'palm' | 'shade'; at: P2 }[] = [
  ...[-6, 0, 6, 12, 18, 24].map((s) => ({ kind: 'palm' as const, at: fd(10.1, s) })),
  // (owner, 2026-12-08: "remove the trees all entirely by the sign") the four shade trees that stood at frame v -19,
  // between the patio and the frontage road, are gone: the pylon stands there in the open
];
