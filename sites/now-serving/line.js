/* The number over the counter and the tab beside it.

     Line.roll(box, "47")            the old number goes up and out, the new one comes from below
     Line.pull(tab, next, take)      the tab follows the finger down out of the machine, and take() is called when it
                                     is let go far enough down. A tap takes it too. Let go early and it goes back

   Both can be interrupted at any moment, and both hold still for people who ask for less motion. */
(function () {
  "use strict";

  const EASE = "cubic-bezier(.2, .7, .2, 1)";
  const FAR = 46;                 // how far down the tab comes off
  const still = function () { return window.CoreKit.still(); };

  function roll(box, words) {
    const last = box.lastElementChild;
    if (last && last.textContent === words) return;
    const next = document.createElement("span");
    next.className = "roll";
    next.textContent = words;
    box.querySelectorAll(".roll:not(:last-child)").forEach(function (old) { old.remove(); });
    box.append(next);
    const first = !last || !last.textContent;
    if (first || still() || !next.animate || document.hidden) { if (last) last.remove(); return; }
    const time = { duration: 280, easing: EASE, fill: "both" };
    last.animate([{ transform: "none" }, { transform: "translateY(-104%)" }], time).finished.then(function () { last.remove(); }, function () { last.remove(); });
    next.animate([{ transform: "translateY(104%)" }, { transform: "none" }], { duration: 280, easing: EASE });
  }

  function pull(tab, next, take) {
    let from = null, down = 0, dragged = false, frame = 0;

    /* The first stretch is one to one. After that the machine holds on a little. */
    function give(y) { return y <= FAR ? y : FAR + (y - FAR) * 0.55; }

    function draw() {
      frame = 0;
      tab.style.transform = down ? "translateY(" + down + "px)" : "";
      next.style.transform = down ? "translateY(" + Math.min(0, down - tab.offsetHeight) + "px)" : "";
    }

    function rest(slowly) {
      from = null;
      down = 0;
      tab.classList.toggle("back", !!slowly && !still());
      next.classList.toggle("back", !!slowly && !still());
      cancelAnimationFrame(frame);
      draw();
    }

    tab.addEventListener("pointerdown", function (event) {
      if (event.button) return;
      // Caught on its way back: carry on from where it is now.
      const now = new DOMMatrixReadOnly(getComputedStyle(tab).transform).m42 || 0;
      from = { id: event.pointerId, y: event.clientY - now, x: event.clientX };
      dragged = now > 6;
      tab.classList.remove("back");
      next.classList.remove("back");
      tab.setPointerCapture(event.pointerId);
      down = now;
      draw();
    });
    tab.addEventListener("pointermove", function (event) {
      if (!from || event.pointerId !== from.id) return;
      down = give(Math.max(0, event.clientY - from.y));
      if (down > 6) dragged = true;
      if (!frame) frame = requestAnimationFrame(draw);
    });
    function end(event) {
      if (!from || event.pointerId !== from.id) return;
      const far = event.type === "pointerup" && down >= FAR;
      if (!far) return rest(true);
      from = null;
      cancelAnimationFrame(frame);
      draw();
      take();                    // from where it hangs now
    }
    tab.addEventListener("pointerup", end);
    tab.addEventListener("pointercancel", end);
    tab.addEventListener("click", function (event) {
      // The click that follows a drag has already been answered.
      if (dragged && event.detail) { dragged = false; return; }
      take();
    });
    return { rest: rest };
  }

  window.Line = { roll: roll, pull: pull };
})();
