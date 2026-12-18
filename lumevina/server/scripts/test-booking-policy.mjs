// Tests for the booking policy on the website's own booking (Nov 17):
//   - a booking can be moved online once
//   - cancelling inside 24 hours (or a Saturday visit) charges 50% of the service price, less a deposit already paid, to the card on file, by itself
//   - a card that can't be charged never undoes the cancellation; Evelyn can refund a fee; AUTO_LATE_FEE=off hands it back
//   - the visit pay link offers pay-over-time (Klarna / Afterpay / Affirm) only when a card is already on file; PAY_LATER=off hides it
//
// It runs the real server code (functions/_shared/bookings.ts and the book and studio-book handlers) under
// Node, with a fake database, a fake Stripe and a fake email service. Nothing real is touched.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-booking-policy.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const STUDIO = "test-studio-key-0123456789";   // only a stand-in: the tests never see a real key
const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com", STRIPE_SECRET_KEY: "sk_test_x", STUDIO_KEY: STUDIO, PREFS_SECRET: "test-prefs-secret-0123456789" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
const net = makeNet();
const quiet = console.error; console.error = () => {};     // the code logs Stripe declines; the tests check them directly

const B = await import("../functions/_shared/bookings.ts");
await import("../functions/book/index.ts");
await import("../functions/studio-book/index.ts");
await import("../functions/pay/index.ts");
const [bookHandler, studioHandler, payHandler] = handlers;

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};

// ── dates, in the studio's own zone ──
const LA = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const at = (ms) => { const p = Object.fromEntries(LA.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, start_min: Math.floor((+p.hour * 60 + +p.minute) / 30) * 30 }; };
const H = 3600e3;
const weekday = (date) => { const [y, m, d] = date.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const dayWhere = (from, to, ok) => { for (let d = from; d <= to; d++) { const s = at(Date.now() + d * 24 * H).date; if (ok(weekday(s))) return s; } throw new Error("no such day"); };
const slots = {
  late: () => at(Date.now() + 20 * H),                                              // tomorrow-ish: inside 24 hours
  past: () => at(Date.now() - 3 * H),
  inTime: () => ({ date: dayWhere(5, 12, (w) => w === 3), start_min: 780 }),         // a Wednesday, 5+ days out
  saturday: () => ({ date: dayWhere(4, 14, (w) => w === 6), start_min: 600 }),       // a Saturday, 4+ days out
  moveTo: () => ({ date: dayWhere(9, 20, (w) => w === 4), start_min: 840 }),         // a Thursday afternoon, 9+ days out
};

let seq = 0;
const booking = (slot, over = {}) => ({
  id: `b${++seq}`, manage_token: String(++seq).padStart(32, "a").replace(/[^0-9a-f]/g, "a"), status: "held",
  guest_email: "client@example.com", guest_name: "Sofia Ramirez", services: ["lumevina-custom-facial"], dur_min: 60,
  paid_cents: 0, deposit_cents: 0, total_cents: 20000, stripe_customer: "cus_1", payment_method: "pm_1", card_label: "Visa •••• 4242",
  membership_id: null, phone: null, sms_ok: false, reschedule_count: 0, google_event_id: null, first_bonus: false, ...slot, ...over,
});
const fresh = (b) => { const db = makeDb({ bookings: [b] }); globalThis.__db = db; net.stripe.length = 0; net.emails.length = 0; net.keys.clear(); net.mode = "ok"; delete env.AUTO_LATE_FEE; return db; };
const row = (db, id) => db.tables.bookings.find((r) => r.id === id);
const call = async (handler, body) => { const r = await handler(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": STUDIO }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
const alerts = (db) => (db.tables.studio_alerts ?? []).map((a) => `${a.title} | ${a.body}`);

console.log("\nThe move limit");
await test("a booking 5+ days out can be moved; the same booking after one move can't", async () => {
  const b = booking(slots.inTime());
  assert.equal(B.moveBlock(b), null);
  assert.equal(B.moveBlock({ ...b, reschedule_count: 1 }), "limit");
  assert.equal(B.movesLeft(b), 1);
  assert.equal(B.movesLeft({ ...b, reschedule_count: 1 }), 0);
  assert.equal(B.movesLeft({ ...b, reschedule_count: 3 }), 0);
});
await test("the other rules still come first: Saturday, inside 24 hours, not held", async () => {
  assert.equal(B.moveBlock(booking(slots.saturday())), "saturday");
  assert.equal(B.moveBlock(booking(slots.late())), "late");
  assert.equal(B.moveBlock(booking(slots.inTime(), { status: "cancelled" })), "status");
  assert.equal(B.moveBlock(booking(slots.saturday(), { reschedule_count: 1 })), "saturday");
});
await test("the first move goes through and is counted; the second is refused", async () => {
  const b = booking(slots.inTime()); const db = fresh(b); const to = slots.moveTo();
  const first = await call(bookHandler, { action: "reschedule", token: b.manage_token, date: to.date, start_min: to.start_min });
  assert.equal(first.status, 200, JSON.stringify(first.j));
  assert.equal(first.j.booking.moves_left, 0);
  assert.equal(row(db, b.id).reschedule_count, 1);
  assert.equal(row(db, b.id).date, to.date);
  const again = await call(bookHandler, { action: "reschedule", token: b.manage_token, date: slots.inTime().date, start_min: 900 });
  assert.equal(again.status, 409);
  assert.equal(again.j.reason, "limit");
  assert.equal(row(db, b.id).date, to.date, "the second move must not have happened");
  assert.equal(row(db, b.id).reschedule_count, 1);
});
await test("the confirmation after the move says it was the one move", async () => {
  const b = booking(slots.inTime()); fresh(b); const to = slots.moveTo();
  await call(bookHandler, { action: "reschedule", token: b.manage_token, date: to.date, start_min: to.start_min });
  const mail = net.emails.find((e) => e.subject.startsWith("Moved:"));
  assert.ok(mail, "a 'Moved' email went out");
  assert.match(mail.text, /one online move/);
});
await test("two taps at the same moment: one move, one refusal", async () => {
  const b = booking(slots.inTime()); const db = fresh(b); const to = slots.moveTo();
  const [x, y] = await Promise.all([
    call(bookHandler, { action: "reschedule", token: b.manage_token, date: to.date, start_min: to.start_min }),
    call(bookHandler, { action: "reschedule", token: b.manage_token, date: to.date, start_min: 900 }),
  ]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409], JSON.stringify([x.j, y.j]));
  assert.equal(row(db, b.id).reschedule_count, 1);
});
await test("a Saturday booking and a booking inside 24 hours are refused with their own reason", async () => {
  const s = booking(slots.saturday()); fresh(s);
  assert.equal((await call(bookHandler, { action: "reschedule", token: s.manage_token, ...slots.moveTo() })).j.reason, "saturday");
  const l = booking(slots.late()); fresh(l);
  assert.equal((await call(bookHandler, { action: "reschedule", token: l.manage_token, ...slots.moveTo() })).j.reason, "late");
});
await test("what the booking page is told: moves left, the cancellation / rescheduling fee", async () => {
  const b = booking(slots.inTime()); fresh(b);
  const v = (await call(bookHandler, { action: "get", token: b.manage_token })).j.booking;
  assert.equal(v.moves_left, 1); assert.equal(v.late_fee_cents, 10000)   // 50% of the $200 service, nothing paid yet; assert.equal(v.free_change, true);
});

console.log("\nThe cancellation / rescheduling fee");
await test("cancelling inside 24 hours charges 50% of the service, less the deposit ($50 of $100), to the card on file, by itself", async () => {
  const b = booking(slots.late(), { paid_cents: 5000 }); const db = fresh(b);
  const r = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.kind, "late");
  assert.deepEqual(r.j.fee, { ok: true, cents: 5000, card: "Visa •••• 4242" });
  assert.equal(net.stripe.length, 1);
  assert.equal(net.stripe[0].amount, 5000); assert.equal(net.stripe[0].off_session, "true");
  assert.equal(net.stripe[0].customer, "cus_1"); assert.equal(net.stripe[0].pm, "pm_1");
  const saved = row(db, b.id);
  assert.equal(saved.status, "cancelled"); assert.equal(saved.cancel_kind, "late");
  assert.equal(saved.fee_cents, 5000); assert.equal(saved.fee_kind, "late_cancel"); assert.equal(saved.fee_charge, "pi_1");
});
await test("the client's email says the fee was charged; Evelyn's alert says it was automatic", async () => {
  const b = booking(slots.late(), { paid_cents: 5000 }); const db = fresh(b);
  await call(bookHandler, { action: "cancel", token: b.manage_token });
  const mail = net.emails.find((e) => e.subject.includes("is cancelled"));
  assert.match(mail.text, /\$50 \(50% of the service, less your deposit\) was charged to Visa •••• 4242, as the booking policy says for a change less than 24 hours ahead/);
  assert.match(mail.text, /\$50 deposit is kept/);
  assert.match(alerts(db).join("\n"), /Late cancellation: Sofia Ramirez \|.*The \$50 late-cancellation charge \(50% of the service\) was charged to Visa •••• 4242 automatically/);
});
await test("a Saturday visit cancelled days ahead is charged too", async () => {
  const b = booking(slots.saturday()); const db = fresh(b);
  const r = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(r.j.kind, "late"); assert.equal(r.j.fee.ok, true);
  assert.equal(row(db, b.id).fee_cents, 10000);
});
await test("cancelling 24+ hours ahead (not a Saturday) is free: no charge, no fee", async () => {
  const b = booking(slots.inTime(), { paid_cents: 5000 }); const db = fresh(b);
  const r = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(r.j.kind, "in_time"); assert.equal(r.j.fee, null);
  assert.equal(net.stripe.length, 0, "nothing was charged");
  assert.equal(row(db, b.id).fee_cents, undefined);
});
await test("no card on file: it still cancels, nothing is charged, Evelyn is told to follow up", async () => {
  const b = booking(slots.late(), { stripe_customer: null, payment_method: null, card_label: null }); const db = fresh(b);
  const r = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(r.status, 200); assert.equal(r.j.booking.status, "cancelled");
  assert.deepEqual(r.j.fee, { ok: false, reason: "no_card" });
  assert.equal(net.stripe.length, 0);
  assert.match(alerts(db).join("\n"), /couldn't be charged \(no card on file\)/);
  assert.match(net.emails.find((e) => e.subject.includes("is cancelled")).text, /couldn't charge it to your card on file, so I'll be in touch/);
});
await test("a declined card: it still cancels, the booking records no fee, Evelyn is told", async () => {
  const b = booking(slots.late()); const db = fresh(b); net.mode = "decline";
  const r = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(r.status, 200); assert.equal(r.j.booking.status, "cancelled");
  assert.deepEqual(r.j.fee, { ok: false, reason: "insufficient_funds" });
  assert.equal(row(db, b.id).fee_cents, undefined);
  assert.match(alerts(db).join("\n"), /couldn't be charged \(insufficient_funds\): send a pay link/);
});
await test("AUTO_LATE_FEE=off hands the fee back to Evelyn's button", async () => {
  const b = booking(slots.late()); const db = fresh(b); env.AUTO_LATE_FEE = "off";
  const r = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(r.j.kind, "late"); assert.equal(r.j.fee, null);
  assert.equal(net.stripe.length, 0);
  assert.match(alerts(db).join("\n"), /You can charge the \$100 \(50% of the service\) from Appointments/);
  delete env.AUTO_LATE_FEE;
});
await test("Evelyn cancelling inside 24 hours never charges a fee", async () => {
  const b = booking(slots.late(), { paid_cents: 0 }); const db = fresh(b);
  const r = await B.cancelBooking(db, b, "evelyn", { refund: false });
  assert.equal(r.ok, true); assert.equal(r.kind, "evelyn"); assert.equal(r.fee, null);
  assert.equal(net.stripe.length, 0);
});
await test("once the appointment time has passed it can't be cancelled online (that's a no-show)", async () => {
  const b = booking(slots.past()); const db = fresh(b);
  const r = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(r.status, 409); assert.equal(r.j.reason, "past");
  assert.equal(row(db, b.id).status, "held"); assert.equal(net.stripe.length, 0);
});
await test("a booking already cancelled isn't cancelled or charged again", async () => {
  const b = booking(slots.late()); const db = fresh(b);
  await call(bookHandler, { action: "cancel", token: b.manage_token });
  const second = await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(second.status, 409); assert.equal(second.j.reason, "status");
  assert.equal(net.stripe.filter((s) => s.kind === "charge").length, 1);
});
await test("a repeat of the same automatic charge is the same Stripe payment (no double charge)", async () => {
  const b = booking(slots.late()); const db = fresh(b);
  const one = await B.chargeFee(db, b, "late_cancel", 10000, "auto");
  const two = await B.chargeFee(db, { ...b, fee_cents: null }, "late_cancel", 10000, "auto");   // a stale copy of the row
  assert.equal(one.ok && two.ok, true); assert.equal(one.charge, two.charge);
  assert.equal(net.stripe.filter((s) => s.kind === "charge").length, 1);
});
await test("a member's late cancellation: the fee goes to the card their membership bills; the facial is not handed back", async () => {
  const b = booking(slots.late(), { stripe_customer: null, payment_method: null, card_label: null, membership_id: "m1" });
  const db = makeDb({ bookings: [b], memberships: [{ id: "m1", credits: 0, email: "client@example.com", status: "active", plan: "glow", stripe_customer_id: "cus_m", payment_method: "pm_m", card_label: "Amex •••• 1005" }] });
  globalThis.__db = db; net.stripe.length = 0; net.emails.length = 0; net.keys.clear(); net.mode = "ok";
  const r = await B.cancelBooking(db, b, "client");
  assert.equal(r.kind, "late");
  assert.equal(r.fee.ok, true, JSON.stringify(r.fee));
  assert.equal(net.stripe[0].customer, "cus_m"); assert.equal(net.stripe[0].pm, "pm_m");
  assert.equal(r.fee.card, "Amex •••• 1005");
  assert.equal(db.tables.memberships[0].credits, 0, "a late cancellation doesn't give the facial back");
});
await test("a member's cancellation 24+ hours ahead hands the facial back and charges nothing", async () => {
  const b = booking(slots.inTime(), { membership_id: "m1" });
  const db = makeDb({ bookings: [b], memberships: [{ id: "m1", credits: 0, email: "client@example.com", status: "active", plan: "glow" }], membership_ledger: [] });
  globalThis.__db = db; net.stripe.length = 0; net.keys.clear();
  const r = await B.cancelBooking(db, b, "client");
  assert.equal(r.kind, "in_time"); assert.equal(r.fee, null);
  assert.equal(db.tables.memberships[0].credits, 1); assert.equal(net.stripe.length, 0);
});

console.log("\nEvelyn's side");
await test("she can still charge a no-show fee, and the cancellation / rescheduling fee when automatic charging is off", async () => {
  const b = booking(slots.late(), { status: "cancelled", cancel_kind: "late" }); const db = fresh(b); env.AUTO_LATE_FEE = "off";
  const r = await call(studioHandler, { action: "fee", id: b.id, kind: "late_cancel" });
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.cents, 10000);
  assert.equal(row(db, b.id).fee_cents, 10000); assert.ok(row(db, b.id).fee_charge);
  const dup = await call(studioHandler, { action: "fee", id: b.id, kind: "late_cancel" });
  assert.equal(dup.status, 409); assert.equal(dup.j.reason, "already");
  delete env.AUTO_LATE_FEE;
});
await test("she can refund an automatic fee: the money goes back, the booking is marked, it can't be charged again", async () => {
  const b = booking(slots.late()); const db = fresh(b);
  await call(bookHandler, { action: "cancel", token: b.manage_token });
  assert.equal(row(db, b.id).fee_cents, 10000);
  net.emails.length = 0;
  const w = await call(studioHandler, { action: "waive_fee", id: b.id });
  assert.equal(w.status, 200, JSON.stringify(w.j));
  assert.deepEqual(net.stripe.filter((s) => s.kind === "refund").map((s) => s.payment_intent), [row(db, b.id).fee_charge], "the refund is for the payment that was charged");
  assert.ok(row(db, b.id).fee_waived_at);
  assert.match(net.emails[0].text, /refunded the \$100 cancellation \/ rescheduling fee/);
  assert.equal((await call(studioHandler, { action: "waive_fee", id: b.id })).j.reason, "already", "no second refund");
  const again = await call(studioHandler, { action: "fee", id: b.id, kind: "late_cancel" });
  assert.equal(again.j.reason, "already", "a refunded fee is never charged again");
  assert.equal(net.stripe.filter((s) => s.kind === "charge").length, 1);
});
await test("refunding a booking that has no fee does nothing", async () => {
  const b = booking(slots.inTime()); fresh(b);
  const w = await call(studioHandler, { action: "waive_fee", id: b.id });
  assert.equal(w.status, 409); assert.equal(w.j.reason, "no_fee");
  assert.equal(net.stripe.length, 0);
});

console.log("\nPay over time");
const visitLink = async (b) => {
  const r0 = await call(studioHandler, { action: "checkout", id: b.id, method: "link" });
  /* Dec 9 2026: the link is the client's tip page (pay.html); Stripe's page is made when they tap Pay there */
  assert.ok(r0.j.tip_page && /\/pay\.html\?v=/.test(r0.j.url), "the link opens pay.html");
  const u = new URL(r0.j.url);
  const r = await call(payHandler, { action: "pay", v: u.searchParams.get("v"), k: u.searchParams.get("k") });
  const sent = net.stripe.find((x) => x.kind === "session"); return { r, sent: sent?.body ?? null }; };
await test("the visit link is cards only and saves the card, so the tip after goes on the same card", async () => {
  const b = booking(slots.inTime()); fresh(b);
  const { r, sent } = await visitLink(b);
  assert.equal(r.status, 200); assert.ok(r.j.url, "a link comes back");
  assert.equal(sent["payment_intent_data[setup_future_usage]"], "off_session");
  assert.equal(sent["payment_method_types[0]"], "card");
  assert.equal(sent["payment_intent_data[metadata][booking_id]"], b.id);
  assert.match(sent.success_url, /\/pay\.html\?v=.*&paid=1$/, "Stripe sends them back to sign and tip");
});
await test("sign & tip after paying: a signature and a cash tip are kept with the visit; a second time is refused", async () => {
  const b = booking(slots.inTime(), { status: "completed", checkout: { method: "cash" } }); const db = fresh(b);
  const sig = "data:image/png;base64,iVBORw0KGgo=";
  const r = await call(studioHandler, { action: "tip", id: b.id, tip_cents: 3000, signature_png: sig, method: "cash" });
  assert.equal(r.status, 200); assert.equal(r.j.tip_cents, 3000);
  const saved = row(db, b.id);
  assert.equal(saved.tip_cents, 3000); assert.equal(saved.checkout.signature, sig); assert.ok(saved.checkout.signed_at);
  assert.equal((await call(studioHandler, { action: "tip", id: b.id, tip_cents: 500, method: "cash" })).j.reason, "already");
});
await test("a tip on the pay page waits until Stripe says the visit is paid", async () => {
  const b = booking(slots.inTime()); fresh(b);
  const r0 = await call(studioHandler, { action: "checkout", id: b.id, method: "link" });
  const u = new URL(r0.j.url);
  const t = await call(payHandler, { action: "tip", v: u.searchParams.get("v"), k: u.searchParams.get("k"), tip_cents: 2000 });
  assert.equal(t.status, 409); assert.equal(t.j.reason, "processing");
  assert.equal((await call(payHandler, { action: "get", v: u.searchParams.get("v"), k: "0".repeat(32) })).status, 404, "a wrong signature opens nothing");
});
await test("a link Evelyn set to expire: open until then, refused after, and its date can't be edited", async () => {
  const b = booking(slots.inTime()); fresh(b);
  const r0 = await call(studioHandler, { action: "checkout", id: b.id, method: "link", expires_days: 3 });
  const u = new URL(r0.j.url), v = u.searchParams.get("v"), k = u.searchParams.get("k"), x = Number(u.searchParams.get("x"));
  assert.ok(Math.abs(x - (Date.now() / 1000 + 3 * 86400)) < 60, "x is three days out");
  assert.equal((await call(payHandler, { action: "get", v, k, x })).status, 200, "open before it expires");
  assert.equal((await call(payHandler, { action: "get", v, k, x: x + 86400 })).status, 404, "a later date on the link opens nothing");
  assert.equal((await call(payHandler, { action: "get", v, k })).status, 404, "dropping the date opens nothing");
  const P = await import("../functions/_shared/paylink.ts");
  const old = new URL(await P.payUrl("v", b.id, "https://example.com", Math.floor(Date.now() / 1000) - 60));
  const e = await call(payHandler, { action: "pay", v, k: old.searchParams.get("k"), x: old.searchParams.get("x") });
  assert.equal(e.status, 410); assert.equal(e.j.reason, "expired");
  const n = await call(studioHandler, { action: "checkout", id: b.id, method: "link" });
  assert.ok(!new URL(n.j.url).searchParams.get("x"), "No expiry: no date on the link");
});
await test("PAY_LATER=off: the visit link is cards only and saves the card, as before", async () => {
  const b = booking(slots.inTime()); fresh(b); env.PAY_LATER = "off";
  try {
    const { r, sent } = await visitLink(b);
    assert.equal(r.status, 200);
    assert.equal(sent["payment_intent_data[setup_future_usage]"], "off_session");
    assert.equal(sent["payment_method_types[0]"], "card");
  } finally { delete env.PAY_LATER; }
});
await test("the on/off switch: on unless it says off, in any case", async () => {
  const P = await import("../functions/_shared/paylater.ts");
  assert.equal(P.payLaterOn(), true); assert.deepEqual(P.cardOnly(), {});
  for (const v of ["off", "OFF", " Off "]) { env.PAY_LATER = v; assert.equal(P.payLaterOn(), false, v); assert.deepEqual(P.cardOnly(), { payment_method_types: ["card"] }); }
  for (const v of ["on", "", "yes"]) { env.PAY_LATER = v; assert.equal(P.payLaterOn(), true, v); }
  delete env.PAY_LATER;
});
await test("the website's booking deposit stays card-only: it always saves the card for the fee", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../functions/book/index.ts", import.meta.url), "utf8");
  assert.match(src, /mode: "payment"[\s\S]*?setup_future_usage: "off_session"/, "the deposit still saves the card");
  assert.doesNotMatch(src, /import[^\n]*paylater/, "and does not offer pay-over-time");
});

console.log("\n12 hours' notice to book online (Dec 2026)");
await test("the rule is 12 hours", async () => { assert.equal(B.BOOK_LEAD_HOURS, 12); });
await test("a move to a time 6 hours away is refused as too soon; 13 hours away passes that check", async () => {
  const b = booking(slots.inTime()); fresh(b);
  const soon = await call(bookHandler, { action: "reschedule", token: b.manage_token, ...at(Date.now() + 6 * H) });
  assert.equal(soon.j.reason, "time", JSON.stringify(soon.j));
  const later = await call(bookHandler, { action: "reschedule", token: b.manage_token, ...at(Date.now() + 13 * H) });
  assert.notEqual(later.j.reason, "time", JSON.stringify(later.j));
});
await test("a new booking 6 hours away is refused as too soon", async () => {
  fresh(booking(slots.inTime()));
  const r = await call(bookHandler, { action: "create", services: ["lumevina-custom-facial"], name: "Sofia Ramirez",
    email: "new@example.com", consent: { signature: "Sofia Ramirez", policies: true }, ...at(Date.now() + 6 * H) });
  assert.equal(r.j.reason, "time", JSON.stringify(r.j));
});

console.log("\nHoliday promos (Dec 2026)");
const PR = await import("../functions/_shared/promos.ts");
const V = await import("../functions/_shared/visits.ts");
const O = await import("../functions/_shared/orders.ts");
const laNoon = (day) => Date.parse(day + "T12:00:00-08:00");
await test("Give $25, get $25 through Jan 31 2027 (LA), then $15 and 300 points again", async () => {
  assert.equal(PR.referralOffCents(laNoon("2026-12-16")), 2500);
  assert.equal(PR.referralBonusPoints(laNoon("2026-12-16")), 500);
  assert.equal(PR.referralOffCents(Date.parse("2027-01-31T23:30:00-08:00")), 2500);    // the last evening still counts
  assert.equal(PR.referralOffCents(Date.parse("2027-02-01T00:30:00-08:00")), 1500);    // the next morning in LA doesn't
  assert.equal(PR.referralBonusPoints(laNoon("2027-02-01")), 300);
  assert.equal(PR.referralOffCents("2027-02-01T07:59:00Z"), 2500);                    // still Jan 31 in Los Angeles
});
await test("a visit takes off what its booking promised: $25 booked in January stays $25 in February", async () => {
  const db = makeDb({ bookings: [] }); globalThis.__db = db;
  const base = { guest_email: "friend@example.com", services: ["lumevina-custom-facial"], referral_code: "GLOW-AB12", membership_id: null, flash: false };
  const line = (q) => q.lines.find((l) => /friend's code/.test(l.label));
  const promised = await V.quoteVisit(db, { ...base, reward: "referral", reward_cents: 2500, created_at: "2027-01-20T18:00:00Z" }, {});
  assert.equal(line(promised).cents, -2500);
  const older = await V.quoteVisit(db, { ...base, reward: null, reward_cents: 0, created_at: "2026-11-20T18:00:00Z" }, {});
  assert.equal(line(older).cents, -2500, "an older booking without the amount stored: decided by its booking date (Nov 20 is inside the holiday window)");
  const later = await V.quoteVisit(db, { ...base, reward: null, reward_cents: 0, created_at: "2027-02-10T18:00:00Z" }, {});
  assert.equal(line(later).cents, -1500);
});
await test("gift bonus: $25 for $200+ in certificates by Dec 31 (LA); nothing for $150, nothing after", async () => {
  assert.equal(PR.giftBonusCents(20000, laNoon("2026-12-16")), 2500);
  assert.equal(PR.giftBonusCents(15000, laNoon("2026-12-16")), 0);
  assert.equal(PR.giftBonusCents(40000, Date.parse("2026-12-31T23:30:00-08:00")), 2500);
  assert.equal(PR.giftBonusCents(40000, laNoon("2027-01-01")), 0);
});
const giftOrder = (over = {}) => ({
  id: "o1", status: "pending", email: "buyer@example.com", name: "Maya Lopez", items: [], source: "web", delivery: "email",
  gifts: [{ amount_cents: 20000, recipient_name: "Ana", recipient_email: "ana@example.com", to_buyer: false, message: null, send_date: null }],
  subtotal_cents: 20000, shipping_cents: 0, tax_cents: 0, created_at: new Date().toISOString(), ...over,
});
const session = { metadata: { order_id: "o1" }, payment_intent: "pi_gift1", amount_total: 20000, total_details: {}, customer_details: { name: "Maya Lopez", email: "buyer@example.com" } };
const giftDb = (order) => { const db = makeDb({ orders: [order], gift_cards: [], contacts: [], rewards_ledger: [] }); globalThis.__db = db; net.emails.length = 0; return db; };
const onIfOpen = (n) => PR.laDay() <= PR.GIFT_BONUS_UNTIL ? n : 0;   // the bonus runs through Dec 31 2026; after that, none
await test("a $200 gift order online issues one bonus certificate to the buyer (once, even if the webhook comes twice)", async () => {
  const db = giftDb(giftOrder());
  await O.fulfillOrder(db, session);
  await O.fulfillOrder(db, session);                                   // a retried webhook: the order is already claimed
  const bonus = db.tables.gift_cards.filter((c) => c.label === PR.GIFT_BONUS_LABEL);
  assert.equal(bonus.length, onIfOpen(1));
  if (bonus.length) {
    assert.equal(bonus[0].amount_cents, 2500);
    assert.equal(bonus[0].buyer_email, "buyer@example.com");
    assert.equal(bonus[0].deliver_to_buyer, true);
    assert.equal(db.tables.gift_cards.length, 2, "the gift itself and the bonus");
  }
});
await test("no bonus for a $150 order, an order made after Dec 31, or a studio sale", async () => {
  for (const o of [giftOrder({ gifts: [{ amount_cents: 15000, recipient_name: "Ana", recipient_email: "ana@example.com", to_buyer: false }], subtotal_cents: 15000 }),
                   giftOrder({ created_at: "2027-01-01T20:00:00Z" }),
                   giftOrder({ source: "studio" })]) {
    const db = giftDb(o);
    await O.fulfillOrder(db, session);
    assert.equal(db.tables.gift_cards.filter((c) => c.label === PR.GIFT_BONUS_LABEL).length, 0, JSON.stringify({ src: o.source, at: o.created_at, g: o.gifts[0].amount_cents }));
  }
});
await test("a bonus already on this payment is never issued again", async () => {
  const db = giftDb(giftOrder());
  db.tables.gift_cards.push({ code: "LUM-AAAA-BBBB", label: PR.GIFT_BONUS_LABEL, stripe_payment_intent: "pi_gift1", amount_cents: 2500, balance_cents: 2500 });
  await O.fulfillOrder(db, session);
  assert.equal(db.tables.gift_cards.filter((c) => c.label === PR.GIFT_BONUS_LABEL).length, 1);
});

console.log("\nHSA/FSA (Dec 2026)");
const HS = await import("../functions/_shared/hsa.ts");
await test("the server's HSA/FSA list is exactly the catalog's (js/catalog.js, hsa)", async () => {
  const saved = globalThis.window; globalThis.window = {};
  const src = (await import("node:fs")).readFileSync(new URL("../../js/catalog.js", import.meta.url), "utf8");
  new Function(src)();
  const CATX = globalThis.window.LUMEVINA_CATALOG; globalThis.window = saved;
  const flagged = CATX.products.filter((p) => p.hsa).map((p) => p.id).sort();
  assert.deepEqual(flagged, [...HS.HSA_IDS].sort());
  assert.deepEqual([...CATX.hsa].sort(), [...HS.HSA_IDS].sort());
  assert.equal(flagged.length, 8);
  assert.ok(CATX.products.every((p) => !p.hsa || p.kind !== "consult"), "a service never carries the badge");
});
await test("the eligible subtotal counts only those lines, at what was paid, times the quantity", async () => {
  const r = HS.hsaItems([
    { id: "fr-daily-spf-30", name: "Daily SPF 30 Plus", qty: 2, price_cents: 3600 },
    { id: "fr-sulfur-spot-treatment", name: "Sulfur Spot Treatment", qty: 1, price_cents: 3150 },   // a member's price
    { id: "fr-11pct-mandelic-serum", name: "11% L-Mandelic Serum", qty: 1, price_cents: 4600 },
    { id: "lumevina-custom-facial", name: "Lumevina Custom Facial", qty: 1, price_cents: 20000, kind: "service" },
  ]);
  assert.equal(r.cents, 3600 * 2 + 3150);
  assert.deepEqual(r.lines.map((l) => l.id), ["fr-daily-spf-30", "fr-sulfur-spot-treatment"]);
  assert.equal(HS.isHsa("retail-fr-daily-spf-30"), true);
  assert.equal(HS.isHsa("fr-11pct-mandelic-serum"), false);
});
const shelfOrder = (items) => ({ id: "o1", status: "pending", email: "buyer@example.com", name: "Maya Lopez", items, gifts: [], source: "web",
  delivery: "pickup", subtotal_cents: items.reduce((t, i) => t + i.price_cents * i.qty, 0), shipping_cents: 0, tax_cents: 0, created_at: new Date().toISOString() });
const shelfSession = { metadata: { order_id: "o1" }, payment_intent: "pi_shelf1", amount_total: 0, total_details: {}, customer_details: { name: "Maya Lopez", email: "buyer@example.com" } };
const receipt = () => net.emails.find((e) => /order|receipt/i.test(e.subject));
await test("the receipt marks the eligible lines and totals them, with the plan-decides note", async () => {
  const db = makeDb({ orders: [shelfOrder([
    { id: "fr-daily-spf-30", name: "Daily SPF 30 Plus", qty: 2, price_cents: 3600 },
    { id: "fr-11pct-mandelic-serum", name: "11% L-Mandelic Serum", qty: 1, price_cents: 4600 },
  ])], gift_cards: [], contacts: [], rewards_ledger: [], shipments: [] });
  globalThis.__db = db; net.emails.length = 0;
  await O.fulfillOrder(db, shelfSession);
  const r = receipt();
  assert.ok(r, "a receipt was sent");
  assert.match(r.text, /Daily SPF 30 Plus × 2 · HSA\/FSA eligible\*/);
  assert.doesNotMatch(r.text, /Mandelic Serum × 1 · HSA/);
  assert.match(r.text, /HSA\/FSA eligible items\*: \$72(\.00)?/);
  assert.match(r.text, /Submit this receipt to your HSA\/FSA plan\. Eligibility is decided by your plan\./);
});
await test("no HSA/FSA block on a receipt without eligible items", async () => {
  const db = makeDb({ orders: [shelfOrder([{ id: "fr-11pct-mandelic-serum", name: "11% L-Mandelic Serum", qty: 1, price_cents: 4600 }])],
    gift_cards: [], contacts: [], rewards_ledger: [], shipments: [] });
  globalThis.__db = db; net.emails.length = 0;
  await O.fulfillOrder(db, shelfSession);
  assert.ok(receipt());
  assert.doesNotMatch(receipt().text, /HSA/);
});

console.log("\nLong blocks (Dec 18 2026): any dates and times, or no end date");
const HRS = await import("../functions/_shared/hours.ts");
await test("a long block is kept; a malformed one, or one that ends before it starts, is dropped", async () => {
  const h = HRS.cleanHours({ spans: [{ id: "a1", from: "2026-12-18T15:20", to: "2029-05-30T15:50" }, { id: "b2", from: "2026-12-20T09:00", to: null },
    { id: "bad", from: "tomorrow", to: null }, { id: "back", from: "2026-12-20T09:00", to: "2026-12-19T09:00" }] });
  assert.deepEqual(h.spans.map((s) => s.id), ["a1", "b2"]);
});
await test("no end date: every time from the start on is refused, any date, any hour", async () => {
  const h = HRS.cleanHours({ spans: [{ id: "x", from: "2026-12-18T15:20", to: null }] });
  assert.equal(HRS.fitsHours(h, "2026-12-16", 780, 60), true);          // a Wednesday before it starts
  assert.equal(HRS.fitsHours(h, "2026-12-23", 780, 60), false);         // a Wednesday after
  assert.equal(HRS.fitsHours(h, "2031-06-04", 780, 60), false);         // years later
});
await test("a stretch with an end: the first day from its time, the last day to its time, days between all day, then open again", async () => {
  const h = HRS.cleanHours({ spans: [{ id: "x", from: "2026-12-16T15:00", to: "2026-12-24T13:00" }] });
  assert.equal(HRS.fitsHours(h, "2026-12-16", 660, 60), true);          // Wed morning, before 3:00 PM
  assert.equal(HRS.fitsHours(h, "2026-12-16", 900, 60), false);         // Wed 3:00 PM on
  assert.equal(HRS.fitsHours(h, "2026-12-23", 720, 60), false);         // a whole day in between
  assert.equal(HRS.fitsHours(h, "2026-12-24", 720, 60), false);         // last day, before 1:00 PM
  assert.equal(HRS.fitsHours(h, "2026-12-24", 840, 60), true);          // last day, after it ends
  assert.equal(HRS.fitsHours(h, "2026-12-30", 720, 60), true);          // open again
});
await test("the website and the booking function use the same long blocks", async () => {
  fresh(booking(slots.inTime()));
  globalThis.__db.tables.site_settings = [{ key: "hours", value: { spans: [{ id: "x", from: "2000-01-01T00:00", to: null }] } }];
  const r = await call(bookHandler, { action: "create", services: ["lumevina-custom-facial"], name: "Sofia Ramirez", email: "new@example.com",
    consent: { signature: "Sofia Ramirez", policies: true }, ...slots.inTime() });
  assert.equal(r.j.reason, "hours", JSON.stringify(r.j));
});

console.error = quiet;
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
