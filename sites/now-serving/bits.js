/* Small things the order, the ticket and the account page all need.

     Bits.make(tag, class, words)     an element. Words only ever go in as text
     Bits.put(node, words)            the same words are not written twice, so nothing is read out for no reason
     Bits.words(core)                 the counter's way of saying times, days and money
     Bits.sums(core, body, quote)     the rows of a total */
(function () {
  "use strict";

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function put(node, words) { if (node.textContent !== words) node.textContent = words; }
  function link(href, words, className) {
    const a = make("a", className || "", words);
    a.href = href;
    return a;
  }
  function press(words, className, fn) {
    const button = make("button", className, words);
    button.type = "button";
    button.addEventListener("click", fn);
    return button;
  }

  function words(core) {
    const minutes = function (m) { return (Math.floor(m / 60) % 12 || 12) + ":" + String(m % 60).padStart(2, "0"); };
    return {
      DAYS: DAYS,
      plain: function (cents) { return (cents / 100).toFixed(2); },          // the board has no dollar signs
      dollars: function (cents) { return core.moneyExact(cents); },
      minutes: minutes,
      clock: function (ms) { return minutes(core.time.parts(ms).minutes); },
      dayOf: function (ms) { return DAYS[core.time.parts(ms).dow]; },
      isToday: function (ms) { return core.time.parts(ms).date === core.time.today(); }
    };
  }

  function sums(core, body, quote, last) {
    const dollars = core.moneyExact;
    const rows = [["Order", quote.subtotalCents]];
    if (quote.discountCents) rows.push([quote.discountLabel || "Discount", -quote.discountCents]);
    if (quote.taxCents) rows.push(["Tax on hot food and soda", quote.taxCents]);
    if (quote.tipCents) rows.push(["Tip", quote.tipCents]);
    if (rows.length > 1 || quote.giftCents) rows.push(["Total", quote.totalCents, "all"]); else rows[0] = ["Total", quote.totalCents, "all"];
    if (quote.giftCents) rows.push(["Gift card", -quote.giftCents]);
    if (quote.giftCents && (quote.dueNowCents || !last)) rows.push([last || "To pay", quote.dueNowCents, "all"]);
    body.replaceChildren(...rows.map(function (r) {
      const tr = make("tr", r[2] || ""), th = make("th", "", r[0]);
      th.scope = "row";
      tr.append(th, make("td", "", r[1] < 0 ? "−" + dollars(-r[1]) : dollars(r[1])));
      return tr;
    }));
  }

  window.Bits = {
    make: make, put: put, link: link, press: press, words: words, sums: sums,
    isEmail: function (text) { return EMAIL.test(text); },
    /* What Stripe's own field looks like inside this page. */
    pay: function () {
      return {
        appearance: { theme: "flat", variables: { colorPrimary: "#15181A", colorText: "#15181A", colorBackground: "#FFFFFF", colorDanger: "#C8241B", fontFamily: "Franklin, Arial, sans-serif", fontSizeBase: "17px", borderRadius: "0px" }, rules: { ".Input": { border: "1.5px solid #15181A", boxShadow: "none" }, ".Label": { fontWeight: "600" } } },
        fonts: [{ family: "Franklin", src: "url(" + new URL("fonts/libre-franklin.woff2", document.baseURI).href + ")", weight: "100 900" }]
      };
    }
  };
})();
