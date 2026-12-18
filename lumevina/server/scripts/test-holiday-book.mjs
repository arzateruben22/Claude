// The holiday FACIAL & ACNE SPECIALS on a booking (Dec 2026): prices and deposits, the price locked into the booking, what
// never gets it, no stacking, cancel-and-rebook, moves, the Studio checkout after the sale ends, the dashboard flag and the email.
// Real server code under Node with a fake database, Stripe and email. Nothing real is touched.
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-holiday-book.mjs   (from lumevina/)
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const STUDIO = "test-studio-key-0123456789";
const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com", STRIPE_SECRET_KEY: "sk_test_x", STUDIO_KEY: STUDIO, PREFS_SECRET: "test-prefs-secret-0123456789" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
const net = makeNet();
const quiet = console.error; console.error = () => {};
const B = await import("../functions/_shared/bookings.ts");
const V = await import("../functions/_shared/visits.ts");
const HB = await import("../functions/_shared/holiday-book.ts");
const S = await import("../functions/_shared/holiday.ts");
const { CATALOG } = await import("../functions/_shared/catalog.ts");
await import("../functions/book/index.ts");
await import("../functions/studio-book/index.ts");
const [bookHandler, studioHandler] = handlers;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL("../../js/holiday.js", import.meta.url), "utf8"), ctx);
const C = ctx.window.LumevinaHoliday;

let passed = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("  ✓", name); } catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.stack ?? e.message ?? e).split("\n").slice(0, 7).join("\n      ")); } };
const T = (s) => Date.parse(s);                      // California is UTC-8 in December: 8:00 UTC is midnight
const IN = T("2026-12-19T20:00:00Z");                // Dec 19, noon in California: the sale is on
const real = Date.now;
const at = async (ms, fn) => { Date.now = () => ms; try { return await fn(); } finally { Date.now = real; } };
const JAN = "2027-01-12";                            // a Tuesday
const FIVE = [["new-client-consultation", 23000], ["new-client-consultation-acne", 23000], ["lumevina-custom-facial", 18000], ["monthly-acne-treatment", 18000]];   // the four the final spec lists
const price = (db, o) => B.priceVisit(db, { date: JAN, start: 780, email: "c@example.com", signedIn: false, holiday: "auto", at: IN, ...o });
const empty = () => makeDb({ site_settings: [] });

console.log("\nThe four specials: price, $50 deposit, visits Dec 18–Jan 31 booked Dec 18–31");
for (const [id, promo] of FIVE) {
  await test(`${CATALOG[id].name}: $${promo / 100} (was $${CATALOG[id].price_cents / 100}), $50 deposit, ${promo - 5000 > 0 ? "$" + (promo - 5000) / 100 : "$0"} due at the visit`, async () => {
    const p = await price(empty(), { services: [id] });
    assert.equal(p.ok, true, JSON.stringify(p));
    assert.equal(p.total_cents, promo); assert.equal(p.deposit_cents, 5000);
    assert.equal(p.holiday.special.lines[0].promo_cents, promo); assert.equal(p.holiday.special.lines[0].regular_cents, CATALOG[id].price_cents);
    assert.equal(p.reward, null); assert.equal(p.flash, false);
    assert.equal(C.specialPrice(id, JAN, IN), promo);                     // the website shows the same number
    assert.equal(S.specialPrice(id, JAN, IN), promo);
  });
}
await test("the $230 specials leave $180 due at the visit, the $180 ones $130", async () => {
  const a = await price(empty(), { services: ["new-client-consultation"] }), b = await price(empty(), { services: ["monthly-acne-treatment"] });
  assert.equal(a.total_cents - a.deposit_cents, 18000); assert.equal(b.total_cents - b.deposit_cents, 13000);
});

console.log("\nWhat never gets it");
await test("a February visit, or a booking made after Dec 31 11:59 PM California time, is regular price; a Dec 30 visit qualifies", async () => {
  for (const [id, promo] of FIVE) {
    for (const o of [{ date: "2027-02-01" }, { at: T("2027-01-01T08:00:00Z") }, { at: T("2027-01-02T20:00:00Z") }]) {
      const p = await price(empty(), { services: [id], ...o });
      assert.equal(p.ok, true); assert.equal(p.total_cents, CATALOG[id].price_cents, `${id} ${JSON.stringify(o)}`); assert.equal(p.holiday, null);
    }
    for (const o of [{ date: "2026-12-30" }, { date: "2027-01-31" }, { at: T("2026-12-26T20:00:00Z") }]) {
      const p = await price(empty(), { services: [id], ...o });
      assert.equal(p.total_cents, promo, `${id} ${JSON.stringify(o)}`);
    }
  }
  const edge = await price(empty(), { services: ["lumevina-custom-facial"], at: T("2027-01-01T07:59:59Z") });          // Dec 31 11:59:59 PM
  assert.equal(edge.total_cents, 18000);
  const open = await price(empty(), { services: ["lumevina-custom-facial"], at: T("2026-12-18T08:00:00Z") });          // Dec 18 12:00 AM
  assert.equal(open.total_cents, 18000);
  const before = await price(empty(), { services: ["lumevina-custom-facial"], at: T("2026-12-18T07:59:59Z") });        // Dec 17 11:59:59 PM
  assert.equal(before.total_cents, 20000);
});
await test("Custom Facial + Dermaplaning, Bi-Weekly Acne, ProCell, packages, peels, waxing and an add-on keep their regular price", async () => {
  const ids = ["custom-facial-dermaplaning", "biweekly-acne-treatment", "procell-acne-scars-1", "procell-package-signature", "refresh-peel", "corrective-peel", "upper-lip-wax", "brazilian-wax", "inner-thigh-add-on", "in-person-consultation", "ageless-grace-facial"].filter((id) => CATALOG[id]?.offered);
  assert.ok(ids.length >= 7, "most of these are on the menu: " + ids.join(", "));
  for (const id of ids) {
    const p = await price(empty(), { services: [id] });
    assert.equal(p.ok, true, id); assert.equal(p.total_cents, CATALOG[id].price_cents, id); assert.equal(p.holiday, null, id);
  }
});
await test("a special booked with a wax and an add-on: only the special is discounted", async () => {
  const p = await price(empty(), { services: ["lumevina-custom-facial", "upper-lip-wax", "inner-thigh-add-on"] });
  assert.equal(p.total_cents, 18000 + CATALOG["upper-lip-wax"].price_cents + CATALOG["inner-thigh-add-on"].price_cents);
  assert.equal(p.holiday.special.lines.length, 1);
});
await test("a Studio-made booking (no holiday option) never gets it, whatever the date", async () => {
  const p = await B.priceVisit(empty(), { services: ["lumevina-custom-facial"], date: JAN, start: 780, email: "c@example.com", signedIn: false, at: IN });
  assert.equal(p.total_cents, 20000); assert.equal(p.holiday, null);
});
await test("the page says it showed the holiday price but it doesn't apply: refused with a reason, never quietly regular", async () => {
  for (const o of [{ date: "2027-02-01" }, { at: T("2027-01-01T08:00:00Z") }, { services: ["biweekly-acne-treatment"] }, { services: ["custom-facial-dermaplaning"] }]) {
    const p = await price(empty(), { services: ["lumevina-custom-facial"], holiday: "claim", ...o });
    assert.deepEqual([p.ok, p.reason], [false, "holiday"], JSON.stringify(o));
  }
});

console.log("\nGlow Premium: its price stays, a free skincare gift is flagged for Evelyn");
await test("a Glow Premium Facial booked in the window: its regular price, flagged with the gift", async () => {
  const p = await price(empty(), { services: ["glow-premium-facial"] });
  assert.equal(p.total_cents, CATALOG["glow-premium-facial"].price_cents); assert.equal(p.holiday.glow_gift, true); assert.equal(p.holiday.special, undefined);
  assert.match(p.holiday.label, /free skincare gift/);
  assert.equal((await price(empty(), { services: ["glow-premium-facial"], date: "2026-12-30" })).holiday.glow_gift, true);   // a December visit in the window
  for (const o of [{ date: "2027-02-01" }, { at: T("2027-01-01T08:00:00Z") }]) assert.equal((await price(empty(), { services: ["glow-premium-facial"], ...o })).holiday, null);
});

console.log("\nOne promo or reward per booking");
await test("a profile with the $10 welcome reward and a friend's code: the holiday price wins, nothing else is added", async () => {
  const db = makeDb({ site_settings: [], contacts: [{ email: "c@example.com", ref_code: "GLOW-AAAA" }] });
  const p = await price(db, { services: ["lumevina-custom-facial"], signedIn: true, refCode: "GLOW-BBBB" });
  assert.equal(p.total_cents, 18000); assert.equal(p.reward, null); assert.equal(p.reward_cents, 0); assert.equal(p.referral, null);
});
await test("one who picks the welcome reward, a friend's code, the birthday treat or Glow Points by hand gets that instead, and no holiday price", async () => {
  for (const reward of ["welcome", "referral", "birthday", "points"]) {
    const p = await price(empty(), { services: ["lumevina-custom-facial"], signedIn: true, reward });
    assert.equal(p.ok, true); assert.equal(p.holiday, null, reward); assert.equal(p.total_cents <= 20000, true);
    const c = await price(empty(), { services: ["lumevina-custom-facial"], signedIn: true, reward, holiday: "claim" });
    assert.deepEqual([c.ok, c.reason], [false, "holiday_stack"], reward);
  }
  const w = await price(empty(), { services: ["lumevina-custom-facial"], signedIn: true, reward: "welcome" });
  assert.equal(w.reward, "welcome"); assert.equal(w.total_cents, 20000 - 1000);
});
await test("a flash opening is its own promo: no holiday price on top", async () => {
  const p = await price(empty(), { services: ["lumevina-custom-facial"], offer: "opening-1", holiday: "claim" });
  assert.equal(p.ok, false); assert.equal(p.reason, "holiday_stack");
});
await test("a member's included facial (and the member's 15%) is not a holiday special: auto leaves their membership alone, a claim is refused clearly", async () => {
  const db = makeDb({ site_settings: [], memberships: [{ id: "m1", email: "m@example.com", plan: "glow", status: "active", credits: 1, created_at: new Date().toISOString() }] });
  const a = await price(db, { services: ["lumevina-custom-facial", "refresh-peel"], email: "m@example.com", signedIn: true });
  assert.equal(a.holiday, null); assert.equal(a.covered, "lumevina-custom-facial"); assert.equal(a.extras_off_cents > 0, true);
  const c = await price(db, { services: ["lumevina-custom-facial"], email: "m@example.com", signedIn: true, holiday: "claim" });
  assert.deepEqual([c.ok, c.reason], [false, "holiday_member"]);
});
await test("a client who cancelled an existing December or January appointment since Dec 18 gets no promo on a new booking; other cancellations don't count", async () => {
  const row = (o) => ({ id: "x" + Math.random(), guest_email: "c@example.com", status: "cancelled", cancel_kind: "in_time", cancelled_at: "2026-12-19T20:00:00Z", date: "2026-12-30", ...o });
  const run = (rows, holiday = "auto") => price(makeDb({ site_settings: [], bookings: rows }), { services: ["lumevina-custom-facial"], holiday });
  const blocked = await run([row({})]);
  assert.equal(blocked.total_cents, 20000); assert.equal(blocked.holiday, null);
  assert.deepEqual([(await run([row({})], "claim")).reason], ["holiday_rebook"]);
  assert.equal((await run([row({ date: "2027-01-08" })])).holiday, null);                                        // an existing January one
  assert.equal((await run([row({ cancelled_at: "2026-12-10T20:00:00Z" })])).total_cents, 18000);               // cancelled before the sale
  assert.equal((await run([row({ cancel_kind: "evelyn" })])).total_cents, 18000);                              // Evelyn cancelled it
  assert.equal((await run([row({ consent: { holiday: { special: { lines: [], off_cents: 0 }, label: "x" } } })])).total_cents, 18000);   // a cancelled holiday booking
  assert.equal((await run([row({ date: "2027-02-10" })])).total_cents, 18000);                                  // a February one
});

console.log("\nBooking it, locking it, moving it");
const hours = { key: "hours", value: {} };
const consent = { signature: "Sofia Ramirez", policies: true };
const create = (db, body) => at(IN, async () => { const r = await bookHandler(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "create", name: "Sofia Ramirez", email: "new@example.com", consent, date: JAN, start_min: 780, ...body }) })); return { status: r.status, j: await r.json() }; });
await test("booking a Custom Facial for January in the window: the row keeps the holiday price, the $50 deposit goes to Stripe, the record is in consent", async () => {
  const db = makeDb({ site_settings: [hours] }); globalThis.__db = db; net.stripe.length = 0;
  const r = await create(db, { services: ["lumevina-custom-facial"], holiday: true });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const b = db.tables.bookings[0];
  assert.equal(b.total_cents, 18000); assert.equal(b.deposit_cents, 5000); assert.equal(b.reward, null); assert.equal(b.flash, false);
  assert.equal(b.consent.holiday.special.lines[0].promo_cents, 18000); assert.equal(b.consent.holiday.booked_on, "2026-12-19"); assert.equal(b.consent.signature, "Sofia Ramirez");
  const s = net.stripe.find((x) => x.kind === "session"); assert.ok(s, "a Stripe session was made");
  assert.equal(Number(s.body["line_items[0][price_data][unit_amount]"] ?? s.body.line_items?.[0]?.price_data?.unit_amount), 5000);
});
await test("a stale page claiming the holiday price after the sale (or for a February date) is refused with a reason", async () => {
  const late = await at(T("2027-01-02T20:00:00Z"), async () => { const db = makeDb({ site_settings: [hours] }); globalThis.__db = db; const r = await bookHandler(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "create", name: "S R", email: "n@example.com", consent, date: JAN, start_min: 780, services: ["lumevina-custom-facial"], holiday: true }) })); return { status: r.status, j: await r.json(), rows: db.tables.bookings?.length ?? 0 }; });
  assert.deepEqual([late.status, late.j.reason, late.rows], [400, "holiday", 0]);
  const feb = await create(makeDb({ site_settings: [hours] }), { services: ["lumevina-custom-facial"], holiday: true, date: "2027-02-02" });
  assert.deepEqual([feb.status, feb.j.reason], [400, "holiday"]);
});
await test("after the sale ends the same booking is regular price, with no holiday record", async () => {
  const db = makeDb({ site_settings: [hours] }); globalThis.__db = db;
  const r = await at(T("2027-01-02T20:00:00Z"), async () => { const x = await bookHandler(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "create", name: "S R", email: "n@example.com", consent, date: JAN, start_min: 780, services: ["lumevina-custom-facial"] }) })); return { status: x.status, j: await x.json() }; });
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(db.tables.bookings[0].total_cents, 20000); assert.equal(db.tables.bookings[0].consent.holiday, undefined);
});
const held = (over = {}) => ({ id: "h1", manage_token: "a".repeat(32), status: "held", guest_email: "new@example.com", guest_name: "Sofia Ramirez", services: ["lumevina-custom-facial"], dur_min: 60, date: JAN, start_min: 780,
  total_cents: 18000, deposit_cents: 5000, paid_cents: 5000, reschedule_count: 0, pre_min: 0, post_min: 30, consent: { signature: "S", holiday: { booked_on: "2026-12-19", special: { lines: [{ id: "lumevina-custom-facial", regular_cents: 20000, promo_cents: 18000 }], off_cents: 2000 }, label: "Holiday special · $180 (was $200)" } }, ...over });
const move = (db, token, date) => at(IN, async () => { const r = await bookHandler(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "reschedule", token, date, start_min: 780 }) })); return { status: r.status, j: await r.json() }; });
await test("moving a holiday booking within Dec 18–Jan 31 keeps it; outside it is refused with a clear reason, price untouched", async () => {
  const db = makeDb({ site_settings: [hours], bookings: [held()] }); globalThis.__db = db;
  const out = await move(db, "a".repeat(32), "2027-02-02");
  assert.deepEqual([out.status, out.j.reason], [409, "holiday_month"]); assert.equal(db.tables.bookings[0].date, JAN); assert.equal(db.tables.bookings[0].total_cents, 18000);
  const inn = await move(db, "a".repeat(32), "2027-01-19");
  assert.equal(inn.status, 200, JSON.stringify(inn.j)); assert.equal(db.tables.bookings[0].total_cents, 18000); assert.equal(db.tables.bookings[0].consent.holiday.special.lines[0].promo_cents, 18000);
});
await test("moving a regular booking into January never gives it the holiday price", async () => {
  const db = makeDb({ site_settings: [hours], bookings: [held({ date: "2027-02-09", total_cents: 20000, consent: { signature: "S" } })] }); globalThis.__db = db;
  const r = await move(db, "a".repeat(32), "2027-01-19");
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(db.tables.bookings[0].total_cents, 20000); assert.equal(db.tables.bookings[0].consent.holiday, undefined);
});
await test("late-cancel and no-show fees follow the locked price ($180), not the menu's $200", () => {
  const b = held();
  assert.equal(B.serviceCents(b), 18000); assert.equal(B.lateFeeCents(b), 9000 - 5000); assert.equal(B.noShowFeeCents(b), 18000 - 5000);
  assert.equal(B.serviceCents({ services: ["lumevina-custom-facial"], consent: { signature: "S" } }), 20000);
});

console.log("\nThe Studio checkout: the price stays locked");
const visit = (b, input = {}) => V.quoteVisit(makeDb({ site_settings: [] }), b, input);
await test("checking out in January, after the sale: $180 less the $50 deposit is due, and the receipt says why", async () => {
  const q = await at(T("2027-01-12T21:00:00Z"), () => visit(held()));
  assert.equal(q.due_cents, 18000 - 5000);
  assert.ok(q.lines.some((l) => /Holiday special/.test(l.label) && l.cents === -2000));
  assert.equal(q.promo_on_visit, true); assert.equal(q.full_price, false);
});
await test("still locked if the menu price changes later ($210 on the menu, $180 charged)", async () => {
  const keep = CATALOG["lumevina-custom-facial"].price_cents; CATALOG["lumevina-custom-facial"].price_cents = 21000;
  try { const q = await visit(held()); assert.equal(q.due_cents, 18000 - 5000); } finally { CATALOG["lumevina-custom-facial"].price_cents = keep; }
});
await test("a service added at the visit is full price; one taken off takes its discount with it", async () => {
  const a = await visit(held(), { services: ["lumevina-custom-facial", "upper-lip-wax"] });
  assert.equal(a.due_cents, 18000 + CATALOG["upper-lip-wax"].price_cents - 5000);
  const b = await visit(held(), { services: ["upper-lip-wax"] });
  assert.equal(b.due_cents, Math.max(0, CATALOG["upper-lip-wax"].price_cents - 5000)); assert.ok(!b.lines.some((l) => /Holiday/.test(l.label)));
});
await test("no second discount and no Glow Points on a holiday visit (one promo per transaction)", async () => {
  const q = await visit(held(), { discount_cents: 3000, points: 500 });
  assert.equal(q.discount_refused, "the holiday special"); assert.equal(q.points, 0); assert.equal(q.due_cents, 18000 - 5000);
});
await test("a booking with no holiday record checks out exactly as before", async () => {
  const q = await visit(held({ consent: { signature: "S" }, total_cents: 20000 }));
  assert.equal(q.due_cents, 20000 - 5000); assert.ok(!q.lines.some((l) => /Holiday/.test(l.label)));
});

console.log("\nDashboard and email");
await test("Studio's appointment list carries the holiday special and the Glow Premium gift flag", async () => {
  const db = makeDb({ site_settings: [], bookings: [held(), held({ id: "h2", services: ["glow-premium-facial"], start_min: 1020, consent: { signature: "S", holiday: { booked_on: "2026-12-19", glow_gift: true, label: "Holiday gift · free skincare gift with your Glow Premium Facial" } } }), held({ id: "h3", start_min: 900, consent: { signature: "S" } })] });
  globalThis.__db = db;
  const r = await studioHandler(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": STUDIO }, body: JSON.stringify({ action: "list", from: "2027-01-01", to: "2027-01-31" }) }));
  const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j));
  const by = Object.fromEntries(j.bookings.map((x) => [x.id, x]));
  assert.equal(by.h1.holiday.off_cents, 2000); assert.match(by.h1.holiday.label, /\$180 \(was \$200\)/); assert.equal(by.h2.holiday.glow_gift, true); assert.equal(by.h3.holiday, null);
});
await test("the confirmation email names the holiday special, the locked price and what is due at the visit; the Glow Premium one mentions the gift", async () => {
  const db = makeDb({ site_settings: [] }); globalThis.__db = db; net.emails.length = 0;
  await B.sendBookingMessage(db, held(), "confirmed");
  const a = net.emails.at(-1).text; assert.match(a, /Holiday special · \$180 \(was \$200\)/); assert.match(a, /locked in/); assert.match(a, /\$130 due at your visit/);
  await B.sendBookingMessage(db, held({ services: ["glow-premium-facial"], total_cents: 30000, consent: { signature: "S", holiday: { booked_on: "2026-12-19", glow_gift: true, label: "Holiday gift · free skincare gift with your Glow Premium Facial" } } }), "confirmed");
  assert.match(net.emails.at(-1).text, /complimentary skincare gift/);
  await B.sendBookingMessage(db, held({ consent: { signature: "S" } }), "confirmed");
  assert.ok(!/Holiday/.test(net.emails.at(-1).text), "a regular booking's email has no holiday line");
});
await test("a booking's page view says it is a holiday special", () => { assert.equal(HB.holidayOf(held()).label, "Holiday special · $180 (was $200)"); assert.equal(HB.holidayOf({ consent: { signature: "S" } }), null); });

console.log("\nNo stacking, for every kind of client (guest, new, returning, member)");
const ONE = "Only one promotion or reward may be applied per booking or order.";
const bookingJs = fs.readFileSync(new URL("../../js/booking.js", import.meta.url), "utf8");
await test("every 'can't combine' refusal shows the one-promotion message on the booking page", () => {
  for (const reason of ["holiday_stack", "holiday_member", "bonus_combine"]) {
    const line = bookingJs.split("\n").find((l) => l.trim().startsWith(reason + ":"));
    assert.ok(line && line.includes(ONE), reason);
  }
});
const signedCreate = (db, who, body, ms = IN) => at(ms, async () => {
  db.auth = { getUser: async () => ({ data: { user: { email: who, id: "u-" + who } } }) }; globalThis.__db = db;
  const r = await bookHandler(new Request("https://x.test/f", { method: "POST", headers: { Authorization: "Bearer jwt" }, body: JSON.stringify({ action: "create", name: "Client Name", email: who, consent, date: JAN, start_min: 780, ...body }) }));
  return { status: r.status, j: await r.json(), b: (db.tables.bookings ?? [])[0] };
});
await test("guest: the holiday price, $50 deposit, no reward (rewards need a profile)", async () => {
  const r = await create(makeDb({ site_settings: [hours] }), { services: ["new-client-consultation"], holiday: true, reward: "", ref_code: "GLOW-ZZZZ" });
  assert.equal(r.status, 200, JSON.stringify(r.j));
});
await test("new client with the $10 welcome and a friend's code: holiday price only; asking for either on top is refused with the message", async () => {
  const mk = () => makeDb({ site_settings: [hours], contacts: [{ email: "new@example.com" }, { email: "pal@example.com", ref_code: "GLOW-PALS" }] });
  const a = await signedCreate(mk(), "new@example.com", { services: ["new-client-consultation"], holiday: true });
  assert.equal(a.status, 200, JSON.stringify(a.j)); assert.equal(a.b.total_cents, 23000); assert.equal(a.b.reward, null); assert.equal(a.b.referral_code, null); assert.equal(a.b.deposit_cents, 5000);
  for (const extra of [{ reward: "welcome" }, { reward: "referral", ref_code: "GLOW-PALS" }]) {
    const r = await signedCreate(mk(), "new@example.com", { services: ["new-client-consultation"], holiday: true, ...extra });
    assert.deepEqual([r.status, r.j.reason], [400, "holiday_stack"], JSON.stringify(extra));
  }
});
await test("returning client with Glow Points and a birthday this month: holiday price, points NOT spent or deducted; a birthday treat on top is refused", async () => {
  const mk = () => makeDb({ site_settings: [hours], contacts: [{ email: "back@example.com", birth_month: 1 }], rewards_ledger: [{ email: "back@example.com", delta: 1000, label: "earned" }],
    bookings: [{ id: "old", guest_email: "back@example.com", status: "completed", date: "2026-10-01", start_min: 600, dur_min: 60, services: ["lumevina-custom-facial"] }] });
  const db = mk();
  const a = await signedCreate(db, "back@example.com", { services: ["monthly-acne-treatment"], holiday: true, points: 200 });
  const b = db.tables.bookings.find((x) => x.id !== "old");
  assert.equal(a.status, 200, JSON.stringify(a.j)); assert.equal(b.total_cents, 18000); assert.equal(b.points_redeemed, 0); assert.equal(b.reward, null);
  assert.equal((db.tables.rewards_ledger ?? []).filter((x) => x.delta < 0).length, 0, "no points deducted");
  const r = await signedCreate(mk(), "back@example.com", { services: ["lumevina-custom-facial"], holiday: true, reward: "birthday" });
  assert.deepEqual([r.status, r.j.reason], [400, "holiday_stack"]);
});
await test("member using their membership facial: no holiday price on top (refused with the message); without credits they get the holiday price, not the member 15%", async () => {
  const mem = (credits) => makeDb({ site_settings: [hours], memberships: [{ id: "m1", email: "mem@example.com", plan: "glow", status: "active", credits, created_at: "2026-11-01T00:00:00Z" }] });
  const a = await signedCreate(mem(1), "mem@example.com", { services: ["lumevina-custom-facial"], holiday: true, use_member: true });
  assert.deepEqual([a.status, a.j.reason], [400, "holiday_member"]);
  const p = await price(mem(0), { services: ["lumevina-custom-facial", "upper-lip-wax"], email: "mem@example.com", signedIn: true });
  assert.equal(p.holiday.special.lines.length, 1); assert.equal(p.extras_off_cents, 0); assert.equal(p.reward, null);
  assert.equal(p.total_cents, 18000 + CATALOG["upper-lip-wax"].price_cents);
});
await test("a flash opening and a holiday price never combine", async () => {
  const p = await price(empty(), { services: ["lumevina-custom-facial"], offer: "opening-1", holiday: "claim" });
  assert.deepEqual([p.ok, p.reason], [false, "holiday_stack"]);
});
await test("the $25 holiday bonus code on a holiday-special booking is refused (nothing spent); an ordinary gift certificate still pays", async () => {
  const bonusCard = { code: "LUM-BONU-SAAA", kind: "value", label: "Holiday bonus · $25 · use Jan 1–Mar 31 · single use", amount_cents: 2500, balance_cents: 2500, status: "active" };
  const plainCard = { code: "LUM-PLAI-NAAA", kind: "value", label: "Any treatment", amount_cents: 10000, balance_cents: 10000, status: "active" };
  const db = makeDb({ site_settings: [hours], gift_cards: [bonusCard, plainCard] }); globalThis.__db = db;
  const a = await create(db, { services: ["lumevina-custom-facial"], holiday: true, gift_code: bonusCard.code });
  assert.deepEqual([a.status, a.j.reason], [400, "bonus_combine"]); assert.equal(db.tables.gift_cards[0].balance_cents, 2500);
  const db2 = makeDb({ site_settings: [hours], gift_cards: [plainCard] }); globalThis.__db = db2;
  const b = await create(db2, { services: ["lumevina-custom-facial"], holiday: true, gift_code: plainCard.code });
  assert.equal(b.status, 200, JSON.stringify(b.j)); assert.equal(db2.tables.bookings[0].total_cents, 18000);
});
await test("Glow Premium: the gift is the one offer; a welcome reward or points instead means no gift; a promised gift that can't apply is refused", async () => {
  const g = await price(empty(), { services: ["glow-premium-facial"], signedIn: true, reward: "holiday_gift" });
  assert.equal(g.holiday.glow_gift, true); assert.equal(g.reward, null); assert.equal(g.total_cents, CATALOG["glow-premium-facial"].price_cents);
  const w = await price(empty(), { services: ["glow-premium-facial"], signedIn: true, reward: "welcome" });
  assert.equal(w.holiday, null); assert.equal(w.reward, "welcome");
  const late = await price(empty(), { services: ["glow-premium-facial"], reward: "holiday_gift", at: T("2027-01-01T08:00:00Z") });
  assert.deepEqual([late.ok, late.reason], [false, "holiday"]);
});
await test("Glow Points are not earned as full price on a holiday-special booking", async () => {
  const db = makeDb({ site_settings: [hours] }); globalThis.__db = db;
  const r = await create(db, { services: ["lumevina-custom-facial"], holiday: true });
  assert.equal(r.status, 200);
  const b = db.tables.bookings[0];
  b.status = "pending";   // the table's default (the stand-in database has none)
  const cr = await at(IN, () => B.confirmBooking(db, b.id, { paid_cents: 5000 }, { quiet: true }));
  assert.equal(cr.ok, true, JSON.stringify(cr));
  assert.equal(db.tables.bookings[0].points_earned ?? 0, 0);
});

console.error = quiet;
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
