/* What both pages of the site share. It runs in the head, before anything is drawn, so that the first picture of the page
   is the finished one.

     Guard.first()              index.html, before the first frame: the visit this device booked
     Guard.pressed()            the name of a cut that was pressed before app.js was there
     Guard.picture(guard)       that guard standing in its light, for the page of a visit
     Guard.mine(core)           the visits this device booked -> { list(), keep(booking, token), drop(token) }
     Guard.ticket(visit)        one of them as a link to its page
     Guard.times(node)          keeps every "12:00 PM" and "December 23" inside node on one line, also in what is written there later */
(function () {
  "use strict";

  /* ---------- before the first frame ---------- */

  let early = null;

  /* A press on a cut before the page is listening is not lost: app.js opens it when it starts. */
  function note(event) { early = event.target.closest(".row") || early; }
  function pressed() {
    document.removeEventListener("click", note);
    return early ? early.querySelector(".what").textContent : "";
  }

  function first() {
    document.addEventListener("click", note);
    let kept = [];
    // The core has not started yet: this is where core.remember() writes for this shop.
    try { kept = JSON.parse(localStorage.getItem("core:low-guard:keep")).mine || []; } catch (err) { /* a first visit, or a browser that keeps nothing */ }
    next(kept);
  }

  /* The next visit of this device stands above everything else. A finished one goes when the shop has been asked. */
  function next(visits) {
    const one = visits.filter(function (each) { return each.end > Date.now() - 86400000; }).sort(function (a, b) { return a.start - b.start; })[0];
    const place = document.querySelector("[data-next]"), now = one ? JSON.stringify(one) : "";
    if (place.dataset.next === now) return;
    place.dataset.next = now;
    place.replaceChildren.apply(place, one ? [ticket(one)] : []);
  }

  function picture(guard) {
    const image = new Image(969, 1500);
    image.className = "pic";
    image.alt = "";
    image.src = "img/g" + guard + ".webp";
    return image;
  }

  /* ---------- the visits this device booked ---------- */

  function ticket(visit) {
    const when = new Intl.DateTimeFormat("en-US", { timeZone: visit.tz, weekday: "long", month: "short", day: "numeric" }).format(visit.start);
    const at = new Intl.DateTimeFormat("en-US", { timeZone: visit.tz, hour: "numeric", minute: "2-digit" }).format(visit.start).replace(/\s/, "\u00a0");
    const part = function (tag, look, words) {
      const node = document.createElement(tag);
      node.className = look;
      node.textContent = words;
      return node;
    };
    const link = part("a", "ticket g" + (visit.guard === null ? "0" : visit.guard), "");
    link.href = "account.html#m=" + visit.token;
    const number = part("span", "n", visit.guard === null ? "" : visit.guard);
    number.setAttribute("aria-hidden", "true");
    link.append(number, part("b", "", when.replace(/ (?=\d)/, "\u00a0") + ", " + at), " ", part("span", "", visit.what + (visit.who ? " with " + visit.who : "") + ". "), part("span", "ticket__do", "See or change it"));
    return link;
  }

  function mine(core) {
    const list = function () { return core.recall("mine") || []; };
    const without = function (token) { return list().filter(function (one) { return one.token !== token; }); };
    return {
      list: list,
      drop: function (token) { core.remember("mine", without(token)); },
      keep: function (booking, token) {
        const rest = without(token), id = ((booking.lines || [])[0] || {}).id;
        const service = core.shop.services.find(function (one) { return one.id === id; });
        if (service && token && !["pending", "cancelled", "expired", "no_show", "done"].includes(booking.status) && booking.end > core.time.now()) {
          rest.push({ token: token, start: booking.start, end: booking.end, tz: core.shop.tz, what: service.name, guard: service.guard, who: booking.resourceName || "" });
        }
        core.remember("mine", rest.slice(-4));
      }
    };
  }

  /* The other page is fetched when a finger goes down on a link to it, and is there when the finger lifts. */
  document.addEventListener("pointerdown", function (event) {
    const link = event.target.closest && event.target.closest("a[href^='account.html'], a[href^='index.html']");
    const page = link && link.getAttribute("href").split("#")[0];
    if (!page || location.pathname.endsWith("/" + page) || document.querySelector("link[rel=prefetch]")) return;
    (page === "account.html" ? [page, "visits.js", "../core/parts.js"] : [page, "app.js", "../core/kit/move.js"]).forEach(function (href) {
      const hint = document.createElement("link");
      hint.rel = "prefetch";
      hint.href = href;
      document.head.append(hint);
    });
  }, { passive: true });

  /* A time is one word, and so is a date: their two halves never stand on two lines. */
  const TIME = /(\d(?= [AP]M\b)|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?= \d)) /g;

  function times(root) {
    const tie = function (node) {
      const words = node.data.replace(TIME, "$1\u00a0");
      if (words !== node.data) node.data = words;
    };
    const walk = function (node) {
      if (node.nodeType === Node.TEXT_NODE) return tie(node);
      const all = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (all.nextNode()) tie(all.currentNode);
    };
    walk(root);
    new MutationObserver(function (changes) {
      changes.forEach(function (one) {
        if (one.type === "characterData") tie(one.target);
        else one.addedNodes.forEach(walk);
      });
    }).observe(root, { childList: true, characterData: true, subtree: true });
  }

  window.Guard = { first: first, pressed: pressed, picture: picture, next: next, mine: mine, ticket: ticket, times: times };
})();
