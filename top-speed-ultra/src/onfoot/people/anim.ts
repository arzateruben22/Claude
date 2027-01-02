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
import { settle, fidget } from './resting';
import type { Utterance } from './utterance';
import { Signals } from './gesture';
import { bring } from '../engine/hold-pose';
import { strideStyle, walks } from './strideStyle';
import { BodyShape } from './params';
import { DEG, clamp, rng } from './math';
import { boothDuration, boothPose, FOOTREST, type Booth } from './booth';
import { BENCH_TREAD, BENCH_SECONDS, benchPose, STOOL_TREAD, mountPose, MOUNT_SECONDS, isStool } from './furniture';

export type AnimName = 'idle' | 'talk' | 'walk' | 'sit' | 'laugh' | 'turn' | 'counter';

interface Pose { q: THREE.Quaternion[]; root: THREE.Vector3 }
function saveDraw(bones:THREE.Bone[],drawn:Float64Array) {
  bones[0].position.toArray(drawn);
  for (let i=0,j=3; i<BONES.length; i++,j+=4) bones[i].quaternion.toArray(drawn,j);
}
const LEG_BONES = [B.thighL, B.shinL, B.footL, B.thighR, B.shinR, B.footR];
const newPose = (): Pose => ({ q: BONES.map(() => new THREE.Quaternion()), root: new THREE.Vector3() });
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _h = new THREE.Vector3(), _a = new THREE.Vector3(), _k = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const _qh = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _inv = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
// Nearly all turns are small per-tick differences, already wrapped.
// Venue distances are metres, with no possibility of numeric overflow.
const wrap = (a: number) => a >= -Math.PI && a <= Math.PI ? a : Math.atan2(Math.sin(a), Math.cos(a));
const distance = (x: number, z: number) => Math.sqrt(x*x+z*z);
const sm = (x: number) => { const c = x < 0 ? 0 : x > 1 ? 1 : x; return c * c * (3 - 2 * c); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// All directions used below are unit vectors, including the arm axes
// prepared in the constructor. Avoid building arrays and closures per pose.
function rotate(p: Pose, i: number, axis: THREE.Vector3, angle: number) {
  if (Math.abs(angle) >= 1e-6) p.q[i].multiply(_q.setFromAxisAngle(axis,angle));
}
function pulse(x: number, lo: number, hi: number) { return sm((x-lo)/(hi-lo)); }
function talkArm(p: Pose, strength: number, arm: number, fore: number, hand: number, fingers: number,
                 flex: THREE.Vector3, side: number, stroke: number, beat: number) {
  const g = stroke*strength;
  rotate(p,arm,X,-(5+17*g)*DEG);
  rotate(p,arm,Z,side*7*DEG*g);
  rotate(p,fore,flex,-(18*strength+52*g+5*beat*g)*DEG);
  rotate(p,fore,Y,side*(6+26*g)*DEG);
  rotate(p,hand,X,(-10*g+4*beat*g)*DEG);
  rotate(p,hand,Z,side*9*DEG*g);
  rotate(p,fingers,flex,(16-24*g)*DEG);
}

/** a foot: where it is planted (the point of the floor under its ankle, world) or the step it is taking */
interface Foot {
  x: number; z: number; yaw: number;          // the planted point and the foot's facing (world)
  down: boolean;
  s: number;                                    // a step's progress, 0..1
  fx: number; fz: number; fyaw: number;        // where the step started
  flight: number;                               // expected swing duration, seconds
  dur: number;                                  // a standing step's length (s); 0: the step is timed by the gait
  lift: number;                                 // the step's height (m)
  h: number;                                    // the foot's height over the floor now (m)
  pitch: number; pitch0: number;               // the foot's pitch now (heel up positive) and at lift-off
  err: number;
  // Heights in world metres, held for the full swing and any repeated draw.
  fromLevel: number; toLevel: number; stepDir: number; kick: number;
  support: number; split: boolean; clearanceY: number;
}
const newFoot = (): Foot => ({ x: 0, z: 0, yaw: 0, down: true, s: 0, fx: 0, fz: 0, fyaw: 0, dur: 0, flight: 0, lift: 0, h: 0, pitch: 0, pitch0: 0, err: 0,
  fromLevel: 0, toLevel: 0, stepDir: 0, kick: 0, support: NaN, split: false, clearanceY: NaN });
const RISER = .09; // distinguish the 15 cm pavement lip from a shallow grade

/** how a seat is entered and left: the body's travel takes the first part of a sit and the last part of a stand */
const SIT_MOVE = 0.55, SIT_LOWER = 0.38, STAND_RISE = 0.5, STAND_MOVE = 0.3;

// Keep the last pose out of userData. Cloning a group must not try to
// serialize its own skeleton. Only a visible walker uses the bridge.
const presenters = new WeakMap<THREE.Object3D,Animator>();
export function carryStep(group: THREE.Object3D, dt: number) {
  presenters.get(group)?.carryStep(group,dt);
}

export class Animator {
  anim: AnimName = 'idle';
  private restSlot = -1; private restClock = 0;
  private lastStop = -Infinity;
  private prev: AnimName = 'idle';
  private blend = 1;
  private holdBlend = false;
  private displayed = 1;
  private seatStart = 0;
  t = 0;
  speed = 1.25;             // (kept for callers; the gait reads the body's real ground speed)
  seatHeight = 0.46;
  private mood = '';
  private moodAt = 0;
  express(name: string) {
    if (this.mood===name)return;
    this.mood = name;
    this.moodAt = this.t;
  }

  voice?: Utterance;
  readonly signals: Signals;
  private signalLag = 0;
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
  private lastGroundY = NaN;
  private py = 0; private pyInit = false;       // the pelvis's height offset, eased
  private dt = 0; private floorKnown = false;
  /** an easing factor for this frame from a time constant (the same motion at any frame rate) */
  private ease(tau: number) { return 1 - Math.exp(-this.dt / tau); }
  private swing = 0; private swayX = 0; private lead = 0.2; private stanceLen = 0.4; private duty = 0.6; private Tc = 0.9;
  // ---- the legs' measures (from the rig)
  private legL: number; private L1: number; private L2: number; private ankleH: number; private heelBack: number; private ballFwd: number;
  private homeX: number;
  private footHeight?: (x: number, z: number) => number;
  private followSwing = 0;
  private armRun = 0;
  private armPace = 0;
  private bank = 0;
  private raceTime = 0;
  private effort = 0;
  private winded = 0;
  private trained = false;
  private party = false;
  private bearing = walks.relaxed;
  private load = 0;
  private screen = 0;
  private passing = 0;
  private readonly styleSeed: number;
  private drawnBones?: THREE.Bone[];
  private rests?: THREE.Vector3[];
  private legTime = 0;
  private readonly basis = new THREE.Vector3();
  private readonly gaze = {yaw:0, pitch:0};
  private qThigh0 = [new THREE.Quaternion(), new THREE.Quaternion()]; private qShin0 = [new THREE.Quaternion(), new THREE.Quaternion()];
  private blocky: boolean;
  /** for the checks: the gait's state */
  /** 0, or a sit (1) or a stand (2) under way: the body is being carried onto or off a seat */
  get transit() { return this.trans; }
  /** how far down on a seat (0 standing, 1 seated) */
  get seated() { return this.sitW; }
  get gait() { return { speed: this.spd, moving: this.moving, run: this.runW, phase: this.phase, sit: this.sitW, stepsPerSecond: this.moving ? 2 / this.Tc : 0, stance: this.stanceLen, transit: this.trans }; }

  constructor(private rig: Rig, private body: BodyShape, seed: number) {
    this.signals = new Signals(rig,seed);
    this.styleSeed = seed;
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
    this.heelBack = rig.soleBack ?? 0.24 * fl; this.ballFwd = rig.soleFront ?? 0.46 * fl;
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

  play(n: AnimName) {
    // The request describes the last tick. Earlier controller samples
    // can still be on the other side of the walk/idle threshold.
    const clock = this.playerClock, count = clock ? clock.tick-this.lastStep : 0;
    this.nextStepPose = null;
    if (clock && count>=2 && count<=4 && !this.wasSit && !this.trans &&
        (n==='walk'||n==='idle') && (this.anim==='walk'||this.anim==='idle')) {
      this.nextStepPose = n;
      const first = count===2 ? clock : clock.recent[this.lastStep & 1];
      n = first.walking ? 'walk' : 'idle';
    }
    if (n === this.anim) return;
    if (this.anim === 'walk' && n === 'idle') this.lastStop = this.t;
    // If an unfinished action is interrupted, start at its displayed
    // pre-gait pose. Both animation buffers already exist.
    this.holdBlend = (this.blend < 1 || this.trans !== 0) && this.inited;
    if (this.holdBlend) {
      const weight = this.displayed;
      for (let i=0;i<BONES.length;i++) this.b.q[i].slerp(this.a.q[i],weight);
      this.b.root.lerp(this.a.root,weight);
    }
    this.prev = this.anim; this.anim = n; this.blend = 0;
  }

  // ------------------------------------------------------------------------------------------------ the body over the ground
  private home(i: number, out: THREE.Vector3) {
    // a foot's place under its hip (world): narrower while walking, on one line while running
    // (a blocky figure's feet stay under its hips: its square legs slanting in met each other)
    const narrow = this.blocky ? -.59 * this.lateral**2 * this.wg : 0.22 * this.wg + 0.3 * this.runW;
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
    this.velX = this.velZ = this.spd = this.accel = this.yawRate = 0; this.moving = false; this.wg = 0; this.runW = 0; this.swing = this.followSwing = this.bank = 0; this.swayX = 0;
    this.raceTime = this.effort = this.winded = this.armRun = this.armPace = 0;
    this.pyInit = false; this.forward = 1; this.lateral = 0;
    this.floorKnown = !this.wasSit;
    if (!this.wasSit) this.floorY = ty;
    for (let i = 0; i < 2; i++) { const f = this.feet[i], h = this.home(i, _v); f.x = h.x; f.z = h.z; f.yaw = tyaw; f.down = true; f.s = 0; f.h = 0; f.pitch = 0; f.dur = 0; f.support = f.clearanceY = NaN; f.split = false; }
    if (this.blend < 1 && !this.inited) this.blend = 1;
  }
  // Use the outside corners of the shoe on a kerb. A centre-line
  // heel/toe pair misses the first corner at an oblique crossing.
  private supportAt(x: number, z: number, yaw: number, foot?: Foot) {
    const read = this.footHeight!, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const half = this.stance ? .061*this.rig.H/1.88 : this.rig.dims.thighR+.014;
    const dx = fz*half, dz = -fx*half;
    const hx = x-fx*this.heelBack, hz = z-fz*this.heelBack;
    const tx = x+fx*this.ballFwd, tz = z+fz*this.ballFwd;
    const a = read(hx+dx,hz+dz), b = read(hx-dx,hz-dz);
    const c = read(tx+dx,tz+dz), d = read(tx-dx,tz-dz);
    const high = Math.max(a,b,c,d);
    if (foot) {
      // A rolled shoe projects its toe trim just past the sole.
      // On landing, keep it flat if that trim would cross a riser.
      foot.split = high-Math.min(a,b,c,d) > RISER || (foot.down &&
        Math.max(read(tx+dx+.006*fx,tz+dz+.006*fz),read(tx-dx+.006*fx,tz-dz+.006*fz)) > high+RISER);
    }
    return high;
  }

  private liftOff(f: Foot, dur: number, lift: number) {
    f.fromLevel = f.toLevel = f.support;
    f.stepDir = 0;
    // Commit to the heel lift at takeoff. A thumb release halfway
    // through the stride must never straighten the foot in one tick.
    f.kick = this.playerClock && this.blocky && !dur && !this.trans
      ? sm(this.raceTime/.95) * this.armRun * sm((this.forward-.35)/.6) * sm((this.armPace-1.92)/1.03) : 0;
    f.down = false; f.s = 0; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.dur = dur; f.lift = lift; f.pitch0 = f.pitch; f.flight = 0; }

  private lastStep = 0;
  private playerClock?: import('../lot57/player').Player['previousStep'];
  private nextStepPose: 'walk'|'idle'|null = null;
  private forward = 1; private lateral = 0;
  private locomote(dt: number, g: THREE.Object3D, mid?: { x: number; y: number; z: number; heading: number }) {
    const tx = mid ? mid.x : g.position.x, ty = mid ? mid.y : g.position.y;
    const tz = mid ? mid.z : g.position.z, tyaw = mid ? mid.heading : g.rotation.y;
    const sitNow = this.anim === 'sit';
    if (sitNow || (!this.wasSit && !this.trans)) {
      this.booth = sitNow ? g.userData.booth : undefined;
      this.highSeat = sitNow && this.blocky && isStool(g.userData.seatKind);
      this.stepOver = sitNow && this.blocky && g.userData.seatKind === 'stepOver';
    }
    const fl = g.userData.floor as number | undefined;
    // (a first frame, or a step of a fifth of a second or more: a pose is being asked for, not a motion)
    if (!this.inited || dt >= 0.2) { this.snap(tx, ty, tz, tyaw); this.inited = true; this.blend = 1; }
    else if (dt > 0) {
      const jump = distance(tx - this.lx, tz - this.lz), jy = Math.abs(ty - this.ly);
      if (sitNow !== this.wasSit) {
        // onto a seat or off one: the caller has moved the body there in one frame; carry it instead
        const d = distance(this.vx - tx, this.vz - tz);
        if (d <= 3.2 && Math.abs(this.vy - ty) < 1.5) {
          this.ox = this.vx - tx; this.oy = this.vy - ty; this.oz = this.vz - tz; this.oyaw = wrap(this.vyaw - tyaw);
          this.seatStart = this.sitW;
          this.trans = sitNow ? 1 : 2; this.tT = 0;
          this.tD = sitNow ? clamp(0.95 + 0.55 * d, 1.0, 2.0) : clamp(0.85 + 0.5 * d, 0.9, 1.8);
          if (this.booth) this.tD = boothDuration(this.booth);
          else if (this.highSeat) this.tD = MOUNT_SECONDS;
          else if (this.stepOver) this.tD = BENCH_SECONDS;
          this.wasSit = sitNow;
          if (this.stepOver && this.modest) this.beside(sitNow, sitNow ? tyaw : tyaw + this.oyaw, tyaw);
          if (!sitNow && this.seatStart > .985) {
            // standing up: the feet go down where they hang, under the knees
            for (let i = 0; i < 2; i++) { const f = this.feet[i], c = Math.cos(this.vyaw), s = Math.sin(this.vyaw), w = this.homeX * (i ? -1 : 1), fw = this.blocky&&!this.booth&&!this.highSeat&&!this.stepOver ? this.L1+.112 : this.L1*.9; f.x = this.vx + c * w + s * fw; f.z = this.vz - s * w + c * fw; f.yaw = this.vyaw; f.down = true; f.h = 0; f.pitch = 0; }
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
      if (this.trans === 1) { kh = 1 - sm(u / SIT_MOVE); kyaw = 1 - sm(u / (SIT_MOVE * 0.85)); const x = (u - SIT_LOWER) / (1 - SIT_LOWER); kv = 1 - sm(x); this.sitW = mix(this.seatStart,1,sm(x)); }
      else { const x = u / STAND_RISE; kv = 1 - sm(x); this.sitW = this.seatStart*(1 - sm(x)); kh = 1 - sm((u - STAND_MOVE) / (1 - STAND_MOVE)); kyaw = kh; }
      if(this.blocky&&!this.booth&&!this.highSeat&&!this.stepOver) {
        // A regular seat is approached along its front. Stop in front
        // of the cushion and fold back onto it. Reversing this timing
        // puts the feet under the chest before stepping away.
        const face=sitNow?tyaw:tyaw+this.oyaw;
        const ahead=(sitNow?1:-1)*(this.ox*Math.sin(face)+this.oz*Math.cos(face));
        if(ahead>.24) {
          const edge=clamp((this.L1+.151)/ahead);
          const near=sitNow?1-sm(u/.46):sm((u-.48)/.52);
          const fold=sitNow?1-sm((u-.40)/.56):sm(u/.46);
          const fromSeat=(1-edge)*near+edge*fold;
          kh=sitNow?fromSeat:1-fromSeat;
        }
      }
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
    const dx = this.vx - pvx, dz = this.vz - pvz, dist = distance(dx, dz);
    const k = 1 - Math.exp(-dt / 0.09), cap = Math.min(1, (5 * dt) / Math.max(dist, 1e-9));
    this.velX += ((dx * cap) / dt - this.velX) * k; this.velZ += ((dz * cap) / dt - this.velZ) * k;
    const spd0 = this.spd; this.spd = distance(this.velX, this.velZ);
    this.accel += ((this.spd - spd0) / dt - this.accel) * (1 - Math.exp(-dt / 0.18));
    this.yawRate += (wrap(this.vyaw - pyaw) / dt - this.yawRate) * (1 - Math.exp(-dt / 0.1));
    const spd = this.spd, was = this.moving;
    // During a reversal the filtered velocity can cross zero while the
    // body still moves. Keep the free shoe on its travelling arc.
    const reversing = was && this.blocky && dist>.5*dt;
    this.moving = (spd > (was ? 0.1 : 0.22) || reversing) && this.sitW < 0.6;
    this.wg += ((this.moving ? Math.min(1, spd / 0.6) : 0) - this.wg) * (1 - Math.exp(-dt / 0.12));
    this.runW = sm((spd - 1.58) / 1.04);

    // ---- the gait for this speed: the share of a cycle a foot is down, the cycle's length, how far a stance travels
    const Lg = this.legL, sC = Math.min(spd, 3.6);
    let duty = mix(0.64 - 0.04 * Math.min(sC, 1.8), this.blocky ? 0.32 : 0.38, this.runW);
    let Tc = 2 / ((1.25 + 0.75 * sC - 0.055 * sC * sC) * Math.sqrt(0.58 / Lg));
    // (a blocky figure: a shorter stance, centred under the hip, so quicker steps and each leg about 25 degrees either
    // side of straight down; a realistic body keeps its long stride, landing ahead and pushing off well behind)
    // Shorter steps as travel moves across the body or behind the heel.
    if (this.blocky && spd > .001 && !this.trans) {
      const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw);
      this.forward = (this.velX * s + this.velZ * c) / spd;
      this.lateral = (this.velX * c - this.velZ * s) / spd;
    }
    // Give equal-height walkers distinct cadence without moving a support.
    const style = this.bearing;
    const care = .045*this.load + .035*Math.abs(this.passing);
    const breathe = Math.sin(this.t*(.87+.03*this.ph[2])+this.ph[8])*.016;
    const rhythm = (this.ph[0]/Math.PI - 1)*.042 + (style.period-1-care+breathe)*(1-this.runW);
    Tc *= 1 + rhythm;
    const stride = (1 + rhythm) * (1 - 0.54 * this.lateral ** 2 - 0.22 * Math.max(0, -this.forward));
    const maxLen = (this.blocky ? mix(0.92, 0.9, this.runW) : mix(1.08, 1.25, this.runW)) * Lg * stride;
    if (spd * duty * Tc > maxLen) Tc = maxLen / (spd * duty);
    // Settle into about 3.2 steps/s on a straight after the first
    // two strides. Keep the same time on the floor and let the
    // recovery travel further. Tight turns still get short steps.
    if (this.playerClock && this.blocky && this.runW > 0) {
      const settle = sm((this.raceTime-.56)/.53) * this.runW * sm((this.forward-.72)/.27);
      const next = mix(Tc, .624 + .18*(Tc-.54), settle);
      duty *= Tc/next;
      Tc = next;
    }
    // On a tight walking turn the inside leg can pull the pelvis down in a single frame.
    // Place the shoe closer to the hip and let the planted foot step off sooner, at the same walking speed.
    const turn = this.blocky ? sm((Math.abs(this.yawRate) - 0.5) / 2.5) * (1 - this.runW) : 0;
    const stanceLen = (1 - 0.3 * turn) * spd * duty * Tc;
    const lead = this.blocky ? 0.5 * stanceLen : Math.min(0.5 * stanceLen, mix(0.46, 0.4, this.runW) * Lg);
    this.duty = duty; this.Tc = Tc; this.stanceLen = stanceLen; this.lead = lead;
    const vhx = spd > 1e-4 ? this.velX / spd : Math.sin(this.vyaw), vhz = spd > 1e-4 ? this.velZ / spd : Math.cos(this.vyaw);
    const F = this.feet;
    if (this.moving && !was) {
      // setting off: the foot further back steps first
      const b0 = (F[0].x - this.vx) * vhx + (F[0].z - this.vz) * vhz, b1 = (F[1].x - this.vx) * vhx + (F[1].z - this.vz) * vhz;
      const leftFirst = Math.abs(this.lateral) > .45 ? this.lateral > 0 : Math.abs(b0-b1)<.001 ? this.ph[2] > Math.PI : b0 < b1;
      this.phase = leftFirst ? duty : (duty + 0.5) % 1;
      for (const f of F) if (!f.down) f.dur = 0;
    }
    if (this.moving) this.phase = (this.phase + Math.min(1.3*dt, dist/Math.max(spd,.2)) / Tc) % 1;
    const liftMax = mix((.022 + .020*Math.min(spd,1.6)) * (1-.55*this.lateral**2) * style.lift,
      this.blocky ? .085 : .13, this.runW);
    if (this.moving) {
      // a planted foot the body has left behind or beside it (a sharp corner): it steps now, if the other can stand
      for (let i = 0; i < 2; i++) {
        const f = F[i], o = F[1 - i], hm = this.home(i, _v);
        // A launching runner can push off before the other foot comes
        // down. Waiting for walking support overextends the rear knee.
        const launch = spd > 1.45 && this.accel > 2;
        if (!f.down) continue;
        const ex = f.x - hm.x, ez = f.z - hm.z, along = ex * vhx + ez * vhz, side = Math.abs(ex * vhz - ez * vhx);
        // A reversal can leave the other shoe barely into its swing
        // while this support runs out of reach. A runner can take off
        // here. Waiting for the opposite shoe collapses the hips.
        const waiting = !o.down && o.s <= (launch ? .48 : .64);
        // On the pivot compare with this tick's travel. The smoothed
        // speed can still point the other way for several ticks.
        const pivot = Math.abs(this.yawRate)>2.5 && ex*dx+ez*dz < -.35*Lg*dist;
        const late = waiting && this.blocky && ((this.runW>.2 && along < -.50*Lg) || pivot);
        if (waiting && !late) continue;
        // (a blocky figure's foot steps sooner when the body turns off it: 0.3 leg lengths aside put a foot under the
        // other hip on a corner, the square legs crossed)
        // Let the cycle carry its fractional frame through an ordinary
        // straight, reserving early release for acceleration and corners.
        const early = this.blocky && (Math.abs(this.accel)>.35 || turn>.03 || this.forward<.9);
        if (late || -along > stanceLen - lead + (early ? (launch ? -.035 : .025) : .16)*Lg || side > (this.blocky ? 0.14 : 0.3) * Lg || along > lead + 0.3 * Lg) { this.phase = (duty + 1 - 0.5 * i) % 1; break; }
      }
    }
    for (let i = 0; i < 2; i++) {
      const f = F[i], hm = this.home(i, _v), wasUp = !f.down;
      const oldX = f.x, oldZ = f.z, oldYaw = f.yaw;
      const terrain = this.playerClock && this.footHeight && this.blocky;
      // A planted shoe stays in world space. Make room in the free
      // leg's path. Never pull the support along with the turning pelvis.
      if (this.moving) {
        const ph = (this.phase + 0.5 * i) % 1, stance = ph+1e-7 < duty;
        // A long-legged runner can land a fraction before the phase
        // wraps. Do not immediately lift the same leg for a second time.
        if (f.down && !stance && (ph < duty+.55*(1-duty) || f.err > .7*Lg)) {
          this.liftOff(f, 0, liftMax);
        }
        if (!f.down) {
          if (f.dur > 0) { f.dur = 0; }
          // The phase clock may stall or jump when decelerating or
          // replanning around another walker. A free foot keeps travelling.
          const duration = (1-duty)*Tc;
          // As support shortens, do not suddenly project a new footfall a
          // half step ahead of the already travelling shoe. Keep its time
          // estimate continuous while still tracking the actual body speed.
          if (!f.flight || (spd < 1.5 && this.accel >= 0)) f.flight = duration;
          else f.flight += clamp(duration-f.flight,-.4*dt,.4*dt);
          const pace = sm((spd-1.4)/1.2);
          const shortest = .19+.07*pace;
          const u = stance ? 1 : (ph-duty)/(1-duty);
          const lo = f.s + dt/Math.max(shortest,Math.min(.38+.14*this.runW,duration*1.25));
          const hi = f.s + dt/Math.max(shortest,duration*.93);
          f.s = Math.min(1,Math.max(lo,Math.min(u,hi)));
          // (a blocky figure's swing is closer to even over the ground: eased in fully, its foot hung back behind the
          // body for the first third of a long jogging swing while the body ran on)
          const rem = (1 - f.s) * f.flight, e = this.blocky ? mix(f.s, sm(f.s), .62-.27*pace) : sm(f.s);
          // Absorb part of the ground travel since crossing the
          // calculated touch-down, instead of bracing a full frame late.
          const plant = f.s>=1 && stance ? .4*Math.min(dt,ph*Tc)*spd*pace : 0;
          const reach = Math.max(0, spd*rem + lead - plant + clamp(this.accel*.012, -.045, .025)*(1-this.runW));
          const Lx = hm.x + vhx*reach, Lz = hm.z + vhz*reach;
          // The runner reaches a little farther as speed builds. Start the
          // lift while the free foot is still behind, before the toe meets
          // the riser. Only the shoe changes timing, never the controller.
          let progress = e;
          if (terrain) {
            // The landing estimate settles earlier at cruising speed.
            // End the lookahead before the final approach so a toe
            // landing just short of the step can come down smoothly.
            const ahead = .18*this.runW*(1-f.s)*(1-f.kick*sm((f.s-.36)/.30));
            f.toLevel = this.supportAt(Lx+vhx*ahead,Lz+vhz*ahead,this.vyaw);
            // A full running stride can gain more than 9 cm on a gentle
            // hill. Only time a kerb lift for an abrupt change of level.
            if (Math.abs(f.toLevel-f.fromLevel) > RISER) {
              const mid = this.supportAt((f.fx+Lx+vhx*ahead)*.5,(f.fz+Lz+vhz*ahead)*.5,this.vyaw);
              if (Math.abs(mid-f.fromLevel) > .005 && Math.abs(mid-f.toLevel) > .005) f.toLevel = f.fromLevel;
            }
            if (f.s < .13 && Math.abs(f.toLevel-f.fromLevel) > RISER) f.stepDir = Math.sign(f.toLevel-f.fromLevel);
            if (f.stepDir > 0) {
              // At full stride a walking delay leaves the trailing foot
              // beyond leg reach. Start forward sooner, easing through
              // the first few ticks as the toe clears the riser.
              // A walking toe can wait for clearance. Ease its entire
              // remaining path to avoid catching up in a single tick.
              const walk = sm((f.s-.31)/.69);
              const run = .225+.105*sm((f.s-.17)/.12)+.67*sm((f.s-.12)/.50);
              progress = mix(walk,e*run,f.kick);
            }
            else if (f.stepDir < 0) progress += mix(.125,.03,f.kick)*(1-e)*sm(f.s/.55);
          }
          f.x = f.fx + (Lx - f.fx) * progress; f.z = f.fz + (Lz - f.fz) * progress;
          f.yaw = f.fyaw + wrap(this.vyaw - f.fyaw) * e;
          // Zero vertical speed at takeoff and landing. On a block
          // knee even a centimeter of instantaneous lift reads as a kick.
          const rise = Math.sin(Math.PI * f.s);
          // The heel rolls up first. Bring the toe through a little
          // later so toe-off does not jerk the knee into deep flexion.
          f.h = f.lift * rise * rise * (.79+.21*sm(f.s/.5));
          f.pitch = mix(f.pitch0, -(this.forward<0 ? this.forward*.45 : this.forward) * (this.blocky ? 6 : 16) * DEG * (1 - this.runW) * Math.min(1, spd / 1.0), sm(f.s * 1.15));
          if (f.s >= 1) { f.down = true; f.h = 0; f.x = Lx; f.z = Lz; f.yaw = this.vyaw; }
        }
      } else if (!f.down) {
        // a step in the air when the body stopped, or a standing step: it comes down by its hip
        if (f.dur <= 0) f.dur = (0.1 + 0.2 * (1 - f.s)) / Math.max(0.15, 1 - f.s);
        f.s = Math.min(1, f.s + dt / f.dur);
        const e = sm(f.s);
        if (terrain) f.toLevel = this.supportAt(hm.x,hm.z,this.vyaw);
        f.x = f.fx + (hm.x - f.fx) * e; f.z = f.fz + (hm.z - f.fz) * e; f.yaw = f.fyaw + wrap(this.vyaw - f.fyaw) * e;
        f.h = f.lift * Math.sin(Math.PI * f.s)**2; f.pitch = f.pitch0 * (1 - e);
        if (f.s >= 0.995) { f.down = true; f.h = 0; f.pitch = 0; f.x = hm.x; f.z = hm.z; f.yaw = this.vyaw; }
      }
      if (this.moving && this.blocky && (!f.down || wasUp)) {
        // (a blocky figure on a corner) a swinging foot, and where it comes down, come no more than 5 cm in from under
        // its hip: its path from where it lifted to where it lands cut under the other hip while the body turned
        const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw), lat = ((f.x - hm.x) * c - (f.z - hm.z) * s) * (i ? 1 : -1), over = lat - 0.05;
        if (over > 0) { const k = over * (i ? 1 : -1) * sm(f.s/.45); f.x -= c * k; f.z += s * k; }
      }
      if (terrain && (wasUp || !f.down || !Number.isFinite(f.support))) {
        const level = this.supportAt(f.x,f.z,f.yaw,f);
        // Wait for clearance before crossing. If only the very end of a
        // stride would miss the ledge, finish on it and step down next.
        const blocked = level > f.clearanceY+.035 && level > f.fromLevel+RISER;
        const late = level < f.fromLevel-RISER && f.s > .70 &&
          f.clearanceY > level+.04 && f.support > level+RISER;
        if (blocked || late) {
          f.x = oldX; f.z = oldZ; f.yaw = oldYaw;
          f.support = this.supportAt(f.x,f.z,f.yaw,f);
        } else f.support = level;
      }
      f.err = distance(f.x - hm.x, f.z - hm.z) + 0.2 * Math.abs(wrap(f.yaw - this.vyaw));
    }
    // standing: a foot out of place steps home, one at a time, the worse one first
    if (!this.moving && F[0].down && F[1].down && this.sitW < 0.5) {
      const i = F[0].err >= F[1].err ? 0 : 1, f = F[i];
      if (f.err > 0.07) this.liftOff(f, clamp(.26 + .20 * f.err, .26, .36), clamp(0.025 + 0.12 * f.err, 0.03, 0.07));
    }
  }

  /** advance and write the pose into the bones; returns the head's aim (yaw, pitch) for the eyes */
  update(dt: number, bones: THREE.Bone[], rest: THREE.Vector3[], headWorld: (out: THREE.Vector3) => THREE.Vector3, group: THREE.Object3D) {
    // The player controller publishes one position per 60 Hz tick. A
    // high-refresh display can show a tick twice, while a 30 Hz display
    // receives two different positions per draw. Process each position's
    // dynamics once and copy to the visible skeleton only on the last.
    const prev = group.userData.previousStep, repeated = prev===this.playerClock;
    this.playerClock = prev;
    if (prev) {
      const count = prev.tick-this.lastStep;
      this.lastStep = prev.tick;
      // A paused redraw is also a duplicate tick. Re-solving the knees
      // against the same contact moved the hips up to 23 mm on resume.
      if (this.inited && (dt > 0 || (!count && dt === 0)) && dt < .085 && !this.wasSit && !this.trans &&
          (this.anim==='walk' || this.anim==='idle' || this.anim==='turn')) {
        if (!count && dt < 1/60) {
          // The first draw can precede even the first simulation tick.
          if (!repeated) {
            // A freshly attached avatar was built on a flat floor. On a
            // grade, resolve its standing pose once before caching tick 0.
            const ground = group.userData.footHeight;
            if (!prev.tick && this.blocky && ground) {
              const {x,y,z} = group.position, d = this.ballFwd;
              if (Math.abs(ground(x,z+d)-ground(x,z-d)) > .001 ||
                  Math.abs(ground(x+d,z)-ground(x-d,z)) > .001) {
                this.snap(x,y,z,group.rotation.y);
                return this.advance(0,bones,rest,headWorld,group);
              }
            }
            saveDraw(bones,prev.drawn);
            return this.gaze;
          }
          // The venue blends in pickups after this call. Start a duplicate
          // draw from the same pose so a half-raised cup stays half-raised.
          const drawn = prev.drawn;
          bones[0].position.fromArray(drawn);
          for (let i=0,j=3; i<BONES.length; i++,j+=4) {
            const q=bones[i].quaternion;
            if (q.x!==drawn[j] || q.y!==drawn[j+1] || q.z!==drawn[j+2] || q.w!==drawn[j+3])
              q.fromArray(drawn,j);
          }
          return this.gaze;
        }
        if (count>0 && count<=4) {
          const final=this.nextStepPose;
          for (let left=count-1;left>0;left--) {
            const sample=left===1 ? prev : prev.recent[(prev.tick-left+1)&1];
            if (final) this.play(sample.walking?'walk':'idle');
            this.advance(1/60,bones,rest,headWorld,group,sample);
          }
          this.nextStepPose=final;
          dt = 1/60;
        }
      }
    }
    if (this.nextStepPose) this.play(this.nextStepPose);
    return this.advance(dt,bones,rest,headWorld,group);
  }

  private advance(dt: number, bones: THREE.Bone[], rest: THREE.Vector3[],
    headWorld: (out: THREE.Vector3) => THREE.Vector3, group: THREE.Object3D,
    mid?: { x: number; y: number; z: number; heading: number }) {
    this.t += dt; this.dt = dt;
    this.footHeight = group.userData.footHeight;
    this.trained = !!group.userData.trained;
    this.party = !!group.userData.party;
    const hints = group.userData;
    if (!this.inited) {
      this.bearing = strideStyle(hints.blocky || hints.guest, this.styleSeed);
      this.drawnBones = bones; this.rests = rest;
      presenters.set(group,this);
    }
    const grip = bones[B.handR].userData.holds;
    const load = hints.carrying || (grip && grip.left > 0 && grip.as);
    this.load += ((load ? 1 : 0) - this.load)*this.ease(.16);
    this.screen += ((load === 'phone' ? 1 : 0) - this.screen)*this.ease(.18);
    this.passing += ((hints.passing ?? 0)-this.passing)*this.ease(.15);
    this.restSlot = group.userData.restSlot ?? -1;
    this.restClock = this.restSlot < 0 ? this.t : group.userData.restTime ?? this.t;
    const step = this.legTime > 0 && this.legTime < dt ? dt - this.legTime : dt;
    this.legTime = 0;
    this.locomote(step,group,mid);
    this.blend = Math.min(1, this.blend + dt / 0.35);
    const w = this.blend * this.blend * (3 - 2 * this.blend);
    this.pose(this.anim, this.a);
    if (w < 1 || this.trans) {
      if (!this.holdBlend) this.pose(this.prev, this.b);
      // (a sit and a stand blend with the body's own lowering and rising, not the 0.35 s)
      const sitBlend = this.anim === 'sit' || this.prev === 'sit', sit = this.booth ? sm(this.sitW / 0.74) : this.sitW;
      const mount = (this.highSeat || this.stepOver) && this.trans ? sm((this.trans === 1 ? this.tT : this.tD - this.tT) / (0.12 * this.tD)) : sit;
      const ws = this.displayed = this.holdBlend ? w :
        sitBlend ? (this.anim === 'sit' ? mount : 1 - mount) : w;
      for (let i = 0; i < BONES.length; i++) this.cur.q[i].copy(this.b.q[i]).slerp(this.a.q[i], ws);
      this.cur.root.copy(this.b.root).lerp(this.a.root, ws);
      if (sitBlend && !this.holdBlend) this.blend = this.trans ? Math.min(this.blend, 0.99) : 1;
    } else {
      this.displayed = 1;
      for (let i = 0; i < BONES.length; i++) this.cur.q[i].copy(this.a.q[i]);
      this.cur.root.copy(this.a.root);
    }
    const voice = this.voice;
    if (voice && (voice.active || voice.lean || voice.nod || voice.lift || voice.glance)) {
      const tilt = voice.glance, interest = voice.lean;
      this.rotPost(B.neck, Y, 8*DEG*tilt);
      this.rotPost(B.head, Y, 5*DEG*tilt);
      this.rotPost(B.head, Z, 3.4*DEG*tilt);
      this.rotPost(B.neck, X, -2.8*DEG*voice.lift);
      this.rotPost(B.head, X, (6.4*voice.nod-1.8*voice.lift)*DEG);
      this.rotPost(B.chest, X, 2.5*DEG*interest);
      // The fingers settle after the wrist. The arm should never wait
      // over the speaker's waist until the rest of the line is over.
      const beat = voice.stroke-voice.release;
      if (Math.abs(beat)>.002 && !this.load && this.wg<.01) {
        this.rotPost(B.handL,X,-8*DEG*beat);
        this.rotPost(B.handR,Z,-9*DEG*beat);
        this.rotPost(B.fingL,this.armFlexL,-10*DEG*voice.release);
        this.rotPost(B.fingR,this.armFlexR,-9*DEG*voice.release);
      }
    }
    const age = this.t-this.moodAt;
    if (this.mood && age<2.55 && this.wg<.95 && !this.trans) {
      const u=DEG*sm(age/.31)*sm((2.55-age)/.8)*(1-this.wg);
      let chin=0, cant=0, ribs=0, shoulders=0, turn=0;
      switch(this.mood) {
        case 'happy':case 'smile': chin=-2; ribs=-1; shoulders=1.7;break;
        case 'proud': chin=-5; ribs=-3.8; shoulders=2.5;break;
        case 'annoyed': chin=4; ribs=-2.8; turn=-9;break;
        case 'doubt': cant=7; turn=5; ribs=-2;break;
        case 'playful':case 'flirty': cant=-6; turn=-5; shoulders=2;break;
        case 'bored': chin=5; ribs=3.8; shoulders=-3;turn=11;break;
        case 'shocked':case 'surprised': chin=-5; ribs=-6; shoulders=5;break;
        case 'scared': chin=4; ribs=6; shoulders=8; cant=-3;break;
      }
      this.rotPost(B.spine,X,ribs*u);
      this.rotPost(B.head,Y,turn*u);
      this.rotPost(B.neck,X,chin*u);
      this.rotPost(B.head,Z,cant*u);
      this.rotPost(B.clavL,Z,shoulders*u);
      this.rotPost(B.clavR,Z,-shoulders*u);
    }
    this.recover();
    this.gaitPose();
    if(this.trans || this.seatLook+this.seatReach+this.seatLead>.0001)this.seatTransfer();
    // aim the head and neck at the target (in the drawn body's frame); with no target the head leads a turn
    const dyaw = wrap(this.vyaw - (mid ? mid.heading : group.rotation.y));
    let ty = 0, tp = 0;
    if (this.lookTarget) {
      const hp = headWorld(_p);
      const d = _v.copy(this.lookTarget).sub(hp);
      group.getWorldQuaternion(_inv).invert();
      d.applyQuaternion(_inv);
      ty = clamp(wrap(Math.atan2(d.x, d.z) - dyaw), -75 * DEG, 75 * DEG);
      tp = clamp(Math.atan2(d.y, distance(d.x, d.z)), -35 * DEG, 30 * DEG);
    } else if (this.sitW < 0.5) ty = clamp(-dyaw * 0.9 + this.yawRate * 0.14, -42 * DEG, 42 * DEG);
    const k = 1 - Math.exp(-dt * (this.lookTarget ? 6 : 11));
    this.yaw += (ty - this.yaw) * k; this.pitch += (tp - this.pitch) * k;
    this.rotPost(B.chest, Y, this.lookTarget ? 0 : this.yaw * 0.2);
    this.rotPost(B.neck, Y, this.yaw * 0.35); this.rotPost(B.head, Y, this.yaw * (this.lookTarget ? 0.6 : 0.45));
    this.rotPost(B.neck, X, -this.pitch * 0.3); this.rotPost(B.head, X, -this.pitch * 0.6);
    this.basis.copy(this.cur.root);
    this.dt = step;
    this.legs(rest);
    if (mid) { this.signalLag += dt; return this.gaze; }
    // A quaternion write also reconstructs the Euler angles. Leave
    // untouched channels alone, including the inactive finger joints.
    for (let i = 0; i < BONES.length; i++) {
      const q = bones[i].quaternion;
      if (!q.equals(this.cur.q[i])) q.copy(this.cur.q[i]);
    }
    this.place(bones,rest,group,dyaw);
    if (this.winded > .01 && !this.sitW && !this.trans) this.hips(bones);
    if (this.signals.name) this.signals.step(bones,dt+this.signalLag,(this.moving&&!hints.witness)||!!this.trans);
    this.signals.rain(bones,dt+this.signalLag,!!hints.raining&&!this.sitW&&!this.trans);
    this.signalLag=0;
    if (this.playerClock) saveDraw(bones,this.playerClock.drawn);
    this.gaze.yaw = ty - this.yaw * .95; this.gaze.pitch = tp - this.pitch * .9;
    return this.gaze;
  }

  /** On a frame between two sparse crowd poses only the relative position
   * of the hips and shoes needs updating. Keep the upper body, clothing,
   * expression and gestures on their own clock. */
  carryStep(group: THREE.Object3D,dt: number) {
    const bones = this.drawnBones, rest = this.rests;
    if (!bones || !rest || !(dt > 0 && dt < .10) || this.trans || this.sitW) return;
    const settling = this.moving || this.wg > .01 || !this.feet[0].down || !this.feet[1].down;
    if (this.anim !== 'walk' && !(settling && this.anim === 'idle')) return;
    this.dt = dt;
    this.legTime += dt;
    this.locomote(dt,group);
    this.cur.root.copy(this.basis);
    this.legs(rest);
    if (!bones[0].quaternion.equals(this.cur.q[0])) bones[0].quaternion.copy(this.cur.q[0]);
    for (let i=0;i<LEG_BONES.length;i++) {
      const b = LEG_BONES[i];
      const q=bones[b].quaternion;
      if(!q.equals(this.cur.q[b]))q.copy(this.cur.q[b]);
    }
    this.place(bones,rest,group,wrap(this.vyaw-group.rotation.y));
  }

  private place(bones: THREE.Bone[],rest: THREE.Vector3[],group: THREE.Object3D,dyaw: number) {
    // the drawn body's place, as an offset on the root bone (zero unless a sit, a stand or a turn is in progress)
    const gy = group.rotation.y, c = Math.cos(gy), s = Math.sin(gy), ex = this.vx - group.position.x, ez = this.vz - group.position.z;
    const cd = Math.cos(dyaw), sd = Math.sin(dyaw), r = this.cur.root;
    bones[0].position.set(rest[0].x + (c * ex - s * ez) + cd * r.x + sd * r.z, rest[0].y + (this.vy - group.position.y) + r.y, rest[0].z + (s * ex + c * ez) - sd * r.x + cd * r.z);
    if (Math.abs(dyaw) > 1e-5) bones[0].quaternion.premultiply(_q.setFromAxisAngle(Y, dyaw));
  }

  private rotPost(i: number, ax: THREE.Vector3, ang: number) {
    if (Math.abs(ang) < 1e-5) return;
    _q.setFromAxisAngle(ax, ang); this.cur.q[i].multiply(_q);
  }

  // Effort builds with actual travel, not with a held button. Keep the
  // player responsive during the exhale. A new step or gesture releases it.
  private recover() {
    const running = this.runW > .15;
    this.raceTime = running ? this.raceTime+this.dt : 0;
    this.effort += (this.runW-this.effort)*this.ease(running ? 4.3 : 5.2);
    if (this.effort < .025 && this.winded < .002) return;
    const free = this.anim==='idle' && !this.trans && !this.sitW && !this.load;
    const rest = free ? sm((this.effort-.26)/.59)*sm(1-this.wg) : 0;
    this.winded += (rest-this.winded)*this.ease(free ? .42 : .115);
    const w = this.winded;
    if (w < .001) return;
    const breath = Math.sin(this.t*4.35+this.ph[6]);
    this.rotPost(B.spine,X,DEG*w*4.3);
    this.rotPost(B.chest,X,DEG*w*(2.5-2.3*breath));
    this.rotPost(B.head,X,DEG*w*(-3+.62*breath));
    this.rotPost(B.clavL,Z,DEG*w*(2.4+1.5*breath));
    this.rotPost(B.clavR,Z,-DEG*w*(2.7+1.3*breath));
    this.rotPost(B.armL,X, DEG*w*21);
    this.rotPost(B.armR,X, DEG*w*23);
    this.rotPost(B.armL,Z, DEG*w*18);
    this.rotPost(B.armR,Z,-DEG*w*17);
    this.rotPost(B.foreL,Y, DEG*w*34);
    this.rotPost(B.foreR,Y,-DEG*w*36);
    this.rotPost(B.foreL,this.armFlexL,-DEG*w*57);
    this.rotPost(B.foreR,this.armFlexR,-DEG*w*59);
  }

  // Have the heel of each palm find the side of the belt after a
  // sustained run. Reuse the glass solver and the body's measured width.
  private hips(bones: THREE.Bone[]) {
    const d = this.rig.dims;
    const weight = sm((this.winded-.01)/.64);
    // The short block arms cannot put a wrist at the hip joint. At
    // their waist the hand hangs down to the belt. Chad reaches lower.
    const at = this.stance ? .066 : .228;
    const hips = bones[B.hips];
    hips.updateWorldMatrix(true, false);
    for (let i = 0; i < 2; i++) {
      const hand = bones[i ? B.handR : B.handL];
      const arm = bones[i ? B.armR : B.armL], fore = bones[i ? B.foreR : B.foreL];
      _p.set((i ? -1 : 1)*(d.hipHalf+.058*this.rig.s), at*this.rig.s, -.014*this.rig.s);
      _p.applyMatrix4(hips.matrixWorld);
      hand.getWorldPosition(_v).lerp(_p,weight);
      bring(arm,fore,hand,_v);
    }
  }

  /** The eyes find the seat first. Fold over the supporting foot, then
   * let the head settle behind the ribs. On rising move the chest over
   * the feet before the hips leave the seat. Keep both hands off a glass. */
  private seatLook=0; private seatReach=0; private seatLead=0; private seatSide=0;
  private seatTransfer() {
    const down=this.trans===1, u=this.trans?clamp(this.tT/this.tD):1, limited=this.booth||this.highSeat||this.stepOver;
    const glance=down ? sm(u/.16)*sm((.60-u)/.27) : sm(u/.13)*sm((.58-u)/.31);
    const brace=down ? sm((u-.16)/.31)*sm((.95-u)/.35) : sm(u/.21)*sm((.72-u)/.35);
    const bend=down ? sm((u-.23)/.37)*sm((.98-u)/.23) : sm(u/.19)*sm((.63-u)/.36);
    const side=this.highSeat?this.mountSide:this.ph[3]>Math.PI?1:-1;
    const k=this.ease(.054);
    const look=this.seatLook+=(glance-this.seatLook)*k;
    const grasp=this.seatReach+=(brace-this.seatReach)*k;
    const lead=this.seatLead+=(bend-this.seatLead)*k;
    const arm=this.seatSide+=((down?brace:-brace)-this.seatSide)*k;
    if(!this.lookTarget) {
      this.rotPost(B.head,Y,side*13*DEG*look);
      this.rotPost(B.neck,X,9*DEG*look);
    }
    this.rotPost(B.chest,Y,side*3.5*DEG*look);
    this.rotPost(B.spine,X,(limited?2:down?5:8)*DEG*lead);
    this.rotPost(B.head,X,-2*DEG*grasp);
    if(this.load>.01)return;
    this.rotPost(B.clavL,Z,-2*DEG*grasp);
    this.rotPost(B.clavR,Z,3*DEG*grasp);
    if(limited)return;
    this.rotPost(B.armL,X,8*DEG*arm);
    this.rotPost(B.armR,X,(-9*grasp-3*arm)*DEG);
    this.rotPost(B.foreL,this.armFlexL,-9*DEG*lead);
    this.rotPost(B.handR,X,8*DEG*lead);
  }

  /** what walking and running add above the legs: the pelvis's turn and tilt, the lean, the arms' swing */
  private gaitPose() {
    const g = this.wg * (1 - this.sitW); if (g < 1e-3 && Math.abs(this.swing) < 1e-3 && this.armRun < 1e-3) return;
    // A hard release can cross the entire jog band in two ticks. Feet
    // must respond now. Carry the last arm stroke through the stop, with a
    // quicker pickup on launch. Keep both on the same underlying stride.
    const response = this.ease(this.runW > this.armRun ? .066 : .092);
    this.armRun += (this.runW - this.armRun) * response;
    this.armPace += (this.spd - this.armPace) * response;
    const run = this.armRun, F = this.feet, c = Math.cos(this.vyaw), s = Math.sin(this.vyaw);
    // how far each foot is ahead of the body, along the body's facing
    const zL = (F[0].x - this.vx) * s + (F[0].z - this.vz) * c, zR = (F[1].x - this.vx) * s + (F[1].z - this.vz) * c;
    const want = clamp((zR - zL) / (2 * Math.max(this.lead, 0.12)), -1, 1) * g;
    this.swing += (want - this.swing) * this.ease(.031);
    const sw = this.swing, style = this.bearing, walk = g*(1-run);
    const carry = this.load*walk, near = this.passing*walk;
    const read = this.lookTarget ? 0 : this.screen*walk;
    // The forward swing disappears when travelling sideways. Let the
    // forearms balance over the loaded knee as the trailing foot closes.
    const side = Math.abs(this.lateral)*walk;
    if (side > .001) {
      const shift = clamp((F[0].h-F[1].h)/.024,-1,1);
      this.rotPost(B.armL,Z, DEG*side*(5.2+4.3*shift));
      this.rotPost(B.armR,Z,-DEG*side*(5.7-4.1*shift));
      this.rotPost(B.foreL,this.armFlexL,-DEG*side*(8+3*shift));
      this.rotPost(B.foreR,this.armFlexR,-DEG*side*(9-4*shift));
      this.rotPost(B.chest,Z, DEG*1.7*side*shift);
      this.rotPost(B.neck,Z,-DEG*1.2*side*shift);
      if (!this.lookTarget) this.rotPost(B.head,Y,DEG*11*side*this.lateral);
    }
    this.rotPost(B.chest, X, style.chest*DEG*walk);
    this.rotPost(B.head, X, DEG*(style.chin*walk + walks.reading.chin*read));
    this.rotPost(B.chest, Y, -13*DEG*near);
    if (!this.lookTarget) this.rotPost(B.neck,Y, 22*DEG*near);
    this.rotPost(B.armR,Z, 1.6*DEG*Math.max(0,-near));
    this.rotPost(B.armL,Z,-1.6*DEG*Math.max(0,near));
    const spdK = Math.min(1, this.armPace / 1.3);
    // Short easy jog, compact running drive, then a longer sprint reach.
    // Pace follows actual speed. No change to the movement controller.
    const drive = sm((this.armPace-2.25)/.83);
    const sprint = sm((this.armPace-3.12)/1.18);
    const express = this.blocky && this.playerClock ? run*drive : 0;
    // A relaxed walking stroke. Follow the measured foot swing, with the
    // elbows leading the wrists and a smaller response at the neck. Fade
    // out before the full running stroke or a lateral/backward step.
    const amble = this.blocky && this.playerClock
      ? walk*sm((this.armPace-.42)/.85)*(1-sm((this.armPace-1.44)/.62))*sm((this.forward-.35)/.58)
      : 0;
    const start = run*sm(this.raceTime/.14)*(1-sm((this.raceTime-.38)/.65));
    const brake = g*sm((-this.accel-1.45)/5)*sm((this.spd-1.0)/.85);
    const loose = this.party ? 1 : this.trained ? 0 : .4;
    const punch = start*5.2 + run*(drive*3.6+sprint*4.8-3.2) - 6.8*brake;
    this.rotPost(B.chest,X,-2*DEG*run);
    this.rotPost(B.neck,X,-1.5*DEG*run);
    this.rotPost(B.spine,X,DEG*run*(2.9+1.5*drive-.9*sw*sw));
    this.rotPost(B.neck,X,-DEG*run*2.4);
    this.rotPost(B.chest,Y,-DEG*(1.6+1.5*loose)*run*sw);
    this.rotPost(B.chest,Z,DEG*(run*loose*2.1 + express*2.7 + 2.55*amble)*sw);
    // the pelvis turns with the leading leg and the chest against it; the swinging side's hip drops a little (not a
    // blocky figure's: its hips and chest are two blocks, and turned against each other they read as a twisted waist)
    if (this.blocky && !this.modest) {
      const drop = clamp((F[1].h-F[0].h)/.06,-1,1)*g;
      this.rotPost(B.hips,Y,2.6*DEG*sw);
      this.rotPost(B.spine,Y,-2.2*DEG*sw);
      this.rotPost(B.chest,Y,-3.3*DEG*sw);
      this.rotPost(B.neck,Y,2.0*DEG*sw);
      this.rotPost(B.hips,Z,1.25*DEG*drop*style.roll);
      this.rotPost(B.spine,Z,-.95*DEG*drop);
      // Lean through a steering arc from the spine. Let the head
      // follow part of it without moving the first-person camera.
      const limit = .085 + .074*express;
      this.bank += (clamp(-this.yawRate*this.spd*(.025+.015*express),-limit,limit)-this.bank)*this.ease(.14);
      this.rotPost(B.spine,Z,this.bank*g);
      this.rotPost(B.neck,Z,-(.72-.16*express)*this.bank*g - DEG*(1.5*express + 1.75*amble)*sw);
    } else if (!this.blocky) {
      this.rotPost(B.hips, Y, (6 + 3 * run) * DEG * sw); this.rotPost(B.chest, Y, -(9 + 5 * run) * DEG * sw);
      this.rotPost(B.hips, Z, 2.2 * DEG * clamp((F[1].h - F[0].h) / 0.06, -1, 1) * g);
    }
    // the lean: into the speed, and into a start or out of a stop
    const tilt = (g * (1.2 + 1.5 * Math.min(this.spd, 1.6)) + punch + run * 7.5 + clamp(this.accel * 1.6, -5, 7) * Math.min(1, this.wg * 2)) * DEG;
    const lean = this.forward * tilt;
    if (this.lateral) this.rotPost(B.spine, Z, -this.lateral * tilt * 0.55);
    this.rotPost(B.spine, X, lean * 0.6); this.rotPost(B.chest, X, lean * 0.4); this.rotPost(B.neck, X, -lean * 0.35); this.rotPost(B.head, X, -lean * 0.3);
    // the arms swing against the legs from the shoulder, the elbow bending on the way forward; running, they are
    // bent and drive
    // Carry the front wrist to collar height and let the rear hand
    // fall past the waist. Keep a visible space at the elbows.
    const reach = 36 + 6*drive + 5*sprint + 2.4*start + 6*express;
    const elbow = 62 + 6*drive + 4*sprint + 13*express;
    const amp = mix((29 + 3.2*amble) * style.swing * Math.pow(spdK, 0.7), reach, run) * DEG, post = 1 - 0.4 * this.body.posture;
    this.followSwing += (sw-this.followSwing)*this.ease(.065);
    const lag = this.followSwing, bend = DEG*(style.elbow*walk + amble*(3.5+2.5*(1-sw*sw)));
    const asym = (this.ph[7]/Math.PI-1)*.07;
    // Lead the wrist by a fraction of the stroke, then soften the two
    // extremes. This broadens the silhouette without keying the arm to a
    // phase that can jump when a turning shoe has to step off early.
    const stroke = sw + (sw-lag)*.15;
    // A short runner's rear heel folds away in flight. Keep the sprint
    // stroke broad through that interval on a straight at constant speed.
    const flight = sprint*sm((this.forward-.9)*10)*(1-sm(Math.abs(this.accel)/.8));
    const pump = mix(stroke*(1.2-.2*stroke*stroke), -Math.cos(this.phase*2*Math.PI)*g, .48*flight);
    const fl = pump*(1+asym), fr = -pump*(1-asym)*(1-.84*carry); // + forward
    const hang = (this.stance ? 0 : 6.5) * DEG * (1-run)*g;
    this.rotPost(B.armL,X,hang); this.rotPost(B.armR,X,hang);
    this.rotPost(B.handL,X,DEG*(lag*4 - (sw-lag)*11));
    this.rotPost(B.handR,X,DEG*(-lag*3.3 + (sw-lag)*10));
    // Let the elbow pass the ribs. Ease the extra backward pull in,
    // rather than pausing the hand at the middle of each stroke.
    const recoil = 12-3*loose+4*express;
    this.rotPost(B.armL,X,-amp*fl*post + run*DEG*(-2.5 + recoil*sm(-fl)));
    this.rotPost(B.armR,X,-amp*fr*post + run*DEG*(-2.5 + recoil*sm(-fr)));
    this.rotPost(B.foreL, this.armFlexL, -(mix(2 + 12 * Math.max(0, lag), elbow + 7*fl + 4*lag, run)) * DEG * g); this.rotPost(B.foreR, this.armFlexR, -(mix(2 + 12 * Math.max(0, -lag), elbow + 7*fr - 4*lag, run)) * DEG * g);
    // Keep the hands near their own sides of the torso. The elbows
    // reverse just before the wrists, with a little arm-specific variation.
    const set = DEG*run;
    // The sculpted hand's own rig already follows the curl of the
    // shared finger joint. Leave a sliver of daylight under the thumb.
    this.rotPost(B.fingL,this.armFlexL,set*(8.5-3.2*lag));
    this.rotPost(B.fingR,this.armFlexR,set*(9.1+3.5*lag));
    this.rotPost(B.handL,Y,set*(7+3*lag));
    this.rotPost(B.handR,Y,-set*(8-3*lag));
    this.rotPost(B.handL,X,-set*(sw-lag)*8);
    this.rotPost(B.handR,X,set*(sw-lag)*9);
    this.rotPost(B.armL,Z,set*(2.1*loose-2.5*fl + 13*express));
    this.rotPost(B.armR,Z,-set*(2.0*loose-2.5*fr + 13*express));
    this.rotPost(B.foreL,this.armFlexL,-bend);
    this.rotPost(B.foreR,this.armFlexR,-bend - 9*DEG*carry);
    this.rotPost(B.clavL, Y, -3 * DEG * fl * g); this.rotPost(B.clavR, Y, -3 * DEG * fr * g);
  }

  /** the pelvis's height and the legs, solved to the feet (and, seated, to where the feet hang) */
  private legs(rest: THREE.Vector3[]) {
    const rig = this.rig, J = rig.joints, P = this.cur, F = this.feet, sit = this.sitW, st = 1 - sit;
    const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw);
    const heavy = clamp((this.body.fat - 0.55) / 0.45);
    // ---- the pelvis: side to side over the standing foot, its height from the legs' reach, a bounce when running
    const oneDown = F[0].down !== F[1].down, stand = F[0].down ? 0 : 1;
    const wantSway = (oneDown ? (stand ? -1 : 1) : 0) * this.homeX * (0.18 + 0.2 * heavy) * (this.wg > 0.05 ? 1 - 0.6 * this.runW : 0.6) * st * (this.blocky ? 0.4 : 1);
    this.swayX += (wantSway - this.swayX) * this.ease(0.13);
    P.root.x += this.swayX;
    const plainSeat=this.blocky&&!this.booth&&!this.highSeat&&!this.stepOver;
    // Keep knees forward of the cushion lip even on the shortest rig.
    if(plainSeat)P.root.z+=.088*rig.s*sit;
    const cushion = this.blocky && !this.trans ? .017*Math.max(this.wg,Math.min(1,Math.abs(this.yawRate))) : 0;
    const standY = -cushion + rig.heel * 0.92 - rig.dims.thigh * (this.stance ? 0.004 - 0.003 * this.stance.knees : 0.004) - (0.012 * this.wg + (this.blocky ? 0.025 : 0.05) * this.runW) * this.legL;
    const seatDrop = this.blocky ? (J[B.hips][1] - J[B.thighL][1]) + rig.dims.thighR * 1.05 + (plainSeat?.003:.012) * rig.s : 0;
    const sitY = this.blocky ? 0.47 - (this.stepOver ? 0.024 : this.booth || this.highSeat ? 0.012 : 0) + seatDrop - J[B.hips][1] : this.seatHeight + 0.085 * rig.s - (J[B.hips][1] - 0.02 * rig.s) + rig.heel * 0.2;
    // (seated, the body settles into the seat: a dip of a centimetre and a half that comes back)
    const u = this.trans === 1 ? Math.min(1, this.tT / this.tD) : 1, xs = (u - SIT_LOWER) / (1 - SIT_LOWER);
    const settle = this.highSeat ? 0.08 * Math.sin(Math.PI * sit) : this.trans === 1 && !this.booth && !this.stepOver ? -0.016 * Math.sin(Math.PI * clamp((xs - 0.72) / 0.28)) : 0;
    let y = mix(standY, sitY, sit) + P.root.y + settle + this.benchRise;
    if (this.runW > 0.01 && this.moving) y -= (this.blocky ? .032 : .022) * this.runW * Math.cos(4 * Math.PI * (this.phase - this.duty / 2));
    const floor = this.floorY - this.vy;
    this.hipOrigins(rest);
    const hj = J[B.hips];
    // each leg's ankle target in the body's frame
    const tgt = this.tgt;
    for (let i = 0; i < 2; i++) {
      const f = F[i], T = J[i ? B.thighR : B.thighL], sd = i ? -1 : 1, o = tgt[i], origin=this.origins[i];
      // planted or stepping: the foot's point on the floor, the ankle over it by the foot's roll
      const wx = f.x - this.vx, wz = f.z - this.vz, lx = c * wx - s * wz, lz = s * wx + c * wz, lyaw = wrap(f.yaw - this.vyaw);
      let pitch = f.pitch;
      if (f.down && this.wg > 0.02) {
        // a planted foot rolls: toes up as it lands ahead of the hip, the heel rising as the body passes over it
        const vl = this.spd || 1, dvx = (c * this.velX - s * this.velZ) / vl, dvz = (s * this.velX + c * this.velZ) / vl;
        const d = (lx - origin.x) * dvx + (lz - origin.z) * dvz, rear = Math.max(0.16, this.stanceLen - this.lead);
        // (a blocky figure's block shoe: the toes up 6 degrees, the heel up 22 at most; 16 and 58 stood it on its toe)
        const toeUp = this.blocky ? 6 : 16, heelUp = this.blocky ? 22 : 58;
        pitch = (-toeUp * DEG * (1 - this.runW) * Math.min(1, this.spd) * sm((d - 0.45 * this.lead) / Math.max(0.03, 0.55 * this.lead)) + heelUp * DEG * sm((-d - 0.07) / (rear - 0.07))) * Math.min(1, this.wg * 1.5);
        // A sidestep lands flat. Backing up reverses the roll, with a smaller
        // angle as the toe rather than the heel comes off the floor.
        pitch *= this.forward >= 0 ? this.forward : 0.45 * this.forward;
        // Flatten across zero speed. Flipping a raised heel directly
        // into a raised toe can rotate the shin 30 degrees in a tick.
        if (this.blocky) pitch *= sm(this.spd/.8);
        f.pitch = pitch;
      }
      // Rolling a shoe that bridges two surfaces can move its heel
      // beyond the lip while the leg is still bearing weight.
      if (f.down && f.split && !sit && !this.trans) f.pitch = pitch = 0;
      const pz = pitch >= 0 ? this.ballFwd : -this.heelBack, cp = Math.cos(pitch), sp = Math.sin(pitch);
      // ankle = pivot + Rx(pitch) (0, ankleH, -pz), turned by the foot's yaw
      const ay = this.ankleH * cp + pz * sp, az = pz + this.ankleH * sp - pz * cp, cy = Math.cos(lyaw), sy = Math.sin(lyaw);
      o.x = lx + sy * az; o.y = floor + f.h + ay; o.z = lz + cy * az; o.yaw = lyaw; o.pitch = pitch; o.splay = 0;
      // The caller smooths the camera across kerbs. The contact point must
      // still be at the physical floor. Sample both edges after rolling,
      // including the sweep a tilted shoe makes towards a step.
      if (this.footHeight && !this.trans && !sit) {
        const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
        const heel = pz - (this.heelBack + pz)*cp;
        const toe = pz + (this.ballFwd - pz)*cp;
        const h0 = this.footHeight(f.x + fx*heel, f.z + fz*heel) - (pz+this.heelBack)*sp;
        const h1 = this.footHeight(f.x + fx*toe, f.z + fz*toe) - (pz-this.ballFwd)*sp;
        const ground = Math.max(h0,h1);
        o.y = ground - this.vy + f.h + ay;
        if (this.playerClock && this.blocky) {
          const base = f.support > ground+.055 ? f.support : ground;
          let h = base+f.h;
          if (!f.down && Math.abs(f.toLevel-f.fromLevel) > RISER) {
            // Finish the rise before crossing, or let the heel clear
            // before lowering. Reduce the normal jog arc over the step.
            const lower = mix(.37,.49,f.kick);
            const travel = f.toLevel > f.fromLevel ? sm(f.s/mix(.335,.115,f.kick)) : sm((f.s-lower)/(1-lower));
            h = Math.max(base,mix(f.fromLevel,f.toLevel,travel)+f.h*.31);
          }
          if (!f.down && Number.isFinite(f.clearanceY)) {
            const cap = this.dt*(f.fromLevel > f.toLevel ? mix(1.54,1.65,f.kick) : 1.85);
            h = Math.max(base,clamp(h,f.clearanceY-cap,f.clearanceY+cap));
          }
          f.clearanceY = h;
          if (h !== ground+f.h) o.y = h-this.vy+ay;
        }
      }
      // Fold the trailing shoe beneath the knee in the first half of
      // flight. Rotate at the ankle, after the stance solver. No part
      // of the accent survives contact with the road.
      if (f.kick > 0 && !f.stepDir && !f.down && !sit && !this.trans) {
        const k = f.kick * sm((f.s-.13)/.33) * sm((.96-f.s)/.50);
        o.pitch += 53*DEG*k;
        o.y += .052*k;
        o.z -= .044*k;
      }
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
        else if (gap < 0.16) sp2 = Math.asin(Math.min(0.5, gap / (this.ballFwd * 1.1)));
        if (this.blocky && !this.highSeat && !this.booth) {
          // Keep the dangling shoe clear of the edge of a flat bench.
          // As the guest gets up, let one shoe tuck back before the other.
          const tuck=this.trans===2?sm(this.tT/this.tD/.16)*sm((.46-this.tT/this.tD)/.23):0;
          sz=Math.max(sz,kz+.047*rig.s)+.088*rig.s-(i?.023:.045)*tuck;
          sp2=Math.min(sp2,8*DEG);
        }
        if (this.highSeat) {
          sy2 = floor + STOOL_TREAD + this.ankleH + (lead ? 0.07 * (1 - sm((mountT - .375) / .085)) : 0.12 * (1 - sit));
          sz = 0.195;
          if (lead) {
            // After contact the tread owns the leading ankle. Express
            // the seated footprint in the still-moving hips' frame.
            const on = this.trans === 1, at = sm((mountT - .32) / .14);
            const dx = (on ? this.lx : this.lx + this.ox) - this.vx;
            const dz = (on ? this.lz : this.lz + this.oz) - this.vz;
            const yaw = (on ? this.lyaw : this.lyaw + this.oyaw) - this.vyaw;
            const sin = Math.sin(yaw), cos = Math.cos(yaw);
            sx += at * (c * dx - s * dz + (cos - 1) * kx + sin * sz);
            sz += at * (s * dx + c * dz - sin * kx + (cos - 1) * sz);
          }
          sp2 = 0;
        } else if (this.blocky && this.booth) {
          // The flat shoe rests on the tread beyond the cushion's front. The
          // shorter bodies need a little more knee bend to reach the same spot.
          sy2 = floor + FOOTREST + this.ankleH + 0.10 * (1 - sit);
          sz = 0.30;
          sp2 = 0;
        }
        const trail = this.highSeat && this.trans && !this.modest ? sm((mountT - .47) / .29) : sm(sit / .95);
        const e = this.highSeat ? (lead ? lift : trail) : this.booth ? sm(sit / 0.74) : sit;
        o.x = mix(o.x, sx, e); o.y = mix(o.y, sy2, e); o.z = mix(o.z, sz, e); o.yaw = mix(o.yaw, spl * 0.8, e); o.pitch = mix(o.pitch, sp2, e); o.splay = spl * e;
      }
    }
    // ---- the pelvis: its wanted height eased, then no higher than both legs can reach from (the walk's bob comes
    // from here; the reach is a hard limit, so a planted foot is never pulled off its spot)
    if (!this.pyInit) { this.py = y; this.pyInit = true; } else this.py += (y - this.py) * this.ease(0.05);
    // The controller smooths its own rise. Soften the remaining world
    // height change through the knees without moving the first-person eye.
    const rise = this.vy-this.lastGroundY;
    if (this.playerClock && this.footHeight && !sit && !this.trans && Math.abs(rise)<.05) this.py -= rise*.65;
    this.lastGroundY = this.vy;
    this.solveLegs(this.py);
    // Ease back up from the reachable height. Otherwise the first frame after
    // lifting a trailing shoe can rebound by the entire dip in one go.
    if (this.blocky && !this.trans && !sit) {
      this.py = Math.min(this.py, P.root.y);
    }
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
    this.hipOrigins(rest);
    this.solveLegs(y - dip);
    const r = bones[B.root].position;
    r.x += shift * Math.cos(yaw); r.z -= shift * Math.sin(yaw); r.y += P.root.y - y;
    for (const i of LEG_BONES) bones[i].quaternion.copy(P.q[i]);
  }

  private readonly origins = [new THREE.Vector3(),new THREE.Vector3()];
  // Roll, reach and knee projection need the same two hip offsets.
  // Keep them in the body frame until the support height is known.
  private hipOrigins(rest: THREE.Vector3[]) {
    const J = this.rig.joints, hj=J[B.hips], P=this.cur;
    _qh.copy(P.q[B.root]).multiply(P.q[B.hips]);
    for (let i=0;i<2;i++) {
      const T = J[i ? B.thighR : B.thighL], v=this.origins[i];
      v.set(T[0]-hj[0],T[1]-hj[1],T[2]-hj[2]).applyQuaternion(_qh);
      v.x+=rest[0].x+P.root.x+hj[0];
      v.y+=rest[0].y+hj[1];
      v.z+=rest[0].z+P.root.z+hj[2];
    }
  }

  private solveLegs(y: number) {
    const P = this.cur, tgt = this.tgt, st = 1 - this.sitW, Lmax = this.legL * (this.stance ? 0.996 + 0.0036 * this.stance.knees * st * (1 - Math.min(1, this.wg * 3)) : 0.996);
    if (st > 0.02) {
      let lim = Infinity;
      for (let i = 0; i < 2; i++) {
        const o = tgt[i], v=this.origins[i];
        const dx=o.x-v.x, dz=o.z-v.z;
        const reach=Math.sqrt(Math.max(0,Lmax*Lmax-dx*dx-dz*dz));
        const cap = o.y + reach - v.y;
        const margin = this.blocky && !this.trans && st === 1 ? .038*Math.max(this.wg,Math.min(1,Math.abs(this.yawRate))) : 0;
        const overlap = Math.max(0,margin-Math.abs(lim-cap));
        lim = Math.min(lim,cap)-overlap*overlap/.152;
      }
      if (this.blocky && !this.trans && st === 1) {
        const margin = .043 * this.wg;
        const blend = Math.max(0,margin - Math.abs(lim - y));
        y = Math.min(y,lim) - blend*blend / Math.max(.0001,4*margin);
      } else if (lim < y) y = mix(y, Math.max(lim, y - .09*this.legL), Math.min(1, st*1.5));
    }
    P.root.y = y;
    // ---- solve each leg
    for (let i = 0; i < 2; i++) {
      const o = tgt[i], bt = i ? B.thighR : B.thighL, bs = i ? B.shinR : B.shinL, bf = i ? B.footR : B.footL;
      _h.copy(this.origins[i]); _h.y+=y;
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
      // A high knee can pass the projected forward axis. Preserve the
      // hinge direction there instead of turning the shin half a turn.
      const folded = this.playerClock && _p.dot(_k)*cosA < _p.dot(_a)*sinA;
      if (this.hinge || folded) this.frame(_v, _w.copy(_k).multiplyScalar(cosA).addScaledVector(_a, -sinA), _qt); else this.frame(_v, _p, _qt);
      _v.multiplyScalar(-this.L1).addScaledVector(_a,dd).normalize();
      this.frame(_v, _p, _qs);
      _qt.multiply(this.qThigh0[i]); _qs.multiply(this.qShin0[i]);
      if (o.yaw) _qf.setFromAxisAngle(Y, o.yaw).multiply(_q.setFromAxisAngle(X, o.pitch));
      else _qf.setFromAxisAngle(X,o.pitch);
      P.q[bt].multiplyQuaternions(_inv.copy(_qh).invert(),_qt);
      P.q[bs].multiplyQuaternions(_qt.invert(),_qs);
      P.q[bf].multiplyQuaternions(_qs.invert(),_qf);
    }
  }
  private tgt = [{ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, splay: 0 }, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, splay: 0 }];

  // The same shoulder, arm and spine rotations start every action.
  // Keep the neutral pose in doubles to avoid accumulating rounding
  // error. Posture or a wardrobe fit can change after construction.
  private neutral?:Float64Array;
  private neutralDrop=0;
  private neutralForward=0;
  private neutralBend=0;
  private neutralSoft=0;
  private neutralPost=0;

  private pose(n: AnimName, P: Pose) {
    P.root.set(0,0,0);
    const bd=this.body,t=this.t,ph=this.ph,own=this.stance,post=bd.posture,soft=bd.soft;
    const heavy=clamp((bd.fat-.55)/.45);
    const lower=this.rig.armAngle-(own?own.hang:7+11*heavy+3*clamp(bd.muscle-.6)*2)*DEG;
    const forward=own?own.fwd:4, bend=own?own.bend:12;
    const base=this.neutral;
    if(base&&lower===this.neutralDrop&&forward===this.neutralForward&&bend===this.neutralBend&&
        soft===this.neutralSoft&&post===this.neutralPost){
      for(let i=0;i<P.q.length;i++)P.q[i].fromArray(base,4*i);
    }else{
      for(let i=0;i<P.q.length;i++)P.q[i].identity();
      rotate(P,B.clavL, Z, -lower * 0.2); rotate(P,B.clavR, Z, lower * 0.2);
      rotate(P,B.armL, Z, -lower * 0.8); rotate(P,B.armR, Z, lower * 0.8);
      rotate(P,B.armL, X, -forward * DEG); rotate(P,B.armR, X, -forward * DEG);
      rotate(P,B.foreL, this.armFlexL, -(bend + 6 * soft) * DEG); rotate(P,B.foreR, this.armFlexR, -(bend + 6 * soft) * DEG);
      rotate(P,B.handL, Y, 8 * DEG); rotate(P,B.handR, Y, -8 * DEG);
      rotate(P,B.spine, X, (3 * post) * DEG); rotate(P,B.chest, X, (9 * post + 3 * soft) * DEG);
      rotate(P,B.neck, X, (14 * post + 3 * soft) * DEG); rotate(P,B.head, X, -(16 * post + 2 * soft) * DEG);
      rotate(P,B.clavL, Y, -(3 + 6 * soft) * DEG); rotate(P,B.clavR, Y, (3 + 6 * soft) * DEG);
      const cache=this.neutral??=new Float64Array(P.q.length*4);
      for(let i=0;i<P.q.length;i++)P.q[i].toArray(cache,4*i);
      this.neutralDrop=lower;this.neutralForward=forward;this.neutralBend=bend;
      this.neutralSoft=soft;this.neutralPost=post;
    }
    // Finger curl varies through the breath.
    rotate(P,B.fingL, this.armFlexL, (14 + 4 * Math.sin(t * 0.23 + ph[4])) * DEG); rotate(P,B.fingR, this.armFlexR, (14 + 4 * Math.sin(t * 0.27 + ph[6])) * DEG);
    // ---- breathing (always): the chest, the shoulders, and the arms riding them
    const cycle = t * Math.PI * 2 / (3.8 + ph[0] * .15) + ph[1] + .18*Math.sin(t*.48+ph[5]);
    const br = Math.sin(cycle + .14*Math.sin(cycle)), shoulders = Math.sin(cycle-.31);
    rotate(P,B.chest, X, -1.3 * DEG * br); rotate(P,B.clavL, Z, .85 * DEG * shoulders); rotate(P,B.clavR, Z, -.78 * DEG * shoulders);
    rotate(P,B.spine, X, .52 * DEG * Math.sin(cycle+.28)); rotate(P,B.head, X, .6 * DEG * br);

    if (n === 'idle' || n === 'talk' || n === 'turn' || n === 'laugh' || n === 'walk') {
      const k = 1 - this.wg;
      settle(P.q, P.root, ph, t, k);
      rotate(P,B.head, Y, (2.4 * Math.sin(t * .37 + ph[4]) + 1.4 * Math.sin(t * .83 + ph[6])) * DEG * (.4 + .6*k));
      rotate(P,B.head, Z, 1.2 * DEG * Math.sin(t * .23 + ph[5]));
      rotate(P,B.foreL, this.armFlexL, -2 * DEG * Math.sin(t * .31 + ph[7]) * k);
      rotate(P,B.foreR, this.armFlexR, -2 * DEG * Math.sin(t * .27 + ph[8]) * k);
      if (n === 'idle') {
        // Rest the wrists beside the thighs, including the side view.
        const hang = own ? 0 : 8;
        // Release the empty arm towards the trouser seam. Keep the same
        // clearance over a skirt or a wider waist.
        const tuck = (own ? 2.8 : this.modest ? 0 : 1.35*(1-heavy)) * DEG * k;
        rotate(P,B.armL, Z, -tuck);
        rotate(P,B.armR, Z, tuck);
        rotate(P,B.armL, X, (hang + 1.9*Math.sin(t*.41+ph[9])) * DEG * k);
        rotate(P,B.armR, X, (hang + 1.4*Math.sin(t*.37+ph[10])) * DEG * k);
        rotate(P,B.handL, X, 4 * DEG * Math.sin(t*.29+ph[11]) * k);
        rotate(P,B.handR, X, 4 * DEG * Math.sin(t*.33+ph[0]) * k);
        fidget(P.q, ph, this.restClock, k*sm((this.t-.65)/.75)*(1-this.signals.priority)*(1-sm(this.winded/.25))*(1-(this.voice?.lean ?? 0)), this.armFlexL, this.armFlexR, !!this.lookTarget, this.restSlot, this.t-this.lastStop);
      }
    }
    if (n === 'talk' || n === 'laugh') {
      const e = 0.45 + 0.55 * this.talkAmount;
      // (2026-12-08, the owner: "natural hand movements") gestures come in strokes, not a constant pump: each hand
      // rises into a stroke, holds or beats on the speech, and settles back to the side between phrases. The leading
      // hand (the right, or the left for about a third of people) gestures more and higher, the other joins now and
      // then; on a stroke the forearm opens out, the palm turns up and the fingers open; at rest they hang relaxed
      const lead = ph[5] > Math.PI * 1.3 ? -1 : 1;
      const speech = n==='talk' ? this.voice : undefined;
      const sA = speech ? (.35+.62*ph[3]/(2*Math.PI))*speech.stroke : pulse(0.5 + 0.5 * Math.sin(t * 0.95 + ph[6]) + 0.18 * Math.sin(t * 2.3 + ph[1]), 0.3, 0.82);
      const sB = speech ? .55*speech.stroke*sm((ph[7]-2)*.5) : 0.7 * pulse(0.5 + 0.5 * Math.sin(t * 0.63 + ph[7] + 1.9) + 0.15 * Math.sin(t * 1.7 + ph[2]), 0.55, 0.92);
      const sR = lead > 0 ? sA : sB, sL = lead > 0 ? sB : sA;
      const beat = speech ? speech.stroke : Math.sin(t * 5.6 + ph[8]) * this.talkAmount;
      const gl = n === 'laugh' ? 0.3 : e;
      talkArm(P,gl,B.armL, B.foreL, B.handL, B.fingL, this.armFlexL, 1, sL, beat);
      talkArm(P,gl,B.armR, B.foreR, B.handR, B.fingR, this.armFlexR, -1, sR, -beat);
      // the shoulders and chest turn a little toward the leading hand's stroke
      rotate(P,B.chest, Y, lead * 3 * DEG * (sA - sB) * gl);
      // nods and tilts on the beat of the speech
      rotate(P,B.head, X, (2.5 * beat + 2 * Math.sin(t * 0.9 + ph[11])) * DEG);
      rotate(P,B.head, Z, 4 * DEG * Math.sin(t * 0.61 + ph[2]) * e);
    }
    if (n === 'laugh') {
      const bounce = Math.abs(Math.sin(t * 9)) * (0.6 + 0.4 * Math.sin(t * 1.3));
      rotate(P,B.chest, X, (2 + 2.5 * bounce) * DEG); rotate(P,B.spine, X, 2 * DEG);
      rotate(P,B.head, X, -(10 - 3 * bounce) * DEG);
      rotate(P,B.clavL, Z, 2.5 * DEG * bounce); rotate(P,B.clavR, Z, -2.5 * DEG * bounce);
      // one hand comes up toward the chest
      rotate(P,B.armR, X, -22 * DEG); rotate(P,B.armR, Z, 12 * DEG); rotate(P,B.foreR, this.armFlexR, -70 * DEG); rotate(P,B.foreR, Y, 50 * DEG);
    }
    if (n === 'counter') {
      // At the oak bar the edge is only 35 cm ahead. Listen to the server
      // with the left elbow bent, keeping the hands below the overhang and
      // clear of the cabinet. The ordinary idle gestures reach into the top.
      const lean = (7 + Math.sin(1.2 * t + ph[5])) * DEG;
      rotate(P,B.spine, X, lean); rotate(P,B.head, X, -0.8 * lean);
      rotate(P,B.head, Y, 6 * DEG * Math.sin(0.8 * t + ph[2]));
      rotate(P,B.armL, X, -4 * DEG); rotate(P,B.foreL, this.armFlexL, -15 * DEG);
    }
    if (n === 'sit') {
      // seated: upright with a small lean, the hands resting on the thighs (there may be no table), a slow shift
      rotate(P,B.spine, X, 3 * DEG); rotate(P,B.chest, X, 4 * DEG); rotate(P,B.head, X, -3 * DEG);
      // Tuck the hands while passing the seat, then let them settle over the lap.
      const overSeat = this.trans === 2 ? 1 - this.tT / this.tD : this.tT / this.tD;
      const tuck = this.highSeat && this.trans ? 1 - sm((overSeat - 0.74) / 0.25) : 0;
      // Pull the elbows back while crossing the edge. The angled window
      // shelf sits 30 cm ahead of its stool. Taller guests need less flex
      // to settle their hands just above it (cast heights 1.60 to 1.88 m).
      const arm = (this.booth ? 20 : this.highSeat ? mix(1, -8, tuck) : this.stepOver ? 1 : this.blocky ? 5 : 26) * DEG;
      rotate(P,B.armL, X, -arm); rotate(P,B.armR, X, -arm);
      const rest = mix(82, 69, clamp((this.rig.H - 1.60) / 0.28));
      const forearm = (this.booth ? 66 : this.stepOver ? 86 : this.highSeat ? mix(rest, 134, tuck) : this.blocky ? 42 : 72) * DEG + (this.stance?.sit ?? 0) * DEG;   // (a longer arm bends more to carry the same glass clear of the lap)
      rotate(P,B.foreL, this.armFlexL, -forearm); rotate(P,B.foreR, this.armFlexR, -forearm);
      if (!this.blocky) { rotate(P,B.foreL, Y, -30 * DEG); rotate(P,B.foreR, Y, 30 * DEG); }
      const ws = Math.sin(t * 0.5 + ph[3]);
      rotate(P,B.head, Y, 6 * DEG * ws); rotate(P,B.chest, Y, 3 * DEG * ws); rotate(P,B.spine, Z, 1.2 * DEG * Math.sin(t * 0.21 + ph[2]));
      // lowering onto the seat and rising off it, the body leans forward over the feet
      if (this.trans) {
        const u = Math.min(1, this.tT / this.tD), x = this.trans === 1 ? (u - SIT_LOWER) / (1 - SIT_LOWER) : 1 - u / STAND_RISE;
        const ln = this.booth || this.highSeat || this.stepOver ? (this.highSeat ? 4 : 8) * DEG * Math.sin(Math.PI * this.sitW) : Math.sin(Math.PI * clamp(x)) * (this.trans === 1 ? 17 : 21) * DEG;
        rotate(P,B.spine, X, ln * 0.55); rotate(P,B.chest, X, ln * 0.45); rotate(P,B.head, X, -ln * 0.5);
      }
    }
  }
}
