// The Golden Ribbon's pictures (owner-refs/briefs/pursuit-drops-2026-12-21.md section 2): it peels up from the freeway, the climb, the
// loop from the seat and from behind, the corkscrew, the tower, the flight, the dive, the landing. A run started as a player starts it.
//   GAME_HTML=<build> node tests/pursuit-loop-shoot.mjs <out dir> [retro|ultra] [390x844|844x390] [day|night] [car] [--reduced] [--only=a,b]
// Writes <out>/<preset>-<size>-<hour>-<n>-<name>.jpg and what each frame cost (draw calls and triangles with it and without) in a .json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const GAME = path.resolve(process.env.GAME_HTML ?? 'dist/top-speed-ultra.html');
const [out = 'tests/out/loop', preset = 'retro', size = '390x844', hour = 'night', car = 'rossini-gt'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const reduced = process.argv.includes('--reduced'), only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true });
const settings = { ...(preset === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: 'retro' }), qualityChosen: true, v: 6, adaptive: false, density: 'moderate', time: hour, weather: 'clear', graphicsCheck: 'done', owner: true };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(([s, c]) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.ownerCar', c); }, [settings, car]);
  const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen'), null, { polling: 500 });
  await page.addStyleTag({ content: '.overlay:has(.panel.paused){display:none!important}' });
  await page.locator('.mode-cell.pursuit > [role="radio"]').first().evaluate((b) => b.click());
  await page.locator('.btn.primary.go').first().evaluate((b) => b.click());
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 500 });
  await page.evaluate(() => {
    const g = window.__game; if (g.mode !== 'survival') throw Error('not a Pursuit run: ' + g.mode); g.skipIntro?.(); (g.paused = true);
    let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    g.setCam('cockpit'); g.drops.quietRing = true; g.endRun = () => {};
    const m = g.findMain('I-405 North'); g.placeCar(m, 5200, 2, 75); g.apLane = 2;
    g.traffic.reseed(12); g.traffic.fill(g.view());
    Object.assign(g.pur, { t: 95, heat: 5, bust: 0, spawnT: 0, free: 99, under: 0 }); g.chase.setHeat(5); g.copTune(); g.chase.rules.waves = g.chase.rules.jets = false;
    (g.paused = false); g.fastForward(4, {}, 72); (g.paused = true);
    if (!g.loopNow(520)) throw Error('no room for it');
    // (a drive's step and its frame's share of the picture together, for the pictures' stepped clock)
    g.shootOn = (secs, stop) => { g.paused = false; for (let t = 0; t < secs && !(stop && stop()); t += 1 / 60) { g.fastForward(1 / 60, {}, 72); g.loopFrame(1 / 60); g.car.update(1 / 60, 1, g.phys, false, g.time, g.path); if (g.loop.pose(1, g.car.root)) g.car.root.updateMatrixWorld(true); g.updateCamera(1 / 60); } g.paused = true; };
  });
  const shots = [];
  const shoot = async (name) => {
    if (only && !only.some((o) => name.startsWith(o))) return;
    const f0 = await page.evaluate(() => { const g = window.__game; g.hudT = 0; g.camBlend = 1; g.stream(1); return g.frames; });
    await page.waitForFunction((f) => { const g = window.__game, p = g.phys; return g.frames >= f + 4 && g.roads.pending(p.x, p.z) === 0; }, f0, { polling: 200 });
    const st = await page.evaluate(async () => { const g = window.__game, wait = (n = 2) => new Promise((r) => { const f = g.frames; const t = () => (g.frames >= f + n ? r() : setTimeout(t, 50)); t(); }),
        cost = async () => { let b = null; for (let i = 0; i < 4; i++) { await wait(1); if (!b || g.perfCalls < b.calls) b = { calls: g.perfCalls, tris: g.perfTris }; } return b; };
      const on = await cost(), show = g.loopFrame, d = g.dropsFrame; g.loopFrame = () => { g.loop.group.visible = false; }; g.dropsFrame = () => { g.drops.group.visible = false; }; await wait(); const off = await cost(); delete g.loopFrame; delete g.dropsFrame; void show; void d; await wait();
      return { on, off, t: +g.loop.t.toFixed(2), l: Math.round(g.loop.l), mph: Math.round(g.phys.vx * 2.237), high: Math.round(g.phys.altitude), gems: g.drops.gems.list.length }; });
    const file = `${preset}${reduced ? '-reduced' : ''}-${size}-${hour}-${String(shots.length + 1).padStart(2, '0')}-${name}.jpg`;
    await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 86 });
    shots.push({ file, ...st, more: { calls: st.on.calls - st.off.calls, tris: st.on.tris - st.off.tris } }); console.log(JSON.stringify(shots.at(-1)));
  };
  const cam = (c) => page.evaluate((c) => { const g = window.__game; (g.paused = false); g.setCam(c); g.camBlend = 1; (g.paused = true); for (let i = 0; i < 90; i++) g.updateCamera(1 / 30); }, c);
  const road = (m) => page.evaluate((m) => { const g = window.__game; g.shootOn(20, () => g.loop.laid.s0 - g.phys.s < m || g.loop.riding); }, m);
  const to = (k, x) => page.evaluate(([k, x]) => { const g = window.__game, L = g.loop; g.shootOn(60, () => L.riding && L.l >= L.laid.where(k, x) || L.mode === 'gone'); }, [k, x]);
  const after = (s) => page.evaluate((s) => { const g = window.__game; g.shootOn(60, () => !g.loop.riding); g.shootOn(s); }, s);
  const both = async (name) => { await cam('chase'); await shoot(name + '-behind'); await cam('cockpit'); await shoot(name + '-seat'); };
  await page.evaluate(() => window.__game.shootOn(1.3)); await shoot('peel-seat');
  await road(230); await both('ribbon');
  await road(45); await shoot('foot-seat');
  await to('climb', 0.3); await both('climb');
  await to('loop', 0.24); await both('loop-up');
  await to('loop', 0.5); await both('loop-top');
  await to('cork', 0.36); await both('cork');
  await to('join', 0.2); await both('tower');
  await to('spiral', 0.42); await both('spiral');
  await to('gap', 0.5); await both('flight');
  await to('dive', 0.32); await both('dive');
  await to('dive', 0.93); await shoot('landing-seat');
  await after(1.2); await both('down');
  await page.evaluate(() => window.__game.shootOn(5)); await shoot('chase-again');
  writeFileSync(path.join(out, `${preset}${reduced ? '-reduced' : ''}-${size}-${hour}.json`), JSON.stringify({ shots, errors }, null, 1));
  if (errors.length) { code = 1; console.log('page errors', errors.slice(0, 5)); }
} finally { await browser.close(); }
process.exit(code);
