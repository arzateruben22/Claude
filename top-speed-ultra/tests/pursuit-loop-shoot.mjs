// The Golden Ribbon's pictures (owner-refs/briefs/pursuit-drops-2026-12-21.md section 2): it peels up from the freeway, the climb, the
// loop from the seat and from behind, the corkscrew, the tower, the flight, the dive, the landing. A run started as a player starts it.
//   GAME_HTML=<build> node tests/pursuit-loop-shoot.mjs <out dir> [retro|ultra] [390x844|844x390] [day|night] [car] [--reduced] [--only=a,b] [--memory] [--cost] [--flash]
// --memory: no pictures: ten rides one after another from a run that is due one, and what the page holds after each: textures, geometries,
// shader programs and the heap (collected first). Its programs are counted once the warm-up is truly over, after a control drive of the
// same road with no ribbon on it, as it appears, on the ride and down again: none may be made on the way, and any other new one is named.
// --cost: no pictures: the frame's own work (the game's step and the drawing's calls) and the software renderer's time, on the road and on it.
// --flash: no pictures to look at: every thirtieth of a second of the busiest stretches, small, to count its flashes in
// Writes <out>/<preset>-<size>-<hour>-<n>-<name>.jpg and what each frame cost (draw calls and triangles with it and without) in a .json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const GAME = path.resolve(process.env.GAME_HTML ?? 'dist/top-speed-ultra.html');
const [out = 'tests/out/loop', preset = 'retro', size = '390x844', hour = 'night', car = 'rossini-gt'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const memory = process.argv.includes('--memory'), costs = process.argv.includes('--cost'), reduced = process.argv.includes('--reduced'), only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true });
const settings = { ...(preset === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: 'retro' }), qualityChosen: true, v: 6, adaptive: false, density: 'moderate', time: hour, weather: 'clear', graphicsCheck: 'done', owner: true };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--js-flags=--expose-gc', '--enable-precise-memory-info', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(([s, c]) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.ownerCar', c); }, [settings, car]);
  const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen'), null, { polling: 500 });
  await page.addStyleTag({ content: '.overlay:has(.panel.paused){display:none!important}' });
  if (memory || costs) await page.evaluate(() => { const L = window.__game.loop, begin = L.begin.bind(L); L.begin = (on, seed, still, look) => { begin(on, seed, still, look); if (on && !L.chosen) { L.chosen = true; L.ready(still, look); } }; });      // (this run is due one: made behind the loading screen as any such run's)
  await page.locator('.mode-cell.pursuit > [role="radio"]').first().evaluate((b) => b.click());
  await page.locator('.btn.primary.go').first().evaluate((b) => b.click());
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 500 });
  await page.evaluate(async () => { const g = window.__game, P = () => g.renderer.info.programs; await g.warmIdle(); // (a program by the thing drawn with it: whose mesh, whose material; a shadow's by its kind)
    window.loopName = (p) => { if (p.name) return p.name; let who = ''; g.scene.traverse((o) => { if (who || !o.material) return; for (const m of [o.material].flat()) { const u = [m, ...(o.customDepthMaterial ? [o.customDepthMaterial] : [])]; for (const q of u) if (g.renderer.properties.get(q)?.programs?.has?.(p.cacheKey) || [...(g.renderer.properties.get(q)?.programs?.values?.() ?? [])].includes(p)) { const path = []; for (let x = o; x && path.length < 4; x = x.parent) if (x.name) path.push(x.name); who = `${path.join('<') || o.type}/${m.name || m.type}`; } } }); return `${p.type ?? p.cacheKey.split(',')[0]} [${who || 'shadow or a pass of its own'}]`; };
     window.loopWarm = P().map(window.loopName); window.loopHad = new Set(P()); window.loopKeys = new Set(P().map((p) => p.cacheKey)); });      // ((again): the very same program was there before, let go of with the last thing drawn with it, and is made again)
  await page.evaluate(() => {
    const g = window.__game; g.testHold = true; if (g.mode !== 'survival') throw Error('not a Pursuit run: ' + g.mode); g.skipIntro?.(); (g.paused = true);
    let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    g.setCam('cockpit'); g.drops.quietRing = true; g.endRun = () => {};
    const m = g.findMain('I-405 North'); g.placeCar(m, 5200, 2, 75); g.apLane = 2;
    g.traffic.reseed(12); g.traffic.fill(g.view());
    Object.assign(g.pur, { t: 95, heat: 5, bust: 0, spawnT: 0, free: 99, under: 0 }); g.chase.setHeat(5); g.copTune(); g.chase.rules.waves = g.chase.rules.jets = false;
    (g.paused = false); g.fastForward(4, {}, 72); (g.paused = true);
    window.loopRoom = () => { const r = g.renderer.info; return { textures: r.memory.textures, geometries: r.memory.geometries, programs: r.programs.length, heap: 0 }; }; window.loopFresh = () => { const n = g.renderer.info.programs.filter((p) => !window.loopHad.has(p)); const out = n.map((p) => window.loopName(p) + (window.loopKeys.has(p.cacheKey) ? ' (again)' : '')); for (const p of n) { window.loopHad.add(p); window.loopKeys.add(p.cacheKey); } return out; };
    // (a drive's step and its frame's share of the picture together, for the pictures' stepped clock)
    g.shootOn = (secs, stop) => { g.paused = false; g.airShow.sky.level = 5; for (let t = 0; t < secs && !(stop && stop()); t += 1 / 60) { g.fastForward(1 / 60, {}, 72); g.loopFrame(1 / 60); g.car.update(1 / 60, 1, g.phys, false, g.time, g.path); if (g.loop.pose(1, g.car.root)) g.car.root.updateMatrixWorld(true); g.updateCamera(1 / 60); } g.paused = true; };
  });
  if (!memory && !costs) await page.evaluate(() => { if (!window.__game.loopNow(520)) throw Error('no room for it'); });
  if (costs) {
    // the same frames as the game makes, one after another, by hand: its step (a 60th of a second), the drawing's calls, and the pixels
    const N = preset === 'ultra' ? 10 : 24, rows = [];
    const take = async (name) => { rows.push(await page.evaluate(([name, N]) => { const g = window.__game, gl = g.renderer.getContext(), px = new Uint8Array(4), S = [], D = [], W = [], mid = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2), top = (a) => +a[Math.floor(a.length * 0.95)].toFixed(2); let calls = 0, tris = 0;
      const end = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); g.draw(performance.now(), 1 / 60); end();
      for (let i = 0; i < N; i++) { const a = performance.now(); g.shootOn(1 / 60 - 1e-6); const b = performance.now(); g.draw(b, 1 / 60); const c = performance.now(); end(); const d = performance.now(); S.push(b - a); D.push(c - b); W.push(d - a); calls = Math.max(calls, g.perfCalls); tris = Math.max(tris, g.perfTris); }
      return { name, step: mid(S), stepTop: top(S), calls_ms: mid(D), drawTop: top(D), whole: mid(W), wholeTop: top(W), calls, tris }; }, [name, N])); console.log(JSON.stringify(rows.at(-1))); };
    const on = (f, a) => page.evaluate(f, a), to = (k, x) => on(([k, x]) => { const g = window.__game, L = g.loop; g.shootOn(60, () => L.riding && L.l >= L.laid.where(k, x) || L.mode === 'gone'); }, [k, x]);
    for (const view of ['cockpit', 'chase']) {
      await on((v) => { const g = window.__game; g.paused = false; g.loop.off(); g.setCam(v); g.camBlend = 1; g.placeCar(g.findMain('I-405 North'), 5200, 2, 75); g.apLane = 2; g.traffic.cars.length = 0; g.fastForward(1, {}, 72); g.paused = true; g.stream(9); }, view);
      await take(view + ' road, no ribbon'); await on(() => { const g = window.__game; g.shootOn(1); g.stream(9); }); await take(view + ' road, no ribbon, on');
      await on(() => { if (!window.__game.loopNow(520)) throw Error('no room'); }); await take(view + ' it unrolls'); await on(() => window.__game.shootOn(20, () => window.__game.loop.laid.s0 - window.__game.phys.s < 120)); await take(view + ' at its foot');
      for (const [k, x] of [['climb', 0.3], ['loop', 0.4], ['cork', 0.4], ['spiral', 0.4], ['gap', 0.3], ['dive', 0.5], ['dive', 0.95]]) { await to(k, x); await take(`${view} ${k} ${x}`); }
      await on(() => { const g = window.__game; g.shootOn(60, () => !g.loop.riding); }); await take(view + ' down'); await on(() => window.__game.shootOn(4)); await take(view + ' after, no ribbon');
    }
    writeFileSync(path.join(out, `${preset}-cost.json`), JSON.stringify({ rows, errors }, null, 1)); await browser.close(); process.exit(errors.length ? 1 : 0);
  }
  const shots = [];
  if (memory) {
    const frames = (n) => page.evaluate((n) => { window.loopF = window.__game.frames + n; }, n).then(() => page.waitForFunction(() => window.__game.frames >= window.loopF, null, { polling: 100 }));
    const rows = [], came = { warm: await page.evaluate(() => window.loopWarm) };
    // the control: the same road, the police on you, from every view, with no ribbon
    // (twice over, so a program the road lets go of with its last piece and makes again with the next is seen doing it here too)
    came.control = [];
    for (const round of [0, 1]) {
      if (round) await page.evaluate(() => { const g = window.__game; g.paused = false; g.placeCar(g.findMain('I-405 North'), 5200, 2, 75); g.apLane = 2; g.fastForward(1, {}, 72); g.paused = true; });
      for (let i = 0; i < 24; i++) { await page.evaluate((i) => { const g = window.__game; g.paused = false; g.setCam(i % 6 === 3 ? 'chase' : 'cockpit'); g.shootOn(2.5); }, i); await frames(2); came.control.push(...await page.evaluate(() => window.loopFresh())); }
    }
    const before = await page.evaluate(() => window.loopRoom());
    await page.evaluate(() => { const g = window.__game; g.paused = false; g.setCam('cockpit'); g.placeCar(g.findMain('I-405 North'), 5200, 2, 75); g.apLane = 2; g.traffic.cars.length = 0; g.fastForward(1, {}, 72); g.paused = true; if (!g.loopNow(520)) throw Error('no room for it'); g.shootOn(1.3); }); await frames(2);
    came.appears = await page.evaluate(() => window.loopFresh());
    for (let i = 0; i < 10; i++) {
      await page.evaluate(() => { window.__game.shootOn(60, () => window.__game.loop.riding); }); await frames(2);
      for (const [k, x] of [['loop', 0.5], ['join', 0.5], ['gap', 0.5]]) { await page.evaluate(([k, x]) => { const g = window.__game, L = g.loop; g.shootOn(60, () => L.riding && L.l >= L.laid.where(k, x) || L.mode === 'gone'); }, [k, x]); await frames(2); }
      await page.evaluate(() => { const g = window.__game; g.shootOn(60, () => !g.loop.riding); g.shootOn(1.5); }); await frames(3);
      const end = await page.evaluate(() => window.__game.loop.log.at(-1).end); if (!i) { came.ride = await page.evaluate(() => window.loopFresh()); came.on = await page.evaluate(() => window.loopRoom()); }
      // the next run: back to the same place on the road, everything of the ribbon let go and made again
      await page.evaluate(() => { const g = window.__game, L = g.loop; g.paused = false; g.loop.off(); L.look.dispose(); L.look = null; L.laid = null; L.shapes[0] = L.shapes[1] = null; g.placeCar(g.findMain('I-405 North'), 5200, 2, 75); g.apLane = 2; g.traffic.cars.length = 0; g.fastForward(1, {}, 72); g.stream(4); g.paused = true; });
      await page.waitForFunction(() => { const g = window.__game; g.stream(1); return g.roads.pending(g.phys.x, g.phys.z) === 0; }, null, { polling: 200 }); await frames(3);
      rows.push({ end, fresh: await page.evaluate(() => window.loopFresh().filter((n) => !n.startsWith('loop-'))), ...await page.evaluate(() => { window.gc(); window.gc(); return { ...window.loopRoom(), heap: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) }; }) }); console.log(i + 1, JSON.stringify(rows.at(-1)));
      if (i < 9) await page.evaluate(() => { if (!window.__game.loopNow(520)) throw Error('no room'); });
    }
    const mine = came.warm.filter((n) => n.startsWith('loop-')).sort(), late = [...came.control, ...came.appears, ...came.ride].filter((n) => n.startsWith('loop-'));
    console.log(`programs: ${came.warm.length} when the warm-up was over (the ribbon's: ${mine.join(', ') || 'NONE'}); new on the control drive without it ${came.control.length}: ${came.control.join(', ') || 'none'}; as it appears: ${came.appears.join(', ') || 'none'}; on the ride and down: ${came.ride.join(', ') || 'none'}`);
    const a = rows[2], b = rows[9], ok = rows.every((r) => r.end === 'landed') && b.textures <= a.textures + 2 && b.geometries <= a.geometries + 8 && (b.programs === a.programs || rows.slice(3).every((q) => q.fresh.every((n) => n.endsWith('(again)')))) && b.heap - a.heap < 6 && mine.length === 4 && !late.length && !errors.length;
    writeFileSync(path.join(out, `${preset}-memory.json`), JSON.stringify({ before, came, rows, errors, ok }, null, 1)); console.log(ok ? 'memory: flat' : 'memory: NOT flat', errors.slice(0, 3)); await browser.close(); process.exit(ok ? 0 : 1);
  }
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
  const flash = process.argv.includes('--flash');
  const cam = (c) => page.evaluate((c) => { const g = window.__game; (g.paused = false); g.setCam(c); g.camBlend = 1; (g.paused = true); for (let i = 0; i < 90; i++) g.updateCamera(1 / 30); }, c);
  const road = (m) => page.evaluate((m) => { const g = window.__game; g.shootOn(20, () => g.loop.laid.s0 - g.phys.s < m || g.loop.riding); }, m);
  const to = (k, x) => page.evaluate(([k, x]) => { const g = window.__game, L = g.loop; g.shootOn(60, () => L.riding && L.l >= L.laid.where(k, x) || L.mode === 'gone'); }, [k, x]);
  const after = (s) => page.evaluate((s) => { const g = window.__game; g.shootOn(60, () => !g.loop.riding); g.shootOn(s); }, s);
  const both = async (name) => { await cam('chase'); await shoot(name + '-behind'); await cam('cockpit'); await shoot(name + '-seat'); };
  if (flash) {
    for (const view of ['cockpit', 'chase']) {
      if (view === 'chase') await page.evaluate(() => { const g = window.__game; g.shootOn(60, () => !g.loop.riding); g.paused = false; g.loop.off(); g.placeCar(g.findMain('I-405 North'), 5200, 2, 75); g.apLane = 2; g.traffic.cars.length = 0; g.fastForward(1, {}, 72); g.paused = true; if (!g.loopNow(520)) throw Error('no room'); });
      await cam(view); let n = 0;
      for (const [k, x] of [['climb', 0.2], ['loop', 0], ['cork', 0.2], ['spiral', 0.15], ['kick', 0.2]]) {
        await page.evaluate(([k, x]) => { const g = window.__game, L = g.loop; g.shootOn(60, () => L.riding && L.l >= L.laid.where(k, x)); }, [k, x]);
        for (let i = 0; i < 45; i++) {
          const f = await page.evaluate(() => { const g = window.__game; g.shootOn(1 / 30 - 1e-6); g.paused = false; g.updateCamera(1 / 30); g.paused = true; return g.frames; });
          await page.waitForFunction((f) => window.__game.frames >= f + 1, f, { polling: 20 });
          await page.screenshot({ path: path.join(out, `flash-${view}-${k}-${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 80 });
        }
      }
    }
    await browser.close(); process.exit(errors.length ? 1 : 0);
  }
  await page.evaluate(() => window.__game.shootOn(1.3)); await both('peel');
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
  await page.evaluate(() => window.__game.shootOn(5)); await both('chase-again');
  writeFileSync(path.join(out, `${preset}${reduced ? '-reduced' : ''}-${size}-${hour}.json`), JSON.stringify({ shots, errors }, null, 1));
  if (errors.length) { code = 1; console.log('page errors', errors.slice(0, 5)); }
} finally { await browser.close(); }
process.exit(code);
