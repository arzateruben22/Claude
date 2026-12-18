/* Lumevina's First-Ever Holiday Sale (Dec 18 2026), for the website's display: the same dates, amounts and rules as
 * server/functions/_shared/holiday.ts (the server decides; this only shows). A test keeps the two equal. California time.
 *   skincare  Dec 18–21: 20% off, 25% off the whole skincare order at $200+ (before discounts, tax, shipping), automatic
 *   facials   book Dec 18–31 for a visit Dec 18 2026–Jan 31 2027: $20 off five services, regular $50 deposit, price locked in
 *   gift      Dec 18–24: $200+ in gift certificates → a separate $25 discount toward a full-price facial, Jan 1–Mar 31 2027
 */
(function () {
  "use strict";
  var H = {
    skincare: { from: "2026-12-18", to: "2026-12-21", pct: 20, bigPct: 25, bigAtCents: 20000 },
    facials: { bookFrom: "2026-12-18", bookTo: "2026-12-31", visitFrom: "2026-12-18", visitTo: "2027-01-31" },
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
  /* ── Skincare sale: which products count, and how a price looks (Stream A) ── */
  H.notSkincare = ["Supplements", "Tools & accessories", "Consults"];
  H.isSkincare = function (cat, kind) { return kind !== "consult" && H.notSkincare.indexOf(String(cat == null ? "" : cat)) === -1; };
  var money = function (cents) { return "$" + (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100)); };
  H.money = money;
  /* a price spot: <span data-hol-cents="3000" data-hol-cat="Serums">. Sale on: the regular price crossed out beside the 20% price
     (the 25% tier shows in the cart, once the skincare reaches $200); sale off: just the regular price. Safe to run again. */
  H.paintPrice = function (el) {
    var cents = Math.round(Number(el.getAttribute("data-hol-cents")));
    if (!(cents > 0)) return;
    var on = H.skincareActive() && H.isSkincare(el.getAttribute("data-hol-cat"), el.getAttribute("data-hol-kind"));
    var state = on ? "on" + cents : "off" + cents;
    if (el.getAttribute("data-hol-state") === state) return;
    el.setAttribute("data-hol-state", state);
    el.classList.toggle("hol-on", on);
    if (!on) { el.textContent = money(cents); el.removeAttribute("aria-label"); return; }
    var now = H.skincareSale(cents, H.skincare.pct);
    el.innerHTML = '<s class="hol-was">' + money(cents) + '</s> <span class="hol-now">' + money(now) + "</span>";
    el.setAttribute("aria-label", "Holiday sale: was " + money(cents) + ", now " + money(now));
  };
  H.paintAll = function (root) {
    root = root || document;
    var list = root.querySelectorAll("[data-hol-cents]"), i;
    for (i = 0; i < list.length; i++) H.paintPrice(list[i]);
    /* the one-line note under a price: shown only while the sale runs, and only for skincare */
    var notes = root.querySelectorAll("[data-hol-note]");
    for (i = 0; i < notes.length; i++) notes[i].hidden = !(H.skincareActive() && H.isSkincare(notes[i].getAttribute("data-hol-cat"), notes[i].getAttribute("data-hol-kind")));
  };
  H.noteText = "Holiday sale through Dec 21: 20% off, or 25% off skincare orders of $200 or more. Taken off automatically at checkout.";
  if (typeof document !== "undefined" && document.addEventListener) {
    var again = function () { H.paintAll(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", again); else again();
    /* the sale starts and ends by itself: a page left open repaints when it's looked at again */
    document.addEventListener("visibilitychange", function () { if (!document.hidden) again(); });
    if (typeof setInterval === "function") setInterval(again, 60000);
  }
  window.LumevinaHoliday = H;
})();
