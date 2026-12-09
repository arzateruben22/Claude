// Test page for the Rossini Scarlatta's steering wheel alone, straight on, lit like the owner's wheel reference
// (owner-refs/images/car2/wheel/wheel-ref-1.webp): a dark cabin, a warm key from the upper left, a red ambient glow.
// Preview light only, not the game's: the seat view (test-car.ts view=seat&car=rossini-scarlatta) shows the wheel in
// the game's own cabin light.
//   &q=high|phone   &d=metres (the camera's distance, default 0.78)   &cy=metres (its height over the hub, default 0.012)
//   &fov=deg (default 30)   &yaw=deg &pitch=deg (swing the camera round the hub: a three-quarter look)   &glow=0..2 (the red glow)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeStage } from './stage';
import { Kit } from './car-kit';
import * as DS from './car-dash';
import { addScarlattaWheel, addScarlattaPaddles, scarlattaWheelMats } from './scarlatta-wheel';
import { scarlattaCabinLight, scarlattaCabinOff } from './scarlatta-cabin';

const q = new URLSearchParams(location.search);
const quality = (q.get('q') ?? 'high') as 'high' | 'phone', high = quality === 'high';
const stage = await makeStage({ stretch: false, fov: Number(q.get('fov') ?? 30), near: 0.02, far: 20 });
const { scene, camera, renderer } = stage;
scene.background = new THREE.Color(0x030203);

// the studio's environment (what the bronze and the carbon mirror): a dark room with a warm soft box up and to the
// left, a cooler strip overhead, and red strips low at either side and behind
{
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x020202);
  const room = new RoomEnvironment(); room.scale.setScalar(0.35); env.add(room);
  room.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && m.color) m.color.multiplyScalar(0.12); if (m && (m as unknown as { emissive?: THREE.Color }).emissive) (m as unknown as { emissiveIntensity: number }).emissiveIntensity *= 0.1; });
  const panel = (w: number, h: number, col: number, k: number, p: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p); m.lookAt(0, 0, 0); env.add(m);
  };
  const glow = Number(q.get('glow') ?? 1), K = Number(q.get('key') ?? 1);
  panel(2.2, 1.3, 0xffc890, 7 * K, [-2.4, 2.6, 2.4]);      // the warm key, up and to the left
  panel(3.0, 0.35, 0xfff0e0, 5 * K, [0.6, 3.2, 1.0]);      // a strip overhead
  panel(0.5, 2.6, 0xffd8b0, 3 * K, [3.4, 1.0, 1.6]);       // a slim warm strip to the right (the bronze's second highlight)
  panel(1.2, 2.2, 0xff2a14, 1.3 * glow, [-3.2, -1.2, 0.4]);
  panel(1.2, 2.2, 0xff2a14, 1.3 * glow, [3.2, -1.2, 0.4]);
  panel(3.0, 0.6, 0xff3a1c, 1.2 * glow, [0, -2.4, -2.2]);
  panel(4.5, 3.0, 0xb09a86, 0.8 * K, [0, 0.2, 3.6]);    // a dim warm wall behind the camera: what the bronze's flat faces mirror
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.02).texture;
  pm.dispose();
}
// direct light for the leather: the warm key, a dim cool fill, the red glow from below and behind
const key = new THREE.SpotLight(0xffd2a8, 5 * Number(q.get('key') ?? 1), 6, 0.6, 0.7, 1.6); key.position.set(-0.9, 0.9, 1.1); key.target.position.set(0, 0, 0); scene.add(key, key.target);
const fill = new THREE.DirectionalLight(0xbfd0ff, 0.12); fill.position.set(0.8, 0.3, 1.5); scene.add(fill);
for (const [x, y, z] of [[-0.5, -0.35, 0.25], [0.5, -0.35, 0.25], [0, 0.25, -0.25]] as [number, number, number][]) { const l = new THREE.PointLight(0xff2010, 0.35 * Number(q.get('glow') ?? 1), 1.6, 2); l.position.set(x, y, z); scene.add(l); }

// the wheel, its paddles, and the red cluster behind it
const root = new THREE.Group(); scene.add(root);
const wk = new Kit();
// (&part=paddles: the paddles alone, for a close look at them; &cx= moves the camera's aim across)
if (q.get('part') !== 'paddles') addScarlattaWheel(wk, { high });
addScarlattaPaddles(wk, null, { high });
wk.build(scarlattaWheelMats(quality), root);
for (const k of (q.get('hide') ?? '').split(',').filter(Boolean)) root.traverse((o) => { if (o.name === k) o.visible = false; });
// (this page has its own light: the bronze mirrors the studio, not the cabin's picture; &cabin=day|night shows the picture)
if (q.get('cabin')) scarlattaCabinLight(q.get('cabin') === 'night' ? 0 : 1); else scarlattaCabinOff();
{
  const dash = DS.hyperDash(quality, 'red');
  dash.update(Object.assign(DS.dashReadout(), { mph: 0, gear: 'N', rpm: 900, rpmFrac: 0.11, kw: 0, kwMax: 900, profile: 'sport', tcs: true, abs: true }), !high);
  // (the display's top half is the cluster: 4:1)
  const g = new THREE.PlaneGeometry(0.34, 0.085), uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + uv.getY(i) * 0.5);
  const scr = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: dash.tex, toneMapped: false, color: 0x6e6e6e }));
  scr.position.set(0, 0.1, -0.12); root.add(scr);
  // (the cabin behind: black, unlit, with a faint red wash low down as the picture's ambient lines throw)
  const hood = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ color: 0x030203 }));
  hood.position.set(0, 0, -0.16); root.add(hood);
  for (const sd of [-1, 1]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff1a0a).multiplyScalar(0.5) })); s.position.set(sd * 0.29, -0.2, -0.155); s.rotation.z = sd * 0.5; root.add(s); }
}
const d = Number(q.get('d') ?? 0.78), cy = Number(q.get('cy') ?? 0.012), yaw = Number(q.get('yaw') ?? 0) * Math.PI / 180, pitch = Number(q.get('pitch') ?? 0) * Math.PI / 180;
const cx = Number(q.get('cx') ?? 0);
camera.position.set(cx + Math.sin(yaw) * Math.cos(pitch) * d, cy + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
camera.lookAt(cx, cy, 0);
camera.updateProjectionMatrix();
let tris = 0; root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
console.warn('[scar-wheel] ' + JSON.stringify({ quality, tris: Math.round(tris), meshes: root.children.length }));
await stage.ready(3);
