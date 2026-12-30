/* How the page works.

   `choice` holds everything the visitor has picked and nothing else. see(choice) works out what that means right now
   (which opening, what it costs, how long), and render() puts it on the page. Every press changes `choice` and renders:
   the name, the price and the clock answer at once, and the openings follow if they are not here yet. An answer that comes
   in is only stored; the page is always drawn from the choice as it is at that moment, so a late one can not show.

   The booking panel has three stages: choosing, paying, booked. `mine` is the chair from the second one on: held for ten
   minutes, then booked. While there is one, the clock shows it and nothing else. */
(function () {
  "use strict";

  const Hour = window.Hour, Kit = window.CoreKit, Dial = window.Dial;
  const { core, $, LONG_DAYS, facial, step, person, fullTime, clockTime, noonOf, dateOf, daysAway, capital, longDate, dayWord, stepWords,
    make, put, fill, linkButton, wrong, tickBox, fieldError, watchFields, checkForm, showButton } = Hour;
  const LENGTHS = [20, 30, 45, 60];
  const FRESH = 60 * 1000;                              // how long an answer about openings is good for
  const AHEAD = 14;                                     // days to choose from
  const EN_SPACE = "\u2002";

  const choice = {
    minutes: 30,               // how long they have: 20 to 60, in fives
    id: "extraction-30",       // the facial
    start: null,               // a time they picked (ms). null: the next opening
    date: null,                // a day they picked. null: the first day with an opening
    who: null,                 // a person they picked. null: whoever is free
    extras: [],                // ids of what they added
    step: null,                // the step they tapped on the clock
    inside: false,             // "What happens in it" is open
    booking: false,            // the booking is open
    when: false                // the days and times in it are open
  };
  let gone = null;             // a time that was on the clock and is not free any more
  let held = null;             // a finger is on the knob: { free, offset, slot }
  let mine = null;             // the chair they are paying for or have booked: { slot, line, token, ... }
  let stage = "choose";        // "choose", "pay" or "done"
  let roomDay = null;          // the weekday they pressed over the chairs. null: the day on the clock

  /* ---------- the shop ---------- */

  function sold() { return core.shop.services.filter(function (one) { return !one.hidden; }); }
  function suggested() { return sold().filter(function (one) { return one.suggest !== false; }); }

  /* The longest that fits; among equals the first in shop.js. Never the dearest by rule. */
  function bestFor(minutes) {
    return suggested().reduce(function (best, one) {
      return one.minutes <= minutes && (!best || one.minutes > best.minutes) ? one : best;
    }, null);
  }

  /* What else fits: the same length first, then the longest of the shorter ones. The one on the clock changes places with
     the suggestion, so a row that was pressed holds the way back. */
  function alsoFits(minutes, id) {
    const best = bestFor(minutes);
    const others = suggested().filter(function (one) { return one !== best && one.minutes <= minutes; })
      .sort(function (a, b) { return b.minutes - a.minutes; }).slice(0, 2);
    return others.some(function (one) { return one.id === id; }) || best.id === id
      ? others.map(function (one) { return one.id === id ? best : one; })
      : [best].concat(others).slice(0, 2);
  }

  function works(one, dow) { return ((one.hours || {})[dow] || []).length > 0; }

  function checkSteps() {
    const order = core.shop.steps.map(function (one) { return one.id; });
    core.shop.services.forEach(function (one) {
      const sum = one.steps.reduce(function (all, part) { return all + part[1]; }, 0);
      const inOrder = one.steps.every(function (part, i) { return !i || order.indexOf(part[0]) > order.indexOf(one.steps[i - 1][0]); });
      const inFives = one.steps.every(function (part) { return part[1] % 5 === 0; });
      if (sum !== one.minutes || !inOrder || !inFives) console.error("shop.js: the steps of " + one.id + " do not make " + one.minutes + " minutes.");
    });
    if (core.shop.steps.some(function (one) { return one.name.length > 7; })) console.error("shop.js: a step name is over seven letters.");
  }

  /* ---------- openings ---------- */

  const known = new Map();                              // question -> { at, answer }
  const asking = new Map();                             // question -> promise
  const rehearse = core.mode === "demo" ? new URLSearchParams(location.search).get("show") : null;
  let tries = 0, taken = null;

  function dayKey(c, date) { return [c.id, c.who || "", date].join("|"); }
  function weeksKey(c) { return [c.id, c.who || "", "days"].join("|"); }

  function peek(key) { const have = known.get(key); return have ? have.answer : null; }

  function ask(key, name, args) {
    const have = known.get(key);
    if (have && core.time.now() - have.at < FRESH) return Promise.resolve(have.answer);
    if (asking.has(key)) return asking.get(key);
    const going = Promise.resolve().then(function () { return core[name](args); })
      .catch(function () { return { ok: false, error: { code: "server" } }; })
      .then(function (answer) {
        const kept = rehearse ? rehearsal(name, args, answer) : answer;
        known.set(key, { at: kept.ok ? core.time.now() : 0, answer: kept });
        asking.delete(key);
        return kept;
      });
    asking.set(key, going);
    return going;
  }

  function askDay(c, date) {
    return ask(dayKey(c, date), "slots", { lines: [{ id: c.id }], date: date, resourceId: c.who || undefined });
  }

  function askWeeks(c) {
    return ask(weeksKey(c), "days", { lines: [{ id: c.id }], from: core.time.today(), count: AHEAD, resourceId: c.who || undefined });
  }

  function firstDay(weeks) {
    const today = core.time.today();
    const found = weeks.days.slice(0, 8).find(function (one) { return one.open && one.date !== today; });
    return found ? found.date : null;
  }

  /* Everything see() needs for this choice. */
  async function fetchFor(c) {
    const first = await askDay(c, c.date || core.time.today());
    if (!first.ok || first.slots.length || c.date) return;
    const weeks = await askWeeks(c);
    const date = weeks.ok ? firstDay(weeks) : null;
    if (date) await askDay(c, date);
  }

  /* ?show=full, closed, none, gone, error or offline: the page as it looks on such a day. Demo only. */
  function rehearsal(name, args, answer) {
    const today = core.time.today();
    if (rehearse === "error" && tries < 1) return { ok: false, error: { code: "server" } };
    if (rehearse === "none") return name === "slots" ? { ok: true, slots: [], reason: "full" } : { ok: true, days: answer.days.map(function (one) { return Object.assign({}, one, { open: false }); }) };
    if (rehearse === "full" || rehearse === "closed") {
      if (name === "slots" && args.date === today) return { ok: true, slots: [], reason: rehearse };
      if (name === "days") return { ok: true, days: answer.days.map(function (one) { return one.date === today ? Object.assign({}, one, { open: false }) : one; }) };
    }
    if (rehearse === "gone" && name === "slots" && taken && answer.ok) {
      return Object.assign({}, answer, { slots: answer.slots.filter(function (slot) { return slot.start !== taken; }) });
    }
    return answer;
  }

  /* What a choice means now. state: "ready", "loading", "error", "full" (the day they picked), "none" (nothing all week). */
  function see(c) {
    const service = facial(c.id);
    const out = { state: "loading", service: service, slot: null, day: null, spare: c.minutes - service.minutes, todayReason: null, missed: false };
    if (mine) return Object.assign(out, { state: "ready", slot: mine.slot, day: { slots: [mine.slot] } });
    if (held) return Object.assign(out, { state: held.slot ? "ready" : "loading", slot: held.slot, day: held.day });
    const today = core.time.today();
    let day = peek(dayKey(c, c.date || today));
    if (day && day.ok && !day.slots.length && !c.date) {
      out.todayReason = day.reason;
      const weeks = peek(weeksKey(c));
      if (!weeks) return out;
      const date = weeks.ok ? firstDay(weeks) : null;
      if (weeks.ok && !date) return Object.assign(out, { state: "none" });
      day = weeks.ok ? peek(dayKey(c, date)) : weeks;
    }
    if (!day) return out;
    if (!day.ok) return Object.assign(out, { state: "error" });
    if (!day.slots.length) return Object.assign(out, { state: "full", todayReason: day.reason });
    const wished = c.start && day.slots.find(function (slot) { return slot.start === c.start; });
    const after = c.start && day.slots.find(function (slot) { return slot.start > c.start; });
    return Object.assign(out, {
      state: "ready", day: day, missed: !!c.start && !wished,
      slot: wished || after || (c.start ? day.slots[day.slots.length - 1] : day.slots[0])
    });
  }

  function priceOf(c, slot) {
    return core.local.quote({
      kind: "booking", lines: [{ id: c.id, options: c.extras.slice() }],
      slot: slot ? { start: slot.start, resourceId: slot.resourceId } : undefined
    });
  }

  function endOf(view) { return view.slot.start + view.service.minutes * 60000; }

  /* ---------- the clock ---------- */

  const clock = Dial.clock(document.querySelector(".dial"), {
    names: Dial.STEPS.map(function (id) { return step(id).name; }),
    onHand: function (x, y) { $("knob").style.transform = "translate(" + x + "px," + y + "px)"; }
  });
  clock.go({ start: 0, steps: facial(choice.id).steps, reach: choice.minutes }, 0);

  function lightSlice(id) {
    document.querySelectorAll(".slice").forEach(function (one) { one.classList.toggle("is-lit", one.dataset.step === id); });
    clock.pick(id);
  }

  /* ---------- render ---------- */

  function render(ms) {
    const view = see(choice), service = view.service, slot = view.slot;
    const spare = view.spare;

    // The clock.
    const next = { steps: service.steps };
    if (slot) next.start = core.time.parts(slot.start).minutes;
    if (!held) next.reach = choice.minutes;
    clock.go(next, ms);
    lightSlice(choice.step);
    const soon = slot && slot.start - core.time.now() <= 3600000 && daysAway(slot.start) === 0;
    clock.now(soon ? core.time.parts(core.time.now()).minutes % 60 : null);

    // The two times. With minutes to spare the long hand is when they have to be back, not when the facial ends.
    put($("in-label"), !slot || daysAway(slot.start) === 0 ? "Sit at" : capital(dayWord(slot.start)) + " at");
    put($("in"), slot ? clockTime(slot.start) : EN_SPACE);
    put($("out-label"), spare > 0 ? "Back by" : "Done at");
    put($("out"), slot ? clockTime(slot.start + choice.minutes * 60000) : EN_SPACE);
    document.querySelectorAll(".when").forEach(function (el) { el.classList.toggle("is-open", !slot); });

    // How long.
    const length = LENGTHS.filter(function (one) { return one <= choice.minutes; }).pop();
    document.querySelectorAll("#lengths input").forEach(function (one) { one.checked = Number(one.value) === length; });
    const knob = $("knob");
    knob.setAttribute("aria-valuenow", choice.minutes);
    knob.setAttribute("aria-valuetext", choice.minutes + " minutes" + (slot ? ", " + (spare > 0 ? "back by " : "done at ") + clockTime(slot.start + choice.minutes * 60000) : ""));

    // What they get.
    put($("pick-name"), service.name);
    put($("pick-price"), core.money(service.priceCents));
    put($("about"), choice.step ? stepWords(choice.step, service)
      : spare > 0 ? (slot ? "Done at " + clockTime(endOf(view)) + ", with " + spare + " to spare." : service.minutes + " minutes, with " + spare + " to spare.") + (spare < 10 ? " " + service.desc : "")
      : service.desc);
    renderInside(view);
    fill($("key"), service.steps, function () { return make("li"); }, function (li, part) { put(li, step(part[0]).name); });

    renderOffer(view);
    if (roomDay === null) renderRoom(core.time.parts(slot ? slot.start : core.time.now()).dow || 1);
    fill($("fits"), alsoFits(choice.minutes, choice.id), buildFit, writeFit);
    if (choice.booking) renderBooking(view);
    return view;
  }

  function renderInside(view) {
    const list = $("inside");
    $("more").setAttribute("aria-expanded", String(choice.inside));
    list.hidden = !choice.inside;
    if (!choice.inside) return;
    let at = view.slot ? view.slot.start : 0;
    fill(list, view.service.steps, function () {
      const li = make("li"), words = make("span");
      words.append(make("strong"), " ", make("span"));
      li.append(make("b"), words);
      return li;
    }, function (li, part) {
      put(li.children[0], view.slot ? clockTime(at) : part[1] + " min");
      put(li.children[1].children[0], step(part[0]).name + ".");
      put(li.children[1].children[1], step(part[0]).line);
      at += part[1] * 60000;
    });
  }

  function buildFit() {
    const li = make("li"), button = make("button", "fit");
    button.type = "button";
    const words = make("span");
    words.append(make("b"), make("span"));
    button.append(make("span"), words, make("em"));
    li.append(button);
    button.addEventListener("click", function () { choose(button.dataset.id, true); });
    return li;
  }

  function writeFit(li, service) {
    const button = li.firstElementChild, back = choice.minutes - service.minutes;
    if (button.dataset.id !== service.id) button.firstElementChild.replaceChildren(Dial.small(service.steps));
    button.dataset.id = service.id;
    put(button.children[1].children[0], service.name);
    put(button.children[1].children[1], service.minutes + " minutes, " + (back > 0 ? "so you get " + back + " back" : service.also));
    put(button.children[2], core.money(service.priceCents));
  }

  /* The button, the other times, and what has to be said before either. */
  function renderOffer(view) {
    const slot = view.slot, book = $("book"), quote = slot ? priceOf(choice, slot) : null;
    const offline = isOffline();
    book.setAttribute("aria-disabled", String(!slot || offline));
    put($("book-words"), offline ? "Offline"
      : slot ? "Book " + clockTime(slot.start) + " " + dayWord(slot.start)
      : view.state === "error" ? "No times to show" : view.state === "none" ? "None this week"
      : view.state === "full" ? "Pick another day" : "Checking today’s times");
    put($("book-now"), slot && quote.ok && !offline ? core.money(quote.dueNowCents) + " now" : "");
    book.hidden = view.state === "none" || view.state === "error";

    const or = $("or"), others = slot ? otherTimes(view) : [];
    or.hidden = !slot && view.state !== "none";
    if (or.dataset.for !== others.length + view.state) {
      or.dataset.for = others.length + view.state;
      or.replaceChildren();
      if (slot) or.append(make("span", "", "Or"));
      else or.append(make("span", "", "None this week. Try"));
      others.forEach(function (one, i) { or.append(linkButton("", function () { pickTime(Number(or.children[i + 1].dataset.start)); })); });
      or.append(linkButton("another day", function () { openBooking(true); }));
    }
    others.forEach(function (one, i) {
      const button = or.children[i + 1];
      button.dataset.start = one.start;
      put(button, clockTime(one.start));
    });
    renderNotice(view);
  }

  /* A handful of times spread over the day, half an hour apart at least. The one on the clock is left out, and has its
     place back as soon as another is chosen. */
  function otherTimes(view) {
    const spread = [];
    view.day.slots.forEach(function (slot) {
      const last = spread[spread.length - 1];
      if (spread.length < 4 && (!last || slot.start - last.start >= 1800000)) spread.push(slot);
    });
    return spread.filter(function (one) { return one.start !== view.slot.start; }).slice(0, 3);
  }

  let saidKey = null;

  function renderNotice(view) {
    const box = $("notice"), slot = view.slot;
    const lines = [];
    let more = null;
    if (view.state === "error") {
      lines.push("We couldn’t check today’s times.");
      more = ["Try again", function () { tries += 1; refresh(); }];
    } else if (slot && gone) {
      lines.push(clockTime(gone) + " just went. This is the next opening.");
    } else if (slot && view.missed) {
      lines.push(missedWords(view));
    } else if (slot && view.todayReason && !choice.date) {
      const open = core.open(), at = dayWord(slot.start);
      const when = "The first opening " + (at === "tomorrow" ? at : "is " + at) + (at === "tomorrow" ? " is " : " at ") + clockTime(slot.start) + ".";
      if (view.todayReason === "full") {
        lines.push("Today’s full. " + when);
        more = ["Tell me if today opens up", function () { openWait(core.time.today()); }];
      } else if (view.todayReason === "closed" || !open.open) {
        const opens = open.next && !open.open ? open.next : slot.start;
        const day = dayWord(opens);
        lines.push("Closed until " + clockTime(opens).replace(":00", "") + (day === "tomorrow" || day === "today" ? " " + day : " on " + day) + ".");
      } else lines.push("That’s the last of today. " + when);
    }
    const key = JSON.stringify([lines, more && more[0]]);
    if (key === saidKey) return;
    saidKey = key;
    box.replaceChildren();
    lines.forEach(function (text) { box.append(make("p", "", text)); });
    if (more) { const p = make("p"); p.append(linkButton(more[0], more[1])); box.append(p); }
    box.hidden = !lines.length;
    if (!more || more[0] === "Try again") $("wait").hidden = true;
  }

  /* The time they picked does not go with what they changed since. */
  function missedWords(view) {
    const time = clockTime(view.slot.start);
    if (choice.who) return person(choice.who).name + " isn’t free at " + clockTime(choice.start) + ". The next time with " + person(choice.who).name + " is " + time + ".";
    const shorter = LENGTHS.filter(function (one) { return one < view.service.minutes; }).reverse().find(function (one) {
      const day = peek(dayKey({ id: bestFor(one).id, who: null }, core.time.parts(choice.start).date));
      return day && day.ok && day.slots.some(function (slot) { return slot.start === choice.start; });
    });
    return "The " + view.service.minutes + "-minute facial doesn’t fit " + (view.slot.start > choice.start ? "before " : "after ") + time + "."
      + (shorter ? " The " + shorter + "-minute one does." : "");
  }

  function speak(view) {
    const slot = view.slot;
    put($("spoken"), view.service.name + ", " + view.service.minutes + " minutes" + (slot ? ", " + (daysAway(slot.start) ? dayWord(slot.start) + ", " : "")
      + "sit at " + clockTime(slot.start) + ", done at " + clockTime(endOf(view)) : "") + ", " + view.service.priceCents / 100 + " dollars."
      + (view.spare > 0 ? " " + view.spare + " minutes to spare." : ""));
  }

  /* ---------- choosing ---------- */

  let turn = 0;

  /* The one way the choice changes. The page answers now; what it does not know yet it asks for, and then draws again. */
  async function change(next, ms) {
    const before = choice.id;
    if (mine && stage === "done") { closeBooking(true); history.replaceState(null, ""); }
    if (mine && stage === "pay") { history.replaceState({ booking: true }, ""); backToChoosing(); }
    Object.assign(choice, next);
    if (choice.id !== before) {
      const offered = facial(choice.id).options || [];
      choice.extras = choice.extras.filter(function (id) { return offered.includes(id); });
      choice.step = null;
    }
    gone = null;
    const asked = turn += 1;
    let view = render(ms);
    if (view.state === "loading") {
      await fetchFor(Object.assign({}, choice));
      if (asked !== turn) return;
      view = render();
    }
    speak(view);
    prefetch();
  }

  /* The other lengths and the rows, so that the next press has its answer already. */
  function prefetch() {
    const ids = LENGTHS.map(function (one) { return bestFor(one).id; }).concat(alsoFits(choice.minutes, choice.id).map(function (one) { return one.id; }));
    Array.from(new Set(ids)).forEach(function (id) { fetchFor(Object.assign({}, choice, { id: id })); });
  }

  function forLength(minutes) {
    const best = bestFor(minutes), have = facial(choice.id);
    return { minutes: minutes, id: have.minutes === best.minutes && have.suggest !== false ? have.id : best.id };
  }

  /* A row keeps the length that was asked for: a shorter facial leaves time to spare. From the price list it is the facial
     that counts, and its own length. */
  function choose(id, keepLength) {
    const minutes = facial(id).minutes;
    return change({ id: id, minutes: keepLength ? Math.max(choice.minutes, minutes) : minutes });
  }

  function pickTime(start) { return change({ start: start, date: core.time.parts(start).date }); }

  $("lengths").addEventListener("change", function (event) { change(forLength(Number(event.target.value))); });
  // The same question at the foot of the page. Its answer is up on the dial.
  document.querySelectorAll("[data-length]").forEach(function (one) {
    one.addEventListener("click", function () {
      change(forLength(Number(one.dataset.length)));
      $("top").scrollIntoView();
      $("knob").focus({ preventScroll: true });
    });
  });
  $("more").addEventListener("click", function () { choice.inside = !choice.inside; choice.step = null; render(); });
  document.querySelector(".face").addEventListener("click", function (event) {
    const id = event.target.dataset && event.target.dataset.step;
    if (!id) return;
    choice.step = choice.step === id ? null : id;
    const view = render();
    put($("spoken"), choice.step ? stepWords(id, view.service) : "");
  });
  $("book").addEventListener("click", function () { if ($("book").getAttribute("aria-disabled") !== "true") openBooking(false); });

  /* ---------- the knob ---------- */

  const knob = $("knob");

  knob.addEventListener("pointerdown", function (event) {
    if (event.button || held) return;
    const view = see(choice), at = clock.at(event.clientX, event.clientY).minutes;
    // Where on the knob the finger landed is kept, so the hand does not jump to it.
    held = { pointer: event.pointerId, free: choice.minutes, offset: ((at - choice.minutes + 90) % 60) - 30, slot: view.slot, day: view.day, was: choice.minutes };
    knob.setPointerCapture(event.pointerId);
    knob.focus({ preventScroll: true });
    $("clock").classList.add("is-held");
    event.preventDefault();
  });

  knob.addEventListener("pointermove", function (event) {
    if (!held || event.pointerId !== held.pointer) return;
    const at = clock.at(event.clientX, event.clientY);
    if (!at.far) return;                                // over the pin an angle means nothing
    // The short way from where the hand was, so passing the 12 or the short hand does not throw it round.
    const step = ((at.minutes - held.offset - held.free) % 60 + 90) % 60 - 30;
    held.free = Math.max(8, Math.min(72, held.free + step));
    const minutes = Math.max(20, Math.min(60, held.free)), five = Math.round(minutes / 5) * 5;
    clock.hold(minutes);
    if (five === choice.minutes) return;
    const next = forLength(five);
    if (next.id !== choice.id) choice.step = null;
    Object.assign(choice, next);
    render();
    clock.hold(minutes);
  });

  function letGo(event) {
    if (!held || event.pointerId !== held.pointer) return;
    const moved = held.was !== choice.minutes;
    held = null;
    $("clock").classList.remove("is-held");
    const offered = facial(choice.id).options || [];
    choice.extras = choice.extras.filter(function (id) { return offered.includes(id); });
    if (moved) change({}, 180); else render(180);
  }
  knob.addEventListener("pointerup", letGo);
  knob.addEventListener("pointercancel", letGo);
  knob.addEventListener("lostpointercapture", letGo);

  knob.addEventListener("keydown", function (event) {
    const by = { ArrowRight: 5, ArrowUp: 5, PageUp: 15, ArrowLeft: -5, ArrowDown: -5, PageDown: -15, Home: -60, End: 60 }[event.key];
    if (!by) return;
    event.preventDefault();
    const minutes = Math.max(20, Math.min(60, choice.minutes + by));
    if (minutes !== choice.minutes) change(forLength(minutes));
  });

  /* ---------- the booking ---------- */

  let opener = null, backTo = 0;
  let paying = null;           // the payment step on the page
  let attempt = null;          // { idem, print }: the same order sent twice is one booking
  let freeing = null;          // a chair that is being given back

  function openBooking(withDays) {
    if (choice.booking) { choice.when = choice.when || withDays; render(); return; }
    opener = document.activeElement;
    backTo = window.scrollY;
    history.pushState({ booking: true }, "");
    choice.booking = true;
    choice.when = withDays;
    showPanel($("book").hidden ? null : $("book"));
    askWeeks(Object.assign({}, choice)).then(function () { if (choice.booking) render(); });
  }

  const TITLES = { choose: function () { return "Your booking"; }, pay: function () { return core.money(mine.payment.amountCents) + " holds the chair"; } };

  /* The panel, at the stage it is in. It grows out of `from`; `draw` puts the stage on the page and may give it a heading. */
  function showPanel(from, draw) {
    return Kit.swap(function () {
      $("offer").hidden = true;
      $("booking").hidden = false;
      ["choose", "pay", "done"].forEach(function (name) { $(name).hidden = name !== stage; });
      $("booking").classList.toggle("is-done", stage === "done");
      const title = draw && draw();
      put($("booking-title"), title || (TITLES[stage] || TITLES.choose)());
      render();
      // The first time the panel opens it may stay a little lower: what was pressed is still in view.
      const top = $("answer").getBoundingClientRect().top, box = $("booking").getBoundingClientRect(), panel = box.top;
      const clock = $("clock"), around = clock.parentElement, isBeside = getComputedStyle(clock).position === "sticky";
      if (stage === "done" && isBeside) window.scrollTo({ top: 0, behavior: "instant" });
      else if (stage !== "choose") {
        // Beside the panel the clock stays only as long as the section lasts. No further than that, or it is cut, unless the button needs it.
        const last = isBeside ? around.getBoundingClientRect().bottom - parseFloat(getComputedStyle(around).paddingBottom) - clock.offsetHeight - 8 : Infinity;
        if (panel < 0 || panel > window.innerHeight * .3 || last < 0) window.scrollBy({ top: Math.min(panel - 12, Math.max(last, box.bottom + 12 - window.innerHeight)), behavior: "instant" });
      }
      else if (top < 0 || panel > window.innerHeight * .45) window.scrollBy({ top: top - 12, behavior: "instant" });
      $("booking-title").focus({ preventScroll: true });
    }, from ? [["booking", from, $("booking")]] : []);
  }

  /* `stay`: something else on the page was pressed, so the screen and the keyboard stay where they are. */
  function closeBooking(stay) {
    if (!choice.booking) return;
    if (stage === "done") {
      known.clear();                                    // what was free before is not any more
      Object.assign(choice, { start: null, date: null, who: null, extras: [], step: null });
      mine = attempt = null;
    }
    if (stage === "pay") giveBack();
    stage = "choose";
    keepHere();
    choice.booking = false;
    choice.when = false;
    if (see(choice).state === "full") choice.date = choice.start = null;
    Kit.swap(function () {
      $("booking").hidden = true;
      $("offer").hidden = false;
      $("wrong").hidden = true;
      ["pay", "done"].forEach(function (name) { $(name).replaceChildren(); });
      render();
      if (stay === true) return;
      window.scrollTo({ top: backTo, behavior: "instant" });
      const there = opener && opener.isConnected && opener.offsetParent ? opener : $("book");
      there.focus({ preventScroll: true });
    }, [["booking", $("booking"), $("book")]]);
    if (!mine && see(choice).state === "loading") change({});
  }

  /* The phone's Back button closes a step at a time, and never the site. A step that was closed in another way is still in
     the browser's history: it is passed over. */
  window.addEventListener("popstate", function (event) {
    if (!event.state || !event.state.booking) return closeBooking();
    if (stage === "pay" && paying) {
      if (paying.busy()) return history.pushState({ booking: true, pay: true }, "");
      return backToChoosing();
    }
    if (stage === "done") closeBooking();
    history.back();
  });

  $("close").addEventListener("click", function () {
    if (stage === "choose" && history.state && history.state.booking) return history.back();
    if (paying && paying.busy()) return;
    closeBooking();
    history.replaceState(null, "");
  });
  $("change").addEventListener("click", function () { choice.when = !choice.when; render(); });

  /* The chair is free again for anyone, this visitor included. The answers about openings are from before it was held, so
     they are right again too. */
  function giveBack() {
    const old = mine;
    mine = attempt = null;
    if (paying) { paying.close(); paying = null; }
    if (old) freeing = core.manage.cancel(old.token).catch(function () {}).then(function () { freeing = null; });
  }

  function backToChoosing() {
    giveBack();
    stage = "choose";
    keepHere();
    return showPanel();
  }

  function renderBooking(view) {
    const service = view.service, slot = view.slot;
    const shownDate = choice.date || (slot ? core.time.parts(slot.start).date : core.time.today());

    put($("when-words"), slot ? capital(dayWord(slot.start)) + ", " + clockTime(slot.start) + " to " + clockTime(endOf(view)) : "Pick a time");
    const open = choice.when || !slot;
    $("change").setAttribute("aria-expanded", String(open));
    put($("change"), open ? "Keep it" : "Change");
    $("change").hidden = !slot;
    $("when").hidden = !open;
    if (open) { renderDays(shownDate); renderTimes(view, shownDate); }

    // A time that went, or that the facial they changed to does not fit: said here, next to the one in its place.
    put($("when-said"), slot && gone ? clockTime(gone) + " just went. This is the next opening." : slot && view.missed && !choice.who ? missedWords(view) : "");
    $("when-said").hidden = !$("when-said").textContent;
    renderPeople(view, shownDate);

    const extras = (service.options || []).map(function (id) { return core.shop.options.find(function (one) { return one.id === id; }); }).filter(Boolean);
    $("extras").hidden = !extras.length;
    fill($("extras-list"), extras, function () { return tickBox("checkbox", "extras"); }, function (label, one) {
      const input = label.firstElementChild;
      input.value = one.id;
      input.checked = choice.extras.includes(one.id);
      put(label.children[2], one.name);
      put(label.children[3], core.money(one.priceCents));
    });

    $("later").hidden = !service.againDays;
    renderSum(view);
  }

  function renderDays(shown) {
    const weeks = peek(weeksKey(choice)), today = core.time.today();
    const dates = Array.from({ length: AHEAD }, function (x, i) { return core.time.addDays(today, i); });
    fill($("days"), dates, function () {
      const button = make("button", "day");
      button.type = "button";
      button.append(make("small"), make("span"));
      button.addEventListener("click", function () { pickDay(button.dataset.date); });
      return button;
    }, function (button, date, i) {
      const noon = noonOf(date), p = core.time.parts(noon);
      const found = weeks && weeks.ok ? weeks.days.find(function (one) { return one.date === date; }) : null;
      const off = !!found && !found.open;
      button.dataset.date = date;
      button.classList.toggle("is-off", off);
      button.setAttribute("aria-pressed", String(date === shown));
      button.setAttribute("aria-label", (i < 2 ? ["Today, ", "Tomorrow, "][i] : "") + longDate(noon) + (off ? ", nothing free" : ""));
      put(button.children[0], i ? LONG_DAYS[p.dow].slice(0, 3) : "Today");
      put(button.children[1], String(p.d));
    });
  }

  /* The same time of day on the new day if it is free, else the first one after it. */
  async function pickDay(date) {
    const slot = see(choice).slot, minutes = slot ? core.time.parts(slot.start).minutes : null;
    const asked = turn += 1;
    await askDay(choice, date);
    if (asked !== turn) return;
    const day = peek(dayKey(choice, date)), wish = minutes === null ? 0 : core.time.toMs(date, minutes);
    const same = day.ok && (day.slots.find(function (one) { return one.start >= wish; }) || day.slots[day.slots.length - 1]);
    change({ date: date, start: same ? same.start : null, when: true });
  }

  /* A row for each hour, a column for each quarter. A time that is taken leaves its place empty. */
  function renderTimes(view, date) {
    const day = peek(dayKey(choice, date)), word = $("days-word"), box = $("times");
    const name = capital(dayWord(noonOf(date))), full = longDate(noonOf(date));
    const heading = name === "Today" || name === "Tomorrow" ? name + ", " + full : full;
    const slots = day && day.ok ? day.slots : [];
    if (!day) put(word, heading);
    else if (!day.ok) word.replaceChildren("We couldn’t check this day. ", linkButton("Try again", function () { tries += 1; refresh(); }));
    else if (slots.length) put(word, heading);
    else if (day.reason === "closed") put(word, heading + ". Closed.");
    else {
      word.replaceChildren(heading + ". " + (choice.who ? person(choice.who).name + " has nothing left. " : "Full. "));
      if (!choice.who && day.reason === "full") word.append(linkButton("Tell me if it opens up", function () { openWait(date); }));
    }
    const key = [date, choice.id, choice.who, slots.map(function (one) { return one.start; }).join()].join("|");
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.replaceChildren();
      const hours = slots.map(function (one) { return Math.floor(core.time.parts(one.start).minutes / 60); });
      for (let hour = hours[0]; hour <= hours[hours.length - 1]; hour += 1) {
        [0, 15, 30, 45].forEach(function (quarter) {
          const slot = slots.find(function (one) { return core.time.parts(one.start).minutes === hour * 60 + quarter; });
          if (!slot) return box.append(make("span"));
          const button = make("button", "time", clockTime(slot.start));
          button.type = "button";
          button.dataset.start = slot.start;
          button.addEventListener("click", function () {
            choice.when = false;
            pickTime(slot.start);
            $("change").focus({ preventScroll: true });
            const top = $("booking").getBoundingClientRect().top;
            if (top < 0) window.scrollBy({ top: top - 8, behavior: "instant" });
          });
          box.append(button);
        });
      }
    }
    box.querySelectorAll(".time").forEach(function (one) {
      one.setAttribute("aria-pressed", String(!!view.slot && Number(one.dataset.start) === view.slot.start));
    });
  }

  function renderPeople(view, date) {
    const dow = core.time.parts(noonOf(date)).dow;
    const people = [null].concat(core.shop.resources.filter(function (one) { return one.kind === "staff"; }));
    fill($("who-list"), people, function () { return tickBox("radio", "who"); }, function (label, one) {
      const input = label.firstElementChild, off = !!one && !works(one, dow);
      input.value = one ? one.id : "";
      input.checked = choice.who === (one ? one.id : null);
      input.disabled = off && !input.checked;
      put(label.children[2], one ? one.name + (off ? ", off " + (daysAway(noonOf(date)) ? LONG_DAYS[dow] + "s" : "today") : "") : "Whoever’s free");
    });
    put($("who-word"), view.missed && choice.who ? missedWords(view)
      : !choice.who && view.slot && person(view.slot.resourceId) ? "At " + clockTime(view.slot.start) + " that’s " + person(view.slot.resourceId).name + "." : "");
  }

  function renderSum(view) {
    const slot = view.slot, quote = priceOf(choice, slot);
    const ready = !!slot && quote.ok && !isOffline();
    $("sum").hidden = !ready;
    const commit = $("commit");
    if (!commit.classList.contains("is-busy")) {
      commit.setAttribute("aria-disabled", String(!ready));
      put($("commit-words"), isOffline() ? "Offline" : slot ? "Book it" : "Pick a time first");
      put($("commit-now"), ready ? core.money(quote.dueNowCents) + " now" : "");
    }
    if (!ready) return;
    const added = quote.lines[0].options.map(function (one) { return one.name.toLowerCase(); });
    const day = LONG_DAYS[core.time.parts(slot.start).dow] + (daysAway(slot.start) > 5 ? ", " + core.time.label(slot.start, "date").replace(/, \d{4}$/, "") + "," : "");
    put($("sum-what"), view.service.name + (added.length ? " with " + added.join(" and ") : "") + ", " + day + " at " + fullTime(slot.start)
      + " with " + person(slot.resourceId).name + ". Done at " + fullTime(endOf(view)) + ".");
    put($("sum-money"), core.money(quote.dueNowCents) + " now. " + core.money(quote.dueLaterCents) + " at the chair.");
    put($("sum-terms"), Hour.termsOf(quote, slot.start));
    $("sum-zone").hidden = !Hour.elsewhere(slot.start);
  }

  $("who").addEventListener("change", function (event) { change({ who: event.target.value || null }); });
  $("extras").addEventListener("change", function () {
    choice.extras = Array.from(document.querySelectorAll("#extras input:checked")).map(function (one) { return one.value; });
    render();
  });

  /* ---------- the fields ---------- */

  watchFields($("choose"));
  $("choose").addEventListener("submit", function (event) {
    if (event.target !== $("choose")) return;           // the waiting list has its own form, and may stand in here
    event.preventDefault();
    if (!Hour.isBusy($("commit")) && checkForm($("choose"))) startBooking(false);
  });

  /* ---------- someone this phone knows ---------- */

  let me = null;               // signed in: { client, cards, past, ... }

  /* Signed in, the core knows who it is: one line in place of three fields, and a card that is already on file. */
  function renderKnown() {
    const client = me && me.client, cards = (me && me.cards) || [];
    $("known").hidden = !client;
    if (client) put($("known-words"), "Booking as " + client.name + ", " + client.email + ".");
    document.querySelectorAll(".is-new").forEach(function (one) { one.hidden = !!client; });
    $("cards").hidden = !cards.length;
    fill($("cards-list"), cards.length ? cards.concat(null) : [], function () { return tickBox("radio", "card"); }, function (label, card, i) {
      const input = label.firstElementChild;
      input.value = card ? card.id : "";
      if (!$("cards-list").querySelector("input:checked")) input.checked = i === 0;
      put(label.children[2], card ? capital(card.brand || "card") + " ending " + card.last4 : "Another card");
    });
  }

  $("not-me").addEventListener("click", async function () { await core.account.out(); $("you-name").focus(); });

  function fillFrom(person) {
    ["name", "email", "phone"].forEach(function (name) { const input = $("you-" + name); input.value = input.value || (person || {})[name] || ""; });
  }

  /* ---------- tell me if it opens up ---------- */

  function openWait(date) {
    const form = $("wait");
    if (choice.booking) $("times").after(form); else $("notice").after(form);
    const idem = core.idem(), name = make("p", "field"), email = make("p", "field"), send = make("button", "main"), error = make("p", "wrong");
    const word = dayWord(noonOf(date)) === "today" ? "today" : dayWord(noonOf(date));
    [[name, "wait-name", "Your name", "text", "name"], [email, "wait-email", "Your email", "email", "email"]].forEach(function (one) {
      const label = make("label", "", one[2]), input = make("input");
      label.htmlFor = input.id = one[1];
      input.type = one[3];
      input.name = input.autocomplete = one[4];
      input.required = true;
      one[0].append(label, input);
    });
    send.type = "submit";
    send.append(make("span", "", "Email me if " + word + " opens up"));
    error.hidden = true;
    error.setAttribute("role", "alert");
    form.replaceChildren(name, email, error, send);
    form.hidden = false;
    if (!form.dataset.watched) { form.dataset.watched = "1"; watchFields(form); }
    form.onsubmit = async function (event) {
      event.preventDefault();
      if (!checkForm(form) || send.getAttribute("aria-disabled") === "true") return;
      send.setAttribute("aria-disabled", "true");
      const answer = rehearse ? { ok: true } : await core.wait.join({
        lines: [{ id: choice.id }], date: date, resourceId: choice.who || undefined, idem: idem,
        client: { name: $("wait-name").value.trim(), email: $("wait-email").value.trim() }
      });
      send.removeAttribute("aria-disabled");
      if (!answer.ok) return wrong(error, answer.error.message);
      const done = make("p", "wait-done", "You’re on the list. We’ll email you if " + word + " opens up.");
      done.tabIndex = -1;
      form.replaceChildren(done);
      const mail = answer.token && Hour.mailed(core.shop.links.manage + "#w=" + answer.token, "In the real one your place on the list comes by email too.");
      if (mail) form.append(mail);
      done.focus();
    };
    $("wait-name").focus();
  }

  /* ---------- the rest of the page ---------- */

  /* Names, prices and words from the shop, again whenever the owner changes one. */
  function paintFacts() {
    document.querySelectorAll("[data-service]").forEach(function (one) {
      const service = facial(one.dataset.service);
      one.hidden = !service || !!service.hidden;
      if (one.hidden) return;
      put(one.querySelector(".menu-name"), service.name);
      put(one.querySelector(".menu-price"), core.money(service.priceCents));
      put(one.querySelector(".menu-desc span"), service.desc);
    });
  }

  function paintToday() {
    const today = core.time.today(), dow = core.time.parts(core.time.now()).dow;
    document.querySelectorAll("#week tr").forEach(function (row) {
      const isToday = Number(row.dataset.day) === dow;
      row.classList.toggle("is-today", isToday);
      const head = row.querySelector("th");
      if (isToday) row.setAttribute("aria-current", "date"); else row.removeAttribute("aria-current");
      put(head, LONG_DAYS[Number(row.dataset.day)] + (isToday ? ", today" : ""));
    });
    // Days that are not like the others, while they are still to come.
    const short = Object.keys(core.shop.hoursOn || {}).filter(function (date) { return date >= today && core.shop.hoursOn[date].length; }).sort().map(function (date) {
      const range = core.shop.hoursOn[date][0];
      const hour = function (minutes) { return core.time.label(core.time.toMs(date, minutes), "time").replace(":00", ""); };
      return monthDay(date) + ": " + hour(range[0]) + " to " + hour(range[1]) + ".";
    });
    const shut = (core.shop.closed || []).filter(function (date) { return date >= today; }).sort().map(monthDay);
    if (shut.length) short.push("Closed " + shut.join(" and ") + ".");
    put($("holidays"), short.join(" "));
    $("holidays").hidden = !short.length;
  }

  function monthDay(date) { return Hour.monthDay(noonOf(date)); }

  /* From further down the page straight into the booking. */
  function bookWith(id, who, date) {
    choice.start = null;
    choice.who = who;
    choice.date = date;
    choice.extras = [];
    if (stage === "done") { closeBooking(true); history.replaceState(null, ""); choice.who = who; choice.date = date; }
    choose(id, !!who);                                  // with a person the length they chose stays, with a facial it is the facial's
    if (!choice.booking) return openBooking(false);
    $("answer").scrollIntoView();
    $("booking-title").focus({ preventScroll: true });
  }

  document.querySelectorAll("[data-book]").forEach(function (button) {
    button.addEventListener("click", function () { bookWith(button.dataset.book, null, null); });
  });

  /* ---------- the four chairs ---------- */

  /* On one weekday: the day on the clock, until they press another. */
  function renderRoom(dow) {
    if (renderRoom.dow === dow) return;
    renderRoom.dow = dow;
    document.querySelectorAll("#in-on input").forEach(function (one) { one.checked = Number(one.value) === dow; });
    document.querySelectorAll("#people li").forEach(function (li) {
      const one = person(li.dataset.person), here = !!one && works(one, dow);
      li.hidden = !one;
      if (!one) return;
      li.classList.toggle("is-out", !here);
      li.firstElementChild.setAttribute("aria-label", one.name + "'s chair, " + (here ? "made up" : "bare: off on " + LONG_DAYS[dow] + "s"));
    });
  }

  $("in-on").addEventListener("change", function (event) {
    roomDay = Number(event.target.value);
    renderRoom(roomDay);
    put($("spoken"), "In on " + LONG_DAYS[roomDay] + "s: " + core.shop.resources.filter(function (one) { return works(one, roomDay); }).map(function (one) { return one.name; }).join(", ") + ".");
  });

  /* With them, on the day the room shows if they are in then, or else on the first day they have an opening. */
  document.querySelectorAll("[data-with]").forEach(function (button) {
    button.addEventListener("click", function () {
      const one = person(button.dataset.with), today = core.time.today();
      let date = null;
      if (roomDay !== null && works(one, roomDay)) for (let i = 0; i < 7 && !date; i += 1) { const day = core.time.addDays(today, i); if (core.time.parts(noonOf(day)).dow === roomDay) date = day; }
      bookWith(choice.id, one.id, date);
    });
  });

  /* Signed in on this phone: their last visit is one press away. */
  async function paintReturning() {
    const line = $("again"), button = line.firstElementChild;
    const signedIn = core.account.signedIn();
    $("visits").hidden = !signedIn;
    line.hidden = true;
    if (!signedIn) { me = null; return renderKnown(); }
    const answer = await core.account.me();
    me = answer.ok ? answer : null;
    renderKnown();
    if (!me) return;
    const last = (me.past || []).find(function (one) { return one.status === "done" || one.status === "confirmed"; }) || (me.upcoming || [])[0];
    const again = last ? await core.account.again(last.id) : null;
    if (!again || !again.ok || !again.lines.length || !facial(again.lines[0].id)) return;
    const same = { id: again.lines[0].id, who: again.resourceId || null, date: null, start: null, extras: again.lines[0].options || [], minutes: facial(again.lines[0].id).minutes };
    await fetchFor(same);
    const view = see(same);
    if (!view.slot) return;
    put(button, "Same as last time: " + view.service.name + (again.resourceName ? " with " + again.resourceName : "") + ", " + clockTime(view.slot.start)
      + (daysAway(view.slot.start) ? " " + dayWord(view.slot.start) : "") + ".");
    line.hidden = false;
    button.onclick = function () { change(same); openBooking(false); };
  }

  /* ---------- keeping the time ---------- */

  function isOffline() { return navigator.onLine === false || rehearse === "offline"; }

  /* Ask again what is free. If the time on the clock went in the meantime, say so. */
  async function refresh() {
    if (held || mine) return;
    const before = see(choice).slot, asked = turn;
    known.forEach(function (one) { one.at = 0; });
    await Promise.all([fetchFor(Object.assign({}, choice)), choice.booking ? askWeeks(choice) : null]);
    if (asked !== turn || held || mine) return;
    const now = see(choice);
    if (before && now.day && !now.day.slots.some(function (slot) { return slot.start === before.start; })) {
      gone = before.start;
      choice.start = null;
    }
    render();
    paintToday();
  }

  function everyMinute() {
    const wait = 60000 - core.time.now() % 60000 + 50;
    setTimeout(function () { if (!document.hidden) refresh(); everyMinute(); }, wait);
  }

  document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  function online() { $("offline").hidden = !isOffline(); render(); if (!isOffline()) refresh(); }
  window.addEventListener("online", online);
  window.addEventListener("offline", online);

  /* ---------- booking it ---------- */

  function orderNow(slot) {
    const card = $("cards-list").querySelector("input:checked"), typed = function (name) { return $("you-" + name).value.trim(); };
    const order = { lines: [{ id: choice.id, options: choice.extras.slice() }], slot: { start: slot.start, resourceId: slot.resourceId }, agreed: true };
    if (typed("note")) order.note = typed("note");
    if (me) { if (card && card.value) order.cardId = card.value; return order; }
    order.client = { name: typed("name"), email: typed("email") };
    if (typed("phone")) order.client.phone = typed("phone");
    if ($("you-later").checked) order.marketingOk = true;
    return order;
  }

  /* Everything is chosen, and the terms stand above the button that was pressed. */
  async function startBooking(isSecond) {
    const slot = see(choice).slot, commit = $("commit");
    if (!slot) return;
    const order = orderNow(slot), print = JSON.stringify(order);
    if (!attempt || attempt.print !== print) attempt = { idem: core.idem(), print: print };
    $("wrong").hidden = true;
    showButton(commit, "busy", order.cardId ? "Confirming" : "Keeping " + clockTime(slot.start) + " for you");
    if (freeing) await freeing;
    const answer = await core.book.start(Object.assign({ idem: attempt.idem }, order)).catch(function () { return { ok: false, error: { code: "server" } }; });
    // The same press was heard twice with something changed in between. A fresh start settles it, once.
    if (!answer.ok && answer.error.code === "conflict" && !isSecond) { attempt = null; showButton(commit, "idle"); return startBooking(true); }
    if (!answer.ok) { showButton(commit, "idle"); render(); return refused(answer.error, slot); }
    if (!me) core.remember("me", $("you-keep").checked ? order.client : null, { personal: true });
    mine = { slot: order.slot, line: order.lines[0], token: answer.token, quote: answer.quote, payment: answer.payment, until: core.time.now() + core.shop.booking.holdMinutes * 60000 };
    if (!answer.payment) { showButton(commit, "done"); await booked(answer); return showButton(commit, "idle"); }
    showButton(commit, "idle");
    history.pushState({ booking: true, pay: true }, "");
    return toPay();
  }

  function toPay() {
    stage = "pay";
    keepHere();
    return showPanel(null, function () {
      paying = Hour.pay($("pay"), mine, { done: booked, lost: lost, back: function () { history.back(); } });
    });
  }

  /* It is theirs. `answer` holds the booking; a retry that found it done already has no token to give. */
  async function booked(answer) {
    const forms = (facial(answer.booking.lines[0].id).forms || []).map(function (id) { return { id: id, done: false }; });
    const known = forms.length && me && mine.token ? await core.manage.get(mine.token) : null;
    const made = { booking: answer.booking, token: mine.token, processing: answer.status === "processing", forms: known && known.ok ? known.forms : forms };
    if (paying) { paying.close(); paying = null; }
    attempt = null;
    if (me) paintReturning();                           // their card is on file from now on
    stage = "done";
    keepHere();
    history.replaceState({ booking: true, done: true }, "");
    return showPanel($("booking"), function () { return Hour.done($("done"), made); });
  }

  /* The payment can not be finished any more: ten minutes went by, or the card was refused too often. */
  function lost(error) {
    const slot = mine.slot;
    history.replaceState({ booking: true }, "");
    backToChoosing();
    return tellGone(slot, error);
  }

  const GONE = ["slot_taken", "too_soon", "too_far", "closed", "sold_out", "expired"];

  function refused(error, slot) {
    const box = $("wrong"), field = $("you-" + String(error.field || "").split(".").pop());
    if (GONE.includes(error.code)) { attempt = null; return tellGone(slot, error); }
    if (error.code === "bad_request" && field) { fieldError(field, error.message); return field.focus(); }
    if (error.code === "sign_in") { paintReturning(); wrong(box, "You were signed out because it has been a while. Type your name and email, and press Book it again."); }
    else if (error.code === "payment_failed" || error.code === "needs_action") {
      attempt = null;
      $("cards-list").lastElementChild.firstElementChild.checked = true;
      wrong(box, (error.code === "needs_action" ? "Your bank wants to hear from you first." : "That card was turned down.") + " No money moved. Press Book it again to pay on the next screen.");
    } else if (error.code === "server" || !error.message) wrong(box, "We couldn’t reach the shop. What you typed is still here. Press Book it again, and it’s still one booking.");
    else wrong(box, error.message, error.code === "rate_limited" ? [Hour.link("tel:" + core.shop.phone, "Call " + core.shop.phoneLabel, "link")] : null);
    $("commit").focus({ preventScroll: true });
    $("commit").scrollIntoView({ block: "nearest" });
  }

  /* The chair they wanted is not theirs. The clock goes to the next opening, and the others stand under the words. */
  async function tellGone(slot, error) {
    const time = clockTime(slot.start), ran = error.code === "expired";
    gone = null;
    if (freeing) await freeing;
    known.forEach(function (one) { one.at = 0; });
    Object.assign(choice, { start: slot.start, date: dateOf(slot.start) });
    await fetchFor(Object.assign({}, choice));
    const next = see(choice).slot, went = ran ? "We had to let " + time + " go." : error.code === "slot_taken" ? time + " just went." : error.message;
    if (next && next.start === slot.start && next.resourceId === slot.resourceId) {
      render();
      wrong($("wrong"), ran ? "The ten minutes ran out, so we let " + time + " go. It’s still free: book it again to keep it." : error.message);
    } else if (next) {
      Object.assign(choice, { start: next.start });
      const others = (see(choice).day.slots || []).filter(function (one) { return one.start > next.start; }).filter(function (one, i) { return i % 2 === 1; }).slice(0, 3);
      wrong($("wrong"), went + (next.start === slot.start ? " " + person(next.resourceId).name + " has the same time." : " The " + (next.start > slot.start ? "next" : "nearest") + " one is " + clockTime(next.start) + "."),
        others.map(function (one) { return linkButton(clockTime(one.start), function () { $("wrong").hidden = true; pickTime(one.start); }); }));
      render();
    } else {
      Object.assign(choice, { start: null, when: true });
      render();
      wrong($("wrong"), went + " That was the last one that day. Pick another day above.");
    }
    if (choice.who && next && next.start !== slot.start) put($("who-word"), "");
    $("commit").focus({ preventScroll: true });
    $("commit").scrollIntoView({ block: "nearest" });
  }

  /* ---------- a reload, and the way back from the bank ---------- */

  const HERE = "the-hour:chair";

  /* For this tab only, and never who it is for: the token, what is to be paid, and which chair. */
  function keepHere() {
    try {
      if (mine && mine.token && stage !== "choose") sessionStorage.setItem(HERE, JSON.stringify(Object.assign({ stage: stage }, mine)));
      else sessionStorage.removeItem(HERE);
    } catch (err) { /* a private window may refuse. Then a reload starts over */ }
  }

  function keptHere() {
    try { return JSON.parse(sessionStorage.getItem(HERE)); } catch (err) { return null; }
  }

  /* True when the page went back to a chair that was being paid for, or is booked. */
  async function takeUp() {
    const bank = await core.pay.resume(), old = keptHere(), was = history.state;
    const token = (bank && bank.kept && bank.kept.token) || (old && old.token);
    if (!bank && !(was && (was.pay || was.done))) return false;
    const now = token ? await core.manage.get(token) : null;
    const booking = (bank && bank.booking) || (now && now.ok && now.booking);
    if (!booking || !["pending", "confirmed"].includes(booking.status) || !facial(booking.lines[0].id)) return false;
    const line = booking.lines[0], slot = { start: booking.start, resourceId: booking.resourceId };
    const payment = (bank && bank.payment) || (old && old.payment);
    Object.assign(choice, { id: line.id, minutes: facial(line.id).minutes, extras: (line.options || []).map(function (one) { return one.id; }), start: slot.start, date: dateOf(slot.start), booking: true });
    mine = { slot: slot, line: { id: line.id, options: choice.extras.slice() }, token: token, quote: booking.quote, payment: payment, until: old ? old.until : core.time.now() + 60000 };
    if (booking.status === "confirmed" || (bank && bank.ok)) { await booked({ booking: booking, status: bank ? bank.status : null }); return true; }
    if (!payment) { mine = null; choice.booking = false; return false; }
    if (!was || !was.pay) history.pushState({ booking: true, pay: true }, "");
    await toPay();
    if (bank && bank.error) { const box = $("pay").querySelector(".wrong"); if (box) wrong(box, bank.error.message); }
    return true;
  }

  /* From the page behind the emailed links: the same again, or a time that opened up. */
  function startAgain() {
    const again = core.recall("again");
    if (!again || !again.id || !facial(again.id)) return;
    core.remember("again", null);
    change({ id: again.id, minutes: facial(again.id).minutes, extras: again.extras || [], who: again.who && person(again.who) ? again.who : null, start: again.start || null, date: again.start ? dateOf(again.start) : null });
    openBooking(false);
  }

  /* ---------- start ---------- */

  checkSteps();
  paintFacts();
  paintToday();
  $("offline").hidden = !isOffline();
  render(0);
  const remembered = core.recall("me");
  if (remembered) { fillFrom(remembered); $("you-keep").checked = true; }
  core.ready().then(async function () {
    paintFacts();
    const back = await takeUp();
    if (!back) {
      stage = "choose";
      keepHere();
      if (history.state && history.state.booking) history.replaceState(null, "");
      change({});
      startAgain();
    }
    paintReturning();
    everyMinute();
    if (rehearse === "gone") setTimeout(function () { taken = (see(choice).slot || {}).start; refresh(); }, 2500);
  }).catch(function (err) { wrong($("notice"), err.message); });
  core.on("catalog", function () { paintFacts(); render(); });
  core.on("booking", refresh);
  core.on("account", paintReturning);
})();
