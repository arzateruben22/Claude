// The Schefller, inside: where you are and how you get between storeys. The street, the lobby and the hallways each
// have their own walls and walkable cells (levels.ts); this file hands you from one to the next at the front doors,
// on a stair's half landing and in the lift, runs the lift and the stair doors, and walks you when you ask to go up,
// down or back to your car. You are never moved: the next level's cells and walls are the same where you stand.
// No Three.js and no page here: tests/schefller.mjs walks all of it in Node.
import { boxMM, type Collider, ColliderSet } from '../lot57/collide';
import type { WalkGrid } from '../lot57/walkgrid';
import type { P2 } from '../lot57/geom';
import { hallWalls, HALL } from './floor';
import { LOBBY, lobbyWalls } from './lobby';
import { inStair, LevelGrid, levelY, LIFT, type Level, type LevelId, onHalfLanding, rideTime, rideY, sideOf, STAIR_A, STAIR_B, stairIn, stairY, StairWalk, STOREYS, wallSet, type Stair } from './levels';
import { SCHEFLLER } from './plan';

export interface Walker {
  x: number; z: number; y: number; path: P2[] | null; seat: unknown; stand(glide?: boolean): void;
  /** stand on another level's cells and walls (null: back on the page's own) */
  level(set: ColliderSet | null, grid: WalkGrid | null, room: Level['camera'] | null): void;
  /** walk along these points, one after the other */
  follow(path: P2[]): void;
  goTo(x: number, z: number): P2[] | null;
}
export const STEP = 1 / 60;
const FRONT = SCHEFLLER.doors, NEAR = (x: number, z: number, ax: number, az: number) => Math.hypot(x - ax, z - az);
export const inCab = (x: number, z: number, pad = 0) => x > LIFT.x0 - pad && x < LIFT.x1 + pad && z > LIFT.z0 - pad && z < LIFT.z1 + pad;

// ------------------------------------------------------------------------------------------------- walls and cells
/** a stair's own frame (levels.ts Stair: across it, metres in from its door) to local metres */
export const stairAt = (s: Stair, a: number, d: number): P2 => [s.mid + a * s.dir, s.door + d * s.dir];
export interface StairWalls { walls: Collider[]; /** closes the climbing half, and the half that goes down */ up: Collider; down: Collider }
export function stairWalls(s: Stair): StairWalls {
  const D = s.entry + s.run + s.half, b = (a0: number, a1: number, d0: number, d1: number, dyn = false) => { const p = stairAt(s, a0, d0), q = stairAt(s, a1, d1); return boxMM(p[0], p[1], q[0], q[1], 'wall', true, dyn); };
  return {
    walls: [b(-2.6, -2.4, 0, D), b(2.4, 2.6, 0, D), b(-2.6, 2.6, D, D + 0.2), b(-2.6, -0.7, 0, 0.12), b(0.7, 2.6, 0, 0.12), b(-0.06, 0.06, s.entry, s.entry + s.run)],
    up: b(-2.4, 0, s.entry, s.entry + 0.12, true), down: b(0, 2.4, s.entry, s.entry + 0.12, true),
  };
}
export function liftWalls() {
  const L = LIFT;
  return { walls: [boxMM(L.x0 - 0.2, L.z0, L.x0, L.z1, 'wall', true), boxMM(L.x1, L.z0, L.x1 + 0.2, L.z1, 'wall', true), boxMM(L.x0 - 0.2, L.z1, L.x1 + 0.2, L.z1 + 0.2, 'wall', true), boxMM(L.x0 - 0.2, L.door, L.dx0, L.z0, 'wall', true), boxMM(L.dx1, L.door, L.x1 + 0.2, L.z0, 'wall', true)], door: boxMM(L.dx0, L.door, L.dx1, L.z0, 'door', true, true) };
}
/** the street side, once, before the page works out where you can walk: the block's one outline becomes three, with a
 *  notch at the front doors, and a strip of paving joins them to the pavement. Returns the doors, shut (a dynamic
 *  collider the page keeps in its list): open them when there is something behind them */
export function openStreet(set: ColliderSet, grid: WalkGrid): Collider {
  const B = SCHEFLLER, i = set.all.findIndex((o) => o.tag === 'building' && o.k === 'poly' && Math.abs(o.minx - B.x0) < 0.01 && Math.abs(o.maxx - B.x1) < 0.01 && Math.abs(o.maxz - B.z1) < 0.01);
  if (i < 0) throw new Error('The Schefller: its walls are not on the street');
  const part = (x0: number, x1: number, z1: number) => boxMM(x0, B.z0, x1, z1, 'building', true);
  set.all.splice(i, 1, part(B.x0, FRONT.x0, B.z1), part(FRONT.x1, B.x1, B.z1), part(FRONT.x0, FRONT.x1, -93.5));
  for (const l of [grid.region, grid.raised]) { grid.rect(l, -24, -91, -16, -87); grid.rect(l, FRONT.x0 - 0.1, -93.5, FRONT.x1 + 0.1, -91); }
  const door = boxMM(FRONT.x0, -91.6, FRONT.x1, -90.95, 'door', true, true); set.all.push(door); return door;
}

// ------------------------------------------------------------------------------------------------- the lift
export type LiftMode = 'idle' | 'opening' | 'closing' | 'moving';
export class Lift {
  y = SCHEFLLER.floors[0]; at: LevelId = 'L'; to: LevelId | null = null; mode: LiftMode = 'idle'; open = 0; speed = 0;
  private from = 0; private t = 0;
  onDing: (up: boolean) => void = () => {}; onDoors: () => void = () => {};
  /** go to a storey: the doors shut first if they are open. At the storey already: they open */
  send(id: LevelId) {
    if (this.mode === 'moving') return false;
    if (id === this.at) { this.to = null; if (this.open < 1 && this.mode !== 'opening') { this.mode = 'opening'; this.onDoors(); } return true; }
    this.to = id; if (this.mode !== 'closing') { this.mode = 'closing'; if (this.open > 0) this.onDoors(); } return true;
  }
  shut() { if (this.mode === 'idle' && this.open > 0) { this.mode = 'closing'; this.onDoors(); } }
  /** `blocked`: someone stands in the doorway. `wait`: where it is going isn't built yet, so it stops there with its doors
   *  shut. Returns the storey it sets off for, on the step it does */
  step(dt: number, blocked: boolean, wait = false): LevelId | null {
    this.speed = 0;
    if (this.mode === 'opening') { this.open = Math.min(1, this.open + dt / LIFT.doors); if (this.open >= 1) this.mode = 'idle'; }
    else if (this.mode === 'closing') {
      if (blocked) { this.mode = 'opening'; this.to = null; this.onDoors(); return null; }
      this.open = Math.max(0, this.open - dt / LIFT.doors);
      if (this.open <= 0) { if (this.to) { this.mode = 'moving'; this.from = this.y; this.t = 0; return this.to; } this.mode = 'idle'; }
    } else if (this.mode === 'moving') {
      const to = levelY(this.to!), y0 = this.y; this.t += dt; this.y = rideY(this.from, to, this.t); this.speed = Math.min(1, Math.abs(this.y - y0) / dt / LIFT.speed);
      if (this.t >= rideTime(this.from, to) && !wait) { this.y = to; this.at = this.to!; this.to = null; this.mode = 'opening'; this.onDing(to > this.from); this.onDoors(); }
    }
    return null;
  }
  /** the storey the cab is nearest now, for the number over its door */
  get shows(): LevelId { let b: LevelId = 'L'; for (const s of STOREYS) if (Math.abs(levelY(s) - this.y) < Math.abs(levelY(b) - this.y)) b = s; return b; }
}

// ------------------------------------------------------------------------------------------------- the house
/** the camera in the lift's and the stairs' heads on the roof, which have a ceiling where the deck has none */
const UNDER = { head: 2.45, indoors: true };
const NAMES: Record<string, string> = { L: 'Lobby', 2: 'Floor 2', 3: 'Floor 3', 4: 'Floor 4', 5: 'Floor 5' };
export class House {
  readonly levels = new Map<LevelId, Level>();
  /** null: the street */
  cur: Level | null = null;
  readonly lift = new Lift();
  readonly stairs = [new StairWalk(STAIR_A), new StairWalk(STAIR_B)];
  /** the stair doors on your storey (A, B), 0 shut .. 1 open; and the front doors */
  doorA = 0; doorB = 0; front = 0;
  /** the inside is built: the front doors work */
  ready = false;
  /** ... but not now (a round of Cops & Robbers is on) */
  barred = false;
  errand: 'car' | null = null;
  /** a walk this file started: the page turns your head along it */
  guiding: P2[] | null = null;
  /** where you were tapping to when the doors were still between you and it */
  private beyond: P2 | null = null;
  onLevel: (to: LevelId, from: LevelId) => void = () => {}; onFront: (open: boolean) => void = () => {}; onCar: () => void = () => {}; onStairDoor: () => void = () => {};
  private walls: { set: ColliderSet; grid: LevelGrid; lift: Collider; a: StairWalls; b: StairWalls | null }[] = [];
  private stayed = 0;
  /** the roof's own floor (its water, its Overlook), where the lift and the stairs aren't */
  private open: ((x: number, z: number) => number) | null = null;
  /** the glass doors at the top of both stairs (A, B): shut while you may not go out on the roof */
  private glass: [Collider, Collider] | null = null; private asked = 0; why: string | null = null; private told = false; private under = false;
  onShut: (why: string) => void = () => {};
  constructor(readonly you: Walker) {
    const make = (bounds: { x0: number; x1: number; z0: number; z1: number }, own: Collider[], withB: boolean, rects: number[][]) => {
      const lift = liftWalls(), a = stairWalls(STAIR_A), b = withB ? stairWalls(STAIR_B) : null, set = wallSet([...own, ...lift.walls, lift.door, ...a.walls, a.up, a.down, ...(b ? [...b.walls, b.up, b.down] : [])]);
      const grid = new LevelGrid(bounds, (x, z) => this.floorAt(x, z)); for (const [x0, z0, x1, z1] of rects) grid.rect(grid.region, x0, z0, x1, z1);
      const w = { set, grid, lift: lift.door, a, b }; this.walls.push(w); return w;
    };
    const cabR = [-6, -98.5, -3, -95], aR = [-3, -98.5, 2.5, -92], bR = [-5, -139.5, 1, -133];
    const l = make({ x0: -35, x1: 3.5, z0: -105, z1: -87 }, lobbyWalls(), false, [[-34.5, -104.5, -5.5, -91], [-6, -104.5, 2.5, -97.5], [-24.5, -91.5, -15.5, -87.5], cabR, aR]);
    const f = make({ x0: -27, x1: 15, z0: -140, z1: -91 }, hallWalls(), true, [[-26.5, -100.5, 14.5, -97.5], [-3.5, -134, -0.5, -100], cabR, aR, bR]);
    const level = (id: LevelId, w: typeof l, head: number, draw: Level['draw'], hex: number): Level => ({
      id, name: NAMES[id], sign: id, y: levelY(id), bounds: { x0: w.grid.x0, x1: w.grid.x0 + w.grid.nx / 2, z0: w.grid.z0, z1: w.grid.z0 + w.grid.nz / 2 }, set: w.set, grid: w.grid, camera: { head, indoors: true }, crowd: 'far',
      minimap: { storey: STOREYS.indexOf(id), hex }, draw, open: () => null, enter: () => {}, leave: () => {}, prepare: () => null, release: () => {},
    });
    this.levels.set('L', level('L', l, LOBBY.alcove, 'lobby', 0xe06a1c)); ([['2', 0xc9252b], ['3', 0xecb51f], ['4', 0x2a62b8], ['5', 0x1c9a98]] as [LevelId, number][]).forEach(([id, hex]) => this.levels.set(id, level(id, f, HALL.ceiling, 'floor', hex)));
    this.lift.onDoors = () => this.onLiftDoors();
  }
  onLiftDoors: () => void = () => {};
  /** the roof (levels.ts says how): the lift gets its button and both stairs their last flight */
  addLevel(level: Level) {
    const { set, grid } = level, lift = liftWalls(), a = stairWalls(STAIR_A), b = stairWalls(STAIR_B), door = (s: Stair) => { const [x, z] = stairAt(s, -0.7, 0), [p, q] = stairAt(s, 0.7, 0.14), o = boxMM(x, z, p, q, 'door', true, true); o.on = false; return o; };
    this.glass = [door(STAIR_A), door(STAIR_B)]; set.add(...lift.walls, lift.door, ...a.walls, a.up, a.down, ...b.walls, b.up, b.down, ...this.glass);
    // the same cells round the lift and the stairs as the storeys below, so nothing gives as you change level
    for (const [x0, z0, x1, z1] of [[-6, -98.5, -3, -95], [-3, -98.5, 2.5, -92], [-5, -139.5, 1, -133]]) grid.rect(grid.region, x0, z0, x1, z1);
    this.open = grid.floor; grid.floor = (x, z) => this.shaftAt(x, z) ?? this.open!(x, z); const w = { set, grid, lift: lift.door, a, b }; this.walls.push(w);
    set.rebuild(); grid.computeFree(set); this.levels.set(level.id, level); this.ask(); if (this.cur) this.arrange();
  }
  /** may you go out on the roof now? (asked once a second and on every press, not every step: it reads your save) */
  private ask() { this.asked = 0; this.why = this.levels.get('R')?.open() ?? null; return this.why; }
  /** you are at the top of a stair and its glass door won't open */
  get locked() { return this.id === 'R' && !!this.glass?.some((g) => g.on); }
  get id(): LevelId { return this.cur?.id ?? 'street'; }
  /** the storey above or below yours that exists, or null */
  next(d: 1 | -1, id = this.id): LevelId | null { const n = STOREYS[STOREYS.indexOf(id) + d]; return id !== 'street' && n && this.levels.has(n) ? n : null; }
  /** how far the flights go from here: metres up and down (0: no flight) */
  flights(s: Stair, id = this.id): [number, number] {
    const up = this.next(1, id), dn = this.next(-1, id), y = levelY(id); return [up ? levelY(up) - y : 0, dn && !(s.from === id) ? y - levelY(dn) : 0];
  }
  /** the floor under a point of your level */
  floorAt(x: number, z: number) { return this.shaftAt(x, z) ?? (this.id === 'R' && this.open ? this.open(x, z) : this.cur?.y ?? 0); }
  /** in the lift or a stair: the floor there; null anywhere else */
  private shaftAt(x: number, z: number): number | null {
    const y = this.cur?.y ?? 0; if (inCab(x, z, 0.02)) return this.lift.y;
    for (const w of this.stairs) if (inStair(w.stair, x, z) && (w.stair === STAIR_A || this.id !== 'L')) { const [up, dn] = this.flights(w.stair); return stairY(w.stair, z, y, up, dn, onHalfLanding(w.stair, z) ? w.side : sideOf(w.stair, x)); }
    return null;
  }
  private refresh(w: House['walls'][number]) { w.set.rebuild(); w.grid.computeFree(w.set, true); }
  /** open and close what your storey has: the flights that exist, the lift's landing door */
  private arrange() {
    const c = this.cur, w = c && this.walls.find((k) => k.grid === c.grid); if (!w) return;
    const set = (o: Collider, on: boolean) => { if (o.on === on) return false; o.on = on; return true; };
    let ch = set(w.lift, !(this.lift.at === c!.id && this.lift.mode !== 'moving' && this.lift.open > 0.85));
    for (const [s, k] of [[STAIR_A, w.a], [STAIR_B, w.b]] as [Stair, StairWalls | null][]) if (k) { const [up, dn] = this.flights(s); ch = set(k.up, !up) || ch; ch = set(k.down, !dn) || ch; }
    // the glass doors lock behind somebody who is well inside them, never on you
    if (c!.id === 'R' && this.glass) [STAIR_A, STAIR_B].forEach((s, i) => { const { x, z } = this.you, g = this.glass![i], shut = this.why !== null || !(c!.ready?.() ?? true); if (!shut || !inStair(s, x, z)) ch = set(g, false) || ch; else if (stairIn(s, z) > 0.5) ch = set(g, true) || ch; });
    if (ch) this.refresh(w);
  }
  private goLevel(id: LevelId) {
    const from = this.id, to = id === 'street' ? null : this.levels.get(id)!; this.cur?.leave(id); this.cur = to; this.under = this.told = false; const p = this.you.path;
    if (to) { if (id === 'R') this.ask(); this.arrange(); this.you.level(to.set, to.grid, to.camera); to.enter(from); } else this.you.level(null, null, null);
    this.you.path = p; this.onLevel(id, from);
  }
  /** straight back to the street (the page is about to put you somewhere on it) */
  toStreet() { this.errand = null; this.guiding = null; this.beyond = null; if (this.cur) this.goLevel('street'); }
  /** (the tests, and a link) stand on a storey by the lift */
  put(id: LevelId, x?: number, z?: number) {
    this.lift.at = id; this.lift.y = levelY(id); this.lift.mode = 'idle'; this.lift.open = 0; this.lift.to = null; if (this.id !== id) this.goLevel(id); else this.arrange();
    this.you.path = null; this.you.x = x ?? -4.6; this.you.z = z ?? -99.1; for (const w of this.stairs) w.side = sideOf(w.stair, this.you.x); this.you.y = this.floorAt(this.you.x, this.you.z);
  }
  get riding() { return !!this.cur && this.lift.mode === 'moving' && inCab(this.you.x, this.you.z, 0.15); }
  get inLift() { return !!this.cur && inCab(this.you.x, this.you.z, 0.1); }
  /** the stair you are in, or close enough to its door to take */
  get stairHere(): StairWalk | null {
    if (!this.cur) return null; const { x, z } = this.you;
    for (const w of this.stairs) { if (w.stair === STAIR_B && this.id === 'L') continue; const [dx, dz] = stairAt(w.stair, 0, -0.6); if (inStair(w.stair, x, z) || NEAR(x, z, dx, dz) < 1.5) return w; } return null;
  }

  /** once a fixed step, after yours. `held`: your own thumb is on the stick */
  step(held: boolean) {
    const { you } = this, x = you.x, z = you.z, c = this.cur;
    if (held) { this.errand = null; this.beyond = null; } if (this.guiding && you.path !== this.guiding) this.guiding = null;
    // the front doors slide as you come up to them, from either side
    const by = this.ready && !this.barred && (!c || c.id === 'L') && x > FRONT.x0 - 1.4 && x < FRONT.x1 + 1.4 && Math.abs(z + 91) < 3.2, was = this.front; this.front = Math.max(0, Math.min(1, this.front + (by ? 1 : -1) * STEP / 0.55));
    if ((by && was === 0) || (!by && was === 1)) this.onFront(by);
    if (!c) { if (this.ready && x > FRONT.x0 && x < FRONT.x1 && z < -91.6 && z > -94) { this.goLevel('L'); if (this.beyond) { const b = this.beyond; this.beyond = null; you.goTo(b[0], b[1]); } } return; }
    if (c.id === 'L' && z > -90.9) { this.goLevel('street'); if (this.errand === 'car') { this.errand = null; this.onCar(); } return; }
    // the stairs: which half you are on, and stepping over the line on a half landing changes the storey
    for (const w of this.stairs) {
      if (w.stair === STAIR_B && c.id === 'L') continue; if (!inStair(w.stair, x, z)) { w.side = sideOf(w.stair, x); continue; }
      const d = w.step(x, z); if (d) { const to = this.next(d); if (to) { this.goLevel(to); break; } }
    }
    const id = this.id, L = this.lift, within = inCab(x, z, -0.05), atDoor = NEAR(x, z, -4.6, -98.7), doorway = x > LIFT.dx0 - 0.3 && x < LIFT.dx1 + 0.3 && z > -98.35 && z < -97.5;
    // the lift comes when you walk up to it, waits while you are in it, and shuts behind you
    if (!within && atDoor < 1.7 && L.mode === 'idle') { this.stayed = 0; if (L.at !== id || L.open < 1) L.send(id); }
    else if (!within && L.mode === 'idle' && L.open > 0) { this.stayed += STEP; if (this.stayed > (L.at === id && atDoor < 4 ? LIFT.dwell : 0.5)) { this.stayed = 0; L.shut(); } } else this.stayed = 0;
    const off = L.step(STEP, L.at === id && doorway, L.to !== null && !(this.levels.get(L.to)?.ready?.() ?? true)); if (off && within) this.goLevel(off);
    const T = this.trip; if (T && !T.open) { T.s += STEP; T.open = L.at === T.to && L.mode !== 'moving' && L.open === 1; }
    if (++this.asked > 60) this.ask();
    this.arrange();
    // on the roof, the heads of the lift and the stairs are rooms and the deck is not
    if (this.id === 'R') { const deep = (s: Stair) => inStair(s, x, z) && stairIn(s, z) > 0.15, u = inCab(x, z, 0.1) || deep(STAIR_A) || deep(STAIR_B); if (u !== this.under) { this.under = u; you.level(this.cur!.set, this.cur!.grid, u ? UNDER : this.cur!.camera); } }
    if (this.riding || (this.inLift && L.at === this.id)) you.y = L.y;
    // the stair doors
    const locked = this.locked;
    const door = (s: Stair, k: number) => {
      const [dx, dz] = stairAt(s, 0, 0); let n = NEAR(x, z, dx, dz) < (stairIn(s, z) > 0 ? 1.75 : 1.9);
      if (n && locked && inStair(s, x, z)) { n = false; if (!this.told && stairIn(s, z) < 1.1 && this.why) { this.told = true; this.onShut(this.why); } }
      if (n && k === 0) this.onStairDoor(); return Math.max(0, Math.min(1, k + (n ? 1 : -1) * STEP / 0.4));
    };
    this.doorA = door(STAIR_A, this.doorA); this.doorB = this.id === 'L' ? 0 : door(STAIR_B, this.doorB);
    if (this.errand) this.run();
  }
  /** back to the car: the lift down, the doors, the pavement; then the page walks you the rest */
  private run() {
    const { you, lift: L } = this; if (you.path || you.seat) return;
    if (this.locked) { if (this.climb(-1)) this.errand = 'car'; return; }
    if (this.id === 'L' && !(this.inLift && L.open < 1)) this.guide(you.goTo(-20, -89.6));
    else if (this.inLift) { if (L.mode === 'idle' && L.at !== 'L') L.send('L'); }
    else if (L.at === this.id && L.open >= 1) this.guide(you.goTo(-4.6, -96.7)); else if (NEAR(you.x, you.z, -4.6, -99.1) > 0.5) this.guide(you.goTo(-4.6, -99.1));
  }
  private guide(p: P2[] | null) { this.guiding = this.you.path; return p; }
  toCar() { if (!this.cur) return false; if (this.you.seat) this.you.stand(true); this.errand = 'car'; this.you.path = null; return true; }
  /** press a storey in the cab */
  press(id: LevelId) { const l = this.levels.get(id); return !!l && (id === 'R' ? this.ask() : l.open()) === null && this.inLift && this.lift.mode !== 'moving' && id !== this.id && this.lift.send(id) ? !!(this.trip = { to: id, s: 0, open: false }) : false; }
  /** the last ride: seconds of fixed steps from the button to doors wide open, any wait for the deck included */
  trip: { to: LevelId; s: number; open: boolean } | null = null;
  /** walk up (1) or down (-1) a storey by the stair you are at */
  climb(d: 1 | -1): P2[] | null {
    const w = this.stairHere; if (!w || !this.cur) return null; const s = w.stair, { x, z } = this.you, inside = inStair(s, x, z), deep = inside && stairIn(s, z) > s.entry - 0.1, side = w.side; const P = (a: number, e: number) => stairAt(s, a, e), low = 0.62, far = s.entry + s.run + 0.65, out = P(0, -0.7);
    let pts: P2[];
    if (deep && side !== d) pts = [P(side < 0 ? 1.2 : -1.2, low), P(0, low), out];            // already part of the way the other way: come back
    else { const [up, dn] = this.flights(s); if (!(d > 0 ? up : dn)) return null; const a = d > 0 ? -1.2 : 1.2; pts = [...(inside ? [] : [P(0, -0.3), P(0, low)]), ...(deep ? [] : [P(a, low)]), P(a, far), P(-a, far), P(-a, low), P(0, low), out]; }
    if ((d > 0 && deep && side !== d ? this.id : d > 0 ? this.next(1) : null) === 'R' && this.ask() !== null) pts.pop();   // (its glass door stays shut)
    const path: P2[] = [[x, z], ...pts]; this.errand = null; this.you.follow(path); this.guiding = this.you.path; return path;
  }
  /** a tap that lands inside while you are still on the street: to the doors, then on to it */
  enterFor(x: number, z: number) { const p = this.you.goTo(-20, -92.4); this.beyond = p ? [x, z] : null; return p; }
}
