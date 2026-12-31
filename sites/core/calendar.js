/* A month calendar, for any page that lets someone pick a day. It has no colors and no layout: each site styles it.
   Load it with a tag of its own, after core.js. core.parts.times uses it when it is there.

     const cal = CoreCalendar({ core, last, onPick })      cal.node goes on the page
       last     the last day that can be booked, "2027-01-30". The first is always today
       onPick   (date) => ...
       open     true: the month is always there. Otherwise a button with the chosen day opens it, and a pick closes it
       month    "2027-01": the month to begin with, for a page that draws itself again. cal.month() gives it back
       words    { open, last, full, closed, off, earlier, later }
     cal.set(days)       [{ date, open, why, pick, left }]. why: a word for a day that is not open. pick: it can be pressed all the same
     cal.choose(date)    marks it, shows its month. Does not call onPick

   Hooks: c-cal, __open (__open-day, __open-word), __box, __bar, __month, __turn, __grid, __day (is-off, is-out, is-chosen,
   is-today), __why (a word under the number), __last. */
(function () {
  "use strict";
  const WORDS = { open: "Calendar", shut: "Close", last: "You can book up to {day}.", full: "Full", closed: "Closed", off: "No times", earlier: "Earlier month", later: "Later month", pick: "Pick a day" };
  let counter = 0;

  window.CoreCalendar = function (given) {
    const core = given.core, time = window.CoreEngine.time, words = Object.assign({}, WORDS, given.words);
    const today = core.time.today(), last = given.last, id = "c-cal-" + (counter += 1);
    const noon = (date) => core.time.toMs(date, 720);
    const looks = {};
    const format = (options, date) => (looks[JSON.stringify(options)] = looks[JSON.stringify(options)] || new Intl.DateTimeFormat(core.shop.locale || "en-US", Object.assign({ timeZone: core.shop.tz }, options))).format(noon(date));
    const monthOf = (date) => date.slice(0, 7);
    const long = (date) => format({ weekday: "long", month: "long", day: "numeric" }, date);
    const dow = (date) => core.time.parts(noon(date)).dow;
    const make = (tag, name, text) => { const e = document.createElement(tag); if (name) e.className = "c-cal__" + name; if (text != null) e.textContent = text; return e; };
    const press = (name, text, task) => { const e = make("button", name, text); e.type = "button"; e.addEventListener("click", task); return e; };
    let days = new Map(), chosen = null, month = given.month || monthOf(today), isLoaded = false;

    const node = make("div"), box = make("div", "box");
    node.className = "c-cal";
    box.id = id;
    const opener = given.open ? null : press("open", null, () => show(box.hidden));
    const dayWord = make("span", "open-day", words.pick), openWord = make("span", "open-word", words.open);
    if (opener) {
      opener.setAttribute("aria-controls", id);
      opener.append(dayWord, " ", openWord);
      node.append(opener);
      box.hidden = true;
    }
    const bar = make("div", "bar"), name = make("p", "month"), grid = make("table", "grid"), body = document.createElement("tbody");
    name.id = id + "-month";
    name.setAttribute("aria-live", "polite");
    const arrow = (way) => {
      const e = press("turn", null, () => { turn(way); if (e.disabled) other(way).focus(); });
      e.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="' + (way < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7") + '"/></svg>';
      return e;
    };
    const before = arrow(-1), after = arrow(1), other = (way) => (way < 0 ? after : before);
    bar.append(before, name, after);
    grid.setAttribute("aria-labelledby", name.id);
    const head = document.createElement("tr");
    for (let i = 0; i < 7; i += 1) { // January 3, 2027 is a Sunday
      const th = document.createElement("th");
      th.scope = "col";
      th.abbr = format({ weekday: "long" }, time.addDays("2027-01-03", i));
      th.textContent = format({ weekday: "short" }, time.addDays("2027-01-03", i));
      head.append(th);
    }
    const top = document.createElement("thead");
    top.append(head);
    grid.append(top, body);
    box.append(bar, grid, make("p", "last", words.last.replace("{day}", format({ month: "long", day: "numeric" }, last))));
    node.append(box);

    function show(isOpen) {
      if (!opener) return;
      box.hidden = !isOpen;
      opener.setAttribute("aria-expanded", String(isOpen));
      openWord.textContent = isOpen ? words.shut : words.open;
      if (isOpen) { if (chosen) month = monthOf(chosen); draw(); }
    }

    function turn(way) {
      const [year, number] = month.split("-").map(Number);
      month = new Date(Date.UTC(year, number - 1 + way, 1)).toISOString().slice(0, 7);
      draw();
    }

    function draw() {
      const first = month + "-01", hadFocus = body.contains(document.activeElement);
      name.textContent = format({ month: "long", year: "numeric" }, first);
      before.disabled = month <= monthOf(today);
      after.disabled = month >= monthOf(last);
      const next = (way) => { const [y, m] = month.split("-").map(Number); return format({ month: "long" }, new Date(Date.UTC(y, m - 1 + way, 1)).toISOString().slice(0, 10)); };
      before.setAttribute("aria-label", before.disabled ? words.earlier : next(-1));
      after.setAttribute("aria-label", after.disabled ? words.later : next(1));
      body.replaceChildren();
      let date = time.addDays(first, -dow(first));
      do {
        const row = document.createElement("tr");
        for (let i = 0; i < 7; i += 1, date = time.addDays(date, 1)) {
          const cell = document.createElement("td");
          // The last week goes on into the next month: on the 30th there is more to pick than two days.
          if (monthOf(date) === month || (date > first && date <= last)) cell.append(dayOf(date));
          row.append(cell);
        }
        body.append(row);
      } while (monthOf(date) === month);
      const all = buttons(), here = all.find((one) => one.dataset.date === chosen) || all.find((one) => !isOff(one)) || all[0];
      if (here) here.tabIndex = 0;
      if (hadFocus && here) here.focus();
      grid.classList.toggle("is-asking", !isLoaded);
    }

    const buttons = () => Array.from(body.querySelectorAll("button"));
    const isOff = (one) => one.getAttribute("aria-disabled") === "true";

    function dayOf(date) {
      const out = date < today || date > last, day = days.get(date);
      if (out) return make("span", "day is-out", String(Number(date.slice(8))));
      const can = !!day && (day.open || day.pick === true), why = day && !day.open ? day.why || words.off : "";
      const e = press("day", null, () => { if (isOff(e)) return; choose(date); if (opener) { show(false); opener.focus(); } given.onPick(date); });
      if (day && !day.open) e.classList.add("is-off");
      if (date === today) { e.classList.add("is-today"); e.setAttribute("aria-current", "date"); }
      e.dataset.date = date;
      e.dataset.key = date; // for a page that puts the focus back by key
      e.tabIndex = -1;
      e.setAttribute("aria-disabled", String(!can));
      e.setAttribute("aria-label", long(date) + (why ? ", " + why.toLowerCase() : ""));
      e.append(make("span", "number", String(Number(date.slice(8)))));
      if (why || monthOf(date) !== month) e.append(make("span", "why", why || format({ month: "short" }, date)));
      e.classList.toggle("is-chosen", date === chosen);
      e.setAttribute("aria-pressed", String(date === chosen));
      return e;
    }

    body.addEventListener("keydown", (event) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key], one = event.target.closest("button");
      if (!by || !one) return;
      event.preventDefault();
      const to = time.addDays(one.dataset.date, by);
      if (to < today || to > last) return;
      if (monthOf(to) !== month) { month = monthOf(to); draw(); }
      buttons().forEach((b) => { b.tabIndex = b.dataset.date === to ? 0 : -1; if (b.dataset.date === to) b.focus(); });
    });
    node.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !opener || box.hidden) return;
      event.preventDefault();
      event.stopPropagation(); // the sheet around it stays
      show(false);
      opener.focus();
    });

    function choose(date) {
      chosen = date;
      dayWord.textContent = date ? long(date) : words.pick;
      if (date) month = monthOf(date);
      draw();
    }

    draw();
    show(false);
    return {
      node: node, choose: choose, month: () => month, close: () => show(false),
      set: function (list) { days = new Map(list.map((day) => [day.date, day])); isLoaded = true; draw(); }
    };
  };
})();
