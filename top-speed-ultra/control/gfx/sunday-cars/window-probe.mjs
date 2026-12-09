// What the driver's eye sees of the plane the driver's display stands in: for a car in a game build, from the seat camera
// (the wheel straight), a ray to every point of a grid on the display's plane (its own frame: x across, y up, 1 cm
// apart), against the wheel, the hands and arms, and the cabin's other parts. Prints a map: '.' seen, 'W' the wheel in
// the way, 'H' a hand or arm, 'C' the cabin (the door, the dash's end, the dash top), and where the display is now ('#'
// its outline), so the display can be placed in the window the rim leaves.
//   node control/gfx/sunday-cars/window-probe.mjs <game html> [--car=rossini-scarlatta] [--plane=x,y,z,rx] [--u=-0.36,0.36] [--v=-0.14,0.14] [--w=0.496] [--h=0.12]
// --plane: the display's frame in the car's frame (cockpit.ts vM: centre and its tilt about x); default the Rovente's
// as built (-0.27, 0.662, -0.735, -0.36). --w, --h: the display's size now, drawn as its outline.
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const html = pos[0], CAR = opt('car', 'rossini-scarlatta');
const plane = opt('plane', '-0.27,0.662,-0.735,-0.36').split(',').map(Number), U = opt('u', '-0.36,0.36').split(',').map(Number), Vr = opt('v', '-0.14,0.14').split(',').map(Number);
const W = Number(opt('w', '0.496')), H = Number(opt('h', '0.12')), STEP = Number(opt('step', '0.01'));
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'low', style: 'retro', v: 6, adaptive: false, density: 'none', time: 'day', weather: 'clear', packTest: true, owner: true, qualityChosen: true });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
await page.goto(pathToFileURL(path.resolve(html)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
const r = await page.evaluate(({ id, plane, U, Vr, W, H, STEP }) => {
  const g = window.__game;
  g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
  g.car.configure({ ...g.car.config, car: id });
  g.setCam('cockpit'); g.camBlend = 1; g.updateCamera?.(0);
  const ck = g.car.interior, w = ck.wheel, arms = g.car.arms;
  w.rotation.z = 0; arms.setWheelAngle(0, 0);
  let root = w; while (root.parent) root = root.parent; root.updateMatrixWorld(true); g.camera.updateMatrixWorld(true);
  const V = w.position.constructor, M4 = w.matrixWorld.constructor, Q = w.quaternion.constructor, E = w.rotation.constructor;
  const RC = g.env.flareRay.constructor, rc = new RC(); rc.near = 0;
  const inWheel = new Set(), inArms = new Set(); w.traverse((o) => inWheel.add(o)); arms.group.traverse((o) => inArms.add(o));
  const vis = (o) => { for (let a = o; a; a = a.parent) if (!a.visible) return false; return true; };
  const wheelM = [], armM = [], cabM = [];
  w.traverse((o) => { if (o.isMesh && vis(o)) wheelM.push(o); });
  arms.group.traverse((o) => { if (o.isMesh && vis(o)) armM.push(o); });
  ck.group.traverse((o) => { if (o.isMesh && vis(o) && !inWheel.has(o) && !['cluster'].includes(o.name)) cabM.push(o); });
  const vM = new M4().compose(new V(plane[0], plane[1], plane[2]), new Q().setFromEuler(new E(plane[3], 0, 0)), new V(1, 1, 1)).premultiply(ck.group.matrixWorld);
  // (the seat camera's place: PlayerCar's eye, its nudge included; on the menu the camera itself is the attract drive's)
  const cam = new V(); g.car.eye.getWorldPosition(cam);
  const rows = [], hits = {};
  for (let v = Vr[1]; v >= Vr[0] - 1e-9; v -= STEP) {
    let row = '';
    for (let u = U[0]; u <= U[1] + 1e-9; u += STEP) {
      const p = new V(u, v, 0).applyMatrix4(vM), dir = p.clone().sub(cam), d = dir.length(); dir.normalize();
      rc.set(cam, dir); rc.far = d - 0.004;
      const hw = rc.intersectObjects(wheelM, false).length > 0, ha = !hw && rc.intersectObjects(armM, false).length > 0;
      // the cabin: only what stands in front of the plane and is not the display's own hood, bezel or plinth (drawn at the plane)
      const hcs = !hw && !ha ? rc.intersectObjects(cabM, false).filter((h) => h.distance < d - 0.03) : [];
      const hc = hcs.length > 0;
      if (hc) for (const h of hcs) hits[h.object.name] = (hits[h.object.name] ?? 0) + 1;
      const edge = Math.abs(Math.abs(u) - W / 2) < STEP / 2 + 1e-9 && Math.abs(v) <= H / 2 + 1e-9 || Math.abs(Math.abs(v) - H / 2) < STEP / 2 + 1e-9 && Math.abs(u) <= W / 2 + 1e-9;
      row += hw ? 'W' : ha ? 'H' : hc ? 'C' : edge ? '#' : '.';
    }
    rows.push(`${v >= 0 ? '+' : ''}${v.toFixed(2)} ${row}`);
  }
  const toCar = new M4().copy(ck.group.matrixWorld).invert(), cl = ck.group.getObjectByName('cluster');
  cl.geometry.computeBoundingBox(); const bb = cl.geometry.boundingBox.clone().applyMatrix4(cl.matrixWorld).applyMatrix4(toCar);
  const camCar = cam.clone().applyMatrix4(toCar), centre = new V(0, 0, 0).applyMatrix4(vM).applyMatrix4(toCar);
  return { cam: camCar.toArray().map((x) => +x.toFixed(3)), cluster: [bb.min.toArray().map((x) => +x.toFixed(3)), bb.max.toArray().map((x) => +x.toFixed(3))], centre: centre.toArray().map((x) => +x.toFixed(3)), clusterParent: cl.parent?.name, rows, hits };
}, { id: CAR, plane, U, Vr, W, H, STEP });
console.log(`u from ${U[0]} to ${U[1]} (left to right), ${STEP} m a column; the display now ${W} x ${H}`);
console.log(r.rows.join('\n'));
console.log('the cabin parts in the way (rays):', JSON.stringify(r.hits));
console.log('camera', JSON.stringify(r.cam), 'display now', JSON.stringify(r.cluster), 'plane centre', JSON.stringify(r.centre), r.clusterParent);
await browser.close();
