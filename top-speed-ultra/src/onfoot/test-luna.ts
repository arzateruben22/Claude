// Luna's test page (dev server only: npx vite --config src/onfoot/vite.config.ts, then /test-luna.html): anybody of the cast
// from any side, in any pose, in the light of the owner's pictures, as the game's renderer draws them (tests/luna-look.mjs).
//   await window.__luna.view({ who, lod, yaw, pitch, y, dist, fov, pose, t, w, h, quality, retro })  one frame; its size, triangles and calls
//   poses: rest (standing), walk<m/s>, sit (on a seat), up / down (t seconds into standing up / sitting down), wheel (arms out)
import * as THREE from 'three';
import { ClipLayer, type ClipName } from './engine/sim/clips';
import { itemGeometry } from './engine/sim/held';
import { holdPose, armPose, placeHeld } from './lot57/npcs';
import { handPoint } from './venues/sportsbar/crew';
import { phonePose, chadPose } from './engine/fan-club-view';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildPerson, Person } from './people';
import { facesReady, lunaReady } from './blocky';
import { castPerson, CastId } from './cast';
import { Toon } from './lot57/retro';
import { change, defaults, type Outfit } from '../ultra/wardrobe/outfits';

export interface LunaView { who?: string; /** a set from the wardrobe, and its fit */ wear?: Outfit; fit?: 'classic' | 'muse'; lod?: 0 | 1 | 2; yaw?: number; pitch?: number; y?: number; dist?: number; fov?: number; pose?: string; t?: number; w?: number; h?: number; retro?: boolean; warm?: boolean; /** her head from its own front, at `ruler` pixels to one of the owner's picture, the middle of the view this far up from her chin: laid over the picture */ ruler?: number; up?: number; aside?: number; /** look at a bone (handR, handL...), this far along the arm past it */ at?: string; past?: number; /** seen from the hand's own side: [toward the thumb, the fingertips, its back] */ own?: [number, number, number]; /** how the hands lie (figure-hands.ts) */ as?: string; /** something in the hand, or a move, posed as the venues do */ hold?: 'glass' | 'sip' | 'basket' | 'boat' | 'wave' | 'phone' | 'glasses' | 'lapel' | 'point' | ClipName; clipT?: number; /** nothing nearer than this */ clear?: number; night?: boolean }
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.domElement.style.cssText = 'position:fixed;left:0;top:0;display:block'; document.body.appendChild(renderer.domElement);
renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.72; renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb9b7c6);
const room = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = room;
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8680, 1.9), key = new THREE.DirectionalLight(0xfff4e8, 1.5), fill = new THREE.DirectionalLight(0xe8eeff, 0.7);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01; Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2, bottom: -1.4, near: 0.5, far: 20 }); scene.add(hemi, key, fill);
const camera = new THREE.PerspectiveCamera(20, 1, 0.05, 60), made = new Map<string, Person>();
let toon: Toon | null = null;

async function view(v: LunaView) {
  const lod = v.lod ?? 0, pose = v.pose ?? 'rest', id = `${v.who ?? 'luna'}|${lod}|${pose}|${v.t ?? 0}|${v.wear ?? ''}${v.fit ?? ''}`;
  for (const p of made.values()) p.group.visible = false;
  if (once) { scene.remove(once.group); once.dispose(); once = null; }
  let p = made.get(id);
  if (!p) {
    p = buildPerson({ ...castPerson((v.who ?? 'luna') as CastId), quality: 'high', lod, wardrobe: v.wear ? change(defaults(), v.wear, v.fit ?? 'classic') : undefined, wardrobePreview: !!v.wear }); scene.add(p.group); made.set(id, p); p.update(0.016);
    const run = (s: number, f?: () => void) => { for (let k = 0; k < Math.round(s * 60); k++) { f?.(); p!.update(1 / 60); } };
    const wk = /^walk([\d.]+)$/.exec(pose), t = v.t ?? 0;
    if (wk) { const s = Number(wk[1]); p.play('walk'); run(1.5 + t, () => { p!.group.position.z += s / 60; }); }
    else if (pose === 'sit' || pose === 'up' || pose === 'down') {
      p.group.userData.floor = 0; run(1);
      if (pose === 'down') { p.play('sit'); p.group.position.z += 0.5; run(t); } else { p.play('sit'); run(3); if (pose === 'up') { p.play('idle'); p.group.position.z += 0.55; run(t); } }
    } else run(t || 4);
    p.update(0);
  }
  if (v.as) { for (const n of ['handL', 'handR']) { const b = p.group.getObjectByName(n)!; b.userData.holds = { as: v.as, left: 999 }; } for (let i = 0; i < 90; i++) p.update(1 / 60); for (const n of ['handL', 'handR']) p.group.getObjectByName(n)!.userData.holds = undefined; }
  if (prop) prop.visible = false;
  if (v.hold) {
    const q = new THREE.Quaternion(), ax = new THREE.Vector3(), clips = new ClipLayer(), held = v.hold === 'glass' || v.hold === 'sip' ? 'glass' : v.hold === 'basket' ? 'basket' : v.hold === 'boat' ? 'boat' : null; let mesh: THREE.Object3D | null = null;
    if (held) { mesh = new THREE.Mesh(itemGeometry(held === 'glass' ? 'glass' : 'basket', true), new THREE.MeshStandardMaterial({ vertexColors: true, color: held === 'glass' ? 0xe8b03c : 0xd8a444, side: THREE.DoubleSide })); mesh.userData.item = held === 'boat' ? 'birria' : 'fizz'; scene.add(mesh); }
    const moves = ['glass', 'sip', 'basket', 'boat', 'wave', 'phone', 'glasses', 'lapel', 'point']; if (!moves.includes(v.hold)) clips.play(p, v.hold as ClipName, { seconds: 100 });
    for (let i = 0; i < 90; i++) {
      p.update(1 / 60); const w = new THREE.Vector3(), w2 = new THREE.Vector3();
      if (held) { holdPose(p, 1, q, ax, v.hold === 'sip' ? 1 : 0); if (held === 'boat') placeHeld(p, mesh!, p.group.rotation.y, w, w2); else { const g = handPoint(p, 'R', w, held === 'glass' ? 'cup' : 'bowl')!; mesh!.position.set(g.x, g.y - (held === 'glass' ? 0.07 : 0.03), g.z); } }
      else if (v.hold === 'wave') armPose(p, 'R', 1, 40, 125, q, ax); else if (v.hold === 'phone') phonePose(p, 1); else if (v.hold === 'glasses' || v.hold === 'lapel' || v.hold === 'point') chadPose(p, v.hold, 1); else clips.apply(p, i === 89 ? 0 : (v.clipT ?? 0.45) / 89);
    }
    prop = mesh; made.delete(id); once = p;
  }
  p.group.visible = true; camera.near = v.clear ?? 0.1; await facesReady(); await lunaReady();
  const w = v.w ?? 480, h = v.h ?? 900, r = -(v.yaw ?? 0) * Math.PI / 180, e = (v.pitch ?? 0) * Math.PI / 180, D = v.dist ?? 7.4, x = p.group.position.x, z = p.group.position.z, y = v.y ?? 0.89;
  renderer.setSize(w, h, true); camera.fov = v.fov ?? 14.5; camera.aspect = w / h; camera.updateProjectionMatrix();
  camera.position.set(x + Math.sin(r) * D * Math.cos(e), y + D * Math.sin(e), z + Math.cos(r) * D * Math.cos(e)); camera.lookAt(x, y, z);
  if (v.ruler) {
    const U = 1.76 / 970, d = 7, hb = p.group.getObjectByName('head')!, q = hb.getWorldQuaternion(new THREE.Quaternion()), at = p.eyes().add(new THREE.Vector3(0, ((v.up ?? 45) - 68) * U, -30 * U).applyQuaternion(q)), out = new THREE.Vector3(Math.sin(r), 0, Math.cos(r)).applyQuaternion(q), rt = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r)).applyQuaternion(q); at.addScaledVector(rt, (v.aside ?? 0) * U);
    camera.fov = 2 * Math.atan(h / v.ruler * U / 2 / d) * 180 / Math.PI; camera.updateProjectionMatrix(); camera.position.copy(at).addScaledVector(out, d); camera.up.set(0, 1, 0).applyQuaternion(q); camera.lookAt(at); camera.up.set(0, 1, 0);
  }
  if (v.at) {
    p.group.updateMatrixWorld(true); const b = p.group.getObjectByName(v.at)!, f = p.group.getObjectByName(v.at.replace('hand', 'fing')) ?? b, at = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld), q = new THREE.Vector3().setFromMatrixPosition(f.matrixWorld); at.lerp(q, v.past ?? 1);
    camera.position.copy(at).add(new THREE.Vector3(Math.sin(r) * Math.cos(e), Math.sin(e), Math.cos(r) * Math.cos(e)).multiplyScalar(D)); camera.lookAt(at);
    if (v.own) { const L = v.at.endsWith('L') ? 1 : -1, h = p.group.getObjectByName(L > 0 ? 'handL' : 'handR')!, a = p.group.getObjectByName('middle1' + (L > 0 ? 'L' : 'R'))!, m = p.group.getObjectByName('middle0' + (L > 0 ? 'L' : 'R'))!, d = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(h.matrixWorld)).normalize(), w = new THREE.Vector3(0, 0, 1).applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())), n = new THREE.Vector3().crossVectors(w, d).multiplyScalar(L); void a; camera.position.copy(at).add(w.multiplyScalar(v.own[0]).addScaledVector(d, v.own[1]).addScaledVector(n, v.own[2]).normalize().multiplyScalar(D)); camera.up.copy(d).negate(); camera.lookAt(at); camera.up.set(0, 1, 0); }
  }
  hemi.intensity = v.night ? 0.35 : 1.9; fill.intensity = v.night ? 0.2 : 0.7; key.color.set(v.night ? 0xffb070 : 0xfff4e8); scene.environment = v.night ? null : room; (scene.background as THREE.Color).set(v.night ? 0x15161d : 0xb9b7c6);
  const c = Math.cos(r), s = Math.sin(r); key.position.set(x + 1.6 * c + 5 * s, 4.5, z - 1.6 * s + 5 * c); key.target.position.set(x, 0.8, z); fill.position.set(x - 4 * c - 3 * s, 2, z + 4 * s - 3 * c); fill.target.position.set(x, 0.8, z); scene.add(key.target, fill.target);
  if (v.retro) { toon ??= new Toon(renderer); toon.style(p.group); } else toon?.unstyle();
  renderer.render(scene, camera);
  return { ...p.stats(), drawn: renderer.info.render.triangles };
}
/** many views on one sheet, as a JPEG: [columns, each cell's size] */
async function sheet(vs: LunaView[], cols: number, w: number, h: number, q = 0.88) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = cols * w; c.height = Math.ceil(vs.length / cols) * h; const out: unknown[] = [];
  for (let i = 0; i < vs.length; i++) { out.push(await view({ ...vs[i], w, h })); g.drawImage(renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h); }
  return { out, url: c.toDataURL('image/jpeg', q) };
}
let prop: THREE.Object3D | null = null, once: ReturnType<typeof buildPerson> | null = null;
(window as unknown as { __luna: unknown }).__luna = { view, sheet, made, scene, THREE };
