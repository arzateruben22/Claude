/* What opens over the first screen: the services, the days, and the forms for a chair, the waiting list, five cuts and
   a gift card, each up to the money and past it. app.js hands in what they need. The choice stays its one object, so a
   sheet and the page can not disagree.

   A time is held from the moment the form is sent. Closing the sheet, or going back and changing something, lets it go
   again, so nobody blocks a chair with a form they gave up on. */
window.LayoverSheets = function (page) {
  "use strict";

  const core = page.core, S = page.shared, choice = page.choice, seen = page.seen;
  const make = S.make, typed = S.typed, field = S.field, said = S.said, person = S.person, short = S.short;
  const MINUTE = 60000;
  const dialog = document.getElementById("sheet");
  const sheet = S.makeSheet(dialog, function () { return document.getElementById("take"); });
  const close = sheet.close;

  // ---------------------------------------------------------------- the lists

  function services() {
    sheet.open("list", function (place) {
      const list = make("ul", "picks");
      core.shop.services.filter(function (one) { return !one.hidden; }).forEach(function (one) {
        const row = make("li");
        const button = S.button("pick", null, function () { close(); page.setService(one.id); });
        button.style.setProperty("--n", one.minutes / 20);
        if (one.id === choice.serviceId) button.setAttribute("aria-current", "true");
        const bar = make("span", "pick__bar");
        bar.setAttribute("aria-hidden", "true");
        button.append(bar, make("b", "", one.name), make("span", "pick__time", S.lasts(one.minutes)), make("span", "pick__price", core.money(one.priceCents)));
        row.append(button);
        list.append(row);
      });
      place.append(sheet.head("What do you need?"), list);
    });
  }

  async function days() {
    const list = make("ul", "picks picks--days");
    sheet.open("list", function (place) { place.append(sheet.head(seen.moving ? "Move it to" : "Pick a day"), list); });
    const mine = sheet.turn;
    const dates = page.openDays(core.shop.booking.horizonDays + 1);
    const rows = dates.map(function (date) {
      const row = make("li");
      const hours = window.CoreEngine.hoursOn(core.shop, date).map(page.rangeText).join(", ");
      const state = make("span", "pick__price", hours);
      const button = S.button("pick", null, function () { close(); page.setDay(date); });
      if (date === choice.date) button.setAttribute("aria-current", "true");
      button.append(make("b", "", S.isToday(date) ? "Today" : S.dayName(date)), state);
      row.append(button);
      list.append(row);
      return state;
    });
    // The hours stand there at once. Which days are full comes a moment later.
    const answer = await core.days({ lines: page.lines(), count: core.shop.booking.horizonDays + 1 });
    if (mine !== sheet.turn || !answer.ok) return;
    answer.days.forEach(function (one) {
      const i = dates.indexOf(one.date);
      if (i >= 0 && (one.reason === "full" || (one.open && one.left === 0))) rows[i].textContent = "Full";
    });
  }

  // ---------------------------------------------------------------- who is signed in

  /* Asked for when the page opens, so that the sheet does not wait for it. */
  let me = null;
  async function whoIsIt() {
    if (!core.account.signedIn()) { me = null; return null; }
    const answer = await core.account.me();
    me = answer.ok ? answer : null;
    // For the forms that ask even someone who is signed in: who a gift card is from.
    if (me) ["name", "email"].forEach(function (one) { if (!typed[one]) typed[one] = me.client[one] || ""; });
    return me;
  }
  core.ready().then(whoIsIt, function () {});
  core.on("account", whoIsIt);

  function creditFor(serviceId) {
    const one = me && (me.credits || []).find(function (credit) { return credit.serviceId === serviceId && credit.left > 0; });
    return one || null;
  }
  function cardOf() { return (me && (me.cards || []).find(function (one) { return !one.expired; })) || null; }

  // ---------------------------------------------------------------- the terms

  /* The policy in the shop's own words, with every number from the quote. */
  function terms(quote, slot) {
    const policy = quote.policy;
    if (policy.type !== "card" || quote.dueNowCents) return [policy.sentences.now, policy.sentences.later, policy.sentences.cancel].filter(Boolean);
    const due = quote.dueLaterCents ? "you pay " + core.money(quote.dueLaterCents) + " at the shop." : "";
    const paid = quote.creditUsed ? "One of your paid cuts is used" : quote.giftCents ? core.money(quote.giftCents) + " comes off your gift card" : "";
    const start = S.dayName(S.dateOf(slot.start)), until = policy.cancelBy || slot.start;
    const day = S.dayName(S.dateOf(until));
    const out = ["Nothing is charged today. " + (paid ? paid + (due ? ", and " + due : ".") : due.charAt(0).toUpperCase() + due.slice(1))];
    if (policy.noShowFeeCents) out.push("Your card holds the chair. If you don't show, it is charged " + core.money(policy.noShowFeeCents) + (quote.creditUsed ? " and the paid cut is used up." : "."));
    out.push("Cancel or move any time before " + (day !== start ? day + ", " : "") + S.full(until) + ", free.");
    if (policy.lateFeeCents) out.push("After that it is " + core.money(policy.lateFeeCents) + ".");
    return out;
  }
  function asSentences(list) { return { now: list[0], later: list.slice(1, -1).join(" "), cancel: list[list.length - 1] }; }

  // ---------------------------------------------------------------- the chair

  let attempt = null;     // one try to book: { key, idem, token, payment, booking, until }

  /* Lets the time go that this form holds. */
  async function letGo() {
    const old = attempt;
    attempt = null;
    if (old && old.token) {
      const answer = await core.manage.cancel(old.token);
      if (!answer.ok) await core.manage.cancel(old.token);   // once more. After that the hold runs out by itself
    }
    seen.held = false;
  }

  /* Two stops on that barber's line: You, then Card. */
  async function booking() {
    if (core.account.signedIn() && !me) await whoIsIt();
    if (!choice.slot) return;
    let quote = null;
    let asked = 0;
    sheet.open("booking", draw, {
      carry: sheet.isOpen() ? null : document.querySelector("#time .time__signs"),
      closed: function () { seen.still = false; letGo().then(function () { page.look("clock"); }); }
    });

    function draw(place) {
      seen.still = true;
      const slot = choice.slot;
      const barber = person(slot.resourceId);
      const below = make("p", "sheet__sum");
      const form = make("form", "legs");
      const you = make("section", "leg is-now");
      const card = make("section", "leg");
      const rules = make("div", "terms");
      const send = S.sendButton("Agree and continue");
      const saved = cardOf();
      let useSaved = !!saved;
      place.style.setProperty("--c", barber.color);
      place.append(sheet.head([barber.name + ", " + S.dayWord(choice.date) + " at ", make("span", "sheet__time", short(slot.start))], below), form);
      form.noValidate = true;

      you.append(make("h3", "", "You"));
      if (me) you.append(knownAs());
      else {
        you.append(S.nameField(),
          S.emailField("Your confirmation and the link to move or cancel go here."),
          field("phone", "Mobile (optional)", { type: "tel", inputMode: "tel", autocomplete: "tel", max: 20, hint: "Only used if we need to reach you about " + (S.isToday(choice.date) ? "today." : "that day.") }),
          S.keepBox(), signInLine());
      }
      you.append(field("note", "Anything " + barber.name + " should know? (optional)", { max: 500, enter: "done" }));
      const extras = addOns(show);
      if (extras) you.append(extras);
      you.append(giftBox());
      card.append(make("h3", "", "Card"));
      if (saved) {
        card.classList.add("is-now");
        card.append(whichCard(), rules, send);
      } else {
        card.append(make("p", "", "Saved to hold the chair. Nothing is charged today."));
        you.append(rules, send);
      }
      form.append(you, card);
      show();
      form.addEventListener("submit", function (event) { event.preventDefault(); start(); });

      function knownAs() {
        const line = make("p", "leg__me", [me.client.name, me.client.email].filter(Boolean).join(", ") + ". ");
        line.append(S.button("text-button", "Not you?", async function () { await core.account.out(); me = null; booking(); }));
        return line;
      }
      function signInLine() {
        const line = make("p", "leg__sign", "Paid ahead, or saved a card here? ");
        const go = S.link("", "Sign in", "account.html");
        // They come back to this same time.
        go.addEventListener("click", function () { core.remember("again", { serviceId: choice.serviceId, options: choice.options, slot: plain(choice.slot), open: true }); });
        line.append(go);
        return line;
      }
      function whichCard() {
        const box = make("fieldset", "cards");
        box.append(make("legend", "vh", "Which card"));
        [[S.cardWords(saved), true], ["Another card", false]].forEach(function (one) {
          const row = make("label", "tick");
          const input = make("input");
          input.type = "radio";
          input.name = "card";
          input.checked = one[1];
          input.addEventListener("change", function () { useSaved = one[1]; words(); });
          row.append(input, make("span", "", one[0]));
          box.append(row);
        });
        return box;
      }
      function words() { send.textContent = useSaved ? "Book it" : "Agree and continue"; }

      /* A gift card stays folded away until someone has one. */
      function giftBox() {
        const box = make("div", "giftbox");
        if (creditFor(choice.serviceId)) return box;
        const open = S.button("text-button", "Use a gift card", function () { fold(true); box.querySelector("input").focus(); });
        const result = make("p", "giftbox__on");
        result.setAttribute("role", "status");
        fold(!!typed.giftCode);
        return box;
        function fold(isOpen) {
          if (!isOpen) { box.replaceChildren(open); return; }
          const code = field("giftCode", "Gift card code", { max: 40, plain: true, enter: "done" });
          const input = code.querySelector("input");
          const use = S.button("button button--small", "Use it", function () { tryCard(use, code); });
          input.addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); use.click(); } });
          input.addEventListener("input", function () { if (typed.gift) { typed.gift = ""; result.textContent = ""; show(); } });
          box.replaceChildren(code, use, result);
        }
        async function tryCard(use, code) {
          if (!said("giftCode")) { typed.gift = ""; S.wrong(code, "Type the code from the card."); return; }
          const answer = await S.working(use, function () { return core.quote(request(said("giftCode"))); });
          if (!answer || !code.isConnected) return;
          if (!answer.ok) { typed.gift = ""; S.wrong(code, S.errorWords(answer.error)); show(); return; }
          typed.gift = said("giftCode");
          result.textContent = core.money(answer.giftCents) + " comes off the card.";
          show();
        }
      }

      function request(giftCode) {
        return Object.assign({ kind: "booking", lines: page.lines(), slot: plain(choice.slot) }, creditFor(choice.serviceId) ? { useCredit: true } : giftCode ? { giftCode: giftCode } : {});
      }

      /* The total follows the add-ons at once. What a gift card or a paid cut takes off comes from the shop a moment later. */
      async function show() {
        const mine = asked += 1;
        const credit = creditFor(choice.serviceId);
        words();
        paint(core.local.quote({ kind: "booking", lines: page.lines(), slot: plain(choice.slot) }));
        if (!credit && !typed.gift) return;
        const exact = await core.quote(request(typed.gift));
        if (mine === asked && form.isConnected) paint(exact, credit);
      }
      function paint(answer, credit) {
        if (!answer.ok) return;
        quote = answer;
        const cost = credit && answer.creditUsed ? "Uses 1 of your " + credit.left + " left" + (answer.dueLaterCents ? ", and " + core.money(answer.dueLaterCents) : "") : core.money(answer.totalCents);
        below.textContent = page.serviceWords() + ". " + cost + ". Out by " + short(choice.slot.end) + ".";
        rules.replaceChildren.apply(rules, terms(answer, choice.slot).map(function (words) { return make("p", "", words); }));
      }

      // ---- sending it

      async function start() {
        S.clearRefusal(form);
        if (!me && !S.check(form, ["name", "email"])) return;
        const wanted = Object.assign(request(typed.gift), { note: said("note") || undefined });
        delete wanted.kind;
        if (!me) wanted.client = { name: said("name"), email: said("email"), phone: said("phone") || undefined };
        if (useSaved) wanted.cardId = saved.id;
        const key = JSON.stringify(wanted);
        const answer = await S.working(send, async function () {
          if (attempt && attempt.key !== key) await letGo();
          if (!attempt) attempt = { key: key, idem: core.idem() };
          seen.held = true;
          return core.book.start(Object.assign({ agreed: true, idem: attempt.idem }, wanted));
        });
        if (!answer) return;
        if (!form.isConnected || (answer.ok && !attempt)) { if (answer.ok && answer.token) core.manage.cancel(answer.token); return; }   // closed in the meantime
        if (!answer.ok) { refused(answer.error); return; }
        if (answer.booking.status === "expired") { refused({ code: "expired" }); return; }
        if (!answer.payment) { finish(answer.booking, answer.token); return; }
        Object.assign(attempt, { token: answer.token, payment: answer.payment, booking: answer.booking, until: attempt.until || core.time.now() + core.shop.booking.holdMinutes * MINUTE });
        payment();
      }

      /* What was typed stays, whatever came back. */
      async function refused(error) {
        if (!["server", "offline"].includes(error.code)) attempt = null;   // the same try may be sent again after those two
        seen.held = false;
        const box = S.boxOf(form, { giftCode: "giftCode", "client.email": "email", "client.name": "name", "client.phone": "phone", note: "note" }[error.field] || "-");
        if (["slot_taken", "too_soon", "closed", "too_far", "conflict"].includes(error.code)) { taken(form, error); return; }
        if (error.code === "sign_in") { me = null; await core.account.out(); await booking(); S.refuse(dialog.querySelector("form"), S.errorWords(error)); return; }
        if (["gift_invalid", "gift_empty", "code_invalid"].includes(error.code) && S.boxOf(form, "giftCode")) {
          typed.gift = "";
          show();
          S.wrong(S.boxOf(form, "giftCode"), S.errorWords(error));
          S.boxOf(form, "giftCode").querySelector("input").focus();
          return;
        }
        if (error.code === "no_credit") { await whoIsIt(); await booking(); S.refuse(dialog.querySelector("form"), "That paid cut was just used. The price is back in."); return; }
        if (["payment_failed", "needs_action"].includes(error.code) && useSaved) {
          card.querySelectorAll("input")[1].checked = true;
          useSaved = false;
          words();
          S.refuse(form, error.code === "needs_action" ? "Your bank wants to check this one with you. Go on and approve it there." : "That card didn't go through, so nothing was charged. Go on with another card.");
          return;
        }
        if (box) { S.wrong(box, S.errorWords(error)); box.querySelector("input").focus(); return; }
        S.refuse(form, S.errorWords(error));
      }

      // ---- the card

      function payment() {
        const now = attempt;
        const place = make("div", "leg__pay");
        const known = make("div", "leg__sum");
        const who = make("p", "", now.booking.contact.name || said("name"));
        known.append(who, S.button("text-button", "Change", function () { history.back(); }));
        if (!me) who.textContent = said("name") + ", " + said("email");
        you.classList.add("is-done");
        you.classList.remove("is-now");
        you.querySelector("h3").after(known);
        card.classList.add("is-now", "is-paying");
        card.append(place);
        const minutes = function () { return Math.ceil((now.until - core.time.now()) / MINUTE); };
        const left = function () { const some = Math.max(1, minutes()); return some + (some === 1 ? " more minute" : " more minutes"); };
        // The same sentences once more, right above the button that saves the card.
        const step = S.payStep(place, Object.assign({}, now.payment, { sentences: asSentences(terms(quote, choice.slot)) }), {
          what: "booking", token: now.token,
          text: {
            kept: "We keep " + short(now.booking.start) + " for you for " + left() + ".",
            get error_payment_failed() { return "Your bank said no, so nothing was charged. We'll keep " + short(now.booking.start) + " for you for " + left() + " while you try another card."; }
          }
        });
        sheet.step(function () {
          step.destroy();
          place.remove();
          known.remove();
          you.classList.remove("is-done");
          you.classList.add("is-now");
          card.classList.remove("is-paying");
          card.classList.toggle("is-now", !!saved);
          S.clearRefusal(form);
          sheet.top();
        });
        dialog.scrollTop = 0;
        step.promise.then(function (result) {
          if (!result) return;
          if (result.ok) { finish(result.booking || now.booking, now.token, result.status === "processing"); return; }
          attempt = null;
          seen.held = false;
          lost(place, result.error, now.booking, now.until);
        });
      }

      function lost(place, error, was, until) {
        const holder = make("div");
        const marker = make("button", "button button--main", "Pick a time again");
        marker.type = "button";
        marker.addEventListener("click", close);
        holder.append(marker);
        place.replaceChildren(holder);
        if (error.code === "slot_taken") { taken(holder, error); return; }
        const isOver = error.code === "expired" || core.time.now() >= until;
        S.refuse(holder, isOver ? "We held " + short(was.start) + " for " + core.shop.booking.holdMinutes + " minutes and let it go. Pick a time again."
          : (error.message || "The card didn't go through.") + " Nothing was charged. " + short(was.start) + " is open again. Start over, or call " + core.shop.phoneLabel + ".");
      }
    }
  }

  function plain(slot) { return { start: slot.start, resourceId: slot.resourceId }; }

  /* Someone was faster, or the minutes ran out. The next times are buttons, and one press goes on with the same form. */
  async function taken(form, error) {
    const slot = choice.slot, name = person(slot.resourceId).name;
    const any = await core.next({ lines: page.lines(), count: 1, scan: 21 });
    const own = (error.next || [])[0] || await core.next({ lines: page.lines(), resourceId: slot.resourceId, count: 1, scan: 21 }).then(function (found) { return found.ok && found.slots[0]; });
    if (!form.isConnected) return;
    const offers = [own, any.ok && any.slots[0]].filter(function (one, i, all) { return one && !all.slice(0, i).some(function (other) { return S.same(one, other); }); });
    const why = error.code === "too_soon" ? short(slot.start) + " is too soon now." : error.code === "slot_taken" ? short(slot.start) + " just went." : S.errorWords(error);
    const said = offers.map(function (one) {
      const who = person(one.resourceId).name;
      return who === name ? "The next with " + name + " is " + S.when(one.start) + "." : "The next with anyone is " + S.when(one.start) + ", " + who + ".";
    });
    S.refuse(form, [why].concat(said).join(" ") + (offers.length ? "" : " There's nothing else open in the next three weeks."), offers.map(function (one) {
      const go = S.button("button button--next", "Take " + S.when(one.start) + " with " + person(one.resourceId).name, async function () {
        await S.working(go, async function () {
          await sheet.rewind();
          await page.pickSlot(one);
          await booking();
        });
      });
      go.style.setProperty("--c", person(one.resourceId).color);
      return go;
    }));
  }

  /* Booked. The heading answers what people check: the time, and who with. */
  function finish(booked, token, isWaiting) {
    attempt = null;
    S.keepMe();
    typed.note = typed.gift = typed.giftCode = "";
    core.remember("last", { serviceId: (booked.lines[0] || {}).id || choice.serviceId, resourceId: booked.resourceId });
    whoIsIt();
    showBooked(booked, token, isWaiting);
  }
  function showBooked(booked, token, isWaiting) {
    const barber = person(booked.resourceId);
    const href = "account.html#m=" + encodeURIComponent(token || "");
    const date = S.dateOf(booked.start);
    sheet.open("booking", function (place) {
      const body = make("div", "booked");
      place.style.setProperty("--c", barber.color);
      place.append(sheet.head(isWaiting ? ["Almost there."] : [barber.name + " has you at ", make("span", "sheet__time", short(booked.start)), "."],
        make("p", "sheet__sum", (S.isToday(date) ? "Today, " : "") + S.dayName(date) + ". Out by " + short(booked.end) + ".")), body);
      if (isWaiting) body.append(make("p", "", "Your bank is still checking the card. We email you when it's done."));
      body.append(S.trip(booked));
      const row = make("div", "booked__row");
      row.append(S.calendar(booked, "button button--main"));
      if (token) body.append(row, S.mailLine("We emailed the details to " + ((booked.contact || {}).email || said("email")) + ".", href));
      else body.append(row);
      const links = make("p", "booked__links");
      if (token) links.append(S.link("text-button", "Move or cancel", href));
      links.append(S.directions("text-button"));
      body.append(links);
    }, { closed: done });
    sheet.over();
  }
  function done() {
    seen.held = false;
    Object.assign(choice, { slot: null, picked: false, options: [] });
    page.look("booked");
    page.findUsual();
  }

  /* An add-on that takes time only goes with the booking when the chair is free that much longer. The shop is asked
     for each one before it can be ticked, and again when it is. */
  function addOns(changed) {
    const offered = (page.service().options || []).map(function (id) { return S.find("options", id); }).filter(function (one) { return one && !one.hidden; });
    if (!offered.length) return null;
    const mine = sheet.turn;
    const slot = choice.slot;
    const box = make("fieldset", "adds");
    box.append(make("legend", "", "Add to it"));
    const rows = offered.map(function (one) {
      const row = make("label", "add");
      const input = make("input");
      const time = make("span", "add__time", one.minutes ? S.lasts(one.minutes) + " more" : "No extra time");
      input.type = "checkbox";
      input.checked = choice.options.includes(one.id);
      row.append(input, make("b", "", one.name), time, make("span", "add__price", core.money(one.priceCents)));
      box.append(row);
      input.addEventListener("change", async function () {
        await free();
        const wanted = rows.filter(function (each) { return each.input.checked; }).map(function (each) { return each.one.id; });
        const found = await room(wanted);
        if (mine !== sheet.turn) return;
        if (!found) { input.checked = false; shorten(row, time); return; }
        choice.options = wanted;
        choice.slot = found;
        seen.slots = found.day;
        page.paint();
        changed();
        look();
      });
      return { one: one, input: input, row: row, time: time };
    });
    look();
    return box;

    /* Back from the card step this form still holds the chair, and would be told that it is taken. */
    function free() { return attempt && attempt.token ? letGo() : null; }
    /* The same start with these add-ons, or null. */
    async function room(options) {
      const answer = await core.slots({ lines: page.lines(options), date: choice.date, each: true });
      const found = answer.ok && answer.slots.find(function (one) { return S.same(one, slot); });
      return found ? Object.assign({ day: answer.slots }, found) : null;
    }
    function shorten(row, time) {
      row.classList.add("is-short");
      row.querySelector("input").disabled = true;
      time.textContent = "Not enough time at " + short(slot.start);
    }
    function look() {
      rows.forEach(async function (each) {
        if (each.input.checked || !each.one.minutes) return;
        const fits = await room(choice.options.concat(each.one.id));
        if (mine !== sheet.turn || each.input.checked || (attempt && attempt.token)) return;
        if (!fits) { shorten(each.row, each.time); return; }
        each.row.classList.remove("is-short");
        each.input.disabled = false;
        each.time.textContent = S.lasts(each.one.minutes) + " more";
      });
    }
  }

  // ---------------------------------------------------------------- the waiting list, five cuts, a gift card

  function simple(title, intro, fields, words, rules, button, send) {
    sheet.open("form", function (place) {
      const form = make("form", "plain");
      form.noValidate = true;
      if (intro) form.append(make("p", "", intro));
      fields.forEach(function (one) { form.append(one); });
      if (words) form.append(make("p", "terms", words));
      form.append(S.sendButton(button));
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        S.clearRefusal(form);
        if (S.check(form, rules)) send(form);
      });
      place.append(sheet.head(title), form);
    });
  }

  /* An end without a visit: what happened, and what comes next. */
  function ended(title, words, mail, href, more) {
    sheet.open("form", function (place) {
      const body = make("div", "plain");
      words.filter(Boolean).forEach(function (one) { body.append(make("p", "", one)); });
      body.append(S.mailLine(mail, href));
      (more || []).forEach(function (one) { body.append(one); });
      if (!(more || []).length) body.append(S.button("button button--main", "Close", close));
      place.append(sheet.head(title), body);
    });
    sheet.over();
  }

  function radios(legend, list, on, changed) {
    const box = make("fieldset", "amounts");
    const name = "r" + legend.length;
    box.append(make("legend", "", legend));
    list.forEach(function (one) {
      const label = make("label", "amount");
      const input = make("input");
      input.type = "radio";
      input.name = name;
      input.checked = one[0] === on;
      input.addEventListener("change", function () { changed(one[0]); });
      label.append(input, make("span", "", one[1]));
      box.append(label);
    });
    return box;
  }

  function watch() {
    const day = S.isToday(choice.date) ? "today" : S.dayName(choice.date);
    const people = page.watchable() || [];
    let who = people.length ? people[0].id : null;
    const fields = [S.nameField(), S.emailField()];
    if (people.length > 1) fields.unshift(radios("Who for", people.map(function (one) { return [one.id, one.name]; }), who, function (id) { who = id; }));
    simple(page.watchWords() + (people.length === 1 ? " for " + people[0].name : ""), page.serviceWords() + ", " + day + ". If a chair opens we email you a link. First one to take it gets it.",
      fields, "", ["name", "email"], page.watchWords(), async function (form) {
        const wanted = { lines: page.lines(), date: choice.date, client: { name: said("name"), email: said("email") } };
        if (who) wanted.resourceId = who;
        const answer = await sendIt(form, wanted, core.wait.join);
        if (!answer) return;
        if (!answer.ok && (answer.error.slots || []).length) {
          const free = answer.error.slots[0];
          S.refuse(form, short(free.start) + " just opened. You can take it now.", [S.button("button button--next", "Take " + S.when(free.start), function () { close(); page.pickSlot(Object.assign({ resourceId: who }, free)); })]);
          return;
        }
        if (!answer.ok) { S.refuse(form, S.errorWords(answer.error)); return; }
        ended("You're on the list for " + day + ".", ["If a chair opens we email you a link. First one to take it gets it."], "We write to " + said("email") + ".", "account.html#w=" + encodeURIComponent(answer.token));
      });
  }

  /* One key for one wish: the same form sent twice is one booking, a changed one is a new one. */
  let wish = null;
  function sendIt(form, wanted, call) {
    const key = JSON.stringify(wanted);
    if (!wish || wish.key !== key) wish = { key: key, idem: core.idem() };
    return S.working(form.querySelector("[type='submit']"), function () { return call(Object.assign({ idem: wish.idem }, wanted)); });
  }

  function pack() {
    const one = core.shop.packs[0];
    const each = S.find("services", one.serviceId);
    simple("Five cuts, paid ahead", one.name + " for " + core.money(one.priceCents) + " instead of " + core.money(each.priceCents * one.count) + ". Any barber, " + (one.expiresDays ? "good for " + one.expiresDays + " days." : "no expiry."),
      [S.nameField(), S.emailField("Sign in with this email when you book, and each cut comes off your count."), S.keepBox()], "You pay " + core.money(one.priceCents) + " now.", ["name", "email"], "Continue to pay " + core.money(one.priceCents),
      function (form) { buy(form, { packId: one.id, client: { name: said("name"), email: said("email") } }, core.pack.start, "pack", packDone); });
  }
  function packDone(bought, token) {
    const one = core.shop.packs[0], each = S.find("services", one.serviceId);
    const words = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][one.count] || one.count;
    ended(words + " " + each.many + " are yours.", [core.money(bought.paid || one.priceCents) + " is paid. Sign in with the same email when you book, and each cut comes off your count."],
      "We emailed the receipt to " + said("email") + ".", "account.html#g=" + encodeURIComponent(token));
  }

  function gift() {
    const rules = core.shop.gift;
    let cents = typed.cents || rules.amountsCents[0];
    const today = core.time.today();
    simple("Send a gift card", "For any service. It never runs out of date.", [
      radios("How much", rules.amountsCents.map(function (one) { return [one, core.money(one)]; }), cents, function (one) { cents = typed.cents = one; words(); }),
      field("toName", "Who is it for?", { max: 80 }),
      field("toEmail", "Their email (optional)", { type: "email", inputMode: "email", max: 254, hint: "The card goes here. Leave it empty to print it and hand it over yourself." }),
      field("sendOn", "Send it on (optional)", { type: "date", min: today, hint: "Leave it empty to send it as soon as it's paid." }),
      field("message", "A few words (optional)", { long: true, max: 300 }),
      S.nameField("Your name"), S.emailField("Your receipt goes here.", "Your email"), S.keepBox()], "", [["toName", "name"], ["toEmail", "maybeEmail"], "name", "email"], "Continue",
    function (form) {
      const wanted = { amountCents: cents, to: { name: said("toName") }, from: { name: said("name"), email: said("email") }, design: "plain" };
      if (said("toEmail")) wanted.to.email = said("toEmail");
      if (said("message")) wanted.message = said("message");
      if (said("toEmail") && said("sendOn") > today) wanted.deliverAt = core.time.toMs(said("sendOn"), 9 * 60);
      buy(form, wanted, core.gift.start, "gift", giftDone);
    });
    words();
    function words() { const node = dialog.querySelector(".button--main"); if (node) node.textContent = "Continue to pay " + core.money(cents); }
  }
  function giftDone(bought, token) {
    const detail = bought.detail || {}, to = detail.to || {}, name = to.name || said("toName");
    const later = detail.deliverAt && detail.deliverAt > core.time.now();
    const href = "account.html#g=" + encodeURIComponent(token);
    if (!to.email) {
      const open = S.link("button button--main", "Open the card", href);
      ended("The card for " + name + " is ready.", ["Print it, or write the code down. It works for any service."], "We emailed it to " + said("email") + " too.", href, [open]);
      return;
    }
    ended(later ? "We'll send " + name + " the card on " + S.dayName(S.dateOf(detail.deliverAt)) + "." : "The card is on its way to " + name + ".", [core.money(bought.paid || detail.amountCents) + " is paid."], "We emailed your receipt to " + said("email") + ".", href);
  }

  /* The form, then the payment step in its place. Back brings the form back as it was. */
  async function buy(form, wanted, call, what, then) {
    const answer = await sendIt(form, wanted, call);
    if (!answer || !form.isConnected) return;
    if (!answer.ok) {
      const names = { "client.email": "email", "client.name": "name", "from.email": "email", "from.name": "name", "to.email": "toEmail", "to.name": "toName", message: "message", deliverAt: "sendOn" };
      const box = S.boxOf(form, names[answer.error.field] || "-");
      if (box) { S.wrong(box, S.errorWords(answer.error)); box.querySelector("input, textarea").focus(); } else S.refuse(form, S.errorWords(answer.error));
      return;
    }
    if (answer.payment) drawPay(form, answer, what, then); else bought(answer.purchase, answer.token, then);
  }
  function bought(purchase, token, then) {
    wish = null;
    S.keepMe();
    then(purchase, token);
  }
  function drawPay(form, answer, what, then) {
    const place = make("div", "plain paying");
    form.hidden = true;
    form.after(place);
    const step = S.payStep(place, answer.payment, { what: what, token: answer.token });
    sheet.step(function () { step.destroy(); place.remove(); form.hidden = false; sheet.top(); });
    dialog.scrollTop = 0;
    step.promise.then(function (result) {
      if (!result) return;
      if (result.ok) { bought(result.purchase || answer.purchase, answer.token, then); return; }
      wish = null;
      const holder = make("div");
      holder.append(S.button("button button--main", "Start again", function () { history.back(); }));
      place.replaceChildren(holder);
      S.refuse(holder, (result.error.message || "The card didn't go through.") + " Nothing was charged.");
    });
  }

  // ---------------------------------------------------------------- back from the bank's own page

  /* Some banks open a page of their own. back is what core.pay.resume() made of the return. */
  async function afterBank(back) {
    const kept = back.kept || {};
    const ends = { pack: packDone, gift: giftDone };
    if (back.ok) {
      if (back.booking) finish(back.booking, kept.token, back.status === "processing");
      else if (back.purchase && ends[back.purchase.kind]) ends[back.purchase.kind](back.purchase, kept.token);
      return;
    }
    const found = back.payment && kept.what === "booking" ? await core.manage.get(kept.token) : null;
    sheet.open(found && found.ok ? "booking" : "form", function (place) {
      const body = make("div", "plain paying");
      if (found && found.ok) {
        place.style.setProperty("--c", person(found.booking.resourceId).color);
        place.append(sheet.head([person(found.booking.resourceId).name + ", ", make("span", "sheet__time", S.when(found.booking.start))]), body);
      } else place.append(sheet.head("Your card"), body);
      if (!back.payment) { body.append(S.button("button button--main", "Close", close)); S.refuse(body, back.error.message); return; }
      const line = make("p", "notice", back.error.message);
      const spot = make("div");
      line.setAttribute("role", "alert");
      body.append(line, spot);
      S.payStep(spot, back.payment, { what: kept.what, token: kept.token, focus: false }).promise.then(function (result) {
        if (!result || !result.ok) return;
        if (result.booking) finish(result.booking, kept.token); else if (ends[kept.what]) ends[kept.what](result.purchase, kept.token);
      });
    });
  }

  return { booking: booking, services: services, days: days, watch: watch, pack: pack, gift: gift, close: close, afterBank: afterBank };
};
