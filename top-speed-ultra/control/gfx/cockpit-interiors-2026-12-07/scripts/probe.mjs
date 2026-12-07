// probe: pose the seat view once, then apply JS tweaks and save a hood crop for each
//   node probe.mjs <html> <outDir> <look retro|ultra> <tweaks.json>   (tweaks: [{name, js}] ; js runs in page with g=window.__game)
import { createRequire } from 'node:module';
const require = createRequire('/home/user/Claude/.claude/worktrees/agent-a0d31ae2f59148683/top-speed-ultra/package.json');
const { chromium } = require('playwright');
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [html, outDir, look, tw, carArg, timeArg] = process.argv.slice(2);
const CAR = carArg || 'oc-hyper', TIME = timeArg || 'day';
mkdirSync(outDir, { recursive: true });
const tweaks = JSON.parse(readFileSync(tw, 'utf8'));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const q = look === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: 'retro' };
await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: TIME, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.resolve(html)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
await frames(4);
await page.evaluate(([id]) => {
  const g = window.__game; g.paused = false;
  g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
  const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.45, 1, 40);
  g.traffic.reseed(405); g.traffic.fill(g.view()); g.setCam('cockpit'); g.fastForward(5, {}, 40); g.paused = true;
  window.__g = g;
}, [CAR]);
await frames(10);
const out = {};
for (const t of tweaks) {
  if (t.js) out[t.name + ':js'] = await page.evaluate((js) => { try { return String(new Function('g', js)(window.__game)); } catch (e) { return 'ERR ' + e; } }, t.js);
  await frames(4);
  const shot = path.join(outDir, `${t.name}-${look}.png`);
  await page.screenshot({ path: shot, clip: t.clip ?? { x: 0, y: 300, width: 390, height: 160 } });
  out[t.name] = await page.evaluate(() => { const s = window.__game.stats; return { calls: s.calls, tris: s.tris }; });
}
console.log(JSON.stringify({ out, errors }));
await browser.close();
