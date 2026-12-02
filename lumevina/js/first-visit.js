/* Lumevina — Book your first visit
 *
 * The "Book your first visit" button (and the menu's "New here? Start here") opens the services a new client can actually
 * book, each with its price, time and deposit, so nobody has to guess where to start: New Clients Start Here (the facial,
 * with or without dermaplaning), the Acne Program's New Client Consultation + Treatment, and the In-Person Consultation
 * (js/services.js: `first`). A line books it: the booking window on this website, or Evelyn's GlossGenius page while booking
 * runs there. While booking runs on GlossGenius, "Book your next visit" goes straight to it too: one tap to rebook.
 * The frame is the service sheet's (css/styles.css .svc-*); the lines are its own (.fv-*).
 */
(function () {
  "use strict";

  var S = window.LUMEVINA_SERVICES;
  if (!S) return;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var B = function () { return window.LumevinaBooking || null; };
  var money = function (n) { return "$" + Number(n).toLocaleString("en-US"); };

  /* the services a new client can book, in their order */
  var firstServices = function () {
    var out = [];
    S.menu.forEach(function (g) {
      (g.subs || [{ items: g.items }]).forEach(function (sg) { sg.items.forEach(function (s) { if (s.first) out.push(s); }); });
    });
    return out.sort(function (a, b) { return a.first - b.first; });
  };
  /* a bookable line: its menu line, then time and deposit, then its price */
  var facts = function (o) { return [o.min ? o.min + " min" : "", o.deposit ? (o.price > 0 && o.deposit >= o.price ? "paid in full" : money(o.deposit) + " deposit") : ""].filter(Boolean).join(" · "); };
  var priceOf = function (o) { return (o.from ? "from " : "") + money(o.price); };

  /* ── the sheet ── */
  var overlay = document.createElement("div");
  overlay.className = "svc-overlay";
  overlay.hidden = true;
  var sheet = document.createElement("div");
  sheet.className = "svc-sheet fv-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "fv-title");
  sheet.tabIndex = -1;
  sheet.hidden = true;
  sheet.innerHTML =
    '<button class="svc-x" type="button" aria-label="Close">×</button>' +
    '<div class="svc-scroll">' +
      '<p class="svc-k">New clients</p>' +
      '<h3 class="svc-title" id="fv-title">Book your first visit</h3>' +
      '<p class="svc-meta">Pick the one that fits. Each shows its price, time and any deposit due when you book.</p>' +
      '<p class="fv-gg" hidden>Booking opens on GlossGenius. Choose the service with the same name.</p>' +
      '<ul class="fv-list" role="list"></ul>' +
    "</div>" +
    '<div class="svc-foot"><button class="svc-keep fv-close" type="button">Close</button></div>';
  document.body.appendChild(overlay);
  document.body.appendChild(sheet);
  var $ = function (sel) { return sheet.querySelector(sel); };

  var line = function (label, o, id) {
    var li = document.createElement("li");
    li.className = "fv-line";
    var t = document.createElement("span");
    t.className = "fv-line-t";
    var strong = document.createElement("strong"); strong.textContent = label;
    var small = document.createElement("small"); small.textContent = facts(o);
    t.appendChild(strong); t.appendChild(small);
    var p = document.createElement("span");
    p.className = "fv-line-p"; p.textContent = priceOf(o);
    var go = document.createElement("button");
    go.type = "button"; go.className = "btn btn-solid svc-book fv-book"; go.textContent = "Book";
    go.setAttribute("aria-label", "Book " + label);
    go.addEventListener("click", function () {
      close(true);
      var b = B(), bs = window.LumevinaBookSection;
      /* on the website: the calendar on the page, with New client and this treatment already chosen; on GlossGenius: her page */
      if (b && !b.external && bs && bs.start) bs.start("new", id);
      else if (b) b.open(id);
    });
    li.appendChild(t); li.appendChild(p); li.appendChild(go);
    return li;
  };

  var paint = function () {
    var list = $(".fv-list");
    list.textContent = "";
    firstServices().forEach(function (s) {
      var li = document.createElement("li");
      li.className = "fv-item";
      var h = document.createElement("h4"); h.className = "fv-name"; h.textContent = s.firstName || s.name;
      li.appendChild(h);
      /* the service's own name, when its lines are called something else (New Clients Start Here: the one to look for on GlossGenius) */
      if (s.options && s.firstName && s.firstName !== s.name) { var sv = document.createElement("p"); sv.className = "fv-svc"; sv.textContent = s.name; li.appendChild(sv); }
      if (s.firstNote) { var n = document.createElement("p"); n.className = "fv-note"; n.textContent = s.firstNote; li.appendChild(n); }
      if (s.priceWhy && s.options) { var w = document.createElement("p"); w.className = "fv-why"; w.textContent = s.priceWhy; li.appendChild(w); }
      var lines = document.createElement("ul");
      lines.className = "fv-lines"; lines.setAttribute("role", "list");
      if (s.options) s.options.forEach(function (o) { lines.appendChild(line(o.line || o.short || o.name, o, o.id)); });
      else lines.appendChild(line(s.name, s, s.id));
      li.appendChild(lines);
      list.appendChild(li);
    });
    var b = B();
    $(".fv-gg").hidden = !(b && b.external);
  };

  var lastFocus = null;
  var open = function (from) {
    lastFocus = from || document.activeElement;
    paint();
    /* the phone's menu, if that is where it was tapped, steps aside */
    var scrim = document.querySelector(".mm-scrim");
    if (scrim && !scrim.hidden) scrim.click();
    overlay.hidden = false;
    sheet.hidden = false;
    $(".svc-scroll").scrollTop = 0;
    document.documentElement.classList.add("svc-open");
    requestAnimationFrame(function () { sheet.classList.add("show"); overlay.classList.add("show"); });
    sheet.focus({ preventScroll: true });
  };
  var close = function (moving) {
    if (sheet.hidden) return;
    sheet.classList.remove("show");
    overlay.classList.remove("show");
    document.documentElement.classList.remove("svc-open");
    setTimeout(function () { sheet.hidden = true; overlay.hidden = true; }, calm ? 0 : 280);
    if (!moving && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  $(".svc-x").addEventListener("click", function () { close(); });
  $(".fv-close").addEventListener("click", function () { close(); });
  overlay.addEventListener("click", function () { close(); });
  document.addEventListener("keydown", function (e) {
    if (sheet.hidden) return;
    if (e.key === "Escape") { close(); return; }
    if (e.key === "Tab") {                              /* keep focus inside the sheet */
      var f = sheet.querySelectorAll("button, a[href]");
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* the two doors: the first visit opens this list; the next visit goes straight to GlossGenius while booking runs there
     (when booking runs on this website, js/book-section.js takes the next visit to the calendar) */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-door]");
    if (!a) return;
    var which = a.getAttribute("data-door");
    if (which === "new") { e.preventDefault(); open(a); return; }
    var b = B();
    if (which === "returning" && b && b.external) { e.preventDefault(); b.open(); }
  });

  window.LumevinaFirstVisit = { open: open, close: close };
})();
