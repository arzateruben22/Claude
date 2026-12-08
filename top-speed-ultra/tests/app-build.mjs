// The iPhone app build's promises (npm run build:ios, then: node tests/app-build.mjs [dist/top-speed-ultra.html]).
// PROJECT_OC_APP_STORE.md part A. Checks the page the app wraps (ios-app/): what the public build promises (owner mode
// can't be turned on, no TEST marks or switches), plus the app's own differences (src/platform.ts): no coming-soon
// placeholders, links open outside the app, no service worker, the store pays through the In-App Purchase seam only
// (no Stripe, no card fields, no email sign-in) with Restore Purchases, and the safe areas of a notched iPhone.
// The web builds are checked by the regression suite as before; this file is for the app build only.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.resolve(process.argv.find((a, i) => i >= 2 && !a.startsWith('--')) ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const results = []; let failed = 0;
const check = async (name, fn) => {
  const t0 = Date.now();
  try { const r = await fn(); results.push(`PASS ${name}${r ? `: ${r}` : ''}`); } catch (e) { failed++; results.push(`FAIL ${name}: ${e.message}`); }
  console.log(results.at(-1), `(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
};
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
const html = await (await import('node:fs')).promises.readFile(file, 'utf8');
const want = (g) => !only.length || only.includes(g);

// a phone-sized page with an empty profile (and, for the first group, owner mode and the pack's TEST unlock saved before)
async function open({ w = 393, h = 852, settings = { quality: 'low', adaptive: false }, hash = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('ab')) { sessionStorage.setItem('ab', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s)); } }, settings);
  // (record what the page asks the browser to open, without opening it)
  await ctx.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith('data:') && !r.url().startsWith('file:')) requests.push(r.url()); });
  await page.goto(pathToFileURL(file).href + hash);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: 600000 });
  return { ctx, page, errors, requests };
}
const openMore = (page) => page.getByRole('button', { name: 'More', exact: true }).first().click();

if (want('app')) {
  await check('the page carries no owner-test mark and no Stripe address', () => {
    expect(!html.includes('data-build="owner-test"'), 'data-build="owner-test" is in the page');
    expect(!/checkout\.stripe\.com/.test(html), 'checkout.stripe.com is in the page');
  });
  const { ctx, page, errors, requests } = await open({ settings: { quality: 'low', adaptive: false, owner: true, packTest: true }, hash: '#owner' });
  await check('owner mode stays off (a saved switch and #owner ignored)', async () => {
    const r = await page.evaluate(() => ({ owner: window.__game.settings.owner, chip: /Owner mode/.test(document.body.innerText) }));
    expect(!r.owner && !r.chip, JSON.stringify(r));
  });
  await check('Settings has no Testing tab', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.waitForTimeout(400);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.s-tab, select option')].map((e) => e.textContent.trim()));
    expect(tabs.length > 0 && !tabs.includes('Testing'), `tabs: ${tabs.join(', ')}`);
    await page.locator('.set-foot').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.set-foot', { state: 'detached' });
    return [...new Set(tabs)].join(', ');
  });
  await check('no coming-soon placeholders on the menu: no Online switch, no Loop Lab', async () => {
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ online: [...document.querySelectorAll('.net button')].map((b) => b.textContent.trim()), soon: document.querySelectorAll('.net .soon').length }));
    await openMore(page);
    const more = await page.evaluate(() => document.querySelector('.mp-more')?.innerText ?? '');
    await openMore(page);
    expect(r.soon === 0 && !r.online.includes('Online') && !/Loop Lab/.test(more), JSON.stringify({ ...r, more }));
    return `Free Drive: ${r.online.join(', ') || 'no switch'}`;
  });
  await check('a link to another site goes to the phone\'s browser, not the app\'s view', async () => {
    const r = await page.evaluate(() => {
      const a = document.createElement('a'); a.href = 'https://www.openstreetmap.org/copyright'; a.textContent = 'x'; document.body.append(a);
      const before = location.href; a.click(); a.remove();
      return { opened: window.__opened.slice(), same: location.href === before };
    });
    expect(r.same && r.opened.includes('https://www.openstreetmap.org/copyright'), JSON.stringify(r));
  });
  await check('no service worker, no web-app manifest', async () => {
    // (a page opened from disk can't ask for registrations, so the page's code is read too: nothing registers one)
    const r = await page.evaluate(async () => ({ sw: await navigator.serviceWorker?.getRegistrations().then((x) => x.length, () => 0) ?? 0, manifest: !!document.querySelector('link[rel="manifest"]') }));
    const code = /serviceWorker\.register|beforeinstallprompt/.test(html);
    expect(r.sw === 0 && !r.manifest && !code, JSON.stringify({ ...r, code }));
  });
  await check('no request leaves the device at start (the fonts are in the app)', async () => {
    expect(requests.length === 0, requests.slice(0, 4).join(' '));
  });
  await check('no page errors', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}


// the store, buying and restoring through the In-App Purchase seam (src/store/iap.ts), and no coming-soon items
const openStore = async (page) => {
  await openMore(page);
  await page.getByRole('button', { name: 'Store', exact: true }).click();
  await page.waitForSelector('.store-panel');
};
const closeStore = async (page) => {
  await page.locator('.store-panel').getByRole('button', { name: 'Done', exact: true }).click();
  await page.waitForSelector('.store-panel', { state: 'detached' });
};
// the age question and the age box, then the App Store button; returns the sheet's message
async function buyFounders(page) {
  await page.locator('.store-panel [data-sku="founders-package"] .store-act button').click();
  await page.waitForSelector('.store-sheet');
  if (await page.locator('.store-sheet select').count()) {
    await page.locator('.store-sheet select').selectOption('6');
    await page.locator('.store-sheet input[placeholder="YYYY"]').fill('1990');
    await page.locator('.store-sheet').getByRole('button', { name: 'Continue' }).click();
  }
  const r = await page.evaluate(() => ({ card: !!document.querySelector('.store-sheet input[placeholder*="4242"], .store-sheet input[autocomplete="cc-number"]'), email: !!document.querySelector('.store-sheet input[type="email"]') }));
  await page.locator('.store-sheet .store-check input').check();
  await page.locator('#store-iap-buy').click();
  await page.waitForFunction(() => document.querySelector('.store-sheet .store-err') || /It's yours/i.test(document.querySelector('.store-sheet')?.innerText ?? ''));   // (innerText is upper-cased by the CSS)
  const msg = await page.evaluate(() => document.querySelector('.store-sheet .store-err')?.textContent ?? document.querySelector('.store-sheet h2')?.textContent ?? '');
  return { ...r, msg };
}
if (want('store')) {
  const { ctx, page, errors, requests } = await open();
  await check('the app\'s store: In-App Purchase test mode, Restore Purchases, no card form, no email sign-in, no coming-soon cards', async () => {
    await openStore(page);
    const r = await page.evaluate(() => {
      const p = document.querySelector('.store-panel'), t = p.innerText;
      return { mode: p.querySelector('.store-mode')?.innerText.replace(/\s+/g, ' ') ?? '', restore: !!document.getElementById('store-restore'), signin: [...p.querySelectorAll('button')].some((b) => /^Sign in/.test(b.textContent.trim())),
        email: !!p.querySelector('input[type="email"]'), soon: p.querySelectorAll('.store-soon, [data-soon="true"]').length, chad: !!p.querySelector('[data-sku="cast-pack-duo"]'),
        skus: [...p.querySelectorAll('[data-sku]')].map((e) => e.dataset.sku), stripe: /Stripe/.test(t), prices: [...p.querySelectorAll('.store-price')].map((e) => e.textContent) };
    });
    expect(/Test mode/i.test(r.mode) && /In-App Purchase/i.test(r.mode) && r.restore && !r.signin && !r.email && r.soon === 0 && !r.chad && !r.stripe && r.skus.length > 0, JSON.stringify(r));
    return `${r.skus.join(', ')} (${r.prices.join(', ')})`;
  });
  await check('Restore Purchases asks the In-App Purchase seam and says honestly it is not connected', async () => {
    await page.locator('#store-restore').click();
    await page.waitForSelector('.store-note');
    const t = await page.locator('.store-note').innerText();
    expect(/not connected/.test(t) && /nothing to restore/.test(t), t);
    return t;
  });
  await check('Buy goes to the seam only: no card field, no email, nothing charged or added, no request leaves the device', async () => {
    const r = await buyFounders(page);
    const owned = await page.evaluate(() => JSON.parse(localStorage.getItem('ocu.store.owned') ?? '{}'));
    await page.locator('.store-sheet').getByRole('button', { name: 'Cancel' }).first().click();
    await closeStore(page);
    expect(!r.card && !r.email && /not connected/.test(r.msg) && /Nothing was charged/.test(r.msg) && Object.keys(owned).length === 0 && requests.length === 0, JSON.stringify({ ...r, owned, requests: requests.slice(0, 3) }));
    return r.msg;
  });
  await check('the Chad Pack is hidden in the character picker (no locked cards, no TEST switch)', async () => {
    await openMore(page);
    await page.locator('.mp-more .cast-pick-btn').click();
    await page.waitForSelector('.cast-grid');
    const r = await page.evaluate(() => ({ pack: !!document.querySelector('.cast-pack'), test: !!document.getElementById('cast-pack-test'), cards: document.querySelectorAll('.cast-card').length, text: /coming soon|Chad/i.test(document.querySelector('.cast-pick')?.parentElement?.innerText ?? '') }));
    expect(!r.pack && !r.test && r.cards === 6 && !r.text, JSON.stringify(r));
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    return `${r.cards} characters`;
  });
  await check('the Rovente has no locked entry in the garage (the menu\'s car row and the Vehicles carousel)', async () => {
    const row = await page.evaluate(() => [...document.querySelectorAll('[data-car]')].map((e) => e.dataset.car));
    const cars = await page.evaluate(() => window.__game.carList?.() ?? null);
    await page.getByRole('button', { name: 'Garage', exact: true }).first().click();
    await page.waitForTimeout(800);
    const garage = await page.evaluate(() => ({ cars: [...new Set([...document.querySelectorAll('[data-car]')].map((e) => e.dataset.car))], pack: !!document.querySelector('[data-pack-car], #garage-pack-test'), chad: /Chad/.test(document.body.innerText) }));
    expect(!row.includes('rossini-scarlatta') && !garage.cars.includes('rossini-scarlatta') && !garage.pack && !garage.chad, JSON.stringify({ row, garage, cars }));
    return `garage: ${garage.cars.join(', ')}`;
  });
  await check('no page errors (store)', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
  await ctx.close();

  // the Mac step's StoreKit plugin, faked with the contract iap.ts documents: product ids in, entitlements out
  const fake = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await fake.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', adaptive: false }));
    const owned = JSON.parse(sessionStorage.getItem('fake.owned') ?? '[]');
    window.__iapCalls = [];
    window.Capacitor = { Plugins: { OcStore: {
      products: async ({ ids }) => { window.__iapCalls.push('products'); return { products: ids.map((id) => ({ id, displayPrice: id.endsWith('founders_package') ? '4,99 €' : '9,99 €' })) }; },
      purchase: async ({ id }) => { window.__iapCalls.push('purchase ' + id); const t = { productId: id, transactionId: '2000000' + owned.length, purchaseDate: new Date().toISOString() }; owned.push(t); sessionStorage.setItem('fake.owned', JSON.stringify(owned)); return { status: 'purchased', transaction: t }; },
      currentEntitlements: async () => { window.__iapCalls.push('entitlements'); return { transactions: JSON.parse(sessionStorage.getItem('fake.owned') ?? '[]') }; },
      sync: async () => { window.__iapCalls.push('sync'); },
    } } };
  });
  const p2 = await fake.newPage(); p2.setDefaultTimeout(600000);
  const e2 = []; p2.on('pageerror', (e) => e2.push(String(e)));
  await p2.goto(pathToFileURL(file).href);
  await p2.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  await check('with a StoreKit bridge (faked to its contract): the App Store\'s prices, a purchase grants the item, Restore reads the Apple ID\'s items, a refund takes them back', async () => {
    await openStore(p2);
    await p2.waitForFunction(() => window.__iapCalls?.includes('products'), null, { timeout: 120000 }).catch(async () => {
      const s = await p2.evaluate(() => ({ calls: window.__iapCalls ?? null, plugins: Object.keys(window.Capacitor?.Plugins ?? {}), url: location.href.slice(-40), store: document.querySelector('.store-panel')?.innerText.slice(0, 160) ?? null }));
      throw new Error('the store never asked the bridge for prices: ' + JSON.stringify(s));
    });
    const price = await p2.locator('[data-sku="founders-package"] .store-price').innerText();
    const r = await buyFounders(p2);
    const has = await p2.evaluate(() => JSON.parse(localStorage.getItem('ocu.store.owned') ?? '{}')['apple-iap']?.items?.map((o) => o.entitlement) ?? []);
    await p2.locator('.store-sheet').getByRole('button', { name: 'Done' }).click();
    // a refund: Apple no longer lists the transaction; Restore takes the items back
    await p2.evaluate(() => sessionStorage.setItem('fake.owned', JSON.stringify(JSON.parse(sessionStorage.getItem('fake.owned')).map((t) => ({ ...t, revoked: true })))));
    await p2.locator('#store-restore').click();
    await p2.waitForSelector('.store-note');
    const after = await p2.evaluate(() => ({ note: document.querySelector('.store-note').textContent, items: JSON.parse(localStorage.getItem('ocu.store.owned') ?? '{}')['apple-iap']?.items?.length ?? 0, calls: window.__iapCalls }));
    expect(/4,99 €/.test(price) && /It's yours/i.test(r.msg) && has.length >= 3 && after.items === 0 && /No purchases/.test(after.note) && after.calls.includes('sync'), JSON.stringify({ price, r, has, after }));
    return `price ${price}; bought: ${has.length} items; refunded and restored: ${after.items} items; calls ${after.calls.join(', ')}`;
  });
  await check('no page errors (bridge)', () => { expect(e2.length === 0, e2.slice(0, 3).join(' | ')); });
  await fake.close();
}


// Settings > Credits (A9): the map's licence, the elevation, the music, the fonts and the libraries, in one panel
if (want('credits')) {
  const { ctx, page, errors } = await open();
  await check('Settings has a Credits tab: the map (OpenStreetMap, ODbL), elevation, Pursuit\'s music, the fonts (OFL) and the libraries (MIT)', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.waitForSelector('.set-foot');
    const sel = page.locator('select[aria-label="Settings category"]');
    if (await sel.isVisible()) await sel.selectOption('credits'); else await page.locator('.s-tab', { hasText: 'Credits' }).click();
    await page.waitForSelector('#set-credits');
    const t = await page.locator('#set-credits').innerText();
    const need = ['OpenStreetMap', 'ODbL', 'Overture', 'USGS', 'ElevenLabs', 'Shadow Briefing', 'Open Font License', 'Chakra Petch', 'three.js', 'React', 'MIT', 'Capacitor'];
    const missing = need.filter((w) => !t.includes(w));
    const scrolls = await page.evaluate(() => { const m = document.querySelector('#set-credits').closest('.s-main, .sheet-scroll'); return !!m && getComputedStyle(m).overflowY !== 'visible'; });
    await page.locator('.set-foot').getByRole('button', { name: 'Done', exact: true }).click();
    expect(!missing.length && scrolls, JSON.stringify({ missing, scrolls }));
    return `${t.length} characters, in a scrolling panel`;
  });
  await check('no page errors (credits)', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}

// the safe areas at the 6.9" iPhone's size, upright and sideways (the regression suite's phone group does 393 x 852)
if (want('safe')) {
  const { IPHONE_INSETS } = await import('./safe-areas.mjs');
  const { safeAreaTour } = await import('./safe-area-tour.mjs');
  for (const [w, h] of [[440, 956], [956, 440]]) {
    const { ctx, page, errors } = await open({ w, h, settings: { quality: 'low', adaptive: false, v: 6 } });
    await check(`safe areas at ${w} x ${h}: nothing a player reads or presses inside them`, async () => {
      const found = await safeAreaTour(page, w > h ? IPHONE_INSETS.landscape : IPHONE_INSETS.portrait);
      expect(!Object.keys(found).length, JSON.stringify(found));
      return 'menu, garage, store, character picker, World Map, HUD, pause, end card, Pursuit: clear';
    });
    await check(`no page errors (${w} x ${h})`, () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
}

console.log(results.join('\n'));
console.log(`${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
