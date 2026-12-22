/* Storage on the device (store-local.js): the shared suite first, then what
   only a device can do: close and open again, two tabs, a full or broken
   storage, photos in IndexedDB.

   Run: node --test sites/core/test/store-local.test.mjs */

import test from "node:test";
import { strict as assert } from "node:assert";
import { performance } from "node:perf_hooks";
import "../tables.js";
import "../store-local.js";
import { quick } from "./pace.mjs";
import storeContract from "./store-contract.mjs";

const Local = globalThis.CoreStoreLocal;
const T0 = Date.UTC(2027, 0, 1);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const KEY = "core:test-shop:v2";
const now = () => T0;

/* A stand-in for localStorage that counts, and that can be told to fail. */
function makeStorage() {
  const map = new Map();
  return {
    map,
    writes: 0,
    fail: { get: false, set: false, remove: false },
    getItem(key) {
      if (this.fail.get) throw new Error("no reading");
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (this.fail.set) throw new Error("full");
      this.writes += 1;
      map.set(key, String(value));
    },
    removeItem(key) {
      if (this.fail.remove) throw new Error("no removing");
      map.delete(key);
    }
  };
}

const openOn = (storage, more) => Local.open("test-shop", Object.assign({ storage, now }, more));
const names = async (store) => (await store.find("clients", {}, { order: "name" })).map((row) => row.name);
const settle = () => new Promise((resolve) => setImmediate(resolve));

/* A promise and its handles, to stop a transaction halfway without a clock. */
function gate() {
  const out = {};
  out.promise = new Promise((resolve) => { out.open = resolve; });
  return out;
}

/* ---------- the shared suite ---------- */

test("store contract, in memory", (t) => storeContract(t, (shopId, options) => {
  return Local.open(shopId || "test-shop", { memory: true, now: options.now });
}));

test("store contract, on a storage object", (t) => {
  let storage = null;
  return storeContract(t, (shopId, options) => {
    if (!shopId) storage = makeStorage();
    return Local.open(shopId || "test-shop", { storage, now: options.now });
  });
});

/* ---------- the document ---------- */

test("everything survives closing the page and opening it again", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  const client = await store.insert("clients", { name: "Ana", tags: ["vip"], address: { city: "Torrance" }, created_at: T0 - DAY });
  await store.insert("bookings", { client_id: client.id, start_at: T0, lines: [{ id: "cut", qty: 1 }] });
  await store.insert("shops", { id: "test-shop", config: { name: "Test" } });
  await store.reserve([{ resource_id: "ana", start_at: T0, end_at: T0 + HOUR, booking_id: "bk_1" }]);
  await store.next("ref");
  await store.hit("key", 60, 5);
  assert.deepEqual([...storage.map.keys()], [KEY], "one document per shop");

  const again = openOn(storage);
  for (const table of globalThis.CoreTables.names) {
    assert.deepEqual(await again.find(table), await store.find(table), table);
  }
  await assert.rejects(again.reserve([{ resource_id: "ana", start_at: T0, end_at: T0 + HOUR }]), { code: "slot_taken" });
  assert.equal(await again.next("ref"), 2);
});

test("letters of every alphabet come back as they were, and the document is made of plain ones", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  const name = "Zoë \u2019\u201c\u4e2d\ud83d\ude42 \\u2019 \"quoted\" \u2028";
  const row = await store.insert("clients", { name, tags: [name], address: { ["street \u2019"]: name } });
  await store.update("clients", row.id, { summary: name });
  assert.ok(![...storage.map.get(KEY)].some((letter) => letter.codePointAt(0) > 255), "one byte a letter in the browser's storage");
  assert.deepEqual(await openOn(storage).find("clients"), await store.find("clients"));
  assert.equal((await openOn(storage).get("clients", row.id)).summary, name);
});

test("a transaction is written once, when it commits; reads and refused work write nothing", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  await store.tx(async (tx) => {
    await tx.insert("clients", { name: "Ana" });
    await tx.tx((inner) => inner.insert("clients", { name: "Bo" }));
    assert.equal(storage.writes, 0, "nothing is written halfway");
  });
  assert.equal(storage.writes, 1);
  await store.find("clients");
  await store.tx((tx) => tx.find("clients"));
  await store.update("clients", "cl_none", { name: "x" });
  await assert.rejects(store.tx(async (tx) => {
    await tx.insert("clients", { name: "Cy" });
    throw new Error("no");
  }));
  assert.equal(storage.writes, 1);
  await store.insert("clients", { name: "Di" });
  assert.equal(storage.writes, 2, "a write outside a transaction is written at once");
});

test("rollback: memory, the document and the indexes are as they were", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  const ana = await store.insert("clients", { name: "Ana", email_lc: "ana@example.com" });
  const before = storage.map.get(KEY);
  await assert.rejects(store.tx(async (tx) => {
    await tx.update("clients", ana.id, { email_lc: "new@example.com" });
    await tx.insert("clients", { name: "Bo", email_lc: "ana@example.com" });
    await tx.tx(async (inner) => {
      await inner.update("clients", ana.id, { name: "Twice" });
      await inner.update("clients", ana.id, { name: "Three times" });
    });
    throw new Error("no");
  }));
  assert.equal(storage.map.get(KEY), before);
  assert.deepEqual((await store.find("clients", { email_lc: "ana@example.com" })).map((row) => row.name), ["Ana"]);
  assert.deepEqual(await store.find("clients", { email_lc: "new@example.com" }), []);
  await assert.rejects(store.insert("clients", { email_lc: "ana@example.com" }), { code: "conflict", field: "email_lc" });
  await store.insert("clients", { email_lc: "new@example.com" });
});

test("a damaged document is replaced by an empty one, and the store says so", async () => {
  const other = JSON.stringify({ v: 2, shop: "other-shop", tables: { clients: [{ id: "cl_1", name: "Theirs" }] } });
  for (const text of ["", "{not json", "null", "7", "[]", "{\"v\":1}", "{\"v\":2,\"shop\":\"test-shop\"}", other]) {
    const storage = makeStorage();
    storage.map.set(KEY, text);
    const store = openOn(storage);
    assert.deepEqual(await store.find("clients"), [], text);
    assert.match(store.info().notice, /could not be read/);
    assert.equal(store.info().memory, false);
    assert.equal(JSON.parse(storage.map.get(KEY)).shop, "test-shop", "replaced at once");
    await store.insert("clients", { name: "Ana" });
    assert.equal(store.info().notice, null);
    assert.deepEqual(await names(openOn(storage)), ["Ana"]);
  }
});

test("rows from an older version of tables.js are brought up to date", async () => {
  const storage = makeStorage();
  storage.map.set(KEY, JSON.stringify({
    v: 2, shop: "test-shop", savedAt: T0, tables: {
      gone: [{ id: "x" }],
      clients: [{ id: "cl_1", name: "Ana", nickname: "A", marketing_ok: "yes", created_at: 5 }, { name: "no id" }, null, 7],
      orders: "not a list"
    }
  }));
  const store = openOn(storage);
  const [row, ...rest] = await store.find("clients");
  assert.equal(rest.length, 0);
  assert.equal(row.name, "Ana");
  assert.equal("nickname" in row, false);
  assert.equal(row.marketing_ok, false, "a value of the wrong kind is treated as missing");
  assert.deepEqual(row.tags, []);
  assert.equal(row.shop_id, "test-shop");
  assert.equal(row.created_at, 5);
  assert.equal(row.updated_at, 5);
});

test("info: when it was first and last saved", async () => {
  let t = T0;
  const storage = makeStorage();
  const store = Local.open("test-shop", { storage, now: () => t });
  assert.deepEqual(store.info(), { memory: false, savedAt: null, startedAt: null, notice: null });
  await store.insert("clients", { name: "Ana" });
  t += DAY;
  await store.insert("clients", { name: "Bo" });
  assert.deepEqual(store.info(), { memory: false, savedAt: T0 + DAY, startedAt: T0, notice: null });
  assert.deepEqual(openOn(storage).info(), store.info());
});

/* ---------- storage that is missing, broken or full ---------- */

test("no storage: it runs in memory and says so", async () => {
  const store = Local.open("test-shop", { memory: true, now });
  await store.insert("clients", { name: "Ana" });
  assert.deepEqual(await names(store), ["Ana"]);
  assert.equal(store.info().memory, true);
  assert.equal(store.info().savedAt, null);
  assert.match(store.info().notice, /gone when the page is closed/);
});

test("localStorage: used when it works, and only touching it may throw", async () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const listening = [];
  const realAdd = globalThis.addEventListener;
  const realRemove = globalThis.removeEventListener;
  globalThis.addEventListener = (name, fn) => listening.push([name, fn]);
  globalThis.removeEventListener = (name, fn) => listening.splice(listening.findIndex((one) => one[1] === fn), 1);
  const put = (descriptor) => Object.defineProperty(globalThis, "localStorage", Object.assign({ configurable: true }, descriptor));
  try {
    const storage = makeStorage();
    put({ value: storage });
    const store = Local.open("test-shop", { now });
    await store.insert("clients", { name: "Ana" });
    assert.equal(store.info().memory, false);
    assert.ok(storage.map.has(KEY));

    // The browser tells this tab about a write in another one.
    const seen = [];
    store.onChange((change) => seen.push(change));
    await openOn(storage).insert("clients", { name: "Bo" });
    const [, onStorage] = listening[0];
    onStorage({ key: "something-else" });
    await settle();
    assert.equal(seen.length, 0);
    onStorage({ key: KEY });
    await settle();
    assert.deepEqual(seen, [{ tables: ["clients"], elsewhere: true, notice: null }]);
    onStorage({ key: KEY });
    await settle();
    assert.equal(seen.length, 1, "told once");
    storage.map.clear();
    onStorage({ key: null }); // localStorage.clear()
    await settle();
    assert.equal(seen.length, 2);
    assert.deepEqual(await names(store), []);
    const listeners = listening.length;
    store.close();
    assert.equal(listening.length, listeners - 1, "close stops listening");

    put({ get() { throw new Error("SecurityError"); } });
    assert.equal(Local.open("test-shop", { now }).info().memory, true);
    put({ value: undefined });
    assert.equal(Local.open("test-shop", { now }).info().memory, true);
    const unreadable = makeStorage();
    unreadable.fail.get = true;
    put({ value: unreadable });
    assert.equal(Local.open("test-shop", { now }).info().memory, true);
  } finally {
    globalThis.addEventListener = realAdd;
    globalThis.removeEventListener = realRemove;
    if (real) Object.defineProperty(globalThis, "localStorage", real);
    else delete globalThis.localStorage;
  }
});

test("storage that can not be read when it opens still works, in memory", async () => {
  const storage = makeStorage();
  storage.fail.get = true;
  storage.fail.set = true;
  const store = openOn(storage);
  assert.equal(store.info().memory, true);
  await store.insert("clients", { name: "Ana" });
  await store.update("clients", (await store.find("clients"))[0].id, { name: "Ana Diaz" });
  assert.deepEqual(await names(store), ["Ana Diaz"]);
  assert.equal(store.info().memory, true);
});

test("storage that stops reading halfway does not lose what is in memory", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  await store.insert("clients", { name: "Ana" });
  storage.fail.get = true;
  await store.insert("clients", { name: "Bo" });
  assert.deepEqual(await names(store), ["Ana", "Bo"]);
  storage.fail.get = false;
  assert.deepEqual(await names(openOn(storage)), ["Ana", "Bo"], "writing still worked");
});

test("a full device: work goes on in memory, the page is told, and it is saved once there is room", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  const notices = [];
  store.onChange((change) => notices.push(change.notice));
  await store.insert("clients", { name: "Ana" });
  storage.fail.set = true;
  await store.insert("clients", { name: "Bo" });
  await store.insert("clients", { name: "Cy" });
  assert.deepEqual(await names(store), ["Ana", "Bo", "Cy"]);
  assert.equal(store.info().memory, true);
  assert.match(store.info().notice, /out of space/);
  assert.equal(notices[0], null);
  assert.match(notices[1], /out of space/);
  assert.deepEqual(await names(openOn(storage)), ["Ana"]);

  // Another tab writes meanwhile. What this one could not save is kept on top.
  storage.fail.set = false;
  await openOn(storage).insert("clients", { name: "Di" });
  assert.deepEqual(await names(store), ["Ana", "Bo", "Cy", "Di"]);
  await store.insert("clients", { name: "Ed" });
  assert.deepEqual(store.info(), { memory: false, savedAt: T0, startedAt: T0, notice: null });
  assert.deepEqual(await names(openOn(storage)), ["Ana", "Bo", "Cy", "Di", "Ed"]);
});

/* ---------- two tabs ---------- */

test("two tabs: each reads what the other wrote, and neither loses a write", async () => {
  const storage = makeStorage();
  const site = openOn(storage);
  const console_ = openOn(storage);
  const ana = await site.insert("clients", { name: "Ana" });
  assert.deepEqual(await names(console_), ["Ana"], "a read looks again");
  await console_.update("clients", ana.id, { name: "Ana Diaz" });
  assert.equal((await site.get("clients", ana.id)).name, "Ana Diaz");
  await site.tx(async (tx) => {
    assert.equal((await tx.get("clients", ana.id)).name, "Ana Diaz", "a transaction starts from the newest document");
    await tx.insert("clients", { name: "Bo" });
  });
  await console_.insert("clients", { name: "Cy" });
  for (const store of [site, console_, openOn(storage)]) assert.deepEqual(await names(store), ["Ana Diaz", "Bo", "Cy"]);
  assert.equal(await site.next("ref"), 1);
  assert.equal(await console_.next("ref"), 2);
  await console_.reserve([{ resource_id: "ana", start_at: T0, end_at: T0 + HOUR }]);
  await assert.rejects(site.reserve([{ resource_id: "ana", start_at: T0, end_at: T0 + HOUR }]), { code: "slot_taken" });
});

test("two tabs: a write that lands in the middle of the other tab's transaction is kept", async () => {
  const storage = makeStorage();
  const a = openOn(storage);
  const b = openOn(storage);
  const ana = await a.insert("clients", { name: "Ana" });
  const bo = await a.insert("clients", { name: "Bo" });
  await b.find("clients");
  const middle = gate();
  const work = a.tx(async (tx) => {
    await tx.update("clients", ana.id, { name: "Ana by a" });
    await tx.remove("clients", bo.id);
    await middle.promise;
    await tx.insert("clients", { name: "New by a" });
  });
  await settle();
  await b.insert("clients", { name: "New by b" });
  middle.open();
  await work;
  for (const store of [a, b, openOn(storage)]) assert.deepEqual(await names(store), ["Ana by a", "New by a", "New by b"]);
});

/* Two views on one storage, as two browser processes have: each sees its own writes at
   once and the other's only when they are delivered. The last write to arrive stays. */
function makeLateStorage() {
  const line = [];
  const views = [makeStorage(), makeStorage()];
  views.forEach((view, i) => {
    const { setItem, removeItem } = view;
    view.setItem = function (key, value) {
      setItem.call(this, key, value);
      line.push([1 - i, key, value]);
    };
    view.removeItem = function (key) {
      removeItem.call(this, key);
      line.push([1 - i, key, null]);
    };
  });
  /* Deliver everything, letting each store react to what it is told, until nothing is on its way. */
  const deliver = async (stores) => {
    let rounds = 0;
    while (line.length) {
      rounds += 1;
      assert.ok(rounds < 20, "the tabs keep answering each other");
      for (const [to, key, value] of line.splice(0)) {
        if (value === null) views[to].map.delete(key);
        else views[to].map.set(key, value);
        await stores[to].find("clients");
      }
    }
  };
  return { views, deliver };
}

test("two tabs: writes that cross each other on the way are all kept, and the tabs settle", async () => {
  const { views, deliver } = makeLateStorage();
  const stores = views.map((view) => openOn(view));
  const [a, b] = stores;
  const ana = await a.insert("clients", { name: "Ana" });
  await a.insert("clients", { name: "Goes" });
  await deliver(stores);
  for (let i = 0; i < 5; i += 1) {
    await a.insert("clients", { name: "a" + i });
    await b.insert("clients", { name: "b" + i });
  }
  await a.update("clients", ana.id, { name: "Ana Diaz" });
  await b.remove("clients", (await b.find("clients", { name: "Goes" }))[0].id);
  await deliver(stores);
  const want = ["Ana Diaz", "a0", "a1", "a2", "a3", "a4", "b0", "b1", "b2", "b3", "b4"];
  assert.deepEqual(await names(a), want);
  assert.deepEqual(await names(b), want);
  for (const view of views) assert.deepEqual(await names(openOn(view)), want);
});

test("two tabs: after a reset nothing from before comes back", async () => {
  const { views, deliver } = makeLateStorage();
  const stores = views.map((view) => openOn(view));
  const [a, b] = stores;
  await a.insert("clients", { name: "Old a" });
  await deliver(stores);
  await b.insert("clients", { name: "Old b" });
  await deliver(stores);
  await b.reset();
  await b.insert("clients", { name: "New" });
  // The other tab never sees the empty moment in between, only the new document.
  views[0].map.set(KEY, views[1].map.get(KEY));
  assert.deepEqual(await names(a), ["New"]);
  await a.insert("clients", { name: "Newer" });
  assert.deepEqual(await names(openOn(views[0])), ["New", "Newer"]);
});

test("the list of tabs in the document stays short", async () => {
  const storage = makeStorage();
  for (let i = 0; i < 70; i += 1) await openOn(storage).insert("clients", { name: "n" + i });
  const doc = JSON.parse(storage.map.get(KEY));
  assert.equal(Object.keys(doc.tabs).length, 60);
  assert.equal((await openOn(storage).find("clients")).length, 70);
});

test("a document damaged while the page is open does not empty the page", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  await store.insert("clients", { name: "Ana" });
  storage.map.set(KEY, "{broken");
  assert.deepEqual(await names(store), ["Ana"]);
  await store.insert("clients", { name: "Bo" });
  assert.deepEqual(await names(openOn(storage)), ["Ana", "Bo"]);
});

/* ---------- transactions in one page ---------- */

test("transactions started together run one after the other", async () => {
  const store = openOn(makeStorage());
  const steps = [];
  const first = gate();
  const one = store.tx(async (tx) => {
    steps.push("one starts");
    await first.promise;
    await tx.insert("clients", { name: "One" });
    steps.push("one ends");
  });
  const two = store.tx(async (tx) => {
    steps.push("two starts");
    assert.equal((await tx.find("clients")).length, 1, "it sees what the first one did");
    throw new Error("two fails");
  });
  const three = store.insert("clients", { name: "Three" }).then(() => steps.push("three"));
  await settle();
  assert.deepEqual(steps, ["one starts"], "the others wait");
  first.open();
  await one;
  await assert.rejects(two, /two fails/);
  await three;
  assert.deepEqual(steps, ["one starts", "one ends", "two starts", "three"], "a failure does not stop the queue");
  assert.deepEqual(await names(store), ["One", "Three"]);
});

test("two operations that check and then write can not both win", async () => {
  const store = openOn(makeStorage());
  const book = () => store.tx(async (tx) => {
    const taken = await tx.find("bookings", { resource_id: "ana", start_at: T0 });
    await settle(); // time for the other one to get in, if it could
    if (taken.length) return "taken";
    await tx.insert("bookings", { resource_id: "ana", start_at: T0 });
    return "booked";
  });
  assert.deepEqual((await Promise.all([book(), book(), book()])).sort(), ["booked", "taken", "taken"]);
});

test("a read outside a running transaction does not wait, and sees the rows from before it", async () => {
  const store = openOn(makeStorage());
  const ana = await store.insert("clients", { name: "Ana", email_lc: "ana@example.com" });
  const bo = await store.insert("clients", { name: "Bo" });
  await store.tx(async (tx) => {
    await tx.update("clients", ana.id, { name: "Changed", email_lc: "new@example.com" });
    await tx.update("clients", ana.id, { name: "Changed twice" });
    await tx.insert("clients", { name: "Cy" });
    await tx.remove("clients", bo.id);
    // An operation that reads through ctx.store in here must not hang.
    assert.deepEqual(await names(store), ["Ana", "Bo"]);
    assert.equal((await store.get("clients", ana.id)).name, "Ana");
    assert.equal((await store.get("clients", bo.id)).name, "Bo");
    assert.equal((await store.find("clients", { email_lc: "ana@example.com" })).length, 1);
    assert.deepEqual(await store.find("clients", { email_lc: "new@example.com" }), []);
    assert.deepEqual(await names(tx), ["Changed twice", "Cy"]);
  });
  assert.deepEqual(await names(store), ["Changed twice", "Cy"]);
});

test("a tx kept after it is over is refused, and so is a second nested one at the same time", async () => {
  const store = openOn(makeStorage());
  let kept;
  let keptInner;
  await store.tx(async (tx) => {
    kept = tx;
    const wait = gate();
    const inner = tx.tx(async (one) => {
      keptInner = one;
      await wait.promise;
    });
    await assert.rejects(tx.tx(async () => undefined), { code: "misuse" });
    wait.open();
    await inner;
    await assert.rejects(keptInner.insert("clients", { name: "Late" }), { code: "misuse" });
  });
  for (const call of [() => kept.insert("clients", {}), () => kept.find("clients"), () => kept.lock("x"), () => kept.tx(async () => 1)]) {
    await assert.rejects(call(), { code: "misuse" });
  }
  await assert.rejects(store.tx("not a function"), { code: "misuse" });
  assert.deepEqual(await store.find("clients"), []);
});

/* ---------- onChange and reset ---------- */

test("onChange: after a commit, with the tables that changed; not for reads or work undone", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  const seen = [];
  const off = store.onChange((change) => seen.push(change));
  store.onChange(() => { throw new Error("a listener that fails"); });
  const realError = console.error;
  console.error = () => undefined;
  try {
    await store.tx(async (tx) => {
      await tx.insert("clients", { name: "Ana" });
      await tx.insert("orders", { number: 1 });
      await settle();
      assert.equal(seen.length, 0, "not before the commit");
    });
    await settle();
    assert.deepEqual(seen, [{ tables: ["clients", "orders"], elsewhere: false, notice: null }]);
    await store.find("clients");
    await store.tx(async () => { throw new Error("no"); }).catch(() => undefined);
    await settle();
    assert.equal(seen.length, 1);

    await openOn(storage).insert("stock", { id: "taco", left: 3 });
    await store.find("stock");
    await settle();
    assert.deepEqual(seen[1], { tables: ["stock"], elsewhere: true, notice: null });
    off();
    await store.insert("clients", { name: "Bo" });
    await settle();
    assert.equal(seen.length, 2, "off() stops it");
  } finally {
    console.error = realError;
  }
});

test("reset: empties the shop here, on the device and in the other tab, and leaves other shops alone", async () => {
  const storage = makeStorage();
  const store = openOn(storage);
  const tab = openOn(storage);
  const neighbour = Local.open("other-shop", { storage, now });
  await neighbour.insert("clients", { name: "Theirs" });
  await store.insert("clients", { name: "Ana", email_lc: "ana@example.com" });
  await store.next("ref");
  await tab.find("clients");
  await store.reset();
  assert.deepEqual([...storage.map.keys()], ["core:other-shop:v2"]);
  assert.deepEqual(await names(store), []);
  assert.deepEqual(await names(tab), []);
  assert.deepEqual(await names(neighbour), ["Theirs"]);
  assert.equal(await store.next("ref"), 1);
  await store.insert("clients", { email_lc: "ana@example.com" });
});

/* ---------- speed ---------- */

test("speed: a day out of 5,000 bookings", async (t) => {
  const storage = makeStorage();
  const store = openOn(storage);
  await store.tx(async (tx) => {
    for (let i = 0; i < 5000; i += 1) {
      const start = T0 + Math.floor(i / 20) * DAY + (i % 20) * HOUR / 2;
      await tx.insert("bookings", {
        client_id: "cl_" + (i % 700), status: "confirmed", mode: "appointment", resource_id: "r" + (i % 4), start_at: start, end_at: start + HOUR,
        ref: "R" + i, idem: "i" + i, manage_hash: "m" + i, contact: { name: "Client " + i, email: "c" + i + "@example.com" },
        lines: [{ id: "cut", qty: 1, options: ["beard"], variants: {}, note: "" }], quote: { ok: true, totalCents: 4500, policy: { type: "deposit" } }
      });
    }
  });
  const run = async (times, fn) => {
    let out;
    for (let i = 0; i < times; i += 1) out = await fn(i);
    return out;
  };
  const timed = async (label, times, fn) => {
    const from = performance.now();
    const out = await run(times, fn);
    t.diagnostic(label + ": " + ((performance.now() - from) / times).toFixed(2) + " ms");
    return { out };
  };
  const day = await quick("a day's bookings of 5,000, 50 times", 250, () => run(50, (i) => store.find("bookings", { start_at: { gte: T0 + i * DAY, lt: T0 + (i + 1) * DAY } }, { order: "start_at" })));
  assert.equal(day.length, 20);
  const client = await timed("one client's bookings", 50, (i) => store.find("bookings", { client_id: "cl_" + i }));
  assert.ok(client.out.length >= 7);
  await timed("every booking", 5, () => store.find("bookings"));
  await timed("one change, saved to the document of " + Math.round(storage.map.get(KEY).length / 1024) + " KB", 20, (i) => store.insert("clients", { name: "New " + i }));
  await timed("opening the page", 3, () => openOn(storage).find("clients"));
});

/* ---------- photos and messages ---------- */

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 9, 9, 9, 9, 0x57, 0x45, 0x42, 0x50, 1]);

/* The few calls of IndexedDB the photo store makes, over a Map. */
function makeIndexedDb() {
  const state = { data: new Map(), stores: new Set(), failOpen: false, failPut: false };
  const later = (target, name, value) => queueMicrotask(() => {
    if (value !== undefined) target.result = value;
    if (target[name]) target[name]();
  });
  state.open = () => {
    const request = {};
    if (state.failOpen) {
      later(request, "onerror");
      return request;
    }
    const isNew = state.stores.size === 0;
    request.result = {
      createObjectStore: (name) => state.stores.add(name),
      transaction: () => {
        const tx = {};
        const answer = (result) => {
          later(tx, "oncomplete");
          return { result };
        };
        tx.objectStore = () => ({
          put: (value, key) => {
            if (state.failPut) {
              later(tx, "onabort");
              return {};
            }
            return answer(state.data.set(key, structuredClone(value)) && key);
          },
          get: (key) => answer(state.data.get(key)),
          delete: (key) => answer(state.data.delete(key) && undefined),
          getAllKeys: () => answer([...state.data.keys()])
        });
        return tx;
      }
    };
    queueMicrotask(() => {
      if (isNew) request.onupgradeneeded();
      request.onsuccess();
    });
    return request;
  };
  return state;
}

const read = async (address) => new Uint8Array(await (await fetch(address)).arrayBuffer());

for (const kind of ["memory", "IndexedDB"]) {
  test("photos, " + kind + ": put, read back, replace, remove", async () => {
    const factory = makeIndexedDb();
    const options = kind === "memory" ? { memory: true } : { indexedDB: factory };
    const files = Local.files("test-shop", options);
    assert.deepEqual(await files.put("cl_1/ph_1.jpg", JPEG, "image/jpeg"), { path: "cl_1/ph_1.jpg" });
    assert.deepEqual(await read(await files.url("cl_1/ph_1.jpg")), JPEG);
    assert.equal(await files.url("cl_1/ph_1.jpg"), await files.url("cl_1/ph_1.jpg"), "one address for one photo");
    await files.put("cl_1/ph_1.jpg", PNG.buffer, "image/png");
    const response = await fetch(await files.url("cl_1/ph_1.jpg"));
    assert.equal(response.headers.get("content-type"), "image/png");
    if (kind === "IndexedDB") {
      assert.deepEqual([...factory.data.keys()], ["test-shop/cl_1/ph_1.jpg"]);
      assert.deepEqual(await read(await Local.files("test-shop", options).url("cl_1/ph_1.jpg")), PNG, "after the page is opened again");
      assert.equal(await Local.files("other-shop", options).url("cl_1/ph_1.jpg"), null, "another shop does not see it");
    }
    const old = await files.url("cl_1/ph_1.jpg");
    await files.remove("cl_1/ph_1.jpg");
    await files.remove("cl_1/ph_1.jpg");
    assert.equal(await files.url("cl_1/ph_1.jpg"), null);
    await assert.rejects(fetch(old), "the address stops working");
  });
}

test("photos: only JPEG, PNG and WebP by their first bytes, up to 5 MB, on a plain path", async () => {
  const files = Local.files("test-shop", { memory: true });
  await files.put("cl_1/a.webp", WEBP, "image/webp");
  await files.put("cl_1/b.png", PNG);
  const text = (s) => new TextEncoder().encode(s);
  for (const bytes of [text("<svg onload=alert(1)>"), text("GIF89a......"), text("RIFF0000WAVE"), new Uint8Array(0), new Uint8Array([0xff, 0xd8])]) {
    await assert.rejects(files.put("cl_1/c.jpg", bytes, "image/jpeg"), { code: "bad_request" });
  }
  await assert.rejects(files.put("cl_1/c.jpg", PNG, "image/jpeg"), { code: "bad_request" }, "it says it is something else");
  for (const nothing of [null, undefined, "text", [255, 216, 255]]) await assert.rejects(files.put("cl_1/c.jpg", nothing), { code: "bad_request" });
  const big = new Uint8Array(5 * 1024 * 1024 + 1);
  big.set(JPEG);
  await assert.rejects(files.put("cl_1/c.jpg", big), { code: "bad_request", message: /5 MB/ });
  await files.put("cl_1/c.jpg", big.subarray(0, big.length - 1), "image/jpeg");
  for (const path of ["../x.jpg", "a//b.jpg", "/a.jpg", "cl_1/x.svg", "cl_1/x", "", null, "a/b\\c.jpg", "a/b.jpg\n"]) {
    await assert.rejects(files.put(path, JPEG), { code: "misuse" }, String(path));
  }
});

test("photos: a view on part of a larger buffer keeps only its own bytes", async () => {
  const files = Local.files("test-shop", { memory: true });
  const whole = new Uint8Array([9, 9, ...JPEG, 9]);
  await files.put("cl_1/a.jpg", whole.subarray(2, 2 + JPEG.length));
  whole.fill(0);
  assert.deepEqual(await read(await files.url("cl_1/a.jpg")), JPEG);
});

test("photos: a browser that will not open the database, or is full, keeps them while the page is open", async () => {
  const closed = makeIndexedDb();
  closed.failOpen = true;
  const one = Local.files("test-shop", { indexedDB: closed });
  await one.put("cl_1/a.jpg", JPEG);
  assert.deepEqual(await read(await one.url("cl_1/a.jpg")), JPEG);

  const throws = Local.files("test-shop", { indexedDB: { open() { throw new Error("SecurityError"); } } });
  await throws.put("cl_1/a.jpg", JPEG);
  assert.ok(await throws.url("cl_1/a.jpg"));

  const full = makeIndexedDb();
  const two = Local.files("test-shop", { indexedDB: full });
  await two.put("cl_1/a.jpg", JPEG);
  full.failPut = true;
  await two.put("cl_1/a.jpg", PNG);
  assert.deepEqual(await read(await two.url("cl_1/a.jpg")), PNG, "the newest one shows");
});

test("photos: reset removes this shop's and no other", async () => {
  const factory = makeIndexedDb();
  const mine = Local.files("test-shop", { indexedDB: factory });
  const theirs = Local.files("test-shop-two", { indexedDB: factory });
  await mine.put("cl_1/a.jpg", JPEG);
  await mine.url("cl_1/a.jpg");
  await theirs.put("cl_1/a.jpg", JPEG);
  await mine.reset();
  assert.equal(await mine.url("cl_1/a.jpg"), null);
  assert.ok(await theirs.url("cl_1/a.jpg"));
});

test("mail: a demo never sends", async () => {
  assert.deepEqual(await Local.mail().send({ channel: "email", to: "ana@example.com", subject: "x", text: "y" }), { ok: false, held: "demo" });
});
