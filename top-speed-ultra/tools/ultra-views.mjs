// The eight fixed views that judge Ultra (owner-refs/briefs/ultra-graphics-fable-2026-12-27.md), as the owner's iPhone
// shows them: 393 x 852 CSS px at 3x, upright, the phone's caps on. Same seed, same spots, same frames every time, so a
// "before" and an "after" differ only by the code.
//   npm run build && node tools/ultra-views.mjs <outDir> [--only=seat-noon,harbor-night] [--frames=24] [--rate=60] [--hud=0]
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
const EVAL = opt('eval', ''), AFTER = opt('after', '');
const FRAMES = Number(opt('frames', '24')), RATE = Number(opt('rate', '60')), PLAIN = opt('plain', '0') === '1', HELD = Number(opt('held', '0')), KEEP = opt('keep', '0') === '1',   // --keep=1: every stepped frame's canvas saved too (<view>-000.jpg ...), for a clip
  HUD = opt('hud', '1') !== '0', QUALITY = opt('quality', 'ultra'), STYLE = opt('style', 'standard'), [VW, VH] = opt('size', '393x852').split('x').map(Number), DPR = Number(opt('dpr', '3')), BODY = opt('body', '');   // --size=390x844 --dpr=2: another phone; --style=retro; --body=oc_halo: that body on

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
// (2026-12-28, night to match the owner's sunset) asked for by name only: the owner's own view (chase, sunset, flat out) and the same after dark
const MORE = [
  { name: 'chase-sunset', where: 'fwy', spot: 'open', cam: 'chase', time: 'sunset', weather: 'clear', v: 118 },
  { name: 'chase-night', where: 'fwy', spot: 'open', cam: 'chase', time: 'night', weather: 'clear', v: 118 },
  { name: 'harbor-night-chase', where: 'harbor', spot: 'open', cam: 'chase', time: 'night', weather: 'clear' },
];
const only = opt('only', '') ? opt('only', '').split(',') : null;
const views = [...VIEWS, ...MORE].filter((v) => (only ? only.includes(v.name) : VIEWS.includes(v)));

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const gpuMemInit = readFileSync(path.join(ROOT, 'tests', 'gpu-mem.mjs'), 'utf8').match(/export const gpuMemInit\s*=\s*(`[\s\S]*?`);/);
const browser = await chromium.launch({ executablePath: existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [], rows = [];
try {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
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
  const warm = await page.evaluate(async ([quality, style, body]) => {
    if (body) window.__game.tryBody(body);
    const g = window.__game; await g.warmIdle(); g.hold(true);
    g.updateSettings({ ...g.settings, quality, style, look: style === 'retro' ? 'retro' : 'hd', adaptive: false, qualityChosen: true, density: 'moderate' });
    await g.warmIdle();
    return { quality: g.settings.quality, phone: g.dev.phone, pr: g.renderer.getPixelRatio(), buf: [g.renderer.domElement.width, g.renderer.domElement.height] };
  }, [QUALITY, STYLE, BODY]);
  log('ready', JSON.stringify(warm));
  if (!HUD) await page.addStyleTag({ content: '.app > :not(.stage):not(canvas) { visibility: hidden !important }' });
  for (const v of views) {
    const t0 = Date.now();
    const row = await page.evaluate(async ({ v, FRAMES, RATE, PLAIN, HELD, KEEP, EVAL, AFTER }) => {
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
          for (let q = 1000; q < fwy.len - 400; q += 2) { const a = fwy.at(q, fwy.laneCenter(lane)); if (net.overpassAt(a.x, a.z, a.y + 3, a.y + 14, 0)) { best = q; break; } }
          s = (best ?? 2400) - 4;
        }
        g.placeCar(fwy, s, lane, v.v ?? 30);
      }
      g.input.clear(); g.input.takeActions();
      Object.assign(g.input.c, { throttle: v.v ? 1 : 0.5, steer: 0, brake: 0, handbrake: false, analog: false });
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
      if (EVAL) new Function('g', EVAL)(g);   // --eval=<js>: run with the game as g before the frames (a debug switch)
      // frames stepped by hand, each 1/RATE s after the last (a phone at 60 a second): the same moments every run, and the
      // picture a phone holding that rate would show (software frames here are a second apart and would say nothing of motion)
      const info = g.renderer.info, ms = [], ages = [], shots = []; let T = 1e6;
      cancelAnimationFrame(g.raf);
      // (first a second in ten long frames, unseen: the chase camera swings in behind the car, the suspension settles)
      for (let i = 0; i < 10; i++) { g.frame(T += 100); cancelAnimationFrame(g.raf); }
      if (g.temporal) g.temporal.bypass = PLAIN;   // --plain=1: every frame on its own, nothing rebuilt over time (to tell the pass's work from the scene's)
      for (let i = 0; i < FRAMES; i++) { const a = performance.now(); g.frame(T += 1000 / RATE); cancelAnimationFrame(g.raf); g.renderer.getContext().finish(); ms.push(performance.now() - a); ages.push(g.temporal?.age ?? -1); if (KEEP) shots.push(g.renderer.domElement.toDataURL('image/jpeg', 0.93)); }
      // (no frame of the game's own after these: one drawn while held would be a different picture from the last one stepped)
      g.hold(true); cancelAnimationFrame(g.raf);
      for (let i = 0; i < HELD; i++) { g.frame(T += 1000 / RATE); cancelAnimationFrame(g.raf); }   // --held=n: n more frames with the world held (a pause)
      const r = g.report();
      const after = AFTER ? new Function('g', AFTER)(g) : undefined;   // --after=<js>: run after the frames; what it returns is saved as <view>-after.txt
      return { name: v.name, after, shots, ages: ages.join(' '), lively: g.temporal?.lively.value.toArray().join(), path: g.path?.label ?? g.path?.id, s: Math.round(p.s), mph: Math.round(r.mph), calls: g.perfCalls, tris: g.perfTris, frameMs: Math.round(Math.min(...ms)), frames: ms.length, meanMs: +(ms.reduce((x, y) => x + y, 0) / ms.length).toFixed(2), medMs: +[...ms].sort((x, y) => x - y)[ms.length >> 1].toFixed(2), p95Ms: +[...ms].sort((x, y) => x - y)[Math.floor(ms.length * 0.95)].toFixed(2), programs: info.programs?.length, textures: info.memory.textures, geometries: info.memory.geometries, cam: g.cam, daylight: +g.env.daylight.toFixed(2) };
    }, { v, FRAMES, RATE, PLAIN, HELD, KEEP, EVAL, AFTER }).catch((e) => ({ name: v.name, error: String(e).split('\n')[0] }));
    await page.screenshot({ path: path.join(outDir, `${v.name}.png`), timeout: 300000 });
    row.s_taken = Math.round((Date.now() - t0) / 1000);
    (row.shots ?? []).forEach((d, i) => writeFileSync(path.join(outDir, `${v.name}-${String(i).padStart(3, '0')}.jpg`), Buffer.from(d.split(',')[1], 'base64'))); delete row.shots; if (row.after !== undefined) { writeFileSync(path.join(outDir, `${v.name}-after.txt`), typeof row.after === 'string' ? row.after : JSON.stringify(row.after)); delete row.after; }
    rows.push(row); log(JSON.stringify(row));
  }
  void gpuMemInit;
} finally { await browser.close(); }
writeFileSync(path.join(outDir, 'views.json'), JSON.stringify({ game: path.relative(ROOT, GAME), quality: QUALITY, rows, errors: errors.slice(0, 20) }, null, 1));
console.log(JSON.stringify({ outDir, views: rows.length, errors: errors.length }));
process.exit(rows.some((r) => r.error) ? 1 : 0);
