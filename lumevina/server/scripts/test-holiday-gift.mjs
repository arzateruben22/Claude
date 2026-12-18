// The holiday gift certificate bonus (Dec 18–24 2026): $200+ of certificates bought online earns the BUYER one separate $25 promotional
// discount toward a future full-price facial (Jan 1–Mar 31 2027, single use, never combined). Runs the real order, booking and
// gift-card code (functions/_shared/orders.ts, holiday-gift.ts, book, gift-cards) under Node with a fake database, Stripe and email.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-holiday-gift.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const STUDIO = "test-studio-key-0123456789";
const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com", STRIPE_SECRET_KEY: "sk_test_x", STUDIO_KEY: STUDIO, PREFS_SECRET: "test-prefs-secret-0123456789" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
const net = makeNet();
const quiet = console.error; console.error = () => {};

const O = await import("../functions/_shared/orders.ts");
const HG = await import("../functions/_shared/holiday-gift.ts");
const G = await import("../functions/_shared/gifts.ts");
await import("../functions/book/index.ts");
await import("../functions/gift-cards/index.ts");
const [bookHandler, giftHandler] = handlers;

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
// California is UTC-8 in winter: 8:00 UTC is midnight
const realNow = Date.now;
const at = async (iso, fn) => { Date.now = () => Date.parse(iso); try { return await fn(); } finally { Date.now = realNow; } };

let seq = 0;
const order = (gifts, over = {}) => ({
  id: `o${++seq}`, ref: `LV-${seq}`, status: "pending", email: "buyer@example.com", name: "Bea Buyer", delivery: "none", source: "web",
  items: [], gifts, subtotal_cents: gifts.reduce((s, g) => s + g.amount_cents, 0), shipping_cents: 0, tax_cents: 0, created_at: "2026-12-19T20:00:00Z", ...over,
});
const gift = (cents, over = {}) => ({ amount_cents: cents, recipient_name: "Gia Friend", recipient_email: "friend@example.com", to_buyer: false, message: "Happy holidays", ...over });
const session = (o) => ({ metadata: { order_id: o.id }, payment_intent: `pi_${o.id}`, customer_details: { email: o.email, name: o.name }, amount_total: o.subtotal_cents, total_details: {} });
const run = async (o) => {
  const db = makeDb({ orders: [o] }); net.emails.length = 0;
  const r = await O.fulfillOrder(db, session(o));
  return { db, r, cards: db.tables.gift_cards ?? [], bonus: (db.tables.gift_cards ?? []).filter(G.isHolidayBonus) };
};

console.log("\nWho earns the bonus");
await test("$199.99 of certificates earns nothing", async () => {
  const { bonus, cards } = await run(order([gift(19999)]));
  assert.equal(bonus.length, 0); assert.equal(cards.length, 1);
  assert.ok(!net.emails.some((e) => /holiday bonus/i.test(e.subject)));
});
await test("$200 earns exactly one $25 bonus, for the BUYER, not the recipient", async () => {
  const { bonus, cards } = await run(order([gift(20000)]));
  assert.equal(bonus.length, 1); assert.equal(cards.length, 2);
  const b = bonus[0];
  assert.equal(b.amount_cents, 2500); assert.equal(b.balance_cents, 2500); assert.ok(!b.status || b.status === "active");   // the table defaults status to active (the stand-in database has no defaults)
  assert.equal(b.buyer_email, "buyer@example.com"); assert.equal(b.recipient_email, null); assert.equal(b.deliver_to_buyer, true);
  assert.equal(b.label, HG.BONUS_LABEL); assert.match(b.label, /^Holiday bonus · \$25 · use Jan 1–Mar 31 · single use$/);
  assert.match(b.code, /^LUM-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const mail = net.emails.filter((e) => /holiday bonus/i.test(e.subject));
  assert.equal(mail.length, 1); assert.equal(mail[0].to, "buyer@example.com");
  assert.ok(!net.emails.some((e) => e.to === "friend@example.com" && /bonus/i.test(e.text)), "the recipient never hears about the bonus");
});
await test("the email gives the code and every rule in plain words", async () => {
  await run(order([gift(25000)]));
  const m = net.emails.find((e) => /holiday bonus/i.test(e.subject));
  for (const s of [/LUM-/, /\$25/, /Jan 1.Mar 31/, /full-price facial/i, /enter this code .* when you book/i, /show it to Evelyn/i, /one use only/i, /can't be combined/i, /Glow Points/i, /never expires/i]) assert.match(m.text, s);
});
await test("two certificates that add up to $200 earn ONE bonus", async () => {
  const { bonus, cards } = await run(order([gift(12000), gift(8000, { recipient_name: "Hal", recipient_email: "hal@example.com" })]));
  assert.equal(bonus.length, 1); assert.equal(cards.length, 3);
});
await test("the buyer's order confirmation says the bonus was sent separately; Evelyn is told", async () => {
  const { db } = await run(order([gift(20000)]));
  const receipt = net.emails.find((e) => /Your Lumevina Aesthetics Spa order/.test(e.subject));
  assert.match(receipt.text, /holiday bonus .* was sent to buyer@example\.com in a separate email/i);
  assert.ok((db.tables.studio_alerts ?? []).some((a) => /Holiday bonus/.test(a.body ?? "")));
});
await test("bought in person at the studio: no online bonus", async () => {
  const { bonus } = await run(order([gift(30000)], { source: "studio" }));
  assert.equal(bonus.length, 0);
});

console.log("\nThe window: Dec 18 12:00 AM to Dec 24 11:59 PM, California time");
await test("the minute before, the first minute, the last minute, the minute after", async () => {
  for (const [iso, want] of [["2026-12-18T07:59:59Z", 0], ["2026-12-18T08:00:00Z", 1], ["2026-12-25T07:59:59Z", 1], ["2026-12-25T08:00:00Z", 0], ["2027-01-10T20:00:00Z", 0]]) {
    const { bonus } = await run(order([gift(20000)], { created_at: iso }));
    assert.equal(bonus.length, want, iso);
  }
});
await test("gift certificates stay purchasable after Dec 24, with no bonus, and the certificate is still issued", async () => {
  const { bonus, cards } = await run(order([gift(20000)], { created_at: "2026-12-26T20:00:00Z" }));
  assert.equal(bonus.length, 0); assert.equal(cards.length, 1); assert.equal(cards[0].amount_cents, 20000);
});

console.log("\nOnce, even when the payment is reported twice");
await test("a retried webhook issues no second bonus and sends no second email", async () => {
  const o = order([gift(20000)]); const db = makeDb({ orders: [o] }); net.emails.length = 0;
  assert.notEqual(await O.fulfillOrder(db, session(o)), "already handled");
  assert.equal(await O.fulfillOrder(db, session(o)), "already handled");
  assert.equal((db.tables.gift_cards ?? []).filter(G.isHolidayBonus).length, 1);
  assert.equal(net.emails.filter((e) => /holiday bonus/i.test(e.subject)).length, 1);
});
await test("even if the order claim were bypassed, a bonus for that payment is never issued twice", async () => {
  const db = makeDb({});
  const a = await HG.issueHolidayBonus(db, { buyerEmail: "b@example.com", paymentIntent: "pi_x", orderId: "o9", giftCents: 20000, placedAt: Date.parse("2026-12-20T20:00:00Z") });
  const b = await HG.issueHolidayBonus(db, { buyerEmail: "b@example.com", paymentIntent: "pi_x", orderId: "o9", giftCents: 20000, placedAt: Date.parse("2026-12-20T20:00:00Z") });
  assert.equal(a.fresh, true); assert.equal(b.fresh, false); assert.equal(b.card.code, a.card.code); assert.equal((db.tables.gift_cards ?? []).length, 1);
});
await test("the certificate they bought keeps its full value and its label; it is untouched by the bonus", async () => {
  const { cards } = await run(order([gift(20000)]));
  const bought = cards.find((c) => !G.isHolidayBonus(c));
  assert.equal(bought.amount_cents, 20000); assert.equal(bought.balance_cents, 20000); assert.ok(!bought.status || bought.status === "active"); assert.equal(bought.label, "Any treatment");
  assert.equal(bought.recipient_email, "friend@example.com");
});

console.log("\nWhere it can be used: a website booking");
const card = (over = {}) => ({ code: "LUM-AAAA-BBBB", kind: "value", label: HG.BONUS_LABEL, amount_cents: 2500, balance_cents: 2500, status: "active", ...over });
const price = (over = {}) => ({ list_cents: 20000, total_cents: 20000, reward: null, flash: false, offer: null, covered: null, extras_off_cents: 0, referral: null, ...over });
const ok = { date: "2027-01-12", services: ["lumevina-custom-facial"], price: price(), points: 0 };
await test("accepted Jan 1 and Mar 31 2027; refused Dec 31 and Apr 1", () => {
  assert.equal(HG.bonusRefusal(card(), { ...ok, date: "2027-01-01" }), null);
  assert.equal(HG.bonusRefusal(card(), { ...ok, date: "2027-03-31" }), null);
  assert.equal(HG.bonusRefusal(card(), { ...ok, date: "2026-12-31" }), "bonus_dates");
  assert.equal(HG.bonusRefusal(card(), { ...ok, date: "2027-04-01" }), "bonus_dates");
});
await test("only a facial: refused on a peel, ProCell, bi-weekly acne or an add-on", () => {
  for (const id of ["lumevina-custom-facial", "new-client-consultation", "custom-facial-dermaplaning", "glow-premium-facial"]) assert.equal(HG.bonusRefusal(card(), { ...ok, services: [id] }), null, id);
  for (const id of ["biweekly-acne-treatment", "procell-acne-scars-1", "monthly-acne-treatment"]) assert.equal(HG.bonusRefusal(card(), { ...ok, services: [id] }), "bonus_facial", id);
});
await test("never combined: another reward, a flash time, a member discount, a friend's code, Glow Points, or any promo price", () => {
  for (const [name, p, pts] of [["welcome", price({ reward: "welcome", total_cents: 19000 }), 0], ["birthday", price({ reward: "birthday" }), 0], ["flash", price({ flash: true }), 0],
    ["offer", price({ offer: { id: "x" } }), 0], ["member facial", price({ covered: "lumevina-custom-facial" }), 0], ["member 15%", price({ extras_off_cents: 500 }), 0],
    ["referral", price({ referral: "GLOW-ABCD" }), 0], ["Glow Points", price(), 500], ["a promo price (total under list)", price({ total_cents: 18000 }), 0],
    ["a holiday special flagged on the price", price({ holiday: { id: "x" } }), 0]]) assert.equal(HG.bonusRefusal(card(), { ...ok, price: p, points: pts }), "bonus_combine", name);
});
await test("single use: a used or cancelled bonus is refused", () => {
  assert.equal(HG.bonusRefusal(card({ balance_cents: 0, status: "redeemed" }), ok), "bonus_used");
  assert.equal(HG.bonusRefusal(card({ status: "void" }), ok), "bonus_used");
});
await test("the booking function refuses it with a plain reason (a Dec 31 visit; a peel)", async () => {
  const db = makeDb({ gift_cards: [card({ code: "LUM-AAAA-BBBB" })] }); globalThis.__db = db;
  const post = async (date, services) => (await bookHandler(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "create", services, date, start_min: 780, name: "Bea Buyer", email: "bea@example.com",
    consent: { signature: "Bea Buyer", policies: true }, gift_code: "LUM-AAAA-BBBB" }) }))).json();
  assert.equal((await post("2026-12-31", ["lumevina-custom-facial"])).reason, "bonus_dates");
  assert.equal((await post("2027-01-06", ["new-client-consultation-acne"])).reason, "bonus_facial");
  assert.equal(db.tables.gift_cards[0].balance_cents, 2500, "nothing was spent");
});
await test("a confirmed booking uses it up, even when the booking took only part of it", async () => {
  const db = makeDb({ gift_cards: [card({ code: "LUM-AAAA-BBBB", balance_cents: 1000 }), card({ code: "LUM-CCCC-DDDD", label: "Any treatment", amount_cents: 5000, balance_cents: 5000 })] });
  await HG.closeHolidayBonus(db, "LUM-AAAA-BBBB"); await HG.closeHolidayBonus(db, "LUM-CCCC-DDDD");
  assert.deepEqual([db.tables.gift_cards[0].balance_cents, db.tables.gift_cards[0].status], [0, "redeemed"]);
  assert.deepEqual([db.tables.gift_cards[1].balance_cents, db.tables.gift_cards[1].status], [5000, "active"], "an ordinary certificate is never touched");
});

console.log("\nWhere it can be used: Evelyn at a visit");
const studio = async (db, iso, body) => {
  globalThis.__db = db;
  // the real redeem_gift is a database function: stand in for it with the same rules
  db.rpc = async (_fn, a) => { const c = db.tables.gift_cards.find((x) => x.code === a.p_code);
    const use = Math.min(c.balance_cents, a.p_bill_cents); c.balance_cents -= use; c.status = c.balance_cents ? "active" : "redeemed";
    return { data: [{ code: c.code, applied_cents: use, pay_cents: a.p_bill_cents - use, balance_cents: c.balance_cents, status: c.status }], error: null }; };
  return at(iso, async () => { const r = await giftHandler(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": STUDIO }, body: JSON.stringify({ action: "redeem", code: "LUM-AAAA-BBBB", bill_cents: 20000, ...body }) })); return { status: r.status, j: await r.json() }; });
};
await test("refused on a visit outside Jan 1–Mar 31 (Dec 31 and Apr 1), accepted Jan 1 and Mar 31", async () => {
  for (const [iso, want] of [["2026-12-31T20:00:00Z", "bonus_dates"], ["2027-04-01T19:00:00Z", "bonus_dates"], ["2027-01-01T20:00:00Z", null], ["2027-03-31T20:00:00Z", null]]) {
    const db = makeDb({ gift_cards: [card()] });
    const r = await studio(db, iso, { facial_full_price: true });
    if (want) { assert.equal(r.status, 400); assert.equal(r.j.reason, want); assert.equal(db.tables.gift_cards[0].balance_cents, 2500); } else { assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.applied, 25); }
  }
});
await test("Evelyn has to confirm a full-price facial with nothing else on it", async () => {
  const db = makeDb({ gift_cards: [card()] });
  const r = await studio(db, "2027-01-15T20:00:00Z", {});
  assert.equal(r.j.reason, "bonus_confirm"); assert.equal(db.tables.gift_cards[0].balance_cents, 2500);
});
await test("single use: a second redeem is refused; a small bill leaves no change on the bonus", async () => {
  const db = makeDb({ gift_cards: [card()] });
  const first = await studio(db, "2027-01-15T20:00:00Z", { facial_full_price: true, bill_cents: 1000 });
  assert.equal(first.j.status, "redeemed"); assert.equal(first.j.balance, 0); assert.equal(db.tables.gift_cards[0].balance_cents, 0);
  const again = await studio(db, "2027-01-16T20:00:00Z", { facial_full_price: true });
  assert.equal(again.j.reason, "bonus_used");
});
await test("an ordinary certificate redeems exactly as before", async () => {
  const db = makeDb({ gift_cards: [card({ code: "LUM-AAAA-BBBB", label: "Any treatment", amount_cents: 10000, balance_cents: 10000 })] });
  const r = await studio(db, "2026-12-31T20:00:00Z", { bill_cents: 4000 });
  assert.equal(r.status, 200); assert.equal(r.j.applied, 40); assert.equal(r.j.balance, 60); assert.equal(r.j.status, "active");
});

console.log("\nWhat Evelyn sees");
await test("the lookup and the list flag the bonus as promotional; an ordinary certificate isn't", () => {
  assert.equal(G.publicCard({ ...card(), code: "LUM-AAAA-BBBB" }).promo, true);
  assert.equal(G.publicCard({ ...card(), label: "Any treatment" }).promo, undefined);
  assert.match(G.publicCard(card()).label, /Holiday bonus · \$25 · use Jan 1–Mar 31 · single use/);
});

console.error = quiet;
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
