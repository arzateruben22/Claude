/* Lumevina Studio — Website visits: the site's own counter (js/visits.js → functions/track)
 *
 * Today, the last 7 days or the last 30: visitors and page views, a bar for each day, where visitors came from
 * (Instagram, Google, a GlossGenius link, typed in), phone or computer, how long they stayed, and which parts of the page
 * they looked at. Her own visits (a browser signed in to Studio) and automated browsers aren't counted.
 *
 * LIVE: functions/studio → visits { days }.
 */
(function () {
  "use strict";

  var card = document.getElementById("visits-card");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = !!(SHOP.supabase && SHOP.key);
  var $ = function (s) { return card.querySelector(s); };
  var range = 7, data = null;

  var SOURCE = { instagram: "Instagram", facebook: "Facebook", google: "Google", bing: "Bing", tiktok: "TikTok", yelp: "Yelp",
    glossgenius: "GlossGenius link", email: "Email", text: "Text message", other: "Other websites", direct: "Typed in or saved link" };
  var SECTION = { shop: "Shop", services: "Services & Pricing", flash: "Last-minute openings", book: "Booking", membership: "Memberships",
    rewards: "Glow Points", my: "My Profile", results: "Results", reviews: "Reviews", gift: "Gift certificates", contact: "Questions",
    about: "About Evelyn", watch: "Videos", policies: "FAQs & Policies" };
  var DEVICE = { phone: "Phone", tablet: "Tablet", computer: "Computer" };
  var PAGE = { "/": "Home page", "/school.html": "Skin School", "/privacy.html": "Privacy", "/404.html": "Page not found" };

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var studio = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var say = function (t) { $(".vs-msg").textContent = t || ""; };
  var dayLabel = function (k, short) {
    var p = k.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.toLocaleDateString("en-US", short ? { weekday: "narrow" } : { weekday: "short", month: "short", day: "numeric" });
  };
  var mins = function (s) { if (s == null) return "\u2014"; return s < 60 ? s + "s" : Math.floor(s / 60) + "m" + (s % 60 ? " " + (s % 60) + "s" : ""); };

  /* the same tile as the rest of Studio (js/studio-appointments.js): the number, then its label under it */
  var tile = function (n, label) { var t = el("div", "bk-tile vs-tile"); t.appendChild(el("div", "bk-tv", n)); t.appendChild(el("div", "bk-tl", label)); return t; };
  var bars = function (list, names, total) {
    var ul = el("ul", "vs-bars");
    if (!list.length) { ul.appendChild(el("li", "vs-none", "Nothing yet.")); return ul; }
    var max = list[0].n || 1;
    list.forEach(function (x) {
      var li = el("li");
      var row = el("div", "vs-bar-row");
      row.appendChild(el("span", "vs-bar-k", names[x.k] || x.k));
      row.appendChild(el("span", "vs-bar-n", x.n + (total ? " · " + Math.round((x.n / total) * 100) + "%" : "")));
      li.appendChild(row);
      var track = el("div", "vs-track"), fill = el("div", "vs-fill");
      fill.style.width = Math.max(3, Math.round((x.n / max) * 100)) + "%";
      track.appendChild(fill); li.appendChild(track);
      ul.appendChild(li);
    });
    return ul;
  };

  var paint = function () {
    var tabs = $(".vs-tabs");
    tabs.textContent = "";
    [[1, "Today"], [7, "7 days"], [30, "30 days"]].forEach(function (r) {
      var b = el("button", "or-tab", r[1]);
      b.type = "button";
      b.setAttribute("aria-pressed", range === r[0] ? "true" : "false");
      b.addEventListener("click", function () { if (range !== r[0]) { range = r[0]; load(); } });
      tabs.appendChild(b);
    });
    var body = $(".vs-body");
    body.textContent = "";
    if (!data) return;
    var tiles = el("div", "bk-tiles vs-tiles");
    tiles.appendChild(tile(String(data.visitors), range === 1 ? "visitors today" : "visitors"));
    tiles.appendChild(tile(String(data.views), "page views"));
    var phone = (data.devices.filter(function (d) { return d.k === "phone"; })[0] || { n: 0 }).n;
    tiles.appendChild(tile(data.views ? Math.round((phone / data.views) * 100) + "%" : "—", "on a phone"));
    tiles.appendChild(tile(mins(data.avg_seconds), "average visit"));
    body.appendChild(tiles);

    if (range > 1) {
      var chart = el("div", "vs-chart");
      chart.setAttribute("role", "img");
      var max = Math.max.apply(null, data.days.map(function (d) { return d.visitors; }).concat([1]));
      chart.setAttribute("aria-label", "Visitors per day: " + data.days.map(function (d) { return dayLabel(d.day) + " " + d.visitors; }).join(", "));
      data.days.forEach(function (d) {
        var col = el("div", "vs-col" + (d.day === data.today ? " is-today" : ""));
        col.title = dayLabel(d.day) + ": " + d.visitors + (d.visitors === 1 ? " visitor, " : " visitors, ") + d.views + (d.views === 1 ? " view" : " views");
        var b = el("div", "vs-col-bar"); b.style.height = Math.round((d.visitors / max) * 100) + "%";
        col.appendChild(el("span", "vs-col-n", d.visitors ? String(d.visitors) : ""));
        col.appendChild(b);
        col.appendChild(el("span", "vs-col-k", range <= 7 ? dayLabel(d.day, true) : (d.day.slice(8) === "01" || d.day === data.days[0].day ? String(+d.day.slice(8)) : "")));
        chart.appendChild(col);
      });
      body.appendChild(chart);
    }

    var grid = el("div", "vs-grid");
    var block = function (title, node) { var s = el("div", "vs-block"); s.appendChild(el("h3", null, title)); s.appendChild(node); grid.appendChild(s); };
    block("Where they came from", bars(data.sources, SOURCE, data.views));
    block("What they looked at", bars(data.sections, SECTION, data.views));
    block("Phone or computer", bars(data.devices, DEVICE, data.views));
    if (data.pages.length > 1) block("Pages", bars(data.pages, PAGE, data.views));
    body.appendChild(grid);
    var foot = "Back for another visit: " + data.returning + "% of page views.";
    if (data.since) foot += " Counting since " + new Date(data.since).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + ".";
    body.appendChild(el("p", "sub vs-foot", foot));
  };

  var load = function () {
    paint();
    if (!LIVE) { say("Visits show here once the website is live."); return; }
    if (!studioKey()) return;
    say("Loading…");
    studio({ action: "visits", days: range }).then(function (j) {
      /* an answer without the numbers (an older server, an error page) shows nothing rather than breaking the screen */
      data = j && Array.isArray(j.days) ? j : null;
      ["sources", "devices", "sections", "pages"].forEach(function (k) { if (data && !Array.isArray(data[k])) data[k] = []; });
      say(data ? "" : "Visits didn\u2019t load. Reopen this screen in a moment."); paint();
    },
      function () { say("Visits didn’t load. Check your connection and reopen this screen."); });
  };
  load();
  window.addEventListener("hashchange", function () { if (/tool\/visits/.test(location.hash)) load(); });
  window.LumevinaVisits = { reload: load };
})();
