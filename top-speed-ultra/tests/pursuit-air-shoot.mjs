// Pictures of the Pursuit's air show (src/game/pursuit/show/air*.ts) from the real game: each heat's sky, the helicopters,
// the searchlight hunting and locked, the jets coming, over you and going; and what the show itself costs each frame (the
// same frame drawn with it and without it). Not a suite check: tests/pursuit-air.mjs holds the rules.
//   node tests/pursuit-air-shoot.mjs <game.html> <out dir> [--look=retro|ultra] [--time=day|night|sunset] [--size=390x844] [--at=I-405 North] [--only=h4,jet,...] [--reduced]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gpuMemInit } from './gpu-mem.mjs';
const [file, out] = process.argv.slice(2), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const look = opt('look', 'retro'), time = opt('time', 'night'), [w, h] = opt('size', '390x844').split('x').map(Number), at = opt('at', 'I-405 North'), only = opt('only', '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: process.argv.includes('--reduced') ? 'reduce' : 'no-preference' });
await ctx.addInitScript(gpuMemInit);
await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: look === 'ultra' ? 'ultra' : 'low', style: look === 'retro' ? 'retro' : 'standard', v: 6, adaptive: false, qualityChosen: true, time, weather: 'clear', density: 'light', music: 0, pursuitMusic: 0, start: 'I-405 North' });
const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
let bad = 0; page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e)); }); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('CONSOLE', m.text().slice(0, 900)); } });
await page.goto(pathToFileURL(path.resolve(file)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
const city = at.startsWith('Anaheim');
await page.evaluate(async ([at, city]) => {
  const g = window.__game; await g.start('survival', at, 'medium', { explicitStart: true }); g.skipIntro?.(); g.setPaused(true); g.floorRule = false;
  // the game stepped by hand, the shows fed the same steps
  window.__go = (secs, until) => {
    const n = Math.max(1, Math.round(secs * 30)), o = window.__o, X = g.chase;
    for (let i = 0; i < n; i++) {
      g.pur.bust = 0; g.over = false; g.fastForward(1 / 30 - 1e-6, {}, city ? 12 : 56); g.time += 1 / 30; g.traffic.render(1, g.time, g.car.root.position);
      g.car.root.position.set(g.phys.x - o.x, g.car.root.position.y, g.phys.z - o.z); const x = g.showCtx(1 / 30); x.dt = 1 / 30; g.chaseMarks.frame(X, g.view(), true, x);
      g.updateCamera(1 / 30); g.camera.updateMatrixWorld(); g.env.update(1 / 30); g.paused = false; g.airFrame(1 / 30); g.paused = true; if (until?.()) break;
    }
  };
  window.__origin = () => { window.__o = { x: g.phys.x - g.car.root.position.x, z: g.phys.z - g.car.root.position.z }; };
  window.__heat = (heat, cam) => {
    const X = g.chase; g.setCam(cam); g.camBlend = 1; X.reset({ seed: 5, heat: 1, top: X.top, mass: 1480 }); g.airShow.sky.reset(1); for (const k of Object.keys(X.rules)) X.rules[k] = k === 'light' || k === 'jets';
    X.setHeat(heat); g.pur.heat = heat; g.pur.spawnT = 999;
  };
}, [at, city]);
const frames = (n = 3) => page.evaluate((n) => new Promise((r) => { const g = window.__game, f = g.frames; const t = setInterval(() => { if (g.frames >= f + n) { clearInterval(t); r(); } }, 50); }), n);
const shot = async (name, setup, arg) => {
  if (only.length && !only.some((o) => name.startsWith(o))) return;
  await frames(1); await page.evaluate(() => window.__origin()); await page.evaluate(setup, arg); await frames(3);
  const s = await page.evaluate(() => {
    const g = window.__game, A = g.airShow, cost = () => { g.draw(performance.now(), 0); return [g.perfCalls, g.perfTris]; }, a = cost(), was = A.group.visible; A.group.visible = false; const b = cost(); A.group.visible = was; g.draw(performance.now(), 0);
    return { heat: g.chase.heat, light: g.chase.light.state, jets: A.jets.state, u: +A.jets.u.toFixed(2), air: { calls: a[0] - b[0], tris: a[1] - b[1], quads: A.stats.quads }, frame: { calls: a[0], tris: a[1] }, gpu: window.__gpuMem?.snap(1)?.total, mph: Math.round(g.phys.vx * 2.236936), over: g.over };
  });
  console.log(name, JSON.stringify(s)); await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 });
};
for (const heat of [1, 2, 3, 4, 5]) await shot(`sky-h${heat}`, (heat) => { window.__heat(heat, 'cockpit'); window.__game.chase.rules.jets = false; window.__go(9); }, heat);
await shot('h3-chase', () => { window.__heat(3, 'chase'); window.__go(8); });
await shot('h4-hunting', () => { const g = window.__game; window.__heat(4, 'cockpit'); window.__go(7); const L = g.chase.light; g.chase.rules.light = false; L.state = 'hunting'; L.d = g.phys.d + (g.city ? 1.5 : 4.5); L.ds = g.city ? 17 : 24; window.__go(1.2); });
for (const cam of ['cockpit', 'chase']) await shot(`h4-locked-${cam}`, (cam) => { window.__heat(4, cam); window.__go(12, () => { const X = window.__game.chase; return X.t > 8 && X.light.state === 'locked' && X.light.lockedS > 1; }); }, cam);
for (const cam of ['cockpit', 'chase']) for (const [pass, u] of [[0, -1.5], [0, -0.6], [0, 0.03], [1, 0.45], [1, 1.1], [1, 2]]) {
  if (cam === 'chase' && (u < -1 || u > 1.5)) continue;
  await shot(`jet-${cam}-${pass ? 'going' : 'coming'}${u}`, ([cam, pass, u]) => {
    const g = window.__game, X = g.chase; window.__heat(5, cam); window.__go(4.5); X.jets.passes = pass; g.airShow.jets.clear(pass); X.jets.next = X.t + 3.4; X.radio.quiet = 0;
    window.__go(9, () => { const J = g.airShow.jets; return J.state === (u < 0 ? 'in' : 'out') && J.u >= u; });
  }, [cam, pass, u]);
}
console.log(`errors ${bad}`); await browser.close(); process.exit(bad ? 1 : 0);
