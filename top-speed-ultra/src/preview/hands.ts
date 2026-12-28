// The driver's hands and arms for the realism preview: both hands gripping the rim at ten and two (spec.ts GRIP),
// forearms and sleeves up to the shoulders, in the car's frame.
//
//   buildDriverArms(o: HandsOptions): DriverArms
//     o.look          DriverLook from src/game/drivers.ts lookFor(id, presentation, skin): skin tone, sleeve colour
//                     (null: sleeves rolled to the elbow), gloves (leather colour), watch ('gold'|'steel'|'smart'),
//                     ring, bracelet, scale (0.9 = the female presentation)
//     o.presentation  'm' | 'f' (default: from look.scale; < 0.95 is 'f')
//     o.nails         polish colour (hex), or null for natural nails. Default: natural for 'm', a deep red for 'f'
//     o.quality       'phone' (3 mm skin mesh, lighter shader) | 'high' (2.25 mm, full skin detail). Default 'high'
//     o.watchTime     [h, m, s] shown on the watch (default 10:09:36)
//     o.room          a car whose door stands close to the driver (car-shape armRoom, the OC Hypercar's narrow tub):
//                     how far out of the driver's centreline (spec EYE.x) the door-side (left) elbow may sit, metres.
//                     The shoulders come in to room + ROOM_SHOULDER each side and the left elbow swings in round its
//                     shoulder-wrist line to stay inside it (see armRoom). Default: none (the shared GRIP shoulders)
//   returns { group, setWheelAngle(rad, dt?), setPose(pose), setTone(hex), dispose(), stats, grip }
//     group           a THREE.Group in the car's frame (x right, y up, -z forward, metres); add it to the car
//     setWheelAngle   the wheel's rotation (the cockpit's wheelSpin.rotation.z); the hands turn with the rim and the
//                     arms follow (two-bone reach, shoulders, elbows down and out). Reads right to about ±1 rad.
//                     dt (seconds) advances the off-wheel blend and the wave; without it the wall clock does.
//     setTone         change the skin tone (hex) without rebuilding
//     stats           { buildMs, tris, calls, meshMs, accMs } (calls: draw calls in the colour pass, without shadows;
//                     meshMs: the cached-per-presentation skin mesh, accMs: sleeves, watch, ring, bangle)
//     grip            { right, left }: the middle of each grip (knuckles to fingertips), car frame, wheel straight
//     sunPoints       where the sun is sampled this frame (hands-sun.ts): right knuckles, wrist, elbow, then the
//                     left's, in the group's frame; setSunVisibility(v, world) gives the sun's visibility (0..1) at
//                     each through the cabin and the world's share (bridges' decks overhead).
//                     The arms take no shadow map (its texels are wider than a finger): this is their sun shade
//
// Each hand is one smooth surface meshed once from an anatomical distance field (hands-sdf.ts, hands-mesh.ts): four
// fingers curled round the rim's far side with their tips and nails coming back round its inner edge, the thumb lying
// along the rim's front face toward twelve with its nail to the driver, a knuckle ridge and an arched back of the hand. The
// mesh is cached per presentation and quality, the sleeves/watch/ring/bangle geometry per look (hands-acc.ts), so a
// second call costs only the materials and the per-arm buffers.
import * as THREE from 'three';
import type { DriverLook, Presentation } from '../game/drivers';
import { EYE, GRIP, WHEEL_AT, WHEEL_TILT } from './spec';
import { V3, Anatomy, POSE, gToW, dirGToW, wToCar, reach, norm, sub, dot, lerp3, madd } from './hands-sdf';
import { buildArmGeometry, ArmGeometry } from './hands-geo';
import { skinMaterial, nailMaterial, Quality } from './hands-skin';
import { buildNails, NailGeometry } from './hands-nails';
import { buildAccessories, accentOf } from './hands-acc';
import type { ArmStep } from './hands-step';
import { sunUniform, armRotUniform, worldUniform, withSunShade, SUN_PTS } from './hands-sun';

export interface HandsOptions {
  look: DriverLook;
  presentation?: Presentation;
  nails?: number | null;
  quality?: Quality;
  watchTime?: [number, number, number];
  room?: number;
  /** a car with its own rim (the Scarlatta: scarlatta-wheel.ts scarlattaGrip): where the hands hold it. Default: none
   *  (the shared rim's ten and two, spec.ts GRIP) */
  grip?: HandGrip;
}
/** the hands moved as one piece from the shared grip onto another rim, in the wheel's plane (x right, y up, z toward
 *  the driver), given for the right hand and mirrored for the left: a point p of the hand on the shared rim goes to
 *  scale * Rz(turn) p + shift. The hands still ride the wheel as it turns. */
export interface HandGrip { turn: number; shift: [number, number, number]; scale?: number }
/** off-wheel poses for the abilities: the right hand resting on the knee, the left wrist raised to check the watch,
 *  the left hand up at the window waving. 'wheel' puts both hands back. */
export type HandPose = 'wheel' | 'knee' | 'watch' | 'wave' | 'push' | 'splash';   // (splash: the right hand up in Cops & Robbers' paint mitt)
export interface DriverArms {
  group: THREE.Group;
  /** the wheel's angle this frame; dt (s) advances the off-wheel blend and the wave (a paused game passes 0), the
   *  wall clock does when it is left out */
  setWheelAngle(rad: number, dt?: number): void;
  /** blend a hand off the wheel (0.3 s) and back; immediate skips the blend (test pages) */
  setPose(pose: HandPose, immediate?: boolean): void;
  setTone(hex: number): void;
  /** getting out of the car and back in: where the body, the door and the sill are now (hands-step.ts), for the next setWheelAngle;
   *  null: seated, both hands on the wheel */
  leave?(step: ArmStep | null): void;
  /** cut every place the hands can go in a drive now, not at the first wave (nothing to do the second time) */
  ready?(): void;
  /** something worn on the right hand: it follows the hand, square to it in the 'splash' pose; returns how far the hand is
   *  into that pose now (0..1) */
  wear?(o: THREE.Object3D | null): void;
  worn?(): number;
  dispose(): void;
  stats: { buildMs: number; tris: number; calls: number; meshMs: number; accMs: number };
  /** the middle of each grip (between the knuckles and the fingertips), car frame, wheel straight */
  grip: { right: THREE.Vector3; left: THREE.Vector3 };
  /** the sun's sample points this frame (group frame): right knuckles, wrist, elbow, then the left's */
  sunPoints: THREE.Vector3[];
  /** the right and the left shoulder now, also of an arm that is out of the picture and not drawn (hands-step.ts PALM) */
  shoulders?: THREE.Vector3[];
  /** the sun's visibility (0 shade .. 1 full sun) at each of sunPoints through the cabin, and the world's share (0
   *  under a bridge's deck .. 1 in the open, for both arms); also takes the group's world rotation (its matrixWorld,
   *  updated by the caller) for the cabin's sky term */
  setSunVisibility(v: ArrayLike<number>, world?: number): void;
}

const CT = Math.cos(WHEEL_TILT), ST = Math.sin(WHEEL_TILT);
const dirWToCar = (w: V3): V3 => [w[0], w[1] * CT - w[2] * ST, w[1] * ST + w[2] * CT];

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The thumb off the wheel. On the rim it lies straight along the leather toward twelve; a hand lifted off the wheel
// keeps its grip, so that straight thumb stood up from the curled fingers as a thumbs-up. Each hand has a thumb bone
// that, as the hand leaves the wheel, swings the thumb's two phalanges about its MCP knuckle part of the way
// (POSE.thumb.offCurl) toward the index finger's middle phalanx, so it rests against the curled fingers the way a
// loose fist's does (tools/preview-hands-web.mjs measures the gap left); on the wheel the bone is the hand's own and
// nothing moves
// How much each point (G, mm) follows the thumb bone: the skin over the thumb's phalanges, blending in across its
// MCP knuckle, less where the skin is as near another finger's bone (the first web space stretches between them);
// the fingers' middle and last phalanges, curled round the rim's inner edge near the thumb's tip, never follow it
function thumbWeights(A: Anatomy, pos: ArrayLike<number>, n: number): Float32Array {
  const t = A.digits[4], M = t.joints[1], I = t.joints[2], T = t.joints[3], dP = norm(sub(I, M));
  const segs: [V3, V3][] = [[A.wrist, A.mcp[0]]], tipSegs: [V3, V3][] = [];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) (k ? tipSegs : segs).push([A.digits[i].joints[k], A.digits[i].joints[k + 1]]);
  const segD = (p: V3, a: V3, b: V3) => {
    const ab = sub(b, a), s = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)));
    const q = madd(a, ab, s);
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  };
  const r = t.halfW[1], w = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const p: V3 = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    const ramp = smooth(-7, 7, dot(sub(p, M), dP));
    if (ramp <= 0) continue;
    const dT = Math.min(segD(p, M, I), segD(p, I, T));
    let dO = 1e9, dTip = 1e9;
    for (const [a, b] of segs) dO = Math.min(dO, segD(p, a, b));
    for (const [a, b] of tipSegs) dTip = Math.min(dTip, segD(p, a, b));
    if (dTip < dT) continue;
    const mask = Math.max(0, Math.min(1, (Math.min(dO, dTip) - dT) / 8 + 0.5));
    w[v] = ramp * mask * (1 - smooth(r + 4, r + 12, dT));
  }
  return w;
}

// both arms' buffers in the car's frame, from the right arm's mesh in the grip frame
interface Built { arm: ArmGeometry; nails: NailGeometry; pos: Float32Array; nrm: Float32Array; idx: Uint32Array; nv: number; thumbW: Float32Array; nailThumbW: Float32Array }
const built = new Map<string, Built>();
function both(pres: Presentation, q: Quality): Built {
  const key = `${pres}:${q}`;
  const hit = built.get(key);
  if (hit) return hit;
  const arm = buildArmGeometry(pres, q === 'high' ? 2.25 : 3);
  const nails = buildNails(arm.anatomy, pres === 'f', q);
  const m = arm.mesh, nv = m.stats.verts;
  const pos = new Float32Array(nv * 6), nrm = new Float32Array(nv * 6);
  for (let side = 0; side < 2; side++) {
    for (let v = 0; v < nv; v++) {
      const w = gToW([m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]]), n = dirGToW([m.nrm[v * 3], m.nrm[v * 3 + 1], m.nrm[v * 3 + 2]]);
      if (side === 1) { w[0] = -w[0]; n[0] = -n[0]; }
      const c = wToCar(w), cn = dirWToCar(n), o = (side * nv + v) * 3;
      pos[o] = c[0]; pos[o + 1] = c[1]; pos[o + 2] = c[2]; nrm[o] = cn[0]; nrm[o + 1] = cn[1]; nrm[o + 2] = cn[2];
    }
  }
  // G is a mirror of the wheel's frame: the right arm's triangles flip once, the left's twice
  const t = m.idx, idx = new Uint32Array(t.length * 2);
  for (let i = 0; i < t.length; i += 3) {
    idx[i] = t[i]; idx[i + 1] = t[i + 2]; idx[i + 2] = t[i + 1];
    idx[t.length + i] = t[i] + nv; idx[t.length + i + 1] = t[i + 1] + nv; idx[t.length + i + 2] = t[i + 2] + nv;
  }
  const b = { arm, nails, pos, nrm, idx, nv, thumbW: thumbWeights(arm.anatomy, m.pos, nv), nailThumbW: thumbWeights(arm.anatomy, nails.pos, nails.pos.length / 3) };
  built.set(key, b);
  return b;
}

// G-frame points/directions of the right arm to the car's frame for either side
export function toCar(p: V3, side: number): V3 { const w = gToW(p); if (side) w[0] = -w[0]; return wToCar(w); }
export function dirToCar(d: V3, side: number): V3 { const w = dirGToW(d); if (side) w[0] = -w[0]; return dirWToCar(w); }

// A close door (HandsOptions.room). The elbow can sit anywhere on a circle round the shoulder-wrist line (the arm's
// swivel); reach() puts it toward the pole (down and out). Where that is outboard of xMin (the left side: x < xMin,
// group frame), the elbow swings in round the line, the least turn that brings it to xMin, by way of the lower of the
// two ways (an elbow drops in under the forearm, it doesn't lift over it); when no point of the circle is that far
// in, it takes the circle's innermost point. The wrist and the shoulder stay put. In the OC Hypercar the door is
// 0.22 m from the driver's centreline: the shared shoulders (0.23 m out) and the pole put the left elbow 0.24 m out,
// through the door card, and the forearm ran back to it behind the door's armrest, which drew over it whenever the
// wheel turned left (owner, 2026-11-17, v23: "Left arm is still getting mixed in between the black shadow")
export const ROOM_SHOULDER = 0.025;      // the shoulders' joints this far outside the elbows' room (m)
const rC = new THREE.Vector3(), rP = new THREE.Vector3(), rQ = new THREE.Vector3(), rU = new THREE.Vector3();
export function armRoom(S: THREE.Vector3, W: THREE.Vector3, E: THREE.Vector3, xMin: number) {
  if (E.x >= xMin) return;
  const u = rU.copy(W).sub(S).normalize(), C = rC.copy(u).multiplyScalar(rP.copy(E).sub(S).dot(u)).add(S);
  const p = rP.copy(E).sub(C), hh = p.length();
  if (hh < 1e-6) return;
  p.divideScalar(hh);
  const q = rQ.crossVectors(u, p);
  // x(t) = C.x + hh (cos t p.x + sin t q.x) = C.x + R cos(t - phi); t = 0 is reach()'s elbow
  const R = hh * Math.hypot(p.x, q.x), phi = Math.atan2(q.x, p.x);
  let t = phi;
  if (C.x + R > xMin) {
    const d = Math.acos(Math.min(1, Math.max(-1, (xMin - C.x) / R)));
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const t1 = wrap(phi - d), t2 = wrap(phi + d);
    const y1 = Math.cos(t1) * p.y + Math.sin(t1) * q.y, y2 = Math.cos(t2) * p.y + Math.sin(t2) * q.y;
    t = y1 <= y2 ? t1 : t2;
  }
  E.copy(C).addScaledVector(p, hh * Math.cos(t)).addScaledVector(q, hh * Math.sin(t));
}

export function buildDriverArms(o: HandsOptions): DriverArms {
  const t0 = performance.now();
  const look = o.look, q: Quality = o.quality ?? 'high';
  const pres: Presentation = o.presentation ?? (look.scale < 0.95 ? 'f' : 'm');
  const female = pres === 'f', room = o.room;
  const regrip = o.grip, gripS = regrip?.scale ?? 1, gripQ = new THREE.Quaternion(), gripP = new THREE.Vector3();
  const paint = o.nails === undefined ? (female ? 0x7c1426 : null) : o.nails;
  const B = both(pres, q), A = B.arm.anatomy, nv = B.nv;
  const tMesh = performance.now() - t0;
  const group = new THREE.Group();
  group.name = 'driver-arms';

  // ---- bones: per side the upper arm, the forearm and the hand (which rides on the wheel)
  const L1 = A.upper / 1000, L2 = A.fore / 1000;
  const sides = [0, 1].map((side) => {
    const sh = side ? GRIP.left.shoulder : GRIP.right.shoulder;
    const shoulder0: V3 = [sh.x, sh.y, sh.z];
    // a close door (o.room): both shoulders in to room + ROOM_SHOULDER of the centreline, the body kept symmetric. The
    // bind pose keeps the shared ones (the mesh is built round them); the pose moves from it
    const shoulderR: V3 = [o.room === undefined ? sh.x : side ? Math.max(sh.x, EYE.x - o.room - ROOM_SHOULDER) : Math.min(sh.x, EYE.x + o.room + ROOM_SHOULDER), sh.y, sh.z];
    const pole: V3 = side ? [-0.45, -1, -0.15] : [0.45, -1, -0.15];
    const wristW = gToW(A.wrist); if (side) wristW[0] = -wristW[0];
    const wristW_m = new THREE.Vector3(wristW[0] / 1000, wristW[1] / 1000, wristW[2] / 1000);
    const upper = new THREE.Bone(), fore = new THREE.Bone(), hand = new THREE.Bone(), thumb = new THREE.Bone();
    upper.name = `upper${side}`; fore.name = `fore${side}`; hand.name = `hand${side}`; thumb.name = `thumb${side}`;
    group.add(upper, fore, hand, thumb);
    const foreUp = new THREE.Vector3(...dirToCar(A.foreUp, side));
    // the thumb's curl off the wheel (POSE.thumb.offCurl): a turn about its MCP knuckle in the car's frame with the wheel
    // straight, from the thumb's line (MCP to tip) toward the index finger's middle phalanx; the pivot is kept
    // relative to the hand bone's bind position
    const tj = A.digits[4].joints, ix = A.digits[0].joints;
    const from = new THREE.Vector3(...dirToCar(norm(sub(tj[3], tj[1])), side)), to = new THREE.Vector3(...dirToCar(norm(sub(lerp3(ix[1], ix[2], 0.5), tj[1])), side));
    const curl = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(from, to), POSE.thumb.offCurl);
    const curlAt = new THREE.Vector3(...toCar(tj[1], side)).sub(WHEEL_AT);
    return { side, shoulder0, shoulderR, pole, wristW_m, upper, fore, hand, thumb, curl, curlAt, foreUp, bindFore: new THREE.Quaternion(), bindForeDir: new THREE.Vector3(), bindUpper: new THREE.Quaternion(), bindUpperDir: new THREE.Vector3() };
  });
  const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), WHEEL_TILT);
  const basis = (dir: THREE.Vector3, up: THREE.Vector3) => {
    const y = dir.clone().normalize(), x = up.clone().sub(y.clone().multiplyScalar(up.dot(y))).normalize(), z = new THREE.Vector3().crossVectors(x, y);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  const tmpQ = new THREE.Quaternion(), wq = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
  // ---- off-wheel poses: a target for the hand bone (car frame) per side, blended in and out over 0.3 s. The bone
  // maps the bind-pose hand (on the rim, wheel straight) by pos + quat * qTilt⁻¹ * (v - WHEEL_AT). A pose says where
  // the wrist goes and which way the hand points (wrist to middle knuckle) and its back faces; the bone's quat is the
  // rotation taking the bind hand's measured axes onto those, times qTilt, and its position puts the wrist there
  const qTiltInv = qTilt.clone().invert(), waveQ = new THREE.Quaternion();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  const basisOf = (a: THREE.Vector3, b: THREE.Vector3) => { const x = a.clone().normalize(), z = new THREE.Vector3().crossVectors(x, b).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z); };
  const wristC = [0, 1].map((side) => new THREE.Vector3(...toCar(A.wrist, side)));
  const lenC = [0, 1].map((side) => new THREE.Vector3(...toCar(A.mcp[2], side)).sub(wristC[side]).normalize());
  const backC = [0, 1].map((side) => new THREE.Vector3(...dirToCar([-A.palm.N[0], -A.palm.N[1], -A.palm.N[2]], side)).normalize());
  const poseFor = (side: number, wrist: THREE.Vector3, len: THREE.Vector3, back: THREE.Vector3, wave: boolean) => {
    const quat = new THREE.Quaternion().setFromRotationMatrix(basisOf(len, back).multiply(basisOf(lenC[side], backC[side]).invert()));
    const pos = wrist.clone().sub(wristC[side].clone().sub(WHEEL_AT).applyQuaternion(quat));
    return { side, pos, quat: quat.multiply(qTilt), wave, axis: len.clone() };
  };
  const POSES: Record<Exclude<HandPose, 'wheel' | 'splash'>, ReturnType<typeof poseFor>> = {
    knee: poseFor(0, new THREE.Vector3(-0.12, 0.9, -0.42), V(0.1, -0.5, -0.86), V(0.05, 0.86, -0.5), false),       // right hand down on the console, palm down
    watch: poseFor(1, new THREE.Vector3(-0.49, 1.0, -0.33), V(0.8, 0.35, -0.49), V(0.25, 0.34, 0.9), false),       // left wrist up, its back to the eyes
    wave: poseFor(1, new THREE.Vector3(-0.58, 1.02, -0.4), V(-0.1, 0.95, -0.3), V(0.85, 0.2, 0.5), true),          // left hand up at the window, palm out
    push: poseFor(1, new THREE.Vector3(-0.58, 1.02, -0.4), V(-0.1, 0.95, -0.3), V(0.85, 0.2, 0.5), false),          // left hand up at the window, palm out
  };
  const off = sides.map(() => ({ t: 0, goal: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wave: false, axis: new THREE.Vector3(0, 1, 0) }));
  // the pose runs every frame on every tier (PlayerCar.updateCockpit): its scratch lives here, nothing is allocated
  // per call. The blend and the wave advance by the caller's dt when it gives one (so a paused game holds still and
  // a slowed one slows), else by the wall clock
  let lastT = performance.now(), wavePhase = 0;
  const Z = new THREE.Vector3(0, 0, 1), dq = new THREE.Quaternion(), twistQ = new THREE.Quaternion();
  const wristV = new THREE.Vector3(), Sv = new THREE.Vector3(), Ev = new THREE.Vector3();
  const wristA: V3 = [0, 0, 0], ik = { shoulder: [0, 0, 0] as V3, elbow: [0, 0, 0] as V3 };
  const curlK = new THREE.Quaternion(), curlL = new THREE.Quaternion(), curlV = new THREE.Vector3();
  // the sun's sample points (hands-sun.ts): per side the middle of the grip carried by the hand bone, the wrist, the elbow
  const gripG: V3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) gripG[i] = (A.mcp[1][i] + A.digits[1].joints[3][i]) / 2;
  const gripRel = [0, 1].map((side) => new THREE.Vector3(...toCar(gripG, side)).sub(WHEEL_AT).applyQuaternion(qTiltInv));
  const sunPts = Array.from({ length: SUN_PTS }, () => new THREE.Vector3());
  const pose = (angle: number, bind: boolean, dtIn?: number) => {
    const now = performance.now();
    const dt = bind ? 0 : dtIn !== undefined ? (Number.isFinite(dtIn) ? Math.min(0.1, Math.max(0, dtIn)) : 0) : Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    wavePhase += dt * 13.8;
    wq.setFromAxisAngle(Z, angle).premultiply(qTilt);
    for (const s of sides) {
      const o = off[s.side];
      o.t += Math.max(-dt / 0.3, Math.min(dt / 0.3, o.goal - o.t));
      const k = o.t * o.t * (3 - 2 * o.t);
      s.hand.position.copy(WHEEL_AT).lerp(o.pos, k); s.hand.quaternion.copy(wq).slerp(o.quat, k);
      // (a car's own rim, HandsOptions.grip: the hand's place on the wheel moved to it; the bind pose keeps the shared one)
      if (regrip && !bind) {
        const sg = s.side ? -1 : 1;
        gripQ.setFromAxisAngle(Z, angle + sg * regrip.turn).premultiply(qTilt);
        gripP.set(sg * regrip.shift[0], regrip.shift[1], regrip.shift[2]).applyQuaternion(wq).add(WHEEL_AT);
        s.hand.position.copy(gripP).lerp(o.pos, k); s.hand.quaternion.copy(gripQ).slerp(o.quat, k);
      }
      if (o.wave && k > 0) s.hand.quaternion.premultiply(waveQ.setFromAxisAngle(o.axis, Math.sin(wavePhase) * 0.35 * k));
      // the thumb bone: the hand's, with the curl C (about the MCP, in the bind frame) applied first, so its skinning
      // matrix is hand(now) * hand(bind)^-1 * C. Its local part is qTilt^-1 * C * qTilt and qTilt^-1 * (p - C p), p the
      // pivot from WHEEL_AT; on the wheel (k = 0) it is the hand bone exactly
      curlK.identity().slerp(s.curl, k);
      curlV.copy(s.curlAt).applyQuaternion(curlK).negate().add(s.curlAt).applyQuaternion(qTiltInv);
      curlL.copy(qTiltInv).multiply(curlK).multiply(qTilt);
      s.thumb.quaternion.copy(s.hand.quaternion).multiply(curlL);
      s.thumb.position.copy(curlV).applyQuaternion(s.hand.quaternion).add(s.hand.position);
      dq.copy(s.hand.quaternion).multiply(qTiltInv);     // the hand's rotation from its bind orientation
      const wrist = wristV.copy(s.wristW_m).multiplyScalar(bind ? 1 : gripS).applyQuaternion(s.hand.quaternion).add(s.hand.position);
      wristA[0] = wrist.x; wristA[1] = wrist.y; wristA[2] = wrist.z;
      reach(bind ? s.shoulder0 : s.shoulderR, wristA, L1, L2, s.pole, 0.94, ik);
      const S = Sv.set(ik.shoulder[0], ik.shoulder[1], ik.shoulder[2]), E = Ev.set(ik.elbow[0], ik.elbow[1], ik.elbow[2]);
      if (s.side === 1 && room !== undefined && !bind) armRoom(S, wrist, E, EYE.x - room);
      const fdir = vA.copy(wrist).sub(E).normalize(), udir = vB.copy(E).sub(S).normalize();
      if (bind) {
        s.bindFore.copy(basis(fdir, s.foreUp)); s.bindForeDir.copy(fdir);
        s.bindUpper.copy(basis(udir, s.foreUp)); s.bindUpperDir.copy(udir);
      }
      // the forearm takes half the hand's roll about it, so the wrist doesn't wring
      const swing = tmpQ.setFromUnitVectors(s.bindForeDir, fdir);
      const tw = 2 * Math.atan2(dq.x * fdir.x + dq.y * fdir.y + dq.z * fdir.z, dq.w);
      const twist = twistQ.setFromAxisAngle(fdir, tw * 0.5);
      s.fore.position.copy(E); s.fore.quaternion.copy(twist).multiply(swing).multiply(s.bindFore);
      s.upper.position.copy(S); s.upper.quaternion.setFromUnitVectors(s.bindUpperDir, udir).multiply(s.bindUpper);
      const o3 = s.side * 3;
      sunPts[o3].copy(gripRel[s.side]).applyQuaternion(s.hand.quaternion).add(s.hand.position);
      sunPts[o3 + 1].copy(wrist); sunPts[o3 + 2].copy(E);
    }
  };
  pose(0, true);
  group.updateMatrixWorld(true);
  const bones = [...sides.flatMap((s) => [s.upper, s.fore, s.hand]), ...sides.map((s) => s.thumb)];
  const skeleton = new THREE.Skeleton(bones);
  const bindIdentity = new THREE.Matrix4();
  if (gripS !== 1) for (const s of sides) { s.hand.scale.setScalar(gripS); s.thumb.scale.setScalar(gripS); }

  // ---- the skin: both arms in one mesh
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(B.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(B.nrm, 3));
  const dup = (a: Float32Array, n: number) => { const o2 = new Float32Array(a.length * 2); o2.set(a); o2.set(a, a.length); return new THREE.BufferAttribute(o2, n); };
  const hand = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) hand[i] = B.arm.mesh.pos[i] / 1000;
  g.setAttribute('aHand', dup(hand, 3));
  g.setAttribute('aSkin', dup(B.arm.skin, 4));
  g.setAttribute('aJoint', dup(B.arm.joint, 4));
  g.setAttribute('aArm', dup(B.arm.arm, 2));
  const si = new Uint16Array(nv * 8), sw = new Float32Array(nv * 8);
  for (let side = 0; side < 2; side++) for (let v = 0; v < nv; v++) {
    const along = B.arm.arm[v * 2];
    const wh = 1 - smooth(-16, 26, along), wu = smooth(A.fore - 30, A.fore + 35, along), wf = Math.max(0, 1 - wh - wu);
    const o2 = (side * nv + v) * 4, b0 = side * 3, wt = wh * B.thumbW[v];
    si[o2] = b0 + 2; si[o2 + 1] = b0 + 1; si[o2 + 2] = b0; si[o2 + 3] = 6 + side;
    sw[o2] = wh - wt; sw[o2 + 1] = wf; sw[o2 + 2] = wu; sw[o2 + 3] = wt;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  // under a sleeve the forearm isn't seen: leave those triangles out
  const tA0 = performance.now();
  const acc = buildAccessories({ anatomy: A, look, female, quality: q, watchTime: o.watchTime ?? [10, 9, 36], toCar, dirToCar });
  const tAcc = performance.now() - tA0;
  const covered = acc.sleeveFrom;   // skin farther up the arm than this (mm from the wrist) is under the sleeve
  const keep: number[] = [];
  const along = B.arm.arm;
  for (let i = 0; i < B.idx.length; i += 3) {
    const a = B.idx[i] % nv, b = B.idx[i + 1] % nv, c = B.idx[i + 2] % nv;
    if (Math.min(along[a * 2], along[b * 2], along[c * 2]) > covered) continue;
    keep.push(B.idx[i], B.idx[i + 1], B.idx[i + 2]);
  }
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(keep), 1));

  const N = A.palm.N, holeN: number[] = [];
  for (let i = 0; i < 5; i++) holeN.push(N[0], N[1], N[2]);
  const skinMat = skinMaterial({ tone: look.skin, glove: look.gloves, accent: accentOf(look), quality: q, female, veins: A.veins, holes: A.holes, holeNormals: holeN });
  const skin = new THREE.SkinnedMesh(g, skinMat);
  skin.name = 'skin';
  const meshes: THREE.SkinnedMesh[] = [skin];

  // ---- nails (not under gloves)
  let nailMat: ReturnType<typeof nailMaterial> | null = null;
  if (look.gloves === null) {
    const nl = B.nails, n = nl.pos.length / 3;
    const p = new Float32Array(n * 6), nn = new Float32Array(n * 6), at = new Float32Array(n * 8), ni = new Uint16Array(n * 8), nw = new Float32Array(n * 8);
    for (let side = 0; side < 2; side++) for (let v = 0; v < n; v++) {
      const c = toCar([nl.pos[v * 3], nl.pos[v * 3 + 1], nl.pos[v * 3 + 2]], side), d = dirToCar([nl.nrm[v * 3], nl.nrm[v * 3 + 1], nl.nrm[v * 3 + 2]], side);
      const o3 = (side * n + v) * 3, o4 = (side * n + v) * 4;
      p.set(c, o3); nn.set(d, o3); at.set(nl.nail.slice(v * 4, v * 4 + 4), o4);
      ni[o4] = side * 3 + 2; ni[o4 + 1] = 6 + side; nw[o4] = 1 - B.nailThumbW[v]; nw[o4 + 1] = B.nailThumbW[v];
    }
    const ix: number[] = [];
    for (let side = 0; side < 2; side++) for (let i = 0; i < nl.idx.length; i += 3) {
      const a = nl.idx[i] + side * n, b = nl.idx[i + 1] + side * n, c = nl.idx[i + 2] + side * n;
      if (side === 0) ix.push(a, c, b); else ix.push(a, b, c);
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(p, 3));
    ng.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    ng.setAttribute('aNail', new THREE.BufferAttribute(at, 4));
    ng.setAttribute('skinIndex', new THREE.BufferAttribute(ni, 4));
    ng.setAttribute('skinWeight', new THREE.BufferAttribute(nw, 4));
    ng.setIndex(ix);
    nailMat = nailMaterial({ tone: look.skin, paint, quality: q });
    const nm = new THREE.SkinnedMesh(ng, nailMat);
    nm.name = 'nails';
    meshes.push(nm);
  }
  for (const a of acc.meshes) meshes.push(a);
  // the light on the arms in the cabin: their own sun shade and sky share (hands-sun.ts), not the shadow map; they
  // still cast into it (onto the lap)
  const sunU = sunUniform(), rotU = armRotUniform(), worldU = worldUniform();
  for (const m of meshes) {
    m.bind(skeleton, bindIdentity);
    m.frustumCulled = false;
    m.castShadow = m.name !== 'crystal' && m.name !== 'dial';
    m.receiveShadow = false;
    for (const mm of Array.isArray(m.material) ? m.material : [m.material]) withSunShade(mm, sunU, rotU, worldU);
    group.add(m);
  }
  let tris = 0;
  for (const m of meshes) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  const buildMs = performance.now() - t0;
  return {
    group,
    setWheelAngle(rad: number, dt?: number) { pose(rad, false, dt); },
    setPose(p: HandPose, immediate = false) {
      if (p === 'splash') p = 'wheel';   // (the blocky arms' alone: these are off, arms.ts BLOCKY_HANDS)
      for (const o of off) o.goal = 0;
      if (p !== 'wheel') { const P = POSES[p], o = off[P.side]; o.pos.copy(P.pos); o.quat.copy(P.quat); o.wave = P.wave; o.axis.copy(P.axis); o.goal = 1; }
      if (immediate) for (const o of off) o.t = o.goal;
    },
    setTone(hex: number) { skinMat.setTone(hex); nailMat?.setTone(hex); },
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mm of mats) { for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose(); mm.dispose(); }
      }
      skeleton.dispose();
      group.removeFromParent();
    },
    stats: { buildMs, tris, calls: meshes.length, meshMs: tMesh, accMs: tAcc },
    // (a car's own rim, HandsOptions.grip: where the hands were moved to)
    grip: ((g) => {
      if (regrip) for (const [v, sg] of [[g.right, 1], [g.left, -1]] as [THREE.Vector3, number][])
        v.sub(WHEEL_AT).applyQuaternion(qTiltInv).applyAxisAngle(Z, sg * regrip.turn).multiplyScalar(gripS).add(gripP.set(sg * regrip.shift[0], regrip.shift[1], regrip.shift[2])).applyQuaternion(qTilt).add(WHEEL_AT);
      return g;
    })({ right: new THREE.Vector3(...toCar(gripG, 0)), left: new THREE.Vector3(...toCar(gripG, 1)) }),
    sunPoints: sunPts,
    setSunVisibility(v: ArrayLike<number>, world = 1) {
      worldU.value = Math.min(1, Math.max(0, Number.isFinite(world) ? world : 1));
      for (let i = 0; i < SUN_PTS; i++) { const p = sunPts[i]; sunU.value[i].set(p.x, p.y, p.z, Math.min(1, Math.max(0, Number.isFinite(v[i]) ? v[i] : 1))); }
      rotU.value.setFromMatrix4(group.matrixWorld);     // (the caller has just updated it; the sky term's frame)
    },
  };
}
