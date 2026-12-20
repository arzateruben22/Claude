/* Booking handoff, shared by all three sites.

   Any element with data-book="<service id>" (or data-book="" for a
   returning client who just wants the booking page) opens a small
   sheet: what you picked, what to choose on the booking page, and a
   Continue link. The shop's booking page (wlbooking) opens on its own
   service list, so the sheet names the exact service to tap there.

   With SHOP.booking.url empty the sheet says so plainly and offers no
   link: nothing here pretends to book. Each page styles .bk-* itself. */
(function () {
  "use strict";
  var S = window.SHOP, esc = S.esc;

  var dlg = document.createElement("dialog");
  dlg.className = "bk";
  dlg.setAttribute("aria-labelledby", "bk-title");
  document.body.appendChild(dlg);

  var open = function (id) {
    var s = id ? S.service(id) : null, url = S.booking.url;
    var head = s
      ? '<p class="bk-k">You picked</p><h2 class="bk-title" id="bk-title">' + esc(s.name) + '</h2>' +
        '<p class="bk-meta"><span>' + S.price(s) + '</span><span>' + S.time(s) + "</span></p>" +
        '<ul class="bk-inc">' + s.includes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"
      : '<p class="bk-k">Book again</p><h2 class="bk-title" id="bk-title">Straight to the booking page</h2>';
    var step = s
      ? '<p class="bk-step">On the booking page, tap <b>' + esc(s.name) + "</b>, then pick your time.</p>"
      : '<p class="bk-step">Pick your usual service and a time on the booking page.</p>';
    var go = url
      ? '<a class="bk-go" href="' + esc(url) + '" rel="noopener">Continue to booking</a>'
      : '<p class="bk-preview"><b>Preview.</b> The booking link isn\'t connected yet. On the live site this button opens ' +
        esc(S.name) + "'s booking page.</p>";
    dlg.innerHTML = '<form method="dialog" class="bk-x"><button class="bk-close" aria-label="Close">Close</button></form>' +
      head + step + go + '<form method="dialog"><button class="bk-back">' + (s ? "Pick a different service" : "Back") + "</button></form>";
    dlg.dataset.service = id || "";
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    var first = dlg.querySelector(".bk-go") || dlg.querySelector(".bk-back");
    if (first) first.focus();
  };

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-book]");
    if (!t) return;
    e.preventDefault();
    open(t.getAttribute("data-book"));
  });
  // Tap outside the sheet closes it.
  dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });

  S.openBooking = open;
})();
