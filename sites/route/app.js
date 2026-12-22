/* How the page works.

   `choice` holds everything the visitor has picked. Every press changes it and calls render(), and render() draws from it.
   Answers about openings are kept by the question that was asked, so a late answer to an old question never shows.

   The day block (dates, size, service, arrivals) is drawn in two places: under an open weekday, and in the booking sheet.
   The booking ends in startBooking(choice) and startPlan(choice), at the bottom of this file. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const Engine = window.CoreEngine, Kit = window.CoreKit;
  const site = window.SHOP.site;
  const $ = function (id) { return document.getElementById(id); };

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const AHEAD = 42;                       // days asked for at once
  const KEEP = 10 * 60 * 1000;            // how long a half-made booking is kept
  const FRESH = 60 * 1000;                // how long an answer about openings is good for
  const SAVED = "route:choice";
  const NEAR = "near";

  const choice = {
    zip: "", day: 0, date: null, page: 0,                       // where and when. day: 1 to 6. page: which three dates
    service: "driveway-wash", size: "car", options: [],         // what
    slot: null,                                                 // { start, end, resourceId }
    line1: "", line2: "", city: "", note: "", parking: "",      // where the car is
    name: "", email: "", phone: "", car: "", color: "",         // who, and which car
    giftCode: "", agreed: false, plan: null
  };
  /* What is open on the page. Nothing in here is part of the booking. */
  const view = {
    row: 0,                      // the open weekday
    changing: null,              // "page" or "sheet": where the list of services is open
    full: null,                  // a full date that was tapped
    wait: null,                  // { date, name, email, error, state }
    lost: null,                  // why the chosen arrival was let go
    step: null, mode: "visit", began: null, wrong: {}, giftSays: null, taken: null
  };
  let opener = null, coast = null;

  /* In the demo every small state can be looked at: ?show=full, none, closed, slow, error, offline, usual or taken. */
  const rehearse = core.mode === "demo" ? new URLSearchParams(location.search).get("show") : null;

  /* ---------- small helpers ---------- */

  /* make("p.note", "words", { onclick }, child, child). Words only ever go on the page as text. */
  function make(what, text, props) {
    const bits = what.split("."), node = document.createElement(bits[0]);
    if (bits.length > 1) node.className = bits.slice(1).join(" ");
    if (text !== null && text !== undefined && text !== "") node.textContent = text;
    Object.keys(props || {}).forEach(function (key) {
      const value = props[key];
      if (value === null || value === undefined) return;
      if (key.indexOf("on") === 0) node.addEventListener(key.slice(2), value);
      else if (key in node && typeof value !== "string") node[key] = value;
      else node.setAttribute(key, value);
    });
    for (let i = 3; i < arguments.length; i += 1) if (arguments[i]) node.append(arguments[i]);
    return node;
  }
  function button(look, text, key, act, props) {
    return make("button." + look, text, Object.assign({ type: "button", "data-key": key, onclick: act }, props));
  }
  function digits(text) { return String(text).replace(/\D/g, "").slice(0, 5); }

  /* One choice out of a few: arrow keys move along it, one stop in the tab order. */
  function group(tag, label, picks) {
    const box = make(tag, "", { role: "radiogroup", "aria-label": label });
    const chosen = picks.find(function (one) { return one.getAttribute("aria-checked") === "true"; }) || picks[0];
    picks.forEach(function (one) { one.setAttribute("role", "radio"); one.tabIndex = one === chosen ? 0 : -1; box.append(one); });
    box.addEventListener("keydown", function (event) {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      const at = picks.indexOf(document.activeElement);
      if (!step || at < 0) return;
      event.preventDefault();
      const next = picks[(at + step + picks.length) % picks.length];
      picks.forEach(function (one) { one.tabIndex = one === next ? 0 : -1; });
      next.focus();
      if (!next.classList.contains("time") && !next.classList.contains("date")) next.click();     // a time and a date wait for Enter
    });
    return box;
  }

  /* ---------- dates, times, words ---------- */

  function dow(date) { return new Date(date + "T12:00:00Z").getUTCDay(); }
  function short(date) { return MONTHS[Number(date.slice(5, 7)) - 1] + " " + Number(date.slice(8, 10)); }
  function long(date) { return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z")); }
  function clock(minutes) {
    const h = Math.floor(minutes / 60) % 24, m = minutes % 60;
    return (h % 12 || 12) + ":" + String(m).padStart(2, "0");
  }
  function minutesOf(ms) { return core.time.parts(ms).minutes; }
  function span(minutes) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return !h ? m + " min" : h + " h" + (m ? " " + String(m).padStart(2, "0") : "");
  }
  function arrival(slot) { const from = minutesOf(slot.start); return clock(from) + " to " + clock(from + site.windowMinutes); }
  function doneBy(slot, minutes) { return clock(minutesOf(slot.start) + site.windowMinutes + minutes); }
  function an(name) { return (/^[AEIOU]/i.test(name) ? "an " : "a ") + name; }
  function hoursOn(date) { return Engine.hoursOn(core.shop, date); }

  /* ---------- the shop ---------- */

  function service(id) { return core.shop.services.find(function (one) { return one.id === (id || choice.service); }); }
  function listed() { return core.shop.services.filter(function (one) { return !one.hidden; }); }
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
  function lines(id, options) { return [{ id: id || choice.service, qty: 1, variants: { size: choice.size }, options: (options || choice.options).slice() }]; }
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
  function nextFor(date) {
    const day = choice.day, zone = zoneFor(day), of = lines(), key = ["job", zone, JSON.stringify(of)].join("|"), answer = have(key);
    if (!answer) { ask(key, function () { return core.days({ lines: of, zone: zone, from: core.time.today(), count: AHEAD }); }).then(render); return undefined; }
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
    out.push("After " + clock(last) + " is too late to start " + an(name) + ".");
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
    Object.assign(choice, change);
    choice.options = allowed();
    view.taken = view.giftSays = null;
  }

  /* After a change of size, service or date: is the arrival that was picked still there? */
  function checkSlot() {
    if (!choice.slot || !choice.date) return;
    const mine = have(dayKey(choice.date, lines()));
    if (!mine || !mine.ok) return;
    const still = mine.slots.find(function (one) { return one.start === choice.slot.start && one.left !== 0; });
    if (still) { choice.slot = { start: still.start, end: still.end, resourceId: still.resourceId }; return; }
    const was = minutesOf(choice.slot.start), free = mine.slots.filter(function (one) { return one.left !== 0; });
    const near = free.sort(function (a, b) { return Math.abs(a.start - choice.slot.start) - Math.abs(b.start - choice.slot.start); })[0];
    const quote = price(lines()), hours = hoursOn(choice.date), end = hours.length ? hours[hours.length - 1][1] : 0;
    const why = quote.ok && was + quote.minutes > end ? " is too late to start " + an(service().name) : " has no room for " + an(service().name);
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
    else if (wait.state === "done") box.append(make("p.note", "You're on the list for " + short(wait.date) + ". We email the first person waiting."));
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
        wait.state = answer.ok ? "done" : "asking";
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
    const size = group("div.sizes", "Your car", sizes().map(function (one) {
      return button("size", one.name, where + "-size-" + one.id, redo({ size: one.id }), { "aria-checked": String(one.id === choice.size), "aria-label": one.name + ": " + one.desc });
    }));
    const sizeNow = sizes().find(function (one) { return one.id === choice.size; });
    const job = button("job", "", where + "-job", function () { view.changing = changing ? null : where; render(); }, { "aria-expanded": String(changing) });
    job.append(make("span", "", {}, make("b", jobName()), " " + core.money(quote.totalCents) + ", " + span(quote.minutes)), make("span.change", changing ? "Done" : "Change"));
    setup.append(make("div", "", {}, size, make("p.size-desc", sentence(sizeNow.desc))), make("div", "", {}, job, changing ? jobList(where, redo) : null));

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
        picks.forEach(function (one) { list.append(make("li", "", { role: "none" }, one)); });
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
    return [setup, times, why];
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

  /* ---------- the booking sheet ---------- */

  const STEPS = { visit: ["where", "you", "pay"], plan: ["you", "pay"] };
  const HEADS = { day: "Which day?", where: "Where's the car?", you: "You and the car", pay: "Deposit" };

  function pickTime(slot, from, where) {
    from.classList.add("is-pressed");
    choice.slot = { start: slot.start, end: slot.end, resourceId: slot.resourceId };
    view.lost = view.taken = null;
    const move = [["job", from, function () { return document.querySelector(".sheet__bar .sum"); }]];
    if (where === "page") { view.mode = "visit"; view.began = "where"; opener = from.dataset.key; openSheet("where", move); }
    else goTo("where", move);
  }

  function openSheet(step, carry) {
    const sheet = $("sheet");
    view.step = step;
    view.wrong = {};
    view.changing = null;
    Kit.swap(function () {
      if (sheet.open) return;
      sheet.showModal();
      document.body.classList.add("is-held");
      render();
      focusHead();
    }, carry);
    if (!(history.state && history.state.sheet)) history.pushState({ sheet: true }, "");
  }
  function goTo(step, carry) {
    view.step = step;
    view.wrong = {};
    Kit.swap(function () { render(); $("sheet").scrollTop = document.querySelector(".sheet__body").scrollTop = 0; focusHead(); },
      carry || [["job", document.querySelector(".sheet__bar .sum"), function () { return document.querySelector(".sheet__bar .sum"); }]]);
  }
  function focusHead() { const h = document.querySelector(".sheet__body h3"); if (h) h.focus({ preventScroll: true }); }

  function shutSheet(fromHistory) {
    const sheet = $("sheet");
    if (!sheet.open) return;
    sheet.close();
    document.body.classList.remove("is-held");
    if (!fromHistory && history.state && history.state.sheet) history.back();
    view.changing = view.taken = null;
    if (view.row && view.row !== choice.day) view.row = choice.day;      // another day was picked in the sheet
    render();
    coast.show(view.row, choice.date ? "day" : "near");
    const back = opener && document.querySelector("[data-key=\"" + opener + "\"]");
    if (back) back.focus({ preventScroll: true });
  }

  function jobLine() {
    if (view.mode === "plan") { const p = plan(); return p.name + ", " + core.money(p.priceCents); }
    return service().name + ", " + sizeName() + ", " + core.money(price(lines()).totalCents);
  }
  function whenLine() {
    if (view.mode === "plan") return "Billed today, then every month";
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
    const top = sheet.children[0], body = sheet.children[1], bar = sheet.children[2];
    const steps = STEPS[view.mode], at = steps.indexOf(view.step), step = view.step;
    const back = at > 0 || (at === 0 && view.began === "day");
    put(top, [dayTitle(), back, core.shop.demo], function () {
      const out = make("div.sheet__go");
      if (back) out.append(button("link", "Back", "back", function () { const now = steps.indexOf(view.step); goTo(now > 0 ? steps[now - 1] : "day"); }));
      out.append(button("link", "Close", "close", function () { shutSheet(); }));
      return [make("h2", dayTitle(), { id: "sheet-title" }), out, core.shop.demo ? make("p.demo", "Demo site: sample prices, hours and address") : null];
    });
    if (step === "day") {
      if (drawn.get(body) !== "day") {
        drawn.set(body, "day");
        body.replaceChildren(make("h3", HEADS.day, { tabIndex: -1 }), make("div"), make("div.open"));
      }
      put(body.children[1], [choice.zip, choice.day, view.sheetZipWrong], whichDay);
      const block = body.children[2];
      if (choice.day) { if (block.dataset.empty) { block.replaceChildren(); delete block.dataset.empty; } drawOpen(block, "sheet"); }
      else if (!block.dataset.empty) { block.dataset.empty = "1"; block.replaceChildren(make("p.note", "Type your ZIP or tap your day and the times show up here.")); }
    } else {
      put(body, [step, view.mode, view.wrong, step === "pay" ? [lines(), choice.slot, choice.agreed, view.giftSays, view.taken, choice.plan] : choice.parking, view.tick], function () {
        return (step === "where" ? whereParts : step === "you" ? youParts : payParts)();
      });
    }
    put(bar, [jobLine(), whenLine(), step, view.mode, !!choice.slot, due(), view.busy, !!view.taken], function () {
      const sum = make("p.sum", "", {}, make("b", jobLine()), make("span", whenLine()));
      const words = step === "pay" ? (view.mode === "plan" ? "Join, " + core.money(plan().priceCents) + " today" : "Pay " + core.money(due()) + " deposit") : "Continue";
      const on = (step !== "day" || choice.slot) && !(step === "pay" && view.taken) ? button("go-on", words, "on", next, { "aria-disabled": view.busy ? "true" : null }) : null;
      return [sum, on];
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

  /* One labelled field, tied to one part of the choice. The sentence about a mistake stands above it, where a thumb does not cover it. */
  function field(key, label, props, hint) {
    const id = "f-" + key, wrong = view.wrong[key], box = make("div.field");
    const name = make("label", label, { for: id });
    if (props && props.optional) name.append(make("i", " (optional)"));
    const input = make(props && props.tall ? "textarea" : "input", "", Object.assign({ id: id, "data-key": id, type: props && props.tall ? null : "text" }, props, { optional: null, tall: null }));
    if (props && props.tall) input.rows = 2;
    input.value = choice[key];
    input.addEventListener("input", function (event) { if (key === "zip") return; choice[key] = event.target.value; save(); });
    const about = [];
    box.append(name);
    if (wrong) {
      const says = make("div.is-wrong", wrong.says, { id: id + "-wrong", role: "alert" });
      if (wrong.day) says.append(make("br"), button("link", "See " + theDay(wrong.day) + "s", "see-day", function () { pickDay(wrong.day); view.began = "day"; goTo("day"); askAhead(); }));
      box.append(says);
      input.setAttribute("aria-invalid", "true");
      about.push(id + "-wrong");
    }
    box.append(input);
    if (hint) { box.append(make("p.hint", hint, { id: id + "-hint" })); about.push(id + "-hint"); }
    if (about.length) input.setAttribute("aria-describedby", about.join(" "));
    return box;
  }

  /* An address in another day's area is caught here, before anything is paid. */
  function zipFits(zip) {
    const found = look(zip);
    if (found.kind === "short" || found.kind === "off") return { says: found.says };
    if (choice.day === 6 || found.day === choice.day) return null;
    return { says: found.says, day: found.day };
  }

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
    const ask = (service().questions || []).find(function (one) { return one.id === "parking"; });
    const parks = make("div.field");
    parks.append(make("p", ask.label, { id: "park-label" }));
    parks.firstChild.className = "legend";
    if (view.wrong.parking) parks.append(make("p.is-wrong", view.wrong.parking.says, { role: "alert" }));
    const picks = ask.choices.map(function (one) {
      return button("park", one, "park-" + one, function () { choice.parking = one; delete view.wrong.parking; render(); }, { "aria-checked": String(choice.parking === one) });
    });
    const box = group("div.parks", ask.label, picks);
    parks.append(box);
    if (hints[choice.parking]) parks.append(make("p.hint", hints[choice.parking], { role: "status" }));
    return [heading(HEADS.where), make("div.fields", "", {},
      field("line1", "Street address", { autocomplete: "address-line1" }),
      field("line2", "Unit", { optional: true, autocomplete: "address-line2" }),
      make("div.pair" + (view.wrong.zip || view.wrong.city ? ".is-apart" : ""), "", {}, field("city", "City", { autocomplete: "address-level2" }), zip),
      parks,
      field("note", "Gate code, or anything we should know", { optional: true, tall: true, maxLength: 300 }))];
  }

  function youParts() {
    return [heading(HEADS.you), make("div.fields", "", {},
      field("name", "Name", { autocomplete: "name" }),
      field("email", "Email", { type: "email", inputmode: "email", autocomplete: "email" }, "We write when we're 20 minutes out, and your receipt goes here."),
      field("phone", "Phone", { type: "tel", autocomplete: "tel" }, "So we can reach you at the curb."),
      make("div.pair", "", {}, field("car", "Year, make and model", { autocomplete: "off" }), field("color", "Color", { autocomplete: "off" })))];
  }

  function bill(rows) {
    const table = make("table.bill"), body = make("tbody");
    rows.filter(Boolean).forEach(function (one) {
      const row = make("tr" + (one[2] ? "." + one[2] : ""));
      row.append(make("th", one[0], { scope: "row" }), make("td", one[1]));
      body.append(row);
    });
    table.append(body);
    return table;
  }

  function payParts() {
    if (view.taken) return takenParts();
    const isPlan = view.mode === "plan", p = isPlan ? plan() : null, q = isPlan ? null : quoteNow();
    if (!isPlan && !q.ok) return [heading(HEADS.pay), make("p.why.is-wrong", q.error.message)];
    const out = [heading(isPlan ? "First month" : HEADS.pay)];
    if (isPlan) {
      out.push(bill([[p.name, core.money(p.priceCents)], ["Now", core.money(p.priceCents), "is-now is-sum"]]));
      out.push(make("div.terms", "", {}, make("p", "The same amount is charged to this card every month until you stop the plan. Stop any time before your next bill."), make("p", "Each month's washes are booked in that month. Unused washes don't carry over.")));
    } else {
      const line = q.lines[0];
      const extra = line.options.map(function (one) { return [one.name, core.money(one.cents)]; });
      const base = q.subtotalCents - line.options.reduce(function (all, one) { return all + one.cents; }, 0);
      out.push(bill([[line.name + ", " + sizeName() + ", " + span(q.minutes), core.money(base)]].concat(extra, [
        ["Total", core.money(q.totalCents), "is-sum"],
        q.giftCents ? ["Gift card", core.money(q.giftCents)] : null,
        ["Deposit, now", core.money(q.dueNowCents), "is-now"],
        ["When the car is done", core.money(q.dueLaterCents)]])));
      out.push(make("div.terms", "", {},
        make("p", core.money(q.policy.depositCents) + " now holds your time and comes off the total. The rest is charged to the same card when the car is done. You pick the tip then."),
        make("p", q.policy.sentences.cancel), make("p", "If it rains, we move you free.")));
      out.push(giftField());
    }
    const agree = make("label.agree"), tick = make("input", "", { type: "checkbox", id: "f-agreed", "data-key": "f-agreed" });
    tick.checked = choice.agreed;
    tick.addEventListener("change", function () { choice.agreed = tick.checked; delete view.wrong.agreed; });
    agree.append(tick, make("span", isPlan ? "Charge this card every month until I stop." : "I agree to the deposit and to the rest being charged to this card."));
    if (view.wrong.agreed) out.push(make("p.is-wrong", view.wrong.agreed.says, { role: "alert", id: "agree-wrong" }));
    out.push(agree);
    out.push(make("div.pay-here", "", { id: "pay-here" }));
    if (view.wrong.pay) out.push(make("p.why.is-wrong", view.wrong.pay.says, { role: "alert" }));
    if (core.mode === "demo") out.push(make("p.why", "Preview only. This demo charges nothing and asks for no card. On the live site, Stripe's own card form appears here."));
    return out;
  }

  function giftField() {
    const box = make("form.zip.gift", "", { noValidate: true }), id = "f-gift";
    const input = make("input", "", { id: id, "data-key": id, type: "text", autocomplete: "off", autocapitalize: "characters", spellcheck: "false" });
    input.value = view.giftTyped || choice.giftCode;
    input.addEventListener("input", function () { view.giftTyped = input.value; });
    box.append(make("label", "Gift card", { for: id }), input, make("button", "Apply", { type: "submit", "data-key": "gift-go" }));
    if (view.giftSays) box.append(make("p" + (choice.giftCode ? "" : ".is-wrong"), view.giftSays, { role: "status" }));
    box.addEventListener("submit", async function (event) {
      event.preventDefault();
      const code = input.value.trim();
      if (!code) { choice.giftCode = ""; view.gift = view.giftSays = null; render(); return; }
      const answer = await core.quote(Object.assign(request(), { giftCode: code }));
      view.gift = answer.ok ? answer : null;
      choice.giftCode = answer.ok ? code : "";
      view.giftSays = answer.ok ? core.money(answer.giftCents) + " of this visit comes off the card." : answer.error.message;
      view.tick = Date.now();
      render();
    });
    return box;
  }

  /* The time went to someone else while this booking was being filled in. */
  function takenParts() {
    const list = make("div.three");
    view.taken.forEach(function (slot) {
      const date = slot.date || core.time.parts(slot.start).date;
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
    return [make("h3", "That time just went.", { tabIndex: -1 }), make("p.why", view.taken.length ? "These are the next three. Nothing was charged." : "Nothing was charged. Pick another day and we'll keep the rest filled in."), list];
  }

  /* ---------- checking a step, and going on ---------- */

  function isEmail(text) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text.trim()); }

  const checks = {
    where: function () {
      const wrong = {};
      if (!choice.line1.trim()) wrong.line1 = { says: "We need the street and number to find you." };
      if (!choice.city.trim()) wrong.city = { says: "Which city?" };
      const typed = $("f-zip") ? digits($("f-zip").value) : choice.zip, zip = zipFits(typed);
      if (zip) wrong.zip = zip;
      if (!choice.parking) wrong.parking = { says: "Pick the closest one, so we know what to bring." };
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
    pay: function () { return choice.agreed ? {} : { agreed: { says: "Tick this first, so we know you've read it." } }; }
  };

  function next() {
    if (view.busy) return;
    if (view.step === "day") { if (choice.slot) goTo("where"); return; }
    if (view.step === "pay" && view.taken) return;
    view.wrong = checks[view.step]();
    const first = Object.keys(view.wrong)[0];
    if (first) {
      render();
      const spot = first === "parking" ? document.querySelector(".parks button") : $("f-" + first);
      if (spot) { spot.focus({ preventScroll: true }); spot.closest(".field, .agree").scrollIntoView({ block: "center" }); }
      return;
    }
    if (view.step !== "pay") { const steps = STEPS[view.mode]; goTo(steps[steps.indexOf(view.step) + 1]); return; }
    if (view.mode === "plan") startPlan(choice); else startBooking(choice);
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
    box.hidden = !last;
    if (!last) return;
    box.replaceChildren(button("go-on", "Book your usual", "usual", bookUsual),
      make("p", service(last.service).name + ", " + (last.car ? "the " + last.car : sizeName(last.size)) + ", " + theDay(last.day) + "s around " + clock(last.minutes) + "."));
  }
  async function bookUsual() {
    const last = usual();
    if (last.zip) setZip(last.zip);
    openRow(0);
    choice.day = 0;
    pickJob({ service: last.service, size: last.size, options: last.options || [] });
    if (last.car && !choice.car) choice.car = last.car;
    openRow(last.day);
    await askWeek(zoneFor(last.day));
    const open = nextOpen(last.day);
    if (!open) { render(); reveal(last.day); return; }
    pickDate(open.date, "open");
    render();
    coast.show(last.day, "day");
    const mine = (await askDay(open.date))[0];
    const slot = mine.ok && mine.slots.find(function (one) { return one.left !== 0 && minutesOf(one.start) === last.minutes; });
    if (!slot) { view.lost = clock(last.minutes) + " is taken on " + short(open.date) + ". Pick another arrival or a later date."; render(); reveal(last.day); return; }
    choice.slot = { start: slot.start, end: slot.end, resourceId: slot.resourceId };
    render();
    view.mode = "visit";
    view.began = "where";
    opener = "usual";
    openSheet("where");
  }

  /* ---------- prices, plans, words that follow the shop ---------- */

  function paint() {
    const cheapest = Math.min.apply(null, listed().map(function (one) { return one.priceCents; }));
    document.querySelector("[data-from]").textContent = core.money(cheapest);
    document.querySelectorAll("[data-service]").forEach(function (box) {
      const one = service(box.dataset.service);
      box.hidden = !one || one.hidden;
      if (box.hidden) return;
      box.querySelector(".name").textContent = one.name;
      box.querySelector(".desc").textContent = one.desc;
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
        view.began = "day";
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
          view.began = "you";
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
    try { sessionStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), choice: choice })); } catch (error) { /* private windows may refuse. The page works without it. */ }
  }
  function restore() {
    try {
      const kept = JSON.parse(sessionStorage.getItem(SAVED) || "null");
      if (!kept || Date.now() - kept.at > KEEP) return false;
      Object.keys(choice).forEach(function (key) { if (key in kept.choice) choice[key] = kept.choice[key]; });
      if (!service() || service().hidden) choice.service = site.probe.id;
      choice.agreed = false;
      return true;
    } catch (error) { return false; }
  }

  /* ---------- what the core is asked, and where the booking is made ---------- */

  function request() { return { kind: "booking", lines: lines(), zone: zoneFor(choice.day), slot: choice.slot ? { start: choice.slot.start, resourceId: choice.slot.resourceId } : undefined }; }
  function quoteNow() { return choice.giftCode && view.gift ? view.gift : core.local.quote(request()); }
  function due() {
    if (view.mode === "plan") return plan() ? plan().priceCents : 0;
    const quote = quoteNow();
    return quote.ok ? quote.dueNowCents : 0;
  }

  /* "2021 Toyota RAV4" as the core wants it. */
  function vehicle() {
    const year = (/\b(19|20)\d\d\b/.exec(choice.car) || [""])[0], words = choice.car.replace(year, "").trim().split(/\s+/);
    const out = { size: choice.size };
    if (year) out.year = Number(year);
    if (words.length > 1) { out.make = words[0].slice(0, 40); out.model = words.slice(1).join(" ").slice(0, 60); } else if (words[0]) out.model = words[0].slice(0, 60);
    if (choice.color.trim()) out.color = choice.color.trim().slice(0, 40);
    return out;
  }
  /* The arguments of core.book.start, without idem: one key belongs to one try. */
  function bookingArgs() {
    return {
      lines: lines(), slot: { start: choice.slot.start, resourceId: choice.slot.resourceId }, postal: choice.zip,
      address: { line1: choice.line1.trim(), line2: choice.line2.trim() || undefined, city: choice.city.trim(), region: "CA", postal: choice.zip, note: choice.note.trim() || undefined },
      client: { name: choice.name.trim(), email: choice.email.trim(), phone: choice.phone.trim() },
      vehicle: vehicle(), answers: { parking: choice.parking }, giftCode: choice.giftCode || undefined, agreed: true
    };
  }

  /* A refusal of the core, on the page. A taken time offers the next three; anything else stands above the button. */
  function refuse(error) {
    view.busy = false;
    known.clear();
    if (error.code === "slot_taken") view.taken = (error.next || []).slice(0, 3);
    else view.wrong = { pay: { says: error.message } };
    view.tick = Date.now();
    render();
    focusHead();
  }

  /* The step after the last press. Everything that is needed is in `choice` and checked; #pay-here is empty and waits for
     the payment step. */
  function startBooking() {
    if (rehearse === "taken") {
      core.next({ lines: lines(), zone: zoneFor(choice.day), scan: 30, count: 3 }).then(function (answer) { refuse({ code: "slot_taken", next: answer.ok ? answer.slots : [] }); });
      return;
    }
    refuse({ code: "not_ready", message: "Online payment isn't connected on this page yet. Text " + core.shop.phoneLabel + " and we'll book you by hand." });
  }
  function startPlan() {
    refuse({ code: "not_ready", message: "Online payment isn't connected on this page yet. Text " + core.shop.phoneLabel + " and we'll start your plan by hand." });
  }

  window.Route = { core: core, choice: choice, view: view, render: render, bookingArgs: bookingArgs, vehicle: vehicle, refuse: refuse, openSheet: openSheet, shutSheet: shutSheet, restore: restore };

  /* ---------- starting ---------- */

  function start() {
    restore();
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
    window.addEventListener("popstate", function (event) { if (!(event.state && event.state.sheet)) shutSheet(true); });
    window.addEventListener("online", function () { online = rehearse !== "offline"; $("offline").hidden = online; known.clear(); begin(); });
    window.addEventListener("offline", function () { online = false; $("offline").hidden = false; render(); });
    $("offline").hidden = online;

    paint();
    coast = window.Coast.make({ box: document.querySelector(".coast__in"), svg: $("map"), list: $("week"), ask: $("ask"), names: $("names") });
    document.querySelector(".coast").classList.add("is-drawn");
    render();
    drawUsual();
    core.on("catalog", function () { known.clear(); paint(); render(); begin(); });
    core.on("booking", function () { known.clear(); begin(); });
    core.ready().then(begin);
  }

  function begin() {
    if (!online) return;
    $("sample").classList.toggle("is-true", core.mode === "demo");
    site.week.map(function (one) { return one.zone; }).concat(NEAR).forEach(function (zone) { askWeek(zone).then(render); });
  }

  start();
})();
