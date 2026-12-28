// The game's side of the 333 Founder Editions and the regular OC Hypercar beside them (owner, 2026-12-21;
// owner-refs/briefs/founder-200-2026-12-21.md): what each kind of player has and sees, what the Store's two cards say for
// every answer the server can give, the web checkout and the app's purchase from tap to number, restoring on a second phone.
// No browser: the game's own modules, bundled, with the server, Stripe and Apple answered here. The server's own proofs are
// server/supabase/tests/founder-run.mjs.   Run: node tests/founder-200.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root = fileURLToPath(new URL('..', import.meta.url));
let passed = 0, failed = 0;
const check = async (name, fn) => {
  try { const n = await fn(); passed++; console.log(`PASS  ${name}${n ? `  ${n}` : ''}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}  ${String(e.stack ?? e).split('\n').slice(0, 6).join(' | ')}`); }
};
/** the game's modules in one bundle (they share their state, as in the game): web or app, test mode or live */
async function game({ ios = false, env = {} } = {}) {
  const names = { founder: 'game/founder', cars: 'game/cars', profile: 'game/profile', catalog: 'store/catalog', hypercar: 'store/hypercar', ents: 'store/entitlements', payments: 'store/payments', iap: 'store/iap', account: 'store/account', bus: 'store/bus', locker: 'store/locker' };
  const r = await build({ stdin: { contents: Object.entries(names).map(([k, p]) => `export * as ${k} from './src/${p}';`).join('\n'), resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error',
    define: { 'import.meta.env': JSON.stringify({ VITE_PUBLIC_BUILD: 'false', ...env }), __IOS_APP__: String(ios), __OUR_TESTS__: 'true', __SAYS_TEST__: 'true' }, external: ['three'], loader: { '.webp': 'empty', '.png': 'empty', '.css': 'empty' } });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text + `\n// ${Math.random()}`).toString('base64'));
}
/** a phone: its storage and its address bar, fresh */
function phone(url = 'https://play.example/index.html') {
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
  globalThis.localStorage = mem(); globalThis.sessionStorage = mem();
  const u = new URL(url), went = [];
  globalThis.location = { protocol: u.protocol, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash, href: u.href, assign: (x) => went.push(x) };
  globalThis.history = { replaceState: (_a, _b, to) => { const v = new URL(to, u.origin); location.search = v.search; } };
  return { went };
}
phone();
const G = await game(), { founder: F, cars: C, catalog: K, hypercar: H } = G;
const f = K.skuById('hypercar-founder'), r = K.skuById('hypercar-regular');
const owners333 = 333, HURRY = /\bhurry|\blast chance|\bdon.t miss|\bselling fast|\bact now|\blimited time|\bends soon|\bcountdown|\bwhile (it|they) last|\bnow or never/i;

console.log('the two items');
await check('$24.99 and 333 of them, ever; $9.99 with no limit; neither has an end date, and both are still on sale in 2030', () => {
  assert.deepEqual([f.name, f.price_cents, f.limit, f.serial, f.window], ['OC Hypercar Founder Edition', 2499, 333, true, undefined]);
  assert.deepEqual([r.name, r.price_cents, r.limit, r.serial, r.window, r.grants], ['OC Hypercar', 999, undefined, undefined, undefined, ['car-oc-hyper']]);
  for (const s of [f, r]) assert.ok(K.saleState(s, Date.parse('2030-01-01')).ok); assert.equal(F.FOUNDER_LIMIT, owners333);
  assert.deepEqual(K.STORE_LIST.map((s) => s.sku), ['cast-pack-duo', 'founders-package', 'hypercar-founder', 'hypercar-regular', 'ultra-graphics']);
});
await check('the words are true and no more: both name the free route with no deadline; only the Founder Edition claims a number, the paint and the lights; nothing hurries; the flames and the emblem are written, and the car isn\'t sold for real money until both are on', () => {
  for (const s of [f, r]) { const t = [s.line, s.description].join(' '); assert.match(t, /free by driving: 400 active miles and a 4:00 Heat 5 chase, with no deadline/); assert.doesNotMatch(t, HURRY); assert.doesNotMatch(t, /20\d\d|flame|emblem|fire/i); }
  assert.match(r.description, /no number, no Glacier Silver paint and no Founder Ice lights/);
  assert.equal(f.looks.length, 2); assert.match(f.looks.map((l) => l.text).join(' '), /150 mph.*1 of 1/);
  const set = (...on) => K.grantsReady({ ...f, looks: f.looks.map((l, i) => ({ ...l, in_game: on[i] })) }); assert.deepEqual([set(false, false), set(true, false), set(false, true), set(true, true)], [false, false, false, true]);
  assert.equal(K.grantsReady(f), f.looks.every((l) => l.in_game)); assert.equal(K.grantsReady(r), true);
});
await check('the plaque: "FOUNDER EDITION · 042 / 333"; no number, or one the server could never give, reads TEST; none is made up', () => {
  const line = (n) => { F.setFounderSerial(n); return F.plaqueLine(); };
  assert.deepEqual([1, 42, 333].map(line), ['FOUNDER EDITION · 001 / 333', 'FOUNDER EDITION · 042 / 333', 'FOUNDER EDITION · 333 / 333']); assert.equal(F.founderSerial(), 333);
  for (const n of [null, 0, 334, -3, 4.5, NaN, '42']) { assert.equal(line(n), 'FOUNDER EDITION · No. 0000 · TEST', String(n)); assert.equal(F.founderSerial(), null); }
});

// ------------------------------------------------------------------------------------------- players
const PLAYERS = { nothing: { plaque: false, car: false, earned: false }, earned: { plaque: false, car: false, earned: true }, regular: { plaque: false, car: true, earned: false }, both: { plaque: false, car: true, earned: true }, founder: { plaque: true, car: true, earned: false }, 'founder who earned it too': { plaque: true, car: true, earned: true } };
console.log('\nthe four players');
await check('each one\'s edition, paint and garage words: only the plaque makes a Founder Edition; the regular one is the same standard car as the earned one', () => {
  const car = C.carById('oc-hyper'), out = {};
  for (const [who, p] of Object.entries(PLAYERS)) { const from = F.hypercarFrom(p), ed = F.editionOf(from); out[who] = [from, ed, C.paintForEdition(car, undefined, ed).toString(16), C.blurbFor(car, from).split('.')[0]]; }
  assert.deepEqual(out, { nothing: [null, null, 'e6e8ea', 'Unleashed in Free Drive: 3,220 hp, all-wheel drive and fan downforce'], earned: ['earned', 'standard', 'e6e8ea', "Earned on Founders' Road"], regular: ['bought', 'standard', 'e6e8ea', 'Unleashed in Free Drive: 3,220 hp, all-wheel drive and fan downforce'], both: ['earned', 'standard', 'e6e8ea', "Earned on Founders' Road"],
    founder: ['founder', 'founder', 'c8d3e8', 'Founder Edition'], 'founder who earned it too': ['founder', 'founder', 'c8d3e8', 'Founder Edition'] });
  for (const p of Object.values(PLAYERS)) assert.equal(F.editionOf(F.hypercarFrom({ ...p, owner: true })), 'founder', 'owner mode drives the Founder Edition, as TEST');
});
const visit = (shop, server = 'asking', told = false, paying = false) => ({ shop, server, told, paying }), says = (left, live = true, onSale = [f.sku, r.sku], soldOut = false) => ({ live, onSale, left, soldOut });
const VISITS = { 'test mode': visit('test'), preview: visit('preview'), app: visit('app'), 'live, asking': visit('live'), 'live, silent': visit('live', 'silent'), 'live, 37 left': visit('live', says(37)), 'live, 0 left': visit('live', says(0, true, [f.sku, r.sku], true)), 'live, 0 left but not all sold': visit('live', says(0)), 'live, no count came': visit('live', says(null)),
  'live, nonsense count': visit('live', says(-1)), 'live build, test keys': visit('live', says(null, false)), 'live, not sold yet': visit('live', says(333, true, [])), 'live, told just now': visit('live', says(1), 'gone'), 'live, told that the rest are held': visit('live', says(1), 'held'), 'live, 0 left, their own page open': visit('live', says(0), false, true), 'app, told just now': visit('app', 'asking', 'gone'), 'app, told that the rest are held': visit('app', 'asking', 'held') };
await check('the cards, for every player and every answer: who may buy which, what is sold out, and never a regular car for somebody who has one', () => {
  const show = (p, v) => { const a = H.founderCard(p, v, f.sku), b = H.regularCard(p, v, r.sku); return `${a.state}${a.left ? ' ' + a.left : ''} | ${b.state}`; };
  const table = Object.fromEntries(Object.entries(PLAYERS).map(([who, p]) => [who, Object.fromEntries(Object.entries(VISITS).map(([w, v]) => [w, show(p, v)]))]));
  const base = { 'test mode': 'buy', preview: 'soon', app: 'buy', 'live, asking': 'asking', 'live, silent': 'silent', 'live, 37 left': 'buy 37', 'live, 0 left': 'gone', 'live, 0 left but not all sold': 'held', 'live, no count came': 'silent', 'live, nonsense count': 'silent', 'live build, test keys': 'buy', 'live, not sold yet': 'soon', 'live, told just now': 'gone', 'live, told that the rest are held': 'held', 'live, 0 left, their own page open': 'buy', 'app, told just now': 'gone', 'app, told that the rest are held': 'held' };
  const want = (reg, founder) => Object.fromEntries(Object.keys(VISITS).map((w) => [w, `${founder ?? base[w]} | ${typeof reg === 'function' ? reg(w) : reg}`]));
  assert.deepEqual(table, { nothing: want((w) => (w === 'preview' || w === 'live, not sold yet' ? 'soon' : 'buy')), earned: want('earned'), regular: want('bought'), both: want('bought'), founder: want('hidden', 'yours'), 'founder who earned it too': want('hidden', 'yours') });
  return `${Object.keys(PLAYERS).length} players × ${Object.keys(VISITS).length} answers`;
});
await check('"how many are left" shows only from a live store that answered; everywhere else it is "333 made, ever"', () => {
  const line = (w) => H.runLine(H.founderCard(PLAYERS.nothing, VISITS[w], f.sku));
  assert.equal(line('live, 37 left'), '37 of 333 left'); assert.equal(H.founderStop.gone, 'All 333 are taken'); assert.match(H.founderStop.held, /being paid for right now.*Try again in a few minutes/); assert.doesNotMatch(H.founderStop.held, /taken|sold/);
  for (const w of Object.keys(VISITS)) if (w !== 'live, 37 left') assert.equal(line(w), '333 made, ever', w);
});
await check('the free route is on both cards for whoever hasn\'t the car, and what they have is said to whoever has; no hurry in any of it', () => {
  for (const t of [H.founderFree(PLAYERS.nothing), H.regularFree({ state: 'buy' })]) { assert.match(t, /^Free instead: /); assert.match(t, /by driving\. 400 active miles and a 4:00 Heat 5 chase, with no deadline\.$/); }
  assert.match(H.founderFree(PLAYERS.earned), /You earned the OC Hypercar free by driving\. This one drives the same/); assert.match(H.founderFree(PLAYERS.regular), /You have the regular OC Hypercar\. This one drives the same/);
  assert.match(H.regularFree({ state: 'earned' }), /You earned it free/);
  const all = JSON.stringify([H.founderStop, H.noNumber, H.secondNumber, ...Object.values(PLAYERS).map(H.founderFree)]); assert.doesNotMatch(all, HURRY); assert.match(all, /reportaproblem\.apple\.com/);
});

// ------------------------------------------------------------------------------------------- the garage, step by step
console.log('\nevery step between');
await check('the garage: buy the regular car, upgrade, refund either one, earn it, sign out and in: the car is there exactly while the player has it one way or another, in no slot, and the chosen car survives', async () => {
  const p = phone(); void p; const { ents: E, account: A, profile: P, founder: Fo } = await game();
  A.answerAge(1990, 6); assert.ok((await A.requestLink('p@example.com')).signedIn);
  const book = new P.ProfileBook(); let earned = false, owned = [];
  const buy = (s) => { E.grantTest({ id: 'x', sku: s.sku, name: s.name, amount_cents: s.price_cents, currency: 'usd', at: new Date().toISOString(), test: true, grants: s.grants.slice() }); };
  // a refund as the server does it: this item's grants go, unless another purchase covers them
  const refund = (s) => { owned = owned.filter((x) => x !== s); const keep = new Set(owned.flatMap((x) => x.grants)), k = 'ocu.store.owned', b = JSON.parse(localStorage.getItem(k)), id = A.current().userId; b[id].items = b[id].items.filter((o) => !s.grants.includes(o.entitlement) || keep.has(o.entitlement)); localStorage.setItem(k, JSON.stringify(b)); return E.restore(); };
  const now = () => { book.setEarnedCars(earned ? ['oc-hyper'] : []); E.syncGarage(book); return `${Fo.editionOf(Fo.hypercarFrom({ plaque: E.has('plaque-founder-edition'), car: E.storeCars().owned.includes('oc-hyper'), earned })) ?? 'none'}${book.p.vehicles.includes('oc-hyper') ? ' in the garage' : ''}, ${book.slotsUsed} slot`; };
  const steps = [];
  const step = async (name, fn) => { await fn(); steps.push(`${name}: ${now()}`); };
  await step('nothing', () => {});
  await step('buys the regular', () => { owned.push(r); buy(r); }); book.choose('oc-hyper');
  await step('and a Founder Edition', () => { owned.push(f); buy(f); });
  await step('refunds the Founder Edition', () => refund(f)); assert.equal(book.p.car, 'oc-hyper', 'still driving it');
  await step('refunds the regular', () => refund(r)); assert.equal(book.p.car, 'rossini-gt');
  await step('earns it', () => { earned = true; });
  await step('buys a Founder Edition', () => { owned.push(f); buy(f); }); book.choose('oc-hyper');
  await step('refunds it', () => refund(f)); assert.equal(book.p.car, 'oc-hyper');
  earned = false; owned.push(f); buy(f); await step('(a new player) Founder Edition', () => {});
  await step('signs out', () => A.signOut()); await step('signs in again', () => A.requestLink('p@example.com'));
  assert.deepEqual(steps, ['nothing: none, 1 slot', 'buys the regular: standard in the garage, 1 slot', 'and a Founder Edition: founder in the garage, 1 slot', 'refunds the Founder Edition: standard in the garage, 1 slot', 'refunds the regular: none, 1 slot', 'earns it: standard in the garage, 1 slot', 'buys a Founder Edition: founder in the garage, 1 slot', 'refunds it: standard in the garage, 1 slot',
    '(a new player) Founder Edition: founder in the garage, 1 slot', 'signs out: none, 1 slot', 'signs in again: founder in the garage, 1 slot']);
  return `${steps.length} steps`;
});
await check('a test purchase of a Founder Edition gets no number: the receipt and the plaque read TEST', async () => {
  phone(); const { payments: P, account: A, ents: E, founder: Fo } = await game(); A.answerAge(1990, 6); await A.requestLink('p@example.com');
  const res = await P.checkout({ sku: f.sku, adultOrGuardian: true, garage: [] }, { number: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' });
  assert.equal(res.ok, true); assert.equal(res.receipt.amount_cents, 2499); assert.equal(res.receipt.number, null); assert.equal(E.serialOf('plaque-founder-edition'), null); assert.equal(Fo.plaqueNumber(E.serialOf('plaque-founder-edition')), 'No. 0000 · TEST');
  const again = await P.checkout({ sku: r.sku, adultOrGuardian: true, garage: ['oc-hyper'] }, { number: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' }); assert.equal(again.ok, false); assert.match(again.message, /in your garage already/);
});

// ------------------------------------------------------------------------------------------- the web, live
console.log('\non the web, live');
const LIVE = { VITE_SUPABASE_URL: 'https://shop.supabase.co', VITE_SUPABASE_ANON_KEY: 'eyJ.anon', VITE_PAYMENTS_LIVE: 'true' };
/** a live build for a signed-in player, the server answered by `server(path, body)` */
async function live(url, server, keep) {
  const p = keep ?? phone(url); if (keep) { const u = new URL(url); location.search = u.search; }
  const calls = [];
  globalThis.fetch = async (u, init = {}) => { const x = new URL(u), body = init.body ? JSON.parse(init.body) : undefined; calls.push({ path: x.pathname, search: x.search, body, auth: init.headers?.Authorization }); const [status, data] = server(x, body) ?? [200, []]; return new Response(JSON.stringify(data), { status }); };
  localStorage.setItem('ocu.store.session', JSON.stringify({ userId: 'u1', email: 'p@example.com', test: false, since: 1, accessToken: 'at', refreshToken: 'rt', expiresAt: Date.now() + 3600e3 }));
  localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true }));
  return { ...(await game({ env: LIVE })), calls, ...p };
}
/** back from Stripe's page: every state the store went through (the 1.5 s between two looks at the server shortened) */
async function back(L) { const wait = globalThis.setTimeout, states = []; globalThis.setTimeout = (fn, ms, ...a) => wait(fn, Math.min(ms, 5), ...a); try { await L.payments.confirmReturn((s) => states.push(s)); } finally { globalThis.setTimeout = wait; } return states; }
const REQ = { sku: f.sku, adultOrGuardian: true, garage: [] };
await check('all 333 taken: the server holds nothing, no payment page opens, and the store is told so', async () => {
  const L = await live('https://play.example/', (x) => (x.pathname.endsWith('create-checkout') ? [409, { error: 'All 333 are taken. Nothing was charged.', code: 'sold_out' }] : [201, {}]));
  const a = await L.payments.checkout(REQ); assert.deepEqual(a, { ok: false, code: 'sold_out', message: 'All 333 are taken. Nothing was charged.' }); assert.deepEqual(L.went, []);
  const body = L.calls.find((c) => c.path.endsWith('create-checkout')).body; assert.ok(!Object.keys(body).some((k) => /price|amount|number|serial|user/i.test(k)), 'the page sends no price, number or account');
});
await check('every number left is being paid for: the store is told that, never that they are taken', async () => {
  const why = 'Every number that is left is being paid for right now. Nothing was charged.';
  const L = await live('https://play.example/', (x) => (x.pathname.endsWith('create-checkout') ? [409, { error: why, code: 'all_held' }] : [201, {}])); assert.deepEqual(await L.payments.checkout(REQ), { ok: false, code: 'all_held', message: why }); assert.deepEqual(L.went, []);
});
await check('a player without the car: the garage card shows the free one, not the Founder Edition, and says what the Store\'s adds', () => {
  const car = C.carById('oc-hyper'); assert.match(C.blurbFor(car, null), /^Unleashed in Free Drive/); assert.doesNotMatch(C.blurbFor(car, null) + car.blurb, /Prototype/); assert.doesNotMatch(C.blurbFor(car, null), /Founder/); assert.equal(C.paintForEdition(car, { 'oc-hyper': 0xc8d3e8 }, null), 0xe6e8ea);
  assert.equal(H.HYPERCAR_WAYS, 'Free by driving, or in the Store. The Founder Edition, in the Store only, adds a number, Glacier Silver, Founder Ice, Founder Fire, a wheel emblem of its own and Ultra graphics.');
});
await check('once the store is live, what a test purchase gave is looked past on this phone; the real one counts; before that both do', async () => {
  const row = (g, test, serial = null) => ({ entitlement: g, sku: f.sku, granted_at: '2027-01-01', serial, test }); let mode = false, rows = f.grants.map((g) => row(g, true));
  const L = await live('https://play.example/', (x) => (x.pathname.endsWith('/entitlements') ? [200, rows] : [200, { livemode: mode, on_sale: [f.sku], left: {}, sold_out: {} }]));
  await L.payments.onSaleFromServer(); await L.ents.restore(); assert.ok(L.ents.has('plaque-founder-edition')); assert.match(L.calls.find((c) => c.path.endsWith('/entitlements')).search, /test/);
  mode = true; await L.payments.onSaleFromServer(); assert.ok(!L.ents.has('plaque-founder-edition')); assert.ok(!L.ents.storeCars().owned.length);
  rows = f.grants.map((g) => row(g, false, 9)); await L.ents.restore(); assert.equal(L.ents.serialOf('plaque-founder-edition'), 9);
});
await check('the count and what is on sale come from the server; a server that says nothing useful is silent', async () => {
  const L = await live('https://play.example/', () => [200, { livemode: true, on_sale: [f.sku], left: { [f.sku]: 12 }, sold_out: { [f.sku]: false } }]); assert.deepEqual(await L.payments.onSaleFromServer(), { livemode: true, on_sale: [f.sku], left: { [f.sku]: 12 }, sold_out: { [f.sku]: false } });
  for (const bad of [[500, {}], [200, {}], [200, 'x']]) { const M = await live('https://play.example/', () => bad); assert.equal(await M.payments.onSaleFromServer(), null); }
  // one that never answers is silent too, after a few seconds
  const M = await live('https://play.example/', () => [200, {}]), wait = AbortSignal.timeout; let ms = 0;
  globalThis.fetch = (_u, init) => new Promise((_ok, no) => { init.signal?.addEventListener('abort', () => no(new Error('gave up'))); });
  AbortSignal.timeout = (n) => { ms = n; return wait.call(AbortSignal, 20); };
  try { assert.equal(await Promise.race([M.payments.onSaleFromServer(), new Promise((ok) => setTimeout(ok, 500, 'still waiting'))]), null); assert.ok(ms > 0 && ms <= 15000, String(ms)); } finally { AbortSignal.timeout = wait; }
});
await check('a player who holds the last number and only stepped back from Stripe\'s page isn\'t told that all are taken: Buy takes them to the same page, until it closes or they cancel', async () => {
  const url = 'https://checkout.stripe.com/c/pay/cs_live_mine', L = await live('https://play.example/', (x, b) => (x.pathname.endsWith('create-checkout') ? [200, b?.release ? { released: true } : { url }] : [201, {}]));
  assert.equal(L.payments.paying(f.sku), false); assert.deepEqual(await L.payments.checkout(REQ), { ok: 'redirect' }); assert.deepEqual(L.went, [url]);
  assert.equal(L.payments.paying(f.sku), true); assert.equal(L.payments.paying(r.sku), false);
  const now = Date.now; Date.now = () => now() + 31 * 60e3; assert.equal(L.payments.paying(f.sku), false, 'the page has closed'); Date.now = now;
  location.search = '?checkout=cancel'; await L.payments.confirmReturn(() => {}); assert.equal(L.payments.paying(f.sku), false, 'cancelled');
});
await check('back without paying: the server is asked to close the page and give the number back; for an item without a limit, nothing is sent', async () => {
  for (const [sku, n] of [[f.sku, 1], ['founders-package', 0]]) {
    const L = await live('https://play.example/?checkout=cancel', () => [200, { released: true }]); L.bus.sessionSave('ocu.store.pending', { sku, at: 1 });
    const states = []; await L.payments.confirmReturn((s) => states.push(s.kind)); assert.deepEqual(states, ['cancelled']);
    const sent = L.calls.filter((c) => c.path.endsWith('create-checkout')); assert.equal(sent.length, n, sku); if (n) { assert.deepEqual(sent[0].body, { sku, release: true }); assert.equal(sent[0].auth, 'Bearer at'); }
  }
});
await check('back after paying: it waits until the number and the grants are written, then shows 042 / 333', async () => {
  let looks = 0; const rows = f.grants.map((g) => ({ entitlement: g, sku: f.sku, granted_at: '2027-01-01', serial: 42 }));
  const L = await live('https://play.example/?checkout=success&session_id=cs_live_abc', (x) => (x.pathname.endsWith('/purchases') ? [200, [{ sku: f.sku, amount_cents: 2499, currency: 'usd', status: 'paid', created_at: '2027-01-01', refused_why: null, settled_at: ++looks > 1 ? '2027-01-01' : null }]] : [200, looks > 1 ? rows : []]));
  const states = []; await L.payments.confirmReturn((s) => states.push(s)); assert.deepEqual(states.map((s) => s.kind), ['waiting', 'paid']); assert.equal(looks, 2);
  assert.equal(states[1].receipt.number, 42); assert.equal(L.founder.plaqueNumber(states[1].receipt.number), '042 / 333'); assert.equal(L.ents.serialOf('plaque-founder-edition'), 42);
});
await check('back after paying for real while the items can\'t be read (a dropped connection): no receipt goes out without its number, so a real payment never reads TEST; the next look has it, and if none does the store says to tap Restore', async () => {
  const rows = f.grants.map((g) => ({ entitlement: g, sku: f.sku, granted_at: '2027-01-01', serial: 42 })), paid = [{ sku: f.sku, amount_cents: 2499, currency: 'usd', status: 'paid', created_at: '2027-01-01', refused_why: null, settled_at: '2027-01-01' }];
  // the first read of the items fails, the second works
  let looks = 0, reads = 0;
  const L = await live('https://play.example/?checkout=success&session_id=cs_live_abc', (x) => (x.pathname.endsWith('/purchases') ? (looks++, [200, paid]) : ++reads > 1 ? [200, rows] : [503, {}]));
  const states = await back(L);
  assert.deepEqual(states.map((s) => s.kind), ['waiting', 'paid']); assert.equal(looks, 2); assert.equal(states[1].receipt.number, 42); assert.equal(states[1].receipt.test, false);
  // the items can't be read at all: no receipt, and no number made up; the payment is acknowledged and Restore named
  looks = 0;
  const M = await live('https://play.example/?checkout=success&session_id=cs_live_abc', (x) => (x.pathname.endsWith('/purchases') ? (looks++, [200, paid]) : [503, {}]));
  const quiet = await back(M);
  assert.deepEqual(quiet.map((s) => s.kind), ['waiting', 'slow']); assert.ok(looks > 2, String(looks)); assert.match(quiet[1].message, /Your payment went through.*Restore purchases/); assert.equal(M.ents.serialOf('plaque-founder-edition'), null);
  // Stripe's test keys: a test purchase has no number to wait for, and its receipt reads TEST at the first look
  looks = 0;
  const T = await live('https://play.example/?checkout=success&session_id=cs_test_abc', (x) => (x.pathname.endsWith('/purchases') ? (looks++, [200, paid]) : [200, rows.map((o) => ({ ...o, serial: null }))]));
  const test = await back(T);
  assert.deepEqual(test.map((s) => s.kind), ['waiting', 'paid']); assert.equal(looks, 1); assert.equal(test[1].receipt.number, null); assert.equal(test[1].receipt.test, true); assert.equal(T.founder.plaqueNumber(test[1].receipt.number), 'No. 0000 · TEST');
});
await check('a payment the server refused: each reason in its own words, always with the refund', async () => {
  for (const [why, re] of [['none_left', /No Founder Edition was left when this payment went through/], ['duplicate', /already has an OC Hypercar Founder Edition/], ['owned', /already has the OC Hypercar/], ['window', /no longer sold/], [null, /could not be completed/]]) {
    const L = await live('https://play.example/?checkout=success&session_id=cs_live_abc', () => [200, [{ sku: f.sku, amount_cents: 2499, currency: 'usd', status: 'refused', refused_why: why, created_at: '2027-01-01' }]]);
    const states = []; await L.payments.confirmReturn((s) => states.push(s)); assert.match(states.at(-1).message, re); assert.match(states.at(-1).message, /refunded in full/);
  }
});
await check('...and when Stripe\'s refund has landed before the player is back (the row reads refunded and keeps its reason): the same words, at once, and never "your items will appear"', async () => {
  for (const [why, re] of [['none_left', /No Founder Edition was left when this payment went through/], ['duplicate', /already has an OC Hypercar Founder Edition/], ['owned', /already has the OC Hypercar/], [null, /was refunded in full, so nothing was added/]]) {
    let looks = 0;
    const L = await live('https://play.example/?checkout=success&session_id=cs_live_abc', (x) => { if (x.pathname.endsWith('/purchases')) looks++; return [200, [{ sku: f.sku, amount_cents: 2499, currency: 'usd', status: 'refunded', refused_why: why, created_at: '2027-01-01', settled_at: null }]]; });
    const states = await back(L);
    assert.equal(looks, 1, 'told on the first look, not after fourteen of them');
    assert.deepEqual(states.map((s) => s.kind), ['waiting', 'slow']); assert.match(states.at(-1).message, re); assert.match(states.at(-1).message, /refunded in full/); assert.doesNotMatch(states.at(-1).message, /will appear|Restore purchases/);
  }
});
await check('a second phone, or the game deleted and put back: signing in brings the same car and the same number; a refund since then takes both away', async () => {
  let rows = f.grants.map((g) => ({ entitlement: g, sku: f.sku, granted_at: '2027-01-01', serial: 7 }));
  const L = await live('https://play.example/', () => [200, rows]); assert.equal(L.ents.serialOf('plaque-founder-edition'), null, 'nothing on this phone yet');
  assert.ok((await L.ents.restore()).ok); assert.equal(L.ents.serialOf('plaque-founder-edition'), 7); assert.ok(L.ents.storeCars().owned.includes('oc-hyper'));
  rows = []; await L.ents.restore(); assert.equal(L.ents.serialOf('plaque-founder-edition'), null); assert.ok(!L.ents.storeCars().owned.length);
});

// ------------------------------------------------------------------------------------------- the app
console.log('\nin the app');
const jws = 'signed.by.apple', APP = { ios: true, env: { VITE_PUBLIC_BUILD: 'true' } };
/** the app with Apple and our server answered here; every call in order */
async function app({ account = 'u1', cents = '2499', sheet = 'purchased', hold = { ok: true, until: '2027-01-01T18:40:00Z' }, grant = { edition: 'founder', number: 42, test: false }, items = null, store = false } = {}) {
  phone(); const log = [], st = { account, sheet, hold, grant, cents, items, bought: [] };
  globalThis.webkit = { messageHandlers: { ocUltraStore: { postMessage: async (m) => {
    log.push(m.op); if (m.op === 'price') return { displayPrice: '$' + (Number(st.cents) / 100).toFixed(2), cents: st.cents };
    if (m.op === 'purchase') { if (st.sheet === 'lost') throw new Error('gone'); return st.sheet === 'purchased' ? { status: 'purchased', id: '91', productId: m.productId, signedTransactionInfo: jws } : { status: st.sheet }; }
    return true; } } } };
  globalThis.Capacitor = store ? { Plugins: { OcStore: { products: async () => ({ products: [] }), sync: async () => {}, currentEntitlements: async () => ({ transactions: st.bought }), purchase: async ({ id }) => { log.push('plain purchase ' + id.split('.').pop()); const t = { productId: id, transactionId: '5', purchaseDate: '2027-01-01' }; st.bought.push(t); return { status: 'purchased', transaction: t }; } } } } : undefined;
  const A = await game(APP);
  A.account.answerAge(1990, 6);
  A.iap.attachCars({ account: () => st.account, signIn: async () => { st.account = 'u1'; return true; },
    hold: async () => { log.push('hold'); return st.hold; }, release: async () => { log.push('release'); },
    deliver: async (s) => { log.push('deliver'); assert.equal(s, jws); if (!st.grant) throw new Error('offline'); return st.grant; }, redeem: async () => { log.push('redeem'); },
    items: async () => { log.push('items'); if (st.items === 'offline') throw new Error('offline'); return st.items ?? { owned: [], unnumbered: [] }; } });
  return { ...A, log, st, buy: (sku = f.sku, garage = []) => A.payments.checkout({ sku, adultOrGuardian: true, garage }) };
}
const FULL = (n) => f.grants.map((g) => ({ entitlement: g, sku: f.sku, granted_at: '2027-01-01', serial: n }));
await check('the order is price, hold, Apple\'s sheet, our server, done: the number lands on the plaque and the receipt', async () => {
  const A = await app({ items: { owned: FULL(42), unnumbered: [] } }), res = await A.buy();
  assert.deepEqual(A.log, ['price', 'hold', 'purchase', 'deliver', 'finish', 'items']); assert.equal(res.ok, true); assert.equal(res.receipt.number, 42); assert.equal(A.ents.serialOf('plaque-founder-edition'), 42); assert.ok(A.ents.storeCars().owned.includes('oc-hyper'));
});
await check('no number to hold: Apple\'s sheet never opens and the button says all 333 are taken', async () => {
  const A = await app({ hold: { ok: false, code: 'sold_out', message: 'All 333 are taken. Nothing was charged.' } }), res = await A.buy(); assert.deepEqual(A.log, ['price', 'hold']); assert.deepEqual([res.code, res.message], ['sold_out', 'All 333 are taken. Nothing was charged.']);
});
await check('...or that every number left is being paid for: no sheet either', async () => {
  const why = 'Every number that is left is being paid for right now. Nothing was charged.';
  const A = await app({ hold: { ok: false, code: 'all_held', message: why } }), res = await A.buy(); assert.deepEqual([A.log, res.code, res.message], [['price', 'hold'], 'all_held', why]);
});
await check('deleting the account says first that the number goes for good, and that a payment still waiting for a parent would be lost', async () => {
  assert.deepEqual(H.deletingLoses({ plaque: false, waiting: false }), []); const both = H.deletingLoses({ plaque: true, waiting: true }); assert.equal(both.length, 2);
  assert.match(both[0], /number, plaque and paint go with this account for good\. They can.t be restored or bought again\./); assert.match(both[1], /waiting for a parent.s OK/);
  const A = await app({ sheet: 'pending' }); assert.equal(A.iap.carWaiting('u1'), false); await A.buy(); assert.equal(A.iap.carWaiting('u1'), true); assert.equal(A.iap.carWaiting('u2'), false);
  A.st.sheet = 'purchased'; await A.buy(); assert.equal(A.iap.carWaiting('u1'), false, 'it arrived');
});
await check('signed out, no account server, or the App Store still at another price: nothing is held and no sheet opens', async () => {
  const out = await app({ account: '' }); assert.equal((await out.buy()).code, 'auth'); assert.deepEqual(out.log, []); assert.equal(out.iap.carAccount(), ''); await out.iap.carSignIn(); assert.equal(out.iap.carAccount(), 'u1');
  const old = await app({ cents: '999' }), res = await old.buy(); assert.match(res.message, /another price.*Nothing was charged/); assert.deepEqual(old.log, ['price']);
  phone(); delete globalThis.webkit; delete globalThis.Capacitor; const bare = await game(APP); bare.account.answerAge(1990, 6); assert.equal(bare.iap.carAccount(), null); assert.match((await bare.payments.checkout(REQ)).message, /^The App Store can.t be reached right now\. Nothing was charged\.$/);
});
await check('the player closes Apple\'s sheet: the number goes back at once. No clear answer from Apple: it is kept, in case they were charged', async () => {
  const c = await app({ sheet: 'cancelled' }); assert.match((await c.buy()).message, /cancelled\. Nothing was charged/); assert.deepEqual(c.log, ['price', 'hold', 'purchase', 'release']);
  const l = await app({ sheet: 'lost' }); assert.match((await l.buy()).message, /If you were charged, your car arrives by itself/); assert.deepEqual(l.log, ['price', 'hold', 'purchase']);
});
await check('Ask to Buy: until when the number is held, and what happens after, said before the parent decides', async () => {
  const A = await app({ sheet: 'pending' }), res = await A.buy(); assert.match(res.message, /Waiting for a parent.s OK.*held for you until \d+:\d\d [AP]M.*you get the regular OC Hypercar.*ask Apple for the money back/); assert.ok(!A.log.includes('release'));
});
await check('paid, and our server doesn\'t answer: nothing is lost, and the transaction stays open so it is delivered again', async () => {
  const A = await app({ grant: null }), res = await A.buy(); assert.match(res.message, /Your car is safe/); assert.ok(!A.log.includes('finish'));
});
await check('Apple took the payment and no number was left: the regular car at once, said plainly, with how to ask Apple for the money back', async () => {
  const A = await app({ grant: { edition: 'standard', number: null, why: 'none_left', test: false }, items: { owned: [{ entitlement: 'car-oc-hyper', sku: r.sku, granted_at: '2027-01-01', serial: null }], unnumbered: [{ id: '91', why: 'none_left' }] } });
  const res = await A.buy(); assert.equal(res.ok, true); assert.equal(res.receipt.why, 'none_left'); assert.deepEqual(res.receipt.grants, ['car-oc-hyper']);
  assert.ok(A.ents.storeCars().owned.includes('oc-hyper')); assert.ok(!A.ents.has('plaque-founder-edition')); assert.deepEqual(A.iap.unnumbered(), [], 'told on the receipt, so not told twice');
  A.st.items = 'offline'; await A.iap.syncCars(); assert.ok(A.ents.storeCars().owned.includes('oc-hyper'), 'offline, the car stays');
  assert.match(H.noNumber.what, /no number to give you\. You have the regular OC Hypercar now/); assert.match(H.noNumber.how.join(' '), /reportaproblem\.apple\.com.*Request a refund.*the car goes back too/); assert.equal(H.APPLE_REFUND_URL, 'https://reportaproblem.apple.com');
});
await check('...and when that payment finished while the app was closed, the store tells them on the next visit, until they close the note or Apple refunds it', async () => {
  const A = await app({ items: { owned: [{ entitlement: 'car-oc-hyper', sku: r.sku, granted_at: '2027-01-01' }], unnumbered: [{ id: '77', why: 'none_left' }] } });
  await A.iap.syncCars(); assert.deepEqual(A.iap.unnumbered(), [{ id: '77', why: 'none_left' }]);
  A.iap.toldUnnumbered('77'); assert.deepEqual(A.iap.unnumbered(), []);
  A.st.items = { owned: [], unnumbered: [{ id: '78', why: 'duplicate' }] }; await A.iap.syncCars(); assert.equal(A.iap.unnumbered().length, 1); A.st.items = { owned: [], unnumbered: [] }; await A.iap.syncCars(); assert.equal(A.iap.unnumbered().length, 0);
});
await check('a second iPhone: Restore Purchases brings the car, and the number once signed in; offline keeps what the phone knew; signing out leaves the car Apple says was paid for, without the number', async () => {
  const A = await app({ account: '', store: true, items: { owned: FULL(9), unnumbered: [] } }); A.st.bought.push({ productId: 'com.topspeedoc.ultra.hypercar_founder', transactionId: '91', purchaseDate: '2027-01-01' });
  const before = await A.payments.PAYMENTS.restore(); assert.match(before.message, /Sign in to your account to get your Founder Edition.s number back/); assert.ok(A.ents.storeCars().owned.includes('oc-hyper')); assert.ok(!A.ents.has('plaque-founder-edition'));
  A.st.account = 'u1'; const after = await A.payments.PAYMENTS.restore(); assert.ok(after.ok && A.log.includes('redeem')); assert.equal(A.ents.serialOf('plaque-founder-edition'), 9);
  A.st.items = 'offline'; await A.iap.syncCars(); assert.equal(A.ents.serialOf('plaque-founder-edition'), 9);
  A.st.account = ''; await A.iap.syncCars(); assert.ok(!A.ents.has('plaque-founder-edition')); assert.ok(A.ents.storeCars().owned.includes('oc-hyper'));
});
await check('the regular car in the app needs no account and no hold: Apple\'s own purchase, $9.99, and not for somebody who has the car', async () => {
  const A = await app({ account: '', store: true }), res = await A.buy(r.sku); assert.equal(res.ok, true); assert.deepEqual(A.log, ['plain purchase hypercar_regular']); assert.ok(A.ents.storeCars().owned.includes('oc-hyper')); assert.ok(!A.ents.has('plaque-founder-edition'));
  const no = await A.buy(r.sku, ['oc-hyper']); assert.match(no.message, /in your garage already/); assert.equal(A.log.length, 1);
});
await check('the App Store products: both ids, what the owner types into App Store Connect, and the app\'s own purchase handler', () => {
  assert.equal(G.iap.IAP_PRODUCTS['hypercar-founder'], 'com.topspeedoc.ultra.hypercar_founder'); assert.equal(G.iap.IAP_PRODUCTS['hypercar-regular'], 'com.topspeedoc.ultra.hypercar_regular');
  const doc = readFileSync(root + 'ios-app/store/products.md', 'utf8'), swift = readFileSync(root + 'ios-app/ios/App/App/OCApple.swift', 'utf8');
  for (const [id, price] of [['hypercar_founder', '$24.99'], ['hypercar_regular', '$9.99']]) assert.ok(doc.split(/\n#+ /).some((l) => l.includes(`com.topspeedoc.ultra.${id}`) && l.includes(price)), `${id} at ${price} in products.md`);
  // (the fields as the owner types them: name up to 30 characters, description up to 45)
  const typed = [...doc.matchAll(/^- (Display name|Description) \((\d+)\): `([^`]+)`/gm), ...[...doc.matchAll(/^\| (Display Name|Description) \| `([^`]+)` \((\d+) characters\) \|$/gm)].map((m) => [m[0], m[1], m[3], m[2]])]; assert.ok(typed.length >= 10);
  for (const [, field, n, text] of typed) { assert.equal(text.length, Number(n), `${field} "${text}"`); assert.ok(text.length <= (field === 'Description' ? 45 : 30), `${field} "${text}" is ${text.length} characters`); }
  assert.match(swift, /"hypercar_founder"/); assert.doesNotMatch(swift, /"hypercar_regular"/);
  assert.match(readFileSync(root + 'server/supabase/functions/_shared/cars.ts', 'utf8'), /hypercar_founder: FOUNDER/);
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
