/* The storage suite (API.md section 7).

   One suite, two stores: store-local.js (the device) and server/store-pg.mjs
   (Postgres). The operations are written once against the storage interface,
   so two stores that pass this suite must behave the same. Everything the
   operations lean on is pinned here, including the places where JavaScript
   and SQL would naturally disagree (null, ordering, a failed statement inside
   a transaction).

   How to run it

     import test from "node:test";
     import storeContract from "./store-contract.mjs";
     test("store contract", (t) => storeContract(t, makeStore));

   makeStore(shopId, options) may be async.

     makeStore(undefined, { now })       a store for shop "test-shop" over NEW, EMPTY data.
     makeStore("other-shop", { now })    a store for another shop over the SAME data as the
                                         last makeStore(undefined, ...) call.
     options.now                         the clock: () => epoch milliseconds. The store must take
                                         every time it needs from it (the created_at and updated_at
                                         stamps, the rate limit window), never from the machine.

   The suite runs its tests one after another, never side by side.

   What this suite pins that API.md section 7 does not spell out

    1. Rows. A row that comes back holds every field of its table in tables.js, with null for
       the ones not set. It is plain data (JSON.parse(JSON.stringify(row)) gives the same row)
       and a copy: changing it changes nothing in the store.
    2. Ids. insert() makes the id (prefix, underscore, 20 characters from a-z and 2-7) when the
       row has none. A table with no prefix (stock, events, counters, rate, shops) needs the id given.
    3. Stamps. shop_id is always the store's own shop, whatever the row says. created_at and
       updated_at come from the clock. A created_at passed to insert() is kept (sample data is
       dated in the past). update() never changes id, shop_id or created_at.
    4. Defaults. A default applies when the field is missing, undefined or null, on insert and
       on update, so a field with a default is never null. In an update patch, undefined means
       "leave it alone" and null means "clear it".
    5. Misuse rejects with an error that is not one of the operation codes, and writes nothing.
       It is a bug, so CoreOps.call reports it as "server". Misuse is: a table or field that
       tables.js does not list; an operator that does not exist; undefined as a filter value; a
       limit that is not a whole number from 0 up; update, bump or remove on an append-only table;
       lock() outside a tx; and a value that does not fit its field, on insert, in a patch, in a
       guard and in a filter:
         text   a string, with no null byte in it (Postgres can not store one)
         int    a whole number from -2147483648 to 2147483647
         bool   true or false
         time   a whole number of milliseconds, in the years 1 to 9999
         date   a day that exists, as "YYYY-MM-DD"
         json   an object or a list, with no null byte in any text inside it
       null always fits.
    6. find(). No where, or {}, is every row of the shop. null matches null. `ne` also matches
       rows where the field is null. `in: []` matches nothing; null inside `in` matches null.
       gte, gt, lte and lt never match null, and compared with null they match nothing. Rows always come back in a fixed order: the order
       field (null last, whichever way it points; text in plain code point order, so "B" comes
       before "a"), then created_at, oldest first, then id. limit 0 gives nothing.
       A json field can only be asked about null (null, or { ne: null }) and can not be ordered by.
    7. has. The text is anywhere inside the field, whatever the case, accented letters too
       ("GÜE" finds "Los Güeros"). Every character is itself: %, _ and backslash are not
       wildcards, and spaces count. A null field never matches. It goes together with other
       operators and other fields. A search of fewer than 2 characters (its length in JavaScript), a search that is not a
       string, and has on a field that is not text are misuse.
    8. Unique. The clash names the last field of the list: { code: "conflict", field: "pm" } for
       cards (client_id, pm). An id already used gives field "id". update() clashes the same way.
    9. update(). The guard is { field: value | [values] } on any field, and null is a value.
       A json field is replaced whole, never merged, and a guard on one can only be null.
   10. bump(). A null field counts as 0. With no min the result may go below zero. Spending
       (balance_cents, uses_left) passes min 0. There is no max: a refund adds to refunded_cents
       inside a tx, looks at the sum in the row that comes back, and throws when it is more than
       was captured. So a store never refuses that sum itself.
   11. Append-only tables (append: true in tables.js) take insert, get and find. update, bump and
       remove are misuse, whether or not the row is there.
   12. tx(). It resolves to what fn returns and rejects with the very thing fn threw. A nested
       tx is a savepoint: if it throws and the outer catches, only the inner writes are undone.
       After the store itself throws conflict, slot_taken or sold_out inside a tx, and the
       caller catches it, the tx goes on working and can commit. One nested tx at a time.
   13. lock(). Only inside a tx: outside one it is misuse. The key is a text that is not empty.
       Taking the same key again in the same tx, or in a tx nested in it, does nothing and never
       waits. Two txs that take the same key run one after the other, and the second reads what
       the first one wrote.
   14. reserve(). All or nothing. Rows of one call count against each other. `exclusive` is
       set by the store: true when capacity is 1. The check is the plain sum from section 7,
       against the new row's capacity. Rows may point at bookings that do not exist: a store
       does not check references. A row with no resource_id, start_at or end_at, one that does not
       end after it starts, and units or capacity below 1 are misuse.
   15. release() never touches a row with no booking_id (a block), whatever it is given.
   16. takeStock(). Lines for the same item add up. Every short item is listed once, with what
       is left now. qty must be a whole number above zero. Other fields on a line are ignored.
       takeStock and giveStock never change sold_out.
   17. hit(). A fixed window that starts at the first hit and lasts windowSeconds. A hit at
       exactly start + windowSeconds starts a new window.
   18. Two shops may use the same resource id, item id, counter name, limiter key and unique
       value. Neither sees or blocks the other.

   Not pinned: what remove, release, lock, takeStock and giveStock resolve to; whether the shops
   table already holds the shop's own row in a fresh store; what insert() or update() does with a
   reservation that overlaps another one (Postgres may answer slot_taken, the device may not look).
   Time is only ever taken with reserve(). */

import { strict as assert } from "node:assert";
import "../tables.js";

const T = globalThis.CoreTables;

const SHOP = "test-shop";
const OTHER = "other-shop";
const T0 = 1798761600000; // 2027-01-01T00:00:00.000Z
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const METHODS = ["tx", "get", "find", "insert", "update", "bump", "remove", "reserve", "release", "takeStock", "giveStock", "next", "lock", "hit"];

/* The codes an operation may answer with (API.md section 9). A misuse of the store is not one of them. */
const OP_CODES = [
  "bad_request", "not_found", "mixed_lines", "closed", "too_soon", "too_far", "out_of_area", "slot_taken", "sold_out",
  "min_order", "max_order", "paused", "code_invalid", "gift_invalid", "gift_empty", "no_credit", "payment_failed",
  "needs_action", "expired", "not_allowed", "sign_in", "rate_limited", "conflict", "not_ready", "server"
];

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/* A well-formed id that sorts by n (0 to 25): id("bk", 1) < id("bk", 2). */
function id(prefix, n) {
  return prefix + "_" + "a".repeat(19) + LETTERS[n];
}
const CL = (n) => id("cl", n);
const BK = (n) => id("bk", n);
const VC = (n) => id("vc", n);

/* A believable row for every table. The suite fails if tables.js gains a table that is not here. */
const SAMPLE = {
  shops: { config: { name: "Test shop", tz: "America/Los_Angeles" } },
  staff: { email: "owner@example.com", name: "Sam Owner", role: "owner" },
  clients: { name: "Ana Diaz", email: "Ana@Example.com", email_lc: "ana@example.com", phone: "+1 714 555 0100", phone_digits: "17145550100", prefs: { "no-scent": true } },
  vehicles: { client_id: CL(1), year: 2021, make: "Toyota", model: "Tacoma", color: "White", plate: "7ABC123", size: "truck" },
  cards: { client_id: CL(1), pm: "pm_demo_one", brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030 },
  client_notes: { client_id: CL(1), body: "Prefers mornings." },
  photos: { client_id: CL(1), kind: "before", path: CL(1) + "/one.jpg", width: 1280, height: 960, to_client: true },
  bookings: { ref: "A1B2", client_id: CL(1), contact: { name: "Ana Diaz" }, mode: "appointment", start_at: T0 + HOUR, end_at: T0 + 2 * HOUR, resource_id: "r-ana", lines: [{ id: "skin-fade", qty: 1 }] },
  reservations: { resource_id: "r-ana", start_at: T0 + HOUR, end_at: T0 + 2 * HOUR, booking_id: BK(1) },
  orders: { number: 12, day: "2027-01-01", client_id: CL(1), pickup_at: T0 + HOUR, lines: [{ id: "al-pastor", qty: 2 }] },
  purchases: { client_id: CL(1), kind: "gift", detail: { amountCents: 5000 } },
  payments: { client_id: CL(1), booking_id: BK(1), kind: "deposit", mode: "pay", amount_cents: 2250 },
  refunds: { payment_id: id("py", 1), amount_cents: 500, reason: "Asked by the customer" },
  stock: { left: 12 },
  vouchers: { kind: "gift", code_hint: "7K2M", initial_cents: 5000, balance_cents: 5000 },
  voucher_moves: { voucher_id: VC(1), delta_cents: -1500, reason: "Used on an order" },
  credits: { client_id: CL(1), service_id: "session", delta: 5, reason: "pack" },
  memberships: { client_id: CL(1), plan_id: "monthly", status: "active" },
  code_uses: { code: "FIRST10", client_id: CL(1), email_lc: "ana@example.com" },
  form_answers: { client_id: CL(1), form_id: "intake", version: 1, answers: { allergies: "none" } },
  waits: { client_id: CL(1), contact: { name: "Ana Diaz" }, lines: [{ id: "skin-fade", qty: 1 }], day: "2027-01-02", resource_id: "r-ana" },
  messages: { to_email: "ana@example.com", template: "booking_confirmed", data: { ref: "A1B2" } },
  sessions: { kind: "client", subject_id: CL(1), expires_at: T0 + HOUR },
  audit: { staff_id: id("st", 1), action: "refund", target: id("py", 1), detail: { cents: 500 } },
  events: { type: "payment_intent.succeeded" },
  counters: { value: 3 },
  rate: { window_start: T0, count: 1 }
};

/* Ids for the tables whose id is not random. */
const NATURAL_ID = { shops: SHOP, stock: "al-pastor", events: "evt_test_1", counters: "order:2027-01-01", rate: "op:book.start:203.0.113.7" };

function makeClock(start) {
  let t = start === undefined ? T0 : start;
  return {
    now: () => t,
    advance(ms) { t += ms; return t; }
  };
}

function sampleId(table, n) {
  const prefix = T.tables[table].prefix;
  return prefix ? id(prefix, n === undefined ? 1 : n) : NATURAL_ID[table];
}

/* The sample row of a table without the fields that must be unique, so it can be inserted many times. */
function plain(table) {
  const row = Object.assign({}, SAMPLE[table]);
  for (const list of T.tables[table].unique || []) {
    for (const field of list) delete row[field];
  }
  return row;
}

/* The row a store must give back after insert(table, given) at time `at`. */
function expected(table, given, at, shop) {
  const row = {};
  for (const field of Object.keys(T.fields(table))) row[field] = null;
  Object.assign(row, JSON.parse(JSON.stringify(T.tables[table].defaults || {})), given);
  row.shop_id = shop || SHOP;
  row.created_at = at;
  row.updated_at = at;
  return row;
}

/* Run fn and give back what it threw. */
async function thrown(fn, label) {
  try {
    await fn();
  } catch (err) {
    return err;
  }
  assert.fail((label || "the call") + " should have thrown");
}

/* A misuse of the store: it rejects, and not with a code a customer would be shown. */
async function misuse(fn, label) {
  const err = await thrown(fn, label);
  assert.ok(err instanceof Error, label + ": should throw an Error");
  assert.ok(!OP_CODES.includes(err.code), label + ": a misuse must not look like " + err.code);
}

async function throwsCode(fn, code, label) {
  const err = await thrown(fn, label);
  assert.equal(err && err.code, code, (label || "the call") + ": error code");
  return err;
}

const ids = (rows) => rows.map((r) => r.id);
const idSet = (rows) => ids(rows).sort();

/* Everything in the store, table by table. find() has a fixed order, so two snapshots can be compared. */
async function snapshot(store) {
  const out = {};
  for (const table of T.names) out[table] = await store.find(table);
  return out;
}

export default async function storeContract(t, makeStore) {
  assert.equal(typeof makeStore, "function", "storeContract(t, makeStore): makeStore is missing");

  // node:test calls a subtest t.test; Deno calls it t.step.
  const step = (name, fn) => (typeof t.test === "function" ? t.test(name, fn) : t.step(name, fn));

  /* Every test gets its own empty data and its own clock. */
  const run = (name, fn) => step(name, async () => {
    const clock = makeClock();
    const store = await makeStore(undefined, { now: clock.now });
    const other = () => makeStore(OTHER, { now: clock.now });
    await fn(store, clock, other);
  });

  /* ---------- the shape of a store ---------- */

  await run("the sample rows cover every table in tables.js", async () => {
    assert.deepEqual(Object.keys(SAMPLE).sort(), T.names.slice().sort());
  });

  await run("a store has every method, and so does tx", async (store) => {
    for (const m of METHODS) assert.equal(typeof store[m], "function", "store." + m + " is missing");
    await store.tx(async (tx) => {
      for (const m of METHODS) assert.equal(typeof tx[m], "function", "tx." + m + " is missing");
    });
  });

  await run("a new store is empty", async (store) => {
    for (const table of T.names) {
      if (table === "shops") continue; // a store may keep its own shop row from the start
      assert.deepEqual(await store.find(table), [], table + " should be empty");
      assert.equal(await store.get(table, sampleId(table)), null, table + ": get on nothing");
    }
  });

  /* ---------- insert ---------- */

  await run("insert: stamps the row, fills the defaults and gives back every field", async (store) => {
    for (const table of T.names) {
      if (table === "shops") continue;
      const given = Object.assign({ id: sampleId(table) }, SAMPLE[table]);
      const row = await store.insert(table, given);
      assert.deepEqual(row, expected(table, given, T0), table + ": the row insert gives back");
      assert.deepEqual(await store.get(table, given.id), row, table + ": the row read back");
      assert.deepEqual(JSON.parse(JSON.stringify(row)), row, table + ": a row is plain data");
      assert.deepEqual(await store.find(table), [row], table + ": find");
    }
  });

  await run("insert: makes the id when none is given, except where the id means something", async (store) => {
    for (const table of T.names) {
      const prefix = T.tables[table].prefix;
      if (!prefix) continue;
      const second = plain(table);
      if (table === "reservations") second.resource_id = "r-bo"; // not the same chair at the same time
      const one = await store.insert(table, plain(table));
      const two = await store.insert(table, second);
      assert.match(one.id, new RegExp("^" + prefix + "_[a-z2-7]{20}$"), table + ": the id made");
      assert.notEqual(one.id, two.id, table + ": two rows, two ids");
      assert.deepEqual(await store.get(table, one.id), one, table + ": read back by the id made");
    }
    for (const table of ["stock", "events", "counters", "rate"]) {
      await misuse(() => store.insert(table, Object.assign({}, SAMPLE[table])), table + " with no id");
      assert.deepEqual(await store.find(table), [], table + ": nothing written");
    }
  });

  await run("insert: a default applies to a missing, undefined or null field; a given value wins", async (store) => {
    const a = await store.insert("bookings", { id: BK(1), status: undefined, party_size: null, extras: null, note: undefined, sample: null });
    assert.equal(a.status, "pending");
    assert.equal(a.party_size, 1);
    assert.deepEqual(a.extras, []);
    assert.equal(a.source, "site");
    assert.equal(a.sample, false);
    assert.equal(a.note, null, "undefined on a field with no default is null");

    const b = await store.insert("bookings", { id: BK(2), status: "confirmed", party_size: 4, source: "console", extras: [{ name: "Wax", cents: 500 }], sample: true });
    assert.equal(b.status, "confirmed");
    assert.equal(b.party_size, 4);
    assert.equal(b.source, "console");
    assert.deepEqual(b.extras, [{ name: "Wax", cents: 500 }]);
    assert.equal(b.sample, true);

    const zero = await store.insert("payments", { id: id("py", 1), amount_cents: 0, off_session: false, currency: "" });
    assert.equal(zero.amount_cents, 0, "0 is a value, not a missing one");
    assert.equal(zero.off_session, false);
    assert.equal(zero.currency, "", "an empty text is a value, not a missing one");
  });

  await run("insert: the store keeps its own copy of the row", async (store) => {
    const given = { id: CL(1), name: "Ana", tags: ["vip"] };
    const row = await store.insert("clients", given);
    given.name = "Changed after";
    given.tags.push("changed after");
    row.name = "Changed on the copy";
    row.tags.push("changed on the copy");
    const read = await store.get("clients", CL(1));
    assert.equal(read.name, "Ana");
    assert.deepEqual(read.tags, ["vip"]);
    read.tags.push("changed on a read");
    assert.deepEqual((await store.get("clients", CL(1))).tags, ["vip"]);
    const [found] = await store.find("clients", { id: CL(1) });
    found.tags.push("changed on a find");
    assert.deepEqual((await store.get("clients", CL(1))).tags, ["vip"]);

    // A default is copied for each row, never shared between rows.
    const two = await store.insert("clients", { id: CL(2), name: "Bo" });
    two.tags.push("x");
    const three = await store.insert("clients", { id: CL(3), name: "Cy" });
    assert.deepEqual(three.tags, []);
    assert.deepEqual((await store.get("clients", CL(2))).tags, []);
  });

  await run("insert: shop_id is the store's own shop; a created_at that is given is kept", async (store, clock, other) => {
    const row = await store.insert("clients", { id: CL(1), shop_id: "someone-else", created_at: T0 - 5 * DAY, name: "Ana" });
    assert.equal(row.shop_id, SHOP);
    assert.equal(row.created_at, T0 - 5 * DAY);
    assert.equal((await store.get("clients", CL(1))).shop_id, SHOP);
    assert.equal(await (await other()).get("clients", CL(1)), null);
  });

  await run("insert: an id that is taken is a conflict on id", async (store) => {
    await store.insert("clients", { id: CL(1), name: "Ana" });
    const err = await throwsCode(() => store.insert("clients", { id: CL(1), name: "Someone else" }), "conflict", "second insert");
    assert.equal(err.field, "id");
    assert.equal((await store.get("clients", CL(1))).name, "Ana");

    // This is how a webhook that arrives twice is dropped.
    await store.insert("events", { id: "evt_1", type: "payment_intent.succeeded" });
    const again = await throwsCode(() => store.insert("events", { id: "evt_1", type: "payment_intent.succeeded" }), "conflict", "replayed event");
    assert.equal(again.field, "id");
    assert.equal((await store.find("events")).length, 1);
  });

  /* ---------- tables and fields that do not exist ---------- */

  await run("a table that tables.js does not list is refused", async (store) => {
    for (const table of ["nope", "", "clients; drop table clients", "clients --", "Clients", "constructor", "__proto__"]) {
      const label = "table " + JSON.stringify(table);
      await misuse(() => store.get(table, "x"), label + ": get");
      await misuse(() => store.find(table, {}), label + ": find");
      await misuse(() => store.insert(table, { id: "x" }), label + ": insert");
      await misuse(() => store.update(table, "x", {}), label + ": update");
      await misuse(() => store.bump(table, "x", "value", 1), label + ": bump");
      await misuse(() => store.remove(table, "x"), label + ": remove");
    }
    // The real table is unharmed.
    await store.insert("clients", { id: CL(1), name: "Ana" });
    assert.equal((await store.find("clients")).length, 1);
  });

  await run("a field that tables.js does not list is refused, and nothing is written", async (store) => {
    await misuse(() => store.insert("clients", { id: CL(1), name: "Ana", nickname: "A" }), "insert with an unknown field");
    assert.equal(await store.get("clients", CL(1)), null);

    await store.insert("clients", { id: CL(1), name: "Ana" });
    await misuse(() => store.update("clients", CL(1), { name: "Changed", nickname: "A" }), "update with an unknown field");
    assert.equal((await store.get("clients", CL(1))).name, "Ana");

    await misuse(() => store.update("clients", CL(1), { name: "Changed" }, { nickname: "A" }), "a guard on an unknown field");
    assert.equal((await store.get("clients", CL(1))).name, "Ana");

    await misuse(() => store.find("clients", { nickname: "A" }), "find on an unknown field");
    await misuse(() => store.find("clients", {}, { order: "nickname" }), "order by an unknown field");
    await misuse(() => store.find("clients", {}, { order: "-nickname" }), "order by an unknown field, backwards");
    await misuse(() => store.bump("clients", CL(1), "nickname", 1), "bump an unknown field");
    await misuse(() => store.bump("clients", CL(1), "name", 1), "bump a text field");

    // A field of another table is unknown here.
    await misuse(() => store.insert("clients", { id: CL(2), name: "Bo", booking_id: BK(1) }), "a field of another table");
    assert.equal(await store.get("clients", CL(2)), null);
  });

  /* ---------- values ---------- */

  await run("time values come back as the exact whole numbers that went in", async (store) => {
    const times = [0, 1, T0 - 1, T0 + 123, T0 + 999, 4102444800000];
    for (let i = 0; i < times.length; i++) {
      const at = times[i];
      const row = await store.insert("bookings", { id: BK(i), start_at: at, end_at: at + 1, hold_until: at });
      for (const got of [row, await store.get("bookings", BK(i))]) {
        assert.equal(got.start_at, at, "start_at for " + at);
        assert.equal(got.end_at, at + 1, "end_at for " + at);
        assert.equal(got.hold_until, at, "hold_until for " + at);
        assert.equal(typeof got.start_at, "number");
        assert.ok(Number.isInteger(got.start_at));
        assert.ok(Number.isInteger(got.created_at) && Number.isInteger(got.updated_at), "the stamps are whole numbers");
      }
    }
    const moved = await store.update("bookings", BK(0), { start_at: T0 + 7 });
    assert.equal(moved.start_at, T0 + 7);
    assert.deepEqual(ids(await store.find("bookings", { start_at: T0 + 7 })), [BK(0)], "found by the exact time");
  });

  await run("json values come back whole, however deep", async (store) => {
    const quote = {
      ok: true,
      kind: "booking",
      lines: [{ id: "skin-fade", name: "Skin fade \"extra\" \\ fine", qty: 1, unitCents: 4500, options: ["Beard lineup"], variants: [] }],
      totals: { subtotalCents: 4500, taxCents: 0, tipCents: 675, ratio: 2.5, below: -7, big: 123456789012 },
      policy: { type: "deposit", cancelBy: null, sentences: { now: "You pay $22.50 now.", later: "Line one\nLine two", cancel: "" } },
      deep: { a: { b: { c: { d: [1, [2, [3, [4, { e: "f" }]]]] } } } },
      names: ["Taquería Los Güeros", "日本語", "naïve café"],
      "a key with spaces": true,
      empty: { list: [], map: {} },
      flags: [true, false, null]
    };
    const lines = [{ id: "al-pastor", qty: 2, options: [], variants: { size: "large" }, note: "" }, { id: "agua", qty: 1 }];
    const row = await store.insert("bookings", { id: BK(1), quote, lines, answers: {}, extras: [] });
    for (const got of [row, await store.get("bookings", BK(1)), (await store.find("bookings"))[0]]) {
      assert.deepEqual(got.quote, quote);
      assert.deepEqual(got.lines, lines);
      assert.deepEqual(got.answers, {}, "an empty object is not null");
      assert.deepEqual(got.extras, [], "an empty list is not null");
      assert.equal(got.address, null);
    }

    // update replaces a json value whole. It never merges into the old one.
    const after = await store.update("bookings", BK(1), { quote: { ok: false }, answers: { plate: "7ABC123" } });
    assert.deepEqual(after.quote, { ok: false });
    assert.deepEqual((await store.get("bookings", BK(1))).quote, { ok: false });
    assert.deepEqual(after.answers, { plate: "7ABC123" });

    // A json field set to null is null, and is found as null.
    const cleared = await store.update("bookings", BK(1), { quote: null });
    assert.equal(cleared.quote, null);
    assert.deepEqual(ids(await store.find("bookings", { quote: null })), [BK(1)]);
  });

  await run("text, whole numbers, true and false, and dates keep their type", async (store) => {
    const order = await store.insert("orders", { id: id("od", 1), number: 7, day: "2026-12-31", note: "", status: "received", sample: true });
    for (const got of [order, await store.get("orders", id("od", 1))]) {
      assert.equal(got.number, 7);
      assert.equal(typeof got.number, "number");
      assert.equal(got.day, "2026-12-31", "a date is the text YYYY-MM-DD");
      assert.equal(got.note, "", "an empty text stays an empty text");
      assert.equal(got.sample, true);
    }
    const pay = await store.insert("payments", { id: id("py", 1), amount_cents: 5000000, off_session: false });
    assert.equal(pay.amount_cents, 5000000);
    assert.equal(typeof pay.amount_cents, "number");
    assert.equal(pay.off_session, false);
    assert.equal(typeof pay.off_session, "boolean");

    const credit = await store.insert("credits", { id: id("cr", 1), client_id: CL(1), service_id: "session", delta: -3 });
    assert.equal((await store.get("credits", credit.id)).delta, -3);

    const text = "Güeros \"quoted\" 'single' \\ back\nnew line; drop table -- 日本";
    const note = await store.insert("client_notes", { id: id("nt", 1), client_id: CL(1), body: text });
    assert.equal((await store.get("client_notes", note.id)).body, text);
  });

  await run("a value that does not fit its field is refused, and nothing is written", async (store) => {
    const wrong = [
      ["clients", "name", [5, true, {}, ["Ana"], "Ana\u0000", new Date(T0)]],
      ["bookings", "party_size", ["2", 1.5, NaN, Infinity, 2147483648, -2147483649, true, {}]],
      ["bookings", "sample", ["yes", 1, 0, {}]],
      ["bookings", "start_at", ["2027-01-01T00:00:00Z", new Date(T0), T0 + 0.5, NaN, Infinity, 1e18, true]],
      ["orders", "day", ["2027-1-1", "2027-02-30", "01/02/2027", "", "today", T0, "2027-01-01T00:00:00Z", "0000-00-00"]],
      ["bookings", "answers", ["text", 5, true, { plate: "a\u0000b" }, { "a\u0000b": 1 }]]
    ];
    for (const [table, field, values] of wrong) {
      const made = await store.insert(table, { id: sampleId(table) });
      for (const value of values) {
        const label = table + "." + field + " = " + (JSON.stringify(value) || String(value));
        await misuse(() => store.insert(table, { id: sampleId(table, 2), [field]: value }), "insert " + label);
        assert.equal(await store.get(table, sampleId(table, 2)), null, label + ": no row was written");
        await misuse(() => store.update(table, made.id, { [field]: value }), "update " + label);
        await misuse(() => store.find(table, { [field]: value }), "find " + label);
        await misuse(() => store.find(table, { [field]: { ne: value } }), "find with an operator " + label);
        await misuse(() => store.find(table, { [field]: { in: [null, value] } }), "find with a list " + label);
        await misuse(() => store.update(table, made.id, {}, { [field]: [value] }), "a guard " + label);
      }
      assert.deepEqual(await store.get(table, made.id), made, table + "." + field + ": the row is as it was");
      await store.remove(table, made.id);
    }
    const edge = await store.insert("bookings", { id: BK(1), party_size: 2147483647, moves: -2147483648, start_at: -1 });
    assert.deepEqual([edge.party_size, edge.moves, edge.start_at], [2147483647, -2147483648, -1], "the largest and smallest whole numbers, and a time before 1970");
  });

  /* ---------- get ---------- */

  await run("get: one row by id, or null", async (store) => {
    await store.insert("clients", { id: CL(1), name: "Ana" });
    assert.equal((await store.get("clients", CL(1))).name, "Ana");
    assert.equal(await store.get("clients", CL(2)), null);
    assert.equal(await store.get("clients", null), null, "no id, no row");
    assert.equal(await store.get("clients", undefined), null, "no id, no row");
    assert.equal(await store.get("bookings", CL(1)), null, "an id from another table");
  });

  /* ---------- find ---------- */

  async function fiveBookings(store) {
    const rows = [
      { id: BK(1), status: "pending", start_at: T0 + 1 * HOUR, party_size: 2, resource_id: "r-a", hold_until: T0 + 10 * MIN },
      { id: BK(2), status: "confirmed", start_at: T0 + 2 * HOUR, party_size: 4, resource_id: "r-a" },
      { id: BK(3), status: "confirmed", start_at: T0 + 3 * HOUR, party_size: 2, resource_id: "r-b", sample: true },
      { id: BK(4), status: "cancelled", start_at: T0 + 4 * HOUR, party_size: 6, resource_id: "r-b" },
      { id: BK(5), status: "done", start_at: null, party_size: 1, resource_id: null }
    ];
    for (const row of rows) await store.insert("bookings", row);
  }
  const bks = (...ns) => ns.map(BK);

  await run("find: no filter is every row; a value must match exactly", async (store) => {
    await fiveBookings(store);
    assert.deepEqual(ids(await store.find("bookings")), bks(1, 2, 3, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", {})), bks(1, 2, 3, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", {}, {})), bks(1, 2, 3, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", { status: "confirmed" })), bks(2, 3));
    assert.deepEqual(ids(await store.find("bookings", { status: "Confirmed" })), [], "text is matched exactly");
    assert.deepEqual(ids(await store.find("bookings", { party_size: 2 })), bks(1, 3));
    assert.deepEqual(ids(await store.find("bookings", { sample: true })), bks(3));
    assert.deepEqual(ids(await store.find("bookings", { sample: false })), bks(1, 2, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", { start_at: T0 + 2 * HOUR })), bks(2));
    assert.deepEqual(ids(await store.find("bookings", { id: BK(4) })), bks(4));
    assert.deepEqual(ids(await store.find("bookings", { status: "nothing like it" })), []);
  });

  await run("find: null matches null, and only null", async (store) => {
    await fiveBookings(store);
    assert.deepEqual(ids(await store.find("bookings", { resource_id: null })), bks(5));
    assert.deepEqual(ids(await store.find("bookings", { start_at: null })), bks(5));
    assert.deepEqual(ids(await store.find("bookings", { hold_until: null })), bks(2, 3, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", { status: null })), []);
  });

  await run("find: every field of the filter must match", async (store) => {
    await fiveBookings(store);
    assert.deepEqual(ids(await store.find("bookings", { status: "confirmed", resource_id: "r-b" })), bks(3));
    assert.deepEqual(ids(await store.find("bookings", { status: "confirmed", resource_id: "r-b", party_size: 4 })), []);
    assert.deepEqual(ids(await store.find("bookings", { resource_id: "r-a", start_at: { gt: T0 + HOUR } })), bks(2));
  });

  await run("find: in", async (store) => {
    await fiveBookings(store);
    assert.deepEqual(ids(await store.find("bookings", { status: { in: ["pending", "done"] } })), bks(1, 5));
    assert.deepEqual(ids(await store.find("bookings", { party_size: { in: [4, 6] } })), bks(2, 4));
    assert.deepEqual(ids(await store.find("bookings", { id: { in: [BK(1), BK(5), id("bk", 20)] } })), bks(1, 5));
    assert.deepEqual(ids(await store.find("bookings", { status: { in: ["confirmed"] } })), bks(2, 3));
    assert.deepEqual(ids(await store.find("bookings", { status: { in: [] } })), [], "an empty list matches nothing");
    assert.deepEqual(ids(await store.find("bookings", { resource_id: { in: ["r-a", null] } })), bks(1, 2, 5), "null in the list matches null");
    assert.deepEqual(ids(await store.find("bookings", { resource_id: { in: [null] } })), bks(5));
  });

  await run("find: gte, gt, lte, lt, and never a null", async (store) => {
    await fiveBookings(store);
    const at2 = T0 + 2 * HOUR;
    assert.deepEqual(ids(await store.find("bookings", { start_at: { gte: at2 } })), bks(2, 3, 4));
    assert.deepEqual(ids(await store.find("bookings", { start_at: { gt: at2 } })), bks(3, 4));
    assert.deepEqual(ids(await store.find("bookings", { start_at: { lte: at2 } })), bks(1, 2));
    assert.deepEqual(ids(await store.find("bookings", { start_at: { lt: at2 } })), bks(1));
    assert.deepEqual(ids(await store.find("bookings", { start_at: { gte: at2, lt: T0 + 4 * HOUR } })), bks(2, 3));
    assert.deepEqual(ids(await store.find("bookings", { start_at: { gt: T0, lte: T0 + HOUR } })), bks(1));
    assert.deepEqual(ids(await store.find("bookings", { start_at: { lt: T0 + 100 * HOUR } })), bks(1, 2, 3, 4), "a null time is not before anything");
    assert.deepEqual(ids(await store.find("bookings", { start_at: { gte: 0 } })), bks(1, 2, 3, 4), "a null time is not after anything");
    assert.deepEqual(ids(await store.find("bookings", { party_size: { gt: 2 } })), bks(2, 4));
    assert.deepEqual(ids(await store.find("bookings", { party_size: { lte: 2 } })), bks(1, 3, 5));
    for (const op of ["gte", "gt", "lte", "lt"]) assert.deepEqual(await store.find("bookings", { start_at: { [op]: null } }), [], op + " null matches nothing");
    // This is how stale holds are found: a booking with no hold_until is never one of them.
    assert.deepEqual(ids(await store.find("bookings", { status: "pending", hold_until: { lt: T0 + HOUR } })), bks(1));
    assert.deepEqual(ids(await store.find("bookings", { hold_until: { lt: T0 + HOUR } })), bks(1));
  });

  await run("find: ne also matches a null", async (store) => {
    await fiveBookings(store);
    assert.deepEqual(ids(await store.find("bookings", { status: { ne: "confirmed" } })), bks(1, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", { resource_id: { ne: "r-a" } })), bks(3, 4, 5), "a null is not r-a");
    assert.deepEqual(ids(await store.find("bookings", { resource_id: { ne: null } })), bks(1, 2, 3, 4));
    assert.deepEqual(ids(await store.find("bookings", { hold_until: { ne: null } })), bks(1));
    assert.deepEqual(ids(await store.find("bookings", { start_at: { gte: T0 + HOUR, ne: T0 + 2 * HOUR } })), bks(1, 3, 4));
    assert.deepEqual(ids(await store.find("bookings", { party_size: { ne: 2 } })), bks(2, 4, 5));
  });

  await run("find: dates filter and sort as dates", async (store) => {
    await store.insert("orders", { id: id("od", 1), day: "2026-12-31", number: 9 });
    await store.insert("orders", { id: id("od", 2), day: "2027-01-01", number: 1 });
    await store.insert("orders", { id: id("od", 3), day: "2027-01-02", number: 1 });
    const od = (...ns) => ns.map((n) => id("od", n));
    assert.deepEqual(ids(await store.find("orders", { day: "2027-01-01" })), od(2));
    assert.deepEqual(ids(await store.find("orders", { day: { gte: "2027-01-01" } })), od(2, 3));
    assert.deepEqual(ids(await store.find("orders", { day: { gte: "2026-12-31", lt: "2027-01-02" } })), od(1, 2));
    assert.deepEqual(ids(await store.find("orders", {}, { order: "-day" })), od(3, 2, 1));
  });

  await run("find: order, either way, with null last", async (store) => {
    await fiveBookings(store);
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "start_at" })), bks(1, 2, 3, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "-start_at" })), bks(4, 3, 2, 1, 5), "null is last going down too");
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "-id" })), bks(5, 4, 3, 2, 1));
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "resource_id" })), bks(1, 2, 3, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "-resource_id" })), bks(3, 4, 1, 2, 5));
    // Equal values keep a fixed order: oldest first, then by id.
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "party_size" })), bks(5, 1, 3, 2, 4));
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "-party_size" })), bks(4, 2, 1, 3, 5));
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "status" })), bks(4, 2, 3, 5, 1));
  });

  await run("find: with no order, and between equal rows, oldest first and then by id", async (store, clock) => {
    await store.insert("clients", { id: CL(9), name: "same" });
    await store.insert("clients", { id: CL(3), name: "same" });
    clock.advance(1000);
    await store.insert("clients", { id: CL(5), name: "same" });
    await store.insert("clients", { id: CL(1), name: "same" });
    const want = [CL(3), CL(9), CL(1), CL(5)];
    assert.deepEqual(ids(await store.find("clients")), want);
    assert.deepEqual(ids(await store.find("clients", { name: "same" })), want);
    assert.deepEqual(ids(await store.find("clients", {}, { order: "name" })), want);
    assert.deepEqual(ids(await store.find("clients", {}, { order: "-name" })), want);
    assert.deepEqual(ids(await store.find("clients", {}, { order: "created_at" })), want);
    assert.deepEqual(ids(await store.find("clients", {}, { order: "-created_at" })), [CL(1), CL(5), CL(3), CL(9)]);
    assert.deepEqual(ids(await store.find("clients", {}, { limit: 1 })), [CL(3)]);
  });

  await run("find: text sorts in plain code point order", async (store) => {
    const names = ["bob", "Alice", "alice", "Bob", "Zed", "ámbar", "10", "9"];
    for (let i = 0; i < names.length; i++) await store.insert("clients", { id: CL(i), name: names[i] });
    const sorted = ["10", "9", "Alice", "Bob", "Zed", "alice", "bob", "ámbar"];
    assert.deepEqual((await store.find("clients", {}, { order: "name" })).map((r) => r.name), sorted);
    assert.deepEqual((await store.find("clients", {}, { order: "-name" })).map((r) => r.name), sorted.slice().reverse());
  });

  await run("find: limit", async (store) => {
    await fiveBookings(store);
    assert.deepEqual(ids(await store.find("bookings", {}, { limit: 2 })), bks(1, 2));
    assert.deepEqual(ids(await store.find("bookings", {}, { order: "-start_at", limit: 3 })), bks(4, 3, 2));
    assert.deepEqual(ids(await store.find("bookings", { status: { ne: "cancelled" } }, { order: "-start_at", limit: 2 })), bks(3, 2));
    assert.deepEqual(ids(await store.find("bookings", {}, { limit: 50 })), bks(1, 2, 3, 4, 5));
    assert.deepEqual(ids(await store.find("bookings", {}, { limit: 0 })), [], "limit 0 is no rows, not every row");
    assert.deepEqual(ids(await store.find("bookings", { status: "confirmed" }, { limit: 1 })), bks(2));
  });

  await run("find: a filter the store does not understand is refused, never ignored", async (store) => {
    await fiveBookings(store);
    await misuse(() => store.find("bookings", { status: { like: "conf%" } }), "an operator that does not exist");
    await misuse(() => store.find("bookings", { status: { in: ["confirmed"], nope: 1 } }), "a made-up operator beside a real one");
    await misuse(() => store.find("bookings", { client_id: undefined }), "undefined as a value");
    await misuse(() => store.find("bookings", { client_id: { in: undefined } }), "undefined as a list");
    await misuse(() => store.find("bookings", { client_id: { in: "bk" } }), "a list that is not a list");
    await misuse(() => store.find("bookings", { client_id: { ne: undefined } }), "undefined beside an operator");
    await misuse(() => store.find("bookings", { client_id: {} }), "an empty operator object");
    for (const limit of [-1, 1.5, "2", NaN]) await misuse(() => store.find("bookings", {}, { limit }), "limit " + limit);
  });

  await run("find: a json field can only be asked about null", async (store) => {
    await store.insert("bookings", { id: BK(1), quote: { ok: true } });
    await store.insert("bookings", { id: BK(2) });
    assert.deepEqual(ids(await store.find("bookings", { quote: null })), bks(2));
    assert.deepEqual(ids(await store.find("bookings", { quote: { ne: null } })), bks(1));
    await misuse(() => store.find("bookings", { quote: { ok: true } }), "a json value as a filter");
    await misuse(() => store.find("bookings", { extras: [] }), "a list as a filter");
    await misuse(() => store.find("bookings", { quote: { ne: { ok: true } } }), "ne on a json value");
    await misuse(() => store.find("bookings", { quote: { in: [null] } }), "in on a json field");
    await misuse(() => store.find("bookings", { quote: { gt: 1 } }), "gt on a json field");
    await misuse(() => store.find("bookings", {}, { order: "quote" }), "order by a json field");
    await misuse(() => store.update("bookings", BK(1), { note: "x" }, { quote: { ok: true } }), "a guard on a json value");
    assert.equal((await store.update("bookings", BK(2), { note: "x" }, { quote: null })).note, "x", "a guard on a json field that is null");
    assert.equal(await store.update("bookings", BK(1), { note: "x" }, { quote: null }), null);
  });

  await run("find: has looks inside a text field, whatever the case", async (store) => {
    const names = ["Ana Diaz", "ANABEL Ruiz", "Joana", "Los Güeros", "50% off", "50 off", "snake_case", "snakeXcase", "back\\slash", "it's \"quoted\"", null, ""];
    for (let i = 0; i < names.length; i++) await store.insert("clients", { id: CL(i), name: names[i], phone_digits: "714555010" + i });
    const find = async (text, more) => (await store.find("clients", Object.assign({ name: { has: text } }, more))).map((r) => r.name);

    for (const text of ["ana", "ANA", "aNa"]) assert.deepEqual(await find(text), ["Ana Diaz", "ANABEL Ruiz", "Joana"], text);
    assert.deepEqual(await find("Ana Diaz"), ["Ana Diaz"], "the whole text");
    assert.deepEqual(await find("a d"), ["Ana Diaz"], "a space is a character like any other");
    assert.deepEqual(await find("GÜE"), ["Los Güeros"], "accented letters have a case too");
    assert.deepEqual(await find("gue"), [], "an accented letter is not the plain one");
    assert.deepEqual(await find("zz"), []);

    // Nothing in the search is a wildcard.
    assert.deepEqual(await find("0%"), ["50% off"]);
    assert.deepEqual(await find("%%"), []);
    assert.deepEqual(await find("e_c"), ["snake_case"]);
    assert.deepEqual(await find("__"), []);
    assert.deepEqual(await find("k\\s"), ["back\\slash"]);
    assert.deepEqual(await find("\\\\"), [], "two backslashes are two backslashes");
    assert.deepEqual(await find("\\%"), []);
    assert.deepEqual(await find("t's \"Q"), ["it's \"quoted\""]);
    assert.deepEqual(await find(".*"), []);

    // Together with other operators and fields, an order and a limit.
    assert.deepEqual(await find("ana", { phone_digits: { has: "0101" } }), ["ANABEL Ruiz"]);
    assert.deepEqual((await store.find("clients", { name: { has: "ana", ne: "Joana" } })).map((r) => r.name), ["Ana Diaz", "ANABEL Ruiz"]);
    assert.deepEqual((await store.find("clients", { name: { has: "ana" } }, { order: "-name", limit: 2 })).map((r) => r.name), ["Joana", "Ana Diaz"]);
    assert.deepEqual(ids(await store.find("clients", { id: { has: CL(3).slice(-2).toUpperCase() } })), [CL(3)], "id is a text field too");
  });

  await run("find: has is refused where it makes no sense", async (store) => {
    await fiveBookings(store);
    for (const text of ["", "a", "%", " "]) await misuse(() => store.find("bookings", { note: { has: text } }), "a search of " + text.length + " characters");
    for (const text of [null, undefined, 12, true, ["ana"], {}]) await misuse(() => store.find("bookings", { note: { has: text } }), "has with " + JSON.stringify(text));
    for (const field of ["party_size", "start_at", "sample", "lines", "created_at"]) {
      await misuse(() => store.find("bookings", { [field]: { has: "12" } }), "has on " + field);
    }
    await misuse(() => store.find("orders", { day: { has: "2027" } }), "has on a date");
    await misuse(() => store.update("bookings", BK(1), { note: "x" }, { status: { has: "pend" } }), "has in a guard");
  });

  /* ---------- update ---------- */

  await run("update: changes the fields in the patch and stamps updated_at", async (store, clock) => {
    const made = await store.insert("clients", { id: CL(1), name: "Ana", phone: "714 555 0100", tags: ["vip"] });
    clock.advance(5000);
    const row = await store.update("clients", CL(1), { name: "Ana Diaz", marketing_ok: true });
    assert.deepEqual(row, Object.assign({}, made, { name: "Ana Diaz", marketing_ok: true, updated_at: T0 + 5000 }));
    assert.deepEqual(await store.get("clients", CL(1)), row);
    assert.equal(row.created_at, T0, "created_at stays");

    assert.equal(await store.update("clients", CL(2), { name: "Nobody" }), null, "a missing row gives null");
    assert.equal(await store.update("clients", null, { name: "Nobody" }), null);
    assert.equal((await store.find("clients")).length, 1);
  });

  await run("update: undefined leaves a field alone, null clears it or puts the default back", async (store) => {
    await store.insert("clients", { id: CL(1), name: "Ana", phone: "714 555 0100", tags: ["vip"], marketing_ok: true, summary: "Likes a low fade." });
    const row = await store.update("clients", CL(1), { name: undefined, phone: null, tags: null, marketing_ok: null, summary: undefined });
    assert.equal(row.name, "Ana", "undefined leaves it");
    assert.equal(row.summary, "Likes a low fade.", "undefined leaves it");
    assert.equal(row.phone, null, "null clears a field with no default");
    assert.deepEqual(row.tags, [], "null on a field with a default gives the default");
    assert.equal(row.marketing_ok, false, "null on a field with a default gives the default");
    assert.deepEqual(await store.get("clients", CL(1)), row);

    const same = await store.update("clients", CL(1), {});
    assert.equal(same.name, "Ana", "an empty patch gives the row back");
  });

  await run("update: never moves a row to another id or shop, and keeps created_at", async (store, clock, other) => {
    await store.insert("clients", { id: CL(1), name: "Ana" });
    clock.advance(1000);
    const row = await store.update("clients", CL(1), { id: CL(2), shop_id: OTHER, created_at: 5, name: "Ana Diaz" });
    assert.equal(row.id, CL(1));
    assert.equal(row.shop_id, SHOP);
    assert.equal(row.created_at, T0);
    assert.equal(row.name, "Ana Diaz");
    assert.equal(await store.get("clients", CL(2)), null);
    assert.deepEqual(await (await other()).find("clients"), []);
  });

  await run("update: a guard lets the change through only from the states it names", async (store) => {
    await store.insert("bookings", { id: BK(1), status: "pending" });

    assert.equal(await store.update("bookings", BK(1), { status: "done" }, { status: "confirmed" }), null, "not in that status");
    assert.equal((await store.get("bookings", BK(1))).status, "pending", "nothing changed");
    assert.equal(await store.update("bookings", BK(1), { status: "done" }, { status: ["confirmed", "arrived"] }), null);
    assert.equal(await store.update("bookings", BK(1), { status: "done" }, { status: [] }), null, "an empty list lets nothing through");
    assert.equal((await store.get("bookings", BK(1))).status, "pending");

    const one = await store.update("bookings", BK(1), { status: "confirmed" }, { status: "pending" });
    assert.equal(one.status, "confirmed");
    const two = await store.update("bookings", BK(1), { status: "arrived" }, { status: ["pending", "confirmed"] });
    assert.equal(two.status, "arrived");

    assert.equal(await store.update("bookings", BK(2), { status: "confirmed" }, { status: "pending" }), null, "a missing row gives null");
  });

  await run("update: a guard may be on any field, on several, and on null", async (store) => {
    await store.insert("bookings", { id: BK(1), status: "confirmed", resource_id: "r-a", agreed_at: null });

    assert.equal(await store.update("bookings", BK(1), { note: "x" }, { status: "confirmed", resource_id: "r-b" }), null, "every guard must hold");
    assert.equal(await store.update("bookings", BK(1), { note: "x" }, { resource_id: ["r-b", "r-c"] }), null);
    assert.equal((await store.get("bookings", BK(1))).note, null);

    // "Do it once": the first caller finds the field still empty, the second does not.
    const first = await store.update("bookings", BK(1), { agreed_at: T0 }, { agreed_at: null });
    assert.equal(first.agreed_at, T0);
    assert.equal(await store.update("bookings", BK(1), { agreed_at: T0 + 1 }, { agreed_at: null }), null);
    assert.equal((await store.get("bookings", BK(1))).agreed_at, T0);

    const both = await store.update("bookings", BK(1), { note: "seen" }, { status: ["confirmed", "arrived"], resource_id: "r-a", sample: false });
    assert.equal(both.note, "seen");
    const listed = await store.update("bookings", BK(1), { note: "again" }, { cancelled_at: [null, 5] });
    assert.equal(listed.note, "again", "null in a list of guard values matches null");
  });

  await run("update: of many guarded updates sent at once, exactly one goes through", async (store) => {
    await store.insert("bookings", { id: BK(1), status: "pending" });
    const tries = [];
    for (let i = 0; i < 12; i++) tries.push(store.update("bookings", BK(1), { status: "confirmed", note: "try " + i }, { status: "pending" }));
    const done = (await Promise.all(tries)).filter(Boolean);
    assert.equal(done.length, 1);
    assert.equal((await store.get("bookings", BK(1))).note, done[0].note);
  });

  /* ---------- bump ---------- */

  await run("bump: adds to a whole-number field in one step", async (store, clock) => {
    await store.insert("vouchers", { id: VC(1), initial_cents: 10000, balance_cents: 10000 });
    clock.advance(2000);
    const row = await store.bump("vouchers", VC(1), "balance_cents", -3000);
    assert.equal(row.balance_cents, 7000);
    assert.equal(row.updated_at, T0 + 2000);
    assert.equal(row.created_at, T0);
    assert.deepEqual(await store.get("vouchers", VC(1)), row);
    assert.equal((await store.bump("vouchers", VC(1), "balance_cents", 1000)).balance_cents, 8000);
    assert.equal((await store.bump("vouchers", VC(1), "balance_cents", 0)).balance_cents, 8000);

    assert.equal(await store.bump("vouchers", VC(2), "balance_cents", 100), null, "a missing row gives null");
    assert.equal(await store.bump("vouchers", null, "balance_cents", 100), null);
  });

  await run("bump: min stops the result going lower, and then nothing changes", async (store, clock) => {
    await store.insert("vouchers", { id: VC(1), initial_cents: 8000, balance_cents: 8000 });
    clock.advance(2000);
    assert.equal(await store.bump("vouchers", VC(1), "balance_cents", -8001, { min: 0 }), null);
    const untouched = await store.get("vouchers", VC(1));
    assert.equal(untouched.balance_cents, 8000);
    assert.equal(untouched.updated_at, T0, "a refused bump does not touch the row");

    assert.equal((await store.bump("vouchers", VC(1), "balance_cents", -8000, { min: 0 })).balance_cents, 0, "exactly min is allowed");
    assert.equal(await store.bump("vouchers", VC(1), "balance_cents", -1, { min: 0 }), null);
    assert.equal((await store.get("vouchers", VC(1))).balance_cents, 0);

    await store.insert("payments", { id: id("py", 1), amount_cents: 4500, captured_cents: 4500 });
    assert.equal((await store.bump("payments", id("py", 1), "refunded_cents", 1500, { min: 0 })).refunded_cents, 1500);
    assert.equal(await store.bump("payments", id("py", 1), "captured_cents", -500, { min: 4500 }), null, "min may be above zero");
  });

  await run("bump: a null field counts as 0, and with no min the result may be below zero", async (store) => {
    await store.insert("vouchers", { id: VC(1), kind: "service", uses_left: null });
    assert.equal(await store.bump("vouchers", VC(1), "uses_left", -1, { min: 0 }), null);
    assert.equal((await store.get("vouchers", VC(1))).uses_left, null);
    assert.equal((await store.bump("vouchers", VC(1), "uses_left", 2, { min: 0 })).uses_left, 2);

    await store.insert("counters", { id: "odd-one", value: 1 });
    assert.equal((await store.bump("counters", "odd-one", "value", -5)).value, -4);
    assert.equal((await store.bump("counters", "odd-one", "value", -5, {})).value, -9);
  });

  await run("bump: of many sent at once, only as many go through as the balance allows", async (store) => {
    await store.insert("vouchers", { id: VC(1), initial_cents: 10000, balance_cents: 10000 });
    const tries = [];
    for (let i = 0; i < 10; i++) tries.push(store.bump("vouchers", VC(1), "balance_cents", -3000, { min: 0 }));
    const done = (await Promise.all(tries)).filter(Boolean);
    assert.equal(done.length, 3, "three times 3000 fits in 10000, a fourth does not");
    assert.equal((await store.get("vouchers", VC(1))).balance_cents, 1000);
  });

  await run("bump: refunds and captures sent at once are all counted", async (store) => {
    await store.insert("payments", { id: id("py", 1), amount_cents: 4500 });
    const tries = [];
    for (let i = 0; i < 9; i++) {
      tries.push(store.bump("payments", id("py", 1), "refunded_cents", 500));
      tries.push(store.bump("payments", id("py", 1), "captured_cents", 100, { min: 0 }));
    }
    assert.ok((await Promise.all(tries)).every(Boolean));
    const pay = await store.get("payments", id("py", 1));
    assert.equal(pay.refunded_cents, 4500);
    assert.equal(pay.captured_cents, 900);
    // A refund that turns out to be refused is taken back the same way.
    assert.equal((await store.bump("payments", id("py", 1), "refunded_cents", -500, { min: 0 })).refunded_cents, 4000);
    assert.equal(await store.bump("payments", id("py", 1), "refunded_cents", -4001, { min: 0 }), null);
  });

  await run("bump: a sum that went too high is seen in the row that comes back, and a throw undoes it", async (store) => {
    await store.insert("payments", { id: id("py", 1), amount_cents: 2500, captured_cents: 2500 });
    const tooMuch = new Error("more than was captured");
    const refund = () => store.tx(async (tx) => {
      const pay = await tx.bump("payments", id("py", 1), "refunded_cents", 1000);
      if (pay.refunded_cents > pay.captured_cents) throw tooMuch;
      await tx.insert("refunds", { payment_id: pay.id, amount_cents: 1000 });
      return "paid back";
    }).catch((err) => err);
    const got = await Promise.all([refund(), refund(), refund(), refund(), refund()]);
    assert.equal(got.filter((r) => r === "paid back").length, 2);
    assert.equal(got.filter((r) => r === tooMuch).length, 3, "the caller's own refusal, not an error of the store");
    assert.equal((await store.get("payments", id("py", 1))).refunded_cents, 2000);
    assert.equal((await store.find("refunds")).length, 2);
  });

  await run("bump: only a whole amount, on a whole-number field", async (store) => {
    const made = await store.insert("vouchers", { id: VC(1), initial_cents: 500, balance_cents: 500, code_hint: "7K2M" });
    for (const delta of [1.5, "5", null, undefined, NaN, Infinity]) await misuse(() => store.bump("vouchers", VC(1), "balance_cents", delta), "bump by " + delta);
    for (const min of ["0", 0.5, NaN]) await misuse(() => store.bump("vouchers", VC(1), "balance_cents", 1, { min }), "min " + min);
    for (const field of ["code_hint", "recipient", "sample", "expires_at", "created_at", "id"]) await misuse(() => store.bump("vouchers", VC(1), field, 1), "bump " + field);
    assert.deepEqual(await store.get("vouchers", VC(1)), made);
  });

  /* ---------- append-only tables ---------- */

  await run("append-only tables: rows are added and read, never changed or removed", async (store) => {
    const appendOnly = T.names.filter((table) => T.tables[table].append);
    assert.deepEqual(appendOnly.slice().sort(), ["audit", "credits", "events", "voucher_moves"]);
    for (const table of appendOnly) {
      const row = await store.insert(table, Object.assign({ id: sampleId(table) }, SAMPLE[table]));
      const fields = T.tables[table].fields;
      const text = Object.keys(fields).find((f) => fields[f] === "text");
      const number = Object.keys(fields).find((f) => fields[f] === "int") || text;
      const tryAll = async (s, where) => {
        await misuse(() => s.update(table, row.id, { [text]: "changed" }), table + ": update " + where);
        await misuse(() => s.update(table, row.id, {}), table + ": an empty update " + where);
        await misuse(() => s.update(table, "not-there", { [text]: "changed" }), table + ": update of a missing row " + where);
        await misuse(() => s.bump(table, row.id, number, 1), table + ": bump " + where);
        await misuse(() => s.remove(table, row.id), table + ": remove " + where);
        await misuse(() => s.remove(table, "not-there"), table + ": remove of a missing row " + where);
      };
      await tryAll(store, "outside a tx");
      await store.tx(async (tx) => {
        await tryAll(tx, "inside a tx");
        await tx.insert("client_notes", { client_id: CL(1), body: table });
      });
      assert.deepEqual(await store.find(table), [row], table + ": untouched");
    }
    assert.equal((await store.find("client_notes")).length, appendOnly.length, "a refused change does not spoil the tx");
  });

  /* ---------- remove ---------- */

  await run("remove: takes one row away", async (store) => {
    await store.insert("client_notes", { id: id("nt", 1), client_id: CL(1), body: "One" });
    await store.insert("client_notes", { id: id("nt", 2), client_id: CL(1), body: "Two" });
    await store.remove("client_notes", id("nt", 1));
    assert.equal(await store.get("client_notes", id("nt", 1)), null);
    assert.deepEqual(ids(await store.find("client_notes")), [id("nt", 2)]);
    await store.remove("client_notes", id("nt", 1)); // already gone: no error
    await store.remove("client_notes", id("nt", 9)); // never there: no error
    await store.remove("client_notes", null);
    assert.deepEqual(ids(await store.find("client_notes")), [id("nt", 2)]);
    assert.equal(await store.update("client_notes", id("nt", 1), { body: "Back" }), null);
  });

  /* ---------- unique ---------- */

  for (const table of T.names) {
    for (const list of T.tables[table].unique || []) {
      const last = list[list.length - 1];
      await run("unique: " + table + " (" + list.join(", ") + ")", async (store, clock, other) => {
        const base = plain(table);
        const vals = (suffix) => {
          const out = {};
          for (const field of list) out[field] = "u-" + field + "-" + suffix;
          return out;
        };

        const first = await store.insert(table, Object.assign({ id: sampleId(table, 1) }, base, vals("one")));
        const err = await throwsCode(() => store.insert(table, Object.assign({ id: sampleId(table, 2) }, base, vals("one"))), "conflict", "the same value again");
        assert.equal(err.field, last, "the clash names the last field of the list");
        assert.equal(await store.get(table, sampleId(table, 2)), null, "the clashing row is not written");

        // A different value in any one field of the list is a different thing.
        for (let i = 0; i < list.length; i++) {
          const row = vals("one");
          row[list[i]] = "u-" + list[i] + "-two";
          await store.insert(table, Object.assign({ id: sampleId(table, 3 + i) }, base, row));
        }

        // null never clashes, however many rows have it.
        for (let i = 0; i < list.length; i++) {
          const row = vals("one");
          row[list[i]] = null;
          await store.insert(table, Object.assign({ id: sampleId(table, 6 + 2 * i) }, base, row));
          await store.insert(table, Object.assign({ id: sampleId(table, 7 + 2 * i) }, base, row));
        }
        await store.insert(table, Object.assign({ id: sampleId(table, 12) }, base));
        await store.insert(table, Object.assign({ id: sampleId(table, 13) }, base));

        // The value is per shop.
        const theirs = await (await other()).insert(table, Object.assign({ id: sampleId(table, 14) }, base, vals("one")));
        assert.equal(theirs.shop_id, OTHER);

        if (T.tables[table].append) return; // its rows are never changed or removed

        // update clashes the same way, and a row never clashes with itself.
        const moved = await throwsCode(() => store.update(table, sampleId(table, 12), vals("one")), "conflict", "update onto a taken value");
        assert.equal(moved.field, last);
        for (const field of list) assert.equal((await store.get(table, sampleId(table, 12)))[field], null, "the refused update changed nothing");
        const kept = await store.update(table, first.id, vals("one"));
        assert.equal(kept[last], first[last], "setting a row's own value again is fine");

        // Once the row is gone, the value is free.
        await store.remove(table, first.id);
        const reuse = await store.insert(table, Object.assign({ id: sampleId(table, 15) }, base, vals("one")));
        assert.equal(reuse[last], "u-" + last + "-one");
      });
    }
  }

  /* ---------- tx ---------- */

  await run("tx: commits every write, reads its own writes, and gives back what fn returns", async (store) => {
    const out = await store.tx(async (tx) => {
      const client = await tx.insert("clients", { id: CL(1), name: "Ana" });
      await tx.insert("bookings", { id: BK(1), client_id: client.id });
      assert.equal((await tx.get("clients", CL(1))).name, "Ana");
      assert.equal((await tx.find("bookings", { client_id: client.id })).length, 1);
      await tx.update("clients", CL(1), { name: "Ana Diaz" });
      assert.equal((await tx.get("clients", CL(1))).name, "Ana Diaz");
      return { made: client.id };
    });
    assert.deepEqual(out, { made: CL(1) });
    assert.equal((await store.get("clients", CL(1))).name, "Ana Diaz");
    assert.deepEqual(ids(await store.find("bookings")), [BK(1)]);
    assert.equal(await store.tx(async () => undefined), undefined);
  });

  await run("tx: a throw undoes every kind of write, and comes out as it was thrown", async (store, clock) => {
    await store.insert("clients", { id: CL(1), name: "Before" });
    await store.insert("clients", { id: CL(2), name: "Stays" });
    await store.insert("vouchers", { id: VC(1), initial_cents: 5000, balance_cents: 5000 });
    await store.insert("stock", { id: "taco", left: 5 });
    await store.reserve([{ resource_id: "r-a", start_at: T0 + HOUR, end_at: T0 + 2 * HOUR, booking_id: BK(9) }]);
    assert.equal(await store.next("orders"), 1);
    const before = await snapshot(store);

    clock.advance(1000);
    const boom = new Error("boom");
    const err = await thrown(() => store.tx(async (tx) => {
      await tx.insert("clients", { id: CL(3), name: "New" });
      await tx.update("clients", CL(1), { name: "Changed" });
      await tx.remove("clients", CL(2));
      await tx.bump("vouchers", VC(1), "balance_cents", -2000, { min: 0 });
      await tx.reserve([{ resource_id: "r-a", start_at: T0 + 3 * HOUR, end_at: T0 + 4 * HOUR, booking_id: BK(8) }]);
      await tx.release(BK(9));
      await tx.takeStock([{ id: "taco", qty: 2 }]);
      await tx.giveStock([{ id: "taco", qty: 7 }]);
      assert.equal(await tx.next("orders"), 2);
      assert.equal((await tx.get("clients", CL(1))).name, "Changed");
      throw boom;
    }));
    assert.equal(err, boom, "the caller gets the very thing that was thrown");
    assert.deepEqual(await snapshot(store), before, "the store is as it was");
    assert.equal(await store.next("orders"), 2, "the number taken inside is free again");

    // A thing that is not an Error comes out the same too.
    const plainThing = { code: "slot_taken" };
    assert.equal(await thrown(() => store.tx(async (tx) => {
      await tx.insert("clients", { id: CL(4), name: "Gone" });
      throw plainThing;
    })), plainThing);
    assert.equal(await store.get("clients", CL(4)), null);
  });

  await run("tx: a nested tx commits with the outer one", async (store) => {
    const out = await store.tx(async (tx) => {
      await tx.insert("clients", { id: CL(1), name: "Outer" });
      const inner = await tx.tx(async (tx2) => {
        assert.equal((await tx2.get("clients", CL(1))).name, "Outer", "the inner one sees the outer writes");
        await tx2.insert("clients", { id: CL(2), name: "Inner" });
        return "inner done";
      });
      assert.equal((await tx.get("clients", CL(2))).name, "Inner", "the outer one sees the inner writes");
      return inner;
    });
    assert.equal(out, "inner done");
    assert.deepEqual(ids(await store.find("clients")), [CL(1), CL(2)]);
  });

  await run("tx: a nested tx that throws undoes only its own writes", async (store) => {
    const boom = new Error("inner boom");
    await store.tx(async (tx) => {
      await tx.insert("clients", { id: CL(1), name: "Outer" });
      const err = await thrown(() => tx.tx(async (tx2) => {
        await tx2.insert("clients", { id: CL(2), name: "Inner" });
        await tx2.update("clients", CL(1), { name: "Changed inside" });
        throw boom;
      }));
      assert.equal(err, boom);
      assert.equal(await tx.get("clients", CL(2)), null);
      assert.equal((await tx.get("clients", CL(1))).name, "Outer");
      await tx.insert("clients", { id: CL(3), name: "After" });
    });
    assert.deepEqual(ids(await store.find("clients")), [CL(1), CL(3)]);
    assert.equal((await store.get("clients", CL(1))).name, "Outer");
  });

  await run("tx: when the outer tx throws, a nested one that had finished is undone too", async (store) => {
    const boom = new Error("outer boom");
    const err = await thrown(() => store.tx(async (tx) => {
      await tx.insert("clients", { id: CL(1), name: "Outer" });
      await tx.tx(async (tx2) => {
        await tx2.insert("clients", { id: CL(2), name: "Inner" });
        await tx2.tx(async (tx3) => {
          await tx3.insert("clients", { id: CL(3), name: "Innermost" });
        });
      });
      assert.equal((await tx.find("clients")).length, 3);
      throw boom;
    }));
    assert.equal(err, boom);
    assert.deepEqual(await store.find("clients"), []);
  });

  await run("tx: after the store refuses something and the caller catches it, the tx still works", async (store) => {
    await store.insert("bookings", { id: BK(1), idem: "same-key" });
    await store.insert("stock", { id: "taco", left: 1 });
    const slot = { resource_id: "r-a", start_at: T0 + HOUR, end_at: T0 + 2 * HOUR };
    await store.reserve([Object.assign({ booking_id: BK(1) }, slot)]);

    await store.tx(async (tx) => {
      await tx.insert("clients", { id: CL(1), name: "Kept" });
      await throwsCode(() => tx.insert("bookings", { id: BK(2), idem: "same-key" }), "conflict", "a clash inside a tx");
      assert.equal((await tx.get("clients", CL(1))).name, "Kept", "reads still work");
      await throwsCode(() => tx.reserve([Object.assign({ booking_id: BK(2) }, slot)]), "slot_taken", "a taken slot inside a tx");
      await throwsCode(() => tx.takeStock([{ id: "taco", qty: 2 }]), "sold_out", "too few left inside a tx");
      assert.equal(await tx.update("bookings", BK(7), { note: "x" }), null);
      await tx.insert("clients", { id: CL(2), name: "Also kept" });
    });
    assert.deepEqual(ids(await store.find("clients")), [CL(1), CL(2)]);
    assert.deepEqual(ids(await store.find("bookings")), [BK(1)]);
    assert.equal((await store.find("reservations")).length, 1);
    assert.equal((await store.get("stock", "taco")).left, 1);
  });

  await run("tx: one after another, and several at once, each is all or nothing", async (store) => {
    await store.tx(async (tx) => { await tx.insert("clients", { id: CL(1), name: "First" }); });
    await store.tx(async (tx) => {
      assert.equal((await tx.get("clients", CL(1))).name, "First", "a tx sees what an earlier one committed");
      await tx.update("clients", CL(1), { name: "Second" });
    });
    assert.equal((await store.get("clients", CL(1))).name, "Second");

    const jobs = [];
    for (let i = 0; i < 6; i++) {
      jobs.push(store.tx(async (tx) => {
        await tx.insert("client_notes", { id: id("nt", 2 * i), client_id: CL(1), body: "a" + i });
        await tx.insert("client_notes", { id: id("nt", 2 * i + 1), client_id: CL(1), body: "b" + i });
        if (i % 2 === 1) throw new Error("job " + i + " fails");
      }).then(() => "kept", () => "undone"));
    }
    assert.deepEqual(await Promise.all(jobs), ["kept", "undone", "kept", "undone", "kept", "undone"]);
    assert.deepEqual(ids(await store.find("client_notes")), [0, 1, 4, 5, 8, 9].map((n) => id("nt", n)));
  });

  /* ---------- lock ---------- */

  await run("lock: only inside a tx, harmless twice, and a nested tx keeps it", async (store) => {
    await misuse(() => store.lock("credits:" + CL(1)), "lock outside a tx");
    const out = await store.tx(async (tx) => {
      await tx.lock("credits:" + CL(1));
      await tx.lock("credits:" + CL(1));
      await tx.lock("pending:ana@example.com");
      await tx.insert("clients", { id: CL(1), name: "Ana" });
      await tx.tx(async (tx2) => {
        await tx2.lock("credits:" + CL(1));
        await tx2.lock("only:inside");
        await tx2.insert("clients", { id: CL(2), name: "Bo" });
      });
      await tx.lock("only:inside");
      await thrown(() => tx.tx(async (tx2) => {
        await tx2.lock("credits:" + CL(1));
        throw new Error("inner");
      }));
      await tx.lock("credits:" + CL(1));
      return "done";
    });
    assert.equal(out, "done");
    assert.deepEqual(ids(await store.find("clients")), [CL(1), CL(2)]);
    // The tx is over, so the key is free: this does not wait for ever.
    await store.tx(async (tx) => { await tx.lock("credits:" + CL(1)); });
    await thrown(() => store.tx(async (tx) => {
      await tx.lock("credits:" + CL(1));
      throw new Error("outer");
    }));
    await store.tx(async (tx) => { await tx.lock("credits:" + CL(1)); });
  });

  await run("lock: a key that is not a text is refused, and the tx goes on", async (store) => {
    await store.tx(async (tx) => {
      for (const key of ["", null, undefined, 5, {}]) await misuse(() => tx.lock(key), "lock " + JSON.stringify(key));
      await tx.insert("clients", { id: CL(1), name: "Ana" });
    });
    assert.equal((await store.find("clients")).length, 1);
  });

  await run("lock: a check that reads several rows holds, however many ask at once", async (store) => {
    // Five credits, twelve people at once, each wanting two: two go through, and one credit is left.
    await store.insert("credits", { client_id: CL(1), service_id: "session", delta: 5 });
    const tries = [];
    for (let i = 0; i < 12; i++) {
      tries.push(store.tx(async (tx) => {
        await tx.lock("credits:" + CL(1));
        const rows = await tx.find("credits", { client_id: CL(1) });
        if (rows.reduce((sum, r) => sum + r.delta, 0) < 2) return false;
        await tx.insert("credits", { client_id: CL(1), service_id: "session", delta: -2, ref: BK(i) });
        return true;
      }));
    }
    assert.equal((await Promise.all(tries)).filter(Boolean).length, 2);
    assert.equal((await store.find("credits")).reduce((sum, r) => sum + r.delta, 0), 1);
  });

  /* ---------- reserve and release ---------- */

  const R = "r-ana";
  const slot = (fromHour, toHour, more) => Object.assign({ resource_id: R, start_at: T0 + fromHour * HOUR, end_at: T0 + toHour * HOUR, booking_id: BK(1) }, more || {});

  await run("reserve: a free time is taken, and the rows come back whole", async (store) => {
    const rows = await store.reserve([slot(10, 11, { id: id("rs", 1) })]);
    assert.deepEqual(rows, [expected("reservations", slot(10, 11, { id: id("rs", 1) }), T0)]);
    assert.deepEqual(await store.find("reservations"), rows);

    const [made] = await store.reserve([slot(12, 13, { booking_id: BK(2), note: "Window seat" })]);
    assert.match(made.id, /^rs_[a-z2-7]{20}$/, "the store makes the id");
    assert.equal(made.units, 1);
    assert.equal(made.capacity, 1);
    assert.equal(made.exclusive, true);
    assert.equal(made.kind, "booking");
    assert.equal(made.active, true);
    assert.equal(made.note, "Window seat");
    assert.deepEqual(await store.get("reservations", made.id), made);

    assert.deepEqual(await store.reserve([]), [], "nothing to reserve is fine");
  });

  await run("reserve: any overlap with an active row is slot_taken, and nothing is written", async (store) => {
    await store.reserve([slot(10, 12)]);
    const overlaps = [[10, 12], [9, 11], [11, 13], [9, 13], [10.5, 11.5], [11.75, 12.25], [9.5, 10.25]];
    for (const [from, to] of overlaps) {
      const err = await throwsCode(() => store.reserve([slot(from, to, { booking_id: BK(2) })]), "slot_taken", from + " to " + to);
      assert.ok(err, "an error object");
    }
    assert.equal((await store.find("reservations")).length, 1);
  });

  await run("reserve: times that only touch do not clash, and another resource is free", async (store) => {
    await store.reserve([slot(10, 11)]);
    await store.reserve([slot(9, 10, { booking_id: BK(2) })]);
    await store.reserve([slot(11, 12, { booking_id: BK(3) })]);
    await store.reserve([slot(10, 11, { booking_id: BK(4), resource_id: "r-bo" })]);
    assert.equal((await store.find("reservations")).length, 4);
    await throwsCode(() => store.reserve([slot(9, 12, { booking_id: BK(5) })]), "slot_taken");
  });

  await run("reserve: inactive rows are ignored", async (store) => {
    await store.reserve([slot(10, 11)]);
    await store.release(BK(1));
    const [again] = await store.reserve([slot(10, 11, { booking_id: BK(2) })]);
    assert.equal(again.active, true);
    assert.equal((await store.find("reservations")).length, 2);
    assert.equal((await store.find("reservations", { active: true })).length, 1);
  });

  await run("reserve: a capacity above 1 is shared until it is full", async (store) => {
    const seat = (booking, units) => slot(18, 19, { resource_id: "sauna", booking_id: BK(booking), units, capacity: 4 });
    const [one] = await store.reserve([seat(1, 1)]);
    assert.equal(one.capacity, 4);
    assert.equal(one.units, 1);
    assert.equal(one.exclusive, false, "exclusive is only for capacity 1");
    await store.reserve([seat(2, 2)]);
    await throwsCode(() => store.reserve([seat(3, 2)]), "slot_taken", "3 taken and 2 more do not fit in 4");
    await store.reserve([seat(4, 1)]);
    await throwsCode(() => store.reserve([seat(5, 1)]), "slot_taken", "full");
    assert.equal((await store.find("reservations", { resource_id: "sauna" })).length, 3);

    // Places come back when a booking is released.
    await store.release(BK(2));
    await store.reserve([seat(6, 2)]);
    await throwsCode(() => store.reserve([seat(7, 1)]), "slot_taken");

    // Asking for more places than there are can never fit.
    await throwsCode(() => store.reserve([slot(20, 21, { resource_id: "sauna", units: 5, capacity: 4 })]), "slot_taken");

    // The store sets exclusive from capacity, whatever the row says.
    const [fixed] = await store.reserve([slot(22, 23, { resource_id: "sauna", capacity: 4, exclusive: true })]);
    assert.equal(fixed.exclusive, false);
    const [single] = await store.reserve([slot(22, 23, { resource_id: "chair", capacity: 1, exclusive: false })]);
    assert.equal(single.exclusive, true);
  });

  await run("reserve: the check is the plain sum of overlapping units against the new row's capacity", async (store) => {
    const day = (from, to, booking, capacity) => slot(from, to, { resource_id: "room", booking_id: BK(booking), capacity });
    await store.reserve([day(10, 11, 1, 2)]);
    await store.reserve([day(11, 12, 2, 2)]);
    // Both overlap the new row, so 2 are counted, though they never overlap each other.
    await throwsCode(() => store.reserve([day(10, 12, 3, 2)]), "slot_taken");
    // The new row's own capacity decides.
    await store.reserve([day(10, 12, 3, 3)]);
    await throwsCode(() => store.reserve([day(10, 11, 4, 2)]), "slot_taken");
    await store.reserve([day(10, 11, 4, 3)]);
  });

  await run("reserve: several rows are all or nothing", async (store) => {
    await store.reserve([slot(10, 11)]);
    await throwsCode(() => store.reserve([
      slot(12, 13, { booking_id: BK(2) }),
      slot(10, 11, { booking_id: BK(2), resource_id: "r-bo" }),
      slot(10.5, 11.5, { booking_id: BK(2) })
    ]), "slot_taken", "the third row clashes");
    assert.equal((await store.find("reservations")).length, 1, "the free rows were not kept");

    const rows = await store.reserve([
      slot(12, 13, { booking_id: BK(3), id: id("rs", 3) }),
      slot(10, 11, { booking_id: BK(3), id: id("rs", 4), resource_id: "r-bo" })
    ]);
    assert.deepEqual(ids(rows), [id("rs", 3), id("rs", 4)], "the rows come back in the order given");
    assert.equal((await store.find("reservations", { booking_id: BK(3) })).length, 2);

    // Rows of one call count against each other.
    await throwsCode(() => store.reserve([
      slot(15, 16, { booking_id: BK(4) }),
      slot(15.5, 16.5, { booking_id: BK(4) })
    ]), "slot_taken", "two rows of one call that overlap");
    assert.equal((await store.find("reservations", { booking_id: BK(4) })).length, 0);
    await store.reserve([
      slot(15, 16, { booking_id: BK(5), resource_id: "sauna", capacity: 2 }),
      slot(15, 16, { booking_id: BK(5), resource_id: "sauna", capacity: 2 })
    ]);
    await throwsCode(() => store.reserve([slot(15, 16, { booking_id: BK(6), resource_id: "sauna", capacity: 2 })]), "slot_taken");
  });

  await run("reserve: a row that makes no sense is refused, and nothing is written", async (store) => {
    const bad = [
      ["no resource", { resource_id: null }], ["no start", { start_at: null }], ["no end", { end_at: undefined }],
      ["no length", { end_at: T0 + 10 * HOUR }], ["ends before it starts", { end_at: T0 + 9 * HOUR }],
      ["no units", { units: 0 }], ["units below zero", { units: -1 }], ["half a unit", { units: 0.5, capacity: 4 }],
      ["no capacity", { capacity: 0 }], ["an unknown field", { seats: 2 }]
    ];
    for (const [label, more] of bad) {
      await misuse(() => store.reserve([slot(15, 16, { booking_id: BK(2) }), slot(10, 11, more)]), label);
    }
    assert.deepEqual(await store.find("reservations"), []);
  });

  await run("reserve: of many sent at once for one time, only as many win as there are places", async (store) => {
    const tries = [];
    for (let i = 0; i < 12; i++) {
      tries.push(store.reserve([slot(10, 11, { booking_id: BK(i) })]).then(() => "won", (err) => err.code));
    }
    const results = await Promise.all(tries);
    assert.equal(results.filter((r) => r === "won").length, 1, "one chair, one winner");
    assert.equal(results.filter((r) => r === "slot_taken").length, 11);
    assert.equal((await store.find("reservations", { resource_id: R })).length, 1);

    const seats = [];
    for (let i = 0; i < 12; i++) {
      seats.push(store.reserve([slot(18, 19, { resource_id: "sauna", booking_id: BK(i), capacity: 3 })]).then(() => "won", (err) => err.code));
    }
    const seated = await Promise.all(seats);
    assert.equal(seated.filter((r) => r === "won").length, 3, "three places, three winners");
    assert.equal(seated.filter((r) => r === "slot_taken").length, 9);
  });

  await run("release: marks that booking's rows inactive and frees the time", async (store, clock) => {
    await store.reserve([slot(10, 11), slot(10, 11, { resource_id: "r-bo" })]);
    await store.reserve([slot(12, 13, { booking_id: BK(2) })]);
    clock.advance(1000);
    await store.release(BK(1));

    const mine = await store.find("reservations", { booking_id: BK(1) });
    assert.equal(mine.length, 2, "the rows are kept");
    assert.deepEqual(mine.map((r) => r.active), [false, false]);
    assert.equal((await store.find("reservations", { booking_id: BK(2) }))[0].active, true, "another booking is untouched");

    await store.reserve([slot(10, 11, { booking_id: BK(3) })]);
    await store.release(BK(1)); // again: nothing to do
    await store.release(BK(9)); // a booking with no rows: nothing to do
    assert.equal((await store.find("reservations", { active: true })).length, 2);
  });

  await run("release: a block has no booking, and is never released by accident", async (store) => {
    const [block] = await store.reserve([slot(13, 14, { booking_id: null, kind: "block", note: "Lunch" })]);
    assert.equal(block.kind, "block");
    assert.equal(block.booking_id, null);
    await throwsCode(() => store.reserve([slot(13, 14, { booking_id: BK(2) })]), "slot_taken", "a block takes the time");

    for (const nothing of [null, undefined, ""]) {
      try {
        await store.release(nothing);
      } catch (err) {
        // Refusing is fine. Releasing the block is not.
      }
    }
    assert.equal((await store.get("reservations", block.id)).active, true);

    // A block is lifted by its own id.
    await store.update("reservations", block.id, { active: false });
    await store.reserve([slot(13, 14, { booking_id: BK(2) })]);
  });

  /* ---------- stock ---------- */

  async function shelf(store) {
    await store.insert("stock", { id: "taco", left: 5 });
    await store.insert("stock", { id: "flan", left: 3 });
    await store.insert("stock", { id: "agua", left: null }); // not counted
    // "salsa" has no row at all: not counted either
  }
  const left = async (store, item) => (await store.get("stock", item)).left;
  const short = (err) => err.items.map((i) => ({ id: i.id, left: i.left })).sort((a, b) => (a.id < b.id ? -1 : 1));

  await run("takeStock: takes what is counted and leaves the rest alone", async (store) => {
    await shelf(store);
    await store.takeStock([{ id: "taco", qty: 2 }, { id: "agua", qty: 50 }, { id: "salsa", qty: 9 }]);
    assert.equal(await left(store, "taco"), 3);
    assert.equal(await left(store, "agua"), null, "an item that is not counted stays not counted");
    assert.equal(await store.get("stock", "salsa"), null, "no row is made for an item with none");
    await store.takeStock([]);

    // Order lines are passed as they are: fields the store does not need are ignored.
    await store.takeStock([{ id: "taco", qty: 1, options: ["extra-salsa"], variants: { size: "large" }, note: "no onion", name: "Taco" }]);
    assert.equal(await left(store, "taco"), 2);
  });

  await run("takeStock: too few left is sold_out, with what is left, and takes nothing", async (store) => {
    await shelf(store);
    const err = await throwsCode(() => store.takeStock([{ id: "taco", qty: 6 }]), "sold_out");
    assert.deepEqual(short(err), [{ id: "taco", left: 5 }]);
    assert.equal(await left(store, "taco"), 5);

    // All or nothing: the line that fits is not taken either.
    const mixed = await throwsCode(() => store.takeStock([{ id: "taco", qty: 1 }, { id: "flan", qty: 4 }, { id: "agua", qty: 1 }]), "sold_out");
    assert.deepEqual(short(mixed), [{ id: "flan", left: 3 }]);
    assert.equal(await left(store, "taco"), 5);
    assert.equal(await left(store, "flan"), 3);

    // Every short item is listed.
    const both = await throwsCode(() => store.takeStock([{ id: "taco", qty: 9 }, { id: "flan", qty: 9 }]), "sold_out");
    assert.deepEqual(short(both), [{ id: "flan", left: 3 }, { id: "taco", left: 5 }]);
  });

  await run("takeStock: lines for the same item add up", async (store) => {
    await shelf(store);
    const err = await throwsCode(() => store.takeStock([{ id: "taco", qty: 3 }, { id: "flan", qty: 1 }, { id: "taco", qty: 3 }]), "sold_out");
    assert.deepEqual(short(err), [{ id: "taco", left: 5 }], "listed once, with what is left now");
    assert.equal(await left(store, "taco"), 5);
    assert.equal(await left(store, "flan"), 3);
    await store.takeStock([{ id: "taco", qty: 3 }, { id: "taco", qty: 2 }]);
    assert.equal(await left(store, "taco"), 0);
  });

  await run("takeStock: the last one can be taken, and sold_out means none left whatever the count says", async (store) => {
    await shelf(store);
    await store.takeStock([{ id: "flan", qty: 3 }]);
    const flan = await store.get("stock", "flan");
    assert.equal(flan.left, 0);
    assert.equal(flan.sold_out, false, "the store never flips sold_out itself");
    assert.deepEqual(short(await throwsCode(() => store.takeStock([{ id: "flan", qty: 1 }]), "sold_out")), [{ id: "flan", left: 0 }]);

    await store.update("stock", "taco", { sold_out: true });
    assert.deepEqual(short(await throwsCode(() => store.takeStock([{ id: "taco", qty: 1 }]), "sold_out")), [{ id: "taco", left: 0 }]);
    assert.equal(await left(store, "taco"), 5, "the count is kept for when it is back");

    await store.update("stock", "agua", { sold_out: true });
    assert.deepEqual(short(await throwsCode(() => store.takeStock([{ id: "agua", qty: 1 }]), "sold_out")), [{ id: "agua", left: 0 }], "sold out even when not counted");
  });

  await run("takeStock: a quantity that is not a whole number above zero is refused", async (store) => {
    await shelf(store);
    for (const qty of [0, -1, 1.5, "2", null, undefined]) {
      await assert.rejects(() => store.takeStock([{ id: "flan", qty: 1 }, { id: "taco", qty }]), undefined, "qty " + qty);
      await assert.rejects(() => store.giveStock([{ id: "flan", qty: 1 }, { id: "taco", qty }]), undefined, "give qty " + qty);
    }
    assert.equal(await left(store, "taco"), 5);
    assert.equal(await left(store, "flan"), 3);
  });

  await run("giveStock: puts back what is counted", async (store) => {
    await shelf(store);
    await store.takeStock([{ id: "taco", qty: 4 }]);
    await store.giveStock([{ id: "taco", qty: 3 }, { id: "taco", qty: 1 }, { id: "agua", qty: 2 }, { id: "salsa", qty: 2 }]);
    assert.equal(await left(store, "taco"), 5);
    assert.equal(await left(store, "agua"), null);
    assert.equal(await store.get("stock", "salsa"), null);

    await store.update("stock", "flan", { sold_out: true });
    await store.giveStock([{ id: "flan", qty: 2 }]);
    const flan = await store.get("stock", "flan");
    assert.equal(flan.left, 5);
    assert.equal(flan.sold_out, true, "giving back never clears sold_out");
    await store.giveStock([]);
  });

  await run("takeStock: of many sent at once, only as many win as there are left", async (store) => {
    await shelf(store);
    const tries = [];
    for (let i = 0; i < 12; i++) tries.push(store.takeStock([{ id: "taco", qty: 2 }]).then(() => "won", (err) => err.code));
    const results = await Promise.all(tries);
    assert.equal(results.filter((r) => r === "won").length, 2, "5 left, 2 at a time: two orders fit");
    assert.equal(results.filter((r) => r === "sold_out").length, 10);
    assert.equal(await left(store, "taco"), 1);
  });

  /* ---------- next ---------- */

  await run("next: a counter per name, from 1", async (store) => {
    assert.equal(await store.next("order:2027-01-01"), 1);
    assert.equal(await store.next("order:2027-01-01"), 2);
    assert.equal(await store.next("order:2027-01-01"), 3);
    assert.equal(await store.next("order:2027-01-02"), 1, "another name starts again");
    assert.equal(await store.next("order:2027-01-01"), 4);
    const row = await store.get("counters", "order:2027-01-01");
    assert.equal(row.value, 4, "the counter is a row in counters");

    await store.tx(async (tx) => {
      assert.equal(await tx.next("order:2027-01-01"), 5);
      assert.equal(await tx.next("ref"), 1);
    });
    assert.equal(await store.next("order:2027-01-01"), 6);
    assert.equal(await store.next("ref"), 2);
  });

  await run("next: of many sent at once, every caller gets its own number", async (store) => {
    const tries = [];
    for (let i = 0; i < 25; i++) tries.push(store.next("order:2027-01-01"));
    const got = (await Promise.all(tries)).sort((a, b) => a - b);
    const want = [];
    for (let i = 1; i <= 25; i++) want.push(i);
    assert.deepEqual(got, want);
  });

  /* ---------- hit ---------- */

  await run("hit: true up to max in one window, then false until the window ends", async (store, clock) => {
    const key = "op:book.start:203.0.113.7";
    assert.equal(await store.hit(key, 60, 3), true);
    clock.advance(10 * 1000);
    assert.equal(await store.hit(key, 60, 3), true);
    const row = await store.get("rate", key);
    assert.equal(row.window_start, T0, "the window starts at the first hit");
    assert.equal(row.count, 2);
    assert.equal(await store.hit(key, 60, 3), true);
    assert.equal(await store.hit(key, 60, 3), false, "the fourth in the window");
    assert.equal(await store.hit(key, 60, 3), false);

    assert.equal(await store.hit("op:book.start:198.51.100.2", 60, 3), true, "another key has its own count");

    clock.advance(50 * 1000 - 1);
    assert.equal(await store.hit(key, 60, 3), false, "one millisecond before the window ends");
    clock.advance(1);
    assert.equal(await store.hit(key, 60, 3), true, "the window has rolled over");
    assert.equal((await store.get("rate", key)).window_start, T0 + 60 * 1000);
    assert.equal(await store.hit(key, 60, 3), true);
    assert.equal(await store.hit(key, 60, 3), true);
    assert.equal(await store.hit(key, 60, 3), false);

    clock.advance(DAY);
    assert.equal(await store.hit(key, 60, 3), true, "long after, a new window");
    assert.equal(await store.hit("once", 600, 1), true);
    assert.equal(await store.hit("once", 600, 1), false);
  });

  await run("hit: of many sent at once, exactly max get through", async (store) => {
    const tries = [];
    for (let i = 0; i < 12; i++) tries.push(store.hit("op:gift.check:203.0.113.7", 600, 5));
    const results = await Promise.all(tries);
    assert.equal(results.filter((r) => r === true).length, 5);
    assert.equal(results.filter((r) => r === false).length, 7);
  });

  /* ---------- the shop's own row ---------- */

  await run("shops: a store reads and changes its own shop row, and no other", async (store, clock, other) => {
    const config = { id: SHOP, name: "Test shop", services: [{ id: "skin-fade", priceCents: 4500 }] };
    if (!(await store.get("shops", SHOP))) await store.insert("shops", { id: SHOP, config });
    clock.advance(1000);
    const row = await store.update("shops", SHOP, { config, live_queue: { waiting: 3 } });
    assert.equal(row.id, SHOP);
    assert.equal(row.shop_id, SHOP);
    assert.deepEqual(row.config, config);
    assert.deepEqual(row.live_queue, { waiting: 3 });
    assert.deepEqual(await store.get("shops", SHOP), row);

    const theirs = await other();
    assert.equal(await theirs.get("shops", SHOP), null);
    assert.equal(await theirs.update("shops", SHOP, { live_queue: { waiting: 99 } }), null);
    assert.deepEqual((await store.get("shops", SHOP)).live_queue, { waiting: 3 });
  });

  /* ---------- one shop cannot see another ---------- */

  await run("two shops: rows are invisible and untouchable from the other shop", async (store, clock, other) => {
    const theirs = await other();
    await store.insert("clients", { id: CL(1), name: "Ours", email_lc: "ana@example.com" });
    await store.insert("vouchers", { id: VC(1), initial_cents: 5000, balance_cents: 5000 });
    await theirs.insert("clients", { id: CL(2), name: "Theirs", email_lc: "ana@example.com" });

    assert.equal(await theirs.get("clients", CL(1)), null);
    assert.deepEqual(ids(await theirs.find("clients")), [CL(2)]);
    assert.deepEqual(ids(await theirs.find("clients", { email_lc: "ana@example.com" })), [CL(2)]);
    assert.deepEqual(ids(await store.find("clients")), [CL(1)]);
    assert.equal((await theirs.find("clients"))[0].shop_id, OTHER);

    assert.equal(await theirs.update("clients", CL(1), { name: "Taken over" }), null);
    assert.equal(await theirs.bump("vouchers", VC(1), "balance_cents", -5000, { min: 0 }), null);
    await theirs.remove("clients", CL(1));
    await theirs.remove("vouchers", VC(1));
    assert.equal((await store.get("clients", CL(1))).name, "Ours");
    assert.equal((await store.get("vouchers", VC(1))).balance_cents, 5000);

    await theirs.tx(async (tx) => {
      assert.equal(await tx.get("clients", CL(1)), null);
      assert.deepEqual(ids(await tx.find("clients")), [CL(2)]);
    });
  });

  await run("two shops: the same resource, item, counter and limiter key do not meet", async (store, clock, other) => {
    const theirs = await other();

    // The same chair at the same time.
    await store.reserve([slot(10, 11)]);
    const [row] = await theirs.reserve([slot(10, 11)]);
    assert.equal(row.shop_id, OTHER);
    await throwsCode(() => theirs.reserve([slot(10, 11, { booking_id: BK(2) })]), "slot_taken");
    await theirs.release(BK(1));
    assert.equal((await store.find("reservations", { booking_id: BK(1) }))[0].active, true, "their release does not free our time");
    assert.equal((await theirs.find("reservations", { booking_id: BK(1) }))[0].active, false);

    // The same item id.
    await store.insert("stock", { id: "taco", left: 5 });
    await theirs.insert("stock", { id: "taco", left: 1 });
    await theirs.takeStock([{ id: "taco", qty: 1 }]);
    await throwsCode(() => theirs.takeStock([{ id: "taco", qty: 1 }]), "sold_out");
    assert.equal((await store.get("stock", "taco")).left, 5);
    await store.takeStock([{ id: "taco", qty: 2 }]);
    await theirs.giveStock([{ id: "taco", qty: 4 }]);
    assert.equal((await store.get("stock", "taco")).left, 3);
    assert.equal((await theirs.get("stock", "taco")).left, 4);

    // The same counter name.
    assert.equal(await store.next("order:2027-01-01"), 1);
    assert.equal(await store.next("order:2027-01-01"), 2);
    assert.equal(await theirs.next("order:2027-01-01"), 1);

    // The same limiter key.
    assert.equal(await store.hit("op:book.start:local", 60, 1), true);
    assert.equal(await store.hit("op:book.start:local", 60, 1), false);
    assert.equal(await theirs.hit("op:book.start:local", 60, 1), true);
  });
}
