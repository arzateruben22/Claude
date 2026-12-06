// The Rovente (or any car) from the seat and the chase camera, from a game build: Sunday's cars pass B's pairs.
//   node control/gfx/sunday-cars/rov-frames.mjs <game html> <outDir> [--cars=rossini-scarlatta] [--looks=retro,ultra]
//        [--times=day] [--views=seat,chase] [--sizes=1280x720,390x844,844x390] [--angles=0,0.8,-0.8] [--tag=x] [--at=0.45]
// Every frame: Free Drive on the I-405 North, the car placed at the same spot (45 % along it), 40 m/s in lane 2, the
// traffic reseeded (405) and the world run 5 s ahead, then the simulation held (Game.paused, no pause screen).
// seat: the driver's seat with the drawn wheel held at each angle (rad; + turns the rim's top to the left, the wheel's
// own rotation.z), the hands following it. chase: the chase camera. Sizes are CSS px: a width under its height is a phone held upright
// (DPR 2, touch), a phone-shaped landscape (height under 500) a phone on its side (DPR 2, touch), anything else a desktop
// window (DPR 1). Looks: retro (Retro Low), standard (Low), ultra (Ultra, adaptive off). Prints each frame's state as JSON.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
if (!html || !outDir) { console.error('usage: node rov-frames.mjs <game html> <outDir> [--cars=] [--looks=] [--times=] [--views=] [--sizes=] [--angles=] [--tag=]'); process.exit(2); }
const CARS = opt('cars', 'rossini-scarlatta').split(',');
const LOOKS = opt('looks', 'retro,ultra').split(','), TIMES = opt('times', 'day').split(','), VIEWS = opt('views', 'seat').split(',');
const SIZES = opt('sizes', '1280x720,390x844').split(',').map((s) => s.split('x').map(Number));
const ANGLES = opt('angles', '0,0.8,-0.8').split(',').map(Number);
const tag = opt('tag', ''), AT = Number(opt('at', '0.45'));
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(path.resolve(html)).href;
const name = (n) => path.join(outDir, `${n}${tag ? '-' + tag : ''}.png`);
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const report = {};

async function open(style, time, [w, h]) {
  const phone = w < h || h < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
  const q = style === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style };
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  return { ctx, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
const state = (page) => page.evaluate(() => { const g = window.__game, s = g.stats; return { car: g.car.config?.car, q: g.car.config?.quality, cam: g.cam, mph: Math.round(g.phys.vx * 2.236936), calls: s.calls, tris: s.tris, style: g.settings.style, time: g.settings.time, wheel: +(g.car.interior?.wheel.rotation.z ?? 0).toFixed(3) }; });
async function pose(page, id, cam) {
  await page.evaluate(([id, cam, at]) => {
    const g = window.__game;
    g.paused = false;
    g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
    const m = g.findMain('I-405 North');
    g.placeCar(m, m.len * at, 1, 40);
    g.traffic.reseed(405); g.traffic.fill(g.view());
    g.setCam(cam);
    g.fastForward(5, {}, 40);
    g.paused = true;
  }, [id, cam, AT]);
  await frames(page, 8);
}
// the drawn wheel held at a: the physics' steering angle set to a over the steering ratio (13) while the world is held,
// so PlayerCar.updateCockpit turns the wheel and the hands to it every frame as it does in a run (exact up to its 0.8 rad
// knee); then the frames until it is there
async function wheel(page, a) {
  await page.evaluate((a) => { window.__game.phys.delta = a / 13; }, a);
  await page.waitForFunction((a) => Math.abs((window.__game.car.interior?.wheel.rotation.z ?? a) - a) < 0.003 || Math.abs(a) > 0.8, a, { timeout: 600000, polling: 200 });
  await frames(page, 4);
}
async function freeDrive(page) {
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await frames(page, 4);
}
for (const size of SIZES) for (const style of LOOKS) for (const time of TIMES) {
  const { ctx, page, errors } = await open(style, time, size);
  await freeDrive(page);
  const sz = size.join('x');
  for (const id of CARS) {
    if (VIEWS.includes('seat')) {
      await pose(page, id, 'cockpit');
      for (const a of ANGLES) {
        await wheel(page, a);
        const n = `seat-${style}-${time}-${sz}-${id}-w${a}`;
        await page.screenshot({ path: name(n), timeout: 600000 });
        report[n] = await state(page);
      }
      await wheel(page, 0);
    }
    if (VIEWS.includes('chase')) {
      await pose(page, id, 'chase');
      const n = `chase-${style}-${time}-${sz}-${id}`;
      await page.screenshot({ path: name(n), timeout: 600000 });
      report[n] = await state(page);
    }
  }
  report[`errors-${style}-${time}-${sz}`] = errors;
  await ctx.close();
}
await browser.close();
writeFileSync(path.join(outDir, `frames${tag ? '-' + tag : ''}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
