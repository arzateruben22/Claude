// The futuristic Anaheim pass (owner, 2026-12-16: "Yes like incorporate futuristic cyberpunk looking buildings and
// signs throughout Anaheim"): the before/after frames and the frame's cost at the same four street spots.
//   node control/gfx/anaheim-cyberpunk/scripts/shoot.mjs <game.html> <out dir> <tag> [--only=ultra|retro|extra|more] [--id=<a more frame's id>]
// Free Drive from the menu as a player does (Anaheim: Harbor Blvd), then each spot is placed with the city graph's own
// locate, the hour and weather snapped (Environment.set instant), the chase camera, the car stopped. 1280 x 720 at
// device scale 1 (a desktop context: no phone caps), JPEG quality 80. Extra: a night frame in rain (Ultra) and a
// 375-wide phone night frame (Retro Low, the default). Each frame's draw calls, triangles and the GPU memory model
// (tests/gpu-mem.mjs) go to <tag>-stats.json beside the frames.
// More (the review's frames): dusk (sunset) at Lincoln in both looks; the tall buildings' crowns, beacons and
// billboards at night on West Lincoln and State College; an Ultra night junction on East Orangewood Ave at State
// College Blvd (street-name plates and signals beside the neon); the cockpit at night with its mirrors and the HUD
// (live, not paused: the bloom rule); Vega & Vinnie's and Diamond Boulevard by day and night, START against final
// (their buildings and signs keep their look). The live frames run the game (the car stopped, traffic cleared) so
// the HUD shows.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, close } from '../../freeway-pass4/scripts/lib.mjs';
import { gpuMemInit } from '../../../../tests/gpu-mem.mjs';

const [game, out, tag] = process.argv.slice(2);
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7);
const idOnly = (process.argv.find((a) => a.startsWith('--id=')) ?? '').slice(5);   // (with --only=more: one frame id)
if (!game || !out || !tag) throw Error('usage: shoot.mjs <game.html> <out dir> <tag> [--only=ultra|retro|extra|more]');
mkdirSync(out, { recursive: true });

// x, z, heading in the driving projection (heading 0 = +z, pi = northbound)
export const SPOTS = [
  { id: 'lincoln', label: 'East Lincoln Ave, downtown shops (main corridor)', x: -7716, z: -12917, h: 1.85, back: 10 },
  { id: 'harbor', label: 'Harbor Blvd northbound (resort corridor)', x: -7891, z: -9390, h: Math.PI, back: 0 },
  { id: 'ballpark', label: 'State College Blvd (Platinum Triangle, by the ballpark)', x: -5480, z: -8980, h: Math.PI, back: 0 },
  { id: 'side', label: 'South Olive St (a side street off Lincoln)', x: -7418, z: -12851, h: 0.27, back: 0 },
];
// (`end`: the car this many metres before its link's end, a junction; `live`: unpaused, the HUD on screen)
// South Dupont Drive northbound, the Diamond lot on the right: its car park first, the compound behind it. (Until
// 2026-12-20 this spot looked south, away from the lot, so its frames showed only the neighbours.)
const DIAMOND = { x: -5161, z: -8298, h: Math.PI, back: 0 };
export const MORE = [
  { id: 'dusk-lincoln', spot: SPOTS[0], time: 'sunset', looks: ['ultra', 'retro'] },
  { id: 'towers-lincoln', spot: { x: -8560, z: -12640, h: 1.57, back: 0 }, time: 'night', looks: ['ultra', 'retro'] },
  { id: 'towers-statecollege', spot: { x: -5486, z: -8150, h: Math.PI, back: 0 }, time: 'night', looks: ['ultra'] },
  { id: 'junction-orangewood', spot: { x: -5527, z: -8415, h: SPOTS[0].h, junction: 34 }, time: 'night', looks: ['ultra'], live: true },
  { id: 'cockpit-lincoln', spot: SPOTS[0], time: 'night', looks: ['ultra'], cam: 'cockpit', live: true },
  { id: 'vv', spot: { x: -6597, z: -9306, h: -2.95, back: 0 }, time: 'day', looks: ['ultra'] },
  { id: 'vv', spot: { x: -6597, z: -9306, h: -2.95, back: 0 }, time: 'night', looks: ['ultra', 'retro'] },
  { id: 'diamond', spot: DIAMOND, time: 'day', looks: ['ultra'] },
  { id: 'diamond', spot: DIAMOND, time: 'night', looks: ['ultra', 'retro'] },
];
const GRAPHICS = {
  ultra: { quality: 'ultra', style: 'standard', look: 'hd' },
  retro: { quality: 'low', style: 'retro', look: 'ultra' },
};

const statsFile = path.join(out, `${tag}-stats.json`);
const stats = existsSync(statsFile) ? JSON.parse(readFileSync(statsFile, 'utf8')) : {};

async function session(g, { width = 1280, height = 720, dpr = 1, phone = false } = {}) {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: phone, hasTouch: phone });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript((s) => {
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-16', rounds: [] }));
  }, { ...GRAPHICS[g], v: 6, qualityChosen: true, adaptive: false, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear', handling: 0.35 });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(1200000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  await page.addStyleTag({ content: '.toasts{display:none!important} .overlay:has(.panel.paused){display:none!important}' });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
  return { ctx, page, errors };
}

const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1200000, polling: 250 }); };

async function shot(page, spot, time, weather, file, { cam = 'chase', live = false } = {}) {
  await page.evaluate(({ spot, time, weather, cam }) => {
    const g = window.__game;
    g.setPaused(true);
    if (g.settings.time !== time || g.settings.weather !== weather) window.__updateSettings({ time, weather });
    g.env.set(time, weather, true); g.env.flushEnv();
    let q = g.city.graph.locate(spot.x, spot.z, spot.h);
    let s = Math.max(2, q.s - (spot.back ?? 0));
    if (spot.junction) {
      // the nearest signalled approach heading the same way: the car `junction` metres before its stop line
      // (run a moment first: a freeway preview's anchor from the last spot can hold the tile window elsewhere)
      g.placeCar(q.path, s, q.path.laneOf(q.d), 0);
      g.setPaused(false); g.fastForward(0.5, {}, 0); g.setPaused(true);
      g.stream(25);
      let best = null, bd = 150;
      for (const list of g.city.junctions.values()) for (const a of list) {
        const e = a.path.sample(a.path.len), d = Math.hypot(e.x - spot.x, e.z - spot.z);
        if (Math.cos(e.h - spot.h) > 0.8 && d < bd) { bd = d; best = a; }
      }
      if (!best) throw Error('no signalled approach within 150 m of the junction spot');
      const e = best.path.at(best.path.len - spot.junction, best.path.edgeR - 1.8);
      q = g.city.graph.locate(e.x, e.z, e.h); s = q.s;
    }
    g.traffic.cars.length = 0;
    g.placeCar(q.path, s, q.path.laneOf(q.d), 0);
    g.stream(25);
    g.setCam(cam);
    g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true);
    g.stream(25);
  }, { spot, time, weather, cam });
  await frames(page, 6);
  await page.evaluate(({ time, weather, live }) => {
    const g = window.__game; g.env.set(time, weather, true); g.env.flushEnv();
    if (live) { g.traffic.cars.length = 0; g.setPaused(false); }
  }, { time, weather, live });
  await frames(page, live ? 20 : 4);
  const st = await page.evaluate(() => {
    const g = window.__game, m = window.__gpuMem.snap();
    return { calls: g.perfCalls, tris: g.perfTris, gpu: m.total, tex: m.tex, buf: m.buf, road: g.path.label, x: Math.round(g.phys.x), z: Math.round(g.phys.z), tiles: g.city.active.size };
  });
  await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
  if (live) await page.evaluate(() => window.__game.setPaused(true));
  return st;
}

try {
  if (only === 'more') {
    for (const g of ['ultra', 'retro']) {
      const { ctx, page, errors } = await session(g);
      for (const m of MORE) if (m.looks.includes(g) && (!idOnly || m.id === idOnly)) {
        const name = `${tag}-${m.id}-${m.time}-${g}.jpg`;
        stats[name] = await shot(page, m.spot, m.time, 'clear', path.join(out, name), { cam: m.cam, live: m.live });
        console.log(name, JSON.stringify(stats[name]));
      }
      if (errors.length) console.log('page errors', errors);
      await ctx.close();
    }
  }
  const sets = only === 'extra' || only === 'more' ? [] : only ? [only] : ['ultra', 'retro'];
  for (const g of sets) {
    const { ctx, page, errors } = await session(g);
    for (const spot of SPOTS) for (const time of ['day', 'night']) {
      const name = `${tag}-${spot.id}-${time}-${g}.jpg`;
      const st = await shot(page, spot, time, 'clear', path.join(out, name));
      stats[name] = st;
      console.log(name, JSON.stringify(st));
    }
    if (errors.length) console.log('page errors', errors);
    await ctx.close();
  }
  if (!only || only === 'extra') {
    {
      const { ctx, page } = await session('ultra');
      const name = `${tag}-lincoln-night-rain-ultra.jpg`;
      stats[name] = await shot(page, SPOTS[0], 'night', 'rain', path.join(out, name));
      console.log(name, JSON.stringify(stats[name]));
      await ctx.close();
    }
    {
      const { ctx, page } = await session('retro', { width: 375, height: 812, dpr: 2, phone: true });
      const name = `${tag}-phone-lincoln-night-retro.jpg`;
      stats[name] = await shot(page, SPOTS[0], 'night', 'clear', path.join(out, name));
      console.log(name, JSON.stringify(stats[name]));
      await ctx.close();
    }
  }
} finally {
  writeFileSync(statsFile, JSON.stringify(stats, null, 1));
  await close();
}
