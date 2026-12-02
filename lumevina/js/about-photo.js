/* Lumevina — About Evelyn's photo follows the slide (Evelyn, Dec 2 2026)
   Meet Evelyn and What to Expect show her portrait; The Spa shows the lobby with the Lumevina sign.
   Phones: the slide in view (js/reel.js marks it .is-active). Desktop, where the three sit side by side:
   the one the pointer or keyboard focus is on, back to the portrait when it leaves. */
(function () {
  "use strict";
  var frame = document.querySelector(".spa-photo-frame");
  var slides = document.querySelectorAll(".spa-slide[data-photo]");
  if (!frame || !slides.length) return;
  var imgs = frame.querySelectorAll("[data-photo]");
  var show = function (name) {
    imgs.forEach(function (img) { img.classList.toggle("is-shown", img.getAttribute("data-photo") === name); });
  };
  var fromActive = function () {
    var on = document.querySelector(".spa-slide.is-active[data-photo]");
    show(on ? on.getAttribute("data-photo") : "evelyn");
  };
  var watch = new MutationObserver(fromActive);
  slides.forEach(function (s) {
    watch.observe(s, { attributes: true, attributeFilter: ["class"] });
    s.addEventListener("mouseenter", function () { show(s.getAttribute("data-photo")); });
    s.addEventListener("focusin", function () { show(s.getAttribute("data-photo")); });
    s.addEventListener("mouseleave", fromActive);
  });
})();
