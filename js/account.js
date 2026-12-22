/* The page every emailed link opens: an order (#o=), signing in (#in=), or a link to pay an order taken by phone (#p=).
   Without a link: your orders, or the way to them. */
(function () {
  "use strict";

  const shown = window.SHOWN || {};
  const core = window.Core.init(window.SHOP, shown.init);
  const P = window.Pieces;
  const make = P.make;
  const press = P.press;
  const $ = function (id) { return document.getElementById(id); };
  const place = $("place");
  let lang = P.firstLanguage(core);
  const speak = P.speaker(core, function () { return lang; });
  const say = speak.say;
  let view = null;         // what is on the page: { words(), end() }. Drawn anew when the language changes

  function show(next) {
    if (view && view.end) view.end();
    place.replaceChildren();
    view = next();
  }

  function heading(words) { return make("h2", "", words, { tabindex: "-1" }); }

  function focusHead() {
    const head = place.querySelector("h2");
    if (head) head.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function offlineOr(words) { return navigator.onLine ? words : say().errors.offlineNow; }

  /* ---------- an order ---------- */

  function orderView(token) {
    return window.Ticket(core, place, { token: token, lang: function () { return lang; } });
  }

  /* ---------- the way in: a link by email, no password ---------- */

  function signInView(why) {
    let trouble = why || "";     // a word in WORDS.account
    let email = "";
    let sent = null;             // the answer, once the link is on its way
    paint();
    return { words: function () { keepTyped(); paint(); } };

    function keepTyped() {
      const field = $("f-email");
      if (field) email = field.value.trim();
    }

    function paint() { if (sent) paintSent(); else paintAsk(); }

    function paintAsk() {
      const w = say().account;
      const field = make("input", "", null, { id: "f-email", name: "email", type: "email", inputmode: "email", autocomplete: "email", maxlength: "200", enterkeyhint: "send", "aria-describedby": "w-email" });
      const fault = make("span", "wrong", "", { id: "w-email", hidden: true });
      const button = make("button", "commit", w.send, { type: "submit" });
      field.value = email;
      place.replaceChildren(make("div", "told", [
        heading(w.find), make("p", "", w.how),
        make("p", "wrong", trouble ? w[trouble] : "", { role: "alert", hidden: !trouble }),
        make("form", "", [make("p", "field", [make("label", "", w.email, { for: "f-email" }), field, fault]), button], { novalidate: true, submit: function (event) {
          event.preventDefault();
          send(field, fault, button);
        } })
      ]));
    }

    async function send(field, fault, button) {
      if (button.getAttribute("aria-disabled") === "true") return;
      email = field.value.trim();
      const isRight = /^\S+@\S+\.\S{2,}$/.test(email);
      P.wrong(fault, isRight ? "" : say().badEmail);
      field.setAttribute("aria-invalid", String(!isRight));
      if (!isRight) return field.focus();
      const done = P.busy(button, say().working);
      const got = await core.account.link(email);
      done();
      if (!got.ok) return P.wrong(fault, got.error.code === "rate_limited" ? say().account.often : got.error.code === "bad_request" ? say().badEmail : offlineOr(say().errors.server));
      sent = got;
      trouble = "";
      paint();
      focusHead();
    }

    function paintSent() {
      const w = say().account;
      const isDemo = core.mode === "demo";
      const token = isDemo && sent.demoLink ? (/[#&]in=([A-Za-z0-9_-]+)/.exec(sent.demoLink) || [])[1] : null;
      place.replaceChildren(make("div", "told", [
        heading(w.sentTitle),
        make("p", "", !isDemo ? w.sent(email) : token ? w.sentDemo : w.unknown),
        token ? press("commit", say().openHere, "open", function () { open(token); }) : null,
        press("link", w.other, "other", function () { sent = null; paint(); $("f-email").focus(); })
      ]));
    }
  }

  async function open(token) {
    const got = await core.account.open(token);
    if (got.ok) return load(true);
    show(function () { return signInView(["not_found", "expired", "bad_request"].includes(got.error.code) ? "oldLink" : null); });
    focusHead();
  }

  /* ---------- your orders ---------- */

  async function load(isMoving) {
    const got = await core.account.me();
    if (!got.ok) return show(function () { return got.error.code === "sign_in" ? signInView("ended") : failedView(); });
    show(function () { return ordersView(got); });
    if (isMoving) focusHead();
  }

  function failedView() {
    const paint = function () {
      place.replaceChildren(make("div", "told", [heading(say().yourOrder), make("p", "wrong", say().link.later, { role: "alert" }), press("plain", say().tryAgain, "again", function () { load(true); })]));
    };
    paint();
    return { words: paint };
  }

  function ordersView(me) {
    const openReceipts = new Set();
    let news = "";
    let trouble = "";
    // The kitchen moves an order on: what is here follows.
    const off = core.on("order", async function () {
      const got = await core.account.me();
      if (got.ok && view === mine) { me = got; paint(); }
    });
    const offAccount = core.on("account", function () { if (!core.account.signedIn() && view === mine) show(function () { return signInView("ended"); }); });
    const mine = { words: paint, end: function () { off(); offAccount(); } };
    paint();
    return mine;

    function paint() {
      const w = say().account;
      const typed = Array.from(place.querySelectorAll("#you input")).map(function (field) { return field.value; });
      const now = me.orders.filter(function (order) { return !!order.token; });
      const past = me.orders.filter(function (order) { return !order.token; });
      P.redraw(place, [
        make("div", "told", [
          heading(w.hello(me.client.firstName || me.client.name)),
          me.orders.length ? null : make("p", "nothing", w.none),
          make("p", "wrong", trouble, { role: "alert", hidden: !trouble }),
          now.length ? make("section", "kept", [make("h3", "", w.now), make("ul", "", now.map(entry))]) : null,
          past.length ? make("section", "kept", [make("h3", "", w.before), make("ul", "", past.map(entry))]) : null
        ]),
        make("div", "receipt", [you(typed), me.cards.length ? cards() : null, press("link", w.out, "out", leave),
          core.shop.preview ? make("p", "sample", say().previewFull) : null, core.mode === "demo" ? make("p", "sample", say().nothingSent) : null])
      ], function () { return place.querySelector("h2"); });
    }

    function statusWords(order) {
      if (order.status === "received") return speak.say().readyAbout(speak.whenWords(order.readyAt || order.pickupAt));
      if (order.status === "making") return say().making;
      return say().state[order.status];
    }

    function entry(order) {
      const w = say().account;
      const isOpen = openReceipts.has(order.id);
      const key = "o-" + order.id;
      const at = order.readyAt || order.pickupAt;
      return make("li", "visit" + (order.token ? " is-now" : ""), [
        make("b", "nr", String(order.number || ""), { "aria-label": say().orderNumber(order.number || "") }),
        make("span", "what", [
          make("b", "", speak.dateWords(at)),
          make("span", "", order.lines.map(function (line) { return line.qty + " " + P.low(speak.nameOf(line.id, null, line.name)); }).join(", ")),
          make("span", "", statusWords(order))
        ]),
        make("b", "cost", core.moneyExact(order.quote.totalCents)),
        make("p", "ways", [
          order.token ? make("a", "link", w.see, { href: P.orderPage(order.token), click: function (event) { event.preventDefault(); goTo(order.token); } }) : null,
          press("link", say().sameAgain, key + "-again", function () { again(order, this); }),
          press("link", w.receipt, key + "-receipt", function () {
            if (isOpen) openReceipts.delete(order.id); else openReceipts.add(order.id);
            paint();
          }, { "aria-expanded": String(isOpen), "aria-label": w.receipt + ", " + say().orderNumber(order.number || "") })
        ]),
        isOpen ? receipt(order) : null
      ]);
    }

    function receipt(order) {
      const w = say().account;
      const paid = core.mode === "demo" ? null : (order.receipts || []).find(function (one) { return !!one.card; });    // the preview never asked for a card
      const back = (order.receipts || []).reduce(function (sum, one) { return sum + (one.refundedCents || 0); }, 0);
      return make("div", "slip", [
        make("ul", "", order.lines.map(speak.fixedLine)),
        make("dl", "totals", speak.totalRows(order.quote)),
        paid ? make("p", "", w.card(paid.card.brand.charAt(0).toUpperCase() + paid.card.brand.slice(1), paid.card.last4)) : null,
        back ? make("p", "", w.back(core.moneyExact(back))) : null
      ]);
    }

    /* The same order goes onto the menu page, where it can still be changed. */
    async function again(order, button) {
      if (button.getAttribute("aria-disabled") === "true") return;
      const done = P.busy(button, say().working);
      const got = await core.account.again(order.id);
      done();
      if (got.ok && got.lines.length) {
        core.remember("again", { lines: got.lines.map(function (line) { return { id: line.id, qty: line.qty, options: line.options }; }), dropped: got.dropped });
        location.href = "index.html" + (shown.query || "");
        return;
      }
      trouble = got.ok ? say().account.nothingLeft : offlineOr(say().errors.server);
      paint();
    }

    function goTo(token) {
      history.pushState({ o: token }, "");
      show(function () { return orderView(token); });
      focusHead();
    }

    function you(typed) {
      const w = say().account;
      const field = function (id, words, value, more) {
        const input = make("input", "", null, Object.assign({ id: "f-" + id, name: id, "aria-describedby": "w-" + id }, more));
        input.value = value || "";
        return make("p", "field", [make("label", "", words, { for: "f-" + id }), input, make("span", "wrong", "", { id: "w-" + id, hidden: true })]);
      };
      return make("form", "", [
        make("h3", "", w.details), make("p", "", me.client.email),
        field("name", w.name, typed[0] === undefined ? me.client.name : typed[0], { autocomplete: "name", autocapitalize: "words", maxlength: "80", enterkeyhint: "next" }),
        field("phone", say().phone, typed[1] === undefined ? me.client.phone : typed[1], { type: "tel", inputmode: "tel", autocomplete: "tel", maxlength: "20", enterkeyhint: "done" }),
        make("button", "plain", w.save, { type: "submit", "data-k": "save" }),
        make("p", "note", news && w[news], { role: "status", hidden: !news })
      ], { id: "you", novalidate: true, submit: save });
    }

    async function save(event) {
      event.preventDefault();
      const name = $("f-name").value.trim();
      const phone = $("f-phone").value.trim();
      const faults = [["name", name ? "" : say().needName], ["phone", !phone || /^[\d\s()+.-]{7,20}$/.test(phone) ? "" : say().badPhone]];
      faults.forEach(function (one) { P.wrong($("w-" + one[0]), one[1]); $("f-" + one[0]).setAttribute("aria-invalid", String(!!one[1])); });
      const bad = faults.find(function (one) { return one[1]; });
      if (bad) return $("f-" + bad[0]).focus();
      const got = await core.account.save({ name: name, phone: phone || null });
      if (!got.ok) return P.wrong($("w-phone"), got.error.code === "bad_request" ? (/name/.test(got.error.field || "") ? say().badName : say().badPhone) : offlineOr(say().errors.server));
      const fresh = await core.account.me();
      if (fresh.ok) me = fresh;
      news = "saved";
      paint();
    }

    function cards() {
      const w = say().account;
      return make("section", "", [make("h3", "", w.cards), make("ul", "", me.cards.map(function (card) {
        const words = w.card(card.brand.charAt(0).toUpperCase() + card.brand.slice(1), card.last4);
        return make("li", "card", [make("span", "", words + (core.mode === "demo" ? " (" + say().sample + ")" : "")), press("link", w.removeCard, "card-" + card.id, async function () {
          const got = await core.account.forgetCard(card.id);
          if (!got.ok) { trouble = offlineOr(say().errors.server); return paint(); }
          load(true);
        }, { "aria-label": w.removeCard + ", " + words })]);
      }))]);
    }

    async function leave() {
      off();
      offAccount();
      await core.account.out();
      show(function () { return signInView("outDone"); });
      focusHead();
    }
  }

  /* ---------- a link to pay an order that was taken by phone or at the counter ---------- */

  function payLinkView(token) {
    let link = null;           // what the shop's link is for
    let state = "looking";     // "looking", "tip", "pay", "paid", "closed", "later"
    let percent = 0;
    let step = null;
    let payment = null;
    let number = null;
    let trouble = "";
    look();
    return { words: function () { if (state === "pay") { paintAround(); step.words(); } else paint(); }, end: function () { if (step) step.end(); } };

    async function look() {
      state = "looking";
      paint();
      link = await core.pay.link(token);
      if (!link.ok) state = ["not_found", "expired", "bad_request", "conflict"].includes(link.error.code) ? "closed" : "later";
      else state = link.paid ? "paid" : "tip";
      paint();
    }

    function plain() { return link.payment.amountCents - (link.payment.tipCents || 0); }
    function tipOf(one) { return one ? link.tips.find(function (tip) { return tip.percent === one; }).cents : 0; }

    function paint() {
      const w = say().paylink;
      const head = heading(w.title);
      const told = { looking: make("p", "big", w.looking), closed: make("p", "wrong", w.wrong, { role: "alert" }), later: make("p", "wrong", say().link.later, { role: "alert" }) }[state];
      if (told) return place.replaceChildren(make("div", "told", [head, told, state === "later" ? press("plain", say().tryAgain, "again", look) : null]));
      if (state === "paid") {
        return place.replaceChildren(make("div", "told", [head, make("p", "big", payment ? w.thanks(core.moneyExact(payment.amountCents)) : w.paid), number ? make("p", "", say().yourNumber(number)) : null,
          core.mode === "demo" ? make("p", "sample", say().nothingSent) : null]));
      }
      const tips = link.tips.length ? make("fieldset", "", [make("legend", "", say().tip), make("div", "tips", [0].concat(link.tips.map(function (tip) { return tip.percent; })).map(function (one) {
        const inside = one ? [make("b", "", one + "%"), make("span", "", P.plainPrice(tipOf(one)))] : make("span", "", say().noTip);
        return press("way" + (one === percent ? " is-on" : ""), inside, "tip-" + one, function () { percent = one; paint(); }, { "aria-pressed": String(one === percent) });
      }))]) : null;
      P.redraw(place, make("div", "told", [head, sums(tipOf(percent)), tips, make("p", "wrong", trouble, { role: "alert", hidden: !trouble }), press("commit", w.go(core.moneyExact(plain() + tipOf(percent))), "go", start)]));
      return null;
    }

    function sums(tip) {
      return make("dl", "totals", speak.moneyRows([[say().yourOrder, plain()]].concat(tip ? [[say().tip, tip]] : [], [[say().paylink.toPay, plain() + tip]])));
    }

    async function start() {
      if (this.getAttribute("aria-disabled") === "true") return;
      const done = P.busy(this, say().working);
      const got = await core.pay.linkStart(token, tipOf(percent));
      done();
      trouble = "";
      if (!got.ok) {
        if (["not_found", "expired"].includes(got.error.code)) state = "closed";
        else if (got.error.code === "conflict") return look();
        else trouble = offlineOr(say().errors.server);
        return paint();
      }
      if (!got.payment) { state = got.paid ? "paid" : "closed"; return paint(); }
      payment = got.payment;
      state = "pay";
      place.replaceChildren(make("div", "told", [make("div", "", null, { id: "around" }), make("div", "", null, { id: "pay-step" })]));
      paintAround();
      step = window.PayStep(core, $("pay-step"), {
        payment: payment, lang: function () { return lang; }, what: "link", token: token, cents: payment.amountCents, terms: false,
        back: link.tips.length ? { words: function () { return say().paylink.changeTip; }, go: function () { over("tip"); } } : null,
        onPaid: function (answer) { number = answer.order ? answer.order.number : null; over("paid"); },
        onOver: function () { over(null); }
      });
      focusHead();
      return null;
    }

    function paintAround() { $("around").replaceChildren(heading(say().paylink.title), sums(payment.tipCents === undefined ? tipOf(percent) : payment.tipCents)); }

    function over(next) {
      step.end();
      step = null;
      if (!next) return look();
      state = next;
      paint();
      focusHead();
      return null;
    }
  }

  /* ---------- the language, and starting ---------- */

  function paintWords() {
    P.paintWords(lang);
    document.title = say().account.title;
    if (view && view.words) view.words();
  }

  /* Which link this is. The core takes the token out of the address, and the entry in the history remembers which one it
     was, so a reload opens the same thing. */
  function route() {
    const mark = (/^#(?:.*&)?(o|in|p)=/.exec(location.hash) || [])[1] || null;
    const was = history.state || {};
    if (mark) {
      const token = core.token(mark);
      if (mark !== "in") history.replaceState({ [mark]: token }, "");
      if (mark === "in" && token) return open(token);
      if (mark === "o") return show(function () { return orderView(token); });
      if (mark === "p") return show(function () { return payLinkView(token); });
    }
    if (was.o) return show(function () { return orderView(was.o); });
    if (was.p) return show(function () { return payLinkView(was.p); });
    if (core.account.signedIn()) return load(false);
    return show(function () { return signInView(null); });
  }

  async function begin() {
    if (!core.shop.preview) document.querySelectorAll(".preview").forEach(function (node) { node.remove(); });
    $("owner").hidden = !core.shop.preview;
    P.shopLinks(core.shop);
    document.querySelectorAll("#to-menu, .top h1 a").forEach(function (link) { link.href = "index.html" + (shown.query || ""); });
    paintWords();
    window.Turn.button($("lang"), {
      flip: function () { lang = lang === "en" ? "es" : "en"; paintWords(); },
      done: function () { core.remember("lang", lang); }
    });
    window.addEventListener("hashchange", route);
    window.addEventListener("popstate", function () { if (!location.hash) route(); });
    const back = await core.pay.resume();        // from the bank's own page, with the same link in the history
    route();
    if (back && back.ok) $("said").textContent = say().paylink.paid;
  }

  begin();
})();
