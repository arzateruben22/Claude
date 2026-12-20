/* UPSCALE Members Barber Suite. Everything factual comes from shop.js. */
(function () {
  "use strict";
  var S = window.SHOP, esc = S.esc;
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var preview = function (t) { return S.preview ? '<span class="pv">Preview · ' + esc(t) + "</span>" : ""; };
  var TAGS = { fade: "Fades", taper: "Tapers", waves: "Waves", "line-up": "Line ups", beard: "Beards", longer: "Longer hair" };
  var frameNo = function (i) { return (i < 9 ? "0" : "") + (i + 1); };

  $("[data-year]").textContent = new Date().getFullYear();

  /* What to book for a look. Built from the menu, never from the photo's
     price: every option links to a real service, and when two could work
     the one sentence that separates them comes from the menu text. */
  // Real services, each with price, time, includes and a Book button.
  var optList = function (ids, mainLabel) {
    var opts = ids.map(S.service).filter(Boolean);
    return '<ul class="opts">' + opts.map(function (s, i) {
      return '<li class="opt' + (i === 0 ? " opt-first" : "") + '">' +
        '<span class="opt-name">' + esc(s.name) + "</span>" +
        '<span class="opt-meta">' + S.price(s) + " · " + S.time(s) + "</span>" +
        '<span class="opt-inc">' + esc(s.includes.join(" · ")) + "</span>" +
        '<button type="button" class="opt-book' + (i === 0 ? " is-main" : "") + '" data-book="' + s.id + '">' + (i === 0 && mainLabel ? mainLabel : "Book " + esc(S.label(s))) + "</button></li>";
    }).join("") + "</ul>" +
      (opts.length > 1 ? '<p class="opt-diff">' + esc(S.difference(opts[0].id, opts[1].id)) + "</p>" : "");
  };
  var bookFor = function (p, headingTag) {
    var h = "<" + headingTag + ' class="opt-k">Book it as</' + headingTag + ">";
    var tile = p.shopTile && S.service(p.shopTile) ? '<p class="opt-src">The shop shows this photo with <b>' + esc(S.service(p.shopTile).name) + "</b> on its booking page.</p>" : "";
    var note = p.note ? '<p class="opt-note">' + esc(p.note) + "</p>" : "";
    var ask = '<p class="opt-src">Not sure? Show this photo to the barber at the start of your appointment.</p>';
    return h + optList(p.options, "Book this cut") + note + tile + ask;
  };

  /* ── Featured cut ── */
  var F = S.photos[0];
  $("[data-feature]").innerHTML =
    '<figure class="feat-img"><img src="' + S.img(F.id, 960) + '" srcset="' + S.srcset(F.id) + '" sizes="(max-width: 860px) 100vw, 46vw" width="960" height="1200" alt="' + esc(F.look + ": " + F.finish) + '" fetchpriority="high" style="object-position:' + F.focus + '">' +
    '<figcaption class="crop-no">Frame 01</figcaption></figure>' +
    '<div class="feat-copy">' +
    '<p class="kicker">From the chair</p>' +
    '<h1 class="feat-h" id="feat-h">' + esc(F.look) + "</h1>" +
    '<p class="ask"><span class="ask-k">Ask for this:</span> ' + esc(F.finish) + "</p>" +
    bookFor(F, "h2") +
    '<a class="all-svc" href="#services">All services and prices ↓</a>' +
    "</div>";

  /* ── Index: the contact sheet ── */
  var sheet = $("[data-sheet]");
  sheet.innerHTML = S.photos.map(function (p, i) {
    return '<li class="frame" data-tags="' + p.tags.join(" ") + '">' +
      '<button type="button" class="frame-btn" data-look-id="' + p.id + '" aria-label="' + esc(p.look) + ', see what to ask for">' +
      '<span class="frame-img"><span class="pane"><img src="' + S.img(p.id, 480) + '" srcset="' + S.srcset(p.id) + '" sizes="(max-width: 860px) 50vw, 25vw" width="480" height="600" loading="lazy" decoding="async" alt="' + esc(p.finish) + '" style="object-position:' + p.focus + '"></span></span>' +
      '<span class="frame-cap"><span class="frame-no">' + frameNo(i) + '</span><span class="frame-look">' + esc(p.look) + "</span></span></button></li>";
  }).join("");
  $$("img").forEach(function (im) { im.addEventListener("error", function () { (im.closest(".frame-img, .feat-img, .look-img") || im).classList.add("no-img"); }); });

  /* ── Window reveal ──
     Ported from the "Window grid" prompt in the 21st.dev library (effect only:
     the contact sheet keeps its own layout). Each photo opens like a window from
     the bottom corner facing the middle of its row: the pane, which clips, grows
     from 26% to full size while the photo inside is counter-scaled so it holds
     still and settles from 112% to 100%. The crop marks stay put. Plays once per
     visit, never under reduced motion, and only after the photo has loaded. */
  (function () {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var START = 0.26, DUR = 1100;
    var ease = function (t) { return 1 - Math.pow(1 - t, 3); }; // power3.out, as in the original
    var draw = function (pane, img, p) {
      var f = START + (1 - START) * p;
      pane.style.transform = "scale(" + f + ")";
      img.style.transform = "scale(" + (1.12 - 0.12 * p) / f + ")";
    };
    var play = function (pane, img) {
      var t0 = null;
      var step = function (now) {
        if (t0 === null) t0 = now;
        var p = Math.min(1, (now - t0) / DUR);
        draw(pane, img, ease(p));
        if (p < 1) requestAnimationFrame(step);
        else { pane.style.transform = img.style.transform = img.style.transition = ""; pane.classList.remove("is-shut"); }
      };
      requestAnimationFrame(step);
    };
    var io = new IntersectionObserver(function (entries) {
      var k = 0; // frames that come into view together open one after another, 80 ms apart
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        var pane = en.target, img = pane.firstElementChild, done = false;
        // Open toward the middle of the row: from the bottom right on the left half, bottom left on the right.
        var r = pane.getBoundingClientRect(), s = sheet.getBoundingClientRect();
        var origin = (r.left + r.width / 2 < s.left + s.width / 2) ? "100% 100%" : "0% 100%";
        pane.style.transformOrigin = img.style.transformOrigin = origin;
        var wait = 80 * k++;
        var go = function () { if (!done) { done = true; setTimeout(function () { play(pane, img); }, wait); } };
        if (img.complete && img.naturalWidth) go();
        else { img.addEventListener("load", go, { once: true }); img.addEventListener("error", go, { once: true }); setTimeout(go, 1500); }
      });
    }, { rootMargin: "0px 0px -15% 0px" });
    $$(".pane", sheet).forEach(function (pane) {
      var img = pane.firstElementChild;
      img.style.transition = "none";
      pane.classList.add("is-shut");
      draw(pane, img, 0);
      io.observe(pane);
    });
  })();

  // Filters come from the tags the portfolio actually has.
  var have = {};
  S.photos.forEach(function (p) { p.tags.forEach(function (t) { have[t] = (have[t] || 0) + 1; }); });
  var filters = $("[data-filters]");
  filters.innerHTML = '<button type="button" class="chip" aria-pressed="true" data-f="">All <span>' + S.photos.length + "</span></button>" +
    Object.keys(TAGS).filter(function (t) { return have[t]; }).map(function (t) {
      return '<button type="button" class="chip" aria-pressed="false" data-f="' + t + '">' + TAGS[t] + " <span>" + have[t] + "</span></button>";
    }).join("");
  var applyFilter = function (f) {
    $$(".chip", filters).forEach(function (c) { c.setAttribute("aria-pressed", String(c.dataset.f === f)); });
    var shown = 0;
    $$(".frame", sheet).forEach(function (li) { var on = !f || li.dataset.tags.split(" ").indexOf(f) > -1; li.hidden = !on; if (on) shown++; });
    $("[data-empty]").hidden = shown > 0;
    try { sessionStorage.setItem("ci.filter", f); } catch (e) { /* */ }
  };
  filters.addEventListener("click", function (e) { var c = e.target.closest(".chip"); if (c) applyFilter(c.dataset.f); });
  $("[data-filter-reset]").addEventListener("click", function () { applyFilter(""); });
  try { var keep = sessionStorage.getItem("ci.filter"); if (keep && have[keep]) applyFilter(keep); } catch (e) { /* */ }

  /* ── Look sheet: opens over the index, back button closes it ── */
  var dlg = $("[data-look]"), lastBtn = null;
  var renderLook = function (p) {
    var i = S.photos.indexOf(p);
    dlg.innerHTML = '<div class="look-in">' +
      '<form method="dialog" class="look-x"><button class="look-close">Close</button></form>' +
      '<figure class="look-img"><img src="' + S.img(p.id, 960) + '" srcset="' + S.srcset(p.id) + '" sizes="(max-width: 860px) 100vw, 44vw" width="960" height="1200" alt="' + esc(p.look + ": " + p.finish) + '"><figcaption class="crop-no">Frame ' + frameNo(i) + "</figcaption></figure>" +
      '<div class="look-copy"><h2 class="look-h" id="look-h">' + esc(p.look) + "</h2>" +
      '<p class="ask"><span class="ask-k">Ask for this:</span> ' + esc(p.finish) + "</p>" + bookFor(p, "h3") + "</div></div>";
  };
  var openLook = function (id, push) {
    var p = S.photo(id); if (!p) return;
    renderLook(p);
    if (!dlg.open) dlg.showModal();
    $(".look-close", dlg).focus();
    if (push) history.pushState({ look: id }, "", "#look-" + id);
  };
  var closeLook = function () { if (dlg.open) dlg.close(); };
  sheet.addEventListener("click", function (e) {
    var b = e.target.closest("[data-look-id]"); if (!b) return;
    lastBtn = b; openLook(b.dataset.lookId, true);
  });
  // Close by button/Esc: step the history back so Back doesn't reopen it.
  dlg.addEventListener("close", function () {
    if (history.state && history.state.look) history.back();
    if (lastBtn) lastBtn.focus({ preventScroll: true });
  });
  dlg.addEventListener("click", function (e) { if (e.target === dlg) closeLook(); });
  addEventListener("popstate", function () {
    var m = location.hash.match(/^#look-(.+)$/);
    if (m && S.photo(m[1])) openLook(m[1], false); else closeLook();
  });
  // Picking a service in the look sheet: hand over to booking without stacking two dialogs.
  dlg.addEventListener("click", function (e) {
    var b = e.target.closest("[data-book]"); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    var id = b.getAttribute("data-book");
    closeLook(); setTimeout(function () { S.openBooking(id); }, 0);
  }, true);
  var m0 = location.hash.match(/^#look-(.+)$/);
  if (m0 && S.photo(m0[1])) { history.replaceState(null, "", location.pathname); openLook(m0[1], true); }

  /* ── All services: compact, every price visible ── */
  $("[data-services]").innerHTML = S.categories.map(function (c) {
    var rows = S.inCat(c.id); if (!rows.length) return "";
    // A one-service category whose name repeats the service ("Line up") skips the heading.
    var same = rows.length === 1 && rows[0].name.toLowerCase() === c.label.toLowerCase();
    return '<div class="svc-group">' + (same ? "" : '<h3 class="svc-cat">' + esc(c.label) + "</h3>") + (c.plain ? '<p class="svc-plain">' + esc(c.plain) + "</p>" : "") +
      '<ul class="svc-list">' + rows.map(function (s) {
        return '<li class="svc"><span class="svc-name">' + esc(s.name) + '</span><span class="svc-inc">' + esc(s.includes.join(" · ")) + "</span>" +
          '<span class="svc-time">' + S.time(s) + '</span><span class="svc-price">' + S.price(s) + "</span>" +
          '<button type="button" class="svc-book" data-book="' + s.id + '" aria-label="Book ' + esc(s.name) + '">Book</button></li>';
      }).join("") + "</ul></div>";
  }).join("");

  /* ── Not sure which one? The menu's look-alikes, side by side ── */
  var CHOICES = [
    { id: "cut", label: "A haircut", ids: ["haircut", "full-service"],
      more: [["kids", "Booking for a kid or student?"], ["scissor", "Want it cut with scissors only?"]] },
    { id: "cutbeard", label: "Haircut and beard", ids: ["haircut-beard", "full-service"] },
    { id: "cleanup", label: "Just a cleanup", ids: ["line-up", "haircut"] },
    { id: "early", label: "Early or after hours", ids: ["early-bird", "haircut"] },
    { id: "units", label: "A hair unit system", ids: ["unit-consult"],
      more: [["unit-install", "Ready for the install?"], ["unit-reapply", "Already wearing one?"]] }
  ];
  var pickRows = $("[data-pick-rows]"), pickAns = $("[data-pick-ans]");
  pickRows.innerHTML = CHOICES.map(function (c, i) {
    var m = S.service(c.ids[0]);
    return '<button type="button" class="pick-row" aria-pressed="false" aria-controls="pick-ans" data-choice="' + c.id + '">' +
      '<span class="pick-no">' + frameNo(i) + '</span><span class="pick-l">' + esc(c.label) + '</span><span class="pick-s">' + esc(S.label(m)) + " · " + S.price(m) + "</span></button>";
  }).join("");
  var choose = function (id) {
    var c = CHOICES.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    $$(".pick-row", pickRows).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.choice === id)); });
    pickAns.innerHTML = '<p class="opt-k">' + (c.ids.length > 1 ? "Closest fit, and the one it's easy to confuse with" : "Start here") + "</p>" + optList(c.ids) +
      (c.more ? '<ul class="pick-more">' + c.more.map(function (m) { var s = S.service(m[0]); return "<li>" + esc(m[1]) + ' <button type="button" class="txt" data-book="' + s.id + '">' + esc(s.name) + " · " + S.price(s) + "</button></li>"; }).join("") + "</ul>" : "");
    try { sessionStorage.setItem("ci.pick", id); } catch (e) { /* private mode */ }
  };
  pickRows.addEventListener("click", function (e) { var b = e.target.closest("[data-choice]"); if (b) choose(b.dataset.choice); });
  try { var kp = sessionStorage.getItem("ci.pick"); if (kp) choose(kp); } catch (e) { /* private mode */ }

  if (S.instagram) $("[data-foot-ig]").innerHTML = '<a href="https://instagram.com/' + esc(S.instagram) + '" rel="noopener">Instagram</a>';

  /* ── Find us ── */
  var rows = [];
  var add = function (k, v) { rows.push("<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"); };
  add("Where", S.address ? esc(S.address.street + ", " + S.address.city) + (S.address.mapsUrl ? ' · <a href="' + esc(S.address.mapsUrl) + '" target="_blank" rel="noopener">Directions</a>' : "") : preview("address not supplied"));
  add("Hours", S.hours ? S.hours.map(function (h) { return esc(h[0]) + " " + esc(h[1]); }).join("<br>") : preview("hours not supplied"));
  add("Call", S.phone ? '<a href="tel:' + esc(S.phone.replace(/\D/g, "")) + '">' + esc(S.phone) + "</a>" : preview("phone not supplied"));
  add("Book", S.booking.url ? 'Online · <button type="button" class="txt" data-book="">Open booking</button>' : preview("booking link not connected"));
  if (S.instagram) add("Instagram", '<a href="https://instagram.com/' + esc(S.instagram) + '" rel="noopener">@' + esc(S.instagram) + "</a>");
  if (S.barbers) add("Barbers", S.barbers.map(function (b) { return esc(b.name); }).join(", "));
  $("[data-find]").innerHTML = rows.join("");
})();
