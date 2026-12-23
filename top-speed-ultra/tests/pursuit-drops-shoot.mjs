// The Autopilot's pictures (owner-refs/briefs/pursuit-drops-2026-12-21.md): the ring on the road, the gem line and the lit wheel from
// the seat, the same from behind, the hand-over. A run started as a player starts it; the car, the hour and the traffic are set.
//   GAME_HTML=<build> node tests/pursuit-drops-shoot.mjs <out dir> [retro|ultra] [390x844|844x390] [day|night] [car]
//   RING=150,50 ...   only the ring, so many metres ahead, from the seat and from behind
// Writes <out>/<preset>-<size>-<hour>-<n>-<name>.jpg and what each frame cost (draw calls with the drops and without) in a .json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const GAME = path.resolve(process.env.GAME_HTML ?? 'dist/top-speed-ultra.html');
const [out = 'tests/out/drops', preset = 'retro', size = '390x844', hour = 'night', car = 'rossini-gt'] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true });
const settings = { ...(preset === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: 'retro' }), qualityChosen: true, v: 6, adaptive: false, density: 'moderate', time: hour, weather: 'clear', graphicsCheck: 'done', owner: true };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(([s, c]) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.ownerCar', c); }, [settings, car]);
  const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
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
    const m = g.findMain('CA-91 East'); g.placeCar(m, 5200, 2, 70); g.apLane = 2;
    g.traffic.reseed(12); g.traffic.fill(g.view());
    Object.assign(g.pur, { t: 95, heat: 4, bust: 0, spawnT: 0, free: 99, under: 0 }); g.copTune();
    (g.paused = false); g.fastForward(4, {}, 70); (g.paused = true);
  });
  const shots = [];
  const shoot = async (name) => {
    const f0 = await page.evaluate(() => { const g = window.__game; g.hudT = 0; g.camBlend = 1; g.stream(1); return g.frames; });
    await page.waitForFunction((f) => { const g = window.__game, p = g.phys; return g.frames >= f + 4 && g.roads.pending(p.x, p.z) === 0; }, f0, { polling: 200 });
    const st = await page.evaluate(async () => { const g = window.__game, wait = (n = 2) => new Promise((r) => { const f = g.frames; const t = () => (g.frames >= f + n ? r() : setTimeout(t, 50)); t(); }),
        cost = async () => { let b = null; for (let i = 0; i < 4; i++) { await wait(1); if (!b || g.perfCalls < b.calls) b = { calls: g.perfCalls, tris: g.perfTris }; } return b; };      // (the least of four frames: the shadows are not drawn on every one)
      const on = await cost(), show = g.dropsFrame; g.dropsFrame = () => { g.drops.group.visible = false; if (g.drops.light) g.drops.light.mesh.visible = false; }; await wait(); const off = await cost(); delete g.dropsFrame; void show; await wait();
      return { on, off, t: +g.pilot.t.toFixed(2), left: +g.pilot.left.toFixed(2), mph: Math.round(g.phys.vx * 2.237), gems: g.drops.gems.list.length, hud: g.drops.hud }; });
    const file = `${preset}-${size}-${hour}-${shots.length + 1}-${name}.jpg`;
    await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 84 });
    shots.push({ file, ...st, more: { calls: st.on.calls - st.off.calls, tris: st.on.tris - st.off.tris } }); console.log(JSON.stringify(shots.at(-1)));
  };
  const drive = (secs) => page.evaluate((secs) => { const g = window.__game; (g.paused = false); g.fastForward(secs, {}); (g.paused = true); }, secs);
  const cam = (c) => page.evaluate((c) => { const g = window.__game; (g.paused = false); g.setCam(c); g.camBlend = 1; (g.paused = true); for (let i = 0; i < 90; i++) g.updateCamera(1 / 30); }, c);
  if (process.env.RING) {
    for (const c of ['cockpit', 'chase']) for (const m of process.env.RING.split(',').map(Number)) {
      await cam(c);
      await page.evaluate((m) => { const g = window.__game, p = g.phys, l = g.path.laneOf(p.d); g.traffic.clearAround(p.x, p.z); g.traffic.cars = g.traffic.cars.filter((k) => k.path !== g.path || k.lane !== l || k.s < p.s || k.s > p.s + m + 60); g.drops.ring.put(g.path, p.s + m, l, m); g.drops.ring.t += 2; }, m);
      await shoot(`ring-${m}m-${c === 'chase' ? 'behind' : 'seat'}`);
    }
    writeFileSync(path.join(out, `ring-${preset}-${size}-${hour}.json`), JSON.stringify({ shots, errors }, null, 1)); await browser.close(); process.exit(errors.length ? 1 : 0);
  }
  await page.evaluate(() => { const g = window.__game, p = g.phys, l = g.path.laneOf(p.d); g.drops.ring.put(g.path, p.s + 110, l, 110); g.drops.ring.t += 2; });
  await shoot('ring-far');
  await page.evaluate(() => { const g = window.__game; (g.paused = false); let k = 0; while (g.drops.ring.s - g.phys.s > 24 && k++ < 600) g.fastForward(1 / 120, {}, 70); (g.paused = true); });
  await shoot('ring-near');
  await page.evaluate(() => { const g = window.__game; (g.paused = false); let k = 0; while (!g.pilot.on && k++ < 200) g.fastForward(1 / 120, {}, 70); if (!g.pilot.on) g.pilotTake(); g.drops.ring.live = false; (g.paused = true); });
  // on to the moment the next gem of the line is this near (a few tenths past it, never past the ride)
  const near = (m) => page.evaluate((m) => { const g = window.__game; (g.paused = false); let k = 0; const ahead = () => g.drops.gems.list.some((q) => q.gone < 0 && q.s - g.phys.s > m * 0.5 && q.s - g.phys.s < m); while (g.pilot.on && g.pilot.left > 1.6 && !ahead() && k++ < 480) g.fastForward(1 / 120, {}); (g.paused = true); }, m);
  await drive(1.2); await near(34); await shoot('gem-seat');
  await drive(0.6); await cam('chase'); await near(26); await shoot('gems-behind');
  await drive(1.2); await shoot('threading-behind');
  await cam('cockpit'); await shoot('wheel-half');
  await page.evaluate(() => { const g = window.__game; (g.paused = false); let k = 0; while (g.pilot.on && g.pilot.left > 0.45 && k++ < 1200) g.fastForward(1 / 120, {}); (g.paused = true); });
  await shoot('hand-over');
  await page.evaluate(() => { const g = window.__game; (g.paused = false); let k = 0; while (g.pilot.on && k++ < 400) g.fastForward(1 / 120, {}); g.fastForward(0.3, { throttle: 1 }); (g.paused = true); });
  await shoot('yours');
  writeFileSync(path.join(out, `${preset}-${size}-${hour}.json`), JSON.stringify({ shots, errors }, null, 1));
  if (errors.length) { code = 1; console.log('page errors', errors.slice(0, 5)); }
} finally { await browser.close(); }
process.exit(code);
