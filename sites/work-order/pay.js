/* From the last tick to the copy in the customer's hand.

   The first press books: the core keeps the time and opens the payment. The payment step then stands in box 8, and the
   same button finishes it. One idem goes with one order, however often the button is pressed. The step is left by
   changing anything on the order, by "Let it go" or by the phone's Back button, and then the time is given back. */
(function () {
  "use strict";

  const page = window.WorkOrder, core = page.core, paper = page.paper, choice = page.choice;
  const { $, make, say, clock, exact, dollars, shortDay } = paper;
  const DONE = "work-order:done";
  const KEPT = "Nothing was charged. Your order is still filled in.";

  let open = null;             // the order in the payment step
  let sent = { key: "", idem: "" };

  /* ---------- small things ---------- */

  /* The same order sent twice is one booking. Another order, or one that was let go, is a new one. */
  function idemFor(request) {
    const key = JSON.stringify(request);
    if (sent.key !== key) sent = { key: key, idem: core.idem() };
    return sent.idem;
  }

  function forgetIdem() { sent = { key: "", idem: "" }; }

  function doneWords(label) { return core.mode === "demo" ? "Finish (preview, no charge)" : label; }

  function manageLink(token) { return token ? core.shop.links.manage + "#m=" + encodeURIComponent(token) : null; }

  /* The step has a place in the browser's history, so Back closes it. An entry left over from a step that was closed
     by a change is used again. */
  function intoHistory() {
    const state = history.state || {};
    if (state.over) history.replaceState({ paying: true }, "");
    else if (!state.paying) history.pushState({ paying: true }, "");
  }

  function show(node) { node.scrollIntoView({ behavior: window.CoreKit.still() ? "auto" : "smooth", block: "start" }); }

  /* ---------- booking ---------- */

  function book() {
    if (navigator.onLine === false) return page.miss(8, paper.problem());
    const typed = page.contact();
    const request = { lines: page.lines(), slot: { start: choice.slot.start, resourceId: choice.slot.resourceId }, client: typed.client, vehicle: typed.vehicle, agreed: true };
    if (typed.note) request.note = typed.note;
    if (choice.code) request.code = choice.code;
    if (choice.giftCode) request.giftCode = choice.giftCode;
    const mine = open = { slot: choice.slot, left: false };
    page.clearMiss(8);
    page.setStep({ label: "", busy: true });
    // Any bay will do, so a bay that was taken in the meantime is not a reason to say no.
    delete request.slot.resourceId;
    core.book.start(Object.assign({ idem: idemFor(request) }, request)).then(function (answer) {
      if (open !== mine) return;
      if (!answer.ok) { open = null; page.setStep(null); return refused(answer.error); }
      if (!answer.payment) return finish(answer.booking, answer.token, answer.booking.status === "pending" ? answer.message : null);
      mine.token = answer.token;
      mine.booking = answer.booking;
      const terms = answer.quote.policy.sentences;
      if (terms.cancel) page.showTerms(terms.cancel);
      askForCard(mine, answer.payment);
    });
  }

  /* The card, in box 8 under the terms. */
  function askForCard(mine, payment) {
    const place = $("pay"), kept = make("p", null, { className: "pay__kept" }), step = make("div"), wrong = make("p", null, { className: "miss", hidden: true });
    const head = make("h3", payment.mode === "setup" ? "Your card, to keep on file" : "Pay " + exact(payment.amountCents), { className: "lab", tabIndex: -1 });
    const away = make("button", "Let it go", { type: "button", className: "link" });
    wrong.setAttribute("role", "alert");
    if (mine.slot) kept.append(paper.when(mine.slot.start).replace(", ", " at ") + " is kept for you for " + core.shop.booking.holdMinutes + " minutes. ");
    kept.append(away);
    away.addEventListener("click", function () { if (!mine.busy) history.back(); });
    place.replaceChildren(head, kept, step, wrong);
    mine.wrong = wrong;
    intoHistory();
    const state = {
      label: doneWords(payment.mode === "setup" ? "Save card and book" : "Pay " + dollars(payment.amountCents) + " deposit"),
      busy: true, press: function () { finishPaying(mine, state); }, drop: function (why) { letGo(mine, why); }
    };
    page.setStep(state);
    head.focus({ preventScroll: true });
    show($("terms-now"));
    function mount() {
      paper.step(step, payment, { what: "booking", token: mine.token, remember: $("order").elements.remember.checked }).then(function (ready) {
        if (open !== mine) return;
        state.busy = false;
        if (!ready.ok) {
          complain(wrong, ready.error.message);
          state.label = "Try again";
          state.press = function () { wrong.hidden = true; state.busy = true; page.setStep(state); mount(); };
        } else {
          state.label = doneWords(payment.mode === "setup" ? "Save card and book" : "Pay " + dollars(payment.amountCents) + " deposit");
          state.press = function () { finishPaying(mine, state); };
        }
        page.setStep(state);
      });
    }
    mount();
  }

  function complain(node, words) { node.hidden = false; say(node, ""); say(node, words); }

  function finishPaying(mine, state) {
    if (navigator.onLine === false) return complain(mine.wrong, paper.payWords());
    mine.wrong.hidden = true;
    mine.busy = state.busy = true;
    page.setStep(state);
    core.pay.confirm().then(function (answer) {
      if (open !== mine) return;
      mine.busy = state.busy = false;
      if (answer.ok) return finish(answer.booking || mine.booking, mine.token, answer.status === "processing" ? "Your payment is still going through. We'll email you when it's done." : null);
      const error = answer.error || {};
      if (!error.final && ["expired", "slot_taken", "not_found", "conflict"].indexOf(error.code) === -1) {
        page.setStep(state);
        complain(mine.wrong, paper.payWords(error));
        mine.wrong.scrollIntoView({ block: "nearest" });
        return;
      }
      // It can not be finished any more: the ten minutes are over, or the time went to someone else.
      closeStep();
      forgetIdem();
      if (error.code === "slot_taken") return page.slotTaken(error.next);
      page.miss(8, error.code === "expired" ? "The time we kept for you ran out. Nothing was charged. Your order is still filled in, so press the button again." : paper.payWords(error));
      page.openDiary(true, true);
    });
  }

  function closeStep() {
    open = null;
    core.pay.unmount();
    $("pay").replaceChildren();
    if ((history.state || {}).paying) history.replaceState({ over: true }, "");
    page.setStep(null);
  }

  /* The customer walked away from the payment. The time goes back to the shop, and the order stays as it is. */
  function letGo(mine, why) {
    closeStep();
    forgetIdem();
    page.miss(8, why, true);
    if (mine.token) core.manage.cancel(mine.token).then(function () { page.openDiary(true, true); });
  }

  addEventListener("popstate", function () {
    if (!open || (history.state || {}).paying) return;
    if (open.busy || !open.token) return history.pushState({ paying: true }, "");       // the bank is being asked: wait for its answer
    letGo(open, KEPT);
    $("agree-row").scrollIntoView({ block: "center" });
  });

  /* Why the core said no, at the box where it can be put right. */
  function refused(error) {
    const code = error.code, name = String(error.field || "").split(".").pop();
    if (code === "slot_taken" || code === "sold_out") return page.slotTaken(error.next);
    if (["closed", "too_soon", "too_far", "out_of_area"].indexOf(code) !== -1) {
      page.change({ slot: null });
      page.dayWords(error.message);
      page.openDiary(true);
      return page.goTo($("day-says"));
    }
    if (code === "code_invalid") return withoutCode({ code: null }, error.message + " We took it off, so look at the total again.");
    if (code === "gift_empty" || code === "gift_invalid") return withoutCode({ giftCode: null, giftCents: 0 }, error.message + " We took the card off, so look at the total again.");
    if ($("f-" + name) && ["name", "email", "phone", "year", "make", "model", "color", "plate", "note"].indexOf(name) !== -1) {
      page.wrongField(name, error.message);
      page.goTo($("box-7"));
      return $("f-" + name).focus({ preventScroll: true });
    }
    if (code === "conflict" || code === "expired") forgetIdem();
    page.miss(8, paper.problem(error));
    $("miss-8").scrollIntoView({ block: "center" });
  }

  function withoutCode(patch, words) {
    page.change(patch);
    const out = $("code-say");
    out.classList.add("is-bad");
    say(out, words);
    page.goTo($("box-5"));
    $("f-code").focus({ preventScroll: true });
  }

  function finish(booking, token, waiting) {
    open = null;
    if ((history.state || {}).paying) history.replaceState({ over: true }, "");
    page.rememberOrder();
    try { sessionStorage.setItem(DONE, token || ""); } catch (error) { /* a private window: the email has the link */ }
    page.showCopy({ booking: booking, manage: manageLink(token), waiting: waiting });
    core.pay.unmount();
    say($("speak"), "You're booked. Work order number " + booking.ref.split("").join(" ") + ".");
  }

  /* The page was loaded again after a booking: the order it was for is one tap away. */
  function showLast() {
    let token = null;
    try { token = sessionStorage.getItem(DONE); } catch (error) { return; }
    if (!token) return;
    core.manage.get(token).then(function (answer) {
      if (!answer.ok || answer.booking.status !== "confirmed" || answer.booking.start < core.time.now()) return;
      const strip = make("div", null, { className: "again" }), link = make("a", "Move or cancel", { className: "hollow", href: manageLink(token) });
      strip.append(make("p", "You're booked: " + paper.when(answer.booking.start) + ", work order No. " + answer.booking.ref + "."), link);
      $("again").before(strip);
    });
  }

  /* ---------- a gift card ---------- */

  let gift = null;

  function buyGift(wanted) {
    const send = $("gift-form").querySelector("[type=submit]"), wrong = $("miss-gift");
    if (gift && gift.press) return paper.working(send, gift.press);
    if (navigator.onLine === false) return complain(wrong, paper.problem());
    wrong.hidden = true;
    const mine = gift = { idem: gift && gift.key === JSON.stringify(wanted) ? gift.idem : core.idem(), key: JSON.stringify(wanted), wanted: wanted };
    return paper.working(send, function () {
      return core.gift.start(Object.assign({ idem: mine.idem }, wanted)).then(function (answer) {
        if (gift !== mine) return undefined;
        if (!answer.ok) return giftRefused(answer.error);
        mine.token = answer.token;
        if (!answer.payment) return giftDone(mine);
        return giftCard(mine, answer.payment, send);
      });
    });
  }

  function giftCard(mine, payment, send) {
    const place = $("gift-pay"), step = make("div"), head = make("h3", "Pay " + exact(payment.amountCents), { className: "lab", tabIndex: -1 });
    place.replaceChildren(head, step);
    return paper.step(step, payment, { what: "gift", token: mine.token }).then(function (ready) {
      if (gift !== mine) return;
      if (!ready.ok) { place.replaceChildren(); gift = null; return complain($("miss-gift"), ready.error.message); }
      say(send, doneWords("Pay " + dollars(payment.amountCents)));
      head.focus({ preventScroll: true });
      mine.press = function () {
        $("miss-gift").hidden = true;
        return core.pay.confirm().then(function (answer) {
          if (answer.ok) return giftDone(mine);
          if ((answer.error || {}).final) { stopGift(); say(send, "Send the gift card"); }
          return giftWrong(paper.payWords(answer.error));
        });
      };
    });
  }

  function giftWrong(words) {
    const line = $("miss-gift");
    $("gift-pay").after(line);             // next to the button that was pressed
    complain(line, words);
  }

  function giftRefused(error) {
    const name = { "to.name": "g-to", "to.email": "g-to-email", "from.name": "g-from", "from.email": "g-from-email", message: "g-message", amountCents: "g-amount", deliverAt: "g-day" }[error.field];
    gift = null;
    if (!name) return giftWrong(paper.problem(error));
    page.wrongField(name, error.message);
    return $("f-" + name).focus();
  }

  function stopGift() {
    if (!gift) return;
    if (gift.press) core.pay.unmount();
    gift = null;
    $("gift-pay").replaceChildren();
    say($("gift-form").querySelector("[type=submit]"), "Send the gift card");
  }

  function giftDone(mine) {
    const wanted = mine.wanted, copy = make("div", null, { className: "copy copy--gift", tabIndex: -1 }), demo = core.mode === "demo";
    const later = wanted.deliverAt && wanted.deliverAt > core.time.now();
    const act = make("p", null, { className: "copy__do" });
    act.append(make("a", wanted.to.email ? "See your receipt" : "See the card and print it", { className: "hollow", href: core.shop.links.gift + "#g=" + encodeURIComponent(mine.token) }));
    copy.append(make("h3", dollars(wanted.amountCents) + " for " + wanted.to.name + "."),
      paper.stamp(demo ? "Preview" : "Paid in full", demo ? "Not charged" : exact(wanted.amountCents) + ", " + shortDay(core.time.now())));
    if (paper.previewLine()) copy.append(paper.previewLine());
    copy.append(make("p", !wanted.to.email ? "The code is on the card. Print it, or write it down for them."
      : (later ? "We email the code to " + wanted.to.email + " on " + shortDay(wanted.deliverAt) + "." : "The code goes to " + wanted.to.email + " now.") + (demo ? " This is a demo, so no email goes out." : "")), act);
    gift = null;
    $("gift-form").replaceWith(copy);
    copy.focus({ preventScroll: true });
    if (copy.getBoundingClientRect().top < 0) show($("gift"));
    core.pay.unmount();
  }

  // Another amount or another name is another gift card: the open payment step was for the first one.
  $("gift-form").addEventListener("input", stopGift);

  /* ---------- someone who is signed in ---------- */

  /* Fills in what box 7 asks and the shop knows already. What was typed stays. */
  function fillIn() {
    if (!core.account.signedIn()) return;
    core.account.me().then(function (me) {
      if (!me.ok) return;
      const car = (me.vehicles || [])[0] || ((me.upcoming || []).concat(me.past || [])[0] || {}).vehicle || {};
      const known = { name: me.client.name, email: me.client.email, phone: me.client.phone, year: car.year, make: car.make, model: car.model, color: car.color, plate: car.plate };
      if (["year", "make", "model", "color", "plate"].some(page.typedIn)) ["year", "make", "model", "color", "plate"].forEach(function (name) { delete known[name]; });
      Object.keys(known).forEach(function (name) { if (known[name] && !page.typedIn(name)) $("f-" + name).value = known[name]; });
      page.save();
      page.setStep(null);
    });
  }

  /* "Same again" on the account page, or a time from the waiting list, left its ticks here. */
  function startAgain() {
    const next = core.recall("next");
    if (!next) return;
    core.forget("next");
    page.fill(next);
    page.change(next.slot ? { date: core.time.parts(next.slot.start).date, slot: next.slot } : { date: null, slot: null });
    if (next.message) page.dayWords(next.message);
    page.goTo($(next.slot ? "box-7" : "box-6"));
  }

  /* Back from the bank's own page: the payment is done, or it can be tried again. */
  function afterBank(result) {
    const kept = result.kept || {};
    if (kept.what === "gift") {
      if (result.ok) location.href = core.shop.links.gift + "#g=" + encodeURIComponent(kept.token);
      else { giftWrong(paper.payWords(result.error)); show($("gift")); }
      return;
    }
    if (kept.remember) $("order").elements.remember.checked = true;
    if (result.ok) return finish(result.booking, kept.token, result.status === "processing" ? result.message : null);
    if (result.payment) {
      choice.agreed = true;
      $("order").elements.agree.checked = true;
      const mine = open = { slot: choice.slot, left: false, token: kept.token };
      askForCard(mine, result.payment);
      return complain(mine.wrong, paper.payWords(result.error));
    }
    if ((result.error || {}).code === "slot_taken") return page.slotTaken(result.error.next);
    page.miss(8, paper.payWords(result.error));
    $("agree-row").scrollIntoView({ block: "center" });
  }

  page.onBook = book;
  page.onGift = buyGift;
  core.ready().then(function () { return core.pay.resume(); }).then(function (back) {
    if (back) return afterBank(back);
    startAgain();
    fillIn();
    return showLast();
  });
})();
