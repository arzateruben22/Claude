// The Tempesta from After Hours Cases (owner, 2026-12-17 ~7:41 PM PT, "the middle route"; built 2026-12-21).
// CPU only: node --experimental-strip-types --no-warnings --test tests/tempesta-cases.mjs
// What it proves: the odds table sums to 100% in every state; the Tempesta's own counter lands it by case TEMPESTA.by
// for 10,000 simulated players on earned cases only (and with any prior Epic/Ultra counters, the Ultra guarantee
// still holding); owners keep it across the save migration; an owned Tempesta converts like any owned item and is
// never the guaranteed item again; a Belgian or under-13 player reaches it on earned cases alone (13+ may buy cases; owner, 2026-12-21); and no direct
// purchase path exists (credits, gems, Style Credits or money).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LUNA, TEMPESTA, GUARANTEE, POOL, TIERS, PRODUCTS, BUNDLES, ITEMS, CASE_PRICES, SEASON_START, GOALS,
  fresh, item, quote, transact, reconcile, tempestaDue, available, featured, topUp,
} from '../src/ultra/rules.ts';
import * as P from '../src/game/progress.ts';

const DAY = 86_400_000, WEEK = 7 * DAY;
const US = { now: SEASON_START, age: 18, country: 'US', sandbox: true, garage: true, wardrobe: true };
const BE = { ...US, age: 18, country: 'BE' };
const TEEN = { ...US, age: 13, country: 'US' };
const goals = Object.keys(GOALS);
const queued = (n = 1) => Array.from({ length: n }, (_, i) => ({ id: 'fixture/' + i, version: 1, cost: 0, source: 'earned', pool: structuredClone(POOL) }));
const start = (changes) => ({ ...fresh(US.now), ...changes });
let seq = 0;
const act = (s, intent, ctx) => transact(s, { ...intent, id: 't' + (seq++), revision: s.revision }, ctx);
// a seeded generator, so a failure names a reproducible player (test randomness never reaches the production draw)
function rng(seed) { let a = seed >>> 0; return (max) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max); }; }

test('the odds table sums to exactly 100% in every collection and counter state, and the Tempesta row is exact', () => {
  const ids = TIERS.flatMap((t) => POOL[t]);
  assert.equal(POOL.epic.includes(TEMPESTA.item), true);
  assert.equal(item(TEMPESTA.item).tier, 'epic');
  assert.equal(TIERS.indexOf(TEMPESTA.tier), 2, 'Epic is tier 3 of 4');
  let states = 0;
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const owned = ids.filter((_, i) => mask & (1 << i));
    for (let u = 0; u < GUARANTEE.ultra; u++) for (let e = 0; e <= Math.min(u, GUARANTEE.epic - 1); e++) for (let t = 0; t < TEMPESTA.by; t++) {
      const has = owned.includes(TEMPESTA.item);
      if (has && t) continue;                                         // an owner's counter is 0
      if (t + 1 >= TEMPESTA.by && u + 1 >= GUARANTEE.ultra) continue; // unreachable (pulled one case earlier)
      const q = quote(start({ owned, epicMisses: e, ultraMisses: u, tempestaMisses: t }));
      let total = 0;
      for (const r of q.rows) total += r.items.length ? r.items.reduce((n) => n + r.bp / r.items.length, 0) : r.bonus ? r.bp : 0;
      assert.ok(Math.abs(total - 10000) < 1e-6 && q.rows.reduce((n, r) => n + r.bp, 0) === 10000, `sum ${total} for owned=${owned} e=${e} u=${u} t=${t}`);
      const epic = q.rows[2];
      if (q.tempesta.forced) assert.deepEqual([q.tempesta.bp, epic.bp, epic.items.join()], [10000, 10000, TEMPESTA.item]);
      else assert.equal(q.tempesta.bp, epic.items.includes(TEMPESTA.item) ? epic.bp / epic.items.length : 0);
      assert.equal(q.tempesta.in, has ? 0 : q.tempesta.forced ? 1 : TEMPESTA.by - t);
      states++;
    }
  }
  // the published table: nothing owned, no guarantee due (three Rares since 2026-12-22, with the Rooftop Key)
  const q = quote(fresh(US.now));
  assert.deepEqual(q.rows.map((r) => [r.tier, r.bp, r.items.length]), [['common', 6000, 3], ['rare', 3000, 4], ['epic', 900, LUNA.on ? 5 : 4], ['ultra', 100, 3]]);
  // (2026-12-22) four Epic items: 2.25% each; with Luna in the pool (rules.ts LUNA.on) five: 1.8% each
  assert.deepEqual([q.tempesta.bp, q.tempesta.misses, q.tempesta.in], [LUNA.on ? 180 : 225, 0, TEMPESTA.by]);
  assert.equal(quote(start({ epicMisses: 7, ultraMisses: 7 })).tempesta.bp, LUNA.on ? 1980 : 2475, 'on the Epic guarantee the Tempesta is 24.75% (19.8% with Luna)');
  assert.ok(states > 100000, `${states} states`);
});

// Two Pacific weeks of six distinct weekly goals each, opening every earned case as it comes. No gems are spent.
function earnedOnly(ctx, random, initial = fresh(ctx.now), weeks = 2) {
  let s = initial, opened = 0, at = 0;
  for (let w = 0; w < weeks && !at; w++) {
    const now = SEASON_START + w * WEEK + DAY;
    for (const g of goals.slice(0, 6)) {
      s = act(s, { type: 'event', event: g }, { ...ctx, now });
      while (s.cases.length && !at) {
        s = act(s, { type: 'open' }, { ...ctx, now, random });
        opened++;
        if (s.reveal.item === TEMPESTA.item) at = opened;
        assert.ok(!s.reveal || s.ultraMisses < GUARANTEE.ultra);
        s = act(s, { type: 'dismiss' }, { ...ctx, now });
      }
    }
  }
  return { s, at, opened };
}

test(`the guarantee fires by case ${TEMPESTA.by} for 10,000 simulated players on earned cases only`, () => {
  const hist = Array(TEMPESTA.by + 1).fill(0);
  for (let p = 0; p < 10000; p++) {
    const { s, at } = earnedOnly(US, rng(p + 1));
    assert.ok(at >= 1 && at <= TEMPESTA.by, `player ${p}: Tempesta at case ${at}`);
    assert.equal(s.purchased, 0); assert.equal(s.history.some((h) => h.cents > 0 || h.label.includes('After Hours Case') && h.gems < 0), false);
    assert.ok(s.owned.includes(TEMPESTA.item)); assert.equal(s.tempestaMisses, 0);
    hist[at]++;
  }
  const early = hist[1] + hist[2] + hist[3];
  // 1 - 0.9775^3 = 6.60% before the guarantee (2.25% a case: 9% Epic over four Epic items); the rest exactly on case 4
  // (with Luna, five: 1 - 0.982^3 = 5.30%; the bounds move with it, the same width either side)
  assert.ok(LUNA.on ? early > 420 && early < 640 : early > 550 && early < 775, `natural drops before the guarantee: ${early} of 10,000`);
  assert.equal(hist.reduce((a, b) => a + b, 0), 10000);
  console.log(`# Tempesta reached at case 1/2/3/4: ${hist.slice(1).join(' / ')} of 10,000 (all by case ${TEMPESTA.by})`);
});

test('with any prior Epic and Ultra counters, both the Tempesta (by case 4) and the Ultra (within 24) guarantees hold', () => {
  let pulled = 0;
  for (let p = 0; p < 10000; p++) {
    const random = rng(90000 + p), u = random(GUARANTEE.ultra), e = random(Math.min(u, GUARANTEE.epic - 1) + 1);
    let s = start({ epicMisses: e, ultraMisses: u, cases: queued(TEMPESTA.by) }), at = 0, ultraAt = 0;
    for (let n = 1; n <= TEMPESTA.by; n++) {
      s = act(s, { type: 'open' }, { ...US, random });
      if (s.reveal.item === TEMPESTA.item && !at) at = n;
      if (s.reveal.tier === 'ultra' && !ultraAt) ultraAt = n;
      s = act(s, { type: 'dismiss' }, US);
    }
    assert.ok(at && at <= TEMPESTA.by, `player ${p} (e=${e}, u=${u}): Tempesta at ${at}`);
    if (u + TEMPESTA.by >= GUARANTEE.ultra) assert.ok(ultraAt && ultraAt <= GUARANTEE.ultra - u, `player ${p} (u=${u}): Ultra at ${ultraAt}`);
    if (u === GUARANTEE.ultra - TEMPESTA.by && at === TEMPESTA.by - 1) pulled++;
  }
  assert.ok(pulled > 0, 'the collision case (Ultra due on case 4) was exercised');
  // the collision state itself: Ultra due on case 4 pulls the Tempesta to case 3
  const s = start({ ultraMisses: GUARANTEE.ultra - 2, tempestaMisses: TEMPESTA.by - 2, cases: queued(2) });
  assert.equal(tempestaDue(s), true);
  const a = act(s, { type: 'open' }, { ...US, random: () => 0 });
  assert.equal(a.reveal.item, TEMPESTA.item);
  const b = act(act(a, { type: 'dismiss' }, US), { type: 'open' }, { ...US, random: () => 0 });
  assert.equal(b.reveal.tier, 'ultra');
  assert.throws(() => quote(start({ ultraMisses: GUARANTEE.ultra - 1, tempestaMisses: TEMPESTA.by - 1 })), /Invalid guarantee counters/);
});

test('paid cases are 13+: a 13-17 player may spend gems on a case, on the same odds and counter', () => {
  for (const age of [13, 17, 18]) {
    const s = act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...US, age });
    assert.equal(s.gems, 3000 - 150, `age ${age}`);
  }
  for (const age of [0, 1, 12]) assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...US, age }), /Paid cases unavailable/, `age ${age}`);
  assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...TEEN, country: 'BE' }), /Paid cases unavailable/);
  assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...TEEN, off: ['cases'] }), /Paid cases unavailable/);
});

test('a Belgian player and an under-13 player reach the Tempesta on earned cases alone, by the same case 4', () => {
  for (const [who, ctx] of [['Belgium', BE], ['Belgium, 13-17', { ...TEEN, country: 'BE' }], ['under 13', { ...US, age: 1 }]]) {
    // they cannot buy a case with any gems, earned ones included
    assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, ctx), /Paid cases unavailable/, who);
    for (let p = 0; p < 2000; p++) {
      const { s, at, opened } = earnedOnly(ctx, rng(50000 + p));
      assert.ok(at >= 1 && at <= TEMPESTA.by && opened === at, `${who} player ${p}: case ${at}`);
      assert.equal(s.purchased, 0);
    }
  }
  // with every draw a miss, exactly on case 4, in the second Pacific week (2 earned cases a week)
  const { s, at } = earnedOnly(BE, () => 0);
  assert.equal(at, TEMPESTA.by);
  assert.equal(s.history.filter((h) => h.label === 'Opened After Hours Case').length, TEMPESTA.by);
});

test('the arithmetic: earned cases 2 a week; earned gems and the case price match the stated plan', () => {
  // goals 3 and 6 give a case each; goal 5 gives 25 gems
  let s = fresh(SEASON_START);
  for (const g of goals.slice(0, 6)) s = act(s, { type: 'event', event: g }, { ...US, now: SEASON_START + DAY });
  assert.equal(s.cases.length, 2); assert.equal(s.gems, 25);
  for (const g of goals.slice(6)) s = act(s, { type: 'event', event: g }, { ...US, now: SEASON_START + DAY });
  assert.equal(s.cases.length, 2, 'no more than 2 earned cases a week');
  for (const [event, gems] of [['tutorial', 100], ['career', 50], ['achievement', 100], ['solo', 15], ['daily', 5]]) {
    const before = s.gems; s = act(s, { type: 'event', event }, { ...US, now: SEASON_START + DAY }); assert.equal(s.gems - before, gems, event);
  }
  assert.equal(s.gems, 25 + 270);
  assert.equal(CASE_PRICES[1], 150);
  // the most it can take, paying from an empty wallet: 4 cases, 600 gems, one $9.99 pack
  const most = topUp(fresh(US.now), TEMPESTA.by * CASE_PRICES[1]);
  assert.deepEqual([TEMPESTA.by * CASE_PRICES[1], most.product.cents], [600, 999]);
});

test('owners keep the Tempesta across the save migration; credits spent are neither refunded nor charged', () => {
  const T = P.TEMPESTA_CAR;
  assert.equal(T, TEMPESTA.car);
  // an old save past the old 150-mile gate, an old save that announced it, a profile that holds it
  assert.equal(P.legacyTempesta({ v: 1, miles: 160 }, ['rossini-gt']), true);
  assert.equal(P.legacyTempesta({ v: 1, miles: 20, announced: [T] }, ['rossini-gt']), true);
  assert.equal(P.legacyTempesta(null, ['rossini-gt', T]), true);
  assert.equal(P.legacyTempesta({ v: 1, miles: 149.9 }, ['rossini-gt']), false);
  assert.equal(P.legacyTempesta(null, ['rossini-gt']), false);
  // decided once: a save that already carries the field keeps its answer (a case-won car never becomes legacy)
  assert.equal(P.legacyTempesta({ v: 1, miles: 400, tempesta: { legacy: false } }, ['rossini-gt', T]), false);
  assert.equal(P.legacyTempesta({ v: 1, miles: 0, tempesta: { legacy: true } }, ['rossini-gt']), true);
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
  const store = mem(); store.setItem(P.PROGRESS_KEY, JSON.stringify({ v: 1, miles: 212 }));
  const wallet = { c: 1234, cash() { return this.c; }, add(x) { this.c += x; } };
  const pr = new P.Progress(store, wallet, () => SEASON_START, ['rossini-gt', 'rossini-brio', T]);
  assert.ok(pr.s.tempesta.legacy && pr.tempestaOwned() && pr.earnedCars().includes(T));
  pr.save();
  const again = new P.Progress(store, wallet, () => SEASON_START, ['rossini-gt']);
  assert.ok(again.tempestaOwned(), 'still owned on the next load, from the saved flag');
  assert.equal(wallet.c, 1234, 'the cash balance is untouched by the migration');
  // a new player past 150 miles after the change does not get it
  const fresh2 = new P.Progress(mem(), wallet, () => SEASON_START, ['rossini-gt']);
  fresh2.s.miles = 500;
  assert.ok(!fresh2.tempestaOwned() && !fresh2.earnedCars().includes(T));
  // a reset with a case-won car in the garage keeps it a case car, never "legacy" (review 2026-12-21, S5)
  const won = new P.Progress(mem(), wallet, () => SEASON_START, ['rossini-gt']);
  won.reset(['rossini-gt', T]);
  assert.equal(won.s.tempesta.legacy, false);
  pr.reset(['rossini-gt']);
  assert.equal(pr.s.tempesta.legacy, true, 'a legacy owner stays one across a reset');
  // the test wallet's ledger learns the legacy ownership (trusted migration): counter 0, never the guaranteed item
  let s = start({ tempestaMisses: 2, cases: queued(8) });
  s = reconcile(s, US, [TEMPESTA.item]);
  assert.ok(s.owned.includes(TEMPESTA.item)); assert.equal(s.tempestaMisses, 0);
  assert.equal(reconcile(s, US, [TEMPESTA.item]), s, 'idempotent');
  for (let n = 0; n < 8; n++) { s = act(s, { type: 'open' }, { ...US, random: () => 0 }); assert.notEqual(s.reveal.item, TEMPESTA.item); s = act(s, { type: 'dismiss' }, US); }
  assert.equal(s.tempestaMisses, 0);
  // a ledger saved before the counter existed reads as 0 and gains the field on its next write
  const old = start({ cases: queued(1) }); delete old.tempestaMisses;
  assert.equal(quote(old).tempesta.misses, 0);
  assert.equal(act(old, { type: 'open' }, { ...US, random: () => 0 }).tempestaMisses, 1);
});

test('duplicates: an owned Tempesta converts like any owned item and can never repeat as the guaranteed item', () => {
  const s = start({ owned: [TEMPESTA.item], cases: queued(1) });
  for (let t = 0; t < 30; t++) assert.equal(tempestaDue({ owned: [TEMPESTA.item], ultraMisses: 0, tempestaMisses: t }), false);
  const q = quote(s);
  assert.deepEqual(q.rows[2].items, ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', ...(LUNA.on ? [LUNA.item] : [])], 'its Epic share goes to the Epic items you do not own');
  assert.equal(q.tempesta.bp, 0);
  // every Epic owned: the Epic tier pays its Style Credits, as for any completed tier
  const all = start({ owned: [...POOL.epic], cases: queued(1) });
  const won = act(all, { type: 'open' }, { ...US, random: (max) => (max === 10000 ? 9000 : 0) });
  assert.deepEqual([won.reveal.tier, won.reveal.item, won.reveal.bonus, won.styleCredits], ['epic', '', 75, 75]);
  assert.equal(won.owned.filter((id) => id === TEMPESTA.item).length, 1);
  // a natural drop ends the counter
  const drop = act(start({ cases: queued(1), tempestaMisses: 1 }), { type: 'open' }, { ...US, random: (max) => (max === 10000 ? 9000 : POOL.epic.indexOf(TEMPESTA.item)) });
  assert.deepEqual([drop.reveal.item, drop.tempestaMisses], [TEMPESTA.item, 0]);
});

test('no direct purchase path for the Tempesta: credits, gems, Style Credits or money', () => {
  const def = item(TEMPESTA.item);
  assert.deepEqual([def.gems, def.credits, def.caseOnly, def.kind], [0, 0, true, 'case']);
  const rich = start({ gems: 99999, earned: 99999, styleCredits: 99999 });
  assert.throws(() => act(rich, { type: 'buy', item: TEMPESTA.item }, US), /only from After Hours Cases/);
  assert.throws(() => act(rich, { type: 'redeem', item: TEMPESTA.item }, US), /only from After Hours Cases/);
  assert.throws(() => act(rich, { type: 'pin', item: TEMPESTA.item }, US));
  assert.throws(() => act(start({ owned: [TEMPESTA.item] }), { type: 'equip', item: TEMPESTA.item }, US), /Garage/);
  assert.ok(BUNDLES.every((b) => !b.items.includes(TEMPESTA.item)));
  for (let w = 0; w < 10; w++) assert.ok(featured(US.now + w * WEEK).every((i) => i.id !== TEMPESTA.item));
  // no money product grants it: every product, paid, leaves it unowned
  for (const p of PRODUCTS) {
    let s = fresh(US.now);
    try { s = act(s, { type: 'payment', product: p.id }, { ...US, signedIn: true }); } catch { continue; }
    assert.ok(!s.owned.includes(TEMPESTA.item), p.id);
  }
  // the store catalog: no sku grants the car or the case item
  const cat = JSON.parse(readFileSync(new URL('../src/store/catalog.json', import.meta.url), 'utf8'));
  for (const sku of cat) for (const g of [...(sku.grants ?? []), ...(sku.founder_grants ?? [])]) assert.ok(!/^(car[:-])?rossini-corsa$|tempesta$/.test(g), `${sku.sku} grants ${g}`);
  assert.ok(!cat.some((s) => s.vehicle === TEMPESTA.car));
  // credits (cash): the car has no credit price, and the profile refuses to sell it
  const cars = readFileSync(new URL('../src/game/cars.ts', import.meta.url), 'utf8');
  assert.match(cars, /id: 'rossini-corsa', name: 'Tempesta', blurb: '[^']*', price: 0, level: 5,/);
  const src = readFileSync(new URL('../src/game/profile.ts', import.meta.url), 'utf8');
  assert.match(src, /The Tempesta comes only from After Hours Cases, free by case 4 through play: never by cash/);
  assert.equal(available(TEMPESTA.item, US), true);
  assert.equal(ITEMS.filter((i) => i.caseOnly).map((i) => i.id).join(), TEMPESTA.item, 'the one case-only item');
});
