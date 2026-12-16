// The cars 2026-12-16 garage pass (the free cars' fixes): a copy of control/gfx/cars-night-2026-12-07/scripts/shoot.mjs
// with --hood (the seat views also measure the bonnet's share of the frame as the suite's 'hood from the seat' check does:
// a mask render of the car's own body ahead of the cowl) and the package path from this folder.
// (The original's header:) The cars and cabins at night (2026-12-07): every car from the seat and the chase camera on a
// phone, from a frozen build. A copy of the car pass's audit (itself the seat helper control/gfx/sunday-hyper/frames.mjs taking a list of
// cars, the time of day and the viewport):
//   node shoot.mjs <game html> <outDir> [--looks=retro,ultra] [--views=seat,chase] [--steer=straight] [--car=a,b,..]
//        [--time=night|sunset|day] [--w=390 --h=844] [--tag=x]
// Every frame: Free Drive on the I-405 North, 45 % along, 40 m/s in lane 2, traffic reseeded 405, the world run 5 s
// ahead and held; DPR 2; Retro Low (retro) or Ultra (ultra, adaptive off). Prints each frame's draw calls and
// triangles (the game's stats, renderer.info) as JSON.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../../../package.json', import.meta.url))('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
if (!html || !outDir) { console.error('usage: node frames.mjs <game html> <outDir> [--looks=] [--views=] [--steer=] [--tag=]'); process.exit(2); }
const LOOKS = opt('looks', 'retro,ultra').split(','), VIEWS = opt('views', 'seat').split(','), STEER = opt('steer', 'straight,left,right').split(',');
const CARS = opt('car', 'oc-hyper').split(','); let CAR = CARS[0]; const W0 = Number(opt('w', '390')), H0 = Number(opt('h', '844')), MS = Number(opt('ms', '40')), TURN = Number(opt('turn', '0.6')), TIME = opt('time', 'day');
const tag = opt('tag', ''), AT = Number(opt('at', '0.45')), HOOD = args.includes('--hood');
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(path.resolve(html)).href;
const name = (n) => path.join(outDir, `${n}${tag ? '-' + tag : ''}.png`);
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const report = {};

async function open(style) {
  const ctx = await browser.newContext({ viewport: { width: W0, height: H0 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const q = style === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style };
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: TIME, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  return { ctx, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
const state = (page) => page.evaluate(() => {
  const g = window.__game, s = g.stats, d = g.car.interior?.group.userData.dash?.main?.shown;
  return { car: g.car.config?.car, q: g.car.config?.quality, cam: g.cam, mph: Math.round(g.phys.vx * 2.236936), wheel: +(g.car.interior?.wheel.rotation.z ?? 0).toFixed(3), cluster: d ? `${d.mph} ${d.gear}` : null, calls: s.calls, tris: s.tris, style: g.settings.style, day: +g.env.daylight.toFixed(3) };
});
// the suite's hoodInPage (tests/regression.mjs): the car's own body ahead of the cowl (z < -1.15 m, under 1 m) white in a
// mask render, everything else black; its share of the frame, the rows with 2 % of the width or more, the top row
function hoodInPage() {
  const g = window.__game, cam = g.camera, car = g.car, r = g.renderer, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  car.root.updateMatrixWorld(true); cam.updateMatrixWorld(true);
  const Basic = car.pool.material.constructor, black = new Basic({ color: 0x000000, fog: false, toneMapped: false });
  const ext = new Basic({ color: 0xffffff, fog: false, toneMapped: false, side: 2 }), inv = car.body.matrixWorld.clone().invert();
  ext.onBeforeCompile = (sh) => {
    sh.uniforms.uInv = { value: inv };
    sh.vertexShader = 'uniform mat4 uInv; varying vec3 vL;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvL = (uInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vL;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = (vL.z < -1.15 && vL.y < 1.0) ? vec4(1.0) : vec4(0.0, 0.0, 0.0, 1.0);');
  };
  ext.customProgramCacheKey = () => 'suite-hood';
  const inside = (o, root) => { for (let a = o; a; a = a.parent) if (a === root) return true; return false; };
  const saved = [], hid = [];
  g.scene.traverse((o) => {
    if (!o.visible) return;
    const m = o.isMesh && (Array.isArray(o.material) ? o.material[0] : o.material);
    if (o.isMesh && !m.isShaderMaterial && m.depthTest !== false && m.colorWrite !== false && !(m.transparent && m.opacity < 0.95) && !/glass|windscreen|dust/i.test(o.name)) {
      saved.push([o, o.material]); o.material = inside(o, car.exterior) ? ext : black;
    } else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { hid.push(o); o.visible = false; }
  });
  const bg = g.scene.background, fog = g.scene.fog; g.scene.background = null; g.scene.fog = null;
  r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(); r.render(g.scene, cam);
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (const [o, m] of saved) o.material = m; for (const o of hid) o.visible = true; g.scene.background = bg; g.scene.fog = fog; black.dispose(); ext.dispose();
  let n = 0, rows = 0, top = -1;
  for (let y = H - 1; y >= 0; y--) {
    let k = 0; for (let x = 0; x < W; x++) if (px[(y * W + x) * 4] > 128) k++;
    n += k; if (k >= 0.02 * W) { rows++; if (top < 0) top = H - 1 - y; }
  }
  return { share: +(100 * n / (W * H)).toFixed(2), rows: Math.round(rows * innerHeight / H), top: top < 0 ? null : +(top / H).toFixed(3) };
}
async function pose(page, cam, steer) {
  await page.evaluate(([id, cam, at, ms]) => {
    const g = window.__game;
    g.paused = false;
    g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
    const m = g.findMain('I-405 North');
    g.placeCar(m, m.len * at, 1, ms);
    g.traffic.reseed(405); g.traffic.fill(g.view());
    g.setCam(cam);
    g.fastForward(5, {}, ms);
    g.paused = true;
  }, [CAR, cam, AT, MS]);
  // the wheel: the physics' steering angle (held while paused; the cockpit eases the drawn wheel to it)
  await page.evaluate((a) => { window.__game.phys.delta = a / 13; }, steer === 'left' ? TURN : steer === 'right' ? -TURN : 0);
  await frames(page, 10);
}
async function freeDrive(page) {
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await frames(page, 4);
}
for (const style of LOOKS) {
  const { ctx, page, errors } = await open(style);
  await freeDrive(page);
  for (const car of CARS) for (const view of VIEWS) {
    CAR = car;
    const cam = view === 'seat' ? 'cockpit' : view;
    for (const steer of view === 'seat' ? STEER : ['straight']) {
      await pose(page, cam, steer);
      const n = `${car}-${view}-${style}${view === 'seat' ? '-' + steer : ''}`;
      await page.screenshot({ path: name(n), timeout: 600000 });
      report[n] = await state(page);
      if (HOOD && view === 'seat') { report[n].hood = await page.evaluate(hoodInPage); await frames(page, 2); }
    }
  }
  report[`errors-${style}`] = errors;
  await ctx.close();
}
await browser.close();
writeFileSync(path.join(outDir, `frames${tag ? '-' + tag : ''}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
