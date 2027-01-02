/* The page behind every emailed link, and the client’s own page. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const S = window.LayoverShared(core);
  const make = S.make, person = S.person, short = S.short;
  const MINUTE = 60000;
  const SHOWN = 4;
  const view = document.getElementById("view");
  const live = document.getElementById("live");
  const sheet = S.makeSheet(document.getElementById("sheet"), function () { return view.querySelector("h1"); });
  let turn = 0;
  let part = null;
  let shown = null;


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

  /* The shape every screen of this page has: the time in the barber’s own mirror, and under it what you can do. */
  function screen(barber, block, buttons, rest) {
    const section = make("section", "visit");
    const top = make("div", "block");
    const take = make("div", "take");
    const words = block.filter(Boolean);
    if (barber && barber.id) {
      const at = words.findIndex(function (node) { return node.matches(".time"); });
      const room = make("div", "block__room"), glass = make("div", "block__glass"), pic = make("img", "block__pic");
      const lead = at > 0 ? at - 1 : at;
      pic.src = "img/visit-" + barber.id + ".webp";
      pic.width = 840;
      pic.height = 1200;
      pic.alt = "";
      section.style.setProperty("--c", barber.color);
      top.classList.add("is-mirror");
      const note = words.find(function (node) { return node.matches(".visit__note"); });
      const before = words.slice(0, lead).filter(function (node) { return node !== note; });
      if (before.length) { const head = make("div", "block__head"); head.append.apply(head, before); section.append(head); }
      glass.append.apply(glass, words.slice(lead));
      room.append(pic, glass);
      top.append(room);
      if (note) take.append(note);
    } else top.append.apply(top, words);
    take.append.apply(take, buttons.filter(Boolean));
    section.append(top);
    if (take.childNodes.length) section.append(take);
    const side = make("div", "visit__rest");
    side.append.apply(side, (rest || []).filter(Boolean));
    if (side.childNodes.length) section.append(side);
    return section;
  }
  function bigTime(ms) {
    const node = make("p", "time");
    node.append.apply(node, S.bigTime(ms));
    return node;
  }
  function callLine(className) { return S.link(className || "text-button", "Call " + core.shop.phoneLabel, "tel:" + core.shop.phone); }
  /* Until the shop has answered. */
  function waiting(words) {
    const hold = make("p", "time"), line = make("span", "time__hold");
    line.setAttribute("aria-hidden", "true");
    hold.append(line);
    draw([screen(null, [make("h1", "", words), hold], [])]);
  }
  function fromMemory(one) {
    const barber = person(one.resourceId);
    draw([screen(barber, [make("h1", "", barber.name + " has you at"), bigTime(one.start), make("p", "who", dateLine(one))], [])]);
  }

  /* A link that is too old, or not one of ours. */
  function noLink(error, focus) {
    const isOffline = error.code === "offline" || !navigator.onLine;
    const isLink = ["expired", "not_found", "bad_request"].includes(error.code);
    const words = isOffline ? "You’re offline. Your time is still yours." : isLink ? "This link has run out." : "We can’t reach the shop right now.";
    draw([screen(null, [make("h1", "", words), make("p", "", isLink ? "Sign in with your email to see your visits, or call us." : "Try again in a moment, or call us.")],
      [isLink ? S.button("button", "Sign in", function () { forgetMark(); show(true); }) : S.button("button", "Try again", function () { show(true); }), callLine()])], focus);
  }


  const dateLine = S.dateLine;

  async function showVisit(focus, note) {
    const mine = turn;
    const token = core.token("m");
    if (!token) { forgetMark(); return core.account.signedIn() ? showAccount(focus) : showSignIn("That link isn’t complete. Open it from the email again, or sign in with your email.", focus); }
    const known = S.mine().find(function (one) { return one.token === token; });
    if (!view.querySelector(".visit .time__digit")) { if (known) fromMemory(known); else waiting("Your time"); }
    const answer = await core.manage.get(token);
    if (mine !== turn) return;
    if (!answer.ok) { if (["not_found", "expired", "bad_request"].includes(answer.error.code)) S.dropMine(token); noLink(answer.error, focus); return; }
    const booking = answer.booking, can = answer.can || {};
    S.keepMine(booking, token);
    const barber = person(booking.resourceId) || { name: booking.resourceName, color: "" };
    const started = booking.start <= core.time.now();
    const isOver = booking.status === "done" || (started && booking.end <= core.time.now());
    const words = note || (justMoved() ? "Moved. The old time is open again." : "");
    const status = words ? make("p", "visit__note", words) : null;

    if (["cancelled", "expired", "no_show"].includes(booking.status)) {
      const lines = {
        cancelled: ["Canceled", S.when(booking.start) + " with " + barber.name + " is open for someone else.", note || "Nothing more is needed from you."],
        expired: ["This wasn’t booked", "The card step wasn’t finished in time, so we let " + S.when(booking.start) + " with " + barber.name + " go.", "Nothing was charged."],
        no_show: ["You weren’t here", S.when(booking.start) + " with " + barber.name + ".", feeWords(booking) + " If that’s wrong, call us."]
      }[booking.status];
      draw([screen(null, [make("h1", "", lines[0]), make("p", "visit__line", lines[1]), make("p", "", lines[2])],
        [S.button("button", "Pick a new time", function () { again(booking, true); }), callLine()])], focus);
      return;
    }

    const pending = booking.status === "pending";
    const title = pending ? "Not booked yet" : isOver ? barber.name + " had you at" : started ? "You’re with " + barber.name + " since" : barber.name + " has you at";
    const buttons = [];
    if (!pending && can.move) buttons.push(S.button("button", "Move it", function () { move(token); }));
    if (can.cancel) buttons.push(S.button("text-button", "Cancel it", function () { askCancel(token, booking, answer.cancelOutcome); }));
    if (isOver) buttons.push(S.button("button", "Same again", function () { again(booking); }));
    if (!buttons.length) buttons.push(callLine());

    const rest = [];
    if (pending) rest.push(make("p", "", "The card step isn’t finished. We hold this time a few minutes for you, and then let it go. Nothing was charged."));
    else if (isOver) rest.push.apply(rest, record(booking));
    else {
      rest.push(S.trip(booking, can));
      if (!can.move && !started) rest.push(make("p", "", (booking.moves >= core.shop.booking.moves ? "You’ve moved it " + (["", "once", "twice", "three times"][booking.moves] || booking.moves + " times") + ". To move it again, call us." : "It can’t be moved here now. Call us and we’ll sort it out.")));
      if (started) rest.push(make("p", "", "It has started, so it can’t be changed here."));
      else {
        const row = make("p", "visit__links");
        row.append(S.calendar(booking, "text-button"), S.directions("text-button"), callLine());
        rest.push(row, cardLine(token, booking, can.card));
      }
    }
    if (core.previewLine()) rest.push(make("p", "c-note c-note--preview", core.previewLine()));
    document.title = (pending ? "Not booked yet" : short(booking.start) + " with " + barber.name) + ", " + core.shop.name;
    draw([screen(barber, [status, make("h1", "", title), bigTime(booking.start), make("p", "who", dateLine(booking))], buttons, rest)], focus || !!words);
    if (words) say(words);
  }

  /* What a missed visit cost, from its receipts. */
  function feeWords(booking) {
    const fee = (booking.receipts || []).find(function (one) { return one.kind === "fee_no_show" && ["succeeded", "done"].includes(one.status); });
    if (!fee) return "Nothing was charged.";
    return core.money(fee.amountCents) + " was charged to your card" + (fee.card ? ", " + S.cardWords(fee.card) : "") + ".";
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
    if (policy.noShowFeeCents) box.append(make("p", "", "Your card holds the chair. If you don’t show, it is charged " + core.money(policy.noShowFeeCents) + "."));
    if (canCard) box.append(S.button("text-button", "Use another card", function (node) { otherCard(token, booking, node); }));
    return box;
  }

  function move(token) {
    try { sessionStorage.setItem(core.shop.id + ":moving", token); } catch (err) { return askCall(); }
    location.href = "index.html#move";
  }
  function askCall() { say("This browser can’t keep your visit while you pick. Call " + core.shop.phoneLabel + "."); }

  function again(booking, isNew) {
    const line = (booking.lines || [])[0] || {};
    core.remember("again", { serviceId: line.id, options: S.optionIds(line), resourceId: isNew ? null : booking.resourceId });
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
        if (!answer.ok) {
          if (["not_allowed", "too_late", "conflict"].includes(answer.error.code)) {
            body.replaceChildren(make("p", "", "It has started, so it can’t be canceled here. Call us and we’ll sort it out."), callLine("button button--main"), S.button("text-button", "Close", sheet.close));
            turn += 1;
            showVisit(false);
            return;
          }
          S.refuse(body, S.errorWords(answer.error));
          return;
        }
        sheet.close();
        turn += 1;
        await showVisit(true, doneWords(answer, booking, outcome));
      });
      body.append(yes, S.button("text-button", "Keep it", sheet.close));
      place.append(sheet.head(["Cancel ", make("span", "sheet__time", S.when(booking.start)), " with " + barber.name + "?"]), body);
    });
  }
  /* Before: what goes back, and where to. */
  function outcomeWords(booking, outcome) {
    if (!outcome.free) return outcome.sentence;
    const back = outcome.refundCents || 0;
    return "It’s free. " + (back ? core.money(back) + " goes back to your card. " : booking.paid ? "" : "Nothing is charged. ")
      + (outcome.returnGiftCents ? core.money(outcome.returnGiftCents) + " goes back on your gift card. " : "")
      + (outcome.returnCredit ? "Your paid cut goes back on your count. " : "") + "The time opens up for someone else at once.";
  }
  /* After: what was charged, and what went back. */
  function doneWords(answer, booking, before) {
    const outcome = answer.outcome || before || {};
    const back = typeof answer.refundedCents === "number" ? answer.refundedCents : outcome.refundCents || 0;
    const out = [];
    if (outcome.chargeCents) out.push(core.money(outcome.chargeCents) + " was charged to your card.");
    if (back) out.push(core.money(back) + " is on its way back to your card. Banks take a few days.");
    if (outcome.returnGiftCents) out.push(core.money(outcome.returnGiftCents) + " is back on your gift card.");
    if (outcome.returnCredit) out.push("Your paid cut is back on your count.");
    return out.length ? out.join(" ") : "Nothing was charged.";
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
  const problemLine = S.alertLine;


  async function openAccount() {
    const mine = turn;
    const token = core.token("in");
    if (core.account.signedIn() && !markIn(location.hash) && !token) { forgetMark(); return showAccount(); }
    waiting("Your visits");
    const answer = token ? await core.account.open(token) : { ok: false, error: { code: "expired" } };
    if (mine !== turn) return;
    forgetMark();
    if (answer.ok || core.account.signedIn()) return showAccount(true);
    showSignIn(["server", "offline"].includes(answer.error.code) ? S.errorWords(answer.error) : "That link was used already, or it’s older than 15 minutes. Ask for a new one.", true);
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
    const rest = [make("h2", "", "Once you’re in"), make("p", "", "The time you have coming up, what your barber wrote down about the last cut, your receipts, saved cards and paid cuts.")];
    if (pending && pending.open && pending.slot) rest.unshift(make("p", "visit__line", "Sign in, and you go on with " + S.when(pending.slot.start) + " with " + person(pending.slot.resourceId).name + "."));
    const here = S.mine();
    if (here.length) {
      const list = make("ul", "rows rows--here");
      here.forEach(function (one) {
        const item = make("li");
        item.style.setProperty("--c", person(one.resourceId).color);
        item.append(S.link("text-button", (S.isToday(S.dateOf(one.start)) ? "Today, " : "") + S.when(one.start) + " with " + person(one.resourceId).name, visitLink(one)));
        list.append(item);
      });
      rest.unshift(make("h2", "", "Booked on this device"), list);
    }
    if (core.mode === "demo") {
      const sample = S.button("text-button", "Look around as a sample client", async function (node) {
        for (const email of ["dev.tanaka@example.com", "emilio.solis@example.com", "sofia.mercer@example.com"]) {
          const answer = await S.working(node, function () { return core.account.link(email); });
          if (answer && answer.ok && answer.demoLink) { location.href = answer.demoLink; return; }
        }
        node.remove();
      });
      rest.push(sample);
    }
    document.title = "Your visits, " + core.shop.name;
    draw([screen(null, [note ? make("p", "visit__note", note) : null, make("h1", "sign-h", "Your visits"), make("p", "", "Type your email and we send you a link. There’s no password."), form], [], rest)], focus);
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


  async function showAccount(focus) {
    const mine = turn;
    if (!core.account.signedIn()) { showSignIn("", focus); return; }
    if (!view.querySelector(".mine")) waiting("Your visits");
    const me = await core.account.me();
    if (mine !== turn) return;
    if (!me.ok) { if (me.error.code === "sign_in") showSignIn("You were signed out because it has been a while.", focus); else noLink(me.error, focus); return; }

    const next = me.upcoming[0];
    const pending = core.recall("again");
    const block = [make("h1", "sign-h", "Your visits"), make("p", "visit__line", me.client.name)];
    me.upcoming.slice(0, 2).forEach(function (one) { S.keepMine(one, one.token, true); });
    const buttons = [];
    let whose = null;
    if (pending && pending.open && pending.slot && pending.slot.start > core.time.now()) {
      whose = person(pending.slot.resourceId);
      block.push(make("p", "visit__next", "You picked, with " + whose.name), bigTime(pending.slot.start), make("p", "who", (S.isToday(S.dateOf(pending.slot.start)) ? "Today, " : "") + S.dayName(S.dateOf(pending.slot.start)) + "."));
      buttons.push(S.link("button", "Go on with " + S.when(pending.slot.start) + " with " + person(pending.slot.resourceId).name, "index.html"));
    } else if (next) {
      const barber = whose = person(next.resourceId);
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
    if (others.length) rest.push(group("Receipts", plainList(others.map(function (one) { return [one.what + ", " + core.moneyExact(one.cents), S.dayName(S.dateOf(one.at)) + ". " + one.how.replace(" ending in ", " ending ") + "."]; }))));
    if ((me.cards || []).length) rest.push(group("Saved cards", cards(me.cards)));
    rest.push(S.button("text-button", "Sign out", async function (node) { await S.working(node, S.signOut); turn += 1; showSignIn("You’re signed out.", true); }));
    if (core.previewLine()) rest.push(make("p", "c-note c-note--preview", core.previewLine()));
    document.title = "Your visits, " + core.shop.name;
    const node = screen(whose, block, buttons, rest);
    node.classList.add("mine");
    draw([node], focus);
  }

  function visitLink(booking) { return S.visitHref(booking.token); }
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
    if ((booking.quote || {}).creditUsed && !["cancelled", "no_show"].includes(booking.status)) out.push(make("p", "", "A paid cut covered the " + (((booking.lines || [])[0] || {}).name || "cut").toLowerCase() + "."));
    (booking.receipts || []).filter(function (one) { return one.status === "succeeded" || one.status === "done"; }).forEach(function (one) {
      const card = one.card ? S.cardWords(one.card) : one.mode === "cash" ? "cash" : "";
      const kind = one.kind === "tip" ? "Tip " : one.kind === "fee_no_show" ? "Missed visit fee " : "Paid ";
      const tip = one.kind !== "tip" && one.tipCents ? one.tipCents : 0;
      out.push(make("p", "", kind + core.moneyExact(one.amountCents - tip) + (tip ? " and a tip of " + core.moneyExact(tip) : "") + (card ? ", " + card : "") + "."
        + (one.refundedCents ? " " + core.moneyExact(one.refundedCents) + " went back to you." : "")));
    });
    return out;
  }

  function credit(one) {
    const what = S.find("services", one.serviceId);
    const pack = core.shop.packs.find(function (each) { return each.serviceId === one.serviceId; });
    const all = Math.min(Math.max(one.left, pack ? pack.count : 0), 10);
    const row = make("p", "punch");
    row.setAttribute("aria-hidden", "true");
    for (let i = 0; i < all; i += 1) row.append(make("i", i < all - one.left ? "is-used" : ""));
    const section = group(one.left + " paid " + (one.left === 1 ? what.name.toLowerCase() : what.many) + " left", row);
    section.append(make("p", "", (one.expiresAt ? "Good until " + S.dayName(S.dateOf(one.expiresAt)) + ". " : "") + "Book while you’re signed in, and one comes off."));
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
      body.append(make("p", "", "We don’t keep it any longer. You can save one again when you book."), yes, S.button("text-button", "Keep it", sheet.close));
      place.append(sheet.head("Remove " + S.cardWords(card) + "?"), body);
    });
  }


  function showPart() {
    const place = make("div", "part");
    draw([place]);
    part = core.parts.fromLink(place, {
      level: 1,
      on: function (what, detail) {
        const kind = (detail.purchase || {}).kind, left = place.querySelector(".c-purchase__balance");
        if (what !== "loaded") return;
        place.classList.toggle("gift", kind === "gift" || !!place.querySelector(".c-gift"));
        if (left) left.style.setProperty("--left", Math.min(1, left.textContent.replace(/[^\d.]/g, "") * 100 / detail.purchase.detail.amountCents));
      },
      inner: { pay: S.payOptions({ level: 2 }) },
      paylink: { text: { title: "Your bill", tip: "Add a tip?", go: "Continue to pay {amount}", old_link: "This link is closed. Ask the shop for a new one.", wrong_link: "This link doesn’t work. Ask the shop for a new one." } },
      purchase: { text: { title_pack: "Your paid cuts", cancelled: "Canceled. Your money is on its way back to your card.", pack: "{count} haircuts are on your count. Sign in with your email when you book, and they are used first.", to_account: "Your visits", show: "Show this at the shop, or type the code when you book.", worth: "{amount}" } },
      gift: { text: { show: "Show this at the shop, or type the code when you book.", worth: "{amount} to spend", title: "From {from}" } },
      wait: {
        text: { title: "You’re on the list", asked: "{what}, {day}.", asked_until: "{what}, any day from {day} to {until}.", none: "Nothing is open yet. If a chair opens we email you. First one to take it gets it.", free: "Open right now. First one to take it gets it.", leave: "Take me off the list", gone: "You’re off the list." },
        onPick: function (slot, entry) {
          const line = (entry.lines || [])[0] || {};
          core.remember("again", { serviceId: line.id, options: S.optionIds(line), slot: { start: slot.start, resourceId: slot.resourceId || entry.resourceId }, open: true });
          location.href = "index.html";
        }
      }
    });
  }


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

  const early = markIn(location.hash) || (history.state || {}).corePart || null;
  if (!early && !core.account.signedIn()) showSignIn("");
  else waiting(early === "m" ? "Your time" : early ? core.shop.name : "Your visits");
  core.pay.resume().catch(function () { return null; }).then(function (back) {
    return core.ready().then(function () {
      const typing = view.querySelector(".sign") && !currentMark() && !core.account.signedIn();
      const result = typing ? null : show();
      if (back && !back.ok && back.error) Promise.resolve(result).then(function () { const title = view.querySelector("h1"); if (title) title.after(problemLine(back.error.message)); });
    });
  }).catch(function () { noLink({ code: "server" }); });
})();
