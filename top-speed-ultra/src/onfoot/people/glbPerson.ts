// A cast member from an authored GLB instead of the builder's distance fields: the same Person interface, so the
// picker, the venues and the clip layer take either. The design, the bone map and the rest rules are in
// control/chad/OC_Chad_Development/04_Output/05_Rig_Skinning_Runtime.md.
//
// The contract a character GLB must meet (checked here; a file that fails is refused and the caller keeps the
// code-built person):
//   - the builder's 26 bones (body.ts BONES), by name, with the builder's parents (PARENT);
//   - the REST RULE: every joint node has a translation only (identity rotation, unit scale), in the builder's frame
//     (metres, +y up, facing +z, +x the person's LEFT, feet on y = 0). The builder's clips are rotations about those
//     body axes in the rest pose, so they then drive the GLB's bones unchanged: the same Animator, and the bar's
//     ClipLayer (which finds the bones by name), with no retarget table;
//   - one or more skinned meshes bound to that skeleton, named ..._L0, ..._L1, ..._L2 when a file carries several
//     levels of detail; anything else parented to a bone (the sunglasses on `head`) rides along rigidly.
//
// The rest pose is the asset's own (Chad's arms hang 10.3 degrees out, not the builder's 42): the Animator reads the
// rest angles from the rig it is given, so `rig` here is the builder's rig for this body with the joints, the arm and
// leg rest angles and the limb lengths MEASURED FROM THE GLB.
//
// What a GLB person does not have: the builder's face (morphs, lids, eyes, teeth). say() and setExpression() still
// run the face's timing, so the hands gesture with the speech, but the mouth does not move (Chad's GLB head is a
// fixed-eyewear head: the sunglasses are part of it and there are no eyes under them).
import * as THREE from 'three';
import { buildRig, Rig, B, BONES, PARENT } from './body';
import { Animator } from './anim';
import { FaceController } from './face';
import { PersonOptions } from './params';
import { V3, sub, len, norm } from './math';
import type { Person } from './person';
import { GlbAsset, instantiate, retainGlb, releaseGlb } from '../../assets3d/glb';

const EPS = 1e-3;

/** the bones of a GLB scene in the builder's order, or why it can't be used */
export function glbBones(root: THREE.Object3D): { bones: THREE.Bone[] } | { error: string } {
  const bones: THREE.Bone[] = [];
  for (const n of BONES) {
    const b = root.getObjectByName(n) as THREE.Bone | undefined;
    if (!b || !b.isBone) return { error: `no bone named ${n}` };
    bones.push(b);
  }
  for (let i = 0; i < BONES.length; i++) {
    const b = bones[i], p = PARENT[i];
    if (p >= 0 && b.parent !== bones[p]) return { error: `${BONES[i]}'s parent is ${b.parent?.name ?? 'nothing'}, not ${BONES[p]}` };
    const q = b.quaternion, s = b.scale;
    if (Math.abs(q.x) > EPS || Math.abs(q.y) > EPS || Math.abs(q.z) > EPS || Math.abs(Math.abs(q.w) - 1) > EPS) return { error: `${BONES[i]} has a rest rotation (the rest rule: translation only)` };
    if (Math.abs(s.x - 1) > EPS || Math.abs(s.y - 1) > EPS || Math.abs(s.z - 1) > EPS) return { error: `${BONES[i]} has a rest scale` };
  }
  return { bones };
}

/** the builder's rig for this body, with what the Animator and the clips read taken from the GLB's own skeleton */
export function glbRig(o: PersonOptions, J: V3[]): Rig {
  const base = buildRig(o.body, o.face, 0);
  const ang = (a: V3, b: V3) => Math.atan2(Math.abs(b[0] - a[0]), a[1] - b[1]);   // from straight down, in the frontal plane
  const armAngle = (ang(J[B.armL], J[B.foreL]) + ang(J[B.armR], J[B.foreR])) / 2;
  const legAngle = (ang(J[B.thighL], J[B.shinL]) + ang(J[B.thighR], J[B.shinR])) / 2;
  const d = (a: number, b: number) => len(sub(J[a], J[b]));
  return {
    ...base, joints: J, armAngle, legAngle, heel: 0, pitch: 0, toeBend: 0,
    dims: { ...base.dims, hipY: J[B.thighL][1], kneeY: J[B.shinL][1], ankleY: J[B.footL][1], shoulderY: J[B.armL][1], shoulderX: J[B.armL][0], upperArm: d(B.armL, B.foreL), foreArm: d(B.foreL, B.handL), thigh: d(B.thighL, B.shinL), shin: d(B.shinL, B.footL) },
    limb: { ...base.limb, sh: J[B.armL], el: J[B.foreL], wr: J[B.handL], hip: J[B.thighL], knee: J[B.shinL], ankle: J[B.footL], toe: J[B.toeL], dU: norm(sub(J[B.foreL], J[B.armL])), dFore: norm(sub(J[B.handL], J[B.foreL])), dL: norm(sub(J[B.shinL], J[B.thighL])) },
  };
}

export interface GlbPersonInfo { asset: string; levels: number; fileBytes: number; geometryMB: number; textureMB: number; armAngleDeg: number; legAngleDeg: number; attachments: string[] }

/**
 * A person from a loaded character GLB, or null with the reason logged when the file breaks the contract.
 * Levels of detail: the file's own meshes (L0 nearest); setLod(n) shows level min(n, last). Each level is its own
 * group, the far ones holding a mesh named `lod1` / `lod2` as the builder's do, because the venues look those up by
 * name for the avatar's shadow caster.
 */
export function buildGlbPerson(o: PersonOptions, asset: GlbAsset): Person | null {
  const t0 = performance.now();
  const root = instantiate(asset);
  const found = glbBones(root);
  if ('error' in found) { console.warn(`glb person ${asset.key}: ${found.error}; using the code-built person`); return null; }
  const bones = found.bones;
  const source: THREE.SkinnedMesh[] = [];
  root.traverse((m) => { if ((m as THREE.SkinnedMesh).isSkinnedMesh) source.push(m as THREE.SkinnedMesh); });
  if (!source.length) { console.warn(`glb person ${asset.key}: no skinned mesh; using the code-built person`); return null; }
  // levels by the _L<k> suffix; a level is every skinned mesh that carries it (a body of several materials loads as
  // several meshes: skin, hair, wool, shoes). A file whose meshes have no suffix is one level
  const levelOf = (m: THREE.Object3D) => { for (let o: THREE.Object3D | null = m; o && o !== root; o = o.parent) { const k = /_L(\d)(?:_\d+)?$/.exec(o.name); if (k) return Number(k[1]); } return 0; };
  const byLevel = new Map<number, THREE.SkinnedMesh[]>();
  for (const m of source) { const k = levelOf(m); byLevel.set(k, [...(byLevel.get(k) ?? []), m]); }
  const levels = [...byLevel.keys()].sort((x, y) => x - y).map((k) => byLevel.get(k)!);
  const group = new THREE.Group();
  group.name = o.name ?? `person-${o.seed}`;
  group.userData.glb = asset.key;
  group.add(root);
  root.updateMatrixWorld(true);
  const J: V3[] = bones.map((b) => { const p = b.getWorldPosition(new THREE.Vector3()); return [p.x, p.y, p.z]; });
  const rig = glbRig(o, J);
  const rest = bones.map((b) => b.position.clone());
  const anim = new Animator(rig, o.body, o.seed);
  const face = new FaceController(o.seed);
  // what rides on a bone rigidly (the sunglasses on the head)
  const attachments: THREE.Object3D[] = [];
  for (const b of bones) for (const c of b.children) if (!(c as THREE.Bone).isBone) attachments.push(c);
  for (const a of attachments) a.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.frustumCulled = false; } });
  // the levels: each its own group, built from the file's meshes; the file's own mesh nodes are taken out of the scene
  const skeleton = source[0].skeleton;
  const lods: (THREE.Group | null)[] = [null, null, null];
  const buildLod = (n: number) => {
    const g = new THREE.Group(); g.name = 'glb-lod' + n;
    // (the first mesh of a far level is named lod1 / lod2, as the builder's one far mesh is: the venues look the avatar's
    // shadow caster up by that name)
    levels[Math.min(n, levels.length - 1)].forEach((src, i) => {
      const m = new THREE.SkinnedMesh(src.geometry, src.material);
      m.name = n === 0 ? 'glb-body' + (i ? '-' + i : '') : 'lod' + n + (i ? '-' + i : '');
      m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      m.bind(skeleton, src.bindMatrix);
    });
    group.add(g);
    return g;
  };
  for (const s of source) s.removeFromParent();
  let lod = -1;
  const eye = (root.getObjectByName('chad') ?? root).userData?.oc?.eyes as number[] | undefined;
  const eyeLocal = eye ? new THREE.Vector3(eye[0] - J[B.head][0], eye[1] - J[B.head][1], eye[2] - J[B.head][2]) : new THREE.Vector3(0, 0.085 * rig.s, 0.09 * rig.s);
  retainGlb(asset);
  const buildMs: Record<string, number> = { glb: Math.round(performance.now() - t0), fetch: asset.ms.fetch, parse: asset.ms.parse };
  const info: GlbPersonInfo = { asset: asset.key, levels: levels.length, fileBytes: asset.fileBytes, geometryMB: +(asset.geometryBytes / 1048576).toFixed(2), textureMB: +(asset.textureBytes / 1048576).toFixed(2), armAngleDeg: +(rig.armAngle * 180 / Math.PI).toFixed(2), legAngleDeg: +(rig.legAngle * 180 / Math.PI).toFixed(2), attachments: attachments.map((a) => a.name) };
  group.userData.glbInfo = info;
  let dead = false;
  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) { face.setExpression(name, w); if (name === 'laugh') anim.play('laugh'); },
    say(line, seconds) { face.say(line, seconds); },
    lookAt(target) { anim.lookTarget = target ? target.clone() : null; },
    play(a) { anim.play(a); },
    update(dt) {
      const aim = anim.update(dt, bones, rest, (out) => bones[B.head].getWorldPosition(out), group);
      face.update(dt, anim.lookTarget ? aim : null);
      anim.talkAmount += (face.speaking - anim.talkAmount) * Math.min(1, dt * 4);
    },
    setLod(n) {
      if (n === lod) return;
      if (!lods[n]) lods[n] = buildLod(n);
      lods.forEach((g, i) => { if (g) g.visible = i === n; });
      lod = n;
    },
    eyes(out = new THREE.Vector3()) {
      const hb = bones[B.head];
      hb.updateWorldMatrix(true, false);
      return out.copy(eyeLocal).applyMatrix4(hb.matrixWorld);
    },
    stats() {
      let tris = 0, calls = 0;
      const count = (m: THREE.Object3D) => { const ge = (m as THREE.Mesh).geometry; if ((m as THREE.Mesh).isMesh && ge) { tris += (ge.index ? ge.index.count : ge.attributes.position.count) / 3; calls++; } };
      lods[lod]?.traverse(count);
      for (const a of attachments) if (a.visible) a.traverse(count);
      return { lod, tris: Math.round(tris), calls, buildMs };
    },
    dispose() {
      if (dead) return;
      dead = true;
      // the geometry and the textures are the cached asset's; this person owns its materials and its skeleton
      group.traverse((m) => { const mat = (m as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) x.dispose(); });
      skeleton.dispose();
      releaseGlb(asset);
    },
  };
  p.setLod(o.lod ?? 1);
  p.update(0);
  return p;
}
