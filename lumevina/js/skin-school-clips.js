/* Lumevina Skin School: the lesson clip at the top of a lesson (scripts/build-skin-school.mjs, clipPlayer).
 *
 * The clip waits for a tap. The page carries a plain <video controls preload="none"> with a poster, so without this
 * script it is an ordinary player that fetches nothing until someone presses play. With it:
 *   - the native controls step aside for one large play button over the poster; a tap (or Enter or Space on the
 *     focused button) brings the controls back and starts the clip, never earlier;
 *   - when a lesson has both a clip and a motion diagram, they become two tabs (Watch / Explore the diagram), keyboard
 *     operable with the arrow keys, Home and End. Leaving the Watch tab pauses the clip.
 * Nothing here starts playback on its own, and nothing is remembered between visits. */
(function () {
  "use strict";
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function player(fig) {
    var video = fig.querySelector("[data-sk-clip-video]"), btn = fig.querySelector("[data-sk-clip-play]");
    if (!video || !btn || fig.getAttribute("data-sk-clip-ready")) return;
    fig.setAttribute("data-sk-clip-ready", "1");
    video.removeAttribute("controls");
    video.setAttribute("tabindex", "-1");
    btn.hidden = false;
    btn.addEventListener("click", function () {
      btn.hidden = true;
      video.setAttribute("controls", "");
      video.removeAttribute("tabindex");
      var p = video.play();
      if (p && typeof p.catch === "function") p.catch(function () { /* the native controls are there to try again */ });
      try { video.focus({ preventScroll: true }); } catch (e) { video.focus(); }
    });
  }

  function tabs(box) {
    var bar = box.querySelector("[data-sk-media-tabs]");
    if (!bar || box.getAttribute("data-sk-media-ready")) return;
    var list = $$("[data-sk-media-tab]", bar), panels = list.map(function (b) { return document.getElementById(b.getAttribute("aria-controls")); });
    if (list.length < 2 || panels.some(function (p) { return !p; })) return;
    box.setAttribute("data-sk-media-ready", "1");
    bar.hidden = false;
    bar.setAttribute("role", "tablist");
    function select(k, focus) {
      list.forEach(function (b, n) {
        var on = n === k;
        b.setAttribute("aria-selected", on ? "true" : "false");
        b.tabIndex = on ? 0 : -1;
        panels[n].hidden = !on;
        if (!on) $$("video", panels[n]).forEach(function (v) { if (!v.paused) v.pause(); });
      });
      if (focus) list[k].focus();
    }
    list.forEach(function (b, k) {
      b.setAttribute("role", "tab");
      panels[k].setAttribute("role", "tabpanel");
      panels[k].setAttribute("aria-labelledby", b.id);
      b.addEventListener("click", function () { select(k, false); });
      b.addEventListener("keydown", function (e) {
        var n = list.length, to = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") to = (k + 1) % n;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = (k - 1 + n) % n;
        else if (e.key === "Home") to = 0;
        else if (e.key === "End") to = n - 1;
        if (to !== null) { e.preventDefault(); select(to, true); }
      });
    });
    select(0, false);
  }

  function init() { $$("[data-sk-clip]").forEach(player); $$("[data-sk-media]").forEach(tabs); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.SkinSchoolClips = { init: init };
})();
