/* Damson: the pages behind the links in our emails. One table (#m=), a guest's own page (#in= or signed in), and the
   gift card, pay link and waiting list, which are the core's own parts with our style.

   Which one is open stands in history.state.link, so a reload comes back to the same page and Back goes to the one before. */
(function () {
  "use strict";

  const opened = markIn(location.hash);
  const core = window.Core.init(window.SHOP);
  const desk = window.Desk(core);
  const make = desk.make, put = desk.put, money = core.money;
  const box = document.getElementById("account");
  let now = 0;                  // goes up with every page drawn, so an answer that comes late is dropped
  let part = null;
  let face = null;              // where the gift card is drawn on its own page
  let table = null;             // the page of one table, while it is open

  function markIn(hash) { return (/[#&](m|in|p|g|c|w)=/.exec(hash) || [])[1] || null; }

  function page() { now += 1; if (part && part.destroy) part.destroy(); part = null; table = null; return now; }
  function fill(node, list) { node.replaceChildren.apply(node, list.filter(Boolean)); }
  function sheet(title, side, main) {
    const head = make("h1", {}, title);
    fill(box, [make("section", { className: "details own" }, [make("div", { className: "recap" }, [head].concat(side || [])), make("div", { className: "own-main" }, main)])]);
    document.title = title + ", Damson";
    return head;
  }
  function row(words, value) { return make("div", { className: "row" }, [make("dt", {}, words), make("dd", {}, value)]); }
  function say(text) { return make("p", { className: "word", role: "status" }, text); }

  /* Something went wrong while asking. The same question can be asked again. */
  function stuck(error, again) {
    sheet("One moment more", null, [make("p", { className: "lead" }, error.code === "offline" ? "You’re offline. Try again when you’re back." : error.message),
      make("p", { className: "doors" }, [desk.button("Try again", again, { className: "link" }), desk.phone()])]);
  }

  // ---- one table

  async function manage(token, words) {
    const mine = page();
    const answer = token ? await core.manage.get(token) : { ok: false, error: { code: "not_found" } };
    if (mine !== now) return;
    if (!answer.ok) {
      if (["server", "offline", "rate_limited"].includes(answer.error.code)) return stuck(answer.error, function () { manage(token); });
      sheet("This link is over", null, [make("p", { className: "lead" }, "It may be too old, or a piece of it is missing. Type your email and we’ll send you a new one."), signIn()]);
      return;
    }
    table = { token: token, answer: answer, step: null };
    core.parts.load();
    const chip = make("div", { className: "chosen" }), panel = make("div", { className: "hold-panel" }), title = make("h1", {});
    Object.assign(table, { title: title, chip: chip, panel: panel, plan: make("div", { className: "mine-place" }) });
    fill(box, [make("section", { className: "mine" }, [title, panel, table.plan])]);
    drawTable(words);
  }

  function step(name) {
    if (!table) return;
    table.step = name;
    if (name) history.pushState({ link: "m", step: name }, "");
    drawTable();
    desk.aim(table.panel.querySelector("h2"));
  }
  function back() { if (history.state && history.state.step) history.back(); else { table.step = null; drawTable(); } }
  /* The step is over: the page shows the new state, and Back does not open the step again. */
  function over(answer, words) {
    table.answer = answer;
    table.step = null;
    if (history.state && history.state.step) { table.words = words; history.back(); } else drawTable(words);
  }

  async function again(words) {
    const mine = now, answer = await core.manage.get(table.token);
    if (mine === now && answer.ok) over(answer, words);
  }

  function drawTable(words) {
    const booking = table.answer.booking, can = table.answer.can, spot = desk.tableOf(booking.resourceId), quote = booking.quote;
    if (part) { part.destroy(); part = null; }
    words = words || table.words; table.words = null;
    const when = desk.dayName(desk.dateOf(booking.start)) + " at " + core.time.label(booking.start, "time") + ", " + desk.guests(booking.partySize);
    const past = booking.start < core.time.now(), on = booking.status === "confirmed" && !past;
    const heads = { pending: "This table isn’t held yet", cancelled: "This table is let go", expired: "This table is let go", no_show: "We missed you", arrived: "Good to see you", in_progress: "Good to see you", done: "Thank you for coming" };
    const title = heads[booking.status] || (past ? "Your table" : "Your table");
    put(table.title, title);
    document.title = title + ", Damson";
    const mark = booking.resourceId + booking.start;
    if (table.mark !== mark) { table.mark = mark; fill(table.plan, [desk.roomWith(spot, booking.start)]); }
    table.plan.classList.toggle("is-off", !on);

    const facts = make("div", { className: "chosen" }, [desk.chip(booking.start), make("p", {}, [spot.name + ", " + spot.where, make("br"), when])]);
    const inner = [facts, words ? say(words) : null];
    if (on && table.step) inner.push.apply(inner, { cancel: cancelStep, guests: guestStep, card: cardStep }[table.step](booking, spot));
    else if (on) {
      // Booked by phone: the table is theirs, and the hold waits for a card.
      const noCard = can.card && quote.holdCents && !quote.holdWhen;
      const by = quote.policy.cancelBy, held = quote.holdAt === null || quote.holdAt === undefined || quote.holdAt <= core.time.now();
      inner.push(make("div", { className: "next-words" }, desk.lines([
        noCard ? quote.policy.sentences.now : quote.holdCents ? (held ? money(quote.holdCents) + " is held on your card, not charged. When you arrive, we let it go." : desk.holdWords(quote)) : null,
        by > core.time.now() ? "Cancel free until " + desk.untilWords(by, booking.start) + "." : can.cancel && table.answer.cancelOutcome.feeCents ? "It’s inside " + quote.policy.cancelHours + " hours, so canceling now costs " + money(table.answer.cancelOutcome.feeCents) + "." : null,
        booking.answers && booking.answers.note ? "Your note: " + booking.answers.note : null
      ])));
      if (noCard) inner.push(desk.button("Add my card", function () { step("card"); }, { className: "hold add" }));
      inner.push(make("div", { className: "two" }, [
        can.move ? desk.button("Move it", function () { location.href = "index.html#m=" + table.token; }, { className: noCard ? "line-button" : "hold" }) : null,
        can.cancel ? desk.button("Cancel it", function () { step("cancel"); }, { className: "line-button" }) : null
      ]));
      inner.push(make("p", { className: "doors" }, [
        can.change ? desk.button("Change how many", function () { step("guests"); }, { className: "link" }) : null,
        can.card && !noCard ? desk.button("Use another card", function () { step("card"); }, { className: "link" }) : null,
        desk.calendar(booking), desk.directions()
      ]));
      if (!can.move) inner.push(make("p", { className: "small" }, ["To move it now, call ", desk.phone(""), "."]));
    } else {
      const last = { pending: "The hold wasn’t finished, so nothing is held on your card.", expired: "The hold wasn’t finished in time. Nothing was held.", no_show: "You had this table, and we kept it for you." }[booking.status];
      inner.push(make("div", { className: "next-words" }, desk.lines([last, booking.paid && !words ? money(booking.paid) + " was taken from your card." : null])));
      inner.push(make("p", { className: "doors" }, desk.anchor(booking.status === "done" ? "Book this table again" : "Book a table", "index.html", {
        onclick: function () { keepAgain(booking); }
      })));
    }
    inner.push(make("p", { className: "small" }, "Booking " + booking.ref + ", under " + booking.contact.firstName + "."), table.step === "card" ? null : desk.preview());
    fill(table.panel, inner);
  }

  /* What it costs is said before the button is pressed, and the button does what was said. */
  function cancelStep(booking, spot) {
    const out = table.answer.cancelOutcome, hours = booking.quote.policy.cancelHours, name = spot.name.toLowerCase();
    const said = out.free ? "Cancel now and " + (out.releaseHold ? "the hold comes off." : "no hold is placed.") + " Nothing is taken."
      : out.fromHoldCents ? "It’s inside " + hours + " hours. Canceling now takes " + money(out.fromHoldCents) + " from the hold." : "It’s inside " + hours + " hours. " + out.sentence;
    const wrong = make("p", { className: "wrong", role: "alert", hidden: true });
    return [make("h2", {}, "Cancel " + name + "?"), make("p", { className: "lead" }, said), wrong, make("div", { className: "two" }, [
      desk.button(out.free ? "Cancel " + name : "Cancel, and pay " + money(out.feeCents), async function () {
        const here = this, answer = await desk.working(here, function () { return core.manage.cancel(table.token); });
        if (!answer) return;
        if (!answer.ok) { wrong.hidden = false; return put(wrong, answer.error.message); }
        const after = answer.outcome || {};
        over(Object.assign({}, table.answer, { booking: answer.booking, can: {} }), after.feeCents ? "It’s canceled. " + money(after.feeCents) + " was taken" + (after.fromHoldCents ? " from the hold" + (after.fromHoldCents < booking.quote.holdCents ? ", and the rest came off." : ".") : ".") : "It’s canceled. " + (after.releaseHold ? "The hold came off. " : "") + "Nothing was taken.");
      }, { className: "hold" }),
      desk.button("Keep my table", back, { className: "line-button" })
    ])];
  }

  function guestStep(booking) {
    const wrong = make("div", { className: "ways", role: "alert" });
    const sizes = [1, 2, 3, 4, 5, 6].map(function (n) {
      return desk.button(String(n), async function () {
        if (n === booking.partySize) return back();
        wrong.replaceChildren();
        const answer = await desk.working(this, function () { return core.manage.change(table.token, { partySize: n }); });
        if (!answer) return;
        if (!answer.ok) {
          const none = ["sold_out", "slot_taken", "closed", "full"].includes(answer.error.code);
          return fill(wrong, [make("p", {}, none ? "No table for " + desk.WORDS[n] + " is free at that time. Your table stays yours." : answer.error.message),
            none ? desk.anchor("See other times", "index.html#m=" + table.token) : desk.phone()]);
        }
        const spot = desk.tableOf(answer.booking.resourceId), is = answer.booking.quote.holdCents, was = booking.quote.holdCents;
        await again("You’re " + desk.guests(n) + " now" + (spot.id !== booking.resourceId ? ", at " + spot.name.toLowerCase() + ", " + spot.where : "") + "." + (is !== was ? " The hold is " + money(is) + "." : ""));
      }, { ariaLabel: desk.guests(n), ariaPressed: String(n === booking.partySize) });
    });
    return [make("h2", {}, "How many of you?"), make("div", { className: "sizes" }, sizes), wrong,
      make("p", { className: "small" }, ["For seven or more, call ", desk.phone(""), "."]), desk.button("Leave it as it is", back, { className: "link" })];
  }

  function cardStep(booking, spot) {
    const place = make("div", { className: "payment" }, make("p", {}, "Opening the card step"));
    const mine = now;
    core.manage.card(table.token).then(function (answer) {
      if (mine !== now || !table || table.step !== "card") return;
      if (!answer.ok) return fill(place, [make("p", {}, answer.error.message), desk.phone()]);
      const open = part = desk.pay(place, answer.payment, "card", { table: spot, until: booking.start, token: table.token });
      open.promise.then(function (result) {
        if (part !== open || !result) return;
        if (result.ok) again(booking.quote.holdWhen ? "Your new card is saved for this table." : "Thank you. Your card is saved for this table."); else fill(place, [make("p", {}, result.error.message), desk.phone()]);
      });
    });
    return [make("h2", {}, booking.quote.holdWhen ? "Another card" : "Your card"), place, desk.button(booking.quote.holdWhen ? "Keep the card I have" : "Not now", back, { className: "link" })];
  }

  function keepAgain(booking) {
    core.remember("again", { table: booking.resourceId, party: booking.partySize, at: core.time.parts(booking.start).minutes });
  }

  // ---- the guest's own page

  function signIn() {
    const input = make("input", { id: "in-email", type: "email", autocomplete: "email", inputMode: "email", enterKeyHint: "send", maxLength: 160, required: true });
    input.setAttribute("aria-describedby", "in-wrong");
    const kept = core.recall("me"), wrong = make("p", { className: "wrong", id: "in-wrong", role: "alert", hidden: true });
    if (kept) input.value = kept.email || "";
    const send = make("button", { type: "submit", className: "hold" }, "Email me the link");
    const form = make("form", { noValidate: true, className: "sign", onsubmit: async function (event) {
      event.preventDefault();
      const email = input.value.trim(), bad = !/^\S+@\S+\.\S{2,}$/.test(email);
      wrong.hidden = !bad; input.removeAttribute("aria-invalid");
      if (bad) { put(wrong, "That email looks incomplete."); input.setAttribute("aria-invalid", "true"); return input.focus(); }
      const answer = await desk.working(send, function () { return core.account.link(email); });
      if (!answer) return;
      if (!answer.ok) { wrong.hidden = false; return put(wrong, answer.error.code === "offline" ? "You’re offline. Press the button again when you’re back." : answer.error.message); }
      const done = say("If we know " + email + ", a link is on its way. It works once, for a short while.");
      form.replaceWith(make("div", {}, [done, answer.demoLink ? desk.wouldEmail(answer.demoLink) : null, desk.button("Use another email", function () { find(); }, { className: "link" }), desk.preview()]));
      desk.aim(done);
    } }, [make("div", { className: "field" }, [make("label", { htmlFor: "in-email" }, "Email"), input, wrong]), send]);
    return form;
  }

  function find(words) {
    page();
    sheet("Find my booking", make("p", { className: "lead" }, "We email you a link to your tables. No password."), [words ? say(words) : null, signIn(),
      make("p", { className: "small" }, ["Or call ", desk.phone(""), "."]),
      core.mode === "demo" ? desk.button("See a sample guest’s tables", asSample, { className: "link" }) : null]);
  }

  /* A demo only: what a regular sees here, for a visitor who hasn’t booked anything. */
  async function asSample(event) {
    const answer = await desk.working(event.currentTarget, function () { return core.account.sample(); });
    if (answer && answer.ok) mine(); else if (answer) find(answer.error.message);
  }

  async function mine(words) {
    const here = page();
    const me = await core.account.me();
    if (here !== now) return;
    if (!me.ok) return me.error.code === "sign_in" ? find("Your sign-in ran out. Ask for a new link.") : stuck(me.error, function () { mine(); });
    const client = me.client;
    const coming = me.upcoming.map(function (one) {
      const spot = desk.tableOf(one.resourceId);
      return make("li", { className: "stay" }, [desk.look(spot, 6.5, 6.5, spot.plan.w > 90 ? 150 : 112), make("div", {}, [
        make("p", { className: "stay-when" }, desk.dayName(desk.dateOf(one.start)) + " at " + core.time.label(one.start, "time")),
        make("p", {}, spot.name + ", " + spot.where + ", " + desk.guests(one.partySize)),
        make("p", { className: "doors" }, [desk.anchor("Move or cancel", "#m=" + one.token), desk.calendar(one)])
      ])]);
    });
    const past = me.past.map(function (one) {
      const spot = desk.tableOf(one.resourceId), gone = { cancelled: "Canceled. ", no_show: "Missed. " }[one.status] || "";
      return make("li", {}, [make("p", {}, [make("b", {}, core.time.label(one.start, "date")), make("br"), gone + spot.name + ", " + desk.guests(one.partySize)]),
        desk.anchor("Book this table again", "index.html", { onclick: function () { keepAgain(one); } })]);
    });
    const receipts = me.receipts.map(function (one) {
      return make("li", {}, make("dl", {}, row([one.what, make("br"), core.time.label(one.at, "date") + (one.card && one.card.last4 ? ", card ending " + one.card.last4 : "")], (one.type === "refund" ? "back " : "") + core.moneyExact(one.cents))));
    });
    const cards = me.cards.map(function (one) {
      return make("li", {}, [make("p", {}, "The card ending " + one.last4 + (one.expired ? ", expired" : "")), desk.button("Forget it", async function () {
        const answer = await desk.working(this, function () { return core.account.forgetCard(one.id); });
        if (answer) mine(answer.ok ? "That card is forgotten." : answer.error.message);
      }, { className: "link" })]);
    });
    const part = function (title, list, none) { return list.length || none ? make("section", { className: "own-part" }, [make("h2", {}, title), list.length ? make("ul", {}, list) : make("p", {}, none)]) : null; };
    const head = sheet(client.name ? "Hello, " + client.name.split(" ")[0] : "Your page", [
      make("p", { className: "lead" }, client.email),
      desk.button("Sign out", async function () { await core.account.out(); find("You’re signed out."); }, { className: "link" })
    ], [
      words ? say(words) : null,
      part("Coming up", coming, "Nothing yet."),
      make("p", { className: "doors" }, desk.anchor("Book a table", "index.html")),
      part("Past evenings", past), part("Receipts", receipts), part("Your cards", cards), about(client), desk.preview()
    ]);
    if (words) desk.aim(head);
  }

  /* What we know about them, theirs to change. */
  function about(client) {
    const field = function (id, words, type, complete, value) {
      return make("div", { className: "field" }, [make("label", { htmlFor: id }, words), make("input", { id: id, type: type, autocomplete: complete, value: value || "", maxLength: 80 })]);
    };
    const tick = function (id, words, on, key) {
      const input = make("input", { id: id, type: "checkbox", checked: !!on });
      if (key) input.dataset.key = key;
      return make("div", { className: "field agree" }, make("label", { htmlFor: id }, [input, make("span", { className: "tick" }), make("span", {}, words)]));
    };
    const likes = client.prefs || {}, word = make("p", { className: "kept", role: "status" }), save = make("button", { type: "submit", className: "line-button" }, "Save");
    const form = make("form", { noValidate: true, onsubmit: async function (event) {
      event.preventDefault();
      const get = function (id) { return form.querySelector("#" + id); }, prefs = {};
      form.querySelectorAll("[data-key]").forEach(function (one) { prefs[one.dataset.key] = one.checked; });
      const answer = await desk.working(save, function () { return core.account.save({ name: get("me-name").value.trim(), phone: get("me-phone").value.trim() || null, prefs: prefs, marketingOk: get("me-news").checked }); });
      if (answer) put(word, answer.ok ? "Saved." : answer.error.message);
    } }, [field("me-name", "Name", "text", "name", client.name), field("me-phone", "Phone (optional)", "tel", "tel", client.phone)].concat(
      (core.shop.owner && core.shop.owner.preferences || core.shop.preferences || []).map(function (one) { return tick("me-" + one.id, one.label.replace(/^Prefers/, "I prefer"), likes[one.id], one.id); }),
      [tick("me-news", "Email me about special evenings", client.marketingOk), save, word]));
    return make("section", { className: "own-part" }, [make("h2", {}, "About you"), form]);
  }

  // ---- the parts of the core, in our words

  function partPage(mark) {
    page();
    const inner = make("div", { className: "part-page" });
    face = make("div", { className: "recap" });
    fill(box, [make("section", { className: "details own" + (mark === "g" || mark === "c" ? " present given" : "") }, [mark === "g" || mark === "c" ? face : null, inner])]);
    const parts = core.parts;
    if (mark === "g") part = parts.purchase(inner, core.token("g"), { level: 1, text: { title_gift: "A gift card", show: "Show this at the host stand.", title_code: "Your code" }, on: function (what) { if (what === "loaded") showCard("g", inner); } });
    if (mark === "c") part = parts.gift(inner, { level: 1, text: { title: "Dinner, from {from}", worth: "{amount} at Damson", show: "Show this at the host stand when you ask for the bill." }, on: function (what) { if (what === "loaded") showCard("c", inner); } });
    if (mark === "p") part = parts.paylink(inner, { level: 1 });
    if (mark === "w") part = parts.wait(inner, { level: 1, onPick: function (slot, wait) {
      core.remember("again", { table: slot.resourceId, party: wait.partySize, at: core.time.parts(slot.start).minutes, date: desk.dateOf(slot.start) });
      location.href = "index.html";
    } });
    document.title = { g: "A gift card", c: "Your gift card", p: "Pay Damson", w: "The waiting list" }[mark] + ", Damson";
  }

  /* The card itself, beside what it says. One without an email goes from hand to hand: here is the page to send with it. */
  async function showCard(mark, inner) {
    const here = now, answer = mark === "g" ? await core.purchase.get(core.token("g")) : await core.gift.open(core.token("c"));
    if (here !== now || !answer.ok) return;
    if (mark === "c") return fill(face, [desk.giftCard(nameOf(answer.to), answer.balanceCents)]);
    const detail = answer.purchase.detail || {}, to = nameOf(detail.to);
    if (detail.amountCents) fill(face, [desk.giftCard(to, detail.amountCents)]);
    const card = (answer.vouchers || []).find(function (one) { return one.shown || one.code; });
    if (!card || inner.querySelector(".doors")) return;
    inner.append(make("p", { className: "doors" }, desk.anchor("See the page for " + (to || "the person who gets it"), "#c=" + (card.shown || card.code))));
  }
  function nameOf(person) { return typeof person === "string" ? person : person && person.name || ""; }

  // ---- which page

  async function enter(token) {
    const here = page();
    const answer = token ? await core.account.open(token) : { ok: false, error: { code: "sign_in" } };
    if (here !== now) return;
    history.replaceState({ link: "me" }, "");
    if (answer.ok) return mine();
    if (["server", "offline"].includes(answer.error.code)) return stuck(answer.error, function () { enter(token); });
    if (core.account.signedIn()) return mine();
    find("That link was used already, or it is too old. Ask for a new one.");
  }

  function open(mark, words) {
    if (mark === "m") return manage(core.token("m"), words);
    if (mark === "in") return enter(core.token("in"));
    if (["g", "c", "p", "w"].includes(mark)) return partPage(mark);
    return core.account.signedIn() ? mine(words) : find(words);
  }

  window.addEventListener("hashchange", function () {
    const mark = markIn(location.hash);
    if (!mark) return;
    core.token(mark === "in" ? "in" : mark);
    history.replaceState({ link: mark }, "");
    open(mark);
    window.scrollTo(0, 0);
  });
  window.addEventListener("popstate", function (event) {
    if (markIn(location.hash)) return;                      // a link was pressed: hashchange does it
    const state = event.state || {};
    if (state.link === "m" && table) { table.step = state.step || null; drawTable(); desk.aim(table.title); return; }
    open(state.link === "me" ? null : state.link);
  });

  (async function begin() {
    if (core.mode === "live") document.querySelector('.foot-links a[href="owner.html"]').remove();
    const mark = opened || (history.state && history.state.link) || null;
    const back = await core.pay.resume();
    if (mark) core.token(mark === "me" ? "in" : mark);
    history.replaceState({ link: mark }, "");
    let words = null;
    if (back && !(back.kept && back.kept.what === "link")) words = back.ok ? "Your card is saved." : back.error && back.error.message;
    if (mark === "m" && core.recall("word") === "moved") { core.remember("word", null); words = "It’s moved. Your hold moved with it."; }
    open(mark === "me" ? null : mark, words);
  })();
})();
