// The cast's test page (dev server only: npx vite --config src/onfoot/vite.config.ts, then /test-cast.html).
//   ?who=<cast id>&lod=0|1&quality=high|phone   one character on a neutral grey studio, as the sheets are shot;
//        window.__cast.shot('front'|'side'|'back'|'three'|'head'|'headSide'|'headThree') frames it
//   &fh=beard|fullBeard|stubble, &hair=<style>     the same character with another beard or hair (comparisons)
//   ?who=preset-<name>&grey=0.5                 one of the builder's own presets (regression heads), with grey strands
//        shot('yaw45'|'game45'|'shoe90'|'bust0')  the head from 45 degrees, at game distance, the feet, the bust
//        shot('hair180'|'near135')  (cast r2) long hair's whole length; the head at about a metre through a wide lens
//   ?view=lineup&lod=1                          the six side by side (front)
//   ?view=crowd&n=18                            crowd members from the cast (crowdPerson), slots 0..n-1
//   ?who=chad&glb=1&tier=low|hd|ultra[&phone=1]  (2026-11-30) the GLB character behind its flag (a dev server started with
//        VITE_GLB_CAST=1 VITE_GLB_CAST_ULTRA=1); &glb=1&code=1 builds the code-built one beside it at x = -1.1 for comparison
//        pose('rest'|'T'|'A'|'idle'|'walk'|'walk2'|'sit'|'talk'|'drive'|'cheer'|'look') holds a test pose (both people); glb() reports the file
//        cam(px, py, pz, tx, ty, tz, fov) frames a joint close up (metres, the person's own frame)
// window.__cast.ready turns true once built; stats() reports each person's triangles, calls and build time.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildPerson, Person, preset, PresetName } from './people';
import { CAST, castPerson, crowdPerson, CastId } from './cast';
import { buildCastPerson, preloadCastGlb, glbTierFor, castGlbReport, warmCastGlb, GlbChoice } from './castGlb';
import { ClipLayer } from './engine/sim/clips';

declare global { interface Window { __cast?: Record<string, unknown> } }
const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'one';
const quality = (q.get('quality') ?? 'high') as 'high' | 'phone';
const lod = Number(q.get('lod') ?? 0) as 0 | 1 | 2;
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
document.body.style.margin = '0';
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fa1a6);   // the sheets' neutral grey
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8680, 0.6));
const key = new THREE.DirectionalLight(0xfff4e8, 2.0); key.position.set(2, 4, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 3, bottom: -1, near: 0.5, far: 20 });
scene.add(key);
const fill = new THREE.DirectionalLight(0xe8eeff, 0.7); fill.position.set(-4, 2, -3); scene.add(fill);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x9a9ca0, roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const camera = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 0.05, 100);
const people: Person[] = [];
const rows: Record<string, unknown>[] = [];

let glbChoice: GlbChoice | null = null;
function add(o: ReturnType<typeof castPerson>, x: number, ry = 0, glb = true) {
  const t0 = performance.now();
  const p = glb ? buildCastPerson({ ...o, quality, lod }, glbChoice) : buildPerson({ ...o, quality, lod });
  const ms = Math.round(performance.now() - t0);
  p.group.position.set(x, 0, 0); p.group.rotation.y = ry;
  p.group.traverse((m) => { if ((m as THREE.Mesh).isMesh && !m.userData.noShadow) { m.castShadow = true; } });
  scene.add(p.group); people.push(p);
  p.update(0.016);
  rows.push({ name: o.name, ...p.stats(), ms });
  return p;
}

let target: Person | null = null;
function shot(a: string) {
  const p = target ?? people[0];
  const h = p.options.body.height;
  const head = new THREE.Vector3(); p.eyes(head);
  const ang: Record<string, number> = { front: 0, three: -0.75, side: -Math.PI / 2, back: Math.PI, head: 0, headSide: -Math.PI / 2, headThree: 0.6 };   // (the sheets' side view is the right side, nose to the right)
  // yaw<deg> (yaw0, yaw45, yaw90, yaw-45): the head close up from that many degrees round to the person's right;
  // game<deg>: the same angle at game distance (2.5 m, the venue camera's field of view), for what a beard or a
  // hairline does at the size it is played at; shoe<deg>: the feet close up
  const ym = /^(yaw|game|shoe|bust|foot|collar|hair|near)(-?\d+)$/.exec(a);
  const r = ym ? -Number(ym[2]) * Math.PI / 180 : ang[a] ?? 0;
  if (ym && ym[1] === 'game') {
    camera.fov = 55; camera.position.set(head.x + Math.sin(r) * 2.5, head.y + 0.1, head.z + Math.cos(r) * 2.5);
    camera.lookAt(head.x, head.y - 0.02, head.z);
  } else if (ym && ym[1] === 'shoe') {
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 1.9, 0.22, Math.cos(r) * 1.9);
    camera.lookAt(p.group.position.x, 0.1, 0.04);
  } else if (ym && ym[1] === 'foot') {
    // (2026-11-15) the feet from above, as a standing person's shoes are seen (the sheets' front views look down on them)
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 1.25, 0.8, Math.cos(r) * 1.25);
    camera.lookAt(p.group.position.x, 0.04, 0.05);
  } else if (ym && ym[1] === 'collar') {
    // (2026-11-16) the collar and the chest close up, from a little above (the neckline, an open shirt's fronts)
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 1.0, h * 0.88, Math.cos(r) * 1.0);
    camera.lookAt(p.group.position.x, h * 0.8, 0.03);
  } else if (ym && ym[1] === 'hair') {
    // (cast r2) the whole length of long hair, from above the crown to below the shoulder blades
    camera.fov = 26; camera.position.set(head.x + Math.sin(r) * 1.25, head.y - 0.12, head.z + Math.cos(r) * 1.25);
    camera.lookAt(head.x, head.y - 0.17, head.z - 0.03);
  } else if (ym && ym[1] === 'near') {
    // (cast r2) as the venue's third-person camera sees the head at about a metre (a wide lens): what a hard alpha edge does at that size
    camera.fov = 50; camera.position.set(head.x + Math.sin(r) * 1.0, head.y + 0.12, head.z + Math.cos(r) * 1.0);
    camera.lookAt(head.x, head.y - 0.05, head.z);
  } else if (ym && ym[1] === 'bust') {
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 2.6, h * 0.8, Math.cos(r) * 2.6);
    camera.lookAt(p.group.position.x, h * 0.78, 0);
  } else if (ym) {
    camera.fov = 22; camera.position.set(head.x + Math.sin(r) * 0.8, head.y - 0.02, head.z + Math.cos(r) * 0.8);
    camera.lookAt(head.x, head.y - 0.035, head.z - 0.02);
  } else if (a.startsWith('head')) {
    const d = 1.0;
    camera.fov = 22; camera.position.set(head.x + Math.sin(r) * d, head.y - 0.02, head.z + Math.cos(r) * d);
    camera.lookAt(head.x, head.y - 0.03, head.z);
  } else {
    const d = h * 4.2;
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * d, h * 0.53, Math.cos(r) * d);
    camera.lookAt(p.group.position.x, h * 0.5, 0);
  }
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  for (let i = 0; i < 3; i++) { for (const pp of people) { pp.update(0); held?.(pp); } renderer.render(scene, camera); }
  return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
}

// ---- (2026-11-30) test poses for the rig review: held still, the same on the GLB and the code-built person
const clips = new ClipLayer();
let held: ((p: Person) => void) | null = null;
const _zq = new THREE.Quaternion(), _zax = new THREE.Vector3(0, 0, 1);
function pose(name: string) {
  const bone = (p: Person, n: string) => p.group.getObjectByName(n) as THREE.Bone | undefined;
  const settle = (p: Person, anim: 'idle' | 'walk' | 'sit' | 'talk', seconds: number) => { p.lookAt(null); p.play(anim); for (let t = 0; t < seconds; t += 1 / 60) p.update(1 / 60); };
  const arms = (p: Person, deg: number) => {       // both arms `deg` out from hanging, everything else in the rest pose
    p.group.traverse((o) => { if ((o as THREE.Bone).isBone) o.quaternion.identity(); });
    const k = deg * Math.PI / 180 - p.rig.armAngle;
    bone(p, 'armL')?.quaternion.copy(_zq.setFromAxisAngle(_zax, k)); bone(p, 'armR')?.quaternion.copy(_zq.setFromAxisAngle(_zax, -k));
    const root = bone(p, 'root'); if (root) root.position.set(0, 0, 0);
  };
  for (const p of people) { clips.stop(p); clips.forget(p); p.group.position.y = 0; }
  const P: Record<string, (p: Person) => void> = {
    rest: (p) => arms(p, p.rig.armAngle * 180 / Math.PI), T: (p) => arms(p, 90), A: (p) => arms(p, 42),
    idle: (p) => settle(p, 'idle', 1.2), talk: (p) => { p.say('So what are you driving tonight then', 4); settle(p, 'talk', 2.2); },
    walk: (p) => { p.play('idle'); p.update(1); settle(p, 'walk', 1.02); }, walk2: (p) => { p.play('idle'); p.update(1); settle(p, 'walk', 1.5); },
    sit: (p) => settle(p, 'sit', 1.2),
    drive: (p) => { settle(p, 'sit', 1.2); clips.play(p, 'drive', { upper: true, phase: 0 }); for (let i = 0; i < 40; i++) { p.update(1 / 60); clips.apply(p, 1 / 60); } },
    cheer: (p) => { settle(p, 'idle', 1.2); clips.play(p, 'cheer', { phase: 0 }); for (let i = 0; i < 40; i++) { p.update(1 / 60); clips.apply(p, 1 / 60); } },
    look: (p) => { p.play('idle'); p.lookAt(new THREE.Vector3(p.group.position.x + 2.5, 1.9, 1.2)); for (let i = 0; i < 90; i++) p.update(1 / 60); },
  };
  const f = P[name]; if (!f) return { error: 'pose: ' + Object.keys(P).join(', ') };
  for (const p of people) f(p);
  // shot() calls update(0), which rewrites the builder's own pose: re-apply what a hold needs after it
  held = name === 'rest' || name === 'T' || name === 'A' ? f : name === 'drive' || name === 'cheer' ? (p) => { clips.apply(p, 0); } : null;
  for (const p of people) p.group.updateMatrixWorld(true);
  renderer.render(scene, camera);
  return { pose: name, people: people.length, seat: name === 'sit' || name === 'drive' };
}

async function main() {
  await new Promise((r) => setTimeout(r, 50));
  if (view === 'one') {
    const id = (q.get('who') ?? 'mateo-reyes') as CastId;
    // ?fh=<facial hair> and ?hair=<style> try another value on the same character (the beard and hair comparisons);
    // ?who=preset-<name> is one of the builder's own presets (the regression heads), &grey= its share of grey strands
    const o = id.startsWith('preset-') ? preset(id.slice(7) as PresetName) : castPerson(id);
    if (q.get('grey')) o.look = { ...o.look, grey: Number(q.get('grey')) };
    if (q.get('fh')) o.look = { ...o.look, facialHair: q.get('fh') as typeof o.look.facialHair };
    if (q.get('hair')) o.look = { ...o.look, hair: q.get('hair') as typeof o.look.hair };
    // (2026-11-30) &face=jaw:1.05,width:1.0 and &look=skin:0xc08a66,stubbleAmt:0.84 and &body=shoulders:1.6 try other
    // numbers on the same character without touching the catalog (the likeness passes' quick comparisons)
    const over = (k: string) => Object.fromEntries((q.get(k) ?? '').split(',').filter(Boolean).map((kv) => { const [n, v] = kv.split(':'); return [n, v === 'null' ? null : Number(v)]; }));
    if (q.get('face')) o.face = { ...o.face, ...over('face') };
    if (q.get('look')) o.look = { ...o.look, ...over('look') };
    if (q.get('body')) o.body = { ...o.body, ...over('body') };
    if (q.get('glb') === '1') {
      glbChoice = glbTierFor((q.get('tier') ?? 'ultra') as 'low' | 'hd' | 'ultra', q.get('phone') === '1');
      await preloadCastGlb(o, glbChoice);
    }
    target = add(o, 0);
    target.play('idle');
    if (target.group.userData.glb) await warmCastGlb(renderer, target.group, camera, scene);
    if (q.get('code') === '1') add(o, -1.1, 0, false).play('idle');
  } else if (view === 'lineup') {
    CAST.forEach((c, i) => add(castPerson(c.id), (i - 2.5) * 0.85));
    camera.position.set(0, 1.0, 9.5); camera.lookAt(0, 0.9, 0);
  } else if (view === 'crowd') {
    const n = Number(q.get('n') ?? 18);
    for (let i = 0; i < n; i++) add(crowdPerson(500 + i * 13, i), ((i % 9) - 4) * 0.8 + (i >= 9 ? 0.4 : 0), 0).group.position.z = i >= 9 ? -1.4 : 0;
    camera.position.set(0, 1.4, 11); camera.lookAt(0, 0.9, -0.5);
  }
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const cam = (px: number, py: number, pz: number, tx: number, ty: number, tz: number, fov = 26) => {
    camera.fov = fov; camera.position.set(px, py, pz); camera.lookAt(tx, ty, tz);
    renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    for (let i = 0; i < 3; i++) { for (const pp of people) { pp.update(0); held?.(pp); } renderer.render(scene, camera); }
    return true;
  };
  window.__cast = { ready: true, shot, pose, cam, stats: () => rows, glb: () => ({ ...castGlbReport(), person: target?.group.userData.glbInfo ?? null, stats: target?.stats() ?? null }), render: () => { renderer.render(scene, camera); return renderer.info.render; } };
}
window.__cast = { ready: false };
main().catch((e) => { window.__cast = { ready: false, error: String((e as Error)?.stack ?? e) }; });
