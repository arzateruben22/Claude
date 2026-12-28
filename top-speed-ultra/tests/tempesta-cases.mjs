// The Tempesta from After Hours Cases (owner, 2026-12-17 ~7:41 PM PT, "the middle route"; built 2026-12-21).
// CPU only: node --experimental-strip-types --no-warnings --test tests/tempesta-cases.mjs
// What it proves (no guarantees since 2026-12-23, owner: "Keep it like crash royale"): a case issued now has the same odds, 60 / 30 /
// 9 / 1 %, in every collection and after any number of misses, whatever an old ledger's counters say; long runs on the real
// ledger match the shown odds and leave some players without the Tempesta; a case issued before keeps its promise, by case 4,
// with the Ultra promise still holding; an old ledger loses nothing; owners keep the car across the save migration; an owned
// Tempesta converts like any owned item; a Belgian or under-13 player draws on the same odds from earned cases alone (13+ may
// buy cases; owner, 2026-12-21); and no direct purchase path exists (credits, gems, Style Credits or money).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  HALO, LUNA, TEMPESTA, ODDS, OLD_RULE, POOL, TIERS, PRODUCTS, BUNDLES, ITEMS, CASE_PRICES, SEASON_START, GOALS,
  fresh, item, quote, transact, reconcile, tempestaDue, oldCase, oldSure, available, featured, topUp,
} from '../src/ultra/rules.ts';
import * as P from '../src/game/progress.ts';
import { promises } from './cases-wording.mjs';

const DAY = 86_400_000, WEEK = 7 * DAY;
const US = { now: SEASON_START, age: 18, country: 'US', sandbox: true, garage: true, wardrobe: true };
const BE = { ...US, age: 18, country: 'BE' };
const TEEN = { ...US, age: 13, country: 'US' };
const goals = Object.keys(GOALS);
const EPICS = POOL.epic.length;   // four; five since Luna joined (2026-12-22, rules.ts LUNA.on), six with the OC Halo (HALO.on): 9% over them is 2.25%, 1.8%, 1.5% each
const queued = (n = 1) => Array.from({ length: n }, (_, i) => ({ id: 'fixture/' + i, version: 1, cost: 0, source: 'earned', pool: structuredClone(POOL) }));
const issued = (n = 1) => queued(n).map((c) => ({ ...c, odds: [...ODDS] }));   // (queued: before 2026-12-23, no odds in the case; issued: now)
const start = (changes) => ({ ...fresh(US.now), ...changes });
let seq = 0;
const act = (s, intent, ctx) => transact(s, { ...intent, id: 't' + (seq++), revision: s.revision }, ctx);
// a seeded generator, so a failure names a reproducible player (test randomness never reaches the production draw)
function rng(seed) { let a = seed >>> 0; return (max) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max); }; }

test('the odds table sums to exactly 100% in every collection and counter state: fixed on a case issued now, the old rules on one issued before', () => {
  const ids = TIERS.flatMap((t) => POOL[t]);
  assert.equal(POOL.epic.includes(TEMPESTA.item), true);
  assert.equal(item(TEMPESTA.item).tier, 'epic');
  assert.equal(TIERS.indexOf(TEMPESTA.tier), 2, 'Epic is tier 3 of 4');
  let states = 0;
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const owned = ids.filter((_, i) => mask & (1 << i));
    for (let u = 0; u < OLD_RULE.ultra; u++) for (let e = 0; e <= Math.min(u, OLD_RULE.epic - 1); e++) for (let t = 0; t < OLD_RULE.tempesta; t++) {
      const has = owned.includes(TEMPESTA.item);
      if (has && t) continue;                                         // an owner's counter is 0
      if (t + 1 >= OLD_RULE.tempesta && u + 1 >= OLD_RULE.ultra) continue; // unreachable (pulled one case earlier)
      const held = { owned, epicMisses: e, ultraMisses: u, tempestaMisses: t }, q = quote(start({ ...held, cases: queued(1) }));
      // the same ledger with a case issued now, or none: the counters say nothing at all
      for (const cases of mask && u ? [issued(1)] : [issued(1), []]) {
        const n = quote(start({ ...held, cases })), epics = n.rows[2].items.length;
        if (n.old || n.tempesta.forced || n.rows.some((r, i) => r.bp !== [6000, 3000, 900, 100][i]) || n.tempesta.bp !== (has ? 0 : 900 / epics) || n.rows.some((r) => r.items.join() !== POOL[r.tier].filter((id) => !owned.includes(id)).join())) assert.fail(`moved odds: ${JSON.stringify({ ...held, n })}`);
      }
      let total = 0;
      for (const r of q.rows) total += r.items.length ? r.items.reduce((n) => n + r.bp / r.items.length, 0) : r.bonus ? r.bp : 0;
      assert.ok(Math.abs(total - 10000) < 1e-6 && q.rows.reduce((n, r) => n + r.bp, 0) === 10000, `sum ${total} for owned=${owned} e=${e} u=${u} t=${t}`);
      const epic = q.rows[2];
      if (q.tempesta.forced) assert.deepEqual([q.tempesta.bp, epic.bp, epic.items.join()], [10000, 10000, TEMPESTA.item]);
      else assert.equal(q.tempesta.bp, epic.items.includes(TEMPESTA.item) ? epic.bp / epic.items.length : 0);
      assert.equal(q.tempesta.forced, !has && (t + 1 === OLD_RULE.tempesta || (t + 2 === OLD_RULE.tempesta && u + 2 === OLD_RULE.ultra)));
      assert.equal(q.old, true);
      states++;
    }
  }
  // the published table: nothing owned (three Rares since 2026-12-22, with the Rooftop Key)
  const q = quote(fresh(US.now));
  assert.equal(EPICS, 4 + LUNA.on + HALO.on);
  assert.deepEqual(q.rows.map((r) => [r.tier, r.bp, r.items.length]), [['common', 6000, 3], ['rare', 3000, 4], ['epic', 900, EPICS], ['ultra', 100, 3]]);
  assert.deepEqual([q.tempesta, q.old, [...ODDS]], [{ bp: 900 / EPICS, owned: false, forced: false }, false, [6000, 3000, 900, 100]]);
  for (const k of ['epicIn', 'ultraIn']) assert.ok(!(k in q), k);
  assert.equal(quote(start({ epicMisses: 7, ultraMisses: 7, cases: queued(1) })).tempesta.bp, 9900 / EPICS, 'an old case on its Epic promise: the Tempesta is 19.8% (24.75% without Luna)');
  assert.equal(quote(start({ epicMisses: 7, ultraMisses: 7, cases: issued(1) })).tempesta.bp, 900 / EPICS, 'a new one: 1.8% (2.25% without Luna)');
  assert.ok(states > 100000, `${states} states`);
});

// Pacific weeks of six distinct weekly goals each, opening every earned case as it comes. No gems are spent.
function earnedOnly(ctx, random, weeks = 2) {
  let s = fresh(ctx.now), at = 0; const draws = [];
  for (let w = 0; w < weeks; w++) {
    const now = SEASON_START + w * WEEK + DAY;
    for (const g of goals.slice(0, 6)) {
      s = act(s, { type: 'event', event: g }, { ...ctx, now });
      while (s.cases.length) {
        s = act(s, { type: 'open' }, { ...ctx, now, random });
        draws.push(s.reveal.item || s.reveal.tier);
        if (s.reveal.item === TEMPESTA.item) at = draws.length;
        s = act(s, { type: 'dismiss' }, { ...ctx, now });
      }
    }
  }
  return { s, at, draws };
}
// within `z` standard deviations of the shown chance (z = 4.5: about 1 in 150,000 by luck; the seeds are fixed)
const near = (hits, n, p, what, z = 4.5) => assert.ok(Math.abs(hits - n * p) <= z * Math.sqrt(n * p * (1 - p)), `${what}: ${hits} of ${n}, shown ${(100 * p).toFixed(3)}%`);

test('no guarantee: 10,000 simulated players on earned cases get the Tempesta at the shown odds, and most have none by case 4', () => {
  const hist = Array(5).fill(0);
  for (let p = 0; p < 10000; p++) {
    const { s, at, draws } = earnedOnly(US, rng(p + 1));
    assert.equal(draws.length, 4); hist[at]++;
    assert.equal(s.purchased, 0); assert.equal(s.history.some((h) => h.cents > 0 || h.label.includes('After Hours Case') && h.gems < 0), false);
    assert.equal(s.owned.includes(TEMPESTA.item), at > 0);
    for (const k of ['epicMisses', 'ultraMisses', 'tempestaMisses']) assert.ok(!(k in s), k);
  }
  // Case n: not had before, times 9 % over the Epics still unowned. Worked out exactly over (Epics owned, Tempesta owned).
  let state = { 0: 1 }; const want = [0];
  for (let n = 1; n <= 4; n++) {
    let won = 0; const next = {};
    for (const [k, p] of Object.entries(state)) { const left = EPICS - k; won += p * 0.09 / left; next[k] = (next[k] ?? 0) + p * 0.91; if (left > 1) next[+k + 1] = (next[+k + 1] ?? 0) + p * 0.09 * (left - 1) / left; }
    want.push(won); state = next;
  }
  for (let n = 1; n <= 4; n++) near(hist[n], 10000, want[n], `Tempesta on case ${n}`);
  assert.ok(hist[0] > 8900, `${hist[0]} of 10,000 without it after four cases`);
  console.log(`# Tempesta on case 1/2/3/4: ${hist.slice(1).join(' / ')} of 10,000; ${hist[0]} still without it (exact: ${want.slice(1).map((x) => (10000 * x).toFixed(0)).join(' / ')})`);
});

test('a long run on the real ledger matches the shown odds, for each tier and each item', () => {
  const random = rng(20261223), N = 200000, tiers = [0, 0, 0, 0], items = {};
  const base = start({ cases: issued(1) }), q = quote(base);
  for (let n = 0; n < N; n++) { const r = act(base, { type: 'open' }, { ...US, random }).reveal; tiers[TIERS.indexOf(r.tier)]++; items[r.item] = (items[r.item] ?? 0) + 1; }
  for (const [i, row] of q.rows.entries()) { near(tiers[i], N, row.bp / 10000, row.tier); for (const id of row.items) near(items[id], N, row.bp / row.items.length / 10000, id); }
  assert.equal(Object.values(items).reduce((a, b) => a + b, 0), N);
  console.log(`# ${N} opens, nothing owned: ${tiers.map((t) => (100 * t / N).toFixed(2)).join(' / ')} %; the Tempesta ${(100 * items.tempesta / N).toFixed(3)} %`);
});

test('the same odds after any number of misses: 300 cases of the worst luck move nothing and bring no Tempesta, Epic or Ultra', () => {
  let s = start({ cases: issued(300), owned: [...POOL.common] });
  for (let n = 1; n <= 300; n++) {
    assert.deepEqual(quote(s).rows.map((r) => [r.bp, r.items.length]), [[6000, 0], [3000, 4], [900, EPICS], [100, 3]], `before case ${n}`);
    assert.deepEqual(quote(s).tempesta, { bp: 900 / EPICS, owned: false, forced: false });
    s = act(s, { type: 'open' }, { ...US, random: () => 0 }); assert.equal(s.reveal.tier, 'common');
    s = act(s, { type: 'dismiss' }, US);
  }
  assert.deepEqual([s.owned, s.styleCredits], [[...POOL.common], 3000]);
});

test('every new case carries the rule itself: earned, bought and starter alike; the odds in it are what it draws on', () => {
  const bought = act(start({ gems: 1500, earned: 1500 }), { type: 'cases', count: 10 }, US).cases;
  const starter = act(fresh(US.now), { type: 'payment', product: 'starter' }, { ...US, signedIn: true }).cases;
  let e = fresh(US.now); for (const g of goals.slice(0, 3)) e = act(e, { type: 'event', event: g }, US);
  for (const c of [...bought, ...starter, ...e.cases]) { assert.deepEqual(c.odds, [6000, 3000, 900, 100]); assert.equal(oldCase(c), false); assert.notEqual(c.odds, ODDS); }
  assert.deepEqual([bought.length, starter.length, e.cases.length], [10, 1, 1]);
  assert.equal(oldCase(queued(1)[0]), true); assert.equal(oldCase(undefined), false);
  for (const odds of [[], [10000], [6000, 3000, 900, 99], [5000.5, 3999.5, 900, 100], [11000, -1000, 0, 0], 'fixed', null]) assert.throws(() => act(start({ cases: [{ ...issued(1)[0], odds }] }), { type: 'open' }, US), /Invalid case odds/, JSON.stringify(odds));
});

test('old and new cases in one stock: the old ones keep their promise, the new ones never read or move the counters, and nothing is lost', () => {
  // two misses so far, two old cases waiting: the second is the promised fourth. Then three new ones.
  let s = JSON.parse(JSON.stringify(start({ epicMisses: 2, ultraMisses: 2, tempestaMisses: 2, gems: 450, earned: 450, cases: queued(2) })));
  for (let i = 0; i < 3; i++) s = act(s, { type: 'cases', count: 1 }, US);
  assert.deepEqual([s.epicMisses, s.ultraMisses, s.tempestaMisses, s.cases.map(oldCase)], [2, 2, 2, [true, true, false, false, false]]);
  const next = () => { s = act(act(s, { type: 'open' }, { ...US, random: () => 0 }), { type: 'dismiss' }, US); return s.history.at(-2).draw.item; };
  assert.equal(next(), 'coastal_plate_frame'); assert.equal(s.tempestaMisses, 3); assert.equal(quote(s).tempesta.forced, true);
  assert.equal(next(), TEMPESTA.item); assert.deepEqual([s.epicMisses, s.ultraMisses, s.tempestaMisses], [0, 4, 0]);
  next(); next(); next(); assert.deepEqual([s.epicMisses, s.ultraMisses, s.tempestaMisses], [0, 4, 0], 'three new cases later');
  // one step from every old promise, but the case waiting is a new one: the ordinary odds, and the counters stay as saved
  for (const held of [{ epicMisses: 3, ultraMisses: 3, tempestaMisses: 3 }, { epicMisses: 7, ultraMisses: 22, tempestaMisses: 1 }, { epicMisses: 7, ultraMisses: 23, tempestaMisses: 0 }]) {
    const old = JSON.parse(JSON.stringify(start({ ...held, styleCredits: 40, owned: ['aurora_wrap'], cases: issued(1) })));
    assert.deepEqual(quote(old).rows.map((r) => r.bp), [6000, 3000, 900, 100]);
    const won = act(old, { type: 'open' }, { ...US, random: () => 0 });
    assert.equal(won.reveal.item, 'coastal_plate_frame');
    for (const k of Object.keys(old)) if (!['revision', 'clock', 'owned', 'history', 'cases', 'reveal'].includes(k)) assert.deepEqual(won[k], old[k], k);
    assert.deepEqual(won.owned, ['aurora_wrap', 'coastal_plate_frame']);
    // a new case that brings the Tempesta ends the old counter, so the ledger still reads
    const drop = act(old, { type: 'open' }, { ...US, random: (max) => (max === 10000 ? 9000 : POOL.epic.indexOf(TEMPESTA.item)) });
    assert.deepEqual([drop.reveal.item, drop.tempestaMisses, drop.ultraMisses], [TEMPESTA.item, 0, held.ultraMisses]);
  }
});

test('cases issued before 2026-12-23 keep their promise, with any prior counters: the Tempesta by case 4 and the Ultra within 24', () => {
  let pulled = 0;
  for (let p = 0; p < 10000; p++) {
    const random = rng(90000 + p), u = random(OLD_RULE.ultra), e = random(Math.min(u, OLD_RULE.epic - 1) + 1);
    let s = start({ epicMisses: e, ultraMisses: u, cases: queued(OLD_RULE.tempesta) }), at = 0, ultraAt = 0;
    for (let n = 1; n <= OLD_RULE.tempesta; n++) {
      s = act(s, { type: 'open' }, { ...US, random });
      if (s.reveal.item === TEMPESTA.item && !at) at = n;
      if (s.reveal.tier === 'ultra' && !ultraAt) ultraAt = n;
      s = act(s, { type: 'dismiss' }, US);
    }
    assert.ok(at && at <= OLD_RULE.tempesta, `player ${p} (e=${e}, u=${u}): Tempesta at ${at}`);
    if (u + OLD_RULE.tempesta >= OLD_RULE.ultra) assert.ok(ultraAt && ultraAt <= OLD_RULE.ultra - u, `player ${p} (u=${u}): Ultra at ${ultraAt}`);
    if (u === OLD_RULE.ultra - OLD_RULE.tempesta && at === OLD_RULE.tempesta - 1) pulled++;
  }
  assert.ok(pulled > 0, 'the collision case (Ultra due on case 4) was exercised');
  // the collision state itself: Ultra due on case 4 pulls the Tempesta to case 3
  const s = start({ ultraMisses: OLD_RULE.ultra - 2, tempestaMisses: OLD_RULE.tempesta - 2, cases: queued(2) });
  assert.equal(tempestaDue(s), true);
  const a = act(s, { type: 'open' }, { ...US, random: () => 0 });
  assert.equal(a.reveal.item, TEMPESTA.item);
  const b = act(act(a, { type: 'dismiss' }, US), { type: 'open' }, { ...US, random: () => 0 });
  assert.equal(b.reveal.tier, 'ultra');
  assert.throws(() => quote(start({ ultraMisses: OLD_RULE.ultra - 1, tempestaMisses: OLD_RULE.tempesta - 1, cases: queued(1) })), /Invalid guarantee counters/);
});

test('what waiting old cases are sure to bring is exact: told if, and only if, no run of luck on the real odds can avoid it', () => {
  const IS = { tempesta: (id) => id === TEMPESTA.item, ultra: (id) => item(id)?.tier === 'ultra', epic: (id) => ['epic', 'ultra'].includes(item(id)?.tier) };
  // can every case in the stock be opened without `hit`? Each tier with a chance is tried; any item of it that is not a hit will do
  const avoid = (s, hit, seen) => {
    if (!s.cases.length) return true;
    const key = [s.cases.length, s.epicMisses, s.ultraMisses, s.tempestaMisses, s.owned.filter((id) => ['epic', 'ultra'].includes(item(id).tier)).sort()].join();   // (Commons and Rares change nothing here)
    if (seen.has(key)) return seen.get(key);
    let out = false;
    for (const r of quote(s).rows) {
      if (out || !r.bp) continue;
      const k = r.items.findIndex((id) => !hit(id)); if (r.items.length && k < 0) continue;
      let roll = 0; for (const b of quote(s).rows) { if (b.tier === r.tier) break; roll += b.bp; }
      const after = act(s, { type: 'open' }, { ...US, random: (max) => (max === 10000 ? roll : k) });
      out = avoid({ ...after, reveal: null, history: [], revision: 0 }, hit, seen);
    }
    seen.set(key, out); return out;
  };
  let states = 0; const yes = { tempesta: 0, ultra: 0, epic: 0 };
  const prove = (s) => { const told = oldSure(s); for (const k of Object.keys(IS)) { assert.equal(told[k], !avoid(s, IS[k], new Map()), JSON.stringify({ k, told, n: s.cases.length, e: s.epicMisses, u: s.ultraMisses, t: s.tempestaMisses, owned: s.owned })); yes[k] += told[k]; } states++; };
  for (const owned of [[], [TEMPESTA.item], POOL.epic.filter((id) => id !== TEMPESTA.item), [...POOL.ultra], [...POOL.epic]]) {
    for (let u = 0; u < OLD_RULE.ultra; u++) for (let e = 0; e <= Math.min(u, OLD_RULE.epic - 1); e++) for (let t = 0; t < OLD_RULE.tempesta; t++) {
      if (t && owned.includes(TEMPESTA.item) || t + 1 >= OLD_RULE.tempesta && u + 1 >= OLD_RULE.ultra) continue;
      for (const n of [1, 2, 3, 4]) prove(start({ owned, epicMisses: e, ultraMisses: u, tempestaMisses: t, cases: queued(n) }));
    }
    for (const n of [7, 8, 23, 24]) prove(start({ owned, epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, cases: queued(n) }));
  }
  assert.ok(Object.values(yes).every((n) => n > 50), JSON.stringify(yes));
  // new cases never count, however many and whatever the old counters say
  for (const cases of [[], issued(30)]) assert.deepEqual(oldSure(start({ epicMisses: 7, ultraMisses: 22, tempestaMisses: 1, cases })), { n: 0, tempesta: false, ultra: false, epic: false });
  assert.deepEqual(oldSure(start({ cases: [...queued(3), ...issued(30)] })), { n: 3, tempesta: false, ultra: false, epic: false }, 'three old and thirty new: one short of the promise');
  console.log(`# ${states} stocks, sure of the Tempesta ${yes.tempesta}, an Ultra ${yes.ultra}, an Epic or better ${yes.epic}`);
});

test('no line in the shop or garage source speaks of a guarantee, except "no guarantee"', () => {
  const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|\s)\/\/.*$/, '')).join('\n');
  const files = [...readdirSync(new URL('../src/ultra/', import.meta.url)).filter((f) => f.endsWith('.tsx')).map((f) => 'src/ultra/' + f), 'src/ui/progress.tsx', 'src/ui/App.tsx'];
  for (const f of files) assert.deepEqual(promises(read(f)).filter((x) => /guarant|by case \d|most it can take/i.test(x)), [], f);
  // the rule itself: it catches the lines it was written for, and lets the approved ones through
  for (const bad of ['The Epic guarantee covers the tier, never her alone.', 'it is the guaranteed Tempesta', 'Guaranteed by Case 4', 'Counter 2 / 4', 'the old guarantee included when it falls due', '10 cases are sure to bring it', 'at most 4 cases']) assert.ok(promises(bad).length, bad);
  for (const good of ['GUARANTEE NONE ON A NEW CASE', 'No guarantees Every case rolls the same 60 / 30 / 9 / 1 %, and no number of cases is sure to bring any item.', 'The 4 old cases you hold are sure to bring the Tempesta. Open them before you get more.', 'It isn’t sure to bring any item.']) assert.deepEqual(promises(good), [], good);
});

test('paid cases are 13+: a 13-17 player may spend gems on a case, on the same odds', () => {
  for (const age of [13, 17, 18]) {
    const s = act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...US, age });
    assert.equal(s.gems, 3000 - 150, `age ${age}`);
  }
  for (const age of [0, 1, 12]) assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...US, age }), /Paid cases unavailable/, `age ${age}`);
  assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...TEEN, country: 'BE' }), /Paid cases unavailable/);
  assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, { ...TEEN, off: ['cases'] }), /Paid cases unavailable/);
});

test('a Belgian player and an under-13 player draw from earned cases alone, on exactly the odds a US adult has', () => {
  for (const [who, ctx] of [['Belgium', BE], ['Belgium, 13-17', { ...TEEN, country: 'BE' }], ['under 13', { ...US, age: 1 }]]) {
    // they cannot buy a case with any gems, earned ones included
    assert.throws(() => act(start({ gems: 3000, earned: 3000 }), { type: 'cases', count: 1 }, ctx), /Paid cases unavailable/, who);
    for (let p = 0; p < 2000; p++) {
      const mine = earnedOnly(ctx, rng(50000 + p)), theirs = earnedOnly(US, rng(50000 + p));
      assert.deepEqual(mine.draws, theirs.draws, `${who} player ${p}`); assert.equal(mine.draws.length, 4);
      assert.equal(mine.s.purchased, 0);
    }
  }
  // with every draw a miss, ten weeks and twenty cases bring none: nothing promises it any more
  const { s, at, draws } = earnedOnly(BE, () => 0, 10);
  assert.deepEqual([at, draws.length, s.owned.includes(TEMPESTA.item)], [0, 20, false]);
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
  // what one case costs from an empty wallet: 150 gems, one $1.99 pack
  assert.equal(topUp(fresh(US.now), CASE_PRICES[1]).product.cents, 199);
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
  // the test wallet's ledger learns the legacy ownership (trusted migration): the old counter ends, and an old case never hands it over again
  let s = start({ tempestaMisses: 2, cases: queued(8) });
  s = reconcile(s, US, [TEMPESTA.item]);
  assert.ok(s.owned.includes(TEMPESTA.item)); assert.equal(s.tempestaMisses, 0);
  assert.equal(reconcile(s, US, [TEMPESTA.item]), s, 'idempotent');
  for (let n = 0; n < 8; n++) { s = act(s, { type: 'open' }, { ...US, random: () => 0 }); assert.notEqual(s.reveal.item, TEMPESTA.item); s = act(s, { type: 'dismiss' }, US); }
  assert.equal(s.tempestaMisses, 0);
  // a ledger saved before the counter existed reads as 0; an old case counts on it as it always did, a new one adds no counter
  const old = start({ cases: queued(1) }); delete old.tempestaMisses;
  assert.equal(quote(old).tempesta.forced, false);
  assert.equal(act(old, { type: 'open' }, { ...US, random: () => 0 }).tempestaMisses, 1);
  assert.ok(!('tempestaMisses' in act({ ...old, cases: issued(1) }, { type: 'open' }, { ...US, random: () => 0 })));
});

test('duplicates: an owned Tempesta converts like any owned item and can never repeat', () => {
  const s = start({ owned: [TEMPESTA.item], cases: queued(1) });
  for (let t = 0; t < 30; t++) assert.equal(tempestaDue({ owned: [TEMPESTA.item], ultraMisses: 0, tempestaMisses: t }), false);
  const q = quote(s);
  assert.deepEqual(q.rows[2].items, ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', ...(LUNA.on ? [LUNA.item] : []), ...(HALO.on ? [HALO.item] : [])], 'its Epic share goes to the Epic items you do not own');
  assert.equal(q.tempesta.bp, 0);
  // every Epic owned: the Epic tier pays its Style Credits, as for any completed tier
  const all = start({ owned: [...POOL.epic], cases: queued(1) });
  const won = act(all, { type: 'open' }, { ...US, random: (max) => (max === 10000 ? 9000 : 0) });
  assert.deepEqual([won.reveal.tier, won.reveal.item, won.reveal.bonus, won.styleCredits], ['epic', '', 75, 75]);
  assert.equal(won.owned.filter((id) => id === TEMPESTA.item).length, 1);
  // a natural drop from an old case ends the counter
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
  assert.match(src, /The Tempesta comes only from After Hours Cases, earned free or opened with gems: never by cash/);
  assert.equal(available(TEMPESTA.item, US), true);
  assert.equal(ITEMS.filter((i) => i.caseOnly).map((i) => i.id).join(), TEMPESTA.item, 'the one case-only item');
});
