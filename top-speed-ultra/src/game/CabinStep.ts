import { Euler, Quaternion, Vector3, type PerspectiveCamera, type Object3D } from 'three';

const THRESHOLD = 0.58;
const curve = (x: number) => x * x * (3 - 2 * x);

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
  private readonly duration: number;
  private done!: () => void;
  readonly entered = new Promise<void>(resolve => { this.done = resolve; });
  private back!: () => void;
  private readonly seated = new Promise<void>(resolve => { this.back = resolve; });

  constructor(eye: PerspectiveCamera, car: Object3D, reduced: boolean,
    readonly show: () => void, readonly resume: () => void,
    private readonly retire: () => void, private readonly retireLot: () => void) {
    this.rebase(eye, car);
    this.duration = reduced ? 0.25 : 1.42;
  }
  /** the seat as it is now (a step built ahead while parked takes the view at Get out, free look included) */
  rebase(eye: PerspectiveCamera, car: Object3D) {
    this.seat.copy(eye.position);
    this.seatLook.copy(eye.quaternion);
    this.seatFov = eye.fov;
    this.yaw = car.rotation.y + 1.17;
    this.low.set(-1.55, 1.21, 0.75).applyQuaternion(car.quaternion).add(car.position);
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
    const x = this.progress / THRESHOLD;
    const sway = Math.sin(x * Math.PI);
    const t = this.returning ? 0 : this.seconds;
    const dip = 0.13 * sway;
    eye.position.lerpVectors(this.seat, this.low, x * x);
    eye.position.y -= dip + 0.016 * sway * Math.sin(t * 3.2);
    this.look.setFromEuler(this.roll.set(-1.14, this.yaw + 0.095 * sway * Math.sin(t * 1.97),
      -0.13 * sway, 'YXZ'));
    eye.quaternion.slerpQuaternions(this.seatLook, this.look, curve(x));
    eye.fov = this.seatFov + (57 - this.seatFov) * x;
    eye.near = 0.05 + 0.30 * sway;
    eye.updateProjectionMatrix();
    if (this.returning && this.progress === 0) this.back();
  }
  private lastDriveTick: number | null = null;
  /** The final drive pose is a real frame. Retire the drive after issuing
   * that draw, before the walking page allocates its first full targets. */
  drove(now: number) {
    if (this.returning || this.lastDriveTick !== null || this.progress !== THRESHOLD) return;
    this.lastDriveTick = now;
    this.retire();
  }
  /** Both loops get the same browser timestamp in one display tick. A
   * second full scene draw in that tick would replace the first before
   * presentation. Start the walk on the next tick in either callback order. */
  canDrawLot(now: number) {
    this.ready = true;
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
    if (this.progress < THRESHOLD || !this.active) return;
    if (this.returning) this.progress = Math.max(THRESHOLD, this.progress - this.advance(dt));
    else if (this.presented) this.progress = Math.min(1, this.progress + this.advance(dt));
    const x = (this.progress - THRESHOLD) / (1 - THRESHOLD);
    const k = 1 - curve(Math.min(1, x));
    eye.position.x += (door.x - eye.position.x) * k;
    eye.position.z += (door.z - eye.position.z) * k;
    eye.position.y += (1.21 - eye.position.y) * k;
    this.look.setFromEuler(this.roll.set(-1.14, this.yaw, 0, 'YXZ'));
    eye.quaternion.slerp(this.look, k);
    eye.fov += (57 - eye.fov) * k;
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
    } else if (this.presented && this.returning) this.retireLot();
  }
  returnToSeat() {
    this.returning = true;
    return this.seated;
  }
  cancel() { this.done(); this.back(); }
}
