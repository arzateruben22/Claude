/* Lumevina — Evelyn's appointments, in her dashboard (v3)
 *
 * The GlossGenius jobs, done here:
 *   Appointments   today and what's coming, and visits still to check out.
 *                  Check out a visit: the services done (change them if
 *                  needed), products from her shelf, a discount, Glow Points,
 *                  then pay by the card on file, cash, or a pay link the
 *                  client opens on their phone. No tips (Dec 1 2026): nothing here
 *                  asks for one; a tip already recorded on a visit still shows.
 *                  A no-show is charged to the card on file (100% of the
 *                  service, less a deposit kept). A late cancellation or move (less than 24 hours ahead: 50% of the service, less the deposit) is charged by itself
 *                  when the client cancels (functions/book); she can refund
 *                  it here, and charge it herself if that charge failed. She
 *                  can cancel (refunding the deposit) or ask a client for a card.
 *   Book for a client   a phone or in-person booking, at any time (her hours
 *                  don't apply to her), with an email asking for a card.
 *   Waitlist       who's waiting for a full day.
 *   Clients        import the GlossGenius client list (its CSV export), and
 *                  invite them to book here ($10 welcome reward toward a first $75+ booking).
 *   Members        (live) every membership with its facials and billing.
 *
 * LIVE (js/site-config.js → shop, and her studio key saved under Lumevina
 * Studio): functions/studio-book and functions/studio. DEMO: this browser's
 * bookings (lumevina_bookings, shared with the website when both run from
 * the same place), with sample appointments until there are real ones.
 */
(function () {
  "use strict";

  var card = document.getElementById("appointments");
  if (!card) return;
  /* when booking is on the website (js/site-config.js → version v3, or v4 which is v3 and more; or ?preview=v3): in v2 she
     books on GlossGenius, and Settle visits does the after-visit job */
  if (!(window.LumevinaFeatures && /^v[34]$/.test(window.LumevinaFeatures.version))) return;
  card.hidden = false;
  var settleCard = document.getElementById("settle");
  if (settleCard) settleCard.hidden = true;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var SV = window.LUMEVINA_SERVICES || { all: [], get: function () { return null; } };
  var INV = window.LumevinaInventory || null;

  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var money = function (c) { return "$" + (Math.round(c) / 100).toFixed(c % 100 ? 2 : 0); };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var dayKey = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var keyDate = function (k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var fmtTime = function (m) { return ((Math.floor(m / 60) % 12) || 12) + ":" + pad(m % 60) + " " + (m >= 720 ? "PM" : "AM"); };
  var today = dayKey(new Date());
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var call = function (fn, body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/" + fn, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; if (!r.ok) throw j; return j; }); });
  };
  /* the server keeps phones as +18185550134; show them the usual way */
  var fmtPhone = function (t) { var m = /^\+?1?(\d{3})(\d{3})(\d{4})$/.exec(String(t || "").replace(/[^\d+]/g, "")); return m ? "(" + m[1] + ") " + m[2] + "-" + m[3] : String(t || ""); };
  var svcName = function (id) { var s = SV.get(id); return s ? s.name : id; };
  var svcCents = function (id) { var s = SV.get(id); return s ? Math.round(s.price * 100) : 0; };
  var svcMin = function (id) { var s = SV.get(id); return s ? (s.block || 60) : 60; };
  /* her policy: a late cancellation or move (less than 24 hours ahead) is 50% of the service, a no-show 100% (Dec 3, 2026),
     with a deposit already kept counting toward it (functions/studio-book → fee) */
  var feeCents = function (r) {
    return Math.max(0, Math.round(r.services.reduce(function (a, id) { return a + svcCents(id); }, 0) * (r.status === "no_show" ? 1 : 0.5)) - (r.paid_cents || 0));
  };

  /* ── the card's frame ── */
  card.innerHTML =
    '<div class="crm-head"><div><h2>Appointments</h2>' +
    '<p class="sub">Today and what’s coming. Check out a visit (card on file, cash or a pay link), charge a no-show fee, refund a late-cancellation charge (50% of the service, charged by itself when a client cancels or moves less than 24 hours ahead), or book for a client.</p></div>' +
    '<div class="ap-head-btns"><button class="bk-export" type="button" id="ap-cal-open">Calendar</button>' +
    '<button class="bk-export" type="button" id="ap-new-open">Book for a client</button></div></div>' +
    '<p class="ap-msg" id="ap-msg" role="status"></p>' +
    '<form class="ap-new" id="ap-new" hidden autocomplete="off"></form>' +
    '<div class="bk-tiles" id="ap-tiles"></div>' +
    '<div id="ap-list"></div>' +
    '<h3 class="ap-h">Waitlist</h3><ul class="ap-wl" id="ap-wl"></ul>';
  var $ = function (id) { return document.getElementById(id); };
  var say = function (t, bad) { var m = $("ap-msg"); m.textContent = t || ""; m.classList.toggle("is-bad", !!bad); };

  /* ── data: live from the server, or this browser's demo bookings ── */
  var rows = [], waitlist = [], sample = false;
  var SETTLE = "lumevina_settlements";
  var lget = function (k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var demoCard = function (email) {
    var P = window.LumevinaPayments, c = P && P.getCard ? P.getCard(email) : null;
    return c ? c.brand + " •••• " + c.last4 : null;
  };
  var demoRows = function () {
    var settle = lget(SETTLE, {});
    var list = lget("lumevina_bookings", []).map(function (b, i) {
      var key = b.order || [b.date, b.time, b.email].join("|");
      var s = settle[key] || {};
      return {
        id: key, idx: i, date: b.date, start_min: b.time, dur_min: b.dur || 60, services: b.services || [],
        names: (b.services || []).map(svcName).join(" + "), name: b.name, email: b.email, phone: b.phone || "",
        note: b.note || "", source: b.source || "web", status: b.cancelled ? "cancelled" : s.status === "paid" ? "completed" : s.status === "no-show" ? "no_show" : "held",
        deposit_cents: Math.round((b.deposit || 0) * 100), paid_cents: Math.round((b.paid || 0) * 100), total_cents: Math.round((b.total || 0) * 100), deposit_outside: !!b.depositOutside, overlap_ok: !!b.overlapOk,
        card: demoCard(b.email), membership_facial: !!b.memberCredit, member: b.memberCredit ? { plan: b.memberCredit } : null,
        intake: !!(lget("lumevina_intake", {})[String(b.email || "").toLowerCase()]), cancel_kind: b.cancelKind || null,
        fee_cents: s.fee ? Math.round(s.fee * 100) : null, fee_waived: !!s.feeWaived, balance_paid_cents: s.paid != null ? Math.round(s.paid * 100) : null,
        checkout: s.status === "paid" ? { method: s.method } : null
      };
    });
    if (list.length) return list;
    /* samples, so the card shows how it works until real bookings arrive */
    sample = true;
    var d = function (n) { var x = new Date(); x.setDate(x.getDate() + n); return dayKey(x); };
    return [
      { id: "s1", date: d(0), start_min: 720, dur_min: 60, services: ["lumevina-custom-facial"], names: "Lumevina Custom Facial", name: "Maya Chen", email: "maya@example.com", phone: "(818) 555-0101",
        status: "held", deposit_cents: 0, paid_cents: 0, card: "Visa •••• 4242", member: { plan: "Glow" }, membership_facial: true, intake: true, note: "" },
      { id: "s2", date: d(0), start_min: 870, dur_min: 60, services: ["brazilian-wax"], names: "Brazilian Wax", name: "Jordan Ellis", email: "jordan@example.com", phone: "",
        status: "held", deposit_cents: 3000, paid_cents: 3000, card: "Mastercard •••• 5555", intake: false, from_glossgenius: true, note: "First time on the website" },
      { id: "s3", date: d(-1), start_min: 660, dur_min: 90, services: ["glow-premium-facial"], names: "Glow Premium Facial", name: "Priya Shah", email: "priya@example.com",
        status: "held", deposit_cents: 0, paid_cents: 0, card: null, intake: true, note: "" },
      { id: "s4", date: d(2), start_min: 600, dur_min: 60, services: ["brazilian-wax"], name: "Ana Ruiz", names: "Brazilian Wax", email: "ana@example.com",
        status: "cancelled", cancel_kind: "late", fee_cents: 4300, deposit_cents: 3000, paid_cents: 3000, card: "Visa •••• 4242", note: "" },
      { id: "s5", date: d(3), start_min: 960, dur_min: 60, services: ["monthly-acne-treatment"], names: "Monthly Acne Treatment", name: "Leo Park", email: "leo@example.com",
        status: "held", deposit_cents: 3000, paid_cents: 3000, card: "Visa •••• 1881", intake: true, note: "" }
    ].map(function (r) { r.sample = true; return r; });
  };

  var load = function () {
    if (!LIVE) {
      sample = false;
      rows = demoRows();
      waitlist = lget("lumevina_waitlist", []).filter(function (w) { return w.status !== "removed" && w.date >= today; });
      paint();
      return;
    }
    if (!studioKey()) { rows = []; waitlist = []; paint(); say("Sign in to Studio and your appointments show up here."); return; }
    var from = new Date(); from.setDate(from.getDate() - 14);
    var to = new Date(); to.setDate(to.getDate() + 45);
    call("studio-book", { action: "list", from: dayKey(from), to: dayKey(to) }).then(function (j) {
      rows = j.bookings || [];
      return call("studio-book", { action: "waitlist" });
    }).then(function (j) {
      waitlist = j.waitlist || [];
      if ($("ap-msg").classList.contains("is-bad")) say("");   /* a success message stays */
      paint();
    }, function (e) {
      say(e && e.reason === "studio_key" ? "Studio signed you out. Sign in again." : "Couldn’t load appointments. Check the connection.", true);
      paint();
    });
  };

  /* ── the list ── */
  var open = {};   /* row id → "checkout" | "more" */
  var dayTitle = function (k) {
    if (k === today) return "Today";
    var t = new Date(); t.setDate(t.getDate() + 1);
    if (k === dayKey(t)) return "Tomorrow";
    return keyDate(k).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  };
  var rowHtml = function (r) {
    var badges = [];
    if (r.member) badges.push('<span class="cq-pill cq-pill--member">' + esc(r.member.plan || "Member") + "</span>");
    if (r.from_glossgenius) badges.push('<span class="cq-pill">From GlossGenius</span>');
    if (r.source === "admin") badges.push('<span class="cq-pill">You booked it</span>');
    /* the holiday sale (Dec 2026): a locked holiday price, and the Glow Premium gift she has to remember */
    if (r.holiday && r.holiday.label) badges.push('<span class="cq-pill cq-pill--holiday">' + esc(String(r.holiday.label).split(" + ")[0].indexOf("Holiday special") === 0 ? String(r.holiday.label).split(" + ")[0] : "Holiday special") + "</span>");
    if (r.holiday && r.holiday.glow_gift) badges.push('<span class="cq-pill cq-pill--holiday">🎁 Glow Premium: include the free skincare gift</span>');
    var facts = [];
    facts.push(r.card ? "Card: " + esc(r.card) : '<span class="ap-warn">No card on file</span>');
    facts.push(r.intake ? "Form ✓" : '<span class="ap-warn">No pre-visit form</span>');
    if (r.membership_facial) facts.push("Membership facial");
    else if (r.paid_cents) facts.push("Deposit " + money(r.paid_cents) + (r.deposit_outside ? " (paid before, outside the website)" : ""));
    if (r.overlap_ok) facts.push("Double-booked on purpose");
    if (r.phone) facts.push('<a href="tel:' + esc(String(r.phone).replace(/[^\d+]/g, "")) + '">' + esc(fmtPhone(r.phone)) + "</a>");
    /* Dec 8 2026: answers they gave for the appointment itself (robe size, quiet or chat) and flagged answers to review */
    if (r.to_review) facts.push('<span class="ap-warn">⚑ ' + r.to_review + " form answer" + (r.to_review === 1 ? "" : "s") + " to review</span>");
    var state = "", acts = [];
    if (r.status === "completed") state = "Done" + (r.balance_paid_cents != null ? " · " + money(r.balance_paid_cents) : "") + (r.tip_cents ? " + " + money(r.tip_cents) + " tip" : "") + (r.checkout && r.checkout.method ? " · " + ({ tap_app: "Tap to Pay", link: "pay link" }[r.checkout.method] || r.checkout.method) : "");
    else if (r.status === "no_show") state = "No-show" + (r.fee_cents ? " · fee " + money(r.fee_cents) + (r.fee_waived ? " refunded" : " charged") : "");
    else if (r.status === "cancelled") state = (r.cancel_kind === "late" ? "Late cancellation" : r.cancel_kind === "evelyn" ? "You cancelled it" : "Cancelled") + (r.fee_cents ? " · fee " + money(r.fee_cents) + (r.fee_waived ? " refunded" : " charged") : "");
    if (r.status === "held" && r.date <= today) acts.push('<button type="button" class="bk-export" data-ap="checkout">Check out</button>');
    if (r.status === "held" && r.date <= today) acts.push('<button type="button" class="settle-btn settle-btn--bad" data-ap="noshow">No-show</button>');
    var feeDue = (r.status === "no_show" || (r.status === "cancelled" && r.cancel_kind === "late")) && !r.fee_cents;
    if (feeDue && feeCents(r) < 100) state += " · the deposit kept covers the fee";
    else if (feeDue && r.status === "cancelled") state += " · the late-cancellation charge (50%) wasn’t charged" + (r.card ? "" : " (no card on file)");
    if (feeDue && feeCents(r) >= 100 && r.card) acts.push('<button type="button" class="settle-btn" data-ap="fee">Charge the ' + money(feeCents(r)) + " fee</button>");
    if (r.fee_cents && !r.fee_waived) acts.push('<button type="button" class="settle-btn" data-ap="waive">Refund the ' + money(r.fee_cents) + " fee</button>");
    if (r.status === "held") acts.push('<button type="button" class="settle-btn" data-ap="edit">Edit</button>');
    if (r.status === "held" && !r.card) acts.push('<button type="button" class="settle-btn" data-ap="cardlink">Ask for a card</button>');
    /* Dec 11 2026: a deposit paid somewhere else (GlossGenius): add it or change it */
    if (r.status === "held" && !r.membership_facial && (r.deposit_outside || !r.paid_cents)) acts.push('<button type="button" class="settle-btn" data-ap="deposit">' + (r.paid_cents ? "Edit deposit" : "Deposit already paid?") + "</button>");
    if (r.status === "held") acts.push('<button type="button" class="settle-btn" data-ap="cancel">Cancel</button>');
    if (r.status === "held" && r.email) acts.push('<button type="button" class="settle-btn ap-forms" data-email="' + esc(r.email) + '" data-name="' + esc(r.name || "") + '" data-services="' + esc((r.services || []).join(",")) + '" data-date="' + esc(r.date || "") + '" data-phone="' + esc(r.phone || "") + '" data-intake="' + (r.previsit ? "1" : "") + '" data-booking="' + esc(r.sample ? "" : r.id || "") + '">Forms</button>');
    return '<li class="ap-row is-' + esc(r.status) + '" data-id="' + esc(r.id) + '">' +
      '<div class="ap-time">' + fmtTime(r.start_min) + '<small>' + r.dur_min + " min</small></div>" +
      '<div class="ap-main"><div class="ap-who"><strong>' + esc(r.name || r.email) + "</strong>" + badges.join("") + "</div>" +
      '<div class="ap-what">' + esc(r.names) + "</div>" +
      '<div class="ap-facts">' + facts.join(" · ") + "</div>" +
      ((r.prefs || []).length ? '<div class="ap-prefs">' + r.prefs.map(function (p) { return "<span><b>" + esc(p.label) + ":</b> " + esc(p.answer) + "</span>"; }).join("") + "</div>" : "") +
      (r.note ? '<div class="ap-note">“' + esc(r.note) + "”</div>" : "") +
      (state ? '<div class="ap-state">' + esc(state) + "</div>" : "") +
      (acts.length ? '<div class="ap-acts">' + acts.join("") + "</div>" : "") +
      '<div class="ap-panel" hidden></div></div></li>';
  };
  var paint = function () {
    if (typeof paintCal === "function") setTimeout(paintCal, 0);
    var held = rows.filter(function (r) { return r.status === "held"; });
    var due = held.filter(function (r) { return r.date < today; });
    var week = new Date(); week.setDate(week.getDate() + 7);
    var tiles = [
      { l: "Today", v: String(rows.filter(function (r) { return r.date === today && r.status !== "cancelled"; }).length) },
      { l: "Next 7 days", v: String(held.filter(function (r) { return r.date >= today && r.date <= dayKey(week); }).length) },
      { l: "To check out", v: String(due.length), flag: due.length > 0 },
      { l: "Waitlist", v: String(waitlist.length) }
    ];
    $("ap-tiles").innerHTML = tiles.map(function (t) {
      return '<div class="bk-tile' + (t.flag ? " bk-tile--flag" : "") + '"><div class="bk-tv">' + t.v + '</div><div class="bk-tl">' + t.l + "</div></div>";
    }).join("");
    var groups = [];
    if (due.length) groups.push({ t: "Still to check out", list: due });
    var upcoming = rows.filter(function (r) { return r.date >= today; }).sort(function (a, b) { return (a.date + pad(a.start_min / 30)).localeCompare(b.date + pad(b.start_min / 30)) || a.start_min - b.start_min; });
    var by = {};
    upcoming.forEach(function (r) { (by[r.date] = by[r.date] || []).push(r); });
    Object.keys(by).sort().forEach(function (k) { groups.push({ t: dayTitle(k), list: by[k] }); });
    var recent = rows.filter(function (r) { return r.date < today && r.status !== "held"; }).slice(-6).reverse();
    $("ap-list").innerHTML = (groups.length ? groups.map(function (g) {
      return '<h3 class="ap-h">' + esc(g.t) + '</h3><ul class="ap-ul">' + g.list.map(rowHtml).join("") + "</ul>";
    }).join("") : '<p class="cq-empty">No appointments yet. Bookings from the website, and the ones you make here, show up in this list.</p>') +
      (recent.length ? '<details class="cq-done"><summary>Recent (' + recent.length + ")</summary><ul class=\"ap-ul\">" + recent.map(rowHtml).join("") + "</ul></details>" : "") +
      (sample ? '<p class="sub" style="margin-top:0.8rem">Sample appointments until real bookings arrive.</p>' : "");
    $("ap-wl").innerHTML = waitlist.length ? waitlist.map(function (w) {
      return '<li><span><strong>' + esc(dayTitle(w.date)) + "</strong> · " + esc(w.name) + (w.names || (w.services || []).length ? " · " + esc(w.names || w.services.map(svcName).join(" + ")) : "") +
        '</span><span class="ap-wl-c">' + esc(w.email) + (w.phone ? " · " + esc(fmtPhone(w.phone)) : "") + (w.status === "offered" ? " · offered a time" : "") +
        '</span><button type="button" class="settle-btn" data-wl="' + esc(w.id) + '">Remove</button></li>';
    }).join("") : '<li class="cq-empty">Nobody waiting. When a day is full, clients can join the waitlist; a cancellation emails them first.</li>';
    Object.keys(open).forEach(function (id) { var li = card.querySelector('.ap-row[data-id="' + id + '"]'); if (li && open[id] === "checkout") showCheckout(li); });
  };
  var rowOf = function (li) { var id = li.getAttribute("data-id"); for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === id) return rows[i]; return null; };

  /* ── checkout ── */
  var demoQuote = function (r, input) {
    var lines = [], due = 0;
    var ids = input.services && input.services.length ? input.services : r.services;
    ids.forEach(function (id) { lines.push({ label: svcName(id), cents: svcCents(id) }); due += svcCents(id); });
    if (r.membership_facial && ids.length) { var c = svcCents(ids[0]); lines.push({ label: "Membership facial", cents: -c }); due -= c; }
    (input.products || []).forEach(function (p) { var it = INV && INV.get(p.id); if (!it) return; var c = Math.round(it.price * 100) * p.qty; lines.push({ label: it.name + " × " + p.qty, cents: c }); due += c; });
    var disc = Math.min(Math.max(0, due), Math.round(input.discount_cents || 0));
    if (disc) { lines.push({ label: "Discount", cents: -disc }); due -= disc; }
    var dep = Math.min(Math.max(0, due), r.paid_cents || 0);
    if (dep) { lines.push({ label: "Deposit already paid", cents: -dep }); due -= dep; }
    due = Math.max(0, due);
    return { lines: lines, due_cents: due, tip_cents: 0, charge_cents: due, points_balance: 0, card: r.card };
  };
  var showCheckout = function (li) {
    var r = rowOf(li);
    if (!r) return;
    var panel = li.querySelector(".ap-panel");
    open[r.id] = "checkout";
    var st = { services: r.services.slice(), products: [], discount: 0, method: r.card ? "card" : "cash", points: 0, quote: null };
    var prodOpts = INV ? INV.live().filter(function (p) { var s = INV.status(p); return s === "in" || s === "low"; })
      .map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.brand + " " + p.name) + " · $" + p.price + "</option>"; }).join("") : "";
    var svcOpts = SV.all.filter(function (s) { return !s.ask && !s.deleted; }).map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + " · $" + s.price + "</option>"; }).join("");
    panel.hidden = false;
    panel.innerHTML =
      '<div class="ap-co">' +
      '<div class="ap-co-row"><span class="ap-k">Services</span><div class="ap-chips" data-co="svcs"></div>' +
      '<select data-co="addsvc" aria-label="Add a service"><option value="">+ Add a service</option>' + svcOpts + "</select></div>" +
      '<div class="ap-co-row"><span class="ap-k">Products</span><div class="ap-chips" data-co="prods"></div>' +
      (prodOpts ? '<select data-co="addprod" aria-label="Add a product"><option value="">+ Add from your shelf</option>' + prodOpts + "</select>" : "") + "</div>" +
      '<div class="ap-co-row"><label class="ap-k" for="co-disc-' + esc(r.id) + '">Discount</label><input id="co-disc-' + esc(r.id) + '" data-co="disc" type="number" min="0" step="1" placeholder="$0" inputmode="decimal"></div>' +
      '<div class="ap-co-row ap-pts" hidden><label><input type="checkbox" data-co="pts"> <span data-co="ptsl"></span></label></div>' +
      '<div class="ap-co-row"><span class="ap-k">Pay with</span><div class="ap-seg" data-co="method">' +
      (r.card ? '<button type="button" data-m="card"' + (st.method === "card" ? ' class="on"' : "") + ">" + esc(r.card) + "</button>" : "") +
      '<button type="button" data-m="cash"' + (st.method === "cash" ? ' class="on"' : "") + ">Cash</button>" +
      (LIVE ? '<button type="button" data-m="link">Pay link</button>' : "") +
      '<button type="button" data-m="other">Other</button></div></div>' +
      '<ul class="ap-lines" data-co="lines"></ul>' +
      '<div class="ap-co-go"><button type="button" class="bk-export" data-co="go">…</button><button type="button" class="settle-btn" data-co="close">Close</button></div>' +
      '<p class="ap-co-msg" data-co="msg" role="status"></p></div>';
    var q = function (k) { return panel.querySelector('[data-co="' + k + '"]'); };
    var input = function () {
      return { services: st.services, products: st.products, discount_cents: Math.round(st.discount * 100), points: st.points };
    };
    var drawChips = function () {
      q("svcs").innerHTML = st.services.map(function (id, i) { return '<span class="ap-chip">' + esc(svcName(id)) + '<button type="button" data-rmsvc="' + i + '" aria-label="Remove ' + esc(svcName(id)) + '">&times;</button></span>'; }).join("");
      q("prods").innerHTML = st.products.map(function (p, i) { var it = INV && INV.get(p.id); return '<span class="ap-chip">' + esc((it ? it.name : p.id) + " × " + p.qty) + '<button type="button" data-rmprod="' + i + '" aria-label="Remove">&times;</button></span>'; }).join("");
    };
    var timer = null;
    var requote = function () {
      drawChips();
      clearTimeout(timer);
      timer = setTimeout(function () {
        var got = LIVE && !r.sample ? call("studio-book", Object.assign({ action: "quote", id: r.id }, input())).then(function (j) { return j.quote; })
          : Promise.resolve(demoQuote(r, input()));
        got.then(function (quote) {
          st.quote = quote;
          q("lines").innerHTML = quote.lines.map(function (l) { return "<li><span>" + esc(l.label) + "</span><span>" + (l.cents < 0 ? "−" : "") + money(Math.abs(l.cents)) + "</span></li>"; }).join("") +
            '<li class="ap-total"><span>Total</span><span>' + money(quote.due_cents) + "</span></li>";
          var pts = panel.querySelector(".ap-pts");
          var bal = quote.points_balance || 0;
          pts.hidden = bal < 100 && !st.points;
          q("ptsl").textContent = "Use " + (Math.floor(bal / 100) * 100) + " Glow Points ($" + Math.floor(bal / 100) * 10 + " off) · they have " + bal;
          var total = money(quote.due_cents);
          q("go").textContent = st.method === "card" ? "Charge " + total + " to " + r.card : st.method === "cash" ? "Record " + total + " cash"
            : st.method === "link" ? "Make a pay link for " + total : "Record " + total + " paid";
        }, function () { q("msg").textContent = "Couldn’t work out the total. Check the connection."; });
      }, 200);
    };
    panel.addEventListener("change", function (e) {
      var t = e.target;
      if (t.dataset.co === "addsvc" && t.value) { st.services.push(t.value); t.value = ""; requote(); }
      if (t.dataset.co === "addprod" && t.value) {
        var had = st.products.filter(function (p) { return p.id === t.value; })[0];
        if (had) had.qty++; else st.products.push({ id: t.value, qty: 1 });
        t.value = ""; requote();
      }
      if (t.dataset.co === "pts") { st.points = t.checked && st.quote ? Math.floor(st.quote.points_balance / 100) * 100 : 0; requote(); }
    });
    panel.addEventListener("input", function (e) {
      var t = e.target;
      if (t.dataset.co === "disc") { st.discount = Math.max(0, Number(t.value) || 0); requote(); }
    });
    panel.addEventListener("click", function (e) {
      var t = e.target.closest("button");
      if (!t) return;
      if (t.dataset.rmsvc != null) { st.services.splice(+t.dataset.rmsvc, 1); requote(); return; }
      if (t.dataset.rmprod != null) { st.products.splice(+t.dataset.rmprod, 1); requote(); return; }
      if (t.dataset.m) {
        st.method = t.dataset.m;
        q("method").querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === t); });
        requote(); return;
      }
      if (t.dataset.co === "close") { delete open[r.id]; panel.hidden = true; panel.innerHTML = ""; return; }
      if (t.dataset.co === "go") {
        if (!st.services.length && !st.products.length) { q("msg").textContent = "Add what was done first."; return; }
        t.disabled = true;
        q("msg").textContent = st.method === "card" ? "Charging the card…" : "Saving…";
        finish(r, st.method, input()).then(function (res) {
          t.disabled = false;
          if (res.url) {
            q("msg").innerHTML = 'Pay link ready: <a href="' + esc(res.url) + '" target="_blank" rel="noopener">open it</a> · <button type="button" class="settle-btn" data-copy="' + esc(res.url) + '">Copy</button>' +
              (r.phone ? ' · <a href="sms:' + esc(String(r.phone).replace(/[^\d+]/g, "")) + "?&body=" + encodeURIComponent("Your Lumevina Aesthetics Spa visit: " + res.url) + '">Text it to ' + esc(String(r.name || "").split(" ")[0]) + "</a>" : "") +
              ". It’s checked out once they pay.";
            return;
          }
          delete open[r.id];
          say("Checked out: " + (r.name || r.email) + ", " + money(res.charged) + (res.points ? ", " + res.points + " Glow Points earned" : "") + ". The receipt is on its way.");
          load();
        }, function (err) {
          t.disabled = false;
          var reason = err && err.reason;
          q("msg").textContent = reason === "no_card" ? "There’s no card on file. Choose cash, a pay link, or ask them for a card."
            : /declin|insufficient|expired|authentication|card/.test(String(reason)) ? "The card didn’t go through (" + String(reason).replace(/_/g, " ") + "). Try a pay link: they pay on their phone."
            : "That didn’t go through. Check the connection and try again.";
        });
      }
      if (t.dataset.copy) { try { navigator.clipboard.writeText(t.dataset.copy); t.textContent = "Copied"; } catch (e2) { /* old browser */ } }
    });
    requote();
  };

  /* pay and record: live through the server; the demo records it in this browser's books */
  var finish = function (r, method, input) {
    if (LIVE && !r.sample) {
      return call("studio-book", Object.assign({ action: "checkout", id: r.id, method: method }, input)).then(function (j) {
        if (j.url) return { url: j.url };
        return { charged: j.quote ? j.quote.charge_cents : 0, points: j.points || 0 };
      });
    }
    var quote = demoQuote(r, input);
    if (r.sample) { r.status = "completed"; r.balance_paid_cents = quote.due_cents; r.checkout = { method: method }; return Promise.resolve({ charged: quote.charge_cents }); }
    var settle = lget(SETTLE, {});
    settle[r.id] = { status: "paid", method: method === "card" ? "card" : method === "cash" ? "cash" : "other", at: new Date().toISOString(),
      paid: quote.due_cents / 100, products: input.products };
    lset(SETTLE, settle);
    (input.products || []).forEach(function (p) { if (INV && INV.sell) INV.sell(p.id, p.qty); });
    document.dispatchEvent(new Event("lumevina:books"));
    return Promise.resolve({ charged: quote.charge_cents });
  };


  /* ═══ Calendar pop-up: the month, each day's clients, move them, close a day, block hours ═══ */
  var calOverlay = null, calMonth = null, calDay = null;
  var H = window.LumevinaHours;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var hhmm = function (m) { return pad(Math.floor(m / 60)) + ":" + pad(m % 60); };
  var minsOf = function (v) { var m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? +m[1] * 60 + +m[2] : null; };
  var held = function (key) { return rows.filter(function (r) { return r.date === key && r.status === "held"; }).sort(function (a, b) { return a.start_min - b.start_min; }); };
  var calSay = function (t, bad) { var m = calOverlay && calOverlay.querySelector(".apc-msg"); if (m) { m.textContent = t || ""; m.classList.toggle("is-bad", !!bad); } };
  var moveTo = function (r, date, start) {
    if (LIVE && !r.sample) {
      calSay("Moving…");
      return call("studio-book", { action: "move", id: r.id, date: date, start_min: start }).then(function () {
        calSay("Moved to " + keyDate(date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " at " + fmtTime(start) + ". " + (r.name || "They") + " is emailed.");
        calDay = date; load();
      }, function (j) { calSay(j && j.reason === "slot_taken" ? "Someone is already booked then. Pick another time." : "Couldn't move it. Check the connection and try again.", true); });
    }
    if (r.sample) { r.date = date; r.start_min = start; calDay = date; paint(); return Promise.resolve(); }
    var all = lget("lumevina_bookings", []);
    if (all[r.idx]) { all[r.idx].date = date; all[r.idx].time = start; lset("lumevina_bookings", all); }
    calDay = date; load(); calSay("Moved (demo).");
    return Promise.resolve();
  };
  /* Why she closed a day or blocked some hours (Dec 11 2026): "Gym", "Lash appointment", or her own words. Only Studio sees
     them (functions/studio → studio_day_notes); her hours themselves are public, so the reasons are kept apart from them.
     Kept in this browser too, so they show at once (and in the demo). Keys: "2026-12-23|day" or "2026-12-23|600-690". */
  var NOTES = "lumevina_day_notes";
  var notes = lget(NOTES, {});
  var REASONS = ["Lash appointment", "Nail appointment", "Hair appointment", "Waxing", "Gym", "Doctor or dentist", "Personal", "Family", "Errand", "Class or training", "Vacation", "Holiday"];
  var noteOf = function (day, slot) { return notes[day + "|" + slot] || ""; };
  var setNote = function (day, slot, reason) {
    var k = day + "|" + slot;
    reason = String(reason || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (reason === (notes[k] || "")) return;
    if (reason) notes[k] = reason; else delete notes[k];
    lset(NOTES, notes);
    if (LIVE) call("studio", { action: "day_note_set", date: day, slot: slot, reason: reason }).catch(function (j) {
      calSay(j && j.reason === "needs_setup" ? "The reason is saved on this device only for now (the server needs a one-time update)." : "The reason didn’t save to the server. Check the connection.", true);
    });
  };
  var notesLoaded = false;
  var loadNotes = function () {
    if (!LIVE || notesLoaded) return;
    var t = new Date();
    call("studio", { action: "day_notes_get", from: dayKey(new Date(t.getFullYear(), t.getMonth() - 3, 1)), to: dayKey(new Date(t.getFullYear() + 1, t.getMonth() + 1, 0)) }).then(function (j) {
      notesLoaded = true;
      var n = {};
      (j.notes || []).forEach(function (x) { n[x.date + "|" + x.slot] = x.reason; });
      notes = n; lset(NOTES, notes); paintCal();
    }, function () { /* not set up yet, or offline: what this browser has */ });
  };
  /* the reason picker: her usual reasons in a menu, or "Other" to type one */
  var reasonPicker = function (current, label) {
    var w = document.createElement("div"); w.className = "apc-why";
    var known = REASONS.indexOf(current) >= 0;
    w.innerHTML = '<label>' + esc(label || "Reason") + ' <span class="apc-sub">(only you see this)</span><select class="apc-why-sel"><option value="">No reason</option>' +
      REASONS.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + "</option>"; }).join("") +
      '<option value="__other">Other (type it)…</option></select></label><input class="apc-why-txt" maxlength="80" autocomplete="off" placeholder="Type the reason" aria-label="Type the reason" hidden>';
    var sel = w.querySelector("select"), txt = w.querySelector("input");
    sel.value = current ? (known ? current : "__other") : "";
    if (current && !known) { txt.value = current; txt.hidden = false; }
    sel.addEventListener("change", function () { txt.hidden = sel.value !== "__other"; if (!txt.hidden) txt.focus(); });
    w.reason = function () { return sel.value === "__other" ? txt.value.trim() : sel.value; };
    return w;
  };
  /* a closed day or a block, with its reason and a way to change it */
  var noteLine = function (text, day, slot, extra) {
    var t = document.createElement("div"); t.className = "apc-appt apc-blocked";
    var why = noteOf(day, slot);
    t.innerHTML = "<div>" + esc(text) + (why ? ' · <b class="apc-why-is">' + esc(why) + "</b>" : "") + "</div>";
    var btns = document.createElement("div"); btns.className = "apc-btns";
    var ed = document.createElement("button"); ed.type = "button"; ed.className = "settle-btn"; ed.textContent = why ? "Edit reason" : "Add reason";
    btns.appendChild(ed);
    if (extra) btns.appendChild(extra);
    t.appendChild(btns);
    var form = document.createElement("div"); form.className = "apc-block"; form.hidden = true;
    var pick = reasonPicker(why), save = document.createElement("button");
    save.type = "button"; save.className = "bk-export"; save.textContent = "Save reason";
    save.addEventListener("click", function () { setNote(day, slot, pick.reason()); paintCal(); });
    form.appendChild(pick); form.appendChild(save);
    ed.addEventListener("click", function () { form.hidden = !form.hidden; });
    var box = document.createDocumentFragment(); box.appendChild(t); box.appendChild(form);
    return box;
  };
  var paintCal = function () {
    if (!calOverlay || calOverlay.hidden) return;
    var grid = calOverlay.querySelector(".apc-grid"), head = calOverlay.querySelector(".apc-month");
    head.textContent = MONTHS[calMonth.getMonth()] + " " + calMonth.getFullYear();
    grid.textContent = "";
    ["S", "M", "T", "W", "T", "F", "S"].forEach(function (d) { var h = document.createElement("span"); h.className = "apc-dow"; h.textContent = d; grid.appendChild(h); });
    var first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1), days = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
    for (var i = 0; i < first.getDay(); i++) grid.appendChild(document.createElement("span"));
    for (var d = 1; d <= days; d++) {
      var key = dayKey(new Date(calMonth.getFullYear(), calMonth.getMonth(), d)), n = held(key).length;
      var closed = H && !H.hoursFor(key), blocked = H && (H.allBlocksFor || H.blocksFor)(key).length;
      var why = closed ? noteOf(key, "day") : blocked ? H.blocksFor(key).map(function (x) { return noteOf(key, x[0] + "-" + x[1]); }).filter(Boolean)[0] || "" : "";
      var b = document.createElement("button");
      b.type = "button"; b.className = "apc-day" + (key === today ? " is-today" : "") + (key === calDay ? " is-on" : "") + (closed ? " is-closed" : "") + (key < today ? " is-past" : "");
      b.dataset.day = key;
      b.innerHTML = "<b>" + d + "</b>" + (n ? '<span class="apc-n">' + n + "</span>" : "") + (closed ? '<span class="apc-tag">' + esc(why || "Closed") + "</span>" : blocked ? '<span class="apc-tag">' + esc(why || "Blocked") + "</span>" : "");
      b.setAttribute("aria-label", keyDate(key).toDateString() + (n ? ", " + n + " booked" : "") + (closed ? ", closed" : blocked ? ", hours blocked" : "") + (why ? ": " + why : ""));
      grid.appendChild(b);
    }
    paintDay();
  };
  var paintDay = function () {
    var box = calOverlay.querySelector(".apc-dayview");
    box.textContent = "";
    if (!calDay) { box.innerHTML = '<p class="apc-hint">Tap a day to see who’s booked, move someone, close the day or block a few hours.</p>'; return; }
    var title = document.createElement("h3"); title.className = "apc-h";
    title.textContent = keyDate(calDay).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    box.appendChild(title);
    var hrs = H && H.hoursFor(calDay), blocks = H ? H.blocksFor(calDay) : [];
    var info = document.createElement("p"); info.className = "apc-hint";
    info.textContent = hrs ? "Open " + H.fmt(hrs.open) + "–" + H.fmt(hrs.close) : "Closed: clients can't book this day online.";
    box.appendChild(info);
    if (H && H.spanBlocksFor && H.spanBlocksFor(calDay).length) {
      var longNote = document.createElement("p"); longNote.className = "apc-hint";
      longNote.textContent = "A long block covers " + H.spanBlocksFor(calDay).map(function (x) { return x[0] === 0 && x[1] === 1440 ? "the whole day" : H.fmt(x[0]) + "–" + (x[1] === 1440 ? "end of day" : H.fmt(x[1])); }).join(", ") + ". Open it again from Hours, days off & blocked times.";
      box.appendChild(longNote);
    }
    /* who's booked */
    var list = held(calDay);
    if (!list.length) { var none = document.createElement("p"); none.className = "apc-hint"; none.textContent = "No appointments."; box.appendChild(none); }
    list.forEach(function (r) {
      var row = document.createElement("div"); row.className = "apc-appt";
      row.innerHTML = '<div><b>' + esc(fmtTime(r.start_min)) + "</b> · " + esc(r.name || "Client") + '<br><span class="apc-sub">' + esc(r.names || r.services.map(svcName).join(" + ")) + " · " + (r.dur_min || 60) + " min</span></div>";
      var mv = document.createElement("button"); mv.type = "button"; mv.className = "settle-btn"; mv.textContent = "Move";
      var form = document.createElement("div"); form.className = "apc-move"; form.hidden = true;
      form.innerHTML = '<label>Day <input type="date" class="apc-mdate"></label><label>Time <input type="time" class="apc-mtime" step="900"></label><button type="button" class="bk-export apc-mgo">Move &amp; email them</button>';
      form.querySelector(".apc-mdate").value = r.date; form.querySelector(".apc-mtime").value = hhmm(r.start_min);
      mv.addEventListener("click", function () { form.hidden = !form.hidden; });
      form.querySelector(".apc-mgo").addEventListener("click", function () {
        var dt = form.querySelector(".apc-mdate").value, st = minsOf(form.querySelector(".apc-mtime").value);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || st == null) { calSay("Pick a day and a time.", true); return; }
        if (dt === r.date && st === r.start_min) { form.hidden = true; return; }
        moveTo(r, dt, st);
      });
      row.appendChild(mv);
      box.appendChild(row); box.appendChild(form);
    });
    if (!H) return;
    /* the day itself */
    var tools = document.createElement("div"); tools.className = "apc-tools";
    var off = document.createElement("button"); off.type = "button"; off.className = "settle-btn";
    var isOff = H.isOff(calDay), isExtra = H.isExtra(calDay), usual = !isOff && !hrs;   /* usual: a day she's normally closed */
    /* the reason for closing the day or blocking hours, picked before she taps either */
    var pick = null;
    if (!isOff && hrs) { pick = reasonPicker("", "Why? (optional)"); tools.appendChild(pick); }
    off.textContent = isOff ? "Open this day again" : usual ? "Open this day (extra day)" : isExtra ? "Close it again" : "Close the whole day";
    off.addEventListener("click", function () {
      if (usual) { H.setExtra(calDay, H.STANDARD); calSay("Open " + H.fmt(H.STANDARD.open) + "–" + H.fmt(H.STANDARD.close) + ". Clients can book it now."); return; }
      if (isExtra) { H.setExtra(calDay, null); calSay("Closed again."); return; }
      var why = !isOff && pick ? pick.reason() : "";
      setNote(calDay, "day", why);
      H.setOff(calDay, !isOff);
      calSay(isOff ? "Open again." : "Closed" + (why ? " (" + why + ")" : "") + ". The website stops offering this day now." + (list.length ? " The " + list.length + " booked stay: move or cancel them." : ""));
    });
    if (isOff) tools.appendChild(noteLine("Closed all day", calDay, "day", off));
    else tools.appendChild(off);
    if (hrs) {
      var blk = document.createElement("div"); blk.className = "apc-block";
      blk.innerHTML = '<label>From <input type="time" class="apc-bf" step="900" value="12:00"></label><label>To <input type="time" class="apc-bt" step="900" value="13:00"></label><button type="button" class="settle-btn apc-bgo">Block these hours</button>';
      blk.querySelector(".apc-bgo").addEventListener("click", function () {
        var a = minsOf(blk.querySelector(".apc-bf").value), z = minsOf(blk.querySelector(".apc-bt").value);
        if (a == null || z == null || z <= a) { calSay("The end time has to be after the start time.", true); return; }
        var why = pick ? pick.reason() : "";
        setNote(calDay, a + "-" + z, why);
        H.addBlock(calDay, a, z); calSay("Blocked " + H.fmt(a) + "–" + H.fmt(z) + (why ? " (" + why + ")" : "") + ".");
      });
      tools.appendChild(blk);
    }
    blocks.forEach(function (r, i) {
      var un = document.createElement("button"); un.type = "button"; un.className = "settle-btn"; un.textContent = "Open again";
      un.addEventListener("click", function () {
        var day = calDay, slot = r[0] + "-" + r[1];
        /* the reason goes only when no other block on the day has the same times */
        if (H.blocksFor(day).filter(function (x) { return x[0] === r[0] && x[1] === r[1]; }).length < 2) setNote(day, slot, "");
        H.removeBlock(day, i);
      });
      tools.appendChild(noteLine("Blocked " + H.fmt(r[0]) + "–" + H.fmt(r[1]), calDay, r[0] + "-" + r[1], un));
    });
    box.appendChild(tools);
  };
  var openCal = function () {
    H = window.LumevinaHours;   /* js/hours.js loads after this module */
    if (!calOverlay) {
      calOverlay = document.createElement("div");
      calOverlay.className = "apc-overlay";
      calOverlay.setAttribute("role", "dialog"); calOverlay.setAttribute("aria-modal", "true"); calOverlay.setAttribute("aria-label", "Calendar");
      calOverlay.innerHTML = '<div class="apc-panel"><div class="apc-top"><button type="button" class="apc-nav" data-cal="prev" aria-label="Previous month">‹</button>' +
        '<h2 class="apc-month"></h2><button type="button" class="apc-nav" data-cal="next" aria-label="Next month">›</button>' +
        '<button type="button" class="apc-close" data-cal="close" aria-label="Close">×</button></div>' +
        '<div class="apc-grid"></div><p class="apc-msg" role="status"></p><div class="apc-dayview"></div></div>';
      document.body.appendChild(calOverlay);
      calOverlay.addEventListener("click", function (e) {
        var t = e.target.closest("[data-cal], [data-day]");
        if (e.target === calOverlay) { closeCal(); return; }
        if (!t) return;
        if (t.dataset.day) { calDay = t.dataset.day; calSay(""); paintCal(); return; }
        if (t.dataset.cal === "close") closeCal();
        if (t.dataset.cal === "prev") { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); paintCal(); }
        if (t.dataset.cal === "next") { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); paintCal(); }
      });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && calOverlay && !calOverlay.hidden) closeCal(); });
      if (H) H.onChange(paintCal);
    }
    var now = new Date();
    calMonth = calMonth || new Date(now.getFullYear(), now.getMonth(), 1);
    calDay = calDay || today;
    calOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    paintCal();
    loadNotes();
  };
  var closeCal = function () { calOverlay.hidden = true; document.body.style.overflow = ""; };

  /* ── the other actions ── */
  card.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.id === "ap-new-open") { toggleNew(); return; }
    if (b.id === "ap-cal-open") { openCal(); return; }
    if (b.dataset.wl) {
      var id = b.dataset.wl;
      if (LIVE) call("studio-book", { action: "waitlist_remove", id: id }).then(load);
      else { var wl = lget("lumevina_waitlist", []); wl.forEach(function (w) { if (w.id === id) w.status = "removed"; }); lset("lumevina_waitlist", wl); load(); }
      return;
    }
    var li = b.closest(".ap-row");
    if (!li || !b.dataset.ap) return;
    var r = rowOf(li);
    if (!r) return;
    var act = b.dataset.ap;
    if (act === "checkout") { showCheckout(li); return; }
    var two = function (label, run) {
      if (b.dataset.arm !== "1") { b.dataset.arm = "1"; b.textContent = label; return; }
      b.disabled = true;
      run();
    };
    var done = function (msg) { say(msg); load(); };
    var fail = function (err) { b.disabled = false; say(err && err.reason === "no_card" ? "There’s no card on file for that." : err && err.reason === "covered" ? "The deposit kept already covers that fee." : "That didn’t go through" + (err && err.reason ? " (" + String(err.reason).replace(/_/g, " ") + ")" : "") + ".", true); };
    if (act === "noshow") two("Tap again: mark no-show", function () {
      if (LIVE && !r.sample) call("studio-book", { action: "no_show", id: r.id }).then(function () { done("Marked no-show. The fee is 100% of the service, less the deposit kept."); }, fail);
      else { if (r.sample) r.status = "no_show"; else { var s = lget(SETTLE, {}); s[r.id] = { status: "no-show", at: new Date().toISOString() }; lset(SETTLE, s); } if (r.sample) paint(); else done("Marked no-show."); }
    });
    var fee = feeCents(r);
    if (act === "fee") two("Tap again: charge " + money(fee) + " to " + r.card, function () {
      if (LIVE && !r.sample) call("studio-book", { action: "fee", id: r.id, kind: r.status === "no_show" ? "no_show" : "late_cancel" }).then(function (j) { done("Charged the " + money(j.cents || fee) + " fee to " + r.card + ". They’re emailed a receipt."); }, fail);
      else { r.fee_cents = fee; if (!r.sample) { var s2 = lget(SETTLE, {}); s2[r.id] = Object.assign(s2[r.id] || { status: "no-show" }, { fee: fee / 100 }); lset(SETTLE, s2); } paint(); say("Demo: the " + money(fee) + " fee would be charged to " + r.card + "."); }
    });
    if (act === "waive") two("Tap again: refund the " + money(r.fee_cents) + " fee", function () {
      if (LIVE && !r.sample) call("studio-book", { action: "waive_fee", id: r.id }).then(function () { done("Refunded the " + money(r.fee_cents) + " fee to " + (r.card || "their card") + ". They’re emailed to say so."); },
        function (err) { if (err && err.reason === "no_fee") { b.disabled = false; say("That fee was charged before refunds were added here. Refund it in your Stripe dashboard.", true); } else fail(err); });
      else {
        r.fee_waived = true;
        if (!r.sample) { var s3 = lget(SETTLE, {}); s3[r.id] = Object.assign(s3[r.id] || {}, { feeWaived: true }); lset(SETTLE, s3); }
        paint(); say("Demo: the " + money(r.fee_cents) + " fee would be refunded to " + (r.card || "their card") + ".");
      }
    });
    /* Dec 11 2026: change the whole appointment: day, time, treatments, add-ons, name, mobile, note */
    if (act === "edit") {
      var ep = li.querySelector(".ap-panel");
      if (!ep.hidden && ep.dataset.kind === "edit") { ep.hidden = true; return; }
      ep.dataset.kind = "edit";
      var live = SV.all.filter(function (s) { return !s.deleted; });
      var isAdd = function (id) { var s = SV.get(id); return !!(s && s.addon); };
      var mains = (r.services || []).filter(function (id) { return !isAdd(id); }), adds = (r.services || []).filter(isAdd);
      var optsFor = function (pick, blank) {
        var list = live.filter(function (s) { return !s.addon; });
        var h = blank ? '<option value="">(nothing else)</option>' : "";
        if (pick && !list.some(function (s) { return s.id === pick; })) h += '<option value="' + esc(pick) + '">' + esc(svcName(pick)) + "</option>";
        return h + list.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === pick ? " selected" : "") + ">" + esc(s.name) + " · " + s.min + " min · $" + s.price + "</option>"; }).join("");
      };
      var addList = live.filter(function (s) { return s.addon; });
      adds.forEach(function (id) { if (!addList.some(function (s) { return s.id === id; })) addList.push({ id: id, name: svcName(id), price: "" }); });
      var member = !!r.membership_facial;
      ep.innerHTML = '<form class="ap-edit">' +
        '<div class="ap-grid">' +
        '<label>Day<input name="date" type="date" required value="' + esc(r.date) + '"></label>' +
        '<label>Time<input name="time" type="time" required step="900" value="' + hhmm(r.start_min) + '"></label>' +
        '<label>Treatment<select name="svc" required' + (member ? " disabled" : "") + ">" + optsFor(mains[0] || "", false) + "</select></label>" +
        '<label>And<select name="svc2">' + optsFor(mains[1] || "", true) + "</select></label>" +
        "</div>" +
        (member ? '<p class="ap-dep-hint">A membership facial: the facial stays; add-ons and the time can change.</p>' : "") +
        (addList.length ? '<fieldset class="ap-adds"><legend>Add-ons</legend>' + addList.map(function (s) {
          return '<label class="ap-check"><input type="checkbox" name="add" value="' + esc(s.id) + '"' + (adds.indexOf(s.id) >= 0 ? " checked" : "") + "> " + esc(s.name) + (s.price !== "" ? " · $" + s.price : "") + "</label>"; }).join("") + "</fieldset>" : "") +
        '<div class="ap-grid">' +
        '<label>Name<input name="name" required autocomplete="off" value="' + esc(r.name || "") + '"></label>' +
        '<label>Mobile<input name="phone" type="tel" autocomplete="off" value="' + esc(fmtPhone(r.phone || "")) + '"></label>' +
        '<label class="ap-wide">Note (they see it in their emails)<input name="note" autocomplete="off" value="' + esc(r.note || "") + '"></label>' +
        "</div>" +
        '<label class="ap-check"><input type="checkbox" name="tell" checked> Email them if the day, time or treatment changes</label>' +
        '<div class="ap-co-go"><button class="bk-export" type="submit">Save changes</button><button type="button" class="settle-btn" data-ed-anyway hidden>Save anyway</button><button type="button" class="settle-btn" data-ed-close>Close</button></div></form>';
      ep.hidden = false;
      var ef = ep.querySelector("form"), anyway2 = ef.querySelector("[data-ed-anyway]");
      ef.querySelector("[data-ed-close]").addEventListener("click", function () { ep.hidden = true; });
      ["date", "time", "svc", "svc2"].forEach(function (n) { ef.elements[n].addEventListener("change", function () { anyway2.hidden = true; }); });
      Array.prototype.forEach.call(ef.querySelectorAll("[name=add]"), function (c) { c.addEventListener("change", function () { anyway2.hidden = true; }); });
      var saveEdit = function (force) {
        var ev2 = function (n) { return ef.elements[n].value.trim(); };
        var hm2 = ev2("time").split(":"), st2 = (+hm2[0]) * 60 + (+hm2[1] || 0);
        if (!ev2("date") || isNaN(st2) || !ev2("name")) { say("Add the day, the time and their name.", true); return; }
        var main1 = member ? (mains[0] || ev2("svc")) : ev2("svc");
        var svcs = [main1].concat(ev2("svc2") && ev2("svc2") !== main1 ? [ev2("svc2")] : [])
          .concat(Array.prototype.filter.call(ef.querySelectorAll("[name=add]"), function (c) { return c.checked; }).map(function (c) { return c.value; }));
        var btn2 = ef.querySelector("[type=submit]"); btn2.disabled = true;
        var clash2 = function () { btn2.disabled = false; say("That time runs into another appointment or the prep and clean-up time around it. Pick another time, or tap “Save anyway” to double-book.", true); anyway2.hidden = false; anyway2.focus(); };
        var body2 = { action: "edit", id: r.id, date: ev2("date"), start_min: st2, services: svcs, name: ev2("name"), phone: ev2("phone"), note: ev2("note"), tell: ef.elements.tell.checked };
        if (force) body2.overlap_ok = true;
        if (LIVE && !r.sample) {
          call("studio-book", body2).then(function (j) {
            btn2.disabled = false; ep.hidden = true;
            say("Saved: " + body2.name + ", " + dayTitle(body2.date) + " at " + fmtTime(st2) + " · " + (j.booking && j.booking.names || svcs.map(svcName).join(" + ")) + "." + (j.told ? " They’re emailed the change." : ""));
            load();
          }, function (err) {
            if (err && err.reason === "slot_taken") { clash2(); return; }
            btn2.disabled = false;
            say(err && err.reason === "member" ? "A membership facial keeps its facial. Change the add-ons or the time instead." : err && err.reason === "not_found" ? "That appointment isn’t open anymore (checked out or cancelled)." : "That didn’t save. Check the details and try again.", true);
          });
          return;
        }
        /* demo */
        var dur2 = svcs.reduce(function (a, id) { return a + svcMin(id); }, 0);
        if (r.sample) { r.date = body2.date; r.start_min = st2; r.services = svcs; r.names = svcs.map(svcName).join(" + "); r.name = body2.name; r.phone = body2.phone; r.note = body2.note; r.dur_min = dur2; paint(); say("Saved (demo)."); return; }
        var all2 = lget("lumevina_bookings", []);
        var ST2 = window.LumevinaServiceSettings, buf2 = function (ids) { return ST2 && ST2.buffers ? ST2.buffers(ids || []) : { pre: 0, post: 30 }; }, mine2 = buf2(svcs);
        var hit = all2.some(function (b, i) { if (i === r.idx || b.cancelled || b.date !== body2.date) return false; var o = buf2(b.services);
          return st2 - mine2.pre < b.time + b.dur + o.post && b.time - o.pre < st2 + dur2 + mine2.post; });
        if (hit && !force) { clash2(); return; }
        var row = all2[r.idx];
        if (row) {
          row.date = body2.date; row.time = st2; row.dur = dur2; row.services = svcs; row.name = body2.name; row.phone = body2.phone; row.note = body2.note;
          row.total = svcs.reduce(function (a, id) { return a + svcCents(id) / 100; }, 0); row.overlapOk = !!(force && hit);
          lset("lumevina_bookings", all2);
        }
        btn2.disabled = false; ep.hidden = true; say("Saved (demo: live, they’re emailed the change)."); load();
      };
      ef.addEventListener("submit", function (ev) { ev.preventDefault(); saveEdit(false); });
      anyway2.addEventListener("click", function () { anyway2.hidden = true; saveEdit(true); });
      ef.elements.date.focus();
      return;
    }
    if (act === "deposit") {
      var panel = li.querySelector(".ap-panel");
      if (!panel.hidden && panel.dataset.kind === "deposit") { panel.hidden = true; return; }
      panel.dataset.kind = "deposit";
      panel.innerHTML = '<form class="ap-dep"><label>Deposit they already paid (GlossGenius or elsewhere)<span class="ap-dep-row">$<input name="amt" type="number" min="0" step="0.01" inputmode="decimal" value="' + (r.paid_cents ? (r.paid_cents / 100) : "") + '" placeholder="50"></span></label>' +
        '<p class="ap-dep-hint">It comes off what they pay at checkout. Type 0 to take it off.</p>' +
        '<div class="ap-co-go"><button class="bk-export" type="submit">Save</button><button type="button" class="settle-btn" data-dep-close>Close</button></div></form>';
      panel.hidden = false;
      panel.querySelector("[name=amt]").focus();
      panel.querySelector("[data-dep-close]").addEventListener("click", function () { panel.hidden = true; });
      panel.querySelector("form").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var cents = Math.round(parseFloat(panel.querySelector("[name=amt]").value || "0") * 100);
        if (!(cents >= 0)) { say("Type the amount they paid, like 50.", true); return; }
        var saved = function () { say(cents ? "Saved: " + money(cents) + " deposit already paid. It comes off at checkout." : "Deposit taken off."); };
        if (LIVE && !r.sample) call("studio-book", { action: "deposit_set", id: r.id, cents: cents }).then(function () { saved(); load(); },
          function (err) { say(err && err.reason === "amount" ? "That's more than the appointment costs." : err && err.reason === "paid_here" ? "This deposit was paid on the website, so it can't be changed here." : "That didn't save. Try again.", true); });
        else {
          r.paid_cents = cents; r.deposit_cents = cents; r.deposit_outside = cents > 0;
          if (!r.sample) { var all0 = lget("lumevina_bookings", []); if (all0[r.idx]) { all0[r.idx].paid = cents / 100; all0[r.idx].deposit = cents / 100; all0[r.idx].depositOutside = cents > 0; lset("lumevina_bookings", all0); } }
          paint(); saved();
        }
      });
      return;
    }
    if (act === "cancel") two(r.paid_cents && !r.deposit_outside ? "Tap again: cancel and refund " + money(r.paid_cents) : "Tap again: cancel it", function () {
      if (LIVE && !r.sample) call("studio-book", { action: "cancel", id: r.id }).then(function () { done("Cancelled. " + (r.name || "They") + " is emailed" + (r.paid_cents && !r.deposit_outside ? ", and the deposit is refunded" : r.deposit_outside ? ". Their " + money(r.paid_cents) + " deposit was paid outside the website: refund it there if you want to" : "") + "."); }, fail);
      else {
        if (r.sample) { r.status = "cancelled"; r.cancel_kind = "evelyn"; paint(); return; }
        var all = lget("lumevina_bookings", []);
        if (all[r.idx]) { all[r.idx].cancelled = true; all[r.idx].cancelKind = "evelyn"; lset("lumevina_bookings", all); }
        done("Cancelled.");
      }
    });
    if (act === "cardlink") {
      b.disabled = true;
      if (LIVE && !r.sample) call("studio-book", { action: "card_link", id: r.id }).then(function () { done("Emailed " + r.email + " a link to add a card."); }, fail);
      else { b.disabled = false; say("Demo: " + r.email + " would get an email with a link to put a card on file."); }
    }
  });

  /* ── book for a client ── */
  /* type a name (or phone or email) and her clients come up; tap one and their email and mobile fill in
     (Dec 9 2026: "I look up their name and it comes up instead of me having to put it") */
  var lookUp = function (f) {
    var nameIn = f.elements.name, label = nameIn.parentNode, seq = 0, tmr = 0;
    label.classList.add("ap-name");
    var sug = document.createElement("ul"); sug.className = "ap-sug"; sug.hidden = true; sug.setAttribute("role", "listbox");
    label.appendChild(sug);
    var hide = function () { sug.hidden = true; };
    var demo = function (q) {
      var seen = {}, out = [];
      lget("lumevina_bookings", []).concat(lget("lumevina_sales", [])).forEach(function (r) {
        var e = String(r.email || "").toLowerCase();
        if (e && !seen[e] && (r.name + " " + e + " " + (r.phone || "")).toLowerCase().indexOf(q) > -1) { seen[e] = 1; out.push({ name: r.name || "", email: e, phone: r.phone || "" }); }
      });
      return out;
    };
    var show = function (list) {
      sug.innerHTML = "";
      if (!list.length) { hide(); return; }
      list.slice(0, 6).forEach(function (c) {
        var li = document.createElement("li"), b = document.createElement("button");
        b.type = "button"; b.setAttribute("role", "option");
        b.innerHTML = "<strong>" + esc(c.name || c.email) + "</strong><small>" + esc([c.email, fmtPhone(c.phone)].filter(Boolean).join(" · ")) + "</small>";
        b.addEventListener("pointerdown", function (e) { e.preventDefault(); });   /* keep the name field from closing the list first */
        b.addEventListener("click", function () {
          nameIn.value = c.name || nameIn.value;
          f.elements.email.value = c.email || "";
          f.elements.phone.value = fmtPhone(c.phone);
          hide();
          f.elements.svc.focus();
        });
        li.appendChild(b); sug.appendChild(li);
      });
      sug.hidden = false;
    };
    nameIn.addEventListener("input", function () {
      var q = nameIn.value.trim().toLowerCase();
      clearTimeout(tmr);
      if (q.length < 2) { seq++; hide(); return; }
      tmr = setTimeout(function () {
        var mine = ++seq;
        var got = LIVE && studioKey() ? call("studio", { action: "contacts", q: q }).then(function (j) { return j.contacts || []; }) : Promise.resolve(LIVE ? [] : demo(q));
        got.then(function (list) { if (mine === seq && document.activeElement === nameIn) show(list); }, hide);
      }, 200);
    });
    nameIn.addEventListener("blur", function () { setTimeout(hide, 150); });
    nameIn.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
  };
  var toggleNew = function () {
    var f = $("ap-new");
    if (!f.hidden) { f.hidden = true; return; }
    var t = new Date(); t.setDate(t.getDate() + 1);
    var opts = SV.all.filter(function (s) { return !s.addon && !s.deleted; }).map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + " · " + s.min + " min · $" + s.price + "</option>"; }).join("");
    f.innerHTML =
      '<div class="ap-grid">' +
      '<label>Name<input name="name" required autocomplete="off"></label>' +
      '<label>Email<input name="email" type="email" required autocomplete="off"></label>' +
      '<label>Mobile<input name="phone" type="tel" autocomplete="off" placeholder="(818) 555-0134"></label>' +
      '<label>Treatment<select name="svc" required>' + opts + "</select></label>" +
      '<label>And<select name="svc2"><option value="">(nothing else)</option>' + opts + "</select></label>" +
      '<label>Day<input name="date" type="date" required value="' + dayKey(t) + '"></label>' +
      '<label>Time<input name="time" type="time" required step="900" value="12:00"></label>' +
      '<label class="ap-wide">Note (they see it in their confirmation)<input name="note" autocomplete="off" placeholder="Booked by phone"></label>' +
      "</div>" +
      '<label class="ap-check"><input type="checkbox" name="sms"> Text them a reminder the day before</label>' +
      '<label class="ap-check"><input type="checkbox" name="card" checked> Email them a link to put a card on file (if there isn’t one)</label>' +
      '<label class="ap-check"><input type="checkbox" name="paid"> They already paid a deposit (GlossGenius or elsewhere)</label>' +
      '<label class="ap-dep-new" hidden>Amount they paid<span class="ap-dep-row">$<input name="paidamt" type="number" min="0" step="0.01" inputmode="decimal" placeholder="50"></span></label>' +
      '<div class="ap-co-go"><button class="bk-export" type="submit">Book it</button><button type="button" class="settle-btn ap-anyway" data-anyway hidden>Book anyway</button><button type="button" class="settle-btn" data-close-new>Close</button></div>';
    f.hidden = false;
    var paidBox = f.elements.paid, paidRow = f.querySelector(".ap-dep-new");
    paidBox.addEventListener("change", function () { paidRow.hidden = !paidBox.checked; if (paidBox.checked) f.elements.paidamt.focus(); });
    lookUp(f);
    f.querySelector("[name=name]").focus();
    f.querySelector("[data-close-new]").addEventListener("click", function () { f.hidden = true; });
    /* "Book anyway": only after a clash, and gone again once the day, time or treatment changes */
    var anyway = f.querySelector("[data-anyway]");
    anyway.addEventListener("click", function () { f.dataset.force = "1"; anyway.hidden = true; f.requestSubmit ? f.requestSubmit() : f.querySelector("[type=submit]").click(); });
    ["date", "time", "svc", "svc2"].forEach(function (n) { f.elements[n].addEventListener("change", function () { anyway.hidden = true; f.dataset.force = ""; }); });
  };
  $("ap-new").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, v = function (n) { return f.elements[n].value.trim(); };
    var services = [v("svc")].concat(v("svc2") ? [v("svc2")] : []);
    var hm = v("time").split(":"), start = (+hm[0]) * 60 + (+hm[1] || 0);
    if (!v("name") || !f.elements.email.checkValidity() || !v("email") || !v("date") || isNaN(start)) { say("Add their name, email, the day and the time.", true); return; }
    start = Math.round(start / 15) * 15;   // quarter hours (Dec 11 2026)
    var paidCents = f.elements.paid.checked ? Math.round(parseFloat(f.elements.paidamt.value || "0") * 100) : 0;
    if (f.elements.paid.checked && !(paidCents > 0)) { say("Type the deposit they already paid, like 50.", true); f.elements.paidamt.focus(); return; }
    var btn = f.querySelector("[type=submit]");
    var force = f.dataset.force === "1";
    f.dataset.force = "";
    var anyway = f.querySelector("[data-anyway]");
    var clashed = function () {
      btn.disabled = false;
      say("That time runs into another appointment or the prep and clean-up time around it. Pick another time, or tap “Book anyway” to double-book.", true);
      if (anyway) { anyway.hidden = false; anyway.focus(); }
    };
    btn.disabled = true;
    var body = { action: "book", services: services, date: v("date"), start_min: start, name: v("name"), email: v("email"), phone: v("phone"),
      sms_ok: f.elements.sms.checked, note: v("note"), request_card: f.elements.card.checked, deposit_paid_cents: paidCents };
    if (force) body.overlap_ok = true;
    var ok = function (msg) { btn.disabled = false; f.hidden = true; say(msg); load(); };
    if (LIVE) {
      call("studio-book", body).then(function (j) {
        ok("Booked " + body.name + " for " + svcName(services[0]) + ", " + dayTitle(body.date) + " at " + fmtTime(start) + ". " + (paidCents ? money(paidCents) + " deposit already paid: it comes off at checkout. " : "") +
          (j.card ? "Their " + j.card + " holds it." : j.card_link_sent ? "They’re emailed the confirmation and a link to add a card." : "They’re emailed the confirmation."));
      }, function (err) {
        if (err && err.reason === "slot_taken") { clashed(); return; }
        btn.disabled = false;
        say(err && err.reason === "needs_setup" ? "“Book anyway” isn’t switched on yet (a one-time update is needed on the booking system). Pick another time for now." : "That didn’t book. Check the details and try again.", true);
      });
      return;
    }
    /* demo: on this browser's calendar, so the website sees the time as taken */
    var all = lget("lumevina_bookings", []);
    var dur = services.reduce(function (a, id) { return a + svcMin(id); }, 0);
    var ST = window.LumevinaServiceSettings, bufOf = function (ids) { return ST && ST.buffers ? ST.buffers(ids || []) : { pre: 0, post: 30 }; }, mine = bufOf(services);
    var clash = all.some(function (b) { if (b.cancelled || b.date !== body.date) return false; var o = bufOf(b.services);
      return start - mine.pre < b.time + b.dur + o.post && b.time - o.pre < start + dur + mine.post; });
    if (clash && !force) { clashed(); return; }
    all.push({ order: "LUM-STUDIO-" + Date.now().toString(36).toUpperCase(), source: "admin", date: body.date, time: start, dur: dur, services: services,
      name: body.name, email: body.email, phone: body.phone, sms: body.sms_ok, note: body.note, deposit: paidCents / 100, paid: paidCents / 100, depositOutside: paidCents > 0, overlapOk: !!(force && clash),
      total: services.reduce(function (a, id) { return a + svcCents(id) / 100; }, 0) });
    lset("lumevina_bookings", all);
    ok("Booked " + body.name + " (demo: on this browser’s calendar; live, they get the confirmation" + (body.request_card ? " and a card link" : "") + ").");
  });

  window.addEventListener("storage", function (e) { if (!LIVE && /lumevina_(bookings|waitlist|settlements)/.test(e.key || "")) load(); });
  document.addEventListener("lumevina:studio-key", load);
  /* back in view (or restored by the browser's back button): what was booked meanwhile shows, in the preview as well as live */
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) load(); });
  load();

  /* ══ Clients: bring them over from GlossGenius, and invite them ══ */
  var imp = document.getElementById("clients-import");
  if (imp) {
    imp.hidden = false;
    imp.innerHTML =
      '<h3 class="ap-h">Bring your GlossGenius clients over</h3>' +
      '<p class="sub">In GlossGenius, export your client list (a CSV file), then choose it here. Names, emails, phones, birthdays, notes and visit history come across; nothing is sent to anyone yet.</p>' +
      '<div class="ap-co-go"><label class="bk-export ap-file">Choose the CSV<input type="file" accept=".csv,text/csv" id="imp-file"></label>' +
      '<button type="button" class="settle-btn" id="imp-go" hidden>Import</button></div>' +
      '<p class="ap-co-msg" id="imp-msg" role="status"></p>' +
      '<h3 class="ap-h">Invite them to book here</h3>' +
      '<p class="sub">One email to each imported client who hasn’t booked on the website yet: booking takes a minute here, and a free profile gets them $10 toward a first $75+ booking or skincare order. Anything already booked on GlossGenius stands. Each client gets it once, with a link to stop emails.</p>' +
      '<div class="ap-co-go"><button type="button" class="bk-export" id="invite-go" disabled>Invite</button><span class="ap-co-msg" id="invite-msg"></span></div>';
    var parsed = [];
    /* a small CSV reader: quoted fields, commas and line breaks inside quotes */
    var readCsv = function (text) {
      var out = [], row = [], cell = "", q = false;
      for (var i = 0; i < text.length; i++) {
        var ch = text[i];
        if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
        if (ch === '"') q = true;
        else if (ch === ",") { row.push(cell); cell = ""; }
        else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); out.push(row); row = []; cell = ""; }
        else cell += ch;
      }
      if (cell || row.length) { row.push(cell); out.push(row); }
      return out.filter(function (r) { return r.some(function (c) { return c.trim(); }); });
    };
    /* GlossGenius's column names vary a little; match them loosely */
    var col = function (head, tests) {
      for (var i = 0; i < head.length; i++) { var h = head[i].toLowerCase(); if (tests.some(function (t) { return t.test(h); })) return i; }
      return -1;
    };
    var toRows = function (table) {
      var head = table[0] || [], at = function (r, i) { return i === -1 ? "" : String(r[i] || "").trim(); };
      var ci = {
        first: col(head, [/^first/]), last: col(head, [/^last name|^last$|surname/]), name: col(head, [/^(client )?name$|full name/]),
        email: col(head, [/e-?mail/]), phone: col(head, [/phone|mobile|cell/]), birthday: col(head, [/birth/]),
        notes: col(head, [/note/]), last_visit: col(head, [/last (visit|appointment|appt|booked)/]), visits: col(head, [/(total|number of|#) ?(visits|appointments|appts)|^visits$|^appointments$/]),
        sms: col(head, [/sms|text/])
      };
      return table.slice(1).map(function (r) {
        var name = ci.name !== -1 ? at(r, ci.name) : (at(r, ci.first) + " " + at(r, ci.last)).trim();
        return { name: name, email: at(r, ci.email).toLowerCase(), phone: at(r, ci.phone), birthday: at(r, ci.birthday), notes: at(r, ci.notes),
          last_visit: at(r, ci.last_visit), visits: Number(at(r, ci.visits)) || 0, sms_ok: /^(y|yes|true|1|opted in)/i.test(at(r, ci.sms)) };
      });
    };
    $("imp-file").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      f.text().then(function (text) {
        var all = toRows(readCsv(text));
        parsed = all.filter(function (r) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email); });
        $("imp-msg").textContent = parsed.length
          ? "Found " + parsed.length + " clients with an email" + (all.length > parsed.length ? " (" + (all.length - parsed.length) + " without one are skipped)" : "") + ". Ready to import."
          : "No clients with an email in that file. Is it the client export?";
        $("imp-go").hidden = !parsed.length;
      });
    });
    /* how many are left to invite; after a send, `said` is the line to show */
    var countInvites = function (said) {
      var show = function (n, none) {
        $("invite-go").disabled = !n; $("invite-go").textContent = n ? "Invite " + n + " clients" : "Invite";
        $("invite-msg").textContent = said || (n ? "" : none);
      };
      if (LIVE) {
        if (!studioKey()) return;
        call("studio", { action: "invite", dry: true }).then(function (j) { show(j.count, "Nobody to invite right now."); },
          function () { /* the key message shows in Appointments */ });
        return;
      }
      var all = lget("lumevina_contacts", []);
      show(all.filter(function (c) { return !c.invited; }).length, all.length ? "Everyone you imported has been invited." : "Import your clients first.");
    };
    $("imp-go").addEventListener("click", function () {
      var btn = $("imp-go"); btn.disabled = true;
      $("imp-msg").textContent = "Importing…";
      if (LIVE) {
        var chunks = [], added = 0, updated = 0, skipped = 0;
        for (var i = 0; i < parsed.length; i += 500) chunks.push(parsed.slice(i, i + 500));
        chunks.reduce(function (p, chunk) {
          return p.then(function () { return call("studio", { action: "import_clients", rows: chunk }).then(function (j) { added += j.added; updated += j.updated; skipped += j.skipped; }); });
        }, Promise.resolve()).then(function () {
          btn.disabled = false; btn.hidden = true;
          $("imp-msg").textContent = "Imported: " + added + " new, " + updated + " already here (filled in)" + (skipped ? ", " + skipped + " skipped" : "") + ".";
          countInvites();
        }, function () { btn.disabled = false; $("imp-msg").textContent = "The import stopped partway. Choose Import again: it picks up where it left off."; });
        return;
      }
      var have = lget("lumevina_contacts", []), byEmail = {};
      have.forEach(function (c) { byEmail[c.email] = c; });
      var add = 0;
      parsed.forEach(function (r) { if (!byEmail[r.email]) { byEmail[r.email] = Object.assign({ source: "glossgenius", imported: new Date().toISOString() }, r); add++; } });
      lset("lumevina_contacts", Object.keys(byEmail).map(function (k) { return byEmail[k]; }));
      btn.disabled = false; btn.hidden = true;
      $("imp-msg").textContent = "Imported " + add + " clients into this browser (demo; live, they go to your client list on the server).";
      countInvites();
    });
    $("invite-go").addEventListener("click", function () {
      var btn = $("invite-go");
      if (btn.dataset.arm !== "1") { btn.dataset.arm = "1"; btn.textContent = "Tap again to send"; return; }
      btn.disabled = true; btn.dataset.arm = "";
      if (LIVE) {
        call("studio", { action: "invite", limit: 200 }).then(function (j) { countInvites("Sent " + j.sent + " invitations."); },
          function () { btn.disabled = false; $("invite-msg").textContent = "Couldn’t send. Check the connection."; });
        return;
      }
      var list = lget("lumevina_contacts", []), n = 0;
      list.forEach(function (c) { if (!c.invited) { c.invited = new Date().toISOString(); n++; } });
      lset("lumevina_contacts", list);
      countInvites("Demo: " + n + " clients would get the invitation by email.");
    });
    countInvites();
    document.addEventListener("lumevina:studio-key", function () { countInvites(); });
  }

  /* ══ Members (live): every membership from the server ══ */
  var mem = document.getElementById("members-live");
  if (mem && LIVE) {
    var drawMembers = function () {
      if (!studioKey()) return;
      call("studio", { action: "members" }).then(function (j) {
        var list = j.members || [];
        mem.hidden = false;
        mem.innerHTML = '<h3 class="ap-h">Members (live)</h3>' + (list.length ? '<div class="bk-table-wrap"><table class="bk-table"><thead><tr><th>Member</th><th>Plan</th><th>Facials waiting</th><th>Next billing</th><th>Card</th></tr></thead><tbody>' +
          list.map(function (m) {
            /* Glow Premium's welcome gift: Evelyn picks a product and hands it over at the first Premium facial */
            var gift = m.gift === "owed" ? ' · <button type="button" class="crm-plan-btn mem-gift-given" data-email="' + esc(m.email) + '">Welcome gift to give · mark given</button>'
              : m.gift === "given" ? " · welcome gift given" : "";
            return "<tr><td>" + esc(m.name || m.email) + (m.five_no ? " · Founding Five #" + m.five_no + (m.five_kit === "given" ? "" : " (kit to give)") : "") + gift + "</td><td>" + esc(m.plan === "ageless" ? "Glow Premium" : m.plan === "glow" || m.plan === "clear" ? "Glow" : m.plan) + " · " + money(m.price_cents) + (m.founding ? " founding" : "") +
              "</td><td>" + m.credits + "</td><td>" + esc(m.status === "cancelled" ? "Ended" : m.status === "cancelling" ? "Ends " + String(m.cancel_at).slice(0, 10) : m.on_hold ? "On hold (2 waiting)" : m.paused_bill_at ? "Paused" : String(m.next_bill_at).slice(0, 10)) +
              "</td><td>" + esc(m.card || "") + "</td></tr>";
          }).join("") + "</tbody></table></div>" : '<p class="cq-empty">No members yet.</p>');
      }, function () { /* the key message shows in Appointments */ });
    };
    mem.addEventListener("click", function (e) {
      var b = e.target.closest(".mem-gift-given");
      if (!b) return;
      var what = window.prompt("Which product did you give? (optional, for your records)") || "";
      b.disabled = true;
      call("studio", { action: "premium_gift", email: b.getAttribute("data-email"), what: what }).then(drawMembers, function () { b.disabled = false; });
    });
    drawMembers();
    document.addEventListener("lumevina:studio-key", drawMembers);
  }
})();
