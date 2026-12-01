// Test for the memberships' 15% off add-ons and other services booked the same visit (Dec 1 2026):
//   - Glow members get 15% off the rest of the visit (add-ons, other services; never ProCell or a medium-depth peel)
//   - Glow Premium members get none: its facial already includes up to 3 upgrades
//   - a Premium member's visit is priced exactly as the facial plus the extras at regular price
//
// It runs the real server code (functions/_shared/membership.ts and bookings.ts → priceVisit) under Node,
// with a fake database. Nothing real is touched.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-membership-extras.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb } from "./test-policy/mock.mjs";

globalThis.Deno = { env: { get: () => undefined }, serve: () => {} };
const M = await import("../functions/_shared/membership.ts");
const B = await import("../functions/_shared/bookings.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};

const member = (plan, email) => ({ id: "m-" + plan, email, plan, status: "active", credits: 1, created_at: new Date().toISOString() });
const visit = (db, email, services, reward) => B.priceVisit(db, { services, date: "2027-03-02", start: 600, email, signedIn: true, reward });

console.log("the plans' add-on discount");
await test("Glow has 15%, Glow Premium has none, an unknown plan has none", () => {
  assert.equal(M.extrasFor({ plan: "glow" }), 0.15);
  assert.equal(M.extrasFor({ plan: "ageless" }), 0, "Glow Premium (plan id ageless) must not get the add-on discount");
  assert.equal(M.extrasFor({ plan: "nope" }), 0);
  assert.equal(M.extrasFor(null), 0);
});

console.log("pricing a member's visit");
await test("Glow: the Custom Facial is covered and the Refresh Peel booked with it is 15% off", async () => {
  const db = makeDb({ memberships: [member("glow", "g@example.com")], site_settings: [] });
  const q = await visit(db, "g@example.com", ["lumevina-custom-facial", "refresh-peel"]);
  assert.equal(q.ok, true, JSON.stringify(q));
  assert.equal(q.covered, "lumevina-custom-facial");
  assert.equal(q.extras_off_cents, Math.round(23000 * 0.15), "15% of the $230 Refresh Peel");
});
await test("Glow Premium: the Glow Premium Facial is covered and the same Refresh Peel is full price", async () => {
  const db = makeDb({ memberships: [member("ageless", "p@example.com")], site_settings: [] });
  const q = await visit(db, "p@example.com", ["glow-premium-facial", "refresh-peel"]);
  assert.equal(q.ok, true, JSON.stringify(q));
  assert.equal(q.covered, "glow-premium-facial");
  assert.equal(q.extras_off_cents, 0, "no add-on discount on Glow Premium");
  assert.notEqual(q.reward, "member", "the member discount isn't what applies to a Premium visit");
  // with no other reward picked (a signed-in first booking would otherwise take the $10 welcome reward), the peel is full price
  const plain = await visit(db, "p@example.com", ["glow-premium-facial", "refresh-peel"], "none");
  assert.equal(plain.total_cents ?? plain.total, 23000, "they pay the peel at its regular price");
});
await test("Glow Premium still isn't discounted on other services (a wax) the same visit", async () => {
  const db = makeDb({ memberships: [member("ageless", "p@example.com")], site_settings: [] });
  const q = await visit(db, "p@example.com", ["glow-premium-facial", "brazilian-wax"]);
  assert.equal(q.ok, true, JSON.stringify(q));
  assert.equal(q.extras_off_cents, 0);
});
await test("Glow: ProCell booked the same visit is never discounted", async () => {
  const db = makeDb({ memberships: [member("glow", "g@example.com")], site_settings: [] });
  const q = await visit(db, "g@example.com", ["lumevina-custom-facial", "procell-microchanneling"]);
  assert.equal(q.ok, true, JSON.stringify(q));
  assert.equal(q.extras_off_cents, 0, "ProCell is outside the memberships");
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
