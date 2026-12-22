// (owner, 2026-12-21: "make sure npcs aren't gliding when walking and actually have a walking animation with their
// feet") What the walking checks read off a drawn frame: every person drawn (a skinned body, at any LOD, or a flat
// card/impostor, which has no legs), where they stand, how far from the camera, their leg and arm joints (the local
// rotations the animator writes) and both feet in the world. tests/onfoot-talkwalk.mjs samples this over a run of
// fixed-step frames on both venues and fails a figure that moves without its legs moving, or whose planted foot
// slides. Read-only: it changes nothing it looks at. Both pages expose it as __onfoot.stepFrames(...).
import * as THREE from 'three';

export interface FigureSample {
  /** stable for the person while they keep the same body (a skeleton's holder) or the same card (venue id) */
  id: string;
  kind: 'body' | 'flat';
  x: number; z: number; dist: number;
  /** thighs, shins, upper arms: local quaternions (16 numbers); empty for a flat card */
  legs: number[];
  /** the feet in the world: [lx, ly, lz, rx, ry, rz]; empty for a flat card */
  feet: number[];
  /** who it is, where the venue knows (its id, what they're doing, their clip) */
  who?: string;
  /** seated (0 to 1): a body carried along a bench or onto a seat sits, it doesn't walk */
  sit?: number;
}
export interface FlatFigure { id: string | number; x: number; z: number; who?: string }

const _v = new THREE.Vector3();
const LEGS = ['thighL', 'shinL', 'thighR', 'shinR'] as const;
const ARMS = ['armL', 'armR'] as const;
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;

/** every figure drawn in the scene now (call after the frame's render, when the bones' world matrices are fresh) */
export function sampleFigures(scene: THREE.Object3D, camera: THREE.Camera, flats: Iterable<FlatFigure>, who?: Map<THREE.Object3D, string>, seated?: Map<THREE.Object3D, () => number>): FigureSample[] {
  const out: FigureSample[] = [], seen = new Set<THREE.Skeleton>(), cp = camera.position;
  scene.traverseVisible((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.skeleton || seen.has(m.skeleton)) return;
    const sk = m.skeleton; seen.add(sk);
    const fL = sk.getBoneByName('footL'), fR = sk.getBoneByName('footR');
    if (!fL || !fR) return;
    // (where the body is drawn: the root bone, which carries a sit, a stand or a turn the animator is easing, not the
    // group the venue places)
    const holder = sk.bones[0].parent ?? sk.bones[0];
    sk.bones[0].getWorldPosition(_v);
    const x = _v.x, z = _v.z, legs: number[] = [];
    for (const n of [...LEGS, ...ARMS]) { const b = sk.getBoneByName(n); if (b) legs.push(r4(b.quaternion.x), r4(b.quaternion.y), r4(b.quaternion.z), r4(b.quaternion.w)); }
    const feet: number[] = [];
    for (const f of [fL, fR]) { f.getWorldPosition(_v); feet.push(r4(_v.x), r4(_v.y), r4(_v.z)); }
    let w: string | undefined, sf: (() => number) | undefined;
    for (let o: THREE.Object3D | null = holder; o && (w === undefined || sf === undefined); o = o.parent) { w ??= who?.get(o); sf ??= seated?.get(o); }
    out.push({ sit: sf ? r4(sf()) : 0, id: 'b:' + holder.uuid.slice(0, 8), kind: 'body', x: r4(x), z: r4(z), dist: r4(Math.hypot(x - cp.x, z - cp.z)), legs, feet, who: w });
  });
  for (const f of flats) out.push({ id: 'f:' + f.id, kind: 'flat', x: r4(f.x), z: r4(f.z), dist: r4(Math.hypot(f.x - cp.x, f.z - cp.z)), legs: [], feet: [], who: f.who });
  return out;
}
