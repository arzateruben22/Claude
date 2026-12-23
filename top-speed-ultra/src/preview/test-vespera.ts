// Turntable sheets for the prize bodies beside the paid cars (owner-refs/briefs/prize-cars-2026-12-21.md, "Proof"):
// one page draws a grid of views of one car on the garage's showroom stage (reveal.ts), so a sheet of the OC Vespera
// and a sheet of the OC Hypercar are the same room, the same lights and the same cameras.
//   ?car=vespera | oc-hyper | rossini-scarlatta | rossini-corsa | ...   (vespera: the body on its donor, as the game fits it)
//   &q=high|phone
//   &set=turn (eight turntable angles, the stage's own camera) | low (four low three-quarter close-ups) |
//        detail (nose, tail, wheel, cabin close-ups) | doors (the butterfly doors at four openings) | top
//   &cols=4            cells across
//   &parked=1          the body as the walking pages park it (lamps dark)   &drive=1  as the drive scene builds it
//   &doors=0..1        the butterfly doors' opening on every cell
//   &lamps=brake|left|right|reverse|off   the switched lamps
//   &day=1             a plain daylight studio instead of the night showroom (for reading panel gaps and surfaces)
// Logs (console.warn, so preview-shoot prints it): the car's visible meshes, triangles and draw calls, by material name.
import * as THREE from 'three';
import { makeStage } from './stage';
import { buildReveal, WAKE_ONLY_SECONDS } from './reveal';
import { WAKE } from './car-wake';
import { buildVespera, DONOR } from '../ultra/vespera';
import type { CarId } from './car-shape';

const q = new URLSearchParams(location.search);
const quality = (q.get('q') ?? 'high') as 'high' | 'phone';
const which = q.get('car') ?? 'vespera';
const set = q.get('set') ?? 'turn';
const cols = Number(q.get('cols') ?? 4);
const vespera = which === 'vespera';
const stage = await makeStage({ stretch: false });
const st = buildReveal(stage.renderer, quality, (vespera ? DONOR : which) as CarId);
const pose = st.pose(WAKE_ONLY_SECONDS, 'wake');
WAKE.value = pose.wake;
stage.renderer.toneMappingExposure = pose.exposure;
stage.renderer.shadowMap.enabled = false;

let body: ReturnType<typeof buildVespera> | null = null;
if (vespera) {
  body = buildVespera(quality === 'high', q.get('drive') === '1', q.get('parked') === '1');
  // (as atelier.ts replaceExterior: the donor's exterior hidden, its contact shadow kept)
  for (const o of st.car.children) if (o.name !== 'contact-shadow') o.visible = false;
  st.car.add(body.group);
  const lamps = q.get('lamps');
  body.lamps(lamps === 'brake', lamps === 'left' ? -1 : lamps === 'right' ? 1 : 0, lamps === 'reverse', Infinity);
  if (q.get('doors')) body.doors(Number(q.get('doors')));
}

// a plain daylight studio: a pale floor and sky, one sun, for reading the surfaces and the gaps
if (q.get('day') === '1') {
  st.scene.background = new THREE.Color(0x8f9aa6);
  st.scene.fog = null;
  const sun = new THREE.DirectionalLight(0xfff4e2, 2.2); sun.position.set(-3, 7, -5); st.scene.add(sun);
  st.scene.add(new THREE.HemisphereLight(0xdfe8f4, 0x5a5650, 1.1));
  stage.renderer.toneMappingExposure = 0.8;
}

// what the car costs: visible meshes under the car's group, by name
{
  const by: Record<string, number> = {}; let tris = 0, calls = 0;
  st.car.traverseVisible((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    tris += n; calls++; const k = m.name || (m.material as THREE.Material).name || '?'; by[k] = (by[k] ?? 0) + Math.round(n);
  });
  console.warn('[vespera-sheet] ' + JSON.stringify({ car: which, quality, set, tris: Math.round(tris), calls, by }));
}

type Cell = { yaw: number; cam?: [number, number, number]; at?: [number, number, number]; fov?: number; doors?: number };
const D = Math.PI / 180;
const SETS: Record<string, Cell[]> = {
  // eight turntable angles from the stage's own camera (the car turns, the room and its lights stay)
  turn: [0, 45, 90, 135, 180, 225, 270, 315].map((a) => ({ yaw: a * D })),
  // low three-quarter close-ups: front left, front right, rear left, rear right
  low: [
    { yaw: 0, cam: [-3.5, 0.42, -4.6], at: [0.1, 0.5, -0.5], fov: 26 },
    { yaw: 70 * D, cam: [-3.5, 0.42, -4.6], at: [0.1, 0.5, -0.5], fov: 26 },
    { yaw: 180 * D, cam: [-3.5, 0.42, -4.6], at: [0.1, 0.52, -0.3], fov: 26 },
    { yaw: 250 * D, cam: [-3.5, 0.42, -4.6], at: [0.1, 0.52, -0.3], fov: 26 },
  ],
  detail: [
    { yaw: 0, cam: [-2.3, 0.62, -3.5], at: [-0.75, 0.5, -1.7], fov: 22 },          // the nose and lamp
    { yaw: 180 * D, cam: [-2.3, 0.7, -3.5], at: [-0.6, 0.55, -1.9], fov: 22 },     // the tail and lamp
    { yaw: 62 * D, cam: [-3.4, 0.5, -3.4], at: [-0.75, 0.38, -1.0], fov: 14 },     // the front wheel, brake behind it
    { yaw: 58 * D, cam: [-2.6, 1.5, -3.2], at: [-0.5, 0.85, -0.6], fov: 22 },      // the cabin through the glass
  ],
  doors: [0.33, 0.66, 1, 1].map((d, i) => ({ yaw: (i === 3 ? 150 : -16) * D, cam: [-6.65, 2.23, -8.96] as [number, number, number], at: [0.12, 0.86, 0.06] as [number, number, number], fov: 17, doors: d })),
  top: [{ yaw: 0, cam: [-0.01, 9.5, -0.6], at: [0, 0.5, 0], fov: 32 }, { yaw: 90 * D, cam: [-9, 0.8, 0], at: [0, 0.62, 0], fov: 30 }, { yaw: 28 * D, cam: [-9, 0.8, 0], at: [0, 0.62, 0], fov: 30 }, { yaw: 208 * D, cam: [-9, 0.8, 0], at: [0, 0.62, 0], fov: 30 }],
};
const cells = SETS[set] ?? SETS.turn;
const rows = Math.ceil(cells.length / cols);
const table = st.car.parent!;
const cam0 = st.camera.position.clone(), q0 = st.camera.quaternion.clone();
const project = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;   // (the stage's own camera re-frames by aspect)
const r = stage.renderer;
let info = { calls: 0, tris: 0 };
stage.setRender(() => {
  const W = innerWidth, H = innerHeight, cw = Math.floor(W / cols), ch = Math.floor(H / rows);
  r.setScissorTest(true);
  cells.forEach((c, i) => {
    const cx = (i % cols) * cw, cy = H - (Math.floor(i / cols) + 1) * ch;
    r.setViewport(cx, cy, cw, ch); r.setScissor(cx, cy, cw, ch);
    table.rotation.y = c.yaw;
    if (body && (c.doors !== undefined || q.get('doors'))) body.doors(c.doors ?? Number(q.get('doors')));
    st.camera.aspect = cw / ch;
    if (c.cam) {
      st.camera.position.set(...c.cam); st.camera.lookAt(...(c.at ?? [0, 0.5, 0]));
      st.camera.fov = c.fov ?? 24; project.call(st.camera);
    } else { st.camera.position.copy(cam0); st.camera.quaternion.copy(q0); st.camera.updateProjectionMatrix(); }
    r.render(st.scene, st.camera);
    if (i === 0) info = { calls: r.info.render.calls, tris: r.info.render.triangles };
  });
  r.setScissorTest(false);
});
await stage.ready(2);
console.warn('[vespera-sheet] frame ' + JSON.stringify(info));
