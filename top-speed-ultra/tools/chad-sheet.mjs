// The four views of Chad on the character stage, in the framing of owner-refs/images/chad-target-2026-12-28/chad-four-views-target.png.
//   npm run build, then: node tools/chad-sheet.mjs <dist/top-speed-ultra.html> <out dir> [low|high]     writes chad-front, -three-quarter, -side, -back .png
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url';
const [game, out, q = 'low'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
await ctx.addInitScript((q) => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: q, style: q === 'low' ? 'retro' : 'hd', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', time: 'day', weather: 'clear', owner: true, packTest: true, character: 'chad', pursuitMusic: 0 })); }, q);
const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 200)));
await p.goto(pathToFileURL(game).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
await p.locator('[data-tab="driver"]:visible').first().click(); await p.waitForTimeout(500);
if (!await p.evaluate(() => !!window.__castStage)) await p.locator('.mp-who').first().click();
await p.waitForFunction(() => window.__castStage?.lod === 0, null, { polling: 300 }); await p.waitForTimeout(4500);
console.log(await p.evaluate(() => window.__castStage.id));
// (the front last: his face's fine paint comes a few rows a frame; much later he starts a gesture)
await p.evaluate(() => { const c = document.querySelector('.cast-stage canvas'); c.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:880px;z-index:99999;background:#c9ccd2;max-width:none;max-height:none'; document.body.append(c); dispatchEvent(new Event('resize')); });
for (const [n, a] of [['three-quarter', 0.7], ['side', Math.PI / 2], ['back', Math.PI], ['front', 0]]) { await p.evaluate((a) => { window.__castStage.hold = a; }, a); await p.waitForTimeout(900); await p.locator('body > canvas[style*="99999"]').screenshot({ path: `${out}/chad-${n}.png` }); }
await b.close();
