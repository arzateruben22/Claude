/* Lumevina — Results: Evelyn's before & afters (index.html #results)
 * Tap a photo for the full-size view: arrows or swipe for the next one, Escape or × to close. */
(function () {
  "use strict";
  var list = document.querySelector("#results .rs-list");
  if (!list) return;
  var cards = [].slice.call(list.querySelectorAll(".rs-card"));
  var view = null, img, count, at = 0, opener = null;
  var show = function (i) {
    at = (i + cards.length) % cards.length;
    var src = cards[at].querySelector("img");
    img.src = src.src; img.alt = src.alt;
    count.textContent = (at + 1) + " of " + cards.length;
  };
  var close = function () { view.hidden = true; document.body.style.overflow = ""; if (opener) opener.focus(); };
  var build = function () {
    view = document.createElement("div");
    view.className = "rs-view"; view.hidden = true;
    view.setAttribute("role", "dialog"); view.setAttribute("aria-modal", "true"); view.setAttribute("aria-label", "Before and after");
    view.innerHTML = '<img alt=""><button type="button" class="rs-view-btn rs-view-close" aria-label="Close">×</button>' +
      '<button type="button" class="rs-view-btn rs-view-prev" aria-label="Previous">‹</button>' +
      '<button type="button" class="rs-view-btn rs-view-next" aria-label="Next">›</button><p class="rs-view-count" aria-live="polite"></p>';
    document.body.appendChild(view);
    img = view.querySelector("img"); count = view.querySelector(".rs-view-count");
    view.addEventListener("click", function (e) {
      if (e.target === view || e.target.closest(".rs-view-close")) return close();
      if (e.target.closest(".rs-view-prev")) return show(at - 1);
      if (e.target.closest(".rs-view-next")) return show(at + 1);
    });
    document.addEventListener("keydown", function (e) {
      if (view.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") show(at - 1);
      if (e.key === "ArrowRight") show(at + 1);
    });
    var x0 = null;
    view.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    view.addEventListener("touchend", function (e) {
      if (x0 == null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
    });
  };
  list.addEventListener("click", function (e) {
    var c = e.target.closest(".rs-card");
    if (!c) return;
    if (!view) build();
    opener = c;
    show(Number(c.dataset.rs) || 0);
    view.hidden = false;
    document.body.style.overflow = "hidden";
    view.querySelector(".rs-view-close").focus();
  });
})();
