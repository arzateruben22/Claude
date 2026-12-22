/* Small things the menu page and the page behind the emailed links both use.

     Pieces.make, press, redraw, wrong       elements and buttons
     Pieces.speaker(core, lang)              names, times and lines in the language lang() gives
     Pieces.go(node)                         brings a part of the page to the top and the keyboard to its heading */
window.Pieces = (function () {
  "use strict";

  /* A new element. Text only ever goes in as text. */
  function make(tag, look, inside, more) {
    const node = document.createElement(tag);
    if (look) node.className = look;
    if (typeof inside === "string") node.textContent = inside;
    else if (inside) node.append(...[].concat(inside).filter(Boolean));
    Object.keys(more || {}).forEach(function (name) {
      const value = more[name];
      if (typeof value === "function") node.addEventListener(name, value);
      else if (value !== null && value !== undefined && value !== false) node.setAttribute(name, value === true ? "" : String(value));
    });
    return node;
  }

  /* A button. `key` lets the keyboard find it again when its part of the page is drawn anew. */
  function press(look, inside, key, onPress, more) {
    return make("button", look, inside, Object.assign({ type: "button", "data-k": key, click: onPress }, more));
  }

  /* Draws a part again and gives the keyboard back to the same button, or to the one that took its place. */
  function redraw(place, nodes, otherwise) {
    const had = place.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    place.replaceChildren(...[].concat(nodes).filter(Boolean));
    if (!had) return;
    const again = Array.from(place.querySelectorAll("[data-k]")).find(function (node) { return node.dataset.k === had; }) || (otherwise && otherwise());
    if (again) again.focus({ preventScroll: true });
  }

  function wrong(place, words) {
    place.hidden = !words;
    place.textContent = words || "";
  }

  /* A name in the middle of a sentence. California keeps its capital there. */
  function low(text) { return /^California/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1); }

  function plainPrice(cents) { return (cents / 100).toFixed(2); }

  function go(place, heading) {
    place.scrollIntoView({ behavior: window.CoreKit.still() ? "instant" : "smooth", block: "start" });
    if (heading) heading.focus({ preventScroll: true });
  }

  /* While a button works it can not be pressed again, and it says so. */
  function busy(button, words) {
    const before = button.textContent;
    button.setAttribute("aria-disabled", "true");
    button.textContent = words;
    return function done() {
      button.setAttribute("aria-disabled", "false");
      button.textContent = before;
    };
  }

  function speaker(core, lang) {
    const say = function (which) { return window.WORDS[which || lang()]; };
    const thing = function (id) { return core.shop.index.items[id] || core.shop.index.options[id]; };

    /* `was` is the name on an old order, for something that is no longer on the menu. */
    function nameOf(id, which, was) {
      if ((which || lang()) === "es" && core.shop.es.names[id]) return core.shop.es.names[id];
      return (thing(id) || { name: was || "" }).name;
    }

    function clock(ms) { return core.time.label(ms, "time").replace(/\s/g, "\u00a0"); }
    function dayOf(ms) { return core.time.parts(ms).date; }

    /* "today" is left out, because it is what anyone would think. */
    function whenWords(ms) {
      const today = core.time.today();
      const date = dayOf(ms);
      if (date === today) return say().at(clock(ms));
      if (date === core.time.addDays(today, 1)) return say().tomorrowAt(clock(ms));
      return say().dayAt(say().days[core.time.parts(ms).dow], clock(ms));
    }

    function dateWords(ms) {
      const date = dayOf(ms);
      if (date === core.time.today()) return say().today;
      const at = core.time.parts(ms);
      return say().date(say().days[at.dow], say().months[at.m - 1], at.d);
    }

    function isSalsa(id) {
      return core.shop.items.some(function (item) { return (item.groups || []).some(function (group) { return group.id === "salsa" && group.options.includes(id); }); });
    }

    function hasChoices(id) { return !!core.shop.index.items[id] && (core.shop.index.items[id].options || []).length > 0; }

    /* "With everything, salsa verde". options: ids */
    function choiceWords(id, options, names) {
      if (!hasChoices(id) && !options.length) return "";
      const words = options.slice().sort(function (a, b) { return Number(isSalsa(a)) - Number(isSalsa(b)); }).map(function (one) { return nameOf(one, null, (names || {})[one]); });
      if (options.every(isSalsa)) words.unshift(say().withEverything);
      return words.map(function (text, at) { return at ? low(text) : text; }).join(", ");
    }

    /* A line that can not be changed any more: being paid, or paid. */
    function fixedLine(line) {
      const options = (line.options || []).map(function (one) { return typeof one === "string" ? { id: one } : one; });
      const names = Object.fromEntries(options.map(function (one) { return [one.id, one.name]; }));
      const choice = choiceWords(line.id, options.map(function (one) { return one.id; }), names);
      return make("li", "line is-fixed", [
        make("b", "many", String(line.qty)),
        make("span", "what", [make("b", "", nameOf(line.id, null, line.name)), choice ? make("span", "", choice) : null]),
        make("b", "cost", plainPrice(line.totalCents))
      ]);
    }

    /* The rows from the food to the total. `code` is what the customer typed, when it counted. */
    function totalRows(quote, code) {
      const tax = core.shop.tax;
      const list = [[say().subtotal, quote.subtotalCents]];
      if (quote.discountCents) list.push([code || quote.discountCode || quote.discountLabel || say().discount, -quote.discountCents]);
      if (quote.taxCents) list.push([tax ? say().tax(tax.percent) : say().taxPlain, quote.taxCents]);
      if (quote.tipCents) list.push([say().tip, quote.tipCents]);
      list.push([say().total, quote.totalCents]);
      return moneyRows(list);
    }

    function moneyRows(list) {
      return list.map(function (row) {
        return make("div", "", [make("dt", "", row[0]), make("dd", "", (row[1] < 0 ? "\u2212" : "") + core.moneyExact(Math.abs(row[1])))]);
      });
    }

    return { say: say, nameOf: nameOf, clock: clock, dayOf: dayOf, whenWords: whenWords, dateWords: dateWords, isSalsa: isSalsa, hasChoices: hasChoices,
      choiceWords: choiceWords, fixedLine: fixedLine, totalRows: totalRows, moneyRows: moneyRows };
  }

  /* What was chosen last time, or else the first of the visitor's own languages that the page has. */
  function firstLanguage(core) {
    const chosen = core.recall("lang");
    if (chosen === "en" || chosen === "es") return chosen;
    const first = (navigator.languages || []).find(function (code) { return /^(en|es)\b/i.test(code); });
    return first && /^es/i.test(first) ? "es" : "en";
  }

  /* Every word of the page's own HTML, and the button that names the other language. */
  function paintWords(lang) {
    const say = window.WORDS[lang];
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-w]").forEach(function (node) {
      node.textContent = node.dataset.w.split(".").reduce(function (words, key) { return words[key]; }, say);
    });
    const other = document.getElementById("lang");
    other.textContent = say.otherLang;
    other.lang = lang === "en" ? "es" : "en";
    other.hidden = false;
  }

  /* What the shop has only once it has confirmed it: a phone to call, and the page about what is kept. */
  function shopLinks(shop) {
    const call = document.getElementById("call");
    const privacy = document.getElementById("privacy");
    if (call && shop.phone) {
      call.href = "tel:" + shop.phone.replace(/[^\d+]/g, "");
      call.textContent = shop.phoneLabel || shop.phone;
      call.hidden = false;
    }
    if (shop.privacyUrl) {
      privacy.href = shop.privacyUrl;
      privacy.hidden = false;
    }
  }

  /* The page behind the emailed links, for this order. A look at another state (states.js) stays in that state. */
  function orderPage(token) { return "account.html" + ((window.SHOWN || {}).query || "") + (token ? "#o=" + token : ""); }

  return { make: make, press: press, redraw: redraw, wrong: wrong, low: low, plainPrice: plainPrice, go: go, busy: busy, speaker: speaker,
    firstLanguage: firstLanguage, paintWords: paintWords, orderPage: orderPage, shopLinks: shopLinks };
})();
