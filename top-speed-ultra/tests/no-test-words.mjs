// No player reads a word about testing, and no page a player gets has a card field (owner, 2026-12-28: "Get rid of anything
// saying test mode or test pack"; owner-refs/briefs/iphone-v1-purchases-2026-12-28.md). Opens every store, rewards, garage,
// character, profile, goals, settings and results surface of a built page and reads all of it: the text, and what a screen reader
// is given (aria-label, aria-description, alt, title, placeholder), closed "How it works" parts included. Then it reads the
// page's own code for sentences that carry such words, shown or not.
//   node tests/no-test-words.mjs --app=<page> --artifact=<page> --public=<page> [--shots=<folder>] [--size=375x667] [--only=page|scan]
//     app: npm run build:ios, dist/top-speed-ultra.html · public: npm run build:public, dist/artifact.html · artifact: npm run build,
//     dist/artifact.html (the owner's copy). Each build writes over dist/, so copy each page away first. With no page named: --artifact=dist/artifact.html
// The app is also held to what its first version sells: nothing that isn't on sale is named as something to buy.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const pages = ['app', 'artifact', 'public'].filter((k) => arg(k)).map((k) => [k, path.resolve(arg(k))]);
if (!pages.length) pages.push(['artifact', path.join(ROOT, 'dist', 'artifact.html')]);
const [W, H] = (arg('size') ?? '393x852').split('x').map(Number), shots = arg('shots'), only = arg('only');
if (shots) mkdirSync(shots, { recursive: true });

/** what nobody may read. TEST in capitals is the old mark on plaques, chips and buttons */
const WORDS = /test[- ]?mode|test pack|test purchase|test cards?\b|test ads?\b|test account|test wallet|test price|test renewal|test build|test receipt|test sign-in|in this test\b|real charge|no charges\b|sandbox|4242|\bdemo\b|not connected|\(test\)|\bTEST\b/;
const LOWER = new RegExp(WORDS.source.replace(/\|\\bTEST\\b$/, ''), 'i');
const bad = (s) => LOWER.test(s) || /\bTEST\b/.test(s);
/** the owner's measured drive (src/ui/DeviceTest.tsx): in his own copy only, behind five taps on "Graphics" in Settings */
const TOOL = /device test|soak\.once|minute automatic drive/i;
/** what the app doesn't sell in version 1: not named as something to buy, not even as coming soon */
const NOT_SOLD = /coming soon|gem packs?\b|starter pack|OC Ultra Club|Ultra Pass|Get Premium|Needs Premium|numbered Founder|Founder Edition|Remove ads|paid cases|top-?up|\bStripe\b/i;

let failed = 0, passed = 0;
const say = (ok, name, note = '') => { ok ? passed++ : failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? `  ${note}` : ''}`); };
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = only === 'scan' ? null : await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));

for (const [kind, file] of pages) {
  const html = readFileSync(file, 'utf8');
  // ---- the page's own code: every quoted string with a sentence in it (minified names and numbers are not words)
  const said = new Set();
  for (const m of html.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n]){6,2000}?)\1/g)) if (/[a-z] [a-zA-Z]/.test(m[2]) && m[2].length < 2000 && !/[;{}]|=>|&&|\|\|/.test(m[2]) && LOWER.test(m[2])) said.add(m[2].slice(0, 160));
  for (const w of ['4242 4242', 'cc-number', 'store-card-hint', 'No. 0000 · TEST', 'Test mode', 'Test ad', 'data-checkout="demo"']) if (html.includes(w)) said.add(w);
  if (kind !== 'artifact') for (const m of html.matchAll(new RegExp(`.{0,40}(?:${TOOL.source}).{0,40}`, 'gi'))) said.add(m[0]);
  say(said.size === 0, `${kind}: the page's code carries no sentence about testing and no card form`, [...said].map((s) => JSON.stringify(s)).join('\n      '));
  if (!browser) continue;

  // ---- the surfaces
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript((k) => {
    if (k !== 'artifact' && !sessionStorage.getItem('ntw')) sessionStorage.setItem('tsu.soak.once', '1');       // (a left-over key must start nothing)
    if (sessionStorage.getItem('ntw')) return; sessionStorage.setItem('ntw', '1');
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', adaptive: false }));
    localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true }));
  }, kind);
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  // (artifact.html is a page without its shell: whoever hosts it adds that)
  let open = file; if (!/^\s*<!doctype/i.test(html)) { mkdirSync(path.join(ROOT, 'tests', 'out'), { recursive: true }); open = path.join(ROOT, 'tests', 'out', `ntw-${kind}.html`); writeFileSync(open, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>${html}</body></html>`); }
  await page.goto(pathToFileURL(open).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: 600000 });
  let read = 0, lines = 0;
  const seen = async (where, { shot = '' } = {}) => {
    await page.waitForTimeout(350);
    const r = await page.evaluate(() => {
      const out = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      // (a line's own text: what one element holds, so "Test" and "mode" in two spans still read as one)
      const boxes = new Set(); for (let n = walk.nextNode(); n; n = walk.nextNode()) { const e = n.parentElement; if (e && !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName) && n.nodeValue.trim()) boxes.add(e.closest('p, li, h1, h2, h3, h4, button, label, summary, dt, dd, td, small, em, option') ?? e); }
      for (const e of boxes) out.push(e.textContent.replace(/\s+/g, ' ').trim());
      for (const e of document.querySelectorAll('[aria-label], [aria-description], [alt], [title], [placeholder]')) for (const a of ['aria-label', 'aria-description', 'alt', 'title', 'placeholder']) { const v = e.getAttribute(a); if (v) out.push(v); }
      const card = [...document.querySelectorAll('input')].filter((i) => /card|cvc|cvv|expir/i.test([i.name, i.placeholder, i.autocomplete, i.getAttribute('aria-label') ?? '', i.closest('label')?.textContent ?? ''].join(' '))).length;
      const wide = [...document.querySelectorAll('.store-panel, .store-sheet, .u-sheet, .ur-scroll, .panel')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.className);
      return { out: [...new Set(out)], card, wide };
    });
    read++; lines += r.out.length;
    const hits = r.out.filter((s) => bad(s) || (kind !== 'artifact' && TOOL.test(s))), offers = kind === 'app' ? r.out.filter((s) => NOT_SOLD.test(s)) : [];
    if (shot && shots) await page.screenshot({ path: path.join(shots, `${kind}-${shot}-${W}x${H}.png`) });
    if (hits.length || r.card || offers.length || r.wide.length) say(false, `${kind}: ${where}`, JSON.stringify({ ...(hits.length ? { words: hits.map((s) => s.slice(0, 200)) } : {}), ...(r.card ? { cardFields: r.card } : {}), ...(offers.length ? { notSold: offers.map((s) => s.slice(0, 200)) } : {}), ...(r.wide.length ? { wide: r.wide } : {}) }));
    return r.out;
  };
  const tab = async (t) => { await page.locator(`.nx-t [data-tab="${t}"]`).click(); await page.waitForTimeout(500); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { say(false, `${kind}: ${name} opens`, String(e.message).split('\n').slice(0, 3).join(' ')); await page.keyboard.press('Escape').catch(() => {}); } };

  await step('the menu', () => seen('the menu'));
  await step('Settings', async () => {
    await page.locator('button[aria-label="Settings"]:visible').first().click(); await page.waitForSelector('.set-foot');
    const sel = page.locator('select[aria-label="Settings category"]'), tabs = page.locator('.s-tab:visible');
    const ids = await sel.isVisible() ? await sel.locator('option').evaluateAll((o) => o.map((x) => x.value)) : null, n = ids ? ids.length : await tabs.count();
    for (let i = 0; i < n; i++) { if (ids) await sel.selectOption(ids[i]); else await tabs.nth(i).click(); await seen(`Settings, part ${ids ? ids[i] : i + 1}`); }
    // five taps, and two more, on the word "Graphics" open nothing hidden on a player's page
    if (kind !== 'artifact') {
      if (ids) await sel.selectOption('graphics'); else await tabs.filter({ hasText: /^Graphics$/ }).click();
      const word = page.locator('#set-graphics > .field > label').first(), before = await page.locator('.s-main button').count(); await word.waitFor();
      for (let i = 0; i < 7; i++) await word.tap();
      await seen('Settings, seven taps on "Graphics"', { shot: 'settings-graphics-taps' });
      const r = { more: await page.locator('.s-main button').count() - before, tool: await page.locator('.soak-start, .soak-activator, .soak-meter, .soak-report').count(), run: await page.evaluate(() => !!window.__game.deviceRun) };
      say(r.more === 0 && r.tool === 0 && !r.run, `${kind}: seven taps on "Graphics" in Settings open no hidden tool, and a left-over key starts none`, JSON.stringify(r));
    }
    await page.locator('.set-foot').getByRole('button', { name: 'Done', exact: true }).click(); await page.waitForSelector('.set-foot', { state: 'detached' });
  });
  await step('the Store', async () => {
    await tab('more'); await seen('More');
    await page.getByRole('button', { name: 'Store', exact: true }).click(); await page.waitForSelector('.store-panel');
    const all = (await seen('the Store', { shot: 'store' })).join('\n');
    if (kind === 'app') {
      const r = await page.evaluate(() => ({ buy: [...document.querySelectorAll('.store-panel button')].filter((b) => /^Buy/.test(b.textContent.trim())).map((b) => b.closest('[data-sku]')?.dataset.sku), restore: !!document.getElementById('store-restore'), skus: [...document.querySelectorAll('.store-panel [data-sku]')].map((e) => e.dataset.sku) }));
      say(r.restore && ['founders-package', 'hypercar-regular', 'ultra-graphics'].every((s) => r.skus.includes(s)) && r.skus.every((s) => ['founders-package', 'hypercar-regular', 'ultra-graphics'].includes(s)), 'app: the Store shows the three items of version 1 and Restore Purchases', JSON.stringify(r));
      const cards = page.locator('.store-panel [data-sku]');
      for (let i = 0; i < await cards.count(); i++) { await cards.nth(i).scrollIntoViewIfNeeded(); await seen(`the Store at ${r.skus[i]}`, { shot: 'store-' + r.skus[i] }); }
      for (const sku of r.buy) {
        await page.locator(`[data-sku="${sku}"] .store-act button`).first().click(); await page.waitForSelector('.store-sheet');
        const t = (await seen(`buying ${sku}`, { shot: 'buy-' + sku })).join('\n');
        say(/parent or guardian/.test(t) && await page.locator('#store-iap-buy').count() === 1, `app: ${sku} asks for 13+ or a guardian and pays through Apple`);
        await page.locator('.store-sheet [data-sheet-close]').first().click(); await page.waitForSelector('.store-sheet', { state: 'detached' });
      }
      await page.locator('#store-restore').click(); await page.waitForSelector('.store-note', { timeout: 20000 }); await seen('Restore Purchases, answered');
    } else {
      const buys = await page.evaluate(() => [...document.querySelectorAll('.store-panel button')].filter((b) => /^(Buy|Join|Pay|Choose an amount|Sign in)/.test(b.textContent.trim())).length);
      say(buys === 0 && /Sold in the iPhone app/.test(all) && /isn.t out yet/.test(all), `${kind}: the Store sells nothing here and says where it is sold`, `${buys} Buy or sign-in buttons`);
      await page.locator('[data-sku="founders-package"]').scrollIntoViewIfNeeded(); await seen('the Store at the Founders package', { shot: 'store-founders' });
    }
    const ultra = page.locator('.store-ultra button'); if (await ultra.count()) { await ultra.first().click(); await page.waitForSelector('.u-sheet'); await seen('the Ultra sheet', { shot: 'ultra' }); await page.keyboard.press('Escape'); await page.waitForSelector('.u-sheet', { state: 'detached' }); }
  });
  await step('Rewards', async () => {
    await tab('rewards'); await page.waitForSelector('.ur');
    for (const t of ['Tonight', 'Projects', 'Cases', 'Pass', 'Wallet']) {
      const nav = page.locator('.ur nav button', { hasText: t }); await nav.click(); await seen(`Rewards, ${t}`, { shot: 'rewards-' + t.toLowerCase() });
      const n = Math.min(await page.locator('.ur-scroll [data-look]').count(), 40), looks = await page.locator('.ur-scroll [data-look]').evaluateAll((l) => [...new Set(l.map((e) => e.dataset.look))]);
      // (each kind of page once: the caseOnly car, Luna, the Halo, a wrap, a project, an outfit, a badge)
      for (const id of n ? looks.filter((x, i) => i < 2 || /tempesta|luna|halo|key|vespera|outfit|jacket/.test(x)) : []) {
        await page.locator(`.ur-scroll [data-look="${id}"]`).first().click(); await seen(`Rewards, ${t}, ${id}`);
        const direct = page.locator('.ur-scroll button', { hasText: /^(Get directly|Finish|Redeem)/ }).first();
        if (await direct.count() && await direct.isEnabled()) { await direct.click(); await seen(`Rewards, ${t}, ${id}, its review`, { shot: 'rewards-review' }); await page.locator('.ur-scroll button', { hasText: /^Cancel$/ }).click(); }
        await nav.click(); await page.waitForTimeout(150);
      }
    }
  });
  await step('the garage', async () => {
    await page.locator('.nx-t [data-tab="garage"]').click(); await page.waitForTimeout(1200); await seen('the garage', { shot: 'garage' });
    const cars = await page.evaluate(() => [...new Set([...document.querySelectorAll('.garage [data-car], .overlay [data-car]')].map((e) => e.dataset.car))]);
    for (const c of cars) { const b = page.locator(`.overlay [data-car="${c}"]:visible`).first(); if (!await b.count()) continue; if (!await b.click({ timeout: 15000 }).then(() => true, () => false)) continue; await page.waitForTimeout(500); await seen(`the garage, ${c}`, { shot: c === 'oc-hyper' ? 'garage-hypercar' : '' }); const x = page.locator('.overlay button', { hasText: /^(Back|Close|Done)$/ }); if (!await page.locator(`.overlay [data-car="${c}"]:visible`).count() && await x.count()) await x.first().click(); }
    const panes = page.locator('.garage [role="tab"]:visible, .garage .g-tab:visible'); for (let i = 0; i < await panes.count(); i++) { await panes.nth(i).click(); await seen(`the garage, tab ${i + 1}`); }
  });
  await step('the characters', async () => { await tab('more'); await page.locator('.cast-pick-btn').click(); await page.waitForSelector('.cast-grid'); await seen('the character picker'); });
  for (const [name, find] of [['Profile', /^Profile/], ['Homes', /^Homes$/], ['Goals', /^Goals$/]]) await step(name, async () => { await tab('more'); await page.locator('.mp-more button', { hasText: find }).first().click(); await seen(name); const club = page.locator('.club-tab', { hasText: 'Club' }); if (await club.count()) { await club.click(); await seen('Profile, Club'); } });
  await step('the results', async () => {
    await tab('race'); await page.getByRole('radio', { name: /Pursuit/ }).first().click().catch(async () => { await page.locator('.mode-cell.pursuit > [role="radio"]').click(); });
    await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { window.__game.skipIntro?.(); window.__game.setPaused(true); }); await seen('the pause screen');
    await page.evaluate(() => { window.__game.setPaused(false); window.__game.endDrive(); }); await page.waitForSelector('.result h2', { timeout: 60000 }); await seen('the results', { shot: 'results' });
    if (kind === 'app') { const ads = await page.evaluate(() => ({ p: window.__ads?.provider, ask: !!document.querySelector('.ad-ask, .ad-card, .ad-inter') })); say(ads.p == null && !ads.ask, 'app: no ad company, so no question about tracking, no continue card and no full-screen ad', JSON.stringify(ads)); }
  });
  say(errors.length === 0, `${kind}: no page errors`, errors.slice(0, 2).join(' | '));
  say(read > 25, `${kind}: read ${read} surfaces, ${lines} lines, at ${W}x${H}`);
  await ctx.close();
}
await browser?.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
