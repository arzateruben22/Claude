// A toast and the speech bubbles never lie on each other at Vega & Vinnie's (owner, 2026-12-23: "There's also two conflicting
// messages - fix that"), and a line the toast left no room for still shows once it has gone.
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts && node tests/vv-messages.mjs [pictures dir]
import { chromium } from 'playwright'; import path from 'node:path'; import { mkdirSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PAGE = path.join(ROOT, 'dist/sportsbar/sportsbar.html'), out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const say = (ok, n, t = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, t); };
const p = await (await b.newContext({ viewport: { width: 393, height: 731 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(); p.setDefaultTimeout(200000); p.on('pageerror', (e) => say(false, 'page error', String(e)));
await p.goto(pathToFileURL(PAGE).href + '?quality=low&day=Sat&hour=21&hint=0'); await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 300 });
const frames = (n) => p.evaluate((n) => new Promise((r) => { const f = window.__onfoot.frames; const t = setInterval(() => { if (window.__onfoot.frames >= f + n) { clearInterval(t); r(); } }, 30); }), n);
const look = () => p.evaluate(() => { const R = (e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); }, t = document.getElementById('toast'), on = t.classList.contains('on');
  const say = [...document.querySelectorAll('#speech .say.on')].map(R), T = R(t), icons = window.__onfoot.talkHeads().shown.map((i) => i.box).filter(Boolean).map((b) => [b[0], b[1], b[0] + b[2], b[1] + b[3]]); const q = document.getElementById('talkPanel'), P = q && q.getClientRects().length && getComputedStyle(q).visibility !== 'hidden' && +getComputedStyle(q).opacity > 0.5 ? R(q) : null; return { toast: on ? T : null, say, icons, panel: P, onPanel: !!P && say.some((s) => s[0] < P[2] && P[0] < s[2] && s[1] < P[3] && P[1] < s[3]), over: on && [...say, ...icons].some((s) => s[0] < T[2] && T[0] < s[2] && s[1] < T[3] && T[1] < s[3]) }; });
const toast = (text) => p.evaluate((x) => { const t = document.getElementById('toast'); if (x) t.textContent = x; t.classList.toggle('on', !!x); }, text);
for (const view of ['first', 'third']) {
  await p.evaluate((v) => { const o = window.__onfoot; o.pose('door'); o.view(v); }, view); await frames(6);
  const id = await p.evaluate(() => window.__onfoot.talkHeads().shown[0]?.id); if (id === undefined) { say(false, `${view}: nobody to talk to`); continue; }
  await p.evaluate(() => window.__onfoot.speechHold(true)); await p.evaluate((i) => window.__onfoot.interact(i, 'talk', { outcome: 'accept' }), id); await frames(view === 'third' ? 30 : 8);
  const free = await look(); say(free.say.length > 0, `${view}: a line is up`, JSON.stringify(free.say));
  // where the bubble stands without the toast, the toast is put over it: without the fix they overlap
  const y = Math.max(60, free.say[0]?.[1] - 20); await p.evaluate((y) => { document.getElementById('hud').style.setProperty('--tcb', `${y}px`); }, y); await toast('Guests are playing pool here · You are next in line for the table');
  await frames(4); const r = await look(); say(r.toast && !r.over && !r.onPanel, `${view}: the toast and the bubbles are apart`, JSON.stringify(r)); if (out) await p.screenshot({ path: `${out}/${view}.png` });
  await toast(''); await frames(4); const after = await look(); say(after.say.length >= free.say.length, `${view}: with the toast gone the line is there`, JSON.stringify(after.say));
  await p.evaluate(() => { const o = window.__onfoot; o.speechHold(false); }); for (let k = 0; k < 3; k++) await p.evaluate(() => window.__onfoot.reply(0)).catch(() => 0); await p.waitForTimeout(5500);
}
await b.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
