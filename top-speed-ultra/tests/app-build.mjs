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
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('ab')) { sessionStorage.setItem('ab', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s));
    // (the ads' one-time tracking pre-prompt answered, so it does not cover the menu here; the `ads` group tests it)
    localStorage.setItem('ocu.ads.consent', JSON.stringify({ tracking: 'unavailable', personalized: false, umpRequired: false })); } }, settings);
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
  await page.locator('.store-panel').getByRole('button', { name: /^Back to / }).click();
  await page.waitForSelector('.store-panel', { state: 'detached' });
};
// the age question and the age box, then the App Store button; returns the sheet's message
async function buyFounders(page, sku = 'founders-package') {
  await page.locator(`.store-panel [data-sku="${sku}"] .store-act button`).click();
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
  await check('the app\'s store: the three items of version 1 and nothing else, paid through Apple, no word about testing, Restore Purchases, no card form, no email sign-in, no coming-soon cards', async () => {
    await openStore(page);
    const r = await page.evaluate(() => {
      const p = document.querySelector('.store-panel'), t = p.innerText;
      return { mode: p.querySelector('.store-mode')?.innerText.replace(/\s+/g, ' ') ?? '', restore: !!document.getElementById('store-restore'), signin: [...p.querySelectorAll('button')].some((b) => /^Sign in/.test(b.textContent.trim())),
        email: !!p.querySelector('input[type="email"]'), soon: p.querySelectorAll('.store-soon, [data-soon="true"]').length, chad: !!p.querySelector('[data-sku="cast-pack-duo"]'),
        skus: [...p.querySelectorAll('[data-sku]')].map((e) => e.dataset.sku), stripe: /Stripe/.test(t), test: /\btest\b|sandbox/i.test(t) || /Founder Edition|Remove ads|gem pack/i.test(p.textContent), prices: [...p.querySelectorAll('.store-price')].map((e) => e.textContent) };
    });
    expect(!r.test && /In-App Purchase/i.test(r.mode) && /Apple ID/.test(r.mode) && r.skus.join() === 'founders-package,hypercar-regular,ultra-graphics' && r.restore && !r.signin && !r.email && r.soon === 0 && !r.chad && !r.stripe && r.skus.length > 0, JSON.stringify(r));
    return `${r.skus.join(', ')} (${r.prices.join(', ')})`;
  });
  await check('Restore Purchases asks the In-App Purchase seam and says honestly when the App Store can\'t be reached', async () => {
    await page.locator('#store-restore').click();
    await page.waitForSelector('.store-note');
    const t = await page.locator('.store-note').innerText();
    expect(/App Store can.t be reached right now/.test(t) && /nothing was restored/.test(t) && !/test mode|not connected/i.test(t), t);
    return t;
  });
  await check('Buy goes to the seam only: no card field, no email, nothing charged or added, no request leaves the device', async () => {
    const r = await buyFounders(page);
    const owned = await page.evaluate(() => JSON.parse(localStorage.getItem('ocu.store.owned') ?? '{}'));
    await page.locator('.store-sheet').getByRole('button', { name: 'Cancel' }).first().click();
    await closeStore(page);
    expect(!r.card && !r.email && /App Store can.t be reached right now/.test(r.msg) && /Nothing was charged/.test(r.msg) && Object.keys(owned).length === 0 && requests.length === 0, JSON.stringify({ ...r, owned, requests: requests.slice(0, 3) }));
    return r.msg;
  });
  await check('the Chad Pack is hidden in the character picker (no locked cards, no TEST switch)', async () => {
    await openMore(page);
    await page.locator('.mp-more .cast-pick-btn').click();
    await page.waitForSelector('.cast-grid');
    const r = await page.evaluate(() => ({ pack: !!document.querySelector('.cast-pack'), test: !!document.getElementById('cast-pack-test'), cards: document.querySelectorAll('.cast-card').length, luna: [...document.querySelectorAll('.cast-card')].filter((c) => /Luna/.test(c.textContent)).length, text: /coming soon|Chad/i.test(document.querySelector('.cast-pick')?.parentElement?.innerText ?? '') }));
    expect(!r.pack && !r.test && r.cards === 7 && r.luna === 1 && !r.text, JSON.stringify(r));
    await page.locator('.nx-t [data-tab="race"]').click();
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
    localStorage.setItem('ocu.ads.consent', JSON.stringify({ tracking: 'unavailable', personalized: false, umpRequired: false }));   // (the ads' pre-prompt answered)
    const owned = JSON.parse(sessionStorage.getItem('fake.owned') ?? '[]');
    window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; };
    window.__iapCalls = [];
    window.Capacitor = { Plugins: { OcStore: {
      products: async ({ ids }) => { window.__iapCalls.push('products'); return { products: ids.map((id) => ({ id, displayPrice: id.endsWith('founders_package') ? '4,99 €' : id.endsWith('hypercar_founder') ? '24,99 €' : '9,99 €' })) }; },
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
  // (owner, 2026-12-28: version 1 sells the regular car alone; the numbered Founder Edition waits for our server and isn't named. Its
  // purchase, from the hold to the number, is tests/founder-200.mjs and server/supabase/tests/founder-run.mjs)
  await check('the OC Hypercar in the app: one card at the App Store\'s own price with the free route, no Founder Edition, no count and no Stripe; the car is bought from Apple and stands in the garage', async () => {
    const cards = () => p2.evaluate(() => Object.fromEntries([...document.querySelectorAll('.store-car')].map((c) => [c.dataset.sku, { state: c.dataset.state, run: c.querySelector('.store-car-run').textContent, price: c.querySelector('.store-price').textContent, act: c.querySelector('.store-act').textContent, free: c.querySelector('.store-car-free').textContent }])));
    const a = await cards(), text = await p2.locator('.store-panel').evaluate((e) => e.textContent), g = a['hypercar-regular'];
    expect(Object.keys(a).join() === 'hypercar-regular' && g.state === 'buy' && g.price === '9,99 €' && g.act === 'Buy · 9,99 €', JSON.stringify(a));
    expect(/400 active miles and a 4:00 Heat 5 chase, with no deadline/.test(g.free) && !/Founder Edition|\b333\b|Stripe/.test(text), text.slice(0, 500));
    const yes = await buyFounders(p2, 'hypercar-regular');
    await p2.locator('.store-sheet').getByRole('button', { name: 'Done' }).click();
    await p2.waitForFunction(() => window.__game.profile.p.vehicles.includes('oc-hyper'), null, { timeout: 60000 });
    const mine = await p2.evaluate(() => window.__game.hypercarEdition), b = await cards();
    expect(/It's yours/i.test(yes.msg) && !yes.card && !yes.email && mine === 'standard' && b['hypercar-regular'].state === 'bought' && Object.keys(b).length === 1, JSON.stringify({ yes, mine, b }));
    return `${g.act}; bought: ${mine}, "${b['hypercar-regular'].act}"`;
  });
  // (Apple can take a payment after the number's hold ran out: an Ask to Buy approved the next day. Our server then gives the
  // regular car; what the account's server rows say is written here as syncCars leaves it)
  await check('a payment that found no number left: the store says so plainly, shows how to ask Apple for the money back and opens Apple\'s page; closed, it stays closed', async () => {
    await closeStore(p2);
    await p2.evaluate(() => localStorage.setItem('ocu.store.unnumbered', JSON.stringify([{ id: '91', why: 'none_left' }])));
    await openStore(p2);
    const note = p2.locator('.store-nonumber'), t = (await note.innerText()).replace(/\s+/g, ' ');
    const low = await note.evaluate((el) => [...el.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 44).length + [...el.querySelectorAll('h2, p, li')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).length);
    await note.scrollIntoViewIfNeeded();
    await p2.screenshot({ path: path.join(ROOT, 'tests', 'out', 'app-store-no-number-393x852.png'), timeout: 600000 });
    await note.getByRole('button', { name: 'Ask Apple for a refund' }).click();
    const opened = await p2.evaluate(() => window.__opened);
    await note.getByRole('button', { name: 'OK', exact: true }).click();
    const gone = await note.count();
    await closeStore(p2); await openStore(p2);
    expect(/No number was left when your payment went through/i.test(t) && /You have the regular OC Hypercar now: the same car, without the number and the founder look/.test(t) && /reportaproblem\.apple\.com/.test(t) && low === 0, `${t} (${low} too small)`);
    expect(opened.join() === 'https://reportaproblem.apple.com' && gone === 0 && await note.count() === 0, JSON.stringify({ opened, gone }));
    return t.slice(0, 160);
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


// ADS (CLAUDE.md "Ads", PROJECT_OC_ADS.md): the app build's billboards, the tracking pre-prompt, Pursuit's opt-in continue,
// Remove ads, and (its own group, `fifth`; its counting rule alone: tests/ads-fifth-run.mjs) the full-screen ad after every 5th run. Shots go to tests/out/ads/. With --web=<a web build's page>, also checks that page carries
// none of the ad code (the byte-for-byte check against a build from before is tests/web-build-diff.py).
// Version 1 has no ad company (owner, 2026-12-28), so the app's own page never shows an ad: that is checked on it, and everything an ad does
// is checked on the app's page with our own practice ads: node scripts/build-test.mjs --app, then this file with dist/app-our-tests.html
const PRACTICE = html.includes('data-checkout="demo"');
if (!PRACTICE && (want('ads') || want('fifth'))) {
  await check('no ad company yet: the billboards carry our own art and sponsors labelled "Ad"; no tracking question, no continue card, no full-screen ad, and no practice ad in the page', async () => {
    expect(!/Test ad|This is a test ad/.test(html) && html.includes('ad-board-faces'), 'the practice ads are in the page, or the boards are not');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', adaptive: false })));   // (no answer about tracking saved)
    const page = await ctx.newPage(); page.setDefaultTimeout(600000); await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => window.__game?.net && window.__ads?.slots().length && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: 600000 });
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => ({ provider: window.__ads.provider, label: window.__ads.label, slots: window.__ads.slots(), run: window.__ads.run(), ask: document.querySelectorAll('.ad-ask, .ad-card, .ad-inter').length }));
    await ctx.close();
    expect(r.provider === null && r.label === 'Ad' && r.slots.length === 8 && r.run === null && r.ask === 0, JSON.stringify(r));
    return JSON.stringify(r);
  });
  console.log('(the ads themselves: node scripts/build-test.mjs --app, then --only=ads,fifth on dist/app-our-tests.html)');
}
if (PRACTICE && (want('ads') || want('fifth'))) {
  const fs = await import('node:fs');
  const SHOTS = path.join(ROOT, 'tests', 'out', 'ads');
  fs.mkdirSync(SHOTS, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.jpg'), type: 'jpeg', quality: 72 });
  const AD_MARKS = ['ads-root', 'ocu.ads.consent', 'Watch an ad to continue the chase', 'remove-ads', 'Test ad', 'continueChase', 'ad-board-faces', 'ocu.ads.plays', 'ad-inter'];
  await check('the app build carries the ad code; a web build carries none of it', () => {
    const missing = AD_MARKS.filter((m) => !html.includes(m));
    expect(!missing.length, `the app build lacks ${missing.join(', ')}`);
    const web = (process.argv.find((a) => a.startsWith('--web=')) ?? '').slice(6);
    if (!web) return 'app build: all marks present (no --web= page given)';
    const w = fs.readFileSync(path.resolve(web), 'utf8'), found = AD_MARKS.filter((m) => w.includes(m));
    expect(!found.length, `the web page has ${found.join(', ')}`);
    return `app build: all ${AD_MARKS.length} marks; ${path.basename(web)}: none`;
  });
  const CONSENTED = { tracking: 'unavailable', personalized: false, umpRequired: false, at: '2026-12-09T00:00:00Z' };
  // a page for the ads: optionally with the tracking answer saved (so the pre-prompt is not up) and a StoreKit fake
  async function openAds({ w = 390, h = 844, quality = 'low', consent = true, storeKit = false, plays = '', noFill = false } = {}) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await ctx.addInitScript(({ quality, consent, c, SV, plays }) => {
      if (sessionStorage.getItem('ads')) return;
      sessionStorage.setItem('ads', '1');
      localStorage.setItem('tsu.settings', JSON.stringify(quality === 'low' ? { quality, adaptive: false } : { v: SV, quality, style: 'standard', qualityChosen: true, adaptive: false }));
      if (consent) localStorage.setItem('ocu.ads.consent', JSON.stringify(c));
      if (plays) localStorage.setItem('ocu.ads.plays', plays);
    }, { quality, consent, c: CONSENTED, SV: 6, plays });
    if (noFill) await ctx.addInitScript(() => { window.__adsTest = { noFill: true }; });
    if (storeKit) await ctx.addInitScript(() => {
      window.Capacitor = { Plugins: { OcStore: {
        products: async ({ ids }) => ({ products: ids.map((id) => ({ id, displayPrice: id.endsWith('founders_package') ? '$4.99' : id.endsWith('hypercar_founder') ? '$24.99' : '$9.99' })) }),
        purchase: async ({ id }) => { const o = JSON.parse(sessionStorage.getItem('fake.owned') ?? '[]'), t = { productId: id, transactionId: '3000' + o.length, purchaseDate: new Date().toISOString() }; o.push(t); sessionStorage.setItem('fake.owned', JSON.stringify(o)); return { status: 'purchased', transaction: t }; },
        currentEntitlements: async () => ({ transactions: JSON.parse(sessionStorage.getItem('fake.owned') ?? '[]') }),
        sync: async () => {},
      } } };
    });
    const page = await ctx.newPage(); page.setDefaultTimeout(600000);
    const errors = [], requests = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (r) => { if (!r.url().startsWith('data:') && !r.url().startsWith('file:') && !r.url().startsWith('blob:')) requests.push(r.url()); });
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => window.__game?.net && window.__ads && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: 600000 });
    return { ctx, page, errors, requests };
  }
  const toMenuFromResults = async (page) => {
    await page.waitForSelector('.result', { timeout: 30000 });
    await page.locator('.result').getByRole('button', { name: 'Main menu' }).click();
    await page.waitForFunction(() => document.querySelector('.overlay.menu') && window.__game.inAttract, null, { timeout: 120000 });
  };
  const startRun = async (page, pursuit) => {
    // (the store goes back to More, where it was opened: the modes are on the Race tab, 2026-12-22)
    if (!await page.locator('.mode-cell.pursuit').count()) await page.locator('.nx-t [data-tab="race"]').click();
    if (pursuit) await page.locator('.mode-cell.pursuit > [role="radio"]').click(); else await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => window.__game.skipIntro?.());
  };
  // park the car `back` metres before a board of that kind on I-405 North (the run's freeway), traffic cleared, and let it draw
  const parkBefore = (page, kind, back, cam = 'chase') => page.evaluate(async ({ kind, back, cam }) => {
    const g = window.__game, b = window.__ads.boards().filter((x) => x.path.label === 'I-405 North' && x.kind === kind && x.s > 3000)[0];
    g.setCam(cam); g.placeCar(b.path, b.s - back, Math.max(0, b.path.lanes - 2), 0); g.traffic.clear();
    await new Promise((r) => setTimeout(r, 2500));
    return { id: b.id, kind: b.kind, near: window.__ads.near().some((x) => x.id === b.id), visible: window.__ads.group()?.visible, view: window.__ads.view(b) };
  }, { kind, back, cam });

  // bust the run now: a unit on the bumper and the car under the pace, held until the meter is full
  const bust = (page) => page.evaluate(() => {
    const g = window.__game, m = g.findMain('I-405 North');
    g.placeCar(m, m.len * 0.3, 1, 20); g.traffic.clear(); Object.assign(g.pur, { t: Math.max(30, g.pur.t), heat: 1, bust: 0, spawnT: 99, warnT: 0 });   // (never back in time: a continued run's free seconds are read off this clock)
    g.traffic.spawnCop(g.view(), 15);
    g.fastForward(6, {}, 20);
    return { over: g.over, held: !!document.querySelector('.ad-card') || g.pur.bust >= 3 };
  });

  // -- the full-screen ad after every 5th run (owner, 2026-12-23)
  if (want('fifth')) {
    const st = (page) => page.evaluate(() => window.__ads.run());
    const again = async (page, mode) => {          // the results' own way on, or the menu when the mode changes
      if (mode === 'free') { await toMenuFromResults(page); await startRun(page, false); return; }
      await page.locator('.result').getByRole('button', { name: 'Drive again' }).click();
      await page.waitForFunction(() => !window.__game.inAttract && !window.__game.over && !document.querySelector('.loadbar') && !document.querySelector('.result'), null, { timeout: 900000, polling: 200 });
      await page.evaluate(() => window.__game.skipIntro?.());
    };
    // end the run now; the results' own clock starts as they come up
    const end = async (page) => { await page.evaluate(() => window.__game.endDrive()); await page.waitForSelector('.result h2', { timeout: 60000 }); };
    const settled = (page) => page.waitForFunction(() => window.__ads.run().last !== 'waiting', null, { timeout: 30000, polling: 50 });
    const up = (page) => page.locator('.ad-inter').count();
    const results = (page) => page.evaluate(() => { const p = document.querySelector('.panel.result'), o = p.closest('.overlay'); return { html: p.innerHTML, top: [p.scrollTop, o.scrollTop], xp: window.__game.profile.p.xp, credits: window.__game.profile.p.credits, runs: localStorage.getItem('tsu.runs.v1'), bests: localStorage.getItem('tsu.bests.v2') }; });
    const part = (process.argv.find((a) => a.startsWith('--fifth=')) ?? '').slice(8);   // (--fifth=count|due|consent|bought: one part)
    if (!part || part === 'count') {
      const { ctx, page, errors, requests } = await openAds();
      await startRun(page, true);
      await check('runs 1 to 4: no full-screen ad; a Free Drive between them does not count and shows none', async () => {
        const seen = [];
        for (const mode of ['pursuit', 'pursuit', 'free', 'pursuit', 'pursuit']) {
          const was = seen.at(-1)?.mode;
          if (was === 'free') { await toMenuFromResults(page); await startRun(page, true); } else if (was) await again(page, mode);
          await end(page); await page.waitForTimeout(2600);
          seen.push({ mode, ad: await up(page), n: (await st(page)).count });
        }
        expect(seen.every((s) => !s.ad) && seen.map((s) => s.n).join() === '1,2,2,3,4', JSON.stringify(seen));
        return seen.map((s) => `${s.mode} ${s.n}`).join(', ');
      });
      await check('the count is kept across a restart of the app', async () => {
        await page.reload();
        await page.waitForFunction(() => window.__game?.net && window.__ads && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: 600000 });
        await page.waitForFunction(() => window.__ads.run()?.ready, null, { timeout: 20000 });
        const s = await st(page); expect(s.count === 4 && s.allowed, JSON.stringify(s)); return JSON.stringify(s);
      });
      await startRun(page, true);
      let before;
      await check('the 5th run: the results come up first and stay readable about 1.5 s, then the ad, labelled "Test ad", over them, the game\'s sound off', async () => {
        await page.evaluate(() => {                 // (timed in the page: this machine is slow and shared)
          const m = window.__t = {};
          const o = new MutationObserver(() => { if (!m.res && document.querySelector('.panel.result')) m.res = performance.now(); if (!m.ad && document.querySelector('.ad-inter')) m.ad = performance.now(); });
          o.observe(document.body, { childList: true, subtree: true });
        });
        await end(page);
        before = await results(page);
        await page.waitForSelector('.ad-inter', { timeout: 20000 });
        const r = await page.evaluate(() => { const e = document.querySelector('.ad-inter'); return { wait: Math.round(window.__t.ad - window.__t.res), tag: e.querySelector('.ad-tag').textContent, name: e.getAttribute('aria-label'), modal: e.getAttribute('aria-modal'), close: e.querySelector('.ai-close').textContent, focus: document.activeElement === e.querySelector('.ai-close'), inert: document.getElementById('root').hasAttribute('inert'), text: e.innerText, over: !!document.querySelector('.panel.result') }; });
        await page.keyboard.press('Escape');
        const early = await up(page), held = await page.evaluate(() => window.__game.audio.held);
        await shot(page, 'fifth-ad-390');
        expect(r.wait >= 1400 && r.wait < 6000 && r.tag === 'Test ad' && /Test ad/.test(r.name) && r.modal === 'true' && /^Close in [1-5]$/.test(r.close) && r.focus && r.inert && r.over && early === 1 && held && /Remove ads/.test(r.text) && !/lumevina/i.test(r.text), JSON.stringify({ r, early, held }));
        return `after ${r.wait} ms; "${r.name}"; "${r.close}"; Escape before the count did nothing`;
      });
      await check('Close works after at most 5 s, 44 px or more, inside the safe areas upright and sideways, no text under 12 px', async () => {
        await page.waitForFunction(() => document.querySelector('.ai-close')?.textContent === 'Close', null, { timeout: 15000 });
        const m = () => page.evaluate(() => { const e = document.querySelector('.ad-inter'), W = innerWidth, H = innerHeight, box = (q) => { const b = e.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, b.width, b.height].map(Math.round); };
          return { W, H, close: box('.ai-close'), store: box('.ai-store'), copy: box('.ai-copy'), tag: box('.ad-tag'), min: Math.min(...[...e.querySelectorAll('p, h2, button')].map((x) => parseFloat(getComputedStyle(x).fontSize))), wide: e.scrollWidth > W }; });
        const out = [];
        const size = await page.evaluate(() => [innerWidth, innerHeight]);
        const a = await m(); await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(700);
        const b = await m(); await shot(page, 'fifth-ad-844'); await page.setViewportSize({ width: size[0], height: size[1] }); await page.waitForTimeout(700);
        for (const r of [a, b]) { const bad = ['close', 'store', 'copy', 'tag'].filter((k) => r[k][0] < 0 || r[k][1] < 0 || r[k][2] > r.W || r[k][3] > r.H);
          expect(!bad.length && r.close[5] >= 44 && r.close[4] >= 44 && r.store[5] >= 44 && r.min >= 12 && !r.wide && r.copy[1] >= r.close[3], JSON.stringify(r)); out.push(`${r.W} x ${r.H}: Close ${r.close[4]} x ${r.close[5]}, smallest text ${r.min}`); }
        return out.join('; ');
      });
      await check('closing it goes back to the same results, as they were: nothing earned, the sound back, the focus in the results; the count starts again', async () => {
        await page.keyboard.press('Escape');
        await page.waitForSelector('.ad-inter', { state: 'detached' });
        const after = await results(page), r = await page.evaluate(() => ({ inert: document.getElementById('root').hasAttribute('inert'), held: window.__game.audio.held, focus: !!document.activeElement?.closest('.panel.result') })), s = await st(page);
        await shot(page, 'fifth-results-after-390');
        expect(JSON.stringify(after) === JSON.stringify(before) && !r.inert && !r.held && r.focus && s.count === 0, JSON.stringify({ r, s, same: Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k])) }));
        return 'the same page, XP, cash, board and bests';
      });
      await again(page, 'pursuit');
      await check('the 6th run: none', async () => { await end(page); await page.waitForTimeout(2600); const s = await st(page); expect(!await up(page) && s.count === 1, JSON.stringify(s)); });
      await check('no page errors and no request leaves the device (the 5th run\'s ad)', () => { expect(!errors.length && !requests.length, JSON.stringify({ errors: errors.slice(0, 2), requests: requests.slice(0, 3) })); });
      await ctx.close();
    }
    if (!part || part === 'due') {
      const { ctx, page, errors } = await openAds({ w: 844, h: 390, plays: '4', noFill: true });
      await startRun(page, true);
      await check('no ad ready (offline, no fill): the results are not held up, nothing is shown or said, and it stays due', async () => {
        await end(page); const text = await page.locator('.result').innerText(); await settled(page); await page.waitForTimeout(800);
        const s = await st(page), usable = await page.locator('.result').getByRole('button', { name: 'Drive again' }).isEnabled();
        expect(!await up(page) && s.last === 'none ready' && s.count === 5 && usable && !/\bad\b/i.test(text), JSON.stringify({ s, usable }));
        return `count ${s.count}, "${s.last}"`;
      });
      await page.evaluate(() => { window.__adsTest = {}; });
      await again(page, 'pursuit');
      await check('Drive again tapped before the ad: it never comes up, not on the way into the drive nor in it, and it stays due', async () => {
        // (tapped from inside the page 0.4 s after the results come up: on this busy machine Playwright's own click lands after 1.5 s)
        await page.evaluate(() => { const o = new MutationObserver(() => { const b = [...document.querySelectorAll('.result .btn')].find((e) => e.textContent === 'Drive again'); if (!b) return; o.disconnect(); setTimeout(() => { window.__was = window.__ads.run().last; b.click(); }, 400); }); o.observe(document.body, { childList: true, subtree: true }); window.__game.endDrive(); });
        await page.waitForFunction(() => window.__was, null, { timeout: 60000 });
        await page.waitForFunction(() => !window.__game.over && !document.querySelector('.loadbar') && !document.querySelector('.result'), null, { timeout: 120000, polling: 200 });
        await page.waitForTimeout(3000);
        const s = await st(page), driving = await page.evaluate(() => !window.__game.over && !window.__game.inAttract);
        expect(await page.evaluate(() => window.__was) === 'waiting' && s.last === 'tapped' && !await up(page) && driving && s.count === 6 && s.ready, JSON.stringify({ s, driving }));
        return `count ${s.count}, "${s.last}"`;
      });
      await check('a run with a rewarded continue ad: no full-screen ad on its results, still due', async () => {
        await page.evaluate(() => { window.__adsTest = { seconds: 1 }; });
        await bust(page);
        await page.waitForSelector('.ad-card[data-phase="offer"]', { timeout: 10000 });
        await page.locator('.ad-card').getByRole('button', { name: 'Watch ad' }).click();
        await page.locator('.ad-full [data-close]').waitFor({ state: 'visible', timeout: 15000 });
        await page.locator('.ad-full [data-close]').click();
        await page.waitForTimeout(800);
        await end(page); await page.waitForTimeout(2600);
        const s = await st(page), h2 = await page.locator('.result h2').textContent();
        await page.evaluate(() => { window.__adsTest = {}; });
        expect(/continued with an ad/.test(h2) && !await up(page) && s.last === 'rewarded' && s.count === 7, JSON.stringify({ s, h2 }));
        return `count ${s.count}`;
      });
      await again(page, 'free');
      await check('Free Drive, with one due and ready: none', async () => { await page.waitForTimeout(1500); await end(page); await page.waitForTimeout(2600); const s = await st(page); expect(!await up(page) && s.count === 7 && s.ready, JSON.stringify(s)); });
      await toMenuFromResults(page); await startRun(page, true);
      await check('the next scored run shows it, sideways; its "Remove ads" link opens the store at that item, and Back returns to the same results', async () => {
        await end(page); const b = await results(page);
        await page.waitForSelector('.ad-inter', { timeout: 20000 });
        await shot(page, 'fifth-ad-sideways');
        await page.waitForTimeout(1000);           // (its first second takes no tap: one meant for the results' buttons under it)
        await page.locator('.ai-store').click();
        await page.waitForSelector('.store-panel [data-sku="founders-package"]', { timeout: 20000 });
        await page.waitForTimeout(600);
        const seen = await page.evaluate(() => { const r = document.querySelector('.store-panel [data-sku="founders-package"]').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
        await shot(page, 'fifth-store-844');
        await page.evaluate(() => { window.__left = [...document.querySelectorAll('.store-panel button')].map((x) => x.textContent.trim() + '|' + (x.getAttribute('aria-label') ?? '')).slice(0, 6); });
        await page.keyboard.press('Escape');
        await page.waitForSelector('.store-panel', { state: 'detached', timeout: 15000 });
        const a = await results(page), s = await st(page);
        expect(seen && a.html === b.html && s.count === 0 && !await up(page), JSON.stringify({ seen, same: a.html === b.html, s }));
        return page.evaluate(() => window.__left[0]);
      });
      await check('no page errors (due, tapped, continued)', () => { expect(!errors.length, errors.slice(0, 2).join(' | ')); });
      await ctx.close();
    }
    if (!part || part === 'consent') {
      const { ctx, page, errors } = await openAds({ consent: false, plays: '4' });
      await check('the consent question not answered, an ad due: none is asked for and none shows; answered, one is made ready', async () => {
        await page.waitForSelector('.ad-ask', { timeout: 20000 });
        const s0 = await st(page);
        // (the question covers the menu, so the run is started from inside the page)
        await page.evaluate(() => document.querySelector('.mode-cell.pursuit > [role="radio"]').click());
        await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^Start (run|pursuit)$/.test((b.getAttribute('aria-label') ?? b.textContent).trim())).click());
        await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
        await page.evaluate(() => window.__game.skipIntro?.());
        await end(page); await settled(page); await page.waitForTimeout(1500);
        const s = await st(page), ad = await up(page), saved = await page.evaluate(() => localStorage.getItem('ocu.ads.consent'));
        expect(!s0.allowed && !s0.ready && !s0.loading && !ad && !saved && s.count === 5 && !s.allowed && !s.ready && !s.loading, JSON.stringify({ s0, s, ad, saved }));
        await page.evaluate(() => document.querySelector('.ad-ask .btn.primary').click());
        await page.waitForFunction(() => window.__ads.run().ready && window.__ads.run().allowed, null, { timeout: 20000 });
        return `count ${s.count}, "${s.last}"; ready once answered`;
      });
      await check('no page errors (consent)', () => { expect(!errors.length, errors.slice(0, 2).join(' | ')); });
      await ctx.close();
    }
    if (!part || part === 'bought') {
      const { ctx, page, errors } = await openAds({ storeKit: true, plays: '4' });
      await page.waitForFunction(() => window.__ads.run()?.ready, null, { timeout: 20000 });
      // what the Apple ID owns, as StoreKit reports it, read again as the app comes to the front
      const owns = async (id) => { await page.evaluate((id) => { sessionStorage.setItem('fake.owned', JSON.stringify([{ productId: 'com.topspeedoc.ultra.' + id, transactionId: '1', purchaseDate: new Date().toISOString() }])); document.dispatchEvent(new Event('visibilitychange')); }, id); };
      // the gem wallet as a test purchase leaves it, written by the game's own ledger rules and read again as from another tab (this
      // build's checkout is closed without the cloud account, so it can't be bought by hand here)
      const { fresh, transact, PRODUCTS, SEASON_START } = await import('../src/ultra/rules.ts');
      const gems = async (product) => {
        const now = SEASON_START + 3600e3, s = fresh(now);   // (a day the pass is on sale)
        const l = product ? transact(s, { type: 'payment', product, id: 'test-' + product, revision: s.revision }, { now, age: 18, country: 'US', wardrobe: true, garage: true, signedIn: true, sandbox: true }) : s;
        await page.evaluate((v) => { localStorage.setItem('oc.ultra.sandbox.v1', v); dispatchEvent(new StorageEvent('storage', { key: 'oc.ultra.sandbox.v1' })); }, JSON.stringify(l));
        await page.waitForFunction((ok) => window.__ads.run().allowed === ok, !product, { timeout: 15000 });
      };
      await check('every gem product (packs, starter pack, pass, Club) bought in this session ends the ads at once', async () => {
        for (const p of PRODUCTS) { await gems(p.id); await gems(null); }
        return PRODUCTS.map((p) => p.id).join(', ');
      });
      await startRun(page, true);
      await check('a gem pack bought during the run, with an ad due and ready: none on its results', async () => {
        const s0 = await st(page);
        await gems('gem_pack_100');
        await end(page); await settled(page); await page.waitForTimeout(800);
        const s = await st(page);
        expect(s0.allowed && s0.ready && !await up(page) && s.last === 'not for this player' && s.ready && s.count === 5, JSON.stringify({ s0, s }));
        return `"${s.last}"`;
      });
      await again(page, 'pursuit'); await gems(null);
      await check('someone who buys anything (Ultra graphics here, bought in this very session) sees none, though one is due and ready', async () => {
        const s0 = await st(page);
        await owns('ultra_graphics');
        await page.waitForFunction(() => !window.__ads.run().allowed, null, { timeout: 15000 });
        const noAds = await page.evaluate(() => window.__ads.noAds());
        await end(page); await settled(page); await page.waitForTimeout(800);
        const s = await st(page);
        expect(s0.allowed && s0.ready && !noAds && !await up(page) && s.last === 'not for this player' && s.count === 6, JSON.stringify({ s0, s, noAds }));
        return `"${s.last}"`;
      });
      await again(page, 'pursuit');
      await check('with Remove Ads (the Founders Package): none', async () => {
        await owns('founders_package');
        await page.waitForFunction(() => window.__ads.noAds(), null, { timeout: 15000 });
        await end(page); await settled(page); await page.waitForTimeout(800);
        const s = await st(page); expect(!await up(page) && s.last === 'not for this player', JSON.stringify(s)); return `"${s.last}"`;
      });
      await check('no page errors (buyers)', () => { expect(!errors.length, errors.slice(0, 2).join(' | ')); });
      await ctx.close();
    }
  }

  if (want('ads')) {
  // -- the tracking pre-prompt, once
  {
    const { ctx, page, errors, requests } = await openAds({ consent: false });
    await check('the tracking pre-prompt: once, on the menu, before any ad; Continue asks for tracking and saves the answer (non-personalized without it)', async () => {
      await page.waitForSelector('.ad-ask', { timeout: 10000 });
      const text = await page.locator('.ad-ask').innerText();
      await shot(page, 'preprompt-390');
      expect(/Allow/.test(text) && /Ask App Not to Track/.test(text) && /changes nothing in the game/.test(text) && /After every fifth finished run, one full-screen ad/.test(text) && /never once you have bought anything/.test(text), text.slice(0, 200));
      await page.locator('.ad-ask').getByRole('button', { name: 'Continue' }).click();
      await page.waitForSelector('.ad-ask', { state: 'detached' });
      const c = await page.evaluate(() => window.__ads.consent());
      expect(c && c.tracking === 'unavailable' && c.personalized === false, JSON.stringify(c));
      await page.reload();
      await page.waitForFunction(() => window.__ads && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: 600000 });
      await page.waitForTimeout(1500);
      const again = await page.evaluate(() => !!document.querySelector('.ad-ask'));
      expect(!again, 'the pre-prompt came back after a reload');
      return `answer kept: tracking ${c.tracking}, personalized ${c.personalized}; not shown again`;
    });
    await check('no page errors and no request leaves the device (pre-prompt; the test provider)', () => { expect(!errors.length && !requests.length, JSON.stringify({ errors: errors.slice(0, 2), requests: requests.slice(0, 3) })); });
    await ctx.close();
  }

  // -- the boards: placement rules, look, cost, impressions
  {
    const { ctx, page, errors, requests } = await openAds();
    await check('placement: freeway carriageways only, the outer side, clear of sign gantries (200 m), exit signs (100 m before, 250 m after), junctions (250 m) and other roads (14 m), 450 m apart or more', async () => {
      const r = await page.evaluate(() => {
        const net = window.__game.net, bs = window.__ads.boards(), bad = [];
        let gaps = [], prev = new Map();
        for (const b of bs) {
          if (!b.path.main) bad.push(`${b.id} not on a freeway`);
          for (const g of net.signs) if (g.path === b.path && ((b.s > g.s - 100 && b.s < g.s + 250) || Math.abs(b.s - (g.s - 800)) < 200 || Math.abs(b.s - (g.s - 260)) < 200)) { bad.push(`${b.id} by a sign or its gantry`); break; }
          for (const j of [...b.path.out, ...b.path.inc]) if (Math.abs(j.s - b.s) < 250) { bad.push(`${b.id} by a junction`); break; }
          for (const h of net.near(b.x, b.z, 14)) if (h.path !== b.path) { bad.push(`${b.id} by ${h.path.label}`); break; }
          const pr = b.path.project(b.x, b.z, b.s);
          if (pr.d <= b.path.paveR) bad.push(`${b.id} not outside the right shoulder (d ${pr.d.toFixed(1)})`);
          const p0 = prev.get(b.path); if (p0 !== undefined) gaps.push(b.s - p0); prev.set(b.path, b.s);
        }
        gaps.sort((a, b) => a - b);
        const len = net.mains.reduce((n, p) => n + p.len, 0) / 1000;
        return { n: bs.length, pole: bs.filter((b) => b.kind === 'pole').length, wall: bs.filter((b) => b.kind === 'wall').length, bad: bad.slice(0, 5), nBad: bad.length, median: gaps[gaps.length >> 1], min: gaps[0], km: len, ms: window.__ads.placeMs };
      });
      expect(r.n > 50 && r.nBad === 0 && r.min >= 450, JSON.stringify(r));
      const perMin = (31.3 * 60) / r.median;
      return `${r.n} boards (${r.pole} pole, ${r.wall} wall) on ${r.km.toFixed(0)} km of freeway carriageway (one per ${(r.km * 1000 / r.n / 1000).toFixed(2)} km: ${((31.3 * 60 * r.n) / (r.km * 1000)).toFixed(1)} a minute at 70 mph on average); spacing median ${Math.round(r.median)} m, min ${Math.round(r.min)} m; placed in ${Math.round(r.ms)} ms`;
    });
    await startRun(page, false);
    await check('Free Drive: a pole board ahead shows a creative labelled "Test ad" (Low, 390 x 844, chase and cockpit)', async () => {
      const a = await parkBefore(page, 'pole', 90, 'chase');
      await shot(page, 'board-pole-low-390-chase');
      const c = await parkBefore(page, 'pole', 110, 'cockpit');
      await shot(page, 'board-pole-low-390-cockpit');
      const lab = await page.evaluate(() => ({ prov: window.__ads.provider, label: window.__ads.label, slots: window.__ads.slots() }));
      expect(a.near && a.visible && c.near && lab.prov === 'test' && lab.label === 'Test ad' && lab.slots.every((k) => k === 'house' || k === 'sponsor') && lab.slots.filter((k) => k === 'sponsor').length === 3, JSON.stringify({ a, c, lab }));
      return `chase at 90 m: ${(a.view.screen * 100).toFixed(2)} % of the screen; cockpit at 110 m: ${(c.view.screen * 100).toFixed(2)} %`;
    });
    await check('the wall board, sideways (844 x 390)', async () => {
      await page.setViewportSize({ width: 844, height: 390 });
      const a = await parkBefore(page, 'wall', 45, 'chase');
      await shot(page, 'board-wall-low-844-chase');
      await page.setViewportSize({ width: 390, height: 844 });
      expect(a.near && a.visible, JSON.stringify(a));
      return `at 45 m: ${(a.view.screen * 100).toFixed(2)} % of the screen, ${Math.round(a.view.angle)} degrees off its face`;
    });
    await check('budget: every board near the player in two draw calls (frames, faces), no shadow pass, one atlas', async () => {
      const r = await page.evaluate(() => {
        const grp = window.__ads.group(), meshes = []; grp.traverse((o) => { if (o.isMesh) meshes.push(o); });
        const tri = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position?.count ?? 0) / 3;
        const img = meshes[1].material.map.image;
        const b = window.__ads.near(), t0 = performance.now();
        const bb = window.__ads.group(); void bb;
        return { meshes: meshes.length, shadows: meshes.filter((m) => m.castShadow).length, near: b.length, frameTri: Math.round(tri(meshes[0])), faceTri: Math.round(tri(meshes[1])), atlas: `${img.width} x ${img.height}`, atlasMB: (img.width * img.height * 4 * 4 / 3 / 1048576).toFixed(1), full: window.__ads.budget() };
      });
      expect(r.meshes === 2 && r.shadows === 0 && r.near <= 24 && r.full.boards === 24, JSON.stringify(r));
      const f = r.full;
      return `now ${r.near} board(s) near: 2 meshes (2 draw calls), ${r.frameTri + r.faceTri} triangles; a full set of ${f.boards} boards (Low detail): still 2 draw calls, ${Math.round(f.frameTri + f.faceTri)} triangles (${Math.round(f.frameTri)} frames, ${Math.round(f.faceTri)} faces), ${f.verts} vertices, merged in ${f.rebuildMs.toFixed(1)} ms; atlas ${r.atlas} (${r.atlasMB} MB with mipmaps); no shadows`;
    });
    await check('impressions (IAB/MRC in-game rule: 50 % in view, 1.5 % of the screen, 55 degrees, 1 s continuous): a parked view at 40 m counts once; a far board never; nothing counted while paused', async () => {
      const r = await page.evaluate(async () => {
        const g = window.__game, before = window.__ads.log().total;
        const b = window.__ads.boards().filter((x) => x.path.label === 'I-405 North' && x.kind === 'pole' && x.s > 3000)[1];
        g.setCam('chase'); g.placeCar(b.path, b.s - 250, Math.max(0, b.path.lanes - 2), 0); g.traffic.clear();
        await new Promise((r) => setTimeout(r, 2500));
        const far = { total: window.__ads.log().total - before, view: window.__ads.view(b) };
        g.placeCar(b.path, b.s - 40, Math.max(0, b.path.lanes - 2), 0); g.traffic.clear(); g.setPaused(true);
        await new Promise((r) => setTimeout(r, 2500));
        const paused = window.__ads.log().total - before;
        g.setPaused(false);
        await new Promise((r) => setTimeout(r, 3500));
        const v = window.__ads.view(b), once = window.__ads.log().total - before;
        await new Promise((r) => setTimeout(r, 2000));
        return { far, paused, once, again: window.__ads.log().total - before, v, by: window.__ads.log().byCreative };
      });
      expect(r.far.total === 0 && r.paused === 0 && r.once === 1 && r.again === 1, JSON.stringify(r));
      return `250 m: ${(r.far.view.screen * 100).toFixed(2)} % of the screen, not counted; paused: 0; at 40 m (${(r.v.screen * 100).toFixed(1)} %, ${Math.round(r.v.angle)} deg): 1, and still 1 two seconds later; log ${JSON.stringify(r.by)}`;
    });
    for (const [w, h] of [[844, 390], [390, 844]]) await check(`a minute at 65 mph (Auto-drive's steering) on I-405 North (${w} x ${h}, cockpit): boards passed and impressions counted`, async () => {
      await page.setViewportSize({ width: w, height: h });
      const r = await page.evaluate(async () => {
        const g = window.__game, before = window.__ads.log().total, m = g.findMain('I-405 North');
        g.setCam('cockpit'); g.placeCar(m, 3000, Math.max(0, m.lanes - 2), 29); g.traffic.clear();
        g.apLane = Math.max(0, m.lanes - 2); g.autoCruise = 29; g.autoDrive = true;   // (Auto-drive's own steering at 65 mph, without a destination)
        const s0 = g.phys.s, path = g.path, t0 = performance.now();
        await new Promise((r) => setTimeout(r, 60000));
        g.autoDrive = false;
        const s1 = g.path === path ? g.phys.s : s0 + g.distance;
        const passed = window.__ads.boards().filter((b) => b.path === path && b.s > s0 && b.s < s1).length;
        return { secs: (performance.now() - t0) / 1000, km: (s1 - s0) / 1000, passed, counted: window.__ads.log().total - before, fps: g.fps };
      });
      await page.setViewportSize({ width: 390, height: 844 });
      expect(r.km > 0.2, JSON.stringify(r));
      return `${r.km.toFixed(2)} km in ${r.secs.toFixed(0)} s (test browser ${r.fps} fps): ${r.passed} boards passed, ${r.counted} impressions counted`;
    });
    await check('no boards in Pursuit or on the menu\'s drive', async () => {
      await page.evaluate(() => window.__game.endDrive());
      await toMenuFromResults(page);
      await page.waitForTimeout(1500);
      const menu = await page.evaluate(() => window.__ads.group()?.visible);
      expect(menu === false, `menu: ${menu}`);
      await startRun(page, true);
      await page.waitForTimeout(1500);
      const pur = await page.evaluate(() => window.__ads.group()?.visible);
      expect(pur === false, `pursuit: ${pur}`);
      return 'hidden on the menu and in Pursuit';
    });
    await check('no page errors and no request leaves the device (boards)', () => { expect(!errors.length && !requests.length, JSON.stringify({ errors: errors.slice(0, 2), requests: requests.slice(0, 3) })); });
    await ctx.close();
  }

  // -- the boards at High (the owner's "HD graphics")
  {
    const { ctx, page, errors } = await openAds({ quality: 'ultra' });
    await startRun(page, false);
    await check('Ultra graphics (the owner\'s "HD"): the boards draw from the 2048 x 1280 atlas (390 x 844, chase)', async () => {
      const a = await parkBefore(page, 'pole', 80, 'chase');
      const q = await page.evaluate(() => window.__game.settings.quality);
      await shot(page, 'board-pole-hd-390-chase');
      const at = await page.evaluate(() => { const m = []; window.__ads.group().traverse((o) => { if (o.isMesh) m.push(o); }); const i = m[1].material.map.image; return `${i.width} x ${i.height}`; });
      expect(q === 'ultra' && a.near && a.visible && at === '2048 x 1280', JSON.stringify({ q, a, at }));
      return `preset ${q}, atlas ${at}`;
    });
    await check('no page errors (Ultra)', () => { expect(!errors.length, errors.slice(0, 2).join(' | ')); });
    await ctx.close();
  }

  // -- Pursuit's opt-in continue
  const snapshot = (page) => page.evaluate(() => ({ xp: window.__game.profile.p.xp, credits: window.__game.profile.p.credits, runs: localStorage.getItem('tsu.runs.v1'), bests: localStorage.getItem('tsu.bests.v2') ?? '' }));
  {
    const { ctx, page, errors, requests } = await openAds();
    await startRun(page, true);
    await check('a bust in Pursuit: the game holds and the card offers "Watch an ad to continue the chase", labelled, with No thanks and the terms', async () => {
      const b = await bust(page);
      await page.waitForSelector('.ad-card[data-phase="offer"]', { timeout: 10000 });
      const r = await page.evaluate(() => ({ text: document.querySelector('.ad-card').innerText, tag: document.querySelector('.ad-card .ad-tag').textContent, over: window.__game.over }));
      await shot(page, 'continue-card-390');
      expect(!b.over && !r.over && r.tag === 'Test ad' && /Watch an ad to continue the chase/.test(r.text) && /No thanks/i.test(r.text) && /no leaderboard/.test(r.text) && /no best/.test(r.text) && /Once per run/.test(r.text), JSON.stringify(r));
      return r.text.replace(/\s+/g, ' ').slice(0, 220);
    });
    let s0;
    // (the app is put away at the card, Game.holdScores: the run's records are filed as they stand; the continue takes them off again)
    const clean = await snapshot(page);
    await check('put away at the card, the run is on its boards as it stands', async () => {
      await page.evaluate(() => { const g = window.__game; g.bests.minute.best = 101; g.score = Math.max(g.score, 1234); g.holdScores(); });
      const h = await snapshot(page); expect(h.runs !== clean.runs && /"v":101\b/.test(h.bests) && !/"v":101\b/.test(clean.bests), JSON.stringify({ clean, h }));
    });
    await check('Watch ad: the test ad plays (labelled "Test ad", a 5 s count, Skip before it); a full view continues the chase from before the bust, heat as it was', async () => {
      await page.evaluate(() => { window.__adsTest = { seconds: 2 }; });
      const heat = await page.evaluate(() => window.__game.pur.heat);
      await page.locator('.ad-card').getByRole('button', { name: 'Watch ad' }).click();
      await page.waitForSelector('.ad-full', { timeout: 10000 });
      const tag = await page.locator('.ad-full .ad-tag').textContent();
      await shot(page, 'test-rewarded-390');
      await page.locator('.ad-full [data-close]').waitFor({ state: 'visible', timeout: 10000 });
      s0 = await snapshot(page);
      await page.locator('.ad-full [data-close]').click();
      await page.waitForTimeout(800);
      const list = (x, k) => { const v = JSON.parse(x || '{}'); return JSON.stringify(k ? v.minute?.open?.medium ?? [] : v.survival ?? []); }, s1 = await snapshot(page);
      expect(list(s1.runs) === list(clean.runs) && list(s1.bests, 1) === list(clean.bests, 1), `continued, and still on a board: ${s1.runs} ${s1.bests}`); s0.runs = s1.runs; s0.bests = s1.bests;
      const r = await page.evaluate(() => ({ over: window.__game.over, bust: window.__game.pur.bust, heat: window.__game.pur.heat, card: !!document.querySelector('.ad-card'), mph: Math.round(window.__game.phys.vx * 2.236936) }));
      expect(tag === 'Test ad' && !r.over && r.bust === 0 && r.heat === heat && !r.card, JSON.stringify({ tag, r }));
      return `resumed at ${r.mph} mph, heat ${r.heat}, meter empty`;
    });
    await check('the continued run earns nothing more, gets no second card, ends on no leaderboard and no best; the results say so', async () => {
      const r1 = await page.evaluate(() => { const g = window.__game; g.traffic.clear(); g.pur.spawnT = 99; g.fastForward(12, {}, 34); return { over: g.over }; });
      const mid = await snapshot(page);
      const b = await bust(page);
      await page.waitForSelector('.result h2', { timeout: 30000 });
      const r = await page.evaluate(() => ({ h2: document.querySelector('.result h2').textContent, text: document.querySelector('.result').innerText, card: !!document.querySelector('.ad-card') }));
      const end = await snapshot(page);
      await shot(page, 'continued-results-390');
      expect(!r1.over && b.over !== undefined && !r.card && /continued with an ad/.test(r.h2) && /not on the leaderboard/.test(r.text) && end.runs === s0.runs && end.bests === s0.bests && mid.xp === s0.xp && mid.credits === s0.credits && end.credits === s0.credits, JSON.stringify({ r: { h2: r.h2, card: r.card }, s0: { xp: s0.xp, credits: s0.credits }, mid: { xp: mid.xp, credits: mid.credits }, end: { xp: end.xp, credits: end.credits }, runsSame: end.runs === s0.runs, bestsSame: end.bests === s0.bests }));
      return `"${r.h2}"; XP ${s0.xp} and credits ${s0.credits} unchanged after 12 s at 76 mph; leaderboard and bests unchanged`;
    });
    await toMenuFromResults(page);
    await startRun(page, true);
    await check('No thanks: the run ends Busted as it stood and goes on the leaderboard as usual', async () => {
      const before = await snapshot(page);
      await bust(page);
      await page.waitForSelector('.ad-card[data-phase="offer"]', { timeout: 10000 });
      await page.locator('.ad-card').getByRole('button', { name: 'No thanks' }).click();
      await page.waitForSelector('.result h2', { timeout: 30000 });
      const h2 = await page.locator('.result h2').textContent(), after = await snapshot(page);
      await shot(page, 'declined-results-390');
      expect(h2.trim() === 'Busted' && after.runs !== before.runs, JSON.stringify({ h2, changed: after.runs !== before.runs }));
      return `"${h2.trim()}", on the board`;
    });
    await toMenuFromResults(page);
    await startRun(page, true);
    await check('no ad available: the card says so, nothing is lost, the run ends Busted on the board', async () => {
      await page.evaluate(() => { window.__adsTest = { noFill: true }; });
      await bust(page);
      await page.waitForSelector('.ad-card[data-phase="offer"]', { timeout: 10000 });
      await page.locator('.ad-card').getByRole('button', { name: 'Watch ad' }).click();
      await page.waitForSelector('.ad-card[data-phase="nofill"]', { timeout: 10000 });
      const t = await page.locator('.ad-card').innerText();
      await shot(page, 'nofill-390');
      await page.locator('.ad-card').getByRole('button', { name: 'See results' }).click();
      await page.waitForSelector('.result h2', { timeout: 30000 });
      const h2 = await page.locator('.result h2').textContent();
      expect(/No ad is available/.test(t) && /Nothing is lost/.test(t) && h2.trim() === 'Busted', JSON.stringify({ t, h2 }));
      await page.evaluate(() => { window.__adsTest = {}; });
      return t.replace(/\s+/g, ' ').slice(0, 120);
    });
    await check('no page errors and no request leaves the device (continue)', () => { expect(!errors.length && !requests.length, JSON.stringify({ errors: errors.slice(0, 2), requests: requests.slice(0, 3) })); });
    await ctx.close();
  }

  // -- Remove ads (a test purchase through a StoreKit fake to iap.ts's contract)
  {
    const { ctx, page, errors } = await openAds({ storeKit: true });
    // (owner, 2026-12-15: Remove ads is combined with the colours, the Founders Package, $4.99; no Remove ads card)
    await check('the Founders Package in the app\'s store also removes the ads (In-App Purchase, $4.99 from the App Store), no Remove ads card, and buying it turns the ads off: the boards show the game\'s own art with no label, no continue card', async () => {
      await openStore(page);
      const solo = await page.locator('.store-panel [data-sku="remove-ads"]').count();
      const card = await page.locator('.store-panel [data-sku="founders-package"]').innerText();
      await page.locator('.store-panel [data-sku="founders-package"] .store-act button').click();
      await page.waitForSelector('.store-sheet');
      if (await page.locator('.store-sheet select').count()) {
        await page.locator('.store-sheet select').selectOption('6');
        await page.locator('.store-sheet input[placeholder="YYYY"]').fill('1990');
        await page.locator('.store-sheet').getByRole('button', { name: 'Continue' }).click();
      }
      await page.locator('.store-sheet .store-check input').check();
      await page.locator('#store-iap-buy').click();
      await page.waitForFunction(() => /It's yours/i.test(document.querySelector('.store-sheet')?.innerText ?? ''));
      await page.locator('.store-sheet').getByRole('button', { name: 'Done' }).click();
      await closeStore(page);
      await page.waitForFunction(() => window.__ads.noAds(), null, { timeout: 5000 });
      await startRun(page, false);
      const a = await parkBefore(page, 'pole', 90, 'chase');
      await shot(page, 'removed-ads-board-390');
      const before = await page.evaluate(() => window.__ads.log().total);
      await page.evaluate(async () => { const g = window.__game, b = window.__ads.boards().find((x) => x.id === window.__ads.near()[0].id); g.placeCar(b.path, b.s - 40, Math.max(0, b.path.lanes - 2), 0); await new Promise((r) => setTimeout(r, 3000)); });
      const counted = (await page.evaluate(() => window.__ads.log().total)) - before;
      const slots = await page.evaluate(() => window.__ads.slots());
      await page.evaluate(() => window.__game.endDrive());
      await toMenuFromResults(page);
      await startRun(page, true);
      await bust(page);
      await page.waitForSelector('.result h2', { timeout: 30000 });
      const card2 = await page.evaluate(() => !!document.querySelector('.ad-card'));
      expect(solo === 0 && /Founders Package/i.test(card) && /No ads, too/.test(card) && /\$4\.99/.test(card) && a.visible && counted === 0 && !card2 && slots.every((k) => k === 'art'), JSON.stringify({ card: card.slice(0, 160), a, counted, card2, slots }));
      return `${card.replace(/\s+/g, ' ').slice(0, 90)}…; boards: the game's own art; impressions 0; bust: no card`;
    });
    await check('no page errors (Remove ads)', () => { expect(!errors.length, errors.slice(0, 2).join(' | ')); });
    await ctx.close();
  }
  }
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
