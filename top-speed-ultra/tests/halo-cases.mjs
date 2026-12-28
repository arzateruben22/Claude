// The OC Halo in the cases (owner, 2026-12-23: "both"; Epic, tier 3 of 4). CPU only. Run it both ways:
//   HALO_SWITCH=off node --import ./tests/halo-on.mjs --experimental-strip-types --no-warnings --test tests/halo-cases.mjs   (switch off)
//   node --import ./tests/halo-on.mjs --experimental-strip-types --no-warnings --test tests/halo-cases.mjs                   (switch on)
// Off: in no pool, draw, price or list, and a ledger that names it still loads. On: an ordinary Epic (675 gems or 225 Style
// Credits, never cash), six Epics at 1.5% each, the four tiers' odds where they were, no guarantee, a case issued before keeps
// its own odds, and what a screen shows is what is drawn: by the game's copy and by the server's, for every mix of items owned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as R from '../src/ultra/rules.ts';
import * as S from '../server/supabase/functions/_shared/rules.ts';
import { handleUltra } from '../server/supabase/functions/_shared/ultra.ts';

const { HALO, LUNA, TEMPESTA, POOL, TIERS, ITEMS, ODDS, fresh, item, quote, transact, chance, chanceNew, newerItems, available, price } = R;
const ON = HALO.on, H = HALO.item, only = (on) => ({ skip: ON !== on && `switch is ${ON ? 'on' : 'off'}` });
const US = { now: R.SEASON_START, age: 18, country: 'US', sandbox: true, garage: true, wardrobe: true };
const FIVE = ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', 'tempesta', 'luna'], SIX = [...FIVE, 'oc_halo'];
const NEW = { ...POOL, epic: SIX }, OLD = { ...POOL, epic: FIVE };
const OLDER = { common: ['coastal_plate_frame', 'coastline_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber'], epic: ['prism_garage_lighting', 'prism_street_set', 'tempesta'], ultra: ['aurora_wrap', 'aurora_shift_set'] };
const boxes = (pool, n = 1) => Array.from({ length: n }, (_, i) => ({ id: 'box/' + i, version: 1, cost: 0, source: 'earned', pool: structuredClone(pool), odds: [...ODDS] }));
const before = (pool, n = 1) => boxes(pool, n).map(({ odds, ...c }) => c);   // (issued before 2026-12-23: the old rules)
const start = (x) => ({ ...fresh(US.now), ...x }), rich = (x) => start({ gems: 5000, earned: 5000, styleCredits: 1000, ...x });
let seq = 0;
const act = (s, i, ctx = US, M = R) => M.transact(s, { ...i, id: 'h' + seq++, revision: s.revision }, ctx);
const epicRoll = (index) => ({ ...US, random: (max) => (max === 10000 ? 9000 : index) });
function rng(seed) { let a = seed >>> 0; return (max) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max); }; }

test('the server copy is the same file, and the switch is one line', () => {
  const src = readFileSync('src/ultra/rules.ts', 'utf8');
  assert.equal(src, readFileSync('server/supabase/functions/_shared/rules.ts', 'utf8'));
  assert.equal(src.match(/^export const HALO = /gm).length, 1);
  assert.equal(S.HALO.on, ON); assert.deepEqual(S.POOL, POOL); assert.deepEqual(S.ODDS, ODDS); assert.deepEqual(S.ITEMS, ITEMS);
});

test('off: in no pool, draw, price or list; a ledger or a case that names it still loads and never draws it', only(false), () => {
  assert.deepEqual(POOL.epic, FIVE); assert.ok(!ITEMS.some((i) => i.id === H)); assert.equal(available(H, US), false);
  for (const type of ['buy', 'redeem', 'pin']) assert.throws(() => act(rich(), { type, item: H }), /unavailable/);
  assert.throws(() => act(rich({ owned: [H] }), { type: 'equip', item: H }));
  const s = start({ cases: boxes(NEW, 2) });
  assert.deepEqual([quote(s).rows[2].items, chance(s, H), chance(s, TEMPESTA.item)], [FIVE, 0, 180]);
  for (let i = 0; i < 5; i++) assert.notEqual(act(s, { type: 'open' }, epicRoll(i)).reveal.item, H);
});

test('on: an ordinary Epic at an Epic\'s price, for gems or Style Credits and never cash', only(true), () => {
  assert.deepEqual(POOL.epic, SIX);
  const d = item(H), same = item('prism_street_set');
  assert.deepEqual([d.name, d.slot, d.tier, d.kind, d.gems, d.credits, d.caseOnly], ['OC Halo', 'body', 'epic', 'case', 675, 225, undefined]);
  assert.deepEqual([d.gems, d.credits], [same.gems, same.credits]);
  // no line of the store sells it, and no bundle, pack or collection holds it
  assert.ok(!JSON.stringify(R.BUNDLES).includes(H));
  for (const f of ['src/store/catalog.ts', 'server/supabase/functions/_shared/catalog.ts']) { let t = ''; try { t = readFileSync(f, 'utf8'); } catch { continue; } assert.doesNotMatch(t, /oc_halo|OC Halo/, f); }
});

test('on: 1.5% each of six, 1.8% on a case from before it; the tier odds never move, whatever is owned or was spent', only(true), () => {
  for (const id of SIX) {
    assert.equal(chance(start({ cases: boxes(NEW) }), id), 150, id); assert.equal(chanceNew(start({}), id), 150);
    assert.equal(chance(start({ cases: boxes(OLD) }), id), id === H ? 0 : 180, id);
  }
  assert.equal(chance(start({ cases: boxes(OLDER) }), TEMPESTA.item), 300);
  for (let m = 0; m < 64; m++) for (const extra of [{}, { epicMisses: 7, ultraMisses: 20 }, { gems: 9999, purchased: 9999 }]) {
    const owned = SIX.filter((_, i) => m >> i & 1), s = start({ owned, ...extra, cases: boxes(NEW) }), q = quote(s);
    assert.deepEqual(q.rows.map((r) => r.bp), [6000, 3000, 900, 100]);
    assert.deepEqual(q.rows[2].items, SIX.filter((x) => !owned.includes(x)));
    if (!owned.includes(H)) assert.equal(chance(s, H), 900 / (6 - owned.length));
  }
});

// Every case and every mix of owned Epics, each roll and each pick asked of the draw itself: the exact share of the 10,000 rolls
// that ends in each item is the figure the screens print. Not a sample; both copies.
test('shown is drawn, counted exactly: 64 mixes of owned items, five kinds of case, the game\'s copy and the server\'s', () => {
  let counted = 0;
  for (const [what, deal, pool] of [['now', boxes, NEW], ['before it', boxes, OLD], ['older', boxes, OLDER], ['old rules', before, NEW], ['old rules, before it', before, OLD]]) for (let m = 0; m < 64; m++) for (const held of deal === before ? [{}, { epicMisses: 7, ultraMisses: 7 }, { ultraMisses: 15 }, { tempestaMisses: 3 }, { ultraMisses: 23 }] : [{}, { epicMisses: 7, ultraMisses: 22 }, { tempestaMisses: 3 }]) {
    if (held.tempestaMisses && m >> 3 & 1) continue;   // (no ledger counts toward a Tempesta it owns)
    const s = start({ ...held, owned: SIX.filter((_, i) => m >> i & 1), cases: deal(pool) });
    const by = [R, S].map((M) => {
      const share = {}, roll = (at, pick) => { let size = 0; const r = M.transact(s, { type: 'open', id: 'x', revision: 0 }, { ...US, random: (max) => { if (max === 10000) return at; size = max; return Math.min(pick, max - 1); } }).reveal; return [r.item || 'nothing/' + r.tier, size]; };
      const edges = [0]; for (const r of M.quote(s).rows) edges.push(edges.at(-1) + r.bp);
      assert.equal(edges.at(-1), 10000);
      for (let e = 0; e < 4; e++) { const [a, b] = [edges[e], edges[e + 1]]; if (a === b) continue;
        assert.equal(roll(a, 0)[0], roll(b - 1, 0)[0]);   // (the whole band draws from one tier)
        const n = roll(a, 0)[1] || 1; for (let i = 0; i < n; i++) { const id = roll(a, i)[0]; share[id] = (share[id] ?? 0) + (b - a) / n; } }
      return share;
    });
    assert.deepEqual(by[0], by[1], what);
    for (const id of new Set(Object.values(NEW).flat())) { assert.ok(Math.abs((by[0][id] ?? 0) - chance(s, id)) < 1e-9, `${what} ${m} ${id}: drawn ${by[0][id]} shown ${chance(s, id)}`); counted++; }
  }
  console.log(`# ${counted} figures counted`);
});

test('on: 240,000 opens of the server\'s copy against the game\'s figures, new and older cases', only(true), () => {
  for (const [pool, seed] of [[NEW, 31], [OLD, 32]]) {
    const random = rng(seed), n = 120000, seen = {}, s = start({ cases: boxes(pool) });
    for (let i = 0; i < n; i++) { const r = S.transact(s, { type: 'open', id: 'x', revision: 0 }, { ...US, random }).reveal; seen[r.item] = (seen[r.item] ?? 0) + 1; }
    for (const t of TIERS) for (const id of pool[t]) { const p = chance(s, id) / 10000, sd = Math.sqrt(p * (1 - p) / n); assert.ok(Math.abs((seen[id] ?? 0) / n - p) < 4.5 * sd, `${id}: ${seen[id] / n} shown ${p}`); }
    assert.equal(!!seen[H], pool === NEW);
    console.log(`# ${pool === NEW ? 'new case' : 'case from before'}: OC Halo ${(100 * (seen[H] ?? 0) / n).toFixed(2)}%, Tempesta ${(100 * seen.tempesta / n).toFixed(2)}%`);
  }
});

test('on: a case bought after it joined holds six, one waiting keeps five, and each opens at its own odds in turn', only(true), () => {
  let s = act(rich({ cases: boxes(OLD) }), { type: 'cases', count: 1 });
  assert.deepEqual(s.cases.map((c) => c.pool.epic.length), [5, 6]); assert.deepEqual(s.cases[1].pool, POOL); assert.deepEqual(newerItems(s), [H]);
  assert.deepEqual([chance(s, H), chanceNew(s, H)], [0, 150]);
  s = act(act(s, { type: 'open' }, { ...US, random: () => 0 }), { type: 'dismiss' });
  assert.equal(chance(s, H), 150); assert.deepEqual(newerItems(s), []);
  assert.equal(act(s, { type: 'open' }, epicRoll(5)).reveal.item, H);
});

test('a wallet from v119 with a waiting case: the odds it showed there and the item each roll drew there, unchanged, in both copies', () => {
  const v = JSON.parse(readFileSync('tests/data/wallet-v119.json', 'utf8')); assert.equal(v.wallet.cases.length, 1);
  for (const M of [R, S]) {
    assert.deepEqual(M.quote(v.wallet).rows, v.rows); assert.equal(v.rows.reduce((n, r) => n + r.bp, 0), 10000);
    for (const [at, items] of Object.entries(v.draws)) items.forEach((id, i) => assert.equal(M.transact(v.wallet, { type: 'open', id: 'x', revision: v.wallet.revision }, { ...US, now: v.now, random: (m) => (m === 10000 ? +at : Math.min(i, m - 1)) }).reveal.item, id, at + '/' + i));
    assert.equal(M.chance(v.wallet, H), 0);
  }
});

test('on: no number of cases is sure to bring it: 300 of the worst luck leave it at 1.5%', only(true), () => {
  let s = start({ cases: boxes(NEW, 300) });
  for (let n = 0; n < 300; n++) { assert.equal(chance(s, H), 150); s = act(act(s, { type: 'open' }, { ...US, random: () => 0 }), { type: 'dismiss' }); }
  assert.deepEqual([s.owned.includes(H), chance(s, H)], [false, 150]);
});

test('on: bought once; never a second copy; worn in the one body slot', only(true), () => {
  const g = act(rich(), { type: 'buy', item: H }), c = act(rich(), { type: 'redeem', item: H });
  assert.deepEqual([g.gems, g.owned.includes(H), price(g, H)], [4325, true, 0]); assert.deepEqual([c.styleCredits, c.gems], [775, 5000]);
  for (const s of [g, c]) for (const type of ['buy', 'redeem']) assert.throws(() => act(s, { type, item: H }), /Already owned/);
  assert.throws(() => act(start({ gems: 674, earned: 674 }), { type: 'buy', item: H }), /Insufficient/);
  assert.throws(() => act(start({ styleCredits: 224 }), { type: 'redeem', item: H }), /Insufficient/);
  const req = { type: 'buy', item: H, id: 'once', revision: 0 }, one = transact(rich(), req, US); assert.equal(transact(one, req, US), one);
  assert.throws(() => act(rich(), { type: 'equip', item: H }), 'worn without owning it');
  assert.equal(act(g, { type: 'equip', item: H }).equipped.body, H);
  assert.equal(act({ ...g, owned: [...g.owned, 'oc_vespera'], equipped: { body: H } }, { type: 'equip', item: 'oc_vespera' }).equipped.body, 'oc_vespera');
  assert.equal(chance(start({ owned: [H], cases: boxes(NEW) }), TEMPESTA.item), 180);
  const all = act(start({ owned: [...SIX], cases: boxes(NEW) }), { type: 'open' }, epicRoll(0)); assert.deepEqual([all.reveal.item, all.styleCredits], ['', 75]);
});

test('on: a request that brings its own odds, pool, price or prize changes nothing', only(true), () => {
  const s = rich({ cases: boxes(OLD) }), lie = { odds: [0, 0, 10000, 0], pool: { ...NEW, common: [H] }, gems: 1, price: 0, cost: 0, tier: 'epic' };
  for (const M of [R, S]) {
    assert.equal(act(s, { type: 'buy', item: H, ...lie }, US, M).gems, 4325);
    const q = act(s, { type: 'cases', count: 1, ...lie }, US, M); assert.deepEqual([q.cases[1].odds ?? null, q.cases[1].pool], [ODDS, POOL]); assert.equal(q.gems, 5000 - R.CASE_PRICES[1]);
    assert.notEqual(act(s, { type: 'open', item: H, ...lie }, epicRoll(4), M).reveal.item, H);
  }
});

test('on: ages and places as every case item', only(true), () => {
  const kid = { ...US, age: 1 }, be = { ...US, country: 'BE' };
  assert.throws(() => act(rich(), { type: 'buy', item: H }, kid), /Purchases unavailable/);
  for (const ctx of [kid, be, { ...US, country: 'CA' }]) { assert.throws(() => act(rich(), { type: 'cases', count: 1 }, ctx), /Paid cases unavailable/); assert.equal(act(start({ cases: boxes(NEW) }), { type: 'open' }, { ...ctx, random: (m) => (m === 10000 ? 9000 : 5) }).reveal.item, H, 'earned free'); }
  for (const ctx of [US, { ...US, age: 13 }, be, kid, { ...US, off: ['checkout'] }]) { const can = (id) => ['buy', 'redeem'].map((type) => { try { act(rich(), { type, item: id }, ctx); return true; } catch { return false; } }); assert.deepEqual(can(H), can('prism_garage_lighting')); }
});

// The server's handler against in-memory answers, as in luna-cases.mjs.
const url = 'https://example.supabase.co', env = { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: randomUUID(), SUPABASE_ANON_KEY: 'x', ULTRA_GARAGE: '1', ULTRA_WARDROBE: '1', ULTRA_CHECKOUT: 'sandbox' };
globalThis.Deno = { env: { get: (k) => env[k] } };
function account(ledger, age_band = 18, country = 'US') {
  const db = { id: randomUUID(), ledger };
  globalThis.fetch = async (path, o = {}) => {
    if (path === url + '/auth/v1/user') return Response.json({ id: db.id });
    const r = path.slice((url + '/rest/v1/').length);
    if (r.startsWith('ultra_wallets?')) return Response.json([{ state: db.ledger }]);
    if (r.startsWith('ultra_policy?')) return Response.json([{ age_band, country, disabled: [] }]);
    if (r.startsWith('ultra_tempesta_legacy?')) return Response.json([]);
    if (r === 'rpc/ultra_apply') { db.ledger = JSON.parse(o.body).p_state; return Response.json(true); }
    throw new Error('Unexpected ' + path);
  };
  db.call = async (action, parentApproved, revision = db.ledger.revision) => { const r = await handleUltra(new Request(url + '/f', { method: 'POST', headers: { Authorization: 'Bearer ' + randomUUID() }, body: JSON.stringify({ op: 'submit', parentApproved, action: { ...action, id: randomUUID(), revision } }) }), () => { throw Error('no'); }); return { status: r.status, body: await r.json() }; };
  return db;
}
const wallet = (x) => ({ ...fresh(Date.now() - 60000), gems: 5000, earned: 5000, ...x });
test('server: its purchase, the waiting case, a stale screen, a parent\'s yes, places', async () => {
  const db = account(wallet({ cases: boxes(OLD) })), buy = await db.call({ type: 'buy', item: H });
  if (!ON) { assert.equal(buy.status, 409); assert.equal(db.ledger.gems, 5000); return; }
  assert.equal(buy.status, 200, JSON.stringify(buy.body)); assert.deepEqual([db.ledger.gems, db.ledger.owned.includes(H)], [4325, true]);
  assert.equal((await db.call({ type: 'buy', item: H })).status, 409); assert.equal(db.ledger.gems, 4325);
  assert.equal((await db.call({ type: 'cases', count: 1 })).status, 200); assert.deepEqual(db.ledger.cases.map((c) => c.pool.epic.length), [5, 6]); assert.deepEqual(db.ledger.cases[1].odds, ODDS);
  // a screen left open on odds that have since changed cannot open or buy: the server asks for the revision it showed
  const stale = await db.call({ type: 'open' }, false, db.ledger.revision - 1); assert.notEqual(stale.status, 200); assert.equal(db.ledger.cases.length, 2);
  const teen = account(wallet(), 13);
  for (const a of [{ type: 'buy', item: H }, { type: 'cases', count: 1 }]) assert.equal((await teen.call(a)).status, 403);
  assert.equal((await teen.call({ type: 'buy', item: H }, true)).status, 200);
  assert.equal((await account(wallet(), 1).call({ type: 'buy', item: H }, true)).status, 403);
  assert.notEqual((await account(wallet(), 18, 'BE').call({ type: 'cases', count: 1 })).status, 200);
});
