/* The envelope that opens: one real flap, turned about its top edge. The paper, the card and the seal are the pictures of
   tools/desk.py; the lining is one of the four papers of style.css, seen through the flap.

     const envelope = Marchbank.fold(el, { paper, name, message, from, sign, open, onChange });
     envelope.open()  envelope.close()  envelope.toggle()  envelope.isOpen()

   Everything hangs on one number, `at`: milliseconds into the opening. Opening counts up, closing counts down, a finger
   on the flap sets it. So it can be stopped, turned round or taken hold of at any moment and never jumps.

     0 to 520     the flap goes over, and passes behind the card on the way
     440 to 800   the card comes up out of the pocket, as far as its words need
     800 to 1040  only for a long letter: the card is laid in front, so that all of it can be read
   Then the signature writes itself, once.
   An envelope that was just sent (fixed) gets its seal when it has closed. */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank = root.Marchbank || {};
  const FLAP = 520, RISE = [440, 800], OUT = [800, 1040];
  const HINGE = 176, TALL = 236, TIP = 148, IN = 190, STAGE = 420;     // the drawing, 390 wide
  const CLEAR = 187, HIGHEST = 30, LOWEST = 84;                                    // down to CLEAR the card can be read over the pocket
  const REST = -74;                                                               // where it lies while it is closed
  const DOWN = [90, 560];                                                         // it makes room for its own flap

  function part(at, from, to) { return Math.max(0, Math.min(1, (at - from) / (to - from))); }

  function el(tag, name) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    node.append(...Array.prototype.slice.call(arguments, 2));
    return node;
  }
  Marchbank.fold = function (place, options) {
    const o = options || {};
    const Kit = root.CoreKit;
    const ease = Kit.curve(.3, .7, .2, 1), settle = Kit.curve(.3, .7, .2, 1), smooth = Kit.curve(.4, 0, .2, 1);
    const still = Kit.still() || !(root.CSS && root.CSS.supports("backface-visibility", "hidden"));

    /* ---------- the drawing ---------- */

    const paper = function (name) { const node = el("span", name); node.dataset.paper = o.paper; return node; };
    const seal = el("i", "fold__seal");
    const outside = el("div", "fold__face", el("i", "fold__lid"), el("div", "fold__shade fold__shade--down"), seal);
    const inside = el("div", "fold__face fold__face--in", paper("fold__lining"), el("i", "fold__frame"), el("div", "fold__shade fold__shade--up"));
    const flap = el("div", "fold__flap", outside, inside);
    const name = el("p", "fold__name" + (String(o.name || "").length > 22 ? " is-long" : ""), String(o.name || ""));

    const words = el("p", "fold__words", String(o.message || ""));
    const card = el("div", "fold__card", words);
    let pen = null;
    if (o.sign && o.sign.length) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      pen = Marchbank.sign.draw(svg, o.sign);
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Signed by " + (o.from || "hand"));
      card.append(svg);
    } else if (o.from) card.append(el("p", "fold__from", String(o.from)));

    const envelope = el("div", "fold__envelope", el("div", "fold__back"), paper("fold__paper"), card, el("i", "fold__front"), name, flap);
    place.classList.add("fold");
    place.classList.toggle("is-fixed", still || !!o.fixed);
    if (o.fixed && o.open && !still) place.classList.add("is-unsealed");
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
      card.style.clipPath = below ? "inset(-24px -24px " + below.toFixed(1) + "px -24px)" : "";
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
      if (there && !aim && place.classList.contains("is-unsealed")) {
        place.classList.remove("is-unsealed");
        if (seal.animate) seal.animate([{ transform: "scale(1.55) rotate(-9deg)", opacity: 0 }, { transform: "scale(1.2) rotate(-3deg)", opacity: 1, offset: .45 }, { transform: "scale(.965)", offset: .8 }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.5,0,.6,1)" });
      }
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
