/* Lumevina — dashboard: Membership prices (Dec 2 2026): saves site_settings "plan_prices" through functions/studio. */
(function () {
  "use strict";
  var card = document.getElementById("plan-prices-card");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key, base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var g = card.querySelector(".pp-glow"), a = card.querySelector(".pp-ageless"), msg = card.querySelector(".pp-msg");
  var show = function (v) { g.value = String((v && v.glow) || 175); a.value = String((v && v.ageless) || 240); };
  show(null);
  if (LIVE) fetch(base + "/rest/v1/site_settings?key=eq.plan_prices&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
    .then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) { if (rows && rows[0]) show(rows[0].value); }, function () {});
  card.querySelector(".pp-save").addEventListener("click", function () {
    var v = { glow: Number(g.value), ageless: Number(a.value) };
    if (!(v.glow >= 50 && v.glow <= 1000 && v.ageless >= 50 && v.ageless <= 1000)) { msg.textContent = "Prices should be between $50 and $1,000."; return; }
    if (!LIVE) { msg.textContent = "Membership prices can be saved once the website is live."; return; }
    var key = ""; try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    msg.textContent = "Saving…";
    fetch(base + "/functions/v1/studio", { method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify({ action: "plan_prices_set", value: v }) })
      .then(function (r) { msg.textContent = r.ok ? "Saved. New members join at these prices now." : "Didn't save. Check the connection and try again."; }, function () { msg.textContent = "Didn't save. Check the connection and try again."; });
  });
})();
