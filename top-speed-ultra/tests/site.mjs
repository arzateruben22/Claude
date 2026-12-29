// The public website (npm run site, then: npm run test:site): serves dist/site/ on a local static server the way GitHub
// Pages does (404.html for a missing path) and checks, in headless Chromium:
//   the game boots from index.html at 390x844 (a phone, touch) and 1440x900; no console errors; every request stays on
//   this origin (data:/blob: allowed: the page asks no other company for anything, fonts included); the share card,
//   manifest and icons resolve; Settings' foot links the privacy and support pages and they open; the store is the
//   store that sells nothing yet and says where it will be sold (no Buy, no card form, no 4242/test-mode text); 404.html, robots.txt and .nojekyll; no
//   app-ads.txt or CNAME without the owner's id/domain.
// Shots: tests/out/site/.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SITE = path.join(ROOT, 'dist', 'site');
const OUT = path.join(ROOT, 'tests', 'out', 'site');
mkdirSync(OUT, { recursive: true });
if (!existsSync(path.join(SITE, 'index.html'))) { console.error('no dist/site/index.html: run `npm run site` first'); process.exit(1); }

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(SITE, path.normalize(p));
  if (f.startsWith(SITE) && existsSync(f) && statSync(f).isFile()) {
    res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  } else {
    res.writeHead(404, { 'content-type': TYPES.html });
    res.end(readFileSync(path.join(SITE, '404.html')));
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const results = []; let failed = 0;
const check = async (name, fn) => { try { const r = await fn(); results.push(`PASS ${name}${r ? `: ${r}` : ''}`); } catch (e) { failed++; results.push(`FAIL ${name}: ${e.message.split('\n')[0]}`); } };
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };

// a page that records console errors, page errors and every request that leaves the origin
async function open(ctx, url) {
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const log = { errors: [], offsite: [], failedReq: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.errors.push(m.text()); });
  page.on('pageerror', (e) => log.errors.push(String(e)));
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(ORIGIN) && !u.startsWith('data:') && !u.startsWith('blob:')) log.offsite.push(u); });
  page.on('requestfailed', (r) => log.failedReq.push(`${r.url().slice(0, 80)} ${r.failure()?.errorText}`));
  const resp = await page.goto(url);
  return { page, log, status: resp?.status() };
}
const bootGame = async (page) => {
  const t0 = Date.now();
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  await page.waitForTimeout(1500);
  return ((Date.now() - t0) / 1000).toFixed(1);
};
const clean = (log, what) => {
  expect(log.errors.length === 0, `${what}: console errors: ${log.errors.slice(0, 3).join(' | ')}`);
  expect(log.offsite.length === 0, `${what}: requests off this origin: ${log.offsite.slice(0, 3).join(', ')}`);
  expect(log.failedReq.length === 0, `${what}: failed requests: ${log.failedReq.slice(0, 3).join(', ')}`);
};

// ------------------------------------------------------------------------------------------- the files
await check('the site\'s files: .nojekyll, robots.txt, manifest, icons, share image; no app-ads.txt or CNAME without the owner\'s id/domain', async () => {
  for (const f of ['.nojekyll', 'robots.txt', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'og-image.jpg', '404.html', 'privacy.html', 'support.html', 'build.json']) expect(existsSync(path.join(SITE, f)), `${f} missing`);
  expect(!existsSync(path.join(SITE, 'app-ads.txt')), 'app-ads.txt shipped without a real publisher id');
  expect(!existsSync(path.join(SITE, 'CNAME')), 'CNAME shipped without a domain');
  const m = JSON.parse(readFileSync(path.join(SITE, 'manifest.webmanifest'), 'utf8'));
  expect(m.name === 'OC Ultra' && m.start_url === './' && m.icons.length === 2, JSON.stringify(m).slice(0, 120));
  const html = readFileSync(path.join(SITE, 'index.html'), 'utf8');
  expect(!/https?:\/\/[^"'\s]*(googleapis|gstatic)/.test(html), 'index.html still refers to Google Fonts');
  expect(!html.includes('data-build="owner-test"'), 'owner-test mark in index.html');
  const absUrls = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((x) => x[1]);
  return `${absUrls.length} absolute src/href in index.html${absUrls.length ? ` (${[...new Set(absUrls.map((u) => new URL(u).host))].join(', ')}: links, not loads)` : ''}`;
});

// ------------------------------------------------------------------------------------------- the game, phone
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const P = await open(phone, `${ORIGIN}/`);
let bootP = '';
await check('390x844 (phone): the game boots from index.html to the menu', async () => { expect(P.status === 200, `status ${P.status}`); bootP = await bootGame(P.page); await P.page.screenshot({ path: path.join(OUT, 'site-game-390x844.png') }); return `menu in ${bootP} s`; });
await check('390x844: the head carries the share card, manifest and icons, and each resolves', async () => {
  const r = await P.page.evaluate(async () => {
    const meta = (k) => document.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.content ?? '';
    const href = (s) => document.querySelector(s)?.href ?? '';
    const urls = [meta('og:image'), meta('twitter:image'), href('link[rel="manifest"]'), href('link[rel="apple-touch-icon"]'), href('link[rel="icon"]')].map((u) => new URL(u, location.href).href);
    const codes = await Promise.all(urls.map(async (u) => (await fetch(u)).status));
    return { title: document.title, og: meta('og:title'), tw: meta('twitter:card'), codes };
  });
  expect(r.title === 'OC Ultra' && r.og === 'OC Ultra' && r.tw === 'summary_large_image' && r.codes.every((c) => c === 200), JSON.stringify(r));
  return `title "${r.title}", ${r.codes.length} assets 200`;
});
await check('390x844: the game\'s fonts come from this site (fonts/)', async () => {
  const r = await P.page.evaluate(async () => { await Promise.all(['700 16px "Chakra Petch"', '800 16px "Big Shoulders Display"'].map((f) => document.fonts.load(f)));   // (the neon menu draws nothing in the second face at the start: asked for, it must still come from here)
    await document.fonts.ready; return ['Chakra Petch', 'Big Shoulders Display'].map((f) => document.fonts.check(`700 16px "${f}"`) || document.fonts.check(`800 16px "${f}"`)); });
  const fonts = (await P.page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.endsWith('.woff2'))));
  expect(r.every(Boolean) && fonts.length > 0, JSON.stringify({ r, fonts }));
  expect(fonts.every((u) => new URL(u).origin === new URL(P.page.url()).origin), `off-site fonts: ${fonts.join(', ')}`);
  return `${fonts.length} woff2 files from /fonts/`;
});
await check('390x844: Settings\' foot links Privacy and Support, and they open', async () => {
  await P.page.getByRole('button', { name: 'Settings', exact: true }).click();
  await P.page.waitForSelector('.set-links a');
  const links = await P.page.evaluate(() => [...document.querySelectorAll('.set-links a')].map((a) => [a.textContent, a.getAttribute('href'), a.getBoundingClientRect().height]));
  await P.page.screenshot({ path: path.join(OUT, 'site-settings-links-390x844.png') });
  expect(links.length === 2 && links[0][1] === 'privacy.html' && links[1][1] === 'support.html' && links.every((l) => l[2] >= 44), JSON.stringify(links));
  const [pop] = await Promise.all([P.page.waitForEvent('popup'), P.page.locator('.set-links a', { hasText: 'Privacy' }).click()]);
  await pop.waitForLoadState();
  const h1 = await pop.locator('h1').innerText();
  await pop.close();
  await P.page.getByRole('button', { name: 'Done', exact: true }).first().click();
  expect(h1 === 'Privacy Policy', `popup h1 "${h1}"`);
  return links.map((l) => `${l[0]} → ${l[1]}`).join(', ');
});
await check('390x844: the store sells nothing here and says where it will be sold (nothing reads as a charge)', async () => {
  const pg = P.page;
  await pg.waitForSelector('.set-links', { state: 'detached' }).catch(() => {});
  await pg.getByRole('button', { name: 'More', exact: true }).click();
  await pg.getByRole('button', { name: 'Store', exact: true }).click();
  await pg.waitForSelector('.store-panel');
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: path.join(OUT, 'site-store-390x844.png') });
  const r = await pg.evaluate(() => {
    const p = document.querySelector('.store-panel'), t = p.innerText;
    return { mode: p.querySelector('.store-mode')?.innerText.replace(/\s+/g, ' ') ?? '', buy: [...p.querySelectorAll('button')].filter((b) => /^(Buy|Join|Choose an amount|Pay)/.test(b.textContent.trim())).length,
      soon: p.querySelectorAll('.store-soon').length, test: /4242|test mode|test card|test pack|sandbox|nothing is charged/i.test(t), card: !!document.querySelector('input[autocomplete="cc-number"], input[placeholder*="4242"]') };
  });
  await pg.locator('.store-panel').getByRole('button', { name: /^Back to / }).click();
  expect(/sold in the iPhone app/i.test(r.mode) && /isn.t out yet/.test(r.mode) && r.buy === 0 && r.soon > 0 && !r.test && !r.card, JSON.stringify(r));
  return `"${r.mode}", ${r.soon} items with where they are sold, 0 Buy buttons, no card form`;
});
await check('390x844: no console errors, every request on this origin', () => { clean(P.log, 'game 390'); });
await phone.close();

// ------------------------------------------------------------------------------------------- the game, desktop
const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const D = await open(desk, `${ORIGIN}/index.html`);
await check('1440x900: the game boots from index.html to the menu', async () => { expect(D.status === 200, `status ${D.status}`); const t = await bootGame(D.page); await D.page.screenshot({ path: path.join(OUT, 'site-game-1440x900.png') }); return `menu in ${t} s`; });
await check('1440x900: Settings\' foot shows the links', async () => {
  await D.page.getByRole('button', { name: 'Settings', exact: true }).click();
  await D.page.waitForSelector('.set-links a');
  await D.page.screenshot({ path: path.join(OUT, 'site-settings-links-1440x900.png') });
  const n = await D.page.locator('.set-links a').count();
  expect(n === 2, `${n} links`);
});
await check('1440x900: no console errors, every request on this origin', () => { clean(D.log, 'game 1440'); });

// ------------------------------------------------------------------------------------------- the pages
for (const [file, h1, vp] of [['privacy.html', 'Privacy Policy', 390], ['support.html', 'Support', 390], ['privacy.html', 'Privacy Policy', 1440]]) {
  await check(`${file} at ${vp}: loads, links back to the game, nothing off-site`, async () => {
    const ctx = await browser.newContext({ viewport: vp === 390 ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const x = await open(ctx, `${ORIGIN}/${file}`);
    const r = await x.page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent, back: !!document.querySelector('nav a[href="./"]'), todo: (document.body.innerText.match(/TODO/g) ?? []).length, overflow: document.documentElement.scrollWidth > innerWidth }));
    await x.page.screenshot({ path: path.join(OUT, `site-${file.replace('.html', '')}-${vp}.png`), fullPage: vp === 390 });
    await ctx.close();
    expect(x.status === 200 && r.h1 === h1 && r.back && !r.overflow, JSON.stringify({ status: x.status, ...r }));
    clean(x.log, file);
    return `${r.todo} TODO marker(s) for the owner`;
  });
}
await check('a missing path gets 404.html (status 404) with a way back', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const x = await open(ctx, `${ORIGIN}/no-such-page`);
  const r = await x.page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent, play: document.querySelector('a')?.getAttribute('href') }));
  await x.page.screenshot({ path: path.join(OUT, 'site-404-390.png') });
  await ctx.close();
  expect(x.status === 404 && r.h1 === 'Wrong exit.' && r.play, JSON.stringify({ status: x.status, ...r }));
  // (the browser logs the page's own 404 status as a console error: that one is the point; anything else fails)
  x.log.errors.splice(x.log.errors.findIndex((e) => /status of 404/.test(e)), 1);
  clean(x.log, '404');
});

await browser.close();
server.close();
console.log(results.join('\n'));
console.log(`${results.length - failed}/${results.length} passed · shots in tests/out/site/`);
process.exit(failed ? 1 : 0);
