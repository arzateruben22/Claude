/* The core, and the small pieces every script here uses. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);

  /* The apostrophe people read, wherever a script or shop.js has the one on the keyboard. */
  const curved = function (text) { return text.replace(/(\w)'(?=\w)/g, "$1\u2019"); };

  /* el("p", { class: "note" }, "words", child). Words only ever go on the page as text. */
  function el(tag, set, ...kids) {
    const node = document.createElement(tag);
    Object.entries(set || {}).forEach(function ([name, value]) {
      if (value === null || value === undefined || value === false) return;
      if (name.slice(0, 2) === "on") node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...kids.flat(Infinity).filter(function (kid) { return kid !== null && kid !== undefined && kid !== false; })
      .map(function (kid) { return typeof kid === "string" ? curved(kid) : kid; }));
    return node;
  }

  const service = function (id) { return core.shop.services.find(function (s) { return s.id === id && !s.hidden; }) || null; };
  const photo = function (id) { return (core.shop.photos || []).find(function (p) { return p.id === id; }) || null; };
  const price = function (s) { return s.priceCents ? core.money(s.priceCents) : "Free"; };
  const short = function (s) { return s.short || s.name; };

  function long(minutes) {
    const hours = Math.floor(minutes / 60), rest = minutes % 60;
    return [hours ? hours + "\u00a0hr" : "", rest ? rest + "\u00a0min" : ""].filter(Boolean).join(" ");
  }

  /* "Kids/Middle/Highschool" may break after a slash, and nowhere inside a word. */
  function name(text) {
    return curved(text).split("/").flatMap(function (part, i, all) { return i < all.length - 1 ? [part + "/", el("wbr")] : [part]; });
  }

  /* "Haircut, $60, 30 min". A name that already says it is free does not say so twice. */
  function line(s) {
    return [name(s.name), !s.priceCents && /^free\b/i.test(s.name) ? "" : ", " + price(s), ", " + long(s.minutes)];
  }

  /* The answers whose service the shop still has. */
  function answers() {
    return window.ANSWERS.map(function (a) { return Object.assign({}, a, { services: a.services.filter(service) }); })
      .filter(function (a, i) { return a.services[0] === window.ANSWERS[i].services[0]; });
  }

  function say(answer) {
    let whole = true;
    const text = answer.say.replace(/\{(price|time):([a-z0-9-]+)\}/g, function (all, what, id) {
      const s = service(id);
      if (!s) { whole = false; return ""; }
      if (what === "price") return s.priceCents ? price(s) : "free";
      return s.minutes === 60 ? "an hour" : long(s.minutes);
    });
    return whole ? text : "";
  }

  /* The service this one is mixed up with, and the sentence that tells them apart. A sentence written for a price or
     a time that has changed since is left out. */
  function alike(s) {
    const all = core.shop.differences || {}, keys = Object.keys(all).filter(function (key) { return key.split("|").includes(s.id); });
    const key = keys.find(function (k) { return k.split("|").includes("haircut"); }) || keys[0];
    const pair = key ? key.split("|").map(service) : [];
    if (pair.length !== 2 || !pair[0] || !pair[1]) return null;
    const right = (all[key].at || []).every(function (one, i) { return one[0] === pair[i].priceCents && one[1] === pair[i].minutes; });
    return right ? { service: pair[0] === s ? pair[1] : pair[0], text: all[key].text } : null;
  }

  function picture(p, sizes, more) {
    const src = function (width) { return "../../upscale-site/photos/" + p.id + "-" + width + ".jpg"; };
    return el("img", Object.assign({
      src: src(480), srcset: src(480) + " 480w, " + src(960) + " 960w", sizes: sizes, width: 480, height: 600,
      alt: p.look + ": " + p.finish, loading: "lazy", decoding: "async", draggable: "false"
    }, more));
  }

  /* Rare looks, for a preview only: ?times=full, none, error, closed or taken. */
  const pretend = core.mode === "demo" ? new URLSearchParams(location.search).get("times") : null;

  /* Without hours or anyone to book there is nothing to offer. */
  const canBook = function () {
    return pretend !== "closed" && core.shop.resources.length > 0 && Object.values(core.shop.hours || {}).some(function (day) { return day && day.length; });
  };

  /* Where a stand-in shows, the page says so beside it. */
  const sampleTimes = function () { return core.sample.includes("hours") ? el("p", { class: "aside" }, "Sample times until the shop confirms its hours.") : null; };
  const sampleTerms = function () { return core.sample.includes("policy") ? el("p", { class: "aside" }, "Sample terms until the shop confirms them.") : null; };

  /* "Tuesday, December 29", from a date like 2026-12-29. */
  function dayName(date) {
    const ms = core.time.toMs(date, 720);
    return (date === core.time.today() ? "Today" : core.time.label(ms, "weekday")) + ", " + core.time.label(ms, "date").replace(/, \d{4}$/, "").replace(/ (\d+)$/, "\u00a0$1");
  }

  /* A day and a time the way people say it: "today at 4:30", "Friday at 10:30", "Friday, January 8 at 10:30". */
  function at(ms) {
    const date = core.time.parts(ms).date, today = core.time.today();
    const day = date === today ? "today" : date === core.time.addDays(today, 1) ? "tomorrow"
      : date > today && date < core.time.addDays(today, 7) ? core.time.label(ms, "weekday") : dayName(date);
    return day + " at\u00a0" + core.time.label(ms, "time").replace(/\s?[AP]M$/i, "");
  }
  const inFull = function (ms) { return dayName(core.time.parts(ms).date) + " at\u00a0" + core.time.label(ms, "time").replace(/ /g, "\u00a0"); };

  /* A booking in words: what it is, and the money that is paid or still to come. A card, the way people say it. */
  const names = function (b) { return b.lines.map(function (line, i) { return [i ? ", " : "", name(line.name)]; }); };
  const owed = function (b) { return [b.paid ? core.money(b.paid) + " is paid." : "", b.due ? core.money(b.due) + " is due at the chair." : ""].filter(Boolean).join(" "); };
  const cardName = function (card) { return (card.brand || "card").replace(/^./, function (c) { return c.toUpperCase(); }) + " ending " + card.last4; };

  /* The second tap of a double tap lands after the page has changed under the finger. It must not press what is there now. */
  let still = 0;
  addEventListener("click", function (event) {
    if (event.detail && performance.now() < still) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  const settled = function () { still = performance.now() + 350; };

  /* The client who is signed in on this device, or null. Asked once, and again after something has changed. */
  let asked = null;
  core.on("account", function () { asked = null; });
  core.on("booking", function () { asked = null; });
  function client() {
    if (!core.account.signedIn()) return Promise.resolve(null);
    if (!asked) asked = core.account.me().then(function (answer) { if (!answer.ok) asked = null; return answer.ok ? answer : null; });
    return asked;
  }

  const word = function (text, key, run, more) { return el("button", Object.assign({ type: "button", class: "word", "data-key": key, onclick: run }, more), text); };
  const problem = function (text) { return el("p", { class: "problem", role: "alert" }, text); };
  const PREVIEW = "Preview. This is not sent to the shop. Nothing is booked or charged.";
  const preview = function (more) { return core.mode === "demo" ? el("p", { class: "aside" }, PREVIEW, more ? [" ", more] : null) : null; };

  window.Studio = {
    at: at, inFull: inFull, names: names, owed: owed, cardName: cardName, settled: settled, client: client, word: word, problem: problem, preview: preview,
    core: core, el: el, service: service, photo: photo, price: price, short: short, long: long, name: name, line: line, answers: answers, say: say,
    alike: alike, picture: picture, pretend: pretend, canBook: canBook, sampleTimes: sampleTimes, sampleTerms: sampleTerms, dayName: dayName
  };
})();
