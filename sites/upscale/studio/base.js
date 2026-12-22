/* The core, and the small pieces every script here uses. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);

  /* el("p", { class: "note" }, "words", child). Words only ever go on the page as text. */
  function el(tag, set, ...kids) {
    const node = document.createElement(tag);
    Object.entries(set || {}).forEach(function ([name, value]) {
      if (value === null || value === undefined || value === false) return;
      if (name.slice(0, 2) === "on") node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...kids.flat(Infinity).filter(function (kid) { return kid !== null && kid !== undefined && kid !== false; }));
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
    return text.split("/").flatMap(function (part, i, all) { return i < all.length - 1 ? [part + "/", el("wbr")] : [part]; });
  }

  /* "Haircut, $60, 30 min". A name that already says it is free does not say so twice. */
  function line(s) {
    return [name(s.name), !s.priceCents && /^free\b/i.test(s.name) ? "" : ", " + price(s), ", " + long(s.minutes)];
  }

  /* The answers whose service the shop still has. */
  function answers() {
    return core.shop.answers.map(function (a) { return Object.assign({}, a, { services: a.services.filter(service) }); })
      .filter(function (a, i) { return a.services[0] === core.shop.answers[i].services[0]; });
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
    return (date === core.time.today() ? "Today" : core.time.label(ms, "weekday")) + ", " + core.time.label(ms, "date").replace(/, \d{4}$/, "");
  }

  window.Studio = {
    core: core, el: el, service: service, photo: photo, price: price, short: short, long: long, name: name, line: line, answers: answers, say: say,
    alike: alike, picture: picture, pretend: pretend, canBook: canBook, sampleTimes: sampleTimes, sampleTerms: sampleTerms, dayName: dayName
  };
})();
