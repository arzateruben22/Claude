// The menu's mode-card banners (owner, 2026-12-17: "Make free drive have a batter image inside the banner like a
// combination of Vega and vinnies, the neon buildings, the ... characters socializing at diamond boulevard, the OC
// hypercar etc."; Pursuit gets a matching one). Step 1 of 2: real in-game captures, nothing painted.
//   node control/gfx/banners-2026-12-21/capture.mjs <game.html> [--only=drive,pursuit,crowd] [--out=control/gfx/banners-2026-12-21/captures]
// drive:   the game itself (Ultra, HD look, night, clear), Free Drive in Anaheim from the menu, the owner's OC Hypercar
//          (owner mode's car pick), each spot placed with the city graph's own locate (control/gfx/anaheim-neon2's spots),
//          the game paused and the frame taken through its photo camera (game/photo.ts PhotoRig) or the chase camera:
//          the hypercar at the Harbor/Katella hologram plaza, Lincoln's towers, Vega & Vinnie's.
// pursuit: a Pursuit run on Anaheim's streets (Game.start('survival', 'Anaheim: Harbor Blvd')), a unit spawned behind the
//          Rossini GT by the traffic's own spawnCop, lights on, the photo camera ahead looking back at both.
// crowd:   Diamond Boulevard's walking page (src/onfoot, lot57, through its own vite dev server) on a Saturday at 9 PM,
//          the camera on the densest group of the crowd (the page's __onfoot.camera hook).
// Frames are PNG at 1600 x 800 (2:1, twice the banner's 2x width), DPR 1. compose.py makes the banners from them.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const game = process.argv[2];
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const only = arg('only', 'drive,pursuit,crowd').split(',');
const OUT = path.resolve(arg('out', path.join(ROOT, 'control/gfx/banners-2026-12-21/captures')));
mkdirSync(OUT, { recursive: true });
const W = 1600, H = 800;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
// captures.json keeps earlier runs' entries (a run with --only= adds to it)
const LOG = path.join(OUT, 'captures.json');
const log = existsSync(LOG) ? JSON.parse(readFileSync(LOG, 'utf8')) : {};

// the spots (control/gfx/anaheim-neon2/scripts/shoot.mjs and spots.json): x, z and heading in the game's world
const SPOTS = {
  plaza: { x: -7910, z: -9560, h: 0 },             // Harbor at Katella: the hologram plaza (neon pass 2's set piece C)
  lincoln: { x: -7716, z: -12917, h: 1.85 },        // Lincoln's towers
  'towers-lincoln': { x: -8560, z: -12640, h: 1.57 },
  vv: { x: -6597, z: -9306, h: -2.95 },             // Vega & Vinnie's, the sign on the left
  diamond: { x: -5161, z: -8298, h: Math.PI },
};

async function gamePage(settings) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript((s) => {
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-21', rounds: [] }));
    localStorage.setItem('tsu.founderReveal', '1');
  }, { quality: 'ultra', style: 'standard', look: 'hd', v: 6, qualityChosen: true, adaptive: false, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'night', weather: 'clear', handling: 0.35, owner: true, hudStyle: 'modern', ...settings });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(1200000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  // the frame only: no notices, no pause card, no HUD
  await page.addStyleTag({ content: '.toasts,.notices{display:none!important} .overlay:has(.panel.paused){display:none!important} .hud,.touch,.pintro{visibility:hidden!important}' });
  return { ctx, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1200000, polling: 250 }); };

// place the car at a spot (the city graph's locate), stopped, traffic cleared, the chase camera, then pause
async function place(page, spot, fwd = 0) {
  await page.evaluate(({ spot, fwd }) => {
    const g = window.__game;
    g.setPaused(true);
    g.env.set('night', 'clear', true); g.env.flushEnv();
    const q = g.city.graph.locate(spot.x, spot.z, spot.h);
    g.traffic.cars.length = 0;
    const s = Math.min(Math.max(2, q.s + fwd), q.path.len - 2);
    g.placeCar(q.path, s, q.path.laneOf(q.d), 0);
    g.stream(25); g.setCam('chase');
    g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true);
    g.stream(25);
  }, { spot, fwd });
  await frames(page, 8);
}
// the photo camera around the car: azimuth from straight ahead (radians), distance and height in metres
async function photo(page, file, { az = 0.72, dist = 7, height = 1.5, lift = 0, slide = 0 } = {}) {
  await page.evaluate((o) => { const g = window.__game, r = g.photoMode(true); Object.assign(r, o); }, { azimuth: az, distance: dist, height, lift, slide });
  await frames(page, 6);
  await page.screenshot({ path: path.join(OUT, file) });
  log[file] = await page.evaluate(() => { const g = window.__game; return { car: g.carId, road: g.path.label, x: Math.round(g.phys.x), z: Math.round(g.phys.z), cops: g.traffic.cops?.length ?? 0 }; });
  console.log(file, JSON.stringify(log[file]));
  await page.evaluate(() => window.__game.photoMode(false));
}
async function chase(page, file) {
  await frames(page, 4);
  await page.screenshot({ path: path.join(OUT, file) });
  log[file] = await page.evaluate(() => { const g = window.__game; return { car: g.carId, road: g.path.label, x: Math.round(g.phys.x), z: Math.round(g.phys.z) }; });
  console.log(file, JSON.stringify(log[file]));
}

try {
  if (only.includes('drive')) {
    const { ctx, page, errors } = await gamePage({});
    await page.evaluate(() => window.__game.chooseOwnerCar('oc-hyper'));
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: 'Start run', exact: true }).click();
    await page.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
    await page.evaluate(() => window.__game.skipIntro?.());
    console.log('car', await page.evaluate(() => window.__game.carId));
    // the hero: the OC Hypercar at the hologram plaza, from the front three-quarters, low
    await place(page, SPOTS.plaza, 30);
    for (const [k, o] of Object.entries({ a: { az: 0.55, dist: 6.2, height: 1.0, lift: 0.4 }, b: { az: 0.85, dist: 6.8, height: 1.2, lift: 0.6 }, c: { az: -0.6, dist: 6.4, height: 1.0, lift: 0.5 }, d: { az: 2.6, dist: 7.5, height: 1.6, lift: 1.2 } }))
      await photo(page, `hero-plaza-${k}.png`, o);
    await chase(page, 'plaza-chase.png');
    // the neon buildings: Lincoln's towers
    await place(page, SPOTS['towers-lincoln']);
    await chase(page, 'towers-lincoln-chase.png');
    await photo(page, 'towers-lincoln-hero.png', { az: 0.6, dist: 6.5, height: 1.1, lift: 0.8 });
    // Vega & Vinnie's: the sign on the left of the chase view, and the photo camera turned toward it
    await place(page, SPOTS.vv);
    await chase(page, 'vv-chase.png');
    for (const [k, o] of Object.entries({ a: { az: 2.2, dist: 8, height: 2.2, lift: 2.4 }, b: { az: 1.6, dist: 7, height: 1.8, lift: 2.0 } }))
      await photo(page, `vv-photo-${k}.png`, o);
    await place(page, SPOTS.diamond);
    await chase(page, 'diamond-chase.png');
    if (errors.length) console.log('page errors', errors);
    await ctx.close();
  }
  if (only.includes('pursuit')) {
    const { ctx, page, errors } = await gamePage({});
    await page.evaluate(() => window.__game.chooseOwnerCar('rossini-gt'));
    // a Pursuit run on Anaheim's streets, started from the menu like a player (Start at: Anaheim: Harbor Blvd)
    await page.getByRole('radio', { name: /Pursuit/ }).click();
    await page.getByRole('button', { name: /^Start pursuit$/i }).click();
    await page.waitForFunction(() => !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
    // the menu's Pursuit starts on the freeway; restart it on Anaheim's streets as tests/anaheim-pursuit.mjs does
    await page.evaluate(async () => { const g = window.__game; g.hold?.(true); await g.start('survival', 'Anaheim: Harbor Blvd', 'medium', { explicitStart: true }); g.hold?.(false); g.skipIntro?.(); });
    await page.waitForFunction(() => window.__game.inAnaheim && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
    console.log('mode', await page.evaluate(() => [window.__game.carId, window.__game.mode]));
    for (const [k, spot, fwd] of [['plaza', SPOTS.plaza, 60], ['lincoln', SPOTS.lincoln, 40]]) {
      await place(page, spot, fwd);
      // rolling at 20 m/s, a unit 10 m behind in the same lane (the traffic's own spawnCop), a second further back
      const r = await page.evaluate(() => {
        const g = window.__game, p = g.phys;
        g.placeCar(g.path, p.s, g.path.laneOf(p.d), 20);
        g.setPaused(false); g.fastForward(0.3, { throttle: 0.6 }, 20); g.setPaused(true);
        g.traffic.cops.length = 0;
        const v = g.view(), lane = g.path.laneOf(v.d);
        const a = g.traffic.spawnCop(v, 10, lane), b = g.traffic.spawnCop(v, 34, Math.max(0, lane - 1));
        g.setPaused(false); g.fastForward(0.25, { throttle: 0.6 }, 20); g.setPaused(true);
        return { a, b, cops: g.traffic.cops.length, road: g.path.label };
      });
      console.log('cops', k, JSON.stringify(r));
      await frames(page, 8);
      for (const [n, o] of Object.entries({ a: { az: 0.32, dist: 9.5, height: 1.3, lift: 0.4 }, b: { az: -0.4, dist: 10, height: 1.6, lift: 0.3 }, c: { az: 0.15, dist: 12, height: 2.4, lift: 0.0 },
        // from the side and above, so the units' headlights don't face the lens and their light bars read
        d: { az: 1.2, dist: 13, height: 2.8, lift: 0.3, slide: -6 }, e: { az: 1.2, dist: 13, height: 2.8, lift: 0.3, slide: 6 },
        f: { az: 1.15, dist: 17, height: 3.2, lift: 0.2, slide: 5 } }))
        await photo(page, `pursuit-${k}-${n}.png`, o);
    }
    if (errors.length) console.log('page errors', errors);
    await ctx.close();
  }
  if (only.includes('crowd')) {
    // Diamond Boulevard's walking page, its own dev server (as tests/cast-near-crowd-shoot.mjs)
    const PORT = 5797;
    const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'vite'), ['--config', 'src/onfoot/vite.config.ts', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    try {
      await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 120000); server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } }); });
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      page.setDefaultTimeout(900000);
      const errs = []; page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(`http://127.0.0.1:${PORT}/index.html?day=Sat&hour=21&quality=high&view=third`);
      await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 900000, polling: 500 });
      await page.evaluate(() => { const o = window.__onfoot; o.peopleReady && o.sim?.(3, true, true); });
      // the densest group: the member with the most others within 3.5 m
      const groups = await page.evaluate(() => {
        const w = window.__onfoot.cast().where;
        const scored = w.map((n) => ({ n, k: w.filter((m) => Math.hypot(m.x - n.x, m.z - n.z) < 3.5).length })).sort((a, b) => b.k - a.k);
        const picked = [];
        for (const s of scored) if (picked.every((p) => Math.hypot(p.n.x - s.n.x, p.n.z - s.n.z) > 6)) { picked.push(s); if (picked.length === 3) break; }
        return picked.map((p) => {
          const near = w.filter((m) => Math.hypot(m.x - p.n.x, m.z - p.n.z) < 3.5);
          const cx = near.reduce((a, m) => a + m.x, 0) / near.length, cz = near.reduce((a, m) => a + m.z, 0) / near.length;
          return { cx, cz, k: near.length };
        });
      });
      console.log('groups', JSON.stringify(groups));
      let i = 0;
      for (const g of groups) {
        for (const [n, ang] of [['a', 0.4], ['b', 2.2], ['c', 4.0]]) {
          await page.evaluate(({ g, ang }) => {
            const o = window.__onfoot;
            o.camera([g.cx + Math.cos(ang) * 6.5, 2.1, g.cz + Math.sin(ang) * 6.5, g.cx, 1.1, g.cz]);
            for (let k = 0; k < 6; k++) o.render?.();
          }, { g, ang });
          for (let k = 0; k < 6; k++) { await page.waitForTimeout(800); await page.evaluate(() => window.__onfoot.render?.()); }
          const file = `crowd-${i}-${n}.png`;
          await page.screenshot({ path: path.join(OUT, file) });
          log[file] = { group: g }; console.log(file, JSON.stringify(g));
        }
        i++;
      }
      if (errs.length) console.log('page errors', errs.slice(0, 4));
      await page.close();
    } finally { try { process.kill(-server.pid); } catch { /* gone */ } }
  }
} finally {
  writeFileSync(LOG, JSON.stringify(log, null, 1));
  await browser.close();
}
