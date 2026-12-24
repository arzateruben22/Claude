// One menu page at a time, and no words on top of other words (the owner, 2026-12-23, an iPhone with Garage and Driver drawn in one).
//   node tests/menu-pages.mjs <game.html> [WxH] [pictures dir]
// Every page of the menu, from the bar and from More: in the same moment as the tap (before a timer or an animation could tidy up, which is what a busy
// phone shows), 300 ms later and once settled, there is one page; settled, no two pieces of text share the same spot. Then forty fast taps.
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs';
const [file, size = '393x739', out] = process.argv.slice(2), [w, h] = size.split('x').map(Number); if (out) mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const b = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
let bad = 0; const say = (ok, n, t = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, t); };
const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), p = await ctx.newPage(); p.setDefaultTimeout(60000);
p.on('pageerror', (e) => say(false, 'page error', String(e)));
await ctx.addInitScript(() => localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done' })));
await p.goto(pathToFileURL(file).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.nx-t [data-tab]') && !document.querySelector('.loadbar,.loading-screen'), null, { timeout: 200000 });
await p.evaluate(() => {
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  window.pages = () => [...document.querySelectorAll('.sheet-body')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.innerText.trim().slice(0, 24).replace(/\s+/g, ' '));
  // every line of text the page shows, cut to what its scroll boxes let through, and which of them lie on another
  window.clash = () => {
    const top = [...document.querySelectorAll('.overlay')].filter((e) => seen(e) && !e.inert).at(-1) ?? document.body, L = [], walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const e = n.parentElement; if (!n.data.trim() || !e || !seen(e) || e.closest('.nx-t, svg, option, [aria-hidden="true"]')) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const q of r.getClientRects()) {
        let [x0, y0, x1, y1] = [q.left, q.top + q.height * 0.18, q.right, q.bottom - q.height * 0.18];
        for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (s.overflowX !== 'visible' || s.overflowY !== 'visible') { const c = a.getBoundingClientRect(); x0 = Math.max(x0, c.left); y0 = Math.max(y0, c.top); x1 = Math.min(x1, c.right); y1 = Math.min(y1, c.bottom); } if (s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)') x1 = x0; }
        if (x1 - x0 > 3 && y1 - y0 > 3) L.push({ n, t: n.data.trim().slice(0, 26), x0, y0, x1, y1 });
      }
    }
    const hit = new Set();
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], c = L[j]; if (a.n !== c.n && Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0) > 3 && Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) > 3) hit.add(`"${a.t}" on "${c.t}"`); }
    return [...hit].slice(0, 6);
  };
  // a tap and, in the same task, what is on the page: React has drawn, no timer or animation has run
  window.go = async (sel, i = 0) => { const e = [...document.querySelectorAll(sel)].filter(seen)[i]; if (!e) return ['no ' + sel]; e.click(); await null; return window.pages(); };
});
const look = async (name, sel, i) => {
  const now = await p.evaluate(([s, i]) => window.go(s, i), [sel, i]); await p.waitForTimeout(300); const soon = await p.evaluate(() => window.pages()); await p.waitForTimeout(900);
  const [later, over] = await p.evaluate(() => [window.pages(), window.clash()]);
  say(now.length <= 1 && soon.length <= 1 && later.length <= 1 && !now[0]?.startsWith('no .'), `${name}: one page`, now.length > 1 ? now.join(' + ') : now[0]?.startsWith('no .') ? now[0] : '');
  say(!over.length, `${name}: no text on text`, over.join(' | ')); if (out) await p.screenshot({ path: `${out}/${size}-${name.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 70 });
};
// every tab inside the page that is up
const INNER = '.overlay [role="tab"], .s-tab, .garage .seg button, .club-tabs button, .msgs-tabs button, .wr-tabs button, .wm-tabs button, .store-panel nav button, .store-panel [role="group"] button';
const inner = async (name) => { const n = Math.min(12, await p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length, INNER));
  for (let i = 0; i < n; i++) { const what = await p.evaluate(([s, i]) => { const e = [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))[i]; e?.click(); return e?.textContent.trim().slice(0, 18); }, [INNER, i]); if (what === undefined) break; await p.waitForTimeout(450);
    const over = await p.evaluate(() => window.clash()); say(!over.length, `${name} > ${what}: no text on text`, over.join(' | ')); if (out) await p.screenshot({ path: `${out}/${size}-${name.replace(/\W+/g, '-')}-${i}.jpg`, type: 'jpeg', quality: 70 }); } };
const T = (t) => `.nx-t [data-tab="${t}"]`;
await p.waitForTimeout(800); say(!(await p.evaluate(() => window.clash())).length, 'Home: no text on text', (await p.evaluate(() => window.clash())).join(' | '));
for (const [a, c] of [['Driver', 'driver'], ['Garage', 'garage'], ['Driver again', 'driver'], ['Rewards', 'rewards']]) await look(a, T(c));
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await look('More', T('more')); const rows = await p.evaluate(() => [...document.querySelectorAll('.mp-more .nx-row')].map((r) => r.dataset.row));
for (const row of rows) { if (row === 'loop') continue; await look('More', T('more')); await look('More, ' + row, `.mp-more [data-row="${row}"] button`); await inner('More, ' + row); for (let k = 0; k < 3 && !(await p.locator(T('more')).isVisible() && await p.evaluate(() => !document.querySelector('.overlay.menu')?.inert)); k++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); } }
await look('Garage, from More', T('garage')); await inner('Garage');
await look('Driver, from Garage', T('driver')); await look('Wardrobe', '#wardrobe-open'); await inner('Wardrobe');
await look('Home, for the start list', T('race')); await look('Start', '.mp-loc'); await inner('Start');
await look('Home', T('race'));
let worst = []; for (let i = 0; i < 40; i++) { const r = await p.evaluate((s) => window.go(s), T(['garage', 'driver', 'more', 'race', 'driver'][i % 5])); if (r.length > worst.length) worst = r; if (i % 3) await p.waitForTimeout(20 + (i % 7) * 25); }
say(worst.length <= 1, 'forty fast taps: one page', worst.join(' + ')); console.log(bad ? `FAILED ${bad}` : 'PASS menu-pages'); await b.close(); process.exit(bad ? 1 : 0);
