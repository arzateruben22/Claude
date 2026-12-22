/* Using a card, and booking a visit.

   One plain object, `visit`, holds the choice: treatment, day, time, extras, the card it is paid with, who is coming.
   paint() draws the sheet from it. Every question to the core carries the choice it was asked for, and an answer that
   comes back after the choice has changed is dropped.

   It ends where money starts: the button calls Marchbank.startBooking(args, visit) (checkout.js). */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank;
  const core = Marchbank.core, make = Marchbank.make, wrong = Marchbank.wrong, dollars = Marchbank.dollars;
  const service = Marchbank.service, room = Marchbank.room, longDay = Marchbank.longDay, clock = Marchbank.clock;
  const Kit = root.CoreKit;
  const $ = function (id) { return document.getElementById(id); };
  const AT_ONCE = 14;                     // days on the page at a time

  /* ---------- 1. use a gift card ---------- */

  let held = null;                        // { code, balanceCents, service } for this visit to the page only

  $("code").addEventListener("input", function () {
    // Capitals and dashes come by themselves. The caret only moves when somebody types at the end.
    const input = $("code"), atEnd = input.selectionStart === input.value.length;
    const tidy = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16).replace(/(.{4})(?=.)/g, "$1-");
    if (atEnd && tidy !== input.value) input.value = tidy;
    wrong(input);
  });
  $("use-form").addEventListener("submit", async function (event) {
    event.preventDefault();
    const input = $("code"), button = event.target.querySelector(".main"), code = input.value.trim();
    if (code.replace(/[^A-Za-z0-9]/g, "").length < 16) { wrong(input, codeWords({ code: "code_invalid" })); return input.focus(); }
    if (button.getAttribute("aria-disabled") === "true") return;
    button.setAttribute("aria-disabled", "true");
    const answer = await core.gift.check(code);
    button.removeAttribute("aria-disabled");
    if (!answer.ok) { wrong(input, codeWords(answer.error)); return input.focus(); }
    if (!answer.service && !answer.balanceCents) { wrong(input, codeWords({ code: "gift_empty" })); return input.focus(); }
    hold({ code: code, balanceCents: answer.balanceCents, service: answer.service });
    paintUse();
    $("use-found").querySelector("[tabindex]").focus({ preventScroll: true });
  });
  function codeWords(error) {
    const known = { gift_invalid: "We don't know that code. It has 16 letters and numbers, and no letter O or number 1.", gift_empty: "This card has been used up.",
      rate_limited: "Too many tries. Wait ten minutes, or call us and read it out." };
    known.code_invalid = known.not_found = known.invalid = known.gift_invalid;
    return known[error.code] || Marchbank.sayError(error);
  }
  /* The core says what a card is for by its name. */
  function serviceOf(card) { return (card && card.service && core.shop.services.find(function (one) { return one.id === card.service || one.name === card.service; })) || null; }

  function hold(card) { held = card; visit.gift = card; }
  function paintUse() {
    $("use-form").hidden = document.querySelector(".use__line").hidden = !!held;
    $("use-found").hidden = !held;
    $("carried").hidden = !held;
    if (!held) return;
    const one = serviceOf(held), gone = held.service && (!one || one.hidden);
    const words = gone ? "Call us about this one." : one ? "This card is for " + one.name + "." : "There's " + dollars(held.balanceCents) + " on this card. It doesn't expire.";
    $("use-found").replaceChildren(
      make("p", { class: "use__left", tabindex: "-1" }, words),
      gone ? make("a", { class: "main", href: "tel:" + core.shop.phone }, "Call " + core.shop.phoneLabel)
        : make("button", { class: "main", type: "button", onclick: useIt }, "Book with it"),
      make("button", { class: "link", type: "button", onclick: function () { hold(null); $("code").value = ""; paintUse(); paint(); $("code").focus(); } }, "Use a different code"));
    $("carried").textContent = one ? "" : dollars(held.balanceCents) + " on your card. Pick a treatment to book with it.";
    $("carried").hidden = !!one || gone;
  }
  function useIt() {
    const one = serviceOf(held);
    if (one) return choose(one.id, null, true);
    $("prices-title").focus({ preventScroll: true });
    $("prices").scrollIntoView();
  }

  /* ---------- 2. the choice ---------- */

  function blank() { return { serviceId: null, from: null, date: null, slot: null, options: [], gift: held, name: "", email: "", phone: "", note: "", codeOpen: false }; }
  let visit = blank();
  let days = null, slots = null, total = null;      // answers for the choice as it is now
  let asked = 0;                                     // goes up with every choice. An older answer is dropped

  function lines() { return [{ id: visit.serviceId, options: visit.options.slice() }]; }
  function request() { return Object.assign({ kind: "booking", lines: lines(), slot: visit.slot ? { start: visit.slot.start, resourceId: visit.slot.resourceId } : undefined }, visit.gift ? { giftCode: visit.gift.code } : {}); }

  function choose(id, nameOnRow, keepGift) {
    const before = visit;
    visit = Object.assign(blank(), { serviceId: id, from: core.time.today(), name: before.name, email: before.email, phone: before.phone, note: before.note });
    if (!keepGift && held && serviceOf(held) && serviceOf(held).id !== id) visit.gift = null;
    days = slots = total = null;
    askDays();
    Kit.swap(function () { $("booked").hidden = true; $("visit-sheet").hidden = false; paint(); $("visit").scrollIntoView(); }, nameOnRow ? [["treatment", nameOnRow, function () { return document.querySelector(".visit__chosen b"); }]] : [])
      .then(function () { $("visit-title").focus({ preventScroll: true }); });
  }

  async function askDays(jump) {
    const mine = asked += 1;
    slots = null;
    const answer = await core.days({ lines: lines(), from: visit.from, count: AT_ONCE });
    if (mine !== asked) return;
    days = answer.ok ? { list: answer.days } : { error: answer.error };
    const first = answer.ok && answer.days.find(function (day) { return day.open; });
    if (answer.ok && !visit.date && first) { visit.date = first.date; askSlots(); }
    paint();
    if (jump) focusDay();
  }
  async function askSlots() {
    const mine = asked += 1;
    slots = null; total = null; visit.slot = null;
    const date = visit.date;
    const answer = await core.slots({ lines: lines(), date: date });
    if (mine !== asked) return;
    slots = answer.ok ? { list: answer.slots, reason: answer.reason } : { error: answer.error };
    if (answer.ok && !answer.slots.length) slots.next = await nearest(date);
    if (mine === asked) paint("times");
  }
  /* The next day with room, and two of its times. */
  async function nearest(date) {
    const later = ((days && days.list) || []).find(function (day) { return day.date > date && day.open; });
    if (!later) return null;
    const answer = await core.slots({ lines: lines(), date: later.date });
    return answer.ok && answer.slots.length ? { date: later.date, slots: spread(answer.slots) } : null;
  }
  function spread(list) { return list.length < 3 ? list : [list[0], list[Math.floor(list.length * .6)]]; }

  /* At once from the rules in the page, then from the core, which also knows what is on a gift card. */
  function askTotal() {
    total = core.local.quote(request());
    if (!visit.gift) return;
    const mine = asked;
    core.quote(request()).then(function (answer) { if (mine === asked && visit.slot) { total = answer; paint("sum"); } });
  }

  /* ---------- 3. the sheet ---------- */

  const sheet = $("visit-sheet");
  const zones = { top: make("div"), days: make("div"), times: make("div"), rest: make("div"), sum: make("div") };

  function paint(only) {
    const one = service(visit.serviceId);
    if (visit.serviceId && (!one || one.hidden)) visit = blank();
    if (!visit.serviceId) { sheet.className = "visit__sheet needs-js is-list"; return void sheet.replaceChildren.apply(sheet, buildPick()); }
    if (zones.top.parentNode !== sheet) {
      sheet.className = "visit__sheet needs-js";
      sheet.replaceChildren(make("div", { class: "visit__left" }, zones.top, zones.days), make("div", { class: "visit__right" }, zones.times), zones.rest);
      zones.rest.className = "visit__rest";
    }
    if (!only) { fill("top", buildTop(one)); fill("days", buildDays()); }
    if (!only || only === "times") { fill("times", buildTimes()); }
    if (!only || only === "times" || only === "slot") buildRest(one);
    if (only !== "times" && zones.rest.childElementCount) fill("sum", buildSum(one));
  }
  function fill(name, nodes) {
    const zone = zones[name], had = document.activeElement && zone.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    zone.replaceChildren.apply(zone, nodes.filter(Boolean));
    const again = had && Array.from(zone.querySelectorAll("[data-key]")).find(function (node) { return node.dataset.key === had; });
    if (again) again.focus({ preventScroll: true });
  }

  function buildPick() {
    return [make("h3", {}, "Pick a treatment"), make("div", { class: "pick" }, core.shop.services.filter(function (one) { return !one.hidden; }).map(function (one) {
      return make("button", { class: "pick__one", type: "button", onclick: function (event) { choose(one.id, event.currentTarget.firstElementChild); } }, make("b", {}, one.name), make("span", {}, dollars(one.priceCents)));
    }))];
  }

  function buildTop(one) {
    return [make("div", { class: "visit__chosen" }, make("p", {}, make("b", {}, one.name), make("br"), dollars(one.priceCents) + (one.name.includes(one.minutes + " minutes") ? "" : ", " + one.minutes + " minutes")),
      make("button", { class: "link", type: "button", "data-key": "change", onclick: function () { asked += 1; visit = Object.assign(blank(), { name: visit.name, email: visit.email, phone: visit.phone, note: visit.note }); paint(); $("visit-title").focus({ preventScroll: true }); Marchbank.bringUp($("visit")); } }, "Change it"))];
  }

  function buildDays() {
    const today = core.time.today(), last = core.time.addDays(today, core.shop.booking.horizonDays);
    const dates = Array.from({ length: AT_ONCE }, function (none, i) { return core.time.addDays(visit.from, i); });
    const known = new Map(((days && days.list) || []).map(function (day) { return [day.date, day]; }));
    const move = function (by) { visit.from = core.time.addDays(visit.from, by); visit.date = null; visit.slot = null; days = null; askDays(true); paint(); };
    return [
      make("div", { class: "visit__bar visit__block" }, make("h3", { id: "which-day" }, "Which day?"),
        make("span", { class: "visit__turn" },
          visit.from > today ? make("button", { class: "link", type: "button", "data-key": "earlier", onclick: function () { move(-AT_ONCE); } }, "Earlier") : null,
          core.time.addDays(visit.from, AT_ONCE) <= last ? make("button", { class: "link", type: "button", "data-key": "later", onclick: function () { move(AT_ONCE); } }, "Later") : null)),
      days && days.error ? make("p", { class: "problem", role: "alert" }, Marchbank.sayError(days.error)) : null,
      make("p", { class: "visit__month" }, months(dates)),
      make("div", { class: "days", role: "group", "aria-labelledby": "which-day" }, dates.map(function (date) {
        const day = known.get(date), shut = !hoursOn(date) || date > last, full = !shut && day && !day.open;
        const words = new Date(date + "T12:00:00Z");
        const state = shut ? "closed" : full ? (day.reason === "too_soon" ? "over" : "full") : "";
        return make("button", { class: "day" + (state ? " is-" + state : ""), type: "button", disabled: shut || state === "over", "data-key": date, "aria-pressed": String(date === visit.date),
          "aria-label": longDay(date) + (state ? ", " + state : ""), onclick: function () { pickDay(date); } },
        make("span", {}, date === today ? "Today" : new Intl.DateTimeFormat(core.shop.locale, { weekday: "short", timeZone: "UTC" }).format(words)), make("b", {}, String(words.getUTCDate())), make("small", {}, state));
      }))
    ];
  }
  function months(dates) {
    const name = function (date) { return new Intl.DateTimeFormat(core.shop.locale, { month: "long", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z")); };
    const a = name(dates[0]), b = name(dates[dates.length - 1]);
    return a === b ? a : a + " and " + b;
  }
  function hoursOn(date) {
    if (core.shop.closed.includes(date)) return false;
    const one = core.shop.hoursOn[date];
    return !!(one || core.shop.hours[new Date(date + "T12:00:00Z").getUTCDay()] || []).length;
  }
  function focusDay() { const day = sheet.querySelector('.day[aria-pressed="true"]') || sheet.querySelector(".day:not(:disabled)"); if (day) day.focus({ preventScroll: true }); }
  function pickDay(date) { visit.date = date; askSlots(); paint(); }

  function buildTimes() {
    const head = make("h3", { id: "what-time", class: "visit__block" }, visit.date ? "What time on " + weekday(visit.date) + "?" : "What time?");
    if (!visit.date) return [head, make("p", { class: "visit__say", role: "status" }, days ? "Nothing left in these two weeks. Try later days." : "Looking")];
    if (!slots) return [head, make("p", { class: "visit__say", role: "status" }, "Looking")];
    if (slots.error) return [head, make("p", { class: "problem", role: "alert" }, Marchbank.sayError(slots.error)), make("button", { class: "link", type: "button", onclick: function () { askSlots(); paint("times"); } }, "Try again")];
    if (!slots.list.length) return [head, make("p", { class: "visit__say", role: "status" }, fullWords()), make("div", { class: "times__next" }, nextButtons(slots.next)), waitFor()];
    const groups = [["Morning", 0, 720], ["Afternoon", 720, 1020], ["Evening", 1020, 2000]];
    return [head, make("div", { class: "times", role: "group", "aria-labelledby": "what-time" }, groups.map(function (group) {
      const list = slots.list.filter(function (slot) { const at = core.time.parts(slot.start).minutes; return at >= group[1] && at < group[2]; });
      return list.length ? make("div", {}, make("h4", {}, group[0]), make("div", { class: "times__set" }, byHour(list))) : null;
    }))];
  }
  /* One row for an hour, one column for each quarter of it, so a gap in the day shows as a gap. */
  function byHour(list) {
    const hours = [];
    return list.map(function (slot) {
      const at = core.time.parts(slot.start).minutes, hour = Math.floor(at / 60), step = core.shop.booking.slotMinutes;
      if (!hours.includes(hour)) hours.push(hour);
      const node = timeButton(slot);
      if (step === 15) node.style.gridArea = hours.length + " / " + (Math.floor(at % 60 / step) + 1);
      return node;
    });
  }
  function timeButton(slot) {
    const on = !!visit.slot && visit.slot.start === slot.start;
    return make("button", { class: "time", type: "button", "data-key": "t" + slot.start, "aria-pressed": String(on), onclick: function () { pickTime(slot); } }, make("span", {}, clock(slot.start)));
  }
  function weekday(date) { return new Intl.DateTimeFormat(core.shop.locale, { weekday: "long", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z")); }
  function fullWords() {
    const next = slots.next;
    const start = slots.reason === "too_soon" ? "It's too late to book for " + weekday(visit.date) + "." : "Nothing left on " + weekday(visit.date) + ".";
    return start + (next ? " " + (next.date > core.time.addDays(visit.date, 6) ? longDay(next.date) : weekday(next.date)) + " has " + next.slots.map(function (slot) { return clock(slot.start); }).join(" and ") + "." : "");
  }
  function nextButtons(next) {
    if (!next) return [];
    return next.slots.map(function (slot) {
      return make("button", { class: "link", type: "button", onclick: async function () {
        visit.date = next.date;
        await Promise.all([askSlots(), paint()]);
        const same = slots && slots.list && slots.list.find(function (one) { return one.start === slot.start; });
        if (same) pickTime(same);
      } }, "Take " + weekday(next.date) + " at " + clock(slot.start));
    });
  }

  /* A place on the list for a day that is full. */
  function waitFor() {
    const date = visit.date, name = weekday(date);
    const place = make("div");
    const ask = make("button", { class: "link", type: "button", onclick: function () {
      const who = Marchbank.field("Your name", { id: "wait-name", type: "text", autocomplete: "name", value: visit.name });
      const mail = Marchbank.field("Your email", { id: "wait-email", type: "email", inputmode: "email", autocomplete: "email", value: visit.email });
      const idem = core.idem();
      const form = make("form", { novalidate: true, onsubmit: async function (event) {
        event.preventDefault();
        if (!who.input.value.trim()) { wrong(who.input, "Who should we write to?"); return who.input.focus(); }
        if (!Marchbank.goodEmail(mail.input.value)) { wrong(mail.input, "That email looks unfinished."); return mail.input.focus(); }
        const answer = await core.wait.join({ lines: lines(), date: date, client: { name: who.input.value.trim(), email: mail.input.value.trim() }, idem: idem });
        place.replaceChildren(make("p", { class: "visit__say", role: "status" }, answer.ok ? "You're on the list for " + longDay(date) + ". If something opens, we'll email you." : Marchbank.sayError(answer.error)));
      } }, who.nodes, mail.nodes, make("button", { class: "main", type: "submit" }, "Tell me"));
      [who, mail].forEach(function (one) { one.input.addEventListener("input", function () { wrong(one.input); }); });
      place.replaceChildren(form);
      who.input.focus();
    } }, "Tell me if " + name + " opens up");
    place.append(ask);
    return place;
  }

  function pickTime(slot) {
    const first = !visit.slot;
    visit.slot = slot;
    askTotal();
    paint("slot");
    zones.times.querySelectorAll(".time").forEach(function (node) { node.setAttribute("aria-pressed", String(node.dataset.key === "t" + slot.start)); });
    if (first) { const next = zones.rest.querySelector(".panel-title"); if (next) { next.focus({ preventScroll: true }); if (next.getBoundingClientRect().top > root.innerHeight * .6) next.scrollIntoView({ block: "center", behavior: Kit.still() ? "auto" : "smooth" }); } }
  }

  /* Extras, who is coming, and the sum. Built once per treatment, so that what is typed is never drawn over. */
  let restFor = null;
  function buildRest(one) {
    if (!visit.slot) { restFor = null; return zones.rest.replaceChildren(); }
    if (restFor === visit.serviceId && zones.rest.childElementCount) return;
    restFor = visit.serviceId;
    const extras = one.options.map(function (id) { return core.shop.options.find(function (option) { return option.id === id; }); }).filter(Boolean);
    const F = Marchbank.field;
    const name = F("Your name", { id: "visit-name", type: "text", autocomplete: "name", autocapitalize: "words", value: visit.name });
    const email = F("Your email", { id: "visit-email", type: "email", inputmode: "email", autocomplete: "email", autocapitalize: "none", value: visit.email });
    const phone = F("Phone, if we need to reach you that day", { id: "visit-phone", type: "tel", inputmode: "tel", autocomplete: "tel", value: visit.phone });
    const note = F("Allergies, injuries, or anything else your therapist should know?", { id: "visit-note", rows: "3", maxlength: "500", value: visit.note }, "textarea");
    const code = F("Gift card code", { id: "visit-code", type: "text", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", maxlength: "24", value: visit.gift ? visit.gift.code : "" });
    [["name", name], ["email", email], ["phone", phone], ["note", note]].forEach(function (pair) {
      pair[1].input.addEventListener("input", function () { visit[pair[0]] = pair[1].input.value; wrong(pair[1].input); });
    });
    const codeBox = make("div", { hidden: !visit.gift }, code.nodes);
    const haveCode = make("button", { class: "link", type: "button", hidden: !!visit.gift, onclick: function () { haveCode.hidden = true; codeBox.hidden = false; code.input.focus(); } }, "I have a gift card");
    code.input.addEventListener("input", function () { wrong(code.input); });
    code.input.addEventListener("change", async function () {
      const text = code.input.value.trim();
      if (!text) { hold(null); paintUse(); askTotal(); return paint("sum"); }
      const answer = await core.gift.check(text);
      if (text !== code.input.value.trim()) return;
      if (!answer.ok || (!answer.service && !answer.balanceCents)) { visit.gift = null; askTotal(); paint("sum"); return wrong(code.input, codeWords(answer.ok ? { code: "gift_empty" } : answer.error)); }
      hold({ code: text, balanceCents: answer.balanceCents, service: answer.service });
      paintUse(); askTotal(); paint("sum");
    });

    const form = make("form", { class: "visit__form", novalidate: true, onsubmit: function (event) {
      event.preventDefault();
      [name, email].forEach(function (one_) { wrong(one_.input); });
      const badName = !visit.name.trim(), badMail = !Marchbank.goodEmail(visit.email);
      if (badName) wrong(name.input, "Who should we expect?");
      if (badMail) wrong(email.input, "That email looks unfinished.");
      if (badName || badMail) return (badName ? name : email).input.focus();
      const button = zones.sum.querySelector(".main");
      if (!button || button.getAttribute("aria-disabled") === "true") return;
      button.setAttribute("aria-disabled", "true");
      Promise.resolve(Marchbank.startBooking(args(), visit)).finally(function () { button.removeAttribute("aria-disabled"); });
    } },
    make("div", { class: "visit__who" },
      extras.length ? make("fieldset", { class: "visit__block" }, make("legend", { class: "panel-title", tabindex: "-1" }, "Add to it"), make("div", { class: "adds" }, extras.map(function (option) {
        return make("label", {}, make("input", { type: "checkbox", checked: visit.options.includes(option.id), onchange: function (event) { addOption(option.id, event.target.checked); } }),
          option.name + (option.minutes ? ", " + option.minutes + " minutes more" : ""), make("b", {}, dollars(option.priceCents)));
      }))) : null,
      make("h3", { class: "visit__block panel-title", tabindex: "-1" }, "Who is coming?"), name.nodes, email.nodes, phone.nodes, note.nodes, make("div", {}, haveCode, codeBox)),
    zones.sum);
    zones.sum.className = "visit__total";
    zones.rest.replaceChildren(form);
    fill("sum", buildSum(one));
  }

  /* An extra can make the visit longer. The time stays if there is still room for it. */
  async function addOption(id, on) {
    visit.options = visit.options.filter(function (one) { return one !== id; }).concat(on ? [id] : []);
    askTotal();
    paint("sum");
    const mine = asked, slot = visit.slot;
    const answer = await core.slots({ lines: lines(), date: visit.date });
    if (mine !== asked || !answer.ok) return;
    const same = answer.slots.find(function (one) { return one.start === slot.start; });
    slots = { list: answer.slots, reason: answer.reason };
    if (same) visit.slot = same;
    paint("times");
    if (same) { askTotal(); return paint("sum"); }
    visit.slot = slot;
    tight = "With that added, " + clock(slot.start) + " is too short. Pick another time, or leave it out.";
    paint("sum");
    tight = "";
  }
  let tight = "";

  function buildSum(one) {
    if (!visit.slot) return [];
    const where = room(visit.slot.resourceId), when = longDay(visit.date) + " at " + clock(visit.slot.start);
    const quote = total && total.ok ? total : null;
    const extras = visit.options.map(function (id) { return core.shop.options.find(function (option) { return option.id === id; }).name.toLowerCase(); });
    const nodes = [make("h3", { class: "visit__sum" }, one.name + (extras.length ? ", with " + extras.join(" and ") : "") + ". " + when + (where ? ", in the " + where.name : "") + ". " + (quote ? dollars(quote.totalCents) + "." : ""))];
    if (tight) return nodes.concat(make("p", { class: "problem", role: "alert" }, tight));
    if (total && !total.ok) return nodes.concat(make("p", { class: "problem", role: "alert" }, Marchbank.sayError(total.error)));
    if (!quote) return nodes;
    const now = quote.dueNowCents, later = quote.dueLaterCents, byCard = quote.giftCents, waiting = quote.partial && visit.gift;
    nodes.push(make("p", { class: "visit__money", "aria-live": "polite" }, waiting ? "Looking at your gift card" : byCard && !now && !later ? "The gift card covers all of it. Nothing to pay."
      : byCard ? "The gift card covers " + dollars(byCard) + ". " + (now ? dollars(now) + " now" + (later ? ", " : ".") : "") + (later ? dollars(later) + " at the visit." : "")
        : dollars(now) + " now, " + dollars(later) + " at the visit."));
    nodes.push(make("p", { class: "visit__terms" }, terms(quote)));
    nodes.push(make("button", { class: "main", type: "submit", "data-key": "go", "aria-disabled": waiting ? "true" : null }, now ? "Book, " + dollars(now) + " now" : byCard ? "Book with the gift card" : "Book it"));
    return nodes;
  }
  /* What happens if plans change, built from the numbers the core worked out for this very visit. */
  function terms(quote) {
    const policy = quote.policy, fee = dollars(policy.lateFeeCents);
    if (!policy.cancelBy) return policy.sentences.cancel;
    const soon = visit.slot.start - core.time.now() < policy.cancelHours * 3600000;
    if (soon) return "This visit is less than " + policy.cancelHours + " hours away. You can cancel free for " + policy.graceMinutes + " minutes after you book. After that the " + fee + " stays with us.";
    const by = core.time.parts(policy.cancelBy);
    return "Free to cancel or move until " + clock(policy.cancelBy) + " on " + longDay(by.date) + ". After that the " + fee + " stays with us.";
  }

  /* The visit as core.book.start() takes it (without the idem key). The terms stood above the button. */
  function args() {
    return Object.assign({ lines: lines(), slot: { start: visit.slot.start, resourceId: visit.slot.resourceId }, agreed: true,
      client: Object.assign({ name: visit.name.trim(), email: visit.email.trim() }, visit.phone.trim() ? { phone: visit.phone.trim() } : {}) },
    visit.note.trim() ? { note: visit.note.trim() } : {}, visit.gift ? { giftCode: visit.gift.code } : {});
  }

  /* ---------- 4. what checkout.js uses ---------- */

  Marchbank.visiting = {
    get visit() { return visit; },
    get days() { return days; },
    choose: choose,
    args: args,
    /* A gift card from the page its owner opened. Kept for this visit to the page only. */
    useCode: function (card) { hold(card); paintUse(); },

    codeProblem: function (error) { $("code").value = "K7RM-2QPD-XW4H-9TBC"; wrong($("code"), codeWords(error)); $("use").scrollIntoView(); },
    /* The day that is chosen, as it looks with nothing left on it. */
    showFull: async function () { asked += 1; const day = visit.date; days.list.find(function (one) { return one.date === day; }).open = false; slots = { list: [], reason: "full", next: await nearest(day) }; paint(); },

    /* The payment step, in place of the button. */
    pay: function () {
      const place = make("div", { id: "visit-pay" }), now = total && total.ok ? total.dueNowCents : 0;
      const button = zones.sum.querySelector(".main");
      if (button) button.replaceWith(place); else zones.sum.append(place);
      return { el: place, label: now ? "Pay " + dollars(now) + " and book" : "Book" };
    },
    failed: function (error, minutesLeft) {
      const text = error && error.code === "payment_failed" ? "Your bank said no and nothing was charged. We're keeping " + clock(visit.slot.start) + " for you" + (minutesLeft ? " for " + minutesLeft + " more minutes" : "") + "." : Marchbank.sayError(error);
      let line = zones.sum.querySelector(".problem");
      if (!line) { line = make("p", { class: "problem", role: "alert" }); (zones.sum.querySelector(".main, #visit-pay") || zones.sum.lastElementChild).before(line); }
      line.textContent = text;
      line.scrollIntoView({ block: "nearest" });
    },
    /* Somebody else was quicker. error.next: the nearest free times. */
    taken: function (error) {
      const was = visit.slot, next = ((error && error.next) || []).slice(0, 3);
      const words = "Someone just took " + clock(was.start) + "." + (next.length ? " The nearest are " + list(next.map(function (slot) { return clock(slot.start); })) + "." : " Pick another time.");
      const date = visit.date;
      askSlots(); paint("times");
      zones.rest.replaceChildren(make("p", { class: "problem visit__block", role: "alert", tabindex: "-1" }, words), make("div", { class: "times__next" }, next.map(function (slot) {
        return make("button", { class: "link", type: "button", onclick: function () { visit.date = core.time.parts(slot.start).date; restFor = null; if (visit.date !== date) paint(); pickTime(slot); } }, "Take " + clock(slot.start));
      })));
      zones.rest.firstElementChild.focus({ preventScroll: true });
      zones.rest.scrollIntoView({ block: "center" });
    },
    /* links: { calendar, manage } */
    booked: function (booking, links) {
      const one = service(visit.serviceId), slot = visit.slot || { start: booking.startAt }, where = room(booking.resourceId || slot.resourceId);
      const start = booking.startAt || slot.start, to = links || {};
      const demo = core.mode === "demo";
      $("booked").className = "booked";
      $("booked").dataset.paper = where ? where.id : "leaf";
      $("booked").replaceChildren(make("div", { class: "booked__label" }, make("h3", { tabindex: "-1" }, "You're booked."),
        make("p", {}, make("b", {}, one ? one.name : ""), ". " + longDay(core.time.parts(start).date) + " at " + clock(start) + (where ? ", in the " + where.name : "") + "."),
        make("p", {}, "Come ten minutes early. There's tea."),
        demo ? make("p", {}, core.previewLine()) : null,
        make("p", { class: "booked__links" }, to.calendar ? make("a", { class: "link", href: to.calendar, download: "marchbank.ics" }, "Add to calendar") : null,
          to.manage ? make("a", { class: "link", href: to.manage }, "Move it") : null, to.manage ? make("a", { class: "link", href: to.manage }, "Cancel it") : null, make("a", { class: "link", href: "#find" }, "Directions"))));
      Kit.swap(function () { sheet.hidden = true; $("booked").hidden = false; }).then(function () { $("booked").querySelector("h3").focus({ preventScroll: true }); Marchbank.bringUp($("visit")); });
      visit = blank(); restFor = null;
    }
  };
  function list(words) { return words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words[words.length - 1]; }

  /* From the page a card opens: index.html#c= and the code. */
  async function takeUpCode() {
    const code = core.token("c");
    if (!code) return;
    const answer = await core.gift.check(code);
    if (answer.ok && (answer.service || answer.balanceCents)) { hold({ code: code, balanceCents: answer.balanceCents, service: answer.service }); paintUse(); return useIt(); }
    $("code").value = code;
    wrong($("code"), codeWords(answer.ok ? { code: "gift_empty" } : answer.error));
    $("use").scrollIntoView();
  }

  paint();
  takeUpCode();
  core.on("catalog", function () { paint(); });
})(window);
