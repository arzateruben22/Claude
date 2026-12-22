/* The owner console: the calendar of a desktop. A column for every person, bay, van or table; jobs over several days
   as bars; sessions with the names inside; dates of a caterer as a list. A visit is moved with two taps: nothing here
   is dragged, because a drag that slips is a client at the wrong hour.

   It is only opened from a screen of book.js and uses what that file lays out as CoreConsole.days. */

(function (root) {
  "use strict";

  const MINUTE = 60 * 1000;
  const HOUR_REM = 5.5;          // 88 px to the hour, so that half an hour is as high as a finger
  const Console = root.CoreConsole;
  const days = Console.days;

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  /* A few numbers decide where a box stands. They go through the style object, so no page needs inline styles. */
  function place(node, styles) {
    Object.keys(styles).forEach(function (name) { if (styles[name] !== null) node.style.setProperty(name, styles[name]); });
    return node;
  }

  function rem(number) {
    return Math.round(number * 1000) / 1000 + "rem";
  }

  function bare(at, ms) {
    return at.label(ms, "time").replace(/\s?[AP]M$/i, "");
  }

  function hourWords(at, ms) {
    return at.label(ms, "time").replace(":00", "");
  }

  // ---------------------------------------------------------------------
  // 1. The hours of a day, a column each
  // ---------------------------------------------------------------------

  function laneOf(calendar, id) {
    return list(calendar.resources).find(function (one) { return one.id === id; });
  }

  function openOf(lane, date) {
    const day = list(lane.days).find(function (one) { return one.date === date; });
    return { open: day ? list(day.open) : [], zones: day ? list(day.zones) : [] };
  }

  /* From the first opening to the last closing, wider when somebody is booked outside of it. */
  function rangeOf(at, spec) {
    const dayStart = at.core.time.toMs(spec.date, 0);
    const dayEnd = at.core.time.toMs(at.core.time.addDays(spec.date, 1), 0);
    let from = Infinity;
    let to = -Infinity;
    const take = function (start, end) { from = Math.min(from, Math.max(start, dayStart)); to = Math.max(to, Math.min(end, dayEnd)); };
    spec.lanes.forEach(function (lane) { openOf(lane, spec.date).open.forEach(function (one) { take(one.start, one.end); }); });
    spec.rows.forEach(function (row) { take(row.start, row.end); });
    if (from === Infinity) return null;
    const startMinutes = Math.floor(at.core.time.parts(from).minutes / 60) * 60;
    const start = at.core.time.toMs(spec.date, startMinutes);
    return { start: start, end: Math.min(dayEnd, start + Math.ceil((to - start) / (60 * MINUTE)) * 60 * MINUTE) };
  }

  /* A visit of 15 minutes still has to be tapped, so the hour grows with the shortest one of the day. */
  function hourFor(spec) {
    const shortest = spec.rows.reduce(function (least, row) { return Math.min(least, (row.end - row.start) / MINUTE); }, 30);
    return Math.min(11, Math.max(HOUR_REM, Math.round(60 / Math.max(shortest, 15) * 2.75 * 100) / 100));
  }

  /* spec: { date, calendar, lanes, rows, fits, chosen, onFit, moving, boxes: false when only the fitting times count } */
  function hourGrid(at, spec) {
    const ui = at.ui;
    const range = rangeOf(at, spec);
    if (!range) return null;
    const hour = hourFor(spec);
    const top = function (ms) { return rem((ms - range.start) / (60 * MINUTE) * hour); };
    const high = function (start, end) { return rem((end - start) / (60 * MINUTE) * hour); };
    const now = at.now();
    const isNow = spec.date === at.today() && now > range.start && now < range.end;
    const tall = high(range.start, range.end);

    const times = ui.el("div.k-grid__times", { "aria-hidden": "true" });
    for (let ms = range.start + 60 * MINUTE; ms < range.end; ms += 60 * MINUTE) {
      if (isNow && Math.abs(ms - now) < 14 * MINUTE) continue;
      times.appendChild(place(ui.el("span", hourWords(at, ms)), { top: top(ms) }));
    }
    if (isNow) times.appendChild(place(ui.el("span.k-grid__clock", bare(at, now)), { top: top(now) }));

    const names = [ui.el("div.k-grid__name.k-grid__corner")];
    const lanes = [times];
    spec.lanes.forEach(function (lane) {
      const day = openOf(lane, spec.date);
      const zones = day.zones.map(function (id) { return (list(at.shop.zones).find(function (one) { return one.id === id; }) || {}).name; }).filter(Boolean);
      names.push(ui.el("h2.k-grid__name", lane.name, zones.length ? ui.el("small.k-soft", " " + zones.join(", ")) : null));
      const column = ui.el("div.k-lane", { role: "group", "aria-label": lane.name });
      const put = function (node, start, end) { column.appendChild(place(node, { top: top(Math.max(start, range.start)), height: high(Math.max(start, range.start), Math.min(end, range.end)) })); };

      let shut = range.start;
      day.open.slice().sort(function (a, b) { return a.start - b.start; }).concat([{ start: range.end, end: range.end }]).forEach(function (one) {
        if (one.start > shut) put(ui.el("div.k-off"), shut, one.start);
        shut = Math.max(shut, one.end);
      });
      list(spec.calendar.blocks).filter(function (one) { return one.resourceId === lane.id && one.start < range.end && one.end > range.start; }).forEach(function (one) {
        put(ui.el("button.k-off.is-cut", { type: "button", "data-key": "block-" + one.id, "aria-label": "Time off, " + lane.name + ", " + at.label(one.start, "time") + " to " + at.label(one.end, "time") + (one.note ? ", " + one.note : ""), onclick: function () { showBlock(at, one); } }, ui.el("span", one.note || "Time off")), one.start, one.end);
      });
      if (isNow) column.appendChild(place(ui.el("div.k-nowbar"), { top: top(now) }));

      if (!spec.fits) {
        spec.gaps.filter(function (gap) { return gap.resourceId === lane.id; }).forEach(function (gap) {
          put(ui.el("button.k-free", {
            type: "button", "data-key": "free-" + gap.resourceId + "-" + gap.start, "aria-label": "Book " + lane.name + ", open " + at.label(gap.start, "time") + " to " + at.label(gap.end, "time"),
            onclick: function (event) {
              // With the mouse the height says the time, to the quarter of an hour. With the keyboard it is the first free one.
              const box = event.currentTarget.getBoundingClientRect();
              const inside = event.detail ? (event.clientY - box.top) / box.height * (gap.end - gap.start) : 0;
              const quarter = Math.floor((gap.start + inside) / (15 * MINUTE)) * 15 * MINUTE;
              at.go("book", null, { hand: { date: spec.date, start: Math.min(Math.max(gap.start, quarter), Math.max(gap.start, gap.end - gap.least * MINUTE)), resourceId: gap.resourceId } });
            }
          }, ui.el("span", "Book")), gap.start, gap.end);
        });
      }
      let last = null;
      spec.rows.filter(function (row) { return row.resourceId === lane.id && row.status !== "no_show"; }).sort(function (a, b) { return a.start - b.start; }).forEach(function (row) {
        put(visitBox(at, row, spec, last !== null && last > row.start), row.start, row.end);
        last = Math.max(last || 0, row.end);
      });
      if (spec.fits) {
        let free = -Infinity;
        spec.fits.filter(function (slot) { return slot.resourceId === lane.id; }).sort(function (a, b) { return a.start - b.start; }).forEach(function (slot) {
          const isOn = !!spec.chosen && spec.chosen.start === slot.start && spec.chosen.resourceId === slot.resourceId;
          // Every five minutes fits somewhere. Shown are as many as there is room to tap; any other is typed.
          if (slot.start < free && !isOn) return;
          free = slot.start + 2.75 / hour * 60 * MINUTE;
          column.appendChild(place(ui.el("button.k-fits", { type: "button", "data-key": "fits-" + slot.start + "-" + slot.resourceId, "aria-pressed": String(isOn), "aria-label": at.label(slot.start, "time") + " with " + lane.name, onclick: function () { spec.onFit(slot); } }, bare(at, slot.start)), { top: top(slot.start) }));
        });
      }
      lanes.push(column);
    });

    const inner = place(ui.el("div.k-grid__in", names, lanes), { "grid-template-columns": "4.5rem repeat(" + spec.lanes.length + ", minmax(11rem, 1fr))", "grid-template-rows": "auto " + tall, "--hour": rem(hour) });
    const box = ui.el("div.k-grid.k-tablebox", { tabindex: "0", role: "region", "aria-label": "The day, hour by hour" }, inner);
    keepPlace(at, box, isNow ? (now - range.start) / (60 * MINUTE) * hour - 2 * hour : 0, spec.date);
    return box;
  }

  /* The page is drawn anew every so often. Whoever scrolled to the evening stays there. */
  function keepPlace(at, box, wanted, date) {
    const kept = at.keep.scroll && at.keep.scroll.date === date ? at.keep.scroll : null;
    Promise.resolve().then(function () {
      const size = parseFloat(root.getComputedStyle(root.document.documentElement).fontSize) || 16;
      box.scrollTop = kept ? kept.top : Math.max(0, wanted * size);
      box.scrollLeft = kept ? kept.left : 0;
      box.addEventListener("scroll", function () { at.keep.scroll = { date: date, top: box.scrollTop, left: box.scrollLeft }; }, { passive: true });
    });
  }

  function visitBox(at, row, spec, isSecond) {
    const ui = at.ui;
    const isBack = !!spec.fits;
    const isSelf = spec.moving === row.id;
    const what = days.hasCar(row) ? days.carWords(row.vehicle, true) : list(row.services).join(", ");
    const isTable = (list(at.shop.resources).find(function (one) { return one.id === row.resourceId; }) || {}).kind === "table";
    const more = isTable ? at.plural(row.partySize || 1, "person", "people") : what;
    const state = { arrived: "Here now", done: "Done", pending: "Booking right now" }[row.status];
    const name = row.name || "Walk-in";
    const whole = [at.label(row.start, "time") + " to " + at.label(row.end, "time"), name, more, state].filter(Boolean).join(", ");
    const inside = [ui.el("b", bare(at, row.start) + " " + name), ui.el("span", isSelf ? "This is the one" : more)];
    const classes = ["is-cut", !isBack && row.status === "arrived" && "is-here", !isBack && row.status === "done" && "is-over", isBack && !isSelf && "is-back", isSecond && "is-second"].filter(Boolean).join(" ");
    if (isBack) return ui.el("div.k-visit-box", { class: classes, title: whole }, inside);
    return ui.el("button.k-visit-box", { type: "button", class: classes, "data-key": "visit-" + row.id, "aria-label": whole, title: whole, onclick: function () { at.go("visit", row.id); } }, inside);
  }

  function showBlock(at, one) {
    const layer = at.sheet({
      head: one.resourceName + ", time off", say: at.label(one.start, "day") + ", " + at.label(one.start, "time") + " to " + (days.dateOf(at, one.end - 1) === days.dateOf(at, one.start) ? "" : at.label(one.end, "day") + ", ") + at.label(one.end, "time") + (one.note ? ". " + one.note : ""),
      rows: [{ say: "Open it again", note: "It can be booked then.", open: async function () { layer.close(); const got = await days.openAgain(at, one); if (!got.ok) at.said(got.error.message, { alert: true }); else at.again(true); } }], close: "Go back"
    });
  }

  // ---------------------------------------------------------------------
  // 2. Jobs over several days: bays down the side, fourteen days across
  // ---------------------------------------------------------------------

  function isJob(at, row) {
    const resource = list(at.shop.resources).find(function (one) { return one.id === row.resourceId; });
    return !!resource && (days.dateOf(at, row.end - 1) !== days.dateOf(at, row.start) || days.onlyDays(at, resource));
  }

  function bayTable(at, data) {
    const ui = at.ui;
    const from = data.from;
    const dates = [];
    for (let i = 0; i < 14; i += 1) dates.push(at.core.time.addDays(from, i));
    const job = days.servicesOf(at).filter(function (one) { return days.modeOf(one) === "days"; });
    const bays = list(data.calendar.resources).filter(function (one) { return job.some(function (service) { return days.takers(at, [service]).some(function (bay) { return bay.id === one.id; }); }); });
    if (!bays.length) return null;
    const inner = ui.el("div.k-bays__in", ui.el("div.k-bays__day"), dates.map(function (date) {
      return ui.el("div.k-bays__day", { class: date === at.today() ? "is-today" : null }, at.label(at.core.time.toMs(date, 720), "day").slice(0, 3), ui.el("b", String(Number(date.slice(8)))));
    }));
    place(inner, { "grid-template-columns": "8rem repeat(14, minmax(0, 1fr))" });
    bays.forEach(function (bay, i) {
      const line = String(i + 2);
      inner.appendChild(place(ui.el("h2.k-bays__name", bay.name), { "grid-row": line, "grid-column": "1" }));
      dates.forEach(function (date, n) {
        const isOpen = openOf(bay, date).open.length > 0;
        const cell = isOpen && date >= at.today() ? ui.el("button.k-bays__cell", { type: "button", "data-key": "bay-" + bay.id + "-" + date, "aria-label": "Add a job, " + bay.name + ", " + days.dayWords(at, date), onclick: function () { at.go("book", null, { hand: { date: date, lines: [{ id: job[0].id, qty: 1 }] } }); } })
          : ui.el("div.k-bays__cell", { class: isOpen ? null : "is-off", title: isOpen ? null : "Closed" });
        inner.appendChild(place(cell, { "grid-row": line, "grid-column": String(n + 2) }));
      });
      const jobs = place(ui.el("div.k-bays__jobs"), { "grid-row": line, "grid-column": "2 / -1", "grid-template-columns": "repeat(14, minmax(0, 1fr))" });
      list(data.calendar.bookings).filter(function (row) { return row.resourceId === bay.id && row.status !== "no_show" && isJob(at, row); }).forEach(function (row) {
        const first = Math.max(0, dates.indexOf(days.dateOf(at, row.start)));
        const end = dates.indexOf(days.dateOf(at, row.end - 1));
        const last = end < 0 ? 13 : end;
        if (days.dateOf(at, row.end - 1) < from || days.dateOf(at, row.start) > dates[13]) return;
        const full = data.jobs[row.id] || row;
        const car = days.hasCar(full) ? days.carWords(full.vehicle, true) : null;
        const words = [car, row.name || "Walk-in"].filter(Boolean).join(". ");
        jobs.appendChild(place(ui.el("button.k-visit-box", {
          type: "button", class: row.status === "arrived" ? "is-here" : row.status === "done" ? "is-over" : null, "data-key": "job-" + row.id,
          "aria-label": words + ", " + list(row.services).join(", ") + ", drops off " + at.label(row.start, "day") + ", picks up " + at.label(row.end, "day"), title: words, onclick: function () { at.go("visit", row.id); }
        }, ui.el("b", car || row.name || "Walk-in"), car ? ui.el("span", row.name || "Walk-in") : null), { "grid-column": (first + 2 - 1) + " / " + (last + 2) }));
      });
      inner.appendChild(jobs);
    });
    return ui.el("div.k-bays.k-tablebox", { tabindex: "0", role: "region", "aria-label": "Jobs over the next days" }, inner);
  }

  // ---------------------------------------------------------------------
  // 3. Sessions, and dates of a caterer beside tables
  // ---------------------------------------------------------------------

  function sessionBoxes(at, data) {
    const ui = at.ui;
    const starts = days.startsOf(at, data.day, data.sessions);
    if (!starts.length) return ui.p("No sessions " + (data.date === at.today() ? "left today." : "that day."));
    const services = [];
    starts.forEach(function (one) { if (!services.includes(one.service)) services.push(one.service); });
    return ui.el("div", { class: services.length > 1 ? "k-starts" : null }, services.map(function (service) {
      return ui.el("section", ui.head(service.name, { plain: true }), ui.el("div", { class: services.length > 1 ? null : "k-starts" }, starts.filter(function (one) { return one.service === service; }).map(function (one) {
        const isFull = one.taken >= one.capacity;
        return ui.el("section.k-start", { "aria-label": at.label(one.start, "time") + ", " + days.takenWords(one) },
          ui.el("div.k-start__top", ui.el("b", at.label(one.start, "time")), one.name ? ui.el("span", one.name) : null, ui.el("span.is-strong", days.takenWords(one))),
          days.rosterRows(at, one.rows),
          !isFull && one.start > at.now() ? ui.buttons([{ say: "Sell a place", key: "place-" + service.id + "-" + one.start, go: ["book", null, { hand: { lines: [{ id: service.id, qty: 1 }], start: one.start, date: data.date } }] }]) : null);
      })));
    }));
  }

  function poolRows(at, data) {
    const ui = at.ui;
    const pools = list(data.calendar.resources).filter(function (one) { return one.kind === "day"; });
    const rows = data.day.bookings.filter(function (row) { return row.mode === "day"; });
    if (!pools.length || !rows.length) return null;
    return ui.el("section", ui.head(pools.map(function (pool) { const count = rows.filter(function (row) { return row.resourceId === pool.id && row.status !== "no_show"; }).length; return pool.name + (pool.capacity ? ", " + count + " of " + pool.capacity + " taken" : ""); }).join(". ")),
      ui.rows(rows.map(function (row) { return { key: "day-" + row.id, name: row.name || "Walk-in", note: list(row.lines).map(function (line) { return (line.qty > 1 ? line.qty + " " : "") + line.name; }).join(", "), right: row.dueCents ? at.money(row.dueCents) : null, go: ["visit", row.id] }; })));
  }

  // ---------------------------------------------------------------------
  // 4. The screen
  // ---------------------------------------------------------------------

  async function load(at) {
    if (at.hand.date && !at.keep.took) { at.keep.took = true; days.showDay(at, at.hand.date); }
    const date = days.shownDay(at);
    const from = days.shown.from;
    const hasJobs = days.servicesOf(at).some(function (one) { return days.modeOf(one) === "days"; });
    const range = days.onlyDates(at) ? { from: at.today(), to: at.core.time.addDays(at.today(), 29) } : { from: from, to: at.core.time.addDays(from, hasJobs ? 13 : 6) };
    const [calendar, day] = await Promise.all([at.ask("calendar", range), at.ask("today", { date: date })]);
    if (!calendar.ok) return calendar;
    if (!day.ok) return day;
    const sessions = {};
    for (const service of days.servicesOf(at).filter(function (one) { return days.modeOf(one) === "session"; })) {
      const got = await at.ask("slots", { lines: [{ id: service.id, qty: 1 }], date: date, all: true });
      if (got.ok) sessions[service.id] = got.slots;
    }
    // The bars name the car. The calendar only knows the client, so the days on which a job starts are asked for.
    const jobs = {};
    if (hasJobs) {
      const wanted = Array.from(new Set(calendar.bookings.filter(function (row) { return isJob(at, row); }).map(function (row) { const start = days.dateOf(at, row.start); return start < from ? from : start; })));
      (await Promise.all(wanted.map(function (one) { return at.ask("today", { date: one }); }))).forEach(function (got) { if (got.ok) got.bookings.forEach(function (row) { if (row.mode === "days") jobs[row.id] = { vehicle: row.vehicle }; }); });
    }
    return { ok: true, date: date, from: from, calendar: calendar, day: day, sessions: sessions, jobs: jobs };
  }

  function draw(at, data) {
    const ui = at.ui;
    const date = days.shownDay(at);
    const slab = { say: "Add a booking", go: ["book", null, { hand: { date: date >= at.today() ? date : null } }], other: days.calendarOther(at, date, null) };
    if (days.onlyDates(at)) return { title: "Calendar", class: "k-page--wide", body: [ui.el("h1.k-day", { tabindex: "-1" }, "Calendar"), ui.slabSpot(), days.sampleHours(at), ui.el("div.k-story", days.datesList(at, data.calendar))], slab: slab };
    // The list of a phone and this grid share an address, so the last answer may be the other one's.
    const isHere = data.date === date && data.from === days.shown.from && !!data.jobs;
    const again = function () { at.redraw(); at.again(true); };
    const body = [ui.el("div.k-bar", ui.el("h1.k-day", { tabindex: "-1" }, days.longDay(date)), days.week(at, {
      from: days.shown.from, date: date, on: function (day) { days.showDay(at, day); again(); }, turn: function (from) { days.turnWeek(at, from); again(); },
      info: function (day) { return isHere && days.isClosed(data.calendar, day) ? { soft: true, note: "Closed" } : {}; },
      words: [date !== at.today() ? { say: "Today", key: "go-today", open: function () { days.shown.from = null; days.showDay(at, at.today()); again(); } } : null]
    })), ui.slabSpot(), days.sampleHours(at)];
    if (!isHere) return { title: "Calendar", class: "k-page--wide", body: body.concat(ui.soft("Getting " + days.nearDay(at, date))), slab: slab };
    body.push(days.stillBooked(at, data), days.prepRow(at, data.day));

    const lanes = list(data.calendar.resources).filter(function (one) { return !["session", "day"].includes(one.kind) && !days.onlyDays(at, list(at.shop.resources).find(function (own) { return own.id === one.id; }) || one); });
    const has = function (mode) { return days.servicesOf(at).some(function (one) { return days.modeOf(one) === mode; }); };
    const ids = lanes.map(function (one) { return one.id; });
    const rows = data.day.bookings.filter(function (row) { return ids.includes(row.resourceId); });
    if (has("days")) body.push(bayTable(at, data));
    if (lanes.length && (has("appointment") || has("table"))) {
      const least = Math.min.apply(null, days.servicesOf(at).filter(function (one) { return ["appointment", "table"].includes(days.modeOf(one)) && one.minutes; }).map(function (one) { return one.minutes; }));
      const gaps = date >= at.today() ? Console.openings(data.calendar, date, at.now(), least).map(function (gap) { return Object.assign({ least: least }, gap); }) : [];
      body.push(hourGrid(at, { date: date, calendar: data.calendar, lanes: lanes, rows: rows, gaps: gaps }) || ui.p("Closed" + (date === at.today() ? " today." : " that day.")));
      if (!rows.length && !days.isClosed(data.calendar, date)) body.push(ui.soft("Nobody booked " + (date === at.today() ? "today." : "that day.")));
    }
    if (has("session")) body.push(sessionBoxes(at, data));
    body.push(poolRows(at, data));
    return { title: "Calendar", class: "k-page--wide" + (has("days") || has("session") ? "" : " k-page--full"), body: body, slab: slab };
  }

  // ---------------------------------------------------------------------
  // 5. Moving a visit on the grid: tap a time that fits, then the slab
  // ---------------------------------------------------------------------

  function drawMove(at, got) {
    const ui = at.ui;
    const row = days.visitRow(at, got);
    if (days.cannotMove(at, row) || !["appointment", "table"].includes(row.mode)) return days.drawMove(at, got);
    const pick = at.keep.grid = at.keep.grid || (function () { const own = days.dateOf(at, row.start); const date = own >= at.today() ? own : at.today(); return { date: date, from: date, typing: false }; })();
    const request = days.moveRequest(row);
    const calendar = days.look(at, "calendar", { from: pick.from, to: at.core.time.addDays(pick.from, 6) });
    const free = days.look(at, "slots", Object.assign({ date: pick.date, each: true }, request));
    const slot = at.keep.slot;
    const who = at.first(row.name) || "the walk-in";
    const name = function (id) { const found = list(at.shop.resources).find(function (one) { return one.id === id; }); return found ? found.name : null; };
    const body = [
      ui.el("div.k-bar", ui.el("h1.k-day", { tabindex: "-1" }, "Move " + who), days.week(at, {
        from: pick.from, date: pick.date, least: at.today(), on: function (date) { pick.date = date; pick.typing = false; at.redraw(); }, turn: function (from) { pick.from = pick.date = from < at.today() ? at.today() : from; at.redraw(); },
        info: function (date) { return calendar && calendar.ok !== false && days.isClosed(calendar, date) ? { soft: true, note: "Closed" } : {}; }
      })),
      ui.slabSpot(),
      ui.el("p.is-strong", { "aria-live": "polite" }, slot ? "Move " + who + " to " + days.inWords(at, slot.start) + (name(slot.resourceId) ? (row.mode === "table" ? ", " : " with ") + name(slot.resourceId) : "") + "? " + days.toldWords(at, row) : "Now " + days.visitWords(at, row) + " Tap a time that fits on " + days.longDay(pick.date) + ".")
    ];
    if (!calendar || !free) body.push(ui.soft("Getting the times"));
    else if (calendar.ok === false || free.ok === false) body.push(ui.p((calendar.error || free.error).message));
    else {
      const lanes = days.takers(at, request.lines).map(function (one) { return laneOf(calendar, one.id); }).filter(Boolean);
      const rows = calendar.bookings.filter(function (one) { return days.dateOf(at, one.start) === pick.date && lanes.some(function (lane) { return lane.id === one.resourceId; }); });
      if (!free.slots.length) body.push(ui.p(free.message || (free.reason === "closed" ? "Closed that day." : "Nothing fits that day for " + Math.round((row.end - row.start) / MINUTE) + " minutes.")));
      const fits = free.slots.concat(slot && days.dateOf(at, slot.start) === pick.date && !free.slots.some(function (one) { return one.start === slot.start && one.resourceId === slot.resourceId; }) ? [slot] : []);
      body.push(hourGrid(at, { date: pick.date, calendar: calendar, lanes: lanes, rows: rows, gaps: [], fits: fits, chosen: slot, moving: row.id, onFit: function (one) { at.keep.slot = one; at.redraw(); } }));
      if (!pick.typing) body.push(ui.buttons([{ say: "Another time", key: "another-time", open: function () { pick.typing = true; at.redraw(); } }]));
      else {
        const box = ui.box({ name: "time", label: "What time?", type: "time", need: "Type a time.", attrs: { step: 300 } });
        body.push(ui.el("div.k-story", box, ui.buttons([{ say: "Use this time", key: "use-time", open: async function () {
          const value = box.read();
          if (value === undefined) return;
          const start = at.core.time.toMs(pick.date, days.minutesOf(value));
          const found = await days.freeAt(at, request, start, null);
          if (!found.ok) { box.fail(found.why); return; }
          at.keep.slot = { start: start, end: start + row.end - row.start, resourceId: found.resourceId };
          at.redraw();
        } }])));
      }
    }
    return { title: "Move", class: "k-page--wide k-page--full", body: body, slab: days.moveSlab(at, row, slot) };
  }

  Console.add({ screens: {
    grid: { place: "wide", title: "Calendar", getting: "the calendar", word: "calendar", clock: true, load: load, draw: draw },
    "calendar-move": { place: "wide", title: "Move", getting: "the visit", load: function (at) { return at.ask("booking.get", { id: at.id }); }, draw: drawMove }
  } });
})(typeof globalThis !== "undefined" ? globalThis : this);
