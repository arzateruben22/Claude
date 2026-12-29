// The driver's arms on the way out of the car and back in (owner, 2026-12-27: "make the arm match the length and
// animation when getting out the car as it looks weird and extended"). Until then the arms stayed as the seat had them,
// both hands on the wheel, while the eye went out over the sill: you looked back at your own left sleeve from outside your
// body, one long slab across half the picture.
//
// The arms belong to the body that moves (game/CabinStep.ts): the shoulders go with the head, and each hand goes from
// stop to stop on the step's own clock (`turn`: 0 in the seat, 1 at the swap):
//   - getting out, the near hand lets go first and pushes the door as it opens, then takes the sill as you swing out over
//     it, and hangs by your side before the scenes change; the far hand leaves the wheel as the body starts to turn;
//   - getting in it is the same backwards, without the door (it stands open and shuts once you sit): a hand on the sill as
//     you lower yourself, and both on the wheel as you arrive.
// The two bones keep their lengths (hands-sdf.ts reach); a hand is never further from its shoulder than the arm is long.
import * as THREE from 'three';

/** the step this frame, in the arms' own frame (metres) */
export interface ArmStep {
  turn: number; back: boolean;
  /** the head in the seat, how far it has gone from there, and how far the body has turned with it (radians about the vertical) */
  eye: THREE.Vector3; moved: THREE.Vector3; yaw: number;
  /** the door's leaf from where it is shut to where it is now; where the hand meets it (shut), and where it takes the sill */
  leaf: THREE.Matrix4; pull: THREE.Vector3; sill: THREE.Vector3;
  /** (a hand that lies flat on the sill, its fingers laid out along it: how much higher it lies, and which way the fingers point; Chad's) */
  flat?: { up: number; len: THREE.Vector3 };
  /** from the arms' frame into the picture (clip space) */
  view: THREE.Matrix4;
}

/** a stop: where the palm lies (on the door and the sill from the step's own points, by the body from the head), which way the
 *  fingers point and the back of the hand faces, which way the elbow goes, and the part of the turn in which the hand goes there.
 *  Written for the left hand; the right one is its mirror image */
interface Stop { on: 'door' | 'sill' | 'body'; from: number; to: number; at: THREE.Vector3; len: THREE.Vector3; back: THREE.Vector3; pole: THREE.Vector3 }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), n = (x: number, y: number, z: number) => v(x, y, z).normalize();
const stop = (on: Stop['on'], from: number, to: number, at: THREE.Vector3, len: THREE.Vector3, back: THREE.Vector3, pole: THREE.Vector3): Stop => ({ on, from, to, at, len, back, pole });
const DOOR = (from: number, to: number) => stop('door', from, to, v(0, 0, 0), n(-0.1, 0.42, -0.9), n(0.96, 0.2, -0.05), n(-0.4, -1, 0));
const SILL = (from: number, to: number) => stop('sill', from, to, v(0, 0, 0), n(-0.3, -0.22, -0.92), n(-0.1, 0.96, -0.24), n(-1, 0, 0.2));
const LAP = (from: number, to: number) => stop('body', from, to, v(-0.12, -0.54, -0.13), n(0.12, -0.45, -0.88), n(-0.15, 0.86, -0.48), n(-0.6, -0.8, 0.2));
const SIDE = (from: number, to: number) => stop('body', from, to, v(-0.27, -0.7, 0.06), n(0.02, -1, -0.15), n(-1, 0, 0.1), n(-0.35, -0.1, 0.95));
/** [the far (right) hand's, the near (left) hand's] */
const OUT = [[LAP(0.31, 0.58), SIDE(0.68, 0.98)], [DOOR(0.03, 0.22), SILL(0.31, 0.6), SIDE(0.66, 0.98)]];
const BACK = [[LAP(0.03, 0.4), SIDE(0.45, 0.88)], [SILL(0.03, 0.4), SIDE(0.5, 0.92)]];
/** the share of the way to its first stop by which a hand has opened off the rim */
const OPEN_BY = 0.7;
/** a hand on its way down by the body lets its fingers drop this much sooner than it gets there */
const DROP = 1.5;

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const UP = v(0, 1, 0), Y = new THREE.Quaternion(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), X = v(0, 0, 0), Yv = v(0, 0, 0), Zv = v(0, 0, 0), L = v(0, 0, 0), B = v(0, 0, 0), P = v(0, 0, 0);

/** a point of the body, from where it was in the seat */
export const withBody = (p: THREE.Vector3, s: ArmStep) => p.sub(s.eye).applyQuaternion(Y.setFromAxisAngle(UP, s.yaw)).add(s.eye).add(s.moved);

/** the frame a hand lies in: x along it (wrist to knuckles), y toward its back */
export function handBasis(len: THREE.Vector3, back: THREE.Vector3, out: THREE.Quaternion) {
  X.copy(len).normalize(); Zv.crossVectors(X, back).normalize(); Yv.crossVectors(Zv, X);
  return out.setFromRotationMatrix(M.makeBasis(X, Yv, Zv));
}

/**
 * One hand this frame. `wrist` and `hand` (the hand's frame, handBasis) come in as the wheel has them and go out where the
 * step has them; `palm` is how far the palm's middle is from the wrist, along the hand and under it (m). Returns how far
 * the hand has opened off the rim (0 on it .. 1), and turns `pole` to where the elbow goes.
 */
export function stepHand(side: number, s: ArmStep, palm: [number, number], wrist: THREE.Vector3, hand: THREE.Quaternion, pole: THREE.Vector3) {
  const plan = (s.back ? BACK : OUT)[side], m = side ? 1 : -1;
  for (const t of plan) {
    const x = (s.turn - t.from) / (t.to - t.from), w = ease(x);
    if (!w) continue;
    const flat = t.on === 'sill' ? s.flat : undefined; L.copy(flat ? flat.len : t.len); L.x *= m; B.copy(t.back); B.x *= m; P.copy(t.at); P.x *= m;
    if (t.on === 'door') { P.add(s.pull).applyMatrix4(s.leaf); L.transformDirection(s.leaf); B.transformDirection(s.leaf); }
    else if (t.on === 'sill') { P.add(s.sill); if (flat) P.y += flat.up; }
    else { P.add(s.eye); withBody(P, s); L.applyQuaternion(Y); B.applyQuaternion(Y); }
    P.addScaledVector(L.normalize(), -palm[0]).addScaledVector(B.normalize(), palm[1]);
    // (the target on the hand's own side of the two quaternions a turn has: slerp lands on it as it is given, and the forearm,
    // which takes half the hand's twist, spun half a turn in one frame where the sign changed)
    if (hand.dot(handBasis(L, B, Q)) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
    wrist.lerp(P, w); hand.slerp(Q, t.on === 'body' ? ease(x * DROP) : w);
    P.copy(t.pole); P.x *= m; if (t.on === 'body') P.applyQuaternion(Y); pole.lerp(P, w);
  }
  return ease((s.turn - plan[0].from) / (plan[0].to - plan[0].from) / OPEN_BY);
}

/** how far a hand has gone from the wheel toward its first stop (0 on the rim .. 1 there, and from there on) */
export const offWheel = (side: number, s: ArmStep) => { const t = (s.back ? BACK : OUT)[side][0]; return ease((s.turn - t.from) / (t.to - t.from)); };

/** An arm leaves the picture whole and comes into it whole: with less of it left above the lower edge than this share of the picture's
 *  height (under a palm: 66 px of an upright phone's 739, 35 of a sideways one's 393) it is let go of and not drawn, so no lone
 *  fingertip stays at the edge (seen for a frame or two on v119, just before you were out of the car) */
export const PALM = 0.09;
const BRINK = 0.94;
/** how high up in the picture the highest of these points is, and the highest of those at its very side (0 its lower edge .. 1 its upper one; below 0: under it all). `at`: x, y,
 *  z of every point, `list` which of them, M from their frame into clip space. A point further out than BRINK of the picture's half width counts
 *  only when there is none further in: of a finger that just reaches in from the side nothing is seen yet */
export function highest(at: ArrayLike<number>, list: ArrayLike<number>, M: THREE.Matrix4) {
  const m = M.elements; let top = -1, edge = -1;
  for (let k = 0; k < list.length; k++) {
    const i = list[k] * 3, x = at[i], y = at[i + 1], z = at[i + 2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const off = Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) / w; if (!(w > 0.03 && off < 1)) continue;
    const up = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w + 1) / 2; if (off < BRINK) top = Math.max(top, up); else edge = Math.max(edge, up);
  }
  return [top, edge];
}
