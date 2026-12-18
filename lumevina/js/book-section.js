/* Lumevina — the Book section: every opening on one calendar
 *
 * Right on the page, nothing to open first: pick a treatment, and the
 * month shows which days are open, which have only a few times left,
 * and which are full or closed. Tap a day for its times, tap a time,
 * and the booking sheet (js/booking.js) opens on it for a name and the
 * deposit. Same rules as the sheet, from the same engine: Evelyn's
 * hours (js/hours.js), her days off and extra days, and what's booked.
 *
 * New or returning (Evelyn, Nov 30 2026): the client says which first, then
 * picks the treatment and any enhancements (a dermaplaning upgrade, a waxing
 * add-on) before the month shows, so the open days and times are worked out
 * for the whole appointment, add-ons and cleaning time included. A time that's
 * a Last-Minute Opening (its exact time, for the clients it's for) is marked ✦ with its price.
 *
 * When booking runs on GlossGenius (js/site-config.js), the calendar
 * steps aside for a single link to her GlossGenius page.
 */
(function () {
  "use strict";

  var root = document.getElementById("book");
  var B = window.LumevinaBooking;
  var H = window.LumevinaHours || null;
  if (!root || !B) return;

  /* hours in the FAQ, from the same settings as the calendar */
  var faqHours = document.querySelector(".faq-hours");
  var paintFaq = function () {
    if (!faqHours || !H) return;
    var w = H.week();
    faqHours.textContent = "";
    [2, 3, 4, 5, 6, 0, 1].forEach(function (d) {   /* Tuesday first, Monday last */
      var li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("span");
      a.textContent = H.DAY_NAMES[d];
      b.textContent = w[d] ? H.fmt(w[d].open) + "\u2013" + H.fmt(w[d].close) : "Closed";
      li.append(a, document.createTextNode(" "), b);
      faqHours.appendChild(li);
    });
  };
  paintFaq();

  /* GlossGenius: the only way to book, or a second door beside the calendar */
  var cfg = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.booking) || {};
  var ggUrl = /^https:\/\//.test(cfg.glossgenius || "") ? cfg.glossgenius : null;
  if (B.external) {
    var gg = root.querySelector(".bkl-gg-go");
    if (gg) gg.href = B.external;
    return;
  }
  if (cfg.mode === "both" && ggUrl) {
    var alt = root.querySelector(".bk-notice");
    if (alt) { alt.querySelector(".bk-gg-link").href = ggUrl; alt.hidden = false; }
  }

  var wrap = root.querySelector(".bkl");
  var select = root.querySelector("#bkl-svc");
  var metaEl = root.querySelector(".bkl-meta");
  var pick = root.querySelector(".bkl-pick");
  var calEl = root.querySelector(".bkl-cal");
  var whenEl = root.querySelector(".bkl-when");
  var timesEl = root.querySelector(".bkl-times");
  var goBtn = root.querySelector(".bkl-go");
  wrap.classList.add("is-live");

  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var LONG = { weekday: "long", month: "long", day: "numeric" };
  var SHORT = { weekday: "short", month: "short", day: "numeric" };
  var money = function (n) { return "$" + (Math.round(n * 100) % 100 ? n.toFixed(2) : String(Math.round(n))); };
  var startOfDay = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var keyOf = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var dateOf = function (k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var lastDay = function () {
    if (B.lastBookable && state && state.svc) return B.lastBookable(state.svc);   /* a holiday special reaches Jan 31 while booking is open */
    var t = startOfDay(new Date()); t.setDate(t.getDate() + B.ahead); return t;
  };

  /* ── the treatment list, grouped like the menu (Facials, Peels, …) ── */
  var buildSelect = function () {
    var seen = {};
    document.querySelectorAll(".sector-panel[data-sector]").forEach(function (panel) {
      var btn = document.querySelector('.sector-btn[data-sector="' + panel.getAttribute("data-sector") + '"] .sector-name');
      var group = document.createElement("optgroup");
      group.label = btn ? btn.textContent.trim() : "Services";
      panel.querySelectorAll(".add-to-cart[data-id]").forEach(function (b) {
        var id = b.getAttribute("data-id");
        var s = B.service(id);
        if (!s || seen[id]) return;
        seen[id] = true;
        var o = document.createElement("option");
        o.value = id;
        var row = b.closest(".wax-row");
        /* an option's menu line is short ("With dermaplaning"); the list needs its full name */
        var label = row && !row.classList.contains("wax-row--option") && row.querySelector(".wax-item strong");
        o.textContent = (label ? label.textContent.trim() : s.name) + " · " + money(s.price);
        group.appendChild(o);
      });
      if (group.children.length) select.appendChild(group);
    });
    /* anything bookable that isn't in a menu panel */
    B.list().forEach(function (s) {
      if (seen[s.id]) return;
      var o = document.createElement("option");
      o.value = s.id;
      o.textContent = s.name + " · " + money(s.price);
      select.appendChild(o);
    });
  };
  buildSelect();

  var state = { svc: "new-client-consultation", day: null, slot: null, month: null, addons: [], client: null };
  var addonsEl = root.querySelector(".bkl-addons"), clientEls = root.querySelectorAll("[data-client]");
  /* enhancements for a treatment: its upgraded version (e.g. with dermaplaning) or an add-on from the same menu */
  var enhancements = function (id) {
    var s = SVx && SVx.get(id);
    if (!s) return [];
    var out = [];
    if (s.parent) SVx.all.forEach(function (o) {
      if (o.parent === s.parent && o.id !== s.id && o.price > s.price && B.service(o.id)) out.push({ kind: "swap", id: o.id, label: "Upgrade to " + o.name, extra: o.price - s.price });
    });
    SVx.all.forEach(function (o) {
      /* only: an add-on for certain treatments (Dermaplaning Add On goes with Custom Procell only) */
      if (o.addon && !o.ask && o.sector === s.sector && o.id !== "after-hours-facial" && (!o.only || o.only.indexOf(s.id) !== -1) && B.service(o.id)) out.push({ kind: "add", id: o.id, label: o.name, extra: o.price });
    });
    return out;
  };
  var SVx = window.LUMEVINA_SERVICES;
  var base = null;   /* the treatment picked before an upgrade swapped it */
  var paintAddons = function () {
    if (!addonsEl) return;
    var list = enhancements(base || state.svc);
    addonsEl.textContent = "";
    addonsEl.hidden = !list.length;
    if (!list.length) return;
    var h = document.createElement("p"); h.className = "bkl-addons-h"; h.textContent = "Enhance your treatment (optional)";
    addonsEl.appendChild(h);
    list.forEach(function (e) {
      var l = document.createElement("label"), c = document.createElement("input");
      c.type = "checkbox";
      c.checked = e.kind === "swap" ? state.svc === e.id : state.addons.indexOf(e.id) !== -1;
      c.addEventListener("change", function () {
        if (e.kind === "swap") {
          if (c.checked) { base = base || state.svc; state.svc = e.id; } else { state.svc = base || state.svc; base = null; }
        } else {
          state.addons = c.checked ? state.addons.concat(e.id) : state.addons.filter(function (x) { return x !== e.id; });
        }
        state.slot = null;
        paintAddons(); renderAll();
      });
      l.append(c, document.createTextNode(" " + e.label + " · +" + money(e.extra)));
      addonsEl.appendChild(l);
    });
  };
  try { var saved = sessionStorage.getItem("lumevina_book_svc"); if (saved && B.service(saved)) state.svc = saved; } catch (e) { /* storage blocked */ }
  if (!B.service(state.svc) && select.options.length) state.svc = select.options[0].value;
  select.value = state.svc;

  var bookable = function (info) { return (info.state === "open" || info.state === "few") && !info.locked; };
  var firstOpen = function () {
    var d = startOfDay(new Date());
    for (var i = 0; i <= B.ahead; i++) {
      var info = B.day(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i), state.svc, state.addons, state.client);
      if (bookable(info)) return info.key;
    }
    return null;
  };

  /* the picker card: a texture swatch for the kind of treatment (the same
     photos as the menu), its name, and time, price and her deposit for it */
  var SWATCH = {
    custom: "img/services/custom.webp", ageless: "img/services/ageless.webp", dermaplane: "img/services/dermaplane.webp",
    consult: "img/services/consult.webp", acne: "img/services/acne.webp", peel: "img/services/brazilian.webp", wax: "img/services/underarm.webp"
  };
  var SV = window.LUMEVINA_SERVICES;
  var swatchOf = function (id) {
    var own = SV && SV.photo && SV.photo(id);
    if (own) return own;
    var sector = (SV && SV.get(id) || {}).sector;
    if (id === "new-client-consultation" || sector === "consult") return SWATCH.consult;
    if (/ageless/.test(id) || sector === "procell") return SWATCH.ageless;
    if (/dermaplan/.test(id)) return SWATCH.dermaplane;
    return SWATCH[{ acne: "acne", peels: "peel", waxing: "wax" }[sector]] || SWATCH.custom;
  };
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var paintMeta = function () {
    var s = B.service(state.svc);
    if (!s) { metaEl.textContent = ""; return; }
    /* the treatment's own time, as on the menu (the calendar holds a 30-minute block) */
    var min = (SV && SV.get(state.svc) || {}).min || s.dur;
    var HOL = window.LumevinaHoliday, hs = HOL && HOL.specials[state.svc] && HOL.facialsBookingOpen() ? HOL.specials[state.svc] : null;
    var priceTxt = hs && state.day && HOL.facialVisitOk(state.day) ? money(hs.promo / 100) + " (was " + money(s.price) + ")" : money(s.price);
    var line = (min ? min + " min · " : "") + priceTxt + " · " + (s.deposit ? (s.price > 0 && s.deposit >= s.price ? "paid in full to book" : money(s.deposit) + " deposit to book") : "no deposit");
    metaEl.textContent = line;
    var whyEl = root.querySelector(".bkl-why"), why = (SV && SV.get(state.svc) || {}).priceWhy ||
      (hs ? "Holiday special: book by " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+HOL.facials.bookTo.slice(5, 7) - 1] + " " + (+HOL.facials.bookTo.slice(8)) + " for a visit through " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+HOL.facials.visitTo.slice(5, 7) - 1] + " " + (+HOL.facials.visitTo.slice(8)) + ", and your price of " + money(hs.promo / 100) + " is locked in once you book." : "");
    if (whyEl) { whyEl.textContent = why || ""; whyEl.hidden = !why; }
    if (!pick) return;
    var opt = select.options[select.selectedIndex];
    pick.querySelector(".bkl-pick-name").textContent = opt ? opt.textContent.replace(/ · \$[\d.,]+$/, "") : s.name;
    pick.querySelector(".bkl-pick-meta").textContent = line;
    var img = pick.querySelector(".bkl-pick-swatch img"), src = swatchOf(state.svc);
    if (img.getAttribute("src") === src) return;
    if (!img.getAttribute("src") || reduceMotion) { img.src = src; return; }
    /* a new kind of treatment: the swatch fades across */
    pick.classList.add("is-swapping");
    setTimeout(function () {
      img.onload = img.onerror = function () { pick.classList.remove("is-swapping"); };
      img.src = src;
    }, 160);
  };

  var dayLabel = function (info) {
    var when = info.date.toLocaleDateString("en-US", LONG);
    if (info.state === "closed") return when + ", closed";
    if (info.state === "out") return when + ", not bookable yet";
    if (info.state === "full") return when + ", fully booked";
    if (info.locked) return when + ", members only for now";
    return when + ", " + info.count + (info.count === 1 ? " opening" : " openings") +
      (info.state === "few" ? " left" : "") + (info.extra ? ", an extra day" : "");
  };

  /* ── the month ── */
  var renderCal = function (focusKey) {
    var now = new Date();
    var firstMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    var endMonth = new Date(lastDay().getFullYear(), lastDay().getMonth(), 1);
    var todayKey = keyOf(now);
    var m = state.month;

    calEl.textContent = "";
    var cal = document.createElement("div");
    cal.className = "cal";
    var head = document.createElement("div");
    head.className = "cal-head";
    var nav = function (dir, label, on) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cal-nav";
      b.setAttribute("aria-label", label);
      b.innerHTML = dir < 0 ? "&#8249;" : "&#8250;";
      b.disabled = !on;
      b.addEventListener("click", function () { moveMonth(dir); });
      return b;
    };
    var title = document.createElement("p");
    title.className = "cal-title";
    title.id = "bkl-cal-title";
    title.setAttribute("aria-live", "polite");
    title.textContent = m.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    head.appendChild(nav(-1, "Previous month", m > firstMonth));
    head.appendChild(title);
    head.appendChild(nav(1, "Next month", m < endMonth));
    cal.appendChild(head);

    var grid = document.createElement("div");
    grid.className = "cal-grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-labelledby", "bkl-cal-title");
    WEEKDAYS.forEach(function (w) {
      var s = document.createElement("span");
      s.className = "cal-wd";
      s.setAttribute("aria-hidden", "true");
      s.textContent = w;
      grid.appendChild(s);
    });
    for (var g = 0; g < m.getDay(); g++) {
      var gap = document.createElement("span");
      gap.className = "cal-gap";
      grid.appendChild(gap);
    }
    var days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    var focusable = null;
    for (var n = 1; n <= days; n++) {
      var info = B.day(new Date(m.getFullYear(), m.getMonth(), n), state.svc, state.addons, state.client);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cal-day is-" + info.state + (info.extra && info.state !== "out" ? " is-extra" : "") +
        (info.key === todayKey ? " is-today" : "") + (info.key === state.day ? " is-selected" : "");
      b.dataset.key = info.key;
      b.disabled = !bookable(info);
      b.tabIndex = -1;
      b.setAttribute("aria-label", dayLabel(info));
      b.setAttribute("aria-pressed", String(info.key === state.day));
      var num = document.createElement("span");
      num.className = "cal-num";
      num.textContent = n;
      var note = document.createElement("span");
      note.className = "cal-note";
      note.setAttribute("aria-hidden", "true");
      if (info.extra && bookable(info)) note.textContent = "Extra";
      else if (info.state === "few") note.textContent = info.count + " left";
      else if (info.state === "full") note.textContent = "Full";
      b.appendChild(num);
      b.appendChild(note);
      if (info.key === state.day) focusable = b;
      b.addEventListener("click", function () { pickDay(this.dataset.key, true); });
      grid.appendChild(b);
    }
    (focusable || grid.querySelector(".cal-day:not(:disabled)") || { tabIndex: 0 }).tabIndex = 0;

    grid.addEventListener("keydown", function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      var from = e.target.closest && e.target.closest(".cal-day");
      if (!step || !from) return;
      e.preventDefault();
      var d = dateOf(from.dataset.key);
      for (var i = 0; i < 62; i++) {
        d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step);
        if (d < startOfDay(new Date()) || d > lastDay()) return;
        if (!bookable(B.day(d, state.svc, state.addons, state.client))) continue;
        var key = keyOf(d);
        if (d.getMonth() !== state.month.getMonth()) { moveMonth(d > state.month ? 1 : -1, key); return; }
        var t = grid.querySelector('.cal-day[data-key="' + key + '"]');
        if (t) { from.tabIndex = -1; t.tabIndex = 0; t.focus(); }
        return;
      }
    });
    cal.appendChild(grid);

    var legend = document.createElement("p");
    legend.className = "cal-legend";
    legend.innerHTML = '<span><i class="cal-dot"></i>Open</span><span><i class="cal-dot is-few"></i>A few left</span>';
    var closed = document.createElement("span");
    closed.textContent = B.closedLabel();
    legend.appendChild(closed);
    cal.appendChild(legend);
    calEl.appendChild(cal);

    if (focusKey) {
      var f = calEl.querySelector('.cal-day[data-key="' + focusKey + '"]:not(:disabled)');
      (f || calEl.querySelector('.cal-day[tabindex="0"]') || calEl.querySelector(".cal-nav")).focus();
    }
  };

  /* ── the chosen day's times: only the ones that can be booked ── */
  var renderTimes = function () {
    timesEl.textContent = "";
    if (!state.day) {
      whenEl.textContent = "No openings";
      var none = document.createElement("p");
      none.className = "booking-open-note";
      none.textContent = "Nothing open for this treatment in the next eight weeks. Ask me about an extra day.";
      timesEl.appendChild(none);
      paintGo();
      return;
    }
    whenEl.textContent = dateOf(state.day).toLocaleDateString("en-US", LONG);
    var free = B.times(state.day, state.svc, state.addons, state.client).filter(function (t) { return t.free; });
    if (state.slot !== null && !free.some(function (t) { return t.slot === state.slot; })) state.slot = null;
    free.forEach(function (t) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn" + (t.flash ? " flash" : "") + (t.slot === state.slot ? " selected" : "");
      btn.textContent = (t.flash ? "✦ " : "") + t.time;
      btn.setAttribute("aria-pressed", String(t.slot === state.slot));
      if (t.flash) btn.title = "Last-Minute Opening" + (t.offer ? ": " + t.offer : "");
      btn.addEventListener("click", function () {
        state.slot = state.slot === t.slot ? null : t.slot;
        renderTimes();
        var again = timesEl.querySelector('.slot-btn[aria-pressed="true"]');
        if (again) again.focus();
      });
      timesEl.appendChild(btn);
    });
    var note = document.createElement("p");
    note.className = "booking-open-note";
    note.textContent = free.length + (free.length === 1 ? " time" : " times") + " open" +
      (free.some(function (t) { return t.flash; }) ? " · ✦ marks a Last-Minute Opening" + (free.filter(function (t) { return t.flash; })[0].offer ? " (" + free.filter(function (t) { return t.flash; })[0].offer + ")" : "") : "");
    timesEl.appendChild(note);
    paintGo();
  };

  var paintGo = function () {
    var inner = goBtn;
    if (state.day && state.slot !== null) {
      var t = B.times(state.day, state.svc, state.addons, state.client).filter(function (x) { return x.slot === state.slot; })[0];
      goBtn.disabled = false;
      inner.textContent = "Book " + dateOf(state.day).toLocaleDateString("en-US", SHORT) + " at " + (t ? t.time : "");
    } else {
      goBtn.disabled = true;
      inner.textContent = state.day ? "Pick a time to continue" : "Pick a day to continue";
    }
  };

  var pickDay = function (key, keepFocus) {
    state.day = key;
    state.slot = null;
    paintMeta();   /* a January day shows the holiday price */
    renderCal(keepFocus ? key : null);
    renderTimes();
  };
  var moveMonth = function (dir, focusKey) {
    state.month = new Date(state.month.getFullYear(), state.month.getMonth() + dir, 1);
    renderCal(focusKey || "-");
  };

  /* everything again: on load, a new treatment, a new booking, new hours */
  var renderAll = function () {
    paintMeta();
    if (state.day && !bookable(B.day(dateOf(state.day), state.svc, state.addons, state.client))) state.day = null;
    if (!state.day) { state.day = firstOpen(); state.slot = null; }
    var sel = state.day ? dateOf(state.day) : new Date();
    if (!state.month) state.month = new Date(sel.getFullYear(), sel.getMonth(), 1);
    renderCal();
    renderTimes();
  };

  var newChips = root.querySelectorAll("[data-new]");
  var paintNew = function () {
    newChips.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-new") === state.svc)); });
  };
  var chooseService = function (id) {
    if (!B.service(id)) return;
    state.svc = id; base = null; state.addons = [];
    select.value = id;
    try { sessionStorage.setItem("lumevina_book_svc", state.svc); } catch (e) { /* storage blocked */ }
    state.month = null;
    paintNew();
    paintAddons();
    renderAll();
  };
  /* new or returning: a sensible first treatment, and who the visit is for (openings can be for one or the other) */
  var paintClient = function () { clientEls.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-client") === state.client)); }); };
  var setClient = function (who) {
    state.client = who;
    paintClient();
    if (who === "new") chooseService("new-client-consultation");
    else if (/^new-client/.test(state.svc)) chooseService("lumevina-custom-facial");
    renderAll();   /* the exact times a Last-Minute Opening adds are for one kind of client or the other */
  };
  clientEls.forEach(function (b) { b.addEventListener("click", function () { setClient(b.getAttribute("data-client")); }); });
  /* signed in, or booked here before: a returning client already */
  try { if ((window.LumevinaAccount && window.LumevinaAccount.current()) || B.hasBooked()) { state.client = "returning"; paintClient(); } } catch (e) { /* not ready */ }
  /* returning and not signed in: a nudge to sign in so the details fill themselves */
  var signin = root.querySelector(".bkl-signin"), ACC = window.LumevinaAccount;
  var paintSignin = function () { if (signin) signin.hidden = !(state.client === "returning" && ACC && !ACC.current()); };
  if (signin) signin.querySelector(".bkl-signin-go").addEventListener("click", function () { if (ACC && ACC.open) ACC.open(); });
  var setClient0 = setClient;
  setClient = function (who) { setClient0(who); paintSignin(); };
  /* the two doors at the top of the booking area: first visit, or straight to the calendar */
  document.querySelectorAll("[data-door]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (a.getAttribute("data-door") === "new") return;   /* the first visit opens the list of what a new client can book (js/first-visit.js) */
      e.preventDefault();
      setClient(a.getAttribute("data-door"));
      land();
    });
  });
  /* scroll to the booking block: the client type, the treatment, then the calendar (the page's own order has the shop's cards
     measured on the way, so js/anchor-land.js moves the last bit if the scroll stopped short or long) */
  var land = function () {
    wrap.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (window.LumevinaLand) window.LumevinaLand(wrap);
  };
  /* a booking begun elsewhere on the page (the first-visit list): who it's for and which treatment are already chosen, and the
     client lands on the calendar to pick a day and time */
  var start = function (who, id) {
    state.client = who; paintClient(); paintSignin();
    chooseService(id && B.service(id) ? id : who === "new" ? "new-client-consultation" : "lumevina-custom-facial");
    land();
  };
  window.LumevinaBookSection = { client: setClient, start: start, focus: land };
  /* the FAQ's "Book your first facial" and "Book your acne consultation" start a first visit with that treatment chosen */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-book-new], [data-book-acne]");
    if (!a) return;
    e.preventDefault();
    start("new", a.hasAttribute("data-book-acne") ? "new-client-consultation-acne" : "new-client-consultation");
  });
  select.addEventListener("change", function () { chooseService(select.value); });
  newChips.forEach(function (b) {
    b.addEventListener("click", function () { chooseService(b.getAttribute("data-new")); });
  });
  /* a link ending in #book-new (Instagram bio, stories) starts a first visit */
  if (location.hash === "#book-new") {
    chooseService("new-client-consultation");
    setTimeout(function () { root.scrollIntoView({ block: "start" }); }, 60);
  }

  goBtn.addEventListener("click", function () {
    if (!state.day || state.slot === null) return;
    B.open(state.svc, { dayKey: state.day, slot: state.slot, addons: state.addons, clientType: state.client || "" });
  });

  /* After-hours appointments she confirms herself: this section's "Request a Time" opens the short form (js/request-time.js)
     with the treatment picked here already chosen; it goes to Evelyn's Questions from there. The menu's own button and the
     FAQ's link open the same form in every mode. */
  var afterBtn = root.querySelector(".bkl-after-ask");
  if (afterBtn) afterBtn.addEventListener("click", function () {
    var R = window.LumevinaRequestTime;
    if (R) { R.open({ service: state.svc }); return; }
    var c = document.getElementById("contact");
    if (c) c.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  /* "Join the waitlist.": the booking sheet's waitlist, for the treatment and day chosen here (it asks to pick a day if none yet) */
  var waitGo = root.querySelector(".bkl-wait-go");
  if (waitGo) waitGo.addEventListener("click", function () {
    B.open(state.svc, { dayKey: state.day || undefined, addons: state.addons, clientType: state.client || "" });
    setTimeout(function () { var w = document.querySelector(".booking-modal .bk-wait"); if (w) w.click(); }, 120);
  });

  document.addEventListener("lumevina:booked", renderAll);
  document.addEventListener("lumevina:booking-changed", renderAll);
  if (H) H.onChange(function () { paintFaq(); renderAll(); });
  /* both calendars' taken times arrived from the server (js/booking.js) */
  document.addEventListener("lumevina:availability", function () { renderAll(); });

  paintNew();
  paintAddons();
  renderAll();
})();
