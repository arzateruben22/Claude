// The full-screen ad after every 5th run (owner, 2026-12-23): the counting and who may see it, without a browser.
//   node --experimental-strip-types --no-warnings --test tests/ads-fifth-run.mjs
// The rule is src/ads/fifth-run.ts; the gem wallet's facts come from its real ledger (src/ultra/rules.ts). The moment on the
// results screen is checked in the app build: tests/app-build.mjs --only=fifth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVERY, READ_MS, readCount, isPlay, isDue, isSoon, hasBought, maySee } from '../src/ads/fifth-run.ts';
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
