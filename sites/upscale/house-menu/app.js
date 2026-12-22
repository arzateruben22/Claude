/* The wall. What is open right now is one plain object, "view", and everything is drawn from it.

     view = { look: photo id | null,       a photo at full size
              card: choice | null }        the appointment card. What a choice holds is in card.js

   On the card the days and the payment step are one step deeper. A finished booking is not: Back puts it away.

   Each thing that is open is one step in the browser's history, so Back closes one at a time. */
(function () {
  "use strict";

  const Wall = window.Wall, Kit = window.CoreKit, core = Wall.core, el = Wall.el;
  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };
  const NOTHING = { look: null, card: null };

  const look = $("[data-look]"), behind = [$("[data-bar]"), $("[data-preview]"), $("main"), $(".foot")];
  const card = Wall.card({
    go: function (change, from) { go({ card: Object.assign({}, view.card, change) }, change.start && from ? [["time", from, function () { return card.place("time"); }]] : null); },
    open: function (choice) { go({ card: choice }); },
    close: function () { go({ card: null }); }
  });
  let view = NOTHING, drawnLook = null;

  // ------------------------------------------------------------ moving between views

  /* The page changes at once. The browser's history follows behind, one step for each thing that is open. */
  const depth = function (v) { return (v.look ? 1 : 0) + (v.card ? 1 : 0) + (v.card && (v.card.days || v.card.pay) ? 1 : 0); };
  let at = 0, walking = false;

  function follow() {
    if (walking) return;
    const to = depth(view);
    if (to < at) { walking = true; return history.go(to - at); }
    if (to === at) return history.replaceState({ at: at, view: view }, "");
    while (at < to) { at += 1; history.pushState({ at: at, view: view }, ""); }
  }

  addEventListener("popstate", function (event) {
    const state = event.state || { at: 0, view: NOTHING };
    at = state.at || 0;
    if (walking) { walking = false; return follow(); }
    // A photo or a service taken off since then is not there to go back to.
    show(state.view || NOTHING);
  });

  function go(change, carry) { show(Object.assign({}, view, change), carry); follow(); }

  function show(next, carry) {
    const was = view, moves = carry || [];
    if (!was.look !== !next.look) {
      const id = was.look || next.look, small = function () { return $("[data-cut='" + id + "'] img"); }, big = function () { return $(".look-photo img", look); };
      moves.push(["cut", was.look ? big : small, was.look ? small : big]);
    }
    // The view counts from now, even when the browser draws it one frame later.
    view = next;
    // The card rises inside the same movement as the price that lands on it. A browser that can't do that lifts it by itself.
    const lifted = moves.length > 0 && !!next.card && !was.card && typeof document.startViewTransition === "function";
    if (lifted) moves.push(["card", null, function () { return $("[data-card]"); }]);
    const change = function () { draw(false, lifted); settle(was); };
    if (moves.length) Kit.swap(change, moves); else change();
  }

  /* After a change: the keyboard goes to what is new, and the price they chose stays in sight above the card. */
  function settle(was) {
    if (view.card) {
      if (!was.card || was.card.id !== view.card.id) {
        card.focus();
        const row = view.look ? $("[data-row='" + view.card.id + "']", look) : $(".wall [data-row='" + view.card.id + "']");
        if (row) keepInSight(row);
      } else if (view.card.booked && !was.card.booked) card.focus();
      else if (!view.card.pay !== !was.card.pay) card.focus(view.card.pay ? ".c-paying" : null);
      else if (!view.card.days !== !was.card.days) card.focus(view.card.days ? "[data-days]" : "[data-key='all']");
      return;
    }
    if (was.card) {
      const from = $((view.look ? ".look" : ".wall") + " [data-row='" + was.card.id + "'] button");
      if (from) from.focus({ preventScroll: true });
      return;
    }
    if (view.look && !was.look) return $(".look-close", look).focus({ preventScroll: true });
    if (was.look && !view.look) {
      const from = $("[data-cut='" + was.look + "'] button");
      if (!from) return;
      const box = from.getBoundingClientRect();
      if (box.top < card.bar() || box.bottom > innerHeight) from.scrollIntoView({ block: "center", behavior: "instant" });
      from.focus({ preventScroll: true });
    }
  }

  function keepInSight(row) {
    const box = row.getBoundingClientRect(), low = box.bottom + 16 - card.top(), high = box.top - card.bar() - 8;
    const by = high < 0 ? high : low > 0 ? Math.min(low, high) : 0;
    if (by) (view.look ? look : window).scrollBy({ top: by, behavior: Kit.still() ? "auto" : "smooth" });
  }

  function draw(quiet, lifted) {
    drawLook();
    if (view.card && !Wall.service(view.card.id)) view = Object.assign({}, view, { card: null });
    $$("[data-row]").forEach(function (row) {
      const on = !!view.card && view.card.id === row.dataset.row;
      row.classList.toggle("is-picked", on);
      $("button", row).setAttribute("aria-expanded", String(on));
    });
    card.draw(view.card, quiet, lifted);
  }

  // ------------------------------------------------------------ prices

  /* A tap on a price: the card comes up with that service on it, and the price and the name go along. */
  function start(id, from) {
    if (view.card && view.card.id === id && !view.card.booked) return card.focus();
    const p = view.look ? Wall.photo(view.look) : view.card && view.card.photo ? Wall.photo(view.card.photo) : null;
    // The time they had picked goes along. The card keeps it when it fits this service too, and says so when it doesn't.
    const had = view.card && !view.card.booked ? view.card.start || view.card.was : null;
    const next = Wall.choice(id, { photo: p && p.options.includes(id) ? p.id : null, was: had });
    go({ card: next }, from ? [["price", $(".row-price", from), function () { return card.place("price"); }], ["name", $(".row-name", from), function () { return card.place("name"); }]] : null);
  }

  document.addEventListener("pointerdown", function (event) {
    const row = event.target.closest("[data-row]");
    if (row) Wall.warm(row.dataset.row);
  }, { passive: true });

  document.addEventListener("click", function (event) {
    const row = event.target.closest(".row-go");
    if (row) return start(row.closest("[data-row]").dataset.row, row);
    const cut = event.target.closest(".cut-go");
    if (cut) return go({ look: cut.closest("[data-cut]").dataset.cut, card: null });
    if (event.target.closest("[data-again]")) return again();
    const link = event.target.closest("a[href^='#']"), to = link && $(link.getAttribute("href"));
    if (!to) return;
    event.preventDefault();
    if (view.card) go({ card: null });
    const title = $("h2, h1", to) || to;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    scrollTo({ top: to.id === "top" ? 0 : to.getBoundingClientRect().top + scrollY - card.bar(), behavior: Kit.still() ? "auto" : "smooth" });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (view.card && (view.card.days || view.card.pay)) go({ card: Object.assign({}, view.card, { days: 0, day: null, pay: null, said: null }) });
    else if (view.card) go({ card: null });
    else if (view.look) go({ look: null });
  });

  /* The service they had last, or the page where an emailed link knows them. */
  async function again() {
    const me = await Wall.known(), before = me && me.past.find(function (b) { return b.status === "done" && Wall.service(b.lines[0].id); });
    const last = before ? Wall.service(before.lines[0].id) : Wall.service(core.recall("last"));
    if (last && Wall.canBook()) return start(last.id, $(".wall [data-row='" + last.id + "'] button"));
    location.href = core.shop.links.account;
  }

  /* A price, a time or a name changed in the shop's console shows here at once. */
  function fill() {
    $$("[data-row]").forEach(function (row) {
      const s = Wall.service(row.dataset.row);
      if (!s) return row.remove();
      $(".row-price", row).replaceChildren(...Wall.price(s.priceCents));
      $(".row-name", row).replaceChildren(...Wall.name(s.name));
      $(".row-time", row).textContent = Wall.long(s.minutes);
      const button = $("button", row);
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-expanded", "false");
    });
    $$("[data-group]").forEach(function (group) { group.hidden = !$("[data-row]", group); });
    $("[data-hint]").textContent = Wall.canBook() ? "Pick one to book it." : "Pick one to see what's in it.";
    $("[data-sample-times]").hidden = !core.sample.includes("hours");
    $("[data-preview]").hidden = !core.shop.preview;
  }

  function row(s) {
    return el("li", { class: "row", "data-row": s.id }, el("button", { type: "button", class: "row-go", "aria-haspopup": "dialog", "aria-expanded": "false" },
      el("span", { class: "row-price" }, Wall.price(s.priceCents)), " ",
      el("span", { class: "row-text" }, el("span", { class: "row-name" }, Wall.name(s.name)), " ", el("span", { class: "row-time" }, Wall.long(s.minutes)))));
  }

  // ------------------------------------------------------------ the photos

  const cuts = function () { return core.shop.wall.photos.map(Wall.photo).filter(Boolean); };

  /* A photo taken out of shop.js leaves nothing behind. With none, there are no Cuts. */
  function hang() {
    $$("[data-cut]").forEach(function (li) { if (!Wall.photo(li.dataset.cut)) li.remove(); });
    if (cuts().length) return;
    $("[data-cuts]").remove();
    $("[data-cuts-link]").remove();
  }

  function drawLook() {
    const p = view.look && Wall.photo(view.look);
    if (drawnLook === (p ? p.id : null)) return;
    drawnLook = p ? p.id : null;
    behind.forEach(function (one) { one.inert = !!p; });
    document.documentElement.classList.toggle("has-look", !!p);
    if (!p) { look.close(); return look.replaceChildren(); }
    const all = cuts(), i = all.indexOf(p), had = document.activeElement && document.activeElement.dataset.turn;
    const turn = function (by, text) {
      return el("button", { type: "button", class: "word", "data-turn": by, onclick: function () { go({ look: all[(i + by + all.length) % all.length].id, card: null }); } }, text);
    };
    look.replaceChildren(
      el("div", { class: "look-top" }, all.length > 1 ? [turn(-1, "Previous"), turn(1, "Next")] : null, el("button", { type: "button", class: "word look-close", onclick: function () { go({ look: null, card: null }); } }, "Close")),
      el("div", { class: "look-photo" }, Wall.picture(p, "(min-width: 48rem) 50vw, 100vw")),
      el("div", { class: "look-side" },
        el("h2", { id: "look-name" }, p.look),
        el("p", { class: "look-ask" }, "Ask for: " + p.finish),
        core.shop.preview ? el("p", { class: "aside" }, "Description not checked by the barber yet.") : null,
        el("ul", {}, p.options.map(Wall.service).filter(Boolean).map(row)),
        p.note ? el("p", { class: "aside" }, p.note) : null));
    if (!look.open) look.show();
    look.scrollTop = 0;
    if (had) $("[data-turn='" + had + "']", look).focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ hours, address and how to reach the shop

  function drawVisit() {
    const s = core.shop, host = $("[data-visit]"), facts = [], groups = [];
    window.CoreEngine.week(s).forEach(function (day) {
      const same = groups.find(function (g) { return g.text === day.text; });
      if (same) same.days.push(day); else groups.push({ text: day.text, days: [day], open: day.ranges.length > 0 });
    });
    if (groups.some(function (g) { return g.open; })) {
      facts.push(el("dl", { class: "hours" }, groups.sort(function (a, b) { return b.open - a.open; }).map(function (g) {
        const run = g.days.length > 2 && g.days.every(function (d, i) { return !i || d.dow === g.days[i - 1].dow + 1; });
        const names = g.days.map(function (d) { return d.name; });
        return el("div", { class: g.open ? "" : "is-shut" }, el("dt", {}, run ? names[0] + " to " + names[names.length - 1] : names.join(" and ")), el("dd", {}, g.text));
      })), Wall.sampleTimes());
    }
    if (s.address) facts.push(el("p", { class: "where" }, [s.address.line1, s.address.line2, s.address.city, [s.address.region, s.address.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ")));
    const links = [s.mapsUrl && ["Directions", s.mapsUrl], s.phone && ["Call " + (s.phoneLabel || s.phone), "tel:" + s.phone], s.email && [s.email, "mailto:" + s.email],
      s.instagram && ["Instagram", "https://instagram.com/" + s.instagram]].filter(Boolean);
    if (links.length) facts.push(el("p", { class: "reach" }, links.map(function (l) { return el("a", { class: "word", href: l[1], rel: "noopener" }, l[0]); })));
    [s.parking, s.walkIns].filter(Boolean).forEach(function (text) { facts.push(el("p", {}, text)); });
    host.replaceChildren(...facts.filter(Boolean));
    $("#visit").hidden = !facts.length;
    $$("[data-visit-name]").forEach(function (node) { node.textContent = s.address ? "Find us" : "Hours"; if (node.tagName === "A") node.hidden = !facts.length; });
  }

  // ------------------------------------------------------------ the next visit, at the foot of the page

  /* The same card, for whoever has a visit coming on this phone. For everyone else there is nothing here. */
  async function drawNext() {
    const me = await Wall.known(), b = me && me.upcoming[0], kept = core.recall("next"), host = $("[data-next]");
    let next = b ? { start: b.start, minutes: b.quote.minutes, what: b.lines.map(function (l) { return l.name; }).join(", "), link: b.token } : me ? null : kept;
    if (next && next.link) {
      const seen = await core.manage.get(next.link);
      if (seen.ok && ["confirmed", "arrived"].includes(seen.booking.status)) next = Object.assign({}, next, { start: seen.booking.start });
      else if (seen.ok || seen.error.code !== "server") next = null;
    }
    if (next && next.start + next.minutes * 60000 < core.time.now()) next = null;
    host.hidden = !next;
    if (!next) return host.replaceChildren();
    const line = function (name, value) { return el("p", { class: "line" }, el("span", { class: "label" }, name), " ", el("span", { class: "value" }, value)); };
    host.replaceChildren(el("h2", { id: "next-h" }, "Your next visit"), line("Service", Wall.name(next.what)),
      el("div", { class: "pair" }, line("Day", core.time.label(next.start, "day")), line("Time", core.time.label(next.start, "time"))),
      el("a", { class: "word", href: core.shop.links.manage + (next.link ? "#m=" + next.link : "") }, "Move or cancel"));
  }

  /* From Your visits: the same again, or a time that came free. It waits on this phone for this page. */
  function fromVisits() {
    const wanted = core.recall("again");
    if (!wanted) return;
    core.forget("again");
    if (!Wall.service(wanted.id)) return;
    go({ look: null, card: Wall.choice(wanted.id, { start: wanted.start || null, resourceId: wanted.resourceId || null, said: wanted.said || null }) });
  }

  // ------------------------------------------------------------ start

  fill();
  hang();
  drawVisit();
  // Back from another page, or after a reload: what was open is open again.
  const before = history.state;
  if (before && before.view) { at = before.at; view = before.view; draw(true); } else follow();
  fromVisits();

  core.on("catalog", function () { fill(); drawVisit(); draw(true); });
  ["booking", "account"].forEach(function (what) { core.on(what, drawNext); });
  core.ready().then(drawNext);
  // Back from the bank's own page, in a tab that no longer has the card open.
  Wall.fromBank.then(function (back) {
    if (!back || view.card) return;
    if (back.ok && back.booking) go({ card: Wall.choice(back.booking.lines[0].id, { booked: Object.assign({}, back.booking, { token: (back.kept || {}).token }) }) });
  });
})();
