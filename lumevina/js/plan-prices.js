/* Lumevina — Evelyn's membership prices (Dec 2 2026)
 * site_settings "plan_prices": { glow: dollars, ageless: dollars } (Studio → Settings → Membership prices).
 * New members join at her price (functions/membership charges it); members keep the rate they joined at.
 * This puts her prices into js/membership.js's plans and the Glow Membership cards.
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var KEY = "lumevina_plan_prices";
  var money = function (d) { return "$" + (d % 1 ? d.toFixed(2) : d); };
  var apply = function (v) {
    var M = window.LumevinaMembership;
    if (!v || !M || !M.plan) return;
    ["glow", "ageless"].forEach(function (id) {
      var p = M.plan(id), n = Number(v[id]);
      if (!p || !(n >= 50 && n <= 1000)) return;
      p.price = n; p.founding = n;
      var r = M.current && M.current();
      var mine = r && r.plan === id && (r.status === "active" || r.status === "cancelling");
      document.querySelectorAll('[data-price="' + id + '"]').forEach(function (e) { if (!mine) e.textContent = money(n); });
      document.querySelectorAll('[data-rate="' + id + '"]').forEach(function (e) { if (!mine) e.textContent = "Save " + money(p.value - n) + " per visit · Regularly " + money(p.value); });
    });
  };
  var cached = null; try { cached = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode */ }
  apply(cached);
  if (LIVE && window.fetch) {
    fetch(SHOP.supabase.replace(/\/$/, "") + "/rest/v1/site_settings?key=eq.plan_prices&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) { var v = rows && rows[0] && rows[0].value; if (!v) return; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } apply(v); }, function () {});
  }
  window.LumevinaPlanPrices = { apply: apply };
})();
