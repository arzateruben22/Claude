/* The envelope that opens: one real flap, turned about its top edge.

     const envelope = Marchbank.fold(el, { paper, name, message, from, sign, open, onChange });
     envelope.open()  envelope.close()  envelope.toggle()  envelope.isOpen()

   Everything hangs on one number, `at`: milliseconds into the opening. Opening counts up, closing counts down, a finger
   on the flap sets it. So it can be stopped, turned round or taken hold of at any moment and never jumps.

     0 to 520     the flap goes over, and passes behind the card on the way
     440 to 800   the card comes up out of the pocket, as far as its words need
     800 to 1040  only for a long letter: the card is laid in front, so that all of it can be read
   Then the signature writes itself, once. */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank = root.Marchbank || {};
  const NS = "http://www.w3.org/2000/svg";
  const FLAP = 520, RISE = [440, 800], OUT = [800, 1040];
  const HINGE = 176, TALL = 236, TIP = 158, IN = 190, STAGE = 420;     // the drawing, 390 wide
  const CLEAR = 210, HIGHEST = 40, LOWEST = 96;                                    // down to CLEAR the card can be read over the pocket
  const REST = -74;                                                               // where it lies while it is closed
  const DOWN = [90, 560];                                                         // it makes room for its own flap

  function part(at, from, to) { return Math.max(0, Math.min(1, (at - from) / (to - from))); }

  function el(tag, name) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    node.append(...Array.prototype.slice.call(arguments, 2));
    return node;
  }
  function drawing(name, box, shapes) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", box);
    svg.setAttribute("class", name);
    svg.setAttribute("preserveAspectRatio", "none");
    shapes.forEach(function (one) {
      const path = document.createElementNS(NS, "path");
      Object.keys(one).forEach(function (key) { path.setAttribute(key, one[key]); });
      svg.append(path);
    });
    return svg;
  }
  const LINE = { fill: "none", stroke: "#15392c", "stroke-width": "1.2", "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round" };

  Marchbank.fold = function (place, options) {
    const o = options || {};
    const Kit = root.CoreKit;
    const ease = Kit.curve(.3, .7, .2, 1), settle = Kit.curve(.3, .7, .2, 1), smooth = Kit.curve(.4, 0, .2, 1);
    const still = Kit.still() || !(root.CSS && root.CSS.supports("backface-visibility", "hidden"));

    /* ---------- the drawing ---------- */

    const closed = "M0 0L366 0L196 150Q183 160 170 150Z", opened = "M0 158L366 158L196 8Q183 -2 170 8Z";
    const paper = function (name) { const node = el("span", name); node.dataset.paper = o.paper; return node; };
    const outside = el("div", "fold__face", drawing("", "0 0 366 158", [{ d: closed, fill: "#efeaf8" }, Object.assign({ d: closed }, LINE)]), el("div", "fold__shade fold__shade--down"));
    const inside = el("div", "fold__face fold__face--in", drawing("", "0 0 366 158", [{ d: opened, fill: "#efeaf8" }, Object.assign({ d: opened }, LINE)]), paper("fold__lining"), el("div", "fold__shade fold__shade--up"));
    const flap = el("div", "fold__flap", outside, inside);
    const name = el("p", "fold__name" + (String(o.name || "").length > 22 ? " is-long" : ""), String(o.name || ""));

    const words = el("p", "fold__words", String(o.message || ""));
    const card = el("div", "fold__card", words);
    let pen = null;
    if (o.sign && o.sign.length) {
      const svg = document.createElementNS(NS, "svg");
      pen = Marchbank.sign.draw(svg, o.sign);
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Signed by " + (o.from || "hand"));
      card.append(svg);
    } else if (o.from) card.append(el("p", "fold__from", String(o.from)));

    const envelope = el("div", "fold__envelope", el("div", "fold__back"), paper("fold__paper"), card,
      drawing("fold__pocket", "0 0 366 236", [{ d: "M0 0L183 140L366 0V236H0Z", fill: "#efeaf8" }, Object.assign({ d: "M0 0L183 140L366 0" }, LINE)]), name, flap);
    place.classList.add("fold");
    place.classList.toggle("is-fixed", still || !!o.fixed);
    place.replaceChildren(envelope);

    /* ---------- one number, and what it looks like ---------- */

    let hold = null, justHeld = false;
    let at = 0, aim = 0, frame = 0, before = 0, end = RISE[1], isOut = false, scale = 1, drift = 0, rise = HIGHEST, hasWritten = false;
    const shades = place.querySelectorAll(".fold__shade");

    function measure() {
      scale = envelope.offsetWidth / 390 || 1;
      card.style.minHeight = 222 * scale + "px";
      // How much of the card can be read above the pocket when it has come up.
      const last = card.lastElementChild;
      const need = last ? last.getBoundingClientRect().bottom - card.getBoundingClientRect().top : 0;
      isOut = need > (CLEAR - HIGHEST) * scale;
      rise = isOut ? HIGHEST : Math.max(HIGHEST, Math.min(LOWEST, CLEAR - need / scale));
      end = isOut ? OUT[1] : RISE[1];
    }

    function show() {
      const turn = ease(part(at, 0, FLAP)), up = ease(part(at, RISE[0], RISE[1])), out = isOut ? settle(part(at, OUT[0], OUT[1])) : 0;
      const angle = turn * 180, high = card.offsetHeight;
      flap.style.transform = "rotateX(" + angle.toFixed(2) + "deg)";
      flap.style.zIndex = angle > 90 ? 1 : 5;
      const dark = Math.sin(turn * Math.PI) * .18;
      shades.forEach(function (one) { one.style.opacity = dark.toFixed(3); });
      const front = Math.max(6 * scale, (STAGE * scale - high) / 2);
      const top = (IN - (IN - rise) * up) * scale;
      const y = top + (front - top) * out;
      card.style.transform = "translateY(" + y.toFixed(2) + "px)";
      card.style.zIndex = out > 0 ? 6 : 2;
      const below = out > 0 ? 0 : Math.max(0, y + high - (HINGE + TALL - 4) * scale);
      card.style.clipPath = below ? "inset(0 0 " + below.toFixed(1) + "px 0)" : "";
      name.style.opacity = out > 0 ? 0 : 1;
      const down = smooth(part(at, DOWN[0], DOWN[1]));
      // In the hand the envelope stays where it is. What it owes is made up for once it is let go.
      if (hold && hold.moved) drift = -REST * down * scale;
      envelope.style.transform = "translateY(" + (REST * (1 - down) * scale - drift).toFixed(2) + "px)";
      place.dataset.state = at <= 0 ? "closed" : at >= end ? "open" : "moving";
    }

    function tick(now) {
      const past = Math.min(40, now - before);
      before = now;
      at += aim > at ? past : -past * 1.3;
      drift = Math.abs(drift) < .5 ? 0 : drift * Math.pow(.86, past / 16);
      const over = aim ? at >= aim : at <= 0, there = over && !drift;
      if (over) at = aim;
      show();
      frame = there ? 0 : root.requestAnimationFrame(tick);
      if (there && aim && pen && !hasWritten) { hasWritten = true; pen.write(); }
    }
    function go(open, quiet) {
      measure();
      aim = open ? end : 0;
      if (pen && !hasWritten) { if (still || o.open) { hasWritten = true; pen.whole(); } else pen.blank(); }
      place.classList.toggle("is-open", open);
      if (still || quiet) { at = aim; show(); }
      else if (!frame) { before = performance.now(); frame = root.requestAnimationFrame(tick); }
      if (!quiet && o.onChange) o.onChange(open);
    }

    /* ---------- the flap in the hand ----------
       The tip goes where the finger goes: a finger at height y over the hinge holds the flap at acos(y / its length). */

    const grip = el("div", "fold__grip");
    envelope.append(grip);
    grip.addEventListener("pointerdown", function (event) {
      if (event.button || still || o.fixed) return;
      hold = { id: event.pointerId, y: event.clientY, moved: false };
      try { grip.setPointerCapture(event.pointerId); } catch (none) { /* a pointer made by a script */ }
    });
    grip.addEventListener("pointermove", function (event) {
      if (!hold || event.pointerId !== hold.id) return;
      if (!hold.moved && Math.abs(event.clientY - hold.y) < 6) return;
      if (!hold.moved) {
        hold.moved = true;
        const tip = Math.cos(ease(part(at, 0, FLAP)) * Math.PI) * TIP * scale;
        hold.off = tip - (hold.y - hinge());                 // the finger keeps the spot it took hold of
        root.cancelAnimationFrame(frame); frame = 0;
        if (pen && !hasWritten) pen.blank();
      }
      const y = event.clientY - hinge() + hold.off;
      const turn = Math.acos(Math.max(-1, Math.min(1, y / (TIP * scale)))) / Math.PI;
      at = turnedTo(turn);
      show();
    });
    function hinge() { return place.getBoundingClientRect().top + (HINGE + REST) * scale; }
    function turnedTo(turn) {                                 // which moment of the opening has the flap this far over
      let low = 0, high = 1;
      for (let i = 0; i < 18; i += 1) { const mid = (low + high) / 2; if (ease(mid) < turn) low = mid; else high = mid; }
      return low * FLAP;
    }
    function drop(event) {
      if (!hold || event.pointerId !== hold.id) return;
      justHeld = hold.moved;
      const over = hold.moved && ease(part(at, 0, FLAP)) > .4;
      const moved = hold.moved;
      hold = null;
      if (moved) go(over);
    }
    grip.addEventListener("pointerup", drop);
    grip.addEventListener("pointercancel", drop);
    envelope.addEventListener("click", function () { if (justHeld) { justHeld = false; return; } if (!o.fixed) go(!aim); });

    measure();
    go(still ? !o.fixed || !!o.open : !!o.open, true);
    const watch = new ResizeObserver(function () { if (!frame) { const was = at >= end; measure(); if (was && aim) at = aim = end; show(); } });
    watch.observe(place);
    document.fonts.load("italic 19px Rosarivo").then(function () { if (!frame) go(!!aim, true); }, function () {});

    return {
      open: function () { go(true); }, close: function () { go(false); }, toggle: function () { go(!aim); },
      isOpen: function () { return aim > 0; }, end: function () { watch.disconnect(); root.cancelAnimationFrame(frame); }
    };
  };
})(window);
