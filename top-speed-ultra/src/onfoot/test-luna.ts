// Luna's test page (dev server only: npx vite --config src/onfoot/vite.config.ts, then /test-luna.html): anybody of the cast
// from any side, in any pose, in the light of the owner's pictures, as the game's renderer draws them (tests/luna-look.mjs).
//   await window.__luna.view({ who, lod, yaw, pitch, y, dist, fov, pose, t, w, h, quality, retro })  one frame; its size, triangles and calls
//   poses: rest (standing), walk<m/s>, sit (on a seat), up / down (t seconds into standing up / sitting down), wheel (arms out)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildPerson, Person } from './people';
import { facesReady, lunaReady } from './blocky';
import { castPerson, CastId } from './cast';
import { Toon } from './lot57/retro';
import { change, defaults, type Outfit } from '../ultra/wardrobe/outfits';

export interface LunaView { who?: string; /** a set from the wardrobe, and its fit */ wear?: Outfit; fit?: 'classic' | 'muse'; lod?: 0 | 1 | 2; yaw?: number; pitch?: number; y?: number; dist?: number; fov?: number; pose?: string; t?: number; w?: number; h?: number; retro?: boolean; warm?: boolean; /** her head from its own front, at `ruler` pixels to one of the owner's picture, the middle of the view this far up from her chin: laid over the picture */ ruler?: number; up?: number; aside?: number }
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.domElement.style.cssText = 'position:fixed;left:0;top:0;display:block'; document.body.appendChild(renderer.domElement);
renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.72; renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb9b7c6);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8680, 1.9), key = new THREE.DirectionalLight(0xfff4e8, 1.5), fill = new THREE.DirectionalLight(0xe8eeff, 0.7);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01; Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2, bottom: -1.4, near: 0.5, far: 20 }); scene.add(hemi, key, fill);
const camera = new THREE.PerspectiveCamera(20, 1, 0.05, 60), made = new Map<string, Person>();
let toon: Toon | null = null;

async function view(v: LunaView) {
  const lod = v.lod ?? 0, pose = v.pose ?? 'rest', id = `${v.who ?? 'luna'}|${lod}|${pose}|${v.t ?? 0}|${v.wear ?? ''}${v.fit ?? ''}`;
  for (const p of made.values()) p.group.visible = false;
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
  p.group.visible = true; await facesReady(); await lunaReady();
  const w = v.w ?? 480, h = v.h ?? 900, r = -(v.yaw ?? 0) * Math.PI / 180, e = (v.pitch ?? 0) * Math.PI / 180, D = v.dist ?? 7.4, x = p.group.position.x, z = p.group.position.z, y = v.y ?? 0.89;
  renderer.setSize(w, h, true); camera.fov = v.fov ?? 14.5; camera.aspect = w / h; camera.updateProjectionMatrix();
  camera.position.set(x + Math.sin(r) * D * Math.cos(e), y + D * Math.sin(e), z + Math.cos(r) * D * Math.cos(e)); camera.lookAt(x, y, z);
  if (v.ruler) {
    const U = 1.76 / 970, d = 7, hb = p.group.getObjectByName('head')!, q = hb.getWorldQuaternion(new THREE.Quaternion()), at = p.eyes().add(new THREE.Vector3(0, ((v.up ?? 45) - 68) * U, -30 * U).applyQuaternion(q)), out = new THREE.Vector3(Math.sin(r), 0, Math.cos(r)).applyQuaternion(q), rt = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r)).applyQuaternion(q); at.addScaledVector(rt, (v.aside ?? 0) * U);
    camera.fov = 2 * Math.atan(h / v.ruler * U / 2 / d) * 180 / Math.PI; camera.updateProjectionMatrix(); camera.position.copy(at).addScaledVector(out, d); camera.up.set(0, 1, 0).applyQuaternion(q); camera.lookAt(at); camera.up.set(0, 1, 0);
  }
  const c = Math.cos(r), s = Math.sin(r); key.position.set(x + 1.6 * c + 5 * s, 4.5, z - 1.6 * s + 5 * c); key.target.position.set(x, 0.8, z); fill.position.set(x - 4 * c - 3 * s, 2, z + 4 * s - 3 * c); fill.target.position.set(x, 0.8, z); scene.add(key.target, fill.target);
  if (v.retro) { toon ??= new Toon(renderer); toon.style(p.group); } else toon?.unstyle();
  renderer.render(scene, camera);
  return { ...p.stats(), drawn: renderer.info.render.triangles };
}
(window as unknown as { __luna: unknown }).__luna = { view, THREE };
