/* The shop's client book: node --test sites/core/test/ops-clients.test.mjs

   January 5, 2027 is a Tuesday. At the barber a haircut is $40 with half of it as a deposit. At the spa a sauna
   session is $35, paid ahead, and a pack of five is $150.

   The rig keeps photos in memory but gives addresses nobody can load. Sharing a photo reads it back through its
   address, so this file brings a storage of its own whose addresses hold the photo itself. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { start as startRig, load } from "./harness.mjs";
import { quick } from "./pace.mjs";
import { barber, carcare, restaurant, spa } from "./shops.mjs";

await load();
const Ops = globalThis.CoreOps;
const Tables = globalThis.CoreTables;
const DAY = 24 * 60 * 60 * 1000;

const ROSA = { name: "Rosa Marin", email: "Rosa@Example.com", phone: "555-010-2222" };
const DAN = { name: "Dan Cole", email: "dan@example.com", phone: "555-010-3333" };
const NOBODY = "aaaaaaaaaaaaaaaaaaaa";

/* ---------- helpers ---------- */

function makeFiles() {
  const kept = new Map();
  const files = {
    kept, failPut: false, failRemove: false,
    put: async (path, bytes, type) => {
      if (files.failPut) throw new Error("the storage is full");
      kept.set(path, { bytes, type });
      return { path };
    },
    url: async (path) => (kept.has(path) ? "data:" + kept.get(path).type + ";base64," + Buffer.from(kept.get(path).bytes).toString("base64") : null),
    remove: async (path) => {
      if (files.failRemove) throw new Error("the storage does not answer");
      kept.delete(path);
    }
  };
  return files;
}

const open = (shop, options) => startRig(shop, Object.assign({ files: makeFiles() }, options));
const slotAt = (rig, text, resourceId) => Object.assign({ start: rig.at(text) }, resourceId ? { resourceId } : {});
const keys = (object) => Object.keys(object).sort();
const sameKeys = (object, names, what) => assert.deepEqual(keys(object), names.split(" ").sort(), what);

async function book(rig, more, auth) {
  const args = Object.assign({ client: ROSA, agreed: true, idem: rig.idem() }, more);
  if (auth) delete args.client;
  const made = await rig.ok("book.start", args, auth);
  if (made.payment) assert.equal((await rig.pay(made.payment)).ok, true);
  return (await rig.rows("bookings", { ref: made.booking.ref }))[0];
}

const cut = (rig, text, more, auth) => book(rig, Object.assign({ lines: [{ id: "cut" }], slot: slotAt(rig, text, "ana") }, more), auth);
const sauna = (rig, text, more, auth) => book(rig, Object.assign({ lines: [{ id: "session" }], slot: slotAt(rig, text) }, more), auth);

async function finish(rig, booking, tip) {
  rig.clock.set(booking.end_at);
  await rig.ok("admin.checkout.pay", { bookingId: booking.id, method: "cash", tipCents: tip || 0, idem: rig.idem() }, rig.staff);
  await rig.ok("admin.booking.status", { id: booking.id, status: "done" }, rig.staff);
}

async function buy(rig, op, args, auth) {
  const who = op === "gift.start" ? { from: ROSA } : { client: ROSA };
  const made = await rig.ok(op, Object.assign(auth ? {} : who, args, { idem: rig.idem() }), auth);
  assert.equal((await rig.pay(made.payment)).ok, true);
  return made;
}

async function add(rig, person, more) {
  return (await rig.ok("admin.client.save", Object.assign({}, person, more), rig.owner)).client;
}

const get = (rig, id, who) => rig.ok("admin.client.get", { id }, who || rig.owner);
const byEmail = async (rig, email) => (await rig.rows("clients", { email_lc: email.toLowerCase() }))[0];

/* A visit from before, with its reservation, as the calendar would have it. */
async function oldVisit(rig, clientId, start, more) {
  const row = await rig.store.insert("bookings", Object.assign({
    client_id: clientId, ref: "OLD" + start, status: "done", mode: "appointment", start_at: start, end_at: start + 1800000, resource_id: "ana",
    lines: [{ id: "cut", qty: 1 }], quote: { lines: [{ id: "cut", name: "Haircut", qty: 1, totalCents: 4000 }], totalCents: 4000 }, contact: {}
  }, more));
  await rig.store.reserve([{ resource_id: row.resource_id, booking_id: row.id, start_at: row.start_at, end_at: row.end_at, units: 1, capacity: 1 }]);
  return row;
}

/* Every row of every table as text, to look for what should not be there any more. */
async function everyTable(rig) {
  const out = {};
  for (const table of Object.keys(Tables.tables)) out[table] = JSON.stringify(await rig.rows(table));
  return out;
}

async function assertNowhere(rig, words) {
  const all = await everyTable(rig);
  for (const table of Object.keys(all)) {
    for (const word of words) assert.ok(!all[table].toLowerCase().includes(word.toLowerCase()), word + " is still in " + table + ": " + all[table].slice(0, 400));
  }
}

/* ---- photos made of nothing but their headers ---- */

const text = (words) => Array.from(words, (letter) => letter.charCodeAt(0));
const two = (value) => [value >> 8, value & 255];

/* One entry, tag 0x8825, pointing to a list with one position in it. order: "II" or "MM". */
function exif(order, tag, inside) {
  const little = order === "II";
  const number = (value, size) => {
    const bytes = [];
    for (let at = 0; at < size; at += 1) bytes.push((value >> (8 * (little ? at : size - 1 - at))) & 255);
    return bytes;
  };
  return [].concat(
    text(order), number(42, 2), number(8, 4),
    number(1, 2), number(tag, 2), number(4, 2), number(1, 4), number(26, 4), number(0, 4),
    number(1, 2), number(inside === undefined ? 2 : inside, 2), number(5, 2), number(3, 4), number(0, 4), number(0, 4)
  );
}

function jpeg(width, height, blocks) {
  const app = (bytes) => [0xff, 0xe1].concat(two(bytes.length + 2), bytes);
  return [0xff, 0xd8].concat(...(blocks || []).map(app), [0xff, 0xc0], two(17), [8], two(height), two(width), [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1], [0xff, 0xda], two(2), [1, 2, 3], [0xff, 0xd9]);
}

function png(width, height, more) {
  const four = (value) => two(value >> 16).concat(two(value & 65535));
  return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].concat(four(13), text("IHDR"), four(width), four(height), [8, 2, 0, 0, 0], four(0), more || []);
}

function webp(width, height, more) {
  const three = (value) => [value & 255, (value >> 8) & 255, (value >> 16) & 255];
  return text("RIFF").concat([0, 0, 0, 0], text("WEBPVP8X"), [10, 0, 0, 0, 0, 0, 0, 0], three(width - 1), three(height - 1), more || []);
}

const file = (type, bytes) => ({ type, base64: Buffer.from(bytes).toString("base64") });
const PHOTO = file("image/jpeg", jpeg(640, 480));

/* ---------- the list ---------- */

test("search: by name in any order, email, phone digits and number plate", async () => {
  const rig = await open(carcare());
  const rosa = await add(rig, ROSA);
  const dan = await add(rig, { name: "Dan Cole Marin", email: "dan@example.com", phone: "555-010-3333" });
  await add(rig, { name: "Zed", email: "zed@example.com" });
  await rig.ok("admin.client.vehicle.save", { clientId: dan.id, vehicle: { make: "Kia", plate: "8ABC123" } }, rig.staff);
  const find = async (q) => (await rig.ok("admin.clients", { q }, rig.staff)).rows.map((row) => row.name).sort();
  assert.deepEqual(await find("mar"), ["Dan Cole Marin", "Rosa Marin"]);
  assert.deepEqual(await find("marin rosa"), ["Rosa Marin"]);
  assert.deepEqual(await find("ROSA@exam"), ["Rosa Marin"]);
  assert.deepEqual(await find("010-3333"), ["Dan Cole Marin"]);
  assert.deepEqual(await find("0102222"), ["Rosa Marin"]);
  assert.deepEqual(await find("8abc"), ["Dan Cole Marin"]);
  assert.deepEqual(await find("8ABC 123"), ["Dan Cole Marin"]);
  assert.deepEqual(await find("nobody at all"), []);
  assert.deepEqual(await find("%%"), []);
  const row = (await rig.ok("admin.clients", { q: "rosa" }, rig.staff)).rows[0];
  assert.equal(row.id, rosa.id);
  sameKeys(row, "id name phone email tags lastVisitAt nextVisitAt visits orders scans noShows flags sample");
  sameKeys((await rig.ok("admin.clients", { q: "rosa" }, rig.owner)).rows[0], "id name phone email tags lastVisitAt nextVisitAt visits orders scans noShows flags sample spentCents unpaidCents");
  await rig.check();
});

test("staff search, they do not browse: 2 letters, 25 rows, no spending", async () => {
  const rig = await open(barber());
  for (let i = 0; i < 60; i += 1) await add(rig, { name: "Client " + String(i).padStart(2, "0") });
  for (const args of [{}, { q: "" }, { q: "c" }, { q: "  c " }]) await rig.refused("admin.clients", args, "bad_request", rig.staff);
  await rig.refused("admin.clients", { q: "client", sort: "spend" }, "not_allowed", rig.staff);
  const seen = await rig.ok("admin.clients", { q: "client", sort: "name", page: 2 }, rig.staff);
  assert.deepEqual([seen.rows.length, seen.total, seen.page, seen.pages, seen.rows[0].name], [25, 60, 1, 1, "Client 00"], "there is no second page to turn to");
  const all = await rig.ok("admin.clients", { sort: "name", page: 2 }, rig.owner);
  assert.deepEqual([all.rows.length, all.total, all.page, all.pages, all.rows[0].name], [10, 60, 2, 2, "Client 50"]);
  assert.equal((await rig.ok("admin.clients", { q: "c" }, rig.owner)).total, 60);
  assert.deepEqual((await rig.ok("admin.clients", { page: 9 }, rig.owner)).rows, []);
  await rig.refused("admin.clients", { q: "client" }, "sign_in");
  const till = await rig.asStaff("station", "Counter");
  for (const [name, args] of [["admin.clients", { q: "client" }], ["admin.client.get", { id: all.rows[0].id }], ["admin.client.save", { name: "Till" }]]) {
    assert.equal((await rig.call(name, args, till)).ok, false, name + " from a shared screen");
  }
  await rig.check();
});

test("the row of a client: visits, no-shows, next and last visit, flags, spending", async () => {
  const rig = await open(barber());
  const first = await cut(rig, "2027-01-05 11:00");
  const next = await cut(rig, "2027-01-09 10:00");
  await cut(rig, "2027-01-08 10:00", { client: DAN });
  // Someone who began to book and did not pay is not in the book.
  await rig.ok("book.start", { lines: [{ id: "cut" }], slot: slotAt(rig, "2027-01-08 13:00", "ana"), client: { name: "Halfway Hal", email: "hal@example.com" }, agreed: true, idem: rig.idem() });
  assert.deepEqual((await rig.ok("admin.clients", { sort: "name" }, rig.owner)).rows.map((row) => row.name), ["Dan Cole", "Rosa Marin"]);

  rig.clock.set(first.end_at);
  await rig.ok("admin.booking.status", { id: first.id, status: "done" }, rig.staff);
  const row = async () => (await rig.ok("admin.clients", { q: "rosa" }, rig.owner)).rows[0];
  let rosa = await row();
  assert.deepEqual([rosa.visits, rosa.noShows, rosa.lastVisitAt, rosa.nextVisitAt], [1, 0, first.start_at, next.start_at]);
  assert.deepEqual([rosa.flags.unpaid, rosa.unpaidCents, rosa.spentCents], [true, 2000, 4000]);
  await rig.ok("admin.checkout.pay", { bookingId: first.id, method: "cash", tipCents: 600, idem: rig.idem() }, rig.staff);
  rosa = await row();
  assert.deepEqual([rosa.flags.unpaid, rosa.unpaidCents, rosa.spentCents], [false, 0, 6600]);

  rig.clock.set("2027-01-08 11:00");
  const dan = (await rig.rows("bookings", { client_id: (await byEmail(rig, "dan@example.com")).id }))[0];
  await rig.ok("admin.booking.noShow", { id: dan.id, fee: "policy" }, rig.staff);
  const list = (await rig.ok("admin.clients", { sort: "spend" }, rig.owner)).rows;
  assert.deepEqual(list.map((one) => [one.name, one.spentCents, one.noShows, one.visits]), [["Rosa Marin", 6600, 0, 1], ["Dan Cole", 2000, 1, 0]]);
  assert.deepEqual((await rig.ok("admin.clients", { sort: "visits" }, rig.owner)).rows.map((one) => one.name), ["Rosa Marin", "Dan Cole"]);
  await rig.check();
});

test("a shop with a line: a code or pass shown at the counter is a visit, in the list and in the file", async () => {
  const rig = await open(carcare());
  const buys = async (who, args) => {
    const made = await rig.ok(args.planId ? "plan.start" : "code.start", Object.assign({ client: who, idem: rig.idem() }, args));
    assert.equal((await rig.pay(made.payment)).ok, true);
    const client = await byEmail(rig, who.email.toLowerCase());
    const mine = await rig.ok("account.me", {}, await rig.asClient(who.email.toLowerCase()));
    return { client, code: (mine.passes[0] || mine.codes[0]).shown || (mine.passes[0] || mine.codes[0]).code };
  };
  const rosa = await buys(ROSA, { planId: "club", vehicle: { make: "Honda", model: "Civic", plate: "8ABC123" } });
  const list = async (args) => (await rig.ok("admin.clients", args, rig.owner)).rows;
  assert.deepEqual((await list({ q: "rosa" })).map((row) => [row.scans, row.visits, row.lastVisitAt]), [[0, 0, null]], "bought, not washed yet");
  await add(rig, DAN);
  for (let day = 0; day < 3; day += 1) {
    rig.clock.forward(day ? "2d" : "1m");
    await rig.ok("admin.voucher.redeem", { code: rosa.code, uses: 1, idem: rig.idem() }, rig.staff);
  }
  const now = rig.clock.now();
  assert.deepEqual((await list({ sort: "visits" })).map((row) => [row.name, row.scans, row.visits, row.orders, row.lastVisitAt]), [["Rosa Marin", 3, 0, 0, now], ["Dan Cole", 0, 0, 0, null]]);
  assert.equal((await list({}))[0].name, "Rosa Marin", "the last one seen stands first");
  assert.equal((await rig.store.get("clients", rosa.client.id)).last_visit_at, now);
  const seen = await get(rig, rosa.client.id);
  assert.deepEqual([seen.totals.scans, seen.totals.visits, seen.totals.everyDays, seen.totals.lastVisitAt, seen.client.lastVisitAt], [3, 0, 2, now, now]);
  assert.equal(seen.totals.averageCents, Math.round(seen.totals.spentCents / 3));
  await rig.check();
});

test("the list warns about a form that is missing for a coming visit", async () => {
  const rig = await open(spa());
  await book(rig, { lines: [{ id: "massage", variants: { length: "60" } }], answers: { pressure: "Firm" }, slot: slotAt(rig, "2027-01-07 10:00", "mia") });
  const row = async () => (await rig.ok("admin.clients", { q: "rosa" }, rig.staff)).rows[0];
  assert.equal((await row()).flags.form, true);
  const token = (await rig.ok("account.me", {}, await rig.asClient("rosa@example.com"))).upcoming[0].token;
  await rig.ok("manage.form", { token, formId: "health", answers: { allergies: "Nuts" }, signedName: "Rosa Marin" });
  assert.equal((await row()).flags.form, false);
  const file_ = await get(rig, (await row()).id, rig.staff);
  assert.deepEqual(file_.forms[0].answers.find((answer) => answer.id === "allergies"), { id: "allergies", label: "Any allergies?", value: "Nuts" });
  assert.deepEqual(file_.upcoming[0].forms, [{ id: "health", name: "Health form", done: true }]);
  await rig.check();
});

test("the book stays quick with 5,000 clients and 20,000 bookings", async () => {
  const rig = await open(barber());
  const ids = [];
  const now = rig.clock.now();
  const first = ["Ana", "Ben", "Cara", "Dev", "Eli", "Fay", "Gus", "Hana", "Ivo", "June"];
  await rig.store.tx(async (tx) => {
    for (let i = 0; i < 5000; i += 1) {
      const row = await tx.insert("clients", {
        name: first[i % 10] + " Number" + i, email: "c" + i + "@example.com", email_lc: "c" + i + "@example.com", phone: "555-" + String(1000000 + i),
        phone_digits: "1555" + String(1000000 + i), provisional: false, last_visit_at: now - (i % 300) * DAY
      });
      ids.push(row.id);
    }
  });
  await rig.store.tx(async (tx) => {
    for (let i = 0; i < 20000; i += 1) {
      const start = now + ((i % 400) - 380) * DAY;
      const booking = await tx.insert("bookings", {
        client_id: ids[i % 5000], ref: "R" + i, status: start < now ? "done" : "confirmed", mode: "appointment", start_at: start, end_at: start + 1800000, resource_id: "ana",
        lines: [{ id: "cut", qty: 1 }], quote: { lines: [{ id: "cut", name: "Haircut", qty: 1, totalCents: 4000 }], totalCents: 4000 }
      });
      if (i % 2) await tx.insert("payments", { client_id: ids[i % 5000], booking_id: booking.id, kind: "balance", mode: "cash", status: "succeeded", amount_cents: 4000, captured_cents: 4000, currency: "usd" });
    }
  });
  const measure = (name, args, auth) => quick(name, 300, () => rig.ok(args.id ? "admin.client.get" : "admin.clients", args, auth));
  assert.equal((await measure("staff, a name", { q: "cara" }, rig.staff)).total, 500);
  assert.equal((await measure("staff, a phone", { q: "1004321" }, rig.staff)).total, 1);
  assert.equal((await measure("owner, recent", {}, rig.owner)).total, 5000);
  assert.equal((await measure("owner, by name, page 50", { sort: "name", page: 50 }, rig.owner)).rows.length, 50);
  assert.equal((await measure("owner, by visits", { sort: "visits" }, rig.owner)).rows.length, 50);
  assert.equal((await measure("owner, by spending", { sort: "spend" }, rig.owner)).rows[0].spentCents, 16000);
  await measure("one client", { id: ids[17] }, rig.owner);
});

/* ---------- one client ---------- */

test("the file of a client after a year of visits: newest first, and totals worked out from the rows", async () => {
  const rig = await open(barber());
  const rosa = await add(rig, ROSA);
  const start = rig.at("2026-01-06 10:00");
  const visits = [];
  for (let i = 0; i < 13; i += 1) {
    const old = await oldVisit(rig, rosa.id, start + i * 28 * DAY, { lines: [{ id: i % 4 ? "cut" : "fade", qty: 1 }], resource_id: i % 3 ? "ana" : "ben", visit_notes: "Visit " + i, ref: "Y" + i });
    await rig.store.insert("payments", { client_id: rosa.id, booking_id: old.id, kind: "balance", mode: i % 2 ? "cash" : "reader", status: "succeeded", amount_cents: 4000 + i, captured_cents: 4000 + i, currency: "usd", settled_at: old.end_at });
    visits.push(old);
  }
  await rig.store.insert("bookings", { client_id: rosa.id, ref: "NO1", status: "no_show", mode: "appointment", start_at: start + 400000000, end_at: start + 401000000, lines: [{ id: "cut", qty: 1 }], quote: { totalCents: 4000, lines: [] } });
  await rig.store.insert("bookings", { client_id: rosa.id, ref: "CA1", status: "cancelled", mode: "appointment", start_at: start + 500000000, end_at: start + 501000000, lines: [{ id: "cut", qty: 1 }], quote: { totalCents: 4000, lines: [] } });

  const seen = await get(rig, rosa.id);
  sameKeys(seen, "ok client vehicles upcoming visits orders notes photos payments cards credits plan plans vouchers forms totals");
  assert.equal(seen.visits.length, 15);
  assert.deepEqual(seen.visits.slice(0, 2).map((row) => row.ref), ["Y12", "Y11"]);
  assert.deepEqual([seen.visits[0].visitNotes, seen.visits[0].paid], ["Visit 12", 4012]);
  const spent = 13 * 4000 + 78;
  assert.deepEqual(seen.totals, {
    visits: 13, orders: 0, scans: 0, noShows: 1, cancelled: 1, spentCents: spent, averageCents: Math.round(spent / 13), unpaidCents: 0,
    usualService: { id: "cut", name: "Haircut", times: 9 }, usualPerson: { id: "ana", name: "Ana", times: 8 }, everyDays: 28,
    firstVisitAt: visits[0].start_at, lastVisitAt: visits[12].start_at
  });
  const byStaff = await get(rig, rosa.id, rig.staff);
  assert.deepEqual([byStaff.totals.spentCents, byStaff.totals.averageCents], [null, null]);
  assert.doesNotMatch(JSON.stringify(seen), /_hash|"pm"|customerId|idem/);

  // Opening a file leaves a trace of who looked at whom.
  const trail = (await rig.rows("audit")).filter((row) => row.action === "admin.client.get");
  assert.deepEqual(trail.map((row) => [row.actor_id || row.staff_id, row.target]).map((row) => row[1]), [rosa.id, rosa.id]);
  await rig.refused("admin.client.get", { id: "cl_" + NOBODY }, "not_found", rig.owner);
  await rig.check();
});

test("notes: pinned first, with who wrote them, and only their writer or the owner takes them away", async () => {
  const rig = await open(barber());
  const rosa = await add(rig, ROSA);
  const other = await rig.asStaff("staff", "Tess");
  const idem = rig.idem();
  const one = await rig.ok("admin.client.note.add", { clientId: rosa.id, body: "Likes tea", pinned: true, idem }, rig.staff);
  sameKeys(one.note, "id body pinned createdAt by");
  assert.equal((await rig.ok("admin.client.note.add", { clientId: rosa.id, body: "Likes tea", pinned: true, idem }, rig.staff)).note.id, one.note.id, "sent twice, one note");
  await rig.refused("admin.client.note.add", { clientId: rosa.id, body: "Something else", idem }, "conflict", rig.staff);
  rig.clock.forward("1h");
  const two_ = await rig.ok("admin.client.note.add", { clientId: rosa.id, body: "Runs late" }, other);
  assert.deepEqual((await get(rig, rosa.id)).notes.map((note) => [note.body, note.by.name]), [["Likes tea", "Sam"], ["Runs late", "Tess"]]);
  await rig.refused("admin.client.note.remove", { id: one.note.id }, "not_allowed", other);
  await rig.ok("admin.client.note.remove", { id: two_.note.id }, other);
  await rig.ok("admin.client.note.remove", { id: one.note.id }, rig.owner);
  await rig.refused("admin.client.note.remove", { id: one.note.id }, "not_found", rig.owner);
  await rig.refused("admin.client.note.add", { clientId: "cl_" + NOBODY, body: "x" }, "not_found", rig.staff);
  assert.deepEqual((await get(rig, rosa.id)).notes, []);
  await rig.check();
});

test("vehicles from the console: staff may add a note, and an id of someone else's car is not theirs", async () => {
  const rig = await open(carcare());
  const rosa = await add(rig, ROSA);
  const dan = await add(rig, DAN);
  const made = await rig.ok("admin.client.vehicle.save", { clientId: rosa.id, vehicle: { make: "Kia", plate: "7AAA111" }, note: "Scratch on the left door", data: { paint: 4 } }, rig.staff);
  assert.deepEqual([made.vehicle.note, made.vehicle.data], ["Scratch on the left door", { paint: 4 }]);
  await rig.refused("admin.client.vehicle.save", { clientId: dan.id, vehicle: { id: made.vehicle.id, make: "Ford" } }, "not_found", rig.staff);
  const next = await rig.ok("admin.client.vehicle.save", { clientId: rosa.id, vehicle: { id: made.vehicle.id, color: "Red" }, note: null }, rig.staff);
  assert.deepEqual([next.vehicle.color, next.vehicle.make, next.vehicle.note], ["Red", "Kia", null]);
  await rig.check();
});

/* ---------- making and changing ---------- */

test("save: a new client needs a name, an email or a phone, and is safe to send twice", async () => {
  const rig = await open(barber());
  await rig.refused("admin.client.save", { tags: ["vip"] }, "bad_request", rig.staff);
  const idem = rig.idem();
  const made = await rig.ok("admin.client.save", Object.assign({ idem, tags: ["VIP", "vip", " Early  bird "], summary: "Quiet" }, ROSA), rig.staff);
  sameKeys(made, "ok client similar");
  assert.deepEqual([made.client.tags, made.client.summary, made.client.provisional], [["VIP", "Early bird"], "Quiet", false]);
  assert.equal((await rig.ok("admin.client.save", Object.assign({ idem }, ROSA), rig.staff)).client.id, made.client.id);
  assert.equal((await rig.rows("clients")).length, 1);
  const clash = await rig.refused("admin.client.save", { name: "Someone", email: "ROSA@example.com" }, "conflict", rig.staff);
  assert.equal(clash.clientId, made.client.id);
  assert.match(clash.message, /Rosa Marin/);
  const twin = await rig.ok("admin.client.save", { name: "R. Marin", phone: "(555) 010 2222" }, rig.staff);
  assert.deepEqual(twin.similar.map((row) => row.id), [made.client.id], "the same phone is pointed out");

  const changed = await rig.ok("admin.client.save", { id: made.client.id, tags: [], summary: "", marketingOk: true }, rig.staff);
  assert.deepEqual([changed.client.tags, changed.client.summary, changed.client.marketingSource], [[], null, "staff"]);
  await rig.refused("admin.client.save", { id: made.client.id, name: null, email: null, phone: null }, "bad_request", rig.staff);
  await rig.refused("admin.client.save", { id: "cl_" + NOBODY, name: "Xavier" }, "not_found", rig.staff);
  assert.equal((await rig.rows("clients", { id: made.client.id }))[0].email, "Rosa@Example.com");
  await rig.check();
});

test("save: a changed email ends every session and tells the old address", async () => {
  const rig = await open(barber());
  const rosa = await add(rig, ROSA);
  await rig.ok("account.link", { email: "rosa@example.com" });
  const signIn = async (id) => rig.store.tx((tx) => Ops.signIn(rig.ctx(), tx, "client", id));
  const session = await signIn(rosa.id);
  assert.equal((await Ops.whoIs(rig.ctx(), session.token)).kind, "client");

  await rig.ok("admin.client.save", { id: rosa.id, name: "Rosa M", email: "rosa@example.com" }, rig.staff);
  assert.equal((await Ops.whoIs(rig.ctx(), session.token)).kind, "client", "the same address in other letters is no change");

  await rig.ok("admin.client.save", { id: rosa.id, email: "new@example.com" }, rig.staff);
  assert.equal((await Ops.whoIs(rig.ctx(), session.token)).kind, "public");
  assert.equal((await rig.rows("sessions")).length, 0, "a link that is on its way is gone too");
  await rig.sweep();
  const mail = rig.mail.filter((message) => message.to === "rosa@example.com");
  assert.equal(mail.length, 1);
  assert.doesNotMatch(mail[0].text, /new@example\.com/, "the old mailbox does not learn the new address");
  await rig.check();
});

test("save: an email that a visitor left on an unfinished booking is not a clash", async () => {
  const rig = await open(barber());
  const begin = (person) => rig.ok("book.start", { lines: [{ id: "cut" }], slot: slotAt(rig, { "Dan Cole": "2027-01-08 10:00", Rosa: "2027-01-08 13:00", Mia: "2027-01-08 16:00" }[person.name], "ana"), client: person, agreed: true, idem: rig.idem() });
  const rosa = await add(rig, { name: "Rosa Marin", phone: "555-010-2222" });
  const half = await begin({ name: "Rosa", email: "rosa@example.com" });
  const saved = await rig.ok("admin.client.save", { id: rosa.id, email: "rosa@example.com" }, rig.staff);
  assert.equal(saved.client.email, "rosa@example.com");
  assert.equal((await rig.rows("clients", { email_lc: "rosa@example.com" })).length, 1);
  // What she had begun is hers, and paying for it still works.
  assert.equal((await rig.pay(half.payment)).ok, true);
  const row = (await rig.rows("bookings"))[0];
  assert.deepEqual([row.client_id, row.status], [rosa.id, "confirmed"]);
  assert.equal((await rig.rows("cards"))[0].client_id, rosa.id);

  // With a card of her own in use, somebody else's open payment can not move over.
  const theirs = await begin(DAN);
  const refused = await rig.refused("admin.client.save", { id: rosa.id, email: DAN.email }, "conflict", rig.staff);
  assert.match(refused.message, /booking with that email address right now/);
  assert.ok(theirs.payment);
  rig.clock.forward("30m");
  await rig.sweep();
  await rig.ok("admin.client.save", { id: rosa.id, email: DAN.email }, rig.staff);
  // A new client with an address that is only on an unfinished try takes that row over.
  await begin({ name: "Mia", email: "mia@example.com" });
  const mia = await rig.ok("admin.client.save", { name: "Mia Lane", email: "mia@example.com" }, rig.staff);
  assert.deepEqual([mia.client.name, mia.client.provisional], ["Mia Lane", false]);
  rig.clock.forward("2d");
  await rig.sweep();
  assert.deepEqual((await rig.rows("clients")).map((one) => one.name).sort(), ["Mia Lane", "Rosa Marin"], "the empty rows are swept away");
  await rig.check();
});

/* ---------- joining two records ---------- */

test("merge: everything moves over, the money still adds up, and the old record is empty", async () => {
  const rig = await open(spa());
  const keep = await add(rig, { name: "Rosa Marin", phone: "555-010-2222", tags: ["VIP"] });
  await buy(rig, "pack.start", { packId: "five" });
  const old = await byEmail(rig, "rosa@example.com");
  const rosa = await rig.asClient("rosa@example.com");
  const used = await sauna(rig, "2027-01-08 10:00", { useCredit: true }, rosa);
  const paid = await sauna(rig, "2027-01-07 10:00", {}, rosa);
  await rig.ok("admin.client.note.add", { clientId: old.id, body: "Allergic to eucalyptus" }, rig.staff);
  await rig.ok("admin.client.photo.add", { clientId: old.id, file: PHOTO }, rig.staff);
  await rig.ok("admin.client.vehicle.save", { clientId: old.id, vehicle: { make: "Kia" } }, rig.staff);
  await rig.ok("admin.client.save", { id: old.id, tags: ["vip", "Regular"], summary: "Quiet room" }, rig.staff);
  const session = await rig.store.tx((tx) => Ops.signIn(rig.ctx(), tx, "client", old.id));

  await rig.refused("admin.client.save", { id: keep.id, mergeId: old.id }, "not_allowed", rig.staff);
  await rig.refused("admin.client.save", { mergeId: old.id }, "bad_request", rig.owner);
  await rig.refused("admin.client.save", { id: keep.id, mergeId: keep.id }, "bad_request", rig.owner);
  await rig.refused("admin.client.save", { id: keep.id, mergeId: "cl_" + NOBODY }, "not_found", rig.owner);
  const joined = (await rig.ok("admin.client.save", { id: keep.id, mergeId: old.id }, rig.owner)).client;
  assert.deepEqual([joined.id, joined.name, joined.email, joined.phone, joined.tags, joined.summary], [keep.id, "Rosa Marin", "Rosa@Example.com", "555-010-2222", ["VIP", "Regular"], "Quiet room"]);

  const seen = await get(rig, keep.id);
  assert.deepEqual([seen.upcoming.length, seen.notes.length, seen.photos.length, seen.vehicles.length, seen.payments.length, seen.cards.length], [2, 1, 1, 1, 2, 0]);
  assert.equal(seen.credits[0].left, 4);
  assert.equal((await Ops.whoIs(rig.ctx(), session.token)).kind, "public");
  for (const table of Object.keys(Tables.tables)) {
    if (table === "credits" || !("client_id" in Tables.tables[table].fields)) continue;
    assert.deepEqual(await rig.rows(table, { client_id: old.id }), [], table + " still points at the old record");
  }
  const balance = (id) => rig.rows("credits", { client_id: id }).then((rows) => rows.reduce((total, row) => total + row.delta, 0));
  assert.deepEqual([await balance(old.id), await balance(keep.id)], [0, 4]);
  await rig.refused("admin.client.get", { id: old.id }, "not_found", rig.owner);
  await rig.refused("admin.client.save", { id: keep.id, mergeId: old.id }, "not_found", rig.owner);

  // The person signs in with the address that came along, cancels both visits, and the credit comes back to the right place.
  const now = await rig.asClient("rosa@example.com");
  assert.equal(now.client.id, keep.id);
  const mine = await rig.ok("account.me", {}, now);
  for (const row of mine.upcoming) await rig.ok("manage.cancel", { token: row.token });
  assert.deepEqual([await balance(old.id), await balance(keep.id)], [0, 5]);
  assert.equal((await rig.store.get("bookings", used.id)).status, "cancelled");
  assert.equal((await rig.rows("payments", { booking_id: paid.id }))[0].refunded_cents, 3500);
  // And another one can be booked with it, with the card that is saved.
  await sauna(rig, "2027-01-10 10:00", { useCredit: true }, now);
  assert.equal((await rig.ok("account.me", {}, now)).credits[0].left, 4);
  // A refund of the pack takes the visits off the joined record.
  const pack = seen.payments.find((payment) => payment.purchaseId);
  await rig.ok("admin.refund", { paymentId: pack.id, amountCents: 3000, reason: "Moved away", idem: rig.idem() }, rig.owner);
  assert.deepEqual([await balance(old.id), await balance(keep.id)], [0, 3]);
  rig.clock.forward("2d");
  await rig.sweep();
  assert.equal(await rig.store.get("clients", old.id), null);
  await rig.check();
});

test("merge: a plan keeps running on the joined record and is billed again", async () => {
  const rig = await open(spa());
  const keep = await add(rig, DAN);
  await add(rig, ROSA);
  const rosa = await rig.asClient("rosa@example.com");
  await buy(rig, "plan.start", { planId: "monthly" }, rosa);
  await sauna(rig, "2027-01-06 10:00", { useCredit: true }, rosa);
  const old = rosa.client.id;
  await rig.ok("admin.client.save", { id: keep.id, mergeId: old }, rig.owner);
  const dan = await rig.asClient("dan@example.com");
  assert.equal(dan.client.id, keep.id, "the record that is kept keeps its own address");
  let mine = await rig.ok("account.me", {}, dan);
  assert.deepEqual([mine.plan.left.period, mine.upcoming.length, mine.cards.length], [7, 1, 1]);
  await rig.ok("manage.cancel", { token: mine.upcoming[0].token });
  assert.equal((await rig.ok("account.me", {}, dan)).plan.left.period, 8);
  rig.clock.set("2027-02-06 09:00");
  await rig.sweep();
  mine = await rig.ok("account.me", {}, dan);
  assert.deepEqual([mine.plan.status, mine.plan.left.period, mine.receipts.length], ["active", 8, 2]);
  await rig.check();
});

test("merge: two records with a card in use wait, and a card that nothing needs is let go", async () => {
  const rig = await open(barber());
  const a = await cut(rig, "2027-01-08 10:00");
  const b = await cut(rig, "2027-01-05 11:00", { client: DAN });
  const refused = await rig.refused("admin.client.save", { id: a.client_id, mergeId: b.client_id }, "conflict", rig.owner);
  assert.match(refused.message, /card in use/);
  assert.equal((await rig.store.get("bookings", b.id)).client_id, b.client_id, "nothing moved");
  await finish(rig, b);
  const dead = (await rig.rows("cards", { client_id: b.client_id }))[0];
  const customer = (await rig.store.get("clients", b.client_id)).customer_id;
  await rig.ok("admin.client.save", { id: a.client_id, mergeId: b.client_id }, rig.owner);
  const cards = await rig.rows("cards");
  assert.deepEqual([cards.length, cards[0].client_id], [1, a.client_id]);
  assert.notEqual(cards[0].id, dead.id);
  await assert.rejects(rig.gateway.charge({ amountCents: 100, currency: "usd", customerId: customer, pm: dead.pm, idem: "x" }));
  // The card that is left still works for the visit that needs it.
  const visit = await rig.store.get("bookings", a.id);
  rig.clock.set(visit.end_at);
  await rig.ok("admin.checkout.pay", { bookingId: a.id, method: "saved_card", idem: rig.idem() }, rig.staff);
  assert.equal((await get(rig, a.client_id)).totals.unpaidCents, 0);
  await rig.check();
});

test("merge: the card is with the other record, so its customer at the provider comes along", async () => {
  const rig = await open(barber());
  const done = await cut(rig, "2027-01-05 11:00", { client: DAN });
  await finish(rig, done);
  const live = await cut(rig, "2027-01-08 10:00");
  const theirs = (await rig.store.get("clients", live.client_id)).customer_id;
  await rig.ok("admin.client.save", { id: done.client_id, mergeId: live.client_id }, rig.owner);
  assert.equal((await rig.store.get("clients", done.client_id)).customer_id, theirs);
  assert.equal((await rig.rows("cards")).length, 1);
  rig.clock.set(live.end_at);
  await rig.ok("admin.checkout.pay", { bookingId: live.id, method: "saved_card", idem: rig.idem() }, rig.staff);
  await rig.check();
});

/* ---------- photos ---------- */

test("a card saved without signing in is marked in the client book, and never becomes the card of a joined record", async () => {
  const rig = await open(barber());
  await cut(rig, "2027-01-06 10:00");
  const rosa = await byEmail(rig, "rosa@example.com");
  const card = (await rig.rows("cards", { client_id: rosa.id }))[0];
  await rig.store.update("cards", card.id, { guest: true, is_default: true });
  const seen = (await get(rig, rosa.id)).cards;
  assert.deepEqual(seen.map((one) => [one.id, one.guest]), [[card.id, true]]);
  const file = (await rig.ok("admin.client.export", { id: rosa.id }, rig.owner)).export;
  assert.equal(file["Saved cards"][0].savedWithoutSigningIn, true);

  const old = await add(rig, { name: "Rosa M", phone: "555-010-9876" });
  await rig.ok("admin.client.save", { id: old.id, mergeId: rosa.id }, rig.owner);
  const moved = await rig.store.get("cards", card.id);
  assert.deepEqual([moved.client_id, moved.guest, moved.is_default], [old.id, true, false]);
  await rig.check();
});

test("photos: the file is checked by its bytes, and one that says where it was taken is refused", async () => {
  const rig = await open(barber());
  const rosa = await add(rig, ROSA);
  const put = (type, bytes, more) => rig.call("admin.client.photo.add", Object.assign({ clientId: rosa.id, file: file(type, bytes) }, more), rig.staff);
  const size = async (type, bytes) => {
    const answer = await put(type, bytes);
    assert.equal(answer.ok, true, JSON.stringify(answer.error));
    return [answer.photo.width, answer.photo.height];
  };
  assert.deepEqual(await size("image/jpeg", jpeg(640, 480)), [640, 480]);
  assert.deepEqual(await size("image/png", png(300, 200)), [300, 200]);
  assert.deepEqual(await size("image/webp", webp(1000, 700)), [1000, 700]);
  assert.deepEqual(await size("image/jpeg", jpeg(64, 48, [text("Exif\0\0").concat(exif("II", 0x010f))])), [64, 48], "a photo that only names its camera is fine");
  assert.deepEqual(await size("image/jpeg", jpeg(64, 48, [text("Exif\0\0").concat(exif("II", 0x8825, 0))])), [64, 48], "an empty position is no position");

  const bad = {
    "words": ["image/jpeg", text("hello, this is not a photo at all")],
    "a page": ["image/png", text("<svg onload=alert(1)>")],
    "another type than it says": ["image/png", jpeg(10, 10)],
    "cut short": ["image/jpeg", [0xff, 0xd8, 0xff, 0xe0]],
    "no size": ["image/png", png(0, 10)],
    "enormous": ["image/png", png(20000, 20000)],
    "a place, Intel order": ["image/jpeg", jpeg(640, 480, [text("Exif\0\0").concat(exif("II", 0x8825))])],
    "a place, Motorola order": ["image/jpeg", jpeg(640, 480, [text("Exif\0\0").concat(exif("MM", 0x8825))])],
    "a place in the second block": ["image/jpeg", jpeg(640, 480, [text("Exif\0\0").concat(exif("MM", 0x010f)), text("Exif\0\0").concat(exif("II", 0x8825))])],
    "a place as text": ["image/jpeg", jpeg(640, 480, [text("http://ns.adobe.com/xap/1.0/\0<x exif:GPSLatitude='33'/>")])],
    "a block that can not be read": ["image/jpeg", jpeg(640, 480, [text("Exif\0\0").concat(exif("II", 0x8825).slice(0, 8), [255, 255])])],
    "a place in a PNG": ["image/png", png(30, 30, text("eXIf").concat(exif("MM", 0x8825)))],
    "a place in a WebP": ["image/webp", webp(30, 30, text("EXIF").concat([0, 0, 0, 0], exif("II", 0x8825)))]
  };
  const before = rig.files.kept.size;
  for (const what of Object.keys(bad)) {
    const answer = await put(...bad[what]);
    assert.equal(answer.ok, false, what);
    assert.equal(answer.error.code, "bad_request", what);
  }
  const big = jpeg(640, 480).concat(new Array(5 * 1024 * 1024).fill(0));
  assert.equal((await put("image/jpeg", big)).error.code, "bad_request");
  assert.equal(rig.files.kept.size, before);
  assert.equal((await rig.rows("photos")).length, before);
  await rig.check();
});

test("photos: where they are kept, who sees them, and nothing left when the storage fails", async () => {
  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  const other = await cut(rig, "2027-01-05 13:00", { client: DAN });
  await finish(rig, visit);
  const idem = rig.idem();
  const args = { clientId: visit.client_id, bookingId: visit.id, kind: "before", caption: "Side view", file: PHOTO, idem };
  const made = (await rig.ok("admin.client.photo.add", args, rig.staff)).photo;
  assert.equal((await rig.ok("admin.client.photo.add", args, rig.staff)).photo.id, made.id, "sent twice, one photo");
  const row = (await rig.rows("photos"))[0];
  assert.equal(row.path, visit.client_id + "/" + row.id + ".jpg");
  assert.deepEqual([row.kind, row.to_client, row.public, row.width, row.by_staff], ["before", false, false, 640, rig.staff.staff.id]);
  assert.match(made.url, /^data:image\/jpeg/);

  for (const more of [{ bookingId: other.id }, { vehicleId: "vh_" + NOBODY }, { clientId: "cl_" + NOBODY, bookingId: null }]) {
    await rig.refused("admin.client.photo.add", Object.assign({}, args, { idem: rig.idem() }, more), "not_found", rig.staff);
  }
  await rig.refused("admin.client.photo.add", { clientId: visit.client_id }, "bad_request", rig.staff);

  const mine = async () => (await rig.ok("account.me", {}, await rig.asClient("rosa@example.com"))).past[0].photos.length;
  assert.equal(await mine(), 0);
  await rig.ok("admin.client.photo.add", { id: row.id, toClient: true, caption: "Fresh" }, rig.staff);
  assert.equal(await mine(), 1);
  await rig.ok("admin.client.photo.add", { id: row.id, toClient: false }, rig.staff);
  assert.equal(await mine(), 0);
  assert.equal((await rig.rows("photos"))[0].caption, "Fresh");
  await rig.refused("admin.client.photo.add", { id: row.id, bookingId: other.id }, "not_found", rig.staff);
  await rig.refused("admin.client.photo.add", { id: row.id, file: PHOTO }, "bad_request", rig.staff);
  await rig.refused("admin.client.photo.add", { id: "ph_" + NOBODY, toClient: true }, "not_found", rig.staff);

  rig.files.failPut = true;
  await rig.refused("admin.client.photo.add", args, "not_ready", rig.staff);
  assert.equal((await rig.rows("photos")).length, 1, "a second try that fails does not take the first photo away");
  await rig.refused("admin.client.photo.add", { clientId: visit.client_id, file: PHOTO }, "not_ready", rig.staff);
  assert.equal((await rig.rows("photos")).length, 1, "no row without its file");
  rig.files.failPut = false;

  await rig.ok("admin.client.photo.remove", { id: row.id }, rig.staff);
  assert.deepEqual([rig.files.kept.size, (await rig.rows("photos")).length], [0, 0]);
  await rig.refused("admin.client.photo.remove", { id: row.id }, "not_found", rig.staff);
  await rig.check();
});

test("photos: a shop without a place for them says so", async () => {
  const rig = await open(barber());
  const rosa = await add(rig, ROSA);
  const answer = await rig.call("admin.client.photo.add", { clientId: rosa.id, file: PHOTO }, rig.staff, { files: null });
  assert.equal(answer.error.code, "not_ready");
  assert.deepEqual((await rig.ok("gallery.get", {}, null, { files: null })).photos, []);
});

test("sharing: consent is kept, the copy says nothing about the client, and it is gone the moment it is taken back", async () => {
  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  await finish(rig, visit);
  const photo = (await rig.ok("admin.client.photo.add", { clientId: visit.client_id, bookingId: visit.id, caption: "Rosa, private words", file: PHOTO }, rig.staff)).photo;
  const share = (more, who) => rig.call("admin.client.photo.share", Object.assign({ id: photo.id, on: true, how: "message", caption: "Skin fade, two weeks in" }, more), who || rig.owner);
  assert.equal((await share({}, rig.staff)).error.code, "not_allowed");
  assert.equal((await share({ how: undefined })).error.code, "bad_request");
  assert.equal((await share({ how: "they nodded" })).error.code, "bad_request");
  assert.equal((await share({ id: "ph_" + NOBODY })).error.code, "not_found");
  assert.deepEqual((await rig.ok("gallery.get", {})).photos, []);

  assert.equal((await share()).ok, true);
  const row = (await rig.rows("photos"))[0];
  assert.deepEqual(row.consent, { how: "message", by: rig.owner.staff.id, at: rig.clock.now() });
  assert.match(row.public_path, /^gallery\/[A-Za-z0-9_-]+\.jpg$/);
  for (const secret of [visit.client_id, visit.id, row.id].map((id) => id.split("_")[1])) assert.ok(!row.public_path.includes(secret));
  assert.deepEqual(Array.from(rig.files.kept.get(row.public_path).bytes), Array.from(rig.files.kept.get(row.path).bytes));

  const seen = (await rig.ok("gallery.get", {})).photos;
  assert.equal(seen.length, 1);
  sameKeys(seen[0], "url kind width height caption pair");
  assert.equal(seen[0].caption, "Skin fade, two weeks in");

  // Other words for a photo that is out already: the same copy.
  await share({ caption: "Skin fade", how: "form" });
  const later = (await rig.rows("photos"))[0];
  assert.deepEqual([later.public_path, later.public_caption, later.consent.how], [row.public_path, "Skin fade", "form"]);

  // The copy can not be removed right now: out of the gallery all the same, and trying again finishes it.
  rig.files.failRemove = true;
  assert.equal((await rig.call("admin.client.photo.share", { id: photo.id, on: false }, rig.owner)).error.code, "not_ready");
  assert.deepEqual((await rig.ok("gallery.get", {})).photos, []);
  rig.files.failRemove = false;
  await rig.ok("admin.client.photo.share", { id: photo.id, on: false }, rig.owner);
  const off = (await rig.rows("photos"))[0];
  assert.deepEqual([off.public, off.public_path, off.public_caption, off.consent.how], [false, null, null, "form"]);
  assert.equal(off.consent.ended, rig.clock.now());
  assert.deepEqual(Array.from(rig.files.kept.keys()), [row.path]);
  await rig.ok("admin.client.photo.share", { id: photo.id, on: false }, rig.owner);

  // Shared again it gets another address. Removing the photo removes both files.
  await share();
  assert.notEqual((await rig.rows("photos"))[0].public_path, row.public_path);
  await rig.ok("admin.client.photo.remove", { id: photo.id }, rig.staff);
  assert.equal(rig.files.kept.size, 0);
  await rig.check();
});

test("gallery: newest first, 60 at most", async () => {
  const rig = await open(barber());
  const rosa = await add(rig, ROSA);
  for (let i = 0; i < 65; i += 1) {
    await rig.files.put("gallery/p" + i + ".jpg", jpeg(4, 4), "image/jpeg");
    await rig.store.insert("photos", { client_id: rosa.id, kind: "after", path: "a/" + i + ".jpg", public: true, public_path: "gallery/p" + i + ".jpg", public_caption: "Number " + i, created_at: rig.clock.now() - (100 - i) * 1000, width: 4, height: 4 });
  }
  const photos = (await rig.ok("gallery.get", {})).photos;
  assert.deepEqual([photos.length, photos[0].caption, photos[59].caption], [60, "Number 64", "Number 5"]);
  assert.doesNotMatch(JSON.stringify(photos), new RegExp(rosa.id + "|Rosa"));
});

/* ---------- pictures a customer adds to a booking ---------- */

const withPictures = (shop, more) => Object.assign(shop, { booking: Object.assign({}, shop.booking, { pictures: Object.assign({ max: 3 }, more) }) });
const linkOf = async (rig, row) => (await Ops.token(rig.ctx(), "manage", row)).token;
const addPicture = async (rig, row, more, who) => rig.call("manage.picture.add", Object.assign({ token: await linkOf(rig, row), file: PHOTO, idem: rig.idem() }, more), who);

test("pictures: a setting of the shop, checked, and carried to the visitor's page. Left out, it is nowhere", async () => {
  const Engine = globalThis.CoreEngine;
  const of = (pictures) => Engine.normalize(withPictures(barber(), pictures));
  const config = of({});
  assert.deepEqual(config.booking.pictures, { max: 3, ask: "Pictures of what you want" });
  assert.deepEqual(Engine.normalize(config), config);
  assert.deepEqual(Engine.publicConfig(of({ max: 6, ask: "Show us", note: "x" })).booking.pictures, { max: 6, ask: "Show us" });
  for (const wrong of [{ max: 0 }, { max: 7 }, { max: "3" }, { ask: 5 }]) assert.throws(() => of(wrong), /booking\.pictures\./, JSON.stringify(wrong));
  for (const none of [undefined, null]) {
    const without = Engine.normalize(Object.assign(barber(), { booking: { pictures: none } }));
    assert.ok(!("pictures" in without.booking));
    assert.ok(!("pictures" in Engine.publicConfig(without).booking));
  }

  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  assert.equal((await addPicture(rig, visit)).error.code, "not_found");
  assert.equal((await rig.call("manage.picture.remove", { token: await linkOf(rig, visit), id: "ph_" + NOBODY })).error.code, "not_found");
  assert.ok(!("pictures" in await rig.ok("manage.get", { token: await linkOf(rig, visit) })));
  const mine = await rig.ok("account.me", {}, await rig.asClient("rosa@example.com"));
  assert.ok(!("pictures" in mine.upcoming[0]));
  assert.equal(rig.files.kept.size, 0);
  await rig.check();
});

test("pictures: added with the link, seen by the staff, the holder of the link and the person whose visit it is, and by nobody else", async () => {
  const rig = await open(withPictures(barber()));
  const visit = await cut(rig, "2027-01-05 11:00");
  const again = await cut(rig, "2027-01-06 11:00");
  const other = await cut(rig, "2027-01-05 13:00", { client: DAN });
  const idem = rig.idem();
  const made = await addPicture(rig, visit, { caption: "Like this", idem });
  sameKeys(made, "ok picture left");
  sameKeys(made.picture, "id url caption width height");
  assert.deepEqual([made.picture.caption, made.picture.width, made.picture.height, made.left], ["Like this", 640, 480, 2]);
  assert.match(made.picture.url, /^data:image\/jpeg/);
  const twice = await addPicture(rig, visit, { caption: "Like this", idem });
  assert.deepEqual([twice.picture.id, twice.left], [made.picture.id, 2], "sent twice, one picture");
  assert.equal((await addPicture(rig, visit, { caption: "Another", idem })).error.code, "conflict");
  assert.notEqual((await addPicture(rig, other, { caption: "Like this", idem })).picture.id, made.picture.id, "the same key on another booking is another picture");

  const row = (await rig.rows("photos", { id: made.picture.id }))[0];
  assert.deepEqual([row.kind, row.booking_id, row.client_id, row.by_staff, row.to_client, row.public], ["reference", visit.id, visit.client_id, null, false, false]);
  assert.equal(row.path, visit.client_id + "/" + row.id + ".jpg");

  const byLink = async (one) => (await rig.ok("manage.get", { token: await linkOf(rig, one) })).pictures;
  assert.deepEqual(await byLink(visit), [made.picture]);
  assert.deepEqual(await byLink(again), [], "not on another visit of the same person");
  assert.equal((await byLink(other)).length, 1);
  const rosa = await rig.ok("account.me", {}, await rig.asClient("rosa@example.com"));
  assert.deepEqual(rosa.upcoming.map((one) => one.pictures), [[made.picture], []]);
  assert.deepEqual(rosa.photos, []);
  assert.ok(!JSON.stringify(await rig.ok("account.me", {}, await rig.asClient("dan@example.com"))).includes(made.picture.id));
  assert.deepEqual((await rig.ok("gallery.get", {})).photos, []);

  // What the staff add is theirs: it does not count, does not show on the link and can not be taken away with it.
  const own = (await rig.ok("admin.client.photo.add", { clientId: visit.client_id, bookingId: visit.id, kind: "reference", caption: "Private words", file: PHOTO }, rig.staff)).photo;
  assert.deepEqual(await byLink(visit), [made.picture]);
  assert.equal((await rig.call("manage.picture.remove", { token: await linkOf(rig, visit), id: own.id })).error.code, "not_found");
  const seen = await get(rig, visit.client_id, rig.staff);
  assert.deepEqual(seen.photos.map((one) => [one.id, one.from]).sort(), [[made.picture.id, "client"], [own.id, "staff"]].sort());
  assert.equal(own.from, "staff");
  assert.deepEqual(seen.upcoming[0].photos.map((one) => one.from).sort(), ["client", "staff"]);
  const all = await rig.ok("admin.client.export", { id: visit.client_id }, rig.owner);
  assert.deepEqual(all.export.Photos.map((one) => one.from).sort(), ["client", "staff"]);

  // Afterwards it stays with the visit, and nothing is added to it any more.
  await finish(rig, visit);
  assert.equal((await rig.ok("account.me", {}, await rig.asClient("rosa@example.com"))).past[0].pictures[0].id, made.picture.id);
  assert.equal((await addPicture(rig, visit)).error.code, "not_allowed");
  assert.equal((await rig.call("manage.picture.remove", { token: await linkOf(rig, visit), id: made.picture.id })).error.code, "not_allowed");
  await rig.check();
});

test("pictures: never in the gallery, never changed by the staff, and the staff can take one away", async () => {
  const rig = await open(withPictures(barber()));
  const visit = await cut(rig, "2027-01-05 11:00");
  const id = (await addPicture(rig, visit, { caption: "Like this" })).picture.id;
  const refused = await rig.refused("admin.client.photo.share", { id, on: true, how: "form" }, "not_allowed", rig.owner);
  assert.match(refused.message, /came from the client/);
  assert.equal(rig.files.kept.size, 1, "no public copy was made");
  for (const more of [{ kind: "after" }, { toClient: true }, { caption: "Not nice" }, { bookingId: null }]) {
    await rig.refused("admin.client.photo.add", Object.assign({ id }, more), "not_allowed", rig.staff);
  }
  // A console that sends everything back as it was, and the car it is about, is fine.
  assert.equal((await rig.ok("admin.client.photo.add", { id, kind: "reference", caption: "Like this", toClient: false, bookingId: visit.id }, rig.staff)).photo.from, "client");
  await rig.refused("admin.client.photo.share", { id, on: true, how: "form" }, "not_allowed", rig.owner);
  await rig.ok("admin.client.photo.remove", { id }, rig.staff);
  assert.deepEqual([rig.files.kept.size, (await rig.rows("photos")).length], [0, 0]);
  await rig.check();
});

test("pictures: only for a booking that is confirmed and not over, and with every check a photo gets", async () => {
  const rig = await open(withPictures(barber()));
  const visit = await cut(rig, "2027-01-05 11:00");
  const waiting = await rig.ok("book.start", { lines: [{ id: "cut" }], slot: slotAt(rig, "2027-01-05 14:00", "ana"), client: DAN, agreed: true, idem: rig.idem() });
  const pending = (await rig.rows("bookings", { ref: waiting.booking.ref }))[0];
  assert.equal((await addPicture(rig, pending)).error.code, "not_allowed");
  assert.equal((await addPicture(rig, visit, { token: "A".repeat(43) })).error.code, "not_found");
  for (const wrong of [file("image/png", jpeg(64, 48)), file("image/jpeg", text("hello, not a picture")), file("image/png", png(20000, 20000))]) {
    assert.equal((await addPicture(rig, visit, { file: wrong })).error.code, "bad_request");
  }
  const where = await addPicture(rig, visit, { file: file("image/jpeg", jpeg(64, 48, [text("Exif\0\0").concat(exif("II", 0x8825))])) });
  assert.match(where.error.message, /where it was taken/);
  assert.doesNotMatch(where.error.message, /console/, "a customer has no console");
  assert.deepEqual([rig.files.kept.size, (await rig.rows("photos")).length], [0, 0]);

  rig.files.failPut = true;
  assert.equal((await addPicture(rig, visit)).error.code, "not_ready");
  assert.equal((await rig.rows("photos")).length, 0, "no row without its file");
  rig.files.failPut = false;
  assert.equal((await rig.call("manage.picture.add", { token: await linkOf(rig, visit), file: PHOTO, idem: rig.idem() }, null, { files: null })).error.code, "not_ready");

  // Cancelled: nothing new, and the person may still take theirs back.
  const id = (await addPicture(rig, visit)).picture.id;
  await rig.ok("manage.cancel", { token: await linkOf(rig, visit) });
  assert.equal((await addPicture(rig, visit)).error.code, "not_allowed");
  assert.deepEqual((await rig.ok("manage.picture.remove", { token: await linkOf(rig, visit), id })), { ok: true, removed: true });
  assert.deepEqual([rig.files.kept.size, (await rig.rows("photos")).length], [0, 0]);

  // Over by the clock, though nobody has marked it as done.
  const late = await cut(rig, "2027-01-05 15:00");
  rig.clock.set(late.end_at);
  assert.equal((await addPicture(rig, late)).error.code, "not_allowed");
});

test("pictures: a booking of somebody who is not in the client book takes none, because nobody could find or erase them", async () => {
  const rig = await open(withPictures(barber()));
  const made = await rig.ok("admin.booking.new", { lines: [{ id: "kids" }], slot: slotAt(rig, "2027-01-05 11:00", "ana"), client: { name: "Walk In" }, pay: "none", idem: rig.idem() }, rig.staff);
  const row = await rig.store.get("bookings", made.booking.id);
  assert.equal(row.client_id, null);
  assert.equal((await addPicture(rig, row)).error.code, "not_allowed");
  assert.ok(!("pictures" in await rig.ok("manage.get", { token: await linkOf(rig, row) })));
});

test("pictures: as many as the shop takes, however many are sent at the same moment, and one taken away makes room", async () => {
  const rig = await open(withPictures(barber()));
  const visit = await cut(rig, "2027-01-05 11:00");
  const other = await cut(rig, "2027-01-05 13:00", { client: DAN });
  const sent = await Promise.all(Array.from({ length: 8 }, () => addPicture(rig, visit)));
  assert.deepEqual(sent.filter((one) => one.ok).map((one) => one.left).sort(), [0, 1, 2]);
  for (const one of sent.filter((answer) => !answer.ok)) assert.equal(one.error.code, "conflict");
  assert.match(sent.find((one) => !one.ok).error.message, /3 pictures/);
  assert.deepEqual([rig.files.kept.size, (await rig.rows("photos")).length], [3, 3]);
  const id = sent.find((one) => one.ok).picture.id;
  assert.equal((await rig.call("manage.picture.remove", { token: await linkOf(rig, other), id })).error.code, "not_found", "not with the link of somebody else");
  await rig.ok("manage.picture.remove", { token: await linkOf(rig, visit), id });
  assert.equal(rig.files.kept.size, 2);
  assert.equal((await addPicture(rig, visit)).left, 0);
  assert.equal((await rig.ok("manage.get", { token: await linkOf(rig, visit) })).pictures.length, 3);
});

test("pictures: limited for each booking, each address and each day, so that nobody fills the storage", async () => {
  const rig = await open(withPictures(barber()));
  const visit = await cut(rig, "2027-01-05 11:00");
  // Added and taken away, over and over.
  const spin = async (row) => {
    const made = await addPicture(rig, row);
    if (made.ok) await rig.ok("manage.picture.remove", { token: await linkOf(rig, row), id: made.picture.id });
    return made.ok ? "ok" : made.error.code;
  };
  for (let at = 0; at < 20; at += 1) assert.equal(await spin(visit), "ok");
  assert.equal(await spin(visit), "rate_limited");
  rig.ip = "198.51.100.9";
  assert.equal(await spin(visit), "rate_limited", "from another address it is the same booking");
  const limits = Ops.inside.limits.picture;
  assert.deepEqual(keys(limits), ["ip", "token"]);

  // The whole shop in a day: 20 are counted already. A link that is made up does not use it up.
  rig.clock.forward("11m");
  for (let at = 0; at < 479; at += 1) await rig.store.hit("limit:picture:shop:86400", 86400, 500);
  assert.equal((await addPicture(rig, visit, { token: "A".repeat(43) })).error.code, "not_found");
  const last = await addPicture(rig, visit);
  assert.equal(last.ok, true, JSON.stringify(last));
  assert.equal((await addPicture(rig, visit)).error.code, "rate_limited");
  assert.equal(rig.files.kept.size, 1);
});

test("pictures: erasing the client takes them and their files, and one that lands at that moment leaves no file behind", async () => {
  const rig = await open(withPictures(barber()));
  const visit = await cut(rig, "2027-01-05 11:00");
  const cancelled = await cut(rig, "2027-01-08 11:00");
  await addPicture(rig, visit, { caption: "ZEBRA like this" });
  await addPicture(rig, cancelled, { caption: "ZEBRA scratch" });
  await rig.ok("manage.cancel", { token: await linkOf(rig, cancelled) });
  assert.equal(rig.files.kept.size, 2);
  await finish(rig, visit);
  const done = await rig.ok("admin.client.erase", { id: visit.client_id }, rig.owner);
  assert.equal(done.removed.photos, 2);
  assert.deepEqual([rig.files.kept.size, (await rig.rows("photos")).length], [0, 0]);
  await assertNowhere(rig, ["ZEBRA", "Rosa"]);

  // The file arrives while the row is being taken away.
  const next = await cut(rig, "2027-01-08 13:00", { client: DAN });
  const put = rig.files.put;
  rig.files.put = async (...args) => {
    for (const row of await rig.rows("photos")) await rig.store.remove("photos", row.id);
    return put(...args);
  };
  assert.equal((await addPicture(rig, next)).ok, false);
  assert.equal(rig.files.kept.size, 0);

  // A photo that is added after the erasing has read what there is: nothing is forgotten, it asks to be run again.
  rig.files.put = put;
  await finish(rig, next);
  await rig.ok("admin.client.photo.add", { clientId: next.client_id, file: PHOTO }, rig.staff);
  const remove = rig.files.remove;
  let isFirst = true;
  rig.files.remove = async (path) => {
    if (isFirst) {
      isFirst = false;
      await rig.ok("admin.client.photo.add", { clientId: next.client_id, file: PHOTO }, rig.staff);
    }
    return remove(path);
  };
  await rig.refused("admin.client.erase", { id: next.client_id }, "conflict", rig.owner);
  await rig.ok("admin.client.erase", { id: next.client_id }, rig.owner);
  assert.equal(rig.files.kept.size, 0);
  await rig.check();
});

test("gallery: a before and an after of one visit say that they belong together, and not whose they are", async () => {
  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  const other = await cut(rig, "2027-01-05 13:00", { client: DAN });
  const put = async (row, kind, caption, more) => {
    rig.clock.forward("1m");
    const args = Object.assign({ clientId: row.client_id, bookingId: row.id, kind, file: PHOTO }, more);
    const { photo } = await rig.ok("admin.client.photo.add", args, rig.staff);
    await rig.ok("admin.client.photo.share", { id: photo.id, on: true, how: "form", caption }, rig.owner);
    return photo;
  };
  const before = await put(visit, "before", "left, before");
  await put(visit, "before", "right, before");
  await put(visit, "after", "left, after");
  await put(visit, "after", "right, after");
  await put(visit, "after", "one more");
  await put(other, "after", "alone");
  await put(other, "before", "no visit", { bookingId: null });
  await put(visit, "after", "no visit either", { bookingId: null });
  const photos = async () => (await rig.ok("gallery.get", {})).photos;
  const seen = await photos();
  const pairOf = Object.fromEntries(seen.map((one) => [one.caption, one.pair]));
  assert.ok(pairOf["left, before"] && pairOf["right, before"]);
  assert.equal(pairOf["left, before"], pairOf["left, after"]);
  assert.equal(pairOf["right, before"], pairOf["right, after"]);
  assert.notEqual(pairOf["left, before"], pairOf["right, before"]);
  for (const caption of ["one more", "alone", "no visit", "no visit either"]) assert.equal(pairOf[caption], null, caption);
  const all = JSON.stringify(seen);
  for (const secret of [visit.id, visit.ref, visit.client_id, other.id]) assert.ok(!all.includes(secret.split("_").pop()));
  for (const one of seen) assert.ok(one.pair === null || String(one.pair).length < 4);
  await rig.ok("admin.client.photo.share", { id: before.id, on: false }, rig.owner);
  const rest = Object.fromEntries((await photos()).map((one) => [one.caption, one.pair]));
  assert.ok(rest["right, before"]);
  assert.equal(Object.values(rest).filter(Boolean).length, 2);
});

/* ---------- the record of a visit ---------- */

test("visit record: only the shop's own fields, each by its type, and saving again adds to it", async () => {
  const shop = barber();
  shop.visitFields = [
    { id: "guard", label: "Guard used", type: "text", toClient: true }, { id: "private", label: "For next time", type: "long", toClient: false },
    { id: "side", label: "Parting", type: "choice", choices: ["Left", "Right"], toClient: true }, { id: "count", label: "Length in mm", type: "number", toClient: true },
    { id: "wax", label: "Wax", type: "check", toClient: true }, { id: "head", label: "Where", type: "map", toClient: true }
  ];
  const rig = await open(shop);
  const visit = await cut(rig, "2027-01-05 11:00");
  const save = (more) => rig.call("admin.visit.save", Object.assign({ bookingId: visit.id }, more), rig.staff);
  const first = await save({ notes: "Good talk", data: { guard: "Two", side: "Left", count: 12.5, wax: false, head: { top: "short", back: "fade" } } });
  assert.equal(first.ok, true, JSON.stringify(first.error));
  sameKeys(first.visit, "bookingId notes data toClient");
  assert.deepEqual(first.visit.data.map((field) => [field.id, field.value]), [["guard", "Two"], ["side", "Left"], ["count", 12.5], ["wax", false], ["head", { top: "short", back: "fade" }]]);
  const second = await save({ data: { private: "Shorter", side: null } });
  assert.deepEqual([second.visit.notes, second.visit.data.map((field) => field.id)], ["Good talk", ["guard", "private", "count", "wax", "head"]]);

  const wrong = [{ data: { nope: "x" } }, { data: { _private: true } }, { data: { side: "Middle" } }, { data: { count: "12" } }, { data: { wax: "yes" } }, { data: { head: "top" } }, { data: { head: { top: { a: 1 } } } },
    { data: { guard: "x".repeat(300) } }, { data: { guard: { a: 1 } } }, { data: ["x"] }, {}];
  for (const args of wrong) assert.equal((await save(args)).error.code, "bad_request", JSON.stringify(args).slice(0, 80));
  const many = Object.fromEntries(Array.from({ length: 41 }, (_, i) => ["p" + i, "m"]));
  assert.equal((await save({ data: { head: many } })).error.code, "bad_request");
  await rig.refused("admin.visit.save", { bookingId: "bk_" + NOBODY, notes: "x" }, "not_found", rig.staff);
  assert.equal((await save({ notes: null })).visit.notes, null);

  const half = await rig.ok("book.start", { lines: [{ id: "cut" }], slot: slotAt(rig, "2027-01-08 13:00", "ana"), client: DAN, agreed: true, idem: rig.idem() });
  const pending = (await rig.rows("bookings", { ref: half.booking.ref }))[0];
  await rig.refused("admin.visit.save", { bookingId: pending.id, notes: "x" }, "not_allowed", rig.staff);
  const trail = (await rig.rows("audit")).filter((row) => row.action === "admin.visit.save");
  assert.ok(trail.length >= 3);
  assert.doesNotMatch(JSON.stringify(trail), /Good talk|Shorter/, "the trail says who and what, not the words");
  await rig.check();
});

test("visit record: a map with named parts and marks takes no others", async () => {
  const shop = spa();
  shop.visitFields[0] = { id: "worked", label: "What we worked on", type: "map", toClient: true, parts: [{ id: "neck", name: "Neck" }, { id: "back", name: "Back" }], marks: [{ id: "tight", name: "Tight" }] };
  const rig = await open(shop);
  const visit = await sauna(rig, "2027-01-05 11:30");
  const save = (worked) => rig.call("admin.visit.save", { bookingId: visit.id, data: { worked } }, rig.staff);
  assert.deepEqual((await save({ neck: "tight" })).visit.data[0].value, { neck: "tight" });
  assert.equal((await save({ knee: "tight" })).error.code, "bad_request");
  assert.equal((await save({ neck: "loose" })).error.code, "bad_request");
  assert.deepEqual((await save({})).visit.data, []);
  await rig.check();
});

/* ---------- bringing people over ---------- */

test("import: joined by email or phone, never as agreeing to reminders, and each skipped row says why", async () => {
  const rig = await open(barber());
  const rosa = await add(rig, { name: "Rosa Marin", email: "rosa@example.com", tags: ["VIP"] });
  const rows = [
    { name: "Rosa", email: "ROSA@example.com", phone: "555-010-2222", note: "Cut every four weeks", tags: ["vip", "Old system"], lastVisit: "2026-12-01" },
    { name: "Dan Cole", phone: "555-010-3333", lastVisit: "2026-11-20" },
    { name: "Dan Cole", phone: "(555) 010-3333", note: "Same person" },
    { name: "Mia Cole", email: "mia@example.com", phone: "555-010-3333" },
    { note: "Nobody" },
    { name: "Bad Mail", email: "not an email" },
    { name: "Tomorrow", lastVisit: "2028-01-01" },
    { name: "Extra", balance: 500 },
    "just words"
  ];
  const first = await rig.ok("admin.clients.import", { rows }, rig.owner);
  sameKeys(first, "ok added updated unchanged skipped");
  assert.deepEqual([first.added, first.updated], [2, 2], JSON.stringify(first));
  assert.deepEqual(first.skipped.map((row) => row.row), [5, 6, 7, 8, 9]);
  for (const row of first.skipped) assert.ok(typeof row.why === "string" && row.why.length > 5, JSON.stringify(row));
  const seen = await get(rig, rosa.id);
  assert.deepEqual([seen.client.name, seen.client.phone, seen.client.tags, seen.notes[0].body], ["Rosa Marin", "555-010-2222", ["VIP", "Old system"], "Cut every four weeks"]);
  assert.equal(new Date(seen.client.lastVisitAt).toISOString().slice(0, 10), "2026-12-01");
  assert.equal((await rig.rows("clients")).length, 3, "Dan once, and Mia with the same phone is another person");
  assert.ok((await rig.rows("clients")).every((row) => row.marketing_ok !== true && !row.provisional));

  const again = await rig.ok("admin.clients.import", { rows }, rig.owner);
  assert.deepEqual([again.added, again.updated, again.unchanged], [0, 0, 4], "the same list twice changes nothing");
  assert.equal((await rig.rows("client_notes")).length, 2);
  await rig.refused("admin.clients.import", { rows }, "not_allowed", rig.staff);
  await rig.refused("admin.clients.import", { rows: Array.from({ length: 201 }, (_, i) => ({ name: "P" + i })) }, "bad_request", rig.owner);
  await rig.check();
});

/* ---------- export and erase ---------- */

test("export: a plain heading for every part, no hashes and no ids of the payment provider", async () => {
  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00", { note: "Mind the ear" });
  await finish(rig, visit, 500);
  await rig.ok("admin.client.note.add", { clientId: visit.client_id, body: "Likes tea" }, rig.staff);
  await rig.ok("admin.visit.save", { bookingId: visit.id, notes: "All well", data: { guard: "Two", private: "Shorter" } }, rig.staff);
  await rig.ok("admin.client.photo.add", { clientId: visit.client_id, bookingId: visit.id, file: PHOTO }, rig.staff);
  await buy(rig, "pack.start", { packId: "five-cuts" });
  await buy(rig, "gift.start", { amountCents: 5000, to: { name: "Ana Diaz" }, message: "Happy birthday" });
  await rig.sweep();
  await rig.refused("admin.client.export", { id: visit.client_id }, "not_allowed", rig.staff);
  await rig.refused("admin.client.export", { id: "cl_" + NOBODY }, "not_found", rig.owner);
  const answer = await rig.ok("admin.client.export", { id: visit.client_id }, rig.owner);
  assert.equal(answer.fileName, "client-2027-01-05.json");
  assert.doesNotMatch(answer.fileName, /rosa/i);
  const out = answer.export;
  assert.deepEqual(Object.keys(out), ["About this file", "Client", "Vehicles", "Visits", "Orders", "Purchases", "Payments", "Refunds", "Saved cards", "Prepaid visits", "Plans", "Gift cards and codes",
    "Discount codes used", "Forms", "Notes by the shop", "Photos", "Waiting list", "Messages", "Signed in"]);
  const words = JSON.stringify(out);
  for (const word of ["Rosa Marin", "Mind the ear", "Likes tea", "All well", "Shorter", "Two", "Happy birthday", "4242", "2027-01-05 11:00", "$40.00", "Five haircuts"]) assert.ok(words.includes(word), word + " is in it");
  assert.doesNotMatch(words, /pi_demo|pm_demo|cus_|_hash|"idem|re_demo|manage_hash|hmac/);
  for (const row of await rig.rows("vouchers")) assert.ok(!words.includes(row.code_hash));
  assert.equal(out["Prepaid visits"].left[0].left, 5);
  assert.equal((await rig.rows("audit", { action: "admin.client.export", target: visit.client_id })).length, 1);
  await rig.check();
});

test("erase: refused with the reason while anything is open", async () => {
  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  const id = visit.client_id;
  const why = async (words) => {
    const refused = await rig.refused("admin.client.erase", { id }, "conflict", rig.owner);
    assert.match(refused.message, words);
  };
  await rig.refused("admin.client.erase", { id }, "not_allowed", rig.staff);
  await why(/A visit is booked for Tue, Jan 5 at 11:00 AM/);
  rig.clock.set(visit.end_at);
  await why(/still has \$20 to pay/);
  await finish(rig, visit);
  const half = await rig.ok("book.start", { lines: [{ id: "cut" }], slot: slotAt(rig, "2027-01-08 13:00", "ana"), client: ROSA, agreed: true, idem: rig.idem() });
  assert.ok(half.payment);
  await why(/being paid for right now/);
  rig.clock.forward("30m");
  await rig.sweep();
  await rig.ok("admin.client.erase", { id }, rig.owner);
  await rig.check();
});

test("erase: money given back after the visit is not in the way, money that is still owed is", async () => {
  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  const id = visit.client_id;
  await finish(rig, visit);
  const paid = async (kind) => (await rig.rows("payments", { booking_id: visit.id, kind }))[0].id;
  await rig.ok("admin.refund", { paymentId: await paid("balance"), amountCents: 700, stillOwed: true, idem: rig.idem() }, rig.owner);
  await rig.ok("admin.refund", { paymentId: await paid("deposit"), idem: rig.idem() }, rig.owner);
  assert.match((await rig.refused("admin.client.erase", { id }, "conflict", rig.owner)).message, /still has \$7 to pay/);
  await rig.ok("admin.checkout.pay", { bookingId: visit.id, method: "cash", idem: rig.idem() }, rig.staff);
  await rig.ok("admin.client.erase", { id }, rig.owner);
  await rig.check();
});

test("erase: a running plan, a gift that is still to be sent, and an order on the counter are in the way", async () => {
  const rig = await open(spa());
  await buy(rig, "plan.start", { planId: "monthly" });
  await buy(rig, "gift.start", { amountCents: 5000, to: { name: "Ana Diaz", email: "ana@example.com" }, deliverAt: rig.at("2027-01-20 09:00") });
  const id = (await byEmail(rig, "rosa@example.com")).id;
  let refused = await rig.refused("admin.client.erase", { id }, "conflict", rig.owner);
  assert.match(refused.message, /plan is still running.*gift card they bought is to be sent on January 20, 2027/);
  await rig.ok("account.plan.stop", {}, await rig.asClient("rosa@example.com"));
  refused = await rig.refused("admin.client.erase", { id }, "conflict", rig.owner);
  assert.match(refused.message, /plan runs until February 5, 2027/);
  rig.clock.set("2027-02-07 09:00");
  await rig.sweep();
  const done = await rig.ok("admin.client.erase", { id }, rig.owner);
  assert.equal(done.givenUp, 0, "what a finished plan had left is no loss");
  await assertNowhere(rig, ["Rosa Marin", "rosa@example.com", "Ana Diaz", "555-010-2222"]);
  await rig.check();

  const kitchen = await open(restaurant(), { at: "2027-01-05 12:30" });
  const order = await kitchen.ok("order.start", { lines: [{ id: "taco", qty: 2, options: ["green"] }], client: ROSA, idem: kitchen.idem() });
  await kitchen.pay(order.payment);
  const who = (await byEmail(kitchen, "rosa@example.com")).id;
  assert.match((await kitchen.refused("admin.client.erase", { id: who }, "conflict", kitchen.owner)).message, /has not been picked up yet/);
  await kitchen.check();
});

test("erase: afterwards no table knows the name, the email, the phone or a word that was written about them", async () => {
  const rig = await open(carcare());
  const secret = ["Rosa", "Marin", "rosa@example.com", "555-010-2222", "5550102222", "8ABC123", "Camry", "12 Hidden Lane", "gate code", "Scratch", "mustard", "4242", "ZEBRA"];
  const visit = await book(rig, {
    lines: [{ id: "full", variants: { size: "sedan" }, note: "ZEBRA line" }], slot: slotAt(rig, "2027-01-05 13:00", "van-1"), postal: "90802", note: "ZEBRA the gate code is 11",
    address: { line1: "12 Hidden Lane", city: "Long Beach", postal: "90802" }, vehicle: { make: "Toyota", model: "Camry", plate: "8ABC123", size: "sedan" }, code: undefined
  });
  const id = visit.client_id;
  const cancelled = await book(rig, {
    lines: [{ id: "full", variants: { size: "sedan" } }], slot: slotAt(rig, "2027-01-14 13:00", "van-1"), postal: "90802",
    address: { line1: "12 Hidden Lane", city: "Long Beach", postal: "90802" }, vehicle: { make: "Toyota", model: "Camry", size: "sedan" }
  });
  await rig.ok("admin.booking.cancel", { id: cancelled.id, by: "client", fee: "none", reason: "ZEBRA changed her mind" }, rig.staff);
  await rig.ok("admin.client.note.add", { clientId: id, body: "Scratch on the door, mustard on the seat" }, rig.staff);
  await rig.ok("admin.client.save", { id, summary: "ZEBRA summary", tags: ["ZEBRA"], address: { line1: "12 Hidden Lane" }, prefs: { "no-scent": true } }, rig.owner);
  await rig.ok("admin.visit.save", { bookingId: visit.id, notes: "ZEBRA visit", data: { found: "mustard" } }, rig.staff);
  const photo = (await rig.ok("admin.client.photo.add", { clientId: id, bookingId: visit.id, caption: "Rosa's Camry", file: PHOTO }, rig.staff)).photo;
  await rig.ok("admin.client.photo.share", { id: photo.id, on: true, how: "form", caption: "ZEBRA seat" }, rig.owner);
  await rig.ok("account.link", { email: "rosa@example.com" });
  const session = await rig.store.tx((tx) => Ops.signIn(rig.ctx(), tx, "client", id));
  await rig.ok("wait.join", { lines: [{ id: "full", variants: { size: "sedan" } }], date: "2027-01-05", client: ROSA, postal: "90802", idem: rig.idem() });
  await finish(rig, visit);
  await rig.sweep();
  const before = await rig.rows("payments", { client_id: id });

  const done = await rig.ok("admin.client.erase", { id }, rig.owner);
  sameKeys(done, "ok erased removed givenUp kept message");
  assert.deepEqual([done.removed.notes, done.removed.photos, done.removed.vehicles > 0, done.removed.cards > 0, done.removed.messages > 0, done.removed.waits], [1, 1, true, true, true, 1]);
  assert.ok(done.kept.some((line) => /2 visits, with their dates/.test(line)), JSON.stringify(done.kept));
  await assertNowhere(rig, secret);
  assert.equal(rig.files.kept.size, 0);
  assert.deepEqual((await rig.ok("gallery.get", {})).photos, []);
  assert.equal((await Ops.whoIs(rig.ctx(), session.token)).kind, "public");

  // The books still have every amount and date.
  const after = await rig.rows("payments", { client_id: id });
  assert.deepEqual(after.map((row) => [row.id, row.status, row.captured_cents, row.refunded_cents, row.settled_at]), before.map((row) => [row.id, row.status, row.captured_cents, row.refunded_cents, row.settled_at]));
  const kept = await rig.store.get("bookings", visit.id);
  assert.deepEqual([kept.status, kept.start_at, kept.quote.totalCents, kept.lines[0].id], ["done", visit.start_at, visit.quote.totalCents, "full"]);
  // An old link to the visit is dead.
  assert.equal(kept.manage_hash, null);

  assert.equal((await rig.ok("admin.client.erase", { id }, rig.owner)).erased, true, "once more is harmless");
  await rig.refused("admin.client.get", { id }, "not_found", rig.owner);
  await rig.refused("admin.client.save", { id, name: "Back" }, "not_found", rig.owner);
  assert.deepEqual((await rig.ok("admin.clients", {}, rig.owner)).rows, []);


  // The same person comes back, as someone new.
  const next = await book(rig, { lines: [{ id: "full", variants: { size: "sedan" } }], slot: slotAt(rig, "2027-01-14 13:00", "van-1"), postal: "90802", address: { line1: "9 New Street", city: "Long Beach", postal: "90802" }, vehicle: { make: "Kia", size: "sedan" } });
  assert.notEqual(next.client_id, id);
  assert.equal((await rig.ok("account.me", {}, await rig.asClient("rosa@example.com"))).receipts.length, 0);
  await rig.check();
});

test("erase: prepaid visits are given up, gifts keep their money without a name", async () => {
  const rig = await open(spa());
  await buy(rig, "pack.start", { packId: "five" });
  await buy(rig, "gift.start", { amountCents: 5000, to: { name: "Ana Diaz", email: "ana@example.com" }, message: "ZEBRA for you" });
  // Somebody else sends one to Rosa.
  const from = await rig.ok("gift.start", { amountCents: 5000, from: DAN, to: { name: "Rosa Marin", email: "rosa@example.com" }, message: "ZEBRA enjoy", idem: rig.idem() });
  await rig.pay(from.payment);
  await rig.sweep();
  const id = (await byEmail(rig, "rosa@example.com")).id;
  const done = await rig.ok("admin.client.erase", { id }, rig.owner);
  assert.equal(done.givenUp, 5);
  await assertNowhere(rig, ["Rosa", "Marin", "555-010-2222", "ZEBRA"]);
  const gifts = await rig.rows("vouchers", { kind: "gift" });
  assert.deepEqual(gifts.map((row) => [row.balance_cents, row.status]), [[5000, "active"], [5000, "active"]]);
  assert.equal((await rig.rows("credits", { client_id: id })).reduce((sum, row) => sum + row.delta, 0), 0);
  assert.equal((await byEmail(rig, "dan@example.com")).name, "Dan Cole", "the other person is untouched");
  await rig.check();
});

test("erase: a gift that was never paid for, or that was an item, keeps no name either", async () => {
  const rig = await open(spa());
  await buy(rig, "pack.start", { packId: "five" });
  const id = (await byEmail(rig, "rosa@example.com")).id;
  // Dan went back from the payment step of a gift for Rosa. No card was ever made, but he had typed who it was for.
  const from = await rig.ok("gift.start", { amountCents: 5000, from: DAN, to: { name: "Rosa Marin", email: "rosa@example.com" }, message: "ZEBRA enjoy", idem: rig.idem() });
  await rig.ok("purchase.cancel", { token: from.token });
  // The other one is being paid for right now: it still goes to her.
  const open_ = await rig.ok("gift.start", { amountCents: 5000, from: DAN, to: { name: "Rosa Marin", email: "rosa@example.com" }, idem: rig.idem() });
  await rig.ok("admin.client.erase", { id }, rig.owner);
  const rows = await rig.rows("purchases", { kind: "gift" });
  assert.deepEqual(rows.map((row) => [row.status, row.detail.to && row.detail.to.name, row.detail.message]).sort(), [["cancelled", null, null], ["pending", "Rosa Marin", null]]);
  await rig.ok("purchase.cancel", { token: open_.token });
  await rig.check();

  const wash = await open(carcare());
  await wash.ok("admin.voucher.issue", { itemId: "wash-best", to: { name: "Rosa Marin", email: "rosa@example.com" }, pay: "none", idem: wash.idem() }, wash.owner);
  await wash.sweep();
  const known = await byEmail(wash, "rosa@example.com");
  await wash.ok("admin.client.export", { id: known.id }, wash.owner);
  await wash.ok("admin.client.erase", { id: known.id }, wash.owner);
  await assertNowhere(wash, ["Rosa", "Marin", "rosa@"]);
  const [purchase] = await wash.rows("purchases");
  assert.equal(purchase.detail.itemId, "wash-best", "what was given stays in the books");
  await wash.check();
});

test("erase: a gift that somebody else has paid for and that is still to be sent keeps its address, and the answer says so", async () => {
  const rig = await open(spa());
  const rosa = await add(rig, ROSA);
  const later = await rig.ok("gift.start", { amountCents: 5000, from: DAN, to: { name: "Rosa", email: "rosa@example.com" }, deliverAt: rig.at("2027-01-12 09:00"), idem: rig.idem() });
  assert.equal((await rig.pay(later.payment)).ok, true);
  const done = await rig.ok("admin.client.erase", { id: rosa.id }, rig.owner);
  assert.deepEqual(done.kept, ["1 gift card from someone else that is still to be sent to them"]);
  rig.clock.set("2027-01-12 10:00");
  await rig.sweep();
  assert.equal(rig.mail.filter((message) => message.to === "rosa@example.com").length, 1);
  await rig.check();
});

test("erase: stopped half way by the storage, run again, and it finishes", async () => {
  const rig = await open(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  await finish(rig, visit);
  await rig.ok("admin.client.photo.add", { clientId: visit.client_id, file: PHOTO }, rig.staff);
  rig.files.failRemove = true;
  const failed = await rig.call("admin.client.erase", { id: visit.client_id }, rig.owner);
  assert.equal(failed.ok, false);
  assert.equal(failed.error.code, "not_ready");
  assert.equal((await rig.rows("photos")).length, 1, "the row that says where the file is stays");
  rig.files.failRemove = false;
  await rig.ok("admin.client.erase", { id: visit.client_id }, rig.owner);
  await assertNowhere(rig, ["Rosa", "555-010-2222"]);
  await rig.check();
});

/* ---------- someone else's ids ---------- */

test("an id of the wrong kind or of nobody answers not_found everywhere", async () => {
  const rig = await open(barber());
  const id = { "admin.client.get": { id: "cl_" + NOBODY }, "admin.client.save": { id: "cl_" + NOBODY, name: "Xy" }, "admin.client.vehicle.save": { clientId: "cl_" + NOBODY, vehicle: { make: "Kia" } },
    "admin.client.note.add": { clientId: "cl_" + NOBODY, body: "x" }, "admin.client.note.remove": { id: "nt_" + NOBODY }, "admin.client.photo.add": { clientId: "cl_" + NOBODY, file: PHOTO },
    "admin.client.photo.remove": { id: "ph_" + NOBODY }, "admin.client.photo.share": { id: "ph_" + NOBODY, on: true, how: "form" }, "admin.client.export": { id: "cl_" + NOBODY },
    "admin.client.erase": { id: "cl_" + NOBODY }, "admin.visit.save": { bookingId: "bk_" + NOBODY, notes: "x" } };
  for (const name of Object.keys(id)) {
    await rig.refused(name, id[name], "not_found", rig.owner);
    assert.equal((await rig.call(name, id[name])).error.code, "sign_in", name + " as a visitor");
  }
  await rig.check();
});

/* ---------- a whole life ---------- */

/* A car care shop that also sells a pack of three "Inside only" and gift cards. January 13, 2027 is a Wednesday, a day
   the van is in the north. Inside only is $120, an SUV $20 more, and the card is kept with a late fee of $50. */
test("a whole life of a client: pack, visits, gift card, tip, late cancel, two cars on a plan, joined, exported, erased", async () => {
  const shop = carcare();
  shop.packs = [{ id: "three", name: "Three insides", priceCents: 30000, serviceId: "inside", count: 3, expiresDays: 365 }];
  shop.gift = { amountsCents: [1500, 5000], minCents: 1000, maxCents: 50000, services: [], designs: [], expiresDays: null };
  const rig = await open(shop);
  const HOME = { line1: "7 Sample Court", city: "Torrance", postal: "90501" };
  const SUV = { make: "Kia", model: "Telluride", plate: "8SUV001", size: "suv" };
  const SEDAN = { make: "Toyota", model: "Camry", plate: "8SED002", size: "sedan" };
  let id = (await add(rig, ROSA)).id;
  let rosa = await rig.asClient("rosa@example.com");

  /* What came in and went out so far, what is prepaid, and what is on the gift card. Everything is worked out twice:
     from the rows here, and by the operations that show it to a person. */
  const total = (rows, pick) => rows.reduce((sum, row) => sum + pick(row), 0);
  async function adds(want, what) {
    await rig.check();
    const money = (await rig.rows("payments")).filter((row) => ["pay", "saved", "hold", "cash", "reader"].includes(row.mode));
    assert.equal(total(money, (row) => row.captured_cents - row.refunded_cents), want.money, what + ": money");
    const vouchers = await rig.rows("vouchers", { kind: "gift" });
    assert.equal(total(vouchers, (row) => row.balance_cents), want.gift || 0, what + ": gift card");
    assert.equal(total(await rig.rows("voucher_moves", { voucher_id: { in: vouchers.map((row) => row.id) } }), (row) => row.delta_cents), want.gift || 0, what + ": moves of the gift card");
    const credits = await rig.rows("credits");
    for (const client of new Set(credits.map((row) => row.client_id))) {
      assert.equal(total(credits.filter((row) => row.client_id === client), (row) => row.delta), client === id ? want.visits : 0, what + ": the ledger of " + client);
    }
    const seen = await get(rig, id);
    assert.equal(total(seen.credits, (row) => row.left), want.visits, what + ": visits in the client book");
    assert.deepEqual((await Ops.value.credits(rig.ctx(), rig.store, id)).reduce((sum, lot) => sum + lot.left, 0), want.visits, what + ": visits that can be used");
    const mine = await rig.ok("account.me", {}, rosa);
    // Their own page may say more about each (where it came from, when it was used). What both say is the same.
    const shared = mine.credits.map((row, at) => Object.fromEntries(Object.keys(seen.credits[at] || {}).map((name) => [name, row[name]])));
    assert.deepEqual([shared, mine.plans.length], [seen.credits, seen.plans.length], what + ": the account and the client book agree");
    assert.equal(seen.totals.unpaidCents, want.unpaid || 0, what + ": open");
    return { seen, mine };
  }

  // A pack for $300: three visits.
  await buy(rig, "pack.start", { packId: "three", postal: "90501" }, rosa);
  await adds({ money: 30000, visits: 3 }, "the pack");

  // Dan gives her $15.
  await buy(rig, "gift.start", { amountCents: 1500, from: DAN, to: { name: "Rosa Marin", email: "rosa@example.com" } });
  const gift = (await rig.rows("vouchers", { kind: "gift" }))[0];
  const code = (await Ops.voucherCode(rig.ctx(), gift)).shown;
  await adds({ money: 31500, visits: 3, gift: 1500 }, "the gift card");

  // The SUV: the pack pays the visit, and the $20 for the size is paid on the day.
  const inside = (text, size, more) => book(rig, Object.assign({
    lines: [{ id: "inside", variants: { size } }], slot: slotAt(rig, text), postal: "90501", address: HOME, vehicle: size === "suv" ? SUV : SEDAN, useCredit: true
  }, more), rosa);
  const first = await inside("2027-01-13 09:00", "suv");
  assert.deepEqual([first.quote.totalCents, first.quote.creditCents, first.quote.creditUsed.count], [14000, 12000, 1]);
  let now = await adds({ money: 31500, visits: 2, gift: 1500 }, "the first visit is booked");
  assert.deepEqual([now.mine.upcoming.length, now.mine.upcoming[0].due], [1, 2000]);
  rig.clock.set(first.end_at);
  await rig.ok("admin.booking.status", { id: first.id, status: "arrived" }, rig.staff);
  await adds({ money: 31500, visits: 2, gift: 1500, unpaid: 2000 }, "the first visit is over");

  // $15 from the gift card, $5 and a tip of $10 in cash.
  const pay = (more) => rig.ok("admin.checkout.pay", Object.assign({ bookingId: first.id, idem: rig.idem() }, more), rig.staff);
  assert.equal((await pay({ method: "gift", code })).checkout.dueCents, 500);
  await adds({ money: 31500, visits: 2, gift: 0, unpaid: 500 }, "the gift card at the counter");
  assert.equal((await pay({ method: "cash", tipCents: 1000, expectCents: 1500 })).checkout.dueCents, 0);
  await rig.ok("admin.booking.status", { id: first.id, status: "done" }, rig.staff);
  now = await adds({ money: 33000, visits: 2 }, "the rest and a tip in cash");
  assert.deepEqual([now.seen.totals.visits, now.seen.totals.spentCents], [1, 31500], "$300 and $15. The $15 of the card was Dan's money");

  // The sedan next, moved once, and cancelled too late. What the page said is what happens.
  const second = await inside("2027-01-20 09:00", "sedan");
  await adds({ money: 33000, visits: 1 }, "the second visit is booked");
  const token = async () => (await rig.ok("account.me", {}, rosa)).upcoming[0].token;
  await rig.ok("manage.move", { token: await token(), slot: slotAt(rig, "2027-01-22 10:00") });
  now = await adds({ money: 33000, visits: 1 }, "moved");
  assert.equal(now.mine.upcoming[0].start, rig.at("2027-01-22 10:00"));
  rig.clock.set("2027-01-22 08:00");
  const shown = (await rig.ok("manage.get", { token: await token() })).cancelOutcome;
  const outcome = (await rig.ok("manage.cancel", { token: await token() })).outcome;
  await rig.sweep();
  const fee = shown.feeCents;
  assert.equal(fee, 5000);
  assert.deepEqual([outcome.feeCents, outcome.returnCredit], [fee, false]);
  now = await adds({ money: 33000 + fee, visits: 1 }, "cancelled too late");
  assert.deepEqual([now.seen.totals.cancelled, (await rig.store.get("bookings", second.id)).fee_done], [1, true]);

  // Two cars, two plans: $39 and $24 a month.
  await buy(rig, "plan.start", { planId: "club", vehicle: SUV }, rosa);
  await buy(rig, "plan.start", { planId: "club-basic", vehicle: SEDAN }, rosa);
  now = await adds({ money: 33000 + fee + 6300, visits: 1 }, "two plans");
  assert.deepEqual([now.mine.plans.length, now.mine.vehicles.length, new Set(now.mine.plans.map((plan) => plan.vehicleId)).size, now.mine.passes.length], [2, 2, 2, 2], "the cars are the two that are known");
  for (const pass of now.mine.passes) await rig.ok("admin.voucher.redeem", { code: pass.shown || pass.code, uses: 1, idem: rig.idem() }, rig.staff);
  now = await adds({ money: 33000 + fee + 6300, visits: 1 }, "both cars washed");
  assert.deepEqual(now.mine.plans.map((plan) => plan.left.today), [0, 0]);

  // An older record of hers turns up: a visit paid in cash, and a visit the shop gave away.
  const old = (await add(rig, { name: "Rosa M", phone: "555-010-9876" })).id;
  const past = (await rig.ok("admin.booking.new", {
    lines: [{ id: "inside", variants: { size: "sedan" } }], slot: slotAt(rig, "2027-01-25 09:00"), zone: "north", address: HOME, clientId: old, pay: "none", idem: rig.idem()
  }, rig.staff)).booking;
  rig.clock.set("2027-01-25 11:00");
  await rig.ok("admin.checkout.pay", { bookingId: past.id, method: "cash", idem: rig.idem() }, rig.staff);
  await rig.ok("admin.booking.status", { id: past.id, status: "done" }, rig.staff);
  await rig.ok("admin.credit.adjust", { clientId: old, serviceId: "inside", delta: 1, reason: "goodwill", idem: rig.idem() }, rig.owner);
  const before = [(await get(rig, id)).totals.spentCents, (await get(rig, old)).totals.spentCents];
  assert.equal(before[1], 12000);
  await rig.ok("admin.client.save", { id: old, mergeId: id }, rig.owner);
  id = old;
  rosa = await rig.asClient("rosa@example.com");
  assert.equal(rosa.client.id, old);
  const paid = 33000 + fee + 6300 + 12000;
  now = await adds({ money: paid, visits: 2 }, "two records are one");
  assert.deepEqual([now.seen.totals.spentCents, now.seen.totals.visits, now.seen.plans.length, now.mine.passes.length], [before[0] + before[1], 2, 2, 2]);

  // The next bills find the joined record. Then she stops both plans.
  rig.clock.set("2027-02-23 09:00");
  await rig.sweep();
  now = await adds({ money: paid + 6300, visits: 2 }, "the second month");
  for (const plan of now.mine.plans) await rig.ok("account.plan.stop", { id: plan.id }, rosa);
  await rig.refused("admin.client.erase", { id }, "conflict", rig.owner);
  rig.clock.set("2027-03-24 09:00");
  await rig.sweep();
  now = await adds({ money: paid + 6300, visits: 2 }, "the plans have ended, and nothing more was charged");
  assert.equal(now.mine.plans.length, 0);

  // Her file: the same sums in words.
  const file = (await rig.ok("admin.client.export", { id }, rig.owner)).export;
  assert.deepEqual([file.Visits.length, file.Vehicles.length, file.Plans.length, file["Prepaid visits"].left.reduce((sum, row) => sum + row.left, 0)], [3, 2, 2, 2]);
  const cents = (text) => Math.round(Number(String(text).replace(/[$,]/g, "")) * 100);
  const inFile = file.Payments.filter((row) => row.status === "succeeded" && !["gift card", "prepaid visit"].includes(row.how));
  assert.equal(total(inFile, (row) => cents(row.taken) - cents(row.givenBack || 0)), paid + 6300 - 1500, "all but what Dan paid");

  // And everything about her goes, while the shop's sums stay what they were.
  const sums = async () => (await rig.rows("payments")).map((row) => [row.id, row.mode, row.status, row.captured_cents, row.refunded_cents, row.tip_cents]).sort();
  const books = await sums();
  const done = await rig.ok("admin.client.erase", { id }, rig.owner);
  assert.equal(done.givenUp, 2, "two visits she had left");
  assert.deepEqual(await sums(), books);
  assert.equal(total(await rig.rows("credits"), (row) => row.delta), 0);
  await assertNowhere(rig, ["Rosa", "555-010-2222", "555-010-9876", "8SUV001", "8SED002", "7 Sample Court"]);
  await rig.refused("admin.client.get", { id }, "not_found", rig.owner);
  await rig.check();
});
