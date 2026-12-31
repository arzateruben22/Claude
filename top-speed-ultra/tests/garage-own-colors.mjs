// A wrap shows on the car you drive; every other car in the Garage stands in its own colour (owner, 2026-12-30: "when we have our color selected
// for the car we're driving, display the [default] color on the rest that aren't being used").   node tests/garage-own-colors.mjs <page> [shots dir]
import { chromium } from 'playwright'; import { readFileSync, mkdirSync } from 'node:fs';
const [page, shots] = process.argv.slice(2), html = readFileSync(page, 'utf8').replace('<div id="root"></div>', '<div id="root" data-build="owner-test"></div>'), b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
// (the owner's own copy, which lends every wrap)
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); let bad = 0, n = 0; const errs = [];
await ctx.route('http://localhost/**', (r) => (r.request().url().endsWith('index.html') ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort()));
await ctx.addInitScript(() => { if (localStorage.getItem('tsu.settings')) return; localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.ownerCar', 'rossini-gt'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, owner: true })); });
const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => errs.push(String(e)));
const ok = (c, t, d = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${t}: ${d}`); };
await p.goto('http://localhost/index.html#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
const list = await p.evaluate(() => { const g = window.__game; g.chooseOwnerCar('rossini-gt'); g.applyCarChoice(); return { owner: g.ownerMode, car: g.carId }; }); console.log(JSON.stringify(list));
await p.locator('[data-tab="garage"]:visible').first().click(); await p.waitForSelector('.car-track'); await p.waitForTimeout(800);
// the middle of a card's picture: its strongest hue
const hue = async (id) => { const buf = await p.locator(`[data-tab-car="${id}"]`).screenshot(); return p.evaluate(async (s) => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, gr = 0, bl = 0, k = 0;
  for (let y = c.height * .3 | 0; y < c.height * .72; y++) for (let x = c.width * .15 | 0; x < c.width * .85; x++) { const o = (y * c.width + x) * 4, m = Math.max(d[o], d[o + 1], d[o + 2]), q = Math.min(d[o], d[o + 1], d[o + 2]); if (m > 60 && m - q > 40) { r += d[o]; gr += d[o + 1]; bl += d[o + 2]; k++; } } return k ? [r / k, gr / k, bl / k].map(Math.round) : [0, 0, 0]; }, `data:image/png;base64,${buf.toString('base64')}`); };
const cars = ['rossini-gt', 'rossini-brio', 'rossini-corsa'];
const all = async () => Object.fromEntries(await (async () => { const o = []; for (const c of cars) o.push([c, await hue(c)]); return o; })());
const tone = (a) => a.map((v) => v * 100 / Math.max(1, ...a)), far = (a, c) => Math.hypot(...tone(a).map((v, i) => v - tone(c)[i])), before = await all(); console.log('plain ', JSON.stringify(before));
// put on the way a player does: the car's Paint page, a wrap's chip
await p.locator('[data-tab-car="rossini-gt"]').click(); await p.waitForTimeout(1200);
await p.locator('.gx-card.centred button', { hasText: 'Paint' }).first().click(); await p.waitForSelector('.gx-tray');
const chips = await p.evaluate(() => [...document.querySelectorAll('.gx-tray [data-colour]')].map((e) => e.dataset.colour)), wrap = 'archive_afterlight'   /* a green: no car's own */; console.log(chips.join(' '));
await p.locator(`.gx-tray [data-colour="${wrap}"]`).click(); await p.waitForTimeout(1500); if (shots) { mkdirSync(shots, { recursive: true }); await p.screenshot({ path: `${shots}/paint.png` }); }
const got = await p.evaluate((w) => document.querySelector('.style-stage')?.dataset.colour === w && document.querySelector('.style-stage').dataset.worn === '1', wrap); console.log('wrap', wrap, got);
await p.locator('button', { hasText: /^Cars$/ }).first().click(); await p.waitForSelector('.car-track'); await p.waitForTimeout(9000);
const after = await all(); console.log('worn  ', JSON.stringify(after)); if (shots) await p.screenshot({ path: `${shots}/driven.png` });
ok(got === true, 'the wrap went on', String(got)); ok(far(before['rossini-gt'], after['rossini-gt']) > 25, 'the car you drive wears it', far(before['rossini-gt'], after['rossini-gt']).toFixed(1));
for (const c of cars.slice(1)) ok(far(before[c], after[c]) < 15, `${c} keeps its own colour`, far(before[c], after[c]).toFixed(1));
await p.locator('[data-tab-car="rossini-brio"]').click(); await p.waitForTimeout(2500); if (shots) await p.screenshot({ path: `${shots}/other.png` });
await p.locator('.gx-card.centred button', { hasText: 'Drive' }).first().click(); await p.waitForTimeout(9000); await p.locator('[data-tab="garage"]:visible').first().click().catch(() => {}); await p.waitForTimeout(2000);
const swap = await all(); console.log('swapped', JSON.stringify(swap)); if (shots) await p.screenshot({ path: `${shots}/swapped.png` });
ok(far(before['rossini-brio'], swap['rossini-brio']) > 25, 'drive another: it wears it now', far(before['rossini-brio'], swap['rossini-brio']).toFixed(1)); ok(far(before['rossini-gt'], swap['rossini-gt']) < 20, 'and the first is in its own colour again', far(before['rossini-gt'], swap['rossini-gt']).toFixed(1));
ok(!errs.length, 'no page errors', errs[0] ?? ''); console.log(`${n - bad}/${n} passed`); await b.close(); process.exit(bad ? 1 : 0);
