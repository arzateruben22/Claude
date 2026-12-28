// the live page (index.html, game.js, parts.js served over http) in a phone-sized window, by taps: node live-tour.mjs <live dir> <out dir>
import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/package.json')('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [dir, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url === '/' ? 'index.html' : path.basename(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/`, t0 = Date.now(), log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${s}`);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await ctx.newPage(); p.setDefaultTimeout(120000);
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e).slice(0, 300)); }); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('CONSOLE', m.text().slice(0, 300)); } });
const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 82 }); log(n); };
const ready = () => p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen') && window.__game.inAttract, null, { timeout: 240000, polling: 300 });
const start = async (what) => { if (what === 'free') await p.getByRole('radio', { name: /Free Drive/ }).tap(); else await p.locator('.mode-cell.pursuit > [role="radio"]').tap(); await p.getByRole('button', { name: /^Start (run|pursuit|driv(e|ing)|free drive)$/i }).tap(); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 240000, polling: 300 }); };
const st = () => p.evaluate(() => { const g = window.__game, m = document.querySelector('.corner.map')?.getBoundingClientRect(); return { mph: Math.round(Math.abs(g.phys.vx) * 2.237), road: g.path?.label, map: m ? [Math.round(m.left), Math.round(m.top), Math.round(m.width)] : null, hidden: m ? getComputedStyle(document.querySelector('.corner.map')).visibility : '', heat: g.pur?.heat, over: g.over, prompt: document.querySelector('.street-prompt')?.textContent ?? '' }; });
try {
  await p.goto(url); await ready(); await p.waitForTimeout(1500); await shot('1-home');
  await start('free'); await p.waitForTimeout(6500); await shot('2-free-drive'); log(JSON.stringify(await st()));
  const gas = await p.locator('.touch .gas, .pedal.gas, [aria-label*="GAS" i]').first().boundingBox().catch(() => null), cdp = await ctx.newCDPSession(p);
  if (gas) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2, id: 1 }] }); await p.waitForTimeout(5000); }
  await p.evaluate(() => { const g = window.__game; g.traffic.cars.length = 0; g.phys.vx = 120 / 2.237; }); await p.waitForTimeout(1500); await shot('3-120-mph'); log(JSON.stringify(await st()));
  if (gas) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.evaluate(() => { window.__game.phys.vx = 60 / 2.237; }); await p.waitForTimeout(1500); await shot('4-back-at-60'); log(JSON.stringify(await st()));
  await p.evaluate(() => window.__game.quitToMenu()); await ready(); await start('pursuit'); await p.waitForTimeout(3500); await shot('5-pursuit-heat-1'); log(JSON.stringify(await st()));
  await p.evaluate(() => { const g = window.__game; g.phys.vx = 185 / 2.237; g.traffic.cars.length = 0; g.pur.t = 58; g.pur.heat = 4; }); for (let i = 0; i < 14; i++) { await p.waitForTimeout(500); await p.evaluate(() => { const g = window.__game; if (!g.over) { g.phys.vx = 186 / 2.237; g.traffic.cars = g.traffic.cars.filter((c) => c.cop); } }); if ((await st()).heat >= 5) break; }
  await p.waitForTimeout(700); await shot('6-pursuit-heat-5'); log(JSON.stringify(await st()));
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 500)); await shot('x-failed').catch(() => {}); }
await b.close(); srv.close(); console.log(bad ? `${bad} problems` : 'no page errors'); process.exit(bad ? 1 : 0);
