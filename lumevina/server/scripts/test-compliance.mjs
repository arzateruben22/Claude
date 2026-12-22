// Marketing emails carry the mailing address and a stop link; members get their terms when they join and once a year (Dec 22 2026).
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-compliance.mjs   (from lumevina/)
import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
const KEY = "local-cron-words-for-tests";
const env = { RESEND_API_KEY: "re_x", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com", SUPABASE_URL: "https://db.example.com", CRON_KEY: KEY, STUDIO_KEY: KEY };
let cron; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => { cron = fn; } };
const net = makeNet(); const realFetch = globalThis.fetch;
await import("../functions/client-reminders/index.ts");
const M = await import("../functions/_shared/membership.ts"), C = await import("../functions/_shared/contacts.ts");
let passed = 0, failed = 0;
const test = async (n, fn) => { net.emails.length = 0; try { await fn(); passed++; console.log("  ✓", n); } catch (e) { failed++; console.log("  ✗", n, "\n     ", String(e.stack ?? e).split("\n").slice(0, 5).join("\n      ")); } };
// the mock has no .not(): chain through it
const db = (seed) => { const d = makeDb(seed), f = d.from; d.from = (t) => { const b = f(t); b.not = () => b; return b; }; d.from("x"); const f2 = d.from; d.from = (t) => { const b = f2(t); if (t === "sent_messages") { const ins = b.insert; b.insert = (r) => { if ((d.tables.sent_messages ?? []).some((x) => x.kind === r.kind && x.ref === r.ref)) return Promise.resolve({ error: { code: "23505" } }); return ins(r); }; } return b; }; return d; };
const run = async (d) => { globalThis.__db = d; const r = await cron(new Request("https://x.test", { method: "POST", headers: { "x-studio-key": KEY }, body: "{}" })); assert.equal(r.status, 200); };
const ago = (n) => new Date(Date.now() - n * 864e5).toISOString();
const member = (days, over = {}) => ({ id: "m1", email: "bea@example.com", name: "Bea Lane", plan: "glow", status: "active", price_cents: 17500, started_at: ago(days), min_ends_at: ago(days - 91), next_bill_at: ago(-10), ...over });

await test("the marketing footer has the address and the stop link; MAIL_ADDRESS changes it", async () => {
  let f = await C.marketingFooter("bea@example.com"); assert.match(f, /21515 Vanowen St, Canoga Park, CA 91303/); assert.match(f, /client-prefs\?e=bea%40example\.com&amp;t=[0-9a-f]{32}/);
  env.MAIL_ADDRESS = "PO Box 1, Woodland Hills, CA 91365"; f = await C.marketingFooter("bea@example.com"); assert.match(f, /PO Box 1/); assert.doesNotMatch(f, /Vanowen/); delete env.MAIL_ADDRESS;
});
await test("the running-low email really ends with it", async () => {
  await run(db({ orders: [{ id: "o1", status: "paid", email: "bea@example.com", name: "Bea", items: [{ id: "a", name: "Cleanser", qty: 1 }], paid_at: ago(62) }], contacts: [{ email: "bea@example.com", email_ok: true }] }));
  const e = net.emails.find((x) => /Vanowen/.test(x.html)); assert.ok(e, JSON.stringify(net.emails.map((x) => x.subject))); assert.match(e.text, /Stop these emails/);
});
await test("a new member gets their terms once: price, billing date, minimum, renewal, how to cancel", async () => {
  const d = db({ memberships: [], contacts: [] });
  globalThis.fetch = async (u, i) => String(u).includes("/subscriptions/") ? { ok: true, status: 200, json: async () => ({ id: "sub_1", metadata: { plan: "glow", email: "bea@example.com", name: "Bea Lane" }, start_date: Date.now() / 1000, current_period_end: Date.now() / 1000 + 30 * 86400, customer: "cus_1", items: { data: [{ price: { unit_amount: 17500 } }] } }) } : realFetch(u, i);
  await M.ensureMembership(d, "sub_1"); await M.ensureMembership(d, "sub_1"); globalThis.fetch = realFetch;
  assert.equal(net.emails.length, 1); const t = net.emails[0]; assert.equal(t.to, "bea@example.com");
  for (const r of [/\$175 a month/, /Next billing date/, /3 months, through/, /Every month until you cancel/, /To cancel/]) assert.match(t.text, r);
});
await test("once a year: at one year yes, twice the same day no, at 11 months no, someone leaving no", async () => {
  const d = db({ memberships: [member(370)] }); await run(d); await run(d); assert.equal(net.emails.filter((e) => /yearly membership/.test(e.subject)).length, 1); assert.match(net.emails[0].text, /month to month now/);
  net.emails.length = 0; await run(db({ memberships: [member(330)] })); await run(db({ memberships: [member(400, { status: "cancelling" })] })); assert.equal(net.emails.length, 0);
});
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
