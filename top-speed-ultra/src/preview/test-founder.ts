// Test page for the Founder Edition's two looks (owner-refs/briefs/founder-flames-emblem-2026-12-21.md) without the
// game round them: Founder Fire on the car, driven along a straight or a bend, from any camera, by night, dusk or day,
// on the realistic looks or Retro. One page, many shots: a script calls window.__fire({...}) for each and takes its
// picture (tools: any Playwright page; the build is tools/preview-shoot.mjs's). The light here is this page's own,
// near the game's: the game's own frames are the proof, these are for tuning the shader.
//   view: chase | side | rear34 | seat | front34 | top | cam (with cam: [x,y,z], at: [x,y,z], fov)
//   mph, secs (how long it has burnt), throttle 0..1, bend (1/m, + left), time: night | dusk | day
//   look: low | high | ultra | retro, reduced, portrait-ness from the window's own size
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildCar } from './car';
import { shapeFor } from './car-shape';
import { bodyFor } from './car-body';
import { FounderFire, type FirePhysics } from '../game/vehicle/FounderFire';
import { RetroStyle, GAME_RETRO } from '../game/render/style';
import { ORIGIN } from '../game/world/Path';
import { buildCockpit, type Cockpit } from './cockpit';
import { drawEmblem, emblemDesign } from './founder-emblem';
import { WHEEL_AT, WHEEL_TILT } from './spec';
import { seatOffset } from './car-shape';

interface Opts { view?: string; mph?: number; secs?: number; throttle?: number; bend?: number; time?: 'night' | 'dusk' | 'day'; look?: 'low' | 'high' | 'ultra' | 'retro'; reduced?: boolean; cam?: number[]; at?: number[]; fov?: number; fire?: boolean; tier?: 'low' | 'high' }
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
document.body.style.margin = '0'; document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio || 1); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 1000);
ORIGIN.x = 0; ORIGIN.z = 0;

// the road: grey slabs with joints and lane lines, walls either side
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d')!;
  g.fillStyle = '#8d8a83'; g.fillRect(0, 0, 512, 512);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) { const v = 120 + rnd() * 40 | 0; g.fillStyle = `rgba(${v},${v - 3},${v - 8},0.35)`; g.fillRect(rnd() * 512, rnd() * 512, 2, 2); }
  g.strokeStyle = 'rgba(60,58,54,0.6)'; g.lineWidth = 2; g.strokeRect(1, 1, 510, 510);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 160); t.anisotropy = 4;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(44, 600), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); road.rotation.x = -Math.PI / 2; road.name = 'road'; scene.add(road);
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.6 }), 200), m = new THREE.Matrix4();
  let k = 0; for (const x of [-5.5, -1.83, 1.83, 5.5]) for (let z = -300; z < 300; z += 12) if (k < 200) dash.setMatrixAt(k++, m.makeTranslation(x, 0.01, z));
  scene.add(dash);
  for (const x of [-14, 16]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.4, x < 0 ? 0.9 : 4, 600), new THREE.MeshStandardMaterial({ color: x < 0 ? 0x9b9890 : 0xa98a5f, roughness: 0.9 })); w.position.set(x, x < 0 ? 0.45 : 2, 0); scene.add(w); }
}
const pm = new THREE.PMREMGenerator(renderer); const roomEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture;
// (the night's: a dark sky, a few warm lamps along the road)
const nightEnv = (() => { const e = new THREE.Scene(); e.background = new THREE.Color(0x05070f); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 0.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(16) })); m.position.set(i % 2 ? 5 : -5, 6, (i - 4) * 5); e.add(m); } return pm.fromScene(e, 0.02).texture; })(); pm.dispose();
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1), sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-6, 9, 4); scene.add(hemi, sun);
const light = (t: string) => {
  if (t === 'day') { scene.background = new THREE.Color(0x9fc4e8); hemi.color.set(0xcfe4ff); hemi.groundColor.set(0x8a857a); hemi.intensity = 1.2; sun.color.set(0xfff2dc); sun.intensity = 3.0; scene.environment = roomEnv; }
  else if (t === 'dusk') { scene.background = new THREE.Color(0x4a3f58); hemi.color.set(0xb8a0c0); hemi.groundColor.set(0x3a3030); hemi.intensity = 0.35; sun.color.set(0xff9a5a); sun.intensity = 0.7; scene.environment = roomEnv; }
  else { scene.background = new THREE.Color(0x03050b); hemi.color.set(0x3a4a78); hemi.groundColor.set(0x0a0a10); hemi.intensity = 0.25; sun.color.set(0xffc890); sun.intensity = 0.25; scene.environment = nightEnv; }
};

// the car on its root and body, as PlayerCar parents them
const root = new THREE.Group(), body = new THREE.Group(); root.rotation.order = 'YXZ'; root.add(body); scene.add(root);
const cars: Record<string, THREE.Group> = {};
const carAt = (q: 'phone' | 'high') => { for (const k in cars) cars[k].visible = false; const c = cars[q] ??= (() => { const g = buildCar({ car: 'oc-hyper', quality: q, cabin: 'full', edition: 'founder' }); body.add(g); return g; })(); c.visible = true; return c; };
let style: RetroStyle | null = null, composer: EffectComposer | null = null;
const fires: Partial<Record<'low' | 'high', FounderFire>> = {};
const eyeAt = bodyFor('oc-hyper').eye.clone().add(new THREE.Vector3(...(shapeFor('oc-hyper').eyeNudge ?? [0, 0, 0])));

(window as unknown as { __fire: unknown }).__fire = (o: Opts = {}) => {
  const look = o.look ?? 'high', high = look === 'high' || look === 'ultra', time = o.time ?? 'night';
  light(time); carAt(high ? 'high' : 'phone');
  const tier = o.tier ?? (high ? 'high' : 'low');
  for (const k of ['low', 'high'] as const) if (fires[k]) fires[k]!.mesh.visible = false;
  const fire = fires[tier] ??= (() => { const f = new FounderFire(tier); scene.add(f.mesh); return f; })();
  fire.reduced = !!o.reduced; fire.clear();
  // the drive: the car at a steady speed along a bend, stepped as the physics steps, ending at the scene's middle
  const v = (o.mph ?? 200) / 2.236936, secs = o.secs ?? 2, n = Math.round(secs * 120), bend = o.bend ?? 0, dt = 1 / 120;
  const P: FirePhysics & { px: number } = { x: 0, y: 0, z: 0, psi: Math.PI, vx: v, altitude: 0, airborne: false, throttleOut: o.throttle ?? 1, ay: 0, px: 0 };
  const pts: number[][] = []; { let x = 0, z = 0, psi = Math.PI; for (let i = 0; i <= n; i++) { pts.push([x, z, psi]); x -= Math.sin(psi) * v * dt; z -= Math.cos(psi) * v * dt; psi -= bend * v * dt; } pts.reverse(); }
  const place = () => { root.position.set(P.x, P.y, P.z); root.rotation.y = P.psi + Math.PI; };
  for (let i = 0; i <= n; i++) {
    [P.x, P.z, P.psi] = pts[i]; if (o.fire !== false) fire.step(P, dt);
    if ((n - i) % 2 === 0) { place(); fire.update(1 / 60, 1, P, { root, body }, time === 'day' ? 1 : time === 'dusk' ? 0.4 : 0, look === 'retro'); }
  }
  root.updateMatrixWorld(true);
  const w = innerWidth, h = innerHeight, portrait = w / h < 0.95, L = (x: number, y: number, z: number) => root.localToWorld(new THREE.Vector3(x, y, z)), sk = 0.9;
  const see = (p: THREE.Vector3, at: THREE.Vector3, fov: number) => { camera.position.copy(p); camera.up.set(0, 1, 0); camera.lookAt(at); camera.fov = fov; };
  const view = o.view ?? 'chase';
  let seat = 0;
  if (view === 'chase') see(L(0, (portrait ? 2.9 : 2.25) - 0.25 * sk + 0.7, (portrait ? 8.2 : 6.6) + 1.4 * sk), L(0, 0.9, -3.5), (portrait ? 80 : 60) + 6.5 + 6 * sk);
  else if (view === 'side') see(L(-9.5, 1.15, 4.5), L(0, 0.55, 3.2), 46);
  else if (view === 'rear34') see(L(-4.6, 1.35, 8.2), L(0.2, 0.55, 1.2), 46);
  else if (view === 'front34') see(L(-4.2, 0.95, -5.2), L(0, 0.5, 0.6), 46);
  else if (view === 'top') see(L(0, 14, 9), L(0, 0, 7), 60);
  else if (view === 'back') { see(L(0, 1.15, 2.6), L(0, 1.05, 30), 62); }
  else if (view === 'seat') {
    seat = 1; camera.position.copy(eyeAt); body.localToWorld(camera.position);
    const base = (portrait ? Math.min(76, Math.max(62, 2 * Math.atan(Math.tan(25 * Math.PI / 180) / (w / h)) * 180 / Math.PI)) : 58) + 3, fov = base + 13 + sk, pitch = portrait ? -Math.atan((1 - 2 * 0.31) * Math.tan(fov / 2 * Math.PI / 180)) : -0.24;
    camera.quaternion.copy(root.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, 0, 'YXZ'))); camera.fov = fov;
  } else see(L(...(o.cam as [number, number, number])), L(...(o.at as [number, number, number])), o.fov ?? 46);
  camera.aspect = w / h; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  fire.aim(camera.position, seat);
  for (const k of ['glass', 'frit', 'interior', 'seatSil', 'louvre', 'louvreFrame']) body.traverse((x) => { if (x.name === k) x.visible = seat === 0; });
  renderer.setPixelRatio(devicePixelRatio || 1); renderer.setSize(w, h, false);
  const info = renderer.info; info.autoReset = false; info.reset();
  if (look === 'retro') {
    style ??= new RetroStyle(renderer, GAME_RETRO); style.attach(scene, []);
    const day = time === 'day' ? 1 : time === 'dusk' ? 0.4 : 0;
    style.render(scene, camera, { sunDir: sun.position.clone().normalize(), daylight: day, saturation: 1, hemi });
  } else {
    if (style) { style.detach(); style = null; }
    if (high) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      if (!composer || composer.renderTarget1.width !== size.x || composer.renderTarget1.height !== size.y) {
        composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
        composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(size, 0.3, 0.45, 0.85)); composer.addPass(new OutputPass());
      }
      composer.render(1 / 60);
    } else renderer.render(scene, camera);
  }
  info.autoReset = true;
  return { ...fire.state, calls: info.render.calls, tris: info.render.triangles };
};
// the wheel's emblem: __emblem({ n (null: TEST), view: seat | close | angle | phone, steer (rad, + left), time, look, fire
// (0..1, with mph for its colour), revs, clock }): the Founder Edition's own cockpit with that number's crest on the wheel
interface EOpts { n?: number | null; view?: string; steer?: number; time?: 'night' | 'dusk' | 'day'; look?: 'low' | 'high' | 'ultra' | 'retro'; fire?: number; color?: number[]; tail?: number[]; revs?: number; clock?: number; edition?: 'founder' | 'standard'; yaw?: number; pitch?: number; d?: number; fov?: number }
let cab: { key: string; ck: Cockpit } | null = null;
(window as unknown as { __emblem: unknown }).__emblem = (o: EOpts = {}) => {
  const look = o.look ?? 'ultra', high = look === 'high' || look === 'ultra', q = high ? 'high' : 'phone', n = o.n === undefined ? null : o.n, time = o.time ?? 'day';
  light(time); for (const k in cars) cars[k].visible = false; for (const k of ['low', 'high'] as const) if (fires[k]) fires[k]!.mesh.visible = false;
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
  const key = q + n + (o.edition ?? 'founder');
  if (cab?.key !== key) { if (cab) body.remove(cab.ck.group); cab = { key, ck: buildCockpit({ car: 'oc-hyper', quality: q, body: true, serial: n, edition: o.edition }) }; body.add(cab.ck.group); }
  const ck = cab.ck; ck.group.visible = true; ck.wheel.rotation.z = o.steer ?? 0;
  ck.setInstruments?.({ rpm: 3000 + 5000 * (o.revs ?? 0.4), rpmFrac: o.revs ?? 0.4, mph: 88, gear: '4' });
  const E = ck.emblem;
  E?.light(time === 'day' ? 1 : time === 'dusk' ? 0.4 : 0, look === 'retro');
  E?.fire(o.fire ?? 0, new THREE.Vector3(...((o.color ?? [1.5, 0.22, 0.02]) as [number, number, number])), new THREE.Vector3(...((o.tail ?? [1.2, 0.16, 0]) as [number, number, number])));
  const clock = o.clock ?? 3; for (let i = 0; i < 40; i++) ck.update?.(clock / 40);
  root.updateMatrixWorld(true);
  const w = innerWidth, h = innerHeight, portrait = w / h < 0.95, at = WHEEL_AT.clone().add(new THREE.Vector3(...seatOffset(shapeFor('oc-hyper')))), N = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(1, 0, 0), WHEEL_TILT);
  const hub = at.clone().addScaledVector(new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), WHEEL_TILT), 0.0062);
  if ((o.view ?? 'close') === 'seat') {
    const base = (portrait ? Math.min(76, Math.max(62, 2 * Math.atan(Math.tan(25 * Math.PI / 180) / (w / h)) * 180 / Math.PI)) : 58) + 3, fov = base + 13, pitch = portrait ? -Math.atan((1 - 2 * 0.31) * Math.tan(fov / 2 * Math.PI / 180)) : -0.24;
    camera.position.copy(eyeAt); camera.quaternion.setFromEuler(new THREE.Euler(pitch, 0, 0, 'YXZ')); camera.fov = fov;
  } else {
    const d = o.d ?? 0.16, yaw = o.yaw ?? (o.view === 'angle' ? 0.7 : 0), pitch = o.pitch ?? (o.view === 'angle' ? 0.25 : 0);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyAxisAngle(new THREE.Vector3(1, 0, 0), WHEEL_TILT);
    camera.position.copy(hub).addScaledVector(dir, d); camera.up.set(0, 1, 0); camera.lookAt(hub); camera.fov = o.fov ?? 34;
  }
  void N;
  camera.near = 0.01; camera.aspect = w / h; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  renderer.setPixelRatio(devicePixelRatio || 1); renderer.setSize(w, h, false);
  const info = renderer.info; info.autoReset = false; info.reset();
  if (look === 'retro') { style ??= new RetroStyle(renderer, GAME_RETRO); style.attach(scene, []); style.render(scene, camera, { sunDir: sun.position.clone().normalize(), daylight: time === 'day' ? 1 : time === 'dusk' ? 0.4 : 0, saturation: 1, hemi }); }
  else {
    if (style) { style.detach(); style = null; }
    if (high) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      if (!composer || composer.renderTarget1.width !== size.x || composer.renderTarget1.height !== size.y) {
        composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
        composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(size, 0.3, 0.45, 0.85)); composer.addPass(new OutputPass());
      }
      composer.render(1 / 60);
    } else renderer.render(scene, camera);
  }
  info.autoReset = true; ck.group.visible = false;
  return { calls: info.render.calls, tris: info.render.triangles, text: E?.design.text, fold: E?.design.fold };
};
// the flat ones: a sheet of numbers, each `px` a side
(window as unknown as { __flat: unknown }).__flat = (o: { ns: (number | null)[]; px?: number; cols?: number }) => {
  const px = o.px ?? 220, cols = o.cols ?? o.ns.length; let c = document.getElementById('flat') as HTMLCanvasElement | null;
  if (!c) { c = document.createElement('canvas'); c.id = 'flat'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:5;background:#0c0f15'; document.body.appendChild(c); }
  const k = devicePixelRatio || 1; c.width = innerWidth * k; c.height = innerHeight * k; c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
  const g = c.getContext('2d')!; g.scale(k, k); g.fillStyle = '#0c0f15'; g.fillRect(0, 0, innerWidth, innerHeight);
  o.ns.forEach((n, i) => drawEmblem(g, emblemDesign(n), (i % cols) * px, Math.floor(i / cols) * px, px));
  return { n: o.ns.length };
};
(window as unknown as { __flatOff: unknown }).__flatOff = () => { document.getElementById('flat')?.remove(); return {}; };
(window as unknown as { __previewReady: boolean }).__previewReady = true;
