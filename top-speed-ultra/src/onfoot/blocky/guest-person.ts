// buildGuest: a guest (guests/wardrobe.ts: their own hair, face and clothes) as a blocky figure behind the people
// builder's Person interface, the way buildBlocky (person.ts) builds one of the eight: the same skeleton, animator and
// coarse-level material, one skinned mesh a level of detail, one draw call each. What differs is the face: no atlas cell
// of their own, but five parts of the guests' sheet laid over their skin by the material (guest-faces.ts), so a blink,
// a spoken line and heart eyes are a change of two numbers shared by every level of the person (and by the patio body
// Diamond Boulevard builds off the main thread), not a walk over the face's vertices.
import { Utterance } from '../people/utterance';
import * as THREE from 'three';
import { B } from '../people/body';
import { makeSkeleton } from '../people/skeleton';
import { Animator } from '../people/anim';
import { regularSeed } from '../people/strideStyle';
import { lodMaterial } from '../people/lod';
import type { Person } from '../people/person';
import type { PersonOptions } from '../people/params';
import { blockyRig } from './figure';
import { uniformOf } from './person';
import { frameOf, guestLayout, buildGuestFigure } from './guest-figure';
import { packBody } from './pack';
import { faceUniforms, setMood, withFace, GUEST_EYES_V, type FaceU } from './guest-faces';
import type { GuestLook } from '../guests/wardrobe';

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

/** a guest's material at any level: the coarse-level material with their face on it (`u`: the person's one set of face
 *  numbers; Diamond Boulevard's patio body, attached later, takes the same set from `group.userData.faceU`) */
export function guestMaterial(u: FaceU) { const m = withFace(lodMaterial(), u); m.name = 'guest'; return m; }

export function buildGuest(o: PersonOptions, g: GuestLook): Person {
  const t0 = performance.now();
  const uni = uniformOf(o);
  const L = frameOf(g), y = guestLayout(g), rig = blockyRig(L, y);
  const sk = makeSkeleton(rig);
  const group = new THREE.Group();
  group.name = o.name ?? `guest-${o.seed}`;
  group.add(sk.root);
  const U = faceUniforms(g);
  group.userData.guest = o.name ?? ''; group.userData.faceU = U;
  const buildMs: Record<string, number> = { rig: Math.round(performance.now() - t0) };
  const timing=regularSeed(group.userData.guest,o.seed);
  const anim = new Animator(rig, o.body, timing);
  const lods: (THREE.Group | null)[] = [null, null, null];
  const meshes: (THREE.SkinnedMesh | null)[] = [null, null, null];
  // (a material a level, as the cast's: a venue adds its own light to each level's material once)
  const mats: THREE.Material[] = [];
  let lod = -1;
  const eye: [number, number, number] = [0, y.headBase + GUEST_EYES_V * y.Hh, y.D / 2], headJ = rig.joints[B.head];

  const buildLod = (n: 0 | 1 | 2) => {
    const t1 = performance.now();
    const mb = buildGuestFigure(g, y, n, uni);
    const mat = guestMaterial(U); mats.push(mat);
    const m = new THREE.SkinnedMesh(packBody(mb.build()), mat);
    m.name = 'lod' + n;
    m.frustumCulled = false; m.castShadow = n < 2; m.receiveShadow = true;
    // (the checks read it: the face is laid on the head's front, these vertices)
    m.userData.faceDecal = mb.faceVerts.length;
    const G = new THREE.Group(); G.name = 'blocky-lod' + n; G.add(m);
    group.add(G);
    group.updateMatrixWorld(true);
    m.bind(sk.skeleton, new THREE.Matrix4());
    meshes[n] = m;
    buildMs[`lod${n}`] = Math.round(performance.now() - t1);
    return G;
  };
  // the skeleton's inverses from the rest pose, before any animation
  group.updateMatrixWorld(true);
  sk.skeleton.calculateInverses();

  // ---- the face: a blink now and then, the mouth open and shut while a line is spoken, open while laughing
  const speech = anim.voice = new Utterance(rnd(timing % 1000000 * 7 + 3));
  let expr = '', hearts = false, shown = 0;
  const face = () => {
    const shape = speech.active ? speech.shape : expr === 'laugh' ? 1 : 0;
    const open = shape > 0 && shape !== 6;
    U.glance.value.set(hearts ? 0 : speech.glance,speech.lift);
    const k = (hearts ? 16 : 0) | (speech.blink ? 8 : 0) | shape;
    if(k!==shown) { setMood(U,g,speech.blink,open,hearts,shape); shown=k; }
  };

  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) {
      if (name === 'hearts') { hearts = w > 0.05; group.userData.hearts = hearts; face(); return; }
      expr = name; anim.express(name); if (name === 'laugh') anim.play('laugh');
    },
    say(line, seconds) { speech.say(line,seconds); },
    speechShape() { return speech.shape; },
    hear(seconds) { speech.hear(seconds); },
    gesture(name, delay) { anim.signals.start(name,delay); },
    lookAt(target) { anim.lookTarget = target ? target.clone() : null; },
    play(a) { anim.play(a); },
    dance(shift, dip, lift) { anim.dance(sk.bones, sk.rest, group.rotation.y, shift, dip, lift); },
    rising() { return anim.transit === 2; },
    seated() { return anim.transit ? 1 : anim.seated; },
    update(dt) {
      speech.step(dt,group.rotation.y,group.userData.voiceLevel);
      anim.talkAmount += ((speech.active ? 1 : 0)-anim.talkAmount)*(1-Math.exp(-dt*5));
      anim.update(dt, sk.bones, sk.rest, p.eyes, group);
      face();
    },
    signature() { /* a guest wears no signature effect */ },
    setLod(n) {
      if (n === lod) return;
      if (!lods[n]) lods[n] = buildLod(n);
      lods.forEach((m, i) => { if (m) m.visible = i === n; });
      lod = n;
    },
    eyes(out = new THREE.Vector3()) {
      const hb = sk.bones[B.head];
      hb.updateWorldMatrix(true, false);
      return out.set(eye[0] - headJ[0], eye[1] - headJ[1], eye[2] - headJ[2]).applyMatrix4(hb.matrixWorld);
    },
    stats() {
      const gm = meshes[lod]?.geometry;
      return { lod, tris: gm ? Math.round((gm.index ? gm.index.count : gm.attributes.position.count) / 3) : 0, calls: gm ? 1 : 0, buildMs };
    },
    dispose() {
      group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); });
      for (const m of mats) m.dispose();
    },
  };
  p.setLod(o.lod ?? 1);
  p.update(0);
  return p;
}
