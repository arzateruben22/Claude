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
  _t.setFromAxisAngle(ax.set(0, 0, 1), s * lower * 0.8).multiply(q.setFromAxisAngle(ax.set(1, 0, 0), (-14 - 26 * sip) * DEG)).multiply(q.setFromAxisAngle(ax.set(0, 1, 0), s * (turn + 10 * sip) * DEG));
  arm.quaternion.slerp(_t, k);
  _t.setFromAxisAngle(ax.set(Math.cos(a), -s * Math.sin(a), 0), (-80 - 52 * sip) * DEG);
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
  holdArm(p, side, k, q, ax, 0.2 * (p.seated?.() ?? 0), arm, fore, hand, -4 + 22 * wide); if (side === 'R') level(hand, k, q, ax);
}
const WIDE = [0.12, 0.2];
/** your two hands with what is in them, after your clips each frame (2026-12-28): the glass in the right, the basket in the left, eased
 *  in and out over a quarter second, out in front of you, over a lap or beside a hip, never in them. A sip, a toast or a gulp of water
 *  (the `drink` clip) takes the glass to your mouth and back: how far comes from the clip itself, whoever started it */
export class Holding {
  private of: Person | null = null; private k = [0, 0]; private bones: (THREE.Object3D | null)[][] = [];
  private q = new THREE.Quaternion(); private ax = new THREE.Vector3();
  step(p: Person, dt: number, glass: boolean, basket: boolean, clips: ClipLayer) {
    if (this.of !== p) { this.of = p; this.k[0] = this.k[1] = 0; this.bones = SIDES.map((s) => ['arm', 'fore', 'hand'].map((n) => p.group.getObjectByName(n + s) ?? null)); }
    for (let i = 0; i < 2; i++) {
      const u = this.k[i] = clamp(this.k[i] + ((i ? basket : glass) ? dt : -dt) / 0.25, 0, 1); if (u <= 0) continue;
      const up = i ? 0 : clips.sipping(p), [arm, fore, hand] = this.bones[i];
      carry(p, SIDES[i], u * u * (3 - 2 * u) * (1 - up), this.q, this.ax, arm, fore, hand);
    }
  }
}
const SIDES = ['R', 'L'] as const;
