/* Lumevina Studio: Check out (checkout.html)
 *
 * Evelyn's own checkout, one task a screen, made for a phone held in one hand:
 *
 *   1. Who's waiting   today's guests (and any earlier visit still open), each with the balance left
 *                      after the deposit they already paid when they booked.
 *   2. A guest         the cart (the services done and products from her shelf, each line one tap to change:
 *                      how many, a discount, take it off), "Add more", promos (a discount for the whole cart,
 *                      a gift certificate, Glow Points), and how they pay (the card on file, tap to
 *                      pay on their own phone, a pay link, cash, other). The deposit comes off by itself;
 *                      what's left is the amount due. Products are counted against the inventory: only what
 *                      is in stock, never more than is on the shelf.
 *   3. Paid            the amount, what was sold, and a note when a product is running low.
 *
 * It does the same jobs as the Appointments card in the dashboard (js/studio-appointments.js) and talks to
 * the same server functions (studio-book: list, quote, checkout; the quote already takes a gift code, Glow
 * Points and a discount), so a visit checked out here is checked out there. That file only runs inside
 * the dashboard, so the few helpers it shares (the demo bookings and the demo quote) are written out here too:
 * change one, change the other.
 *
 * Sign & tip (Dec 9 2026), after the payment so it isn't an awkward exchange: they pay first, then the screen turns to
 * the client: their signature and a tip on one page (15% / 20% / 25% / Other / No tip, on the whole bill before the
 * deposit and any gift certificate). The card on file is charged the tip on the same card; Tap to Pay takes a second
 * tap in the Stripe app; cash or other is recorded (studio-book → tip, studio → sale_tip, _shared/tips.ts). A pay link
 * or "Scan to pay" does the same on the client's own phone (pay.html), right after Stripe's page.
 *
 * Tap to pay. A web page can't read a card tapped on Evelyn's phone: that needs Stripe Terminal's native iPhone
 * SDK inside an App Store app. What this does instead is the web version of it: it makes the payment page and
 * the guest pays on their own phone with Apple Pay or Google Pay (a QR code to scan when js/qrcode.js is on
 * the page, and Share / AirDrop / text / copy either way). It checks every few seconds and closes the visit by
 * itself when the payment arrives.
 *
 * LIVE (js/site-config.js → shop, and her studio key saved in the dashboard): the server works out the quote,
 * takes the payment, takes the stock off and sends the receipt. DEMO: this browser's bookings (with sample
 * guests until there are real ones); the sale is kept in this browser and the stock comes off the local shelf.
 * Booking on the website (v3, v4, or ?preview=v3) is what gives this page its guests; in v2 booking is on
 * GlossGenius and the dashboard's Clients list does the walk-in sale.
 *
 * New sale (Dec 9 2026, like GlossGenius's Sale button): someone at the studio who isn't checking out a booking. She
 * picks a client (search, or add a new one with a name and email for the receipt), then the same cart: services,
 * products, a custom charge (her own line and price), discounts, and how they pay. It goes through functions/studio →
 * sale (_shared/sales.ts), an order like a web order: stock comes off, the receipt goes out, Glow Points land. A pay
 * link or tap to pay is watched (studio → order_status) and closes by itself when it's paid. Gift certificates and
 * Glow Points are for a booked visit's checkout; a sale takes discounts. Opened from here, Home's Sale button
 * (checkout.html#sale) and the menu's New sale tile. */
(function () {
  "use strict";

  var root = document.getElementById("app");
  if (!root) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var SV = window.LUMEVINA_SERVICES || { all: [], get: function () { return null; } };
  var INV = window.LumevinaInventory || null;
  var GC = window.LumevinaGiftCards || null;
  var ON = !!(window.LumevinaFeatures && /^v[34]$/.test(window.LumevinaFeatures.version));
  var MAX_SERVICES = 8;   /* what the server takes in one visit */

  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var money = function (c) { c = Math.round(c || 0); return (c < 0 ? "−" : "") + "$" + (Math.abs(c) / 100).toFixed(Math.abs(c) % 100 ? 2 : 0); };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var dayKey = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var keyDate = function (k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var fmtTime = function (m) { return ((Math.floor(m / 60) % 12) || 12) + ":" + pad(m % 60) + " " + (m >= 720 ? "PM" : "AM"); };
  var today = dayKey(new Date());
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var lget = function (k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var svcName = function (id) { var s = SV.get(id); return s ? s.name : id; };
  var svcCents = function (id) { var s = SV.get(id); return s ? Math.round(s.price * 100) : 0; };
  var initials = function (n) { var p = String(n || "?").replace(/@.*/, "").trim().split(/\s+/); return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase(); };
  var call = function (fn, body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/" + fn, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; if (!r.ok) throw j; return j; }); });
  };

  var P = function (d, extra) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (extra || "") + ">" + d + "</svg>"; };
  var I = {
    chev: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    go: '<svg class="go" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    ok: '<svg width="72" height="72" viewBox="0 0 72 72" fill="none" stroke="#171717" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="36" cy="36" r="33"/><path d="M22 37l10 10 18-21"/></svg>',
    dash: P('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'),
    pay: P('<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 1.9s.9 1.6 2.5 2.1 2.5.9 2.5 2.1-1 1.9-2.5 1.9c-1.1 0-2-.4-2.6-1.2M12 6.5V8M12 16v1.5"/>'),
    cal: P('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
    who: P('<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c.8-3.7 3.6-5.6 7.2-5.6s6.4 1.9 7.2 5.6"/>'),
    more: P('<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>'),
    q: P('<path d="M4 5.5h16v11H9.5L5.5 20v-3.5H4z"/>'),
    shelf: P('<path d="M9 3.5h6v3H9zM8 6.5h8l1 14H7z"/>'),
    books: P('<path d="M4 19.5h16M6.5 16V10M12 16V5M17.5 16v-4"/>'),
    gift: P('<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9C9 9 8 5.5 10 5s2 4 2 4zm0 0c3 0 4-3.5 2-4s-2 4-2 4z"/>'),
    cog: P('<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18"/>'),
    site: P('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.4 5.2 3.4 8.5s-1 6.1-3.4 8.5c-2.4-2.4-3.4-5.2-3.4-8.5s1-6.1 3.4-8.5z"/>'),
    svc: P('<path d="M12 3.5c-2.5 3-5.5 4.6-5.5 8.2a5.5 5.5 0 0 0 11 0C17.5 8.1 14.5 6.5 12 3.5z"/>'),
    card: P('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>'),
    nfc: P('<path d="M7 8.5c1.9 2 1.9 5 0 7M10.5 6c3.2 3.3 3.2 8.7 0 12M14 3.5c4.6 4.7 4.6 12.3 0 17"/>'),
    tap: P('<rect x="7.5" y="3.5" width="9" height="17" rx="2.2"/><path d="M10.8 17.2h2.4M4 9.5c-1 1.6-1 3.4 0 5M20 9.5c1 1.6 1 3.4 0 5"/>'),
    link: P('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    cash: P('<rect x="3" y="7" width="18" height="10" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6.5 10v4M17.5 10v4"/>'),
    tag: P('<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.2"/>'),
    tHome: P('<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>'),
    tCard: P('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>'),
    tCal: P('<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
    tUsers: P('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18.2 14.5c2 .8 3.3 2.7 3.3 5.5"/>'),
    tGrid: P('<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>')
  };

  /* ── the tab bar: the same five as the app on the dashboard (js/studio-app.js), so the two pages read as one app.
        Home, Calendar, Clients and More open the dashboard's screens (#/home, #/calendar, #/clients, #/features). ── */
  var tabsEl = document.getElementById("tabs");
  var tab = function (href, icon, label, cur) {
    return '<li><a class="tab" href="' + href + '"' + (cur ? ' aria-current="page"' : "") + ">" + I[icon] + "<span>" + label + "</span></a></li>";
  };
  tabsEl.innerHTML = "<ul>" + tab("dashboard.html#/home", "tHome", "Home") + tab("checkout.html", "tCard", "Checkout", true) +
    tab("dashboard.html#/calendar", "tCal", "Calendar") + tab("dashboard.html#/clients", "tUsers", "Clients") + tab("dashboard.html#/features", "tGrid", "More") + "</ul>";

  /* ── data: live from the server, or this browser's demo bookings ── */
  var rows = [], sample = false, notice = null, loaded = false;
  var SETTLE = "lumevina_settlements";
  var demoCard = function (email) { var Pm = window.LumevinaPayments, c = Pm && Pm.getCard ? Pm.getCard(email) : null; return c ? c.brand + " •••• " + c.last4 : null; };
  var demoRows = function () {
    var settle = lget(SETTLE, {});
    var list = lget("lumevina_bookings", []).map(function (b, i) {
      var key = b.order || [b.date, b.time, b.email].join("|");
      var s = settle[key] || {};
      return {
        id: key, idx: i, date: b.date, start_min: b.time, dur_min: b.dur || 60, services: b.services || [],
        names: (b.services || []).map(svcName).join(" + "), name: b.name, email: b.email, phone: b.phone || "",
        status: b.cancelled ? "cancelled" : s.status === "paid" ? "completed" : s.status === "no-show" ? "no_show" : "held",
        paid_cents: Math.round((b.paid || 0) * 100), card: demoCard(b.email), membership_facial: !!b.memberCredit, member: b.memberCredit ? { plan: b.memberCredit } : null,
        balance_paid_cents: s.paid != null ? Math.round(s.paid * 100) : null
      };
    });
    if (list.length) return list;
    sample = true;
    var d = function (n) { var x = new Date(); x.setDate(x.getDate() + n); return dayKey(x); };
    return [
      { id: "s1", date: d(0), start_min: 720, dur_min: 60, services: ["lumevina-custom-facial"], names: "Lumevina Custom Facial", name: "Maya Chen", email: "maya@example.com", status: "held", paid_cents: 0, card: "Visa •••• 4242", member: { plan: "Glow" }, membership_facial: true },
      { id: "s2", date: d(0), start_min: 870, dur_min: 60, services: ["brazilian-wax"], names: "Brazilian Wax", name: "Jordan Ellis", email: "jordan@example.com", status: "held", paid_cents: 3000, card: "Mastercard •••• 5555" },
      { id: "s3", date: d(-1), start_min: 660, dur_min: 90, services: ["glow-premium-facial"], names: "Glow Premium Facial", name: "Priya Shah", email: "priya@example.com", status: "held", paid_cents: 0, card: null }
    ].map(function (r) { r.sample = true; return r; });
  };
  var listCall = function () {
    var from = new Date(); from.setDate(from.getDate() - 14);
    var to = new Date(); to.setDate(to.getDate() + 1);
    return call("studio-book", { action: "list", from: dayKey(from), to: dayKey(to) });
  };
  var load = function () {
    if (!LIVE) { sample = false; rows = demoRows(); loaded = true; if (view === "list") paintList(); return; }
    if (!studioKey()) { rows = []; loaded = true; notice = { t: "Sign in to Studio (on Home) and your guests show up here." }; if (view === "list") paintList(); return; }
    listCall().then(function (j) { rows = j.bookings || []; TAP_OK = !!(j.features && j.features.tap_app); notice = null; loaded = true; if (view === "list") paintList(); },
      function (e) { loaded = true; notice = { t: e && e.reason === "studio_key" ? "Studio signed you out. Open Home and sign in again." : "Couldn’t load your guests. Check the connection.", bad: true }; if (view === "list") paintList(); });
  };

  /* ── 1 · who's waiting ── */
  var dayWord = function (k) {
    if (k === today) return "";
    var y = new Date(); y.setDate(y.getDate() - 1);
    return k === dayKey(y) ? "Yesterday" : keyDate(k).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };
  var estBalance = function (r) {
    var ids = r.services || [], due = 0;
    ids.forEach(function (id) { due += svcCents(id); });
    if (r.membership_facial && ids.length) due -= svcCents(ids[0]);
    return Math.max(0, due - (r.paid_cents || 0));
  };
  var guestHtml = function (r, done) {
    var meta = [];
    var dw = dayWord(r.date);
    meta.push(esc((dw ? dw + " · " : "") + fmtTime(r.start_min)));
    if (done) meta.push("checked out");
    else {
      if (r.paid_cents) meta.push('<span class="ok">Deposit ' + money(r.paid_cents) + " paid</span>");
      if (r.membership_facial) meta.push('<span class="ok">Membership facial</span>');
      if (!r.card) meta.push('<span class="no">No card on file</span>');
    }
    var right = done ? "<strong>" + (r.balance_paid_cents != null ? money(r.balance_paid_cents + (r.tip_cents || 0)) : "Paid") + "</strong><small>paid</small>"
      : "<strong>" + money(estBalance(r)) + "</strong><small>balance</small>";
    return '<li><button type="button" class="guest' + (done ? " is-done" : "") + '"' + (done ? " disabled" : ' data-open="' + esc(r.id) + '"') + ">" +
      '<span class="av" aria-hidden="true">' + esc(initials(r.name || r.email)) + "</span>" +
      '<span><span class="g-name">' + esc(r.name || r.email) + '</span><span class="g-what" style="display:block">' + esc(r.names || (r.services || []).map(svcName).join(" + ")) + "</span>" +
      '<span class="g-meta">' + meta.join(" · ") + "</span></span>" +
      '<span class="g-due num">' + right + "</span></button></li>";
  };
  var paintList = function () {
    view = "list"; cur = null; stopPoll();
    document.getElementById("paybar").hidden = true;
    tabsEl.hidden = false;
    var ae = document.activeElement, caret = ae && ae.id === "pick-q" ? ae.selectionStart : null;
    var date = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    var html = '<div class="view"><p class="kicker">' + esc(date) + '</p><h1 class="title">Check out</h1>';
    if (!ON) {
      html += '<p class="lede">Guests appear here once booking moves to Lumevina. Until then, sell to someone at the studio from your Clients list.</p>' +
        '<div class="empty" style="padding-top:2rem"><a class="btn btn-solid" href="dashboard.html#clients">Open your Clients</a></div></div>';
      root.innerHTML = html; return;
    }
    /* anyone: booked on the website, booked in GlossGenius, or walking in. Find them, tap, and it's their cart (Dec 9 2026) */
    html += '<label class="sr" for="pick-q">Find a client</label><input id="pick-q" type="search" placeholder="Find a client: name, phone or email" autocomplete="off" value="' + esc(pick.q) + '">' +
      '<button type="button" class="rowlink" data-newclient="1"><span class="rl-i">' + I.plus + '</span><span class="rl-t">Add new client<small>Someone who isn’t in your list yet</small></span>' + I.go + "</button>";
    if (notice) html += '<p class="note' + (notice.bad ? " is-bad" : "") + '">' + esc(notice.t) + "</p>";
    var waiting = rows.filter(function (r) { return r.status === "held" && r.date <= today; })
      .sort(function (a, b) { return (a.date + pad(a.start_min / 30 | 0)).localeCompare(b.date + pad(b.start_min / 30 | 0)) || a.start_min - b.start_min; });
    var done = rows.filter(function (r) { return r.status === "completed" && r.date === today; });
    if (waiting.length) html += '<h2 class="sec"><span>Booked on your website</span><b class="num">' + waiting.length + '</b></h2><ul class="guests">' + waiting.map(function (r) { return guestHtml(r, false); }).join("") + "</ul>";
    html += '<h2 class="sec"><span id="pick-h">' + (pick.q.trim() ? "Matches" : "Your clients") + '</span></h2><p class="msg" id="pick-msg" role="status"></p><ul class="guests" id="pick-list"></ul>';
    if (done.length) html += '<h2 class="sec"><span>Done today</span><b class="num">' + done.length + '</b></h2><ul class="guests">' + done.map(function (r) { return guestHtml(r, true); }).join("") + "</ul>";
    if (sample && waiting.length) html += '<p class="demo">Sample guests, until real bookings arrive.</p>';
    root.innerHTML = html + "</div>";
    drawPick();
    if (!pick.loaded) searchPick();
    if (caret != null) { var qi = document.getElementById("pick-q"); if (qi) { qi.focus(); try { qi.setSelectionRange(caret, caret); } catch (x) { /* search inputs */ } } }
  };

  /* ── 2 · a guest's checkout ──
     The cart is a list of lines: a service (the same service twice is a quantity of two) or a product. */
  var view = "list", cur = null, st = null, timer = 0, seq = 0, edit = null;
  var rowById = function (id) { for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === String(id)) return rows[i]; return null; };
  var itemOf = function (id) { return INV && INV.get(id); };
  var menuCents = function (kind, id) { if (kind === "s") return svcCents(id); var it = itemOf(id); return it ? Math.round(it.price * 100) : 0; };
  /* a New sale's line at the price she typed (Dec 9 2026: "in GlossGenius you just type the price"); otherwise the menu's */
  var unitCents = function (kind, id) { var o = st && st.prices && st.prices[kind + ":" + id]; return o != null ? o : menuCents(kind, id); };
  var stockOf = function (p) { return p && p.stock != null && isFinite(Number(p.stock)) ? Number(p.stock) : Infinity; };
  var qtyOf = function (id) { for (var i = 0; i < st.products.length; i++) if (st.products[i].id === id) return st.products[i].qty; return 0; };
  var svcGroups = function () {
    var order = [], cnt = {};
    st.services.forEach(function (id) { if (!cnt[id]) { cnt[id] = 0; order.push(id); } cnt[id]++; });
    return order.map(function (id) { return { id: id, qty: cnt[id] }; });
  };
  var svcQty = function (id) { return st.services.filter(function (x) { return x === id; }).length; };
  var setSvcQty = function (id, n) {
    var out = [], placed = false, i;
    st.services.forEach(function (x) { if (x === id) { if (!placed) { for (i = 0; i < n; i++) out.push(id); placed = true; } } else out.push(x); });
    if (!placed) for (i = 0; i < n; i++) out.push(id);
    st.services = out;
  };
  var setProdQty = function (id, n) {
    st.products = st.products.filter(function (p) { return p.id !== id; });
    if (n > 0) st.products.push({ id: id, qty: n });
  };
  var toast = function (t) {
    var old = document.querySelector(".toast"); if (old) old.remove();
    var el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); el.textContent = t; document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2800);
  };

  /* discounts: one per item (dollars or percent off each), one for the whole cart; the server takes them as a single amount */
  var perItemDisc = function (kind, id) {
    var d = st.ldisc[kind + ":" + id]; if (!d || !(d.v > 0)) return 0;
    var u = unitCents(kind, id);
    return d.mode === "pct" ? Math.min(u, Math.round(u * Math.min(100, d.v) / 100)) : Math.min(u, Math.round(d.v * 100));
  };
  var lineDiscTotal = function () {
    var t = 0;
    svcGroups().forEach(function (g) { t += perItemDisc("s", g.id) * g.qty; });
    st.products.forEach(function (p) { t += perItemDisc("p", p.id) * p.qty; });
    return t;
  };
  var subtotal = function () {
    var t = 0;
    st.services.forEach(function (id) { t += unitCents("s", id); });
    st.products.forEach(function (p) { t += unitCents("p", p.id) * p.qty; });
    (st.custom || []).forEach(function (c) { t += c.cents * c.qty; });
    return t;
  };
  /* custom charges marked as a product are taxed like one */
  var taxedCustom = function () { var t = 0; (st.custom || []).forEach(function (c) { if (c.taxable) t += c.cents * c.qty; }); return t; };
  var cartDisc = function () {
    var g = st.gdisc; if (!g || !(g.v > 0)) return 0;
    var base = Math.max(0, subtotal() - lineDiscTotal());
    return Math.min(base, g.mode === "pct" ? Math.round(base * Math.min(100, g.v) / 100) : Math.round(g.v * 100));
  };
  var discountCents = function () { return lineDiscTotal() + cartDisc(); };
  /* the products' part of the discount (their own discounts, plus their share of a whole-cart one): sales tax is on what's left */
  var productDiscCents = function () {
    var own = 0, prod = 0;
    st.products.forEach(function (p) { own += perItemDisc("p", p.id) * p.qty; prod += unitCents("p", p.id) * p.qty; });
    prod += taxedCustom();
    var base = Math.max(0, subtotal() - lineDiscTotal());
    var share = base > 0 ? Math.round(cartDisc() * Math.max(0, prod - own) / base) : 0;
    return Math.min(prod, own + share);
  };

  var demoQuote = function (r, inp) {
    var lines = [], due = 0, gift = null;
    var ids = inp.services && inp.services.length ? inp.services : (r.services || []);   /* like the server: none chosen means the booked visit */
    ids.forEach(function (id) { lines.push({ label: svcName(id), cents: svcCents(id) }); due += svcCents(id); });
    if (r.membership_facial && ids.length) { var c = svcCents(ids[0]); lines.push({ label: "Membership facial", cents: -c }); due -= c; }
    (inp.products || []).forEach(function (p) { var it = itemOf(p.id); if (!it) return; var c2 = Math.round(it.price * 100) * p.qty; lines.push({ label: it.name + " × " + p.qty, cents: c2 }); due += c2; });
    var gross = due, prodCents = 0;
    (inp.products || []).forEach(function (p) { var it = itemOf(p.id); if (it) prodCents += Math.round(it.price * 100) * p.qty; });
    var disc = Math.min(Math.max(0, due), Math.round(inp.discount_cents || 0));
    if (disc) { lines.push({ label: "Discount", cents: -disc }); due -= disc; }
    var T = window.LumevinaTax, tax = T ? T.product(prodCents, gross, disc, inp.product_discount_cents) : 0;
    if (tax) { lines.push({ label: "Sales tax (" + Math.round(T.rate() * 100000) / 1000 + "% on products)", cents: tax }); due += tax; }
    var dep = Math.min(Math.max(0, due), r.paid_cents || 0);
    if (dep) { lines.push({ label: "Deposit already paid", cents: -dep }); due -= dep; }
    var code = String(inp.gift_code || "").trim().toUpperCase();
    if (code && GC && due > 0) {
      var cov = Math.round(GC.quote(code, due / 100) * 100);
      if (cov) { gift = { code: code, cents: cov }; lines.push({ label: "Gift certificate " + code.slice(-4), cents: -cov }); due -= cov; }
    }
    return { lines: lines, due_cents: Math.max(0, due), points_balance: 0, card: r.card, gift: gift };
  };
  var input = function () {
    return { services: st.services, products: st.products, discount_cents: discountCents(), product_discount_cents: productDiscCents(), points: st.points, gift_code: st.gift || undefined,
      custom: (st.custom || []).map(function (c) { return { label: c.label, cents: c.cents, qty: c.qty, taxable: !!c.taxable }; }), prices: st.prices || {} };
  };
  /* a New sale's total: the same sums as functions/studio → sale (no deposit, no membership facial, no gift certificate) */
  /* Lumevina's First-Ever Holiday Sale (Dec 18–21, js/holiday.js), at the studio too (Dec 19 2026): skincare from her shelf 20% off,
     or 25% off all of it from $200 of skincare at regular price, by itself, ending by itself. The same sums as the server
     (_shared/sales.ts): a line whose price she typed keeps her price; a discount typed on top isn't taken (one promotion). */
  var HOLI = function () { return window.LumevinaHoliday || null; };
  var saleQuote = function (inp) {
    var lines = [], due = 0, taxBase = 0, H = HOLI(), skin = [], typedP = function (id) { return st && st.prices && st.prices["p:" + id] != null; };
    (inp.services || []).forEach(function (id) { var sc = unitCents("s", id); lines.push({ label: svcName(id), cents: sc }); due += sc; });
    (inp.products || []).forEach(function (p) { var it = itemOf(p.id); if (!it) return; var u = unitCents("p", p.id), c = u * p.qty; lines.push({ label: it.name + " × " + p.qty, cents: c }); due += c; taxBase += c;
      if (H && !typedP(p.id) && H.isSkincare(it.cat, it.kind)) skin.push({ cents: u, qty: p.qty }); });
    (inp.custom || []).forEach(function (c) { var cc = c.cents * c.qty; lines.push({ label: c.label + (c.qty > 1 ? " × " + c.qty : ""), cents: cc }); due += cc; if (c.taxable) taxBase += cc; });
    var skinBase = skin.reduce(function (a, x) { return a + x.cents * x.qty; }, 0), pct = H && skinBase ? H.skincarePct(skinBase) : 0, refused = null;
    if (pct) {
      var off = skin.reduce(function (a, x) { return a + (x.cents - Math.round(x.cents * (100 - pct) / 100)) * x.qty; }, 0);
      if (off > 0) { lines.push({ label: "Holiday sale: " + pct + "% off skincare", cents: -off }); due -= off; taxBase -= off; }
      if (Math.round(inp.discount_cents || 0) > 0) refused = "the holiday sale (" + pct + "% off skincare)";
    }
    var gross = due;
    var disc = pct ? 0 : Math.min(Math.max(0, due), Math.round(inp.discount_cents || 0));
    if (disc) { lines.push({ label: "Discount", cents: -disc }); due -= disc; }
    var T = window.LumevinaTax, tax = T && taxBase ? T.product(taxBase, gross, disc, disc ? inp.product_discount_cents : 0) : 0;
    if (tax) { lines.push({ label: "Sales tax (" + Math.round(T.rate() * 100000) / 1000 + "% on products)", cents: tax }); due += tax; }
    return { lines: lines, due_cents: Math.max(0, due), points_balance: 0, card: cur && cur.card, holiday_sale_pct: pct || null, discount_refused: refused };
  };
  var hasLines = function () { return st.services.length + st.products.length + (st.custom || []).length > 0; };
  var METHODS = {
    card: { name: "Card on file", icon: "card" },
    /* Dec 9 2026: she charges it in the Stripe app (+ → Tap to Pay), then records it here; the server finds that payment and puts the client on it */
    tap_app: { name: "Tap to Pay", icon: "nfc", sub: "Charged in the Stripe app" },
    /* not a card tapped on her phone (that needs a native iPhone app): a code they scan to pay on their own phone */
    tap: { name: "Scan to pay", icon: "tap", sub: "They scan a code and pay on their phone" },
    link: { name: "Pay link", icon: "link", sub: "Text or show it. They enter the card on Stripe’s secure page" },
    cash: { name: "Cash", icon: "cash", sub: "Record it" },
    other: { name: "Other", icon: "tag", sub: "Zelle, Venmo, Apple Cash or anything else" }
  };
  /* Tap to Pay shows once the server says it knows it (studio-book list → features.tap_app); an older server would book it as cash */
  var tapOk = function () { return !LIVE || TAP_OK; };
  var TAP_OK = false;
  var payOrder = function () { return ["card", "tap_app", "tap", "link", "cash", "other"].filter(function (k) { return k !== "tap_app" || tapOk(); }); };
  /* sign & tip comes after the payment, here for the card on file, Tap to Pay, cash or other; a link or code on their phone */
  var tipHere = function () { return ["card", "tap_app", "cash", "other"].indexOf(st.method) >= 0; };
  var tipBase = function () {   /* on the whole bill, not just what's left after the deposit and any gift certificate */
    var q = st.quote; if (!q) return 0;
    var pre = 0; q.lines.forEach(function (l) { if (l.cents < 0 && /deposit|gift certificate/i.test(l.label)) pre += -l.cents; });
    var tax = 0; q.lines.forEach(function (l) { if (/sales tax/i.test(l.label)) tax += l.cents; });
    return Math.max(0, q.due_cents + pre - tax);
  };
  var tipHtml = function () {
    if (!st.quote || st.quote.due_cents <= 0) return "";
    return st.method === "tap" || st.method === "link" ? '<p class="note">They pay, then sign and add a tip on their phone.</p>'
      : tipHere() ? '<p class="note">After the payment, hand them your phone to sign and add a tip.</p>' : "";
  };
  /* a pay link's expiry (Dec 9 2026): No expiry, 1, 3, 7 days or her own number; the last choice is remembered */
  var LXK = "lumevina_link_days";
  var linkDays = function () { var d = Math.round(Number(st.linkDays) || 0); return d > 0 ? Math.min(d, 365) : 0; };
  var expWhen = function (d) { var x = new Date(Date.now() + d * 86400000); return x.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + ", " + x.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };
  var expHtml = function () {
    if (st.method !== "link") return "";
    var d = linkDays(), preset = [0, 1, 3, 7].indexOf(d) >= 0 && !st.linkCustom;
    return '<h2 class="sec"><span>Link expires</span></h2><div class="pills wrap exp-pills" role="group" aria-label="Link expires">' +
      [[0, "No expiry"], [1, "1 day"], [3, "3 days"], [7, "7 days"]].map(function (o) {
        return '<button type="button" class="pill" data-exp="' + o[0] + '" aria-pressed="' + (preset && d === o[0]) + '">' + o[1] + "</button>";
      }).join("") + '<button type="button" class="pill" data-exp="custom" aria-pressed="' + !preset + '">Custom</button></div>' +
      (!preset ? '<div class="exp-custom"><label for="lx-days">Days</label><input id="lx-days" type="number" inputmode="numeric" min="1" max="365" step="1" value="' + (d || "") + '" placeholder="e.g. 14"></div>' : "") +
      '<p class="note" id="lx-note">' + (d ? "Stops taking payments " + esc(expWhen(d)) + "." : "Stays open until it’s paid or you close the visit.") + "</p>";
  };
  var totalNow = function () { return st.quote ? st.quote.due_cents : 0; };
  var emptySale = function () { return cur && cur.walkin && !hasLines(); };
  var goLabel = function () {
    var total = money(totalNow());
    return st.method === "card" ? "Charge " + total + (cur && cur.card ? " to " + cur.card : "") : st.method === "tap_app" ? (st.tapMiss ? "Record it anyway · " : "Paid with Tap to Pay · ") + total : st.method === "tap" ? "Show the pay code · " + total : st.method === "link" ? "Send a pay link · " + total : st.method === "cash" ? "Record " + total + " cash" : "Record " + total + " paid another way";
  };
  var openCheckout = function (id) {
    var r = rowById(id); if (!r) return;
    cur = r; view = "co"; seq++; stopPoll();
    st = { services: (r.services || []).slice(0, MAX_SERVICES), products: [], custom: [], ldisc: {}, gdisc: { mode: "usd", v: 0 }, gift: "", giftTry: false, points: 0,
      method: r.card ? "card" : "cash", quote: null, busy: false, msg: "", bad: false, url: "", linkDays: lget(LXK, 0), linkCustom: [0, 1, 3, 7].indexOf(lget(LXK, 0)) < 0 };
    paintCo(); requote(); window.scrollTo(0, 0);
  };
  var chipsHtml = function (r) {
    var c = [];
    if (r.paid_cents) c.push('<span class="chip ok">Deposit ' + money(r.paid_cents) + " paid</span>");
    if (r.membership_facial) c.push('<span class="chip ok">Membership facial</span>');
    c.push(r.card ? '<span class="chip">' + esc(r.card) + "</span>" : '<span class="chip no">No card on file</span>');
    return '<div class="chips">' + c.join("") + "</div>";
  };
  /* what she sells most (her own checkouts here), then the rest of the shelf: one tap each, right on the screen */
  var shelf = function () { return INV ? INV.live().filter(function (p) { var s = INV.status(p); return s === "in" || s === "low"; }) : []; };
  var quickHtml = function () {
    var counts = {};
    var tally = function (items) { (items || []).forEach(function (p) { if (p && p.id) counts[p.id] = (counts[p.id] || 0) + (p.qty || 1); }); };
    var s = lget(SETTLE, {}); Object.keys(s).forEach(function (k) { tally(s[k] && s[k].products); });
    lget("lumevina_sales", []).forEach(function (o) { tally(o && o.items); });
    var q = shelf().filter(function (p) { return !qtyOf(p.id); }).sort(function (a, b) { return (counts[b.id] || 0) - (counts[a.id] || 0); }).slice(0, 8);
    if (!q.length) return "";
    return '<div class="quick" role="group" aria-label="Add from your shelf">' + q.map(function (p) {
      return '<button type="button" class="qa" data-padd="' + esc(p.id) + '"><span class="qa-n">' + esc(p.name) + '</span><span class="qa-p num">+ ' + money(Math.round(p.price * 100)) + "</span></button>";
    }).join("") + "</div>";
  };
  var lineHtml = function (kind, id, qty) {
    var it = kind === "p" ? itemOf(id) : null;
    var name = kind === "s" ? svcName(id) : (it ? it.name : id);
    var unit = unitCents(kind, id), off = perItemDisc(kind, id) * qty, menu = menuCents(kind, id), each = unit - (qty ? off / qty : 0);
    var bits = [];
    if (qty > 1) bits.push(qty + " × " + money(each));
    if (it && it.brand) bits.push(esc(it.brand));
    if (each !== menu) bits.push("menu " + money(menu));
    var thumb = it && it.photo ? '<img src="' + esc(it.photo) + '" alt="" loading="lazy" width="48" height="48">' : I[kind === "s" ? "svc" : "shelf"];
    return '<li><button type="button" class="cl" data-edit="' + kind + ":" + esc(id) + '"><span class="thumb thumb-s">' + thumb + '</span><span class="cl-t"><span class="cl-n">' + esc(name) + "</span>" +
      (bits.length ? '<span class="cl-s">' + bits.join(" · ") + "</span>" : "") + '</span><span class="cl-p num">' + money(unit * qty - off) + "</span>" + I.go + "</button></li>";
  };
  var customLineHtml = function (c, i) {
    return '<li><button type="button" class="cl" data-cedit="' + i + '"><span class="thumb thumb-s">' + I.tag + '</span><span class="cl-t"><span class="cl-n">' + esc(c.label) + "</span>" +
      '<span class="cl-s">' + (c.qty > 1 ? c.qty + " × " + money(c.cents) + " · " : "") + (c.taxable ? "Custom charge · taxed" : "Custom charge") + '</span></span><span class="cl-p num">' + money(c.cents * c.qty) + "</span>" + I.go + "</button></li>";
  };
  var promoSummary = function () {
    var bits = [], q = st.quote;
    var d = discountCents(); if (d) bits.push(money(d) + " off");
    if (q && q.gift) bits.push("Gift certificate " + money(q.gift.cents));
    if (st.points) bits.push(st.points + " points");
    return bits.length ? bits.join(" · ") : "";
  };
  var paintCo = function () {
    var r = cur; if (!r) return;
    tabsEl.hidden = true;
    var q = st.quote;
    var lines = svcGroups().map(function (g) { return lineHtml("s", g.id, g.qty); }).join("") + st.products.map(function (p) { return lineHtml("p", p.id, p.qty); }).join("") +
      (st.custom || []).map(customLineHtml).join("");
    if (!lines) lines = '<li class="none">Your cart is empty. Tap <strong>Add more</strong> for a service, a product or a custom charge.</li>';
    var sum = "";
    if (q) {
      sum = '<li><span>Subtotal</span><span>' + money(subtotal()) + "</span></li>" +
        q.lines.filter(function (l) { return l.cents < 0 || /sales tax/i.test(l.label); }).map(function (l) { return '<li class="' + (/deposit/i.test(l.label) ? "dep" : "") + '"><span>' + esc(l.label) + "</span><span>" + money(l.cents) + "</span></li>"; }).join("");
      sum += '<li class="due"><span>Amount due</span><strong class="num">' + money(q.due_cents) + "</strong></li>";
    } else sum = '<li class="due"><span>Amount due</span><strong class="num">…</strong></li>';
    var M = METHODS[st.method] || METHODS.cash;
    var msg = st.msg ? esc(st.msg) : "";
    root.innerHTML = '<div class="view"><button type="button" class="back" data-back="1">' + I.chev + " Back</button>" +
      '<div class="who"><span class="av" aria-hidden="true">' + esc(initials(r.name || r.email)) + '</span><div><h1>' + esc(r.name || r.email) + "</h1><p>" + (r.walkin ? "New sale" + (r.name && r.email ? " · " + esc(r.email) : "") + ' · <button type="button" class="linkish" data-repick="1">Change client</button>' : esc(fmtTime(r.start_min)) + (dayWord(r.date) ? " · " + esc(dayWord(r.date)) : "")) + "</p></div></div>" + chipsHtml(r) +
      '<div class="sec cart-h"><span>Cart details</span><button type="button" class="addmore" data-sheet="addmore">' + I.plus + " Add more</button></div>" +
      '<ul class="lines">' + lines + "</ul>" + (INV ? quickHtml() : "") +
      '<button type="button" class="rowlink" data-sheet="promos"><span class="rl-i">' + I.tag + '</span><span class="rl-t">' + (r.walkin ? "Discounts" : "Promos, gift cards &amp; discounts") + (promoSummary() ? "<small>" + esc(promoSummary()) + "</small>" : "") + "</span>" + I.go + "</button>" +
      '<ul class="sum">' + sum + "</ul>" +
      '<h2 class="sec"><span>How they’re paying</span></h2><div class="pills wrap paypills" role="group" aria-label="How they’re paying">' +
        payOrder().map(function (k) {
          var Mk = METHODS[k], off = k === "card" && !r.card;
          var sub = k === "card" ? (r.card || "None saved") : k === "tap_app" ? "In the Stripe app" : k === "tap" ? "Code on your screen" : k === "link" ? "Text or copy it" : k === "cash" ? "Record it" : "Zelle, Venmo, Apple Cash or anything else";
          return '<button type="button" class="pill" data-pm="' + k + '" aria-pressed="' + (st.method === k) + '"' + (off ? " disabled" : "") + ">" + esc(Mk.name) + "<small>" + esc(sub) + "</small></button>";
        }).join("") + "</div>" +
      expHtml() + tipHtml() + (st.method === "tap_app" && !st.tapMiss && q && q.due_cents > 0 ? '<p class="note">First charge <strong class="num">' + money(totalNow()) + "</strong> in the Stripe app: tap <strong>+</strong>, then <strong>Tap to Pay</strong>. When it goes through, tap the button below and the sale is saved with " + esc(String(r.name || "the client").split(" ")[0]) + "’s details.</p>" : "") +
      '<p class="msg' + (st.bad ? " is-bad" : "") + '" role="status">' + msg + "</p>" +
      (st.tapMiss ? '<button type="button" class="linkish" data-taplook="1">Look in Stripe again</button>' : "") + "</div>";
    var pb = document.getElementById("paybar");
    pb.hidden = false;
    pb.innerHTML = '<div class="paybar-in"><div class="tot"><span>Total</span><strong class="num">' + money(totalNow()) + '</strong></div><button type="button" class="btn btn-solid" data-go="1"' + (st.busy || !q || emptySale() ? " disabled" : "") + ">" + (st.busy ? "One moment…" : emptySale() ? "Add something first" : esc(goLabel())) + "</button></div>";
  };
  var requote = function () {
    clearTimeout(timer);
    var mine = seq;
    timer = setTimeout(function () {
      var got = cur.walkin ? Promise.resolve(saleQuote(input()))
        : LIVE && !cur.sample ? call("studio-book", Object.assign({ action: "quote", id: cur.id }, input())).then(function (j) { return j.quote; })
        : Promise.resolve(demoQuote(cur, input()));
      got.then(function (quote) {
        if (mine !== seq || view !== "co") return;
        st.quote = quote; st.bad = false; st.msg = ""; st.tapMiss = false;
        /* one discount per visit: the client already has one, so hers isn't added (the server decides) */
        if (quote && quote.discount_refused) { st.msg = "One discount per visit: " + (cur.name || "this client") + " already has " + quote.discount_refused + ", so your discount isn’t added."; st.bad = true; }
        /* the holiday skincare sale (Dec 18–21): on by itself; not with another promotion already on the visit, and points wait */
        if (quote && quote.points_refused) { st.msg = "Only one promotion or reward may be applied per booking or order: this visit has " + quote.points_refused + ", so Glow Points aren’t used."; st.bad = true; }
        if (quote && quote.holiday_refused) { st.msg = "Only one promotion or reward may be applied per booking or order: this visit already has " + quote.holiday_refused + ", so the holiday skincare sale isn’t added."; st.bad = true; }
        /* the holiday $25 bonus code: only on a full-price facial, Jan 1–Mar 31 2027, with nothing else on the visit (the server decides) */
        if (quote && quote.gift_refused) { st.msg = quote.gift_refused === "bonus_combine" ? "Only one promotion or reward may be applied per booking or order. The $25 holiday bonus isn’t taken on this visit."
          : quote.gift_refused === "bonus_dates" ? "The $25 holiday bonus can be used January 1 – March 31, 2027 only." : quote.gift_refused === "bonus_facial" ? "The $25 holiday bonus is for a full-price facial only." : "This holiday bonus can’t be used here."; st.bad = true; }
        keepScroll(paintCo); drawPromosMsg();
        /* only the line total: redrawing the sheet would take the price box away mid-typing */
        if (edit && layer.querySelector("#edit-total")) {
          var ek = edit.kind, eid = edit.id, eq = ek === "s" ? svcQty(eid) : qtyOf(eid);
          if (!eq) closeSheet(); else layer.querySelector("#edit-total").textContent = "Line total: " + money((unitCents(ek, eid) - perItemDisc(ek, eid)) * eq);
        }
        if (layer.querySelector(".pm-amt")) layer.querySelector(".pm-amt").textContent = money(totalNow());
      }, function () { if (mine !== seq || view !== "co") return; st.msg = "Couldn’t work out the total. Check the connection."; st.bad = true; keepScroll(paintCo); });
    }, 120);
  };
  var keepScroll = function (fn) {
    var y = window.pageYOffset, a = document.activeElement, id = a && a.id, pos = a && a.selectionStart;
    fn(); window.scrollTo(0, y);
    if (id && !layer.firstChild) { var el = document.getElementById(id); if (el && el.focus) { el.focus(); try { if (pos != null) el.setSelectionRange(pos, pos); } catch (e) { /* number inputs */ } } }
  };

  /* pay and record: live through the server; the demo records it in this browser's books */
  var finish = function (r, method, inp, confirmed) {
    if (r.walkin) return finishSale(r, method, inp, confirmed);
    if (LIVE && !r.sample) {
      return call("studio-book", Object.assign({ action: "checkout", id: r.id, method: method === "tap" ? "link" : method, unmatched: method === "tap_app" && !!st.tapMiss, expires_days: method === "link" ? linkDays() : 0 }, inp)).then(function (j) {
        if (j.url) return { url: j.url };
        if (INV && INV.refresh) INV.refresh();
        return { charged: j.quote ? j.quote.charge_cents : 0, points: j.points || 0, tap: j.tap || null };
      });
    }
    /* demo: a pay code or link has no payment behind it, so it waits for "Mark as paid" */
    if ((method === "tap" || method === "link") && !confirmed) return Promise.resolve({ url: location.href.split("#")[0] + "#demo-pay" });
    var quote = demoQuote(r, inp);
    if (r.sample) { r.status = "completed"; r.balance_paid_cents = quote.due_cents; r.tip_cents = inp.tip_cents || 0; }
    else {
      var settle = lget(SETTLE, {});
      settle[r.id] = { status: "paid", method: method === "card" || method === "tap_app" ? "card" : method === "cash" ? "cash" : "other", at: new Date().toISOString(), paid: quote.due_cents / 100, tip: (inp.tip_cents || 0) / 100, products: inp.products };
      lset(SETTLE, settle);
    }
    (inp.products || []).forEach(function (p) { if (INV && INV.sell) INV.sell(p.id, p.qty); });
    if (quote.gift && GC && GC.spend) GC.spend(quote.gift.code, quote.gift.cents / 100, { note: "At checkout, " + (r.name || r.email), where: "studio" });
    document.dispatchEvent(new Event("lumevina:books"));
    return Promise.resolve({ charged: quote.due_cents + (inp.tip_cents || 0) });
  };
  /* a New sale: live through functions/studio → sale; the demo keeps it in this browser like the Clients list's sale does */
  var finishSale = function (r, method, inp, confirmed) {
    if (LIVE) {
      return call("studio", { action: "sale", email: r.email, name: r.name, phone: r.phone, items: inp.products, services: inp.services, custom: inp.custom, prices: inp.prices,
        discount_cents: inp.discount_cents, product_discount_cents: inp.product_discount_cents, tip_cents: inp.tip_cents || 0, method: method === "tap" ? "link" : method, expires_days: method === "link" ? linkDays() : 0,
        unmatched: method === "tap_app" && !!st.tapMiss, returnUrl: location.origin + location.pathname.replace(/[^/]*$/, "") }).then(function (j) {
        st.order = j.order && j.order.id;
        if (j.url) return { url: j.url };
        if (INV && INV.refresh) INV.refresh();
        document.dispatchEvent(new Event("lumevina:books"));
        return { charged: j.order ? j.order.total_cents : totalNow(), points: j.points || 0, tap: j.tap || null };
      });
    }
    if ((method === "tap" || method === "link") && !confirmed) return Promise.resolve({ url: location.href.split("#")[0] + "#demo-pay" });
    var q = saleQuote(inp), all = lget("lumevina_sales", []);
    all.unshift({ id: "S-" + Date.now().toString(36).toUpperCase(), at: new Date().toISOString(), email: r.email, name: r.name,
      items: (inp.products || []).map(function (p) { var it = itemOf(p.id); return { id: p.id, name: it ? it.name : p.id, qty: p.qty, price_cents: Math.round((it ? it.price : 0) * 100) }; })
        .concat((inp.services || []).map(function (id) { return { id: id, name: svcName(id), qty: 1, price_cents: svcCents(id), kind: "service" }; }))
        .concat((inp.custom || []).map(function (c) { return { id: "custom", name: c.label, qty: c.qty, price_cents: c.cents, kind: c.taxable ? "custom_tax" : "custom" }; })),
      total_cents: q.due_cents + (inp.tip_cents || 0), tip_cents: inp.tip_cents || 0, method: method === "tap" ? "link" : method, points: Math.round(q.due_cents / 100) });
    lset("lumevina_sales", all.slice(0, 200));
    (inp.products || []).forEach(function (p) { if (INV && INV.sell) INV.sell(p.id, p.qty); });
    document.dispatchEvent(new Event("lumevina:books"));
    return Promise.resolve({ charged: q.due_cents + (inp.tip_cents || 0), points: Math.round(q.due_cents / 100) });
  };
  var soldNow = function () {
    return st.products.map(function (p) { var it = itemOf(p.id); return { name: it ? it.name : p.id, qty: p.qty, left: it && stockOf(it) !== Infinity ? stockOf(it) - p.qty : null }; });
  };
  var pay = function () {
    if (st.busy || !st.quote || emptySale()) return;
    st.busy = true; st.msg = st.method === "card" ? "Charging the card…" : st.method === "tap_app" && !st.tapMiss ? "Finding the payment in Stripe…" : "Saving…"; st.bad = false; keepScroll(paintCo);
    var inp = input(), r = cur, lines = st.quote.lines.slice(), sold = soldNow();
    var method = st.method, base = tipBase(), signNext = tipHere() && st.quote.due_cents > 0;
    inp.tip_cents = 0;
    finish(r, method, inp).then(function (res) {
      st.busy = false;
      if (res.url) { st.url = res.url; st.msg = ""; keepScroll(paintCo); linkSheet(res.url, inp, lines, sold); return; }
      if (signNext) paintSign({ r: r, res: res, lines: lines, sold: sold, method: method, base: base, order: st.order });
      else paintDone(r, res, lines, sold);
      if (LIVE && !r.sample) load();
    }, function (err) {
      st.busy = false; st.bad = true;
      var reason = err && err.reason;
      if (reason === "tap_not_found") {
        st.tapMiss = true;
        st.msg = (err.checked === false ? "Stripe didn’t answer, so I couldn’t find the payment. "
          : "There’s no " + money(err.cents || totalNow()) + " Tap to Pay in Stripe from the last 30 minutes. Check the amount in the Stripe app. ") +
          "If it went through, record it anyway.";
        keepScroll(paintCo); return;
      }
      st.msg = reason === "no_card" ? "There’s no card on file. Choose Tap to Pay, Scan to pay, a pay link or cash, or ask them for a card."
        : reason === "email" ? "Check the client’s email: the receipt goes there."
        : reason === "custom" ? "Check the custom charge: it needs a name and a price."
        : reason === "stock" ? "Only " + (err.left != null ? err.left : "a few") + " of " + (err.name || "that product") + " left on the shelf."
        : reason === "unavailable" ? "One product isn’t on the shelf any more. Take it off and try again."
        : reason === "studio_key" ? "Sign in to Studio again, then try once more."
        : /declin|insufficient|expired|authentication|card/.test(String(reason)) ? "The card didn’t go through (" + String(reason).replace(/_/g, " ") + "). Try Tap to Pay, Scan to pay or a pay link."
        : "That didn’t go through. Check the connection and try again.";
      keepScroll(paintCo);
    });
  };

  /* ── New sale: who it's for ── */
  var pick = { q: "", list: [], t: 0, seq: 0, msg: "", loaded: false };
  var lastVisit = function (d) {
    if (!d) return "";
    var x = new Date(String(d).slice(0, 10) + "T12:00:00"); if (isNaN(x)) return "";
    return "Last visit " + x.toLocaleDateString("en-US", x.getFullYear() === new Date().getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
  };
  var openSale = function (c) {
    cur = { id: "sale", walkin: true, name: c.name || "", email: String(c.email || "").toLowerCase(), phone: c.phone || "", card: c.card || "", services: [], paid_cents: 0, date: today, start_min: 0 };
    view = "co"; seq++; stopPoll(); closeSheet();
    st = { services: [], products: [], custom: [], prices: {}, ldisc: {}, gdisc: { mode: "usd", v: 0 }, gift: "", giftTry: false, points: 0,
      method: cur.card ? "card" : "cash", quote: null, busy: false, msg: "", bad: false, url: "", order: null, linkDays: lget(LXK, 0), linkCustom: [0, 1, 3, 7].indexOf(lget(LXK, 0)) < 0 };
    paintCo(); requote(); window.scrollTo(0, 0);
  };
  var demoClients = function () {
    var seen = {}, out = [];
    rows.concat(lget("lumevina_sales", [])).forEach(function (r) { var e = String(r.email || "").toLowerCase(); if (e && !seen[e]) { seen[e] = 1; out.push({ name: r.name || "", email: e, phone: r.phone || "", card: r.card || "" }); } });
    return out;
  };
  var drawPick = function () {
    var box = document.getElementById("pick-list"); if (!box) return;
    var h = document.getElementById("pick-h"); if (h) h.textContent = pick.q.trim() ? "Matches" : "Your clients";
    var msg = document.getElementById("pick-msg"); if (msg) msg.textContent = pick.msg;
    box.innerHTML = pick.list.slice(0, pick.q.trim() ? 60 : 20).map(function (c, i) {
      var sub = [c.email, c.phone].filter(Boolean).join(" · ");
      var meta = [lastVisit(c.last), c.card ? '<span class="ok">Card on file</span>' : ""].filter(Boolean);
      return '<li><button type="button" class="guest" data-pick="' + i + '"><span class="av" aria-hidden="true">' + esc(initials(c.name || c.email)) + "</span>" +
        '<span><span class="g-name">' + esc(c.name || c.email) + '</span><span class="g-what" style="display:block">' + esc(sub) + "</span>" +
        (meta.length ? '<span class="g-meta">' + meta.join(" · ") + "</span>" : "") + "</span>" + I.go + "</button></li>";
    }).join("");
  };
  var searchPick = function () {
    clearTimeout(pick.t);
    var mine = ++pick.seq, q = pick.q.trim().toLowerCase();
    pick.t = setTimeout(function () {
      if (!LIVE) {
        pick.list = demoClients().filter(function (c) { return !q || (c.name + " " + c.email + " " + c.phone).toLowerCase().indexOf(q) > -1; });
        pick.msg = pick.list.length ? "" : q ? "No one matches. Add them as a new client." : "No clients yet. Add a new one.";
        drawPick(); return;
      }
      if (!studioKey()) { pick.list = []; pick.msg = "Sign in to Studio (on Home) to see your clients."; drawPick(); return; }
      pick.msg = "Searching…"; drawPick();
      call("studio", { action: "contacts", q: q }).then(function (j) {
        if (mine !== pick.seq) return;
        pick.list = (j.contacts || []).map(function (c) { return { name: c.name || "", email: c.email, phone: c.phone || "", card: c.card_label || "", last: c.last_visit || "" }; });
        pick.loaded = true;
        pick.msg = pick.list.length ? "" : q ? "No one matches. Add them as a new client." : "No clients yet. Add a new one.";
        drawPick();
      }, function () { if (mine !== pick.seq) return; pick.msg = "Couldn’t load your clients. Check the connection."; drawPick(); });
    }, q ? 250 : 0);
  };
  /* New sale, Home's Sale button, Change client: the Checkout screen with the search ready to type in */
  var paintPick = function (fresh) {
    if (fresh) { pick.q = ""; pick.loaded = false; }
    paintList(); window.scrollTo(0, 0);
    var qi = document.getElementById("pick-q"); if (qi) qi.focus({ preventScroll: true });
  };
  var newClientSheet = function () {
    var q = pick.q.trim(), isMail = /@/.test(q), isPhone = /^[\d\s()+.-]{7,}$/.test(q);
    openSheet('<div class="sheet-h"><h2>New client</h2><button type="button" class="done-btn" data-close="1">Cancel</button></div><div class="sheet-body">' +
      '<div class="field"><label class="f-l" for="nc-name">Name</label><input id="nc-name" type="text" autocomplete="off" autocapitalize="words" value="' + esc(!isMail && !isPhone ? q : "") + '"></div>' +
      '<div class="field"><label class="f-l" for="nc-email">Email <span class="f-s">for the receipt</span></label><input id="nc-email" type="text" inputmode="email" autocapitalize="off" spellcheck="false" autocomplete="off" value="' + esc(isMail ? q : "") + '"></div>' +
      '<div class="field"><label class="f-l" for="nc-phone">Phone <span class="f-s">optional, to text a pay link</span></label><input id="nc-phone" type="text" inputmode="tel" autocomplete="off" value="' + esc(isPhone ? q : "") + '"></div>' +
      '<p class="f-t" id="nc-msg" role="status"></p><button type="button" class="btn btn-solid btn-wide" data-ncgo="1">Continue</button></div>', "#nc-name");
  };
  /* a custom charge: her own line and price (Dec 9 2026, like GlossGenius's Custom charges) */
  var customSheet = function (i) {
    var c = i >= 0 ? st.custom[i] : { label: "", cents: 0, qty: 1, taxable: false };
    openSheet('<div class="sheet-h"><h2>' + (i >= 0 ? "Edit custom charge" : "Custom charge") + '</h2><button type="button" class="done-btn" data-close="1">Cancel</button></div><div class="sheet-body">' +
      '<div class="field"><label class="f-l" for="cc-label">What it’s for</label><input id="cc-label" type="text" maxlength="80" autocomplete="off" placeholder="e.g. Brow tint" value="' + esc(c.label) + '"></div>' +
      '<div class="field"><label class="f-l" for="cc-price">Price ($)</label><input id="cc-price" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" value="' + (c.cents ? (c.cents / 100) : "") + '"></div>' +
      '<div class="field row"><span><span class="f-l">Quantity</span><span class="f-v num" id="cc-qty">' + c.qty + '</span></span><span class="step"><button type="button" data-ccq="-1" aria-label="One fewer">−</button><output class="num" hidden></output><button type="button" data-ccq="1" aria-label="One more">+</button></span></div>' +
      '<label class="field row" style="cursor:pointer"><span><span class="f-l" style="margin:0">Charge sales tax</span><span class="f-n">Turn on when it’s a product, not a service</span></span><input id="cc-tax" type="checkbox"' + (c.taxable ? " checked" : "") + ' style="width:1.4rem;height:1.4rem"></label>' +
      '<p class="f-t" id="cc-msg" role="status"></p>' +
      '<button type="button" class="btn btn-solid btn-wide" data-ccsave="' + i + '">' + (i >= 0 ? "Save" : "Add to cart") + "</button>" +
      (i >= 0 ? '<button type="button" class="del" data-ccdel="' + i + '">' + I.x + " Remove from cart</button>" : "") + "</div>", "#cc-label");
  };

  /* ── 2½ · sign & tip: paid first, then the client signs and picks a tip on one page ── */
  var paintSign = function (c) {
    view = "sign"; seq++; stopPoll(); closeSheet();
    document.getElementById("paybar").hidden = true; tabsEl.hidden = true;
    var r = c.r, first = String(r.name || "").split(" ")[0], mode = "", custom = 0, stage = "pick", busy = false, png = "";
    var tipNow = function () { return mode === "custom" ? Math.max(0, Math.round(custom * 100)) : Math.round(c.base * Number(mode || 0) / 100); };
    var how = c.method === "tap_app" ? "tap_app" : c.method === "card" ? "card" : c.method === "cash" ? "cash" : "other";
    root.innerHTML = '<div class="view sign"><p class="kicker">Paid · ' + money(c.res.charged) + '</p><h1 class="title">Thank you' + (first ? ", " + esc(first) : "") + "</h1>" +
      '<p class="lede">Add a tip and sign below.</p>' +
      '<h2 class="sec"><span>Add a tip</span></h2><div class="sg-tips">' + ["15", "20", "25"].map(function (t) {
        return '<button type="button" class="pill" data-sgtip="' + t + '" aria-pressed="false">' + t + "%<small>" + money(Math.round(c.base * Number(t) / 100)) + "</small></button>";
      }).join("") + '</div><div class="sg-row"><button type="button" class="pill" data-sgtip="custom" aria-pressed="false">Other amount</button><button type="button" class="pill" data-sgtip="0" aria-pressed="false">No tip</button></div>' +
      '<div class="sg-custom" id="sg-custom" hidden><span>$</span><label class="sr" for="sg-amt">Tip in dollars</label><input id="sg-amt" type="number" inputmode="decimal" min="0" step="1" placeholder="0"></div>' +
      '<h2 class="sec"><span>Sign here</span></h2><div class="sg-pad"><canvas id="sg-pad" aria-label="Signature"></canvas><button type="button" class="sg-clear" data-sgclear="1">Clear</button></div>' +
      '<div class="sg-tot"><span>Tip</span><strong class="num" id="sg-tot">$0</strong></div>' +
      '<div id="sg-tap"></div><p class="msg" id="sg-msg" role="status"></p>' +
      '<button type="button" class="btn btn-solid btn-wide" id="sg-go">Done</button></div>';
    window.scrollTo(0, 0);
    var el = root.querySelector(".sign"), msgEl = document.getElementById("sg-msg"), go = document.getElementById("sg-go"), tapEl = document.getElementById("sg-tap");
    var say = function (t, bad) { msgEl.textContent = t || ""; msgEl.className = "msg" + (bad ? " is-bad" : ""); };
    var draw = function () {
      el.querySelectorAll("[data-sgtip]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-sgtip") === mode)); });
      document.getElementById("sg-custom").hidden = mode !== "custom";
      document.getElementById("sg-tot").textContent = money(tipNow());
      go.disabled = busy;
      go.textContent = busy ? "One moment…" : stage === "tap" ? "I tapped the tip" : stage === "miss" ? "Record it anyway" : "Done";
    };
    /* the signature pad */
    var pad = document.getElementById("sg-pad"), ctx = pad.getContext("2d"), drawing = false, inked = false;
    var sizePad = function () {
      var b = pad.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      pad.width = Math.round(b.width * d); pad.height = Math.round(b.height * d);
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#171717"; inked = false;
    };
    var at = function (e) { var b = pad.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    pad.addEventListener("pointerdown", function (e) { drawing = true; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* old browsers */ } var p0 = at(e); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); });
    pad.addEventListener("pointermove", function (e) { if (!drawing) return; var p1 = at(e); ctx.lineTo(p1.x, p1.y); ctx.stroke(); inked = true; });
    pad.addEventListener("pointerup", function () { drawing = false; });
    sizePad();
    document.getElementById("sg-amt").addEventListener("input", function (e) { custom = Math.max(0, Number(e.target.value) || 0); draw(); });
    var finishTip = function (tip) {
      var lines = c.lines.slice(); if (tip) lines.push({ label: "Tip", cents: tip });
      paintDone(r, { charged: c.res.charged + tip, points: c.res.points, tap: c.res.tap }, lines, c.sold);
      if (LIVE && !r.sample) load();
    };
    var demoTip = function (tip) {
      if (r.sample) r.tip_cents = (r.tip_cents || 0) + tip;
      else if (r.walkin) { var all = lget("lumevina_sales", []); if (all[0]) { all[0].tip_cents = (all[0].tip_cents || 0) + tip; all[0].total_cents += tip; lset("lumevina_sales", all); } }
      else { var settle = lget(SETTLE, {}); if (settle[r.id]) { settle[r.id].tip = (settle[r.id].tip || 0) + tip / 100; settle[r.id].signed = true; lset(SETTLE, settle); } }
      document.dispatchEvent(new Event("lumevina:books"));
    };
    var send = function (unmatched) {
      var tip = tipNow();
      if (!LIVE || r.sample) { demoTip(tip); finishTip(tip); return; }
      busy = true; say(how === "card" && tip ? "Adding the tip to the card…" : how === "tap_app" && tip ? "Finding the tip in Stripe…" : "Saving…"); draw();
      var body = { tip_cents: tip, signature_png: png, method: how, unmatched: !!unmatched };
      var req = r.walkin ? call("studio", Object.assign({ action: "sale_tip", id: c.order }, body)) : call("studio-book", Object.assign({ action: "tip", id: r.id }, body));
      req.then(function () { finishTip(tip); }, function (err) {
        busy = false;
        var reason = err && err.reason;
        if (reason === "already") { finishTip(0); return; }
        if (reason === "tap_not_found") { stage = "miss"; say("There’s no " + money(tip) + " Tap to Pay in Stripe from the last 30 minutes. Check the amount in the Stripe app. If it went through, record it anyway.", true); draw(); return; }
        if (reason === "declined" || reason === "no_card" || /declin|insufficient|expired|card/.test(String(reason))) {
          stage = "pick"; how = "cash"; say("The tip didn’t go through on the card. Pick No tip, or take the tip in cash and tap Done to record it.", true); draw(); return;
        }
        say("That didn’t save. Check the connection and try again.", true); draw();
      });
    };
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || busy) return;
      if (b.dataset.sgtip != null) {
        if (stage !== "pick") { stage = "pick"; tapEl.innerHTML = ""; say(""); }
        mode = b.dataset.sgtip; draw();
        if (mode === "custom") document.getElementById("sg-amt").focus();
        return;
      }
      if (b.dataset.sgclear) { sizePad(); return; }
      if (b.id !== "sg-go") return;
      if (stage === "tap") { send(false); return; }
      if (stage === "miss") { send(true); return; }
      if (mode === "") { say("Pick a tip, or No tip.", true); return; }
      if (!inked) { say("Please sign above.", true); return; }
      png = pad.toDataURL("image/png");
      var tip = tipNow();
      if (how === "tap_app" && tip > 0 && LIVE && !r.sample) {   /* the tip is a second tap in the Stripe app */
        stage = "tap"; say("");
        tapEl.innerHTML = '<p class="note">Now charge the tip, <strong class="num">' + money(tip) + "</strong>, in the Stripe app: tap <strong>+</strong>, then <strong>Tap to Pay</strong>, and have them tap again. Then tap the button below.</p>";
        draw(); return;
      }
      send(false);
    });
    draw();
  };

  /* ── 3 · paid ── */
  var paintDone = function (r, res, lines, sold) {
    view = "done"; seq++; stopPoll(); closeSheet();
    document.getElementById("paybar").hidden = true; tabsEl.hidden = false;
    var low = sold.filter(function (s) { return s.left != null && s.left <= (INV ? INV.LOW : 3); });
    root.innerHTML = '<div class="view done">' + I.ok + '<p class="kicker">' + (r.walkin ? "Sold" : "Checked out") + '</p><h1 class="title">' + esc(r.name || r.email) + '</h1><p class="amt num">' + money(res.charged) + "</p>" +
      '<p class="lede">' + (res.tap ? "Matched to the Tap to Pay in Stripe" + (res.tap.card ? " (" + esc(res.tap.card) + ")" : "") + ". " : "") + (LIVE && !r.sample ? "The receipt is on its way." : "Demo: nothing was charged.") + (res.points ? " " + res.points + " Glow Points earned." : "") + "</p>" +
      "<ul>" + lines.map(function (l) { return "<li><span>" + esc(l.label) + "</span><span>" + money(l.cents) + "</span></li>"; }).join("") + "</ul>" +
      (low.length ? '<p class="stock-note">' + low.map(function (s) { return esc(s.name) + (s.left <= 0 ? " is sold out." : ": " + s.left + " left."); }).join(" ") + " Time to reorder.</p>" : "") +
      (r.walkin ? '<div class="acts"><button type="button" class="btn btn-solid btn-wide" data-sale="1">New sale</button><button type="button" class="btn btn-line btn-wide" data-next="1">Done</button></div></div>'
        : '<div class="acts"><button type="button" class="btn btn-solid btn-wide" data-next="1">Next guest</button></div></div>');
    window.scrollTo(0, 0);
  };

  /* ── tap to pay / pay link: the guest pays on their own phone; this page watches for it ── */
  var pollT = 0;
  var stopPoll = function () { if (pollT) { clearInterval(pollT); pollT = 0; } };
  var startPoll = function (r, lines, sold, inp) {
    stopPoll();
    if (!LIVE || r.sample) return;
    var until = Date.now() + 15 * 60 * 1000;
    pollT = setInterval(function () {
      if (Date.now() > until || view !== "co" || cur !== r) { stopPoll(); return; }
      if (r.walkin) {
        if (!st.order) return;
        call("studio", { action: "order_status", id: st.order }).then(function (j) {
          if (j && j.status === "paid") { if (INV && INV.refresh) INV.refresh(); document.dispatchEvent(new Event("lumevina:books")); paintDone(r, { charged: j.total_cents || totalNow() }, lines, sold); }
        }, function () { /* try again next time */ });
        return;
      }
      listCall().then(function (j) {
        var row = (j.bookings || []).filter(function (b) { return String(b.id) === String(r.id); })[0];
        if (row && row.status === "completed") {
          rows = j.bookings || [];
          paintDone(r, { charged: (row.balance_paid_cents || 0) + (row.tip_cents || 0) }, lines, sold);   /* a tip already on the visit still counts */
        }
      }, function () { /* try again next time */ });
    }, 3000);
  };
  var qrSvg = function (text) {
    try {
      if (typeof window.qrcode !== "function") return "";
      var q = window.qrcode(0, "M"); q.addData(text); q.make();
      return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch (e) { return ""; }
  };
  var linkSheet = function (url, inp, lines, sold) {
    var r = cur, demo = !LIVE || r.sample, total = money(totalNow());
    var qr = demo ? "" : qrSvg(url);
    var tapIt = st.method === "tap";
    openSheet('<div class="sheet-h"><h2>' + (tapIt ? "Scan to pay" : "Pay link") + '</h2><button type="button" class="done-btn" data-closeq="1">Close</button></div><div class="sheet-body">' +
      '<p class="pm-big num">' + total + "</p>" +
      '<p class="lede" style="text-align:center">' + (demo ? "Demo: nothing is charged." : !tapIt && linkDays() ? "Send it. It works until " + esc(expWhen(linkDays())) + ". They pay on Stripe’s secure page, then sign and add a tip." : tapIt ? "Hold the code up. They scan it, pay with Apple Pay, Google Pay or a card, then sign and add a tip." : "Send it. They pay on Stripe’s secure page, then sign and add a tip.") + "</p>" +
      (qr ? '<div class="qr" aria-label="Scan to pay">' + qr + "</div>" : "") +
      '<div class="linkacts">' +
      (navigator.share && !demo ? '<button type="button" class="btn btn-solid btn-wide" data-share="' + esc(url) + '">Share or AirDrop</button>' : "") +
      (r.phone && !demo ? '<a class="btn btn-line btn-wide" href="sms:' + esc(String(r.phone).replace(/[^\d+]/g, "")) + "?&body=" + encodeURIComponent((r.walkin ? "Your Lumevina Aesthetics Spa purchase: " : "Your Lumevina Aesthetics Spa visit: ") + url) + '">Text it to ' + esc((r.name || "them").split(" ")[0]) + "</a>" : "") +
      (demo ? '<button type="button" class="btn btn-solid btn-wide" data-demopaid="1">Mark as paid (demo)</button>' : '<button type="button" class="btn btn-line btn-wide" data-copy="' + esc(url) + '">Copy the link</button>') +
      "</div>" + (demo ? "" : '<p class="pm-wait"><span class="dot" aria-hidden="true"></span> Waiting for the payment. This closes by itself when it arrives.</p>') + "</div>");
    paySheetCtx = { inp: inp, lines: lines, sold: sold };
    startPoll(r, lines, sold, inp);
  };
  var paySheetCtx = null;

  /* ── sheets ── */
  var layer = document.getElementById("layer");
  var lastFocus = null;
  var closeSheet = function () { layer.innerHTML = ""; document.body.style.overflow = ""; edit = null; if (lastFocus && lastFocus.focus && document.body.contains(lastFocus)) lastFocus.focus(); };
  var openSheet = function (html, focusSel) {
    if (!layer.firstChild) lastFocus = document.activeElement;
    layer.innerHTML = '<div class="scrim" data-close="1"></div><div class="sheet" role="dialog" aria-modal="true">' + html + "</div>";
    document.body.style.overflow = "hidden";
    var f = focusSel && layer.querySelector(focusSel); if (f) f.focus();
  };
  var catSel = "", qSel = "";
  var drawProducts = function () {
    var box = layer.querySelector("#plist"); if (!box) return;
    var q = qSel.trim().toLowerCase();
    var list = shelf().filter(function (p) { return (!catSel || p.cat === catSel) && (!q || (p.brand + " " + p.name + " " + (p.cat || "")).toLowerCase().indexOf(q) > -1); });
    box.innerHTML = list.length ? list.slice(0, 80).map(function (p) {
      var have = stockOf(p), n = qtyOf(p.id), left = have === Infinity ? null : have - n;
      var sub = esc(p.brand) + (left == null ? "" : ' · <span class="' + (left <= (INV.LOW || 3) ? "low" : "") + '">' + left + " left</span>");
      var thumb = p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" width="58" height="58">' : esc(p.brand);
      return '<li class="prod"><span class="thumb">' + thumb + '</span><span><span class="p-name">' + esc(p.name) + '</span><span class="p-sub" style="display:block">' + sub + '</span><span class="p-price num">' + money(Math.round(p.price * 100)) + "</span></span>" +
        (n ? '<span class="step"><button type="button" data-pdec="' + esc(p.id) + '" aria-label="One fewer">−</button><output class="num">' + n + '</output><button type="button" data-pinc="' + esc(p.id) + '" aria-label="One more">+</button></span>'
          : '<button type="button" class="addbtn" data-padd="' + esc(p.id) + '">Add</button>') + "</li>";
    }).join("") : '<li class="none">Nothing on the shelf matches.</li>';
  };
  var productsSheet = function () {
    catSel = ""; qSel = "";
    var cats = []; shelf().forEach(function (p) { if (p.cat && cats.indexOf(p.cat) < 0) cats.push(p.cat); });
    openSheet('<div class="sheet-h"><h2>From your shelf</h2><button type="button" class="done-btn" data-close="1">Done</button></div>' +
      '<div class="sheet-tools"><label class="sr" for="pq">Search the shelf</label><input id="pq" type="search" placeholder="Search products" autocomplete="off">' +
      '<div class="cats" role="group" aria-label="Category"><button type="button" class="pill" data-cat="" aria-pressed="true">All</button>' + cats.map(function (c) { return '<button type="button" class="pill" data-cat="' + esc(c) + '" aria-pressed="false">' + esc(c) + "</button>"; }).join("") + "</div></div>" +
      '<div class="sheet-body"><ul id="plist"></ul></div>');
    drawProducts();
  };
  var servicesSheet = function () {
    var list = SV.all.filter(function (s) { return !s.ask && !s.deleted; });   /* a deleted service isn't sold */
    openSheet('<div class="sheet-h"><h2>Add a service</h2><button type="button" class="done-btn" data-close="1">Cancel</button></div><div class="sheet-body"><ul>' +
      list.map(function (s) { return '<li class="prod" style="grid-template-columns:1fr auto"><span><span class="p-name">' + esc(s.name) + '</span><span class="p-price num" style="display:block">' + money(Math.round(s.price * 100)) + '</span></span><button type="button" class="addbtn" data-svc="' + esc(s.id) + '">Add</button></li>'; }).join("") + "</ul></div>");
  };
  var addMoreSheet = function () {
    openSheet('<div class="sheet-h"><h2>Add more</h2><button type="button" class="done-btn" data-close="1">Close</button></div><div class="sheet-body"><ul class="menu">' +
      '<li><button type="button" class="menu-r" data-sheet="services"><span class="rl-i">' + I.svc + '</span><span class="rl-t">Services</span>' + I.go + "</button></li>" +
      (INV ? '<li><button type="button" class="menu-r" data-sheet="products"><span class="rl-i">' + I.shelf + '</span><span class="rl-t">Products</span>' + I.go + "</button></li>" : "") +
      (cur && cur.walkin ? '<li><button type="button" class="menu-r" data-sheet="custom"><span class="rl-i">' + I.tag + '</span><span class="rl-t">Custom charge<small>Your own line and price, e.g. a brow tint</small></span>' + I.go + "</button></li>" : "") +
      "</ul></div>");
  };

  /* a line: how many, a discount on each, take it off */
  var segHtml = function (attr, mode) {
    return '<div class="seg" role="group"><button type="button" ' + attr + '="usd" aria-pressed="' + (mode === "usd") + '">$</button><button type="button" ' + attr + '="pct" aria-pressed="' + (mode === "pct") + '">%</button></div>';
  };
  var drawEdit = function () {
    if (!edit || !layer.querySelector("#edit-body")) return;
    var k = edit.kind, id = edit.id, it = k === "p" ? itemOf(id) : null;
    var qty = k === "s" ? svcQty(id) : qtyOf(id);
    if (!qty) { closeSheet(); return; }
    var menu = menuCents(k, id), each = unitCents(k, id) - perItemDisc(k, id);
    var have = k === "p" ? stockOf(it) : Infinity;
    layer.querySelector("#edit-body").innerHTML =
      '<div class="field"><span class="f-l">' + (k === "s" ? "Service" : "Product") + '</span><span class="f-v">' + esc(k === "s" ? svcName(id) : (it ? it.name : id)) + "</span></div>" +
      '<div class="field"><label class="f-l" for="e-price">Price each ($)</label><input id="e-price" type="number" inputmode="decimal" min="0" step="0.01" value="' + (each / 100) + '">' +
      '<span class="f-n" id="e-price-n">' + (cur && cur.walkin ? "Your menu price is " + money(menu) + ". Type what you’re charging today." : "Your menu price is " + money(menu) + ". Type a lower price to give a discount.") + "</span></div>" +
      '<div class="field row"><span><span class="f-l">Quantity</span><span class="f-v num" id="edit-qty">' + qty + (have !== Infinity ? ' <small class="f-s">of ' + have + " in stock</small>" : "") + '</span></span><span class="step"><button type="button" data-eq="-1" aria-label="One fewer">−</button><output class="num" hidden></output><button type="button" data-eq="1" aria-label="One more">+</button></span></div>' +
      '<p class="f-t" id="edit-total">Line total: ' + money(each * qty) + "</p>" +
      '<button type="button" class="del" data-edel="1">' + I.x + " Remove from cart</button>";
  };
  /* typing a price: a sale takes it as the price; a booked visit takes a lower one as a discount (its prices come from the booking) */
  var setPrice = function (val) {
    if (!edit) return;
    var k = edit.kind, id = edit.id, key = k + ":" + id, menu = menuCents(k, id);
    var want = Math.round(Number(val) * 100), note = layer.querySelector("#e-price-n");
    if (!(want >= 0) || want > 500000) return;
    if (cur && cur.walkin) {
      delete st.ldisc[key];
      if (want === menu) delete st.prices[key]; else st.prices[key] = want;
    } else {
      if (want > menu) { want = menu; if (note) note.textContent = "That’s more than your menu price (" + money(menu) + "). To charge more, change it in Studio → Services & prices."; }
      else if (note) note.textContent = "Your menu price is " + money(menu) + ". Type a lower price to give a discount.";
      if (want < menu) st.ldisc[key] = { mode: "usd", v: (menu - want) / 100 }; else delete st.ldisc[key];
    }
    var qty = k === "s" ? svcQty(id) : qtyOf(id), tot = layer.querySelector("#edit-total");
    if (tot) tot.textContent = "Line total: " + money((unitCents(k, id) - perItemDisc(k, id)) * qty);
    requote(); keepScroll(paintCo);
  };
  var editSheet = function (kind, id) {
    edit = { kind: kind, id: id };
    openSheet('<div class="sheet-h"><h2>Edit</h2><button type="button" class="done-btn" data-close="1">Done</button></div><div class="sheet-body"><div id="edit-body"></div></div>');
    drawEdit();
  };

  /* promos, gift cards and discounts */
  var giftNote = function () {
    var q = st.quote;
    if (!st.gift) return "";
    if (q && q.gift) return "Applied: " + money(q.gift.cents) + " off the amount due.";
    return st.giftTry && q ? "That code didn’t work, or it has no balance left." : "";
  };
  var drawPromosMsg = function () {
    var el = layer.querySelector("#gmsg"); if (el) { el.textContent = giftNote(); el.className = "f-t" + (st.gift && st.quote && !st.quote.gift && st.giftTry ? " is-bad" : ""); }
    var pts = layer.querySelector("#pts-row");
    if (pts && st.quote) { var bal = st.quote.points_balance || 0, val = st.quote.points_value_cents != null ? st.quote.points_value_cents / 100 : Math.floor(bal / 100) * 5; pts.hidden = (bal < 100 || st.quote.promo_on_visit) && !st.points; var t = pts.querySelector("span"); if (t) t.textContent = "Use " + (Math.floor(bal / 100) * 100) + " Glow Points ($" + val + " off). They have " + bal + ". One reward or promo per visit."; }
  };
  /* one discount row for every service and product in the cart (dollars or percent off each) */
  var itemDiscRows = function () {
    var rows = [];
    svcGroups().forEach(function (g) { rows.push({ k: "s", id: g.id, qty: g.qty, name: svcName(g.id) }); });
    st.products.forEach(function (p) { var it = itemOf(p.id); rows.push({ k: "p", id: p.id, qty: p.qty, name: it ? it.name : p.id }); });
    if (!rows.length) return "";
    return '<p class="f-l sec-l">Discount on each item</p>' + rows.map(function (r) {
      var key = r.k + ":" + r.id, d = st.ldisc[key] || { mode: "usd", v: 0 }, off = perItemDisc(r.k, r.id) * r.qty;
      var seg = '<div class="seg" role="group"><button type="button" data-lkey="' + esc(key) + '" data-lmode="usd" aria-pressed="' + (d.mode === "usd") + '">$</button><button type="button" data-lkey="' + esc(key) + '" data-lmode="pct" aria-pressed="' + (d.mode === "pct") + '">%</button></div>';
      return '<div class="field idisc"><div class="idisc-h"><span class="idisc-n">' + esc(r.name) + '<small>' + (r.qty > 1 ? r.qty + " × " : "") + money(unitCents(r.k, r.id)) + (r.k === "s" ? " · service" : " · product") + "</small></span>" + seg + "</div>" +
        '<label class="f-l" for="ld-' + esc(key) + '">' + (d.mode === "pct" ? "Percent off each" : "Dollars off each") + '</label>' +
        '<input id="ld-' + esc(key) + '" class="l-disc" data-lkey="' + esc(key) + '" type="number" inputmode="decimal" min="0" step="' + (d.mode === "pct" ? "1" : "0.5") + '" placeholder="0" value="' + (d.v || "") + '">' +
        '<p class="f-t idisc-t" data-ltot="' + esc(key) + '">' + (off ? "Takes " + money(off) + " off" : "") + "</p></div>";
    }).join("");
  };
  var promosSheet = function () {
    var g = st.gdisc;
    openSheet('<div class="sheet-h"><h2>' + (cur && cur.walkin ? "Discounts" : "Promos &amp; discounts") + '</h2><button type="button" class="done-btn" data-close="1">Done</button></div><div class="sheet-body">' +
      itemDiscRows() +
      '<p class="f-l sec-l">Discount on the whole cart</p>' +
      '<div class="field row"><span class="f-l" style="margin:0">Applied after the item discounts</span>' + segHtml("data-gmode", g.mode) + "</div>" +
      '<div class="field"><label class="f-l" for="g-disc">' + (g.mode === "pct" ? "Percent off" : "Dollars off") + '</label><input id="g-disc" type="number" inputmode="decimal" min="0" step="' + (g.mode === "pct" ? "1" : "0.5") + '" placeholder="0" value="' + (g.v || "") + '"></div>' +
      (cur && cur.walkin ? '<p class="f-n">Gift certificates and Glow Points are used when checking out a booked visit.</p>' : "" +
      '<div class="field"><label class="f-l" for="g-code">Gift certificate</label><div class="inline"><input id="g-code" type="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="LUM-XXXX-XXXX" value="' + esc(st.gift) + '"><button type="button" class="btn btn-line" data-gapply="1">Apply</button></div></div>' +
      '<p class="f-t" id="gmsg">' + esc(giftNote()) + "</p>" +
      '<label class="field row" id="pts-row" hidden style="cursor:pointer"><span></span><input type="checkbox" data-pts="1"' + (st.points ? " checked" : "") + ' style="width:1.4rem;height:1.4rem"></label>' +
      "") +
      "</div>");
    drawPromosMsg();
  };

  /* how they pay */
  var payWithSheet = function () {
    var r = cur;
    var row = function (key) {
      var M = METHODS[key], disabled = key === "card" && !r.card;
      var sub = key === "card" ? (r.card || "No card on file") : M.sub;
      return '<li><button type="button" class="menu-r pm" data-pm="' + key + '"' + (disabled ? " disabled" : "") + (st.method === key ? ' aria-current="true"' : "") + '><span class="rl-i">' + I[M.icon] + '</span><span class="rl-t">' + esc(M.name) + '<small>' + esc(sub) + "</small></span>" + (st.method === key ? '<span class="chip ok">Selected</span>' : I.go) + "</button></li>";
    };
    openSheet('<div class="sheet-h"><h2>Select payment method</h2><button type="button" class="done-btn" data-close="1">Close</button></div><div class="sheet-body"><p class="pm-big num pm-amt">' + money(totalNow()) + '</p><ul class="menu">' +
      payOrder().map(row).join("") + "</ul></div>");
  };
  var addProduct = function (id, by) {
    var it = itemOf(id); if (!it) return;
    var have = stockOf(it), n = qtyOf(id), next = n + by;
    if (next > have) { toast(have <= 0 ? "That one is out of stock." : "Only " + have + " in stock."); return; }
    if (next > 20) { toast("That’s the most for one sale."); return; }
    if (!n && st.products.length >= 12) { toast("That’s the most products for one sale."); return; }
    setProdQty(id, next);
    requote(); keepScroll(paintCo); drawProducts(); if (edit) drawEdit();
  };
  var changeQty = function (by) {
    if (!edit) return;
    var k = edit.kind, id = edit.id;
    if (k === "s") {
      var n = svcQty(id), next = n + by;
      if (next < 1 && !cur.walkin) { toast("A visit needs at least one service. Use a discount if it’s on the house."); return; }
      if (next < 1) { removeLine(); return; }
      if (st.services.length - n + next > MAX_SERVICES) { toast("That’s the most services for one visit."); return; }
      setSvcQty(id, next); requote(); keepScroll(paintCo); drawEdit();
    } else addProduct(id, by);
  };
  var removeLine = function () {
    if (!edit) return;
    var k = edit.kind, id = edit.id;
    if (k === "s") {
      var others = st.services.filter(function (x) { return x !== id; });
      if (!others.length && !cur.walkin) { toast("A visit needs at least one service. Use a discount if it’s on the house."); return; }
      setSvcQty(id, 0);
    } else setProdQty(id, 0);
    delete st.ldisc[k + ":" + id];
    closeSheet(); requote(); keepScroll(paintCo);
  };

  /* ── one listener for everything ── */
  document.addEventListener("input", function (e) {
    if (!e.target || e.target.id !== "lx-days") return;
    st.linkDays = Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))); lset(LXK, st.linkDays);
    var n = document.getElementById("lx-note"); if (n) n.textContent = st.linkDays ? "Stops taking payments " + expWhen(st.linkDays) + "." : "Stays open until it’s paid or you close the visit.";
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button, a, [data-close]"); if (!t) return;
    var d = t.dataset;
    if (d.close != null) { closeSheet(); return; }
    if (d.closeq) { closeSheet(); return; }
    if (d.open) { openCheckout(d.open); return; }
    if (d.back) { paintList(); window.scrollTo(0, 0); return; }
    if (d.sale) { paintPick(true); return; }
    if (d.repick) { paintPick(); return; }
    if (d.newclient) { newClientSheet(); return; }
    if (d.pick != null) { var pc = pick.list[+d.pick]; if (pc) openSale(pc); return; }
    if (d.ncgo) {
      var nn = (document.getElementById("nc-name") || {}).value || "", ne = ((document.getElementById("nc-email") || {}).value || "").trim().toLowerCase(), np = (document.getElementById("nc-phone") || {}).value || "";
      var nm = document.getElementById("nc-msg");
      if (nn.trim().length < 2) { nm.textContent = "Add their name."; nm.className = "f-t is-bad"; return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ne)) { nm.textContent = "Add an email: the receipt goes there."; nm.className = "f-t is-bad"; return; }
      openSale({ name: nn.trim(), email: ne, phone: np.trim(), card: "" }); return;
    }
    if (d.sheet === "custom") { customSheet(-1); return; }
    if (d.cedit != null) { customSheet(+d.cedit); return; }
    if (d.ccq) { var qe = document.getElementById("cc-qty"); if (qe) qe.textContent = String(Math.max(1, Math.min(20, (+qe.textContent || 1) + (+d.ccq)))); return; }
    if (d.ccsave != null) {
      var ci = +d.ccsave, lab = ((document.getElementById("cc-label") || {}).value || "").trim(), pr = Math.round((Number((document.getElementById("cc-price") || {}).value) || 0) * 100);
      var qn = +((document.getElementById("cc-qty") || {}).textContent) || 1, tx = !!(document.getElementById("cc-tax") || {}).checked, cm = document.getElementById("cc-msg");
      if (!lab) { cm.textContent = "Say what it’s for."; cm.className = "f-t is-bad"; return; }
      if (!(pr > 0) || pr > 500000) { cm.textContent = "Add a price."; cm.className = "f-t is-bad"; return; }
      var line = { label: lab.slice(0, 80), cents: pr, qty: qn, taxable: tx };
      if (ci >= 0 && st.custom[ci]) st.custom[ci] = line;
      else { if (st.custom.length >= 10) { toast("That’s the most custom charges for one sale."); return; } st.custom.push(line); }
      closeSheet(); requote(); keepScroll(paintCo); return;
    }
    if (d.ccdel != null) { st.custom.splice(+d.ccdel, 1); closeSheet(); requote(); keepScroll(paintCo); return; }
    if (d.next) { paintList(); return; }
    if (d.sheet === "addmore") { addMoreSheet(); return; }
    if (d.sheet === "products") { productsSheet(); return; }
    if (d.sheet === "services") { servicesSheet(); return; }
    if (d.sheet === "promos") { promosSheet(); return; }
    if (d.sheet === "paywith") { payWithSheet(); return; }
    if (d.edit) { var p = d.edit.split(":"); editSheet(p[0], p.slice(1).join(":")); return; }
    if (d.eq) { changeQty(+d.eq); return; }
    if (d.edel) { removeLine(); return; }
    if (d.emode && edit) { var key = edit.kind + ":" + edit.id; var cur2 = st.ldisc[key] || { mode: "usd", v: 0 }; st.ldisc[key] = { mode: d.emode, v: cur2.v }; requote(); keepScroll(paintCo); drawEdit(); return; }
    if (d.gmode) { st.gdisc.mode = d.gmode; promosSheet(); requote(); keepScroll(paintCo); return; }
    if (d.lmode && d.lkey) { var lk = d.lkey, l0 = st.ldisc[lk] || { mode: "usd", v: 0 }; st.ldisc[lk] = { mode: d.lmode, v: l0.v }; promosSheet(); requote(); keepScroll(paintCo); return; }
    if (d.gapply) { var gi = document.getElementById("g-code"); st.gift = gi ? gi.value.trim().toUpperCase() : ""; st.giftTry = !!st.gift; requote(); return; }
    if (d.svc) {
      if (st.services.length >= MAX_SERVICES) { toast("That’s the most services for one visit."); return; }
      st.services.push(d.svc); closeSheet(); requote(); keepScroll(paintCo); return;
    }
    if (d.pinc) { addProduct(d.pinc, 1); return; }
    if (d.padd) { addProduct(d.padd, 1); return; }
    if (d.pdec) { addProduct(d.pdec, -1); return; }
    if (d.cat != null && t.closest(".cats")) { catSel = d.cat; layer.querySelectorAll(".cats .pill").forEach(function (b) { b.setAttribute("aria-pressed", String(b === t)); }); drawProducts(); return; }
    if (d.pm) { st.method = d.pm; st.url = ""; st.msg = ""; st.bad = false; st.tapMiss = false; stopPoll(); closeSheet(); keepScroll(paintCo); return; }
    if (d.exp != null) {
      if (d.exp === "custom") { st.linkCustom = true; }
      else { st.linkCustom = false; st.linkDays = Number(d.exp); lset(LXK, st.linkDays); }
      keepScroll(paintCo); if (d.exp === "custom") { var li = document.getElementById("lx-days"); if (li) li.focus(); } return;
    }
    if (d.taplook) { st.tapMiss = false; pay(); return; }
    if (d.go) { pay(); return; }
    if (d.demopaid && paySheetCtx) {
      var ctx = paySheetCtx, r0 = cur;
      finish(r0, "link", ctx.inp, true).then(function (res) { paintDone(r0, res, ctx.lines, ctx.sold); });
      return;
    }
    if (d.share) { try { navigator.share({ title: "Your Lumevina Aesthetics Spa visit", url: d.share }); } catch (x) { /* cancelled */ } return; }
    if (d.copy) { try { navigator.clipboard.writeText(d.copy); t.textContent = "Copied"; } catch (x2) { /* old browser */ } }
  });
  document.addEventListener("change", function (e) {
    if (e.target.dataset && e.target.dataset.pts) { st.points = e.target.checked && st.quote ? Math.floor(st.quote.points_balance / 100) * 100 : 0; requote(); }
  });
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t.id === "pq") { qSel = t.value; drawProducts(); }
    else if (t.id === "pick-q") { pick.q = t.value; searchPick(); }
    else if (t.id === "e-price") { setPrice(t.value); }
    else if (t.id === "e-disc" && edit) { var key = edit.kind + ":" + edit.id; var d0 = st.ldisc[key] || { mode: "usd", v: 0 }; st.ldisc[key] = { mode: d0.mode, v: Math.max(0, Number(t.value) || 0) }; var tot = layer.querySelector("#edit-total"); if (tot) tot.textContent = "Total discount: " + money(perItemDisc(edit.kind, edit.id) * (edit.kind === "s" ? svcQty(edit.id) : qtyOf(edit.id))); requote(); }
    else if (t.classList && t.classList.contains("l-disc") && t.dataset.lkey) {
      var lk2 = t.dataset.lkey, l1 = st.ldisc[lk2] || { mode: "usd", v: 0 };
      st.ldisc[lk2] = { mode: l1.mode, v: Math.max(0, Number(t.value) || 0) };
      var pp = lk2.split(":"), qn = pp[0] === "s" ? svcQty(pp.slice(1).join(":")) : qtyOf(pp.slice(1).join(":")), off2 = perItemDisc(pp[0], pp.slice(1).join(":")) * qn;
      var tt = layer.querySelector('[data-ltot="' + lk2.replace(/"/g, '\\"') + '"]'); if (tt) tt.textContent = off2 ? "Takes " + money(off2) + " off" : "";
      requote();
    }
    else if (t.id === "g-disc") { st.gdisc.v = Math.max(0, Number(t.value) || 0); requote(); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && layer.firstChild) closeSheet(); });

  if (INV && INV.onChange) INV.onChange(function () { if (layer.querySelector("#plist")) drawProducts(); });
  var startSale = /^#(new|sale)$/.test(location.hash);
  if (startSale && !ON) location.replace("dashboard.html#clients");
  paintList();
  if (startSale && ON) {
    history.replaceState(null, "", location.pathname + location.search);
    /* the Clients list's Check out: that client, straight to their cart */
    var handed = null; try { handed = JSON.parse(sessionStorage.getItem("lumevina_sale_client") || "null"); sessionStorage.removeItem("lumevina_sale_client"); } catch (x) { handed = null; }
    if (handed && handed.email) openSale(handed); else paintPick(true);
  }
  /* a booking made on the website (another tab, or before the swipe back to this page) shows up without a reload */
  window.addEventListener("storage", function (e) { if (!LIVE && /lumevina_bookings/.test(e.key || "")) load(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && view === "list") load(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "list") load(); });
  load();
})();
