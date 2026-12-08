/* Lumevina — manage an appointment (v3, live)
 *
 * Every confirmation and reminder email has a "Cancel or move it" button:
 * it opens the site with ?manage=<token>, and this window shows that one
 * booking (functions/book → get), with what the policy allows right now:
 *
 *   24 hours or more ahead (not a Saturday): Move it, once (the booking
 *   calendar, js/booking.js → moveLive), or Cancel it, and the deposit
 *   carries over to a new date that month. After the one move, only Cancel
 *   is offered; another change is done with Evelyn.
 *   Less than 24 hours ahead: Move it or Cancel it first shows a warning
 *   (js/policy.js → confirmChange) with the exact amount: 50% of the service
 *   price, less a deposit already paid, charged to the card on file by the
 *   server when they confirm. A Saturday can't be moved; cancelling one is late.
 *   Either way, both buttons show the policy first (Dec 2 2026), so nobody confirms
 *   a cancellation or a move without having seen it.
 *
 * My Profile (js/account.js) opens the same window for a signed-in
 * client's appointments: LumevinaManage.open(token).
 */
(function () {
  "use strict";

  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  if (!LIVE) return;

  var api = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/book", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }); });
  };
  var esc = function (t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; };
  var money = function (c) { return "$" + (c / 100).toFixed(c % 100 ? 2 : 0); };

  var overlay = document.createElement("div");
  overlay.className = "mg-overlay";
  overlay.hidden = true;
  var box = document.createElement("div");
  box.className = "mg-modal";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", "mg-title");
  box.hidden = true;
  box.tabIndex = -1;
  document.body.appendChild(overlay);
  document.body.appendChild(box);

  var lastFocus = null, current = null;
  var close = function () {
    box.hidden = true; overlay.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  overlay.addEventListener("click", close);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) close(); });

  var STATUS = { held: "Booked", completed: "Done", cancelled: "Cancelled", no_show: "Missed", pending: "Finishing up" };
  var paint = function (v, note) {
    current = v;
    var held = v.status === "held";
    var paid = v.member ? "Your membership facial" : v.paid_cents ? "Deposit paid: " + money(v.paid_cents) + " (it goes toward your total)" : "";
    var feeC = v.late_fee_cents != null ? v.late_fee_cents : 0, fee = money(feeC);
    var left = v.moves_left == null ? 1 : v.moves_left;          /* an older server doesn't say: the move is there */
    var late = held && !v.free_change;                            /* less than 24 hours ahead, or a Saturday */
    var canMove = held && !v.saturday && left > 0;
    var P = window.LumevinaPolicy;
    var amount = P && v.service_cents ? P.amountLine({ service: v.service_cents / 100, paid: (v.paid_cents || 0) / 100, fee: feeC / 100 }) : "";
    var rule = !held ? "" : v.saturday ? "Saturday appointments can't be moved online. Cancelling one is charged 50% of the service price. " + amount
      : v.free_change ? (left > 0 ? "You can move this appointment once, or cancel it, up to 24 hours before, and your deposit comes with you. Less than 24 hours before, a change is charged 50% of the service price."
        : "You've already used your one online move. You can still cancel up to 24 hours before at no charge; to change the time again, reply to your confirmation email and I’ll help.")
      : "It's less than 24 hours away, so cancelling or rescheduling now is charged 50% of the service price. " + amount;
    box.innerHTML =
      '<button class="mg-x" type="button" aria-label="Close">&times;</button>' +
      '<p class="mg-pill is-' + esc(v.status) + '">' + esc(STATUS[v.status] || v.status) + '</p>' +
      '<h2 class="mg-title" id="mg-title">' + esc(v.names) + '</h2>' +
      '<p class="mg-when">' + esc(v.when) + '</p>' +
      (paid ? '<p class="mg-line">' + esc(paid) + '</p>' : "") +
      (v.card ? '<p class="mg-line">Card on file: ' + esc(v.card) + '</p>' : "") +
      (rule ? '<p class="mg-rule">' + esc(rule) + '</p>' : "") +
      (note ? '<p class="mg-note" role="status">' + esc(note) + '</p>' : "") +
      '<div class="mg-actions">' +
        (canMove ? '<button type="button" class="btn btn-solid mg-move">Move it</button>' : "") +
        (held ? '<button type="button" class="btn btn-ghost mg-cancel">Cancel it</button>' : "") +
        (held ? '<button type="button" class="btn btn-ghost mg-forms" hidden>Fill in your forms</button>' : "") +
        (held ? '<a class="btn btn-ghost mg-gcal" target="_blank" rel="noopener">Add to Google Calendar</a>' : "") +
        (v.status === "cancelled" ? '<a class="btn btn-solid" href="#book" data-mg-close>Book another time</a>' : "") +
      '</div>';
    var gcal = box.querySelector(".mg-gcal");
    if (gcal) {
      var stamp = function (k, m) { return k.replace(/-/g, "") + "T" + ("0" + Math.floor(m / 60)).slice(-2) + ("0" + (m % 60)).slice(-2) + "00"; };
      gcal.href = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("Lumevina Aesthetics Spa — " + v.names) +
        "&dates=" + stamp(v.date, v.start_min) + "/" + stamp(v.date, v.start_min + v.dur_min) + "&ctz=America/Los_Angeles" +
        "&location=" + encodeURIComponent("Lumevina Aesthetics Spa, Woodland Hills, CA");
    }
    box.querySelector(".mg-x").addEventListener("click", close);
    box.querySelectorAll("[data-mg-close]").forEach(function (a) { a.addEventListener("click", close); });
    /* Evelyn's forms for these services (dashboard → Forms) still to fill in */
    var fm = box.querySelector(".mg-forms");
    /* Dec 8 2026 (Evelyn): forms come from the link she texts before the visit, not from here */
    if (fm && window.LumevinaVisitForms && window.LUMEVINA_FORMS_AT_BOOKING === true) api({ action: "forms", token: v.token }).then(function (r) {
      var left = window.LumevinaVisitForms.pending(v.services, v.token, r.done || []);
      if (!left.length) return;
      fm.hidden = false;
      fm.textContent = "Fill in your forms (" + left.length + ")";
      fm.addEventListener("click", function () {
        window.LumevinaVisitForms.open({ services: v.services, ref: v.token, token: v.token, name: v.name, done: r.done || [], previous: r.previous || null,
          onDone: function () { var n = window.LumevinaVisitForms.pending(v.services, v.token, r.done || []).length; fm.hidden = !n; fm.textContent = "Fill in your forms (" + n + ")"; } });
      });
    });
    var mv = box.querySelector(".mg-move");
    if (mv) mv.addEventListener("click", function () {
      if (!window.LumevinaBooking || !window.LumevinaBooking.moveLive) return;
      var go = function () {
        close();
        window.LumevinaBooking.moveLive(late ? Object.assign({}, v, { accept_late: true }) : v, function (moved) { document.dispatchEvent(new CustomEvent("lumevina:booking-changed", { detail: moved })); });
      };
      if (!P) { go(); return; }
      P.confirmChange({ action: "reschedule", late: late, names: v.names, when: v.when, service: (v.service_cents || 0) / 100, paid: (v.paid_cents || 0) / 100, fee: feeC / 100, onConfirm: go });
    });
    var cx = box.querySelector(".mg-cancel");
    if (cx) cx.addEventListener("click", function () {
      if (P && cx.dataset.arm !== "1") {
        P.confirmChange({ action: "cancel", late: late, saturday: !!v.saturday, names: v.names, when: v.when, service: (v.service_cents || 0) / 100, paid: (v.paid_cents || 0) / 100, fee: feeC / 100,
          onConfirm: function () { cx.dataset.arm = "1"; cx.click(); } });
        return;
      }
      if (cx.dataset.arm !== "1") {   /* the policy script isn't there: two taps, as before */
        cx.dataset.arm = "1";
        cx.textContent = "Tap again to cancel (deposit carries over)";
        return;
      }
      cx.disabled = true;
      api({ action: "cancel", token: v.token }).then(function (r) {
        if (!r.booking) {
          paint(v, r.reason === "past" ? "That appointment time has passed, so it can't be cancelled online. Reply to your confirmation email and Evelyn will help."
            : "It didn't cancel. Check your connection and try again.");
          return;
        }
        var kept = v.paid_cents ? "the " + money(v.paid_cents) + " deposit is kept and " : "";
        paint(r.booking, r.kind === "in_time"
          ? (v.paid_cents ? "Cancelled. Your " + money(v.paid_cents) + " deposit carries over: it comes off automatically when you book again this month with the same email." : "Cancelled. Nothing was charged.") + (v.member ? " Your membership facial is back on your account." : "")
          : r.fee && r.fee.ok ? "Cancelled. As the policy says, " + kept + money(r.fee.cents) + " (50% of the service" + (v.paid_cents ? ", less the deposit" : "") + ") was charged to " + (r.fee.card || "your card on file") + "."
          : r.fee && r.fee.reason !== "already" ? "Cancelled. As the policy says, " + (v.paid_cents ? "the deposit is kept. " : "") + "The " + fee + " charge (50% of the service) couldn't go through on your card, so Evelyn will be in touch."
          : "Cancelled. As the policy says, " + (v.paid_cents ? "the deposit is kept" + (feeC ? "." : " and covers the 50%.") : "50% of the service applies, and I’ll be in touch."));
        document.dispatchEvent(new CustomEvent("lumevina:booking-changed", { detail: r.booking }));
      }, function () { paint(v, "It didn't cancel. Check your connection and try again."); });
    });
  };

  var open = function (token) {
    lastFocus = document.activeElement;
    box.innerHTML = '<p class="mg-when">Finding your appointment…</p>';
    box.hidden = false; overlay.hidden = false;
    document.body.style.overflow = "hidden";
    box.focus();
    api({ action: "get", token: token }).then(function (r) {
      if (r.booking) paint(r.booking);
      else box.innerHTML = '<button class="mg-x" type="button" aria-label="Close">&times;</button><h2 class="mg-title" id="mg-title">We couldn’t find that appointment</h2>' +
        '<p class="mg-rule">The link may be from an older email. Reply to any email from me and I’ll sort it out.</p>';
      var x = box.querySelector(".mg-x"); if (x) x.addEventListener("click", close);
    }, function () { box.innerHTML = '<p class="mg-rule">Couldn’t reach the booking server. Check your connection and reload.</p>'; });
  };

  window.LumevinaManage = { open: open };

  /* the link in the email */
  var q = /[?&]manage=([0-9a-f]{32})/.exec(location.search);
  if (q) {
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* old browser */ }
    open(q[1]);
  }
})();
