/* store-pg.mjs and schema.sql on a real Postgres.

   First the shared storage suite, connected as core_app like the server is.
   Then what only a real database can show: many people at once on separate
   connections, the rules that hold when the code above them is wrong, who can
   reach what, and that schema.sql says the same as tables.js.

   Run from sites/core/server:  node --test */

import test, { after, before } from "node:test";
import { strict as assert } from "node:assert";
import { inspect } from "node:util";
import "../../tables.js";
import storeContract from "../../test/store-contract.mjs";
import { makeStore } from "../store-pg.mjs";
import { freshDatabase, runSql, schemaSql } from "./pg.mjs";

const T = globalThis.CoreTables;
const SHOP = "test-shop";
const OTHER = "other-shop";
const T0 = 1798761600000; // 2027-01-01T00:00:00.000Z
const HOUR = 60 * 60 * 1000;
const now = () => T0;
const API_ROLES = ["anon", "authenticated", "service_role"];
const APPEND_ONLY = T.names.filter((name) => T.tables[name].append);
const DENIED = "42501"; // Postgres: insufficient privilege, and a row that a policy does not allow

let db;
let many; // core_app again, with a connection for each of 20 people

before(async () => {
  db = await freshDatabase("store");
  many = db.connect({ max: 20 });
});
after(async () => { if (db) await db.drop(); });

/* A test on empty tables. */
const fresh = (name, fn) => test(name, async (t) => {
  await db.clear();
  await fn(t);
});

const store = (sql, shop) => makeStore(sql || db.app, shop || SHOP, { now });
const outcome = (promise) => promise.then((value) => (value ? "won" : value), (err) => err.code || String(err));
const count = (list, value) => list.filter((v) => v === value).length;
const times = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));

async function refused(promise, code, label) {
  await assert.rejects(promise, (err) => {
    assert.equal(err.code, code, label + ": " + err.message);
    return true;
  }, label);
}

/* Raw SQL as core_app, the way a hole in the code above would run it. */
const raw = (shop, job) => db.app.begin(async (sql) => {
  if (shop !== null) await sql`select set_config('core.shop_id', ${shop}, true)`;
  return job(sql);
});

/* Raw SQL as another role. Always rolled back. */
async function asRole(role, job) {
  const undo = new Error("undo");
  await db.admin.begin(async (sql) => {
    await sql.unsafe("set local role " + role);
    await job(sql);
    throw undo;
  }).catch((err) => { if (err !== undo) throw err; });
}

/* Waits until so many are standing in line for a lock in this database. Asks, never sleeps. */
async function waiting(n) {
  for (let i = 0; i < 5000; i++) {
    const [row] = await db.admin`
      select count(*)::int as n from pg_locks l join pg_database d on d.oid = l.database
      where not l.granted and d.datname = current_database()`;
    if (row.n >= n) return;
  }
  assert.fail("nobody is waiting for a lock");
}

function gate() {
  let open;
  const passed = new Promise((resolve) => { open = resolve; });
  return { passed, open };
}


/* ---------- the shared suite ---------- */

test("the shared storage suite, as core_app", async (t) => {
  await storeContract(t, async (shopId, options) => {
    if (shopId === undefined) await db.clear();
    return makeStore(db.app, shopId || SHOP, options);
  });
});


/* ---------- many at once, each on a connection of their own ---------- */

const slot = (booking, more) => Object.assign({ resource_id: "ana", start_at: T0 + HOUR, end_at: T0 + 2 * HOUR, booking_id: "bk_" + booking }, more);

fresh("20 people book one time at once: one wins, 19 are told it is taken", async () => {
  const [{ n }] = await times(20, () => many`select pg_sleep(0), pg_backend_pid() as n`).then((r) => [{ n: new Set(r.map((x) => x[0].n)).size }]);
  assert.equal(n, 20, "twenty separate connections");
  for (let round = 0; round < 5; round++) {
    const when = { start_at: T0 + round * 10 * HOUR, end_at: T0 + (round * 10 + 1) * HOUR };
    const got = await times(20, (i) => outcome(store(many).reserve([slot(i, when)])));
    assert.equal(count(got, "won"), 1, "round " + round + ": " + got);
    assert.equal(count(got, "slot_taken"), 19, "round " + round);
  }
  assert.equal((await store().find("reservations")).length, 5);
});

fresh("20 overlapping but different times at once: what was given never overlaps", async () => {
  const got = await times(20, (i) => outcome(store(many).reserve([slot(i, { start_at: T0 + i * HOUR / 4, end_at: T0 + i * HOUR / 4 + HOUR })])));
  assert.equal(count(got, "won") + count(got, "slot_taken"), 20, String(got));
  const rows = await store().find("reservations", {}, { order: "start_at" });
  assert.ok(rows.length >= 3);
  rows.slice(1).forEach((row, i) => assert.ok(row.start_at >= rows[i].end_at, "no overlap"));
});

fresh("a room for 4 and 20 people at once: exactly 4 get in", async () => {
  const got = await times(20, (i) => outcome(store(many).reserve([slot(i, { resource_id: "sauna", capacity: 4 })])));
  assert.equal(count(got, "won"), 4);
  assert.equal(count(got, "slot_taken"), 16);
});

fresh("bookings that take two resources in opposite orders never lock each other out", async () => {
  const got = await times(20, (i) => {
    const rows = [slot(i, { resource_id: "ana" }), slot(i, { resource_id: "room-1" })];
    return outcome(store(many).reserve(i % 2 ? rows : rows.reverse()));
  });
  assert.equal(count(got, "won"), 1);
  assert.equal(count(got, "slot_taken"), 19, "no deadlock among them: " + got);
  assert.equal((await store().find("reservations")).length, 2);
});

fresh("the same inside a tx, as an operation does it", async () => {
  const got = await times(20, (i) => outcome(store(many).tx(async (tx) => {
    const client = await tx.insert("clients", { name: "Person " + i });
    const booking = await tx.insert("bookings", { client_id: client.id });
    await tx.reserve([slot(i, { booking_id: booking.id })]);
    return booking;
  })));
  assert.equal(count(got, "won"), 1);
  assert.equal(count(got, "slot_taken"), 19);
  assert.equal((await store().find("bookings")).length, 1, "the losers left nothing behind");
  assert.equal((await store().find("clients")).length, 1);
});

fresh("20 people buy the last 3 pieces at once: 3 get one", async () => {
  await store().insert("stock", { id: "taco", left: 3 });
  await store().insert("stock", { id: "agua", left: 100 });
  const lines = [{ id: "taco", qty: 1 }, { id: "agua", qty: 1 }];
  const got = await times(20, (i) => outcome(store(many).takeStock(i % 2 ? lines : lines.slice().reverse()).then(() => true)));
  assert.equal(count(got, "won"), 3);
  assert.equal(count(got, "sold_out"), 17, String(got));
  assert.equal((await store().get("stock", "taco")).left, 0);
  assert.equal((await store().get("stock", "agua")).left, 97, "who got no taco took no water either");
});

fresh("taking and giving back at once loses nothing", async () => {
  for (const id of ["a", "b", "c"]) await store().insert("stock", { id, left: 1000 });
  const lines = ["a", "b", "c"].map((id) => ({ id, qty: 2 }));
  await times(40, (i) => (i % 2 ? store(many).takeStock(lines) : store(many).giveStock(lines.slice().reverse())));
  assert.deepEqual((await store().find("stock")).map((r) => r.left), [1000, 1000, 1000]);
});

fresh("50 payments from one gift card at once: it is never overdrawn", async () => {
  const card = await store().insert("vouchers", { initial_cents: 10000, balance_cents: 10000 });
  const got = await times(50, () => outcome(store(many).bump("vouchers", card.id, "balance_cents", -700, { min: 0 })));
  assert.equal(count(got, "won"), 14, "14 times 700 fits in 10000");
  assert.equal(count(got, null), 36);
  assert.equal((await store().get("vouchers", card.id)).balance_cents, 200);
});

fresh("20 refunds of one payment at once: no more goes back than was taken", async () => {
  await store().insert("payments", { id: "py_1", amount_cents: 1000, captured_cents: 1000 });
  const got = await times(20, () => outcome(store(many).tx(async (tx) => {
    // The way ops-pay.js does it: add first, then look at the sum.
    const pay = await tx.bump("payments", "py_1", "refunded_cents", 400);
    if (pay.refunded_cents > pay.captured_cents) throw Object.assign(new Error("too much"), { code: "conflict" });
    return tx.insert("refunds", { payment_id: "py_1", amount_cents: 400 });
  })));
  assert.equal(count(got, "won"), 2);
  assert.equal(count(got, "conflict"), 18);
  assert.equal((await store().get("payments", "py_1")).refunded_cents, 800);
  assert.equal((await store().find("refunds")).length, 2);
});

fresh("20 try to move a booking on at once: one does", async () => {
  const booking = await store().insert("bookings", {});
  const got = await times(20, (i) => outcome(store(many).update("bookings", booking.id, { status: "confirmed", note: "try " + i }, { status: "pending" })));
  assert.equal(count(got, "won"), 1);
  assert.equal(count(got, null), 19);
});

fresh("the same request sent 20 times at once makes one row", async () => {
  const got = await times(20, () => outcome(store(many).insert("bookings", { idem: "same-key" })));
  assert.equal(count(got, "won"), 1);
  assert.equal(count(got, "conflict"), 19);
  const events = await times(20, () => outcome(store(many).insert("events", { id: "evt_1", type: "x" })));
  assert.equal(count(events, "won"), 1);
  assert.equal(count(events, "conflict"), 19);
});

fresh("counters and limits hold at once", async () => {
  const numbers = await times(60, () => store(many).next("order:2027-01-01"));
  assert.deepEqual(numbers.sort((a, b) => a - b), Array.from({ length: 60 }, (_, i) => i + 1));
  const hits = await times(60, () => store(many).hit("start:local", 600, 7));
  assert.equal(count(hits, true), 7);
});


/* ---------- lock ---------- */

fresh("lock makes a second transaction wait until the first one ends", async () => {
  const held = gate();
  const release = gate();
  const order = [];
  const first = store(many).tx(async (tx) => {
    await tx.lock("credits:cl_1");
    held.open();
    await release.passed;
    await tx.insert("credits", { client_id: "cl_1", delta: -1 });
    order.push("first");
  });
  await held.passed;
  const second = store(many).tx(async (tx) => {
    await tx.lock("credits:cl_1");
    order.push("second");
    return (await tx.find("credits", { client_id: "cl_1" })).length;
  });
  await waiting(1);
  // Neither another key nor the same key in another shop has to wait.
  await store(many).tx((tx) => tx.lock("credits:cl_2"));
  await store(many, OTHER).tx((tx) => tx.lock("credits:cl_1"));
  assert.deepEqual(order, [], "the second one is still waiting");
  release.open();
  await first;
  assert.equal(await second, 1, "and then it sees what the first one wrote");
  assert.deepEqual(order, ["first", "second"]);
});

fresh("a lock taken in a nested tx is kept until the outer one ends", async () => {
  const held = gate();
  const release = gate();
  const first = store(many).tx(async (tx) => {
    await tx.tx((tx2) => tx2.lock("k"));
    held.open();
    await release.passed;
  });
  await held.passed;
  let through = false;
  const second = store(many).tx((tx) => tx.lock("k")).then(() => { through = true; });
  await waiting(1);
  assert.equal(through, false);
  release.open();
  await Promise.all([first, second]);
});

fresh("a transaction that throws lets its lock go", async () => {
  await assert.rejects(store(many).tx(async (tx) => {
    await tx.lock("k");
    throw new Error("stop");
  }), /stop/);
  await store(many).tx((tx) => tx.lock("k"));
});


/* ---------- transactions ---------- */

fresh("two transactions that lock each other out are both finished: one is run again", async () => {
  await store().insert("counters", { id: "a", value: 0 });
  await store().insert("counters", { id: "b", value: 0 });
  const gates = [gate(), gate()];
  let runs = 0;
  const job = (mine, theirs, me) => store(many).tx(async (tx) => {
    runs++;
    await tx.bump("counters", mine, "value", 1);
    gates[me].open();
    await gates[1 - me].passed; // both have their first row before either asks for the second
    await tx.bump("counters", theirs, "value", 1);
    return me;
  });
  assert.deepEqual(await Promise.all([job("a", "b", 0), job("b", "a", 1)]), [0, 1]);
  assert.equal(runs, 3, "two, and one again");
  assert.deepEqual((await store().find("counters")).map((r) => r.value), [2, 2], "each counted once");
});

test("a collision is tried again 3 times, and anything else not at all", async () => {
  const fake = (code) => {
    const sql = () => {};
    sql.runs = 0;
    sql.begin = async () => {
      sql.runs++;
      throw Object.assign(new Error("from the server"), { name: "PostgresError", code });
    };
    return sql;
  };
  for (const [code, runs] of [["40001", 4], ["40P01", 4], ["23514", 1], ["57014", 1]]) {
    const sql = fake(code);
    await assert.rejects(store(sql).tx(async () => {}), (err) => err.pg === code && err.code === undefined);
    assert.equal(sql.runs, runs, code);
  }
  // What a caller throws is not ours to judge, whatever it looks like.
  let runs = 0;
  const own = { code: "40001" };
  await assert.rejects(store().tx(async () => { runs++; throw own; }), (err) => err === own);
  assert.equal(runs, 1);
});

fresh("statements of one tx sent all at once do not disturb each other", async () => {
  await store().insert("bookings", { id: "bk_0", idem: "taken" });
  await store().tx(async (tx) => {
    const got = await Promise.all([
      outcome(tx.insert("clients", { id: "cl_1" })),
      outcome(tx.insert("bookings", { idem: "taken" })),
      outcome(tx.insert("clients", { id: "cl_2" })),
      outcome(tx.reserve([slot(1)])),
      outcome(tx.reserve([slot(2)])),
      outcome(tx.insert("clients", { id: "cl_3" }))
    ]);
    assert.deepEqual(got, ["won", "conflict", "won", "won", "slot_taken", "won"]);
  });
  assert.equal((await store().find("clients")).length, 3);
});

fresh("a write that nobody waited for still belongs to its tx", async () => {
  await store().tx(async (tx) => { tx.insert("clients", { id: "cl_1" }); });
  assert.equal((await store().find("clients")).length, 1);
  await assert.rejects(store().tx(async (tx) => {
    tx.insert("clients", { id: "cl_2" }).catch(() => {});
    throw new Error("stop");
  }), /stop/);
  assert.equal((await store().find("clients")).length, 1);
});

fresh("a tx is no use once it has ended, and there is one nested tx at a time", async () => {
  let kept;
  let keptInner;
  await store().tx(async (tx) => {
    kept = tx;
    await tx.tx(async (tx2) => { keptInner = tx2; });
    await assert.rejects(keptInner.get("clients", "x"), /after it had ended/);
    const got = await Promise.allSettled([tx.tx((a) => a.insert("clients", { id: "cl_1" })), tx.tx((b) => b.insert("clients", { id: "cl_2" }))]);
    assert.deepEqual(got.map((r) => r.status), ["fulfilled", "rejected"]);
    assert.match(got[1].reason.message, /one nested tx at a time/);
    await tx.tx((c) => c.insert("clients", { id: "cl_3" }));
  });
  await assert.rejects(kept.insert("clients", { id: "cl_4" }), /after it had ended/);
  await assert.rejects(kept.tx(async () => {}), /after it had ended/);
  assert.deepEqual((await store().find("clients")).map((r) => r.id), ["cl_1", "cl_3"]);
});

fresh("tx gives back a list as it is", async () => {
  const promise = Promise.resolve(1);
  const list = [promise, 2];
  assert.equal(await store().tx(async () => list), list);
});

fresh("one shared connection: no shop leaks into the next", async () => {
  const one = db.connect({ max: 1 });
  const ours = store(one);
  const theirs = store(one, OTHER);
  await ours.insert("clients", { id: "cl_1", name: "Ours" });
  await theirs.insert("clients", { id: "cl_1", name: "Theirs" });
  const names = await times(30, async (i) => (await (i % 2 ? ours : theirs).get("clients", "cl_1")).name);
  names.forEach((name, i) => assert.equal(name, i % 2 ? "Ours" : "Theirs"));
  await assert.rejects(ours.tx(async (tx) => {
    await tx.get("clients", "cl_1");
    throw new Error("stop");
  }), /stop/);
  const [left] = await one`select current_setting('core.shop_id', true) as shop, (select count(*)::int from core.clients) as rows`;
  assert.ok(!left.shop, "no shop is named between transactions");
  assert.equal(left.rows, 0, "and no row can be seen");
});

fresh("the settings of the connection make no difference", async () => {
  const odd = db.connect({ max: 1, prepare: true, connection: { TimeZone: "Asia/Tokyo", DateStyle: "SQL, DMY", IntervalStyle: "sql_standard", extra_float_digits: "0" } });
  const s = store(odd);
  const row = await s.insert("orders", { id: "od_1", day: "2027-02-03", pickup_at: T0 + 123, number: 7, asap: false, lines: [{ id: "a" }] });
  assert.equal(row.day, "2027-02-03");
  assert.equal(row.pickup_at, T0 + 123);
  assert.deepEqual(await store().get("orders", "od_1"), row);
  assert.deepEqual(await s.find("orders", { day: { gte: "2027-02-03" }, pickup_at: T0 + 123 }), [row]);
});

fresh("a time written by hand, with microseconds, comes back as a whole number", async () => {
  await db.admin`insert into core.clients (id, shop_id, created_at, last_visit_at) values ('cl_1', ${SHOP}, '2027-01-01T00:00:00.123999Z', '1969-12-31T23:59:59.9995Z')`;
  const row = await store().get("clients", "cl_1");
  assert.equal(row.created_at, T0 + 123);
  assert.equal(row.last_visit_at, -1);
});


/* ---------- hostile text ---------- */

const HOSTILE = [
  "'; drop table core.clients; --", "\"; drop table core.clients; --", "$1", "$1::text", "${1}", "\\", "\\'", "'' or 1=1", "x' or '1'='1",
  "/* */", "E'\\x27'", "%s %I %L", "{\"a\":1}", "[]", "null", "NULL", "true", "\n\r\t\b\u0001\u007f", "\u2028\u2029\ufeff", "\u202eabc", "😀𝒳", "x".repeat(1000)
];
const REFUSED = ["a\u0000b", "\u0000", "half a pair \ud83d", "\ude00 half a pair"];

fresh("hostile text is stored as it is, in every place a text can go", async () => {
  const s = store();
  for (const [i, text] of HOSTILE.entries()) {
    const label = JSON.stringify(text.slice(0, 40));
    const row = await s.insert("clients", { id: text, name: text, email_lc: text, summary: text, tags: [text, { [text]: text }] });
    assert.equal(row.id, text, label);
    assert.deepEqual(row.tags, [text, { [text]: text }], label);
    assert.deepEqual(await s.get("clients", text), row, label);
    assert.deepEqual(await s.find("clients", { name: text }), [row], label);
    assert.deepEqual(await s.find("clients", { name: { in: [text, null] }, email_lc: { gte: text, lte: text } }), [row], label);
    if (text.length > 1) assert.ok((await s.find("clients", { name: { has: text } })).some((r) => r.id === text), label + ": has");
    assert.equal((await s.update("clients", text, { summary: text + "!" }, { name: text })).summary, text + "!", label);
    assert.equal((await outcome(s.insert("clients", { email_lc: text }))), "conflict", label);
    await s.insert("payments", { id: text, amount_cents: 5 });
    assert.equal((await s.bump("payments", text, "refunded_cents", 1)).refunded_cents, 1, label);
    assert.equal((await s.reserve([slot(0, { resource_id: text, booking_id: text, note: text })]))[0].resource_id, text, label);
    await s.release(text);
    assert.equal((await s.find("reservations", { booking_id: text }))[0].active, false, label);
    await s.insert("stock", { id: text, left: 2 });
    await s.takeStock([{ id: text, qty: 1 }]);
    await s.giveStock([{ id: text, qty: 1 }]);
    assert.equal((await s.get("stock", text)).left, 2, label);
    assert.equal(await s.next(text), 1, label);
    assert.equal(await s.hit(text, 60, 1), true, label);
    assert.equal(await s.hit(text, 60, 1), false, label);
    await s.tx((tx) => tx.lock(text));
    const theirs = store(db.app, text);
    assert.deepEqual(await theirs.find("clients"), [], label + ": as a shop id");
    await theirs.insert("clients", { id: "cl_" + i });
    assert.equal((await theirs.get("clients", "cl_" + i)).shop_id, text, label);
    await s.remove("clients", text);
    assert.equal(await s.get("clients", text), null, label);
  }
  assert.deepEqual(await s.find("clients"), []);
});

fresh("text that Postgres can not hold is refused everywhere, before it is sent", async () => {
  const s = store();
  for (const text of REFUSED) {
    const calls = {
      get: () => s.get("clients", text),
      find: () => s.find("clients", { name: text }),
      "find in": () => s.find("clients", { name: { in: [text] } }),
      "find has": () => s.find("clients", { name: { has: text + "xx" } }),
      insert: () => s.insert("clients", { name: text }),
      "insert id": () => s.insert("clients", { id: text }),
      "insert json": () => s.insert("clients", { tags: [text] }),
      "insert json key": () => s.insert("clients", { prefs: { [text]: 1 } }),
      update: () => s.update("clients", "x", { name: text }),
      guard: () => s.update("clients", "x", {}, { name: text }),
      bump: () => s.bump("vouchers", text, "balance_cents", 1),
      remove: () => s.remove("clients", text),
      reserve: () => s.reserve([slot(1, { resource_id: text })]),
      release: () => s.release(text),
      takeStock: () => s.takeStock([{ id: text, qty: 1 }]),
      giveStock: () => s.giveStock([{ id: text, qty: 1 }]),
      next: () => s.next(text),
      hit: () => s.hit(text, 60, 1),
      lock: () => s.tx((tx) => tx.lock(text))
    };
    for (const [name, call] of Object.entries(calls)) {
      await assert.rejects(call, (err) => err.name === "StoreError" && err.code === undefined && err.pg === undefined, name + " " + JSON.stringify(text));
    }
    assert.throws(() => store(db.app, text), /shop id/);
  }
  for (const nothing of ["", null, undefined, 5]) assert.throws(() => makeStore(db.app, nothing), /shop id/);
  assert.throws(() => makeStore(null, SHOP), /postgres\.js/);
});

fresh("very long text is stored, or refused whole where it has to be unique", async () => {
  const s = store();
  // Letters with no pattern in them, or Postgres would pack the text small enough to fit.
  let seed = 7;
  const long = Array.from({ length: 200000 }, () => {
    seed = (seed * 48271) % 2147483647;
    return String.fromCharCode(33 + (seed % 90));
  }).join("");
  const row = await s.insert("clients", { id: "cl_1", summary: long, prefs: { long } });
  assert.equal(row.summary, long);
  assert.equal(row.prefs.long, long);
  await s.tx(async (tx) => {
    const got = await outcome(tx.insert("clients", { id: "cl_2", email_lc: long }));
    assert.notEqual(got, "won", "too long for an index");
    await tx.insert("clients", { id: "cl_3" });
  });
  assert.deepEqual((await s.find("clients")).map((r) => r.id), ["cl_1", "cl_3"]);
  assert.equal((await s.find("clients", { id: { in: Array.from({ length: 70000 }, (_, i) => "cl_" + i) } })).length, 2, "a list longer than the driver allows parameters");
});

fresh("names of tables and fields never reach the SQL unless tables.js has them", async () => {
  const s = store();
  const bad = "name\" = 'x'; drop table core.clients; --";
  for (const call of [
    () => s.find("clients", { [bad]: 1 }), () => s.find("clients", { name: { [bad]: 1 } }), () => s.find("clients", {}, { order: bad }),
    () => s.find("clients", {}, { limit: "1; drop table core.clients" }), () => s.insert("clients", { [bad]: 1 }), () => s.update("clients", "x", { [bad]: 1 }),
    () => s.update("clients", "x", {}, { [bad]: 1 }), () => s.bump("clients", "x", bad, 1), () => s.get("clients\"; drop table core.clients; --", "x"),
    () => s.find("pg_shadow"), () => s.find("core.clients"), () => s.find("toString"), () => s.find("clients", { toString: "x" }), () => s.find(["clients"])
  ]) await assert.rejects(call, (err) => err.name === "StoreError" && err.pg === undefined);
  assert.deepEqual(await s.find("clients"), []);
});

fresh("an error names the rule that was broken, never the values", async () => {
  const secret = "ana@example.com";
  const errors = [];
  const keep = (err) => { errors.push(err); };
  await store().insert("payments", { kind: secret, failure_message: secret }).catch(keep);
  await store().insert("clients", { name: 5, summary: secret }).catch(keep);
  await store().insert("clients", { email_lc: secret });
  await store().insert("clients", { email_lc: secret }).catch(keep);
  await store().tx((tx) => tx.insert("payments", { kind: secret })).catch(keep);
  assert.equal(errors.length, 4);
  for (const err of errors) assert.ok(!inspect(err, { depth: 9, showHidden: true }).includes(secret), inspect(err));
  assert.match(errors[0].message, /payments_kind_check/);
  assert.equal(errors[0].pg, "23514");
});


/* ---------- the rules of the database itself ---------- */

fresh("the exclusion constraint: two active rows for one chair can not overlap, whoever writes them", async () => {
  const add = (sql, id, from, to, more) => {
    const row = Object.assign({ shop_id: SHOP, resource_id: "ana", exclusive: true, active: true }, more);
    return sql`insert into core.reservations (id, shop_id, resource_id, start_at, end_at, exclusive, active)
      values (${id}, ${row.shop_id}, ${row.resource_id}, ${new Date(T0 + from * HOUR)}, ${new Date(T0 + to * HOUR)}, ${row.exclusive}, ${row.active})`;
  };
  const sql = db.admin;
  await add(sql, "rs_1", 10, 11);
  for (const [from, to] of [[10, 11], [9.5, 10.5], [10.25, 10.5], [9, 12]]) await refused(add(sql, "rs_x", from, to), "23P01", from + " to " + to);
  await add(sql, "rs_2", 11, 12);
  await add(sql, "rs_3", 9, 10);
  await add(sql, "rs_4", 10, 11, { resource_id: "bo" });
  await add(sql, "rs_5", 10, 11, { shop_id: OTHER });
  await add(sql, "rs_6", 10, 11, { active: false });
  await add(sql, "rs_7", 10, 11, { exclusive: false });
  await refused(sql`update core.reservations set active = true where id = 'rs_6'`, "23P01", "switched on again");

  // Through the store it is the answer the operations know, also inside a tx.
  await store().tx(async (tx) => {
    assert.equal(await outcome(tx.insert("reservations", slot(1, { start_at: T0 + 10 * HOUR, end_at: T0 + 11 * HOUR }))), "slot_taken");
    assert.equal(await outcome(tx.update("reservations", "rs_6", { active: true })), "slot_taken");
    assert.equal(await tx.next("still-works"), 1);
  });
});

fresh("status and kind lists: every value of the contract goes in, nothing else does", async () => {
  // API.md section 6.
  const lists = {
    "staff.role": "owner staff",
    "photos.kind": "before after reference",
    "bookings.status": "pending confirmed arrived done cancelled no_show expired",
    "reservations.kind": "booking block",
    "orders.status": "pending received making ready picked_up cancelled expired",
    "purchases.status": "pending paid cancelled refunded",
    "purchases.kind": "gift pack plan code",
    "vouchers.status": "active used void frozen",
    "memberships.status": "incomplete active past_due stopping ended",
    "waits.status": "waiting told booked gone",
    "payments.kind": "deposit hold card_setup prepay balance fee_late_cancel fee_no_show tip order gift pack plan code",
    "payments.mode": "pay hold setup saved cash reader gift credit",
    "payments.status": "open processing authorized succeeded failed canceled"
  };
  for (const [where, list] of Object.entries(lists)) {
    const [table, field] = where.split(".");
    for (const [i, value] of list.split(" ").entries()) {
      const more = table === "reservations" ? { resource_id: "r" + i, start_at: 1, end_at: 2 } : {};
      const row = await store().insert(table, { [field]: value, ...more });
      assert.equal(row[field], value);
      for (const wrong of ["", "nope", value.toUpperCase()]) {
        await assert.rejects(store().update(table, row.id, { [field]: wrong }), (err) => err.pg === "23514" && err.code === undefined, where + " = " + wrong);
      }
    }
  }
});

fresh("money and stock can not go below zero, and no more is captured than was asked for", async () => {
  const refuse = (promise, label) => assert.rejects(promise, (err) => err.pg === "23514", label);
  const s = store();
  await s.insert("payments", { id: "py_1", amount_cents: 1000, tip_cents: 200, captured_cents: 1200 });
  for (const field of ["amount_cents", "tip_cents", "captured_cents", "refunded_cents", "goodwill_cents"]) await refuse(s.update("payments", "py_1", { [field]: -1 }), field);
  await refuse(s.update("payments", "py_1", { goodwill_cents: 1 }), "more goodwill than was refunded");
  await s.update("payments", "py_1", { refunded_cents: 500, goodwill_cents: 500 });
  await refuse(s.bump("payments", "py_1", "refunded_cents", -1), "a refund taken back without its goodwill");
  await s.update("payments", "py_1", { refunded_cents: 0, goodwill_cents: 0 });
  await refuse(s.bump("payments", "py_1", "captured_cents", 1), "more captured than asked for");
  await s.insert("vouchers", { id: "vc_1", balance_cents: 100, uses_left: 1 });
  await refuse(s.bump("vouchers", "vc_1", "balance_cents", -101), "balance");
  await refuse(s.bump("vouchers", "vc_1", "uses_left", -2), "uses");
  await refuse(s.update("vouchers", "vc_1", { initial_cents: -1 }), "initial");
  await refuse(s.insert("refunds", { amount_cents: -1 }), "refund");
  await refuse(s.insert("stock", { id: "a", left: -1 }), "stock");
  await assert.rejects(s.bump("counters", "x", "value", 1).then(() => s.insert("counters", { id: "x", value: 2147483647 })).then(() => s.bump("counters", "x", "value", 1)), (err) => err.pg === "22003", "past the largest integer");
});


/* ---------- who can reach what ---------- */

fresh("anon, authenticated and service_role can read nothing and write nothing", async () => {
  await store().insert("clients", { id: "cl_1", name: "Ana" });
  for (const role of API_ROLES) {
    await asRole(role, async (sql) => {
      await sql`select set_config('core.shop_id', ${SHOP}, true)`;
      for (const table of T.names) {
        const tries = [
          "select * from core." + table, "select count(*) from core." + table, "insert into core." + table + " (id, shop_id) values ('x', '" + SHOP + "')",
          "update core." + table + " set id = 'x'", "delete from core." + table, "truncate core." + table
        ];
        for (const text of tries) await refused(sql.savepoint((sp) => sp.unsafe(text)), DENIED, role + ": " + text);
      }
      await refused(sql.savepoint((sp) => sp`create table core.mine (id text)`), DENIED, role + ": create a table");
    });
  }
  const rights = await db.admin`
    select c.relname, r.rolname from pg_class c, pg_roles r
    where c.relnamespace = 'core'::regnamespace and c.relkind = 'r' and r.rolname in ${db.admin(API_ROLES)}
      and has_table_privilege(r.oid, c.oid, 'select, insert, update, delete, truncate, references, trigger')`;
  assert.deepEqual(Array.from(rights), []);
});

fresh("even if someone opens the schema by mistake, row level security shows the API nothing", async () => {
  await store().insert("clients", { id: "cl_1", name: "Ana" });
  const undo = new Error("undo");
  await db.admin.begin(async (sql) => {
    await sql`grant usage on schema core to anon, authenticated`;
    await sql`grant all on all tables in schema core to anon, authenticated`;
    for (const role of ["anon", "authenticated"]) {
      await sql.unsafe("set local role " + role);
      await sql`select set_config('core.shop_id', ${SHOP}, true)`;
      assert.equal((await sql`select * from core.clients`).length, 0);
      assert.equal((await sql`update core.clients set name = 'x' returning id`).length, 0);
      assert.equal((await sql`delete from core.clients returning id`).length, 0);
      await refused(sql.savepoint((sp) => sp`insert into core.clients (id, shop_id) values ('x', ${SHOP})`), DENIED, role + ": insert");
      await sql`reset role`;
    }
    throw undo;
  }).catch((err) => { if (err !== undo) throw err; });
});

fresh("core_app sees one shop at a time, even with raw SQL, and none when no shop is named", async () => {
  await store().insert("clients", { id: "cl_ours", name: "Ours" });
  await store(db.app, OTHER).insert("clients", { id: "cl_theirs", name: "Theirs" });

  await raw(SHOP, async (sql) => {
    assert.deepEqual((await sql`select id from core.clients`).map((r) => r.id), ["cl_ours"]);
    assert.equal((await sql`select id from core.clients where shop_id = ${OTHER}`).length, 0);
    assert.equal((await sql`select id from core.clients where shop_id = ${OTHER} or 1 = 1`).length, 1);
    assert.equal((await sql`update core.clients set name = 'x' where id = 'cl_theirs' returning id`).length, 0);
    assert.equal((await sql`delete from core.clients where id = 'cl_theirs' returning id`).length, 0);
    await refused(sql.savepoint((sp) => sp`insert into core.clients (id, shop_id) values ('cl_x', ${OTHER})`), DENIED, "a row for the other shop");
    await refused(sql.savepoint((sp) => sp`update core.clients set shop_id = ${OTHER} where id = 'cl_ours'`), DENIED, "a row handed to the other shop");
    await refused(sql.savepoint(async (sp) => {
      await sp`set local row_security = off`;
      await sp`select * from core.clients`;
    }), DENIED, "row level security switched off for the session");
  });

  for (const nothing of [null, ""]) {
    await raw(nothing, async (sql) => {
      for (const table of T.names) assert.equal((await sql.unsafe("select id from core." + table)).length, 0, table);
      assert.equal((await sql`update core.clients set name = 'x' returning id`).length, 0);
      assert.equal((await sql`delete from core.clients returning id`).length, 0);
      await refused(sql.savepoint((sp) => sp`insert into core.clients (id, shop_id) values ('cl_x', ${SHOP})`), DENIED, "a row with no shop named");
    });
  }
  assert.equal((await db.admin`select count(*)::int as n from core.clients where name in ('Ours', 'Theirs')`)[0].n, 2);
});

fresh("core_app can not change or remove a row of the append-only tables", async () => {
  await store().insert("audit", { id: "au_1", action: "refund" });
  await store().insert("credits", { id: "cr_1", client_id: "cl_1", delta: 5 });
  await store().insert("voucher_moves", { id: "vm_1", voucher_id: "vc_1", delta_cents: -5 });
  await store().insert("events", { id: "evt_1", type: "x" });
  assert.deepEqual(APPEND_ONLY.slice().sort(), ["audit", "credits", "events", "voucher_moves"]);
  await raw(SHOP, async (sql) => {
    for (const table of T.names) {
      const tries = ["update core." + table + " set updated_at = now()", "delete from core." + table];
      for (const text of tries) {
        if (APPEND_ONLY.includes(table)) await refused(sql.savepoint((sp) => sp.unsafe(text)), DENIED, text);
        else await sql.unsafe(text);
      }
    }
    for (const table of APPEND_ONLY) {
      await refused(sql.savepoint((sp) => sp.unsafe("insert into core." + table + " (id, shop_id) select id, shop_id from core." + table + " on conflict (shop_id, id) do update set updated_at = now()")), DENIED, table + ": changed by way of an insert");
      assert.equal((await sql.unsafe("select id from core." + table)).length, 1, table);
    }
  });
});

fresh("core_app can not make, change or drop anything, or look anywhere else", async () => {
  const tries = [
    "create table core.mine (id text)", "create table public.mine (id text)", "create temporary table mine (id text)", "create schema mine", "create view core.v as select 1",
    "create function core.f() returns int language sql as 'select 1'", "create index on core.clients (name)",
    "alter table core.clients add column mine text", "alter table core.clients drop column name", "alter table core.clients rename to mine",
    "alter table core.clients disable row level security", "alter table core.clients no force row level security", "alter table core.clients owner to core_app",
    "drop table core.clients", "truncate core.clients", "drop schema core cascade", "alter table core.reservations drop constraint reservations_no_overlap",
    "drop policy core_app_own_shop on core.clients", "alter policy core_app_own_shop on core.clients using (true)", "create policy mine on core.clients using (true)",
    "create trigger t before update on core.clients for each row execute function pg_catalog.suppress_redundant_updates_trigger()",
    "select * from auth.users", "insert into auth.users values ('x')", "select * from storage.objects", "delete from storage.objects", "select * from public.something_else",
    "set role postgres", "set role service_role", "set role anon", "create role mine", "alter role core_app bypassrls", "alter role core_app superuser",
    "select * from pg_authid", "select pg_read_file('postgresql.conf')", "copy core.clients to '/tmp/core-clients'", "copy core.clients from program 'true'"
  ];
  await raw(SHOP, async (sql) => {
    for (const text of tries) await refused(sql.savepoint((sp) => sp.unsafe(text)), DENIED, text);
    // Handing its own rights on is not an error in Postgres, only a warning. Nothing is handed on.
    await sql`grant select on core.clients to anon`;
    assert.equal((await sql`select has_table_privilege('anon', 'core.clients', 'select') as yes`)[0].yes, false);
  });
  const [role] = await db.admin`
    select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication, rolinherit, rolcanlogin,
      (select count(*)::int from pg_class where relowner = r.oid) as tables,
      (select count(*)::int from pg_namespace where nspowner = r.oid) as schemas,
      (select count(*)::int from pg_auth_members where member = r.oid) as groups
    from pg_roles r where rolname = 'core_app'`;
  assert.deepEqual({ ...role }, {
    rolsuper: false, rolbypassrls: false, rolcreaterole: false, rolcreatedb: false, rolreplication: false, rolinherit: false, rolcanlogin: true,
    tables: 0, schemas: 0, groups: 0
  });
  const settings = await db.app`select name, setting from pg_settings where name in ('search_path', 'statement_timeout', 'lock_timeout', 'idle_in_transaction_session_timeout') order by name`;
  assert.deepEqual(settings.map((r) => r.setting), ["30000", "10000", "\"\"", "20000"]);
});


/* ---------- schema.sql and tables.js ---------- */

const PG_TYPE = { text: "text", int: "integer", num: "double precision", bool: "boolean", time: "timestamp with time zone", date: "date", json: "jsonb" };

/* Everything that schema.sql decides, as plain data. */
async function picture(sql) {
  const columns = await sql`
    select c.relname, a.attname, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull, pg_get_expr(d.adbin, d.adrelid) as preset
    from pg_class c join pg_attribute a on a.attrelid = c.oid left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
    where c.relnamespace = 'core'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped order by c.relname, a.attname`;
  const indexes = await sql`select tablename, indexname, indexdef from pg_indexes where schemaname = 'core' order by indexname`;
  const rules = await sql`select conname, conrelid::regclass::text as t, pg_get_constraintdef(oid) as def from pg_constraint where connamespace = 'core'::regnamespace order by conname`;
  const policies = await sql`select tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies where schemaname = 'core' order by tablename, policyname`;
  const tables = await sql`select relname, relkind, relrowsecurity, relforcerowsecurity, relacl::text from pg_class where relnamespace = 'core'::regnamespace and relkind <> 'i' order by relname`;
  return JSON.parse(JSON.stringify({ columns, indexes, rules, policies, tables }));
}

test("schema.sql has every table and field of tables.js, with the right type, and nothing more", async () => {
  const { columns, indexes, policies, tables } = await picture(db.admin);
  assert.deepEqual(tables.map((t) => t.relname), T.names.slice().sort(), "the tables, and no view, sequence or anything else");
  for (const table of tables) {
    assert.equal(table.relkind, "r");
    assert.ok(table.relrowsecurity && table.relforcerowsecurity, table.relname + ": row level security, forced");
  }
  const setting = "(shop_id = current_setting('core.shop_id'::text, true))";
  assert.deepEqual(policies, T.names.slice().sort().map((tablename) => ({
    tablename, policyname: "core_app_own_shop", permissive: "PERMISSIVE", roles: "{core_app}", cmd: "ALL", qual: setting, with_check: setting
  })), "one policy each, for core_app only");

  for (const name of T.names) {
    const real = columns.filter((c) => c.relname === name);
    const wanted = T.fields(name);
    assert.deepEqual(Object.fromEntries(real.map((c) => [c.attname, c.type])), Object.fromEntries(Object.entries(wanted).map(([f, t]) => [f, PG_TYPE[t]])), name + ": fields and types");
    assert.deepEqual(real.filter((c) => c.attnotnull).map((c) => c.attname), ["created_at", "id", "shop_id", "updated_at"], name + ": never null");

    // Unique: the key, and each list of tables.js, always per shop.
    const unique = indexes.filter((i) => i.tablename === name && /CREATE UNIQUE/.test(i.indexdef)).map((i) => i.indexname + " " + i.indexdef.match(/\((.*?)\)/)[1]);
    const lists = (T.tables[name].unique || []).map((l) => name + "_" + l.join("_") + "_key shop_id, " + l.join(", "));
    assert.deepEqual(unique.sort(), [name + "_pkey shop_id, id", ...lists].sort(), name + ": unique lists");
  }
});

fresh("a row written by hand gets the same defaults as one from the store", async () => {
  for (const name of T.names) {
    const base = name === "reservations" ? { resource_id: "r", start_at: T0, end_at: T0 + 1 } : {};
    const more = Object.keys(base).length ? [", resource_id, start_at, end_at", ", 'r', to_timestamp(" + T0 / 1000 + "), to_timestamp(" + (T0 + 1) / 1000 + ")"] : ["", ""];
    await db.admin.unsafe("insert into core." + name + " (id, shop_id, created_at, updated_at" + more[0] + ") values ('by-hand', '" + SHOP + "', to_timestamp(" + T0 / 1000 + "), to_timestamp(" + T0 / 1000 + ")" + more[1] + ")");
    const byHand = await store().get(name, "by-hand");
    const made = await store(db.app, OTHER).insert(name, Object.assign({ id: "by-hand" }, base));
    assert.deepEqual(Object.assign(byHand, { shop_id: OTHER }), made, name);
  }
});

fresh("schema.sql can run again: nothing changes and no row is touched", async () => {
  await store().insert("clients", { id: "cl_1", name: "Ana" });
  await store().reserve([slot(1)]);
  const before = await picture(db.admin);
  const row = await store().get("clients", "cl_1");
  for (let i = 0; i < 2; i++) await runSql(db.admin, await schemaSql());
  assert.deepEqual(await picture(db.admin), before);
  assert.deepEqual(await store().get("clients", "cl_1"), row);
  assert.equal(await outcome(store().reserve([slot(2)])), "slot_taken");
});

test("schema.sql brings an older database up to date and keeps its rows", async () => {
  const old = await freshDatabase("older", { schema: false });
  try {
    // An early version: some tables missing, some fields missing, short lists, an old default, loose rights.
    await runSql(old.admin, `
      create schema core;
      create table core.clients (id text not null, shop_id text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
        name text, email_lc text, constraint clients_pkey primary key (shop_id, id));
      create table core.cards (id text not null, shop_id text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
        client_id text, pm text, is_default boolean default true, constraint cards_pkey primary key (shop_id, id));
      create table core.payments (id text not null, shop_id text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
        kind text, mode text, amount_cents integer default 0,
        constraint payments_pkey primary key (shop_id, id), constraint payments_kind_check check (kind in ('deposit', 'order')), constraint payments_mode_check check (mode in ('pay', 'cash')));
      create table core.audit (id text not null, shop_id text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
        action text, constraint audit_pkey primary key (shop_id, id));
      grant usage on schema core to anon;
      grant all on core.clients, core.audit to anon, service_role;
      insert into core.clients (id, shop_id, name) values ('cl_1', '${SHOP}', 'Ana');
      insert into core.cards (id, shop_id, client_id, pm) values ('cd_1', '${SHOP}', 'cl_1', 'pm_1');
      insert into core.payments (id, shop_id, kind, mode, amount_cents) values ('py_1', '${SHOP}', 'order', 'cash', 1200);
      insert into core.audit (id, shop_id, action) values ('au_1', '${SHOP}', 'refund');`);
    await runSql(old.admin, await schemaSql());
    const order = (p) => ({ ...p, columns: p.columns.map((c) => JSON.stringify(c)).sort() });
    assert.deepEqual(order(await picture(old.admin)), order(await picture(db.admin)), "the same as a new one");

    const s = store(old.app);
    const client = await s.get("clients", "cl_1");
    assert.equal(client.name, "Ana");
    assert.deepEqual([client.tags, client.marketing_ok, client.sample], [[], false, false], "a new field with a default is filled in on old rows");
    const pay = await s.get("payments", "py_1");
    assert.deepEqual([pay.amount_cents, pay.status, pay.refunded_cents, pay.link_v], [1200, "open", 0, 1]);
    assert.equal((await s.get("cards", "cd_1")).is_default, true, "a value that was there stays");
    assert.equal((await s.insert("payments", { kind: "tip", mode: "reader" })).kind, "tip", "the longer lists are in force");
  } finally {
    await old.drop();
  }
});

test("schema.sql adds goodwill_cents to a payments table that is in use, at zero, and the rows stay as they were", async () => {
  const old = await freshDatabase("goodwill");
  try {
    await store(old.app).insert("payments", { id: "py_1", kind: "balance", mode: "pay", status: "succeeded", amount_cents: 4500, captured_cents: 4500, refunded_cents: 1000 });
    await runSql(old.admin, "alter table core.payments drop constraint payments_goodwill_check, drop column goodwill_cents;");
    await runSql(old.admin, await schemaSql());
    const s = store(old.app);
    const row = await s.get("payments", "py_1");
    assert.deepEqual([row.refunded_cents, row.goodwill_cents, row.captured_cents], [1000, 0, 4500]);
    assert.equal((await s.bump("payments", "py_1", "goodwill_cents", 1000)).goodwill_cents, 1000);
    await assert.rejects(s.bump("payments", "py_1", "goodwill_cents", 1), (err) => err.pg === "23514");
  } finally {
    await old.drop();
  }
});

test("a table added later is closed by itself when schema.sql runs again", async () => {
  const undo = new Error("undo");
  const text = await schemaSql();
  await db.admin.begin(async (sql) => {
    await sql`create table core.newcomer (id text not null, shop_id text not null)`;
    await sql`grant all on core.newcomer to anon`;
    await sql.unsafe(text);
    const [t] = await sql`select relrowsecurity, relforcerowsecurity, has_table_privilege('anon', oid, 'select') as anon, has_table_privilege('core_app', oid, 'select') as app
      from pg_class where oid = 'core.newcomer'::regclass`;
    assert.deepEqual({ ...t }, { relrowsecurity: true, relforcerowsecurity: true, anon: false, app: true });
    throw undo;
  }).catch((err) => { if (err !== undo) throw err; });
});

test("schema.sql stops when core_app has more power than it should", async () => {
  const text = await schemaSql();
  for (const [grant, message] of [
    ["alter role core_app bypassrls", /plain login role/], ["alter role core_app createrole", /plain login role/],
    ["grant service_role to core_app", /member of any other role/],
    ["grant usage on schema auth to public", /"auth"/], ["grant usage on schema storage to core_app", /"storage"/], ["create schema loose; grant create on schema loose to public", /"loose"/]
  ]) {
    await assert.rejects(db.admin.begin(async (sql) => {
      await sql.unsafe(grant);
      await sql.unsafe(text);
    }), message, grant);
  }
  const [role] = await db.admin`select rolbypassrls, rolcreaterole from pg_roles where rolname = 'core_app'`;
  assert.deepEqual({ ...role }, { rolbypassrls: false, rolcreaterole: false }, "all of it was rolled back");
});
