// Test page for a prize car's own cockpit (cockpits.ts) as the driver sees it: the donor's bonnet ahead, the thin rim in
// his hands, the game's seat cameras upright and sideways. One page load takes many pictures:
//   ?q=high|phone &body=oc_vespera (any other: the Tempesta's own cockpit, for the cost beside it)
//   await window.__cockpit({ time: 'day'|'sunset'|'night', dash: {mph, rpm, gear, ...}, steer: rad, view: 'seat'|'close'|[from, at, fov], run: seconds, hands: bool })
// window.__cost: the cockpit's draw calls and triangles. (tests/vespera-cockpit.mjs reads the same parts without a browser)
import * as THREE from 'three';
import { makeStage } from './stage';
import { buildCar } from './car';
import { cockpitFor } from './cockpits';
import { carProbe } from './car-probe';
import { setCabinDay, setCabinFill } from './cabin-light';
import { buildBlockyArms, armLookOf } from '../onfoot/blocky/arms';
import { lookFor } from '../game/drivers';
import type { DashReadout } from './car-dash';
import { EYE } from './spec';

const Q = new URLSearchParams(location.search), quality = (Q.get('q') ?? 'high') as 'high' | 'phone', body = Q.get('body') ?? 'oc_vespera';
const stage = await makeStage({ stretch: true, fov: 60, near: 0.02 }), { scene, camera, renderer } = stage, env = stage.useGameSky('day');
stage.addGameWorld('high');
const frame = stage.driverView(stage.stretch!.s0 + 1500);
const donor = buildCar({ car: 'rossini-corsa', paint: 0x710b21, quality, cabin: 'full', wheels: false, doorMirror: true }); frame.add(donor);
for (const k of ['glass', 'frit', 'interior', 'seatSil']) { const m = donor.getObjectByName(k); if (m) m.visible = false; }
const ck = cockpitFor(body, { car: 'rossini-corsa', quality, mirrors: 'env', body: false }); frame.add(ck.group);
const arms = buildBlockyArms({ look: armLookOf(null, lookFor('closer', 'm', 1)), quality, rim: body === 'oc_vespera' ? 'thin' : 'shared', roundTach: true }); frame.add(arms.group);
const probe = carProbe(renderer, scene, frame, { res: quality === 'high' ? 128 : 64 });
const L = (p: number[]) => frame.localToWorld(new THREE.Vector3(...(p as [number, number, number])));
interface Shot { time?: 'day' | 'sunset' | 'night'; dash?: Partial<DashReadout>; steer?: number; view?: 'seat' | 'close' | [number[], number[], number]; run?: number; hands?: boolean; wake?: boolean }
const base: Partial<DashReadout> = { mph: 0, rpm: 900, rpmFrac: 900 / 8500, kw: 0, kwMax: 780, gear: '1', clock: '10:08 AM', tempF: 72, tripMi: 12.4, tcs: true, abs: true, lamps: 0, wet: 0, signal: 0, heat: 0, station: 96.9, call: 'KFWY', turn: '', nextMi: 0 };
let time = '';
(window as unknown as { __cockpit: (s: Shot) => Promise<unknown> }).__cockpit = async (s) => {
  const t = s.time ?? 'day', k = t === 'day' ? 1 : t === 'sunset' ? 0.42 : 0;
  if (t !== time) { time = t; env.set(t, 'clear', true); env.follow(frame.getWorldPosition(new THREE.Vector3()), camera, 0, 0); await new Promise((r) => setTimeout(r, 200)); donor.visible = true; probe.capture([donor, ck.group, arms.group]); probe.apply(donor); }
  setCabinFill(k > 0.4 ? 0 : 1, ck.group);
  setCabinDay(Math.min(1, k * 2.5), ck.group, { dir: env.sunDir, color: env.sun.color, intensity: env.sun.intensity, sky: env.hemi.color, skyIntensity: env.hemi.intensity });
  ck.setHour?.(k);
  const d = { ...base, ...s.dash }; if (s.dash?.rpm) d.rpmFrac = s.dash.rpm / 8500;
  ck.setInstruments?.(d); if (s.wake) ck.wake?.(false);
  for (let i = 0, n = Math.round((s.run ?? 4) * 30); i < n; i++) ck.update?.(1 / 30);
  ck.wheel.rotation.z = s.steer ?? 0; arms.setWheelAngle(s.steer ?? 0, 0); arms.group.visible = s.hands ?? true;
  const v = s.view ?? 'seat', tall = camera.aspect < 0.95;
  if (v === 'seat') {
    const D = Math.PI / 180, vb = tall ? Math.min(76, Math.max(62, 2 * Math.atan(Math.tan(25 * D) / camera.aspect) / D)) : 58; camera.fov = vb + 13;
    camera.position.copy(L(EYE.toArray())); camera.quaternion.copy(frame.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tall ? -Math.atan(0.38 * Math.tan(camera.fov / 2 * D)) : -0.085, 0, 0)));
  } else { const [a, b, f] = v === 'close' ? [[-0.33, 1.1, -0.1], [-0.33, 0.74, -0.66], 58] as [number[], number[], number] : v; camera.fov = f; camera.position.copy(L(a)); camera.up.set(0, 1, 0); camera.lookAt(L(b)); }
  camera.updateProjectionMatrix();
  await new Promise((r) => { let n = 0; const w = () => (++n > 2 ? r(0) : requestAnimationFrame(w)); w(); });
  return (ck.group.userData.vespera as (() => unknown) | undefined)?.();
};
await stage.ready(2);
{
  const i = renderer.info; i.autoReset = false; const run = () => { i.reset(); renderer.render(scene, camera); return [i.render.calls, i.render.triangles]; };
  arms.group.visible = false; ck.group.visible = false; const a = run(); ck.group.visible = true; const b = run(); i.autoReset = true; arms.group.visible = true;
  (window as unknown as { __cost: unknown }).__cost = { calls: b[0] - a[0], tris: b[1] - a[1] };
}
