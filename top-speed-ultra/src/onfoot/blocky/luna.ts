// Luna (owner, 2026-12-22: "That's the girl version and the name will be be Luna"; brief owner-refs/briefs/luna-2026-12-22.md):
// the realistic Chad's counterpart, an adult and an original character, sculpted after the owner's picture of her. She stands
// behind the same Person interface as every figure and on the same skeleton, joint for joint, so the venues, the seats, the
// animations and the menus use her as they use anyone; what is hers is here:
//   luna-head.ts    the face, the waves, the daisies
//   luna-body.ts    the dress, the arms and hands, the legs, the shoes
//   luna-paint.ts   her face's page (1024 x 512) and the lace's tile (256 x 256), computed; made when she is first drawn
//   luna-outfit.ts  the wardrobe's sets, cut to her
//   luna-motion.ts  the skirt, the hair's lengths, the walk in heels
// One skinned mesh and one draw call a level of detail, as every other figure.
import { Utterance } from '../people/utterance';
import { SpeechWindow } from './speech-window';
import * as THREE from 'three';
import { B, BONES } from '../people/body';
import { makeSkeleton } from '../people/skeleton';
import { Animator } from '../people/anim';
import { lodMaterial } from '../people/lod';
import type { Person } from '../people/person';
import type { PersonOptions } from '../people/params';
import { MeshBuild, V3 } from './geo';
import { blockyRig, Layout } from './figure';
import type { Look } from './spec';
import { ROW } from './faces';
import { lunaHead, clamp } from './luna-head';
import { floorShare, lunaBody, LunaFit } from './luna-body';
import { CROTCH, SKIRTS } from './luna-outfit';
import { laced, lunaWears, TONES } from './luna-cloth';
import { LunaMotion } from './luna-motion';
import { handed, HandRig } from './figure-hands';
import { signature } from '../../ultra/wardrobe/signature';
import { lunaPage, PLAIN_UV, SHIFT } from './luna-paint';

const DEG = Math.PI / 180;
/** the picture's pixel on her (m): 970 of them from the ground to the top of her hair, 1.76 m */
export const PX = 1.76 / 970;
export const HAIR = { hair: 0x151113, sheen: 0x4c4348 };
export const FIT: LunaFit & { chinY: number } = { a: 18 * DEG, armX: 0.113, pivY: 1.325, upper: 0.236, fore: 0.208, hand: 0.16, hipX: 0.08, kneeX: 0.071, footX: 0.062, hipY: 0.872, kneeY: 0.492, ankleY: 0.165, chinY: 1.4425, belt: 1.103, hem: 0.638 };
const LAYOUT: Layout = {
  s: 1, H: 1.76, W: 0.17, Hh: 0.31, D: 0.24, tw: 0.226, twaist: 0.166, thip: 0.3, td: 0.15, arm: 0.077, armD: 0.08, leg: 0.13, legD: 0.13,
  ankleY: FIT.ankleY, kneeY: FIT.kneeY, hipY: FIT.hipY, waistY: 1.02, shoulderTop: 1.385, headBase: 1.452, legX: FIT.hipX, armX: FIT.armX, pivY: FIT.pivY,
  upper: FIT.upper, fore: FIT.fore, hand: FIT.hand, thigh: FIT.hipY - FIT.kneeY, shin: FIT.kneeY - FIT.ankleY, footLen: 0.215, heel: 0, pitch: 0, soleH: 0.008,
};
function lunaRig() {
  const rig = blockyRig({ id: 'luna' }, LAYOUT), J = rig.joints;
  for (const [t, s, f, o, k] of [[B.thighL, B.shinL, B.footL, B.toeL, 1], [B.thighR, B.shinR, B.footR, B.toeR, -1]]) { J[t] = [k * FIT.hipX, FIT.hipY, -0.004]; J[s] = [k * FIT.kneeX, FIT.kneeY, 0.002]; J[f] = [k * FIT.footX, FIT.ankleY, -0.004]; J[o] = [k * FIT.footX, 0.02, 0.1]; }
  return rig;
}

/** the material: the figures' own, with her face's page as its map and the lace's tile over it (luna-paint.ts KIND says which is where) */
export function lunaMaterial() {
  const m = lodMaterial(); m.map = lunaPage(TONES.skin); m.name = 'blocky'; return handed(laced(m), 0.8);
}

/** one level of detail: the mesh, with every point's bones */
export function lunaMesh(lod: 0 | 1 | 2, mo: LunaMotion, hands: HandRig, wears: Look | null = null, preview = false) {
  const M = new MeshBuild(PLAIN_UV), f = { base: FIT.chinY, u: PX }, h0 = mo.hair0;
  const h = lunaHead(M, f, lod, { head: B.head, chest: B.chest, front: [h0, h0 + 1], back: [h0 + 2, h0 + 3, h0 + 4] }, { ...HAIR, skin: TONES.skin });
  const b = lunaBody(M, FIT, lod, TONES, hands.first, wears), end = M.verts, effect = wears ? signature(M, wears, LAYOUT, preview, lod) : undefined, g = M.build(), si = g.attributes.skinIndex as THREE.BufferAttribute, sw = g.attributes.skinWeight as THREE.BufferAttribute;
  // (which way her hair runs, a point: luna.ts's band of light follows it)
  const run = new Int8Array(g.attributes.position.count * 4); for (const [v, t, bow] of h.tangents) { for (let d = 0; d < 3; d++) run[v * 4 + d] = Math.round(t[d] * 127); run[v * 4 + 3] = Math.round(bow * 127); } g.setAttribute('aStrand', new THREE.BufferAttribute(run, 4, true));
  const bind = (v: number, L: [number, number][]) => { const s = L.reduce((a, e) => a + e[1], 0); for (let k = 0; k < 4; k++) { si.setComponent(v, k, L[k]?.[0] ?? 0); sw.setComponent(v, k, L[k] ? L[k][1] / s : 0); } };
  const px = (v: number): V3 => [M.pos[v * 3] / f.u, (M.pos[v * 3 + 1] - f.base) / f.u, M.pos[v * 3 + 2] / f.u];
  for (let v = h.hair[0]; v < h.hair[1]; v++) bind(v, mo.hairInfluence(px(v)));
  // (a daisy is stiff: all of it goes with the hair at its middle)
  for (let v = h.daisies[0], n = (h.daisies[1] - h.daisies[0]) / 5, k = 0; k < 5; k++) { const c: V3 = [0, 0, 0]; for (let i = 0; i < n; i++) { const p = px(v + k * n + i); for (let d = 0; d < 3; d++) c[d] += p[d] / n; } const L = mo.hairInfluence(c); for (let i = 0; i < n; i++) bind(v + k * n + i, L); }
  for (let v = b.skirt[0]; v < b.skirt[1]; v++) { const up = clamp((M.pos[v * 3 + 1] - FIT.belt - 0.01) / 0.1); const p: V3 = [M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]], leg = floorShare(p, FIT.belt), left = clamp(0.5 + p[0] / 0.12); bind(v, up > 0 ? [[B.chest, up], [B.hips, 1 - up]] : leg > 0.002 ? [[B.thighL, leg * left], [B.thighR, leg * (1 - left)], ...mo.skirtInfluence(p).slice(0, 2).map(([i, w]): [number, number] => [i, w * (1 - leg)])].filter((e) => e[1] > 0.002) as [number, number][] : mo.skirtInfluence(p)); }
  // (trousers: from the hips into both thighs, so a seat or a stride parts nothing; below where the legs part each is its own)
  if (b.hips) for (let v = b.hips[0]; v < b.hips[1]; v++) { const x = M.pos[v * 3], yy = M.pos[v * 3 + 1]; if (yy < 0.7) continue; const w = clamp((0.985 - yy) / 0.13), own = clamp((CROTCH - yy) / 0.05), k = clamp(0.5 + x / 0.09) * (1 - own) + (x > 0 ? own : 0), W = w * w * (3 - 2 * w); bind(v, ([[B.hips, 1 - W], [B.thighL, W * k], [B.thighR, W * (1 - k)]] as [number, number][]).filter((e) => e[1] > 0.001).sort((p, q) => q[1] - p[1])); }
  // (her shoes bend at the ball: the front of each goes with the toes)
  for (let v = b.skirt[1]; v < end; v++) { const i = si.getX(v), z = M.pos[v * 3 + 2]; if ((i === B.footL || i === B.footR) && sw.getX(v) > 0.99 && M.pos[v * 3 + 1] < 0.1 && z > 0.076) { const w = Math.min(1, (z - 0.076) / 0.036), t = i === B.footL ? B.toeL : B.toeR; bind(v, w > 0.5 ? [[t, w], [i, 1 - w]] : [[i, 1 - w], [t, w]]); } }
  // (packed for the graphics memory, 2026-12-22: which way a point faces, its colour and its weights in two bytes a number, not four)
  const pack = (name: string, k: number, A: Int16ArrayConstructor | Uint16ArrayConstructor) => { const a = g.attributes[name] as THREE.BufferAttribute, from = a.array as Float32Array, to = new A(from.length); for (let i = 0; i < from.length; i++) to[i] = Math.round(clamp(from[i], k === 32767 ? -1 : 0, 1) * k); g.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, true)); };
  pack('normal', 32767, Int16Array); pack('color', 65535, Uint16Array); pack('skinWeight', 65535, Uint16Array);
  g.userData.tails = b.tails;
  return { g, face: M.faceVerts, uv: M.faceUV, lids: h.lids, effect };
}

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

export function buildLuna(o: PersonOptions): Person {
  const t0 = performance.now(), rig = lunaRig(), sk = makeSkeleton(rig), group = new THREE.Group();
  group.name = o.name ?? `person-${o.seed}`; group.userData.blocky = 'luna'; group.add(sk.root);
  const J = rig.joints, mo = new LunaMotion(sk, { belt: FIT.belt, hem: FIT.hem, hips: J[B.hips], chest: J[B.chest], chin: FIT.chinY, u: PX, thighL: J[B.thighL], shinL: J[B.shinL], armR: J[B.armR], bare: !!o.wardrobe && !!lunaWears(o.wardrobe)?.pieces?.bottom && SKIRTS[lunaWears(o.wardrobe)!.pieces!.bottom!] === undefined });
  const hands = new HandRig('luna', sk.bones, J, FIT.a, sk.bones.length + mo.bones.length);
  const skeleton = new THREE.Skeleton([...sk.bones, ...mo.bones, ...hands.bones]);
  group.updateMatrixWorld(true); skeleton.calculateInverses();
  const wears = lunaWears(o.wardrobe), preview = !!o.wardrobePreview, effects: ReturnType<typeof signature>[] = [];
  let lapped = 0; const unseen = [0, 0, 0];
  const buildMs: Record<string, number> = { rig: Math.round(performance.now() - t0) }, anim = new Animator(rig, o.body, o.seed); anim.hinge = anim.modest = true;
  const lods: (THREE.Group | null)[] = [null, null, null], faces: ({ mesh: THREE.SkinnedMesh; verts: number[]; base: number[]; lid: { from: number; at: ['position' | 'normal', Float32Array | Int16Array, Float32Array | Int16Array][] } } | null)[] = [null, null, null], mats: THREE.Material[] = [];
  let lod = -1, row = 0;
  const lips = new SpeechWindow(545/1024,.765,.184,.183);
  const buildLod = (n: 0 | 1 | 2) => {
    const t1 = performance.now(), { g, face, uv, lids, effect } = lunaMesh(n, mo, hands, wears, preview), mat = lunaMaterial(); lips.bind(mat); mats.push(mat); effects[n] = effect; if (effect) group.userData.signature = effect.effect;
    const m = new THREE.SkinnedMesh(g, mat); m.name = 'lod' + n; m.frustumCulled = false; m.castShadow = n < 2; m.receiveShadow = true; m.userData.faceDecal = face.length;
    const G = new THREE.Group(); G.name = 'blocky-lod' + n; G.add(m); group.add(G);
    m.bind(skeleton, new THREE.Matrix4()); faces[n] = { mesh: m, verts: face, base: uv.filter((_, i) => i % 2 === 0), lid: { from: lids.from * 3, at: (['position', 'normal'] as const).map((k, i) => [k, (g.attributes[k].array as Float32Array | Int16Array).slice(lids.from * 3, lids.from * 3 + lids.pos.length), i ? Int16Array.from(lids.nrm, (v) => Math.round(clamp(v, -1, 1) * 32767)) : new Float32Array(lids.pos)]) } };
    buildMs[`lod${n}`] = Math.round(performance.now() - t1); return G;
  };

  // ---- the face: her eyes blink, shut and open; the mouth parts while a line is spoken; hearts for a crush
  const speech = anim.voice = new Utterance(rnd(o.seed * 7 + 3));
  let expr = '', hearts = false;
  const shut = [false,false,false];
  const setRow = (k: number) => {
    const f = faces[lod]; if (!f) return; const uv = f.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    const eye = k === ROW.blink ? SHIFT.eye : k === ROW.hearts || k === ROW.heartsTalk ? 2 * SHIFT.eye : 0, mouth = k === ROW.talk || k === ROW.heartsTalk ? SHIFT.mouth : 0;
    // (the page's upper part is the eyes, its lower the mouth)
    const v = uv.array as Float32Array; for (let i = 0; i < f.verts.length; i++) uv.setX(f.verts[i], f.base[i] + (v[f.verts[i] * 2 + 1] < 300 / 512 ? eye : mouth));
    uv.needsUpdate = true;
    // (the lid is round when it is down, and the lashes go with it)
    const down = k === ROW.blink; if (down !== shut[lod]) { shut[lod] = down; for (const [n, up, dn] of f.lid.at) { const a = f.mesh.geometry.attributes[n] as THREE.BufferAttribute; (a.array as Float32Array | Int16Array).set(down ? dn : up, f.lid.from); a.addUpdateRange(f.lid.from, up.length); a.needsUpdate = true; } }
    row = k;
  };
  const face = () => {
    const shape = speech.active ? speech.shape : expr === 'laugh' ? 1 : 0;
    const open = shape > 0 && shape !== 6;
    const k = hearts ? (open ? ROW.heartsTalk : ROW.hearts) : speech.blink ? ROW.blink : open ? ROW.talk : ROW.drawn;
    if (k !== row) setRow(k);
    lips.pose(open ? shape : 0);
  };
  const EYE: V3 = [0, FIT.chinY + 68 * PX, 66 * PX], HJ = J[B.head];
  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) { if (name === 'hearts') { hearts = w > 0.05; group.userData.hearts = hearts; return; } expr = name; anim.express(name); if (name === 'laugh') anim.play('laugh'); },
    say(line, seconds) { speech.say(line,seconds); },
    speechShape() { return speech.shape; },
    hear(seconds) { speech.hear(seconds); },
    gesture(name, delay) { anim.signals.start(name,delay); },
    lookAt(target) { anim.lookTarget = target ? target.clone() : null; },
    play(a) { anim.play(a); },
    dance(shift, dip, lift) { anim.dance(sk.bones, sk.rest, group.rotation.y, shift, dip, lift); mo.step(0, anim.seated, lapped); },
    settle() { mo.settle(anim.seated, !!anim.transit); },
    rising() { return anim.transit === 2; },
    seated() { return anim.transit ? 1 : anim.seated; },
    update(dt) {
      speech.step(dt,group.rotation.y,group.userData.voiceLevel);
      anim.talkAmount += ((speech.active ? 1 : 0)-anim.talkAmount)*(1-Math.exp(-dt*5));
      anim.update(dt, sk.bones, sk.rest, p.eyes, group);
      mo.walk(dt, anim.gait, (shift) => anim.dance(sk.bones, sk.rest, group.rotation.y, shift, 0, 0));
      mo.stand(dt, anim.anim === 'idle' && !anim.gait.moving && anim.seated < 0.01 && !anim.transit && anim.talkAmount < 0.1, (shift) => anim.dance(sk.bones, sk.rest, group.rotation.y, shift, 0, 0));
      // (a level of detail nobody has seen for ten seconds leaves the graphics memory; it goes back by itself if it is drawn again)
      for (let i = 0; i < 3; i++) { unseen[i] = i === lod ? 0 : unseen[i] + dt; if (i !== lod && faces[i] && unseen[i] > 10 && unseen[i] < 1e6) { faces[i]!.mesh.geometry.dispose(); unseen[i] = 1e6; } }
      mo.toes(); lapped = clamp(lapped + (anim.anim === 'sit' && anim.talkAmount < 0.1 ? dt : -dt) / 0.35); const lie = lapped * lapped * (3 - 2 * lapped); mo.step(dt, anim.seated, lie, !!anim.transit); hands.pose('L', lie > 0.5 ? 'lap' : 'rest'); hands.pose('R', lie > 0.5 ? 'lap' : mo.onHip > 0.35 ? 'hip' : 'rest'); hands.update(dt); face();
    },
    signature(visible, elapsedMs) { effects.forEach((e, n) => { const g = faces[n]?.mesh.geometry; if (!g || !e) return; g.setDrawRange(0, visible ? Infinity : e.start); if (elapsedMs !== undefined && n === lod) e.reveal(g, elapsedMs); }); },
    setLod(n) { if (n === lod) return; if (!lods[n]) lods[n] = buildLod(n); lods.forEach((m, i) => { if (m) m.visible = i === n; }); lod = n; const k = row; row = -1; setRow(k); },
    mouth(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(-HJ[0], FIT.chinY + 28.4 * PX - HJ[1], 68 * PX - HJ[2]).applyMatrix4(hb.matrixWorld); },
    eyes(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(EYE[0] - HJ[0], EYE[1] - HJ[1], EYE[2] - HJ[2]).applyMatrix4(hb.matrixWorld); },
    stats() { const g = faces[lod]?.mesh.geometry; return { lod, tris: g ? Math.round(g.index!.count / 3) : 0, calls: g ? 1 : 0, buildMs }; },
    dispose() { group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); }); for (const m of mats) m.dispose(); },
  };
  p.setLod(o.lod ?? 1); p.update(0); return p;
}
void BONES;
