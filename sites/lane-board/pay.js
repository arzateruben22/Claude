/* From "Pay $42" to the code: start the purchase, the payment step, then the page of the code.

   SkylarkPay(order, ui) is called by checkout.js. order.kind is the core's start call and order.args what it takes.
   The payment step itself is the core's: this file never sees a card. */
(function () {
  "use strict";

  const C = window.Common, core = C.core, build = C.build;

  window.SkylarkPay = async function (order, ui) {
    if (navigator.onLine === false) return ui.back("You're offline, so nothing was sent. " + ui.still() + " Try again when you have a signal.", true);
    const answer = await core[order.kind].start(order.args);
    if (!answer.ok) return refused(answer.error, ui);
    if (!answer.payment) return finish(order, answer, ui);                  // a gift card paid for all of it
    showStep(order, answer, ui);
  };

  /* A field says what is wrong with it. Anything else stands above the button, and what was typed stays. */
  function refused(error, ui) {
    if (["conflict", "expired"].includes(error.code)) ui.fresh();
    if (ui.refuse(error)) return;
    const own = {
      server: "We couldn't reach the shop, so nothing was charged. " + ui.still() + " Try again in a moment.",
      expired: "That took too long, so nothing was charged. " + ui.still() + " Press the button again.",
      conflict: "Something changed while you were paying. Nothing was charged. Press the button again."
    }[error.code];
    ui.back(own || error.message, true);
  }

  // ---------------------------------------------------------------- the step

  function row(label, cents, big) {
    return build("tr", big ? { class: "is-total" } : {}, [build("th", { scope: "row", text: label }), build("td", { text: (cents < 0 ? "-" : "") + core.moneyExact(Math.abs(cents)) })]);
  }

  /* The bill once more, now in the shop's own numbers. */
  function bill(order, quote) {
    const rows = [];
    (quote.lines || []).forEach(function (line) {
      const extras = line.options || [];
      const added = extras.reduce(function (sum, one) { return sum + one.cents; }, 0);
      rows.push(row((order.mode === "wash" ? "No. " + order.number + " " : "") + line.name + (order.mode === "wash" ? ", " + C.sizeWord(order.size) : ""), line.totalCents - added));
      extras.forEach(function (one) { rows.push(row(one.name, one.cents)); });
    });
    if (!rows.length) rows.push(row("Gift card", quote.subtotalCents));
    (quote.discounts || []).forEach(function (one) { rows.push(row(one.label, -one.cents)); });
    if (quote.tipCents) rows.push(row("Tip", quote.tipCents));
    if (quote.giftCents) rows.push(row("Gift card", -quote.giftCents));
    rows.push(row(order.kind === "plan" ? "Total today" : "Total", quote.dueNowCents, true));
    return build("table", { class: "sums" }, [build("caption", { class: "vh", text: "Total" }), build("tbody", {}, rows)]);
  }

  function showStep(order, answer, ui) {
    const isDemo = core.mode === "demo";
    const numeral = order.number ? build("span", { class: "picked__no", text: String(order.number), "aria-hidden": "true" }) : null;
    const place = build("div", {});
    const node = build("div", { class: "paying" }, [
      build("header", { class: "sheet__top" }, [
        build("h2", { tabindex: "-1", text: "Payment" }),
        C.button("Back", "link", function () { history.back(); })
      ]),
      build("div", { class: "picked" }, [numeral, build("p", { class: "picked__what" }, [
        build("b", { text: order.number ? order.name : ui.title }),
        build("span", { text: describe(order) })
      ])]),
      bill(order, answer.quote || {}),
      place
    ]);
    const words = isDemo ? "Pay {amount} (preview, no charge)" : "Pay {amount}";
    const part = core.parts.pay(place, answer.payment, {
      what: "purchase", token: answer.token, focus: false, appearance: C.cardLook.appearance, fonts: C.cardLook.fonts, level: 3,
      text: {
        title: "Card", pay: words, pay_plan: words, restart: "Go back",
        error_payment_failed: "That card was turned down, so you haven't paid yet. Try another one. " + ui.still(),
        lost: "That card was turned down too often. Nothing was charged. " + ui.still()
      },
      onRestart: function () { ui.fresh(); history.back(); }
    });
    // What the page needs to go on with, if the bank sends the customer to its own page and back.
    core.remember("buying", { mode: order.mode, last: order.last, number: order.number, name: order.name, size: order.size, extras: (order.args.lines || [{}])[0].options || [], tip: order.args.tipCents || 0, amount: order.args.amountCents || null, keep: order.keep });
    ui.show(node, numeral, function () { part.destroy(); });
    waitFor(part, order, answer, ui);
  }

  async function waitFor(part, order, answer, ui) {
    const result = await part.promise;
    if (result && result.ok) finish(order, answer, ui);
    else if (result && result.error) ui.fresh();                            // this payment is over. The part offers the way back
  }

  /* "SUV or truck, with hand wax", "All month, SUV or truck", "Five washes, car", "For Ana". */
  function describe(order) {
    if (order.mode === "gift") return "For " + order.args.to.name;
    const size = C.sizeOf(order.size).name;
    if (order.mode === "month") return "All month, " + C.sizeWord(order.size);
    if (order.mode === "book") return "Five washes, " + C.sizeWord(order.size);
    const extras = order.last.extras.map(function (id) { return core.shop.options.find(function (one) { return one.id === id; }).name.toLowerCase(); });
    return size + (extras.length ? ", with " + C.joined(extras) : "");
  }

  // ---------------------------------------------------------------- paid

  function finish(order, answer, ui) {
    if (order.last) core.remember("last", order.last);
    if (order.keep) {
      const who = order.args.client || order.args.from;
      core.remember("me", { name: who.name, email: who.email }, { personal: true });
    } else core.remember("me", null);
    core.remember("buying", null);
    C.kept.save(answer.token, { n: order.number, at: core.time.now() });
    ui.fresh();
    const numeral = document.querySelector(".picked__no");
    if (numeral) numeral.style.viewTransitionName = "glass";              // it grows into the windshield of the next page
    ui.leave("pass.html#g=" + answer.token);
  }

  // ---------------------------------------------------------------- back from the bank's own page

  (async function () {
    const result = await core.pay.resume();
    if (!result) return;
    const was = core.recall("buying"), S = window.Skylark, token = result.kept && result.kept.token;
    if (result.ok && token) {
      if (was && was.last) core.remember("last", was.last);
      core.remember("buying", null);
      C.kept.save(token, { n: was ? was.number : null, at: core.time.now() });
      return location.replace("pass.html#g=" + token);
    }
    if (!was) return S.byId("announce").textContent = result.error.message;
    // The bank said no. The sheet opens as it was, on the sentence that says so.
    if (was.mode === "month") S.choice.month = washOf(was.number);
    else if (was.mode === "book") S.choice.wash = washOf(was.number);
    else if (was.mode === "wash") Object.assign(S.choice, { wash: was.last.wash, extras: was.extras, tip: was.tip });
    else S.choice.amount = was.amount;
    if (was.size) S.choice.size = was.size;
    S.paint();
    window.Checkout.open(was.mode, null, null);
    requestAnimationFrame(function () { requestAnimationFrame(function () { window.Checkout.back(result.error.code === "payment_failed" ? "That card was turned down, so you haven't paid yet. Try another one. " + window.Checkout.still() : result.error.message, true); }); });
  })();

  function washOf(n) { return Object.keys(C.site.numbers).find(function (id) { return C.site.numbers[id] === n; }); }
})();
