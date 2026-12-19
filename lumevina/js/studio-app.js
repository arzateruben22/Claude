/* Lumevina Studio: the app
 *
 * dashboard.html as an app on Evelyn's phone. On a phone, installed on her Home Screen, or with ?app=1, the long
 * page becomes five tabs and a screen for every tool:
 *
 *   Home      "What needs my attention next?": one item in the spotlight (the most urgent from her list, then
 *             check-ins and charting; the next one takes its place once it's done), then the Studio overview:
 *             Inventory (sold out / running low), Payments (her Stripe balance), Skin playbook, Your list
 *   Checkout  checkout.html, with a count of guests still to check out
 *   Calendar  appointments, today and what's coming
 *   Clients   every client: search, check out, a new sale
 *   More      every other tool as a tile: search, pin favorites (the pencil), a count of what's waiting on each.
 *             A tool opens as a screen of its own, with a back arrow.
 *
 * Nothing is rebuilt. The cards stay where they are in the page and keep their own scripts; this file only
 * decides which cards show on which screen (the rest are collapsed, not removed, so charts keep their width)
 * and draws the tab bar, the top bar and the Features grid. On a computer, or with ?app=0, none of it applies.
 *
 * Addresses: #/home  #/calendar  #/clients  #/features  #/tool/<id>. The older section links (#today, #clients,
 * #questions, #shelf, #books, #growth, #settings) and the id of any card (#inventory, #members, ...) open the
 * right screen too, so every link in her notifications, her emails and the Today card keeps working.
 *
 * css/studio-app.css holds the look; the early script in dashboard.html's <head> puts the "app" class on the page
 * before it paints. Her pins are kept in this browser (lumevina_app_pins).
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var main = document.querySelector("main");
  if (!main || !document.body) return;

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var lget = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var calm = false;
  try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* old browser */ }

  /* ── icons: 24px line drawings, drawn in the text colour ── */
  var ICON = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
    cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    calplus: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M12 12.5v5M9.5 15h5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18.2 14.5c2 .8 3.3 2.7 3.3 5.5"/>',
    grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
    chat: '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/><path d="M9 12h.01M12 12h.01M15 12h.01"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    clip: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4.5h6M9 10h6M9 14h4"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>',
    bag: '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    truck: '<path d="M2 6h11v10H2zM13 9h5l3 3v4h-8"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    chart: '<path d="M4 20V11M10 20V5M16 20v-6M3 20h18"/>',
    book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 15h2"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8h14v-8M12 8C9.5 8 7.5 7 7.5 5.5S9.5 3 12 8c2.5-5 4.5-4.5 4.5-2.5S14.5 8 12 8z"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5L2 9z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14.3-4M4 4v4h4M4 13a8 8 0 0 0 14.3 4M20 20v-4h-4"/>',
    user: '<circle cx="12" cy="9" r="3.5"/><path d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    pencil: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    pin: '<path d="M12 17v5M8 3h8l-1.5 6 3 4H6.5l3-4z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    openbook: '<path d="M12 6.5C10 5 6.5 4.4 3 5v13.5c3.5-.6 7 0 9 1.5 2-1.5 5.5-2.1 9-1.5V5c-3.5-.6-7 0-9 1.5z"/><path d="M12 6.5V20"/>',
    leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19l7-7"/>'
  };
  var svg = function (name) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON[name] + "</svg>"; };

  /* ── what she can open: each tool is one or more cards of the page ── */
  var GROUPS = [
    { id: "talk", name: "Clients & chat", tone: "sage" },
    { id: "shelf", name: "Shelf & orders", tone: "sand" },
    { id: "money", name: "Money", tone: "clay" },
    { id: "grow", name: "Grow", tone: "stone" },
    { id: "studio", name: "Studio", tone: "ink" }
  ];
  var TOOLS = [
    { id: "questions", name: "Questions", title: "Client questions", g: "talk", i: "chat", units: ["#client-questions"], kw: "chat messages replies asked answers urgent" },
    { id: "reviews", name: "Reviews", title: "Reviews", g: "talk", i: "star", units: ["#reviews-card"], kw: "stars thank you testimonials feedback" },
    { id: "consults", name: "Consults", title: "Consults", g: "talk", i: "clip", units: ["#consults"], kw: "consultation skin unlock approve active" },
    { id: "teach", name: "Teach the chat", title: "Teach the chat", g: "talk", i: "bulb", units: ["#teach"], kw: "ask lumevina answers approve suggested playbook" },
    { id: "inventory", name: "Inventory", title: "Inventory", g: "shelf", i: "box", units: ["#inventory"], kw: "products stock shelf count low sold out reorder" },
    { id: "orders", name: "Orders", title: "Online orders", g: "shelf", i: "bag", units: ["#orders-card"], kw: "online orders shop tracking drop ship pickup" },
    { id: "requests", name: "Product requests", title: "Product requests", g: "shelf", i: "search", units: ["#product-requests"], kw: "request requests product stock missing restock carry asked wish list refill" },
    { id: "shipping", name: "Shipping", title: "Shipping", g: "shelf", i: "truck", units: ["#shipping"], kw: "labels pack mail tracking kits boxes" },
    { id: "reports", name: "Analytics", title: "Analytics", g: "money", i: "chart", units: ["#analytics", "#visits-card"], kw: "analytics reports numbers revenue money month week year charts bookings retention rebooking no-shows clients due back top promotions sale website visits views visitors traffic instagram google csv export" },
    { id: "books", name: "Bookkeeping", title: "Bookkeeping & profit", g: "money", i: "book", units: ["#books-card"], kw: "profit expenses fees taxes costs money" },
    { id: "deposits", name: "Services & prices", title: "Services, prices & deposits", g: "studio", i: "wallet", units: ["#deposits-card"], kw: "services prices price length minutes deposit name description wording add new service hide online menu" },
    { id: "gifts", name: "Gift cards", title: "Gift certificates", g: "money", i: "gift", units: ["#gifts-card"], kw: "gift certificates balance codes redeem" },
    { id: "members", name: "Memberships", title: "Glow Membership", g: "grow", i: "heart", units: ["#members"], kw: "glow premium members plans facials owed billing" },
    { id: "openings", name: "Openings", title: "Last-minute openings", g: "grow", i: "clock", units: ["#flash-openings"], kw: "last minute slow week available times banner incentive flash price exact time gap cancellation" },
    { id: "live", name: "Skin School", title: "Skin School Live", g: "grow", i: "cap", units: ["#live-card"], kw: "class classes live glow party seats" },
    { id: "goals", name: "Goals", title: "Goals", g: "grow", i: "target", units: ["#goals-card"], kw: "targets month plan" },
    { id: "bpguides", name: "Blueprint guides", title: "Acne Blueprint guides", g: "talk", i: "book", units: ["#bp-guides-card"], kw: "acne bootcamp blueprint guides handouts makeup ingredients share clients" },
    { id: "tax", name: "Sales tax", title: "Sales tax", g: "money", i: "chart", units: ["#tax-card"], kw: "sales tax rate cdtfa percent products retail" },
    { id: "hours", name: "Hours & days off", title: "Hours, days off & blocked times", g: "studio", i: "clock", units: ["#hours-card"], kw: "hours days off closed vacation sick block time open week schedule" },
    { id: "text", name: "Website text", title: "Website text", g: "studio", i: "pencil", units: ["#site-text-card"], kw: "words wording about faq policies home page text edit" },
    { id: "photos", name: "Photos", title: "Photos", g: "studio", i: "globe", units: ["#photos-card"], kw: "photos pictures images portrait spa upload replace" },
    { id: "planprices", name: "Membership prices", title: "Membership prices", g: "grow", i: "heart", units: ["#plan-prices-card"], kw: "membership price glow premium monthly dues" },
    { id: "forms", name: "Forms", title: "Forms", g: "studio", i: "file", units: ["#forms-card"], kw: "pre-visit intake consent sign-off questions" },
    { id: "addons", name: "Enhancements", title: "Enhancements", g: "studio", i: "file", units: ["#addons-card"], kw: "add-ons addons enhancements dermaplaning booster peel exosome co2 mask led consent procell price risks aftercare" },
    { id: "sync", name: "Calendar sync", title: "Calendar sync", g: "studio", i: "sync", units: ["#sync-card"], kw: "google apple calendar feed subscribe" },
    { id: "account", name: "Account", title: "Account & alerts", g: "studio", i: "user", units: ["#studio"], kw: "sign in sign out notifications key phone home screen install" },
    { id: "stock", name: "Sold out & low", title: "Sold out & running low", g: "shelf", i: "box", units: ["#app-stock"], kw: "sold out running low restock reorder stock" },
    { id: "payments", name: "Payments", title: "Payments", g: "money", i: "card", units: ["#stripe-balance-card", "#payments-card"], kw: "stripe balance payout available pending money deposit refund where came from paid who" },
    { id: "todo", name: "Your list", title: "Your list", g: "talk", i: "check", units: ["#chart-reminders", "#priorities"], kw: "to do today this week check in chart follow up priorities" },
    { id: "site", name: "Your website", title: "Your website", g: "studio", i: "globe", link: true, kw: "site shop booking public" }
  ];
  var TOOL = {}; TOOLS.forEach(function (t) { TOOL[t.id] = t; });
  var TONE = {}; GROUPS.forEach(function (g) { TONE[g.id] = g.tone; });
  var DEFAULT_PINS = ["deposits", "hours", "questions", "orders"];
  var TABS = [
    { id: "home", name: "Home", i: "home", href: "#/home" },
    { id: "checkout", name: "Checkout", i: "card", href: "checkout.html" },
    { id: "calendar", name: "Calendar", i: "cal", href: "#/calendar" },
    { id: "clients", name: "Clients", i: "users", href: "#/clients" },
    { id: "features", name: "More", i: "grid", href: "#/features" }
  ];
  /* the older links into the page, and the sections' own ids */
  var ALIAS = { top: "home", today: "home", appointments: "calendar", clients: "clients", checkout: "clients",
    questions: "tool/questions", shelf: "tool/inventory", priorities: "tool/todo", "chart-reminders": "tool/todo", books: "tool/reports", visits: "tool/reports", "visits-card": "tool/reports", analytics: "tool/reports", growth: "tool/members", settings: "tool/account" };

  /* booking runs on the website (v3, v4) only then does Checkout have guests; in v2 it goes to the client list, as the page's own button does */
  var hasCheckout = !!(window.LumevinaFeatures && /^v[34]$/.test(window.LumevinaFeatures.version));
  TABS[1].href = hasCheckout ? "checkout.html" : "#/clients";
  var siteHref = function () { var a = $("a[data-site-link]"); return a ? a.getAttribute("href") : "index.html"; };

  /* ── which card belongs to which screen ── */
  var units = [];
  var tag = function (screen, sel) { $$(sel).forEach(function (el) { el.setAttribute("data-app-screen", screen); units.push(el); }); };
  tag("calendar", "#appointments");
  tag("clients", "#crm");
  TOOLS.forEach(function (t) { (t.units || []).forEach(function (sel) { tag("tool:" + t.id, sel); }); });

  /* ── the new pieces: titles, the Home header, the Features screen, the top bar, the tab bar ── */
  var el = function (tagName, cls, html) { var e = document.createElement(tagName); e.className = cls; if (html != null) e.innerHTML = html; return e; };
  var titleBlock = function (text) { return el("header", "app-title app-only app-keep", "<h1>" + esc(text) + "</h1>"); };
  var titleCal = titleBlock("Calendar"), titleCli = titleBlock("Clients");
  var apCard = $("#appointments"), crmCard = $("#crm");
  if (apCard) apCard.parentNode.insertBefore(titleCal, apCard);
  if (crmCard) crmCard.parentNode.insertBefore(titleCli, crmCard);

  /* while clients book on GlossGenius (v2) nothing is booked on the website, so the Appointments card stays hidden and the
     Calendar would be an empty screen: it says where the appointments are instead, and goes away when booking is on the website */
  if (apCard) {
    var ggCard = el("div", "card ap-gg app-only",
      '<h3 class="ap-gg-h">Your appointments are in GlossGenius</h3>' +
      '<p class="ap-gg-p">While clients book there, their appointments are in the GlossGenius app. Once booking runs on your website, they show here, with checkout, deposits and the waitlist.</p>');
    ggCard.hidden = hasCheckout;
    ggCard.setAttribute("data-app-screen", "calendar");
    apCard.parentNode.insertBefore(ggCard, apCard.nextSibling);
    units.push(ggCard);
  }

  /* ── Home: "What needs my attention next?" ── */
  var homeHead = el("header", "app-home app-only app-keep",
    '<p class="app-mark">Lumevina</p>' +
    '<h1 class="app-home-t" id="app-hello">Today at the studio</h1><p class="app-home-d" id="app-date"></p>' +
    /* Sale and Check out, one tap from Home (Dec 9 2026, like GlossGenius's Sale button): a sale for someone without a booking */
    '<div class="app-acts">' +
      '<a class="app-act is-main" href="' + (hasCheckout ? "checkout.html#sale" : "#/clients") + '">' + svg("bag") + "<span>Sale</span></a>" +
      '<a class="app-act" href="' + (hasCheckout ? "checkout.html" : "#/clients") + '">' + svg("card") + "<span>Check out</span></a>" +
    "</div>" +
    '<div class="app-spot" id="app-spot" aria-live="polite"></div>' +
    '<h2 class="app-home-h">Studio overview</h2>' +
    '<nav class="app-over" aria-label="Studio overview">' +
      '<a class="app-row" href="#/tool/stock" data-row="stock"><span class="app-row-ico">' + svg("box") + '</span><span class="app-row-t"><b>Inventory</b><small id="app-row-stock">Stock and reorders</small></span>' + svg("chev") + "</a>" +
      '<a class="app-row" href="#/tool/payments" data-row="payments"><span class="app-row-ico">' + svg("card") + '</span><span class="app-row-t"><b>Payments</b><small>Balance and where it came from</small></span>' + svg("chev") + "</a>" +
      '<a class="app-row" href="#/tool/teach" data-row="playbook" id="app-row-playbook"><span class="app-row-ico">' + svg("openbook") + '</span><span class="app-row-t"><b>Skin playbook</b><small>Review drafted answers</small></span>' + svg("chev") + "</a>" +
      '<a class="app-row" href="#/tool/todo" data-row="todo" id="app-row-todo" hidden><span class="app-row-ico">' + svg("check") + '</span><span class="app-row-t"><b>Your list</b><small></small></span>' + svg("chev") + "</a>" +
    "</nav>");
  var todayInner = $("#today .section-inner");
  if (todayInner) todayInner.insertBefore(homeHead, todayInner.firstChild);

  /* the Inventory row's screen: the two lists, sold out and running low */
  var stockEl = el("div", "card app-stock app-only", "");
  stockEl.id = "app-stock";
  if (todayInner) todayInner.appendChild(stockEl);
  stockEl.setAttribute("data-app-screen", "tool:stock"); units.push(stockEl);

  /* what's next, most urgent first: her list's "Right now", then check-ins and charting, then the rest of today */
  var spotItems = function () {
    var out = [];
    var pr = function (sel) {
      $$(sel).forEach(function (li) {
        var a = $("a", li); if (!a) return;
        var href = a.getAttribute("href") || "";
        if (/#inventory$/.test(href) || /artifact\//.test(href)) return;   /* inventory and the playbook have their own rows */
        var b = $("b", a), sm = $("small", a);
        out.push({ kick: sel.indexOf("t1") !== -1 ? "Right now" : "Today", title: b ? b.textContent : a.textContent, sub: sm ? sm.textContent : "", href: href, ext: a.target === "_blank", go: "Open" });
      });
    };
    pr("#priorities .pr-group.is-t1 .pr-item");
    $$("#chart-reminders .cr-list li").forEach(function (li) {
      var t = $(".cr-t", li), btn = $("[data-open-chart]", li); if (!t || !btn) return;
      var sm = $("small", t), when = sm ? sm.textContent : "", text = t.textContent.slice(0, t.textContent.length - when.length).trim();
      var kind = $(".cr-ico", li) ? ($(".cr-ico", li).className.match(/cr-(follow|chart|prep)/) || [])[1] : "";
      var cut = text.indexOf(": "), title = text, sub = "";
      if (kind === "prep") { cut = text.indexOf(". Check: "); if (cut !== -1) { title = text.slice(0, cut); sub = "Check: " + text.slice(cut + 9); } }
      else if (cut !== -1) { title = text.slice(0, cut); sub = text.slice(cut + 2); }
      var kick = kind === "follow" ? (/today/i.test(when) ? "Due today" : "Check-in · " + when.replace(/^Due /, "due ")) : kind === "chart" ? "To chart · " + when : "Tomorrow";
      out.push({ kick: kick, title: title, sub: sub || (kind === "chart" ? "Add notes while the visit is fresh." : ""), chart: btn.getAttribute("data-open-chart"), name: btn.getAttribute("data-name") || "", go: "Open client chart" });
    });
    pr("#priorities .pr-group.is-t2 .pr-item");
    return out;
  };
  var drawSpot = function () {
    var box = $("#app-spot"); if (!box) return;
    var list = spotItems(), it = list[0];
    if (!it) {
      box.className = "app-spot is-clear";
      box.innerHTML = '<span class="app-spot-ico">' + svg("leaf") + '</span><p class="app-spot-t">You’re caught up for today</p><p class="app-spot-s">Nothing needs you right now.</p>';
      return;
    }
    box.className = "app-spot";
    var btn = it.chart
      ? '<button type="button" class="app-spot-go" data-open-chart="' + esc(it.chart) + '" data-name="' + esc(it.name) + '">' + esc(it.go) + svg("arrow") + "</button>"
      : '<a class="app-spot-go" href="' + esc(it.href) + '"' + (it.ext ? ' target="_blank" rel="noopener"' : "") + ">" + esc(it.go) + svg("arrow") + "</a>";
    box.innerHTML = '<p class="app-spot-k">' + esc(it.kick) + '</p><p class="app-spot-t">' + esc(it.title) + "</p>" + (it.sub ? '<p class="app-spot-s">' + esc(it.sub) + "</p>" : "") +
      '<div class="app-spot-row">' + btn + (list.length > 1 ? '<a class="app-spot-more" href="#/tool/todo">' + (list.length - 1) + " more after this</a>" : "") + "</div>";
  };

  /* the overview rows: counts from the shelf, the playbook link from her list */
  var INV = function () { return window.LumevinaInventory; };
  var stockLists = function () {
    var I = INV(); if (!I || !I.all) return null;
    var vis = I.all().filter(function (p) { return !p.hidden && p.stock != null && p.stock !== ""; });
    var lowOf = function (p) { return I.lowOf ? I.lowOf(p) : 3; };
    return { out: vis.filter(function (p) { return Number(p.stock) <= 0; }), low: vis.filter(function (p) { var n = Number(p.stock); return n > 0 && n <= lowOf(p); }) };
  };
  var drawRows = function () {
    var L = stockLists(), t = $("#app-row-stock");
    if (t) t.textContent = !L ? "Stock and reorders" : L.out.length || L.low.length ? [L.out.length ? L.out.length + " sold out" : "", L.low.length ? L.low.length + " running low" : ""].filter(Boolean).join(" · ") : "Everything’s in stock";
    var pb = $("#app-row-playbook"), pbLink = $$('#priorities .pr-item a[href*="artifact/"]')[0];
    if (pb && pbLink) { pb.setAttribute("href", pbLink.getAttribute("href")); pb.setAttribute("target", "_blank"); pb.setAttribute("rel", "noopener"); }
    var todo = $("#app-row-todo"), rest = $$("#priorities .pr-group.is-t3 .pr-item, #priorities .pr-group.is-t4 .pr-item").filter(function (li) { var a = $("a", li); return a && !/#inventory$|artifact\//.test(a.getAttribute("href") || ""); }).length;
    if (todo) { todo.hidden = !rest; $("small", todo).textContent = rest + (rest === 1 ? " more thing" : " more things") + " this week"; }
  };
  var drawStock = function () {
    var L = stockLists();
    var li = function (p, low) { return '<li><a href="#/tool/inventory"><b>' + esc(p.name) + "</b><small>" + esc(p.brand || "") + "</small><span>" + (low ? esc(p.stock) + " left" : "Sold out") + "</span></a></li>"; };
    stockEl.innerHTML = !L ? '<p class="ch-none">Your shelf is still loading.</p>' :
      '<h3 class="app-stock-h">Sold out <span>' + L.out.length + "</span></h3>" + (L.out.length ? '<ul class="app-stock-l">' + L.out.map(function (p) { return li(p, false); }).join("") + "</ul>" : '<p class="ch-none">Nothing sold out.</p>') +
      '<h3 class="app-stock-h">Running low <span>' + L.low.length + "</span></h3>" + (L.low.length ? '<ul class="app-stock-l">' + L.low.map(function (p) { return li(p, true); }).join("") + "</ul>" : '<p class="ch-none">Nothing running low.</p>') +
      '<a class="bk-export app-stock-go" href="#/tool/inventory">Open inventory to restock</a>';
  };
  var drawHome = function () { drawSpot(); drawRows(); };
  if (INV() && INV().onChange) INV().onChange(function () { drawRows(); if (cur && cur.screen === "tool" && cur.id === "stock") drawStock(); });

  var featEl = el("section", "app-feat app-only",
    '<header class="app-title app-title--row"><h1>More</h1><a class="app-round" href="#/tool/account" aria-label="Account and alerts">' + svg("gear") + "</a></header>" +
    '<div class="app-search"><label class="app-field">' + svg("search") + '<span class="sr-only">Search features</span><input id="app-q" type="search" placeholder="Search features" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button class="app-clear" type="button" aria-label="Clear" hidden>' + svg("x") + "</button></label>" +
    '<button class="app-edit" id="app-edit" type="button" aria-pressed="false" aria-label="Edit pinned features">' + svg("pencil") + "</button></div>" +
    '<p class="app-hint" hidden>Tap a feature to pin it to the top, or to take it off.</p>' +
    '<div id="app-feat-body"></div><div id="app-feat-foot"></div>');
  featEl.id = "app-features";
  main.appendChild(featEl);

  var bar = el("div", "app-bar app-only", '<button class="app-back" type="button" aria-label="Back">' + svg("back") + '</button><h1 class="app-bar-t" tabindex="-1"></h1>');
  document.body.appendChild(bar);
  var barTitle = $(".app-bar-t", bar);

  var tabs = el("nav", "app-tabs app-only", TABS.map(function (t) {
    return '<a class="app-tab" data-tab="' + t.id + '" href="' + esc(t.href) + '"><span class="app-tab-ico">' + svg(t.i) + '<i class="app-badge" hidden></i></span><span>' + esc(t.name) + "</span></a>";
  }).join(""));
  tabs.setAttribute("aria-label", "Studio");
  document.body.appendChild(tabs);

  var say = el("p", "sr-only app-only", "");
  say.setAttribute("role", "status"); say.setAttribute("aria-live", "polite");
  document.body.appendChild(say);

  /* ── her pins ── */
  var pins = function () {
    var p = lget("lumevina_app_pins", null);
    return Array.isArray(p) ? p.filter(function (id) { return TOOL[id]; }) : DEFAULT_PINS.slice();
  };

  /* ── counts of what's waiting, read from the Today card and the appointments list ── */
  var badges = { tools: {}, checkout: 0, features: 0 };
  var parseHash = function (h) {
    try { h = decodeURIComponent(String(h || "").replace(/^#/, "")); } catch (e) { h = String(h || "").replace(/^#/, ""); }
    var path = h.charAt(0) === "/" ? h.slice(1) : ALIAS[h];
    if (path) return fromPath(path);
    if (h) {
      var found = document.getElementById(h);
      var u = found && found.closest ? found.closest("[data-app-screen]") : null;
      if (u) { var r = fromScreen(u.getAttribute("data-app-screen")); r.focusEl = found; return r; }
    }
    return null;
  };
  var fromScreen = function (sid) { return sid.indexOf("tool:") === 0 ? { screen: "tool", id: sid.slice(5) } : { screen: sid }; };
  var fromPath = function (path) {
    var p = path.split("/");
    if (p[0] === "tool" && TOOL[p[1]] && !TOOL[p[1]].link) return { screen: "tool", id: p[1] };
    if (p[0] === "home" || p[0] === "calendar" || p[0] === "clients" || p[0] === "features") return { screen: p[0] };
    return { screen: "home" };
  };
  var stillToCheckOut = function () {
    var n = 0;
    $$("#ap-list .ap-h").forEach(function (h) {
      if (/still to check out/i.test(h.textContent)) { var ul = h.nextElementSibling; if (ul) n += $$(".ap-row", ul).length; }
    });
    return n;
  };
  var refreshBadges = function () {
    var b = { tools: {}, checkout: stillToCheckOut(), features: $$("#priorities .pr-group.is-t1 .pr-item").length };
    $$("#priorities .pr-item a[href]").forEach(function (a) {
      var h = a.getAttribute("href") || "";
      if (h.charAt(0) !== "#") return;
      var r = parseHash(h);
      if (r && r.screen === "tool") b.tools[r.id] = (b.tools[r.id] || 0) + 1;
    });
    badges = b;
    var set = function (node, n) { if (!node) return; node.textContent = n > 99 ? "99+" : String(n); node.hidden = !n; };
    set($('.app-tab[data-tab="checkout"] .app-badge'), b.checkout);
    set($('.app-tab[data-tab="features"] .app-badge'), b.features);
    if (!featEl.hidden) drawFeatures();
    if (cur && cur.screen === "home") drawHome();
  };
  var badgeTimer = null;
  var soon = function () { clearTimeout(badgeTimer); badgeTimer = setTimeout(refreshBadges, 150); };

  /* ── the Features screen ── */
  var tile = function (t, P, edit) {
    var n = badges.tools[t.id] || 0, pinned = P.indexOf(t.id) !== -1;
    var href = t.link ? siteHref() : "#/tool/" + t.id;
    return '<a class="app-tile" href="' + esc(href) + '" data-id="' + t.id + '" data-tone="' + TONE[t.g] + '"' + (t.link ? ' target="_blank" rel="noopener"' : "") + ">" +
      '<span class="app-tile-ico">' + svg(t.i) + (n ? '<i class="app-badge">' + n + "</i>" : "") +
      (edit ? '<i class="app-pin' + (pinned ? " is-on" : "") + '" aria-hidden="true">' + svg("pin") + "</i>" : "") + "</span>" +
      '<span class="app-tile-name">' + esc(t.name) + (edit ? '<span class="sr-only">' + (pinned ? ", pinned" : ", not pinned") + "</span>" : "") + "</span></a>";
  };
  var drawFeatures = function () {
    var input = $("#app-q"), q = (input.value || "").trim().toLowerCase();
    var edit = featEl.classList.contains("is-edit"), P = pins(), html = "";
    $(".app-clear", featEl).hidden = !q;
    if (q) {
      /* each word she types has to start a word of the tool's name, title or keywords ("ship" finds Shipping, not Memberships) */
      var words = q.replace(/[^a-z0-9]+/g, " ").split(" ").filter(Boolean);
      var hits = TOOLS.filter(function (t) {
        var hay = " " + (t.name + " " + t.title + " " + t.kw).toLowerCase().replace(/[^a-z0-9]+/g, " ");
        return words.length && words.every(function (w) { return hay.indexOf(" " + w) !== -1; });
      });
      if (hits.length) html += '<div class="app-grid">' + hits.map(function (t) { return tile(t, P, edit); }).join("") + "</div>";
      html += '<a class="app-find" href="#/clients" data-find="' + esc(input.value.trim()) + '">' + svg("search") + "<span>Search clients for “" + esc(input.value.trim()) + "”</span></a>";
    } else {
      if (P.length) html += '<h2 class="app-group-h">Pinned</h2><div class="app-grid">' + P.map(function (id) { return tile(TOOL[id], P, edit); }).join("") + "</div>";
      /* pinned ones sit at the top and aren't repeated below; take a pin off and it goes back to its group */
      GROUPS.forEach(function (g) {
        var list = TOOLS.filter(function (t) { return t.g === g.id && P.indexOf(t.id) === -1; });
        if (list.length) html += '<h2 class="app-group-h">' + esc(g.name) + '</h2><div class="app-grid">' + list.map(function (t) { return tile(t, P, edit); }).join("") + "</div>";
      });
    }
    $("#app-feat-body").innerHTML = html;
  };
  featEl.addEventListener("input", function (e) { if (e.target.id === "app-q") drawFeatures(); });
  featEl.addEventListener("keydown", function (e) { if (e.target.id === "app-q" && e.key === "Escape") { e.target.value = ""; drawFeatures(); } });
  featEl.addEventListener("click", function (e) {
    var clear = e.target.closest(".app-clear");
    if (clear) { var i = $("#app-q"); i.value = ""; drawFeatures(); i.focus(); return; }
    if (e.target.closest("#app-edit")) {
      var on = !featEl.classList.contains("is-edit");
      featEl.classList.toggle("is-edit", on);
      var btn = $("#app-edit"); btn.setAttribute("aria-pressed", String(on)); btn.innerHTML = svg(on ? "check" : "pencil"); btn.setAttribute("aria-label", on ? "Done editing pins" : "Edit pinned features");
      $(".app-hint", featEl).hidden = !on;
      drawFeatures(); return;
    }
    var find = e.target.closest("[data-find]");
    if (find) {
      e.preventDefault();
      var term = find.getAttribute("data-find");
      go("clients");
      setTimeout(function () { var s = $("#crm-search"); if (s) { s.value = term; s.dispatchEvent(new Event("input", { bubbles: true })); } }, 60);
      return;
    }
    var t = e.target.closest(".app-tile");
    if (t && featEl.classList.contains("is-edit")) {
      e.preventDefault();
      var id = t.getAttribute("data-id"), P = pins(), at = P.indexOf(id);
      if (at === -1) P.push(id); else P.splice(at, 1);
      lset("lumevina_app_pins", P);
      var y = window.pageYOffset; drawFeatures(); window.scrollTo(0, y);
    }
  });

  /* leaving Features puts it back as it was: no search words, not editing (her pins stay) */
  var resetFeatures = function () {
    var i = $("#app-q");
    if (!i || (!i.value && !featEl.classList.contains("is-edit"))) return;
    i.value = ""; featEl.classList.remove("is-edit");
    var btn = $("#app-edit"); btn.setAttribute("aria-pressed", "false"); btn.innerHTML = svg("pencil"); btn.setAttribute("aria-label", "Edit pinned features");
    $(".app-hint", featEl).hidden = true;
  };

  var greet = function () {
    $("#app-date").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    drawHome();
  };

  /* ── the router: one place decides what shows, from the address ── */
  var cur = null, curKey = "", scrollMem = {}, pos = 0;
  var keyOf = function (r) { return r.screen === "tool" ? "tool/" + r.id : r.screen; };
  var setTabs = function (id) {
    $$(".app-tab", tabs).forEach(function (a) { if (a.getAttribute("data-tab") === id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  };
  var apply = function (r) {
    var sid = r.screen === "tool" ? "tool:" + r.id : r.screen;
    units.forEach(function (u) { u.classList.toggle("app-off", u.getAttribute("data-app-screen") !== sid); });
    homeHead.hidden = r.screen !== "home";
    titleCal.hidden = r.screen !== "calendar";
    titleCli.hidden = r.screen !== "clients";
    featEl.hidden = r.screen !== "features";
    root.classList.toggle("is-tool", r.screen === "tool");
    root.setAttribute("data-app-screen", sid);
    var name = r.screen === "tool" ? (TOOL[r.id].title || TOOL[r.id].name) : { home: "Home", calendar: "Calendar", clients: "Clients", features: "More" }[r.screen];
    if (r.screen === "tool") barTitle.textContent = name;
    setTabs(r.screen === "tool" ? "features" : r.screen);
    document.title = name + " · Studio";
    say.textContent = name;
    if (r.screen === "features") drawFeatures(); else resetFeatures();
    if (r.screen === "home") greet();
    if (r.screen === "tool" && r.id === "stock") drawStock();
  };
  var render = function () {
    if (!root.classList.contains("app")) return;
    var r = parseHash(location.hash) || { screen: "home" };
    var k = keyOf(r);
    if (cur && k === curKey && !r.focusEl) return;
    if (cur) scrollMem[curKey] = window.pageYOffset;
    var pushing = r.screen === "tool" && (!cur || cur.screen !== "tool");
    cur = r; curKey = k;
    apply(r);
    if (pushing && !calm) { main.classList.remove("app-push"); void main.offsetWidth; main.classList.add("app-push"); }
    requestAnimationFrame(function () {
      if (r.focusEl) { try { r.focusEl.scrollIntoView({ block: "start" }); } catch (e) { /* old browser */ } }
      else window.scrollTo(0, r.screen === "tool" ? 0 : (scrollMem[k] || 0));
    });
    soon();
  };
  var onNav = function () {
    if (!root.classList.contains("app")) return;
    var st = history.state;
    if (st && typeof st.appPos === "number") pos = st.appPos; else pos = pos + 1;
    try { history.replaceState({ appPos: pos }, "", location.href); } catch (e) { /* sandboxed preview */ }
    render();
  };
  var go = function (path) { location.hash = "#/" + path; setTimeout(render, 60); };   /* render() is a no-op for a screen already showing, so this only covers a preview that drops hashchange */
  var back = function () {
    if (pos > 0) history.back();
    else { try { history.replaceState({ appPos: 0 }, "", "#/features"); } catch (e) { location.hash = "#/features"; } cur = null; render(); }
  };
  bar.addEventListener("click", function (e) { if (e.target.closest(".app-back")) back(); });
  tabs.addEventListener("click", function (e) {
    var a = e.target.closest(".app-tab");
    if (a && a.getAttribute("aria-current") === "page" && a.getAttribute("href").charAt(0) === "#") { e.preventDefault(); window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); }
  });
  window.addEventListener("hashchange", onNav);
  window.addEventListener("popstate", onNav);
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && root.classList.contains("app")) setTimeout(render, 60);
  });

  /* ── app mode on or off: a phone, the installed app, or ?app=1 (the early script in <head> set the first answer) ── */
  var mq = matchMedia("(max-width: 820px)");
  var standalone = function () { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; } };
  var forced = function () { try { return sessionStorage.getItem("lumevina_app"); } catch (e) { return null; } };
  var wantApp = function () { return forced() !== "0"; };   /* the same app on a phone and on a computer; ?app=0 keeps the long page */
  var sync = function () {
    var want = wantApp(), had = root.classList.contains("app");
    root.classList.toggle("app", want);
    root.classList.toggle("is-standalone", standalone());
    if (want && !had) { cur = null; try { history.scrollRestoration = "manual"; } catch (e) { /* old browser */ } render(); }
    if (!want && had) { units.forEach(function (u) { u.classList.remove("app-off"); }); root.classList.remove("is-tool"); root.removeAttribute("data-app-screen"); document.title = baseTitle; }
  };
  var baseTitle = document.title;
  if (mq.addEventListener) mq.addEventListener("change", sync); else if (mq.addListener) mq.addListener(sync);

  /* keep the counts fresh as the cards fill in and change */
  if ("MutationObserver" in window) {
    var mo = new MutationObserver(soon);
    ["#priorities", "#appointments", "#chart-reminders"].forEach(function (s) { var n = $(s); if (n) mo.observe(n, { childList: true, subtree: true }); });
  }
  document.addEventListener("lumevina:books", soon);

  /* the preview's "Everything Lumevina" pill floats over content: in the app it's a row at the bottom of More instead */
  var adoptHubBack = function () {
    var pill = $("a.hub-back"); if (!pill || $("#app-feat-foot .app-hubback")) return;
    var a = el("a", "app-row app-hubback", '<span class="app-row-ico">' + svg("back") + '</span><span class="app-row-t"><b>Everything Lumevina</b><small>Back to the preview hub</small></span>' + svg("chev"));
    a.href = pill.getAttribute("href");
    $("#app-feat-foot").appendChild(a);
    root.classList.add("has-hubback");
  };
  adoptHubBack();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", adoptHubBack); else setTimeout(adoptHubBack, 0);

  sync();
  if (root.classList.contains("app")) {
    try { history.scrollRestoration = "manual"; history.replaceState({ appPos: 0 }, "", location.href); } catch (e) { /* sandboxed preview */ }
    render();   /* the page loaded already in app mode: sync() had nothing to switch on */
  }
  refreshBadges();
  window.LumevinaStudioApp = { go: go, back: back, route: function () { return cur; }, tools: TOOLS.map(function (t) { return t.id; }) };
})();
