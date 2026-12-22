/* From a choice to a confirmation: her time, who she is, the terms, the deposit, and what happens next. Also the small visits, the waiting list
   and the gift card. Every one is a step in the sheet of app.js. Prices, times and money come from the core. Nothing is added up here.

   A visit is { lines, answers, words, set }: what the core needs, the sentence that says it, and the set to draw (null without one). */
(function (root) {
  "use strict";

  const doc = document, here = root.SlowMagnet, core = here.core, S = root.SetOf, N = root.Nails, make = here.make, who = here.who;
  const by = function (list, id) { return (list || []).find(function (one) { return one.id === id; }); };
  const shop = function () { return core.shop; };
  const money = function (cents) { return core.money(cents); };
  const service = function (id) { return by(shop().services, id); };
  const line = function (words, name) { return make("p", { className: name || "", textContent: words }); };
  const word = function (text, fn) { return here.button(text, fn); };
  const go = function (text) { return make("button", { type: "submit", className: "go small" }, [make("b", { textContent: text })]); };
  const small = function (lines) { return S.small(shop(), lines); };
  const trouble = function () { return make("p", { className: "trouble", role: "alert", hidden: true }); };
  const tell = function (node, words) { node.textContent = words || ""; node.hidden = !words; };
  const at = function (ms) { return S.longDay(core, ms) + " at\u00a0" + S.clock(core, ms); };
  const spare = { get: function (key) { try { return JSON.parse(root.sessionStorage.getItem(key) || "null"); } catch (e) { return null; } },
    set: function (key, value) { try { if (value === null) root.sessionStorage.removeItem(key); else root.sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private window */ } } };
  const OPEN = "slow-magnet:open";

  /* What she typed stays for as long as the page is open, whichever step she closes. On the phone itself only when she ticked it. */
  const typed = Object.assign({ name: "", email: "", phone: "", keep: !!core.recall("me"), code: spare.get("slow-magnet:code") || "", news: false, reaction: false }, core.recall("me"));
  let me = null;                                     // the account, once somebody is signed in
  spare.set("slow-magnet:code", null);

  // ---------------------------------------------------------------- words that several steps use

  const offline = function () { return root.navigator.onLine === false; };
  function why(error, slot) {
    const t = slot ? S.clock(core, slot.start) : "";
    if (offline()) return "You’re offline. Your set is still here.";
    if (error.code === "slot_taken") return "Someone just took " + (t || "that time") + ". Your set is still here.";
    if (error.code === "expired") return "We held " + (t || "the table") + " for ten minutes and it’s free again. Pick it once more, it takes a second.";
    if (error.code === "code_invalid" && !/not valid/.test(error.message)) return error.message + " Or book without it.";
    if (error.code === "code_invalid" || error.code === "gift_invalid") return "We don’t know that code. Check it, or book without it.";
    if (error.code === "gift_empty") return "Nothing is left on that gift card. Try another one, or book without it.";
    if (error.code === "closed" && error.reason === "short_day") return error.message + " A shorter set would fit, or pick another day.";
    return error.message;
  }
  function moneyWords(q) {
    const off = q.discountCents ? ", " + money(q.discountCents) + " off with the code" : "", rest = q.dueLaterCents ? money(q.dueLaterCents) + " at the table" : "";
    if (!q.totalCents) return "Free. Nothing to pay.";
    if (q.dueLaterCents === q.totalCents) return money(q.totalCents) + off + ", all at the table. Nothing to pay now.";
    return money(q.totalCents) + " in all" + off + ". " + [q.giftCents ? money(q.giftCents) + " from the gift card" : "", q.dueNowCents ? money(q.dueNowCents) + " now" : "", rest].filter(Boolean).join(", ") + "." + (q.dueNowCents ? "" : " Nothing to pay now.");
  }
  /* The same numbers as the core's own sentences, the way the studio says them. exact: at the moment of paying the clock time is known. */
  function terms(q, slot, exact) {
    const p = q.policy;
    if (p.type === "none") return "";
    if (p.type !== "deposit" || q.giftCents || p.depositCents !== q.dueNowCents) return Object.values(p.sentences).filter(Boolean).join(" ");
    const keep = " After that, or if you don’t come, we keep the " + money(p.lateFeeCents) + ".", first = money(p.depositCents) + " holds the table and comes off the price. ";
    if (slot.start - p.cancelHours * 3600000 > core.time.now()) return first + "Free to cancel or move until " + S.shortDay(core, p.cancelBy) + " at\u00a0" + S.clock(core, p.cancelBy) + "." + keep;
    return first + "It’s less than " + p.cancelHours + " hours away, so it’s free to cancel only " + (exact ? "until " + S.clock(core, p.cancelBy) + " " + S.dayWord(core, p.cancelBy) : "for " + p.graceMinutes + " minutes after you book") + "." + keep;
  }
  function slotButtons(slots, pick) {
    return make("p", { className: "next" }, slots.map(function (slot) { return word(S.dayWord(core, slot.start).replace(/,$/, "").replace(/^t/, "T") + " " + S.clock(core, slot.start) + " with " + who(slot.resourceId), function () { pick(slot); }); }));
  }
  /* In a demo no email goes out, so the page hands over the link that would have been in it. */
  function mail(href, words) {
    if (core.mode !== "demo") return null;
    return make("p", { className: "mail" }, [(words || "In the real one this comes by email.") + " ", make("a", { href: href, textContent: "Open it here" }), "."]);
  }
  const preview = function () { const words = core.previewLine(); return words ? line(words, "c-note c-note--preview") : null; };
  const ask = { optional: "{label}", pick: "Not sure yet", missing: "This one is needed.", email: "Please check the email." };
  /* Fields from the shared core, in the words of the studio. */
  function fields(box, list) {
    const f = core.parts.fields(box, list, { text: ask, level: 3 });
    box.querySelectorAll("input[type=text], input[type=email], input[type=tel], input:not([type])").forEach(function (i, n, all) { i.setAttribute("enterkeyhint", n === all.length - 1 ? "done" : "next"); });
    return Object.assign({}, f, { good: function () {
      if (f.check()) return true;
      const mailBox = box.querySelector("[name=email]");
      if (mailBox && !mailBox.value.trim()) { const first = box.querySelector("[aria-invalid]"); f.showError({ field: "email", code: "-", message: "We need an email for the confirmation." }); if (first) first.focus(); }
      return false;
    } });
  }
  const contact = function (more) {
    return [{ id: "name", type: "name", label: "Name", required: true, value: typed.name }, { id: "email", type: "email", label: more ? "Email, for the confirmation" : "Email", required: true, value: typed.email }]
      .concat(more ? { id: "phone", type: "phone", label: "Phone, if you like", value: typed.phone } : []);
  };
  function check(words, on, fn) {
    const input = make("input", { type: "checkbox", checked: on });
    input.addEventListener("change", function () { fn(input.checked); });
    return make("label", { className: "both" }, [input, make("span", { textContent: words })]);
  }
  function remembered() { if (typed.keep) core.remember("me", { name: typed.name, email: typed.email, phone: typed.phone }, { personal: true }); else core.forget("me"); }
  const keepBox = function () { return check("Remember me on this " + here.here, typed.keep, function (on) { typed.keep = on; if (!on) core.forget("me"); }); };

  /* One press, one call: a second tap finds the button busy. */
  async function press(button, task) {
    if (button.getAttribute("aria-disabled") === "true") return null;
    const kept = Array.from(button.childNodes);
    button.setAttribute("aria-disabled", "true");
    button.replaceChildren(make("b", { textContent: "One moment" }));
    const answer = await task().catch(function () { return { ok: false, error: { code: "server", message: "That didn’t go through. Nothing was charged. Please try again." } }; });
    button.removeAttribute("aria-disabled");
    button.replaceChildren.apply(button, kept);
    return answer;
  }
  const picture = function (set, body) {
    const c = make("canvas", { ariaHidden: "true" });
    root.requestAnimationFrame(function () { if (c.isConnected) N.draw(c, set, { ground: here.tone() }); });
    body.append(c);
    return c;
  };

  // ---------------------------------------------------------------- another time, another person

  function startTimes(visit, onPick) {
    const v = visit.lines ? visit : visitOf(visit), person = { id: v.person || "" };
    here.openSheet("Another time", function (body) {
      const says = line("", "does"), people = make("fieldset", { className: "either" }, make("legend", { className: "visually-hidden", textContent: "With" })), box = make("div");
      let part = null;
      const show = function () {
        if (part) part.destroy();
        says.textContent = person.id ? by(shop().resources, person.id).does : "Whoever has a free table.";
        part = core.parts.times(box, { lines: v.lines, resourceId: person.id || undefined }, { level: 3, focus: false, short: true, heading: false, waitUntil: true, text: { wait_days: "Tell me if something opens", wait_when: "Which day works for you" },
          onPick: onPick, onWait: function (date, until) { startWait(Object.assign({}, v, { person: person.id }), date, until); } });
      };
      [{ id: "", name: "Anyone" }].concat(shop().resources).forEach(function (p) {
        const r = make("input", { type: "radio", name: "with", value: p.id, checked: person.id === p.id });
        r.addEventListener("change", function () { person.id = p.id; if (v.set) here.change({ person: p.id || null }, { keepLead: true }); show(); });
        people.append(make("label", {}, [r, make("span", { textContent: p.name })]));
      });
      body.append(line(v.words + " " + S.time(quoteOf(v.lines).minutes) + "."), people, says, box);
      show();
    });
  }

  // ---------------------------------------------------------------- the booking

  function quoteOf(lines, slot) { return core.local.quote({ kind: "booking", lines: lines, slot: slot }); }
  function visitOf(choice) { return Object.assign({ set: choice, words: S.sentence(shop(), choice), person: choice.person }, S.linesOf(shop(), choice)); }
  function startBooking(choice, slot) { return startVisit(visitOf(choice), slot); }

  async function startVisit(visit, first) {
    await core.parts.load();
    if (core.account.signedIn() && !me) { const answer = await core.account.me(); me = answer.ok ? answer : null; }
    const isKnown = core.account.signedIn() && me;
    const feet = { on: false, old: false, toes: "", poor: false };
    let slot = first, quote = null, idem = null, asked = "", codes = {}, turn = 0, card = isKnown && me.cards.length ? me.cards[0].id : null;

    here.openSheet("", function (body, h) {
      const withWhom = line("", "with"), sum = line("", "money"), terse = line("", "terms"), wrong = trouble(), ways = make("div"), form = make("form", { noValidate: true, className: "step" }), send = go("");
      const other = word("Another time or person", function () { startTimes(Object.assign({}, visit, { lines: now().lines, person: null }), function (picked) { here.stepBack(); drop(picked); }); });
      const feetBox = make("div", { className: "feet" }), whoBox = make("div"), extra = make("div"), codeBox = make("div", { className: "code" });
      body.append(withWhom, other);
      if (visit.set) picture(visit.set, body);
      body.append(line(visit.words), sum);

      function now() {
        const lines = visit.lines.slice(), answers = Object.assign({}, visit.answers);
        if (feet.on) { lines.push({ id: "pedicure", qty: 1, options: feet.old ? ["off-toes"] : [], variants: {} }); if (feet.toes) answers.toes = feet.toes; if (feet.poor) answers.feet = true; }
        return { lines: lines, answers: answers };
      }
      /* The price is there on the same frame. With a code the core has to be asked, and its answer takes over. */
      async function paint(quiet) {
        const mine = ++turn, lines = now().lines;
        quote = quoteOf(lines, slot || undefined);
        show();
        if (!codes.code && !codes.giftCode) return true;
        const answer = await core.quote(Object.assign({ kind: "booking", lines: lines, slot: slot ? { start: slot.start, resourceId: slot.resourceId } : undefined }, codes));
        if (mine !== turn) return true;
        if (answer.ok) { quote = answer; show(); return true; }
        codes = {}; drawCode(why(answer.error), quiet);
        return false;
      }
      function show() {
        h.textContent = slot ? at(slot.start) : "Pick another time";
        withWhom.textContent = (slot ? "With " + who(slot.resourceId) + ", " : "") + S.time(quote.minutes) + "." + (here.zoneDiffers ? " " + shop().address.city + " time." : "");
        sum.textContent = moneyWords(quote);
        terse.textContent = slot ? terms(quote, slot) : "";
        const p = quote.policy;
        send.hidden = !slot;
        send.firstChild.textContent = quote.dueNowCents ? (card ? "Pay " + money(quote.dueNowCents) + " and book" : "Next, the " + money(quote.dueNowCents) + " deposit") : p.needsCard && !card ? "Next, a card" : "Book it";
      }
      function drop(picked) { slot = picked; tell(wrong, ""); ways.replaceChildren(); paint(); h.focus({ preventScroll: true }); }

      /* A pedicure makes the visit longer. A time that is too short for both is dropped, and she is told. */
      async function fits() {
        const lines = now().lines, was = first, whom = was.resourceId, date = core.time.parts(was.start).date;
        paint(); tell(wrong, ""); ways.replaceChildren();
        const day = await core.slots({ lines: lines, date: date, resourceId: whom });
        if (lines.length !== now().lines.length || !day.ok) return;
        if (day.slots.some(function (s) { return s.start === was.start; })) { slot = was; paint(); return; }
        slot = null; paint();
        const near = await S.timesFor(core, lines, whom), list = [near.first].concat(near.others).filter(Boolean);
        if (slot) return;
        tell(wrong, S.clock(core, was.start) + " is too short for both." + (list.length ? " " + who(whom) + " has room for both here:" : " Pick another time, or leave the pedicure for another day."));
        ways.replaceChildren(slotButtons(list, function (s) { first = s; drop(s); }));
      }
      function drawFeet() {
        const s = service("pedicure"), old = by(shop().options, "off-toes");
        feetBox.replaceChildren(check(s.name + " right after, " + money(s.priceCents) + ", " + S.time(s.minutes), feet.on, function (on) { feet.on = on; drawFeet(); fits(); feetBox.querySelector("input").focus(); }));
        if (!feet.on) return;
        const more = make("div", { className: "more" }), f = make("div");
        more.append(check("Old gel comes off first, " + money(old.priceCents) + ", " + S.time(old.minutes), feet.old, function (on) { feet.old = on; fits(); }), f);
        const handle = fields(f, s.questions.map(function (q) { return Object.assign({}, q, { value: q.id === "toes" ? feet.toes : feet.poor }); }));
        f.addEventListener("change", function () { const r = handle.read(); feet.toes = r.toes || ""; feet.poor = r.feet === true; });
        feetBox.append(more);
      }

      // ---- a gift card or a code
      function drawCode(words, quiet) {
        const say = trouble();
        codeBox.replaceChildren();
        if (codes.code || codes.giftCode) {
          codeBox.append(line(codes.code ? "Code " + codes.code + " is on." : "The gift card is on."), word("Take it off", function () { codes = {}; typed.code = ""; drawCode(); paint(); }));
          return;
        }
        if (!words && !typed.code && !codeBox.dataset.open) { codeBox.append(word("Gift card or code", function () { codeBox.dataset.open = "1"; drawCode(); codeBox.querySelector("input").focus(); })); return; }
        const input = make("input", { autocomplete: "off", autocapitalize: "characters", spellcheck: false, enterKeyHint: "done", value: typed.code, id: "code" });
        input.addEventListener("input", function () { typed.code = input.value; });
        input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); use(); } });
        codeBox.append(make("label", { htmlFor: "code", textContent: "Gift card or code" }), make("div", { className: "row" }, [input, word("Use it", function () { use(); })]), say);
        tell(say, words);
        if (words) { input.setAttribute("aria-invalid", "true"); if (!quiet) input.focus(); }
      }
      async function use(quiet) {
        const plain = typed.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!plain) return;
        codes = plain.length === 16 ? { giftCode: plain } : { code: typed.code.trim().toUpperCase() };      // a gift card has sixteen letters and numbers, a code of the studio never has
        if (await paint(quiet)) { drawCode(); if (!quiet) codeBox.querySelector("button").focus(); }
      }

      // ---- who she is
      const asks = visit.lines.reduce(function (all, l) { return all.concat((service(l.id).questions || []).filter(function (q) { return !visit.set || q.id === "reaction"; })); }, []).map(function (q) {
        return Object.assign({}, q, q.id === "color" ? { label: "Color, if you know it" } : {}, { value: q.id === "reaction" ? typed.reaction : undefined });
      });
      if (isKnown) whoBox.append(line("Booking as " + me.client.name + ", " + me.client.email + ".", "with"));
      const f = fields(extra, (isKnown ? [] : contact(true)).concat(asks)), note = line("Thanks. We’ll write to you before the visit, and we may want to test one nail first.", "note");
      const itch = extra.querySelector("[name=reaction]");
      note.hidden = !typed.reaction;
      if (itch) itch.closest(".c-fields__field").append(note);
      extra.addEventListener("input", function () { const r = f.read(); ["name", "email", "phone"].forEach(function (k) { if (!isKnown) typed[k] = r[k] || ""; }); typed.reaction = r.reaction === true; note.hidden = !typed.reaction; });
      extra.addEventListener("change", function () { note.hidden = !(itch && itch.checked); });

      const cards = make("fieldset", { className: "either cards" }, make("legend", { textContent: "Pay with" }));
      if (card) me.cards.map(function (c) { return { id: c.id, name: (c.brand ? c.brand.charAt(0).toUpperCase() + c.brand.slice(1) : "Card") + " ending " + c.last4 }; }).concat({ id: "", name: "Another card" }).forEach(function (c) {
        const r = make("input", { type: "radio", name: "card", value: c.id, checked: c.id === card });
        r.addEventListener("change", function () { card = c.id || null; paint(); });
        cards.append(make("label", {}, [r, make("span", { textContent: c.name })]));
      });
      const again = visit.set && !(isKnown && me.client.marketingOk) ? check(visit.set.length === "own" ? "Email me in three weeks, when it’s time again" : "Email me in three weeks, when it’s time for a fill", typed.news, function (on) { typed.news = on; }) : null;

      if (visit.set) { drawFeet(); form.append(feetBox); }
      form.append(whoBox, extra);
      if (again) form.append(again);
      if (!isKnown) form.append(keepBox());
      form.append(codeBox);
      if (card) form.append(cards);
      form.append(terse, wrong, ways, send);
      body.append(form);
      drawCode(); paint();
      if (typed.code) use(true);

      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        tell(wrong, ""); ways.replaceChildren();
        if (!slot || !f.good()) return;
        const read = f.read(), it = now(), answers = Object.assign({}, it.answers), args = { lines: it.lines, slot: { start: slot.start, resourceId: slot.resourceId }, answers: answers, agreed: true, expectCents: quote.dueNowCents };
        asks.forEach(function (q) { if (read[q.id] !== undefined && read[q.id] !== false) answers[q.id] = read[q.id]; });
        if (!isKnown) { args.client = { name: typed.name.trim(), email: typed.email.trim() }; if (typed.phone.trim()) args.client.phone = typed.phone.trim(); remembered(); }
        if (typed.news && visit.set) args.marketingOk = true;
        if (card && (quote.dueNowCents || quote.policy.needsCard)) args.cardId = card;
        Object.assign(args, codes);
        const key = JSON.stringify(args);
        if (key !== asked || !idem) { asked = key; idem = core.idem(); }      // the same booking sent twice is one booking. A changed one is another
        const mine = slot, made = await press(send, function () { return core.book.start(Object.assign({ idem: idem }, args)); });
        if (!made) return;
        if (!made.ok) return refuse(made.error, mine);
        here.askTimes();
        if (!made.payment) return booked(made.booking, made.token);
        pay(made, mine);
      });

      /* Every refusal says what happened, and has its way on. What she typed stays. */
      function refuse(error, lost) {
        if (error.code === "expired") idem = null;
        if (error.field === "expectCents" && error.quote) { quote = error.quote; show(); tell(wrong, "The price has changed since you opened this. It says the new one now."); return; }
        if (["code_invalid", "gift_invalid", "gift_empty"].includes(error.code)) { codes = {}; drawCode(why(error)); paint(); return; }
        if (["name", "email", "phone"].includes(String(error.field || "").split(".").pop()) && f.showError(error)) return;
        const near = error.next || error.slots;
        if (["slot_taken", "closed", "too_soon", "too_far"].includes(error.code)) { slot = null; show(); }
        tell(wrong, why(error, lost) + (near && near.length ? " Still free:" : ""));
        if (near && near.length) ways.replaceChildren(slotButtons(near, function (s) { first = s; drop(s); }));
        else if (["slot_taken", "closed", "too_soon", "too_far"].includes(error.code)) ways.replaceChildren(word("Pick another time", function () { other.click(); }));
        wrong.scrollIntoView({ block: "center" });
        here.askTimes();
      }

      // ---- the deposit
      function pay(made, mine) {
        let part = null, isOver = false;
        const exact = terms(made.quote, mine, true), payment = Object.assign({}, made.payment, { summary: [], sentences: { cancel: exact } });
        spare.set(OPEN, { booking: {}, token: made.token, payment: { id: made.payment.id, token: made.payment.token } });
        here.openSheet(made.payment.amountCents ? "The " + money(made.payment.amountCents) + " deposit" : "A card for the table", function (box) {
          const step = make("div", { className: "step" });
          box.append(line(at(mine.start) + " with " + who(mine.resourceId) + ". " + moneyWords(made.quote)), step);
          part = core.parts.pay(step, payment, { what: "booking", token: made.token, heading: false, level: 3, focus: false, appearance: look(), on: refused(step), query: { lines: now().lines },
            text: { kept: "We hold " + S.clock(core, mine.start) + " for you for {minutes} minutes.", error_expired: why({ code: "expired" }, mine), error_slot_taken: why({ code: "slot_taken" }, mine), restart: "Back to your booking", lost_next: "Still free:" },
            onNext: function (s) { first = s; here.stepBack(); drop(s); }, onRestart: function () { here.stepBack(); } });
          part.promise.then(function (paid) {
            if (!paid) return;
            isOver = true; idem = null; spare.set(OPEN, null);
            if (paid.ok) booked(paid.booking || made.booking, made.token, paid);
            here.askTimes();
          });
        }, function () {                             // she went back: the table is free again at once, not after ten minutes
          if (isOver) { part.destroy(); return; }
          part.destroy(); idem = null; spare.set(OPEN, null);
          core.pay.leave(made).then(function (left) { if (left.paid) booked(left.paid.booking || made.booking, made.token, left.paid); here.askTimes(); });
        });
      }
    });
  }

  /* A card that is refused, in the studio's words. The bank's own way out (approve it, start again) keeps the core's. */
  function refused(box) {
    return function (what, detail) { const e = box.querySelector(".c-pay__error"); if (what === "declined" && detail.code === "payment_failed" && e) e.textContent = "The bank said no. Nothing was charged. Try another card."; };
  }

  /* Colors and corners for the card field of the payment service, once it is live. */
  function look() {
    const s = getComputedStyle(doc.documentElement), v = function (name) { return s.getPropertyValue(name).trim(); };
    return { theme: "flat", variables: { colorPrimary: v("--ink"), colorBackground: v("--ground"), colorText: v("--ink"), colorTextSecondary: v("--soft"), colorDanger: v("--ink"), borderRadius: "10px", fontSizeBase: "17px" }, rules: { ".Input": { border: "2px solid " + v("--ink") } } };
  }

  // ---------------------------------------------------------------- booked

  function booked(booking, token, paid) {
    const s = S.setOf(shop(), booking), choice = s && s.color ? S.choiceOf(shop(), booking, s.service === "fill" ? "fill" : "again") : null, href = shop().links.manage + "#m=" + encodeURIComponent(token);
    const soon = booking.start < core.time.now() + 6 * 86400000, p = core.time.parts(booking.start), waiting = paid && paid.status === "processing";
    const day = S.dayWord(core, booking.start), when = (day.startsWith("to") ? day : (soon ? S.DAYS[p.dow] : S.longDay(core, booking.start))) + " at\u00a0" + S.clock(core, booking.start) + " with\u00a0" + booking.resourceName + ".";
    here.openSheet((waiting ? "Almost booked: " : "Booked. ") + when.charAt(0).toUpperCase() + when.slice(1), function (body) {
      const off = booking.lines.reduce(function (all, l) { return all.concat(l.options.map(function (o) { return o.id; })); }, []), isSet = !!s;
      if (choice) picture(choice, body);
      if (waiting) body.append(line(paid.message || "Your payment is still going through. We’ll email you when it’s done."));
      body.append(choice ? line(S.sentence(shop(), choice) + " Your set is kept with the booking.") : line(small(booking.lines)));
      if (choice && by(booking.lines, "pedicure")) body.append(line("Then a gel pedicure."));
      const q = booking.quote, had = booking.paid || 0;
      body.append(line((had ? money(had) + " paid. " : "") + (booking.due ? money(booking.due) + " at the table." : q.totalCents ? "Nothing left to pay." : "Nothing to pay."), "money"));
      if (isSet) body.append(line(off.includes("off-gel") ? "We’ll take off the gel first, that’s in the time. Don’t peel anything off." : off.includes("off-ext") ? "We’ll take off what’s on there first, that’s in the time. Don’t peel anything off." : off.includes("off-ours") ? "We’ll take off our old set first, that’s in the time. Don’t peel anything off." : "Come with your nails as they are. Don’t peel anything off."));
      const a = shop().address, file = core.ics(booking, { title: "Nails at " + shop().name, note: [choice ? S.sentence(shop(), choice) : small(booking.lines), "With " + booking.resourceName, shop().phoneLabel].join("\n") });
      body.append(line(a.line1 + ", " + a.city + "."), make("p", { className: "ways" }, [make("a", { href: file, download: "slow-magnet.ics", textContent: "Add to calendar" }), make("a", { href: href, textContent: "Move or cancel" }),
        make("a", { href: doc.querySelector("#find .ways a").href, target: "_blank", rel: "noopener", textContent: "Directions" })]));
      const post = mail(href);
      if (post) body.append(post);
      const after = make("div", { className: "after" });
      body.append(after, preview() || "");
      if (!waiting) core.manage.get(token).then(function (known) { if (known.ok && after.isConnected) next(after, known, token, isSet); });
    });
    here.lastStep();
    typed.code = "";
  }
  /* What is still worth doing before the visit: pictures, and the questions before a new set. Neither is needed to come. */
  function next(after, known, token, isSet) {
    if (isSet) { const place = make("div"); after.append(place); core.parts.pictures(place, token, { known: known, level: 3, focus: false, text: { who: "Only you and the studio see them." } }); }
    known.forms.filter(function (one) { return !one.done; }).forEach(function (one) {
      const form = by(shop().forms, one.id), box = make("div", { className: "asks" }), body = make("div"), open = word("Answer them", function () { draw(); });
      box.append(make("h3", { textContent: form.name + "." }), line("Two minutes now, or at the table."), body);
      body.append(open);
      after.append(box);
      function draw() {
        const page = make("form", { noValidate: true }), place = make("div"), wrong = trouble(), send = go("Send the answers");
        page.append(place, wrong, send);
        body.replaceChildren(page);
        const f = fields(place, form.fields);
        const firstField = place.querySelector("input, textarea");
        if (firstField) firstField.focus();
        page.addEventListener("submit", async function (e) {
          e.preventDefault(); tell(wrong, "");
          if (!f.good()) return;
          const answer = await press(send, function () { return core.manage.form(token, one.id, f.read()); });
          if (!answer) return;
          if (answer.ok) { const done = make("p", { tabIndex: -1, textContent: "Thanks. That’s with your booking now." }); box.replaceChildren(make("h3", { textContent: form.name + "." }), done); done.focus(); }
          else if (!f.showError(answer.error)) tell(wrong, why(answer.error));
        });
      }
    });
  }

  // ---------------------------------------------------------------- the visits without a set

  function startService(id) {
    const s = service(id), state = { qty: 1, off: "gel", old: false }, table = (s.variants || []).length ? by(shop().variants, "comes-off") : null;
    return here.openSheet(s.name, function (body) {
      const sum = line("", "money"), pick = make("div"), box = make("div", { className: "step" });
      let part = null;
      const visit = function () {
        const lines = [{ id: id, qty: state.qty, options: state.old ? ["off-toes"] : [], variants: table ? { "comes-off": state.off } : {} }];
        return { lines: lines, answers: {}, words: small(lines), set: null };
      };
      const draw = function () {
        const v = visit(), q = quoteOf(v.lines);
        sum.textContent = (q.totalCents ? money(q.totalCents) : "Free") + ", " + S.time(q.minutes) + "." + (q.dueNowCents ? " " + money(q.dueNowCents) + " now, " + money(q.dueLaterCents) + " at the table." : q.totalCents ? " Nothing to pay now." : "");
        if (part) part.destroy();
        part = core.parts.times(box, { lines: v.lines }, { level: 3, focus: false, short: true, heading: false, waitUntil: true, onPick: function (slot) { startVisit(v, slot); }, onWait: function (date, until) { startWait(v, date, until); } });
      };
      const row = function (words, name, list, on, set) {
        const f = make("fieldset", { className: "either" }, make("legend", { textContent: words }));
        list.forEach(function (one) { const r = make("input", { type: "radio", name: name, value: one.id, checked: one.id === on }); r.addEventListener("change", function () { set(one.id); draw(); }); f.append(make("label", {}, [r, make("span", { textContent: one.name })])); });
        pick.append(f);
      };
      if (s.qty && s.qty.label) row("How many nails", "many", Array.from({ length: s.qty.max }, function (_, i) { return { id: i + 1, name: String(i + 1) }; }), 1, function (n) { state.qty = n; });
      if (table) row("What’s on there", "off", table.choices, "gel", function (n) { state.off = n; });
      if (id === "pedicure") { const o = by(shop().options, "off-toes"); pick.append(check("Old gel comes off first, " + money(o.priceCents) + ", " + S.time(o.minutes), false, function (on) { state.old = on; draw(); })); }
      body.append(line(s.desc), pick, sum, box);
      draw();
    });
  }

  // ---------------------------------------------------------------- the waiting list

  function startWait(visit, date, until) {
    const v = visit.lines ? visit : visitOf(visit), from = date || core.time.today(), to = date ? until || null : core.time.addDays(from, shop().booking.horizonDays);
    const noon = function (d) { return core.time.toMs(d, 720); }, days = to && to !== from ? "any day from " + S.shortDay(core, noon(from)) + " to " + S.shortDay(core, noon(to)) : S.longDay(core, noon(from));
    let idem = core.idem();
    return core.parts.load().then(function () { return here.openSheet("We’ll email you if something opens", function (body) {
      const form = make("form", { noValidate: true, className: "step" }), place = make("div"), wrong = trouble(), ways = make("div"), send = go("Put me on the list");
      body.append(line(v.words), line(S.time(quoteOf(v.lines).minutes) + " on " + days + ", " + (v.person ? "with " + who(v.person) : "with anyone") + "."), form);
      form.append(place, wrong, ways, send);
      const f = fields(place, contact(false));
      place.addEventListener("input", function () { const r = f.read(); typed.name = r.name || ""; typed.email = r.email || ""; });
      form.addEventListener("submit", async function (e) {
        e.preventDefault(); tell(wrong, ""); ways.replaceChildren();
        if (!f.good()) return;
        const args = { lines: v.lines, date: from, client: { name: typed.name.trim(), email: typed.email.trim() }, idem: idem };
        if (to) args.until = to;
        if (v.person) args.resourceId = v.person;
        const answer = await press(send, function () { return core.wait.join(args); });
        if (!answer) return;
        if (!answer.ok) {
          idem = core.idem();
          if (f.showError(answer.error)) return;
          const free = (answer.error.slots || []).slice(0, 4);
          tell(wrong, free.length ? "There’s a table already:" : why(answer.error));
          ways.replaceChildren(free.length ? slotButtons(free, function (slot) { startVisit(v, slot); }) : "");
          return;
        }
        here.openSheet("You’re on the list.", function (box) {
          box.append(line("We’ll email " + args.client.email + " when a table opens on " + days + ". It isn’t held for you, so book it when you see it."), mail("account.html#w=" + encodeURIComponent(answer.token)) || "", preview() || "");
        });
        here.lastStep();
      });
    }); });
  }

  // ---------------------------------------------------------------- a gift card

  function giftCard(cents, design) {
    const name = by(shop().gift.designs, design).name, c = make("canvas", { ariaHidden: "true", className: "on" }), card = make("div", { className: "card" }, [c, make("p", {}, [make("b", { textContent: money(cents) }), " ", make("span", { textContent: shop().name })])]);
    card.dataset.ink = name === "Champagne" ? "dark" : "light";
    root.requestAnimationFrame(function () { if (c.isConnected) N.card(c, name, here.tone()); });
    return card;
  }
  function startGift(order) {
    let idem = null, asked = "";
    return core.parts.load().then(function () { return here.openSheet("Gift card, " + money(order.amountCents), function (body) {
      const form = make("form", { noValidate: true, className: "step" }), one = make("div"), two = make("div"), wrong = trouble(), send = go("Next, pay " + money(order.amountCents));
      const day = make("input", { type: "date", id: "gift-day", min: core.time.today(), max: core.time.addDays(core.time.today(), 180) }), when = make("div", { className: "c-fields__field" }, [make("label", { htmlFor: "gift-day", className: "c-fields__label", textContent: "Send it on (empty: right away)" }), day]);
      when.hidden = true;
      body.append(giftCard(order.amountCents, order.design), form);
      form.append(one, when, two, line("Good for anything on the list, and it doesn’t expire.", "terms"), wrong, send);
      const f = fields(one, [{ id: "to", type: "name", label: "Who is it for", required: true, autocomplete: "off" }, { id: "toEmail", type: "email", label: "Their email. Leave it empty to print the card yourself", autocomplete: "off" }, { id: "message", type: "long", label: "A few words from you, if you like" }]);
      const g = fields(two, [{ id: "name", type: "name", label: "Your name", required: true, value: typed.name }, { id: "email", type: "email", label: "Your email, for the receipt", required: true, value: typed.email }]);
      one.addEventListener("input", function () { when.hidden = !f.read().toEmail; });
      two.addEventListener("input", function () { const r = g.read(); typed.name = r.name || ""; typed.email = r.email || ""; });
      form.addEventListener("submit", async function (e) {
        e.preventDefault(); tell(wrong, "");
        const a = f.good(), b = g.good();
        if (!a) { one.querySelector("[aria-invalid]").focus(); return; }
        if (!b) return;
        const r = f.read(), args = { amountCents: order.amountCents, design: order.design, to: { name: r.to }, from: { name: typed.name.trim(), email: typed.email.trim() }, expectCents: order.amountCents };
        if (r.toEmail) args.to.email = r.toEmail;
        if (r.message) args.message = r.message;
        if (r.toEmail && day.value && day.value > core.time.today()) args.deliverAt = core.time.toMs(day.value, 9 * 60);
        const key = JSON.stringify(args);
        if (key !== asked || !idem) { asked = key; idem = core.idem(); }
        const made = await press(send, function () { return core.gift.start(Object.assign({ idem: idem }, args)); });
        if (!made) return;
        if (!made.ok) {
          const field = String(made.error.field || "");
          if (made.error.code === "expired") idem = null;
          if (field.startsWith("to.email") && f.showError(Object.assign({}, made.error, { field: "toEmail" }))) return;
          if (field.startsWith("to") || field === "message" ? f.showError(made.error) : g.showError(made.error)) return;
          tell(wrong, why(made.error)); return;
        }
        payGift(made, order, args, function () { idem = null; });
      });
    }); });
  }
  function payGift(made, order, args, over) {
    let part = null, isOver = false;
    here.openSheet("Pay for the card", function (box) {
      const step = make("div", { className: "step" });
      box.append(line("A " + money(order.amountCents) + " card for " + args.to.name + "."), step);
      part = core.parts.pay(step, made.payment, { what: "gift", token: made.token, heading: false, level: 3, focus: false, appearance: look(), on: refused(step), text: { error_expired: "That took a while, so we closed it. Nothing was charged.", restart: "Back to the card" }, onRestart: function () { here.stepBack(); } });
      part.promise.then(function (paid) { if (!paid) return; isOver = true; over(); if (paid.ok) giftDone(made, order, args); });
    }, function () { part.destroy(); if (!isOver) { over(); core.pay.leave(made); } });
  }
  async function giftDone(made, order, args) {
    const got = await core.purchase.get(made.token), href = "account.html#g=" + encodeURIComponent(made.token), code = got.ok && (got.vouchers[0] || {}).shown;
    here.openSheet("The card is ready.", function (body) {
      body.append(giftCard(order.amountCents, order.design));
      if (args.to.email) {
        body.append(line(args.deliverAt ? "It goes to " + args.to.email + " on " + S.longDay(core, args.deliverAt) + "." : "It’s on its way to " + args.to.email + "."));
        if (got.ok && got.demoLink) body.append(make("p", { className: "mail" }, ["In the real one " + args.to.name + " gets it by email. ", make("a", { href: got.demoLink, textContent: "Open what they would see" }), "."]));
      } else body.append(line("Print it, or read out the code. It works at the table and when booking here."), code ? line(code, "voucher") : "");
      body.append(make("p", { className: "ways" }, make("a", { href: href, textContent: args.to.email ? "Your receipt" : "Open and print it" })), preview() || "");
    });
    here.lastStep();
  }

  // ---------------------------------------------------------------- on arrival

  /* Signed in, with a set of ours on: the first line under the answer is the fill for it. */
  function offerFill() {
    const past = S.pastOf(core, me.past), on = S.onNow(shop(), past, core.time.now()), fill = on && S.fillOf(shop(), on, core.time.now());
    if (!fill) return;
    const c = S.choiceOf(shop(), on, "fill"), q = quoteOf(fill.lines), spot = doc.getElementById("aside");
    if (!c || here.choice().lead || here.choice().fill || me.upcoming.some(function (v) { return S.setOf(shop(), v); })) return;
    spot.replaceChildren(word("Fill the set you have on: " + money(q.totalCents) + ", " + S.time(q.minutes) + ".", function () { here.change(c); spot.hidden = true; doc.getElementById("go").focus({ preventScroll: true }); }));
    spot.hidden = false;
  }

  Object.assign(here, { startTimes: startTimes, startBooking: startBooking, startVisit: startVisit, startWait: startWait, startService: startService, startGift: startGift });

  core.ready().then(async function () {
    root.setTimeout(function () { core.parts.load(); }, 1200);
    const back = await core.pay.resume();            // home from the bank's own page
    const open = spare.get(OPEN), next = S.taken();
    if (back && back.ok && back.booking) { spare.set(OPEN, null); booked(back.booking, (back.kept || {}).token, back); return; }
    if (back && !back.ok) here.openSheet("That didn’t go through", function (body) { body.append(line(why(back.error)), line("Your set is still on the hand, and nothing was charged.")); });
    if (open) { spare.set(OPEN, null); core.pay.leave(open).then(function () { here.askTimes(); }); }      // the page was closed in the middle of paying: the table is free again
    if (core.account.signedIn()) { const answer = await core.account.me(); me = answer.ok ? answer : null; if (me) offerFill(); }
    if (next && next.lines) startVisit({ lines: next.lines, answers: {}, words: small(next.lines), set: null }, next.slot);
    else if (next && next.slot) startBooking(here.choice(), next.slot);
    else if (next && next.service) startService(next.service);
  });
  core.on("booking", function (e) { if (e.elsewhere) here.askTimes(); });
  core.on("account", function () { me = null; });
})(window);
