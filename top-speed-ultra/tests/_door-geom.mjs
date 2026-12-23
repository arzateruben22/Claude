// scratch: the eye path against the door's opening and leaf, per car and kind (CPU, no browser)
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
globalThis.innerHeight ??= 844; globalThis.innerWidth ??= 390;
const { outputFiles } = await build({ stdin: { contents: `
export * as THREE from 'three';
export * from './src/game/CabinStep';
export * from './src/preview/car-doors';
export { shapeFor, CAR_IDS } from './src/preview/car-shape';
export { bodyFor } from './src/preview/car-body';
export { curve, Kit } from './src/preview/car-kit';
export { butterflyPose, BUTTERFLY } from './src/ultra/door-pose';
`, resolveDir: process.cwd(), loader: 'ts' }, write: false, bundle: true, platform: 'node', format: 'esm', logLevel: 'error' });
mkdirSync('tests/out', { recursive: true });
const file = resolve('tests/out/_door-geom.bundle.mjs');
writeFileSync(file, outputFiles[0].contents);
const M = await import(pathToFileURL(file).href + '?' + Date.now());
export default M;
if (process.argv[1].endsWith('_door-geom.mjs')) {
  const T3 = M.THREE;
  for (const car of ['rossini-gt', 'rossini-scarlatta', 'oc-hyper', 'rossini-corsa', 'rossini-brio', 'vela-e']) for (const kind of ['swing', 'butterfly']) for (const [walkYaw, vn] of [[1.836, 'lot57'], [-1.1, 'across']]) for (const fps of [60, 16.5]) {
    const P = M.shapeFor(car), B = M.bodyFor(car), O = M.doorOutline(car), GB = M.curve(P.GB);
    const mats = new Proxy({}, { get: () => new T3.MeshBasicMaterial() }), door = M.buildCarDoor(car, kind, mats, 'phone');
    const eye = new T3.PerspectiveCamera(92, .46, .05, 1500), c = new T3.Group(), foot = eye.clone();
    eye.position.copy(B.eye).add(new T3.Vector3(...(P.eyeNudge ?? [0, 0, 0]))); eye.rotation.set(-.37, 0, 0, 'YXZ');
    const st = new M.CabinStep(eye, c, false, () => {}, () => {}, () => {}, () => {}); st.doorKind = kind;
    let now = 0; const pn = performance.now.bind(performance); performance.now = () => now;
    st.walkView(walkYaw); st.ready = true;
    const dt = 1 / fps, tr = [], last = { p: eye.position.clone(), q: eye.quaternion.clone(), t: 0 };
    let v = 0, w = 0, leafMin = 9, roofMin = 9, at = null, rows = [];
    const note = (e, side, prog) => {
      const d = e.position.distanceTo(last.p) / dt, a = e.quaternion.angleTo(last.q) / dt * 57.3; v = Math.max(v, d); if (a > w) { w = a; at = side + prog.toFixed(2); }
      last.p.copy(e.position); last.q.copy(e.quaternion);
      const p = e.position;
      if (side === 'd' || side === 'D') {
        for (const s of door.denseAt(st.door)) leafMin = Math.min(leafMin, s.distanceTo(p));
        const x = -p.x; if (x < O.W(p.z) + .05) { const dr = (x < GB(p.z) ? O.RH(p.z) : O.topLine(p.z)) - p.y; if (x > .3 && dr < roofMin) roofMin = dr; }
      }
      const f = new T3.Euler().setFromQuaternion(e.quaternion, 'YXZ');
      rows.push(`${side}${prog.toFixed(2)} (${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}) y${(f.y * 57.3).toFixed(0)} p${(f.x * 57.3).toFixed(0)} ${d.toFixed(1)}m/s ${a.toFixed(0)}d/s dr${st.door.toFixed(2)}`);
    };
    const rig = (yaw) => { foot.position.set(-1.835, 1.638, .734); foot.rotation.set(.02, yaw, 0, 'YXZ'); foot.fov = 78; };
    while (!st.presented) { now += dt * 1000; st.drive(eye, dt); note(eye, 'd', st.progress); st.drove(now); if (st.canDrawLot(now + 1)) { rig(walkYaw); st.walk(foot, { x: -1.55, z: .75 }, dt); st.drawn(); } }
    while (st.progress < 1) { now += dt * 1000; rig(walkYaw); st.walk(foot, { x: -1.55, z: .75 }, dt); st.tickDoor(dt); note(foot, 'w', st.progress); }
    const out = [v, w, at, st.elapsed]; v = w = 0;
    const by = vn === 'lot57' ? -1.4 : -2.4;
    rig(by); last.p.copy(foot.position); last.q.copy(foot.quaternion); st.returnToSeat();
    while (st.presented) { now += dt * 1000; if (st.resumeAtDoor()) break; rig(by); st.walk(foot, { x: -1.55, z: .75 }, dt); st.tickDoor(dt); note(foot, 'W', st.progress); st.drawn(); }
    while (st.progress > 0) { now += dt * 1000; st.drive(eye, dt); note(eye, 'D', st.progress); }
    performance.now = pn;
    console.log(car, kind, vn, fps, 'out v', out[0].toFixed(2), 'w', out[1].toFixed(0), out[2], 's', out[3].toFixed(3), '| back v', v.toFixed(2), 'w', w.toFixed(0), at, 's', st.elapsed.toFixed(3), '| leaf', leafMin.toFixed(2), 'roof', roofMin.toFixed(2));
    if (process.argv.includes('--rows') && fps < 20) console.log(rows.join('\n'));
  }
}
