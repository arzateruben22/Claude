// The server keeps a legacy Tempesta (review 2026-12-21, M1). No credentials or database: ultra-wallet's handler runs
// against in-memory Supabase REST answers.
// node --experimental-strip-types --no-warnings --test tests/tempesta-server.mjs
// What it proves: an account the server recorded as owning the Tempesta before the change (ultra_tempesta_legacy,
// migration 0006) has it granted into its wallet, with its old counter ended, before any case opens, written once through
// ultra_apply; case 4 then never forces it and its Epic share converts like any owned item; an account without that
// record keeps the promise of a case issued before 2026-12-23, and a case the server issues now has none; and a lost write race refuses the request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { handleUltra } from '../server/supabase/functions/_shared/ultra.ts';
import { fresh, LUNA, ODDS, TEMPESTA, POOL, OLD_RULE, quote } from '../src/ultra/rules.ts';

const url = 'https://example.supabase.co', bearer = randomUUID();
const env = { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: randomUUID(), SUPABASE_ANON_KEY: 'fixture', ULTRA_GARAGE: '1', ULTRA_WARDROBE: '1' };
globalThis.Deno = { env: { get: (k) => env[k] } };

// one in-memory account: its wallet row, its legacy record, the ultra_apply calls
function account({ legacy, ledger }) {
  const db = { id: randomUUID(), legacy, ledger, applied: [], race: false };
  globalThis.fetch = async (path, options = {}) => {
    if (path === url + '/auth/v1/user') return Response.json({ id: db.id });
    const rest = path.slice((url + '/rest/v1/').length);
    if (rest.startsWith('ultra_wallets?')) return Response.json(db.ledger ? [{ state: db.ledger }] : []);
    if (rest.startsWith('ultra_policy?')) return Response.json([]);
    if (rest.startsWith('ultra_tempesta_legacy?')) return Response.json(db.legacy ? [{ user_id: db.id }] : []);
    if (rest === 'rpc/ultra_apply') {
      const b = JSON.parse(options.body);
      if (db.race) return Response.json(false);
      assert.equal(b.p_user, db.id);
      assert.equal(b.p_expected, db.ledger ? db.ledger.revision : 0);
      db.applied.push({ source: b.p_source, state: b.p_state });
      db.ledger = b.p_state;
      return Response.json(true);
    }
    throw new Error('Unexpected request ' + path);
  };
  return db;
}
const call = async (body) => {
  const r = await handleUltra(new Request(url + '/functions/v1/ultra-wallet', { method: 'POST', headers: { Authorization: 'Bearer ' + bearer }, body: JSON.stringify(body) }), () => { throw Error('No payments here'); });
  return { status: r.status, body: await r.json() };
};
// a wallet three opens into the Tempesta's counter, with one earned case waiting, issued before 2026-12-23: the next open is case 4
function dueWallet() {
  const s = fresh(Date.now() - 60_000);
  return { ...s, tempestaMisses: OLD_RULE.tempesta - 1, cases: [{ id: 'earned/1', version: 1, pool: structuredClone(POOL), source: 'earned', cost: 0 }] };
}

test('a recorded legacy owner gets the Tempesta in the wallet before any open, once', async () => {
  const db = account({ legacy: true, ledger: dueWallet() });
  const read = await call({ op: 'read' });
  assert.equal(read.status, 200);
  assert.ok(read.body.ledger.owned.includes(TEMPESTA.item));
  assert.equal(read.body.ledger.tempestaMisses, 0);
  assert.equal(db.applied.length, 1);
  assert.equal(db.applied[0].source.migration, 'tempesta-legacy');
  const q = quote(read.body.ledger).tempesta;
  assert.deepEqual(q, { owned: true, forced: false, bp: 0 });
  // read again: nothing more is written
  await call({ op: 'read' });
  assert.equal(db.applied.length, 1);
  // the would-be case 4 opens as a normal case: never the Tempesta (no Epic guarantee here, so it draws from the table)
  const open = await call({ op: 'submit', action: { type: 'open', id: 'open-1', revision: db.ledger.revision } });
  assert.equal(open.status, 200, JSON.stringify(open.body));
  const draw = open.body.ledger.reveal;
  assert.notEqual(draw.item, TEMPESTA.item);
  assert.equal(open.body.ledger.tempestaMisses, 0);
});

test('an account without the record: the old case 4 waiting is still the Tempesta', async () => {
  const db = account({ legacy: false, ledger: dueWallet() });
  const read = await call({ op: 'read' });
  assert.equal(db.applied.length, 0);
  assert.equal(quote(read.body.ledger).tempesta.forced, true);
  const open = await call({ op: 'submit', action: { type: 'open', id: 'open-1', revision: read.body.ledger.revision } });
  assert.equal(open.status, 200, JSON.stringify(open.body));
  assert.equal(open.body.ledger.reveal.item, TEMPESTA.item);
});

test('a recorded owner who already has it in the wallet is left alone; a new account starts owning it', async () => {
  const owned = { ...fresh(Date.now() - 60_000) }; owned.owned = [TEMPESTA.item];
  const db = account({ legacy: true, ledger: null });
  const read = await call({ op: 'read' });
  assert.ok(read.body.ledger.owned.includes(TEMPESTA.item));
  assert.equal(db.applied.length, 1);
  const db2 = account({ legacy: true, ledger: { ...owned, revision: 0 } });
  await call({ op: 'read' });
  assert.equal(db2.applied.length, 0);
});

test('a lost write race refuses the request rather than open a case without the grant', async () => {
  const db = account({ legacy: true, ledger: dueWallet() });
  db.race = true;
  const open = await call({ op: 'submit', action: { type: 'open', id: 'open-1', revision: 0 } });
  assert.equal(open.status, 409);
  assert.equal(db.ledger.owned.includes(TEMPESTA.item), false);
});

test('server: a case issued now has the fixed odds in it, whatever the counters: one step from the old promise, the next case is an ordinary one', async () => {
  const w = dueWallet(), db = account({ legacy: false, ledger: { ...w, cases: [] } }), revision = () => db.ledger.revision, days = ['miles', 'exit', 'photo'];
  for (const event of days) { const r = await call({ op: 'submit', action: { type: 'event', event, id: 'e-' + event, revision: revision() } }); assert.equal(r.status, 200, JSON.stringify(r.body)); }
  assert.deepEqual(db.ledger.cases.map((c) => c.odds), [[...ODDS]]);
  assert.deepEqual(quote(db.ledger).rows.map((r) => r.bp), [6000, 3000, 900, 100]);
  assert.deepEqual(quote(db.ledger).tempesta, { bp: LUNA.on ? 180 : 225, owned: false, forced: false });
  const open = await call({ op: 'submit', action: { type: 'open', id: 'open-1', revision: revision() } });
  assert.equal(open.status, 200, JSON.stringify(open.body));
  assert.deepEqual([open.body.ledger.epicMisses, open.body.ledger.ultraMisses], [w.epicMisses, w.ultraMisses], 'the saved counters are not moved');
  assert.equal(open.body.ledger.tempestaMisses, open.body.ledger.reveal.item === TEMPESTA.item ? 0 : OLD_RULE.tempesta - 1);
});
