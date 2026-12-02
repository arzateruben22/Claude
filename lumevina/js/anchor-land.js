/* Lumevina — a link to a section lands on it
 *
 * The shop's product cards are measured only as they come into view (css: .sh-card { content-visibility: auto }), so the page
 * above a section can get a few hundred pixels shorter while a link's smooth scroll is on its way, and the scroll ends past
 * the section: the hero's Book an appointment button used to stop below the two booking buttons it points at. When the
 * scroll has stopped, this looks at where the section is and, if it isn't where its scroll margin puts it, moves the rest
 * of the way. It only looks after links that scroll the page (a link another script handles is left to it), never works
 * against the visitor's own scrolling, and does nothing for a link that already landed.
 */
(function () {
  "use strict";

  var STILL = 8;          /* frames with no movement: the scroll is over (about 130 ms) */
  var GIVE_UP = 4000;     /* never watch longer than this (ms) */
  var QUIET = ["wheel", "touchstart", "keydown", "mousedown"];

  var offBy = function (el) { return el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0); };

  var watch = function (target, tries) {
    var start = window.scrollY, last = start, still = 0, moved = false, t0 = Date.now(), stop = false;
    var cancel = function () { stop = true; };
    var drop = function () { QUIET.forEach(function (ev) { window.removeEventListener(ev, cancel); }); };
    QUIET.forEach(function (ev) { window.addEventListener(ev, cancel, { passive: true }); });
    var tick = function () {
      if (stop) { drop(); return; }
      var y = window.scrollY;
      if (Math.abs(y - last) >= 1) { still = 0; last = y; moved = true; } else still++;
      /* the scroll may take a frame or two to begin: wait for it to move, or half a second */
      if ((!moved && Date.now() - t0 < 500) || (moved && still < STILL && Date.now() - t0 < GIVE_UP)) { requestAnimationFrame(tick); return; }
      drop();
      if (!target.getClientRects().length) return;
      var off = offBy(target);
      if (Math.abs(off) > 6 && tries > 0) {
        /* "auto" follows the page's own setting: a smooth glide, or an instant move for visitors who asked for less motion */
        window.scrollBy({ top: off, behavior: "auto" });
        watch(target, tries - 1);
      }
    };
    requestAnimationFrame(tick);
  };

  /* for the scripts that scroll the page themselves (the first visit's Book takes the client to the calendar) */
  window.LumevinaLand = function (target) { if (target && target.getClientRects().length) watch(target, 2); };

  document.addEventListener("click", function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.target === "_blank") return;
    var id = a.getAttribute("href").slice(1), target = null;
    if (!id) return;
    try { target = document.getElementById(decodeURIComponent(id)); } catch (err) { /* a malformed link */ }
    if (!target) return;
    /* after every other handler has had its say: a link one of them took over (preventDefault) is theirs */
    setTimeout(function () { if (!e.defaultPrevented && target.getClientRects().length) watch(target, 2); }, 0);
  });
})();
