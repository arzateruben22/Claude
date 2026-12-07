/* Lumevina — About Evelyn's photo follows the slide (Evelyn, Dec 2 2026)
   Meet Evelyn shows her at work, Our Approach a treatment, The Spa the lobby with the Lumevina sign (Dec 7 2026).
   Phones (a swipe reel): the slide in view (js/reel.js marks it .is-active).
   Desktop (the three side by side with the photo): the photo of the paragraph under the pointer, else Evelyn's. */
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
  /* only while About is on screen or close to it: checking the reel measures the page, which mid-scroll elsewhere
     (the Results photos opening and closing just above) forced a relayout every frame (smooth scrolling, Dec 2 2026) */
  var near = !("IntersectionObserver" in window);
  if (!near) new IntersectionObserver(function (es) { near = es[0].isIntersecting; if (near) queue(); }, { rootMargin: "300px 0px" }).observe(frame.closest("section") || frame);
  addEventListener("scroll", function () { if (near) queue(); }, { passive: true });
  addEventListener("resize", queue);
  pick();
})();
