/* The page. What is open right now is one plain object, "view", and everything is drawn from it.

     view = { sheet: { kind: "frame" | "pick", id } | null,     what is open on the contact sheet
              look: photo id | null,                            the picture at full size
              book: { at: "feature" | "sheet" | "prices", id, ... } | null }     where a service is being booked. The rest is in booking.js

   Each thing that is open is one step in the browser's history, so Back closes one at a time. */
(function () {
  "use strict";

  const Cut = window.Cut, core = Cut.core, el = Cut.el;
  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };
  const NOTHING = { sheet: null, look: null, book: null };

  const sheet = $("[data-sheet]"), look = $("[data-look]");
  const photos = core.shop.photos || [], featured = photos[0] || null;
  let view = NOTHING, filter = "", drawn = {}, blocks = {};

  // ------------------------------------------------------------ moving between views

  const withStep = function (v, name) { return v.book ? Object.assign({}, v, { book: Cut.step(v.book, name) }) : v; };
  const trail = Cut.trail({
    start: NOTHING,
    depth: function (v) { return (v.sheet ? 1 : 0) + (v.look ? 1 : 0) + (v.book ? Cut.steps(v.book) : 0); },
    show: function (next, how) { show(next, how); },
    under: function (next) { return withStep(next, "when"); },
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
    if (how && how.to) return toPrices();
    if (view.look) { if (!was.look) $(".look-close", look).focus({ preventScroll: true }); return; }
    if (was.look) {
      const place = placeOf(was.look), button = place && place.closest("button");
      if (button) { button.focus({ preventScroll: true }); if (!book) Cut.reveal(button); }
      if (!book) return;
    }
    if (book && (!was.book || was.book.id !== book.id || was.book.at !== book.at || was.book.step !== book.step)) {
      const root = blocks[book.at].root, start = root.closest("[data-row]") || root;
      const target = $("[data-booked]", root) || $("[data-chosen]", root) || $("[data-head]", root);
      if (book.at !== "prices" || book.step !== "when") focusOn(target);
      return Cut.reveal(start, book.step === "done");
    }
    if (!book && was.book) {
      const back = $("[data-times='" + was.book.id + "'][data-at='" + was.book.at + "']");
      if (back) { back.focus({ preventScroll: true }); Cut.reveal(back); }
    }
    if (view.sheet && (!was.sheet || was.sheet.id !== view.sheet.id)) Cut.reveal($(".answer .opt", sheet) || $(".answer", sheet));
    if (!view.sheet && was.sheet) { const from = opener(was.sheet); if (from) { from.focus({ preventScroll: true }); Cut.reveal(from); } }
  }

  function toPrices() { focusOn($("#prices h2")); Cut.reveal($("#prices"), true); }

  function focusOn(node) { node.tabIndex = -1; node.focus({ preventScroll: true }); }

  // ------------------------------------------------------------ drawing

  function draw() {
    part("feature", $("[data-feature-options]"), featured && options(featured.options), drawFeature);
    drawSheet();
    drawPrices();
    drawLook();
  }

  /* Draws one part again only when what it shows has changed. */
  function part(name, host, facts, run) {
    const key = JSON.stringify([facts, view.book && view.book.at === name ? view.book : null]);
    if (!host || drawn[name] === key) return false;
    drawn[name] = key;
    // A new day or a photo taken off stays inside the block that is there: nothing around it is touched.
    if (blocks[name] && view.book && view.book.at === name && blocks[name].id === view.book.id && blocks[name].facts === JSON.stringify(facts)) {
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
      const ask = asks && asks[i] ? el("p", { class: "opt-ask" }, asks[i]) : null;
      return el("li", { class: "opt" + (i || asks ? "" : " opt--first") }, ask,
        el("p", { class: "opt-name" }, Cut.name(s.name), el("small", {}, Cut.long(s.minutes))),
        el("p", { class: "opt-price" }, Cut.price(s)),
        bookable ? el("button", {
          type: "button", class: "opt-go", "data-times": s.id, "data-at": at, "aria-label": "See times for " + s.name,
          onclick: function () { start(at, s.id, photo); }
        }, "See times") : null);
    }));
  }

  /* Opens the times of a service in the row it was pressed in. From the picture at full size, that is where the photo lives on the page.
     A time that was picked for another service goes along: the block says whether it still fits. */
  function start(at, id, photo, again) {
    const next = Object.assign({}, view, { look: null });
    if (at === "look") {
      const place = onSheet(photo);
      at = place ? "sheet" : "feature";
      if (place) next.sheet = place;
    }
    const old = view.book && view.book.step !== "done" ? view.book : {};
    next.book = Object.assign(Cut.fresh(id, { photo: photo, was: old.start || old.was || null, again: !!again }), { at: at });
    go(next);
  }

  function open(at, host) {
    const block = Cut.booking(host, {
      go: function (change, from) {
        // Going back to the times is one step back, with the choice as it is now.
        go(Object.assign({}, view, { book: Object.assign({}, view.book, change) }), { from: from });
      },
      close: function () { go(Object.assign({}, view, { book: null })); },
      other: function () { go(Object.assign({}, view, { book: null }), { to: "prices" }); }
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
    const big = Math.min(1, Math.max(0, (frame.offsetWidth - 180) / 140));
    window.CutRing.around(frame, { seed: seed, pad: 13 + 3 * big, corner: 3.2 + big, width: 7 + 2 * big });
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
  const closeSheet = function () { go(Object.assign({}, view, { sheet: null, book: view.book && view.book.at === "sheet" ? null : view.book })); };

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
        el("h2", { class: "look-name", id: "look-name" }, p.look),
        el("p", { class: "ask" }, "Ask for: " + p.finish),
        unchecked(),
        rows(list, "look", p.id), differ(list), p.note ? el("p", { class: "differ" }, p.note) : null));
    if (!look.open) look.showModal();
    if (had) $("[data-step='" + had + "']", look).focus({ preventScroll: true });
    // The neighbors are ready before they are asked for.
    [at + 1, at - 1].forEach(function (i) { const next = seen[(i + seen.length) % seen.length]; new Image().src = Cut.picture(next, "").currentSrc || "photos/" + next.id + "-960.jpg"; });
  }

  function turn(by) {
    const seen = photos.filter(function (one) { return !filter || one.tags.includes(filter); });
    const at = seen.findIndex(function (one) { return one.id === view.look; });
    go(Object.assign({}, view, { look: seen[(at + by + seen.length) % seen.length].id }));
  }

  const shutLook = function () { history.back(); };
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
      $(".row-do", row).textContent = open ? "Close" : Cut.canBook() ? "Times" : "More";
    });
    const book = view.book && view.book.at === "prices" ? view.book : null, row = book && $("[data-row='" + book.id + "']");
    part("prices", $("[data-prices]"), null, function () { if (row) open("prices", $(".row-more", row)); });
    $$(".row-more").forEach(function (more) { more.hidden = !more.children.length; });
  }

  function setUpPrices() {
    $$("[data-row]").forEach(function (row) {
      const s = Cut.service(row.dataset.row);
      if (!s) return row.remove();
      $(".row-more", row).replaceChildren();
      $("button", row).addEventListener("click", function () {
        const mine = view.book && view.book.at === "prices" && view.book.id === s.id;
        if (mine) go(Object.assign({}, view, { book: null })); else start("prices", s.id, null);
      });
    });
    $("[data-closed]").hidden = Cut.canBook();
    $("[data-sample-times]").hidden = !core.sample.includes("hours");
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
  async function bookNow() {
    const me = await Cut.me(), mine = me && me.past.find(function (v) { return v.status === "done" && Cut.service(v.lines[0].id); });
    const last = Cut.service(mine ? mine.lines[0].id : core.recall("last"));
    if (!last || !Cut.canBook()) return toPrices();
    start("prices", last.id, null, true);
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
      facts.push(Cut.sampleTimes());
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
    if (event.target.closest("[data-book]")) return bookNow();
    if (event.target.closest("[data-see]")) return go(Object.assign({}, view, { look: featured.id }));
    const link = event.target.closest("a[href^='#']");
    const to = link && $(link.getAttribute("href"));
    if (!to) return;
    event.preventDefault();
    focusOn($("h2, h1", to) || to);
    if (to.id === "top") scrollTo({ top: 0, behavior: window.CoreKit.still() ? "auto" : "smooth" }); else Cut.reveal(to, true);
  });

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

  core.on("catalog", function () { fill(); drawVisit(); draw(); });
  core.ready();

  // Past the first screen the bar gets its full width of ink.
  if (featured) new IntersectionObserver(function (seen) { document.documentElement.classList.toggle("is-past", !seen[0].isIntersecting); }, { rootMargin: "-80px 0px 0px" }).observe($("[data-feature]"));
})();
