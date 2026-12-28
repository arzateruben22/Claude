// Test page for the OC Monarch's own cockpit (cockpit-monarch.ts) as the driver sees it: the game's seat cameras upright and
// sideways, the blocky driver's arms on the wheel, the game's sky. One page load takes many pictures:
//   ?q=high|phone &body=oc_monarch (any other: the donor's own cockpit, for the cost beside it) &who=<cast id, or ace, wrench> &style=retro
//   await window.__cockpit({ time: 'day'|'sunset'|'night', dash: {mph, gy, signal, heat, near, ...}, steer: rad, view: 'seat'|'close'|[from, at, fov], run: seconds, blinkAt: seconds, hands: bool })
// window.__cost: the cockpit's draw calls, triangles and texture memory. (tests/monarch-cockpit.mjs reads the same parts
// without a browser)
import * as THREE from 'three';
import { makeStage } from './stage';
import { buildCar } from './car';
import { cockpitFor } from './cockpits';
import { carProbe } from './car-probe';
import { setCabinDay, setCabinFill } from './cabin-light';
import { buildBlockyArms, armLookOf } from '../onfoot/blocky/arms';
import { lookFor } from '../game/drivers';
import { RetroStyle, GAME_RETRO } from '../game/render/style';
const DONOR = 'vela-e' as const;   // (the body's donor: the plan, build 2)
import type { MonarchReadout } from './cockpit-monarch';
import { EYE } from './spec';

const Q = new URLSearchParams(location.search), quality = (Q.get('q') ?? 'high') as 'high' | 'phone', body = Q.get('body') ?? 'oc_monarch', mirrors = (Q.get('mirrors') ?? 'env') as 'env' | 'live';
const stage = await makeStage({ stretch: true, fov: 60, near: 0.02 }), { scene, camera, renderer } = stage, env = stage.useGameSky('day');
stage.addGameWorld('high');
const frame = stage.driverView(stage.stretch!.s0 + 1500);
const donor = buildCar({ car: DONOR, paint: 0xaeb4bb, quality, cabin: 'full', wheels: false, doorMirror: true }); frame.add(donor);
for (const k of ['glass', 'frit', 'interior', 'seatSil', 'roofGlass']) { const m = donor.getObjectByName(k); if (m) m.visible = false; }
const ck = cockpitFor(body, { car: DONOR, quality, mirrors, body: false }); frame.add(ck.group);
const lookOf = (who: string | null) => armLookOf(who, lookFor(who === 'ace' || who === 'wrench' ? who : 'closer', 'm', 1));   // (ace: the driver in racing gloves)
let arms = buildBlockyArms({ look: lookOf(Q.get('who')), quality, rim: body === 'oc_monarch' ? 'thin' : 'shared' }); frame.add(arms.group);
const probe = carProbe(renderer, scene, frame, { res: quality === 'high' ? 128 : 64 });
const L = (p: number[]) => frame.localToWorld(new THREE.Vector3(...(p as [number, number, number])));
interface Shot { time?: 'day' | 'sunset' | 'night'; dash?: MonarchReadout; steer?: number; view?: 'seat' | 'close' | [number[], number[], number]; run?: number; blinkAt?: number; hands?: boolean; wake?: number; who?: string; still?: boolean }
const base: MonarchReadout = { mph: 0, rpm: 900, rpmFrac: 0.1, kw: 0, kwMax: 780, gear: '1', clock: '10:08 AM', tempF: 72, tripMi: 12.4, tcs: true, abs: true, lamps: 0, wet: 0, signal: 0, blink: false, heat: 0, near: -1, gy: 0, station: 96.9, call: 'KFWY', turn: '', nextMi: 0 };
let time = '';
(window as unknown as { __cockpit: (s: Shot) => Promise<unknown> }).__cockpit = async (s) => {
  const t = s.time ?? 'day', k = t === 'day' ? 1 : t === 'sunset' ? 0.91 : 0;
  if (t !== time) { time = t; env.set(t, 'clear', true); env.follow(frame.getWorldPosition(new THREE.Vector3()), camera, 0, 0); await new Promise((r) => setTimeout(r, 200)); probe.capture([donor, ck.group, arms.group]); probe.apply(donor); }
  if (s.who !== undefined) { arms.dispose(); arms = buildBlockyArms({ look: lookOf(s.who), quality, rim: body === 'oc_monarch' ? 'thin' : 'shared' }); frame.add(arms.group); }
  ck.setHour?.(k); ck.setInstruments?.({ ...base, clock: t === 'day' ? '12:30 PM' : t === 'sunset' ? '7:30 PM' : '11:00 PM', road: 'I-405 North', ...s.dash, blink: false }); ck.wake?.(true);
  const step = (sec: number) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) ck.update?.(1 / 60); };
  step(s.run ?? 3);
  if (s.wake !== undefined) { ck.wake?.(false); step(s.wake); } else if (!s.still) { ck.wake?.(false); step(2); }
  if (s.dash?.signal) { ck.setInstruments?.({ blink: true }); step(s.blinkAt ?? 0.3); }
  setCabinFill(k > 0.4 ? 0 : 1, ck.group);
  setCabinDay(Math.min(1, k * 2.5), ck.group, { dir: env.sunDir, color: env.sun.color, intensity: env.sun.intensity, sky: env.hemi.color, skyIntensity: env.hemi.intensity });
  ck.wheel.rotation.z = s.steer ?? 0; arms.setWheelAngle(s.steer ?? 0, 0); arms.group.visible = s.hands ?? true;
  const v = s.view ?? 'seat', tall = camera.aspect < 0.95;
  if (v === 'seat') {
    const D = Math.PI / 180, vb = tall ? Math.min(76, Math.max(62, 2 * Math.atan(Math.tan(25 * D) / camera.aspect) / D)) : 58; camera.fov = vb + 13;
    camera.position.copy(L(EYE.toArray())); camera.quaternion.copy(frame.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tall ? -Math.atan(0.38 * Math.tan(camera.fov / 2 * D)) : -0.085, 0, 0)));
  } else { const [a, b, f] = v === 'close' ? [[-0.37, 1.1, -0.16], [-0.37, 0.8, -0.7], 62] as [number[], number[], number] : v; camera.fov = f; camera.position.copy(L(a)); camera.up.set(0, 1, 0); camera.lookAt(L(b)); }
  camera.updateProjectionMatrix();
  await new Promise((r) => { let n = 0; const w = () => (++n > 2 ? r(0) : requestAnimationFrame(w)); w(); });
  const m = (ck.group.userData.monarch as (() => Record<string, unknown>) | undefined)?.(); return m && { ...m, lights: 0 };
};
if (Q.get('style') === 'retro') {
  const st = new RetroStyle(renderer, GAME_RETRO), dayK = () => (time === 'night' ? 0 : time === 'sunset' ? 0.42 : 1);
  stage.setRender(() => st.render(scene, camera, { sunDir: env.sunDir, sunColor: env.sun.color, daylight: dayK(), sun: env.sun, hemi: env.hemi, sky: env.sky, clouds: env.clouds } as unknown as Parameters<RetroStyle['render']>[2]));
}
await stage.ready(2);
{
  const i = renderer.info; i.autoReset = false; const run = () => { i.reset(); renderer.render(scene, camera); return [i.render.calls, i.render.triangles]; };
  // the cockpit's own pictures: each map once, RGBA with its mips (what the phone holds)
  const seen = new Set<string>(); let bytes = 0;
  ck.group.traverse((o) => { for (const m of [(o as THREE.Mesh).material].flat()) if (m) for (const x of Object.values(m)) { const t = x as THREE.Texture; if (!t?.isTexture || seen.has(t.source.uuid)) continue; seen.add(t.source.uuid); const im = t.image as { width?: number; height?: number }; bytes += (im?.width ?? 0) * (im?.height ?? 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1); } });
  arms.group.visible = false; ck.group.visible = false; const a = run(); ck.group.visible = true; const b = run(); i.autoReset = true; arms.group.visible = true;
  (window as unknown as { __cost: unknown }).__cost = { calls: b[0] - a[0], tris: b[1] - a[1], textures: seen.size, textureMB: +(bytes / 1048576).toFixed(2) };
}
