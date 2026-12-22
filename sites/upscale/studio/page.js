/* What is open on a page, and how it gets there. Both pages use it: the question, and the visits.

     const page = Studio.page(more)     more: what this page's block says besides booking, see block.js

   What is open right now is one plain object, the view, or null. Everything is drawn from it. Each step is one entry in the
   browser's history, so Back takes one step back. A view stands on the element with data-row="<at> <key>". */
(function () {
  "use strict";

  const Studio = window.Studio, el = Studio.el;
  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };
  const FRESH = { photo: null, day: null, days: 0, start: null, resourceId: null, taken: null, was: null, said: null, token: null };

  /* The steps that lead to a view. A service from the price list, and one they had before, start at the times. A finished
     booking stands alone: Back puts it away and never leads into the form it came from. */
  const PATHS = {
    ask: ["what", "when", "who", "pay"], cuts: ["what", "when", "who", "pay"], prices: ["when", "who", "pay"], past: ["when", "who", "pay"],
    visit: ["when", "sure"], wait: ["who", "pay"]
  };
  function steps(v) {
    if (!v) return [];
    const all = PATHS[v.at] || [], last = all.indexOf(v.step);
    return (last < 0 ? [v.step] : all.slice(0, last + 1)).map(function (step) { return Object.assign({}, v, { step: step }, step === "pay" ? {} : { token: v.step === "done" ? v.token : null }); });
  }

  Studio.page = function (more) {
    const wide = Studio.wide, panel = $("[data-panel]");
    let view = null, pressed = null;
    const page = { go: go, open: open, close: close, toggle: toggle, again: again, start: start, redraw: redraw, view: function () { return view; } };
    const block = Studio.block(page, more || {});

    // ------------------------------------------------------------ moving between views

    /* The page changes at once. The browser's history follows, one trip at a time. Going back to an earlier step goes one
       further and comes forward again, so that Forward never leads into something that is over. */
    let depth = (history.state && history.state.depth) || 0, trip = false;
    const mark = function (v) { return Object.assign({}, history.state, { view: v, depth: depth }); };
    function follow() {
      if (trip) return;
      const list = steps(view);
      // While something is open this script says where the page rests, not the browser's memory of it.
      history.scrollRestoration = view ? "manual" : "auto";
      if (list.length < depth) { trip = true; return history.go(Math.max(0, list.length - 1) - depth); }
      history.replaceState(mark(list[depth - 1] || null), "");
      list.slice(depth).forEach(function (one) { depth += 1; history.pushState(mark(one), ""); });
    }

    addEventListener("pagehide", function () { history.scrollRestoration = "auto"; });
    addEventListener("popstate", function (event) {
      if (!event.state) return;
      depth = event.state.depth || 0;
      if (trip) { trip = false; return follow(); }
      show(event.state.view || null);
    });

    /* Another service while a time was picked: the time comes along, and the block says whether it still fits. */
    function open(next, from) {
      const had = view && view.step !== "done" && view.at !== "visit" ? view.start || view.was : null;
      pressed = from || null;
      show(Object.assign({}, FRESH, { was: had }, next));
      follow();
    }
    function close() { show(null); follow(); }

    function toggle(event, next) {
      if (view && view.at === next.at && view.key === next.key) return close();
      open(next, event.currentTarget);
    }

    function go(change, how) {
      if (!view) return;
      const next = Object.assign({}, view, change);
      if (how && how.still) { view = next; return follow(); }
      show(next);
      follow();
    }

    function show(next) {
      const was = view, held = document.activeElement;
      // A row that has been taken off the page since has nothing to show.
      view = next && rowOf(next) && (next.at === "visit" || next.at === "mine" || Studio.service(next.id)) ? next : null;
      const same = was && view && was.at === view.at && was.key === view.key;
      const from = !was && view ? view.at === "cuts" ? $(".cut-go", rowOf(view)) : rowOf(view) : null;
      block.meet(view);
      Studio.slide(draw, { from: from, keep: function () { settle(was, same, held); } });
      if (was && !view && more && more.closed) more.closed(was);
    }

    /* Something the block was waiting for is here. Not under a finger: the button it is on would be gone before it lifts. */
    let down = false, due = false;
    function redraw() {
      if (down) { due = true; return; }
      Studio.slide(function () { draw(); hold(); }, { quiet: true });
    }
    addEventListener("pointerdown", function () { down = true; }, true);
    ["pointerup", "pointercancel"].forEach(function (name) {
      addEventListener(name, function () { down = false; if (due) setTimeout(function () { due = false; if (view && !down) redraw(); }); }, true);
    });
    function again() { if (view) redraw(); }

    // ------------------------------------------------------------ drawing

    const rowOf = function (v) { return $("[data-row='" + v.at + " " + v.key + "']"); };
    let held = "";

    function draw() {
      if (view && block.holds(view)) return;
      const row = view && rowOf(view), inside = document.activeElement && document.activeElement.closest("[data-body], [data-panel]");
      held = inside ? document.activeElement.dataset.key || "" : "";
      const last = $(".is-open");
      if (last) $$("[data-was-open]").forEach(function (one) { one.removeAttribute("data-was-open"); });
      if (last && !view) {
        const back = last.closest("[data-row]") || rowOf({ at: "cuts", key: last.dataset.cut });
        if (back) back.setAttribute("data-was-open", "");
      }

      $$("[data-row]").forEach(function (one) {
        const on = one === row;
        one.classList.toggle("is-open", on && !(view.at === "cuts"));
        one.classList.toggle("is-like", on && view.at === "cuts");
        $("button", one).setAttribute("aria-expanded", String(on));
      });
      const parts = view ? block.draw(view) : [];
      $$("[data-body]").forEach(function (one) { one.remove(); });
      panel.hidden = !(view && wide.matches);
      const later = !!view && view.step !== "what";
      panel.classList.toggle("is-later", later);
      $$(".answers > li").forEach(function (one) { one.classList.toggle("is-later", one === row && later); });
      if (!view) return panel.replaceChildren();
      if (wide.matches) return panel.replaceChildren(el("div", { class: "block" }, parts));
      panel.replaceChildren();
      const body = el("div", { class: "block", "data-body": true }, parts);
      if (view.at !== "cuts") return row.append(body);
      row.after(el("li", { class: "cut-open is-open", "data-body": true, "data-cut": view.key }, el("div", { class: "block" }, parts)));
    }

    function hold() {
      const node = held && $$("[data-body] [data-key], [data-panel] [data-key]").find(function (one) { return one.dataset.key === held; });
      if (node) node.focus({ preventScroll: true });
      return !!node;
    }

    const focusOn = function (node) { if (node) { if (!node.matches("a, button, input")) node.tabIndex = -1; node.focus({ preventScroll: true }); } };

    /* After a change: the keyboard goes to what is new, and the page no further than it takes to see it. */
    function settle(was, same) {
      if (!view) {
        const back = was && rowOf(was);
        if (back) { focusOn($("button", back)); reveal(back); }
        return;
      }
      const root = wide.matches ? panel : $(".is-open"), day = $(".day.is-on", root);
      if (same && was.step === view.step) {
        if (view.said && view.said !== was.said || view.taken && !was.taken) reveal($(".problem", root) || root);
        if (!hold()) focusOn($(".facts", root) || $("[data-head]", root));
        if (was.day !== view.day && day) reveal(day);
        return;
      }
      const time = same && was.step === "who" && view.step === "when" && $(".time[aria-pressed=true]", root);
      if (time) focusOn(time);
      else if (view.step !== "what") focusOn($("[data-head]", root));
      else if (wide.matches || view.at === "cuts") focusOn($("[data-title]", root));
      else focusOn($("button", rowOf(view)));
      if (wide.matches) panel.scrollTop = 0; else reveal(root);
    }

    /* Scrolls so that a thing is in view, with the row before it still showing. */
    function reveal(node) {
      const pane = panel.contains(node) ? panel : null, r = node.getBoundingClientRect(), room = pane ? 0 : 58;
      let by = 0;
      if (r.bottom > innerHeight - room) by = Math.min(r.bottom - innerHeight + room, r.top - room);
      else if (r.top < room) by = r.top - room;
      if (by < 0 && r.top >= room) by = 0;
      if (by) (pane || window).scrollBy({ top: by, behavior: "instant" });
    }

    // ------------------------------------------------------------ start

    /* Back from another page, or after a reload: what was open is open again. Back from the bank's own page the steps are
       not in the browser's history any more, so they are written into it again. */
    function start() {
      const before = history.state && history.state.view;
      if (Studio.returned) depth = 0;
      if (before && rowOf(before)) {
        view = before;
        block.meet(view);
        draw();
        if (Studio.returned) follow();
        return;
      }
      depth = 0;
      history.replaceState(mark(null), "");
    }

    wide.addEventListener("change", function () { block.unmount(); draw(); });
    document.addEventListener("keydown", function (event) { if (event.key === "Escape" && view) history.back(); });
    return page;
  };
})();
