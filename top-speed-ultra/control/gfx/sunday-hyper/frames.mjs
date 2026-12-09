// The OC Hypercar from the seat (wheel straight, turned left, turned right), from the hood camera and the chase camera,
// on a phone (390 x 844, DPR 2), from a build: Sunday's pass A pairs. A copy of cars pass 1's frames.mjs with the wheel
// posed, Retro Low and Ultra, and the cluster read.
//   node control/gfx/sunday-hyper/frames.mjs <game html> <outDir> [--looks=retro,ultra] [--views=seat,hood,chase]
//        [--steer=straight,left,right] [--car=oc-hyper] [--ms=40] [--turn=0.6] [--tag=x] [--at=0.45] [--time=day]
// Every frame: Free Drive on the I-405 North, the car placed 45 % along it at --ms m/s in lane 2, the traffic reseeded
// (405) and the world run 5 s ahead, then held (Game.paused set directly: no pause screen). The wheel is posed by the
// physics' steering angle (PlayerCar.updateCockpit draws the wheel at delta x 13, the steering ratio): left is
// +--turn rad of wheel, right -. Settings: Low with Retro (retro) or Ultra (ultra, adaptive off), owner mode and the
// pack's TEST switch, Light traffic, clear weather. Prints what each frame saw (the wheel's angle, the speed, the
// cluster's words, the frame's draw calls and triangles) as JSON.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
if (!html || !outDir) { console.error('usage: node frames.mjs <game html> <outDir> [--looks=] [--views=] [--steer=] [--tag=]'); process.exit(2); }
const LOOKS = opt('looks', 'retro,ultra').split(','), VIEWS = opt('views', 'seat').split(','), STEER = opt('steer', 'straight,left,right').split(',');
const CAR = opt('car', 'oc-hyper'), MS = Number(opt('ms', '40')), TURN = Number(opt('turn', '0.6')), TIME = opt('time', 'day');
const tag = opt('tag', ''), AT = Number(opt('at', '0.45'));
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(path.resolve(html)).href;
const name = (n) => path.join(outDir, `${n}${tag ? '-' + tag : ''}.png`);
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const report = {};

async function open(style) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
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
  return { car: g.car.config?.car, q: g.car.config?.quality, cam: g.cam, mph: Math.round(g.phys.vx * 2.236936), wheel: +(g.car.interior?.wheel.rotation.z ?? 0).toFixed(3), cluster: d ? `${d.mph} ${d.gear}` : null, calls: s.calls, tris: s.tris, style: g.settings.style };
});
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
  for (const view of VIEWS) {
    const cam = view === 'seat' ? 'cockpit' : view;
    for (const steer of view === 'seat' ? STEER : ['straight']) {
      await pose(page, cam, steer);
      const n = `${view}-${style}${view === 'seat' ? '-' + steer : ''}`;
      await page.screenshot({ path: name(n), timeout: 600000 });
      report[n] = await state(page);
    }
  }
  report[`errors-${style}`] = errors;
  await ctx.close();
}
await browser.close();
writeFileSync(path.join(outDir, `frames${tag ? '-' + tag : ''}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
