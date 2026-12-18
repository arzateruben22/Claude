/* Lumevina's First-Ever Holiday Sale (Dec 18 2026), for the website's display: the same dates, amounts and rules as
 * server/functions/_shared/holiday.ts (the server decides; this only shows). A test keeps the two equal. California time.
 *   skincare  Dec 18–21: 20% off, 25% off the whole skincare order at $200+ (before discounts, tax, shipping), automatic
 *   facials   book Dec 18–24 for a visit Jan 1–31 2027: $20 off five services, regular $50 deposit, price locked in
 *   gift      Dec 18–24: $200+ in gift certificates → a separate $25 discount toward a full-price facial, Jan 1–Mar 31 2027
 */
(function () {
  "use strict";
  var H = {
    skincare: { from: "2026-12-18", to: "2026-12-21", pct: 20, bigPct: 25, bigAtCents: 20000 },
    facials: { bookFrom: "2026-12-18", bookTo: "2026-12-24", visitFrom: "2027-01-01", visitTo: "2027-01-31" },
    gift: { from: "2026-12-18", to: "2026-12-24", minCents: 20000, bonusCents: 2500, useFrom: "2027-01-01", useTo: "2027-03-31" },
    specials: {
      "new-client-consultation": { regular: 25000, promo: 23000 },
      "new-client-consultation-acne": { regular: 25000, promo: 23000 },
      "lumevina-custom-facial": { regular: 20000, promo: 18000 },
      "custom-facial-dermaplaning": { regular: 23000, promo: 21000 },
      "monthly-acne-treatment": { regular: 20000, promo: 18000 }
    },
    glowGift: ["glow-premium-facial"]
  };
  var fmt = null;
  try { fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }); } catch (e) { /* very old browser: the server still decides */ }
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  /* the California date ("2026-12-18") of a moment */
  H.day = function (at) {
    var d = new Date(at == null ? Date.now() : at);
    return fmt ? fmt.format(d) : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  };
  var within = function (day, from, to) { return day >= from && day <= to; };
  H.skincareActive = function (at) { return within(H.day(at), H.skincare.from, H.skincare.to); };
  H.skincarePct = function (skincareCents, at) { return !H.skincareActive(at) ? 0 : skincareCents >= H.skincare.bigAtCents ? H.skincare.bigPct : H.skincare.pct; };
  H.skincareSale = function (cents, pct) { return Math.round(cents * (100 - pct) / 100); };
  H.facialsBookingOpen = function (at) { return within(H.day(at), H.facials.bookFrom, H.facials.bookTo); };
  H.facialVisitOk = function (date) { return within(String(date), H.facials.visitFrom, H.facials.visitTo); };
  H.specialPrice = function (id, date, at) { return H.specials[id] && H.facialsBookingOpen(at) && H.facialVisitOk(date) ? H.specials[id].promo : null; };
  H.giftBonusActive = function (at) { return within(H.day(at), H.gift.from, H.gift.to); };
  H.giftBonusFor = function (giftCents, at) { return H.giftBonusActive(at) && giftCents >= H.gift.minCents ? H.gift.bonusCents : 0; };
  H.giftBonusUsable = function (date) { return within(String(date), H.gift.useFrom, H.gift.useTo); };
  window.LumevinaHoliday = H;
})();
