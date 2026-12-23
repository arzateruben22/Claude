/* The client's own account: node --test sites/core/test/ops-account.test.mjs

   January 5, 2027 is a Tuesday. At the barber a haircut is $40 with half of it as a deposit, and a beard trim $10.
   At the spa a sauna session is $35, paid ahead. A pack of five is $150, the monthly plan $89 for eight sessions. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { start as startRig, load } from "./harness.mjs";
import { barber, carcare, restaurant, spa } from "./shops.mjs";

await load();
const Ops = globalThis.CoreOps;
const DAY = 24 * 60 * 60 * 1000;

const ROSA = { name: "Rosa Marin", email: "Rosa@Example.com", phone: "555-010-2222" };
const OTHER = { name: "Dan Cole", email: "dan@example.com", phone: "555-010-3333" };
const CAR = { year: 2019, make: "Toyota", model: "Camry", color: "Blue", plate: "8ABC123", size: "sedan" };

/* ---------- helpers ---------- */

function slotAt(rig, text, resourceId) {
  return Object.assign({ start: rig.at(text) }, resourceId ? { resourceId } : {});
}

/* A booking made on the site and paid for. Gives the row. */
async function book(rig, more, auth) {
  const args = Object.assign({ client: ROSA, agreed: true, idem: rig.idem() }, more);
  if (auth) delete args.client;
  const made = await rig.ok("book.start", args, auth);
  if (made.payment) assert.equal((await rig.pay(made.payment)).ok, true);
  const row = (await rig.rows("bookings", { ref: made.booking.ref }))[0];
  assert.equal(row.status, "confirmed");
  return row;
}

function cut(rig, text, more, auth) {
  return book(rig, Object.assign({ lines: [{ id: "cut" }], slot: slotAt(rig, text, "ana") }, more), auth);
}

function sauna(rig, text, more, auth) {
  return book(rig, Object.assign({ lines: [{ id: "session" }], slot: slotAt(rig, text) }, more), auth);
}

/* A pack, a plan or a gift. Who buys a gift is called "from", because the card says so. */
async function buy(rig, op, args, auth) {
  const who = op === "gift.start" ? { from: ROSA } : { client: ROSA };
  const made = await rig.ok(op, Object.assign(auth ? {} : who, args, { idem: rig.idem() }), auth);
  assert.equal((await rig.pay(made.payment)).ok, true);
  return made;
}

/* Someone the shop knows, signed in from the start: a card they save is theirs. One saved by a visitor is not. */
async function known(rig, person) {
  await rig.ok("admin.client.save", person, rig.owner);
  return rig.asClient(person.email);
}

const me = (rig, client) => rig.ok("account.me", {}, client);
const keys = (object) => Object.keys(object).sort();

function sameKeys(object, names, what) {
  assert.deepEqual(keys(object), names.split(" ").sort(), what);
}

/* Every find and get on the storage, by table. */
function countReads(rig) {
  const counts = {};
  const real = rig.store;
  const count = (table) => { counts[table] = (counts[table] || 0) + 1; };
  rig.store = new Proxy(real, {
    get: (target, name) => {
      const value = target[name];
      if (name === "find" || name === "get") return (table, ...rest) => { count(table); return value.call(target, table, ...rest); };
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
  return { counts, stop: () => { rig.store = real; } };
}

/* An email address may ask for one link a minute and three an hour. */
async function askLink(rig, email) {
  rig.clock.forward("1h");
  await rig.ok("account.link", { email });
}

async function signInAs(rig, email) {
  await askLink(rig, email);
  const mail = await lastLink(rig);
  return (await rig.ok("account.open", { token: mail })).session;
}

/* The link in the newest sign-in email. */
async function lastLink(rig) {
  await rig.sweep();
  const mail = rig.mail.filter((message) => /[?&#]s=/.test(message.text) || /sign/i.test(message.subject)).pop();
  assert.ok(mail, "there is a sign-in email");
  const found = /[?&#][a-z]+=([A-Za-z0-9_-]{43})/.exec(mail.text);
  assert.ok(found, "it has a link in it: " + mail.text);
  return found[1];
}

const whoIs = (rig, token) => Ops.whoIs(rig.ctx(), token);

/* ---------- signing in ---------- */

test("link: the same answer and nothing left behind, whether or not the email is known", async () => {
  const rig = await startRig(barber());
  await cut(rig, "2027-01-07 10:00");
  // A visitor who started and never paid is not a client yet.
  await rig.ok("book.start", { lines: [{ id: "cut" }], slot: slotAt(rig, "2027-01-08 10:00", "ana"), client: OTHER, agreed: true, idem: rig.idem() });
  await rig.sweep();
  const before = rig.mail.length;
  const messages = (await rig.rows("messages")).length;

  for (const email of ["nobody@example.com", "dan@example.com"]) assert.deepEqual(await rig.ok("account.link", { email }), { ok: true, sent: true });
  await rig.sweep();
  assert.equal(rig.mail.length, before, "no email to somebody who is not a client");
  assert.equal((await rig.rows("sessions")).length, 0);
  assert.equal((await rig.rows("messages")).length, messages);

  assert.deepEqual(await rig.ok("account.link", { email: "ROSA@example.com" }), { ok: true, sent: true });
  await rig.sweep();
  assert.equal(rig.mail.length, before + 1);
  assert.equal(rig.mail[before].to, "Rosa@Example.com", "to the address we have, not the one that was typed");
  const link = (await rig.rows("sessions"))[0];
  assert.equal(link.kind, "sign_in");
  assert.equal(link.expires_at - rig.clock.now(), 15 * 60 * 1000);
  await rig.refused("account.link", { email: "not an email" }, "bad_request");
  await rig.check();
});

test("link in a demo: the page gets the link, because nothing is sent", async () => {
  const rig = await startRig(barber(), { demo: true });
  await cut(rig, "2027-01-07 10:00");
  const known = await rig.ok("account.link", { email: "rosa@example.com" });
  sameKeys(known, "ok sent demoLink");
  const token = /=([A-Za-z0-9_-]{43})/.exec(known.demoLink)[1];
  assert.ok((await rig.ok("account.open", { token })).session.token);
  assert.deepEqual(await rig.ok("account.link", { email: "nobody@example.com" }), { ok: true, sent: true, demoLink: null });
  // There is no mailbox to fill here, so the second, the fifth and the tenth time give the link again.
  for (let i = 0; i < 10; i += 1) assert.ok((await rig.ok("account.link", { email: "rosa@example.com" })).demoLink);
  await rig.check();
});

test("sample: only in a demo, the client with the most to show, and nobody before there is one", async () => {
  await (await startRig(barber())).refused("account.sample", {}, "not_allowed");
  const rig = await startRig(barber(), { demo: true });
  assert.deepEqual(await rig.ok("account.sample", {}), { ok: true, sent: false, demoLink: null });
  // Two people with one visit to come each. The second one has a visit behind them as well.
  await cut(rig, "2027-01-07 10:00");
  const other = (await rig.rows("clients"))[0];
  await rig.store.tx(async (tx) => {
    await tx.insert("clients", { id: "cl_other", name: "Dan Ortiz", email: "dan@example.com", email_lc: "dan@example.com", created_at: rig.clock.now() });
    const [visit] = await tx.find("bookings", { client_id: other.id });
    for (const [id, status, days] of [["bk_dan1", "confirmed", 20], ["bk_dan2", "done", -20]]) {
      await tx.insert("bookings", Object.assign({}, visit, { id, status, client_id: "cl_other", ref: id.toUpperCase(), idem: null, manage_hash: null, start_at: visit.start_at + days * DAY, end_at: visit.end_at + days * DAY }));
    }
  });
  const open = async () => {
    const { demoLink } = await rig.ok("account.sample", {});
    return (await rig.ok("account.open", { token: /=([A-Za-z0-9_-]{43})/.exec(demoLink)[1] })).client.name;
  };
  assert.equal(await open(), "Dan Ortiz");
  // Three visits within a few days are how sample data looks, not a regular.
  await rig.store.tx(async (tx) => {
    const [visit] = await tx.find("bookings", { id: "bk_dan2" });
    for (const days of [1, 2, 3, 4]) await tx.insert("bookings", Object.assign({}, visit, { id: "bk_near" + days, ref: "NEAR" + days, idem: null, manage_hash: null, start_at: visit.start_at + days * DAY, end_at: visit.end_at + days * DAY }));
  });
  assert.equal(await open(), other.name);
});

test("open: works once, for fifteen minutes, and makes older links useless", async () => {
  const rig = await startRig(barber());
  await cut(rig, "2027-01-07 10:00");
  await askLink(rig, "rosa@example.com");
  const first = await lastLink(rig);
  rig.clock.forward("2m");
  await rig.ok("account.link", { email: "rosa@example.com" });
  const second = await lastLink(rig);
  assert.notEqual(first, second);

  const opened = await rig.ok("account.open", { token: second });
  sameKeys(opened, "ok session client");
  sameKeys(opened.session, "token expiresAt");
  sameKeys(opened.client, "name email phone marketingOk firstName address prefs");
  await rig.refused("account.open", { token: second }, "expired");
  assert.equal((await rig.call("account.open", { token: first })).ok, false, "the older link is over too");
  await rig.refused("account.open", { token: "A".repeat(43) }, "not_found");
  // The emailed token itself is not a session.
  assert.equal((await whoIs(rig, second)).kind, "public");
  const auth = await whoIs(rig, opened.session.token);
  assert.equal(auth.kind, "client");
  assert.equal((await me(rig, auth)).client.name, "Rosa Marin");

  await askLink(rig, "rosa@example.com");
  const late = await lastLink(rig);
  rig.clock.forward("15m");
  await rig.refused("account.open", { token: late }, "expired");
  await rig.check();
});

test("open: two pages at the same moment, one session", async () => {
  const rig = await startRig(barber());
  await cut(rig, "2027-01-07 10:00");
  await askLink(rig, "rosa@example.com");
  const token = await lastLink(rig);
  const both = await Promise.all([rig.call("account.open", { token }), rig.call("account.open", { token })]);
  assert.equal(both.filter((answer) => answer.ok).length, 1);
  assert.equal((await rig.rows("sessions", { kind: "client" })).length, 1);
  await rig.check();
});

test("out: this session, or every one of them", async () => {
  const rig = await startRig(barber());
  await cut(rig, "2027-01-07 10:00");
  const one = await signInAs(rig, "rosa@example.com");
  const two = await signInAs(rig, "rosa@example.com");
  const three = await signInAs(rig, "rosa@example.com");
  await rig.ok("account.out", {}, await whoIs(rig, one.token));
  assert.equal((await whoIs(rig, one.token)).kind, "public");
  assert.equal((await whoIs(rig, two.token)).kind, "client");
  await rig.ok("account.out", { everywhere: true }, await whoIs(rig, two.token));
  assert.equal((await whoIs(rig, three.token)).kind, "public");
  await rig.check();
});

test("nobody else gets in: a visitor, staff, and a client who was erased meanwhile", async () => {
  const rig = await startRig(barber());
  await cut(rig, "2027-01-07 10:00");
  const id = "cd_aaaaaaaaaaaaaaaaaaaa";
  const calls = {
    "account.me": {}, "account.save": { name: "X Y" }, "account.vehicle.save": { vehicle: { make: "Kia" } }, "account.vehicle.remove": { id }, "account.card.forget": { id },
    "account.plan.stop": {}, "account.plan.change": { planId: "club" }, "account.plan.card": {}, "account.again": { bookingId: id }, "account.out": {}
  };
  for (const name of Object.keys(calls)) {
    assert.equal((await rig.call(name, calls[name])).ok, false, name + " as a visitor");
    assert.equal((await rig.call(name, calls[name], rig.owner)).ok, false, name + " as staff");
  }
  const gone = await rig.asClient("rosa@example.com");
  gone.client = Object.assign({}, gone.client, { id: "cl_aaaaaaaaaaaaaaaaaaaa" });
  await rig.refused("account.me", {}, "sign_in", gone);
  await rig.check();
});

/* ---------- account.me ---------- */

test("a guest who booked twice with the same email signs in and sees both", async () => {
  const rig = await startRig(barber());
  await cut(rig, "2027-01-07 10:00");
  await cut(rig, "2027-01-08 11:00", { client: { name: "Rosa", email: "rosa@example.COM" }, lines: [{ id: "cut", options: ["beard"] }] });
  await cut(rig, "2027-01-08 14:00", { client: OTHER });
  const auth = await whoIs(rig, (await signInAs(rig, "rosa@example.com")).token);
  const mine = await me(rig, auth);
  assert.deepEqual(mine.upcoming.map((row) => row.start), [rig.at("2027-01-07 10:00"), rig.at("2027-01-08 11:00")], "the next one first");
  assert.equal(mine.receipts.length, 2);
  // Each comes with the link that changes it.
  const seen = await rig.ok("manage.get", { token: mine.upcoming[1].token });
  assert.equal(seen.booking.ref, mine.upcoming[1].ref);
  await rig.check();
});

test("me: the exact names of everything in the answer, and nothing private anywhere in it", async () => {
  const rig = await startRig(barber());
  const rosa = await known(rig, ROSA);
  const done = await cut(rig, "2027-01-05 11:00", { note: "Mind the ear" }, rosa);
  await cut(rig, "2027-01-07 10:00", {}, rosa);
  rig.clock.set("2027-01-05 12:00");
  await rig.ok("admin.booking.status", { id: done.id, status: "done" }, rig.staff);
  await rig.ok("admin.visit.save", { bookingId: done.id, notes: "SECRET talks a lot", data: { guard: "Two", private: "SECRET next time" } }, rig.staff);
  await rig.ok("admin.client.note.add", { clientId: done.client_id, body: "SECRET note" }, rig.staff);
  await rig.ok("admin.client.save", { id: done.client_id, summary: "SECRET summary", tags: ["SECRET tag"] }, rig.owner);
  const mine = await me(rig, await rig.asClient("rosa@example.com"));
  sameKeys(mine, "ok client upcoming past photos receipts cards credits plan plans vehicles orders passes");
  sameKeys(mine.client, "name email phone marketingOk firstName address prefs");
  sameKeys(mine.upcoming[0], "ref status mode start end resourceId partySize answers resourceName lines quote contact address vehicle paid due fee id receipts token held forms");
  sameKeys(mine.past[0], "ref status mode start end resourceId partySize answers resourceName lines quote contact address vehicle paid due fee id receipts cancelledAt visit photos");
  sameKeys(mine.receipts[0], "id type what cents tipCents at status how card bookingId orderId purchaseId token");
  sameKeys(mine.cards[0], "brand last4 id expMonth expYear isDefault expired");
  assert.deepEqual(mine.past[0].visit, [{ id: "guard", label: "Guard used", type: "text", value: "Two" }]);
  assert.doesNotMatch(JSON.stringify(mine), /SECRET|pm_|pi_|cus_|hash|idem/);

  // The shop can keep the whole record of one visit to itself.
  await rig.ok("admin.visit.save", { bookingId: done.id, toClient: false }, rig.staff);
  assert.deepEqual((await me(rig, await rig.asClient("rosa@example.com"))).past[0].visit, []);
  await rig.check();
});

test("me: what is held and what is due on each coming visit, and the forms still to fill in", async () => {
  const rig = await startRig(restaurant(), { at: "2027-01-05 12:00" });
  const table = await book(rig, { lines: [{ id: "dinner" }], partySize: 2, slot: slotAt(rig, "2027-01-06 18:00") });
  let mine = await me(rig, await rig.asClient("rosa@example.com"));
  assert.equal(mine.upcoming[0].id, table.id);
  assert.equal(mine.upcoming[0].held, 4000, "$20 a guest is held");
  assert.equal(mine.upcoming[0].paid, 0);
  assert.deepEqual(mine.receipts, [], "a hold is not money taken");
  await rig.check();

  const other = await startRig(spa());
  await book(other, { lines: [{ id: "massage", variants: { length: "60" } }], answers: { pressure: "Firm" }, slot: slotAt(other, "2027-01-07 10:00", "mia") });
  mine = await me(other, await other.asClient("rosa@example.com"));
  assert.deepEqual(mine.upcoming[0].forms, [{ id: "health", name: "Health form", done: false }]);
  await other.ok("manage.form", { token: mine.upcoming[0].token, formId: "health", answers: { allergies: "None" }, signedName: "Rosa Marin" });
  mine = await me(other, await other.asClient("rosa@example.com"));
  assert.deepEqual(mine.upcoming[0].forms, []);
  await other.check();
});

test("me: what never came about is not a past visit, and a cancelled one says when", async () => {
  const rig = await startRig(barber());
  const rosa = await known(rig, ROSA);
  const start = (text) => rig.ok("book.start", { lines: [{ id: "cut" }], slot: slotAt(rig, text, "ana"), agreed: true, idem: rig.idem() }, rosa);
  const given = await start("2027-01-07 10:00");
  await rig.ok("manage.cancel", { token: given.token });
  const called = await start("2027-01-07 11:00");
  const row = (await rig.rows("bookings", { ref: called.booking.ref }))[0];
  await rig.ok("admin.booking.cancel", { id: row.id, by: "shop" }, rig.owner);
  await start("2027-01-07 12:00"); // left at the payment step
  const real = await cut(rig, "2027-01-08 10:00", {}, rosa);
  rig.clock.forward("2h");
  await rig.sweep();
  const at = rig.clock.now();
  await rig.ok("manage.cancel", { token: (await Ops.token(rig.ctx(), "manage", real)).token });
  const mine = await me(rig, await rig.asClient("rosa@example.com"));
  assert.deepEqual([mine.upcoming.length, mine.past.map((visit) => [visit.ref, visit.status, visit.cancelledAt])], [0, [[real.ref, "cancelled", at]]]);
  assert.ok(mine.past[0].start > rig.clock.now(), "its date is still to come");
  await rig.check();
});

test("receipts: every payment and refund in plain words", async () => {
  const rig = await startRig(barber());
  const kept = await cut(rig, "2027-01-05 11:00");
  rig.clock.forward("1m");
  const free = await cut(rig, "2027-01-08 10:00");
  const client = await rig.asClient("rosa@example.com");
  const mine = await me(rig, client);
  rig.clock.forward("1m");
  await rig.ok("manage.cancel", { token: mine.upcoming.find((row) => row.id === free.id).token });
  rig.clock.set("2027-01-05 11:40");
  await rig.ok("admin.checkout.pay", { bookingId: kept.id, method: "cash", tipCents: 500, idem: rig.idem() }, rig.staff);
  const receipts = (await me(rig, client)).receipts;
  assert.deepEqual(receipts.map((row) => [row.type, row.what, row.cents, row.status, row.how]), [
    ["payment", "The rest of your visit on January 5, 2027", 2500, "done", "Cash"],
    ["refund", "Money back: deposit for your visit on January 8, 2027", 2000, "done", "Visa ending in 4242"],
    ["payment", "Deposit for your visit on January 8, 2027", 2000, "done", "Visa ending in 4242"],
    ["payment", "Deposit for your visit on January 5, 2027", 2000, "done", "Visa ending in 4242"]
  ]);
  assert.equal(receipts[0].tipCents, 500);
  await rig.check();
});

test("credits: bought visits by service with the next end, less what was used", async () => {
  const rig = await startRig(spa());
  await buy(rig, "pack.start", { packId: "five" });
  const client = await rig.asClient("rosa@example.com");
  rig.clock.forward("2d");
  await buy(rig, "pack.start", { packId: "five" }, client);
  let mine = await me(rig, client);
  assert.equal(mine.credits.length, 1);
  sameKeys(mine.credits[0], "serviceId serviceName left expiresAt expiring packs used");
  assert.deepEqual([mine.credits[0].serviceName, mine.credits[0].left, mine.credits[0].expiring], ["Sauna and plunge", 10, 5]);

  const visit = await sauna(rig, "2027-01-08 10:00", { useCredit: true }, client);
  mine = await me(rig, client);
  assert.deepEqual([mine.credits[0].left, mine.credits[0].expiring], [9, 4], "from the ones that end first");
  assert.equal(mine.receipts.length, 2, "a visit on a credit has no receipt");
  await rig.ok("manage.cancel", { token: mine.upcoming.find((row) => row.id === visit.id).token });
  assert.equal((await me(rig, client)).credits[0].left, 10);
  rig.clock.set((await me(rig, client)).credits[0].expiresAt);
  assert.deepEqual([(await me(rig, client)).credits[0].left], [5], "the first pack is over");
  await rig.check();
});

test("prepaid codes: the client who paid sees the codes, a gift card never shows its code", async () => {
  const rig = await startRig(spa());
  await buy(rig, "pack.start", { packId: "book" });
  await buy(rig, "gift.start", { amountCents: 5000, to: { name: "Ana Diaz", email: "ana@example.com" } });
  const mine = await me(rig, await rig.asClient("rosa@example.com"));
  assert.equal(mine.passes.length, 1);
  assert.equal(mine.passes[0].usesLeft, 5);
  const code = mine.passes[0].shown || mine.passes[0].code;
  assert.ok(code);
  assert.equal((await rig.ok("admin.voucher.look", { code }, rig.staff)).voucher.usesLeft, 5);
  await rig.ok("admin.voucher.redeem", { code, uses: 5, idem: rig.idem() }, rig.staff);
  assert.deepEqual((await me(rig, await rig.asClient("rosa@example.com"))).passes, [], "an empty one is not listed");
  await rig.check();
});

test("a pass, a plan and visits from a pack say what they belong to, open their own page, and list when they were used", async () => {
  const rig = await startRig(spa());
  await buy(rig, "pack.start", { packId: "book" });
  await buy(rig, "pack.start", { packId: "five" });
  await buy(rig, "plan.start", { planId: "unlimited" });
  const rosa = await rig.asClient("rosa@example.com");
  let mine = await me(rig, rosa);
  const pass = mine.passes[0];
  assert.deepEqual([pass.planId, pass.packId, pass.name, pass.used], [null, "book", "Five tickets", []]);
  assert.equal((await rig.ok("purchase.get", { token: pass.token })).vouchers[0].code, pass.code);
  assert.deepEqual(mine.credits[0].packs.map((row) => [row.packId, row.name, row.left]), [["five", "Five sessions", 5]]);
  assert.equal((await rig.ok("purchase.get", { token: mine.credits[0].packs[0].token })).purchase.kind, "pack");
  assert.equal((await rig.ok("purchase.get", { token: mine.plan.token })).plan.name, "Every day");
  assert.deepEqual([mine.plan.used, mine.plans[0].token], [[], mine.plan.token]);

  // Used at the counter, twice, and one of them given again.
  const first = rig.clock.now();
  await rig.ok("admin.voucher.redeem", { code: pass.code, uses: 1, idem: rig.idem() }, rig.staff);
  rig.clock.forward("1d");
  const second = rig.clock.now();
  await rig.ok("admin.voucher.redeem", { code: pass.code, uses: 2, idem: rig.idem() }, rig.staff);
  assert.deepEqual((await me(rig, rosa)).passes[0].used, [{ at: second, uses: 2, bookingId: null }, { at: first, uses: 1, bookingId: null }]);

  // By booking it counts on the day of the visit, and not at all once it was given back.
  const visit = await sauna(rig, "2027-01-08 10:00", { useCredit: true }, rosa);
  const other = await sauna(rig, "2027-01-09 10:00", { useCredit: true }, rosa);
  mine = await me(rig, rosa);
  assert.deepEqual([mine.plan.used, mine.credits[0].used], [[], []], "a visit still to come is not a use yet");
  await rig.ok("manage.cancel", { token: mine.upcoming.find((row) => row.id === other.id).token });
  rig.clock.set("2027-01-09 12:00");
  mine = await me(rig, rosa);
  assert.deepEqual(mine.plan.used.concat(mine.credits[0].used), [{ at: rig.at("2027-01-08 10:00"), uses: 1, bookingId: visit.id }]);

  await rig.check();
});

test("the last twenty uses, newest first", async () => {
  const rig = await startRig(carcare());
  await buy(rig, "plan.start", { planId: "club", vehicle: CAR });
  const rosa = await rig.asClient("rosa@example.com");
  const code = (await me(rig, rosa)).passes[0].code;
  for (let i = 0; i < 23; i += 1) {
    await rig.ok("admin.voucher.redeem", { code, uses: 1, idem: rig.idem() }, rig.staff);
    rig.clock.forward("1d");
  }
  const mine = await me(rig, rosa);
  assert.equal(mine.passes[0].planId, "club");
  assert.equal(mine.passes[0].name, "Wash club");
  assert.equal(mine.passes[0].used.length, 20);
  assert.ok(mine.passes[0].used.every((use, at, all) => at === 0 || use.at < all[at - 1].at));
  assert.deepEqual(mine.plan.used, mine.passes[0].used);
});

test("receipts: what was bought opens from its receipt, for the buyer alone", async () => {
  const rig = await startRig(spa());
  await buy(rig, "gift.start", { amountCents: 5000, to: { name: "Ana Diaz", email: "ana@example.com" }, message: "Enjoy" });
  await buy(rig, "gift.start", { amountCents: 12000 });
  await sauna(rig, "2027-01-08 10:00");
  const rosa = await rig.asClient("rosa@example.com");
  const receipts = (await me(rig, rosa)).receipts;
  const gifts = receipts.filter((row) => row.purchaseId);
  assert.equal(gifts.length, 2);
  assert.ok(receipts.filter((row) => !row.purchaseId).every((row) => row.token === null));
  const opened = await Promise.all(gifts.map((row) => rig.ok("purchase.get", { token: row.token })));
  const own = opened.find((one) => one.purchase.quote.totalCents === 12000);
  const away = opened.find((one) => one.purchase.quote.totalCents === 5000);
  assert.ok(own.vouchers[0].code, "their own card prints");
  assert.equal(away.vouchers[0].code, null, "a card for somebody else never shows its code");
  const clients = await rig.rows("clients");
  const seen = await rig.ok("admin.client.get", { id: clients.find((row) => row.email_lc === "rosa@example.com").id }, rig.owner);
  for (const row of gifts) assert.ok(!JSON.stringify(seen).includes(row.token), "the shop does not get the buyer's link");
  await rig.check();
});

test("a buyer of a pack or a plan gets the link to its page by email, like a buyer of a code", async () => {
  const shop = spa();
  shop.links.pass = "pass.html";
  const rig = await startRig(shop);
  const pack = await buy(rig, "pack.start", { packId: "five" });
  const plan = await buy(rig, "plan.start", { planId: "monthly" });
  await rig.sweep();
  const receipts = (await rig.rows("messages")).filter((row) => row.template === "receipt");
  assert.equal(receipts.length, 2);
  const sent = rig.mail.map((mail) => mail.text).join("\n");
  assert.ok(sent.includes("Open your pack: ") && sent.includes("pass.html#g=" + pack.token), sent);
  assert.ok(sent.includes("Open your plan: ") && sent.includes("pass.html#g=" + plan.token), sent);
  await rig.check();
});

test("again: the answers the service still asks for come back with the lines", async () => {
  const rig = await startRig(spa());
  const visit = await rig.ok("book.start", { lines: [{ id: "massage", variants: { length: "60" } }], slot: { start: rig.at("2027-01-08 10:00") }, answers: { pressure: "Firm", where: [{ x: 0.5, y: 0.25 }] }, client: ROSA, agreed: true, idem: rig.idem() });
  assert.equal((await rig.pay(visit.payment)).ok, true);
  const rosa = await rig.asClient("rosa@example.com");
  const id = (await rig.rows("bookings"))[0].id;
  const again = (config) => rig.ok("account.again", { bookingId: id }, rosa, config ? { config: globalThis.CoreEngine.normalize(config) } : {});
  assert.deepEqual((await again()).answers, { pressure: "Firm", where: [{ x: 0.5, y: 0.25 }] });
  const softer = spa();
  softer.services.find((one) => one.id === "massage").questions[0].choices = ["Light", "Medium"];
  assert.deepEqual((await again(softer)).answers, { where: [{ x: 0.5, y: 0.25 }] }, "a choice that is gone is asked again");
  const fewer = spa();
  fewer.services.find((one) => one.id === "massage").questions.pop();
  assert.deepEqual((await again(fewer)).answers, { pressure: "Firm" });
  const none = spa();
  none.services.find((one) => one.id === "massage").hidden = true;
  assert.deepEqual((await again(none)).answers, {});
});

test("photos: only the ones the shop marked, with their visit", async () => {
  const rig = await startRig(barber());
  const visit = await cut(rig, "2027-01-05 11:00");
  rig.clock.set("2027-01-05 13:00");
  await rig.ok("admin.booking.status", { id: visit.id, status: "done" }, rig.staff);
  const row = (more) => rig.store.insert("photos", Object.assign({ client_id: visit.client_id, booking_id: visit.id, kind: "after", path: "x/y.jpg", width: 4, height: 4, caption: "Fade" }, more));
  await rig.files.put("x/y.jpg", new Uint8Array(1), "image/jpeg");
  const shown = await row({ to_client: true });
  await row({ to_client: false });
  const loose = await row({ to_client: true, booking_id: null });
  const mine = await me(rig, await rig.asClient("rosa@example.com"));
  assert.deepEqual(mine.past[0].photos.map((photo) => photo.url), ["memory:x/y.jpg"]);
  assert.equal(mine.past[0].photos[0].bookingId, shown.booking_id);
  assert.equal(mine.photos.length, 1);
  assert.equal(loose.booking_id, null);
  assert.doesNotMatch(JSON.stringify(mine.past[0].photos[0]), /byStaff|consent|"path"/);
  await rig.check();
});

test("me: the newest 30 visits and 20 orders, and each table is read once however long the history is", async () => {
  const rig = await startRig(restaurant(), { at: "2027-01-05 12:30" });
  await rig.store.insert("stock", { id: "rolls", left: 6 });
  const made = await rig.ok("order.start", { lines: [{ id: "taco", qty: 2, options: ["green"] }], client: ROSA, idem: rig.idem() });
  await rig.pay(made.payment);
  const client = await rig.asClient("rosa@example.com");
  const order = (await rig.rows("orders"))[0];
  for (let i = 0; i < 25; i += 1) {
    await rig.store.insert("orders", {
      client_id: client.client.id, number: 100 + i, day: "2026-12-01", status: "picked_up", created_at: rig.clock.now() - (i + 1) * DAY, lines: order.lines, quote: order.quote, contact: ROSA
    });
  }
  for (let i = 0; i < 40; i += 1) {
    const start = rig.clock.now() - (i + 1) * DAY;
    const old = await rig.store.insert("bookings", {
      client_id: client.client.id, ref: "OLD" + i, status: "done", mode: "table", start_at: start, end_at: start + 1000,
      lines: [{ id: "dinner", qty: 1 }], quote: { lines: [], totalCents: 0 }, party_size: 2, contact: ROSA
    });
    await rig.store.reserve([{ resource_id: "t1", booking_id: old.id, start_at: start, end_at: start + 1000, units: 1, capacity: 1 }]);
  }
  const reads = countReads(rig);
  const mine = await me(rig, client);
  reads.stop();
  assert.equal(mine.past.length, 30);
  assert.equal(mine.past[0].ref, "OLD0");
  assert.equal(mine.orders.length, 20);
  assert.equal(mine.orders[0].number, order.number);
  assert.ok(mine.orders[0].token, "an order that is not picked up comes with its link");
  assert.equal(mine.orders[1].token, null);
  assert.ok((await rig.ok("order.get", { token: mine.orders[0].token })).order);
  for (const table of Object.keys(reads.counts)) assert.equal(reads.counts[table], 1, table + " was read " + reads.counts[table] + " times");
  await rig.check();
});

/* ---------- their own details ---------- */

test("save: name, phone, address, choices and reminders. Never the email", async () => {
  const shop = barber();
  shop.preferences = [{ id: "quiet", label: "I would rather not talk" }, { id: "early", label: "Mornings only" }];
  const rig = await startRig(shop);
  await cut(rig, "2027-01-07 10:00");
  const client = await rig.asClient("rosa@example.com");
  const row = () => rig.store.get("clients", client.client.id);

  let saved = await rig.ok("account.save", { name: "Rosa M. Marin", phone: "(555) 010-9999", address: { line1: "5 Oak St", city: "Torrance", postal: "90501" }, prefs: { quiet: true }, marketingOk: true }, client);
  sameKeys(saved, "ok client");
  assert.equal(saved.client.name, "Rosa M. Marin");
  assert.deepEqual(saved.client.prefs, { quiet: true });
  const agreed = rig.clock.now();
  assert.deepEqual([(await row()).marketing_ok, (await row()).marketing_at, (await row()).marketing_source], [true, agreed, "account"]);
  assert.equal((await row()).phone_digits, "15550109999");

  rig.clock.forward("1d");
  saved = await rig.ok("account.save", { prefs: { early: true, quiet: false }, marketingOk: true }, client);
  assert.deepEqual(saved.client.prefs, { early: true });
  assert.equal((await row()).marketing_at, agreed, "yes again keeps the day they first agreed");
  await rig.ok("account.save", { marketingOk: false }, client);
  assert.equal((await row()).marketing_ok, false);
  assert.equal((await row()).marketing_at, rig.clock.now(), "and when they changed their mind");

  await rig.ok("account.save", { address: null, phone: null }, client);
  assert.deepEqual([(await row()).address, (await row()).phone, (await row()).phone_digits], [null, null, null]);
  await rig.refused("account.save", { email: "new@example.com" }, "bad_request", client);
  await rig.refused("account.save", { tags: ["vip"] }, "bad_request", client);
  await rig.refused("account.save", { prefs: { admin: true } }, "bad_request", client);
  await rig.refused("account.save", { prefs: { quiet: "yes" } }, "bad_request", client);
  await rig.refused("account.save", { prefs: ["quiet"] }, "bad_request", client);
  assert.equal((await row()).email, "Rosa@Example.com");
  await rig.check();
});

test("vehicles: add, change, remove, and nobody else's", async () => {
  const rig = await startRig(carcare());
  await rig.ok("admin.client.save", ROSA, rig.owner);
  await rig.ok("admin.client.save", OTHER, rig.owner);
  const rosa = await rig.asClient("rosa@example.com");
  const dan = await rig.asClient("dan@example.com");
  const added = await rig.ok("account.vehicle.save", { vehicle: CAR }, rosa);
  sameKeys(added.vehicle, "id year make model color plate size paintCode");
  const id = added.vehicle.id;
  assert.equal((await rig.ok("account.vehicle.save", { vehicle: CAR }, rosa)).vehicle.id, id, "the same car twice is one car");
  const changed = await rig.ok("account.vehicle.save", { vehicle: { id, color: "Red", plate: null } }, rosa);
  assert.deepEqual([changed.vehicle.color, changed.vehicle.plate, changed.vehicle.make], ["Red", null, "Toyota"]);
  await rig.refused("account.vehicle.save", { vehicle: { id, make: null, model: null } }, "bad_request", rosa);
  await rig.refused("account.vehicle.save", { vehicle: { color: "Red" } }, "bad_request", rosa);
  await rig.refused("account.vehicle.save", { vehicle: { make: "Kia", size: "rocket" } }, "bad_request", rosa);

  await rig.refused("account.vehicle.save", { vehicle: { id, color: "Green" } }, "not_found", dan);
  await rig.refused("account.vehicle.remove", { id }, "not_found", dan);
  assert.equal((await rig.store.get("vehicles", id)).color, "Red");
  await rig.store.update("vehicles", id, { note: "SECRET scratches" });
  assert.doesNotMatch(JSON.stringify(await me(rig, rosa)), /SECRET/);

  await rig.ok("account.vehicle.remove", { id }, rosa);
  assert.deepEqual((await me(rig, rosa)).vehicles, []);
  await rig.refused("account.vehicle.remove", { id }, "not_found", rosa);
  for (let i = 0; i < 30; i += 1) await rig.ok("account.vehicle.save", { vehicle: { make: "Car " + i } }, rosa);
  await rig.refused("account.vehicle.save", { vehicle: { make: "One more" } }, "not_allowed", rosa);
  await rig.check();
});

/* ---------- a saved card ---------- */

test("card.forget: refused while a visit needs it, with the day of the visit; gone at the provider afterwards", async () => {
  const rig = await startRig(barber());
  const rosa = await known(rig, ROSA);
  const visit = await cut(rig, "2027-01-08 10:00", {}, rosa);
  await cut(rig, "2027-01-08 14:00", { client: OTHER });
  const dan = await rig.asClient("dan@example.com");
  const card = (await me(rig, rosa)).cards[0];
  await rig.refused("account.card.forget", { id: card.id }, "not_found", dan);
  const refused = await rig.refused("account.card.forget", { id: card.id }, "conflict", rosa);
  assert.match(refused.message, /January 8, 2027/);

  // The visit is over and there is still something to pay.
  rig.clock.set("2027-01-08 12:00");
  await rig.ok("admin.booking.status", { id: visit.id, status: "done" }, rig.staff);
  assert.match((await rig.refused("account.card.forget", { id: card.id }, "conflict", rosa)).message, /\$20/);
  await rig.ok("admin.checkout.pay", { bookingId: visit.id, method: "cash", idem: rig.idem() }, rig.staff);

  const pm = (await rig.store.get("cards", card.id)).pm;
  const customer = (await rig.store.get("clients", rosa.client.id)).customer_id;
  assert.deepEqual(await rig.ok("account.card.forget", { id: card.id }, rosa), { ok: true, removed: true });
  assert.deepEqual((await me(rig, rosa)).cards, []);
  await assert.rejects(rig.gateway.charge({ amountCents: 100, currency: "usd", customerId: customer, pm, idem: "after" }), "the provider let go of it too");
  await rig.refused("account.card.forget", { id: card.id }, "not_found", rosa);
  await rig.check();
});

test("card.forget: money given back after the visit does not keep the card, money that is still owed does", async () => {
  for (const stillOwed of [false, true]) {
    const rig = await startRig(barber());
    const rosa = await known(rig, ROSA);
    const visit = await cut(rig, "2027-01-05 11:00", {}, rosa);
    rig.clock.set("2027-01-05 13:00");
    await rig.ok("admin.checkout.pay", { bookingId: visit.id, method: "cash", idem: rig.idem() }, rig.staff);
    await rig.ok("admin.booking.status", { id: visit.id, status: "done" }, rig.staff);
    const paid = (await rig.rows("payments", { booking_id: visit.id, kind: "deposit" }))[0];
    await rig.ok("admin.refund", { paymentId: paid.id, reason: "Sorry about the wait", stillOwed, idem: rig.idem() }, rig.owner);
    const id = (await me(rig, rosa)).cards[0].id;
    if (stillOwed) assert.match((await rig.refused("account.card.forget", { id }, "conflict", rosa)).message, /\$20/);
    else await rig.ok("account.card.forget", { id }, rosa);
    await rig.check();
  }
});

test("card.forget: a provider that does not answer leaves the card in the list", async () => {
  const rig = await startRig(barber());
  const rosa = await known(rig, ROSA);
  const visit = await cut(rig, "2027-01-05 11:00", {}, rosa);
  rig.clock.set("2027-01-05 13:00");
  await rig.ok("admin.checkout.pay", { bookingId: visit.id, method: "cash", idem: rig.idem() }, rig.staff);
  await rig.ok("admin.booking.status", { id: visit.id, status: "done" }, rig.staff);
  const real = rig.gateway;
  const id = (await me(rig, rosa)).cards[0].id;
  rig.gateway = new Proxy(real, { get: (target, name) => (name === "forget" || name === "forgetCard" || name === "detach" ? async () => { throw Object.assign(new Error("down"), { code: "gateway", status: 500 }); } : target[name]) });
  const answer = await rig.call("account.card.forget", { id }, rosa);
  rig.gateway = real;
  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, "not_ready");
  assert.equal((await me(rig, rosa)).cards.length, 1);
  await rig.ok("account.card.forget", { id }, rosa);
  await rig.check();
});

/* ---------- a plan ---------- */

test("a card that someone saved without signing in is not in the account, and nothing of it can be reached from there", async () => {
  const rig = await startRig(spa());
  // Anyone can type this email, so this may be a stranger's card.
  await buy(rig, "plan.start", { planId: "monthly" });
  const typed = (await rig.rows("cards"))[0];
  await rig.store.update("cards", typed.id, { guest: true, is_default: false });
  const client = await rig.asClient("rosa@example.com");
  await sauna(rig, "2027-01-08 10:00", {}, client);
  const own = (await rig.rows("cards")).filter((row) => !row.guest);
  const account = await me(rig, client);
  assert.deepEqual(account.cards.map((card) => card.id).sort(), own.map((card) => card.id).sort());
  assert.deepEqual(account.plan.card, { id: null, brand: "visa", last4: "4242" }, "named like on the receipt of the plan, and no more");
  assert.ok(!JSON.stringify(account).includes(typed.id));
  await rig.refused("account.card.forget", { id: typed.id }, "not_found", client);
  assert.ok(await rig.store.get("cards", typed.id));

  // The last card of their own goes, and the stranger's does not become the one that is used by itself.
  rig.clock.forward("5d");
  const mine = await rig.store.insert("cards", { client_id: client.client.id, pm: await rig.gateway.saveCard((await rig.store.get("clients", client.client.id)).customer_id, "good"), brand: "visa", last4: "4242", exp_month: 1, exp_year: 2030, is_default: true });
  await rig.ok("account.card.forget", { id: mine.id }, client);
  assert.equal((await rig.store.get("cards", typed.id)).is_default, false);
  await rig.check();
});

test("plan: uses left this period and today, a stop that says the date, and a last day that comes", async () => {
  const rig = await startRig(spa());
  const rosa = await known(rig, ROSA);
  await buy(rig, "plan.start", { planId: "monthly" }, rosa);
  let plan = (await me(rig, rosa)).plan;
  sameKeys(plan, "id planId name priceCents interval includes serviceId status nextBillAt nextBillCents endsAt nextPlan left card vehicleId token used");
  assert.deepEqual([plan.name, plan.status, plan.nextBillCents, plan.endsAt], ["Monthly", "active", 8900, null]);
  assert.deepEqual(plan.left, { period: 8, today: 1 });
  assert.equal(plan.card.last4, "4242");
  assert.deepEqual((await me(rig, rosa)).credits, [], "the visits of a plan are on the plan, not beside it");

  await sauna(rig, "2027-01-05 18:00", { useCredit: true }, rosa);
  assert.deepEqual((await me(rig, rosa)).plan.left, { period: 7, today: 0 });
  rig.clock.forward("1d");
  assert.deepEqual((await me(rig, rosa)).plan.left, { period: 7, today: 1 });

  const card = (await me(rig, rosa)).cards[0].id;
  assert.match((await rig.refused("account.card.forget", { id: card }, "conflict", rosa)).message, /plan/);

  const stopped = await rig.ok("account.plan.stop", {}, rosa);
  sameKeys(stopped, "ok plan message");
  assert.match(stopped.message, /February 5, 2027/);
  assert.equal(stopped.plan.status, "stopping");
  assert.equal(stopped.plan.nextBillAt, null);
  assert.deepEqual((await rig.ok("account.plan.stop", {}, rosa)).message, stopped.message, "stopping twice is the same");
  assert.equal((await me(rig, rosa)).plan.left.period, 7, "it still works until then");
  await rig.refused("account.plan.change", { planId: "unlimited" }, "not_allowed", rosa);

  rig.clock.set("2027-02-07 09:00");
  await rig.sweep();
  assert.equal((await me(rig, rosa)).plan, null);
  assert.equal((await me(rig, rosa)).receipts.length, 1, "nothing more was charged");
  await rig.refused("account.plan.stop", {}, "not_found", rosa);
  await rig.ok("account.card.forget", { id: card }, rosa);
  await rig.check();
});

test("plan.change: from the next bill on, taken back before that, and billed at the new price", async () => {
  const rig = await startRig(spa());
  await buy(rig, "plan.start", { planId: "monthly" });
  await buy(rig, "plan.start", { planId: "monthly", client: OTHER });
  const rosa = await rig.asClient("rosa@example.com");
  const dan = await rig.asClient("dan@example.com");
  const danPlan = (await me(rig, dan)).plan.id;
  await rig.refused("account.plan.change", { planId: "unlimited", id: danPlan }, "not_found", rosa);
  await rig.refused("account.plan.stop", { id: danPlan }, "not_found", rosa);
  await rig.refused("account.plan.card", { id: danPlan }, "not_found", rosa);
  await rig.refused("account.plan.change", {}, "bad_request", rosa);
  await rig.refused("account.plan.change", { planId: "no-such-plan" }, "not_found", rosa);

  let changed = await rig.ok("account.plan.change", { planId: "unlimited" }, rosa);
  assert.deepEqual(changed.plan.nextPlan, { planId: "unlimited", name: "Every day", priceCents: 14900 });
  assert.deepEqual([changed.plan.planId, changed.plan.nextBillCents], ["monthly", 14900]);
  assert.match(changed.message, /February 5, 2027.*Every day.*\$149/);
  changed = await rig.ok("account.plan.change", { planId: "monthly" }, rosa);
  assert.equal(changed.plan.nextPlan, null);
  await rig.ok("account.plan.change", { planId: "unlimited" }, rosa);

  rig.clock.set("2027-02-06 09:00");
  await rig.sweep();
  const mine = await me(rig, rosa);
  assert.deepEqual([mine.plan.planId, mine.plan.nextPlan, mine.receipts[0].cents], ["unlimited", null, 14900]);
  assert.deepEqual(mine.plan.left, { period: null, today: 1 });
  await sauna(rig, "2027-02-06 18:00", { useCredit: true, lines: [{ id: "session" }], slot: slotAt(rig, "2027-02-06 11:30") }, rosa);
  assert.deepEqual((await me(rig, rosa)).plan.left, { period: null, today: 0 });
  assert.equal((await me(rig, dan)).plan.planId, "monthly");
  await rig.check();
});

test("plan.card: another card for the plan, and the old one can go", async () => {
  const rig = await startRig(spa());
  const rosa = await known(rig, ROSA);
  await buy(rig, "plan.start", { planId: "monthly" }, rosa);
  const old = (await me(rig, rosa)).plan.card;
  const step = await rig.ok("account.plan.card", {}, rosa);
  assert.ok(step.payment.id);
  assert.deepEqual(step.payment.sentences, { now: "Nothing is charged now.", later: "From now on this card is used for your plan: $89 a month, next on Fri, Feb 5.", cancel: "You can stop it any time. It then runs to the end of the month you have paid for." });
  assert.deepEqual(step.payment.summary, [{ label: "Card saved, nothing charged now", cents: 0 }]);
  assert.equal((await rig.ok("account.plan.card", {}, rosa)).payment.id, step.payment.id, "pressed twice, one step");
  assert.equal((await rig.pay(step.payment)).ok, true);
  const plan = (await me(rig, rosa)).plan;
  assert.ok(plan.card);
  if (plan.card.id !== old.id) await rig.ok("account.card.forget", { id: old.id }, rosa);
  assert.equal((await me(rig, rosa)).receipts.length, 1, "nothing was charged for it");
  // With an unpaid bill the provider tries that bill again as soon as there is a card, so "nothing" would be false.
  const row = (await rig.rows("memberships"))[0];
  await rig.store.update("memberships", row.id, { status: "past_due" });
  const owed = await rig.ok("account.plan.card", {}, rosa);
  assert.equal(owed.payment.sentences.now, "The last bill of your plan is still unpaid. Its $89 is charged to this card now.");
  assert.deepEqual(owed.payment.summary, [{ label: "Unpaid bill, charged now", cents: 8900 }]);
  await rig.store.update("memberships", row.id, { status: "active" });
  await rig.check();
});

test("wash club: the pass has its code, a second car is a second plan, and each is stopped by itself", async () => {
  const rig = await startRig(carcare());
  await buy(rig, "plan.start", { planId: "club", vehicle: CAR });
  const rosa = await rig.asClient("rosa@example.com");
  let mine = await me(rig, rosa);
  assert.equal(mine.passes.length, 1);
  const code = mine.passes[0].shown || mine.passes[0].code;
  assert.deepEqual(mine.plan.left, { period: null, today: 1 });
  await rig.ok("admin.voucher.redeem", { code, uses: 1, idem: rig.idem() }, rig.staff);
  assert.deepEqual((await me(rig, rosa)).plan.left, { period: null, today: 0 });
  rig.clock.forward("1d");
  assert.deepEqual((await me(rig, rosa)).plan.left, { period: null, today: 1 });

  const car = mine.vehicles[0];
  assert.equal(car.plate, "8ABC123");
  await rig.refused("account.vehicle.remove", { id: car.id }, "conflict", rosa);
  const second = await rig.ok("account.vehicle.save", { vehicle: { make: "Ford", model: "F-150", plate: "7XYZ999" } }, rosa);
  const moved = await rig.ok("account.plan.change", { vehicleId: second.vehicle.id }, rosa);
  assert.equal(moved.plan.vehicleId, second.vehicle.id);
  await rig.refused("account.plan.change", { vehicleId: "vh_aaaaaaaaaaaaaaaaaaaa" }, "not_found", rosa);

  await buy(rig, "plan.start", { planId: "club-basic", vehicle: { id: car.id } }, rosa);
  mine = await me(rig, rosa);
  assert.deepEqual(mine.plans.map((plan) => plan.planId), ["club-basic", "club"]);
  assert.equal(mine.plan.id, mine.plans[0].id);
  await rig.ok("account.plan.stop", {}, rosa);
  mine = await me(rig, rosa);
  assert.deepEqual(mine.plans.map((plan) => [plan.planId, plan.status]), [["club", "active"], ["club-basic", "stopping"]], "the one that still runs comes first");
  await rig.ok("account.plan.stop", {}, rosa);
  assert.ok((await me(rig, rosa)).plans.every((plan) => plan.status === "stopping"));
  await rig.check();
});

/* ---------- book again ---------- */

test("again: the lines to start with, what is gone, and what it cost last time", async () => {
  const rig = await startRig(barber());
  const visit = await cut(rig, "2027-01-07 10:00", { lines: [{ id: "cut", options: ["beard", "wash"] }] });
  await cut(rig, "2027-01-07 14:00", { client: OTHER });
  const rosa = await rig.asClient("rosa@example.com");
  const answer = await rig.ok("account.again", { bookingId: visit.id }, rosa);
  sameKeys(answer, "ok kind lines answers dropped lastCents message resourceId resourceName partySize vehicleId address");
  assert.deepEqual(answer.lines, [{ id: "cut", qty: 1, options: ["beard", "wash"], variants: {} }]);
  assert.deepEqual([answer.dropped, answer.lastCents, answer.message, answer.resourceName], [[], 5500, null, "Ana"]);
  // The lines go straight back in.
  await cut(rig, "2027-01-08 10:00", { lines: answer.lines }, rosa);

  const dan = await rig.asClient("dan@example.com");
  await rig.refused("account.again", { bookingId: visit.id }, "not_found", dan);
  await rig.refused("account.again", {}, "bad_request", rosa);
  await rig.refused("account.again", { bookingId: visit.id, orderId: "od_aaaaaaaaaaaaaaaaaaaa" }, "bad_request", rosa);

  // The shop stops offering the wash, then the cut itself, and Ana leaves.
  const shop = barber();
  shop.services[0].options = ["beard"];
  shop.resources = shop.resources.slice(1);
  delete shop.services[2].resources;
  const later = (config) => ({ config: globalThis.CoreEngine.normalize(config) });
  let now = await rig.ok("account.again", { bookingId: visit.id }, rosa, later(shop));
  assert.deepEqual(now.lines[0].options, ["beard"]);
  assert.deepEqual(now.dropped, [{ id: "wash", name: "Wash" }]);
  assert.equal(now.message, "Wash is not offered any more, so we left it out.");
  assert.equal(now.resourceId, null);
  const less = barber();
  less.services[0].hidden = true;
  now = await rig.ok("account.again", { bookingId: visit.id }, rosa, later(less));
  assert.deepEqual([now.lines, now.dropped, now.lastCents], [[], [{ id: "cut", name: "Haircut" }], 5500]);
  assert.match(now.message, /None of that/);
  await rig.check();
});

test("again: an order with its choices, less what left the menu", async () => {
  const rig = await startRig(restaurant(), { at: "2027-01-05 12:30" });
  await rig.store.insert("stock", { id: "rolls", left: 6 });
  const made = await rig.ok("order.start", { lines: [{ id: "taco", qty: 3, options: ["green", "cheese"], note: "Extra lime" }, { id: "torta", qty: 1 }], client: ROSA, idem: rig.idem() });
  await rig.pay(made.payment);
  const order = (await rig.rows("orders"))[0];
  const rosa = await rig.asClient("rosa@example.com");
  let answer = await rig.ok("account.again", { orderId: order.id }, rosa);
  sameKeys(answer, "ok kind lines dropped lastCents message");
  assert.deepEqual(answer.lines.map((line) => [line.id, line.qty, line.options.slice().sort(), line.note]), [["taco", 3, ["cheese", "green"], "Extra lime"], ["torta", 1, [], undefined]]);
  assert.equal(answer.lastCents, order.quote.totalCents);
  const shop = restaurant();
  shop.items = shop.items.filter((item) => item.id !== "torta");
  answer = await rig.ok("account.again", { orderId: order.id }, rosa, { config: globalThis.CoreEngine.normalize(shop) });
  assert.deepEqual([answer.lines.length, answer.dropped], [1, [{ id: "torta", name: "Torta" }]]);
  assert.equal(answer.message, "Torta is not offered any more, so we left it out.");
  await rig.refused("account.again", { orderId: "od_aaaaaaaaaaaaaaaaaaaa" }, "not_found", rosa);
  await rig.check();
});
