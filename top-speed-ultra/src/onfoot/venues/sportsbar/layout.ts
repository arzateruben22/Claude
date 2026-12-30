// Vega & Vinnie’s (once Stoppage Time) layout in the building frame (PROJECT_OC_SPORTS_BAR.md, "Inside", "The patio's layout", "The
// front", "The bartenders' lane path" and "Site plan"). Every number is the plan's; frame metres, u along the arm from
// the tip toward the spine, v from the arm's south wall toward the courtyard. tools/anaheim/sportsbar_zones.py holds
// the same numbers: change both together.
import type { P2, SlotDef, Zone } from '../../engine/venue-def';
import { VV_SHUT } from '../../../game/vvShut';

// (owner, 2026-12-08: "cut off anything behind", answered "Shorten the building") our unit ends at the bar's back wall:
// the party wall's outer face at u 30 (u 36 until 2026-12-08; the restrooms, the kitchen, the TV wall and the standing
// floor behind it are gone, and building 61's next unit starts there)
export const UNIT = { u1: 30, partyFace: 29.8, wallT: 0.25, partyT: 0.2, floor: 0.15, ceiling: 3.6, roof: 4.3, band: 5.4 };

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
// (2026-12-08, the entrance moved west) beside the main door at u 10.3 to 12.1, just west of the way in
// (owner, 2026-12-08 ~6:25 PM PT: "the front needs to match more like this", answered "Door beside patio") the main door
// on the storefront at u 20.75 to 22.55: the stand at the head of the way in between booths 1 and 2, east of it (the
// way in runs north from the door between the booths, u 20.55 to 22.75), the host behind it facing the door
// (owner, 2026-12-08 ~9:20 PM PT: "okay just make it the other side and the patio to the left", brief
// owner-refs/briefs/vv-mirror-front-2026-12-09.md) the storefront mirrored: the main door at u 10.0 to 11.8, east of
// the patio; the stand west of its way in (u 10.0 to 11.8), the host behind it (west) facing the door
export const HOST_STAND = { u0: 11.95, u1: 12.45, v0: 3.2, v1: 3.7 };
export const HOST_AT: P2 = [12.95, 3.45];
/** the way the host faces: toward the main door's inside (its centre, v 0.6) */
export const HOST_FACE: P2 = (() => { const du = 10.9 - HOST_AT[0], dv = 0.6 - HOST_AT[1], l = Math.hypot(du, dv); return [du / l, dv / l] as P2; })();

/** the two doors (owner, 2026-12-08: "one by the front where the Vegas and vinnies sign is, and one by the parking lot
 *  in the back"; answered "Move it to two doors"): the main door in the south wall by the pylon, opening onto the
 *  patio, and a back door in the north wall by the lot, near the tip. Frame u spans; each 1.4 to 1.8 m, a pair of
 *  sliding glass leaves */
// (owner, 2026-12-08: "make the entrance more to the left where you have to walk through the outside patio a little")
// the main door 6.9 m west (u 3.4 to 5.2 before): in through the gate by the sign, then across the patio to the door
// (owner, 2026-12-08 ~6:25 PM PT: "the front needs to match more like this", owner-refs/images/vv-front-2026-12-08/
// front-should-match-this.png, answered "Door beside patio") out of the patio onto the storefront on the south wall
// just past the patio's west end (u 19.48): u 20.75 to 22.55, between booths 1 and 2 (u 10.3 to 12.1 before, inside the
// patio). Step-free: the walk outside is laid level with the 0.15 m slab at the door (a flush threshold), easing down
// to the ground along its length
// (owner, 2026-12-08 ~9:20 PM PT: "okay just make it the other side and the patio to the left") the storefront
// mirrored: standing on the walk facing the door the patio is on your left (west) and the storefront on your right
// (east, toward the tip and the pylon). The door at u 10.0 to 11.8 (u 20.75 to 22.55 before), just east of the patio's
// east fence (u 12.47) and 0.1 m west of the shuffleboard's far end (u 9.9): it opens onto the floor where booth 4
// stood (moved into the old door's gap, BOOTH_US)
export const MAIN_DOOR = { u0: 10.0, u1: 11.8 };
export const BACK_DOOR = { u0: 6.85, u1: 8.65 };
/** the north wall's outer face at u (it runs from (36, 16.185) to the north-east corner (6.437, 16.518)) */
export const northWallV = (u: number) => 16.185 + ((36 - u) * 0.333) / 29.563;
/** a point just outside each door (the walk outside the main door, the lot side of the back door), the patio gate's
 *  outside, and a point just inside each */
export const MAIN_OUT: P2 = [(MAIN_DOOR.u0 + MAIN_DOOR.u1) / 2, -1.0];
// (2026-12-09, the mirror) the gate at the patio's east end now, u 12.75 to 14.55, by the storefront's walk; its outside
// on the apron that joins the walk (it stood by the sign at u 3.4 to 5.2, outside at (4.3, -6.7))
export const MAIN_GATE_OUT: P2 = [13.65, -6.75];
/** (2026-12-08, the storefront) the concrete walk to the main door: from the drive's edge in front of the patio (v
 *  WALK.v0, 0.4 m or more off aisle 416's ribbon, whose end is there) north to the storefront, u0 to u1; its head at the door is level with the slab (flush threshold) for FLUSH m
 *  out, then it eases down to the ground (1:20 at most, no step) */
// (2026-12-09, the mirror) u 9.0 to 12.0 (20.0 to 23.4 before): its west edge on the patio's slat wall, its exposed edge
// east; v0 -7.8, 0.45 m off aisle 416's ribbon (the drive's edge falls toward the tip). APRON: a strip at grade from the
// walk's foot west along the patio's south slat wall to the gate (u 12.75 to 14.55) and past it, so the gate is
// reached from the walk
export const WALK = { u0: 9.0, u1: 12.0, v0: -7.8, flush: 1.6 };
export const APRON = { u0: 12.0, u1: 14.9, v0: -7.3, v1: -5.95 };
/** a point on the walk in front of the door: guests coming in by the main door pass here (the patio gate's for the patio) */
export const MAIN_WALK: P2 = [(MAIN_DOOR.u0 + MAIN_DOOR.u1) / 2, -4.5];
export const BACK_OUT: P2 = [(BACK_DOOR.u0 + BACK_DOOR.u1) / 2, 17.4];
/** (owner, 2026-12-08: "a security guard right there", owner-refs/images/vv-doors-2026-12-08/back-door-security-guard-here.png)
 *  where the guard stands on duty: outside the back door on the lot side, just west of its frame (the door's east side
 *  has only 0.4 m of wall before the corner and its planter), 0.55 m off the north wall's face, clear of the way in */
export const GUARD_AT: P2 = [BACK_DOOR.u1 + 0.75, northWallV(BACK_DOOR.u1 + 0.75) + 0.55];

/** (2026-12-29) ... and at the main door while the place is shut to players: on its east side, under the lantern */
export const GUARD_MAIN: P2 = [MAIN_DOOR.u0 - 0.75, -0.75];

/** the darts (2026-12-08, two doors: 1.15 m west and 0.35 m narrower, clear of the back door at u 6.85 to 8.65 and
 *  short of the bar's first gap at u 13.75; they ran u 7.6 to 12.6, the boards 1.7 m apart at 8.4, 10.1 and 11.8, now
 *  1.55 m apart) and the shuffleboard's throwing end (2026-12-08: u 3.2 to 6.2, clear of the main door;
 *  its bed runs 6.7 m west from here) */
export const DARTS = { u0: 8.75, u1: 13.4 };
// (2026-12-08, the entrance moved west) the shuffleboard back where it stood before the morning's move: its bed from
// u 3.2, the main door clear west of it (2026-12-09, the mirror: the door at u 10.0, 0.1 m past its far end)
export const SHUFFLE_U0 = 3.2;
/** a shuffleboard point given as it was before 2026-12-08 (bed from u 3.2): the same point on the moved bed */
export const sbU = (u: number) => u - 3.2 + SHUFFLE_U0;

/** the booths along the south wall (2026-12-08: four from u 18.4, past the patio door; five from u 20.5 before).
 *  (2026-12-08, the storefront) each booth's east end: the main door's way in (u 20.55 to 22.75) between the first and
 *  the second, the fourth by the shuffleboard where the old main door was; 4 booths, 16 seats, as before */
// (2026-12-09, the mirror) the fourth booth (u 10.3 to 12.45, where the mirrored main door's way in runs now) moved into
// the storefront door's old gap, u 20.55 to 22.7, between booths 1 and 2: the four in one run, 16 seats as before
// Shift the run 20 cm toward the patio door. Otherwise the corner by the
// partition cuts off the servers' passage on some 0.5 m walk-grid alignments.
export const BOOTH_US = [18.2, 22.55, 24.7, 20.35], BOOTHS = BOOTH_US.length;

export const ZONES: Zone[] = ([
  ['darts', DARTS.u0, DARTS.u1, 11.5, 15.8], ['pool', 8.9, 17.4, 4.3, 9.5], ['shuffleboard', SHUFFLE_U0, SHUFFLE_U0 + 6.7, 1.15, 1.75],
  // (owner, 2026-12-08: "make the bar appear on the left side going vertical") the bar across the west end, its back
  // bar on the party wall; the staff nook south of it (the pass, a partition closing the lane's end)
  ['bar', 27.15, 29.8, 3.6, 15.9], ['pass', 27.15, 29.8, 2.6, 3.6],   // (BAR.part[0], v 3.6)
  // (2026-12-08, the storefront) the booths split round the main door's way in: one east of it, two west, and the fourth
  // where the old main door stood (u 10.3 to 12.1)
  ...BOOTH_US.map((u0) => ['booths', u0, u0 + 2.15, 0.75, 2.35]), ['standing floor', 21.5, 25.0, 4.2, 8.6],
  // the high-tops in three groups: along the north wall where the bar stood, a row in front of it, one by the pool
  ['high-tops', 13.6, 24.0, 13.3, 15.75], ['high-tops', 14.4, 24.2, 10.0, 12.6], ['high-tops', 18.0, 20.6, 5.3, 7.9],
  ['water station', 24.95, 25.65, 15.55, 16.0], ['jukebox', 14.6, 15.4, 0.55, 1.25],
  ['host stand', HOST_STAND.u0, HOST_STAND.u1, HOST_STAND.v0, HOST_STAND.v1],
] as [string, number, number, number, number][]).map(([id, u0, u1, v0, v1]) => ({ id, room: 'inside' as const, u0, u1, v0, v1 }));

/** the patio (the owner, 2026-11-16: "Bar inside size should be about 3-4x as much as the patio"): the fence's inner
 *  faces at u 2.05 and u 19.48 and v -5.45 (its centreline at u 2.0, u 19.53 and v -5.5), so the patio runs u 2-19.5 (u 2-27 until 2026-12-08)
 *  (it ran to u 24 before the owner's rule: 121 m2, 4.2x the inside). It grew along u, away from aisle 416 and the
 *  driveway (seg 418), whose closest points to the patio stay where they were (u 20; see "Site plan") */
// (owner, 2026-12-08: "reduce the length of the patio by 30%") 24.9 m long to 17.43 m, keeping its end by the bar's
// front tip and the drive; the patio door moved 1.8 m toward the tip (16.2 to 18.0) so it stays inside the shorter patio
// (2026-12-08, two doors) a gate in the south fence (gate, u) by the sign, the way from the frontage road; since the
// entrance moved west the same day the main door is 6 m further along, a short walk across the patio from the gate
// (owner, 2026-12-08 ~9:20 PM PT: "okay just make it the other side and the patio to the left") the patio moved to the
// west part of the south wall: the fence's inner faces at u 12.52 and u 29.9 (centrelines 12.47 and 29.95, by the
// unit's end), so the storefront (u 0 to 12.47) is east of it. 17.38 m long, 0.05 m less than before: the south wall
// isn't quite on v = 0 (southWallV), so the same length further west would be 1.5% deeper on average, past the 70%-of-
// the-old-area rule's 1%. The patio door stays at u 16.2 to 18.0 (the inside unchanged there); the gate at the patio's
// east end by the walk, u 12.75 to 14.55
export const PATIO = { u0: 12.52, u1: 29.9, v0: -5.45, fenceT: 0.1, fenceH: 1.1, door: [16.2, 18.0] as [number, number], gate: [12.75, 14.55] as [number, number], out: { u0: 12.47, u1: 29.95, v0: -5.5 } };
/** the south wall's outer face in the frame: v at u (the arm's south wall isn't exactly on v = 0) */
export const southWallV = (u: number) => 0.012 * u;
/** the patio's area inside its fence (the fence's inner faces to the south wall's outer face), m2 */
export const patioArea = () => { const { u0, u1, v0 } = PATIO; return ((u1 - u0) * (southWallV(u0) - v0 + southWallV(u1) - v0)) / 2; };
/** the patio's café plan (the owner's night photos, 2026-11-23 repair): seven round butcher-block tables on black
 *  pedestals in two staggered rows (centre u, v), four mesh bistro chairs each on the diagonals 0.64 m out, facing the
 *  table; one collider circle of PT_R covers the table and its chairs (the walk weaves between the rows) */
// (2026-12-08, the patio 30% shorter) six tables, not seven, in the same two staggered rows; the high-top and the heaters
// moved with them; the door's approach (u 16.2 to 18.0, v -1.5 to 0) kept clear
// (2026-12-08, the entrance moved west) rearranged round the walk from the gate (u 3.4 to 5.2) to the main door (u 10.3
// to 12.1): two tables east of it by the wall, four west of it (one in the front row beyond the door, three in the
// back row), each table's ring 0.55 m or more off the line from the gate to the door (an aisle about 1.2 m clear)
// (2026-12-09, the mirror) laid out afresh in the moved patio round the walk from the gate (u 12.75 to 14.55, the east
// end) to the patio door (u 16.2 to 18.0): the east end kept open for it, three tables in the front row west of the
// door's approach, three in the back row, the high-top in the west end
export const PATIO_TABLES: P2[] = [[19.8, -1.2], [22.8, -1.2], [25.8, -1.2], [18.3, -4.2], [21.6, -4.2], [24.9, -4.2]];
export const PT_CHAIRS: { id: string; d: P2 }[] = [{ id: 'ne', d: [0.45, 0.45] }, { id: 'nw', d: [-0.45, 0.45] }, { id: 'sw', d: [-0.45, -0.45] }, { id: 'se', d: [0.45, -0.45] }];
export const PT_R = 0.85;
/** the two pyramid flame heaters on their wood-topped planter pedestals against the slat planter wall, and the
 *  stainless mushroom heater beside it (the owner's patio photos) */
// (2026-12-08, the entrance moved west: the first by the east fence beside the gate, the second by the wall between the
// walk and the main door, the mushroom heater in the corner past the patio door)
// (2026-12-09, the mirror) the first flame heater by the wall in the west end, the second by the east fence beside the
// walk in from the gate (clear of every chair's stand-up point: one between the front row's tables blocked two); the
// mushroom heater in the east corner by the wall
export const HEATERS: P2[] = [[29.35, -0.65], [12.95, -3.0], [13.1, -0.6]];
/** the patio's high-top: a tall butcher-block table, four black stools (one a side), near the heaters at the east end */
// (2026-12-09, the mirror) the high-top in the patio's west end; the planters: the corner one in the south-west corner,
// two along the south fence (west of the gate, and by the high-top)
// Keep 27 cm from the stool centres to the edge. Moving the stools farther
// out to clear tall knees pinches the route to table 3, so lift the top too.
// (2026-12-29, nobody goes inside) the patio's own bar stands there instead: a counter along the west end, four stools in a row along
// its front, bottles behind. Run the bar (src/game/bar) starts at it
export const PATIO_BAR = { u0: 28.9, u1: 29.4, v0: -4.15, v1: -1.25, back: [29.62, 29.86] as P2 };
export const PATIO_HIGHTOP = VV_SHUT ? { at: [29.15, -2.7] as P2, top: 1.21, stools: [[28.5, -1.65], [28.5, -2.35], [28.5, -3.05], [28.5, -3.75]] as P2[] }
  : { at: [28.0, -2.9] as P2, top: 1.21, stools: [[27.33, -2.9], [28.67, -2.9], [28.0, -2.23], [28.0, -3.57]] as P2[] };
export const PATIO_PLANTERS: [number, number, number, number][] = [[29.1, 29.9, -5.4, -4.4], [15.6, 16.2, -5.45, -4.95], [26.6, 27.2, -5.45, -4.95]];
// (owner, 2026-12-08, the patio's bushes level with the rail) the two boxes beside the middle heaters gone: they
// pinched the walk to the back row's chairs on the shorter patio
export const PZONES: Zone[] = ([
  ['patio door', 16.2, 18.0, -1.5, 0.0], ['patio gate', PATIO.gate[0], PATIO.gate[1], -5.45, -4.2],
  ...HEATERS.map(([u, v], k) => [`heater ${k + 1}`, u - 0.3, u + 0.3, v - 0.3, v + 0.3]),
  ...PATIO_PLANTERS.map((p, i) => [`planter ${i + 1}`, ...p]),
  ...PATIO_TABLES.map(([u, v], k) => [`patio table ${k + 1}`, u - 0.95, u + 0.95, v - 0.95, v + 0.95]),
  VV_SHUT ? ['patio high-top', 28.0, 29.9, PATIO_BAR.v0, PATIO_BAR.v1] : ['patio high-top', PATIO_HIGHTOP.at[0] - 1.2, PATIO_HIGHTOP.at[0] + 1.2, PATIO_HIGHTOP.at[1] - 1.1, PATIO_HIGHTOP.at[1] + 1.1],
] as [string, number, number, number, number][]).map(([id, u0, u1, v0, v1]) => ({ id, room: 'patio' as const, u0, u1, v0, v1 }));

export const POOL_TABLES: P2[] = [[11.0, 6.9], [15.3, 6.9]];
export const DART_BOARDS = [DARTS.u0 + 0.75, DARTS.u0 + 2.3, DARTS.u0 + 3.85];
/** (2026-12-08, the bar at the west end) seven high-tops (six before; with four booths, not five, the inside keeps 61
 *  seats): three along the north wall where the bar stood, three in front of them, one between the pool tables and the
 *  standing floor */
export const HIGHTOPS: P2[] = [[15.2, 14.2], [18.8, 14.2], [22.4, 14.2], [15.6, 11.4], [19.4, 11.2], [23.0, 11.2], [19.3, 6.6]];
export const RAIL_V = [2.9, 3.95, 5.0, 6.05, 10.6, 11.65, 12.7, 13.75];
/** the bar (owner, 2026-12-08: "make the bar appear on the left side going vertical", the overhead with the bar circled):
 *  across the west end, from the north wall south to v 4.2, the customers on its east side. The counter's customer edge
 *  at u 27.15 and its top to u 27.9, the bartenders' lane to u 29.05, the back bar from there to u 29.65 against the
 *  party wall (the building's end); the staff flap at the counter's south end (v 3.7 to 4.5), a partition at v 3.6 to
 *  3.7 closing the lane's end (the restrooms' wall did, along the north wall) */
export const BAR = { v0: 4.5, v1: 15.9, edge: 27.15, top: 27.9, lane: 29.05, back: 29.65, backV0: 3.7, flap: [3.7, 4.5] as [number, number], part: [3.6, 3.7] as [number, number] };
/** the big screen over the back bar's middle (it stood on the party wall at u 35.8 until 2026-12-08), and the four bar
 *  screens beside it */
export const BIG: { v0: number; v1: number; y: number } = { v0: 8.05, v1: 11.25, y: 2.55 };
export const BAR_SCREENS_V = [4.75, 6.6, 12.7, 14.6];
/** the bartenders' lane path: down the lane from its north end, out through the flap, 2.4 m on to H (S1's shape) */
export const LANE_PATH: P2[] = [[28.475, 15.3], [28.475, 4.1], [27.15, 4.1], [24.75, 4.1]];
export const HANDOFF: P2 = [24.75, 4.1];
/** a position along the counter (the bartenders' coordinate): metres along the lane's first leg from its north end,
 *  for a frame point on the customer side (it was frame u while the bar ran along u) */
export const barC = (v: number) => LANE_PATH[0][1] - v;
/** the length of the lane's first leg (the counter's) */
export const LANE_LEG = LANE_PATH[0][1] - LANE_PATH[1][1];
/** the nine stools' v (every 1.05 m from the north end), the two standing gaps and the server pick-up by the flap */
export const BAR_STOOLS_V = Array.from({ length: 9 }, (_, k) => +(15.3 - 1.05 * k).toFixed(2));
export const BAR_GAPS_V = [6.1, 5.45];
export const PICKUP: P2 = [26.8, 4.75];
/** the counter's stretch the bartenders split into sections (counter coordinate), the stools to the pick-up */
export const BAR_SECTION: [number, number] = [-0.3, barC(PICKUP[1]) + 0.05];
/** the bartenders' posts (counter coordinate), behind the four bar screens */
export const POSTS_C = BAR_SCREENS_V.map((v) => barC(v)).sort((a, b) => a - b);
/** the pass (the kitchen's until 2026-12-08: the plates come up on a stainless shelf on the partition's south face, in
 *  the staff nook by the flap); where a server stands to take a plate, and the barback's and servers' homes */
export const PASS: P2 = [28.85, 2.85];
export const BARBACK_HOME: P2 = [29.3, 1.2];
export const SERVER_HOMES: P2[] = [PASS, [28.0, 1.2], [25.4, 9.3]];
export const DOOR_START: P2 = [10.9, 1.2];   // just inside the main door ([21.65, 1.2] until the mirror, 2026-12-09; it was [5.0, 8.2], inside the front door; [4.3, 1.2] until the entrance moved west; [11.2, 1.2] until the storefront, 2026-12-08)
export const JUKEBOX: P2 = [15.0, 0.95];       // (2026-12-08) against the south wall between the host stand and the patio door (u 32 before)
/** the standing floor in front of the bar, facing the big screen (it stood in front of the TV wall until 2026-12-08) */
export const STANDING_U = [21.9, 22.8, 23.7, 24.6], STANDING_V = [4.6, 5.5, 6.4, 7.3, 8.2];
/** the water station against the north wall by the bar's north end (by the restrooms until 2026-12-08) */
export const WATER: P2 = [25.3, 15.8];

const SEAT = 0.45, STAND = 0.3;
const S = (id: string, zone: string, group: string | undefined, seat: SlotDef['seat'], at: P2, face: P2, y: number, stand: P2): SlotDef => ({ id, zone, group, kind: 'seat', seat, at, face, y, stand, r: SEAT });
const P = (id: string, zone: string, at: P2, face: P2, kind: 'stand' | 'staff' = 'stand'): SlotDef => ({ id, zone, kind, at, face, y: 0, stand: at, r: STAND });
const norm = (x: number, y: number): P2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
// seat heights above the ground: Lot 57's (stools 0.78, benches 0.47) plus the 0.15 m slab or patio
const STOOL_Y = 0.93, BENCH_Y = 0.62;

/** every slot: the 93 seats, the 41 standing spots, and the staff and service spots */
export function slots(): SlotDef[] {
  const out: SlotDef[] = [];
  BAR_STOOLS_V.forEach((v, k) => out.push(S(`bar stool ${k + 1}`, 'bar', undefined, 'stool', [BAR.edge - 0.45, v], [1, 0], STOOL_Y, [BAR.edge - 1.05, v])));
  BAR_GAPS_V.forEach((v, k) => out.push(P(`bar gap ${k + 1}`, 'bar', [BAR.edge - 0.35, v], [1, 0])));
  out.push(P('server pick-up', 'bar', PICKUP, [1, 0], 'staff'));
  for (const v of RAIL_V) out.push(S(`rail stool v ${v}`, '', undefined, 'stool', [frontU(v, 0.6), v], FN, STOOL_Y, [frontU(v, 1.2), v]));
  HIGHTOPS.forEach(([cu, cv], t) => {
    for (const [du, dv] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]] as P2[]) {
      out.push(S(`high-top ${t + 1} ${du > 0 ? 'w' : du < 0 ? 'e' : dv > 0 ? 'n' : 's'}`, 'high-tops', `ht${t}`, 'hightop', [cu + du, cv + dv], norm(-du, -dv), STOOL_Y, [cu + (1.3 * du) / 0.7, cv + (1.3 * dv) / 0.7]));
    }
  });
  for (let b = 0; b < BOOTHS; b++) {
    const u0 = BOOTH_US[b];
    for (const [side, su, f] of [['east', u0 + 0.35, 1], ['west', u0 + 1.8, -1]] as [string, number, number][]) {
      for (const sv of [1.15, 1.95]) out.push(S(`booth ${b + 1} ${side} ${sv}`, 'booths', 'booth run', 'bench', [su + 0.16 * f, sv], [f, 0], BENCH_Y, [su, 2.85]));
    }
  }
  out.push(P('shuffleboard thrower', 'shuffleboard', [sbU(2.7), 1.45], [1, 0]), P('shuffleboard side 1', 'shuffleboard', [sbU(5.0), 2.1], [0, -1]), P('shuffleboard side 2', 'shuffleboard', [sbU(7.0), 2.1], [0, -1]));
  out.push(P('water', 'water station', [WATER[0], WATER[1] - 0.55], [0, 1]));
  // (2026-12-08) the pass servers' spots in the staff nook by the flap (they stood at the kitchen's pass)
  out.push(P('pass server 1', 'pass', [28.45, 2.65], [0, 1], 'staff'), P('pass server 2', 'pass', [29.25, 2.65], [0, 1], 'staff'));
  out.push(P('host', 'host stand', HOST_AT, HOST_FACE, 'staff'));
  // the standing floor: 20 spots about 0.9 m apart, facing the big screen
  const bigC: P2 = [UNIT.partyFace, (BIG.v0 + BIG.v1) / 2];
  for (const u of STANDING_U) for (const v of STANDING_V) out.push(P(`standing ${u} ${v}`, 'standing floor', [u, v], norm(bigC[0] - u, bigC[1] - v)));
  // 8 pool watchers round the two tables, 6 darts watchers behind the oche
  for (const [u, v] of [[9.2, 4.6], [9.2, 6.9], [9.2, 9.2], [13.15, 4.6], [13.15, 9.2], [17.1, 4.6], [17.1, 6.9], [17.1, 9.2]] as P2[]) out.push(P(`pool watcher ${u} ${v}`, 'pool', [u, v], norm(13.15 - u, 6.9 - v)));
  for (const u of [0.35, 1.15, 1.95, 2.75, 3.55, 4.3].map((d) => DARTS.u0 + d)) out.push(P(`darts watcher ${u}`, 'darts', [u, 11.85], [0, 1]));
  // the patio: four bistro chairs round each round table, facing it, you stand beside your chair 1.25 m out along u
  // (clear of the table's ring, the wall and the fence); the high-top's four stools (one a side), the stand-to-sit
  // points 0.55 m further out
  PATIO_TABLES.forEach(([u, v], k) => {
    for (const c of PT_CHAIRS) out.push(S(`patio table ${k + 1} ${c.id}`, `patio table ${k + 1}`, `pt${k}`, 'picnic', [u + c.d[0], v + c.d[1]], norm(-c.d[0], -c.d[1]), BENCH_Y, [u + Math.sign(c.d[0]) * 1.25, v + c.d[1]]));
  });
  PATIO_HIGHTOP.stools.forEach(([su, sv], k) => { const f: P2 = VV_SHUT ? [1, 0] : norm(PATIO_HIGHTOP.at[0] - su, PATIO_HIGHTOP.at[1] - sv); out.push(S(`patio high-top ${k + 1}`, 'patio high-top', 'pht', 'hightop', [su, sv], f, STOOL_Y, [su - f[0] * 0.55, sv - f[1] * 0.55])); });
  return out;
}

/** furniture colliders in frame metres, each with the zone it belongs to ('' for none): boxes [u0, u1, v0, v1],
 *  circles [u, v, r] and polygons; the same sizes the zones script models */
export type FCol = { zone: string; tag: string; tall?: boolean } & ({ k: 'box'; b: [number, number, number, number] } | { k: 'circ'; c: [number, number, number] } | { k: 'poly'; p: P2[] });
export function furniture(): FCol[] {
  const out: FCol[] = [];
  const bx = (zone: string, tag: string, u0: number, u1: number, v0: number, v1: number, tall = false) => out.push({ zone, tag, tall, k: 'box', b: [u0, u1, v0, v1] });
  const ci = (zone: string, tag: string, u: number, v: number, r: number, tall = false) => out.push({ zone, tag, tall, k: 'circ', c: [u, v, r] });
  bx('bar', 'counter', BAR.edge, BAR.top, BAR.v0, BAR.v1); bx('bar', 'shelf', BAR.lane, BAR.back, BAR.backV0, BAR.v1, true);
  bx('bar', 'gate', BAR.edge - 0.05, BAR.edge + 0.05, BAR.flap[0], BAR.flap[1]); bx('bar', 'wall', BAR.edge, UNIT.partyFace, BAR.part[0], BAR.part[1], true);
  bx('pass', 'shelf', 28.05, 29.55, BAR.part[0] - 0.25, BAR.part[0]);
  bx('water station', 'stand', WATER[0] - 0.3, WATER[0] + 0.3, WATER[1] - 0.2, WATER[1] + 0.2); bx('darts', 'board', DARTS.u0, DARTS.u1, 15.75, 16.3, true);
  bx('shuffleboard', 'table', SHUFFLE_U0, SHUFFLE_U0 + 6.7, 1.15, 1.75); for (const u0 of BOOTH_US) bx('booths', 'bench', u0, u0 + 2.15, 0.75, 2.35); bx('host stand', 'stand', HOST_STAND.u0, HOST_STAND.u1, HOST_STAND.v0, HOST_STAND.v1);
  bx('jukebox', 'jukebox', JUKEBOX[0] - 0.35, JUKEBOX[0] + 0.35, 0.7, 1.2);
  for (const [u, v] of POOL_TABLES) bx('pool', 'table', u - 0.625, u + 0.625, v - 1.12, v + 1.12);
  for (const v of BAR_STOOLS_V) ci('bar', 'stool', BAR.edge - 0.45, v, 0.2);
  for (const [cu, cv] of HIGHTOPS) { ci('high-tops', 'table', cu, cv, 0.35); for (const [du, dv] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) ci('high-tops', 'stool', cu + du, cv + dv, 0.2); }
  for (const v of RAIL_V) ci('', 'stool', frontU(v, 0.6), v, 0.2);
  for (const [v0, v1] of [[2.5, 6.3], [10.0, 15.0]]) out.push({ zone: '', tag: 'rail', k: 'poly', p: [[frontU(v0, 0), v0], [frontU(v1, 0), v1], [frontU(v1, 0.3), v1], [frontU(v0, 0.3), v0]] });
  PATIO_TABLES.forEach(([u, v], k) => ci(`patio table ${k + 1}`, 'table', u, v, PT_R));
  HEATERS.forEach(([u, v], k) => ci(`heater ${k + 1}`, 'heater', u, v, 0.36, true));
  if (VV_SHUT) bx('patio high-top', 'counter', PATIO_BAR.u0, PATIO.u1, PATIO_BAR.v0, PATIO_BAR.v1);
  else ci('patio high-top', 'table', PATIO_HIGHTOP.at[0], PATIO_HIGHTOP.at[1], 0.4);
  for (const [u, v] of PATIO_HIGHTOP.stools) ci('patio high-top', 'stool', u, v, 0.2);
  PATIO_PLANTERS.forEach(([u0, u1, v0, v1], k) => bx(`planter ${k + 1}`, 'planter', u0, u1, v0, v1));
  return out;
}

/** the screens (12): the big one over the back bar and four 65-inch beside it on the party wall (the bar's back wall
 *  since 2026-12-08), two pairs of 50-inch on the north wall over the high-tops (beside the big screen on the old TV
 *  wall before), one above the darts, two on the patio wall */
export const SCREENS: { id: string; at: P2; y: number; face: P2; w: number; h: number; channel: 'featured' | 1 | 2 | 3 }[] = [
  { id: 'big', at: [UNIT.partyFace - 0.02, (BIG.v0 + BIG.v1) / 2], y: BIG.y, face: [-1, 0], w: BIG.v1 - BIG.v0, h: 1.8, channel: 'featured' },
  { id: 'tv-l-lo', at: [15.9, 16.1], y: 1.85, face: [0, -1], w: 1.1, h: 0.62, channel: 1 },
  { id: 'tv-l-hi', at: [15.9, 16.1], y: 2.6, face: [0, -1], w: 1.1, h: 0.62, channel: 2 },
  { id: 'tv-r-lo', at: [22.5, 16.05], y: 1.85, face: [0, -1], w: 1.1, h: 0.62, channel: 3 },
  { id: 'tv-r-hi', at: [22.5, 16.05], y: 2.6, face: [0, -1], w: 1.1, h: 0.62, channel: 1 },
  ...BAR_SCREENS_V.map((v, i) => ({ id: `bar-${i + 1}`, at: [UNIT.partyFace - 0.02, v] as P2, y: 2.75, face: [-1, 0] as P2, w: 1.43, h: 0.81, channel: ((i % 3) + 1) as 1 | 2 | 3 })),
  { id: 'darts', at: [DARTS.u0 + 2.3, 16.12], y: 2.95, face: [0, -1], w: 1.1, h: 0.62, channel: 2 },
  // (2026-12-09, the mirror) on the moved patio's wall (u 6.0 and 14.0 before), the same 0.07 m or so off its face
  { id: 'patio-1', at: [24.45, 0.12], y: 2.45, face: [0, -1], w: 1.1, h: 0.62, channel: 'featured' },
  { id: 'patio-2', at: [19.0, 0.06], y: 2.45, face: [0, -1], w: 1.1, h: 0.62, channel: 1 },
];

/** our 10 street trees (frame), as tools/anaheim/sportsbar_sets.py places them: 6 palms 10.1 m out from the front wall
 *  every 6 m from s -6 to s 24, and 4 shade trees south of the arm at v -19 every 6 m from u -2 to u 16 */
export const TREES: { kind: 'palm' | 'shade'; at: P2 }[] = [
  ...[-6, 0, 6, 12, 18, 24].map((s) => ({ kind: 'palm' as const, at: fd(10.1, s) })),
  // (owner, 2026-12-08: "remove the trees all entirely by the sign") the four shade trees that stood at frame v -19,
  // between the patio and the frontage road, are gone: the pylon stands there in the open
];
