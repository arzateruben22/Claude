// What a sculpted hand (every character a player can be has them: figure-hands.ts) is doing, for whoever poses an arm or puts a thing in it. Everyone else's
// blocky hands have no fingers to lay: for them all of this is nothing, and a held thing stays where it always was.
import * as THREE from 'three';

export type HandPoseName = 'rest' | 'open' | 'hip' | 'lap' | 'cup' | 'bowl' | 'phone' | 'stick' | 'pinch' | 'fist' | 'point' | 'peace' | 'thumb-up';
/** this hand lies this way for now: said again every frame it is so (it lasts two) */
export function holds(hand: THREE.Object3D | null | undefined, as: HandPoseName) { const u = hand?.userData; if (!u?.palmWay) return; if (u.holds) { u.holds.as = as; u.holds.left = 2; } else u.holds = { as, left: 2 }; }
const q = new THREE.Quaternion(), v = new THREE.Vector3();
/** a hand turned palm up under a plate or a paper boat: half the turn in the wrist, half in the forearm, as an arm does it */
function palmUp(hand: THREE.Object3D, u: Record<string, unknown>) { const d = u.palmAt as THREE.Vector3, s = u.side as number; hand.quaternion.setFromAxisAngle(v.copy(d).normalize(), s * 0.72); const f = hand.parent; if (f && u.turned !== f.quaternion.w) { f.quaternion.multiply(q.setFromAxisAngle(v, s * 0.72)); u.turned = f.quaternion.w; } hand.updateWorldMatrix(true, false); }
/** the middle of a thing `r` across held against this hand's palm, the fingers closed round it, in the world (a `bowl` lies on the palm turned up: a point `r` over it); false: a blocky hand, `out` as it was. The hand's own world matrix must be up to date. */
export function gripAt(hand: THREE.Object3D | null | undefined, as: HandPoseName, r: number, out: THREE.Vector3): boolean {
  const u = hand?.userData; if (!hand || !u?.palmWay) return false; holds(hand, as);
  if (as === 'bowl') { palmUp(hand, u); hand.matrixWorld.decompose(out, q, v); out.add(v.copy(u.palmAt as THREE.Vector3).addScaledVector(u.palmWay as THREE.Vector3, u.palm as number).applyQuaternion(q)); out.y += r; return true; }
  hand.matrixWorld.decompose(out, q, v); out.add(v.copy(u.palmAt as THREE.Vector3).addScaledVector(u.palmWay as THREE.Vector3, (u.palm as number) + r + 0.001).applyQuaternion(q)); return true;
}
