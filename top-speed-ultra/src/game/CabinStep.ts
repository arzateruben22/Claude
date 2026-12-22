import { Euler, Quaternion, Vector3, type PerspectiveCamera, type Object3D } from 'three';
const UP = new Vector3(0, 1, 0);

const THRESHOLD = 0.58;
const curve = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// (2026-12-21, the owner: "make sure the animations when getting out the car and parking is super smooth and butterfly
// doors work accordingly") One timeline drives the camera and the swap between the two scenes; the door has its own
// clock beside it (repair round, 2026-12-21: the door had been squeezed into a fifth of the camera's timeline, 0.28 s).
// progress 0 is the seat, THRESHOLD the swap (looking down at the step), 1 the walking view; Drive on runs it backwards.
//   - the door: a gas strut's eased clock, its own times per kind (DOOR_TIMES: the butterfly 0.9 s up and 0.7 s down,
//     owner-refs/briefs/brief-scarlatta.md item 2; a swing door 0.5 s open, 0.45 s shut). It starts with Get out; the
//     eye waits in the seat until it is EYE_WAITS open, so the opening is seen from the seat; it shuts once you are past
//     it (CLOSE_OUT) and may finish after you have control. Drive on opens it as you turn back to the car and shuts it
//     once you are in the seat (CLOSE_IN), finishing after the drive has control (Game.doorTail).
//   - the camera runs one path from the seat out to the step and up to the walking eye: a cubic through the step with
//     the same velocity on both sides of the swap (STEP_V, in the car's frame), so it never stops or kinks there. The
//     step's look is STEP_PITCH down (was 65 degrees: the frame filled with the car's own shadow and went near-black;
//     at 17 degrees the head looks ahead, the lit lot fills the upper half of the frame and the black shadow under the car stays out of most of it) and turned part of the way toward the look the walking
//     page will hand over (walkYaw), so neither half whips round. Getting back in, the step looks forward along the car
//     (BACK_YAW), the way you turn to sit, not out to the lot;
//   - while the door opens the head glances toward it (GLANCE of the turn, the eye still in the seat), so the door is
//     seen rising or swinging out from the seat;
//   - the field of view eases from the seat's to the walking view's over the whole timeline, never back and forth.
export const DOOR_TIMES = { butterfly: { open: 0.9, close: 0.7 }, swing: { open: 0.5, close: 0.45 } } as const;
export const EYE_WAITS = 0.5, CLOSE_OUT = 0.86, CLOSE_IN = 0.1, LEAVE = 0.04;
/** the eye's own time seat to walking view, seconds (reduced motion: shorter, the door's cue kept) */
export const EYE_SECONDS = 1.2, EYE_SECONDS_REDUCED = 0.6;
/** the steepest turn either half may make, radians a second at its peak (the smoothstep's peak is 1.5x its mean) */
const TURN_MAX = (200 * Math.PI) / 180;
const STEP_PITCH = -0.3;
/** while the door opens and the eye waits in the seat, the head turns this share of the way toward the opening */
const GLANCE = 0.35;
// the camera's velocity through the step, metres per unit of progress, in the car's frame (x left is -x, y up, z back):
// outward a little and rising, so the path lifts out of the dip into the walking eye without a pause
const STEP_V = new Vector3(-0.35, 0.9, -0.08);
const BACK_YAW = 0.45;
const h00 = (t: number) => 2 * t * t * t - 3 * t * t + 1, h10 = (t: number) => t * t * t - 2 * t * t + t;
const h01 = (t: number) => -2 * t * t * t + 3 * t * t, h11 = (t: number) => t * t * t - t * t;
/** the walking view's field of view (the pages' own rule, main.ts and sportsbar/main.ts) */
const walkFov = () => (innerHeight > innerWidth ? 78 : 62);
/** the door's eased opening from its clock (a gas strut: soft at both ends) and the clock for an opening */
const strut = (t: number) => { const x = clamp01(t); return x * x * x * (x * (x * 6 - 15) + 10); };
const unstrut = (a: number) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (strut(m) < a) lo = m; else hi = m; } return (lo + hi) / 2; };

/**
 * One eye path, measured from the car's driver side. The world and walking
 * scenes have different origins. They exchange the eye at the down step,
 * while looking at the asphalt, before lifting to the walking eye height.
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
  private readonly seat = new Vector3();
  private readonly seatLook = new Quaternion();
  private readonly low = new Vector3();
  private readonly look = new Quaternion();
  private readonly roll = new Euler(0, 0, 0, 'YXZ');
  private seatFov = 0;
  private yaw = 0;
  private baseYaw = 0;
  /** the car's heading (the walking page shares the game's axes): the step's velocity turns with it */
  private carYaw = 0;
  private readonly stepV = new Vector3();
  private readonly tmp = new Vector3();
  /** the largest share of the door's opening the bay allows (the walking page measures it: a neighbour close) */
  doorLimit = 1;
  /** the door's kind (its times); the drive sets it from the car's door */
  doorKind: 'swing' | 'butterfly' = 'swing';
  private doorT = 0;
  private doorDir: -1 | 0 | 1 = 0;
  private doorStamp = -1;
  /** the door's opening now, 0 shut .. 1 open, from its own clock (it can still be shutting after the step ends) */
  get door() { return strut(this.doorT); }
  /** the door is still moving or open (the drive and the page keep ticking it after the step) */
  get doorBusy() { return this.doorDir !== 0 || this.doorT > 0; }
  private readonly duration: number;
  private done!: () => void;
  readonly entered = new Promise<void>(resolve => { this.done = resolve; });
  private back!: () => void;
  private readonly seated = new Promise<void>(resolve => { this.back = resolve; });

  constructor(eye: PerspectiveCamera, car: Object3D, reduced: boolean,
    readonly show: () => void, readonly resume: () => void,
    private readonly retire: () => void) {
    this.rebase(eye, car);
    this.duration = reduced ? EYE_SECONDS_REDUCED : EYE_SECONDS;
  }
  /** the seat as it is now (a step built ahead while parked takes the view at Get out, free look included) */
  rebase(eye: PerspectiveCamera, car: Object3D) {
    this.seat.copy(eye.position);
    this.seatLook.copy(eye.quaternion);
    this.seatFov = eye.fov;
    this.baseYaw = car.rotation.y + 1.17;
    this.carYaw = car.rotation.y;
    this.low.set(-1.55, 1.21, 0.75).applyQuaternion(car.quaternion).add(car.position);
    this.stepV.copy(STEP_V).applyAxisAngle(UP, this.carYaw);
    this.aimStep();
  }
  private walkYaw: number | null = null;
  private glance = 0;
  /** the walking page's first look (its rig's yaw, the camera's convention), told while it waits behind the drive */
  walkView(yaw: number) { if (this.walkYaw === null || Math.abs(wrap(yaw - this.walkYaw)) > 1e-3) { this.walkYaw = yaw; this.aimStep(); } }
  // the step's look turns part of the way toward the walking page's first look: outward (away from the car) up to
  // 0.7 rad, inward (toward the body) 0.3 at most, so the down-look never fills with the car's flank
  private aimStep() {
    const d = this.walkYaw === null ? 0 : wrap(this.walkYaw - this.baseYaw);
    this.yaw = this.baseYaw + Math.max(-0.3, Math.min(0.7, d));
  }
  // Drive on: the step's look forward along the car and a little out (you turn to sit), turned toward the look you
  // walked up with only as far as keeps it off the car's flank
  // the step's pitch: getting back in, half as far down (the eye finds the seat and the dash, not the dark footwell)
  private pitch() { return this.returning ? STEP_PITCH * 0.5 : STEP_PITCH; }
  private aimBack(eye: PerspectiveCamera) {
    const base = this.carYaw + BACK_YAW, f = this.tmp.set(0, 0, -1).applyQuaternion(eye.quaternion);
    const d = wrap(Math.atan2(-f.x, -f.z) - base);
    this.yaw = base + Math.max(-0.2, Math.min(0.6, d));
  }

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
  private openDoor() { if (this.doorT < 1) this.doorDir = 1; }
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
    this.tickDoor(dt);
    // the eye stays in the seat until the door is EYE_WAITS open (on Drive on: may not pass into the cabin before)
    const waits = this.door < EYE_WAITS;
    if (this.returning) {
      const d = this.advance(dt);
      this.progress = waits ? Math.max(Math.min(this.progress, 0.3), this.progress - d) : Math.max(0, this.progress - d);
      if (this.progress <= CLOSE_IN) this.shutDoor();
    }
    // (the eye stays; the head turns to the door, at most 1.1 of the turn's GLANCE share a second, so a quick swing door
    // does not whip the head round)
    else if (waits) this.glance = Math.min(GLANCE * curve(this.door / EYE_WAITS), this.glance + 1.1 * GLANCE * this.clock(dt));
    else if (this.ready) this.progress = Math.min(THRESHOLD, this.progress + this.advance(dt));
    else { this.seconds += this.clock(dt); this.progress = 0.29 * (1 - Math.exp(-this.seconds * 2.1)); }
    if (!this.returning && !waits) this.glance = Math.min(GLANCE, this.glance + 1.1 * GLANCE * this.clock(dt));
    // the head stays in the seat while the door starts to open, then turns out toward the step
    const x = clamp01((this.progress - LEAVE) / (THRESHOLD - LEAVE));
    const bump = Math.sin(x * Math.PI) ** 2;                    // zero, and flat, at the seat and at the step
    const t = this.returning ? 0 : this.seconds;
    const span = THRESHOLD - LEAVE;
    // seat -> step: a cubic arriving at the step with the walking side's starting velocity
    eye.position.copy(this.seat).multiplyScalar(h00(x)).addScaledVector(this.low, h01(x)).addScaledVector(this.stepV, h11(x) * span);
    eye.position.y -= 0.09 * bump + 0.01 * bump * Math.sin(t * 3.2);
    this.look.setFromEuler(this.roll.set(this.pitch(), this.yaw + 0.06 * bump * Math.sin(t * 1.97), -0.1 * bump, 'YXZ'));
    const g = this.returning ? 0 : this.glance;
    eye.quaternion.slerpQuaternions(this.seatLook, this.look, g + (1 - g) * curve(x));
    eye.fov = this.seatFov + (walkFov() - this.seatFov) * curve(this.progress);
    eye.near = 0.05 + 0.25 * Math.sin(x * Math.PI);
    eye.updateProjectionMatrix();
    if (this.returning && this.progress === 0) this.back();
  }
  private retired = false;
  /** Called by the walking loop, once its scene exists. Keep drawing the
   * driver until the door pose. Release its targets before the first walking
   * draw, and present only after that draw completes in this same callback. */
  canDrawLot() {
    if (this.retired) return true;
    this.ready = true;
    if (this.progress < THRESHOLD) return false;
    this.retired = true;
    this.retire();
    return true;
  }
  /** Called just after the normal walking rig, before visibility and rendering. */
  walk(eye: PerspectiveCamera, door: { x: number; z: number }, dt: number) {
    if (this.progress < THRESHOLD || !this.active) return;
    this.elapsed += this.clock(dt);
    // the half's pace: a wide turn between the step's look and the rig's is taken more slowly, so the view never turns
    // faster than TURN_MAX at its peak (both ways; Get out's was left at full speed before the repair round)
    if (this.halfScale < 0) {
      if (this.returning) this.aimBack(eye);
      this.look.setFromEuler(this.roll.set(this.pitch(), this.yaw, 0, 'YXZ'));
      const half = (1 - THRESHOLD) * this.duration, angle = eye.quaternion.angleTo(this.look);
      this.halfScale = Math.min(1, half / Math.max(1e-3, (1.5 * angle) / TURN_MAX));
      // (Get out keeps the whole step within 1.8 s: the butterfly's wait 0.45 s, the drive half 0.70 s, this half 0.62 s at most)
      // (Drive on: at most 1.0 s, with the drive half 0.8 s)
      this.halfScale = Math.max(this.halfScale, half / (this.returning ? 1.0 : 0.62));
    }
    if (this.returning) {
      this.openDoor();
      this.progress = Math.max(THRESHOLD, this.progress - this.advance(dt) * this.halfScale);
    }
    else if (this.presented) this.progress = Math.min(1, this.progress + this.advance(dt) * this.halfScale);
    if (!this.returning && this.progress >= CLOSE_OUT) this.shutDoor();
    const x = clamp01((this.progress - THRESHOLD) / (1 - THRESHOLD));
    // step -> the walking eye (the page's rig, placed just before this call): leaves the step with the drive side's
    // velocity and settles into the rig
    const span = 1 - THRESHOLD;
    this.tmp.copy(eye.position);
    this.stepV.copy(STEP_V).applyAxisAngle(UP, this.carYaw);
    eye.position.set(door.x, 1.21, door.z).multiplyScalar(h00(x)).addScaledVector(this.stepV, h10(x) * span).addScaledVector(this.tmp, h01(x));
    const k = 1 - curve(x);
    this.look.setFromEuler(this.roll.set(this.pitch(), this.yaw, 0, 'YXZ'));
    eye.quaternion.slerp(this.look, k);
    eye.fov = this.seatFov + (eye.fov - this.seatFov) * curve(this.progress);
    eye.updateProjectionMatrix();
    if (this.progress === 1 && !this.returning) this.done();
  }
  /** Transfer visibility synchronously with a completed render. */
  drawn() {
    if (!this.active) return;
    if (this.progress !== THRESHOLD) return;
    if (!this.presented && !this.returning) {
      this.presented = true;
      this.show();
    } else if (this.returning && this.presented) {
      this.presented = false;
      this.resume();
    }
  }
  private halfScale = -1;
  returnToSeat() {
    this.returning = true;
    this.halfScale = -1;
    this.elapsed = 0;
    this.openDoor();
    return this.seated;
  }
  cancel() { this.done(); this.back(); }
}
