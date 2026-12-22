/* The page. What is open right now is one plain object, "view", and everything is drawn from it.

     view = { jump: section id | null,                          a link on this page was followed there
              sheet: { kind: "frame" | "pick", id } | null,     what is open on the contact sheet
              look: photo id | null,                            the picture at full size
              book: { at: "feature" | "sheet" | "prices", id, ... } | null }     where a service is being booked. The rest is in booking.js

   Each thing that is open is one step in the browser's history, so Back closes one at a time. */
(function () {
  "use strict";

  const Cut = window.Cut, core = Cut.core, el = Cut.el;
  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };
  const NOTHING = { jump: null, sheet: null, look: null, book: null };

  const sheet = $("[data-sheet]"), look = $("[data-look]");
  const photos = core.shop.photos || [], featured = photos[0] || null;
  let view = NOTHING, filter = "", drawn = {}, blocks = {}, jumper = null;     // jumper: the link that was followed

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
    },
    arrive: function (next, now) {
      // The picture may have been changed at full size. The ring moves along with it.
      return now.look && !next.look && next.sheet && next.sheet.kind === "frame" ? Object.assign({}, next, { sheet: onSheet(now.look) }) : next;
    }
  });
  const go = trail.go;

  const onSheet = function (id) { return $(".frame[data-frame='" + id + "']:not([hidden])", sheet) ? { kind: "frame", id: id } : null; };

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

  /* Where a photo sits on the page: its frame, or the top of the page. */
  function placeOf(id) {
    return $(".frame[data-frame='" + id + "']:not([hidden]) img", sheet) || (featured && featured.id === id ? $("[data-feature] img") : null);
  }

  /* After a change: the keyboard and the screen go to what is new, and no further than needed. */
  function settle(was, how) {
    const book = view.book;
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
    part("feature", $("[data-feature-options]"), featured && options(featured.options), drawFeature);
    drawSheet();
    drawPrices();
    drawLook();
    // From the moment a time is picked, the other service and the word about it are out of the way.
    const deep = view.book && view.book.step !== "when" ? view.book.at : "";
    $("[data-feature-options]").classList.toggle("is-deep", deep === "feature");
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
        el("p", { class: "opt-name" }, asks && asks[i] ? el("span", { class: "opt-ask" }, asks[i]) : null, Cut.name(s.name), el("small", {}, Cut.long(s.minutes))),
        el("p", { class: "opt-price" }, Cut.price(s)),
        bookable ? el("button", {
          type: "button", class: "opt-go", "data-times": s.id, "data-at": at, "aria-label": "See times for " + s.name,
          onclick: function () { start(at, s.id, photo); }
        }, "See times") : null);
    }));
  }

  /* Opens the times of a service in the row it was pressed in. From the picture at full size, that is where the photo lives on the page.
     A time that was picked for another service goes along: the block says whether it still fits. */
  function start(at, id, photo, again, section) {
    Cut.settled();
    const next = Object.assign({}, view, { look: null, jump: section || view.jump });
    if (at === "look") {
      const place = onSheet(photo);
      at = place ? "sheet" : "feature";
      if (place) next.sheet = place;
    }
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
    const list = options(featured.options);
    host.replaceChildren(rows(list, "feature", featured.id), ...[differ(list)].filter(Boolean));
  }

  // ------------------------------------------------------------ the contact sheet

  const opener = function (s) { return s.kind === "frame" ? $(".frame[data-frame='" + s.id + "'] button", sheet) : $("[data-pick='" + s.id + "']", sheet); };

  /* One frame of the strip. The page already holds these; a photo that is only in shop.js gets one here. */
  function frame(p) {
    return el("li", { class: "frame", "data-frame": p.id },
      el("button", { type: "button", class: "frame-go", "aria-expanded": "false" },
        el("span", { class: "frame-no" }, Cut.frameNumber(p)),
        el("span", { class: "frame-pic" }, Cut.picture(p, "(min-width: 56rem) 21vw, 40vw", { loading: "lazy", decoding: "async", alt: p.finish })),
        el("span", { class: "frame-name" }, p.look)));
  }

  /* On a big frame the hand draws a thicker, squarer line, and still stays inside the gap between two frames. */
  function ringAround(frame, seed) {
    const wide = frame.offsetWidth, big = Math.min(1, Math.max(0, (wide - 180) / 140)), pad = 13 + 3 * big;
    window.CutRing.around(frame, { seed: seed, padX: pad, padY: pad, corner: 3.2 + big, width: Math.min(15, Math.max(7, wide / 30)) });
  }

  function drawSheet() {
    const open = view.sheet, old = $(".answer", sheet);
    const from = open && opener(open);
    const facts = open && (open.kind === "frame" ? [open, Cut.photo(open.id), options(Cut.photo(open.id).options)] : [open, options(pickOf(open.id).services)]);
    $$(".frame-go, [data-pick]", sheet).forEach(function (b) { b.setAttribute("aria-expanded", String(b === from)); });

    // Taking an open answer away must not move the frame that was just pressed.
    const top = from && from.getBoundingClientRect().top;
    const near = old && from && Math.abs(old.previousElementSibling.getBoundingClientRect().top - from.closest("li").getBoundingClientRect().top) < 2;
    const changed = part("sheet", sheet, facts, function () {
      if (old) old.remove();
      const ringed = $(".frame .wax--ring", sheet);
      if (ringed && !(from && from.contains(ringed))) ringed.remove();
      if (!open) return;
      if (open.kind === "frame" && !$(".wax--ring", from)) ringAround($(".frame-pic", from), open.id);
      const answer = open.kind === "frame" ? frameAnswer(Cut.photo(open.id)) : pickAnswer(pickOf(open.id));
      from.closest("li").after(answer);
      if (!near && !(view.book && view.book.at === "sheet")) Cut.grow($(".answer-in", answer));
    });
    if (changed && from) scrollBy({ top: from.getBoundingClientRect().top - top, behavior: "instant" });
  }

  const unchecked = function () { return core.shop.preview ? el("p", { class: "aside" }, "Description not checked by the barber yet.") : null; };
  const word = function (text, run) { return el("button", { type: "button", class: "word", onclick: run }, text); };
  const closeSheet = function () { Cut.settled(); go(Object.assign({}, view, { sheet: null, book: view.book && view.book.at === "sheet" ? null : view.book })); };

  function frameAnswer(p) {
    const list = options(p.options), booking = view.book && view.book.at === "sheet";
    return el("li", { class: "answer paper" }, el("div", { class: "answer-in" },
      el("div", { class: "answer-what" },
        el("h3", { class: "answer-name" }, p.look),
        el("div", { class: "answer-ask" }, el("p", { class: "ask" }, "Ask for: " + p.finish), unchecked()),
        el("p", { class: "words" }, word("See it bigger", function () { go(Object.assign({}, view, { look: p.id })); }), booking ? null : word("Close", closeSheet))),
      el("div", { class: "answer-how" }, rows(list, "sheet", p.id), differ(list), p.note ? el("p", { class: "differ" }, p.note) : null)));
  }

  const pickOf = function (id) { return core.shop.picker.find(function (one) { return one.id === id; }); };

  function pickAnswer(one) {
    const list = options(one.services), more = one.more.filter(function (m) { return Cut.service(m[0]); });
    return el("li", { class: "answer paper" }, el("div", { class: "answer-in" },
      el("div", { class: "answer-what" }, el("h3", { class: "answer-name" }, one.label), el("p", { class: "words" }, view.book && view.book.at === "sheet" ? null : word("Close", closeSheet))),
      el("div", { class: "answer-how" }, rows(list, "sheet", null), differ(list),
        more.length ? rows(more.map(function (m) { return Cut.service(m[0]); }), "sheet", null, more.map(function (m) { return m[1]; })) : null)));
  }

  sheet.addEventListener("click", function (event) {
    const button = event.target.closest(".frame-go, [data-pick]");
    if (!button) return;
    const next = button.dataset.pick ? { kind: "pick", id: button.dataset.pick } : { kind: "frame", id: button.closest(".frame").dataset.frame };
    const same = view.sheet && view.sheet.id === next.id;
    if (same && next.kind === "frame") return go(Object.assign({}, view, { look: next.id }));
    if (same) return closeSheet();
    Cut.settled();
    go(Object.assign({}, view, { sheet: next, book: view.book && view.book.at === "sheet" ? null : view.book }));
  });

  function setUpSheet() {
    if (!photos.length) return $("[data-cuts]").remove();
    $$(".frame", sheet).forEach(function (li) { if (!Cut.photo(li.dataset.frame)) li.remove(); });
    // The first photo opens the page, so it joins the sheet only when a filter asks for it.
    photos.slice().reverse().forEach(function (p) { if (!$(".frame[data-frame='" + p.id + "']", sheet)) $("[data-picker]", sheet).before(frame(p)); });
    photos.forEach(function (p) { $("[data-picker]", sheet).before($(".frame[data-frame='" + p.id + "']", sheet)); });
    const tags = Object.entries(core.shop.tags).map(function (t) { return [t[0], t[1], photos.filter(function (p) { return p.tags.includes(t[0]); }).length]; }).filter(function (t) { return t[2]; });
    $("[data-filters]").replaceChildren(...[["", "All", 0]].concat(tags).map(function (t) {
      return el("button", { type: "button", class: "filter", "data-filter": t[0], onclick: function () { setFilter(t[0]); } }, t[1], t[2] ? el("small", {}, " ", t[2]) : null);
    }));
    setFilter("");
  }

  function setFilter(tag) {
    filter = tag;
    $$("[data-filter]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === tag)); });
    $$(".frame", sheet).forEach(function (li) {
      const p = Cut.photo(li.dataset.frame);
      li.hidden = tag ? !p.tags.includes(tag) : p === featured;
    });
    // The five answers take what the last photos leave of the strip: of two frames on a phone, of four on a wider page.
    const shown = $$(".frame:not([hidden])", sheet).length;
    sheet.classList.toggle("is-even", shown % 2 === 0);
    sheet.dataset.left = 4 - shown % 4;
    if (view.sheet && view.sheet.kind === "frame" && !onSheet(view.sheet.id)) closeSheet();
  }

  // ------------------------------------------------------------ the picture at full size

  function drawLook() {
    const key = view.look;
    if (drawn.look === key) return;
    drawn.look = key;
    if (!key) { if (look.open) look.close(); return look.replaceChildren(); }
    const p = Cut.photo(key), list = options(p.options), seen = photos.filter(function (one) { return !filter || one.tags.includes(filter); });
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
    const seen = photos.filter(function (one) { return !filter || one.tags.includes(filter); });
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
    if (book) drawMade(book.id);
  }

  /* The word in a price row is the next free time of that service, once the list is on the screen. Until then: Times. */
  let soon = {}, looking = false, near = false;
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
    soon = found;
    looking = false;
    drawPrices();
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
      el("span", { class: "frame-no" }, Cut.frameNumber(p)), el("span", { class: "frame-pic" }, Cut.picture(p, "316px", { alt: "", loading: "lazy" })), el("span", { class: "frame-name" }, p.look)),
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
    $("[data-more]").textContent = photos.length - 1 + " more cuts";
    $("[data-more]").hidden = photos.length < 2;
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
    $$("[data-group]").forEach(function (group) { group.hidden = !$("[data-row]", group); });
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
    if (event.target.closest("[data-see]")) return go(Object.assign({}, view, { look: featured.id }));
    const link = event.target.closest("a[href^='#']");
    if (!link) return;
    event.preventDefault();
    jump(link.getAttribute("href").slice(1), link);
  });

  // Pressed before the page could answer: which one it was, before anything is drawn again.
  const asked = window.pressed || null, order = asked ? $$(".opt-go").indexOf(asked) : -1;

  setUpSheet();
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
  // From Your cuts: the frame that was picked there is open here.
  const cut = /^#cut-([a-z0-9-]+)$/.exec(location.hash);
  if (cut) {
    history.replaceState(history.state, "", location.pathname + location.search);
    if (!view.sheet && onSheet(cut[1])) requestAnimationFrame(function () { go(Object.assign({}, view, { sheet: onSheet(cut[1]) })); });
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

  // Past the first screen the bar gets its full width of ink.
  if (featured) new IntersectionObserver(function (seen) { document.documentElement.classList.toggle("is-past", !seen[0].isIntersecting); }, { rootMargin: "-80px 0px 0px" }).observe($("[data-feature]"));
})();
