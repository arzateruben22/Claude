// reviewer: Photo Mode close-ups (the player's Distance slider runs 2-20 m, src/ui/PhotoMode.tsx). Same pose as rshoot.
//   node photo.mjs <html> <outDir> --look=ultra --time=day --car=vela-e,rossini-gt --shots=3.5:0.72:1.5,... --steer=left
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/')('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
const LOOK = opt('look', 'ultra'), TIME = opt('time', 'day'), CARS = opt('car', 'vela-e').split(','), SHOTS = opt('shots', '3.5:0.72:1.5').split(','), STEER = opt('steer', 'straight');
mkdirSync(outDir, { recursive: true });
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const q = LOOK === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: LOOK };
await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: TIME, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
const page = await ctx.newPage(); page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.resolve(html)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
await frames(4);
const report = {};
for (const car of CARS) {
  await page.evaluate(([id]) => {
    const g = window.__game; g.photoMode(false); g.paused = false;
    g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
    const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.45, 1, 40);
    g.traffic.reseed(405); g.traffic.fill(g.view()); g.setCam('chase'); g.fastForward(5, {}, 40); g.paused = true;
  }, [car]);
  await page.evaluate((a) => { window.__game.phys.delta = a / 13; }, STEER === 'left' ? 0.6 : 0);
  await frames(20);
  for (const s of SHOTS) {
    const [d, az, h] = s.split(':').map(Number);
    const url = await page.evaluate(([d, az, h]) => {
      const g = window.__game, rig = g.photoMode(true); rig.distance = d; rig.azimuth = az; rig.height = h;
      g.photoFrame(); g.photoFrame(); const c = g.photoFrame(); return c.toDataURL('image/png');
    }, [d, az, h]);
    const n = `${car}-photo-${LOOK}-${TIME}-d${d}-a${az}-h${h}-${STEER}`;
    writeFileSync(path.join(outDir, n + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    console.log(n);
  }
  await page.evaluate(() => window.__game.photoMode(false));
}
console.log('errors', JSON.stringify(errors));
await browser.close();
