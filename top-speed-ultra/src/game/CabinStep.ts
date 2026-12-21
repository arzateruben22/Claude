import { Euler, Quaternion, Vector3, type PerspectiveCamera, type Object3D } from 'three';
const UP = new Vector3(0, 1, 0);

const THRESHOLD = 0.58;
const curve = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
// (2026-12-21, the owner: "make sure the animations when getting out the car and parking is super smooth and butterfly
// doors work accordingly") One timeline drives the door, the camera and the swap between the two scenes, so they can
// never disagree. progress 0 is the seat, THRESHOLD the swap (looking down at the step), 1 the walking view; Drive on
// runs the same timeline backwards.
//   - the door opens over the first DOOR_OPEN of the timeline (before the camera has left the seat: the head only
//     starts to turn at LEAVE), is open through the swap and closes over the last 1 - DOOR_SHUT, behind you (on the
//     way back: opens as you reach it, closes as you settle in the seat);
//   - the camera runs one path from the seat out to the step and up to the walking eye: a cubic through the step with
//     the same velocity on both sides of the swap (STEP_V, in the car's frame), so it never stops or kinks there;
//   - the field of view eases from the seat's to the walking view's over the whole timeline, never back and forth.
export const DOOR_OPEN = 0.2, DOOR_SHUT = 0.8, LEAVE = 0.08;
/** the door's opening (0 shut .. 1 open) at a point of the timeline, eased like a gas strut at both ends */
export const doorAt = (p: number) => p <= 0 || p >= 1 ? 0 : p < DOOR_OPEN ? curve(p / DOOR_OPEN) : p > DOOR_SHUT ? curve((1 - p) / (1 - DOOR_SHUT)) : 1;
// the camera's velocity through the step, metres per unit of progress, in the car's frame (x left is -x, y up, z back):
// outward a little and rising, so the path lifts out of the dip into the walking eye without a pause
const STEP_V = new Vector3(-0.35, 0.9, -0.08);
const h00 = (t: number) => 2 * t * t * t - 3 * t * t + 1, h10 = (t: number) => t * t * t - 2 * t * t + t;
const h01 = (t: number) => -2 * t * t * t + 3 * t * t, h11 = (t: number) => t * t * t - t * t;
/** the walking view's field of view (the pages' own rule, main.ts and sportsbar/main.ts) */
const walkFov = () => (innerHeight > innerWidth ? 78 : 62);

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
  private readonly seat = new Vector3();
  private readonly seatLook = new Quaternion();
  private readonly low = new Vector3();
  private readonly look = new Quaternion();
  private readonly roll = new Euler(0, 0, 0, 'YXZ');
  private seatFov = 0;
  private yaw = 0;
  /** the car's heading (the walking page shares the game's axes): the step's velocity turns with it */
  private carYaw = 0;
  private readonly stepV = new Vector3();
  private readonly tmp = new Vector3();
  /** the largest share of the door's opening the bay allows (the walking page measures it: a neighbour close) */
  doorLimit = 1;
  /** the door's opening now, from the timeline (0 before Get out and after Drive on) */
  get door() { return doorAt(this.progress); }
  private readonly duration: number;
  private done!: () => void;
  readonly entered = new Promise<void>(resolve => { this.done = resolve; });
  private back!: () => void;
  private readonly seated = new Promise<void>(resolve => { this.back = resolve; });

  constructor(eye: PerspectiveCamera, car: Object3D, reduced: boolean,
    readonly show: () => void, readonly resume: () => void,
    private readonly retire: () => void) {
    this.rebase(eye, car);
    // (reduced motion: shorter, the cue kept: the door still opens and shuts and the view still moves out)
    this.duration = reduced ? 0.6 : 1.42;
  }
  /** the seat as it is now (a step built ahead while parked takes the view at Get out, free look included) */
  rebase(eye: PerspectiveCamera, car: Object3D) {
    this.seat.copy(eye.position);
    this.seatLook.copy(eye.quaternion);
    this.seatFov = eye.fov;
    this.yaw = car.rotation.y + 1.17;
    this.carYaw = car.rotation.y;
    this.low.set(-1.55, 1.21, 0.75).applyQuaternion(car.quaternion).add(car.position);
    this.stepV.copy(STEP_V).applyAxisAngle(UP, this.carYaw);
  }


  get active() { return this.returning || this.progress < 1; }
  private advance(dt: number) {
    const seconds = Math.min(1 / 16, Math.max(1 / 144, dt));
    this.seconds += seconds;
    return seconds / this.duration;
  }
  /** On a cold mount the driver turns to check the opening, leaning
   * progressively farther with a small moving shoulder/neck arc. */
  drive(eye: PerspectiveCamera, dt: number) {
    const d = this.advance(dt);
    if (this.returning) this.progress = Math.max(0, this.progress - d);
    else if (this.ready) this.progress = Math.min(THRESHOLD, this.progress + d);
    else this.progress = 0.29 * (1 - Math.exp(-this.seconds * 2.1));
    // the head stays in the seat while the door starts to open, then turns out toward the step
    const x = clamp01((this.progress - LEAVE) / (THRESHOLD - LEAVE));
    const bump = Math.sin(x * Math.PI) ** 2;                    // zero, and flat, at the seat and at the step
    const t = this.returning ? 0 : this.seconds;
    const span = THRESHOLD - LEAVE;
    // seat -> step: a cubic arriving at the step with the walking side's starting velocity
    eye.position.copy(this.seat).multiplyScalar(h00(x)).addScaledVector(this.low, h01(x)).addScaledVector(this.stepV, h11(x) * span);
    eye.position.y -= 0.11 * bump + 0.012 * bump * Math.sin(t * 3.2);
    this.look.setFromEuler(this.roll.set(-1.14, this.yaw + 0.08 * bump * Math.sin(t * 1.97), -0.13 * bump, 'YXZ'));
    eye.quaternion.slerpQuaternions(this.seatLook, this.look, curve(x));
    eye.fov = this.seatFov + (walkFov() - this.seatFov) * curve(this.progress);
    eye.near = 0.05 + 0.30 * Math.sin(x * Math.PI);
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
    if (this.returning) {
      // back to the step from wherever the player was looking: a wide turn (the car behind them) is taken more slowly,
      // so the view never whips round (at most ~95 degrees over the walking side's usual time)
      if (this.backScale < 0) {
        this.look.setFromEuler(this.roll.set(-1.14, this.yaw, 0, 'YXZ'));
        this.backScale = Math.min(1, 1.65 / Math.max(1e-3, eye.quaternion.angleTo(this.look)));
      }
      this.progress = Math.max(THRESHOLD, this.progress - this.advance(dt) * this.backScale);
    }
    else if (this.presented) this.progress = Math.min(1, this.progress + this.advance(dt));
    const x = clamp01((this.progress - THRESHOLD) / (1 - THRESHOLD));
    // step -> the walking eye (the page's rig, placed just before this call): leaves the step with the drive side's
    // velocity and settles into the rig
    const span = 1 - THRESHOLD;
    this.tmp.copy(eye.position);
    this.stepV.copy(STEP_V).applyAxisAngle(UP, this.carYaw);
    eye.position.set(door.x, 1.21, door.z).multiplyScalar(h00(x)).addScaledVector(this.stepV, h10(x) * span).addScaledVector(this.tmp, h01(x));
    const k = 1 - curve(x);
    this.look.setFromEuler(this.roll.set(-1.14, this.yaw, 0, 'YXZ'));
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
  private backScale = -1;
  returnToSeat() {
    this.returning = true;
    this.backScale = -1;
    return this.seated;
  }
  cancel() { this.done(); this.back(); }
}
