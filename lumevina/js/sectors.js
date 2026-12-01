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

  btns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var wasOpen = btn.classList.contains("active");

      btns.forEach(function (b) {
        b.classList.remove("active");
        b.setAttribute("aria-expanded", "false");
      });
      panels.forEach(function (p) { p.hidden = true; });

      if (wasOpen) return;

      btn.classList.add("active");
      btn.setAttribute("aria-expanded", "true");
      var panel = panelOf(btn);
      if (!panel) return;
      panel.hidden = false;
      /* a phone brings the row you tapped to the top, with its services under it; a computer shows the menu below the cards */
      (narrow.matches ? btn : panel).scrollIntoView({
        behavior: rm.matches ? "auto" : "smooth",
        block: narrow.matches ? "start" : "nearest"
      });
    });
  });
})();
