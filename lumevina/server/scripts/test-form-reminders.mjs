// Tests for the "please sign your forms" emails (Dec 9 2026): 24 hours and 3 hours before a visit, only while forms
// Evelyn sent are still unsigned. Runs the real client-reminders job under Node with a fake database and email.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-form-reminders.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const KEY = "test-cron-key-0123456789";
const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com", CRON_KEY: KEY, STUDIO_KEY: KEY };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
const net = makeNet();
console.error = () => {};
await import("../functions/client-reminders/index.ts");
const [cron] = handlers;

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const LA = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const at = (ms) => { const p = Object.fromEntries(LA.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, start_min: Math.floor((+p.hour * 60 + +p.minute) / 30) * 30 }; };
const H = 3600e3;
let seq = 0;
const booking = (slot) => ({ id: `b${++seq}`, manage_token: "a".repeat(32), status: "held", guest_email: "client@example.com", guest_name: "Sofia Ramirez",
  services: ["lumevina-custom-facial"], dur_min: 60, paid_cents: 0, sms_ok: false, ...slot });
const request = (over = {}) => ({ id: `r${++seq}`, token: "t".repeat(31) + seq % 10, batch: "c".repeat(32), email: "client@example.com", form_id: "procell-consent",
  form_title: "ProCell Consent", booking_id: null, created_at: new Date().toISOString(), signed_at: null, declined_at: null, ...over });
const run = async (b, reqs, sentBefore = []) => {
  globalThis.__db = makeDb({ bookings: [b], form_requests: reqs, sent_messages: sentBefore });
  net.emails.length = 0;
  const r = await cron(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": KEY }, body: "{}" }));
  return { j: await r.json(), emails: net.emails.filter((e) => e.to === "client@example.com") };
};
const forms = (emails) => emails.filter((e) => /sign your/i.test(e.subject));

console.log("\nForm reminders");
await test("24 hours before, an unsigned consent form: one email with the form and its link", async () => {
  const b = booking(at(Date.now() + 21.5 * H));
  const { j, emails } = await run(b, [request()]);
  const f = forms(emails);
  assert.equal(f.length, 1, "one forms email"); assert.equal(j.forms_24h, 1);
  assert.match(f[0].subject, /Before tomorrow.*ProCell Consent/);
  assert.ok(!emails.some((e) => /pre-visit form/i.test(e.subject)), "the usual pre-visit form reminder isn't sent on top");
});
await test("3 hours before, still unsigned: the second email", async () => {
  const b = booking(at(Date.now() + 3.4 * H));
  const { j, emails } = await run(b, [request()]);
  assert.equal(forms(emails).length, 1); assert.equal(j.forms_3h, 1);
  assert.match(forms(emails)[0].subject, /Today's visit/);
});
await test("everything signed (or declined, or optional): no forms email", async () => {
  const b = booking(at(Date.now() + 21.5 * H));
  const { emails } = await run(b, [request({ signed_at: new Date().toISOString() }), request({ declined_at: new Date().toISOString() })]);
  assert.equal(forms(emails).length, 0);
});
await test("a form sent for a different visit, or long ago, doesn't count", async () => {
  const b = booking(at(Date.now() + 21.5 * H));
  const { emails } = await run(b, [request({ booking_id: "other" }), request({ created_at: new Date(Date.now() - 90 * 24 * H).toISOString() })]);
  assert.equal(forms(emails).length, 0);
});
await test("each goes once: already sent this visit, not again", async () => {
  const b = booking(at(Date.now() + 3.4 * H));
  const db = makeDb({ bookings: [b], form_requests: [request()], sent_messages: [] }); globalThis.__db = db;
  const real = db.from.bind(db);
  db.from = (t) => { const q = real(t); if (t !== "sent_messages") return q; const ins = q.insert.bind(q);
    q.insert = (row) => db.tables.sent_messages.some((m) => m.kind === row.kind && m.ref === row.ref) ? Promise.resolve({ error: { code: "23505" } }) : ins(row); return q; };
  net.emails.length = 0;
  for (let i = 0; i < 2; i++) await cron(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": KEY }, body: "{}" }));
  assert.equal(forms(net.emails.filter((e) => e.to === "client@example.com")).length, 1);
});
await test("outside the two windows (2 days out, or 1 hour out): nothing", async () => {
  for (const h of [48.5, 1.2]) { const { emails } = await run(booking(at(Date.now() + h * H)), [request()]); assert.equal(forms(emails).length, 0, `${h}h`); }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
