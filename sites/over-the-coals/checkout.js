/* Where the money starts: from the filled in form to the confirmation, for a catering job and for a counter order.

     startBooking(request)    holds the date with the core, then opens the payment under the pit
     startOrder(request)      the same for the counter, in the place of its form
     Page.changed()           the page calls it after every change. A payment for something else is put away
     Page.waitFor(date)       a place on the list for a full day

   A payment and a confirmation are steps in the browser's history, so the phone's Back button closes them. The same
   request is never sent twice: one key for each different request (attemptFor). */
(function () {
  "use strict";

  const Page = window.Page;
  const core = Page.core, shop = core.shop, choice = Page.choice, byId = Page.byId, make = Page.make, button = Page.button;
  const Food = window.Food;
  const MINUTE = 60 * 1000;
  const PREVIEW = "Preview. This is not sent to the shop. Nothing is booked or charged.";

  const booking = { busy: false, sent: null, started: null, step: null, isDone: false, job: "" };
  const order = { busy: false, sent: null, started: null, step: null, isDone: false };

  function isOffline() { return Page.show === "offline" || navigator.onLine === false; }
  function stepNow() { return (history.state || {}).step || null; }
  function minutesLeft(started) { return Math.max(0, Math.ceil((started.until - core.time.now()) / MINUTE)); }
  function minutes(n) { return n + (n === 1 ? " more minute" : " more minutes"); }

  /* One key for one request. Sent again after a lost answer it is still one booking; a changed one gets a new key. */
  function attemptFor(place, wanted) {
    const what = JSON.stringify(wanted);
    if (!place.sent || place.sent.what !== what) place.sent = { what: what, idem: core.idem() };
    return Object.assign({}, wanted, { idem: place.sent.idem });
  }

  async function working(node, task) {
    node.setAttribute("aria-disabled", "true");
    Page.write(node, "One moment");
    try {
      return await task();
    } finally {
      node.removeAttribute("aria-disabled");
    }
  }

  /* The page of an emailed link. In a demo nothing is emailed, so the visitor gets the link here. */
  function linkFor(page, mark, token, more) {
    return shop.links[page] + (more || "") + "#" + mark + "=" + encodeURIComponent(token);
  }

  function anchor(className, words, href) {
    const node = make("a", className, words);
    node.href = href;
    return node;
  }

  function mailLine(href) {
    if (core.mode !== "demo") return null;
    const line = make("p", "mailed", "In the real one this comes by email. ");
    line.append(anchor("", "Open it here", href), ".");
    return line;
  }

  function previewLine() { return core.mode === "demo" ? make("p", "c-note", PREVIEW) : ""; }

  function appearance() {
    return { theme: "flat", variables: { colorPrimary: "#A3160F", colorBackground: "#FFF6E0", colorText: "#17120D", colorDanger: "#A3160F", fontFamily: "Zilla Slab, Georgia, serif", fontSizeBase: "17px", borderRadius: "0px" },
      rules: { ".Input": { border: "2px solid #17120D" }, ".Tab": { border: "2px solid #17120D" }, ".Label": { fontWeight: "700" } } };
  }
  function fonts() { return [{ family: "Zilla Slab", src: "url(" + new URL("fonts/zilla-slab-500.woff2", document.baseURI).href + ")", weight: "500" }]; }

  /* ---------- a catering job ---------- */

  function tell(words, ways) { Page.trouble(byId("event-trouble"), words, ways); }

  function sendAgain() { byId("commit").click(); }

  window.startBooking = async function (wanted) {
    if (booking.busy) return;
    const what = JSON.stringify(wanted);
    if (booking.started && booking.started.what === what && minutesLeft(booking.started)) return openPay();
    if (isOffline()) return tell("You're offline, so we can't hold the date. What you typed is still here.", [["Try again", sendAgain]]);
    booking.busy = true;
    Page.keepMe(byId("f-keep").checked, { name: choice.name, email: choice.email, phone: choice.phone, line1: choice.line1, city: choice.city, postal: choice.postal });
    const answer = await working(byId("commit"), async function () {
      await letGo();
      return core.book.start(attemptFor(booking, wanted));
    });
    booking.busy = false;
    Page.paint(true);
    if (!answer.ok) return refused(answer.error);
    booking.started = Object.assign({ what: what, until: core.time.now() + shop.booking.holdMinutes * MINUTE }, answer);
    if (answer.payment) openPay(); else paid(answer);
  };

  /* A date held for an earlier version of this job goes back first, or one customer would hold two of them. */
  async function letGo() {
    if (!booking.started) return;
    const old = booking.started;
    booking.started = null;
    if (minutesLeft(old)) await core.manage.cancel(old.token);
  }

  async function refused(error) {
    const code = error.code, field = error.field || "";
    if (["expired", "conflict"].includes(code)) booking.sent = null;
    if (code === "slot_taken" || code === "full") return dateTaken(error);
    if (["closed", "too_soon", "too_far"].includes(code)) return tell(error.message, [["Pick another day", function () { Page.goTo("date"); }]]);
    if (code === "out_of_area" || code === "need_address") { Page.wrong("f-postal", error.message); return byId("f-postal").focus(); }
    if (["code_invalid", "gift_invalid", "gift_empty"].includes(code)) {
      Page.codes.booking.refuse(error);
      Page.paint(true);
      return byId("f-code").focus();
    }
    const at = { "client.name": "f-name", "client.email": "f-email", "client.phone": "f-phone", "address.line1": "f-line1", "address.city": "f-city", address: "f-line1", postal: "f-postal", "address.postal": "f-postal" }[field];
    if (at) { Page.wrong(at, error.message); return byId(at).focus(); }
    if (code === "conflict") return tell("Something changed while you were typing. Check the total above and go on.", [["Go on", sendAgain]]);
    if (code === "rate_limited") return tell(error.message, []);
    tell("We couldn't reach the shop, and nothing was charged. What you typed is still here. Try again, or call " + shop.phoneLabel + ".", [["Try again", sendAgain]]);
  }

  /* Someone else took the last job of that day. The open days beside it keep the hour that was picked, where it is free. */
  async function dateTaken(error) {
    const date = choice.date, hour = Page.clock(choice.start);
    Object.keys(Page.months).forEach(function (one) { delete Page.months[one]; });
    choice.start = null;
    await Page.turnTo(date.slice(0, 7));
    const close = Page.near(date);
    const days = close.length ? close : Array.from(new Set((error.next || []).map(function (slot) { return slot.date; }))).slice(0, 2);
    choice.date = null;
    byId("times").hidden = true;
    Page.paint(true);
    const words = Page.monthDay(date) + " just filled, and nothing was charged." + (days.length ? " " + Food.list(days.map(Page.monthDay)) + (days.length > 1 ? " are open." : " is open.") : "");
    byId("after").hidden = true;
    Page.trouble(byId("date-trouble"), words, days.map(function (day) {
      return [Page.monthDay(day) + " at " + hour, function () { takeDay(day, hour); }];
    }));
    Page.goTo("date");
  }

  async function takeDay(day, hour) {
    await Page.turnTo(day.slice(0, 7));
    Page.pickDay(day);
    const answer = await core.slots({ lines: Page.request().lines, date: day });
    const slot = answer.ok && answer.slots.find(function (one) { return Page.clock(one.start) === hour; });
    if (!slot || choice.date !== day) return;
    choice.start = slot.start;
    await Page.askTimes(day);
    byId("after").hidden = false;
    Page.paint(true);
    Page.goTo("event");
  }

  /* ---- the payment step */

  function openPay() {
    const started = booking.started, day = Page.monthDay(choice.date), quote = started.quote;
    if (stepNow() !== "pay") history.pushState({ step: "pay" }, "");
    tell("");
    byId("date").hidden = byId("after").hidden = true;
    byId("pay").hidden = false;
    Page.write(byId("pay-title"), started.payment.mode === "setup" ? "Save a card for " + day : "Pay " + core.money(quote.dueNowCents) + " to hold " + day);
    Page.write(byId("pay-what"), byId("event-what").textContent);
    const place = byId("pay-sums");
    place.replaceChildren();
    Page.sum(place, "Total with tax", core.moneyExact(quote.totalCents), "strong");
    if (quote.giftCents) Page.sum(place, "From the gift card", "\u2212" + core.moneyExact(quote.giftCents));
    Page.sum(place, "Today", core.moneyExact(quote.dueNowCents), "now");
    if (quote.dueLaterCents) Page.sum(place, quote.balanceAt ? Page.monthDay(Page.dateOf(quote.balanceAt)) + ", same card" : "On the day", core.moneyExact(quote.dueLaterCents));
    if (booking.step) booking.step.destroy();
    booking.step = core.parts.pay(byId("payment"), started.payment, {
      what: "booking", token: started.token, focus: false, level: 3, appearance: appearance(), fonts: fonts(),
      text: {
        title: "Your card", title_setup: "Your card", kept: day + " is yours until " + Page.clock(started.until) + ".",
        pay_booking: "Pay {amount} and hold " + day, setup_booking: "Save the card and hold " + day,
        restart: "Start again", lost_next: "These are still open:"
      },
      on: function (what) { if (what === "declined") declined(started, day); if (what === "lost") lost(); },
      onNext: function (slot) { byId("times").hidden = true; closeSteps(); takeDay(slot.date || Page.dateOf(slot.start), Page.clock(slot.start)); },
      onRestart: function () { history.back(); }
    });
    booking.step.promise.then(function (result) { if (result && result.ok) paid(Object.assign({}, started, result)); });
    Page.goTo("pay");
  }

  /* The bank's own reason comes first where there is one. */
  function declined(started, day) {
    const line = byId("payment").querySelector(".c-pay__error"), left = minutesLeft(started);
    if (!line || !left || /bank/i.test(line.textContent) && core.mode === "demo") return;
    line.textContent = (core.mode === "live" ? line.textContent + " No deposit was taken. " : "That card was turned down, so no deposit was taken. ") +
      day + " is still yours for " + minutes(left) + ". Try another card.";
  }

  function lost() {
    booking.started = booking.sent = null;
    Object.keys(Page.months).forEach(function (one) { delete Page.months[one]; });
  }

  function endStep(place) {
    if (place.step) place.step.destroy();
    place.step = null;
  }

  function closePay() {
    endStep(booking);
    byId("pay").hidden = true;
    byId("date").hidden = false;
    byId("after").hidden = !choice.start;
    Page.paint(true);
    const started = booking.started;
    if (!started) {
      if (choice.date) Page.turnTo(choice.date.slice(0, 7)).then(function () { return choice.date && Page.askTimes(choice.date); });
      return tell("That payment is over and nothing was charged. Check the date and start again.");
    }
    if (JSON.stringify(Page.bookingRequest()) !== started.what) return tell("The job changed, so the payment was put away. Nothing was charged.");
    if (!minutesLeft(started)) return tell("The time to pay ran out. Nothing was charged. Go on, and we hold the date again.");
    tell("The payment wasn't finished. " + Page.monthDay(choice.date) + " is yours for " + minutes(minutesLeft(started)) + ".", [["Go on and pay", openPay]]);
    byId("event-trouble").scrollIntoView({ block: "center" });
  }

  /* ---- confirmed: the pit shows the job, and the price makes room for the sentence people came for */

  function paid(result) {
    booking.started = booking.sent = null;
    endStep(booking);
    Page.remember();
    history[stepNow() === "pay" ? "replaceState" : "pushState"]({ step: "done", token: result.token }, "");
    showDone(result.booking, result.token, result.status === "processing" ? result.message : "");
  }

  function fromBooking(row) {
    const job = Food.jobOf(row);
    if (!job || !Page.service(job.way)) return false;
    Object.assign(choice, job, { touchedWay: false, date: Page.dateOf(row.start), start: row.start, code: null, gift: null });
    return true;
  }

  function showDone(row, token, waiting) {
    booking.isDone = true;
    if (!fromBooking(row)) return;
    booking.job = jobKey();
    const quote = row.quote, day = Page.monthDay(choice.date), way = Page.service(choice.way), later = quote.dueLaterCents;
    Page.paint(true);
    byId("booking").hidden = byId("pay").hidden = true;
    byId("pit").classList.add("is-done");
    const page = byId("done"), left = make("div"), right = make("div", "next");
    const head = make("h2", "", waiting ? "Almost there: " + day : "We're cooking for you " + day + ".");
    head.tabIndex = -1;
    left.append(head, make("p", "said", Food.inWords(shop, choice) + (choice.way === "cook-there" ? " for " : " at ") + Page.clock(row.start) + "."));
    if (waiting) left.append(make("p", "more", waiting));
    if (later) left.append(make("p", "more", "The other " + core.moneyExact(later) + " goes on the same card" + (quote.balanceAt ? " on " + Page.monthDay(Page.dateOf(quote.balanceAt)) : "") + "." +
      (core.mode === "live" ? " We email you the details now, and again before that." : "")));
    const calendar = anchor("button", "Add to calendar", core.ics(row));
    calendar.download = "pinquito-" + row.ref + ".ics";
    const rows = make("ul", "rows");
    [["Change the count", linkFor("manage", "m", token, "?do=change")], ["Move or cancel", linkFor("manage", "m", token)]].forEach(function (one) {
      const item = make("li");
      item.append(anchor("way", one[0], one[1]));
      rows.append(item);
    });
    const copy = make("li"), press = button("way", "Copy this order", function () {
      navigator.clipboard.writeText(orderText(row, way)).then(function () {
        Page.write(press, "Copied");
        setTimeout(function () { Page.write(press, "Copy this order"); }, 2000);
      }, function () {});
    });
    copy.append(press);
    rows.append(copy);
    right.append(calendar, rows);
    const mail = mailLine(linkFor("manage", "m", token));
    if (mail) right.append(mail);
    page.replaceChildren(left, right, previewLine());
    page.hidden = false;
    receipt(row, quote);
    byId("pit").scrollIntoView({ block: "start", behavior: "instant" });
    head.focus({ preventScroll: true });
  }

  function orderText(row, way) {
    return "Barbecue for " + choice.people + " from " + shop.name + ", " + Page.longDay(choice.date) + " at " + Page.clock(row.start) + ", " + way.title + ". " +
      Food.lines(shop, choice).join(", ") + ". Total " + core.moneyExact(row.quote.totalCents) + ", booking " + row.ref + ". " + shop.phoneLabel;
  }

  function receipt(row, quote) {
    const left = make("div"), right = make("div"), sums = make("dl", "sums"), facts = make("dl", "sums"), line = quote.lines[0];
    const head = make("h2", "small", "What it costs");
    head.id = "receipt-title";
    const each = Page.perHead(quote), exact = core.moneyExact;
    Page.sum(sums, "Food, " + line.qty + " at " + core.money(each.food), exact(each.food * line.qty));
    line.options.forEach(function (one) { Page.sum(sums, one.name + ", " + line.qty + " at " + core.money(one.cents), exact(one.cents * line.qty)); });
    if (quote.discountCents) Page.sum(sums, quote.discountLabel || "Discount", "\u2212" + exact(quote.discountCents));
    if (quote.taxCents) Page.sum(sums, "Tax", exact(quote.taxCents));
    Page.sum(sums, "Total", exact(quote.totalCents), "strong");
    if (quote.giftCents) Page.sum(sums, "From the gift card", "\u2212" + exact(quote.giftCents));
    if (row.paid) Page.sum(sums, "Paid today", exact(row.paid), "strong");
    if (quote.dueLaterCents) Page.sum(sums, quote.balanceAt ? Page.monthDay(Page.dateOf(quote.balanceAt)) + ", same card" : "On the day", exact(quote.dueLaterCents));
    left.append(head, sums);
    const at = row.address || shop.address;
    Page.sum(facts, "Booking number", row.ref);
    Page.sum(facts, row.address ? "Where we bring it" : "Where", at.line1 + ", " + at.city);
    right.append(make("h2", "small", "To keep"), facts);
    if (!row.address && shop.directions) right.append(make("p", "lede", shop.directions[0]));
    if (quote.policy.sentences && quote.policy.sentences.cancel) right.append(make("p", "lede", quote.policy.sentences.cancel));
    right.append(button("link", "Book another date", function () { history.pushState(null, ""); leaveDone(); }));
    byId("receipt-in").replaceChildren(left, right);
    byId("receipt").hidden = false;
  }

  /* The page as it was before the booking, with nothing of it left in the form but who it was for. */
  function leaveDone() {
    if (!booking.isDone) return;
    booking.isDone = false;
    Object.assign(choice, { date: null, start: null, extras: [], noMeat: 0, note: "", code: null, gift: null });
    byId("f-note").value = byId("f-no-meat").value = "";
    byId("f-agree").checked = false;
    byId("pit").classList.remove("is-done");
    byId("done").hidden = byId("receipt").hidden = byId("booking").hidden = true;
    byId("date").hidden = false;
    byId("times").hidden = byId("after").hidden = true;
    byId("done").replaceChildren();
    Page.dateGone();
    Page.paint(true);
    byId("pit").scrollIntoView({ block: "start", behavior: "instant" });
  }

  /* ---------- the counter ---------- */

  function tellOrder(words, ways) { Page.trouble(byId("order-trouble"), words, ways); }

  function sendOrderAgain() { byId("order-pay").click(); }

  window.startOrder = async function (wanted) {
    if (order.busy) return;
    const what = JSON.stringify(wanted);
    if (order.started && order.started.what === what && minutesLeft(order.started)) return openOrderPay();
    if (isOffline()) return tellOrder("You're offline, so we can't take the order. It is still here.", [["Try again", sendOrderAgain]]);
    order.busy = true;
    Page.keepMe(byId("o-keep").checked, { name: wanted.client.name, email: wanted.client.email });
    const answer = await working(byId("order-pay"), async function () {
      await letOrderGo();
      return core.order.start(attemptFor(order, wanted));
    });
    order.busy = false;
    Page.paintOrder();
    if (!answer.ok) return orderRefused(answer.error);
    order.started = Object.assign({ what: what, until: core.time.now() + shop.order.holdMinutes * MINUTE }, answer);
    if (answer.payment) openOrderPay(); else orderPaid(answer);
  };

  async function letOrderGo() {
    if (!order.started) return;
    const old = order.started;
    order.started = null;
    if (minutesLeft(old)) await core.order.cancel(old.token);
  }

  function orderRefused(error) {
    const code = error.code;
    if (["expired", "conflict"].includes(code)) order.sent = null;
    if (code === "sold_out") {
      const gone = (error.items || []).map(function (one) { return one.id || one; }).filter(function (id) { return Page.basket[id]; });
      return tellOrder(error.message, gone.length ? [["Take it off the order", function () {
        gone.forEach(function (id) { delete Page.basket[id]; });
        core.catalog();
        Page.askCounter();
      }]] : []);
    }
    if (["closed", "full", "too_soon", "too_far", "slot_taken"].includes(code)) {
      return Page.askCounter().then(function () {
        tellOrder(error.message + (byId("o-time").options.length ? " The first time now is " + byId("o-time").options[0].textContent.replace(/^Today/, "today") + "." : ""), [["Order for then", sendOrderAgain]]);
      });
    }
    if (["code_invalid", "gift_invalid", "gift_empty"].includes(code)) { Page.codes.order.refuse(error); return Page.paintOrder(); }
    if (error.field === "client.email") return Page.wrong("o-email", error.message);
    if (error.field === "client.name") return Page.wrong("o-name", error.message);
    if (code === "conflict") return tellOrder(error.message, [["Go on", sendOrderAgain]]);
    if (["rate_limited", "bad_request", "not_allowed"].includes(code)) return tellOrder(error.message);
    tellOrder("We couldn't reach the counter, and nothing was charged. Your order is still here. Try again, or call " + shop.phoneLabel + ".", [["Try again", sendOrderAgain]]);
  }

  function linesOf(place, lines) {
    lines.forEach(function (line) { Page.sum(place, line.qty + " " + line.name, core.moneyExact(line.totalCents)); });
  }

  function openOrderPay() {
    const started = order.started, quote = started.quote, place = byId("order-step");
    if (stepNow() !== "order-pay") history.pushState({ step: "order-pay" }, "");
    byId("order").hidden = true;
    const sums = make("dl", "sums"), box = make("div");
    linesOf(sums, quote.lines);
    Page.sum(sums, "Total with tax", core.moneyExact(quote.totalCents), "strong");
    if (quote.giftCents) Page.sum(sums, "From the gift card", "\u2212" + core.moneyExact(quote.giftCents));
    place.replaceChildren(make("h3", "", "Pay for your order"), sums, button("link", "Change something", function () { history.back(); }), box);
    place.hidden = false;
    endStep(order);
    order.step = core.parts.pay(box, started.payment, {
      what: "order", token: started.token, focus: false, level: 4, appearance: appearance(), fonts: fonts(),
      text: { title: "Your card", pay_order: "Pay {amount}", restart: "Start again" },
      on: function (what) {
        if (what === "declined" && core.mode === "demo") {
          const line = box.querySelector(".c-pay__error");
          if (line && !/bank/i.test(line.textContent)) line.textContent = "That card was turned down, so nothing was charged. Your order is kept for " + minutes(minutesLeft(started)) + ". Try another card.";
        }
        if (what === "lost") order.started = order.sent = null;
      },
      onRestart: function () { history.back(); }
    });
    order.step.promise.then(function (result) { if (result && result.ok) orderPaid(Object.assign({}, started, result)); });
    Page.goTo("order-step");
  }

  function closeOrderPay() {
    endStep(order);
    byId("order-step").hidden = true;
    Page.askCounter().then(function () {
      const started = order.started;
      if (!started) return tellOrder("That payment is over and nothing was charged. Check the order and start again.");
      if (JSON.stringify(Page.basketRequest()) === started.what && minutesLeft(started)) {
        tellOrder("The payment wasn't finished. We keep your order for " + minutes(minutesLeft(started)) + ".", [["Go on and pay", openOrderPay]]);
      }
    });
  }

  function orderPaid(result) {
    order.started = order.sent = null;
    endStep(order);
    history[stepNow() === "order-pay" ? "replaceState" : "pushState"]({ step: "order-done", token: result.token }, "");
    Object.keys(Page.basket).forEach(function (id) { delete Page.basket[id]; });
    Page.till.code = Page.till.gift = null;
    showOrder(result.order, result.token);
    Page.askCounter();
  }

  function showOrder(row, token) {
    order.isDone = true;
    const place = byId("order-step"), sums = make("dl", "sums"), at = row.readyAt || row.pickupAt;
    const head = make("h3", "", row.number ? "Order " + row.number + " is in." : "Your order is in.");
    head.tabIndex = -1;
    linesOf(sums, row.quote.lines);
    if (row.quote.giftCents) Page.sum(sums, "From the gift card", "\u2212" + core.moneyExact(row.quote.giftCents));
    Page.sum(sums, row.paid ? "Paid, with tax" : "Total with tax", core.moneyExact(row.paid || row.quote.totalCents), "strong");
    place.replaceChildren(head, make("p", "lede", "Ready " + Page.dayAt(at) + ", at the window on Tanbark Ave. Give the name " + ((row.contact || {}).name || (row.contact || {}).firstName || "on the order") + "."),
      sums, anchor("button red", "Follow your order", linkFor("order", "o", token)), mailLine(linkFor("order", "o", token)) || "", previewLine(),
      button("link", "Order something else", function () { history.pushState(null, ""); leaveOrder(); }));
    place.hidden = false;
    byId("order").hidden = byId("when").hidden = true;
    Page.goTo("order-step");
    head.focus({ preventScroll: true });
  }

  function leaveOrder() {
    order.isDone = false;
    byId("order-step").hidden = true;
    byId("order-step").replaceChildren();
    Page.paintOrder();
  }

  /* ---------- a full day: tell me if it opens ---------- */

  Page.waitFor = function (date) {
    const place = byId("wait"), form = make("form", "wait"), error = make("div", "trouble"), day = Page.monthDay(date);
    const idem = core.idem();
    form.noValidate = true;
    error.setAttribute("role", "alert");
    error.hidden = true;
    form.append(make("h3", "", "If " + day + " opens, we email you"), field("w-name", "Your name", "text", "name", choice.name), field("w-email", "Email", "email", "email", choice.email), error);
    const send = make("button", "button red", "Put me on the list for " + day);
    send.type = "submit";
    form.append(send);
    place.replaceChildren(form);
    place.hidden = false;
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (send.getAttribute("aria-disabled") === "true") return;
      const name = byId("w-name").value.trim(), email = byId("w-email").value.trim();
      Page.wrong("w-name", name ? "" : "Who should we write to?");
      Page.wrong("w-email", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? "" : "We need this to tell you.");
      const bad = form.querySelector("[aria-invalid]");
      if (bad) return bad.focus();
      const answer = await working(send, function () { return core.wait.join({ lines: Page.request().lines, date: date, client: { name: name, email: email }, idem: idem }); });
      Page.write(send, "Put me on the list for " + day);
      if (!answer.ok) return Page.trouble(error, answer.error.message);
      const token = answer.token || (answer.wait || {}).token, done = make("p", "now", "You're on the list. If " + day + " opens, we email you first.");
      done.tabIndex = -1;
      place.replaceChildren(done, (token && mailLine(linkFor("manage", "w", token))) || "", previewLine());
      done.focus();
    });
    byId("w-name").focus();
  };

  function field(id, words, type, complete, value) {
    const box = make("div", "field"), label = make("label", "", words), input = make("input");
    label.htmlFor = input.id = id;
    Object.assign(input, { type: type, autocomplete: complete, value: value || "", required: true });
    if (type === "email") input.inputMode = "email";
    box.append(label, input);
    return box;
  }

  /* ---------- changes, Back, and coming back ---------- */

  Page.changed = function () {
    // A price tapped in the table after a booking is the start of another one.
    if (booking.isDone && jobKey() !== booking.job) { history.replaceState(null, ""); return leaveDone(); }
    if (booking.step && booking.started && !byId("pay").hidden && JSON.stringify(Page.bookingRequest()) !== booking.started.what) history.back();
    if (order.isDone && Object.keys(Page.basket).length) { history.replaceState(null, ""); leaveOrder(); }
    if (order.step && order.started && JSON.stringify(Page.basketRequest()) !== order.started.what) history.back();
  };

  function jobKey() { return choice.people + choice.way; }

  function closeSteps() {
    if (stepNow() === "pay" || stepNow() === "order-pay") history.replaceState(null, "");
    if (!byId("pay").hidden) closePay();
  }

  let hash = location.hash;
  window.addEventListener("popstate", function () {
    const step = stepNow(), isLink = location.hash !== hash;
    hash = location.hash;
    if (step === "pay" && booking.started && byId("pay").hidden) return minutesLeft(booking.started) ? openPay() : history.replaceState(null, "");
    if (step === "order-pay" && order.started && !order.step) return openOrderPay();
    if (step || isLink) return;                                // a link to a place on this page is not a step back
    if (!byId("pay").hidden) return closePay();
    if (booking.isDone) return leaveDone();
    if (order.isDone) return leaveOrder();
    if (order.step) return closeOrderPay();
  });

  /* Back from the bank's own page, back from the account, or a reload of a confirmation. */
  async function comeBack() {
    const back = await core.pay.resume();
    if (back) return fromBank(back);
    const state = history.state || {};
    if (state.step === "done" && state.token) {
      const answer = await core.manage.get(state.token);
      if (answer.ok && answer.booking.status === "confirmed") return showDone(answer.booking, state.token);
    }
    if (state.step === "order-done" && state.token) {
      const answer = await core.order.get(state.token);
      if (answer.ok && answer.order.status !== "cancelled") return showOrder(answer.order, state.token);
    }
    if (state.step) history.replaceState(null, "");
    const again = core.recall("again");
    if (!again) return;
    core.remember("again", null);
    if (again.order) {
      again.order.forEach(function (line) { if (shop.items.some(function (one) { return one.id === line.id; })) Page.basket[line.id] = line.qty; });
      Page.askCounter();
      return Page.goTo("counter");
    }
    if (!Page.service(again.job.way)) return;
    Object.assign(choice, again.job, { touchedWay: true });
    if (choice.noMeat) byId("f-no-meat").value = choice.noMeat;
    Page.paint(true);
  }

  async function fromBank(back) {
    const kept = back.kept || {};
    if (kept.what === "order") {
      const answer = await core.order.get(kept.token);
      if (back.ok && answer.ok) { history.replaceState({ step: "order-done", token: kept.token }, ""); return showOrder(answer.order, kept.token); }
      Page.goTo("counter");
      return tellOrder(back.error ? back.error.message : "");
    }
    const answer = kept.token ? await core.manage.get(kept.token) : { ok: false };
    if (back.ok && answer.ok) {
      history.replaceState({ step: "done", token: kept.token }, "");
      return showDone(answer.booking, kept.token, back.status === "processing" ? back.message : "");
    }
    if (!answer.ok || !fromBooking(answer.booking)) return;
    byId("booking").hidden = false;
    Page.paint(true);
    if (!back.payment) { history.replaceState(null, ""); await Page.openDate(); return Page.trouble(byId("date-trouble"), back.error.message); }
    booking.started = { what: JSON.stringify(Page.bookingRequest()), until: core.time.now() + 5 * MINUTE, payment: back.payment, token: kept.token, quote: answer.booking.quote, booking: answer.booking };
    history.replaceState(null, "");
    openPay();
    Page.trouble(byId("event-trouble"), "");
    const line = byId("payment").querySelector(".c-pay__status");
    if (line) line.textContent = back.error.message;
  }

  byId("pay-back").addEventListener("click", function () { history.back(); });
  core.ready().then(comeBack);
})();
