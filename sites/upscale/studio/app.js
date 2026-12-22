/* The question, the price list, the photos and the hours, drawn from shop.js. What opens on them is page.js and block.js. */
(function () {
  "use strict";

  const Studio = window.Studio, core = Studio.core, el = Studio.el, page = Studio.page();
  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };

  // ------------------------------------------------------------ the page itself, from shop.js

  /* The question's answers are links to the price list until this script runs. */
  function setUpAnswers() {
    $("[data-answers]").replaceChildren(...Studio.answers().map(function (a) {
      return el("li", { "data-row": "ask " + a.id, "data-moves": "ask " + a.id },
        el("button", { type: "button", class: "row-go", "aria-expanded": "false", onclick: function (event) { page.toggle(event, { at: "ask", key: a.id, id: a.services[0], step: "what" }); } },
          el("span", { class: "row-words", "data-words": true }, a.label)),
        el("p", { class: "row-fact", "data-fact": a.services[0] }));
    }));
  }

  function setUpPrices() {
    $$("[data-price]").forEach(function (li) {
      const id = li.dataset.price;
      if (!Studio.service(id)) return li.remove();
      li.dataset.row = "prices " + id;
      li.dataset.moves = "prices " + id;
      const old = $(".row-go", li), button = el("button", { type: "button", class: "row-go", "aria-expanded": "false", onclick: function (event) { page.toggle(event, { at: "prices", key: id, id: id, step: "when" }); } });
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
          if (id) page.toggle(event, { at: "cuts", key: p.id, id: id, step: "what", photo: p.id });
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
      page.open(a ? { at: "ask", key: a.id, id: last.id, step: "when" } : { at: "prices", key: last.id, id: last.id, step: "when" });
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

  if (core.mode !== "demo") $("[data-owner]").remove();
  page.start();
  // A price, a time or an hour changed in the shop's console shows here at once.
  core.on("catalog", function () { fill(); drawVisit(); page.again(); });
  core.on("notice", function (event) { const node = $("[data-notice]"); node.textContent = event.message || ""; node.hidden = !event.message; });
  core.ready().then(function (answer) { if (answer && answer.ok) { fill(); drawVisit(); } });

  /* Back from the bank's own page, and this page had nothing open: the booking shows where its service stands. */
  Studio.fromBank.then(function (back) {
    const token = back && back.kept && back.kept.token, b = back && back.booking;
    if (!b || !token || page.view()) return;
    page.open({ at: "prices", key: b.lines[0].id, id: b.lines[0].id, step: "done", token: token, start: b.start });
  });
})();
