// buildBlocky: one of the eight as a blocky toy figure, behind the people builder's own Person interface
// (people/person.ts), so the venues, the picker and the tests use it exactly as they used the realistic builder:
// group, options, rig, setExpression, say, lookAt, play, update, setLod, eyes, stats, dispose. The skeleton, the
// animator and the coarse-level material are the people builder's own; the meshes are blocks (figure.ts), one skinned
// mesh a level of detail ('lod0', 'lod1', 'lod2'), each one draw call, its face a decal (faces.ts) that blinks and
// moves its mouth as the person talks.
import { Utterance } from '../people/utterance';
import { SpeechWindow } from './speech-window';
import * as THREE from 'three';
import { B } from '../people/body';
import { makeSkeleton } from '../people/skeleton';
import { Animator } from '../people/anim';
import { lodMaterial } from '../people/lod';
import type { Person } from '../people/person';
import type { PersonOptions } from '../people/params';
import { LOOKS } from './spec';
import { fitted } from '../../ultra/wardrobe/fit';
import { signature } from '../../ultra/wardrobe/signature';
import { clothClock, clothMaterial } from '../../ultra/wardrobe/cloth';
import { capeOf } from '../../ultra/wardrobe/tide';
import { layout, blockyRig, buildFigure, eyePoint, mouthPoint, inSuit, HAND_GROW, Uniform } from './figure';
import { faceAtlas, FaceId, FACE_IDS, ROW_V, ROW, faceRect, mouthOn, ATLAS_SIZE } from './faces';
import { MOUTH_V, SKIN_CELL } from './sculpt-skin';
import { sittingSkirt, SUIT_GROW, SUIT_SNUG } from './shape';
import { guestIdOf } from '../guests/guest';
import { handed, handsOnThighs, HandRig, FULL_SKIN } from './figure-hands';
import { hasRealHands } from './real-hands';

/** whose hands on foot are sculpted (owner, 2026-12-29: "I thought only Chad was gonna have hands"): the two whose bodies are; everyone made of blocks has block hands */
const REAL = new Set(['chad', 'luna']);

/** how arms of his own carry a glass (Chad, spec.ts `frame`): the upper arm this much further back and the elbow bent this much more, degrees */
const CARRY = { back: 16, bend: 24 };

/** the atlas's inputs: each character's skin and the head's front's shape (height over width) */
export function atlasSpecs() {
  const out = {} as Record<FaceId, { skin: number; aspect: number }>;
  for (const id of FACE_IDS) { const L = LOOKS[id], y = layout(L); out[id] = { skin: L.skin, aspect: y.Hh / y.W }; }
  return out;
}

/** a staff member's options (cast.ts staffPerson names them 'cast:<id>:staff', a guest of the staff 'guest:…:staff:…'): the uniform from their outfit */
export function uniformOf(o: PersonOptions): Uniform | null {
  // (a guest's name goes on after 'staff' with the skin and the top they were cast with, guests/guest.ts guestKey)
  if (!/:staff$/.test(o.name ?? '') && !guestIdOf(o)?.staff) return null;
  const top = o.outfit[0], tr = o.outfit.find((g) => g.kind === 'trousers' || g.kind === 'jeans'), sh = o.outfit.find((g) => g.kind === 'sneakers');
  return { kind: top?.kind ?? 'tee', color: top?.color ?? 0x333333, accent: top?.accent, trousers: tr?.color ?? 0x22252a, shoes: sh?.color ?? 0x161616, sole: sh?.accent ?? 0xf2f2f0 };
}

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

export function buildBlocky(o: PersonOptions, id: FaceId): Person {
  const t0 = performance.now();
  const uni = uniformOf(o), preview = !!o.wardrobePreview;
  // (the sculpted head is the character's own: a member of the crowd drawn from him, or him in a uniform, has the light block head)
  const own = fitted(LOOKS[id],uni ? undefined : o.wardrobe), L = own.sculpt && (uni || /:crowd$/.test(o.name ?? '')) ? { ...own, sculpt: false } : own, y = layout(L), rig = blockyRig(L, y);
  // (an outfit's fabrics and its moving parts; nothing of it on a figure in its own clothes)
  const cloth = L.pieces ? clothClock(/black_crown|muse_(ivory|wrap|ruby)|onyx_trousers|black_ivory|high_tide/.test(Object.values(L.pieces).join()), capeOf(y, L.pieces.top)) : null;
  const effects:ReturnType<typeof signature>[] = [];
  const sk = makeSkeleton(rig);
  // (whoever a player can be has the sculpted hands, with bones of their own: figure-hands.ts; a member of staff or of the crowd drawn
  // from them keeps the block hands, as every guest does)
  const sculpted = !uni && !/:crowd$/.test(o.name ?? '') && REAL.has(id) && hasRealHands(id), hands = sculpted ? new HandRig(id, sk.bones, rig.joints, rig.armAngle, sk.bones.length, L.sculpt ? (inSuit(L) ? SUIT_GROW : HAND_GROW) : 1, id === 'chad') : null;
  if (hands && L.sculpt && inSuit(L)) hands.snug = SUIT_SNUG;
  if (hands) sk.skeleton = new THREE.Skeleton([...sk.bones, ...hands.bones]);
  // (seated: whose hands lie on the thighs, and how free each is to)
  const resting = inSuit(L) && !uni, free = [1, 1];
  const group = new THREE.Group();
  group.name = o.name ?? `person-${o.seed}`;
  group.add(sk.root);
  group.userData.blocky = id;
  if (y.stance) group.userData.carry = CARRY;   // (his longer arms hold a glass closer: engine/hold-pose.ts)
  const buildMs: Record<string, number> = { rig: Math.round(performance.now() - t0) };
  const anim = new Animator(rig, o.body, o.seed); anim.hinge = L.id === 'chad'; anim.stance = resting ? y.stance ?? null : null;   // (his own suit only: on a block outfit close arms would stand in its coat)
  const lods: (THREE.Group | null)[] = [null, null, null];
  const faces: ({ mesh: THREE.SkinnedMesh; verts: number[]; base: number[] } | null)[] = [null, null, null];
  const mats: THREE.Material[] = [], skirts: (((sat: number) => void) | undefined)[] = [];
  let lod = -1, row = 0;
  let lipsOf: [number, number, number] | null = null;   // (measured when first asked: a sculpted face is there once it has been built)
  const rect = faceRect(id), m = SKIN_CELL.mouth;
  // This mouth is drawn in face units, centred at .17. End the
  // deformation below the nose at .285, even on the rounded vowel.
  const compact = id === 'mateo-reyes';
  const lips = L.sculpt
    ? new SpeechWindow((m.x+m.w*.5)/ATLAS_SIZE.w, 1-(m.y+m.h*.38)/ATLAS_SIZE.h, m.w*.5/ATLAS_SIZE.w, m.h*.36/ATLAS_SIZE.h)
    : new SpeechWindow((rect[0]+rect[2])*.5,rect[1]+(compact ? .175 : mouthOn(id,y.Hh/y.W))*(rect[3]-rect[1]),(rect[2]-rect[0])*.305,(rect[3]-rect[1])*(compact ? .09 : .167),compact);
  const eye = eyePoint(L, y), headJ = rig.joints[B.head];

  const buildLod = (n: 0 | 1 | 2) => {
    const t1 = performance.now();
    const mb = buildFigure(L, y, n, uni, preview, hands?.first ?? null);
    const effect = effects[n] = signature(mb,L,y,preview,n);
    if (effect) group.userData.signature = effect.effect;
    const g = mb.build();
    const mat = lodMaterial();
    mat.map = faceAtlas(atlasSpecs());
    mat.name = 'blocky';
    if (L.fill) mat.emissive.setHex(L.fill);
    if (cloth && g.attributes.aCloth) clothMaterial(mat, cloth.u);
    if (hands) { if (hands.full) handed(mat, FULL_SKIN, 'full'); else handed(mat); }
    if (hands && inSuit(L) && !uni) skirts[n] = sittingSkirt(g, y.H);
    lips.bind(mat);
    mats.push(mat);
    const m = new THREE.SkinnedMesh(g, mat);
    m.name = 'lod' + n;
    m.frustumCulled = false; m.castShadow = n < 2; m.receiveShadow = true;
    // (the regression check reads it: the face is the decal on the head's front, these vertices)
    m.userData.faceDecal = mb.faceVerts.length;
    const G = new THREE.Group(); G.name = 'blocky-lod' + n; G.add(m);
    group.add(G);
    group.updateMatrixWorld(true);
    m.bind(sk.skeleton, new THREE.Matrix4());
    faces[n] = { mesh: m, verts: mb.faceVerts, base: mb.faceUV.filter((_, i) => i % 2 === 1) };
    buildMs[`lod${n}`] = Math.round(performance.now() - t1);
    return G;
  };
  // the skeleton's inverses from the rest pose, before any animation
  group.updateMatrixWorld(true);
  sk.skeleton.calculateInverses();

  // ---- the face: a blink now and then, the mouth open and shut while a line is spoken, open while laughing
  const speech = anim.voice = new Utterance(rnd(o.seed * 7 + 3));
  let expr = '';
  /** (2026-12-21, Chad's "Fan Club") heart eyes: their own switch, so they combine with talking (the mouth still
   *  moves) and outlast any other expression set meanwhile; no blink while they're on */
  let hearts = false;
  const setRow = (k: number) => {
    const f = faces[lod];
    if (!f) return;
    const uv = f.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    // (the sculpted head has a mouth, closed or open, and its eyes are behind the glasses)
    const drop = L.sculpt ? (k === ROW.talk || k === ROW.heartsTalk ? MOUTH_V : 0) : k * ROW_V;
    for (let i = 0; i < f.verts.length; i++) uv.setY(f.verts[i], f.base[i] - drop);
    uv.needsUpdate = true;
    row = k;
  };
  const face = () => {
    const shape = speech.active ? speech.shape : expr === 'laugh' ? 1 : 0;
    const open = shape > 0 && shape !== 6;
    const k = hearts ? (open ? ROW.heartsTalk : ROW.hearts) : open ? ROW.talk : !L.sculpt && speech.blink ? ROW.blink : ROW.drawn;
    if (k !== row) setRow(k);
    if (!L.sculpt) {
      const h = rect[3]-rect[1];
      const ey = rect[1]+(eye[1]-y.headBase)/y.Hh*h-k*ROW_V;
      lips.look(hearts ? 0 : speech.glance,speech.lift,ey,h,speech.blink && k===ROW.talk ? ROW_V : 0);
    }
    lips.pose(shape,L.sculpt ? (open ? MOUTH_V : 0) : k*ROW_V);
  };

  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) {
      if (name === 'hearts') { hearts = w > 0.05; group.userData.hearts = hearts; return; }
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
      // (2026-12-27) a hand with a glass or a basket in it stays up with it; a hand set down again goes back to the thigh, about 0.3 s
      if (hands) for (let i = 0; i < 2; i++) {
        const h = sk.bones[i ? B.handR : B.handL].userData.holds as { as: string; left: number } | undefined, to = h && h.left > 0 && (h.as === 'cup' || h.as === 'bowl') ? 0 : 1;
        free[i] = dt > 0 ? free[i] + Math.max(-dt / 0.3, Math.min(dt / 0.3, to - free[i])) : free[i];
      }
      // (2026-12-27: only him in his own suit, cut for it. On every other body, and on him in an outfit, the hips are as wide as the
      // elbows: the forearms went through them and the hands looked cut off. They keep the seated arms everyone has)
      if (hands && resting && anim.seated > 0) handsOnThighs(sk.bones, anim.seated * anim.seated * (3 - 2 * anim.seated), { along: y.thigh * 0.6, up: y.legD * 0.5 + 0.061, out: 0.05, dip: 0.74 }, free);
      const lies = resting && anim.seated > 0.6 ? 'lap' : 'rest'; hands?.pose('L', lies); hands?.pose('R', lies); hands?.update(dt);
      skirts[lod]?.(anim.seated);
      face();
      cloth?.tick(dt, group.position, anim.transit ? 1 : anim.seated, anim.seated);
    },
    signature(visible,elapsedMs) {
      for (let n=0;n<effects.length;n++) {
        const effect = effects[n], g = faces[n]?.mesh.geometry;
        if (!g || !effect) continue;
        g.setDrawRange(0,visible ? Infinity : effect.start);
        if (elapsedMs !== undefined && n===lod) effect.reveal(g,elapsedMs);
      }
    },
    setLod(n) {
      if (n === lod) return;
      if (!lods[n]) lods[n] = buildLod(n);
      lods.forEach((m, i) => { if (m) m.visible = i === n; });
      lod = n;
      const k = row; row = -1; setRow(k);
    },
    eyes(out = new THREE.Vector3()) {
      const hb = sk.bones[B.head];
      hb.updateWorldMatrix(true, false);
      return out.set(eye[0] - headJ[0], eye[1] - headJ[1], eye[2] - headJ[2]).applyMatrix4(hb.matrixWorld);
    },
    mouth(out = new THREE.Vector3()) {
      const hb = sk.bones[B.head];
      hb.updateWorldMatrix(true, false);
      const lips = lipsOf ??= mouthPoint(L, y);
      return out.set(lips[0] - headJ[0], lips[1] - headJ[1], lips[2] - headJ[2]).applyMatrix4(hb.matrixWorld);
    },
    stats() {
      const f = faces[lod], g = f?.mesh.geometry;
      return { lod, tris: g ? Math.round((g.index ? g.index.count : g.attributes.position.count) / 3) : 0, calls: f ? 1 : 0, buildMs };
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
