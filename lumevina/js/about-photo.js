/* Lumevina — About Evelyn's photo follows the slide (Evelyn, Dec 2 2026)
   Meet Evelyn and What to Expect show her portrait; The Spa shows the lobby with the Lumevina sign.
   Phones (a swipe reel): the slide in view (js/reel.js marks it .is-active).
   Desktop (the three side by side with the photo): the spa photo while the pointer is on The Spa paragraph, else the portrait. */
(function () {
  "use strict";
  var frame = document.querySelector(".spa-photo-frame");
  var slides = Array.prototype.slice.call(document.querySelectorAll(".spa-slide[data-photo]"));
  if (!frame || !slides.length) return;
  var reel = slides[0].parentNode;
  var imgs = frame.querySelectorAll("[data-photo]");
  var hover = null;
  var show = function (name) {
    imgs.forEach(function (img) { img.classList.toggle("is-shown", img.getAttribute("data-photo") === name); });
  };
  var isReel = function () { return reel.scrollWidth > reel.clientWidth + 1; };
  var pick = function () {
    if (hover) return show(hover);
    if (isReel()) {
      var on = slides.filter(function (s) { return s.classList.contains("is-active"); })[0];
      return show(on ? on.getAttribute("data-photo") : "evelyn");
    }
    show("evelyn");
  };
  var raf = null;
  var queue = function () { if (!raf) raf = requestAnimationFrame(function () { raf = null; pick(); }); };
  var watch = new MutationObserver(queue);
  slides.forEach(function (s) {
    watch.observe(s, { attributes: true, attributeFilter: ["class"] });
    s.addEventListener("mouseenter", function () { if (!isReel()) { hover = s.getAttribute("data-photo"); pick(); } });
    s.addEventListener("mouseleave", function () { hover = null; pick(); });
  });
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  pick();
})();
