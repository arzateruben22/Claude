/* The wiring of the example, and the one to copy.

   shop.js holds the facts, the core knows the rules, parts.js draws the pieces. What is left for a site is here: which
   part goes where, and what happens next. Each page has one function below, picked by <body data-page>.

   A booking takes three steps: a time, the details, the payment. Each step is drawn in #place, and each one can be
   left with the back button of the browser. Leaving the payment gives up what was waiting for it. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const parts = window.CoreParts.make(core);
  const place = document.getElementById("place");
  let open = null;      // the part of the step that is open, to end it when the step is over
  let opener = null;    // the button that opened the step, to give the keyboard back to
  let unpaid = null;    // what waits for its money while the payment step is open
  let shopReady = null; // the prices and services, on their way or here
  const pages = { index: startIndex, account: startAccount, order: startOrder, gift: startGift, owner: startOwner };

  pages[document.body.dataset.page]();
  core.on("notice", function (words) { say(words); });

  /* ---------- small helpers ---------- */

  /* A new element with its words. Text only ever goes on the page as text. */
  function make(tag, text, more) {
    const node = Object.assign(document.createElement(tag), more);
    if (text) node.textContent = text;
    return node;
  }

  function say(words) {
    const notice = document.getElementById("notice");
    notice.textContent = words || "";
    notice.hidden = !words;
  }

  /* One press, one call. The button can not be pressed again until the answer is in, and it says that it is working. */
  async function working(button, task) {
    if (button.getAttribute("aria-disabled") === "true") return null;
    const words = button.textContent;
    button.setAttribute("aria-disabled", "true");
    button.textContent = "One moment";
    const answer = await task();
    button.removeAttribute("aria-disabled");
    button.textContent = words;
    return answer;
  }

  /* ---------- the shop page ---------- */

  /* The buttons first, before anything is waited for: a press on a page that is still loading is not lost. What it
     opens says "One moment" until the catalog is here. */
  async function startIndex() {
    window.addEventListener("popstate", closeStep);
    document.getElementById("back").addEventListener("click", function () { history.back(); });
    document.querySelectorAll("[data-book]").forEach(function (button) {
      button.addEventListener("click", async function () {
        if (await opened()) pickTime(bookingFor(button.dataset.book));
      });
    });
    document.querySelectorAll("[data-pack]").forEach(function (button) {
      button.addEventListener("click", async function () {
        if (await opened()) buyPack(button.dataset.pack);
      });
    });
    document.getElementById("order").addEventListener("change", showTotal);
    document.getElementById("order").addEventListener("submit", sendOrder);
    // Back from the bank's own page: the payment is finished or can be tried again.
    const resumed = core.pay.resume();
    shopReady = resumed.then(function () { return core.catalog(); });
    const back = await resumed;
    const ready = await shopReady;
    if (!ready.ok) say(ready.error.message);
    fillShop();
    core.on("catalog", fillShop);
    core.on("stock", fillShop);
    showTotal();
    if (back) return afterBank(back);
    startAgain();
  }

  /* A step that waits for the shop. False: they went back in the meantime. */
  async function opened() {
    const inside = openStep();
    inside.append(make("p", "One moment"));
    await shopReady;
    return inside.isConnected;
  }

  /* Prices, stock and opening hours come from the catalog, so a change in the console shows here at once. */
  async function fillShop() {
    const answer = await core.catalog();
    if (!answer.ok) return;
    document.querySelectorAll("[data-price]").forEach(function (node) {
      const [list, id] = node.dataset.price.split(".");
      const thing = (answer.shop[list] || []).find(function (one) { return one.id === id; });
      if (thing) node.textContent = core.money(thing.priceCents);
    });
    document.querySelectorAll("[data-left]").forEach(function (node) {
      const stock = answer.stock[node.dataset.left] || {};
      node.textContent = stock.soldOut ? "Sold out" : typeof stock.left === "number" ? stock.left + " left" : "";
    });
    const now = core.open();
    document.getElementById("open").textContent = now.open ? "Open now." : "Closed now.";
  }

  /* A step takes the place of the shop. It is a step in the browser's history too, so "back" does what people expect. */
  function openStep() {
    const step = document.getElementById("step");
    if (step.hidden) history.pushState({ step: true }, "");
    document.getElementById("shop").hidden = true;
    step.hidden = false;
    say("");
    endPart();
    const inside = make("div");
    place.replaceChildren(inside);
    window.scrollTo(0, 0);
    return inside;
  }

  /* An answer that comes in after this is ignored. */
  function endPart() {
    if (unpaid) giveUp(unpaid); // before the part is gone: while the money is on its way the core says so
    unpaid = null;
    if (open) open.destroy();
    open = null;
  }

  /* The time or the stock is free again at once, for them too. The core looks first whether the money is in. */
  async function giveUp(started) {
    const answer = await core.pay.leave(started);
    if (!answer.ok) return say(answer.error.message);
    if (answer.paid && document.getElementById("step").hidden) return showDone(Object.assign({}, started, answer.paid), started.token);
    if (answer.message) say(answer.message);
  }

  function closeStep() {
    endPart();
    place.replaceChildren();
    document.getElementById("step").hidden = true;
    document.getElementById("shop").hidden = false;
    if (opener) opener.focus();
  }

  document.addEventListener("click", function (event) {
    if (event.target.closest("#shop button")) opener = event.target.closest("button");
  });

  /* ---------- booking ---------- */

  function bookingFor(id) {
    const service = core.shop.services.find(function (one) { return one.id === id; });
    const booking = { lines: [{ id: id }] };
    if (service.mode === "table") booking.partySize = Number(document.getElementById("guests").value);
    return booking;
  }

  /* From the account ("Book again", "Order again") and from the waiting list: the choice waits on this device for the next page. */
  function startAgain() {
    const again = core.recall("again");
    if (!again) return;
    core.forget("again");
    if (!document.getElementById("step").hidden) return; // they were faster, and chose something else
    if (again.order) return fillBasket(again);
    if (again.slot) askDetails(again.booking, again.slot);
    else pickTime(again.booking);
    say(again.message);
  }

  function pickTime(booking) {
    open = parts.times(openStep(), booking, {
      focus: true,
      onPick: function (slot) { askDetails(booking, slot); },
      waitUntil: true, // someone who can come on more than one day has a better chance
      onWait: function (date, until) { joinWaitingList(booking, date, until); }
    });
  }

  /* Who it is for, what the service asks, and the terms. The terms have to be on the page before "agreed" is sent. */
  async function askDetails(booking, slot) {
    const inside = openStep();
    const wait = inside.appendChild(make("p", "One moment"));
    const wanted = Object.assign({ kind: "booking", slot: { start: slot.start, resourceId: slot.resourceId } }, booking);
    let quote = await core.quote(wanted);
    if (!inside.isConnected) return;
    if (!quote.ok) return refused(quote.error, booking);
    wait.remove();
    const lines = quote.lines.map(function (line) { return line.name; }).join(", ");
    const form = detailsForm(inside, lines + ", " + core.time.label(slot.start, "full"), questionsFor(booking), "Continue");
    form.terms(quote.policy.sentences);
    const idem = core.idem(); // one for this form: sent twice, it is still one booking
    form.onSend(async function (typed) {
      // With the quote they saw. When it costs something else by now, nothing is booked and the new terms are shown first.
      const answer = await core.book.start(Object.assign({}, booking, {
        slot: wanted.slot, client: form.person(typed), answers: form.answers(typed), agreed: true, quote: quote, idem: idem
      }));
      if (answer.ok) return goOn(inside, "booking", answer, booking);
      quote = form.newPrice(answer.error) || quote;
      form.refuse(answer.error, function () { refused(answer.error, booking); });
    });
  }

  function questionsFor(booking) {
    return booking.lines.reduce(function (all, line) {
      const service = core.shop.services.find(function (one) { return one.id === line.id; });
      return all.concat(service.questions || []);
    }, []);
  }

  function joinWaitingList(booking, date, until) {
    const form = detailsForm(openStep(), "Tell me if something opens", [], "Put me on the list");
    const idem = core.idem();
    form.onSend(async function (typed) {
      const answer = await core.wait.join(Object.assign({}, booking, { date: date, until: until || undefined, client: form.person(typed), idem: idem }));
      if (answer.ok) finish("You are on the list. We will email you when a time opens.");
      else form.refuse(answer.error, function () { refused(answer.error, booking); });
    });
  }

  /* ---------- paying, for everything ---------- */

  /* The answer to a form. Somebody who went back while it was on its way does not get a payment step after all. */
  function goOn(inside, what, started, booking) {
    if (started.payment && !inside.isConnected) return giveUp(started);
    return pay(what, started, booking);
  }

  /* what: "booking", "order" or "purchase". The core confirms it once the money is in; the page only shows the answer.
     Back, or anything else that opens another step, gives up what was started. A reload does not: it can be the way back
     from the bank, and the minutes the time is kept for end by themselves. */
  async function pay(what, started, booking) {
    if (!started.payment) return showDone(started, started.token);
    const inside = openStep();
    unpaid = Object.assign({ kept: { what: what, token: started.token } }, started);
    open = parts.pay(inside, started.payment, {
      what: what,
      token: started.token, // comes back with core.pay.resume(), for the link on the last page
      quote: started.quote, // the price and every discount, above what is charged now
      // The time went to someone else while the card was typed: the next free ones are buttons.
      onNext: booking ? function (slot) { askDetails(booking, slot); } : null,
      onRestart: function () { history.back(); }
    });
    const result = await open.promise;
    if (!result || !result.ok) return;
    unpaid = null;
    showDone(Object.assign({}, started, result), started.token);
  }

  function showDone(result, token) {
    open = parts.done(openStep(), result, { token: token });
  }

  /* Some banks open a page of their own, and the customer comes back to the page they paid on. core.pay.resume() is
     the first thing such a page asks. `kept` is what parts.pay was told before the customer left. */
  function afterBank(result) {
    const kept = result.kept || {};
    if (result.ok) return showDone(result, kept.token);
    if (result.payment && kept.what) pay(kept.what, { payment: result.payment, token: kept.token });
    say(result.error.message);
  }

  /* A refusal that no field of the form can answer. The part says it, and offers the next free times when there are any. */
  function refused(error, booking) {
    open = parts.problem(openStep(), error, {
      onNext: booking ? function (slot) { askDetails(booking, slot); } : null,
      onRestart: booking ? function () { pickTime(booking); } : null
    });
  }

  function finish(words) {
    const inside = openStep();
    const head = make("h2", words, { tabIndex: -1 });
    inside.append(head);
    head.focus();
  }

  /* ---------- the form for who it is ---------- */

  function detailsForm(inside, words, questions, sendWords) {
    const isKnown = core.account.signedIn(); // then the core takes the name and the email from the account
    const head = make("h2", words, { tabIndex: -1 });
    const form = make("form", "", { noValidate: true });
    const asks = make("div");
    const terms = make("div");
    const error = make("p", "", { hidden: true });
    const send = make("button", sendWords, { type: "submit" });
    error.setAttribute("role", "alert");
    form.append(asks, terms, error, send);
    inside.append(head, form);
    const people = isKnown ? [] : [
      { id: "name", type: "name", label: "Name", required: true },
      { id: "email", type: "email", label: "Email", required: true, hint: "We send the confirmation there." }
    ];
    const asked = parts.fields(asks, people.concat(questions));
    head.focus();

    function complain(text) {
      error.textContent = text;
      error.hidden = !text;
    }

    return {
      person: function (typed) { return isKnown ? null : { name: typed.name, email: typed.email }; },
      answers: function (typed) {
        const out = {};
        questions.forEach(function (question) { if (typed[question.id] !== undefined) out[question.id] = typed[question.id]; });
        return out;
      },
      terms: function (sentences) {
        terms.replaceChildren();
        ["now", "later", "cancel"].forEach(function (name) {
          if ((sentences || {})[name]) terms.append(make("p", sentences[name]));
        });
      },
      /* The price moved since the page asked. The refusal brings the new one, and the next press agrees to that. */
      newPrice: function (problem) {
        if (problem.field !== "expectCents" || !problem.quote) return null;
        this.terms((problem.quote.policy || {}).sentences);
        return problem.quote;
      },
      onSend: function (task) {
        form.addEventListener("submit", async function (event) {
          event.preventDefault();
          complain("");
          if (asked.check()) await working(send, function () { return task(asked.read()); });
        });
      },
      /* Every refusal has a code. What was typed stays, unless the time itself is gone or there are other times to offer. */
      refuse: function (problem, elsewhere) {
        if (asked.showError(problem)) return;
        if (problem.slots || ["slot_taken", "closed", "full", "too_soon", "too_far", "out_of_area"].includes(problem.code)) return elsewhere();
        complain(problem.message);
        send.focus();
      }
    };
  }

  /* ---------- an order ---------- */

  function basket() {
    return Array.from(document.querySelectorAll("[data-item]"))
      .map(function (select) { return { id: select.dataset.item, qty: Number(select.value) }; })
      .filter(function (line) { return line.qty > 0; });
  }

  function fillBasket(again) {
    again.order.forEach(function (line) {
      const select = document.querySelector('[data-item="' + CSS.escape(line.id) + '"]');
      if (select) select.value = String(Math.min(line.qty || 1, select.options.length - 1));
    });
    showTotal();
    say(again.message);
    document.getElementById("order").scrollIntoView();
    document.querySelector("[data-item]").focus();
  }

  /* The total comes from the core, with its rules for tax and bundles. The page never adds up prices itself. */
  async function showTotal() {
    const lines = basket();
    const answer = lines.length ? await core.quote({ kind: "order", lines: lines }) : null;
    if (JSON.stringify(lines) !== JSON.stringify(basket())) return; // changed again in the meantime
    document.getElementById("order-total").textContent = core.money(answer && answer.ok ? answer.totalCents : 0);
    orderProblem(answer && !answer.ok ? answer.error.message : "");
  }

  function orderProblem(words) {
    const line = document.getElementById("order-error");
    line.textContent = words;
    line.hidden = !words;
  }

  async function sendOrder(event) {
    event.preventDefault();
    opener = event.submitter || opener;
    const lines = basket();
    if (!lines.length) return orderProblem("Choose at least one thing first.");
    orderProblem("");
    const inside = openStep();
    const wait = inside.appendChild(make("p", "One moment"));
    const [times, asked] = await Promise.all([core.pickup({ lines: lines }), core.quote({ kind: "order", lines: lines })]);
    if (!inside.isConnected) return;
    const choices = pickupChoices(times);
    if (!asked.ok || !choices.length) return refused(asked.error || times.error);
    wait.remove();
    let quote = asked;
    const when = { id: "pickup", type: "choice", label: "When do you want to pick it up?", required: true, value: choices[0].id, choices: choices };
    // A shop that is closed right now says so, and the first time after it opens is chosen.
    if (!times.ok) when.hint = times.error.message;
    const form = detailsForm(inside, "Your order", [when], "Continue");
    form.terms(quote.policy.sentences);
    const idem = core.idem();
    form.onSend(async function (typed) {
      const pickup = typed.pickup === "asap" ? "asap" : Number(typed.pickup);
      const answer = await core.order.start({ lines: lines, pickup: pickup, client: form.person(typed), quote: quote, idem: idem });
      if (answer.ok) return goOn(inside, "order", answer);
      quote = form.newPrice(answer.error) || quote;
      form.refuse(answer.error, function () { refused(answer.error); });
    });
  }

  /* As soon as it can be ready, or one of the times the kitchen still has room for. While the shop is closed there is
     only the second kind, and it comes with the refusal. */
  function pickupChoices(times) {
    const slots = (times.ok ? times.slots : times.error.slots) || [];
    const soonest = times.ok ? [{ id: "asap", name: "As soon as possible, about " + core.time.label(times.readyAt, "time") }] : [];
    return soonest.concat(slots.map(function (slot) { return { id: String(slot.start), name: slot.label }; }));
  }

  /* ---------- a pack ---------- */

  async function buyPack(id) {
    const pack = core.shop.packs.find(function (one) { return one.id === id; });
    const inside = openStep();
    const wait = inside.appendChild(make("p", "One moment"));
    let quote = await core.quote({ kind: "pack", packId: id });
    if (!inside.isConnected) return;
    if (!quote.ok) return refused(quote.error);
    wait.remove();
    const form = detailsForm(inside, pack.name, [], "Continue");
    form.terms(quote.policy.sentences);
    const idem = core.idem();
    form.onSend(async function (typed) {
      // A pack or a plan for work at the customer's address also needs `postal`, so that nobody pays for a place the shop does not go to.
      const answer = await core.pack.start({ packId: id, client: form.person(typed), quote: quote, idem: idem });
      if (answer.ok) return goOn(inside, "purchase", answer);
      quote = form.newPrice(answer.error) || quote;
      form.refuse(answer.error, function () { refused(answer.error); });
    });
  }

  /* ---------- the page behind the emailed links ---------- */

  /* One page takes four links: a booking, a pay link, the waiting list and the sign-in. The part knows which it is. */
  async function startAccount() {
    // First, because it also puts back which link this was: a pay link opens as the same pay link.
    const back = await core.pay.resume();
    parts.fromLink(place, {
      account: { onAgain: bookAgain },
      wait: { onPick: function (slot, wait) { goBook({ booking: bookingOf(wait), slot: slot }); } }
    });
    if (back) say(back.ok ? back.message || "Your bank approved it." : back.error.message);
  }

  function bookAgain(answer) {
    if (!answer.lines.length) return say(answer.message);
    goBook(answer.kind === "order" ? { order: answer.lines, message: answer.message } : { booking: bookingOf(answer), message: answer.message });
  }

  function bookingOf(row) {
    const booking = { lines: row.lines };
    if (row.partySize > 1) booking.partySize = row.partySize;
    return booking;
  }

  function goBook(choice) {
    core.remember("again", choice);
    location.href = "index.html";
  }

  function startOrder() {
    parts.order(place, core.token("o"));
  }

  /* ---------- gift cards ---------- */

  /* With a link: the card that was bought (#g=) or received (#c=). Without one: the form to buy one. */
  async function startGift() {
    const back = await core.pay.resume();
    if (back) return giftAfterBank(back);
    if (isGiftLink()) return parts.fromLink(place);
    sellGift();
    // The link of a card that was just bought leads to this same page, and only the part after the # changes.
    window.addEventListener("hashchange", function () { if (isGiftLink()) location.reload(); });
  }

  function isGiftLink() {
    return /[#&][gc]=/.test(location.hash) || (history.state || {}).corePart !== undefined;
  }

  function sellGift() {
    const amounts = core.shop.gift.amountsCents;
    const form = detailsForm(place, "Give a gift card", [
      { id: "amount", type: "choice", label: "Amount", required: true, choices: amounts.map(function (cents) { return { id: String(cents), name: core.money(cents) }; }) },
      { id: "to", type: "name", label: "Who is it for", required: true, autocomplete: "off" },
      { id: "toEmail", type: "email", label: "Their email", hint: "Leave it empty to print the card yourself.", autocomplete: "off" },
      { id: "message", type: "long", label: "A message" }
    ], "Continue");
    const idem = core.idem();
    form.onSend(async function (typed) {
      const answer = await core.gift.start({
        amountCents: Number(typed.amount), to: { name: typed.to, email: typed.toEmail || null }, from: form.person(typed), message: typed.message || null,
        expectCents: Number(typed.amount), // the amount on the button they chose, which is the price they saw
        idem: idem
      });
      if (answer.ok) payGift(answer);
      else form.refuse(answer.error, function () { say(answer.error.message); });
    });
  }

  async function payGift(started) {
    const inside = make("div");
    place.replaceChildren(inside);
    const step = parts.pay(inside, started.payment, {
      what: "purchase", token: started.token, quote: started.quote, focus: true, onRestart: function () { location.reload(); }
    });
    const result = await step.promise;
    if (result && result.ok) parts.done(inside, Object.assign({}, started, result), { token: started.token });
  }

  function giftAfterBank(result) {
    const token = (result.kept || {}).token;
    if (result.ok) return parts.done(place, result, { token: token });
    if (result.payment) payGift({ payment: result.payment, token: token });
    else sellGift();
    say(result.error.message);
  }

  /* ---------- the owner's page ---------- */

  function startOwner() {
    const script = make("script", "", { src: "../console/console.js" });
    script.addEventListener("load", function () { document.getElementById("waiting").hidden = true; });
    script.addEventListener("error", function () { document.getElementById("waiting").textContent = "The owner's console is not in this copy yet."; });
    document.head.append(script);
  }
})();
