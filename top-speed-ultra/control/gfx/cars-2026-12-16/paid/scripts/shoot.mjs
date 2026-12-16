// The paid cars' fix pass (2026-12-16): the audit's shoot-wake.mjs (itself cars-night-2026-12-07's shoot.mjs with the
// Founder Edition's LED wake held steady, g.car.wakeHold = 99), plus live variants for tuning.
//   node shoot.mjs <game html> <outDir> [--looks=retro,ultra] [--views=seat,hood,chase] [--steer=straight,left]
//        [--car=a,b] [--time=day|night] [--tag=x] [--variants=<json: [{name, js}]>]
// Same pose as the audit: Free Drive, I-405 North 45 % along, 40 m/s lane 2, traffic reseeded 405, the world run 5 s and
// held; phone 390 x 844 at DPR 2; Retro Low or Ultra (adaptive off). A variant's js runs in the page after each pose (for
// live-tuned uniforms); its name is appended to the frame's. Prints each frame's calls and triangles (game stats).
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/')('playwright');
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
const LOOKS = opt('looks', 'retro,ultra').split(','), VIEWS = opt('views', 'seat').split(','), STEER = opt('steer', 'straight,left').split(',');
const CARS = opt('car', 'oc-hyper').split(','); const W0 = 390, H0 = 844, MS = 40, TURN = 0.6, TIME = opt('time', 'day'), AT = 0.45;
const tag = opt('tag', ''), VF = opt('variants', '');
const VARS = VF ? JSON.parse(readFileSync(VF, 'utf8')) : [{ name: '', js: '' }];
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(path.resolve(html)).href;
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const report = {};
async function open(style) {
  const ctx = await browser.newContext({ viewport: { width: W0, height: H0 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const q = style === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style };
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: TIME, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
  return { ctx, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 900000 }); };
const state = (page) => page.evaluate(() => {
  const g = window.__game, s = g.stats;
  return { car: g.car.config?.car, q: g.car.config?.quality, cam: g.cam, calls: s.calls, tris: s.tris, style: g.settings.style, day: +g.env.daylight.toFixed(3), wakeHold: g.car.wakeHold };
});
async function pose(page, car, cam, steer) {
  await page.evaluate(([id, cam, at, ms]) => {
    const g = window.__game;
    g.paused = false;
    g.ownerPick = id; g.profile.choose(id); g.applyCarChoice(); if (g.car) g.car.wakeHold = 99;
    const m = g.findMain('I-405 North');
    g.placeCar(m, m.len * at, 1, ms);
    g.traffic.reseed(405); g.traffic.fill(g.view());
    g.setCam(cam);
    g.fastForward(5, {}, ms);
    g.paused = true;
  }, [car, cam, AT, MS]);
  await page.evaluate((a) => { window.__game.phys.delta = a / 13; }, steer === 'left' ? TURN : steer === 'right' ? -TURN : 0);
  await frames(page, 10);
}
for (const style of LOOKS) {
  const { ctx, page, errors } = await open(style);
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await frames(page, 4);
  for (const car of CARS) for (const view of VIEWS) {
    const cam = view === 'seat' ? 'cockpit' : view;
    for (const steer of view === 'seat' ? STEER : ['straight']) {
      await pose(page, car, cam, steer);
      for (const v of VARS) {
        if (v.js) { await page.evaluate(v.js); await frames(page, 3); const pr = await page.evaluate(() => window.__probe); if (pr) console.error("probe", pr); }
        const n = `${car}-${view}-${style}${view === 'seat' ? '-' + steer : ''}-${TIME}${v.name ? '-' + v.name : ''}${tag ? '-' + tag : ''}`;
        await page.screenshot({ path: path.join(outDir, n + '.png'), timeout: 900000 });
        report[n] = await state(page);
        console.error(n, JSON.stringify(report[n]));
      }
    }
  }
  report[`errors-${style}`] = errors;
  await ctx.close();
}
await browser.close();
writeFileSync(path.join(outDir, `frames-${TIME}${tag ? '-' + tag : ''}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
