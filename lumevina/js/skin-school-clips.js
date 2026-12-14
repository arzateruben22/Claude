/* Lumevina Skin School: the lesson clip at the top of a lesson (scripts/build-skin-school.mjs, clipPlayer).
 *
 * The clip waits for a tap. The page carries a plain <video controls preload="none"> with a poster, so without this
 * script it is an ordinary player that fetches nothing until someone presses play. With it:
 *   - the native controls step aside for one large play button over the poster; a tap (or Enter or Space on the
 *     focused button) brings the controls back and starts the clip, never earlier;
 *   - the clip sits behind "Watch the clip" at the top of the lesson; js/skin-school.js opens that panel and presses
 *     this play button in the same tap, and pauses the clip when the panel closes.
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

  function init() { $$("[data-sk-clip]").forEach(player); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.SkinSchoolClips = { init: init };
})();
