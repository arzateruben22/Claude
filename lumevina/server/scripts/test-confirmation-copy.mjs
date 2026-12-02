// Tests for Evelyn's Dec 2 2026 booking messages:
//   - every facial booking confirmation reminds the client to pause their actives at least 3 days before the visit, or longer if she has said so
//   - a confirmation for something that isn't a facial (a wax) doesn't carry it
//   - the 24-hour message asks the client to complete the pre-visit form, or update their answers if anything has changed, with the form link
//
// It runs the real server code (functions/_shared/bookings.ts) under Node, with a fake database and a fake email service.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-confirmation-copy.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com", STRIPE_SECRET_KEY: "sk_test_x" };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: () => {} };
const net = makeNet();
const B = await import("../functions/_shared/bookings.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};

const booking = (services, over = {}) => ({
  id: "b1", manage_token: "a".repeat(32), status: "held", guest_email: "client@example.com", guest_name: "Sofia Ramirez", services, dur_min: 60,
  paid_cents: 5000, deposit_cents: 5000, total_cents: 20000, stripe_customer: "cus_1", payment_method: "pm_1", card_label: "Visa •••• 4242",
  membership_id: null, phone: null, sms_ok: false, reschedule_count: 0, google_event_id: null, first_bonus: false, date: "2026-12-10", start_min: 660, ...over,
});
const send = async (b, kind, tables = {}) => {
  net.emails.length = 0;
  const db = makeDb({ bookings: [b], ...tables });
  globalThis.__db = db;
  await B.sendBookingMessage(db, b, kind);
  return net.emails[0];
};
const ACTIVES = /pause your actives \(retinol, acids and similar\) at least 3 days before your visit, or longer if Evelyn has instructed you to\./;

console.log("\nThe confirmation");
await test("a facial's confirmation reminds the client to pause their actives at least 3 days before, or longer if Evelyn has said so", async () => {
  for (const id of ["new-client-consultation", "lumevina-custom-facial", "glow-premium-facial", "custom-facial-dermaplaning", "new-client-dermaplaning"]) {
    const mail = await send(booking([id]), "confirmed");
    assert.match(mail.text, ACTIVES, id);
    assert.match(mail.text, /Before your facial:/, id);
  }
});
await test("a Brazilian wax's confirmation doesn't carry it", async () => {
  const mail = await send(booking(["brazilian-wax"]), "confirmed");
  assert.doesNotMatch(mail.text, /pause your actives/);
});
await test("a facial booked with a wax still carries it", async () => {
  const mail = await send(booking(["lumevina-custom-facial", "brazilian-wax"]), "confirmed");
  assert.match(mail.text, ACTIVES);
});

console.log("\nThe day-before form reminder");
await test("it asks the client to complete the pre-visit form, or update their answers if anything has changed, and links the form", async () => {
  const mail = await send(booking(["lumevina-custom-facial"]), "form_reminder");
  assert.equal(mail.subject, "Before your visit: your pre-visit form");
  assert.match(mail.text, /Please complete your pre-visit form, or update your answers if anything has changed\./);
  assert.match(mail.text, /Complete my pre-visit form/);
  assert.match(mail.text, ACTIVES);
});
await test("a client with a form on file is asked to update it", async () => {
  const mail = await send(booking(["lumevina-custom-facial"]), "form_reminder", { intake_forms: [{ email: "client@example.com" }] });
  assert.match(mail.text, /Update my pre-visit form/);
  assert.doesNotMatch(mail.text, /Complete my pre-visit form/);
});
await test("for a wax the form reminder doesn't mention actives", async () => {
  const mail = await send(booking(["brazilian-wax"]), "form_reminder");
  assert.match(mail.text, /update your answers if anything has changed/);
  assert.doesNotMatch(mail.text, /pause your actives/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
