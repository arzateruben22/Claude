/* The same menu in the other language. A line runs across the page from the right. Every word it reaches is squeezed
   shut, first by the letters getting narrower and then flat, and opens again as the other word. Prices, squares and
   words that are the same in both languages are not touched.

     const turn = Turn.start(change)     change() puts the page in the other language, at once
     turn.to(1)                          run on to the new words       (a promise: true when they are the new ones)
     turn.to(0)                          run back to the old ones, from wherever it is
     turn.drag(x)                        hold the line at this point of the screen, for a finger
     turn.target                         where it is going
     Turn.button(node, { flip, done })   the language button: a tap runs the line across, a finger can pull it

   The page itself is in the new language from the first moment. What moves are copies of the words on top of it,
   and they are thrown away at the end. */
window.Turn = (function () {
  "use strict";

  const SHUT = 0.34;         // how far ahead of the line a word starts to close, as a part of the width
  const OPEN = 0.52;         // how far behind the line it is open again
  const NARROW = 0.8;        // how wide a word is with the narrowest letters (75), next to the normal ones (100)
  const WHOLE = 320;         // milliseconds for the full width

  function clamp(n) { return n < 0 ? 0 : n > 1 ? 1 : n; }

  /* Every word a visitor can see now, with its place on the screen. Prices are left alone, and so is what lies under
     the last row of the table while that is held at the bottom of the screen. */
  function wordsOnScreen() {
    const found = [];
    const foot = document.querySelector(".menu tfoot");
    const held = foot ? foot.getBoundingClientRect() : { top: Infinity, bottom: -Infinity };
    const range = document.createRange();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const high = window.innerHeight;
    let node;
    while ((node = walker.nextNode())) {
      if (!node.data.trim()) continue;
      const parent = node.parentElement;
      if (parent.closest(".vh, .room, .face b, .face i, .has .face:not(.on), .sq:not(.has) .on, .clock, script, noscript, .turn, [hidden]")) continue;
      const box = parent.getBoundingClientRect();
      if (box.bottom < 0 || box.top > high || box.width < 2) continue;
      if (box.bottom > held.top && box.top < held.bottom && !foot.contains(parent)) continue;
      const words = /\S+/g;
      let one;
      while ((one = words.exec(node.data))) {
        range.setStart(node, one.index);
        range.setEnd(node, one.index + one[0].length);
        const at = range.getBoundingClientRect();
        if (at.width < 1 || at.bottom < 0 || at.top > high) continue;
        found.push({ text: one[0], node: node, parent: parent, left: at.left, top: at.top, width: at.width, height: at.height });
      }
    }
    return found;
  }

  function placeOf(word) { return word.text + "|" + Math.round(word.left) + "|" + Math.round(word.top); }

  function dress(words) {
    const looks = new Map();
    words.forEach(function (word) {
      if (!looks.has(word.parent)) {
        const css = getComputedStyle(word.parent);
        looks.set(word.parent, { font: css.fontStyle + " " + css.fontWeight + " " + css.fontSize + " " + css.fontFamily, color: css.color,
          spacing: css.letterSpacing, line: css.textDecorationLine, offset: css.textUnderlineOffset, thick: css.textDecorationThickness, letters: /Truculenta/.test(css.fontFamily.split(",")[0]) ? parseFloat(css.fontStretch) || 100 : 0 });
      }
      word.look = looks.get(word.parent);
    });
  }

  function draw(layer, word) {
    const span = document.createElement("span");
    span.textContent = word.text;
    span.style.cssText = "left:" + (word.left + window.scrollX) + "px;top:" + (word.top + window.scrollY) + "px;width:" + word.width + "px;height:" + word.height + "px";
    span.style.font = word.look.font;
    span.style.lineHeight = word.height + "px";
    span.style.color = word.look.color;
    span.style.letterSpacing = word.look.spacing;
    if (word.look.line !== "none") {
      span.style.textDecorationLine = word.look.line;
      span.style.textUnderlineOffset = word.look.offset;
      span.style.textDecorationThickness = word.look.thick;
    }
    layer.appendChild(span);
    word.span = span;
    word.middle = word.left + word.width / 2;
    word.shown = -1;
  }

  function squeeze(word, open) {
    if (word.shown === open) return;
    word.shown = open;
    const own = word.look.letters;           // how wide the letters are now, 75 to 100. 0: this typeface can not get narrower
    const least = own ? 1 - (1 - NARROW) * (own - 75) / 25 : 1;
    if (own) word.span.style.fontStretch = (least < 1 ? 75 + (own - 75) * clamp((open - least) / (1 - least)) : own).toFixed(1) + "%";
    word.span.style.transform = "scaleX(" + (open < least ? open / least : 1) + ")";
  }

  function start(change) {
    const before = wordsOnScreen();
    dress(before);
    change();
    const after = wordsOnScreen();
    dress(after);

    // A line of text moves as one: when any of its words changed, all of them do.
    const old = new Set(before.map(placeOf));
    const changed = new Set(after.filter(function (word) { return !old.has(placeOf(word)); }).map(function (word) { return word.node; }));
    const same = new Set(after.filter(function (word) { return !changed.has(word.node); }).map(placeOf));
    const leaving = before.filter(function (word) { return !same.has(placeOf(word)); });
    const coming = after.filter(function (word) { return changed.has(word.node); });

    const layer = document.createElement("div");
    layer.className = "turn";
    layer.setAttribute("aria-hidden", "true");
    leaving.concat(coming).forEach(function (word) { draw(layer, word); });
    const covered = new Set(coming.map(function (word) { return word.parent; }));
    covered.forEach(function (parent) { parent.classList.add("is-turning"); });
    document.body.appendChild(layer);

    const wide = document.documentElement.clientWidth;
    const first = wide * (1 + SHUT);         // here every old word is open
    const last = -wide * OPEN;               // and here every new one
    let line = first;
    let frame = 0;
    let settle = null;
    let grip = null;

    function show(at) {
      line = at;
      leaving.forEach(function (word) { squeeze(word, clamp((line - word.middle) / (wide * SHUT))); });
      coming.forEach(function (word) { squeeze(word, clamp((word.middle - line) / (wide * OPEN))); });
    }

    function finish(isNew) {
      layer.remove();
      covered.forEach(function (parent) { parent.classList.remove("is-turning"); });
      if (settle) settle(isNew);
    }

    const turn = {
      target: 1,
      to: function (end) {
        cancelAnimationFrame(frame);
        turn.target = end;
        grip = null;
        const from = line;
        const goal = end ? last : first;
        const time = WHOLE * Math.abs(goal - from) / (first - last);
        const began = performance.now();
        const promise = new Promise(function (resolve) { settle = resolve; });
        (function step(now) {
          const part = time ? clamp((now - began) / time) : 1;
          show(from + (goal - from) * part);
          if (part < 1) frame = requestAnimationFrame(step);
          else finish(end === 1);
        })(began);
        return promise;
      },
      /* The line starts at the edge, not under the finger, and catches up with it in the first stretch. */
      drag: function (x) {
        cancelAnimationFrame(frame);
        if (!grip) grip = { x: x, gap: line - x };
        const caughtUp = clamp(Math.abs(grip.x - x) / (wide * 0.3));
        show(x + grip.gap * (1 - caughtUp));
      }
    };
    show(first);
    return turn;
  }

  /* A tap runs the change across the page. A finger that stays on the button and pulls to the left moves it by hand. */
  function button(node, how) {
    let turn = null;
    let hold = null;
    let isPulled = false;

    function run(end) {
      turn.to(end).then(function (isNew) {
        turn = null;
        if (!isNew) how.flip();
        how.done();
      });
    }

    node.addEventListener("click", function () {
      if (isPulled) { isPulled = false; return; }
      if (window.CoreKit.still()) { how.flip(); how.done(); return; }
      if (turn) return run(turn.target ? 0 : 1);
      turn = start(how.flip);
      run(1);
    });
    node.addEventListener("pointerdown", function (event) {
      isPulled = false;
      if (window.CoreKit.still() || event.button) return;
      hold = { id: event.pointerId, x: event.clientX, last: event.clientX, speed: 0 };
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener("pointermove", function (event) {
      if (!hold || event.pointerId !== hold.id) return;
      if (!isPulled && Math.abs(event.clientX - hold.x) < 8) return;
      if (!isPulled) {
        isPulled = true;
        if (!turn) turn = start(how.flip);
      }
      hold.speed = hold.speed * 0.6 + (event.clientX - hold.last) * 0.4;
      hold.last = event.clientX;
      if (turn) turn.drag(event.clientX);
    });
    ["pointerup", "pointercancel"].forEach(function (name) {
      node.addEventListener(name, function (event) {
        if (!hold || event.pointerId !== hold.id) return;
        const pulled = hold.x - event.clientX;
        const speed = hold.speed;
        hold = null;
        if (!isPulled || !turn) return;
        run(speed < -2 || (speed < 2 && pulled > window.innerWidth / 3) ? 1 : 0);
        // The click that follows a pull is not a second press.
        window.setTimeout(function () { isPulled = false; }, 0);
      });
    });
  }

  return { start: start, button: button };
})();
