import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright'); const dir = process.argv[2];
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', m4a: 'audio/mp4', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[f.split('.').pop()] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }); r.end(b); }); }).listen(0);
const b = await chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); const bad = [];
p.on('pageerror', e => bad.push(String(e).slice(0, 160))); p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => (document.querySelector('.overlay.menu') && !document.querySelector('.loadbar')) || (window.__onfoot?.frames ?? 0) > 2, null, { timeout: 200000, polling: 300 });
const room = await p.evaluate(() => (window.__onfoot?.frames ?? 0) > 2);
// the menu's film: it plays once the menu is up (a page without a film folder: said, and the still stays)
const asked = []; p.on('request', (r) => { if (/\/film\//.test(r.url())) asked.push(r.url().split('/').pop()); });
let film = 'no film folder';
if (!room && fs.existsSync(path.join(dir, 'film'))) { const early = await p.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/film\//.test(e.name)).length); /* owner, 2026-12-28 ~5:02 PM PT, "make it play immediately": the film is asked for the moment the menu is seen, so an early ask is no longer a fault (it was this feature's own first rule, not a limit of the owner's) */ void early;
  film = await p.waitForFunction(() => document.querySelector('.nx-film[data-on]')?.dataset.shot, null, { timeout: 60000 }).then((h) => h.jsonValue(), () => { bad.push('the film did not play'); return 'none'; }); film = `film playing (${film}; asked for: ${asked.join(', ')})`; }
console.log(room ? 'inside Vega & Vinnie\'s' : 'menu up', film, bad); await b.close(); srv.close(); process.exit(bad.length ? 1 : 0);
