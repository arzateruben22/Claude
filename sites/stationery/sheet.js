/* One sheet of letter paper, printed on one side and folded twice into a card of 4.25 by 5.5 inches.

     Marchbank.sheet(el, { to, from, message, sign, design, worth, shown, core })

   Everything is measured in --in, one inch of the sheet: a real inch on paper, less on the screen, where the same drawing
   is the preview.

       inside right, upside down   |  inside left, upside down
       (the words)                 |  (how to use it, the code)      fold here first, away from you
       ----------------------------+----------------------------
       the back (who we are)       |  the front (the paper)          then here */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank = root.Marchbank || {};

  function el(tag, name) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    node.append(...Array.prototype.slice.call(arguments, 2).filter(Boolean));
    return node;
  }

  Marchbank.sheet = function (place, card) {
    const core = card.core, shop = core.shop;
    const link = new URL("gift.html", root.location.href);
    link.search = ""; link.hash = "c=" + String(card.shown).replace(/[^A-Za-z0-9]/g, "");

    const front = el("div", "sheet__side sheet__front");
    front.dataset.paper = card.design;
    front.append(el("p", "sheet__label" + (card.to.length > 22 ? " is-long" : ""), "For " + card.to));

    const hours = [];
    const week = root.CoreEngine.week(shop);
    [1, 2, 3, 4, 5, 6, 0].forEach(function (dow) {         // days in a row with the same hours share a line
      const day = week.find(function (one) { return one.dow === dow; }), last = hours[hours.length - 1];
      if (last && last.text === day.text) last.to = day.name; else hours.push({ from: day.name, to: day.name, text: day.text });
    });
    const back = el("div", "sheet__side sheet__back", el("p", "sheet__name", shop.name),
      el("p", "", shop.address.line1 + ", " + shop.address.city), el("p", "", shop.phoneLabel),
      el("p", "sheet__hours", hours.map(function (one) { return (one.from === one.to ? one.from : one.from + " to " + one.to) + " " + one.text; }).join(", ").replace(/Closed/g, "closed") + "."),
      shop.demo ? el("p", "sheet__hours", "A demo. This card can't be used.") : null);

    const words = el("p", "sheet__words" + (card.message && card.message.length > 170 ? " is-long" : ""), card.message || "");
    const right = el("div", "sheet__side sheet__turned sheet__right", words);
    if (card.sign && card.sign.length) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      Marchbank.sign.draw(svg, card.sign);
      right.append(svg);
    }
    right.append(el("p", "sheet__from", "From " + card.from), el("p", "sheet__worth", card.worth));

    const qr = el("div", "sheet__qr");
    try { qr.append(core.qr(link.href)); } catch (none) { qr.remove(); }
    const left = el("div", "sheet__side sheet__turned sheet__left", el("p", "sheet__to-use", "To use this"),
      el("p", "", "Scan the square, or type the code at Marchbank's page, or call us and read it out."),
      el("p", "sheet__code", card.shown), qr.childNodes.length ? qr : null, el("p", "", "Never expires."));

    const sheet = el("div", "sheet", right, left, back, front, el("i", "sheet__mark is-top"), el("i", "sheet__mark is-bottom"), el("i", "sheet__mark is-left"), el("i", "sheet__mark is-right"));
    place.replaceChildren(sheet);
    // A live site loads the drawing of the square when it is first asked for.
    if (core.ready) core.ready().then(function () { if (!left.contains(qr)) { try { qr.append(core.qr(link.href)); left.querySelector(".sheet__code").after(qr); } catch (none) { /* the code is there in letters */ } } }, function () {});
    return sheet;
  };
})(window);
