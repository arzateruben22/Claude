// Freeway pass 4: pass 3's library (the same phone contexts, settings and placement); its warm-up page under
// tests/out/gfx4. Pass 3's note: a copy of pass 2's, same cameras. Pass 2's note:
// Freeway pass 2's shooting library: pass 1's tests/out/gfx/lib.mjs (same phone contexts, same settings, same
// placement; pass 1 left its scripts uncommitted), with playwright loaded from the game's folder. Pass 2 adds the hour
// snapped in pose (snap) and both draw-call counts in stats.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// (this file is top-speed-ultra/control/gfx/freeway-pass4/scripts/lib.mjs)
export const HERE = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..', 'tests', 'out', 'gfx4');
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let browser = null;
export async function launch() { browser ??= await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args })); return browser; }
export async function close() { await browser?.close(); browser = null; }

export async function open({ landscape = false, settings = {}, game, dpr = 2, init } = {}) {
  const b = await launch();
  const ctx = await b.newContext({ viewport: landscape ? { width: 844, height: 390 } : { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: dpr });
  const base = { quality: 'low', style: 'retro', v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: 0.35, qualityChosen: true };
  await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html')) localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { ...base, ...settings });
  // the whole town and the hypercar, as our tests of them need (streets-open.ts, mystery.ts); --launch: as it is sold
  if (!process.argv.includes('--launch')) await ctx.addInitScript(() => { window.__allStreets = true; window.__hyperOpen = true; });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const warm = path.join(HERE, 'warm.html'); mkdirSync(path.dirname(warm), { recursive: true }); writeFileSync(warm, '<!doctype html><meta charset="utf-8"><title>warm</title>');
  await page.goto(pathToFileURL(warm).href);
  await page.goto(pathToFileURL(game).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
  await page.addStyleTag({ content: '.overlay:has(.panel.paused){display:none!important}' });
  return { ctx, page, errors };
}
export const frames = async (page, n, timeout = 900000) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout, polling: 250 }); };

export async function start(page, car = 'rossini-gt') {
  await page.evaluate((car) => { const g = window.__game; if (car !== g.carId) { window.__updateSettings({ owner: true }); g.chooseOwnerCar(car); g.applyCarChoice(); } }, car);
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => window.__game.setPaused(true));
}

export async function pose(page, { label, s, lane = 1, v = 30, cam = 'chase', time, weather, traffic = 'seed', density, snap = false, ramp }) {
  await page.evaluate(({ label, s, lane, v, cam, time, weather, traffic, density, snap, ramp }) => {
    const g = window.__game;
    let m = g.findMain(label);
    // (pass 3) ramp: the first diverge off the main past that s; s is then metres down the ramp
    if (ramp != null) { const j = m.out.find((o) => o.s > ramp && o.kind === 'diverge' && !o.to.main); if (j) { m = j.to; s = j.toS + s; } }
    const patch = {}; if (time && g.settings.time !== time) patch.time = time; if (density && g.settings.density !== density) patch.density = density;
    if (weather && g.settings.weather !== weather) patch.weather = weather;
    if (Object.keys(patch).length) g.updateSettings({ ...g.settings, ...patch });
    // (pass 2: the hour snapped, not eased over a few seconds of frames: a short move left a night frame at dusk; pass 3:
    // the weather too)
    if (snap && (patch.time || patch.weather)) { g.env.set(g.settings.time, g.settings.weather, true); g.env.flushEnv(); }
    g.setPaused(true);
    const ff = traffic === 'none' ? 0.2 : 4;
    g.placeCar(m, s - ff * v, Math.min(lane, m.lanes - 1), v); g.apLane = Math.min(lane, m.lanes - 1);
    g.setCam(cam);
    g.traffic.cars.length = 0;
    if (traffic !== 'none') { g.traffic.reseed(7); g.traffic.fill(g.view()); }
    g.setPaused(false); g.fastForward(ff, {}, v); g.setPaused(true);
    if (traffic === 'none') g.traffic.cars.length = 0;
  }, { label, s, lane, v, cam, time, weather, traffic, density, snap, ramp });
  await frames(page, 3);
  await page.waitForFunction(() => { const g = window.__game, p = g.phys; return g.roads.pending(p.x, p.z) === 0; }, null, { timeout: 900000, polling: 500 }).catch(() => {});
  await frames(page, 4);
}
// the frame's draw calls and triangles: every pass of the main view (Game.draw's perfCalls/perfTris), and three's own
// last-render counts beside them
export const stats = (page) => page.evaluate(() => { const g = window.__game, i = g.renderer.info; return { calls: g.perfCalls, tris: g.perfTris, lastCalls: i.render.calls, lastTris: i.render.triangles, lamps: g.roads.lampCount ?? null, s: +g.phys.s.toFixed(1), road: g.path.label, weather: g.settings.weather, time: g.settings.time, st: (() => { try { const s = g.stats; return { roads: s.roads, tiles: s.tiles, traffic: s.traffic }; } catch { return null; } })() }; });
