/* Lumevina — Recommended for You (Dec 19 2026, Evelyn)
 *
 * My Profile → "Recommended for You": the products Evelyn picked for this client in their chart (js/studio-recs.js), with
 * her note when she wrote one, each with Add to cart 🛒, so a client who held off at the appointment can add them later
 * with one tap. The cart prices them (a sale applies there by itself). Sold out says so; an active they still need a
 * consult for opens the consult sheet (js/consult.js), like Buy again (js/buy-again.js).
 *
 *   LIVE   functions/client-plans → mine (their skin plan row: plan.recs), as the signed-in client
 *   DEMO   this browser (lumevina_recs, written by the Studio chart in the demo)
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var box = document.querySelector(".acct-recs"), card = document.querySelector(".acct-rc-card"), meta = document.querySelector(".acct-rc-meta");
  if (!box || !card) return;
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var norm = function (e) { return String(e || "").trim().toLowerCase(); };
  var who = function () { var a = window.LumevinaAccount && window.LumevinaAccount.current && window.LumevinaAccount.current(); return a ? norm(a.email) : ""; };
  var token = function () { return window.LumevinaAccount && window.LumevinaAccount.token ? window.LumevinaAccount.token() : ""; };
  var price = function (n) { n = Number(n || 0); return "$" + (n % 1 ? n.toFixed(2) : String(n)); };
  var day = function (iso) { return iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : ""; };
  var ADD = "Add to cart 🛒", IN = "In your cart ✓";

  var load = function () {
    var e = who();
    if (!e) return Promise.resolve(null);
    if (LIVE && token()) {
      return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/client-plans", {
        method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + token() }, body: JSON.stringify({ action: "mine" })
      }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { return (j && j.plan && j.plan.recs) || null; }, function () { return null; });
    }
    try { return Promise.resolve((JSON.parse(localStorage.getItem("lumevina_recs")) || {})[e] || null); } catch (x) { return Promise.resolve(null); }
  };

  var recs = null;
  var paint = function () {
    var INV = window.LumevinaInventory, CS = window.LumevinaConsult, CART = window.LumevinaCart;
    if (!INV || !who() || !recs) { box.hidden = true; return; }
    var list = (recs.ids || []).map(function (id) { return INV.get(id); }).filter(function (p) { return p && !p.hidden && !p.draft && p.kind !== "consult"; });
    if (!list.length && !recs.note) { box.hidden = true; return; }
    box.hidden = false;
    var gone = function (p) { return INV.avail ? INV.avail(p) === "none" : INV.status(p) === "out"; };
    var addable = list.filter(function (p) { return !gone(p) && !(p.consult && CS && !CS.approved(p.id)); });
    meta.textContent = recs.at ? "from Evelyn · " + day(recs.at) : "from Evelyn";
    card.innerHTML = (recs.note ? '<blockquote class="acct-rc-note"><p>' + esc(recs.note).replace(/\n/g, "<br>") + "</p><cite>Evelyn</cite></blockquote>" : "") +
      (list.length ? '<ul class="acct-ag-list acct-rc-list" role="list">' + list.map(function (p) {
        var inBag = CART && CART.has(p.id);
        var btn = gone(p) ? '<span class="acct-ag-state">Sold out · ask Evelyn</span>'
          : p.consult && CS && !CS.approved(p.id)
            ? '<button type="button" class="linklike acct-rc-ask" data-id="' + esc(p.id) + '">' + (CS.waiting(p.id) ? "Waiting on Evelyn" : "Needs a quick consult") + "</button>"
            : '<button type="button" class="acct-rc-add' + (inBag ? " is-in" : "") + '" data-id="' + esc(p.id) + '" aria-label="Add ' + esc(p.brand + " " + p.name) + ' to cart">' + (inBag ? IN : ADD) + "</button>";
        return '<li class="acct-ag-item"><span class="acct-ag-name">' + esc((p.brand ? p.brand + " " : "") + p.name) + '</span><span class="acct-ag-price">' + price(p.price) + "</span>" + btn + "</li>";
      }).join("") + "</ul>" : "") +
      (addable.length > 1 ? '<button type="button" class="btn btn-ghost acct-ag-all acct-rc-all">Add all ' + addable.length + " to cart</button>" : "");
  };
  var refresh = function () { load().then(function (r) { recs = r; paint(); }); };

  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest(".acct-rc-add, .acct-rc-ask, .acct-rc-all");
    if (!t) return;
    var INV = window.LumevinaInventory, CART = window.LumevinaCart, CS = window.LumevinaConsult;
    if (t.classList.contains("acct-rc-ask")) { if (CS && INV) CS.open(INV.get(t.dataset.id)); return; }
    if (!CART) return;
    if (t.classList.contains("acct-rc-add")) {
      var r = CART.add(t.dataset.id);
      t.textContent = r.ok || r.reason === "max" ? IN : r.reason === "consult" ? "Needs a quick consult" : "Not available right now";
      t.classList.toggle("is-in", r.ok || r.reason === "max");
      return;
    }
    var n = 0;
    card.querySelectorAll(".acct-rc-add").forEach(function (b) {
      var x = CART.add(b.dataset.id);
      if (x.ok || x.reason === "max") { n++; b.textContent = IN; b.classList.add("is-in"); }
    });
    t.textContent = n ? "Added " + n + " · in your cart" : "Nothing to add";
    t.disabled = true;
    if (n && CART.open) setTimeout(CART.open, 350);
  });
  document.addEventListener("lumevina:account-changed", refresh);
  document.addEventListener("lumevina:account-opened", refresh);
  document.addEventListener("lumevina:consult-changed", paint);
  if (who()) refresh();
  window.LumevinaRecommended = { refresh: refresh };
})();
