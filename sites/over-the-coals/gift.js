/* Selling a gift card: the amount is painted on the pit, the form is one short column, the payment takes its place. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP), shop = core.shop, Food = window.Food, look = Food.card();
  const byId = function (id) { return document.getElementById(id); };
  const SURE = { "to.name": "g-to", "to.email": "g-to-email", "from.name": "g-from", "from.email": "g-email", message: "g-message", deliverAt: "g-day", amountCents: "g-other" };
  let cents = shop.gift.amountsCents[0], isOther = false, sent = null, started = null, step = null, isBusy = false, isDone = false;

  function make(tag, className, words) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (words !== undefined) node.textContent = words;
    return node;
  }

  function wrong(id, words) {
    const input = byId(id), box = input.closest(".field"), before = byId(id + "-wrong"), hint = id === "g-to-email" ? "g-to-more " : "";
    if (before) before.remove();
    box.classList.toggle("is-wrong", !!words);
    input.toggleAttribute("aria-invalid", !!words);
    if (!words) return hint ? input.setAttribute("aria-describedby", hint.trim()) : input.removeAttribute("aria-describedby");
    const line = make("p", "wrong", words);
    line.id = id + "-wrong";
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", hint + line.id);
    input.after(line);
  }

  function trouble(words, press, action) {
    const place = byId("g-trouble");
    place.replaceChildren();
    place.hidden = !words;
    if (!words) return;
    place.append(make("p", "", words));
    if (!press) return;
    const node = make("button", "link", press);
    node.type = "button";
    node.addEventListener("click", action);
    place.append(node);
  }

  /* ---------- the amount ---------- */

  /* What it buys at the counter, tax counted in, so the number is true at the window. */
  function buys() {
    const plate = shop.items.find(function (one) { return one.id === "tritip-plate"; });
    const count = Math.floor(cents / (plate.priceCents * (1 + shop.tax.percent / 100)));
    return count < 1 ? "Toward catering or food at the counter" : count === 1 ? "A tri-tip plate at the counter" : count + " tri-tip plates at the counter";
  }

  /* More on the grate for more money. Nobody is told a number. */
  function worth() { return Math.min(14, Math.round(4 + cents / 2500)); }

  function isAmount() { return cents >= shop.gift.minCents && cents <= shop.gift.maxCents; }

  function paint() {
    Food.band(isAmount() ? { big: core.money(cents), word: "to spend here", lines: [buys(), "Or toward catering, for 20 to 300"], roasts: worth() } : { big: "$", word: "How much?", lines: ["From " + core.money(shop.gift.minCents) + " to " + core.money(shop.gift.maxCents)] });
    byId("amounts").querySelectorAll("button").forEach(function (node) { node.setAttribute("aria-pressed", String(node.value === (isOther ? "other" : String(cents)))); });
    byId("other-field").hidden = !isOther;
    byId("g-go").textContent = isAmount() ? "Go on to pay " + core.money(cents) : "Go on to pay";
    byId("g-terms").textContent = (isAmount() ? core.money(cents) + " is charged now" : "The amount is charged now") + ", with no tax or fee. What is left on the card stays on it.";
  }

  function drawAmounts() {
    const place = byId("amounts");
    shop.gift.amountsCents.concat("other").forEach(function (value) {
      const node = make("button", "time", value === "other" ? "Another amount" : core.money(value));
      node.type = "button";
      node.value = String(value);
      node.addEventListener("click", function () {
        isOther = value === "other";
        cents = isOther ? Number(byId("g-other").value) * 100 || 0 : value;
        paint();
        if (isOther) byId("g-other").focus();
      });
      place.append(node);
    });
    byId("g-other").addEventListener("input", function () {
      cents = Number(byId("g-other").value.replace(/\D/g, "")) * 100;
      wrong("g-other", "");
      paint();
    });
  }

  /* ---------- the form ---------- */

  function value(id) { return byId(id).value.trim(); }
  function isEmail(words) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(words); }

  function check() {
    const them = value("g-to-email");
    wrong("g-other", isAmount() ? "" : "Between " + core.money(shop.gift.minCents) + " and " + core.money(shop.gift.maxCents) + ".");
    wrong("g-to", value("g-to") ? "" : "We write this name on the card.");
    wrong("g-to-email", !them || isEmail(them) ? "" : "Check this address, or leave it empty and print the card.");
    wrong("g-from", value("g-from") ? "" : "They will want to know who it is from.");
    wrong("g-email", isEmail(value("g-email")) ? "" : "We need this to send you the receipt.");
    const bad = byId("form").querySelector("[aria-invalid]");
    if (bad) bad.focus();
    return !bad;
  }

  function request() {
    const day = value("g-to-email") && value("g-day"), at = day ? core.time.toMs(day, 9 * 60) : 0;
    return {
      amountCents: cents, to: { name: value("g-to"), email: value("g-to-email") || null }, from: { name: value("g-from"), email: value("g-email") },
      message: value("g-message") || undefined, deliverAt: at > core.time.now() ? at : undefined
    };
  }

  async function send() {
    if (isBusy || !check()) return;
    const wanted = request(), what = JSON.stringify(wanted);
    if (started && started.what === what && started.until > core.time.now()) return openPay();
    if (navigator.onLine === false) return trouble("You’re offline. What you typed is still here.", "Try again", send);
    if (!sent || sent.what !== what) sent = { what: what, idem: core.idem() };
    trouble("");
    isBusy = true;
    byId("g-go").setAttribute("aria-disabled", "true");
    byId("g-go").textContent = "One moment";
    const answer = await core.gift.start(Object.assign({ idem: sent.idem }, wanted));
    isBusy = false;
    byId("g-go").removeAttribute("aria-disabled");
    paint();
    if (!answer.ok) return refused(answer.error);
    started = Object.assign({ what: what, until: core.time.now() + 10 * 60 * 1000 }, answer);
    openPay();
  }

  function refused(error) {
    const at = SURE[error.field];
    if (at === "g-other" && !isOther) return trouble(error.message);
    if (at) { wrong(at, error.message); return byId(at).focus(); }
    if (["expired", "conflict"].includes(error.code)) sent = null;
    if (["rate_limited", "bad_request", "not_allowed", "too_far"].includes(error.code)) return trouble(error.message);
    trouble("We couldn’t reach the shop, and nothing was charged. Try again, or call " + shop.phoneLabel + ".", "Try again", send);
  }

  /* ---------- the payment, and what comes after it ---------- */

  function stepNow() { return (history.state || {}).step || null; }

  function openPay() {
    if (stepNow() !== "pay") history.pushState({ step: "pay" }, "");
    const place = byId("step"), box = make("div");
    byId("ask").hidden = true;
    const change = make("button", "link", "Change something");
    change.type = "button";
    change.addEventListener("click", function () { history.back(); });
    place.replaceChildren(make("h2", "", "Pay " + core.money(cents)), make("p", "lede", "A gift card for " + value("g-to") + "."), change, box);
    place.hidden = false;
    endStep();
    step = core.parts.pay(box, started.payment, {
      what: "gift", token: started.token, level: 3, appearance: look.appearance, fonts: look.fonts, text: { title: "Your card", pay: "Pay {amount}" },
      on: function (what) { if (what === "lost") started = sent = null; },
      onRestart: function () { history.back(); }
    });
    step.promise.then(function (result) { if (result && result.ok) done(Object.assign({}, started, result)); });
    byId("band").scrollIntoView({ block: "start", behavior: "instant" });
    place.focus({ preventScroll: true });
  }

  function endStep() {
    if (step) step.destroy();
    step = null;
  }

  function linkOf(token) { return shop.links.gift + "#g=" + encodeURIComponent(token); }

  function done(result) {
    const detail = started ? JSON.parse(started.what) : null;
    history[stepNow() === "pay" ? "replaceState" : "pushState"]({ step: "done", token: result.token }, "");
    endStep();
    started = sent = null;
    isDone = true;
    byId("ask").hidden = true;
    const place = byId("step"), head = make("h2", "", result.status === "processing" ? "Almost there" : "The gift card is ready.");
    head.tabIndex = -1;
    const to = (detail || {}).to || {}, words = result.status === "processing" ? result.message
      : detail && detail.deliverAt ? "We email it to " + to.name + " on " + core.time.label(detail.deliverAt, "date") + "."
      : to.email ? "We email it to " + to.name + " now. Your receipt goes to you."
      : "Open it to print it, or to read the number to someone.";
    const open = make("a", "button red", to.email ? "See the card" : "Open and print it");
    open.href = linkOf(result.token);
    const again = make("button", "link", "Buy another one");
    again.type = "button";
    again.addEventListener("click", function () { history.pushState(null, ""); leaveDone(); });
    place.replaceChildren(head, make("p", "lede", words), open);
    if (core.mode === "demo") {
      const mail = make("p", "mailed", "In the real one this comes by email. "), link = make("a", "", "Open it here");
      link.href = open.href;
      mail.append(link, ".");
      place.append(mail, make("p", "c-note", "Preview. This is not sent to the shop. Nothing is booked or charged."));
    }
    place.append(again);
    place.hidden = false;
    byId("band").scrollIntoView({ block: "start", behavior: "instant" });
    head.focus({ preventScroll: true });
  }

  function leaveDone() {
    isDone = false;
    byId("form").reset();
    showForm();
  }

  function showForm() {
    endStep();
    byId("step").hidden = true;
    byId("ask").hidden = false;
    byId("when-field").hidden = !value("g-to-email");
    paint();
  }

  window.addEventListener("popstate", function () {
    if (stepNow() === "pay" && started && started.until > core.time.now()) return openPay();
    if (stepNow()) return;
    if (isDone) return leaveDone();
    const wasPaying = !!step;
    showForm();
    if (wasPaying) trouble(started ? "The payment wasn’t finished, and nothing was charged. What you typed is still here." : "That payment is over and nothing was charged. You can start again.");
  });

  async function start() {
    drawAmounts();
    const today = core.time.today();
    byId("g-day").min = today;
    byId("g-day").max = (Number(today.slice(0, 4)) + 1) + today.slice(4);
    byId("g-to-email").addEventListener("input", function () { byId("when-field").hidden = !value("g-to-email"); });
    byId("form").addEventListener("submit", function (event) { event.preventDefault(); send(); });
    paint();
    const back = await core.pay.resume();
    if (!back) {
      const state = history.state || {};
      return state.step === "done" && state.token ? done({ token: state.token }) : state.step && history.replaceState(null, "");
    }
    if (back.ok) return done(Object.assign({ token: (back.kept || {}).token }, back));
    trouble(back.error.message);
  }

  start();
})();
