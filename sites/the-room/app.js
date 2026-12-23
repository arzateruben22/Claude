/* Damson: choosing a table.

   Everything the guest has chosen is in `choice`, and every piece of the page is painted from it by paint(). Answers
   from the core are kept by party and day, so an answer that comes late can only fill its own drawer. */
(function () {
  "use strict";

  const toMove = /[#&]m=/.test(location.hash) || !!(history.state && history.state.moving);
  const core = window.Core.init(window.SHOP);
  const Kit = window.CoreKit || {};
  const $ = function (id) { return document.getElementById(id); };
  const LINES = [{ id: "dinner", qty: 1 }];
  const FRESH = 60000;           // how long an answer about free tables is believed
  const PAUSE = 250;             // between two questions, while someone is still changing their mind
  const ONE = 6;                 // times on the first look
  const desk = window.Desk(core);
  const { WORDS, curl, make, put, button, dayNumber, ahead, weekday, calendarDay, dayWord, dayName, tables, tableOf, capital } = desk;

  /* at: minutes after midnight, so it means the same on another day. by: what the guest picked first, "time" or "table". */
  const choice = { party: 2, date: core.time.today(), table: null, at: null, by: null };
  const view = { open: null, page: 0, all: false, said: "", welcome: null, offline: navigator.onLine === false };
  let moving = null;             // { token, booking }: a table that is held already, looking for another place
  const answers = new Map();
  const weeks = new Map();
  let lamp = null, timer = 0, askedAt = 0, room = null;

  // ---- words

  function service() { return core.shop.services.find(function (one) { return one.id === LINES[0].id; }); }
  function msOf(at, date) { return core.time.toMs(date || choice.date, at); }
  function clock(at) { return core.time.label(msOf(at), "time").replace(/\s?[AP]M$/i, ""); }
  function openOn(date) { return window.CoreEngine.hoursOn(core.shop, date).length > 0; }

  function forDay(date) {
    const n = ahead(date);
    return n < 2 ? dayWord(date) + ", " + weekday(date) : "on " + (n < 7 ? weekday(date) : weekday(date) + ", " + calendarDay(date));
  }
  function whyClosed(date) {
    const everyWeek = core.shop.hours[new Date(dayNumber(date) * 86400000).getUTCDay()] || [];
    return everyWeek.length ? "We're closed on " + weekday(date) + ", " + calendarDay(date) + "." : "We're closed on " + weekday(date) + "s.";
  }
  /* [300, 315, 330, 510] -> [[300, 330], [510, 510]] */
  function runs(list) {
    const step = core.shop.booking.slotMinutes;
    return list.reduce(function (all, at) {
      const last = all[all.length - 1];
      if (last && at - last[1] === step) last[1] = at; else all.push([at, at]);
      return all;
    }, []);
  }
  function spoken(run) { return run[0] === run[1] ? clock(run[0]) : clock(run[0]) + " to " + clock(run[1]); }

  // ---- asking for free tables

  function keyOf(party, date) { return party + "|" + date; }

  function known(party, date) {
    const kept = answers.get(keyOf(party || choice.party, date || choice.date));
    return kept && kept.value ? withHeld(kept.value, book.overlay(party || choice.party, date || choice.date)) : null;
  }

  /* The table that is kept for them while they pay is taken for everyone else, and free for them. */
  function withHeld(value, held) {
    if (!held || value.error || (value.free[held.at] || []).includes(held.table)) return value;
    const free = Object.assign({}, value.free, { [held.at]: (value.free[held.at] || []).concat(held.table) }), by = Object.assign({}, value.by);
    const up = function (a, b) { return a - b; };
    by[held.table] = (by[held.table] || []).concat(held.at).sort(up);
    return { reason: null, free: free, by: by, starts: value.starts.filter(function (at) { return at !== held.at; }).concat(held.at).sort(up), taken: value.taken.filter(function (at) { return at !== held.at; }) };
  }

  function sort(result) {
    if (!result.ok) return { error: result.error };
    const value = { reason: result.reason || null, starts: [], taken: [], free: {}, by: {} };
    result.slots.forEach(function (slot) {
      const time = core.time.parts(slot.start);
      const at = Math.round((slot.start - core.time.toMs(result.date, 0)) / 60000);
      const real = at % 1440 === time.minutes ? at : time.minutes;       // the night the clocks change
      if (!value.free[real]) { value.free[real] = []; value.taken.push(real); }
      if (slot.left === 0) return;
      value.free[real].push(slot.resourceId);
      (value.by[slot.resourceId] = value.by[slot.resourceId] || []).push(real);
    });
    value.starts = value.taken.filter(function (at) { return value.free[at].length; });
    value.taken = value.taken.filter(function (at) { return !value.free[at].length; });
    if (!value.starts.length && !value.reason) value.reason = "full";
    return value;
  }

  async function ask(party, date) {
    const key = keyOf(party, date), kept = answers.get(key);
    if (kept && Date.now() - kept.when < FRESH) return kept.value || kept.wait;
    const entry = { when: Date.now(), value: null, wait: null };
    entry.wait = core.slots(Object.assign({ lines: LINES, date: date, partySize: party, each: true, all: true }, moving ? { moving: moving.token } : null)).then(function (result) {
      entry.value = pretend(sort(result), date);
      if (entry.value.error) entry.when = 0;                             // a failure is not kept
      return entry.value;
    });
    answers.set(key, entry);
    return entry.wait;
  }

  /* The day on the page: at once when there was a quiet moment before, otherwise after a short pause. */
  function load() {
    clearTimeout(timer);
    const kept = answers.get(keyOf(choice.party, choice.date));
    if (kept && kept.value && Date.now() - kept.when < FRESH) { settle(); return; }
    const pause = Math.max(0, PAUSE - (Date.now() - askedAt));
    timer = setTimeout(async function () {
      askedAt = Date.now();
      const party = choice.party, date = choice.date;
      await ask(party, date);
      if (party === choice.party && date === choice.date) { settle(); paint(); }
    }, askedAt ? pause : 0);
  }

  /* The next evening with a table for this party. */
  async function nextOpen(party, date) {
    const left = core.shop.booking.horizonDays - ahead(date) - 1;
    if (left < 1) return null;
    const list = await core.days({ lines: LINES, partySize: party, from: core.time.addDays(date, 1), count: Math.min(14, left) });
    const day = list.ok && list.days.find(function (one) { return one.open; });
    if (!day) return null;
    const value = await ask(party, day.date);
    return value.starts && value.starts.length ? { date: day.date, at: value.starts[0], count: value.starts.length } : null;
  }

  const following = new Map();
  function next() {
    const key = keyOf(choice.party, choice.date);
    if (!following.has(key)) {
      following.set(key, undefined);
      nextOpen(choice.party, choice.date).then(function (found) { following.set(key, found); paint(); });
    }
    return following.get(key);
  }

  // ---- choosing

  /* The smallest table that holds them, then the lowest number. */
  function bestAt(value, at) {
    const free = value.free[at] || [];
    return tables().filter(function (one) { return free.includes(one.id); })
      .sort(function (a, b) { return a.seats.max - b.seats.max; }).map(function (one) { return one.id; })[0] || null;
  }

  function drop(why) { choice.table = choice.at = choice.by = null; view.said = why || ""; }

  /* The answer is in: does what was chosen still stand? */
  function settle() {
    const value = known();
    if (!value || value.error || choice.at === null) return;
    const free = value.free[choice.at] || [];
    if (free.includes(choice.table)) return;
    if (book.covers()) { if (book.step() === "details") book.taken(); return; }      // what they typed stays
    const time = clock(choice.at), table = tableOf(choice.table);
    if (choice.by === "time" && free.length) { choice.table = bestAt(value, choice.at); return; }
    drop(choice.by === "table" && free.length ? table.name + " is taken at " + time + ". These are free:" : time + " is taken. Open for " + WORDS[choice.party] + ":");
  }

  function pickTime(at) {
    const value = known();
    if (choice.at === at && choice.by === "time") return close();
    const keep = choice.by === "table" && (value.free[at] || []).includes(choice.table);
    commit(function () {
      choice.at = at;
      if (!keep) { choice.by = "time"; choice.table = bestAt(value, at); }
    });
  }

  function pickTable(id, fromList) {
    const value = known();
    if (!value || value.error || !value.by[id] || stateOf(id).is === "yours") return tell(id);
    if (choice.table === id) return fromList ? lookUp() : close();
    if (choice.by === "time") {
      if ((value.free[choice.at] || []).includes(id)) return commit(function () { choice.table = id; });
      if (!fromList) return tell(id);
    }
    commit(function () { choice.at = timeAt(value, id); choice.table = id; choice.by = "table"; });
    if (fromList) lookUp();
  }

  /* The time that goes with a table: the one already chosen when it is free then, otherwise its first. */
  function timeAt(value, id) {
    return choice.at !== null && value.by[id].includes(choice.at) ? choice.at : value.by[id][0];
  }

  /* Why a dark table can't be had. */
  function tell(id) {
    const table = tableOf(id), value = known(), seats = table.seats, own = book.mine(choice.date).find(function (one) { return one.table === id; });
    if (!value || value.error) return;
    const text = own ? "That's yours, at " + clock(own.at) + "." : choice.party > seats.max ? table.name + " seats " + WORDS[seats.max] + "."
      : choice.party < seats.min ? "We keep " + table.name.toLowerCase() + " for " + WORDS[seats.min] + " or more."
      : value.by[id] ? table.name + " is taken at " + clock(choice.at) + ". It's free at " + runs(value.by[id]).map(spoken).join(", ") + "."
      : table.name + " is taken " + (ahead(choice.date) === 0 ? "tonight" : "that night") + ".";
    const why = $("why"), spot = window.Room.spot(table.plan), look = window.Room.view, svg = room.getBoundingClientRect(), box = $("plan").getBoundingClientRect();
    const unit = svg.width / look.w;
    why.hidden = false;
    put(why, text);
    const x = svg.left - box.left + (spot.x - look.x + spot.w / 2) * unit - why.offsetWidth / 2;
    why.style.left = Math.max(svg.left - box.left + 12, Math.min(x, svg.right - box.left - why.offsetWidth - 12)) + "px";
    why.style.top = (svg.top - box.top + (spot.y - look.y + spot.h + 8) * unit) + "px";
    clearTimeout(tell.timer);
    tell.timer = setTimeout(function () { why.hidden = true; }, 3500);
  }

  function setParty(party) {
    const table = tableOf(choice.table);
    choice.party = party;
    view.open = null; view.said = ""; view.all = false; view.welcome = null; book.leave();
    if (table && (party > table.seats.max || party < table.seats.min)) {
      if (choice.by === "time") choice.table = null;                     // the time stands, settle() finds a table that fits
      else drop(table.name + (party > table.seats.max ? " seats " + WORDS[table.seats.max] + "." : " is kept for " + WORDS[table.seats.min] + ".") + " These seat " + WORDS[party] + ":");
    }
    load(); paint(); $("party").querySelector("button").focus({ preventScroll: true });
  }

  function setDate(date) {
    choice.date = date;
    view.open = null; view.said = ""; view.all = false; view.welcome = null; book.leave();
    load(); paint(); $("day").querySelector("button").focus({ preventScroll: true });
  }

  function take(date, at, party, table) {
    commit(async function () {
      choice.date = date; choice.party = party || choice.party; choice.at = at;
      choice.by = table ? "table" : "time"; choice.table = table || bestAt(known(), at);
      view.open = null; view.said = ""; view.welcome = null;
    });
  }

  /* Change something, with the chosen table growing into the panel, or the panel going back to its table. */
  function commit(change) {
    const was = $("panel").hidden ? null : choice.table;
    const before = choice.table;
    book.leave();                               // what was typed stays in the form; the panel leads back to it
    change();
    view.said = ""; $("why").hidden = true;
    const is = choice.table;
    if (!Kit.swap || !!was === !!is) { paint(); if (is && before !== is) reveal(); return; }
    if (is) {
      const from = ghost(is);
      Kit.swap(function () { from.remove(); paint(); }, [["table", from, function () { return $("panel"); }]]).then(function () { from.remove(); });
      requestAnimationFrame(function () { requestAnimationFrame(reveal); });
    } else {
      let to = null;
      Kit.swap(function () { paint(); to = ghost(was); }, [["table", $("panel"), function () { return to; }]]).then(function () { if (to) to.remove(); });
    }
  }

  function ghost(id) {
    const at = room.querySelector('[data-id="' + id + '"] .bare').getBoundingClientRect(), box = $("plan").getBoundingClientRect();
    const node = make("div", { className: "ghost" });
    Object.assign(node.style, { left: at.left - box.left + "px", top: at.top - box.top + "px", width: at.width + "px", height: at.height + "px" });
    $("plan").append(node);
    return node;
  }

  function close() { commit(function () { drop(); }); }

  /* Scroll just enough that the chosen table is seen above the panel. */
  function reveal() {
    if (!choice.table || $("panel").hidden) return;
    const pinned = getComputedStyle($("panel")).position === "sticky";
    const at = room.querySelector('[data-id="' + choice.table + '"] .ring').getBoundingClientRect();
    const floor = window.innerHeight - (pinned ? $("panel").offsetHeight : 0) - 12;
    const by = at.bottom > floor ? at.bottom - floor : at.top < 12 ? at.top - 12 : 0;
    if (by) window.scrollBy({ top: by, behavior: still() ? "auto" : "smooth" });
  }
  function still() { return !!(Kit.still && Kit.still()); }

  /* From the list: back up to the times of that table. */
  function lookUp() {
    $("answer").scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" });
    const chosen = $("choose").querySelector('[aria-pressed="true"]');
    if (chosen) chosen.focus({ preventScroll: true });
  }

  // ---- painting

  function paint() {
    paintRequest(); paintAnswer(); paintChoose(); paintPlan(); paintLight(); paintList(); paintPanel(); paintBack(); book.paint();
  }

  function paintRequest() {
    const party = $("party").querySelector("button"), day = $("day").querySelector("button");
    put(party, String(choice.party));
    party.setAttribute("aria-label", choice.party + ", change how many");
    party.setAttribute("aria-expanded", String(view.open === "party"));
    put(day, dayWord(choice.date));
    day.setAttribute("aria-label", dayWord(choice.date) + ", change the day");
    day.setAttribute("aria-expanded", String(view.open === "days"));
    $("offline").hidden = !view.offline;
  }

  function paintAnswer() {
    const value = known(), line = $("answer"), many = WORDS[choice.party], when = forDay(choice.date), mine = book.mine(choice.date);
    let text = "", more = null;
    if (view.open === "party") text = "How many of you?";
    else if (view.open === "days") text = "Which evening?";
    else if (!value) text = "Checking " + when.replace(/^on /, "") + ":";
    else if (value.error) text = "We couldn't check the tables.";
    else if (view.said) text = view.said;
    else if (moving) {
      text = "Moving " + tableOf(moving.booking.resourceId).name.toLowerCase() + ", " + desk.whenOf(moving.booking.start) + ".";
      more = make("button", { type: "button", textContent: "Keep it there", onclick: function () { location.href = "account.html#m=" + moving.token; } });
    }
    else if (choice.by === "table") {
      text = tableOf(choice.table).name + ", " + dayWord(choice.date) + ":";
      more = make("button", { type: "button", textContent: "Any table", onclick: close });
    } else if (view.welcome && !choice.at) {
      const back = view.welcome;
      more = make("button", { type: "button", className: "welcome", onclick: function () { take(back.date, back.at, back.party, back.table); } },
        "Welcome back. " + tableOf(back.table).name + " again, at " + clock(back.at) + "?");
    } else if (mine.length && !choice.table) text = "You have " + tableOf(mine[0].table).name.toLowerCase() + " " + forDay(choice.date).replace(/, .*/, "") + " at " + clock(mine[0].at) + ".";
    else if (value.starts.length) text = "Open for " + many + " " + when + ":";
    else text = capital(dayWord(choice.date)) + ", " + (ahead(choice.date) < 2 ? weekday(choice.date) + ", " : "") + "for " + many + ":";
    const mark = text + (more ? "|" + more.textContent : "");
    if (line.dataset.mark === mark) return;
    line.dataset.mark = mark;
    line.replaceChildren.apply(line, [curl(text), more].filter(Boolean));
  }

  /* The place under the answer: times, party sizes, days, or a sentence. Built again only when its contents change. */
  function paintChoose() {
    const box = $("choose"), value = known();
    const kind = view.open || (!value ? "wait" : value.error ? "error" : value.starts.length ? "times" : "none");
    const list = kind === "times" ? shown(value) : [];
    const after = kind === "none" || kind === "times" ? next() : null;
    const week = kind === "days" ? weekOf(view.page) : null;
    const mark = JSON.stringify([kind, list, choice.party, choice.date, view.all, view.page, after || null, week, view.offline, choice.by === "table"]);
    if (box.dataset.mark !== mark) {
      const had = box.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      box.dataset.mark = mark;
      box.replaceChildren.apply(box, { wait: drawWait, error: drawError, times: drawTimes, none: drawNone, party: drawParty, days: drawDays }[kind](value, list, after, week));
      const again = had && box.querySelector('[data-key="' + had + '"]');
      if (again) again.focus({ preventScroll: true });
    }
    box.querySelectorAll("[data-at]").forEach(function (one) { one.setAttribute("aria-pressed", String(+one.dataset.at === choice.at)); });
    document.querySelector(".ask").classList.toggle("picked", !!choice.table);
  }

  /* A table that was just taken has no times of its own any more: the evening's times stand in for them. */
  function timesFor(value) { return (choice.by === "table" && value.by[choice.table]) || value.starts; }

  /* Six at a glance, spread over the evening, and always the one that is chosen. */
  function shown(value) {
    const all = timesFor(value);
    if (all.length <= ONE || view.all) return all;
    const round = all.filter(function (at) { return at % 30 === 0; });
    const from = round.length >= ONE - 1 ? round : all, some = [];
    for (let i = 0; i < ONE - 1; i += 1) some.push(from[Math.round(i * (from.length - 1) / (ONE - 2))]);
    if (choice.at !== null && !some.includes(choice.at)) {
      const near = some.reduce(function (a, b) { return Math.abs(b - choice.at) < Math.abs(a - choice.at) ? b : a; });
      some[some.indexOf(near)] = choice.at;
      some.sort(function (a, b) { return a - b; });
    }
    return some;
  }

  function key(node, name) { node.dataset.key = name; return node; }

  function drawTimes(value, list, after) {
    const grid = make("div", { className: "times", role: "group" });
    grid.setAttribute("aria-label", "Times");
    const all = timesFor(value);
    list.forEach(function (at) {
      const one = key(button(clock(at), function () { pickTime(at); }, { disabled: view.offline }), "at" + at);
      one.dataset.at = at;
      grid.append(one);
    });
    if (all.length > ONE) grid.append(key(button(view.all ? "Fewer times" : "More times", function () { view.all = !view.all; paint(); }, { className: "more" }), "more"));
    const out = [grid];
    const gone = runs(value.taken).map(spoken);
    const few = gone.length > 3 ? gone.slice(0, 3).join(", ") + " and more are taken."
      : gone.length > 1 ? gone.slice(0, -1).join(", ") + " and " + gone[gone.length - 1] + " are taken." : gone.length ? gone[0] + (/ to /.test(gone[0]) ? " is taken." : " is taken.") : "Every time is still open.";
    if (choice.by !== "table") {
      out.push(make("p", { className: "note" }, few));
      if (after) out.push(key(button("See " + dayName(after.date) + (after.count > value.starts.length ? ", which has more" : ""), function () { setDate(after.date); }, { className: "link" }), "next"));
    }
    return out;
  }

  function drawWait() {
    const grid = make("div", { className: "times" });
    grid.setAttribute("aria-hidden", "true");
    for (let i = 0; i < ONE; i += 1) grid.append(make("span", { className: "empty" }));
    return [grid, make("p", { className: "wait-word" }, "Checking tables")];
  }

  function drawError(value) {
    return [make("div", { className: "none" }, [
      make("p", {}, value.error.message),
      make("div", {}, [button("Try again", function () { answers.clear(); askedAt = 0; load(); paint(); }, { className: "linen-button" }),
        make("a", { className: "link", href: "tel:" + core.shop.phone }, "Call " + core.shop.phoneLabel)])
    ])];
  }

  function drawNone(value, list, after) {
    const day = dayWord(choice.date), many = WORDS[choice.party];
    const first = value.reason === "closed" ? whyClosed(choice.date)
      : value.reason === "too_soon" ? "We've stopped seating for tonight."
      : "Nothing left for " + many + " " + (ahead(choice.date) < 2 ? day : "on " + day) + ".";
    const second = after ? " " + dayName(after.date) + " at " + clockOn(after) + " is the next one." : "";
    const acts = [];
    if (after) acts.push(key(button("Take " + dayName(after.date) + " at " + clockOn(after), function () { take(after.date, after.at); }, { className: "linen-button" }), "take"));
    if (value.reason === "full") acts.push(key(button("Email me if " + day + " opens up", function () { book.wait(choice); }, { className: "link" }), "wait"));
    return [make("div", { className: "none" }, [make("p", {}, first + second), make("div", {}, acts)])];
  }
  function clockOn(slot) { return core.time.label(msOf(slot.at, slot.date), "time").replace(/\s?[AP]M$/i, ""); }

  function drawParty() {
    const grid = make("div", { className: "sizes", role: "group" }), work = service();
    grid.setAttribute("aria-label", "How many");
    for (let n = work.partyMin; n <= work.partyMax; n += 1) {
      const one = key(button([partyShape(n), String(n)], function () { setParty(n); }), "party" + n);
      one.setAttribute("aria-pressed", String(n === choice.party));
      one.setAttribute("aria-label", String(n));
      grid.append(one);
    }
    return [grid, make("div", { className: "turn" }, make("a", { className: "link", href: "#groups-title" }, work.partyMax + 1 + " or more?"))];
  }

  /* The table from the plan with a chair for each guest. */
  function partyShape(n) {
    const svg = window.Room.make("svg", { viewBox: "0 0 44 36", "aria-hidden": "true" });
    const wide = n > 4 ? 26 : 16, left = 22 - wide / 2;
    const seats = [["l"], ["l", "r"], ["l", "r", "t"], ["l", "r", "t", "b"], ["t", "t", "b", "b", "l"], ["t", "t", "b", "b", "l", "r"]][n - 1];
    const count = { t: 0, b: 0 };
    svg.append(window.Room.make("rect", { class: "top", x: left, y: 10, width: wide, height: 16, rx: 2 }));
    seats.forEach(function (side) {
      let at;
      if (side === "l") at = [left - 6, 14, 3, 8];
      else if (side === "r") at = [left + wide + 3, 14, 3, 8];
      else {
        const pair = seats.filter(function (one) { return one === side; }).length > 1;
        at = [pair ? left + 3 + 12 * count[side] : 18, side === "t" ? 4 : 29, 8, 3];
        count[side] += 1;
      }
      svg.append(window.Room.make("rect", { class: "seat", x: at[0], y: at[1], width: at[2], height: at[3], rx: 1 }));
    });
    return svg;
  }

  function weekOf(page) {
    const today = core.time.today(), last = core.shop.booking.horizonDays, list = [];
    for (let i = page * 14; i < (page + 1) * 14 && i <= last; i += 1) list.push(core.time.addDays(today, i));
    const name = choice.party + "|" + list[0], told = weeks.get(name);
    if (told === undefined) {
      weeks.set(name, null);
      core.days({ lines: LINES, partySize: choice.party, from: list[0], count: list.length }).then(function (result) {
        if (result.ok) weeks.set(name, result.days); else weeks.delete(name);
        if (view.open === "days") paint();
      });
    }
    return list.map(function (date, i) {
      const day = told && told[i];
      const reason = !openOn(date) ? "Closed" : day && !day.open ? (day.reason === "closed" ? "Closed" : day.reason === "too_soon" ? "Over" : "Full") : "";
      return { date: date, reason: reason };
    });
  }

  function drawDays(value, list, after, week) {
    const grid = make("div", { className: "days", role: "group" });
    grid.setAttribute("aria-label", "Evenings");
    week.forEach(function (day) {
      const one = key(button([make("span", {}, day.reason || weekday(day.date).slice(0, 3)), make("b", {}, String(+day.date.slice(8)))], function () { setDate(day.date); }), day.date);
      one.setAttribute("aria-label", weekday(day.date) + ", " + calendarDay(day.date) + (day.reason ? ", " + day.reason.toLowerCase() : ""));
      one.setAttribute("aria-pressed", String(day.date === choice.date));
      if (day.reason) one.className = "off";
      grid.append(one);
    });
    const turn = make("div", { className: "turn" });
    if (view.page > 0) turn.append(key(button("Earlier", function () { view.page -= 1; paint(); }, { className: "link" }), "earlier"));
    if ((view.page + 1) * 14 <= core.shop.booking.horizonDays) turn.append(key(button("Later dates", function () { view.page += 1; paint(); }, { className: "link" }), "later"));
    const first = week[0].date, last = week[week.length - 1].date;
    if (view.page > 0) turn.append(make("span", { className: "note" }, calendarDay(first) + " to " + calendarDay(last)));
    return [grid, turn];
  }

  /* What each table is at this moment: free, chosen or taken, and the time written on it. */
  function stateOf(id) {
    const value = known();
    const own = choice.table ? null : book.mine(choice.date).find(function (one) { return one.table === id; });
    if (own) return { is: "yours", at: own.at };
    if (!value || value.error || !value.by[id]) return { is: "taken" };
    if (choice.table === id) return { is: "chosen", at: choice.at };
    if (choice.by === "time") return (value.free[choice.at] || []).includes(id) ? { is: "free", at: choice.at } : { is: "taken" };
    return { is: "free", at: timeAt(value, id) };
  }

  function paintPlan() {
    const value = known();
    let stop = null;
    room.querySelectorAll(".table").forEach(function (node) {
      const table = tableOf(node.dataset.id), state = stateOf(table.id), seats = table.seats;
      node.setAttribute("class", "table" + (state.is === "chosen" || state.is === "yours" ? " is-free is-chosen" : state.is === "free" ? " is-free" : ""));
      node.querySelector(".time").textContent = state.is === "taken" ? "" : clock(state.at);
      const times = value && value.by && value.by[table.id];
      node.setAttribute("aria-label", table.name + ", " + table.where + ", seats " + seats.max + ", " + (state.is === "yours" ? "yours at " + clock(state.at) + " PM" : times ? "free at " + runs(times).map(spoken).join(" and ") + " PM" : "taken"));
      node.setAttribute("aria-checked", String(state.is === "chosen"));
      node.setAttribute("aria-disabled", String(state.is === "taken"));
      node.setAttribute("tabindex", "-1");
      if (state.is === "chosen" || (state.is === "free" && !stop)) stop = node;
    });
    if (stop) stop.setAttribute("tabindex", "0");
  }

  function paintLight() {
    if (!lamp) return;
    const value = known(), level = {};
    tables().forEach(function (table) {
      const is = stateOf(table.id).is;
      level[table.id] = is === "chosen" || is === "yours" ? 1.5 : is === "free" ? (choice.table ? 0.45 : 1) : 0;
    });
    const at = choice.at !== null ? choice.at : value && value.starts && value.starts.length ? value.starts[0] : null;
    lamp.show({ level: level, at: sunTime(at === null ? openAt() : at), hush: !!choice.table }, 450);
  }
  function openAt() { const ranges = window.CoreEngine.hoursOn(core.shop, choice.date); return ranges.length ? ranges[0][0] : 17 * 60; }
  /* ?sun=2027-06-17 shows a demo's room as the sun stands on another day. For looking, it changes nothing else. */
  function sunTime(at) {
    const other = core.shop.demo && /[?&]sun=(\d{4}-\d\d-\d\d)/.exec(location.search);
    return msOf(at, other ? other[1] : null);
  }

  function paintList() {
    const value = known(), box = $("free"), list = $("free-list");
    const free = value && value.by ? tables().filter(function (one) { return value.by[one.id]; }) : [];
    box.hidden = !free.length;
    put($("free-title"), "Free " + (ahead(choice.date) < 2 ? dayWord(choice.date) : "on " + dayWord(choice.date)));
    const mark = JSON.stringify([choice.date, free.map(function (one) { return [one.id, value.by[one.id]]; })]);
    if (list.dataset.mark !== mark) {
      list.dataset.mark = mark;
      list.replaceChildren.apply(list, free.map(function (table) {
        const one = button([desk.look(table, 4.5, 4.5, table.plan.w > 90 ? 140 : 104), make("span", {}, [make("b", {}, table.name + ", " + table.where), make("small", {}, runs(value.by[table.id]).map(spoken).join(", "))])], function () { pickTable(table.id, true); });
        one.dataset.table = table.id;
        return make("li", {}, one);
      }));
    }
    list.querySelectorAll("[data-table]").forEach(function (one) { one.setAttribute("aria-pressed", String(one.dataset.table === choice.table)); });
  }

  // ---- the chosen table, in words

  function quoteNow() {
    return core.local.quote({ kind: "booking", lines: LINES, partySize: choice.party, slot: { start: msOf(choice.at), resourceId: choice.table } });
  }
  function whereWords() { const table = tableOf(choice.table); return table.name + ", " + table.where + ","; }
  function whenWords() { return dayName(choice.date) + " at " + clock(choice.at); }

  function paintPanel() {
    const panel = $("panel"), value = known(), has = !!choice.table && choice.at !== null && !book.covers();
    panel.hidden = !has;
    if (!has) { if (askedAt && value && !view.open) put($("spoken"), $("answer").textContent); return; }
    const quote = quoteNow(), table = tableOf(choice.table);
    const parts = [choice.party === 1 ? "One guest." : capital(WORDS[choice.party]) + " guests."];
    if (moving && quote.ok) {
      const by = msOf(choice.at) - quote.policy.cancelHours * 3600000;
      parts.push("Your hold moves with you.", by > core.time.now() ? "Cancel free until " + desk.untilWords(by, msOf(choice.at)) + "."
        : "That is inside " + quote.policy.cancelHours + " hours, so canceling it would take the " + core.money(quote.policy.lateFeeCents) + ".");
    } else if (quote.ok) {
      parts.push(desk.holdWords(quote), desk.lateWords(quote, msOf(choice.at)) || (quote.policy.cancelBy ? "Cancel free until " + desk.untilWords(quote.policy.cancelBy, msOf(choice.at)) + "." : ""));
    } else parts.push(quote.error.message);
    const sun = window.Room.sunUntil(core.shop, table, sunTime(choice.at));
    if (sun) parts.push("Sun on this table until about " + core.time.label(sun, "time").replace(/\s?[AP]M$/i, "") + ".");
    put($("panel-table"), whereWords()); put($("panel-when"), whenWords());
    put($("panel-terms"), parts.filter(Boolean).join(" "));
    put($("hold"), moving ? "Move to " + table.name.toLowerCase() : "Hold " + table.name.toLowerCase());
    $("hold").setAttribute("aria-disabled", String(!value || !quote.ok || view.offline));
    const said = core.time.label(msOf(choice.at), "time") + ", " + table.name.toLowerCase() + ", " + table.where + ".";
    put($("spoken"), said);
  }

  function paintBack() {
    const has = !!choice.table && choice.at !== null;
    $("back").hidden = !has;
    if (has) put($("back"), "Back to " + tableOf(choice.table).name.toLowerCase());
  }

  /* Prices, names, sold out dishes and sentences, from the shop as it is now. */
  async function paintFacts(catalog) {
    const shop = core.shop, stock = (catalog && catalog.stock) || {};
    document.querySelectorAll("[data-word]").forEach(function (node) { if (shop.sayings[node.dataset.word]) put(node, shop.sayings[node.dataset.word]); });
    shop.items.forEach(function (item) {
      const row = document.querySelector('[data-item="' + item.id + '"]');
      if (!row) return;
      const gone = !!(stock[item.id] && stock[item.id].soldOut);
      row.classList.toggle("gone", gone);
      put(row.querySelector(".dish-name"), item.name);
      put(row.querySelector(".price"), core.money(item.priceCents).replace("$", ""));
      put(row.querySelector(".desc"), gone ? "Gone tonight" : item.desc);
    });
    const each = core.money(shop.policy.holdPerGuestCents), hours = shop.policy.cancelHours, how = $("how").children;
    put(how[0], "We hold " + each + " a guest on your card when you book. It isn't a charge.");
    put(how[1], "Cancel free until " + hours + " hours before. After that, or if nobody comes, we take the " + each + " a guest.");
    const today = core.time.today(), dow = new Date(dayNumber(today) * 86400000).getUTCDay();
    window.CoreEngine.week(shop).forEach(function (day) {
      const row = $("hours").querySelector('[data-day="' + day.dow + '"]'), isToday = day.dow === dow;
      const odd = isToday ? window.CoreEngine.hoursOn(shop, today).map(function (r) { return r.join(); }).join("|") !== day.ranges.map(function (r) { return r.join(); }).join("|") : false;
      row.className = isToday ? "today" : "";
      const hoursToday = window.CoreEngine.hoursOn(shop, today)[0];
      const words = !odd ? day.text : !hoursToday ? "Closed today" : core.time.label(msOf(hoursToday[0], today), "time").replace(":00", "") + " to " + core.time.label(msOf(hoursToday[1], today), "time").replace(":00", "") + " today";
      put(row.querySelector("dd"), words);
    });
  }

  // ---- from here on it is the desk's work (book.js). What it may ask of the room:

  const book = window.Book(core, desk, {
    choice: choice, LINES: LINES, still: still, clock: clock, forDay: forDay, whenWords: whenWords, bestAt: bestAt, paint: paint, reload: load,
    quote: quoteNow,
    start: function () { return msOf(choice.at); },
    minutes: function (ms) { return core.time.parts(ms).minutes; },
    offline: function () { return view.offline || navigator.onLine === false; },
    drop: function () { drop(); },
    say: function (text) { view.said = text; paint(); },
    /* The free tables of this evening, asked again. */
    fresh: async function () {
      answers.delete(keyOf(choice.party, choice.date));
      await ask(choice.party, choice.date);
      return known() || {};
    },
    set: async function (date, at, table, party) {
      Object.assign(choice, { date: date, at: at, table: table, by: "time", party: party || choice.party });
      view.open = null; view.said = ""; view.welcome = null;
      await ask(choice.party, choice.date);
      paint();
    },
    /* The room again, with what is chosen in view. */
    back: function () {
      $("room").scrollIntoView({ block: "start" });
      if (choice.table) { reveal(); $("hold").focus({ preventScroll: true }); } else $("day").querySelector("button").focus({ preventScroll: true });
    },
    truth: function () { view.pretend = false; answers.clear(); }
  });

  async function hold() {
    if ($("hold").getAttribute("aria-disabled") === "true") return;
    if (!moving) return book.details();
    const answer = await book.move(moving.token);
    if (!answer || answer.ok) return;
    drop(answer.error.code === "slot_taken" ? "Someone just took that one. These are free:" : answer.error.message);
    answers.clear(); load(); paint();
  }

  // ---- the page itself

  function upgrade() {
    room = $("plan").querySelector("svg");
    window.Room.draw(room, core.shop);
    room.setAttribute("role", "group");
    room.setAttribute("aria-label", "Floor plan");
    room.querySelector(".walk-in").setAttribute("aria-hidden", "true");
    const group = room.querySelector(".tables");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", "Tables");
    group.querySelectorAll(".table").forEach(function (one) { one.setAttribute("role", "radio"); });
    group.addEventListener("click", function (event) {
      const one = event.target.closest(".table");
      if (one) pickTable(one.dataset.id);
    });
    group.addEventListener("keydown", walk);
    // The lamp of the table you point at burns a little brighter.
    group.addEventListener("pointerover", function (event) { const one = event.pointerType === "mouse" && event.target.closest(".is-free"); near(one ? one.dataset.id : null); });
    group.addEventListener("pointerleave", function () { near(null); });
    group.addEventListener("focusin", function (event) { const one = event.target.closest(".is-free:focus-visible"); near(one ? one.dataset.id : null); });
    group.addEventListener("focusout", function () { near(null); });
    ["party", "day"].forEach(function (id) {
      const kind = id === "day" ? "days" : id;
      const one = make("button", { type: "button", textContent: $(id).textContent });
      one.setAttribute("aria-controls", "choose");
      one.addEventListener("click", function () {
        view.open = view.open === kind ? null : kind;
        view.page = Math.floor(ahead(choice.date) / 14);
        paint();
      });
      $(id).replaceChildren(one);
    });
  }

  function near(id) { if (lamp) lamp.near(id); }

  /* Arrow keys go to the nearest free table in that direction. */
  function walk(event) {
    const now = event.target.closest(".table");
    if (!now) return;
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pickTable(now.dataset.id); return; }
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (!way) return;
    event.preventDefault();
    const middle = function (id) { const p = tableOf(id).plan; return [p.x + p.w / 2, p.y + p.h / 2]; };
    const from = middle(now.dataset.id);
    let best = null, least = Infinity;
    room.querySelectorAll(".is-free").forEach(function (one) {
      const to = middle(one.dataset.id), along = (to[0] - from[0]) * way[0] + (to[1] - from[1]) * way[1];
      const aside = Math.abs((to[0] - from[0]) * way[1]) + Math.abs((to[1] - from[1]) * way[0]);
      if (one !== now && along > 5 && along + aside * 2 < least) { least = along + aside * 2; best = one; }
    });
    if (!best) return;
    now.setAttribute("tabindex", "-1"); best.setAttribute("tabindex", "0"); best.focus();
  }

  /* Someone who signed in before is offered their last table, if it is free. */
  async function welcome() {
    if (!core.account.signedIn()) return;
    const me = await core.account.me();
    const last = me.ok && me.past.find(function (one) { return tableOf(one.resourceId); });
    if (!last || choice.by) return;
    const party = last.partySize || 2, value = await ask(party, choice.date), list = value.by && value.by[last.resourceId];
    if (!list) return;
    const at = core.time.parts(last.start).minutes;
    view.welcome = { party: party, date: choice.date, table: last.resourceId, at: list.reduce(function (a, b) { return Math.abs(b - at) < Math.abs(a - at) ? b : a; }) };
    paint();
  }

  /* ?look=full, error or offline shows a demo in that state, so each can be seen without waiting for it. */
  function pretend(value, date) {
    const look = view.pretend !== false && core.shop.demo && (/[?&]look=(\w+)/.exec(location.search) || [])[1];
    if (look === "error") return { error: { code: "server", message: "Something went wrong on our side. Please try again." } };
    if (look === "full" && date === core.time.today()) return { reason: "full", starts: [], taken: [], free: {}, by: {} };
    if (look === "offline") view.offline = true;
    return value;
  }

  /* Opened from "Move it": the same plan, with the table they have as the place to start from. */
  async function startMoving() {
    const token = core.token("m"), answer = token ? await core.manage.get(token) : null;
    if (!answer || !answer.ok || !answer.can.move) { if (token) location.replace("account.html#m=" + token); return; }
    history.replaceState({ moving: true }, "");
    moving = { token: token, booking: answer.booking };
    choice.party = moving.booking.partySize; choice.date = desk.dateOf(moving.booking.start);
    view.said = "";
    $("party").querySelector("button").disabled = true;
    answers.clear();
  }

  /* "Book this table again", from their own page. */
  function takeAgain() {
    const last = core.recall("again");
    if (!last) return;
    core.remember("again", null);
    if (!tableOf(last.table)) return;
    choice.party = last.party;
    if (last.date && ahead(last.date) >= 0) choice.date = last.date;
    view.again = last;
  }

  async function begin() {
    upgrade();
    lamp = window.Room.light($("plan").querySelector("canvas"), core.shop);
    if (core.mode === "live") document.querySelector('.foot-links a[href="owner.html"]').remove();
    // A Monday visitor is shown Tuesday, and told why.
    if (!openOn(choice.date)) {
      const why = whyClosed(choice.date);
      do choice.date = core.time.addDays(choice.date, 1); while (!openOn(choice.date) && ahead(choice.date) < 14);
      view.said = why + " " + (ahead(choice.date) < 7 ? weekday(choice.date) : calendarDay(choice.date)) + ":";
    }
    if (toMove) await startMoving(); else takeAgain();
    paintFacts();
    paint();
    $("close").addEventListener("click", close);
    $("hold").addEventListener("click", hold);
    $("amounts").addEventListener("change", function (event) { put($("gift-face"), core.money(+event.target.value)); });
    $("buy-gift").addEventListener("click", function () { book.gift(+$("amounts").querySelector(":checked").value); });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (view.open) { const back = view.open === "days" ? "day" : "party"; view.open = null; paint(); $(back).querySelector("button").focus(); }
      else if (choice.table && !book.covers()) close();
    });
    window.addEventListener("offline", function () { view.offline = true; paint(); });
    window.addEventListener("online", function () { view.offline = false; answers.clear(); load(); paint(); });

    const catalog = await core.catalog();
    paintFacts(catalog.ok ? catalog : null);
    core.on("catalog", function () { core.catalog().then(function (now) { paintFacts(now.ok ? now : null); paint(); }); });
    core.on("stock", function () { core.catalog().then(function (now) { paintFacts(now.ok ? now : null); }); });
    core.on("booking", function () { answers.clear(); weeks.clear(); following.clear(); load(); });
    const value = await ask(choice.party, choice.date);
    if (value.reason === "too_soon") {
      const after = await nextOpen(choice.party, choice.date);
      if (after && !choice.by) { choice.date = after.date; view.said = "We've stopped seating for tonight. " + dayName(after.date) + ":"; }
    }
    settle();
    paint();
    if (moving) return;
    if (await book.start()) return;
    if (view.again) again(view.again); else welcome();
  }

  /* The same table at the same time, on the first evening that has it. */
  async function again(last) {
    for (let n = 0; n < 14; n += 1) {
      const date = core.time.addDays(choice.date, n);
      if (!openOn(date)) continue;
      const value = await ask(last.party, date), list = value.by && value.by[last.table];
      if (!list) continue;
      const at = list.reduce(function (a, b) { return Math.abs(b - last.at) < Math.abs(a - last.at) ? b : a; });
      return take(date, at, last.party, last.table);
    }
  }

  begin();
})();
