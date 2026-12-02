// Test for Last-Minute Openings on the server (Dec 2 2026):
//   - an opening may be on any five minutes (1:15 PM), a booking may start there only with the opening it belongs to
//   - a flash price is for the opening's own treatment (an add-on in the same visit stays at its price), and is never
//     bigger than the treatment's regular price
//   - who it's for: new or returning clients (visits on the website, or visits carried over from GlossGenius), both
//   - an opening that can't be used (taken, taken down, for the other kind of client) refuses the booking with its own reason,
//     never booking at the regular price after the page showed the flash price
//   - an existing appointment can't be moved onto an opening, for the opening's whole length; a returning client who books an
//     opening keeps every appointment they already have
//   - the booking won't be held without the box ticked above the confirm button (consent.policies)
//
// It runs the real server code (functions/_shared/openings.ts, bookings.ts and the book handler) under Node, with a fake
// database, a fake Stripe and a fake email service. Nothing real is touched.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-openings.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com", STRIPE_SECRET_KEY: "sk_test_x" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
const net = makeNet();
console.error = () => {};

const O = await import("../functions/_shared/openings.ts");
const B = await import("../functions/_shared/bookings.ts");
await import("../functions/book/index.ts");
const [bookHandler] = handlers;

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};

// ── dates, in the studio's own zone ──
const LA = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
const dayOf = (ms) => { const p = Object.fromEntries(LA.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const weekday = (date) => { const [y, m, d] = date.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const dayWhere = (from, to, ok, not = []) => { for (let d = from; d <= to; d++) { const s = dayOf(Date.now() + d * 864e5); if (ok(weekday(s)) && !not.includes(s)) return s; } throw new Error("no such day"); };
const THU = dayWhere(5, 12, (w) => w === 4);                 // a Thursday, 5+ days out (her hours there: 11 AM to 7 PM)
const WED = dayWhere(5, 12, (w) => w === 3);
const SLOT = 13 * 60 + 15;                                    // 1:15 PM

const offer = (over = {}) => ({ id: "o1", dayKey: THU, slot: SLOT, services: ["lumevina-custom-facial"], audience: "all", incentive: { type: "price", value: 185, label: "" }, ...over });
const world = (offers, seed = {}) => makeDb({ site_settings: [{ key: "openings", value: { on: true, banner: false, offers } }], ...seed });
const row = (db, t, f) => db.tables[t].find(f);
const create = async (db, body) => {
  globalThis.__db = db; net.stripe.length = 0; net.emails.length = 0; net.keys.clear(); net.mode = "ok";
  const r = await bookHandler(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({
    action: "create", name: "Test Person", email: "returning@example.com", services: ["lumevina-custom-facial"], date: THU, start_min: SLOT, offer: "o1",
    consent: { signature: "Test Person", policies: true }, returnUrl: "https://example.com/", ...body }) }));
  return { status: r.status, j: await r.json().catch(() => ({})) };
};
const RETURNING = { contacts: [{ email: "returning@example.com", visits: 4 }] };

console.log("\nWhat she can save");
await test("an opening may be on any five minutes: 1:15 PM stays, 1:17 PM and a time off the clock don't", () => {
  const c = O.cleanOpenings({ offers: [offer(), offer({ id: "o2", slot: 797 }), offer({ id: "o3", slot: 1440 }), offer({ id: "o4", slot: 600 }), offer({ id: "o5", slot: 1435 })] });
  assert.deepEqual(c.offers.map((o) => o.slot), [795, 600, 1435]);
});
await test("the flash price is a kind of incentive of its own, and an unknown kind is just the time", () => {
  const c = O.cleanOpenings({ offers: [offer(), offer({ id: "o2", incentive: { type: "bogus", value: 5 } })] });
  assert.deepEqual(c.offers.map((o) => o.incentive.type), ["price", "none"]);
  assert.equal(O.offerLabel(offer()), "flash price $185");
});

console.log("\nWhat the flash price takes off");
await test("a flash price is the treatment's price, not the visit's: $200 → $185 is $15 off, even with an add-on in the visit", () => {
  assert.equal(O.offerCents(offer(), 20000, 20000), 1500);
  assert.equal(O.offerCents(offer(), 21000, 20000), 1500, "an add-on stays at its regular price");
});
await test("a flash price that isn't lower takes nothing off, and never more than the visit", () => {
  assert.equal(O.offerCents(offer({ incentive: { type: "price", value: 200, label: "" } }), 20000, 20000), 0);
  assert.equal(O.offerCents(offer({ incentive: { type: "price", value: 250, label: "" } }), 20000, 20000), 0);
  assert.equal(O.offerCents(offer({ incentive: { type: "price", value: 1, label: "" } }), 20000, 20000), 19900);
});
await test("a percent or dollar offer is off the visit, as before; an add-on or just the time takes nothing", () => {
  assert.equal(O.offerCents(offer({ incentive: { type: "percent", value: 10, label: "" } }), 21000, 20000), 2100);
  assert.equal(O.offerCents(offer({ incentive: { type: "dollar", value: 20, label: "" } }), 21000, 20000), 2000);
  assert.equal(O.offerCents(offer({ incentive: { type: "addon", value: 0, label: "A mask" } }), 21000, 20000), 0);
  assert.equal(O.offerCents(offer({ incentive: { type: "none", value: 0, label: "" } }), 21000, 20000), 0);
});

console.log("\nWho it's for");
await test("a client with a visit on the website, or with visits carried over from GlossGenius, is returning; a stranger isn't", async () => {
  const db = makeDb({ bookings: [{ id: "b1", guest_email: "web@example.com", status: "held" }], contacts: [{ email: "gg@example.com", visits: 6 }, { email: "new@example.com", visits: 0 }] });
  assert.equal(await O.isReturning(db, "web@example.com"), true);
  assert.equal(await O.isReturning(db, "gg@example.com"), true);
  assert.equal(await O.isReturning(db, "new@example.com"), false);
  assert.equal(await O.isReturning(db, "nobody@example.com"), false);
  const cancelled = makeDb({ bookings: [{ id: "b2", guest_email: "c@example.com", status: "cancelled" }] });
  assert.equal(await O.isReturning(cancelled, "c@example.com"), false, "a cancelled booking isn't a visit");
});
await test("a returning-only opening is for a returning client; a new-only one is for someone who hasn't been", async () => {
  const ret = world([offer({ audience: "returning" })], RETURNING);
  assert.equal((await O.checkOffer(ret, "o1", THU, SLOT, ["lumevina-custom-facial"], "returning@example.com")).ok, true);
  assert.equal((await O.checkOffer(ret, "o1", THU, SLOT, ["lumevina-custom-facial"], "stranger@example.com")).reason, "offer_for_returning");
  const nw = world([offer({ audience: "new" })], RETURNING);
  assert.equal((await O.checkOffer(nw, "o1", THU, SLOT, ["lumevina-custom-facial"], "returning@example.com")).reason, "offer_for_new");
  assert.equal((await O.checkOffer(nw, "o1", THU, SLOT, ["lumevina-custom-facial"], "stranger@example.com")).ok, true);
  const both = world([offer()], RETURNING);
  assert.equal((await O.checkOffer(both, "o1", THU, SLOT, ["lumevina-custom-facial"], "stranger@example.com")).ok, true);
  assert.equal((await O.checkOffer(both, "o1", THU, SLOT, ["lumevina-custom-facial"], "returning@example.com")).ok, true);
});
await test("each way it can't be used has its own reason: taken down, another time, another treatment, already booked, switched off", async () => {
  const db = world([offer()], { bookings: [] });
  assert.equal((await O.checkOffer(db, "nope", THU, SLOT, ["lumevina-custom-facial"], "a@example.com")).reason, "offer_gone");
  assert.equal((await O.checkOffer(db, "o1", THU, SLOT + 30, ["lumevina-custom-facial"], "a@example.com")).reason, "offer_gone");
  assert.equal((await O.checkOffer(db, "o1", WED, SLOT, ["lumevina-custom-facial"], "a@example.com")).reason, "offer_gone");
  assert.equal((await O.checkOffer(db, "o1", THU, SLOT, ["glow-premium-facial"], "a@example.com")).reason, "offer_service");
  const taken = world([offer()], { bookings: [{ id: "b9", offer_id: "o1", status: "held", guest_email: "z@example.com" }] });
  assert.equal((await O.checkOffer(taken, "o1", THU, SLOT, ["lumevina-custom-facial"], "a@example.com")).reason, "offer_taken");
  const off = makeDb({ site_settings: [{ key: "openings", value: { on: false, offers: [offer()] } }] });
  assert.equal((await O.checkOffer(off, "o1", THU, SLOT, ["lumevina-custom-facial"], "a@example.com")).reason, "offer_gone");
});

console.log("\nWhat a booking costs");
await test("the Custom Facial at the flash price is $185, with the $50 deposit (the treatment's own)", async () => {
  const p = await B.priceVisit(world([offer()]), { services: ["lumevina-custom-facial"], date: THU, start: SLOT, email: "a@example.com", signedIn: false, offer: "o1" });
  assert.equal(p.ok, true);
  assert.equal(p.list_cents, 20000); assert.equal(p.total_cents, 18500); assert.equal(p.deposit_cents, 5000);
  assert.deepEqual(p.offer, { id: "o1", label: "flash price $185", cents: 1500 });
  assert.equal(p.flash, true);
});
await test("an add-on in the same visit stays at its regular price", async () => {
  const p = await B.priceVisit(world([offer()]), { services: ["lumevina-custom-facial", "upper-lip-wax"], date: THU, start: SLOT, email: "a@example.com", signedIn: false, offer: "o1" });
  assert.equal(p.list_cents, 21000); assert.equal(p.total_cents, 19500); assert.equal(p.offer.cents, 1500);
});
await test("an opening that can't be used refuses the booking with its reason, instead of charging the regular price", async () => {
  const p = await B.priceVisit(world([offer({ audience: "returning" })]), { services: ["lumevina-custom-facial"], date: THU, start: SLOT, email: "stranger@example.com", signedIn: false, offer: "o1" });
  assert.deepEqual(p, { ok: false, reason: "offer_for_returning" });
});
await test("with no opening named, nothing changes: the regular price", async () => {
  const p = await B.priceVisit(world([offer()]), { services: ["lumevina-custom-facial"], date: THU, start: 780, email: "a@example.com", signedIn: false });
  assert.equal(p.total_cents, 20000); assert.equal(p.offer, null);
});

console.log("\nBooking the exact time");
await test("an exact time with its opening is held at 1:15 PM, at $185, and the booking keeps the opening's id", async () => {
  const db = world([offer({ audience: "returning" })], RETURNING);
  const r = await create(db, {});
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const b = row(db, "bookings", (x) => x.offer_id === "o1");
  assert.ok(b, "a booking was held");
  assert.equal(b.start_min, 795); assert.equal(b.dur_min, 60);
  assert.equal(b.total_cents, 18500); assert.equal(b.offer_cents, 1500); assert.equal(b.offer_label, "flash price $185");
  assert.equal(b.consent.policiesAck, true, "the tick is kept on the booking");
  assert.ok(r.j.url, "Stripe's page for the $50 deposit");
});
await test("the same time without its opening is refused: the half hour is the grid", async () => {
  const db = world([offer()], RETURNING);
  const r = await create(db, { offer: "" });
  assert.equal(r.status, 400); assert.equal(r.j.reason, "time");
  assert.equal(db.tables.bookings?.length ?? 0, 0);
});
await test("a time that isn't on the five minutes is refused, with or without an opening", async () => {
  const db = world([offer({ slot: 805 })], RETURNING);
  assert.equal((await create(db, { start_min: 797 })).j.reason, "time");
  assert.equal((await create(db, { start_min: 797, offer: "" })).j.reason, "time");
});
await test("the half hour still books as before", async () => {
  const db = world([], RETURNING);
  const r = await create(db, { offer: "", start_min: 780 });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(row(db, "bookings", () => true).start_min, 780);
});
await test("an opening's time with another opening's id, or on another day, is refused with a reason", async () => {
  const db = world([offer(), offer({ id: "o2", slot: SLOT + 60 })], RETURNING);
  assert.equal((await create(db, { offer: "o2" })).j.reason, "offer_gone");
  assert.equal((await create(db, { date: WED })).j.reason, "offer_gone");
});
await test("a new client can't take a returning-only opening, and is told so", async () => {
  const db = world([offer({ audience: "returning" })], {});
  const r = await create(db, { email: "stranger@example.com" });
  assert.equal(r.status, 400); assert.equal(r.j.reason, "offer_for_returning");
  assert.equal(db.tables.bookings?.length ?? 0, 0, "nothing was held");
});
await test("the second person to tap an opening is told it was just booked", async () => {
  const db = world([offer()], RETURNING);
  assert.equal((await create(db, {})).status, 200);
  row(db, "bookings", (x) => x.offer_id === "o1").status = "pending";   // what the database sets on a new booking (the fake one has no defaults)
  const r = await create(db, { email: "other@example.com" });
  assert.equal(r.status, 400); assert.equal(r.j.reason, "offer_taken");
});
await test("a returning client who books an opening keeps every appointment they already have", async () => {
  const mine = { id: "keep1", guest_email: "returning@example.com", status: "held", date: WED, start_min: 660, dur_min: 60, services: ["lumevina-custom-facial"], reschedule_count: 0 };
  const db = world([offer({ audience: "returning" })], { ...RETURNING, bookings: [mine] });
  const before = JSON.stringify(mine);
  assert.equal((await create(db, {})).status, 200);
  assert.equal(db.tables.bookings.length, 2);
  assert.equal(JSON.stringify(row(db, "bookings", (x) => x.id === "keep1")), before, "the existing appointment is untouched");
});
await test("without the box ticked above the confirm button the time isn't held", async () => {
  const db = world([offer()], RETURNING);
  const r = await create(db, { consent: { signature: "Test Person" } });
  assert.equal(r.status, 400); assert.equal(r.j.reason, "policies");
  assert.equal(db.tables.bookings?.length ?? 0, 0);
});

console.log("\nMoving an appointment");
await test("an appointment can't be moved onto an opening, or into the stretch it would take", async () => {
  const d = world([offer()], {});
  assert.equal(await O.onOpening(d, THU, SLOT, 60), true, "its own time");
  assert.equal(await O.onOpening(d, THU, 780, 60), true, "1:00 PM runs into it");
  assert.equal(await O.onOpening(d, THU, 720, 60), true, "12:00 PM's cleaning runs into it");
  assert.equal(await O.onOpening(d, THU, 840, 60), true, "2:00 PM is inside the hour it takes");
  assert.equal(await O.onOpening(d, THU, 870, 60), true, "2:30 PM is in its cleaning");
});
await test("but a time clear of it, another day, and an opening already booked, are free to move to", async () => {
  const d = world([offer()], {});
  assert.equal(await O.onOpening(d, THU, 660, 60), false, "11:00 AM ends and cleans before 1:15");
  assert.equal(await O.onOpening(d, THU, 900, 60), false, "3:00 PM starts after its cleaning");
  assert.equal(await O.onOpening(d, WED, SLOT, 60), false, "another day");
  const booked = world([offer()], { bookings: [{ id: "b1", offer_id: "o1", status: "held" }] });
  assert.equal(await O.onOpening(booked, THU, SLOT, 60), false, "its time is taken by that booking, not held for a move");
  const off = makeDb({ site_settings: [{ key: "openings", value: { on: false, offers: [offer()] } }] });
  assert.equal(await O.onOpening(off, THU, SLOT, 60), false, "switched off");
});
await test("a longer treatment holds the opening longer (Glow Premium: 90 minutes)", async () => {
  const d = world([offer({ services: ["glow-premium-facial"] })], {});
  assert.equal(await O.onOpening(d, THU, 870, 60), true, "2:30 PM is still inside a 90-minute opening (1:15 to 2:45)");
  assert.equal(await O.onOpening(d, THU, 930, 60), false, "3:30 PM is clear");
});
await test("the move itself stays on the half hour: an exact time is only for booking an opening", async () => {
  const mine = { id: "m1", manage_token: "a".repeat(32), guest_email: "returning@example.com", guest_name: "T", status: "held", date: WED, start_min: 660, dur_min: 60, services: ["lumevina-custom-facial"], reschedule_count: 0, paid_cents: 0 };
  const db = world([offer()], { ...RETURNING, bookings: [mine] });
  globalThis.__db = db;
  const move = async (start) => { const r = await bookHandler(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "reschedule", token: mine.manage_token, date: THU, start_min: start }) })); return { status: r.status, j: await r.json().catch(() => ({})) }; };
  assert.equal((await move(795)).j.reason, "time");
  assert.equal((await move(780)).j.reason, "opening", "and the half hour next to it runs into the opening");
});

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
