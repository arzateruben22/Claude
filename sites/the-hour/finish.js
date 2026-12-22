/* The last two steps of a booking: paying what holds the chair, and what the page says once it is booked.

     const pay = Hour.pay(box, held, { done, lost, back })
         held: { payment, token, quote, slot, line, until }. The core draws the payment itself; this draws what is round it.
         done(answer)   the money is in, or on its way
         lost(error)    it can not be finished any more: the chair went, or the ten minutes ran out
         back()         they want to change something first
         pay.busy()     true while the bank is answering. pay.close() takes it off the page
     Hour.done(box, { booking, token, processing, forms })      what happens next */
(function (Hour) {
  "use strict";

  const core = Hour.core, make = Hour.make, OVER = ["expired", "slot_taken", "sold_out", "not_found", "conflict"];

  function visitWords(line, start, end, who) {
    return Hour.lineWords(line) + ", " + Hour.fullWhen(start) + (who ? " with " + who : "") + ". Done at " + Hour.fullTime(end) + ".";
  }

  Hour.pay = function (box, held, on) {
    const start = held.slot.start, time = Hour.clockTime(start), amount = core.money(held.payment.amountCents);
    const place = make("div", "pay-place"), error = make("p", "wrong"), again = Hour.linkButton("Try again", mount);
    const button = Hour.mainButton("Pay " + amount + " and book", "", confirm);
    const end = start + Hour.facial(held.line.id).minutes * 60000;
    let closed = false, timer = 0;

    error.hidden = true;
    error.setAttribute("role", "alert");
    const change = make("p", "pay-back");
    change.append(Hour.linkButton("Change something first", function () { if (!Hour.isBusy(button) || !button.classList.contains("is-busy")) on.back(); }));
    box.replaceChildren(
      make("p", "sum-what", visitWords(held.line, start, end, (Hour.person(held.slot.resourceId) || {}).name)),
      make("p", "sum-money", amount + " now. " + core.money(held.quote.dueLaterCents) + " at the chair."),
      make("p", "", "Nobody else can take " + time + " until " + Hour.fullTime(held.until) + "."),
      place, make("p", "sum-terms", Hour.termsOf(held.quote, start)), error, button, change);
    mount();
    // The core lets the chair go by itself. This only says so.
    timer = setTimeout(function () { if (!closed && !button.classList.contains("is-busy")) on.lost({ code: "expired" }); }, Math.max(0, held.until - core.time.now()) + 1000);

    async function mount() {
      button.setAttribute("aria-disabled", "true");
      error.hidden = true;
      const answer = await core.pay.mount(place, held.payment, Object.assign({ summary: false, keep: { what: "booking", token: held.token } }, Hour.LOOKS));
      if (closed) return;
      if (answer.ok) button.removeAttribute("aria-disabled");
      else Hour.wrong(error, answer.error.message, [again]);
    }

    async function confirm() {
      if (Hour.isBusy(button)) return;
      error.hidden = true;
      Hour.showButton(button, "busy");
      const answer = await core.pay.confirm();
      if (closed) return;
      if (answer.ok) { Hour.showButton(button, "done"); return on.done(answer); }
      const problem = answer.error;
      Hour.showButton(button, "idle");
      if (problem.final || OVER.includes(problem.code)) return on.lost(problem);
      Hour.wrong(error, words(problem));
      button.scrollIntoView({ block: "nearest" });        // the words stand right above it
      button.focus({ preventScroll: true });
    }

    function words(problem) {
      const left = Math.max(1, Math.ceil((held.until - core.time.now()) / 60000));
      if (problem.code === "payment_failed") {
        return (core.mode === "live" ? problem.message : "Your card was turned down.") + " No money moved, and " + time + " is still yours for "
          + Hour.count(left, "minute") + ". Try it again, or use another card.";
      }
      if (problem.code === "server" || problem.code === "not_ready") return "We couldn't hear back from the bank. Press it once more. You can't be charged twice.";
      return problem.message;
    }

    return {
      busy: function () { return button.classList.contains("is-busy"); },
      close: function () {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        core.pay.unmount();
        box.replaceChildren();
      }
    };
  };

  /* Where the emailed link leads. `then`: "move" or "cancel" opens that at once. */
  Hour.manageLink = function (token, then) { return core.shop.links.manage + "#m=" + encodeURIComponent(token) + (then ? "&do=" + then : ""); };

  Hour.mapLink = function () {
    const at = core.shop.address;
    return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent([at.line1, at.city, at.region, at.postal].join(" "));
  };

  Hour.done = function (box, made) {
    const booking = made.booking, line = booking.lines[0];
    const mark = make("p", "booked");
    mark.append(Hour.ring(!made.processing), made.processing ? "Almost" : "Booked");
    const list = [mark];

    list.push(make("p", "strong", "Come as you are. We take the makeup off."));
    list.push(make("p", "", visitWords(line, booking.start, booking.end, booking.resourceName)));
    list.push(make("p", "", made.processing ? "The bank is still working on the " + core.money(booking.quote.dueNowCents) + ". We'll email you when it's through."
      : core.money(booking.paid) + " paid. " + core.money(booking.due) + " at the chair."));
    if (!made.processing) list.push(make("p", "", Hour.termsOf(booking.quote, booking.start, true)));

    if (made.token && (made.forms || []).some(function (form) { return !form.done; })) {
      const ask = make("div", "ask-skin"), open = Hour.mainButton("Answer them now", "", function () { Hour.questions(ask, made.token); });
      ask.append(make("p", "", "One more thing: four questions about your skin, before you come. It takes about a minute."), open);
      list.push(ask);
    }

    const next = make("ul", "next-links"), add = function (a) { const li = make("li"); li.append(a); next.append(li); return a; };
    if (!made.processing) add(Hour.link(core.ics(booking), "Add to calendar", "link")).download = "back-by-one.ics";
    if (made.token) {
      add(Hour.link(Hour.manageLink(made.token, "move"), "Move it", "link"));
      add(Hour.link(Hour.manageLink(made.token, "cancel"), "Cancel it", "link"));
    }
    Object.assign(add(Hour.link(Hour.mapLink(), "Directions", "link")), { target: "_blank", rel: "noopener noreferrer" });
    list.push(next);
    const mail = made.token ? Hour.mailed(Hour.manageLink(made.token)) : null;
    if (mail) list.push(mail);
    if (core.previewLine()) list.push(make("p", "hint", core.previewLine()));
    box.replaceChildren.apply(box, list);
    const away = Hour.daysAway(booking.start);
    return "See you " + (away ? (away < 7 ? Hour.dayWord(booking.start) : Hour.longDate(booking.start)) + " " : "") + "at " + Hour.clockTime(booking.start) + ".";
  };
})(window.Hour);
