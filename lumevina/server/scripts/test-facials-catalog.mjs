// Test for the server's price list after the Facials rewrite (Dec 1 2026):
//   - the new lines and prices (New Clients Start Here $220 / from $250, 70 min; Custom Facial $200 / from $230; Glow Premium $310, 90 min)
//   - the Ageless Grace Facial's three ids are still known (so an older booking or certificate reads its name and price) but not offered
//   - the referral's facial list and the gift certificate list don't include it
//   - a visit prices from the real catalog; a retired id is refused for a new booking
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-facials-catalog.mjs   (from lumevina/)

import assert from "node:assert/strict";
import fs from "node:fs";
import { makeDb } from "./test-policy/mock.mjs";

globalThis.Deno = { env: { get: () => undefined }, serve: () => {} };
const C = await import("../functions/_shared/catalog.ts");
const B = await import("../functions/_shared/bookings.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};

console.log("the new Facials lines");
await test("New Clients Start Here: $220 for 60 min; with dermaplaning $250 and a 90-minute calendar block (70 min, in 30-minute steps)", () => {
  assert.equal(C.CATALOG["new-client-consultation"].price_cents, 22000);
  assert.equal(C.CATALOG["new-client-consultation"].dur_min, 60);
  assert.equal(C.CATALOG["new-client-dermaplaning"].price_cents, 25000);
  assert.equal(C.CATALOG["new-client-dermaplaning"].dur_min, 90);
  assert.equal(C.CATALOG["new-client-dermaplaning"].name, "New Clients Start Here + Dermaplaning");
});
await test("Custom Facial $200, with dermaplaning $230", () => {
  assert.equal(C.CATALOG["lumevina-custom-facial"].price_cents, 20000);
  assert.equal(C.CATALOG["custom-facial-dermaplaning"].price_cents, 23000);
});
await test("Glow Premium Facial $310, 90 minutes, bookable", () => {
  assert.equal(C.CATALOG["glow-premium-facial"].price_cents, 31000);
  assert.equal(C.CATALOG["glow-premium-facial"].dur_min, 90);
  assert.equal(C.CATALOG["glow-premium-facial"].offered, true);
});
await test("the After-Hours Appointment is $50 and is not bookable online (she confirms it first)", () => {
  assert.equal(C.CATALOG["after-hours-facial"].name, "After-Hours Appointment");
  assert.equal(C.CATALOG["after-hours-facial"].price_cents, 5000);
  assert.equal(C.CATALOG["after-hours-facial"].offered, false);
});

console.log("the Ageless Grace Facial is retired, not forgotten");
await test("all three ids are still in the catalog with their old names and prices, and none is offered", () => {
  const want = { "ageless-grace-facial": [24000, "Ageless Grace Facial"], "ageless-grace-dermaplaning": [28000, "Ageless Grace Facial + Dermaplaning"], "ageless-grace-peel": [31000, "Ageless Grace Facial + Dermaplaning + Custom Chemical Peel"] };
  for (const [id, [cents, name]] of Object.entries(want)) {
    assert.equal(C.CATALOG[id].price_cents, cents, id);
    assert.equal(C.CATALOG[id].name, name, id);
    assert.equal(C.CATALOG[id].offered, false, id);
  }
});
await test("the referral's list of facials has the three current ones and none of the retired", () => {
  assert.deepEqual([...C.FACIALS].sort(), ["custom-facial-dermaplaning", "glow-premium-facial", "lumevina-custom-facial", "new-client-consultation", "new-client-dermaplaning"]);
});
await test("the gift certificate list in create-checkout has no Ageless Grace and every entry is a bookable facial", () => {
  const src = fs.readFileSync(new URL("../functions/create-checkout/index.ts", import.meta.url), "utf8");
  const list = JSON.parse(/const GIFT_FACIALS = (\[[^\]]*\])/.exec(src)[1]);
  assert.deepEqual(list, ["new-client-consultation", "lumevina-custom-facial", "glow-premium-facial"]);
  for (const id of list) assert.equal(C.CATALOG[id].offered, true, id);
});

console.log("pricing a visit");
await test("a Glow Premium Facial visit prices at $310 for a guest", async () => {
  const db = makeDb({ memberships: [], site_settings: [] });
  const v = await B.priceVisit(db, { services: ["glow-premium-facial"], date: "2027-03-02", start: 600, email: "guest@example.com", signedIn: false, reward: "none" });
  assert.equal(v.total_cents, 31000);
});
await test("an Ageless Grace id can't be booked any more (the visit is refused), though its name is still known for older bookings", async () => {
  const db = makeDb({ memberships: [], site_settings: [] });
  const v = await B.priceVisit(db, { services: ["ageless-grace-facial"], date: "2027-03-02", start: 600, email: "guest@example.com", signedIn: false, reward: "none" });
  assert.equal(v.ok, false);
  assert.equal(v.reason, "services");
  assert.equal(C.CATALOG["ageless-grace-facial"].name, "Ageless Grace Facial");
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
