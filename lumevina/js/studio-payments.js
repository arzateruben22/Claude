/* Lumevina — Studio → Payments: where the money came from (Dec 9 2026)
 * The balance card says how much is in Stripe; this says what it's made of. Every payment in the last 7, 30 or 90 days,
 * newest first and grouped by day, named the way Evelyn thinks of it (booking deposit, visit checkout, studio sale,
 * online order, membership, fee, Tap to Pay), with who paid, what for, the card, Stripe's fee, and when a new payment
 * reaches the balance. Refunds show as money out; the next and last bank deposits sit on top. Read through
 * functions/studio → stripe_payments (read-only). Loads when the Payments screen opens, not before. */
(function () {
  "use strict";
  var card = document.getElementById("payments-card");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key, base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var $ = function (s) { return card.querySelector(s); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var money = function (c) { var a = Math.abs(c) / 100; return (c < 0 ? "−" : "") + "$" + a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var day = function (iso) { return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
  var time = function (iso) { return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };
  var dayKey = function (iso) { var d = new Date(iso); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  var key = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var days = 30, busy = false, loadedFor = 0;

  /* plural names for the totals line */
  var GROUP = { deposit: "Booking deposits", visit: "Visit checkouts", studio: "Studio sales", shop: "Online orders", membership: "Memberships", fee: "Fees charged", tap: "Tap to Pay", other: "Other" };

  var paint = function (r, sample) {
    var list = (r.payments || []).concat(r.refunds || []).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    /* the bank: the next deposit on its way, and the last one that landed */
    var bank = $(".pm-bank"); bank.textContent = "";
    var next = (r.payouts || []).filter(function (p) { return p.status === "in_transit" || p.status === "pending"; }).sort(function (a, b) { return a.arrival < b.arrival ? -1 : 1; })[0];
    var last = (r.payouts || []).filter(function (p) { return p.status === "paid"; })[0];
    if (next) bank.appendChild(el("p", "", "Next deposit to your bank: " + money(next.cents) + ", arriving " + day(next.arrival) + "."));
    if (last) bank.appendChild(el("p", "", "Last deposit: " + money(last.cents) + " on " + day(last.arrival) + "."));
    bank.hidden = !next && !last;

    /* the totals: in, Stripe's fees, what she keeps, and by kind */
    var sum = $(".pm-sum"); sum.textContent = "";
    var gross = 0, fees = 0, back = 0, by = {};
    (r.payments || []).forEach(function (p) { gross += p.cents; fees += p.fee_cents || 0; var g = by[p.kind] || (by[p.kind] = { n: 0, c: 0 }); g.n++; g.c += p.cents; });
    (r.refunds || []).forEach(function (x) { back += x.cents; });
    if (list.length) {
      var top = el("p", "pm-total");
      top.append(el("span", "", "In " + money(gross)), el("span", "", "Stripe fees " + money(-fees)));
      if (back) top.append(el("span", "", "Refunds " + money(back)));
      top.append(el("b", "", "You keep " + money(gross - fees + back)));
      sum.appendChild(top);
      var chips = el("ul", "pm-chips");
      Object.keys(GROUP).forEach(function (k) {
        if (!by[k]) return;
        chips.appendChild(el("li", "", GROUP[k] + " " + money(by[k].c) + (by[k].n > 1 ? " · " + by[k].n : "")));
      });
      sum.appendChild(chips);
    }

    /* every payment, by day */
    var ol = $(".pm-list"); ol.textContent = "";
    if (!list.length) { ol.appendChild(el("li", "pm-empty", "No payments in the last " + days + " days.")); }
    var cur = "";
    list.forEach(function (p) {
      var k = dayKey(p.at);
      if (k !== cur) {
        cur = k;
        var t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
        ol.appendChild(el("li", "pm-day", k === dayKey(t.toISOString()) ? "Today" : k === dayKey(y.toISOString()) ? "Yesterday" : day(p.at)));
      }
      var li = el("li"), row = el(p.url && !sample ? "a" : "div", "pm-row" + (p.cents < 0 ? " is-out" : ""));
      if (p.url && !sample) { row.href = p.url; row.target = "_blank"; row.rel = "noopener"; row.setAttribute("aria-label", p.label + ", " + (p.who || "no name") + ", " + money(p.cents) + ". Opens in Stripe."); }
      var main = el("span", "pm-main");
      main.append(el("span", "pm-tag", p.label), el("b", "", p.who || "No name on the payment"));
      if (p.what) main.appendChild(el("small", "", p.what));
      var meta = [p.card, time(p.at)];
      if (p.pending && p.available_on) meta.push("in your balance " + day(p.available_on));
      if (p.refunded_cents) meta.push(money(p.refunded_cents) + " refunded");
      main.appendChild(el("small", "pm-meta", meta.filter(Boolean).join(" · ")));
      var amt = el("span", "pm-amt");
      amt.appendChild(el("b", "", money(p.cents)));
      if (p.fee_cents) amt.appendChild(el("small", "", money(-p.fee_cents) + " fee"));
      row.append(main, amt);
      li.appendChild(row);
      ol.appendChild(li);
    });
    if (r.more) ol.appendChild(el("li", "pm-empty", "Showing the latest 100. Open Stripe for older payments."));
    $(".pm-msg").textContent = sample ? "Sample payments. Yours show once the site is live." :
      (r.live === false ? "Test mode. " : "") + "Updated " + new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + ".";
    card.hidden = false;
  };

  var load = function (force) {
    if (!LIVE) return paint(SAMPLE(), true);
    if (busy || !key() || (!force && loadedFor === days)) return;
    busy = true; $(".pm-msg").textContent = "Checking Stripe…";
    fetch(base + "/functions/v1/studio", { method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key() },
      body: JSON.stringify({ action: "stripe_payments", days: days }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (o) {
        busy = false;
        /* the server not updated yet: keep the section out of the way rather than blame Stripe */
        if (o.j && o.j.error === "unknown action") { card.hidden = true; return; }
        if (!o.ok || !Array.isArray(o.j.payments)) { $(".pm-msg").textContent = "Couldn't reach Stripe just now. Pick a range above to try again."; return; }
        loadedFor = days; paint(o.j, false);
      }, function () { busy = false; $(".pm-msg").textContent = "Couldn't reach Stripe just now. Pick a range above to try again."; });
  };

  card.querySelector(".pm-range").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-days]");
    if (!b) return;
    days = +b.getAttribute("data-days");
    [].forEach.call(card.querySelectorAll(".pm-range button"), function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    load(true);
  });
  /* only when the Payments screen is open; again when she comes back to the app there */
  var onScreen = function () { return /^#\/tool\/payments\b/.test(location.hash); };
  var check = function () { if (onScreen()) load(false); };
  window.addEventListener("hashchange", check);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && onScreen()) load(true); });
  var tries = 0, t = setInterval(function () { if (key() || !LIVE || ++tries > 40) { clearInterval(t); check(); } }, 500);

  /* the demo: made-up payments, clearly marked, so the screen can be seen before the site is live */
  function SAMPLE() {
    var now = Date.now(), h = 3600e3, at = function (hrs) { return new Date(now - hrs * h).toISOString(); };
    return { live: true, payouts: [{ cents: 21450, arrival: new Date(now + 40 * h).toISOString(), status: "in_transit" }, { cents: 50000, arrival: at(70), status: "paid" }],
      payments: [
        { at: at(1), cents: 5000, kind: "deposit", label: "Booking deposit", who: "Ana Reyes", what: "Glow Premium Facial · Dec 12", card: "Visa •••• 4242", fee_cents: 175, pending: true, available_on: new Date(now + 40 * h).toISOString() },
        { at: at(3), cents: 26000, kind: "membership", label: "Membership", who: "Jo Park", what: "Glow Premium membership", card: "Mastercard •••• 4444", fee_cents: 784, pending: true, available_on: new Date(now + 40 * h).toISOString() },
        { at: at(26), cents: 9000, kind: "visit", label: "Visit · Tap to Pay", who: "Mia Chen", what: "Custom Facial · Dec 8", card: "Visa •••• 9999", fee_cents: 291 },
        { at: at(28), cents: 7500, kind: "shop", label: "Online order", who: "Lena Ortiz", what: "LUM-AB12CD34 · 2 × Barrier Balance Creamy Cleanser", card: "Amex •••• 0005", fee_cents: 248 }
      ], refunds: [{ at: at(50), cents: -5000, kind: "refund", label: "Refund", who: "Sam Lee", what: "Booking deposit · Dermaplaning · Dec 6", card: "Visa •••• 1881" }] };
  }
})();
