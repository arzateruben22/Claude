/* The page behind every link the shop emails, and the client's own page.

   A visit, the sign-in and the client's page are drawn here. A pay link, a gift card, what was bought and a place on
   the waiting list are the core's own parts, with this page's words. The link's key is taken out of the address by the
   core; the history entry remembers which kind of link it was, so a reload shows the same thing again. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const S = window.LayoverShared(core);
  const make = S.make, person = S.person, short = S.short;
  const MINUTE = 60000;
  const SHOWN = 4;                 // past visits before the button for the rest
  const view = document.getElementById("view");
  const live = document.getElementById("live");
  const sheet = S.makeSheet(document.getElementById("sheet"), function () { return view.querySelector("h1"); });
  let turn = 0;                    // the latest thing asked for. Answers to older ones are dropped
  let part = null;
  let shown = null;                // the kind of link on the page now

  // ---------------------------------------------------------------- which link

  function markIn(hash) {
    const found = /^#(?:.*&)?(p|m|w|g|c|in)=/.exec(hash || "");
    return found ? found[1] : null;
  }
  function currentMark() {
    const state = history.state || {};
    const mark = markIn(location.hash) || state.corePart || null;
    if (mark && mark !== state.corePart) history.replaceState(Object.assign({}, state, { corePart: mark }), "");
    return mark;
  }
  function forgetMark() { history.replaceState(null, ""); }

  function show(focus) {
    const mark = shown = currentMark();
    turn += 1;
    if (part) { part.destroy(); part = null; }
    if (mark === "m") return showVisit(focus);
    if (mark === "in") return openAccount();
    if (mark) return showPart();
    return showAccount(focus);
  }

  function draw(nodes, focus) {
    view.replaceChildren.apply(view, nodes);
    const title = view.querySelector("h1");
    if (!title) return;
    title.tabIndex = -1;
    if (focus) { window.scrollTo(0, 0); title.focus({ preventScroll: true }); }
  }
  function say(words) { live.textContent = ""; setTimeout(function () { live.textContent = words; }, 60); }

  /* The shape every screen of this page has: the block with the answer, the buttons in it, and the rest beside it. */
  function screen(color, block, buttons, rest) {
    const section = make("section", "visit");
    const top = make("div", "block");
    const take = make("div", "take");
    if (color) section.style.setProperty("--c", color);
    top.append.apply(top, block.filter(Boolean));
    top.classList.toggle("is-five", top.querySelectorAll(".time__digit").length > 3);
    take.append.apply(take, buttons.filter(Boolean));
    section.append(top);
    if (take.childNodes.length) section.append(take);
    const side = make("div", "visit__rest");
    side.append.apply(side, (rest || []).filter(Boolean));
    if (side.childNodes.length) section.append(side);
    return section;
  }
  function bigTime(ms) {
    const at = S.clock(ms);
    const node = make("p", "time"), signs = make("span", "time__signs");
    at.short.split("").forEach(function (sign) { signs.append(make("span", sign === ":" ? "time__colon" : "time__digit", sign)); });
    node.append(signs, make("span", "time__half", at.half));
    return node;
  }
  function callLine() {
    const node = S.link("text-button", "Call " + core.shop.phoneLabel, "tel:" + core.shop.phone);
    return node;
  }
  function waiting(words) { draw([screen(null, [make("h1", "", words)], [])]); }

  /* A link that is too old, or not one of ours. */
  function noLink(error, focus) {
    const isOffline = error.code === "offline" || !navigator.onLine;
    const isLink = ["expired", "not_found", "bad_request"].includes(error.code);
    const words = isOffline ? "You're offline. Your time is still yours." : isLink ? "This link doesn't work any more." : "We can't reach the shop right now.";
    draw([screen(null, [make("h1", "", words), make("p", "", isLink ? "Sign in with your email to see your visits, or call us." : "Try again in a moment, or call us.")],
      [isLink ? S.button("button", "Sign in", function () { forgetMark(); show(true); }) : S.button("button", "Try again", function () { show(true); }), callLine()])], focus);
  }

  // ---------------------------------------------------------------- one visit

  function dateLine(booking) {
    const date = S.dateOf(booking.start);
    return (S.isToday(date) ? "Today, " : "") + S.dayName(date) + ". Out by " + short(booking.end) + ".";
  }

  /* The time is what someone opens this link for, so it is the biggest thing on the page. */
  async function showVisit(focus, note) {
    const mine = turn;
    const token = core.token("m");
    if (!token) { forgetMark(); return showAccount(focus); }
    if (!view.querySelector(".visit")) waiting("Looking up your time");
    const answer = await core.manage.get(token);
    if (mine !== turn) return;
    if (!answer.ok) { noLink(answer.error, focus); return; }
    const booking = answer.booking, can = answer.can || {};
    const barber = person(booking.resourceId) || { name: booking.resourceName, color: "" };
    const started = booking.start <= core.time.now();
    const isOver = booking.status === "done" || (started && booking.end <= core.time.now());
    const words = note || (justMoved() ? "Moved. The old time is open again." : "");
    const status = words ? make("p", "visit__note", words) : null;

    if (["cancelled", "expired", "no_show"].includes(booking.status)) {
      const lines = {
        cancelled: ["Canceled", S.when(booking.start) + " with " + barber.name + " is open for someone else.", note || "Nothing more is needed from you."],
        expired: ["This wasn't booked", "The card step wasn't finished in time, so we let " + S.when(booking.start) + " with " + barber.name + " go.", "Nothing was charged."],
        no_show: ["You weren't here", S.when(booking.start) + " with " + barber.name + ".", "If that's wrong, call us."]
      }[booking.status];
      draw([screen(null, [make("h1", "", lines[0]), make("p", "visit__line", lines[1]), make("p", "", lines[2])],
        [S.button("button", "Pick a new time", function () { again(booking, true); }), callLine()])], focus);
      return;
    }

    const pending = booking.status === "pending";
    const title = pending ? "Not booked yet" : isOver ? barber.name + " had you at" : started ? "You're with " + barber.name + " since" : barber.name + " has you at";
    const buttons = [];
    if (!pending && can.move) buttons.push(S.button("button", "Move it", function () { move(token); }));
    if (can.cancel) buttons.push(S.button("text-button", "Cancel it", function () { askCancel(token, booking, answer.cancelOutcome); }));
    if (isOver) buttons.push(S.button("button", "Same again", function () { again(booking); }));
    if (!buttons.length) buttons.push(callLine());

    const rest = [];
    if (pending) rest.push(make("p", "", "The card step isn't finished. We hold this time a few minutes for you, and then let it go. Nothing was charged."));
    else if (isOver) rest.push.apply(rest, record(booking));
    else {
      rest.push(S.trip(booking));
      if (!can.move && !started) rest.push(make("p", "", "It can't be moved here any more. Call us and we'll sort it out."));
      if (started) rest.push(make("p", "", "It has started, so it can't be changed here."));
      else {
        const row = make("p", "visit__links");
        row.append(S.calendar(booking, "text-button"), S.directions("text-button"), callLine());
        rest.push(row, cardLine(token, booking, can.card));
      }
    }
    if (core.previewLine()) rest.push(make("p", "c-note c-note--preview", core.previewLine()));
    document.title = (pending ? "Not booked yet" : short(booking.start) + " with " + barber.name) + ", " + core.shop.name;
    draw([screen(barber.color, [status, make("h1", "", title), bigTime(booking.start), make("p", "who", dateLine(booking))], buttons, rest)], focus || !!words);
    if (words) say(words);
  }

  function justMoved() {
    const key = core.shop.id + ":moved";
    try {
      const was = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      return was;
    } catch (err) { return null; }
  }

  function cardLine(token, booking, canCard) {
    const policy = (booking.quote || {}).policy || {};
    const box = make("div", "visit__card");
    if (policy.noShowFeeCents) box.append(make("p", "", "Your card holds the chair. If you don't show, it is charged " + core.money(policy.noShowFeeCents) + "."));
    if (canCard) box.append(S.button("text-button", "Use another card", function (node) { otherCard(token, booking, node); }));
    return box;
  }

  /* The times are on the first screen, so that is where a visit is moved: the same lines, theirs first. */
  function move(token) {
    try { sessionStorage.setItem(core.shop.id + ":moving", token); } catch (err) { return askCall(); }
    location.href = "index.html#move";
  }
  function askCall() { say("This browser can't keep your visit while you pick. Call " + core.shop.phoneLabel + "."); }

  function again(booking, isNew) {
    const line = (booking.lines || [])[0] || {};
    core.remember("again", { serviceId: line.id, options: (line.options || []).map(function (one) { return one.id || one; }), resourceId: isNew ? null : booking.resourceId });
    location.href = "index.html";
  }

  /* What it costs comes before the button, never after it. */
  function askCancel(token, booking, outcome) {
    const barber = person(booking.resourceId);
    sheet.open("booking", function (place) {
      const body = make("div", "plain");
      place.style.setProperty("--c", barber.color);
      body.append(make("p", "", outcomeWords(booking, outcome)));
      const yes = S.button("button button--main", "Yes, cancel it", async function () {
        S.clearRefusal(body);
        const answer = await S.working(yes, function () { return core.manage.cancel(token); });
        if (!answer) return;
        if (!answer.ok) { S.refuse(body, S.errorWords(answer.error)); return; }
        sheet.close();
        turn += 1;
        await showVisit(true, doneWords(answer.outcome || outcome));
      });
      body.append(yes, S.button("text-button", "Keep it", sheet.close));
      place.append(sheet.head(["Cancel ", make("span", "sheet__time", S.when(booking.start)), " with " + barber.name + "?"]), body);
    });
  }
  function outcomeWords(booking, outcome) {
    if (!outcome.free) return outcome.sentence;
    return "It's free. " + (booking.paid ? core.money(outcome.refundCents || booking.paid) + " goes back to your card. " : "Nothing is charged. ")
      + (outcome.returnCredit ? "Your paid cut goes back on your count. " : "") + "The time opens up for someone else at once.";
  }
  function doneWords(outcome) {
    if (outcome.chargeCents) return core.money(outcome.chargeCents) + " was charged to your card.";
    return "Nothing was charged." + (outcome.returnCredit ? " Your paid cut is back on your count." : "") + (outcome.returnGiftCents ? " " + core.money(outcome.returnGiftCents) + " is back on your gift card." : "");
  }

  async function otherCard(token, booking, node) {
    const answer = await S.working(node, function () { return core.manage.card(token); });
    if (!answer) return;
    if (!answer.ok) { say(S.errorWords(answer.error)); node.after(problemLine(S.errorWords(answer.error))); return; }
    const barber = person(booking.resourceId);
    sheet.open("booking", function (place) {
      const body = make("div", "plain paying is-card");
      const spot = make("div");
      place.style.setProperty("--c", barber.color);
      body.append(make("p", "", "The new card holds the chair from now on. Nothing is charged today."), spot);
      place.append(sheet.head("Use another card"), body);
      S.payStep(spot, Object.assign({}, answer.payment, { sentences: null }), { what: "card", token: token, focus: false, text: { setup: "Save this card" } }).promise.then(async function (result) {
        if (!result || !result.ok) return;
        sheet.close();
        turn += 1;
        await showVisit(true, "Your new card holds the chair.");
      });
    });
  }
  function problemLine(words) {
    const line = make("p", "notice", words);
    line.setAttribute("role", "alert");
    return line;
  }

  // ---------------------------------------------------------------- signing in

  async function openAccount() {
    const mine = turn;
    const token = core.token("in");
    if (core.account.signedIn() && !markIn(location.hash) && !token) { forgetMark(); return showAccount(); }
    waiting("Signing you in");
    const answer = token ? await core.account.open(token) : { ok: false, error: { code: "expired" } };
    if (mine !== turn) return;
    forgetMark();
    // A link works once. Opened again on the same phone, the page is simply still signed in.
    if (answer.ok || core.account.signedIn()) return showAccount(true);
    showSignIn(["server", "offline"].includes(answer.error.code) ? S.errorWords(answer.error) : "That link was used already, or it's older than 15 minutes. Ask for a new one.", true);
  }

  function showSignIn(note, focus) {
    const form = make("form", "sign");
    const pending = core.recall("again");
    form.noValidate = true;
    form.append(S.emailField(), S.sendButton("Email me a link"));
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      S.clearRefusal(form);
      if (!S.check(form, ["email"])) return;
      const email = S.said("email");
      const answer = await S.working(form.querySelector(".button--main"), function () { return core.account.link(email); });
      if (!answer || !form.isConnected) return;
      if (!answer.ok) { S.refuse(form, S.errorWords(answer.error)); return; }
      sent(email, answer.demoLink);
    });
    const rest = [make("h2", "", "What's in here"), make("p", "", "The time you have coming up, what your barber wrote down about the last cut, your receipts, saved cards and paid cuts.")];
    if (pending && pending.open && pending.slot) rest.unshift(make("p", "visit__line", "Sign in, and you go on with " + S.when(pending.slot.start) + " with " + person(pending.slot.resourceId).name + "."));
    if (core.mode === "demo") {
      const sample = S.button("text-button", "Look around as a sample client", async function (node) {
        // The sample clients are made up anew when the core changes, so one of these is there.
        for (const email of ["dev.tanaka@example.com", "emilio.solis@example.com", "sofia.mercer@example.com"]) {
          const answer = await S.working(node, function () { return core.account.link(email); });
          if (answer && answer.ok && answer.demoLink) { location.href = answer.demoLink; return; }
        }
        node.remove();
      });
      rest.push(sample);
    }
    document.title = "Your visits, " + core.shop.name;
    draw([screen(null, [note ? make("p", "visit__note", note) : null, make("h1", "", "Your visits"), make("p", "", "Type your email and we send you a link. There's no password."), form], [], rest)], focus);
    if (note) say(note);
  }

  function sent(email, demoLink) {
    const block = [make("h1", "", "Check your email"), make("p", "", "If " + email + " is in our book, a link is on its way. It works once, for 15 minutes.")];
    const buttons = [];
    if (core.mode === "demo") {
      if (demoLink) {
        block.push(make("p", "", "No email was sent. This is a demo. In the real one this comes by email."));
        buttons.push(S.link("button", "Open it here", demoLink));
      } else block.push(make("p", "", "This is a demo, and nobody with that email has a time here yet. Book one first, then sign in with the same email."), S.link("text-button", "Pick a time", "index.html"));
    }
    buttons.push(S.button("text-button", "Use another email", function () { showSignIn("", true); }));
    draw([screen(null, block, buttons)], true);
  }

  // ---------------------------------------------------------------- the client's page

  async function showAccount(focus) {
    const mine = turn;
    if (!core.account.signedIn()) { showSignIn("", focus); return; }
    if (!view.querySelector(".mine")) waiting("Getting your visits");
    const me = await core.account.me();
    if (mine !== turn) return;
    if (!me.ok) { if (me.error.code === "sign_in") showSignIn("You were signed out because it has been a while.", focus); else noLink(me.error, focus); return; }

    const next = me.upcoming[0];
    const pending = core.recall("again");
    const block = [make("h1", "", "Your visits"), make("p", "visit__line", me.client.name)];
    const buttons = [];
    let color = null;
    if (pending && pending.open && pending.slot && pending.slot.start > core.time.now()) {
      color = person(pending.slot.resourceId).color;
      buttons.push(S.link("button", "Go on with " + S.when(pending.slot.start) + " with " + person(pending.slot.resourceId).name, "index.html"));
    } else if (next) {
      const barber = person(next.resourceId);
      color = barber.color;
      block.push(make("p", "visit__next", "Next, with " + barber.name), bigTime(next.start), make("p", "who", dateLine(next)));
      buttons.push(S.link("button", "Move or cancel", visitLink(next)));
    } else {
      block.push(make("p", "visit__line", me.past.length ? "Nothing coming up." : "Nothing under this email yet."));
      const last = me.past.find(function (one) { return one.status === "done"; });
      buttons.push(last ? S.button("button", "Same again with " + person(last.resourceId).name, function () { again(last); }) : S.link("button", "Pick a time", "index.html"));
    }

    const rest = [];
    const more = me.upcoming.slice(buttons[0].textContent === "Move or cancel" ? 1 : 0);
    if (more.length) rest.push(group("Coming up", log(more, function (one) { return [S.link("text-button", "Move or cancel", visitLink(one))]; })));
    (me.credits || []).filter(function (one) { return one.left > 0; }).forEach(function (one) { rest.push(credit(one)); });
    const past = me.past.length ? log(me.past, function (one) { return record(one).concat(one.status === "done" ? [S.button("text-button", "Same again", function () { again(one); })] : []); }, SHOWN) : null;
    if (past) rest.push(group("Past visits", past));
    const others = (me.receipts || []).filter(function (one) { return !one.bookingId; });
    if (others.length) rest.push(group("Other receipts", plainList(others.map(function (one) { return [one.what + ", " + core.moneyExact(one.cents), S.dayName(S.dateOf(one.at)) + ". " + one.how + "."]; }))));
    if ((me.cards || []).length) rest.push(group("Saved cards", cards(me.cards)));
    rest.push(S.button("text-button", "Sign out", async function (node) { await S.working(node, core.account.out); turn += 1; showSignIn("You're signed out.", true); }));
    if (core.previewLine()) rest.push(make("p", "c-note c-note--preview", core.previewLine()));
    document.title = "Your visits, " + core.shop.name;
    const node = screen(color, block, buttons, rest);
    node.classList.add("mine");
    draw([node], focus);
  }

  function visitLink(booking) { return "account.html#m=" + encodeURIComponent(booking.token); }
  function group(words, body) {
    const section = make("section", "mine__part");
    section.append(make("h2", "", words), body);
    return section;
  }

  /* Visits on a line, each stretch in the color of who did it. */
  function log(list, more, most) {
    const node = make("ol", "log");
    list.forEach(function (one, i) {
      const barber = person(one.resourceId) || { name: one.resourceName, color: "" };
      const item = make("li");
      const state = { no_show: " Missed.", cancelled: " Canceled." }[one.status] || "";
      item.style.setProperty("--c", barber.color);
      item.hidden = !!most && i >= most;
      const isAhead = one.start > core.time.now();
      item.append(make("h3", "", S.dayName(S.dateOf(one.start)) + (isAhead ? ", " + short(one.start) : "") + ", " + barber.name), make("p", "", S.linesWords(one.lines) + "." + state));
      item.append.apply(item, more(one));
      node.append(item);
    });
    if (!most || list.length <= most) return node;
    const box = make("div");
    box.append(node, S.button("text-button", "All " + list.length + " visits", function (button) {
      const first = node.children[most];
      Array.from(node.children).forEach(function (item) { item.hidden = false; });
      button.remove();
      const title = first.querySelector("h3");
      title.tabIndex = -1;
      title.focus();
    }));
    return box;
  }

  /* What the barber wrote down for them, and the receipt. */
  function record(booking) {
    const out = [];
    const notes = (booking.visit || []).map(function (one) { return one.label + ": " + one.value; });
    if (notes.length) out.push(make("p", "log__notes", notes.join(". ") + "."));
    if ((booking.quote || {}).creditUsed) out.push(make("p", "", "One of your paid cuts covered it."));
    (booking.receipts || []).filter(function (one) { return one.status === "succeeded" || one.status === "done"; }).forEach(function (one) {
      const card = one.card ? S.cardWords(one.card) : one.mode === "cash" ? "cash" : "";
      const kind = one.kind === "tip" ? "Tip " : one.kind === "fee_no_show" ? "Missed visit fee " : "Paid ";
      out.push(make("p", "", kind + core.moneyExact(one.amountCents) + (one.tipCents && one.kind !== "tip" ? " with the tip" : "") + (card ? ", " + card : "") + "."
        + (one.refundedCents ? " " + core.moneyExact(one.refundedCents) + " went back to you." : "")));
    });
    return out;
  }

  function credit(one) {
    const what = S.find("services", one.serviceId);
    const row = make("p", "five five--left");
    row.setAttribute("aria-hidden", "true");
    for (let i = 0; i < Math.min(one.left, 10); i += 1) row.append(make("i"));
    const section = group(one.left + " paid " + (one.left === 1 ? what.name.toLowerCase() : what.many) + " left", row);
    section.append(make("p", "", (one.expiresAt ? "Good until " + S.dayName(S.dateOf(one.expiresAt)) + ". " : "") + "Book while you're signed in, and one comes off."));
    return section;
  }

  function plainList(rows) {
    const node = make("ul", "rows");
    rows.forEach(function (row) {
      const item = make("li");
      item.append(make("b", "", row[0]), make("p", "", row[1]));
      if (row[2]) item.append(row[2]);
      node.append(item);
    });
    return node;
  }
  function cards(list) {
    return plainList(list.map(function (card) {
      return [S.cardWords(card), (card.expired ? "Ran out " : "Good until ") + card.expMonth + "/" + card.expYear + ".", S.button("text-button", "Remove", function () { askRemove(card); })];
    }));
  }
  function askRemove(card) {
    sheet.open("form", function (place) {
      const body = make("div", "plain");
      const yes = S.button("button button--main", "Yes, remove it", async function () {
        S.clearRefusal(body);
        const answer = await S.working(yes, function () { return core.account.forgetCard(card.id); });
        if (!answer) return;
        if (!answer.ok) { S.refuse(body, S.errorWords(answer.error)); return; }
        sheet.close();
        turn += 1;
        await showAccount(true);
        say("The card is removed.");
      });
      body.append(make("p", "", "We don't keep it any longer. You can save one again when you book."), yes, S.button("text-button", "Keep it", sheet.close));
      place.append(sheet.head("Remove " + S.cardWords(card) + "?"), body);
    });
  }

  // ---------------------------------------------------------------- pay links, gift cards, the waiting list

  function showPart() {
    const place = make("div", "part");
    draw([place]);
    part = core.parts.fromLink(place, {
      level: 1,
      inner: { pay: S.payOptions({ level: 2 }) },
      paylink: { text: { title: "Your bill", tip: "Add a tip?", tip_other: "Another amount", go: "Continue to pay {amount}", thanks: "Thank you. {amount} is paid.", paid: "This is paid. Nothing more is due.", old_link: "This link is closed. Ask the shop for a new one.", wrong_link: "This link doesn't work. Ask the shop for a new one." } },
      purchase: { text: { title_pack: "Your paid cuts", status_cancelled: "This was canceled.", cancelled: "Canceled. Your money is on its way back to your card.", pack: "{count} haircuts are on your count. Sign in with your email when you book, and they are used first.", to_account: "Your visits", show: "Show this at the shop, or type the code when you book.", worth: "{amount}" } },
      gift: { text: { show: "Show this at the shop, or type the code when you book.", worth: "{amount} to spend", title: "From {from}" } },
      wait: {
        text: { title: "You're on the list", asked: "{what}, {day}.", asked_until: "{what}, any day from {day} to {until}.", none: "Nothing is open yet. If a chair opens we email you. First one to take it gets it.", free: "Open right now. First one to take it gets it.", leave: "Take me off the list", gone: "You're off the list." },
        onPick: function (slot, entry) {
          const line = (entry.lines || [])[0] || {};
          core.remember("again", { serviceId: line.id, options: (line.options || []).map(function (one) { return one.id || one; }), slot: { start: slot.start, resourceId: slot.resourceId || entry.resourceId }, open: true });
          location.href = "index.html";
        }
      }
    });
  }

  // ---------------------------------------------------------------- begin

  /* Another link to this same page only changes the part after the #. The core's parts follow that by themselves, but
     only from one of theirs to another. */
  window.addEventListener("hashchange", function () { if (markIn(location.hash)) show(true); });
  document.getElementById("mine").addEventListener("click", function (event) {
    event.preventDefault();
    if (sheet.isOpen()) return;
    history.pushState(null, "", "account.html");
    show(true);
  });
  window.addEventListener("popstate", function () {
    const state = history.state || {};
    if (!state.sheet && !sheet.isOpen() && !markIn(location.hash) && (state.corePart || null) !== shown) show(true);
  });
  window.addEventListener("online", function () { if (view.querySelector("h1") && /offline/.test(view.querySelector("h1").textContent)) show(); });

  waiting("One moment");
  // Someone may be back from their bank's own page: a card for this visit, or the money for a pay link.
  core.pay.resume().catch(function () { return null; }).then(function (back) {
    return core.ready().then(function () {
      const result = show();
      if (back && !back.ok && back.error) Promise.resolve(result).then(function () { const title = view.querySelector("h1"); if (title) title.after(problemLine(back.error.message)); });
    });
  }).catch(function () { noLink({ code: "server" }); });
})();
