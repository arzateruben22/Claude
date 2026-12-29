// The player's car: the garage cars from the realism preview (src/preview: four of our own designs with clearcoat
// paint, a real dashboard and tachometer per car, and the driver's anatomical hands on the wheel), on a sprung body
// that pitches under acceleration and braking, rolls in corners and buzzes with the engine, with wheels that spin
// and steer, headlight beams, tail lights that brighten on the brakes, and the game's camera anchors. The OC Hypercar
// also blinks its turn signals (lane changes, and hard steering at low speed), lights its reversing lamps and spreads
// a red haze round its thin tail bar on the brakes; its
// driver sits lower, further in and further forward (car-shape seatOffset), so its eye and hands move with the seat.
//
// configure() builds or rebuilds only what changed: the car and its cockpit (car id, quality or mirrors), the paint,
// the hands (driver look, presentation, nails). Quality 'phone' is the lighter build, 'high' the full desktop look.
// Mirrors 'live' renders the scene into the rear-view and the driver's door mirror (one extra low-resolution render a
// frame, the two alternating; only from the driver's seat), 'env' shows the sky's environment map in them. The
// rear-view renders the world without this car (body, cabin, hands, wheels): through the bulkhead window a
// mid-engine car's rear-view shows its own engine cover and wing, so it is drawn as a rear camera, the road and the
// traffic behind filling the glass. The door mirror keeps the car's flank in view.

import * as THREE from 'three';
import { wiped } from '../render/own-pixels';
import { DISSOLVE, dissolvable } from './dissolve';
import { carFinish, fitPlate } from '../../ultra/finish';
import { buildCar, carPaint, rearLacquer, caliperMaterials, SWITCHED_LAMPS } from '../../preview/car';
import type { PaintFinish, CaliperLook } from '../../preview/car';
import type { Cockpit } from '../../preview/cockpit';
import { cockpitFor, rimFor } from '../../preview/cockpits';
import type { DashReadout } from '../../preview/car-dash';
import { Splasher } from '../splasher';
import { CabinMirror } from './CabinMirror';
import { buildDriverArms, DriverArms, HandPose } from '../../preview/hands';
import type { ArmStep } from '../../preview/hands-step';
import type { CabinStep } from '../CabinStep';
import { sameOutfit, type Selection } from '../../ultra/wardrobe/outfits';
import { buildBlockyArms, armLookOf, BLOCKY_HANDS, type BlockyArmsOptions } from '../../onfoot/blocky/arms';
import { buildPictureArms, usesPicture } from '../../onfoot/blocky/picture-arms';
import { CUTS } from '../../onfoot/blocky/cast-hands';
import { addWheel, type WheelStyle } from '../../preview/car-wheel';
import { Kit, mat } from '../../preview/car-kit';
import { bodyFor } from '../../preview/car-body';
import type { CarBody } from '../../preview/car-body';
import { CarId, shapeFor, rearR, seatOffset } from '../../preview/car-shape';
import { FOUNDER_CAR, plaqueNumber } from '../founder';
import { EYE, WHEEL_MAX } from '../../preview/spec';
import { WAKE, WAKE_SECONDS, wakeAt } from '../../preview/car-wake';
import { scarlattaGrip } from '../../preview/scarlatta-wheel';
import { scarlattaCabinLight } from '../../preview/scarlatta-cabin';
import { armsFill, armsNeon, setCabinFill, setCabinDay, setTailFill, tailFill, TAIL_FILL_NIGHT, type CabinSun } from '../../preview/cabin-light';
import { glowTex } from '../../preview/car-tex';
// the hypercar's air-pressure gauge (the cockpit's frame): its own interior (cockpit.ts 'hyper', M2) keeps a gauge pod
// on the dash top right of the binnacle (Cockpit.gaugeAt), and the display sits in it behind the pod's glass. With no
// pod, it falls back to the shared binnacle: over the left-hand display beside the tachometer (the binnacle at
// (-0.37, 0.835, -0.62) tilted -0.41, the display 0.158 m left of the tach and turned 0.2 toward the driver)
const GAUGE_M = mat(-0.37, 0.835, -0.62, -0.41).multiply(mat(-0.158, -0.004, -0.0055, 0, 0.2, 0));
import { CarPhysics, SPEC } from './Physics';
import { jetCone } from './ThrustJets';
import { ORIGIN } from '../world/Path';
import type { Path } from '../world/Path';
import { beamPool, BEAM_POOL } from '../textures';
import type { DriverLook, Presentation } from '../drivers';
import { clamp, damp, lerp, smoothstep } from '../util';
import { profileOf } from '../settings';
import { applyPearl } from '../../ultra/pearl';
import { AURORA, bodyRow, type BodyRow, type CoachBody, type Worn } from '../../ultra/atelier';
import { Hover } from './hover';
import { buildCarDoor, doorOutline, type CarDoor, type DoorKind } from '../../preview/car-doors';

export type CarQuality = 'phone' | 'high';
export type MirrorMode = 'live' | 'env';
// finish: a store paint's finish (gloss, metallic, satin, pearl); null or absent is the car's factory metallic flake
// wheel: the garage's rim style (cars.ts WHEELS); absent, the car's own
export interface CarConfig { wardrobe?: Selection; car: CarId; paint: number; finish?: PaintFinish | null; /** brake calipers in another colour (a store finish's matching calipers); absent: the car's own */ caliper?: CaliperLook | null; quality: CarQuality; /** the shape seen from outside (the body and the wheels) in its own quality: the menu's car has the full model's whatever the driving setting; absent: `quality`, which its materials keep */ outside?: CarQuality; mirrors: MirrorMode; look: DriverLook; presentation: Presentation; nails: number | null; wheel?: WheelStyle; edition?: 'founder' | 'standard'; /** the chosen character (cast.ts id; the blocky hands' sleeves, watch and rings are its sheet's), null without one */ character?: string | null; /** the founder's number (the Founder Edition's plaques and its wheel's emblem are built from it), null without one */ serial?: number | null }
// paused: the game is paused (the hands' off-wheel blend and wave hold still)
// handling, tank and tcs feed the sport steering wheel's displays: the handling value (its profile on the left dial),
// the hypercar's Thrust tank (0..1) and whether the traction control is on (the right dial)
export interface CockpitState { delta: number; rpm: number; gear: number; auto: boolean; limiter: boolean; speed: number; throttle: number; brake: number; paused?: boolean; handling?: number; tank?: number; tcs?: boolean; abs?: boolean; ax?: number; ay?: number }

// the exterior's parts that only make sense from outside: the tinted glass and the dark cabin silhouette behind it
// (cars pass 1, the owner from the OC Hypercar's seat, 2026-12-01: "Fix the hood too from this pov on both retro and
// ultra mode": and the bonnet's louvre blades and their frames (the hypercar's alone). From the driver's eye they lie
// edge-on, a few pixels each, and drew as ragged stair-stepped stripes on Ultra and as grey streaks with white shards
// on Retro; without them each vent reads from the seat as its clean dark well. Two draw calls fewer from the seat)
const OUTSIDE_ONLY = ['glass', 'frit', 'interior', 'seatSil', 'louvre', 'louvreFrame'];
// the beam pool strip: rows along its length (the road's profile is sampled at each), its height above the road,
// and the light it adds at full (linear, before the tone map: the night road sits near 0.003, a lit lane near 0.2)
const POOL_ROWS = 14, POOL_LIFT = 0.025, POOL_LEVEL = 0.18;
// turn signals: 90 flashes a minute (1.5 Hz, lit for half of each). Calculated, not on every touch of the steering
// (owner, 2026-12-06: "it shouldn't be blinking all the time when pressing the right key or right button"):
// - a lane change: above SIG_MIN m/s, moving sideways along the road faster than SIG_RATE m/s for SIG_ARM s, toward
//   a lane line it will reach within SIG_TTL s at that rate and is already within SIG_NEAR m of (the car's side over
//   it, about 0.4 m over for this width: a quick correction that stops short never signals; a line between two lanes: drifting toward the road's edge
//   or wall is not a lane change). Once on it flashes at least SIG_FLASHES times, stays on while the move goes
//   on, and cancels itself when the car settles (sideways slower than SIG_SETTLE m/s) or turns back.
// - a turn: below SIG_SLOW m/s, the front wheels past SIG_LOCK rad; it cancels itself, as a real
//   stalk does, when the wheel comes back inside SIG_BACK rad (armed after SIG_TURN_ARM s).
// Small corrections, weaving inside a lane, curves (the offset is measured along the road) and reversing never
// signal.
const outsideOf = (c: CarConfig): CarQuality => c.outside ?? c.quality;
const GEARS = ['N', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];   // gear words without a string a frame
/** the drawn wheel's angles (rad): it follows the steering ratio exactly up to the knee, then eases into the maximum
 *  (updateCockpit says why) */
const WHEEL_KNEE = 0.39;
const SIG_HZ = 1.5, SIG_RATE = 0.7, SIG_ARM = 0.4, SIG_TTL = 1.2, SIG_FLASHES = 3, SIG_SETTLE = 0.3, SIG_MIN = 6;
const SIG_LOCK = 0.25, SIG_BACK = 0.1, SIG_SLOW = 10, SIG_TURN_ARM = 0.3, SIG_NEAR = 0.6;

function disposeGeometry(o: THREE.Object3D) {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });   // materials are shared caches
  o.parent?.remove(o);
}

// (cars pass 1, 2026-12-01) the tail lamps at night: on Low (no bloom) a tail lamp is a red line one or two pixels tall
// from the chase camera, and a car's rear read unlit at 8 m. A soft red haze over each side's lamps (its quad a little
// larger than the lamps' own box on that side, 12 mm behind the tail, in the brake haze's glow map), shown from dusk
// (PlayerCar.setHeadlights) and stronger on the brakes. One mesh, four triangles, one draw call at night, none by day.
// The OC Hypercar and the Rovente have none: the hypercar's tail bar and brake haze and the Rovente's chevrons and their
// brake haze are their own (the owner's references and sheet; a haze over the chevrons blurred them into two red bars)
const TAIL_GLOW = { night: 0.55, brake: 1.0 };
// (the cars 2026-12-16 garage pass: padX, how much wider than the lamps' box each side's haze is. The Vela E's line wraps
// round the tail's corners onto the sides, so its box already reaches the body's edge and the 14 cm haze stood 7-17 px
// past the body's outline at night from the chase camera: its haze stays 2 cm inside the box)
function tailGlowFor(ext: THREE.Object3D, padX = 0.14): THREE.Mesh | null {
  const tail = ext.getObjectByName('tail') as THREE.Mesh | undefined;
  if (!tail?.isMesh) return null;
  ext.updateMatrixWorld(true);
  const toExt = new THREE.Matrix4().copy(ext.matrixWorld).invert().multiply(tail.matrixWorld);
  const pos = tail.geometry.attributes.position, v = new THREE.Vector3(), quads: THREE.BufferGeometry[] = [];
  for (const sd of [-1, 1]) {
    const box = new THREE.Box3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(toExt); if (v.x * sd > 0.05) box.expandByPoint(v); }
    if (box.isEmpty()) continue;
    const q = new THREE.PlaneGeometry(box.max.x - box.min.x + padX, Math.max(0.04, box.max.y - box.min.y) + 0.12);
    q.translate((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.max.z + 0.012);
    quads.push(q);
  }
  if (!quads.length) return null;
  const idx: number[] = [], P: number[] = [], U: number[] = [];
  for (const q of quads) { const o = P.length / 3; P.push(...(q.attributes.position.array as Float32Array)); U.push(...(q.attributes.uv.array as Float32Array)); for (const k of q.index!.array) idx.push(o + k); q.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(idx);
  // (marked as a decal, polygonOffset, a unit nearer: the Retro style puts an additive film that isn't one away, and draws
  // a decal glow in four hard steps, as it does the headlights' pool (render/style.ts glow); measured: without it the haze
  // never showed on Retro Low)
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.09, 0.06), map: glowTex(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -1 }));
  m.name = 'tailGlow'; m.visible = false; m.renderOrder = 2;
  return m;
}

// the distances (m) along the sun's ray from the driver's arms at which PlayerCar.updateSunShade asks for a deck overhead
const SUN_MARCH = [3, 9, 16, 25];
/** what updateSunShade asks of the road network (Network) */
export interface SunDecks {
  overpassAt(x: number, z: number, y0: number, y1: number, margin: number): unknown;
  pavedAt(x: number, z: number, y0: number, y1: number, self: null, margin: number): unknown;
}

// The Retro style's hard shadows (one 1024 map over 44 m: 4.3 cm texels, cut at one half) drew the cabin's own parts
// (the wheel, the binnacle's lip, the dash, the arms; and the body's low trims, below) onto the cabin as toothed black shapes 20-30 pixels a step from
// the seat, and they crawled and flipped every frame as the car moved across the map's texels (the owner's iPhone,
// 2026-11-24, "flickers or pixels" on Retro Low). The cabin and the arms are marked here and cast nothing while the
// Retro style is on (render/style.ts Stylizer); the body's shell (roof, pillars, doors) and the world still shade the
// cabin, and the arms keep their own sun test (updateSunShade).
function noRetroCast(root: THREE.Object3D) { root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.userData.retroNoCast = true; }); }

const ROUND_FILL = 4;   // the cabin's own light at night in a Cops & Robbers round, times every other drive's

/** m an ability's push stops short by in the cars whose windscreen posts come back over the wheel (arms.ts `near`) */
const NEAR: Record<string, number> = { 'rossini-scarlatta': 0.16, 'oc-hyper': 0.16 };
/** Chad's hand on the sill as he gets out: flat on it, above its roll, the fingers along it (hands-step.ts) */
const FLAT_ON_SILL = { up: 0.03, len: new THREE.Vector3(-0.2, -0.04, -0.97) };

export class PlayerCar {
  readonly root = new THREE.Group();          // position, heading, the road's grade
  readonly body = new THREE.Group();          // sprung: pitch, roll, heave, vibration
  readonly eye = new THREE.Object3D();
  readonly eyeNudge = new THREE.Vector3();          // the part of the eye's offset that is the seat camera's nudge (car-shape eyeNudge)
  seatPitchL = -0.085;                               // the seat camera's landscape and desktop pitch (car-shape seatPitchL)
  seatFov: [number, number] = [0, 0];                // the seat camera's extra field of view, portrait and landscape (car-shape seatFov)
  readonly hood = new THREE.Object3D();
  readonly rear = new THREE.Object3D();
  readonly beams: THREE.SpotLight[] = [];     // two headlamp beams, off by day: they light the traffic and the walls
  private armsAt = new THREE.Vector3();       // where the driver's arms sit (the seat's offset from the shared frame)
  readonly pool: THREE.Mesh;                  // the painted low-beam pool on the road ahead, laid on the road's profile
  stats = { buildMs: 0, carMs: 0, cockpitMs: 0, handsMs: 0 };

  private cfg: CarConfig | null = null;
  private plaque = '';                 // the number on the cockpit's plaques as built ('': a car without them)
  private exterior: THREE.Group | null = null;
  private custom: Worn | '' = '';
  /** the body made for this car and worn over it (ultra/atelier.ts BODIES), or null */
  private shell: CoachBody | null = null;
  private row: BodyRow | null = null;
  /** the body is a coach-built one (its own cabin inside; the seat's is the donor's) */
  get coach() { return !!this.shell; }
  /** a body that floats: its height, its bob and what lies on the road under it (hover.ts); null on wheels */
  hover: Hover | null = null;
  private parked = false;
  /** (Game, each frame) a floating body settles while you are parked; the road's wetness under it; reduced motion */
  rest(parked: boolean, wet: number, calm: boolean, now = false) {
    this.parked = parked; const h = this.hover; if (!h) return;
    h.parked = parked; h.wet = wet; h.calm = calm; if (now) h.place();
  }
  /** the driver's door that opens at Get out and Drive on (preview/car-doors.ts); hidden while shut */
  door: CarDoor | null = null;
  private doorKind: DoorKind = 'swing';
  /** the driver's doorway's rear edge at the belt, z in the car's frame (CabinStep.doorRear) */
  get doorRear() { return this.row?.doorRear ?? (this.cfg ? doorOutline(this.cfg.car).rt[0] : Infinity); }
  /** the kind the next build gives the driver's door (Game: atelier carDoorKind) */
  planDoor(kind: DoorKind) { this.doorKind = kind; }
  /** the leaf's lip, which joins it to the cockpit's door card (car-doors.ts): shown and hidden with the cockpit */
  private doorLip: THREE.Object3D | null = null;
  private fitDoor(c: CarConfig) {
    if (this.door) { this.door.dispose(); this.door = null; }
    this.doorLip = null;
    if (!this.exterior) return;
    const mirror = (this.exterior.userData.doorMirror as THREE.Object3D | undefined) ?? null;
    const stock = buildCarDoor(c.car, this.doorKind, this.mats, c.quality, mirror, this.exterior, this.exterior);
    this.exterior.add(stock.group);
    // (the Vespera's door is a leaf of its own body, already under it (src/ultra/vespera.ts); the seat sees the stock
    // body, so the stock door opens there with it)
    if (this.shell) { this.door = this.shell.door; this.shell.door.partner = stock; if (this.shell.seat) stock.group.visible = false; this.shell.door.ground?.(); } else this.door = stock;
    // the cockpit's own door card and side glass (and the live door mirror) swing with the leaf: the door is seen to
    // open from the seat (repair round, 2026-12-21)
    if (this.interior?.door) stock.follow(this.interior.door, this.interior.group);
    this.doorLip = stock.group.getObjectByName('door-lip') ?? null;
  }
  // Parking (2026-12-21, "super smooth"): the stop itself is in place (the bay is where you tapped Park: anaheim-park
  // asserts the car does not move after the tap), so the body takes the stop as a car does: its nose dips on the
  // springs as the brakes take the last of the speed and rises back past level, a visible pitch (about 0.9 degrees
  // from a 1.9 m/s roll; repair round: the first version's 0.16 degrees was invisible), eased in and out by the
  // springs' own damping. settleT runs the brakes' load (a target for the pitch spring) for SETTLE_S.
  private settleK = 0; private settleT = 0;
  settle(speed: number) {
    const v = Math.min(2.5, Math.abs(speed));
    this.settleK = 0.004 + 0.0065 * v; this.settleT = 0;
    this.sus.hv -= 0.01 + 0.006 * v;
  }
  private pearl: ReturnType<typeof applyPearl> | null = null;
  // Rebuild only when the selected style changes, not on every wallet change.
  planBodywork(next: Worn | '') {
    if (this.custom !== next) { this.custom = next; this.row = bodyRow(next); this.cfg = null; }
  }
  releaseBodywork(){
    this.pearl?.dispose(); this.pearl=null;
    this.hover=null;
    if(this.shell){disposeGeometry(this.shell.group);if(this.shell.ground)disposeGeometry(this.shell.ground);if(this.shell.seat)disposeGeometry(this.shell.seat);this.shell.dispose();this.shell=null;}
  }
  private interior: Cockpit | null = null;
  private arms: DriverArms | null = null;
  private mats: Record<string, THREE.Material> = {};
  private outsideParts: THREE.Object3D[] = [];
  /** the skin tone last given to the arms' setTone (the regression check reads it through armsLook) */
  // whoever drives, as the outside sees them through a clear canopy (ultra/halo-driver.ts); null on every other body
  private sitter: { group: THREE.Group; dispose(): void } | null = null; private sitting = 0; private outside = false; private away = false;
  private seatSomebody(c: CarConfig) {
    const n = ++this.sitting, load = this.row?.driver; this.sitter?.dispose(); this.sitter = null; if (!load) return;
    void load().then((m) => {
      if (n !== this.sitting || !this.shell) return;
      this.sitter = m.seatDriver({ character: c.character, look: c.look, presentation: c.presentation, wardrobe: c.wardrobe, high: c.quality === 'high' });
      this.sitter.group.visible = this.outside && !this.away; this.body.add(this.sitter.group); this.setMirrorExclusions();
    }).catch(() => { /* (its code did not load: the seat stays as it was) */ });
  }
  private armsTone = -1;
  /** what the driver's arms show now: the look they were built with and the tone set on them (tests) */
  /** the driver's arms as they are drawn (another driver or other sleeves: other ones) */
  get armMeshes(): THREE.Object3D[] { return this.arms?.group.children.filter((o) => (o as THREE.Mesh).isMesh) ?? []; }
  /** (tests) where the driver's hands hold the rim: the middle of each grip, the arms' frame (hands.ts DriverArms.grip) */
  get armsGrip() { return this.arms ? { right: this.arms.grip.right.toArray(), left: this.arms.grip.left.toArray() } : null; }
  get armsLook() { return this.cfg ? { ...this.cfg.look, tone: this.armsTone, presentation: this.cfg.presentation, nails: this.cfg.nails } : null; }
  private wheels: { steer: THREE.Group; spin: THREE.Group; front: boolean; r: number }[] = [];   // r: the tyre's radius
  // the OC Hypercar's Thrust Hop jets: its two diffuser nozzles (markers on the sprung body, for the jets) and the
  // compressed-air pressure gauge on its dash (a small canvas display, redrawn only when what it shows changes)
  private nozzles: THREE.Object3D[] = [];
  private nozzleOut = [new THREE.Vector3(), new THREE.Vector3()];
  // (`step`: the bar it counts in; `period`: the least time between redraws. The phone build counts in 10 bar at most 4
  // times a second, High in 5 bar at most 10 times)
  private gauge: { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; key: number; wait: number; draws: number; step: number; period: number } | null = null;
  // the OC Hypercar's LED wake-up (Founder Edition): seconds into the sweep (car-wake.ts; steady past WAKE_SECONDS).
  // wakeHold (tests and proof frames): hold the sweep at that time instead of running it
  private wakeT = 99;
  wakeHold: number | null = null;
  private wheelAngle = 0;
  private sus = { p: 0, pv: 0, r: 0, rv: 0, h: 0, hv: 0 };
  // the switched lamps (the hypercar's): its turn signals, reversing lamps and the stop light's haze, shown only while lit
  private lamps: { L: THREE.Object3D | null; R: THREE.Object3D | null; rev: THREE.Object3D | null; glow: THREE.Object3D | null } = { L: null, R: null, rev: null, glow: null };
  // the signals, stepped with the physics (snapshot): the simulation's clock, the lateral rate along the road, how
  // long it has pointed one way, which side is signalling (-1 left, 1 right) and until when, the flash phase's start
  // (why: 'lane' or 'turn', what lit it, so each cancels by its own rule)
  private sig = { t: 0, d: 0, s: 0, rate: 0, arm: 0, armSide: 0, side: 0, until: 0, t0: 0, why: '' as '' | 'lane' | 'turn', turnArm: 0 };
  private lit = { signal: 0, blink: false, reverse: false, brake: false };
  // the tail lamps' night haze (tailGlowFor) and the headlamps' level it follows (setHeadlights: 0 by day, 1 at night)
  private ember: THREE.Object3D | null = null;
  private tailGlow: THREE.Mesh | null = null;
  private lampsOn = 0;
  private lastJoint = 0;
  // previous and current physics poses, for interpolation
  private prev = { x: 0, y: 0, z: 0, psi: 0 };
  private cur = { x: 0, y: 0, z: 0, psi: 0 };

  constructor() {
    this.root.rotation.order = 'YXZ';
    // A narrow, soft cone aimed a touch above level: the road under the bumper sits outside it, so the beams reach
    // the traffic and the walls ahead without flooding the first metres of road (a spot's 1/d² × grazing incidence
    // would paint a blown-out blob there). The pool the beams leave on the road is the painted strip below.
    for (const s of [-1, 1]) {
      const b = new THREE.SpotLight(0xfff4e6, 0, 170, 0.2, 0.88, 1.2);
      b.position.set(s * 0.62, 0.55, -2.2); b.target.position.set(s * 0.62, 0.9, -70);
      b.castShadow = false; b.visible = false;
      this.root.add(b, b.target); this.beams.push(b);
    }
    {
      const { w, near, far } = BEAM_POOL, n = POOL_ROWS, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx: number[] = [];
      for (let i = 0; i < n; i++) {
        const k = near + ((far - near) * i) / (n - 1), v = i / (n - 1);
        pos.set([-w / 2, 0, -k, w / 2, 0, -k], i * 6); uv.set([0, v, 1, v], i * 4);
        if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.MeshBasicMaterial({ map: beamPool(), color: new THREE.Color(POOL_LEVEL, POOL_LEVEL, POOL_LEVEL), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this.pool = new THREE.Mesh(g, m); this.pool.frustumCulled = false; this.pool.visible = false; this.pool.renderOrder = -1;
      this.root.add(this.pool);
    }
    this.root.add(this.body);
    this.eye.position.copy(EYE); this.body.add(this.eye);
    this.hood.position.set(0, 1.0, -1.45); this.body.add(this.hood);
    this.rear.position.set(0, 1.15, 2.6); this.rear.rotation.y = Math.PI; this.root.add(this.rear);
  }

  get config() { return this.cfg; }
  /** the materials of what shows from outside (the body, its glass and lamps, the wheels), not the cabin's or the
   *  arms': what the reflection probe's map goes on (render/probe.ts) */
  outsideMaterials(out = new Set<THREE.Material>()): Set<THREE.Material> {
    const skip: (THREE.Object3D | undefined)[] = [this.interior?.group, this.arms?.group];
    const walk = (o: THREE.Object3D) => {
      if (skip.includes(o)) return;
      const m = (o as THREE.Mesh).material;
      if (m) for (const x of Array.isArray(m) ? m : [m]) out.add(x);
      for (const c of o.children) walk(c);
    };
    walk(this.root);
    return out;
  }

  /** Select only polished cabin trim. The windscreen and dials keep their calibrated lighting. */
  trimMaterials(out: Set<THREE.Material>) {
    const mats = this.interior?.group.userData.materials as Record<string, THREE.Material> | undefined;
    if (mats) for (const key of ['alu', 'wheelAlu', 'chrome', 'hubBezel', 'anod', 'gloss']) if (mats[key]) out.add(mats[key]);
  }

  /** what of the car `c` makes anew: the whole car (another one, another quality, another number on its plaques), the driver's arms */
  private anew(c: CarConfig) {
    const o = this.cfg, plaque = c.car === FOUNDER_CAR && c.edition !== 'standard' ? plaqueNumber() : '';
    const carChanged = !o || o.car !== c.car || o.quality !== c.quality || o.mirrors !== c.mirrors || o.edition !== c.edition || (o.serial ?? null) !== (c.serial ?? null) || plaque !== this.plaque;
    // a new skin tone alone (another character of the same presentation and sleeves) goes through the hands' public
    // setTone; anything else about the arms rebuilds them
    const handsChanged = carChanged || (BLOCKY_HANDS && !sameOutfit(o!.wardrobe,c.wardrobe)) || o!.presentation !== c.presentation || o!.nails !== c.nails || JSON.stringify({ ...o!.look, skin: 0 }) !== JSON.stringify({ ...c.look, skin: 0 }) || (BLOCKY_HANDS && (o!.character ?? null) !== (c.character ?? null));
    return { plaque, carChanged, handsChanged };
  }
  /** would `c`, in the bodywork `body`, build the driver's arms again (up to half a second on a phone)? */
  buildsArms(c: CarConfig, body = this.custom) { return body !== this.custom || this.anew(c).handsChanged; }
  /** every place the hands can go in a drive is cut now (arms.ts ready) */
  armsReady() { this.arms?.ready?.(); }
  /** (tests/hands-cover.mjs) the count of hands and places cut so far */
  readonly handCuts = CUTS;

  // build what changed
  configure(c: CarConfig) {
    const trim = carFinish();
    if (trim.paint) c = { ...c, paint: trim.paint.hex, finish: trim.paint.finish };
    const o = this.cfg, { plaque, carChanged, handsChanged } = this.anew(c);
    // (a Founder Edition's number is cut into its plaques and its wheel's emblem: when it changes, by a restore or a refund, they are made again)
    this.plaque = plaque;
    // (the menu's full model on, or off as a drive starts: the body and the wheels alone; the cabin and the arms stay)
    const outsideChanged = !carChanged && outsideOf(o!) !== outsideOf(c), rebuilt = carChanged || outsideChanged;
    const paintChanged = !rebuilt && (o!.paint !== c.paint || JSON.stringify(o!.finish ?? null) !== JSON.stringify(c.finish ?? null));
    const calKey = (x?: CaliperLook | null) => (x ? `${x.hex}${x.metal ? 'm' : ''}` : '');
    const caliperChanged = !rebuilt && calKey(o!.caliper) !== calKey(c.caliper);
    const wheelsChanged = !rebuilt && (o!.wheel !== c.wheel || caliperChanged);
    const toneChanged = !handsChanged && o!.look.skin !== c.look.skin;
    this.cfg = c;
    const t0 = performance.now();
    if (rebuilt) { this.buildCarAndCockpit(c, carChanged); if (c.finish) this.setPaint(c.paint, c.finish); }
    else if (paintChanged) this.setPaint(c.paint, c.finish ?? null);
    if (this.exterior) fitPlate(this.exterior, c.car, trim.tag);
    if (!carChanged && this.shell) fitPlate(this.shell.group, c.car, trim.tag);
    if (caliperChanged) this.setCaliper(c);   // (the calipers are on the wheels: rebuilt just below)
    if (wheelsChanged) this.buildWheels(c);   // the garage's Wheels tab, or new calipers: only the four wheels are rebuilt
    if (handsChanged) this.buildHands(c);
    else if (toneChanged && this.arms) { this.arms.setTone(c.look.skin); this.armsTone = c.look.skin; }
    if (rebuilt && this.exterior) {
      if(this.custom===AURORA)this.pearl=applyPearl(this.exterior,c.car,c.quality,true);
      if(this.row){
        this.setPaint(this.row.paint.hex);
        this.shell=this.row.build(outsideOf(c)==='high',true);
        this.body.add(this.shell.group); if(this.shell.seat)this.body.add(this.shell.seat);
        // (Retro: the hidden Tempesta's carbon and dark trim still drew hard shadows, blobs and dots over the red carpet)
        this.exterior.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o.name === 'carbon' || o.name === 'dark')) o.userData.retroNoCast = true; });
        const shadow=this.exterior.getObjectByName('contact-shadow');
        // (a floating body's own shadow lies on the road beside the sprung body; the donor's has its wheels in it)
        if(this.row.hover&&this.shell.ground){this.root.add(this.shell.ground);if(shadow)shadow.visible=false;this.hover=new Hover(this.row.hover,this.shell,this.parked);}
        else if(shadow)this.shell.group.add(shadow);
        fitPlate(this.shell.group,c.car,trim.tag);
      }
    }
    // (the outside alone rebuilt too, as the menu's full model comes off for a drive: the door hangs on that body)
    if (rebuilt || (this.door && this.door.kind !== this.doorKind)) this.fitDoor(c);
    if (rebuilt || handsChanged || toneChanged) this.seatSomebody(c);
    this.setMirrorExclusions();
    this.stats.buildMs = Math.round(performance.now() - t0);
  }

  // the rear-view renders the world without this car; the door mirror sees the flank, so it hides nothing
  private setMirrorExclusions() {
    const rv = this.interior?.mirrors.find((m) => m.name === 'rear-view-mirror');
    if (!rv) return;
    const own: (THREE.Object3D | null | undefined)[] = [this.exterior, this.shell?.group, this.shell?.ground, this.shell?.seat, this.sitter?.group, this.interior!.group, this.arms?.group, ...this.wheels.map((w) => w.steer)];
    rv.hide = own.filter((o): o is THREE.Object3D => !!o);
  }

  // (`cabin` false: the outside alone, in another quality; the cockpit stays as it is)
  private buildCarAndCockpit(c: CarConfig, cabin = true) {
    if (this.door) { this.door.dispose(); this.door = null; }   // (its mirror goes back on the old body, and out with it)
    this.releaseBodywork();
    if (this.exterior) disposeGeometry(this.exterior);
    this.restoreCabinLight();
    if (cabin && this.interior) { for (const m of this.interior.mirrors) m.dispose(); disposeGeometry(this.interior.group); }
    let t = performance.now();
    const ext = buildCar({ car: c.car, paint: c.paint, quality: outsideOf(c), materials: c.quality, cabin: 'full', wheels: false, edition: c.edition, doorMirror: true, ...(this.row?.hover ? { wipers: false, liquid: true } : {}) });   // (the seat's bonnet under a floating body: the OC Halo has no wipers, and two bars lay across its one pane)
    this.stats.carMs = Math.round(performance.now() - t);
    this.exterior = ext; this.body.add(ext);
    // (and the body's low trims, wholly under the cabin's floor: the Brio's carbon sills and splitter drew leaf-shaped
    // blobs into its footwell that changed every frame; the car's shadow on the road is the shell's and the wheels')
    ext.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.castShadow) return; m.geometry.computeBoundingBox(); if (m.geometry.boundingBox!.max.y < 0.5) m.userData.retroNoCast = true; });
    this.mats = ext.userData.materials as Record<string, THREE.Material>;
    this.outsideParts = OUTSIDE_ONLY.map((k) => ext.getObjectByName(k)).filter((x): x is THREE.Object3D => !!x);
    t = performance.now();
    const ck = cabin || !this.interior ? cockpitFor(this.custom, { car: c.car, paint: c.paint, quality: c.quality, mirrors: c.mirrors, body: false, edition: c.edition, ...(typeof c.serial === 'number' ? { serial: c.serial, plaque: plaqueNumber(c.serial) } : {}) }) : this.interior;
    if (ck !== this.interior) {
      this.stats.cockpitMs = Math.round(performance.now() - t);
      this.interior = ck; this.body.add(ck.group);
      this.midMirror = this.cabinMirror.fit(ck.group);
      noRetroCast(ck.group);
      ck.wheel.rotation.z = this.wheelAngle;
      if (this.still) ck.wake?.(true);                            // (rebuilt in a drive, as for another quality: reduced motion still holds)
    }
    const B = bodyFor(c.car), P = shapeFor(c.car);
    this.buildSunOccluder(B, ck);
    // the driver's eye (the hypercar's sits lower, further in and forward), and the headlamp beams from this car's lamps
    this.seatPitchL = P.seatPitchL ?? -0.085;
    this.seatFov = P.seatFov ?? [0, 0];
    this.eyeNudge.set(...(P.eyeNudge ?? [0, 0, 0])); this.eye.position.copy(B.eye).add(this.eyeNudge); this.hood.position.set(0, P.hoodY ?? 1.0, -1.45);
    this.beams.forEach((b, i) => { const s = i ? 1 : -1; b.position.set(s * B.beamAt.x, B.beamAt.y, B.beamAt.z); b.target.position.set(s * B.beamAt.x, 0.9, -70); });
    // the beams' colour: warm white (halogen-like) for the Rossinis and the Vela; the hypercar's ice-blue LED blades
    // throw a cool white-blue, and their pool on the road takes the same cast (the other cars' stays as it was)
    // (the Rovente has gold strips but warm-white block headlamps, 2026-12-01: its beams are the warm white too)
    const ice = !!P.led && P.headStyle === 'blade' && c.edition !== 'standard';     // the earned (standard) hypercar's beams are neutral: the cool cast is Founder Ice's
    const beamC = ice ? 0xd4e8ff : 0xfff4e6, poolC = ice ? [0.86, 0.94, 1.0] : [1, 1, 1];
    for (const b of this.beams) b.color.setHex(beamC);
    (this.pool.material as THREE.MeshBasicMaterial).color.setRGB(POOL_LEVEL * poolC[0], POOL_LEVEL * poolC[1], POOL_LEVEL * poolC[2]);
    this.lamps = { L: ext.getObjectByName('sigL') ?? null, R: ext.getObjectByName('sigR') ?? null, rev: ext.getObjectByName('reverse') ?? null, glow: ext.getObjectByName('brakeGlow') ?? null };
    (this.tailGlow?.material as THREE.Material | undefined)?.dispose();
    this.ember = ext.getObjectByName('ember') ?? null;
    this.tailGlow = c.car === 'oc-hyper' || P.chevrons ? null : tailGlowFor(ext, c.car === 'vela-e' ? -0.04 : 0.14);
    if (this.tailGlow) ext.add(this.tailGlow);
    // (the cars and cabins at night, item 2) the Rovente's chevrons light its lower at night on the realistic looks: the
    // grille's mesh, the carbon and the diffuser under them take a red spill from a point between the chevrons, behind
    // the tail (cabin-light.ts tailFill; 0 by day and on every other car)
    if (c.car === 'rossini-scarlatta') {
      const em = ext.userData.materials as Record<string, THREE.Material>;
      ext.userData.tailFillAt = new THREE.Vector3(0, 0.55, P.ZR + 0.2); ext.userData.tailFill = TAIL_FILL_NIGHT;
      tailFill([em.grilleMesh, em.carbon, em.dark]);
    }
    for (const k of SWITCHED_LAMPS) { const m = ext.getObjectByName(k); if (m) m.visible = false; }
    this.armsAt.set(...seatOffset(P)); this.leaving = null; this.arms?.leave?.(null);
    if (this.arms) this.arms.group.position.copy(this.armsAt);
    for (const n of this.nozzles) n.parent?.remove(n);
    // each nozzle carries its jet's cone (drawn only while gas flows; ThrustJets drives the shared material)
    this.nozzles = B.thrusters.map((t) => { const o = new THREE.Object3D(); o.position.copy(t); o.add(jetCone()); this.body.add(o); return o; });
    this.buildGauge(c.car === 'oc-hyper', ck, c.quality === 'phone');
    this.setCaliper(c);
    this.buildWheels(c);
  }
  // the calipers' and nuts' materials for this configuration: a store finish's matching colour, or the car's own
  private setCaliper(c: CarConfig) {
    const cal = c.caliper ?? { hex: shapeFor(c.car).caliper, metal: false };
    this.mats = { ...this.mats, ...caliperMaterials(cal.hex, cal.metal) };
  }

  // wheels: the preview builds them rigid into the body; here each gets its own groups so it spins, and the fronts
  // steer. The calipers stay on the hub (the non-spinning kit); the tyre, rim and disc turn.
  private buildWheels(c: CarConfig) {
    for (const w of this.wheels) { disposeGeometry(w.steer); w.steer.parent?.remove(w.steer); }
    this.wheels = [];
    const B = bodyFor(c.car), P = shapeFor(c.car), A = B.AXLE;
    for (const [z, track, front] of [[A.zF, A.trackF, true], [A.zR, A.trackR, false]] as [number, number, boolean][]) {
      const r = front ? A.r : rearR(P), k = r / 0.345, scale = new THREE.Matrix4().makeScale(1, k, k);
      for (const out of [1, -1] as const) {
        if (this.row && !this.row.wheel) continue;                 // (it floats: no wheels)
        if (this.row?.wheel) {
          // (the body's own wheels, its brakes behind them: the Vespera's turbines)
          const steer = new THREE.Group(), spin = new THREE.Group();
          this.row.wheel(c.quality === 'high', out, front, steer, spin);
          steer.position.set(out * track, r, z); steer.add(spin); this.root.add(steer);
          this.wheels.push({ steer, spin, front, r }); continue;
        }
        const hub = new Kit(), spinKit = new Kit();
        addWheel(hub, { q: outsideOf(c), front, style: c.wheel ?? P.wheel, w: front ? A.wF : A.wR, sidewall: P.sidewall, brand: P.brand }, scale, out, spinKit);
        const steer = new THREE.Group(), spin = new THREE.Group();
        hub.build(this.mats, steer, { shadow: () => false });
        spinKit.build(this.mats, spin, { shadow: (key) => key === 'tyre' || key === 'rimPaint' });
        steer.position.set(out * track, r, z); steer.add(spin);
        this.root.add(steer);
        this.wheels.push({ steer, spin, front, r });
      }
    }
  }

  // the pressure gauge: in the binnacle beside the tach, facing the driver
  private buildGauge(on: boolean, ck: Cockpit, phone: boolean) {
    if (this.gauge) { this.gauge.mesh.parent?.remove(this.gauge.mesh); this.gauge.mesh.geometry.dispose(); this.gauge.tex.dispose(); (this.gauge.mesh.material as THREE.Material).dispose(); this.gauge = null; }
    if (!on || typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 160;
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    // in the hypercar's own pod: the 16:10 display inscribed in the dial (its corners on the bezel's inner edge), 2 mm
    // behind the pod's glass, upright on the pod's tilt; otherwise the shared binnacle's left display
    const at = ck.gaugeAt, w = at ? 2 * (at.r - 0.002) * 1.6 / Math.hypot(1, 1.6) : 0.118;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 1.6), m);
    mesh.name = 'thrust-gauge';
    if (at) {
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), at.normal);
      mesh.position.copy(at.at).addScaledVector(at.normal, -0.002);
    } else mesh.applyMatrix4(GAUGE_M);
    ck.group.add(mesh);
    this.gauge = { mesh, canvas, tex, key: -1, wait: 0, draws: 0, step: phone ? 10 : 5, period: phone ? 0.25 : 0.1 };
  }

  // what the gauge shows: the tank's pressure (0..700 bar) as a bar, and the system that's running (the hop in the air,
  // Ground Lock, or the hop's readiness; THRUST is the jump only, so there is no thrust state). `seen`: the camera is
  // in the seat (from outside the display is a few pixels behind the glass, so it isn't redrawn); `dt` the frame time;
  // `charging`: the compressor is filling the tank. A redraw is a 256 × 160 canvas and a texture upload, so at most 10 a
  // second on High (4 on the phone build), and only when what it shows changed
  setThrustGauge(live: boolean, tank: number, lock: boolean, air: boolean, seen = true, dt = 0, charging = false) {
    const gg = this.gauge; if (!gg) return;
    // the race tune has no ability, so the pod is hidden there (and on the menu's attract drive)
    gg.mesh.visible = live;
    gg.wait -= dt;
    if (!live || !seen) return;
    // what it shows, as one number (no string built per frame): the pressure in its steps and the four states
    const bar = Math.round((tank * 700) / gg.step) * gg.step;
    const key = (bar / gg.step) * 8 + (lock ? 4 : 0) + (air ? 2 : 0) + (charging ? 1 : 0) + wiped.n * 1e6;   // (a lost context: drawn again)
    if (key === gg.key || gg.wait > 0) return;
    gg.key = key; gg.wait = gg.period; gg.draws++;
    const g = gg.canvas.getContext('2d'); if (!g) return;
    const W = gg.canvas.width, H = gg.canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#05080d'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2f8fe8'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
    g.textBaseline = 'middle';
    // laid out to the right: the driver's left hand on the rim sits over this display's left third, so the number, the
    // state and the gauge's column all live in the right two thirds (only the AIR label is left of them)
    const f = Math.max(0, Math.min(1, tank));
    g.textAlign = 'left'; g.fillStyle = '#a6dcff'; g.font = '700 22px Arial, Helvetica, sans-serif'; g.fillText('AIR', 14, 28);
    g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = '700 54px Arial, Helvetica, sans-serif'; g.fillText(String(bar), W - 52, 50);
    g.font = '600 20px Arial, Helvetica, sans-serif'; g.fillStyle = '#8b98a8'; g.fillText('bar', W - 52, 92);
    // the column: 0..700 bottom to top, red under 70 bar, amber under the hop's 280, ice blue above, and the hop's mark
    // at 280
    const cx = W - 40, cw = 26, y0 = 14, y1 = H - 14, ch = y1 - y0;
    g.fillStyle = '#1b2430'; g.fillRect(cx, y0, cw, ch);
    g.fillStyle = f >= 0.4 ? '#59b8ff' : f >= 0.1 ? '#e8a356' : '#d0141e'; g.fillRect(cx, y1 - ch * f, cw, ch * f);
    g.fillStyle = '#e8ecef'; g.fillRect(cx - 6, y1 - ch * 0.4 - 1.5, cw + 12, 3);
    // the system that's running
    const word = air ? 'HOP' : lock ? 'LOCK' : f >= 0.4 ? 'HOP READY' : charging ? 'CHARGING' : 'LOW';
    g.textAlign = 'right'; g.font = '700 24px Arial, Helvetica, sans-serif';
    g.fillStyle = air ? '#ffffff' : lock ? '#a6dcff' : '#8b98a8'; g.fillText(word, W - 52, 132);
    gg.tex.needsUpdate = true;
  }

  // how many times the gauge has been redrawn (for the tests)
  get gaugeDraws() { return this.gauge?.draws ?? 0; }

  // the two nozzles in render coordinates (null for a car without them)
  nozzleWorld(): THREE.Vector3[] | null {
    if (this.nozzles.length !== 2) return null;
    this.nozzles[0].getWorldPosition(this.nozzleOut[0]); this.nozzles[1].getWorldPosition(this.nozzleOut[1]);
    return this.nozzleOut;
  }

  // a hop's landing: the springs take the vertical speed (m/s)
  land(vz: number) {
    const s = this.sus;
    s.hv -= Math.min(2.4, 0.3 * vz); s.pv -= Math.min(0.4, 0.04 * vz);
  }
  // a gear change under power (Game.speedFeel, 2026-12-21): the drive is cut for a sixteenth of a second, the nose dips a
  // quarter of a degree and the springs bring it back, in every view (the seat's eye rides on the body). `k`: rad/s
  nod(k: number) { this.sus.pv -= k; }

  private buildHands(c: CarConfig) {
    if (this.arms) { this.arms.dispose(); this.arms.group.parent?.remove(this.arms.group); }
    const t = performance.now();
    // (the Scarlatta's own rim: the hands on its grips, scarlatta-wheel.ts; every other car the shared ten and two)
    // (2026-12-07, the owner: "yes make the hands blocky": the character's blocky arms, its sheet's sleeves, watch and
    // rings, closed round the same rim; BLOCKY_HANDS = false puts the realistic arms back)
    this.arms = BLOCKY_HANDS
      ? ((o: BlockyArmsOptions) => (usesPicture(o.look, o.quality) ? buildPictureArms(o) : buildBlockyArms(o)))({ look: armLookOf(c.character, c.look, c.wardrobe), quality: c.quality, room: shapeFor(c.car).armRoom,
          rim: c.car === 'rossini-scarlatta' ? 'scarlatta' : rimFor(this.custom) ?? 'shared',
          near: NEAR[this.custom && NEAR[this.custom] !== undefined ? this.custom : c.car],
          roundTach: c.car === 'rossini-gt' || c.car === 'rossini-brio' || c.car === 'rossini-corsa' })
      : buildDriverArms({ look: c.look, presentation: c.presentation, nails: c.nails, quality: c.quality, room: shapeFor(c.car).armRoom, grip: c.car === 'rossini-scarlatta' ? scarlattaGrip() : undefined });
    // (the tone through the public setTone as well: the one path a tone change takes, whether or not the arms rebuilt)
    this.arms.setTone(c.look.skin); this.armsTone = c.look.skin;
    this.stats.handsMs = Math.round(performance.now() - t);
    this.body.add(this.arms.group);
    noRetroCast(this.arms.group);
    if (this.row?.driver) dissolvable(this.arms.group);
    armsNeon(this.arms.group);   // (neon pass 5: the street's signs on them, as on the cabin)
    armsFill(this.arms.group);
    this.arms.group.position.copy(this.armsAt);
    this.arms.setWheelAngle(this.wheelAngle);
    this.arms.wear?.(this.splasher.group);
    if (this.guard) this.arms.setPose(this.guard, true);
  }

  // A new colour or finish: swap the body paint material for the cached one of that colour and finish, on every mesh
  // that wears it (the exterior's merged body, which is also what the seat sees through the glass, since the game
  // builds the cockpit without its own body; and the cockpit too, should it ever carry painted parts). Swapping rather than recolouring
  // matters because materials are cached by colour: recolouring the factory one in place would leave the next car
  // built in that factory colour wearing this paint.
  setPaint(hex: number, finish: PaintFinish | null = null) {
    const old = this.mats.paint, c = this.cfg;
    if (!old || !c || this.shell) return;
    const next = carPaint(hex, c.quality, c.car, finish, false, !!this.row?.hover);   // (under a floating body: its liquid silver)
    // the door mirrors wear the same paint without the shut lines, swapped the same way
    const oldM = this.mats.mirrorPaint, nextM = oldM ? carPaint(hex, c.quality, c.car, finish, true) : undefined;
    if (next === old && nextM === oldM) return;
    const rear = this.mats.rearPaint && rearLacquer(next, hex, c.quality);
    for (const g of [this.exterior, this.interior?.group]) g?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (rear && m.material === this.mats.rearPaint) m.material = rear;
      else if (m.material === old) m.material = next;
      else if (oldM && m.material === oldM) m.material = nextM!;
    });
    this.mats = { ...this.mats, paint: next, ...(rear ? { rearPaint: rear } : {}), ...(nextM ? { mirrorPaint: nextM } : {}) };
  }

  // the Founder Edition's LED wake-up: a quarter second dark, then the sweep (reduced motion: the lights are on at once)
  wake(reduced = false) { this.wakeT = reduced ? 99 : -0.25; }
  /** a prize car's own cockpit starts up: its needles swing (cockpit-vespera.ts; the other cars' have none) */
  startUp(reduced = false) { this.still = reduced; this.interior?.wake?.(reduced); }
  private still = false;
  get waking() { return this.wakeT < WAKE_SECONDS; }
  get wakeTime() { return this.wakeT; }

  // the driver's look (sleeves, gloves, watch, ring, bracelet, skin) without rebuilding the car
  setLook(look: DriverLook) { if (this.cfg) this.configure({ ...this.cfg, look }); }
  /** Founder Fire (FounderFire.ts), or null without it: the wheel's emblem takes its colour while it burns. calm: reduced motion */
  setFounderFire(f: { level: number; color: THREE.Vector3; colorTail: THREE.Vector3 } | null, calm = false) { const e = this.interior?.emblem; if (!e) return; e.calm(calm); e.fire(f?.level ?? 0, f?.color, f?.colorTail); }
  /** the middle mirror's own small picture, where it has no live one (CabinMirror.ts); midMirror: this cockpit wears it */
  readonly cabinMirror = new CabinMirror();
  midMirror = false;
  /** the driver's door mirror has a live picture this frame (High and Ultra on a computer, from the seat) */
  get liveDoorMirror() { return !!this.interior?.mirrors.some((m) => m.active && m.name === 'door-mirror-left'); }
  // the ability's hand animation: the left hand waves (Clear Path), the left wrist comes up for a watch check (Focus
  // Time), the right hand rests on the console (Locked In); null puts both hands back on the rim. Blended in 0.3 s.
  setPose(pose: HandPose | null) { this.arms?.setPose(pose ?? this.guard ?? 'wheel'); }
  /** the pose the hands go back to (Cops & Robbers: the right hand up in its paint mitt for the round; null: both on the rim) */
  setGuard(pose: HandPose | null) { this.guard = pose; this.setPose(null); }
  private guard: HandPose | null = null;
  /** Cops & Robbers' mitt (splasher.ts), on the right hand; hidden while the hand is on the wheel */
  readonly splasher = new Splasher();
  /** how far the right hand is up in the mitt (0..1) */
  get guarding() { return this.arms?.worn?.() ?? 0; }
  flickPaddle(_dir: 1 | -1) { /* the preview's paddles are fixed */ }
  // from outside the car the tinted glass and the cabin silhouette show; from the seat they would be in the way.
  // The live mirrors only render from the seat: from outside they are a few pixels behind the glass.
  /** the cockpit and the arms off while the eye steps out past the door card (Game.stepSide) */
  /** (`empty`: from the chase view nobody is drawn getting out. `here`: how much of the driver the outside still sees through a
   *  clear canopy, 1 .. 0; a body without one takes no notice) */
  setCabinHidden(h: boolean, empty = false, here = h ? 0 : 1) {
    if (this.doorLip) this.doorLip.visible = !h;
    // (the arms are the driver's, not the cabin's: getting out of the seat they go with you, whole)
    if (this.sitter) { h = here <= 0; empty = false; DISSOLVE.value = this.leaving ? 1 : here; }
    // (from outside the Vespera its own cabin shows, not the donor's cockpit)
    if (this.interior) this.interior.group.visible = !h && !(this.shell && this.shell.group.visible);
    if (this.arms) this.arms.group.visible = !empty && (!h || !!this.leaving);
    this.away = h; if (this.sitter) this.sitter.group.visible = this.outside && !h;
  }
  // THE CABIN FROM BEHIND (2026-12-29, the owner's 280 mph on Ultra: the OC Hypercar's cabin was drawn whole two and three times a
  // frame, 140 draw calls, under a body that hides it). What the chase view can see of it is its glass, the headliner, the head
  // rests and the windows' black borders: measured part by part with the car two and a half times its size on the screen, from
  // straight behind to half a radian round. The rest is left out there (Game.ts, from behind only), save what casts a shadow: a
  // low sun through the glass reaches the road behind the car, and with the arms or the dash gone it drew two bright lines there.
  private static readonly SEEN_FROM_BEHIND: Partial<Record<CarId, Set<string>>> = { 'oc-hyper': new Set(['alc', 'head', 'frit']) };
  private buried: { of: unknown; arms: unknown; list: THREE.Object3D[] } | null = null;
  setFromBehind(on: boolean) {
    const b = this.buried;
    if (b && (!on || b.of !== this.interior || b.arms !== this.arms)) { for (const o of b.list) o.layers.enable(0); this.buried = null; }
    if (!on || this.buried || !this.interior) return;
    const keep = PlayerCar.SEEN_FROM_BEHIND[this.cfg?.car ?? 'rossini-gt']; if (!keep) return;
    const list: THREE.Object3D[] = [], add = (o: THREE.Object3D) => { if (o.layers.isEnabled(0) && !o.castShadow) { o.layers.disable(0); list.push(o); } };
    this.interior.group.traverse((o) => { const m = (o as THREE.Mesh).material; if (m && !(m as THREE.Material).transparent && !keep.has(o.name)) add(o); });
    this.arms?.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) add(o); });
    this.buried = { of: this.interior, arms: this.arms, list };
  }
  /** (tests) how many of the cabin's parts are left out now */
  get buriedParts() { return this.buried?.list.length ?? 0; }
  /** the LED strips down by k (0 lit .. 1 off, as the walking pages park the car: lot57/lot.ts lampsOff) */
  private stripsDown = 0;
  dimStrips(k: number) {
    if (k === this.stripsDown) return; this.stripsDown = k;
    for (const m of [this.mats?.led, this.mats?.ledTail] as (THREE.MeshStandardMaterial | undefined)[]) if (m) { m.userData.litAt ??= m.emissiveIntensity; m.emissiveIntensity = m.userData.litAt * (1 - 0.985 * k); }
  }
  setOutsideView(v: boolean) {
    if (v) this.restoreCabinLight();
    this.outside = v; if (this.sitter) this.sitter.group.visible = v && !this.away;
    for (const o of this.outsideParts) o.visible = v;
    if(this.exterior && this.shell){
      // Keep the stock hood and mirror sightlines from the driver's eyes.
      // Group visibility preserves every lamp's actual individual on/off state.
      this.shell.group.visible=v;
      this.exterior.visible=!v;
      const dm=this.exterior.userData.doorMirror as THREE.Object3D|undefined; if(dm)dm.visible=!v;
      // (a body with a view of its own from the seat, the OC Halo: its own bonnet, door and mirrors, and nothing of the donor's shell: its left housing hung on the stock door, which is hidden, so there was a glass with no mirror round it)
      if(this.shell.seat){this.shell.seat.visible=!v;this.exterior.visible=false;}
    }
    if (this.interior) for (const m of this.interior.mirrors) m.active = !v;
    // (2026-12-27) the dash top's ghost in the windscreen is a mirror image, right from the driver's eyes only: from outside it
    // hung over the roof as a faint rectangle, plain to see against the Golden Ribbon
    // (the mesh, never its material: Retro Low puts that film away by its material's own switch, once, and this runs on every frame)
    const ghost = this.interior?.group.userData.ghost as { mesh?: THREE.Object3D } | undefined; if (ghost?.mesh) ghost.mesh.visible = !v;
  }

  // The hypercar's display shows the live speed and gear (cockpit.ts setInstruments), so from the seat the HUD needn't
  // repeat them; the other cars' clusters have static digital windows (car-gauges.ts) and keep the HUD's speed.
  get liveCluster() { return !!this.cfg && shapeFor(this.cfg.car).interior === 'hyper'; }
  // whether the HUD may drop its own speed in the seat: the car's display shows it AND the wheel leaves it in view. The
  // Scarlatta's display is live, but its rim's carbon bar crosses the speed from the driver's eye, so its HUD keeps it
  get clusterInView() { return this.liveCluster && this.cfg!.car !== 'rossini-scarlatta'; }

  // The hypercar's cabin by day and night, with no new lights: Game calls this every frame from the seat with the sky's
  // daylight (0 night .. 1 day). The ambient line glows harder at night and still reads by day, the display is a touch
  // brighter by day, and the rough trim takes less of the bright sky's reflection by day (the grey veil) while
  // keeping all of it at night so it doesn't go black. The cockpit's materials are cached and shared (the garage
  // builds its own cockpit from the same ones, the carbon is also on the body), so the values are restored whenever
  // the view leaves the seat (setOutsideView(true), also for the sky camera) and before a rebuild.
  private cabinBase = new Map<THREE.MeshStandardMaterial, { e: number; env: number }>();
  setCabinLight(day: number, sun?: CabinSun | null, retro = false) {
    this.interior?.emblem?.light(day, retro);
    // (the cars and cabins at night, 2026-12-07: every cabin's faint light of its own after dusk, cabin-light.ts; the
    // realistic looks only, nothing by day or at sunset)
    // (in a Cops & Robbers round the seat is the whole view and on a phone the cabin is half of it: its own light comes up
    // with the mitt, ROUND_FILL times, and goes with it; every other drive as it was)
    this.roundFill += ((this.guard === 'splash' ? ROUND_FILL : 1) - this.roundFill) * 0.06;
    setCabinFill((1 - smoothstep(0.1, 0.45, day)) * this.roundFill, this.interior?.group);
    // (the cockpit interiors pass, 2026-12-07: the cabin's daylight, the sky's through the glass and the sun's bounced
    // round the cabin by the car's heading, cabin-light.ts setCabinDay; the realistic looks only, from the seat only)
    setCabinDay(smoothstep(0.02, 0.4, day), this.interior?.group, sun);
    this.interior?.setHour?.(clamp(day, 0, 1));
    const mats = this.interior?.group.userData.materials as Record<string, THREE.Material> | undefined;
    if (!mats || !this.liveCluster) return;
    const k = clamp(day, 0, 1), high = this.cfg!.quality === 'high';
    const set = (key: string, e: number | null, env: number | null) => {
      const m = mats[key] as THREE.MeshStandardMaterial | undefined;
      if (!m || !('emissiveIntensity' in m)) return;
      if (!this.cabinBase.has(m)) this.cabinBase.set(m, { e: m.emissiveIntensity, env: m.envMapIntensity });
      const b = this.cabinBase.get(m)!;
      if (e !== null) m.emissiveIntensity = e;
      if (env !== null) m.envMapIntensity = b.env * env;
    };
    set('amb', high ? lerp(2.6, 1.8, k) : lerp(2.0, 1.4, k), null);
    set('screenH', lerp(1.0, 1.25, k), null);
    // (the Scarlatta: its own display, and the picture of the cabin its bronze mirrors, by the hour: scarlatta-cabin.ts)
    if (this.cfg!.car === 'rossini-scarlatta') { set('screenS', lerp(1.0, 1.25, k), null); scarlattaCabinLight(k); this.scarLit = true; }
    for (const key of ['alc', 'alcW', 'nappa', 'carbon', 'plastic', 'head', 'white', 'doorLow']) set(key, null, lerp(1.0, 0.6, k));
  }
  /** the cabin's group (neon pass 5: CabinNeon places the signs' light in it) */
  get cabin() { return this.interior?.group ?? null; }
  private scarLit = false;
  private roundFill = 1;
  private restoreCabinLight() {
    setCabinFill(0); setCabinDay(0);
    for (const [m, b] of this.cabinBase) { m.emissiveIntensity = b.e; m.envMapIntensity = b.env; }
    this.cabinBase.clear();
    if (this.scarLit) { scarlattaCabinLight(1); this.scarLit = false; }   // (its shared materials back to daylight, for the garage's stage)
  }

  // The cabin as the sun's lens flare sees it: a box with the glass as openings (the windscreen under its header
  // lip, the side windows, the rear screen, the Vela's glass roof) and the rear-view mirror hanging in it. The real
  // body is 180k triangles, far too many to raycast every few frames, and this is what matters from the seat.
  private occ = { ray: new THREE.Ray(), inv: new THREE.Matrix4(), box: new THREE.Box3(), openings: [] as THREE.Vector3[][], mirror: [] as THREE.Vector3[], p: new THREE.Vector3() };
  private buildSunOccluder(B: CarBody, ck: Cockpit) {
    const o = this.occ, v = () => new THREE.Vector3();
    const quad = (f: (s: number, t: number) => THREE.Vector3) => [f(-1, 0), f(1, 0), f(1, 1), f(-1, 1)];
    o.openings = [
      quad((s, t) => B.wsPoint(s, t * 0.95, 0, v())),
      quad((s, t) => B.sgPoint((s + 1) / 2, t, 1, v())), quad((s, t) => B.sgPoint((s + 1) / 2, t, -1, v())),
      quad((s, t) => B.rgPoint(s, t, v())),
    ];
    if (B.RF) o.openings.push(quad((s, t) => B.rfPoint(s, t, v())));
    const rv = ck.rearView;
    if (rv) {
      const x = v().set(0, 1, 0).cross(rv.normal).normalize(), y = rv.normal.clone().cross(x);
      o.mirror = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => rv.at.clone().addScaledVector(x, (a * rv.w) / 2).addScaledVector(y, (b * rv.h) / 2));
    } else o.mirror = [];
    o.box.min.set(-1.05, 0.65, B.wsPoint(0, 0, 0, v()).z - 0.05); o.box.max.set(1.05, 1.75, B.rgPoint(0, 1, v()).z + 0.1);
  }
  // whether the car hides what lies far along dir (world space) from origin: from inside the cabin the ray must
  // leave through an opening and miss the mirror; from outside, the cabin is solid
  sunBlocked(origin: THREE.Vector3, dir: THREE.Vector3): boolean {
    const o = this.occ, r = o.ray;
    if (!o.openings.length) return false;
    o.inv.copy(this.body.matrixWorld).invert();
    r.origin.copy(origin).applyMatrix4(o.inv); r.direction.copy(dir).transformDirection(o.inv);
    const hits = (q: THREE.Vector3[]) => !!(r.intersectTriangle(q[0], q[1], q[2], false, o.p) || r.intersectTriangle(q[0], q[2], q[3], false, o.p));
    if (!o.box.containsPoint(r.origin)) return r.intersectsBox(o.box);
    if (o.mirror.length && hits(o.mirror)) return true;
    for (const q of o.openings) if (hits(q)) return false;
    return true;
  }

  // The sun on the driver's arms (hands-sun.ts): they take no shadow map, its texels being wider than a finger. At each
  // of the arms' sample points (knuckles, wrist, elbow per side) five rays toward the sun (the point and four round it,
  // 3.5 cm out, across the sun's direction) go through the cabin test above; the share that leaves through the glass
  // is the sun's visibility there, eased over about a sixth of a second so a pillar's edge sweeps across rather than
  // switching. 30 ray-cabin tests a frame, against a handful of quads. sunDir: toward the sun, world space.
  // decks (the road network, given where the world casts shadows, so the arms darken with the dash under a bridge):
  // one ray from the middle of the arms up toward the sun, four samples 3 to 25 m along it, each asking whether a
  // street bridge's deck, or another road's surface well over the cabin, lies over that spot between the cabin's roof
  // and the ray's height there (the ray having risen from under the roof to there, a deck over that spot is one it
  // crossed); any deck found shades every point, eased four times faster (a 40 ms time constant). (Without it the arms, taking no shadow map, stayed in full sun
  // under an overpass while the cabin and the road went dark.)
  private sunCab = new Float32Array(6).fill(1);
  private sunWorld = 1;
  private sunTmp = { p: new THREE.Vector3(), q: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() };
  updateSunShade(sunDir: THREE.Vector3, dt: number, instant = false, decks?: SunDecks) {
    const arms = this.arms;
    if (!arms) return;
    const t = this.sunTmp, R = 0.035;
    t.a.set(0, 1, 0).cross(sunDir); if (t.a.lengthSq() < 1e-6) t.a.set(1, 0, 0); t.a.normalize();
    t.b.copy(sunDir).cross(t.a).normalize();
    arms.group.updateWorldMatrix(true, false);
    const k = instant ? 1 : 1 - Math.exp(-Math.max(0, dt) * 6);
    t.c.set(0, 0, 0);
    for (let i = 0; i < 6; i++) {
      t.p.copy(arms.sunPoints[i]).applyMatrix4(arms.group.matrixWorld);
      t.c.addScaledVector(t.p, 1 / 6);
      let lit = 0;
      for (let j = 0; j < 5; j++) {
        t.q.copy(t.p);
        if (j) { const ang = (j - 1) * Math.PI * 0.5; t.q.addScaledVector(t.a, Math.cos(ang) * R).addScaledVector(t.b, Math.sin(ang) * R); }
        if (!this.sunBlocked(t.q, sunDir)) lit++;
      }
      // (getting out: past the car's side the cabin no longer stands over an arm)
      const open = this.leaving ? smoothstep(0.75, 0.95, -arms.sunPoints[i].x) : 0;
      this.sunCab[i] += (Math.max(open, lit / 5) - this.sunCab[i]) * k;
    }
    let world = 1;
    if (decks && sunDir.y > 0.02) {
      for (const d of SUN_MARCH) {
        t.q.copy(t.c).addScaledVector(sunDir, d);
        const x = t.q.x + ORIGIN.x, z = t.q.z + ORIGIN.z;     // (the network's frame: the scene's is recentred on the car)
        // (a road's surface counts from 3 m over the arms: the car's own road rising ahead on a grade is not a deck)
        if (decks.overpassAt(x, z, t.c.y + 1.2, t.q.y + 0.5, 0) || decks.pavedAt(x, z, t.c.y + 3, t.q.y + 0.5, null, 0)) { world = 0; break; }
      }
    }
    // (the deck's shadow eases far faster than the cabin's: at 178 mph a deck's shadow is crossed in a few tenths of a
    // second, and at the cabin's 6/s the arms darkened and brightened about 0.3 s behind the dash and the road)
    this.sunWorld += (world - this.sunWorld) * (instant ? 1 : 1 - Math.exp(-Math.max(0, dt) * 25));
    arms.setSunVisibility(this.sunCab, this.sunWorld);
  }
  /** the sun's visibility at the arms' six sample points (right knuckles, wrist, elbow, then the left's) through the
   *  cabin, then the share the world leaves (1 in the open, 0 under a bridge's deck), for the tests */
  get sunShade() { return [...Array.from(this.sunCab, (v) => Math.round(v * 100) / 100), Math.round(this.sunWorld * 100) / 100]; }

  /** the painted pool's share: less on a wet city street, which throws the light forward, away from the driver (Game) */
  poolShare = 1; private poolLevel = 0;
  // on: the beams' level (0 by day, 1 at night); dark: how dark it is, so the painted pool keeps a lower level when
  // the lamps come on for rain or fog by day
  setHeadlights(on: number, dark = 1) {
    for (const b of this.beams) { b.visible = on > 0.02; b.intensity = on * 70; }
    this.poolLevel = on * lerp(0.35, 1, clamp(dark, 0, 1)) * this.poolShare;
    this.pool.visible = on > 0.02; (this.pool.material as THREE.MeshBasicMaterial).opacity = this.poolLevel * (this.hover?.up ?? 1);
    const lamp = this.mats.lamp as THREE.MeshPhysicalMaterial | undefined;
    if (lamp) lamp.emissiveIntensity = 2.4 + on * 3;
    this.lampsOn = on;
    if (this.ember) this.ember.visible = on > .1;
  }

  snapshot(p: CarPhysics, dt = 1 / 120, road?: Pick<Path, 'edgeL' | 'lanes' | 'laneWidth'>) {
    this.prev.x = this.cur.x; this.prev.y = this.cur.y; this.prev.z = this.cur.z; this.prev.psi = this.cur.psi; this.cur.x = p.x; this.cur.y = p.y; this.cur.z = p.z; this.cur.psi = p.psi;
    this.stepSignals(p, dt, road);
  }
  teleport(p: CarPhysics, resetSprings = false) {
    this.snapshot(p); this.snapshot(p);
    Object.assign(this.sig, { d: p.d, s: p.s, rate: 0, arm: 0, armSide: 0, side: 0, until: 0, why: '', turnArm: 0 });
    // A new placement starts level without a phantom expansion joint.
    // The moving intro uses teleport every frame and keeps its suspension.
    if (resetSprings) {
      const s = this.sus;
      s.p = s.pv = s.r = s.rv = s.h = s.hv = 0;
      this.lastJoint = Math.floor(p.s / 15);
      this.hover?.place();
    }
  }

  // The turn signals, with the physics: the car's sideways speed along the road (from its offset d; a jump of
  // more than a metre in one step is a change of road, not a move) smoothed over about 0.25 s, so a tap of a key
  // does not register as a move. The rules are with SIG_HZ above. Only driving forward: weaving while reversing is
  // not a lane change. Without a road (a venue) a lane change needs no line ahead.
  private stepSignals(p: CarPhysics, dt: number, road?: Pick<Path, 'edgeL' | 'lanes' | 'laneWidth'>) {
    const g = this.sig;
    g.t += dt;
    const dd = p.d - g.d, jump = Math.abs(dd) > 1 || Math.abs(p.s - g.s) > 5;
    g.d = p.d; g.s = p.s;
    if (!jump && dt > 0) g.rate += (dd / dt - g.rate) * Math.min(1, dt / 0.25);
    const v = p.vx, side = Math.sign(g.rate), on = g.side !== 0, minOn = g.t - g.t0 < SIG_FLASHES / SIG_HZ;
    const start = (want: number, why: 'lane' | 'turn') => { if (g.side !== want) g.t0 = g.t; g.side = want; g.why = why; };
    const stop = () => { g.side = 0; g.why = ''; };
    // a lane change: a committed move toward a line between two lanes
    if (v > SIG_MIN && Math.abs(g.rate) > SIG_RATE) {
      if (g.armSide !== side) { g.armSide = side; g.arm = 0; }
      g.arm += dt;
    } else { g.arm = 0; g.armSide = 0; }
    let lineAhead = !road;
    if (road && road.lanes > 1 && side !== 0) {
      for (let k = 1; k < road.lanes; k++) {
        const ahead = (road.edgeL + road.laneWidth * k - p.d) * side;       // metres to this line in the direction of the move
        if (ahead > -0.5 && ahead < Math.min(Math.abs(g.rate) * SIG_TTL, SIG_NEAR)) { lineAhead = true; break; }
      }
    }
    if (g.arm >= SIG_ARM && lineAhead && !(on && g.why === 'turn')) start(side, 'lane');
    else if (on && g.why === 'lane') {
      const turnedBack = side !== 0 && side !== g.side && Math.abs(g.rate) > SIG_SETTLE;
      const settled = Math.abs(g.rate) < SIG_SETTLE || v < 0.5;
      if (turnedBack || (settled && !minOn)) stop();
    }
    // a turn at low speed: the wheel held well over, cancelled when it comes back
    const lock = Math.abs(p.delta), turnSide = p.delta > 0 ? -1 : 1;  // delta + is left
    if (v > 0.5 && v < SIG_SLOW && lock > SIG_LOCK) g.turnArm += dt; else g.turnArm = 0;
    if (g.turnArm >= SIG_TURN_ARM && g.why !== 'lane') start(turnSide, 'turn');
    else if (on && g.why === 'turn' && (lock < SIG_BACK || v < 0.3 || turnSide !== g.side)) stop();
    if (p.vx < -0.3) stop();                                        // backing up never signals
  }
  // what the lamps show this frame (for the tests): the signalling side, whether it is lit now, reversing, braking
  get lightState() { return { ...this.lit }; }

  // the cluster's readout, filled in place (updateCockpit each frame, setDash ten times a second)
  private inst: Partial<DashReadout> = { tcs: true, abs: true };
  // the cluster's slower facts, from Game's HUD send (ten times a second): trip and top speed, the clock and the
  // simulated temperature, the hypercar's tune and tank, and Go To's next turn and destination
  setDash(d: Partial<DashReadout>) { this.interior?.setInstruments?.(d); }
  /** the steering wheel's mount, turning with it (null before the car is built) */
  get steeringWheel(): THREE.Object3D | null { return this.interior?.wheel ?? null; }
  // the steering wheel, the hands on it, and the tachometer
  updateCockpit(dt: number, s: CockpitState) {
    // Keep small corrections 1:1. Ease both hands and the wheel together at
    // larger inputs so a spoke cannot sweep over the gear and speed. The front
    // tyres, physics and automatic signals still see the full steering angle.
    const raw = s.delta * SPEC.steerRatio, over = Math.abs(raw) - WHEEL_KNEE;
    const target = over <= 0 ? raw : Math.sign(raw) * (WHEEL_KNEE + (WHEEL_MAX - WHEEL_KNEE) * Math.tanh(over / (WHEEL_MAX - WHEEL_KNEE)));
    this.wheelAngle = damp(this.wheelAngle, target, 30, dt);
    if (this.interior) {
      this.interior.wheel.rotation.z = this.wheelAngle;
      if (this.shell?.steering) this.shell.steering.rotation.z = this.wheelAngle;
      // the tach's needle and every car's live cluster (cockpit.ts setInstruments): the speed, the gear, the revs, the
      // power in use (the throttle's share of the power the engine makes at these revs, a display figure), the tune's
      // word, the handling profile, TCS and ABS, and the body's acceleration in g (x right, y forward; the physics' ay is
      // to the left). One object, filled in place each frame.
      const kwMax = SPEC.power / 1000, kw = s.throttle * kwMax * clamp((s.rpm / SPEC.redline) * 1.25, 0.15, 1), d = this.inst;
      d.rpm = s.rpm; d.mph = s.speed * 2.236936; d.gear = s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : GEARS[s.gear] ?? String(s.gear);
      d.kw = kw; d.kwMax = kwMax; d.rpmFrac = s.rpm / SPEC.redline; d.mode = SPEC.power >= 1e6 ? 'UNLEASHED' : 'RACE TUNE';
      if (s.handling !== undefined) d.profile = profileOf(s.handling);
      if (s.tank !== undefined) d.tank = s.tank;
      if (s.tcs !== undefined) d.tcs = s.tcs;
      if (s.abs !== undefined) d.abs = s.abs;
      d.lamps = this.lampsOn; d.signal = this.lit.signal; d.blink = this.lit.blink;
      d.gx = -(s.ay ?? 0) / 9.81; d.gy = (s.ax ?? 0) / 9.81;
      this.interior.setInstruments?.(d);
      this.interior.update?.(dt, !!s.paused);
    }
    if (!this.leaving) this.arms?.setWheelAngle(this.wheelAngle, s.paused ? 0 : dt);
  }
  // the driver's arms on the way out of the car and back in (preview/hands-step.ts), each frame once the crossing has placed the
  // eye and the door; null: seated, the wheel has them again
  private leaving: ArmStep | null = null;
  stepOut(c: CabinStep | null, camera: THREE.PerspectiveCamera | null = null, dt = 0) {
    if (!this.arms?.leave || !(c || this.leaving)) return;
    if (c && camera) {
      const s = this.leaving ??= { turn: 0, back: false, eye: new THREE.Vector3(), moved: new THREE.Vector3(), yaw: 0, leaf: new THREE.Matrix4(), view: new THREE.Matrix4(), ...this.holds(), ...(this.cfg!.character === 'chad' ? { flat: FLAT_ON_SILL } : {}) };
      const q = new THREE.Quaternion().copy(this.root.quaternion).invert(), at = this.armsAt, one = new THREE.Vector3(1, 1, 1);
      s.turn = c.turn; s.back = c.returning; s.yaw = c.bodyYaw;
      s.eye.copy(c.seat).sub(this.root.position).applyQuaternion(q).sub(at);
      s.moved.copy(camera.position).sub(c.seat).applyQuaternion(q);
      this.arms.group.updateWorldMatrix(true, false);
      s.view.compose(camera.position, camera.quaternion, one).invert().premultiply(camera.projectionMatrix).multiply(this.arms.group.matrixWorld);   // (their own place: a floating body carries them)
      // (the leaf the seat sees: under the Vespera's body the stock one, which opens with it)
      const d = this.shell?.door.partner ?? this.door;
      if (d) s.leaf.compose(new THREE.Vector3().subVectors(at, d.pivot).applyQuaternion(d.hinge.quaternion).add(d.pivot).sub(at), d.hinge.quaternion, new THREE.Vector3(1, 1, 1));
    } else this.leaving = null;
    this.arms.leave(this.leaving); this.arms.setWheelAngle(this.wheelAngle, dt);
  }
  /** where the near hand meets the door's card (shut) and the sill, in the arms' frame: a palm's width in from the car's side */
  private holds() {
    const { P, W, rb } = doorOutline(this.cfg!.car), z = Math.min(rb[0] - 0.18, -0.05), [x, y] = this.row?.sill ?? [-W(z) + 0.085, rb[1] + 0.006];
    return {
      pull: (P.armRoom ? new THREE.Vector3(-0.46, 0.68, -0.4) : new THREE.Vector3(-P.cabinW + 0.03, 0.8, -0.16)).sub(this.armsAt),
      sill: new THREE.Vector3(x, y, z).sub(this.armsAt),
    };
  }

  // place everything for this frame; alpha blends the last two physics steps. With the road's path the beam pool is
  // laid on the road's profile ahead (crests and sags), without it the pool lies flat on the car's grade.
  update(dt: number, alpha: number, p: CarPhysics, braking: boolean, now: number, path?: Path) {
    const x = lerp(this.prev.x, this.cur.x, alpha), z = lerp(this.prev.z, this.cur.z, alpha), y = lerp(this.prev.y, this.cur.y, alpha);
    let dpsi = this.cur.psi - this.prev.psi; dpsi = Math.atan2(Math.sin(dpsi), Math.cos(dpsi));
    const psi = this.prev.psi + dpsi * alpha;
    this.root.position.set(x - ORIGIN.x, y, z - ORIGIN.z);
    this.root.rotation.y = psi + Math.PI;
    this.root.rotation.x = Math.atan(p.slope) * Math.cos(psi - p.psi);
    if (this.pool.visible) this.layPool(p.s, y, path);
    // suspension: springs toward the load transfer, plus expansion joints every 15 m and a little engine buzz
    const s = this.sus, v = Math.abs(p.vx);
    // springs, stepped at 120 Hz whatever the frame rate (a big frame step would make them blow up)
    const n = Math.min(24, Math.max(1, Math.ceil(dt * 120))), h = dt / n;
    let pt = clamp(p.ax * 0.0042, -0.05, 0.045);
    const rt = clamp(-p.ay * 0.0034, -0.045, 0.045);
    // (Park: the brakes' load on the nose, rising over 0.12 s, held, released at 0.36 s: the springs carry the rest)
    if (this.settleK) {
      this.settleT += dt;
      const e = Math.min(1, this.settleT / 0.12) * (this.settleT < 0.36 ? 1 : Math.max(0, 1 - (this.settleT - 0.36) / 0.1));
      pt -= this.settleK * e * e * (3 - 2 * e);
      if (this.settleT > 0.46) this.settleK = 0;
    }
    for (let i = 0; i < n; i++) {
      // The physics already filters load transfer. Let the body follow it
      // promptly, with a damping ratio near 0.74 to limit the rebound.
      s.pv += (150 * (pt - s.p) - 18 * s.pv) * h; s.p += s.pv * h;
      s.rv += (180 * (rt - s.r) - 20 * s.rv) * h; s.r += s.rv * h;
      s.hv += (260 * ((p.airborne ? 0.035 : 0) - s.h) - 18 * s.hv) * h; s.h += s.hv * h;   // the wheels hang in the air
    }
    s.p = clamp(s.p, -0.08, 0.08); s.r = clamp(s.r, -0.07, 0.07); s.h = clamp(s.h, -0.06, 0.06);
    const joint = Math.floor(p.s / 15);
    if (joint !== this.lastJoint) { this.lastJoint = joint; if (v > 3) { s.hv -= 0.02 + v * 0.0009; s.pv += 0.03 + v * 0.0006; } }
    // the engine and road buzz: a smooth vibration from incommensurate sines on the game clock (was fresh Math.random()
    // every frame: the cockpit camera rides on the body, so the whole view outside jittered, and it kept going on the
    // pause screen, where the clock stops and the speed stays set; owner, 2026-11-22)
    // At 30 fps anything over 15 Hz aliases into a slow wobble. The
    // fastest body component is now 12.6 Hz, with the same displacement.
    const buzz = (p.rpm / 8000) * 0.00035 + v * 0.000012, tb = now * 0.5;
    const n1 = Math.sin(tb * 71.3) * 0.5 + Math.sin(tb * 109.7 + 1.1) * 0.3 + Math.sin(tb * 157.9 + 2.3) * 0.2;
    const n2 = Math.sin(tb * 67.1 + 0.4) * 0.5 + Math.sin(tb * 113.3 + 2.9) * 0.3 + Math.sin(tb * 149.1 + 1.7) * 0.2;
    const n3 = Math.sin(tb * 79.9 + 2.2) * 0.5 + Math.sin(tb * 101.3 + 0.6) * 0.5;
    // (a floating body: settled on its skids or up, the seat with it; the shell's own bob and clearance are on its frame)
    const sink = this.hover ? this.hover.step(dt, now, p, y, this.root.rotation.x, s, path, this.door?.amount ?? 0, this.lampsOn, this.stripsDown) : 0;
    this.body.position.set(n1 * buzz * 0.5, s.h + n2 * buzz + sink, 0);
    this.body.rotation.set(s.p + n3 * buzz * 0.3, 0, s.r);
    // the physics turns a tyre of SPEC.wheelR (0.345 m); each axle's own tyre turns by SPEC.wheelR / r of that, so
    // it rolls with the road (the hypercar's staggered 0.70 / 0.74 m tyres; 1 for a 0.345 m tyre)
    for (const w of this.wheels) {
      w.spin.rotation.x = -(w.front ? p.wheelRot : p.wheelRotR) * (SPEC.wheelR / w.r);
      if (w.front) w.steer.rotation.y = p.delta;
    }
    const tail = this.mats.tail as THREE.MeshPhysicalMaterial | undefined;
    // (the levels as a tail light and on the brakes: 1.6 and 5, the hypercar's bar 0.5 and 6; lampMaterials)
    if (tail) { const lv = (tail.userData.levels as [number, number] | undefined) ?? [1.6, 5]; tail.emissiveIntensity = braking ? lv[1] : lv[0]; }
    // (the Rovente's chevrons' spill on its lower at night: cabin-light.ts; off on every other car)
    setTailFill(this.cfg?.car === 'rossini-scarlatta' ? this.lampsOn * (braking ? TAIL_FILL_NIGHT.brake : 1) : 0, this.exterior);
    // the tail lamps' haze: with the headlamps, from dusk (and on the brakes at night, stronger)
    if (this.tailGlow) {
      const a = this.lampsOn * (braking ? TAIL_GLOW.brake : TAIL_GLOW.night);
      this.tailGlow.visible = a > 0.02; (this.tailGlow.material as THREE.MeshBasicMaterial).opacity = a;
    }
    // the hypercar's switched lamps: the signals flash from the moment they start; reverse while backing up
    const g = this.sig, L = this.lit;
    L.signal = g.side; L.blink = g.side !== 0 && ((g.t - g.t0) * SIG_HZ) % 1 < 0.5; L.reverse = p.gear < 0 || p.vx < -0.3; L.brake = braking;
    this.shell?.lamps(braking,L.blink?g.side:0,L.reverse,this.hover&&!this.hover.calm?now*1000:undefined);
    // (a floating body's beams and their pool go down with it as it settles, and come up as it lifts)
    if (this.hover) { for (const b of this.beams) b.intensity = this.lampsOn * 70 * this.hover.up; (this.pool.material as THREE.MeshBasicMaterial).opacity = this.poolLevel * this.hover.up; }
    if (this.lamps.L) this.lamps.L.visible = L.blink && g.side < 0;
    if (this.lamps.R) this.lamps.R.visible = L.blink && g.side > 0;
    if (this.lamps.rev) this.lamps.rev.visible = L.reverse;
    if (this.lamps.glow) this.lamps.glow.visible = braking;
    // the hypercar's lights: where the wake-up sweep is (one shared uniform; the garage's reveal stage sets its own
    // round its render and puts this back)
    this.wakeT = Math.min(99, this.wakeT + dt);
    if (this.cfg?.car === 'oc-hyper') WAKE.value = wakeAt(this.wakeHold ?? this.wakeT);
    void now;
  }

  // the pool's rows follow the road's height ahead of the car, expressed in the root's frame (which carries the
  // car's pitch on the grade), a few centimetres above the surface so it never fights the road for depth
  private layPool(s: number, y: number, path?: Path) {
    const attr = this.pool.geometry.attributes.position as THREE.BufferAttribute, a = attr.array as Float32Array;
    const th = this.root.rotation.x, c = Math.cos(th), sn = Math.sin(th), { near, far } = BEAM_POOL;
    for (let i = 0; i < POOL_ROWS; i++) {
      const k = near + ((far - near) * i) / (POOL_ROWS - 1);
      let ly = POOL_LIFT, lz = -k;
      if (path) { const dy = path.height(s + k) - y; ly = dy * c - k * sn + POOL_LIFT; lz = -(dy * sn + k * c); }
      a[i * 6 + 1] = ly; a[i * 6 + 2] = lz; a[i * 6 + 4] = ly; a[i * 6 + 5] = lz;
    }
    attr.needsUpdate = true;
  }
}
