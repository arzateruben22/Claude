/* Lumevina — a service, in full
 *
 * Tapping a service (a featured card, or a line in Services & Pricing)
 * opens its details: Evelyn's full description from her GlossGenius page,
 * the time, any deposit, its options, and the same Book control the page
 * shows for it. On phones it rises from the bottom as a sheet, clear of the
 * top corners where an app's own buttons sit; on wider screens it's a
 * centered card. Data: js/services.js; the cards and lines carry
 * data-service (scripts/build-services.mjs).
 */
(function () {
  "use strict";

  var S = window.LUMEVINA_SERVICES;
  if (!S) return;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* a bookable service, an option of one, or a service with options */
  var find = function (id) {
    var hit = null;
    S.menu.forEach(function (g) {
      (g.subs || [{ items: g.items }]).forEach(function (sg) {
        sg.items.forEach(function (s) {
          if (s.id === id) hit = s;
          (s.options || []).forEach(function (o) { if (o.id === id) hit = s; });
        });
      });
    });
    return hit;
  };
  var money = function (n) { return "$" + Number(n).toLocaleString("en-US"); };
  var mins = function (m) { return m ? (m >= 60 ? Math.floor(m / 60) + " hr" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min") : ""; };

  /* the Book control already on the page for a service: a link to her
     GlossGenius page, or a button that opens the calendar (js/booking.js) */
  var pageControl = function (id) {
    return document.querySelector('.wax-row[data-service="' + id + '"] .wax-book, .wax-row[data-service="' + id + '"] .wax-ask, ' +
      '.wax-row[data-service="' + id + '"] .add-to-cart, .product-card[data-service="' + id + '"] .book-btn, .product-card[data-service="' + id + '"] .add-to-cart');
  };
  var bookFor = function (id, label, solid) {
    var orig = pageControl(id), el;
    if (orig && orig.tagName === "A") {
      el = document.createElement("a");
      el.href = orig.href; el.target = "_blank"; el.rel = "noopener";
    } else {
      el = document.createElement("button");
      el.type = "button";
      el.addEventListener("click", function () { close(true); if (orig) orig.click(); });
    }
    el.className = "btn " + (solid ? "btn-solid" : "btn-ghost") + " svc-book";
    el.textContent = orig && orig.classList.contains("wax-request") ? (orig.textContent.trim() || "Request a Time")
      : orig && orig.classList.contains("wax-ask") ? "Message me" : label;
    if (el.tagName === "A") el.addEventListener("click", function () { close(true); });
    return el;
  };

  /* a paragraph as text, with the first mention of each phrase in a service's `links` made a link that books that
     service (a click on it is handled at the bottom of this file) */
  var fill = function (p, text, links) {
    var at = 0;
    (links || []).forEach(function (l) {
      var i = text.indexOf(l.text, at);
      if (i === -1) return;
      if (i > at) p.appendChild(document.createTextNode(text.slice(at, i)));
      var a = document.createElement("a");
      a.className = "inline-link"; a.href = "#book"; a.setAttribute("data-book-service", l.book); a.textContent = l.text;
      p.appendChild(a);
      at = i + l.text.length;
    });
    if (at < text.length) p.appendChild(document.createTextNode(text.slice(at)));
  };

  /* ── the sheet ── */
  var overlay = document.createElement("div");
  overlay.className = "svc-overlay";
  overlay.hidden = true;
  var sheet = document.createElement("div");
  sheet.className = "svc-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "svc-title");
  sheet.tabIndex = -1;
  sheet.hidden = true;
  sheet.innerHTML =
    '<button class="svc-x" type="button" aria-label="Close">×</button>' +
    '<div class="svc-scroll">' +
      '<div class="svc-photo" hidden><img alt="" decoding="async"></div>' +
      '<p class="svc-k"></p>' +
      '<h3 class="svc-title" id="svc-title"></h3>' +
      '<p class="svc-meta"></p>' +
      '<p class="svc-later" data-pay-later hidden><span class="bnpl" aria-label="Afterpay, Klarna or Affirm"><span class="bnpl-m bnpl-afterpay">afterpay</span><span class="bnpl-m bnpl-klarna">Klarna.</span><span class="bnpl-m bnpl-affirm">affirm</span></span><br>Pay over time where your total qualifies.</p>' +
      '<div class="svc-about"></div>' +
      '<ul class="svc-options" role="list" hidden></ul>' +
    "</div>" +
    '<div class="svc-foot"></div>';
  document.body.appendChild(overlay);
  document.body.appendChild(sheet);
  var $ = function (sel) { return sheet.querySelector(sel); };

  var lastFocus = null, openId = null;
  /* what the sheet says: the service, or the option picked in it. Each option
     has its own name, price and time, and some add a line of their own (what
     dermaplaning adds, in Evelyn's words). Tapping an option picks it. */
  var paint = function (s, pick) {
    var opts = s.options || null;
    var o = opts ? (opts.filter(function (x) { return x.id === pick; })[0] || opts[0]) : null;
    var it = o || s;
    var lone = !!opts && opts.length === 1;   /* a heading with one bookable line (the Glow Premium Facial): shown as one service */
    $(".svc-k").textContent = [s.sectorName, s.sub].filter(Boolean).join(" · ") + (s.note ? " · " + s.note : "");
    $(".svc-title").textContent = it.name;
    var meta = [it.price > 0 ? (it.from ? "from " : "") + money(it.price) : opts ? "Already paid" : "", mins(it.min)];
    /* the deposit of the option picked (Dec 8 2026): the "already paid" package session has none, but showed its
       heading's "$100 deposit when you book" */
    var dep = it.deposit != null ? it.deposit : s.deposit;
    if (dep) meta.push(it.price > 0 && dep >= it.price ? "paid in full when you book" : money(dep) + " deposit when you book");
    else if (!s.ask && !s.addon && it.price > 0) meta.push("Nothing due until your visit");
    if (s.ask) meta.push("Message me first");
    if (s.addon) meta.push("Added to another service");
    $(".svc-meta").textContent = s.meta || meta.filter(Boolean).join(" · ");
    $(".svc-later").hidden = !(it.price >= 50) || !!s.ask || !!s.addon;
    var about = $(".svc-about");
    about.textContent = "";
    /* the option picked shows its own description when it has one (Dec 8 2026); otherwise its heading's, with the
       option's extra line (what dermaplaning adds) */
    var own = !!(o && o.ownAbout), extra = o && o.extra && !own ? o.extra : "";
    String((o && o.about) || s.about || s.desc || "").split(/\n+/).concat(extra ? [extra] : []).filter(Boolean).forEach(function (para, i, all) {
      var p = document.createElement("p");
      fill(p, para, s.links);
      if (extra && i === all.length - 1) p.className = "svc-extra";
      about.appendChild(p);
    });
    if (s.priceWhy) { var why = document.createElement("p"); why.className = "svc-extra svc-why"; why.textContent = s.priceWhy; about.appendChild(why); }
    var list = $(".svc-options"), foot = $(".svc-foot");
    list.textContent = ""; foot.textContent = "";
    list.hidden = !opts || lone;
    if (opts && !lone) {
      opts.forEach(function (x) {
        var on = x === o;
        var li = document.createElement("li");
        li.className = "svc-option" + (on ? " is-picked" : "");
        var t = document.createElement("button");
        t.type = "button";
        t.className = "svc-option-t";
        t.setAttribute("aria-pressed", String(on));
        t.innerHTML = "<strong></strong><small></small>";
        t.querySelector("strong").textContent = x.name;   /* the same name as on the menu and the booking page */
        t.querySelector("small").textContent = [x.price > 0 ? (x.from ? "from " : "") + money(x.price) : "Already paid", mins(x.min)].filter(Boolean).join(" · ");
        li.appendChild(t);
        li.appendChild(bookFor(x.id, "Book", on));
        /* a tap anywhere on the option but its Book button picks it */
        li.addEventListener("click", function (e) {
          if (on || (e.target.closest && e.target.closest(".svc-book, a, .add-to-cart, .wax-book, .wax-ask"))) return;
          paint(s, x.id);
          var picked = list.querySelector(".is-picked .svc-option-t");
          if (picked) picked.focus({ preventScroll: true });
          if (!calm && about.animate) about.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
        });
        list.appendChild(li);
      });
    } else {
      foot.appendChild(bookFor(it.id, "Book " + it.name, true));
    }
    var keep = document.createElement("button");
    keep.type = "button";
    keep.className = "svc-keep";
    keep.textContent = "Keep looking";
    keep.addEventListener("click", function () { close(); });
    foot.appendChild(keep);
  };

  var open = function (id, from) {
    var s = find(id);
    if (!s) return;
    openId = id;
    lastFocus = from || document.activeElement;
    /* its photo (js/services.js → photo), or the one on its featured card */
    var photo = null;   /* no service photos (Nov 23): the details are words only, like the cards */
    $(".svc-photo").hidden = !photo;
    if (photo) $(".svc-photo img").src = photo;
    paint(s, id);

    overlay.hidden = false;
    sheet.hidden = false;
    $(".svc-scroll").scrollTop = 0;
    document.documentElement.classList.add("svc-open");
    requestAnimationFrame(function () { sheet.classList.add("show"); overlay.classList.add("show"); });
    sheet.focus({ preventScroll: true });   /* Tab then moves through the sheet; Escape closes it */
  };
  var close = function (moving) {
    if (sheet.hidden) return;
    openId = null;
    sheet.classList.remove("show");
    overlay.classList.remove("show");
    document.documentElement.classList.remove("svc-open");
    /* not if another service opened in the meantime (its sheet would vanish) */
    setTimeout(function () { if (openId !== null) return; sheet.hidden = true; overlay.hidden = true; }, calm ? 0 : 280);
    if (!moving && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  $(".svc-x").addEventListener("click", function () { close(); });
  overlay.addEventListener("click", function () { close(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !sheet.hidden) close();
    if (e.key === "Tab" && !sheet.hidden) {            /* keep focus inside the sheet */
      var f = sheet.querySelectorAll("button, a[href]");
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* a link a description carries ("Acne Program" in New Clients Start Here): book that service */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-book-service]");
    if (!a) return;
    e.preventDefault();
    if (!sheet.hidden) close(true);
    if (window.LumevinaBooking) window.LumevinaBooking.open(a.getAttribute("data-book-service"));
  });

  /* what opens it: a featured card (anywhere but its own controls), or a menu line's name */
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t.closest || t.closest(".svc-sheet")) return;
    var opener = t.closest(".svc-open");
    if (!opener) {
      if (t.closest("a, button, input, select, textarea")) return;
      opener = t.closest(".product-card[data-service], .wax-row[data-service] .wax-item");
    }
    var row = opener && opener.closest("[data-service]");
    if (!row) return;
    e.preventDefault();
    open(row.getAttribute("data-service"), opener);
  });
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("wax-item")) {
      e.preventDefault();
      open(e.target.closest("[data-service]").getAttribute("data-service"), e.target);
    }
  });

  window.LumevinaServiceSheet = { open: open, close: close };
})();
