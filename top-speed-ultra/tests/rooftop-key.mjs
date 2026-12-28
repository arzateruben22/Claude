// The Schefller's Rooftop Key (owner, 2026-12-21, "Yes to all"; build plan section 9; CLAUDE.md "Gems and cases").
// CPU only: node --experimental-strip-types --no-warnings --test tests/rooftop-key.mjs
// The switch in src/ultra/rules.ts (ROOFTOP_KEY.on) stays off until the roof can be reached, so this file checks the
// rules as they ship and, when they ship off, the same file with only that one word turned on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const src = readFileSync(new URL('../src/ultra/rules.ts', import.meta.url), 'utf8');
const SWITCH = /cash:12000, on:(true|false) as boolean/;
assert.match(src, SWITCH, 'the one switch');
const dir = mkdtempSync(join(tmpdir(), 'rooftop-key-'));
const variant = async (on) => { const f = join(dir, `rules-${on}.ts`); writeFileSync(f, src.replace(SWITCH, `cash:12000, on:${on} as boolean`)); return import(pathToFileURL(f).href); };
// One browser tab: the page's own save (ProfileBook), the payment (keyCash) and the notes between them (owed), each tab a
// copy of its own over one shared storage that tells the other tabs of a change, as a browser does. `deaf` tabs are not told.
const TAB = (await build({ bundle: true, write: false, format: 'iife', globalName: 'T', logLevel: 'error', stdin: { resolveDir: new URL('../src', import.meta.url).pathname, loader: 'ts', contents: "export { ProfileBook } from './game/profile'; export { payForKey } from './ultra/keyCash'; export { granted, settle, note } from './game/owed';" } })).outputFiles[0].text;
function device(credits, vehicles = ['rossini-gt']) {
  const m = new Map([['tsu.profile', JSON.stringify({ v: 1, credits, vehicles })]]), tabs = [];
  const open = (deaf = false) => {
    const on = [], fire = (e) => { for (const [t, f] of on) if (t === e.type) f(e); return true; }, me = { fire, deaf };
    const store = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k), setItem(k, v) { m.set(k, String(v)); for (const t of tabs) if (t !== me && !t.deaf) t.fire({ type: 'storage', key: k }); } };
    const api = new Function('localStorage', 'addEventListener', 'dispatchEvent', TAB + ';return T;')(store, (t, f) => on.push([t, f]), fire); tabs.push(me);
    const book = new api.ProfileBook(); return { ...api, book, purse: { cash: () => book.p.credits, settle: () => book.save() } };
  };
  return { open, saved: () => JSON.parse(m.get('tsu.profile')), m };
}
const OFF = await variant(false), R = await variant(true), KEY = R.ROOFTOP_KEY.item, T = R.TEMPESTA.item;
const US = { now: R.SEASON_START, age: 18, country: 'US', sandbox: true, garage: true, wardrobe: true };
const queued = (n, pool = R.POOL) => Array.from({ length: n }, (_, i) => ({ id: 'fixture/' + i, version: 1, cost: 0, source: 'earned', pool: structuredClone(pool) }));
const issued = (n, pool = R.POOL) => queued(n, pool).map((c) => ({ ...c, odds: [...R.ODDS] }));   // (queued: a case from before 2026-12-23; issued: one from now)
const start = (o) => ({ ...R.fresh(US.now), ...o });
let seq = 0;
const act = (s, intent, ctx = US, M = R) => M.transact(s, { ...intent, id: 'k' + seq++, revision: s.revision }, ctx);
function rng(seed) { let a = seed >>> 0; return (max) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max); }; }
const others = R.TIERS.flatMap((t) => R.POOL[t]).filter((i) => i !== KEY);

test('switch off: the key is in no pool, no list and no shop, and today\'s odds are untouched', () => {
  assert.ok(!OFF.TIERS.some((t) => OFF.POOL[t].includes(KEY)));
  assert.ok(!OFF.ITEMS.some((i) => i.id === KEY));
  assert.equal(OFF.available(KEY, US), false);
  const rich = { ...OFF.fresh(US.now), gems: 9999, earned: 9999, styleCredits: 9999 };
  for (const type of ['buy', 'redeem', 'cash']) assert.throws(() => act(rich, { type, item: KEY }, US, OFF), /Cosmetic unavailable/, type);
  const rare = OFF.quote(rich).rows[1];
  assert.deepEqual([rare.bp / rare.items.length, OFF.keyQuote(rich).bp], [1000, 0]);
  // turned back off after it was sold: an owner's wallet and an issued case still read
  const s = { ...OFF.fresh(US.now), owned: [KEY], cases: queued(1) };
  assert.equal(OFF.quote(s).rows[1].items.length, 3);
  assert.equal(OFF.item(KEY).name, 'Rooftop Key');
});

test('odds: Rare holds four items at 7.5% each (the Pier Club jacket joined on 2026-12-22); every other row and the Tempesta are exactly as before', () => {
  let states = 0;
  for (let mask = 0; mask < 2 ** others.length; mask++) {
    const owned = others.filter((_, i) => mask & (1 << i)), has = owned.includes(T);
    for (const [e, u, t] of [[0, 0, 0], [3, 5, 2], [7, 7, 1], [2, 12, 1], [4, 22, 2], [4, 23, 0], [6, 9, 3]]) {
      if (has && t) continue;
      const base = { ...R.fresh(US.now), owned, epicMisses: e, ultraMisses: u, tempestaMisses: t };
      for (const deal of [queued, issued]) {
      const mineNow = { ...base, cases: deal(1) }, a = OFF.quote({ ...base, cases: deal(1, OFF.POOL) }), b = R.quote(mineNow), k = R.keyQuote(mineNow);
      if (deal === issued) assert.deepEqual(b.rows.map((r) => r.bp), [6000, 3000, 900, 100], 'the counters of an old save say nothing on a case from now');
      assert.deepEqual(b.tempesta, a.tempesta);
      assert.deepEqual(b.rows.map((r) => r.bp), a.rows.map((r) => r.bp));
      for (const i of [0, 2, 3]) assert.deepEqual(b.rows[i], a.rows[i]);
      assert.equal(b.rows.reduce((n, r) => n + r.bp, 0), 10000);
      assert.equal(k.bp, b.tempesta.forced ? 0 : b.rows[1].bp / b.rows[1].items.length);
      const mine = { ...mineNow, owned: [...owned, KEY] };
      assert.deepEqual(R.quote(mine).rows, a.rows, 'once owned, the table is today\'s again');
      states++;
      }
    }
  }
  assert.ok(states > 4000);
  const q = R.quote(R.fresh(US.now));
  assert.deepEqual(q.rows.map((r) => r.bp), [6000, 3000, 900, 100]);
  assert.equal(R.keyQuote(R.fresh(US.now)).bp, 750);
  assert.equal(R.keyQuote(start({ owned: ['nightwave_bomber'] })).bp, 1000);
  assert.equal(R.keyQuote(start({ owned: ['nightwave_bomber', 'pacific_tide_underglow'] })).bp, 1500);
  assert.equal(R.keyQuote(start({ epicMisses: 7, ultraMisses: 7, cases: queued(1) })).bp, 0, 'an old case on its Epic promise holds no Rare');
  assert.equal(R.keyQuote(start({ epicMisses: 7, ultraMisses: 7, cases: issued(1) })).bp, 750);
});

test('no number of cases is sure to bring the key: 12,000 players get it at the shown odds, and the worst luck never does', () => {
  const N = 12000, at = Array(24).fill(0); let none = 0;
  for (let p = 0; p < N; p++) {
    const random = rng(p + 1); let s = start({ cases: issued(23) }), n = 0;
    while (s.cases.length && !s.owned.includes(KEY)) { s = act(act(s, { type: 'open' }, { ...US, random }), { type: 'dismiss' }); n++; }
    if (s.owned.includes(KEY)) at[n]++; else none++;
  }
  // exactly: case n brings it with 30 % over the Rares still unowned, worked out over how many of the other three are owned
  let state = [1, 0, 0, 0], had = 0; const by = [0];
  for (let n = 1; n <= 23; n++) { const next = [0, 0, 0, 0]; state.forEach((p, k) => { const left = 4 - k; had += p * 0.3 / left; next[k] += p * 0.7; if (left > 1) next[k + 1] += p * 0.3 * (left - 1) / left; }); by.push(had); state = next; }
  for (const n of [1, 6, 16, 23]) { const seen = at.slice(1, n + 1).reduce((a, b) => a + b, 0); assert.ok(Math.abs(seen - N * by[n]) < 4.5 * Math.sqrt(N * by[n] * (1 - by[n])), `by case ${n}: ${seen} of ${N}, exact ${(100 * by[n]).toFixed(2)}%`); }
  assert.ok(none > 0, 'some still have none after 23 cases (the old "most it can take")');
  console.log(`# the key by case 6 in ${(100 * at.slice(1, 7).reduce((a, b) => a + b, 0) / N).toFixed(1)}% (exact ${(100 * by[6]).toFixed(1)}%); ${none} of ${N} without it after 23 cases`);
  let s = start({ cases: issued(200) });
  for (let n = 0; n < 200; n++) { s = act(s, { type: 'open' }, { ...US, random: () => 0 }); assert.notEqual(s.reveal.item, KEY); s = act(s, { type: 'dismiss' }); assert.equal(R.keyQuote(s).bp, 750); }
  assert.deepEqual(Object.keys(R.keyQuote(s)).sort(), ['bp', 'owned'], 'no "most it can take" left to show');
});

test('cases issued before 2026-12-23 still bring the Tempesta by case 4 with the key in the pool, and its chance is the same with or without the key (the 9% of Epic over its four first items, Luna and the OC Halo, as their switches are)', () => {
  const share = (M) => 900 / (4 + M.LUNA.on + M.HALO.on);   // 225, 180 with one of them, 150 with both
  for (let p = 0; p < 4000; p++) {
    const random = rng(7000 + p); let s = start({ cases: queued(R.OLD_RULE.tempesta) }), at = 0;
    for (let n = 1; n <= R.OLD_RULE.tempesta; n++) { s = act(s, { type: 'open' }, { ...US, random }); if (s.reveal.item === T) at = n; s = act(s, { type: 'dismiss' }); }
    assert.ok(at >= 1 && at <= R.OLD_RULE.tempesta);
  }
  assert.equal(R.quote(R.fresh(US.now)).tempesta.bp, share(R));
  assert.equal(OFF.quote(OFF.fresh(US.now)).tempesta.bp, share(OFF));
});

test('a case issued before the key joined keeps the odds it was issued with', () => {
  for (const deal of [queued, issued]) {
    const s = start({ cases: deal(1, OFF.POOL) });
    assert.deepEqual(R.quote(s).rows, OFF.quote({ ...OFF.fresh(US.now), cases: deal(1, OFF.POOL) }).rows);
    assert.equal(R.keyQuote(s).bp, 0);
  }
});

test('the fixed prices: 300 gems (13+), 100 Style Credits or 12,000 cash (any age, any country)', () => {
  const def = R.item(KEY);
  assert.deepEqual([def.gems, def.credits, R.ROOFTOP_KEY.cash, def.tier, def.kind, def.caseOnly], [300, 100, 12000, 'rare', 'case', undefined]);
  const g = act(start({ gems: 300, earned: 300 }), { type: 'buy', item: KEY }, { ...US, age: 13 });
  assert.deepEqual([g.gems, g.owned], [0, [KEY]]);
  assert.throws(() => act(start({ gems: 300, earned: 300 }), { type: 'buy', item: KEY }, { ...US, age: 12 }), /Purchases unavailable/);
  assert.throws(() => act(start({ gems: 299, earned: 299 }), { type: 'buy', item: KEY }), /Insufficient/);
  for (const ctx of [US, { ...US, age: 1 }, { ...US, country: 'BE', off: ['cases'] }]) {
    const c = act(start({ styleCredits: 100 }), { type: 'redeem', item: KEY }, ctx);
    assert.deepEqual([c.styleCredits, c.owned], [0, [KEY]]);
    const m = act(R.fresh(US.now), { type: 'cash', item: KEY }, ctx), h = m.history.at(-1);
    assert.deepEqual([m.owned, m.gems, m.styleCredits, h.cents, h.label], [[KEY], 0, 0, 0, 'Rooftop Key for 12,000 cash']);
  }
  assert.throws(() => act(start({ styleCredits: 99 }), { type: 'redeem', item: KEY }), /Insufficient/);
  for (const i of R.ITEMS) if (i.id !== KEY) assert.throws(() => act(R.fresh(US.now), { type: 'cash', item: i.id }), /No cash price/, 'cash buys nothing else here');
});

test('never twice, never paid back: owned means no route sells it again and no case brings it again', () => {
  const s = start({ owned: [KEY], gems: 999, earned: 999, styleCredits: 999, cases: queued(40) });
  for (const type of ['buy', 'redeem', 'cash']) assert.throws(() => act(s, { type, item: KEY }), /Already owned/, type);
  assert.equal(R.price(s, KEY), 0);
  let w = s; for (let n = 0; n < 40; n++) { w = act(w, { type: 'open' }, { ...US, random: rng(n) }); assert.notEqual(w.reveal.item, KEY); w = act(w, { type: 'dismiss' }); }
  assert.equal(w.owned.filter((i) => i === KEY).length, 1);
  assert.throws(() => act(s, { type: 'equip', item: KEY }), /lift/);
  assert.throws(() => act(R.fresh(US.now), { type: 'pin', item: KEY }), /Not a project/);
  // the same request again is the same purchase, not a second one
  const a = { type: 'cash', item: KEY, id: 'once', revision: 0 }, one = R.transact(R.fresh(US.now), a, US);
  assert.equal(R.transact(one, a, US), one);
  assert.ok(R.BUNDLES.every((b) => !b.items.includes(KEY)));
  for (let k = 0; k < 10; k++) assert.ok(R.featured(US.now + k * 7 * 864e5).every((i) => i.id !== KEY));
  for (const p of R.PRODUCTS) { let r; try { r = act(R.fresh(US.now), { type: 'payment', product: p.id }, { ...US, signedIn: true }); } catch { continue; } assert.ok(!r.owned.includes(KEY), p.id); }
});

test('cash is taken once, after the key is granted, and never on a refusal', async () => {
  const tab = (c) => device(c).open(); let s = R.fresh(US.now);
  const grantTo = (t) => async (id) => { s = R.transact(s, { type: 'cash', item: KEY, id, revision: s.revision }, US); t.granted(s.history); };
  const p = tab(12500); await p.payForKey(12000, p.purse, 'p', grantTo(p)); assert.deepEqual([p.book.p.credits, s.owned], [500, [KEY]]);
  p.book.save(); p.granted(s.history); p.book.save(); assert.equal(p.book.p.credits, 500, 'the same purchase, looked at again');
  const q = tab(30000); await assert.rejects(q.payForKey(12000, q.purse, 'q', grantTo(q)), /Already owned/); q.book.save(); assert.equal(q.book.p.credits, 30000);
  const poor = tab(11999); let asked = false; await assert.rejects(poor.payForKey(12000, poor.purse, 'r', async () => { asked = true; }), /Not enough cash/); assert.ok(!asked && poor.book.p.credits === 11999);
  const d = tab(30000); s = R.fresh(US.now); let free; const slow = async (id) => { await new Promise((r) => { free = r; }); await grantTo(d)(id); };
  const first = d.payForKey(12000, d.purse, 'd', slow); await assert.rejects(d.payForKey(12000, d.purse, 'e', slow), /Already buying/); assert.equal(d.book.p.credits, 30000); free(); await first; assert.equal(d.book.p.credits, 18000);
});

test('two tabs: the older copy of the save pays too, whichever is written last, and nobody pays twice', async () => {
  for (const deaf of [false, true]) {   // (told of the other tab's purchase, or saving before it hears)
    const dev = device(12500), a = dev.open(), b = dev.open(deaf); let s = R.fresh(US.now);
    const grant = (t) => async (id) => { s = R.transact(s, { type: 'cash', item: KEY, id, revision: s.revision }, US); t.granted(s.history); };
    await a.payForKey(12000, a.purse, 'one', grant(a)); assert.equal(dev.saved().credits, 500);
    if (deaf) { assert.equal(b.book.p.credits, 12500); await assert.rejects(b.payForKey(12000, b.purse, 'two', grant(b)), /Already owned/); } else assert.equal(b.book.p.credits, 500);
    b.book.save(); assert.deepEqual([dev.saved().credits, s.owned], [500, [KEY]]); a.book.save(); assert.equal(dev.saved().credits, 500);
    b.book.reward(0, 300); assert.equal(dev.saved().credits, 800); assert.equal(dev.open().book.p.credits, 800, 'the next load owes nothing');
  }
});

test('closed between the grant and the payment: the next load pays, once; cash already spent is paid from what comes next', async () => {
  const dev = device(12500), a = dev.open(); let s = R.fresh(US.now);
  a.note('gone', 12000); s = R.transact(s, { type: 'cash', item: KEY, id: 'gone', revision: 0 }, US);   // (the wallet has it; the page closed here)
  assert.equal(dev.saved().credits, 12500);
  const b = dev.open(); assert.equal(b.book.p.credits, 12500, 'nothing is owed until the wallet has been read'); b.granted(s.history); assert.deepEqual([b.book.p.credits, dev.saved().credits], [500, 500]);
  const c = dev.open(); c.granted(s.history); c.book.save(); assert.equal(c.book.p.credits, 500);
  c.book.reset(); assert.equal(c.book.p.credits, 0); c.book.reward(0, 900); assert.equal(c.book.p.credits, 900, 'starting the save again does not charge for it again');
  // spent in another tab before this one heard: never below nothing, and the rest is taken as it is earned
  const e = device(5000), x = e.open(); x.note('late', 12000); x.granted([{ id: 'late' }]); assert.equal(x.book.p.credits, 0);
  x.book.reward(0, 4000); assert.equal(x.book.p.credits, 0); x.book.reward(0, 4000); assert.equal(x.book.p.credits, 1000);
  // a purchase that never went through, and somebody else's, owe nothing
  const f = device(20000), y = f.open(); y.note('refused', 12000); y.granted([{ id: 'other' }]); y.book.save(); assert.equal(f.open().book.p.credits, 20000);
});

test('one rules file for the page and the server, and the server takes the cash request', () => {
  assert.equal(readFileSync(new URL('../server/supabase/functions/_shared/rules.ts', import.meta.url), 'utf8'), src);
  const api = readFileSync(new URL('../server/supabase/functions/_shared/ultra.ts', import.meta.url), 'utf8');
  assert.equal(api.match(/'bundle','cash','equip'\]/g)?.length, 2);
});

test('disclosure: the key\'s chance, its direct price and "no number of cases" sit in the odds block shown before every purchase and open', () => {
  const ui = readFileSync(new URL('../src/ultra/Rewards.tsx', import.meta.url), 'utf8');
  const odds = ui.slice(ui.indexOf('function Odds('), ui.indexOf('function offer('));
  assert.match(odds, /<TempestaOdds[^>]*\/>\}?\s*<KeyOdds s=\{s\}\/>/);
  assert.match(ui, /\{caseReview&&<Odds s=\{s\} review buy=\{buyCases\}\/>\}/);
  const key = readFileSync(new URL('../src/ultra/RoofKey.tsx', import.meta.url), 'utf8');
  for (const part of ['data-key-chance', 'data-key-direct', 'No number of cases is sure to bring it', 'if(!ROOFTOP_KEY.on)return null']) assert.ok(key.includes(part), part);
  assert.doesNotMatch(key + ui, /[Mm]ost it can take|guaranteed by|by case \{/);
});
