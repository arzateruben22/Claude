/* The page. What is open right now is one plain object, "view" (block.js says what is in it), or null. Everything is drawn
   from it. Each step is one entry in the browser's history, so Back takes one step back. */
(function () {
  "use strict";

  const Studio = window.Studio, core = Studio.core, el = Studio.el;
  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };
  const wide = Studio.wide, panel = $("[data-panel]");
  const FRESH = { photo: null, day: null, days: 0, start: null, resourceId: null, taken: null };

  let view = null, pressed = null;
  const block = Studio.block({ go: go, open: open, close: close, again: function () { if (view && view.step === "when") redraw(); } });

  // ------------------------------------------------------------ moving between views

  /* The steps that lead to a view, first to last. A service from the price list starts at its times. */
  function steps(v) {
    if (!v) return [];
    const all = v.at === "prices" ? ["when", "who"] : ["what", "when", "who"];
    return all.slice(0, all.indexOf(v.step) + 1).map(function (step) { return Object.assign({}, v, { step: step }); });
  }

  /* The page changes at once. The browser's history follows, one trip at a time. */
  let depth = (history.state && history.state.depth) || 0, trip = false;
  function follow() {
    if (trip) return;
    const list = steps(view);
    if (list.length < depth) { trip = true; return history.go(list.length - depth); }
    history.replaceState({ view: list[depth - 1] || null, depth: depth }, "");
    list.slice(depth).forEach(function (one) { depth += 1; history.pushState({ view: one, depth: depth }, ""); });
  }

  addEventListener("popstate", function (event) {
    if (!event.state) return;
    depth = event.state.depth;
    if (trip) { trip = false; return follow(); }
    show(event.state.view);
  });

  function open(next, from) { pressed = from || null; show(Object.assign({}, FRESH, next)); follow(); }
  function close() { show(null); follow(); }

  function go(change, how) {
    const next = Object.assign({}, view, change);
    if (how && how.still) { view = next; return follow(); }
    show(next);
    follow();
  }

  function show(next) {
    const was = view, held = document.activeElement;
    // A service that has been taken off the list since has nothing to show.
    view = next && Studio.service(next.id) && rowOf(next) ? next : null;
    const same = was && view && was.at === view.at && was.key === view.key;
    const from = !was && view ? view.at === "cuts" ? $(".cut-go", rowOf(view)) : rowOf(view) : null;
    Studio.slide(draw, { from: from, keep: function () { settle(was, same, held); } });
  }

  /* Something the block was waiting for is here. */
  function redraw() { Studio.slide(function () { draw(); hold(); }, { quiet: true }); }

  // ------------------------------------------------------------ drawing

  const rowOf = function (v) { return $("[data-row='" + v.at + " " + v.key + "']"); };
  let held = "";

  function draw() {
    const row = view && rowOf(view), inside = document.activeElement && document.activeElement.closest("[data-body], [data-panel]");
    held = inside ? document.activeElement.dataset.key || "" : "";
    const last = $(".is-open");
    if (last) $$("[data-was-open]").forEach(function (one) { one.removeAttribute("data-was-open"); });
    if (last && !view) (last.closest("[data-row]") || rowOf({ at: "cuts", key: last.dataset.cut })).setAttribute("data-was-open", "");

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
  function settle(was, same, held) {
    if (!view) {
      const back = was && rowOf(was);
      if (back) { focusOn($("button", back)); reveal(back); }
      return;
    }
    const root = wide.matches ? panel : $(".is-open"), day = $(".day.is-on", root);
    if (same && was.step === view.step) {
      if (!hold()) focusOn($("[data-title]", root));
      if (was.day !== view.day && day) reveal(day);
      return;
    }
    const time = same && was.step === "who" && $(".time[aria-pressed=true]", root);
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

  // ------------------------------------------------------------ the page itself, from shop.js

  /* The question's answers are links to the price list until this script runs. */
  function setUpAnswers() {
    $("[data-answers]").replaceChildren(...Studio.answers().map(function (a) {
      return el("li", { "data-row": "ask " + a.id, "data-moves": "ask " + a.id },
        el("button", { type: "button", class: "row-go", "aria-expanded": "false", onclick: function (event) { toggle(event, { at: "ask", key: a.id, id: a.services[0], step: "what" }); } },
          el("span", { class: "row-words", "data-words": true }, a.label)),
        el("p", { class: "row-fact", "data-fact": a.services[0] }));
    }));
  }

  function toggle(event, next) {
    if (view && view.at === next.at && view.key === next.key) return close();
    open(next, event.currentTarget);
  }

  function setUpPrices() {
    $$("[data-price]").forEach(function (li) {
      const id = li.dataset.price;
      if (!Studio.service(id)) return li.remove();
      li.dataset.row = "prices " + id;
      li.dataset.moves = "prices " + id;
      const old = $(".row-go", li), button = el("button", { type: "button", class: "row-go", "aria-expanded": "false", onclick: function (event) { toggle(event, { at: "prices", key: id, id: id, step: "when" }); } });
      button.append(...old.childNodes);
      $(".row-words", button).dataset.words = "";
      old.replaceWith(button);
    });
    fill();
  }

  /* A price, a time or a name changed in the shop's console shows here at once. */
  function fill() {
    $$("[data-price]").forEach(function (li) {
      const s = Studio.service(li.dataset.price);
      if (!s) return li.remove();
      $(".row-words", li).replaceChildren(...Studio.name(s.name));
      $(".row-price", li).textContent = Studio.price(s);
      $(".row-time", li).textContent = Studio.long(s.minutes);
    });
    $$("[data-fact]").forEach(function (fact) {
      const s = Studio.service(fact.dataset.fact);
      fact.replaceChildren(...(s ? Studio.line(s).flat() : []));
    });
  }

  function setUpCuts() {
    const photos = core.shop.photos || [];
    if (!photos.length) return $("[data-cuts]").remove();
    $("[data-cuts-list]").replaceChildren(...photos.map(function (p) {
      return el("li", { class: "cut", "data-row": "cuts " + p.id, "data-moves": "cuts " + p.id },
        el("button", { type: "button", class: "cut-go", "aria-expanded": "false", onclick: function (event) {
          const id = p.options.find(Studio.service);
          if (id) toggle(event, { at: "cuts", key: p.id, id: id, step: "what", photo: p.id });
        } }, Studio.picture(p, "(min-width: 56.25em) 25vw, 50vw", { alt: "" }), el("span", { class: "cut-name" }, p.look)));
    }));
  }

  /* The service booked last on this phone, straight to its times. Otherwise the page that signs them in. */
  function setUpAgain() {
    $("[data-again]").addEventListener("click", function (event) {
      const last = Studio.service(core.recall("last"));
      if (!last || !Studio.canBook()) return;
      event.preventDefault();
      const a = Studio.answers().find(function (one) { return one.services[0] === last.id; });
      open(a ? { at: "ask", key: a.id, id: last.id, step: "when" } : { at: "prices", key: last.id, id: last.id, step: "when" });
    });
  }

  function drawVisit() {
    const s = core.shop, facts = [], groups = [];
    window.CoreEngine.week(s).forEach(function (day) {
      const same = groups.find(function (g) { return g.text === day.text; });
      if (same) same.days.push(day); else groups.push({ text: day.text, days: [day], open: day.ranges.length > 0 });
    });
    const where = s.address && [s.address.line1, s.address.line2, s.address.city, [s.address.region, s.address.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    if (where) facts.push(el("p", { class: "where" }, where));
    if (Studio.canBook() && groups.some(function (g) { return g.open; })) {
      facts.push(el("dl", { class: "hours" }, groups.sort(function (a, b) { return b.open - a.open; }).map(function (g) {
        const run = g.days.length > 2 && g.days.every(function (d, i) { return !i || d.dow === g.days[i - 1].dow + 1; }), names = g.days.map(function (d) { return d.name; });
        return el("div", {}, el("dt", {}, run ? names[0] + " to " + names[names.length - 1] : names.join(" and ")), el("dd", {}, g.text));
      })), Studio.sampleTimes());
    }
    const links = [s.mapsUrl && ["Directions", s.mapsUrl], s.phone && ["Call " + (s.phoneLabel || s.phone), "tel:" + s.phone], s.email && [s.email, "mailto:" + s.email],
      s.instagram && ["Instagram", "https://instagram.com/" + s.instagram]].filter(Boolean);
    if (links.length) facts.push(el("p", { class: "foot-words" }, links.map(function (l) { return el("a", { class: "word", href: l[1], rel: "noopener" }, l[0]); })));
    [s.parking, s.walkIns].filter(Boolean).forEach(function (text) { facts.push(el("p", {}, text)); });
    $("[data-visit]").replaceChildren(...facts.filter(Boolean));
    $("#visit").hidden = !facts.length;
    $$("[data-visit-name]").forEach(function (node) { node.textContent = where ? "Find us" : "Hours"; if (node.tagName === "A") node.hidden = !facts.length; });
  }

  // ------------------------------------------------------------ start

  setUpAnswers();
  setUpPrices();
  setUpCuts();
  setUpAgain();
  drawVisit();

  // Back from another page, or after a reload: what was open is open again.
  if (history.state && history.state.view) { view = history.state.view; draw(); }
  else history.replaceState({ view: null, depth: 0 }, "");
  if (!view) depth = 0;

  wide.addEventListener("change", draw);
  document.addEventListener("keydown", function (event) { if (event.key === "Escape" && view) history.back(); });
  core.on("catalog", function () { fill(); drawVisit(); if (view) redraw(); });
  core.ready();
})();
