/* What opens over the first screen. */
window.LayoverSheets = function (page) {
  "use strict";

  const core = page.core, S = page.shared, choice = page.choice, seen = page.seen;
  const make = S.make, typed = S.typed, field = S.field, said = S.said, person = S.person, short = S.short;
  const MINUTE = 60000;
  const dialog = document.getElementById("sheet");
  const sheet = S.makeSheet(dialog, function () { return document.getElementById("take"); });
  const close = sheet.close;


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
    const count = core.shop.booking.horizonDays + 1, today = core.time.today();
    const cal = window.CoreCalendar({ core: core, last: window.CoreEngine.time.addDays(today, count - 1), open: true, onPick: function (date) { close(); page.setDay(date); } });
    cal.choose(choice.date);
    sheet.open("list", function (place) { place.append(sheet.head(seen.moving ? "Move it to" : "Pick a day"), cal.node); });
    const mine = sheet.turn, dates = page.openDays(count);
    const answer = await core.days({ lines: page.lines(), count: count });
    if (mine !== sheet.turn) return;
    // Without an answer every day the shop is open can still be looked at. A full day can too: it has a waiting list.
    const known = new Map((answer.ok ? answer.days : []).map(function (one) { return [one.date, one]; }));
    const all = [];
    for (let i = 0; i < count; i += 1) {
      const date = window.CoreEngine.time.addDays(today, i), one = known.get(date) || {}, isOpen = dates.includes(date);
      const isFull = one.reason === "full" || (one.open && one.left === 0);
      all.push({ date: date, open: isOpen && !isFull, pick: isOpen, why: isFull ? "Full" : "Closed" });
    }
    cal.set(all);
  }


  let me = null;
  const CUTS = "cuts";
  async function whoIsIt() {
    const answer = core.account.signedIn() ? await core.account.me() : null;
    me = answer && answer.ok ? answer : null;
    if (me) ["name", "email"].forEach(function (one) { if (!typed[one]) typed[one] = me.client[one] || ""; });
    if (answer && !answer.ok && answer.error.code !== "sign_in") return me;
    const had = JSON.stringify(core.recall(CUTS));
    const paid = me ? (me.credits || []).filter(function (one) { return one.left > 0; }).map(function (one) { return one.serviceId; }) : [];
    core.remember(CUTS, paid.length ? paid : null);
    if (me) me.upcoming.slice(0, 2).forEach(function (one) { S.keepMine(one, one.token, true); });
    const next = S.mine()[0] || null;
    if (JSON.stringify(next) !== JSON.stringify(seen.mine)) { seen.mine = next; page.paint(); }
    else if (had !== JSON.stringify(core.recall(CUTS))) page.paint("words");
    return me;
  }
  core.ready().then(whoIsIt, function () {});
  core.on("account", whoIsIt);

  function creditFor(serviceId) {
    const one = me && (me.credits || []).find(function (credit) { return credit.serviceId === serviceId && credit.left > 0; });
    return one || null;
  }
  /* The first screen says "a paid cut" where the form will. */
  function paidCut(serviceId) {
    if (!core.account.signedIn()) return false;
    return me ? !!creditFor(serviceId) : (core.recall(CUTS) || []).includes(serviceId);
  }
  function cardOf() { return (me && (me.cards || []).find(function (one) { return !one.expired; })) || null; }


  function terms(quote, slot) {
    const policy = quote.policy;
    if (policy.type !== "card" || quote.dueNowCents) return [policy.sentences.now, policy.sentences.later, policy.sentences.cancel].filter(Boolean);
    const due = quote.dueLaterCents ? "you pay " + core.money(quote.dueLaterCents) + " at the shop." : "";
    const paid = quote.creditUsed ? "One of your paid cuts is used" : quote.giftCents ? core.money(quote.giftCents) + " comes off your gift card" : "";
    const start = S.dayName(S.dateOf(slot.start)), until = policy.cancelBy || slot.start;
    const day = S.dayName(S.dateOf(until));
    const out = ["Nothing is charged today. " + (paid ? paid + (due ? ", and " + due : ".") : due.charAt(0).toUpperCase() + due.slice(1))];
    if (policy.noShowFeeCents) out.push("Your card holds the chair. If you don’t show, it is charged " + core.money(policy.noShowFeeCents) + (quote.creditUsed ? " and the paid cut is used up." : "."));
    out.push("Cancel or move any time before " + (day !== start ? day + ", " : "") + S.full(until) + ", free.");
    if (policy.lateFeeCents) out.push("After that it is " + core.money(policy.lateFeeCents) + ".");
    return out;
  }
  function asSentences(list) { return { now: list[0], later: list.slice(1, -1).join(" "), cancel: list[list.length - 1] }; }


  let attempt = null;

  const OPEN = "paying";
  let lock = null;
  function waits() { return [].concat(core.recall(OPEN) || []); }
  function keepOpen(value) {
    const rest = waits().filter(function (one) { return !lock || one.token !== lock.token; });
    if (lock) lock.free();
    lock = null;
    if (value) {
      const mine = lock = { token: value.token, free: function () {} };
      if (navigator.locks) navigator.locks.request(OPEN + value.token, function () { return new Promise(function (free) { if (lock === mine) mine.free = free; else free(); }); });
    }
    core.remember(OPEN, value ? rest.concat(value).slice(-3) : rest.length ? rest : null);
  }
  function isAlive(open) {
    return navigator.locks ? navigator.locks.request(OPEN + open.token, { ifAvailable: true }, function (free) { return !free; }) : Promise.resolve(false);
  }

  async function letGo() {
    const old = attempt;
    attempt = null;
    keepOpen(null);
    if (old && old.made) {
      let left = await core.pay.leave(old.made);
      if (!left.ok && left.error.code === "conflict" && old.step) {
        const result = await old.step.promise;
        if (result && result.ok) { finish(result.booking || old.made.booking, old.made.token, result.status === "processing"); return true; }
        left = await core.pay.leave(old.made);
      }
      if (old.step) old.step.destroy();
      if (left.paid && left.paid.ok !== false) { finish(left.paid.booking || old.made.booking, old.made.token, left.paid.status === "processing"); return true; }
    }
    seen.held = false;
    return false;
  }

  async function reopen() {
    let last = null;
    for (const open of waits()) {
      if (await isAlive(open)) continue;
      core.remember(OPEN, waits().filter(function (one) { return one.token !== open.token; }));
      const left = await core.pay.leave(open);
      if (left.paid && left.paid.booking) { finish(left.paid.booking, open.token, left.paid.status === "processing"); return true; }
      if (open.slot && open.slot.start > core.time.now() && S.find("services", open.serviceId)) last = open;
    }
    if (!last) return false;
    choice.serviceId = last.serviceId;
    choice.options = (last.options || []).filter(function (id) { return S.find("options", id); });
    await page.pickSlot(last.slot, function (isOpen) {
      return "Nothing was booked or charged. " + short(last.slot.start) + (isOpen ? " is still open:" : " went to someone else since. Next open chair:");
    });
    return !!choice.slot;
  }

  /* Two stops on that barber’s line: You, then Card. */
  async function booking() {
    if (core.account.signedIn() && !me) await whoIsIt();
    if (!choice.slot) return;
    let quote = null;
    let asked = 0;
    sheet.open("booking", draw, {
      carry: sheet.isOpen() ? null : document.querySelector("#time .time__signs"),
      closed: function () { seen.still = false; letGo().then(function (stands) { if (!stands) page.look("clock"); }); }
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
          S.emailField("The link to move or cancel goes here."),
          field("phone", "Mobile (optional)", { type: "tel", inputMode: "tel", autocomplete: "tel", max: 20, hint: "Only used if we need to reach you about " + (S.isToday(choice.date) ? "today." : "that day.") }),
          S.keepBox(), signInLine());
      }
      const more = make("div", "leg__more");
      const extras = addOns(show);
      const gift = giftBox();
      if (extras) more.append(folded(extras.words, extras.box, choice.options.length > 0));
      more.append(folded("Leave " + barber.name + " a note", field("note", "Anything " + barber.name + " should know?", { max: 500, enter: "done" }), !!typed.note));
      if (gift) more.append(folded("Use a gift card", gift.box, !!typed.giftCode));
      you.append(more);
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
        line.append(S.button("text-button", "Not you?", async function () { await S.signOut(); me = null; booking(); }));
        return line;
      }
      function signInLine() {
        const line = make("p", "leg__sign", "Paid ahead, or a client already? ");
        const go = S.link("", "Sign in", "account.html");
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

      function folded(words, node, isOpen) {
        if (isOpen) return node;
        const open = S.button("text-button", words, function () {
          open.replaceWith(node);
          const first = node.querySelector("input, textarea");
          if (first) first.focus();
        });
        return open;
      }

      /* A gift card stays folded away until someone has one. */
      function giftBox() {
        if (creditFor(choice.serviceId)) return null;
        const box = make("div", "giftbox");
        const code = field("giftCode", "Gift card code", { max: 40, plain: true, enter: "done" });
        const input = code.querySelector("input");
        const use = S.button("button button--small", "Use it", function () { apply(true); });
        const result = make("p", "giftbox__on");
        result.setAttribute("role", "status");
        input.addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); apply(); } });
        input.addEventListener("input", function () { if (typed.gift) { typed.gift = ""; show(); } });
        box.append(code, use, result);
        return { box: box, result: result, apply: apply, waits: function () { return box.isConnected && said("giftCode") !== (typed.gift || ""); } };
        async function apply(pressed) {
          if (!said("giftCode")) { typed.gift = ""; if (pressed) S.wrong(code, "Type the code from the card."); show(); return true; }
          const answer = await S.working(use, function () { return core.quote(request(said("giftCode"))); });
          if (!answer || !code.isConnected) return false;
          if (!answer.ok) { typed.gift = ""; S.wrong(code, S.errorWords(answer.error)); input.focus(); show(); return false; }
          typed.gift = said("giftCode");
          await show();
          return true;
        }
      }

      function request(giftCode) {
        return Object.assign({ kind: "booking", lines: page.lines(), slot: plain(choice.slot) }, creditFor(choice.serviceId) ? { useCredit: true } : giftCode ? { giftCode: giftCode } : {});
      }

      /* The total follows the add-ons at once. */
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
        if (gift) gift.result.textContent = answer.giftCents ? core.money(answer.giftCents) + " comes off your gift card." : "";
        rules.replaceChildren.apply(rules, terms(answer, choice.slot).map(function (words) { return make("p", "", words); }));
      }


      async function start() {
        S.clearRefusal(form);
        if (!me && !S.check(form, ["name", "email"])) return;
        if (gift && gift.waits() && !(await gift.apply())) return;
        const wanted = Object.assign(request(typed.gift), { note: said("note") || undefined });
        delete wanted.kind;
        if (!me) wanted.client = { name: said("name"), email: said("email"), phone: said("phone") || undefined };
        if (useSaved) wanted.cardId = saved.id;
        const key = JSON.stringify(wanted);
        const answer = await S.working(send, async function () {
          if (attempt && attempt.key !== key) await letGo();
          if (!attempt) attempt = { key: key, idem: core.idem() };
          seen.held = true;
          return core.book.start(Object.assign({ agreed: true, idem: attempt.idem }, quote && !quote.partial ? { quote: quote } : {}, wanted));
        });
        if (!answer) return;
        if (!form.isConnected || (answer.ok && !attempt)) { if (answer.ok && answer.payment) core.pay.leave(answer); return; }
        if (!answer.ok) { refused(answer.error); return; }
        if (answer.booking.status === "expired") { refused({ code: "expired" }); return; }
        if (!answer.payment) { finish(answer.booking, answer.token); return; }
        Object.assign(attempt, { made: answer, until: core.time.now() + core.shop.booking.holdMinutes * MINUTE });
        keepOpen({ booking: {}, token: answer.token, payment: { id: answer.payment.id, token: answer.payment.token }, slot: plain(choice.slot), serviceId: choice.serviceId, options: choice.options });
        payment();
      }

      /* What was typed stays, whatever came back. */
      async function refused(error) {
        if (error.field === "expectCents" && error.quote) { seen.held = false; paint(error.quote); S.refuse(form, error.message); return; }
        if (!["server", "offline"].includes(error.code)) attempt = null;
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
          S.refuse(form, error.code === "needs_action" ? "Your bank wants to check this one with you. Go on and approve it there." : "That card didn’t go through, so nothing was charged. Go on with another card.");
          return;
        }
        if (box) { S.wrong(box, S.errorWords(error)); box.querySelector("input").focus(); return; }
        S.refuse(form, S.errorWords(error));
      }


      function payment() {
        const now = attempt, made = now.made;
        const place = make("div", "leg__pay");
        const known = make("div", "leg__sum");
        const who = make("p");
        if (me) who.textContent = (made.booking.contact || {}).name || me.client.name;
        else who.append(make("span", "", said("name") + ", "), make("span", "leg__mail", said("email")));
        known.append(who, S.button("text-button", "Change", function () { history.back(); }));
        you.classList.add("is-done");
        you.classList.remove("is-now");
        you.querySelector("h3").after(known);
        card.classList.add("is-now", "is-paying");
        card.append(place);
        const minutes = function () { return Math.ceil((now.until - core.time.now()) / MINUTE); };
        const left = function () { const some = Math.max(1, minutes()); return some + (some === 1 ? " more minute" : " more minutes"); };
        const step = now.step = S.payStep(place, Object.assign({}, made.payment, { sentences: asSentences(terms(quote, choice.slot)) }), {
          what: "booking", token: made.token,
          text: {
            kept: "We’re holding " + short(made.booking.start) + " for you, " + left() + ".",
            get error_payment_failed() { return "Your bank said no, so nothing was charged. We’ll hold " + short(made.booking.start) + " for " + left() + " while you try another card."; }
          }
        });
        sheet.step(function () {
          place.hidden = true;
          known.remove();
          you.classList.remove("is-done");
          you.classList.add("is-now");
          card.classList.remove("is-paying");
          card.classList.toggle("is-now", !!saved);
          S.clearRefusal(form);
          sheet.top();
          S.working(send, letGo).then(function () { place.remove(); });
        });
        dialog.scrollTop = 0;
        step.promise.then(function (result) {
          if (!result || attempt !== now) return;
          if (result.ok) { finish(result.booking || made.booking, made.token, result.status === "processing"); return; }
          attempt = null;
          keepOpen(null);
          core.pay.leave(made).then(function () { seen.held = false; });
          lost(place, result.error, made.booking, now.until);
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
        S.refuse(holder, isOver ? "We held " + short(was.start) + " for " + core.shop.booking.holdMinutes + " minutes and let it go. Nothing was charged. Pick a time again."
          : (error.code === "payment_failed" ? "Your bank kept saying no, so we stopped." : S.errorWords(error)) + " Nothing was charged, and " + short(was.start) + " is open again. Pick a time again, or call " + core.shop.phoneLabel + ".");
      }
    }
  }

  function plain(slot) { return { start: slot.start, resourceId: slot.resourceId }; }

  /* Someone was faster, or the minutes ran out. */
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
    S.refuse(form, [why].concat(said).join(" ") + (offers.length ? "" : " There’s nothing else open in the next 30 days."), offers.map(function (one) {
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

  /* Booked. */
  function finish(booked, token, isWaiting) {
    attempt = null;
    keepOpen(null);
    S.keepMine(booked, token);
    Object.assign(seen, { mine: S.mine()[0] || null, another: false });
    page.paint();
    S.keepMe();
    typed.note = typed.gift = typed.giftCode = "";
    core.remember("last", { serviceId: (booked.lines[0] || {}).id || choice.serviceId, resourceId: booked.resourceId });
    whoIsIt();
    showBooked(booked, token, isWaiting);
  }
  function showBooked(booked, token, isWaiting) {
    const barber = person(booked.resourceId);
    const href = S.visitHref(token);
    sheet.open("booking", function (place) {
      const body = make("div", "booked");
      place.style.setProperty("--c", barber.color);
      place.append(sheet.head(isWaiting ? ["Almost there."] : [barber.name + " has you at ", make("span", "sheet__time", short(booked.start)), "."],
        make("p", "sheet__sum", S.dateLine(booked))), body);
      if (isWaiting) body.append(make("p", "", "Your bank is still checking the card. We email you when it’s done."));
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

  function addOns(changed) {
    const offered = (page.service().options || []).map(function (id) { return S.find("options", id); }).filter(function (one) { return one && !one.hidden; });
    if (!offered.length) return null;
    const mine = sheet.turn;
    const slot = choice.slot;
    const box = make("fieldset", "adds");
    box.append(make("legend", "", "Anything else?"));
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
    const names = offered.map(function (one, i) { return i ? one.name.toLowerCase() : one.name; });
    return { box: box, words: "Add " + S.orList(names).toLowerCase() };

    function free() { return attempt && attempt.made ? letGo() : null; }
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
        if (mine !== sheet.turn || each.input.checked || (attempt && attempt.made)) return;
        if (!fits) { shorten(each.row, each.time); return; }
        each.row.classList.remove("is-short");
        each.input.disabled = false;
        each.time.textContent = S.lasts(each.one.minutes) + " more";
      });
    }
  }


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
        if (S.check(form, typeof rules === "function" ? rules() : rules)) send(form);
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
    let who = people.length === 1 ? people[0].id : null;
    const fields = [S.nameField(), S.emailField()];
    if (people.length > 1) fields.unshift(radios("Which barber?", [[null, "Either"]].concat(people.map(function (one) { return [one.id, one.name]; })), who, function (id) { who = id; }));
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
        ended("You’re on the list for " + (who ? person(who).name + ", " : "") + day + ".", ["If a chair opens " + (who ? "with " + person(who).name + " " : "") + "we email you a link. First one to take it gets it."], "We write to " + said("email") + ".", "account.html#w=" + encodeURIComponent(answer.token));
      });
  }

  /* One key for one wish. */
  let wish = null;
  function sendIt(form, wanted, call) {
    const key = JSON.stringify(wanted);
    if (!wish || wish.key !== key) wish = { key: key, idem: core.idem() };
    return S.working(form.querySelector("[type='submit']"), function () { return call(Object.assign({ idem: wish.idem }, wanted)); });
  }

  function pack() {
    const one = core.shop.packs[0];
    simple("Five cuts, paid ahead", S.packWords(one),
      [S.nameField(), S.emailField("Sign in with this email when you book, and each cut comes off your count."), S.keepBox()], "You pay " + core.money(one.priceCents) + " now.", ["name", "email"], "Continue to pay " + core.money(one.priceCents),
      function (form) { buy(form, { packId: one.id, client: { name: said("name"), email: said("email") } }, core.pack.start, "pack", packDone); });
  }
  function packDone(bought, token) {
    const one = core.shop.packs[0];
    ended(one.name + " are yours.", [core.money(bought.paid || one.priceCents) + " is paid. Sign in with the same email when you book, and each cut comes off your count."],
      "We emailed the receipt to " + said("email") + ".", "account.html#g=" + encodeURIComponent(token));
  }

  function gift() {
    const rules = core.shop.gift;
    const OTHER = "other";
    let chosen = typed.cents || rules.amountsCents[0];
    const today = core.time.today();
    const own = field("amount", "How much, in dollars", { inputMode: "numeric", max: 7, hint: "From " + core.money(rules.minCents) + " to " + core.money(rules.maxCents) + "." });
    const cents = function () { return chosen === OTHER ? S.dollars(said("amount")) : chosen; };
    own.hidden = chosen !== OTHER;
    own.querySelector("input").addEventListener("input", words);
    simple("Send a gift card", "For any service. It doesn’t expire.", [
      radios("How much", rules.amountsCents.map(function (one) { return [one, core.money(one)]; }).concat([[OTHER, "Another amount"]]), chosen, function (one) {
        chosen = typed.cents = one;
        own.hidden = one !== OTHER;
        if (one === OTHER) own.querySelector("input").focus();
        words();
      }), own,
      field("toName", "Who is it for?", { max: 80 }),
      field("toEmail", "Their email (optional)", { type: "email", inputMode: "email", max: 254, hint: "The card goes here. Leave it empty to print it and hand it over yourself." }),
      field("sendOn", "Send it on (optional)", { type: "date", min: today, hint: "Leave it empty to send it as soon as it’s paid." }),
      field("message", "A few words (optional)", { long: true, max: 300 }),
      S.nameField("Your name"), S.emailField("Your receipt goes here.", "Your email"), S.keepBox()], "",
    function () { return (chosen === OTHER ? ["amount"] : []).concat([["toName", "toName"], ["toEmail", "maybeEmail"], "name", "email"]); }, "Continue",
    function (form) {
      const wanted = { amountCents: cents(), to: { name: said("toName") }, from: { name: said("name"), email: said("email") }, design: "plain" };
      if (said("toEmail")) wanted.to.email = said("toEmail");
      if (said("message")) wanted.message = said("message");
      if (said("toEmail") && said("sendOn") > today) wanted.deliverAt = core.time.toMs(said("sendOn"), 9 * 60);
      buy(form, wanted, core.gift.start, "gift", giftDone);
    });
    words();
    function words() { const node = dialog.querySelector(".button--main"); if (node) node.textContent = cents() ? "Continue to pay " + core.money(cents()) : "Continue"; }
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
    ended(later ? "We’ll send " + name + " the card on " + S.dayName(S.dateOf(detail.deliverAt)) + "." : "The card is on its way to " + name + ".", [core.money(bought.paid || detail.amountCents) + " is paid."], "We emailed your receipt to " + said("email") + ".", href);
  }

  /* The form, then the payment step in its place. */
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
    let isOver = false;
    sheet.step(function () {
      place.hidden = true;
      form.hidden = false;
      sheet.top();
      if (isOver) { step.destroy(); place.remove(); return; }
      wish = null;
      S.working(form.querySelector("[type='submit']"), async function () {
        let left = await core.pay.leave(answer);
        if (!left.ok && left.error.code === "conflict") { const result = await step.promise; left = result && result.ok ? { paid: result } : await core.pay.leave(answer); }
        step.destroy();
        place.remove();
        if (left.paid && left.paid.ok !== false) bought(left.paid.purchase || answer.purchase, answer.token, then);
        return left;
      });
    });
    dialog.scrollTop = 0;
    step.promise.then(function (result) {
      if (!result || place.hidden) return;
      isOver = true;
      if (result.ok) { bought(result.purchase || answer.purchase, answer.token, then); return; }
      wish = null;
      core.pay.leave(answer);
      const holder = make("div");
      holder.append(S.button("button button--main", "Start again", function () { history.back(); }));
      place.replaceChildren(holder);
      S.refuse(holder, (result.error.code === "payment_failed" ? "Your bank kept saying no, so we stopped." : S.errorWords(result.error)) + " Nothing was charged.");
    });
  }


  /* Some banks open a page of their own. */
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
      const spot = make("div");
      body.append(S.alertLine(back.error.message), spot);
      S.payStep(spot, back.payment, { what: kept.what, token: kept.token, focus: false }).promise.then(function (result) {
        if (!result || !result.ok) return;
        if (result.booking) finish(result.booking, kept.token); else if (ends[kept.what]) ends[kept.what](result.purchase, kept.token);
      });
    });
  }

  return { booking: booking, services: services, days: days, watch: watch, pack: pack, gift: gift, close: close, afterBank: afterBank, reopen: reopen, paidCut: paidCut };
};
