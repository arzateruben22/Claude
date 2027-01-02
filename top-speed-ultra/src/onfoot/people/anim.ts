// Procedural animation: idle (breathing, weight shift), talking gestures (hands, nods, tilts), walking and running,
// sitting down, sitting and standing up, laughing, turning, and head/eye aim. Each person gets their own timing so no
// two people move in step. Rotations are local, about axes in each bone's rest frame (the rest pose has identity
// rotations, so those axes are the body's own: +x the person's left, +y up, +z forward).
//
// (2026-12-07, the on-foot animation pass) The legs are no longer a clock-driven cycle. The animator watches how the
// body it is given actually moves over the ground (the caller still just sets the group's position and facing and
// calls update), and from that:
//   - each foot is planted at a point in the world and stays there until it steps; a step is timed and sized from the
//     ground speed, so a foot never slides, at any speed, on any body's leg length, at any frame rate;
//   - the legs are solved to the feet (two-bone IK), the pelvis drops as far as the legs' reach asks (the walk's bob),
//     the foot rolls from heel to ball, and above about 2 m/s the gait becomes a run: a moment in the air, more lean,
//     bent driving arms;
//   - standing, a foot that ends up out of place (after a stop, a turn on the spot, a nudge) takes a small step home;
//   - a turn is led by the head, then the body comes round and the feet step after it;
//   - a caller that puts the body on a seat in one frame (every venue does) gets a sit instead of a jump: the body is
//     carried from where it stood to the seat, turns, lowers with a settle and ends on the seat; and the reverse to
//     stand. `group.userData.floor` (the floor's height under the person, world) lets a seated person's feet find
//     the floor; without it the last height they stood at is used.
//
// (2026-12-09, the owner: "Fix the weird leg movement") The blocky toy figures (blocky/, every cast member and your
// driver) walk as a toy does, on the same planted-foot solver: their gait was a realistic body's, and on a body of
// rigid blocks it read as legs split and twisted. What was wrong on a block body, and what a blocky figure does now:
//   - the pelvis turned with the leading leg (6-9 degrees) and the chest against it (9-14): two blocks twisting at the
//     waist, up to 23 degrees apart at a jog. The torso stays square (no turn, no hip drop), and sways less;
//   - the feet came in toward one line (22% walking, 52% jogging): square legs slanting in, their blocks meeting. The
//     feet stay under the hips;
//   - the stride was a long human one (a stance up to 1.25 leg lengths), set mostly behind the body (the foot came
//     down 0.4 leg lengths ahead and left 0.85 behind): jogging (a full push of the phone's stick outside) the back
//     leg reached 46 degrees behind the hip, the foot hung out behind. The stance is at most 0.92 (walking) or 0.9
//     (jogging, with a little more time in the air: a foot down 32% of a stride, not 38%) of the leg, centred under the
//     hip, so the steps come quicker (about 2.9 a second walking and 3.5 jogging, from 2.5 and 3.0 for the driver's
//     0.61 m legs) and each leg swings about 25 degrees either side, still matched to the ground speed (the feet stay
//     planted);
//   - a planted foot's heel rose to 58 degrees behind (a block shoe standing on its toe) and the swing lifted 13 cm
//     jogging: 22 degrees and 8.5 cm;
//   - a swing eased in fully kept the lifted foot near where it left the ground while the body ran on, so it trailed
//     further behind after it lifted: the swing is closer to even over the ground;
//   - on a corner a planted foot stayed put while the body turned off it, and ended up under the other hip (the legs
//     crossed): it pivots under its hip as the body comes round (a little sideways slide, on a turn only), steps
//     sooner, and a swinging foot keeps to its own side.
// The realistic builder's bodies (blocky off) keep the realistic gait unchanged.
import * as THREE from 'three';
import { Rig, B, BONES } from './body';
import { BodyShape } from './params';
import { DEG, clamp, rng } from './math';
import { boothDuration, boothPose, FOOTREST, type Booth } from './booth';
import { BENCH_TREAD, BENCH_SECONDS, benchPose, STOOL_TREAD, mountPose, MOUNT_SECONDS, isStool } from './furniture';

import type {ChadStride} from '../chad/stride';

export type AnimName = 'idle' | 'talk' | 'walk' | 'sit' | 'laugh' | 'turn' | 'counter';

interface Pose { q: THREE.Quaternion[]; root: THREE.Vector3 }
const LEG_BONES = [B.thighL, B.shinL, B.footL, B.thighR, B.shinR, B.footR];
const newPose = (): Pose => ({ q: BONES.map(() => new THREE.Quaternion()), root: new THREE.Vector3() });
const _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _h = new THREE.Vector3(), _a = new THREE.Vector3(), _k = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const _qh = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _inv = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const sm = (x: number) => { const c = x < 0 ? 0 : x > 1 ? 1 : x; return c * c * (3 - 2 * c); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** a foot: where it is planted (the point of the floor under its ankle, world) or the step it is taking */
interface Foot {
  x: number; z: number; yaw: number;          // the planted point and the foot's facing (world)
  down: boolean;
  s: number;                                    // a step's progress, 0..1
  fx: number; fz: number; fyaw: number;        // where the step started
  dur: number;                                  // a standing step's length (s); 0: the step is timed by the gait
  lift: number;                                 // the step's height (m)
  h: number;                                    // the foot's height over the floor now (m)
  pitch: number; pitch0: number;               // the foot's pitch now (heel up positive) and at lift-off
  err: number;
}
const newFoot = (): Foot => ({ x: 0, z: 0, yaw: 0, down: true, s: 0, fx: 0, fz: 0, fyaw: 0, dur: 0, lift: 0, h: 0, pitch: 0, pitch0: 0, err: 0 });

/** how a seat is entered and left: the body's travel takes the first part of a sit and the last part of a stand */
const SIT_MOVE = 0.55, SIT_LOWER = 0.38, STAND_RISE = 0.5, STAND_MOVE = 0.3;

export class Animator {
  anim: AnimName = 'idle';
  private prev: AnimName = 'idle';
  private blend = 1;
  t = 0;
  speed = 1.25;             // (kept for callers; the gait reads the body's real ground speed)
  seatHeight = 0.46;
  talkAmount = 0;           // 0..1, set by the face while a line is spoken (drives gesture energy)
  private seed: ReturnType<typeof rng>;
  private ph: number[];
  private cur = newPose(); private a = newPose(); private b = newPose();
  // aim
  lookTarget: THREE.Vector3 | null = null;
  private yaw = 0; private pitch = 0;
  armFlexL: THREE.Vector3; armFlexR: THREE.Vector3; legFlexL: THREE.Vector3; legFlexR: THREE.Vector3;

  // ---- the body over the ground
  private inited = false;
  /** where the body is drawn (world): the caller's position and facing, eased where the caller jumps */
  private vx = 0; private vy = 0; private vz = 0; private vyaw = 0;
  private lx = 0; private ly = 0; private lz = 0;      // the caller's last position and facing
  private wasSit = false;
  /** a sit or a stand in progress: the offset from the caller's spot it started with, and how far along it is */
  private trans: 0 | 1 | 2 = 0; private tT = 0; private tD = 1;
  private ox = 0; private oy = 0; private oz = 0; private oyaw = 0;
  private booth?: Booth;
  private highSeat = false;
  /** (2026-12-23) the thigh faces the way its knee bends, whatever its angle. On a stool's foot plate the thigh points almost where the foot does, and past that
   *  the frame below turned it half round: nothing to see on a block leg, a knot in the cloth at a soft knee (Chad's trousers). For the two with soft knees */
  hinge = false;
  driverStride?: ChadStride;
  /** (Chad, 2026-12-28: his own skeleton, blocky/spec.ts `frame`) a stance of one's own: the arms `hang` degrees out, the upper arm `fwd` forward, the elbow
   *  bent `bend`; `knees` 1: straight legs standing still. null: everybody's */
  stance: { hang: number; fwd: number; bend: number; knees: number; sit?: number } | null = null;
  /** on and off seats as in a skirt (Luna, 2026-12-28): up onto a stool with her knees together; over a bench, beside it and turned along it, then one foot after the other across with the heel
   *  behind her and the knee low, and only then down, turning to the table. Away again the same way backward */
  modest = false;
  private side = 1; private away = { x: 0, z: 0, yaw: 0 }; private from = [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 0, yaw: 0 }];
  private stepOver = false;
  private benchRise = 0;
  private mountSide = 1;
  private sitW = 0;                 // 0 standing .. 1 seated
  private floorY = 0;               // the floor under the person (world)
  private velX = 0; private velZ = 0; private spd = 0; private accel = 0; private yawRate = 0;
  private moving = false; private phase = 0; private wg = 0; private runW = 0;
  private feet: [Foot, Foot] = [newFoot(), newFoot()];
  private py = 0; private pyInit = false;       // the pelvis's height offset, eased
  private dt = 0; private floorKnown = false;
  /** an easing factor for this frame from a time constant (the same motion at any frame rate) */
  private ease(tau: number) { return 1 - Math.exp(-this.dt / tau); }
  private swing = 0; private swayX = 0; private lead = 0.2; private stanceLen = 0.4; private duty = 0.6; private Tc = 0.9;
  // ---- the legs' measures (from the rig)
  private legL: number; private L1: number; private L2: number; private ankleH: number; private heelBack: number; private ballFwd: number;
  private homeX: number;
  private qThigh0 = [new THREE.Quaternion(), new THREE.Quaternion()]; private qShin0 = [new THREE.Quaternion(), new THREE.Quaternion()];
  private blocky: boolean;
  /** for the checks: the gait's state */
  /** 0, or a sit (1) or a stand (2) under way: the body is being carried onto or off a seat */
  get transit() { return this.trans; }
  /** how far down on a seat (0 standing, 1 seated) */
  get seated() { return this.sitW; }
  get gait() { return { speed: this.spd, moving: this.moving, run: this.runW, phase: this.phase, sit: this.sitW, stepsPerSecond: this.moving ? 2 / this.Tc : 0, stance: this.stanceLen, transit: this.trans }; }

  constructor(private rig: Rig, private body: BodyShape, seed: number) {
    this.seed = rng(seed * 31 + 7);
    this.ph = Array.from({ length: 12 }, () => this.seed.next() * Math.PI * 2);
    const a = rig.armAngle, l = rig.legAngle;
    this.armFlexL = new THREE.Vector3(Math.cos(a), Math.sin(a), 0); this.armFlexR = new THREE.Vector3(Math.cos(a), -Math.sin(a), 0);
    this.legFlexL = new THREE.Vector3(Math.cos(l), Math.sin(l), 0); this.legFlexR = new THREE.Vector3(Math.cos(l), -Math.sin(l), 0);
    const J = rig.joints, th = J[B.thighL], sh = J[B.shinL], ft = J[B.footL];
    this.L1 = Math.hypot(sh[0] - th[0], sh[1] - th[1], sh[2] - th[2]); this.L2 = Math.hypot(ft[0] - sh[0], ft[1] - sh[1], ft[2] - sh[2]);
    this.legL = this.L1 + this.L2;
    this.blocky = !rig.field;
    this.ankleH = ft[1] + rig.heel * 0.92;
    const fl = rig.limb?.footLen ?? rig.dims.foot;
    this.heelBack = 0.24 * fl; this.ballFwd = 0.46 * fl;
    this.homeX = Math.abs(ft[0]);
    // each leg bone's rest frame (its length along -y, the knee's hinge along x), so the solver can turn a wanted
    // frame into the bone's rotation whatever the rest pose's leg spread
    for (let i = 0; i < 2; i++) {
      const T = J[i ? B.thighR : B.thighL], S = J[i ? B.shinR : B.shinL], F = J[i ? B.footR : B.footL];
      this.frame(_v.set(S[0] - T[0], S[1] - T[1], S[2] - T[2]).normalize(), _p.set(0, 0, 1), this.qThigh0[i]); this.qThigh0[i].invert();
      this.frame(_v.set(F[0] - S[0], F[1] - S[1], F[2] - S[2]).normalize(), _p.set(0, 0, 1), this.qShin0[i]); this.qShin0[i].invert();
    }
  }
  /** the rotation whose -y is `down` (unit) and whose z leans toward `fwd` */
  private frame(down: THREE.Vector3, fwd: THREE.Vector3, out: THREE.Quaternion) {
    _y.copy(down).multiplyScalar(-1);
    _z.copy(fwd).addScaledVector(_y, -fwd.dot(_y));
    if (_z.lengthSq() < 1e-8) _z.set(0, 1, 0).addScaledVector(_y, -_y.y);
    _z.normalize(); _x.crossVectors(_y, _z);
    return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  }

  // The last requested player pose belongs to the last fixed position.
  // A slower draw can also contain a stop and a restart before that one.
  private requested?: 'walk'|'idle';
  play(n: AnimName) {
    if(this.driverStride){
      if(n==='walk'||n==='idle'){this.requested=n;return;}
      this.requested=undefined;
    }
    this.selectPose(n);
  }
  private selectPose(n: AnimName) {
    if (n === this.anim) return;
    this.prev = this.anim; this.anim = n; this.blend = 0;
  }

  // ------------------------------------------------------------------------------------------------ the body over the ground
  private home(i: number, out: THREE.Vector3) {
    // a foot's place under its hip (world): narrower while walking, on one line while running
    // (a blocky figure's feet stay under its hips: its square legs slanting in met each other)
    const narrow = this.driverStride ? this.wg * (.23 + .04 * this.runW) : this.blocky ? 0 : 0.22 * this.wg + 0.3 * this.runW;
    const w = this.homeX * (1 - narrow) * (i ? -1 : 1), c = Math.cos(this.vyaw), s = Math.sin(this.vyaw);
    return out.set(this.vx + c * w, 0, this.vz - s * w);
  }
  /** where she stands beside the bench before or after (in the seat's own frame), each foot there, and which way she turns along it */
  private beside(on: boolean, seat: number, tyaw: number) {
    const c = Math.cos(seat), s = Math.sin(seat), x = on ? this.ox : -this.ox, z = on ? this.oz : -this.oz, a = this.away;
    a.x = c * x - s * z; a.z = s * x + c * z; a.yaw = on ? this.oyaw : wrap(tyaw - seat); this.side = a.yaw < -0.02 ? -1 : 1;
    for (let i = 0; i < 2; i++) {
      const o = this.from[i], f = this.feet[i], w = this.homeX * (i ? -1 : 1);
      if (on) { const wx = f.x - this.vx + x, wz = f.z - this.vz + z; o.x = c * wx - s * wz; o.z = s * wx + c * wz; o.yaw = wrap(f.yaw - seat); }
      else { o.x = a.x + w * Math.cos(a.yaw); o.z = a.z - w * Math.sin(a.yaw); o.yaw = a.yaw; }
    }
  }
  /** her body at `t` (0 beside the bench, 1 seated) */
  private over(t: number, x: number, y: number, z: number, seat: number, stand: number) {
    const a = this.away, c = Math.cos(seat), s = Math.sin(seat), beside = sm(t / 0.2), sit = sm((t - 0.72) / 0.26);
    const px = a.x * (1 - beside), pz = mix(mix(a.z, -0.32, beside), 0, 0.8 * sm((t - 0.2) / 0.18) + 0.2 * sm((t - 0.48) / 0.2));
    this.vx = x + c * px + s * pz; this.vz = z - s * px + c * pz; this.vy = mix(stand, y, sit); this.sitW = sit;
    this.vyaw = seat + mix(mix(a.yaw, this.side * Math.PI / 2, sm(t / 0.18)), 0, sm((t - 0.7) / 0.26));
    this.benchRise = 0.2 * sm((t - 0.2) / 0.16) * (1 - sm((t - 0.76) / 0.2));
  }
  /** a foot at `t`, in the seat's frame: the way there, the height of the sole, how far it is behind her and its toe down */
  private crossing(i: number, t: number, o: { x: number; z: number; yaw: number; h: number; back: number }) {
    const f = this.from[i], lead = (i ? 1 : -1) === this.side, T = this.homeX * (i ? -1 : 1), a = lead ? 0.01 : 0.09, b = lead ? 0.22 : 0.47, w = 0.25, k = clamp((t - b) / w), p = clamp((t - a) / 0.12);
    const near = sm(p), up = sm(k / 0.36) * (1 - sm((k - 0.64) / 0.36)), go = sm((k - 0.3) / 0.5);
    o.x = mix(mix(f.x, 0, near), T, go); o.z = mix(mix(f.z, lead ? -0.245 : -0.4, near), 0.235, go);
    o.yaw = mix(mix(f.yaw, this.side * Math.PI / 2, near), 0, sm((t - 0.7) / 0.26));
    o.h = 0.05 * Math.sin(Math.PI * p) + mix(BENCH_TREAD * go, 0.52, up); o.back = up;
  }
  private lyaw = 0; private step = { x: 0, z: 0, yaw: 0, h: 0, back: 0 };
  private snap(tx: number, ty: number, tz: number, tyaw: number) {
    this.vx = tx; this.vy = ty; this.vz = tz; this.vyaw = tyaw;
    this.trans = 0; this.sitW = this.anim === 'sit' ? 1 : 0; this.wasSit = this.anim === 'sit';
    this.velX = this.velZ = this.spd = this.accel = this.yawRate = 0; this.moving = false; this.wg = 0; this.runW = 0; this.swing = 0; this.swayX = 0;
    this.pyInit = false;
    this.driverStride?.ground.reset();
    this.floorKnown = !this.wasSit;
    if (!this.wasSit) this.floorY = ty;
    for (let i = 0; i < 2; i++) { const f = this.feet[i], h = this.home(i, _v); f.x = h.x; f.z = h.z; f.yaw = tyaw; f.down = true; f.s = 0; f.h = 0; f.pitch = 0; f.dur = 0; }
    if (this.blend < 1 && !this.inited) this.blend = 1;
  }
  private liftOff(f: Foot, dur: number, lift: number) {
    this.driverStride?.ground.floor?.[f === this.feet[0] ? 0 : 1].leave();
    f.down = false; f.s = 0; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.dur = dur; f.lift = lift; f.pitch0 = f.pitch; }

  private lastStep = 0;
  private forward = 1; private lateral = 0;
  private locomote(dt: number, g: THREE.Object3D, mid?: { x: number; y: number; z: number; heading: number }) {
    const tx = mid ? mid.x : g.position.x, ty = mid ? mid.y : g.position.y;
    const tz = mid ? mid.z : g.position.z, tyaw = mid ? mid.heading : g.rotation.y;
    const sitNow = this.anim === 'sit';
    const walkFloor = this.driverStride?.ground;
    if (walkFloor) {
      walkFloor.sample = !sitNow && !this.trans && g.userData.previousStep && dt > 0 ? g.userData.footHeight : undefined;
      if (!walkFloor.sample) walkFloor.reset();
    }
    if (sitNow || (!this.wasSit && !this.trans)) {
      this.booth = sitNow ? g.userData.booth : undefined;
      this.highSeat = sitNow && this.blocky && isStool(g.userData.seatKind);
      this.stepOver = sitNow && this.blocky && g.userData.seatKind === 'stepOver';
    }
    const fl = g.userData.floor as number | undefined;
    // (a first frame, or a step of a fifth of a second or more: a pose is being asked for, not a motion)
    // An unrendered placement can be followed by a zero-duration pose.
    // Replant this rig's feet before losing its previous world position.
    const placed = this.driverStride && dt === 0 && !sitNow && !this.trans && (Math.hypot(tx - this.lx, tz - this.lz) > 0.5 || Math.abs(ty - this.ly) > .07);
    if (!this.inited || dt >= 0.2 || placed) { this.snap(tx, ty, tz, tyaw); this.inited = true; this.blend = 1; }
    else if (dt > 0) {
      const jump = Math.hypot(tx - this.lx, tz - this.lz), jy = Math.abs(ty - this.ly);
      if (sitNow !== this.wasSit) {
        // onto a seat or off one: the caller has moved the body there in one frame; carry it instead
        const d = Math.hypot(this.vx - tx, this.vz - tz);
        if (d <= 3.2 && Math.abs(this.vy - ty) < 1.5) {
          this.ox = this.vx - tx; this.oy = this.vy - ty; this.oz = this.vz - tz; this.oyaw = wrap(this.vyaw - tyaw);
          this.trans = sitNow ? 1 : 2; this.tT = 0;
          this.tD = sitNow ? clamp(0.95 + 0.55 * d, 1.0, 2.0) : clamp(0.85 + 0.5 * d, 0.9, 1.8);
          if (this.booth) this.tD = boothDuration(this.booth);
          else if (this.highSeat) this.tD = MOUNT_SECONDS;
          else if (this.stepOver) this.tD = BENCH_SECONDS;
          this.wasSit = sitNow;
          if (this.stepOver && this.modest) this.beside(sitNow, sitNow ? tyaw : tyaw + this.oyaw, tyaw);
          if (!sitNow) {
            // standing up: the feet go down where they hang, under the knees
            for (let i = 0; i < 2; i++) { const f = this.feet[i], c = Math.cos(this.vyaw), s = Math.sin(this.vyaw), w = this.homeX * (i ? -1 : 1), fw = this.L1 * 0.9; f.x = this.vx + c * w + s * fw; f.z = this.vz - s * w + c * fw; f.yaw = this.vyaw; f.down = true; f.h = 0; f.pitch = 0; }
          }
        } else this.snap(tx, ty, tz, tyaw);
      } else if (jump > Math.max(0.5, 5.5 * dt) || jy > 0.6) this.snap(tx, ty, tz, tyaw);
    }
    this.lx = tx; this.ly = ty; this.lz = tz; this.lyaw = tyaw;
    if (!(dt > 0)) return;
    const pvx = this.vx, pvz = this.vz, pyaw = this.vyaw;
    this.benchRise = 0;
    if (this.trans) {
      this.tT += dt;
      const u = Math.min(1, this.tT / this.tD);
      let kh: number, kyaw: number, kv: number;
      if (this.trans === 1) { kh = 1 - sm(u / SIT_MOVE); kyaw = 1 - sm(u / (SIT_MOVE * 0.85)); const x = (u - SIT_LOWER) / (1 - SIT_LOWER); kv = 1 - sm(x); this.sitW = sm(x); }
      else { const x = u / STAND_RISE; kv = 1 - sm(x); this.sitW = 1 - sm(x); kh = 1 - sm((u - STAND_MOVE) / (1 - STAND_MOVE)); kyaw = kh; }
      this.vx = tx + this.ox * kh; this.vz = tz + this.oz * kh; this.vy = ty + this.oy * kv; this.vyaw = tyaw + this.oyaw * kyaw;
      if (this.stepOver) {
        const p = benchPose(sitNow ? u : 1 - u);
        this.sitW = p.sit;
        this.benchRise = p.rise;
        this.vx = tx + this.ox * (sitNow ? 1 - p.step : p.step);
        this.vz = tz + this.oz * (sitNow ? 1 - p.step : p.step);
        this.vyaw = tyaw + this.oyaw * (sitNow ? 1 - p.turn : p.turn);
        this.vy = ty + this.oy * (sitNow ? 1 - p.sit : p.sit);
        if (this.modest) this.over(sitNow ? u : 1 - u, sitNow ? tx : tx + this.ox, sitNow ? ty : ty + this.oy, sitNow ? tz : tz + this.oz, sitNow ? tyaw : tyaw + this.oyaw, sitNow ? ty + this.oy : ty);
      } else if (this.highSeat || this.booth) {
        const x = sitNow ? tx : tx + this.ox, z = sitNow ? tz : tz + this.oz;
        const face = sitNow ? tyaw : tyaw + this.oyaw;
        const ax = sitNow ? tx + this.ox : tx, az = sitNow ? tz + this.oz : tz;
        const t = sitNow ? this.tT : this.tD - this.tT;
        let p;
        if (this.booth) p = boothPose(this.booth, t, x, z, face, ax, az);
        else {
          p = mountPose(t / this.tD, x, z, face, ax, az);
          this.mountSide = p.side;
        }
        this.sitW = p.sit;
        this.vx = p.x; this.vz = p.z;
        this.vy = ty + this.oy * (sitNow ? 1 - p.sit : p.sit);
        this.vyaw = tyaw + this.oyaw * (sitNow ? 1 - p.step : p.step);
        if (!sitNow && p.sit > 0) {
          // Carry the next standing footprint with the scoot. Otherwise it stays
          // behind at the original seat when the guest rises in the aisle.
          for (let i = 0; i < 2; i++) {
            const f = this.feet[i], h = this.home(i, _v);
            f.x = h.x; f.z = h.z; f.yaw = this.vyaw;
          }
        }
      }
      if (this.stepOver && this.modest && !sitNow) for (let i = 0; i < 2; i++) { const f = this.feet[i], h = this.home(i, _v); f.x = h.x; f.z = h.z; f.yaw = this.vyaw; f.down = true; f.h = 0; f.pitch = 0; }
      if (u >= 1) this.trans = 0;
    } else {
      this.vx = tx; this.vy = ty; this.vz = tz;
      // the body comes round to a new facing over a few frames (a caller may snap it), at 540 degrees a second at most
      const d = wrap(tyaw - this.vyaw), step = clamp(d * (1 - Math.exp(-dt / 0.085)), -9.4 * dt, 9.4 * dt);
      this.vyaw = Math.abs(d) < 1e-4 ? tyaw : this.vyaw + step;
      this.sitW = sitNow ? 1 : 0;
    }
    if (!sitNow && !this.trans) { this.floorY = ty; this.floorKnown = true; }
    else if (fl !== undefined) { this.floorY = fl; this.floorKnown = true; }

    // ---- the ground speed (eased), its change, and the turn rate
    const dx = this.vx - pvx, dz = this.vz - pvz, dist = Math.hypot(dx, dz);
    const k = 1 - Math.exp(-dt / 0.09), cap = Math.min(1, (5 * dt) / Math.max(dist, 1e-9));
    this.velX += ((dx * cap) / dt - this.velX) * k; this.velZ += ((dz * cap) / dt - this.velZ) * k;
    const spd0 = this.spd; this.spd = Math.hypot(this.velX, this.velZ);
    this.accel += ((this.spd - spd0) / dt - this.accel) * (1 - Math.exp(-dt / 0.18));
    this.yawRate += (wrap(this.vyaw - pyaw) / dt - this.yawRate) * (1 - Math.exp(-dt / 0.1));
    const spd = this.spd, was = this.moving;
    this.moving = spd > (was ? 0.1 : 0.22) && this.sitW < 0.6;
    this.wg += ((this.moving ? Math.min(1, spd / 0.6) : 0) - this.wg) * (1 - Math.exp(-dt / 0.12));
    this.runW = sm((spd - 1.9) / 0.6);

    // ---- the gait for this speed: the share of a cycle a foot is down, the cycle's length, how far a stance travels
    const Lg = this.legL, sC = Math.min(spd, 3.6);
    const duty = mix(0.64 - 0.04 * Math.min(sC, 1.8), this.driverStride ? .329 : this.blocky ? 0.32 : 0.38, this.runW);
    let Tc = 2 / ((1.25 + 0.75 * sC - 0.055 * sC * sC) * Math.sqrt(0.58 / Lg));
    if (this.driverStride) Tc = this.driverStride.cycle(sC, this.runW, this.accel);
    // (a blocky figure: a shorter stance, centred under the hip, so quicker steps and each leg about 25 degrees either
    // side of straight down; a realistic body keeps its long stride, landing ahead and pushing off well behind)
    // Shorter steps as travel moves across the body or behind the heel.
    this.forward = 1; this.lateral = 0;
    if (this.blocky && g.userData.previousStep && spd > 0.1) {
      const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw);
      this.forward = (this.velX * s + this.velZ * c) / spd;
      this.lateral = (this.velX * c - this.velZ * s) / spd;
    }
    const stride = 1 - 0.46 * this.lateral ** 2 - 0.22 * Math.max(0, -this.forward);
    const maxLen = (this.driverStride ? mix(1.02, .98, this.runW) : this.blocky ? mix(0.92, 0.9, this.runW) : mix(1.08, 1.25, this.runW)) * Lg * stride;
    if (spd * duty * Tc > maxLen) Tc = maxLen / (spd * duty);
    // On a tight walking turn the inside leg can pull the pelvis down in a single frame.
    // Place the shoe closer to the hip and let the planted foot step off sooner, at the same walking speed.
    const turn = this.blocky ? sm((Math.abs(this.yawRate) - 0.5) / 2.5) * (1 - this.runW) : 0;
    const stanceLen = (1 - 0.3 * turn) * spd * duty * Tc;
    // Chad rolls off a long Oxford toe. A centred stride makes the front
    // knee lock at heel strike and tugs the entire body down by 8 cm.
    const lead = this.driverStride ? mix(.384, .355 - .028 * sm((spd - 2.7) / 1.25), this.runW) * stanceLen * this.driverStride.reach : this.blocky ? 0.5 * stanceLen : Math.min(0.5 * stanceLen, mix(0.46, 0.4, this.runW) * Lg);
    this.duty = duty; this.Tc = Tc; this.stanceLen = stanceLen; this.lead = lead;
    const vhx = spd > 1e-4 ? this.velX / spd : Math.sin(this.vyaw), vhz = spd > 1e-4 ? this.velZ / spd : Math.cos(this.vyaw);
    const F = this.feet;
    const driverTurning = this.driverStride && Math.abs(this.yawRate) > .35;
    if (this.moving && !was) {
      // setting off: the foot further back steps first
      const b0 = (F[0].x - this.vx) * vhx + (F[0].z - this.vz) * vhz, b1 = (F[1].x - this.vx) * vhx + (F[1].z - this.vz) * vhz;
      this.phase = b0 <= b1 ? duty : (duty + 0.5) % 1;
      for (const f of F) if (!f.down) f.dur = 0;
    }
    if (this.moving) {
      const step = dist / (Math.max(spd, 0.2) * Tc);
      this.phase = (this.phase + (this.driverStride ? this.driverStride.phaseStep(step, dt, Tc, this.accel) : step)) % 1;
    }
    const liftMax = this.driverStride ? mix(.022 + .026 * Math.min(spd, 1.6), .163 + .048 * (sC - 2.5), this.runW) : mix(0.03 + 0.028 * Math.min(spd, 1.6), this.blocky ? 0.085 : 0.13, this.runW);
    if (this.moving) {
      // a planted foot the body has left behind or beside it (a sharp corner): it steps now, if the other can stand
      for (let i = 0; i < 2; i++) {
        const f = F[i], o = F[1 - i], hm = this.home(i, _v); if (!f.down || !(o.down || o.s > 0.45)) continue;
        const ex = f.x - hm.x, ez = f.z - hm.z, along = ex * vhx + ez * vhz, side = Math.abs(ex * vhz - ez * vhx);
        // (a blocky figure's foot steps sooner when the body turns off it: 0.3 leg lengths aside put a foot under the
        // other hip on a corner, the square legs crossed)
        // In a sprint bend the stance interval changes under the runner.
        // Let the trailing shoe step off before the knee reaches full lock.
        const overreach = this.driverStride && Math.abs(this.yawRate) > 1 && ex * ex + ez * ez > (.52 * Lg) ** 2;
        if (overreach || -along > stanceLen - lead + 0.16 * Lg || side > (this.blocky ? 0.14 : 0.3) * Lg || along > lead + 0.3 * Lg) {
          // Rounding back inside stance can pin the Oxford for another
          // three steps while the pelvis is already turning away.
          this.phase = (duty + 1 - 0.5 * i + (driverTurning ? 1e-8 : 0)) % 1;
          break;
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const f = F[i], hm = this.home(i, _v), wasUp = !f.down;
      const shoe = walkFloor?.begin(i, f);
      if (this.moving && this.blocky && f.down) {
        // (a blocky figure on a corner) a planted foot the body turns off, in toward the other foot, pivots back under its
        // hip as the body comes round, instead of staying put until its step: held, it ended up under the other hip and
        // the square legs crossed
        // (only toward the other foot: a foot further out than its hip leaves the legs apart, and stays planted)
        const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw), lat = ((f.x - hm.x) * c - (f.z - hm.z) * s) * (i ? 1 : -1), over = lat - 0.04;
        if (over > 0) { const k = over * (i ? 1 : -1) * (1 - Math.exp(-dt / 0.05)); f.x -= c * k; f.z += s * k; }
        f.yaw += wrap(this.vyaw - f.yaw) * (1 - Math.exp(-dt / 0.08));
      }
      if (this.moving) {
        const ph = (this.phase + 0.5 * i) % 1, stance = ph < duty;
        if (f.down && !stance) this.liftOff(f, 0, liftMax);
        if (!f.down) {
          if (f.dur > 0) { f.dur = 0; }
          const s = stance ? Math.min(1, f.s + dt / 0.09) : (ph - duty) / (1 - duty);
          const planned = this.driverStride && this.accel < -1.5 ? this.driverStride.finalSwing(f.s, s, stance, dt) : s;
          // A phase correction for the other leg can skip a fifth of
          // this swing. Finish it in physical time through a sharp bend.
          f.s = Math.max(f.s, driverTurning ? Math.min(f.s + dt * 3.6, planned) : planned);
          // (a blocky figure's swing is closer to even over the ground: eased in fully, its foot hung back behind the
          // body for the first third of a long jogging swing while the body ran on)
          // The advancing ankle decelerates before planting. Subtract the
          // portion of the final simulation tick spent past contact, too.
          const after = this.driverStride && stance && f.s >= 1 ? Math.min(ph * Tc, dt) : 0;
          const rem = (1 - f.s) * (1 - duty) * Tc - after;
          const e = this.driverStride ? this.driverStride.recovery(f.s, this.runW, spd)
            : this.blocky ? mix(f.s, sm(f.s), 0.35) : sm(f.s);
          const Lx = hm.x + vhx * (spd * rem + lead), Lz = hm.z + vhz * (spd * rem + lead);
          const ahead = .18 * this.runW * (1 - f.s);
          const travel = shoe ? shoe.progress(Lx + vhx * ahead, Lz + vhz * ahead, this.vyaw, f.s, e, this.runW) : e;
          f.x = f.fx + (Lx - f.fx) * travel; f.z = f.fz + (Lz - f.fz) * travel;
          f.yaw = f.fyaw + wrap(this.vyaw - f.fyaw) * e;
          f.h = f.lift * Math.sin(Math.PI * Math.pow(f.s, this.driverStride ? 0.85 + this.runW * 0.15 : 0.85));
          f.pitch = mix(f.pitch0, -this.forward * (this.driverStride ? 11 : this.blocky ? 6 : 16) * DEG * (1 - this.runW) * Math.min(1, spd / 1.0), sm(f.s * 1.15));
          if (this.driverStride) f.pitch += this.forward * this.runW * 34.5 * DEG * Math.sin(Math.PI * f.s);
          if (f.s >= 1) { f.down = true; f.h = 0; f.x = Lx; f.z = Lz; f.yaw = this.vyaw; }
        }
      } else if (!f.down) {
        // a step in the air when the body stopped, or a standing step: it comes down by its hip
        if (f.dur <= 0) f.dur = (0.1 + 0.2 * (1 - f.s)) / Math.max(0.15, 1 - f.s);
        f.s = Math.min(1, f.s + dt / f.dur);
        const e = sm(f.s);
        if (shoe) shoe.progress(hm.x, hm.z, this.vyaw, f.s, e, this.runW);
        f.x = f.fx + (hm.x - f.fx) * e; f.z = f.fz + (hm.z - f.fz) * e; f.yaw = f.fyaw + wrap(this.vyaw - f.fyaw) * e;
        f.h = f.lift * Math.sin(Math.PI * f.s); f.pitch = f.pitch0 * (1 - e);
        if (f.s >= 0.995) { f.down = true; f.h = 0; f.pitch = 0; f.x = hm.x; f.z = hm.z; f.yaw = this.vyaw; }
      }
      if (this.moving && this.blocky && (!f.down || wasUp)) {
        // (a blocky figure on a corner) a swinging foot, and where it comes down, come no more than 5 cm in from under
        // its hip: its path from where it lifted to where it lands cut under the other hip while the body turned
        const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw), lat = ((f.x - hm.x) * c - (f.z - hm.z) * s) * (i ? 1 : -1), over = lat - 0.05;
        if (over > 0) { const k = over * (i ? 1 : -1); f.x -= c * k; f.z += s * k; }
      }
      if (shoe && (wasUp || !f.down)) shoe.place(f);
      f.err = Math.hypot(f.x - hm.x, f.z - hm.z) + 0.2 * Math.abs(wrap(f.yaw - this.vyaw));
    }
    // standing: a foot out of place steps home, one at a time, the worse one first
    if (!this.moving && F[0].down && F[1].down && this.sitW < 0.5) {
      const i = F[0].err >= F[1].err ? 0 : 1, f = F[i];
      if (f.err > 0.07) this.liftOff(f, clamp(0.2 + 0.25 * f.err, 0.2, 0.34), clamp(0.025 + 0.12 * f.err, 0.03, 0.07));
    }
  }

  /** advance and write the pose into the bones; returns the head's aim (yaw, pitch) for the eyes */
  update(dt: number, bones: THREE.Bone[], rest: THREE.Vector3[], headWorld: (out: THREE.Vector3) => THREE.Vector3, group: THREE.Object3D) {
    const driver=this.driverStride, prev=group.userData.previousStep;
    if(driver && this.requested){
      const count=prev?.tick-this.lastStep;
      const live=prev?.recent && this.inited && !this.wasSit && !this.trans && dt<.085;
      if(live && !count && dt<1/60 && group.position.x===this.lx && group.position.z===this.lz &&
          group.position.y===this.ly && group.rotation.y===this.lyaw){
        driver.repeat(prev,bones);
        return {yaw:0,pitch:0};
      }
      if(live && count>0 && count<=4 && dt>0){
        // Solve intervening foot contacts with each position's heading.
        // Skinning, hair, face and gesture overlays still run once per draw.
        for(let left=count-1;left>0;left--){
          const sample=left===1 ? prev : prev.recent[(prev.tick-left+1)&1];
          this.selectPose(sample.walking?'walk':'idle');
          this.advance(1/60,bones,rest,headWorld,group,sample);
        }
        this.lastStep=prev.tick-1;
        dt=1/60;
      }
      this.selectPose(this.requested);
    }
    const gaze=this.advance(dt,bones,rest,headWorld,group);
    if(driver && prev?.recent)driver.remember(prev,bones);
    return gaze;
  }
  private advance(dt: number, bones: THREE.Bone[], rest: THREE.Vector3[],
    headWorld: (out: THREE.Vector3) => THREE.Vector3, group: THREE.Object3D,
    mid?: { x:number; y:number; z:number; heading:number }) {
    this.t += dt; this.dt = dt;
    // Both fixed steps inform the plant and swing decisions. Pose and skin the
    // body once, independent of how many times the simulation just advanced.
    const prev = group.userData.previousStep;
    const paired = !mid && prev && prev.tick === this.lastStep + 2 && this.inited && !this.wasSit &&
      !this.trans && (this.anim === 'walk' || (this.moving && this.anim === 'idle')) && dt > 0 && dt < 0.1;
    if (paired) this.locomote(dt / 2, group, prev);
    this.locomote(paired ? dt / 2 : dt, group, mid);
    if (prev && !mid) this.lastStep = prev.tick;
    this.blend = Math.min(1, this.blend + dt / 0.35);
    const w = this.blend * this.blend * (3 - 2 * this.blend);
    this.pose(this.anim, this.a);
    if (w < 1 || this.trans) {
      this.pose(this.prev, this.b);
      // (a sit and a stand blend with the body's own lowering and rising, not the 0.35 s)
      const sitBlend = this.anim === 'sit' || this.prev === 'sit', sit = this.booth ? sm(this.sitW / 0.74) : this.sitW;
      const mount = (this.highSeat || this.stepOver) && this.trans ? sm((this.trans === 1 ? this.tT : this.tD - this.tT) / (0.12 * this.tD)) : sit;
      const ws = sitBlend ? (this.anim === 'sit' ? mount : 1 - mount) : w;
      for (let i = 0; i < BONES.length; i++) this.cur.q[i].copy(this.b.q[i]).slerp(this.a.q[i], ws);
      this.cur.root.copy(this.b.root).lerp(this.a.root, ws);
      if (sitBlend) this.blend = this.trans ? Math.min(this.blend, 0.99) : 1;
    } else {
      for (let i = 0; i < BONES.length; i++) this.cur.q[i].copy(this.a.q[i]);
      this.cur.root.copy(this.a.root);
    }
    this.gaitPose();
    // Keep Chad’s thumb outside his upper thigh as the hips pass the
    // seat edge. The elbows return close to the body once settled.
    if (this.driverStride && this.sitW > 0) {
      const open = (6.5 * this.sitW + 8.5 * Math.sin(Math.PI * this.sitW)) * DEG;
      this.rotPost(B.armL, [0, 0, 1], open);
      this.rotPost(B.armR, [0, 0, 1], -open);
      this.rotPost(B.armL, [0, 1, 0], 3.8 * DEG * this.sitW);
      this.rotPost(B.armR, [0, 1, 0], -3.8 * DEG * this.sitW);
    }
    // aim the head and neck at the target (in the drawn body's frame); with no target the head leads a turn
    const dyaw = wrap(this.vyaw - (mid?.heading ?? group.rotation.y));
    let ty = 0, tp = 0;
    if (this.lookTarget) {
      const hp = headWorld(_p);
      const d = _v.copy(this.lookTarget).sub(hp);
      group.getWorldQuaternion(_inv).invert();
      d.applyQuaternion(_inv);
      ty = clamp(wrap(Math.atan2(d.x, d.z) - dyaw), -75 * DEG, 75 * DEG);
      tp = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -35 * DEG, 30 * DEG);
    } else if (this.sitW < 0.5) ty = clamp(-dyaw * 0.9 + this.yawRate * 0.14, -42 * DEG, 42 * DEG);
    const k = 1 - Math.exp(-dt * (this.lookTarget ? 6 : 11));
    this.yaw += (ty - this.yaw) * k; this.pitch += (tp - this.pitch) * k;
    this.rotPost(B.chest, [0, 1, 0], this.lookTarget ? 0 : this.yaw * 0.2);
    this.rotPost(B.neck, [0, 1, 0], this.yaw * 0.35); this.rotPost(B.head, [0, 1, 0], this.yaw * (this.lookTarget ? 0.6 : 0.45));
    this.rotPost(B.neck, [1, 0, 0], -this.pitch * 0.3); this.rotPost(B.head, [1, 0, 0], -this.pitch * 0.6);
    this.legs(rest);
    if(mid)return {yaw:ty,pitch:tp};
    for (let i = 0; i < BONES.length; i++) bones[i].quaternion.copy(this.cur.q[i]);
    // the drawn body's place, as an offset on the root bone (zero unless a sit, a stand or a turn is in progress)
    const gy = group.rotation.y, c = Math.cos(gy), s = Math.sin(gy), ex = this.vx - group.position.x, ez = this.vz - group.position.z;
    const cd = Math.cos(dyaw), sd = Math.sin(dyaw), r = this.cur.root;
    bones[0].position.set(rest[0].x + (c * ex - s * ez) + cd * r.x + sd * r.z, rest[0].y + (this.vy - group.position.y) + r.y, rest[0].z + (s * ex + c * ez) - sd * r.x + cd * r.z);
    if (Math.abs(dyaw) > 1e-5) bones[0].quaternion.premultiply(_q.setFromAxisAngle(Y, dyaw));
    return { yaw: ty - this.yaw * 0.95, pitch: tp - this.pitch * 0.9 };
  }

  private rotPost(i: number, ax: [number, number, number], ang: number) {
    if (Math.abs(ang) < 1e-5) return;
    _ax.set(ax[0], ax[1], ax[2]).normalize(); _q.setFromAxisAngle(_ax, ang); this.cur.q[i].multiply(_q);
  }

  /** what walking and running add above the legs: the pelvis's turn and tilt, the lean, the arms' swing */
  private gaitPose() {
    const g = this.wg * (1 - this.sitW); if (g < 1e-3 && Math.abs(this.swing) < 1e-3) return;
    const run = this.runW, F = this.feet, c = Math.cos(this.vyaw), s = Math.sin(this.vyaw);
    // how far each foot is ahead of the body, along the body's facing
    const zL = (F[0].x - this.vx) * s + (F[0].z - this.vz) * c, zR = (F[1].x - this.vx) * s + (F[1].z - this.vz) * c;
    const want = clamp((zR - zL) / (2 * Math.max(this.lead, 0.12)), -1, 1) * g;
    this.swing += (want - this.swing) * this.ease(0.04);
    const sw = this.swing, R = (i: number, ax: THREE.Vector3 | [number, number, number], ang: number) => {
      if (Math.abs(ang) < 1e-6) return;
      if (Array.isArray(ax)) _ax.set(ax[0], ax[1], ax[2]); else _ax.copy(ax);
      _ax.normalize(); _q.setFromAxisAngle(_ax, ang); this.cur.q[i].multiply(_q);
    };
    if (this.driverStride) {
      this.driverStride.pose(R, this.dt, sw, g, run, this.spd, this.accel, F[1].h - F[0].h, this.forward, this.lateral, this.phase);
      this.cur.root.z += this.driverStride.advance;
      return;
    }
    const spdK = Math.min(1, this.spd / 1.3);
    // the pelvis turns with the leading leg and the chest against it; the swinging side's hip drops a little (not a
    // blocky figure's: its hips and chest are two blocks, and turned against each other they read as a twisted waist)
    if (!this.blocky) {
      R(B.hips, [0, 1, 0], (6 + 3 * run) * DEG * sw); R(B.chest, [0, 1, 0], -(9 + 5 * run) * DEG * sw);
      R(B.hips, [0, 0, 1], 2.2 * DEG * clamp((F[1].h - F[0].h) / 0.06, -1, 1) * g);
    }
    // the lean: into the speed, and into a start or out of a stop
    const tilt = (g * (1.2 + 1.5 * Math.min(this.spd, 1.6)) + run * 7.5 + clamp(this.accel * 1.6, -5, 7) * Math.min(1, this.wg * 2)) * DEG;
    const lean = this.forward * tilt;
    if (this.lateral) R(B.spine, [0, 0, 1], -this.lateral * tilt * 0.55);
    R(B.spine, [1, 0, 0], lean * 0.6); R(B.chest, [1, 0, 0], lean * 0.4); R(B.neck, [1, 0, 0], -lean * 0.35); R(B.head, [1, 0, 0], -lean * 0.3);
    // the arms swing against the legs from the shoulder, the elbow bending on the way forward; running, they are
    // bent and drive
    const amp = mix(24 * Math.pow(spdK, 0.7), 44, run) * DEG, post = 1 - 0.4 * this.body.posture;
    const fl = sw, fr = -sw;                 // + forward
    R(B.armL, [1, 0, 0], -amp * fl * post - run * 8 * DEG); R(B.armR, [1, 0, 0], -amp * fr * post - run * 8 * DEG);
    R(B.foreL, this.armFlexL, -(mix(6 + 16 * Math.max(0, fl), 58 + 14 * fl, run)) * DEG * g); R(B.foreR, this.armFlexR, -(mix(6 + 16 * Math.max(0, fr), 58 + 14 * fr, run)) * DEG * g);
    R(B.clavL, [0, 1, 0], -3 * DEG * fl * g); R(B.clavR, [0, 1, 0], -3 * DEG * fr * g);
  }

  /** the pelvis's height and the legs, solved to the feet (and, seated, to where the feet hang) */
  private legs(rest: THREE.Vector3[]) {
    const rig = this.rig, J = rig.joints, P = this.cur, F = this.feet, sit = this.sitW, st = 1 - sit;
    const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw);
    const heavy = clamp((this.body.fat - 0.55) / 0.45);
    // ---- the pelvis: side to side over the standing foot, its height from the legs' reach, a bounce when running
    const oneDown = F[0].down !== F[1].down, stand = F[0].down ? 0 : 1;
    const wantSway = (oneDown ? (stand ? -1 : 1) : 0) * this.homeX * (0.18 + 0.2 * heavy) * (this.wg > 0.05 ? 1 - 0.6 * this.runW : 0.6) * st * (this.blocky ? 0.4 : 1);
    this.swayX += ((this.driverStride ? this.driverStride.support(wantSway, this.dt) : wantSway) - this.swayX) * this.ease(0.13);
    P.root.x += this.swayX;
    const standY = rig.heel * 0.92 - rig.dims.thigh * (this.stance ? 0.004 - 0.003 * this.stance.knees : 0.004) - (0.012 * this.wg + (this.blocky ? 0.025 : 0.05) * this.runW) * this.legL;
    const seatDrop = this.blocky ? (J[B.hips][1] - J[B.thighL][1]) + rig.dims.thighR * 1.05 + 0.012 * rig.s : 0;
    const sitY = this.blocky ? 0.47 - (this.stepOver ? 0.024 : this.booth || this.highSeat ? 0.012 : 0) + seatDrop - J[B.hips][1] : this.seatHeight + 0.085 * rig.s - (J[B.hips][1] - 0.02 * rig.s) + rig.heel * 0.2;
    // (seated, the body settles into the seat: a dip of a centimetre and a half that comes back)
    const u = this.trans === 1 ? Math.min(1, this.tT / this.tD) : 1, xs = (u - SIT_LOWER) / (1 - SIT_LOWER);
    const settle = this.highSeat ? 0.08 * Math.sin(Math.PI * sit) : this.trans === 1 && !this.booth && !this.stepOver ? -0.016 * Math.sin(Math.PI * clamp((xs - 0.72) / 0.28)) : 0;
    let y = mix(standY, sitY, sit) + P.root.y + settle + this.benchRise;
    if (this.runW > 0.01 && this.moving) y -= 0.022 * this.runW * Math.cos(4 * Math.PI * (this.phase - this.duty / 2));
    // Sink onto the front shoe progressively, before the hard IK limit
    // can tug the torso down at contact. The feet remain world-anchored.
    if (this.driverStride) y -= this.driverStride.absorb(this.phase, this.wg, this.runW, this.spd);
    const floor = this.floorY - this.vy;
    _qh.copy(P.q[B.root]).multiply(P.q[B.hips]);
    const hj = J[B.hips];
    // each leg's ankle target in the body's frame
    const tgt = this.tgt;
    for (let i = 0; i < 2; i++) {
      const f = F[i], T = J[i ? B.thighR : B.thighL], sd = i ? -1 : 1, o = tgt[i];
      // planted or stepping: the foot's point on the floor, the ankle over it by the foot's roll
      const wx = f.x - this.vx, wz = f.z - this.vz, lx = c * wx - s * wz, lz = s * wx + c * wz, lyaw = wrap(f.yaw - this.vyaw);
      // (the hip's place, before the pelvis's height is settled)
      _h.set(T[0] - hj[0], T[1] - hj[1], T[2] - hj[2]).applyQuaternion(_qh); _h.x += rest[0].x + P.root.x + hj[0]; _h.z += rest[0].z + P.root.z + hj[2];
      let pitch = f.pitch;
      if (f.down && this.wg > 0.02) {
        // a planted foot rolls: toes up as it lands ahead of the hip, the heel rising as the body passes over it
        const vl = Math.hypot(this.velX, this.velZ) || 1, dvx = (c * this.velX - s * this.velZ) / vl, dvz = (s * this.velX + c * this.velZ) / vl;
        const d = (lx - _h.x) * dvx + (lz - _h.z) * dvz, rear = Math.max(0.16, this.stanceLen - this.lead);
        // (a blocky figure's block shoe: the toes up 6 degrees, the heel up 22 at most; 16 and 58 stood it on its toe)
        // The extra 1.5 degrees of running heel lift lets the rear knee
        // keep its bend at toe-off, even a fraction before the foot lifts.
        const toeUp = this.driverStride ? 11 : this.blocky ? 6 : 16, heelUp = this.driverStride ? 38 + 8.5 * this.runW : this.blocky ? 22 : 58;
        pitch = (-toeUp * DEG * (1 - this.runW) * Math.min(1, this.spd) * sm((d - 0.45 * this.lead) / Math.max(0.03, 0.55 * this.lead)) + heelUp * DEG * sm((-d - 0.07) / (rear - 0.07))) * Math.min(1, this.wg * 1.5);
        // A sidestep lands flat. Backing up reverses the roll, with a smaller
        // angle as the toe rather than the heel comes off the floor.
        pitch *= this.forward >= 0 ? this.forward : 0.45 * this.forward;
        // The travel vector passes through zero in a quick about-face.
        // Settle the sole flat before projecting it onto the new direction.
        if (this.driverStride && Math.abs(this.yawRate) > .35) pitch *= sm(this.spd / .6);
        f.pitch = pitch;
      }
      const shoe = !this.trans && !sit ? this.driverStride?.ground.floor?.[i] : undefined;
      if (shoe && shoe.split && f.down && pitch < 0) f.pitch = pitch = 0;
      const pz = this.driverStride ? this.driverStride.pivot(pitch) : pitch >= 0 ? this.ballFwd : -this.heelBack, cp = Math.cos(pitch), sp = Math.sin(pitch);
      // ankle = pivot + Rx(pitch) (0, ankleH, -pz), turned by the foot's yaw
      const ay = this.ankleH * cp + pz * sp, az = pz + this.ankleH * sp - pz * cp, cy = Math.cos(lyaw), sy = Math.sin(lyaw);
      o.x = lx + sy * az; o.y = floor + f.h + ay; o.z = lz + cy * az; o.yaw = lyaw; o.pitch = pitch; o.splay = 0;
      if (shoe) o.y = shoe.elevation(f, this.dt) - this.vy + ay;
      // The inside foot leads the ascent and leaves last. Clear the steel plate
      // with the toe before bringing the ankle forward over the edge.
      const lead = this.highSeat && !!this.trans && this.mountSide !== sd && !this.modest;
      const mountT = this.trans === 2 ? 1 - this.tT / this.tD : u;
      const lift = lead ? sm((mountT - 0.19) / 0.17) : 0;
      if (this.stepOver && this.modest && this.trans) {
        const f = this.step, on = this.trans === 1, seat = on ? this.lx : this.lx + this.ox, seatZ = on ? this.lz : this.lz + this.oz, yaw = on ? this.lyaw : this.lyaw + this.oyaw, cs = Math.cos(yaw), sn = Math.sin(yaw); this.crossing(i, mountT, f);
        const wx = seat + cs * f.x + sn * f.z - this.vx, wz = seatZ - sn * f.x + cs * f.z - this.vz;
        o.x = c * wx - s * wz; o.z = s * wx + c * wz - 0.3 * f.back; o.y = floor + this.ankleH + f.h; o.yaw = wrap(yaw + f.yaw - this.vyaw); o.pitch = 100 * DEG * f.back;
      } else if (this.stepOver && (this.trans || sit)) {
        // Stagger the feet by 0.45 s. Lift over the boards, plant on the timber
        // rail and draw the heel in as the hips settle (or reverse on exit).
        const t = mountT - 0.23 * i;
        const step = sm((t - 0.02) / 0.21), plant = sm((t - 0.525) / 0.16);
        const contact = sm((t - 0.24) / 0.09) * (1 - sm((t - 0.41) / 0.06));
        const height = step * mix(0.493 - 0.023 * contact, BENCH_TREAD, plant);
        const z = -0.46 + 0.46 * sm((t - 0.18) / 0.15) + 0.31 * sm((t - 0.42) / 0.13) - 0.075 * sm((t - 0.59) / 0.10);
        const seatZ = this.trans === 2 ? this.lz + this.oz : this.lz;
        const seatX = this.trans === 2 ? this.lx + this.ox : this.lx;
        const targetZ = z + c * (seatZ - this.vz) + s * (seatX - this.vx);
        const w = sm(mountT / 0.17);
        o.x = mix(o.x, T[0], w); o.y = mix(o.y, floor + this.ankleH + height, w);
        o.z = mix(o.z, targetZ, w); o.yaw *= 1 - w; o.pitch *= 1 - w;
      } else if (sit > 0 || lift > 0) {
        // seated: the thigh forward along the seat and a little out, the shin hanging; on a low seat the toes reach
        // down to the floor, on a high one they hang
        const hy = rest[0].y + sitY + P.root.y + hj[1] + (T[1] - hj[1]), spl = sd * 7 * DEG * (1 + heavy), back = 7 * DEG;
        const gap0 = this.floorKnown ? hy - this.L1 * Math.sin(3 * DEG) - this.L2 * Math.cos(back) - this.ankleH - floor : 1;
        const dn = (3 + 5 * sm(gap0 / 0.12) * (1 - sm((gap0 - 0.2) / 0.1))) * DEG;
        const kx = T[0] + this.L1 * Math.sin(spl) * Math.cos(dn), ky = hy - this.L1 * Math.sin(dn), kz = this.L1 * Math.cos(spl) * Math.cos(dn);
        let sx = kx, sy2 = ky - this.L2 * Math.cos(back), sz = kz - this.L2 * Math.sin(back), sp2 = 16 * DEG;
        const gap = this.floorKnown ? sy2 - this.ankleH - floor : 1;
        if (gap < 0) { sy2 = floor + this.ankleH; sz = kz + Math.min(0.12, -gap * 0.8); sp2 = 0; }
        else if (gap < 0.16) sp2 = this.driverStride ? this.driverStride.seatPitch(gap, this.ankleH) : Math.asin(Math.min(0.5, gap / (this.ballFwd * 1.1)));
        if (this.highSeat) {
          sy2 = floor + STOOL_TREAD + this.ankleH + (lead ? 0.07 * (1 - sm((mountT - 0.42) / 0.12)) : 0.12 * (1 - sit));
          if (lead) sx -= this.mountSide * 0.17 * (1 - sm((mountT - 0.59) / 0.22)) * sm((mountT - 0.4) / 0.14);
          sz = 0.195;
          sp2 = 0;
        } else if (this.blocky && this.booth) {
          // The flat shoe rests on the tread beyond the cushion's front. The
          // shorter bodies need a little more knee bend to reach the same spot.
          sy2 = floor + FOOTREST + this.ankleH + 0.10 * (1 - sit);
          sz = 0.30;
          sp2 = 0;
        }
        const e = this.highSeat ? (lead ? lift : sm(sit / 0.95)) : this.booth ? sm(sit / 0.74) : sit;
        o.x = mix(o.x, sx, e); o.y = mix(o.y, sy2, e); o.z = mix(o.z, sz, e); o.yaw = mix(o.yaw, spl * 0.8, e); o.pitch = mix(o.pitch, sp2, e); o.splay = spl * e;
        if (this.driverStride && this.floorKnown && !this.highSeat && !this.booth) {
          const sole = this.ankleH * Math.cos(o.pitch) + this.driverStride.pivot(o.pitch) * Math.sin(o.pitch);
          o.y = Math.max(o.y, floor + sole) + this.driverStride.transferHeight(e, i);
        }
      }
    }
    // ---- the pelvis: its wanted height eased, then no higher than both legs can reach from (the walk's bob comes
    // from here; the reach is a hard limit, so a planted foot is never pulled off its spot)
    const previousY = this.py;
    if (!this.pyInit) { this.py = y; this.pyInit = true; } else this.py += (y - this.py) * this.ease(this.driverStride && y > this.py ? this.driverStride.riseTime : 0.05);
    if (this.driverStride) this.py = this.driverStride.recoverHeight(previousY, this.py, !this.trans && !sit ? this.dt : 0);
    if (this.driverStride?.ground.sample && !sit && !this.trans) this.py -= this.driverStride.ground.rise(this.vy);
    this.solveLegs(rest, this.py);
    // Ease back up from the reachable height. Otherwise the first frame after
    // lifting a trailing shoe can rebound by the entire dip in one go.
    if (this.driverStride && !this.trans && !sit) this.py = P.root.y;
    else if (this.blocky && this.lastStep && !this.trans && !sit && (this.forward < 0.85 || this.spd < 0.4)) this.py = P.root.y;
  }

  /** After a dance rotates the hips, reuse the ankle targets from this frame's update.
   *  Lift the unweighted foot on a two-step. A positive lift means weight on the left.
   *  Don't advance the gait or feed a dance's bounce back into the next idle pose. */
  dance(bones: THREE.Bone[], rest: THREE.Vector3[], heading: number, shift: number, dip: number, lift: number) {
    const P = this.cur, y = P.root.y, yaw = this.vyaw - heading;
    P.q[B.hips].copy(bones[B.hips].quaternion);
    P.root.x += shift;
    if (lift) {
      const foot = this.tgt[lift > 0 ? 1 : 0];
      foot.y += Math.abs(lift);
      // A small kick once the sole has cleared the floor, back over its mark to land.
      foot.z += 0.045 * sm((Math.abs(lift) - 0.035) / 0.04);
    }
    this.solveLegs(rest, y - dip);
    const r = bones[B.root].position;
    r.x += shift * Math.cos(yaw); r.z -= shift * Math.sin(yaw); r.y += P.root.y - y;
    for (const i of LEG_BONES) bones[i].quaternion.copy(P.q[i]);
  }

  private solveLegs(rest: THREE.Vector3[], y: number) {
    const J = this.rig.joints, hj = J[B.hips], P = this.cur, tgt = this.tgt, st = 1 - this.sitW, Lmax = this.legL * (this.stance ? 0.996 + 0.0036 * this.stance.knees * st * (1 - Math.min(1, this.wg * 3)) : 0.996);
    _qh.copy(P.q[B.root]).multiply(P.q[B.hips]);
    if (st > 0.02) {
      let lim = Infinity;
      for (let i = 0; i < 2; i++) {
        const T = J[i ? B.thighR : B.thighL], o = tgt[i];
        _h.set(T[0] - hj[0], T[1] - hj[1], T[2] - hj[2]).applyQuaternion(_qh);
        const hx = rest[0].x + P.root.x + hj[0] + _h.x, hz = rest[0].z + P.root.z + hj[2] + _h.z, hd = Math.hypot(o.x - hx, o.z - hz);
        const reach = hd < Lmax ? Math.sqrt(Lmax * Lmax - hd * hd) : 0;
        lim = Math.min(lim, o.y + reach - (rest[0].y + hj[1] + _h.y));
      }
      if (lim < y) y = mix(y, Math.max(lim, y - 0.09 * this.legL), Math.min(1, st * 1.5));
    }
    P.root.y = y;
    // ---- solve each leg
    for (let i = 0; i < 2; i++) {
      const T = J[i ? B.thighR : B.thighL], o = tgt[i], bt = i ? B.thighR : B.thighL, bs = i ? B.shinR : B.shinL, bf = i ? B.footR : B.footL;
      _h.set(T[0] - hj[0], T[1] - hj[1], T[2] - hj[2]).applyQuaternion(_qh);
      _h.x += rest[0].x + P.root.x + hj[0]; _h.y += rest[0].y + P.root.y + hj[1]; _h.z += rest[0].z + P.root.z + hj[2];
      _a.set(o.x - _h.x, o.y - _h.y, o.z - _h.z);
      let d = _a.length(); if (d < 1e-5) { _a.set(0, -1, 0); d = 1; }
      _a.multiplyScalar(1 / d);
      const dd = clamp(d, Math.abs(this.L1 - this.L2) + 0.02, Lmax);
      // the knee points where the foot points (half of it), forward of the body
      const ky = o.yaw * 0.5 + o.splay * 0.5;
      _p.set(Math.sin(ky), 0.12, Math.cos(ky));
      _k.copy(_p).addScaledVector(_a, -_p.dot(_a));
      if (_k.lengthSq() < 1e-8) _k.set(0, 0, 1);
      _k.normalize();
      const cosA = clamp((this.L1 * this.L1 + dd * dd - this.L2 * this.L2) / (2 * this.L1 * dd), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      // thigh direction, then the shin from the knee to the ankle
      _v.copy(_a).multiplyScalar(cosA).addScaledVector(_k, sinA);
      if (this.hinge) this.frame(_v, _w.copy(_k).multiplyScalar(cosA).addScaledVector(_a, -sinA), _qt); else this.frame(_v, _p, _qt);
      const kx = _h.x + _v.x * this.L1, kyy = _h.y + _v.y * this.L1, kz = _h.z + _v.z * this.L1;
      _v.set(_h.x + _a.x * dd - kx, _h.y + _a.y * dd - kyy, _h.z + _a.z * dd - kz).normalize();
      if (this.driverStride?.ground.sample) {
        // Keep the shin's forward axis in the knee plane even when a
        // folded calf goes through the reference forward direction.
        this.frame(_v, _w.copy(_k).multiplyScalar(_v.dot(_a)).addScaledVector(_a, -_v.dot(_k)), _qs);
      } else this.frame(_v, _p, _qs);
      _qt.multiply(this.qThigh0[i]); _qs.multiply(this.qShin0[i]);
      _qf.setFromAxisAngle(Y, o.yaw).multiply(_q.setFromAxisAngle(X, o.pitch));
      P.q[bt].copy(_inv.copy(_qh).invert()).multiply(_qt);
      P.q[bs].copy(_inv.copy(_qt).invert()).multiply(_qs);
      P.q[bf].copy(_inv.copy(_qs).invert()).multiply(_qf);
    }
  }
  private tgt = [{ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, splay: 0 }, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, splay: 0 }];

  private pose(n: AnimName, P: Pose) {
    for (const q of P.q) q.identity();
    P.root.set(0, 0, 0);
    const R = (i: number, ax: THREE.Vector3 | [number, number, number], ang: number) => {
      if (Math.abs(ang) < 1e-6) return;
      if (Array.isArray(ax)) _ax.set(ax[0], ax[1], ax[2]); else _ax.copy(ax);
      _ax.normalize(); _q.setFromAxisAngle(_ax, ang); P.q[i].multiply(_q);
    };
    const bd = this.body, rig = this.rig, t = this.t, ph = this.ph;
    const heavy = clamp((bd.fat - 0.55) / 0.45), post = bd.posture, soft = bd.soft;
    // ---- the base stance: arms down (heavier arms rest a little out), posture. The legs are solved to the feet
    // after the blend (legs()), so nothing here turns them.
    const own = this.stance, armOut = (own ? own.hang : 7 + 11 * heavy + 3 * clamp(bd.muscle - 0.6) * 2) * DEG;   // a heavy body holds its arms clear of the belly
    // the shoulder girdle takes a share of lowering the arms from the rest pose, so the shoulder line follows
    const lower = rig.armAngle - armOut;
    R(B.clavL, [0, 0, 1], -lower * 0.2); R(B.clavR, [0, 0, 1], lower * 0.2);
    R(B.armL, [0, 0, 1], -lower * 0.8); R(B.armR, [0, 0, 1], lower * 0.8);
    R(B.armL, [1, 0, 0], -(own ? own.fwd : 4) * DEG); R(B.armR, [1, 0, 0], -(own ? own.fwd : 4) * DEG);
    R(B.foreL, this.armFlexL, -((own ? own.bend : 12) + 6 * soft) * DEG); R(B.foreR, this.armFlexR, -((own ? own.bend : 12) + 6 * soft) * DEG);
    R(B.handL, [0, 1, 0], 8 * DEG); R(B.handR, [0, 1, 0], -8 * DEG);
    // (2026-12-08) relaxed hands: the fingers curl a little at rest, breathing slowly in and out of the curl
    R(B.fingL, this.armFlexL, (14 + 4 * Math.sin(t * 0.23 + ph[4])) * DEG); R(B.fingR, this.armFlexR, (14 + 4 * Math.sin(t * 0.27 + ph[6])) * DEG);
    R(B.spine, [1, 0, 0], (3 * post) * DEG); R(B.chest, [1, 0, 0], (9 * post + 3 * soft) * DEG);
    R(B.neck, [1, 0, 0], (14 * post + 3 * soft) * DEG); R(B.head, [1, 0, 0], -(16 * post + 2 * soft) * DEG);
    R(B.clavL, [0, 1, 0], -(3 + 6 * soft) * DEG); R(B.clavR, [0, 1, 0], (3 + 6 * soft) * DEG);
    // ---- breathing (always): the chest, the shoulders, and the arms riding them
    const br = Math.sin(t * Math.PI * 2 / (3.8 + ph[0] * 0.15) + ph[1]);
    R(B.chest, [1, 0, 0], -1.5 * DEG * br); R(B.clavL, [0, 0, 1], 1.1 * DEG * br); R(B.clavR, [0, 0, 1], -1.1 * DEG * br);
    R(B.spine, [1, 0, 0], 0.5 * DEG * br); R(B.head, [1, 0, 0], 0.8 * DEG * br);

    if (n === 'idle' || n === 'talk' || n === 'turn' || n === 'laugh' || n === 'walk') {
      // weight shift: slow, the hips over one foot then the other (the knees follow: the feet stay planted), fading
      // out as the person walks; and the head's slow wander
      const k = 1 - this.wg;
      this.driverStride?.relaxed(R, t, k);
      const ws = Math.sin(t * Math.PI * 2 / (7 + ph[2]) + ph[3]), w2 = ws * Math.abs(ws) * 0.4 + ws * 0.6;
      P.root.x += 0.024 * w2 * k; P.root.y -= 0.004 * Math.abs(w2) * k;
      R(B.hips, [0, 0, 1], -3.2 * DEG * w2 * k); R(B.spine, [0, 0, 1], 2.0 * DEG * w2 * k); R(B.chest, [0, 0, 1], 1.4 * DEG * w2 * k);
      R(B.head, [0, 0, 1], -0.9 * DEG * w2 * k);
      R(B.armL, [0, 0, 1], -1.2 * DEG * w2 * k); R(B.armR, [0, 0, 1], -1.2 * DEG * w2 * k);
      R(B.head, [0, 1, 0], (4 * Math.sin(t * 0.37 + ph[4]) + 2.5 * Math.sin(t * 0.83 + ph[6])) * DEG * (0.4 + 0.6 * k)); R(B.head, [0, 0, 1], 2 * DEG * Math.sin(t * 0.23 + ph[5]));
      R(B.foreL, this.armFlexL, -2 * DEG * Math.sin(t * 0.31 + ph[7]) * k); R(B.foreR, this.armFlexR, -2 * DEG * Math.sin(t * 0.27 + ph[8]) * k);
    }
    if (n === 'idle') {
      // (2026-12-08, the owner: "natural hand movements") idle hands aren't still: the arms drift a little with the
      // breath and the weight, and every 10 to 15 s (each person on their own clock) the hands do something for a few
      // seconds and go back down: clasped loosely in front, or one hand up at the chest (a phone, a drink, a cuff)
      const k = 1 - this.wg;
      R(B.armL, [1, 0, 0], -2.2 * DEG * Math.sin(t * 0.41 + ph[9]) * k); R(B.armR, [1, 0, 0], -2.2 * DEG * Math.sin(t * 0.37 + ph[10]) * k);
      R(B.handL, [1, 0, 0], 6 * DEG * Math.sin(t * 0.29 + ph[11]) * k); R(B.handR, [1, 0, 0], 6 * DEG * Math.sin(t * 0.33 + ph[0]) * k);
      const P = 10 + 5 * (ph[9] / (Math.PI * 2)), tt = t + ph[10] * 3, u = tt % P, cyc = Math.floor(tt / P), D = 4.2;
      const w = k * (u < D ? Math.min(1, u / 0.8, (D - u) / 0.8) : 0), sw = w * w * (3 - 2 * w);
      if (sw > 0) {
        if ((cyc + Math.floor(ph[3] * 10)) % 2 === 0) {
          // hands clasped loosely in front of the belt
          R(B.armL, [1, 0, 0], -16 * DEG * sw); R(B.armR, [1, 0, 0], -16 * DEG * sw);
          R(B.armL, [0, 0, 1], -6 * DEG * sw); R(B.armR, [0, 0, 1], 6 * DEG * sw);
          R(B.foreL, this.armFlexL, -62 * DEG * sw); R(B.foreR, this.armFlexR, -62 * DEG * sw);
          R(B.foreL, [0, 1, 0], -28 * DEG * sw); R(B.foreR, [0, 1, 0], 28 * DEG * sw);
        } else {
          // one hand up at the chest, the head tipping down to it
          R(B.armR, [1, 0, 0], -20 * DEG * sw); R(B.armR, [0, 0, 1], 4 * DEG * sw);
          R(B.foreR, this.armFlexR, -92 * DEG * sw); R(B.foreR, [0, 1, 0], 36 * DEG * sw);
          R(B.handR, [1, 0, 0], -12 * DEG * sw);
          R(B.head, [1, 0, 0], 12 * DEG * sw); R(B.neck, [1, 0, 0], 4 * DEG * sw);
        }
      }
    }
    if (n === 'talk' || n === 'laugh') {
      const e = 0.45 + 0.55 * this.talkAmount;
      // (2026-12-08, the owner: "natural hand movements") gestures come in strokes, not a constant pump: each hand
      // rises into a stroke, holds or beats on the speech, and settles back to the side between phrases. The leading
      // hand (the right, or the left for about a third of people) gestures more and higher, the other joins now and
      // then; on a stroke the forearm opens out, the palm turns up and the fingers open; at rest they hang relaxed
      const lead = ph[5] > Math.PI * 1.3 ? -1 : 1;
      const pulse = (x: number, lo: number, hi: number) => { const v = clamp((x - lo) / (hi - lo)); return v * v * (3 - 2 * v); };
      const sA = pulse(0.5 + 0.5 * Math.sin(t * 0.95 + ph[6]) + 0.18 * Math.sin(t * 2.3 + ph[1]), 0.3, 0.82);
      const sB = 0.7 * pulse(0.5 + 0.5 * Math.sin(t * 0.63 + ph[7] + 1.9) + 0.15 * Math.sin(t * 1.7 + ph[2]), 0.55, 0.92);
      const sR = lead > 0 ? sA : sB, sL = lead > 0 ? sB : sA;
      const beat = Math.sin(t * 5.6 + ph[8]) * this.talkAmount;
      const gl = n === 'laugh' ? 0.3 : e;
      const arm = (bA: number, bF: number, bH: number, bFi: number, flex: THREE.Vector3, sg: number, st: number, bt: number) => {
        const g = st * gl;
        R(bA, [1, 0, 0], -(5 + 17 * g) * DEG); R(bA, [0, 0, 1], sg * 7 * DEG * g);
        R(bF, flex, -(18 * gl + 52 * g + 5 * bt * g) * DEG);
        R(bF, [0, 1, 0], sg * (6 + 26 * g) * DEG);
        R(bH, [1, 0, 0], (-10 * g + 4 * bt * g) * DEG); R(bH, [0, 0, 1], sg * 9 * DEG * g);
        R(bFi, flex, (16 - 24 * g) * DEG);
      };
      arm(B.armL, B.foreL, B.handL, B.fingL, this.armFlexL, 1, sL, beat);
      arm(B.armR, B.foreR, B.handR, B.fingR, this.armFlexR, -1, sR, -beat);
      // the shoulders and chest turn a little toward the leading hand's stroke
      R(B.chest, [0, 1, 0], lead * 3 * DEG * (sA - sB) * gl);
      // nods and tilts on the beat of the speech
      R(B.head, [1, 0, 0], (2.5 * beat + 2 * Math.sin(t * 0.9 + ph[11])) * DEG);
      R(B.head, [0, 0, 1], 4 * DEG * Math.sin(t * 0.61 + ph[2]) * e);
    }
    if (n === 'laugh') {
      const bounce = Math.abs(Math.sin(t * 9)) * (0.6 + 0.4 * Math.sin(t * 1.3));
      R(B.chest, [1, 0, 0], (2 + 2.5 * bounce) * DEG); R(B.spine, [1, 0, 0], 2 * DEG);
      R(B.head, [1, 0, 0], -(10 - 3 * bounce) * DEG);
      R(B.clavL, [0, 0, 1], 2.5 * DEG * bounce); R(B.clavR, [0, 0, 1], -2.5 * DEG * bounce);
      // one hand comes up toward the chest
      R(B.armR, [1, 0, 0], -22 * DEG); R(B.armR, [0, 0, 1], 12 * DEG); R(B.foreR, this.armFlexR, -70 * DEG); R(B.foreR, [0, 1, 0], 50 * DEG);
    }
    if (n === 'counter') {
      // At the oak bar the edge is only 35 cm ahead. Listen to the server
      // with the left elbow bent, keeping the hands below the overhang and
      // clear of the cabinet. The ordinary idle gestures reach into the top.
      const lean = (7 + Math.sin(1.2 * t + ph[5])) * DEG;
      R(B.spine, [1, 0, 0], lean); R(B.head, [1, 0, 0], -0.8 * lean);
      R(B.head, [0, 1, 0], 6 * DEG * Math.sin(0.8 * t + ph[2]));
      R(B.armL, [1, 0, 0], -4 * DEG); R(B.foreL, this.armFlexL, -15 * DEG);
    }
    if (n === 'sit') {
      // seated: upright with a small lean, the hands resting on the thighs (there may be no table), a slow shift
      R(B.spine, [1, 0, 0], 3 * DEG); R(B.chest, [1, 0, 0], 4 * DEG); R(B.head, [1, 0, 0], -3 * DEG);
      // Tuck the hands while passing the seat, then let them settle over the lap.
      const overSeat = this.trans === 2 ? 1 - this.tT / this.tD : this.tT / this.tD;
      const tuck = this.highSeat && this.trans ? 1 - sm((overSeat - 0.74) / 0.25) : 0;
      // Pull the elbows back while crossing the edge. The angled window
      // shelf sits 30 cm ahead of its stool. Taller guests need less flex
      // to settle their hands just above it (cast heights 1.60 to 1.88 m).
      const arm = (this.booth ? 20 : this.highSeat ? mix(1, -8, tuck) : this.stepOver ? 1 : this.blocky ? 5 : 26) * DEG;
      R(B.armL, [1, 0, 0], -arm); R(B.armR, [1, 0, 0], -arm);
      const rest = mix(82, 69, clamp((this.rig.H - 1.60) / 0.28));
      const forearm = (this.booth ? 66 : this.stepOver ? 86 : this.highSeat ? mix(rest, 134, tuck) : this.blocky ? 42 : 72) * DEG + (this.stance?.sit ?? 0) * DEG;   // (a longer arm bends more to carry the same glass clear of the lap)
      R(B.foreL, this.armFlexL, -forearm); R(B.foreR, this.armFlexR, -forearm);
      if (!this.blocky) { R(B.foreL, [0, 1, 0], -30 * DEG); R(B.foreR, [0, 1, 0], 30 * DEG); }
      const ws = Math.sin(t * 0.5 + ph[3]);
      R(B.head, [0, 1, 0], 6 * DEG * ws); R(B.chest, [0, 1, 0], 3 * DEG * ws); R(B.spine, [0, 0, 1], 1.2 * DEG * Math.sin(t * 0.21 + ph[2]));
      // lowering onto the seat and rising off it, the body leans forward over the feet
      if (this.trans) {
        const u = Math.min(1, this.tT / this.tD), x = this.trans === 1 ? (u - SIT_LOWER) / (1 - SIT_LOWER) : 1 - u / STAND_RISE;
        const ln = this.booth || this.highSeat || this.stepOver ? (this.highSeat ? 4 : 8) * DEG * Math.sin(Math.PI * this.sitW) : Math.sin(Math.PI * clamp(x)) * (this.trans === 1 ? 17 : 21) * DEG;
        R(B.spine, [1, 0, 0], ln * 0.55); R(B.chest, [1, 0, 0], ln * 0.45); R(B.head, [1, 0, 0], -ln * 0.5);
      }
    }
  }
}
