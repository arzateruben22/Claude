// node --experimental-strip-types --no-warnings tests/halo-off.mjs <built html, its switch off>...
// The OC Halo with its one switch off (src/ultra/rules.ts HALO), on the built page, for a wallet and an old test pick that both name it: no
// word of it and no picture of it on the race menu, every car's card, the garage's other page and every page of Rewards; the car driven
// is an ordinary one in its own body; and none of the model, its cockpit, its pictures or its driver is in the files.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, basename, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), { fresh } = await import('../src/ultra/rules.ts');
const pages = process.argv.slice(2).filter((a) => !a.startsWith('--')); assert.ok(pages.length, 'name a built page');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
try {
  for (const html of pages) {
    const dir = dirname(resolve(html)), files = [html, ...(existsSync(join(dir, 'assets')) ? readdirSync(join(dir, 'assets')).map((f) => join(dir, 'assets', f)) : [])];
    for (const f of files) { assert.ok(!/oc_halo.*\.webp/.test(basename(f)), f); const t = readFileSync(f, 'latin1'); for (const k of ['halo-frame', 'halo-pool', 'left-coach-door', 'halo-digits', 'halo-mirror', 'halo-from-seat', 'Liquid silver']) assert.ok(!t.includes(k), `${k} in ${f}`); }
    const server = createServer((q, r) => { try { r.setHeader('content-type', q.url.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(readFileSync(join(dir, decodeURIComponent(q.url.split('?')[0])))); } catch { r.statusCode = 404; r.end(); } }).listen(0); await new Promise((ok) => server.once('listening', ok));
    const page = await (await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true })).newPage(), errors = []; page.setDefaultTimeout(240000); page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((l) => { if (localStorage.getItem('oc.ultra.sandbox.v1')) return; localStorage.setItem('oc.ultra.sandbox.v1', l); localStorage.setItem('oc.try-body', 'oc_halo');
      localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', 'vela-e'], car: 'vela-e' })); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, start: 'I-405 North', density: 'light', time: 'day', weather: 'clear' })); }, JSON.stringify({ ...fresh(Date.now() - 60000), owned: ['oc_halo'], equipped: { body: 'oc_halo' } }));
    await page.goto(`http://127.0.0.1:${server.address().port}/${basename(html)}`); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
    const seen = []; const none = async (where) => { await page.waitForTimeout(500); const r = await page.evaluate(() => { const h = document.body.outerHTML.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/data:[^"')]+/g, ''); return { n: document.body.innerText.length, hit: h.match(/.{0,60}(OC Halo|oc_halo|[Aa] car that floats).{0,40}/)?.[0] ?? '' }; }); assert.ok(r.n > 80, where + ': nothing on the page'); assert.equal(r.hit, '', where); seen.push(where); };
    await none('race'); await page.locator('.nx-t [data-tab="garage"]').first().evaluate((b) => b.click()); await page.waitForSelector('.gx-card'); await none('garage');
    const cars = await page.locator('.gx-card').count(); await page.getByText('Paint & Wheels').first().click(); await none('paint and wheels');
    await page.locator('.nx-t [data-tab="rewards"]').first().evaluate((b) => b.click()); await page.waitForSelector('.ur nav');
    for (const t of ['Tonight', 'Projects', 'Cases', 'Pass', 'Wallet']) { await page.locator('.ur nav button', { hasText: t }).click(); await none('rewards ' + t); }
    await page.locator('.nx-t [data-tab="race"], .nx-t button').first().evaluate((b) => b.click());
    const drive = await page.evaluate(async () => { const g = window.__game; await g.start('free', 'I-405 North', null, { explicitStart: true }); return { car: g.driving, body: g.bodyOn(g.driving), floats: !!g.car.hover, wheels: g.car.wheels.length, name: g.carName, worn: g.car.shell ? 'shell' : '' }; });
    await none('the drive'); assert.deepEqual(drive, { car: 'vela-e', body: '', floats: false, wheels: 4, name: 'Vela E', worn: '' }); assert.deepEqual(errors, []);
    console.log(basename(dirname(dir)), basename(html), 'cards', cars, seen.join(', '), JSON.stringify(drive)); await page.context().close(); server.close();
  }
  console.log('PASS halo-off');
} finally { await browser.close(); }
