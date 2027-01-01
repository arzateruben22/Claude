import { FreewayReturn, transferReturn } from '../world/FreewayReturn';
// Traffic on every freeway carriageway near you, both directions, and on the freeways crossing overhead. Each car
// keeps its lane and a safe gap (the Intelligent Driver Model), signals before it changes lanes and only moves
// when the gap is there (you included, judged by how fast you're closing), gets out of your way now and then,
// and follows its freeway into the next one where it ends in a Y. Cars appear and disappear beyond the haze.
// Deterministic: the same seed and the same driving give the same traffic.

import * as THREE from 'three';
import { Path, ORIGIN, LANE_W } from '../world/Path';
import type { Network } from '../world/Network';
import { buildClasses, lorryWheelGeometry, wheelGeometry, CarClass, PAINTS } from './carModels';
import * as M from '../../preview/car-mats';
import { clamp, rng, smoothstep } from '../util';
import { sweptContact } from './contact';
import { IDM } from './limits';
import { MOST, STEPS, Tracks, WAVE, across, dice, leaned, raised, meets, moment, newToss, pace, turned, wide, type Toss } from './toss';
import { CHASE } from '../pursuit/table';
import { HeroCars, HERO_REACH, panelShade } from './hero';
import { TRAFFIC_SPECS } from '../../preview/traffic';
import type { HeroKind } from './heroBody';
import { driverGeometry } from './driver';
import { lampShade, roadShade, wheelShade } from './shade';

export interface TrafficCar {
  /** made in the distance and still coming up to its size, and the picture's time when it was first drawn (render() only) */
  fresh?: boolean; born?: number;
  cls: number; path: Path; s: number; d: number; v: number; v0: number;
  lane: number; from: number; to: number; t: number;   // t: lane change progress, -1 when settled
  sig: number; sigT: number; acc: number; ps: number; pd: number; spin: number;
  decide: number; hitT: number; stopT: number; color: THREE.Color; side: number; touched: number; id: number;
  bold: boolean;                                       // an aggressive driver (Expert traffic)
  // Pursuit's patrol cars (owner, 2026-11-29: "chased by the cops until you crash"): our own Coast Patrol, never a real
  // agency. A cop follows you onto any road you take, closes from behind, boxes you in from the next lane and now and
  // then noses into your bumper (ram: seconds of it left; ramT: seconds to the next try)
  cop?: boolean; ram?: number; ramT?: number; blockFor?: number;   // rolling roadblock, seconds left
  // (Pursuit, crazier, 2026-12-21: src/game/pursuit/) a unit under orders drives at `v` toward the offset `d`, sideways at
  // `lat` m/s at most, in place of the chase below; `leanBy`: how far a car stands out of its lane while the jets go over
  // (Traffic.part); `fast`: the fast car that uses the far left lane now and then, and keeps it
  // `wait`: a unit of the tail that hangs back while another has its turn beside you (Squad.ts)
  // `aim`: the offset a unit makes for to keep off its own spike strip (undefined: none ahead of it); `dodge`, `dodgeV`: how far
  // out of its lane that has it, and its speed sideways
  // `back`: m/s a unit rolls back at, out of one it stands inside of (under 0: forward, `on`: that one has no room behind it)
  back?: number; on?: boolean;
  aim?: number; dodge?: number; dodgeV?: number; held?: boolean;   // (held: somebody ahead is still beside its way there)
  order?: UnitOrder | null; leanBy?: number; fast?: boolean; wait?: boolean;
  // Cops & Robbers: the patrol car while it holds the bag (it is the Robber): its light bar dark
  lightsOff?: boolean;
  // held against your bumper by your own pedal, seconds (Traffic.shove); and out of its lane since it was shoved or gave
  // way: it drifts back as it drives on
  pin?: number; pinTo?: number; pinT?: number; pinV?: number; off?: boolean;   // (pinTo: the side of its road it goes to, 0 until it gives; pinV: how fast it goes there, m/s; pinT: seconds since you last touched)
  roll?: number;                                       // ... unless it comes at you, the wrong way: m/s of it
  parked?: boolean;                                    // (Unstoppable Heat) police standing across a lane (pursuit/Parked.ts): it never moves
  tossed?: Toss; sweepN?: number;                      // (its record, used again; not asked again before then)
  toss?: Toss | null;                                  // thrown aside by Clear Path (toss.ts): its way is written, nobody drives it
  x: number; z: number; y: number; h: number;          // world pose, refreshed every step
}
/** a spike strip, as the traffic knows it: across the lanes of `mask`, and the shoulders */
type Spikes = { live: boolean; path: Path | null; s: number; mask: number; left: boolean; right: boolean };
// (the units' way round one: s before it they start, m of air beside it, what going by on a shoulder counts for in m, m/s and m/s2 sideways, m/s2 its brakes)
const DODGE = { most: 18, brake: 12, see: 4, room: 0.3, shoulder: 4, lat: 6, push: 14 };
export interface UnitOrder { v: number; d: number; lat: number }
/** which of the traffic's bodies each kind of unit wears (buildClasses' order): the patrol car, the heavy SUV, the armoured truck */
export const UNIT_CLASS = { patrol: 0, suv: 1, truck: 5 } as const;
export type UnitKind = keyof typeof UNIT_CLASS;
const UNIT_PAINT = [0x14171c, 0x101318, 0x101318, 0x101318, 0x101318, 0x1b2026, 0x101318];
export interface PlayerView {
  path: Path; s: number; d: number; v: number; vd: number; rel: number; len: number; wid: number;
  x: number; z: number; y: number; psi: number; wx: number; wz: number;
  px: number; pz: number; ppsi: number;                  // the pose at the start of the step (the swept contact)
  altitude: number;                                      // height above the road (a hop)
}
export interface Contact { car: TrafficCar; speed: number; nx: number; nz: number; depth: number }
export interface PassEvent { car: TrafficCar; clean: boolean; close: boolean; gap: number; rel: number }
// `speed`: a multiplier on every car's cruising speed (Extreme's faster traffic; 1 when absent)
export interface TrafficLevel { perKmLane: number; bold: number; speed?: number }
// how hard the patrol cars chase (Game sets it from Pursuit's heat): `close`, m/s over your speed while they catch up;
// `top`, their own top speed (m/s); `ramEvery`, seconds between a cop's bumper taps
// (Pursuit, crazier) `hang`: m the tail hangs back, no box and no tap, in a breath between waves (0: none); `cap`: the
// units' own top speed (m/s; 0: none, they always have the pace to close), which only Heat 5 sets: faster and they lose you
// `tapFrom`: a bumper tap starts from this far back at least (m; 0: from beside you too);
// `mul`: how much of `close` they use now (the searchlight's doing: quicker inside it, slower while it is lost)
// (the drops) `ease`: m/s slower than you they drive while the Autopilot has your car (0: they chase)
export interface CopTuning { close: number; top: number; ramEvery: number; hang?: number; cap?: number; mul?: number; tapFrom?: number; see?: number; look?: number; ease?: number }
const COP_CLEAR = 30;                 // m/s: the slowest one ahead of you drives meanwhile
const WAIT_M = 36;                   // m: how far back a unit waits for its turn beside you
// a patrol car's hardest pull, x IDM.accel: 8.0 m/s² (x 5) on your tail, as it always was, and up to 13.3 (x 8.3) once it
// has dropped back 30 to 60 m and is not yet faster than you. The player's cars got 1.6 times their pull on 2026-12-21.
// Measured (tests/pursuit-bench.mjs --runs=0): a unit 45 m behind a flat-out run from 60 to 150 mph drops to 46 m back at
// most behind the Folata, 51 m the Rossini GT, 54 m the Vela E and 57 m the Tempesta (heats 1 and 2; 2 m more at Heat 3,
// up to 4 m less at heats 4 and 5): 1 to 5 m more than behind the same cars before (45, 47, 51, 54 m); with the old pull
// everywhere it is 75 m. Only while it is losing ground: when the harder pull also closed the gap, units hit the bench's
// bot at speed and a Heat 5 run lasted 90 s against 137 s before (control/dynamics-2026-12-21/).
const COP_ACCEL = 5, COP_CATCH = 8.3;
// how far ahead a driver in your lane notices you coming up fast and moves over: 140 m, or three seconds of the closing
// speed when that is more (over about 105 mph of it, where only the cars of 2026-12-21 get)
const NOTICE_M = 140, NOTICE_S = 3;
// How far ahead the traffic is made, kept and thinned: one distance for every look (2026-12-22). It came from the picture's draw
// distance before, so Ultra (2,280 m) and Retro Low (855 m) had different cars on the same road, and different overtakes to
// score. At 1,600 m a new car first stands 1,152 m or more away, about a pixel wide in Ultra and past what Retro draws, and
// Retro Low meets as many as it did (tests/traffic-reach.mjs). What is drawn is `drawReach`, the look's own.
export const TRAFFIC_REACH = 1600;
const GROW_S = 1.2;                  // a car made in the distance comes up to its size over this long, on the screen only
const BAR_Z = -0.1;                  // the light bar's place along the patrol car
const COP_PAINT = 0x14171c;          // black (the light bar reads against it)

const A = IDM.accel, B = IDM.comfort;
interface TrafficWindow { path: Path; start: number; end: number; count: number }
const byStation = (a: TrafficCar, b: TrafficCar) => a.s - b.s;

const DRIVERS = 6, DRIVER_M = 34;                     // how many drivers at most of each kind, and how near (m): further off a head is under three pixels
const SWAT = CHASE.swat, NONE: [] = [];
const BACK = 1.6;                                     // m/s: how fast a unit rolls back out of another
const SHOVE = 1.5;                                    // m/s: how fast a held pedal moves a stopped car out of the way
/** out of its own lane (shoved), and in the way in this one */
/** the traffic leaves a parked row's lanes from `out` m and `s` s before it (pursuit/Parked.ts) */
const BLOCK = { out: 60, s: 5 };
const astride = (o: TrafficCar, lane: number) => Math.abs(o.path.laneCenter(lane) - o.d) < 2.7 || (!!o.toss && !o.toss.rest && crosses(o, o.path.laneCenter(lane)));
// (one that Clear Path threw: every lane it still has to cross)
const crosses = (o: TrafficCar, d: number) => d > Math.min(o.d, o.toss!.d1) - 2.7 && d < Math.max(o.d, o.toss!.d1) + 2.7;
/** back to its lane's middle as it drives (never sideways on the spot) */
export function homeward(c: TrafficCar, dt: number, to = c.path.laneCenter(c.lane)) {
  const step = 0.25 * c.v * dt;
  c.d += clamp(to - c.d, -step, step);
  if (Math.abs(to - c.d) < 0.01 && !c.pinTo) { c.d = to; c.off = false; }     // (not while it gives way: one step of that is 9 mm, and this put it back each time)
}
export class Traffic {
  readonly group = new THREE.Group();
  readonly classes: CarClass[] = buildClasses();
  cars: TrafficCar[] = [];
  rampView?: { readonly freewayReach:number; forRender(active: TrafficCar[], eye?:THREE.Camera): TrafficCar[]; heightOffset(c:TrafficCar):number };
  brakeLevel = 3.2;                  // a braking car's tail lamps against its running lamps' 1 (the instance colour; through the bloom on High and Ultra)
  private meshes: { body: THREE.InstancedMesh; glass: THREE.InstancedMesh; tail: THREE.InstancedMesh; head: THREE.InstancedMesh; wheels: THREE.InstancedMesh; blink: THREE.InstancedMesh; trim: THREE.InstancedMesh | null }[] = [];
  /** The interpolated instances used for the current frame, in rebased world coordinates. */
  bodyInstances(k: number) { return this.poses?.[k] ?? this.meshes[k].body; }
  // High and Ultra (hero.ts): the nearest cars wear their detailed bodies and take no place in the meshes above. `poses` then
  // keeps every car's place and paint in the order above, for those who read them (the shadows, the reflections). Looks only.
  hero: HeroCars | null = null;
  private poses: THREE.InstancedMesh[] | null = null;
  private heroIds = new Set<number>(); private heroWas = new Set<number>();
  private readonly drawn: number[] = [];
  private readonly beat = { red: 0, blue: 0 };
  private readonly heroS = { brake: 0, left: 0, right: 0, cop: false, red: 0, blue: 0, seed: 0, blur: 0 };
  private lampM!: THREE.Material; private readonly panels = { value: 0 };
  setHero(on: boolean) {
    if (on === !!this.hero) return;
    this.panels.value = on ? 1 : 0;
    if (!on) { this.hero!.dispose(); this.hero = null; for (const p of this.poses!) p.dispose(); this.poses = null; this.heroWas.clear(); return; }
    this.hero = new HeroCars(this.lampM); this.group.add(this.hero.group);
    this.poses = this.meshes.map(({ body }) => { const n = body.instanceMatrix.count, p = new THREE.InstancedMesh(body.geometry, body.material, n); p.count = 0; p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); return p; });
  }
  probeMaterials(out: Set<THREE.Material>) {
    // All classes share the paint and glass.
    for (const m of [this.meshes[0].body.material, this.meshes[0].glass.material, this.hero?.mat ?? []]) if (!Array.isArray(m)) out.add(m);
  }
  // The capacity of each class includes all possible cars. Only a prefix
  // of each attribute changes. Keep the range records even after three
  // clears its upload list, including across frames with no cars in a class.
  private readonly uploads: { mesh: THREE.InstancedMesh; attr: THREE.BufferAttribute; range: { start: number; count: number } }[] = [];
  private readonly counts = new Uint32Array(this.classes.length);
  private readonly queues = new WeakMap<Path, TrafficCar[]>();
  private readonly active: TrafficCar[][] = [];
  private readonly options: number[] = [];
  private r = rng(91);
  private nextId = 1;
  level: TrafficLevel = { perKmLane: 5, bold: 0 };
  scale = 1;                                           // a temporary thinning (the Clear Path ability)
  share = 1;                                           // Pursuit: people leave the road as the heat climbs (CHASE.thin), on top of scale
  heatPace = 1;                                        // Pursuit's Heat 4 and 5 traffic speed (Game.HEAT4_TRAFFIC, HEAT5_TRAFFIC), on top of pace; patrol cars (rolling blocks too) keep their own
  pace = 1;                                            // how fast everyone drives (slower in rain and fog)
  viewAhead = TRAFFIC_REACH;                           // never a look's or a step-down's: it decides which cars there are
  drawReach = Infinity;                                // metres: cars past it are driven, not drawn (Game: the look's far end)
  cop: CopTuning = { close: 8, top: 70, ramEvery: 12 };
  // (Pursuit, crazier) the lane kept clear for you past a roadblock: on `keep.path` nobody else moves into `keep.lane`
  // between keep.a and keep.b, and those in it hurry on (path null: none)
  still = 0;                                           // (Pursuit, crazier) nobody starts to move over in front of you when you are this close (s) to them; 0 off
  private frozen(c: TrafficCar, player: PlayerView) { const ds = c.s - player.s; return ds > 0 && ds < 10 + this.still * Math.max(0, player.v - c.v); }
  readonly keep: { path: Path | null; lane: number; a: number; b: number } = { path: null, lane: 0, a: 0, b: 0 };
  // (Pursuit) the SWAT walls on the road (pursuit/Wall.ts): from well before one to just past it nobody drives in the far left lane,
  // the police neither. `shut`: m from `s` to the wall that shuts it there for one doing `v` (0 beside it), -1 where the lane is
  // open; `more`: looked for from so much further off (nobody moves into a lane he would have to leave again)
  walls: readonly { live: boolean; path: Path | null; s: number }[] = NONE;
  blocks: readonly { live: boolean; path: Path | null; s: number; mask: number }[] = NONE;
  private shut(p: Path, s: number, v: number, more = 0, lane = 0) {
    let near = -1;
    // (Unstoppable Heat) and the rows of parked police, whichever lanes they stand in
    for (const k of this.blocks) if (k.live && k.path === p && k.mask & (1 << lane)) { const m = k.s - s; if (m < BLOCK.out + BLOCK.s * v + more && m > -14 && (near < 0 || m < near)) near = Math.max(0, m); }
    if (near >= 0 || lane) return near;
    for (const w of this.walls) if (w.live && w.path === p) { const m = w.s - s; if (m < Math.max(SWAT.out, SWAT.outS * v) + more && m > -SWAT.long - 12) return Math.max(0, m); }
    return -1;
  }
  // (Unstoppable Heat) police coming the wrong way: back down the road, and to a stop before anybody still in their way
  private wrongWay(c: TrafficCar, cl: CarClass, list: TrafficCar[], i: number, dt: number) {
    const H = CHASE.six.charge;
    for (let j = i - 1; j >= 0 && c.s - list[j].s < H.room; j--) { const o = list[j]; if (!o.cop && Math.abs(o.d - c.d) < (this.classes[o.cls].wid + cl.wid) / 2 + 0.5) { c.roll = Math.max(0, c.roll! - H.g * dt); break; } }
    c.s -= c.roll! * dt; c.spin += c.roll! * dt / cl.wheelR;
  }
  // (Pursuit) the spike strips on the road (pursuit/Strips.ts). The units on your tail know where their own lie: each makes for the
  // nearest gap wide enough for it, one behind the other where there is only one, and spreads out again past it. Only
  // those behind you do: one in front keeps its place, so none of them closes the lane left open for you
  strips: readonly Spikes[] = NONE;
  private toStrip = 0;                                 // m from the last one asked for to its strip
  /** (`first`: on a street, the first lane of its own direction; it stays in those, off the kerb)
   * where a unit doing `v` at `d` must be to pass the next strip clear of it; undefined: no strip near, or none in its way */
  private gapFor(c: TrafficCar, p: Path, wid: number, len: number, first = -1): number | undefined {
    let k: Spikes | null = null, near = DODGE.see * c.v + 12;
    for (const x of this.strips) if (x.live && x.path === p) { const m = x.s - c.s; if (m > -len / 2 - 1 && m < near) { near = m; k = x; } }
    this.toStrip = near; if (!k) return undefined;
    let best: number | undefined, cost = 1e9, from = NaN, lanes = false;
    for (let i = -1; i <= p.lanes + 1; i++) {
      const edge = i < 0 ? p.paveL : i > p.lanes ? p.paveR : p.edgeL + i * p.laneWidth;
      const open = i < first ? false : i < 0 ? !k.left : i > p.lanes ? false : i === p.lanes ? first < 0 && !k.right : !(k.mask & (1 << i));
      if (open) { if (from !== from) { from = edge; lanes = false; } if (i >= 0 && i < p.lanes) lanes = true; continue; }
      if (from === from) {
        const half = wid / 2 + DODGE.room, a = from + half, b = edge - half;
        if (a <= b) { const d = clamp(c.d, a, b), m = Math.abs(d - c.d) + (lanes ? 0 : DODGE.shoulder); if (m < cost) { cost = m; best = d; } }
      }
      from = NaN;
    }
    return best;
  }
  /** (Anaheim's streets, where LocalTraffic.ts drives everybody) after its step: a unit behind you makes for the open lane beside a
   * strip, and back into its own once past it */
  aroundStrips(dt: number, player: PlayerView, first: number) {
    for (const c of this.copList) {
      const p = c.path;
      const here = p === player.path;
      if (c.order || c.off) { c.dodge = 0; continue; }
      const cl = this.classes[c.cls], home = p.laneCenter(c.lane), was = c.dodge ?? 0;
      if (was && Math.abs(c.d - home - was) > 0.05) { c.dodge = 0; continue; }      // (round a corner meanwhile)
      // (one that gets ahead of you, or whose road you left, half way there makes for no gap any more: it finishes going back into its lane)
      const aim = this.strips.length && here && c.s <= player.s ? this.gapFor(c, p, cl.wid, cl.len, first) : undefined; if (aim === undefined && !was) continue;
      let step = clamp((aim ?? home) - c.d, -3 * dt, 3 * dt); if (!step) continue;
      const to = p.at(Math.min(c.s, p.len), c.d + Math.sign(step) * 1.5, AT);
      for (const o of this.cars) if (o !== c && Math.hypot(o.x - to.x, o.z - to.z) < 5.5 && Math.hypot(o.x - to.x, o.z - to.z) < Math.hypot(o.x - c.x, o.z - c.z)) { step = 0; break; }
      // (nor into you, level with it)
      const y = c.d + Math.sign(step) * 1.5;
      if (step && here && Math.abs(player.s - c.s) < (player.len + cl.len) / 2 + 4 && Math.abs(player.d - y) < (player.wid + cl.wid) / 2 + 0.6 && Math.abs(player.d - y) < Math.abs(player.d - c.d)) step = 0;
      if (!step) continue;
      c.d += step; c.dodge = c.d - home; if (Math.abs(c.dodge) < 1e-3) c.dodge = 0;
      const at = p.at(Math.min(c.s, p.len), c.d, AT); c.x = at.x; c.z = at.z; c.y = at.y; c.h = at.h - Math.atan2(step / dt, Math.max(c.v, 6));
    }
  }
  /** the lanes a unit that joins at `s` doing `v` had better not join in: a strip lies across them before it could be out of them */
  barred(p: Path, s: number, v: number) { let m = 0; for (const x of this.strips) if (x.live && x.path === p && x.s > s - 6 && x.s - s < 3 * v) m |= x.mask; return m; }
  /** a unit out of its lane round a strip that is really over `d`, or on its way there: its lane's number does not say so */
  private stepped(o: TrafficCar, d: number, wid: number) {
    if (o.aim === undefined && !o.dodge) return false;
    const w = (this.classes[o.cls].wid + wid) / 2 + 0.2;
    return Math.abs(o.d - d) < w || (o.aim !== undefined && Math.abs(o.aim - d) < w);
  }
  /** one step sideways toward its gap (or back into a lane), never into anybody beside it */
  private sidestep(c: TrafficCar, list: TrafficCar[], player: PlayerView, playerHere: boolean, was: number, dt: number) {
    const cl = this.classes[c.cls], home = c.d, goal = c.aim ?? home, way = goal - was;
    const lat = Math.min(DODGE.lat, c.v * 0.75); let v = clamp(way * 2.4, -lat, lat); c.held = false;
    if (Math.abs(way) > 0.05) {
      const to = was + Math.sign(way) * Math.min(Math.abs(way), 1.2);
      for (const o of list) if (o !== c && Math.abs(o.s - c.s) < (this.classes[o.cls].len + cl.len) / 2 + (o.cop && o.s < c.s ? 0.6 + Math.max(0, o.v - c.v) ** 2 / (2 * DODGE.brake) : 1.5 + (!o.cop || o.v >= c.v ? 0 : o.acc < -6 ? (c.v * c.v - o.v * o.v) / (2 * DODGE.most) : (c.v - o.v) ** 2 / (2 * DODGE.brake)))) {
        const w = (this.classes[o.cls].wid + cl.wid) / 2 + 0.2;
        if (Math.abs(o.d - to) < w && Math.abs(o.d - to) < Math.abs(o.d - was)) { v = 0; if (o.s >= c.s) c.held = true; }
      }
      if (playerHere && Math.abs(player.s - c.s) < (player.len + cl.len) / 2 + 4 && Math.abs(player.d - to) < (player.wid + cl.wid) / 2 + 0.6 && Math.abs(player.d - to) < Math.abs(player.d - was)) { v = 0; c.held = true; }
    }
    c.dodgeV = v === 0 ? 0 : (c.dodgeV ?? 0) + clamp(v - (c.dodgeV ?? 0), -DODGE.push * dt, DODGE.push * dt);
    c.dodgeV = clamp(c.dodgeV, -lat, lat);
    c.d = was + c.dodgeV * dt; c.dodge = c.d - home;
    if (c.aim === undefined) {
      if (Math.abs(c.dodge) < 0.03) { c.d = home; c.dodge = c.dodgeV = 0; return; }
      // past it: the lane it is over is its own now, and the chase takes it from there
      const at = c.path.laneOf(c.d); if (at !== c.lane && c.t < 0) { c.lane = c.from = c.to = at; }
    }
  }
  /** nothing to pick up lies in the far left lane there */
  bare(p: Path, s: number) { const [a, b] = SWAT.items; for (const w of this.walls) if (w.live && w.path === p && s > w.s - a && s < w.s + SWAT.long + b) return true; return false; }
  // the jets' low pass: the traffic on your road keeps to its shoulders for this long (s), at `partSlow` of its speed
  private partT = 0; private partPath: Path | null = null; private partSlow = 1; private partTo = 0;
  // who drives the patrol cars near you, where the windows are opaque (driver.ts): the sedan's and the SUV's, a draw call each, only while one is near
  private drivers: THREE.InstancedMesh[] = [];
  /** triangles of them in the last frame: the ground show leaves room for these (ground.ts, LOW_SOLID) */
  driverTris = 0;
  private bars: { red: THREE.InstancedMesh; blue: THREE.InstancedMesh; foot: THREE.InstancedMesh; core: THREE.InstancedMesh };
  barY = 0;   // the light bar's foot above the road (the patrol car's measured roof; the suite reads it)
  private readonly barYs: number[] = [];   // and each class's own (the SUV's and the armoured truck's roofs)
  // how dark it is, for the lamps' glow (0 by day: no glow drawn; 1 at night)
  private lampNight = { value: 0 };
  private lampReal = { value: 1 };       // (0 on Retro: its lamps are its own)
  setNight(k: number, retro = false) { this.lampNight.value = smoothstep(0.3, 0.8, k); this.lampReal.value = retro ? 0 : 1; }

  constructor(private net: Network, capacity = 320) {
    const wheel = wheelGeometry(), lorryWheel = lorryWheelGeometry();
    const blinkGeo = new THREE.BoxGeometry(0.12, 0.08, 0.04);
    // the preview's clearcoat paint with flake; the instance colour gives each car its own paint
    const bodyM = roadShade(M.paint(0xffffff, 'phone', [], { key: 'traffic-road', flake: 0.2 }), { body: true });
    const trimM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
    // the box truck's and the semi's big flat panels: painted sheet, semi-gloss, no clearcoat. The car paint mirrored
    // the low-resolution reflection probe across a 7 m flat side as blocky, speckled patches on Ultra (owner, 2026-12-15:
    // "the speckled blue stripe pattern on the truck's side"); curved car bodies hide that, flat boxes don't
    // Fully rough, so they take only the reflection probe's most blurred level: Ultra's probe is a low-resolution cube
    // updated a face at a time, and any sharper reading of it showed on a flat 3 x 7 m panel as blocky patches that
    // changed frame to frame. (Off altogether the white boxes went dark grey: the probe is much of their light.)
    const panelM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.7 });
    const panelTrimM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.7 });
    const glassM = roadShade(new THREE.MeshStandardMaterial({ color: 0x0c1016, metalness: 0.85, roughness: 0.06, envMapIntensity: 1.4 }), { glass: true });
    // The lamps (carModels lights()): lenses with alpha 1, their night glow with alpha 0. Blended as source +
    // destination x (1 - alpha): a lens covers what is behind it, a glow adds to it. The glow's colour is scaled by the
    // dark (uLampNight, setNight below) and its triangles are folded off the screen by day, so by day it costs nothing
    // to fill. No depth written: a glow hides nothing.
    const lightM = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    lightM.onBeforeCompile = (sh) => {
      sh.uniforms.uLampNight = this.lampNight;
      lampShade(sh, this.lampReal);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLampNight;')
        .replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= mix( uLampNight, 1.0, color.a );')
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tif ( color.a < 0.5 && uLampNight < 0.01 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );');
    };
    lightM.customProgramCacheKey = () => 'traffic-lamps';
    this.lampM = lightM;
    // (the headlamps their own copy: the tail lights carry an instance colour and the heads don't, so one material
    // shared by both had three look its program up again at every draw, 12 a frame with the seven classes)
    const headM = lightM.clone(); headM.onBeforeCompile = lightM.onBeforeCompile; headM.customProgramCacheKey = lightM.customProgramCacheKey;
    const wheelM = wheelShade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 }));
    const blinkM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.1, 0.1), toneMapped: false });
    const B = TRAFFIC_SPECS.boxTruck, R = TRAFFIC_SPECS.semi.rig!, panels = {
      truck: [B.box![0], B.box![1], B.sill + 0.15, B.roof] as const, semi: [R.trailer[0], R.trailer[1], R.trailerY[0], R.trailerY[1]] as const };
    const flat = (id: string, m: THREE.MeshStandardMaterial) => panelShade(id === 'truck' ? m.clone() : m, this.panels, new THREE.Vector4(...panels[id as 'truck' | 'semi']));
    for (const c of this.classes) {
      const cap = c.id === 'semi' || c.id === 'truck' ? Math.ceil(capacity / 3) : capacity;
      const mk = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true) => {
        const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); return im;
      };
      const body = mk(c.body, c.id === 'truck' || c.id === 'semi' ? flat(c.id, panelM) : bodyM, cap); body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      const tail = mk(c.tail, lightM, cap, false); tail.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      this.meshes.push({ body, glass: mk(c.glass, glassM, cap), tail, head: mk(c.head, headM, cap, false), wheels: mk(c.id === 'truck' ? lorryWheel : wheel, wheelM, cap * c.wheels.length), blink: mk(blinkGeo, blinkM, cap * 2, false), trim: c.trim ? mk(c.trim, c.id === 'truck' || c.id === 'semi' ? flat(c.id, panelTrimM) : trimM, cap) : null });
      // (into the sun's map: only the cars whose shadow it can hold; an instance count of the pass's own, put back after)
      const set = this.meshes[this.meshes.length - 1], k = this.meshes.length - 1;
      for (const im of [set.body, set.glass, set.wheels, set.trim]) if (im) {
        const each = im === set.wheels ? c.wheels.length : 1; let full = 0;
        im.onBeforeShadow = () => { full = im.count; im.count = Math.min(full, (this.castCount[k] ?? full) * each); };
        im.onAfterShadow = () => { im.count = full; };
      }
    }
    // the patrol cars' light bars: a red and a blue half on the roof, flashing in turn (at most 12 cops). (Owner,
    // 2026-12-07: "make sure the police sirens are adjusted accordingly and don't look like their floating": the bar
    // stood at the class's nominal roof height, above the real roof where the bar is, and the unlit half was not drawn,
    // so one bright block hung in the air. Now the roof is measured from the car's own body under the bar's footprint,
    // and the bar is a whole unit: a dark foot and a dark core always drawn, the lit halves over the core)
    const lens = new THREE.BoxGeometry(0.7, 0.14, 0.42), foot = new THREE.BoxGeometry(1.5, 0.05, 0.5), core = new THREE.BoxGeometry(1.4, 0.12, 0.38);
    lens.translate(0, 0.11, 0); foot.translate(0, 0.025, 0); core.translate(0, 0.1, 0);
    const mkBar = (g: THREE.BufferGeometry, mat: THREE.Material, skip: boolean) => { const im = new THREE.InstancedMesh(g, mat, 12); im.count = 0; if (skip) im.userData.retroSkip = true; /* (Retro's toon pass keeps its pure red and blue) */ im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); return im; };
    const lit = (c: THREE.Color) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), dark = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.35, metalness: 0.4 });
    this.bars = { red: mkBar(lens, lit(new THREE.Color(1, 0.02, 0.02)), true), blue: mkBar(lens, lit(new THREE.Color(0.05, 0.25, 1)), true), foot: mkBar(foot, dark, false), core: mkBar(core, dark, false) };
    // the roof under the bar: the highest point of the patrol car's body and glass within the bar's footprint
    let roof = -1;
    for (const g of [this.classes[0].body, this.classes[0].glass]) {
      const q = g.attributes.position;
      for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 0.6 && Math.abs(q.getZ(i) - BAR_Z) < 0.35 && q.getY(i) > roof) roof = q.getY(i);
    }
    this.barY = (roof > 0 ? roof : this.classes[0].height) - 0.015;
    this.classes.forEach((c, k) => {
      if (!k) { this.barYs.push(this.barY); return; }
      let top = -1;
      for (const g of [c.body, c.glass, c.trim]) {
        const q = g?.attributes.position; if (!q) continue;
        for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 0.6 && Math.abs(q.getZ(i) - BAR_Z) < 0.35 && q.getY(i) > top) top = q.getY(i);
      }
      this.barYs.push((top > 0 ? top : c.height) - 0.015);
    });
    this.drivers = (['patrol', 'suv'] as const).map((k) => {
      const im = new THREE.InstancedMesh(driverGeometry(k), trimM, DRIVERS); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = 'driver-' + k;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); return im;
    });
    this.group.name = 'traffic';
    for (const mesh of this.group.children as THREE.InstancedMesh[]) {
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
        if (attr) this.uploads.push({ mesh, attr, range: { start: 0, count: 0 } });
      }
    }
  }
  // Pursuit's intro (pursuitIntro.ts): a patrol car that is only drawn (never stepped, never in `cars`, so the run's
  // traffic and its random numbers are untouched), the seconds every car is drawn back along its road (`rewind`: the
  // cars on `rewindPath`, the player's carriageway, at `rewindV`, the player's speed, so they hold their places around
  // the player; the others at their own), and the light bars lit steadily (reduced motion: nothing flashes)
  private ghost: TrafficCar | null = null;
  rewind = 0; rewindPath: Path | null = null; rewindV = 0;
  barsSteady = false;
  // (Pursuit's ground show, src/game/pursuit/show/ground.ts) it draws every unit's light bar and gear in place of the plain bars here
  // (`whole`: the unit wears a detailed body, whose bar is its own; `beats`: what a unit's bar shines now)
  dress: { begin(): void; unit(c: TrafficCar, at: THREE.Matrix4, roof: number, barZ: number, steady: boolean, whole?: boolean): void; beats?(id: number, steady: boolean, out: { red: number; blue: number }): void } | null = null;
  // (Pursuit's convoy, src/game/pursuit/show/convoy.ts) the oncoming cars on `path` are drawn, only drawn, moved over out of
  // its `files` left lanes from well before where you are along it (`s`) to behind you: `k` of the way. No rule reads it.
  aside: { path: Path | null; s: number; files: number; k: number } | null = null;
  private moved(p: Path, s: number, d: number) {
    const a = this.aside!, u = a.s - s, n = p.lanes, f = a.files * LANE_W, k = a.k * (1 - smoothstep(430, 680, u)) * smoothstep(-520, -300, u);
    return k > 0 && n > a.files ? d + (p.edgeL + f + Math.max(0, d - p.edgeL) * (n - a.files) / n - d) * k : d;
  }
  setGhost(path: Path | null, s = 0, d = 0, v = 0) {
    if (!path) { this.ghost = null; return; }
    const at = path.at(clamp(s, 0, path.len), d, AT2), g = this.ghost ?? (this.ghost = { cls: 0, path, s, d, v, v0: v, lane: 0, from: 0, to: 0, t: -1, sig: 0, sigT: 0, acc: 0, ps: s, pd: d,
      spin: 0, decide: 9, hitT: 0, stopT: 0, color: new THREE.Color(COP_PAINT), side: 1, touched: -99, id: -1, bold: true, x: 0, z: 0, y: 0, h: 0, cop: true, ram: 0, ramT: 9 });
    g.path = path; g.s = g.ps = s; g.d = g.pd = d; g.v = g.v0 = v; g.x = at.x; g.z = at.z; g.y = at.y; g.h = at.h; g.spin = s / this.classes[0].wheelR;
  }
  get ghostCar() { return this.ghost; }
  // the patrol cars, gathered once a step (no array made per call: Game reads it every step and every HUD frame)
  private copList: TrafficCar[] = [];
  get cops() { return this.copList; }
  private gatherCops() { const l = this.copList; l.length = 0; for (const c of this.cars) if (c.cop) l.push(c); }
  // a patrol car `back` metres behind you on your road, in your lane or the next; false where there's no room (the
  // road starts too close behind, or a car is in the spot)
  // Use the run's traffic seed for spacing as well as lane choice. A
  // replay of a given traffic seed should meet the same patrol.
  spawnCop(player: PlayerView, back = 45 + this.r() * 25, streetLane?: number): boolean {
    const p = player.path, s = player.s - back;
    if (s < 5) return false;
    const pl = p.laneOf(player.d), lane = streetLane ?? clamp(pl + (this.r() < 0.5 ? 0 : this.r() < 0.5 ? -1 : 1), 0, p.lanes - 1);
    return this.addUnit(p, s, lane, Math.max(0, player.v * 0.97), 0);
  }

  // A rolling roadblock uses one of this heat's units. Hold the player's lane at a steady 45 mph, leaving
  // both the other lanes and a full five seconds' sight distance even if traffic ahead brings the unit to a stop.
  // Skip short roads, junctions, occupied spots and pickups. No moving a car that's already in the player's view.
  spawnBlock(player: PlayerView, pickups: readonly { path: Path; s: number }[]) {
    const p = player.path, lane = p.laneOf(player.d);
    if (!p.main || p.lanes < 4 || player.v < 30 || player.d < p.edgeL || player.d > p.edgeR) return false;
    const start = Math.max(185, 5 * player.v), stop = Math.min(this.viewAhead * 0.85, start + 120);
    for (let ahead = start; ahead <= stop; ahead += 40) {
      const s = player.s + ahead;
      if (s + 350 > p.end) return false;
      if (p.out.some(j => j.s > s - 100 && j.s < s + 350) || p.inc.some(j => j.toS > s - 100 && j.toS < s + 350)) continue;
      if (pickups.some(k => k.path === p && k.s > s - 100 && k.s < s + 350)) continue;
      if (this.cars.some(c => c.path === p && Math.abs(c.s - s) < 45 && (c.lane === lane || c.to === lane))) continue;
      if (this.addUnit(p, s, lane, 20, 14)) return true;
    }
    return false;
  }

  /** (Pursuit, crazier) one unit of a kind on `p` at `s` in `lane`: the squad's (src/game/pursuit/Squad.ts); null where the
   * spot is taken. `ahead`: s it counts as a roadblock's unit (nobody behind you takes the last way past it) */
  addKind(kind: UnitKind, p: Path, s: number, lane: number, v: number, ahead = 0): TrafficCar | null {
    return this.addUnit(p, s, lane, v, ahead, UNIT_CLASS[kind]) ? this.cars[this.cars.length - 1] : null;
  }
  /** one patrol car on `p` at `s` in `lane` (Cops & Robbers' re-entry, anywhere on the street graph); false where the
   * spot is taken */
  addPatrol(p: Path, s: number, lane: number, v: number) { return this.addUnit(p, s, lane, v, 0); }
  private addUnit(p: Path, s: number, lane: number, v: number, blockFor: number, cls = 0) {
    const c = this.classes[cls];
    if (lane === 0 && this.shut(p, s, v) >= 0) return false;
    for (const o of this.cars) if (o.path === p && (o.lane === lane || o.to === lane || this.stepped(o, p.laneCenter(lane), c.wid)) && Math.abs(o.s - s) < (c.len + this.classes[o.cls].len) / 2 + 12) return false;
    // (nor so close behind a slower one that it could not brake for it, or in front of a faster one)
    for (const o of this.cars) if (o.cop && o.path === p && (o.s > s ? o.v < v : o.v > v) && (o.lane === lane || o.to === lane || this.stepped(o, p.laneCenter(lane), c.wid)) && Math.abs(o.s - s) - 5 < (o.s > s && o.acc < -6 ? (v * v - o.v * o.v) / (2 * DODGE.most) : (v - o.v) ** 2 / (2 * DODGE.brake)) + 4) return false;
    const at = p.at(s, p.laneCenter(lane)), d = p.laneCenter(lane);
    this.cars.push({ cls, path: p, s, d, v, v0: v, lane, from: lane, to: lane, t: -1, sig: 0, sigT: 0, acc: 0, ps: s, pd: d,
      spin: 0, decide: 0.5, hitT: 0, stopT: 0, color: new THREE.Color(UNIT_PAINT[cls]), side: 1, touched: -99, id: this.nextId++,
      bold: true, x: at.x, z: at.z, y: at.y, h: at.h, back: 0, on: false, cop: true, blockFor, ram: 0, ramT: this.cop.ramEvery * (0.5 + this.r()) });
    this.copList.push(this.cars[this.cars.length - 1]);
    return true;
  }

  reseed(seed: number) { this.r = rng(seed); this.nextId = 1; this.cars = []; this.copList.length = 0; this.win = null; this.settle(); }
  clear() { this.cars = []; this.copList.length = 0; this.settle(); }
  /** nothing kept clear, nobody on the shoulders */
  settle() { this.steady = 0; this.sweepT = 0; this.walls = NONE; this.strips = NONE; this.blocks = NONE; this.keep.path = null; this.still = 0; this.partT = 0; this.partPath = null; this.cop.hang = 0; this.cop.cap = 0; this.cop.mul = 1; }

  // (Pursuit, crazier) the jets' low pass: everyone on this road, from just behind you to `reach` m ahead, makes for the
  // shoulders for `secs`: the outer lanes onto the shoulders, the lanes inside them one lane outward, so the middle of
  // the road opens. They keep their own lane in the rules (nobody has to find it again) and stand `off` it meanwhile.
  part(player: PlayerView, secs: number, slow: number, reach: number) {
    this.partT = secs; this.partPath = player.path; this.partSlow = slow; this.partTo = player.s + reach;
  }
  get parting() { return this.partT > 0; }
  /** it is out of the way of the jets or the Golden Ribbon, or on its way there: no lane change takes it back in */
  private makingRoom(c: TrafficCar, player: PlayerView) { return this.partT > 0 && c.path === this.partPath && c.s > player.s - 60 && c.s < this.partTo; }
  private offFor(c: TrafficCar) {
    const p = c.path, lane = c.lane, n = p.lanes, w = p.laneCenter(1) - p.laneCenter(0) || 3.66;
    if (lane < (n - 1) / 2 && this.shut(p, c.s, c.v) >= 0) return 0;                   // (never into a SWAT wall)
    if (lane === 0) return (p.edgeL + p.paveL) / 2 + 0.05 - p.laneCenter(0);
    if (lane === n - 1) return (p.edgeR + p.paveR) / 2 - p.laneCenter(n - 1);
    return lane < (n - 1) / 2 ? -w : w;
  }
  /** the Autopilot has the wheel (it sets this, every step): a car it reaches within this many s makes no more room for the jets,
   *  so the gap it was given is the gap it finds (one on its way back to its lane goes on). 0 whenever the player drives */
  steady = 0;
  // m short of the player's car at which a leaning car stops moving across, while `steady`
  private steadyFrom(c: TrafficCar, player: PlayerView) { return this.clearOf(c, player) + this.steady * Math.max(0, player.v - c.v); }
  // m between the two middles from which it is clear of you, nose to tail: a long truck's nose swings out as it starts across
  private clearOf(c: TrafficCar, player: PlayerView) { return Math.max(9, (this.classes[c.cls].len + player.len) / 2 + 3); }
  /** where across the road a car that stands out of its lane will be in `t` s (the Autopilot asks): making room for the jets and
   *  coming back after (`leanBy`, `lean` below), or going home from where it was shoved to (`off`, `homeward`) */
  asideIn(c: TrafficCar, player: PlayerView, t: number) {
    if (c.toss) return across(c.toss, c.toss.t + t);
    const mid = c.path.laneCenter(c.lane);
    if (c.off) return c.d + clamp(mid - c.d, -0.25 * c.v * t, 0.25 * c.v * t);
    const open = this.partT > 0 && c.path === this.partPath && c.s > player.s - 60 && c.s < this.partTo ? this.partT : 0;
    let by = c.leanBy ?? 0, out = Math.min(t, open);
    if (this.steady && c.s > player.s - this.clearOf(c, player)) out = Math.min(out, Math.max(0, c.s - player.s - this.steadyFrom(c, player)) / Math.max(1, player.v - c.v));
    if (out > 0) by += clamp(this.offFor(c) - by, -5 * out, 5 * out);
    const back = 2 * Math.max(0, t - open);
    return mid + by - clamp(by, -back, back);
  }
  // a car's place out of its lane this step: out while the jets go over, back after, never back onto you
  private lean(c: TrafficCar, player: PlayerView, dt: number) {
    const out = this.makingRoom(c, player) && c.t < 0;
    const want = out ? this.offFor(c) : 0, off = c.leanBy ?? 0;
    if (want === off) return;
    const step = clamp(want - off, -(out ? 5 : 2) * dt, (out ? 5 : 2) * dt);
    // (never into you: with you beside it, or arriving within the second, it waits where it is)
    if (c.path === player.path) {
      if (out && this.steady && c.s > player.s - this.clearOf(c, player) && c.s - player.s < this.steadyFrom(c, player)) return;
      const ds = Math.abs(player.s - c.s), dd = player.d - (c.d + step);
      if (ds < 9 + Math.max(0, player.v - c.v) && Math.abs(dd) < 2.7 && Math.sign(step) === Math.sign(player.d - c.d)) return;
    }
    c.leanBy = off + step; c.d += step;
  }

  // the fast car that uses the far left lane now and then (Pursuit, crazier): `ahead` m in front, out of sight, at `v` m/s;
  // it keeps its lane until something slower is in it. False where the spot is taken
  spawnFast(p: Path, s: number, v: number) {
    const k = 2, c = this.classes[k];
    if (s > p.end - 200 || this.shut(p, s, v, 300) >= 0) return false;
    for (const o of this.cars) if (o.path === p && (o.lane === 0 || o.to === 0) && Math.abs(o.s - s) < (c.len + this.classes[o.cls].len) / 2 + 40) return false;
    const d = p.laneCenter(0), at = p.at(s, d, AT2);
    this.cars.push({ cls: k, path: p, s, d, v, v0: v, lane: 0, from: 0, to: 0, t: -1, sig: 0, sigT: 0, acc: 0, ps: s, pd: d, spin: 0, decide: 4, hitT: 0, stopT: 0,
      color: new THREE.Color(PAINTS[Math.floor(this.r() * PAINTS.length)]), side: -1, touched: -99, id: this.nextId++, bold: true, fast: true, x: at.x, z: at.z, y: at.y, h: at.h });
    return true;
  }
  private heavy(c: CarClass) { return c.id === 'truck' || c.id === 'semi'; }

  // the freeway carriageways in view, with the stretch of each that's within reach. Kept until the player has moved
  // 20 m (or the reach changed): the search covers the whole view (some 1.7 km square of the network's grid, every
  // path through it projected) and ran at every simulation step, 120 times a second, a few ms a frame and the largest
  // share of the frame's garbage after three's own; the top-up spawns at random inside these stretches, so 20 m of
  // staleness changes nothing it decides
  private win: Map<Path, TrafficWindow> | null = null;
  private winAt = { x: 0, z: 0, r: 0 };
  private windows(px: number, pz: number) {
    const w = this.winAt;
    if (this.win && w.r === this.viewAhead && Math.abs(px - w.x) < 20 && Math.abs(pz - w.z) < 20) return this.win;
    w.x = px; w.z = pz; w.r = this.viewAhead;
    return (this.win = this.search(px, pz));
  }
  private search(px: number, pz: number) {
    const R = this.viewAhead, out = new Map<Path, TrafficWindow>();
    for (const h of this.net.near(px, pz, R)) {
      if (!h.path.main) continue;
      const w = Math.sqrt(Math.max(0, R * R - h.dist * h.dist));
      const a = clamp(h.s - w, 0, h.path.len), b = clamp(h.s + w, 0, h.path.len);
      const cur = out.get(h.path);
      if (cur) { cur.start = Math.min(cur.start, a); cur.end = Math.max(cur.end, b); }
      else out.set(h.path, { path: h.path, start: a, end: b, count: 0 });
    }
    return out;
  }

  fill(player: PlayerView) {
    this.cars = []; this.win = null;
    for (let k = 0; k < 4; k++) this.topUp(player, true);
  }

  private topUp(player: PlayerView, initial: boolean) {
    const per = this.level.perKmLane * this.scale * this.share;
    if (per <= 0) return;
    const windows = this.windows(player.x, player.z);
    for (const w of windows.values()) w.count = 0;
    for (const c of this.cars) { const w = windows.get(c.path); if (w) w.count++; }
    for (const w of windows.values()) {
      const p = w.path, a = w.start, b = w.end;
      const want = Math.round(per * p.lanes * (b - a) / 1000);
      let have = w.count, guard = 0;
      while (have < want && guard++ < (initial ? want * 3 : 3)) {
        const s = a + this.r() * (b - a);
        if (this.spawn(p, s, player, initial)) have++;
      }
    }
  }

  private pickClass(p: Path, lane: number) {
    let t = this.r() * this.classes.reduce((a, c) => a + c.weight, 0);
    for (let i = 0; i < this.classes.length; i++) {
      t -= this.classes[i].weight;
      if (t <= 0) return this.heavy(this.classes[i]) && !p.truckLane(lane) ? 0 : i;
    }
    return 0;
  }

  private spawn(p: Path, s: number, player: PlayerView, initial: boolean) {
    const lane = Math.floor(this.r() * p.lanes);
    if ((lane === 0 || this.blocks.length) && this.shut(p, s, 40, 100, lane) >= 0) return false;
    const at = p.at(s, p.laneCenter(lane));
    const dist = Math.hypot(at.x - player.x, at.z - player.z);
    // never pop in where you'd see it: beyond the haze, or (at the start) anywhere but right in front of you
    if (!initial && dist < this.viewAhead * 0.72 && !(p === player.path && s < player.s - 250)) return false;
    if (p === player.path) {
      if (Math.abs(s - player.s) < 30) return false;
      if (lane === p.laneOf(player.d) && s > player.s && s < player.s + (initial ? 260 : 450)) return false;
    }
    if (dist < 25) return false;
    const cls = this.pickClass(p, lane), c = this.classes[cls];
    for (const o of this.cars) if (o.path === p && (o.lane === lane || o.to === lane) && Math.abs(o.s - s) < (c.len + this.classes[o.cls].len) / 2 + 22) return false;
    const bold = this.r() < this.level.bold;
    const pref = 1.1 - 0.2 * (lane / Math.max(1, p.lanes - 1));      // faster on the left
    const v0 = (c.speed[0] + this.r() * (c.speed[1] - c.speed[0])) * pref * (bold ? 1.18 : 1) * (this.level.speed ?? 1);
    const d = p.laneCenter(lane);
    const paint = c.fixedColor ? c.fixedColor[Math.floor(this.r() * c.fixedColor.length)] : PAINTS[Math.floor(this.r() * PAINTS.length)];
    this.cars.push({ fresh: !initial, cls, path: p, s, d, v: v0 * (0.92 + this.r() * 0.08), v0, lane, from: lane, to: lane, t: -1, sig: 0, sigT: 0, acc: 0, ps: s, pd: d,
      spin: this.r() * 6, decide: 2 + this.r() * 6, hitT: 0, stopT: 0, color: new THREE.Color(paint), side: Math.sign(player.s - s) || 1, touched: -99, id: this.nextId++,
      bold, x: at.x, z: at.z, y: at.y, h: at.h });
    return true;
  }

  // AI at the physics rate. Returns cars you just passed.
  step(dt: number, player: PlayerView, time: number, passes: PassEvent[] = []): PassEvent[] {
    passes.length = 0;
    this.topUp(player, false);
    // A High → Low change on an entrance must not prune the preview on
    // the first freeway tick. Spawning and rendering still use the new preset.
    const R = Math.max(this.viewAhead, this.rampView?.freewayReach ?? 0) * 1.25;
    // off the end of a freeway: on into the next one if it carries on, otherwise gone
    for (const c of this.cars) {
      if (transferReturn(this.net,c) || c.s <= c.path.len) continue;
      const nx = c.path.next;
      const j = c.path.out.find((o) => o.to === nx && o.s >= c.path.len - 1);
      if (nx && (nx.main || c.cop) && j) {
        const over = c.s - c.path.len, aside = c.off || c.leanBy ? c.d - c.path.laneCenter(c.lane) : 0;
        c.path = nx; c.s = c.ps = j.toS + over;
        c.lane = c.from = c.to = Math.min(c.lane, nx.lanes - 1); c.t = -1; c.sig = 0;
        c.d = c.pd = nx.laneCenter(c.lane) + aside;
      } else c.v = -1;
    }
    // a cop on another road than yours (you took a ramp or a fork) moves onto yours where it already stands on it
    for (const c of this.cars) {
      // (not one that has just driven off its end onto the next: it was put back, and off again, 12 cm several times a second)
      if (!c.cop || c.parked || c.path === player.path || c.path === player.path.next || c.v < 0 || c.path instanceof FreewayReturn || player.path instanceof FreewayReturn) continue;
      const dist = Math.hypot(c.x - player.x, c.z - player.z);
      if (dist > 700) continue;
      const pp = player.path, pr = pp.project(c.x, c.z, clamp(player.s - dist, 0, pp.len), PR);
      if (pr.s <= 0 || pr.s >= pp.len || pr.d < pp.paveL - 0.5 || pr.d > pp.paveR + 0.5) continue;
      const on = pp.at(pr.s, pr.d, AT2);
      if (Math.hypot(on.x - c.x, on.z - c.z) > 2.5 || Math.abs(on.y - c.y) > 2) continue;   // (not a road crossing over or under)
      c.path = pp; c.s = c.ps = pr.s; c.d = c.pd = pr.d;
      c.lane = c.from = c.to = clamp(pp.laneOf(pr.d), 0, pp.lanes - 1); c.t = -1; c.sig = 0;
    }
    // Stable in-place compaction. Preserve first-seen carriageway order
    // each tick: it decides which driver uses the next seeded random number.
    let kept = 0;
    const active = this.active;
    for (const list of active) list.length = 0;
    active.length = 0;
    for (const c of this.cars) {
      if (!(c.v >= 0 && Math.hypot(c.x - player.x, c.z - player.z) < R)) continue;
      this.cars[kept++] = c;
      let list = this.queues.get(c.path);
      if (!list) { list = []; this.queues.set(c.path, list); }
      if (!list.length) active.push(list);
      list.push(c);
    }
    this.cars.length = kept;
    this.gatherCops();
    this.anyToss = false; for (const c of this.cars) if (c.toss) { this.anyToss = true; break; }
    const pOn = player.path;
    const pLane = pOn.laneOf(player.d);
    if (this.partT > 0) this.partT -= dt;
    if (this.sweepT > 0) this.sweep(dt, player);
    const keep = this.keep;
    for (const list of active) {
      const path = list[0].path;
      list.sort(byStation);
      const playerHere = path === pOn && player.d > path.paveL - 1 && player.d < path.paveR + 1;
      for (let i = 0; i < list.length; i++) {
        const c = list[i], cl = this.classes[c.cls];
        c.ps = c.s; c.pd = c.d;
        if (c.toss) { this.tossed(c, c.toss, list, dt); if (playerHere) this.passed(c, cl, player, time, passes); else c.side = 0; continue; }
        if (c.parked) { c.v = 0; if (c.roll) this.wrongWay(c, cl, list, i, dt); if (playerHere) this.passed(c, cl, player, time, passes); else c.side = 0; continue; }
        const dodges = !!c.cop && !c.order && !c.blockFor && !c.off && !(path instanceof FreewayReturn);
        c.aim = dodges && this.strips.length && !(playerHere && c.s > player.s + 2) ? this.gapFor(c, path, cl.wid, cl.len) : undefined;
        // (its place in the lane, without the step aside: that comes on top again below)
        const aside = dodges && (c.aim !== undefined || !!c.dodge);
        if (aside) c.d -= c.dodge ?? 0; else if (c.dodge) c.dodge = c.dodgeV = 0;
        let gap = 1e9, vl = 0, lead: TrafficCar | null = null;
        for (let j = i + 1; j < list.length; j++) {
          const o = list[j]; if (o.parked && c.aim !== undefined) continue;      // (it goes round it)
          if (!(o.lane === c.lane || o.to === c.lane || o.lane === c.to || o.to === c.to || o.off && (astride(o, c.lane) || astride(o, c.to)) || (o.aim !== undefined || o.dodge) && (this.stepped(o, path.laneCenter(c.lane), cl.wid) || c.to !== c.lane && this.stepped(o, path.laneCenter(c.to), cl.wid)))) continue;
          gap = o.s - c.s - (this.classes[o.cls].len + cl.len) / 2; vl = o.v; lead = o; break;
        }
        // (one that Clear Path threw takes up what it really takes up, turned as it is)
        if (this.anyToss) for (let j = i + 1; j < list.length; j++) {
          const o = list[j], q = o.toss; if (!q) continue; if (o.s - c.s > 160) break;
          const y = this.classes[o.cls], w = wide(y.len, y.wid, q.yaw) + cl.wid / 2 + 0.25; if (Math.abs(o.d - c.d) > w && (c.t < 0 || Math.abs(o.d - path.laneCenter(c.to)) > w)) continue;
          const g = o.s - c.s - (wide(y.wid, y.len, q.yaw) + cl.len / 2); if (g < gap) { gap = g; vl = o.v; lead = o; } break;
        }
        let copA = COP_ACCEL;
        // lights and siren: the car ahead of a patrol car pulls over to the next lane where the gap allows (not while
        // the Autopilot threads them: nobody near it starts a move)
        if (c.cop && !c.blockFor && !(this.cop.ease && playerHere) && lead && !lead.cop && gap < (this.cop.see ?? 170) && lead.t < 0 && lead.stopT <= 0 && !(this.still && playerHere && this.frozen(lead, player)) && !this.makingRoom(lead, player)) {
          const lc = this.classes[lead.cls];
          for (let k = 1; k >= -1; k -= 2) {
            const to = lead.lane + k;
            if (to < 0 || to >= path.lanes || (this.heavy(lc) && !path.truckLane(to))) continue;
            if (keep.path === path && to === keep.lane && lead.s > keep.a && lead.s < keep.b) continue;   // (the lane kept clear past a roadblock)
            if ((to === 0 || this.blocks.length) && this.shut(path, lead.s, lead.v, 150, to) >= 0) continue;
            if (this.safe(lead, to, list, player, playerHere)) { lead.from = lead.lane; lead.to = to; lead.t = 0; lead.sig = to > lead.lane ? 1 : -1; lead.sigT = 0.3; break; }
          }
        }
        if (playerHere && !(c.cop && (c.ram ?? 0) > 0)) {
          const pd = player.s - c.s;
          const inLane = Math.abs(player.d - path.laneCenter(c.lane)) < 2.3 || (c.t >= 0 && Math.abs(player.d - path.laneCenter(c.to)) < 2.3);
          if (pd > 0 && inLane) { const g = pd - (player.len + cl.len) / 2; if (g < gap) { gap = g; vl = player.v; } }
        }
        if (c.stopT > 0) c.stopT -= dt;
        // (a rolling roadblock's unit is a cop with blockFor: it keeps its own steady pace, never the heat's traffic speed)
        let v0 = c.stopT > 0 ? 0 : c.v0 * this.pace * (c.cop || c.fast ? 1 : this.heatPace);
        // (Pursuit, crazier) in the lane kept clear past a roadblock, hurry on; on the shoulders for the jets, ease off
        const kept = keep.path === path && !c.cop && c.lane === keep.lane && c.s > keep.a && c.s < keep.b;
        if (kept) v0 = Math.max(v0, player.v * 0.9);
        if (!c.cop && this.partT > 0 && path === this.partPath && c.s > player.s - 60 && c.s < this.partTo) v0 *= this.partSlow;
        // The blocker drives like a regular lead car until passed. Release on a fork or a timeout so slowing
        // down can't strand a unit. Delay its first lane change and bumper tap until the player is clear.
        if (c.blockFor) c.blockFor = playerHere && c.s + 6 > player.s ? Math.max(0, c.blockFor - dt) : 0;
        if (c.cop && !c.blockFor) {
          // the chase: well over your speed while behind, your speed (a little over, ramming) once on your bumper
          // (owner, 2026-12-01: "make it where the cop catches up to you": the last 40 m were closed at 1.2 m/s, half a
          // minute of hanging back in the mirror; from 40 m to 12 m a unit now closes at 4 m/s or more)
          if (c.ramT !== undefined) c.ramT -= dt;
          if ((c.ram ?? 0) > 0) c.ram! -= dt;
          const T = this.cop, close = T.close * (T.mul || 1), back = playerHere ? player.s - c.s : -1;
          copA = COP_ACCEL + (COP_CATCH - COP_ACCEL) * smoothstep(30, 60, back) * (1 - smoothstep(0, 3, c.v - player.v));
          v0 = c.stopT > 0 ? 0 : clamp(back > 160 ? player.v + close * 1.5 : back > 40 ? player.v + close : back > 12 ? player.v + Math.max(4, close * 0.45) : back > 0 ? player.v + ((c.ram ?? 0) > 0 ? 4 : 1.2) : playerHere ? player.v - 1.5 : T.top, 0, back > 0 ? Math.max(T.top, player.v + close) : T.top);   // (owner, 2026-12-01: "where do the cops show up?": at 200 mph they could never reach you; behind you a unit now always has the pace to close)
          // (Pursuit, crazier) a breath: the tail hangs back `hang` m; Heat 5: past the units' own top they lose you
          const hang = c.wait ? Math.max(T.hang ?? 0, WAIT_M) : T.hang ?? 0;
          if (hang > 0 && back > -30 && back < hang + 12) v0 = Math.max(0, player.v + clamp((back - hang) * 0.5, -9, 6));
          if (T.cap) v0 = Math.min(v0, T.cap);
        }
        const order = c.cop ? c.order : null;
        if (this.cop.ease && c.cop && !c.blockFor && !order && playerHere) v0 = c.s < player.s ? Math.min(v0, Math.max(0, player.v - this.cop.ease)) : Math.max(v0, COP_CLEAR);   // (one in front does not slow you to a stop meanwhile)
        if (order && c.stopT <= 0) v0 = order.v;
        if (path instanceof FreewayReturn) v0=Math.min(v0,path.source.main?19:15);
        // in the far left lane with a SWAT wall ahead: out of it. Until there is a gap he eases off, so whoever is level with him gets by,
        // and he can always still stop before it, until he is over (0.6 of the move)
        const shut = (this.walls.length && c.lane === 0 || this.blocks.length && !c.cop) && c.t < 0.6 ? this.shut(path, c.s, c.v, 0, c.lane) : -1;
        if (shut >= 0) v0 = Math.min(v0, c.t < 0 ? Math.max(18, c.v * 0.85) : v0, Math.sqrt(2 * SWAT.brake * Math.max(0, shut - cl.len / 2 - 25)));
        const aMax = A * (c.cop ? copA : kept ? 3 : c.bold ? IDM.boldAccel : 1);
        // (a patrol car drives close: a short headway and hard braking assumed, so a slower car ahead holds it only
        // at the last moment, while it pulls aside or goes round)
        // (a patrol car tails you close, about a car and a half back at 30 m/s, so the chase camera shows it on your bumper)
        const s0 = c.cop ? 1.5 : c.bold ? 2 : 3, th = c.cop ? 0.18 : c.bold ? 0.85 : 1.25;
        const sStar = s0 + c.v * th + (c.v * (c.v - vl)) / (2 * Math.sqrt(aMax * (c.cop ? B * 3 : B)));
        let acc = aMax * (1 - Math.pow(c.v / Math.max(1, v0), 4)) - (gap < 1e8 ? aMax * Math.pow(Math.max(sStar, 0) / Math.max(gap, 0.5), 2) : 0);
        acc = clamp(acc, -IDM.maxBrake, aMax);
        // through the gap beside a strip one at a time: behind whoever is in it, or making for it, ahead of this one
        if (c.aim !== undefined) {
          let g = 1e9, u = 0;
          for (let j = i + 1; j < list.length; j++) { const o = list[j]; const w = (this.classes[o.cls].wid + cl.wid) / 2 + 0.2; if (Math.abs((o.aim ?? o.d) - c.aim) < w || Math.abs(o.d - c.pd) < w) { g = o.s - c.s - (this.classes[o.cls].len + cl.len) / 2; u = o.v; break; } }
          if (playerHere && Math.abs(player.d - c.aim) < (player.wid + cl.wid) / 2 + 0.2 && player.s > c.s) { const m = player.s - c.s - (player.len + cl.len) / 2; if (m < g) { g = m; u = player.v; } }
          // (somebody still in its way: slow enough to stop short of it)
          const m = this.toStrip - cl.len / 2 - 4; if (c.held && Math.abs(c.pd - c.aim) > DODGE.room && m > -4 && c.v * c.v > 2 * DODGE.brake * Math.max(0, m)) acc = Math.min(acc, -DODGE.brake * 1.15);
          if (g < 60) { const w = Math.max(0, 2 + c.v * 0.05 + (c.v * (c.v - u)) / (2 * Math.sqrt(aMax * B * 3))); acc = Math.min(acc, clamp(aMax * (1 - (w / Math.max(g, 0.5)) ** 2), -IDM.maxBrake, aMax)); }
        }
        // a unit never drives into the back of one that is really there, wherever its lane's number says it is
        let deep = 0, inn: TrafficCar | null = null;               // (m it stands inside the one ahead)
        const see = c.cop ? Math.max(70, c.v * c.v / 18) : 0;      // (as far as it needs to stop at half its brakes: from 85 m/s that is not 70 m)
        if (c.cop && !order) for (const o of this.copList) {
          if (o === c || o.path !== path || o.s < c.s) continue;
          const g = o.s - c.s - (this.classes[o.cls].len + cl.len) / 2; if (g > see) continue;
          const w = (this.classes[o.cls].wid + cl.wid) / 2, there = Math.abs(o.d - c.pd);
          // (where either of them is changing lanes to counts as well)
          const m = g < 0 ? there : Math.min(there, c.t >= 0 ? Math.abs(o.d - path.laneCenter(c.to)) : 99, o.t >= 0 ? Math.abs(path.laneCenter(o.to) - c.pd) : 99);
          if (g < 0) { if (m < w - 0.1) { if (c.v > o.v - 4) acc = Math.min(acc, c.v > o.v ? -DODGE.most : -8); if (o.s > c.s && -g > deep) { deep = -g; inn = o; } } continue; }      // (in it all the same: this one drops back out)
          // (past the one ahead, at you: it will be on your bumper at your speed, or bump you and lose its own at once, so there has to be room behind you for both)
          if (playerHere && m < w && player.s > o.s && c.v > player.v && Math.abs(player.d - o.d) < 2.3) {
            const room = player.s - c.s - (player.len + cl.len) / 2 - this.classes[o.cls].len - 1.5, need = (c.v - player.v) ** 2 / (2 * Math.max(0.3, room));
            if (need > 6) acc = Math.min(acc, -Math.min(DODGE.most, need * 1.15));
          }
          // (or it is about to cross in front of this one)
          if (o.v >= c.v || (m >= w + 0.2 && !(o.aim !== undefined && (o.aim - c.pd) * (o.d - c.pd) < 0) && !(o.aim !== undefined && Math.abs(o.aim - c.pd) < w + 0.2))) continue;
          const need = (c.v - o.v) ** 2 / (2 * Math.max(0.3, g - 1)); if (need > 6) acc = Math.min(acc, -Math.min(DODGE.most, need * 1.15));
          // (one that brakes hard itself: room to stop behind where it will stop)
          if ((o.acc < -6 || o.stopT > 0) && (c.v * c.v - o.v * o.v) / (2 * DODGE.most) + 3 > g) acc = -DODGE.most;
        }
        if (c.stopT > 0) acc = Math.min(acc, -IDM.stopBrake);
        if ((lead?.tossed || (lead && c.tossed)) && !c.cop && c.v > vl && gap < 60) acc = Math.min(acc, -Math.min(30, (c.v - vl) ** 2 / (2 * Math.max(0.3, gap - 1.5)) * 1.1 - 2));
        c.acc = acc;
        c.v = Math.max(0, c.v + acc * dt);
        if ((lead?.tossed || (lead && c.tossed)) && !c.cop && gap < 0.4) c.v = Math.min(c.v, vl);
        // (both stand still: it rolls back out of it, as a driver would)
        let run = c.v;
        if (c.cop && (c.v < 0.05 || c.back)) {
          const was = c.back ?? 0, on = c.on; c.on = false; c.back = 0;
          if (c.v >= 0.05) { /* (it drives on) */ }
          else if (deep > 0.05) { if (this.roomBehind(c, list, i, player, playerHere)) c.back = Math.min(BACK, Math.max(0, was) + 5 * dt, 0.4 + deep * 4); else if (inn) inn.on = true; }
          else if (on && gap > 1.2) c.back = -Math.min(BACK, Math.max(0, -was) + 3 * dt);
          run -= c.back;
        }
        // (never on into one that spins beside it)
        if (this.anyToss && !c.cop && run > 0) for (const o of list) {
          const q = o.toss; if (!q || q.rest || Math.abs(o.s - c.s) > 26) continue; const y = this.classes[o.cls];
          if (meets(c.s + run * dt + 0.15, c.d, 0, cl.len, cl.wid, o.s, o.d, q.yaw, y.len, y.wid, 0.12) && !meets(c.s, c.d, 0, cl.len, cl.wid, o.s, o.d, q.yaw, y.len, y.wid, 0)) { c.v = Math.max(0, Math.min(c.v, o.v) - 6 * dt); run = Math.min(run, c.v); }
        }
        c.s += run * dt;
        c.spin += (run / cl.wheelR) * dt;
        // lane changes: signal first, then a 3 s move (bold drivers: shorter signal, quicker move)
        if (path instanceof FreewayReturn) {
          c.d*=clamp(1-c.v*dt/Math.max(2,38-c.s),0,1);
        } else if (order) {
          // under orders: straight to the place it was given, its lane the one it is over
          c.d += clamp(order.d - c.d, -order.lat * dt, order.lat * dt);
          c.lane = c.from = c.to = path.laneOf(c.d); c.t = -1; c.sig = 0; c.decide = 0.8;
        } else if (c.t >= 0) {
          if (c.sigT > 0) c.sigT -= dt;
          else {
            c.t += dt / (c.cop ? 1.1 / clamp(c.v / 8, 0, 1) : c.bold ? 2.0 : 3.0);      // (a unit goes across only as its wheels roll: standing, it waits)
            const d = path.laneCenter(c.from) + (path.laneCenter(c.to) - path.laneCenter(c.from)) * smoothstep(0, 1, c.t);
            const most = c.cop ? Math.min(DODGE.lat, c.v * 0.75) : 2.5;                     // (from where it was shoved to, or let go beside its lane's middle, never a jump)
            c.d = c.off || c.cop ? c.d + clamp(d - c.d, -most * dt, most * dt) : d + (c.leanBy ?? 0);
            if (c.t >= 1) { c.lane = c.to; c.from = c.to; c.t = -1; c.sig = 0; if (!c.off && !c.cop) c.d = path.laneCenter(c.lane) + (c.leanBy ?? 0); }
          }
        } else if (c.blockFor) {
          c.decide = 1.25;
        } else if (c.stopT <= 0 && c.cop) {
          // a cop's lane: yours while it closes (around a slow car ahead); the next one beside you to box you in once
          // close; yours again for a bumper tap when its turn comes
          c.decide = shut >= 0 ? Math.min(c.decide, 0.1) - dt : c.decide - dt;
          if (c.decide <= 0 && c.aim === undefined) {
            c.decide = 0.5;
            let want = c.lane, flank: number | undefined;
            if (playerHere && !(this.cop.hang ?? 0) && !c.wait) {
              const back = player.s - c.s, blocked = gap < Math.max(90, (c.v - vl) * (this.cop.look ?? 0)) && vl < v0 - 3;   // (at speed it looks further ahead for a way round)
              const tap = back > (this.cop.tapFrom ?? 0) && back <= 32 && (c.ramT ?? 1) <= 0;
              flank = tap ? undefined : this.flankLane(c, list, player, pLane, back);
              if (flank !== undefined) want = flank;
              else if (back > 32) {
                // far back, any open lane will do (your lane on the last 120 m); round a slow car or another unit ahead
                want = back < 120 ? pLane : c.lane;
                if (blocked || (lead?.cop && gap < 60)) for (let k = -1; k <= 1; k += 2) { const to = c.lane + k; if (to >= 0 && to < path.lanes && this.safe(c, to, list, player, false)) { want = to; break; } }
              }
              else if (tap) { want = pLane; c.ram = 1.8; c.ramT = this.cop.ramEvery * (0.7 + 0.6 * this.r()); }
              else { const side = c.id % 2 ? 1 : -1; want = pLane + side >= 0 && pLane + side < path.lanes ? pLane + side : pLane - side; }
            }
            want = clamp(want, this.walls.length && this.shut(path, c.s, c.v, 150) >= 0 ? 1 : 0, path.lanes - 1);
            if (want !== c.lane) {
              const to = c.lane + Math.sign(want - c.lane);
              if (this.safe(c, to, list, player, flank !== undefined || (shut >= 0 && playerHere))) { c.from = c.lane; c.to = to; c.t = 0; c.sig = to > c.lane ? 1 : -1; c.sigT = 0.15; c.decide = 2.5; }
            }
          }
        } else if (c.stopT <= 0) {
          if (c.off) homeward(c, dt);
          c.decide = shut >= 0 ? Math.min(c.decide, 0.15) - dt : c.decide - dt;
          let stay = false;                                          // (the fast car keeps the far left lane while it is clear ahead)
          const behind = playerHere && pLane === c.lane && player.s < c.s && c.s - player.s < Math.max(NOTICE_M, (player.v - c.v) * NOTICE_S) && player.v > c.v + 8;
          if (c.decide <= 0 || (behind && c.decide < 1.5 && c.lane < path.lanes - 1)) {
            c.decide = (c.bold ? 1.5 : 3) + this.r() * (c.bold ? 3 : 6);
            const slow = gap < 70 && vl < c.v0 - 2;
            const options = this.options; options.length = 0;
            if ((c.fast && !slow) || c.pinTo || (this.sweepT > 0 && playerHere) || (this.still && playerHere && this.frozen(c, player))) stay = true;      // (pinTo: it is giving way to you, to a side already)
            if (behind && !c.bold && shut < 0 && this.r() < 0.7) options.push(c.lane + 1);
            if (shut >= 0) { if (c.lane > 0) options.push(c.lane - 1); options.push(c.lane + 1); c.decide = 0.15; stay = !!c.pinTo || !!this.still && playerHere && this.frozen(c, player); }
            else if (slow) options.push(c.lane - 1, c.lane + 1);
            else if (this.r() < (c.bold ? 0.35 : 0.12)) options.push(c.lane + (this.r() < 0.5 ? -1 : 1));
            for (const to of options) {
              if (to < 0 || to >= path.lanes || stay) continue;
              if (this.heavy(cl) && !path.truckLane(to)) continue;
              // (Pursuit, crazier) not into the lane kept clear past a roadblock
              if (keep.path === path && to === keep.lane && c.s > keep.a && c.s < keep.b) continue;
              if ((to === 0 || this.blocks.length) && this.shut(path, c.s, c.v, 150, to) >= 0) continue;
              if (this.safe(c, to, list, player, playerHere)) { c.from = c.lane; c.to = to; c.t = 0; c.sig = to > c.lane ? 1 : -1; c.sigT = c.bold ? 0.5 : 1.3; break; }
            }
          }
        }
        if (!c.cop && !c.off && (c.leanBy || this.partT > 0) && !(path instanceof FreewayReturn)) this.lean(c, player, dt);
        if (aside) this.sidestep(c, list, player, playerHere, c.pd, dt);
        if (c.hitT > 0) c.hitT -= dt;
        // did you just pass it?
        if (playerHere && !c.cop) this.passed(c, cl, player, time, passes); else c.side = 0;
        // Consume the residual before placing the car. The last sample of
        // the lane can be shorter than one tick at patrol speed.
        if(path instanceof FreewayReturn && c.s>=path.len) transferReturn(this.net,c);
        const at = c.path.at(Math.min(c.s, c.path.len), c.d, AT);
        c.x = at.x; c.z = at.z; c.y = at.y;
        const vd = (c.d - c.pd) / dt;
        c.h = at.h - Math.atan2(vd, Math.max(c.v, 3));
      }
    }
    return passes;
  }

  private passed(c: TrafficCar, cl: CarClass, player: PlayerView, time: number, passes: PassEvent[]) {
    // (0: it was not on your road until now; which side it is on is only read then. When your road changed, at a ramp or a
    // split, every car there had its side from the old road's metres, and up to nine passes counted in one step)
    const side = Math.sign(player.s - c.s) || c.side;
    if (!c.side) c.side = side;
    else if (side !== c.side) {
      const lat = Math.abs(player.d - c.d) - (cl.wid + player.wid) / 2;
      if (side > 0 && Math.abs(player.d - c.d) < 7.5) passes.push({ car: c, clean: time - c.touched > 4, close: lat < 0.9, gap: lat, rel: player.v - c.v });
      c.side = side;
    }
  }

  // Coordinate only the final approach on wide freeways. A second unit can
  // fan out early behind a teammate. Hold a side once there rather than
  // weaving through the player's lane. The caller still signals and checks
  // the ordinary lane-change gap. No random draw or change to the tap clock.
  private flankLane(c: TrafficCar, list: TrafficCar[], player: PlayerView, lane: number, back: number) {
    const road = c.path;
    if (!road.main || road.id < 0 || road.lanes < 3 || back > 60 || back < -32 ||
        player.d < road.edgeL || player.d > road.edgeR || (c.ram ?? 0) > 0) return;
    if (back > 32 && !list.some(o => o !== c && o.cop && !o.blockFor && Math.abs(player.s - o.s) < 32)) return;
    if (back <= 0 || Math.abs(c.lane - lane) === 1 || Math.abs(player.vd) > 0.8 ||
        Math.abs(player.d - road.laneCenter(lane)) > 0.6) return c.lane;

    // Treat both lanes of a signalling vehicle as occupied. Check the full
    // 0.15 s signal and 1.1 s move, including traffic closing from behind.
    let left = lane > 0, right = lane < road.lanes - 1, straight = true;
    const reach = Math.max(32, player.v * 1.25);
    for (const o of list) {
      if (o === c) continue;
      const ahead = o.s - player.s, after = ahead + (o.v - player.v) * 1.25;
      const half = (player.len + this.classes[o.cls].len) / 2;
      if (!o.blockFor && (Math.min(ahead, after) > reach + half || Math.max(ahead, after) < -60)) continue;
      if (o.lane === lane - 1 || o.to === lane - 1) left = false;
      if (o.lane === lane + 1 || o.to === lane + 1) right = false;
      if ((o.lane === lane || o.to === lane) && Math.max(ahead, after) >= -half) straight = false;
    }
    // Box from both sides only with a clear route straight out. Behind a
    // blocker or slower traffic, leave at least one adjacent opening.
    if ((!left && !right) || (!straight && !(left && right))) return c.lane;
    const side = c.lane !== lane ? Math.sign(c.lane - lane)
      : left && right ? (c.id % 2 ? 1 : -1) : left ? -1 : 1;
    if (!(side < 0 ? left : right)) return c.lane;
    return lane + side;
  }

  /** nobody but another unit (which rolls back itself) stands right behind it */
  private roomBehind(c: TrafficCar, list: TrafficCar[], i: number, player: PlayerView, playerHere: boolean) {
    const cl = this.classes[c.cls];
    if (playerHere && player.s < c.s && c.s - player.s < (player.len + cl.len) / 2 + 0.6 && Math.abs(player.d - c.d) < (player.wid + cl.wid) / 2) return false;
    for (let j = i - 1; j >= 0 && c.s - list[j].s < 20; j--) { const o = list[j], ol = this.classes[o.cls]; if (!o.cop && c.s - o.s < (ol.len + cl.len) / 2 + 0.6 && Math.abs(o.d - c.d) < (ol.wid + cl.wid) / 2) return false; }
    return true;
  }

  private safe(c: TrafficCar, to: number, list: TrafficCar[], player: PlayerView, playerHere: boolean) {
    const cl = this.classes[c.cls];
    const k = c.bold ? 0.55 : 1;
    for (const o of list) {
      if (o === c || !(o.lane === to || o.to === to || o.off && astride(o, to) || c.cop && o.cop && (this.stepped(o, c.path.laneCenter(to), cl.wid) || o.aim !== undefined && (o.aim - c.path.laneCenter(to)) * (o.d - c.path.laneCenter(to)) < 0))) continue;
      const ahead = o.s - c.s, half = (this.classes[o.cls].len + cl.len) / 2;
      // (a unit pulls out behind a slower one only where it can still brake for it)
      if (c.cop && o.cop && ahead > 0 && c.v > o.v && ahead - half < (c.v - o.v) ** 2 / 16) return false;
      if (ahead > 0 && ahead - half < Math.max(12, c.v * 0.9) * k) return false;
      if (ahead <= 0 && -ahead - half < Math.max(10, (o.v - c.v) * 3.5 + 8) * k) return false;
    }
    if (playerHere && Math.abs(player.d - c.path.laneCenter(to)) < 3.2) {
      const ahead = player.s - c.s, half = (player.len + cl.len) / 2;
      if (ahead > 0 && ahead - half < Math.max(15, c.v) * k) return false;
      if (ahead <= 0 && -ahead - half < Math.max(25, (player.v - c.v) * 4 + 15) * (c.bold ? 0.4 : 1)) return false;
    }
    return true;
  }

  // you against the traffic: two oriented boxes in the world, swept over the step (contact.ts), on any road, at your
  // height. `dtCar` is the time the traffic moved by this step (dt × the world scale under Focus Time). Fills
  // `contacts` (reused records, at most 8) and returns how many.
  readonly contacts: Contact[] = [];
  collide(player: PlayerView, dt: number, dtCar = dt) {
    let n = 0;
    for (const c of this.cars) if (c.pin) { c.pin = Math.max(0, c.pin - 0.5 * dt); c.pinT = (c.pinT ?? 0) + dt; if (!c.pin || c.pinT > 1) c.pin = c.pinTo = 0;
      // (between two taps of your bumper it goes on to its side: in the steps that touch alone it took 7 s and more, a degree or two off straight)
      else if (c.pinTo && c.pinT > 1.5 * dt && c.pinT < 0.2) { const h = c.path.heading(clamp(c.s, 0, c.path.len)), m = c.pinTo * (c.pinV ?? 0) * dt; this.slide(c, -Math.cos(h) * m, Math.sin(h) * m, 6, this.keeps); }
    }
    const cars = this.cars, reach = 25 + Math.abs(player.v) * dt;
    for (let i = 0; i < cars.length && n < 8; i++) {
      const c = cars[i];
      const dx = c.x - player.x, dz = c.z - player.z;
      // another level of road (a deck above, a road below) is 2.5 m away from the road under you: a hop's altitude is
      // not another level (a semi's trailer stands 4.1 m tall), so whether a hop clears a roof is contact.ts's to say
      if (Math.abs(dx) > reach || Math.abs(dz) > reach || Math.abs(c.y - (player.y - player.altitude)) > 2.5) continue;
      const cl = this.classes[c.cls];
      if (n >= this.contacts.length) this.contacts.push({ car: c, speed: 0, nx: 0, nz: 0, depth: 0 });
      const out = this.contacts[n];
      if (sweptContact(player, c, cl.len, cl.wid, cl.height, dtCar, out)) { out.car = c; n++; }
    }
    return n;
  }

  private keeps?: TrafficCar;                                                                   // (the car the last shove was told to leave alone)
  // A stopped car against your bumper with your pedal held toward it. A hit never moves a car backward along its lane,
  // and a driver nose to nose with you waited for you, so neither ever moved again (2026-12-22). Now the car gives: after
  // a moment it slides back and to the side it already stands on, at a walking pace, taking any car behind it along.
  // A car ahead that faces your way moves off by itself (a light, a queue), so that takes a long hold; a parked one not.
  // Patrol cars and Cops & Robbers' car (`keep`) hold their ground: boxing you in is their job.
  // Returns the pace it gives at, 0 when it doesn't.
  shove(k: Contact, player: PlayerView, drive: number, steer: number, dt: number, keep?: TrafficCar): number {
    const c = k.car, fx = Math.sin(player.psi) * Math.sign(drive), fz = Math.cos(player.psi) * Math.sign(drive);
    if (c.cop || c === keep || c.v > 0.5 || Math.abs(drive) < 0.1 || -(k.nx * fx + k.nz * fz) < 0.25 || Math.abs(player.v) > 3) { c.pin = 0; c.pinTo = 0; return 0; }
    const queue = drive > 0 && c.v0 > 0 && Math.sin(c.h) * fx + Math.cos(c.h) * fz > 0.5;
    if (!c.pin) { c.pinTo = 0; c.pin = queue ? 0 : 0.1; c.pinT = 0; }
    // (collide takes a third of that back; a bumper that taps and taps counts as held, but not a queue's)
    c.pin = Math.min(9, c.pin + 1.5 * (queue ? dt : clamp(c.pinT ?? 0, dt, 0.2))); c.pinT = 0;
    if (!c.pinTo && c.pin < (queue ? 8 : 0.6)) return 0;                                        // (once it gives it goes on giving: contact comes and goes)
    const rate = SHOVE * clamp(Math.abs(drive) * 1.5, 0.4, 1), tx = -k.nz, tz = k.nx;     // (along the contact face)
    const h = c.path.heading(clamp(c.s, 0, c.path.len)), across = -Math.cos(h) * tx + Math.sin(h) * tz;
    // (how far it can go to that side of its road before the edge)
    const half = this.classes[c.cls].wid / 2, right = c.path.paveR - half - c.d, left = c.d - c.path.paveL - half;
    // (the side away from your wheel, 0 with your hands straight)
    const face = Math.cos(player.psi - h), to = Math.abs(steer) > 0.05 && Math.abs(face) > 0.5 ? -Math.sign(steer * face) : 0;
    if (!c.pinTo) {
      // the side it already stands on; dead centre, the side of its road with more room (a parked car: the kerb, out of the way)
      const off = (c.x - player.x) * -Math.cos(h) + (c.z - player.z) * Math.sin(h);
      c.pinTo = Math.abs(off) > (c.v0 ? 0.35 : 1) ? Math.sign(off) : !c.v0 ? 1 : c.path.paveR - c.d > c.d - c.path.paveL ? 1 : -1;
      // (you steer: the side away from your wheel, where there is room, or you go along with it, 12 s and more, 2026-12-28)
      // (a wheel hardly turned: only where there is the room to clear you, or where neither side is nearer)
      const need = half + player.wid / 2 + Math.abs(Math.sin(player.psi - h)) * player.len / 2 + 0.2;
      if (to && (to > 0 ? right : left) > 2 && (Math.abs(steer) > 0.2 || (to > 0 ? right : left) > need - to * off || Math.abs(off) < 0.35)) c.pinTo = to;
      // (a lane change it had begun is off: it pulled the other way as often as not, and neither of you got anywhere)
      if (c.t >= 0) { c.lane = c.from = c.to = c.path.laneOf(c.d); c.t = -1; c.sig = 0; c.sigT = 0; }
    }
    // (at the edge of its road and still in your way: the other side, or you both slide along the edge for as long as you hold, 2026-12-28)
    else if (c.v0 && to !== c.pinTo && (c.pinTo > 0 ? right : left) < 0.02 && (c.pinTo > 0 ? left : right) > 2) c.pinTo = -c.pinTo;
    const w = 0.75 * (Math.sign(across * c.pinTo) || 1); c.pinV = 0.75 * rate; this.keeps = keep;
    this.slide(c, (-k.nx + tx * w) * rate * dt, (-k.nz + tz * w) * rate * dt, 6, keep);
    return rate;
  }
  /** a car that ran into you where you can't give (stopped in the SWAT wall): it is put back out of you */
  back(k: Contact) { if (k.depth > 0) this.slide(k.car, -k.nx * k.depth, -k.nz * k.depth, 0); }
  private slide(c: TrafficCar, mx: number, mz: number, depth: number, keep?: TrafficCar) {
    const p = c.path, h = p.heading(clamp(c.s, 0, p.len)), sn = Math.sin(h), cs = Math.cos(h), half = this.classes[c.cls].wid / 2;
    const lo = Math.min(c.d, p.paveL + half), hi = Math.max(c.d, p.paveR - half), x = c.x, z = c.z;
    c.s = clamp(c.s + mx * sn + mz * cs, 0, p.len); c.d = clamp(c.d - mx * cs + mz * sn, lo, hi); c.off = true; c.leanBy = 0;
    const at = p.at(c.s, c.d, AT); c.x = at.x; c.z = at.z; c.y = at.y;
    if (!depth) return;
    const dx = c.x - x, dz = c.z - z, len = this.classes[c.cls].len, wid = this.classes[c.cls].wid;
    for (const o of this.cars) {
      if (o === c || o === keep || o.cop || Math.abs(o.y - c.y) > 2.5) continue;
      const rx = o.x - c.x, rz = o.z - c.z;
      if (rx * dx + rz * dz <= 0) continue;                                                   // (only what it slides toward)
      const oc = this.classes[o.cls], along = Math.abs(rx * sn + rz * cs), across = Math.abs(-rx * cs + rz * sn);
      if (along < (len + oc.len) / 2 && across < (wid + oc.wid) / 2) this.slide(o, dx, dz, depth - 1, keep);
    }
  }

  bump(c: TrafficCar, dv: number, time: number) {
    c.v = Math.max(0, c.v + dv);
    c.hitT = 3;
    // A bump delays the first clean pass, but must never make an already counted car pay again.
    if (c.touched !== -1) c.touched = time;
    if (Math.abs(dv) > 4) c.stopT = 8;
  }


  // Clear Path on a freeway (toss.ts): for `secs` a wave runs out ahead of you, and the cars it reaches in your lane and the ones beside
  // it are thrown aside, the nearest first. The police are not: they brake for one, or go round it, as for any car in their way.
  // `calm`: reduced motion, they slide over without a spin.
  private anyToss = false; sweepT = 0; sweepAge = 0; private sweepClock = 0; private sweepCalm = false; private readonly tracks = new Tracks(); private readonly aim2 = newToss(); private readonly next2 = newToss();
  /** cars thrown since the game began, the last one, and those there was no room for in a step (the noise, the tests) */
  thrown = 0; threw: TrafficCar | null = null;
  /** (`wait`: s before the wave leaves) */
  clearPath(secs: number, calm: boolean, wait = 0) { this.sweepT = secs; this.sweepAge = -wait; this.sweepCalm = calm; }
  private sweep(dt: number, player: PlayerView) {
    this.sweepT -= dt; this.sweepAge += dt; this.sweepClock += dt; const p = player.path; if (p instanceof FreewayReturn) return;
    const lane = p.laneOf(player.d); let most = 2;
    for (;;) {
      // (the nearest that is still in the way)
      let c: TrafficCar | null = null, near = 1e9;
      for (const o of this.cars) {
        if (o.path !== p || o.cop || o.toss || o.v < 0) continue;
        const m = o.s - player.s; if (m < 2 || m >= near || m > WAVE.speed * this.sweepAge || m > clamp((player.v - o.v) * WAVE.secs, WAVE.near, WAVE.far)) continue;
        if (Math.min(Math.abs(o.lane - lane), Math.abs(o.to - lane)) > 1 || (o.sweepN ?? 0) > this.sweepClock) continue;
        c = o; near = m;
      }
      if (!c || most-- <= 0) return;
      c.sweepN = this.sweepClock + 0.05; this.throwAside(c, lane, player);
    }
  }
  // finds it a way that is free all the way there and starts it on it; without one it drives on, and is asked again next step
  private throwAside(c: TrafficCar, lane: number, player: PlayerView) {
    const p = c.path, cl = this.classes[c.cls], K = this.tracks, o = this.aim2, heavy = this.heavy(cl) || cl.len > 7, calm = this.sweepCalm;
    K.n = 0; const track = (s: number, d: number, v: number, len: number, wid: number, air: number, q: Toss | null, vd: number) => {
      if (K.n >= MOST) return; const k = K.n++; K.size[k * 3] = len; K.size[k * 3 + 1] = wid; K.size[k * 3 + 2] = air;
      for (let i = 0; i < STEPS; i++) {
        const t = moment(i), h = (t - (i ? moment(i - 1) : 0)) / 4, j = (k * STEPS + i) * 3; let a = 0, y = d + clamp(vd * t, -Math.abs(vd), Math.abs(vd));
        if (q) { if (!q.rest) { for (let e = 0; e < 4; e++) { v = pace(q, q.t + t - h * (4 - e), v, h); s += v * h; } a = turned(q, q.t + t); const w = wide(len, wid, a); y = clamp(across(q, q.t + t), p.paveL + 0.1 + w, p.paveR - 0.1 - w); } else a = q.yaw; } else s += v * h * 4;
        K.at[j] = s; K.at[j + 1] = y; K.at[j + 2] = a;
      }
    };
    track(player.s, player.d, player.v, player.len, player.wid, WAVE.side, null, 0);
    for (const x of this.cars) if (x !== c && x.path === p && Math.abs(x.s - c.s) < 95) { const y = this.classes[x.cls]; const go = !x.toss && x.t >= 0 ? p.laneCenter(x.to) - x.d : 0;      // (one between two lanes takes up both)
      track(x.s, x.d + go / 2, x.v, y.len, y.wid + Math.abs(go), WAVE.gap, x.toss ?? null, x.toss || go ? 0 : (x.d - x.pd) * 120); }
    const mine = p.laneCenter(lane), room = (cl.wid + player.wid) / 2 + WAVE.side, m = c.s - player.s - (cl.len + player.len) / 2, close = Math.max(1, player.v - c.v);
    const first = c.lane !== lane ? Math.sign(c.lane - lane) : Math.abs(c.d - player.d) > 0.5 ? Math.sign(c.d - player.d) : lane > (p.lanes - 1) / 2 ? 1 : lane < (p.lanes - 1) / 2 ? -1 : dice(c.id, 1) < 0.5 ? -1 : 1;
    const lo = p.paveL + 0.1, hi = p.paveR - 0.1, shutL = this.walls.length > 0 && this.shut(p, c.s, Math.max(c.v, 30), 150) >= 0;
    const turns = heavy || calm ? 0 : dice(c.id, 2) < 0.3 ? 2 : dice(c.id, 2) < 0.75 ? 3 : 4, trick = heavy || calm ? 1 : dice(c.id, 5);
    let long = 0; o.t = 0; o.d0 = c.d; o.yaw = o.roll = o.lift = o.smoke = 0; o.rest = o.pass = false;
    for (let e = 0; e < 2; e++) {
      const side = e ? -first : first; if (side < 0 && shutL) continue;
      if (e && c.lane !== lane) break;                              // (never through your lane)
      for (let to = 0; to < p.lanes; to++) {
        // the shoulder first, then the lanes from the outer one in
        const at = to ? (side < 0 ? to - 1 : p.lanes - to) : -1; if (to && (side < 0 ? at >= lane : at <= lane)) break;
        if (to && this.heavy(cl) && !p.truckLane(at)) continue;
        const d1 = to ? p.laneCenter(at) : side < 0 ? lo + cl.wid / 2 + 0.12 + 0.2 * dice(c.id, 3) : hi - cl.wid / 2 - 0.12 - 0.2 * dice(c.id, 3);
        if (Math.abs(d1 - mine) < room || Math.abs(d1 - player.d) < room) continue;
        for (let k = 0; k < 10; k++) {
          const T = clamp((m / close) * 0.85, WAVE.quick, WAVE.slide) * (k % 2 ? 0.8 : 1) * (heavy || calm ? 1.15 : 1);
          o.T = T; o.d1 = d1; o.v1 = to ? Math.max(15, c.v0 * 0.62) : 0;
          o.turn = side * (T < 1 ? Math.min(2, turns) : turns) * 2 * Math.PI * (dice(c.id, 4) < 0.75 ? 1 : -1); o.sway = calm ? -side * WAVE.calm : heavy ? -side * WAVE.heavy : 0;
          o.tilt = trick < 0.3 ? -side * WAVE.tilt * (0.7 + 0.3 * dice(c.id, 6)) : 0; o.hop = trick >= 0.3 && trick < 0.65 ? WAVE.hop * (0.5 + 0.5 * dice(c.id, 6)) : 0;
          const clear = T * 0.75; o.pushT = clear; o.push = Math.max(c.v, player.v - (m - 5) / clear) + (k >> 1) * 7;
          const free = K.hit(o, c.s, c.v, cl.len, cl.wid, lo, hi); if (free > long) { long = free; Object.assign(this.next2, o); }
          if (free === STEPS) { this.start(c, o); return; }
        }
      }
    }
    // (you are nearly on it: the way that is free the longest, and from there it minds the others as it goes)
    if (m / close < 0.8 && long >= 6 && Math.abs(c.d - player.d) < room - WAVE.side) this.start(c, this.next2);
  }
  private start(c: TrafficCar, o: Toss) {
    const q = c.toss = Object.assign(c.tossed ??= newToss(), o); q.pass = c.v >= 10;
    c.lane = c.from = c.to = c.path.laneOf(o.d1); c.t = -1; c.sig = 0; c.sigT = 0; c.leanBy = 0; c.off = true; c.pin = c.pinTo = 0; c.stopT = 1;
    this.thrown++; this.threw = c;
  }
  // one step of the way it was given. Where somebody has got into it since (a lane change begun before), it slides on straight until they are gone
  private tossed(c: TrafficCar, o: Toss, list: TrafficCar[], dt: number) {
    const p = c.path, cl = this.classes[c.cls]; c.stopT = 1; c.acc = -5; c.decide = 6;
    if (!o.rest) {
      const was = c.s, L = p.paveL + 0.1, R = p.paveR - 0.1, w0 = wide(cl.len, cl.wid, o.yaw); c.v = pace(o, o.t, c.v, dt);
      const t = o.t + dt, a = turned(o, t), w = wide(cl.len, cl.wid, a), d = clamp(c.d + clamp(across(o, t), L + w, R - w) - clamp(across(o, o.t), L + w0, R - w0), L + w, R - w), s = Math.min(was + c.v * dt, p.len);
      // (as written; or straight on; or no further than who is in front.)
      let free = 2, tight = false; const e4 = Math.exp(-4 * dt), stiff = !o.turn;
      for (const x of list) if (x !== c && Math.abs(x.s - s) < 26) {
        const y = this.classes[x.cls], b = x.toss ? x.toss.yaw : 0; if (stiff && !tight && meets(s, c.d, o.yaw * e4, cl.len, cl.wid, x.s, x.d, b, y.len, y.wid, 0.02)) tight = true; if (free === 2 && !meets(s, d, a, cl.len, cl.wid, x.s, x.d, b, y.len, y.wid, 0.06)) continue;
        if (meets(was, c.d, o.yaw, cl.len, cl.wid, x.s, x.d, b, y.len, y.wid, 0)) { if (x.s > was) c.v = Math.min(c.v, x.v); free = Math.min(free, 1); continue; }      // (in it already)
        free = Math.min(free, 1); if (x.s > was && meets(s, c.d, o.yaw, cl.len, cl.wid, x.s, x.d, b, y.len, y.wid, 0.06)) { free = 0; c.v = Math.min(c.v, x.v); }
      }
      if (free) { c.s = s; c.spin += (c.v / cl.wheelR) * Math.max(0.15, Math.cos(o.yaw)) * dt; }
      if (free < 2 && stiff && !tight) { o.sway *= e4; o.yaw *= e4; }      // (a lorry that has to wait for its place straightens up meanwhile)
      if (free === 2) { o.t = t; c.d = d; o.yaw = a; o.roll = leaned(o, t); o.lift = raised(o, t, cl.wid); }
      if (o.t > o.T * 1.55) {
        if (o.v1 && c.v <= o.v1 + 1 && c.v > o.v1 * 0.8) { c.toss = null; c.stopT = 0; c.off = true; c.decide = 9; c.sig = 0; }                         // (it drives on, in the lane it came to)
        else if (!o.v1 && c.v < 0.05) { c.v = 0; o.rest = true; o.yaw = Math.atan2(Math.sin(o.yaw), Math.cos(o.yaw)); o.roll = o.lift = 0; }
      }
    } else c.v = 0;
    const at = p.at(Math.min(c.s, p.len), c.d, AT); c.x = at.x; c.z = at.z; c.y = at.y + o.lift; c.h = at.h - o.yaw;
  }

  // Clear Path on Anaheim's streets: cars ahead of you in your lane move over, where the gap allows (nobody teleports)
  makeWay(player: PlayerView, range = 320) {
    const p = player.path, lane = p.laneOf(player.d);
    const list = this.cars.filter((c) => c.path === p).sort((a, b) => a.s - b.s);
    for (const c of list) {
      if (c.cop || c.s < player.s || c.s > player.s + range || c.t >= 0 || c.lane !== lane) continue;
      const cl = this.classes[c.cls];
      for (const to of [lane + 1, lane - 1]) {
        if (to < 0 || to >= p.lanes || (this.heavy(cl) && !p.truckLane(to)) || (to === 0 && this.shut(p, c.s, c.v, 150) >= 0)) continue;
        if (this.safe(c, to, list, player, false)) { c.from = c.lane; c.to = to; c.t = 0; c.sig = to > c.lane ? 1 : -1; c.sigT = 0.4; break; }
      }
    }
  }

  // clear the space you're about to be put back into
  clearAround(x: number, z: number, r = 70) { this.cars = this.cars.filter((c) => Math.hypot(c.x - x, c.z - z) > r); }
  // thin the traffic out of sight (Clear Path): drop a share of the cars you can't see right now
  // In sight: near, or ahead within the view distance, ahead of the camera or of the car. (The camera can still be
  // turning: a run opens with a half-second blend from the menu's cinematic shots, and the free look turns it away;
  // the road ahead of the car is the one the driver is about to see either way.)
  thin(fraction: number, player: PlayerView, camFwdX: number, camFwdZ: number) {
    const hx = Math.sin(player.psi), hz = Math.cos(player.psi);
    this.cars = this.cars.filter((c) => {
      const dx = c.x - player.x, dz = c.z - player.z, dist = Math.hypot(dx, dz), k = 1 / Math.max(1, dist);
      const inView = dist < 40 || (dist < this.viewAhead * 0.8 && ((dx * camFwdX + dz * camFwdZ) * k > 0.35 || (dx * hx + dz * hz) * k > 0.35));
      return inView || c.cop || this.r() > fraction;
    });
  }

  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private p3 = new THREE.Vector3(); private sc = new THREE.Vector3(1, 1, 1); private w4 = new THREE.Matrix4(); private wq = new THREE.Quaternion();

  // (freeway pass 4) each class's instances within `nearR` of the point render() was given come first, and this many of
  // them: Ultra's ambient occlusion draws only those into its normal pass (aoNear), as it can't be seen further off
  private nearCount: number[] = [];
  private fullCount: number[] = [];
  private order: TrafficCar[] = [];
  // (2026-12-28) and the ones that can throw a shadow into the sun's map, before the rest: that map holds some 60 m of
  // road, and every car out to the end of the view was drawn into it again, outside it. `sunBox`: can a car here reach it?
  // (Game: the map wherever it sits round your car, with a truck's length to spare). The picture is the same to the pixel
  sunBox: ((dx: number, dz: number) => boolean) | null = null;
  private readonly castCount: number[] = [];
  private readonly loose: TrafficCar[] = [];
  /** The last render's cars in instance order within each class, including any intro ghost. */
  get renderOrder(): readonly TrafficCar[] { return this.order; }
  // (2026-12-28) and the cars well behind the eye go last, so the main view can leave them out (they went through the graphics
  // chip every frame, some 130 of them on a busy freeway). `viewer`: the main camera; its place and direction as render()
  // sorted by them. The rear view and the sky camera draw every car
  viewer: THREE.Camera | null = null;
  private readonly frontCount: number[] = [];
  private readonly eyeAt = new THREE.Vector3(); private readonly eyeTo = new THREE.Vector3();
  /** The main view's own cars (on, with the camera it is drawn from), and back to all of them (off). A camera that has turned
   *  or jumped since the cars were sorted (a glance back) sees every car. */
  frontOnly(cam: THREE.Camera | null) {
    if (cam) { cam.getWorldDirection(V); if (V.dot(this.eyeTo) < 0.95 || V.setFromMatrixPosition(cam.matrixWorld).distanceToSquared(this.eyeAt) > 400) return; }
    this.meshes.forEach((_, k) => this.show(k, cam ? Math.min(this.frontCount[k] ?? 0, this.drawn[k] ?? 0) : this.drawn[k] ?? 0));
  }
  private show(k: number, n: number) {
    const m = this.meshes[k];
    m.body.count = m.glass.count = m.tail.count = m.head.count = n;
    if (m.trim) m.trim.count = n;
    m.wheels.count = n * this.classes[k].wheels.length; m.blink.count = n * 2;
  }
  // the AO's normal pass: the instances to just the near ones (on), and back (off)
  aoNear(on: boolean) {
    this.meshes.forEach((m, k) => {
      const cl = this.classes[k];
      if (on) this.fullCount[k] = m.body.count;
      const n = on ? Math.min(this.nearCount[k] ?? 0, m.body.count) : this.fullCount[k] ?? m.body.count;
      m.body.count = m.glass.count = m.tail.count = m.head.count = n;
      if (m.trim) m.trim.count = n;
      m.wheels.count = n * cl.wheels.length; m.blink.count = n * 2;
    });
  }

  // near: a point in the scene (your car); the cars within nearR of it go first in each class (see nearCount)
  private readonly forward = new THREE.Vector3();
  render(alpha: number, time: number, near?: THREE.Vector3, nearR = 60, eye?:THREE.Camera) {
    const counts = this.counts.fill(0);
    const blinkOn = Math.floor(time * 2.6) % 2 === 0, flash = Math.floor(time * 7) % 2 === 0;
    let nb = 0; this.dress?.begin(); for (const m of this.drivers) m.count = 0;
    const hero = near ? this.hero : null, poses = this.poses, drawn = this.drawn;
    drawn.length = this.meshes.length; drawn.fill(0);
    if (hero) { hero.begin(this.lampNight.value); const was = this.heroWas; this.heroWas = this.heroIds; this.heroIds = was; was.clear(); }
    const order = this.order; order.length = 0;
    const cars = this.rampView?.forRender(this.cars,eye) ?? this.cars, far2 = this.drawReach * this.drawReach;
    let nNear = 0, nCast = 0, nFront = 0;
    const view = this.viewer; if (view) { view.getWorldDirection(this.eyeTo); this.eyeAt.setFromMatrixPosition(view.matrixWorld); }
    if (near) {
      const box = this.sunBox, casts = (c: TrafficCar) => !box || box(c.x - ORIGIN.x - near.x, c.z - ORIGIN.z - near.z), loose = this.loose; loose.length = 0;
      const r2 = nearR * nearR, isNear = (c: TrafficCar) => { const dx = c.x - ORIGIN.x - near.x, dz = c.z - ORIGIN.z - near.z; return dx * dx + dz * dz <= r2; };
      for (const c of cars) if (isNear(c)) { if (casts(c)) order.push(c); else loose.push(c); }
      nCast = order.length;
      for (const c of loose) order.push(c);
      nNear = order.length; loose.length = 0;
      // Instanced batches span the whole district. Keep a generous margin
      // for shadow casters and interpolation, even when looking backwards.
      if (eye) eye.getWorldDirection(this.forward);
      for (const c of cars) if (!isNear(c)) {
        if ((c.x-ORIGIN.x-near.x)**2 + (c.z-ORIGIN.z-near.z)**2 > far2) continue;
        if (eye && (c.x-ORIGIN.x-eye.position.x)*this.forward.x
          + (c.z-ORIGIN.z-eye.position.z)*this.forward.z < -70) continue;
        if (casts(c)) { order.push(c); nCast = order.length; } else loose.push(c);
      }
      const ex = this.eyeAt.x + ORIGIN.x, ez = this.eyeAt.z + ORIGIN.z, tx = this.eyeTo.x, tz = this.eyeTo.z, back = (c: TrafficCar) => !!view && (c.x - ex) * tx + (c.z - ez) * tz < -70;
      for (const c of loose) if (!back(c)) order.push(c);
      nFront = order.length;
      if (view) for (const c of loose) if (back(c)) order.push(c);
    } else { for (const c of cars) order.push(c); nCast = nFront = order.length; }
    const ghost = this.ghost, rw = this.rewind;
    if (ghost) { order.push(ghost); nCast = nFront = order.length; }
    this.nearCount.length = this.castCount.length = this.frontCount.length = this.meshes.length; this.frontCount.fill(0); this.nearCount.fill(0); this.castCount.fill(0);
    for (let oi = 0; oi < order.length; oi++) {
      const c = order[oi];
      const cl = this.classes[c.cls], m = this.meshes[c.cls];
      if (counts[c.cls] >= m.body.instanceMatrix.count) continue;
      const slot = counts[c.cls]++;
      const back = rw > 0 && c !== ghost ? rw * (c.path === this.rewindPath ? this.rewindV : c.v) : 0;
      const s = c.ps + (c.s - c.ps) * alpha - back, d0 = c.pd + (c.d - c.pd) * alpha, d = this.aside && c.path === this.aside.path ? this.moved(c.path, s, d0) : d0;
      const at = c.path.at(clamp(s, 0, c.path.len), d, AT);
      const slope = c.path.sample(clamp(s, 0, c.path.len), SP).slope;
      const yaw = back > 0 ? 0 : c.h - at.h;
      let size = s < 0 ? 0 : 1;                                   // (drawn back past the start of its road: not drawn)
      if (c.fresh) { c.born ??= time; const k = (time - c.born) / GROW_S; if (k >= 1 || k < 0) c.fresh = false; else size *= k; }
      this.sc.setScalar(size);
      this.e.set(Math.atan(slope), at.h + Math.PI + yaw, c.toss ? c.toss.roll : 0);
      this.q.setFromEuler(this.e);
      this.p3.set(at.x - ORIGIN.x, at.y + (this.rampView?.heightOffset(c) ?? 0) + (c.toss ? c.toss.lift : 0), at.z - ORIGIN.z);
      this.m4.compose(this.p3, this.q, this.sc);
      if (poses) { poses[c.cls].setMatrixAt(slot, this.m4); poses[c.cls].setColorAt(slot, c.color); }
      const hazards = c.stopT > 0, signal = blinkOn && (hazards || c.sig !== 0), away2 = near ? (this.p3.x - near.x) ** 2 + (this.p3.z - near.z) ** 2 : 0;
      // the nearest wear their detailed bodies (a little further out before they give them up again, so none flickers between the two)
      let kind: HeroKind | null = null;
      if (hero && size > 0 && away2 < (this.heroWas.has(c.id) ? HERO_REACH + 5 : HERO_REACH) ** 2 && (kind = hero.takes(cl.id))) {
        this.heroIds.add(c.id);
        const h = this.heroS, lit = !!c.cop && !c.lightsOff, b = this.beat, away = Math.sqrt(away2);
        b.red = b.blue = 0;
        if (lit) { if (this.dress?.beats) this.dress.beats(c.id, this.barsSteady, b); else { b.red = flash || this.barsSteady ? 1 : 0; b.blue = flash && !this.barsSteady ? 0 : 1; } }
        h.brake = c.acc < -0.9 || hazards ? 1 : 0; h.left = signal && (hazards || c.sig < 0) ? 1 : 0; h.right = signal && (hazards || c.sig > 0) ? 1 : 0;
        h.cop = lit; h.red = b.red; h.blue = b.blue; h.seed = c.id; h.blur = smoothstep(8, 26, c.v);
        hero.car(kind, this.m4, c.color, h, c.spin, away);
        if (lit) {
          hero.siren(this.p3.x, this.p3.y + this.barYs[c.cls] + 0.2, this.p3.z, away, b.red, b.blue);
          this.dress?.unit(c, this.m4, this.barYs[c.cls], BAR_Z, this.barsSteady, true);
        }
        continue;
      }
      const i = drawn[c.cls]++;
      if (oi < nNear) this.nearCount[c.cls] = drawn[c.cls];
      if (oi < nCast) this.castCount[c.cls] = drawn[c.cls];
      if (oi < nFront) this.frontCount[c.cls] = drawn[c.cls];
      m.body.setMatrixAt(i, this.m4); m.glass.setMatrixAt(i, this.m4); m.tail.setMatrixAt(i, this.m4); m.head.setMatrixAt(i, this.m4); m.trim?.setMatrixAt(i, this.m4);
      m.body.setColorAt(i, c.color);
      const brake = c.acc < -0.9 || hazards ? this.brakeLevel : 1;
      m.tail.instanceColor!.setXYZ(i, brake, brake, brake);
      this.wq.setFromAxisAngle(X_AXIS, -c.spin);
      S.set(1, cl.wheelR, cl.wheelR);
      for (let w = 0; w < cl.wheels.length; w++) {
        const hub = cl.wheels[w];
        this.w4.compose(V.set(hub[0], hub[1], hub[2]), this.wq, S);
        m.wheels.setMatrixAt(i * cl.wheels.length + w, this.w4.premultiply(this.m4));
      }
      if (c.cop && c.cls < 2 && near && away2 < DRIVER_M * DRIVER_M && this.drivers[c.cls].count < DRIVERS) this.drivers[c.cls].setMatrixAt(this.drivers[c.cls].count++, this.m4);
      if (c.cop && !c.lightsOff && this.dress) this.dress.unit(c, this.m4, this.barYs[c.cls], BAR_Z, this.barsSteady);
      else if (c.cop && !c.lightsOff && nb < 12) {
        // the light bar on the roof: red on the left, blue on the right, in turn
        const y = this.barYs[c.cls];
        this.w4.compose(V.set(-0.36, y, BAR_Z), IDQ, flash || this.barsSteady ? ONE : ZERO); this.bars.red.setMatrixAt(nb, this.w4.premultiply(this.m4));
        this.w4.compose(V.set(0.36, y, BAR_Z), IDQ, flash && !this.barsSteady ? ZERO : ONE); this.bars.blue.setMatrixAt(nb, this.w4.premultiply(this.m4));
        this.w4.compose(V.set(0, y, BAR_Z), IDQ, ONE).premultiply(this.m4); this.bars.foot.setMatrixAt(nb, this.w4); this.bars.core.setMatrixAt(nb, this.w4);
        nb++;
      }
      for (let k = 0; k < 2; k++) {
        const on = blinkOn && (hazards || (c.sig !== 0 && (k === 0 ? c.sig < 0 : c.sig > 0)));
        const [x, y, z] = cl.blink[k];
        this.w4.compose(V.set(x, y, z), IDQ, on ? ONE : ZERO);
        m.blink.setMatrixAt(i * 2 + k, this.w4.premultiply(this.m4));
      }
    }
    this.bars.red.count = this.bars.blue.count = this.bars.foot.count = this.bars.core.count = nb;
    for (let k = 0; k < this.meshes.length; k++) {
      if (poses) poses[k].count = counts[k];
      this.show(k, drawn[k]);
    }
    hero?.end();
    this.driverTris = 0; for (const m of this.drivers) this.driverTris += (m.count * m.geometry.attributes.position.count) / 3;
    for (const { mesh, attr, range } of this.uploads) {
      if (!mesh.count) continue;
      range.count = mesh.count * attr.itemSize;
      attr.updateRanges[0] = range;
      attr.needsUpdate = true;
    }
  }
}
const AT = { x: 0, y: 0, z: 0, h: 0 }, AT2 = { x: 0, y: 0, z: 0, h: 0 }, PR = { s: 0, d: 0 };
const SP = { x: 0, y: 0, z: 0, h: 0, k: 0, slope: 0 };
const X_AXIS = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3(), S = new THREE.Vector3(), IDQ = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(0, 0, 0);
