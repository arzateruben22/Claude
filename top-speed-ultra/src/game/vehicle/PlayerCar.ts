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
import { buildCar, carPaint, SWITCHED_LAMPS } from '../../preview/car';
import type { PaintFinish } from '../../preview/car';
import { buildCockpit, Cockpit } from '../../preview/cockpit';
import { bindCabin, GlbCabin } from '../../preview/cabin-glb';
import type { DashReadout } from '../../preview/car-dash';
import { buildDriverArms, DriverArms, HandPose } from '../../preview/hands';
import { addWheel, type WheelStyle } from '../../preview/car-wheel';
import { Kit, mat } from '../../preview/car-kit';
import { bodyFor } from '../../preview/car-body';
import type { CarBody } from '../../preview/car-body';
import { CarId, shapeFor, rearR, seatOffset } from '../../preview/car-shape';
import { EYE, WHEEL_AT, WHEEL_TILT } from '../../preview/spec';
import type { Car3dModel } from './car3d/model';
import { WAKE, WAKE_SECONDS, wakeAt } from '../../preview/car-wake';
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
import { clamp, damp, lerp } from '../util';
import { profileOf } from '../settings';

export type CarQuality = 'phone' | 'high';
export type MirrorMode = 'live' | 'env';
// finish: a store paint's finish (gloss, metallic, satin, pearl); null or absent is the car's factory metallic flake
// wheel: the garage's rim style (cars.ts WHEELS); absent, the car's own
// model: the car drawn from a GLB asset instead of the code-built one (car3d/: the OC Hypercar behind a flag); null or
// absent, the code-built car. A model that doesn't fit is given back (onModelRejected) and the code-built car is built.
export interface CarConfig { car: CarId; paint: number; finish?: PaintFinish | null; quality: CarQuality; mirrors: MirrorMode; look: DriverLook; presentation: Presentation; nails: number | null; wheel?: WheelStyle; edition?: 'founder' | 'standard'; model?: Car3dModel | null }
// paused: the game is paused (the hands' off-wheel blend and wave hold still)
// handling, tank and tcs feed the sport steering wheel's displays: the handling value (its profile on the left dial),
// the hypercar's Thrust tank (0..1) and whether the traction control is on (the right dial)
export interface CockpitState { delta: number; rpm: number; gear: number; auto: boolean; limiter: boolean; speed: number; throttle: number; brake: number; paused?: boolean; handling?: number; tank?: number; tcs?: boolean; abs?: boolean; ax?: number; ay?: number }

// the exterior's parts that only make sense from outside: the tinted glass and the dark cabin silhouette behind it
const OUTSIDE_ONLY = ['glass', 'frit', 'interior', 'seatSil'];
// the beam pool strip: rows along its length (the road's profile is sampled at each), its height above the road,
// and the light it adds at full (linear, before the tone map: the night road sits near 0.003, a lit lane near 0.2)
const POOL_ROWS = 14, POOL_LIFT = 0.025, POOL_LEVEL = 0.18;
// turn signals: 90 flashes a minute (1.5 Hz, lit for half of each), on while the car crosses toward the next lane
// (sideways along the road faster than SIG_RATE m/s for SIG_ARM s, above SIG_MIN m/s) and SIG_HOLD s after; and
// while steering hard (the front wheels past SIG_LOCK rad) below SIG_SLOW m/s, as for a turn
const GEARS = ['N', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];   // gear words without a string a frame
/** the drawn wheel's angles (rad): it follows the steering ratio exactly up to the knee, then eases into the maximum
 *  (updateCockpit says why) */
const WHEEL_KNEE = 0.8, WHEEL_MAX = 1.05;
const SIG_HZ = 1.5, SIG_RATE = 0.6, SIG_ARM = 0.2, SIG_HOLD = 1.0, SIG_MIN = 6, SIG_LOCK = 0.12, SIG_SLOW = 12;

function disposeGeometry(o: THREE.Object3D) {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });   // materials are shared caches
  o.parent?.remove(o);
}

// the distances (m) along the sun's ray from the driver's arms at which PlayerCar.updateSunShade asks for a deck overhead
const SUN_MARCH = [3, 9, 16, 25];
/** what updateSunShade asks of the road network (Network) */
export interface SunDecks {
  overpassAt(x: number, z: number, y0: number, y1: number, margin: number): unknown;
  pavedAt(x: number, z: number, y0: number, y1: number, self: null, margin: number): unknown;
}

export class PlayerCar {
  readonly root = new THREE.Group();          // position, heading, the road's grade
  readonly body = new THREE.Group();          // sprung: pitch, roll, heave, vibration
  readonly eye = new THREE.Object3D();
  readonly eyeNudge = new THREE.Vector3();          // the part of the eye's offset that is the seat camera's nudge (car-shape eyeNudge)
  seatPitchL = -0.085;                               // the seat camera's landscape and desktop pitch (car-shape seatPitchL)
  seatFov: [number, number] = [0, 0];                // the seat camera's extra field of view, portrait and landscape (car-shape seatFov)
  seatNear = 0.05;                                   // the seat camera's near plane (m; a modelled cabin's fit may set its own)
  readonly hood = new THREE.Object3D();
  readonly rear = new THREE.Object3D();
  readonly beams: THREE.SpotLight[] = [];     // two headlamp beams, off by day: they light the traffic and the walls
  private armsAt = new THREE.Vector3();       // where the driver's arms sit (the seat's offset from the shared frame)
  readonly pool: THREE.Mesh;                  // the painted low-beam pool on the road ahead, laid on the road's profile
  stats = { buildMs: 0, carMs: 0, cockpitMs: 0, handsMs: 0 };

  private cfg: CarConfig | null = null;
  private exterior: THREE.Group | null = null;
  private interior: Cockpit | null = null;
  // the OC Hypercar's modelled cabin (cabin-glb.ts) while one is attached: `interior` is then it, `built` the code-built
  // cockpit kept hidden under it (the fallback), `cabinSrc` what was attached (a rebuild of the car attaches it again)
  private cabin: GlbCabin | null = null;
  private built: Cockpit | null = null;
  private cabinSrc: { root: THREE.Object3D; exterior: boolean } | null = null;
  // the game's own steering wheel on a modelled cabin's column (owner, 2026-11-30: the original wheel looks better than
  // the modelled one): the code-built cockpit it is borrowed from (the one kept hidden under the cabin, or one built
  // only to lend it: `owned`, freed with the cabin), where its mount stood there, and its paddles
  private wheelDonor: { ck: Cockpit; owned: boolean; at: THREE.Vector3; paddles: THREE.Object3D | null } | null = null;
  private arms: DriverArms | null = null;
  private mats: Record<string, THREE.Material> = {};
  private outsideParts: THREE.Object3D[] = [];
  /** the skin tone last given to the arms' setTone (the regression check reads it through armsLook) */
  private armsTone = -1;
  /** what the driver's arms show now: the look they were built with and the tone set on them (tests) */
  get armsLook() { return this.cfg ? { ...this.cfg.look, tone: this.armsTone, presentation: this.cfg.presentation, nails: this.cfg.nails } : null; }
  private wheels: { steer: THREE.Group; spin: THREE.Group; front: boolean; r: number }[] = [];   // r: the tyre's radius
  // the GLB car this one wears now (car3d/model.ts), or null for the code-built car
  private model: Car3dModel | null = null;
  /** a model given to configure() that could not be worn (the host tells the loader; the code-built car was built) */
  onModelRejected: ((m: Car3dModel, why: string) => void) | null = null;
  /** whether the car is drawn from a GLB asset now */
  get usesModel() { return !!this.model; }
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
  private sig = { t: 0, d: 0, s: 0, rate: 0, arm: 0, armSide: 0, side: 0, until: 0, t0: 0 };
  private lit = { signal: 0, blink: false, reverse: false, brake: false };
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

  // build what changed
  configure(c: CarConfig) {
    const o = this.cfg;
    const carChanged = !o || o.car !== c.car || o.quality !== c.quality || o.mirrors !== c.mirrors || o.edition !== c.edition || (o.model ?? null) !== (c.model ?? null);
    const paintChanged = !carChanged && (o!.paint !== c.paint || JSON.stringify(o!.finish ?? null) !== JSON.stringify(c.finish ?? null));
    const wheelsChanged = !carChanged && o!.wheel !== c.wheel;
    // a new skin tone alone (another character of the same presentation and sleeves) goes through the hands' public
    // setTone; anything else about the arms rebuilds them
    const handsChanged = carChanged || o!.presentation !== c.presentation || o!.nails !== c.nails || JSON.stringify({ ...o!.look, skin: 0 }) !== JSON.stringify({ ...c.look, skin: 0 });
    const toneChanged = !handsChanged && o!.look.skin !== c.look.skin;
    this.cfg = c;
    const t0 = performance.now();
    if (carChanged) { this.buildCarAndCockpit(c); if (c.finish && !this.model) this.setPaint(c.paint, c.finish); }
    else if (paintChanged) this.setPaint(c.paint, c.finish ?? null);
    if (wheelsChanged) this.buildWheels(c);   // the garage's Wheels tab: only the four wheels are rebuilt
    if (handsChanged) this.buildHands(c);
    else if (toneChanged && this.arms) { this.arms.setTone(c.look.skin); this.armsTone = c.look.skin; }
    this.setMirrorExclusions();
    this.stats.buildMs = Math.round(performance.now() - t0);
  }

  // the rear-view renders the world without this car; the door mirror sees the flank, so it hides nothing
  private setMirrorExclusions() {
    const rv = this.interior?.mirrors.find((m) => m.name === 'rear-view-mirror');
    if (!rv) return;
    const own: (THREE.Object3D | null | undefined)[] = [this.exterior, this.interior!.group, this.arms?.group, ...this.wheels.map((w) => w.steer)];
    rv.hide = own.filter((o): o is THREE.Object3D => !!o);
  }

  /** The OC Hypercar's modelled cabin in place of the code-built cockpit, or null to go back to it. `root` is a loaded
   *  glTF scene in the car's frame (cabin-glb.ts says which nodes it needs); the caller loaded it and owns it. The
   *  code-built cockpit stays built and hidden: the default, and the fallback the moment the cabin is dropped.
   *  exterior: the scene carries the whole car (body, glass, wheels), so the code-built body and wheels are hidden too.
   *  That is for the proof frames only: nothing here spins or steers the model's wheels or drives its lamps (Phase 6).
   *  False when this car has no such cabin (every car but the hypercar). */
  attachCabin(root: THREE.Object3D | null, o: { exterior?: boolean } = {}) {
    const c = this.cfg;
    if (!c || !this.interior || this.model) return false;       // (the GLB car binds its own cabin: buildFromModel)
    const had = this.dropCabin();
    this.cabinSrc = root ? { root, exterior: !!o.exterior } : null;
    const ok = !!root && this.bindCabinNow(c);
    if (!ok) this.cabinSrc = null;
    if (had || ok) { if (!ok) this.seatFromShape(c); this.buildHands(c); this.setMirrorExclusions(); }
    return ok || !root;
  }
  get cabinInfo() { return this.cabin; }
  private bindCabinNow(c: CarConfig) {
    const src = this.cabinSrc;
    if (!src || !this.interior || this.model || shapeFor(c.car).interior !== 'hyper') return false;
    const donor = this.interior;
    const cab = bindCabin(src.root, { quality: c.quality, gameWheel: this.lendWheel(donor, false) });
    this.restoreCabinLight();
    this.built = donor; this.built.group.visible = false;
    for (const m of this.built.mirrors) m.active = false;
    this.cabin = cab; this.interior = cab; this.body.add(src.root);
    if (src.exterior) { if (this.exterior) this.exterior.visible = false; for (const w of this.wheels) w.steer.visible = false; }
    // the seat camera: the model's eye and its fit (cabin-glb CABIN_FITS), in place of car-shape's
    this.eyeNudge.set(...cab.fit.eyeNudge);
    if (cab.eye) this.eye.position.copy(cab.eye).add(this.eyeNudge);
    this.seatPitchL = cab.fit.seatPitchL; this.seatFov = cab.fit.seatFov; this.seatNear = cab.fit.near;
    cab.steer(this.wheelAngle);
    return true;
  }
  // the code-built cockpit's steering wheel (its mount and its paddles), handed to a modelled cabin's binder
  private lendWheel(ck: Cockpit, owned: boolean) {
    const paddles = ck.group.getObjectByName('paddleW') ?? null, at = ck.wheel.position.clone();
    this.wheelDonor = { ck, owned, at, paddles };
    return { wheel: ck.wheel, paddles, frame: new THREE.Matrix4().makeRotationX(WHEEL_TILT).setPosition(at) };
  }
  // ...and taken back when the cabin goes: onto its own cockpit as it stood, or freed with a cockpit built to lend it
  private returnWheel() {
    const d = this.wheelDonor; this.wheelDonor = null;
    if (!d) return;
    if (d.owned) { disposeGeometry(d.ck.wheel); if (d.paddles) disposeGeometry(d.paddles); disposeGeometry(d.ck.group); return; }
    d.ck.group.add(d.ck.wheel); d.ck.wheel.position.copy(d.at); d.ck.wheel.rotation.set(WHEEL_TILT, 0, this.wheelAngle);
    if (d.paddles) { d.paddles.matrix.identity(); d.paddles.matrixAutoUpdate = true; d.paddles.position.set(0, 0, 0); d.paddles.quaternion.identity(); d.paddles.scale.set(1, 1, 1); d.ck.group.add(d.paddles); }
  }
  private dropCabin() {
    const cab = this.cabin;
    if (!cab) return false;
    cab.dispose(); this.cabin = null; this.returnWheel();
    if (this.model) { this.interior = this.model.cockpit; return true; }   // (the GLB car's own cabin: the model stays on)
    cab.group.parent?.remove(cab.group);
    this.interior = this.built; this.built = null;
    if (this.interior) this.interior.group.visible = true;
    if (this.exterior) this.exterior.visible = true;
    for (const w of this.wheels) w.steer.visible = true;
    return true;
  }
  // the driver's eye and the seat camera from the car's shape (car-shape seatOffset, eyeNudge, seatPitchL, seatFov)
  private seatFromShape(c: CarConfig) {
    const B = bodyFor(c.car), P = shapeFor(c.car);
    this.seatPitchL = P.seatPitchL ?? -0.085;
    this.seatFov = P.seatFov ?? [0, 0];
    this.seatNear = 0.05;
    this.eyeNudge.set(...(P.eyeNudge ?? [0, 0, 0])); this.eye.position.copy(B.eye).add(this.eyeNudge);
  }

  // take the car off: the code-built one's geometry is freed (its materials are shared caches), a GLB model is
  // disposed whole (its geometry, materials and textures are its own)
  private clearCar() {
    this.dropCabin();                                              // (a modelled cabin's binding first: its displays' materials, its liner)
    this.restoreCabinLight();
    if (this.model) {
      const m = this.model; this.model = null;
      this.wheels = [];                                            // (the model's own groups: its dispose takes them off the root)
      m.dispose();
      this.exterior = null; this.interior = null; this.mats = {}; this.outsideParts = [];
      return;
    }
    if (this.exterior) disposeGeometry(this.exterior);
    if (this.interior) { for (const m of this.interior.mirrors) m.dispose(); disposeGeometry(this.interior.group); }
    this.exterior = null; this.interior = null;
  }

  // The car from a GLB model (car3d/model.ts) in place of buildCar and buildCockpit. Nothing in the physics or in
  // update() knows the difference: the model's wheels are steer and spin groups of the same kind as buildWheels makes
  // (on the root, unsprung), its lamps answer to the same names (sigL, sigR, reverse, brakeGlow), its lamp and tail
  // materials take the same levels, and its steering wheel is a mount whose rotation.z steers. What differs is said
  // here: the eye and the hands sit where the asset puts them, with no seat-camera nudge (that was tuned to the
  // code-built header); there are no live mirrors and no pressure-gauge pod; and the cabin's two displays, the hands'
  // fit on its rim and the seat's fit come from cabin-glb.ts, bound at the end (liveCluster is then true).
  private buildFromModel(c: CarConfig, m: Car3dModel) {
    const t = performance.now(), B = bodyFor(c.car), P = shapeFor(c.car);
    this.model = m;
    this.exterior = m.body; this.body.add(m.body);
    this.mats = m.mats;
    this.outsideParts = m.outsideOnly;
    this.interior = m.cockpit;
    m.cockpit.wheel.rotation.z = this.wheelAngle;
    this.buildSunOccluder(B, m.cockpit);                           // (the code-built cabin's openings: close enough for the flare and the arms' sun)
    this.seatPitchL = P.seatPitchL ?? -0.085;
    this.seatFov = P.seatFov ?? [0, 0];
    this.eyeNudge.set(0, 0, 0); this.eye.position.copy(m.eye); this.hood.position.set(0, P.hoodY ?? 1.0, -1.45);
    this.beams.forEach((b, i) => { const s = i ? 1 : -1; b.position.set(s * m.beamAt.x, m.beamAt.y, m.beamAt.z); b.target.position.set(s * m.beamAt.x, 0.9, -70); });
    const ice = !!P.led && c.edition !== 'standard';
    const beamC = ice ? 0xd4e8ff : 0xfff4e6, poolC = ice ? [0.86, 0.94, 1.0] : [1, 1, 1];
    for (const b of this.beams) b.color.setHex(beamC);
    (this.pool.material as THREE.MeshBasicMaterial).color.setRGB(POOL_LEVEL * poolC[0], POOL_LEVEL * poolC[1], POOL_LEVEL * poolC[2]);
    this.lamps = { L: m.body.getObjectByName('sigL') ?? null, R: m.body.getObjectByName('sigR') ?? null, rev: m.body.getObjectByName('reverse') ?? null, glow: m.body.getObjectByName('brakeGlow') ?? null };
    for (const k of SWITCHED_LAMPS) { const o = m.body.getObjectByName(k); if (o) o.visible = false; }
    // the hands hold the wheel where the asset has it (they are made round the shared frame's hub, spec WHEEL_AT)
    this.armsAt.copy(m.wheelAt).sub(WHEEL_AT);
    if (this.arms) this.arms.group.position.copy(this.armsAt);
    for (const n of this.nozzles) n.parent?.remove(n);
    this.nozzles = B.thrusters.map((th) => { const o = new THREE.Object3D(); o.position.copy(th); o.add(jetCone()); this.body.add(o); return o; });
    this.buildGauge(false, m.cockpit, c.quality === 'phone');
    for (const w of this.wheels) { disposeGeometry(w.steer); w.steer.parent?.remove(w.steer); }
    this.wheels = m.wheels;
    for (const w of this.wheels) this.root.add(w.steer);
    m.setEdition(c.edition === 'standard' ? 'standard' : 'founder');
    m.setPaint(c.paint, c.finish ?? null);
    // The cabin's live parts (cabin-glb.ts): the two displays drawn by the game, the hands fitted to this rim (buildHands
    // reads it), the seat camera's fit for this cabin, and what the seat leaves out of the draw. A cabin that will not
    // bind is driven as modelled: blank displays, the HUD keeping its speed and gear.
    this.seatNear = 0.05;
    try {
      // (the game's own wheel on its column: a code-built cockpit is built for its wheel alone and never shown; the
      // rest of it is never drawn, so nothing of it reaches the GPU)
      const lender = buildCockpit({ car: c.car, paint: c.paint, quality: c.quality, mirrors: 'env', body: false, edition: c.edition });
      lender.group.visible = false;
      const cab = bindCabin(m.body, { quality: c.quality, wheel: m.cockpit.wheel, gameWheel: this.lendWheel(lender, true) });
      this.cabin = cab; this.interior = cab;
      this.eyeNudge.set(...cab.fit.eyeNudge); this.eye.position.copy(m.eye).add(this.eyeNudge);
      this.seatPitchL = cab.fit.seatPitchL; this.seatFov = cab.fit.seatFov; this.seatNear = cab.fit.near;
    } catch (e) { this.cabin = null; this.interior = m.cockpit; this.returnWheel(); console.warn('car3d: the cabin is drawn as modelled', e); }
    this.stats.carMs = Math.round(performance.now() - t); this.stats.cockpitMs = 0;
  }

  private buildCarAndCockpit(c: CarConfig) {
    this.clearCar();
    if (c.model) {
      const m = c.model;
      try { this.buildFromModel(c, m); return; }
      catch (e) {
        // the model didn't fit: off it comes, the host hears why, and the code-built car is built below
        this.clearCar();
        this.cfg = c = { ...c, model: null };
        this.onModelRejected?.(m, e instanceof Error ? e.message : String(e));
      }
    }
    let t = performance.now();
    const ext = buildCar({ car: c.car, paint: c.paint, quality: c.quality, cabin: 'full', wheels: false, edition: c.edition });
    this.stats.carMs = Math.round(performance.now() - t);
    this.exterior = ext; this.body.add(ext);
    this.mats = ext.userData.materials as Record<string, THREE.Material>;
    this.outsideParts = OUTSIDE_ONLY.map((k) => ext.getObjectByName(k)).filter((x): x is THREE.Object3D => !!x);
    t = performance.now();
    const ck = buildCockpit({ car: c.car, paint: c.paint, quality: c.quality, mirrors: c.mirrors, body: false, edition: c.edition });
    this.stats.cockpitMs = Math.round(performance.now() - t);
    this.interior = ck; this.body.add(ck.group);
    ck.wheel.rotation.z = this.wheelAngle;
    const B = bodyFor(c.car), P = shapeFor(c.car);
    this.buildSunOccluder(B, ck);
    // the driver's eye (the hypercar's sits lower, further in and forward), and the headlamp beams from this car's lamps
    this.seatFromShape(c); this.hood.position.set(0, P.hoodY ?? 1.0, -1.45);
    this.beams.forEach((b, i) => { const s = i ? 1 : -1; b.position.set(s * B.beamAt.x, B.beamAt.y, B.beamAt.z); b.target.position.set(s * B.beamAt.x, 0.9, -70); });
    // the beams' colour: warm white (halogen-like) for the Rossinis and the Vela; the hypercar's ice-blue LED blades
    // throw a cool white-blue, and their pool on the road takes the same cast (the other cars' stays as it was)
    const ice = !!P.led && c.edition !== 'standard';     // the earned (standard) hypercar's beams are neutral: the cool cast is Founder Ice's
    const beamC = ice ? 0xd4e8ff : 0xfff4e6, poolC = ice ? [0.86, 0.94, 1.0] : [1, 1, 1];
    for (const b of this.beams) b.color.setHex(beamC);
    (this.pool.material as THREE.MeshBasicMaterial).color.setRGB(POOL_LEVEL * poolC[0], POOL_LEVEL * poolC[1], POOL_LEVEL * poolC[2]);
    this.lamps = { L: ext.getObjectByName('sigL') ?? null, R: ext.getObjectByName('sigR') ?? null, rev: ext.getObjectByName('reverse') ?? null, glow: ext.getObjectByName('brakeGlow') ?? null };
    for (const k of SWITCHED_LAMPS) { const m = ext.getObjectByName(k); if (m) m.visible = false; }
    this.armsAt.set(...seatOffset(P));
    if (this.arms) this.arms.group.position.copy(this.armsAt);
    for (const n of this.nozzles) n.parent?.remove(n);
    // each nozzle carries its jet's cone (drawn only while gas flows; ThrustJets drives the shared material)
    this.nozzles = B.thrusters.map((t) => { const o = new THREE.Object3D(); o.position.copy(t); o.add(jetCone()); this.body.add(o); return o; });
    this.buildGauge(c.car === 'oc-hyper', ck, c.quality === 'phone');
    this.buildWheels(c);
    // a modelled cabin that was attached goes back on (configure rebuilds the hands after this); on another car it is let go
    if (this.cabinSrc && !this.bindCabinNow(c)) this.cabinSrc = null;
  }

  // wheels: the preview builds them rigid into the body; here each gets its own groups so it spins, and the fronts
  // steer. The calipers stay on the hub (the non-spinning kit); the tyre, rim and disc turn.
  private buildWheels(c: CarConfig) {
    if (this.model) return;                                        // a GLB car's wheels are the asset's own
    for (const w of this.wheels) { disposeGeometry(w.steer); w.steer.parent?.remove(w.steer); }
    this.wheels = [];
    const B = bodyFor(c.car), P = shapeFor(c.car), A = B.AXLE;
    for (const [z, track, front] of [[A.zF, A.trackF, true], [A.zR, A.trackR, false]] as [number, number, boolean][]) {
      const r = front ? A.r : rearR(P), k = r / 0.345, scale = new THREE.Matrix4().makeScale(1, k, k);
      for (const out of [1, -1] as const) {
        const hub = new Kit(), spinKit = new Kit();
        addWheel(hub, { q: c.quality, front, style: c.wheel ?? P.wheel, w: front ? A.wF : A.wR, sidewall: P.sidewall, brand: P.brand }, scale, out, spinKit);
        const steer = new THREE.Group(), spin = new THREE.Group();
        hub.build(this.mats, steer, { shadow: () => false });
        spinKit.build(this.mats, spin, { shadow: (key) => key === 'tyre' || key === 'rimPaint' });
        steer.position.set(out * track, r, z); steer.add(spin);
        steer.visible = !(this.cabin && this.cabinSrc?.exterior);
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
    const gg = this.gauge; if (!gg || this.cabin) return;   // (a modelled cabin has no pod: its cluster shows the tank)
    // the race tune has no ability, so the pod is hidden there (and on the menu's attract drive)
    gg.mesh.visible = live;
    gg.wait -= dt;
    if (!live || !seen) return;
    // what it shows, as one number (no string built per frame): the pressure in its steps and the four states
    const bar = Math.round((tank * 700) / gg.step) * gg.step;
    const key = (bar / gg.step) * 8 + (lock ? 4 : 0) + (air ? 2 : 0) + (charging ? 1 : 0);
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

  private buildHands(c: CarConfig) {
    if (this.arms) { this.arms.dispose(); this.arms.group.parent?.remove(this.arms.group); }
    const t = performance.now();
    // (a modelled cabin: the hands on its own rim, as cabin-glb measured it)
    const cab = this.cabin;
    this.arms = buildDriverArms({ look: c.look, presentation: c.presentation, nails: c.nails, quality: c.quality, room: shapeFor(c.car).armRoom, grip: cab?.grip ?? undefined });
    // (the tone through the public setTone as well: the one path a tone change takes, whether or not the arms rebuilt)
    this.arms.setTone(c.look.skin); this.armsTone = c.look.skin;
    this.stats.handsMs = Math.round(performance.now() - t);
    this.body.add(this.arms.group);
    // the arms are built round spec.ts's wheel: on the seat's offset, or (a modelled cabin) with that wheel on its hub and tilt
    if (cab) { this.arms.group.position.copy(cab.armsAt); this.arms.group.quaternion.copy(cab.armsQuat); }
    else this.arms.group.position.copy(this.armsAt);
    this.arms.setWheelAngle(this.wheelAngle);
  }

  // A new colour or finish: swap the body paint material for the cached one of that colour and finish, on every mesh
  // that wears it (the exterior's merged body, which is also what the seat sees through the glass, since the game
  // builds the cockpit without its own body; and the cockpit too, should it ever carry painted parts). Swapping rather than recolouring
  // matters because materials are cached by colour: recolouring the factory one in place would leave the next car
  // built in that factory colour wearing this paint.
  setPaint(hex: number, finish: PaintFinish | null = null) {
    if (this.model) { this.model.setPaint(hex, finish); return; }   // a GLB car's paint is a colour in its skin's shader
    const old = this.mats.paint, c = this.cfg;
    if (!old || !c) return;
    const next = carPaint(hex, c.quality, c.car, finish);
    // the door mirrors wear the same paint without the shut lines, swapped the same way
    const oldM = this.mats.mirrorPaint, nextM = oldM ? carPaint(hex, c.quality, c.car, finish, true) : undefined;
    if (next === old && nextM === oldM) return;
    for (const g of [this.exterior, this.interior?.group]) g?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.material === old) m.material = next;
      else if (oldM && m.material === oldM) m.material = nextM!;
    });
    this.mats = { ...this.mats, paint: next, ...(nextM ? { mirrorPaint: nextM } : {}) };
  }

  // the Founder Edition's LED wake-up: a quarter second dark, then the sweep (reduced motion: the lights are on at once)
  wake(reduced = false) { this.wakeT = reduced ? 99 : -0.25; }
  get waking() { return this.wakeT < WAKE_SECONDS; }
  get wakeTime() { return this.wakeT; }

  // the driver's look (sleeves, gloves, watch, ring, bracelet, skin) without rebuilding the car
  setLook(look: DriverLook) { if (this.cfg) this.configure({ ...this.cfg, look }); }
  // the ability's hand animation: the left hand waves (Clear Path), the left wrist comes up for a watch check (Focus
  // Time), the right hand rests on the console (Locked In); null puts both hands back on the rim. Blended in 0.3 s.
  setPose(pose: HandPose | null) { this.arms?.setPose(pose ?? 'wheel'); }
  flickPaddle(_dir: 1 | -1) { /* the preview's paddles are fixed */ }
  // from outside the car the tinted glass and the cabin silhouette show; from the seat they would be in the way.
  // The live mirrors only render from the seat: from outside they are a few pixels behind the glass.
  setOutsideView(v: boolean) {
    if (v) this.restoreCabinLight();
    for (const o of this.outsideParts) o.visible = v;
    if (this.interior) for (const m of this.interior.mirrors) m.active = !v;
    this.cabin?.setSeatView(!v);
  }

  // The hypercar's display shows the live speed and gear (cockpit.ts setInstruments), so from the seat the HUD needn't
  // repeat them; the other cars' clusters have static digital windows (car-gauges.ts) and keep the HUD's speed.
  get liveCluster() { return this.cabin ? !!this.cabin.slots.cluster : !!this.cfg && !this.model && shapeFor(this.cfg.car).interior === 'hyper'; }

  // The hypercar's cabin by day and night, with no new lights: Game calls this every frame from the seat with the sky's
  // daylight (0 night .. 1 day). The ambient line glows harder at night and still reads by day, the display is a touch
  // brighter by day, and the rough trim takes less of the bright sky's reflection by day (the grey veil) while
  // keeping all of it at night so it doesn't go black. The cockpit's materials are cached and shared (the garage
  // builds its own cockpit from the same ones, the carbon is also on the body), so the values are restored whenever
  // the view leaves the seat (setOutsideView(true), also for the sky camera) and before a rebuild.
  private cabinBase = new Map<THREE.MeshStandardMaterial, { e: number; env: number }>();
  setCabinLight(day: number) {
    if (this.cabin) { this.cabin.setLight(day); return; }   // (a modelled cabin's materials are its own, not the shared caches)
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
    for (const key of ['alc', 'alcW', 'nappa', 'carbon', 'plastic', 'head', 'white', 'doorLow']) set(key, null, lerp(1.0, 0.6, k));
  }
  private restoreCabinLight() {
    for (const [m, b] of this.cabinBase) { m.emissiveIntensity = b.e; m.envMapIntensity = b.env; }
    this.cabinBase.clear();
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
      this.sunCab[i] += (lit / 5 - this.sunCab[i]) * k;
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

  // on: the beams' level (0 by day, 1 at night); dark: how dark it is, so the painted pool keeps a lower level when
  // the lamps come on for rain or fog by day
  setHeadlights(on: number, dark = 1) {
    for (const b of this.beams) { b.visible = on > 0.02; b.intensity = on * 70; }
    this.pool.visible = on > 0.02; (this.pool.material as THREE.MeshBasicMaterial).opacity = on * lerp(0.35, 1, clamp(dark, 0, 1));
    const lamp = this.mats.lamp as THREE.MeshPhysicalMaterial | undefined;
    if (lamp) lamp.emissiveIntensity = 2.4 + on * 3;
  }

  snapshot(p: CarPhysics, dt = 1 / 120) {
    this.prev.x = this.cur.x; this.prev.y = this.cur.y; this.prev.z = this.cur.z; this.prev.psi = this.cur.psi; this.cur.x = p.x; this.cur.y = p.y; this.cur.z = p.z; this.cur.psi = p.psi;
    this.stepSignals(p, dt);
  }
  teleport(p: CarPhysics) { this.snapshot(p); this.snapshot(p); Object.assign(this.sig, { d: p.d, s: p.s, rate: 0, arm: 0, armSide: 0, side: 0, until: 0 }); }

  // The turn signals, with the physics: the car's sideways speed along the road (from its offset d; a jump of
  // more than a metre in one step is a change of road, not a move) smoothed over about 0.15 s. Crossing toward the
  // next lane lights the side it moves to; hard steering at low speed lights the side it turns to. Only driving
  // forward: weaving while reversing is not a lane change.
  private stepSignals(p: CarPhysics, dt: number) {
    const g = this.sig;
    g.t += dt;
    const dd = p.d - g.d, jump = Math.abs(dd) > 1 || Math.abs(p.s - g.s) > 5;
    g.d = p.d; g.s = p.s;
    if (!jump && dt > 0) g.rate += (dd / dt - g.rate) * Math.min(1, dt / 0.15);
    const v = p.vx;                                                 // forward speed: backing up never signals
    let want = 0, hold = 0;
    const side = Math.sign(g.rate);
    if (v > SIG_MIN && Math.abs(g.rate) > SIG_RATE) {
      if (g.armSide !== side) { g.armSide = side; g.arm = 0; }
      g.arm += dt;
      if (g.arm >= SIG_ARM) { want = side; hold = SIG_HOLD; }
    } else { g.arm = 0; g.armSide = 0; }
    if (!want && v < SIG_SLOW && v > 0.5 && Math.abs(p.delta) > SIG_LOCK) { want = p.delta > 0 ? -1 : 1; hold = 0.4; }   // delta + is left
    if (want) {
      if (g.side !== want || g.t > g.until) g.t0 = g.t;            // a new signal starts lit
      g.side = want; g.until = g.t + hold;
    } else if (g.t > g.until) g.side = 0;
  }
  // what the lamps show this frame (for the tests): the signalling side, whether it is lit now, reversing, braking
  get lightState() { return { ...this.lit }; }

  // the cluster's readout, filled in place (updateCockpit each frame, setDash ten times a second)
  private inst: Partial<DashReadout> = { tcs: true, abs: true };
  // the cluster's slower facts, from Game's HUD send (ten times a second): trip and top speed, the clock and the
  // simulated temperature, the hypercar's tune and tank, and Go To's next turn and destination
  setDash(d: Partial<DashReadout>) { this.interior?.setInstruments?.(d); }
  // the steering wheel, the hands on it, and the tachometer
  updateCockpit(dt: number, s: CockpitState) {
    // the steering ratio, with the drawn wheel held inside the angles the driver's hands are made for (2026-11-12). The
    // hands grip the rim at ten and two and turn rigidly with it; they read right to about +-1 rad (src/preview/hands.ts).
    // Past that (only at low speed: at 30 m/s the physics' lock is about 0.8 rad of wheel), the old clamp of +-2.2 rad
    // crossed the arms over the hub and the spokes and hid a hand at the bottom of the rim (tests/cast-lock.mjs frames).
    // So the wheel follows the ratio exactly to WHEEL_KNEE and then eases into WHEEL_MAX: no clipping at full lock either
    // way. The physics' steering is unchanged; only the drawn wheel and the hands are limited. A hand-over-hand shuffle
    // in the hands would let the drawn wheel turn to the real lock again (listed for the session that owns hands*).
    const raw = s.delta * SPEC.steerRatio, over = Math.abs(raw) - WHEEL_KNEE;
    const target = over <= 0 ? raw : Math.sign(raw) * (WHEEL_KNEE + (WHEEL_MAX - WHEEL_KNEE) * Math.tanh(over / (WHEEL_MAX - WHEEL_KNEE)));
    this.wheelAngle = damp(this.wheelAngle, target, 30, dt);
    if (this.interior) {
      if (this.cabin) this.cabin.steer(this.wheelAngle); else this.interior.wheel.rotation.z = this.wheelAngle;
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
      d.gx = -(s.ay ?? 0) / 9.81; d.gy = (s.ax ?? 0) / 9.81;
      this.interior.setInstruments?.(d);
      this.interior.update?.(dt);
      // (a modelled cabin with the game's wheel: the wheel's dials and shift lights run from the cockpit it came from)
      if (this.cabin && this.wheelDonor) { this.wheelDonor.ck.setInstruments?.(d); this.wheelDonor.ck.update?.(dt); }
    }
    this.arms?.setWheelAngle(this.wheelAngle, s.paused ? 0 : dt);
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
    const pt = clamp(p.ax * 0.0042, -0.05, 0.045), rt = clamp(-p.ay * 0.0034, -0.045, 0.045);
    for (let i = 0; i < n; i++) {
      s.pv += (95 * (pt - s.p) - 13 * s.pv) * h; s.p += s.pv * h;
      s.rv += (110 * (rt - s.r) - 14 * s.rv) * h; s.r += s.rv * h;
      s.hv += (260 * ((p.airborne ? 0.035 : 0) - s.h) - 18 * s.hv) * h; s.h += s.hv * h;   // the wheels hang in the air
    }
    s.p = clamp(s.p, -0.08, 0.08); s.r = clamp(s.r, -0.07, 0.07); s.h = clamp(s.h, -0.06, 0.06);
    const joint = Math.floor(p.s / 15);
    if (joint !== this.lastJoint) { this.lastJoint = joint; if (v > 3) { s.hv -= 0.02 + v * 0.0009; s.pv += 0.03 + v * 0.0006; } }
    // the engine and road buzz: a smooth vibration from incommensurate sines on the game clock (was fresh Math.random()
    // every frame: the cockpit camera rides on the body, so the whole view outside jittered, and it kept going on the
    // pause screen, where the clock stops and the speed stays set; owner, 2026-11-22)
    const buzz = (p.rpm / 8000) * 0.00035 + v * 0.000012, tb = now;
    const n1 = Math.sin(tb * 71.3) * 0.5 + Math.sin(tb * 109.7 + 1.1) * 0.3 + Math.sin(tb * 157.9 + 2.3) * 0.2;
    const n2 = Math.sin(tb * 67.1 + 0.4) * 0.5 + Math.sin(tb * 113.3 + 2.9) * 0.3 + Math.sin(tb * 149.1 + 1.7) * 0.2;
    const n3 = Math.sin(tb * 79.9 + 2.2) * 0.5 + Math.sin(tb * 101.3 + 0.6) * 0.5;
    this.body.position.set(n1 * buzz * 0.5, s.h + n2 * buzz, 0);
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
    // the hypercar's switched lamps: the signals flash from the moment they start; reverse while backing up
    const g = this.sig, L = this.lit;
    L.signal = g.side; L.blink = g.side !== 0 && ((g.t - g.t0) * SIG_HZ) % 1 < 0.5; L.reverse = p.gear < 0 || p.vx < -0.3; L.brake = braking;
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
