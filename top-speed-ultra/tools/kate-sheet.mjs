// The four views of Kate on the character stage, in the framing of owner-refs/images/cast-targets-2026-12-28/04-Kate-B-views.png.
//   npm run build, then: node tools/kate-sheet.mjs <dist/top-speed-ultra.html> <out dir> [low|high]     writes kate-front, -three-quarter, -side, -back .png
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url';
const [game, out, q = 'low'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
await ctx.addInitScript((q) => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: q, style: q === 'low' ? 'retro' : 'hd', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', time: 'day', weather: 'clear', owner: true, packTest: true, character: 'kate-morgan', pursuitMusic: 0 })); }, q);
const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 200)));
await p.goto(pathToFileURL(game).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
await p.locator('[data-tab="driver"]:visible').first().click(); await p.waitForTimeout(500);
if (!await p.evaluate(() => !!window.__castStage)) await p.locator('.mp-who').first().click();
await p.waitForFunction(() => window.__castStage?.lod === 0, null, { polling: 300 }); await p.waitForTimeout(1500);
console.log(await p.evaluate(() => window.__castStage.id));
await p.evaluate(() => { const c = document.querySelector('.cast-stage canvas'); c.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:880px;z-index:99999;background:#d1d0e1;max-width:none;max-height:none'; document.body.append(c); dispatchEvent(new Event('resize')); });
for (const [n, a] of [['front', 0], ['three-quarter', 0.6], ['card', 0.42], ['side', Math.PI / 2], ['back', Math.PI]]) { await p.evaluate((a) => { window.__castStage.hold = a; }, a); await p.waitForTimeout(900); await p.locator('body > canvas[style*="99999"]').screenshot({ path: `${out}/kate-${n}.png` }); }
await b.close();
