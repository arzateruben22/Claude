/* Lumevina — the cancellation policy, in one place on the website
 *
 * Evelyn's rule (Nov 30, 2026): cancelling or rescheduling less than 24 hours
 * before an appointment charges 50% of the service price to the card on file,
 * automatically. A deposit already paid is kept and counts toward that 50%.
 * (Saturday appointments still can't be moved online, and cancelling one
 * counts as late.)
 *
 * Before a client confirms a late cancel or move, confirmLate() shows a warning
 * with the exact dollar amount. The server (functions/book) applies the same
 * rule and charges it: _shared/bookings.ts → CANCEL_HOURS, lateFeeCents.
 *
 *   LumevinaPolicy.HOURS                       24
 *   LumevinaPolicy.isLate(startDate)           inside the window?
 *   LumevinaPolicy.fee(serviceDollars, paid)   what's charged to the card, in dollars
 *   LumevinaPolicy.priceOf(ids)                the menu price of a booking's services
 *   LumevinaPolicy.confirmLate({ action, names, when, service, paid, fee, onConfirm, onKeep })
 */
(function () {
  "use strict";

  var HOURS = 24, RATE = 0.5;
  var money = function (d) { d = Math.round(d * 100) / 100; return "$" + (d % 1 ? d.toFixed(2) : String(d)); };
  var isLate = function (start) { return start.getTime() - Date.now() < HOURS * 36e5; };
  var fee = function (service, paid) { return Math.max(0, Math.round(service * RATE * 100) / 100 - (paid || 0)); };
  var priceOf = function (ids) {
    var S = window.LUMEVINA_SERVICES;
    return (ids || []).reduce(function (a, id) { var s = S && S.get(id); return a + (s ? Number(s.price) || 0 : 0); }, 0);
  };

  /* the words, shared by the warning and the policy lines elsewhere */
  var amountLine = function (o) {
    var half = Math.round(o.service * RATE * 100) / 100;
    if (o.fee <= 0) return "Your " + money(o.paid) + " deposit is kept and covers the 50%, so nothing more is charged.";
    return "You'll be charged " + money(o.fee) + " to your card on file: 50% of the " + money(o.service) + " service price" +
      (o.paid ? " (" + money(half) + "), less your " + money(o.paid) + " deposit, which is kept" : "") + ".";
  };

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var confirmLate = function (o) {
    var last = document.activeElement;
    var back = el("div", "pol-overlay"), box = el("div", "pol-modal");
    box.setAttribute("role", "alertdialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "pol-title"); box.tabIndex = -1;
    var resched = o.action === "reschedule";
    box.appendChild(el("p", "pol-kick", "Less than 24 hours away"));
    box.appendChild(el("h2", "pol-title", resched ? "Rescheduling now has a charge" : "Cancelling now has a charge")).id = "pol-title";
    if (o.names || o.when) box.appendChild(el("p", "pol-what", [o.names, o.when].filter(Boolean).join(" · ")));
    box.appendChild(el("p", "pol-body", "Our policy: cancelling or rescheduling less than 24 hours before your appointment is charged 50% of the service price."));
    box.appendChild(el("p", "pol-amount", amountLine(o)));
    if (resched) box.appendChild(el("p", "pol-body", "It's charged once you confirm the new time. You can still move it only once online."));
    var row = el("div", "pol-actions");
    var go = el("button", "btn btn-solid pol-go", resched ? "Continue and pick a new time" : (o.fee > 0 ? "Cancel and pay " + money(o.fee) : "Cancel my appointment"));
    var keep = el("button", "btn btn-ghost pol-keep", "Keep my appointment");
    go.type = keep.type = "button";
    row.append(go, keep); box.appendChild(row);
    var done = function () { back.remove(); box.remove(); document.removeEventListener("keydown", onKey); if (last && last.focus) last.focus(); };
    var onKey = function (e) { if (e.key === "Escape") { done(); if (o.onKeep) o.onKeep(); } };
    document.addEventListener("keydown", onKey);
    back.addEventListener("click", function () { done(); if (o.onKeep) o.onKeep(); });
    keep.addEventListener("click", function () { done(); if (o.onKeep) o.onKeep(); });
    go.addEventListener("click", function () { done(); o.onConfirm(); });
    document.body.append(back, box);
    keep.focus();
  };

  window.LumevinaPolicy = { HOURS: HOURS, RATE: RATE, isLate: isLate, fee: fee, priceOf: priceOf, money: money, amountLine: amountLine, confirmLate: confirmLate };
})();
