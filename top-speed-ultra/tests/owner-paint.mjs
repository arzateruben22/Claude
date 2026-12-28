// The owner's own copy lends every store paint (src/ultra/bridge.ts). A lent finish must never take the place of the choice that is
// saved for a paint you bought (src/store/locker.ts).
//   node tests/owner-paint.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const box = new Map();
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, String(v)); }, removeItem: (k) => { box.delete(k); } };
globalThis.sessionStorage = globalThis.localStorage;
const { outputFiles } = await build({
  stdin: { contents: `export * from './src/store/locker'; export { lendUltra } from './src/ultra/bridge';`, resolveDir: process.cwd() },
  bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'silent', loader: { '.webp': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl' },
  // (what is bought comes from the account: here one paint is)
  plugins: [{ name: 'bought', setup(b) { b.onLoad({ filter: /store\/entitlements\.ts$/ }, () => ({ contents: `export const has = (id) => id === globalThis.BOUGHT;` })); } }],
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const CAR = 'vela-e', KEY = 'ocu.store.equipped', [mine, lent] = M.FOUNDERS_COLLECTION.map((e) => e.id);
globalThis.BOUGHT = mine;

test('a lent finish is on the car while it is lent, and the bought one is back after', () => {
  assert.ok(M.equipPaint(CAR, mine)); const saved = box.get(KEY);
  assert.equal(M.equipPaint(CAR, lent), false, 'not lent, not bought: refused');
  M.lendUltra([]);
  assert.equal(M.equippedPaintId(CAR), mine, 'nothing lent put on yet: the saved one');
  assert.ok(M.equipPaint(CAR, lent)); assert.equal(M.equippedPaintId(CAR), lent); assert.equal(box.get(KEY), saved, 'the saved choice is untouched');
  M.lendUltra(null);
  assert.equal(M.equippedPaintId(CAR), mine); assert.equal(box.get(KEY), saved);
});
test('the factory paint put on while lending leaves the saved choice too', () => {
  const saved = box.get(KEY); M.lendUltra([]);
  assert.ok(M.equipPaint(CAR, null)); assert.equal(M.equippedPaintId(CAR), null); assert.equal(box.get(KEY), saved);
  M.lendUltra(null); assert.equal(M.equippedPaintId(CAR), mine);
});
test('with nothing lent it is saved as before', () => {
  assert.ok(M.equipPaint(CAR, null)); assert.equal(M.equippedPaintId(CAR), null); assert.deepEqual(JSON.parse(box.get(KEY)), { paint: {} });
});
