/* Lumevina — Results: Evelyn's before & afters (index.html #results)
 *
 * The strip (wider than 620px): six panels side by side. With a mouse, the one under the pointer widens and the others
 * narrow; a click opens it. On a touch tablet, the first starts wide; slide a finger across or tap to widen, tap the wide one to open.
 * Phones (620px and narrower): a swipe carousel instead — one big photo, the next one peeking in, dots that follow; a tap opens it.
 *
 * The viewer: the photo full screen as a drag-to-compare slider (after underneath, before on top, cut at --pos).
 * Drag or tap on the photo; the round handle also takes the arrow keys, Home and End. The ‹ › buttons (and the
 * arrow keys when the handle isn't focused) go to the previous or next photo; × or Escape closes it.
 */
(function () {
  "use strict";
  var list = document.querySelector("#results .rs-list");
  if (!list) return;
  var panels = [].slice.call(list.querySelectorAll(".rs-panel"));
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches;
  var phoneQ = window.matchMedia && matchMedia("(max-width: 620px)");
  var phone = function () { return !!(phoneQ && phoneQ.matches); };
  var photos = panels.map(function (li) {
    return { after: li.querySelector(".rs-p-after").getAttribute("src"), before: li.querySelector(".rs-p-before").getAttribute("src") };
  });

  /* ── the strip ── */
  var active = -1;
  var widen = function (i) {
    active = i;
    list.classList.toggle("has-active", i >= 0);
    panels.forEach(function (li, j) { li.classList.toggle("is-active", j === i); });
  };
  if (!fine && !phone()) widen(0);
  panels.forEach(function (li, i) {
    var btn = li.querySelector(".rs-open");
    li.addEventListener("mouseenter", function () { if (fine) widen(i); });
    btn.addEventListener("focus", function () { if (!phone() && (fine || btn.matches(":focus-visible"))) widen(i); }); // keyboard focus, not a tap
    btn.addEventListener("click", function () {
      if (phone()) { open(i, btn); return; } // the carousel: a tap opens it
      if (slid) { slid = false; return; } // the end of a slide, not a tap
      if (!fine && active !== i) { widen(i); return; } // first tap on a phone widens it
      open(i, btn);
    });
  });
  /* sliding a finger (or a pressed mouse) across the strip widens the photo under it */
  var slide = null, slid = false;
  var under = function (x) { // by equal slices, so the panels growing under the finger don't make it jump back and forth
    var b = list.getBoundingClientRect();
    return Math.max(0, Math.min(panels.length - 1, Math.floor((x - b.left) / b.width * panels.length)));
  };
  list.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || phone()) return; // phones swipe the carousel natively
    slide = { id: e.pointerId, x: e.clientX, y: e.clientY, live: false };
    slid = false;
  });
  list.addEventListener("pointermove", function (e) {
    if (!slide || e.pointerId !== slide.id) return;
    if (!slide.live) {
      var dx = Math.abs(e.clientX - slide.x), dy = Math.abs(e.clientY - slide.y);
      if (dx < 8 && dy < 8) return;
      if (dy > dx) { slide = null; return; } // scrolling the page
      slide.live = true;
      try { list.setPointerCapture(e.pointerId); } catch (err) { /* released */ }
    }
    var i = under(e.clientX);
    if (i !== active) widen(i);
  });
  var stop = function (e) {
    if (!slide || e.pointerId !== slide.id) return;
    if (slide.live) slid = true;
    slide = null;
    setTimeout(function () { slid = false; }, 350); // in case no click follows
  };
  list.addEventListener("pointerup", stop);
  list.addEventListener("pointercancel", stop);
  list.addEventListener("mouseleave", function () { if (fine && !list.contains(document.activeElement)) widen(-1); });
  list.addEventListener("focusout", function (e) { if (fine && !list.contains(e.relatedTarget)) widen(-1); });

  /* the carousel's dots */
  var dots = document.querySelector("#results .rs-dots"), dotEls = [];
  if (dots) {
    panels.forEach(function () { dotEls.push(dots.appendChild(document.createElement("span"))); });
    var onDot = function () {
      var w = panels[1] ? panels[1].offsetLeft - panels[0].offsetLeft : 1;
      var i = Math.max(0, Math.min(panels.length - 1, Math.round(list.scrollLeft / w)));
      dotEls.forEach(function (d, j) { d.classList.toggle("is-on", j === i); });
    };
    list.addEventListener("scroll", onDot, { passive: true });
    onDot();
  }
  if (phoneQ && phoneQ.addEventListener) phoneQ.addEventListener("change", function () { widen(!fine && !phone() ? 0 : -1); });

  /* ── the viewer ── */
  var view, card, knob, count, at = 0, opener = null, pos = 50;
  var ICON = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };

  var set = function (pct) {
    pos = Math.max(0, Math.min(100, pct));
    card.style.setProperty("--pos", pos + "%");
    card.setAttribute("data-side", pos < 8 ? "after" : pos > 92 ? "before" : "");
    var r = Math.round(pos);
    knob.setAttribute("aria-valuenow", r);
    knob.setAttribute("aria-valuetext", r <= 2 ? "All after" : r >= 98 ? "All before" : r + "% before");
  };

  var build = function () {
    view = document.createElement("div");
    view.className = "rs-view";
    view.hidden = true;
    view.setAttribute("role", "dialog");
    view.setAttribute("aria-modal", "true");
    view.setAttribute("aria-label", "Before and after");
    view.innerHTML =
      '<figure class="rs-ba">' +
        '<img class="rs-ba-after" alt="" draggable="false"><img class="rs-ba-before" alt="" draggable="false">' +
        '<span class="rs-tag rs-tag--before" aria-hidden="true">Before</span><span class="rs-tag rs-tag--after" aria-hidden="true">After</span>' +
        '<span class="rs-ba-line" aria-hidden="true"></span>' +
        '<span class="rs-ba-knob" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>' +
          '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>' +
        '</span>' +
      '</figure>' +
      '<button type="button" class="rs-view-btn rs-view-close" aria-label="Close">' + ICON("M6 18L18 6M6 6l12 12") + '</button>' +
      '<button type="button" class="rs-view-btn rs-view-prev" aria-label="Previous photo">' + ICON("M15 19l-7-7 7-7") + '</button>' +
      '<button type="button" class="rs-view-btn rs-view-next" aria-label="Next photo">' + ICON("M9 5l7 7-7 7") + '</button>' +
      '<p class="rs-view-count" aria-live="polite"></p>';
    document.body.appendChild(view);
    card = view.querySelector(".rs-ba");
    knob = card.querySelector(".rs-ba-knob");
    count = view.querySelector(".rs-view-count");

    view.addEventListener("click", function (e) {
      if (e.target.closest(".rs-view-close") || e.target === view) return close();
      if (e.target.closest(".rs-view-prev")) return show(at - 1);
      if (e.target.closest(".rs-view-next")) return show(at + 1);
    });
    document.addEventListener("keydown", function (e) {
      if (view.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); return close(); }
      if (e.key === "Tab") { // keep focus inside the viewer
        var f = [].slice.call(view.querySelectorAll("button, [tabindex='0']"));
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
        return;
      }
      if (document.activeElement === knob) return; // the handle's own keys, below
      if (e.key === "ArrowLeft") show(at - 1);
      if (e.key === "ArrowRight") show(at + 1);
    });

    /* dragging the slider */
    var drag = null;
    var x2pct = function (x) { var b = card.getBoundingClientRect(); return (x - b.left) / b.width * 100; };
    card.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      card.classList.remove("is-hinting");
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, live: e.pointerType === "mouse" };
      if (drag.live) { card.setPointerCapture(e.pointerId); card.classList.add("is-dragging"); set(x2pct(e.clientX)); e.preventDefault(); }
    });
    card.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live) {
        var dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
        if (dx < 6 && dy < 6) return;
        if (dy > dx) { drag = null; return; }
        drag.live = true;
        try { card.setPointerCapture(e.pointerId); } catch (err) { /* released */ }
        card.classList.add("is-dragging");
      }
      set(x2pct(e.clientX));
    });
    var end = function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live && e.type === "pointerup") set(x2pct(e.clientX)); // a tap moves the line there
      drag = null;
      card.classList.remove("is-dragging");
    };
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);
    knob.addEventListener("keydown", function (e) {
      var step = e.shiftKey ? 10 : 5, k = e.key, p = pos;
      if (k === "ArrowLeft" || k === "ArrowDown") p -= step;
      else if (k === "ArrowRight" || k === "ArrowUp") p += step;
      else if (k === "Home") p = 0;
      else if (k === "End") p = 100;
      else return;
      e.preventDefault();
      card.classList.remove("is-hinting");
      set(p);
    });
  };

  var hintTimer = null;
  var hint = function () { // ease the line a little each way so people see it moves
    if (still) return;
    clearTimeout(hintTimer);
    card.classList.add("is-hinting");
    var steps = [62, 38, 50], i = 0;
    var next = function () {
      if (!card.classList.contains("is-hinting")) return; // they grabbed it
      if (i >= steps.length) { card.classList.remove("is-hinting"); return; }
      set(steps[i++]);
      hintTimer = setTimeout(next, 720);
    };
    hintTimer = setTimeout(next, 450);
  };

  var show = function (i) {
    at = (i + photos.length) % photos.length;
    card.classList.remove("is-in", "is-hinting");
    var a = card.querySelector(".rs-ba-after"), b = card.querySelector(".rs-ba-before");
    a.src = photos[at].after; b.src = photos[at].before;
    a.alt = "After: a client of Evelyn’s"; b.alt = "Before: the same client";
    knob.setAttribute("aria-label", "Before and after " + (at + 1) + " of " + photos.length + ": drag to compare");
    count.textContent = (at + 1) + " / " + photos.length;
    set(50);
    void card.offsetWidth; // restart the fade-in
    card.classList.add("is-in");
    if (fine && !phone()) widen(at);
  };

  var open = function (i, from) {
    if (!view) build();
    opener = from;
    view.hidden = false;
    document.body.style.overflow = "hidden";
    show(i);
    requestAnimationFrame(function () { view.classList.add("is-open"); });
    knob.focus({ preventScroll: true });
    hint();
  };

  var close = function () {
    clearTimeout(hintTimer);
    view.classList.remove("is-open");
    document.body.style.overflow = "";
    setTimeout(function () { view.hidden = true; }, still ? 0 : 250);
    var back = panels[at] && panels[at].querySelector(".rs-open");
    if (phone()) list.scrollTo({ left: panels[at].offsetLeft - panels[0].offsetLeft, behavior: still ? "auto" : "smooth" });
    else if (!fine) widen(at);
    (back || opener) && (back || opener).focus({ preventScroll: true });
  };
})();
