// Anaheim neon pass 3 (owner, 2026-12-21; owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md): copied from pass 2's
// shoot.mjs. The six fixed spots: --set=pass3 (1280x720, DPR 1) and --set=pass3 --phone=1 (393x852, DPR 3), Ultra and
// Retro. Stats add the pass-3 kit, crowd and parked counts (g.city.kit?.counts) when the build has them.
//   node control/gfx/anaheim-neon2/scripts/shoot.mjs <game.html> <out dir> <tag> --frames=<spot>:<time>:<weather>:<look>[:live|cockpit],...
//   or --set=base|more|pieces|phone|strip|motion|4k   [--w=1920 --h=1080 --q=92]
// Free Drive from the menu (Anaheim: Harbor Blvd); each spot is placed with the city graph's own locate, hour and
// weather snapped, chase camera, car stopped, game paused (HUD hidden) unless live. Draw calls, triangles and the GPU
// memory model go to <tag>-stats.json.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, close } from '../../freeway-pass4/scripts/lib.mjs';
import { gpuMemInit } from '../../../../tests/gpu-mem.mjs';

const [game, out, tag] = process.argv.slice(2);
const arg = (k, d = '') => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
if (!game || !out || !tag) throw Error('usage: shoot.mjs <game.html> <out dir> <tag> --frames=... | --set=...');
mkdirSync(out, { recursive: true });
const W = +arg('w', 1280), H = +arg('h', 720), Q = +arg('q', 92);

const L = { x: -7716, z: -12917, h: 1.85, back: 10 };
export const SPOTS = {
  lincoln: L,
  harbor: { x: -7891, z: -9390, h: Math.PI, back: 0 },
  ballpark: { x: -5480, z: -8980, h: Math.PI, back: 0 },
  side: { x: -7418, z: -12851, h: 0.27, back: 0 },
  'towers-lincoln': { x: -8560, z: -12640, h: 1.57, back: 0 },
  'towers-statecollege': { x: -5486, z: -8150, h: Math.PI, back: 0 },
  'junction-orangewood': { x: -5527, z: -8415, h: 1.85, junction: 34 },
  vv: { x: -6597, z: -9306, h: -2.95, back: 0 },
  diamond: { x: -5161, z: -8298, h: Math.PI, back: 0 },
  // set pieces (this pass); filled from src/data/anaheim/setpieces.json when it exists
};
const spFile = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'spots.json');
if (existsSync(spFile)) Object.assign(SPOTS, JSON.parse(readFileSync(spFile, 'utf8')));

const GRAPHICS = {
  ultra: { quality: 'ultra', style: 'standard', look: 'hd' },
  retro: { quality: 'low', style: 'retro', look: 'ultra' },
};
const T = { night: 'night', dusk: 'sunset', sunset: 'sunset', day: 'day' };

const SETS = {
  base: ['lincoln', 'harbor', 'ballpark', 'side'].flatMap((s) => ['ultra', 'retro'].flatMap((g) => [`${s}:night:clear:${g}`, `${s}:dusk:clear:${g}`, `${s}:day:clear:${g}`, `${s}:night:rain:${g}`])),
  more: ['towers-lincoln:night:clear:ultra', 'towers-lincoln:night:clear:retro', 'towers-statecollege:night:clear:ultra', 'towers-statecollege:night:clear:retro',
    'junction-orangewood:night:clear:ultra:live', 'lincoln:night:clear:ultra:cockpit',
    'vv:day:clear:ultra', 'vv:night:clear:ultra', 'vv:night:clear:retro', 'diamond:day:clear:ultra', 'diamond:night:clear:ultra', 'diamond:night:clear:retro'],
  pieces: ['A', 'B', 'C', 'D', 'E'].flatMap((p) => [`piece${p}:night:clear:ultra`, `piece${p}:night:clear:retro`, `piece${p}:dusk:clear:ultra`, `piece${p}:day:clear:ultra`])
    .concat(['pieceB:night:rain:ultra', 'pieceC:night:rain:ultra']),
  // what was shot in the end, START and final alike (the machine was shared: the base set without Retro's dusk, day and rain)
  core: ['lincoln', 'harbor', 'ballpark', 'side'].flatMap((s) => [`${s}:night:clear:ultra`, `${s}:dusk:clear:ultra`, `${s}:day:clear:ultra`, `${s}:night:rain:ultra`, `${s}:night:clear:retro`])
    .concat(['towers-lincoln:night:clear:ultra', 'towers-lincoln:night:clear:retro', 'towers-statecollege:night:clear:ultra', 'towers-statecollege:dusk:clear:ultra', 'vv:night:clear:ultra', 'diamond:night:clear:ultra', 'lincoln:night:clear:ultra:cockpit']),
  show: ['pieceA:night:clear:ultra', 'pieceB:night:clear:ultra', 'pieceC:night:clear:ultra', 'pieceD:night:clear:ultra', 'pieceE:night:clear:ultra', 'pieceC:night:clear:retro', 'pieceD:night:clear:retro',
    'pieceB:night:rain:ultra', 'pieceA:dusk:clear:ultra', 'pieceE:day:clear:ultra', 'lincoln+25:night:clear:ultra', 'lincoln+50:night:clear:ultra', 'lincoln+75:night:clear:ultra', 'lincoln+100:night:clear:ultra', 'lincoln+125:night:clear:ultra'],
  startcore: ['harbor', 'ballpark', 'side', 'lincoln'].flatMap((s) => [`${s}:night:clear:ultra`, `${s}:night:rain:ultra`, `${s}:night:clear:retro`]).concat(['towers-statecollege:dusk:clear:ultra', 'towers-statecollege:night:clear:ultra', 'harbor:dusk:clear:ultra', 'harbor:day:clear:ultra']),
  // pass 3's six spots (the brief's table): 1 plaza night rain, 2 Lincoln night, 3 side street night, 4 Harbor live from
  // the driver's seat, 5 Lincoln day, 6 the plaza at sunset
  pass3: ['ultra', 'retro'].flatMap((g) => [`plaza:night:rain:${g}`, `lincoln:night:clear:${g}`, `side:night:clear:${g}`, `harbor:night:clear:${g}:cockpit`, `lincoln:day:clear:${g}`, `plaza:dusk:clear:${g}`]),
  quick: ['lincoln:night:clear:ultra', 'towers-lincoln:night:clear:ultra', 'lincoln:day:clear:ultra', 'lincoln:night:clear:retro'],
};
const set = arg('set');
let list = arg('frames') ? arg('frames').split(',') : SETS[set] ?? [];
if (set === 'strip') list = ['lincoln', 'harbor'].flatMap((s) => Array.from({ length: 12 }, (_, i) => `${s}+${i * 25}:night:clear:ultra`));
if (!list.length) throw Error('nothing to shoot');

const statsFile = path.join(out, `${tag}-stats.json`);
const stats = existsSync(statsFile) ? JSON.parse(readFileSync(statsFile, 'utf8')) : {};

async function session(g, { width = W, height = H, dpr = 1, phone = false, reduced = false } = {}) {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: phone, hasTouch: phone, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript((s) => {
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-16', rounds: [] }));
  }, { ...GRAPHICS[g], v: 6, qualityChosen: true, adaptive: false, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear', handling: 0.35 });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(1200000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || /THREE\.WebGL|shader/i.test(m.text())) console.log('[console]', m.text().slice(0, 600)); });
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  await page.addStyleTag({ content: '.toasts{display:none!important} .overlay:has(.panel.paused){display:none!important}' });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
  return { ctx, page, errors };
}

const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1200000, polling: 250 }); };

async function shot(page, spot, time, weather, file, { cam = 'chase', live = false, burst = 0 } = {}) {
  await page.evaluate(({ spot, time, weather, cam }) => {
    const g = window.__game;
    g.setPaused(true);
    if (g.settings.time !== time || g.settings.weather !== weather) window.__updateSettings({ time, weather });
    g.env.set(time, weather, true); g.env.flushEnv();
    let q = g.city.graph.locate(spot.x, spot.z, spot.h);
    let s = Math.max(2, q.s - (spot.back ?? 0) + (spot.fwd ?? 0));
    if (spot.junction) {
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
    s = Math.min(s, q.path.len - 2);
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
    return { calls: g.perfCalls, tris: g.perfTris, gpu: m.total, tex: m.tex, buf: m.buf, road: g.path.label, x: Math.round(g.phys.x), z: Math.round(g.phys.z), tiles: g.city.active.size,
      mirror: g.city.mirror?.on.value ?? null, mirrorSize: g.city.mirror?.target ? g.city.mirror.target.width + 'x' + g.city.mirror.target.height : null, mirrorCalls: g.city.mirror?.calls ?? 0,
      kit: g.city.kit?.counts?.() ?? null, atlas: g.city.neon?.atlas ? g.city.neon.atlas.image.width + 'x' + g.city.neon.atlas.image.height : null, dropped: g.city.neon?.dropped ?? null, gov: g.gov?.level ?? null, quality: g.settings.quality, style: g.settings.style };
  });
  await page.screenshot({ path: file, type: 'jpeg', quality: Q });
  for (let i = 1; i <= burst; i++) {   // motion: frames 0.5 s of game clock apart, the game left paused between
    await page.evaluate(() => { const g = window.__game; g.advanceFx?.(0.5); });
    await frames(page, 3);
    await page.screenshot({ path: file.replace(/\.jpg$/, `-t${i}.jpg`), type: 'jpeg', quality: Q });
  }
  if (live) await page.evaluate(() => window.__game.setPaused(true));
  return st;
}

const parsed = list.map((f) => {
  const [sp, time, weather, look, mode] = f.split(':');
  const [sid, fwd] = sp.split('+');
  if (!SPOTS[sid]) throw Error(`no spot ${sid}`);
  return { name: `${tag}-${sp.replace('+', '-')}${mode === 'cockpit' ? '-cockpit' : ''}-${time}${weather === 'rain' ? '-rain' : ''}-${look}.jpg`, spot: { ...SPOTS[sid], fwd: +(fwd ?? 0) }, time: T[time], weather, look, mode };
});
const phone = arg('phone') === '1', reduced = arg('reduced') === '1', burst = +arg('burst', 0);
try {
  for (const g of ['ultra', 'retro']) {
    const mine = parsed.filter((p) => p.look === g);
    if (!mine.length) continue;
    const { ctx, page, errors } = await session(g, phone ? { width: 393, height: 852, dpr: 3, phone: true, reduced } : { reduced });
    for (const m of mine) {
      const t0 = Date.now();
      stats[m.name] = await shot(page, m.spot, m.time, m.weather, path.join(out, m.name), { cam: m.mode === 'cockpit' ? 'cockpit' : 'chase', live: !!m.mode, burst });
      console.log(m.name, JSON.stringify(stats[m.name]), `${((Date.now() - t0) / 1000).toFixed(0)}s`);
      writeFileSync(statsFile, JSON.stringify(stats, null, 1));
    }
    if (errors.length) console.log('page errors', errors);
    await ctx.close();
  }
} finally {
  writeFileSync(statsFile, JSON.stringify(stats, null, 1));
  await close();
}
