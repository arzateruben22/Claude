/* Lumevina — Studio Home: the Stripe balance (Dec 6 2026)
 * What Stripe says is available to pay out, and what is still pending, read through functions/studio → stripe_balance
 * (read-only; the secret key never leaves the server). Shows on Home once she is signed in; a Refresh button asks again. */
(function () {
  "use strict";
  var card = document.getElementById("stripe-balance-card");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key, base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var $ = function (s) { return card.querySelector(s); };
  var money = function (c) { return "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  if (!LIVE) {   /* the demo has no Stripe account to ask: show sample numbers, clearly marked */
    $(".sb-available").textContent = money(184250);
    $(".sb-pending").textContent = money(62000);
    $(".sb-mode").hidden = true;
    $(".sb-msg").textContent = "Sample numbers. The real balance shows once the site is live.";
    $(".sb-refresh").hidden = true;
    card.hidden = false;
    return;
  }
  var key = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var busy = false;
  var load = function () {
    if (busy || !key()) return;
    busy = true; $(".sb-msg").textContent = "Checking Stripe…";
    fetch(base + "/functions/v1/studio", { method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key() },
      body: JSON.stringify({ action: "stripe_balance" }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (o) {
        busy = false;
        if (!o.ok || typeof o.j.available_cents !== "number") { $(".sb-msg").textContent = "Couldn't reach Stripe just now. Tap Refresh to try again."; card.hidden = false; return; }
        $(".sb-available").textContent = money(o.j.available_cents);
        $(".sb-pending").textContent = money(o.j.pending_cents);
        $(".sb-mode").hidden = !!o.j.live;
        $(".sb-msg").textContent = "Updated " + new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + ".";
        card.hidden = false;
      }, function () { busy = false; $(".sb-msg").textContent = "Couldn't reach Stripe just now. Tap Refresh to try again."; card.hidden = false; });
  };
  $(".sb-refresh").addEventListener("click", load);
  /* once signed in (the sign-in saves the key), and again each time she comes back to the app */
  var tries = 0, t = setInterval(function () { if (key() || ++tries > 40) { clearInterval(t); load(); } }, 500);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
})();
