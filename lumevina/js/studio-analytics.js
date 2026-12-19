/* Lumevina Studio — Analytics (Dec 19 2026): her real numbers, from the server, for the dates she picks.
 *
 * Replaces the old Reports screen, whose numbers were a fixed example. One page: the dates (This week, This month, Last month,
 * Last 30 days, Year to date, or her own), six headline tiles that each compare with the same number of days before (▲▼), and
 * below them the detail each tile opens: money in and what it came from, bookings, what sold, promotions (the holiday sale
 * included), clients (top clients, and who's due back), memberships, and the products she recommended. "Download CSV" gives
 * every sale in those dates for her accountant. Website visits (js/studio-visits.js) sits right after it on the same screen.
 *
 * LIVE: functions/studio → report { from, to } (server/functions/_shared/report.ts). Without the server (a preview) it says so
 * and shows nothing made up.
 */
(function () {
  "use strict";

  var card = document.getElementById("analytics");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var studio = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  };

  /* ── dates, in California ── */
  var LA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
  var today = function () { return LA.format(new Date()); };
  var ms = function (d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); };
  var add = function (d, n) { return new Date(ms(d) + n * 864e5).toISOString().slice(0, 10); };
  var monthStart = function (d) { return d.slice(0, 8) + "01"; };
  var monthEnd = function (d) { var y = +d.slice(0, 4), m = +d.slice(5, 7); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  var PRESETS = [
    { id: "week", name: "This week", range: function (t) { var dow = new Date(ms(t)).getUTCDay(); return [add(t, -((dow + 6) % 7)), t]; } },
    { id: "month", name: "This month", range: function (t) { return [monthStart(t), t]; } },
    { id: "last", name: "Last month", range: function (t) { var e = add(monthStart(t), -1); return [monthStart(e), e]; } },
    { id: "30", name: "Last 30 days", range: function (t) { return [add(t, -29), t]; } },
    { id: "year", name: "Year to date", range: function (t) { return [t.slice(0, 4) + "-01-01", t]; } }
  ];
  var nice = function (d, withYear) {
    var x = new Date(ms(d));
    return x.toLocaleDateString("en-US", withYear ? { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" });
  };
  var niceRange = function (f, t) { return f === t ? nice(f, true) : nice(f, f.slice(0, 4) !== t.slice(0, 4)) + " – " + nice(t, true); };

  /* ── numbers ── */
  var money = function (c) { var d = Math.round((c || 0) / 100); return (d < 0 ? "−$" : "$") + Math.abs(d).toLocaleString("en-US"); };
  var cents = function (c) { return "$" + ((c || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pctTxt = function (v) { return v == null ? "—" : (Math.round(v * 10) / 10) + "%"; };
  /* ▲▼ against the period before. lowerIsBetter flips the colour (no-shows). */
  var delta = function (now, before, lowerIsBetter, isRate) {
    if (now == null || before == null) return '<span class="an-d">—</span>';
    if (isRate) {
      var pts = Math.round((now - before) * 10) / 10;
      if (!pts) return '<span class="an-d">same as before</span>';
      var goodR = lowerIsBetter ? pts < 0 : pts > 0;
      return '<span class="an-d ' + (goodR ? "is-good" : "is-bad") + '">' + (pts > 0 ? "▲ " : "▼ ") + Math.abs(pts) + " pts</span>";
    }
    if (!before) return now ? '<span class="an-d">none the period before</span>' : '<span class="an-d">same as before</span>';
    var p = Math.round(((now - before) / before) * 100);
    if (!p) return '<span class="an-d">same as before</span>';
    var good = lowerIsBetter ? p < 0 : p > 0;
    return '<span class="an-d ' + (good ? "is-good" : "is-bad") + '">' + (p > 0 ? "▲ " : "▼ ") + Math.abs(p) + "%</span>";
  };

  /* ── the frame ── */
  var state = { preset: "month", from: null, to: null, data: null, open: "money" };
  try { var saved = JSON.parse(localStorage.getItem("lumevina_analytics") || "null"); if (saved && saved.preset) state.preset = saved.preset; if (saved && saved.preset === "custom") { state.from = saved.from; state.to = saved.to; } } catch (e) { /* ignore */ }
  card.innerHTML =
    '<div class="an-head">' +
      '<div><h2>Analytics</h2><p class="sub an-sub">Your real numbers, for the dates you pick, compared with the same number of days before.</p></div>' +
      '<button type="button" class="bk-export an-csv" disabled>Download CSV</button>' +
    '</div>' +
    '<div class="an-dates" role="group" aria-label="Dates">' +
      PRESETS.map(function (p) { return '<button type="button" class="an-chip" data-p="' + p.id + '">' + p.name + "</button>"; }).join("") +
      '<button type="button" class="an-chip" data-p="custom">Pick dates</button>' +
    '</div>' +
    '<form class="an-custom" hidden><label>From <input type="date" class="an-from" required></label><label>To <input type="date" class="an-to" required></label><button type="submit" class="bk-export">Show</button></form>' +
    '<p class="an-range" aria-live="polite"></p>' +
    '<div class="an-tiles"></div>' +
    '<nav class="an-tabs" aria-label="Details"></nav>' +
    '<div class="an-body"></div>';
  var $ = function (s) { return card.querySelector(s); };

  var TABS = [
    { id: "money", name: "Money in" }, { id: "bookings", name: "Bookings" }, { id: "sold", name: "What sold" },
    { id: "promos", name: "Promotions" }, { id: "clients", name: "Clients" }, { id: "members", name: "Memberships" }, { id: "recs", name: "Recommended" }
  ];

  var rangeNow = function () {
    if (state.preset === "custom" && state.from && state.to) return [state.from, state.to];
    var p = PRESETS.filter(function (x) { return x.id === state.preset; })[0] || PRESETS[1];
    return p.range(today());
  };

  var paintChips = function () {
    [].forEach.call(card.querySelectorAll(".an-chip"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-p") === state.preset)); });
    $(".an-custom").hidden = state.preset !== "custom";
    if (state.preset === "custom") { var r = rangeNow(); $(".an-from").value = r[0]; $(".an-to").value = r[1]; }
  };

  var msg = function (html) { $(".an-tiles").innerHTML = ""; $(".an-tabs").innerHTML = ""; $(".an-body").innerHTML = '<p class="an-empty">' + html + "</p>"; $(".an-csv").disabled = true; };

  var load = function () {
    paintChips();
    var r = rangeNow();
    $(".an-range").textContent = niceRange(r[0], r[1]);
    if (!LIVE) { msg("Analytics shows your real numbers from the website’s server. This preview isn’t connected to it, so nothing is shown here rather than made-up numbers."); return; }
    if (!studioKey()) { msg("Sign in to Studio (Account) to see your numbers."); return; }
    $(".an-body").innerHTML = '<p class="an-empty">Loading your numbers…</p>';
    var ask = r.join("|");
    state.asked = ask;
    studio({ action: "report", from: r[0], to: r[1] }).then(function (j) {
      if (state.asked !== ask) return;
      state.data = j;
      paint();
    }, function (e) {
      if (state.asked !== ask) return;
      msg(e && e.reason === "bad_dates" ? "Those dates don’t work: pick a start before the end, within about a year." : "Couldn’t load your numbers just now. Check your connection and try again.");
    });
  };

  /* ── the tiles: each opens its detail ── */
  var paint = function () {
    var d = state.data, n = d.now, p = d.prev;
    $(".an-range").innerHTML = esc(niceRange(d.from, d.to)) + ' <span class="an-vs">vs ' + esc(niceRange(d.prev_from, d.prev_to)) + "</span>";
    var tiles = [
      { tab: "money", label: "Money in", val: money(n.revenue_cents), d: delta(n.revenue_cents, p.revenue_cents), note: money(n.tips_cents) + " in tips on top" },
      { tab: "bookings", label: "Visits done", val: String(n.completed), d: delta(n.completed, p.completed), note: n.bookings + " booked in these dates" },
      { tab: "clients", label: "Clients", val: String(n.clients), d: delta(n.clients, p.clients), note: n.new_clients + " new · " + n.returning_clients + " returning" },
      { tab: "money", label: "Average visit", val: money(n.avg_visit_cents), d: delta(n.avg_visit_cents, p.avg_visit_cents), note: "what a finished visit brought in" },
      { tab: "bookings", label: "No-shows", val: pctTxt(n.no_show_rate), d: delta(n.no_show_rate, p.no_show_rate, true, true), note: n.no_shows + " of " + (n.completed + n.no_shows) + " visits" },
      { tab: "web", label: "Website visitors", val: n.visitors.toLocaleString("en-US"), d: delta(n.visitors, p.visitors), note: n.views.toLocaleString("en-US") + " page views" }
    ];
    $(".an-tiles").innerHTML = tiles.map(function (t) {
      return '<button type="button" class="an-tile" data-tab="' + t.tab + '"><span class="an-t-l">' + esc(t.label) + '</span><span class="an-t-v">' + esc(t.val) + "</span>" +
        t.d + '<span class="an-t-n">' + esc(t.note) + "</span></button>";
    }).join("");
    $(".an-tabs").innerHTML = TABS.map(function (t) { return '<button type="button" class="an-tab" data-tab="' + t.id + '">' + t.name + "</button>"; }).join("");
    $(".an-csv").disabled = !d.rows.length;
    show(state.open);
  };

  var show = function (tab) {
    if (tab === "web") {   /* Website visits is its own card, right after this one */
      var v = document.getElementById("visits-card");
      if (v) v.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    state.open = tab;
    [].forEach.call(card.querySelectorAll(".an-tab"), function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === tab)); });
    var d = state.data;
    $(".an-body").innerHTML = (VIEWS[tab] || VIEWS.money)(d);
  };

  /* ── small pieces ── */
  var rowsTable = function (head, rows, empty) {
    if (!rows.length) return '<p class="an-empty">' + esc(empty) + "</p>";
    return '<div class="bk-table-wrap"><table class="bk-table an-table"><thead><tr>' + head.map(function (h, i) { return "<th" + (i ? ' class="an-r"' : "") + ">" + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.map(function (r) { return "<tr>" + r.map(function (c, i) { return "<td" + (i ? ' class="an-r"' : "") + ">" + c + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  };
  var bars = function (list, valueOf, labelOf, fmt) {
    var max = Math.max.apply(null, list.map(valueOf).concat([1]));
    return '<ul class="an-bars">' + list.map(function (x) {
      var v = valueOf(x);
      return '<li><span class="an-b-l">' + esc(labelOf(x)) + '</span><span class="an-b-t"><i style="width:' + Math.max(2, Math.round((v / max) * 100)) + '%"></i></span><span class="an-b-v">' + esc(fmt(v, x)) + "</span></li>";
    }).join("") + "</ul>";
  };
  /* money in over time: a bar a day (or a month), tap or hover for the amount */
  var chart = function (d) {
    /* drawn at the card's own width, so the labels stay readable on a phone */
    var s = d.series, W = Math.max(300, Math.min(900, Math.round((card.clientWidth || 640) - 40))), H = W < 480 ? 150 : 170, pad = 22, n = s.length || 1;
    var max = Math.max.apply(null, s.map(function (x) { return x.revenue_cents; }).concat([100]));
    var bw = (W - pad) / n, html = "";
    s.forEach(function (x, i) {
      var h = Math.round((x.revenue_cents / max) * (H - 30));
      var label = d.by === "month" ? new Date(Date.UTC(+x.k.slice(0, 4), +x.k.slice(5, 7) - 1, 1)).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) : nice(x.k);
      html += '<g><title>' + esc(label + ": " + money(x.revenue_cents) + ", " + x.bookings + " booked") + "</title>" +
        '<rect x="' + (pad + i * bw + bw * 0.15).toFixed(1) + '" y="' + (H - 18 - h) + '" width="' + Math.max(1, bw * 0.7).toFixed(1) + '" height="' + Math.max(h, x.revenue_cents ? 2 : 0) + '" rx="2"></rect></g>';
      var every = Math.ceil(n / (W < 480 ? 5 : 8));
      if (i % every === 0) html += '<text x="' + (pad + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">' + esc(label) + "</text>";
    });
    html += '<text x="0" y="12">' + esc(money(max)) + "</text>";
    return '<svg class="an-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Money in, by ' + d.by + '">' + html + "</svg>";
  };
  var line = function (k, v, sub) { return '<div class="an-kv"><span>' + esc(k) + '</span><strong>' + v + "</strong>" + (sub ? '<em>' + sub + "</em>" : "") + "</div>"; };

  var VIEWS = {
    money: function (d) {
      var n = d.now, p = d.prev;
      return '<h3 class="an-h">Money in, ' + (d.by === "month" ? "month by month" : "day by day") + "</h3>" + chart(d) +
        '<div class="an-split">' +
          line("Services", money(n.services_cents), delta(n.services_cents, p.services_cents)) +
          line("Products", money(n.products_cents), delta(n.products_cents, p.products_cents)) +
          line("Membership dues", money(n.memberships_cents), delta(n.memberships_cents, p.memberships_cents)) +
          line("Gift certificates sold", money(n.gifts_cents), delta(n.gifts_cents, p.gifts_cents)) +
          line("Cancellation & no-show fees", money(n.fees_cents), delta(n.fees_cents, p.fees_cents)) +
          '<div class="an-kv an-total"><span>Money in</span><strong>' + money(n.revenue_cents) + "</strong>" + delta(n.revenue_cents, p.revenue_cents) + "</div>" +
        "</div>" +
        '<p class="an-note">Tips (' + money(n.tips_cents) + ") and sales tax (" + money(n.tax_cents) + ") aren’t in Money in. Visits count on the day of the visit; orders and membership bills on the day they were paid. " +
        "A gift certificate counts when it’s bought, so spending it later isn’t counted twice. " + n.orders + " orders: " + n.online_orders + " online, " + n.studio_sales + " Studio sales.</p>";
    },
    bookings: function (d) {
      var n = d.now, p = d.prev, src = d.sources, tot = (src.web || 0) + (src.app || 0) + (src.admin || 0);
      return '<div class="an-split">' +
          line("Booked in these dates", String(n.bookings), delta(n.bookings, p.bookings)) +
          line("Visits done", String(n.completed), delta(n.completed, p.completed)) +
          line("No-shows", String(n.no_shows) + " · " + pctTxt(n.no_show_rate), delta(n.no_show_rate, p.no_show_rate, true, true)) +
          line("Cancelled", String(n.cancelled), delta(n.cancelled, p.cancelled, true)) +
          line("Booked again", pctTxt(n.rebook_rate), delta(n.rebook_rate, p.rebook_rate, false, true)) +
        "</div>" +
        '<p class="an-note"><strong>Booked again</strong>: of the clients who came in these dates, how many already have another visit booked. It reads low for recent dates, while clients haven’t booked yet.</p>' +
        '<h3 class="an-h">Where bookings came from</h3>' +
        (tot ? bars([{ k: "Website", v: src.web || 0 }, { k: "App", v: src.app || 0 }, { k: "You booked them (Studio)", v: src.admin || 0 }], function (x) { return x.v; }, function (x) { return x.k; },
          function (v) { return v + " · " + Math.round((v / tot) * 100) + "%"; }) : '<p class="an-empty">No bookings in these dates.</p>') +
        '<h3 class="an-h">Most-booked services</h3>' +
        (d.top_services.length ? bars(d.top_services, function (x) { return x.n; }, function (x) { return x.name; }, function (v) { return v + (v === 1 ? " visit" : " visits"); }) : '<p class="an-empty">No finished visits in these dates.</p>');
    },
    sold: function (d) {
      return '<h3 class="an-h">Top products</h3>' +
        rowsTable(["Product", "Sold", "Sales"], d.top_products.map(function (x) { return [esc(x.name), String(x.qty), money(x.cents)]; }), "No products sold in these dates.") +
        '<p class="an-note">Online orders, Studio sales and products added at checkout, at the price before any order-wide discount.</p>' +
        '<h3 class="an-h">Gift certificates</h3>' +
        '<div class="an-split">' + line("Bought", String(d.gifts.sold), "") + line("Worth", money(d.gifts.sold_cents), "") + "</div>";
    },
    promos: function (d) {
      return '<h3 class="an-h">Promotions used in these dates</h3>' +
        rowsTable(["Promotion", "Used", "Given off", "Sales with it"], d.promotions.map(function (x) {
          return [esc(x.label), String(x.n), x.off_cents ? money(x.off_cents) : "—", x.sales_cents ? money(x.sales_cents) : "—"];
        }), "No promotions used in these dates.") +
        '<p class="an-note">One promotion per visit or order. <strong>Sales with it</strong>: what those visits and orders brought in (for the skincare sale, the skincare itself). ' +
        "For the holiday gift bonus, <strong>Given off</strong> is the bonuses already used.</p>";
    },
    clients: function (d) {
      var due = d.clients.due_back;
      return '<h3 class="an-h">Top clients in these dates</h3>' +
        rowsTable(["Client", "Visits", "Spent"], d.clients.top.map(function (x) { return [esc(x.name), String(x.visits), money(x.cents)]; }), "No sales in these dates.") +
        '<h3 class="an-h">Due back</h3><p class="an-note">Six weeks to six months since their last visit, with nothing booked. Newest first: the easiest to bring back.</p>' +
        rowsTable(["Client", "Last visit", "Weeks"], due.map(function (x) {
          return [esc(x.name) + (x.member ? ' <span class="an-tag">Member</span>' : "") + '<br><a class="an-mail" href="mailto:' + esc(x.email) + '">' + esc(x.email) + "</a>", esc(nice(x.last_visit, true)), String(Math.floor(x.days / 7))];
        }), "No one is overdue right now.");
    },
    members: function (d) {
      var m = d.memberships;
      return '<div class="an-split">' +
          line("Active members", String(m.active), "") + line("Monthly dues", money(m.mrr_cents), "") +
          line("Joined in these dates", String(m.joined), "") + line("Ending in these dates", String(m.ending), "") +
          line("Facials paid for, not used yet", String(m.facials_waiting), "") +
        "</div>" +
        '<h3 class="an-h">Needs a look</h3>' +
        rowsTable(["Member", "Plan", "Why"], m.at_risk.map(function (x) { return [esc(x.name), esc(x.plan === "ageless" ? "Glow Premium" : "Glow"), esc(x.why)]; }), "Every membership looks fine.");
    },
    recs: function (d) {
      var r = d.recs;
      return '<div class="an-split">' +
          line("Clients with recommendations", String(r.clients), "") + line("Products recommended", String(r.products), "") +
          line("Clients who bought one", String(r.bought_clients) + (r.clients ? " · " + Math.round((r.bought_clients / r.clients) * 100) + "%" : ""), "") +
          line("Sales from them", money(r.bought_cents), "") +
        "</div>" +
        '<p class="an-note">From the Products section of each client chart: what they bought from your list after you recommended it, online or at a visit. All time, not only these dates.</p>' +
        rowsTable(["Client", "Recommended", "Bought", "Sales"], r.list.map(function (x) { return [esc(x.name), String(x.recommended), String(x.bought), x.cents ? money(x.cents) : "—"]; }), "No recommendations yet.");
    }
  };

  /* ── CSV: every sale in the dates ── */
  var csv = function () {
    var d = state.data; if (!d) return;
    var q = function (v) { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var dollars = function (c) { return ((c || 0) / 100).toFixed(2); };
    var lines = [["Date", "Type", "Client", "Email", "What", "Services", "Products", "Other", "Sales tax", "Tip", "Paid by"].join(",")];
    d.rows.forEach(function (r) {
      lines.push([r.date, r.kind, r.name, r.email, r.what, dollars(r.services_cents), dollars(r.products_cents), dollars(r.other_cents), dollars(r.tax_cents), dollars(r.tip_cents), r.method].map(q).join(","));
    });
    var name = "lumevina-sales-" + d.from + "-to-" + d.to + ".csv", text = lines.join("\n") + "\n", btn = $(".an-csv");
    var label = "Download CSV", done = function (t) { btn.textContent = t; setTimeout(function () { btn.textContent = label; }, 3200); };
    if (window.LumevinaSave) { window.LumevinaSave.file(name, text, "text/csv").then(function () { done("Saved ✓"); }, function (err) { done(err && err.message && err.message.length <= 34 ? err.message : "Can’t save here"); }); return; }
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  /* ── wiring ── */
  card.addEventListener("click", function (e) {
    var chip = e.target.closest(".an-chip");
    if (chip) {
      state.preset = chip.getAttribute("data-p");
      if (state.preset === "custom") { var r = rangeNow(); state.from = state.from || r[0]; state.to = state.to || r[1]; paintChips(); $(".an-from").focus(); }
      else { remember(); load(); }
      return;
    }
    var t = e.target.closest(".an-tile, .an-tab");
    if (t && state.data) { show(t.getAttribute("data-tab")); if (t.classList.contains("an-tile") && t.getAttribute("data-tab") !== "web") $(".an-tabs").scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
    if (e.target.closest(".an-csv")) csv();
  });
  $(".an-custom").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = $(".an-from").value, t = $(".an-to").value;
    if (!f || !t) return;
    if (f > t) { var x = f; f = t; t = x; }
    state.from = f; state.to = t; remember(); load();
  });
  var remember = function () { try { localStorage.setItem("lumevina_analytics", JSON.stringify({ preset: state.preset, from: state.from, to: state.to })); } catch (e) { /* private mode */ } };
  document.addEventListener("lumevina:studio-key", load);
  load();
})();
