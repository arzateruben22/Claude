// Every garage car in the game on a phone (390 x 844, DPR 2), from a build: the cars graphics pass's audit and its
// before/after pairs.
//   node control/gfx/cars-pass1/frames.mjs <game html> <outDir> [--looks=retro,standard] [--times=day,night]
//        [--cars=id,id] [--views=chase,seat,garage] [--tag=x]
// chase: Free Drive on the I-405 North, the chase camera; every car placed at the same spot (45 % along it, open sky), at 40 m/s in lane 2, the
// traffic reseeded (405) and the world run 5 s ahead, then the simulation held (Game.paused set directly, so no pause
// screen) and the frame taken once the camera has settled. brake (night only): the chase frame with the brake held.
// seat: the same, from the driver's seat. garage: the car's
// card in the garage's Vehicles carousel on its showroom stage (by day only). Settings: Low, the look (retro: Retro Low,
// a new player's default; standard: the standard Low look; ultra: Ultra, the realistic look), owner mode and the pack's TEST switch (every car drivable),
// Light traffic, clear weather. Prints what each frame saw (car, quality, the frame's draw calls and triangles) as JSON.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
if (!html || !outDir) { console.error('usage: node frames.mjs <game html> <outDir> [--looks=] [--times=] [--cars=] [--views=] [--tag=]'); process.exit(2); }
const CARS = opt('cars', 'rossini-gt,rossini-brio,rossini-corsa,vela-e,oc-hyper,rossini-scarlatta').split(',');
const LOOKS = opt('looks', 'retro,standard').split(','), TIMES = opt('times', 'day,night').split(','), VIEWS = opt('views', 'chase,seat,garage').split(',');
const tag = opt('tag', ''), AT = Number(opt('at', '0.45'));   // --at: where on the I-405 North, as a share of its length
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(path.resolve(html)).href;
const name = (n) => path.join(outDir, `${n}${tag ? '-' + tag : ''}.png`);
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const report = {};

async function open(style, time) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  // (look 'ultra': the Ultra graphics, the realistic look at full quality, adaptive quality off so the frame is Ultra's)
  const q = style === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style };
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  return { ctx, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
const state = (page) => page.evaluate(() => { const g = window.__game, s = g.stats; return { car: g.car.config?.car, q: g.car.config?.quality, cam: g.cam, mph: Math.round(g.phys.vx * 2.236936), calls: s.calls, tris: s.tris, style: g.settings.style, time: g.settings.time }; });
// the same place and traffic for every car: placed, reseeded, run ahead, then held
async function pose(page, id, cam) {
  await page.evaluate(([id, cam, at]) => {
    const g = window.__game;
    g.paused = false;
    g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();   // (owner mode drives any car: Game.carId reads ownerPick)
    const m = g.findMain('I-405 North');
    g.placeCar(m, m.len * at, 1, 40);
    g.traffic.reseed(405); g.traffic.fill(g.view());
    g.setCam(cam);
    g.fastForward(5, {}, 40);
    g.paused = true;
  }, [id, cam, AT]);
  await frames(page, 8);
}
async function freeDrive(page) {
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await frames(page, 4);
}
for (const style of LOOKS) for (const time of TIMES) {
  if (!VIEWS.includes('chase') && !(VIEWS.includes('seat') && time === 'day') && !(VIEWS.includes('brake') && time === 'night')) continue;
  const { ctx, page, errors } = await open(style, time);
  await freeDrive(page);
  for (const id of CARS) {
    if (VIEWS.includes('chase')) {
      await pose(page, id, 'chase');
      const n = `chase-${style}-${time}-${id}`;
      await page.screenshot({ path: name(n), timeout: 600000 });
      report[n] = await state(page);
    }
    // brake (at night): the chase frame again with the brake held (the input's brake set while the world is held, so
    // PlayerCar lights the stop lamps as for a player braking)
    if (VIEWS.includes('brake') && time === 'night') {
      await pose(page, id, 'chase');
      await page.evaluate(() => { window.__game.input.c.brake = 1; });
      await frames(page, 4);
      const n = `brake-${style}-${time}-${id}`;
      await page.screenshot({ path: name(n), timeout: 600000 });
      report[n] = { ...(await state(page)), lamps: await page.evaluate(() => window.__game.car.lightState) };
      await page.evaluate(() => { window.__game.input.c.brake = 0; });
    }
    // the seat by day (night's seat is the cabin's lamps: the cockpit, not this pass)
    if (VIEWS.includes('seat') && time === 'day') {
      await pose(page, id, 'cockpit');
      const n = `seat-${style}-${id}`;
      await page.screenshot({ path: name(n), timeout: 600000 });
      report[n] = await state(page);
    }
  }
  report[`errors-${style}-${time}`] = errors;
  await ctx.close();
}
if (VIEWS.includes('garage')) for (const style of LOOKS) {
  const { ctx, page, errors } = await open(style, 'day');
  await page.locator('.mp-carline').click();
  await page.waitForSelector('.panel.profile .car-rail .gcell.car');
  for (const id of CARS) {
    await page.evaluate((id) => document.querySelector(`.gcell.car[data-car="${id}"]`).scrollIntoView({ inline: 'center', block: 'nearest' }), id);
    await page.waitForFunction((id) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === id, id, { timeout: 60000, polling: 100 });
    // (the stage's show for that car; the OC Hypercar's Founder reveal never reported shown > 0 here in 10 minutes, so the
    // wait gives up after 90 s and the frame is taken as the stage stands)
    const shown = await page.waitForFunction((id) => window.__game.revealShow?.car === id && window.__game.revealShow.shown > 0, id, { timeout: 90000, polling: 500 }).then(() => true, () => false);
    await page.evaluate(() => document.querySelector('.car-rail')?.scrollIntoView({ block: 'start' }));
    await frames(page, 6);
    const n = `garage-${style}-${id}`;
    await page.screenshot({ path: name(n), timeout: 600000 });
    report[n] = { shown, ...(await page.evaluate(() => ({ show: window.__game.revealShow }))) };
  }
  report[`errors-garage-${style}`] = errors;
  await ctx.close();
}
await browser.close();
writeFileSync(path.join(outDir, `frames${tag ? '-' + tag : ''}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
