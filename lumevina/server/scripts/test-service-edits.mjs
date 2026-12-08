// Evelyn's Services editor on the server (Dec 2 2026): her price, length and hidden switch reach CATALOG, so the booking is
// priced and blocked with hers; a service she hasn't touched keeps the menu's, and resetting puts the menu's back.
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-service-edits.mjs   (from lumevina/)
import assert from "node:assert/strict";
import { makeDb } from "./test-policy/mock.mjs";
globalThis.Deno = { env: { get: () => undefined }, serve: () => {} };
const { CATALOG } = await import("../functions/_shared/catalog.ts");
const S = await import("../functions/_shared/service-settings.ts");
let passed = 0, failed = 0;
const test = async (n, f) => { try { await f(); passed++; console.log("  ✓", n); } catch (e) { failed++; console.log("  ✗", n, "\n     ", e.message); } };
const load = (value) => S.loadServiceSettings(makeDb({ site_settings: [{ key: "service_settings", value }] }));
await test("her price and length are what the server uses (75 min books a 90-minute block)", async () => {
  await load({ services: { "lumevina-custom-facial": { price: 215, min: 75 } } });
  assert.equal(CATALOG["lumevina-custom-facial"].price_cents, 21500);
  assert.equal(CATALOG["lumevina-custom-facial"].dur_min, 90);
  assert.equal(CATALOG["brazilian-wax"].price_cents, 7000);   // her Studio price, Dec 8
});
await test("a hidden service can't be booked online", async () => {
  await load({ services: { "brazilian-wax": { hidden: true } } });
  assert.equal(CATALOG["brazilian-wax"].offered, false);
  assert.equal(CATALOG["lumevina-custom-facial"].price_cents, 20000, "the earlier change is gone once it isn't saved");
});
await test("nothing saved: the menu's own prices, lengths and switches", async () => {
  await load({});
  assert.equal(CATALOG["brazilian-wax"].offered, true);
  assert.equal(CATALOG["new-client-consultation"].price_cents, 25000);
});
await test("nonsense is ignored (unknown service, negative price, 2-minute visit)", async () => {
  const s = S.cleanServiceSettings({ services: { nope: { price: 5 }, "brazilian-wax": { price: -4, min: 2 } } });
  assert.deepEqual(s.services, {});
});
await test("her name for a service is what emails and the calendar say; a heading's wording is kept", async () => {
  const st = await load({ services: { "brazilian-wax": { name: "Brazilian" }, "new-client-menu": { desc: "Start here." } } });
  assert.equal(CATALOG["brazilian-wax"].name, "Brazilian");
  assert.equal(st.services["new-client-menu"].desc, "Start here.");
  await load({});
  assert.equal(CATALOG["brazilian-wax"].name, "Brazilian Wax");
});
await test("a service she added is in the catalog with her price, length and deposit; taking it off removes it", async () => {
  await load({ added: [{ id: "x-lip-treatment-a1b2", sector: "facials", name: "Hydrating Lip Treatment", price: 45, min: 30, deposit: 20 }] });
  assert.deepEqual(CATALOG["x-lip-treatment-a1b2"], { name: "Hydrating Lip Treatment", price_cents: 4500, dur_min: 30, deposit_cents: 2000, offered: true });
  await load({ added: [{ id: "x-lip-treatment-a1b2", sector: "facials", name: "Hydrating Lip Treatment", price: 45, min: 30, deposit: 20 }], services: { "x-lip-treatment-a1b2": { price: 50 } } });
  assert.equal(CATALOG["x-lip-treatment-a1b2"].price_cents, 5000);
  await load({});
  assert.equal(CATALOG["x-lip-treatment-a1b2"], undefined);
});
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
