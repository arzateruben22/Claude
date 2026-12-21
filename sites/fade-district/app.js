(function () {
  var F = window.FD;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  // Demo labels only while demo is on
  if (!F.demo) { $$("[data-demo-bar],[data-demo-foot]").forEach(function (e) { e.hidden = true; }); document.title = F.name + " — barbershop"; }
  $("[data-line]").textContent = F.line;

  // ---------- Prices ----------
  var menu = $("[data-menu]");
  F.services.forEach(function (s) {
    var li = el("li", "item");
    var gd = el("span", "gd");
    if (s.guard === null) { gd.appendChild(el("i", "none")); gd.appendChild(el("b", null, "No guard")); }
    else { gd.appendChild(el("i", "g g" + s.guard)); gd.appendChild(el("b", null, "Guard " + s.guard)); }
    var t = el("div"); t.appendChild(el("h3", null, s.name)); if (s.note) t.appendChild(el("p", null, s.note));
    li.appendChild(gd); li.appendChild(t);
    li.appendChild(el("span", "mins", s.mins + " min"));
    var pr = el("span", "pr", "$" + s.price); pr.setAttribute("aria-label", s.price + " dollars");
    li.appendChild(pr);
    menu.appendChild(li);
  });

  // ---------- Gallery ----------
  var gal = $("[data-gallery]");
  F.gallery.forEach(function (g, i) {
    var li = el("li");
    if (g.src) {
      var fig = el("figure"); fig.style.margin = "0"; fig.style.height = "100%";
      var im = el("img"); im.src = g.src; im.alt = g.alt || g.label; im.loading = "lazy"; im.decoding = "async";
      fig.appendChild(im); fig.appendChild(el("figcaption", null, g.label)); li.appendChild(fig);
    } else {
      var e = el("div", "empty");
      e.appendChild(el("span", null, "Photo " + String(i + 1).padStart(2, "0")));
      e.appendChild(el("b", null, g.label));
      e.appendChild(el("span", null, "Shop photo goes here"));
      li.appendChild(e);
    }
    gal.appendChild(li);
  });

  // ---------- Hours + open now ----------
  function fmt(t) {
    var p = t.split(":"), h = +p[0], m = p[1];
    var ap = h >= 12 ? "pm" : "am"; h = h % 12 || 12;
    return h + (m === "00" ? "" : ":" + m) + ap;
  }
  var now = new Date(), today = now.getDay();
  var hb = $("[data-hours]"); hb.textContent = "";
  [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
    var tr = el("tr"); if (d === today) tr.className = "today";
    var th = el("th", null, DAYS[d]); th.scope = "row"; tr.appendChild(th);
    var h = F.hours[d];
    var td = el("td", h ? null : "closed", h ? fmt(h[0]) + " – " + fmt(h[1]) : "Closed");
    tr.appendChild(td); hb.appendChild(tr);
  });
  function mins(t) { var p = t.split(":"); return +p[0] * 60 + +p[1]; }
  function nextOpen() {
    for (var k = 1; k <= 7; k++) { var d = (today + k) % 7; if (F.hours[d]) return (k === 1 ? "tomorrow" : DAYS[d]) + " at " + fmt(F.hours[d][0]); }
    return null;
  }
  var nowEl = $("[data-now]"), nowT = $("[data-now-t]"), h = F.hours[today], m = now.getHours() * 60 + now.getMinutes();
  if (h && m >= mins(h[0]) && m < mins(h[1])) { nowEl.classList.add("open"); nowT.textContent = "Open now · until " + fmt(h[1]); }
  else if (h && m < mins(h[0])) nowT.textContent = "Opens today at " + fmt(h[0]);
  else { var n = nextOpen(); nowT.textContent = n ? "Closed · opens " + n : "Hours below"; }

  // ---------- Address, maps, call ----------
  $("[data-addr]").textContent = F.address.street + ", " + F.address.city;
  $("[data-map-street]").textContent = F.address.street.toUpperCase();
  if (F.mapsQuery) { var mp = $("[data-maps]"); mp.href = "https://maps.google.com/?q=" + encodeURIComponent(F.mapsQuery); mp.target = "_blank"; mp.rel = "noopener"; mp.hidden = false; }
  if (F.phone) { var c = $("[data-call]"); c.href = "tel:" + F.phone; c.textContent = "Call " + (F.phoneLabel || ""); c.hidden = false; }

  // ---------- Book now ----------
  var note = $(".book-note");
  $$("[data-book]").forEach(function (a) {
    if (F.bookingUrl) { a.href = F.bookingUrl; a.target = "_blank"; a.rel = "noopener"; }
    else a.addEventListener("click", function (e) { e.preventDefault(); if (note.showModal) note.showModal(); });
  });
  note.addEventListener("click", function (e) { if (e.target === note) note.close(); });
})();
