// The arm that holds a glass, a cup or a basket in front of the body (from lot57/npcs.ts, 2026-12-28, so that Vega & Vinnie's
// holds yours with it too, in either hand). The builders' skeletons all turn on the same rest-frame axes.
import * as THREE from 'three';
import type { Person } from '../people';
import type { ClipLayer } from './sim/clips';

const DEG = Math.PI / 180, _t = new THREE.Quaternion(), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** one arm into the hold, blended in by k: the upper arm lowered from the rest pose as the builder's stance does, a little forward,
 *  turned in (so the bent forearm comes across in front of the hip); the elbow bent about 80 degrees; the wrist straight. `sip`
 *  brings it up. The left is the right's mirror image */
export function holdArm(p: Person, side: 'R' | 'L', k: number, q: THREE.Quaternion, ax: THREE.Vector3, sip: number, arm: THREE.Object3D | null, fore: THREE.Object3D | null, hand: THREE.Object3D | null, turn = 18) {
  if (!arm || !fore || !hand || k <= 0) return;
  const body = p.options.body, a = p.rig.armAngle, s = side === 'R' ? 1 : -1;
  const heavy = clamp((body.fat - 0.55) / 0.45, 0, 1), out = (7 + 11 * heavy + 6 * clamp(body.muscle - 0.6, 0, 1)) * DEG, lower = a - out;
  // (arms of one's own, longer than everybody's (Chad, blocky/spec.ts `frame`): the elbow further back and bent more, or the glass is held out as if offered)
  const own = p.group.userData.carry as { back: number; bend: number } | undefined;
  _t.setFromAxisAngle(ax.set(0, 0, 1), s * lower * 0.8).multiply(q.setFromAxisAngle(ax.set(1, 0, 0), (-14 + (own ? own.back : 0) - 26 * sip) * DEG)).multiply(q.setFromAxisAngle(ax.set(0, 1, 0), s * (turn + 10 * sip) * DEG));
  arm.quaternion.slerp(_t, k);
  _t.setFromAxisAngle(ax.set(Math.cos(a), -s * Math.sin(a), 0), (-80 - (own ? own.bend : 0) - 52 * sip) * DEG);
  fore.quaternion.slerp(_t, k);
  hand.quaternion.slerp(q.set(0, 0, 0, 1), k);
}
const UP = new THREE.Vector3(), _w = new THREE.Quaternion();
/** the wrist turned so what the hand is closed round stands upright, as a full glass does: the fingers go round it, not through it */
function level(hand: THREE.Object3D | null, k: number, q: THREE.Quaternion, ax: THREE.Vector3) {
  if (!hand || k <= 0) return;
  hand.updateWorldMatrix(true, false); hand.getWorldQuaternion(q);
  // (the hand's own front is up when the forearm is level: that onto the world's up, in the hand's frame; as far as a wrist goes)
  ax.set(0, 0, 1); UP.set(0, 1, 0).applyQuaternion(q.invert()); _w.setFromUnitVectors(ax, UP);
  const turn = 2 * Math.acos(Math.min(1, Math.abs(_w.w))), most = 40 * DEG; hand.quaternion.multiply(q.set(0, 0, 0, 1).slerp(_w, k * Math.min(1, most / Math.max(turn, 1e-4))));
}
/** your own arm with a glass (right) or a basket (left) in it: held out, a little higher over a lap, the glass upright. Shoulders as
 *  narrow as Luna's turn in less, or the one hand's basket would sit on the other's glass */
export function carry(p: Person, side: 'R' | 'L', k: number, q: THREE.Quaternion, ax: THREE.Vector3, arm: THREE.Object3D | null, fore: THREE.Object3D | null, hand: THREE.Object3D | null) {
  const wide = clamp((Math.abs(arm?.position.x ?? 1) + Math.abs(arm?.parent?.position.x ?? 0) - WIDE[0]) / (WIDE[1] - WIDE[0]), 0, 1);
  const sat = p.seated?.() ?? 0, out = (1 - sat) * (1 - wide); holdArm(p, side, k, q, ax, 0.2 * sat, arm, fore, hand, -4 + 22 * wide - OUT.turn * out);
  if (arm && out > 0) arm.quaternion.premultiply(q.setFromAxisAngle(ax.set(0, 0, 1), (side === 'R' ? -1 : 1) * OUT.elbow * DEG * out * k)); if (side === 'R') level(hand, k, q, ax);
}
const WIDE = [0.12, 0.2];
/** on her feet someone as narrow as Luna carries both further out, the elbow a little and the hand more (degrees), so they show beside
 *  her from behind. (Tried on the wide builds: far enough out to show past their arms, it looks wrong from the front) */
export const OUT = { turn: 36, elbow: 6 };
/** a glass's own shape (sim/held.ts): held this far over its foot, the rim this far over that, as wide as this */
export const GLASS = { grip: 0.07, rim: 0.065, r: 0.04 };
const X = Array.from({ length: 18 }, () => new THREE.Vector3()), Q = Array.from({ length: 6 }, () => new THREE.Quaternion()), _m = new THREE.Matrix4();
/** the turn that takes one pair of directions (the second is squared to the first) onto another */
function turnOf(a: THREE.Vector3, b: THREE.Vector3, a2: THREE.Vector3, b2: THREE.Vector3, out: THREE.Quaternion) {
  const n = X[10].crossVectors(a, b).normalize(), o = X[11].crossVectors(n, a); out.setFromRotationMatrix(_m.makeBasis(a, o, n)).invert();
  n.crossVectors(a2, b2).normalize(); o.crossVectors(n, a2); return out.premultiply(Q[5].setFromRotationMatrix(_m.makeBasis(a2, o, n)));
}
/** the right arm with the glass at the lips: the rim's near edge on them, the glass tipped back by `tip`, the hand round it as the
 *  hold has it (its fingers across, its thumb to the rim), the elbow bent to reach, out to the side and down. Into Q[0..2]: arm, forearm, hand */
function atLips(p: Person, tip: number, arm: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D): boolean {
  const fing = hand.children.find((c) => c.name === 'fingR'), head = p.group.getObjectByName('head'); if (!p.mouth || !fing || !head || !arm.parent) return false;
  const [lips, fwd, up, axis, grip, S, ofs, wrist, elbow, along, , , out, pole, f0, z, t, w] = X, a = p.rig.armAngle, u = hand.userData;
  p.mouth(lips); head.getWorldQuaternion(Q[3]); fwd.set(0, 0, 1).applyQuaternion(Q[3]).setY(0).normalize(); up.set(0, 1, 0);
  axis.copy(up).multiplyScalar(Math.cos(tip)).addScaledVector(fwd, -Math.sin(tip));
  // (from the lips to the middle of the rim, then down the glass to where the hand is; 4 mm clear of the skin)
  grip.copy(lips).addScaledVector(fwd, 0.004 + GLASS.r * Math.cos(tip)).addScaledVector(up, GLASS.r * Math.sin(tip)).addScaledVector(axis, -GLASS.rim);
  if (u.palmWay) ofs.copy(u.palmAt as THREE.Vector3).addScaledVector(u.palmWay as THREE.Vector3, (u.palm as number) + 0.04); else ofs.copy(fing.position).multiplyScalar(0.55);
  arm.parent.updateWorldMatrix(true, false); arm.getWorldPosition(S); arm.parent.getWorldQuaternion(Q[4]);
  const L1 = fore.position.length(), L2 = hand.position.length(); f0.copy(fing.position).normalize(); z.set(0, 0, 1);
  out.crossVectors(fwd, up);   // (to the right of whoever faces `fwd`)
  along.copy(out).multiplyScalar(-0.8).addScaledVector(fwd, -0.3).addScaledVector(up, 0.5).normalize();
  for (let i = 0; i < 8; i++) {
    // the hand: its thumb side along the glass, its fingers on from the forearm
    turnOf(z, f0, axis, t.copy(along).applyAxisAngle(axis, LIP.yaw), Q[2]);
    wrist.copy(grip).sub(w.copy(ofs).applyQuaternion(Q[2]));
    const D = w.subVectors(wrist, S).length(), d = clamp(D, Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.995); w.divideScalar(D);
    const c = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    pole.copy(out).multiplyScalar(LIP.out).addScaledVector(up, -LIP.down).addScaledVector(fwd, LIP.fwd); pole.addScaledVector(w, -pole.dot(w)).normalize();
    elbow.copy(S).addScaledVector(w, L1 * c).addScaledVector(pole, L1 * Math.sqrt(1 - c * c));
    along.copy(S).addScaledVector(w, d).sub(elbow).normalize();
  }
  // the arm's own frame: down the arm, and the hinge the elbow bends on
  const down = f0.copy(fore.position).normalize(), hinge = z.set(Math.cos(a), -Math.sin(a), 0), ud = t.subVectors(elbow, S).normalize(), hw = w.crossVectors(along, ud).normalize();
  turnOf(down, hinge, ud, hw, Q[0]); turnOf(elbow.copy(hand.position).normalize(), hinge, along, hw, Q[1]);
  Q[2].premultiply(Q[3].copy(Q[1]).invert()); Q[1].premultiply(Q[3].copy(Q[0]).invert());
  // (half of the turn about the forearm is the forearm's own)
  w.copy(hand.position).normalize(); if (Q[2].w < 0) Q[2].set(-Q[2].x, -Q[2].y, -Q[2].z, -Q[2].w); const tw = Math.atan2(Q[2].x * w.x + Q[2].y * w.y + Q[2].z * w.z, Q[2].w);
  Q[1].multiply(Q[3].setFromAxisAngle(w, tw)); Q[2].premultiply(Q[3].invert()); Q[0].premultiply(Q[4].invert());
  return true;
}
/** how the arm goes to the lips: the elbow's way (out, down, forward), and how far round the glass the hand is */
export const LIP = { out: 0.7, down: 0.9, fwd: 0, yaw: 1, tip: 42 * DEG };
/** an arm as it is, its wrist brought to `to` (in the world; as near as it reaches): the elbow bends more or less, then the whole arm turns
 *  on the shoulder, so the elbow stays on the side it was */
export function bring(arm: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, to: THREE.Vector3) {
  const [S, E, W, a, b, n, d] = X; hand.updateWorldMatrix(true, false); arm.getWorldPosition(S); fore.getWorldPosition(E); hand.getWorldPosition(W);
  a.subVectors(S, E); b.subVectors(W, E); const L1 = a.length(), L2 = b.length(), D = clamp(to.distanceTo(S), Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.99);
  n.crossVectors(a, b).normalize(); const more = Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1)) - a.angleTo(b);
  Q[0].setFromAxisAngle(n, more); W.copy(E).add(b.applyQuaternion(Q[0]));
  arm.getWorldQuaternion(Q[1]); fore.quaternion.premultiply(Q[2].copy(Q[1]).invert().multiply(Q[0]).multiply(Q[1]));
  Q[0].setFromUnitVectors(a.subVectors(W, S).normalize(), d.subVectors(to, S).normalize()); arm.parent!.getWorldQuaternion(Q[1]);
  arm.quaternion.premultiply(Q[2].copy(Q[1]).invert().multiply(Q[0]).multiply(Q[1]));
}
/** a bite out of the basket: you bow to it (the back, then the head) and it comes up under your chin: the wrist this far from the lips
 *  (forward, down, to the side). The right hand stays where it is, with the glass or without */
export const BITE = { chest: 7 * DEG, head: 13 * DEG, fwd: 0.1, down: 0.15, side: 0.09 };
/** the middle of what the right hand holds, in the world (its matrix up to date) */
function gripOf(hand: THREE.Object3D, out: THREE.Vector3) {
  const u = hand.userData, f = hand.children.find((c) => c.name === 'fingR');
  if (u.palmWay) out.copy(u.palmAt as THREE.Vector3).addScaledVector(u.palmWay as THREE.Vector3, (u.palm as number) + 0.04); else if (f) out.copy(f.position).multiplyScalar(0.55); else out.set(0, 0, 0);
  return out.applyMatrix4(hand.matrixWorld);
}
/** over a table: how wide glass and basket are with the hand, how far under the middle of the grip each may come to the top, and how far
 *  along from the wrist the basket is */
export const REST = { on: 0.12, wide: [0.1, 0.13], under: [GLASS.grip + 0.012, 0.085] };
/** how long setting the glass down takes */
export const SET_S = 0.6;
/** your two hands with what is in them, after your clips each frame (2026-12-28): the glass in the right, the basket in the left, eased
 *  in and out over a quarter second, out in front of you, over a lap or beside a hip, never in them. A sip, a toast or a gulp of water
 *  (the `drink` clip) takes the rim to your lips, tips the glass and brings it back: how far comes from the clip itself, whoever started it */
export class Holding {
  private of: Person | null = null; private k = [0, 0]; private rise = [0, 0]; private way = [0, 0]; private bones: (THREE.Object3D | null)[][] = []; private head: THREE.Object3D | null = null; private chest: THREE.Object3D | null = null;
  private q = new THREE.Quaternion(); private ax = new THREE.Vector3(); private to = new THREE.Vector3(); private aim = new THREE.Vector3();
  /** how the glass leans now, in the world (nothing: it stands upright) */
  readonly lean = new THREE.Quaternion();
  /** where the glass is being set down (its foot, in the world), and how far the arm has got there: over in SET_S, back as the hand lets go */
  put: THREE.Vector3 | null = null; private spot = new THREE.Vector3(); private down = 0;
  /** the basket's wrist `k` of the way to its place under the mouth */
  private lift(p: Person, head: THREE.Object3D, k: number, arm: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D) {
    if (!p.mouth) return; const to = p.mouth(this.to), f = UP.set(0, 0, 1).applyQuaternion(head.getWorldQuaternion(this.q)).setY(0).normalize();
    to.addScaledVector(f, BITE.fwd); to.y -= BITE.down; to.x += f.z * BITE.side; to.z -= f.x * BITE.side;
    hand.updateWorldMatrix(true, false); bring(arm, fore, hand, to.lerp(hand.getWorldPosition(this.ax), 1 - k));
  }
  step(p: Person, dt: number, glass: boolean, basket: boolean, clips: ClipLayer, over?: (x: number, z: number, r: number) => number | null) {
    if (this.of !== p) { this.of = p; this.k[0] = this.k[1] = this.rise[0] = this.rise[1] = this.way[0] = this.way[1] = this.down = 0; this.bones = SIDES.map((s) => ['arm', 'fore', 'hand'].map((n) => p.group.getObjectByName(n + s) ?? null)); this.head = p.group.getObjectByName('head') ?? null; this.chest = p.group.getObjectByName('chest') ?? null; }
    this.lean.identity(); if (this.put) this.spot.copy(this.put); this.down = clamp(this.down + (this.put ? dt / SET_S : -dt / 0.5), 0, 1);
    // (a toast, a cheer or a joke can cut a sip or a bite short in one frame: the hand still takes a quarter second back)
    this.way[0] = Math.max(clips.sipping(p), this.way[0] - 4 * dt); this.way[1] = Math.max(clips.biting(p), this.way[1] - 4 * dt);
    if (glass && this.way[0] > clips.sipping(p)) this.head?.quaternion.multiply(this.q.setFromAxisAngle(this.ax.set(1, 0, 0), -12 * DEG * (this.way[0] - clips.sipping(p))));
    clips.boat(p, basket); const bite = basket ? this.way[1] * this.k[1] : 0, head = this.head;
    if (bite > 0) { this.chest?.quaternion.multiply(this.q.setFromAxisAngle(this.ax.set(1, 0, 0), BITE.chest * bite)); head?.quaternion.multiply(this.q.setFromAxisAngle(this.ax.set(1, 0, 0), BITE.head * bite)); }
    for (let i = 0; i < 2; i++) {
      const u = this.k[i] = clamp(this.k[i] + ((i ? basket : glass) ? dt / 0.25 : -dt / (!i && this.down > 0 ? 0.5 : 0.25)), 0, 1); if (u <= 0) continue;
      const e = u * u * (3 - 2 * u), up = i ? 0 : e * this.way[0], [arm, fore, hand] = this.bones[i];
      carry(p, SIDES[i], e, this.q, this.ax, arm, fore, hand);
      if (!arm || !fore || !hand) continue;
      // over a table: up until what is held (and the hand under the basket) is clear of its top
      if (over) {
        hand.updateWorldMatrix(true, false); const w = hand.getWorldPosition(this.to), at = this.ax;
        if (i) at.copy(hand.position).normalize().multiplyScalar(REST.on).applyQuaternion(fore.getWorldQuaternion(this.q)).add(w);
        else gripOf(hand, at);
        const top = over(at.x, at.z, REST.wide[i]);
        this.rise[i] += ((top === null ? 0 : Math.max(0, top - at.y + REST.under[i])) - this.rise[i]) * (1 - Math.exp(-7 * dt));
        if (this.rise[i] > 1e-4) { w.y += this.rise[i] * e; bring(arm, fore, hand, w); if (!i) level(hand, e, this.q, this.ax); }
      }
      if (i && bite > 0 && head) this.lift(p, head, bite, arm, fore, hand);
      if (!i && this.down > 0) for (let n = 0; n < 3; n++) {
        // (the hand turns as the arm goes: thrice is within a millimetre or two)
        if (!n) { hand.updateWorldMatrix(true, false); gripOf(hand, this.ax); const d = this.down * this.down * (3 - 2 * this.down); UP.copy(this.spot).setY(this.spot.y + GLASS.grip + 0.03 * Math.sin(Math.PI * d)); this.aim.lerpVectors(this.ax, UP, d); }
        hand.updateWorldMatrix(true, false); gripOf(hand, this.ax); hand.getWorldPosition(this.to).add(this.aim).sub(this.ax); bring(arm, fore, hand, this.to); level(hand, this.down, this.q, this.ax);
      }
      if (up <= 0) continue;
      // (upright until it is nearly there, then tipped)
      const t = clamp((up - 0.7) / 0.3, 0, 1), tip = LIP.tip * t * t * (3 - 2 * t); if (!atLips(p, tip, arm, fore, hand)) continue;
      arm.quaternion.slerp(Q[0], up); fore.quaternion.slerp(Q[1], up); hand.quaternion.slerp(Q[2], up);
      // (level all the way up, as a full glass is carried; from there it leans as the hand does)
      level(hand, 1 - t, this.q, this.ax); const l = clamp(up / 0.2, 0, 1);
      hand.updateWorldMatrix(true, false); hand.getWorldQuaternion(this.q); this.lean.setFromUnitVectors(UP.set(0, 1, 0), this.ax.set(0, 0, 1).applyQuaternion(this.q)); this.lean.slerp(this.q.identity(), 1 - l * l * (3 - 2 * l));
    }
  }
}
const SIDES = ['R', 'L'] as const;
