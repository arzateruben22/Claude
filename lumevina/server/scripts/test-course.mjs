// Tests for selling Skin School (Dec 14 2026): functions/course (offer, enroll, status, lesson) and the webhook's
// "course" branch (enrollment, receipt, refunds), against stand-ins for the database, Stripe and email.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-course.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon", STRIPE_SECRET_KEY: "sk_test_x",
  STRIPE_WEBHOOK_SECRET: "whsec_test", SITE_URL: "https://lumevina.com", RESEND_API_KEY: "re_x", OWNER_EMAIL: "owner@example.com" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => handlers.push(h) };

let db;
const fresh = (seed = {}) => {
  db = makeDb({ site_settings: [{ key: "course", value: { open: true, price_cents: 9900, seats: 2, cohort: "first", access_days: 365, refund_days: 14 } }], course_enrollments: [], contacts: [], studio_alerts: [], request_log: [], ...seed });
  db.auth = { getUser: async (jwt) => ({ data: { user: jwt === "tok-ana" ? { email: "Ana@Example.com" } : jwt === "tok-bo" ? { email: "bo@example.com" } : null } }) };
  globalThis.__db = db;
};
fresh();
const net = makeNet();

await import("../functions/course/index.ts");
const course = handlers.pop();
await import("../functions/stripe-webhook/index.ts");
const webhook = handlers.pop();
const L = await import("../functions/course/lessons.ts");

const call = async (body, token) => {
  const res = await course(new Request("https://fn/course", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const hook = async (event) => {
  const payload = JSON.stringify({ livemode: false, ...event });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${payload}`).digest("hex");
  const res = await webhook(new Request("https://fn/stripe-webhook", { method: "POST", headers: { "stripe-signature": `t=${t},v1=${sig}` }, body: payload }));
  return { status: res.status, text: await res.text() };
};
const paid = (n, email, extra = {}) => ({ type: "checkout.session.completed", data: { object: { id: `cs_${n}`, mode: "payment", payment_status: "paid", amount_total: 9900,
  payment_intent: `pi_${n}`, customer: null, customer_details: { email }, metadata: { kind: "course", email, name: "Ana Ruiz", cohort: "first", access_days: "365" }, ...extra } } });

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { net.stripe.length = 0; net.emails.length = 0; await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.stack ?? e).split("\n").slice(0, 4).join("\n      ")); }
};

await test("the offer reports price, places left and refund window", async () => {
  fresh();
  const r = await call({ action: "offer" });
  assert.equal(r.status, 200);
  assert.deepEqual({ open: r.body.open, price: r.body.price_cents, left: r.body.seats_left, days: r.body.refund_days }, { open: true, price: 9900, left: 2, days: 14 });
});

await test("nothing sells while the offer is closed (the default with no setting)", async () => {
  fresh({ site_settings: [] });
  const r = await call({ action: "enroll", name: "Ana", email: "ana@example.com", agreed: true });
  assert.equal(r.status, 409); assert.equal(r.body.reason, "closed");
  assert.equal(net.stripe.length, 0);
});

await test("enroll opens a Stripe Checkout Session marked kind=course, like the shop's", async () => {
  fresh();
  const r = await call({ action: "enroll", name: "Ana Ruiz", email: "ANA@example.com", agreed: true, returnUrl: "https://lumevina.com/skin-school/?x=1" });
  assert.equal(r.status, 200); assert.ok(r.body.url);
  const s = net.stripe.find((x) => x.kind === "session").body;
  assert.equal(s.mode, "payment");
  assert.equal(s["metadata[kind]"], "course");
  assert.equal(s["metadata[email]"], "ana@example.com");
  assert.equal(s["line_items[0][price_data][unit_amount]"], "9900");
  assert.equal(s["allow_promotion_codes"], "true");
  assert.equal(s["payment_intent_data[metadata][kind]"], "course");
  assert.equal(s.success_url, "https://lumevina.com/skin-school/?enrolled=1");
});

await test("embedded: the in-site form gets a client secret path (ui_mode embedded, return_url)", async () => {
  fresh();
  await call({ action: "enroll", name: "Ana", email: "ana@example.com", agreed: true, embedded: true });
  const s = net.stripe.find((x) => x.kind === "session").body;
  assert.equal(s.ui_mode, "embedded"); assert.ok(s.return_url); assert.equal(s.success_url, undefined);
});

await test("PAY_LATER=off and STRIPE_TAX=on behave as on the shop", async () => {
  fresh(); env.PAY_LATER = "off"; env.STRIPE_TAX = "on";
  try {
    await call({ action: "enroll", name: "Ana", email: "ana@example.com", agreed: true });
    const s = net.stripe.find((x) => x.kind === "session").body;
    assert.equal(s["payment_method_types[0]"], "card");
    assert.equal(s["automatic_tax[enabled]"], "true");
    assert.equal(s.billing_address_collection, "required");
  } finally { delete env.PAY_LATER; delete env.STRIPE_TAX; }
});

await test("enroll refuses: bad email, no agreement, already enrolled", async () => {
  fresh({ course_enrollments: [{ email: "bo@example.com", status: "paid", cohort: "first", access_until: new Date(Date.now() + 864e5).toISOString() }] });
  assert.equal((await call({ action: "enroll", name: "X", email: "nope", agreed: true })).body.reason, "email");
  assert.equal((await call({ action: "enroll", name: "X", email: "x@example.com" })).body.reason, "terms");
  assert.equal((await call({ action: "enroll", name: "Bo", email: "bo@example.com", agreed: true })).body.reason, "already");
});

await test("a full group refuses new enrollments", async () => {
  const until = new Date(Date.now() + 864e5).toISOString();
  fresh({ course_enrollments: [{ email: "a@x.com", status: "paid", cohort: "first", access_until: until }, { email: "b@x.com", status: "paid", cohort: "first", access_until: until }] });
  assert.equal((await call({ action: "enroll", name: "C", email: "c@x.com", agreed: true })).body.reason, "full");
  assert.equal((await call({ action: "offer" })).body.open, false);
});

await test("the webhook records the enrollment once, emails the receipt and tells Evelyn", async () => {
  fresh();
  const a = await hook(paid(1, "ana@example.com"));
  assert.equal(a.text, "enrolled");
  const again = await hook(paid(1, "ana@example.com"));
  assert.equal(again.text, "already");
  assert.equal(db.tables.course_enrollments.length, 1);
  const e = db.tables.course_enrollments[0];
  assert.equal(e.email, "ana@example.com"); assert.equal(e.amount_cents, 9900); assert.equal(e.stripe_payment_intent, "pi_1");
  const days = (Date.parse(e.access_until) - Date.now()) / 864e5;
  assert.ok(days > 364 && days < 366);
  assert.ok(net.emails.some((m) => m.to === "ana@example.com" && /enrolled/i.test(m.subject) && /sign in/i.test(m.text)));
  assert.ok(db.tables.studio_alerts.some((x) => /Skin School enrollment/.test(x.title)));
  assert.ok(db.tables.contacts.some((c) => c.email === "ana@example.com"));
});

await test("an abandoned or failed payment leaves nothing behind", async () => {
  fresh();
  const r = await hook({ type: "checkout.session.expired", data: { object: { id: "cs_9", metadata: { kind: "course", email: "z@x.com" } } } });
  assert.equal(r.text, "ignored");
  assert.equal(db.tables.course_enrollments.length, 0);
});

await test("a full refund in Stripe ends access and frees the place; a part refund keeps it", async () => {
  fresh();
  await hook(paid(2, "ana@example.com"));
  const part = await hook({ type: "charge.refunded", data: { object: { id: "ch_2", payment_intent: "pi_2", amount: 9900, amount_refunded: 2000 } } });
  assert.match(part.text, /part refunded/);
  assert.equal(db.tables.course_enrollments[0].status, "paid");
  const full = await hook({ type: "charge.refunded", data: { object: { id: "ch_2", payment_intent: "pi_2", amount: 9900, amount_refunded: 9900 } } });
  assert.equal(full.text, "course refunded");
  assert.equal(db.tables.course_enrollments[0].status, "refunded");
  assert.equal((await call({ action: "status" }, "tok-ana")).body.enrolled, false);
});

await test("lessons open only for a signed-in, enrolled student in date", async () => {
  const ids = Object.keys(L.LESSONS);
  const id = ids[0] ?? "5-2";
  fresh();
  assert.equal((await call({ action: "lesson", id })).status, 401);
  assert.equal((await call({ action: "lesson", id }, "tok-bo")).status, ids.length ? 403 : 404);
  await hook(paid(3, "ana@example.com"));
  const r = await call({ action: "lesson", id }, "tok-ana");     // the sign-in email is upper case: matched anyway
  if (ids.length) { assert.equal(r.status, 200); assert.ok(r.body.html.length > 200); assert.ok(r.body.blocks); }
  db.tables.course_enrollments[0].access_until = new Date(Date.now() - 1000).toISOString();
  assert.equal((await call({ action: "lesson", id }, "tok-ana")).status, ids.length ? 403 : 404);
  assert.equal((await call({ action: "lesson", id: "nope" }, "tok-ana")).status, 404);
});

await test("a forged webhook is refused", async () => {
  const res = await webhook(new Request("https://fn/stripe-webhook", { method: "POST", headers: { "stripe-signature": "t=1,v1=00" }, body: JSON.stringify(paid(4, "x@x.com")) }));
  assert.equal(res.status, 400);
});

await test("Studio's payments list names it Skin School", async () => {
  const P = await import("../functions/_shared/payments.ts");
  assert.deepEqual(P.kindOf({ metadata: { kind: "course" }, description: "Skin School enrollment" }), { kind: "course", label: "Skin School" });
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
