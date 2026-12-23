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
  const Kit = root.CoreKit, trail = Marchbank.trail;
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
    const known = { gift_invalid: "We don’t know that code. It has 16 letters and numbers, and no letter O or number 1.", gift_empty: "This card has been used up.",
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
    const words = gone ? "Call us about this one." : one ? "This card is for " + one.name + "." : "There’s " + dollars(held.balanceCents) + " on this card. It doesn’t expire.";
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

  function blank() { return { serviceId: null, from: null, date: null, slot: null, options: [], gift: held, name: "", email: "", phone: "", note: "", keep: false }; }
  /* Who is coming: what was typed before, or who is signed in, or who asked this phone to remember them. */
  function person() {
    if (visit && (visit.name || visit.email)) return { name: visit.name, email: visit.email, phone: visit.phone, note: visit.note, keep: visit.keep };
    const known = Marchbank.me || core.recall("me") || {};
    return { name: known.name || "", email: known.email || "", phone: known.phone || "", note: visit ? visit.note : "", keep: !!core.recall("me") };
  }
  let visit = null;
  visit = blank();
  let days = null, slots = null, total = null;      // answers for the choice as it is now
  let asked = 0;                                     // goes up with every choice. An older answer is dropped

  function lines() { return [{ id: visit.serviceId, options: visit.options.slice() }]; }
  function request() { return Object.assign({ kind: "booking", lines: lines(), slot: visit.slot ? { start: visit.slot.start, resourceId: visit.slot.resourceId } : undefined }, visit.gift ? { giftCode: visit.gift.code } : {}); }

  /* with: { options, date, start } to begin with, from the account or from the waiting list. */
  function choose(id, nameOnRow, keepGift, with_) {
    const who = person(), one = service(id);
    const more = with_ || (visit.slot ? { date: visit.date, start: visit.slot.start } : before) || {};
    before = null;
    if (paying) closePay();
    if (trail.now.visit) trail.set({ visit: "choice" }); else trail.open({ visit: "choice", booked: null });
    visit = Object.assign(blank(), { serviceId: id, from: core.time.today() }, who);
    visit.options = (more.options || []).filter(function (option) { return one.options.includes(option); });
    if (more.date && more.date >= visit.from) { visit.date = more.date; while (core.time.addDays(visit.from, AT_ONCE) <= more.date) visit.from = core.time.addDays(visit.from, AT_ONCE); }
    if (!keepGift && held && serviceOf(held) && serviceOf(held).id !== id) visit.gift = null;
    days = slots = total = null;
    restFor = gone = null;
    askDays();
    if (visit.date) askSlots(more.start);
    Kit.swap(function () { $("booked").hidden = true; sheet.hidden = false; paint(); $("visit").scrollIntoView(); }, nameOnRow ? [["treatment", nameOnRow, function () { return document.querySelector(".visit__chosen b"); }]] : [])
      .then(function () { $("visit-title").focus({ preventScroll: true }); });
  }
  /* The treatment is put down again. The name, the note and the time are kept for the next one. */
  let before = null;
  function putDown() {
    asked += 1;
    before = visit.slot ? { date: visit.date, start: visit.slot.start } : null;
    const who = person();
    visit = Object.assign(blank(), who);
    restFor = gone = null;
    paint();
  }

  /* The phone's Back button: out of the payment step, then out of the treatment. */
  trail.on(function (now) {
    if (now.booked && $("booked").hidden) return showBooked(now.booked, true);
    if (!now.booked && !$("booked").hidden) { $("booked").hidden = true; sheet.hidden = false; return paint(); }
    if (paying && now.visit !== "pay") closePay();
    if (visit.serviceId && !now.visit) {
      const row = document.querySelector("[data-service=" + visit.serviceId + "] [data-do=book]");
      putDown();
      if (row) row.focus({ preventScroll: true });
    }
  });

  async function askDays(jump) {
    const mine = visit.date ? asked : asked += 1;           // with a day given, its times are asked for at the same moment
    const wanted = visit;
    const answer = await core.days({ lines: lines(), from: visit.from, count: AT_ONCE });
    if (visit.date ? wanted !== visit : mine !== asked) return;
    days = answer.ok ? { list: answer.days } : { error: answer.error };
    const first = answer.ok && answer.days.find(function (day) { return day.open; });
    if (answer.ok && !visit.date && first) { visit.date = first.date; askSlots(); }
    paint();
    if (jump) focusDay();
  }
  /* start: the time to choose as soon as the answer is there, when it is still free. */
  async function askSlots(start) {
    const mine = asked += 1;
    slots = null; total = null; visit.slot = null;
    const date = visit.date;
    const answer = await core.slots({ lines: lines(), date: date });
    if (mine !== asked) return;
    slots = answer.ok ? { list: answer.slots, reason: answer.reason } : { error: answer.error };
    if (answer.ok && !answer.slots.length) slots.next = await nearest(date);
    if (mine !== asked) return;
    const same = start && answer.ok && answer.slots.find(function (slot) { return slot.start === start; });
    if (start && answer.ok && answer.slots.length && !same) {
      gone = make("p", { class: "problem visit__block", role: "status" }, clock(start) + " isn’t free for " + (service(visit.serviceId).say || "that") + ". Pick another time.");
    }
    paint("times");
    if (same) pickTime(same);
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
    if (paying) return;                              // nothing moves under somebody who is paying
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
    const again = $("again").hidden ? null : $("again").firstElementChild;
    return [make("h3", {}, "Pick a treatment"), again ? make("button", { class: "link", type: "button", onclick: function () { again.click(); } }, again.textContent) : "", make("div", { class: "pick" }, core.shop.services.filter(function (one) { return !one.hidden; }).map(function (one) {
      return make("button", { class: "pick__one", type: "button", onclick: function (event) { choose(one.id, event.currentTarget.firstElementChild); } }, make("b", {}, one.name), make("span", {}, dollars(one.priceCents)));
    }))];
  }

  function buildTop(one) {
    return [make("div", { class: "visit__chosen" }, make("p", {}, make("b", {}, one.name), make("br"), dollars(one.priceCents) + (one.name.includes(one.minutes + " minutes") ? "" : ", " + one.minutes + " minutes")),
      make("button", { class: "link", type: "button", "data-key": "change", onclick: function () { trail.set({ visit: null }); putDown(); $("visit-title").focus({ preventScroll: true }); Marchbank.bringUp($("visit")); } }, "Change it"))];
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
  function pickDay(date) { gone = null; visit.date = date; askSlots(); paint(); }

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
    const start = slots.reason === "too_soon" ? "It’s too late to book for " + weekday(visit.date) + "." : "Nothing left on " + weekday(visit.date) + ".";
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
        if (!answer.ok) { wrong(answer.error.field === "client.email" ? mail.input : who.input, Marchbank.sayError(answer.error)); return; }
        place.replaceChildren.apply(place, [make("p", { class: "visit__say", role: "status" }, "You’re on the list for " + longDay(date) + ". If something opens, we’ll email you.")].concat(core.mode !== "demo" || !answer.token ? [] : [
          make("p", { class: "visit__say" }, "In the real one the email has a link to your place on the list. ", make("a", { class: "link", href: "account.html#w=" + encodeURIComponent(answer.token) }, "Open it here")),
          make("p", { class: "visit__say" }, core.previewLine())]));
      } }, who.nodes, mail.nodes, make("button", { class: "main", type: "submit" }, "Tell me"));
      [who, mail].forEach(function (one) { one.input.addEventListener("input", function () { wrong(one.input); }); });
      place.replaceChildren(form);
      who.input.focus();
    } }, "Tell me if " + name + " opens up");
    place.append(ask);
    return place;
  }

  function pickTime(slot) {
    const first = !visit.slot || !zones.rest.querySelector(".visit__form");
    visit.slot = slot;
    askTotal();
    paint("slot");
    zones.times.querySelectorAll(".time").forEach(function (node) { node.setAttribute("aria-pressed", String(node.dataset.key === "t" + slot.start)); });
    if (first && !quietly) { const next = zones.rest.querySelector(".panel-title"); if (next) { next.focus({ preventScroll: true }); if (next.getBoundingClientRect().top > root.innerHeight * .6) next.scrollIntoView({ block: "center", behavior: Kit.still() ? "auto" : "smooth" }); } }
  }

  /* Extras, who is coming, and the sum. Built once per treatment, so that what is typed is never drawn over. */
  let restFor = null;
  let gone = null;                                   // "Someone just took 2:30 PM", until another time is chosen
  function buildRest(one) {
    if (!visit.slot) {
      restFor = null;
      if (!gone || gone.parentNode !== zones.rest) zones.rest.replaceChildren.apply(zones.rest, gone ? [gone] : []);
      return;
    }
    gone = null;
    if (restFor === visit.serviceId && zones.rest.querySelector(".visit__form")) return;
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
    const keep = make("label", { class: "tick" }, make("input", { type: "checkbox", checked: visit.keep, onchange: function (event) { visit.keep = event.target.checked; } }), "Remember me on this device");
    const codeBox = make("div", { hidden: !visit.gift }, code.nodes);
    const haveCode = make("button", { class: "link", type: "button", hidden: !!visit.gift, onclick: function () { haveCode.hidden = true; codeBox.hidden = false; code.input.focus(); } }, "I have a gift card");
    code.input.addEventListener("input", function () { wrong(code.input); });
    code.input.addEventListener("change", async function () {
      const text = code.input.value.trim();
      if (visit.gift && visit.gift.code === text) return;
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
      make("h3", { class: "visit__block panel-title", tabindex: "-1" }, "Who is coming?"), name.nodes, email.nodes, phone.nodes, keep, note.nodes, make("div", {}, haveCode, codeBox)),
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
  let quietly = false;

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
    if (paying) return nodes.concat(make("p", { class: "visit__for" }, "For " + [visit.name.trim(), visit.email.trim()].filter(Boolean).join(", ") + "."));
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

    /* The payment step. Only the sum and the card are left on the sheet, so nothing can be changed under a payment.
       about: { cents, minutes }. -> { el, label, terms, shown } */
    pay: function (about) {
      const place = make("div", { id: "visit-pay" }), amount = dollars(about.cents), quote = total;
      const shown = new Promise(function (done) {
        trail.open({ visit: "pay" });
        Kit.swap(function () {
          paying = make("div", { class: "visit__pay" }, make("h3", { class: "panel-title", tabindex: "-1" }, "Pay " + amount + " now"),
            make("p", {}, "We’re keeping " + clock(visit.slot.start) + " for you for " + minutes(about.minutes) + "."), place,
            make("button", { class: "link", type: "button", onclick: back }, "Go back"));
          fill("sum", buildSum(service(visit.serviceId)));
          zones.sum.after(paying);
          sheet.classList.add("is-paying");
          setTimeout(done);
        }).then(function () { if (paying) { paying.firstElementChild.focus({ preventScroll: true }); Marchbank.bringUp($("visit")); } });
      });
      function back() { trail.back(function () { return !!paying; }, function () { trail.set({ visit: "choice" }); closePay(); }); }
      return { el: place, label: "Pay " + amount + " and book", terms: quote && quote.ok ? terms(quote) : "", shown: shown };
    },
    clear: function () { document.querySelectorAll("#visit-sheet .problem.is-shown").forEach(function (line) { line.remove(); }); },
    failed: function (error, minutesLeft) {
      const field = error && { "client.email": "visit-email", "client.name": "visit-name", "client.phone": "visit-phone", note: "visit-note" }[error.field];
      if (field && !paying && $(field)) { wrong($(field), Marchbank.sayError(error)); return $(field).focus(); }
      const text = error && error.code === "payment_failed" ? "Your bank said no and nothing was charged. We’re keeping " + clock(visit.slot.start) + " for you" + (minutesLeft ? " for " + minutes(minutesLeft, "more") : "") + "." : Marchbank.sayError(error);
      const box = paying || zones.sum;
      let line = box.querySelector(".problem.is-shown");
      if (!line) { line = make("p", { class: "problem is-shown", role: "alert" }); const main = box.querySelector(".main"); if (main) main.before(line); else box.append(line); }
      line.textContent = text;
      line.scrollIntoView({ block: "nearest" });
    },
    /* This payment is closed for good. Back to the sheet: the button there starts a new one. */
    over: function (error) {
      trail.set({ visit: "choice" });
      closePay();
      Marchbank.visiting.failed({ message: (error.code === "payment_failed" ? "Your bank said no, and that payment is closed now." : "The ten minutes are over, so we stopped keeping " + clock(visit.slot.start) + ".") + " Nothing was charged. Press the button to start again." });
    },
    /* The code did not work after all. The sum goes back to what it is without it. */
    badCode: function (error) {
      const input = $("visit-code");
      hold(null); paintUse(); askTotal(); paint("sum");
      if (!input) return Marchbank.visiting.failed(error);
      input.closest("div[hidden]") && (input.closest("div[hidden]").hidden = false);
      wrong(input, codeWords(error));
      input.focus();
    },
    /* That time can not be had. error.next: the nearest free times. Everything else that was chosen and typed stays. */
    taken: async function (error) {
      if (paying) { trail.set({ visit: "choice" }); closePay(); }
      const was = visit.slot, date = visit.date;
      let next = (error && error.next) || [];
      if (!next.length) {
        const day = await core.slots({ lines: lines(), date: date }), far = function (slot) { return Math.abs(slot.start - was.start); };
        next = (day.ok ? day.slots : []).filter(far).sort(function (a, b) { return far(a) - far(b); }).slice(0, 3).sort(function (a, b) { return a.start - b.start; });
      }
      if (!next.length) { const soon = await core.next({ lines: lines(), count: 3 }); next = soon.ok ? soon.slots : []; }
      next = next.slice(0, 3);
      const near = function (slot) { const on = core.time.parts(slot.start).date; return clock(slot.start) + (on === date ? "" : " on " + (on > core.time.addDays(core.time.today(), 6) || weekday(on) === weekday(date) ? longDay(on) : weekday(on))); };
      const why = !error || error.code === "slot_taken" ? "Someone just took " + clock(was.start) + "." : Marchbank.sayError(error).replace(/ Please pick [^.]*\.$/, "");
      const words = why + (next.length ? " The nearest are " + list(next.map(near)) + "." : " Pick another time.");
      askSlots(); askDays(); paint("times");
      gone = make("div", { class: "visit__gone" }, make("p", { class: "problem visit__block", role: "alert", tabindex: "-1" }, words), make("div", { class: "times__next" }, next.map(function (slot) {
        return make("button", { class: "link", type: "button", onclick: function () {
          const on = core.time.parts(slot.start).date;
          if (on !== visit.date) { visit.date = on; askSlots(slot.start); paint(); } else pickTime(slot);
        } }, "Take " + near(slot));
      })));
      buildRest(service(visit.serviceId));
      gone.firstElementChild.focus({ preventScroll: true });
      zones.rest.scrollIntoView({ block: "center" });
    },
    /* Back from the bank's page, which said no: the same visit, with its time still kept. */
    restore: async function (kept) {
      if (!service(kept.serviceId)) return null;
      visit = Object.assign(blank(), person(), kept);
      visit.from = core.time.today();
      while (core.time.addDays(visit.from, AT_ONCE) <= visit.date) visit.from = core.time.addDays(visit.from, AT_ONCE);
      trail.set({ visit: "choice" });
      quietly = true;
      askTotal(); paint(); askDays();
      const answer = await core.slots({ lines: lines(), date: visit.date });
      slots = answer.ok ? { list: answer.slots, reason: answer.reason } : { error: answer.error };
      paint("times");
      quietly = false;
      return visit;
    },
    /* links: { manage, waiting } */
    booked: function (booking, links) {
      const one = service(visit.serviceId) || {}, to = links || {}, used = visit.gift;
      const quote = booking.quote || {}, now = quote.dueNowCents || 0, due = booking.due === undefined ? quote.dueLaterCents : booking.due;
      const kept = { name: (booking.lines && booking.lines[0] && booking.lines[0].name) || one.name || "", extras: ((booking.lines && booking.lines[0] && booking.lines[0].options) || []).map(function (option) { return option.name; }),
        room: booking.resourceId, start: booking.start, manage: to.manage || null, waiting: !!to.waiting, email: visit.email.trim(),
        money: [quote.giftCents ? "The gift card paid " + dollars(quote.giftCents) + "." : "", now ? dollars(now) + " paid." : "", due ? dollars(due) + " at the visit." : ""].filter(Boolean).join(" "),
        calendar: Object.assign({}, booking, { contact: null }) };
      if (paying) closePay();
      trail.set({ visit: null, booked: kept });
      Kit.swap(function () { showBooked(kept); }).then(function () { $("booked").querySelector("h3").focus({ preventScroll: true }); Marchbank.bringUp($("visit")); });
      visit = blank(); restFor = null;
      // What is left on the card has changed. The page asks again rather than work it out.
      if (used) core.gift.check(used.code).then(function (answer) {
        hold(answer.ok && (answer.service || answer.balanceCents) ? { code: used.code, balanceCents: answer.balanceCents, service: answer.service } : null);
        $("code").value = "";
        paintUse();
      });
    }
  };

  function minutes(count, more) { return count + (more ? " " + more : "") + (count === 1 ? " minute" : " minutes"); }

  let paying = null;                                 // the payment part of the sheet, while it is open
  function closePay() {
    core.pay.unmount();
    paying.remove();
    paying = null;
    sheet.classList.remove("is-paying");
    fill("sum", buildSum(service(visit.serviceId)));
    const button = zones.sum.querySelector(".main");
    if (button) button.focus({ preventScroll: true });
    if (Marchbank.letGo) Marchbank.letGo();
  }

  /* The confirmation, on the wall of the room it is in. Drawn from a plain object, which also waits in the browser's
     history for somebody who comes back from the page of the visit. */
  function showBooked(kept, back) {
    const where = room(kept.room), demo = core.mode === "demo";
    const link = function (href, words, more) { return href ? make("a", Object.assign({ class: "link", href: href }, more), words) : null; };
    const file = kept.calendar ? core.ics(kept.calendar) : null;
    const door = where && ["leaf", "trellis", "ripple", "ticking"].includes(where.id) ? where.id : null;
    $("booked").className = "booked";
    $("booked").replaceChildren(make("div", { class: "booked__label" }, make("h3", { tabindex: "-1" }, kept.waiting ? "Almost there." : "You’re booked."),
      make("p", {}, make("b", {}, kept.name), (kept.extras && kept.extras.length ? ", with " + list(kept.extras).toLowerCase() : "") + ". " + longDay(core.time.parts(kept.start).date) + " at " + clock(kept.start) + (where ? ", in the " + where.name : "") + "."),
      kept.waiting ? make("p", {}, "Your bank is still working on the payment. We’ll email you when it’s done.") : kept.money ? make("p", {}, kept.money) : null,
      make("p", {}, "Come ten minutes early. There’s tea."),
      make("p", { class: "booked__links" }, link(file, "Add to calendar", { download: "marchbank.ics" }), link(kept.manage && kept.manage.replace("#", "?do=move#"), "Move it"), link(kept.manage && kept.manage.replace("#", "?do=cancel#"), "Cancel it"),
        link("#find", "Directions")),
      demo ? make("p", { class: "booked__demo" }, "In the real one this comes by email, with the link to your visit. ", link(kept.manage, "Open it here")) : kept.email ? make("p", {}, "We’ve emailed this to " + kept.email + ".") : null,
      demo ? make("p", { class: "booked__demo" }, core.previewLine()) : null),
      door ? make("img", { class: "booked__door", src: "img/" + door + "-on.webp", width: 760, height: 1426, alt: "The door of the " + where.name + ", with the lamp on." }) : "");
    sheet.hidden = true;
    $("booked").hidden = false;
    if (back) paintUse();
  }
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

  /* "Book again" in the account, or a time from the waiting list: chosen there, and waiting on this device for this page. */
  function takeUpAgain() {
    const again = core.recall("again");
    if (!again) return false;
    core.remember("again", null);
    if (!service(again.id) || service(again.id).hidden) return false;
    choose(again.id, null, false, again);
    return true;
  }

  paint();
  if (trail.now.booked) showBooked(trail.now.booked, true);
  if (!takeUpAgain()) takeUpCode();
  core.on("catalog", function () { paint(); });
})(window);
