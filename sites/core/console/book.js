/* The owner console: the calendar as a list, adding a booking, moving it, changing it, the same again, the waiting
   list, time off and closing a day. The big calendar of a desktop is in calendar.js and uses CoreConsole.days, the
   parts at the end of this file.

   Nothing here works out a price or a free time by itself: both are asked for, and the core checks them once more
   when the booking is made. */

(function (root) {
  "use strict";

  const MINUTE = 60 * 1000;
  const DAY = 24 * 60 * MINUTE;
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  const Console = root.CoreConsole;

  function list(value) {
    return Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
  }

  function capital(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function given(value) {
    return value !== null && value !== undefined;
  }

  // ---------------------------------------------------------------------
  // 1. Days and times
  // ---------------------------------------------------------------------

  /* The day the calendar shows. The list, the grid and the visit opened from it all look at the same one. */
  const shown = { date: null, from: null, sort: null };

  function showDay(at, date) {
    shown.date = date;
    if (!shown.from || date < shown.from || date > at.core.time.addDays(shown.from, 6)) shown.from = date;
  }

  /* A week on or back, on the same day of it. */
  function turnWeek(at, from) {
    shown.date = at.core.time.addDays(shown.date, from > shown.from ? 7 : -7);
    shown.from = from;
  }

  function shownDay(at) {
    if (!shown.date) showDay(at, at.today());
    return shown.date;
  }

  function noon(at, date) {
    return at.core.time.toMs(date, 12 * 60);
  }

  function dateOf(at, ms) {
    return at.core.time.parts(ms).date;
  }

  function weekdayOf(date) {
    return new Date(date + "T00:00:00Z").getUTCDay();
  }

  function isDate(text) {
    return /^\d{4}-\d{2}-\d{2}$/.test(text || "") && !isNaN(new Date(text + "T00:00:00Z"));
  }

  /* "Thu, Jan 7" */
  function dayWords(at, date) {
    return at.label(noon(at, date), "day");
  }

  /* "Thursday, January 7" */
  function longDay(date) {
    const bits = date.split("-").map(Number);
    return WEEKDAYS[weekdayOf(date)] + ", " + MONTHS[bits[1] - 1] + " " + bits[2];
  }

  /* "Thursday" when it is within a week, otherwise "Thu, Jan 21": "Thursday is closed" must not be the wrong one. */
  function nearDay(at, date) {
    const today = at.today();
    if (date === today) return "Today";
    return date > today && date < at.core.time.addDays(today, 7) ? WEEKDAYS[weekdayOf(date)] : dayWords(at, date);
  }

  /* "Thu 3:00 PM", "Today 3:00 PM", "Thu, Jan 21, 3:00 PM" */
  function whenWords(at, ms) {
    const date = dateOf(at, ms);
    const today = at.today();
    const time = at.label(ms, "time");
    if (date === today) return "Today " + time;
    if (date > today && date < at.core.time.addDays(today, 7)) return WEEKDAYS[weekdayOf(date)].slice(0, 3) + " " + time;
    return dayWords(at, date) + ", " + time;
  }

  /* The same inside a sentence: "Steve is booked, today 4:25 PM". */
  function inWords(at, ms) {
    return whenWords(at, ms).replace(/^Today/, "today");
  }

  function shortTime(at, ms, isShort) {
    const text = at.label(ms, "time");
    return isShort ? text.replace(/\s?PM$/i, "") : text;
  }

  function isAfternoon(at, times) {
    return times.length > 0 && times.every(function (ms) { return at.core.time.parts(ms).minutes >= 12 * 60; });
  }

  function longWords(at, minutes) {
    if (minutes < 90) return minutes + " min";
    const hours = Math.floor(minutes / 60);
    return at.plural(hours, "hour") + (minutes % 60 ? " " + (minutes % 60) + " min" : "");
  }

  /* "15:30" from a time box -> minutes past midnight */
  function minutesOf(text) {
    const found = /^(\d{1,2}):(\d{2})/.exec(text || "");
    return found ? Number(found[1]) * 60 + Number(found[2]) : null;
  }

  function boxTime(at, ms) {
    const parts = at.core.time.parts(ms);
    return String(Math.floor(parts.minutes / 60)).padStart(2, "0") + ":" + String(parts.minutes % 60).padStart(2, "0");
  }

  /* Seven days across the page. info(date) -> { note, soft }  "Closed", "Full" */
  function week(at, spec) {
    const ui = at.ui;
    const days = [];
    for (let i = 0; i < 7; i += 1) days.push(at.core.time.addDays(spec.from, i));
    return ui.el("div.k-weekbox",
      ui.el("div.k-week", { role: "group", "aria-label": "Days" }, days.map(function (date) {
        const info = (spec.info && spec.info(date)) || {};
        const isOn = date === spec.date;
        return ui.el("button.k-week__day", {
          type: "button", "data-key": "day-" + date, "aria-pressed": String(isOn), class: [info.soft && "is-soft", isOn && "is-on", date === at.today() && "is-today"].filter(Boolean).join(" ") || null,
          "aria-label": longDay(date) + (info.note ? ", " + info.note : ""), onclick: function () { spec.on(date); }
        }, ui.el("span", WEEKDAYS[weekdayOf(date)].slice(0, 3)), ui.el("b", String(Number(date.slice(8)))), info.note ? ui.el("small", info.note) : null);
      })),
      ui.el("div.k-wordrow.k-week__words",
        spec.least && spec.from <= spec.least ? null : ui.word({ say: "Earlier", key: "earlier", open: function () { spec.turn(at.core.time.addDays(spec.from, -7)); } }),
        ui.word({ say: "Later", key: "later", open: function () { spec.turn(at.core.time.addDays(spec.from, 7)); } }), spec.words ? spec.words.filter(Boolean).map(ui.word) : null));
  }

  // ---------------------------------------------------------------------
  // 2. What a visit is, and asking the core while a page is being filled in
  // ---------------------------------------------------------------------

  function modeOf(service) {
    return (service && service.mode) || "appointment";
  }

  function servicesOf(at) {
    return list(at.shop.services).filter(function (one) { return !one.hidden; });
  }

  function serviceOf(at, id) {
    return list(at.shop.services).find(function (one) { return one.id === id; }) || null;
  }

  function findIn(rows, id) {
    return list(rows).find(function (one) { return one.id === id; }) || null;
  }

  /* Who or what can do this. */
  function takers(at, lines) {
    const services = lines.map(function (line) { return serviceOf(at, line.id); }).filter(Boolean);
    return list(at.shop.resources).filter(function (one) {
      return services.length && services.every(function (service) {
        return (one.kind || "staff") === (service.resourceKind || "staff") && (!list(service.resources).length || service.resources.includes(one.id)) && (!list(one.services).length || one.services.includes(service.id));
      });
    });
  }

  /* Is this bay only for jobs that take days? Then it has no openings of 45 minutes to offer. */
  function onlyDays(at, resource) {
    const does = servicesOf(at).filter(function (service) { return takers(at, [service]).some(function (one) { return one.id === resource.id; }); });
    return does.length > 0 && does.every(function (service) { return modeOf(service) === "days"; });
  }

  function firstName(at, name) {
    return at.first(name) || "the walk-in";
  }

  function carWords(car, isShort) {
    if (!car) return "";
    const name = (isShort ? [car.color, car.model || car.make] : [car.year, car.make, car.model]).filter(Boolean).join(" ");
    const text = [name, isShort ? null : car.color, isShort ? null : car.plate].filter(Boolean).join(", ");
    return text ? capital(text) : "";
  }

  function placesOf(row) {
    return list(row.lines).reduce(function (sum, line) { return sum + (line.qty || 1); }, 0) || 1;
  }

  function placeWords(address) {
    return address ? [address.line1, address.line2, address.city].filter(Boolean).join(", ") : "";
  }

  function hasCar(row) {
    return !!(row.vehicle && (row.vehicle.model || row.vehicle.make));
  }

  /* The lines of a booking as they are asked for. Prices never go along. */
  function askLines(lines) {
    return list(lines).map(function (line) {
      const variants = {};
      if (Array.isArray(line.variants)) line.variants.forEach(function (one) { variants[one.id] = one.choice; }); else Object.assign(variants, line.variants);
      return { id: line.id, qty: line.qty || 1, options: list(line.options).map(function (one) { return typeof one === "string" ? one : one.id; }), variants: variants };
    });
  }

  /* A page that looks the same as the last one is not put on the screen again, but its slab is. Where the slab reads
     boxes, they have to be the ones on the screen: this mark makes every drawing its own. */
  let drawings = 0;
  function mark(at) {
    drawings += 1;
    return at.ui.el("span", { hidden: true, "data-drawing": String(drawings) });
  }

  /* Asks once and draws the page again when the answer is there. null until then. */
  function look(at, op, args) {
    const known = at.keep.looked = at.keep.looked || {};
    const key = op + JSON.stringify(args);
    if (!known[key]) {
      known[key] = { got: null };
      (op === "quote" ? at.core.quote(args) : at.ask(op, args)).then(function (got) {
        known[key].got = got;
        if (at.keep.looked === known) at.redraw();
      });
    }
    return known[key].got;
  }

  /* Free times go stale: after anything was booked or moved they are asked for again. */
  function forget(at) {
    at.keep.looked = {};
  }

  // ---------------------------------------------------------------------
  // 3. What are they having? Shared by a new booking and a change
  // ---------------------------------------------------------------------

  function newLine(service, from) {
    const line = { id: service.id, qty: (from && from.qty) || (service.qty && service.qty.min) || 1, options: [], variants: {} };
    if (from) Object.assign(line, askLines([from])[0]);
    return line;
  }

  function choicesOf(at, service) {
    return list(service.variants).map(function (id) { return findIn(at.shop.variants, id); }).filter(Boolean);
  }

  function optionsOf(at, ids) {
    return list(ids).map(function (id) { return findIn(at.shop.options, id); }).filter(function (one) { return one && !one.hidden; });
  }

  /* What is still to be chosen, as a sentence, or null. */
  function missingIn(at, state) {
    if (!state.lines.length) return "Choose what they are having.";
    for (const line of state.lines) {
      const service = serviceOf(at, line.id);
      if (!service) return "One of these is not offered any more. Take it off.";
      for (const variant of choicesOf(at, service)) if (!line.variants[variant.id]) return variant.name + ": choose one.";
      for (const group of list(service.groups)) if (list(group.options).filter(function (id) { return line.options.includes(id); }).length < (group.min || 0)) return group.name + ": choose at least " + group.min + ".";
    }
    return null;
  }

  function stateMode(at, state) {
    return state.lines.length ? modeOf(serviceOf(at, state.lines[0].id)) : null;
  }

  function priceWords(at, service) {
    const prices = list(service.schedule).map(function (one) { return one.priceCents; }).filter(given);
    const cents = prices.length ? Math.min.apply(null, prices.concat(given(service.priceCents) ? [service.priceCents] : [])) : service.priceCents;
    if (!cents) return modeOf(service) === "table" ? "" : given(cents) ? "Free" : "";
    const isFrom = service.from || prices.some(function (one) { return one !== cents; });
    // Catering is priced by the guest: the qty says what one is.
    return (isFrom ? "from " : "") + at.money(cents) + (service.qty && service.qty.label && service.qty.max > 1 ? " each" : "");
  }

  function lengthWords(at, service) {
    const mode = modeOf(service);
    if (mode === "days") return at.plural(service.days || 1, "day");
    if (mode === "day" || !service.minutes) return mode === "table" ? "A table" : null;
    return longWords(at, service.minutes);
  }

  function addWords(at, cents, minutes) {
    return [cents ? (cents > 0 ? "+" : "-") + at.money(Math.abs(cents)) : null, minutes ? "+" + minutes + " min" : null].filter(Boolean).join(", ");
  }

  /* Numbers to tap: how many guests, how many places. */
  function numbers(at, spec) {
    const ui = at.ui;
    const all = [];
    for (let n = spec.min; n <= spec.max; n += 1) all.push(n);
    return ui.el("div.k-section", { role: "group", "aria-label": spec.label }, ui.el("p.is-strong", spec.label),
      ui.el("div.k-numbers", all.map(function (n) { return ui.button({ say: String(n), label: at.plural(n, spec.one, spec.many), key: spec.key + "-" + n, on: n === spec.value, open: function () { spec.on(n); } }); })));
  }

  /* state: { lines, party, adding }. changed() is called after every choice. */
  function whatPart(at, state, changed, more) {
    const ui = at.ui;
    const spec = more || {};
    const out = [];
    const mode = stateMode(at, state);
    const isPicking = !state.lines.length || state.adding;

    state.lines.forEach(function (line, i) {
      const service = serviceOf(at, line.id);
      if (!service) { out.push(ui.rows([{ key: "line-" + i, name: "Not offered any more", word: { say: "Take it off", open: function () { state.lines.splice(i, 1); changed(); } } }])); return; }
      const length = lengthWords(at, service);
      out.push(ui.rows([{
        key: "line-" + i + "-" + line.id, name: service.name, note: [[length, priceWords(at, service)].filter(Boolean).join(", ")],
        word: state.adding ? null : { say: state.lines.length > 1 ? "Take off" : "Change", key: "what-change", label: (state.lines.length > 1 ? "Take off " : "Change ") + service.name, open: function () { if (state.lines.length > 1) state.lines.splice(i, 1); else state.adding = "instead"; changed(); } }
      }]));
      if (state.adding) return;
      choicesOf(at, service).forEach(function (variant) {
        out.push(ui.box({
          name: "variant-" + i + "-" + variant.id, label: variant.name, type: "choice", value: line.variants[variant.id] || "",
          choices: variant.choices.map(function (one) {
            const own = (service.variantAdds && service.variantAdds[one.id]) || {};
            return { id: one.id, name: one.name, note: addWords(at, given(own.addCents) ? own.addCents : one.addCents, given(own.addMinutes) ? own.addMinutes : one.addMinutes) || null };
          }),
          on: function (value) { line.variants[variant.id] = value; changed(); }
        }));
      });
      const tick = function (option) {
        return ui.box({
          name: "option-" + i + "-" + option.id, label: option.name + (addWords(at, option.priceCents, option.minutes) ? ", " + addWords(at, option.priceCents, option.minutes) : ""), type: "check", value: line.options.includes(option.id),
          on: function (value) { line.options = line.options.filter(function (id) { return id !== option.id; }).concat(value ? [option.id] : []); changed(); }
        });
      };
      list(service.groups).forEach(function (group) {
        out.push(ui.el("div.k-section", { role: "group", "aria-label": group.name }, ui.el("p.is-strong", group.name + (group.min ? ", choose " + (group.max === group.min ? group.min : "at least " + group.min) : "")), optionsOf(at, group.options).map(tick)));
      });
      const extras = optionsOf(at, service.options);
      if (extras.length) {
        const count = extras.filter(function (one) { return line.options.includes(one.id); }).length;
        out.push(ui.rows([ui.fold({ key: "extras-" + i, name: "Add to it", note: count ? extras.filter(function (one) { return line.options.includes(one.id); }).map(function (one) { return one.name; }).join(", ") : null, body: function () { return extras.map(tick); } })]));
      }
      const own = modeOf(service);
      const qty = service.qty || { min: 1, max: 1, step: 1, label: "" };
      if (own === "session") {
        out.push(numbers(at, { key: "places", label: "How many places?", min: 1, max: Math.min(service.capacity || 8, qty.max || 8, 8), value: line.qty, one: "place", on: function (n) { line.qty = n; changed(); } }));
      } else if (own === "day" || (qty.label && qty.max > 1)) {
        const range = "From " + qty.min + " to " + qty.max + (qty.step > 1 ? ", in steps of " + qty.step : "") + ".";
        const isRight = function (n) { return n >= qty.min && n <= qty.max && !((n - qty.min) % (qty.step || 1)); };
        const amount = ui.box({
          name: "qty-" + i, label: "How many " + (qty.label || "of them") + "?", type: "number", value: line.qty, help: range,
          saved: function (value) { if (isRight(Number(value))) { line.qty = Number(value); changed(); } else amount.fail(range); }
        });
        out.push(amount);
      }
    });

    if (mode === "table" && !state.adding) {
      const service = serviceOf(at, state.lines[0].id);
      out.push(numbers(at, { key: "party", label: "How many people?", min: service.partyMin || 1, max: Math.min(service.partyMax || 8, 20), value: state.party, one: "person", many: "people", on: function (n) { state.party = n; changed(); } }));
    }

    if (isPicking) {
      // Something else on the same visit is done the same way. A table and a haircut are two bookings.
      const offered = servicesOf(at).filter(function (one) { return !(state.adding === true || spec.mode) || modeOf(one) === (spec.mode || mode); }).filter(function (one) { return state.adding !== true || !state.lines.some(function (line) { return line.id === one.id; }); });
      const groups = [];
      offered.forEach(function (one) { const name = one.group || ""; let group = groups.find(function (g) { return g.name === name; }); if (!group) groups.push(group = { name: name, rows: [] }); group.rows.push(one); });
      groups.forEach(function (group) {
        if (group.name && groups.length > 1) out.push(ui.el("p.k-soft.k-group", group.name));
        out.push(ui.rows(group.rows.map(function (service) {
          return {
            key: "service-" + service.id, name: service.name, note: lengthWords(at, service), right: priceWords(at, service),
            open: function () { const line = newLine(service); if (state.adding === true) state.lines.push(line); else state.lines = [line]; choicesOf(at, service).forEach(function (one) { if (one.choices.length === 1) line.variants[one.id] = one.choices[0].id; }); state.adding = false; at.keep.typed = dropTyped(at.keep.typed); changed(); }
          };
        })));
      });
      if (!offered.length) out.push(ui.p("There is nothing else to add."));
      if (state.adding) out.push(ui.buttons([{ say: "Leave it as it is", open: function () { state.adding = false; changed(true); } }]));
    } else if (mode === "appointment" && state.lines.length < 4 && servicesOf(at).filter(function (one) { return modeOf(one) === mode; }).length > state.lines.length) {
      out.push(ui.word({ say: "Add another service", key: "add-service", open: function () { state.adding = true; changed(true); } }));
    }
    return out;
  }

  /* The boxes of a line that is gone must not fill in the next one. */
  function dropTyped(typed) {
    const out = {};
    Object.keys(typed || {}).forEach(function (name) { if (!/^(variant|option|qty)-/.test(name)) out[name] = typed[name]; });
    return out;
  }

  // ---------------------------------------------------------------------
  // 4. When? The next openings, another day, any other time. Shared by a new booking and a move
  // ---------------------------------------------------------------------

  const NONE = {
    closed: "Closed that day.", full: "Full that day.", too_soon: "It is too late for that day.", too_far: "That is further ahead than this shop takes bookings.",
    out_of_area: "That ZIP is outside the area.", not_that_day: "The van is somewhere else that day."
  };

  function noneWords(at, got, minutes) {
    if (got.message) return got.message;
    if (got.reason === "full" || !got.reason) return minutes ? "Nothing fits that day for " + minutes + " minutes." : "Full that day.";
    return NONE[got.reason] || "Nothing is free that day.";
  }

  /* The minutes a request takes, from the core's own quote. */
  function minutesFor(at, request) {
    const quote = at.core.local.quote({ kind: "booking", lines: request.lines, partySize: request.partySize });
    return quote && quote.ok ? quote.minutes : 0;
  }

  /* pick: the state of the picker { date, from, person, typing }. request: { lines, partySize, postal, moving }. */
  function whenPart(at, pick, request, more) {
    const ui = at.ui;
    const spec = more || {};
    const mode = modeOf(serviceOf(at, request.lines[0].id));
    const people = ["table", "session", "day", "days"].includes(mode) ? [] : takers(at, request.lines);
    const ask = Object.assign({}, request, pick.person ? { resourceId: pick.person } : null);
    const nameOf = function (id) { const found = findIn(at.shop.resources, id); return found && people.length > 1 || found && mode === "days" ? found.name : null; };
    const out = [];

    if (people.length > 1 && people.length < 12) {
      out.push(ui.el("div.k-wordrow", { role: "group", "aria-label": "With whom" }, [{ say: "Anyone", key: "with-any", on: !pick.person, open: function () { pick.person = null; at.redraw(); } }].concat(people.map(function (one) {
        return { say: one.name, key: "with-" + one.id, on: pick.person === one.id, open: function () { pick.person = one.id; at.redraw(); } };
      })).map(ui.word)));
    }

    const times = function (slots, withDay) {
      return ui.el("div.k-times", slots.map(function (slot) {
        const who = nameOf(slot.resourceId);
        const left = given(slot.left) && (mode === "session" || mode === "day") ? slot.left + " left" : null;
        const day = nearDay(at, dateOf(at, slot.start));
        const isWhole = mode === "day" && slot.label === at.label(slot.start, "day");
        const under = mode === "days" ? ["Ready " + dayWords(at, dateOf(at, slot.end)), who] : [withDay && !isWhole ? (day === "Today" ? day : /^\w+day$/.test(day) ? day.slice(0, 3) : day) : null, who ? "with " + who : null, slot.kind || null, left];
        const isOn = !!(spec.chosen && spec.chosen.start === slot.start && (!spec.chosen.resourceId || !slot.resourceId || spec.chosen.resourceId === slot.resourceId));
        return ui.el("button.k-btn.k-time", { type: "button", "data-key": "slot-" + slot.start + "-" + (slot.resourceId || ""), "aria-pressed": String(isOn), onclick: function () { spec.on(slot); } },
          ui.el("b", isWhole ? dayWords(at, dateOf(at, slot.start)) : mode === "days" ? dayWords(at, dateOf(at, slot.start)) : at.label(slot.start, "time")), under.filter(Boolean).length ? ui.el("span", under.filter(Boolean).join(", ")) : null);
      }));
    };

    if (!pick.date) {
      const next = pick.next || look(at, "next", Object.assign({ count: 6, scan: 30 }, ask));
      if (!next) out.push(ui.soft("Getting the next openings"));
      else if (next.ok === false) out.push(ui.p(next.error.message));
      else if (!next.slots.length) out.push(ui.p(next.message || (next.reason === "out_of_area" ? NONE.out_of_area : "Nothing is free in the next 30 days.")));
      else out.push(times(next.slots, true));
      out.push(ui.buttons([{ say: "Another day", key: "another-day", open: function () { pick.next = null; pick.date = spec.date || (next && next.slots && next.slots[0] && dateOf(at, next.slots[0].start)) || at.today(); pick.from = pick.date; at.redraw(); } }]));
      return out;
    }

    const days = look(at, "days", Object.assign({ from: pick.from, count: 7 }, ask));
    const infoOf = function (date) {
      const day = days && days.ok !== false && list(days.days).find(function (one) { return one.date === date; });
      if (!day) return {};
      return day.open ? { note: mode === "session" || mode === "day" ? day.left + " left" : null } : { soft: true, note: { closed: "Closed", full: "Full", not_that_day: "No van", too_soon: "Past", short_day: "Full" }[day.reason] || "None" };
    };
    out.push(week(at, {
      from: pick.from, date: pick.date, least: at.today(), info: infoOf,
      on: function (date) { pick.date = date; pick.typing = false; at.redraw(); },
      turn: function (from) { pick.from = from < at.today() ? at.today() : from; pick.date = pick.from; pick.typing = false; at.redraw(); },
      words: [{ say: "Next openings", key: "next-openings", open: function () { pick.date = null; pick.typing = false; at.redraw(); } }]
    }));
    out.push(ui.el("p.is-strong", longDay(pick.date)));
    const got = look(at, "slots", Object.assign({ date: pick.date }, ask));
    if (!got) out.push(ui.soft("Getting the times"));
    else if (got.ok === false) out.push(ui.p(got.error.message));
    else if (!got.slots.length) out.push(ui.p(noneWords(at, got, minutesFor(at, request))));
    else out.push(times(got.slots, false));

    // The grid of times is for the site. At the desk any five minutes that are free will do.
    if (["appointment", "table"].includes(mode) && got && got.ok !== false && got.reason !== "closed") {
      if (!pick.typing) out.push(ui.buttons([{ say: "Another time", key: "another-time", open: function () { pick.typing = true; at.redraw(); } }]));
      else {
        const box = ui.box({ name: "time", label: "What time?", type: "time", need: "Type a time.", attrs: { step: 300 } });
        out.push(box, ui.buttons([{ say: "Use this time", key: "use-time", open: async function () {
          const value = box.read();
          if (value === undefined) return;
          const start = at.core.time.toMs(pick.date, minutesOf(value));
          const fits = await freeAt(at, request, start, pick.person);
          if (!fits.ok) { box.fail(fits.why); return; }
          spec.on({ start: start, end: start + minutesFor(at, request) * MINUTE, resourceId: fits.resourceId });
        } }]));
      }
    }
    return out;
  }

  /* Can somebody start then? Looked up in the open stretches of that day; the core checks it again when it is booked. */
  async function freeAt(at, request, start, person) {
    const minutes = minutesFor(at, request);
    if (start < at.now() - 5 * MINUTE) return { ok: false, why: "That time is over." };
    if (Math.round(start / MINUTE) % 5) return { ok: false, why: "Any five minutes, like 2:35." };
    const date = dateOf(at, start);
    const got = await at.ask("calendar", { from: date, to: date });
    if (!got.ok) return { ok: false, why: got.error.message };
    if (request.moving) got.bookings = got.bookings.filter(function (row) { return row.id !== request.moving; });
    const can = takers(at, request.lines).map(function (one) { return one.id; }).filter(function (id) {
      const seats = (findIn(at.shop.resources, id) || {}).seats;
      return (!person || person === id) && (!seats || !request.partySize || request.partySize <= seats.max);
    });
    const now = Math.min(at.now(), start);
    const gap = Console.openings(got, date, now, 1).find(function (one) { return can.includes(one.resourceId) && one.start <= start && one.end >= start + minutes * MINUTE; });
    if (gap) return { ok: true, resourceId: gap.resourceId };
    const name = person ? (findIn(at.shop.resources, person) || {}).name : null;
    return { ok: false, why: (name ? name + " is not free" : "Nobody is free") + " then for " + longWords(at, minutes) + "." };
  }

  /* The one line a chosen time becomes. */
  function slotWords(at, slot, mode) {
    if (mode === "day" && (!slot.label || slot.label === at.label(slot.start, "day"))) return dayWords(at, dateOf(at, slot.start));
    if (mode === "days") return "drop off " + inWords(at, slot.start);
    return inWords(at, slot.start);
  }

  // ---------------------------------------------------------------------
  // 5. Add a booking
  // ---------------------------------------------------------------------

  function startBook(at) {
    const hand = at.hand;
    const state = at.keep.book = { lines: [], party: 2, adding: false, slot: null, pick: {}, who: null, isNew: false, hold: "none", postal: "", walkIn: !!hand.walkIn };
    list(hand.lines).forEach(function (line) { const service = serviceOf(at, line.id); if (service && !service.hidden) state.lines.push(newLine(service, line)); });
    if (!state.lines.length && servicesOf(at).length === 1) state.lines.push(newLine(servicesOf(at)[0]));
    if (hand.partySize) state.party = hand.partySize;
    if (hand.start) state.slot = { start: hand.start, resourceId: hand.resourceId || null };
    else if (hand.date && hand.date >= at.today()) state.pick = { date: hand.date, from: hand.date, person: resourceFor(at, hand.resourceId) };
    else if (hand.resourceId) state.pick = { person: resourceFor(at, hand.resourceId) };
    // The same again: at the time after which people come back, or four weeks from today.
    if (hand.again && state.lines.length && !hand.start) {
      const again = serviceOf(at, state.lines[0].id).againDays || 28;
      state.pick.date = state.pick.from = at.core.time.addDays(at.today(), again);
    }
    if (hand.clientId) state.who = { id: hand.clientId, name: hand.name || "This client" };
    else if (hand.contact || (hand.name && !hand.walkIn)) {
      state.isNew = true;
      at.keep.typed = Object.assign({}, at.keep.typed, { name: (hand.contact && hand.contact.name) || hand.name || "", phone: (hand.contact && hand.contact.phone) || "", email: (hand.contact && hand.contact.email) || "" });
    }
    return state;
  }

  /* A table or a session is no person to ask for. */
  function resourceFor(at, id) {
    const found = findIn(at.shop.resources, id);
    return found && ["staff", "van"].includes(found.kind || "staff") ? id : null;
  }

  function requestOf(at, state) {
    const mode = stateMode(at, state);
    const out = { lines: askLines(state.lines) };
    if (mode === "table") out.partySize = state.party;
    if (needsZip(at, state) && state.postal) out.postal = state.postal;
    return out;
  }

  function needsZip(at, state) {
    return state.lines.some(function (line) { const service = serviceOf(at, line.id); return service && (service.resourceKind === "van" || service.address); });
  }

  function isVan(at, state) {
    return state.lines.some(function (line) { const service = serviceOf(at, line.id); return service && service.resourceKind === "van"; });
  }

  /* The time was chosen for something shorter. Is it still long enough? */
  async function checkSlot(at, state) {
    const slot = state.slot;
    if (!slot || missingIn(at, state)) return;
    const mode = stateMode(at, state);
    const request = requestOf(at, state);
    let fits = false;
    if (["appointment", "table"].includes(mode)) {
      const got = await freeAt(at, request, slot.start, slot.resourceId);
      fits = got.ok;
    }
    if (!fits) {
      const day = await at.ask("slots", Object.assign({ date: dateOf(at, slot.start) }, request));
      fits = !!(day.ok && day.slots.some(function (one) { return one.start === slot.start && (!slot.resourceId || !one.resourceId || one.resourceId === slot.resourceId || mode !== "appointment"); }));
    }
    if (fits || state.slot !== slot) return;
    state.slot = null;
    state.walkIn = false;
    state.pick = { date: dateOf(at, slot.start), from: dateOf(at, slot.start), person: null };
    state.dropped = whenWords(at, slot.start) + " doesn’t fit any more. Pick another time.";
    at.redraw();
  }

  function whoPart(at, state, fresh) {
    const ui = at.ui;
    const quietly = function () { fresh(); };
    if (state.walkIn) {
      const box = ui.box({ name: "first", label: "First name, if they give one", on: quietly, max: 80, attrs: { autocomplete: "off", autocapitalize: "words" } });
      return { nodes: [box, ui.word({ say: "They are in the book", key: "in-the-book", open: function () { state.walkIn = false; state.isHere = true; at.redraw(); } })], read: function () { const name = box.read(); return name === undefined ? null : { client: { name: name || "Walk-in" } }; } };
    }
    if (state.who) {
      return {
        nodes: [ui.rows([{ key: "who", name: state.who.name, note: state.who.phone || null, word: { say: "Change", key: "who-change", label: "Someone else", open: function () { state.who = null; at.redraw(); } } }])],
        read: function () { return { clientId: state.who.id }; }
      };
    }
    if (state.isNew) {
      const form = ui.form([
        ui.box({ name: "name", label: "Name", need: "Type a name.", on: quietly, max: 120, attrs: { autocomplete: "off", autocapitalize: "words" } }),
        ui.box({ name: "phone", label: "Phone", type: "tel", on: quietly }),
        ui.box({ name: "email", label: "Email", type: "email", help: "The confirmation goes here. Without it they get none.", on: quietly, check: function (value) { return value && !/^\S+@\S+\.\S+$/.test(value) ? "That does not look like an email address." : null; } })
      ], { "client.name": "name", "client.phone": "phone", "client.email": "email" });
      return {
        form: form, nodes: [form, ui.word({ say: "Look in the book instead", key: "look-instead", open: function () { state.isNew = false; at.redraw(); } })],
        read: function () { const got = form.read(); return got ? { client: Object.assign({ name: got.name }, got.phone ? { phone: got.phone } : null, got.email ? { email: got.email } : null) } : null; }
      };
    }
    const q = state.q || "";
    const found = q.length >= 2 ? look(at, "clients", { q: q }) : null;
    const add = { say: "Someone new", key: "someone-new", open: function () { state.isNew = true; at.keep.typed = Object.assign({}, at.keep.typed, /\d|@/.test(q) ? (q.includes("@") ? { email: q } : { phone: q }) : { name: q }); at.redraw(); } };
    return {
      nodes: [
        ui.search({ name: "who", label: at.shop.trade === "carcare" ? "Name, phone or plate" : "Name or phone", on: function (text) { state.q = text; at.redraw(); } }),
        q.length < 2 ? null : !found ? ui.soft("Looking in the book") : found.ok === false ? ui.p(found.error.message)
          : found.rows.length ? ui.rows(found.rows.slice(0, 6).map(function (row) {
            return { key: "client-" + row.id, name: row.name || row.email || row.phone, note: [row.phone, row.lastVisitAt ? "Last here " + at.label(row.lastVisitAt, "day") : "Not been here yet"].filter(Boolean), open: function () { state.who = { id: row.id, name: row.name || row.email || row.phone, phone: row.phone, email: row.email }; at.redraw(); } };
          })) : ui.p("Nobody by that name. Add them?"),
        found && found.ok !== false && found.rows.length > 6 ? ui.soft("Only the first 6 are shown. Type a little more.") : null,
        ui.buttons([add])
      ],
      read: function () { return null; }
    };
  }

  /* Where, which car, and what the shop has to know before. */
  function placePart(at, state) {
    const ui = at.ui;
    const services = state.lines.map(function (line) { return serviceOf(at, line.id); }).filter(Boolean);
    const needsPlace = services.some(function (one) { return one.address; });
    const nodes = [];
    const forms = [];
    if (needsPlace || services.some(function (one) { return one.vehicle; })) {
      if (state.who) nodes.push(ui.buttons([{ say: needsPlace ? "Use their last address and car" : "Use their car", key: "last-time", open: async function () { await fromLastTime(at, state, needsPlace); } }]));
    }
    if (needsPlace) {
      const form = ui.form([
        ui.box({ name: "line1", label: "Street and number", need: "Where should we come?", max: 120 }),
        ui.box({ name: "city", label: "City", max: 80 }),
        ui.box({ name: "gate", label: "Gate, parking, which door", max: 200 })
      ], { "address.line1": "line1" });
      nodes.push(ui.head("Where?", { level: 2 }), form);
      forms.push({ node: form, into: function (got, args) { args.address = { line1: got.line1, postal: state.postal || undefined }; if (got.city) args.address.city = got.city; if (got.gate) args.address.note = got.gate; if (at.shop.address && at.shop.address.region) args.address.region = at.shop.address.region; } });
    }
    if (services.some(function (one) { return one.vehicle; })) {
      const form = ui.form([
        ui.box({ name: "car", label: "Make and model", help: "Like Toyota Tacoma.", max: 80 }), ui.box({ name: "color", label: "Color", max: 40 }), ui.box({ name: "plate", label: "Plate", type: "code", max: 12 })
      ]);
      nodes.push(ui.head("Which car?"), form);
      forms.push({ node: form, into: function (got, args) {
        const words = got.car.split(/\s+/).filter(Boolean);
        const year = /^(19|20)\d{2}$/.test(words[0] || "") ? Number(words.shift()) : null;
        const car = {};
        if (year) car.year = year;
        if (words.length) car.make = words.shift();
        if (words.length) car.model = words.join(" ");
        if (got.color) car.color = got.color;
        if (got.plate) car.plate = got.plate;
        if (Object.keys(car).length) args.vehicle = car;
      } });
    }
    const questions = [];
    services.forEach(function (one) { list(one.questions).forEach(function (question) { if (!questions.some(function (known) { return known.id === question.id; }) && question.type !== "map") questions.push(question); }); });
    const boxOf = function (question) {
      return ui.box({ name: "q-" + question.id, label: question.label, type: { choice: "choice", long: "long", number: "number", check: "check", email: "email", tel: "tel" }[question.type] || "text", choices: question.choices, need: question.required ? "Ask them this one." : null });
    };
    const read = function (got, args) { questions.forEach(function (question) { const value = got["q-" + question.id]; if (given(value) && value !== "" && value !== false) args.answers = Object.assign({}, args.answers, { [question.id]: value }); }); };
    const first = questions.filter(function (one) { return one.required; });
    const rest = questions.filter(function (one) { return !one.required; });
    if (first.length) {
      const form = ui.form(first.map(boxOf));
      nodes.push(ui.head("Ask them"), form);
      forms.push({ node: form, into: read });
    }
    nodes.push(ui.rows([ui.fold({ key: "more", name: rest.length ? "A note, and more to ask" : "Add a note", body: function () {
      const form = ui.form(rest.map(boxOf).concat([ui.box({ name: "note", label: "Note for this visit", type: "long", rows: 2, max: 500 })]));
      forms.push({ node: form, into: function (got, args) { read(got, args); if (got.note) args.note = got.note; } });
      return form;
    } })]));
    return { nodes: nodes, forms: forms };
  }

  /* Opening a client is written down by the core, so this happens when somebody asks for it and not by itself. */
  async function fromLastTime(at, state, needsPlace) {
    const got = await at.ask("client.get", { id: state.who.id });
    if (!got.ok) { at.said(got.error.message, { alert: true }); return; }
    const typed = at.keep.typed = Object.assign({}, at.keep.typed);
    const visits = list(got.upcoming).concat(list(got.visits));
    const place = visits.map(function (one) { return one.address; }).find(function (one) { return one && one.line1; }) || (got.client.address && got.client.address.line1 ? got.client.address : null);
    const car = list(got.vehicles)[0];
    if (needsPlace && place) Object.assign(typed, { line1: place.line1 || "", city: place.city || "", gate: place.note || "" });
    if (car) Object.assign(typed, { car: [car.year, car.make, car.model].filter(Boolean).join(" "), color: car.color || "", plate: car.plate || "" });
    at.said([needsPlace ? (place ? (place.postal && state.postal && place.postal !== state.postal ? "That address is in " + place.postal + ". Check the ZIP." : "The address is filled in.") : "There is no address from before.") : null, car ? "The car is filled in." : "There is no car in the book."].filter(Boolean).join(" "));
    at.redraw();
  }

  /* How do they hold it? The amounts are the core's own quote for this visit. */
  function holdPart(at, state, quote) {
    const ui = at.ui;
    if (!quote) return [ui.soft("Getting the price")];
    if (quote.ok === false) return [ui.p(quote.error.message)];
    const policy = quote.policy || {};
    const now = quote.dueNowCents;
    const isAll = policy.type === "prepay" || (now && now >= quote.totalCents);
    const what = isAll ? "it all" : "the deposit";
    const choices = [{ id: "none", name: "Nothing today", note: policy.type && policy.type !== "none" ? "No fee can be charged if they don’t come. They agreed to nothing." : null }];
    if (policy.type === "hold") choices.push({ id: "link", name: "Send a link to hold " + at.exact(quote.holdCents), note: "Held on their card, not charged." });
    else if (policy.type === "card") choices.push({ id: "link", name: "Send a link to put a card on file", note: "Nothing is charged for that." });
    else if (now) choices.push({ id: "link", name: "Send a link for " + what + ", " + at.exact(now) });
    if (now) choices.push({ id: "cash", name: "Paid " + what + " in cash, " + at.exact(now) }, { id: "reader", name: "Paid " + what + " on the reader, " + at.exact(now) });
    const ids = state.lines.map(function (line) { return line.id; });
    const covers = list(at.shop.packs).concat(list(at.shop.plans)).some(function (one) { return one.serviceId && ids.includes(one.serviceId); });
    if (covers && state.who) choices.push({ id: "credit", name: "With a visit they already paid for", note: "From their pack or plan." });
    if (!choices.some(function (one) { return one.id === state.hold; })) state.hold = "none";
    if (choices.length === 1) return [ui.p(quote.totalCents ? "Nothing is taken now. " + at.exact(quote.totalCents) + " at the visit." : "Nothing to pay.")];
    return [ui.box({ name: "hold", label: "How do they hold it?", type: "choice", quiet: true, value: state.hold, choices: choices, on: function (value) { state.hold = value; at.redraw(); } }), quote.totalCents ? ui.soft("The visit is " + at.exact(quote.totalCents) + ".") : null];
  }

  /* The same request twice makes one booking, and another request gets its own key. */
  function idemFor(at, state, args) {
    const text = JSON.stringify(args);
    if (!state.idem || state.idem.text !== text) state.idem = { text: text, id: at.core.idem() };
    return state.idem.id;
  }

  function nameNow(at, state) {
    if (state.who) return state.who.name;
    const typed = at.keep.typed || {};
    if (state.walkIn) return (typed.first || "").trim() || null;
    return state.isNew ? (typed.name || "").trim() : "";
  }

  function drawBook(at) {
    const ui = at.ui;
    const state = at.keep.book || startBook(at);
    const mode = stateMode(at, state);
    const missing = missingIn(at, state);
    const wantsZip = needsZip(at, state);
    const isReady = !missing && !state.adding && (!wantsZip || state.postal);
    const body = [ui.el("h1", { tabindex: "-1" }, state.walkIn ? "Someone walked in" : "Add a booking"), ui.slabSpot(), mark(at)];
    if (list(at.core.sample).includes("hours")) body.push(ui.soft("Preview: sample times until the shop confirms its hours."));

    if (!servicesOf(at).length) return { title: "Add a booking", body: body.concat(ui.p("This shop takes no bookings.")) };

    body.push(ui.el("section.k-ask", ui.head("What are they having?", { plain: true }), whatPart(at, state, function (isQuiet) {
      state.dropped = null;
      state.pick.next = null;
      if (state.adding === false && !isQuiet && missingIn(at, state) === null) checkSlot(at, state);
      if (mode && state.lines.length && stateMode(at, state) !== mode) { state.slot = null; state.pick = {}; }
      at.redraw();
    }), missing && state.lines.length && !state.adding ? ui.soft(missing) : null));

    if (!missing && !state.adding && wantsZip) {
      body.push(ui.el("section.k-ask", ui.head("Which ZIP?"), ui.box({
        name: "zip", label: "ZIP", help: isVan(at, state) ? "The van is in another part of town each day." : null, type: "number", value: state.postal, quiet: true, max: 10,
        on: function (value) {
          const zip = value.trim();
          const next = /^\d{5}$/.test(zip) ? zip : "";
          if (next === state.postal) return;
          state.postal = next;
          state.pick.next = null;
          if (state.slot && isVan(at, state) && next) checkSlot(at, state);
          at.redraw();
        }
      })));
    }

    let quote = null;
    let who = null;
    let place = null;
    const request = isReady ? requestOf(at, state) : null;

    if (isReady) {
      const slot = state.slot;
      body.push(ui.el("section.k-ask", ui.head("When?"), state.dropped ? ui.el("p.is-strong", { role: "alert" }, state.dropped) : null,
        slot ? ui.rows([{
          key: "slot", name: state.walkIn ? "Now, " + at.label(slot.start, "time") : capital(slotWords(at, slot, mode)), note: [mode === "days" && slot.end ? "Pick up " + whenWords(at, slot.end) : null, slot.resourceId && findIn(at.shop.resources, slot.resourceId) && mode !== "session" ? (["table", "days"].includes(mode) ? "" : "With ") + findIn(at.shop.resources, slot.resourceId).name : null].filter(Boolean),
          word: { say: "Change", key: "when-change", label: "Another time", open: function () { state.slot = null; state.walkIn = false; state.pick = { date: dateOf(at, slot.start) > at.today() ? dateOf(at, slot.start) : null, from: dateOf(at, slot.start), person: null }; at.redraw(); } }
        }]) : whenPart(at, state.pick, request, { date: at.hand.date, on: function (one) { state.slot = one; state.dropped = null; at.redraw(); } })));
    }

    const press = function () { return makeIt(at, state, who, place, quote); };
    const slabNow = function () {
      const name = nameNow(at, state);
      if (!isReady || !state.slot || name === "") return null;
      const when = state.walkIn ? "" : ", " + slotWords(at, state.slot, mode);
      const takes = ["cash", "reader"].includes(state.hold) && !state.walkIn;
      const say = state.walkIn ? "Check in " + (name ? at.first(name) : "the walk-in") : "Book " + at.first(name) + when;
      return takes ? { say: say, open: press } : { say: say, doing: state.walkIn ? "Checking in" : "Booking", do: press };
    };

    if (isReady && state.slot) {
      who = whoPart(at, state, function () { at.setSlab(at, slabNow()); });
      body.push(ui.el("section.k-ask", ui.head("Who is it?"), who.nodes));
      if (nameNow(at, state) !== "" || state.isNew) {
        if (state.walkIn && !needsZip(at, state)) {
          const asks = placePart(at, state);
          place = asks;
          // A walk-in stands at the counter: only what must be known now.
          if (state.lines.some(function (line) { return list(serviceOf(at, line.id).questions).some(function (one) { return one.required; }); })) body.push(ui.el("section.k-ask", asks.nodes)); else place = { forms: [] };
        } else {
          place = placePart(at, state);
          body.push(ui.el("section.k-ask", place.nodes));
        }
        if (!state.walkIn) {
          quote = look(at, "quote", Object.assign({ kind: "booking", slot: { start: state.slot.start, resourceId: state.slot.resourceId || undefined } }, request));
          body.push(ui.el("section.k-ask", ui.head("How do they hold it?"), holdPart(at, state, quote)));
        }
      }
    }
    return { title: "Add a booking", body: body, slab: slabNow(), class: "k-page--book" };
  }

  /* Everything that was filled in, as the core wants it. null when a box says what is wrong. */
  function readBook(at, state, who, place) {
    const person = who.read();
    if (!person) return null;
    const args = Object.assign(requestOf(at, state), person, { slot: { start: state.slot.start } });
    if (state.slot.resourceId) args.slot.resourceId = state.slot.resourceId;
    for (const one of place ? place.forms : []) {
      const got = one.node.read();
      if (!got) return null;
      one.into(got, args);
    }
    args.pay = state.walkIn ? "none" : state.hold === "credit" ? "none" : state.hold;
    if (state.hold === "credit" && !state.walkIn) args.useCredit = true;
    args.source = state.walkIn ? "walk_in" : "phone";
    return args;
  }

  async function makeIt(at, state, who, place, quote) {
    const args = readBook(at, state, who, place);
    if (!args) return null;
    const mode = stateMode(at, state);
    const name = nameNow(at, state) || "Walk-in";
    const when = slotWords(at, state.slot, mode);
    const isMoney = args.pay === "cash" || args.pay === "reader";
    if (isMoney && !(quote && quote.ok !== false)) return null;
    let got;
    if (isMoney) {
      const isCash = args.pay === "cash";
      const amount = at.exact(quote.dueNowCents);
      got = await at.slip(async function () {
        const now = await at.core.quote(Object.assign({ kind: "booking", slot: args.slot }, requestOf(at, state)));
        if (!now.ok) return now;
        const part = now.dueNowCents >= now.totalCents ? "All of it, now" : "Deposit, now";
        return {
          head: "Book " + name, cents: now.dueNowCents, op: "booking.new", args: args,
          rows: [["When", capital(when)], ["What", now.lines.map(function (line) { return line.name; }).join(", ")], [isCash ? "Cash" : "Reader", isCash ? "Count it first. This only writes it down." : "Take it on your reader first. This only writes it down."]],
          sum: [["The visit", now.totalCents], [part, now.dueNowCents]],
          button: (isCash ? "I have " : "The reader took ") + at.exact(now.dueNowCents) + (isCash ? " in cash" : ""), doing: "Booking", back: "Go back, book nothing",
          done: function () { return at.first(name) + " is booked, " + when + ". " + amount + " is written down."; }
        };
      });
      if (!got) return null;
    } else {
      got = await at.ask("booking.new", Object.assign({}, args, { idem: idemFor(at, state, args) }));
      if (!got.ok) return refused(at, state, who, place, got);
    }
    if (state.walkIn || (state.isHere && dateOf(at, state.slot.start) === at.today() && state.slot.start - at.now() < 10 * MINUTE)) {
      const here = await at.ask("booking.status", { id: got.booking.id, status: "arrived" });
      at.said(here.ok ? (name === "Walk-in" ? "The walk-in" : at.first(name)) + " is checked in." : here.error.message, { alert: !here.ok });
    } else if (!isMoney) at.said(at.first(name) + " is booked, " + when + "." + (state.hold === "credit" && !(got.quote && got.quote.creditUsed) ? " There was no paid visit left, so this one is still to pay." : ""), { ms: state.hold === "credit" ? 12000 : null });
    showDay(at, dateOf(at, state.slot.start));
    at.keep.book = null;
    at.keep.typed = {};
    forget(at);
    at.go("visit", got.booking.id, { replace: true });
    if (got.link && got.link.url) showLink(at, got.link, at.first(name));
    return null;   // the visit is on the screen now: there is nothing here to ask for again
  }

  /* Someone was faster, or a box is wrong. What was typed stays. */
  function refused(at, state, who, place, got) {
    const error = got.error;
    if (error.code === "slot_taken" || error.code === "closed" || error.code === "too_soon" || error.field === "slot") {
      state.slot = null;
      state.walkIn = false;
      state.dropped = error.message;
      state.pick = { person: null, next: list(error.next).length ? { ok: true, slots: error.next } : null };
      forget(at);
      at.redraw();
      return null;
    }
    const field = String(error.field || "");
    if (field.startsWith("client.") && who.form) { who.form.fail(error); return null; }
    const box = field.startsWith("answers.") ? "q-" + field.slice(8) : field.split(".").pop();
    for (const one of place ? place.forms : []) {
      const found = Array.from(one.node.children).find(function (node) { return node.boxName === box; });
      if (found) { found.fail(error.message); return null; }
    }
    return got;
  }

  async function showLink(at, link, who) {
    let picture = null;
    try {
      const drawn = await at.core.qr(link.url);
      picture = typeof drawn === "string" ? new root.DOMParser().parseFromString(drawn, "image/svg+xml").documentElement : drawn;
    } catch (err) {
      picture = null;
    }
    at.sheet({ head: "The link for " + who, say: link.cents ? at.exact(link.cents) + " to pay." + (link.until ? " Good until " + at.label(link.until, "day") + ", " + at.label(link.until, "time") + "." : "") : "They add their card there. Nothing is charged.", body: at.ui.el("div.k-code", picture, at.ui.el("p", "It goes out by email when there is an address. They can also scan this.")), close: "Done" });
  }

  // ---------------------------------------------------------------------
  // 6. Move, change, the same again
  // ---------------------------------------------------------------------

  function visitRow(at, got) {
    const b = got.booking;
    return { id: b.id, name: (b.contact && b.contact.name) || (got.client && got.client.name) || "Walk-in", email: b.contact && b.contact.email, phone: b.contact && b.contact.phone, status: b.status, mode: b.mode, start: b.start, end: b.end, resourceId: b.resourceId, resourceName: b.resourceName, lines: list(b.lines), partySize: b.partySize, address: b.address, zone: b.zone, vehicle: b.vehicle };
  }

  function visitWords(at, row) {
    const what = row.lines.map(function (line) { return line.name; }).join(", ");
    return whenWords(at, row.start) + (row.resourceName && row.mode !== "session" ? (row.mode === "table" ? ", " : " with ") + row.resourceName : "") + ". " + what + (row.mode === "table" ? ", " + at.plural(row.partySize || 1, "person", "people") : "") + ".";
  }

  function moveRequest(row) {
    const out = { lines: askLines(row.lines), moving: row.id };
    if (row.mode === "table" && row.partySize) out.partySize = row.partySize;
    if (row.address && row.address.postal) out.postal = row.address.postal; else if (row.zone) out.zone = row.zone;
    return out;
  }

  function toldWords(at, row) {
    const who = at.first(row.name);
    return row.email ? who + " gets an email." : row.phone ? "There is no email for " + who + ". Call to say so." : "There is no way to tell them from here.";
  }

  /* The slab of a move, the same on the phone and on the grid. */
  function moveSlab(at, row, slot) {
    if (!slot) return null;
    return {
      say: "Move " + firstName(at, row.name) + " to " + slotWords(at, slot, row.mode), doing: "Moving",
      do: async function () {
        const to = { start: slot.start };
        if (slot.resourceId && !/^(session|day):/.test(slot.resourceId)) to.resourceId = slot.resourceId;
        const got = await at.ask("booking.move", { id: row.id, slot: to });
        if (!got.ok) {
          at.keep.slot = null;
          forget(at);
          if (list(got.error.next).length) at.keep.pick = { next: { ok: true, slots: got.error.next }, person: null };
          at.redraw();
          return got;
        }
        showDay(at, dateOf(at, slot.start));
        at.said(firstName(at, row.name) + " is moved to " + slotWords(at, slot, row.mode) + ". " + toldWords(at, row), { word: "Put it back", do: function () { return at.ask("booking.move", { id: row.id, slot: Object.assign({ start: row.start }, /^(session|day):/.test(row.resourceId || "") ? null : { resourceId: row.resourceId }) }); } });
        at.keep.slot = null;
        forget(at);
        at.back("calendar");
        return null;
      }
    };
  }

  function cannotMove(at, row) {
    if (row.status === "confirmed") return null;
    return { arrived: at.first(row.name) + " is already here. Undo the check-in first.", done: "This visit is finished.", cancelled: "This visit is cancelled.", no_show: "This visit is marked as a no-show." }[row.status] || "This visit cannot be moved now.";
  }

  function drawMove(at, got) {
    const ui = at.ui;
    const row = visitRow(at, got);
    const no = cannotMove(at, row);
    const body = [ui.el("h1", { tabindex: "-1" }, "Move " + firstName(at, row.name)), ui.p("Now " + visitWords(at, row)), ui.slabSpot()];
    if (no) return { title: "Move", body: body.concat(ui.p(no)) };
    const pick = at.keep.pick = at.keep.pick || { person: ["staff", "van"].includes((findIn(at.shop.resources, row.resourceId) || {}).kind) ? row.resourceId : null };
    if (at.keep.slot) body.push(ui.p(toldWords(at, row)));
    body.push(ui.el("section.k-ask", ui.head("When instead?"), whenPart(at, pick, moveRequest(row), { date: dateOf(at, row.start) >= at.today() ? dateOf(at, row.start) : null, chosen: at.keep.slot, on: function (slot) { at.keep.slot = slot; at.redraw(); } })));
    return { title: "Move", body: body, slab: moveSlab(at, row, at.keep.slot), class: "k-page--book" };
  }

  function drawChange(at, got) {
    const ui = at.ui;
    const row = visitRow(at, got);
    const state = at.keep.change = at.keep.change || { lines: askLines(row.lines), party: row.partySize || 2, adding: false };
    const body = [ui.el("h1", { tabindex: "-1" }, "Change what " + firstName(at, row.name) + " is" + " having"), ui.p("Now " + visitWords(at, row)), ui.slabSpot()];
    if (!["confirmed", "arrived"].includes(row.status)) return { title: "Change", body: body.concat(ui.p(cannotMove(at, row))) };
    body.push(whatPart(at, state, function () { at.redraw(); }, { mode: row.mode }));
    const missing = missingIn(at, state);
    const args = { lines: askLines(state.lines) };
    if (row.mode === "table") args.partySize = state.party;
    const isSame = JSON.stringify(args.lines) === JSON.stringify(askLines(row.lines)) && (row.mode !== "table" || state.party === row.partySize);
    if (missing && !state.adding) body.push(ui.soft(missing));
    if (!missing && !isSame && !state.adding) {
      const quote = look(at, "quote", Object.assign({ kind: "booking", slot: { start: row.start, resourceId: /^(session|day):/.test(row.resourceId || "") ? undefined : row.resourceId || undefined } }, args));
      const was = got.booking.quote || {};
      if (quote && quote.ok !== false) body.push(ui.head("What it comes to"), ui.bill([["Before", was.totalCents || 0], ["Now", quote.totalCents]]), ui.soft(quote.minutes ? "It takes " + longWords(at, quote.minutes) + "." + (got.booking.paid ? " " + at.exact(got.booking.paid) + " is paid already." : "") : got.booking.paid ? at.exact(got.booking.paid) + " is paid already." : ""));
      else if (quote) body.push(ui.p(quote.error.message));
    }
    return {
      title: "Change", body: body, class: "k-page--book",
      slab: missing || isSame || state.adding ? null : {
        say: "Change it for " + firstName(at, row.name), doing: "Changing", do: async function () {
          const answer = await at.ask("booking.change", Object.assign({ id: row.id }, args));
          if (!answer.ok) return answer;
          at.said("Changed." + (answer.overpaidCents ? " " + at.exact(answer.overpaidCents) + " more is paid than it costs now. " + (at.isOwner ? "Refund it from the visit." : "The owner can refund it.") : ""), { ms: answer.overpaidCents ? 12000 : null });
          at.keep.change = null;
          at.keep.typed = {};
          forget(at);
          at.back("visit");
          return null;
        }
      }
    };
  }

  function drawRepeat(at, got) {
    const ui = at.ui;
    const row = visitRow(at, got);
    const who = firstName(at, row.name);
    const state = at.keep.repeat = at.keep.repeat || { weeks: Math.max(1, Math.round(((serviceOf(at, row.lines[0] && row.lines[0].id) || {}).againDays || 28) / 7)), count: 1, made: null };
    const time = at.label(row.start, "time");
    const body = [ui.el("h1", { tabindex: "-1" }, "The same again for " + who), ui.p(visitWords(at, row)), ui.slabSpot()];
    if (state.made) {
      const made = state.made.made;
      const clashes = state.made.clashes;
      body.push(ui.head(made.length ? at.plural(made.length, "visit") + " booked" : "Nothing was booked", { plain: true }));
      if (made.length) body.push(ui.rows(made.map(function (one) { return { key: one.id, name: at.label(one.start, "day") + ", " + at.label(one.start, "time"), right: "Open", go: ["visit", one.id] }; })));
      if (clashes.length) body.push(ui.head("These did not work"), ui.rows(clashes.map(function (one) {
        return { key: "clash-" + one.date, name: dayWords(at, one.date) + ", " + time, note: { no_credit: "No paid visit left for this one.", slot_taken: "Somebody else has that time.", closed: "Closed then." }[one.why] || { slot_taken: "Somebody else has that time." }[one.code] || one.message, word: { say: "Another time", label: "Another time around " + dayWords(at, one.date), go: ["book", null, { hand: { clientId: got.booking.clientId, name: row.name, lines: askLines(row.lines), partySize: row.partySize, resourceId: row.resourceId, date: one.date } }] } };
      })));
      return { title: "The same again", body: body, slab: { say: "Done", open: function () { state.made = null; at.back("visit"); } } };
    }
    const used = got.booking.quote && got.booking.quote.creditUsed;
    body.push(
      numbers(at, { key: "weeks", label: "Every how many weeks?", min: 1, max: 8, value: state.weeks, one: "week", on: function (n) { state.weeks = n; at.redraw(); } }),
      numbers(at, { key: "count", label: "How many times?", min: 1, max: 12, value: state.count, one: "time", on: function (n) { state.count = n; at.redraw(); } }));
    const first = at.core.time.addDays(dateOf(at, row.start), 7 * state.weeks);
    const last = at.core.time.addDays(dateOf(at, row.start), 7 * state.weeks * state.count);
    body.push(ui.p(state.count === 1 ? "That is " + dayWords(at, first) + ", " + time + "." : "That is from " + dayWords(at, first) + " to " + dayWords(at, last) + ", always at " + time + "."),
      ui.soft(used ? "This visit was paid from a pack or a plan. As many are booked as " + who + " has visits left, and the rest are listed here." : "Nothing is taken for them now, so no fee can be charged if they don’t come. " + toldWords(at, row)));
    return {
      title: "The same again", body: body,
      slab: { say: "Book " + (state.count === 1 ? "1 more" : state.count + " more") + " for " + who, doing: "Booking", do: async function () {
        const answer = await at.ask("booking.repeat", { id: row.id, everyWeeks: state.weeks, count: state.count });
        if (answer.ok) state.made = { made: answer.made, clashes: answer.clashes };
        return answer;
      } }
    };
  }

  // ---------------------------------------------------------------------
  // 7. Who is waiting
  // ---------------------------------------------------------------------

  function waitRows(at, waits, sayDay) {
    const ui = at.ui;
    return ui.el("ul.k-needs", waits.map(function (wait) {
      const day = wait.until && wait.until !== wait.date ? dayWords(at, wait.date) + " to " + dayWords(at, wait.until) : dayWords(at, wait.date);
      const slot = wait.slots[0];
      const hand = slot ? { clientId: wait.clientId, name: wait.name, contact: wait.clientId ? null : wait.contact, lines: askLines(wait.lines), partySize: wait.partySize, start: slot.start, resourceId: slot.resourceId } : null;
      return ui.el("li", { "data-row": "wait-" + wait.id },
        ui.el("p.is-strong", wait.name || "Someone"),
        ui.p([wait.services + (wait.partySize > 1 ? ", " + at.plural(wait.partySize, "person", "people") : ""), sayDay ? day : null, wait.resourceName ? "with " + wait.resourceName : null].filter(Boolean).join(". ") + "."),
        ui.soft("Asked " + at.label(wait.createdAt, "day") + ", " + at.label(wait.createdAt, "time") + "." + (wait.toldAt ? " Told about a time " + at.label(wait.toldAt, "day") + ", " + at.label(wait.toldAt, "time") + "." : "")),
        slot ? ui.p(whenWords(at, slot.start) + " is free.") : ui.soft("Nothing fits yet. They get a message by themselves when something opens."),
        ui.buttons([hand ? { say: "Book them", key: "wait-book-" + wait.id, go: ["book", null, { hand: hand }] } : null, wait.contact && wait.contact.phone ? { say: "Call", href: "tel:" + String(wait.contact.phone).replace(/[^\d+]/g, "") } : null,
          { say: "Take off the list", key: "wait-off-" + wait.id, doing: "Taking off", do: async function () { const got = await at.ask("wait.remove", { id: wait.id }); if (got.ok) at.said((at.first(wait.name) || "They") + (wait.name ? " is" : " are") + " off the list."); return got; } }]));
    }));
  }

  // ---------------------------------------------------------------------
  // 8. The calendar as a list
  // ---------------------------------------------------------------------

  async function loadCalendar(at) {
    if (at.hand.date && !at.keep.took) { at.keep.took = true; showDay(at, at.hand.date); }
    const date = shownDay(at);
    const from = shown.from;
    const to = at.core.time.addDays(from, 6);
    const dates = onlyDates(at);
    const [calendar, day] = await Promise.all([at.ask("calendar", dates ? { from: at.today(), to: at.core.time.addDays(at.today(), 29) } : { from: from, to: to }), at.ask("today", { date: date })]);
    if (!calendar.ok) return calendar;
    if (!day.ok) return day;
    const sessions = {};
    for (const service of servicesOf(at).filter(function (one) { return modeOf(one) === "session"; })) {
      const got = await at.ask("slots", { lines: [{ id: service.id, qty: 1 }], date: date, all: true });
      if (got.ok) sessions[service.id] = got.slots;
    }
    return { ok: true, date: date, from: from, calendar: calendar, day: day, sessions: sessions };
  }

  /* A baker or a caterer sells days and no hours: a list of dates says more than a week with seven empty boxes. */
  function onlyDates(at) {
    const services = servicesOf(at);
    return services.length > 0 && services.every(function (one) { return modeOf(one) === "day"; });
  }

  function isClosed(calendar, date) {
    return !list(calendar.resources).some(function (one) { return list(one.days).some(function (day) { return day.date === date && list(day.open).length; }); });
  }

  /* Whose day is shown: the same choice as on Today. */
  function shownPerson(at, calendar) {
    const wanted = at.prefs.person === "all" ? null : at.prefs.person || (at.me && at.me.staff.resourceId) || null;
    return list(calendar.resources).some(function (one) { return one.id === wanted; }) ? wanted : null;
  }

  function people(calendar) {
    return list(calendar.resources).filter(function (one) { return !["table", "session", "day"].includes(one.kind); });
  }

  function personWords(at, calendar, person) {
    const all = people(calendar);
    if (all.length < 2 || all.length > 8) return null;
    const pick = function (id) { return function () { at.setPref("person", id); at.redraw(); }; };
    return at.ui.el("div.k-wordrow", { role: "group", "aria-label": "Whose day" }, [{ say: "Everyone", key: "who-all", on: !person, open: pick("all") }].concat(all.map(function (one) { return { say: one.name, key: "who-" + one.id, on: person === one.id, open: pick(one.id) }; })).map(at.ui.word));
  }

  /* One visit as a row of a day. kind: "drop" and "pick" are the two ends of a job over days. */
  function visitLine(at, row, isShort, many, kind) {
    const now = at.now();
    const isVan = (findIn(at.shop.resources, row.resourceId) || {}).kind === "van";
    const what = row.mode === "table" ? at.plural(row.partySize || 1, "person", "people") + (row.resourceName ? ". " + row.resourceName : "")
      : row.mode === "session" ? list(row.services).join(", ") + ". " + at.plural(placesOf(row), "place")
        : row.mode === "day" ? list(row.lines).map(function (line) { return (line.qty > 1 ? line.qty + " " : "") + line.name; }).join(", ")
          : row.mode === "days" ? list(row.services).join(", ") : list(row.services).join(", ") + ". " + longWords(at, Math.round((row.end - row.start) / MINUTE));
    const state = row.status === "arrived" ? "Here now" : row.status === "done" ? "Done" : row.status === "no_show" ? "Didn’t show up" : row.status === "pending" ? "Booking right now" : null;
    const ends = { drop: "Drops off", pick: "Picks up", stay: "In the shop" }[kind] || null;
    const isCar = row.mode === "days" && hasCar(row);
    const time = kind === "pick" ? row.end : row.start;
    return {
      key: (kind || "visit") + "-" + row.id, left: kind === "stay" ? "All day" : row.mode === "day" && at.core.time.parts(time).minutes === 0 ? "All day" : shortTime(at, time, isShort),
      name: isCar ? carWords(row.vehicle, true) : row.name || "Walk-in",
      note: [ends ? ends + (isCar ? ". " + (row.name || "Walk-in") : "") : null, isVan ? placeWords(row.address) : null, what + (many && row.resourceName && !["table", "session", "day"].includes(row.mode) ? ". " + row.resourceName.replace(/ /g, "\u00a0") : ""), kind === "stay" || (row.status === "confirmed" && row.start > now) ? null : state].filter(Boolean),
      right: row.status === "done" ? (row.totalCents ? at.money(row.totalCents) : null) : row.dueCents ? at.money(row.dueCents) : null, soft: ["done", "no_show"].includes(row.status) || kind === "stay", chosen: at.wide && at.openId === row.id, go: ["visit", row.id]
    };
  }

  /* Everybody on one start, each with their places and `Check in`. */
  function rosterRows(at, rows) {
    const ui = at.ui;
    if (!rows.length) return ui.p("Nobody yet.");
    return ui.rows(rows.map(function (row) {
      const isToday = dateOf(at, row.start) === at.today();
      const who = row.name || "Walk-in";
      const change = function (status, said, back) {
        return async function () {
          const got = await at.ask("booking.status", { id: row.id, status: status });
          if (got.ok) at.said(at.first(who) + said, back ? { word: "Undo", do: function () { return at.ask("booking.status", { id: row.id, status: back }); } } : null);
          return got;
        };
      };
      return {
        key: "roster-" + row.id, name: who, note: [at.plural(placesOf(row), "place"), row.dueCents ? at.exact(row.dueCents) + " due" : null, list(row.missingForms).length ? "A form is not filled in yet" : null].filter(Boolean).join(". "), go: ["visit", row.id], soft: ["done", "no_show"].includes(row.status),
        right: row.status === "arrived" ? "Here" : row.status === "done" ? "Done" : row.status === "no_show" ? "Didn’t come" : null,
        word: row.status === "confirmed" && isToday ? { say: "Check in", key: "here-" + row.id, label: "Check in " + who, doing: "Checking in", do: change("arrived", " is checked in.", "confirmed") } : null
      };
    }));
  }

  /* The starts of a day: what the schedule has, and what somebody is booked on. -> [{ service, start, name, left, taken, capacity, rows }] */
  function startsOf(at, day, sessions) {
    const out = [];
    servicesOf(at).filter(function (one) { return modeOf(one) === "session"; }).forEach(function (service) {
      const mine = list(day.bookings).filter(function (row) { return row.mode === "session" && list(row.lines).some(function (line) { return line.id === service.id; }); });
      const starts = new Map();
      list(sessions[service.id]).forEach(function (slot) { starts.set(slot.start, { service: service, start: slot.start, end: slot.end, name: slot.kind || slot.name || null, left: slot.left, rows: [] }); });
      mine.forEach(function (row) { if (!starts.has(row.start)) starts.set(row.start, { service: service, start: row.start, end: row.end, name: null, left: null, rows: [] }); starts.get(row.start).rows.push(row); });
      starts.forEach(function (one) {
        const booked = one.rows.filter(function (row) { return row.status !== "no_show"; }).reduce(function (sum, row) { return sum + list(row.lines).filter(function (line) { return line.id === service.id; }).reduce(function (all, line) { return all + (line.qty || 1); }, 0); }, 0);
        one.capacity = service.capacity;
        one.taken = given(one.left) ? Math.max(booked, service.capacity - one.left) : booked;
        out.push(one);
      });
    });
    return out.sort(function (a, b) { return a.start - b.start; });
  }

  function takenWords(one) {
    return one.taken >= one.capacity ? "Full, " + one.capacity : one.taken + " of " + one.capacity;
  }

  /* The rows of a day in the order of the clock. */
  function dayItems(at, data, person) {
    const day = data.day;
    const date = data.date;
    const items = [];
    const mine = day.bookings.filter(function (row) { return !person || row.resourceId === person || ["session", "day", "table"].includes(row.mode); });
    const many = !person && people(data.calendar).length > 1;
    mine.forEach(function (row) {
      if (row.mode === "session") return;
      if (row.mode !== "days") { items.push({ at: row.start, make: function (isShort) { return visitLine(at, row, isShort, many); } }); return; }
      const starts = dateOf(at, row.start) === date;
      const ends = dateOf(at, row.end) === date;
      if (starts) items.push({ at: row.start, make: function (isShort) { return visitLine(at, row, isShort, many, "drop"); } });
      if (ends) items.push({ at: row.end, make: function (isShort) { return visitLine(at, row, isShort, many, "pick"); } });
      if (!starts && !ends) items.push({ at: 0, make: function () { return visitLine(at, row, false, many, "stay"); } });
    });
    startsOf(at, day, data.sessions).forEach(function (one) {
      items.push({ at: one.start, make: function (isShort) {
        return at.ui.fold({
          key: "start-" + one.service.id + "-" + one.start, left: shortTime(at, one.start, isShort), name: one.service.name + (one.name ? ", " + one.name.charAt(0).toLowerCase() + one.name.slice(1) : ""), right: takenWords(one), soft: !one.rows.length, label: null,
          body: function () { return [rosterRows(at, one.rows), one.taken < one.capacity && one.start > at.now() ? at.ui.buttons([{ say: "Sell a place", key: "place-" + one.start, go: ["book", null, { hand: { lines: [{ id: one.service.id, qty: 1 }], start: one.start, date: date } }] }]) : null]; }
        });
      } });
    });
    const least = servicesOf(at).filter(function (one) { return modeOf(one) === "appointment" && one.minutes; }).map(function (one) { return one.minutes; });
    if (least.length && date >= at.today()) {
      Console.openings(data.calendar, date, at.now(), Math.min.apply(null, least)).filter(function (gap) {
        const resource = findIn(at.shop.resources, gap.resourceId);
        return resource && resource.kind !== "table" && !onlyDays(at, resource) && (!person || person === gap.resourceId);
      }).forEach(function (gap) {
        items.push({ at: gap.start, isGap: true, make: function (isShort) {
          return {
            key: "gap-" + gap.resourceId + "-" + gap.start, class: "is-gap", left: shortTime(at, gap.start, isShort), name: (many ? gap.name + " is open" : "Open") + (gap.minutes < 90 ? " for " + gap.minutes + (many ? " min" : " minutes") : " until " + shortTime(at, gap.end, isShort)), right: "Book",
            go: ["book", null, { hand: { date: date, start: gap.start, resourceId: gap.resourceId } }]
          };
        } });
      });
    }
    list(data.calendar.blocks).filter(function (one) { return dateOf(at, one.start) <= date && dateOf(at, one.end - 1) >= date && (!person || one.resourceId === person); }).forEach(function (one) {
      items.push({ at: dateOf(at, one.start) === date ? one.start : 0, make: function (isShort) { return blockLine(at, one, date, isShort, many); } });
    });
    items.sort(function (a, b) { return a.at - b.at || (a.isGap ? 1 : 0) - (b.isGap ? 1 : 0); });
    return items;
  }

  function blockLine(at, one, date, isShort, many) {
    const startsToday = dateOf(at, one.start) === date;
    return {
      key: "block-" + one.id, soft: true, left: startsToday ? shortTime(at, one.start, isShort) : "All day", name: "Time off" + (many || list(at.shop.resources).length > 1 ? ", " + one.resourceName : ""),
      note: ["Until " + (dateOf(at, one.end) === date ? shortTime(at, one.end, isShort) : at.label(one.end, "day") + ", " + at.label(one.end, "time")), one.note].filter(Boolean),
      word: { say: "Open it again", key: "unblock-" + one.id, doing: "Opening", do: function () { return openAgain(at, one); } }
    };
  }

  async function openAgain(at, one) {
    const got = await at.ask("block.remove", { id: one.id });
    if (got.ok) at.said(one.resourceName + " can be booked then again.", { word: "Undo", do: function () { return at.ask("block.add", Object.assign({ resourceId: one.resourceId, start: one.start, end: one.end }, one.note ? { note: one.note } : null)); } });
    return got;
  }

  /* What Other offers on the list and on the grid. */
  function calendarOther(at, date, person) {
    return [
      { say: "Who’s waiting", go: ["waits"] },
      { say: "Block time", note: "Lunch, a day off, a bay that is broken.", go: ["block", null, { hand: { date: date, resourceId: person } }] },
      at.isOwner && date >= at.today() ? { say: "Close this day", note: longDay(date) + ". Move or cancel who is booked.", go: ["close-day", date] } : null,
      { say: "Pick a date", open: function () { pickDate(at, date); } }
    ].filter(Boolean);
  }

  function pickDate(at, date) {
    const box = at.ui.box({ name: "go-to", label: "Which day?", type: "date", value: date, need: "Pick a day." });
    const layer = at.sheet({ head: "Pick a date", body: [box, at.ui.button({ say: "Show it", main: true, open: function () { const value = box.read(); if (value === undefined) return; layer.close(); showDay(at, value); at.again(true); } })], close: "Go back" });
    delete at.keep.typed["go-to"];
  }

  /* The day is closed and somebody is still on it: the one thing that must not be missed. */
  function stillBooked(at, data) {
    const left = data.day.bookings.filter(function (row) { return row.status === "confirmed" && dateOf(at, row.start) === data.date; });
    if (!left.length || !isClosed(data.calendar, data.date) || data.date < at.today()) return null;
    return at.ui.el("div.k-first", at.ui.el("p", at.plural(left.length, "person", "people") + (left.length === 1 ? " is" : " are") + " still booked on " + (nearDay(at, data.date) === "Today" ? "this day" : nearDay(at, data.date)) + "."), at.isOwner ? at.ui.word({ say: "Move or cancel them", key: "still-booked", go: ["close-day", data.date] }) : null);
  }

  function sampleHours(at) {
    return list(at.core.sample).includes("hours") ? at.ui.soft("Preview: sample times until the shop confirms its hours.") : null;
  }

  function prepRow(at, day) {
    const ready = Console.prep(at.shop, day.bookings, day.orders);
    return ready.length ? at.ui.rows([{ key: "prep", name: "To prepare " + (day.date === at.today() ? "today" : "that day"), note: ready.map(function (one) { return one.amount + (one.unit ? " " + one.unit : "") + " " + one.name; }).join(", ") }]) : null;
  }

  function drawCalendar(at, data) {
    const ui = at.ui;
    const date = shownDay(at);
    const calendar = data.calendar;
    const person = shownPerson(at, calendar);
    const slab = { say: "Add a booking", go: ["book", null, { hand: { date: date >= at.today() ? date : null, resourceId: person } }], other: calendarOther(at, date, person) };
    if (onlyDates(at)) return { title: "Calendar", body: [ui.el(at.wide ? "h1.k-day" : "h1", { tabindex: "-1" }, "Calendar"), ui.slabSpot(), sampleHours(at), datesList(at, calendar)], slab: slab };
    const isHere = data.date === date && data.from === shown.from;
    const body = [
      ui.el(at.wide ? "h1.k-day" : "h1.k-day", { tabindex: "-1" }, longDay(date)),
      week(at, {
        from: shown.from, date: date, on: function (day) { showDay(at, day); at.redraw(); at.again(true); },
        turn: function (from) { turnWeek(at, from); at.redraw(); at.again(true); },
        info: function (day) { return isHere && isClosed(calendar, day) ? { soft: true, note: "Closed" } : {}; },
        words: [date !== at.today() ? { say: "Today", key: "go-today", open: function () { shown.from = null; showDay(at, at.today()); at.redraw(); at.again(true); } } : null]
      }),
      ui.slabSpot(), sampleHours(at)
    ];
    if (!isHere) return { title: "Calendar", body: body.concat(ui.soft("Getting " + nearDay(at, date))), slab: slab };
    body.push(stillBooked(at, data), prepRow(at, data.day), personWords(at, calendar, person));
    const items = dayItems(at, data, person);
    const isShort = isAfternoon(at, items.map(function (one) { return one.at; }));
    if (items.length) body.push(ui.rows(items.map(function (one) { return one.make(isShort); }), { class: isShort ? "is-short" : null }));
    const visits = items.filter(function (one) { return !one.isGap; }).length;
    if (!visits && isClosed(calendar, date)) body.push(ui.p("Closed" + (date === at.today() ? " today." : " that day.")));
    else if (!visits) body.push(ui.p("Nobody booked " + (date === at.today() ? "today." : "that day.")));
    return { title: "Calendar", body: body, slab: slab };
  }

  /* The dates that have something, for the next thirty days. */
  function datesList(at, calendar) {
    const ui = at.ui;
    const pools = list(calendar.resources).filter(function (one) { return one.kind === "day"; });
    const byDate = new Map();
    list(calendar.bookings).filter(function (row) { return /^day:/.test(row.resourceId || "") && row.status !== "no_show"; }).forEach(function (row) {
      const date = dateOf(at, row.start);
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(row);
    });
    const dates = Array.from(byDate.keys()).sort();
    if (!dates.length) return ui.p("Nothing booked in the next 30 days.");
    return [ui.head("The next 30 days", { plain: true }), ui.rows(dates.map(function (date) {
      const rows = byDate.get(date);
      const taken = pools.map(function (pool) {
        const count = rows.filter(function (row) { return row.resourceId === pool.id; }).length;
        return count ? (pools.length > 1 ? pool.name + ": " : "") + (pool.capacity ? count + " of " + pool.capacity + " taken" : count + " taken") : null;
      }).filter(Boolean);
      return ui.fold({
        key: "date-" + date, name: longDay(date), note: taken.length > 1 ? taken : null, right: taken.length > 1 ? null : taken[0] || "", body: function () {
          const day = look(at, "today", { date: date });
          if (!day) return ui.soft("Getting that day");
          if (day.ok === false) return ui.p(day.error.message);
          return [prepRow(at, day), ui.rows(day.bookings.filter(function (row) { return row.mode === "day"; }).map(function (row) { return visitLine(at, row, false, false); }))];
        }
      });
    }))];
  }

  // ---------------------------------------------------------------------
  // 9. Time off, and closing a day
  // ---------------------------------------------------------------------

  function drawBlock(at, data) {
    const ui = at.ui;
    const places = data.resources;
    const typed = at.keep.typed || {};
    const own = at.hand.resourceId || (at.me && at.me.staff.resourceId) || (places.length === 1 ? places[0].id : null);
    const date = at.hand.date && at.hand.date >= at.today() ? at.hand.date : at.today();
    const whole = !!typed.whole;
    const who = places.length > 1 ? ui.box({ name: "resourceId", label: "Whose time?", type: "choice", value: places.some(function (one) { return one.id === own; }) ? own : "", choices: places.map(function (one) { return { id: one.id, name: one.name }; }), need: "Choose who or what.", on: function () { at.redraw(); } }) : null;
    const boxes = [
      who,
      ui.box({ name: "date", label: whole ? "First day" : "Which day?", type: "date", value: date, need: "Pick a day.", check: function (value) { return value < at.today() ? "That day is over." : null; } }),
      ui.box({ name: "whole", label: "The whole day, or several", type: "check", value: false, on: function () { at.redraw(); } })
    ];
    if (whole) boxes.push(ui.box({ name: "until", label: "Last day", type: "date", value: typed.date || date, need: "Pick a day." }));
    else boxes.push(ui.el("div.k-pair", ui.box({ name: "from", label: "From", type: "time", need: "Type a time.", attrs: { step: 300 } }), ui.box({ name: "to", label: "To", type: "time", need: "Type a time.", attrs: { step: 300 } })));
    boxes.push(ui.box({ name: "note", label: "What for? Only the shop sees it.", max: 200 }));
    const inside = [];
    boxes.filter(Boolean).forEach(function (one) { if (one.read) inside.push(one); else inside.push.apply(inside, Array.from(one.children)); });
    const find = function (name) { return inside.find(function (one) { return one.boxName === name; }); };
    const read = function () {
      const out = {};
      for (const one of inside) { const value = one.read(); if (value === undefined) return null; out[one.boxName] = value; }
      const resourceId = out.resourceId || (places[0] && places[0].id);
      const from = whole ? at.core.time.toMs(out.date, 0) : at.core.time.toMs(out.date, minutesOf(out.from));
      const to = whole ? at.core.time.toMs(at.core.time.addDays(out.until, 1), 0) : at.core.time.toMs(out.date, minutesOf(out.to));
      if (to <= from) { find(whole ? "until" : "to").fail(whole ? "The last day is before the first one." : "The end has to be after the start."); return null; }
      return { resourceId: resourceId, start: from, end: to, note: out.note || undefined };
    };
    const clash = at.keep.clash;
    const name = function (id) { const found = findIn(places, id); return found ? found.name : "It"; };
    return {
      title: "Block time",
      body: [
        ui.el("h1", { tabindex: "-1" }, "Block time"), ui.p("Nobody can book it, on the site or here."), ui.slabSpot(), mark(at),
        clash ? ui.el("section", { role: "alert" }, ui.first([clash.bookings.length ? at.plural(clash.bookings.length, "person", "people") + (clash.bookings.length === 1 ? " is" : " are") + " booked then. Move them first, or block around them." : clash.message]),
          ui.rows(clash.bookings.map(function (row) { return { key: "clash-" + row.id, left: at.label(row.start, "time"), name: row.name || "Walk-in", note: [list(row.services).join(", "), at.label(row.start, "day")], go: ["visit", row.id], word: row.status === "confirmed" ? { say: "Move", key: "clash-move-" + row.id, label: "Move " + (row.name || "the walk-in"), go: ["move", row.id] } : null }; }))) : null,
        ui.el("div.k-form", boxes)
      ],
      slab: { say: "Block this time", doing: "Blocking", do: async function () {
        const args = read();
        if (!args) return null;
        const got = await at.ask("block.add", args);
        if (!got.ok) {
          at.keep.clash = got.error.code === "conflict" ? { bookings: list(got.error.bookings), message: got.error.message } : null;
          if (!at.keep.clash) return got;
          at.redraw();
          const top = root.document.querySelector("[data-screen=block] [role=alert]");
          if (top) top.scrollIntoView({ block: "center" });
          return null;
        }
        showDay(at, dateOf(at, args.start));
        at.said(name(args.resourceId) + " is blocked, " + (whole ? dayWords(at, dateOf(at, args.start)) + (args.end - args.start > 1.5 * DAY ? " to " + dayWords(at, dateOf(at, args.end - 1)) : "") : inWords(at, args.start) + " to " + at.label(args.end, "time")) + ".", { word: "Undo", do: function () { return at.ask("block.remove", { id: got.block.id }); } });
        at.keep.typed = {};
        at.keep.clash = null;
        at.back("calendar");
        return null;
      } }
    };
  }

  /* Moving everybody goes on when somebody leaves the screen, so it is kept here and not with the screen. */
  const jobs = new Map();     // "2027-01-07|van-1" -> { items, running, tell }

  function closeState(at) {
    if (!at.keep.close) at.keep.close = { date: isDate(at.id) ? at.id : null, from: isDate(at.id) ? at.id : at.today(), who: at.hand.resourceId || null, reason: at.hand.reason || "" };
    return at.keep.close;
  }

  function closeKey(state) {
    return state.date + "|" + state.who;
  }

  async function loadClose(at) {
    const state = closeState(at);
    const out = { ok: true, date: state.date, who: state.who, preview: null, isShut: false };
    const calendar = await at.ask("calendar", { from: state.from, to: at.core.time.addDays(state.from, 6) });
    if (!calendar.ok) return calendar;
    out.calendar = calendar;
    if (state.date && state.who) {
      const preview = await at.ask("day.close", Object.assign({ date: state.date, then: "cancel", preview: true }, state.who === "all" ? null : { resourceId: state.who }));
      if (!preview.ok) return preview;
      out.preview = { bookings: preview.bookings, returnsCents: preview.returnsCents };
      out.isShut = list(calendar.resources).filter(function (one) { return state.who === "all" || one.id === state.who; }).every(function (one) { return list(one.days).some(function (day) { return day.date === state.date && !list(day.open).length; }) || !list(one.days).some(function (day) { return day.date === state.date; }); });
    }
    return out;
  }

  /* The minutes a shop keeps free around a visit. A time right after somebody else's is not free when their work needs a pause. */
  function pauseOf(at, row) {
    const pauses = list(row.lines).map(function (line) { return (findIn(at.shop.services, line.id) || {}).buffer || {}; });
    const most = function (side) { return Math.max.apply(null, [0].concat(pauses.map(function (one) { return one[side] || 0; }))) * 60000; };
    return { before: most("before"), after: most("after") };
  }

  /* The best other time for a visit: the first day that has one, as close as it gets to the hour they had, and
     nothing that was just offered to somebody else on this list. */
  async function findOther(at, row, items, after) {
    const request = moveRequest(row);
    const clock = at.core.time.parts(row.start).minutes;
    const home = findIn(at.shop.resources, row.resourceId);
    const own = home && ["staff", "van"].includes(home.kind) ? { resourceId: row.resourceId } : {};
    const pause = pauseOf(at, row);
    for (const who of Object.keys(own).length ? [own, {}] : [{}]) {
      const days = await at.ask("days", Object.assign({ from: after, count: 28 }, request, who));
      if (!days.ok) return { slot: null, why: days.error.message };
      for (const day of days.days.filter(function (one) { return one.open; }).slice(0, 5)) {
        const got = await at.ask("slots", Object.assign({ date: day.date, each: true }, request, who));
        if (!got.ok) continue;
        const length = row.end - row.start;
        const free = got.slots.filter(function (slot) {
          if (given(slot.left) && slot.left > 1) return true;
          return !items.some(function (one) { return one.slot && one.slot.resourceId === slot.resourceId && one.slot.start - one.pause.before < slot.start + length + pause.after && one.slot.start + one.length + one.pause.after > slot.start - pause.before; });
        }).sort(function (a, b) { return Math.abs(at.core.time.parts(a.start).minutes - clock) - Math.abs(at.core.time.parts(b.start).minutes - clock) || a.start - b.start; });
        if (free.length) return { slot: free[0], why: null };
      }
    }
    return { slot: null, why: "Nothing is free in the next four weeks." };
  }

  async function planMoves(at, state, bookings) {
    const key = closeKey(state);
    const job = { items: [], running: false, planning: true, total: bookings.length };
    jobs.set(key, job);
    at.redraw();
    for (const one of bookings) {
      const got = await at.ask("booking.get", { id: one.id });
      if (!got.ok) { job.items.push({ id: one.id, name: one.client, start: one.start, length: 0, slot: null, why: got.error.message }); continue; }
      const row = visitRow(at, got);
      const found = await findOther(at, row, job.items, at.core.time.addDays(state.date, 1));
      job.items.push({ id: row.id, name: row.name, start: row.start, length: row.end - row.start, pause: pauseOf(at, row), mode: row.mode, slot: found.slot, why: found.why, moved: false });
      at.redraw();
    }
    job.planning = false;
    at.redraw();
  }

  async function runMoves(at, job) {
    if (job.running) return;
    job.running = true;
    at.redraw();
    for (const one of job.items) {
      if (one.moved || !one.slot) continue;
      const slot = { start: one.slot.start };
      if (one.slot.resourceId && !/^(session|day):/.test(one.slot.resourceId)) slot.resourceId = one.slot.resourceId;
      const got = await at.ask("booking.move", { id: one.id, slot: slot });
      if (got.ok) one.moved = true;
      else { one.why = got.error.message; one.slot = null; if (got.error.noAnswer) break; }
      at.redraw();
    }
    job.running = false;
    at.redraw();
    at.reload();
  }

  function drawClose(at, data) {
    const ui = at.ui;
    const state = closeState(at);
    const body = [ui.el("h1", { tabindex: "-1" }, state.reason === "Rain" ? "Rain day" : "Close a day"), ui.slabSpot()];
    const nameOf = function (id) { return id === "all" ? "Everyone" : (findIn(data.calendar.resources, id) || {}).name || "They"; };
    const change = function () { at.redraw(); at.again(true); };
    const job = state.date && state.who ? jobs.get(closeKey(state)) : null;

    if (!state.date || state.pickDay) {
      body.push(ui.head("Which day?", { plain: true }), week(at, {
        from: state.from, date: state.date, least: at.today(), info: function (day) { return isClosed(data.calendar, day) ? { soft: true, note: "Closed" } : {}; },
        on: function (day) { state.date = day; state.pickDay = false; change(); }, turn: function (from) { state.from = from < at.today() ? at.today() : from; change(); }
      }));
      return { title: "Close a day", body: body };
    }
    body.push(ui.rows([{ key: "day", name: longDay(state.date), word: { say: "Change", key: "day-change", label: "Another day", open: function () { state.pickDay = true; at.redraw(); } } }]));

    const places = people(data.calendar).concat(list(data.calendar.resources).filter(function (one) { return one.kind === "table"; }));
    if (!state.who) {
      body.push(ui.head("Who is off?"), ui.rows([{ key: "all", tall: true, name: "Everyone", note: "The shop is closed.", open: function () { state.who = "all"; change(); } }].concat(places.slice(0, 30).map(function (one) { return { key: one.id, tall: true, name: one.name, open: function () { state.who = one.id; change(); } }; }))));
      return { title: "Close a day", body: body };
    }
    body.push(ui.rows([{ key: "who", name: nameOf(state.who), word: { say: "Change", key: "who-change", label: "Someone else", open: function () { state.who = null; change(); } } }]));
    if (!data.preview || data.date !== state.date || data.who !== state.who) return { title: "Close a day", body: body.concat(ui.soft("Getting who is booked")) };

    const booked = data.preview.bookings;
    const day = nearDay(at, state.date);
    const args = Object.assign({ date: state.date }, state.who === "all" ? null : { resourceId: state.who });

    if (job) return moveList(at, state, job, body, day);

    if (!booked.length) {
      body.push(ui.p(data.isShut ? day + " is closed already, and nobody is booked." : "Nobody is booked. Nothing has to be moved."));
      return { title: "Close a day", body: body, slab: data.isShut ? null : { say: (state.who === "all" ? "Close " + (day === "Today" ? "today" : day) : nameOf(state.who) + " is off " + (day === "Today" ? "today" : "on " + day)), doing: "Closing", do: function () { return keepThem(at, state, args, day); } } };
    }
    body.push(ui.p(at.plural(booked.length, "person is", "people are") + " booked. " + (data.preview.returnsCents ? "Cancelling " + (booked.length === 1 ? "it" : "them") + " returns " + at.exact(data.preview.returnsCents) + "." : "Nothing would go back, because nothing is paid.")),
      ui.rows(booked.map(function (one) { return { key: "booked-" + one.id, left: at.label(one.start, "time"), name: one.client || "Walk-in", go: ["visit", one.id] }; })),
      ui.head("What happens to them?"),
      ui.rows([
        { key: "move", tall: true, name: "Move them to another day", note: (data.isShut ? "" : "Closes the day first. ") + "You see every new time before anything moves.", open: async function () {
          if (!data.isShut) { const got = await at.ask("day.close", Object.assign({ then: "keep", idem: at.core.idem() }, args, state.reason ? { reason: state.reason } : null)); if (!got.ok) { at.said(got.error.message, { alert: true }); return; } }
          planMoves(at, state, booked);
        } },
        { key: "cancel", tall: true, name: "Cancel them and give everything back", note: data.preview.returnsCents ? at.exact(data.preview.returnsCents) + " goes back." : null, open: function () { cancelDay(at, state, args, day, nameOf(state.who)); } },
        data.isShut ? null : { key: "keep", tall: true, name: "Keep them, just stop new ones", doing: "Closing", do: function () { return keepThem(at, state, args, day); } }
      ]));
    return { title: "Close a day", body: body };
  }

  async function keepThem(at, state, args, day) {
    const got = await at.ask("day.close", Object.assign({ then: "keep", idem: at.core.idem() }, args, state.reason ? { reason: state.reason } : null));
    if (!got.ok) return got;
    const count = got.bookings.length;
    at.said(day + " is closed to new bookings." + (count ? " " + at.plural(count, "person is", "people are") + " still coming." : ""));
    showDay(at, state.date);
    at.keep.close = null;
    at.go("calendar", null, { replace: true });
    return null;
  }

  function cancelDay(at, state, args, day, who) {
    return at.slip(async function () {
      const now = await at.ask("day.close", Object.assign({ then: "cancel", preview: true }, args));
      if (!now.ok) return now;
      const count = now.bookings.length;
      const visits = at.plural(count, "visit");
      let why = null;
      return {
        head: (state.who === "all" ? "Close " + (day === "Today" ? "today" : day) : who + " is off " + (day === "Today" ? "today" : "on " + day)) + " and cancel " + visits, cents: now.returnsCents, op: "day.close",
        args: function (now_) { const reason = why ? why.read() : now_.reason; return reason === undefined ? null : Object.assign({ then: "cancel", reason: reason }, args); },
        draw: function (now_, slip, ui) { why = ui.box({ name: "why", label: "Why?", value: now_.reason || state.reason || "", need: "Type a reason. It goes into the email.", max: 300, on: function (value) { now_.reason = value; } }); return why; },
        rows: ["Everyone gets an email today with the reason you type."],
        sum: now.bookings.map(function (one) { return [at.label(one.start, "time") + ", " + (one.client || "Walk-in"), one.returnsCents]; }).concat([["Goes back", now.returnsCents]]),
        button: "Cancel " + visits + (now.returnsCents ? " and return " + at.exact(now.returnsCents) : ""), doing: "Cancelling", back: "Go back, change nothing",
        done: function (answer) { showDay(at, state.date); return { say: answer.message, alert: answer.failed.length > 0, more: answer.failed.map(function (one) { return (one.client || "Walk-in") + ", " + at.label(one.start, "time") + ", is still booked."; }).concat(answer.returnsCents ? [at.exact(answer.returnsCents) + " goes back."] : []) }; }
      };
    });
  }

  function moveList(at, state, job, body, day) {
    const ui = at.ui;
    const moved = job.items.filter(function (one) { return one.moved; }).length;
    const ready = job.items.filter(function (one) { return !one.moved && one.slot; }).length;
    body.push(ui.p(day + " is closed to new bookings."), job.planning ? ui.soft("Looking for other times. " + job.items.length + " of " + job.total + ".") : null,
      ui.rows(job.items.map(function (one) {
        return {
          key: "move-" + one.id, name: one.name || "Walk-in", soft: one.moved, alert: !one.moved && !one.slot,
          note: ["Was " + inWords(at, one.start), one.moved ? "Moved to " + slotWords(at, one.slot, one.mode) : one.slot ? "Now " + slotWords(at, one.slot, one.mode) + (one.slot.resourceId && findIn(at.shop.resources, one.slot.resourceId) ? " with " + findIn(at.shop.resources, one.slot.resourceId).name : "") : one.why],
          word: one.moved || job.running ? null : { say: "Change", key: "move-change-" + one.id, label: "Another time for " + (one.name || "the walk-in"), open: function () { changeOne(at, one, job, state); } }
        };
      })));
    const left = job.items.length - moved;
    if (!job.planning && !job.running && !left) body.push(ui.p("Everyone has another time, and an email that says so."));
    else if (!job.planning && !job.running && !ready && left) body.push(ui.p("Pick another time for the rest, or cancel them from their visit."));
    const slab = job.planning ? null : job.running ? { say: moved + " of " + job.items.length + " moved", open: function () {} }
      : ready ? { say: "Move " + (ready === 1 ? at.first(job.items.find(function (one) { return !one.moved && one.slot; }).name) : "all " + ready), open: function () { if (!at.isOffline) runMoves(at, job); } }
        : { say: "Done", open: function () { jobs.delete(closeKey(state)); showDay(at, state.date); at.go("calendar", null, { replace: true }); } };
    return { title: "Close a day", body: body, slab: slab };
  }

  /* Another time for one of them, without leaving the list. */
  async function changeOne(at, one, job, state) {
    const got = await at.ask("booking.get", { id: one.id });
    if (!got.ok) { at.said(got.error.message, { alert: true }); return; }
    const row = visitRow(at, got);
    if (row.start !== one.start) { one.moved = true; one.slot = { start: row.start, resourceId: row.resourceId }; at.redraw(); return; }
    const place = at.ui.el("div");
    const pick = { from: at.core.time.addDays(state.date, 1), date: null, person: null };
    const inner = Object.create(at);
    inner.keep = { typed: {} };
    inner.redraw = function () { at.ui.clear(place); at.ui.put(place, whenPart(inner, pick, moveRequest(row), { date: pick.from, on: function (slot) { one.slot = slot; one.why = null; layer.close(); at.redraw(); } })); };
    const layer = at.sheet({ head: "Another time for " + at.first(row.name), body: place, close: "Go back" });
    inner.redraw();
  }

  // ---------------------------------------------------------------------
  // 10. The screens
  // ---------------------------------------------------------------------

  const getVisit = function (at) { return at.ask("booking.get", { id: at.id }); };

  Console.add({ screens: {
    calendar: { place: "list", wide: "grid", title: "Calendar", getting: "the calendar", word: "calendar", clock: true, load: loadCalendar, draw: drawCalendar },
    book: { place: "main", under: "any", title: "Add a booking", draw: drawBook, every: 5 * MINUTE },
    move: { place: "main", under: "any", wide: "calendar-move", title: "Move", getting: "the visit", load: getVisit, draw: drawMove },
    change: { place: "main", under: "any", title: "Change", getting: "the visit", load: getVisit, draw: drawChange },
    repeat: { place: "main", under: "any", title: "The same again", getting: "the visit", load: getVisit, draw: drawRepeat },
    waits: {
      place: "main", under: "any", title: "Who’s waiting", getting: "the waiting list", load: function (at) { return at.ask("waits", {}); },
      draw: function (at, data) { return { title: "Who’s waiting", body: [at.ui.el("h1", { tabindex: "-1" }, "Who’s waiting"), at.ui.slabSpot(), data.waits.length ? waitRows(at, data.waits, true) : at.ui.p("Nobody is waiting for an opening.")], slab: { say: "Add a booking", go: ["book"] } }; }
    },
    block: {
      place: "main", under: "any", title: "Block time", getting: "the people", draw: drawBlock,
      load: async function (at) { const got = await at.ask("calendar", { from: at.today(), to: at.today() }); return got.ok ? { ok: true, resources: got.resources.map(function (one) { return { id: one.id, name: one.name, kind: one.kind }; }) } : got; }
    },
    "close-day": { place: "main", under: "any", who: "owner", title: "Close a day", getting: "the day", load: loadClose, draw: drawClose }
  } });

  /* For calendar.js, which is only ever opened from a screen of this file. */
  Console.days = {
    shown: shown, showDay: showDay, turnWeek: turnWeek, shownDay: shownDay, dateOf: dateOf, dayWords: dayWords, longDay: longDay, nearDay: nearDay, whenWords: whenWords, inWords: inWords, longWords: longWords, week: week, minutesOf: minutesOf,
    modeOf: modeOf, servicesOf: servicesOf, serviceOf: serviceOf, takers: takers, onlyDays: onlyDays, onlyDates: onlyDates, isClosed: isClosed, carWords: carWords, hasCar: hasCar, look: look, forget: forget,
    visitRow: visitRow, visitWords: visitWords, moveRequest: moveRequest, moveSlab: moveSlab, cannotMove: cannotMove, toldWords: toldWords, whenPart: whenPart, slotWords: slotWords, freeAt: freeAt,
    calendarOther: calendarOther, prepRow: prepRow, stillBooked: stillBooked, sampleHours: sampleHours, datesList: datesList, startsOf: startsOf, takenWords: takenWords, rosterRows: rosterRows, openAgain: openAgain, drawMove: drawMove
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
