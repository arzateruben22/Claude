import { Euler, Quaternion, Vector3, type PerspectiveCamera, type Object3D } from 'three';
const UP = new Vector3(0, 1, 0);

export const THRESHOLD = 0.54;
const curve = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// (2026-12-21, the owner: "make sure the animations when getting out the car and parking is super smooth and butterfly
// doors work accordingly") One timeline drives the camera and the swap between the two scenes; the door has its own
// clock beside it (repair round, 2026-12-21: the door had been squeezed into a fifth of the camera's timeline, 0.28 s).
// progress 0 is the seat, THRESHOLD the swap (outside, half risen, looking along the car), 1 the walking view; Drive on runs it backwards.
//   - the door: a gas strut's eased clock, its own times per kind (DOOR_TIMES: the butterfly 0.9 s up and 0.7 s down,
//     owner-refs/briefs/brief-scarlatta.md item 2; a swing door 0.5 s open, 0.45 s shut). It starts with Get out; the
//     eye waits in the seat until it is EYE_WAITS open, so the opening is seen from the seat; it shuts once you are past
//     it (CLOSE_OUT) and may finish after you have control. Drive on opens it as you turn back to the car and shuts it
//     once you are in the seat (CLOSE_IN), finishing after the drive has control (Game.doorTail).
//   - the camera runs one path from the seat out through the doorway and up to the walking eye: two cubics that meet at
//     the swap point (SWAP_AT, in the car's frame) with the same velocity (SWAP_V, metres a second), so it never stops
//     or kinks there, whatever each half's own length;
//   - the head: you look along your own car as you rise (2026-12-22, the join with v101). The two scenes' trees, skyline
//     and walls differ, so at a level look they change in one frame; looking 55 degrees down at the asphalt hid that and
//     filled the phone with plain grey for half a second. What both scenes share is the car: at the swap the look runs
//     forward along its flank, 35 degrees down at most, and the open door, the sill, the wheel and the mirror fill the
//     frame with the ground beside them; the scenery is past its top edge (STEP_FOV). One
//     even turn (glide) from the dash to there, one on to the place. The ground is one tone in both (STEP_GROUND in the walking pages' asphalt, eased into its
//     own grain with the sky), the drive's hard shadow of the car has faded by then (bare; the walking pages' Low has
//     none), and the look rises to the place on the walking side. Getting back in is the same in reverse;
//   - the eye adapts (adapt): a cabin is darker than a parking lot, so the shade is lifted while the eye is between the
//     two, nothing at either end (Game and the walking pages read it), and the walking page wears the drive's sky at the
//     swap and eases into its own (sky);
//   - the field of view eases from the seat's to STEP_FOV by the swap (the narrower frame shows the car and the ground
//     beside it, not the scenery over them), and opens to the walking view's after it.
export const DOOR_TIMES = { butterfly: { open: 0.9, close: 0.7 }, swing: { open: 0.5, close: 0.45 } } as const;
export const EYE_WAITS = 0.5, CLOSE_OUT = 0.86, CLOSE_IN = 0.1;
/** the eye's own time seat to walking view, seconds. (Reduced motion keeps it: half the time is twice the speed, 5 m/s
 *  past the door, which is the motion to avoid. It drops the dip and the roll instead.) */
export const EYE_SECONDS = 1.14;
/** the steepest turn the walking half may make, radians a second at its peak (glide's peak over its mean: 1 / (1 - r)) */
const TURN_MAX = (205 * Math.PI) / 180;
/** Drive on's two halves together, seconds, and the clock's longest frame (clock): each half ends on a frame, so on a slow
 *  device it rounds up to one. (A wide turn at V&V on Ultra took 1.813 s of the 1.8 it may) */
const BACK_ALL = 1.75, FRAME = 1 / 16;
/** Drive on facing away from the car whose wide seat view already takes WAY_BACK: the time left turned it at 253 degrees a
 *  second. There the two halves share BACK_ALL like this */
const FAR_HALF = 0.866, FAR_WAY = 0.8745;
/** Drive on to the chase camera: both halves together, seconds, and the walking half's steepest turn, radians a second */
const BACK_CHASE = 2.375, CHASE_TURN = (228 * Math.PI) / 180;
/** the walking half's turn: eased over this share at each end, steady between; the look is up by RISE_BY of it */
const TURN_R = 0.11, RISE_BY = 0.72;
/** the walking half's longest, seconds: Get out (the whole step inside 1.8 s with the butterfly's wait) and Drive on */
const HALF_OUT = 0.62, HALF_BACK = 1.06;
/** the look at the swap: 34 degrees down (at most 35: no frame looks straight down, owner-refs/briefs/prize-cars-2026-12-21.md);
 *  with STEP_FOV the horizon is at the frame's top edge) */
const STEP_PITCH = -0.605;
/** and its heading: toward the car from the way it points, along its flank. (An open swing door stands across the frame's
 *  left itself; turned further in, the look meets the dash, which the walking page's car does not have) */
const STEP_YAW = { butterfly: -0.25, swing: -0.14 } as const;
/** the field of view at the swap, at most (2026-12-23). The two scenes draw the district differently past the car, so a
 *  strip of other trees, walls and lane lines changed in one frame at the top edge. At this frame and heading the strip
 *  holds the door, its mirror and the ground just ahead of the car, which both scenes share; the rest comes into the
 *  picture from its edge as the walking view opens up. (An upright phone's; the walking view's 62 lying down is narrower) */
const STEP_FOV = 69;
/** Drive on widens it to the seat's at most this fast, degrees a second (eased over FOV_R at each end), and takes the time
 *  that needs, WAY_BACK seconds at most */
const FOV_MAX = 28.5, FOV_R = 0.1, WAY_BACK = 0.92;
/** the share of the turn by which the head has gone from the dash to that look */
const PITCH_BY = 0.85;
/** the drive's hard shadow of the car fades over this part of the turn, and comes back over it on Drive on */
const BARE = [0.35, 0.85] as const;
/** the daylight still in your face at the swap, a share of STEP_GLARE (sunlit ground, just out of a dark cabin) */
const SWAP_GLARE = 1;
/** the asphalt at the swap in the walking pages, no grain: the tone that draws there as the drive's own street (0x494c51,
 *  anaheim/StreetMesh.ts) does in the drive's light, on the Retro look (Low) and the realistic one (HD and Ultra), whose
 *  daylight and grade differ between Diamond Boulevard (lot) and Vega & Vinnie's (bar), and STEP_STREET the same under the drive's own light; and the share of its colour the painted double line keeps, for the same reason */
export const STEP_GROUND = { low: 0x3d3e3f, lot: 0x58524f, bar: 0x56504d }, STEP_PAINT = { low: [0.86, 0.82, 0.62], high: [0.82, 0.73, 0.72] } as const;
/** the drive's street on foot under the drive's own light, HD and Ultra: at how much night (0 with the sun 8 degrees up or more), and
 *  the tone there at each venue. Measured at the swap from 4 PM to 10 PM, on each preset for itself (HD's street is warmer): it falls
 *  until just after sunset and only then rises to the night's */
export const STEP_STREET = {
  night: [0, 0.12, 0.5, 0.7, 0.8, 0.87, 0.945, 1],
  high: {
    lot: [0x4e4f4d, 0x4b493f, 0x46443d, 0x3f3f3a, 0x41403a, 0x49453d, 0x5a5147, 0x655c4d],
    bar: [0x494947, 0x544e44, 0x594d46, 0x4b443c, 0x4a4036, 0x4b4035, 0x58483c, 0x645042],
  },
  ultra: {
    lot: [0x52524f, 0x4d5249, 0x465251, 0x3d474a, 0x3f484a, 0x45504f, 0x556160, 0x5d6967],
    bar: [0x4c4c4a, 0x55574e, 0x525b58, 0x464c4b, 0x424845, 0x474e4b, 0x565c57, 0x6f7369],
  },
};
/** the shaders' own copies: `walk` how far the walking pages' asphalt and paint wear that tone (CabinStep.sky), `bare`
 *  how far the drive's street has let go of the car's hard shadow and its grain (CabinStep.bare) */
export const STEP_U = { walk: { value: 0 }, bare: { value: 0 } };
/** and the share of it by which the eye has adapted to the daylight the open door lets in */
const ADAPT_BY = 0.55;
// the swap, in the car's frame (x left is -x, y up, z back): past the skin, half risen; and the eye's velocity through
// it, metres a second: outward and rising
const SWAP_AT = new Vector3(-1.36, 1.05, 0.8), SWAP_V = new Vector3(-1.4, 0.5, 0.5);
/** the door point the walking pages place you by (lot-arrival.ts driverDoor), car frame */
const DOOR_AT = { x: -1.55, z: 0.75 };
/** from the chase view the camera comes round to the door at this mean speed, metres a second (it is 6 to 7 m away) */
const CRANE_MS = 4.6;
/** the third-person camera's mean speed from the door to its place behind you, metres a second (peak about 3/2 of it) */
const THIRD_MS = 1.9;
/** the darks' lift at the swap on the Retro look, the same curve in both scenes' last pass (display colour, before its
 *  ink and palette): the eye comes out of a dark cabin, so the headliner, the door's trim and the car's hard shadow beside
 *  the door read as shade with a little of the sky in it, not as black holes. It adds this much to a black, a third of it
 *  to a mid grey and nothing to a light; 0 at the seat and on foot. (Lifting the toon shade's own skylight instead moved
 *  the walking page's asphalt by a third and the driving lot, whose materials keep their own shader, not at all) */
export const STEP_LIFT = 0.9;
export const STEP_LIFT_GLSL = `vec3 stepLift( vec3 c, vec2 k ) { vec3 q = 1.0 - clamp( c, 0.0, 1.0 ); q *= q; return c + max( c, 0.0 ) * q * q * ( k.x * vec3( 0.92, 1.0, 1.12 ) + k.y ); }`;
/** and the glare as you go through the doorway: daylight on the raised leaf and the trim in front of your face. It adds
 *  this much to a black and a third of it to a mid tone at the middle of the turn, nothing at either end of it */
export const STEP_GLARE = 0.7;
/** the sky's light in the walking pages at the swap by night, HD and Ultra, times their own: the drive's night has a light of its
 *  own in its darks (ultraPost.ts lift) and theirs has not, so the car and the asphalt beside you went near black */
export const STEP_SKY_NIGHT = 10;
/** what that comes to at this hour (night 0..1, the pages' own): nearly nothing at sunset, where the pages have the drive's own evening (2026-12-28) */
export const stepSky = (night: number, byCar: number) => 1 + (STEP_SKY_NIGHT - 1) * byCar * night ** 3;
/** the same two on the realistic look (HD and Ultra: the drive's output pass, both walking pages' grade), and its own curve.
 *  There the darks are far darker, and what is added to a black is a veil: at the middle of the turn every tone under a
 *  tenth came out as one grey, by day over the asphalt and at night over the whole picture (2026-12-27). So the shade is
 *  multiplied: 1.8 times near black, 1.2 times in a mid shade (the asphalt), nothing at the light end, and a black stays black */
export const STEP_LIFT_HD = 0.45, STEP_GLARE_HD = 0.35;
/** and by night this share of both: the asphalt there is dark enough to take nearly the whole of it (34 and 42 % over its own) */
export const STEP_NIGHT_HD = 0.58;
/** and at sunset, where the asphalt is darkest of all (21 of 255) and a share of it shows most: with more, it stood 39 % over its own */
export const STEP_DUSK_HD = 0.52;
/** the share of both at this hour, by the sun's height in degrees: whole at midday and less as it sinks, for the asphalt goes dark
 *  with it and a dark one shows more of it (at 6:48 PM the whole of it stood 50 % over the street's own); from 6 degrees down
 *  sunset's, and then the night's. Measured at both venues at five heights */
export const stepShare = (daylight: number, sun: number) => { const ease = (t: number) => t * t * (3 - 2 * t), low = STEP_NIGHT_HD + (STEP_DUSK_HD - STEP_NIGHT_HD) * ease(clamp01((daylight - 0.2) / 0.5)); return low + (1 - low) * clamp01((sun - 6) / 40) ** 1.2; };
export const STEP_LIFT_HD_GLSL = `vec3 stepLift( vec3 c, vec2 k ) { vec3 q = 1.0 - clamp( c, 0.0, 1.0 ); q *= q; return c + max( c, 0.0 ) * q * q * ( k.x * vec3( 0.92, 1.0, 1.12 ) + k.y ); }`;
/** the soft patch under the car at the swap, a share of its own strength */
export const STEP_PATCH = 0.45;
/** the drive's own share of it at this hour, HD and Ultra: under a low sun the page on foot has next to none of it beside the sill
 *  (43 of 255 there against the drive's 26 at Vega & Vinnie's), and it laid a black band along the car */
export const stepPatch = (daylight: number, sun: number) => { const ease = (t: number) => t * t * (3 - 2 * t); return STEP_PATCH + (0.15 - STEP_PATCH) * ease(clamp01((daylight - 0.2) / 0.5)) * (1 - clamp01((sun - 13) / 33)); };
/** an even turn: eased over its first and last quarter, steady between (peak 4/3 of the mean; a smoothstep's is 3/2) */
export const glide = (x: number, r = 0.25) => { const k = 1 / (2 * r * (1 - r)); x = clamp01(x); return x < r ? k * x * x : x > 1 - r ? 1 - k * (1 - x) * (1 - x) : (x - r / 2) / (1 - r); };
const h00 = (t: number) => 2 * t * t * t - 3 * t * t + 1, h10 = (t: number) => t * t * t - 2 * t * t + t;
const h01 = (t: number) => -2 * t * t * t + 3 * t * t, h11 = (t: number) => t * t * t - t * t;
/** the walking view's field of view (the pages' own rule, main.ts and sportsbar/main.ts) */
const walkFov = () => (innerHeight > innerWidth ? 78 : 62), stepFov = () => Math.min(walkFov(), STEP_FOV);
/** the door's eased opening from its clock (a gas strut: soft at both ends) and the clock for an opening */
const strut = (t: number) => { const x = clamp01(t); return x * x * x * (x * (x * 6 - 15) + 10); };
/** the strut's clock at EYE_WAITS open (its curve is even about the middle) */
const DOOR_WAIT = 0.5;
/** the eye's dip under the roof's edge on the way through the doorway, metres */
const DIP = 0.13;
/** the chase camera's swing out round the car's tail, metres */
const ROUND = 0.9;
/** the lean back on the way, metres, over the first share of the way out */
const LEAN = 0.09, LEAN_BY = 0.6;
/** the way out keeps ahead of the doorway's rear edge by this much, metres, from THROUGH[1] to THROUGH[2] of the way (the eye
 *  crosses the car's side at about 0.65), and then goes back along the flank to the swap. (2026-12-27: the eye went straight
 *  from the seat to the swap, up to 10 cm behind that edge: through the rear pillar, whose paint filled a quarter of the
 *  frame for a few frames, the "ground colour jump" of tests/anaheim-park.mjs) */
const CLEAR = 0.06, THROUGH = [0.1, 0.55, 0.66, 1] as const;
/** the walking page eases from the drive's light and sky to its own over this long after the swap */
const SKY_SECONDS = 1.5;
const unstrut = (a: number) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (strut(m) < a) lo = m; else hi = m; } return (lo + hi) / 2; };

/**
 * One eye path, measured from the car's driver side. The world and walking
 * scenes have different origins. They exchange the eye just outside the
 * door, half risen and looking forward along the car.
 * No retained image, readback or extra render target.
 */
export class CabinStep {
  progress = 0;
  ready = false;
  presented = false;
  returning = false;
  /** built ahead while parked (owner, 2026-12-15: getting out "took forever and was glitchy"): the walking page builds
   *  its scene behind the parked car and waits at canDrawLot; the game's keys still work until Get out clears this */
  held = false;
  private seconds = 0;
  /** game seconds since Get out (or Drive on) began: the tests read the step's length */
  elapsed = 0;
  readonly seat = new Vector3();
  private readonly seatLook = new Quaternion();
  private readonly low = new Vector3();
  private readonly look = new Quaternion();
  private readonly roll = new Euler(0, 0, 0, 'YXZ');
  private seatFov = 0;
  private yaw = 0;
  /** the car's heading (the walking page shares the game's axes): the step's velocity turns with it */
  private carYaw = 0;
  private seatYaw = 0;
  private seatPitch = 0;
  private seatRoll = 0;
  /** the view is a camera outside the car (the chase view): nothing to wait for behind the door, and a longer way */
  outside = false;
  /** the drive half's own seconds */
  private way = THRESHOLD * EYE_SECONDS;
  private readonly stepV = new Vector3();
  private readonly carAt = new Vector3();
  private readonly tmp = new Vector3();
  /** the largest share of the door's opening the bay allows (the walking page measures it: a neighbour close) */
  doorLimit = 1;
  /** the door's kind (its times); the drive sets it from the car's door */
  doorKind: 'swing' | 'butterfly' = 'swing';
  /** the doorway's rear edge at the belt, z in the car's frame (car-doors.ts doorOutline); the drive sets it from the car */
  doorRear = Infinity;
  private doorT = 0;
  private doorDir: -1 | 0 | 1 = 0;
  private doorStamp = -1;
  /** the door's opening now, 0 shut .. 1 open, from its own clock (it can still be shutting after the step ends) */
  get door() { return strut(this.doorT); }
  /** the door is still moving or open (the drive and the page keep ticking it after the step) */
  get doorBusy() { return this.doorDir !== 0 || this.doorT > 0; }
  private readonly duration = EYE_SECONDS;
  private done!: () => void;
  readonly entered = new Promise<void>(resolve => { this.done = resolve; });
  private back!: () => void;
  private readonly seated = new Promise<void>(resolve => { this.back = resolve; });

  constructor(eye: PerspectiveCamera, car: Object3D, private readonly reduced: boolean,
    readonly show: () => void, readonly resume: () => void,
    private readonly retire: () => void, private readonly retireLot: () => void) {
    this.rebase(eye, car);
  }
  /** the seat as it is now (a step built ahead while parked takes the view at Get out, free look included) */
  rebase(eye: PerspectiveCamera, car: Object3D, sink = 0) {
    this.sink = sink;
    this.seat.copy(eye.position);
    this.seatLook.copy(eye.quaternion);
    this.seatFov = eye.fov;
    this.carYaw = car.rotation.y; this.carAt.copy(car.position);
    this.roll.setFromQuaternion(eye.quaternion, 'YXZ');
    this.seatPitch = this.roll.x; this.seatYaw = this.roll.y; this.seatRoll = this.roll.z;
    this.outside = Math.hypot(this.seat.x - car.position.x, this.seat.z - car.position.z) > 2;
    this.low.copy(this.step.at).applyQuaternion(car.quaternion).add(car.position);
    this.way = this.outside ? Math.min(1.68, Math.max(THRESHOLD * EYE_SECONDS, this.seat.distanceTo(this.low) / CRANE_MS)) : THRESHOLD * EYE_SECONDS;
    this.stepV.copy(SWAP_V).applyAxisAngle(UP, this.carYaw);
    this.aimStep();
  }
  private sink = 0;
  /** the seat rides on a body that may still be settling (hover.ts): it stays the seat's own place, so the eye comes back to it */
  ride(sink: number) { if (!this.outside) this.seat.y += sink - this.sink; this.sink = sink; }
  /** the swap's own pose, in the car's frame (fields, so a proof script can try others at one parking) */
  readonly step = { pitch: STEP_PITCH, yaw: null as number | null, at: SWAP_AT.clone() };
  private aimStep() { this.yaw = this.carYaw + (this.step.yaw ?? STEP_YAW[this.doorKind]); }
  /** the drive half's one clock, 0 in the seat .. 1 at the swap: the head turns by it and the arms move by it (PlayerCar.stepOut) */
  turn = 0;
  /** how far the body has turned with the head since the seat, radians about the vertical in the car's frame */
  get bodyYaw() { return wrap(this.yaw - this.carYaw) * glide(this.turn); }
  /** how far the eye has adapted from the cabin toward the lot's light: 0 in the seat, 1 at the swap (the drive side) */
  adapt = 0;
  /** how far the drive's hard shadow of the car has faded: 0 in the seat, 1 at the swap */
  bare = 0;
  /** the daylight in your face half way through the doorway (STEP_GLARE), 0 at the seat, SWAP_GLARE of it at the swap, and
   *  again beside the car on the walking side */
  glare = 0;
  /** how much of the drive's own light and sky the walking page wears: 1 at the swap, eased away over SKY_SECONDS (past
   *  the step's end), and back to 1 by the swap on Drive on */
  sky = 1;
  /** the same for the night light by the car (STEP_SKY_NIGHT): gone by half way to the walking view, before you look up at the place */
  get byCar() { return 1 - curve(clamp01((this.progress - THRESHOLD) / (1 - THRESHOLD) / 0.5)); }
  private skyT = 0;

  get active() { return this.returning || this.progress < 1; }
  private clock(dt: number) { return Math.min(1 / 16, Math.max(1 / 144, dt)); }
  /** the door's clock: one tick a frame whichever scene draws (the stamp keeps a frame both run in from counting twice) */
  tickDoor(dt: number) {
    const now = performance.now();
    if (now - this.doorStamp < 4) return;
    this.doorStamp = now;
    const s = this.clock(dt), T = DOOR_TIMES[this.doorKind];
    if (this.doorDir > 0) { this.doorT = Math.min(1, this.doorT + s / T.open); if (this.doorT === 1) this.doorDir = 0; }
    else if (this.doorDir < 0) { this.doorT = Math.max(0, this.doorT - s / T.close); if (this.doorT === 0) this.doorDir = 0; }
  }
  private openDoor() { this.doorDir = this.doorT < 1 ? 1 : 0; }
  private shutDoor() { if (this.doorDir >= 0 && this.doorT > 0) this.doorDir = -1; }
  /** the page's door as it stands (a butterfly held open beside the car): Drive on starts from there, no pop */
  seedDoor(a: number) { if (a > this.door + 1e-3) this.doorT = unstrut(a); }
  private advance(dt: number) {
    const seconds = this.clock(dt);
    this.seconds += seconds;
    return seconds / this.duration;
  }
  /** On a cold mount the driver turns to check the opening, leaning
   * progressively farther with a small moving shoulder/neck arc. */
  drive(eye: PerspectiveCamera, dt: number) {
    this.elapsed += this.clock(dt);
    if (!this.returning) this.openDoor();
    const was = this.doorT;
    this.tickDoor(dt);
    // on the frame the door comes open enough the eye takes only what is left of that frame: the head turns on the
    // door's clock and then on the eye's, and both in one frame read as a jolt (332 degrees a second for one frame)
    const now = this.returning || was >= DOOR_WAIT || this.doorT <= was ? 1 : clamp01((this.doorT - DOOR_WAIT) / (this.doorT - was));
    // the eye stays in the seat until the door is EYE_WAITS open (on Drive on: may not pass into the cabin before)
    const waits = !this.outside && this.door < EYE_WAITS, pace = (THRESHOLD * this.duration) / this.way;
    if (this.returning) {
      const d = this.advance(dt) * pace;
      this.progress = waits ? Math.max(Math.min(this.progress, 0.3), this.progress - d) : Math.max(0, this.progress - d);
      if (this.progress <= CLOSE_IN) this.shutDoor();
    }
    else if (waits) { /* the eye stays in the seat; the head is already turning (below) */ }
    else if (this.ready) this.progress = Math.min(THRESHOLD, this.progress + this.advance(dt) * pace * (this.outside ? 1 : now));
    else { this.seconds += this.clock(dt) * now; this.progress = 0.29 * (1 - Math.exp(-this.seconds * 2.1)); }
    const x = clamp01(this.progress / THRESHOLD), still = this.reduced ? 0 : 1;
    const bump = Math.sin(x * Math.PI) ** 2;                    // zero, and flat, at the seat and at the step
    const half = this.way;                                      // this half's seconds (the cubic's end velocity)
    // seat -> the swap: a cubic arriving with the walking side's starting velocity
    const line = (t: number, out: Vector3) => out.copy(this.seat).multiplyScalar(h00(t)).addScaledVector(this.low, h01(t)).addScaledVector(this.stepV, h11(t) * half);
    const sn = Math.sin(this.carYaw), cs = Math.cos(this.carYaw);
    let ahead = 0;   // (how far ahead of that line the doorway asks for, on this car)
    if (!this.outside) { const p = line(THROUGH[2], this.tmp).sub(this.carAt); ahead = Math.max(0, p.x * sn + p.z * cs - (this.doorRear - CLEAR)) * curve(clamp01((x - THROUGH[0]) / (THROUGH[1] - THROUGH[0]))) * (1 - glide(clamp01((x - THROUGH[2]) / (THROUGH[3] - THROUGH[2])), 0.2)); }
    line(x, eye.position); eye.position.x -= sn * ahead; eye.position.z -= cs * ahead;
    // (you lean back first, clear of the windscreen pillar, then out: straight across, the eye passed 13 cm behind it)
    if (!this.outside) { const s = LEAN * still * Math.sin(Math.PI * clamp01(x / LEAN_BY)) ** 2; eye.position.x += Math.sin(this.carYaw) * s; eye.position.z += Math.cos(this.carYaw) * s; }
    // (from the chase camera: out round the car's tail, not over its corner, whose red filled the frame for a tenth of a second)
    else { const s = ROUND * bump; eye.position.x -= Math.cos(this.carYaw) * s; eye.position.z += Math.sin(this.carYaw) * s; }
    eye.position.y -= (this.outside ? 0 : DIP) * still * bump + 0.004 * bump * Math.sin(this.seconds * 3.2);   // (and a breath of sway while the walk is still building)
    // the head: one even turn on one clock, the door's wait and then the eye's way out (both linear in time, so the rate
    // never steps between them); Drive on has no wait. It lifts to the horizon by PITCH_BY of the turn
    const wait = DOOR_WAIT * DOOR_TIMES[this.doorKind].open, w = this.returning || this.outside ? 0 : wait / (wait + half);
    const turn = this.turn = w * clamp01(this.doorT / DOOR_WAIT) + (1 - w) * x;
    const yaw = this.seatYaw + wrap(this.yaw - this.seatYaw) * glide(turn);
    const pitch = this.seatPitch + (this.step.pitch - this.seatPitch) * curve(clamp01(turn / PITCH_BY));
    eye.quaternion.setFromEuler(this.roll.set(pitch, yaw, this.seatRoll * (1 - curve(turn)) - 0.05 * still * bump, 'YXZ'));
    if (x === 0 && turn === 0) eye.quaternion.copy(this.seatLook);
    this.adapt = curve(clamp01(turn / ADAPT_BY));
    this.bare = curve(clamp01((turn - BARE[0]) / (BARE[1] - BARE[0])));
    { const s = Math.sin(clamp01(turn) * Math.PI) ** 2; this.glare = turn < 0.5 ? s : SWAP_GLARE + (1 - SWAP_GLARE) * s; }
    eye.fov = this.seatFov + (stepFov() - this.seatFov) * glide(turn, FOV_R);
    eye.near = 0.05;   // (the seat's, all the way: it grew to 0.25 half way out and cut the pillar's lining, 13 cm from your eye, into a torn black flap)
    eye.updateProjectionMatrix();
    if (this.returning && this.progress === 0) this.back();
  }
  /** the swap itself as the drive sees it: where drive() puts the eye at THRESHOLD */
  atSwap(eye: PerspectiveCamera) {
    eye.position.copy(this.low); eye.quaternion.setFromEuler(this.roll.set(this.step.pitch, this.yaw, 0, 'YXZ'));
    eye.fov = stepFov(); eye.updateProjectionMatrix();
  }
  private lastDriveTick: number | null = null;
  /** The final drive pose is a real frame. Retire the drive after issuing
   * that draw, before the walking page allocates its first full targets. */
  drove(now: number) {
    if (this.returning || this.lastDriveTick !== null || this.progress !== THRESHOLD) return;
    this.lastDriveTick = now;
    this.retire();
  }
  /** on the way out the drive has drawn its last and let its sky go: its picture stands until the walk's first (half a second at most).
   *  A second one, without that sky, turned a silver car dark for one frame (2026-12-28) */
  stands(now: number) { return this.active && !this.returning && !this.presented && this.lastDriveTick !== null && now - this.lastDriveTick < 500; }
  /** the drive's last draw was sent in this very tick: a program read now would wait for all of it (the walk's warm-up skips one) */
  drew(now: number) { return this.lastDriveTick === now; }
  /** Both loops get the same browser timestamp in one display tick. A
   * second full scene draw in that tick would replace the first before
   * presentation. Start the walk on the next tick in either callback order. */
  canDrawLot(now: number, warm = true) {
    if (warm) this.ready = true;   // (built, and its programs read: until then the eye waits at the open door, lot-warmup.ts `done`)
    return this.lastDriveTick !== null && now !== this.lastDriveTick;
  }
  /** The walk reached the door last tick. Present the first drive frame
   * synchronously in this one, without first drawing a hidden walk frame. */
  resumeAtDoor() {
    if (!this.returning || !this.presented || this.progress !== THRESHOLD) return false;
    this.presented = false;
    this.resume();
    return true;
  }
  /** Called just after the normal walking rig, before visibility and rendering. */
  walk(eye: PerspectiveCamera, door: { x: number; z: number }, dt: number) {
    if (this.progress < THRESHOLD) return;
    if (!this.returning && this.presented) { this.skyT = Math.min(1, this.skyT + this.clock(dt) / SKY_SECONDS); this.sky = 1 - curve(this.skyT); }
    if (!this.active) return;
    this.elapsed += this.clock(dt);
    // the half's pace: a wide turn between the step's look and the rig's is taken more slowly, so the view never turns
    // faster than TURN_MAX at its peak (both ways; Get out's was left at full speed before the repair round)
    const base = (1 - THRESHOLD) * this.duration;
    const fresh = this.half < 0;
    if (fresh) {
      if (this.returning) this.skyFrom = this.sky;
      this.aimStep();
      this.look.setFromEuler(this.roll.set(this.step.pitch, this.yaw, 0, 'YXZ'));
      const angle = eye.quaternion.angleTo(this.look);
      const want = Math.max(base, angle / (1 - TURN_R) / TURN_MAX);
      let most = this.returning ? HALF_BACK : HALF_OUT;
      if (this.returning && !this.outside) {
        most = Math.min(most, BACK_ALL - Math.ceil(this.way / FRAME) * FRAME - 0.004);
        if (want > most && most < FAR_HALF) { this.way = Math.min(this.way, FAR_WAY); most = FAR_HALF; }
      }
      this.half = Math.min(most, want);
      // (third person: the rig's camera is 2.4 m behind you, so this half is as long as that way needs at a walking pace)
      const c = Math.cos(this.carYaw), sn = Math.sin(this.carYaw), dx = this.step.at.x - DOOR_AT.x, dz = this.step.at.z - DOOR_AT.z;
      const far = Math.hypot(eye.position.x - (door.x + dx * c + dz * sn), eye.position.y - this.step.at.y, eye.position.z - (door.z - dx * sn + dz * c));
      if (far > 1.2) this.half = Math.max(this.half, Math.min(this.returning ? 2.27 - this.way : 1.62, far / THIRD_MS));
    }
    // (on to the chase camera, whose own half is up to 1.68 s: the two together stay inside BACK_CHASE. Facing away from the
    // car the turn is half a circle, 262 degrees a second in 0.76 s: this half takes what CHASE_TURN asks for, the crane the rest)
    if (fresh && this.returning && this.outside && this.half > 0.76) {
      this.half = Math.min(this.half, Math.max(0.76, eye.quaternion.angleTo(this.look) / (1 - TURN_R) / CHASE_TURN));
      this.way = Math.min(this.way, (Math.floor((BACK_CHASE - Math.ceil(this.half / FRAME) * FRAME) / FRAME)) * FRAME - 0.004);
    }
    const pace = base / this.half;
    if (this.returning) {
      this.openDoor();
      this.progress = Math.max(THRESHOLD, this.progress - this.advance(dt) * pace);
    }
    else if (this.presented) this.progress = Math.min(1, this.progress + this.advance(dt) * pace);
    if (!this.returning && this.progress >= CLOSE_OUT) this.shutDoor();
    const x = clamp01((this.progress - THRESHOLD) / (1 - THRESHOLD));
    // step -> the walking eye (the page's rig, placed just before this call): leaves the step with the drive side's
    // velocity and settles into the rig
    // (and beside the car: its flank, the open cabin and, in third person, your own back fill the view for a moment, a
    // black shape without it. As through the doorway, nothing at either end)
    this.glare = Math.min(1, (this.returning ? 1 : 0.5) * Math.sin(x * Math.PI) ** 2 + SWAP_GLARE * (1 - curve(x)));
    if (this.returning) this.sky = Math.max(this.skyFrom, curve(clamp01((1 - x) / 0.6)));
    this.tmp.copy(eye.position);
    const c = Math.cos(this.carYaw), sn = Math.sin(this.carYaw), dx = this.step.at.x - DOOR_AT.x, dz = this.step.at.z - DOOR_AT.z;
    this.stepV.copy(SWAP_V).applyAxisAngle(UP, this.carYaw);
    eye.position.set(door.x + dx * c + dz * sn, this.step.at.y, door.z - dx * sn + dz * c)
      .multiplyScalar(h00(x)).addScaledVector(this.stepV, h10(x) * this.half).addScaledVector(this.tmp, h01(x));
    // the look comes up off the ground before the turn is done (and on Drive on goes down last): turning at one rate
    // on both, it crossed the bare asphalt between the car and the place with the horizon at the very top
    this.roll.setFromQuaternion(eye.quaternion, 'YXZ');
    const up = glide(x / RISE_BY, TURN_R), round = glide(x, TURN_R);
    eye.quaternion.setFromEuler(this.roll.set(this.step.pitch + (this.roll.x - this.step.pitch) * up, this.yaw + wrap(this.roll.y - this.yaw) * round, this.roll.z * round, 'YXZ'));
    eye.fov = stepFov() + (walkFov() - stepFov()) * glide(x, TURN_R); eye.updateProjectionMatrix();
    if (this.progress === 1 && !this.returning) this.done();
  }
  /** Transfer visibility synchronously with a completed render. */
  drawn() {
    if (!this.active) return;
    if (this.progress !== THRESHOLD) return;
    if (!this.presented && !this.returning) {
      this.presented = true;
      this.show();
    } else if (this.presented && this.returning) this.retireLot();
  }
  /** the walking half's own seconds (-1: not measured yet) */
  private half = -1;
  private skyFrom = 0;
  returnToSeat() {
    this.returning = true;
    this.half = -1;
    // (the way back to the seat's wider view: this half takes a little longer than Get out's, which has the door's wait too)
    if (!this.outside) this.way = Math.min(WAY_BACK, Math.max(THRESHOLD * EYE_SECONDS, (this.seatFov - stepFov()) / (1 - FOV_R) / FOV_MAX));
    this.elapsed = 0;
    this.openDoor();
    return this.seated;
  }
  cancel() { this.done(); this.back(); }
}
