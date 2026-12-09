// The Rovente in the game on a phone (390 x 844, DPR 2, standard Low: the car's 'phone' quality), from a build:
//   node control/rovente-front-rear/phone-frames.mjs <dist/top-speed-ultra.html> <outDir> [tag]
// chase-day: Free Drive, the chase camera behind it at speed (the game's own autopilot holding 45 m/s); chase-night: the
// same at night; chase-night-brake: at night with the brake held (the autopilot told to slow to 5 m/s, so it brakes as
// a player would; the frame is taken only while PlayerCar reports the brake lamps lit); garage: its garage card.
// The Rovente is unlocked by the pack's TEST switch (Settings.packTest), as the suite's scarlatta group does. Prints
// what each frame saw (car, speed, the lamps' state) as JSON.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [html, outDir, tag = ''] = process.argv.slice(2);
if (!html || !outDir) { console.error('usage: node phone-frames.mjs <game html> <outDir> [tag]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const SCAR = 'rossini-scarlatta', url = pathToFileURL(path.resolve(html)).href, name = (n) => path.join(outDir, `${n}${tag ? '-' + tag : ''}-390x844.png`);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const report = {};
async function open(time) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'light', time, weather: 'clear', packTest: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  return { ctx, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
const state = (page) => page.evaluate(() => { const g = window.__game; return { car: g.car.config?.car, mode: g.mode, cam: g.cam, mph: Math.round(g.phys.vx * 2.236936), lamps: g.car.lightState, tail: +g.car.mats.tail.emissiveIntensity.toFixed(2), head: +g.car.mats.lamp.emissiveIntensity.toFixed(2) }; });
async function freeDrive(page) {
  await page.evaluate((id) => { const g = window.__game; g.profile.choose(id); g.applyCarChoice(); }, SCAR);
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => { const g = window.__game; g.setCam('chase'); g.fastForward(25, {}, 45); g.autoDrive = true; g.autoCruise = 45; });
  await frames(page, 10);
}
for (const time of ['day', 'night']) {
  const { ctx, page, errors } = await open(time);
  await freeDrive(page);
  report[`chase-${time}`] = await state(page);
  await page.screenshot({ path: name(`chase-${time}`), timeout: 600000 });
  if (time === 'night') {
    await page.evaluate(() => { window.__game.autoCruise = 5; });
    await page.waitForFunction(() => window.__game.car.lightState.brake, null, { timeout: 600000, polling: 50 });
    await frames(page, 2);
    report['chase-night-brake'] = await state(page);
    await page.screenshot({ path: name('chase-night-brake'), timeout: 600000 });
    report['chase-night-brake'].after = await state(page);
  }
  report[`errors-${time}`] = errors;
  await ctx.close();
}
{
  const { ctx, page, errors } = await open('day');
  await page.locator('.mp-carline').click();
  await page.waitForSelector('.panel.profile .car-rail .gcell.car');
  await page.evaluate((id) => document.querySelector(`.gcell.car[data-car="${id}"]`).scrollIntoView({ inline: 'center', block: 'nearest' }), SCAR);
  await page.waitForFunction((id) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === id, SCAR, { timeout: 60000, polling: 100 });
  await page.waitForFunction((id) => window.__game.revealShow?.car === id && window.__game.revealShow.shown > 0, SCAR, { timeout: 900000, polling: 500 });
  await page.evaluate(() => document.querySelector('.car-rail')?.scrollIntoView({ block: 'start' }));
  await frames(page, 3);
  await page.screenshot({ path: name('garage'), timeout: 600000 });
  report.garage = await page.evaluate(() => ({ show: window.__game.revealShow }));
  report['errors-garage'] = errors;
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report));
