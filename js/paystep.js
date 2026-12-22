/* The payment step: where the card goes, what paying means, and the button with the amount on it. The card field
   itself belongs to the payment service; in the preview its place says so. Used for an order and for a pay link.

     const step = PayStep(core, place, { payment, lang, what, token, cents, terms, back, onPaid, onOver })
       cents    what the button says       terms    true: the sentence about cancelling belongs here
       back     { words: () => "Change the order", go: fn }, or nothing
       onPaid   (answer) the money is in, or on its way (answer.status "processing")
       onOver   (code) this payment can not be tried again: "expired", "failed" or "undone" (paid too late, and given back)
     step.words()    the page changed its language          step.end()    takes it off the page */
window.PayStep = function (core, place, given) {
  "use strict";

  const P = window.Pieces;
  const say = function () { return window.WORDS[given.lang()]; };
  const payment = given.payment;
  const LOOK = {
    theme: "flat",
    variables: { colorPrimary: "#B8321B", colorBackground: "#FBFAEE", colorText: "#14301F", colorDanger: "#B8321B", borderRadius: "0", fontFamily: "Arial, sans-serif", fontSizeBase: "17px" },
    rules: { ".Input": { border: "1.5px solid #14301F", boxShadow: "none" }, ".Tab": { border: "1.5px solid #14301F", boxShadow: "none" } }
  };

  const bank = P.make("div", "bank");
  const cards = core.shop.preview ? P.make("p", "sample") : null;
  const terms = P.make("p", "terms");
  const fault = P.make("p", "wrong", null, { role: "alert", hidden: true });
  const button = P.make("button", "commit", null, { type: "button", "aria-disabled": "true", click: pay });
  const again = P.make("button", "plain", null, { type: "button", hidden: true, click: mount });
  const back = given.back ? P.make("button", "link", null, { type: "button", click: function () { if (!isBusy) given.back.go(); } }) : null;
  let trouble = "";        // the name of what went wrong, so it can be said again in the other language
  let isBusy = false;
  let isEnded = false;

  place.replaceChildren(...[bank, cards, terms, fault, again, button, back].filter(Boolean));
  words();
  mount();
  return { words: function () { words(); if (core.mode === "demo" && !isBusy) mount(); }, end: end };

  function words() {
    const w = say();
    if (cards) cards.textContent = w.cardsUnknown;
    terms.textContent = [w.chargedNow(core.moneyExact(given.cents)), given.terms ? w.canCancel : ""].join(" ") + (core.shop.preview ? " (" + w.sample + ")" : "");
    button.textContent = isBusy ? w.working : w.pay(core.moneyExact(given.cents));
    again.textContent = w.tryAgain;
    if (back) back.textContent = given.back.words();
    P.wrong(fault, trouble && w.pay_[trouble]);
  }

  function complain(name) {
    trouble = name;
    words();
  }

  async function mount() {
    const w = say();
    const chosen = bank.querySelector("input:checked");      // which answer of the bank is being tried out (?outcomes)
    const wanted = chosen && chosen.value;
    button.setAttribute("aria-disabled", "true");
    again.hidden = true;
    const got = await core.pay.mount(bank, payment, {
      summary: false, appearance: LOOK, keep: { what: given.what, token: given.token || null },
      text: { preview_title: w.cardTitle, preview_note: w.cardNote, outcome_title: w.tryOut, outcome_ok: w.tryOk, outcome_declined: w.tryDeclined, outcome_bank: w.tryBank }
    });
    if (isEnded) return;
    if (!got.ok) {
      again.hidden = false;
      return complain(navigator.onLine ? "field" : "offline");
    }
    const same = wanted && bank.querySelector("input[value='" + wanted + "']");
    if (same && !same.checked) same.click();
    button.setAttribute("aria-disabled", "false");
  }

  async function pay() {
    if (isBusy || button.getAttribute("aria-disabled") === "true") return;
    if (!navigator.onLine) return complain("offline");
    isBusy = true;
    button.setAttribute("aria-disabled", "true");
    complain("");
    const got = await core.pay.confirm();
    isBusy = false;
    if (isEnded) return;
    button.setAttribute("aria-disabled", "false");
    if (got.ok) return given.onPaid(got);
    const error = got.error;
    if (error.final || ["expired", "not_found"].includes(error.code)) return given.onOver(got.status === "undone" ? "undone" : error.code === "payment_failed" ? "failed" : "expired");
    const names = { needs_action: core.mode === "demo" ? "bankDemo" : "bank", bad_request: "form", payment_failed: "declined", rate_limited: "often" };
    complain(names[error.code] || (navigator.onLine ? "server" : "offline"));
    button.focus({ preventScroll: true });
    fault.scrollIntoView({ block: "nearest" });
  }

  function end() {
    isEnded = true;
    core.pay.unmount();
    place.replaceChildren();
  }
};
