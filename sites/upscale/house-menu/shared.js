/* What every page here uses: the core, and the few pieces that are drawn in more than one place. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);

  /* el("p", { class: "aside" }, "words", child). Words only ever go on the page as text. */
  function el(tag, set, ...kids) {
    const node = document.createElement(tag);
    Object.entries(set || {}).forEach(function ([name, value]) {
      if (value === null || value === undefined || value === false) return;
      if (name.slice(0, 2) === "on") node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...kids.flat().filter(function (kid) { return kid !== null && kid !== undefined && kid !== false && kid !== ""; }));
    return node;
  }

  const service = function (id) { return core.shop.services.find(function (s) { return s.id === id && !s.hidden; }) || null; };
  const photo = function (id) { return (core.shop.photos || []).find(function (p) { return p.id === id; }) || null; };

  /* A price as it is painted: the dollar sign small and high, the figures big. "$60" to anything that reads text. */
  function price(cents) {
    const text = core.money(cents), at = text.search(/\d/);
    return cents ? [el("span", { class: "cur" }, text.slice(0, at)), text.slice(at)] : ["Free"];
  }

  function long(minutes) {
    const hours = Math.floor(minutes / 60), rest = minutes % 60;
    return [hours ? hours + "\u00a0hr" : "", rest ? rest + "\u00a0min" : ""].filter(Boolean).join(" ");
  }

  /* "Kids/Middle/Highschool" may break after a slash, and nowhere inside a word. */
  function name(text) {
    return text.split("/").flatMap(function (part, i, all) { return i < all.length - 1 ? [part + "/", el("wbr")] : [part]; });
  }

  /* The sentence that tells two services apart, unless a price or a time in it is no longer true. */
  function difference(a, b) {
    if (!a || !b) return "";
    const key = [a.id, b.id].sort().join("|"), known = (core.shop.differences || {})[key];
    if (!known) return "";
    const now = key.split("|").map(service).map(function (s) { return s.priceCents + " " + s.minutes; });
    return (known.at || []).every(function (one, i) { return one.join(" ") === now[i]; }) ? known.text : "";
  }

  /* What the card says about a service: what is in it, then how it differs from the one it is mixed up with.
     Nothing is said twice. */
  function about(s) {
    const wall = core.shop.wall;
    if (wall.says[s.id]) return wall.says[s.id];
    const differs = difference(s, service(wall.beside[s.id]));
    return s.includes.slice(0, differs ? wall.before[s.id] || 0 : undefined).map(function (one) { return one + "."; }).concat(differs || []).join(" ");
  }

  const src = function (p, width) { return "../../upscale-site/photos/" + p.id + "-" + width + ".jpg"; };
  function picture(p, sizes, more) {
    return el("img", Object.assign({
      src: src(p, 960), srcset: src(p, 480) + " 480w, " + src(p, 960) + " 960w", sizes: sizes, width: 960, height: 1200, alt: p.finish
    }, more));
  }

  /* Where a stand-in shows, the page says so beside it. */
  const sampleTimes = function () { return core.sample.includes("hours") ? el("p", { class: "aside" }, "Sample times until the shop confirms its hours.") : null; };
  const sampleTerms = function () { return core.sample.includes("policy") ? el("p", { class: "aside" }, "Sample terms until the shop confirms them.") : null; };

  /* Without hours or anyone to book there is nothing to offer. */
  const canBook = function () {
    return core.shop.resources.length > 0 && Object.values(core.shop.hours || {}).some(function (day) { return day && day.length; });
  };

  const problem = function (text) { return el("p", { class: "problem", role: "alert" }, text); };

  /* Who is signed in on this phone, as the shop knows them: known() waits for the answer, me() is what is here now. */
  let mine = null, asking = null;
  const forget = function () { mine = null; asking = null; };
  core.on("account", forget);
  core.on("booking", function () { asking = null; });
  function known() {
    if (!core.account.signedIn()) { forget(); return Promise.resolve(null); }
    if (!asking) asking = core.account.me().then(function (answer) { mine = answer.ok ? answer : null; return mine; });
    return asking;
  }
  const me = function () { return core.account.signedIn() ? mine : null; };

  const cardName = function (card) { return (card.brand || "card").replace(/^./, function (c) { return c.toUpperCase(); }) + " ending " + card.last4; };

  /* The next visit, kept on this phone: when, what and how long. The link to change it only for someone who asked to
     be remembered here. mark is the end of that link, to know the visit again. */
  function keepNext(b, withLink) {
    core.remember("next", b ? {
      start: b.start, what: b.lines.map(function (l) { return l.name; }).join(", "), minutes: b.quote.minutes, at: core.time.now(),
      mark: b.token ? b.token.slice(-6) : "", link: withLink && b.token ? b.token : undefined
    } : null);
  }

  /* On a preview the shop's side is one press away. The real page has no such link. */
  document.querySelectorAll("[data-owner]").forEach(function (link) { link.hidden = core.mode !== "demo"; });

  window.Wall = {
    core: core, el: el, service: service, photo: photo, price: price, long: long, name: name, about: about, picture: picture,
    sampleTimes: sampleTimes, sampleTerms: sampleTerms, canBook: canBook, problem: problem,
    known: known, me: me, cardName: cardName, keepNext: keepNext
  };
})();
