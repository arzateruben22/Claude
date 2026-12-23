// The run of 333 Founder Editions, end to end (owner-refs/briefs/founder-200-2026-12-21.md, "Proof"): the real
// create-checkout, stripe-webhook and Apple delivery functions (their types stripped by Node) against a throwaway local
// Postgres with migrations 0001, 0002, 0008 and 0009. Supabase's REST API and Auth, and Stripe, are answered here: each REST call
// is its own transaction on its own connection, as PostgREST's are, so a race in this test is a race in the database; the
// Stripe stand-in keeps Checkout Sessions, and refuses what Stripe refuses (a page that closes in under 30 minutes, a
// payment on a closed page). Nothing real is contacted.
//
//   node server/supabase/tests/founder-run.mjs     (Node 22.18+; Postgres 16: PG_BIN or /usr/lib/postgresql/16/bin)
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { havePostgres, startPostgres } from './pg.mjs';

if (!havePostgres()) { console.log('SKIP: no Postgres (set PG_BIN)'); process.exit(3); }
const fnDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'functions');
const t0 = Date.now();
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log(`  PASS  ${name}${note ? '  ' + note : ''}`); }
  catch (e) { failed++; console.log(`  FAIL  ${name}  ${String(e.stack ?? e).split('\n').slice(0, 4).join(' | ')}`); }
}
const quiet = ['warn', 'error'].map((k) => [k, console[k]]);
const hush = () => { for (const [k] of quiet) console[k] = () => {}; };      // (the functions log every refusal they are made to give here)
const loud = () => { for (const [k, f] of quiet) console[k] = f; };

const pg = await startPostgres(['0001_oc_ultra_store.sql', '0002_founder_serials.sql', '0008_founder_200.sql', '0009_ultra_graphics.sql']);
const { db } = pg;
const one = async (sql) => (await db.q(sql))[0]?.[0] ?? null;
const num = async (sql) => Number(await one(sql));
const lit = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

// ------------------------------------------------------------------------------------------- players
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
await db.q(`insert into auth.users (id, email) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'p' || n || '@example.com' from generate_series(1, 1999) n;
  insert into public.profiles (id, is_13_plus) select id, true from auth.users where email like 'p%@example.com'`);

// ------------------------------------------------------------------------------------------- Supabase, answered here
// (a hold is live by the clock read after the look was taken: now() is older than the look, and would count a hold that has
// run out beside the one that took its place)
const LIVE = `(select count(*) from public.serial_holds x, (select clock_timestamp() as t offset 0) k where x.sku = c.sku and (x.expires_at > k.t or x.page is not null))`;
const pool = await Promise.all(Array.from({ length: 60 }, () => pg.connect())), idle = [...pool];      // open already, so calls made together race
async function withConnection(work) {
  let c = idle.pop();
  if (!c) { c = await pg.connect(); pool.push(c); }
  try { return await work(c); } finally { idle.push(c); }
}
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad identifier ' + s); return s; };
const arg = (v) => (Array.isArray(v) ? `array[${v.map(lit).join(', ')}]::text[]` : typeof v === 'number' ? String(v) : v && typeof v === 'object' ? `${lit(JSON.stringify(v))}::jsonb` : lit(v));
function where(q) {
  const out = [];
  for (const [k, v] of q) {
    if (['select', 'order', 'on_conflict', 'limit'].includes(k)) continue;
    if (v.startsWith('eq.')) out.push(`${ident(k)} = ${lit(v.slice(3))}`);
    else if (v === 'is.null') out.push(`${ident(k)} is null`);
    else if (v.startsWith('in.(')) out.push(`${ident(k)} in (${v.slice(4, -1).split(',').map((x) => lit(x.replace(/^"|"$/g, ''))).join(', ')})`);
    else throw new Error(`filter ${k}=${v}`);
  }
  return out.join(' and ') || 'true';
}
let dbDown = null;                                         // a test may make one kind of call fail: /regex/
async function rest(method, u, body, prefer) {
  const name = u.pathname.replace('/rest/v1/', '');
  if (dbDown?.test(name)) return new Response('{"message":"test: the database did not answer"}', { status: 503 });
  let sql, status = 200, empty = false;
  if (name.startsWith('rpc/')) sql = `select to_json(public.${ident(name.slice(4))}(${Object.entries(body ?? {}).map(([k, v]) => `${ident(k)} => ${arg(v)}`).join(', ')}))`;
  else if (method === 'GET') sql = `select coalesce(json_agg(t), '[]'::json) from (select ${u.searchParams.get('select').split(',').map(ident).join(', ')} from public.${ident(name)} where ${where(u.searchParams)}) t`;
  else {
    const rows = Array.isArray(body) ? body : [body], cols = Object.keys(rows[0]).map(ident), json = `$J$${JSON.stringify(rows)}$J$::json`;
    if (method === 'POST') {
      const conflict = u.searchParams.get('on_conflict').split(',').map(ident).join(', ');
      sql = `insert into public.${ident(name)} (${cols.join(', ')}) select ${cols.join(', ')} from json_populate_recordset(null::public.${ident(name)}, ${json}) on conflict (${conflict}) do ${prefer.includes('ignore-duplicates') ? 'nothing' : `update set ${cols.map((c) => `${c} = excluded.${c}`).join(', ')}`}`;
      status = 201;
    } else { sql = `update public.${ident(name)} set (${cols.join(', ')}) = (select ${cols.join(', ')} from json_populate_recordset(null::public.${ident(name)}, ${json})) where ${where(u.searchParams)}`; if (cols.length === 1) sql = sql.replace(/set \((\w+)\) = /, 'set $1 = '); status = 204; }
    empty = true;
  }
  return withConnection(async (c) => {
    try { const r = await c.q(`begin; set local role service_role; ${sql}; commit`); return new Response(empty ? null : r[0][0], { status }); }
    catch (e) { await c.q('rollback'); return new Response(JSON.stringify({ code: e.code, message: e.message }), { status: 400 }); }
  });
}

// ------------------------------------------------------------------------------------------- Stripe, answered here
const stripe = { now: () => Math.floor(Date.now() / 1000), sessions: new Map(), keys: new Map(), refunds: [], down: null, made: 0 };
const unform = (body) => { const o = {}; for (const [k, v] of new URLSearchParams(body)) { const path = k.replace(/\]/g, '').split('['); let at = o; path.slice(0, -1).forEach((p) => { at = at[p] ??= {}; }); at[path.at(-1)] = v; } return o; };
function stripeCall(method, path, query, body, key) {
  const reply = (status, data) => new Response(JSON.stringify(data), { status });
  const bad = (code, message) => reply(400, { error: { type: 'invalid_request_error', code, message } });
  if (stripe.down?.test(`${method} ${path}`)) { if (stripe.down.hangs) throw new TypeError('fetch failed'); return reply(500, { error: { message: 'test: Stripe did not answer' } }); }
  const see = (s) => { if (s.status === 'open' && stripe.now() >= s.expires_at) { s.status = 'expired'; s.url = null; } return s; };
  if (path === 'checkout/sessions' && method === 'POST') {
    if (key && stripe.keys.has(key)) return reply(200, stripe.keys.get(key));
    const f = unform(body), at = stripe.now(), exp = f.expires_at === undefined ? at + 86400 : Number(f.expires_at);
    if (exp < at + 1800) return bad('parameter_invalid', 'The `expires_at` timestamp must be at least 30 minutes from Checkout Session creation.');
    if (exp > at + 86400) return bad('parameter_invalid', 'The `expires_at` timestamp must be less than 24 hours from Checkout Session creation.');
    const live = stripeKey().startsWith('sk_live_'), id = `cs_${live ? 'live' : 'test'}_${++stripe.made}`;
    const s = { id, object: 'checkout.session', url: `https://checkout.stripe.com/c/pay/${id}`, status: 'open', payment_status: 'unpaid', livemode: live, created: at, expires_at: exp, client_reference_id: f.client_reference_id,
      metadata: f.metadata, payment_intent: null, amount_total: Number(f.line_items[0].price_data.unit_amount), currency: f.line_items[0].price_data.currency, form: f };
    stripe.sessions.set(id, s); if (key) stripe.keys.set(key, s);
    return reply(200, s);
  }
  const m = /^checkout\/sessions\/(\w+)(\/expire)?$/.exec(path), s = m ? stripe.sessions.get(m[1]) : undefined;
  if (m && !s) return bad('resource_missing', 'No such checkout session');
  if (m && !m[2]) return reply(200, see(s));
  if (m) { if (see(s).status !== 'open') return bad('', 'Only Checkout Sessions with a status in ["open"] can be expired.'); s.status = 'expired'; s.url = null; return reply(200, s); }
  if (path === 'checkout/sessions') { const pi = query.get('payment_intent'); return reply(200, { data: [...stripe.sessions.values()].filter((x) => x.payment_intent === pi) }); }
  if (path === 'refunds') {
    if (stripe.keys.has(key)) return reply(200, stripe.keys.get(key));
    const f = unform(body);
    if (stripe.refunds.some((r) => r.payment_intent === f.payment_intent)) return bad('charge_already_refunded', 'already refunded');
    stripe.refunds.push({ ...f, key }); stripe.keys.set(key, { id: 're_' + stripe.refunds.length }); return reply(200, { id: 're_' + stripe.refunds.length });
  }
  return bad('', `${method} ${path}`);
}
/** the player pays on Stripe's page, which must still be open; the event Stripe then sends */
let events = 0;
const event = (type, object, livemode = object.livemode) => ({ id: 'evt_' + ++events, type, livemode, created: stripe.now(), data: { object } });
function pay(id) {
  const s = stripe.sessions.get(id);
  if (s.status === 'open' && stripe.now() >= s.expires_at) s.status = 'expired';
  if (s.status !== 'open') throw new Error('page closed');
  Object.assign(s, { status: 'complete', payment_status: 'paid', payment_intent: 'pi_' + id, url: null });
  return event('checkout.session.completed', { ...s });
}

// ------------------------------------------------------------------------------------------- the functions
const SECRET = 'whsec_test_founder_run', SITE = 'https://play.example';
const ENV = { STRIPE_WEBHOOK_SECRET: SECRET, STRIPE_SECRET_KEY: 'sk_live_run', SITE_URL: SITE + '/', SUPABASE_URL: 'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'service-role-test' };
const stripeKey = () => ENV.STRIPE_SECRET_KEY;
const handlers = [];
globalThis.Deno = { env: { get: (k) => ENV[k] }, serve: (h) => { handlers.push(h); } };
const calls = [];
globalThis.fetch = async (input, init = {}) => {
  const u = new URL(typeof input === 'string' ? input : input.url), method = init.method ?? 'GET';
  calls.push(`${method} ${u.hostname}${u.pathname}`);
  if (u.hostname === 'api.stripe.com') return stripeCall(method, u.pathname.replace('/v1/', ''), u.searchParams, init.body, init.headers?.['Idempotency-Key']);
  if (u.hostname !== 'db.invalid') throw new Error('the test tried to reach ' + u.hostname);
  if (u.pathname === '/auth/v1/user') { const m = /^Bearer at-([0-9a-f-]{36})$/.exec(init.headers.Authorization ?? ''); return m ? Response.json({ id: m[1], email: 'player@example.com' }) : new Response('{}', { status: 401 }); }
  return rest(method, u, init.body ? JSON.parse(init.body) : undefined, init.headers?.Prefer ?? '');
};
const load = (p) => import(pathToFileURL(join(fnDir, p)).href);
await load('create-checkout/index.ts'); await load('stripe-webhook/index.ts');
const [checkoutFn, webhookFn] = handlers;
const { skuById } = await load('_shared/store.ts');
const { grantApple, handleUltra } = await load('_shared/ultra.ts');
const { notify } = await load('_shared/notify.ts');
const { PAGE_SECONDS, HOLD_SECONDS } = await load('_shared/cars.ts');
const { verifyStripeSignature } = await load('_shared/stripe-signature.ts');
const F = skuById('hypercar-founder'), R = skuById('hypercar-regular');

async function post(user, body, raw = false) {
  const r = await checkoutFn(new Request('https://db.invalid/functions/v1/create-checkout', { method: 'POST', headers: { ...(user ? { Authorization: `Bearer at-${uid(user)}` } : {}), 'Content-Type': 'application/json', Origin: SITE }, body: JSON.stringify(body) }));
  const j = await r.json();
  return raw ? { status: r.status, ...j } : { status: r.status, ...j, page: j.url?.split('/').pop() };
}
const buy = (user, sku = F.sku, more = {}) => post(user, { sku, adult_or_guardian: true, ...more });
const shop = async () => (await checkoutFn(new Request('https://db.invalid/functions/v1/create-checkout'))).json();
async function deliver(e) {
  const body = JSON.stringify(e), t = Math.floor(Date.now() / 1000), sig = createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex');
  const r = await webhookFn(new Request('https://db.invalid/functions/v1/stripe-webhook', { method: 'POST', headers: { 'Stripe-Signature': `t=${t},v1=${sig}` }, body }));
  return { status: r.status, ...(await r.json()) };
}
const refundOf = (page) => event('charge.refunded', { id: 'ch_' + page, object: 'charge', refunded: true, payment_intent: stripe.sessions.get(page).payment_intent }, stripe.sessions.get(page).livemode);
/** the whole purchase: a hold, the page, the payment, Stripe's word */
async function purchase(user, sku = F.sku) { const c = await buy(user, sku); if (!c.page) return c; return { ...(await deliver(pay(c.page))), page: c.page }; }
const owns = async (user) => (await db.q(`select entitlement || coalesce(':' || serial, '') from public.entitlements where user_id = '${uid(user)}' and revoked_at is null order by 1`)).map((r) => r[0]).join(' ');
const holds = (run = F.sku) => num(`select count(*) from public.serial_holds where sku = '${run}' and expires_at > now()`);
const next = (run = F.sku) => num(`select next from public.serial_counters where sku = '${run}'`);
const left = () => num('select public.founder_left()');
// the one rule everything else serves: numbers given out plus live holds never pass the run
const lows = [];
async function invariant(run = F.sku) {
  const [[n, h, cap, l, dup, bad]] = await db.q(`select next - 1, ${LIVE}, cap, public.founder_left(),
    (select count(*) - count(distinct serial) from public.serials s where s.sku = c.sku), (select count(*) from public.serials s where s.sku = c.sku and (serial < 1 or serial > cap or serial >= next)) from public.serial_counters c where sku = '${run}'`);
  assert.ok(Number(n) + Number(h) <= Number(cap), `${n} given out + ${h} held > ${cap}`);
  assert.ok(Number(l) >= 0); assert.equal(dup, '0'); assert.equal(bad, '0');
  lows.push(Number(l));
}
/** the same call for each of these, on a connection each, all let go at one moment; each keeps its transaction open a little
 *  after its call, so that without the locks they would all be inside together */
async function race(calls) {
  const gate = await pg.connect(), runners = await Promise.all(calls.map(() => pg.connect()));
  await gate.q('select pg_advisory_lock(4242)');
  const racing = runners.map((c, i) => c.q(`begin; set local role service_role; select pg_advisory_xact_lock_shared(4242); select ${calls[i]}, pg_sleep(0.02); commit`).then((r) => JSON.parse(r[0][0])));
  let waiting = 0;
  for (let i = 0; i < 400 && waiting < calls.length; i++) { waiting = await num(`select count(distinct pid) from pg_locks where locktype = 'advisory' and not granted`); await new Promise((r) => setTimeout(r, 25)); }
  assert.equal(waiting, calls.length, 'backends waiting at the gate');
  await gate.q('select pg_advisory_unlock(4242)');
  const r = await Promise.all(racing);
  for (const c of [gate, ...runners]) c.close();
  return r;
}
const FULL = 'car-oc-hyper graphics-ultra paint-oc-founder-silver plaque-founder-edition';
const withNumber = (n) => FULL.split(' ').map((g) => `${g}:${n}`).join(' ');
hush();

console.log('\nbefore the flames and the emblem are in the game');
await check('live keys don\'t sell a Founder Edition while one of its lines is still off (grants_ready); the regular car they do', async () => {
  F.grants_ready = false;                                 // (as the catalog has it until both of its `looks` lines are switched on)
  const on = (await shop()).on_sale, r = await buy(1);
  assert.ok(!on.includes(F.sku) && on.includes(R.sku)); assert.equal(r.status, 409); assert.match(r.error, /goes on sale once it is in the game/); assert.equal(await holds(), 0);
});
F.grants_ready = true;                                     // from here on: as it will be once they are

console.log('\na purchase, from tap to number');
await check('a hold first, then the page, which closes before the hold does; the payment uses the hold and gets number 1; the count follows', async () => {
  assert.deepEqual(await shop(), { livemode: true, on_sale: (await shop()).on_sale, left: { [F.sku]: 333 }, sold_out: { [F.sku]: false } });
  const c = await buy(1), s = stripe.sessions.get(c.page);
  assert.equal(c.url, `https://checkout.stripe.com/c/pay/${c.page}`);
  const [[page, ends, channel]] = await db.q(`select page, extract(epoch from expires_at), channel from public.serial_holds where user_id = '${uid(1)}'`);
  assert.equal(page, c.page); assert.equal(channel, 'web');
  assert.ok(s.expires_at - s.created >= 1800, 'Stripe takes nothing shorter than 30 minutes');
  assert.ok(Number(ends) > s.expires_at + 600, `the hold ends ${Math.round(Number(ends) - s.expires_at)} s after the page`);
  assert.equal(s.amount_total, 2499); assert.equal(s.form.payment_method_types[0], 'card'); assert.equal(s.client_reference_id, uid(1));
  assert.equal((await shop()).left[F.sku], 332, 'held: one fewer');
  const r = await deliver(pay(c.page));
  assert.deepEqual([r.status, r.serial, r.granted], [200, 1, 4]); assert.equal(await owns(1), withNumber(1));
  assert.equal(await holds(), 0); assert.equal(await left(), 332);
  assert.equal(await one(`select status || ' ' || amount_cents || ' ' || test || ' ' || (settled_at is not null) from public.purchases where stripe_session_id = '${c.page}'`), 'paid 2499 false true');
  await invariant();
  return `page ${PAGE_SECONDS / 60} min, hold ${HOLD_SECONDS / 60} min`;
});

console.log('\none hold a player');
await check('asking again while the page is open gives the same page: the same hold, not extended, no second page, the count unchanged', async () => {
  const made = stripe.made, a = await buy(2), row = await db.q(`select hold, expires_at, tries from public.serial_holds where user_id = '${uid(2)}'`), l = await left();
  for (let i = 0; i < 3; i++) { const b = await buy(2); assert.equal(b.url, a.url); }
  assert.deepEqual(await db.q(`select hold, expires_at, tries from public.serial_holds where user_id = '${uid(2)}'`), row);
  assert.equal(stripe.made, made + 1); assert.equal(await left(), l); assert.equal(await holds(), 1);
});
await check('ten tabs at once, for twenty players: one hold each, and one page each that can be paid', async () => {
  const l = await left(), us = [3, ...Array.from({ length: 19 }, (_, i) => 50 + i)]; let same = 0, told = 0;
  for (const u of us) {
    const r = await Promise.all(Array.from({ length: 10 }, () => buy(u))), open = [...stripe.sessions.values()].filter((s) => s.client_reference_id === uid(u) && s.status === 'open');
    assert.equal(open.length, 1, `${open.length} open pages`);
    assert.ok(r.every((x) => (x.page ? x.page === open[0].id : x.status === 502 || x.code === 'too_many')), JSON.stringify(r.map((x) => x.page ?? x.status)));
    assert.equal(await one(`select page from public.serial_holds where user_id = '${uid(u)}'`), open[0].id);
    same += r.filter((x) => x.page).length; told += r.filter((x) => !x.page).length;
  }
  assert.equal(await left(), l - us.length);
  for (const u of us.slice(1)) assert.equal((await post(u, { sku: F.sku, release: true })).released, true);
  return `${same} got their page, ${told} were told to try again`;
});
await check('not for someone else: a user id in the request is ignored; the hold is the signed-in player\'s', async () => {
  const c = await buy(4, F.sku, { user_id: uid(5), p_user: uid(5), client_reference_id: uid(5) });
  assert.equal(stripe.sessions.get(c.page).client_reference_id, uid(4));
  assert.equal(await num(`select count(*) from public.serial_holds where user_id = '${uid(5)}'`), 0);
});
await check('not by the browser alone: a player\'s or a visitor\'s own token can\'t run any of it, or read, move, extend or drop a hold', async () => {
  const tries = [`select public.take_hold('${uid(6)}', 'hypercar-founder', 'web', 7200)`, `select public.hold_page((select '00000000-0000-0000-0000-000000000001'::uuid), 'cs_x')`, `select public.release_hold(null, 'cs_live_1')`,
    `select public.settle_purchase('${uid(6)}', array['plaque-founder-edition'])`, 'select * from public.serial_holds', `update public.serial_holds set expires_at = now() + interval '1 year'`,
    `update public.serial_holds set user_id = '${uid(6)}'`, 'delete from public.serial_holds', 'select * from public.serial_counters', `update public.serial_counters set next = 1`, 'select * from public.apple_no_number'];
  for (const role of ['authenticated', 'anon']) for (const sql of tries) {
    await assert.rejects(db.q(`begin; set local role ${role}; set local request.jwt.claims = '{"sub":"${uid(6)}"}'; ${sql}; commit`), (e) => e.code === '42501', `${role}: ${sql}`);
    await db.q('rollback');
  }
  return `${tries.length} tries as a player, ${tries.length} as a visitor, all "permission denied"`;
});
await check('no sign-in, no age, no guardian\'s yes: refused before a hold is taken', async () => {
  const before = await holds();
  await db.q(`update public.profiles set is_13_plus = false where id = '${uid(7)}'`);
  assert.equal((await buy(null)).status, 401); assert.equal((await buy(7)).status, 403); assert.equal((await post(8, { sku: F.sku })).status, 400);
  assert.equal(await holds(), before);
});
await check('nobody opens it all day: ten payment pages, then "try again tomorrow"; a day later they may ask again', async () => {
  let n = 0;
  for (; n < 12; n++) { const c = await buy(9); if (!c.page) { assert.equal(c.status, 429); assert.equal(c.code, 'too_many'); break; } assert.deepEqual(await post(9, { sku: F.sku, release: true }, true), { status: 200, released: true }); }
  assert.equal(n, 10);
  await db.q(`update public.serial_holds set tries_from = tries_from - interval '25 hours' where user_id = '${uid(9)}'`);
  assert.ok((await buy(9)).page); await post(9, { sku: F.sku, release: true });
});

console.log('\na hold goes back');
await check('by itself, when its time is up (the database\'s real clock: a two-second hold)', async () => {
  const hold = (u) => db.q(`select public.take_hold('${uid(u)}', 'hypercar-founder:test', 'web', 2)`).then((r) => JSON.parse(r[0][0]));
  await db.q(`update public.serial_counters set cap = next where sku = 'hypercar-founder:test'`);      // the test run, with one left
  assert.ok((await hold(10)).hold); assert.deepEqual(await hold(11), { refused: 'all_held' });
  await new Promise((r) => setTimeout(r, 2100));
  assert.ok((await hold(11)).hold, 'the next player gets it once it has run out'); assert.deepEqual(await hold(10), { refused: 'all_held' });
  await db.q(`update public.serial_counters set cap = 333 where sku = 'hypercar-founder:test'; delete from public.serial_holds where sku = 'hypercar-founder:test'`);
});
await check('when the player comes back from Stripe without paying: the page is closed first, then the number goes back; the closed page can\'t be paid', async () => {
  const l = await left(), c = await buy(12);
  assert.equal(await left(), l - 1);
  assert.deepEqual(await post(12, { sku: F.sku, release: true }, true), { status: 200, released: true });
  assert.equal(await left(), l); assert.equal(stripe.sessions.get(c.page).status, 'expired'); assert.throws(() => pay(c.page), /page closed/);
  const again = await buy(12); assert.ok(again.page && again.page !== c.page); await post(12, { sku: F.sku, release: true });
});
await check('when Stripe says the page expired (checkout.session.expired), at once; an event for another page changes nothing', async () => {
  const l = await left(), c = await buy(13);
  assert.equal((await deliver(event('checkout.session.expired', { id: 'cs_live_unknown', livemode: true }))).released, false); assert.equal(await left(), l - 1);
  stripe.sessions.get(c.page).status = 'expired';
  assert.equal((await deliver(event('checkout.session.expired', { ...stripe.sessions.get(c.page) }))).released, true); assert.equal(await left(), l);
});
await check('not when the page was paid: a player who paid and then taps back keeps the number', async () => {
  const c = await buy(14), e = pay(c.page);
  assert.deepEqual(await post(14, { sku: F.sku, release: true }, true), { status: 200, released: false });
  const again = await buy(14); assert.equal(again.code, 'paid'); assert.match(again.error, /already gone through/);
  const r = await deliver(e); assert.equal(r.serial, await next() - 1); assert.match(await owns(14), new RegExp(`plaque-founder-edition:${r.serial}`));
});
await check('when the page can\'t be opened: Stripe refuses it, Stripe never answers, or the hold can\'t be written; no hold and no open page is left behind', async () => {
  const l = await left(), open = () => [...stripe.sessions.values()].filter((s) => s.client_reference_id === uid(15) && s.status === 'open').length;
  stripe.down = /^POST checkout\/sessions$/; assert.equal((await buy(15)).status, 502); assert.equal(await left(), l);
  stripe.down.hangs = true; assert.equal((await buy(15)).status, 502); assert.equal(await left(), l); stripe.down = null;
  dbDown = /hold_page/; const r = await buy(15); dbDown = null;
  assert.equal(r.status, 502); assert.equal(open(), 0); assert.equal(await left(), l);
  dbDown = /take_hold/; const n = stripe.made; assert.equal((await buy(15)).status, 502); dbDown = null; assert.equal(stripe.made, n, 'no hold, no page');
});

console.log('\ntest purchases');
await check('with Stripe\'s test keys: the whole path runs in a run of its own; no number, the real 333 and their count untouched', async () => {
  const before = [await next(), await left()];
  ENV.STRIPE_SECRET_KEY = 'sk_test_run';
  try {
    const s = await shop(); assert.equal(s.livemode, false); assert.ok(!('left' in s), 'no count in test mode');
    const c = await buy(16), held = await holds('hypercar-founder:test'), r = await deliver(pay(c.page));
    assert.equal(held, 1); assert.deepEqual([r.status, r.serial, r.test], [200, null, true]);
    assert.equal(await owns(16), FULL, 'the car and its look, and no number: the plaque reads TEST');
    assert.equal(await one(`select sku || ' ' || serial from public.serials where user_id = '${uid(16)}'`), 'hypercar-founder:test 1');
    assert.equal((await buy(16)).code, 'owned');
    const back = await deliver(refundOf(c.page)); assert.equal(back.status, 200); assert.equal(await owns(16), '');
  } finally { ENV.STRIPE_SECRET_KEY = 'sk_live_run'; }
  assert.deepEqual([await next(), await left()], before);
});
await check('a test purchase never stands in for a real one: the owner\'s test car doesn\'t stop them buying a real number, or keep it after a refund', async () => {
  ENV.STRIPE_SECRET_KEY = 'sk_test_run'; const t = await buy(17); await deliver(pay(t.page)); ENV.STRIPE_SECRET_KEY = 'sk_live_run';
  const r = await purchase(17); assert.equal(r.serial, await next() - 1); assert.equal(await owns(17), withNumber(r.serial));
  await deliver(refundOf(r.page)); assert.equal(await owns(17), '');
});
await check('the other way round: a player with a real number who makes a test purchase keeps it on the plaque, and still has it when the test is refunded', async () => {
  const r = await purchase(610), mine = withNumber(r.serial); assert.equal(await owns(610), mine);
  ENV.STRIPE_SECRET_KEY = 'sk_test_run';
  try {
    const t = await buy(610), d = await deliver(pay(t.page)); assert.deepEqual([d.status, d.serial, d.test], [200, null, true]);
    assert.equal(await owns(610), mine, 'after the test purchase');
    await deliver(refundOf(t.page)); assert.equal(await owns(610), mine, 'after the test is refunded');
  } finally { ENV.STRIPE_SECRET_KEY = 'sk_live_run'; }
});

console.log('\nrefunds, second payments and late payments');
let spare;
await check('a refund retires the number: the plaque, the paint and the car go, the number is never given again, and the count doesn\'t go back up', async () => {
  const r = await purchase(18), l = await left();
  const back = await deliver(refundOf(r.page)); assert.equal(back.retired, r.serial); assert.equal(await owns(18), ''); assert.equal(await left(), l);
  const again = await purchase(18); assert.equal(again.serial, r.serial + 1); assert.equal(await owns(18), withNumber(r.serial + 1)); spare = r.serial;
  assert.equal(await one(`select retired_at is not null from public.serials where sku = 'hypercar-founder' and serial = ${r.serial}`), 't');
});
await check('a second purchase: refused at the checkout; and a second payment that slips through is refused, refunded in full, and never numbered', async () => {
  const c = await buy(18); assert.equal(c.status, 409); assert.equal(c.code, 'owned');
  const n = await next(), mine = await owns(18), l = await left();
  const s = { id: 'cs_live_side', object: 'checkout.session', status: 'complete', payment_status: 'paid', livemode: true, created: stripe.now(), client_reference_id: uid(18), metadata: { sku: F.sku }, payment_intent: 'pi_side', amount_total: 2499, currency: 'usd' };
  stripe.sessions.set(s.id, s);
  const e = event('checkout.session.completed', s), r = await deliver(e), retry = await deliver(e);
  assert.match(r.refused, /already holds/); assert.ok(r.refunded && retry.refused); assert.equal(stripe.refunds.filter((x) => x.payment_intent === 'pi_side').length, 1);
  assert.deepEqual([await next(), await owns(18), await left()], [n, mine, l]);
  assert.equal(await one(`select status || ' ' || refused_why from public.purchases where stripe_session_id = 'cs_live_side'`), 'refused duplicate');
  await deliver(refundOf('cs_live_side')); assert.equal(await owns(18), mine, 'the refund of the second one leaves the first alone');
});
await check('an account deleted while its payment page was open: its hold goes with it, and the payment is refunded in full, with nothing given and nothing left to retry', async () => {
  const l = await left(), n = await next(), c = await buy(611); assert.equal(await left(), l - 1);
  await db.q(`delete from auth.users where id = '${uid(611)}'`); assert.equal(await left(), l);
  const e = pay(c.page), r = await deliver(e), retry = await deliver(e);
  assert.deepEqual([r.status, r.refunded, retry.status], [200, true, 200]); assert.match(r.refused, /account/); assert.equal(stripe.refunds.filter((x) => x.payment_intent === 'pi_' + c.page).length, 1);
  assert.equal((await deliver(refundOf(c.page))).status, 200); assert.deepEqual([await left(), await next()], [l, n]);
});
await check('a payment that arrives after its hold ran out: numbered if a number is free', async () => {
  const c = await buy(19), e = pay(c.page);
  await db.q(`update public.serial_holds set expires_at = now() - interval '1 second' where user_id = '${uid(19)}'`);
  const r = await deliver(e); assert.equal(r.serial, await next() - 1); await invariant();
});

console.log('\nthe regular car');
await check('no number, no hold, no limit: $9.99, the car alone; twice is refused at the checkout, and a second payment is refunded', async () => {
  const h = await holds(), n = await next(), c = await buy(20, R.sku), late = await buy(20, R.sku), s = stripe.sessions.get(c.page);
  assert.equal(s.amount_total, 999); assert.equal(s.form.expires_at, undefined); assert.equal(await holds(), h);
  const r = await deliver(pay(c.page)); assert.deepEqual([r.granted, 'serial' in r], [1, false]); assert.equal(await owns(20), 'car-oc-hyper'); assert.equal(await next(), n);
  assert.equal((await buy(20, R.sku)).status, 409);
  const r2 = await deliver(pay(late.page)); assert.match(r2.refused, /already has the OC Hypercar/); assert.ok(r2.refunded); assert.equal(await owns(20), 'car-oc-hyper');
  assert.equal(await one(`select status || ' ' || refused_why from public.purchases where stripe_session_id = '${late.page}'`), 'refused owned');
  await deliver(refundOf(late.page)); assert.equal(await owns(20), 'car-oc-hyper', 'its refund doesn\'t take the first one\'s car');
});
await check('someone with the regular car can still buy a Founder Edition; refunding that leaves the regular car, without a number', async () => {
  const r = await purchase(20); assert.equal(await owns(20), withNumber(r.serial));
  assert.equal((await buy(20, R.sku)).status, 409, 'and a Founder Edition owner is never sold the regular one');
  await deliver(refundOf(r.page)); assert.equal(await owns(20), 'car-oc-hyper');
});
await check('a regular checkout left open, paid after buying a Founder Edition, is refunded; the Founder Edition keeps its number', async () => {
  const old = await buy(21, R.sku), r = await purchase(21), late = await deliver(pay(old.page));
  assert.ok(late.refunded); assert.equal(await owns(21), withNumber(r.serial)); await deliver(refundOf(old.page)); assert.equal(await owns(21), withNumber(r.serial));
});

console.log('\nUltra graphics: sold by itself, and included in the Founder Edition');
const ULTRA = 'ultra-graphics', G = 'graphics-ultra', U = skuById(ULTRA);
await check('by itself: $9.99, one payment, no number and no hold; refused a second time at the checkout; refunded, gone; bought again, back', async () => {
  const h = await holds(), n = await next(), c = await buy(1700, ULTRA), s = stripe.sessions.get(c.page); assert.equal(s.amount_total, 999); assert.equal(U.mode, 'payment'); assert.equal(await holds(), h);
  const r = await deliver(pay(c.page)); assert.deepEqual([r.status, r.granted, 'serial' in r], [200, 1, false]); assert.equal(await owns(1700), G); assert.equal(await next(), n); assert.equal((await buy(1700, ULTRA)).status, 409);
  assert.equal(await one(`select settled_at is not null from public.purchases where stripe_session_id = '${c.page}'`), 't', 'the page waiting for it is told');
  await deliver(refundOf(c.page)); assert.equal(await owns(1700), ''); const again = await purchase(1700, ULTRA); assert.equal(await owns(1700), G); await deliver(refundOf(again.page)); assert.equal(await owns(1700), '');
});
await check('every order of the two purchases and their refunds: Ultra is there while either of the two is still paid for, and gone with the last; the car and its number follow the Founder Edition alone', async () => {
  let u = 1710; const seen = [];
  for (const first of ['ultra', 'founder']) for (const back of [['ultra', 'founder'], ['founder', 'ultra']]) {
    const me = u++, page = {}; let number;
    // (a founder can't buy the add-on at the checkout: a page opened before they were one is the only way to pay for both)
    if (first === 'ultra') { page.ultra = (await purchase(me, ULTRA)).page; assert.equal(await owns(me), G); const f = await purchase(me); page.founder = f.page; number = f.serial; assert.equal(stripe.sessions.get(f.page).amount_total, 2499, 'the price stays'); }
    else {
      const open = await buy(me, ULTRA), f = await purchase(me); page.founder = f.page; number = f.serial; assert.equal((await buy(me, ULTRA)).status, 409); const late = await deliver(pay(open.page)); page.ultra = open.page;
      assert.match(late.refused, /already has Ultra graphics/); assert.ok(late.refunded); assert.equal(stripe.refunds.filter((x) => x.payment_intent === 'pi_' + open.page).length, 1);
      assert.equal(await one(`select status || ' ' || refused_why from public.purchases where stripe_session_id = '${open.page}'`), 'refused owned');
    }
    const all = withNumber(number); assert.deepEqual((await owns(me)).split(' ').map((x) => x.split(':')[0]).join(' '), FULL); if (first === 'founder') assert.equal(await owns(me), all);
    for (const [i, what] of back.entries()) {
      await deliver(refundOf(page[what])); await deliver(refundOf(page[what]));           // (and Stripe says it twice)
      const now = (await owns(me)).split(' ').map((x) => x.split(':')[0]).join(' '), founder = !(back.slice(0, i + 1).includes('founder')), alone = first === 'ultra' && !back.slice(0, i + 1).includes('ultra');
      assert.equal(now, founder ? FULL : alone ? G : '', `${first} first, refunded ${back.slice(0, i + 1).join(' then ')}`);
    }
    seen.push(`${first} first, ${back.join(' then ')} back`);
  }
  return seen.join('; ');
});
await check('a founder from before the add-on: the migration gives them Ultra, once, however often it runs; not to a refunded one, nor over an Ultra they bought by themselves', async () => {
  const [a, b, c] = [1730, 1731, 1732], pa = await purchase(a), pb = await purchase(b); await purchase(c, ULTRA); const pc = await purchase(c);
  await db.q(`delete from public.entitlements where entitlement = '${G}' and user_id in ('${uid(a)}', '${uid(b)}')`); await deliver(refundOf(pb.page));
  await db.q(`update public.entitlements set sku = '${ULTRA}', serial = null where entitlement = '${G}' and user_id = '${uid(c)}'`);
  const sql = readFileSync(join(fnDir, '..', 'migrations', '0009_ultra_graphics.sql'), 'utf8'); for (let i = 0; i < 2; i++) await db.q(sql);
  assert.equal(await owns(a), withNumber(pa.serial)); assert.equal(await owns(b), ''); assert.equal(await one(`select sku from public.entitlements where entitlement = '${G}' and user_id = '${uid(c)}'`), ULTRA);
  await deliver(refundOf(pa.page)); assert.equal(await owns(a), '', 'and a refund takes it back'); await deliver(refundOf(pc.page)); assert.equal(await owns(c), G);
});
await check('with test keys a test Ultra never stands in for a real one, and its refund never takes a real one', async () => {
  await purchase(1740, ULTRA); const mine = await owns(1740); ENV.STRIPE_SECRET_KEY = 'sk_test_run';
  try { const t = await buy(1740, ULTRA); assert.equal(t.status, 409); const f = await buy(1740); await deliver(pay(f.page)); await deliver(refundOf(f.page)); assert.equal(await owns(1740), mine); } finally { ENV.STRIPE_SECRET_KEY = 'sk_live_run'; }
});

console.log('\nin the app: Apple');
let apples = 5000;
const receipt = (more = {}) => ({ id: String(++apples), originalId: String(apples), product: 'hypercar_founder', purchaseAt: Date.now(), revoked: false, car: { cents: 2499, currency: 'usd', test: false }, ...more });
await check('the app asks for a hold before Apple\'s sheet: no Stripe page, and only for the numbered car; cancelling gives it back', async () => {
  const made = stripe.made, r = await buy(22, F.sku, { pay: 'apple' });
  assert.deepEqual([r.status, r.held, 'url' in r, Object.keys(r).filter((k) => /hold/.test(k)).length], [200, true, false, 0]); assert.ok(Date.parse(r.until) > Date.now() + 40 * 60e3);
  assert.equal(stripe.made, made); assert.equal(await holds('hypercar-founder:test'), 1, 'Apple\'s sandbox counts in the test run'); assert.equal((await buy(22, R.sku, { pay: 'apple' })).status, 400);
  assert.deepEqual(await post(22, { sku: F.sku, release: true, pay: 'apple' }, true), { status: 200, released: true }); assert.equal(await holds('hypercar-founder:test'), 0);
});
await check('Apple\'s receipt becomes a number, once: the app\'s delivery, Apple\'s notification and a restore all get the same one', async () => {
  const tx = receipt(), all = await Promise.all([grantApple(uid(23), tx), grantApple(uid(23), tx), grantApple(uid(23), tx)]), n = await next() - 1;
  for (const r of [...all, await grantApple(uid(23), tx)]) assert.deepEqual(r, { car: { edition: 'founder', number: n, of: 333, test: false } });
  assert.equal(await owns(23), withNumber(n)); assert.equal(await num(`select count(*) from public.serials where user_id = '${uid(23)}'`), 1);
  await assert.rejects(grantApple(uid(24), tx), /another account/); assert.equal(await owns(24), '');
});
await check('through the app\'s own endpoint, a receipt Apple didn\'t sign is refused, and a sandbox one carries no number', async () => {
  const req = (user, s) => handleUltra(new Request('https://db.invalid/functions/v1/ultra-wallet', { method: 'POST', headers: { Authorization: `Bearer at-${uid(user)}` }, body: JSON.stringify({ op: 'apple', signedTransactionInfo: s }) }),
    async (signed) => { if (signed !== 'good') throw new Error('bad signature'); return receipt({ car: { cents: 2499, currency: 'usd', test: true } }); });
  assert.equal((await req(25, 'forged')).status, 403); assert.equal(await owns(25), '');
  const r = await (await req(25, 'good')).json(); assert.deepEqual(r, { car: { edition: 'founder', number: null, of: 333, test: true } }); assert.equal(await owns(25), FULL);
});
await check('a refund by Apple retires the number and takes everything back; one that arrives first leaves nothing granted', async () => {
  const tx = receipt(), r = await grantApple(uid(26), tx), l = await left();
  assert.equal((await grantApple(uid(26), { ...tx, revoked: true })).car.why, 'refunded'); assert.equal(await owns(26), ''); assert.equal(await left(), l);
  assert.equal(await one(`select retired_at is not null from public.serials where sku = 'hypercar-founder' and serial = ${r.car.number}`), 't');
  const early = receipt(), n = await next(); await grantApple(uid(27), { ...early, revoked: true });
  assert.equal((await grantApple(uid(27), early)).car.why, 'refunded'); assert.equal(await owns(27), ''); assert.equal(await next(), n);
});
await check('a sandbox purchase by a player with a real number leaves it alone, with a test number to give and with none left; so does its refund', async () => {
  const mine = await owns(610), test = { car: { cents: 2499, currency: 'usd', test: true } }; assert.match(mine, /plaque-founder-edition:\d+/);
  for (const none of [false, true]) {
    if (none) await db.q(`update public.serial_counters set cap = next - 1 where sku = 'hypercar-founder:test'`);
    const tx = receipt(test), { car } = await grantApple(uid(610), tx); assert.deepEqual([car.edition, car.number, car.test], [none ? 'standard' : 'founder', null, true]);
    assert.equal(await owns(610), mine, `after the sandbox purchase${none ? ', none left' : ''}`);
    await grantApple(uid(610), { ...tx, revoked: true }); assert.equal(await owns(610), mine, `after its refund${none ? ', none left' : ''}`);
  }
  await db.q(`update public.serial_counters set cap = 333 where sku = 'hypercar-founder:test'`);
});
await check('a second one paid through Apple by a player who has a number: nothing new, their number told, listed for the owner', async () => {
  const mine = await owns(23), tx = receipt(), r = await grantApple(uid(23), tx);
  assert.equal(r.car.why, 'duplicate'); assert.equal(`plaque-founder-edition:${r.car.number}`, mine.split(' ')[3]); assert.deepEqual(await grantApple(uid(23), tx), r); assert.equal(await owns(23), mine);
  assert.equal(await one(`select what_happened from public.apple_no_number where apple_transaction_id = '${tx.id}'`), 'already had a number: given nothing new');
});

console.log('\nthree hundred and thirty-three');
await check('sold to player after player, eight at a time: every number from 1 up, once each, nobody twice; the count goes down with them', async () => {
  let u = 1000; const seen = [];
  while (await next() + await holds() < 333) {
    const room = 333 - await next() - await holds(), batch = Array.from({ length: Math.min(8, room) }, () => u++);
    for (const r of await Promise.all(batch.map((x) => purchase(x)))) { assert.equal(r.status, 200, JSON.stringify(r)); seen.push(r.serial); }
    await invariant();
  }
  assert.equal(new Set(seen).size, seen.length); assert.equal(await next() + await holds(), 333);
  return `${seen.length} sold here; numbers given out ${await next() - 1}, held ${await holds()}, left ${await left()}`;
});
await check('one left, and the players still paying pay: whoever holds a number gets one', async () => {
  // players 2, 3 and 4 have had a page open since the start of this test
  for (const u of [2, 3, 4]) { const page = await one(`select page from public.serial_holds where user_id = '${uid(u)}' and sku = '${F.sku}'`), r = await deliver(pay(page)); assert.equal(typeof r.serial, 'number'); await invariant(); }
  assert.equal(await next(), 333); assert.equal(await left(), 1); assert.equal((await shop()).left[F.sku], 1);
});
let last;
await check('fifty at once for the last one, on fifty connections let go together: exactly one hold', async () => {
  const r = await race(Array.from({ length: 50 }, (_, i) => `public.take_hold('${uid(400 + i)}', 'hypercar-founder', 'web', 2700)`)), won = r.filter((x) => x.hold);
  assert.equal(won.length, 1); assert.equal(r.filter((x) => x.refused === 'all_held').length, 49); assert.equal(await holds(), 1); assert.equal(await left(), 0); await invariant();
  await db.q(`select public.release_hold('${won[0].hold}')`);
  return '50 backends, 1 hold, 49 "all held"';
});
await check('the same fifty through the checkout, at once: one payment page is opened at Stripe, 49 are told the last one is being paid for, not that all 333 are taken', async () => {
  const made = stripe.made, r = await Promise.all(Array.from({ length: 50 }, (_, i) => buy(500 + i))), won = r.filter((x) => x.page);
  assert.equal(won.length, 1); assert.equal(stripe.made, made + 1);
  for (const x of r) if (!x.page) { assert.deepEqual([x.status, x.code], [409, 'all_held']); assert.match(x.error, /being paid for right now\. Nothing was charged\./); }
  const s = await shop(); assert.deepEqual([s.left[F.sku], s.sold_out[F.sku]], [0, false]); last = won[0].page;
});
await check('while the last one is held it is nobody else\'s; paid, with Stripe\'s word later than the hold, it is still the payer\'s: they get 333, the next player is told all 333 are taken, and nobody is refunded', async () => {
  const first = stripe.sessions.get(last).client_reference_id, e = pay(last);
  assert.equal((await buy(600)).code, 'all_held'); const back = stripe.refunds.length;
  await db.q(`update public.serial_holds set expires_at = now() - interval '1 second' where user_id = '${first}'`);
  assert.equal(await left(), 0, 'its page may have been paid, so the number stays kept');
  const c = await buy(601); assert.deepEqual([c.status, c.code, c.error], [409, 'sold_out', 'All 333 are taken. Nothing was charged.']);
  assert.equal(await one(`select serial from public.entitlements where user_id = '${first}' and entitlement = 'plaque-founder-edition' and revoked_at is null`), '333', 'given when Stripe was asked');
  const r = await deliver(e); assert.equal(r.serial, 333, 'and Stripe\'s own word, late, changes nothing'); assert.equal(stripe.refunds.length, back); await invariant();
});
await check('333 issued to 333 purchases, numbered 1 to 333; the 334th is refused everywhere: at the checkout, in the app, and if it pays', async () => {
  const [[n, lo, hi, players]] = await db.q(`select count(*), min(serial), max(serial), count(distinct purchase_id) from public.serials where sku = 'hypercar-founder'`);
  assert.deepEqual([n, lo, hi, players], ['333', '1', '333', '333']); assert.equal(await next(), 334); assert.equal(await left(), 0);
  const made = stripe.made; assert.equal((await buy(602)).code, 'sold_out'); assert.equal(stripe.made, made);
  const s = { id: 'cs_live_past333', object: 'checkout.session', status: 'complete', payment_status: 'paid', livemode: true, created: stripe.now(), client_reference_id: uid(602), metadata: { sku: F.sku }, payment_intent: 'pi_past333', amount_total: 2499, currency: 'usd' };
  stripe.sessions.set(s.id, s); const r = await deliver(event('checkout.session.completed', s)); assert.ok(r.refused && r.refunded, JSON.stringify(r)); assert.equal(await owns(602), '');
  await assert.rejects(db.q(`insert into public.serials (sku, serial) values ('hypercar-founder', 334)`), (e) => e.code === '23514');
  assert.equal((await buy(603, R.sku)).status, 200, 'the regular car is still on sale');
});
await check('a refund now: the number is retired, the count stays 0 and nobody gets it', async () => {
  const [[user, page]] = await db.q(`select p.user_id, p.stripe_session_id from public.serials s join public.purchases p on p.id = s.purchase_id where s.sku = 'hypercar-founder' and s.serial = 333`);
  await deliver(refundOf(page)); assert.equal(await num(`select count(*) from public.entitlements where user_id = '${user}' and revoked_at is null`), 0);
  assert.equal(await left(), 0); assert.equal((await buy(604)).code, 'sold_out'); assert.equal(await next(), 334);
});
await check('Apple\'s payment with no number left: the regular car at once, no plaque, no paint, no number; listed for the owner; Apple\'s refund takes back just that', async () => {
  const tx = receipt(), r = await grantApple(uid(605), tx);
  assert.deepEqual(r, { car: { edition: 'standard', number: null, of: 333, why: 'none_left', test: false } }); assert.deepEqual(await grantApple(uid(605), tx), r, 'the same answer every time');
  assert.equal(await owns(605), 'car-oc-hyper');
  const row = () => one(`select what_happened || ' / ' || amount_cents || ' / ' || refunded_by_apple from public.apple_no_number where apple_transaction_id = '${tx.id}'`);
  assert.equal(await row(), 'no number was left: given the regular OC Hypercar / 2499 / false');
  assert.equal(await one(`select sku || ' for ' || asked_sku from public.purchases where apple_transaction_id = '${tx.id}'`), 'hypercar-regular for hypercar-founder');
  await grantApple(uid(605), { ...tx, revoked: true }); assert.equal(await owns(605), ''); assert.equal(await row(), 'no number was left: given the regular OC Hypercar / 2499 / true');
  // someone who had the regular car already keeps it, whatever Apple does
  const old = receipt(); await grantApple(uid(20), old); assert.equal(await owns(20), 'car-oc-hyper'); await grantApple(uid(20), { ...old, revoked: true }); assert.equal(await owns(20), 'car-oc-hyper');
});
await check('fifty late payments at once for one number (the test run, one left, no holds): exactly one is numbered, 49 are refused', async () => {
  await db.q(`update public.serial_counters set cap = next where sku = 'hypercar-founder:test';
    insert into public.purchases (user_id, sku, stripe_session_id, amount_cents, test) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'hypercar-founder', 'cs_test_late_' || n, 2499, true from generate_series(700, 749) n`);
  const ids = (await db.q(`select id from public.purchases where stripe_session_id like 'cs_test_late_%'`)).map((r) => r[0]);
  const r = await race(ids.map((id) => `public.settle_purchase('${id}', array[${F.grants.map(lit).join(', ')}])`));
  assert.equal(r.filter((x) => x.status === 'paid').length, 1); assert.equal(r.filter((x) => x.why === 'none_left').length, 49);
  assert.equal(await num(`select count(*) from public.entitlements where user_id::text like '%-0000000007__' and revoked_at is null`), 4);
  await db.q(`update public.serial_counters set cap = 333 where sku = 'hypercar-founder:test'`);
});

console.log('\neverybody at once');
await check('60 players for 25 numbers, taking, dropping, paying in time, paying late and getting refunds, on 60 connections: never more than 25, no number twice, no gap, no deadlock', async () => {
  const run = 'hypercar-founder:test', start = await next(run); let rnd = 7; const r = () => (rnd = (rnd * 1103515245 + 12345) % 2147483648) / 2147483648;
  await db.q(`update public.serial_counters set cap = ${start + 24} where sku = '${run}'`);
  let over = 0, bad = 0, samples = 0, stop = false;
  const watch = (async () => { while (!stop) { const [[n, h, c]] = await db.q(`select next - 1, ${LIVE}, cap from public.serial_counters c where sku = '${run}'`); samples++; if (Number(n) + Number(h) > Number(c)) over++; } })();
  const conns = await Promise.all(Array.from({ length: 60 }, () => pg.connect())), codes = {};
  await Promise.all(conns.map(async (c, i) => {
    const me = uid(800 + i), go = async (sql) => { try { return (await c.q(`begin; set local role service_role; ${sql}; commit`))[0]?.[0]; } catch (e) { bad++; codes[e.code] = (codes[e.code] ?? 0) + 1; await c.q('rollback'); return null; } };
    for (let k = 0; k < 6; k++) {
      const h = JSON.parse(await go(`select public.take_hold('${me}', '${run}', 'web', ${r() < 0.3 ? 1 : 60})`) ?? '{}');
      if (h.hold && r() < 0.3) { await go(`select public.release_hold('${h.hold}')`); continue; }
      if (r() < 0.2) await new Promise((x) => setTimeout(x, 60));
      if (!h.hold && r() < 0.6) continue;                                    // (the rest pay without a hold: late)
      const id = await go(`insert into public.purchases (user_id, sku, stripe_session_id, amount_cents, test) values ('${me}', 'hypercar-founder', 'cs_test_crowd_${i}_${k}', 2499, true) returning id`);
      const s = JSON.parse(await go(`select public.settle_purchase('${id}', array['car-oc-hyper', 'plaque-founder-edition'])`) ?? '{}');
      if (h.hold && s.status !== 'paid' && s.why === 'none_left') bad += 1000;   // a live hold is a number kept: refusing it would be the bug (a 1 s hold may have run out)
      if (s.status === 'paid' && r() < 0.25) await go(`update public.purchases set status = 'refunded', refunded_at = now() where id = '${id}'`);
    }
    c.close();
  }));
  stop = true; await watch;
  const [[n, distinct, lo, hi, cap]] = await db.q(`select count(*), count(distinct serial), min(serial), max(serial), (select cap from public.serial_counters where sku = '${run}') from public.serials where sku = '${run}' and serial >= ${start}`);
  assert.equal(over, 0, 'given out plus held passed the run'); assert.equal(bad % 1000, 0, `errors ${JSON.stringify(codes)}`);
  assert.equal(n, distinct); assert.equal(Number(hi) - Number(lo) + 1, Number(n), 'a gap'); assert.ok(Number(hi) <= Number(cap));
  const twice = await num(`select count(*) from (select user_id from public.serials where sku = '${run}' and retired_at is null group by user_id having count(*) > 1) t`); assert.equal(twice, 0);
  return `${n} numbers, ${start} to ${hi} of ${cap}; ${samples} looks while they ran, never over`;
});

console.log('\nthe count');
await check('it is one number and nothing else: the checkout\'s answer, and what a visitor\'s own call gets; it can\'t write; it never went below 0', async () => {
  const s = await shop(); assert.deepEqual(Object.keys(s), ['livemode', 'on_sale', 'left', 'sold_out']); assert.deepEqual([s.left, s.sold_out], [{ [F.sku]: 0 }, { [F.sku]: true }]);
  for (const role of ['anon', 'authenticated']) { const r = await db.q(`begin; set local role ${role}; select * from public.founder_left(); commit`); assert.deepEqual(r, [['0']]); }
  assert.equal(await one(`select provolatile::text || ' ' || pronargs from pg_proc where proname = 'founder_left'`), 's 0', 'stable: it reads, and takes no argument');
  assert.ok(Math.min(...lows) >= 0);
  dbDown = /founder_count/; const quietly = await shop(); dbDown = null; assert.ok(!('left' in quietly) && quietly.livemode, 'the database silent: no count, never a guess');
  return `${lows.length} readings, from ${Math.max(...lows)} down to ${Math.min(...lows)}`;
});
await check('nobody but the owner can read who: a visitor and another player see no holds, no numbers and no purchases', async () => {
  for (const t of ['serial_holds', 'serial_counters', 'serials', 'purchases', 'entitlements']) { await assert.rejects(db.q(`begin; set local role anon; select * from public.${t}; commit`), (e) => e.code === '42501'); await db.q('rollback'); }
  const seen = async (t) => (await db.q(`begin; set local role authenticated; set local request.jwt.claims = '{"sub":"${uid(999)}"}'; select count(*) from public.${t}; commit`))[0][0];
  for (const t of ['serials', 'purchases', 'entitlements']) assert.equal(await seen(t), '0', t);
});
await check('Stripe\'s signature is still the only way in', async () => {
  const r = await webhookFn(new Request('https://db.invalid/', { method: 'POST', body: '{}', headers: { 'Stripe-Signature': 't=1,v1=00' } })); assert.equal(r.status, 400);
  assert.equal((await verifyStripeSignature('{}', null, SECRET)).ok, false);
});

// ------------------------------------------------------------------------------------------- the review's attacks
// Each of these worked on the version a review tried on 2026-12-22 (commit 77ebb5696), and fails there. The run starts again
// from nothing for each.
console.log('\nattacks that used to work');
const fresh = () => db.q(`delete from public.serial_holds; delete from public.entitlements; delete from public.serials; delete from public.purchases; update public.serial_counters set next = 1, cap = 333`);
const oneLeft = () => db.q(`update public.serial_counters set next = 333 where sku = '${F.sku}'`);
const lapse = (u) => db.q(`update public.serial_holds set expires_at = clock_timestamp() - interval '1 second' where ${u ? `user_id = '${uid(u)}'` : 'true'}`);
const attack = (name, fn) => check(name, async () => { await fresh(); try { return await fn(); } finally { stripe.down = null; dbDown = null; ENV.STRIPE_SECRET_KEY = 'sk_live_run'; } });
/** a page left open to its end without paying, and Stripe's word that it expired */
async function sitThrough(u) {
  const c = await buy(u); if (!c.page) return c;
  await db.q(`update public.serial_holds set ${(await one(`select count(*) from information_schema.columns where table_name = 'serial_holds' and column_name = 'opened_at'`)) === '1' ? `opened_at = opened_at - interval '31 minutes', ` : ''}taken_at = taken_at - interval '31 minutes' where user_id = '${uid(u)}'`);
  Object.assign(stripe.sessions.get(c.page), { status: 'expired', url: null });
  await deliver(event('checkout.session.expired', { ...stripe.sessions.get(c.page) })); return c;
}
await attack('333 free accounts hold every number and pay for none: the store never says they are taken, says to try again, and the owner can see it; a number that goes back can be bought', async () => {
  for (let i = 0; i < 333; i += 37) for (const r of await Promise.all(Array.from({ length: 37 }, (_, k) => buy(100 + i + k)))) assert.ok(r.page);
  const s = await shop(), r = await buy(1); assert.deepEqual([s.left[F.sku], s.sold_out?.[F.sku]], [0, false]);
  assert.deepEqual([r.status, r.code], [409, 'all_held']); assert.ok(!/taken/.test(r.error) && /try again/.test(r.error), r.error);
  assert.deepEqual((await db.q('select given_out, held, left_now, paid_24h, look from public.founder_watch'))[0], ['0', '333', '0', '0', 't']);
  await post(150, { sku: F.sku, release: true }); assert.equal((await purchase(1)).serial, 1);
});
await attack('one account can sit on a number for three unpaid pages a day, not ten; backing out at once ten times is still fine, and tomorrow it may ask again', async () => {
  let n = 0; while (n < 12 && (await sitThrough(1)).page) n++;
  assert.equal(n, 3); const r = await buy(1); assert.deepEqual([r.status, r.code], [429, 'too_many']); assert.match(r.error, /left unpaid too often today/);
  await db.q(`update public.serial_holds set tries_from = tries_from - interval '25 hours'`); assert.ok((await buy(1)).page);
  // (an attacker who gives the page back a minute before its end is counted the same)
  for (n = 0; n < 12; n++) { const c = await buy(2); if (!c.page) break; await db.q(`update public.serial_holds set opened_at = opened_at - interval '30 minutes' where user_id = '${uid(2)}'`); await post(2, { sku: F.sku, release: true }); }
  assert.equal(n, 3);
  for (n = 0; n < 10; n++) { assert.ok((await buy(3)).page, `the ${n + 1}th`); await post(3, { sku: F.sku, release: true }); }
  return '3 pages of 31 minutes';
});
await attack('Stripe is down for fifteen taps: none of them counts, and the next one after it is back opens the checkout', async () => {
  stripe.down = /^POST checkout\/sessions$/; for (let i = 0; i < 15; i++) { const r = await buy(1); assert.equal(r.status, 502, `tap ${i + 1}: ${r.status} ${r.code}`); }
  stripe.down = null; dbDown = /hold_page/; for (let i = 0; i < 12; i++) assert.equal((await buy(1)).status, 502); dbDown = null;
  assert.equal(await left(), 333); const c = await buy(1); assert.ok(c.page, c.error); assert.equal((await deliver(pay(c.page))).serial, 1);
});
await attack('the last one is paid for and Stripe\'s word is lost: the number is never sold to somebody else; opening the store settles it, or it waits while Stripe doesn\'t answer', async () => {
  await oneLeft(); const c = await buy(1), e = pay(c.page); await lapse();
  assert.equal(await left(), 0); stripe.down = /./; const r = await buy(2); assert.equal(r.code, 'all_held'); assert.equal((await shop()).left[F.sku], 0); assert.equal(await owns(1), ''); stripe.down = null;
  const asked = calls.length; assert.equal((await shop()).left[F.sku], 0); assert.ok(!calls.slice(asked).some((x) => /stripe/.test(x)), 'asked again within the minute');
  await db.q(`update public.serial_holds set asked_at = asked_at - interval '2 minutes'`);
  const s = await shop(); assert.deepEqual([s.left[F.sku], s.sold_out[F.sku]], [0, true]); assert.equal(await owns(1), withNumber(333));
  assert.equal((await buy(2)).code, 'sold_out'); assert.equal((await deliver(e)).serial, 333); assert.equal(await owns(1), withNumber(333));
});
await attack('...and one whose page closed unpaid without a word goes back the moment somebody asks: ten players at once, one gets it', async () => {
  await oneLeft(); const c = await buy(1); Object.assign(stripe.sessions.get(c.page), { status: 'expired', url: null }); await lapse();
  const r = await Promise.all(Array.from({ length: 10 }, (_, i) => buy(10 + i))), won = r.filter((x) => x.page);
  assert.ok(won.length <= 1); const next1 = won[0] ?? await buy(30); assert.ok(next1.page); assert.equal((await deliver(pay(next1.page))).serial, 333); await invariant();
});
await attack('the webhook is down all day and 340 players try to buy: 333 can pay and all of them get a number, seven are told the truth and never pay', async () => {
  const paid = []; let told = 0; await db.q('select 1');
  for (let b = 0; b < 340; b += 34) { for (const x of await Promise.all(Array.from({ length: 34 }, (_, k) => buy(1600 + b + k)))) if (x.page) paid.push(pay(x.page)); else { assert.ok(['all_held', 'sold_out'].includes(x.code), JSON.stringify(x)); told++; } await lapse(); await invariant(); }
  assert.deepEqual([paid.length, told], [333, 7]); const back = stripe.refunds.length, res = []; for (const e of paid.reverse()) res.push(await deliver(e));
  assert.equal(new Set(res.map((x) => x.serial)).size, 333); assert.equal(stripe.refunds.length, back); await invariant();
});
await attack('a card dispute the player wins takes back that purchase and its number, and nothing else; an open one, or one the owner wins, changes nothing', async () => {
  const reg = await purchase(1, R.sku), p = await purchase(1), pi = stripe.sessions.get(p.page).payment_intent, dispute = (type, status) => deliver(event(type, { id: 'dp_1', object: 'dispute', status, charge: 'ch_1', payment_intent: pi }, true));
  await dispute('charge.dispute.created', 'needs_response'); await dispute('charge.dispute.funds_withdrawn', 'under_review'); await dispute('charge.dispute.closed', 'won'); await dispute('charge.dispute.closed', 'warning_closed');
  assert.equal(await owns(1), withNumber(1));
  for (let i = 0; i < 2; i++) { const r = await dispute('charge.dispute.closed', 'lost'); assert.deepEqual([r.status, r.retired], [200, 1]); assert.equal(await owns(1), 'car-oc-hyper', 'the regular car was paid for by itself'); }
  assert.equal((await purchase(2)).serial, 2, 'its number is never sold again'); assert.ok((await buy(1)).page, 'and nobody is locked out'); assert.ok(reg.page);
});
await attack('the regular car is refunded while the Founder Edition is being paid for, in every gap there is: the founder keeps the car', async () => {
  const real = globalThis.fetch; let gaps = 0;
  for (let gap = 1; gap <= 8; gap++) {
    const u = 40 + gap, a = await purchase(u, R.sku), c = await buy(u), e = pay(c.page); let n = 0, done = false, inside = false;
    globalThis.fetch = async (i, init) => { if (!inside && !done && ++n === gap) { done = true; inside = true; await deliver(e); inside = false; } const r = await real(i, init); if (!inside && !done && ++n === gap) { done = true; inside = true; await deliver(e); inside = false; } return r; };
    try { await deliver(refundOf(a.page)); } finally { globalThis.fetch = real; }
    if (done) gaps++; else await deliver(e);
    assert.match(await owns(u), /^car-oc-hyper:(\d+) graphics-ultra:\1 paint-oc-founder-silver:\1 plaque-founder-edition:\1$/, `gap ${gap}`);
  }
  for (let u = 60; u < 90; u++) { const a = await purchase(u, R.sku), c = await buy(u), e = pay(c.page); await Promise.all([deliver(refundOf(a.page)), deliver(e)]); assert.match(await owns(u), /^car-oc-hyper:(\d+) graphics-ultra:\1 paint-oc-founder-silver:\1 plaque-founder-edition:\1$/, `side by side, player ${u}`); }
  return `${gaps} gaps, then 30 side by side`;
});
await attack('an item gone missing from a purchase that is still paid for comes back when Stripe says it again; from a refunded one it never does', async () => {
  const c = await buy(1), e = pay(c.page); await deliver(e); await db.q(`update public.entitlements set revoked_at = now() where entitlement = 'car-oc-hyper'; delete from public.entitlements where entitlement = 'paint-oc-founder-silver'`);
  await deliver(e); assert.equal(await owns(1), withNumber(1)); await deliver(refundOf(c.page)); await deliver(e); assert.equal(await owns(1), '');
});
await attack('Apple takes a payment after the account was deleted: received once and for all, listed for the owner without who, and its refund too', async () => {
  await db.q(`insert into auth.users (id, email) values ('${uid(9001)}', 'gone@example.com') on conflict do nothing`); await db.q(`delete from auth.users where id = '${uid(9001)}'`);
  const tx = receipt(), n = await next(), told = async (t) => (await notify(new Request('https://db.invalid/', { method: 'POST', body: JSON.stringify({ signedPayload: 'x' }) }), async () => ({ accountId: uid(9001), tx: t }))).status;
  for (let i = 0; i < 2; i++) assert.equal(await told(tx), 204);
  const row = () => db.q(`select player, amount_cents, what_happened, refunded_by_apple from public.apple_no_number where apple_transaction_id = '${tx.id}'`);
  assert.deepEqual(await row(), [[null, '2499', 'the account was deleted before Apple\'s word arrived: given nothing', 'f']]);
  assert.equal(await told({ ...tx, revoked: true }), 204); assert.equal(await told(tx), 204); assert.equal((await row())[0][3], 't'); assert.equal(await next(), n);
  dbDown = /apple_no_account/; assert.equal(await told(receipt()), 503, 'the list not written: Apple tries again');
});
await attack('what test purchases gave doesn\'t count once the store is live: a tester is sold the regular car and a real number; the owner\'s clean-up takes the rest back and leaves real ones alone', async () => {
  ENV.STRIPE_SECRET_KEY = 'sk_test_run'; for (const u of [1, 2, 3]) await purchase(u); await purchase(4, 'founders-package'); ENV.STRIPE_SECRET_KEY = 'sk_live_run';
  await grantApple(uid(5), receipt({ car: { cents: 0, currency: 'usd', test: true } }));
  const c = await buy(1, R.sku); assert.equal(c.status, 200, c.error); const r = await deliver(pay(c.page)); assert.equal(r.granted, 1); assert.equal((await buy(1, R.sku)).status, 409, 'now it is really theirs');
  assert.equal(await one(`select string_agg(entitlement, ' ' order by entitlement) from public.entitlements where user_id = '${uid(1)}' and not test`), 'car-oc-hyper');
  assert.equal((await purchase(2)).serial, 1); assert.equal(await num(`select count(*) from public.entitlements where user_id = '${uid(2)}' and test`), 0);
  await db.q('select public.clear_test_items()'); await db.q('select public.clear_test_items()');
  assert.deepEqual([await owns(1), await owns(2), await owns(3), await owns(4), await owns(5)], ['car-oc-hyper', withNumber(1), '', '', '']);
  assert.equal(await num('select count(*) from public.entitlements where test and revoked_at is null'), 0); assert.equal(await next(), 2);
});
await attack('a page from Stripe\'s test keys, left behind at go-live, doesn\'t lock its player out of the app\'s test run', async () => {
  ENV.STRIPE_SECRET_KEY = 'sk_test_run'; const c = await buy(1); ENV.STRIPE_SECRET_KEY = 'sk_live_run'; stripe.sessions.delete(c.page);
  assert.equal((await buy(1, F.sku, { pay: 'apple' })).held, true);
});
loud();

for (const c of pool) c.close();
db.close(); pg.stop();
console.log(`\n${passed}/${passed + failed} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s; ${pool.length} REST connections at most, ${stripe.made} payment pages opened, ${calls.length} calls answered, nothing real contacted.`);
process.exit(failed ? 1 : 0);
