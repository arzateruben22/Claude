// The Schefller, inside: the contract for LEVELS (phase 2; the build plan in
// owner-refs/briefs/schefller-interior-rooftop-2026-12-21.md, sections 3, 4 and 10). A level is one storey you can
// walk: its height, its bounds, its walls and walkable cells, how the camera and the crowd behave on it, what it is
// called, what is drawn, and what happens when you arrive and leave. The street is a level too (the page's own grid
// and colliders), so walking in from the pavement, riding the lift and climbing the stairs are all the same act: the
// player keeps their x and z, and `Player.level()` is handed the next level's grid and walls. Nobody is ever moved.
//
// THE ROOFTOP (roof/index.ts) is one Level with id 'R' (y ROOF_Y) handed to `addLevel`: that gives the lift its R and
// both stairs their last flight. `open()` answers why a visitor may not go out on it yet (the key), or null: without
// it the lift won't go there, and the stairs end at a glass door that stays shut.
//
// No Three.js and no page objects in this file: it runs in Node (tests/schefller.mjs, its `plan` group).
import { ColliderSet, type Collider } from '../lot57/collide';
import { WalkGrid } from '../lot57/walkgrid';
import { SCHEFLLER } from './plan';

/** street (the page's own ground), the lobby, floors 2 to 5, the roof */
export type LevelId = 'street' | 'L' | '2' | '3' | '4' | '5' | 'R';
/** the lift's order, bottom to top */
export const STOREYS: readonly LevelId[] = ['L', '2', '3', '4', '5', 'R'];
export const ROOF_Y = SCHEFLLER.deck;
/** finished floor height of a level */
export const levelY = (id: LevelId) => (id === 'street' ? 0 : id === 'R' ? ROOF_Y : SCHEFLLER.floors[STOREYS.indexOf(id)]);

export interface Bounds { x0: number; x1: number; z0: number; z1: number }
/** what a build in slices yields: 'frame' gives the rest of this frame back, nothing lets it run on within its slice */
export type Pause = void | 'frame';
/** what the page draws for the place you are in: one switch per state (states.ts holds each state's budget) */
export type DrawState = 'street' | 'lobby' | 'lift' | 'stairs' | 'floor' | 'roof';

export interface Level {
  readonly id: LevelId;
  /** for the caption when you arrive and for a map: "Level 3", and the short sign ("3") */
  readonly name: string; readonly sign: string;
  /** the finished floor's height (local metres); a cell's own height is grid.height(x, z) */
  readonly y: number;
  /** the walkable extent: outside it you are not on this level */
  readonly bounds: Bounds;
  /** the walls (what you slide along, what stops the third-person camera) */
  readonly set: ColliderSet;
  /** the walkable cells, their heights and the paths for tap to go */
  readonly grid: LevelGrid;
  readonly camera: {
    /** the most the camera may rise above your feet: a ceiling. Infinity under the sky */
    head: number;
    /** indoors you walk or go briskly; outdoors you may jog */
    indoors: boolean;
    /** the lowest it may go, whatever is under your feet (the water's surface) */
    low?: number;
  };
  /** the page's simulated crowd from here: as on the street, only what is drawn far off, or not drawn at all */
  readonly crowd: 'full' | 'far' | 'none';
  /** for a map of the building: the storey (0 the lobby) and its colour; null where the level has no map */
  readonly minimap: { storey: number; hex: number } | null;
  readonly draw: DrawState;
  /** may you go here now? null: yes. Otherwise the plain reason, shown on the lift panel and at the stair door */
  open(): string | null;
  /** it stands: a lift going there keeps its doors shut until it does (absent: always) */
  ready?(): boolean;
  /** you have arrived (you already stand on it) or left; `from` and `to` are the neighbours. No fetching, no waiting:
   *  what a level needs is built in slices before its door can open (`prepare`) */
  enter(from: LevelId): void;
  leave(to: LevelId): void;
  /** build in small steps (each `next()` a few milliseconds at most); a level with nothing to build returns null */
  prepare(): Iterator<Pause> | null;
  /** give everything back: geometry, textures, buffers. `prepare` may be called again later */
  release(): void;
}

/**
 * A level's walkable cells with a height of its own per point. The search scratch is sized to the grid
 * (walkgrid.ts), so a 48 x 48 m level costs about 0.8 MB, not the street's 20.
 */
export class LevelGrid extends WalkGrid {
  /** the floor at (x, z): a plain level, or a stair's slope */
  floor: (x: number, z: number) => number;
  constructor(b: Bounds, y: number | ((x: number, z: number) => number)) {
    super(b.x0, b.z0, b.x1, b.z1);
    this.floor = typeof y === 'number' ? () => y : y;
  }
  override height(x: number, z: number) { return this.floor(x, z); }
}
export const wallSet = (walls: Collider[]) => { const s = new ColliderSet(); s.add(...walls); s.rebuild(); return s; };

// ----------------------------------------------------------------------------------------------- the lift
/** The cab stands in the grey bay, x -5.8..-3.4, and opens north onto every level at z -98 (its landing side). */
export const LIFT = {
  x0: -5.8, x1: -3.4, z0: -97.8, z1: -95.6, door: -98, dx0: -5.2, dx1: -4.0, tall: 2.35,
  speed: 3.2, accel: 5, doors: 0.8, dwell: 2.5,
};
/** how long a ride between two heights takes (seconds, doors shut to doors starting to open) */
export function rideTime(from: number, to: number) {
  const d = Math.abs(to - from), v = LIFT.speed, a = LIFT.accel;
  return d >= v * v / a ? d / v + v / a : 2 * Math.sqrt(d / a);
}
/** where the cab is `t` seconds into it: an eased start and stop, never a jump */
export function rideY(from: number, to: number, t: number) {
  const d = Math.abs(to - from), s = Math.sign(to - from), T = rideTime(from, to), a = LIFT.accel, v = Math.min(LIFT.speed, Math.sqrt(d * a)), ta = v / a;
  if (t <= 0) return from; if (t >= T) return to;
  const p = t < ta ? a * t * t / 2 : t > T - ta ? d - a * (T - t) ** 2 / 2 : v * (t - ta / 2);
  return from + s * p;
}

// ----------------------------------------------------------------------------------------------- the stairs
/**
 * A switchback: an entry landing at the door, a flight up one side to the half landing, a flight back up the other
 * side to the next storey's landing. On storey n the `up` side climbs to n + 1/2 and the other side goes down to
 * n - 1/2. The two halves of the half landing meet at `mid` at the same height, so crossing `mid` there is what
 * changes the level: no step, no jump, and letting go of the stick stops you.
 */
export interface Stair { id: 'A' | 'B'; x0: number; x1: number; mid: number; door: number; /** +1: the flights run south from the door; -1: north */ dir: 1 | -1; entry: number; run: number; half: number; /** which side of mid climbs: -1 west, +1 east */ up: 1 | -1; from: LevelId; dx0: number; dx1: number }
export const STAIR_A: Stair = { id: 'A', x0: -2.8, x1: 2, mid: -0.4, door: -98, dir: 1, entry: 1.2, run: 3.1, half: 1.3, up: -1, from: 'L', dx0: -1.1, dx1: 0.3 };
export const STAIR_B: Stair = { id: 'B', x0: -4.4, x1: 0.4, mid: -2, door: -133.4, dir: -1, entry: 1.2, run: 3.1, half: 1.3, up: 1, from: '2', dx0: -2.7, dx1: -1.3 };
/** metres in from the stair's door */
export const stairIn = (s: Stair, z: number) => (z - s.door) * s.dir;
export const inStair = (s: Stair, x: number, z: number) => { const d = stairIn(s, z); return x > s.x0 && x < s.x1 && d > 0 && d < s.entry + s.run + s.half + 0.05; };
export const onHalfLanding = (s: Stair, z: number) => stairIn(s, z) >= s.entry + s.run - 0.02;
/** which half of a stair a point is on: 1 the side that climbs, -1 the side that goes down */
export const sideOf = (s: Stair, x: number): 1 | -1 => ((x - s.mid) * s.up > 0 ? 1 : -1);
/**
 * The floor in a stair for someone on the storey at `y`, `up` metres below the next one and `down` above the last (0:
 * that flight does not exist, and its side is closed by a wall). `side` is the half they are walking (StairWalk):
 * on the half landing it decides the height, so stepping over the line in the middle is level.
 */
export function stairY(s: Stair, z: number, y: number, up: number, down: number, side: 1 | -1) {
  const t = Math.min(1, Math.max(0, (stairIn(s, z) - s.entry) / s.run));
  return side > 0 ? y + t * up / 2 : y - t * down / 2;
}
/**
 * Which half of a stair you are walking, and when you have changed storey. On storey n the climbing half ends at
 * n + 1/2; step across to the other half there and you are on storey n + 1's way down to the same spot, so you now
 * belong to n + 1. The other way round takes you to n - 1. (Off the half landing the wall between the flights keeps
 * the two halves apart; on the entry landing both are at the storey's own height.)
 */
export class StairWalk {
  side: 1 | -1 = 1;
  constructor(readonly stair: Stair) {}
  /** after a step to (x, z): +1 or -1 storeys, or 0. A few centimetres of give, so standing on the line is steady */
  step(x: number, z: number): 1 | -1 | 0 {
    const s = this.stair, now = sideOf(s, x);
    if (now === this.side) return 0;
    if (!onHalfLanding(s, z)) { this.side = now; return 0; }
    if (Math.abs(x - s.mid) < 0.06) return 0;
    const was = this.side; this.side = now;
    return was > 0 ? 1 : -1;
  }
}
