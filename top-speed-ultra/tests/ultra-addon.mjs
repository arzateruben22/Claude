// The Ultra graphics add-on (owner, 2026-12-21; owner-refs/briefs/ultra-graphics-addon-2026-12-21.md): the one gate every
// route to the Ultra picture asks, buying, owning, refunding and restoring it by itself and with the Founder Edition in
// every order, on the web and in the app, the free try, and which devices are sold it. No browser: the game's own modules,
// bundled, with the server and Apple answered here. The server's own proofs are server/supabase/tests/founder-run.mjs; the
// screens and the same-drive trace are tests/ultra-addon-page.mjs.   Run: node tests/ultra-addon.mjs
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
{ const { readFileSync: r } = await import('node:fs'); if (!/ULTRA_SALE: boolean = true/.test(r(new URL('../src/store/catalog.ts', import.meta.url), 'utf8')) && !process.argv.includes('--anyway')) { console.log('NOT RUN: Ultra graphics is off sale (catalog.ts ULTRA_SALE, 2026-12-31). These are its checks for when it is back; --anyway runs them.'); process.exit(0); } }
const root = fileURLToPath(new URL('..', import.meta.url));
let passed = 0, failed = 0;
const check = async (name, fn) => {
  try { const n = await fn(); passed++; console.log(`PASS  ${name}${n ? `  ${n}` : ''}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}  ${String(e.stack ?? e).split('\n').slice(0, 6).join(' | ')}`); }
};
const bundles = new Map();
/** one page load of the game's modules (they share their state, as in the game): web or app, test, live or public */
async function load({ ios = false, env = {} } = {}) {
  const key = JSON.stringify([ios, env]);
  if (!bundles.has(key)) {
    const names = { ultra: 'store/ultra', ents: 'store/entitlements', payments: 'store/payments', iap: 'store/iap', account: 'store/account', catalog: 'store/catalog', settings: 'game/settings', venues: 'game/venues', budget: 'game/render/budget', bar: 'onfoot/venues/sportsbar/ultra', bus: 'store/bus', cloud: 'ultra/cloud' };
    const r = await build({ stdin: { contents: Object.entries(names).map(([k, p]) => `export * as ${k} from './src/${p}';`).join('\n'), resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent',
      define: { 'import.meta.env': JSON.stringify({ VITE_PUBLIC_BUILD: 'false', ...env }), __IOS_APP__: String(ios), __OUR_TESTS__: 'true', __SAYS_TEST__: 'true' }, external: ['three'], loader: { '.webp': 'empty', '.png': 'empty', '.css': 'empty' } });
    bundles.set(key, r.outputFiles[0].text);
  }
  return import('data:text/javascript;base64,' + Buffer.from(bundles.get(key) + `\n// ${Math.random()}`).toString('base64'));
}
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
/** a device: its storage; `open` is a page on it (a reload, a second tab) at an address */
function device(phone = false) {
  const disk = store();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: phone ? 'iPhone' : 'desktop', maxTouchPoints: 0 } });
  delete globalThis.webkit; delete globalThis.Capacitor;
  const open = async (search = '', how = {}) => {
    globalThis.localStorage = disk; globalThis.sessionStorage = store();
    globalThis.location = { protocol: 'https:', origin: 'https://play.example', pathname: '/', search, hash: '', href: 'https://play.example/' + search, assign() {} };
    globalThis.history = { replaceState() {} };
    return load(how);
  };
  return { disk, open, put: (k, v) => disk.setItem(k, JSON.stringify(v)), get: (k) => JSON.parse(disk.getItem(k)) };
}
const LIVE = { env: { VITE_PAYMENTS_LIVE: 'true', VITE_SUPABASE_URL: 'https://db.example', VITE_SUPABASE_ANON_KEY: 'sb_publishable_test' } };
const APP = { ios: true, env: { VITE_PUBLIC_BUILD: 'true' } };
const U = 'graphics-ultra', ADDON = 'ultra-graphics', FOUNDER = 'hypercar-founder', REGULAR = 'hypercar-regular';
const CARD = { number: '4242 4242 4242 4242', expiry: '12/39', cvc: '123' };
const row = (entitlement, sku, serial = null) => ({ entitlement, sku, granted_at: '2027-01-01', serial });
/** signed in, live, with what the server says they own right now */
async function live(d, rows, search = '') {
  d.put('ocu.store.session', { userId: 'u1', email: 'p@example.com', test: false, since: 1, accessToken: 'at', refreshToken: 'rt', expiresAt: Date.now() + 9e6 });
  globalThis.fetch = async () => { if (rows.v === 'offline') throw new TypeError('offline'); return Response.json(rows.v); };
  const G = await d.open(search, LIVE); return G;
}
const drawn = (G, s) => { const v = G.ultra.graphicsFor(s ?? G.settings.loadSettings()); return `${v.quality} ${v.style}`; };
const RETRO = 'low retro', ULTRA = 'ultra standard';

console.log('one product, one price');
await check('$9.99, once, for everybody who isn\'t a founder: one line in the catalogue, the same on the server and in the App Store list; only it and the Founder Edition grant Ultra', async () => {
  const G = await device().open(), it = G.catalog.skuById(ADDON);
  assert.deepEqual([it.name, it.price_cents, it.mode, it.grants, it.kind, it.listed], ['Ultra graphics', 999, 'payment', [U], 'graphics', undefined]); assert.ok(G.catalog.saleState(it).ok); assert.ok(G.catalog.STORE_LIST.some((s) => s.sku === ADDON));
  assert.deepEqual(G.catalog.CATALOG.filter((s) => [...s.grants, ...(s.founder_grants ?? [])].includes(U)).map((s) => s.sku).sort(), [FOUNDER, ADDON].sort());
  const srv = JSON.parse(readFileSync(root + 'server/supabase/functions/_shared/catalog.json', 'utf8')).skus.find((s) => s.sku === ADDON); assert.equal(srv.price_cents, 999); assert.deepEqual(srv.grants, [U]);
  assert.equal(G.iap.IAP_PRODUCTS[ADDON], 'com.topspeedoc.ultra.ultra_graphics');
  // written in one place: no source file says the add-on's price
  const files = (d) => readdirSync(d).flatMap((f) => { const p = d + '/' + f; return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });
  for (const f of ['src/store/ultra.ts', 'src/ui/UltraSheet.tsx', 'src/ui/Settings.tsx']) assert.doesNotMatch(readFileSync(root + f, 'utf8'), /9\.99\b(?! for the price)|\$4\.99/, f);
  for (const f of files(root + 'src')) assert.doesNotMatch(readFileSync(f, 'utf8'), /[Uu]ltra graphics[^\n]*\$\d/, f);
});

console.log('\nlocked: every route ends on Retro Low');
await check('a saved Ultra, the internal High preset, a cloud save, a graphics check that picked Ultra: drawn as Retro Low, with the choice kept as it was saved', async () => {
  const d = device(), rows = { v: [] };
  for (const [quality, style] of [['ultra', 'standard'], ['high', 'standard'], ['ultra', 'retro'], ['high', 'retro']]) {
    d.put('tsu.settings', { v: 9, quality, style, qualityChosen: true }); d.put('tsu.bench', { v: 1, quality: 'ultra', scale: 1, target: 60, at: '', rounds: [] });
    const G = await live(d, rows); assert.equal(drawn(G), RETRO, quality + ' ' + style); assert.equal(G.settings.loadSettings().quality, quality, 'the choice is kept'); assert.equal(d.get('tsu.settings').quality, quality);
    assert.equal(G.ultra.graphicsFor(G.settings.loadSettings()).look, G.settings.lookFor('retro'));
  }
  const G = await live(d, rows); for (const q of ['low', 'medium']) { const s = { ...G.settings.defaults(), quality: q }; assert.equal(G.ultra.graphicsFor(s), s, q + ' is nobody\'s add-on: untouched'); }
});
await check('the owner flag, saved by hand in a live build, the test switch and the address open nothing: ?ultra=1, ?quality=ultra, #owner, tsu.owner, tsu.ultraLock', async () => {
  const d = device(); d.put('tsu.settings', { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true, owner: true }); d.put('tsu.owner', 1); d.put('tsu.ultraLock', false);
  for (const search of ['', '?ultra=1', '?quality=ultra', '?quality=ultra&ultra=1', '?ultra=open']) { const G = await live(d, { v: [] }, search); assert.equal(G.ultra.ultraAllowed(), false, search); assert.equal(drawn(G), RETRO); assert.deepEqual(G.bar.ultraEntitlement(), { unlocked: false, by: null }, 'the walking pages'); assert.equal(G.settings.ownerAllowed(), false); }
});
await check('the walking pages: both ask the same gate before they draw, where the game sends its own quality and where the address does; mounted from the game a locked Ultra is Low', async () => {
  const lot = readFileSync(root + 'src/onfoot/main.ts', 'utf8'), bar = readFileSync(root + 'src/onfoot/venues/sportsbar/main.ts', 'utf8');
  // The game's own quality and the address's come in as one set of options (embed.ts, optionsToParams: the game's word wins), and that one
  // value is asked at the gate before the renderer is made. After that a page's quality changes in one place only, applyQuality.
  const sets = (src) => [...src.matchAll(/(?<![\w.])quality(?:: Quality)? = ([^=\n][^\n]*)/g)].map((m) => m[1]), before = (src, a, b) => { const i = src.search(a), j = src.search(b); assert.ok(i >= 0 && j > i, `${a} comes before ${b}`); };
  assert.match(lot, /const q = optionsToParams\(o, o\.html \? '' : location\.search\);\s*const requested = asQuality\(q\.get\('quality'\)\);/);
  before(lot, /let quality: Quality = requested === 'ultra' && !ultraEntitlement\(\)\.unlocked \? 'low' :/, /new THREE\.WebGLRenderer/);
  assert.deepEqual(sets(lot).map((x) => x.slice(0, 24)), ["requested === 'ultra' && ", 'qq; setLotNeonLook(lotNe'].map((x) => x.slice(0, 24)), 'the lot: the gate at the start, then applyQuality, and nothing else sets it');
  assert.match(lot, /hud\.onQuality = \(qq\) => \{ if \(qq === 'ultra' && !ultraEntitlement\(\)\.unlocked\)/); assert.match(lot, /setQuality\(qq: Quality\) \{[^\n]*if \(qq === 'ultra' && !ultraEntitlement\(\)\.unlocked\) throw/);
  assert.match(bar, /const q = optionsToParams\(options, options\.html \? '' : location\.search\);\s*const entitlement = ultraEntitlement\(\);\s*let ultraUnlocked = entitlement\.unlocked;/);
  before(bar, /let quality: Quality = asQuality\(q\.get\('quality'\)\) \?\? [^\n]*\n\s*if \(quality === 'ultra' && !ultraUnlocked\) quality = 'low';/, /new THREE\.WebGLRenderer/);
  assert.deepEqual(sets(bar).map((x) => x.slice(0, 7)), ['asQuali', "'low'; ", 'qq;'], 'the bar: the same');
  assert.deepEqual([...bar.matchAll(/(?<![\w.])ultraUnlocked = ([^\n;]*)/g)].map((m) => m[1]), ['entitlement.unlocked'], 'only the gate opens it');
  for (const how of [/hud\.onQuality = \(q0\) => \{[^\n]*if \(qq === 'ultra' && !ultraUnlocked\)/, /setQuality\(q0: Quality \| 'high'\) \{[^\n]*if \(qq === 'ultra' && !ultraUnlocked\) throw/, /switchSheet\(qq: Quality\) \{ if \(qq === 'ultra' && !ultraUnlocked\) throw/]) assert.match(bar, how);
  const G = await live(device(), { v: [] }), s = G.ultra.graphicsFor({ ...G.settings.defaults(), quality: 'ultra' }); assert.equal(G.venues.venueQuality(s.quality, true), 'low');
});
await check('coming back after a phone ran out of memory: the mark is read once, remembered, and the device is never offered the add-on; closing the page isn\'t taken for a crash', async () => {
  const d = device(true); let G = await d.open(); globalThis.document = { hidden: false };   // (the mark notes whether the page was in front of the player)
  try { G.budget.armGpuRisk('ultra', 'test'); G = await d.open('?ultra=locked'); let r = G.budget.takeGpuRisk(); assert.equal(r.quality, 'ultra'); assert.ok(!r.left); G.ultra.noteCrash(); assert.equal(G.ultra.ultraFit(), 'crashed'); assert.equal(G.budget.takeGpuRisk(), null);
  G.budget.armGpuRisk('ultra', 'test'); G.budget.leaveGpuRisk(true); assert.equal(G.budget.takeGpuRisk(), null, 'a page the player put away'); G.budget.armGpuRisk('ultra', 'test'); G.budget.leaveGpuRisk(true); G.budget.leaveGpuRisk(false); assert.equal(G.budget.takeGpuRisk().quality, 'ultra', 'put away, then back in front of the player when it died'); } finally { delete globalThis.document; }
  for (const [at, fit, why] of [['', 'crashed', 'a check with no date proves nothing'], ['2026-01-01T00:00:00Z', 'crashed', 'an earlier check doesn\'t undo it'], [new Date(Date.now() + 1000).toISOString(), 'good', 'a later one that passes in Ultra does']]) { d.put('tsu.bench', { v: 1, quality: 'ultra', scale: 1, target: 60, at, rounds: [] }); assert.equal((await d.open('?ultra=locked')).ultra.ultraFit(), fit, why); }
});
await check('a page that died once with the mark up may be the player closing the game: the free try keeps its seconds and nothing is refused; the second time is a crash; a clean try answers the first', async () => {
  const die = async (d) => { const G = await d.open('?ultra=locked'); globalThis.document = { hidden: false }; try { G.budget.armGpuRisk('ultra', 'test'); const H = await d.open('?ultra=locked'); if (H.budget.takeGpuRisk()) H.ultra.noteCrash(false); return H.ultra; } finally { delete globalThis.document; } };
  const d = device(true); let U = (await d.open('?ultra=locked')).ultra; U.startTry(); U.spendTry(60); U = await die(d); assert.deepEqual([U.ultraFit(), U.crashedOnce(), Math.round(U.tryLeft()), U.canTry(), U.tryResult()], ['struggles', true, 120, true, null]);
  U.startTry(); U.spendTry(400); assert.deepEqual([U.ultraFit(), U.crashedOnce()], ['good', false], 'the rest of the try ran clean'); U = await die(d); assert.equal(U.ultraFit(), 'struggles'); U = await die(d); assert.equal(U.ultraFit(), 'crashed');
  const e = device(true); U = (await e.open('?ultra=locked')).ultra; U.startTry(); U.spendTry(60); await die(e); U = await die(e); assert.deepEqual([U.ultraFit(), U.tryLeft(), U.tryResult(), U.canTry()], ['crashed', 0, 'crashed', false]);
  // the game put in the background and then swiped away: the page is told it is hidden, and nothing after that
  const f = device(true), G = await f.open('?ultra=locked'); globalThis.document = { hidden: false }; try { G.budget.armGpuRisk('ultra', 'test'); globalThis.document.hidden = true; G.budget.leaveGpuRisk(document.hidden); const H = await f.open('?ultra=locked'); assert.equal(H.budget.takeGpuRisk(), null); assert.equal(H.ultra.ultraFit(), 'unchecked'); } finally { delete globalThis.document; }
  assert.match(readFileSync(root + 'src/ui/App.tsx', 'utf8'), /seen = \(\) => leaveGpuRisk\(document\.hidden\);[\s\S]{0,160}addEventListener\('visibilitychange', seen\)/);
  f.put('tsu.ultraTry', { v: 1, spent: 180, result: 'crashed', crash: true }); assert.equal((await f.open('?ultra=locked')).ultra.ultraFit(), 'struggles', 'a record from before counts one');
});
await check('today\'s builds: open to everybody; the test switch locks it (saved, or in the address), and unlocks it again; a public build has neither the switch nor the lock', async () => {
  const d = device(); d.put('tsu.settings', { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true });
  let G = await d.open(); assert.equal(drawn(G), ULTRA); assert.equal(G.bar.ultraEntitlement().unlocked, true);
  G.ultra.setTestLock(true); assert.equal(drawn(G), RETRO); G = await d.open(); assert.equal(drawn(G), RETRO, 'after a reload'); G.ultra.setTestLock(false); assert.equal(drawn(G), ULTRA);
  assert.equal(drawn(await d.open('?ultra=locked')), RETRO);
  d.put('tsu.ultraLock', true); G = await d.open('?ultra=locked', { env: { VITE_PUBLIC_BUILD: 'true' } }); assert.equal(drawn(G), ULTRA); G.ultra.setTestLock(true); assert.equal(G.ultra.testLock(), false);
});

console.log('\nowned');
await check('bought: it applies at once to the choice the player made; signed out, Retro Low at once; signed in again, back; offline, this device keeps what it knew', async () => {
  const d = device(), rows = { v: [] }; d.put('tsu.settings', { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true });
  const G = await live(d, rows); assert.equal(drawn(G), RETRO); let told = 0; G.bus.onStoreChange(() => told++);
  rows.v = [row(U, ADDON)]; assert.ok((await G.ents.restore()).ok); assert.equal(drawn(G), ULTRA); assert.ok(told > 0, 'the game is told'); assert.equal(G.bar.ultraEntitlement().unlocked, true);
  rows.v = 'offline'; assert.equal((await G.ents.restore()).ok, false); assert.equal(drawn(G), ULTRA); assert.equal(drawn(await live(d, rows)), ULTRA, 'offline, after a reload');
  const H = await live(d, rows); await H.account.signOut(); assert.equal(drawn(H), RETRO); assert.equal(H.settings.loadSettings().quality, 'ultra');
  rows.v = [row(U, ADDON)]; const K = await live(d, rows); await K.ents.restore(); assert.equal(drawn(K), ULTRA);
});
await check('refunded: Retro Low the next time the server is read; a player who chose Retro Low stays on it when they buy', async () => {
  const d = device(), rows = { v: [row(U, ADDON)] }; d.put('tsu.settings', { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true });
  const G = await live(d, rows); await G.ents.restore(); assert.equal(drawn(G), ULTRA); rows.v = []; await G.ents.restore(); assert.equal(drawn(G), RETRO);
  d.put('tsu.settings', { v: 9, quality: 'low', style: 'retro', qualityChosen: true }); rows.v = [row(U, ADDON)]; const H = await live(d, rows); await H.ents.restore(); assert.equal(drawn(H), RETRO); assert.equal(H.ultra.ultraAllowed(), true);
});
await check('the test card buys it, once; a second one is refused before any card is read; under 13, or with no guardian\'s yes, it isn\'t sold', async () => {
  const d = device(); let G = await d.open('?ultra=locked'); d.put('tsu.settings', { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true });
  const buy = (sku, adultOrGuardian = true) => G.payments.checkout({ sku, adultOrGuardian, garage: [] }, CARD);
  G.account.answerAge(new Date().getFullYear() - 9, 1); assert.match((await buy(ADDON)).message, /13 and over/);
  G.account.answerAge(1990, 6); assert.equal((await buy(ADDON)).code, 'auth'); await G.account.requestLink('p@example.com');
  assert.match((await buy(ADDON, false)).message, /parent or guardian/); assert.equal(G.ultra.ultraOwned(), false);
  const r = await buy(ADDON); assert.equal(r.ok, true); assert.equal(r.receipt.amount_cents, 999); assert.deepEqual(r.receipt.grants, [U]); assert.equal(drawn(G), ULTRA);
  assert.match((await buy(ADDON)).message, /already have Ultra graphics/); G = await d.open('?ultra=locked'); assert.equal(drawn(G), ULTRA, 'after a reload');
});
await check('test purchases with the Founder Edition, both orders: Ultra then founder is $24.99 and Ultra stays; founder first has Ultra, and is never sold it', async () => {
  for (const order of [[ADDON, FOUNDER], [FOUNDER, ADDON]]) {
    const d = device(), G = await d.open('?ultra=locked'); G.account.answerAge(1990, 6); await G.account.requestLink('p@example.com');
    const out = []; for (const sku of order) out.push(await G.payments.checkout({ sku, adultOrGuardian: true, garage: [] }, CARD));
    assert.equal(out[0].ok, true); assert.equal(G.ultra.ultraAllowed(), true); assert.ok(G.ents.has('plaque-founder-edition') && G.ents.has(U));
    if (order[0] === ADDON) assert.equal(out[1].receipt.amount_cents, 2499); else assert.match(out[1].message, /already have Ultra graphics/);
  }
});

/** the page's own events, for what the game does by itself as it starts and comes back */
function events() {
  const doc = new EventTarget(), win = new EventTarget(); doc.hidden = false; const had = {};
  for (const [k, v] of Object.entries({ document: doc, window: win })) { had[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v }); }
  return { doc, win, off() { for (const k of ['document', 'window']) { delete globalThis[k]; if (had[k]) Object.defineProperty(globalThis, k, had[k]); } } };
}
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1)); };
await check('on the web, with no visit to the Store: a refund is seen the next time the game starts, and so is a purchase made elsewhere; offline, or with nobody signed in, nothing changes', async () => {
  const d = device(), rows = { v: [row(U, ADDON)] }; d.put('tsu.settings', { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true });
  const start = async () => { const e = events(); try { const G = await live(d, rows); G.ents.watchOwned(); await settle(); return drawn(G); } finally { e.off(); } };
  assert.equal(await start(), ULTRA); rows.v = 'offline'; assert.equal(await start(), ULTRA); rows.v = []; assert.equal(await start(), RETRO, 'refunded'); rows.v = [row(U, ADDON)]; assert.equal(await start(), ULTRA, 'bought elsewhere');
  let asked = 0; globalThis.fetch = async () => { asked++; return Response.json([]); }; const e = events(); try { const G = await device().open('', LIVE); G.ents.watchOwned(); await settle(); assert.equal(asked, 0); } finally { e.off(); }
  assert.match(readFileSync(root + 'src/main.tsx', 'utf8'), /startCloud\(\);\nwatchOwned\(\);/);
});

console.log('\nwith the Founder Edition, as the server\'s rows have it');
await check('a founder owns Ultra, from the server\'s row and, for one from before the add-on, from the plaque alone; the regular OC Hypercar and every other item don\'t have it', async () => {
  const f = ['car-oc-hyper', 'plaque-founder-edition', 'paint-oc-founder-silver'].map((e) => row(e, FOUNDER, 7));
  for (const v of [[...f, row(U, FOUNDER, 7)], f]) { const G = await live(device(), { v }); await G.ents.restore(); assert.equal(G.ultra.ultraAllowed(), true); assert.equal(G.ents.list().filter((o) => o.entitlement === U).length, 1); }
  const G = await live(device(), { v: [row('car-oc-hyper', REGULAR)] }); await G.ents.restore(); assert.equal(G.ultra.ultraAllowed(), false);
  const all = G.catalog.CATALOG.filter((s) => ![FOUNDER, ADDON].includes(s.sku)).flatMap((s) => [...s.grants, ...(s.founder_grants ?? [])]).filter((g) => g !== 'plaque-founder-edition'), H = await live(device(), { v: all.map((g) => row(g, 'x')) }); await H.ents.restore(); assert.equal(H.ultra.ultraAllowed(), false);
});

console.log('\nin the app');
/** the app with Apple (the OcStore bridge) and the account's own items answered here */
async function app(d = device(true), { account = '', items = [] } = {}) {
  const st = { bought: [], account, items, sheet: 'purchased', log: [] };
  const mk = async () => {
    globalThis.Capacitor = { Plugins: { OcStore: { products: async ({ ids }) => ({ products: ids.map((id) => ({ id, displayPrice: id.endsWith('ultra_graphics') ? '9,99 \u20ac' : '$1' })) }), sync: async () => {}, currentEntitlements: async () => { if (st.bought === 'offline') throw new Error('offline'); return { transactions: st.bought }; },
      purchase: async ({ id }) => { st.log.push(id); if (st.sheet !== 'purchased') return { status: st.sheet }; const t = { productId: id, transactionId: String(st.log.length), purchaseDate: '2027-01-01' }; st.bought.push(t); return { status: 'purchased', transaction: t }; } } } };
    const G = await d.open('', APP); G.account.answerAge(1990, 6);
    G.iap.attachCars({ account: () => st.account, signIn: async () => true, hold: async () => ({ ok: false }), release: async () => {}, deliver: async () => { throw new Error(); }, redeem: async () => {}, items: async () => { if (st.items === 'offline') throw new Error('offline'); return { owned: st.items, unnumbered: st.unnumbered ?? [] }; } });
    return G;
  };
  return { st, d, open: mk, G: await mk() };
}
const tx = (p, more = {}) => ({ productId: 'com.topspeedoc.ultra.' + p, transactionId: p, purchaseDate: '2027-01-01', ...more });
await check('locked until Apple says it is owned; bought through Apple with no account, at Apple\'s own price; cancelled or waiting for a parent, nothing; not sold twice', async () => {
  const A = await app(), G = A.G, buy = () => G.payments.checkout({ sku: ADDON, adultOrGuardian: true, garage: [] }); assert.equal(G.ultra.ultraAllowed(), false);
  await G.payments.PAYMENTS.prices(); assert.equal(G.iap.iapPrice(ADDON), '9,99 \u20ac');
  for (const [sheet, re] of [['cancelled', /cancelled\. Nothing was charged/], ['pending', /Ask to Buy/]]) { A.st.sheet = sheet; assert.match((await buy()).message, re); assert.equal(G.ultra.ultraAllowed(), false); }
  A.st.sheet = 'purchased'; assert.equal((await buy()).ok, true); assert.equal(G.ultra.ultraAllowed(), true); assert.match((await buy()).message, /already have Ultra/); assert.equal(A.st.log.length, 3);
  A.st.bought = 'offline'; const again = await A.open(); assert.equal(again.ultra.ultraAllowed(), true, 'offline, after closing the app'); assert.equal((await again.payments.PAYMENTS.restore()).ok, false); assert.equal(again.ultra.ultraAllowed(), true);
});
await check('a second iPhone: Restore Purchases brings it; refunded by Apple, the next restore takes it', async () => {
  const A = await app(); A.st.bought = [tx('ultra_graphics')]; assert.ok((await A.G.payments.PAYMENTS.restore()).ok); assert.equal(A.G.ultra.ultraAllowed(), true);
  A.st.bought = [tx('ultra_graphics', { revoked: true })]; await A.G.payments.PAYMENTS.restore(); assert.equal(A.G.ultra.ultraAllowed(), false);
});
await check('with the Founder Edition: signed out, Apple\'s word is enough for the car and its Ultra; signed in, the server\'s is; a payment that got no number got the regular car, without Ultra; refunding it leaves an Ultra bought by itself', async () => {
  const A = await app(), G = A.G, restore = () => G.payments.PAYMENTS.restore(), full = ['car-oc-hyper', 'plaque-founder-edition', 'paint-oc-founder-silver', U].map((e) => row(e, FOUNDER, 9));
  A.st.bought = [tx('hypercar_founder')]; await restore(); assert.equal(G.ultra.ultraAllowed(), true);
  A.st.account = 'u1'; A.st.items = full; await restore(); assert.equal(G.ultra.ultraAllowed(), true); A.st.items = 'offline'; await restore(); assert.equal(G.ultra.ultraAllowed(), true, 'our server doesn\'t answer');
  A.st.items = full.slice(0, 3); await restore(); assert.equal(G.ultra.ultraAllowed(), true, 'a founder from before the add-on');
  A.st.items = [row('car-oc-hyper', REGULAR)]; await restore(); assert.equal(G.ultra.ultraAllowed(), false, 'no number was left');
  A.st.bought = [tx('hypercar_founder', { revoked: true }), tx('ultra_graphics')]; A.st.items = []; await restore(); assert.equal(G.ultra.ultraAllowed(), true); assert.ok(!G.ents.has('car-oc-hyper'));
  A.st.bought = [tx('hypercar_founder'), tx('ultra_graphics', { revoked: true })]; A.st.items = full; await restore(); assert.equal(G.ultra.ultraAllowed(), true, 'the add-on refunded, the Founder Edition kept');
  A.st.bought = []; A.st.items = []; await restore(); assert.equal(G.ultra.ultraAllowed(), false);
});

await check('our server silent at the very first sign-in: a founder keeps the Ultra Apple says was paid for', async () => {
  const A = await app(); A.st.bought = [tx('hypercar_founder')]; await A.G.payments.PAYMENTS.restore(); assert.equal(A.G.ultra.ultraAllowed(), true);
  A.st.account = 'u1'; A.st.items = 'offline'; await A.G.iap.syncCars(); assert.ok(A.G.ents.has('car-oc-hyper')); assert.equal(A.G.ultra.ultraAllowed(), true);
});
await check('a Founder Edition payment that got no number, or was a second one: the regular car without Ultra, signed in, signed out, and after a restart; signing out never adds an item', async () => {
  for (const why of ['none_left', 'duplicate']) for (const id of [{ transactionId: '900' }, { transactionId: '901', originalId: '900' }]) {
    const A = await app(); A.st.bought = [tx('hypercar_founder', id)]; A.st.account = 'u1'; A.st.items = [row('car-oc-hyper', REGULAR)]; A.st.unnumbered = [{ id: '900', why }]; await A.G.iap.syncCars(); assert.equal(A.G.ultra.ultraAllowed(), false, why);
    A.st.account = ''; await A.G.iap.syncCars(); assert.ok(A.G.ents.has('car-oc-hyper')); assert.equal(A.G.ultra.ultraAllowed(), false, why + ', signed out');
    const G = await A.open(); await G.iap.readPurchases(); assert.equal(G.ultra.ultraAllowed(), false, why + ', restarted'); await G.payments.PAYMENTS.restore(); assert.equal(G.ultra.ultraAllowed(), false, why + ', restored');
  }
});
await check('the app reads what Apple says as it starts, when it comes back to the front and when StoreKit speaks, with no account and no visit to the Store: a refund, an Ask to Buy approved while it was closed; offline keeps what it knew', async () => {
  const A = await app(), start = async (then) => { const e = events(); try { const G = await A.open(); G.cloud.startCloud(); await settle(); const was = G.ultra.ultraAllowed(); if (then) { await then(e, G); await settle(); } return [was, G.ultra.ultraAllowed()]; } finally { e.off(); } };
  assert.deepEqual(await start(), [false, false]); A.st.bought = [tx('ultra_graphics')]; assert.deepEqual(await start(), [true, true], 'approved while closed');
  const had = A.st.bought; A.st.bought = 'offline'; assert.deepEqual(await start(), [true, true], 'offline'); A.st.bought = had;
  assert.deepEqual(await start((e) => { A.st.bought = []; e.doc.hidden = true; e.doc.dispatchEvent(new Event('visibilitychange')); e.doc.hidden = false; e.doc.dispatchEvent(new Event('visibilitychange')); }), [true, false], 'refunded behind the game');
  assert.deepEqual(await start((e) => { A.st.bought = [tx('ultra_graphics')]; e.win.dispatchEvent(new Event('ocu:storekit')); }), [false, true], 'approved while playing');
  A.st.bought = [tx('ultra_graphics', { revoked: true })]; assert.deepEqual(await start(), [false, false], 'refunded while closed');
});
await check('closing the app ends the sign-in: a founder\'s number stays on the phone until the account is asked again, unless Apple has refunded it', async () => {
  const full = ['car-oc-hyper', 'plaque-founder-edition', 'paint-oc-founder-silver', U].map((e) => row(e, FOUNDER, 9)), A = await app(); A.st.bought = [tx('hypercar_founder')]; A.st.account = 'u1'; A.st.items = full; await A.G.iap.syncCars(); assert.equal(A.G.ents.serialOf('plaque-founder-edition'), 9);
  A.st.account = ''; let G = await A.open(); await G.iap.readPurchases(); assert.equal(G.ents.serialOf('plaque-founder-edition'), 9); await G.payments.PAYMENTS.restore(); assert.equal(G.ents.serialOf('plaque-founder-edition'), 9);
  A.st.bought = []; G = await A.open(); await G.iap.readPurchases(); assert.deepEqual([G.ents.has('plaque-founder-edition'), G.ents.has('car-oc-hyper'), G.ultra.ultraAllowed()], [false, false, false], 'refunded');
  // bought with another Apple ID: this one never listed it, so nothing says it was refunded
  const B = await app(); B.st.account = 'u1'; B.st.items = full; await B.G.iap.syncCars(); B.st.account = ''; G = await B.open(); await G.iap.readPurchases(); assert.equal(G.ents.serialOf('plaque-founder-edition'), 9);
});
await check('an answer that was already on its way when something was bought doesn\'t take it back', async () => {
  const A = await app(), G = A.G, S = globalThis.Capacitor.Plugins.OcStore, real = S.currentEntitlements; let go; S.currentEntitlements = () => new Promise((r) => { go = () => r({ transactions: [] }); }); const late = G.iap.readPurchases(); S.currentEntitlements = real;
  assert.equal((await G.payments.checkout({ sku: ADDON, adultOrGuardian: true, garage: [] })).ok, true); go(); await late; assert.equal(G.ultra.ultraAllowed(), true);
});

console.log('\nthe free try');
await check('three minutes of driving, once: it opens Ultra whatever was saved, runs to its last second and not one more, then the saved choice is drawn as before, with one card, once', async () => {
  const d = device(), G = await d.open('?ultra=locked'), T = G.ultra, s = G.settings.defaults(); assert.equal(T.TRY_S, 180); assert.equal(T.canTry(), true);
  assert.equal(T.startTry(), true); assert.equal(drawn(G, s), ULTRA); assert.equal(T.ultraAllowed(), false, 'a try is not owning it'); assert.equal(G.bar.ultraEntitlement().unlocked, false);
  let n = 0; while (T.spendTry(0.5) === 'on') n++; assert.ok(n >= 358 && n <= 359, String(n)); assert.equal(T.tryRunning(), false); assert.equal(drawn(G, s), RETRO); assert.equal(T.tryLeft(), 0); assert.equal(T.canTry(), false); assert.equal(T.startTry(), false);
  assert.deepEqual([T.tellOnce(), T.tellOnce(), (await d.open('?ultra=locked')).ultra.tellOnce()], [true, false, false]);
});
await check('a reload, a second tab, a changed clock, an edited record: none gives a second back', async () => {
  const d = device(); let A = await d.open('?ultra=locked'); A.ultra.startTry(); A.ultra.spendTry(100);
  A = await d.open('?ultra=locked'); assert.equal(A.ultra.tryRunning(), false, 'a reload is on Retro Low until the player carries on'); assert.equal(Math.ceil(A.ultra.tryLeft()), 80);
  const B = await d.open('?ultra=locked'); assert.ok(A.ultra.startTry()); assert.ok(B.ultra.startTry()); A.ultra.spendTry(30); B.ultra.spendTry(30); assert.equal(Math.round(A.ultra.tryLeft()), 20, 'two tabs at once share the seconds');
  const now = Date.now; for (const by of [-9e10, 9e10]) { Date.now = () => now() + by; const C = await d.open('?ultra=locked'); assert.equal(Math.round(C.ultra.tryLeft()), 20); } Date.now = now;
  assert.equal(A.ultra.spendTry(25), 'over'); assert.equal(B.ultra.spendTry(0.5), 'over', 'the other tab ends at its next half second'); assert.equal((await d.open('?ultra=locked')).ultra.canTry(), false);
  for (const v of [{ v: 1, spent: 'x' }, { v: 1, spent: -5 }, { v: 1 }]) { d.put('tsu.ultraTry', v); assert.equal((await d.open('?ultra=locked')).ultra.canTry(), false, JSON.stringify(v)); }
});
await check('a browser that keeps nothing gets no try, since it could never be counted; stopping it (the menu, Pursuit) keeps the seconds left; buying ends it; whoever owns Ultra has none to take', async () => {
  const G = await device().open('?ultra=locked'), real = globalThis.localStorage; globalThis.localStorage = { getItem: () => null, setItem() { throw new Error('blocked'); }, removeItem() {} }; assert.equal(G.ultra.startTry(), false); globalThis.localStorage = real;
  assert.ok(G.ultra.startTry()); G.ultra.spendTry(60); G.ultra.stopTry(); assert.equal(drawn(G, G.settings.defaults()), RETRO); assert.equal(Math.round(G.ultra.tryLeft()), 120); assert.ok(G.ultra.startTry());
  G.account.answerAge(1990, 6); await G.account.requestLink('p@example.com'); assert.ok((await G.payments.checkout({ sku: ADDON, adultOrGuardian: true, garage: [] }, CARD)).ok);
  assert.equal(G.ultra.spendTry(0.5), null); assert.equal(G.ultra.tryRunning(), false); assert.equal(G.ultra.canTry(), false); assert.equal(Math.round(G.ultra.tryLeft()), 120);
  assert.equal((await device().open()).ultra.canTry(), false, 'an open test build has nothing to try');
});

console.log('\nwhich devices are sold it');
await check('a phone nothing is known about tries first; the check that found Ultra at 60 may buy; one that found less, or a steady 30, tries first; a clean try opens the sale; a slow or a crashed one never does', async () => {
  const fit = async (phone, bench, tryOut) => { const d = device(phone); if (bench) d.put('tsu.bench', { v: 1, scale: 1, target: 60, at: '', rounds: [], ...bench }); const G = await d.open('?ultra=locked'); if (tryOut) { G.ultra.startTry(); if (tryOut === 'crash') G.ultra.noteCrash(); else G.ultra.spendTry(181, tryOut === 'slow'); } return G.ultra.ultraFit(); };
  assert.deepEqual([await fit(true), await fit(false), await fit(true, { quality: 'ultra' }), await fit(true, { quality: 'high' }), await fit(true, { quality: 'medium' }), await fit(false, { quality: 'low' }), await fit(true, { quality: 'ultra', target: 30 }), await fit(true, { quality: 'ultra', skipped: true }), await fit(true, { quality: 'low', inconclusive: true })],
    ['unchecked', 'good', 'good', 'good', 'struggles', 'struggles', 'struggles', 'unchecked', 'unchecked']);
  assert.deepEqual([await fit(true, null, 'clean'), await fit(true, { quality: 'medium' }, 'clean'), await fit(true, null, 'slow'), await fit(true, { quality: 'ultra' }, 'crash')], ['good', 'good', 'struggles', 'crashed']);
});

console.log('\nwords');
await check('what is said where it is sold: no "yours for good", no distance to see, only our own tests\' page speaks of a test, the app says who takes the payment, the price before the free try, and the Founder Edition by its price while one can be bought', async () => {
  const sheet = readFileSync(root + 'src/ui/UltraSheet.tsx', 'utf8'), G = await device().open(), it = G.catalog.skuById(ADDON), said = [sheet, it.line, it.description, readFileSync(root + 'ios-app/store/products.md', 'utf8').split('## 2. Ultra graphics')[1].split('## 3. Founders Package')[0]].join('\n');
  assert.doesNotMatch(said, /for good|stays yours|2\.4 km|longer view|further/i); assert.match(sheet, /one payment, no subscription/); assert.match(sheet, /IOS_APP \? 'Paid with your Apple ID' : 'Test mode \u00b7 nothing is charged'/); assert.doesNotMatch(sheet.replace(/.*DEMO_STORE.*\n/g, ''), /test mode|coming soon/i);
  assert.match(sheet, /founderSale && saleState\(car\)\.ok && ` The \$\{money\(car\.price_cents\)\} Founder Edition includes it\.`/); assert.doesNotMatch(sheet, /included free/i);
});
await check('store:check fails when a founder\'s flames or emblem is in the game with its line off, on with no file, or names no file', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ocu-catalog-')); try {
    // (the real checker over the real tree, with only the catalog changed)
    for (const f of readdirSync(root)) if (!['src', 'tools', '.git', 'dist'].includes(f)) symlinkSync(root + f, path.join(dir, f));
    cpSync(root + 'tools', path.join(dir, 'tools'), { recursive: true }); cpSync(root + 'src/store', path.join(dir, 'src/store'), { recursive: true });
    for (const f of readdirSync(root + 'src')) if (f !== 'store') symlinkSync(root + 'src/' + f, path.join(dir, 'src', f));
    const file = path.join(dir, 'src/store/catalog.json'), was = readFileSync(file, 'utf8');
    const run = (change) => { const c = JSON.parse(was), k = (Array.isArray(c) ? c : c.skus).find((x) => x.sku === FOUNDER); change?.(k.looks); if (change) writeFileSync(file, JSON.stringify(c, null, 2)); const r = spawnSync('node', [path.join(dir, 'tools/store-check-catalog.mjs')], { encoding: 'utf8' }); writeFileSync(file, was); return [r.status, r.stdout + r.stderr]; };
    const ok = run(); assert.equal(ok[0], 0, ok[1]);
    for (const i of [0, 1]) { const [code, said] = run((l) => { l[i].in_game = false; }); assert.equal(code, 1); assert.match(said, /is in the game \(src\/.*its line is switched off/); }
    assert.match(run((l) => { l[0].file = 'src/none.ts'; })[1], /is switched on, but src\/none\.ts is not in the game/); assert.match(run((l) => { l[0].in_game = false; l[0].file = null; })[1], /names no file/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
await check('what the owner types into App Store Connect, inside Apple\'s limits, at the catalogue\'s price', () => {
  const doc = readFileSync(root + 'ios-app/store/products.md', 'utf8'), at = doc.indexOf('com.topspeedoc.ultra.ultra_graphics'); assert.ok(at > 0); assert.ok(doc.split(/\n#+ /).some((l) => l.startsWith('2. Ultra graphics') && l.includes('com.topspeedoc.ultra.ultra_graphics') && l.includes('$9.99')));
  const typed = [...doc.matchAll(/^\| (Display Name|Description) \| `([^`]+)` \((\d+) characters\) \|$/gm)].map((m) => [m[0], m[1], m[3], m[2]]); assert.equal(typed.length, 6); assert.ok(typed.some((m) => m[3] === 'Ultra graphics')); for (const [, f, n, t] of typed) { assert.equal(t.length, Number(n), t); assert.ok(t.length <= (f === 'Description' ? 45 : 30), t); }
});
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
