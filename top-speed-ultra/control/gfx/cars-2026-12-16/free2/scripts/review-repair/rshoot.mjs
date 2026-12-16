// free2 repair (2026-12-16): the reviewer's rshoot.mjs with --desktop (no touch, DPR 1: the desktop's live mirrors).
// reviewer's copy of free2/scripts/shoot.mjs: same pose (I-405 North 45 %, 40 m/s lane 2, reseed 405, 5 s, held),
// plus steering in every view and a longer settle for Ultra's probe.
//   node rshoot.mjs <html> <outDir> --looks=ultra --views=hood,chase --car=a,b --time=sunset --steer=straight,left --settle=20
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/')('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
const LOOKS = opt('looks', 'ultra').split(','), VIEWS = opt('views', 'hood').split(','), STEER = opt('steer', 'straight').split(',');
const CARS = opt('car', 'vela-e').split(','), W0 = Number(opt('w', '390')), H0 = Number(opt('h', '844')), MS = Number(opt('ms', '40')), TURN = Number(opt('turn', '0.6')), TIME = opt('time', 'day'), SETTLE = Number(opt('settle', '20')), AT = Number(opt('at', '0.45'));
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(path.resolve(html)).href;
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const report = {};
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
for (const style of LOOKS) {
  const DESK = args.includes('--desktop');
  const ctx = await browser.newContext(DESK ? { viewport: { width: W0, height: H0 }, deviceScaleFactor: 1 } : { viewport: { width: W0, height: H0 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const q = style === 'ultra' ? { quality: 'ultra', style: 'standard' } : style === 'hd' ? { quality: 'high', style: 'standard' } : { quality: 'low', style };
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: TIME, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await frames(page, 4);
  for (const car of CARS) for (const vv of VIEWS) for (const steer of (vv.includes('@') ? [vv.split('@')[1]] : STEER)) {
    const view = vv.split('@')[0];
    const cam = view === 'seat' ? 'cockpit' : view;
    await page.evaluate(([id, cam, at, ms]) => {
      const g = window.__game; g.paused = false;
      g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
      const m = g.findMain('I-405 North'); g.placeCar(m, m.len * at, 1, ms);
      g.traffic.reseed(405); g.traffic.fill(g.view()); g.setCam(cam); g.fastForward(5, {}, ms); g.paused = true;
    }, [car, cam, AT, MS]);
    await page.evaluate((a) => { window.__game.phys.delta = a / 13; }, steer === 'left' ? TURN : steer === 'right' ? -TURN : 0);
    await frames(page, SETTLE);
    const n = `${car}-${view}-${style}-${TIME}-${steer}`;
    await page.screenshot({ path: path.join(outDir, n + '.png'), timeout: 600000 });
    report[n] = await page.evaluate(() => { const g = window.__game, s = g.stats; return { car: g.car.config?.car, cam: g.cam, calls: s.calls, tris: s.tris, day: +g.env.daylight.toFixed(3) }; });
    console.log(n, JSON.stringify(report[n]));
  }
  report[`errors-${style}`] = errors;
  await ctx.close();
}
await browser.close();
writeFileSync(path.join(outDir, `frames-${TIME}-${LOOKS.join('_')}.json`), JSON.stringify(report, null, 1));
