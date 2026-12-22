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
  const src = function (p, width) { return "photos/" + p.id + "-" + width + ".webp"; };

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

  /* The same photo with the room cut away. All of them are 1200 by 1130, one head size, and stand on the bottom edge.
     A photo that has no such copy (no "cut" in shop.js) stands there as a print. */
  function bust(p, sizes, more) {
    if (!p.cut) return picture(p, sizes, Object.assign({ class: "print" }, more));
    const file = function (w) { return "cut/" + p.id + "-" + w + ".webp"; };
    return el("img", Object.assign({
      src: file(720), srcset: [240, 720, 1200].map(function (w) { return file(w) + " " + w + "w"; }).join(", "), sizes: sizes,
      width: 1200, height: 1130, alt: p.look + ": " + p.finish
    }, more));
  }

  /* What the stage needs to know to set the name of a cut: the longest word on each side in letters (W and M are wide
     ones), and how far the head reaches. */
  function measure(p) {
    const sides = p.sides || [p.look, ""], reach = p.cut || [0.36, 0.36, 0.36, 0.36];
    const letters = function (text) { return text.length + (text.match(/[wm]/gi) || []).length * 0.35; };
    const words = sides.map(function (side) { return Math.max(...side.split(" ").map(letters), 2); });
    return { "--long": Math.max(...sides.map(letters)), "--wl": words[0], "--wr": words[1], "--al": reach[0], "--ar": reach[1], "--bl": reach[2], "--br": reach[3] };
  }

  /* Where a stand-in shows, the page says so beside it. */
  const sampleTimes = function (all) {
    const shut = all && core.sample.includes("closed") ? (core.shop.closed || []).filter(function (date) { return date >= core.time.today() && date < core.time.addDays(core.time.today(), 14); }) : [];
    return core.sample.includes("hours") ? el("p", { class: "aside" }, "Sample times until the shop confirms its hours." + (shut.length ? " Closed " + shut.map(function (date) { return dayOf(core.time.toMs(date, 720)); }).join(" and ") + "." : "")) : null;
  };
  const sampleTerms = function () { return core.sample.includes("policy") ? el("p", { class: "aside" }, "Sample terms until the shop confirms them.") : null; };

  /* Without hours or anyone to book there is nothing to offer. */
  const canBook = function () {
    return core.shop.resources.length > 0 && Object.values(core.shop.hours || {}).some(function (day) { return day && day.length; });
  };

  /* A date in words: style is one of core.time.label's. */
  const dateText = function (date, style) { return core.time.label(core.time.toMs(date, 720), style); };

  /* "December 31", and the year only when it is far off. */
  function dayOf(ms) {
    const text = core.time.label(ms, "date").split(", ");
    return text[0].replace(" ", "\u00a0") + (Math.abs(ms - core.time.now()) < 200 * 864e5 ? "" : ", " + text[1]);
  }

  /* The day the way people say it: Today, Friday, and from a week on "Thu, Dec 31". */
  function near(ms) {
    const date = core.time.parts(ms).date, today = core.time.today();
    return date === today ? "Today" : date === core.time.addDays(today, 1) ? "Tomorrow" : date < core.time.addDays(today, 7) ? core.time.label(ms, "weekday") : core.time.label(ms, "day");
  }

  /* A booked day and time, large. The ring comes once it stands on the page: ringTimes(node it is in). */
  function when(b) {
    const day = near(b.start);
    return el("p", { class: "when" + (day.length > 7 ? " when--long" : ""), "data-when": b.ref, "aria-hidden": "true" },
      el("span", {}, day.replace(/ /g, "\u00a0")), el("span", {}, core.time.label(b.start, "time")));
  }

  /* Under it: the whole date, what it is and how long, and on a line of its own the money. */
  function facts(b, money) {
    return [el("p", { class: "coming-what" }, core.time.label(b.start, "weekday") + ", " + dayOf(b.start) + ". ", names(b), ", " + long(b.quote.minutes) + "."),
      money ? el("p", { class: "coming-owed" }, money) : null];
  }

  /* "Tue, Jan 5 at 2:30 PM". The time stays in one piece at the end of a line. */
  const at = function (ms) { return core.time.label(ms, "full").replace(/ (\S+)$/, "\u00a0$1"); };

  const onOneLine = function (ms) { return at(ms).replace(" at ", ", "); };

  /* The services of a booking, by name. What is still to pay, in one sentence. A card, the way people say it. */
  const names = function (b) { return b.lines.flatMap(function (line, i) { return (i ? [", "] : []).concat(name(line.name)); }); };
  const owed = function (b) { return [b.paid ? core.money(b.paid) + "\u00a0paid." : "", b.due ? core.money(b.due) + " at the chair.".replace(/ /g, "\u00a0") : "", !b.paid && !b.due && !b.quote.totalCents ? "Free." : ""].filter(Boolean).join(" "); };

  /* What a visit came to once it is over: what was paid, or what a missed or late canceled one really cost. */
  function settledUp(b) {
    const fee = b.fee, name = b.status === "no_show" ? "no-show fee" : "late fee";
    if (!fee) return b.paid ? core.money(b.paid) + "\u00a0paid." : "";
    if (!fee.feeCents) return b.status === "cancelled" && b.quote.dueNowCents ? "Your " + core.money(b.quote.dueNowCents) + " goes back to your card." : "No fee was charged.";
    if (fee.waived) return "The shop let the " + core.money(fee.feeCents) + " " + name + " go.";
    if (fee.from === "deposit") return core.money(fee.feeCents) + " of what you paid was kept.";
    return "A " + core.money(fee.feeCents) + " " + name + (fee.from ? " was charged to your card" + (fee.last4 ? " ending " + fee.last4 : "") : " is still to be paid") + ".";
  }
  const cardName = function (card) { return (card.brand || "card").replace(/^./, function (c) { return c.toUpperCase(); }) + " ending " + card.last4; };

  /* The second tap of a double tap comes after the page has changed under the finger. It must not press what is there now. */
  let still = 0;
  addEventListener("click", function (event) {
    if (event.detail && performance.now() < still) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  const settled = function () { still = performance.now() + 350; };

  /* The visits ahead, kept on this phone: when, what, how long and the key of the link. No name and no email. The shop's
     page opens with the next one, and Your cuts shows it at once and without a signal. words is ready to print, so that the
     short script in index.html can draw it on the first frame. */
  const VISITS = "visits";
  const over = function (one) { return one.start + one.minutes * 60000 <= core.time.now(); };
  const visits = function () { return (core.recall(VISITS) || []).filter(function (one) { return !over(one); }).sort(function (a, b) { return a.start - b.start; }); };
  const kept = function (token) { return visits().find(function (one) { return !token || one.token === token; }) || null; };
  function drop(token) { core.remember(VISITS, token ? visits().filter(function (one) { return one.token !== token; }) : null); }
  function keep(b, token) {
    drop(token);
    core.remember(VISITS, visits().concat({ start: b.start, minutes: b.quote.minutes, what: b.lines.map(function (l) { return l.name; }).join(", "), words: onOneLine(b.start), at: core.time.now(), token: token }).slice(-4));
    dispatchEvent(new Event("cut-visit"));
  }

  /* Draws the ring round every booked time in root. */
  function ringTimes(root) {
    root.querySelectorAll("[data-when]").forEach(function (node) {
      if (node.querySelector(".wax--ring")) return;
      const big = node.offsetHeight > 200;
      window.CutRing.around(node, { seed: node.dataset.when, padX: big ? 34 : 19, padY: big ? 42 : 26, corner: big ? 6 : 5, width: big ? 11 : 8 });
    });
  }

  /* Opens by height from where it was pressed. The name, the price and the first button are there on the first frame; only
     what lies further down unrolls. */
  function grow(node) {
    const height = node.offsetHeight, from = Math.min(280, height);
    if (window.CoreKit.still() || !node.animate || height - from < 40) return;
    node.animate([{ height: from + "px", overflow: "clip" }, { height: height + "px", overflow: "clip" }], { duration: 240, easing: "cubic-bezier(.2, .7, .2, 1)" });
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

  /* The other page is fetched the moment a finger goes down on a link to it, so that it is there when the finger lifts. */
  const fetched = {};
  addEventListener("pointerdown", function (event) {
    const link = event.target.closest && event.target.closest("a[href^='account.html'], a[href^='index.html']"), page = link && link.getAttribute("href").split(/[?#]/)[0];
    if (!page || fetched[page]) return;
    fetched[page] = true;
    [page, page === "account.html" ? "account.js" : "app.js"].forEach(function (href) { document.head.append(el("link", { rel: "prefetch", href: href })); });
  }, { passive: true });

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
    return Object.assign({ id: id, photo: null, step: "when", day: null, start: null, resourceId: null, taken: null, was: null, again: null, token: null, said: null }, more);
  };

  window.Cut = {
    core: core, el: el, service: service, photo: photo, frameNumber: frameNumber, price: price, long: long, name: name,
    difference: difference, picture: picture, bust: bust, measure: measure, sampleTimes: sampleTimes, sampleTerms: sampleTerms, canBook: canBook, dateText: dateText,
    keep: keep, visits: visits, kept: kept, drop: drop, near: near, facts: facts, settledUp: settledUp, settled: settled, at: at, onOneLine: onOneLine, names: names, owed: owed, cardName: cardName, when: when, ringTimes: ringTimes, grow: grow, reveal: reveal, trail: trail, steps: steps, step: step, fresh: fresh
  };
})();
