/* Lumevina — service groups
   Six groups front the full menu. On a computer they are cards; tapping one unfolds its menu below the cards (Waxing opens
   into its three sub-groups). On a phone they are simple full-width rows, and a row opens right under itself, so the services
   are next to the group you tapped (the panels move under their rows while the screen is narrow, and back when it isn't).
   One group open at a time; tapping the open one closes it. */

(function () {
  "use strict";

  var btns = document.querySelectorAll(".sector-btn");
  var panels = document.querySelectorAll(".sector-panel");
  if (!btns.length || !panels.length) return;

  var rm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var narrow = window.matchMedia("(max-width: 760px)");
  var holder = document.querySelector(".sector-panels");

  var panelOf = function (btn) { return document.querySelector('.sector-panel[data-sector="' + btn.dataset.sector + '"]'); };

  /* where the panels sit: under their rows on a phone, in one place below the cards otherwise */
  var place = function () {
    btns.forEach(function (btn) {
      var p = panelOf(btn);
      if (!p) return;
      if (narrow.matches) btn.insertAdjacentElement("afterend", p);
      else if (holder) holder.appendChild(p);
    });
  };
  place();
  if (narrow.addEventListener) narrow.addEventListener("change", place); else if (narrow.addListener) narrow.addListener(place);

  var closeAll = function () {
    btns.forEach(function (b) {
      b.classList.remove("active");
      b.setAttribute("aria-expanded", "false");
    });
    panels.forEach(function (p) { p.hidden = true; });
  };
  var open = function (btn) {
    closeAll();
    btn.classList.add("active");
    btn.setAttribute("aria-expanded", "true");
    var panel = panelOf(btn);
    if (panel) panel.hidden = false;
    return panel;
  };

  btns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (btn.classList.contains("active")) { closeAll(); return; }
      var panel = open(btn);
      if (!panel) return;
      /* a phone brings the row you tapped to the top, with its services under it; a computer shows the menu below the cards */
      (narrow.matches ? btn : panel).scrollIntoView({
        behavior: rm.matches ? "auto" : "smooth",
        block: narrow.matches ? "start" : "nearest"
      });
    });
  });

  /* a link elsewhere on the page that opens one group and brings it into view, e.g. the shop's
     "Book a consultation" (data-open-sector="consult"): the group's row (phone) or its menu (computer) lands just
     under the fixed header, so every option in it shows with its description. A hidden group falls back to the menu's top. */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("[data-open-sector]");
    if (!a) return;
    var btn = document.querySelector('.sector-btn[data-sector="' + a.getAttribute("data-open-sector") + '"]');
    var target = document.getElementById("svc-menu");
    if (btn && !btn.hidden) {
      var panel = btn.classList.contains("active") ? panelOf(btn) : open(btn);
      target = narrow.matches || !panel ? btn : panel;
    }
    if (!target) return;
    e.preventDefault();
    var head = document.querySelector("header.nav");
    var dest = function () { return Math.max(0, target.getBoundingClientRect().top + window.pageYOffset - (head ? head.getBoundingClientRect().height : 64) - 12); };
    var want = dest();
    window.scrollTo({ top: want, behavior: rm.matches ? "auto" : "smooth" });
    if (rm.matches) return;
    /* sections above it settle as the page glides past them, so the group can move; when the page comes to rest
       somewhere else, glide on to where it is now (a few times at most, and never once the client scrolls) */
    var t0 = Date.now(), lastY = -1, still = 0, tries = 0, stop = false;
    var quit = function () { stop = true; };
    window.addEventListener("wheel", quit, { once: true, passive: true });
    window.addEventListener("touchstart", quit, { once: true, passive: true });
    (function follow() {
      var y = window.pageYOffset;
      still = Math.abs(y - lastY) < 1 ? still + 1 : 0; lastY = y;
      if (still > 6) {
        want = dest();
        if (Math.abs(y - want) < 3 || ++tries > 4) stop = true;
        else { window.scrollTo({ top: want, behavior: "smooth" }); still = 0; }
      }
      if (!stop && Date.now() - t0 < 6000) requestAnimationFrame(follow);
      else { window.removeEventListener("wheel", quit); window.removeEventListener("touchstart", quit); }
    })();
  });
})();
