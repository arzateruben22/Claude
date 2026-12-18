// Tests for the visit's own forms in the booking emails (Dec 18 2026). Clients filled in the general pre-visit form from
// the booking emails and thought they'd done "the form", while the visit's consent (a peel's...) was never sent.
// Now the confirmation, reminder and 24-hour emails link the forms the visit still needs, made as requests for the booking.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-visit-forms.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com" };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: () => {} };
const net = makeNet();
console.error = () => {};
const { sendBookingMessage } = await import("../functions/_shared/bookings.ts");
const { visitForms } = await import("../functions/_shared/form-requests.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const PEEL = "light-chemical-peel";
const q = [{ id: "ok", type: "agree", label: "I agree", required: true }];
const settings = (over = {}) => ({ key: "service_settings", value: {
  forms: [
    { id: "peel-consent", title: "Chemical Peel Consent", kind: "consent", sign: true, version: 1, status: "live", questions: q },
    { id: "model-release", title: "Model Release", kind: "waiver", sign: true, version: 1, status: "live", declinable: true, questions: q },
    { id: "procell-consent", title: "ProCell Consent", kind: "consent", sign: true, version: 1, status: "live", everyVisit: true, questions: q },
    ...(over.forms ?? []),
  ],
  formsFor: { [PEEL]: ["peel-consent", "model-release"], "procell-microchanneling": ["procell-consent"], ...(over.formsFor ?? {}) },
} });
const booking = (over = {}) => ({ id: "11111111-1111-1111-1111-111111111111", manage_token: "a".repeat(32), status: "held", guest_email: "joanna@example.com", guest_name: "Joanna Camargo",
  services: [PEEL], date: "2026-12-20", start_min: 600, dur_min: 60, paid_cents: 0, ...over });
const setup = (tables = {}) => { globalThis.__db = makeDb({ site_settings: [settings()], form_requests: [], form_responses: [], intake_forms: [], ...tables }); net.emails.length = 0; return globalThis.__db; };

console.log("\nVisit forms in the booking emails");
await test("a peel booking, nothing signed: the confirmation links the peel consent (a request for this booking), not the pre-visit form", async () => {
  const db = setup();
  await sendBookingMessage(db, booking(), "confirmed");
  const e = net.emails.find((x) => x.to === "joanna@example.com");
  assert.ok(e, "emailed");
  assert.match(e.html, /Chemical Peel Consent/);
  assert.match(e.html, /#form=[0-9a-f]{32}/);
  assert.match(e.html, /Sign my form/);
  assert.ok(!/\?intake=1/.test(e.html), "no general pre-visit form link");
  assert.ok(!/Model Release/.test(e.html), "optional forms stay hers to send");
  const { data } = await db.from("form_requests").select("*").eq("email", "joanna@example.com");
  assert.equal(data.length, 1); assert.equal(data[0].form_id, "peel-consent"); assert.equal(data[0].booking_id, booking().id); assert.equal(data[0].for_date, "2026-12-20");
});
await test("a second email for the same visit reuses the open request (no duplicate)", async () => {
  const db = setup();
  await sendBookingMessage(db, booking(), "confirmed");
  await sendBookingMessage(db, booking(), "reminder");
  const { data } = await db.from("form_requests").select("*").eq("email", "joanna@example.com");
  assert.equal(data.length, 1);
  const links = net.emails.map((x) => (x.html.match(/#form=([0-9a-f]{32})/) || [])[1]);
  assert.equal(links[0], links[1]);
});
await test("a form Evelyn already sent (open) is linked, not sent again", async () => {
  const db = setup({ form_requests: [{ id: "r1", token: "b".repeat(32), batch: "c".repeat(32), email: "joanna@example.com", form_id: "peel-consent", form_title: "Chemical Peel Consent",
    booking_id: null, created_at: new Date().toISOString(), signed_at: null, declined_at: null }] });
  await sendBookingMessage(db, booking(), "confirmed");
  assert.match(net.emails[0].html, /#form=c{32}/);
  const { data } = await db.from("form_requests").select("*").eq("email", "joanna@example.com");
  assert.equal(data.length, 1);
});
await test("already signed at this version: no forms block, the usual pre-visit line instead", async () => {
  const db = setup({ form_responses: [{ id: "x", email: "joanna@example.com", form_id: "peel-consent", form_version: 1, signed_at: "2026-11-01T00:00:00Z" }] });
  await sendBookingMessage(db, booking(), "confirmed");
  assert.ok(!/#form=/.test(net.emails[0].html)); assert.match(net.emails[0].html, /\?intake=1/);
  assert.equal(await visitForms(db, booking()), null);
});
await test("a newer version of the form: asked again", async () => {
  const db = setup({ form_responses: [{ id: "x", email: "joanna@example.com", form_id: "peel-consent", form_version: 1, signed_at: "2026-11-01T00:00:00Z" }] });
  globalThis.__db = makeDb({ site_settings: [{ key: "service_settings", value: { ...settings().value, forms: settings().value.forms.map((f) => f.id === "peel-consent" ? { ...f, version: 2 } : f) } }],
    form_requests: [], form_responses: [{ id: "x", email: "joanna@example.com", form_id: "peel-consent", form_version: 1, signed_at: "2026-11-01T00:00:00Z" }], intake_forms: [] });
  const v = await visitForms(globalThis.__db, booking());
  assert.deepEqual(v.titles, ["Chemical Peel Consent"]);
});
await test("a form asked every visit (ProCell): signed for an earlier visit still counts as needed for this one", async () => {
  const db = setup({ form_responses: [{ id: "x", email: "joanna@example.com", form_id: "procell-consent", form_version: 1, booking_id: "old", for_booking: "old", signed_at: "2026-11-01T00:00:00Z" }] });
  const v = await visitForms(db, booking({ services: ["procell-microchanneling"] }));
  assert.deepEqual(v?.titles, ["ProCell Consent"]);
});
await test("the 24-hour pre-visit email becomes 'please sign' when forms are left", async () => {
  const db = setup();
  await sendBookingMessage(db, booking(), "form_reminder");
  assert.match(net.emails[0].subject, /please sign your Chemical Peel Consent/);
  assert.ok(!/\?intake=1/.test(net.emails[0].html));
});
await test("a visit with no forms set: unchanged (pre-visit form line)", async () => {
  const db = setup();
  await sendBookingMessage(db, booking({ services: ["lumevina-custom-facial"] }), "confirmed");
  assert.match(net.emails[0].html, /\?intake=1/); assert.ok(!/#form=/.test(net.emails[0].html));
});
await test("cancelled and moved emails never make requests", async () => {
  const db = setup();
  await sendBookingMessage(db, booking(), "cancelled", { kind: "in_time" });
  const { data } = await db.from("form_requests").select("*").eq("email", "joanna@example.com");
  assert.equal(data.length, 0);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
