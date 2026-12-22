// Paid cases are 13+ (owner, 2026-12-21; was 18+). No credentials or database: ultra-wallet's handler runs against
// in-memory Supabase REST answers, as in tempesta-server.mjs.
// node --experimental-strip-types --no-warnings --test tests/cases-13.mjs
// What it proves: the server lets a US adult, or a 13-17 account with the parent-or-guardian yes, spend gems on a case, refuses a
// 13-17 account without that yes, and refuses an under-13, unknown-age,
// Belgian or cases-disabled account; the client and server rule files are the same; migration 0007 replaces
// ultra_authorize changing only the starter pack's adult line (the parent-or-guardian line and the under-13 line stay);
// the Chad Pack keeps its own 18+. The migration is not run against Postgres by this file (it was by hand on 2026-12-21; see server/supabase/ULTRA_ACCOUNTS.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handleUltra } from '../server/supabase/functions/_shared/ultra.ts';
import { fresh, CASE_PRICES, allowedCases } from '../src/ultra/rules.ts';

const url = 'https://example.supabase.co', bearer = randomUUID();
const env = { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: randomUUID(), SUPABASE_ANON_KEY: 'fixture', ULTRA_GARAGE: '1', ULTRA_WARDROBE: '1', ULTRA_CHECKOUT: 'sandbox' };
globalThis.Deno = { env: { get: (k) => env[k] } };

function account(policy) {
  const s = fresh(Date.now() - 60_000);
  const db = { id: randomUUID(), ledger: { ...s, gems: 1000, earned: 1000 }, applied: 0 };
  globalThis.fetch = async (path, options = {}) => {
    if (path === url + '/auth/v1/user') return Response.json({ id: db.id });
    const rest = path.slice((url + '/rest/v1/').length);
    if (rest.startsWith('ultra_wallets?')) return Response.json([{ state: db.ledger }]);
    if (rest.startsWith('ultra_policy?')) return Response.json(policy ? [policy] : []);
    if (rest.startsWith('ultra_tempesta_legacy?')) return Response.json([]);
    if (rest === 'rpc/ultra_apply') { db.ledger = JSON.parse(options.body).p_state; db.applied++; return Response.json(true); }
    throw new Error('Unexpected request ' + path);
  };
  return db;
}
const buyCase = async (db, parentApproved) => {
  const r = await handleUltra(new Request(url + '/functions/v1/ultra-wallet', { method: 'POST', headers: { Authorization: 'Bearer ' + bearer },
    body: JSON.stringify({ op: 'submit', parentApproved, action: { type: 'cases', count: 1, id: 'case-' + randomUUID(), revision: db.ledger.revision } }) }), () => { throw Error('No payments here'); });
  return { status: r.status, body: await r.json() };
};

test('server: an adult, and a 13-17 account with the parent-or-guardian yes, can spend gems on a case', async () => {
  for (const [age_band, parent] of [[13, true], [18, undefined], [18, false]]) {
    const db = account({ age_band, country: 'US', disabled: [] });
    const r = await buyCase(db, parent);
    assert.equal(r.status, 200, `band ${age_band}: ${JSON.stringify(r.body).slice(0, 200)}`);
    assert.equal(r.body.ledger.gems, 1000 - CASE_PRICES[1], `band ${age_band}`);
  }
});

test('server: a 13-17 account without the parent-or-guardian yes is refused, whatever the phone shows', async () => {
  for (const parent of [undefined, false, 'true', 1]) {
    const db = account({ age_band: 13, country: 'US', disabled: [] });
    const r = await buyCase(db, parent);
    assert.equal(r.status, 403, String(parent));
    assert.equal(db.applied, 0);
  }
});

test('server: under 13, unknown age, Belgium, cases off and no policy row are all refused, and nothing is written', async () => {
  for (const [who, policy] of [['under 13', { age_band: 1, country: 'US', disabled: [] }], ['unknown age', { age_band: 0, country: 'US', disabled: [] }],
    ['Belgium, 13-17', { age_band: 13, country: 'BE', disabled: [] }], ['Belgium, adult', { age_band: 18, country: 'BE', disabled: [] }],
    ['cases off, 13-17', { age_band: 13, country: 'US', disabled: ['cases'] }], ['checkout off', { age_band: 18, country: 'US', disabled: ['checkout'] }], ['no policy row', null]]) {
    const db = account(policy);
    const r = await buyCase(db, true);
    assert.notEqual(r.status, 200, who);
    assert.equal(db.applied, 0, who);
    assert.equal(db.ledger.gems, 1000, who);
  }
});

test('the rule itself: 13 and up in the US, with garage and wardrobe on', () => {
  const ok = { now: 0, country: 'US', garage: true, wardrobe: true };
  assert.deepEqual([0, 1, 12, 13, 17, 18].map((age) => allowedCases({ ...ok, age })), [false, false, false, true, true, true]);
  assert.equal(allowedCases({ ...ok, age: 13, country: 'BE' }), false);
  assert.equal(allowedCases({ ...ok, age: 18, off: ['cases'] }), false);
});

test('client and server rule files are the same', () => {
  assert.equal(readFileSync('src/ultra/rules.ts', 'utf8'), readFileSync('server/supabase/functions/_shared/rules.ts', 'utf8'));
});

test('migration 0007 replaces ultra_authorize, changing only the starter pack line', () => {
  const body = (f) => { const s = readFileSync(f, 'utf8'); const i = s.indexOf('create or replace function public.ultra_authorize('); assert.ok(i >= 0, f); return s.slice(i, s.indexOf('end $$;', i) + 7).split('\n'); };
  const was = body('server/supabase/migrations/0003_ultra_accounts.sql'), now = body('server/supabase/migrations/0007_cases_13.sql');
  assert.equal(was.length, now.length);
  const changed = was.map((l, i) => [l, now[i]]).filter(([a, b]) => a !== b);
  assert.deepEqual(changed, [["    or (p_product='starter' and (pol.age_band<18 or 'cases'=any(pol.disabled)))", "    or (p_product='starter' and 'cases'=any(pol.disabled))"]]);
  const sql = now.join('\n');
  assert.ok(sql.includes("pol.age_band<13"), 'under 13 and unknown ages are still refused');
  assert.ok(sql.includes("(pol.age_band<18 and not p_parent)"), 'the parent-or-guardian yes is still required under 18');
  assert.ok(sql.includes("pol.country<>'US'"));
});

test('the Chad Pack keeps its own 18+', () => {
  const cat = JSON.parse(readFileSync('src/store/catalog.json', 'utf8'));
  const items = cat.items ?? cat.products ?? cat;
  const adult = (Array.isArray(items) ? items : Object.values(items)).filter((i) => i && i.min_age === 18);
  assert.equal(adult.length, 1);
  assert.match(adult[0].description, /18 and over/);
});
