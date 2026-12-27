// The eight fixed views that judge Ultra (owner-refs/briefs/ultra-graphics-fable-2026-12-27.md), as the owner's iPhone
// shows them: 393 x 852 CSS px at 3x, upright, the phone's caps on. Same seed, same spots, same frames every time, so a
// "before" and an "after" differ only by the code.
//   npm run build && node tools/ultra-views.mjs <outDir> [--only=seat-noon,harbor-night] [--frames=3] [--hud=0]
// Writes <view>.png (the page as the phone shows it) and views.json (draw calls, triangles, the frame's cost here,
// graphics memory by the model). Software rendering: the costs compare only with themselves, never with an iPhone.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'tests', 'out', 'ultra-views'));
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const GAME = path.resolve(opt('game', path.join(ROOT, 'dist', 'top-speed-ultra.html')));
if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run npm run build first.`); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const FRAMES = Number(opt('frames', '3')), HUD = opt('hud', '1') !== '0', QUALITY = opt('quality', 'ultra');

// where: 'fwy' the I-405 North, 'harbor' Anaheim's Harbor Boulevard; spot: 'open', 'truck' (beside a semi), 'under' (an overpass)
export const VIEWS = [
  { name: 'seat-noon', where: 'fwy', spot: 'open', cam: 'cockpit', time: 'day', weather: 'clear' },
  { name: 'seat-golden', where: 'fwy', spot: 'open', cam: 'cockpit', time: 'sunset', weather: 'clear' },
  { name: 'seat-night', where: 'fwy', spot: 'open', cam: 'cockpit', time: 'night', weather: 'clear' },
  { name: 'seat-rain', where: 'fwy', spot: 'open', cam: 'cockpit', time: 'day', weather: 'rain' },
  { name: 'chase-truck', where: 'fwy', spot: 'truck', cam: 'chase', time: 'day', weather: 'clear' },
  { name: 'overpass', where: 'fwy', spot: 'under', cam: 'cockpit', time: 'day', weather: 'clear' },
  { name: 'harbor-day', where: 'harbor', spot: 'open', cam: 'cockpit', time: 'day', weather: 'clear' },
  { name: 'harbor-night', where: 'harbor', spot: 'open', cam: 'cockpit', time: 'night', weather: 'clear' },
];
const only = opt('only', '') ? opt('only', '').split(',') : null;
const views = VIEWS.filter((v) => !only || only.includes(v.name));

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const gpuMemInit = readFileSync(path.join(ROOT, 'tests', 'gpu-mem.mjs'), 'utf8').match(/export const gpuMemInit\s*=\s*(`[\s\S]*?`);/);
const browser = await chromium.launch({ executablePath: existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [], rows = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    let state = 0x6a31; Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true, start: 'I-405 North', density: 'moderate', time: 'day', weather: 'clear', handling: 0.35 }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(900000);
  page.on('pageerror', (e) => { errors.push(String(e)); log('pageerror', String(e).slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && /THREE.WebGLProgram|shader error|GL_INVALID|context lost/i.test(m.text())) { errors.push(m.text().slice(0, 600)); log('console', m.text().slice(0, 600)); } });
  await page.goto(pathToFileURL(GAME).href + '?device=phone');
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(async () => { const g = window.__game; g.hold(true); await g.warmIdle(); });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  const warm = await page.evaluate(async (quality) => {
    const g = window.__game; await g.warmIdle(); g.hold(true);
    g.updateSettings({ ...g.settings, quality, style: 'standard', look: 'hd', adaptive: false, qualityChosen: true, density: 'moderate' });
    await g.warmIdle();
    return { quality: g.settings.quality, phone: g.dev.phone, pr: g.renderer.getPixelRatio(), buf: [g.renderer.domElement.width, g.renderer.domElement.height] };
  }, QUALITY);
  log('ready', JSON.stringify(warm));
  if (!HUD) await page.addStyleTag({ content: '.app > :not(.stage):not(canvas) { visibility: hidden !important }' });
  for (const v of views) {
    const t0 = Date.now();
    const row = await page.evaluate(async ({ v, FRAMES }) => {
      const g = window.__game, p = g.phys, net = g.net;
      const fwy = net.mains.find((q) => q.label === 'I-405 North');
      g.hold(true);
      if (v.where === 'harbor') {
        if (!g.city) g.enterCity({ x: -7914, z: -9380, h: 0 });
        g.traffic.reseed(7);
        g.placeCar(g.city.graph.links[27].path(), 227, 1, 5);
      } else {
        if (g.city) g.leaveCity();
        g.traffic.reseed(7);
        let s = 2400, lane = 2;
        if (v.spot === 'under') {
          // the first street bridge over this carriageway past 1 km: 9 m before its centre line, so its deck is overhead
          let best = null;
          for (let q = 1000; q < fwy.len - 400 && !best; q += 4) { const a = fwy.at(q, 0); for (const o of net.overpasses) { const mx = (o.ax + o.bx) / 2, mz = (o.az + o.bz) / 2, L = Math.hypot(o.bx - o.ax, o.bz - o.az) / 2; if (Math.hypot(a.x - mx, a.z - mz) < Math.min(L, 12) && o.y - a.y > 4) { best = q; break; } } }
          s = (best ?? 2400) - 9;
        }
        g.placeCar(fwy, s, lane, 30);
      }
      g.input.clear(); g.input.takeActions();
      Object.assign(g.input.c, { throttle: 0.5, steer: 0, brake: 0, handbrake: false, analog: false });
      g.time = 0; g.steps = 0; g.acc = 0;
      g.settings.time = v.time; g.settings.weather = v.weather; g.env.set(v.time, v.weather, true); g.weatherTick(0); if (v.weather === 'rain') for (let i = 0; i < 40; i++) g.weatherTick(0.5);
      g.env.flushEnv();
      g.stream(400);
      if (v.spot !== 'under') for (let k = 1; k <= 240; k++) { g.simulate(1 / 120); g.time = k / 120; }
      if (v.spot === 'truck') {
        // beside the nearest semi ahead: one lane to its left, a little behind its cab
        const semi = g.traffic.classes.findIndex((c) => c.id === 'semi');
        const t = g.traffic.cars.filter((c) => c.cls === semi && c.path === g.path && c.s > p.s).sort((a, b) => a.s - b.s)[0];
        if (t) { g.placeCar(t.path, t.s - 9, Math.max(0, t.lane - 1), t.v); for (let k = 1; k <= 12; k++) g.simulate(1 / 120); }
        else return { name: v.name, error: 'no semi on the road' };
      }
      g.stream(400);
      g.setCam(v.cam, true); g.camBlend = 1;
      g.car.update(0, 1, p, false, g.time, g.path);
      g.input.lookTarget.yaw = g.input.c.lookYaw = 0; g.input.idleLook = 0;
      g.hold(false);
      // real frames: the world is held by `paused` between them so every run draws the same moments
      const info = g.renderer.info, ms = [];
      const f0 = g.frames;
      await new Promise((res) => { const tick = () => { if (g.frames >= f0 + FRAMES) res(); else requestAnimationFrame(tick); }; tick(); });
      for (let i = 0; i < 2; i++) { const a = performance.now(); g.frame(performance.now()); g.renderer.getContext().finish(); ms.push(performance.now() - a); }
      g.hold(true);
      const r = g.report();
      return { name: v.name, path: g.path?.label ?? g.path?.id, s: Math.round(p.s), mph: Math.round(r.mph), calls: g.perfCalls, tris: g.perfTris, frameMs: Math.round(Math.min(...ms)), programs: info.programs?.length, textures: info.memory.textures, geometries: info.memory.geometries, cam: g.cam, daylight: +g.env.daylight.toFixed(2) };
    }, { v, FRAMES }).catch((e) => ({ name: v.name, error: String(e).split('\n')[0] }));
    await page.screenshot({ path: path.join(outDir, `${v.name}.png`), timeout: 300000 });
    row.s_taken = Math.round((Date.now() - t0) / 1000);
    rows.push(row); log(JSON.stringify(row));
  }
  void gpuMemInit;
} finally { await browser.close(); }
writeFileSync(path.join(outDir, 'views.json'), JSON.stringify({ game: path.relative(ROOT, GAME), quality: QUALITY, rows, errors: errors.slice(0, 20) }, null, 1));
console.log(JSON.stringify({ outDir, views: rows.length, errors: errors.length }));
process.exit(rows.some((r) => r.error) ? 1 : 0);
