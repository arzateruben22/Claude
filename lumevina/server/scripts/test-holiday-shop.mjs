// The Holiday Skincare Sale at checkout (Dec 18–21, California time): what create-checkout charges, who gets what, what the receipt
// and the saved order say, and that the website's sale price is the server's.
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-holiday-shop.mjs   (from lumevina/)
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", STRIPE_SECRET_KEY: "sk_test_x", SITE_URL: "https://example.com", RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com" };
let handler = null;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => { handler = fn; } };
const sessions = [];
const net = makeNet();
const baseFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes("api.stripe.com/v1/checkout/sessions")) { sessions.push(Object.fromEntries(init.body)); return { ok: true, status: 200, json: async () => ({ id: "cs_test_1", url: "https://checkout.stripe.test/cs_test_1" }) }; }
  if (u.includes("api.stripe.com/v1/coupons")) { sessions.push({ coupon: Object.fromEntries(init.body) }); return { ok: true, status: 200, json: async () => ({ id: "cpn_1" }) }; }
  return baseFetch(url, init);
};
const H = await import("../functions/_shared/holiday.ts");
const O = await import("../functions/_shared/orders.ts");
await import("../functions/create-checkout/index.ts");
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL("../../js/holiday.js", import.meta.url), "utf8"), ctx);
const C = ctx.window.LumevinaHoliday;

let passed = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("  ✓", name); } catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); } };

const ON = Date.parse("2026-12-19T20:00:00Z"), BEFORE = Date.parse("2026-12-18T07:59:59Z"), LAST = Date.parse("2026-12-22T07:59:59Z"), AFTER = Date.parse("2026-12-22T08:00:00Z");
const PRODUCTS = [
  { id: "fr-a", name: "Serum A", brand: "Face Reality", category: "Serums", price_cents: 9999, stock: 9, hidden: false, kind: "product", consult: false },
  { id: "fr-b", name: "Serum B", brand: "Face Reality", category: "Serums", price_cents: 10000, stock: 9, hidden: false, kind: "product", consult: false },
  { id: "fr-c", name: "Cleanser", brand: "Face Reality", category: "Cleansers", price_cents: 3000, stock: 9, hidden: false, kind: "product", consult: false },
  { id: "fr-d", name: "Sunscreen", brand: "Face Reality", category: "Sun care", price_cents: 2999, stock: 9, hidden: false, kind: "product", consult: false },
  { id: "fr-e", name: "Toner", brand: "Face Reality", category: "Toners & mists", price_cents: 5000, stock: 9, hidden: false, kind: "product", consult: false },
  { id: "fr-supp", name: "Zinc supplement", brand: "Face Reality", category: "Supplements", price_cents: 4400, stock: 9, hidden: false, kind: "product", consult: false },
  { id: "lv-tool", name: "Face towels", brand: "Lumevina", category: "Tools & accessories", price_cents: 1800, stock: 9, hidden: false, kind: "product", consult: false },
  { id: "online-consult", name: "Skin consultation", brand: "Lumevina", category: "Consults", price_cents: 7500, stock: null, hidden: false, kind: "consult", consult: false },
];
let db = null;
const checkout = async (items, body = {}, o = {}) => {
  const realNow = Date.now; Date.now = () => o.at ?? ON;
  try {
    sessions.length = 0;
    db = makeDb({ products: PRODUCTS, request_log: [], contacts: o.contacts ?? [], orders: [], memberships: o.member ? [{ email: "m@example.com", plan: "glow", status: "active", credits: 1, created_at: "2026-11-01T00:00:00Z" }] : [] });
    if (o.member || o.signedIn) db.auth = { getUser: async () => ({ data: { user: { email: o.member ? "m@example.com" : "s@example.com" } } }) };
    globalThis.__db = db;
    const headers = { "Content-Type": "application/json", ...(o.member || o.signedIn ? { Authorization: "Bearer jwt" } : {}) };
    const res = await handler(new Request("https://x/functions/v1/create-checkout", { method: "POST", headers,
      body: JSON.stringify({ email: o.member ? "m@example.com" : o.signedIn ? "s@example.com" : "a@example.com", items, delivery: "ship", zip: "", ...body }) }));
    const s = sessions.find((x) => !x.coupon); const coupon = sessions.find((x) => x.coupon)?.coupon;
    return { status: res.status, s, coupon, order: db.tables.orders[0] };
  } finally { Date.now = realNow; }
};
const unit = (s, k = 0) => Number(s[`line_items[${k}][price_data][unit_amount]`]);
const lname = (s, k = 0) => s[`line_items[${k}][price_data][product_data][name]`];

console.log("\nThe discount: 20%, and 25% on the whole order at $200 before discounts");
await test("$199.99 of skincare: 20% off each line", async () => {
  const r = await checkout([{ id: "fr-a", qty: 2 }]);   // 2 × $99.99 = $199.98
  assert.equal(r.status, 200);
  assert.equal(unit(r.s), 7999); assert.match(lname(r.s), /Holiday sale 20% off/);
  assert.equal(r.order.items[0].holiday_pct, 20); assert.equal(r.order.items[0].base_cents, 9999);
});
await test("exactly $200.00 of skincare: 25% off the WHOLE order, every line", async () => {
  const r = await checkout([{ id: "fr-b", qty: 2 }]);
  assert.equal(unit(r.s), 7500); assert.match(lname(r.s), /Holiday sale 25% off/);
  const m = await checkout([{ id: "fr-c", qty: 1 }, { id: "fr-e", qty: 1 }, { id: "fr-b", qty: 1 }, { id: "fr-d", qty: 1 }]);   // 30 + 50 + 100 + 29.99 = $209.99
  assert.deepEqual([0, 1, 2, 3].map((k) => unit(m.s, k)), [2250, 3750, 7500, 2249]);
  assert.ok(m.order.items.every((i) => i.holiday_pct === 25));
});
await test("the $200 is counted BEFORE the discount (a $199.99 cart is 20% even though 20% off is less)", async () => {
  const r = await checkout([{ id: "fr-b", qty: 1 }, { id: "fr-a", qty: 1 }]);   // $199.99
  assert.equal(r.order.items[0].holiday_pct, 20); assert.equal(unit(r.s, 0), 8000); assert.equal(unit(r.s, 1), 7999);
});
await test("rounding to the cent: $29.99 is $23.99 at 20% and $22.49 at 25%", async () => {
  assert.equal(unit((await checkout([{ id: "fr-d", qty: 1 }])).s), 2399);
  assert.equal(unit((await checkout([{ id: "fr-d", qty: 1 }, { id: "fr-b", qty: 2 }])).s, 0), 7500 * 0 + 2249);   // $200+ with the others: 25% of $29.99
});

console.log("\nOnly skincare counts");
await test("a gift certificate, a supplement, a tool and the consult are not discounted and add nothing to the $200", async () => {
  const r = await checkout([{ id: "fr-c", qty: 1 }, { id: "fr-supp", qty: 3 }, { id: "lv-tool", qty: 2 }, { id: "online-consult", qty: 1 }], { gifts: [{ amount: 500, toBuyer: true }] });
  assert.equal(r.status, 200);
  const by = Object.fromEntries(r.order.items.map((i) => [i.id, i]));
  assert.equal(by["fr-c"].price_cents, 2400); assert.equal(by["fr-c"].holiday_pct, 20);          // $30 at 20%, not 25%: only $30 of skincare
  assert.equal(by["fr-supp"].price_cents, 4400); assert.equal(by["fr-supp"].holiday_pct, undefined);
  assert.equal(by["lv-tool"].price_cents, 1800); assert.equal(by["online-consult"].price_cents, 7500);
  assert.equal(r.order.gifts[0].amount_cents, 50000);                                              // the certificate keeps its full price
  const giftLine = [0, 1, 2, 3, 4].find((k) => /gift certificate/i.test(lname(r.s, k)));
  assert.equal(unit(r.s, giftLine), 50000);
});
await test("a cart with no skincare in the sale window is untouched (promotion codes still allowed)", async () => {
  const r = await checkout([{ id: "fr-supp", qty: 1 }]);
  assert.equal(unit(r.s), 4400); assert.equal(r.s["allow_promotion_codes"], "true"); assert.equal(r.s["metadata[holiday_pct]"], undefined);
});
await test("the server and the website agree on which products are skincare", () => {
  for (const c of ["Serums", "Cleansers", "Sun care", "More", "Masks", "Eye care", "Acne & spot care", "Moisturizers", "Toners & mists", "Supplements", "Tools & accessories", "Consults", "", undefined])
    for (const k of [undefined, "product", "consult"]) assert.equal(C.isSkincare(c, k), H.isSkincare(c, k), `${c}/${k}`);
  assert.equal(H.isSkincare("Supplements"), false); assert.equal(H.isSkincare("Serums"), true); assert.equal(H.isSkincare("Serums", "consult"), false);
});

console.log("\nMembers get the sale instead of their 10%");
await test("a member's skincare is the sale price, not the sale plus 10%; one promotion per order, so no 10% on a supplement either; shipping stays free", async () => {
  const r = await checkout([{ id: "fr-e", qty: 1 }, { id: "fr-supp", qty: 1 }], {}, { member: true });
  assert.equal(r.status, 200);
  assert.equal(unit(r.s, 0), 4000); assert.match(lname(r.s, 0), /Holiday sale 20% off/); assert.doesNotMatch(lname(r.s, 0), /member/);
  assert.equal(unit(r.s, 1), 4400); assert.doesNotMatch(lname(r.s, 1), /member/);
  assert.equal(r.s["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "0");   // free shipping is a benefit, not a discount: kept
  assert.equal(r.order.reward ?? null, null); assert.equal(r.s["allow_promotion_codes"], undefined);
});
await test("a member at $200+: 25% on skincare, never 25% + 10%, never 20% + 25%", async () => {
  const r = await checkout([{ id: "fr-b", qty: 2 }], {}, { member: true });
  assert.equal(unit(r.s), 7500); assert.equal(r.order.items[0].holiday_pct, 25); assert.doesNotMatch(lname(r.s), /member/);
});
await test("a member with only skincare: no member discount recorded (just the sale)", async () => {
  const r = await checkout([{ id: "fr-b", qty: 2 }], {}, { member: true });
  assert.equal(unit(r.s), 7500); assert.equal(r.order.reward ?? null, null);
});
await test("outside the sale a member gets their usual 10% exactly as before", async () => {
  const r = await checkout([{ id: "fr-e", qty: 1 }], {}, { member: true, at: AFTER });
  assert.equal(unit(r.s), 4500); assert.match(lname(r.s), /member 10% off/); assert.equal(r.order.reward, "member");
});

console.log("\nOne promotion per order");
await test("no promotion-code box, no coupon; a welcome or birthday reward asked for is ignored", async () => {
  const r = await checkout([{ id: "fr-b", qty: 2 }], { reward: "welcome" }, { signedIn: true, contacts: [{ email: "s@example.com", welcome_used: false }] });
  assert.equal(r.s["allow_promotion_codes"], undefined); assert.equal(r.s["discounts[0][coupon]"], undefined); assert.equal(r.coupon, undefined);
  assert.equal(r.order.reward ?? null, null); assert.equal(r.order.reward_cents, 0);
});
await test("the order is marked a holiday-sale order for Evelyn (Stripe metadata and the saved lines)", async () => {
  const r = await checkout([{ id: "fr-b", qty: 2 }]);
  assert.equal(r.s["metadata[holiday_pct]"], "25"); assert.equal(r.s["metadata[holiday_off_cents]"], "5000"); assert.equal(r.s["payment_intent_data[metadata][holiday_pct]"], "25");
  assert.deepEqual(O.holidayOf(r.order), { pct: 25, offCents: 5000 });
});

console.log("\nSkincare and a gift certificate in one cart; the gift bonus's own order");
const G200 = { gifts: [{ amount: 200, recipientEmail: "friend@example.com" }] };
await test("$200 certificate + skincare on Dec 19: the skincare sale is the order's one promotion (no gift-bonus mark, no code box); the certificate is full price", async () => {
  const r = await checkout([{ id: "fr-c", qty: 1 }], G200);
  assert.equal(r.status, 200); assert.equal(unit(r.s, 0), 2400); assert.equal(r.order.gifts[0].amount_cents, 20000);
  assert.equal(r.s["metadata[holiday_gift_bonus]"], undefined); assert.equal(r.s["allow_promotion_codes"], undefined);
});
await test("a $200 certificate alone on Dec 19: marked for the bonus, and no promotion-code box (the bonus is its one promotion)", async () => {
  const r = await checkout([], G200);
  assert.equal(r.status, 200); assert.equal(r.s["metadata[holiday_gift_bonus]"], "1"); assert.equal(r.s["allow_promotion_codes"], undefined);
  const gcLine = [0, 1].find((k) => /gift/i.test(lname(r.s, k) ?? "")); assert.equal(unit(r.s, gcLine), 20000);   // never discounted
});
await test("a $199 certificate, or a $200 one after Dec 24: no bonus, the code box as usual", async () => {
  const a = await checkout([], { gifts: [{ amount: 199, recipientEmail: "friend@example.com" }] });
  assert.equal(a.s["metadata[holiday_gift_bonus]"], undefined); assert.equal(a.s["allow_promotion_codes"], "true");
  const b = await checkout([], G200, { at: Date.parse("2026-12-25T08:00:00Z") });
  assert.equal(b.s["metadata[holiday_gift_bonus]"], undefined); assert.equal(b.s["allow_promotion_codes"], "true");
});
await test("Dec 23, a member's skincare at 10% + a $200 certificate: the member discount is the one promotion, no bonus mark", async () => {
  const r = await checkout([{ id: "fr-e", qty: 1 }], G200, { member: true, at: Date.parse("2026-12-23T20:00:00Z") });
  assert.equal(unit(r.s, 0), 4500); assert.equal(r.order.reward, "member"); assert.equal(r.s["metadata[holiday_gift_bonus]"], undefined);
});
await test("Dec 23, a welcome reward + a $200 certificate: the reward is the one promotion, no bonus mark", async () => {
  const r = await checkout([{ id: "fr-a", qty: 1 }], { ...G200, reward: "welcome" }, { signedIn: true, at: Date.parse("2026-12-23T20:00:00Z"), contacts: [{ email: "s@example.com", welcome_used: false }] });
  assert.equal(r.order.reward, "welcome"); assert.ok(r.coupon, "the welcome coupon"); assert.equal(r.s["metadata[holiday_gift_bonus]"], undefined);
});

console.log("\nShipping and pickup, and when it runs");
await test("shipping and pickup both get the sale; the flat shipping fee is not discounted", async () => {
  const ship = await checkout([{ id: "fr-c", qty: 1 }], { delivery: "ship" }), pick = await checkout([{ id: "fr-c", qty: 1 }], { delivery: "pickup" });
  assert.equal(unit(ship.s), 2400); assert.equal(unit(pick.s), 2400);
  assert.equal(ship.s["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");
});
await test("starts Dec 18 12:00 AM and ends Dec 21 11:59 PM California time; regular price the second before and after", async () => {
  assert.equal(unit((await checkout([{ id: "fr-c", qty: 1 }], {}, { at: BEFORE })).s), 3000);
  assert.equal(unit((await checkout([{ id: "fr-c", qty: 1 }], {}, { at: Date.parse("2026-12-18T08:00:00Z") })).s), 2400);
  assert.equal(unit((await checkout([{ id: "fr-c", qty: 1 }], {}, { at: LAST })).s), 2400);
  const after = await checkout([{ id: "fr-c", qty: 1 }], {}, { at: AFTER });
  assert.equal(unit(after.s), 3000); assert.equal(after.s["allow_promotion_codes"], "true"); assert.equal(after.order.items[0].holiday_pct, undefined);
});

console.log("\nThe website shows the price the server charges");
await test("client sale price = the server's charge, on a grid of prices and both tiers", async () => {
  for (const cents of [1, 99, 1250, 2999, 3399, 9999, 10000, 12345]) for (const pct of [20, 25]) assert.equal(C.skincareSale(cents, pct), H.skincareSale(cents, pct));
  const r = await checkout([{ id: "fr-d", qty: 1 }]);
  assert.equal(unit(r.s), C.skincareSale(2999, C.skincarePct(2999, ON)));
});

console.log("\nThe receipt, the order alert and Glow Points");
await test("the receipt says Holiday Sale with the saving; the alert says so; no Glow Points are earned", async () => {
  const realNow = Date.now; Date.now = () => ON;
  try {
    const r = await checkout([{ id: "fr-b", qty: 2 }]);
    const o = db.tables.orders[0]; Object.assign(o, { status: "pending", ref: "LV-1001", gifts: [], source: "shop" });
    net.emails.length = 0;
    const out = await O.fulfillOrder(db, { metadata: { order_id: o.id }, amount_total: 15600, total_details: { amount_tax: 0, amount_shipping: 600, amount_discount: 0 }, payment_intent: "pi_1", customer_details: { name: "Sofia Ramirez", email: "a@example.com" } });
    assert.equal(out, "paid");
    const mail = net.emails.find((e) => /order/i.test(e.subject));
    assert.ok(mail, "a receipt was emailed");
    assert.match(mail.text, /First-Ever Holiday Sale/); assert.match(mail.text, /25% off your skincare/); assert.match(mail.text, /You saved \$50/);
    assert.equal((db.tables.rewards_ledger ?? []).filter((x) => x.delta > 0).length, 0);
    const alert = (db.tables.studio_alerts ?? []).map((a) => `${a.title} | ${a.body}`).join("\n");
    assert.match(alert, /Holiday sale 25% off \(saved \$50\)/);
  } finally { Date.now = realNow; }
});
await test("an order with no holiday lines has no holiday note", () => { assert.equal(O.holidayOf({ items: [{ id: "x", qty: 1, price_cents: 100 }] }), null); });

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
