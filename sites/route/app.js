/* How the page works.

   `choice` holds everything the visitor has picked. Every press changes it and calls render(), and render() draws from it.
   Answers about openings are kept by the question that was asked, so a late answer to an old question never shows.

   The day block (dates, size, service, arrivals) is drawn in two places: under an open weekday, and in the booking sheet.
   Paying: ticking the box on the last step asks the core for the booking (beginPay), which keeps the arrival for ten
   minutes and gives the payment step. The green button confirms it (confirmPay), and finish() draws what was booked.
   Leaving the step before that gives the arrival back (letPayGo). */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const Engine = window.CoreEngine, Kit = window.CoreKit;
  const site = window.SHOP.site, Bits = window.Bits(core);
  const $ = function (id) { return document.getElementById(id); };

  const { DAYS, make, button, digits, isEmail, group, dow, short, long, clock, minutesOf, span, arrival, doneBy, bill, input, tick, stop, mailed } = Bits;
  const { lineName, carWords, addressWords, payWords } = Bits;

  const AHEAD = 42;                       // days asked for at once
  const KEEP = 10 * 60 * 1000;            // how long a half-made booking is kept
  const FRESH = 60 * 1000;                // how long an answer about openings is good for
  const SAVED = "route:choice";
  const HELD = "route:held";              // the link to a booking whose payment is not finished, in this tab only
  const NEXT = "route:next";              // what the bookings page asked this one to open
  const NEAR = "near";

  const choice = {
    zip: "", day: 0, date: null, page: 0,                       // where and when. day: 1 to 6. page: which three dates
    service: "driveway-wash", size: "car", options: [],         // what
    slot: null,                                                 // { start, end, resourceId }
    line1: "", line2: "", city: "", note: "", parking: "",      // where the car is
    name: "", email: "", phone: "", car: "", color: "",         // who, and which car
    giftCode: "", agreed: false, plan: null,
    credit: false,                                              // a wash the monthly plan pays for
    carId: null, cardId: null, remember: false                  // a saved car, a saved card, and "remember me on this phone"
  };
  /* What is open on the page. Nothing in here is part of the booking. */
  const view = {
    row: 0,                      // the open weekday
    changing: null,              // "page" or "sheet": where the list of services is open
    full: null,                  // a full date that was tapped
    wait: null,                  // { date, name, email, error, state }
    lost: null,                  // why the chosen arrival was let go
    step: null, mode: "visit", wrong: {}, giftSays: null, taken: null,
    asked: null,                 // { key, quote }: the core's own total, when a gift card or a plan pays a part
    paying: null,                // the payment step that is open: { state: "starting", "ready" or "confirming", started }
    done: null,                  // what was just booked or bought
    me: null                     // the signed-in customer
  };
  let opener = null, coast = null;

  /* In the demo every small state can be looked at: ?show=full, none, closed, slow, error, offline, usual or taken. */
  const rehearse = core.mode === "demo" ? new URLSearchParams(location.search).get("show") : null;

  /* ---------- small helpers ---------- */

  function an(name) { return /^Regulars/.test(name) ? "a wash" : (/^[AEIOU]/i.test(name) ? "an " : "a ") + name; }
  function hoursOn(date) { return Engine.hoursOn(core.shop, date); }

  /* ---------- the shop ---------- */

  function service(id) { return core.shop.services.find(function (one) { return one.id === (id || choice.service); }); }
  function isPlanWash(one) { return core.shop.plans.some(function (plan) { return plan.serviceId === one.id; }); }
  function listed() { return core.shop.services.filter(function (one) { return !one.hidden && !isPlanWash(one); }); }
  function sizes() { return core.shop.variants.find(function (one) { return one.id === "size"; }).choices; }
  function sizeName(id) { return sizes().find(function (one) { return one.id === (id || choice.size); }).name; }
  function option(id) { return core.shop.options.find(function (one) { return one.id === id; }); }
  function zoneOf(zip) { const z = core.shop.zones.find(function (one) { return (one.zips || []).includes(zip); }); return z ? z.id : null; }
  function dayOfZone(zone) { const w = site.week.find(function (one) { return one.zone === zone; }); return w ? w.day : zone ? 6 : 0; }
  function weekday(day) { return site.week.find(function (one) { return one.day === day; }); }
  /* The area a question about openings is asked for. On a Saturday the van goes anywhere, so any area gives the same answer. */
  function zoneFor(day) {
    const mine = zoneOf(choice.zip);
    return day === 6 ? mine || site.week[0].zone : weekday(day) ? weekday(day).zone : mine;
  }
  /* The wash of a plan has its size in its name, so it takes neither a size nor add-ons. */
  function lines(id, options) {
    const what = id || choice.service;
    return choice.credit ? [{ id: what, qty: 1 }] : [{ id: what, qty: 1, variants: { size: choice.size }, options: (options || choice.options).slice() }];
  }
  function price(of) { return core.local.quote({ kind: "booking", lines: of, zone: site.week[0].zone }); }
  function allowed(id) { return choice.options.filter(function (one) { return (service(id).options || []).includes(one); }); }
  function theDay(day) { return day === 6 ? "Saturday" : DAYS[day]; }

  /* ---------- openings ---------- */

  const known = new Map(), asking = new Map();
  let online = navigator.onLine !== false && rehearse !== "offline";

  function ask(key, question, stand) {
    const have = known.get(key);
    if (have && Date.now() - have.at < FRESH) return Promise.resolve(have.answer);
    if (asking.has(key)) return asking.get(key);
    const going = Promise.resolve(stand || question()).catch(function () { return { ok: false, error: { code: "server" } }; }).then(function (answer) {
      known.set(key, { at: Date.now(), answer: answer });
      asking.delete(key);
      return answer;
    });
    asking.set(key, going);
    return going;
  }
  function have(key) { const one = known.get(key); return one ? one.answer : null; }

  function weekKey(zone) { return "week|" + zone; }
  function askWeek(zone) {
    return ask(weekKey(zone), function () {
      return core.days({ lines: [{ id: site.probe.id, qty: 1, variants: { size: site.probe.size } }], zone: zone, from: core.time.today(), count: AHEAD });
    }).then(function (answer) {
      if (rehearse === "full" && answer.ok) answer.days.forEach(function (one) { if (dow(one.date) !== 6) one.open = false; });
      return answer;
    });
  }

  function dayKey(date, of) { return [date, zoneFor(choice.day), JSON.stringify(of)].join("|"); }
  function probe() { return [{ id: site.probe.id, qty: 1, variants: { size: site.probe.size }, options: [] }]; }
  function askDay(date) {
    const one = function (of) {
      const stand = rehearse === "slow" ? new Promise(function () {}) : rehearse === "error" ? { ok: false, error: { code: "server", message: "" } }
        : rehearse === "none" ? { ok: true, slots: [], reason: "full" } : null;
      return ask(dayKey(date, of), function () { return core.slots({ lines: of, date: date, zone: zoneFor(choice.day), all: true }); }, stand);
    };
    return Promise.all([one(lines()), one(probe())]);
  }

  /* The dates of one weekday, from the first the shop can still take. Each is open, full, or not a working day. */
  function datesOf(day) {
    const answer = have(weekKey(zoneFor(day)));
    if (!answer || !answer.ok) return null;
    const soon = core.time.now() + core.shop.booking.leadMinutes * 60000;
    const least = service(site.probe.id).minutes;
    return answer.days.filter(function (one) { return dow(one.date) === day; }).map(function (one) {
      const hours = hoursOn(one.date), closed = !hours.length || (rehearse === "closed" && one.date === firstOf(answer, day));
      const last = closed ? 0 : core.time.toMs(one.date, hours[hours.length - 1][1] - least);
      return { date: one.date, state: closed ? "off" : one.open ? "open" : "full", gone: !closed && last < soon || one.date === core.time.today() };
    }).filter(function (one) { return !one.gone; });
  }
  function firstOf(answer, day) { const f = answer.days.find(function (one) { return dow(one.date) === day && one.date !== core.time.today(); }); return f && f.date; }
  function nextOpen(day, after) {
    const list = datesOf(day);
    return list ? list.find(function (one) { return one.state === "open" && (!after || one.date > after); }) || null : undefined;
  }

  /* The next date with room for the whole job, not only for the shortest one. undefined while it is being asked. */
  function jobKey() { return ["job", zoneFor(choice.day), JSON.stringify(lines())].join("|"); }
  function askJob() {
    const of = lines(), zone = zoneFor(choice.day);
    return ask(jobKey(), function () { return core.days({ lines: of, zone: zone, from: core.time.today(), count: AHEAD }); });
  }
  function nextFor(date) {
    const day = choice.day, answer = have(jobKey());
    if (!answer) { askJob().then(render); return undefined; }
    return answer.ok ? answer.days.find(function (one) { return one.open && one.date !== date && dow(one.date) === day; }) || null : null;
  }

  /* Every half hour of the day that can not be had falls under one of four reasons. Neighbours with the same reason make one sentence. */
  function reasons(date, mine, shortest, minutes) {
    const hours = hoursOn(date), name = service().name, step = core.shop.booking.slotMinutes, lead = core.time.now() + core.shop.booking.leadMinutes * 60000;
    if (!hours.length) return [];
    const from = hours[0][0], to = hours[hours.length - 1][1], runs = [];
    const free = function (answer, t) { return answer.slots.some(function (s) { return s.left !== 0 && minutesOf(s.start) === t; }); };
    const last = to - minutes - (to - minutes - from) % step;
    if (to - minutes < from) return ["That is " + span(minutes) + " of work, longer than our " + theDay(dow(date)) + ". Take something off, or pick another day."];
    for (let t = from; t <= last; t += step) {
      const why = free(mine, t) ? "" : core.time.toMs(date, t) < lead ? "soon" : free(shortest, t) ? "tight" : "taken";
      const run = runs[runs.length - 1];
      if (run && run.why === why) run.to = t + step; else runs.push({ why: why, from: t, to: t + step });
    }
    const all = function (why) { return runs.filter(function (one) { return one.why === why; }); };
    const words = function (run) {
      return run.from === from ? "before " + clock(run.to) : run.to > last ? clock(run.from) + " and later" : clock(run.from) + " to " + clock(run.to);
    };
    const capital = function (text) { return text.charAt(0).toUpperCase() + text.slice(1); };
    const out = [];
    const soon = all("soon"), tight = all("tight"), taken = all("taken");
    if (soon.length) out.push("Too soon to book anything before " + clock(soon[soon.length - 1].to) + ".");
    // When the last hours are taken anyway, how late one could start is no use to anyone.
    if (!taken.length || taken[taken.length - 1].to <= last) out.push("After " + clock(last) + " is too late to start " + an(name) + ".");
    if (tight.length && taken.length) out.push("The rest is taken, or the gap is too short for " + an(name) + ".");
    else if (tight.length) out.push(tight[0].from === from ? "The gaps before " + clock(tight[0].to) + " are too short for " + an(name) + "." : "The gap at " + clock(tight[0].from) + " is too short for " + an(name) + ".");
    else if (taken.length) out.push(capital(words(taken[0])) + " is taken" + (taken.length > 1 ? ", and so is " + taken.slice(1).map(words).join(" and ") : "") + ".");
    return out.slice(0, 2);
  }

  /* ---------- changing the choice ---------- */

  function pickDay(day) {
    if (choice.day === day) return;
    choice.day = day;
    choice.page = 0;
    letGo();
    choice.date = null;
    view.full = view.wait = null;
  }
  function letGo() { choice.slot = null; view.lost = null; }
  function pickDate(date, state) {
    view.wait = null;
    view.full = state === "open" ? null : date;
    if (state !== "open") return;
    if (choice.date !== date) letGo();
    choice.date = date;
  }
  function pickJob(change) {
    if (change.service) choice.credit = false;
    Object.assign(choice, change);
    choice.options = allowed();
    view.taken = view.giftSays = null;
  }

  /* After a change of size, service or date: is the arrival that was picked still there? */
  function checkSlot() {
    if (!choice.slot || !choice.date) return;
    // Past the arrivals the sheet keeps what was picked: from there on it is the core that says whether it is still free.
    if ($("sheet").open && view.step !== "day") return;
    const mine = have(dayKey(choice.date, lines()));
    if (!mine || !mine.ok) return;
    const still = mine.slots.find(function (one) { return one.start === choice.slot.start && one.left !== 0; });
    if (still) { choice.slot = { start: still.start, end: still.end, resourceId: still.resourceId }; return; }
    const was = minutesOf(choice.slot.start), free = mine.slots.filter(function (one) { return one.left !== 0; });
    const near = free.sort(function (a, b) { return Math.abs(a.start - choice.slot.start) - Math.abs(b.start - choice.slot.start); })[0];
    const quote = price(lines()), hours = hoursOn(choice.date), end = hours.length ? hours[hours.length - 1][1] : 0;
    const why = quote.ok && was + quote.minutes > end ? " is too late to start " + (choice.credit ? "a wash" : an(service().name)) : " has no room for " + an(service().name);
    choice.slot = null;
    view.lost = clock(was) + why + ". " + (near ? clock(minutesOf(near.start)) + " is open, or pick another day." : "Pick another day.");
  }

  /* ---------- the ZIP ---------- */

  /* What a ZIP means, in words: { kind, says, day, city }. */
  function look(zip) {
    if (zip.length !== 5) return { kind: "short", says: "A ZIP is five digits." };
    const zone = zoneOf(zip), city = site.cityOf[zip] || "";
    if (!zone) return { kind: "off", says: "That's off our route. We stay between El Segundo and San Pedro." };
    if (zone === NEAR) return { kind: "near", says: zip + " is " + city + ". We come on Saturdays, same price.", day: 6, city: city };
    const day = dayOfZone(zone);
    return { kind: "on", says: zip + " is " + city + ". That's\u00a0a\u00a0" + DAYS[day] + ".", day: day, city: city };
  }

  function typeZip(event, then) {
    const zip = digits(event.target.value);
    if (event.target.value !== zip) event.target.value = zip;
    const before = choice.zip;
    if (zip.length === 5) { if (zip !== before) then(zip); } else if (before) { setZip(""); render(); }
  }
  function setZip(zip) {
    const was = look(choice.zip).city || "", now = look(zip).city || "";
    if (!choice.city || choice.city === was) choice.city = now;
    choice.zip = zip;
  }

  function checkTop() {
    const field = $("zip-top"), zip = digits(field.value), found = look(zip);
    view.zipWrong = found.kind === "short";
    if (found.kind === "short") { render(); field.focus(); return; }
    setZip(zip);
    if (found.kind === "on") {
      if (window.matchMedia("(pointer: coarse)").matches) field.blur();       // the keyboard would cover the answer
      openRow(found.day);
      reveal(found.day);
    } else { if (view.row) openRow(0); render(); }
  }

  /* ---------- drawing the page ---------- */

  /* A place is only drawn again when what it shows has changed. The keyboard keeps its spot by the name of the control. */
  const drawn = new WeakMap();
  function put(box, facts, build) {
    const now = JSON.stringify(facts);
    if (drawn.get(box) === now) return false;
    const at = document.activeElement, key = at && box.contains(at) ? at.dataset.key || at.id : null;
    drawn.set(box, now);
    box.replaceChildren.apply(box, build().filter(Boolean));
    if (key) {
      const same = box.querySelector("[data-key=\"" + key + "\"]") || $(key);
      if (same && box.contains(same)) same.focus({ preventScroll: true });
    }
    return true;
  }

  function render() {
    checkSlot();
    drawZip();
    drawWeek();
    drawUsual();
    drawPlans();
    if ($("sheet").open) drawSheet();
    save();
  }

  function drawZip() {
    const field = $("zip-top"), found = choice.zip ? look(choice.zip) : null;
    if (choice.zip && document.activeElement !== field) field.value = choice.zip;
    if (found) view.zipWrong = false;
    if (view.zipWrong) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
    put($("zip-says"), [choice.zip, view.zipWrong], function () { return zipWords(view.zipWrong ? look("") : found, "top"); });
  }
  function zipWords(found, where) {
    if (!found) return [];
    const out = [make(found.kind === "short" ? "p.is-wrong" : "p", found.says)];
    if (found.kind === "near" && where === "top") out.push(button("link", "See Saturdays", where + "-sat", function () { openRow(6); reveal(6); }));
    if (found.kind === "off") {
      const more = make("p", "Just over the line? Text us the street and we'll tell you. ");
      more.append(make("a.in", "Text", { href: "sms:" + core.shop.phone }));
      out.push(more);
    }
    return out;
  }

  function drawWeek() {
    document.querySelectorAll(".stop").forEach(function (li) {
      const day = Number(li.dataset.day), row = li.querySelector(".row"), isOpen = view.row === day, next = nextOpen(day);
      row.setAttribute("aria-expanded", String(isOpen));
      li.classList.toggle("is-yours", isOpen);
      put(row.querySelector(".next"), [next && next.date, next === null, isOpen], function () {
        return [next ? make("span", short(next.date), { "aria-hidden": "true" }) : null, next ? make("span.vh", "next open date, " + long(next.date)) : null,
          next === null ? make("span", "Full") : null, make("i", isOpen ? "\u2212" : "+", { "aria-hidden": "true" })];
      });
      let block = li.querySelector(".open");
      if (isOpen && !block) { block = make("div.open", "", { id: "open-" + day }); row.setAttribute("aria-controls", block.id); li.append(block); }
      if (!isOpen && block) { block.remove(); row.removeAttribute("aria-controls"); }
      if (isOpen) drawOpen(block, "page");
    });
  }

  /* The day block. Its dates stand in the same spot before and after one is picked. */
  function drawOpen(block, where) {
    if (!block.firstChild) block.append(make("div.dates"), make("div"));
    const dates = block.firstChild, rest = block.lastChild, list = datesOf(choice.day);
    put(dates, [list, choice.day, choice.date, choice.page, view.full, view.wait], function () { return datesParts(list, where); });
    const isDay = !!choice.date;
    rest.className = isDay ? "today-block" : "near";
    if (isDay) {
      const of = lines(), mine = have(dayKey(choice.date, of)), shortest = have(dayKey(choice.date, probe()));
      if (!mine || !shortest) askDay(choice.date).then(render);
      put(rest, [choice.date, choice.day, of, mine, shortest, choice.slot, view.lost, view.changing === where, core.shop.services.map(function (s) { return [s.priceCents, s.minutes]; }), online, mine && mine.ok && !mine.slots.some(function (one) { return one.left !== 0; }) ? nextFor(choice.date) : 0],
        function () { return dayParts(mine, shortest, where); });
    } else {
      // With all three dates full the way to Saturday stands under them already.
      const three = (list || []).slice(choice.page * 3, choice.page * 3 + 3), told = choice.day !== 6 && !view.full && three.length > 0 && !three.some(function (one) { return one.state === "open"; });
      put(rest, ["near", choice.day, told], function () { return told ? [] : nearParts(where); });
    }
  }

  function datesParts(list, where) {
    const plural = theDay(choice.day) + "s";
    if (!list) {
      const failed = have(weekKey(zoneFor(choice.day)));
      return [make("p.waiting", failed ? "The dates didn't load. Try again in a minute, or text us." : "Checking " + theDay(choice.day), { role: "status" })];
    }
    const three = list.slice(choice.page * 3, choice.page * 3 + 3);
    const picks = three.map(function (one) {
      const chosen = one.date === choice.date;
      const says = chosen ? "Picked" : one.state === "open" ? "Open" : one.state === "full" ? "Full" : "No route";
      const act = function () {
        const fresh = !choice.date;
        pickDate(one.date, one.state);
        if (fresh && where === "page" && window.matchMedia("(min-width: 46rem)").matches) view.changing = "page";     // there is room for the whole list beside the arrivals
        render();
        if (where === "page" && one.state === "open") { coast.show(view.row, "day"); if (fresh) reveal(view.row); }
      };
      const pick = button("date" + (one.state === "full" ? ".is-full" : one.state === "off" ? ".is-off" : ""), "", where + "-" + one.date, act, { "aria-checked": String(chosen), "aria-label": long(one.date) + ", " + (chosen ? "picked" : says.toLowerCase()) });
      pick.append(make("b", short(one.date)), make("span", says));
      return pick;
    });
    const out = [group("div.dates__row", "Next " + plural, picks)];
    const turn = make("div.turn");
    const go = function (step) { return function () { choice.page += step; view.full = view.wait = null; render(); }; };
    if (choice.page > 0) turn.append(button("link", "Earlier dates", where + "-turn", go(-1)));
    if (list.length > (choice.page + 1) * 3) turn.append(button("link", "Later dates", where + (choice.page ? "-later" : "-turn"), go(1)));
    out.push(turn);
    const seen = three.find(function (one) { return one.date === view.full; });
    if (seen) out.push(fullWords(seen, where));
    else if (three.length && !three.some(function (one) { return one.state === "open"; })) {
      const box = make("div.dates__say"), sat = choice.day !== 6 && nextOpen(6);
      box.append(make("p.note", "No openings on " + plural + " for " + (three.length === 3 ? "three weeks" : "these weeks") + "." + (sat ? " Saturdays are open." : "")));
      if (sat) box.append(saturdays(where));
      out.push(box);
    }
    return out;
  }

  function fullWords(seen, where) {
    const box = make("div.dates__say", "", { role: "status" }), next = nextOpen(choice.day, seen.date);
    if (seen.state === "off") { box.append(make("p.note", "No route on " + short(seen.date) + ".")); return box; }
    const words = make("p.note", next ? "Full. " : "Full, and so is every " + theDay(choice.day) + " after it that we can book yet.");
    if (next) words.append("Next open " + theDay(choice.day) + ": ", button("in", short(next.date), where + "-next", function () {
      const list = datesOf(choice.day);
      choice.page = Math.floor(list.findIndex(function (one) { return one.date === next.date; }) / 3);
      pickDate(next.date, "open");
      render();
      if (where === "page") coast.show(view.row, "day");
    }), ".");
    box.append(words);
    const wait = view.wait;
    if (!wait) box.append(button("link", "Tell me if " + short(seen.date) + " opens up", where + "-wait", function () {
      view.wait = { date: seen.date, name: choice.name, email: choice.email, state: "asking", error: "", idem: core.idem() };
      render();
      const first = document.querySelector("[data-key=\"" + where + "-wait-name\"]");
      if (first) first.focus();
    }));
    else if (wait.state === "done") {
      box.append(make("p.note", "You're on the list for " + short(wait.date) + ". We email the first person waiting."));
      if (wait.token) box.append(mailed("In the real one this comes by email.", [["Open it here", "account.html#w=" + wait.token]]) || "");
    }
    else box.append(waitForm(wait, where));
    return box;
  }

  function waitForm(wait, where) {
    const form = make("form.fields", "", { noValidate: true });
    [["name", "Name", "name", "text"], ["email", "Email", "email", "email"]].forEach(function (one) {
      const id = where + "-wait-" + one[0];
      const input = make("input", "", { id: id, "data-key": id, type: one[3], autocomplete: one[2], value: wait[one[0]] });
      input.value = wait[one[0]];
      input.addEventListener("input", function () { wait[one[0]] = choice[one[0]] = input.value; });
      form.append(make("div.field", "", {}, make("label", one[1], { for: id }), input));
    });
    if (wait.error) form.prepend(make("p.is-wrong", wait.error, { role: "alert" }));
    form.append(make("button.plain", "Tell me if it opens", { type: "submit", "data-key": where + "-wait-go" }));
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!wait.name.trim() || !wait.email.trim()) wait.error = "We need a name and an email for the visit.";
      else if (!isEmail(wait.email)) wait.error = "That email doesn't look right.";
      else {
        const zone = core.shop.zones.find(function (one) { return one.id === zoneFor(choice.day); });
        const answer = rehearse === "full" ? { ok: true } : await core.wait.join({
          lines: lines(), date: wait.date, postal: choice.zip && zoneOf(choice.zip) === zone.id ? choice.zip : zone.zips[0],
          client: { name: wait.name.trim(), email: wait.email.trim() }, idem: wait.idem
        });
        if (view.wait !== wait) return;
        wait.state = answer.ok ? "done" : "asking";
        wait.token = answer.token;
        wait.error = answer.ok ? "" : answer.error.message;
      }
      render();
    });
    return form;
  }

  function saturdays(where) {
    return button("link", "See Saturdays", where + "-sat", function () { seeDay(6, where); });
  }
  function seeDay(day, where) {
    if (where === "page") { openRow(day); reveal(day); } else { pickDay(day); view.step = "day"; render(); }
  }

  function nearParts(where) {
    if (choice.day === 6) {
      const near = core.shop.zones.find(function (one) { return one.id === NEAR; });
      return [make("p.note", "Every town on the route" + (near ? ", and " + near.name.replace(/, ([^,]*)$/, " and $1") : "") + ". Same price.")];
    }
    return [make("p.note", "Can't do " + theDay(choice.day) + "s? Saturday mornings we go anywhere on the route."), saturdays(where)];
  }

  function dayParts(mine, shortest, where) {
    const quote = price(lines()), changing = view.changing === where;
    const redo = function (change) { return function () { pickJob(change); render(); }; };
    const setup = make("div.setup");
    if (choice.credit) return [planSetup(setup, quote)].concat(arrivals(mine, shortest, where, quote));
    const size = group("div.sizes", "Your car", sizes().map(function (one) {
      return button("size", one.name, where + "-size-" + one.id, redo({ size: one.id }), { "aria-checked": String(one.id === choice.size), "aria-label": one.name + ": " + one.desc });
    }));
    const sizeNow = sizes().find(function (one) { return one.id === choice.size; });
    const job = button("job", "", where + "-job", function () { view.changing = changing ? null : where; render(); }, { "aria-expanded": String(changing) });
    job.append(make("span", "", {}, make("b", jobName()), " " + core.money(quote.totalCents) + ", " + span(quote.minutes)), make("span.change", changing ? "Done" : "Change"));
    setup.append(make("div", "", {}, size, make("p.size-desc", sentence(sizeNow.desc))), make("div", "", {}, job, changing ? jobList(where, redo) : null));
    return [setup].concat(arrivals(mine, shortest, where, quote));
  }
  function planSetup(box, quote) {
    box.append(make("p.job", "", {}, make("span", "", {}, make("b", service().name + ","), " " + span(quote.minutes) + ". Your plan pays for it.")),
      button("link", "Book something else", "plan-off", function () { pickJob({ service: site.probe.id }); render(); }));
    return box;
  }

  function arrivals(mine, shortest, where, quote) {
    const times = make("div.times"), why = make("div.reasons", "", { "aria-live": "polite" });
    const bare = function (words) { times.classList.add("is-bare"); times.append(words); };
    if (!online) bare(make("p.why", "You're offline. The route and the prices still work. Booking needs a connection."));
    else if (!mine || !shortest) bare(make("p.waiting", "Checking " + theDay(choice.day), { role: "status" }));
    else if (!mine.ok || !shortest.ok) {
      bare(make("p.why", "The times didn't load. Try again, or text us at " + core.shop.phoneLabel + "."));
      times.append(button("link", "Try again", where + "-again", function () { known.delete(dayKey(choice.date, lines())); known.delete(dayKey(choice.date, probe())); render(); }));
    } else {
      const free = mine.slots.filter(function (one) { return one.left !== 0; });
      if (free.length) {
        if (view.lost) times.append(make("p.lost", view.lost, { role: "status" }));
        const picks = free.map(function (slot) {
          const chosen = choice.slot && choice.slot.start === slot.start;
          const pick = button("time", "", where + "-" + slot.start, function (event) { pickTime(slot, event.currentTarget, where); }, { "aria-checked": String(!!chosen) });
          pick.append(make("b", arrival(slot)), make("span", "done by " + doneBy(slot, quote.minutes)));
          if (chosen) pick.append(make("span.vh", "picked"));
          return pick;
        });
        const list = group("ul", "Arrivals on " + long(choice.date), picks);
        picks.forEach(function (one, i) {
          list.append(make("li", "", { role: "none" }, one));
          if (where !== "page") return;
          const visit = function () { coast.visit(i); };                         // the van drives to the time under the pointer
          one.addEventListener("pointerenter", visit); one.addEventListener("focus", visit);
        });
        if (where === "page") list.addEventListener("pointerleave", function () { if (!$("sheet").open) coast.visit(); });
        times.append(list);
        reasons(choice.date, mine, shortest, quote.minutes).forEach(function (words) { why.append(make("p.why", words)); });
      } else {
        const next = nextFor(choice.date), said = quote.minutes > dayLength(choice.date) ? reasons(choice.date, mine, shortest, quote.minutes) : [];
        bare(make("p.why", said[0] || "Nothing that long is open on " + short(choice.date) + ". Try another date" + (choice.day === 6 ? "." : ", or a Saturday.")));
        if (next) times.append(button("plain", theDay(choice.day) + " " + short(next.date), where + "-next", function () {
          choice.page = Math.floor(datesOf(choice.day).findIndex(function (one) { return one.date === next.date; }) / 3);
          pickDate(next.date, "open");
          render();
        }));
        if (choice.day !== 6) times.append(make("br"), saturdays(where));
      }
    }
    return [times, why];
  }
  function dayLength(date) { const h = hoursOn(date); return h.length ? h[h.length - 1][1] - h[0][0] : 0; }
  function sentence(text) { return text.charAt(0).toUpperCase() + text.slice(1) + "."; }

  /* "Inside & Out with pet hair and one child seat," in the order they were added. */
  function jobName() {
    const extra = choice.options.map(function (id) { const n = option(id).name; return n.charAt(0).toLowerCase() + n.slice(1); });
    return service().name + (extra.length ? ", " + extra.join(", ") : "") + ",";
  }

  function jobList(where, redo) {
    const box = make("div.pick");
    const picks = listed().map(function (one) {
      const quote = price(lines(one.id, allowed(one.id)));
      const pick = button("pick__one", "", where + "-job-" + one.id, redo({ service: one.id }), { "aria-checked": String(one.id === choice.service) });
      pick.append(make("b", one.name), make("span.cost", core.money(quote.totalCents) + " ", {}, make("span", span(quote.minutes))), make("small", one.desc));
      return pick;
    });
    const jobs = group("div", "Service", picks);
    box.append(jobs, make("h4", "Add-ons"));
    const offered = service().options || [];
    offered.filter(function (id) { return id.indexOf("seat-") !== 0; }).forEach(function (id) {
      const one = option(id), on = choice.options.includes(id);
      const tick = button("extra", "", where + "-add-" + id, function () {
        pickJob({ options: on ? choice.options.filter(function (o) { return o !== id; }) : choice.options.concat(id) });
        render();
      }, { role: "checkbox", "aria-checked": String(on) });
      tick.append(make("span", one.name), make("span.cost", core.money(one.priceCents) + " ", {}, make("span", "+" + span(one.minutes))));
      box.append(tick);
    });
    const seats = offered.filter(function (id) { return id.indexOf("seat-") === 0; });
    if (seats.length) {
      const at = seats.findIndex(function (id) { return choice.options.includes(id); });
      const set = function (n) { return function () { pickJob({ options: choice.options.filter(function (o) { return o.indexOf("seat-") !== 0; }).concat(n < 0 ? [] : seats[n]) }); render(); }; };
      const count = make("span.count");
      count.append(button("", "\u2212", where + "-seat-less", set(at - 1), { disabled: at < 0, "aria-label": "One child seat fewer" }),
        make("output", String(at + 1)),
        button("", "+", where + "-seat-more", set(at + 1), { disabled: at === seats.length - 1, "aria-label": "One child seat more" }));
      box.append(make("div.seats", "", {}, make("span", "Child seats, " + core.money(option(seats[0]).priceCents) + " and " + span(option(seats[0]).minutes) + " each"), count));
    }
    return box;
  }

  /* ---------- opening a row ---------- */

  function openRow(day) {
    const row = document.querySelector(".stop[data-day=\"" + (day || view.row) + "\"] .row");
    const before = row ? row.getBoundingClientRect().top : 0;
    view.row = day;
    view.changing = null;
    if (day) pickDay(day);
    render();
    // The row that was pressed stays under the finger, whatever closed above it.
    const shift = row ? row.getBoundingClientRect().top - before : 0;
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
    coast.show(day, choice.date ? "day" : "near");
    if (day) askAhead();
  }
  function askAhead() {
    (datesOf(choice.day) || []).slice(0, 3).forEach(function (one) { if (one.state === "open" && online) askDay(one.date); });
  }

  /* Brings an opened row up only as far as it takes to see what opened. */
  function reveal(day) {
    const li = document.querySelector(".stop[data-day=\"" + day + "\"]"), r = li.getBoundingClientRect();
    const need = Math.min(r.top - 12, r.bottom - window.innerHeight);
    if (r.top < 0) window.scrollBy({ top: r.top - 12, behavior: Kit.still() ? "instant" : "smooth" });
    else if (need > 0) window.scrollBy({ top: need, behavior: Kit.still() ? "instant" : "smooth" });
  }

  /* ---------- the booking sheet ----------
     Every step is an entry in the browser's history, { sheet: how deep, step }, so the phone's Back button goes back one step. */

  const STEPS = { visit: ["where", "you", "pay"], plan: ["you", "pay"] };
  const HEADS = { day: "Which day?", where: "Where's the car?", you: "You and the car", pay: "Deposit" };

  function depth() { return (history.state && history.state.sheet) || 0; }
  function note(step, instead) {
    const at = { sheet: instead ? depth() || 1 : depth() + 1, step: step };
    if (instead) history.replaceState(at, ""); else history.pushState(at, "");
  }

  function pickTime(slot, from, where) {
    from.classList.add("is-pressed");
    choice.slot = { start: slot.start, end: slot.end, resourceId: slot.resourceId };
    view.lost = view.taken = null;
    const move = [["job", from, function () { return document.querySelector(".sheet__bar .sum"); }]];
    if (where === "page") {
      view.mode = "visit"; opener = from.dataset.key;
      coast.visit(Array.from(from.closest("ul").children).indexOf(from.parentNode));                     // the van sets off for that driveway, beside the sheet
      openSheet("where", move);
    }
    else goTo("where", move);
  }

  function openSheet(step, carry, already) {
    const sheet = $("sheet");
    view.step = step;
    view.wrong = {};
    view.changing = view.done = null;
    if (!already) note(step);
    Kit.swap(function () {
      if (sheet.open) return;
      sheet.showModal();
      document.body.classList.add("is-held");
      render();
      focusHead();
    }, carry);
    tellWho();
  }
  function goTo(step, carry, already) {
    if (view.step === "pay" && step !== "pay" && step !== "done") letPayGo();
    if (!already) note(step);
    view.step = step;
    view.wrong = {};
    view.taken = null;
    const sum = function () { return document.querySelector(".sheet__bar .sum"); };
    Kit.swap(function () { render(); $("sheet").scrollTop = document.querySelector(".sheet__body").scrollTop = 0; focusHead(); }, carry || [["job", sum(), sum]]);
  }
  function focusHead() { const h = document.querySelector(".sheet__body h3"); if (h) h.focus({ preventScroll: true }); }

  /* The browser went back or forward. */
  function travelled(state) {
    const at = state && state.sheet ? state : null;
    if (!$("sheet").open) return;
    if (view.paying && view.paying.state === "confirming") { note("pay"); return; }       // the money is on its way: stay for the answer
    if (!at) { shutSheet(true); return; }
    if (view.step === "done") { shutSheet(true); history.go(-at.sheet); return; }            // what is booked is not booked again
    goTo(at.step, null, true);
  }

  function shutSheet(fromHistory) {
    const sheet = $("sheet");
    if (!sheet.open || (view.paying && view.paying.state === "confirming")) return;
    letPayGo();
    sheet.close();
    document.body.classList.remove("is-held");
    if (!fromHistory && depth()) history.go(-depth());
    view.changing = view.taken = view.done = view.step = null;
    if (view.row && view.row !== choice.day) view.row = choice.day;      // another day was picked in the sheet
    render();
    coast.show(view.row, choice.date ? "day" : "near");
    const back = opener && document.querySelector("[data-key=\"" + opener + "\"]");
    if (back) back.focus({ preventScroll: true });
  }

  function jobLine() {
    if (view.mode === "plan") { const p = plan(); return p.name + ", " + core.money(p.priceCents); }
    if (choice.credit) return service().name + ", on your plan";
    return service().name + ", " + sizeName() + ", " + core.money(price(lines()).totalCents);
  }
  function whenLine() {
    if (view.mode === "plan") return "Billed today, then every month";
    if (view.taken) return "Pick a new arrival";
    return choice.slot && choice.date ? DAYS[choice.day].slice(0, 3) + " " + short(choice.date) + ", " + arrival(choice.slot) : "Pick a day and an arrival";
  }
  function dayTitle() {
    if (view.mode === "plan") return "Regulars, " + plan().name.toLowerCase().replace(/suv/, "SUV").replace(/xl/, "XL");
    if (!choice.date) return service().name;
    return DAYS[choice.day].slice(0, 3) + " " + short(choice.date) + ", " + (choice.day === 6 ? choice.city || "anywhere on the route" : weekday(choice.day).short);
  }

  function drawSheet() {
    const sheet = $("sheet");
    if (!sheet.firstChild) sheet.append(make("div.sheet__top"), make("div.sheet__body"), make("div.sheet__bar"));
    const top = sheet.children[0], body = sheet.children[1], bar = sheet.children[2], step = view.step, isPay = step === "pay" && !view.taken;
    const back = depth() > 1 && step !== "done", title = step === "done" ? view.done.title : dayTitle();
    put(top, [title, back, core.shop.demo], function () {
      const out = make("div.sheet__go");
      if (back) out.append(button("link", "Back", "back", function () { history.back(); }));
      out.append(button("link", "Close", "close", function () { shutSheet(); }));
      return [make("h2", title, { id: "sheet-title" }), out, core.shop.demo ? make("p.demo", "Demo site: sample prices, hours and address") : null];
    });
    if (step === "day" || isPay) {
      if (drawn.get(body) !== step) {
        drawn.set(body, step);
        body.replaceChildren.apply(body, step === "day" ? [make("h3", HEADS.day, { tabIndex: -1 }), make("div"), make("div.open")] : [make("div"), make("div.pay-here", "", { id: "pay-here" }), make("div")]);
      }
    }
    if (step === "day") {
      put(body.children[1], [choice.zip, choice.day, view.sheetZipWrong], whichDay);
      const block = body.children[2];
      if (choice.day) { if (block.dataset.empty) { block.replaceChildren(); delete block.dataset.empty; } drawOpen(block, "sheet"); }
      else if (!block.dataset.empty) { block.dataset.empty = "1"; block.replaceChildren(make("p.note", "Type your ZIP or tap your day and the times show up here.")); }
    } else if (isPay) {
      // The payment step in the middle belongs to the core and is never drawn over.
      put(body.children[0], [view.mode, lines(), choice.slot, choice.agreed, choice.cardId, view.giftSays, view.wrong.agreed, choice.plan, totals(), !!view.me], payParts);
      put(body.children[2], [view.paying && view.paying.state], payFoot);
    } else {
      put(body, [step, view.mode, view.wrong, choice.slot, choice.parking, view.taken, view.done, view.tick], function () {
        return (view.taken ? takenParts : step === "where" ? whereParts : step === "you" ? youParts : doneParts)();
      });
    }
    const busy = !!view.paying && view.paying.state !== "ready";
    put(bar, step === "done" ? "done" : [jobLine(), whenLine(), step, view.mode, !!choice.slot, totals(), busy, !!view.taken, view.wrong.pay && view.wrong.pay.says], function () {
      if (step === "done") return [];
      const sum = make("p.sum", "", {}, make("b", jobLine()), make("span", whenLine()));
      const on = (step !== "day" || choice.slot) && !view.taken ? button("go-on", busy ? "One moment" : isPay ? payLabel() : "Continue", "on", next, { "aria-disabled": busy ? "true" : null }) : null;
      return [isPay ? payWrong() : null, isPay ? make("p.bar-terms", cancelTerms()) : null, sum, on];
    });
  }

  function whichDay() {
    const form = make("form.zip", "", { noValidate: true });
    const input = make("input", "", { id: "zip-sheet", "data-key": "zip-sheet", type: "text", inputmode: "numeric", autocomplete: "postal-code", maxLength: 5 });
    input.value = choice.zip;
    const check = function () {
      const found = look(digits(input.value));
      view.sheetZipWrong = found.kind === "short";
      if (!view.sheetZipWrong) { setZip(digits(input.value)); if (found.day) pickDay(found.day); }
      render();
      if (found.day) askAhead();
    };
    input.addEventListener("input", function (event) { typeZip(event, check); });
    form.addEventListener("submit", function (event) { event.preventDefault(); check(); });
    form.append(make("label", "Your ZIP", { for: "zip-sheet" }), input, make("button", "Check", { type: "submit", "data-key": "zip-check" }));
    const says = make("div.says", "", { role: "status" });
    zipWords(view.sheetZipWrong ? look("") : choice.zip ? look(choice.zip) : null, "sheet").forEach(function (one) { says.append(one); });
    const picks = site.week.map(function (one) { return one.day; }).concat(6).map(function (day) {
      const pick = button("six", "", "six-" + day, function () { pickDay(day); render(); askAhead(); }, { "aria-checked": String(day === choice.day) });
      pick.className = "";
      pick.append(make("b", theDay(day)), make("span", day === 6 ? "Anywhere on the route" : weekday(day).short));
      return pick;
    });
    const six = group("div.six", "Day", picks);
    return [form, says, six];
  }

  function heading(words) {
    const steps = STEPS[view.mode];
    return make("div.head", "", {}, make("h3", words, { tabIndex: -1 }), make("p", (steps.indexOf(view.step) + 1) + " of " + steps.length));
  }

  /* A field tied to one part of the choice. */
  function field(key, label, props, hint) {
    const wrong = view.wrong[key], box = input("f-" + key, label, choice[key], props, wrong && wrong.says, hint);
    box.querySelector("input, textarea").addEventListener("input", function (event) {
      if (key === "zip") return;
      choice[key] = event.target.value;
      if (key === "car") choice.carId = null;
      save();
    });
    if (wrong && wrong.day) box.querySelector(".is-wrong").append(make("br"), button("link", "See " + theDay(wrong.day) + "s", "see-day", function () { pickDay(wrong.day); goTo("day"); askAhead(); }));
    return box;
  }

  /* An address in another day's area is caught here, before anything is paid. */
  function zipFits(zip) {
    const found = look(zip);
    if (found.kind === "short" || found.kind === "off") return { says: found.says };
    if (choice.day === 6 || found.day === choice.day) return null;
    return { says: found.says, day: found.day };
  }
  function parkingAsked() { return (service().questions || []).find(function (one) { return one.id === "parking"; }); }

  function whereParts() {
    const zip = field("zip", "ZIP", { inputmode: "numeric", autocomplete: "postal-code", maxLength: 5 });
    const input = zip.querySelector("input");
    input.addEventListener("input", function () {
      const now = digits(input.value);
      if (input.value !== now) input.value = now;
      if (now.length < 5) return;
      setZip(now);
      const wrong = zipFits(now);
      if (wrong) view.wrong.zip = wrong; else delete view.wrong.zip;
      const city = $("f-city");
      if (city) city.value = choice.city;
      render();
    });
    const hints = { "On the street": "Fine, if it's legal to park there for three hours and it isn't a red curb.", "Apartment or work lot": "Check that washing a car on site is allowed. Some buildings say no." };
    const ask = parkingAsked(), parks = ask ? make("div.field") : null;
    if (ask) {
      parks.append(make("p.legend", ask.label));
      if (view.wrong.parking) parks.append(make("p.is-wrong", view.wrong.parking.says, { role: "alert" }));
      parks.append(group("div.parks", ask.label, ask.choices.map(function (one) {
        return button("park", one, "park-" + one, function () { choice.parking = one; delete view.wrong.parking; render(); }, { "aria-checked": String(choice.parking === one) });
      })));
      if (hints[choice.parking]) parks.append(make("p.hint", hints[choice.parking], { role: "status" }));
    }
    return [heading(HEADS.where), make("div.fields", "", {},
      field("line1", "Street address", { autocomplete: "address-line1", enterkeyhint: "next" }),
      field("line2", "Unit", { optional: true, autocomplete: "address-line2", enterkeyhint: "next" }),
      make("div.pair" + (view.wrong.zip || view.wrong.city ? ".is-apart" : ""), "", {}, field("city", "City", { autocomplete: "address-level2", enterkeyhint: "next" }), zip),
      parks,
      field("note", "Gate code, or anything we should know", { optional: true, tall: true, maxLength: 300 }))];
  }

  function youParts() {
    return [heading(HEADS.you), make("div.fields", "", {},
      field("name", "Name", { autocomplete: "name", enterkeyhint: "next" }),
      field("email", "Email", { type: "email", inputmode: "email", autocomplete: "email", enterkeyhint: "next" }, "We write when we're 20 minutes out, and your receipt goes here."),
      field("phone", "Phone", { type: "tel", autocomplete: "tel", enterkeyhint: "next" }, "So we can reach you at the curb."),
      make("div.pair", "", {}, field("car", "Year, make and model", { autocomplete: "off", enterkeyhint: "next" }), field("color", "Color", { autocomplete: "off", enterkeyhint: "done" }))),
    tick("f-remember", "Remember me on this device, so next time takes one tap.", choice.remember, function (on) { choice.remember = on; if (!on) core.remember("me", null); save(); })];
  }

  /* ---------- the last step: what it costs, the terms, the payment ---------- */

  /* What the customer agrees to, in numbers: { ok, total, gift, now, later, needsCard, waiting }. */
  function totals() {
    if (view.mode === "plan") { const p = plan(); return { ok: true, total: p.priceCents, now: p.priceCents, later: 0, needsCard: true }; }
    const quote = quoteNow();
    if (!quote.ok) return { ok: false, says: quote.error.message };
    return { ok: true, total: quote.totalCents, gift: quote.giftCents, credit: quote.creditCents, now: quote.dueNowCents, later: quote.dueLaterCents, needsCard: quote.policy.needsCard, waiting: !!quote.partial, cancel: quote.policy.sentences.cancel };
  }
  /* Is there a payment step at all? A plan's wash and a visit a gift card pays in full have none. */
  function needsStep() { const t = totals(); return t.ok && !t.waiting && (t.now > 0 || t.needsCard) && !choice.cardId; }

  function payLabel() {
    const t = totals();
    if (view.mode === "plan") return "Join, " + core.money(t.now) + " today";
    if (t.now > 0) return "Pay " + core.money(t.now) + (t.now === t.total ? "" : " deposit");
    return t.needsCard ? "Save card and book" : choice.credit ? "Book the wash" : "Book it, $0 now";
  }
  function cancelTerms() {
    if (view.mode === "plan") return "Charged every month until you stop. Stop any time before your next bill.";
    return totals().cancel || "";
  }

  function payParts() {
    const isPlan = view.mode === "plan", t = totals(), out = [heading(isPlan ? "First month" : choice.credit ? "Check it" : HEADS.pay)];
    if (isPlan) {
      out.push(bill([[plan().name, core.money(t.now)], ["Now", core.money(t.now), "is-now is-sum"]]));
      out.push(make("div.terms", "", {}, make("p", "The same amount goes on this card every month until you stop the plan."), make("p", "Each month's washes are booked in that month. Unused washes don't carry over.")));
    } else if (!t.ok) {
      out.push(make("p.why.is-wrong", t.says));
      return out;
    } else {
      const quote = quoteNow(), line = quote.lines[0], extra = line.options.map(function (one) { return [one.name, core.money(one.cents)]; });
      const base = quote.subtotalCents - line.options.reduce(function (all, one) { return all + one.cents; }, 0);
      out.push(bill([[line.name + (choice.credit ? "" : ", " + sizeName()) + ", " + span(quote.minutes), core.money(base)]].concat(extra, choice.credit ? [
        ["On your plan", t.waiting ? "" : "\u2212" + core.money(t.credit)], ["Now", core.money(t.now), "is-now is-sum"]] : [
        ["Total", core.money(t.total), "is-sum"],
        t.gift ? ["Gift card", "\u2212" + core.money(t.gift)] : null,
        [t.gift && !t.now ? "Now" : "Deposit, now", core.money(t.now), "is-now"],
        ["When the car is done", core.money(t.later)]])));
      if (choice.credit) out.push(make("div.terms", "", {}, make("p", "This uses one wash of the month you've paid for."), make("p", "If it rains, we move you free.")));
      else {
        out.push(make("div.terms", "", {}, make("p", t.now ? core.money(t.now) + " now holds your time and comes off the total." + (t.later ? " The rest is charged to the same card when the car is done. You pick the tip then." : "")
          : t.later ? "Your gift card pays the deposit. " + (t.needsCard ? "The rest is charged to your card when the car is done." : "You pay the rest when the car is done.") : "Your gift card pays for all of it. Nothing is due when the car is done."), make("p", "If it rains, we move you free.")));
        out.push(giftField());
        if (t.now || t.needsCard) out.push(savedCards());
      }
    }
    if (isPlan || t.now > 0 || t.needsCard) {
      if (view.wrong.agreed) out.push(make("p.is-wrong", view.wrong.agreed.says, { role: "alert", id: "agree-wrong" }));
      out.push(tick("f-agreed", isPlan ? "Charge this card every month until I stop." : t.later ? "I agree to the deposit and to the rest being charged to this card." : "I agree to the terms below.", choice.agreed, function (on) {
        choice.agreed = on;
        delete view.wrong.agreed;
        if (on && needsStep()) beginPay(); else render();
      }));
    }
    return out;
  }

  /* Under the payment step. */
  function payFoot() {
    const held = view.paying && view.paying.state === "ready" && view.mode === "visit";
    return held ? [make("p.why", arrival(choice.slot) + " is held for you for " + core.shop.booking.holdMinutes + " minutes.")] : [];
  }
  /* What went wrong stands beside the green button, where it is seen whatever the page is scrolled to. */
  function payWrong() {
    const wrong = view.wrong.pay;
    return wrong ? make("div.bar-wrong", "", {}, make("p.is-wrong", wrong.says, { role: "alert" }), wrong.go ? button("link", wrong.go[0], "wrong-go", wrong.go[1]) : null) : null;
  }

  /* Someone who is signed in may use a card they saved before. */
  function savedCards() {
    const cards = view.me ? (view.me.cards || []).filter(function (one) { return !one.expired; }) : [];
    if (!cards.length) return null;
    const pick = function (id, words) {
      return button("park", words, "card-" + id, function () {
        if (choice.cardId === id) return;
        letPayGo();
        choice.cardId = id;
        if (choice.agreed && needsStep()) beginPay(); else render();
      }, { "aria-checked": String(choice.cardId === id) });
    };
    return make("div.field.saved", "", {}, make("p.legend", "Card"), group("div.parks", "Card", cards.slice(0, 3).map(function (one) {
      return pick(one.id, one.brand.charAt(0).toUpperCase() + one.brand.slice(1) + " ending " + one.last4);
    }).concat(pick(null, "Another card"))));
  }

  function giftField() {
    const box = make("form.zip.gift", "", { noValidate: true }), id = "f-gift";
    const input = make("input", "", { id: id, "data-key": id, type: "text", autocomplete: "off", autocapitalize: "characters", spellcheck: "false" });
    input.value = view.giftTyped === undefined ? choice.giftCode : view.giftTyped;
    input.addEventListener("input", function () { view.giftTyped = input.value; });
    box.append(make("label", "Gift card", { for: id }), input, make("button", "Apply", { type: "submit", "data-key": "gift-go" }));
    if (view.giftSays) box.append(make("p" + (choice.giftCode ? "" : ".is-wrong"), view.giftSays, { role: "status" }));
    box.addEventListener("submit", function (event) { event.preventDefault(); useGift(input.value.trim()); });
    return box;
  }
  async function useGift(code) {
    letPayGo();
    choice.giftCode = code;
    choice.agreed = false;
    view.giftSays = null;
    if (code) await askTotal();
    render();
  }

  /* The time went to someone else while this booking was being filled in. */
  function takenParts() {
    const list = make("div.three");
    view.taken.forEach(function (slot) {
      const date = slot.date || Bits.dateOf(slot.start);
      const pick = button("", "", "taken-" + slot.start, function () {
        choice.date = date;
        choice.day = dow(date);
        choice.slot = { start: slot.start, end: slot.end, resourceId: slot.resourceId };
        view.taken = null;
        render();
        focusHead();
      });
      pick.append(make("b", DAYS[dow(date)].slice(0, 3) + " " + short(date)), make("span", arrival(slot)));
      list.append(pick);
    });
    return [make("h3", "That time just went.", { tabIndex: -1 }), make("p.why", view.takenSays ? view.takenSays : view.taken.length ? "These are the next three. Nothing was charged." : "Nothing was charged. Pick another day and we'll keep the rest filled in."), list,
      button("link", "See another day", "taken-day", function () { goTo("day"); })];
  }

  /* ---------- what was booked, or bought ---------- */

  function doneParts() {
    const done = view.done, b = done.booking, note = Bits.preview();
    const waiting = done.waiting ? make("p.why", "Your payment is still going through. We email you as soon as it's done.") : null;
    if (!b) {
      const link = done.link;
      return [note, make("h3", "Your plan has started.", { tabIndex: -1 }), waiting, make("p.lead", "Now pick your first wash."),
        link === undefined ? make("p.why", "One moment") : view.me ? make("a.go-on", "Pick a day", { href: "account.html" }) : make("p.why", "We emailed you a link so we know it's you."),
        link ? mailed("In the real one this comes by email.", [["Open it here", link]]) : null];
    }
    const line = b.lines[0], later = b.due;
    return [note, make("h3", "We'll see you " + DAYS[dow(done.date)] + ".", { tabIndex: -1 }), waiting,
      make("p.lead", short(done.date) + ". We arrive between " + arrival(b).replace(" to ", " and ") + "."),
      stop(b, b.quote.minutes),
      bill([[[lineName(line)].concat(line.options.map(function (one) { return one.name; })).join(", "), core.money(b.quote.totalCents)],
        b.quote.giftCents ? ["Gift card", "\u2212" + core.money(b.quote.giftCents)] : null, b.quote.creditCents ? ["On your plan", "\u2212" + core.money(b.quote.creditCents)] : null,
        ["Paid", core.money(b.paid), "is-sum"], later ? ["When it's done", core.money(later)] : null]),
      make("div.terms", "", {}, make("p", [addressWords(b.address), carWords(b.vehicle)].filter(Boolean).join(". ") + "."), make("p", "We email you when we're 20 minutes out.")),
      make("div.ways", "", {}, make("a.plain", "Add to calendar", { href: core.ics(b), download: "marea.ics" }), done.link && core.mode !== "demo" ? make("a.plain", "Move or cancel", { href: done.link }) : null),
      done.link ? mailed("In the real one your confirmation comes by email, with a link to move or cancel.", [["Open it here", done.link]]) : null];
  }

  /* ---------- checking a step, and going on ---------- */

  const checks = {
    where: function () {
      const wrong = {};
      if (!choice.line1.trim()) wrong.line1 = { says: "We need the street and number to find you." };
      if (!choice.city.trim()) wrong.city = { says: "Which city?" };
      const typed = $("f-zip") ? digits($("f-zip").value) : choice.zip, zip = zipFits(typed);
      if (zip) wrong.zip = zip;
      if (parkingAsked() && !choice.parking) wrong.parking = { says: "Pick the closest one, so we know what to bring." };
      return wrong;
    },
    you: function () {
      const wrong = {}, need = "We need a name and an email for the visit.";
      if (!choice.name.trim()) wrong.name = { says: need };
      if (!choice.email.trim()) wrong.email = { says: need }; else if (!isEmail(choice.email)) wrong.email = { says: "That email doesn't look right." };
      if (choice.phone.replace(/\D/g, "").length < 10) wrong.phone = { says: "Leave a number so we can reach you when we're outside." };
      if (!choice.car.trim()) wrong.car = { says: "Which car are we looking for?" };
      return wrong;
    },
    pay: function () {
      const t = totals();
      return choice.agreed || !(t.now > 0 || t.needsCard) ? {} : { agreed: { says: "Tick this first, so we know you've read it." } };
    }
  };

  function next() {
    if (view.paying && view.paying.state !== "ready") return;
    if (view.step === "day") { if (choice.slot) goTo("where"); return; }
    if (view.taken) return;
    view.wrong = checks[view.step]();
    const first = Object.keys(view.wrong)[0];
    if (first) {
      render();
      const spot = first === "parking" ? document.querySelector(".parks button") : $("f-" + first);
      if (spot) { spot.focus({ preventScroll: true }); spot.closest(".field, .agree").scrollIntoView({ block: "center" }); }
      return;
    }
    if (view.step !== "pay") {
      const steps = STEPS[view.mode];
      goTo(steps[steps.indexOf(view.step) + 1]);
      if (view.step === "pay" && (choice.giftCode || choice.credit)) askTotal().then(render);
      return;
    }
    if (!online) { view.wrong = { pay: { says: "You're offline, so nothing was sent. Your booking is still filled in." } }; render(); return; }
    if (view.paying) confirmPay(); else beginPay();
  }

  /* ---------- the usual ---------- */

  /* { service, size, options, day, minutes, zip, car }: kept on this phone when a booking is made. */
  function usual() {
    if (rehearse === "usual") return { service: "inside-out", size: "suv", options: [], day: 2, minutes: 630, zip: "90254", car: "RAV4" };
    const kept = core.recall("usual");
    return kept && service(kept.service) && kept.day ? kept : null;
  }
  function drawUsual() {
    const last = usual(), box = $("usual");
    box.hidden = !last && !choice.giftCode && !choice.credit;
    put(box, [last, choice.giftCode, choice.credit, choice.day], function () {
      if (choice.credit) return [make("p", "Your plan pays for this wash." + (choice.day ? "" : " Type your ZIP or tap your day."), { role: "status" })];
      return [choice.giftCode ? make("p", "Your gift card is with this visit. Pick a day, and it pays the deposit first.", { role: "status" }) : null,
        last ? button("go-on", "Book your usual", "usual", function () { bookUsual(last); }) : null,
        last ? make("p", service(last.service).name + ", " + (last.car ? "the " + last.car : sizeName(last.size)) + ", " + theDay(last.day) + "s around " + clock(last.minutes) + ".") : null];
    });
  }
  /* The same job on their next open day, at the time they had. With `credit` the plan pays, and there may be no time yet. */
  async function bookUsual(last) {
    await tellWho();
    if (last.zip) setZip(last.zip);
    openRow(0);
    choice.day = 0;
    pickJob({ service: last.service, size: last.size || choice.size, options: last.options || [] });
    choice.credit = !!last.credit;
    if (last.car && !choice.car) choice.car = last.car;
    const day = last.day || look(choice.zip).day;
    if (!day) { render(); $("zip-top").focus(); return; }                    // nothing says yet where the car is
    openRow(day);
    const room = (await Promise.all([askJob(), askWeek(zoneFor(day))]))[0], dates = datesOf(day) || [];
    const fits = room.ok && dates.findIndex(function (one) { return one.state === "open" && room.days.some(function (each) { return each.open && each.date === one.date; }); });
    const open = room.ok && fits >= 0 ? dates[fits] : dates.find(function (one) { return one.state === "open"; });
    if (!open) { render(); reveal(day); return; }
    choice.page = Math.floor(dates.indexOf(open) / 3);
    pickDate(open.date, "open");
    render();
    coast.show(day, "day");
    const mine = (await askDay(open.date))[0];
    if (last.minutes === undefined) { reveal(day); return; }
    const slot = mine.ok && mine.slots.find(function (one) { return one.left !== 0 && minutesOf(one.start) === last.minutes; });
    if (!slot) { view.lost = clock(last.minutes) + " is taken on " + short(open.date) + ". Pick another arrival or a later date."; render(); reveal(day); return; }
    choice.slot = { start: slot.start, end: slot.end, resourceId: slot.resourceId };
    render();
    view.mode = "visit";
    opener = "usual";
    openSheet("where");
  }

  /* ---------- prices, plans, words that follow the shop ---------- */

  /* The driveways are on the page once there is a real photo of one. A caption leads to its row in the price list. */
  function drawPhotos() {
    const list = site.photos || [];
    if (!list.length || $("driveways")) return;
    const row = make("ul.driveways");
    list.forEach(function (one) {
      const photo = make("img", "", { src: one.src, alt: one.alt || "", loading: "lazy", width: String(one.w), height: String(one.h) }), of = one.service ? service(one.service) : null;
      const item = make("li", "", {}, photo, one.says ? make("p", one.says) : null, of ? make("a.in", of.name, { href: "#" + of.id }) : null);
      item.style.setProperty("--shape", one.w / one.h);
      row.append(item);
    });
    document.getElementById("regulars").after(make("section.part", "", { id: "driveways", "aria-labelledby": "h-driveways" },
      make("div.part__head", "", {}, make("h2", "Recent driveways", { id: "h-driveways" })), make("div.part__body", "", {}, row)));
  }

  function paint() {
    drawPhotos();
    const cheapest = Math.min.apply(null, listed().map(function (one) { return one.priceCents; }));
    document.querySelector("[data-from]").textContent = core.money(cheapest);
    document.querySelectorAll("[data-service]").forEach(function (box) {
      const one = service(box.dataset.service);
      box.hidden = !one || one.hidden;
      if (box.hidden) return;
      box.querySelector(".name").textContent = one.name;
      box.querySelector(".desc").textContent = Bits.typeset(one.desc);
      box.querySelectorAll("[data-cell]").forEach(function (cell) {
        const quote = price([{ id: one.id, qty: 1, variants: { size: cell.dataset.cell }, options: [] }]);
        if (!quote.ok) return;
        cell.querySelector("b").textContent = core.money(quote.totalCents);
        cell.querySelector("span").textContent = span(quote.minutes);
      });
      const go = box.querySelector(".go");
      if (!go.firstChild) go.append(button("book", "Book this", "book-" + one.id, function () {
        pickJob({ service: one.id });
        view.mode = "visit";
        opener = "book-" + one.id;
        openSheet("day");
      }, { "aria-label": "Book this: " + one.name }));
    });
    document.querySelectorAll("[data-extra]").forEach(function (row) {
      const one = option(row.dataset.extra);
      if (!one) return;
      row.cells[1].textContent = span(one.minutes);
      row.cells[2].firstChild.textContent = core.money(one.priceCents);
    });
    // The last start is worked out from the weekday hours and the shortest job, so it follows a change of hours.
    const monday = core.shop.hours[1];
    if (monday && monday.length) document.querySelector("[data-last-wash]").textContent = clock(monday[monday.length - 1][1] - service(site.probe.id).minutes);
  }

  function plan() { return core.shop.plans.find(function (one) { return one.id === choice.plan; }); }
  function drawPlans() {
    const found = choice.zip ? look(choice.zip) : null;
    put($("plans"), [choice.zip, choice.size, view.planZipWrong, core.shop.plans.map(function (one) { return one.priceCents; })], function () {
      const out = [];
      if (!found || found.kind === "off" || found.kind === "short") {
        const box = make("div.plan-ask"), form = make("form.zip", "", { noValidate: true });
        const input = make("input", "", { id: "zip-plan", "data-key": "zip-plan", type: "text", inputmode: "numeric", autocomplete: "postal-code", maxLength: 5 });
        input.value = choice.zip;
        const check = function () {
          const zip = digits(input.value);
          view.planZipWrong = zip.length !== 5;
          if (!view.planZipWrong) setZip(zip);
          render();
        };
        input.addEventListener("input", function (event) { typeZip(event, check); });
        form.addEventListener("submit", function (event) { event.preventDefault(); check(); });
        form.append(make("label", "Your ZIP", { for: "zip-plan" }), input, make("button", "Check", { type: "submit", "data-key": "plan-check" }));
        box.append(make("p", "First, your ZIP. We need to know we can get to you."), form);
        const says = make("div.says", "", { role: "status" });
        if (found) says.append(make("p", "That's off our route, so we can't offer you a plan."));
        else if (view.planZipWrong) says.append(make("p.is-wrong", "A ZIP is five digits."));
        box.append(says);
        out.push(box);
        return out;
      }
      out.push(make("p.lead", found.kind === "near" ? "We'd come to you on Saturdays." : choice.zip + " is ours, on " + DAYS[found.day] + "s.", { role: "status" }));
      const picks = sizes().map(function (one) {
        return button("size", one.name, "plan-size-" + one.id, function () { pickJob({ size: one.id }); render(); }, { "aria-checked": String(one.id === choice.size), "aria-label": one.name + ": " + one.desc });
      });
      const size = group("div.sizes", "Your car", picks);
      const list = make("ul.plan-list");
      core.shop.plans.filter(function (one) { return one.id.split("-").pop() === choice.size; }).forEach(function (one) {
        const name = one.name.split(",")[0];
        list.append(make("li", "", {}, make("span", name), make("b", core.money(one.priceCents)), button("go-on", "Join", "join-" + one.id, function () {
          choice.plan = one.id;
          view.mode = "plan";
          opener = "join-" + one.id;
          openSheet("you");
        }, { "aria-label": "Join: " + one.name })));
      });
      out.push(size, list);
      return out;
    });
  }

  /* ---------- keeping a half-made booking ---------- */

  function save() {
    try { sessionStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), mode: view.mode, choice: choice })); } catch (error) { /* private windows may refuse. The page works without it. */ }
  }
  function restore() {
    try {
      const kept = JSON.parse(sessionStorage.getItem(SAVED) || "null");
      if (!kept || Date.now() - kept.at > KEEP) return false;
      Object.keys(choice).forEach(function (key) { if (key in kept.choice) choice[key] = kept.choice[key]; });
      if (!service() || (isPlanWash(service()) && !choice.credit)) { choice.service = site.probe.id; choice.credit = false; }
      view.mode = kept.mode === "plan" && plan() ? "plan" : "visit";
      choice.agreed = false;
      return true;
    } catch (error) { return false; }
  }

  /* ---------- what the core is asked ---------- */

  function request() { return { kind: "booking", lines: lines(), zone: zoneFor(choice.day), slot: choice.slot ? { start: choice.slot.start, resourceId: choice.slot.resourceId } : undefined }; }
  function asked() { return Object.assign(request(), choice.credit ? { useCredit: true } : {}, choice.giftCode ? { giftCode: choice.giftCode } : {}); }

  /* The total on the page. A gift card and a plan's wash are only known to the core, so until it answers the page says less. */
  function quoteNow() {
    const key = JSON.stringify(asked());
    return view.asked && view.asked.key === key ? view.asked.quote : core.local.quote(asked());
  }
  async function askTotal() {
    const question = asked(), key = JSON.stringify(question), answer = await core.quote(question);
    if (key !== JSON.stringify(asked())) return;
    if (choice.giftCode && !answer.ok) { dropGift(answer.error); return; }
    if (choice.credit && !answer.ok) { view.wrong = { pay: { says: answer.error.message } }; return; }
    view.asked = { key: key, quote: answer };
    if (choice.giftCode) view.giftSays = core.money(answer.giftCents) + " of this visit comes off the card.";
  }
  function dropGift(error) {
    choice.giftCode = "";
    view.giftSays = error.message;
  }

  /* "2021 Toyota RAV4" as the core wants it. */
  function vehicle() {
    const year = (/\b(19|20)\d\d\b/.exec(choice.car) || [""])[0], words = choice.car.replace(year, "").trim().split(/\s+/);
    const out = { size: choice.size };
    if (choice.carId) out.id = choice.carId;
    if (year) out.year = Number(year);
    if (words.length > 1) { out.make = words[0].slice(0, 40); out.model = words.slice(1).join(" ").slice(0, 60); } else if (words[0]) out.model = words[0].slice(0, 60);
    if (choice.color.trim()) out.color = choice.color.trim().slice(0, 40);
    return out;
  }
  function person() { return { name: choice.name.trim(), email: choice.email.trim(), phone: choice.phone.trim() }; }
  /* The arguments of core.book.start, without idem: one key belongs to one try. */
  function bookingArgs() {
    return {
      lines: lines(), slot: { start: choice.slot.start, resourceId: choice.slot.resourceId }, postal: choice.zip,
      address: { line1: choice.line1.trim(), line2: choice.line2.trim() || undefined, city: choice.city.trim(), region: "CA", postal: choice.zip, note: choice.note.trim() || undefined },
      client: person(), vehicle: vehicle(), answers: parkingAsked() ? { parking: choice.parking } : undefined,
      giftCode: choice.giftCode || undefined, useCredit: choice.credit || undefined, cardId: choice.cardId || undefined, agreed: true
    };
  }

  /* ---------- paying ---------- */

  /* Sent again after no answer, the same booking keeps its key, so it is never made twice. */
  let lastTry = { key: "", idem: "" };
  function keyFor(args) {
    const key = JSON.stringify(args);
    if (lastTry.key !== key) lastTry = { key: key, idem: core.idem() };
    return lastTry.idem;
  }

  /* Asks for the booking or the plan. The arrival is ours for ten minutes from here on. */
  async function beginPay() {
    if (view.paying) return;
    const isPlan = view.mode === "plan", args = isPlan ? { planId: choice.plan, client: person(), vehicle: vehicle(), postal: choice.zip || undefined } : bookingArgs();
    const mine = view.paying = { state: "starting", started: null };
    view.wrong = {};
    render();
    let answer;
    if (rehearse === "taken") answer = { ok: false, error: { code: "slot_taken", next: (await core.next({ lines: lines(), zone: zoneFor(choice.day), scan: 30, count: 3 })).slots } };
    else {
      args.idem = keyFor(args);
      answer = await (isPlan ? core.plan : core.book).start(args);
    }
    if (answer.ok || !["server", "rate_limited"].includes(answer.error.code)) lastTry = { key: "", idem: "" };
    if (view.paying !== mine) { if (answer.ok && !isPlan && answer.payment) core.manage.cancel(answer.token); return; }      // the customer left meanwhile
    if (!answer.ok) { view.paying = null; refuse(answer.error); return; }
    mine.started = answer;
    if (!answer.payment) { finish(answer); return; }
    if (!isPlan) hold(answer.token);
    openStep(answer.payment, answer.token);
  }

  async function openStep(payment, token) {
    const mine = view.paying, up = await Bits.mount($("pay-here"), payment, { what: view.mode, token: token });
    if (view.paying !== mine) return;
    if (!up.ok) { letPayGo(); refuse(up.error); return; }
    mine.state = "ready";
    render();
    $("pay-here").scrollIntoView({ block: "nearest", behavior: Kit.still() ? "instant" : "smooth" });
  }

  async function confirmPay() {
    const mine = view.paying;
    if (mine.state !== "ready") return;
    mine.state = "confirming";
    view.wrong = {};
    render();
    const result = await core.pay.confirm();
    if (view.paying !== mine) return;
    if (result.ok) { finish(Object.assign({}, mine.started, result)); return; }
    mine.state = "ready";
    const error = result.error;
    if (error.final || ["expired", "slot_taken", "conflict", "not_found"].includes(error.code)) {
      endStep();
      choice.agreed = false;
      refuse(result.status === "canceled" ? { code: "expired", message: "That took more than ten minutes, so nothing was charged. Tick the box to start again." } : error);
    } else { view.wrong = { pay: { says: payWords(error) } }; render(); }
  }

  function endStep() {
    core.pay.unmount();
    view.paying = null;
    hold(null);
    const place = $("pay-here");
    if (place) place.replaceChildren();
  }
  /* Leaving the last step without paying gives the arrival back at once. */
  function letPayGo() {
    const mine = view.paying;
    if (!mine) return;
    endStep();
    choice.agreed = false;
    if (mine.started && mine.started.payment && view.mode === "visit") core.manage.cancel(mine.started.token);
  }
  function hold(token) { try { if (token) sessionStorage.setItem(HELD, token); else sessionStorage.removeItem(HELD); } catch (error) { /* see save() */ } }

  /* A refusal of the core, with the next step beside it. What was typed stays. */
  function refuse(error) {
    const code = error.code, field = String(error.field || "");
    known.clear();
    view.tick = Date.now();
    if (code === "slot_taken") { lostTime(error); return; }
    if (["gift_invalid", "gift_empty", "code_invalid"].includes(code)) { dropGift(error); choice.agreed = false; render(); $("f-gift").focus(); return; }
    const step = /^client/.test(field) || /^vehicle/.test(field) ? "you" : /^address|^postal|parking/.test(field) || code === "out_of_area" ? "where" : null;
    const wrong = { says: payWords(error) };
    if (step && STEPS[view.mode].includes(step)) wrong.go = [step === "you" ? "Change your details" : "Change the address", function () { goTo(step); }];
    if (["closed", "too_soon", "too_far"].includes(code)) wrong.go = ["Pick another day", function () { choice.slot = null; goTo("day"); }];
    if (code === "sign_in") { wrong.says = "Booking with your plan needs the link we email you."; wrong.go = ["Email me a link", function () { location.href = "account.html"; }]; }
    if (code === "no_credit") wrong.says = "This month's wash is used." + (view.me && view.me.plan && view.me.plan.nextBillAt ? " The next one lands on " + short(Bits.dateOf(view.me.plan.nextBillAt)) + "." : "");
    view.wrong = { pay: wrong };
    render();
  }

  /* Somebody else has the time. When the money had gone through already, the core says that it is on its way back. */
  async function lostTime(error) {
    choice.agreed = false;
    view.takenSays = error.final ? error.message : null;
    view.taken = (error.next || []).slice(0, 3);
    render();
    focusHead();
    if (view.taken.length) return;
    const mine = view.taken, answer = await core.next({ lines: lines(), zone: zoneFor(choice.day), scan: 30, count: 3 });
    if (view.taken !== mine || !answer.ok || !answer.slots.length) return;
    view.taken = answer.slots;
    render();
  }

  /* Booked. The page keeps the job for next time, and who and where only if they asked it to. */
  function finish(result) {
    const booking = result.booking || null, was = view.paying;
    if (was) endStep();
    lastTry = { key: "", idem: "" };
    const token = result.token || (was && was.started && was.started.token);
    view.done = { booking: booking, waiting: result.status === "processing", title: booking ? "Booked" : "You're a regular", link: booking && token ? "account.html#m=" + token : booking ? null : undefined, date: booking && Bits.dateOf(booking.start) };
    if (choice.remember) core.remember("me", { name: choice.name, email: choice.email, phone: choice.phone, line1: choice.line1, line2: choice.line2, city: choice.city, zip: choice.zip, parking: choice.parking, car: choice.car, color: choice.color }, { personal: true });
    if (booking && !choice.credit) core.remember("usual", { service: choice.service, size: choice.size, options: choice.options, day: choice.day, minutes: minutesOf(choice.slot.start), zip: choice.remember ? choice.zip : "", car: choice.remember ? choice.car : "" }, { personal: choice.remember });
    if (!booking) signInAfterPlan(view.done);
    note("done", true);
    goTo("done", [["job", document.querySelector(".sheet__bar .sum"), function () { return document.querySelector(".sheet .is-kept"); }]], true);
    // Nothing of this booking is left for the next one.
    if (choice.credit) { choice.credit = false; choice.service = site.probe.id; }
    Object.assign(choice, { slot: null, options: [], giftCode: "", agreed: false, cardId: null, plan: null });
    view.asked = view.giftSays = null;
    view.giftTyped = undefined;
    known.clear();
    save();
  }
  async function signInAfterPlan(done) {
    const answer = view.me ? { ok: true } : await core.account.link(choice.email.trim());
    done.link = answer.ok && answer.demoLink ? "account.html" + answer.demoLink.slice(answer.demoLink.indexOf("#")) : null;
    if (view.done === done) { view.tick = Date.now(); render(); }
  }

  /* ---------- coming back: from the bank, from the bookings page, from a reload ---------- */

  /* Some banks open a page of their own. Afterwards the sheet stands where it stood. */
  async function afterBank() {
    const back = await core.pay.resume();
    if (!back) return false;
    const kept = back.kept || {};
    view.mode = kept.what === "plan" ? "plan" : "visit";
    if (back.ok) {
      openSheet("pay", null, depth() > 0);
      finish(Object.assign({ token: kept.token }, back));
      return true;
    }
    if (view.mode === "visit" && !choice.slot) return false;
    openSheet("pay", null, depth() > 0);
    if (back.payment) {
      choice.agreed = true;
      view.paying = { state: "starting", started: { payment: back.payment, token: kept.token } };
      render();
      await openStep(back.payment, kept.token);
    }
    if (back.error.code === "slot_taken") { refuse(back.error); return true; }
    view.wrong = { pay: { says: back.error.code === "payment_failed" ? "Nothing was charged. Your booking is still filled in." : back.error.message } };
    render();
    return true;
  }

  /* A reload in the middle of paying: the arrival is still held for the page that is gone. Give it back, unless it was paid. */
  async function settleHeld() {
    let token = null;
    try { token = sessionStorage.getItem(HELD); } catch (error) { return; }
    if (!token) return;
    const answer = await core.manage.get(token);
    if (answer.ok && answer.booking.status === "pending") await core.manage.cancel(token);
    else if (answer.ok && answer.booking.status === "confirmed" && $("sheet").open) finish({ booking: answer.booking, token: token });
    hold(null);
  }

  /* What the bookings page handed over: { job } to book again, { slot, job } from the waiting list, { gift } to spend. */
  function takeOver() {
    let next = null;
    try { next = JSON.parse(sessionStorage.getItem(NEXT) || "null"); sessionStorage.removeItem(NEXT); } catch (error) { return false; }
    if (!next) return false;
    if (next.gift) { choice.giftCode = next.gift; view.giftTyped = undefined; render(); return true; }
    if (next.slot) {
      const date = Bits.dateOf(next.slot.start);
      openRow(dow(date));
      pickJob(next.job);
      choice.credit = !!next.job.credit;
      Object.assign(choice, { date: date, slot: next.slot });
      if (next.zip) setZip(next.zip);
      view.mode = "visit";
      openSheet("where");
      return true;
    }
    bookUsual(next.job);
    return true;
  }

  /* What is known about the visitor goes into empty fields only. */
  function fill(from) {
    Object.keys(from).forEach(function (key) { if (from[key] && !choice[key]) choice[key] = from[key]; });
  }
  let asking4me = null;
  function tellWho() {
    if (!core.account.signedIn() || view.me) return Promise.resolve();
    asking4me = asking4me || core.account.me().then(function (answer) {
      asking4me = null;
      if (!answer.ok) return;
      view.me = answer;
      const c = answer.client, last = answer.upcoming.concat(answer.past)[0] || {}, a = c.address || last.address || {}, car = (answer.vehicles || [])[0];
      fill({ name: c.name, email: c.email, phone: c.phone, line1: a.line1, line2: a.line2, note: a.note, parking: (last.answers || {}).parking });
      if (a.postal && !choice.zip) setZip(a.postal);
      if (car && !choice.car) Object.assign(choice, { car: carWords(car), color: car.color || "", carId: car.id });
      view.tick = Date.now();
      render();
    });
    return asking4me;
  }

  window.Route = { core: core, choice: choice, view: view, render: render, openSheet: openSheet, shutSheet: shutSheet };

  /* ---------- the driveway ---------- */

  /* The car's doors open when the driveway comes into view: once, and never where things should stay still.
     Without this the picture simply shows them open. */
  function driveway() {
    const box = $("yard"), picture = box.querySelector("img");
    if (!window.IntersectionObserver || matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.connection && navigator.connection.saveData)) return;
    const near = new IntersectionObserver(function (found) {
      if (!found[found.length - 1].isIntersecting) return;
      near.disconnect();
      const pieces = new Image();
      let shown = 0;
      picture.loading = "eager";
      pieces.src = "img/yard-doors.webp";
      Promise.all([picture.decode().then(function () { shown = performance.now(); }), pieces.decode()]).then(function () {
        const at = box.getBoundingClientRect();
        if (at.top < innerHeight && at.bottom > 0 && performance.now() - shown > 120) return;   // already looked at with the doors open
        box.classList.add("is-shut");
        const here = new IntersectionObserver(function (seen) {
          if (seen[seen.length - 1].intersectionRatio < 0.5) return;
          here.disconnect();
          box.classList.add("is-opening");
          box.querySelector(".shut").addEventListener("animationend", function (event) { if (event.animationName === "gone") box.classList.remove("is-shut", "is-opening"); });
        }, { threshold: [0.5, 0.75] });
        here.observe(box);
      }).catch(function () { /* the picture stays as it is */ });
    }, { rootMargin: "1200px 0px" });
    near.observe(box);
  }

  /* ---------- starting ---------- */

  function start() {
    const kept = restore(), me = core.recall("me");
    if (me) { fill(me); choice.remember = true; }
    document.querySelectorAll(".row").forEach(function (row) {
      row.disabled = false;
      row.addEventListener("click", function () {
        const day = Number(row.parentNode.dataset.day), opens = view.row !== day;
        openRow(opens ? day : 0);
        if (opens) reveal(day);
      });
    });
    const today = core.time.parts(core.time.now()).dow, stop = document.querySelector(".stop[data-day=\"" + today + "\"]");
    if (stop && hoursOn(core.time.today()).length && today !== 6) stop.querySelector(".row").append(make("span.today", "We're here today."));
    $("zip").addEventListener("submit", function (event) { event.preventDefault(); checkTop(); });
    $("zip-top").addEventListener("input", function (event) { view.zipWrong = false; typeZip(event, checkTop); });
    $("sheet").addEventListener("cancel", function (event) { event.preventDefault(); shutSheet(); });
    $("sheet").addEventListener("click", function (event) { if (event.target === event.currentTarget) shutSheet(); });
    window.addEventListener("popstate", function (event) { travelled(event.state); });
    window.addEventListener("online", function () { online = rehearse !== "offline"; $("offline").hidden = online; known.clear(); begin(); });
    window.addEventListener("offline", function () { online = false; $("offline").hidden = false; render(); });
    $("offline").hidden = online;

    paint();
    const next = [1, 2, 3, 4, 5].find(function (d) { return d > today; }) || 1;             // on a day off the van waits at the next stop
    coast = window.Coast.make({ today: hoursOn(core.time.today()).length ? today : next, box: document.querySelector(".coast__in"), svg: $("map"), list: $("week"), ask: $("ask"), names: $("names") });
    document.querySelector(".coast").classList.add("is-drawn");
    render();
    core.on("catalog", function () { known.clear(); paint(); render(); begin(); });
    core.on("booking", function () { known.clear(); begin(); });
    core.on("account", function () { if (!core.account.signedIn()) view.me = null; });
    core.ready().then(async function () {
      begin();
      if (await afterBank() || takeOver()) return;
      const was = history.state && history.state.sheet ? history.state : null;
      if (was && kept && was.step !== "done" && (was.step === "day" || view.mode === "plan" || choice.slot)) openSheet(was.step, null, true);
      else if (was) history.go(-was.sheet);
      settleHeld();
    });
  }

  function begin() {
    if (!online) return;
    $("sample").classList.toggle("is-true", core.mode === "demo");
    site.week.map(function (one) { return one.zone; }).concat(NEAR).forEach(function (zone) { askWeek(zone).then(render); });
  }

  start();
  driveway();
})();
