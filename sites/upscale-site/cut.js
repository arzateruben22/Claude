/* What both pages use: the core, and the few pieces that are drawn in more than one place. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);

  /* Set like print: the names and the shop's own sentences are stored with straight quotes, and read with curved ones. */
  function curved(kid) {
    return typeof kid !== "string" ? kid : kid.replace(/(^|[\s(])"/g, "$1\u201c").replace(/"/g, "\u201d").replace(/'/g, "\u2019");
  }

  /* el("p", { class: "note" }, "words", child). Words only ever go on the page as text. */
  function el(tag, set, ...kids) {
    const node = document.createElement(tag);
    Object.entries(set || {}).forEach(function ([name, value]) {
      if (value === null || value === undefined || value === false) return;
      if (name.slice(0, 2) === "on") node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...kids.flat().filter(function (kid) { return kid !== null && kid !== undefined && kid !== false; }).map(curved));
    return node;
  }

  const service = function (id) { return core.shop.services.find(function (s) { return s.id === id && !s.hidden; }) || null; };
  const photo = function (id) { return (core.shop.photos || []).find(function (p) { return p.id === id; }) || null; };
  const frameNumber = function (p) { return core.shop.photos.indexOf(p) + 1; };
  const price = function (s) { return s.priceCents ? core.money(s.priceCents) : "Free"; };
  const src = function (p, width) { return "photos/" + p.id + "-" + width + ".jpg"; };

  function long(minutes) {
    const hours = Math.floor(minutes / 60), rest = minutes % 60;
    return [hours ? hours + "\u00a0hr" : "", rest ? rest + "\u00a0min" : ""].filter(Boolean).join(" ");
  }

  /* "Kids/Middle/Highschool" may break after a slash, and nowhere inside a word. */
  function name(text) {
    return curved(text).split("/").flatMap(function (part, i, all) { return i < all.length - 1 ? [part + "/", el("wbr")] : [part]; });
  }

  /* The sentence that tells two services apart, unless a price or a time in it is no longer true. */
  function difference(a, b) {
    const key = [a.id, b.id].sort().join("|"), known = (core.shop.differences || {})[key];
    if (!known) return "";
    const now = key.split("|").map(service).map(function (s) { return s.priceCents + " " + s.minutes; });
    const written = (known.at || []).map(function (one) { return one.join(" "); });
    return written.every(function (one, i) { return one === now[i]; }) ? known.text : "";
  }

  function picture(p, sizes, more) {
    return el("img", Object.assign({
      src: src(p, 960), srcset: src(p, 480) + " 480w, " + src(p, 960) + " 960w", sizes: sizes,
      width: 960, height: 1200, alt: p.look + ": " + p.finish
    }, more));
  }

  /* Where a stand-in shows, the page says so beside it. */
  const sampleTimes = function () { return core.sample.includes("hours") ? el("p", { class: "aside" }, "Sample times until the shop confirms its hours.") : null; };
  const sampleTerms = function () { return core.sample.includes("policy") ? el("p", { class: "aside" }, "Sample terms until the shop confirms them.") : null; };

  /* Without hours or anyone to book there is nothing to offer. */
  const canBook = function () {
    return core.shop.resources.length > 0 && Object.values(core.shop.hours || {}).some(function (day) { return day && day.length; });
  };

  /* A date in words: style is one of core.time.label's. */
  const dateText = function (date, style) { return core.time.label(core.time.toMs(date, 720), style); };

  /* A booked day and time, large. The ring comes once it stands on the page: ringTimes(node it is in). */
  function when(b) {
    const day = core.time.label(b.start, "weekday");
    return el("p", { class: "when" + (day.length > 7 ? " when--long" : ""), "data-when": b.ref, "aria-hidden": "true" },
      el("span", {}, day), el("span", {}, core.time.label(b.start, "time")));
  }

  /* "Tue, Jan 5 at 2:30 PM". The time stays in one piece at the end of a line. */
  const at = function (ms) { return core.time.label(ms, "full").replace(/ (\S+)$/, "\u00a0$1"); };

  /* The services of a booking, by name. What is still to pay, in one sentence. A card, the way people say it. */
  const names = function (b) { return b.lines.flatMap(function (line, i) { return (i ? [", "] : []).concat(name(line.name)); }); };
  const owed = function (b) { return [b.paid ? core.money(b.paid) + " paid." : "", b.due ? core.money(b.due) + " at the chair." : ""].filter(Boolean).join(" "); };
  const cardName = function (card) { return (card.brand || "card").replace(/^./, function (c) { return c.toUpperCase(); }) + " ending " + card.last4; };

  /* The second tap of a double tap comes after the page has changed under the finger. It must not press what is there now. */
  let still = 0;
  addEventListener("click", function (event) {
    if (event.detail && performance.now() < still) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  const settled = function () { still = performance.now() + 350; };

  /* The next visit, kept on this phone so that Your cuts opens on it at once and without a signal: when, what and how
     long. mark is only the end of the link's token, to know it again. */
  function keepNext(b, token) {
    core.remember("next", b ? { start: b.start, what: b.lines.map(function (l) { return l.name; }).join(", "), minutes: b.quote.minutes, at: core.time.now(), mark: token ? token.slice(-6) : "" } : null);
  }

  /* Draws the ring round every booked time in root. */
  function ringTimes(root) {
    root.querySelectorAll("[data-when]").forEach(function (node) {
      if (node.querySelector(".wax--ring")) return;
      const big = node.offsetHeight > 200;
      window.CutRing.around(node, { seed: node.dataset.when, pad: big ? 32 : 20, corner: big ? 4 : 3.6, width: big ? 10 : 8 });
    });
  }

  /* Opens by height from where it was pressed. What is inside can be used from the first frame. */
  function grow(node) {
    if (window.CoreKit.still() || !node.animate) return;
    const height = node.offsetHeight;
    node.animate([{ height: 0, overflow: "clip" }, { height: height + "px", overflow: "clip" }], { duration: 240, easing: "cubic-bezier(.2, .7, .2, 1)" });
  }

  /* On the way back in the history the browser puts the page where it was, just after us. Wait for that. */
  let arriving = false;

  /* Scrolls only as far as it takes to see the node, and never pushes its top under the bar. */
  function reveal(node, always) {
    if (arriving) return setTimeout(function () { if (node.isConnected) reveal(node, always); }, 80);
    const bar = document.querySelector(".bar").offsetHeight, box = node.getBoundingClientRect();
    const over = always ? box.top - bar - 8 : Math.min(box.bottom - window.innerHeight + 16, box.top - bar - 8);
    if (over > 0 || always || box.top < bar) window.scrollBy({ top: always || over > 0 ? over : box.top - bar - 8, behavior: window.CoreKit.still() ? "auto" : "smooth" });
  }

  /* What is open on a page. Each layer that is open is one step in the browser's history, so Back closes one at a time.
       trail.go(next, how)   more open than before: new steps. The same: this step changes. Less: back
     page = { start, depth(view), show(view, how), under(next), leaving(now, next), arrive(next, now) }
       under     what the step below looks like, when two open at once
       leaving   what the step that is left should remember
       arrive    may correct what Back brings */
  function trail(page) {
    let now = page.start, waiting = null;
    const hold = function (view) { return Object.assign({}, history.state, { view: view }); };

    addEventListener("popstate", function (event) {
      let next = (event.state && event.state.view) || page.start, how = null;
      if (waiting) { next = waiting.view; how = waiting.how; waiting = null; }
      else if (page.arrive) next = page.arrive(next, now);
      history.replaceState(hold(next), "");
      now = next;
      arriving = true;
      setTimeout(function () { arriving = false; }, 60);
      page.show(next, how);
    });

    function go(next, how) {
      const more = page.depth(next) - page.depth(now);
      if (more < 0) { waiting = { view: next, how: how }; return history.go(more); }
      if (more === 0) history.replaceState(hold(next), "");
      else if (page.leaving) history.replaceState(hold(page.leaving(now, next)), "");
      for (let i = 1; i <= more; i += 1) history.pushState(hold(i === more ? next : page.under(next)), "");
      now = next;
      page.show(next, how);
    }

    // After a reload, or back from another page: what was open is open again.
    const before = history.state && history.state.view;
    if (before) now = before; else history.replaceState(hold(now), "");
    return { go: go, first: now };
  }

  /* How far a booking has come, counted in steps back to the page. A finished one is one step: Back puts it away. */
  const steps = function (choice) { return { when: 1, who: 2, pay: 3, done: 1 }[choice.step]; };
  const step = function (choice, name) { return Object.assign({}, choice, { step: name }); };
  /* A booking that has only just been opened. */
  const fresh = function (id, more) {
    return Object.assign({ id: id, photo: null, step: "when", day: null, start: null, resourceId: null, taken: null, was: null, again: false, token: null, said: null }, more);
  };

  window.Cut = {
    core: core, el: el, service: service, photo: photo, frameNumber: frameNumber, price: price, long: long, name: name,
    difference: difference, picture: picture, sampleTimes: sampleTimes, sampleTerms: sampleTerms, canBook: canBook, dateText: dateText,
    keepNext: keepNext, settled: settled, at: at, names: names, owed: owed, cardName: cardName, when: when, ringTimes: ringTimes, grow: grow, reveal: reveal, trail: trail, steps: steps, step: step, fresh: fresh
  };
})();
