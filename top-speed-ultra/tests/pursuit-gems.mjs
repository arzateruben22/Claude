// The gems found while driving (owner, 2026-12-21; owner-refs/briefs/pursuit-drops-2026-12-21.md section 3).
//   node --experimental-strip-types --no-warnings tests/pursuit-gems.mjs            (CPU only: no browser, no network)
// 1. the wallet's rule by itself (src/ultra/rules.ts FOUND): the day's limit, the day's change, double pay, a changed clock
// 2. the whole path in a pretend browser: the run's finds (src/game/pursuit/finds.ts), the events, the wallet, two tabs on one
//    storage, a page closed before the answer, another account
// 3. the server: its copy of the rules, its handler (evidence needed, never the phone's word) and, where Postgres is
//    installed, migration 0012 on a throwaway database
// 4. 10,000 simulated days of a player who tries everything: no Pacific day ever pays over the limits
// 5. how many cases the found gems add, played out on the real ledger, and that they bring no guarantee
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chownSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import {
  CASE_PRICES, FOUND, FOUND_LABEL, GOALS, SEASON_START, TEMPESTA, calendar, foundLeft, foundToday, fresh, quote, transact,
  POOL,
} from '../src/ultra/rules.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const US = { now: SEASON_START, age: 18, country: 'US', sandbox: true, garage: true, wardrobe: true };
let seq = 0;
const act = (s, intent, ctx, id = 'g' + seq++) => transact(s, { ...intent, id, revision: s.revision }, ctx);
const found = (s, gems, now, from = 'road', id) => act(s, { type: 'found', from, gems }, { ...US, now }, id);
const at = (iso) => Date.parse(iso);
// what each Pacific day was paid, from the receipts themselves
const perDay = (s) => {
  const days = {};
  for (const e of s.history) for (const from of ['road', 'ride']) if (e.label === FOUND_LABEL[from]) {
    const d = (days[calendar(e.at).day] ??= { road: 0, ride: 0, rides: 0 });
    d[from] += e.gems; if (from === 'ride') d.rides++;
  }
  return days;
};
const within = (s) => { for (const [day, d] of Object.entries(perDay(s))) assert.ok(d.road <= FOUND.road && d.ride <= FOUND.ride && d.rides <= FOUND.rides, `${day}: ${JSON.stringify(d)}`); };

// ------------------------------------------------------------------------------------------------ 1. the rule
test('the owner\'s numbers: 15 a day on the road, 40 for one ride a day, their own ledger entries, earned gems', () => {
  assert.deepEqual(FOUND, { road: 15, ride: 40, rides: 1 });
  let s = found(fresh(US.now), 5, US.now);
  const e = s.history.at(-1);
  assert.deepEqual([e.label, e.gems, e.earned, e.purchased, e.cents, e.credits, e.grants.length], ['Found on the road', 5, 5, 0, 0, 0, 0]);
  s = found(s, 40, US.now, 'ride');
  assert.deepEqual([s.history.at(-1).label, s.history.at(-1).gems], ['Found on the loop track', 40]);
  assert.deepEqual([s.gems, s.earned, s.purchased], [45, 45, 0]);
  assert.deepEqual(foundLeft(s, US), { road: 10, ride: 0 });
});

test('the day\'s limit: whatever the runs, 15; the claim that crosses it is paid what is left; past it nothing is written', () => {
  let s = fresh(US.now);
  for (const [claim, paid] of [[5, 5], [4, 4], [5, 5], [5, 1]]) { const was = s.gems; s = found(s, claim, US.now + HOUR); assert.equal(s.gems - was, paid); }
  assert.equal(s.gems, 15);
  const full = s;
  for (const claim of [1, 5, 15]) assert.equal(found(s, claim, US.now + 2 * HOUR), full, 'the very same ledger: no entry, no revision');
  // the ride is outside the road's limit, once
  s = found(s, 12, US.now + 3 * HOUR, 'ride');
  assert.equal(s.gems, 27);
  assert.equal(found(s, 40, US.now + 4 * HOUR, 'ride'), s, 'a second ride the same day pays nothing, even after a poor first');
  within(s);
});

test('the day changes at Pacific midnight, on 23 and 25 hour days too, never by 24 hours', () => {
  let s = found(fresh(at('2026-12-22T07:00Z')), 15, at('2026-12-22T07:59:59Z'));      // 11:59:59 PM Pacific, December 21
  assert.equal(foundToday(s, at('2026-12-22T07:59:59Z')).day, '2026-12-21');
  assert.equal(found(s, 5, at('2026-12-22T07:59:59.999Z')), s);
  s = found(s, 15, at('2026-12-22T08:00Z'));
  assert.equal(s.gems, 30);
  for (const [day, midnight, hours] of [['2027-03-14', '2027-03-14T08:00Z', 23], ['2026-11-01', '2026-11-01T07:00Z', 25]]) {
    let w = found(fresh(at(midnight)), 15, at(midnight));
    const last = at(midnight) + hours * HOUR - 1;
    assert.equal(calendar(last).day, day);
    assert.equal(found(w, 1, last), w, `${day}, its last millisecond`);
    w = found(w, 15, last + 1);
    assert.equal(w.gems, 30, `${day}: the next day opens after ${hours} hours`);
    within(w);
  }
});

test('a replayed message pays once, a changed one is refused, and a second device must read again', () => {
  const s = fresh(US.now), a = { type: 'found', from: 'road', gems: 5, id: 'found.road.run.1', revision: 0 };
  const paid = transact(s, a, US);
  assert.equal(transact(paid, a, US), paid);
  assert.equal(transact(JSON.parse(JSON.stringify(paid)), a, { ...US, now: US.now + 9 * DAY }).gems, 5, 'days later, still once');
  for (const change of [{ gems: 6 }, { from: 'ride' }, { type: 'event', event: 'daily' }]) assert.throws(() => transact(paid, { ...a, ...change }, US), /collision/);
  assert.throws(() => transact(paid, { ...a, id: 'another device' }, US), /Stale/);
});

test('a clock set back opens no day twice, and one set forward spends that day for good', () => {
  let s = found(fresh(US.now), 15, US.now + 2 * DAY);
  assert.throws(() => found(s, 5, US.now), /Backdated/, 'the ledger refuses a time before its own');
  // the wallet writes at the later of the two clocks (wallet.ts submit): the same day, already full
  assert.equal(found(s, 5, Math.max(US.now, s.clock)), s);
  // forward: tomorrow's gems today, and then none tomorrow
  s = found(s, 15, US.now + 3 * DAY);
  assert.equal(found(s, 15, Math.max(US.now + 2 * DAY + HOUR, s.clock)), s);
  assert.equal(found(s, 15, US.now + 3 * DAY + HOUR), s);
  within(s);
});

test('malformed claims are refused outright, never trimmed to the limit; a tampered ledger does not load', () => {
  const s = fresh(US.now);
  for (const gems of [0, -1, -15, 0.5, 16, 41, 1e9, NaN, Infinity, '5', null, undefined, [5], { valueOf: () => 5 }]) assert.throws(() => found(s, gems, US.now), /Invalid find/, String(gems));
  assert.throws(() => found(s, 41, US.now, 'ride'), /Invalid find/);
  for (const from of ['air', '', '__proto__', 'constructor', null]) assert.throws(() => found(s, 5, US.now, from), /Unknown find/, String(from));
  for (const f of [{ day: calendar(US.now).day, road: 16, rides: 0 }, { day: calendar(US.now).day, road: -5, rides: 0 }, { day: calendar(US.now).day, road: 0, rides: 2 }, { day: '', road: 0, rides: 0 }, { day: 'soon', road: 0, rides: 0 }, { road: 1 }])
    assert.throws(() => found({ ...s, found: f }, 5, US.now), /Invalid finds/, JSON.stringify(f));
  assert.throws(() => found(s, 5, US.now, 'road', ''), /Invalid request ID/);
  // the rewards switch stops them, and the game is told there is nothing to find
  assert.throws(() => act(s, { type: 'found', from: 'road', gems: 5 }, { ...US, off: ['rewards'] }), /unavailable/);
  assert.deepEqual(foundLeft(s, { ...US, off: ['rewards'] }), { road: 0, ride: 0 });
  // a ledger from before today reads as none found
  const old = fresh(US.now); delete old.found;
  assert.equal(found(old, 5, US.now).gems, 5);
});

test('they never touch a case: same table, same counters, same stock; and they spend like any earned gem', () => {
  let s = act(fresh(US.now), { type: 'event', event: 'miles' }, US);
  const before = structuredClone(s), q = quote(s);
  s = found(found(s, 15, US.now), 40, US.now, 'ride');
  for (const k of ['cases', 'epicMisses', 'ultraMisses', 'tempestaMisses', 'owned', 'styleCredits', 'goals', 'milestones', 'claims', 'seasons', 'projects']) assert.deepEqual(s[k], before[k], k);
  assert.deepEqual({ ...quote(s), revision: 0 }, { ...q, revision: 0 });
  assert.deepEqual(before, structuredClone(before));
  let rich = fresh(US.now);
  for (let d = 0; d < 10; d++) rich = found(rich, 15, US.now + d * DAY);
  const spent = act(rich, { type: 'cases', count: 1 }, { ...US, now: rich.clock });
  assert.deepEqual([spent.gems, spent.earned, spent.cases.length], [0, 0, 1]);
});

// ------------------------------------------------------------------------------------------------ 2. the whole path
const { outputFiles: [js] } = await build({
  bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}' },
  stdin: { resolveDir: process.cwd(), contents: `
    export {startWallet,wallet,reloadWallet,submit} from './src/ultra/wallet';
    export {setAuthority} from './src/ultra/authority';
    export {findsLeft} from './src/ultra/bridge';
    export {found} from './src/ultra/events';
    export {Finds,BOX_KEY} from './src/game/pursuit/finds';
    export {DROPS} from './src/game/pursuit/drops-table';` },
});
const KEY = 'oc.ultra.sandbox.v1';
// one browser: its storage and its lock, shared by every tab opened in it
function browser(clock = { now: SEASON_START + 9 * HOUR }) {
  const store = new Map(), tabs = [], queue = new Map();
  const locks = { request(name, fn) { const run = (queue.get(name) ?? Promise.resolve()).then(fn); queue.set(name, run.catch(() => {})); return run; } };
  const B = { store, clock, tabs, blind: false, ledger: (k = KEY) => JSON.parse(store.get(k) ?? 'null') };
  B.open = async () => {
    const window = new EventTarget(), mod = {}, cash = { paid: 0 };
    // `tab.mid`: what another tab does in the middle of this one's work with the box of finds, once
    const mid = (k) => { if (tab?.mid && k.startsWith('tsu.finds')) { const f = tab.mid; tab.mid = null; f(); } };
    let tab = null;
    const localStorage = { get length() { return store.size; }, key: (i) => [...store.keys()][i] ?? null, getItem: (k) => { const v = store.get(k) ?? null; mid(k); return v; }, removeItem: (k) => { mid(k); store.delete(k); }, setItem: (k, v) => {
      mid(k);
      if (B.full) throw new Error('QuotaExceededError');
      store.set(k, String(v));
      // the browser tells the other tabs; `blind`: a tab that has not heard yet
      if (!B.blind) for (const t of tabs) if (t.window !== window && !t.closed) { const e = new Event('storage'); e.key = k; t.window.dispatchEvent(e); }
    } };
    class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.now); } static now() { return clock.now; } }
    new Function('module', 'window', 'localStorage', 'navigator', 'Date', js.text)(mod, window, localStorage, { locks }, Clock);
    const M = mod.exports; tab = { window, M, cash, closed: false, mid: null };
    tab.finds = new M.Finds(localStorage, (c, done) => M.found(c, (n) => { if (!tab.closed) done(n); }), M.findsLeft, (n) => { cash.paid += n; });
    tabs.push(tab);
    M.startWallet();
    await tick();
    tab.finds.flush();
    await tick();
    return tab;
  };
  return B;
}
// the claims still waiting in the box, whoever left them there
const box = (B) => [...B.store].filter(([k]) => k.startsWith('tsu.finds')).flatMap(([, v]) => JSON.parse(v));
const tick = async () => { for (let i = 0; i < 40; i++) await null; await new Promise((r) => setTimeout(r, 0)); for (let i = 0; i < 40; i++) await null; };
const takes = (t, n) => { let left = t.finds.roadLeft(); for (let i = 0; i < n; i++) { t.finds.take(left > 0); left--; } };

test('a run is written once when it ends; quitting, restarting and ending twice add nothing', async () => {
  const B = browser(), t = await B.open(), F = t.finds;
  F.begin(true);
  assert.equal(F.roadLeft(), 15);
  takes(t, 5);
  assert.equal(B.ledger(), null, 'nothing is written while you drive');
  F.settle(); F.settle(); await tick(); F.settle(); await tick();
  assert.deepEqual([B.ledger().gems, B.ledger().history.length], [5, 1]);
  assert.deepEqual({ ...F.run }, { gems: 5, cash: 0 });
  F.begin(true); takes(t, 5); F.begin(true); await tick();          // restarted in the middle: the run that ended is paid, once
  assert.deepEqual([B.ledger().gems, B.ledger().history.length], [10, 2]);
  takes(t, 5); F.close(); takes(t, 5); F.settle(); await tick();    // an ad continued it: what it held is written, then nothing more
  assert.equal(B.ledger().gems, 15);
  F.begin(true);
  assert.equal(F.roadLeft(), 0, 'the day is full: the next line is silver');
  takes(t, 5); F.settle(); await tick();
  assert.equal(B.ledger().gems, 15);
  assert.equal(t.cash.paid, 50, 'five silver ones, 10 in-game cash each');
  assert.deepEqual({ ...F.run }, { gems: 0, cash: 50 });
  assert.deepEqual(box(B), []);
  within(B.ledger());
});

test('a run that may find nothing (Free Drive, Cops and Robbers) finds nothing', async () => {
  const B = browser(), t = await B.open(), F = t.finds;
  F.begin(false);
  assert.equal(F.roadLeft(), 0); assert.equal(F.rideLeft(), 0);
  F.take(true); F.take(false); F.ride(40); F.settle(); await tick();
  assert.equal(B.ledger(), null); assert.equal(t.cash.paid, 0);
});

test('two tabs share one day: the limit holds, and the gems it has no room for pay cash instead, once', async () => {
  for (const blind of [false, true]) {
    const B = browser(), a = await B.open(), b = await B.open();
    B.blind = blind;                                               // true: neither tab hears of the other's writes
    for (const t of [a, b]) { t.finds.begin(true); assert.equal(t.finds.roadLeft(), 15); takes(t, 10); }
    a.finds.settle(); b.finds.settle(); await tick();
    const L = B.ledger();
    assert.equal(L.gems, 15); assert.equal(L.history.length, 2);
    assert.equal(a.cash.paid + b.cash.paid, 50, 'five of the twenty had no room');
    assert.equal(a.finds.run.gems + b.finds.run.gems, 15);
    B.blind = false;
    a.finds.begin(true); b.finds.begin(true); await a.M.reloadWallet(); await b.M.reloadWallet();
    assert.deepEqual([a.finds.roadLeft(), b.finds.roadLeft()], [0, 0]);
    within(L);
  }
});

test('the page closes before the wallet answers: the next page asks again, and it is paid exactly once', async () => {
  // the write never happened
  let B = browser(), a = await B.open();
  a.finds.begin(true); takes(a, 5);
  a.finds.send = () => {}; a.finds.settle(); a.closed = true; await tick();
  assert.equal(B.ledger(), null);
  assert.equal(box(B).length, 1);
  await B.open();
  assert.deepEqual([B.ledger().gems, box(B)], [5, []]);
  await B.open(); assert.equal(B.ledger().gems, 5);
  // the write happened, the answer was never heard; two pages open at once afterwards
  B = browser(); a = await B.open();
  a.finds.begin(true); takes(a, 15); a.finds.settle(); a.closed = true; await tick();
  assert.equal(B.ledger().gems, 15);
  assert.equal(box(B).length, 1, 'still in the box');
  const [c, d] = await Promise.all([B.open(), B.open()]);
  assert.equal(B.ledger().gems, 15); assert.equal(B.ledger().history.length, 1);
  assert.equal(c.cash.paid + d.cash.paid, 0);
  assert.deepEqual(box(B), []);
});

test('two tabs closed at the same moment: both runs\' gems are there when the next page opens, each paid once', async () => {
  const B = browser(), a = await B.open(), b = await B.open();
  for (const t of [a, b]) { t.finds.begin(true); t.finds.send = () => {}; }
  takes(a, 5); takes(b, 6);
  a.mid = () => b.finds.settle();                                 // (b writes in the middle of a's writing)
  a.finds.settle(); a.closed = b.closed = true; await tick();
  assert.deepEqual(box(B).map((c) => c.gems).sort(), [5, 6]);
  await Promise.all([B.open(), B.open()]);
  assert.deepEqual([B.ledger().gems, B.ledger().history.length, box(B)], [11, 2, []]);
  // the same with more than the day has room for: the rest is cash, once, though two pages ask for all of it
  const C = browser(), c = await C.open(), d = await C.open();
  for (const t of [c, d]) { t.finds.begin(true); t.finds.send = () => {}; takes(t, 10); }
  c.mid = () => d.finds.settle(); c.finds.settle(); c.closed = d.closed = true; await tick();
  const [e, f] = await Promise.all([C.open(), C.open()]);
  assert.deepEqual([C.ledger().gems, e.cash.paid + f.cash.paid, box(C)], [15, 50, []]);
});

test('an answer that comes after the next run began stays with the run it was for', async () => {
  const B = browser(), t = await B.open(), F = t.finds; let answer;
  F.begin(true); takes(t, 5); F.send = (c, done) => { answer = done; }; F.settle();
  const first = F.run; F.begin(true); takes(t, 3);
  answer(2); await tick();
  assert.deepEqual([{ ...F.run }, { ...first }, t.cash.paid], [{ gems: 3, cash: 0 }, { gems: 2, cash: 30 }, 30]);
});

test('a full storage keeps the claim for later and never pays cash for it', async () => {
  const B = browser(), t = await B.open();
  t.finds.begin(true); takes(t, 5);
  t.finds.settle(); B.full = true; await tick();
  assert.equal(t.cash.paid, 0);
  assert.equal(box(B).length, 1);
  B.full = false;
  await B.open();
  assert.equal(B.ledger().gems, 5);
});

test('a clock changed between runs never pays a day twice', async () => {
  const B = browser(), t = await B.open(), F = t.finds, noon = B.clock.now;
  const day = async (n) => { F.begin(true); const left = F.roadLeft(); takes(t, n); F.settle(); await tick(); return left; };
  assert.equal(await day(15), 15);
  B.clock.now = noon - 3 * DAY; assert.equal(await day(5), 0, 'set back three days: the wallet stays on the day it has reached');
  B.clock.now = noon + DAY; assert.equal(await day(15), 15);
  B.clock.now = noon; assert.equal(await day(15), 0);
  B.clock.now = noon + DAY + HOUR; assert.equal(await day(15), 0);
  assert.equal(B.ledger().gems, 30);
  within(B.ledger());
});

test('a ride of the loop track: written when it ends, once a day, outside the road\'s limit', async () => {
  const B = browser(), t = await B.open(), F = t.finds;
  F.begin(true); takes(t, 15);
  assert.equal(F.rideLeft(), 40);
  F.ride(40); await tick();
  assert.equal(B.ledger().gems, 40, 'the ride is in; the road waits for the run\'s end');
  assert.equal(F.rideLeft(), 0);
  F.ride(40); await tick();
  assert.equal(B.ledger().gems, 40); assert.equal(t.cash.paid, 400);
  F.settle(); await tick();
  assert.equal(B.ledger().gems, 55);
  within(B.ledger());
});

test('a claim belongs to the wallet it was found with: signing in moves nothing and doubles nothing', async () => {
  const B = browser(), a = await B.open();
  a.finds.begin(true); takes(a, 5);
  a.finds.send = () => {}; a.finds.settle(); a.closed = true;
  const other = KEY + '.user-b';
  B.store.set('tsu.store.user', JSON.stringify({ v: 1, id: 'user-b', email: 'b@example.com', provider: 'test' }));
  const claims = box(B), key = [...B.store.keys()].find((k) => k.startsWith('tsu.finds'));
  assert.equal(claims[0].wallet, KEY);
  // a claim marked for another wallet waits in the box
  B.store.set(key, JSON.stringify({ ...claims[0], wallet: other }));
  await B.open();
  assert.equal(B.ledger(), null); assert.equal(box(B).length, 1);
  B.store.set(key, JSON.stringify(claims[0]));
  await B.open();
  assert.equal(B.ledger()?.gems ?? B.ledger(other)?.gems, 5);
});

test('with a cloud wallet selected, driving earns into the device\'s own wallet, under the same limit', async () => {
  const B = browser(), t = await B.open(), remote = fresh(B.clock.now);
  // cloud.ts: an event or a find never reaches the server without a trusted reporter; it goes to the device's wallet
  const src = readFileSync('src/ultra/cloud.ts', 'utf8');
  assert.match(src, /if\(action\.type==='event'\|\|action\.type==='found'\)\{\s*await localGoal\(action\)/);
  t.M.setAuthority({ account: 'cloud', policy: () => ({}), price: async () => null, read: async () => remote, submit: async (action) => {
    const was = B.ledger() ?? fresh(B.clock.now), next = transact(was, { ...action, revision: was.revision }, { now: Math.max(B.clock.now, was.clock), age: 0, country: '', garage: false, wardrobe: false });
    if (next !== was) B.store.set(KEY, JSON.stringify(next));
    return remote;
  } });
  await tick();
  t.finds.begin(true);
  assert.equal(t.finds.roadLeft(), 15);
  takes(t, 15); t.finds.settle(); await tick();
  assert.equal(B.ledger().gems, 15); assert.equal(remote.gems, 0);
  t.finds.begin(true); assert.equal(t.finds.roadLeft(), 0);
});

// ------------------------------------------------------------------------------------------------ 3. the server
const { handleUltra } = await import('../server/supabase/functions/_shared/ultra.ts');
const url = 'https://example.supabase.co';
const env = { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: randomUUID(), SUPABASE_ANON_KEY: 'fixture', ULTRA_GARAGE: '1', ULTRA_WARDROBE: '1', ULTRA_CHECKOUT: 'sandbox' };
globalThis.Deno = { env: { get: (k) => env[k] } };
// one account over an in-memory REST; `rows`: what the trusted reporter wrote (ultra_activity)
function account(rows, ledger = null, policy = null) {
  const db = { id: randomUUID(), rows, ledger, writes: 0 };
  globalThis.fetch = async (path, options = {}) => {
    if (path === url + '/auth/v1/user') return Response.json({ id: db.id });
    const rest = path.slice((url + '/rest/v1/').length);
    if (rest.startsWith('ultra_wallets?')) return Response.json(db.ledger ? [{ state: db.ledger }] : []);
    if (rest.startsWith('ultra_policy?')) return Response.json(policy ? [policy] : []);
    if (rest.startsWith('ultra_tempesta_legacy?')) return Response.json([]);
    if (rest === 'rpc/ultra_apply') {
      const { p_source: src, p_state } = JSON.parse(options.body);
      if ('activity' in src) {                                       // as migration 0012 has it
        const row = db.rows.find((r) => r.key === src.eventKey && r.activity === src.activity && !r.applied && (r.units ?? null) === (src.units ?? null));
        if (!row) return Response.json({ message: 'Unverified activity' }, { status: 400 });
        row.applied = true;
      }
      if (p_state.revision !== (db.ledger?.revision ?? 0)) { db.ledger = p_state; db.writes++; }
      return Response.json(true);
    }
    throw new Error('Unexpected request ' + path);
  };
  db.call = async (body) => { const r = await handleUltra(new Request(url + '/functions/v1/ultra-wallet', { method: 'POST', headers: { Authorization: 'Bearer x' }, body: JSON.stringify(body) }), () => { throw Error('No payments here'); }); return { status: r.status, body: await r.json() }; };
  db.find = (gems, id, from = 'road') => db.call({ op: 'submit', action: { type: 'found', from, gems, id, revision: db.ledger?.revision ?? 0 } });
  return db;
}

test('server: the same rules file, and never the phone\'s word: no reporter\'s row, no gems', async () => {
  assert.equal(readFileSync('src/ultra/rules.ts', 'utf8'), readFileSync('server/supabase/functions/_shared/rules.ts', 'utf8'));
  const db = account([]);
  assert.equal((await db.find(5, 'found.road.a.1')).status, 409);
  assert.equal(db.ledger, null);
  // a row for five does not carry six; an amount can't be slipped into another action
  db.rows.push({ key: 'found.road.a.1', activity: 'road', units: 5 }, { key: 'd', activity: 'daily' });
  assert.equal((await db.find(6, 'found.road.a.1')).status, 409);
  assert.equal((await db.find(5, 'found.road.a.1', 'ride')).status, 409);
  for (const extra of [{ gems: 500 }, { from: 'road' }, { amount: 5 }]) assert.equal((await db.call({ op: 'submit', action: { type: 'event', event: 'daily', id: 'd', revision: 0, ...extra } })).status, 400, JSON.stringify(extra));
  for (const bad of [{ gems: '5' }, { gems: -5 }, { gems: 1.5 }, { gems: undefined }, { from: 7 }, { item: 'aurora_wrap' }, { day: '2026-01-01' }]) assert.equal((await db.call({ op: 'submit', action: { type: 'found', from: 'road', gems: 5, id: 'x', revision: 0, ...bad } })).status, 400, JSON.stringify(bad));
  assert.equal(db.ledger, null);
  const ok = await db.find(5, 'found.road.a.1');
  assert.deepEqual([ok.status, ok.body.ledger.gems, ok.body.ledger.history.at(-1).label], [200, 5, 'Found on the road']);
  // the same message again, and again
  for (let i = 0; i < 3; i++) assert.equal((await db.call({ op: 'submit', action: { type: 'found', from: 'road', gems: 5, id: 'found.road.a.1', revision: 0 } })).body.ledger.gems, 5);
  assert.equal(db.writes, 1);
});

test('server: the day\'s limit by the server\'s clock, over runs and devices; a find past it is used up, not kept for tomorrow', async () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ key: 'r' + i, activity: 'road', units: 5 })).concat([{ key: 't0', activity: 'ride', units: 40 }, { key: 't1', activity: 'ride', units: 40 }]);
  const db = account(rows);
  for (let i = 0; i < 6; i++) assert.equal((await db.find(5, 'r' + i)).status, 200);
  assert.equal(db.ledger.gems, 15); assert.ok(rows.slice(0, 6).every((r) => r.applied));
  assert.equal((await db.find(40, 't0', 'ride')).body.ledger.gems, 55);
  assert.equal((await db.find(40, 't1', 'ride')).body.ledger.gems, 55);
  within(db.ledger);
  env.ULTRA_OFF = 'rewards';
  assert.equal((await db.find(5, 'r9')).status, 409);
  env.ULTRA_OFF = '';
});

test('migration 0012 changes one line of ultra_apply: the number of gems must be the reporter\'s', () => {
  const body = (f) => { const s = readFileSync(f, 'utf8'), i = s.indexOf('create or replace function public.ultra_apply('); assert.ok(i >= 0, f); return s.slice(i, s.indexOf('end $$;', i) + 7).split('\n'); };
  const was = body('server/supabase/migrations/0003_ultra_accounts.sql'), now = body('server/supabase/migrations/0012_found_gems.sql');
  assert.equal(was.length, now.length);
  assert.deepEqual(was.map((l, i) => [l, now[i]]).filter(([a, b]) => a !== b), [[
    '      and applied_at is null and verified_at<=now() and',
    "      and applied_at is null and verified_at<=now() and units is not distinct from (p_source->>'units')::int and"]]);
});

const pgBin = process.env.PG_BIN ?? '/usr/lib/postgresql/16/bin';
test('migration 0012 on a throwaway Postgres', { skip: !existsSync(join(pgBin, 'initdb')) && 'no Postgres here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'oc-gems-')), port = String(56000 + Math.floor(Math.random() * 900)), root = process.getuid?.() === 0;
  if (root) chownSync(dir, Number(execFileSync('id', ['-u', 'postgres'], { encoding: 'utf8' })), Number(execFileSync('id', ['-g', 'postgres'], { encoding: 'utf8' })));
  const pg = (tool, ...a) => execFileSync(...(root ? ['runuser', ['-u', 'postgres', '--', join(pgBin, tool), ...a]] : [join(pgBin, tool), a]), { stdio: 'pipe' });
  const sql = (q, db = 'store') => execFileSync(join(pgBin, 'psql'), ['-h', dir, '-p', port, '-U', 'postgres', '-d', db, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: q, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  const refused = (q, why) => { try { sql(q); } catch (e) { assert.match(String(e.stderr), why); return; } assert.fail('accepted: ' + q); };
  let up = false;
  try {
    pg('initdb', '-D', join(dir, 'data'), '-A', 'trust', '-U', 'postgres', '-N');
    pg('pg_ctl', '-D', join(dir, 'data'), '-o', `-p ${port} -k ${dir} -c listen_addresses= -c fsync=off`, '-l', join(dir, 'log'), '-w', 'start'); up = true;
    sql('create database store', 'postgres');
    sql(readFileSync('server/supabase/tests/stub-supabase.sql', 'utf8'));
    for (const f of ['0001_oc_ultra_store', '0002_founder_serials', '0003_ultra_accounts', '0004_ultra_metrics', '0006_tempesta_legacy', '0007_cases_13', '0012_found_gems'])
      for (let i = 0; i < 2; i++) sql(readFileSync(`server/supabase/migrations/${f}.sql`, 'utf8'));
    const u = '11111111-1111-1111-1111-111111111111';
    sql(`insert into auth.users(id) values('${u}') on conflict do nothing`);
    const row = (key, activity, units) => sql(`insert into ultra_activity(user_id,event_key,activity,units) values('${u}','${key}','${activity}',${units ?? 'null'})`);
    let s = fresh(Date.now() - 1000);
    // the computed next ledger, applied by the server's function as the service would
    const apply = (gems, id, from = 'road', units = gems) => {
      const next = transact(s, { type: 'found', from, gems, id, revision: s.revision }, { now: Date.now(), age: 0, country: '', wardrobe: false, garage: false });
      const ok = sql(`select ultra_apply('${u}',${s.revision},'${JSON.stringify(next)}'::jsonb,'${JSON.stringify({ activity: from, eventKey: id, units, policy: {} })}'::jsonb)`);
      assert.equal(ok, 't'); s = next;
    };
    refused(`insert into ultra_activity(user_id,event_key,activity,units) values('${u}','x','road',16)`, /units_check/);
    refused(`insert into ultra_activity(user_id,event_key,activity,units) values('${u}','x','road',null)`, /units_check|null/);
    refused(`insert into ultra_activity(user_id,event_key,activity,units) values('${u}','x','daily',5)`, /units_check/);
    refused(`insert into ultra_activity(user_id,event_key,activity,units) values('${u}','x','gold',5)`, /activity_check/);
    row('r1', 'road', 5); row('r2', 'road', 5); row('ride1', 'ride', 40); row('d1', 'daily');
    assert.throws(() => apply(5, 'none'), /Unverified activity/);
    assert.throws(() => apply(4, 'r1'), /Unverified activity/);
    apply(5, 'r1');
    assert.throws(() => apply(5, 'r1b'), /Unverified activity/);
    apply(40, 'ride1', 'ride');
    assert.equal(sql(`select state->>'gems' from ultra_wallets where user_id='${u}'`), '45');
    assert.equal(sql(`select count(*) from ultra_journal where user_id='${u}'`), '2');
    // an ordinary activity still needs no number
    const next = transact(s, { type: 'event', event: 'daily', id: 'd1', revision: s.revision }, { now: Date.now(), age: 0, country: '', wardrobe: false, garage: false });
    assert.equal(sql(`select ultra_apply('${u}',${s.revision},'${JSON.stringify(next)}'::jsonb,'{"activity":"daily","eventKey":"d1","policy":{}}'::jsonb)`), 't');
    // yesterday's evidence is no good today
    row('r3', 'road', 5); s = next; sql(`update ultra_activity set verified_at=now()-interval '2 days' where event_key='r3'`);
    assert.throws(() => apply(5, 'r3'), /Unverified activity/);
    // the signed-in player can't write evidence or call the function
    refused(`set role authenticated; insert into ultra_activity(user_id,event_key,activity,units) values('${u}','y','road',5)`, /permission denied/);
  } finally { if (up) try { pg('pg_ctl', '-D', join(dir, 'data'), 'stop', '-m', 'fast'); } catch { /* already down */ } rmSync(dir, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------------------------------------ 4. 10,000 days
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
test('10,000 simulated days of a player who tries everything never pass the limits', () => {
  let days = 0, runs = 0, claims = 0, refused = 0, replays = 0, paid = 0, full = 0, rides = 0;
  for (let p = 0; days < 10000; p++) {
    const r = rng(4242 + p), begin = SEASON_START + Math.floor(r() * 400) * DAY;
    let s = fresh(begin), clock = begin; const sent = [];
    for (let d = 0; d < 100; d++, days++) {
      const n = 1 + Math.floor(r() * 14);                       // runs a day, at any hour, some across midnight
      for (let k = 0; k < n; k++) {
        runs++;
        clock = begin + d * DAY + Math.floor(r() * 30 * HOUR);
        const wall = r() < 0.12 ? clock + Math.round((r() - 0.5) * 9 * DAY) : clock;   // a device clock moved up to 4.5 days
        const ride = r() < 0.15, gems = 1 + Math.floor(r() * (ride ? 40 : 15)), a = { type: 'found', from: ride ? 'ride' : 'road', gems, id: `p${p}d${d}k${k}`, revision: s.revision };
        const tries = [a];
        if (r() < 0.2) tries.push({ ...a, id: a.id + 'b' });                         // a second tab with the same page: a stale revision
        if (r() < 0.2 && sent.length) tries.push(sent[Math.floor(r() * sent.length)]); // an old message again
        if (r() < 0.05) tries.push({ ...a, gems: 16 + Math.floor(r() * 1000), id: a.id + 'c' });
        for (const t of tries) {
          claims++;
          try {
            // (the wallet reads the ledger again under the lock before it writes: wallet.ts submit)
            const again = t !== a && s.history.some((e) => e.id === t.id), was = s;
            s = transact(s, r() < 0.5 ? t : { ...t, revision: s.revision }, { ...US, now: Math.max(wall, s.clock) });
            if (again) { replays++; assert.equal(s, was); }
            sent.push(t);
          } catch (e) { refused++; assert.match(e.message, /Stale|Invalid find|collision/); }
        }
      }
    }
    within(s);
    const by = Object.values(perDay(s));
    full += by.filter((d) => d.road === FOUND.road).length; rides += by.reduce((n, d) => n + d.rides, 0); paid += s.gems;
    assert.equal(s.gems, by.reduce((n, d) => n + d.road + d.ride, 0), 'every gem has a receipt');
    assert.equal(s.gems, s.earned);
  }
  assert.ok(full > 3000 && rides > 2000 && replays > 1000 && refused > 5000, JSON.stringify({ full, rides, replays, refused }));
  console.log(`# ${days} days, ${runs} runs, ${claims} claims: ${refused} refused, ${replays} old messages paid nothing, ${full} days full at ${FOUND.road}, ${rides} rides; ${paid} gems, never over ${FOUND.road} on the road or one ride a day`);
});

// ------------------------------------------------------------------------------------------------ 5. how many cases found gems add
// The fastest player the rules allow, with the worst luck (every roll a miss): on each day of a season every goal, claim and find
// on offer, every case opened at once, and with `spend` every 150 gems turned into a case. No number of cases brings the
// Tempesta (no guarantee since 2026-12-23; until then the fourth case did, and this found the day it came).
function season({ spend, once, road, ride }) {
  let s = fresh(SEASON_START), opened = 0, fourth = 0;
  for (let d = 0; d < 28; d++) {
    const ctx = { ...US, now: SEASON_START + d * DAY + 12 * HOUR, random: () => 0 };
    const go = (i) => { s = act(s, i, ctx); };
    for (const g of Object.keys(GOALS)) if (!(s.goals[calendar(ctx.now).week] ?? []).includes(g)) go({ type: 'event', event: g });
    if (once) for (const e of ['tutorial', 'career', 'achievement', 'solo', 'daily']) go({ type: 'event', event: e });
    if (road) go({ type: 'found', from: 'road', gems: FOUND.road });
    if (ride) go({ type: 'found', from: 'ride', gems: FOUND.ride });
    for (;;) {
      if (spend && !s.cases.length && s.gems >= CASE_PRICES[1]) go({ type: 'cases', count: 1 });
      if (!s.cases.length) break;
      assert.deepEqual([quote(s).rows.map((r) => r.bp), quote(s).tempesta.bp], [[6000, 3000, 900, 100], 900 / POOL.epic.length], `day ${d + 1}, case ${opened + 1}`);
      go({ type: 'open' }); if (++opened === 4) fourth = d + 1;
      go({ type: 'dismiss' });
    }
  }
  return { opened, day: fourth, week: calendar(SEASON_START + (fourth - 1) * DAY + 12 * HOUR).index, tempesta: s.owned.includes(TEMPESTA.item) };
}
test('a season of cases, played out: what found gems change and what they do not', () => {
  const rows = {
    'earned cases alone (today, and everyone who can\'t buy cases)': season({ spend: false, once: true }),
    'earned cases alone, with every gem found too': season({ spend: false, once: true, road: true, ride: true }),
    'cases and the road\'s 15 a day only': season({ spend: true, road: true }),
    'cases, the road and a ride every single day': season({ spend: true, road: true, ride: true }),
    'before this: every earned gem spent on cases': season({ spend: true, once: true }),
    'now: every earned gem, the road\'s 15 a day': season({ spend: true, once: true, road: true }),
    'now: every earned gem, the road and a ride every day': season({ spend: true, once: true, road: true, ride: true }),
  };
  for (const [k, v] of Object.entries(rows)) console.log(`# ${k}: fourth case on day ${v.day} (week ${v.week}), ${v.opened} in 28 days`);
  const v = Object.values(rows);
  // found gems never bring an earned case: on earned cases alone it stays the second week
  assert.deepEqual([v[0].day, v[0].week, v[1].day], [8, 2, 8]);
  // the road's gems alone (105 a week) don't buy a case in the first week
  assert.equal(v[2].week, 2);
  assert.ok(v.every((x) => !x.tempesta), 'the worst luck never meets a guarantee');
  assert.deepEqual([v[0].opened, v[1].opened], [8, 8], 'two earned cases a week, whatever is found');
  assert.ok(v[2].opened > 8 && v[3].opened > v[2].opened && v[5].opened > v[4].opened && v[6].opened > v[5].opened);
  // a player who may buy cases and spends every earned gem on them was already able to in the first week before this
  assert.equal(v[4].week, 1);
});
