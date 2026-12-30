/* Where choosing ends and money starts: giving a card, booking a visit, and the one payment step both share.

     Marchbank.startGift(args, gift)      args is ready for core.gift.start(), only the idem key is added here
     Marchbank.startBooking(args, visit)  args is ready for core.book.start(), the same

   What is on the page belongs to app.js (Marchbank.giving) and visit.js (Marchbank.visiting). This file asks the core,
   and tells those two what came of it. The core owns the card field: nothing here ever sees a card number. */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank;
  const core = Marchbank.core, make = Marchbank.make, giving = Marchbank.giving, visiting = Marchbank.visiting;
  const NO_LINE = { code: "offline", message: "You’re offline. What you’ve written is safe on this device. Sending it needs a connection." };

  function offline() { return root.navigator.onLine === false; }

  /* One key for one attempt. Pressed twice, or sent again after a dropped line, it is still one card or one visit.
     It is a new attempt when something about it has changed. */
  function attempts() {
    let last = null;
    return {
      get last() { return last; },
      of: function (args) {
        const key = JSON.stringify(args);
        if (!last || last.key !== key) last = { key: key, idem: core.idem(), token: null, at: 0 };
        return last;
      },
      over: function () { last = null; }
    };
  }
  const cards = attempts(), visits = attempts();

  /* The core answers everything it expects with { ok: false }. This is for what nobody expects. */
  async function ask(task) {
    try { return await task(); } catch (error) { root.console.error(error); return { ok: false, error: { code: "server", message: "" } }; }
  }

  /* ---------- the payment step ---------- */

  /* Stripe's own field on the live site, dressed like the other fields of this page. */
  const DRESS = {
    appearance: {
      theme: "flat",
      variables: { colorPrimary: "#15392c", colorText: "#15392c", colorTextSecondary: "#3f5c50", colorTextPlaceholder: "#5e776c", colorBackground: "#fffdf6", colorDanger: "#a92e15",
        borderRadius: "0px", fontFamily: '"Ysabeau Office", sans-serif', fontSizeBase: "18px", fontWeightNormal: "500", fontWeightMedium: "600", spacingUnit: "5px" },
      rules: {
        ".Input": { border: "1.5px solid #15392c", boxShadow: "none", padding: "12px" },
        ".Input:focus": { outline: "3px solid #15392c", outlineOffset: "2px", boxShadow: "none" },
        ".Tab": { border: "1.5px solid #15392c", boxShadow: "none" }, ".Tab--selected": { backgroundColor: "#15392c", color: "#fffdf6" },
        ".Label": { fontWeight: "600", fontSize: "16px" }
      }
    },
    fonts: [{ family: "Ysabeau Office", weight: "500", src: "url(" + new URL("fonts/ysabeau-office.woff2", root.location.href).href + ")" }]
  };

  /* step: { el, label, shown } from giving.pay() or visiting.pay(). way: what this payment is for.
       way.note      the sentence that has to stand above the button
       way.keep      what core.pay.resume() should give back after a bank's own page
       way.failed    (error) the card was refused, and another try is possible
       way.over      (error) this payment can not be tried again
       way.done      (answer) it is paid, or on its way */
  async function payHere(step, payment, way) {
    const place = make("div", { class: "paying", "aria-busy": "true" }, make("p", {}, "Looking for the card field"));
    const button = make("button", { class: "main", type: "button", "aria-disabled": "true" }, step.label);
    step.el.replaceChildren.apply(step.el, [place, way.note ? make("p", { class: "paying__note" }, way.note) : "", button].filter(Boolean));
    let ready = false, busy = false;

    async function mount() {
      const answer = await ask(function () { return core.pay.mount(place, payment, Object.assign({ summary: false, keep: way.keep }, DRESS)); });
      if (!button.isConnected) return;
      place.removeAttribute("aria-busy");
      ready = answer.ok;
      button.removeAttribute("aria-disabled");
      button.textContent = ready ? step.label : "Try again";
      if (!ready) { place.replaceChildren(); way.failed(answer.error); }
    }
    button.addEventListener("click", async function () {
      if (busy || button.getAttribute("aria-disabled") === "true") return;
      if (offline()) return way.failed(NO_LINE);
      way.clear();
      busy = true;
      button.setAttribute("aria-disabled", "true");
      button.textContent = "One moment";
      if (!ready) { busy = false; return mount(); }
      if (way.busy) way.busy(true);
      const answer = await ask(function () { return core.pay.confirm(); });
      busy = false;
      if (way.busy) way.busy(false);
      button.removeAttribute("aria-disabled");
      button.textContent = step.label;
      // Paid is paid, also when the step was closed in the meantime.
      if (answer.ok) return way.done(answer);
      if (!button.isConnected) return way.left && way.left();
      const code = answer.error.code;
      if (answer.error.final || ["expired", "slot_taken", "not_found", "conflict"].includes(code)) { core.pay.unmount(); return way.over(answer.error); }
      way.failed(answer.error);
      button.focus({ preventScroll: true });
    });
    await step.shown;               // the field measures itself, so it has to be on the page first
    if (button.isConnected) await mount();
  }

  /* ---------- giving a card ---------- */

  /* What the page needs to show the card again after the bank's page. No email address is in it. */
  function cardOf(gift) {
    return { to: gift.to, words: gift.words, from: gift.from, sign: gift.sign, cents: gift.cents, own: gift.own, serviceId: gift.serviceId, paper: gift.paper, how: gift.how, day: gift.day };
  }

  Marchbank.startGift = async function (args, gift) {
    if (offline()) return giving.failed(NO_LINE);
    const mine = cards.of(args), card = cardOf(gift);
    let answer = await ask(function () { return core.gift.start(Object.assign({}, args, { idem: mine.idem })); });
    if (answer.ok && !answer.payment && (answer.purchase || {}).status !== "paid") {      // an attempt that was left lying and has run out
      cards.over();
      answer = await ask(function () { return core.gift.start(Object.assign({}, args, { idem: cards.of(args).idem })); });
    }
    if (!answer.ok) {
      if (answer.error.code === "conflict") cards.over();
      return giving.failed(answer.error);
    }
    if (!answer.payment) return giftDone(answer.token, card, answer);
    payGift(answer.payment, answer.token, card);
  };

  function payGift(payment, token, card) {
    return payHere(giving.pay(), payment, {
      note: "Gift cards can’t be returned once they’ve been used. Before that, ask us.",
      keep: { what: "gift", token: token, card: card },
      clear: giving.clear, failed: giving.failed,
      over: function (error) { cards.over(); giving.over(error); },
      done: function (answer) { giftDone(token, card, answer); }
    });
  }

  function giftDone(token, card, answer) {
    cards.over();
    core.pay.unmount();
    const own = token ? "gift.html#g=" + encodeURIComponent(token) : null;
    giving.sent({ own: own, waiting: answer.status === "processing" }, card);
  }

  /* ---------- booking a visit ---------- */

  const NOT_THEN = ["slot_taken", "closed", "too_soon", "too_far", "sold_out", "out_of_area"];

  Marchbank.startBooking = async function (args, visit) {
    if (offline()) return visiting.failed(NO_LINE);
    await going;
    const mine = visits.of(args);
    let answer = await ask(function () { return core.book.start(Object.assign({}, args, { idem: mine.idem })); });
    if (answer.ok && !answer.payment && ["expired", "cancelled"].includes((answer.booking || {}).status)) {
      visits.over();
      answer = await ask(function () { return core.book.start(Object.assign({}, args, { idem: visits.of(args).idem })); });
    }
    if (!answer.ok) {
      if (answer.error.code !== "server") visits.over();
      return refused(answer.error);
    }
    if (!answer.payment) return visitDone(answer.token, visit, answer);
    const last = visits.last;
    if (!last.token) { last.token = answer.token; last.at = core.time.now(); }
    payVisit(answer.payment, answer.token, visit, last.at);
  };

  /* The payment step was closed without paying. The time that was kept for it is let go at once, so that it is not in
     the way of the same person choosing again. visit.js calls this whenever that step closes. */
  let going = null, inBank = false;
  Marchbank.letGo = function () {
    const last = visits.last;
    if (!last || !last.token || inBank) return Promise.resolve();
    visits.over();
    going = ask(function () { return core.manage.cancel(last.token); });
    return going;
  };

  function refused(error) {
    if (NOT_THEN.includes(error.code)) return visiting.taken(error);
    if (["code_invalid", "gift_invalid", "gift_empty"].includes(error.code) || error.field === "giftCode") return visiting.badCode(error);
    visiting.failed(error);
  }

  function payVisit(payment, token, visit, startedAt) {
    const keepMinutes = core.shop.booking.holdMinutes;
    const left = function () { return Math.max(0, Math.ceil(keepMinutes - (core.time.now() - startedAt) / 60000)); };
    const step = visiting.pay({ cents: payment.amountCents, minutes: left() });
    return payHere(step, payment, {
      note: step.terms,
      keep: { what: "visit", token: token, visit: { serviceId: visit.serviceId, date: visit.date, slot: visit.slot, options: visit.options, name: visit.name }, at: startedAt },
      busy: function (yes) { inBank = yes; },          // a time that is being paid for is never let go
      left: Marchbank.letGo,
      clear: visiting.clear,
      failed: function (error) { visiting.failed(error, left()); },
      over: function (error) {
        visits.over();
        if (error.code === "slot_taken") return visiting.taken(error);
        visiting.over(left() ? error : { code: "expired" });
      },
      done: function (answer) { visitDone(token, visit, answer); }
    });
  }

  function visitDone(token, visit, answer) {
    visits.over();
    core.pay.unmount();
    core.remember("me", visit.keep ? { name: visit.name.trim(), email: visit.email.trim(), phone: visit.phone.trim() } : null, { personal: true });
    visiting.booked(answer.booking, { manage: token ? "account.html#m=" + encodeURIComponent(token) : null, waiting: answer.status === "processing" });
  }

  /* ---------- back from the bank's own page ---------- */

  (async function () {
    const answer = await ask(core.pay.resume);
    if (!answer) return;
    const kept = answer.kept || {};
    if (kept.what === "gift") {
      giving.restore(kept.card);
      if (answer.ok) return giftDone(kept.token, kept.card, answer);
      if (!answer.payment) return giving.failed(answer.error);
      await payGift(answer.payment, kept.token, kept.card);
      return giving.failed(answer.error);
    }
    if (kept.what === "visit") {
      if (answer.ok) return visitDone(kept.token, Object.assign({ keep: !!core.recall("me"), email: "", phone: "" }, core.recall("me"), kept.visit), answer);
      const visit = await visiting.restore(kept.visit);
      if (!visit || !answer.payment) return visiting.taken(answer.error);
      await payVisit(answer.payment, kept.token, visit, kept.at);
      return visiting.failed(answer.error, Math.max(0, Math.ceil(core.shop.booking.holdMinutes - (core.time.now() - kept.at) / 60000)));
    }
    Marchbank.say(Marchbank.sayError(answer.error));
  })();
})(window);
