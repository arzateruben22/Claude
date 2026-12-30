/* The page of Pinquito Barbecue Co.

   One plain object, `choice`, holds everything the visitor picked. Every change goes into it, then paint() writes the
   whole pit from it in the same frame. Nothing on the page is a second copy, so nothing from an earlier choice stays.

     choice      people, way, extras, noMeat, date, start, code, and what was typed about the event
     basket      what is on the counter order: { itemId: quantity }

   checkout.js takes over where the money starts: startBooking(request) and startOrder(request). food.js knows how many
   pounds a number of people is. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const engine = window.CoreEngine;
  const Kit = window.CoreKit;
  const byId = function (id) { return document.getElementById(id); };

  const HOLD_AFTER = 400;             // ms a button is held before it repeats
  const HOLD_EVERY = 167;             // then six steps a second
  const REST = 500;                   // ms of quiet before a change is spoken
  const REMEMBER = "last";            // what a returning customer had: { people, way }
  const ME = "me";                    // name, email, phone and address, only after the tick that asks for it

  const choice = {
    people: 40, way: "pickup", extras: [], noMeat: 0,
    date: null, start: null, code: null, gift: null,
    name: "", email: "", phone: "", line1: "", city: "", postal: "", note: ""
  };
  const basket = {};
  const till = { code: null, gift: null };          // the same two for the counter order

  /* In the demo, ?show=<state> puts the page in a state that is hard to reach by hand. The README lists them. */
  const show = core.shop.demo ? new URLSearchParams(location.search).get("show") : null;

  // ---------------------------------------------------------------- small things

  function make(tag, className, words) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (words !== undefined) node.textContent = words;
    return node;
  }

  function button(className, words, press) {
    const node = make("button", className, words);
    node.type = "button";
    node.addEventListener("click", press);
    return node;
  }

  /* Writing the same words again would make a screen reader say them again. */
  function write(node, words) {
    if (node.textContent !== words) node.textContent = words;
  }

  function service(id) {
    return core.shop.services.find(function (one) { return one.id === id; });
  }

  function option(id) {
    return core.shop.options.find(function (one) { return one.id === id; });
  }

  function moment(date, minutes) { return core.time.toMs(date, minutes || 720); }
  function clock(ms) { return core.time.label(ms, "time").replace(":00", ""); }
  function inWords(date, how) {
    return new Intl.DateTimeFormat(core.shop.locale, Object.assign({ timeZone: core.shop.tz }, how)).format(moment(date));
  }
  function monthDay(date) { return inWords(date, { month: "long", day: "numeric" }); }
  function longDay(date) { return inWords(date, { weekday: "long", month: "long", day: "numeric" }); }
  function dateOf(ms) { return core.time.parts(ms).date; }
  function monthOf(date) { return date.slice(0, 7); }
  function addMonths(month, n) {
    const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + n;
    return Math.floor(at / 12) + "-" + String((at % 12) + 1).padStart(2, "0");
  }
  function addDays(date, n) { return engine.time.addDays(date, n); }
  function daysIn(month) { return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(); }

  const list = window.Food.list;

  /* The block for anything that went wrong: the words, then one or two ways out. */
  function trouble(place, words, ways) {
    place.replaceChildren();
    place.hidden = !words;
    if (!words) return;
    place.append(make("p", "", words));
    (ways || []).forEach(function (way) { place.append(button("link", way[0], way[1])); });
  }

  function goTo(id) {
    const place = byId(id);
    place.scrollIntoView({ block: "start" });
    place.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- how much food, what it costs

  /* Cooking there starts at 40. Below that the wish is kept and the price shown is for bringing it. */
  function wayNow() {
    return choice.people < service(choice.way).qty.min ? "delivered" : choice.way;
  }

  function request(more) {
    const asked = Object.assign({}, choice, more);
    const way = more && more.way ? more.way : wayNow();
    const out = { kind: "booking", lines: [{ id: way, qty: asked.people, options: asked.extras.slice() }] };
    if (asked.start) out.slot = { start: asked.start };
    if (asked.code) out.code = asked.code;
    if (asked.gift) out.giftCode = asked.gift;
    return out;
  }

  function price(more) {
    const answer = core.local.quote(request(Object.assign({ start: null, code: null, gift: null }, more)));
    return answer.ok ? answer : null;
  }

  function food() { return window.Food.amount(core.shop, choice); }

  /* A code or a gift card is only known to the shop, so with one of them the total comes from there. Until it has
     answered, the price without them stands, marked `waiting`, and nothing can be paid. */
  function knownTotal(store, wanted, repaint, refused) {
    if (!wanted.code && !wanted.giftCode) return core.local.quote(wanted);
    const key = JSON.stringify(wanted);
    if (store.key === key && store.quote) return store.quote;
    if (store.key !== key) {
      store.key = key;
      store.quote = null;
      core.quote(wanted).then(function (answer) {
        if (store.key !== key) return;
        store.key = answer.ok ? key : "";
        store.quote = answer.ok ? answer : null;
        if (!answer.ok) refused(answer.error);
        repaint();
      });
    }
    const plain = Object.assign({}, wanted);
    delete plain.code;
    delete plain.giftCode;
    return Object.assign({}, core.local.quote(plain), { waiting: true });
  }

  const told = {}, toldOrder = {};
  function eventQuote() {
    return knownTotal(told, request(), function () { paint(true); }, function (error) { codes.booking.refuse(error); });
  }

  function perHead(quote) {
    const line = quote.lines[0];
    const added = line.options.reduce(function (sum, one) { return sum + one.cents; }, 0);
    return { food: line.unitCents - added, added: added };
  }

  // ---------------------------------------------------------------- the pit

  const pit = window.Pit.make(byId("pit"), byId("coals"));
  const plates = byId("count").querySelector(".digits");
  const number = make("input", "number");
  let typing = false;                 // the visitor’s own digits stay as typed until they are done
  let rounded = 0;                    // the number that was rounded up, to say so once
  let spoken = 0;

  function limits() { return service("pickup").qty; }

  function paint(quiet) {
    paintPit(quiet);
    paintTable();
    paintExtras();
    paintEvent();
    if (choice.date && timesFor && timesFor !== wayNow()) askTimes(choice.date);
    if (!quiet) say();
    if (window.Page && window.Page.changed) window.Page.changed();
  }

  function paintPit(quiet) {
    const way = service(wayNow());
    const quote = price();
    const amount = food();
    const each = perHead(quote);
    const total = core.money(quote.subtotalCents);

    if (!typing) number.value = String(choice.people);
    paintNumber();
    number.setAttribute("aria-valuenow", choice.people);
    number.setAttribute("aria-valuetext", choice.people + " people, " + total);

    // The list stands beside the number on a wide page and on the red front on a phone. Only one of them shows.
    const lines = window.Food.lines(core.shop, choice);
    [byId("get"), byId("get-too")].forEach(function (get) {
      while (get.childElementCount > lines.length) get.lastElementChild.remove();
      lines.forEach(function (words, i) { write(get.children[i] || get.appendChild(make("li")), words); });
    });

    const cost = byId("price");
    write(cost, total);
    cost.classList.toggle("is-four", total.length === 6);
    cost.classList.toggle("is-long", total.length > 6 && total.length < 10);
    cost.classList.toggle("is-longer", total.length > 9);
    write(byId("said").firstElementChild, core.money(each.food) + " a head" +
      (each.added ? " plus " + core.money(each.added) + " in extras, " : ", ") + way.said);

    paintLimits();
    paintWays();
    paintCheck();
    pit.load(amount.roasts, quiet);
    byId("nudge").hidden = true;
    clearTimeout(nudgeLater);
    nudgeLater = setTimeout(paintNudge, quiet ? 0 : 200);     // not while the number is still running past it
  }

  /* The figures that were typed, in steel. */
  function paintNumber() {
    byId("count").classList.toggle("is-three", number.value.length > 2);
    window.Pit.plates(plates, number.value);
    pit.number(number.value);
  }

  function paintLimits() {
    const least = choice.people === limits().min, most = choice.people === limits().max;
    byId("less").setAttribute("aria-disabled", String(least));
    byId("more").setAttribute("aria-disabled", String(most));
    const line = byId("limit");
    const now = rounded ? "rounded" : least ? "least" : most ? "most" : "";
    line.hidden = !now;
    byId("type").hidden = !!now;
    if (now === line.dataset.now && !rounded) return;
    line.dataset.now = now;
    line.replaceChildren();
    if (now === "rounded") line.append("We cook in fives, so " + choice.people + ".");
    if (now === "least") line.append("Fewer than " + limits().min + "? The counter has ", link("trays for six", "#counter"), ".");
    if (now === "most") line.append("More than " + limits().max + "? ", link("Call", "tel:" + core.shop.phone), " and we’ll plan it.");
  }

  function link(words, to) {
    const node = make("a", "", words);
    node.href = to;
    return node;
  }

  /* The two ways that are not chosen. The rows are kept while the way stays the same, so a press is never cut off. */
  function paintWays() {
    const rows = byId("ways"), chosen = wayNow();
    if (rows.dataset.not !== chosen) {
      rows.dataset.not = chosen;
      rows.replaceChildren();
      core.shop.services.forEach(function (one) {
        if (one.id === chosen || one.hidden) return;
        const row = make("li"), press = button("way", "", function () { chooseWay(one.id); });
        press.dataset.way = one.id;
        press.append(make("span", "", one.name), make("span"));
        row.append(press);
        rows.append(row);
      });
    }
    rows.querySelectorAll("button").forEach(function (press) {
      const one = service(press.dataset.way);
      const quote = choice.people >= one.qty.min ? price({ way: one.id }) : null;
      write(press.lastElementChild, quote ? core.money(perHead(quote).food) + " a head" : "from " + one.qty.min + " people");
    });

    const how = byId("how");
    how.hidden = !choice.touchedWay;
    write(how, service(chosen).desc);

    if (choice.way !== chosen) {
      const least = service(choice.way).qty.min;
      tellPit("We cook on site for " + least + " or more. For " + choice.people + " we can bring it.",
        [["Back to " + least, function () { setPeople(least); }]]);
    } else if (byId("pit-trouble").dataset.for !== choice.people + chosen) tellPit("");
  }

  function tellPit(words, ways) {
    const place = byId("pit-trouble"), now = choice.people + wayNow();
    if (words && place.dataset.for === now && !place.hidden) return;
    place.dataset.for = now;
    trouble(place, words, ways);
  }

  function chooseWay(id) {
    const wanted = service(id);
    if (choice.people < wanted.qty.min) {
      const bring = price({ way: "delivered" }), there = price({ way: id, people: wanted.qty.min });
      const ways = [["Make it " + wanted.qty.min + ", " + core.money(there.subtotalCents), function () { choice.touchedWay = true; choice.way = id; setPeople(wanted.qty.min); }]];
      if (wayNow() !== "delivered") ways.unshift([service("delivered").name + ", " + core.money(bring.subtotalCents), function () { chooseWay("delivered"); }]);
      byId("pit-trouble").dataset.for = "";
      tellPit("We cook on site for " + wanted.qty.min + " or more. For " + choice.people + " we can bring it.", ways);
      return;
    }
    const from = byId("ways").querySelector("[data-way='" + id + "']"), before = wayNow();
    const hadFocus = from === document.activeElement;
    Kit.swap(function () {
      choice.way = id;
      choice.touchedWay = true;
      paint();
      if (hadFocus) byId("check").focus({ preventScroll: true });
    }, [
      ["chosen-way", from, function () { return byId("said").firstElementChild; }],
      ["other-way", byId("said").firstElementChild, function () { return byId("ways").querySelector("[data-way='" + before + "']"); }],
      ["date-button", byId("check"), byId("check")]             // named so the words slide under it, not over
    ]);
  }

  /* Where the next price step makes more food cost less, say so. */
  let nudgeLater = 0;
  function paintNudge() {
    const place = byId("nudge"), way = service(wayNow()), now = price();
    const step = (way.tiers || []).map(function (one) { return one[0]; }).find(function (from) { return from > choice.people; });
    const next = step ? price({ people: step }) : null;
    place.hidden = !next || next.subtotalCents >= now.subtotalCents;
    if (place.hidden) return;
    place.replaceChildren(
      make("p", "", step + " people is " + core.money(next.subtotalCents) + ". That’s " + core.money(now.subtotalCents - next.subtotalCents) + " less than " + choice.people + "."),
      button("link", "Make it " + step, function () { setPeople(step); byId("check").focus({ preventScroll: true }); }));
  }

  function paintLast() {
    const last = core.recall(REMEMBER) || (show === "last" ? { people: 60, way: "delivered" } : null), place = byId("last");
    place.hidden = !last || !service(last.way) || choice.people === last.people && choice.way === last.way;
    if (place.hidden) return;
    place.replaceChildren(
      make("p", "", "Last time: " + last.people + " people, " + service(last.way).was + "."),
      button("link", "Same again", function () {
        choice.way = last.way;
        choice.touchedWay = true;
        setPeople(last.people);
        place.hidden = true;
        byId("check").focus({ preventScroll: true });
      }));
  }

  /* At the foot of the page the question is asked again. The answer goes to the number at the top, where the price is. */
  document.querySelectorAll("[data-heads]").forEach(function (one) {
    one.addEventListener("click", function () {
      setPeople(Number(one.dataset.heads));
      byId("pit").scrollIntoView();
      byId("check").focus({ preventScroll: true });
    });
  });

  function setPeople(people) {
    choice.people = Math.min(limits().max, Math.max(limits().min, people));
    choice.noMeat = Math.min(choice.noMeat, choice.people);
    rounded = 0;
    paint();
  }

  function stepBy(n) {
    typing = false;
    const next = Math.min(limits().max, Math.max(limits().min, choice.people + n));
    if (next !== choice.people) setPeople(next);
  }

  /* A press counts at once, on the way down. Held, it repeats. A keyboard or a screen reader sends a click alone. */
  function holdable(node, n) {
    let timer = 0, wasPress = false;
    function stop() { clearTimeout(timer); timer = 0; }
    function again() { stepBy(n); timer = setTimeout(again, HOLD_EVERY); }
    node.addEventListener("pointerdown", function (event) {
      if (event.button) return;
      wasPress = true;
      stepBy(n);
      stop();
      timer = setTimeout(again, HOLD_AFTER);
    });
    ["pointerup", "pointercancel", "pointerleave", "blur"].forEach(function (name) { node.addEventListener(name, stop); });
    window.addEventListener("blur", stop);
    node.addEventListener("contextmenu", function (event) { event.preventDefault(); });
    node.addEventListener("click", function () { if (!wasPress) stepBy(n); wasPress = false; });
  }

  function startNumber() {
    Object.assign(number, { type: "text", inputMode: "numeric", autocomplete: "off", maxLength: 3, enterKeyHint: "done", id: "people" });
    number.setAttribute("role", "spinbutton");
    number.setAttribute("aria-label", "People");
    number.setAttribute("aria-valuemin", limits().min);
    number.setAttribute("aria-valuemax", limits().max);
    byId("count").replaceChildren(plates, number);

    number.addEventListener("focus", function () { number.select(); });
    number.addEventListener("input", function () {
      typing = true;
      number.value = number.value.replace(/\D/g, "");
      paintNumber();
      const typed = Number(number.value), next = Math.ceil(typed / 5) * 5;
      if (typed >= limits().min && typed <= limits().max && next !== choice.people) setPeople(next);
    });
    number.addEventListener("blur", finish);
    number.addEventListener("keydown", function (event) {
      const jump = { ArrowUp: 5, ArrowDown: -5, PageUp: 25, PageDown: -25, Home: -1000, End: 1000 }[event.key];
      if (event.key === "Enter") { finish(); number.blur(); }
      if (!jump) return;
      event.preventDefault();
      stepBy(jump);
      number.select();
    });

    function finish() {
      if (!typing) return;
      typing = false;
      const typed = Number(number.value);
      if (typed) {
        setPeople(Math.ceil(typed / 5) * 5);
        if (typed % 5 && typed > limits().min && typed < limits().max) rounded = typed;
      }
      paint();
    }
  }

  function say() {
    clearTimeout(spoken);
    spoken = setTimeout(function () {
      const amount = food();
      write(byId("aloud"), choice.people + " people. " + amount.pounds + " pounds of tri-tip, " + amount.chicken + " pieces of chicken. " +
        core.money(price().subtotalCents) + ", " + service(wayNow()).said + ".");
    }, REST);
  }

  // ---------------------------------------------------------------- the date

  const months = {};                  // "2027-01" -> { "2027-01-02": { open, left, reason } }, or null while it is asked
  let month = null, asked = 0;

  function paintCheck() {
    const quote = choice.start ? eventQuote() : null;
    const words = quote && quote.ok ? "Hold " + monthDay(choice.date) + (quote.dueNowCents ? ", pay " + core.money(quote.dueNowCents) : "") : "Check your date";
    [byId("check"), byId("hold")].forEach(function (node) { write(node, words); });
    byId("check").href = choice.start ? "#event" : "#date";
    byId("hold").hidden = !choice.start;
  }

  async function openDate() {
    const place = byId("booking");
    if (place.hidden) {
      place.hidden = false;
      byId("date").classList.add("opens");
    }
    goTo("date");
    if (!month) await firstMonth();
  }

  function fullMonth() { return monthOf(addDays(core.time.today(), service("pickup").leadDays)); }

  async function askMonth(which) {
    const today = core.time.today();
    const from = which + "-01" < today ? today : which + "-01";
    const answer = show === "error" || show === "offline"
      ? { ok: false, error: { code: "server" } }
      : await core.days({ lines: request().lines, from: from, count: daysIn(which) - Number(from.slice(8)) + 1 });
    if (!answer.ok) return answer;
    const days = {};
    answer.days.forEach(function (day) {
      days[day.date] = show === "full" && day.open && which === fullMonth() ? { date: day.date, open: false, left: 0, reason: "full" } : day;
    });
    months[which] = days;
    return answer;
  }

  /* Opens on the first month that has a day to give. This month is often too close already. */
  async function firstMonth() {
    month = monthOf(core.time.today());
    paintMonth();
    const first = await firstOpen(month);
    if (!byId("date-trouble").hidden) return;
    if (show === "full" || !first) return turnTo(show === "full" ? fullMonth() : month);
    month = monthOf(first);
    paintMonth();
    paintSaturdays();
  }

  /* What most people come for, beside the month where there is room for it: the next Saturdays with a job to give. */
  async function paintSaturdays() {
    const place = byId("soon"), found = [];
    for (let n = 0; n < 3 && found.length < 5; n += 1) {
      const which = addMonths(month, n);
      if (!months[which] && !(await askMonth(which)).ok) break;
      Object.values(months[which]).forEach(function (day) {
        if (day.open && found.length < 5 && core.time.parts(moment(day.date)).dow === 6) found.push(day);
      });
    }
    place.hidden = !found.length;
    write(byId("soon-title"), "The next open Saturdays");
    byId("soon-list").replaceChildren();
    found.forEach(function (day) {
      const row = make("li"), press = button("", "", function () { turnTo(monthOf(day.date)); pickDay(day.date); });
      press.append(make("span", "", monthDay(day.date)), make("span", "", day.left === 1 ? "one job left" : "no jobs yet"));
      row.append(press);
      byId("soon-list").append(row);
    });
  }

  async function firstOpen(from) {
    for (let n = 0; n < 4; n += 1) {
      const which = addMonths(from, n);
      if (!months[which]) {
        const answer = await askMonth(which);
        if (!answer.ok) { noAnswer(answer.error); return null; }
      }
      const days = months[which];
      const first = Object.keys(days).find(function (date) { return days[date].open; });
      if (first) return first;
    }
    return null;
  }

  function noAnswer(error) {
    const isOffline = show === "offline" || navigator.onLine === false;
    trouble(byId("date-trouble"),
      isOffline ? "You’re offline. The price is right, but we can’t check dates." : "We couldn’t check the dates just now. " + (error && error.code === "rate_limited" ? "Wait a minute, then try again." : "Try again, or call " + core.shop.phoneLabel + "."),
      [["Try again", function () { trouble(byId("date-trouble"), ""); turnTo(month); }]]);
  }

  async function turnTo(which) {
    const turn = asked += 1;
    month = which;
    trouble(byId("date-trouble"), "");
    paintMonth();
    if (!months[which]) {
      const answer = await askMonth(which);
      if (turn !== asked) return;
      if (!answer.ok) return noAnswer(answer.error);
      paintMonth();
    }
    if (Object.values(months[which]).some(function (day) { return day.open; })) return;
    const first = await firstOpen(addMonths(which, 1));
    if (turn !== asked) return;
    trouble(byId("date-trouble"), "Nothing open in " + inWords(which + "-01", { month: "long" }) + "." + (first ? " " + monthDay(first) + " is the first." : " Call " + core.shop.phoneLabel + " and we’ll look with you."),
      first ? [["Go to " + monthDay(first), function () { turnTo(monthOf(first)).then(function () { dayButton(first).focus(); }); }]] : []);
  }

  function dayButton(date) { return byId("month").querySelector("[data-date='" + date + "']"); }

  function paintMonth() {
    const grid = byId("month"), today = core.time.today(), days = months[month] || {};
    const had = grid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    write(byId("month-name"), inWords(month + "-01", { month: "long", year: "numeric" }));
    byId("month-back").setAttribute("aria-disabled", String(month <= monthOf(today)));
    byId("month-on").setAttribute("aria-disabled", String(month >= monthOf(addDays(today, core.shop.booking.horizonDays))));

    const names = make("div", "week names");
    names.setAttribute("role", "row");
    for (let n = 0; n < 7; n += 1) {
      const name = make("span", "", inWords("2027-01-0" + (3 + n), { weekday: "short" }));     // the 3rd was a Sunday
      name.setAttribute("role", "columnheader");
      names.append(name);
    }
    grid.replaceChildren(names);

    const blanks = core.time.parts(moment(month + "-01")).dow;
    let week = null;
    for (let n = 1 - blanks; n <= daysIn(month); n += 1) {
      if ((n + blanks - 1) % 7 === 0) {
        week = make("div", "week");
        week.setAttribute("role", "row");
        grid.append(week);
      }
      const cell = make("div");
      cell.setAttribute("role", "gridcell");
      if (n > 0) cell.append(dayCell(month + "-" + String(n).padStart(2, "0"), today, days));
      week.append(cell);
    }
    const start = dayButton(had) || dayButton(choice.date) || grid.querySelector(".day:not(.off)") || grid.querySelector(".day");
    start.tabIndex = 0;
    if (had) start.focus({ preventScroll: true });
  }

  function dayCell(date, today, days) {
    const day = days[date], node = button("day", String(Number(date.slice(8))), function () { pickDay(date); });
    const total = service("pickup").perDay;
    const why = date < today ? "past" : day && !day.open ? day.reason : "";
    node.dataset.date = date;
    node.tabIndex = -1;
    node.classList.toggle("off", !!why);
    node.classList.toggle("closed", why === "closed");
    node.classList.toggle("unknown", !why && !day);
    node.classList.toggle("picked", date === choice.date);
    if (why) node.setAttribute("aria-disabled", "true");
    node.setAttribute("aria-pressed", String(date === choice.date));
    if (day && (day.open || why === "full")) {
      const jobs = make("span", "jobs");
      for (let n = 0; n < total; n += 1) jobs.append(make("i", n < total - day.left ? "gone" : ""));
      node.append(jobs);
    }
    node.setAttribute("aria-label", longDay(date) + (day && day.open ? ", " + day.left + " of " + total + " jobs open" : why === "full" ? ", full" : why === "closed" ? ", closed" : why === "too_soon" ? ", too soon" : ""));
    return node;
  }

  function moveInMonth(event) {
    const from = event.target.dataset && event.target.dataset.date;
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!from || (!by && !["Home", "End", "PageUp", "PageDown"].includes(event.key))) return;
    event.preventDefault();
    let to = from;
    if (by) to = addDays(from, by);
    if (event.key === "Home") to = month + "-01";
    if (event.key === "End") to = month + "-" + daysIn(month);
    if (event.key === "PageUp" || event.key === "PageDown") {
      const other = addMonths(month, event.key === "PageUp" ? -1 : 1);
      to = other + "-" + String(Math.min(Number(from.slice(8)), daysIn(other))).padStart(2, "0");
    }
    if (monthOf(to) !== month) {
      if (monthOf(to) < monthOf(core.time.today())) return;
      turnTo(monthOf(to));
    }
    byId("month").querySelectorAll("[tabindex='0']").forEach(function (node) { node.tabIndex = -1; });
    dayButton(to).tabIndex = 0;
    dayButton(to).focus();
  }

  function pickDay(date) {
    const day = (months[month] || {})[date], place = byId("date-trouble");
    if (date < core.time.today()) return;
    if (!day) { if (!byId("date-trouble").hidden) turnTo(month); return; }
    if (!day.open) {
      const call = "call " + core.shop.phoneLabel + ".";
      if (day.reason === "too_soon") return trouble(place, "We need " + service("pickup").leadDays + " days. For anything sooner, " + call);
      if (day.reason === "full") return dayIsFull(date, fullWords(date));
      return trouble(place, day.reason === "closed" ? "We’re closed on " + longDay(date) + "." : "We can’t take " + monthDay(date) + " yet. For that one, " + call);
    }
    trouble(place, "");
    if (choice.date !== date) { choice.date = date; choice.start = null; }
    paintMonth();
    paint(true);
    askTimes(date);
  }

  function dayIsFull(date, words) {
    trouble(byId("date-trouble"), words, near(date).map(function (one) { return [monthDay(one), function () { turnTo(monthOf(one)); pickDay(one); }]; })
      .concat([["Email me if " + monthDay(date) + " opens", function () { window.Page.waitFor(date); }]]));
  }

  /* The closest open day on each side. */
  function near(date) {
    const open = Object.values(Object.assign({}, months[addMonths(monthOf(date), -1)], months[monthOf(date)], months[addMonths(monthOf(date), 1)]))
      .filter(function (day) { return day.open; }).map(function (day) { return day.date; }).sort();
    return [open.filter(function (one) { return one < date; }).pop(), open.find(function (one) { return one > date; })].filter(Boolean);
  }

  function fullWords(date) {
    const open = near(date).map(monthDay);
    return monthDay(date) + " is full." + (open.length ? " " + list(open) + (open.length > 1 ? " are open." : " is open.") : "");
  }

  let timesFor = null;                // the way of serving the times on the page are for
  async function askTimes(date) {
    if (choice.date !== date) return;                          // it filled while the month was being asked again
    const place = byId("times");
    timesFor = wayNow();
    const wasHidden = place.hidden;
    place.hidden = false;
    write(byId("day-name"), longDay(date));
    write(byId("time-ask"), wayNow() === "pickup" ? "What time will you pick it up?" : "What time do people eat?");
    const answer = await core.slots({ lines: request().lines, date: date });
    if (choice.date !== date) return;
    if (!answer.ok) return noAnswer(answer.error);
    if (!answer.slots.length) {
      const wasTyping = !!choice.start;
      delete months[monthOf(date)];
      choice.date = choice.start = null;
      place.hidden = true;
      paint(true);
      await turnTo(month);
      dayIsFull(date, monthDay(date) + " just filled." + fullWords(date).split("is full.")[1]);
      if (wasTyping) byId("date-trouble").scrollIntoView({ block: "center" });
      return;
    }
    if (choice.start && !answer.slots.some(function (slot) { return slot.start === choice.start; })) {
      const lost = clock(choice.start);
      choice.start = null;
      paint(true);
      trouble(byId("date-trouble"), lost + " on " + monthDay(date) + " doesn’t work for this any more. Pick another time.");
      byId("date-trouble").scrollIntoView({ block: "center" });
    }
    paintTimes(answer.slots);
    if (wasHidden) place.scrollIntoView({ block: "nearest" });
  }

  let slots = [];
  function paintTimes(found) {
    slots = found || slots;
    const place = byId("time-list");
    place.style.setProperty("--half", Math.ceil(slots.length / 2));
    place.replaceChildren();
    slots.forEach(function (slot) {
      const node = button("time", clock(slot.start), function () { pickTime(slot.start); });
      node.setAttribute("aria-pressed", String(slot.start === choice.start));
      place.append(node);
    });
  }

  function pickTime(start) {
    choice.start = start;
    byId("time-list").querySelectorAll("button").forEach(function (node, i) { node.setAttribute("aria-pressed", String(slots[i].start === start)); });
    if (byId("after").hidden) {
      byId("after").hidden = false;
      byId("after").classList.add("opens");
    }
    paint(true);
  }

  /* Someone else took the date while this page was open: from another tab, or from the answer to startBooking. */
  function dateGone() {
    const date = choice.date;
    Object.keys(months).forEach(function (which) { delete months[which]; });
    if (!month) return;
    if (date) return turnTo(month).then(function () { askTimes(date); });
    // Nothing is picked: the squares are drawn again, and what stands above them ("June 12 just filled") stays.
    const which = month;
    askMonth(which).then(function (answer) { if (answer.ok && month === which) paintMonth(); });
  }

  // ---------------------------------------------------------------- adding to it, the event, the money

  function paintExtras() {
    const rows = byId("extra-list");
    if (!rows.childElementCount) {
      service("pickup").options.forEach(function (id) {
        const row = make("li"), press = button("extra", "", function () {
          choice.extras = choice.extras.includes(id) ? choice.extras.filter(function (one) { return one !== id; }) : choice.extras.concat(id);
          paint();
        });
        press.dataset.id = id;
        press.append(make("b"), make("span", "more"), make("span", "more"), make("span", "do"));
        row.append(press);
        rows.append(row);
      });
    }
    rows.querySelectorAll("button").forEach(function (press) {
      const one = option(press.dataset.id), isOn = choice.extras.includes(one.id);
      const cost = "+" + core.money(one.priceCents) + " a head, " + core.money(one.priceCents * choice.people) + " for " + choice.people;
      write(press.children[0], one.name);
      write(press.children[1], one.desc || "");
      write(press.children[2], cost);
      write(press.children[3], isOn ? "Take off" : "Add");
      press.setAttribute("aria-pressed", String(isOn));
      press.parentElement.classList.toggle("is-chosen", isOn);
    });
  }

  function paintEvent() {
    if (!choice.start) { byId("after").hidden = true; return paintDays(null); }
    const quote = eventQuote();
    if (!quote.ok) return trouble(byId("event-trouble"), quote.error.message);
    const way = service(wayNow());
    write(byId("event-what"), "Barbecue for " + choice.people + " on " + longDay(choice.date) + " at " + clock(choice.start) + ", " + way.title + ".");
    byId("where").hidden = !way.address;
    way.questions.forEach(function (one) { if (byId(one.id + "-label")) write(byId(one.id + "-label"), one.label); });
    if (!way.address) checkZip();

    const amount = food();
    write(byId("no-meat-more"), choice.noMeat
      ? "Portobellos and peppers for " + choice.noMeat + ", same price. Then it’s " + amount.pounds + "\u00a0lb of tri-\u2060tip and " + amount.chicken + " pieces of chicken."
      : "We grill portobellos and peppers for them, same price, and cook less tri-tip.");

    paintMoney(quote);
    write(byId("commit"), quote.waiting ? "One moment" : quote.dueNowCents ? "Go on to pay " + core.money(quote.dueNowCents)
      : quote.policy.needsCard && quote.dueLaterCents ? "Go on to save a card" : "Hold " + monthDay(choice.date));
    codes.booking.paint(quote);
    paintDays(quote);
  }

  function sum(place, words, amount, className) {
    const row = make("div", className);
    row.append(make("dt", "", words), make("dd", "", amount));
    place.append(row);
  }

  function paintMoney(quote) {
    const place = byId("sums"), line = quote.lines[0], exact = core.moneyExact;
    place.replaceChildren();
    sum(place, "Food, " + choice.people + " at " + core.money(perHead(quote).food), exact(perHead(quote).food * choice.people));
    line.options.forEach(function (one) { sum(place, one.name + ", " + choice.people + " at " + core.money(one.cents), exact(one.cents * choice.people)); });
    if (quote.discountCents) sum(place, quote.discountCode ? "Code " + quote.discountCode : quote.discountLabel || "Discount", "-" + exact(quote.discountCents));
    if (quote.taxCents) sum(place, "Tax", exact(quote.taxCents));
    sum(place, "Total", exact(quote.totalCents), "strong");
    if (quote.giftCents) sum(place, "From the gift card", "-" + exact(quote.giftCents));
    sum(place, quote.dueLaterCents ? "Today, to hold the date" : "Today", exact(quote.dueNowCents), "now");
    if (quote.dueLaterCents) sum(place, quote.balanceAt ? monthDay(dateOf(quote.balanceAt)) + ", same card" : "On the day", exact(quote.dueLaterCents));

    const terms = byId("terms"), said = quote.policy.sentences;
    terms.replaceChildren();
    [said.now, said.later, said.cancel, quote.policy.type === "deposit" ? "We keep it then because we’ve turned other jobs away." : null]
      .forEach(function (words) { if (words) terms.append(make("p", "", words)); });
  }

  /* "How a job goes" names the real days once a date is picked. */
  function paintDays(quote) {
    const day = function (ms) { return monthDay(dateOf(ms)); };
    const plain = byId("job").dataset;
    [1, 2, 3, 4].forEach(function (n) { if (!plain["day" + n]) plain["day" + n] = byId("day-" + n).textContent; });
    write(byId("day-2"), quote && quote.policy.cancelBy ? "Until " + day(quote.policy.cancelBy) : plain.day2);
    write(byId("day-3"), quote && quote.balanceAt ? day(quote.balanceAt) : plain.day3);
    write(byId("day-4"), quote ? monthDay(choice.date) : plain.day4);
  }

  // ---- the form

  function wrong(id, words, more) {
    const input = byId(id), field = input.closest(".field"), place = input.closest(".pair") || field;
    const old = byId(id + "-wrong");
    if (old) old.remove();
    field.classList.toggle("is-wrong", !!words);
    input.toggleAttribute("aria-invalid", !!words);
    input.removeAttribute("aria-errormessage");
    if (!words) return;
    const line = make("div", "wrong");
    line.id = id + "-wrong";
    line.append(make("p", "", words));
    if (more) line.append(button("link", more[0], more[1]));
    input.setAttribute("aria-errormessage", line.id);
    place.append(line);
  }

  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function checkZip() {
    const zip = choice.postal.trim(), way = service(wayNow());
    if (!way.address || zip.length < 5) { wrong("f-postal", ""); return !way.address; }
    if (engine.zoneFor(core.shop, zip)) { wrong("f-postal", ""); return true; }
    const pickup = price({ way: "pickup" });
    wrong("f-postal", zip + " is past our 15 miles. You can pick it up, or call and we’ll see.", ["Pick it up, " + core.money(pickup.subtotalCents), function () {
      choice.way = "pickup";
      paint();
      byId("f-line1").value = byId("f-city").value = byId("f-postal").value = "";
      choice.line1 = choice.city = choice.postal = "";
      goTo("event");
    }]);
    return false;
  }

  /* -> the id of the first field that needs something, or null */
  function checkEvent() {
    const way = service(wayNow());
    const needs = [
      ["f-name", !choice.name && "We need a name for the order."],
      ["f-email", !EMAIL.test(choice.email) && (choice.email ? "Please check this email address." : "The confirmation goes here.")],
      ["f-phone", choice.phone.replace(/\D/g, "").length < 7 && "We call this number on the day if we can’t find you."],
      ["f-line1", way.address && !choice.line1 && "Where should we bring it?"],
      ["f-city", way.address && !choice.city && "Which city?"],
      ["f-postal", way.address && choice.postal.length < 5 && "Five digits, so we can check the distance."]
    ];
    let first = null;
    needs.forEach(function (one) {
      if (one[0] === "f-postal" && !one[1]) { if (!checkZip()) first = first || one[0]; return; }
      wrong(one[0], one[1] || "");
      if (one[1]) first = first || one[0];
    });
    return first;
  }

  /* One field takes a code or a gift card. The core knows which it is. holder keeps what counts, { code, gift }.
     wanted(more): the request with `more` in it. */
  function codeField(id, holder, wanted, repaint) {
    const input = byId(id), press = byId(id + "-use"), box = input.closest(".code");
    const said = box.appendChild(make("p", "said-back"));
    const used = box.parentElement.insertBefore(make("ul", "used"), box);
    said.setAttribute("role", "status");
    let busy = false;

    async function use() {
      const typed = input.value.trim().toUpperCase();
      write(said, "");
      if (!typed || busy) return;
      busy = true;
      write(press, "One moment");
      let kind = "code", answer = await core.quote(wanted({ code: typed }));
      if (!answer.ok && answer.error.code === "code_invalid") {
        const asGift = await core.quote(wanted({ gift: typed }));
        if (asGift.ok || asGift.error.code !== "gift_invalid") { kind = "gift"; answer = asGift; }
      }
      busy = false;
      write(press, "Use it");
      if (!answer.ok) return write(said, answer.error.message);
      if (!(kind === "gift" ? answer.giftCents : answer.discountCents)) return write(said, "That takes nothing off this order.");
      holder[kind] = typed;
      input.value = "";
      write(said, kind === "gift" ? "That gift card works. It is in the sums above." : "That code works. It is in the sums above.");
      repaint();
    }

    press.addEventListener("click", use);
    input.addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); use(); } });

    function paintUsed() {
      const now = [["code", "Code "], ["gift", "Gift card "]].filter(function (one) { return holder[one[0]]; });
      const key = JSON.stringify([holder.code, holder.gift]);
      if (used.dataset.now === key) return;
      used.dataset.now = key;
      used.replaceChildren();
      now.forEach(function (one) {
        const row = make("li"), off = button("link", "Take it off", function () {
          holder[one[0]] = null;
          write(said, "");
          repaint();
          box.open = true;
          input.focus({ preventScroll: true });
        });
        row.append(make("span", "", one[1] + (one[0] === "gift" ? "ending " + holder.gift.slice(-4) : holder.code)), off);
        used.append(row);
      });
    }

    return {
      paint: paintUsed,
      /* It worked before and does not now: spent elsewhere, ended, or the order is too small for it. */
      refuse: function (error) {
        const kind = /gift/.test(error.code + error.field) ? "gift" : "code";
        if (!holder[kind]) return;
        holder[kind] = null;
        box.open = true;
        write(said, error.message);
      }
    };
  }

  const codes = {};

  /* ---- remembering who it is, on this device, only when ticked */

  const WHO = ["name", "email", "phone", "line1", "city", "postal"];

  function fillMe() {
    const me = core.recall(ME);
    if (!me) return;
    WHO.forEach(function (key) { if (me[key] && !byId("f-" + key).value) byId("f-" + key).value = me[key]; });
    ["name", "email"].forEach(function (key) { if (me[key]) byId("o-" + key).value = me[key]; });
    byId("f-keep").checked = byId("o-keep").checked = true;
  }

  function keepMe(isTicked, who) {
    core.remember(ME, isTicked ? Object.assign({}, core.recall(ME), who) : null, { personal: true });
  }

  function startEvent() {
    codes.booking = codeField("f-code", choice, function (more) { return request(more); }, function () { paint(true); });
    fillMe();
    WHO.concat("note").forEach(function (key) {
      const input = byId("f-" + key);
      choice[key] = input.value.trim();                      // the browser may have filled it in
      input.addEventListener("input", function () {
        choice[key] = input.value.trim();
        if (input.hasAttribute("aria-invalid")) wrong(input.id, "");
      });
    });
    byId("f-postal").addEventListener("input", checkZip);
    byId("f-no-meat").addEventListener("input", function (event) {
      const typed = Number(event.target.value.replace(/\D/g, "")) || 0;
      choice.noMeat = Math.min(choice.people, typed);
      if (event.target.value && String(choice.noMeat) !== event.target.value) event.target.value = typed ? choice.noMeat : event.target.value.replace(/\D/g, "");
      paint();
    });
    byId("f-agree").addEventListener("change", function () { trouble(byId("event-trouble"), ""); });
    byId("form").addEventListener("submit", function (event) {
      event.preventDefault();
      trouble(byId("event-trouble"), "");
      const first = checkEvent();
      if (first) return byId(first).focus();
      if (!byId("f-agree").checked) {
        trouble(byId("event-trouble"), "Please tick that you’ve read the cancellation terms.");
        return byId("f-agree").focus();
      }
      if (eventQuote().waiting) return;
      window.startBooking(bookingRequest());
    });
  }

  /* Everything core.book.start wants, from the choice as it is now. */
  function bookingRequest() {
    const way = service(wayNow()), now = request();
    const answers = {};
    if (choice.noMeat) answers["no-meat"] = choice.noMeat;
    if (choice.note) answers.note = choice.note;
    return {
      lines: now.lines, slot: { start: choice.start }, code: choice.code || undefined, giftCode: choice.gift || undefined,
      address: way.address ? { line1: choice.line1, city: choice.city, region: core.shop.address.region, postal: choice.postal } : undefined,
      postal: way.address ? choice.postal : undefined,
      client: { name: choice.name, email: choice.email, phone: choice.phone },
      answers: answers, agreed: true
    };
  }

  // ---------------------------------------------------------------- all the prices

  function priceTable() {
    document.querySelectorAll("#table [data-set]").forEach(function (cell) {
      const way = cell.dataset.set.split(" ")[0], people = Number(cell.dataset.set.split(" ")[1]);
      let press = cell.querySelector("button");
      if (!press) {
        press = button("", "", function () {
          choice.way = way;
          choice.touchedWay = true;
          setPeople(people);
          byId("pit").scrollIntoView({ block: "start" });
          byId("check").focus({ preventScroll: true });
        });
        cell.replaceChildren(press);
      }
      const total = core.local.quote({ kind: "booking", lines: [{ id: way, qty: people, options: [] }] });
      write(press, core.money(total.subtotalCents));
      press.setAttribute("aria-label", core.money(total.subtotalCents) + ", " + people + " people, " + service(way).name.toLowerCase());
    });
  }

  function paintTable() {
    const now = wayNow() + " " + choice.people;
    document.querySelectorAll("#table [data-set]").forEach(function (cell) {
      cell.firstElementChild.setAttribute("aria-pressed", String(cell.dataset.set === now));
    });
  }

  /* The other prices written in the page. They change only when the owner changes them. */
  function paintFacts() {
    priceTable();
    const rows = Array.from(document.querySelectorAll("#table tr.tier"));
    const froms = service("pickup").tiers.map(function (one) { return one[0]; });
    rows.forEach(function (row, i) {
      core.shop.services.forEach(function (one, n) {
        const tier = (one.tiers || []).filter(function (step) { return step[0] <= froms[i]; }).pop();
        write(row.cells[n + 1], tier && froms[i] >= one.qty.min ? core.money(tier[1]) + " a head" : "from " + one.qty.min);
      });
    });
    document.querySelectorAll("#extra-prices li").forEach(function (row, i) {
      const one = core.shop.options[i];
      row.hidden = !one;
      if (!one) return;
      write(row.querySelector("h4"), one.name);
      write(row.querySelector(".cost"), core.money(one.priceCents) + " a head");
    });
    engine.week(core.shop).forEach(function (day, i) { write(byId("hours").children[i].lastElementChild, day.text); });
    const order = engine.week(Object.assign({}, core.shop, { hours: core.shop.order.hours })).filter(function (day) { return day.ranges.length; });
    order.push(order.shift());                                // Friday, Saturday, then Sunday
    byId("order-hours").replaceChildren();
    order.forEach(function (day) { sum(byId("order-hours"), day.name, day.text); });
    const jobs = service("pickup").perDay;
    write(byId("two-jobs"), "We take " + (jobs === 2 ? "two" : jobs) + " jobs a day. A filled square is one that’s gone.");
  }

  function paintOpen() {
    const today = core.time.parts(core.time.now()).dow;
    Array.from(byId("hours").children).forEach(function (row, i) { row.classList.toggle("is-today", i === today); });
    byId("open-now").hidden = false;
    write(byId("open-now"), core.open().label.replace(/\.?$/, "."));
  }

  // ---------------------------------------------------------------- the counter

  let stock = {}, counter = { ready: false };        // counter: { ready, isOpen, words }

  function orderLines() {
    return Object.keys(basket).map(function (id) { return { id: id, qty: basket[id] }; });
  }

  function dayAt(ms) {
    return (dateOf(ms) === core.time.today() ? "today" : inWords(dateOf(ms), { weekday: "long" })) + " at " + clock(ms);
  }

  async function askCounter() {
    const answer = await core.pickup({ lines: orderLines().length ? orderLines() : [{ id: "tritip-plate", qty: 1 }] });
    // Closed right now is not closed to orders: the times after it opens come with the refusal.
    const slots = show === "closed" ? [] : (answer.ok ? answer.slots : answer.error.slots) || [];
    const at = answer.ok ? null : answer.error.opensAt;
    counter = { ready: true, isOpen: slots.length > 0, slots: slots, words: "" };
    if (slots.length && !answer.ok) counter.words = "The window is closed now. Order ahead and pick it up from " + dayAt(slots[0].start) + ".";
    if (!slots.length) {
      const from = at ? addDays(dateOf(at), -core.shop.order.aheadDays) : null;
      counter.words = "The counter is closed" + (at ? " until " + longDay(dateOf(at)) + " at " + clock(at) + "." +
        (from > core.time.today() ? " You can order ahead from " + longDay(from) + "." : "") : " right now.");
    }
    paintCounter();
  }

  function paintCounter() {
    write(byId("counter-now"), counter.words || "");
    byId("counter-now").hidden = !counter.words;
    document.querySelectorAll("#items li").forEach(function (row) {
      const item = core.shop.items.find(function (one) { return one.id === row.dataset.item; }), act = row.querySelector(".act");
      row.hidden = !item || item.hidden;
      if (row.hidden) return;
      write(row.querySelector(".cost"), core.money(item.priceCents));
      const isOut = show === "soldout" ? item.id === "tritip-lb" || item.id === "beans-quart" : (stock[item.id] || {}).soldOut;
      const has = basket[item.id] || 0;
      const state = !counter.ready ? "wait" : isOut ? "out" : !counter.isOpen || item.sell === false ? "closed" : has ? "many" : "add";
      row.classList.toggle("is-chosen", state === "many");
      if (act.dataset.state === state) { if (has) write(act.querySelector("output"), String(has)); return; }
      const hadFocus = act.contains(document.activeElement);
      act.dataset.state = state;
      act.replaceChildren();
      if (state === "out") act.append(make("p", "gone", "Sold out today"));
      if (state === "add") act.append(button("link", "Add", function () { put(item.id, 1); }));
      if (state === "many") {
        const less = button("square", "", function () { put(item.id, -1); }), more = button("square", "", function () { put(item.id, 1); });
        less.append(make("i", "minus")); more.append(make("i", "plus"));
        less.setAttribute("aria-label", "One less: " + item.name);
        more.setAttribute("aria-label", "One more: " + item.name);
        const many = make("div", "many");
        many.append(less, make("output", "", String(has)), more);
        act.append(many);
      }
      const add = act.querySelector("button");
      if (add) add.setAttribute("aria-label", state === "add" ? "Add " + item.name : add.getAttribute("aria-label"));
      if (hadFocus && add) act.querySelector("button:last-child").focus({ preventScroll: true });
    });
    paintOrder();
  }

  function put(id, n) {
    const next = Math.min(core.shop.order.maxQty, (basket[id] || 0) + n);
    if (next > 0) basket[id] = next; else delete basket[id];
    paintCounter();
    if (orderLines().length) askCounter();
    if (window.Page.changed) window.Page.changed();
  }

  function paintOrder() {
    const lines = orderLines(), form = byId("order");
    const isPaying = !byId("order-step").hidden;               // the payment or the confirmation stands in its place
    form.hidden = isPaying || !lines.length || !counter.isOpen;
    byId("when").hidden = isPaying || !form.hidden;
    if (form.hidden) return;
    const quote = orderQuote(), place = byId("order-sums");
    if (!quote.ok) return trouble(byId("order-trouble"), quote.error.message);
    trouble(byId("order-trouble"), "");
    place.replaceChildren();
    quote.lines.forEach(function (line) { sum(place, line.qty + " " + line.name, core.moneyExact(line.totalCents)); });
    if (quote.discountCents) sum(place, quote.discountLabel || "Discount", "-" + core.moneyExact(quote.discountCents));
    sum(place, "Tax", core.moneyExact(quote.taxCents));
    sum(place, "Total", core.moneyExact(quote.totalCents), "strong");
    if (quote.giftCents) {
      sum(place, "From the gift card", "-" + core.moneyExact(quote.giftCents));
      sum(place, "Today", core.moneyExact(quote.dueNowCents), "strong");
    }
    write(byId("order-pay"), quote.waiting ? "One moment" : quote.dueNowCents ? "Go on to pay " + core.moneyExact(quote.dueNowCents) : "Place the order");
    write(byId("order-terms"), [quote.policy.sentences.now, quote.policy.sentences.cancel].filter(Boolean).join(" "));
    codes.order.paint();

    const pick = byId("o-time"), had = pick.value, today = core.time.today();
    pick.replaceChildren();
    counter.slots.forEach(function (slot) {
      const at = slot.start || slot, day = dateOf(at);
      const one = make("option", "", (day === today ? "Today" : inWords(day, { weekday: "long" })) + ", " + clock(at));
      one.value = String(at);
      pick.append(one);
    });
    if (had && Array.from(pick.options).some(function (one) { return one.value === had; })) pick.value = had;
  }

  function orderRequest(more) {
    const now = Object.assign({}, till, more), out = { kind: "order", lines: orderLines() };
    if (now.code) out.code = now.code;
    if (now.gift) out.giftCode = now.gift;
    return out;
  }

  function orderQuote() {
    return knownTotal(toldOrder, orderRequest(), paintOrder, function (error) { codes.order.refuse(error); });
  }

  function basketRequest() {
    return {
      lines: orderLines(), pickup: Number(byId("o-time").value), client: { name: byId("o-name").value.trim(), email: byId("o-email").value.trim() },
      code: till.code || undefined, giftCode: till.gift || undefined
    };
  }

  function startCounter() {
    codes.order = codeField("o-code", till, orderRequest, paintOrder);
    byId("order").addEventListener("submit", function (event) {
      event.preventDefault();
      const name = byId("o-name").value.trim(), email = byId("o-email").value.trim();
      wrong("o-name", name ? "" : "We call this name at the window.");
      wrong("o-email", EMAIL.test(email) ? "" : "Your receipt goes here.");
      if (!name) return byId("o-name").focus();
      if (!EMAIL.test(email)) return byId("o-email").focus();
      if (orderQuote().waiting || !byId("o-time").value) return;
      window.startOrder(basketRequest());
    });
    ["o-name", "o-email"].forEach(function (id) { byId(id).addEventListener("input", function () { if (byId(id).hasAttribute("aria-invalid")) wrong(id, ""); }); });
  }

  // ---------------------------------------------------------------- starting

  function paintOffline() {
    const isOff = show === "offline" || navigator.onLine === false;
    byId("offline").hidden = !isOff;
  }

  function copies(node, text) {
    const words = node.textContent;
    node.addEventListener("click", function () {
      navigator.clipboard.writeText(text()).then(function () {
        node.textContent = "Copied";
        setTimeout(function () { node.textContent = words; }, 2000);
      }, function () {});
    });
  }

  /* What goes to the person who pays for the party. The link opens the page with the same number and way. */
  function quoteText() {
    const to = new URL(location.pathname, location.href);
    to.search = "people=" + choice.people + "&way=" + wayNow();
    return "Barbecue for " + choice.people + " from Pinquito: " + window.Food.lines(core.shop, choice).join(", ").replace(", Beans", ", beans") + ". " +
      core.money(price().subtotalCents) + " plus tax, " + service(wayNow()).title + ". " + to.href;
  }

  function fromAddress() {
    const asked = new URLSearchParams(location.search), people = Math.ceil(Number(asked.get("people")) / 5) * 5;
    if (people >= limits().min && people <= limits().max) choice.people = people;
    if (service(asked.get("way"))) { choice.way = asked.get("way"); choice.touchedWay = true; }
  }

  function start() {
    fromAddress();
    startNumber();
    startEvent();
    startCounter();
    holdable(byId("less"), -5);
    holdable(byId("more"), 5);
    byId("type").addEventListener("click", function () { number.focus(); });
    [byId("check"), byId("hold")].forEach(function (node) {
      node.addEventListener("click", function (event) {
        event.preventDefault();
        if (choice.start) goTo("event"); else openDate();
      });
    });
    byId("month").addEventListener("keydown", moveInMonth);
    byId("month-back").addEventListener("click", function (event) { if (event.currentTarget.getAttribute("aria-disabled") !== "true") turnTo(addMonths(month, -1)); });
    byId("month-on").addEventListener("click", function (event) { if (event.currentTarget.getAttribute("aria-disabled") !== "true") turnTo(addMonths(month, 1)); });
    copies(byId("copy-address"), function () { const at = core.shop.address; return at.line1 + ", " + at.city + ", " + at.region + " " + at.postal; });
    copies(byId("copy-quote"), quoteText);
    let wide = window.innerWidth;
    window.addEventListener("resize", function () { if (wide !== window.innerWidth) { wide = window.innerWidth; pit.fit(); } });
    window.addEventListener("online", paintOffline);
    window.addEventListener("offline", paintOffline);

    paintFacts();
    paint(true);
    paintLast();
    paintOpen();
    paintOffline();
    // The coals are lit after the words are on the page.
    requestAnimationFrame(function () { setTimeout(function () { pit.light(show === "plain"); }, 0); });
    if (document.fonts) document.fonts.ready.then(function () { pit.fit(); });

    core.on("catalog", function () { paintFacts(); paint(true); askStock(); });
    core.on("stock", askStock);
    core.on("booking", function (what) { if (what && what.elsewhere) dateGone(); });
    core.ready().then(function () { return Promise.all([askStock(), askCounter()]); }).catch(function () {
      write(byId("counter-now"), "Ordering isn’t answering right now. Call " + core.shop.phoneLabel + ".");
      byId("counter-now").hidden = false;
    });
    if (location.hash === "#date") openDate();
  }

  async function askStock() {
    const answer = await core.catalog();
    if (answer.ok) stock = answer.stock || {};
    paintCounter();
  }

  /* What checkout.js needs from the page. It adds changed() and waitFor(date). */
  window.Page = {
    core: core, choice: choice, basket: basket, till: till, months: months, byId: byId, make: make, button: button, write: write, sum: sum, trouble: trouble, wrong: wrong, goTo: goTo, show: show,
    service: service, wayNow: wayNow, request: request, orderRequest: orderRequest, eventQuote: eventQuote, perHead: perHead, codes: codes,
    monthDay: monthDay, longDay: longDay, dateOf: dateOf, clock: clock, near: near, moment: moment, dayAt: dayAt,
    paint: paint, paintOrder: paintOrder, askCounter: askCounter, askMonth: askMonth, turnTo: turnTo, pickDay: pickDay, askTimes: askTimes, openDate: openDate, dateGone: dateGone, keepMe: keepMe, bookingRequest: bookingRequest, basketRequest: basketRequest,
    remember: function () { core.remember(REMEMBER, { people: choice.people, way: wayNow() }); }
  };

  start();
})();
