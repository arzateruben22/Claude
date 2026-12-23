/* The page behind every link the studio sends: one booking (#m=), signing in (#in=), a pay link (#p=), a place on the
   waiting list (#w=), and without a link the record of the cars of whoever is signed in.

   Each view is drawn whole into #place by one function. show() picks it from the link or, after a reload or the Back
   button, from the history entry: the core takes the token out of the address as soon as it has read it. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const site = window.SHOP.site;
  const $ = function (id) { return document.getElementById(id); };
  const place = $("place");
  const T = core.time;
  const DAY = 864e5;
  const call = core.shop.phoneLabel;

  let view = "";                  // which view is drawn: m, p, w, in, sample or ""
  let turn = 0;                   // an answer is only drawn when nothing newer was asked for
  let part = null;                // a ready-made part of the core that is on the page
  let plan = null;                // what someone on the waiting list wants, for the sheet
  let size = "car";
  const attempt = window.BookingAttempt(core);

  function make(tag, name, inside) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (Array.isArray(inside)) node.append.apply(node, inside.filter(Boolean));
    else if (inside !== undefined && inside !== null) node.textContent = String(inside).replace(/(\w)'(\w)/g, "$1\u2019$2");     // the core's sentences carry the straight mark
    return node;
  }

  const sheet = window.BookingSheet(core, {
    make: make,
    cramped: function () { return window.innerHeight < 30 * parseFloat(getComputedStyle(document.documentElement).fontSize); },
    choice: { get size() { return size; }, colorPicked: false },
    plan: function () { return plan; },
    colors: site.colors.map(function (one) { return one.name; }),
    /* Back from the bank's own page. */
    restore: function (was, job) {
      if (was && was.size) size = was.size;
      plan = Object.assign({ quote: core.local.quote({ kind: "booking", lines: job.lines }), color: "" }, job);
    },
    booked: function () { if (core.account.signedIn() && view === "") drawRecord("h1"); }
  });
  const button = sheet.button;

  /* ---------- which view ---------- */

  function linkIn(hash) {
    const found = /^#(?:.*&)?(m|in|p|w)=/.exec(hash || "");
    return found ? found[1] : "";
  }

  function show(focus) {
    const from = linkIn(location.hash);
    view = from || (history.state && history.state.view) || "";
    if (from) {
      core.token(from);          // read it and clean the address before anything is kept
      history.replaceState(Object.assign({}, history.state, { view: from }), "");
    }
    attempt.leave();
    if (part) part.destroy();
    part = null;
    paintBand("");
    $("sign-out").hidden = true;
    if (view === "m") drawBooking(core.token("m"), focus);
    else if (view === "p" || view === "w") drawPart(view);
    else if (view === "in") openLink(core.token("in"));
    else if (view === "sample" && core.shop.demo) drawSample(focus);
    else if (core.account.signedIn()) drawRecord(focus);
    else drawSignIn({ focus: focus });
  }

  function go(next) {
    history.pushState({ view: next }, "");
    window.scrollTo(0, 0);
    show("h1");
  }

  window.addEventListener("popstate", function (event) {
    const next = linkIn(location.hash) || (event.state && event.state.view) || "";
    if (next !== view || linkIn(location.hash)) { show(); }
  });

  /* A new view in place of the old one. The keyboard goes to its heading when a press led here. */
  function draw(nodes, focus) {
    place.replaceChildren.apply(place, nodes.filter(Boolean));
    place.removeAttribute("aria-busy");
    const head = place.querySelector("h1");
    if (head) head.tabIndex = -1;
    if (focus && head) { head.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }

  function wait(words) {
    turn += 1;
    place.setAttribute("aria-busy", "true");
    const line = make("p", "busy", words);
    line.setAttribute("role", "status");
    place.replaceChildren(line);
    return turn;
  }

  function said(words) {
    const line = make("p", "said", words);
    line.setAttribute("role", "status");
    return line;
  }

  function paintBand(name) {
    const color = site.colors.find(function (one) { return one.name === name; }) || site.colors.find(function (one) { return one.id === site.openOn; });
    document.documentElement.style.setProperty("--paint", color.hex);
  }

  function previewLine() {
    return core.mode === "demo" ? make("p", "c-note", "Preview. This is not sent to the shop. Nothing is booked or charged.") : null;
  }

  function anchor(name, words, href) { return Object.assign(make("a", name, words), { href: href }); }
  function callLink() { return anchor("button line-only", "Call " + call, "tel:" + core.shop.phone); }
  function day(at) { return sheet.label(T.parts(at).date); }

  /* ---------- a booking in words ---------- */

  function workWords(booking) {
    const line = booking.lines[0];
    const coat = (line.options || []).find(function (one) { return /^coat-/.test(one.id); });
    const years = coat && coat.name.match(/(\d+) year/);
    return years ? line.name.replace(" correction", "") + " and a " + years[1] + "-year coating" : line.name;
  }

  function alsoWords(booking) {
    const more = (booking.lines[0].options || []).filter(function (one) { return !/^coat-/.test(one.id); }).map(function (one) { return one.name; });
    return more.length ? more.join(", ") : "";
  }

  /* Where the money stands, in one sentence. { words, isBad } */
  function moneyState(booking, outcome) {
    const quote = booking.quote || {};
    const hold = core.money(quote.holdCents || 0);
    const type = (quote.policy || {}).type;
    if (["cancelled", "expired", "pending", "no_show"].includes(booking.status)) return { words: "" };
    if (type === "none") return { words: "Free. There’s nothing to pay." };
    if (type !== "hold") return { words: booking.status === "done" ? "" : "Card saved. You pay " + core.money(quote.totalCents) + " at the visit." };
    if (booking.paid > 0) return { words: booking.due > 0 ? (booking.paid === quote.holdCents ? "Hold taken at drop-off, first " : "") + core.money(booking.paid) + " paid." : "Paid in full, " + core.money(booking.paid) + "." };
    if (booking.held > 0 || (outcome && (outcome.releaseHold || outcome.fromHoldCents > 0))) return { words: hold + " held. It is not a charge.", isHeld: true };
    if (booking.status !== "confirmed") return { words: "" };
    if (quote.holdAt && quote.holdAt > T.now()) return { words: "Card saved. Hold on " + day(quote.holdAt) + "." };
    if (!outcome && booking.held === undefined) return { words: "" };
    return { words: "The " + hold + " hold didn’t go through. Your days are still yours. Use another card, or call us.", isBad: true };
  }

  /* The booking does not carry a late fee that went to a saved card. This page knows it only from the press that
     caused it, so on a later visit it points to the receipt and claims nothing. */
  function cancelledWords(booking) {
    const known = history.state && history.state.charged;
    const cents = booking.paid > 0 ? booking.paid : known && known.ref === booking.ref ? known.cents : null;
    if (cents > 0) return core.money(cents) + " was charged for canceling late.";
    if (cents === 0 || (booking.quote.policy || {}).type !== "card") return "Nothing was charged.";
    return "If a late fee applied, its receipt is in your car’s record.";
  }

  /* The same for a visit nobody came to: the studio decides on the fee, and the receipt says what it was. */
  function missedWords(booking) {
    if (booking.paid > 0) return core.money(booking.paid) + " was charged because the car didn’t come. ";
    return ((booking.quote || {}).policy || {}).noShowFeeCents > 0 ? "If a no-show fee was charged, its receipt is in your car’s record. " : "";
  }

  function cancelWords(booking, outcome) {
    const quote = booking.quote || {};
    if (outcome.free && outcome.releaseHold) return "The " + core.money(quote.holdCents) + " hold comes off your card. Canceling costs nothing.";
    if (outcome.free) return quote.holdCents ? "Nothing is held yet. Canceling costs nothing." : "Canceling costs nothing.";
    if (outcome.fromHoldCents > 0) return "The " + core.money(outcome.fromHoldCents) + " hold is on your card. Canceling now means it is charged.";
    if (outcome.chargeCents > 0) return "It’s too late to cancel for free. Canceling now costs " + core.money(outcome.chargeCents) + ", charged to the card you saved.";
    return outcome.sentence;
  }

  /* ---------- one booking, from its link ---------- */

  async function drawBooking(token, focus, words) {
    const mine = wait("Looking up your booking");
    const answer = token ? await core.manage.get(token) : { ok: false, error: { code: "not_found", message: "Open the link in your confirmation email to see your booking here." } };
    if (mine !== turn) return;
    if (!answer.ok) { drawBroken(answer.error); return; }
    const booking = answer.booking;
    const can = answer.can;
    const isLong = booking.mode === "days";
    const isOver = booking.status === "done" || (["confirmed", "arrived"].includes(booking.status) && booking.end <= T.now());
    const isComing = ["confirmed", "arrived"].includes(booking.status) && !isOver;
    const state = moneyState(booking, answer.cancelOutcome);
    paintBand((booking.vehicle || {}).color);

    const titles = { cancelled: "Canceled", expired: "This wasn’t finished", pending: "This isn’t finished yet", no_show: "Missed visit" };
    const lead = {
      cancelled: cancelledWords(booking),
      expired: "The card step wasn’t finished in time. Nothing was saved or held.",
      pending: "The card step is still open, so the time is only kept for a few minutes.",
      no_show: "We had you down for " + day(booking.start) + ". " + missedWords(booking) + "If that’s wrong, call us.",
      arrived: isLong ? "Your car is with us." : "You’re checked in."
    }[booking.status];

    const panel = make("div", "ask");
    panel.hidden = true;
    const acts = make("div", "acts");
    if (can.move) acts.append(button("Move it", function (from) {
      closePanel(panel);
      sheet.move({ token: token, booking: booking, words: workWords(booking), then: function (moved) { drawBooking(token, "h1", "Moved to " + day(moved.start) + "."); } }, from);
    }, "button"));
    if (can.cancel && booking.status === "confirmed") acts.append(button("Cancel it", function (from) { openCancel(panel, from, token); }, "button line-only"));
    if (can.card) acts.append(button("Use another card", function (from) { openCard(panel, from, token); }, "button line-only"));
    if (isComing) acts.append(sheet.calendarLink(booking, "button line-only"));
    const isStuck = isComing && booking.status === "confirmed" && !can.move && !can.cancel;

    const policy = booking.quote.policy;
    // Once the free time is over, the sentence says what canceling costs from here on.
    const cancelBy = booking.paid > 0 ? "" : policy.cancelBy && policy.cancelBy <= T.now() && can.cancel ? "Free canceling ended " + day(policy.cancelBy) + ". " + cancelWords(booking, answer.cancelOutcome).replace("It’s too late to cancel for free. ", "") : policy.sentences.cancel;
    const dates = make("div", "when-side", [sheet.strip(booking.start, booking.end, isLong), sheet.times(booking.start, booking.end, isLong),
      isComing ? make("p", "", "Door 9, at the back of the lot. Park in front of it.") : null,
      state.words ? make("p", state.isBad ? "trouble" : "stand", state.words) : null,
      isComing && booking.status === "confirmed" && cancelBy ? make("p", "", cancelBy) : null,
      isStuck ? make("p", "", "This can’t be changed online any more. Call us and we’ll sort it out.") : null,
      isComing && booking.status === "confirmed" && can.cancel && !can.move ? make("p", "", "It can’t be moved online any more. If the " + (isLong ? "days don’t" : "time doesn’t") + " work, call us.") : null,
      acts.childElementCount ? acts : null,
      isStuck ? make("p", "acts", [callLink()]) : null,
      panel]);
    const facts = [["Car", booking.vehicle ? sheet.carWords(booking.vehicle) : ""], ["Also", alsoWords(booking)],
      [isOver ? "Price" : "Estimate", booking.quote.totalCents ? core.money(booking.quote.totalCents) : ""], ["Name", (booking.contact || {}).name || (booking.contact || {}).firstName], ["Number", booking.ref]];
    const isEarly = isLong && isComing && booking.status === "confirmed" && !(booking.paid > 0) && !state.isBad;
    const moneySide = make("div", "money-side", [
      isEarly ? sheet.moneyLine(marksOf(booking, state.isHeld)) : null,
      factList(facts)
    ]);
    draw([
      previewLine(),
      words ? said(words) : null,
      make("h1", "", titles[booking.status] || workWords(booking)),
      make("p", "lead", titles[booking.status] ? workWords(booking) + ". " + lead : lead || (isOver ? "This visit is over." : (booking.vehicle ? "For your " + [booking.vehicle.make, booking.vehicle.model].filter(Boolean).join(" ") + "." : ""))),
      make("div", "two", [dates, moneySide]),
      ["cancelled", "expired"].includes(booking.status) ? make("p", "acts", [anchor("button", isLong ? "Pick new days" : "Pick a new time", "index.html#see")]) : null,
      make("p", "onward", [toRecord()])
    ], focus);
  }

  /* The line from today to pick-up. Once the hold is on the card, it starts there. */
  function marksOf(booking, isHeld) {
    const marks = sheet.moneyMarks(booking.quote, booking.start, booking.end, ["Booked", "Your card is saved."]);
    if (!isHeld) return marks;
    return [["Now", core.money(booking.quote.holdCents) + " is held. It is not a charge."]].concat(marks.slice(-2));
  }

  function toRecord() { return button("See your car’s record", function () { go(""); }, "link"); }

  function factList(rows) {
    return make("dl", "facts", rows.filter(function (row) { return row[1]; }).map(function (row) { return make("div", "", [make("dt", "", row[0]), make("dd", "", row[1])]); }));
  }

  /* What a button opens under the buttons: a strip of tape across the top, like an open plan. */
  function openPanel(panel, from, title, nodes) {
    const head = make("h2", "", title);
    head.tabIndex = -1;
    panel.opener = from;
    panel.replaceChildren.apply(panel, [head].concat(nodes));
    panel.hidden = false;
    head.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest" });
  }

  function closePanel(panel) {
    attempt.leave();
    panel.hidden = true;
    panel.replaceChildren();
    if (panel.opener && panel.opener.isConnected) panel.opener.focus({ preventScroll: true });
  }

  /* One press, one call. The words that go wrong stand above the buttons. */
  async function press(node, box, task) {
    if (node.getAttribute("aria-disabled") === "true") return null;
    const old = box.querySelector(".trouble");
    if (old) old.remove();
    node.setAttribute("aria-disabled", "true");
    const answer = await task();
    if (!node.isConnected) return null;
    node.removeAttribute("aria-disabled");
    if (!answer) return null;
    if (!answer.ok) (box.querySelector(".foot-go") || node).before(sheet.trouble(answer.error.message));
    return answer;
  }

  /* The money first, asked for again at this moment, and only then the question. */
  async function openCancel(panel, from, token) {
    const fresh = await core.manage.get(token);
    if (!panel.isConnected) return;
    if (!fresh.ok) { drawBroken(fresh.error); return; }
    if (!fresh.can.cancel) { drawBooking(token, "h1"); return; }
    openPanel(panel, from, "Cancel it?", [
      make("p", "", cancelWords(fresh.booking, fresh.cancelOutcome)),
      make("div", "foot-go", [button("Keep it", function () { closePanel(panel); }, "button line-only"), button("Cancel it", async function (node) {
        const answer = await press(node, panel, function () { return core.manage.cancel(token); });
        if (!answer || !answer.ok) return;
        const out = answer.outcome || fresh.cancelOutcome;
        history.replaceState(Object.assign({}, history.state, { charged: { ref: fresh.booking.ref, cents: out.chargeCents + out.fromHoldCents } }), "");
        drawBooking(token, "h1");
      })])
    ]);
  }

  function openCard(panel, from, token) {
    const step = make("div", "pay-place", [make("p", "pay-wait", "Getting the card step ready.")]);
    const save = button("Save this card", async function (node) {
      const answer = await press(node, panel, function () { return attempt.confirm(); });
      if (answer && answer.ok) drawBooking(token, "h1", "Your new card is saved for this booking.");
      else if (answer && answer.error.final) save.setAttribute("aria-disabled", "true");
    });
    save.setAttribute("aria-disabled", "true");
    openPanel(panel, from, "Use another card", [
      make("p", "", "It takes over from the card you saved: the hold, and anything that comes due for this booking."),
      step, make("div", "foot-go", [button("Keep the old one", function () { closePanel(panel); }, "button line-only"), save])
    ]);
    attempt.card(token, step, { what: "card" }).then(function (answer) {
      if (!answer || !step.isConnected) return;
      if (answer.ok) { save.removeAttribute("aria-disabled"); panel.scrollIntoView({ block: "nearest" }); }
      else step.replaceChildren(sheet.trouble(answer.error.message));
    });
  }

  function drawBroken(error) {
    const isLink = ["not_found", "expired", "bad_request"].includes(error.code);
    turn += 1;
    draw([make("h1", "", isLink ? "That link doesn’t open" : "We can’t reach the studio"), make("p", "lead", error.message),
      make("p", "acts", [isLink ? null : button("Try again", function () { show("h1"); }), callLink()]),
      isLink ? make("p", "onward", [toRecord()]) : null], "h1");
  }

  /* ---------- a pay link, a place on the waiting list ---------- */

  function drawPart(kind) {
    turn += 1;
    const box = make("div", "part");
    draw([box]);
    const look = { theme: "flat", variables: { colorPrimary: "#141516", colorText: "#141516", borderRadius: "0px", fontSizeBase: "17px" } };
    if (kind === "p") {
      part = core.parts.paylink(box, { level: 1, appearance: look, text: { title: "Pay {shop}" } });
      return;
    }
    part = core.parts.wait(box, {
      level: 1,
      onPick: function (slot, asked) {
        const line = asked.lines[0];
        const lines = [{ id: line.id, qty: 1, variants: line.variants || {}, options: line.options || [] }];
        const service = core.shop.index.services[line.id];
        const quote = core.local.quote({ kind: "booking", lines: lines });
        if (lines[0].variants.size) size = lines[0].variants.size;
        plan = { lines: lines, quote: quote, words: quote.ok ? workWords(quote) : service.name, color: "" };
        sheet.open(service.mode === "days" ? "days" : line.id, document.activeElement, { slot: slot, size: size });
      }
    });
  }

  /* ---------- signing in ---------- */

  function drawSignIn(more) {
    turn += 1;
    paintBand("");
    const email = sheet.field({ id: "s-email", label: "Email", type: "email", mode: "email", auto: "email", value: more.email || "" });
    email.input.enterKeyHint = "send";
    const send = make("button", "button", "Email me a link");
    const form = make("form", "sign", [email.node, make("div", "foot-go", [send])]);
    form.noValidate = true;
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const typed = email.input.value.trim();
      email.say(sheet.isEmail(typed) ? "" : typed ? "That email doesn’t look right." : "Type the email you booked with.");
      if (!sheet.isEmail(typed)) { email.input.focus(); return; }
      const answer = await press(send, form, function () { return core.account.link(typed); });
      if (answer && answer.ok) drawSent(typed, answer);
    });
    draw([
      make("h1", "", "Your car’s record"),
      make("p", "lead", "The paint code, every gauge reading, what we did and what we used. Your days and your receipts are here too."),
      more.words ? sheet.trouble(more.words) : null,
      make("p", "", "Tell us your email and we’ll send a link that opens it. There’s no password."),
      form,
      core.shop.demo ? make("p", "onward", [button("See a sample record", function () { go("sample"); }, "link")]) : null
    ], more.focus);
  }

  function drawSent(email, answer) {
    const isDemo = core.mode === "demo";
    const isKnown = !isDemo || !!answer.demoLink;
    draw([
      make("h1", "", isKnown ? "Check your email" : "No record under this email yet"),
      make("p", "lead", !isKnown ? "It starts when you book. Book something first, then come back with the same email."
        : isDemo ? "No email was sent. This is a demo. In the real one the link comes by email and works once, for 15 minutes."
          : "If " + email + " is in our book, a link is on its way. It works once, for 15 minutes."),
      make("p", "acts", [isDemo && isKnown ? button("Open it here", function () { location.hash = answer.demoLink.split("#")[1]; }) : null, !isKnown ? anchor("button", "What does my paint need?", "index.html#see") : null,
        button("Use another email", function () { drawSignIn({ focus: "h1", email: email }); }, "button line-only")]),
      core.shop.demo && !isKnown ? make("p", "onward", [button("See a sample record", function () { go("sample"); }, "link")]) : null
    ], "h1");
  }

  async function openLink(token) {
    if (core.account.signedIn() && !token) { drawRecord(); return; }
    const mine = wait("Opening your record");
    const answer = token ? await core.account.open(token) : { ok: false, error: { code: "expired" } };
    if (mine !== turn) return;
    history.replaceState({ view: "" }, "");
    view = "";
    // Used already on this device: the page is still theirs.
    if (answer.ok || core.account.signedIn()) { drawRecord("h1"); return; }
    drawSignIn({ focus: "h1", words: ["expired", "not_found", "bad_request"].includes(answer.error.code) ? "That link was used already or is too old. Ask for a new one." : answer.error.message });
  }

  $("sign-out").addEventListener("click", async function () {
    await core.account.out();
    drawSignIn({ focus: "h1" });
    $("sign-out").hidden = true;
  });

  /* ---------- the record ---------- */

  async function drawRecord(focus, words) {
    const mine = wait("Opening your record");
    const me = await core.account.me();
    if (mine !== turn) return;
    if (!me.ok) {
      if (me.error.code === "sign_in") drawSignIn({ focus: focus, words: "You were signed out because it has been a while. Ask for a new link." });
      else drawBroken(me.error);
      return;
    }
    $("sign-out").hidden = false;
    paintRecord(me, { focus: focus, words: words });
  }

  function drawSample(focus) {
    const made = site.sampleRecord;
    const year = made.car.slice(0, 4), names = made.car.slice(5).split(" ");
    const car = { id: "sample", year: Number(year), make: names[0], model: names.slice(1).join(" "), color: made.color, paintCode: made.paintCode };
    const receipts = [];
    const past = made.visits.map(function (one) {
      const quote = core.local.quote({ kind: "booking", lines: [{ id: one.service, qty: 1, variants: { size: "car" }, options: one.options }] });
      const service = core.shop.index.services[one.service];
      const date = window.CoreEngine.time.addDays(T.parts(T.now()).date, -one.daysAgo);
      const start = T.toMs(date, 510);
      const booking = { id: one.service, status: "done", mode: service.mode, start: start, end: start + (quote.days || 0) * DAY, lines: quote.lines, quote: quote, vehicle: car, paid: quote.totalCents, due: 0, photos: [],
        visit: (one.readings ? Object.keys(made.readings).map(function (id) { return { id: "um-" + id, value: made.readings[id] }; }) : [])
          .concat(one.found ? { id: "found", label: "What we found", value: one.found } : [], { id: "used", label: "Pads, polish and coating used", value: one.used }) };
      receipts.push({ type: "payment", what: quote.lines[0].name, cents: quote.totalCents, at: booking.end, how: "Visa ending 4242" });
      return booking;
    });
    turn += 1;
    paintRecord({ client: {}, vehicles: [car], upcoming: [], past: past, receipts: receipts, cards: [], photos: [] }, { focus: focus, isSample: true });
  }

  function keyOf(car) { return car ? [car.year, car.make, car.model].filter(Boolean).join(" ").toLowerCase() : ""; }

  function paintRecord(me, more) {
    const cars = me.vehicles.filter(function (car) { return car.make; });
    const newest = me.upcoming.concat(me.past)[0];
    const first = cars.find(function (car) { return newest && keyOf(car) === keyOf(newest.vehicle); }) || cars[0];
    cars.sort(function (a, b) { return (b === first) - (a === first); });
    paintBand(first ? first.color : "");
    const own = function (list) { return list.filter(function (one) { return !cars.some(function (car) { return keyOf(car) === keyOf(one.vehicle); }); }); };
    draw([
      more.isSample ? make("p", "c-note", "Sample record. This car is made up.") : previewLine(),
      more.words ? said(more.words) : null,
      make("h1", "", cars.length > 1 ? "Your cars’ records" : "Your car’s record"),
      make("p", "lead", more.isSample ? "This is what a client sees after a correction and a wash." : "Signed in as " + (me.client.name || me.client.email) + "."),
      make("div", "", cars.map(function (car) { return carPart(car, me, more); })),
      visitPart("Other visits", own(me.upcoming), own(me.past), me, more),
      !cars.length && !me.upcoming.length && !me.past.length ? make("p", "acts", [anchor("button", "What does my paint need?", "index.html#see")]) : null,
      receiptPart(me),
      cardPart(me),
      more.isSample ? null : carForm(cars.length > 0),
      more.isSample ? null : detailForm(me.client),
      more.isSample ? make("p", "onward", [button("Open your own", function () { go(""); }, "link")]) : null
    ], more.focus);
  }

  /* Readings a gauge can give on a painted panel. Anything lower is a slip of the finger, and is left off the map. */
  function readingsOf(visit) {
    const out = {};
    (visit.visit || []).forEach(function (one) { if (/^um-/.test(one.id) && Number(one.value) >= 20) out[one.id.slice(3)] = Number(one.value); });
    return Object.keys(out).length ? out : null;
  }

  function carPart(car, me, more) {
    const mine = function (one) { return keyOf(one.vehicle) === keyOf(car); };
    const coming = me.upcoming.filter(mine), past = me.past.filter(mine);
    const done = past.filter(function (one) { return one.status === "done"; });
    const measured = done.find(readingsOf);
    const big = done.find(function (one) { return one.mode === "days" || one.lines[0].id === "annual"; });
    const coated = done.some(function (one) { return (one.lines[0].options || []).some(function (option) { return /^coat-/.test(option.id); }); });
    const advice = done.length && done[0].lines[0].id === "inspect" && done[0].visit.find(function (one) { return one.id === "advice"; });
    const code = car.paintCode || (done.concat(coming).map(function (one) { return (one.vehicle || {}).paintCode; }).find(Boolean));

    /* What this car needs next comes first. */
    const isDue = big && T.now() - big.end > 300 * DAY;
    const book = function (id, words, isMain) {
      return button(words, function (from) {
        if (car.size) size = car.size;
        sheet.open(id, from, { size: car.size || "car", person: more.isSample ? null : { year: String(car.year || ""), make: car.make || "", model: car.model || "", color: car.color || "", paintCode: code || "", vehicleId: car.id } });
      }, isMain ? "button" : "button line-only");
    };
    const acts = make("div", "acts");
    if (advice) acts.append(anchor("button", "Hold days for this", "index.html#see"));
    if (big) {
      const two = [["maint-wash", "Book a maintenance wash"], ["annual", "Book the annual check"]];
      (isDue ? two.reverse() : two).forEach(function (one, at) { acts.append(book(one[0], one[1], !advice && at === 0)); });
    } else if (!advice) {
      acts.append(anchor(coming.length ? "button line-only" : "button", "What does my paint need?", "index.html#see"), book("inspect", "Book a free inspection", false));
    }

    const swatch = site.colors.find(function (one) { return one.name === car.color; });
    const head = make("h2", "", [swatch ? make("i", "swatch") : null, [car.year, car.make, car.model].filter(Boolean).join(" ")].map(function (one) { return typeof one === "string" ? document.createTextNode(one) : one; }));
    if (swatch) head.querySelector(".swatch").style.setProperty("--n", site.colors.indexOf(swatch));
    const codeRow = make("dd", "", [code ? make("span", "taped", code) : null, make("span", code ? "" : "low", code ? car.color || "" : "Not read yet. It’s on the sticker inside the driver’s door, and we read it at drop-off.")]);
    const words = make("div", "car-words", [head,
      make("dl", "facts", [["Paint code", codeRow], ["Last work", big ? make("dd", "", workWords(big) + ", " + shortDate(big.end)) : null], ["Next", big ? make("dd", isDue ? "" : "low", isDue ? "The annual check. It’s been " + Math.round((T.now() - big.end) / (30.4 * DAY)) + " months." : (coated ? "A wash about every two weeks. " : "") + "The annual check around " + monthOf(big.end + 365 * DAY) + ".") : null]]
        .filter(function (row) { return row[1]; }).map(function (row) { return make("div", "", [make("dt", "", row[0]), row[1]]); })),
      acts,
      measured ? null : make("p", "fine", "No gauge readings yet. They start at your first drop-off or inspection.")
    ]);
    const map = measured ? make("div", "car-map", [gauge(readingsOf(measured)), make("p", "fine", mapWords(readingsOf(measured), measured))]) : code ? make("div", "car-map", [sheet.sticker(code)]) : null;
    return make("section", "car" + (map ? "" : " no-map"), [words, map, visitPart("", coming, past, me, more)]);
  }

  function shortDate(at) { return T.label(at, "date"); }
  function monthOf(at) { const words = T.label(at, "date").split(" "); return words[0] + " " + words[words.length - 1]; }

  const PANELS = { hood: "hood", roof: "roof", trunk: "trunk", "fender-l": "left front fender", "fender-r": "right front fender", "door-fl": "left front door", "door-fr": "right front door",
    "door-rl": "left rear door", "door-rr": "right rear door", "quarter-l": "left rear quarter", "quarter-r": "right rear quarter" };

  function gauge(readings) {
    const svg = $("gauge").content.firstElementChild.cloneNode(true);
    const list = [];
    Object.keys(PANELS).forEach(function (id) {
      const number = svg.querySelector('[data-um="' + id + '"]');
      const value = readings[id];
      if (!value) { number.parentNode.remove(); return; }
      number.textContent = String(value);
      list.push(PANELS[id] + " " + value);
      if (value <= site.thickOver) return;
      number.parentNode.setAttribute("class", "over");
      svg.querySelector('[data-over="' + id + '"]').removeAttribute("hidden");
    });
    svg.querySelector("title").textContent = "The car unfolded, nose up, with its readings in micrometers: " + list.join(", ") + ".";
    svg.setAttribute("aria-label", svg.querySelector("title").textContent);
    return svg;
  }

  function mapWords(readings, visit) {
    const thick = Object.keys(readings).filter(function (id) { return readings[id] > site.thickOver; });
    const when = "Measured " + shortDate(visit.start) + ".";
    if (!thick.length) return when;
    return when + " " + thick.map(function (id, at) { return (at ? "the " : "The ") + PANELS[id] + " reads " + readings[id] + " µm"; }).join(", ") + ". That is more paint than a factory puts on, so it was repainted or repaired at some point.";
  }

  function visitPart(title, coming, past, me, more) {
    if (!coming.length && !past.length) return null;
    const items = coming.map(function (one) { return visitItem(one, true, me, more); }).concat(past.map(function (one) { return visitItem(one, false, me, more); }));
    const LIMIT = 6;
    const list = make("ol", "visits-list", items.slice(0, LIMIT));
    const rest = items.length > LIMIT ? button("Show " + (items.length - LIMIT) + " older", function (node) {
      list.append.apply(list, items.slice(LIMIT));
      items[LIMIT].tabIndex = -1;
      items[LIMIT].focus({ preventScroll: true });
      node.remove();
    }, "link") : null;
    return make("div", "visits-part", [title ? make("h2", "", title) : make("h3", "", past.length ? "Every visit" : "Coming up"), list, rest]);
  }

  function visitItem(one, isComing, me) {
    const isLong = one.mode === "days";
    const state = isComing ? moneyState(one, null) : { words: "" };
    const ended = { cancelled: "Canceled.", no_show: "Missed." }[one.status];
    const paid = (one.receipts || []).length || one.paid > 0;
    const refunds = me.receipts.filter(function (row) { return row.type === "refund" && row.bookingId && row.bookingId === one.id; });
    const texts = (one.visit || []).filter(function (row) { return !/^um-/.test(row.id) && row.value; });
    const photos = (one.photos || []).filter(function (photo) { return /^(blob:|data:image\/|https:)/.test(photo.url || ""); }).map(function (photo) {
      return Object.assign(make("img", ""), { src: photo.url, alt: photo.caption || "Photo from this visit", loading: "lazy", width: photo.width || 600, height: photo.height || 400 });
    });
    const box = make("div", "visit-body", [
      make("p", "visit-what", [make("b", "", workWords(one)), alsoWords(one) ? make("span", "", ". Also: " + alsoWords(one)) : null]),
      ended ? make("p", "", ended + (one.paid > 0 ? " " + core.money(one.paid) + " was charged." : "")) : null,
      isComing && isLong ? make("p", "", "Pick up " + day(one.end) + ", " + T.label(one.end, "time") + ".") : null,
      state.words ? make("p", state.isBad ? "trouble" : "stand", state.words) : null,
      !isComing && paid && !ended ? make("p", "low", core.money(one.paid) + " paid.") : null,
      refunds.length ? make("p", "", refunds.map(function (row) { return "Refunded " + core.moneyExact(row.cents) + " on " + sheet.label(T.parts(row.at).date).slice(4) + "."; }).join(" ")) : null,
      texts.length ? make("dl", "notes", texts.map(function (row) { return make("div", "", [make("dt", "", row.label), make("dd", "", String(row.value))]); })) : null,
      photos.length ? make("div", "shots", photos) : null,
      isComing && one.token ? anchor("button line-only", "Move or cancel", "#m=" + encodeURIComponent(one.token)) : null
    ]);
    const when = make("p", "visit-when", [make("b", "", isComing ? (isLong ? "Drop off " : "") + day(one.start) : shortDate(one.start)), isComing ? make("span", "", T.label(one.start, "time")) : null]);
    return make("li", isComing ? "is-coming" : "", [when, box]);
  }

  function receiptPart(me) {
    if (!me.receipts.length) return null;
    return make("section", "receipts", [make("h2", "", "Receipts"), make("ul", "rows", me.receipts.map(function (one) {
      return make("li", "", [make("span", "", [make("b", "", one.what), make("small", "", [shortDate(one.at), one.how].filter(Boolean).join(". "))]), make("em", "", core.moneyExact(one.cents))]);
    }))]);
  }

  function cardPart(me) {
    if (!me.cards.length) return null;
    return make("section", "receipts", [make("h2", "", "Saved card"), make("ul", "rows", me.cards.map(function (card) {
      const row = make("li", "", []);
      const line = function () {
        const remove = button("Remove", function () {
          row.replaceChildren(make("span", "", "Remove " + sheet.cardWords(card) + "?"), make("div", "foot-go", [button("Keep it", line, "button line-only"), button("Remove", async function (node) {
            const answer = await press(node, row, function () { return core.account.forgetCard(card.id); });
            if (answer && answer.ok) drawRecord("h1", "The card is removed.");
          })]));
          row.querySelector("button").focus();
        }, "link");
        remove.setAttribute("aria-label", "Remove " + sheet.cardWords(card));
        row.replaceChildren(make("span", "", [make("b", "", sheet.cardWords(card)), make("small", "", card.expired ? "Run out" : card.expMonth ? "Good until " + card.expMonth + "/" + card.expYear : "")]), remove);
      };
      line();
      return row;
    }))]);
  }

  /* ---------- adding a car, changing details ---------- */

  function fold(words, nodes) {
    const box = make("details", "fold", [make("summary", "", words)].concat(nodes));
    return box;
  }

  function carForm(hasCars) {
    const sizes = core.shop.index.variants.size.choices;
    const fields = {
      year: sheet.field({ id: "c-year", label: "Year", mode: "numeric", max: 4, wide: false }), make: sheet.field({ id: "c-make", label: "Make", wide: false }),
      model: sheet.field({ id: "c-model", label: "Model", wide: false }), color: sheet.field({ id: "c-color", label: "Color", choices: ["Pick one"].concat(site.colors.map(function (one) { return one.name; }), "Another color"), wide: false }),
      size: sheet.field({ id: "c-size", label: "Size", choices: sizes.map(function (one) { return one.name; }), value: sizes[0].name, wide: false }), paintCode: sheet.field({ id: "c-code", label: "Paint code", optional: true, max: 12, wide: false })
    };
    const form = make("form", "person", [make("div", "car-fields", Object.keys(fields).map(function (id) { return fields[id].node; })), make("div", "foot-go", [make("button", "button", "Add this car")])]);
    form.noValidate = true;
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const typed = {};
      Object.keys(fields).forEach(function (id) { typed[id] = fields[id].input.value.trim(); });
      fields.year.say(typed.year && !/^(19|20)\d\d$/.test(typed.year) ? "Four digits." : "");
      fields.make.say(typed.make ? "" : "Which make?");
      fields.model.say(typed.model ? "" : "Which model?");
      const wrong = form.querySelector(".is-wrong input");
      if (wrong) { wrong.focus(); return; }
      typed.size = sizes.find(function (one) { return one.name === typed.size; }).id;
      typed.year = typed.year ? Number(typed.year) : "";
      Object.keys(typed).forEach(function (id) { if (!typed[id]) delete typed[id]; });
      const answer = await press(form.querySelector(".foot-go .button"), form, function () { return core.account.saveVehicle(typed); });
      if (answer && answer.ok) drawRecord("h1", "Your " + typed.make + " is added.");
    });
    return fold(hasCars ? "Add another car" : "Add a car", [form]);
  }

  function detailForm(client) {
    const name = sheet.field({ id: "d-name", label: "Name", auto: "name", value: client.name });
    const phone = sheet.field({ id: "d-phone", label: "Phone", type: "tel", mode: "tel", auto: "tel", value: client.phone });
    const yearly = sheet.tickBox("Email me when a car is due its yearly check.", client.marketingOk === true, function () {});
    const form = make("form", "person", [name.node, phone.node, make("div", "keep", [yearly.node]), make("div", "foot-go", [make("button", "button", "Save")])]);
    form.noValidate = true;
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const typed = { name: name.input.value.trim(), phone: phone.input.value.trim(), marketingOk: yearly.input.checked };
      name.say(typed.name ? "" : "What should we call you?");
      if (!typed.name) { name.input.focus(); return; }
      const answer = await press(form.querySelector(".foot-go .button"), form, function () { return core.account.save({ name: typed.name, phone: typed.phone || null, marketingOk: typed.marketingOk }); });
      if (answer && answer.ok) drawRecord("h1", "Saved.");
    });
    return fold("Your details", [form]);
  }

  /* ---------- start ---------- */

  // First: after a bank's own page this puts back which view this was, and finishes the card step.
  core.pay.resume().then(function (result) {
    if (result && result.kept && result.kept.what === "booking") { show(); sheet.back(result); return; }
    if (result && result.kept && result.kept.what === "card" && result.kept.token) {
      view = "m";
      history.replaceState({ view: "m" }, "");
      drawBooking(result.kept.token, "h1", result.ok ? "Your new card is saved for this booking." : result.error.message + " The card you had is still the one we use.");
      return;
    }
    show();
  });
  core.on("account", function () { if (view === "" && !core.account.signedIn() && !$("sign-out").hidden) { $("sign-out").hidden = true; drawSignIn({ words: "You’re signed out." }); } });
})();
