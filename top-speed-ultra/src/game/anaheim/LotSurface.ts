// The venue lots as drivable surface (owner, 2026-12-21: "take off the invisible wall that you bump into at diamond
// boulevard and make it where you can keep driving and access that place"). The street graph's drivable surface was
// only its paved strips, so each lot was just its mapped aisle: one strip that ended in a round cap 34 m into Diamond
// Boulevard's lot (x -5090) and 17 m into Vega & Vinnie's, with the drawn asphalt, bays and parked cars beyond it.
// Each court here is the drawn asphalt as a convex pad joined to the strips, and the things drawn on it that a car
// would hit (the parked cars, the planted median, the island kerb, a lamp post) as boxes. Nothing else stops the car.
import type { Wall } from '../world/Network';
import { TRAFFIC_SPECS } from '../../preview/traffic';
import { ORIGIN, PARKING, PLAN } from '../../onfoot/lot57/coords';
import { BAR_POLES, COURT_CARS } from './VenueLots';
import { BAR_ROAD, LOT57_ROAD } from '../venue-names';

type P = [number, number];
export interface Court {
  /** the street-graph label of the lot's own aisle: a car anywhere on the pad is on that road */
  road: string;
  /** the pad, counter-clockwise or clockwise, convex */
  ring: P[];
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** the edges' inward unit normals and offsets: inside where n·p - c >= 0 for every edge */
  edges: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; c: number }[];
  /** the obstacles' sides, each a barrier facing out (capped at one end, so each corner is a post once) */
  walls: Wall[];
  /** each obstacle's centre and bounding radius, to offer only the near ones */
  boxes: { x: number; z: number; r: number; first: number; n: number }[];
}

function court(road: string, ring: P[], boxes: { x: number; z: number; w: number; l: number; a: number }[], y = 0): Court {
  // orient the ring so the inward normal is the left-hand one
  let area = 0;
  for (let i = 0; i < ring.length; i++) { const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length]; area += x * v - u * z; }
  if (area < 0) ring = [...ring].reverse();
  const edges = ring.map(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / L, nz = (bx - ax) / L;
    return { ax, az, bx, bz, nx, nz, c: nx * ax + nz * az };
  });
  for (const e of edges) for (const [x, z] of ring) if (e.nx * x + e.nz * z - e.c < -1e-6) throw Error('lot pad not convex: ' + road);
  const walls: Wall[] = [], list: Court['boxes'] = [];
  for (const b of boxes) {
    // u across (w), v along (l); a is the THREE yaw used to draw it (ParkingCourt.stall: x + c*u + s*v, z - s*u + c*v)
    const c = Math.cos(b.a), s = Math.sin(b.a), hw = b.w / 2, hl = b.l / 2;
    const corner = (u: number, v: number): P => [b.x + c * u + s * v, b.z - s * u + c * v];
    let pts = [corner(-hw, -hl), corner(hw, -hl), corner(hw, hl), corner(-hw, hl)];
    let a2 = 0;
    for (let i = 0; i < 4; i++) { const [x, z] = pts[i], [u, v] = pts[(i + 1) % 4]; a2 += x * v - u * z; }
    if (a2 < 0) pts = pts.reverse();
    const first = walls.length;
    for (let i = 0; i < 4; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 4], L = Math.hypot(bx - ax, bz - az);
      // outward = right-hand normal of a counter-clockwise ring (x east, z south: the same sense as the pad's)
      walls.push({ ax, az, bx, bz, nx: (bz - az) / L, nz: -(bx - ax) / L, y, capA: false, capB: true });
    }
    list.push({ x: b.x, z: b.z, r: Math.hypot(hw, hl), first, n: 4 });
  }
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  return { road, ring, edges, walls, boxes: list, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

const parked = (site: 'lot57' | 'stoppage') => COURT_CARS[site].map((c) => {
  const spec = TRAFFIC_SPECS[c.kind];
  return { x: c.x, z: c.z, w: spec.wid, l: spec.len, a: c.face };
});

// Diamond Boulevard: the asphalt Lot57.ts draws (west edge to east edge, the lot walk's kerb to the south edge), the
// planted median down the middle (Lot57.ts: 100 m by 1.48 m, its lamp posts inside it) and the parked cars.
const X = ORIGIN.x, Z = ORIGIN.z, L = PLAN.lot, mid = (PARKING.median.z0 + PARKING.median.z1) / 2;
const lot57 = court(LOT57_ROAD,
  [[X + PARKING.westEdge, Z + L.z0], [X + PARKING.eastEdge, Z + L.z0], [X + PARKING.eastEdge, Z + L.z1], [X + PARKING.westEdge, Z + L.z1]],
  [{ x: X + 5.5, z: Z + mid, w: 100, l: 1.48, a: 0 }, ...parked('lot57')]);

// Vega & Vinnie's: the asphalt Claudina.ts draws, from the west kerb's face (-6640 + 0.67) to the frontage apron, the
// building's south wall to the forecourt edge; the island kerb between the rows (33 m by 1.8 m), the lamp posts
// standing on the asphalt and the parked cars.
const stoppage = court(BAR_ROAD,
  [[-6639.33, -9404], [-6601.5, -9404], [-6601.5, -9366.3], [-6639.33, -9366.3]],
  [{ x: -6619.5, z: -9384.8, w: 33, l: 1.8, a: 0 },
    ...BAR_POLES.filter(([x, z]) => x > -6639.33 && x < -6601.5 && z > -9404 && z < -9366.3)
      .map(([x, z]) => ({ x, z, w: 0.5, l: 0.5, a: 0 })),
    ...parked('stoppage')]);

export const COURTS: Court[] = [lot57, stoppage];

/** the court whose pad is within `pad` metres of the point (its bounding box), if any */
export function courtNear(x: number, z: number, pad = 0) {
  for (const c of COURTS) if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return c;
  return undefined;
}

/** signed room to the pad's edge (inside > 0) and the unit normal back toward the pad, as StreetGraph uses for a strip */
export function padRoom(c: Court, x: number, z: number, out: { room: number; nx: number; nz: number }) {
  let room = Infinity, nx = 0, nz = 0, inside = true;
  for (const e of c.edges) {
    const d = e.nx * x + e.nz * z - e.c;
    if (d < 0) inside = false;
    if (d < room) { room = d; nx = e.nx; nz = e.nz; }
  }
  if (!inside) {
    // outside: the nearest point on the ring
    let best = Infinity;
    for (const e of c.edges) {
      const ex = e.bx - e.ax, ez = e.bz - e.az, t = Math.max(0, Math.min(1, ((x - e.ax) * ex + (z - e.az) * ez) / (ex * ex + ez * ez)));
      const px = e.ax + ex * t, pz = e.az + ez * t, d = Math.hypot(px - x, pz - z);
      if (d < best) { best = d; nx = d > 1e-6 ? (px - x) / d : e.nx; nz = d > 1e-6 ? (pz - z) / d : e.nz; }
    }
    room = -best;
  }
  out.room = room; out.nx = nx; out.nz = nz;
  return out;
}

/** the sides of the obstacles near the point */
export function courtWalls(c: Court, x: number, z: number, r: number, out: Wall[]) {
  for (const b of c.boxes) {
    if (Math.hypot(b.x - x, b.z - z) > b.r + r) continue;
    for (let i = 0; i < b.n; i++) out.push(c.walls[b.first + i]);
  }
}
