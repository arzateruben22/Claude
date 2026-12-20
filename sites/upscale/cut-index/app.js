/* Site 02 · The Cut Index. Reads ../shared/shop.js. */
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
  var bookFor = function (p, headingTag) {
    var opts = p.options.map(S.service).filter(Boolean);
    var h = '<' + headingTag + ' class="opt-k">' + (opts.length > 1 ? "Book it as" : "Book it as") + "</" + headingTag + ">";
    var list = '<ul class="opts">' + opts.map(function (s, i) {
      return '<li class="opt' + (i === 0 ? " opt-first" : "") + '">' +
        '<span class="opt-name">' + esc(s.name) + "</span>" +
        '<span class="opt-meta">' + S.price(s) + " · " + S.time(s) + "</span>" +
        '<span class="opt-inc">' + esc(s.includes.join(" · ")) + "</span>" +
        '<button type="button" class="opt-book' + (i === 0 ? " is-main" : "") + '" data-book="' + s.id + '">' + (i === 0 ? "Book this cut" : "Book " + esc(S.label(s))) + "</button></li>";
    }).join("") + "</ul>";
    var diff = opts.length > 1 ? '<p class="opt-diff">' + esc(S.difference(opts[0].id, opts[1].id)) + "</p>" : "";
    var tile = p.shopTile && S.service(p.shopTile) ? '<p class="opt-src">The shop shows this photo with <b>' + esc(S.service(p.shopTile).name) + "</b> on its booking page.</p>" : "";
    var note = p.note ? '<p class="opt-note">' + esc(p.note) + "</p>" : "";
    var ask = '<p class="opt-src">Not sure? Show this photo to the barber at the start of your appointment.</p>';
    return h + list + diff + note + tile + ask;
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
      '<span class="frame-img"><img src="' + S.img(p.id, 480) + '" srcset="' + S.srcset(p.id) + '" sizes="(max-width: 860px) 50vw, 25vw" width="480" height="600" loading="lazy" decoding="async" alt="' + esc(p.finish) + '" style="object-position:' + p.focus + '"></span>' +
      '<span class="frame-cap"><span class="frame-no">' + frameNo(i) + '</span><span class="frame-look">' + esc(p.look) + "</span></span></button></li>";
  }).join("");
  $$("img").forEach(function (im) { im.addEventListener("error", function () { (im.closest(".frame-img, .feat-img, .look-img") || im).classList.add("no-img"); }); });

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
    return '<div class="svc-group"><h3 class="svc-cat">' + esc(c.label) + "</h3>" + (c.plain ? '<p class="svc-plain">' + esc(c.plain) + "</p>" : "") +
      '<ul class="svc-list">' + rows.map(function (s) {
        return '<li class="svc"><span class="svc-name">' + esc(s.name) + '</span><span class="svc-inc">' + esc(s.includes.join(" · ")) + "</span>" +
          '<span class="svc-time">' + S.time(s) + '</span><span class="svc-price">' + S.price(s) + "</span>" +
          '<button type="button" class="svc-book" data-book="' + s.id + '" aria-label="Book ' + esc(s.name) + '">Book</button></li>';
      }).join("") + "</ul></div>";
  }).join("");

  /* ── Find us ── */
  var rows = [];
  var add = function (k, v) { rows.push("<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"); };
  add("Where", S.address ? esc(S.address.street + ", " + S.address.city) + (S.address.mapsUrl ? ' · <a href="' + esc(S.address.mapsUrl) + '" target="_blank" rel="noopener">Directions</a>' : "") : preview("address not supplied"));
  add("Hours", S.hours ? S.hours.map(function (h) { return esc(h[0]) + " " + esc(h[1]); }).join("<br>") : preview("hours not supplied"));
  add("Call", S.phone ? '<a href="tel:' + esc(S.phone.replace(/\D/g, "")) + '">' + esc(S.phone) + "</a>" : preview("phone not supplied"));
  add("Book", "Online · " + (S.booking.url ? '<button type="button" class="txt" data-book="">Open booking</button>' : preview("booking link not connected")));
  if (S.instagram) add("Instagram", '<a href="https://instagram.com/' + esc(S.instagram) + '" rel="noopener">@' + esc(S.instagram) + "</a>");
  if (S.barbers) add("Barbers", S.barbers.map(function (b) { return esc(b.name); }).join(", "));
  $("[data-find]").innerHTML = rows.join("");
})();
