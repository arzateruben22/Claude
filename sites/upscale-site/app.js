/* The page. What is open right now is one plain object, "view", and everything is drawn from it.

     view = { jump: section id | null,                          a link on this page was followed there
              sheet: { kind: "pick", id } | null,               which of the five answers is open
              look: photo id | null,                            the picture at full size
              book: { at: "feature" | "sheet" | "prices", id, ... } | null }     where a service is being booked. The rest is in booking.js

   Each thing that is open is one step in the browser's history, so Back closes one at a time. */
(function () {
  "use strict";

  const Cut = window.Cut, core = Cut.core, el = Cut.el;
  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };
  let soon = {}, near = false;                  // the next free time of each service, once somebody can see it
  const NOTHING = { jump: null, sheet: null, look: null, book: null };

  const sheet = $("[data-sheet]"), look = $("[data-look]"), stage = $("[data-stage]"), chart = $("[data-chart]");
  const photos = core.shop.photos || [];
  let on = photos[0] || null;                   // the cut that stands on the stage. It is not a step in the history: the chart is always there
  let view = NOTHING, drawn = {}, blocks = {}, jumper = null;     // jumper: the link that was followed

  // ------------------------------------------------------------ moving between views

  const withStep = function (v, name) { return v.book ? Object.assign({}, v, { book: Cut.step(v.book, name) }) : v; };
  const trail = Cut.trail({
    start: NOTHING,
    depth: function (v) { return (v.jump ? 1 : 0) + (v.sheet ? 1 : 0) + (v.look ? 1 : 0) + (v.book ? Cut.steps(v.book) : 0); },
    show: function (next, how) { show(next, how); },
    under: function (next) { return Cut.steps(next.book) > 1 ? withStep(next, "when") : Object.assign({}, next, { book: null }); },
    // The time that was just picked is still marked when they come back to the times.
    leaving: function (now, next) {
      const same = now.book && next.book && now.book.id === next.book.id;
      return same ? Object.assign({}, now, { book: Cut.step(next.book, now.book.step) }) : now;
    }
  });
  const go = trail.go;

  function show(next, how) {
    const was = view, carry = [];
    if (was.look !== next.look && !(was.look && next.look)) {
      const id = was.look || next.look, small = function () { return placeOf(id); }, big = function () { return $(".look-photo img", look); };
      carry.push(["cut", was.look ? big : small, was.look ? small : big]);
    }
    if (how && how.from && next.book && next.book.step === "who") carry.push(["time", how.from, function () { return $("[data-chosen]"); }]);
    const change = function () { view = next; draw(); settle(was, how); };
    if (carry.length) window.CoreKit.swap(change, carry); else change();
  }

  /* Where a photo sits on the page: on the stage, or in the chart. */
  function placeOf(id) {
    return on && on.id === id ? $(".stage-head img", stage) : $("[data-cut='" + id + "'] img", chart);
  }

  /* After a change: the keyboard and the screen go to what is new, and no further than needed. */
  function settle(was, how) {
    const book = view.book;
    if (how && how.still) return;                 // another cut was picked: the keyboard stays on the chart
    if (how && how.to) return land(how.to);
    if (view.look) { if (!was.look) $(".look-close", look).focus({ preventScroll: true }); return; }
    if (was.look) {
      const place = placeOf(was.look), button = place && place.closest("button");
      if (button) { button.focus({ preventScroll: true }); if (!book) Cut.reveal(button); }
      if (!book) return;
    }
    if (book && (!was.book || was.book.id !== book.id || was.book.at !== book.at || was.book.step !== book.step)) {
      const root = blocks[book.at].root, start = root.closest("[data-row]") || root;
      const target = $("[data-booked]", root) || $("[data-chosen]", root) || $("[data-head]", root);
      if (book.at !== "prices" || book.step !== "when" || book.again) focusOn(target);
      return Cut.reveal(start, book.step === "done");
    }
    if (!book && was.book) {
      const back = $(was.book.at === "prices" ? "[data-row='" + was.book.id + "'] button" : "[data-times='" + was.book.id + "'][data-at='" + was.book.at + "']");
      if (back) { back.focus({ preventScroll: true }); Cut.reveal(back); }
    }
    if (view.sheet && (!was.sheet || was.sheet.id !== view.sheet.id)) Cut.reveal($(".answer", sheet));
    if (!view.sheet && was.sheet) { const from = opener(was.sheet); if (from) { from.focus({ preventScroll: true }); Cut.reveal(from); } }
    // Back from a section: the browser puts the page where it was, and the keyboard is on the link again.
    if (!view.jump && was.jump && jumper) jumper.focus({ preventScroll: true });
  }

  /* To a part of this page. It is one step in the history, whichever link was followed last, so Back returns to where they were. */
  function jump(id, from) {
    if (!view.jump) jumper = from;
    if (id === "top") return view.jump ? go(Object.assign({}, view, { jump: null }), { to: id }) : land(id);
    go(Object.assign({}, view, { jump: id }), { to: id });
  }
  function land(id) {
    const to = document.getElementById(id);
    focusOn(id === "top" ? $("h1") : $("h2", to));
    // The browser puts the page where it was first, just after a step back.
    if (id === "top") setTimeout(function () { scrollTo({ top: 0, behavior: window.CoreKit.still() ? "auto" : "smooth" }); }, 80); else Cut.reveal(to, true);
  }

  function focusOn(node) { node.tabIndex = -1; node.focus({ preventScroll: true }); }

  // ------------------------------------------------------------ drawing

  function draw() {
    if (on) part("feature", $("[data-feature-options]"), [on.id, options(on.options)], drawFeature);
    drawSheet();
    drawPrices();
    drawLook();
    // From the moment a time is picked, the other service and the word about it are out of the way.
    const deep = view.book && view.book.step !== "when" ? view.book.at : "";
    if (on) {
      $("[data-feature-options]").classList.toggle("is-deep", deep === "feature");
      stage.classList.toggle("is-booking", !!view.book && view.book.at === "feature");
    }
    sheet.classList.toggle("is-deep", deep === "sheet");
  }

  /* Draws one part again only when what it shows has changed. */
  function part(name, host, facts, run) {
    const key = JSON.stringify([facts, view.book && view.book.at === name ? view.book : null]);
    if (!host || drawn[name] === key) return false;
    drawn[name] = key;
    // A new day or a photo taken off stays inside the block that is there: nothing around it is touched.
    // Nor is a payment that is under way, whatever changes in the shop meanwhile.
    if (blocks[name] && view.book && view.book.at === name && blocks[name].id === view.book.id && (blocks[name].facts === JSON.stringify(facts) || ["pay", "done"].includes(view.book.step))) {
      blocks[name].draw(view.book);
      return false;
    }
    endBlock(name);
    run(host);
    if (blocks[name]) blocks[name].facts = JSON.stringify(facts);
    return true;
  }

  function endBlock(name) { if (blocks[name]) { blocks[name].destroy(); delete blocks[name]; } }

  const options = function (ids) { return ids.map(Cut.service).filter(Boolean); };

  /* The services that could make a cut: each a row with its price, or the block where it is being booked. */
  function rows(list, at, photo, asks) {
    const bookable = Cut.canBook();
    return el("ul", { class: "opts" }, list.map(function (s, i) {
      if (view.book && view.book.at === at && view.book.id === s.id) {
        const li = el("li", { class: "opt opt--open" });
        open(at, li);
        return li;
      }
      return el("li", { class: "opt" + (i || asks ? "" : " opt--first") },
        el("p", { class: "opt-name" }, asks && asks[i] ? el("span", { class: "opt-ask" }, asks[i]) : null, Cut.name(at === "feature" && s.short || s.name), el("small", {}, Cut.long(s.minutes))),
        el("p", { class: "opt-price" }, Cut.price(s)),
        bookable ? el("button", {
          type: "button", class: "opt-go", "data-times": s.id, "data-at": at, "aria-label": "See times for " + s.name + (at === "feature" && soon[s.id] ? ", next free " + soon[s.id] : ""),
          onclick: function () { start(at, s.id, photo); }
        }, at === "feature" ? soonest(s.id) : "See times") : null);
    }));
  }

  /* Opens the times of a service in the row it was pressed in. From the picture at full size, that is where the photo lives on the page.
     A time that was picked for another service goes along: the block says whether it still fits. */
  function start(at, id, photo, again, section) {
    Cut.settled();
    const next = Object.assign({}, view, { look: null, jump: section || view.jump });
    if (at === "look") { at = "feature"; put(Cut.photo(photo)); }
    const old = view.book && view.book.step !== "done" ? view.book : {};
    next.book = Object.assign(Cut.fresh(id, { photo: photo, was: old.start || old.was || null, again: again || null }), { at: at });
    go(next);
  }

  function open(at, host) {
    const block = Cut.booking(host, {
      go: function (change, from) {
        // Going back to the times is one step back, with the choice as it is now.
        go(Object.assign({}, view, { book: Object.assign({}, view.book, change) }), { from: from });
      },
      close: function () { go(Object.assign({}, view, { book: null })); },
      other: function () { go(Object.assign({}, view, { book: null, jump: "prices" }), { to: "prices" }); }
    });
    block.id = view.book.id;
    blocks[at] = block;
    block.draw(view.book);
    if (!drawn.quiet) requestAnimationFrame(function () { if (block.root.isConnected) Cut.grow(block.root); });
  }

  const differ = function (list) { const text = list.length > 1 ? Cut.difference(list[0], list[1]) : ""; return text ? el("p", { class: "differ" }, text) : null; };

  function drawFeature(host) {
    const list = options(on.options);
    host.replaceChildren(rows(list, "feature", on.id), ...[differ(list), on.note ? el("p", { class: "differ differ--note" }, on.note) : null].filter(Boolean));
  }

  // ------------------------------------------------------------ the stage and the chart

  /* Another cut on the stage. What is being booked for the last one is put away first, unless the bank is checking a card. */
  function stand(id) {
    const p = Cut.photo(id);
    if (!p || p === on) return;
    if (view.book && view.book.at === "feature") {
      if (blocks.feature.stay()) return;
      Cut.settled();
      put(p);
      return go(Object.assign({}, view, { book: null }), { still: true });
    }
    put(p);
    draw();
  }

  /* The name stands on both sides of the head, set as large as its longest word allows. */
  function put(p) {
    if (!p || p === on) return;
    on = p;
    const sides = p.sides || [p.look, ""], set = Cut.measure(p);
    const name = $("[data-name]", stage), head = $(".stage-head", stage), old = $("img:not(.was)", head);
    Object.keys(set).forEach(function (key) { stage.style.setProperty(key, set[key]); });
    name.replaceChildren(el("span", { class: "side" }, el("span", {}, sides[0])), " ", p.look.includes("+") ? el("span", { class: "unseen" }, "+") : "", " ", el("span", { class: "side side--right" }, el("span", {}, sides[1])));
    $$("[data-ask]", stage).forEach(function (line) { line.textContent = "Ask for: " + p.finish; });
    head.setAttribute("aria-label", "See the whole photo: " + p.look);
    $$("[data-cut]", chart).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.cut === p.id)); });
    const mine = $("[data-cut='" + p.id + "']", chart), row = chart.parentNode;
    if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: mine.offsetLeft - (row.clientWidth - mine.offsetWidth) / 2, behavior: window.CoreKit.still() ? "auto" : "smooth" });
    // The last head goes down behind the line, and the next one comes up from it as soon as its picture is in.
    const next = Cut.bust(p, "(min-width: 64rem) 56vw, 90vw", { alt: "" });
    const swap = function () {
      if (on !== p) return;
      $$("img", head).forEach(function (img) { if (img !== old) img.remove(); });
      stage.classList.remove("is-new");
      void stage.offsetWidth;
      stage.classList.add("is-new");
      old.classList.add("was");
      old.addEventListener("animationend", function () { old.remove(); }, { once: true });
      if (window.CoreKit.still()) old.remove();
      head.append(next);
    };
    next.decode().then(swap, swap);
    near = true;
    nextTimes();
  }

  function setUpChart() {
    if (!photos.length) { stage.remove(); return chart.parentNode.remove(); }
    chart.replaceChildren(...photos.map(function (p) {
      const mine = $("[data-cut='" + p.id + "']", chart);
      if (mine) return mine.closest("li");
      return el("li", {}, el("button", { type: "button", class: "chart-go", "data-cut": p.id, "aria-pressed": "false" },
        el("span", { class: "chart-pic" }, Cut.bust(p, "(min-width: 64rem) 11vw, 6rem", { alt: "" })), el("span", { class: "chart-name" }, el("b", {}, Cut.frameNumber(p)), " ", p.look)));
    }));
    const load = function (event) { const b = event.target.closest("[data-cut]"); if (b) Cut.bust(Cut.photo(b.dataset.cut), "(min-width: 64rem) 56vw, 90vw"); };
    chart.addEventListener("click", function (event) { const b = event.target.closest("[data-cut]"); if (b) stand(b.dataset.cut); });
    chart.addEventListener("pointerover", load);
    chart.addEventListener("focusin", load);
    // A finger across the head turns to the one beside it.
    const head = $(".stage-cut", stage), beside = function (by) { stand(photos[(photos.indexOf(on) + by + photos.length) % photos.length].id); };
    let from = null;
    head.addEventListener("touchstart", function (event) { from = event.touches.length === 1 ? [event.touches[0].clientX, event.touches[0].clientY] : null; }, { passive: true });
    head.addEventListener("touchend", function (event) {
      if (!from) return;
      const x = event.changedTouches[0].clientX - from[0], y = event.changedTouches[0].clientY - from[1];
      if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.4) beside(x < 0 ? 1 : -1);
    }, { passive: true });
  }

  // ------------------------------------------------------------ not sure which one

  const opener = function (s) { return $("[data-pick='" + s.id + "']", sheet); };

  function drawSheet() {
    const open = view.sheet, old = $(".answer", sheet), from = open && opener(open);
    $$("[data-pick]", sheet).forEach(function (b) { b.setAttribute("aria-expanded", String(b === from)); });
    part("sheet", sheet, open && [open, options(pickOf(open.id).services)], function () {
      if (old) old.remove();
      if (!open) return;
      const answer = pickAnswer(pickOf(open.id));
      sheet.append(answer);
      if (!old && !(view.book && view.book.at === "sheet")) Cut.grow($(".answer-in", answer));
    });
  }

  const unchecked = function () { return core.shop.preview ? el("p", { class: "aside" }, "Description not checked by the barber yet.") : null; };
  const word = function (text, run) { return el("button", { type: "button", class: "word", onclick: run }, text); };
  const closeSheet = function () { Cut.settled(); go(Object.assign({}, view, { sheet: null, book: view.book && view.book.at === "sheet" ? null : view.book })); };

  const pickOf = function (id) { return core.shop.picker.find(function (one) { return one.id === id; }); };

  function pickAnswer(one) {
    const list = options(one.services), more = one.more.filter(function (m) { return Cut.service(m[0]); });
    return el("li", { class: "answer paper" }, el("div", { class: "answer-in" },
      el("div", { class: "answer-what" }, el("h3", { class: "answer-name" }, one.label), el("p", { class: "words" }, view.book && view.book.at === "sheet" ? null : word("Close", closeSheet))),
      el("div", { class: "answer-how" }, rows(list, "sheet", null), differ(list),
        more.length ? rows(more.map(function (m) { return Cut.service(m[0]); }), "sheet", null, more.map(function (m) { return m[1]; })) : null)));
  }

  sheet.addEventListener("click", function (event) {
    const button = event.target.closest("[data-pick]");
    if (!button) return;
    if (view.sheet && view.sheet.id === button.dataset.pick) return closeSheet();
    Cut.settled();
    go(Object.assign({}, view, { sheet: { kind: "pick", id: button.dataset.pick }, book: view.book && view.book.at === "sheet" ? null : view.book }));
  });

  // ------------------------------------------------------------ the picture at full size

  function drawLook() {
    const key = view.look;
    if (drawn.look === key) return;
    drawn.look = key;
    if (!key) { if (look.open) look.close(); return look.replaceChildren(); }
    const p = Cut.photo(key), list = options(p.options), seen = photos;
    const at = seen.indexOf(p), had = document.activeElement && document.activeElement.dataset.step;
    const step = function (by, text) {
      return el("button", { type: "button", class: "look-step", "data-step": by, onclick: function () { turn(by); } }, text);
    };
    look.replaceChildren(
      el("button", { type: "button", class: "look-close", "aria-label": "Close", onclick: shutLook }),
      el("div", { class: "look-photo" }, Cut.picture(p, "(min-width: 56rem) 50vw, 100vw")),
      el("div", { class: "look-side" },
        el("div", { class: "look-steps" }, step(-1, "Previous"), el("p", { "aria-live": "polite" }, at + 1 + " of " + seen.length), step(1, "Next")),
        el("h2", { class: "look-name", id: "look-name", "aria-live": "polite" }, p.look),
        el("p", { class: "ask" }, "Ask for: " + p.finish),
        unchecked(),
        rows(list, "look", p.id), differ(list), p.note ? el("p", { class: "differ" }, p.note) : null));
    if (!look.open) look.showModal();
    if (had) $("[data-step='" + had + "']", look).focus({ preventScroll: true });
    else if (!look.contains(document.activeElement)) $(".look-close", look).focus({ preventScroll: true });
    // The neighbors are ready before they are asked for.
    [at + 1, at - 1].forEach(function (i) { Cut.picture(seen[(i + seen.length) % seen.length], "(min-width: 56rem) 50vw, 100vw"); });
  }

  function turn(by) {
    const seen = photos;
    const at = seen.findIndex(function (one) { return one.id === view.look; });
    go(Object.assign({}, view, { look: seen[(at + by + seen.length) % seen.length].id }));
  }

  const shutLook = function () { Cut.settled(); history.back(); };
  look.addEventListener("cancel", function (event) { event.preventDefault(); shutLook(); });
  look.addEventListener("keydown", function (event) {
    if (event.key === "ArrowRight") turn(1);
    if (event.key === "ArrowLeft") turn(-1);
  });

  // ------------------------------------------------------------ prices

  function drawPrices() {
    $$("[data-row]").forEach(function (row) {
      const s = Cut.service(row.dataset.row), open = !!(view.book && view.book.at === "prices" && view.book.id === s.id);
      row.classList.toggle("is-open", open);
      $("button", row).setAttribute("aria-expanded", String(open));
      $(".row-do", row).replaceChildren(...(open ? ["Close"] : !Cut.canBook() ? ["More"] : soon[s.id] ? [el("span", { class: "unseen" }, "Next free "), soon[s.id]] : ["Times"]));
    });
    const book = view.book && view.book.at === "prices" ? view.book : null, row = book && $("[data-row='" + book.id + "']");
    part("prices", $("[data-prices]"), book && Cut.service(book.id), function () { if (row) open("prices", $(".row-more", row)); });
    $$(".row-more").forEach(function (more) { more.hidden = !more.children.length; });
    if (row && row.closest("details")) row.closest("details").open = true;
    if (book) drawMade(book.id);
  }

  /* The word in a price row is the next free time of that service, once the list is on the screen. Until then: Times. */
  let looking = false;
  /* On the stage the button says the time itself. */
  function soonest(id) {
    const text = soon[id], gap = text ? text.indexOf("\u00a0") : 0;
    return text ? [el("span", { class: "opt-day" }, text.slice(0, gap)), " ", text.slice(gap + 1)] : ["See times"];
  }

  async function nextTimes() {
    if (looking || !near || !Cut.canBook()) return;
    looking = true;
    const found = {};
    for (const row of $$("[data-row]")) {
      const answer = await core.next({ lines: [{ id: row.dataset.row }], count: 1, scan: 14 }).catch(function () { return {}; }), slot = answer.ok && answer.slots[0];
      if (slot) {
        const day = core.time.parts(slot.start).date, today = core.time.today(), words = core.time.label(slot.start, "day");
        found[row.dataset.row] = (day === today ? "Today" : day < core.time.addDays(today, 7) ? words.split(", ")[0] : words.split(", ")[1]) + "\u00a0" + core.time.label(slot.start, "time");
      }
      await new Promise(function (done) { setTimeout(done); });
    }
    const had = JSON.stringify(soon);
    soon = found;
    looking = false;
    drawPrices();
    if (JSON.stringify(soon) === had) return;
    $$("[data-at='feature'][data-times]").forEach(function (b) {
      if (!soon[b.dataset.times]) return;
      b.replaceChildren(...soonest(b.dataset.times));
      b.setAttribute("aria-label", "See times for " + Cut.service(b.dataset.times).name + ", next free " + soon[b.dataset.times]);
    });
  }

  /* Beside the list, where there is room: a cut of the shop's that this service makes. A service without a photo has nothing there. */
  const madeBy = function (id) {
    const plain = photos.filter(function (p) { return !p.note; });
    return plain.find(function (p) { return p.shopTile === id; }) || plain.find(function (p) { return p.options[0] === id; }) || plain.find(function (p) { return p.options.includes(id); });
  };
  function drawMade(id) {
    const host = $("[data-made]"), p = madeBy(id), s = Cut.service(id);
    if (!s || host.dataset.id === id) return;
    host.dataset.id = id;
    if (!p) return host.replaceChildren();
    const same = $(".made-go", host);
    if (same && same.dataset.photo === p.id) return $(".made-as", host).replaceChildren("Booked as ", ...Cut.name(s.name));
    host.replaceChildren(el("button", { type: "button", class: "made-go", "data-photo": p.id, "aria-label": "See " + p.look + " bigger", onclick: function () { go(Object.assign({}, view, { look: p.id })); } },
      el("span", { class: "chart-pic" }, Cut.bust(p, "316px", { alt: "", loading: "lazy" })), el("span", { class: "chart-name" }, p.look)),
      el("p", { class: "made-as" }, "Booked as ", Cut.name(s.name)));
  }

  function setUpPrices() {
    $$("[data-row]").forEach(function (row) {
      const s = Cut.service(row.dataset.row);
      if (!s) return row.remove();
      $(".row-more", row).replaceChildren();
      $("button", row).addEventListener("click", function () {
        const mine = view.book && view.book.at === "prices" && view.book.id === s.id;
        if (mine && blocks.prices.stay()) return;
        if (mine) { Cut.settled(); go(Object.assign({}, view, { book: null })); } else start("prices", s.id, null);
      });
      ["pointerenter", "focusin"].forEach(function (when) { row.addEventListener(when, function () { if (!view.book || view.book.at !== "prices") drawMade(s.id); }); });
    });
    $("[data-closed]").hidden = Cut.canBook();
    $("[data-sample-times]").hidden = !core.sample.includes("hours");
    $("[data-no-address]").hidden = !!core.shop.address;
    $("[data-city]").textContent = core.shop.address ? ", " + core.shop.address.city : "";
    const first = $("[data-row]");
    if (first) drawMade(first.dataset.row);
    new IntersectionObserver(function (seen) { if (!near && seen[0].isIntersecting) { near = true; core.ready().then(nextTimes); } }, { rootMargin: "200px" }).observe($("#prices"));
  }

  /* Someone who booked on this phone sees it at the top of the page. index.html draws it on the first frame, from what is
     kept here; this asks the shop whether it still stands. */
  function drawNext() {
    const next = Cut.kept(), line = $("[data-next]");
    line.hidden = !next;
    document.documentElement.classList.toggle("has-next", !!next);
    if (!next) return;
    line.href = core.shop.links.manage + "#m=" + next.token;
    $("[data-next-when]").textContent = next.words;
  }
  async function checkNext() {
    const next = Cut.kept();
    drawNext();
    if (!next) return;
    const now = await core.manage.get(next.token);
    if (!now.ok) { if (["server", "rate_limited"].includes(now.error.code)) return; Cut.drop(next.token); }
    else if (["confirmed", "arrived"].includes(now.booking.status)) Cut.keep(now.booking, next.token);
    else Cut.drop(next.token);
    if ((Cut.kept() || {}).token === next.token) drawNext(); else checkNext();
  }

  /* A price, a time or a name changed in the shop's console shows here at once. */
  function fill() {
    $$("[data-row]").forEach(function (row) {
      const s = Cut.service(row.dataset.row);
      if (!s) return row.remove();
      $(".row-name", row).replaceChildren(...Cut.name(s.name));
      $(".row-time", row).textContent = Cut.long(s.minutes);
      $(".row-price", row).textContent = Cut.price(s);
    });
    $$("[data-group]").forEach(function (group) {
      const inside = $$("[data-row]", group).map(function (row) { return Cut.service(row.dataset.row); }), from = $("[data-from]", group);
      group.hidden = !inside.length;
      if (!from || !inside.length) return;
      const paid = inside.filter(function (s) { return s.priceCents > 0; }).sort(function (a, b) { return a.priceCents - b.priceCents; });
      from.textContent = paid.length ? "From " + Cut.price(paid[0]) : Cut.price(inside[0]);
    });
  }

  /* Book, in the bar: straight to the times of the service booked last on this phone, or to the list. */
  async function bookNow(button) {
    const me = await Cut.me(), mine = me && me.past.find(function (v) { return v.status === "done" && Cut.service(v.lines[0].id); });
    const last = Cut.service(mine ? mine.lines[0].id : core.recall("last"));
    if (!last || !Cut.canBook()) return jump("prices", button);
    if (!view.jump) jumper = button;
    start("prices", last.id, null, mine ? "had" : "booked", "prices");
  }

  // ------------------------------------------------------------ hours, address and how to reach the shop

  function drawVisit() {
    const s = core.shop, host = $("[data-visit]"), facts = [];
    const groups = [];
    window.CoreEngine.week(s).forEach(function (day) {
      const same = groups.find(function (g) { return g.text === day.text; });
      if (same) same.days.push(day); else groups.push({ text: day.text, days: [day], open: day.ranges.length > 0 });
    });
    if (groups.some(function (g) { return g.open; })) {
      facts.push(el("dl", { class: "hours" }, groups.sort(function (a, b) { return b.open - a.open; }).map(function (g) {
        const run = g.days.length > 2 && g.days.every(function (d, i) { return !i || d.dow === g.days[i - 1].dow + 1; });
        const names = g.days.map(function (d) { return d.name; });
        return el("div", { class: g.open ? "" : "is-shut" }, el("dt", {}, run ? names[0] + " to " + names[names.length - 1] : names.join(" and ")), el("dd", {}, g.text));
      })));
      facts.push(Cut.sampleTimes(true));
    }
    if (s.address) facts.push(el("p", { class: "where" }, [s.address.line1, s.address.line2, s.address.city, [s.address.region, s.address.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ")));
    const links = [s.mapsUrl && ["Directions", s.mapsUrl], s.phone && ["Call " + (s.phoneLabel || s.phone), "tel:" + s.phone], s.email && [s.email, "mailto:" + s.email],
      s.instagram && ["Instagram", "https://instagram.com/" + s.instagram]].filter(Boolean);
    if (links.length) facts.push(el("p", { class: "words" }, links.map(function (l) { return el("a", { class: "word", href: l[1], rel: "noopener" }, l[0]); })));
    [s.parking, s.walkIns].filter(Boolean).forEach(function (text) { facts.push(el("p", {}, text)); });
    host.replaceChildren(...facts.filter(Boolean));
    $("#visit").hidden = !facts.length;
    $$("[data-visit-name]").forEach(function (node) { node.textContent = s.address ? "Find us" : "Hours"; if (node.tagName === "A") node.hidden = !facts.length; });
  }

  // ------------------------------------------------------------ start

  document.addEventListener("click", function (event) {
    const book = event.target.closest("[data-book]");
    if (book) return bookNow(book);
    if (event.target.closest("[data-see]")) return go(Object.assign({}, view, { look: on.id }));
    const link = event.target.closest("a[href^='#']");
    if (!link) return;
    event.preventDefault();
    jump(link.getAttribute("href").slice(1), link);
  });

  // Pressed before the page could answer: which one it was, before anything is drawn again.
  const asked = window.pressed || null, order = asked ? $$(".opt-go").indexOf(asked) : -1;

  setUpChart();
  setUpPrices();
  fill();
  drawVisit();
  view = trail.first;
  drawn.quiet = true;
  draw();
  drawn.quiet = false;

  // The way to the shop's own side, while there is nothing real behind it.
  $("[data-owner]").hidden = core.mode !== "demo";

  drawNext();
  // From Your cuts: the cut that was picked there stands on the stage.
  const cut = /^#cut-([a-z0-9-]+)$/.exec(location.hash);
  if (cut) {
    history.replaceState(history.state, "", location.pathname + location.search);
    if (!view.book) stand(cut[1]);
  }
  if (asked) { asked.classList.remove("is-waiting"); (order < 0 ? asked : $$(".opt-go")[order]).click(); }

  core.on("catalog", function () {
    const typing = document.activeElement && document.activeElement.name;
    fill(); drawVisit(); draw(); nextTimes();
    const field = typing && !document.activeElement.name && $("[data-prices] [name='" + typing + "'], main [name='" + typing + "']");
    if (field) field.focus({ preventScroll: true });
  });
  addEventListener("cut-visit", drawNext);
  core.on("booking", function () { checkNext(); nextTimes(); });
  core.ready().then(checkNext, function () { /* the page says so where it asks for times */ });
  addEventListener("pageshow", function (event) { if (event.persisted) checkNext(); });

  // The times on the stage are asked for once the page itself has settled.
  addEventListener("load", function () { near = true; core.ready().then(nextTimes); });
})();
