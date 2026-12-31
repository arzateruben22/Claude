// Version 1's real purchases on the iPhone (owner, 2026-12-28: "make sure all this is functional for players to buy items and
// apply to their profile correctly"; owner-refs/briefs/iphone-v1-purchases-2026-12-28.md).
//   npm run build:ios, then: node tests/iap-v1.mjs [dist/top-speed-ultra.html] [--only=static,buy,again,edge,sheet]
// `static` reads the Swift plugin, the Xcode project, the scheme, the StoreKit file and the product guide against iap.ts and the
// catalog. The rest drives the built app page with a stand-in for the plugin that keeps Apple's side here, outside the page:
// what the Apple ID owns, what is finished, the sheet's answer, and an App Store that can't be reached. It is not StoreKit, and
// no Swift is compiled: the real sheet, Ask to Buy and refunds need a Mac and a phone (ios-app/README.md step 7).
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(','), want = (g) => !only || only.includes(g);
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const read = (...p) => readFileSync(path.join(ROOT, ...p), 'utf8');
let passed = 0, failed = 0, dead = false;
const check = async (name, fn) => {
  if (dead) { failed++; console.log(`FAIL ${name}: not run, the one before it failed`); return; }
  const t0 = Date.now();
  try { const r = await fn(); passed++; console.log(`PASS ${name}${r ? `: ${r}` : ''} (${Math.round((Date.now() - t0) / 1000)} s)`); }
  catch (e) { failed++; dead = true; console.log(`FAIL ${name}: ${e.message}`); }
};
const ID = 'com.topspeedoc.ultra.', CHAD = ID + 'chad_pack', ULTRA = ID + 'ultra_graphics', PACK = ID + 'founders_package';
// (Ultra graphics is off sale from 2026-12-31, catalog.ts ULTRA_SALE; its own checks here run again when it is back)
const ON = /ULTRA_SALE: boolean = true/.test(read('src/store/catalog.ts')), THREE = ON ? [CHAD, ULTRA, PACK] : [CHAD, PACK], sorted = (a) => [...a].sort(), UL = ON ? ['graphics-ultra'] : [];
const catalog = JSON.parse(read('src/store/catalog.json')), sku = (s) => catalog.find((x) => x.sku === s);
const SKUS = { [CHAD]: 'cast-pack-duo', ...(ON ? { [ULTRA]: 'ultra-graphics' } : {}), [PACK]: 'founders-package' };

if (want('static')) {
  const iap = read('src/store/iap.ts'), swift = read('ios-app/ios/App/App/OCStore.swift'), pbx = read('ios-app/ios/App/App.xcodeproj/project.pbxproj');
  const APP = path.join(ROOT, 'ios-app/ios/App'), scheme = read('ios-app/ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme');
  await check('iap.ts sells what it should, and the Swift plugin answers for the same and no other', () => {
    const bundle = /BUNDLE_ID = '([^']+)'/.exec(iap)[1], map = Object.fromEntries([...iap.matchAll(/^ {2}'([a-z-]+)': `\$\{BUNDLE_ID\}\.([a-z_]+)`/gm)].map((m) => [m[1], `${bundle}.${m[2]}`]));
    for (const [id, s] of Object.entries(SKUS)) assert.equal(map[s], id);
    assert.ok(iap.includes(ON ? 'APP_SALE: readonly string[] = [CHAD_SKU, ULTRA_SKU, FOUNDERS_SKU]' : 'APP_SALE: readonly string[] = [CHAD_SKU, FOUNDERS_SKU]'));
    assert.deepEqual(sorted([...swift.matchAll(/"(com\.[a-z_.]+)"/g)].map((m) => m[1])), sorted(THREE));
  });
  await check('the plugin has every method iap.ts calls, is in every build, takes verified transactions only and listens from launch', () => {
    assert.match(swift, /final class OCStorePlugin: CAPPlugin, CAPBridgedPlugin/); assert.match(swift, /let jsName = "OcStore"/);
    const contract = [.../export interface StoreKitBridge \{([\s\S]*?)\n\}/.exec(iap)[1].matchAll(/^ {2}(\w+)\??\(/gm)].map((m) => m[1]);
    assert.deepEqual(sorted(contract), sorted(['products', 'purchase', 'currentEntitlements', 'sync', 'finish']));
    for (const m of contract) { assert.ok(swift.includes(`CAPPluginMethod(name: "${m}", returnType: CAPPluginReturnPromise)`), m); assert.match(swift, new RegExp(`@objc func ${m}\\(_ call: CAPPluginCall\\)`)); }
    assert.doesNotMatch(swift, /#if|\.environment|sandbox\b(?!,)/); assert.doesNotMatch(swift, /\.unverified/);
    assert.equal([...swift.matchAll(/case \.verified\(let transaction\) = result/g)].length, 4);
    assert.match(swift, /override func load\(\) \{\s*updates = Task[\s\S]*Transaction\.updates[\s\S]*tellPage\(\)/); assert.match(swift, /Event\('ocu:storekit'\)/);
    assert.match(read('ios-app/ios/App/App/OCFileShare.swift'), /super\.capacitorDidLoad\(\)\s*bridge\?\.registerPluginInstance\(OCStorePlugin\(\)\)/);
    const pair = (a, b) => assert.equal(swift.split(a).length, swift.split(b).length, `${a} ${b}`); pair('{', '}'); pair('(', ')'); pair('[', ']');
  });
  await check('the Xcode project compiles OCStore.swift and carries OCUltra.storekit without shipping it; the shared scheme runs with it', () => {
    const src = /isa = PBXSourcesBuildPhase;[\s\S]*?files = \(([\s\S]*?)\);/.exec(pbx)[1], res = /isa = PBXResourcesBuildPhase;[\s\S]*?files = \(([\s\S]*?)\);/.exec(pbx)[1];
    const ref = /(\w{24}) \/\* OCStore\.swift \*\/ = \{isa = PBXFileReference;[^}]*path = OCStore\.swift/.exec(pbx)[1], build = new RegExp(`(\\w{24}) /\\* OCStore\\.swift in Sources \\*/ = \\{isa = PBXBuildFile; fileRef = ${ref} `).exec(pbx)[1];
    assert.ok(src.includes(build)); assert.ok(!/storekit/.test(res)); assert.match(pbx, /isa = PBXFileReference;[^}]*path = OCUltra\.storekit/);
    const defined = [...pbx.matchAll(/^\t\t(\w{24})(?: \/\*.*?\*\/)? = \{/gm)].map((m) => m[1]); assert.equal(new Set(defined).size, defined.length, 'an id twice');
    const group = /504EC3061FED79650016851F \/\* App \*\/ = \{\s*isa = PBXGroup;\s*children = \(([\s\S]*?)\);/.exec(pbx)[1]; assert.match(group, /OCStore\.swift/); assert.match(group, /OCUltra\.storekit/);
    for (const id of scheme.matchAll(/BlueprintIdentifier = "(\w+)"/g)) assert.ok(new RegExp(`${id[1]} /\\* App \\*/ = \\{\\s*isa = PBXNativeTarget`).test(pbx));
    // (Xcode reads it from App.xcodeproj/project.xcworkspace)
    const at = /StoreKitConfigurationFileReference\s+identifier = "([^"]+)"/.exec(scheme)[1]; assert.ok(existsSync(path.join(APP, 'App.xcodeproj', 'project.xcworkspace', at)), at);
    assert.ok(scheme.indexOf('StoreKitConfigurationFileReference') < scheme.indexOf('</LaunchAction>'));
  });
  await check('OCUltra.storekit: the three, one-time, at the catalog\'s US prices, not family shared; products.md says to create those three, within Apple\'s lengths', () => {
    const kit = JSON.parse(read('ios-app/ios/App/App/OCUltra.storekit')), guide = read('ios-app/store/products.md'), create = guide.split('## Do not create')[0];
    assert.deepEqual(sorted(kit.products.map((p) => p.productID)), sorted(THREE)); assert.equal(kit.subscriptionGroups.length + kit.nonRenewingSubscriptions.length, 0);
    assert.deepEqual(sorted(new Set(create.match(/com\.topspeedoc\.ultra\.[a-z_0-9]+/g))), sorted(THREE));
    for (const p of kit.products) {
      const c = sku(SKUS[p.productID]), w = p.localizations[0];
      assert.equal(p.type, 'NonConsumable'); assert.equal(p.displayPrice, (c.price_cents / 100).toFixed(2)); assert.equal(p.familyShareable, false);
      assert.ok(w.displayName.length <= 30 && w.description.length <= 45, w.description);
      const part = create.split('\n## ').find((s) => s.includes('`' + p.productID + '`')); for (const t of [p.referenceName, w.displayName, w.description, '$' + p.displayPrice]) assert.ok(part.includes('`' + t + '`'), `${p.productID}: ${t}`);
    }
  });
  await check('iap.ts has no test wording left for a player', () => assert.doesNotMatch(iap, /['"`][^'"`\n]*(test mode|not connected|sandbox)[^'"`\n]*['"`]/i));
  dead = false;
}

// ------------------------------------------------------------------------------------------- the app page
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = want('buy') || want('again') || want('edge') || want('sheet') || want('review') ? await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' })) : null;
const PRICES = only?.includes('review') ? { [CHAD]: '$12.99', [ULTRA]: '$9.99', [PACK]: '$4.99' } : { [CHAD]: '14,99 €', [ULTRA]: '10,99 €', [PACK]: '5,99 €' };       // (nothing like the US prices, so a US price on the screen is seen)
const day = (d) => new Date(Date.now() - d * 864e5).toISOString();

/** Apple's side: one Apple ID, on however many phones. Answers what OCStore.swift answers */
function appleId() {
  const A = { tx: [], done: new Set(), sheet: 'purchased', reach: true, lag: false, hidden: false, sheets: 0, open: 0, most: 0, calls: [], n: 2000000100, delay: 0 };
  A.charge = (id, more = {}) => { const t = { productId: id, transactionId: String(++A.n), originalId: String(A.n), purchaseDate: new Date().toISOString().replace(/\.\d+Z/, 'Z'), revoked: false, ...more }; A.tx.push({ originalPurchaseDate: t.purchaseDate, ...t }); return A.tx.at(-1); };
  A.refund = (id) => { for (const t of A.tx) if (t.productId === id) t.revoked = true; };
  const down = () => { throw new Error("The App Store can't be reached right now. Nothing was charged."); };
  A.answer = async (op, o) => {
    A.calls.push(op);
    if (op === 'products') { if (!A.reach) down(); return { products: o.ids.filter((i) => THREE.includes(i)).map((id) => ({ id, displayPrice: PRICES[id] })) }; }
    if (op === 'currentEntitlements') { if (A.silent) down(); return { transactions: A.lag || A.hidden ? [] : THREE.map((id) => A.tx.filter((t) => t.productId === id).at(-1)).filter(Boolean) }; }
    if (op === 'finish') { o.ids.forEach((i) => A.done.add(i)); return {}; }
    if (op === 'sync') { if (A.cancelSync) throw Object.assign(new Error('Restore cancelled.'), { code: 'CANCELLED' }); if (!A.reach) down(); A.hidden = false; return {}; }
    if (op !== 'purchase' || !THREE.includes(o.id)) return { status: 'failed', message: 'That item is not in the store.' };
    if (!A.reach) return { status: 'failed', message: "The App Store can't be reached right now. Nothing was charged." };
    A.sheets++; A.most = Math.max(A.most, ++A.open); if (A.delay) await new Promise((r) => setTimeout(r, A.delay)); A.open--;
    if (A.sheet !== 'purchased') return A.sheet === 'failed' ? { status: 'failed', message: "The App Store didn't finish. If you were charged, your item arrives by itself, or tap Restore Purchases." } : { status: A.sheet };
    return { status: 'purchased', transaction: A.charge(o.id, A.stamp), displayPrice: PRICES[o.id] };
  };
  return A;
}
// (served as http://localhost, as the app's own web view does, not opened as a file: this browser forgets what a FILE's page wrote when it is
// opened again, on a page with no game in it too (76 of 151 on a busy machine; 0 of 137 over http), and the purchases check failed by it 2026-12-29)
const HOME = 'http://localhost/index.html';
/** a phone: its own storage. `apple` null: the page without the plugin */
async function phone(apple, { settings = {}, disk = {}, scale = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: scale });
  if (apple) await ctx.exposeFunction('__apple', async (op, o) => { try { return { ok: await apple.answer(op, o) }; } catch (e) { return { error: e.message, code: e.code }; } });
  const book = []; await ctx.exposeFunction('__disk', (x) => { book.push(`${new Date().toISOString().slice(14, 23)} ${x}`); });
  await ctx.addInitScript(({ settings, disk, has }) => {
    if (!localStorage.getItem('t.put')) { localStorage.setItem('t.put', '1'); localStorage.setItem('tsu.settings', JSON.stringify(settings)); localStorage.setItem('ocu.ads.consent', JSON.stringify({ tracking: 'unavailable', personalized: false, umpRequired: false }));
      for (const [k, v] of Object.entries(disk)) localStorage.setItem(k, JSON.stringify(v)); }
    // (what each opening found, and every write of the ledger: said when a check about it fails)
    const say = (x) => window.__disk?.(x).catch(() => 0); say(`opened: ${Object.keys(localStorage).join(' ')} | ${(localStorage.getItem('ocu.store.owned') ?? 'NO LEDGER').length} letters`);
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'ocu.store.owned') say(`written, ${v.length} letters ${v.slice(0, 60)}: ${new Error().stack.split('\n').slice(2, 7).map((l) => l.trim().slice(0, 60)).join(' < ')}`); return set.call(this, k, v); };
    if (!has) return;
    const call = (op) => async (o = {}) => { const r = await window.__apple(op, o); if (r.error) throw Object.assign(new Error(r.error), { code: r.code }); return r.ok; };
    window.Capacitor = { Plugins: { OcStore: Object.fromEntries(['products', 'purchase', 'currentEntitlements', 'finish', 'sync'].map((m) => [m, call(m)])) } };
  }, { settings: { quality: 'low', adaptive: false, ...settings }, disk, has: !!apple });
  await ctx.route(HOME, (r) => r.fulfill({ path: file, contentType: 'text/html' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(420000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  page.on('crash', () => book.push('THE PAGE CRASHED')); browser.on('disconnected', () => book.push('THE BROWSER WENT'));
  const P = { ctx, page, errors, apple, book };
  P.start = async () => { await page.goto(HOME); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 500 }); };
  P.owned = () => page.evaluate(() => (JSON.parse(localStorage.getItem('ocu.store.owned') ?? '{}')['apple-iap']?.items ?? []).map((o) => o.entitlement).sort());
  P.until = (list) => page.waitForFunction((w) => (JSON.parse(localStorage.getItem('ocu.store.owned') ?? '{}')['apple-iap']?.items ?? []).map((o) => o.entitlement).sort().join() === w, sorted(list).join(), { timeout: 30000, polling: 200 }).catch(async () => { throw new Error(`owned: ${(await P.owned()).join()}; wanted ${sorted(list).join()}`); });
  P.garage = () => page.evaluate(() => window.__game.profile.p.vehicles.includes('rossini-scarlatta'));
  P.store = async () => { if (!await page.locator('.mp-more').count()) await page.getByRole('button', { name: 'More', exact: true }).first().click(); await page.getByRole('button', { name: 'Store', exact: true }).click(); await page.waitForSelector('.store-panel'); };
  P.leave = async () => { await page.locator('.store-panel').getByRole('button', { name: /^Back to / }).click(); await page.waitForSelector('.store-panel', { state: 'detached' }); };
  P.locker = async () => (await page.locator('.store-locker').count()) ? page.locator('.store-locker').innerText() : '';   // (no box when there is nothing to put in it)
  /** the item's sheet, up to its Buy button */
  P.sheet = async (s) => {
    await page.locator(`.store-panel [data-sku="${s}"] .store-act button.primary`).click();
    if (s === 'ultra-graphics') await page.locator('.u-sheet .u-acts button', { hasText: /^Buy/ }).click();
    await page.waitForSelector('.store-sheet');
    if (await page.locator('.store-sheet select').count()) { await page.locator('.store-sheet select').selectOption('6'); await page.locator('.store-sheet input[placeholder="YYYY"]').fill('1990'); await page.locator('.store-sheet').getByRole('button', { name: 'Continue' }).click(); }
  };
  P.pay = async () => { await page.locator('.store-sheet .store-check input').check(); await page.locator('#store-iap-buy').click(); return P.said(); };
  P.said = async () => { await page.waitForFunction(() => document.querySelector('.store-sheet .store-err, .store-sheet .store-receipt')); return page.evaluate(() => document.querySelector('.store-sheet .store-err')?.textContent ?? document.querySelector('.store-sheet .store-receipt').innerText.replace(/\s+/g, ' ')); };
  P.close = () => page.locator('.store-sheet [data-sheet-close]').first().click();
  P.restore = async () => { await page.locator('#store-restore').click(); await page.waitForFunction(() => !document.querySelector('#store-restore')?.disabled); return page.locator('.store-note').first().innerText(); };
  P.tell = () => page.evaluate(() => { window.dispatchEvent(new Event('ocu:storekit')); });
  await P.start();
  return P;
}
const CHADS = sku('cast-pack-duo').grants;   // Chad, and the Rovente
const PAINTS = sku('founders-package').grants, EXTRAS = sku('founders-package').founder_grants, FULL = [...PAINTS, ...EXTRAS, 'no-ads'];
const receiptOk = (t, id) => { assert.match(t, /Receipt/i); assert.ok(t.includes(PRICES[id]), t); assert.doesNotMatch(t, /\$|USD|test/i); };
const good = { 'tsu.ultraTry': { v: 1, spent: 180, result: 'ran', told: true } };           // (this phone has shown that it runs Ultra)

if (want('buy')) {
  const A = appleId(), P = await phone(A, { disk: good }), { page } = P;
  await check('nothing is owned at first; the store shows Apple\'s own prices for the three', async () => {
    assert.deepEqual([await P.owned(), await P.garage()], [[], false]); await P.store();
    for (const [id, s] of Object.entries(SKUS)) await page.waitForFunction(([s, p]) => document.querySelector(`.store-panel [data-sku="${s}"] .store-price`)?.textContent === p, [s, PRICES[id]], { timeout: 30000 });
  });
  await check('each Buy button tells a screen reader Apple\'s own price too, never the US one', async () => {
    for (const [id, s] of Object.entries(SKUS)) {
      const b = page.locator(`.store-panel [data-sku="${s}"] .store-act button.primary`); assert.equal(await b.count(), 1, s);
      const label = await b.getAttribute('aria-label'); assert.ok(label?.includes(PRICES[id]), `${s}: ${label}`); assert.doesNotMatch(label, /\$/, s);
    }
  });
  await check('without the 18-or-a-parent box no sheet opens; Cancel on Apple\'s sheet charges and adds nothing', async () => {
    await P.sheet('cast-pack-duo'); await page.locator('#store-iap-buy').click(); assert.match(await P.said(), /Tick the box/); assert.equal(A.sheets, 0);
    A.sheet = 'cancelled'; await page.locator('.store-sheet .store-check input').check(); await page.locator('#store-iap-buy').click(); await page.waitForFunction(() => /cancelled/.test(document.querySelector('.store-sheet .store-err')?.textContent ?? ''));
    assert.match(await P.said(), /cancelled\. Nothing was charged/); assert.deepEqual([A.sheets, await P.owned(), await P.garage()], [1, [], false]);
  });
  await check('the Chad Pack: two quick taps open one sheet; the receipt has Apple\'s price; the car is in the garage at once and the purchase is finished after it was written down', async () => {
    A.sheet = 'purchased'; A.delay = 600; const at = A.sheets;
    await page.evaluate(() => { const b = document.querySelector('#store-iap-buy'); b.click(); b.click(); }); await page.waitForSelector('.store-receipt'); A.delay = 0;
    receiptOk(await P.said(), CHAD); assert.equal(A.sheets, at + 1); assert.equal(A.most, 1); await P.until([...CHADS]); assert.equal(await P.garage(), true);
    assert.ok(A.calls.lastIndexOf('finish') > A.calls.lastIndexOf('purchase')); assert.ok(A.done.has(A.tx[0].transactionId));
    await P.close(); assert.doesNotMatch(await P.locker(), /not in the game yet/); assert.match(await page.locator('.store-chad').innerText(), /owned[\s\S]*See the Rovente/i);
  });
  await check('the Founders Package with Ask to Buy: waiting adds nothing; the parent\'s yes lands while the app is open, with all five finishes, the badge, the frame, the roll and no ads', async () => {
    A.sheet = 'pending'; await P.sheet('founders-package'); assert.match(await P.pay(), /Ask to Buy/); await P.close(); await P.until([...CHADS]);
    A.sheet = 'purchased'; A.charge(PACK); await P.tell(); await P.until([...CHADS, ...FULL]); await page.waitForFunction(() => document.querySelectorAll('.store-locker .store-paint[data-paint]').length === 5);
    const t = await P.locker(); assert.match(t, /On your run cards: Founder '26, Founders run-card frame/i); assert.ok(A.done.has(A.tx[1].transactionId));
  });
  await check('each of the five finishes goes on the car and stays on it', async () => {
    const car = await page.evaluate(() => window.__game.profile.p.car);
    for (const p of PAINTS) { await page.locator(`.store-locker [data-paint="${p}"]`).click(); assert.equal(await page.evaluate((c) => JSON.parse(localStorage.getItem('ocu.store.equipped')).paint[c], car), p); assert.equal(await page.locator(`.store-locker [data-paint="${p}"]`).getAttribute('aria-pressed'), 'true'); }
  });
  await check('the Founder \'26 badge is on the player\'s profile (its Club card), and nothing names a Founders roll, which the game doesn\'t have', async () => {
    assert.doesNotMatch(await page.locator('.store-panel').evaluate((e) => e.textContent), /Founders roll/i); assert.match(await page.locator('.fp-perks').innerText(), /profile and run cards/i); await P.leave();
    if (!await page.locator('.mp-more').count()) await page.getByRole('button', { name: 'More', exact: true }).first().click(); await page.locator('.mp-more button', { hasText: /^Profile/ }).click(); await page.locator('.panel.profile .club-tab').click();
    assert.match(await page.locator('.driver-card header .driver-founder').innerText(), /founder .26/i); const shot = process.argv.find((x) => x.startsWith('--shots='))?.slice(8); if (shot) await page.locator('.driver-card').screenshot({ path: path.join(shot, 'profile-founder.png') });
    await page.locator('.nx-t [data-tab="more"]').click(); await page.waitForSelector('.panel.profile', { state: 'detached' }); await P.store();
  });
  if (!ON) await check('Ultra graphics is nowhere: no card, no graphics choice, no price, no lock and no free try in Settings', async () => {
    assert.equal(await page.locator('.store-panel [data-sku="ultra-graphics"]').count(), 0); assert.doesNotMatch(await page.locator('.store-panel').evaluate((e) => e.textContent), /Ultra graphics|sold separately/i); await P.leave();
    await page.locator('button[aria-label="Settings"]:visible, .ptile:has-text("Settings"):visible').first().click(); const tab = page.locator('.s-tab:has-text("Graphics"):visible'); if (await tab.count()) await tab.click(); else await page.locator('.s-pick select').selectOption('graphics');
    await page.waitForSelector('#set-graphics'); assert.equal(await page.locator('.seg[data-ultra], .seg[aria-label="Graphics"]').count(), 0); const t = await page.locator('#set-graphics').evaluate((e) => e.textContent); assert.doesNotMatch(t, /add-on|free try|Retro Low|draw distance|\$|€/i); assert.equal(await page.evaluate(() => window.__game.settings.quality), 'low');
    if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, 'settings-graphics.png') }); }
    await page.getByRole('button', { name: 'Done', exact: true }).click(); await page.waitForSelector('#set-graphics', { state: 'detached' }); await P.store();
  });
  if (ON) await check('Ultra graphics: bought from its sheet at Apple\'s price, and owned', async () => {
    await P.sheet('ultra-graphics'); receiptOk(await P.pay(), ULTRA); await P.until([...CHADS, 'graphics-ultra', ...FULL]); await P.close(); await page.waitForSelector('.u-sheet', { state: 'detached' });
    assert.match(await page.locator('.store-item[data-sku="ultra-graphics"]').innerText(), /owned/i);
  });
  await check('nothing is given or sold twice: every Buy is gone, Restore changes nothing, no row is there twice', async () => {
    const before = await P.owned(), n = A.sheets; assert.match(await P.restore(), new RegExp(`${THREE.length} purchases restored`)); await P.tell(); await page.waitForTimeout(500);
    assert.deepEqual(await P.owned(), before); assert.equal(new Set(before).size, before.length); assert.equal(await page.locator('.store-panel [data-sku="cast-pack-duo"] .store-act button.primary, .store-panel [data-sku="founders-package"] .store-act button.primary, .store-panel [data-sku="ultra-graphics"] .store-act button').count(), 0); assert.equal(A.sheets, n);
  });
  await check('closed and opened again with no connection and no App Store: all of it is there, and Ultra is drawn only where it is owned', async () => {
    A.reach = false; A.silent = true; await P.ctx.setOffline(true); await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('tsu.settings')); localStorage.setItem('tsu.settings', JSON.stringify({ ...s, quality: 'ultra', style: 'standard', qualityChosen: true })); }); await P.start();
    { const has = await P.owned(), want = sorted([...CHADS, ...UL, ...FULL]); if (has.join() !== want.join()) console.log(await page.evaluate(() => JSON.parse(localStorage.getItem('tsu.settings') ?? '{}').quality) !== 'ultra' ? '  (this browser lost the whole disk, the setting this test wrote a moment ago too)' : '  (only the ledger is wrong: the game)'); if (has.join() !== want.join()) console.log(`  the ledger's story:\n    ${P.book.slice(-14).join('\n    ')}\n    now: ${await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage).map(([k, v]) => [k, v.slice(0, 90)]))))}`); assert.deepEqual(has, want); } assert.equal(await P.garage(), true); assert.equal(await page.evaluate(() => window.__game.settings.quality), ON ? 'ultra' : 'low');
    await P.store(); assert.match(await P.restore(), /could not be reached/); assert.equal((await P.owned()).length, FULL.length + CHADS.length + UL.length); assert.equal(await page.locator('.store-locker .store-paint[data-paint]').count(), 5); await P.leave();
  });
  await check('refunds by Apple, while the app is open: the item goes at once (Ultra back to Retro Low, the finish off the car), the others stay', async () => {
    A.reach = true; A.silent = false; await P.ctx.setOffline(false);
    if (ON) A.refund(ULTRA); await P.tell(); await P.until([...CHADS, ...FULL]); await page.waitForFunction(() => window.__game.settings.quality === 'low');
    A.refund(PACK); await P.tell(); await P.until([...CHADS]); await P.store(); assert.equal(await page.locator('.store-locker .store-paint[data-paint]').count(), 0); assert.equal(await P.garage(), true); await P.leave();
    A.refund(CHAD); await P.tell(); await P.until([]); assert.equal(await P.garage(), false);
  });
  await check('bought again after the refund: it is back', async () => { await P.store(); await P.sheet('cast-pack-duo'); receiptOk(await P.pay(), CHAD); await P.until([...CHADS]); assert.equal(await P.garage(), true); await P.close(); });
  await check('no page errors (buy)', () => assert.deepEqual(P.errors, [])); await P.ctx.close(); dead = false;
}

if (want('again')) {
  const A = appleId(); A.charge(CHAD); if (ON) A.charge(ULTRA); A.charge(PACK); A.hidden = true; const P = await phone(A), { page } = P;
  await check('a new iPhone: Restore Purchases closed without signing in changes nothing; done, all three are back with everything in them', async () => {
    assert.deepEqual(await P.owned(), []); await P.store(); A.cancelSync = true; assert.match(await P.restore(), /Restore cancelled/); assert.deepEqual(await P.owned(), []);
    A.cancelSync = false; assert.match(await P.restore(), new RegExp(`${THREE.length} purchases restored`)); await P.until([...CHADS, ...UL, ...FULL]); assert.equal(await P.garage(), true); await P.leave();
  });
  await check('the car from the store drives: chosen in the menu, on the road in Free Drive', async () => {
    await page.locator('.nx-t [data-tab="race"]').click(); await page.locator('.mp-car[data-car="rossini-scarlatta"]').click(); await page.waitForFunction(() => window.__game.carId === 'rossini-scarlatta');
    await page.getByRole('radio', { name: /Free Drive/ }).click(); await page.getByRole('button', { name: /^Start run$/ }).click(); await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 500 });
    const v = await page.evaluate(() => { const g = window.__game; g.skipIntro?.(); g.fastForward(4, { throttle: 1 }, 20); return { car: g.driving, edition: g.hypercarEdition }; }); assert.deepEqual(v, { car: 'rossini-scarlatta', edition: null });
  });
  await check('no page errors (again)', () => assert.deepEqual(P.errors, [])); await P.ctx.close();
  dead = false; const L = appleId(), WAS = '2027-03-30T12:00:00Z'; L.charge(PACK, { purchaseDate: '2027-05-01T12:00:00Z', originalPurchaseDate: WAS }); const Q = await phone(L, { settings: { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true } });
  await check('a clean install finds the Founders Package by itself, with no tap. Bought by March 31, 2027 and restored in May it keeps the badge, the frame and the roll; bought in April it is the five finishes', async () => {
    await Q.until(FULL); L.tx = []; L.charge(PACK, { purchaseDate: '2027-04-02T12:00:00Z' }); await Q.tell(); await Q.until([...PAINTS, 'no-ads']);
  });
  if (ON) await check('Ultra saved as the choice but not owned is drawn as Retro Low; owned, it is drawn at once', async () => {
    const q = () => Q.page.evaluate(() => window.__game.settings.quality); assert.equal(await q(), 'low'); L.charge(ULTRA); await Q.tell(); await Q.page.waitForFunction(() => window.__game.settings.quality === 'ultra');
  });
  await Q.ctx.close(); dead = false;
}

if (want('edge')) {
  const A = appleId(), P = await phone(A), { page } = P;
  await check('Apple\'s list is a moment behind: the new item is there all the same, and a check that comes in between doesn\'t take it away', async () => {
    A.lag = true; await P.store(); await P.sheet('founders-package'); receiptOk(await P.pay(), PACK); await P.until(FULL); await P.tell(); await page.waitForTimeout(500); await P.until(FULL); await P.close();
    A.lag = false; await P.tell(); await page.waitForTimeout(500); await P.until(FULL); A.refund(PACK); await P.tell(); await P.until([]);
  });
  await check('the App Store can\'t be reached, or doesn\'t finish: said plainly, nothing is added', async () => {
    A.reach = false; await P.sheet('cast-pack-duo'); assert.match(await P.pay(), /The App Store can.t be reached right now\. Nothing was charged\./); A.reach = true; A.sheet = 'failed'; await page.locator('#store-iap-buy').click();
    await page.waitForFunction(() => /didn.t finish/.test(document.querySelector('.store-sheet .store-err')?.textContent ?? '')); assert.deepEqual(await P.owned(), []);
  });
  await check('the App Store goes quiet right after the payment: the new item is kept, and so is what was there', async () => {
    const was = ON ? UL : FULL; A.charge(ON ? ULTRA : PACK); await P.tell(); await P.until(was); A.sheet = 'purchased'; A.silent = true; await page.locator('#store-iap-buy').click(); await page.waitForSelector('.store-receipt'); await P.until([...CHADS, ...was]); assert.equal(await P.garage(), true); await P.close();
  });
  await check('no page errors (edge)', () => assert.deepEqual(P.errors, [])); await P.ctx.close(); dead = false;
  const N = await phone(null);
  await check('without the plugin nothing can be bought: "The App Store can\'t be reached right now. Nothing was charged."', async () => {
    await N.store(); await N.sheet('founders-package'); assert.match(await N.pay(), /^The App Store can.t be reached right now\. Nothing was charged\.$/); await N.close(); assert.match(await N.restore(), /can.t be reached right now, so nothing was restored/); assert.deepEqual(await N.owned(), []);
  });
  await N.ctx.close();
}
// The three pictures App Store Connect asks for, one an item (--only=review --shots=<folder>; not part of a plain run)
if (only?.includes('review') && shots) {
  dead = false; mkdirSync(shots, { recursive: true }); const P = await phone(appleId(), { disk: good, scale: 1290 / 430 }), { page } = P; await page.setViewportSize({ width: 430, height: 932 });
  await check('a picture of each item with its price', async () => {
    await P.store(); await page.waitForTimeout(2500);
    for (const s of ['cast-pack-duo', 'founders-package', ...(ON ? ['ultra-graphics'] : [])]) {
      const card = page.locator(`.store-panel [data-sku="${s}"]`).first(); await card.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(1500);
      if (s === 'ultra-graphics') { await card.locator('.store-act button.primary').click(); await page.waitForSelector('.u-sheet'); await page.waitForTimeout(2500); }
      await page.screenshot({ path: path.join(shots, `review-${s}.png`) });
    }
  });
  await P.ctx.close();
}
// The Ultra sheet's own Restore (Apple asks for one wherever a non-consumable is sold, and the sheet sells Ultra): the same
// PAYMENTS.restore() as the Store's "Restore Purchases", from Settings > Graphics, with nothing bought on this iPhone.
if (ON && want('sheet')) {
  dead = false; const A = appleId(); A.charge(ULTRA); A.hidden = true;
  const P = await phone(A, { settings: { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true }, disk: good }), { page } = P;
  const sheet = page.locator('.u-sheet'), btn = sheet.locator('button.u-restore'), done = () => page.waitForFunction(() => !document.querySelector('.u-sheet button.u-restore') || document.querySelector('.u-sheet button.u-restore').textContent === 'Restore purchases');
  await check('the Ultra sheet on a new iPhone: Apple\'s price, Buy and "Restore purchases" under it, a real button big enough for a finger, and no word about testing', async () => {
    assert.deepEqual(await P.owned(), []);
    await page.locator('button[aria-label="Settings"]:visible, .ptile:has-text("Settings"):visible').first().click(); const tab = page.locator('.s-tab:has-text("Graphics"):visible'); if (await tab.count()) await tab.click(); else await page.locator('.s-pick select').selectOption('graphics');
    await page.locator('.seg[data-ultra="locked"] button').nth(1).click(); await sheet.waitFor(); await page.waitForFunction((p) => document.querySelector('.u-sheet .u-price b')?.textContent === p, PRICES[ULTRA], { timeout: 30000 });
    const text = await sheet.innerText(); assert.match(text, /Paid with your Apple ID/); assert.doesNotMatch(text, /test|\$|sign in|email/i); assert.equal(await sheet.getByRole('button', { name: /^Buy/ }).count(), 1);
    assert.equal(await btn.count(), 1); assert.equal(await btn.innerText(), 'Restore purchases'); assert.equal(await btn.isEnabled(), true);
    const b = await btn.boundingBox(), v = page.viewportSize(); await btn.scrollIntoViewIfNeeded(); assert.ok(b.height >= 44 && b.width >= 44, `${b.width}x${b.height}`); assert.ok(b.x >= 0 && b.x + b.width <= v.width, JSON.stringify(b));
    if (shots) { mkdirSync(shots, { recursive: true }); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); await btn.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(shots, 'sheet.png') }); }
    return `${Math.round(b.width)}x${Math.round(b.height)}`;
  });
  await check('Restore closed without signing in to the App Store: said so, nothing given, the sheet still sells', async () => {
    A.cancelSync = true; await btn.click(); await done(); assert.match(await sheet.locator('.u-note').innerText(), /^Restore cancelled\. The items on this device stay as they were\.$/);
    assert.deepEqual(await P.owned(), []); assert.equal(await sheet.getByRole('button', { name: /^Buy/ }).count(), 1); assert.equal(await sheet.locator('.store, input:not([type="range"])').count(), 0, 'no email sign-in in the app');
  });
  await check('the App Store out of reach: said so honestly, nothing given', async () => {
    A.cancelSync = false; A.reach = false; await btn.click(); await done(); const t = await sheet.locator('.u-note').innerText(); assert.match(t, /^The App Store could not be reached\. The items on this device still work offline\.$/); assert.deepEqual(await P.owned(), []); A.reach = true;
  });
  await check('Restore from the sheet: Ultra is back from the Apple ID, drawn at once, and the sheet says owned with no Buy and no price', async () => {
    const n = A.sheets; await btn.click(); await P.until(['graphics-ultra']); await page.waitForFunction(() => document.querySelector('.u-sheet')?.dataset.owned === 'true');
    const text = await sheet.innerText(); assert.match(text, /Owned\./); assert.match(text, /Ultra graphics is yours\. Restored\./); assert.doesNotMatch(text, /Buy|Restore purchases|test/i); assert.ok(!text.includes(PRICES[ULTRA]), text);
    assert.ok(A.calls.includes('sync'), A.calls.join()); assert.equal(A.sheets, n, 'no payment sheet'); await page.waitForFunction(() => !window.__game.switching && window.__game.settings.quality === 'ultra', null, { polling: 250 });
    await sheet.getByRole('button', { name: 'Use Ultra' }).click(); await sheet.waitFor({ state: 'detached' }); assert.equal(await page.locator('.seg[data-ultra="locked"]').count(), 0, 'the lock is gone in Settings');
  });
  await check('no page errors (sheet)', () => assert.deepEqual(P.errors, [])); await P.ctx.close();
}
await browser?.close();
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
