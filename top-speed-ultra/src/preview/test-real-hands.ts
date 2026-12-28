// The real hands on their own, Luna's, Chad's and everybody's who is cut from them (dev only; tools: the pictures' script bundles it): one hand in any pose, or closed round a rim.
//   await window.__hands.raw({ who, pose, rim, cam, w, h, dbg })
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HANDS, RealHandsId } from '../onfoot/blocky/real-hands';
import { carToW, V3, wToCar } from './hands-sdf';
import { carved, LOOSE, makeHand, OPEN, posed, RELAXED, skinned, Skinned, mixed } from './hands-live';
import { holdOf, type GripSpec, gripped, handToG, dirHandToG, rimInHand } from './hands-wheel';
import { armLookOf, buildBlockyArms, rimOf } from '../onfoot/blocky/arms';
import { characterLook } from '../game/drivers';
import { WHEEL_AT, WHEEL_TILT } from './spec';
import type { HandPose } from './hands';
import type { Selection } from '../ultra/wardrobe/outfits';
import { EYE } from './spec';
import { buildDriverArms } from './hands';
import { lookFor } from '../game/drivers';
import { scarlattaGrip } from './scarlatta-wheel';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.domElement.style.cssText = 'position:fixed;left:0;top:0;display:block'; document.body.appendChild(renderer.domElement);
renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8d929c);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const key = new THREE.DirectionalLight(0xfff0dc, 2.6); scene.add(key, key.target);
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
let last: THREE.Object3D | null = null;
export interface Raw { who?: RealHandsId; pose?: string; rim?: 'shared' | 'thin' | 'scarlatta' | 'halo'; mix?: number; cell?: number; cam?: V3 | string; fov?: number; w?: number; h?: number; dbg?: string; how?: Partial<GripSpec>; pin?: number[]; cut?: number }
async function raw(v: Raw) {
  if (last) { scene.remove(last); last = null; }
  const P = HANDS[v.who ?? 'luna'], t0 = performance.now(), H = makeHand(P.shape, v.cell ?? 2.6), t1 = performance.now(), log: Record<string, unknown> = { restMs: +(t1 - t0).toFixed(0), verts: H.mesh.n, tris: H.mesh.idx.length / 3 };
  let M = H.mesh; const g = new THREE.Group(); let pos = new Float32Array(H.mesh.n * 3), nrm = new Float32Array(H.mesh.n * 3); let S: Skinned, right = false;
  const spec = { open: OPEN, relaxed: RELAXED, loose: LOOSE }[v.pose ?? ''];
  if (v.rim) {
    right = true; const rim = rimOf(v.rim), eye = rim.fromW(carToW([EYE.x, EYE.y, EYE.z])), G = gripped(H, rim, { ...holdOf(v.who ?? 'luna', v.rim ?? 'shared'), ...v.how }, eye, v.pin), t2 = performance.now();
    if (v.cut) { const c = carved(H, G.bones, rimInHand(G, rim), v.cut); M = c.mesh; S = { pos: M.pos, nrm: M.nrm, shade: c.shade, field: null as never }; pos = new Float32Array(M.n * 3); nrm = new Float32Array(M.n * 3); } else S = skinned(H, G.bones, rimInHand(G, rim)); log.verts = M.n; log.gripMs = +(t2 - t1).toFixed(0); log.skinMs = +(performance.now() - t2).toFixed(0); log.score = +G.score.toFixed(2); log.q = G.q; log.terms = Object.fromEntries(Object.entries(G.terms).map(([k, x]) => [k, +x.toFixed(2)])); log.flex = G.bones.digits.map((d) => d.flex.map(Math.round));
    for (let i = 0; i < M.n; i++) { const q = wToCar(rim.toW(handToG(G, [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]]))), z = wToCar([0, 0, 0]), d = wToCar(rim.dirToW(dirHandToG(G, [S.nrm[i * 3] * 1000, S.nrm[i * 3 + 1] * 1000, S.nrm[i * 3 + 2] * 1000]))); pos.set(q, i * 3); nrm.set([d[0] - z[0], d[1] - z[1], d[2] - z[2]], i * 3); }
    // the rim itself
    const N = 90, Q = 28, rp: number[] = [], ri: number[] = []; for (let i = 0; i <= N; i++) for (let j = 0; j < Q; j++) rp.push(...wToCar(rim.toW(rim.point(-120 + (240 * i) / N, (j / Q) * Math.PI * 2, 0).p)));
    for (let i = 0; i < N; i++) for (let j = 0; j < Q; j++) { const a = i * Q + j, b = i * Q + (j + 1) % Q; ri.push(a, b, a + Q, b, b + Q, a + Q); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals(); g.add(new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.6, side: THREE.DoubleSide })));
    const c = wToCar(rim.toW([0, 0, 0])), at = new THREE.Vector3(...c), cam = v.cam ?? 'seat';
    const dirs: Record<string, V3> = { seat: [EYE.x - c[0], EYE.y - c[1], EYE.z - c[2]], front: [0, 0.3, 1], out: [1, 0.3, 0.3], in: [-1, 0.5, 0.3], behind: [0.3, 0.3, -1], top: [0, 1, 0.1] }, D = new THREE.Vector3(...(typeof cam === 'string' ? dirs[cam] : cam)).normalize();
    camera.position.copy(at).addScaledVector(D, 0.5); camera.up.set(0, 1, 0); camera.lookAt(at); key.position.copy(at).add(new THREE.Vector3(-1, 2.4, 1.4)); key.target.position.copy(at);
  } else {
    const B = v.mix !== undefined ? mixed(posed(H, OPEN), posed(H, spec ?? RELAXED), v.mix) : spec ? posed(H, spec) : H.rest, t2 = performance.now(); S = skinned(H, B); log.skinMs = +(performance.now() - t2).toFixed(0);
    for (let i = 0; i < M.n * 3; i++) { pos[i] = S.pos[i] / 1000; nrm[i] = S.nrm[i]; }
    const at = new THREE.Vector3(0, -0.005, -0.075), dirs: Record<string, V3> = { back: [0, 1, 0.01], palm: [0, -1, 0.01], side: [1, 0.15, 0], out: [-1, 0.15, 0], end: [0.2, 0.35, -1], q: [0.7, 0.7, 0.35] }, D = new THREE.Vector3(...(typeof (v.cam ?? 'back') === 'string' ? dirs[(v.cam as string) ?? 'back'] : (v.cam as V3))).normalize();
    camera.position.copy(at).addScaledVector(D, 0.5); camera.up.set(0, Math.abs(D.y) > 0.95 ? 0 : 1, Math.abs(D.y) > 0.95 ? -1 : 0); camera.lookAt(at); key.position.copy(at).add(new THREE.Vector3(-1, v.cam === 'palm' ? -2 : 2, 0.4)); key.target.position.copy(at);
  }
  const col = new Float32Array(M.n * 3), c = new THREE.Color(P.skin);
  for (let i = 0; i < M.n; i++) { const s = v.dbg === 'flat' ? 1 : S.shade![i], r = v.dbg === 'flat' ? 0 : M.red[i]; if (v.dbg === 'own') { c.setHSL(M.own[i] / 6, 0.6, 0.5); col.set([c.r, c.g, c.b], i * 3); } else col.set([c.r * s, c.g * s * (1 - 0.18 * r), c.b * s * (1 - 0.2 * r)], i * 3); }
  const geo = new THREE.BufferGeometry(), idx = Array.from(M.idx); if (right) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.6, wireframe: v.dbg === 'wire' }))); scene.add(g); last = g;
  const w = v.w ?? 520, h = v.h ?? 520; renderer.setSize(w, h, true); camera.fov = v.fov ?? 26; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.render(scene, camera);
  return log;
}
/** the whole arms (`who: 'first'`: the first versions' own, hands.ts, as the owner liked them) on a bare rim, from the driver's eye or close: { who, rim, angle, pose, t (0..1 of the way off), hand ('R' | 'L' | 'both'), cam, dark } */
export interface ArmsView { who?: string; rim?: 'shared' | 'thin' | 'scarlatta'; angle?: number; pose?: HandPose; t?: number; hand?: string; cam?: V3 | string; fov?: number; w?: number; h?: number; dark?: boolean; tach?: boolean; outfit?: Selection; dist?: number }
function arms(v: ArmsView & { nr?: number }) {
  (globalThis as never as { NR?: number }).NR = v.nr;
  if (last) { scene.remove(last); last = null; }
  const id = v.who ?? 'luna', t0 = performance.now(), A = v.who === 'first' ? buildDriverArms({ look: lookFor('closer', 'm', 1), presentation: 'm', quality: 'high', grip: v.rim === 'scarlatta' ? scarlattaGrip() : undefined }) : buildBlockyArms({ look: armLookOf(id, characterLook('closer', id, id === 'chad' ? 'm' : 'f', 1).look, v.outfit), rim: v.rim, roundTach: v.tach }), ms = performance.now() - t0, g = new THREE.Group(), R = rimOf(v.rim ?? 'shared'), a = v.angle ?? 0;
  A.setWheelAngle(a, 0); if (v.pose) { A.setPose(v.pose); A.setWheelAngle(a, 0.3 * (v.t ?? 1) / 3); A.setWheelAngle(a, 0.3 * (v.t ?? 1) / 3); A.setWheelAngle(a, 0.3 * (v.t ?? 1) / 3); }
  // the rim, both sides of it
  const N = 60, Q = 24, wheel = new THREE.Group(); for (const s of [1, -1]) { const rp: number[] = [], ri: number[] = []; for (let i = 0; i <= N; i++) for (let j = 0; j < Q; j++) { const p = R.toW(R.point(-110 + (240 * i) / N, (j / Q) * Math.PI * 2, 0).p); rp.push((s * p[0]) / 1000, p[1] / 1000, p[2] / 1000); } for (let i = 0; i < N; i++) for (let j = 0; j < Q; j++) { const c = i * Q + j, b = i * Q + (j + 1) % Q; ri.push(c, b, c + Q, b, b + Q, c + Q); } const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals(); wheel.add(new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.6, side: THREE.DoubleSide }))); }
  const inner = new THREE.Group(); inner.rotation.z = a; inner.add(wheel); const tilt = new THREE.Group(); tilt.rotation.x = WHEEL_TILT; tilt.position.copy(WHEEL_AT); tilt.add(inner); g.add(tilt, A.group); scene.add(g); last = g; g.updateMatrixWorld(true);
  const hb = A.group.getObjectByName(v.hand === 'L' ? 'hand1' : 'hand0')!, gr = (v.hand === 'L' ? A.grip.left : A.grip.right).clone().sub(WHEEL_AT).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), WHEEL_TILT).invert()), both = !v.hand || v.hand === 'both', at = both ? WHEEL_AT.clone().add(new THREE.Vector3(0, 0.02, 0.03)) : gr.applyMatrix4(hb.matrixWorld), eye = new THREE.Vector3(EYE.x, EYE.y, EYE.z);
  const m = v.hand === 'L' ? -1 : 1, dirs: Record<string, V3> = { front: [0, 0.3, 1], out: [m, 0.3, 0.3], in: [-m, 0.5, 0.3], behind: [0.3 * m, 0.3, -1], top: [0, 1, 0.1] }, cam = v.cam ?? 'seat', D = cam === 'seat' ? eye.clone().sub(at).normalize() : new THREE.Vector3(...(typeof cam === 'string' ? dirs[cam] : cam)).normalize();
  const dist = v.dist ?? (cam === 'seat' ? eye.distanceTo(at) : 0.5); camera.position.copy(at).addScaledVector(D, dist); camera.up.set(0, 1, 0); camera.lookAt(at);
  key.position.copy(at).add(new THREE.Vector3(-1, 2.4, 1.4)); key.target.position.copy(at); key.intensity = v.dark ? 0.35 : 2.6; scene.background = new THREE.Color(v.dark ? 0x14161c : 0x8d929c);
  const w = v.w ?? 780, h = v.h ?? 640; renderer.setSize(w, h, true); camera.fov = v.fov ?? (both ? 42 : 20); camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.info.reset(); renderer.render(scene, camera);
  return { buildMs: +ms.toFixed(1), tris: A.stats.tris, calls: A.stats.calls };
}
(window as unknown as { __hands: unknown }).__hands = { raw, arms, THREE };
