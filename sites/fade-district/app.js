/* The page of the shop: prices by guard, the comb, and choosing a visit, inside the band it belongs to.

   Everything a visitor has chosen is in `choice`, and paint() draws the page from it. Answers from the shop (free days
   and times) are kept by the question they answer, so an answer can only ever show next to its own question.

   Two stages come after a form: the payment and what was booked. They live in `after`, in a box of their own that
   paint() puts on the page and never draws again, because a bank's card field does not survive being moved.

   Order: 1 the state   2 small helpers   3 asking for times   4 the bands   5 an open band   6 the visit and its form
          7 gift cards   8 painting   9 the comb   10 hours and people   11 steps and the Back button
          12 sending, paying, done   13 start */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const Kit = window.CoreKit;
  const mine = window.Guard.mine(core);
  const rack = document.querySelector("[data-rack]");
  const bands = Array.from(rack.querySelectorAll(".band"));
  const bare = document.querySelector("[data-guard=none]");
  const giftBox = document.querySelector("[data-gift]");
  const wideScreen = window.matchMedia("(min-width: 64rem)");
  const EASE = "cubic-bezier(.2, .7, .2, 1)";
  const curve = Kit.curve(0.2, 0.7, 0.2, 1);
  const QUICK = 160;
  const DAY = 24 * 60 * 60 * 1000;

  /* ---------- 1. the state ---------- */

  const choice = {
    service: null,   // id
    who: null,       // id of a barber, or null for whoever is free first
    days: false,     // choosing from the calendar instead of the next three times
    date: null,      // YYYY-MM-DD in the calendar
    slot: null,      // { start, resourceId }: a time was picked
    wait: null,      // YYYY-MM-DD: a full day this person wants to hear about
    gift: false
  };
  const typed = { name: "", email: "", phone: "", note: "", code: "", amount: "", other: "", to: "", toEmail: "", message: "", keep: false, card: null };
  let me = null;          // someone who is signed in: { client, cards }
  let applied = null;     // { code or giftCode, quote }: a code the shop has said yes to
  let taken = null;       // { message, slots }: why the times below are not the ones that were picked, and the first of them
  let back = "";          // what became of a payment that a reload cut off, above the form it belongs to
  let codeAgain = false;  // a code that was typed for an earlier choice is asked about again, once
  let after = null;       // { at: "pay" or "done", what, box, ... }: the stage after a form
  let guard = 0;          // where the comb hangs

  /* What this person is asking for, the way the core wants it. */
  function request() {
    const out = { kind: "booking", lines: [{ id: choice.service }] };
    if (choice.slot) out.slot = { start: choice.slot.start, resourceId: choice.slot.resourceId };
    return out;
  }

  /* A change of cut or barber starts clean: no time, no calendar day, no code from before. */
  function choose(change) {
    endAfter();
    const other = change.service !== undefined && change.service !== choice.service;
    if (other) Object.assign(choice, { who: null, days: false, date: null });
    Object.assign(choice, { slot: null, wait: null, gift: false }, change);
    if (other || !choice.slot) applied = null;
    taken = null;
    back = "";
    const service = find(choice.service);
    if (service && service.guard !== null) guard = service.guard;
  }

  /* ---------- 2. small helpers ---------- */

  function el(tag, more, kids) {
    const node = document.createElement(tag);
    Object.keys(more || {}).forEach(function (key) {
      if (key === "class") node.className = more[key];
      else if (key === "text") node.textContent = more[key];
      else if (key === "on") node.addEventListener("click", more[key]);
      else if (key === "key") node.dataset.key = more[key];
      else if (more[key] !== null && more[key] !== undefined && more[key] !== false) node.setAttribute(key, more[key] === true ? "" : more[key]);
    });
    (kids || []).forEach(function (kid) { if (kid) node.append(kid); });
    return node;
  }

  function button(cls, words, key, on, more) {
    return el("button", Object.assign({ type: "button", class: cls, text: words, key: key, on: on }, more));
  }

  function find(id) { return core.shop.services.find(function (one) { return one.id === id; }) || null; }
  function named(id) { return (core.shop.resources.find(function (one) { return one.id === id; }) || {}).name || ""; }
  function shown() { return core.shop.services.filter(function (one) { return !one.hidden; }); }

  function peopleFor(service) {
    return core.shop.resources.filter(function (one) {
      const does = !one.services || !one.services.length || one.services.includes(service.id);
      return one.kind === "staff" && does && (!service.resources || !service.resources.length || service.resources.includes(one.id));
    });
  }

  function noon(date) { return core.time.toMs(date, 720); }
  function dayAfter(date, n) { return core.time.parts(noon(date) + n * DAY).date; }

  function say(ms, options) {
    return new Intl.DateTimeFormat(core.shop.locale, Object.assign({ timeZone: core.shop.tz }, options)).format(ms);
  }
  function weekday(date) { return say(noon(date), { weekday: "long" }); }
  function longDay(date) { return say(noon(date), { weekday: "long", month: "long", day: "numeric" }); }
  function dayWords(date) {
    const today = core.time.today();
    return date === today ? "Today" : date === dayAfter(today, 1) ? "Tomorrow, " + weekday(date) : longDay(date);
  }

  /* ---------- 3. asking for times ---------- */

  const answers = new Map();   // question -> answer
  const asking = new Set();

  function who() { return choice.who ? { resourceId: choice.who } : {}; }
  function question(kind, date) { return [kind, choice.service, choice.who || "any", date || ""].join("|"); }

  /* New facts for what is on the page. A form that is being sent and everything after it stay as they are. */
  function refresh(about) {
    // A form that has just said what is wrong keeps saying it.
    if (!sending && !after && !document.querySelector(".form .alert:not([hidden])")) paint(Object.assign({ calm: true }, about));
  }

  /* The last answer shows at once, and a fresh one takes its place when it differs. */
  function ask(key, task) {
    if (asking.has(key)) return;
    asking.add(key);
    core.ready().then(task).catch(function () { return { ok: false, error: { code: "server", message: "The times did not load." } }; }).then(function (answer) {
      asking.delete(key);
      const before = JSON.stringify(answers.get(key));
      answers.set(key, answer);
      if (before === JSON.stringify(answer) || !isWanted(key)) return;
      refresh({ ask: false });
      if (choice.days && !answers.has(question("slots", calendarDay()))) fetchDay();   // now it is known which day comes first
    });
  }

  function isWanted(key) {
    return !!choice.service && [question("next"), question("days"), question("slots", calendarDay())].includes(key);
  }

  function askNext(service, person) {
    const key = ["next", service, person || "any", ""].join("|");
    ask(key, function () { return core.next(Object.assign({ lines: [{ id: service }], count: 3, scan: 21 }, person ? { resourceId: person } : {})); });
  }

  /* What the open band needs right now. */
  function fetchTimes() {
    if (!choice.service || choice.slot || choice.wait) return;
    if (!choice.days) return askNext(choice.service, choice.who);
    const about = Object.assign({ lines: [{ id: choice.service }], count: core.shop.booking.horizonDays + 1 }, who());
    ask(question("days"), function () { return core.days(about); });
    fetchDay();
  }

  function fetchDay() {
    const date = calendarDay(), about = Object.assign({ lines: [{ id: choice.service }], date: date }, who());
    if (date) ask(question("slots", date), function () { return core.slots(about); });
  }

  function forgetTimes() {
    answers.clear();
    fetchTimes();
  }

  /* The day the calendar shows: the one that was pressed, or the first with room. */
  function calendarDay() {
    if (!choice.days) return null;
    if (choice.date) return choice.date;
    const days = answers.get(question("days"));
    const first = days && days.ok ? days.days.find(function (one) { return one.open; }) : null;
    return first ? first.date : null;
  }

  /* ---------- 4. the bands ---------- */

  function row(service) {
    const line = el("button", { type: "button", class: "row", key: "row-" + service.id, on: function (event) { openService(service.id, event.currentTarget); } }, [
      el("span", { class: "what", text: service.name }), " ",
      el("span", { class: "mins", text: service.minutes + " min" }), " ",
      el("span", { class: "cost", text: core.money(service.priceCents) })
    ]);
    return el("li", {}, [line]);
  }

  /* The number of a band is a radio button: arrow keys move the guard, a screen reader hears its length. */
  function prepareHeads() {
    rack.setAttribute("role", "radiogroup");
    rack.setAttribute("aria-label", "Clipper guard");
    bands.forEach(function (band, g) {
      const head = band.querySelector(".head");
      const fact = core.shop.guards[g];
      const input = el("input", { type: "radio", name: "guard", value: g, "aria-label": fact.spoken, key: "guard-" + g });
      input.checked = g === guard;
      // The key goes down on the number being left and the change arrives on the next one, so all five share this.
      input.addEventListener("keydown", function (event) { byArrow = /^Arrow/.test(event.key); });
      input.addEventListener("keyup", function () { byArrow = false; });
      input.addEventListener("change", function () { openGuard(g, byArrow ? 300 : 0); byArrow = false; });
      // Pressing the number the comb already hangs from opens its band too, and pressing it again closes it.
      input.addEventListener("click", function () {
        if (guard !== g || byArrow) return;
        const service = find(choice.service);
        if (service && service.guard === g && !choice.slot) { if (!justChanged) close(); }
        else openGuard(g, 0);
      });
      const label = el("label", {}, [input]);
      label.append.apply(label, Array.from(head.childNodes));
      head.append(label);
    });
  }

  let pause = 0, justChanged = false, byArrow = false;

  /* wait: how long the shop is left alone, so that running through the bands with the arrow keys asks once. */
  function openGuard(g, wait) {
    const first = shown().find(function (one) { return one.guard === g; });
    if (!first) return;
    if (isConfirming()) { bands[guard].querySelector("input").checked = true; return settle(); }
    if (depth()) return unwind(function () { openGuard(g, wait); });
    justChanged = true;
    window.setTimeout(function () { justChanged = false; }, 0);
    choose({ service: first.id });
    guard = g;
    remember();
    window.clearTimeout(pause);
    paint({ ask: false });
    bring(bands[g]);
    pause = window.setTimeout(fetchTimes, wait);
  }

  function openService(id, from) {
    if (isConfirming()) return;
    const old = choice.slot && !after ? { slot: choice.slot, service: find(choice.service) } : null;
    if (depth()) return unwind(function () { openAt(id, null, old); });
    openAt(id, from, old);
  }

  function openAt(id, from, old) {
    const grow = from ? from.querySelector(".what").getBoundingClientRect() : null;
    choose({ service: id });
    remember();
    paint({});
    if (old && old.service.id !== id) carry(old);
    const head = document.querySelector("[data-key=head]");
    if (!head) return;
    head.focus({ preventScroll: true });
    if (grow && !Kit.still()) {
      const to = head.getBoundingClientRect(), k = 20 / parseFloat(getComputedStyle(head).fontSize);
      head.animate([{ transform: "translate(" + (grow.left - to.left) + "px," + (grow.top - to.top) + "px) scale(" + k + ")" }, { transform: "none" }], { duration: 220, easing: EASE });
    }
    bring(head.closest(".band, .open"));
  }

  /* A time was picked and then another cut. The time comes along when it still fits, and the page says so either way. */
  async function carry(old) {
    const service = find(choice.service), when = whenWords(old.slot), slot = old.slot;
    const say = function (words, slots) {
      if (choice.service !== service.id || choice.slot || choice.days || choice.who) return;
      taken = { message: words, slots: slots };
      refresh({ ask: false });
    };
    say(when + " was for the " + old.service.name.toLowerCase() + ".", []);
    const day = await core.slots({ lines: [{ id: service.id }], date: core.time.parts(slot.start).date, resourceId: slot.resourceId });
    const fits = day.ok && day.slots.some(function (one) { return one.start === slot.start; });
    say(when + (fits ? " is free for this one too." : " does not fit this one, so it is dropped. These times do."), fits ? [slot] : []);
  }

  function close() {
    choose({ service: null });
    paint({});
  }

  /* ---------- 5. an open band ---------- */

  function openPart(service) {
    const quote = core.local.quote({ kind: "booking", lines: [{ id: service.id }] });
    const people = peopleFor(service);
    const facts = el("p", { class: "facts" }, [
      service.minutes + " min. " + service.desc,
      people.length === 1 ? " With " + people[0].name + "." : "",
      quote.ok && quote.dueNowCents && !choice.slot ? " " + core.money(quote.dueNowCents) + " now, " + core.money(quote.dueLaterCents) + " at the visit." : ""
    ]);
    const panel = el("div", { class: "panel" }, [
      el("div", { class: "title" }, [el("h3", { text: service.name, tabindex: -1, key: "head" }), el("b", { text: core.money(service.priceCents) })]),
      facts
    ]);
    const out = [panel];
    const isChoosing = !choice.slot && !choice.wait && !choice.days;
    if (isChoosing && service.photo && service.photo.src) out.unshift(el("img", { class: "photo", src: service.photo.src, alt: service.photo.alt || service.name, loading: "lazy" }));
    if (after && after.what !== "gift") out.push(afterPart());
    else if (choice.slot) out.push(visitPart(service));
    else if (choice.wait) out.push(waitPart(service));
    else if (choice.days) out.push(el("div", { class: "full" }, [whoWords(people), calendar(), dayTimes()]));
    else panel.append(nextTimes(), whoWords(people));
    out.push(shutButton());
    return out;
  }

  function afterPart() { return after.box; }

  function shutButton() {
    return button("word shut", "Close", "close", shut);
  }

  function shut() {
    if (isConfirming()) return;
    const id = choice.service;
    unwind(function () {
      close();
      focusOn("row-" + id);
    });
  }

  /* Other days, one barber: plain words under the times. */
  function whoWords(people) {
    const words = el("div", { class: "words" });
    words.append(choice.days
      ? button("word", "Next times", "next", function () { choose({ days: false, date: null }); paint({}); })
      : button("word", "Other days", "days", function (event) {
        const box = event.currentTarget.closest(".band, .open");
        choose({ days: true });
        paint({});
        bring(box.isConnected ? box : bare.querySelector(".open"));
      }));
    if (people.length > 1) people.forEach(function (one) {
      const on = choice.who === one.id;
      words.append(button("word", one.name + " only", "who-" + one.id, function () { choose({ who: on ? null : one.id }); paint({}); }, { "aria-pressed": String(on) }));
    });
    return words;
  }

  function timeButton(slot, withDay) {
    const name = named(slot.resourceId);
    const full = core.time.label(slot.start, "full") + (name ? " with " + name : "");
    return el("button", { type: "button", class: "t", key: "t-" + slot.start, "aria-label": full, on: function (event) { pick(slot, event.currentTarget); } }, [
      withDay ? el("small", { text: core.time.parts(slot.start).date === core.time.today() ? "Today" : say(slot.start, { weekday: "short" }) }) : null,
      core.time.label(slot.start, "time"),
      choice.who || !name ? null : el("small", { text: name })
    ]);
  }

  function nextTimes() {
    const box = el("div", { "aria-live": "polite" });
    const answer = nextAnswer();
    if (taken) box.append(el("p", { class: "said alert", role: "alert", text: taken.message }));
    if (!answer) {
      box.setAttribute("aria-busy", "true");
      box.append(el("p", { class: "when", text: "Next times" }), el("div", { class: "times" }, [0, 1, 2].map(function () { return el("div", { class: "t wait" }); })));
      return box;
    }
    if (!answer.ok) return trouble(box, answer.error);
    if (!answer.slots.length) {
      const name = choice.who ? named(choice.who) : "";
      box.append(el("p", { class: "said", text: (name ? name + " has nothing free" : "Nothing is free") + " in the next three weeks. " + (name ? "Try without a name, or call the shop." : "Call the shop: " + core.shop.phoneLabel + ".") }));
      return box;
    }
    const dates = answer.slots.map(function (one) { return core.time.parts(one.start).date; });
    const same = dates.every(function (one) { return one === dates[0]; });
    if (!taken || same) box.append(el("p", { class: "when", text: same ? dayWords(dates[0]) : "Next times" }));
    box.append(el("div", { class: "times" }, answer.slots.map(function (slot) { return timeButton(slot, !same); })));
    return box;
  }

  /* The next three. Times that came with a message stand first. */
  function nextAnswer() {
    const found = answers.get(question("next"));
    if (!taken || !taken.slots.length) return found;
    const starts = taken.slots.map(function (one) { return one.start; });
    const more = found && found.ok ? found.slots.filter(function (one) { return !starts.includes(one.start); }) : [];
    return { ok: true, slots: taken.slots.concat(more).slice(0, 3).sort(function (a, b) { return a.start - b.start; }) };
  }

  function trouble(box, error) {
    box.append(el("p", { class: "said", role: "alert", text: error.message || "The times did not load." }),
      el("div", { class: "words" }, [button("word", "Try again", "again", function () { forgetTimes(); paint({}); })]));
    return box;
  }

  function calendar() {
    const answer = answers.get(question("days"));
    const today = core.time.today();
    const byDate = {};
    if (answer && answer.ok) answer.days.forEach(function (one) { byDate[one.date] = one; });
    const chosen = calendarDay();
    const start = dayAfter(today, -core.time.parts(noon(today)).dow);
    const last = dayAfter(today, core.shop.booking.horizonDays);
    const body = el("tbody");
    for (let date = start; date <= last;) {
      const week = el("tr");
      for (let i = 0; i < 7; i += 1, date = dayAfter(date, 1)) week.append(el("td", {}, [date >= today && date <= last ? dayButton(date, byDate[date], date === chosen) : null]));
      body.append(week);
    }
    const names = Array.from({ length: 7 }, function (none, i) { return dayAfter(start, i); });
    return el("table", { class: "days" }, [
      el("caption", { class: "vh", text: "Pick a day" }),
      el("thead", {}, [el("tr", {}, names.map(function (date) { return el("th", { scope: "col", text: say(noon(date), { weekday: "short" }) }); }))]),
      body
    ]);
  }

  function dayButton(date, answer, on) {
    const isFull = !!answer && !answer.open && answer.reason === "full";
    const isShut = !!answer && !answer.open && !isFull;
    const number = say(noon(date), { day: "numeric" });
    const note = isFull ? "full" : number === "1" || date === core.time.today() ? (date === core.time.today() ? "today" : say(noon(date), { month: "short" })) : "";
    return el("button", {
      type: "button", class: "day" + (isFull ? " is-full" : ""), key: "day-" + date, disabled: isShut, "aria-pressed": String(on),
      "aria-label": longDay(date) + (isFull ? ", full" : isShut ? ", closed" : ""),
      on: function () { choose({ date: date }); paint({}); }
    }, [el("span", { text: number }), note ? el("small", { text: note }) : null]);
  }

  /* The free times of one day. */
  function dayTimes() {
    const box = el("div", { "aria-live": "polite" });
    const date = calendarDay();
    const days = answers.get(question("days"));
    if (days && !days.ok) return trouble(box, days.error);
    if (!date) {
      if (days) box.append(el("p", { class: "said", text: "Nothing is free in the next three weeks. Try the other barber, or call the shop: " + core.shop.phoneLabel + "." }));
      return box;
    }
    box.append(el("p", { class: "when", text: dayWords(date) }));
    const answer = answers.get(question("slots", date));
    if (!answer) {
      box.setAttribute("aria-busy", "true");
      box.append(el("div", { class: "clock" }, [0, 1, 2, 3].map(function () { return el("div", { class: "t wait" }); })));
      return box;
    }
    if (!answer.ok) return trouble(box, answer.error);
    if (!answer.slots.length) return noTimes(box, date, answer.reason);
    box.append(el("div", { class: "clock" }, answer.slots.map(function (slot) { return timeButton(slot, false); })));
    return box;
  }

  function noTimes(box, date, reason) {
    const name = choice.who ? named(choice.who) : "";
    if (reason === "full") {
      box.append(el("p", { class: "said", text: (name ? name + " is" : "We are") + " full on " + longDay(date) + "." }),
        el("div", { class: "words" }, [button("word", "Email me if a time opens", "wait", function () { step({ wait: date }); })]));
    } else {
      const words = { closed: name ? name + " does not work on " + weekday(date) + "s." : "Closed on " + weekday(date) + "s.", too_soon: "Nothing is left today." };
      box.append(el("p", { class: "said", text: words[reason] || "No times on this day." }));
    }
    return box;
  }

  /* ---------- 6. the visit and its form ---------- */

  function pick(slot, from) {
    codeAgain = !!typed.code;
    step({ slot: { start: slot.start, resourceId: slot.resourceId } }, from);
  }

  /* A step inside the band. It is one step in the browser's history too, so Back returns to the times. */
  function step(change, from) {
    deeper();
    const change2 = Object.assign({ days: choice.days, date: choice.date }, change);
    Kit.swap(function () {
      choose(change2);
      paint({ calm: true });
      const head = document.querySelector("[data-key=step]");
      bring(head.closest(".band, .bare"), true);
      head.focus({ preventScroll: true });
    }, from ? [["picked", from, function () { return document.querySelector("[data-key=step]"); }]] : []);
  }

  function whenWords(slot) {
    const date = core.time.parts(slot.start).date, today = core.time.today();
    const day = date === today ? "Today" : date === dayAfter(today, 1) ? "Tomorrow" : date < dayAfter(today, 7) ? weekday(date) : core.time.label(slot.start, "day");
    const name = named(slot.resourceId);
    return day + " " + core.time.label(slot.start, "time") + (name ? " with " + name : "");
  }

  function currentQuote() {
    return applied ? applied.quote : core.local.quote(request());
  }

  function visitPart(service) {
    const sum = el("dl", { class: "sum", "aria-live": "polite" });
    const terms = el("div", { class: "terms" });
    const news = el("p", { class: "news", role: "status" });
    const tell = function (words) { news.textContent = words; };
    const code = field({ name: "code", label: "Gift card or code", optional: true, autocomplete: "off", autocapitalize: "characters", spellcheck: "false" });
    const use = button("word", "Use it", "use", function () { useCode(); });
    code.node.classList.add("code", "wide");
    code.input.after(use);
    const people = me ? [knownPart()] : [
      field({ name: "name", label: "Name", autocomplete: "name", need: "Whose name is the visit under?" }),
      field({ name: "email", label: "Email", type: "email", autocomplete: "email", inputmode: "email", need: "We need an email for the confirmation.", wrong: "That email address is not complete." }),
      field({ name: "phone", label: "Phone", optional: true, type: "tel", autocomplete: "tel", inputmode: "tel" })
    ];
    const cards = cardPart(function () { show(); });
    const form = makeForm(people.concat([
      field({ name: "note", label: "Note for the barber", optional: true, long: true }), code, me ? null : keepPart(), cards
    ]), [terms, news], "", true);

    function show() {
      const quote = currentQuote();
      tell("");
      if (!quote.ok) return form.say(quote.error.message);
      const lines = [];
      if (quote.discountCents) lines.push([core.money(quote.discountCents) + " off", quote.discountLabel || "Code"]);
      if (quote.giftCents) lines.push([core.money(quote.giftCents), "from the gift card"]);
      lines.push([core.money(quote.dueNowCents), "now"], [core.money(quote.dueLaterCents), "at the visit"]);
      sum.replaceChildren.apply(sum, lines.map(function (one) { return el("div", {}, [el("dt", { text: one[1] }), el("dd", { text: one[0] })]); }));
      const words = quote.policy.sentences;
      const lines2 = [lateWarning(quote), words.now, words.later, words.cancel].filter(Boolean);
      terms.replaceChildren.apply(terms, lines2.map(function (one) { return el("p", { text: one }); }));
      const isStep = quote.dueNowCents > 0 || quote.policy.needsCard;
      if (cards) cards.node.hidden = !isStep;
      form.button(quote.dueNowCents ? "Pay " + core.money(quote.dueNowCents) + " and book" : isStep && !savedCard() ? "Save a card and book" : "Book it");
    }

    /* Sixteen characters is a gift card, anything else is a code. -> true when nothing is wrong with it */
    async function useCode(quiet) {
      const text = typed.code.replace(/[\s-]/g, "").toUpperCase();
      code.clear();
      if (!text) { applied = null; show(); return true; }
      if (applied && applied.text === text) return true;
      const part = text.length === 16 ? { giftCode: text } : { code: text };
      const asked = request();
      const quote = await core.quote(Object.assign(asked, part));
      if (JSON.stringify(asked.slot) !== JSON.stringify(request().slot) || !choice.slot) return false;
      applied = quote.ok ? { text: text, part: part, quote: quote } : null;
      show();
      if (!quote.ok) code.refuse(quote.error.message, quiet === true);
      return quote.ok;
    }

    code.input.addEventListener("input", function () { if (applied) { applied = null; show(); } });
    // Leaving the field asks about the code by itself. A moment later, so that the button being pressed does not move away.
    code.input.addEventListener("change", function () { window.setTimeout(function () { if (code.input.isConnected && !sending) useCode(true); }, 300); });
    form.onPrice(function () { applied = null; show(); });
    form.onSend(async function () {
      const before = applied ? applied.text : null, seen = currentQuote();
      if (!(await useCode())) return;
      const quote = currentQuote();
      // A code that takes money off is just used. Anything else that changed under the press is read before the next one.
      if ((applied ? applied.text : null) !== before && (quote.giftCents || quote.dueNowCents > seen.dueNowCents || quote.dueLaterCents > seen.dueLaterCents)) {
        return tell(quote.giftCents ? core.money(quote.giftCents) + " comes off the gift card. Press once more to book." : "The amounts have changed. Press once more to book.");
      }
      const order = Object.assign({}, request(), applied ? applied.part : {}, { client: person(), note: typed.note.trim() || undefined, agreed: true, quote: quote });
      if (cards && !cards.node.hidden && savedCard()) order.cardId = savedCard().id;
      delete order.kind;
      return commit("booking", order, form);
    });
    show();
    if (codeAgain) useCode(true);
    codeAgain = false;
    return el("div", { class: "full" }, [
      el("p", { class: "chosen", tabindex: -1, key: "step", text: whenWords(choice.slot) }),
      el("div", { class: "words" }, [button("word", "Change the time", "back", function () { history.back(); })]),
      back ? el("p", { class: "said", role: "status", text: back }) : null, sum, form.node
    ]);
  }

  /* Closer than the free cancelling time, there is only the short while after booking. */
  function lateWarning(quote) {
    const terms = core.shop.policy;
    if (!quote.dueNowCents || choice.slot.start - core.time.now() >= terms.cancelHours * 60 * 60 * 1000) return "";
    return "This is less than " + terms.cancelHours + " hours away. You have " + terms.graceMinutes + " minutes after booking to change your mind, then the " + core.money(quote.dueNowCents) + " stays with the shop.";
  }

  function waitPart(service) {
    const form = makeForm(me ? [knownPart()] : [
      field({ name: "name", label: "Name", autocomplete: "name", need: "What is your name?" }),
      field({ name: "email", label: "Email", type: "email", autocomplete: "email", inputmode: "email", need: "We need an email to write to.", wrong: "That email address is not complete." }),
      keepPart()
    ], [el("p", { text: "One email if a " + service.name.toLowerCase() + " opens that day. First to book gets it." })], "Put me on the list", false);
    form.onSend(function () {
      return commit("wait", Object.assign({ lines: request().lines, date: choice.wait, client: person() }, who()), form);
    });
    return el("div", { class: "full" }, [
      el("p", { class: "chosen", tabindex: -1, key: "step", text: longDay(choice.wait) + " is full" }),
      el("div", { class: "words" }, [button("word", "Pick another day", "back", function () { history.back(); })]),
      form.node
    ]);
  }

  /* Nothing for someone who is signed in: the shop knows them, and takes no other name with their session. */
  function person() {
    if (me) return undefined;
    return Object.assign({ name: typed.name.trim(), email: typed.email.trim() }, typed.phone.trim() ? { phone: typed.phone.trim() } : {});
  }

  /* A row of a form that is not a field of its own kind. */
  function plainRow(name, node, refuse) {
    return { name: name, node: node, clear: function () {}, refuse: refuse, check: function () { return ""; } };
  }

  function knownPart() {
    const node = el("div", { class: "field wide" }, [
      el("p", { class: "known" }, [el("b", { text: me.client.name }), el("span", { text: me.client.email })]),
      button("word", "Not you? Sign out", "out", async function () { await core.account.out(); me = null; refresh(); focusOn("step"); })
    ]);
    return plainRow("known", node);
  }

  /* Only with the tick are a name, an email and a phone number kept on this device. */
  function keepPart() {
    const input = el("input", { type: "checkbox", id: "f-keep", key: "f-keep" });
    input.checked = typed.keep;
    input.addEventListener("change", function () { typed.keep = input.checked; });
    return plainRow("keep", el("div", { class: "tick wide" }, [input, el("label", { for: "f-keep", text: "Remember me on this device" })]));
  }

  function savedCard() {
    const cards = me ? me.cards.filter(function (one) { return !one.expired; }) : [];
    return typed.card === "new" ? null : cards.find(function (one) { return one.id === typed.card; }) || cards[0] || null;
  }

  /* The card they used last time, or another one. */
  function cardPart(changed) {
    const first = me && me.cards.find(function (one) { return !one.expired; });
    if (!first) return null;
    const why = el("p", { class: "alert", role: "alert", hidden: true });
    const choices = [[first.id, (first.brand || "card").charAt(0).toUpperCase() + (first.brand || "card").slice(1) + " ending " + first.last4], ["new", "Another card"]].map(function (one) {
      const input = el("input", { type: "radio", name: "card", value: one[0] });
      input.checked = one[0] === "new" ? typed.card === "new" : typed.card !== "new";
      input.addEventListener("change", function () { typed.card = one[0]; why.hidden = true; changed(); });
      return el("label", { class: "t" }, [input, one[1]]);
    });
    const node = el("fieldset", { class: "field wide" }, [el("legend", { text: "Pay with" }), el("div", { class: "amounts two" }, choices), why]);
    return plainRow("cardId", node, function (words) {
      why.textContent = words;
      why.hidden = false;
      typed.card = "new";
      choices[1].querySelector("input").checked = true;
      choices[1].querySelector("input").focus();
      changed();
    });
  }

  /* One field: its words, its line, and what is wrong with it. What is typed is kept in `typed`, not in the page. */
  function field(about) {
    const id = "f-" + about.name;
    const input = el(about.long ? "textarea" : "input", {
      id: id, key: id, name: about.name, type: about.long ? null : about.type || "text", rows: about.long ? 1 : null, autocomplete: about.autocomplete || "off",
      inputmode: about.inputmode, autocapitalize: about.autocapitalize, spellcheck: about.spellcheck, maxlength: about.long ? 500 : 254, required: !!about.need
    });
    const why = el("p", { class: "why", id: id + "-why" });
    const label = el("label", { for: id, text: about.label }, about.optional ? [el("span", { text: " (optional)" })] : []);
    const node = el("div", { class: "field" }, [label, input, notch(), why]);
    input.value = typed[about.name];
    input.addEventListener("input", function () { typed[about.name] = input.value; if (node.classList.contains("bad")) clear(); });

    function clear() {
      node.classList.remove("bad");
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      why.textContent = "";
    }
    function refuse(words, quiet) {
      node.classList.add("bad");
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", why.id);
      why.textContent = words;
      if (!quiet) input.focus();
    }
    function check() {
      const value = input.value.trim();
      if (about.need && !value) return about.need;
      if (about.type === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return about.wrong;
      return about.test ? about.test(value) : "";
    }
    return { name: about.name, node: node, input: input, clear: clear, refuse: refuse, check: check };
  }

  /* The mark of an error: one tooth of a comb, cut into the line of the field. */
  function notch() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.setAttribute("viewBox", "0 0 16 13");
    svg.setAttribute("class", "notch");
    svg.setAttribute("aria-hidden", "true");
    line.setAttribute("d", "M0 1H1L4 12H12L15 1H16");
    svg.append(line);
    return svg;
  }

  /* pays: the button takes money, and is the only other orange thing on the site. */
  function makeForm(fields, extra, words, pays) {
    const alert = el("p", { class: "alert", role: "alert", hidden: true });
    fields = fields.filter(Boolean);
    const send = el("button", { type: "submit", class: "go" + (pays ? "" : " plain"), text: words, key: "send" });
    const node = el("form", { class: "form", novalidate: true }, fields.map(function (one) { return one.node; }).concat(extra, [alert, send]));
    let task = null, busy = false, paintSum = function () {};

    function complain(text) { alert.textContent = text || ""; alert.hidden = !text; }

    node.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (busy) return;
      complain("");
      const wrong = fields.map(function (one) { one.clear(); return [one, one.check()]; }).filter(function (one) { return one[1]; });
      wrong.reverse().forEach(function (one) { one[0].refuse(one[1]); });
      if (wrong.length) return;
      busy = true;
      sending += 1;
      const before = send.textContent;
      send.setAttribute("aria-disabled", "true");
      send.textContent = "One moment";
      try { await task(); }
      finally {
        busy = false;
        sending -= 1;
        send.removeAttribute("aria-disabled");
        if (send.textContent === "One moment") send.textContent = before;
      }
    });

    return {
      node: node,
      onSend: function (fn) { task = fn; },
      onPrice: function (fn) { paintSum = fn; },
      button: function (text) { send.textContent = text; },
      say: complain,
      /* A refusal from the shop goes where it belongs: to its field, back to the times, or above the button. */
      refuse: function (error) {
        const name = FIELD_OF[error.field] || String(error.field || "").split(".").pop();
        const one = fields.find(function (each) { return each.name === name && each.refuse; });
        if (TIME_GONE.includes(error.code) && choice.slot) return timeGone(error);
        if (one) return one.refuse(error.message);
        complain(error.message);
        // The owner changed a price while the form was open. The new amounts are on the page before the next press.
        if (error.field === "expectCents") paintSum();
        send.focus();
      }
    };
  }

  // Fields the shop calls by another name than this page.
  const FIELD_OF = { giftCode: "code", "to.name": "to", "to.email": "toEmail", "from.name": "name", "from.email": "email" };
  const TIME_GONE = ["slot_taken", "closed", "full", "too_soon", "too_far", "sold_out", "out_of_area"];

  /* Someone else was faster, or the time can not be booked any more: the same band, the same cut, the next three. */
  function timeGone(error) {
    unwind(function () {
      answers.clear();
      choose({ days: false, date: null, slot: null });
      taken = { message: error.message, slots: error.next || [] };
      paint({});
      bring(document.querySelector(".is-open"));
      focusOn("head");
    });
  }

  /* ---------- 7. gift cards ---------- */

  function giftPart() {
    const gift = core.shop.gift;
    const least = core.money(gift.minCents);
    if (!choice.gift) return [button("word", "A gift card, from " + least, "gift", openGift)];
    if (after) return [el("h3", { text: "Gift card" }), afterPart()];

    if (!typed.amount) typed.amount = String(gift.amountsCents[1] || gift.amountsCents[0]);
    const other = field({
      name: "other", label: "Amount in dollars", inputmode: "decimal", need: "How much should be on it?",
      test: function () { const cents = giftCents(); return cents >= gift.minCents && cents <= gift.maxCents ? "" : "Any amount from " + least + " to " + core.money(gift.maxCents) + "."; }
    });
    const amounts = el("div", { class: "amounts" }, gift.amountsCents.map(String).concat("other").map(function (value) {
      const input = el("input", { type: "radio", name: "amount", value: value });
      input.checked = typed.amount === value;
      input.addEventListener("change", function () { typed.amount = value; show(); if (value === "other") other.input.focus(); });
      return el("label", { class: "t" }, [input, value === "other" ? "Other" : core.money(Number(value))]);
    }));
    const form = makeForm([
      plainRow("amount", el("fieldset", { class: "field" }, [el("legend", { text: "How much" }), amounts])),
      { node: other.node, name: "amountCents", clear: other.clear, refuse: other.refuse, check: function () { return typed.amount === "other" ? other.check() : ""; } },
      field({ name: "to", label: "Who is it for", need: "Whose name goes on the card?" }),
      field({ name: "toEmail", label: "Their email", optional: true, type: "email", inputmode: "email", wrong: "That email address is not complete." }),
      field({ name: "message", label: "A line from you", optional: true, long: true }),
      field({ name: "name", label: "Your name", autocomplete: "name", need: "Who is it from?" }),
      field({ name: "email", label: "Your email", type: "email", autocomplete: "email", inputmode: "email", need: "We need your email for the receipt.", wrong: "That email address is not complete." }),
      keepPart()
    ], [el("p", { text: "It is emailed to them right away. Leave their email empty and it comes to you, to print." })], "", true);
    other.input.addEventListener("input", show);

    function show() {
      const cents = giftCents();
      other.node.hidden = typed.amount !== "other";
      form.button(cents >= gift.minCents && cents <= gift.maxCents ? "Pay " + core.money(cents) + " for the card" : "Pay for the card");
    }
    show();
    form.onSend(function () {
      return commit("gift", {
        amountCents: giftCents(), to: Object.assign({ name: typed.to.trim() }, typed.toEmail.trim() ? { email: typed.toEmail.trim() } : {}),
        from: { name: typed.name.trim(), email: typed.email.trim() }, message: typed.message.trim() || undefined
      }, form);
    });
    return [
      el("h3", { text: "Gift card", tabindex: -1, key: "gift-head" }),
      el("div", { class: "words" }, [button("word", "Close", "gift-close", function () { history.back(); })]),
      form.node
    ];
  }

  function openGift() {
    if (isConfirming()) return;
    unwind(function () {
      deeper();
      choose({ service: null, gift: true });
      paint({});
      bring(giftBox);
      focusOn("gift-head");
    });
  }

  function giftCents() {
    if (typed.amount !== "other") return Number(typed.amount) || 0;
    const text = typed.other.replace(/[$\s]/g, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
    return /^\d+(\.\d{0,2})?$/.test(text) ? Math.round(Number(text) * 100) : 0;
  }

  /* ---------- 8. painting ---------- */

  const movers = bands.concat([document.querySelector("[data-after]"), document.querySelector(".foot")]);

  /* about.calm: new facts in the same place, so nothing moves. about.ask === false: the caller asks for times itself. */
  function paint(about) {
    const before = movers.map(function (one) { return one.getBoundingClientRect(); });
    const active = document.activeElement;
    const had = active && active.dataset ? active.dataset.key : null;
    const cursor = had && /^f-/.test(had) && active.type !== "email" ? [active.selectionStart, active.selectionEnd] : null;
    const service = find(choice.service);

    bands.concat([bare]).forEach(function (band, g) {
      const inside = shown().filter(function (one) { return band === bare ? one.guard === null : one.guard === g; });
      const isOpen = !!service && inside.includes(service);
      const rest = inside.filter(function (one) { return one !== service; });
      band.classList.toggle("is-open", isOpen);
      const parts = isOpen ? openPart(service) : [];
      if (rest.length) parts.push(el("ul", { class: "rows" }, rest.map(row)));
      if (band === bare) {
        const body = el("div", { class: "body" }, isOpen ? [el("div", { class: "open" }, parts.splice(0, parts.length - 1))].concat(parts) : parts);
        if (band.children[1] !== giftBox) band.children[1].remove();
        giftBox.before(body);
      } else {
        // The number stays where it is: a radio button that is taken out of the page loses the keyboard.
        while (band.children.length > 1) band.lastElementChild.remove();
        band.append.apply(band, parts);
      }
    });
    if (service && service.guard !== null) rack.dataset.open = service.guard;
    else delete rack.dataset.open;
    giftBox.replaceChildren.apply(giftBox, giftPart());
    bands.forEach(function (band, g) { band.querySelector("input").checked = g === guard; });

    if (had && !document.contains(active)) {
      const again = focusOn(had);
      if (again && cursor) again.setSelectionRange(cursor[0], cursor[1]);
    }
    slide(before, about.calm);
    settle();
    if (about.ask !== false) fetchTimes();
  }

  /* The bands were re-laid at once. This only shows them travelling there, and can be cut short at any point. */
  function slide(before, calm) {
    movers.forEach(function (one) { one.getAnimations().forEach(function (each) { each.cancel(); }); });
    if (calm || Kit.still()) return;
    movers.forEach(function (one, i) {
      const now = one.getBoundingClientRect();
      const x = Math.round(before[i].left - now.left), y = Math.round(before[i].top - now.top);
      if (x || y) one.animate([{ transform: "translate(" + x + "px," + y + "px)" }, { transform: "none" }], { duration: wideScreen.matches ? 260 : 200, easing: EASE });
    });
  }

  function focusOn(key) {
    const node = document.querySelector("[data-key=\"" + key + "\"]");
    if (node) node.focus({ preventScroll: true });
    return node;
  }

  /* Scrolls only as far as needed to see the whole of it, or to its top. */
  function bring(node, toTop) {
    if (!node) return;
    let top = 0, height = node.offsetHeight;
    for (let one = node; one; one = one.offsetParent) top += one.offsetTop;
    const bar = document.querySelector(".top").offsetHeight;
    const high = top - bar, low = top + height - window.innerHeight + 8;
    let to = window.scrollY;
    if (toTop || to > high) to = high;
    else if (to < low) to = Math.min(low, high);
    if (Math.abs(to - window.scrollY) > 2) window.scrollTo({ top: to, behavior: Kit.still() || toTop ? "auto" : "smooth" });
  }

  /* ---------- 9. the comb ---------- */

  const nameBox = document.querySelector("[data-name]");
  const lettering = window.Guard.lettering();
  const handle = el("i");
  const comb = rack.querySelector("[data-comb]");
  const combPath = comb.querySelector("path");
  let isSeen = true, cutAt = null, at = 0, starts = [], stopMoving = null, held = null;

  function buildComb() {
    comb.append(handle);
    handle.addEventListener("pointerdown", grab);
    handle.addEventListener("pointermove", drag);
    handle.addEventListener("pointerup", letGo);
    handle.addEventListener("pointercancel", letGo);
  }

  /* Where each band starts, along the way the comb travels: down on a phone, across on a wide screen. */
  function measure() {
    starts = bands.map(function (band) { return wideScreen.matches ? band.offsetLeft : band.offsetTop; });
  }

  function guardAt(where) {
    for (let g = starts.length - 1; g > 0; g -= 1) {
      if (where >= starts[g]) return g;
      if (where >= starts[g - 1]) return g - 1 + (where - starts[g - 1]) / (starts[g] - starts[g - 1]);
    }
    return 0;
  }

  /* The comb, its teeth and the name, all from one number. */
  function place(where) {
    at = Math.max(0, Math.min(starts[starts.length - 1], where));
    const g = guardAt(at);
    comb.style.transform = wideScreen.matches ? "translateX(" + at + "px)" : "translateY(" + at + "px)";
    comb.classList.toggle("on-dark", g >= 2.5);
    combPath.setAttribute("d", window.Guard.comb(g));
    if (held) mark(Math.round(g));
    cutName(g);
  }

  function cutName(g) {
    if ((!isSeen && cutAt !== null) || (cutAt !== null && Math.abs(cutAt - g) < 0.004)) return;
    cutAt = g;
    lettering.cut(g);
  }

  function mark(g) {
    bands.forEach(function (band, i) { band.classList.toggle("under", i === g); });
  }

  /* To the top edge of its band. */
  function settle() {
    if (held) return;
    measure();
    const from = at, to = starts[guard];
    if (stopMoving) stopMoving();
    stopMoving = null;
    if (from === to) return place(to);
    stopMoving = Kit.ease(QUICK, function (part) { place(from + (to - from) * part); }, curve);
  }

  function along(event) { return wideScreen.matches ? event.clientX : event.clientY + window.scrollY; }

  function grab(event) {
    if (event.button) return;
    if (stopMoving) stopMoving();
    stopMoving = null;
    window.clearTimeout(hinting);
    measure();
    held = { from: along(event), at: at, moved: false };
    handle.setPointerCapture(event.pointerId);
    rack.classList.add("held");
    mark(Math.round(guardAt(at)));
  }

  function drag(event) {
    if (!held) return;
    const way = along(event) - held.from;
    if (Math.abs(way) > 5) held.moved = true;
    if (held.moved) place(held.at + way);
  }

  function letGo(event) {
    if (!held) return;
    const wasMoved = held.moved;
    held = null;
    rack.classList.remove("held");
    if (event.type === "pointercancel") return settle();
    const g = Math.round(guardAt(at));
    const service = find(choice.service);
    if (!wasMoved && service && service.guard === g) return choice.slot ? settle() : close();
    // Back where it started, with the band already open: nothing was asked for.
    if (service && service.guard === g) return settle();
    openGuard(g, 0);
  }

  /* Once, for someone who has not touched it: the comb slips a little and the name answers. */
  let hinting = 0;
  function hint() {
    if (Kit.still() || core.recall("slid")) return;
    hinting = window.setTimeout(function () {
      if (held || choice.service || window.scrollY > 40) return;
      measure();
      const room = (starts[1] - starts[0]) * 0.62, from = starts[guard];
      if (guard !== 0) return;
      stopMoving = Kit.ease(900, function (part) { place(from + (part === 1 ? 0 : Math.sin(part * Math.PI) * room)); }, function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(2 - 2 * t, 2) / 2; });
    }, 1300);
  }

  function remember() {
    window.clearTimeout(hinting);
    core.remember("slid", true);
  }

  function prepareName() {
    new IntersectionObserver(function (seen) {
      isSeen = seen[seen.length - 1].isIntersecting;
      if (isSeen) cutName(guardAt(at));
    }, { rootMargin: "200px" }).observe(nameBox);
  }

  function relayout() {
    if (stopMoving) stopMoving();
    measure();
    at = starts[guard];
    lettering.measure();
    cutAt = null;
    place(at);
  }

  /* ---------- 10. hours and people ---------- */

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function paintOpen() {
    const words = core.open().label;
    document.querySelectorAll("[data-open]").forEach(function (node) { if (node.textContent !== words) node.textContent = words; });
  }

  function paintHours() {
    const week = window.CoreEngine.week(core.shop);
    const today = core.time.parts(core.time.now()).dow;
    // The shop's week starts on the first open day after a closed one.
    const first = Math.max(0, week.findIndex(function (one, i) { return one.ranges.length && !week[(i + 6) % 7].ranges.length; }));
    document.querySelector("[data-hours]").replaceChildren.apply(document.querySelector("[data-hours]"), week.map(function (none, i) {
      const one = week[(first + i) % 7];
      const isToday = one.dow === today;
      return el("tr", { class: isToday ? "today" : null }, [el("th", { scope: "row", text: DAYS[one.dow] }), el("td", {}, [one.text, isToday ? el("span", { class: "vh", text: ", today" }) : null]), el("td", { text: core.shop.resources.filter(function (each) { return each.kind === "staff" && each.hours && (each.hours[one.dow] || []).length; }).map(function (each) { return each.name; }).join(", ") })]);
    }));
  }

  /* ---------- 11. steps and the Back button ---------- */

  /* A form, a payment and what was booked are steps in the browser's history, so the phone's Back button closes them
     one by one and never the site. history.state.depth says how many are open. */
  function depth() { return (history.state || {}).depth || 0; }

  function deeper() {
    // The page puts itself in the right place. The browser's own memory of it is about another layout.
    if (!depth()) history.scrollRestoration = "manual";
    history.pushState({ depth: depth() + 1 }, "");
  }

  let leaving = null;     // what to do once the steps are out of the history

  /* Takes the steps back out of the history, down to `left`, and goes on from there. */
  function unwind(then, left) {
    const count = depth() - (left || 0);
    if (count <= 0) return then();
    leaving = then;
    history.go(-count);
  }

  function onBack() {
    const next = leaving;
    leaving = null;
    if (!depth()) history.scrollRestoration = "auto";
    if (next) return next();
    if (isConfirming()) return deeper();   // the bank is being asked right now: stay until it has answered
    if (after && after.at === "pay" && depth() === 1) return backToForm();
    leaveStep();
  }

  function backToForm() {
    const isGift = after.what === "gift";
    endAfter();
    paint({});
    bring(isGift ? giftBox : document.querySelector(".is-open"), true);
    focusOn(isGift ? "gift-head" : "step");
  }

  function leaveStep() {
    if (!choice.slot && !choice.wait && !choice.gift) return;
    const was = { start: choice.slot ? choice.slot.start : null, service: choice.service, isDone: !!after && after.at === "done" };
    if (choice.gift || was.isDone) {
      // Finished: the rack is closed again, as it was found.
      window.Guard.next(mine.list());
      choose({ service: choice.gift || was.isDone ? null : was.service });
      paint({});
      const ticket = was.isDone && was.start ? document.querySelector(".ticket") : null;
      if (ticket) {
        ticket.focus({ preventScroll: true });
        return window.scrollTo({ top: 0, behavior: "auto" });
      }
      if (!focusOn(was.service ? "row-" + was.service : "gift")) focusOn("gift");
      return bring(document.activeElement);
    }
    choose({ slot: null, wait: null });
    paint({});
    bring(document.querySelector(".is-open"));
    if (!focusOn("t-" + was.start)) focusOn("head");
  }

  /* ---------- 12. sending, paying, done ---------- */

  let sending = 0;          // forms the shop is answering
  let attempt = null;       // { text, idem }: the same order sent twice, by a double tap or after an error, is still one
  let flight = null;        // what the shop was asked last
  let letting = null;       // a time that was kept for a payment nobody finished, being given back

  function isConfirming() {
    return !!after && after.at === "pay" && !!after.box.querySelector(".c-pay__button.is-busy");
  }

  function endAfter() {
    if (!after) return;
    const was = after;
    after = null;
    if (was.at !== "pay") return was.part && was.part.destroy();
    // The time would stay taken for ten minutes, also for the person who only went back to correct a line.
    attempt = null;
    giveBack(was);
    if (was.part) was.part.destroy();
  }

  /* What nobody paid for is given back at once. Money that came in at that very moment is never given up: what was
     booked stands, and its last page opens. */
  function giveBack(about) {
    core.remember("paying", null);
    letting = core.pay.leave(about.result).then(function (left) {
      if (left.paid && left.paid.ok !== false) finish(Object.assign({}, about, { result: Object.assign({}, about.result, left.paid) }));
    }).catch(function () {});
  }

  /* Every form of this page ends here.
       what     "booking", "gift" or "wait"
       order    what core.book.start, core.gift.start or core.wait.join takes, without `idem`
       form     form.refuse(error) puts a refusal where it belongs, form.say(words) shows a line above the button */
  async function commit(what, order, form) {
    if (navigator.onLine === false) return form.say("You are offline, so nothing was sent. What you typed stays here. Press the button again when you are back.");
    await flight;
    await letting;
    const text = JSON.stringify([what, order]);
    if (!attempt || attempt.text !== text) attempt = { text: text, idem: core.idem() };
    const send = { booking: core.book.start, gift: core.gift.start, wait: core.wait.join }[what];
    const where = { service: choice.service, slot: choice.slot, wait: choice.wait, gift: choice.gift };
    flight = send(Object.assign({ idem: attempt.idem }, order));
    const started = await flight;
    const about = started.ok ? { what: what, order: order, token: started.token, result: started, email: me ? me.client.email : (order.client || order.from).email } : null;
    if (!form.node.isConnected) {
      // Back was pressed before the shop had answered. What waits for money is given back, what stands is shown.
      attempt = null;
      if (!about) return;
      if (started.payment) return giveBack(about);
      return unwind(function () { choose(where); finish(about); });
    }
    if (!started.ok) {
      // These end the attempt: the next press is a new one.
      if (["expired", "conflict", "payment_failed", "needs_action"].includes(started.error.code)) attempt = null;
      if (started.error.code === "sign_in") {
        // Signed out meanwhile: the form asks for the name and the email again.
        me = null;
        paint({});
        const line = document.querySelector(".form > .alert");
        line.textContent = started.error.message;
        line.hidden = false;
        return focusOn("step");
      }
      return form.refuse(started.error);
    }
    keepPerson();
    if (started.payment) openPay(about);
    else finish(about);
  }

  /* What was ticked, and nothing else, stays on this device. */
  function keepPerson() {
    if (me) return;
    if (typed.keep) core.remember("person", { name: typed.name.trim(), email: typed.email.trim(), phone: typed.phone.trim() }, { personal: true });
    else core.forget("person");
  }

  const PAY_WORDS = {
    title: "Pay the deposit", title_setup: "Save a card", pay: "Pay {amount}", pay_booking: "Pay {amount} now", setup_booking: "Save the card and book",
    kept: "This time is yours for {minutes} minutes while you pay."
  };

  async function openPay(about) {
    const isGift = about.what === "gift";
    const place = el("div");
    after = Object.assign({ at: "pay", box: el("div", { class: "full" }, [
      el("p", { class: "chosen", tabindex: -1, key: "step", text: isGift ? core.money(about.order.amountCents) + " for " + about.order.to.name : whenWords(choice.slot) }),
      el("div", { class: "words" }, [button("word", isGift ? "Change the card" : "Change the details", "back", function () { history.back(); })]),
      place
    ]) }, about);
    const step = after;
    if (!isGift) holdOpen(about);
    deeper();
    paint({});
    const text = Object.assign({}, PAY_WORDS, isGift ? { title: "Pay for the gift card" } : {
      error_payment_failed: "Declined, and nothing was taken. " + whenWords(choice.slot) + " is still yours for a few minutes. Try a different card."
    });
    step.part = core.parts.pay(place, about.result.payment, { what: about.what, token: about.token, text: text, level: 4, focus: false, onRestart: function () { history.back(); } });
    bring(isGift ? giftBox : step.box.closest(".band, .bare"), true);
    focusOn("step");
    const result = await step.part.promise;
    if (after !== step || !result) return;
    if (result.ok) finish(Object.assign({}, about, { result: Object.assign({}, about.result, result) }));
    else if (TIME_GONE.includes((result.error || {}).code) && !isGift) {
      after.at = "lost";     // there is nothing left to give back
      timeGone(result.error);
    }
  }

  /* Paid, or nothing was due. The form is over, so one step is left: this one. */
  function finish(about) {
    attempt = applied = null;
    core.remember("paying", null);
    if (after) after.at = "settled";
    if (about.what === "booking") mine.keep(about.result.booking, about.token);
    unwind(function () {
      endAfter();
      if (!depth()) deeper();
      after = Object.assign({ at: "done" }, about);
      after.box = { booking: bookedPart, gift: giftedPart, wait: waitingPart }[about.what](about);
      Object.assign(typed, { note: "", code: "", other: "", to: "", toEmail: "", message: "" });
      paint({});
      bring(about.what === "gift" ? giftBox : after.box.closest(".band, .bare"), true);
      focusOn("step");
    }, 1);
  }

  /* The payment step is written down on this device, so that a reload or a closed tab there does not cost anyone their
     time: the page gives the time back when it opens, and has it chosen again. What was typed stays in this tab only. */
  const DRAFT = core.shop.id + ":draft";
  const OPEN = core.shop.id + ":pays:";

  function holdOpen(about) {
    core.remember("paying", { what: "booking", token: about.token, payment: { id: about.result.payment.id, token: about.result.payment.token }, service: choice.service, slot: choice.slot });
    try { sessionStorage.setItem(DRAFT, JSON.stringify(typed)); } catch (err) { /* then only the time comes back */ }
    // While this tab lives no other one gives its time back.
    if (navigator.locks) navigator.locks.request(OPEN + about.token, function () { return new Promise(function () {}); });
  }

  async function reopen() {
    const open = core.recall("paying");
    if (!open) return false;
    if (navigator.locks && await navigator.locks.request(OPEN + open.token, { ifAvailable: true }, function (free) { return !free; })) return false;
    core.remember("paying", null);
    const left = await core.pay.leave(open);
    let draft = null;
    try { draft = JSON.parse(sessionStorage.getItem(DRAFT)); sessionStorage.removeItem(DRAFT); } catch (err) { /* nothing was kept */ }
    if (draft) Object.assign(typed, draft);
    const service = find(open.service);
    if (left.paid && left.paid.booking) {
      choose({ service: open.service, slot: open.slot });
      finish({ what: "booking", token: open.token, result: left.paid, email: typed.email || "you" });
      return true;
    }
    if (!service || service.hidden || depth() || choice.service) return !!choice.service;
    const day = await core.slots({ lines: [{ id: service.id }], date: core.time.parts(open.slot.start).date, resourceId: open.slot.resourceId });
    if (choice.service) return true;
    const fits = day.ok && day.slots.some(function (one) { return one.start === open.slot.start; });
    const words = "The page was closed before you paid, so nothing was booked or charged. " + whenWords(open.slot);
    if (!fits) {
      choose({ service: service.id });
      taken = { message: words + " went to someone else since. These are free.", slots: [] };
    } else {
      deeper();
      choose({ service: service.id, slot: open.slot });
      back = words + " is still free.";
      codeAgain = !!typed.code;
    }
    paint({});
    bring(document.querySelector(".is-open"), true);
    focusOn(fits ? "step" : "head");
    return true;
  }

  /* The visit above the prices: the shop is asked whether it still stands, and where. */
  async function checkMine() {
    for (const one of mine.list()) {
      const answer = await core.manage.get(one.token);
      if (answer.ok) mine.keep(answer.booking, one.token);
      else if (["not_found", "expired", "bad_request"].includes(answer.error.code)) mine.drop(one.token);
    }
    window.Guard.next(mine.list());
  }

  function doneBox(head, sentence, more) {
    return el("div", { class: "full done" }, [el("p", { class: "chosen", tabindex: -1, key: "step", text: head }), el("p", { class: "when", role: "status", text: sentence })].concat(more));
  }

  function word(words, href, more) { return el("a", Object.assign({ class: "word", href: href, text: words }, more)); }

  /* The emails this shop would send, and what the preview is. */
  function mailLines(words) {
    if (core.mode !== "demo") return [];
    return [el("p", { text: words }), el("p", { class: "c-note", text: core.previewLine() })];
  }

  function sumOf(rows) {
    return el("dl", { class: "sum" }, rows.map(function (one) { return el("div", {}, [el("dt", { text: one[1] }), el("dd", { text: one[0] })]); }));
  }

  function bookedPart(about) {
    const booking = about.result.booking, quote = booking.quote, isWaiting = about.result.status === "processing";
    const who = (booking.contact || {}).firstName || "";
    const rows = [];
    if (booking.paid) rows.push([core.money(booking.paid), "paid"]);
    if (quote.giftCents) rows.push([core.money(quote.giftCents), "from the gift card"]);
    rows.push([core.money(booking.due), "at the visit"]);
    return doneBox(whenWords(booking), isWaiting ? "Your payment is still going through. We will email you when it is done." : "You are booked" + (who ? ", " + who : "") + ".", [
      sumOf(rows),
      el("p", { text: ((quote.policy || {}).sentences || {}).cancel }),
      isWaiting ? null : el("div", { class: "words" }, [
        word("Add to calendar", core.ics(booking, { title: booking.lines[0].name + " at " + core.shop.name, note: core.shop.parking }), { download: "low-guard-" + booking.ref + ".ics" }),
        about.token ? word("Move or cancel", core.shop.links.manage + "#m=" + about.token) : null
      ]),
      el("p", { text: core.shop.parking + " Running late? Call " + core.shop.phoneLabel + ". Booking " + booking.ref + "." })
    ].concat(mailLines("In the real one, this link comes by email to " + about.email + ". Here, Move or cancel opens it.")));
  }

  function giftedPart(about) {
    const order = about.order, to = order.to, page = core.shop.links.gift;
    const words = el("div", { class: "words" }, [word(to.email ? "See the receipt" : "Open and print the card", page + "#g=" + about.token)]);
    const box = doneBox(core.money(order.amountCents) + " for " + to.name, about.result.status === "processing" ? "Your payment is still going through. We will email you when it is done."
      : to.email ? "Paid. The card goes to " + to.email + "." : "Paid. The card is ready to print or to send on.", [
      words, el("p", { text: "It is spent by typing its code when booking, or by showing it in the shop." })
    ].concat(mailLines("In the real one, this comes by email to " + about.email + ". Here, the link above opens it.")));
    // In the demo the other person's page can be looked at too. The shop only tells the code to a buyer who has to pass it on.
    if (core.mode === "demo" && !to.email) core.purchase.get(about.token).then(function (answer) {
      const card = answer.ok && answer.vouchers[0];
      if (card && card.shown) words.append(word("What " + to.name + " sees", page + "#c=" + card.shown));
    });
    return box;
  }

  function waitingPart(about) {
    const service = find(about.order.lines[0].id);
    return doneBox("On the list for " + longDay(about.order.date), "We email you once, when a " + service.name.toLowerCase() + " opens that day.", [
      el("div", { class: "words" }, [about.token ? word("See or leave the list", core.shop.links.manage + "#w=" + about.token) : null])
    ].concat(mailLines("In the real one, this link comes by email to " + about.email + ". Here it opens from this page.")));
  }

  /* Some banks open a page of their own and send the customer back here. */
  async function afterBank(answer) {
    const kept = answer.kept || {};
    const row = answer.booking || (kept.what === "booking" && kept.token ? ((await core.manage.get(kept.token)) || {}).booking : null);
    const bought = answer.purchase || (kept.what === "gift" && kept.token ? ((await core.purchase.get(kept.token)) || {}).purchase : null);
    const about = { what: kept.what, token: kept.token, result: answer, email: "you" };
    if (row && (answer.ok || answer.payment)) {
      choose({ service: row.lines[0].id, slot: { start: row.start, resourceId: row.resourceId } });
      deeper();
      if (answer.ok) return finish(about);
      return openPay(about);
    }
    if (bought && (answer.ok || answer.payment)) {
      const detail = bought.detail || {};
      about.order = { amountCents: detail.amountCents, to: detail.to || { name: "you" } };
      choose({ service: null, gift: true });
      deeper();
      if (answer.ok) return finish(about);
      return openPay(about);
    }
    openGuard(guard, 0);
    taken = { message: (answer.error || {}).message || answer.message || "", slots: [] };
    paint({});
  }

  /* From "Your visits": the same cut with the same barber, or a time from the waiting list. */
  function startAgain() {
    const again = core.recall("again");
    core.forget("again");
    const service = again && find(again.service);
    if (!service || service.hidden) return reopen();
    choose({ service: service.id, who: again.who && peopleFor(service).some(function (one) { return one.id === again.who; }) ? again.who : null });
    paint({});
    if (again.slot) return pick(again.slot);
    bring(document.querySelector(".is-open"), true);
    focusOn("head");
  }

  async function knowMe() {
    if (!core.account.signedIn()) { me = null; return; }
    const answer = await core.account.me();
    // The made-up regular of the demo has a made-up card. It is on the page of visits, and nothing can be paid with it.
    const isSample = core.mode === "demo" && answer.ok && answer.client.email === core.shop.sampleRegular;
    me = answer.ok ? { client: answer.client, cards: isSample ? [] : answer.cards } : null;
    if (me) Object.assign(typed, { name: me.client.name || "", email: me.client.email || "" });
    refresh();
  }

  /* ---------- 13. start ---------- */

  window.Guard.times(document.querySelector("main"));
  prepareHeads();
  buildComb();
  paint({});
  paintHours();
  paintOpen();
  prepareName();
  const wanted = window.Guard.pressed(), early = shown().find(function (one) { return one.name === wanted; });
  if (early) openAt(early.id, null, null);

  document.querySelectorAll("[data-book]").forEach(function (link) {
    link.addEventListener("click", function (event) {
      event.preventDefault();
      const show = function () {
        if (!choice.service) openGuard(guard, 0);
        bring(document.querySelector(".is-open"), !!choice.slot);
        focusOn(choice.slot || choice.wait ? "step" : "head");
      };
      if (choice.service) show();
      else if (!isConfirming()) unwind(show);
    });
  });
  // A place on this page is not a step: Back would have to undo it before it closes what is open.
  document.querySelectorAll("a[href='#hours'], a[href='#find'], .skip").forEach(function (link) {
    link.addEventListener("click", function (event) {
      const place = document.querySelector(link.getAttribute("href"));
      event.preventDefault();
      bring(place, true);
      place.tabIndex = -1;
      place.focus({ preventScroll: true });
    });
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (depth()) history.back();
    else if (choice.service) shut();
  });
  window.addEventListener("popstate", onBack);
  window.addEventListener("resize", relayout);
  core.on("catalog", function () { refresh(); paintHours(); paintOpen(); });
  core.on("booking", forgetTimes);
  core.on("account", function () { if (!sending) knowMe(); });

  /* A page left open: the times are asked for again every few minutes, and a new day is a new page. */
  let day = core.time.today(), asked = Date.now();
  function tick() {
    paintOpen();
    if (document.hidden) return;
    const isNew = day !== core.time.today();
    if (!isNew && Date.now() - asked < 240000) return;
    day = core.time.today();
    asked = Date.now();
    answers.clear();
    if (isNew) {
      if (choice.date && choice.date < day) choose({ days: true, date: null, who: choice.who });
      paintHours();
      checkMine();
      if (!depth()) return refresh();
    }
    fetchTimes();
  }
  window.setInterval(tick, 30000);
  document.addEventListener("visibilitychange", tick);

  const kept = core.recall("person");
  if (kept) Object.assign(typed, kept, { keep: true });
  core.pay.resume().then(async function (answer) {
    if (depth()) history.replaceState(null, "");   // a reload: the steps are gone, and only their number was left
    await knowMe();
    if (answer) afterBank(answer);
    else startAgain();
    checkMine();
  });
  // The first band's times are waiting before anyone presses it.
  core.ready().then(function () { const first = shown().find(function (one) { return one.guard === guard; }); if (first && !choice.service) askNext(first.id, null); hint(); }, hint);
})();
