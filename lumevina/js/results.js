/* Lumevina — Results: Evelyn's before & afters (index.html #results)
 * Each photo is a drag-to-compare slider (after underneath, before on top, cut at --pos).
 * Drag or tap anywhere on a photo; with the keyboard, focus the round handle and use the arrow keys, Home and End.
 * Phones can still scroll the page up and down over a photo (touch-action: pan-y in css/styles.css).
 * The first time the section comes into view, the first slider eases a little each way so people see it moves. */
(function () {
  "use strict";
  var cards = [].slice.call(document.querySelectorAll("#results .rs-ba"));
  if (!cards.length) return;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var set = function (card, pct) {
    pct = Math.max(0, Math.min(100, pct));
    card.style.setProperty("--pos", pct + "%");
    card.setAttribute("data-side", pct < 8 ? "after" : pct > 92 ? "before" : "");
    var knob = card.querySelector(".rs-ba-knob"), r = Math.round(pct);
    knob.setAttribute("aria-valuenow", r);
    knob.setAttribute("aria-valuetext", r <= 2 ? "All after" : r >= 98 ? "All before" : r + "% before");
    card._pos = pct;
  };

  cards.forEach(function (card) {
    var knob = card.querySelector(".rs-ba-knob"), drag = null;
    set(card, 50);
    var at = function (x) { var b = card.getBoundingClientRect(); return (x - b.left) / b.width * 100; };

    card.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      card.classList.remove("is-hinting");
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, live: e.pointerType === "mouse" };
      if (drag.live) { card.setPointerCapture(e.pointerId); card.classList.add("is-dragging"); set(card, at(e.clientX)); e.preventDefault(); }
    });
    card.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live) {
        // touch: a mostly sideways move is a drag; a mostly up-and-down one is the page scrolling
        var dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
        if (dx < 6 && dy < 6) return;
        if (dy > dx) { drag = null; return; }
        drag.live = true;
        try { card.setPointerCapture(e.pointerId); } catch (err) { /* already released */ }
        card.classList.add("is-dragging");
      }
      set(card, at(e.clientX));
    });
    var end = function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live && e.type === "pointerup") set(card, at(e.clientX)); // a tap moves the line there
      drag = null;
      card.classList.remove("is-dragging");
    };
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);

    knob.addEventListener("keydown", function (e) {
      var step = e.shiftKey ? 10 : 5, k = e.key, p = card._pos;
      if (k === "ArrowLeft" || k === "ArrowDown") p -= step;
      else if (k === "ArrowRight" || k === "ArrowUp") p += step;
      else if (k === "Home") p = 0;
      else if (k === "End") p = 100;
      else return;
      e.preventDefault();
      card.classList.remove("is-hinting");
      set(card, p);
    });
  });

  // the one-time nudge on the first slider
  if (still || !("IntersectionObserver" in window)) return;
  var first = cards[0];
  var io = new IntersectionObserver(function (list) {
    if (!list[0].isIntersecting) return;
    io.disconnect();
    first.classList.add("is-hinting");
    var steps = [65, 35, 50], i = 0;
    var next = function () {
      if (!first.classList.contains("is-hinting")) return; // they grabbed it
      if (i >= steps.length) { first.classList.remove("is-hinting"); return; }
      set(first, steps[i++]);
      setTimeout(next, 750);
    };
    setTimeout(next, 400);
  }, { threshold: 0.6 });
  io.observe(first);
})();
