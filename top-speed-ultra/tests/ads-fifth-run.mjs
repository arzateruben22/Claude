// The full-screen ad after every 5th run (owner, 2026-12-23): the counting and who may see it, without a browser.
//   node --experimental-strip-types --no-warnings --test tests/ads-fifth-run.mjs
// The rule is src/ads/fifth-run.ts; the gem wallet's facts come from its real ledger (src/ultra/rules.ts). The moment on the
// results screen is checked in the app build: tests/app-build.mjs --only=fifth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { EVERY, READ_MS, readCount, isPlay, isDue, isSoon, hasBought, maySee, purchaseMemory } from '../src/ads/fifth-run.ts';
import { fresh, transact, reconcileRefund, PRODUCTS, SEASON_START } from '../src/ultra/rules.ts';

// a player's runs through the rule; each: a mode, or an object; `shown` says at which results an ad came up
function drive(runs, start = 0) {
  let n = start; const at = [];
  runs.forEach((r, i) => {
    const o = typeof r === 'string' ? { mode: r } : r;
    if (!isPlay(o)) return;
    n++;
    if (isDue(n) && !o.rewarded && !o.none && !o.tapped) { at.push(i + 1); n = 0; }
  });
  return { at, n };
}
const P = 'survival', times = (k, v = P) => Array(k).fill(v);

test('none in runs 1 to 4, one after the 5th, then every 5th', () => {
  assert.equal(EVERY, 5); assert.equal(READ_MS, 1500);
  assert.deepEqual(drive(times(4)), { at: [], n: 4 });
  assert.deepEqual(drive(times(16)).at, [5, 10, 15]);
});
test('Free Drive and the device test never count', () => {
  assert.deepEqual(drive(times(20, 'free')), { at: [], n: 0 });
  assert.deepEqual(drive([P, 'free', P, 'free', P, P, 'free', P]).at, [8]);
  assert.equal(isPlay({ mode: P, deviceRun: true }), false);
});
test('no ad ready, a continue ad in that run, or a tap: still due at the next results, and the next wait starts from the one shown', () => {
  for (const why of ['none', 'rewarded', 'tapped']) assert.deepEqual(drive([...times(4), { mode: P, [why]: true }, { mode: P, [why]: true }, ...times(6)]).at, [7, 12], why);
});
test('an ad is made ready one run ahead', () => { assert.deepEqual([0, 3, 4, 5, 9].map(isSoon), [false, false, true, true, true]); });
test('the count survives a restart, and missing or broken storage', () => {
  assert.equal(readCount('4'), 4); assert.deepEqual(drive([P], readCount('4')).at, [1]);
  for (const bad of [null, undefined, '', 'NaN', '-3', '4.5', '1e9', '{"n":4}', 'null', ' 4', '99999999999']) assert.equal(readCount(bad), 0, String(bad));
});

const now = SEASON_START + 3600e3, ctx = { now, age: 18, country: 'US', wardrobe: true, garage: true, signedIn: true, sandbox: true };
const act = (s, i, id) => transact(s, { ...i, id, revision: s.revision }, ctx);
const who = (o = {}) => ({ consented: true, noAds: false, owned: [], wallet: fresh(now), before: false, ...o });
test('a player who has bought nothing may see one; not before the consent questions, not with Remove Ads', () => {
  assert.equal(maySee(who()), true);
  assert.equal(maySee(who({ consented: false })), false);
  assert.equal(maySee(who({ noAds: true })), false);
});
test('any store item, or a purchase seen on this device before, ends them', () => {
  assert.equal(maySee(who({ owned: [{ entitlement: 'graphics-ultra', sku: 'ultra-graphics' }] })), false);
  assert.equal(maySee(who({ before: true })), false);
});
test('every gem product ends them at once: packs, the starter pack, the pass and the Club', () => {
  for (const p of PRODUCTS) {
    const s = act(fresh(now), { type: 'payment', product: p.id }, 'pay-' + p.id);
    assert.equal(hasBought(who({ wallet: s })), true, p.id);
    assert.equal(maySee(who({ wallet: s })), false, p.id);
  }
});
test('gems and cases earned free are not a purchase', () => {
  const s = act(fresh(now), { type: 'found', from: 'road', gems: 5 }, 'find-1');
  assert.ok(s.gems > 0); assert.equal(maySee(who({ wallet: s })), true);
});
test('a wallet that can not be read shows nobody an ad', () => { assert.equal(maySee(who({ wallet: null })), false); });
test('a refunded gem pack is no longer a purchase', () => {
  const s = act(fresh(now), { type: 'payment', product: 'gem_pack_100' }, 'pay-r');
  const r = reconcileRefund(s, { ...ctx, verified: true }, 'pay-r');
  assert.equal(r.refunds[0].status, 'reversed'); assert.equal(hasBought(who({ wallet: r })), false);
});

test('a real purchase is remembered as it is seen; a test one, or any in a test-mode build, never', () => {
  const run = (live, p, saved = false) => { let n = 0; const m = purchaseMemory(live, saved, () => n++); m.note(p); m.note(p); m.note(who()); return [m.known(), n]; };
  const real = who({ owned: [{ sku: 'ultra-graphics' }] }), sandbox = who({ owned: [{ sku: 'ultra-graphics', test: true }] });
  assert.deepEqual(run(true, real), [true, 1]);
  assert.deepEqual(run(true, sandbox), [false, 0]);
  assert.deepEqual(run(true, who()), [false, 0]);
  assert.deepEqual(run(true, who(), true), [true, 0]);
  assert.deepEqual(run(false, real, true), [false, 0]);
});

// The real wiring (src/ads/results-ad.ts with the real store, wallet and change events), bundled as a LIVE app build, which the
// browser checks can't be: a stand-in page, an ad provider that counts what it is asked for, and a pretend account server.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const env = { VITE_PAYMENTS_LIVE: 'true', VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_ANON_KEY: 'pretend' };
let code;
async function liveApp(store = {}) {
  code ??= (await build({ stdin: { resolveDir: ROOT, loader: 'ts', contents: `
    export { resultsAd } from './src/ads/results-ad'; export { adHooks } from './src/ads/hooks'; export { CONFIG } from './src/store/config';
    export { setAuthority } from './src/ultra/authority'; export { startWallet, submit, walletStatus, wallet } from './src/ultra/wallet';
    export { grantIap } from './src/store/entitlements';` },
    bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'error', define: { 'import.meta.env': JSON.stringify(env), __IOS_APP__: 'true', __PRIVATE_GARAGE__: 'false', __START_VENUE__: '""' },
    loader: { '.webp': 'empty', '.jpg': 'empty', '.png': 'empty', '.svg': 'empty', '.css': 'empty' } })).outputFiles[0].text;
  const page = new EventTarget();
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  put('window', page); put('location', { protocol: 'https:', hostname: 'localhost', search: '', hash: '', href: 'https://localhost/' });
  put('document', Object.assign(new EventTarget(), { hidden: false, querySelector: () => null, querySelectorAll: () => [] }));
  put('localStorage', { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } });
  put('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  put('addEventListener', page.addEventListener.bind(page)); put('removeEventListener', page.removeEventListener.bind(page));
  put('requestAnimationFrame', () => 0);
  liveApp.n = (liveApp.n ?? 0) + 1;
  const app = await import('data:text/javascript;base64,' + Buffer.from(code + '\n//' + liveApp.n).toString('base64'));
  assert.equal(app.CONFIG.live, true);
  app.startWallet();
  let loads = 0, consent = true;
  const ad = app.resultsAd({ loadInterstitial: async () => { loads++; return true; } }, () => consent);
  const tick = () => new Promise((r) => setTimeout(r, 5));
  await tick();
  return { app, ad, store, tick, loads: () => loads, consent: (v) => { consent = v; }, run: async () => { app.adHooks.results({ mode: P, deviceRun: false, rewarded: false }); await tick(); } };
}
const account = () => {
  let s = fresh(now), n = 0;
  return { account: 'pretend-user', policy: () => ({ age: 18, country: 'US' }), read: async () => s, price: async () => null,
    submit: async (a) => (s = transact(s, { ...a, id: 'live-' + ++n, revision: s.revision }, { ...ctx, sandbox: false, verified: true, expiresAt: now + 30 * 864e5 })) };
};
test('live wiring: nothing bought, one ad is made ready at the 4th run', async () => {
  const t = await liveApp();
  for (let i = 0; i < 3; i++) await t.run();
  assert.equal(t.loads(), 0); await t.run();
  assert.equal(t.loads(), 1); assert.equal(t.ad.state().allowed, true); t.ad.stop();
});
test('live wiring: consent not answered, no ad is asked for with one due', async () => {
  const t = await liveApp(); t.consent(false);
  for (let i = 0; i < 6; i++) await t.run();
  assert.equal(t.loads(), 0); assert.equal(t.ad.state().allowed, false); t.ad.stop();
});
for (const p of PRODUCTS) test(`live wiring: ${p.id} bought after run 1, signed out before run 2: none at the 5th, nor after a restart`, async () => {
  const t = await liveApp();
  t.app.setAuthority(account()); await t.tick();
  await t.run();
  await t.app.submit({ type: 'payment', product: p.id });
  t.app.setAuthority(null); await t.tick();
  assert.equal(t.app.walletStatus(), ''); assert.equal(t.app.wallet().purchased, 0);   // (the guest's wallet is empty)
  for (let i = 0; i < 5; i++) await t.run();
  assert.equal(t.ad.state().count, 6); assert.equal(t.ad.state().allowed, false); assert.equal(t.loads(), 0); t.ad.stop();
  const u = await liveApp(t.store); await u.run();
  assert.equal(u.ad.state().allowed, false); assert.equal(u.loads(), 0); u.ad.stop();
});
test('live wiring: a store item bought after run 1 and gone from the ledger later: remembered', async () => {
  const t = await liveApp(); await t.run();
  t.app.grantIap([{ entitlement: 'graphics-ultra', sku: 'ultra-graphics', granted_at: '2026-12-23T00:00:00Z' }]); t.app.grantIap([]);
  for (let i = 0; i < 4; i++) await t.run();
  assert.equal(t.ad.state().allowed, false); assert.equal(t.loads(), 0); t.ad.stop();
});
