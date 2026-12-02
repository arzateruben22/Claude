// Test for the server's price list after the Facials rewrite (Dec 1 2026):
//   - the new lines and prices (New Clients Start Here $220 / from $250, 70 min; Custom Facial $200 / from $230; Glow Premium $310, 90 min)
//   - the Ageless Grace Facial's three ids are still known (so an older booking or certificate reads its name and price) but not offered
//   - the referral's facial list and the gift certificate list don't include it
//   - a visit prices from the real catalog; a retired id is refused for a new booking
//   - every facial takes a $50 deposit (Dec 1 2026), mandatory for a non-member, waived for a member, and still Evelyn's to change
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

console.log("the facial deposit (Dec 1 2026)");
const FACIAL_IDS = ["new-client-consultation", "new-client-dermaplaning", "lumevina-custom-facial", "custom-facial-dermaplaning", "glow-premium-facial"];
const member = (plan, email) => ({ id: "m-" + plan, email, plan, status: "active", credits: 1, created_at: new Date().toISOString() });
const visit = (db, email, services, signedIn = true, reward = "none") => B.priceVisit(db, { services, date: "2027-03-02", start: 600, email, signedIn, reward });
await test("every facial option carries a $50 deposit in the server's catalog; peels $50, ProCell $100, and the after-hours fee none (Evelyn, Dec 2 2026)", () => {
  for (const id of FACIAL_IDS) assert.equal(C.CATALOG[id].deposit_cents, 5000, id);
  for (const id of ["refresh-peel", "corrective-peel"]) assert.equal(C.CATALOG[id].deposit_cents, 5000, id);
  for (const id of ["procell-microchanneling", "procell-acne-scars-1"]) assert.equal(C.CATALOG[id].deposit_cents, 10000, id);
  assert.equal(C.CATALOG["after-hours-facial"].deposit_cents, 0);
});
await test("a guest booking any facial owes the $50 deposit", async () => {
  const db = makeDb({ memberships: [], site_settings: [] });
  for (const id of FACIAL_IDS) {
    const v = await visit(db, "guest@example.com", [id], false);
    assert.equal(v.ok, true, id);
    assert.equal(v.deposit_cents, 5000, id);
  }
});
await test("a signed-in client who isn't a member owes it too", async () => {
  const db = makeDb({ memberships: [], site_settings: [] });
  const v = await visit(db, "client@example.com", ["lumevina-custom-facial"], true);
  assert.equal(v.deposit_cents, 5000);
});
await test("a Glow member books the Custom Facial with no deposit, and so does a Glow Premium member the Glow Premium Facial", async () => {
  const g = await visit(makeDb({ memberships: [member("glow", "g@example.com")], site_settings: [] }), "g@example.com", ["lumevina-custom-facial"]);
  assert.equal(g.deposit_cents, 0);
  const p = await visit(makeDb({ memberships: [member("ageless", "p@example.com")], site_settings: [] }), "p@example.com", ["glow-premium-facial"]);
  assert.equal(p.deposit_cents, 0);
});
await test("a member's second facial that month (not covered) still has no deposit", async () => {
  const db = makeDb({ memberships: [member("glow", "g@example.com")], site_settings: [] });
  const two = await visit(db, "g@example.com", ["lumevina-custom-facial", "new-client-consultation"]);
  assert.equal(two.deposit_cents, 0);
});
await test("the same facial viewed as a guest by someone who is a member but not signed in: the deposit is asked until they sign in", async () => {
  const db = makeDb({ memberships: [member("glow", "g@example.com")], site_settings: [] });
  const v = await visit(db, "g@example.com", ["lumevina-custom-facial"], false);
  assert.equal(v.deposit_cents, 5000);
});
await test("a deposit never exceeds the total (a $0 visit asks nothing)", async () => {
  const db = makeDb({ memberships: [member("ageless", "p@example.com")], site_settings: [] });
  const v = await visit(db, "p@example.com", ["glow-premium-facial"]);
  assert.equal(v.total_cents, 0);
  assert.equal(v.deposit_cents, 0);
});
await test("Evelyn can still change it from the dashboard: her $0 or $75 for a facial overrides the menu's $50", async () => {
  const set = (dollars) => makeDb({ memberships: [], site_settings: [{ key: "service_settings", value: { deposits: { "lumevina-custom-facial": dollars } } }] });
  assert.equal((await visit(set(0), "guest@example.com", ["lumevina-custom-facial"], false)).deposit_cents, 0);
  assert.equal((await visit(set(75), "guest@example.com", ["lumevina-custom-facial"], false)).deposit_cents, 7500);
});
await test("a facial with an acne treatment sums the deposits for a guest: $50 + $30", async () => {
  const db = makeDb({ memberships: [], site_settings: [] });
  const v = await visit(db, "guest@example.com", ["lumevina-custom-facial", "monthly-acne-treatment"], false);
  assert.equal(v.deposit_cents, 8000);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
