/* From a chosen table to a held one: the details, the card, the confirmation. The waiting list and the gift card walk
   the same steps.

   Book(core, desk, room) -> { step, covers, paint, details, wait, gift, leave, taken, move, start, overlay, mine }
   `room` is the page around it (app.js): what is chosen, and how to change it.

   Every step is an entry in the browser's history, so the phone's Back button closes a step and never the site.
   What was typed stays in the form until the page is left. */
(function (root) {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const MINUTE = 60000;

  root.Book = function (core, desk, room) {
    const make = desk.make, put = desk.put, money = core.money;
    const DEEP = { details: 1, pay: 2, done: 2, wait: 1, listed: 1, gift: 1, giftpay: 2, giftdone: 2 };
    const HELD = "damson-held";
    const booked = [];              // tables held in this visit, to show them on the plan as theirs
    let step = null;
    let part = null;                // the open payment step
    let idem = null, sent = null;   // one key for one request: sent twice, it is still one booking
    let held = null;                // { token, until, party, date, at, table, key }: kept for them while they pay
    let me = null;                  // someone signed in: { client, cards }
    let agreedTo = "";              // the terms that were on the page when they ticked the box
    let gone = false;               // the chosen table was taken while they typed
    let wanted = null;              // the evening they wait for

    // ---- steps and the Back button

    function covers() { return ["details", "pay", "done", "wait", "listed"].includes(step); }

    function enter(name) {
      history.scrollRestoration = "manual";                   // the browser would jump to where the page was before
      step = name;
      const deep = DEEP[name], at = history.state && history.state.deep;
      if (at === deep) history.replaceState({ step: name, deep: deep }, "");
      else history.pushState({ step: name, deep: deep }, "");
    }

    function endPart() { if (part) part.destroy(); part = null; }

    function shut() {
      const was = step;
      endPart();
      step = null; gone = false;
      history.scrollRestoration = "auto";
      if (!was) return;
      $("after").replaceChildren(); $("g-after").replaceChildren();
      room.paint();
      if (was.indexOf("gift") === 0) { $("buy-gift").focus({ preventScroll: true }); $("gift").scrollIntoView({ block: "center" }); }
      else room.back();
    }

    /* The page went on without this step (another table, another day): the entries it left behind go too. */
    function leave() {
      const deep = step && history.state && history.state.deep;
      endPart();
      step = null; gone = false;
      if (deep) history.go(-deep);
    }

    window.addEventListener("popstate", function (event) {
      const to = event.state && event.state.step, deep = event.state && event.state.deep;
      if (to === step && step) return;
      if (!to) return shut();
      if (step === "pay" && to === "details") { endPart(); step = "details"; room.paint(); stillYours(); return show($("details"), $("commit")); }
      if (step === "giftpay" && to === "gift") { endPart(); step = "gift"; paintGift(); return show($("present"), $("g-commit")); }
      if (to === "details" && !step && room.choice.table) return details(true);
      // A step that is over can not be opened again. Go on to the page underneath.
      if (step) shut();
      if (deep) history.go(-deep);
    });

    function show(section, focus, soft) {
      section.scrollIntoView({ block: "start", behavior: soft && !room.still() ? "smooth" : "auto" });
      if (focus) desk.aim(focus);
    }

    // ---- what was kept for them

    function keepHeld(next) {
      held = next;
      try { if (next) sessionStorage.setItem(HELD, JSON.stringify(next)); else sessionStorage.removeItem(HELD); } catch (err) { /* only lost on a reload */ }
    }
    function overlay(party, date) {
      return held && held.until > core.time.now() && held.party === party && held.date === date ? held : null;
    }
    /* Changed their mind: the first table goes back on the plan at once, not after eight minutes. */
    async function letGo() {
      const old = held;
      keepHeld(null);
      if (old && old.token && old.until > core.time.now()) await core.manage.cancel(old.token);
    }
    function stillYours() {
      const mine = overlay(room.choice.party, room.choice.date);
      put($("kept"), mine && mine.table === room.choice.table && mine.token ? desk.tableOf(mine.table).name + " is still yours for " + desk.minuteWords(desk.minutesTo(mine.until)) + "." : "");
    }

    // ---- the section "Your details"

    function paint() {
      const box = $("details");
      box.hidden = !covers();
      $("present").hidden = !(step && step.indexOf("gift") === 0);
      if (box.hidden) return;
      const isForm = step === "details" || step === "wait", isWait = step === "wait";
      $("form").hidden = !isForm;
      $("payment").hidden = step !== "pay";
      $("after").hidden = step !== "done" && step !== "listed";
      $("where").hidden = step !== "done";
      $("change").hidden = step === "done" || step === "listed" || step === "wait";
      box.classList.toggle("is-over", step === "done" || step === "listed");
      $("form").querySelectorAll("[data-only]").forEach(function (node) { node.hidden = node.dataset.only !== step; });
      if (step === "done" || step === "listed") return;
      put($("details-title"), isWait ? "If " + (desk.ahead(wanted.date) < 2 ? desk.dayWord(wanted.date) : desk.dayName(wanted.date)) + " opens up" : step === "pay" ? "Your card" : "Your details");
      const person = me && me.client, cards = (me && me.cards) || [];
      $("as").hidden = !person;
      $("known").hidden = $("keep").hidden = !!person;
      if (person) put($("as-who"), (isWait ? "We’ll write to " : "Booking as ") + (isWait ? person.email : person.name) + ".");
      if (isWait) {
        $("chosen").hidden = true;
        put($("wait-what"), "A table for " + desk.WORDS[wanted.party] + ", " + room.forDay(wanted.date).replace(/^on /, "") + ".");
        put($("commit"), "Email me if a table opens");
        return;
      }
      $("chosen").hidden = false;
      const choice = room.choice, table = desk.tableOf(choice.table), quote = room.quote();
      put($("recap-time"), room.clock(choice.at));
      put($("recap-table"), table.name + ", " + table.where);
      if ($("recap-look").dataset.id !== table.id) { $("recap-look").dataset.id = table.id; $("recap-look").replaceChildren(desk.look(table, 24, 14, table.plan.w > 90 ? 190 : 138)); }
      put($("recap-when"), room.whenWords() + ", " + desk.guests(choice.party));
      const said = quote.ok ? quote.policy.sentences : {};
      const terms = quote.ok ? [said.now, said.later, desk.lateWords(quote, room.start()) || said.cancel, "Your bank can take a few days to show that it’s gone."] : [quote.error.message];
      $("terms").replaceChildren.apply($("terms"), desk.lines(terms));
      if (agreedTo && agreedTo !== termsNow()) { $("f-agree").checked = false; agreedTo = ""; }   // other terms: read them again
      paintCards(cards);
      const card = chosenCard();
      put($("commit"), !card ? "Hold " + table.name.toLowerCase() + " with my card"
        : quote.ok && quote.holdWhen === "now" ? "Hold " + money(quote.holdCents) + " on the card ending " + card.last4 : "Hold " + table.name.toLowerCase() + " with the card ending " + card.last4);
    }

    function paintCards(cards) {
      const box = $("cards"), list = cards.filter(function (one) { return !one.expired; }).slice(0, 3);
      box.hidden = !list.length;
      const mark = JSON.stringify(list.map(function (one) { return one.id; }));
      if (box.dataset.mark === mark) return;
      box.dataset.mark = mark;
      const choices = list.map(function (card) { return [card.id, "The card ending " + card.last4 + (core.mode === "demo" ? " (sample)" : "")]; }).concat([["", "Another card"]]);
      $("card-list").replaceChildren.apply($("card-list"), choices.map(function (one, at) {
        const input = make("input", { type: "radio", name: "card", value: one[0], checked: at === 0 });
        return make("label", { className: "pick" }, [input, make("span", { className: "dot" }), make("span", {}, one[1])]);
      }));
    }
    function chosenCard() {
      const picked = $("card-list").querySelector(":checked");
      return me && picked && picked.value ? me.cards.find(function (one) { return one.id === picked.value; }) || null : null;
    }

    function details(quiet) {
      enter("details"); gone = false;
      complain("");
      room.paint(); stillYours(); recallMe();
      core.parts.load();                                      // so that the card step opens at once
      show($("details"), quiet ? null : me ? $("f-note") : $("f-name").value && $("f-email").value ? $("f-note") : $("f-name"), !quiet);
    }

    // ---- who they are

    /* Contact details stay on this device only for someone who ticked the box. */
    function recallMe() {
      const kept = core.recall("me");
      if (!kept) return;
      [["f-name", kept.name], ["f-email", kept.email], ["f-phone", kept.phone], ["g-name", kept.name], ["g-email", kept.email]].forEach(function (one) { if (!$(one[0]).value) $(one[0]).value = one[1] || ""; });
      $("f-keep").checked = true;
    }
    function rememberMe() {
      const kept = $("f-keep").checked ? { name: $("f-name").value.trim(), email: $("f-email").value.trim(), phone: $("f-phone").value.trim() } : null;
      if (!me) core.remember("me", kept, { personal: true });
    }
    async function whoIsIt() {
      me = null;
      if (core.account.signedIn()) {
        const answer = await core.account.me();
        if (answer.ok) me = answer;
      }
      if (covers()) paint();
      return me;
    }

    // ---- the form, and what is wrong with it

    function wrong(id, text) {
      const field = $(id), line = $(id.replace("-", "-e-"));
      line.hidden = !text; put(line, text || "");
      if (text) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
      return text ? id : null;
    }
    const isEmail = function (text) { return /^\S+@\S+\.\S{2,}$/.test(text); };
    function value(id) { return $(id).value.trim(); }
    function firstWrong(list) {
      const bad = list.filter(Boolean)[0];
      if (bad) $(bad).focus();
      return !bad;
    }
    function check() {
      const phone = value("f-phone"), isWait = step === "wait";
      return firstWrong([
        !me && wrong("f-name", value("f-name") ? "" : isWait ? "Please give a name." : "Please give a name for the table."),
        !me && wrong("f-email", isEmail(value("f-email")) ? "" : value("f-email") ? "That email looks incomplete." : isWait ? "We need an email to tell you." : "We need an email for the confirmation."),
        !me && !isWait && wrong("f-phone", !phone || phone.replace(/\D/g, "").length >= 10 ? "" : "That number looks too short. You can leave it empty."),
        !isWait && wrong("f-agree", $("f-agree").checked ? "" : "Please read the hold terms and tick the box.")
      ]);
    }

    /* What went wrong, above the button it is about, with the way on. */
    function complain(text, ways, where) {
      const at = where || "problem";
      $(at).hidden = !text;
      put($(at + "-text"), text || "");
      $(at + "-ways").replaceChildren.apply($(at + "-ways"), ways || []);
      if (text) $(at).scrollIntoView({ block: "nearest", behavior: room.still() ? "auto" : "smooth" });
    }
    function way(words, act) { return desk.button(words, act, { className: "way" }); }
    function toRoom(words) { return way(words, function () { leave(); room.drop(); room.reload(); room.back(); }); }

    async function send(event) {
      event.preventDefault();
      if ($("commit").getAttribute("aria-disabled") === "true") return;
      complain(""); put($("kept"), "");
      if (!check()) return;
      if (room.offline()) return complain("You’re offline. What you typed stays here. Press the button again when you’re back.");
      if (step === "wait") return sendWait();
      const choice = Object.assign({}, room.choice), card = chosenCard(), note = value("f-note");
      const request = {
        lines: room.LINES, partySize: choice.party, slot: { start: room.start(), resourceId: choice.table },
        answers: note ? { note: note } : {}, agreed: true
      };
      if (card) request.cardId = card.id;
      if (!me) request.client = { name: value("f-name"), email: value("f-email"), phone: value("f-phone") || null };
      const key = JSON.stringify(request);
      const answer = await desk.working($("commit"), async function () {
        if (held && (held.key !== key || sent !== key)) await letGo();   // after a reload the first one is still pending
        const mark = { token: null, until: core.time.now() + core.shop.booking.holdMinutes * MINUTE, party: choice.party, date: choice.date, at: choice.at, table: choice.table, key: key };
        if (!held) held = mark;                               // on the plan the table stays theirs while we ask
        for (let again = 0; ; again += 1) {
          if (sent !== key) { idem = core.idem(); sent = key; }
          const result = await core.book.start(Object.assign({ idem: idem }, request));
          // The same request after its eight minutes ran out: that booking is over, this is a new one.
          if (result.ok && ["expired", "cancelled"].includes(result.booking.status) && !again) { sent = null; held = mark; continue; }
          if (result.ok) keepHeld(Object.assign(mark, { until: held.token ? held.until : mark.until, token: result.token }));
          return result;
        }
      });
      if (!answer) return;
      if (step !== "details") return;                         // they went back while we asked; it is kept for them
      if (!answer.ok) { keepHeld(null); return refuse(answer.error, card); }
      rememberMe();
      if (answer.payment) return openPay(answer.payment);
      done(answer);
    }

    /* Every refusal by its name, with the next step. What was typed stays. */
    function refuse(error, card) {
      const code = error.code, phone = function () { return desk.phone(); };
      if (code !== "server" && code !== "offline") sent = null;          // those two may have arrived: ask again with the same key
      if (code === "slot_taken" || code === "sold_out") return taken(error);
      if (["closed", "too_soon", "too_far", "full", "out_of_area"].includes(code)) return complain(error.message, [toRoom("See other times")]);
      if (code === "payment_failed" || code === "needs_action") {
        if (card) { $("card-list").querySelector('[value=""]').checked = true; paint(); }
        return complain(code === "needs_action" ? "Your bank wants to check it’s you. That can’t be done with a saved card, so press the button and use the card step."
          : "The bank refused the hold" + (card ? " on the card ending " + card.last4 : "") + ". Nothing was held and nothing was charged. Press the button to use another card.");
      }
      if (code === "sign_in") { whoIsIt(); return complain("You were signed out. Fill in your name and email, and press the button again."); }
      if (code === "server") return complain("We couldn’t reach the book. Nothing was held. Press the button again, or call us.", [phone()]);
      if (code === "rate_limited") return complain(error.message, [phone()]);
      const field = { name: "f-name", email: "f-email", phone: "f-phone", note: "f-note", agreed: "f-agree" }[String(error.field || "").split(".").pop()];
      if (field && !me && field !== "f-note") { wrong(field, error.message); return $(field).focus(); }
      complain(error.message, [phone()]);
    }

    /* Someone else was quicker. The nearest thing to what they wanted comes first. */
    async function taken(error) {
      if (gone) return;
      gone = true;
      const choice = Object.assign({}, room.choice), table = desk.tableOf(choice.table), time = room.clock(choice.at);
      const first = "Someone just took " + table.name.toLowerCase() + " at " + time + ".";
      complain(first);
      const now = await room.fresh();
      if (step !== "details" || room.choice.table !== choice.table) return;
      const free = ((now.free || {})[choice.at] || []).filter(function (id) { return id !== choice.table; });
      const near = free.map(desk.tableOf).find(function (one) { return one.where === table.where; }) || desk.tableOf(room.bestAt(now, choice.at));
      if (near && near.id !== choice.table) {
        return complain(first + " " + near.name + ", " + (near.where === table.where ? "also " : "") + near.where + ", is free then.", [
          way("Take " + near.name.toLowerCase(), function () { change(choice.date, choice.at, near.id); }), toRoom("See other times")]);
      }
      let next = (error && (error.next || error.slots)) || [];
      if (!next.length) { const found = await core.next({ lines: room.LINES, partySize: choice.party, count: 3 }); next = (found.ok && found.slots) || []; }
      if (step !== "details" || room.choice.table !== choice.table) return;
      complain(first + (next.length ? " These are free:" : " Nothing else is free in the next two weeks."), next.slice(0, 3).map(function (slot) {
        const one = desk.tableOf(slot.resourceId);
        return way(desk.whenOf(slot.start) + ", " + one.name.toLowerCase(), function () { change(desk.dateOf(slot.start), room.minutes(slot.start), one.id); });
      }).concat(toRoom("See the room")));
    }

    /* Another table or time without leaving the form. */
    function change(date, at, table) {
      gone = false;
      complain("");
      room.set(date, at, table);
      desk.aim($("f-agree").checked ? $("commit") : $("f-agree"));
    }

    // ---- the card

    function openPay(payment, words) {
      const choice = room.choice, table = desk.tableOf(choice.table), key = held;
      enter("pay");
      room.paint();
      endPart();
      const mine = part = desk.pay($("payment"), payment, "booking", { table: table, until: key.until, token: key.token });
      if (words) $("payment").prepend(make("p", { className: "word", role: "status" }, words));
      show($("details"));
      mine.promise.then(function (result) {
        if (!result || part !== mine) return;
        if (result.ok) return done(Object.assign({ token: key.token }, result));
        endPart();
        step = "details"; sent = null;
        keepHeld(null);
        history.back();
        room.paint();
        const code = result.error.code;
        if (code === "slot_taken") return taken(result.error);
        complain(code === "expired" ? "The " + core.shop.booking.holdMinutes + " minutes ran out, so " + table.name.toLowerCase() + " went back on the plan. Nothing was held. Press the button to take it again."
          : code === "payment_failed" ? "The bank refused the hold too many times. Nothing was held and nothing was charged. Press the button to start again, or call us." : result.error.message, [desk.phone()]);
        room.reload();
      });
    }

    /* Back from the bank's own page, or a reload in the middle of paying. */
    async function start() {
      const back = await core.pay.resume();
      try { held = JSON.parse(sessionStorage.getItem(HELD)); } catch (err) { held = null; }
      if (held && !(held.until > core.time.now())) keepHeld(null);
      whoIsIt();
      if (history.state && history.state.step) history.replaceState(null, "");
      if (!back) return false;
      const kept = back.kept || {};
      if (kept.what === "gift") {
        if (back.ok) giftDone(Object.assign({ token: kept.token }, back));
        else if (back.payment) { enter("gift"); openGiftPay(back.payment, kept.token, back.error.message); }
        return true;
      }
      if (back.ok) { done(Object.assign({ token: kept.token }, back)); return true; }
      if (!back.payment || !held) { room.say(back.error.message); return false; }
      await room.set(held.date, held.at, held.table, held.party);
      enter("details");
      openPay(back.payment, "The hold wasn’t finished. " + desk.tableOf(held.table).name + " is still yours for " + desk.minuteWords(desk.minutesTo(held.until)) + ".");
      return true;
    }

    // ---- held

    function done(result) {
      const booking = result.booking, table = desk.tableOf(booking.resourceId), link = "account.html#m=" + result.token;
      const quote = booking.quote, waits = result.status === "processing";
      endPart();
      keepHeld(null); sent = null; agreedTo = ""; $("f-agree").checked = false; $("f-note").value = "";
      booked.push({ table: booking.resourceId, start: booking.start, date: desk.dateOf(booking.start), at: room.minutes(booking.start) });
      enter("done");
      put($("details-title"), waits ? "Almost there." : "We’re holding " + table.name.toLowerCase() + ".");
      put($("recap-time"), desk.bare(booking.start));
      put($("recap-table"), table.name + ", " + table.where);
      put($("recap-when"), desk.dayName(desk.dateOf(booking.start)) + " at " + core.time.label(booking.start, "time") + ", " + desk.guests(booking.partySize));
      $("chosen").hidden = false;
      const by = quote.policy.cancelBy;
      $("after").replaceChildren.apply($("after"), [
        make("div", { className: "next-words" }, desk.lines([
          waits ? "Your bank is still working on it. We’ll email you when it’s done." : core.mode === "live" ? "We’ll email you the details." : null,
          desk.holdWords(quote) + " When you arrive, we let it go.",
          by > core.time.now() ? "Cancel free until " + desk.untilWords(by, booking.start) + "." : null,
          core.shop.sayings.parking
        ])),
        make("p", { className: "doors" }, [desk.calendar(booking), desk.anchor("Move or cancel", link), desk.directions()]),
        make("p", { className: "small" }, "Booking " + booking.ref + ", under " + booking.contact.firstName + "."),
        desk.wouldEmail(link), desk.preview()
      ].filter(Boolean));
      $("where").replaceChildren(desk.look(table, 20, 14, 176));
      room.drop();
      room.reload();
      show($("details"), $("details-title"));
    }

    // ---- nothing left: the waiting list

    function wait(choice) {
      wanted = { party: choice.party, date: choice.date };
      enter("wait");
      complain("");
      room.paint(); recallMe();
      show($("details"), me ? $("commit") : $("f-name").value ? $("f-email") : $("f-name"));
    }

    async function sendWait() {
      const request = { lines: room.LINES, partySize: wanted.party, date: wanted.date };
      if (!me) request.client = { name: value("f-name"), email: value("f-email") };
      const key = JSON.stringify(request), day = desk.dayWord(wanted.date);
      if (sent !== key) { idem = core.idem(); sent = key; }
      const answer = await desk.working($("commit"), function () { return core.wait.join(Object.assign({ idem: idem }, request)); });
      if (!answer || step !== "wait") return;
      if (!answer.ok) {
        const slots = answer.error.slots || [];
        if (!slots.length) return complain(answer.error.code === "server" ? "We couldn’t reach the book. Press the button again, or call us." : answer.error.message, [desk.phone()]);
        room.truth();
        return complain("There is a table after all. You can have it now:", slots.slice(0, 3).map(function (slot) {
          return way(desk.whenOf(slot.start) + ", " + desk.tableOf(slot.resourceId).name.toLowerCase(), async function () {
            const date = desk.dateOf(slot.start), at = room.minutes(slot.start);
            await room.set(date, at, slot.resourceId, wanted.party);
            details();
          });
        }));
      }
      rememberMe(); sent = null;
      enter("listed");
      room.paint();
      const link = "account.html#w=" + answer.token;
      put($("details-title"), "You’re on the list.");
      $("chosen").hidden = true;
      $("after").replaceChildren.apply($("after"), [
        make("div", { className: "next-words" }, desk.lines(["If a table for " + desk.WORDS[wanted.party] + " opens " + (desk.ahead(wanted.date) < 2 ? day : "on " + day) + ", we email you once, with a link to take it.", "It isn’t a booking yet. The six stools at the bar are for walk-ins."])),
        make("p", { className: "doors" }, desk.anchor("See your place, or leave the list", link)),
        desk.wouldEmail(link), desk.preview()
      ].filter(Boolean));
      show($("details"), $("details-title"));
    }

    // ---- a gift card

    function gift(cents) {
      enter("gift");
      $("g-amount").value = String(cents / 100);
      complain("", null, "g-problem");
      paintGift(); recallMe();
      if (me) { $("g-name").value = $("g-name").value || me.client.name || ""; $("g-email").value = $("g-email").value || me.client.email || ""; }
      core.parts.load();
      show($("present"), $("g-to"));
    }
    function giftCents() { return Math.round(parseFloat(value("g-amount").replace(/[$,\s]/g, "")) * 100) || 0; }
    function paintGift() {
      paint();
      $("g-form").hidden = step !== "gift";
      $("g-payment").hidden = step !== "giftpay";
      $("g-after").hidden = step !== "giftdone";
      $("present").classList.toggle("is-over", step === "giftdone");
      if (step === "giftdone") return;
      put($("present-title"), step === "giftpay" ? "Your card" : "A gift card");
      const cents = giftCents(), rules = core.shop.gift, fits = cents >= rules.minCents && cents <= rules.maxCents;
      put($("g-face"), fits ? money(cents) : "Damson");
      put($("g-face-to"), value("g-to") ? "For " + value("g-to") : "Dinner for someone");
      put($("g-commit"), fits ? "Go on to pay " + money(cents) : "Go on to pay");
    }
    async function sendGift(event) {
      event.preventDefault();
      complain("", null, "g-problem");
      const cents = giftCents(), rules = core.shop.gift, to = value("g-to-email");
      const ok = firstWrong([
        wrong("g-amount", cents >= rules.minCents && cents <= rules.maxCents ? "" : "From " + money(rules.minCents) + " to " + money(rules.maxCents) + ", please."),
        wrong("g-to", value("g-to") ? "" : "Who is it for?"),
        wrong("g-to-email", !to && value("g-day") ? "To send it on a day, we need their email." : to && !isEmail(to) ? "That email looks incomplete." : ""),
        wrong("g-name", value("g-name") ? "" : "Please give your name, so they know who it’s from."),
        wrong("g-email", isEmail(value("g-email")) ? "" : "We need your email for the receipt.")
      ]);
      if (!ok) return;
      if (room.offline()) return complain("You’re offline. What you typed stays here. Press the button again when you’re back.", null, "g-problem");
      const request = { amountCents: cents, to: { name: value("g-to"), email: to || null }, from: { name: value("g-name"), email: value("g-email") }, design: rules.designs[0].id };
      if (value("g-message")) request.message = value("g-message");
      if (value("g-day")) request.deliverAt = core.time.toMs(value("g-day"), 9 * 60);
      const key = JSON.stringify(request);
      if (sent !== key) { idem = core.idem(); sent = key; }
      const answer = await desk.working($("g-commit"), function () { return core.gift.start(Object.assign({ idem: idem }, request)); });
      if (!answer || step !== "gift") return;
      if (answer.ok) return answer.payment ? openGiftPay(answer.payment, answer.token) : giftDone(answer);
      const at = String(answer.error.field || "");
      const field = { "to.email": "g-to-email", "to.name": "g-to", "from.email": "g-email", "from.name": "g-name", amountCents: "g-amount", message: "g-message", deliverAt: "g-day" }[at];
      if (field) { wrong(field, answer.error.message); return $(field).focus(); }
      if (answer.error.code !== "server") sent = null;
      complain(answer.error.code === "server" ? "We couldn’t reach the shop. Nothing was charged. Press the button again." : answer.error.message, [desk.phone()], "g-problem");
    }
    function openGiftPay(payment, token, words) {
      enter("giftpay");
      endPart();
      const mine = part = desk.pay($("g-payment"), payment, "gift", { token: token });
      if (words) $("g-payment").prepend(make("p", { className: "word", role: "status" }, words));
      paintGift();
      show($("present"));
      mine.promise.then(function (result) {
        if (!result || part !== mine) return;
        if (result.ok) return giftDone(Object.assign({ token: token }, result));
        endPart();
        step = "gift"; sent = null;
        history.back();
        paintGift();
        complain("That payment can’t be finished any more, and nothing was charged. Press the button to start again.", [desk.phone()], "g-problem");
      });
    }
    function giftDone(result) {
      const detail = result.purchase.detail || {}, to = detail.to || {}, link = "account.html#g=" + result.token;
      endPart();
      sent = null;
      enter("giftdone");
      paintGift();
      const later = detail.deliverAt && detail.deliverAt > core.time.now();
      put($("present-title"), to.email ? later ? "It’s ready to go to " + to.name + "." : "It’s on its way to " + to.name + "." : "It’s ready to give.");
      $("g-after").replaceChildren.apply($("g-after"), [
        make("div", { className: "next-words" }, desk.lines([
          money(detail.amountCents) + " is paid.",
          to.email ? (later ? "We email it on " + core.time.label(detail.deliverAt, "day") + "." : "We email it to " + to.name + " now, with your name and your message.") : "Open it to print it, or to show the code.",
          core.shop.sayings.gift
        ])),
        make("p", { className: "doors" }, desk.anchor(to.email ? "See your receipt" : "Open the gift card", link)),
        desk.preview()
      ].filter(Boolean));
      ["g-to", "g-to-email", "g-message", "g-day"].forEach(function (id) { $(id).value = ""; });
      show($("present"), $("present-title"));
    }

    // ---- moving a table that is held already

    async function move(token) {
      const choice = room.choice;
      const answer = await desk.working($("hold"), function () { return core.manage.move(token, { start: room.start(), resourceId: choice.table }); });
      if (!answer) return null;
      if (answer.ok) { core.remember("word", "moved"); location.href = "account.html#m=" + token; }
      return answer;
    }

    // ---- listening

    $("form").addEventListener("submit", send);
    $("form").addEventListener("input", function (event) { if (event.target.id && $(event.target.id.replace("-", "-e-"))) wrong(event.target.id, ""); });
    $("form").addEventListener("change", function (event) {
      if (event.target.name === "card") paint();
      if (event.target.id === "f-agree") agreedTo = event.target.checked ? termsNow() : "";
    });
    function termsNow() { return Array.from($("terms").children, function (one) { return one.textContent; }).join(" "); }
    $("out").addEventListener("click", async function () { await core.account.out(); await whoIsIt(); $("f-name").focus(); });
    $("change").addEventListener("click", function (event) { event.preventDefault(); if (history.state && history.state.deep) history.go(-history.state.deep); });
    $("g-form").addEventListener("submit", sendGift);
    $("g-form").addEventListener("input", function (event) { if (event.target.id) wrong(event.target.id, ""); paintGift(); });
    $("g-close").addEventListener("click", function () { if (history.state && history.state.deep) history.go(-history.state.deep); });
    core.on("account", function () { if (!!me !== core.account.signedIn()) whoIsIt(); });

    return {
      step: function () { return step; }, covers: covers, paint: paint, details: details, wait: wait, gift: gift, leave: leave, taken: taken, move: move, start: start,
      overlay: overlay, mine: function (date) { return booked.filter(function (one) { return one.date === date; }); }, whoIsIt: whoIsIt
    };
  };
})(window);
