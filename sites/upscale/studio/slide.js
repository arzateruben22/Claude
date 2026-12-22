/* The olive block opens out of the row that was pressed, and slides to the next one.

     Studio.slide(change, how)    runs change() at once, then moves what is on the screen from where it was to where it is

   change() puts the page in its final state, so everything can be read and pressed from the first frame. The movement is
   laid on top with transform and clip-path, starts from wherever the last one had got to, and leaves nothing behind.

     how.from    the element that was pressed, for a block that was not there before
     how.quiet   nothing was pressed: something the block was waiting for has arrived
     how.keep    a function that scrolls the page to where it should rest, called right after change()

   On a phone the block is the row itself, grown. On a wide screen the row stays a row, and the block fills the right half.
   A flat sheet of the same olive (.wash) paints the ground in between, under the block and over the other rows. */
(function () {
  "use strict";

  const Studio = window.Studio, Kit = window.CoreKit;
  const wash = document.body.appendChild(Studio.el("div", { class: "wash", hidden: true }));
  const curve = Kit.curve(.2, .7, .2, 1), wide = matchMedia("(min-width: 56.25em)");
  const box = function (node) { const r = node.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  const mix = function (a, b, p) { return a + (b - a) * p; };
  let run = null;

  const open = function () { return document.querySelector(".is-open"); };
  const panel = function () { const node = document.querySelector("[data-panel]"); return node.hidden ? null : node; };

  /* Where the olive of the block, or of the row that is joined to it, is right now on the screen. */
  function painted() {
    if (run && run.real) return Object.assign({}, run.now, { top: run.now.top - scrollY });
    return open() ? box(open()) : null;
  }

  function stop() {
    if (!run) return;
    run.stop();
    run.touched.forEach(function (node) { node.style.transform = node.style.clipPath = node.style.transformOrigin = ""; });
    wash.hidden = true;
    run = null;
  }

  function paint(r) {
    run.now = Object.assign({}, r, { top: r.top + scrollY });
    wash.style.transform = "translate(" + r.left + "px," + run.now.top + "px) scale(" + r.width / 100 + "," + Math.max(0, r.height) / 100 + ")";
  }

  const words = function (node) { return node && node.querySelector("[data-words]"); };
  const type = function (node) { return parseFloat(getComputedStyle(node).fontSize); };

  Studio.slide = function (change, how) {
    how = how || {};
    // The half that is still opening goes on opening while its words change.
    if (Kit.still() || run && run.opening && how.quiet) { change(); if (how.keep) how.keep(); return; }

    const was = { olive: painted(), panel: panel() && box(panel()), rows: {}, wide: wide.matches };
    const from = how.from && box(how.from), said = !was.olive && words(how.from), spoke = said && { box: box(said), size: type(said) };
    document.querySelectorAll("[data-moves]").forEach(function (row) { was.rows[row.dataset.moves] = row.getBoundingClientRect().top; });
    stop();
    change();
    if (how.keep) how.keep();
    if (was.wide !== wide.matches) return;

    const done = wide.matches ? beside(was, from) : within(was, from, spoke);
    if (!done) return;
    const mine = run = { touched: done.touched, real: !!done.real, opening: !!done.opening, now: null, stop: function () {} };
    wash.hidden = false;
    done.step(0);
    run.stop = Kit.ease(done.ms, function (p) {
      if (run !== mine) return;                                // the curve can reach its end one frame before the clock does
      done.step(p);
      if (p === 1) stop();
    }, curve);
  };

  /* One column: the block is as wide as the page, and the rows make room for it. */
  function within(was, from, spoke) {
    const block = open(), there = block && box(block), rows = [];
    if (!block && !was.olive) return null;
    const first = !was.olive || !!block && (was.olive.top > innerHeight || was.olive.top + was.olive.height < 0);
    let start = first ? null : was.olive, end = there, grown = 0;
    if (block && first) {
      // It is born tall enough to show the name, the price and the time.
      const facts = block.querySelector(".facts, .row-facts"), born = facts ? facts.getBoundingClientRect().bottom - there.top + 14 : 0;
      start = from && from.width > there.width - 2 ? from : { left: there.left, top: there.top, width: there.width, height: 0 };
      grown = Math.max(0, Math.min(born, there.height) - start.height);
      start = Object.assign({}, start, { height: start.height + grown });
    }
    if (!block) {
      const row = document.querySelector("[data-was-open]"), r = row ? box(row) : was.olive;
      end = Object.assign({}, r, { height: 0 });
    }
    const away = block ? start.top - there.top : 0;
    document.querySelectorAll("[data-moves]").forEach(function (row) {
      const old = was.rows[row.dataset.moves];
      if (old === undefined || row === block) return;
      const now = row.getBoundingClientRect().top, inside = block && block.contains(row);
      let by = old - now - (inside ? away : 0);
      if (grown && !inside && old > start.top + 1) by += grown;
      if (Math.abs(by) > .5 && (now < innerHeight && now > -innerHeight || old < innerHeight && old > -innerHeight)) rows.push([row, by]);
    });
    const title = spoke && block && words(block), grow = title && { by: spoke.size / type(title), line: parseFloat(getComputedStyle(title).lineHeight) / 2 };
    if (grow && grow.by < 1) {
      grow.up = spoke.box.top + spoke.box.height / 2 - (box(title).top + grow.line) - away;
      if (Math.abs(grow.up) > 60) grow.up = 0;
      title.style.transformOrigin = "0 " + grow.line + "px";
    }
    return {
      ms: 300, real: true, touched: rows.map(function (r) { return r[0]; }).concat(block ? [block] : [], title ? [title] : []),
      step: function (p) {
        const top = mix(start.top, end.top, p), height = mix(start.height, end.height, p);
        rows.forEach(function (r) { r[0].style.transform = "translateY(" + r[1] * (1 - p) + "px)"; });
        if (block) {
          block.style.transform = "translateY(" + (top - there.top) + "px)";
          block.style.clipPath = "inset(0 0 " + Math.max(0, there.height - height) + "px 0)";
        }
        if (grow && grow.by < 1) title.style.transform = "translateY(" + grow.up * (1 - p) + "px) scale(" + mix(grow.by, 1, p) + ")";
        paint({ left: end.left, top: top, width: end.width, height: height });
      }
    };
  }

  /* Two halves: the row that was pressed keeps its place and is joined to the block beside it. */
  function beside(was, from) {
    const node = panel(), row = open(), there = node && box(node);
    if (node && !was.panel) {
      const band = from || { top: innerHeight / 2, height: 0 };
      const over = Math.max(0, band.top - there.top), under = Math.max(0, there.top + there.height - band.top - band.height);
      return {
        ms: 420, opening: true, touched: [node],
        step: function (p) {
          const title = node.querySelector("[data-title]");
          node.style.clipPath = "inset(" + over * (1 - p) + "px 0 " + under * (1 - p) + "px 0)";
          title.style.transformOrigin = "0 50%";
          title.style.transform = p === 1 ? "" : "scale(" + mix(.76, 1, p) + ")";
          paint({ left: 0, top: 0, width: 0, height: 0 });
        }
      };
    }
    if (!node && was.panel) {
      const back = document.querySelector("[data-was-open]"), r = back ? box(back) : was.panel, whole = was.panel;
      return {
        ms: 300, touched: [],
        step: function (p) { paint({ left: whole.left, width: whole.width, top: mix(whole.top, r.top + r.height / 2, p), height: mix(whole.height, 0, p) }); }
      };
    }
    if (node && row && was.olive) {
      const to = box(row), at = was.olive;
      if (Math.abs(to.top - at.top) < 1) return null;
      return {
        ms: 300, real: true, touched: [],
        step: function (p) { paint({ left: to.left, width: to.width, top: mix(at.top, to.top, p), height: mix(at.height, to.height, p) }); }
      };
    }
    return null;
  }

  Studio.wide = wide;
})();
