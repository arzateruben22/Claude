// Luna in the cases (owner, 2026-12-22: "her rarity will be 3/4"). CPU only. Run it both ways:
//   node --experimental-strip-types --no-warnings --test tests/luna-cases.mjs                                (as shipped)
//   node --import ./tests/luna-on.mjs --experimental-strip-types --no-warnings --test tests/luna-cases.mjs   (switch on)
// Off: she is in no pool, draw, price or menu list, and a ledger that names her still loads. On: an ordinary Epic (675 gems
// or 225 Style Credits), every Epic item 1.8% instead of 2.25%, no guarantee on a case issued now (2026-12-23), the old promises kept on one issued before, no second purchase, duplicates
// as today, old saves and waiting cases keep their own odds, and the server's copy says the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as R from '../src/ultra/rules.ts';
import * as S from '../server/supabase/functions/_shared/rules.ts';
import { handleUltra } from '../server/supabase/functions/_shared/ultra.ts';
import { LOCAL_ULTRA } from '../src/ultra/bridge.ts';

const { LUNA, HALO, TEMPESTA, POOL, TIERS, ITEMS, fresh, item, quote, transact, chance, chanceNew, newerItems, available, price } = R;
const ON = LUNA.on, L = LUNA.item, only = (on) => ({ skip: ON !== on && `switch is ${ON ? 'on' : 'off'}` });
const US = { now: R.SEASON_START, age: 18, country: 'US', sandbox: true, garage: true, wardrobe: true };
// V98: the cases before the four new outfits; OLD: with them (v99), without her
const V98 = { common: ['coastal_plate_frame', 'coastline_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber'], epic: ['prism_garage_lighting', 'prism_street_set', 'tempesta'], ultra: ['aurora_wrap', 'aurora_shift_set'] };
const OLD = { common: [...V98.common, 'orange_grove_tee'], rare: [...V98.rare, 'pier_club_jacket', 'rooftop_key'], epic: ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', 'tempesta'], ultra: [...V98.ultra, 'high_tide_set'] };
const NEW = { ...OLD, epic: [...OLD.epic, 'luna'] };   // (as cases were from her day until the OC Halo joined)
// what a case issued today holds, and each Epic's share of it: with the OC Halo once its switch is on (tests/halo-cases.mjs)
const TODAY = HALO.on ? { ...NEW, epic: [...NEW.epic, 'oc_halo'] } : NEW, SHARE = 900 / TODAY.epic.length, AFTER = HALO.on ? ['oc_halo'] : [];
const boxes = (pool, n = 1) => Array.from({ length: n }, (_, i) => ({ id: 'box/' + i, version: 1, cost: 0, source: 'earned', pool: structuredClone(pool), odds: [...R.ODDS] }));
const before = (pool, n = 1) => boxes(pool, n).map(({ odds, ...c }) => c);   // (a case issued before 2026-12-23: no odds in it, the old rules)
const start = (x) => ({ ...fresh(US.now), ...x });
const rich = (x) => start({ gems: 5000, earned: 5000, styleCredits: 1000, ...x });
let seq = 0;
const act = (s, i, ctx = US) => transact(s, { ...i, id: 'l' + seq++, revision: s.revision }, ctx);
const epicRoll = (index) => ({ ...US, random: (max) => (max === 10000 ? 9000 : index) });
function rng(seed) { let a = seed >>> 0; return (max) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max); }; }

test('the server copy is the same file, and her switch is one line', () => {
  const src = readFileSync('src/ultra/rules.ts', 'utf8');
  assert.equal(src, readFileSync('server/supabase/functions/_shared/rules.ts', 'utf8'));
  assert.equal(src.match(/^export const LUNA = /gm).length, 1);
  assert.equal(S.LUNA.on, ON);
  assert.deepEqual(S.POOL, POOL);
});

test('off: in no pool, draw, price or list; a ledger that names her still loads and never draws her', only(false), () => {
  assert.deepEqual(POOL, HALO.on ? { ...OLD, epic: [...OLD.epic, 'oc_halo'] } : OLD);
  assert.ok(!ITEMS.some((i) => i.id === L));
  assert.equal(available(L, US), false);
  for (const type of ['buy', 'redeem', 'pin']) assert.throws(() => act(rich(), { type, item: L }), /unavailable/);
  assert.throws(() => act(rich({ owned: [L] }), { type: 'equip', item: L }));
  // a case and an owner from a build where she was on
  const s = start({ cases: boxes(NEW, 2) });
  assert.deepEqual(quote(s).rows[2].items, OLD.epic);
  assert.equal(chance(s, L), 0);
  assert.equal(chance(s, TEMPESTA.item), 225);
  assert.ok(OLD.epic.includes(act(s, { type: 'open' }, epicRoll(3)).reveal.item));
  assert.equal(act(start({ owned: [L], cases: boxes(OLD) }), { type: 'open' }).owned[0], L);
});

test('on: an ordinary Epic, at any Epic\'s price; looks only', only(true), () => {
  assert.deepEqual(POOL, TODAY);
  const d = item(L), same = item('prism_street_set');
  assert.deepEqual([d.name, d.tier, d.kind, d.slot, d.gems, d.credits, d.caseOnly], ['Luna', 'epic', 'case', 'character', 675, 225, undefined]);
  assert.deepEqual([d.gems, d.credits], [same.gems, same.credits]);
  assert.equal(TIERS.indexOf(d.tier) + 1, 3);
  // nothing about a car: no car, track or game file names her outside the looks
  for (const f of ['src/game/cars.ts', 'src/game/Game.ts', 'src/game/progress.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /\bLUNA\b|'luna'/);
});

test('each Epic item, without her and with her: 2.25% to 1.8% on a case from now, whatever an old save counts; a case from before keeps its Epic promise (24.75% to 19.8%; past 12 misses 22.5% to 18%)', only(true), () => {
  const held = [{}, { epicMisses: 7, ultraMisses: 7 }, { epicMisses: 7, ultraMisses: 15 }, { epicMisses: 3, ultraMisses: 3, tempestaMisses: 3 }];
  for (const [deal, state, without, after] of [...held.map((h) => [boxes, h, 225, 180]), [before, held[0], 225, 180], [before, held[1], 2475, 1980], [before, held[2], 2250, 1800]]) {
    for (const id of NEW.epic) {
      if (id !== L) assert.equal(chance(start({ ...state, cases: deal(OLD) }), id), without, id);
      assert.equal(chance(start({ ...state, cases: deal(NEW) }), id), after, id);
      assert.equal(chanceNew(start({ ...state, cases: deal(OLD) }), id), SHARE, id);
    }
    const [a, b] = [OLD, NEW].map((p) => quote(start({ ...state, cases: deal(p) })).rows.map((r) => r.bp));
    assert.deepEqual(a, b, 'the tier odds do not move');
    if (deal === boxes) assert.deepEqual(b, [6000, 3000, 900, 100]);
  }
  assert.deepEqual(quote(start({})).rows.map((r) => r.bp), [6000, 3000, 900, 100]);
});

test('on: what the table shows is what the draw does, 200,000 opens', only(true), () => {
  const random = rng(22), n = 200000, seen = {};
  const s = start({ cases: boxes(NEW) });
  for (let i = 0; i < n; i++) { const r = transact(s, { type: 'open', id: 'x', revision: 0 }, { ...US, random }).reveal; seen[r.item] = (seen[r.item] ?? 0) + 1; }
  for (const t of TIERS) for (const id of NEW[t]) { const p = chance(s, id) / 10000, sd = Math.sqrt(p * (1 - p) / n); assert.ok(Math.abs(seen[id] / n - p) < 4.5 * sd, `${id}: ${seen[id] / n} shown ${p}`); }
  console.log(`# drawn: Luna ${(100 * seen.luna / n).toFixed(2)}%, Tempesta ${(100 * seen.tempesta / n).toFixed(2)}% (shown 1.8% each)`);
});

test('on: no number of cases is sure to bring her: 300 of the worst luck leave her at 1.8%', only(true), () => {
  let s = start({ cases: boxes(NEW, 300) });
  for (let n = 0; n < 300; n++) { assert.equal(chance(s, L), 180); s = act(act(s, { type: 'open' }, { ...US, random: () => 0 }), { type: 'dismiss' }); }
  assert.equal(s.owned.includes(L), false); assert.equal(chance(s, L), SHARE);
});

test('on: cases issued before 2026-12-23 still bring the Tempesta by case 4, whatever their pool, owning Luna or not', only(true), () => {
  for (let p = 0; p < 6000; p++) {
    const random = rng(7000 + p), u = random(24), e = random(Math.min(u, 7) + 1), stock = Array.from({ length: 4 }, (_, i) => ({ ...before([OLD, NEW, V98][random(3)])[0], id: 'm/' + i }));
    let s = start({ epicMisses: e, ultraMisses: u, cases: stock, owned: p % 3 ? [] : [L] }), at = 0, ultraAt = 0;
    for (let n = 1; n <= 4; n++) {
      const q = quote(s).tempesta; assert.equal(q.forced, !at && (n === 4 || q.bp === 10000));
      s = act(s, { type: 'open' }, { ...US, random });
      if (s.reveal.item === TEMPESTA.item) at = n;
      if (s.reveal.tier === 'ultra' && !ultraAt) ultraAt = n;
      s = act(s, { type: 'dismiss' });
    }
    assert.ok(at >= 1 && at <= 4, `player ${p}: ${at}`);
    if (u >= 20) assert.ok(ultraAt && ultraAt <= 24 - u, `player ${p}: the old Ultra promise`);
  }
});

test('on: bought once, by gems or Style Credits; a drop after that follows today\'s rule for duplicates', only(true), () => {
  const g = act(rich(), { type: 'buy', item: L });
  assert.deepEqual([g.gems, g.owned.includes(L), price(g, L)], [5000 - 675, true, 0]);
  const c = act(rich(), { type: 'redeem', item: L });
  assert.deepEqual([c.styleCredits, c.gems, c.owned.includes(L)], [775, 5000, true]);
  for (const s of [g, c]) for (const type of ['buy', 'redeem']) assert.throws(() => act(s, { type, item: L }), /Already owned/);
  assert.throws(() => act(start({ gems: 674, earned: 674 }), { type: 'buy', item: L }), /Insufficient/);
  assert.throws(() => act(start({ styleCredits: 224 }), { type: 'redeem', item: L }), /Insufficient/);
  // the same request twice charges once
  const req = { type: 'buy', item: L, id: 'once', revision: 0 }, one = transact(rich(), req, US);
  assert.equal(transact(one, req, US), one);
  // owned: she drops out and her share goes to the Epics not owned; never her twice, never a second copy
  const own = start({ owned: [L], cases: boxes(NEW) });
  assert.deepEqual([chance(own, L), chance(own, TEMPESTA.item)], [0, 225]);
  assert.deepEqual(quote(own).rows[2].items, OLD.epic);
  // every Epic owned: 75 Style Credits, as for any completed tier
  const all = act(start({ owned: [...NEW.epic], cases: boxes(NEW) }), { type: 'open' }, epicRoll(0));
  assert.deepEqual([all.reveal.item, all.reveal.bonus, all.styleCredits, all.owned.filter((x) => x === L).length], ['', 75, 75, 1]);
  // won from a case
  assert.equal(act(start({ cases: boxes(NEW) }), { type: 'open' }, epicRoll(4)).reveal.item, L);
  assert.throws(() => act(g, { type: 'equip', item: L }), /Character menu/);
});

test('on: old saves, waiting cases and an unfinished quote', only(true), () => {
  // a save from before: its case keeps the odds it was issued with, and the review can say so
  const s = rich({ cases: boxes(OLD) }); delete s.tempestaMisses;
  assert.deepEqual([chance(s, L), chance(s, TEMPESTA.item), chanceNew(s, L), chanceNew(s, TEMPESTA.item)], [0, 225, SHARE, SHARE]);
  assert.deepEqual(newerItems(s), [L, ...AFTER]);
  // one from before the four new outfits too: its own 3%, and everything that joined since
  const older = rich({ cases: boxes(V98) }); assert.deepEqual([chance(older, L), chance(older, TEMPESTA.item), chanceNew(older, TEMPESTA.item)], [0, 300, SHARE]);
  assert.deepEqual(newerItems(older), ['orange_grove_tee', 'pier_club_jacket', 'rooftop_key', 'santa_ana_set', L, ...AFTER, 'high_tide_set']);
  assert.deepEqual(newerItems(rich({ cases: boxes(NEW) })), AFTER);
  assert.deepEqual(newerItems(rich({ owned: [L], cases: boxes(OLD) })), AFTER);
  // a quote taken before the update, confirmed after it, at the same revision
  const bought = transact(s, { type: 'cases', count: 1, id: 'q', revision: 0 }, US);
  assert.deepEqual(bought.cases.map((c) => c.pool.epic.length), [4, TODAY.epic.length]);
  const opened = transact(s, { type: 'open', id: 'o', revision: 0 }, epicRoll(3));
  assert.equal(opened.reveal.item, TEMPESTA.item);
  assert.throws(() => transact(bought, { type: 'open', id: 'o', revision: 0 }, US), /Stale quote/);
  // an old case that owes the Tempesta leaves her no chance on it; a case from now owes nothing
  assert.equal(chance(start({ tempestaMisses: 3, ultraMisses: 3, epicMisses: 3, cases: before(NEW) }), L), 0);
  assert.equal(chance(start({ tempestaMisses: 3, ultraMisses: 3, epicMisses: 3, cases: boxes(NEW) }), L), 180);
});

test('on: ages and places as today', only(true), () => {
  const kid = { ...US, age: 1 }, be = { ...US, country: 'BE' };
  assert.throws(() => act(rich(), { type: 'buy', item: L }, kid), /Purchases unavailable/);
  for (const ctx of [kid, be]) {
    assert.throws(() => act(rich(), { type: 'cases', count: 1 }, ctx), /Paid cases unavailable/);
    assert.equal(act(start({ cases: boxes(NEW) }), { type: 'open' }, { ...ctx, random: (m) => (m === 10000 ? 9000 : 4) }).reveal.item, L, 'earned cases stay open to them');
  }
  // bought directly exactly where any other Epic is
  for (const ctx of [US, { ...US, age: 13 }, be, kid, { ...US, off: ['checkout'] }]) {
    const can = (id) => { try { act(rich(), { type: 'buy', item: id }, ctx); return true; } catch { return false; } };
    assert.equal(can(L), can('prism_garage_lighting'));
  }
});

// The server's handler against in-memory answers, as in tempesta-server.mjs.
const url = 'https://example.supabase.co', env = { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: randomUUID(), SUPABASE_ANON_KEY: 'x', ULTRA_GARAGE: '1', ULTRA_WARDROBE: '1', ULTRA_CHECKOUT: 'sandbox' };
globalThis.Deno = { env: { get: (k) => env[k] } };
function account(ledger, age_band = 18) {
  const db = { id: randomUUID(), ledger };
  globalThis.fetch = async (path, o = {}) => {
    if (path === url + '/auth/v1/user') return Response.json({ id: db.id });
    const r = path.slice((url + '/rest/v1/').length);
    if (r.startsWith('ultra_wallets?')) return Response.json([{ state: db.ledger }]);
    if (r.startsWith('ultra_policy?')) return Response.json([{ age_band, country: 'US', disabled: [] }]);
    if (r.startsWith('ultra_tempesta_legacy?')) return Response.json([]);
    if (r === 'rpc/ultra_apply') { db.ledger = JSON.parse(o.body).p_state; return Response.json(true); }
    throw new Error('Unexpected ' + path);
  };
  db.call = async (action, parentApproved) => { const r = await handleUltra(new Request(url + '/f', { method: 'POST', headers: { Authorization: 'Bearer ' + randomUUID() }, body: JSON.stringify({ op: 'submit', parentApproved, action: { ...action, id: randomUUID(), revision: db.ledger.revision } }) }), () => { throw Error('no'); }); return { status: r.status, body: await r.json() }; };
  return db;
}
const wallet = (x) => ({ ...fresh(Date.now() - 60000), gems: 5000, earned: 5000, ...x });

test('server: her purchase and an old wallet with a waiting case', async () => {
  const db = account(wallet({ cases: boxes(OLD) }));
  const buy = await db.call({ type: 'buy', item: L });
  if (!ON) { assert.equal(buy.status, 409); assert.equal(db.ledger.gems, 5000); return; }
  assert.equal(buy.status, 200, JSON.stringify(buy.body));
  assert.deepEqual([db.ledger.gems, db.ledger.owned.includes(L)], [4325, true]);
  assert.equal((await db.call({ type: 'buy', item: L })).status, 409);
  assert.equal(db.ledger.gems, 4325);
  assert.equal((await db.call({ type: 'cases', count: 1 })).status, 200);
  assert.deepEqual(db.ledger.cases.map((c) => c.pool.epic.length), [4, TODAY.epic.length]);
  assert.equal((await db.call({ type: 'open' })).status, 200);
  // 13 to 17: only with a parent's or guardian's yes; under 13: never
  const teen = account(wallet(), 13);
  assert.equal((await teen.call({ type: 'buy', item: L })).status, 403);
  assert.equal((await teen.call({ type: 'buy', item: L }, true)).status, 200);
  assert.equal((await account(wallet(), 1).call({ type: 'buy', item: L }, true)).status, 403);
});

test('locked until owned: the one rule the menu, the cockpit and the venues read', async () => {
  // the real castPack.ts and cast.ts, bundled; the wallet snapshot from the saved guest wallet
  const { build } = await import('esbuild');
  const code = (await build({ bundle: true, write: false, format: 'esm', stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export {playableCharacter,caseUnlocked} from './src/game/castPack';export {pickable,CROWD_CAST,CAST,castById,castPerson} from './src/onfoot/cast';" },
    define: { 'import.meta.env': '{}' }, plugins: [(await import('./luna-on.mjs')).lunaPlugin(ON)] })).outputFiles[0].text;
  const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  globalThis.window ??= Object.assign(new EventTarget(), { localStorage: globalThis.localStorage });
  const c = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  assert.equal(c.castById('luna').unlock, 'case');
  assert.deepEqual([c.castById('luna').age, c.castById('luna').heightCm], [26, 170]);
  assert.equal(c.playableCharacter({ character: 'luna' }), null, 'locked');
  assert.equal(c.playableCharacter({ character: 'luna', packTest: true }), null, 'the pack\'s TEST switch does not open her');
  m.set(LOCAL_ULTRA, JSON.stringify({ owned: [L], equipped: {} }));
  assert.equal(c.playableCharacter({ character: 'luna' })?.id ?? null, ON ? 'luna' : null);
  assert.equal(c.playableCharacter({ character: 'chad' }), null, 'owning her opens nobody else');
  assert.equal(c.playableCharacter({ character: 'kate-morgan' }).id, 'kate-morgan');
  assert.ok(!c.CROWD_CAST.some((x) => x.id === 'luna') && !c.pickable(true).some((x) => x.id === 'luna') && !c.CAST.some((x) => x.id === 'luna'));
});
