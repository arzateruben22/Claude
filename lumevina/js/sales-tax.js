/* Lumevina — sales tax on skincare sold at the studio (Dec 7 2026)
 *
 * The rate Evelyn sets in Studio → Sales tax, after checking the studio's address on CDTFA's official
 * lookup (gis.cdtfa.ca.gov). Treatments aren't taxed; products from her shelf are. Online orders are
 * taxed by Stripe Tax instead. No rate set: no tax line anywhere.
 *
 * LIVE   site_settings "sales_tax" (readable by anyone; saved through functions/studio → sales_tax_set)
 * DEMO   this browser (lumevina_sales_tax)
 *
 *   LumevinaTax.rate()                           → 0.0975 (a fraction), or 0
 *   LumevinaTax.product(productCents, grossCents, discountCents, productDiscountCents?) → tax in cents
 *                                                 (the same rule as server/functions/_shared/tax.ts)
 *   LumevinaTax.set(ratePct)                     → Promise (Studio only) */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var KEY = "lumevina_sales_tax";
  var state = { rate_pct: 0, verified_on: null };
  var clean = function (v) { var n = Math.round(Number(v) * 1000) / 1000; return isFinite(n) && n > 0 && n <= 15 ? n : 0; };
  try { var saved = JSON.parse(localStorage.getItem(KEY)); if (saved) state = { rate_pct: clean(saved.rate_pct), verified_on: saved.verified_on || null }; } catch (e) { /* private mode */ }
  var changed = function () { document.dispatchEvent(new CustomEvent("lumevina:tax-changed")); };

  if (LIVE) {
    fetch(SHOP.supabase.replace(/\/$/, "") + "/rest/v1/site_settings?key=eq.sales_tax&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        var v = rows && rows[0] && rows[0].value;
        if (v) { state = { rate_pct: clean(v.rate_pct), verified_on: v.verified_on || null }; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } changed(); }
      }, function () { /* keep the last known rate */ });
  }

  var rate = function () { return state.rate_pct / 100; };
  var product = function (productCents, grossCents, discountCents, productDiscountCents) {
    var r = rate();
    if (!(r > 0) || !(productCents > 0)) return 0;
    var pd = productDiscountCents != null && isFinite(Number(productDiscountCents))
      ? Math.min(productCents, Math.max(0, Math.round(Number(productDiscountCents))))
      : grossCents > 0 ? Math.round(Math.max(0, discountCents) * productCents / grossCents) : 0;
    return Math.round(Math.max(0, productCents - pd) * r);
  };
  var set = function (ratePct) {
    var v = clean(ratePct);
    var value = { rate_pct: v, verified_on: v ? new Date().toISOString().slice(0, 10) : null };
    var local = function () { state = value; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } changed(); return value; };
    if (!LIVE) return Promise.resolve(local());
    var key = ""; try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify({ action: "sales_tax_set", rate_pct: v })
    }).then(function (r) { if (!r.ok) throw new Error("not saved"); return local(); });
  };

  /* Studio → Sales tax: the card */
  var card = document.getElementById("tax-card");
  if (card) {
    var input = card.querySelector(".tx-rate"), msg = card.querySelector(".tx-msg"), stamp = card.querySelector(".tx-when");
    var paint = function () {
      input.value = state.rate_pct ? String(state.rate_pct) : "";
      stamp.textContent = state.rate_pct
        ? "On: " + state.rate_pct + "% on skincare sold at the studio" + (state.verified_on ? " · checked " + new Date(state.verified_on + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "")
        : "Off: no sales tax is added at the studio yet.";
    };
    card.querySelector(".tx-save").addEventListener("click", function () {
      var v = clean(input.value);
      if (input.value.trim() && !v) { msg.textContent = "Enter the rate as a percent, like 9.75."; return; }
      msg.textContent = "Saving…";
      set(v).then(function () { paint(); msg.textContent = v ? "Saved. Studio checkout adds " + v + "% on products." : "Saved. Sales tax is off."; },
        function () { msg.textContent = "Couldn’t save just now. Try again."; });
    });
    document.addEventListener("lumevina:tax-changed", paint);
    paint();
  }

  window.LumevinaTax = { rate: rate, product: product, set: set, state: function () { return state; } };
})();
