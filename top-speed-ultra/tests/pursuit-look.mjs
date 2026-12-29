// Pictures of a real Pursuit, HUD and all: the run is started from the menu, the "strong" bot of tests/max-heat-bots.mjs
// drives, every rule is on, and the picture is taken at the busiest moment it meets at each heat (units in view, the
// helicopters, the searchlight, the jets, a strip or a row ahead). The bot cannot be caught and is set going again after a
// crash: this is for looking, tests/max-heat-runs.mjs is for the rules. Not a suite check.
//   node tests/pursuit-look.mjs <game.html> <out dir> [--look=retro|ultra] [--time=day|night|sunset] [--size=390x844] [--dpr=1]
//     [--weather=clear|rain|fog] [--rung=0] [--name=prefix-] [--at=I-405 North] [--shots=1:chase,3:cockpit,5:chase:jets] [--secs=30] [--seed=3] [--reduced] [--perf=20] [--eval=<js>]
// a shot is heat:camera[:what it waits for]; what: units (default), jets, light, strip, row, can, burn, heli, flat,
// convoy, wait, pair, park, over, mouth (the units that are only seen: show/convoy.ts), wreck, rear (looking back),
// ring (the Autopilot's, ahead), pilot (it drives, a gem just ahead), lined (the same over a strip or past a row), hand (it gives the car back),
// truck (a lorry in the next lane, its flank beside your nose), boom (the jets 0.4 to 0.65 s after it), bumper (a unit right behind you), back (looking back while a nitro burns). The bot steers round
// strips and wrecks, so for flat, burn and wreck the script makes the hit itself
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gpuMemInit } from './gpu-mem.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [file, out] = process.argv.slice(2), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const look = opt('look', 'retro'), time = opt('time', 'night'), [w, h] = opt('size', '390x844').split('x').map(Number), at = opt('at', 'I-405 North'), city = at.startsWith('Anaheim');
const shots = opt('shots', '1:chase,2:chase,3:chase,4:chase,5:chase').split(',').map((s) => { const [heat, cam, what = 'units'] = s.split(':'); return { heat: +heat, cam, what }; });
mkdirSync(out, { recursive: true });
const empty = Object.fromEntries(['webp', 'png', 'jpg', 'css', 'mp3', 'm4a', 'svg'].map((k) => ['.' + k, 'empty']));
const lib = await build({ stdin: { resolveDir: root, loader: 'ts', contents: `import { Bot } from './tests/max-heat-bots.mjs'; import { StreetBot } from './tests/max-heat-street.mjs'; import * as S from './src/game/pursuit/Strips'; import * as T from './src/game/pursuit/table'; import * as C from './src/game/pursuit/Cans';
  import { FLOOR_MPH } from './src/game/Game'; (window as any).__bots = { Bot, StreetBot, M: { ...S, ...T, ...C, FLOOR_MPH } };` },
  bundle: true, format: 'iife', platform: 'browser', banner: { js: 'var process={argv:[],env:{},on(){}};' }, write: false, logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"', 'process.env.HEAT_FILE': '""' }, loader: empty, external: ['node:*', 'esbuild'],
  plugins: [{ name: 'q', setup(b) {
    b.onLoad({ filter: /max-heat-street\.mjs$/ }, ({ path: f }) => ({ contents: readFileSync(f, 'utf8').split('\nif (process.argv[1] ===')[0], loader: 'js' }));   // (the driver only, not its command line)
    b.onResolve({ filter: /^(node:.*|esbuild|playwright)$|\?(raw|url|inline)$/ }, (a) => ({ path: a.path, namespace: 'q' }));
    b.onLoad({ filter: /.*/, namespace: 'q' }, () => ({ contents: 'export default ""; export const mkdirSync=0,writeFileSync=0,readFileSync=0,rmSync=0,existsSync=0,readFile=0,dirname=()=>"",join=()=>"",resolve=()=>"",fileURLToPath=()=>"",pathToFileURL=()=>({href:""}),build=0,fork=0,chromium=0;', loader: 'js' }));
    b.onResolve({ filter: /max-heat-sim\.mjs$/ }, () => ({ path: 'sim', namespace: 'sim' })); b.onLoad({ filter: /.*/, namespace: 'sim' }, () => ({ contents: 'export const DT=1/120,MPH=2.236936,bundle=0,load=0,makeGame=0,startStreet=0,step=0,startRun=0;', loader: 'js' }));
  } }] });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: +opt('dpr', 1), reducedMotion: process.argv.includes('--reduced') ? 'reduce' : 'no-preference' });
await ctx.addInitScript(gpuMemInit);
await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: look === 'ultra' ? 'ultra' : 'low', style: look === 'retro' ? 'retro' : 'standard', v: 6, adaptive: false, qualityChosen: true, time, weather: opt('weather', 'clear'), density: 'light', music: 0, pursuitMusic: 0, start: at });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
let bad = 0; page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e)); }); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('CONSOLE', m.text().slice(0, 600)); } });
await page.goto(pathToFileURL(path.resolve(file)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
await page.addScriptTag({ content: lib.outputFiles[0].text });
await page.locator('.mode-cell.pursuit > [role="radio"]').click();
await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 300 });
if (city) await page.evaluate((at) => window.__game.start('survival', at, 'medium', { explicitStart: true }), at);      // (a street challenge is its own start)
if (city) await page.waitForFunction(() => window.__game.city && !document.querySelector('.loadbar'), null, { polling: 300 });
await page.evaluate(([city, seed, rung]) => {
  const g = window.__game; g.skipIntro?.();
  cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; let off = true;
  window.requestAnimationFrame = (f) => (off && f === g.frame ? 0 : raf(f));
  g.endRun = () => { g.over = false; g.pur.bust = 0; };
  let bot = null; const sim = g.simulate;
  g.simulate = function (dt) { if (bot && !g.pilot.on) bot.steer(g.input.c);      /* (the Autopilot has written its own by now) */ g.input.c.lookBack = !!window.__rear; g.pur.bust = Math.min(g.pur.bust, 0.6); sim.call(g, dt); if (!city && g.phys.vx < 24 && g.chase.t > 1) g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(1), 58); };
  const draw = g.draw; let now = performance.now();
  window.__one = (real) => { g.draw = real ? draw : () => {}; now += 1000 / 30; g.last = now - 1000 / 30; g.frame(now); };
  window.__begin = (heat, cam) => {
    const X = g.chase; g.setCam(cam); g.camBlend = 1; X.reset({ seed: seed + heat, heat: 1, top: X.top, mass: 1480 }); g.traffic.fill?.(g.view());
    X.setHeat(heat); g.pur.heat = heat; g.over = false; bot = city ? new window.__bots.StreetBot(g, 'average', seed + heat) : new window.__bots.Bot(window.__bots.M, g, 'strong', seed + heat); if (!city) g.phys.vx = Math.max(g.phys.vx, 52);
  };
  if (rung) g.applyGov(rung);
  const v = g.camera.position.clone();
  // how much there is to see from here
  window.__busy = (what) => {
    const X = g.chase, A = g.airShow, on = (x, y, z) => { v.set(x, y, z).project(g.camera); return v.z < 1 && Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9; };
    const ox = g.phys.x - g.car.root.position.x, oz = g.phys.z - g.car.root.position.z; let n = 0;
    for (const c of g.traffic.cars) if (c.cop || c.order) { const d = Math.hypot(c.x - g.phys.x, c.z - g.phys.z); if (d < 90 && on(c.x - ox, g.car.root.position.y + 1, c.z - oz)) n += Math.min(1, 16 / d); }
    const s = X.strips.next(g.view()), ds = s ? s.s - g.phys.s : 999;
    const heatNow = X.heat, seen = (kind, a, b) => g.chaseMarks.ground.convoy.list.filter((c) => c.on && c.kind === kind && c.u > a && c.u < b && (kind === 'back' || on(c.x - ox, c.y + 1 - (g.city ? 0 : 0), c.z - oz))).length;
    const has = { truck: X.t > 7.6, units: n > 0.5, jets: A.jets.state === 'in' ? A.jets.u > -0.7 : A.jets.state === 'out' && A.jets.u < 0.8, light: X.light.state === 'locked' && X.light.lockedS > 0.6, strip: ds > 25 && ds < 95, row: !!X.squad.next && X.squad.next.eta < 2.6 && X.squad.next.eta > 1, can: X.cans.list.some((c) => c.live && c.s - g.phys.s > 20 && c.s - g.phys.s < 60), burn: X.burn.left > 1 && X.burn.left < 2.4, heli: true, flat: X.tyres.flat > 2 && X.tyres.flat < 3.4,
      convoy: seen('run', 25, 130) >= Math.min(5, heatNow - 1), park: seen('park', 18, 60) > 0, over: seen('over', 40, 170) > 0, mouth: seen('mouth', 14, heatNow < 3 ? 34 : 48) > 0, wreck: g.traffic.cars.some((c) => c.stopT > 0 && c.path === g.path && c.s - g.phys.s > 12 && c.s - g.phys.s < 30 && Math.abs(c.d - g.phys.d) < 6 && c.stopT < 7.6 && on(c.x - ox, g.car.root.position.y + 1, c.z - oz)), rear: seen('back', -90, -20) >= 3,
      back: X.burn.left > 1 && X.burn.left < 2.4, wait: g.chaseMarks.ground.convoy.list.some((c) => c.on && c.kind === 'wait' && c.lit === 1 && Math.abs(c.u - c.near) < 2) && seen('wait', 6, 60) > 0, pair: g.chaseMarks.ground.convoy.list.some((c) => c.on && c.kind === 'run' && Math.abs(c.u - c.near) < 2) && seen('run', 6, 75) >= 2, boom: A.jets.state === 'out' && A.jets.u > 0.38 && A.jets.u < 0.62,
      bumper: g.traffic.cars.some((c) => { if (!c.cop) return false; const b = (g.phys.x - c.x) * Math.sin(g.phys.psi) + (g.phys.z - c.z) * Math.cos(g.phys.psi); return b > 4 && b < 11 && Math.hypot(c.x - g.phys.x, c.z - g.phys.z) - b < 0.4; }) && g.chaseMarks.ground.room > 0.9 };
    const gem = g.drops.gems.list.some((q) => q.gone < 0 && q.s - g.phys.s > 12 && q.s - g.phys.s < 45), D = g.pilot.on;
    Object.assign(has, { ring: g.drops.ring.live && g.drops.ring.s - g.phys.s > 25 && g.drops.ring.s - g.phys.s < 60, pilot: D && g.pilot.t > 2.4 && gem, lined: D && (has.strip || has.row || g.pilot.hazards.some((h) => h.s - g.phys.s > 25 && h.s - g.phys.s < 95)), hand: g.pilot.handing > 0.4 });
    return { n, ok: has[what], score: (['truck', 'ring', 'pilot', 'lined', 'hand', 'flat', 'convoy', 'park', 'over', 'mouth', 'wreck', 'rear', 'burn', 'strip', 'wait', 'pair', 'boom', 'bumper', 'back'].includes(what) ? 3 : 0) + n + (has.light ? 0.5 : 0) + (has.strip ? 0.4 : 0) + (has.jets ? 0.5 : 0) + (has.row ? 0.6 : 0) };
  };
}, [city, +opt('seed', 3), +opt('rung', 0)]);
if (opt('eval', '')) await page.evaluate((js) => new Function('g', js)(window.__game), opt('eval', ''));   // --eval=<js>: run once with the game as g before the shots (a sun height forced for a dusk, a paint)
for (const s of shots) {
  const t0 = Date.now();
  await page.evaluate(([heat, cam]) => { window.__rear = false; window.__one(true); window.__begin(heat, cam); }, [s.heat, s.cam]);
  let r; for (let i = 0; i < 40; i++) {      // (in pieces, so that the page's own timers and React run)
    r = await page.evaluate(([heat, what, secs, need, i]) => {
      const g = window.__game, X = g.chase; let m = null;
      for (let k = 0; k < 45; k++) {
        window.__one(false); if (X.bar.bar > heat + 0.6) X.bar.bar = heat + 0.6; if (X.heat !== heat) { X.setHeat(heat); g.pur.heat = heat; }
        if ((what === 'jets' || what === 'boom') && X.jets.called === false && X.t > 8 && X.jets.next > X.t + 4.5) X.jets.next = X.t + 3.6;
        if (what === 'bumper' && X.t > 7) { const c = g.traffic.cars.find((c) => c.cop && c.cls < 2 && c.path === g.path); if (c) { c.s = g.phys.s - 6.6; c.ps = c.s; c.d = c.pd = g.phys.d; c.v = g.phys.vx; } }      // (as close as they come)
        if ((what === 'burn' || what === 'back') && X.t > 9 && X.burn.left <= 0) X.burn.fire();
        if (what === 'flat' && X.t > 9 && X.tyres.flat <= 0) X.tyres.hit();
        if (['pilot', 'lined', 'hand'].includes(what) && X.t > 9 && !g.pilot.on && g.drops.mercy <= 0) { g.pilotTake(); if (what === 'lined') { X.squad.air = X.squad.wait = 0; } }
        if (what === 'ring' && X.t > 9 && !g.drops.ring.live) { const l = g.path.laneOf(g.phys.d); g.drops.ring.put(g.path, g.phys.s + 200, l, 200); }
        if (what === 'wreck' && X.t > 8 && !g.traffic.cars.some((c) => c.stopT > 0)) for (const c of g.traffic.cars) if (c.path === g.path && c.s - g.phys.s > 90 && c.s - g.phys.s < 220 && Math.abs(c.d - g.phys.d) > 2.5 && Math.abs(c.d - g.phys.d) < 5.5) { c.stopT = 9; c.v = Math.min(c.v, 14); break; }
        if (what === 'truck' && X.t > 7) {
          const l = g.path.laneOf(g.phys.d), t = l + 1 < g.path.lanes ? l + 1 : l - 1; let c = window.__lorry; if (!c || !g.traffic.cars.includes(c)) c = window.__lorry = g.traffic.cars.find((c) => !c.cop && c.path === g.path && c.s > g.phys.s) ?? g.traffic.cars[0];
          c.cls = 6; c.s = g.phys.s + 13; c.ps = c.s; c.d = c.pd = g.path.laneCenter(t); c.lane = c.from = c.to = t; c.t = -1; c.v = g.phys.vx; c.color.set(0xf4f4f2); }
        if (what === 'rear' || what === 'back') window.__rear = true;
        m = window.__busy(what); if (X.t > 7 && m.ok && m.score > 2.4 * (1 - X.t / secs)) return { stop: true, ...m, t: X.t };
      }
      return { stop: X.t > secs, ...m, t: X.t };
    }, [s.heat, s.what, +opt('secs', 40), 0, i]);
    await page.waitForTimeout(10); if (r.stop) break;
  }
  const c = await page.evaluate(async () => {
    const g = window.__game; g.hudT = 0; window.__one(true); await new Promise((r) => setTimeout(r, 120)); window.__one(true); const A = g.airShow, a = [g.perfCalls, g.perfTris];
    return { heat: g.chase.heat, light: g.chase.light.state, jets: A.jets.state, ju: +A.jets.u.toFixed(2), calls: a[0], tris: a[1], gpu: window.__gpuMem?.snap(1)?.total, mph: Math.round(g.phys.vx * 2.237), pilot: g.pilot.on ? `${g.pilot.t.toFixed(1)} s, lane ${g.path.laneOf(g.phys.d) + 1}, ahead ${g.traffic.cars.filter((c) => c.path === g.path && c.s > g.phys.s && Math.abs(c.d - g.phys.d) < 2.2).map((c) => `${Math.round(c.s - g.phys.s)} m @${Math.round(c.v * 2.237)}`).slice(0, 3)}, blind ${g.pilot.seen.blind}` : undefined, units: g.traffic.cops.length, ground: g.chaseMarks.ground.stats, seen: g.chaseMarks.ground.convoy.list.filter((c) => c.on).map((c) => c.kind[0] + Math.round(c.u)).join(' ') };
  });
  await page.screenshot({ path: `${out}/${opt('name', '')}h${s.heat}-${s.cam}-${s.what}.jpg`, type: 'jpeg', quality: 90 });
  console.log(`h${s.heat} ${s.cam} ${s.what}: ${r.ok ? 'met' : 'NOT MET'} at ${r.t.toFixed(1)} s, seen ${r.n.toFixed(2)}`, JSON.stringify(c), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
// --perf=20: after the shots, that many seconds of the chase at Heat 3 from the chase camera, every frame drawn and timed (30 a second
// of the game's clock; software rendering: the figures compare only with another run of this script on the same machine)
if (+opt('perf', 0)) {
  await page.evaluate(() => { window.__rear = false; window.__one(true); window.__begin(3, 'chase'); });
  const ms = []; for (let left = +opt('perf', 0) * 30; left > 0; left -= 30) ms.push(...await page.evaluate((n) => { const g = window.__game, gl = g.renderer.getContext(), X = g.chase, out = [], px = new Uint8Array(4);
    for (let i = 0; i < n; i++) { if (X.heat !== 3) { X.setHeat(3); g.pur.heat = 3; } const a = performance.now(); window.__one(true); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); out.push(performance.now() - a);   /* (a pixel read back: finish() alone returned before the frame was drawn) */ } return out; }, Math.min(30, left)));
  const srt = [...ms].sort((a, b) => a - b), r = await page.evaluate(() => ({ calls: window.__game.perfCalls, tris: window.__game.perfTris, programs: window.__game.renderer.info.programs.length }));
  console.log(`perf ${ms.length} frames: mean ${(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(2)} ms, median ${srt[ms.length >> 1].toFixed(2)} ms, p95 ${srt[Math.floor(ms.length * 0.95)].toFixed(2)} ms`, JSON.stringify(r));
}
console.log(`errors ${bad}`); await browser.close(); process.exit(bad ? 1 : 0);
