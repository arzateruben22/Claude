// The holiday sale's dates, prices and rules: the server (functions/_shared/holiday.ts) and the website (js/holiday.js) must agree,
// and the California-time edges must fall exactly where Evelyn said (Dec 18 12:00 AM to Dec 21 / Dec 24 / Dec 31 11:59 PM).
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-holiday.mjs   (from lumevina/)
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const S = await import("../functions/_shared/holiday.ts");
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL("../../js/holiday.js", import.meta.url), "utf8"), ctx);
const C = ctx.window.LumevinaHoliday;
let passed = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("  ✓", name); } catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); } };
const T = (s) => Date.parse(s);   // California is UTC-8 in December: 8:00 UTC is midnight

console.log("\nThe server and the website say the same thing");
await test("same dates, amounts and prices", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(C.skincare)), S.HOLIDAY.skincare);
  assert.deepEqual(JSON.parse(JSON.stringify(C.facials)), S.HOLIDAY.facials);
  assert.deepEqual(JSON.parse(JSON.stringify(C.gift)), S.HOLIDAY.gift);
  assert.deepEqual(JSON.parse(JSON.stringify(C.specials)), S.FACIAL_SPECIALS);
  assert.deepEqual(JSON.parse(JSON.stringify(C.glowGift)), S.GLOW_GIFT_SERVICES);
});
await test("same answers on a grid of moments, orders and visit dates", () => {
  const ats = ["2026-12-17T07:59:00Z", "2026-12-18T07:59:59Z", "2026-12-18T08:00:00Z", "2026-12-20T12:00:00Z", "2026-12-22T07:59:59Z", "2026-12-22T08:00:00Z",
    "2026-12-24T12:00:00Z", "2026-12-25T07:59:59Z", "2026-12-25T08:00:00Z", "2027-01-01T07:59:59Z", "2027-01-01T08:00:00Z", "2027-01-05T12:00:00Z"].map(T);
  for (const at of ats) {
    assert.equal(C.skincareActive(at), S.skincareActive(at));
    assert.equal(C.facialsBookingOpen(at), S.facialsBookingOpen(at));
    assert.equal(C.giftBonusActive(at), S.giftBonusActive(at));
    for (const cents of [0, 1999, 19999, 20000, 35000]) { assert.equal(C.skincarePct(cents, at), S.skincarePct(cents, at)); assert.equal(C.giftBonusFor(cents, at), S.giftBonusFor(cents, at)); }
    for (const d of ["2026-12-17", "2026-12-18", "2026-12-31", "2027-01-01", "2027-01-31", "2027-02-01"]) for (const id of ["lumevina-custom-facial", "custom-facial-dermaplaning", "biweekly-acne-treatment"]) assert.equal(C.specialPrice(id, d, at), S.specialPrice(id, d, at));
  }
});

console.log("\nCalifornia time, to the minute");
await test("skincare: starts Dec 18 12:00 AM, ends Dec 21 11:59 PM", () => {
  assert.equal(S.skincareActive(T("2026-12-18T07:59:59Z")), false);   // Dec 17 11:59:59 PM
  assert.equal(S.skincareActive(T("2026-12-18T08:00:00Z")), true);    // Dec 18 12:00 AM
  assert.equal(S.skincareActive(T("2026-12-22T07:59:59Z")), true);    // Dec 21 11:59:59 PM
  assert.equal(S.skincareActive(T("2026-12-22T08:00:00Z")), false);   // Dec 22 12:00 AM
});
await test("gift bonus: starts Dec 18 12:00 AM, ends Dec 24 11:59 PM", () => {
  const f = S.giftBonusActive;
  assert.equal(f(T("2026-12-18T07:59:59Z")), false); assert.equal(f(T("2026-12-18T08:00:00Z")), true);
  assert.equal(f(T("2026-12-25T07:59:59Z")), true); assert.equal(f(T("2026-12-25T08:00:00Z")), false);
});
await test("facial bookings: start Dec 18 12:00 AM, end Dec 31 11:59 PM", () => {
  const f = S.facialsBookingOpen;
  assert.equal(f(T("2026-12-18T07:59:59Z")), false); assert.equal(f(T("2026-12-18T08:00:00Z")), true);
  assert.equal(f(T("2027-01-01T07:59:59Z")), true); assert.equal(f(T("2027-01-01T08:00:00Z")), false);
});

console.log("\nThe rules");
await test("skincare: 20%, and 25% on the whole order at $200 before discounts (not $199.99); never outside Dec 18–21", () => {
  const on = T("2026-12-19T20:00:00Z"), off = T("2026-12-23T20:00:00Z");
  assert.equal(S.skincarePct(1, on), 20); assert.equal(S.skincarePct(19999, on), 20); assert.equal(S.skincarePct(20000, on), 25); assert.equal(S.skincarePct(50000, on), 25);
  assert.equal(S.skincarePct(50000, off), 0);
  assert.equal(S.skincareSale(3300, 20), 2640); assert.equal(S.skincareSale(3300, 25), 2475); assert.equal(S.skincareSale(2999, 25), 2249);   // $29.99 − 25% = $22.4925 → $22.49
});
await test("facials: exactly the four listed services, visits Dec 18–Jan 31, booked Dec 18–31; every other service keeps its price", () => {
  const on = T("2026-12-20T20:00:00Z");
  assert.deepEqual(Object.keys(S.FACIAL_SPECIALS).sort(), ["lumevina-custom-facial", "monthly-acne-treatment", "new-client-consultation", "new-client-consultation-acne"]);
  assert.equal(S.specialPrice("new-client-consultation", "2027-01-15", on), 23000);       // First Visit Facial $250 → $230
  assert.equal(S.specialPrice("new-client-consultation-acne", "2027-01-15", on), 23000);  // Acne Program Consultation + Treatment $250 → $230
  assert.equal(S.specialPrice("lumevina-custom-facial", "2027-01-15", on), 18000);        // Lumevina Custom Facial $200 → $180
  assert.equal(S.specialPrice("monthly-acne-treatment", "2027-01-15", on), 18000);        // Monthly Acne Treatment $200 → $180
  for (const id of ["glow-premium-facial", "custom-facial-dermaplaning", "biweekly-acne-treatment", "procell-acne-scars-1"]) assert.equal(S.specialPrice(id, "2027-01-15", on), null);
  assert.equal(S.specialPrice("lumevina-custom-facial", "2026-12-30", on), 18000);  // a December visit in the window qualifies
  assert.equal(S.specialPrice("lumevina-custom-facial", "2026-12-18", on), 18000);  // the first day
  assert.equal(S.specialPrice("lumevina-custom-facial", "2027-01-31", on), 18000);  // the last eligible appointment date
  assert.equal(S.specialPrice("lumevina-custom-facial", "2027-02-01", on), null);   // a February visit
  assert.equal(S.specialPrice("lumevina-custom-facial", "2027-01-15", T("2027-01-01T07:59:59Z")), 18000);   // Dec 31 11:59:59 PM: still open
  assert.equal(S.specialPrice("lumevina-custom-facial", "2027-01-15", T("2027-01-01T08:00:00Z")), null);    // Jan 1 12:00 AM: closed
});
await test("each special is $20 off its regular price", () => { for (const v of Object.values(S.FACIAL_SPECIALS)) assert.equal(v.regular - v.promo, 2000); });
await test("gift bonus: $25 only at $200+ and only Dec 18–24; usable Jan 1–Mar 31 2027", () => {
  const on = T("2026-12-20T20:00:00Z");
  assert.equal(S.giftBonusFor(19999, on), 0); assert.equal(S.giftBonusFor(20000, on), 2500); assert.equal(S.giftBonusFor(50000, on), 2500);
  assert.equal(S.giftBonusFor(50000, T("2026-12-26T20:00:00Z")), 0);
  assert.equal(S.giftBonusUsable("2026-12-31"), false); assert.equal(S.giftBonusUsable("2027-01-01"), true); assert.equal(S.giftBonusUsable("2027-03-31"), true); assert.equal(S.giftBonusUsable("2027-04-01"), false);
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
