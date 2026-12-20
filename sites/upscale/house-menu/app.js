/* Site 01 · The House Menu. Reads ../shared/shop.js. */
(function () {
  "use strict";
  var S = window.SHOP, esc = S.esc;
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var preview = function (text) { return S.preview ? '<span class="pv">Preview · ' + esc(text) + "</span>" : ""; };
  // The service each one is most often mixed up with; the sentence comes from shop.js.
  var TWIN = { "haircut": "haircut-beard", "haircut-beard": "haircut", "full-service": "scissor", "scissor": "full-service", "kids": "haircut", "line-up": "haircut", "early-bird": "haircut" };

  /* ── Sign ── */
  $("[data-location]").innerHTML = S.location ? esc(S.location) : preview("location line not supplied");
  $("[data-year]").textContent = new Date().getFullYear();

  /* ── Menu: a printed price list that opens in place ── */
  var menu = $("[data-menu]");
  menu.innerHTML = S.categories.map(function (c) {
    var rows = S.inCat(c.id);
    if (!rows.length) return "";
    return '<section class="cat" aria-labelledby="cat-' + c.id + '">' +
      '<h3 class="cat-h" id="cat-' + c.id + '"><span>' + esc(c.label) + "</span></h3>" +
      (c.plain ? '<p class="cat-plain">' + esc(c.plain) + "</p>" : "") +
      '<ul class="rows">' + rows.map(function (s) {
        return '<li class="row" data-id="' + s.id + '">' +
          '<button class="row-btn" type="button" aria-expanded="false" aria-controls="more-' + s.id + '">' +
          '<span class="row-name">' + esc(s.name) + "</span>" +
          '<span class="row-lead" aria-hidden="true"></span>' +
          '<span class="row-price">' + S.price(s) + "</span>" +
          '<span class="row-time">' + S.time(s) + "</span></button>" +
          '<div class="row-more" id="more-' + s.id + '" hidden>' +
          '<ul class="row-inc">' + s.includes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
          (s.plain ? '<p class="row-plain">' + esc(s.plain) + "</p>" : "") +
          (TWIN[s.id] ? '<p class="row-vs"><b>vs ' + esc(S.label(S.service(TWIN[s.id]))) + ":</b> " + esc(S.difference(s.id, TWIN[s.id])) + "</p>" : "") +
          '<button class="btn btn-ox" type="button" data-book="' + s.id + '">Book ' + esc(S.label(s)) + " · " + S.price(s) + "</button>" +
          "</div></li>";
      }).join("") + "</ul></section>";
  }).join("");

  var dockBtn = $("[data-dock-btn]");
  var setDock = function (s) {
    dockBtn.setAttribute("data-book", s ? s.id : "");
    dockBtn.textContent = s ? "Book " + S.label(s) + " · " + S.price(s) : "Book a chair";
  };

  var openRow = function (li, scroll) {
    $$(".row.is-open", menu).forEach(function (o) {
      if (o === li) return;
      o.classList.remove("is-open"); $(".row-btn", o).setAttribute("aria-expanded", "false"); $(".row-more", o).hidden = true;
    });
    var on = li && !li.classList.contains("is-open");
    if (li) {
      li.classList.toggle("is-open", on);
      $(".row-btn", li).setAttribute("aria-expanded", String(on));
      $(".row-more", li).hidden = !on;
    }
    var s = on ? S.service(li.dataset.id) : null;
    setDock(s);
    // Remember the open row so returning from the booking page lands here.
    try { sessionStorage.setItem("hm.open", s ? s.id : ""); } catch (e) { /* private mode */ }
    if (on && scroll) {
      var r = li.getBoundingClientRect(), dock = innerHeight - 96;
      if (r.bottom > dock) scrollBy({ top: r.bottom - dock + 12, behavior: reduce ? "auto" : "smooth" });
    }
  };
  menu.addEventListener("click", function (e) {
    var b = e.target.closest(".row-btn"); if (!b) return;
    openRow(b.closest(".row"), true);
  });
  try { var was = sessionStorage.getItem("hm.open"); if (was && $('.row[data-id="' + was + '"]')) openRow($('.row[data-id="' + was + '"]'), false); } catch (e) { /* */ }

  /* ── The work: four finished cuts, picked for the neckline ── */
  $("[data-barbers]").innerHTML = S.barbers ? "" : preview("barber names and a portrait of the chair aren't supplied yet");
  // Photos aren't priced: the button names the nearest menu item and opens it.
  function closest(p) { var s = S.service(p.options[0]); return s ? '<button type="button" class="shot-ask" data-book="' + s.id + '">Closest service: ' + esc(S.label(s)) + " · " + S.price(s) + "</button>" : ""; }
  var picks = ["taper-lineup", "waves-taper", "mullet-burst", "low-taper"];
  $("[data-work]").innerHTML = picks.map(function (id) {
    var p = S.photo(id); if (!p) return "";
    return '<li class="shot"><figure><div class="shot-img"><img src="' + S.img(id, 480) + '" srcset="' + S.srcset(id) + '" sizes="(max-width: 860px) 46vw, 22vw" width="480" height="600" loading="lazy" decoding="async" alt="' + esc(p.look + ": " + p.finish) + '" style="object-position:' + (p.focus || "50% 50%") + '"></div>' +
      "<figcaption>" + esc(p.look) + closest(p) + "</figcaption></figure></li>";
  }).join("");
  // A photo that fails to load leaves its caption, not a broken icon.
  $$("img").forEach(function (im) { im.addEventListener("error", function () { im.closest("figure") && im.closest("figure").classList.add("no-img"); }); });

  /* ── Find the shop ── */
  var visit = [];
  var add = function (k, v) { visit.push("<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"); };
  add("Address", S.address ? esc(S.address.street) + "<br>" + esc(S.address.city) + (S.address.mapsUrl ? '<br><a class="link" href="' + esc(S.address.mapsUrl) + '" target="_blank" rel="noopener">Directions</a>' : "") : preview("address not supplied"));
  add("Hours", S.hours ? '<table class="hours">' + S.hours.map(function (h) { return "<tr><th scope=row>" + esc(h[0]) + "</th><td>" + esc(h[1]) + "</td></tr>"; }).join("") + "</table>" : preview("hours not supplied"));
  add("Phone", S.phone ? '<a class="link" href="tel:' + esc(S.phone.replace(/\D/g, "")) + '">' + esc(S.phone) + "</a>" : preview("phone not supplied"));
  add("Booking", "Online, through the shop's booking page." + (S.booking.url ? "" : " " + preview("booking link not connected")));
  if (S.walkIns) add("Walk-ins", esc(S.walkIns));
  if (S.parking) add("Parking", esc(S.parking));
  if (S.cancellation) add("Cancelling", esc(S.cancellation));
  if (S.instagram) add("Instagram", '<a class="link" href="https://instagram.com/' + esc(S.instagram) + '" rel="noopener">@' + esc(S.instagram) + "</a>");
  $("[data-visit]").innerHTML = visit.join("");

  /* ── Dock: only once the header Book button has scrolled away ── */
  var dock = $("[data-dock]"), topBook = $(".top-book");
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) { dock.classList.toggle("is-on", !es[0].isIntersecting); }).observe(topBook);
  } else dock.classList.add("is-on");
})();
