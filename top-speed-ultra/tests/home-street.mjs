// The top of Home plays (owner, 2026-12-23): the street behind the car drives by while the words and buttons hold still; with
// reduced motion it is the still; it stops, with nothing kept, when Home is left, covered (Rewards, Homes, Map), scrolled away or the page is hidden; it comes
// in with no layout shift; and changing cars doesn't start it again.
//   node tests/home-street.mjs [game.html] [out dir]        (about a minute and a half)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const game = path.resolve(process.argv[2] ?? 'dist/top-speed-ultra.html'), out = path.resolve(process.argv[3] ?? 'tests/out/home-street');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
let bad = 0; const say = (ok, n, t = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, t); };
const wait = (p, ms) => p.waitForTimeout(ms);
async function home(w, h, reducedMotion = 'no-preference') {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion });
  await ctx.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', look: 'ultra', v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
    window.__shift = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__shift.push([Math.round(e.startTime), +e.value.toFixed(4), ...e.sources.map((s) => s.node?.className ?? '')]); }).observe({ type: 'layout-shift', buffered: true });
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => say(false, 'page error', String(e)));
  await p.goto(pathToFileURL(game).href + '#owner');
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.nx-street') && !document.querySelector('.loading-screen'), null, { timeout: 300000, polling: 200 });
  return { ctx, p };
}
// how much of a box differs between two pictures: the share of its pixels that moved by more than 12 of 255
const differ = (p, a, b, box) => p.evaluate(async ([a, b, r]) => {
  const px = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = r.width; c.height = r.height; const x = c.getContext('2d'); x.drawImage(i, -r.x, -r.y); return x.getImageData(0, 0, c.width, c.height).data; };
  const A = await px(a), B = await px(b); let n = 0; for (let k = 0; k < A.length; k += 4) if (Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2])) > 12) n++; return n / (A.length / 4);
}, [a.toString('base64'), b.toString('base64'), box]);
// (`words`: the box of the words themselves, not of the whole line they stand on)
const box = (p, q, words = false) => p.evaluate(([q, words]) => { const e = document.querySelector(q), w = document.createRange(); w.selectNodeContents(e); const r = (words ? w : e).getBoundingClientRect(), x = Math.max(0, Math.round(r.left)), y = Math.max(0, Math.round(r.top)); return { x, y, width: Math.round(Math.min(innerWidth, r.right) - x), height: Math.round(Math.min(innerHeight, r.bottom) - y) }; }, [q, words]);
const STILL = ['.mp-carline b', '.nx-figs', '.mp-loc', '.mp-go .btn.go', '.mode-cell', '.mp-carpick', '.nx-t'];
const places = (p) => p.evaluate((qs) => JSON.stringify(qs.map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [q, r.x, r.y, r.width, r.height]; })), STILL);
// the words over the street, against the lightest place behind each through a whole loop (the words themselves made clear)
const WORDS = [['.mp-bar .word', [255, 255, 255], 3], ['.nx-eyebrow', null, 4.5], ['.mp-carline b', null, 3], ['.nx-figs', null, 4.5]];   // (the wordmark and the car's name are large or a logo: 3:1)
const contrast = async (p) => {
  const at = []; for (const [q, c, need] of WORDS) { const r = await box(p, q, !c); if (r.width > 2 && r.height > 2) at.push({ q, need, r, c: c ?? await p.evaluate((q) => getComputedStyle(document.querySelector(q)).color.match(/[\d.]+/g).map(Number), q) }); }
  const off = await p.addStyleTag({ content: '#nx :is(.mp-bar .word, .nx-eyebrow, .mp-carline b, .nx-figs, .nx-figs b){color:transparent!important;text-shadow:none!important} #nx .nx-rain{display:none!important}' });
  const worst = {};
  for (let i = 0; i < 9; i++) { const s = (await p.screenshot()).toString('base64'); for (const [q, v] of await p.evaluate(async ([s, at]) => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }, lum = (a, b, c) => 0.2126 * f(a) + 0.7152 * f(b) + 0.0722 * f(c);
      return at.map(({ q, r, c }) => { const v = document.createElement('canvas'); v.width = r.width; v.height = r.height; const x = v.getContext('2d'); x.drawImage(im, -r.x, -r.y); const d = x.getImageData(0, 0, v.width, v.height).data, L = []; for (let k = 0; k < d.length; k += 4) L.push(lum(d[k], d[k + 1], d[k + 2])); L.sort((a, b) => a - b); const b = L[Math.floor(L.length * 0.99)], a = c[3] ?? 1; return [q, (lum(...c) * a + b * (1 - a) + 0.05) / (b + 0.05)]; }); }, [s, at])) worst[q] = Math.min(worst[q] ?? 99, +v.toFixed(1)); await wait(p, 380); }
  await off.evaluate((e) => e.remove()); return { ok: at.every((a) => worst[a.q] >= a.need), worst };
};
const playing = (p) => p.evaluate(() => ({ loop: document.querySelectorAll('.nx-loop').length, ready: !!document.querySelector('.nx-loop[data-ready]'), run: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target?.closest('.nx-street')).length }));
const ready = (p) => p.waitForFunction(() => document.querySelector('.nx-loop[data-ready]'), null, { timeout: 20000 });
const two = async (p, ms = 900) => { const a = await p.screenshot(), at = await places(p); await wait(p, ms); const b = await p.screenshot(); return [a, b, at, await places(p)]; };
try {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const at = `${w}x${h}`, { ctx, p } = await home(w, h);
    await ready(p); await wait(p, 700);
    const shifts = await p.evaluate(() => window.__shift.filter((s) => s.slice(2).some((c) => /nx-|mp-/.test(String(c)))));
    say(!shifts.length, `${at}: nothing moved when the street came in`, JSON.stringify(shifts));
    // the street by itself: the rain, the glows and the ride taken off, so only its own picture can move
    const only = await p.addStyleTag({ content: '#nx .nx-street :is(.nx-rain, .nx-glow, .nx-ride){display:none!important}' });
    const S = await two(p), street = await box(p, '.nx-street'); street.height = Math.round(street.height * 0.6);
    const moved = await differ(p, S[0], S[1], street); say(moved > 0.15, `${at}: the street drives by`, `${(moved * 100).toFixed(0)} % of it changed in 0.9 s`);
    await only.evaluate((e) => e.remove());
    const F = await two(p); await p.screenshot({ path: `${out}/home-${at}.png` });
    say(F[2] === F[3] && S[2] === S[3], `${at}: the title, stats and buttons hold still`);
    const go = await box(p, '.mp-go .btn.go'), held = await differ(p, F[0], F[1], go); say(held < 0.01, `${at}: START looks the same in both`, `${(held * 100).toFixed(2)} %`);
    const C = await contrast(p); say(C.ok, `${at}: the words stay readable over it, all the way round`, JSON.stringify(C.worst));
    if (h > w) { await p.setViewportSize({ width: 393, height: 739 }); await wait(p, 500); const D = await contrast(p); say(D.ok, '393x739 (the owner\'s phone): the same', JSON.stringify(D.worst)); await p.setViewportSize({ width: w, height: h }); await wait(p, 300); }
    // another car: the street goes on, it doesn't start again
    await p.evaluate(() => { document.querySelector('.nx-loop').__same = true; });
    const n = await p.locator('.mp-car').count(), seen = new Set();
    for (let i = 0; i < n; i++) { await p.locator('.mp-car').nth(i).evaluate((e) => e.click()); await wait(p, 250); seen.add(await p.evaluate(() => document.querySelector('.nx-street').dataset.car + (document.querySelector('.nx-loop')?.__same ? '' : ' (started again)'))); }
    say([...seen].every((s) => !s.includes('again')) && seen.size >= Math.min(n, 3), `${at}: every car, the same street running on`, [...seen].join(', '));
    // it stops when it can't be seen
    if (h > w) {
      await p.evaluate(() => { document.querySelector('.sheet-scroll').style.paddingBottom = '900px'; document.querySelector('.sheet-scroll').scrollTop = 700; }); await wait(p, 500);
      let q = await playing(p); say(!q.loop && !q.run, `${at}: scrolled away, it stops`, JSON.stringify(q));
      await p.evaluate(() => { document.querySelector('.sheet-scroll').scrollTop = 0; document.querySelector('.sheet-scroll').style.paddingBottom = ''; }); await ready(p); say(true, `${at}: back at the top, it plays`);
      await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(p, 300);
      q = await playing(p); say(!q.loop && !q.run, `${at}: the page hidden, it stops`, JSON.stringify(q));
      await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await ready(p);
    }
    await p.locator('.nx-t [data-tab="garage"]').click(); await wait(p, 900);
    const q = await playing(p); say(!q.loop && !q.run, `${at}: Home left, it stops`, JSON.stringify(q));
    await p.locator('.nx-t [data-tab="race"]').click(); await ready(p); say(true, `${at}: back on Home, it plays`);
    // the pages that lie over Home while it stays mounted: nothing plays behind them, and it plays again after
    for (const [name, cover, ...taps] of [['Rewards', 'store', '.nx-t [data-tab="rewards"]'], ['Homes', 'homes', '.nx-t [data-tab="more"]', '.nx-more button:has-text("Homes")'], ['Map', 'map', '.nx-t [data-tab="more"]', '.nx-more button:has-text("World Map")']]) {
      for (const t of taps) { await p.locator(t).first().click(); await wait(p, 500); }
      await p.waitForFunction((c) => document.querySelector(`#nx[data-panel="${c}"] .nx-street`), cover); await wait(p, 900);
      const c = await playing(p); say(!c.loop && !c.run, `${at}: ${name} over Home, it stops`, JSON.stringify(c));
      for (let i = 0; i < 4 && await p.evaluate(() => document.querySelector('#nx').dataset.panel !== 'home'); i++) { await p.keyboard.press('Escape'); await wait(p, 600); }
      await ready(p); say((await playing(p)).run > 0, `${at}: back from ${name}, it plays`);
    }
    await ctx.close();
    const calm = await home(w, h, 'reduce'); await wait(calm.p, 900);
    const R = await two(calm.p), st = await box(calm.p, '.nx-street'), k = await differ(calm.p, R[0], R[1], st), c = await playing(calm.p);
    await calm.p.screenshot({ path: `${out}/reduced-${at}.png` });
    say(k === 0 && !c.loop && !c.run, `${at}: reduced motion is the still`, JSON.stringify({ ...c, changed: k })); await calm.ctx.close();
  }
} finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
