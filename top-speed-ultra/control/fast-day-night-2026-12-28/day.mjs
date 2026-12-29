// A whole day of the running clock, in the drive (from the seat) and on foot: a picture at every game hour, then the day
// run fast with the light read twenty times a game minute: the largest step in it, and every program made after the first frame.
//   node control/fast-day-night-2026-12-28/day.mjs <game.html> <out dir> [low|high|ultra] [lot57|stoppage|house] [drive,foot]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [file, out, q = 'low', venue = 'lot57', parts = 'drive,foot'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(400000); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript((q) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 10, quality: q, style: q === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'live', weather: 'clear', character: 'chad' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
}, q);
await page.goto(pathToFileURL(resolve(file)).href); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
const frames = (n) => page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
const strip = async (tag) => { if (process.env.NOSTRIP) return; for (let i = 0; i < 24; i++) { const h = (19 + i) % 24; await page.evaluate((h) => { const g = window.__game; g.clock.speed(0); g.clock.set(h); }, h); await frames(12); await page.screenshot({ path: `${out}/${tag}-${String(i).padStart(2, '0')}-${h}h.jpg`, type: 'jpeg', quality: 82 }); } };
// the day in steps of 1/20 of a game minute, read on each frame (`read` in the page gives the light and the programs)
const sweep = async (tag, foot) => {
  const r = await page.evaluate(async ([foot, hold]) => {
    const g = window.__game, env = () => (foot ? window.__onfoot.light() : g.env.reading()), names = () => (foot ? window.__onfoot.light().programs : g.renderer.info.programs.map((p) => p.name));
    g.clock.speed(0); g.clock.set(18.8); for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame);
    const n0 = names().length, keys = ['daylight', 'sunI', 'hemiI', 'exposure'], big = {}, made = []; let p = env(), had = n0, worst = 0, f = performance.now();
    for (let s = 0; s < 1440; s += 0.75) { if (!hold) g.clock.skip(0.75); await new Promise(requestAnimationFrame);
      const e = env(), now = performance.now(); worst = Math.max(worst, now - f); f = now;
      for (const k of keys) { const d = Math.abs(e[k] - p[k]); if (!big[k] || d > big[k][0]) big[k] = [+d.toFixed(4), +g.clock.now().hour.toFixed(2)]; }
      const lamp = Math.max(...e.sun) * e.sunI, was = Math.max(...p.sun) * p.sunI, turn = Math.hypot(...e.sunDir.map((x, i) => x - p.sunDir[i])) * Math.max(lamp, was); if (!big.turn || turn > big.turn[0]) big.turn = [+turn.toFixed(4), +g.clock.now().hour.toFixed(2)];
      p = e; const n = names().length; if (n > had) { made.push([+g.clock.now().hour.toFixed(2), n - had, names().slice(-(n - had)).join()]); } had = n; }
    return { programs: [n0, had], made, largestStep: big, slowestFrameMs: Math.round(worst) };
  }, [foot, !!process.env.HOLD]);
  console.log(tag, JSON.stringify(r));
};
if (parts.includes('drive')) {
  await page.evaluate(() => { const g = window.__game; document.querySelector('.mp-home .btn.go').click(); });
  await page.waitForFunction(() => { const g = window.__game; return !g.inAttract && !g.starting && g.phys && !document.querySelector('.loading-screen'); }); await frames(20);
  console.log('session starts at', JSON.stringify(await page.evaluate(() => [window.__game.clock.now(), window.__game.env.clockText()])));
  await strip(`drive-${q}`); await sweep(`drive ${q}`, false);
}
if (parts.includes('foot')) {
  await page.evaluate(() => { const g = window.__game; g.clock.set(18.8); g.clock.speed(1); });
  await page.evaluate((id) => void window.__game.jumpToVenue(id), venue === 'house' ? 'lot57' : venue);
  await page.waitForFunction(() => window.__game.venueState?.phase === 'foot' && window.__onfoot?.ready); await frames(40);
  console.log('on foot', JSON.stringify(await page.evaluate(() => { const g = window.__game, l = window.__onfoot.light(); return { clock: g.clock.now(), place: document.querySelector('#onfoot-host #place')?.textContent, walk: [l.alt, l.az, l.daylight, l.sunI], drive: ((e) => [e.alt, e.az, e.daylight, e.sunI])(g.env.reading()) }; })));
  await strip(`${venue}-${q}`); await sweep(`${venue} ${q}`, true);
}
console.log('errors', JSON.stringify(errors.slice(0, 5))); await browser.close();
