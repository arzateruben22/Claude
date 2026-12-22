// Where Lot 57 sits, and the frame the page works in.
//   Game coordinates: x east, z south, metres from 33.72 N, 117.83 W (the driving game's own projection; the Anaheim
//   data in src/data/anaheim uses it too). The test hooks take and report game coordinates.
//   Local coordinates: the same axes, moved so the venue sits near the origin (small numbers on the GPU).
// Every size below is our own design (PROJECT_OC_ON_FOOT.md, "Site plan"); the street positions come from the data.

export const ORIGIN = { x: -5100, z: -8350 };
/** the venue's open-data anchor, in game coordinates (src/data/anaheim/slice.json "venue") */
export const ANCHOR = { x: -5121.2, z: -8345.4 };
/** the game's terrain height under the site (flat: 43.8 to 46.1 m over 400 m x 300 m) */
export const GROUND_M = 45.1;

export const toLocal = (gx: number, gz: number): [number, number] => [gx - ORIGIN.x, gz - ORIGIN.z];
export const toGame = (lx: number, lz: number): [number, number] => [lx + ORIGIN.x, lz + ORIGIN.z];

// The old bowl's footprint is a horseshoe around the pitch. A common apron
// covers both, leaving the outer 25 m of the grounds to the mapped parking.
export function ballparkApron(park: { x: number; z: number; rx: number; rz: number }): [number, number][] {
  return Array.from({ length: 24 }, (_, i) => {
    const a = i * Math.PI / 12;
    return [park.x + (park.rx - 25) * Math.sin(a), park.z + (park.rz - 25) * Math.cos(a)];
  });
}

/** what the page draws from the Anaheim slice (local metres): the stadium, the 57 and the business park. The page's
 *  Vite config trims the slice to this box at build time, so only what's drawn ships. */
export const DATA_VIEW = { x0: -620, x1: 740, z0: -720, z1: 260 };

/** the part of the block our layout replaces (local): the real footprints and lot features inside it are dropped */
export const SITE = { x0: -54, x1: 58, z0: -49, z1: 56.5 };

// the site plan, local metres (game x = local + -5100, game z = local + -8350)
export const PLAN = {
  shed: { x0: -48, x1: -20, z0: -44, z1: 8, eave: 7.2, peak: 9.4 },
  patio: { x0: -48, x1: -20, z0: 8, z1: 17.45 },
  backDoor: { z: -15.7, width: 2.2 },
  yard: { x0: -20, x1: 22, z0: -44, z1: 8 },
  lawn: { x0: 22, x1: 52, z0: -44, z1: -16 },
  trucks: { x0: 22, x1: 52, z0: -14, z1: 8 },
  frontage: { z: -48, x0: -48, x1: 52, gate: [-4, 4] as [number, number] },
  southFence: { z: 10, x0: -20, x1: 52, gate: [-8, -2] as [number, number] },
  eastFence: { x: 52 },
  lotWalk: { z0: 10, z1: 17.85 },
  lot: { x0: -49.5, x1: 57.5, z0: 17.85, z1: 56.4, aisles: [27, 47], aisleW: 7.3, stallW: 2.75, stallD: 5.5 },
  sign: { x: -50.6, z: -48.4 },     // the pylon, turned 45 degrees to the corner (clear of the forecourt's low wall)
  // Dupont Drive's kerbs beside the lot (the loop's centreline from the data, less half of an 11 m street)
  dupontWestKerb: -56.4, dupontEastKerb: 62.8,
};

/** the Shed's inside (local), for "walking only indoors" */
export const inShed = (x: number, z: number) => x > PLAN.shed.x0 && x < PLAN.shed.x1 && z > PLAN.shed.z0 && z < PLAN.shed.z1;
/** The side patio reaches farther south than the rest of the fenced yard. */
export const inVenue = (x: number, z: number) => x > PLAN.shed.x0 && x < PLAN.eastFence.x && z > PLAN.frontage.z &&
  z < (x < PLAN.patio.x1 ? PLAN.patio.z1 : PLAN.southFence.z);

/** Keep the walk shortcut outside the taproom's gates, including its east lawn. */
export const offerStudio = (x: number, z: number) => x > 32 && z > -48 && z < 55 && !inVenue(x, z);

/** Signed distance to the Shed's walls, softened over a few steps either side of a threshold. */
export function shedLight(x: number, z: number) {
  const s = PLAN.shed, depth = Math.min(x - s.x0, s.x1 - x, z - s.z0, s.z1 - z);
  const k = Math.min(1, Math.max(0, 0.5 + depth / 4));
  return k * k * (3 - 2 * k);
}

// the walkable edge for phase 1: the block inside the Dupont loop, and the Orangewood sidewalks from State College
// Boulevard (game x about -5482) to the stadium-entrance signal (x about -4812)
export const EDGE = { x0: -5482 - ORIGIN.x, x1: -4812 - ORIGIN.x, z0: -8446 - ORIGIN.z, z1: -8372 - ORIGIN.z };

const L = PLAN.lot, ROWS: { z0: number; z1: number; face: number }[] = [
  { z0: L.z0, z1: L.z0 + L.stallD, face: 0 },                          // A: noses north, toward the fence
  { z0: L.aisles[0] + L.aisleW / 2, z1: L.aisles[0] + L.aisleW / 2 + L.stallD, face: Math.PI },
  { z0: L.aisles[1] - L.aisleW / 2 - L.stallD, z1: L.aisles[1] - L.aisleW / 2, face: 0 },
  { z0: L.aisles[1] + L.aisleW / 2, z1: L.aisles[1] + L.aisleW / 2 + L.stallD, face: Math.PI },
];
const median = { z0: ROWS[1].z1, z1: ROWS[2].z0 };
const walk = { x0: -6.6, x1: -3.6 };            // a striped walk through row A from the lot gate

// Use one striping datum for both scales. The walk is a whole bay,
// with the accessible space on its west and the player's on its east.
const westEdge = -52.4, eastEdge = L.x1;
const n = Math.floor((eastEdge - westEdge - 2) / L.stallW);
const x0 = (westEdge + eastEdge - n * L.stallW) / 2;
const gap = Math.floor(((walk.x0 + walk.x1) / 2 - x0) / L.stallW);
const crossX = x0 + (gap + 0.5) * L.stallW;
export const PARKING = { westEdge, eastEdge, rows: ROWS, median, walk, n, x0, gap, crossX, mineX: crossX + L.stallW };
export const LOT_START = { x: ORIGIN.x + PARKING.mineX, z: ORIGIN.z + L.aisles[0], h: Math.PI / 2 };
