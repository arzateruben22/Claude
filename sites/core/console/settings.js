/* The owner console: Shop, and everything behind its rows but Prices and times (money.js), Sold out (orders.js),
   Close the shop for a day (book.js) and This phone (console.js). console.js loads it when one of these is opened.
   How a screen is made is at the top of console.js.

   Screens and what they take
     shop                     the list of rows, each with how it stands now
     hours                    the shop's week. id of a person, a van or a table: that one's own week
     days-off                 days the shop, or one person, is not there. hand { resourceId, date } fills it in
     staff                    who may sign in. hand { open: "new" } or the id of a person opens that one
     rules                    what people agree to. id of a service: the rule of that service alone
     discounts, photos, messages, connected, audit
     import                   only the name: it opens people-import, which people.js draws
     my-visits, my-days-off   for somebody who works here: their own and nobody else's

   Everything on the site is changed by admin.catalog.save. What it changed can be taken back for ten seconds. */

(function (root) {
  "use strict";

  const CC = root.CoreConsole;
  if (!CC || !CC.add) throw new Error("settings.js: load console.js first");

  const NOON = 12 * 60;
  const DAY = 24 * 60;
  const UNDO = 10000;
  const CALENDAR = 41;            // the most days admin.calendar answers in one go, counted from the first
  const WEEK = [1, 2, 3, 4, 5, 6, 0];      // a week at work starts on Monday
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function list(value) {
    return Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
  }

  function given(value) {
    return value !== undefined && value !== null;
  }

  function has(object, name) {
    return Object.prototype.hasOwnProperty.call(object || {}, name);
  }

  function copy(value) {
    return value === undefined ? null : JSON.parse(JSON.stringify(value));
  }

  function same(a, b) {
    return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  }

  function lower(text) {
    return String(text || "").charAt(0).toLowerCase() + String(text || "").slice(1);
  }

  function upper(text) {
    return String(text || "").charAt(0).toUpperCase() + String(text || "").slice(1);
  }

  function dayName(at, date) {
    return at.label(at.core.time.toMs(date, NOON), "day");
  }

  function whenWords(at, ms) {
    const date = at.core.time.parts(ms).date;
    const time = at.label(ms, "time");
    return date === at.today() ? "today at " + time : date === at.core.time.addDays(at.today(), -1) ? "yesterday at " + time : at.label(ms, "day") + " at " + time;
  }

  /* 600 -> "10:00 AM". Minutes may pass midnight. */
  function clock(at, minutes) {
    return at.label(at.core.time.toMs("2027-01-05", ((minutes % DAY) + DAY) % DAY), "time");
  }

  function hoursWords(at, ranges) {
    return list(ranges).length ? ranges.map(function (range) { return clock(at, range[0]) + " to " + clock(at, range[1]); }).join(", ") : "Closed";
  }

  /* The same for the end of a row: every stretch on a line of its own, and never broken in two. */
  function hoursAside(at, ranges) {
    return at.ui.el("span.k-hours", list(ranges).length ? ranges.map(function (range) { return at.ui.el("span", hoursWords(at, [range])); }) : at.ui.el("span", "Closed"));
  }

  /* "10 to 7", for the row in Shop. */
  function shortHours(at, ranges) {
    if (!list(ranges).length) return "closed today";
    return "today " + ranges.map(function (range) { return range.map(function (minutes) { return clock(at, minutes).replace(":00", "").replace(/ [AP]M$/, ""); }).join(" to "); }).join(", ");
  }

  function noun(at) {
    return at.plan.kind === "tables" ? ["table", "tables"] : at.plan.kind === "stops" ? ["stop", "stops"] : ["visit", "visits"];
  }

  /* The page is drawn again now and then, and one that looks the same is not swapped: the boxes on the screen can be
     the ones of an earlier drawing. This gives back the form that is really there. */
  function keepForm(at, node, name) {
    const forms = at.keep.forms = at.keep.forms || {};
    const all = forms[name || "form"] = list(forms[name || "form"]).filter(function (one) { return one.isConnected; }).concat([node]);
    const live = function () { return all.concat(list(forms[name || "form"])).find(function (one) { return one.isConnected; }) || node; };
    live.node = node;
    return live;
  }

  /* ---------- saving something that is on the site ---------- */

  function readPath(config, path) {
    let value = config;
    path.split(".").forEach(function (part) {
      if (!given(value)) return;
      value = Array.isArray(value) ? value.find(function (one) { return one && (one.id === part || one.code === part); }) : value[part];
    });
    return value === undefined ? null : value;
  }

  /* set: { path: value }. The old values are what Undo puts back. */
  async function saveSet(at, config, set, say) {
    const before = {};
    Object.keys(set).forEach(function (path) { before[path] = copy(readPath(config, path)); });
    const got = await at.ask("catalog.save", { set: set });
    if (got.ok) at.said(say, { word: "Undo", ms: UNDO, do: function () { return at.ask("catalog.save", { set: before }); } });
    return got;
  }

  function catalog(at) {
    return at.ask("catalog.get", {});
  }

  /* ---------- the list of rows ---------- */

  const ALSO = { today: ["Today", "Everybody who is coming today"], calendar: ["Calendar", null], orders: ["Orders", null], stops: ["Stops", null], "sold-out": ["Sold out", null] };

  function ruleWords(at, policy) {
    const free = policy.cancelHours ? ", " + (policy.cancelHours === 1 ? "1 hour" : policy.cancelHours + " hours") + " to cancel" : "";
    return {
      none: "Pay at the visit", card: "Card on file" + free, prepay: "Paid ahead" + free,
      deposit: (given(policy.depositCents) ? at.money(policy.depositCents) : (policy.depositPercent || 0) + "%") + " to hold" + free,
      hold: (given(policy.holdPerGuestCents) ? at.money(policy.holdPerGuestCents) + " a guest held" : at.money(policy.holdCents || 0) + " held") + free
    }[policy.type] || "";
  }

  function trouble(at, status) {
    if (!status || !status.ok) return null;
    const bad = [["Email", status.email], ["Texts", status.texts]].find(function (one) { return one[1].state === "trouble"; });
    if (bad) return bad[0] + " stopped" + (bad[1].lastAt ? " " + whenWords(at, bad[1].lastAt).replace(/ at .*/, "") : "");
    if (status.sweep.late) return "Reminders are late";
    return status.confirm.length ? "Something to confirm" : null;
  }

  function offDays(at, config) {
    const today = at.today();
    const out = list(config.closed).map(function (date) { return { date: date, id: null, name: "Everyone" }; });
    list(config.resources).forEach(function (one) { list(one.off).forEach(function (date) { out.push({ date: date, id: one.id, name: one.name }); }); });
    return out.filter(function (one) { return one.date >= today; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  const shop = {
    place: "list", title: "Shop", word: "shop", getting: "the shop",
    load: async function (at) {
      if (!at.isOwner) return { ok: true };
      const got = await Promise.all([catalog(at), at.ask("status", {}), at.ask("staff", {}), at.core.gallery(), list(at.shop.items).length ? at.ask("stock", {}) : null]);
      return got[0].ok ? { ok: true, config: got[0].config, status: got[1], staff: got[2], photos: got[3], stock: got[4] } : got[0];
    },
    beside: function (at) { return at.isOwner ? { name: "prices" } : { name: "my-visits" }; },
    draw: function (at, data) {
      const ui = at.ui;
      // On a desktop the row of what stands beside the list is the chosen one.
      const open = at.current && at.current.name !== "shop" ? at.current.name : at.isOwner ? "prices" : "my-visits";
      const row = function (name, say, right, more) {
        return Object.assign({ key: name, name: say, right: right || null, tall: true, go: [name], chosen: at.wide && open === name }, more);
      };
      const also = at.plan.also.filter(function (name) { return ALSO[name] && name !== "sold-out"; }).map(function (name) { return row(name, ALSO[name][0]); });
      const rows = at.isOwner ? ownerRows(at, data, row) : [
        row("my-visits", "My visits and tips"), list(at.shop.items).length && at.plan.also.includes("sold-out") ? row("sold-out", "Sold out") : null, row("my-days-off", "My days off"), row("phone", "This phone")
      ];
      return { title: "Shop", body: [ui.el("h1.k-day", { tabindex: "-1" }, "Shop"), ui.rows(also.concat(rows))] };
    }
  };

  function ownerRows(at, data, row) {
    const config = data.config;
    const status = data.status;
    const bookable = list(config.services).length > 0;
    const onlyServices = bookable && !list(config.items).length;
    const priced = onlyServices ? list(config.services).length : ["services", "options", "items", "packs", "plans"].reduce(function (sum, name) { return sum + list(config[name]).length; }, 0);
    const off = offDays(at, config);
    const codes = list(config.codes).concat(list(config.deals)).filter(function (one) { return isOn(at, one); }).length;
    const out = data.stock && data.stock.ok ? list(data.stock.items || data.stock.rows).filter(function (one) { return one.soldOut || one.left === 0; }).length : null;
    const held = status.ok ? (status.email.held || 0) + (status.texts.held || 0) : 0;
    const bad = trouble(at, status);
    const people = data.staff.ok ? data.staff.rows.filter(function (one) { return one.active && one.role !== "station"; }).length : null;
    const photos = data.photos && data.photos.ok !== false ? list(data.photos.photos || data.photos).length : 0;
    return [
      row("prices", "Prices and times", at.plural(priced, onlyServices ? "service" : "price")),
      at.plan.also.includes("sold-out") ? row("sold-out", "Sold out", given(out) ? (out ? at.plural(out, "item") : "Nothing") : null) : null,
      row("hours", "Hours", config.hours ? shortHours(at, root.CoreEngine.hoursOn(config, at.today())) : "Not set"),
      row("days-off", "Days off", off.length ? "next " + dayName(at, off[0].date).replace(/^[^,]*, /, "") : "None"),
      row("staff", "People", people),
      bookable ? row("rules", "Rules", ruleWords(at, config.policy)) : null,
      row("discounts", "Discount codes", codes ? codes + " on" : "None"),
      bookable ? row("photos", "Photos on the site", photos ? String(photos) : "None") : null,
      row("messages", "Messages", held ? held + " not sent" : null, { alert: held > 0 }),
      row("connected", "What's connected", bad, { alert: !!bad }),
      row("audit", "Who did what"), row("phone", "This phone"),
      bookable ? row("close-day", "Close the shop for a day") : null,
      row("people-import", "Bring in a client list"),
      at.core.mode === "demo" ? { key: "reset", name: overWords(at), tall: true, open: function () { startOver(at); } } : null
    ];
  }

  /* The preview of a real shop is not a demo to the one it is for. */
  function overWords(at) {
    return at.shop.preview ? "Start the preview over" : "Start the demo over";
  }

  function startOver(at) {
    const word = at.shop.preview ? "preview" : "demo";
    at.sheet({ head: overWords(at) + "?", say: "This puts the sample clients back and removes what you added. Prices, hours and rules go back too.", close: "Keep it as it is", rows: [{ say: overWords(at), doing: "Starting over", do: async function () {
      const got = await at.ask("demo.reset", {});
      if (got.ok) at.said("The " + word + " is as it was at the start.");
      return got;
    } }] });
  }

  /* ---------- who is outside new hours ---------- */

  function overlap(some, others) {
    const out = [];
    some.forEach(function (a) { others.forEach(function (b) { const from = Math.max(a[0], b[0]); const to = Math.min(a[1], b[1]); if (from < to) out.push([from, to]); }); });
    return out;
  }

  /* When one person, van or table works on a date, by the core's own rules (engine.js, section 4). */
  function worksOn(config, resourceId, date) {
    const one = list(config.resources).find(function (person) { return person.id === resourceId; });
    if (list(config.closed).includes(date) || (one && list(one.off).includes(date))) return [];
    const all = root.CoreEngine.hoursOn(config, date);
    if (!one || !one.hours) return all;
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    return has(config.hoursOn, date) ? overlap(one.hours[dow], all) : one.hours[dow];
  }

  function fits(at, config, booking) {
    const time = at.core.time;
    const date = time.parts(booking.start).date;
    const long = booking.end - booking.start > DAY * 60000;      // a car that stays for days only has to be brought in time
    return [date, time.addDays(date, -1)].some(function (day) {
      return worksOn(config, booking.resourceId, day).some(function (range) { return booking.start >= time.toMs(day, range[0]) && (long || booking.end <= time.toMs(day, range[1])); });
    });
  }

  /* Everybody still coming from one day to another. */
  async function comingBetween(at, from, to, resourceId) {
    const out = [];
    const seen = new Set();
    for (let day = from; day <= to; day = at.core.time.addDays(day, CALENDAR + 1)) {
      const last = at.core.time.addDays(day, CALENDAR);
      const got = await at.ask("calendar", Object.assign({ from: day, to: last < to ? last : to }, resourceId ? { resourceId: resourceId } : {}));
      if (!got.ok) return got;
      got.bookings.forEach(function (one) {
        if (seen.has(one.id) || !["pending", "confirmed", "arrived"].includes(one.status)) return;
        seen.add(one.id);
        out.push(one);
      });
    }
    return { ok: true, bookings: out.sort(function (a, b) { return a.start - b.start; }) };
  }

  /* The ones that are inside the hours of now and outside the new ones. */
  async function leftOutside(at, before, after) {
    const days = Math.max(1, Math.min(180, (after.booking && after.booking.horizonDays) || 60));
    const got = await comingBetween(at, at.today(), at.core.time.addDays(at.today(), days));
    return got.ok ? Object.assign(got, { bookings: got.bookings.filter(function (one) { return one.start > at.now() && fits(at, before, one) && !fits(at, after, one); }) }) : got;
  }

  function comingRows(at, bookings, all) {
    const ui = at.ui;
    const shown = all ? bookings : bookings.slice(0, 12);
    return [ui.rows(shown.map(function (one) {
      return { key: one.id, name: one.name || "No name", note: [list(one.services).join(", "), at.label(one.start, "day") + ", " + at.label(one.start, "time")] };
    })), shown.length < bookings.length ? ui.soft("And " + (bookings.length - shown.length) + " more.") : null];
  }

  /* Who is in the way of a change, and what can be done about it. The buttons stand over the list: with twenty names
     under the heading nobody would find them at the end. */
  function decide(at, spec) {
    const layer = at.sheet({
      head: spec.head, say: spec.say, close: "Go back, change nothing",
      body: [at.ui.buttons(spec.actions.map(function (one, i) {
        return { say: one.say, main: !i, open: async function () {
          layer.close();
          if (one.go) { at.go.apply(null, one.go); return; }
          const got = await one.do();
          if (got && got.ok === false) at.said(got.error.message, { alert: true }); else at.again(true);
        } };
      })), comingRows(at, spec.bookings)]
    });
  }

  /* Shows who is outside first, then saves. The button is the only step: going back changes nothing. */
  async function saveHours(at, spec) {
    const found = await leftOutside(at, spec.config, spec.after);
    if (!found.ok) return found;
    if (!found.bookings.length) return spec.save();
    const n = found.bookings.length;
    const words = noun(at);
    decide(at, {
      head: at.plural(n, words[0], words[1]) + (n === 1 ? " is" : " are") + " outside these hours", say: n === 1 ? "It stays booked unless you move it." : "They stay booked unless you move them.",
      actions: [{ say: spec.word, do: spec.save }], bookings: found.bookings
    });
    return null;
  }

  /* ---------- hours ---------- */

  function text24(minutes) {
    const day = minutes % DAY;
    return String(Math.floor(day / 60)).padStart(2, "0") + ":" + String(day % 60).padStart(2, "0");
  }

  function minutesOf(text) {
    const found = /^(\d{1,2}):(\d{2})/.exec(text || "");
    return found ? Number(found[1]) * 60 + Number(found[2]) : null;
  }

  /* What is in the boxes of one day, as the core's own ranges. { ranges } or { wrong, box } */
  function readDay(stretches) {
    const ranges = [];
    for (let i = 0; i < stretches.length; i += 1) {
      const from = minutesOf(stretches[i][0]);
      let to = minutesOf(stretches[i][1]);
      if (from === null) return { wrong: "Pick when it starts.", box: [i, 0] };
      if (to === null) return { wrong: "Pick when it ends.", box: [i, 1] };
      if (to === from) return { wrong: "It ends when it starts.", box: [i, 1] };
      if (to < from) to += DAY;       // open past midnight
      const last = ranges[ranges.length - 1];
      if (last && from < last[1]) return { wrong: "This starts before the first stretch is over.", box: [i, 0] };
      ranges.push([from, to]);
    }
    return { ranges: ranges };
  }

  function toBoxes(ranges) {
    return list(ranges).map(function (range) { return [text24(range[0]), text24(range[1])]; });
  }

  /* The two boxes of every stretch of one day. day: [["10:00","19:00"]], changed in place. */
  function stretchBoxes(at, name, day, change) {
    const ui = at.ui;
    return day.map(function (stretch, i) {
      const box = function (which, label) {
        const made = ui.box({ name: name + "-" + i + "-" + which, label: label, type: "time", value: stretch[which], need: which ? "Pick when it ends." : "Pick when it starts.", on: function (value) { stretch[which] = value; change(); } });
        // The label alone does not say which day it is about.
        made.setAttribute("data-stretch", name + "-" + i + "-" + which);
        return made;
      };
      return ui.el("div.k-stretch", box(0, day.length > 1 ? (i ? "And again from" : "From") : "From"), box(1, "To"));
    });
  }

  function failStretch(at, name, found) {
    const spot = root.document.querySelector("[data-stretch='" + name + "-" + found.box[0] + "-" + found.box[1] + "']");
    if (spot && spot.fail) spot.fail(found.wrong); else at.said(found.wrong, { alert: true });
  }

  const hours = {
    place: "main", under: "shop", title: "Hours", getting: "the hours", who: "owner", load: catalog,
    draw: function (at, data) {
      const ui = at.ui;
      const config = data.config;
      const person = at.id ? list(config.resources).find(function (one) { return one.id === at.id; }) : null;
      if (at.id && !person) return { title: "Hours", body: [ui.el("h1", { tabindex: "-1" }, "Hours"), ui.p("There is nobody by that name here."), ui.buttons([{ say: "The shop's hours", go: ["hours"] }])] };
      const week = person ? person.hours || config.hours : config.hours;
      const title = person ? person.name + "'s hours" : "Hours";
      // What is being changed lives here until it is saved, so that a new answer from the core does not wipe it.
      const draft = at.keep.week = at.keep.week || {};
      const before = function (dow) { return week ? list(week[dow]) : []; };
      const dayOf = function (dow) { return draft[dow] || toBoxes(before(dow)); };
      const forget = function (dow) { Object.keys(at.keep.typed || {}).forEach(function (name) { if (name.startsWith("d" + dow + "-")) delete at.keep.typed[name]; }); };
      const put = function (dow, day) { draft[dow] = day; forget(dow); at.redraw(); };

      const rows = WEEK.map(function (dow) {
        const now = dayOf(dow);
        const read = readDay(now);
        const changed = has(draft, dow) && !(read.ranges && same(read.ranges, before(dow)));
        return ui.fold({
          key: "day-" + dow, name: DAYS[dow], right: read.ranges ? hoursAside(at, read.ranges) : "Not finished", note: changed ? "Not saved yet" : null,
          body: function () {
            const mine = draft[dow] || toBoxes(before(dow));
            return [
              mine.length ? stretchBoxes(at, "d" + dow, mine, function () { draft[dow] = mine; at.setSlab(at, slab()); }) : ui.p(person ? person.name + " is off on " + DAYS[dow] + "s." : "Closed on " + DAYS[dow] + "s."),
              ui.buttons([
                mine.length ? null : { key: "open-" + dow, say: "Open on " + DAYS[dow] + "s", open: function () { put(dow, copyOf(dow)); } },
                mine.length && mine.length < 3 ? { key: "more-" + dow, say: mine.length > 1 ? "Add another stretch" : "Add a second stretch", open: function () { const end = minutesOf(mine[mine.length - 1][1]); put(dow, mine.concat([[text24((given(end) ? end : 960) + 60), text24((given(end) ? end : 960) + 240)]])); } } : null,
                mine.length > 1 ? { key: "less-" + dow, say: "Take the last one off", open: function () { put(dow, mine.slice(0, -1)); } } : null,
                mine.length ? { key: "shut-" + dow, say: person ? "Off on " + DAYS[dow] + "s" : "Closed on " + DAYS[dow] + "s", open: function () { put(dow, []); } } : null
              ])
            ];
          }
        });
      });

      /* A day that opens for the first time starts with the hours of another open day. */
      function copyOf(dow) {
        const other = [1, 2, 3, 4, 5, 6].map(function (step) { return dayOf((dow + step) % 7); }).find(function (day) { return day.length; });
        return other ? copy(other) : [["10:00", "18:00"]];
      }

      function changes() {
        const out = {};
        Object.keys(draft).forEach(function (dow) {
          const read = readDay(draft[dow]);
          if (!read.ranges || !same(read.ranges, before(dow))) out[dow] = read;
        });
        return out;
      }

      function slab() {
        const found = changes();
        const names = Object.keys(found);
        if (!names.length) return null;
        return { say: names.length === 1 ? "Put " + DAYS[names[0]] + "'s hours on the site" : "Put these hours on the site", doing: "Looking who is booked", do: function () { return save(changes()); } };
      }

      async function save(found) {
        const names = Object.keys(found);
        const wrong = names.find(function (dow) { return found[dow].wrong; });
        if (wrong !== undefined) {
          at.keep.folds = Object.assign(at.keep.folds || {}, { ["day-" + wrong]: true });
          at.redraw();
          failStretch(at, "d" + wrong, found[wrong]);
          return null;
        }
        const base = person ? "resources." + person.id + ".hours" : "hours";
        const own = person ? person.hours : config.hours;
        const whole = {};
        for (let dow = 0; dow < 7; dow += 1) whole[dow] = found[dow] ? found[dow].ranges : before(dow);
        const set = {};
        // A week of one's own is always written out in full: a day that is left out would be a day off.
        if (own) names.forEach(function (dow) { set[base + "." + dow] = found[dow].ranges; }); else set[base] = whole;
        const after = copy(config);
        if (person) after.resources.find(function (one) { return one.id === person.id; }).hours = whole; else after.hours = whole;
        return saveHours(at, { config: config, after: after, word: "Put these hours on the site", save: async function () {
          const got = await saveSet(at, config, set, person ? person.name + "'s hours are saved." : "The new hours are on the site.");
          if (got.ok) { at.keep.week = {}; Object.keys(at.keep.typed || {}).forEach(function (name) { if (/^d\d-/.test(name)) delete at.keep.typed[name]; }); }
          return got;
        } });
      }

      return {
        title: title,
        body: [
          ui.el("h1", { tabindex: "-1" }, title), at.core.sample.includes("hours") ? ui.p("Preview: sample times until the shop confirms its hours.") : null,
          person ? ui.p(person.hours ? "These are " + person.name + "'s own hours." : person.name + " works the shop's hours. Change a day here and the whole week becomes " + person.name + "'s own.") : null, ui.slabSpot(),
          ui.rows(rows),
          person && person.hours ? ui.buttons([{ say: "Use the shop's hours again", doing: "Looking who is booked", do: function () {
            const after = copy(config);
            after.resources.find(function (one) { return one.id === person.id; }).hours = null;
            return saveHours(at, { config: config, after: after, word: "Use the shop's hours", save: async function () { const got = await saveSet(at, config, { ["resources." + person.id + ".hours"]: null }, person.name + " works the shop's hours now."); if (got.ok) at.keep.week = {}; return got; } });
          } }]) : null,
          person ? null : [oneDates(at, config), ownWeeks(at, config, list(config.resources).every(function (one) { return (one.kind || "staff") === "staff"; }) ? "Person by person" : null)]
        ],
        slab: slab()
      };
    }
  };

  /* People, vans and tables with a week of their own. */
  function ownWeeks(at, config, title) {
    const ui = at.ui;
    const all = list(config.resources).filter(function (one) { return one.kind !== "table"; });
    return all.length ? [ui.head(title || "One by one"), ui.rows(all.map(function (one) {
      return { key: "own-" + one.id, name: one.name, right: one.hours ? "Own hours" : "The shop's hours", go: ["hours", one.id] };
    }))] : null;
  }

  /* One date that is different: a short day before a holiday, a Sunday that is open. */
  function oneDates(at, config) {
    const ui = at.ui;
    const today = at.today();
    const dates = Object.keys(config.hoursOn || {}).filter(function (date) { return date >= today; }).sort();
    const add = at.keep.oneDay;
    let body = null;
    if (add) {
      const date = ui.box({ name: "one-date", label: "Which day?", type: "date", need: "Pick a day.", attrs: { min: today }, check: function (value) { return value < today ? "That day is over." : list(config.closed).includes(value) ? "The shop is closed that day. Open it again under Days off first." : null; } });
      const form = keepForm(at, ui.form([date]), "one-day");
      body = ui.el("div.k-under", form.node, stretchBoxes(at, "one", add, function () {}), ui.buttons([
        { key: "one-save", say: "Put this day on the site", doing: "Looking who is booked", do: async function () {
          const got = form().read();
          if (!got) return null;
          const read = readDay(add);
          if (read.wrong) { failStretch(at, "one", read); return null; }
          const after = copy(config);
          after.hoursOn = Object.assign({}, after.hoursOn, { [got["one-date"]]: read.ranges });
          return saveHours(at, { config: config, after: after, word: "Put this day on the site", save: function () { return saveDates(at, config, after.hoursOn, dayName(at, got["one-date"]) + ": " + hoursWords(at, read.ranges) + "."); } });
        } },
        { key: "one-back", say: "Never mind", open: function () { closeOne(at); at.redraw(); } }
      ]));
    }
    return [ui.head("Different hours on one date", add ? {} : { word: { key: "one-add", say: "Add", label: "Add different hours on one date", open: function () { at.keep.oneDay = [["10:00", "14:00"]]; at.redraw(); } } }),
      dates.length ? ui.rows(dates.map(function (date) {
        return { key: "on-" + date, name: dayName(at, date), right: hoursAside(at, config.hoursOn[date]), word: { key: "off-" + date, say: "Take off", label: "Take off " + dayName(at, date), doing: "Saving", do: function () {
          const rest = copy(config.hoursOn);
          delete rest[date];
          return saveDates(at, config, rest, dayName(at, date) + " has its usual hours again.");
        } } };
      })) : add ? null : ui.p("None. For a short day before a holiday, or a day you open when you are usually closed."), body];
  }

  async function saveDates(at, config, all, say) {
    const got = await saveSet(at, config, { hoursOn: all }, say);
    if (got.ok) closeOne(at);
    return got;
  }

  function closeOne(at) {
    at.keep.oneDay = null;
    Object.keys(at.keep.typed || {}).forEach(function (name) { if (name.startsWith("one-")) delete at.keep.typed[name]; });
  }

  /* ---------- days off ---------- */

  function datesFrom(at, from, to) {
    const out = [];
    for (let day = from; day <= to && out.length < 120; day = at.core.time.addDays(day, 1)) out.push(day);
    return out;
  }

  const daysOff = {
    place: "main", under: "shop", title: "Days off", getting: "the days off", who: "owner",
    load: async function (at) {
      const got = await Promise.all([catalog(at), at.ask("calendar", { from: at.today(), to: at.core.time.addDays(at.today(), CALENDAR) })]);
      return got[0].ok ? { ok: true, config: got[0].config, blocks: got[1].ok ? list(got[1].blocks) : [] } : got[0];
    },
    draw: function (at, data) {
      const ui = at.ui;
      const config = data.config;
      const today = at.today();
      const people = list(config.resources).filter(function (one) { return one.kind !== "table"; });
      const from = ui.box({ name: "from", label: "From", type: "date", value: at.hand.date || "", need: "Pick a day.", attrs: { min: today }, on: function () { at.setSlab(at, slab()); }, check: function (value) { return value < today ? "That day is over." : null; } });
      const to = ui.box({ name: "to", label: "Until, for more than one day", type: "date", attrs: { min: today }, on: function () { at.setSlab(at, slab()); }, check: function (value) {
        const first = from.control.value;
        return value && first && value < first ? "The last day comes before the first one." : value && first && at.core.time.addDays(first, 90) < value ? "Pick 90 days or fewer." : null;
      } });
      const form = keepForm(at, ui.form([
        people.length ? ui.box({ name: "who", label: "Who is off?", type: "choice", value: at.hand.resourceId || "", choices: [{ id: "", name: "Everyone. The shop is closed" }].concat(people.map(function (one) { return { id: one.id, name: one.name }; })), on: function () { at.setSlab(at, slab()); } }) : null, from, to
      ].filter(Boolean)));

      const who = function () { const id = (at.keep.typed || {}).who || (!has(at.keep.typed, "who") && at.hand.resourceId) || ""; return people.find(function (one) { return one.id === id; }) || null; };
      function slab() {
        const typed = at.keep.typed || {};
        const first = typed.from || at.hand.date;
        if (!first) return { say: "Take a day off", open: function () { form().read(); } };
        const last = typed.to && typed.to > first ? typed.to : null;
        const person = who();
        const day = function (date) { return dayName(at, date).replace(/^[^,]*, /, ""); };
        return { say: (person ? person.name + " is off " : "Close ") + day(first) + (last ? " to " + day(last) : ""), doing: "Looking who is booked", do: save };
      }

      async function save() {
        const typed = form().read();
        if (!typed) return null;
        const person = who();
        const dates = datesFrom(at, typed.from, typed.to || typed.from);
        const path = person ? "resources." + person.id + ".off" : "closed";
        const now = person ? list(person.off) : list(config.closed);
        const added = dates.filter(function (date) { return !now.includes(date); });
        if (!added.length) { from.fail(dates.length === 1 ? "That day is off already." : "Those days are off already."); return null; }
        const put = async function () {
          const got = await saveSet(at, config, { [path]: now.concat(added).sort() }, (person ? person.name + " is off " : "The shop is closed ") + (added.length === 1 ? dayName(at, added[0]) : at.plural(added.length, "day")) + ".");
          if (got.ok) at.keep.typed = {};
          return got;
        };
        const coming = await comingBetween(at, dates[0], dates[dates.length - 1], person ? person.id : null);
        if (!coming.ok) return coming;
        const booked = coming.bookings.filter(function (one) { return one.start > at.now(); });
        if (!booked.length) return put();
        decide(at, {
          head: at.plural(booked.length, "person is", "people are") + " booked then", say: dates.length > 1 ? "Moving or cancelling goes one day at a time." : null, bookings: booked,
          actions: [{ say: "Keep them, just stop new ones", do: put }, { say: "Move or cancel them", go: ["close-day", added[0], { hand: { resourceId: person ? person.id : null } }] }]
        });
        return null;
      }

      const off = offDays(at, config);
      const blocks = data.blocks.filter(function (one) { return one.end > at.now(); }).sort(function (a, b) { return a.start - b.start; });
      return {
        title: "Days off",
        body: [
          ui.el("h1", { tabindex: "-1" }, "Days off"), ui.slabSpot(),
          off.length ? ui.rows(off.map(function (one) {
            return { key: "off-" + one.date + "-" + (one.id || "all"), name: dayName(at, one.date), note: one.id ? one.name + " is off" : "Closed for everyone", word: { key: "back-" + one.date + "-" + (one.id || "all"), say: "Take off", label: "Take off " + dayName(at, one.date) + ", " + one.name, doing: "Saving", do: function () {
              const path = one.id ? "resources." + one.id + ".off" : "closed";
              return saveSet(at, config, { [path]: list(readPath(config, path)).filter(function (date) { return date !== one.date; }) }, dayName(at, one.date) + (one.id ? ": " + one.name + " works again." : " is open again."));
            } } };
          })) : ui.p("No days off ahead."),
          ui.head("Add days off"), form.node,
          blocks.length ? [ui.head("A few hours only"), ui.rows(blocks.map(function (one) { return blockRow(at, one, true); }))] : null
        ],
        slab: slab()
      };
    }
  };

  function blockRow(at, one, named) {
    const day = at.label(one.start, "day");
    const next = at.core.time.parts(one.start).date !== at.core.time.parts(one.end).date;
    return {
      key: one.id, name: day, note: [(named ? one.resourceName + ", " : "") + at.label(one.start, "time") + " to " + (next ? at.label(one.end, "day") + ", " : "") + at.label(one.end, "time"), one.note],
      word: { key: "free-" + one.id, say: "Take off", label: "Take off " + day, doing: "Saving", do: async function () {
        const got = await at.ask("block.remove", { id: one.id });
        if (got.ok) at.said(day + " is open for bookings again.");
        return got;
      } }
    };
  }

  /* ---------- people ---------- */

  const ROLES = { owner: "Owner", staff: "Works here", station: "A screen" };

  const staff = {
    place: "main", under: "shop", title: "People", getting: "the people", who: "owner", load: async function (at) {
      const got = await Promise.all([at.ask("staff", {}), catalog(at)]);
      return got[0].ok ? Object.assign({}, got[0], { config: got[1].ok ? got[1].config : null }) : got[0];
    },
    draw: function (at, data) {
      const ui = at.ui;
      if (at.keep.open === undefined) at.keep.open = at.hand.open || at.id || null;
      const people = data.rows.filter(function (one) { return one.role !== "station"; });
      const screens = data.rows.filter(function (one) { return one.role === "station" && one.active; });
      const open = at.keep.open === "new" ? { id: null, name: "", email: "", role: "staff", resourceId: "", active: true } : people.find(function (one) { return one.id === at.keep.open; }) || null;
      const editor = open ? personEditor(at, open, data) : null;
      const row = function (one) {
        const isOpen = open === one;
        return {
          key: one.id, name: one.name, right: one.active ? ROLES[one.role] : "Off", soft: !one.active && !isOpen, expanded: isOpen,
          note: [one.email, one.active ? (one.resourceName && one.resourceName !== one.name ? one.resourceName + ". " : "") + (one.you ? "This is you" : one.seenAt ? "Last here " + whenWords(at, one.seenAt) : "Has not signed in yet") : null],
          open: function () { at.keep.open = isOpen ? null : one.id; at.keep.typed = {}; at.redraw(); }, under: isOpen ? ui.el("div.k-fold", editor.body) : null
        };
      };
      return {
        title: "People",
        body: [
          ui.el("h1", { tabindex: "-1" }, "People"), ui.slabSpot(), ui.rows(people.map(row)),
          open && !open.id ? [ui.head("Someone new"), ui.el("div.k-under", editor.body)] : null,
          data.config ? ownWeeks(at, data.config, "Their hours") : null,
          screens.length ? [ui.head("Counter and kitchen screens"), ui.rows(screens.map(function (one) {
            return { key: one.id, name: one.name, note: one.signedIn ? "Open now" : one.seenAt ? "Last used " + whenWords(at, one.seenAt) : null, word: { key: "off-" + one.id, say: "Switch off", label: "Switch off " + one.name, doing: "Switching off", do: async function () {
              const got = await at.ask("staff.save", { id: one.id, active: false });
              if (got.ok) at.said(one.name + " is switched off.");
              return got;
            } } };
          }))] : null
        ],
        slab: editor ? editor.slab() : { say: "Add someone", open: function () { at.keep.open = "new"; at.keep.typed = {}; at.redraw(); const box = root.document.querySelector("[data-name='name']"); if (box) box.focus(); } }
      };
    }
  };

  function personEditor(at, one, data) {
    const ui = at.ui;
    const live = function () { at.setSlab(at, slab()); };
    const first = function () { return at.first((at.keep.typed || {}).name || one.name) || "them"; };
    const linked = data.resources.length > 0;
    const boxes = [
      ui.box({ name: "name", label: "Name", value: one.name, need: "Type a name.", max: 80, on: live }),
      ui.box({ name: "email", label: "Email", type: "email", value: one.email || "", need: "Type an email. It's how they sign in.", help: one.id ? null : "They sign in with a code we send here. Nobody has a password.", on: live }),
      ui.box({ name: "role", label: "What can they do?", type: "choice", value: one.role, choices: [{ id: "owner", name: "Owner", note: "Everything, with the money, the prices and the people" }, { id: "staff", name: "Works here", note: "Their own day, clients and checkout. No Money, no refunds, no prices" }], on: live }),
      linked ? ui.box({ name: "resourceId", label: "Whose calendar is theirs?", type: "choice", value: one.resourceId || "", choices: [{ id: "", name: "None" }].concat(data.resources.map(function (spot) { return { id: spot.id, name: spot.name }; })), on: live }) : null
    ].filter(Boolean);
    const form = keepForm(at, ui.form(boxes));

    function changed() {
      const typed = at.keep.typed || {};
      return !one.id || ["name", "email", "role", "resourceId"].some(function (name) { return has(typed, name) && typed[name] !== (one[name] || ""); });
    }

    async function save() {
      const typed = form().read();
      if (!typed) return null;
      const args = { name: typed.name, email: typed.email, role: typed.role };
      if (linked) args.resourceId = typed.resourceId || null;
      if (one.id) args.id = one.id;
      const got = await at.ask("staff.save", args);
      if (!got.ok) { form().fail(got.error); return null; }
      at.keep.open = null;
      at.keep.typed = {};
      at.said(one.id ? typed.name + " is saved." : at.first(typed.name) + " can sign in with " + typed.email + " now.");
      return got;
    }

    function slab() {
      return changed() ? { say: one.id ? "Save " + first() : one.name || (at.keep.typed || {}).name ? "Add " + first() : "Add this person", doing: "Saving", do: save } : null;
    }

    const flip = !one.id || one.you ? null : one.active ? { say: "Switch " + at.first(one.name) + " off", open: function () {
      const who = at.first(one.name);
      at.sheet({ head: "Switch " + who + " off?", say: "Switching " + who + " off signs " + who + " out now. Bookings and past visits stay.", close: "Go back", rows: [{ say: "Switch " + who + " off", doing: "Switching off", do: function () { return turn(false); } }] });
    } } : { say: "Let " + at.first(one.name) + " in again", doing: "Saving", do: function () { return turn(true); } };

    async function turn(on) {
      const got = await at.ask("staff.save", { id: one.id, active: on });
      if (!got.ok) return got;
      at.keep.open = null;
      at.said(at.first(one.name) + (on ? " can sign in again." : " is signed out and can't sign in."));
      return got;
    }

    return { slab: slab, body: [form.node, ui.buttons([flip, one.id ? null : { say: "Never mind", open: function () { at.keep.open = null; at.keep.typed = {}; at.redraw(); } }])] };
  }

  /* ---------- the rules ---------- */

  const TYPES = [
    { id: "none", name: "Nothing. They pay at the visit" }, { id: "card", name: "A card on file", note: "Nothing is charged when they book" }, { id: "deposit", name: "A deposit", note: "The rest is paid at the visit" },
    { id: "prepay", name: "All of it" }, { id: "hold", name: "An amount held on the card", note: "It is let go after the visit" }
  ];

  function feeKind(fee) {
    return !fee ? "none" : typeof fee === "string" ? fee : given(fee.percent) ? "percent" : given(fee.perGuestCents) ? "perGuest" : "cents";
  }

  /* The rule that counts for a service: its own, or its few words laid over the shop's. */
  function policyFor(config, service) {
    if (!service || !service.policy) return config.policy;
    return service.policy.type ? service.policy : Object.assign({}, config.policy, given(service.policy.depositPercent) ? { depositCents: null } : given(service.policy.depositCents) ? { depositPercent: null } : {}, service.policy);
  }

  /* The exact words the customer reads, from the same engine that writes them on the site. */
  function sentencesFor(at, config, service) {
    try {
      const engine = root.CoreEngine;
      const draft = copy(config);
      // Only the price and the rule count here. What a customer still has to choose must not stop the words.
      Object.assign(draft.services.find(function (one) { return one.id === service.id; }), { variants: [], groups: [], questions: [], forms: [], vehicle: false, address: false, only: null });
      const ready = engine.normalize(draft);
      const table = service.mode === "table";
      const quote = engine.quote(Object.assign({}, ready, { counter: true }), Object.assign({ kind: "booking", lines: [{ id: service.id }] }, table ? { partySize: Math.max(2, service.partyMin || 2) } : {}), { nowMs: at.now() });
      const said = quote && quote.policy && quote.policy.sentences;
      return said ? [said.now, said.later, said.cancel].filter(Boolean) : null;
    } catch (err) {
      return null;      // a number is missing or half typed
    }
  }

  const rules = {
    place: "main", under: "shop", title: "Rules", getting: "the rules", who: "owner", load: catalog,
    draw: function (at, data) {
      const ui = at.ui;
      const config = data.config;
      const services = list(config.services).filter(function (one) { return !one.hidden; });
      const own = at.id ? services.find(function (one) { return one.id === at.id; }) : null;
      const title = own ? own.name : "Rules";
      const top = [ui.el("h1", { tabindex: "-1" }, title), at.core.sample.includes("policy") ? ui.p("Preview: sample terms until the shop sets its own.") : null];
      if (!services.length) return { title: title, body: [top, ui.p("Nothing can be booked here, so there are no rules for bookings.")] };
      const others = services.filter(function (one) { return one.policy; });
      const plain = services.filter(function (one) { return !one.policy && given(one.priceCents); });
      // The words are shown for one service: the first one this rule is really about.
      const shown = own || plain[0] || services.find(function (one) { return !one.policy; });
      const policy = copy(policyFor(config, own));
      const base = own ? "services." + own.id + ".policy" : "policy";
      const isTable = own && own.mode === "table";
      const typed = at.keep.typed = at.keep.typed || {};
      const now = function (name, was) { return has(typed, name) ? typed[name] : was; };
      const type = now("type", policy.type);

      const words = ui.el("div.k-rule", { "data-words": "true" });
      const fill = function () {
        const lines = shown ? sentencesFor(at, laid(false), config.services && laid(false).services.find(function (one) { return one.id === shown.id; })) : null;
        const said = !lines ? ["Fill in the numbers to see the words."] : lines.length ? lines : ["Nothing about money. They pay at the visit."];
        // The one on the screen can be of an earlier drawing.
        new Set([words].concat(Array.from(root.document.querySelectorAll("[data-words]")))).forEach(function (spot) { ui.put(ui.clear(spot), said.map(function (text) { return ui.p(text); })); });
      };
      const live = function () { fill(); at.setSlab(at, slab()); };
      const number = function (name, value, label, check) { return ui.box({ name: name, label: label, type: "number", quiet: true, value: given(value) ? value : "", need: "Type a number.", on: live, check: check || function (count) { return !Number.isInteger(count) || count < 0 ? "Type a whole number." : null; } }); };
      const percent = function (count) { return !Number.isInteger(count) || count < 1 || count > 100 ? "Type a number from 1 to 100." : null; };
      const cents = function (name, value, label) { return ui.box({ name: name, label: label, type: "money", quiet: true, value: given(value) ? value : "", need: "Type an amount.", on: live, check: function (amount) { return amount < 50 ? "Type 50 cents or more, the least a card can take." : null; } }); };
      const boxes = [];
      const line = function () {
        const parts = Array.from(arguments).filter(Boolean);
        parts.forEach(function (part) { if (part.read) boxes.push(part); });
        return ui.el("div.k-say", parts.map(function (part) { return part.read ? part : " " + part + " "; }));
      };

      const kind = ui.box({ name: "type", label: "What do people pay when they book?", type: "choice", value: policy.type, choices: TYPES.filter(function (one) { return one.id !== "none" || !own || own.policy.type; }), on: function () { at.redraw(); at.setSlab(at, slab()); } });
      boxes.push(kind);
      const inPercent = !given(policy.depositCents);
      const perGuest = given(policy.holdPerGuestCents) || (isTable && !given(policy.holdCents));
      const unit = now("unit", inPercent ? "percent" : "cents");
      const body = [];
      if (type === "deposit") {
        const how = ui.box({ name: "unit", label: "How is the deposit counted?", type: "choice", value: inPercent ? "percent" : "cents", choices: [{ id: "percent", name: "A part of the price" }, { id: "cents", name: "Always the same amount" }], on: function () { at.redraw(); } });
        boxes.push(how);
        body.push(how, unit === "percent" ? line("To book, people pay", number("depositPercent", policy.depositPercent || 50, "Percent of the price", percent), "percent now.") : line("To book, people pay", cents("depositCents", policy.depositCents || 2000, "The deposit"), "now."));
      }
      if (type === "hold") body.push(perGuest ? line("When they book,", cents("holdPerGuestCents", policy.holdPerGuestCents || 2000, "Held for each guest"), "for each guest is held on the card.") : line("When they book,", cents("holdCents", policy.holdCents || 5000, "Held on the card"), "is held on the card."));
      if (type !== "none") {
        body.push(line("They can cancel free until", number("cancelHours", policy.cancelHours, "Hours before the visit"), "hours before, and always for the first", number("graceMinutes", policy.graceMinutes, "Minutes after booking"), "minutes after booking."),
          feeBoxes("late", "After that we keep", policy.lateFee), feeBoxes("missed", "If they don't come we keep", policy.noShow));
      }

      function feeBoxes(name, label, fee) {
        const was = feeKind(fee);
        const possible = [["none", "Nothing"], type === "deposit" ? ["deposit", "The deposit"] : null, type === "hold" ? ["hold", "What is held"] : null, ["percent", "A part of the price"], ["cents", "Always the same amount"], was === "perGuest" || isTable ? ["perGuest", "An amount for each guest"] : null].filter(Boolean);
        const fits = possible.some(function (one) { return one[0] === was; }) ? was : type === "deposit" ? "deposit" : type === "hold" ? "hold" : "none";
        const chosen = possible.some(function (one) { return one[0] === typed[name]; }) ? typed[name] : fits;
        if (typed[name] !== undefined && typed[name] !== chosen) delete typed[name];
        const pick = ui.box({ name: name, label: label, type: "choice", value: fits, choices: possible.map(function (one) { return { id: one[0], name: one[1] }; }), on: function () { at.redraw(); } });
        boxes.push(pick);
        const object = fee && typeof fee === "object" ? fee : {};
        return [pick, chosen === "percent" ? line("That is", number(name + "Percent", object.percent || 50, "Percent of the price", percent), "percent of the price.") : null,
          chosen === "cents" ? line("That is", cents(name + "Cents", object.cents || 2500, "The fee"), "each time.") : null, chosen === "perGuest" ? line("That is", cents(name + "Guest", object.perGuestCents || 1000, "The fee for each guest"), "for each guest.") : null];
      }

      const form = keepForm(at, ui.el("div.k-form", kind, body));
      const readAll = function (strict) {
        const out = {};
        let ok = true;
        boxes.forEach(function (box) {
          const live_ = form().contains(box) ? box : Array.from(form().querySelectorAll(".k-box")).find(function (one) { return one.boxName === box.boxName; }) || box;
          if (!ok) return;
          if (strict) { const value = live_.read(); if (value === undefined) ok = false; else out[box.boxName] = value; return; }
          const raw = live_.control.matches("fieldset, .k-picks") ? (live_.control.querySelector("input:checked") || {}).value : live_.control.value;
          out[box.boxName] = raw;
        });
        return ok ? out : null;
      };

      /* The rule the boxes add up to. */
      function made(value, isTyped) {
        if (value.type === "none") return { type: "none" };
        const amount = function (name) { return isTyped ? at.cents(value[name] || "") : value[name]; };
        const count = function (name) { return isTyped ? (value[name] === "" ? null : Number(value[name])) : value[name]; };
        const fee = function (name) {
          const chosen = value[name];
          return chosen === "none" ? null : chosen === "percent" ? { percent: count(name + "Percent") } : chosen === "cents" ? { cents: amount(name + "Cents") } : chosen === "perGuest" ? { perGuestCents: amount(name + "Guest") } : chosen;
        };
        const out = { type: value.type, cancelHours: count("cancelHours"), graceMinutes: count("graceMinutes"), lateFee: fee("late"), noShow: fee("missed") };
        if (value.type === "deposit") { out.depositPercent = value.unit === "percent" ? count("depositPercent") : null; out.depositCents = value.unit === "percent" ? null : amount("depositCents"); }
        if (value.type === "hold") { out.holdPerGuestCents = perGuest ? amount("holdPerGuestCents") : null; out.holdCents = perGuest ? null : amount("holdCents"); }
        return out;
      }

      function laid() {
        const draft = copy(config);
        const rule = Object.assign(policy.type === "none" ? {} : copy(policy), { depositPercent: null, depositCents: null, holdCents: null, holdPerGuestCents: null }, made(readAll(false), true));
        if (rule.type === "none") Object.keys(rule).forEach(function (name) { if (name !== "type") delete rule[name]; });
        if (own) draft.services.find(function (one) { return one.id === own.id; }).policy = rule; else draft.policy = rule;
        return draft;
      }

      function changesOf(rule) {
        if (rule.type !== policy.type) return { [base]: rule.type === "none" ? rule : Object.assign(policy.type === "none" ? {} : pickKept(policy), rule) };
        const set = {};
        Object.keys(rule).forEach(function (name) { if (!same(rule[name], policy[name])) set[base + "." + name] = rule[name]; });
        return set;
      }

      function slab() {
        const rule = made(readAll(false), true);
        if (!Object.keys(changesOf(rule)).length) return null;
        return { say: own ? "Put this rule on the site" : "Put these rules on the site", doing: "Saving", do: async function () {
          const value = readAll(true);
          if (!value) return null;
          const got = await saveSet(at, config, changesOf(made(value, false)), "The new rules are on the site.");
          if (got.ok) at.keep.typed = {};
          return got;
        } };
      }

      const booking = config.booking || {};
      fill();
      return {
        title: title,
        body: [
          top, own ? ui.p("This service has a rule of its own.") : null, ui.slabSpot(), form.node,
          shown ? [ui.head("What the customer reads"), words, ui.soft("For " + lower(shown.name) + ". The words change as you type.")] : null,
          ui.p("Bookings already made keep the rules they agreed to."),
          policy.under ? ui.soft("Visits up to " + at.money(policy.under.cents) + " have softer terms. They stay as they are.") : null,
          !own && others.length ? [ui.head("With a rule of their own"), ui.rows(others.map(function (one) { return { key: "rule-" + one.id, name: one.name, note: ruleWords(at, policyFor(config, one)), go: ["rules", one.id] }; }))] : null,
          own ? null : [ui.head("When people can book"), bookingRules(at, config, booking)]
        ],
        slab: slab()
      };
    }
  };

  /* What stays when the kind of rule changes: the hours, not the amounts of the old kind. */
  function pickKept(policy) {
    const out = {};
    ["holdLeadHours", "releaseOn", "balanceHours", "withCredit"].forEach(function (name) { if (given(policy[name])) out[name] = policy[name]; });
    return out;
  }

  /* The notice, the longest time ahead and the number of moves. They save by themselves, each on its own button. */
  function bookingRules(at, config, booking) {
    const ui = at.ui;
    const whole = function (least, most) { return function (count) { return !Number.isInteger(count) || count < least || count > most ? "Type a number from " + least + " to " + most + "." : null; }; };
    const spec = [["leadMinutes", "At least this many minutes ahead", 0, 43200], ["horizonDays", "At most this many days ahead", 1, 365], ["moves", "How many times they can move it themselves", 0, 20]];
    const form = keepForm(at, ui.form(spec.map(function (one) { return ui.box({ name: one[0], label: one[1], type: "number", value: booking[one[0]], need: "Type a number.", check: whole(one[2], one[3]) }); })), "booking");
    return [form.node, ui.buttons([{ key: "booking-save", say: "Save when people can book", doing: "Saving", do: async function () {
      const got = form().read();
      if (!got) return null;
      const set = {};
      spec.forEach(function (one) { if (got[one[0]] !== booking[one[0]]) set["booking." + one[0]] = got[one[0]]; });
      if (!Object.keys(set).length) { at.said("Nothing changed."); return null; }
      const answer = await saveSet(at, config, set, "Saved. It counts for new bookings.");
      if (!answer.ok) { form().fail(Object.assign({}, answer.error, { field: String(answer.error.field || "").replace("booking.", "") })); return null; }
      spec.forEach(function (one) { delete at.keep.typed[one[0]]; });
      return answer;
    } }])];
  }

  /* ---------- discount codes and deals ---------- */

  function isOn(at, one) {
    return !one.until || one.until >= at.today();
  }

  function offWords(at, one) {
    return one.bundle ? "Any " + one.bundle.count + " for " + at.money(one.bundle.cents) : given(one.percent) ? one.percent + "% off" : at.money(one.cents || 0) + " off";
  }

  const ON = { any: "everything", booking: "bookings", order: "orders", code: "prepaid codes", items: "what you sell", services: "bookings" };

  function daysWords(days) {
    return !list(days).length || days.length === 7 ? "Every day" : WEEK.filter(function (dow) { return days.includes(dow); }).map(function (dow) { return DAYS[dow]; }).join(", ");
  }

  const discounts = {
    place: "main", under: "shop", title: "Discount codes", getting: "the codes", who: "owner", load: catalog,
    draw: function (at, data) {
      const ui = at.ui;
      const config = data.config;
      const codes = list(config.codes);
      const deals = list(config.deals);
      const found = at.keep.open === "new-code" ? { kind: "codes", one: null } : at.keep.open === "new-deal" ? { kind: "deals", one: null } :
        codes.filter(function (one) { return "codes." + one.code === at.keep.open; }).map(function (one) { return { kind: "codes", one: one }; }).concat(deals.filter(function (one) { return "deals." + one.id === at.keep.open; }).map(function (one) { return { kind: "deals", one: one }; }))[0] || null;
      const editor = found ? discountEditor(at, found, config) : null;
      const row = function (key, name, note, right, soft) {
        const isOpen = at.keep.open === key;
        return { key: key, name: name, note: note, right: right, soft: soft && !isOpen, expanded: isOpen, open: function () { at.keep.open = isOpen ? null : key; at.keep.typed = {}; at.redraw(); }, under: isOpen ? ui.el("div.k-fold", editor.body) : null };
      };
      const add = function (key, say, label) { return { word: { key: key, say: say, label: label, open: function () { at.keep.open = key; at.keep.typed = {}; at.redraw(); } } }; };
      return {
        title: "Discount codes",
        body: [
          ui.el("h1", { tabindex: "-1" }, "Discount codes"), ui.slabSpot(),
          codes.length ? ui.rows(codes.map(function (one) {
            const limits = [one.minCents ? "from " + at.money(one.minCents) : null, one.once ? "once for each person" : null, one.until ? "until " + (one.until.slice(0, 4) === at.today().slice(0, 4) ? dayName(at, one.until) : at.core.time.label(at.core.time.toMs(one.until, NOON), "date")) : null].filter(Boolean);
            return row("codes." + one.code, one.code, [offWords(at, one) + " " + ON[one.on || "any"] + (limits.length ? ", " + limits.join(", ") : "")], isOn(at, one) ? "On" : "Ended", !isOn(at, one));
          })) : ui.p("No codes. A code is a word people type when they book or order."),
          at.keep.open === "new-code" ? ui.el("div.k-under", ui.head("A new code"), editor.body) : ui.buttons([{ key: "new-code", say: "Add a code", open: add("new-code").word.open }]),
          ui.head("Deals", at.keep.open === "new-deal" ? {} : add("new-deal", "Add", "Add a deal")),
          deals.length ? ui.rows(deals.map(function (one) {
            return row("deals." + one.id, one.name, [offWords(at, one) + (one.bundle ? "" : " " + ON[one.on || "any"]), daysWords(one.days) + (one.from ? ", " + clock(at, minutesOf(one.from)) + " to " + clock(at, minutesOf(one.to)) : "")], "On", false);
          })) : ui.p("No deals. A deal comes off by itself, like a lower price on slow mornings."),
          at.keep.open === "new-deal" ? ui.el("div.k-under", ui.head("A new deal"), editor.body) : null
        ],
        slab: editor ? editor.slab() : null
      };
    }
  };

  function discountEditor(at, found, config) {
    const ui = at.ui;
    const one = found.one;
    const isCode = found.kind === "codes";
    const typed = at.keep.typed = at.keep.typed || {};
    const was = one || (isCode ? { percent: 10, on: "any", minCents: 0, until: null, once: false } : { percent: 10, on: list(config.items).length ? "items" : "services", days: null, from: null, to: null });
    const base = one ? found.kind + "." + (isCode ? one.code : one.id) : null;
    const unit = has(typed, "unit") ? typed.unit : given(was.cents) ? "cents" : "percent";
    const live = function () { at.setSlab(at, slab()); };
    const boxes = [];
    if (isCode && !one) boxes.push(ui.box({ name: "code", label: "The word they type", type: "code", need: "Type a word.", max: 40, on: live, check: function (value) { return !/^[A-Za-z0-9-]{2,40}$/.test(value) ? "Letters and numbers, without spaces." : config.codes.some(function (other) { return other.code.toUpperCase() === value.toUpperCase(); }) ? "There is a code like that already." : null; } }));
    if (!isCode) boxes.push(ui.box({ name: "name", label: "What the customer sees", value: was.name || "", need: "Give it a name.", max: 60, on: live }));
    if (was.bundle) {
      boxes.push(ui.box({ name: "bundleCount", label: "How many together", type: "number", value: was.bundle.count, need: "Type a number.", on: live, check: function (count) { return !Number.isInteger(count) || count < 2 ? "Type 2 or more." : null; } }),
        ui.box({ name: "bundleCents", label: "For how much", type: "money", value: was.bundle.cents, need: "Type an amount.", on: live }));
    } else {
      boxes.push(ui.box({ name: "unit", label: "What comes off?", type: "choice", value: given(was.cents) ? "cents" : "percent", choices: [{ id: "percent", name: "A part of the price" }, { id: "cents", name: "An amount" }], on: function () { at.redraw(); } }),
        unit === "percent" ? ui.box({ name: "percent", label: "Percent off", type: "number", value: was.percent || 10, need: "Type a number.", on: live, check: function (count) { return !Number.isInteger(count) || count < 1 || count > 100 ? "Type a number from 1 to 100." : null; } })
          : ui.box({ name: "cents", label: "How much comes off", type: "money", value: was.cents || "", need: "Type an amount.", on: live, check: function (cents) { return cents < 1 ? "Type an amount." : null; } }));
      const choices = (isCode ? ["any"] : ["any"]).concat(list(config.services).length ? [isCode ? "booking" : "services"] : [], list(config.items).length ? [isCode ? "order" : "items"] : []);
      if (!choices.includes(was.on || "any")) choices.push(was.on);
      if (choices.length > 2 || (was.on && was.on !== "any")) boxes.push(ui.box({ name: "on", label: "Off what?", type: "choice", value: was.on || "any", choices: choices.map(function (id) { return { id: id, name: upper(ON[id]) }; }), on: live }));
    }
    if (isCode) {
      boxes.push(ui.box({ name: "minCents", label: "Only from this much up", type: "money", value: was.minCents || "", help: "Leave it empty for any amount.", on: live }),
        ui.box({ name: "until", label: "The last day it works", type: "date", value: was.until || "", help: "Leave it empty and it keeps working.", on: live }),
        ui.box({ name: "once", label: "Once for each person", type: "check", value: !!was.once, on: live }));
    } else {
      const days = WEEK.map(function (dow) { return ui.box({ name: "on-" + dow, label: DAYS[dow], type: "check", value: !list(was.days).length || was.days.includes(dow), on: live }); });
      boxes.push.apply(boxes, days);
      boxes.push(ui.box({ name: "from", label: "From", type: "time", value: was.from || "", on: live }), ui.box({ name: "to", label: "To", type: "time", value: was.to || "", on: live, check: function (value) {
        const start = (boxes.find(function (box) { return box.boxName === "from"; }) || {}).control.value;
        return Boolean(start) !== Boolean(value) ? "Fill in both times, or neither." : null;
      } }));
    }
    const made = ui.form(boxes);
    [["k-daypicks", /^on-\d$/, "On which days?"], ["k-stretch", /^(from|to)$/, "At what time? Leave both empty for the whole day."]].forEach(function (group) {
      const inside = isCode ? [] : boxes.filter(function (box) { return group[1].test(box.boxName); });
      if (!inside.length) return;
      const spot = ui.el("div." + group[0]);
      made.insertBefore(ui.el("p.is-strong", group[2]), inside[0]);
      made.insertBefore(spot, inside[0]);
      ui.put(spot, inside);
    });
    const form = keepForm(at, made, "discount");

    /* The entry the boxes add up to, in the core's own shape. */
    function entry(value) {
      const out = {};
      if (was.bundle) { out.name = value.name; out.bundle = Object.assign({}, was.bundle, { count: value.bundleCount, cents: value.bundleCents }); }
      else { out.percent = value.unit === "percent" ? value.percent : null; out.cents = value.unit === "percent" ? null : value.cents; if (given(value.on) || was.on) out.on = value.on || was.on; }
      if (isCode) { out.minCents = value.minCents === "" ? 0 : value.minCents; out.until = value.until || null; out.once = value.once; }
      else {
        const chosen = WEEK.filter(function (dow) { return value["on-" + dow]; }).sort();
        out.name = value.name;
        out.days = chosen.length === 7 ? null : chosen;
        out.from = value.from || null;
        out.to = value.to || null;
      }
      return out;
    }

    async function save() {
      const value = form().read();
      if (!value) return null;
      const next = entry(value);
      if (next.days && !next.days.length) { at.said("Pick at least one day.", { alert: true }); return null; }
      let got;
      if (one) {
        const set = {};
        Object.keys(next).forEach(function (name) { if (!same(next[name], given(was[name]) ? was[name] : null) && !(name === "minCents" && !next[name] && !was[name])) set[base + "." + name] = next[name]; });
        if (!Object.keys(set).length) { at.said("Nothing changed."); return null; }
        got = await saveSet(at, config, set, (isCode ? one.code : next.name) + " is saved.");
      } else {
        Object.keys(next).forEach(function (name) { if (!given(next[name])) delete next[name]; });
        const id = isCode ? value.code.toUpperCase() : freeId(config.deals, value.name);
        next[isCode ? "code" : "id"] = id;
        got = await at.ask("catalog.save", { add: { [found.kind]: [next] } });
        if (got.ok) at.said(isCode ? id + " works now." : value.name + " is on.", { word: "Undo", ms: UNDO, do: function () { return at.ask("catalog.save", { remove: { [found.kind]: [id] } }); } });
      }
      if (!got.ok) { form().fail(Object.assign({}, got.error, { field: String(got.error.field || "").split(".").pop() })); return null; }
      at.keep.open = null;
      at.keep.typed = {};
      return got;
    }

    async function away() {
      const id = isCode ? one.code : one.id;
      const got = await at.ask("catalog.save", { remove: { [found.kind]: [id] } });
      if (!got.ok) return got;
      at.keep.open = null;
      const back = copy(one);
      Object.keys(back).forEach(function (name) { if (!given(back[name])) delete back[name]; });
      at.said((isCode ? id + " doesn't work anymore." : one.name + " is off."), { word: "Undo", ms: UNDO, do: function () { return at.ask("catalog.save", { add: { [found.kind]: [back] } }); } });
      return got;
    }

    function slab() {
      if (one && !Object.keys(typed).length) return null;
      const name = isCode ? (one ? one.code : (at.keep.typed.code || "").toUpperCase()) : at.keep.typed.name || (one && one.name);
      return { say: one ? "Save " + name : name ? "Add " + name : isCode ? "Add the code" : "Add the deal", doing: "Saving", do: save };
    }

    return { slab: slab, body: [form.node, ui.buttons([one ? { key: "away", say: isCode ? "Take this code away" : "Take this deal away", doing: "Saving", do: away } : { key: "never", say: "Never mind", open: function () { at.keep.open = null; at.keep.typed = {}; at.redraw(); } }])] };
  }

  function freeId(entries, name) {
    const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "deal";
    let id = base;
    for (let i = 2; list(entries).some(function (one) { return one.id === id; }); i += 1) id = base + "-" + i;
    return id;
  }

  /* ---------- photos on the site ---------- */

  const photos = {
    place: "main", under: "shop", title: "Photos on the site", getting: "the photos", who: "owner",
    load: async function (at) { const got = await at.core.gallery(); return got && got.ok === false ? got : { ok: true, photos: list(got.photos || got) }; },
    draw: function (at, data) {
      const ui = at.ui;
      const kinds = { before: "Before", after: "After", reference: "How it should look" };
      return {
        title: "Photos on the site",
        body: [
          ui.el("h1", { tabindex: "-1" }, "Photos on the site"),
          data.photos.length ? ui.el("ul.k-gallery", data.photos.map(function (one) {
            const words = [kinds[one.kind] || null, one.caption].filter(Boolean).join(". ") || "Photo";
            const figure = ui.el("figure", ui.el("img", { alt: words, loading: "lazy", src: one.url, onerror: function (event) { event.target.remove(); } }), ui.el("figcaption", words));
            return ui.el("li", figure);
          })) : ui.p("No client photos on the site yet."),
          ui.p("A photo goes on the site from the client's own page, and comes off there too. The client has to say yes first."), ui.buttons([{ say: "Find a client", go: ["clients"] }])
        ]
      };
    }
  };

  /* ---------- messages ---------- */

  function messageState(row) {
    return row.sample ? "Sample, never sent" : upper(row.state);
  }

  const messages = {
    place: "main", under: "shop", title: "Messages", getting: "the messages", who: "owner",
    load: async function (at) {
      const status = await at.ask("status", {});
      let all = null;
      for (let page = 1; page <= (at.keep.pages || 1); page += 1) {
        const got = await at.ask("messages", { page: page });
        if (!got.ok) return got;
        all = all ? Object.assign(all, { rows: all.rows.concat(got.rows) }) : got;
        if (page >= got.pages) break;
      }
      return Object.assign(all, { status: status });
    },
    draw: function (at, data) {
      const ui = at.ui;
      const bad = function (row) { return !row.sample && ["held", "failed"].includes(row.status); };
      const only = !!at.keep.bad;
      const shown = data.rows.filter(function (row) { return !only || bad(row); });
      const days = [];
      shown.forEach(function (row) {
        const day = at.label(row.createdAt, "day");
        const last = days[days.length - 1];
        if (last && last.day === day) last.rows.push(row); else days.push({ day: day, rows: [row] });
      });
      return {
        title: "Messages",
        body: [
          ui.el("h1", { tabindex: "-1" }, "Messages"),
          data.status.ok ? channelWords(at, data.status).slice(1, 3).map(function (one) { return ui.p(one.text, one.bad ? "is-alert" : null); }) : null,
          data.rows.some(bad) ? ui.el("div.k-wordrow", { role: "group", "aria-label": "Which messages" }, ui.word({ key: "all", say: "All", class: "k-word--short", on: !only, open: function () { at.keep.bad = false; at.redraw(); } }), ui.word({ key: "bad", say: "Not sent", on: only, open: function () { at.keep.bad = true; at.redraw(); } })) : null,
          days.length ? days.map(function (group) {
            return [ui.head(group.day), ui.rows(group.rows.map(function (row) {
              return ui.fold({
                key: row.id, left: null, name: row.who || row.to || "No name", note: [row.subject || upper(String(row.template || "").replace(/_/g, " ")), messageState(row) + (row.sentAt ? " " + at.label(row.sentAt, "time") : "")], right: at.label(row.sentAt || row.createdAt, "time"), alert: bad(row),
                body: function () {
                  return [ui.soft((row.channel === "sms" ? "Text to " : "Email to ") + (row.to || "nobody") + "."), ui.el("div.k-letter", String(row.text || "").split(/\n{2,}/).map(function (part) { return ui.el("p", part); })),
                    ui.buttons([row.bookingId ? { key: "visit-" + row.id, say: "Open the visit", go: ["visit", row.bookingId] } : null, row.orderId ? { key: "order-" + row.id, say: "Open the order", go: ["order", row.orderId] } : null, row.clientId && !row.bookingId ? { key: "client-" + row.id, say: "Open the client", go: ["client", row.clientId] } : null])];
                }
              });
            }))];
          }) : ui.p("No messages yet. The first one goes out when somebody books."),
          data.page < data.pages && data.rows.length < data.total ? ui.buttons([{ key: "more", say: "Show older ones", open: function () { at.keep.pages = (at.keep.pages || 1) + 1; return at.again(true); } }]) : null
        ]
      };
    }
  };

  /* ---------- what is connected ---------- */

  function channelWords(at, status) {
    const channel = function (name, one) {
      const last = one.lastAt ? " Last one left " + whenWords(at, one.lastAt) + "." : "";
      const said = { demo: "a demo. Messages are written and never sent.", ok: "working." + last, off: "not connected.", waiting: "connected. Nothing has gone out yet.", trouble: "stopped." + last }[one.state];
      return { text: name + ": " + (said || lower(one.message)) + (one.state === "trouble" && one.message ? " " + one.message : "") + (one.held && one.state !== "demo" ? " " + at.plural(one.held, "message is", "messages are") + " waiting." : ""), bad: one.state === "trouble" };
    };
    const paid = status.payments.lastAt ? " Last one " + whenWords(at, status.payments.lastAt) + "." : " None yet.";
    const hook = /webhook/i.test(status.payments.message || "");
    return [
      { text: "Payments: " + { demo: "a demo. Nothing is charged.", test: "test mode. Cards are not really charged." + (status.payments.lastAt ? paid : ""), live: "live." + paid }[status.payments.mode] + (hook ? " Stripe has not reported back yet, so whoever set up the site should check its webhook." : ""), bad: hook },
      channel("Email", status.email), channel("Text messages", status.texts),
      { text: status.sweep.lastAt ? "Reminders and holds were last checked " + whenWords(at, status.sweep.lastAt) + "." + (status.sweep.late ? " That is too long ago." : "") : "Reminders and holds have never been checked.", bad: status.sweep.late }
    ];
  }

  const CONFIRM = { prices: "the prices", hours: "the hours", policy: "the rules", people: "the people", photos: "the photos", address: "the address", terms: "the rules" };

  const connected = {
    place: "main", under: "shop", title: "What's connected", getting: "what is connected", who: "owner", load: function (at) { return at.ask("status", {}); },
    draw: function (at, data) {
      const ui = at.ui;
      return {
        title: "What's connected",
        body: [
          ui.el("h1", { tabindex: "-1" }, "What's connected"), ui.el("ul.k-rows.k-plain", channelWords(at, data).map(function (one) { return ui.el("li.k-row", ui.p(one.text, one.bad ? "is-alert" : null)); })),
          data.confirm.length ? [ui.head("To confirm before the site opens"), ui.p(upper(data.confirm.map(function (name) { return CONFIRM[name] || name; }).join(", ")) + ".")] : null,
          at.shop.live ? ui.buttons([{ say: "Open Stripe", href: "https://dashboard.stripe.com/" }]) : null
        ]
      };
    }
  };

  /* ---------- who did what ---------- */

  const FIELDS = { priceCents: "price", addCents: "price", addMinutes: "minutes", minutes: "minutes", name: "name", desc: "words on the site", hours: "hours", off: "days off", depositPercent: "deposit", depositCents: "deposit", cancelHours: "hours to cancel",
    graceMinutes: "minutes to think it over", lateFee: "late fee", noShow: "no-show fee", type: "what people pay when they book", holdCents: "amount held", holdPerGuestCents: "held for each guest", leadMinutes: "minutes of notice", horizonDays: "days ahead",
    moves: "times it can be moved", percent: "percent off", cents: "amount off", minCents: "least amount", until: "last day", once: "once for each person", days: "days", from: "from", to: "to", on: "what it is off" };

  function valueWords(at, path, value) {
    const last = path.split(".").pop();
    if (!given(value) || value === "") return "nothing";
    if (typeof value === "boolean") return value ? "yes" : "no";
    if (typeof value === "number") return /cents$/i.test(last) ? at.money(value) : /percent$/i.test(last) ? value + "%" : String(value);
    if (/(^|\.)hours\.\d$|^hoursOn\./.test(path)) return hoursWords(at, value);
    if (typeof value === "object" && !Array.isArray(value)) return given(value.percent) ? value.percent + "% of the price" : given(value.cents) ? at.money(value.cents) : given(value.perGuestCents) ? at.money(value.perGuestCents) + " a guest" : null;
    if (Array.isArray(value)) return value.length && value.every(function (one) { return /^\d{4}-\d{2}-\d{2}$/.test(one); }) ? value.map(function (date) { return dayName(at, date); }).join(", ") : value.length ? null : "none";
    return String(value).length > 60 ? null : "\"" + value + "\"";
  }

  /* "Skin fade, price: $45 to $58" */
  function changeWords(at, change) {
    const parts = change.path.split(".");
    const from = valueWords(at, change.path, change.was);
    const to = valueWords(at, change.path, change.now);
    const thing = list(at.shop[parts[0]]).length ? list(at.shop[parts[0]]).find(function (one) { return one && (one.id === parts[1] || one.code === parts[1]); }) : null;
    const last = parts[parts.length - 1];
    let what;
    if (last === "hidden") return (thing ? thing.name : parts[1]) + (change.now ? ": taken off the site" : ": on the site again");
    if (/^\d$/.test(last)) what = (thing ? thing.name + ", " : "") + DAYS[Number(last)];
    else if (parts[0] === "hoursOn") what = parts[1] ? dayName(at, parts[1]) : "Different hours on one date";
    else what = [thing ? thing.name || thing.code : ["services", "options", "items", "codes", "deals", "resources", "packs", "plans"].includes(parts[0]) ? parts[1] : null, FIELDS[last] || (parts[0] === "policy" ? "rules" : last.replace(/([A-Z])/g, " $1").toLowerCase())].filter(Boolean).join(", ");
    return upper(what) + (from !== null && to !== null ? ": " + from + " to " + to : "");
  }

  /* Days off are kept as one list. What was put on it and what was taken off it is what somebody wants to read. */
  function dayChanges(at, change) {
    const before = list(change.was);
    const after = list(change.now);
    const one = list(at.shop.resources).find(function (person) { return change.path === "resources." + person.id + ".off"; });
    const say = function (date, now) { return dayName(at, date) + ": " + (one ? one.name + (now ? " is off" : " works again") : now ? "closed" : "open again"); };
    return after.filter(function (date) { return !before.includes(date); }).map(function (date) { return say(date, true); }).concat(before.filter(function (date) { return !after.includes(date); }).map(function (date) { return say(date, false); }));
  }

  const KINDS = { codes: "The code ", deals: "The deal ", services: "", options: "", items: "", packs: "", plans: "" };

  function auditNotes(at, row) {
    const detail = row.detail || {};
    const changed = list(detail.set).reduce(function (all, change) { return all.concat(/(^closed|\.off)$/.test(change.path) ? dayChanges(at, change) : [changeWords(at, change)]); }, []);
    const named = function (names, say) {
      return list(names).map(function (name) {
        const parts = name.split(".");
        const known = list(at.shop[parts[0]]).find(function (one) { return one && one.id === parts[1]; });
        return upper((KINDS[parts[0]] || "") + (known && known.name ? known.name : parts.slice(1).join("."))) + say;
      });
    };
    return changed.concat(named(detail.added, " was added"), named(detail.removed, " was taken away"));
  }

  /* One step can leave two rows: that somebody asked for it, and what it did. The second one says more. */
  function onlyOnce(rows) {
    return rows.filter(function (row) {
      if (!row.action.startsWith("admin.")) return true;
      return !rows.some(function (other) { return other !== row && !other.action.startsWith("admin.") && other.staffId === row.staffId && other.did === row.did && Math.abs(other.at - row.at) < 5000; });
    });
  }

  const audit = {
    place: "main", under: "shop", title: "Who did what", getting: "who did what", who: "owner",
    load: async function (at) {
      const people = await at.ask("staff", {});
      let all = null;
      for (let page = 1; page <= (at.keep.pages || 1); page += 1) {
        const got = await at.ask("audit", Object.assign({ page: page, from: at.core.time.addDays(at.today(), -365), to: at.today() }, at.keep.who ? { staffId: at.keep.who } : {}));
        if (!got.ok) return got;
        all = all ? Object.assign(all, { rows: all.rows.concat(got.rows) }) : got;
        if (page >= got.pages) break;
      }
      return Object.assign(all, { people: people.ok ? people.rows : [] });
    },
    draw: function (at, data) {
      const ui = at.ui;
      const days = [];
      onlyOnce(data.rows).forEach(function (row) {
        const day = at.label(row.at, "day");
        const last = days[days.length - 1];
        if (last && last.day === day) last.rows.push(row); else days.push({ day: day, rows: [row] });
      });
      return {
        title: "Who did what",
        body: [
          ui.el("h1", { tabindex: "-1" }, "Who did what"),
          data.people.length > 1 ? ui.el("div.k-wordrow", { role: "group", "aria-label": "Whose" }, [{ id: "", name: "Everyone" }].concat(data.people).map(function (one) {
            return ui.word({ key: "who-" + one.id, say: one.name, on: (at.keep.who || "") === one.id, open: function () { at.keep.who = one.id; at.keep.pages = 1; at.redraw(); at.again(true); } });
          })) : null,
          days.length ? days.map(function (group) {
            return [ui.head(group.day), ui.rows(group.rows.map(function (row) {
              return { key: row.id, name: row.who + " " + lower(row.did) + (row.about ? ": " + row.about : "") + ".", note: auditNotes(at, row), right: at.label(row.at, "time") };
            }))];
          }) : ui.p("Nothing yet."),
          data.page < data.pages && data.rows.length < data.total ? ui.buttons([{ key: "more", say: "Show older ones", open: function () { at.keep.pages = (at.keep.pages || 1) + 1; return at.again(true); } }]) : null
        ]
      };
    }
  };

  /* ---------- for somebody who works here ---------- */

  const myVisits = {
    place: "main", under: "shop", title: "My visits and tips", getting: "your visits",
    load: function (at) {
      const today = at.today();
      const dow = at.core.time.parts(at.core.time.toMs(today, NOON)).dow;
      return at.ask("money.mine", { from: at.keep.span === "month" ? today.slice(0, 8) + "01" : at.core.time.addDays(today, -((dow + 6) % 7)), to: today });
    },
    draw: function (at, data) {
      const ui = at.ui;
      const month = at.keep.span === "month";
      const days = list(data.byDay).filter(function (row) { return row.visits || row.tipsCents; }).reverse();
      return {
        title: "My visits and tips",
        body: [
          ui.el("h1", { tabindex: "-1" }, "My visits and tips"),
          ui.el("div.k-wordrow", { role: "group", "aria-label": "Which days" }, [["week", "This week"], ["month", "This month"]].map(function (one) {
            return ui.word({ key: "span-" + one[0], say: one[1], on: (at.keep.span || "week") === one[0], open: function () { at.keep.span = one[0]; at.redraw(); at.again(true); } });
          })),
          data.message && !data.resourceId ? ui.p(data.message) : ui.p((month ? "This month: " : "This week: ") + at.plural(data.visits || 0, "visit") + ", " + at.exact(data.tipsCents || 0) + " in tips.", "k-figures"),
          days.length ? ui.rows(days.map(function (row) { return { key: "day-" + row.date, name: dayName(at, row.date), note: at.plural(row.visits, "visit"), right: at.exact(row.tipsCents) + " tips" }; })) : data.resourceId ? ui.p("Nothing yet. A visit counts here once it is paid.") : null
        ]
      };
    }
  };

  const myDaysOff = {
    place: "main", under: "shop", title: "My days off", getting: "your days off",
    load: async function (at) {
      const mine = at.me.staff.resourceId;
      if (!mine) return { ok: true, none: true };
      return at.ask("calendar", { from: at.today(), to: at.core.time.addDays(at.today(), CALENDAR), resourceId: mine });
    },
    draw: function (at, data) {
      const ui = at.ui;
      const title = ui.el("h1", { tabindex: "-1" }, "My days off");
      if (data.none) return { title: "My days off", body: [title, ui.p("Your sign-in has no calendar of its own yet. The owner can pick one for you under People.")] };
      const mine = at.me.staff.resourceId;
      const today = at.today();
      const last = at.core.time.addDays(today, CALENDAR);
      const live = function () { at.setSlab(at, slab()); };
      const form = keepForm(at, ui.form([
        ui.box({ name: "date", label: "Which day?", type: "date", need: "Pick a day.", attrs: { min: today, max: last }, help: "Up to six weeks ahead.", on: live, check: function (value) { return value < today ? "That day is over." : value > last ? "Pick a day in the next six weeks." : null; } }),
        ui.box({ name: "note", label: "A note, for the shop only", max: 200 })
      ], { start: "date", end: "date" }));
      const blocks = list(data.blocks).filter(function (one) { return one.resourceId === mine && one.end > at.now(); }).sort(function (a, b) { return a.start - b.start; });
      function slab() {
        const date = (at.keep.typed || {}).date;
        return { say: date ? "Take " + dayName(at, date).replace(/^[^,]*, /, "") + " off" : "Take a day off", doing: "Looking who is booked", do: async function () {
          const typed = form().read();
          if (!typed) return null;
          const me = data.resources.find(function (one) { return one.id === mine; });
          const day = me && me.days.find(function (one) { return one.date === typed.date; });
          const open = day ? list(day.open) : [];
          if (!open.length) { form().fail({ field: "date", message: "You are off that day already." }); return null; }
          const from = Math.max(at.now(), open[0].start);
          const got = await at.ask("block.add", Object.assign({ resourceId: mine, start: from, end: open[open.length - 1].end }, typed.note ? { note: typed.note } : {}));
          if (got.ok) { at.keep.typed = {}; at.said("You are off " + dayName(at, typed.date) + "."); return got; }
          const booked = list(got.error.bookings);
          if (!booked.length) { form().fail(got.error); return null; }
          const coming = list(data.bookings).filter(function (one) { return booked.some(function (other) { return (other.id || other) === one.id; }); });
          at.sheet({ head: at.plural(booked.length, "person is", "people are") + " booked then", say: "Ask the owner to move or cancel these.", body: comingRows(at, coming.length ? coming : booked.map(function (one) { return { id: one.id, name: one.name || one.client, start: one.start, services: one.services }; }), true), close: "Go back" });
          return null;
        } };
      }
      return {
        title: "My days off",
        body: [title, ui.slabSpot(), blocks.length ? ui.rows(blocks.map(function (one) { return blockRow(at, one, false); })) : ui.p("No days off in the next six weeks."), ui.head("Take a day off"), form.node, ui.soft("Nobody can book you that day. Whoever is booked already stays booked.")],
        slab: slab()
      };
    }
  };

  /* Opened by name from elsewhere: a screen for everybody is made on This phone. */
  const station = {
    place: "main", under: "shop", title: "A counter or kitchen screen", who: "owner",
    draw: function (at) {
      return { title: "A counter or kitchen screen", body: [at.ui.el("h1", { tabindex: "-1" }, "A counter or kitchen screen"), at.ui.p("Sign in on that tablet as yourself, open Shop, then This phone, and tap Make this a counter or kitchen screen. It stays open for 16 hours without anybody signed in."), at.ui.buttons([{ say: "Make it this one", go: ["phone"] }, { say: "The screens you have", go: ["staff"] }])] };
    }
  };

  /* people.js reads a list from an older system. This is the name other files link to. */
  const listIn = {
    place: "main", under: "shop", title: "Bring in a client list", who: "owner",
    load: function (at) { at.go("people-import", null, { replace: true }); return { ok: true }; },
    draw: function (at) { return { title: "Bring in a client list", body: [at.ui.buttons([{ say: "Bring in a client list", go: ["people-import"] }])] }; }
  };

  const screens = { shop: shop, hours: hours, "days-off": daysOff, staff: staff, rules: rules, discounts: discounts, photos: photos, messages: messages, connected: connected, audit: audit, import: listIn, "my-visits": myVisits, "my-days-off": myDaysOff, station: station };

  /* The frame can ask for a drawing while the first answer is still on its way: a column opened a second time. */
  Object.keys(screens).forEach(function (name) {
    const screen = screens[name];
    const draw = screen.draw;
    if (screen.load) screen.draw = function (at, data) { return data ? draw(at, data) : { title: screen.title, body: [at.ui.soft("Getting " + (screen.getting || "it"))] }; };
  });

  CC.add({ screens: screens });

})(typeof globalThis !== "undefined" ? globalThis : this);
