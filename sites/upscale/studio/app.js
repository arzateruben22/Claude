/* Site 03 · The Studio Consultation. Reads ../shared/shop.js. */
(function () {
  "use strict";
  var S = window.SHOP, esc = S.esc;
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var preview = function (t) { return S.preview ? '<span class="pv">Preview · ' + esc(t) + "</span>" : ""; };
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("[data-year]").textContent = new Date().getFullYear();

  /* The choices, in a barber's words. Each one points at real services:
     main = the closest fit, alt = the one people mix it up with,
     more = other honest options, said once. */
  var CHOICES = [
    { id: "cut", label: "A haircut", main: "haircut", alt: "full-service",
      say: "Any haircut of choice, no enhancements: that's the Haircut.",
      more: [["kids", "Booking for a kid or student?"], ["scissor", "Want it cut with scissors only?"]] },
    { id: "cutbeard", label: "Haircut and beard", main: "haircut-beard", alt: "full-service",
      say: "Any haircut of choice with the beard lined up: that's Haircut/Beard." },
    { id: "cleanup", label: "Just a cleanup", main: "line-up", alt: "haircut",
      say: "Keeping the length? A Line Up tidies the hairline and the nape." },
    { id: "units", label: "A hair unit system", main: "unit-consult",
      say: "New to hair units? Start with the free 20-minute consultation.",
      more: [["unit-install", "Ready for the install?"], ["unit-reapply", "Already wearing one?"]] },
    { id: "early", label: "Early Bird", hidden: true, main: "early-bird", alt: "haircut",
      say: "The Early Bird is a 6 AM Saturday cut, or a before/after-hours or Sunday appointment." }
  ];
  var choice = function (id) { return CHOICES.filter(function (c) { return c.id === id; })[0]; };

  var box = $("[data-choices]");
  box.innerHTML = CHOICES.filter(function (c) { return !c.hidden; }).map(function (c, i) {
    var m = S.service(c.main);
    return '<button type="button" class="choice" aria-pressed="false" data-pick="' + c.id + '">' +
      '<span class="ch-no" aria-hidden="true">' + ("0" + (i + 1)) + "</span>" +
      '<span class="ch-l">' + esc(c.label) + '<span class="ch-s">' + esc(S.label(m)) + " · " + S.price(m) + " · " + S.time(m) + "</span></span>" +
      '<span class="ch-r" aria-hidden="true"></span></button>';
  }).join("");

  var card = function (s, main) {
    return '<article class="svc-card' + (main ? " is-main" : "") + '">' +
      '<p class="sc-k">' + (main ? "Closest fit" : "Or") + "</p>" +
      '<h3 class="sc-name">' + esc(s.name) + "</h3>" +
      '<p class="sc-meta"><span>' + S.price(s) + "</span><span>" + S.time(s) + "</span></p>" +
      '<ul class="sc-inc">' + s.includes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      '<button type="button" class="btn ' + (main ? "btn-dark" : "btn-line") + '" data-book="' + s.id + '">Book ' + esc(S.label(s)) + "</button></article>";
  };

  var dockBtn = $("[data-dock-btn]");
  var pick = function (id, scroll) {
    var c = choice(id); if (!c) return;
    $$(".choice", box).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.pick === id)); });
    var main = S.service(c.main), alt = c.alt ? S.service(c.alt) : null;
    var html = '<p class="say">' + esc(c.say) + "</p>" +
      '<div class="cards' + (alt ? " two" : "") + '">' + card(main, true) + (alt ? card(alt, false) : "") + "</div>";
    if (alt) html += '<p class="diff"><span class="diff-k">The difference:</span> ' + esc(S.difference(main.id, alt.id)) + "</p>";
    if (c.more) html += '<ul class="more">' + c.more.map(function (m) {
      var s = S.service(m[0]);
      return "<li>" + esc(m[1]) + ' <button type="button" class="txt" data-book="' + s.id + '">' + esc(s.name) + " · " + S.price(s) + " · " + S.time(s) + "</button></li>";
    }).join("") + "</ul>";
    var a = $("[data-answer]"); a.innerHTML = html; a.classList.remove("is-new"); void a.offsetWidth; a.classList.add("is-new");
    dockBtn.setAttribute("data-book", main.id);
    dockBtn.textContent = "Book " + S.label(main) + " · " + S.price(main);
    try { sessionStorage.setItem("st.pick", id); } catch (e) { /* */ }
    if (scroll && innerWidth < 900) {
      var r = a.getBoundingClientRect();
      if (r.top > innerHeight * .55) scrollBy({ top: r.top - 120, behavior: reduce ? "auto" : "smooth" });
    }
  };
  document.addEventListener("click", function (e) { var b = e.target.closest("[data-pick]"); if (b) pick(b.dataset.pick, true); });
  try { var keep = sessionStorage.getItem("st.pick"); if (keep && choice(keep)) pick(keep, false); } catch (e) { /* */ }

  /* ── All services: one table, every price visible ── */
  $("[data-services]").innerHTML = S.categories.map(function (c) {
    var rows = S.inCat(c.id); if (!rows.length) return "";
    return '<div class="grp"><h3 class="grp-h">' + esc(c.label) + "</h3>" + (c.plain ? '<p class="grp-plain">' + esc(c.plain) + "</p>" : "") +
      '<table class="tbl"><colgroup><col class="c-name"><col class="c-inc"><col class="c-time"><col class="c-price"><col class="c-book"></colgroup><thead><tr><th scope="col">Service</th><th scope="col">What\'s in it</th><th scope="col" class="num">Time</th><th scope="col" class="num">Price</th><th scope="col"><span class="sr">Book</span></th></tr></thead><tbody>' +
      rows.map(function (s) {
        return '<tr><th scope="row">' + esc(s.name) + "</th><td>" + esc(s.includes.join(" · ")) + '</td><td class="num">' + S.time(s) + '</td><td class="num">' + S.price(s) + '</td><td><button type="button" class="btn btn-line btn-s" data-book="' + s.id + '" aria-label="Book ' + esc(s.name) + '">Book</button></td></tr>';
      }).join("") + "</tbody></table></div>";
  }).join("");

  /* ── Finishes: real cuts, in colour ── */
  $("[data-finishes]").innerHTML = ["mullet-burst", "low-taper", "waves-taper", "drop-fade"].map(function (id) {
    var p = S.photo(id), s = S.service(p.options[0]);
    return '<li class="fin"><figure><img src="' + S.img(id, 480) + '" srcset="' + S.srcset(id) + '" sizes="(max-width: 900px) 46vw, 23vw" width="480" height="600" loading="lazy" decoding="async" alt="' + esc(p.finish) + '" style="object-position:' + p.focus + '">' +
      "<figcaption><b>" + esc(p.look) + "</b>" + esc(p.finish) + (function (s) { return s ? '<button type="button" class="txt fin-ask" data-book="' + s.id + '">Closest service: ' + esc(S.label(s)) + " · " + S.price(s) + "</button>" : ""; })(S.service(p.options[0])) + "</figcaption></figure></li>";
  }).join("");
  $$("img").forEach(function (im) { im.addEventListener("error", function () { im.closest("figure") && im.closest("figure").classList.add("no-img"); }); });

  /* ── First visit: only what the menu tells us ── */
  var cut = S.service("haircut"), full = S.service("full-service"), cons = S.service("unit-consult");
  $("[data-steps]").innerHTML = [
    ["Pick the closest service.", "If you're between two, choose the shorter one and say so when you sit down. Most haircuts are booked for " + S.time(cut) + "; " + full.name + " is booked for " + S.time(full) + "."],
    ["Bring a photo if you have a look in mind.", "Showing the barber a picture is the quickest way to agree on length, fade height and the line up."],
    ["Hair units start with a conversation.", "The " + cons.name.replace(/^Free /, "") + " is free and takes " + S.time(cons) + "."],
    ["Know how you'll pay and when to arrive.", S.cancellation ? esc(S.cancellation) : preview("arrival time, payment and cancellation terms not supplied"), true]
  ].map(function (s) { return "<li><h3>" + esc(s[0]) + "</h3><p>" + (s[2] ? s[1] : esc(s[1])) + "</p></li>"; }).join("");

  /* ── Getting here ── */
  var rows = [];
  var add = function (k, v) { rows.push("<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"); };
  add("Address", S.address ? esc(S.address.street) + "<br>" + esc(S.address.city) + (S.address.mapsUrl ? '<br><a href="' + esc(S.address.mapsUrl) + '" target="_blank" rel="noopener">Get directions</a>' : "") : preview("address not supplied"));
  add("Hours", S.hours ? S.hours.map(function (h) { return esc(h[0]) + ": " + esc(h[1]); }).join("<br>") : preview("hours not supplied"));
  add("Parking", S.parking ? esc(S.parking) : preview("parking not supplied"));
  add("Walk-ins", S.walkIns ? esc(S.walkIns) : preview("walk-in policy not supplied"));
  add("Questions", S.phone ? '<a href="tel:' + esc(S.phone.replace(/\D/g, "")) + '">Call ' + esc(S.phone) + "</a>" : preview("phone not supplied"));
  if (S.instagram) add("Instagram", '<a href="https://instagram.com/' + esc(S.instagram) + '" rel="noopener">@' + esc(S.instagram) + "</a>");
  $("[data-arrive]").innerHTML = rows.join("");

  /* ── Dock: appears once the header's Book button is out of view ── */
  var dock = $("[data-dock]");
  if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { dock.classList.toggle("is-on", !es[0].isIntersecting); }).observe($(".bar-book"));
  else dock.classList.add("is-on");
})();
