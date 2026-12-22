/* The sheet: pick the days (or a time), say who you are, read what the card is for.

     const sheet = BookingSheet(core, page);
     sheet.open("days" | "inspect" | "maint-wash" | "annual", fromElement)

   `page` is what app.js knows: page.plan() gives the lines, the price and the words of the open plan.
   Everything picked in here is in `picked`. An answer from the core is only used if it belongs to the newest question.

   In the demo the address can ask for a look that is hard to reach by hand: ?look=full, nofit, error, offline, closed. */
(function (root) {
  "use strict";

  const DAY = 864e5;
  const WEEKS = 4;
  const WORDS = ["no", "one", "two", "three", "four", "five", "six"];
  const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  root.BookingSheet = function (core, page) {
    const make = page.make;
    const dialog = document.getElementById("sheet");
    const preview = core.shop.demo ? new URLSearchParams(location.search).get("look") : null;
    const T = core.time;
    const engine = root.CoreEngine.time;
    const today = function () { return T.parts(T.now()).date; };
    const add = engine.addDays;
    const dow = function (date) { return T.parts(noon(date)).dow; };
    const noon = function (date) { return T.toMs(date, 720); };
    const label = function (date) { return T.label(noon(date), "day").replace(",", ""); };
    const short = function (date) { return label(date).slice(4); };

    const range = function (from, to) { return short(from) + " to " + (short(to).slice(0, 3) === short(from).slice(0, 3) ? short(to).slice(4) : short(to)); };   // Jan 11 to 15

    let flow = null, step = "", opener = null, parts = {}, asked = 0, depth = 0;
    const picked = fresh();
    const person = { name: "", email: "", phone: "", year: "", make: "", model: "", color: "", paintCode: "" };

    function fresh() { return { from: null, bay: null, date: null, slot: null, size: "car", agreed: false, idem: null, lost: "", key: "" }; }

    /* ---------- what is being booked ---------- */

    function visit() { return core.shop.index.services[flow]; }
    function job() {
      if (flow === "days") return page.plan();
      const sized = visit().variants.length > 0;
      const lines = [{ id: flow, qty: 1, variants: sized ? { size: picked.size } : {}, options: [] }];
      return { lines: lines, quote: core.local.quote({ kind: "booking", lines: lines }), words: visit().name, color: page.plan().color };
    }
    function steps() { return flow === "inspect" ? ["when", "who"] : ["when", "who", "card"]; }

    /* ---------- questions to the core ---------- */

    async function days(query) {
      if (preview === "error") return { ok: false, error: { code: "server", message: "The openings didn't load. Check your connection and try again." } };
      if (preview === "offline" || navigator.onLine === false) return { ok: false, error: { code: "server", message: "You're offline. Holding days needs a connection." } };
      const answer = await core.days(query);
      if (!answer.ok || !preview) return answer;
      const long = query.lines[0].id !== "one-step" || query.lines[0].options.length > 0;
      if (preview === "full" || (preview === "nofit" && long)) {
        answer.days = answer.days.map(function (one) { return one.open ? Object.assign({}, one, { open: false, reason: "full" }) : one; });
      }
      return answer;
    }

    /* ---------- open, close, back ---------- */

    function open(which, from) {
      const plan = which === "days" ? page.plan() : null;
      const key = which + (plan ? JSON.stringify(plan.lines) : "");
      // The same job again: the days picked before are still there. A different job: they stay only if they still fit.
      const before = picked.key && picked.key.split("{")[0] === key.split("{")[0] && which === "days" ? { bay: picked.bay, date: picked.date, from: picked.from } : null;
      if (picked.key !== key) Object.assign(picked, fresh(), { size: page.choice.size }, before);
      picked.key = key;
      flow = which;
      if (page.choice.colorPicked || !person.color) person.color = page.choice.colorPicked ? page.plan().color : person.color;
      opener = from;
      parts = {};
      root.CoreKit.swap(function () {
        frame();
        show("when");
        dialog.showModal();
        document.documentElement.classList.add("has-sheet");
        parts.title.focus({ preventScroll: true });
      }, which === "days" ? [["price", from, function () { return parts.price; }]] : []);
      depth = 1;
      history.pushState({ sheet: "when" }, "");
    }

    function go(next) {
      depth += 1;
      history.pushState({ sheet: next }, "");
      show(next);
      parts.title.focus({ preventScroll: true });
    }

    function shut() { if (depth > 0) history.go(-depth); }

    function gone() {
      depth = 0;
      asked += 1;
      if (!dialog.open) return;
      dialog.close();
      document.documentElement.classList.remove("has-sheet");
      const back = opener && opener.isConnected ? (opener.matches("button") ? opener : opener.closest(".plan") && opener.closest(".plan").querySelector(".button")) : null;
      if (back) back.focus({ preventScroll: true });
    }

    root.addEventListener("popstate", function (event) {
      const want = event.state && event.state.sheet;
      if (!want || !dialog.open) { gone(); return; }
      depth = steps().indexOf(want) + 1;
      show(want);
      parts.title.focus({ preventScroll: true });
    });
    if (history.state && history.state.sheet) history.replaceState(null, "");       // reloaded with the sheet open
    dialog.addEventListener("cancel", function (event) { event.preventDefault(); shut(); });
    dialog.addEventListener("click", function (event) { if (event.target === dialog) shut(); });

    /* ---------- the frame every step shares ---------- */

    function button(words, press, name) {
      const node = make("button", name || "button", words);
      node.type = "button";
      node.addEventListener("click", function () { press(node); });
      return node;
    }

    function backButton() { return button("Back", function () { history.back(); }, "button line-only"); }

    function frame() {
      const close = button("Close", shut, "quiet");
      const title = make("h2", "", "");
      title.id = "sheet-title";
      title.tabIndex = -1;
      const what = make("span", "", ""), price = make("b", "", "");
      const body = make("div", "sheet-body");
      const foot = make("div", "sheet-foot");
      dialog.classList.toggle("is-cramped", page.cramped());
      dialog.replaceChildren(make("header", "sheet-top", [make("div", "sheet-nav", [title, close]), make("p", "sheet-what", [what, price])]), body, foot);
      parts = { title: title, what: what, price: price, body: body, foot: foot };
    }

    function paintTop() {
      const now = job();
      parts.what.textContent = now.words;
      parts.price.textContent = flow === "inspect" ? "Free" : now.quote.ok ? core.money(now.quote.totalCents) : "";
    }

    function show(which) {
      step = which;
      asked += 1;
      parts.title.textContent = which === "when" ? (flow === "days" ? "Which days?" : "What time?") : which === "who" ? "You and the car" : "Your card";
      parts.body.replaceChildren();
      parts.body.classList.remove("is-down");
      parts.foot.replaceChildren();
      parts.body.scrollTop = 0;
      paintTop();
      if (which === "when" && flow === "days") drawBays();
      else if (which === "when") drawTimes();
      else if (which === "who") drawPerson();
      else drawCard();
    }

    function trouble(words) {
      const node = make("p", "trouble", words);
      node.setAttribute("role", "alert");
      return node;
    }

    /* ---------- which days: two bays, one working week to a row ---------- */

    const bays = core.shop.resources.filter(function (one) { return one.kind === "bay"; });

    function monday(date) {
      const at = dow(date);
      return add(date, at === 0 ? 1 : at === 6 ? 2 : 1 - at);
    }

    function isShut(date) { return core.shop.closed.includes(date); }

    /* The working days a job takes from a date on. */
    function span(date, count) {
      const out = [];
      for (let at = date; out.length < count && out.length < 30; at = add(at, 1)) {
        const day = dow(at);
        if (day !== 0 && day !== 6 && !isShut(at)) out.push(at);
      }
      return out;
    }

    function drawBays() {
      const count = job().quote.days;
      const say = make("p", "sheet-say", "It takes " + count + " working " + (count === 1 ? "day" : "days") + ". Tap the day you drop off.");
      const names = make("div", "week-names", [make("span", "", "")].concat([1, 2, 3, 4, 5].map(function (at) { return make("span", "", NAMES[at]); })));
      names.setAttribute("aria-hidden", "true");
      const chart = make("div", "chart");
      const later = button("Later dates", function () { turn(WEEKS * 7); }, "link");
      const earlier = button("Earlier dates", function () { turn(-WEEKS * 7); }, "link");
      const key = make("ul", "chart-key", [make("li", "k-free", "Free, can start"), make("li", "k-taken", "Taken"), count > 1 ? make("li", "k-short", "Free, but not for " + WORDS[count] + " days") : null]);
      const state = make("p", "chart-state", "Checking the bays");
      state.setAttribute("role", "status");
      parts.body.append(say, state, names, chart, make("div", "turns", [earlier, later]), key,
        make("p", "fine", "Sample openings."));
      Object.assign(parts, { chart: chart, state: state, later: later, earlier: earlier, cells: {}, probe: {}, fits: {} });
      if (!picked.from) picked.from = monday(today());
      loadBays();
      paintFoot(picked.lost);
    }

    function turn(by) { picked.from = add(picked.from, by); loadBays(); paintFoot(); parts.title.scrollIntoView({ block: "nearest" }); }

    async function loadBays() {
      const mine = ++asked;
      const first = picked.from, count = WEEKS * 7;
      parts.earlier.style.visibility = first <= monday(today()) ? "hidden" : "";
      parts.later.style.visibility = add(first, count) > add(today(), core.shop.booking.horizonDays) ? "hidden" : "";
      drawWeeks(first);
      parts.chart.setAttribute("aria-busy", "true");
      parts.body.classList.remove("is-down");
      parts.state.textContent = "Checking the bays";
      const one = [{ id: "one-step", qty: 1, variants: { size: "car" }, options: [] }];
      const answers = await Promise.all(bays.flatMap(function (bay) {
        return [days({ lines: one, resourceId: bay.id, from: first, count: count }), days({ lines: job().lines, resourceId: bay.id, from: first, count: count })];
      }));
      if (mine !== asked) return;
      parts.chart.removeAttribute("aria-busy");
      const bad = answers.find(function (answer) { return !answer.ok; });
      if (bad) {
        parts.state.textContent = "";
        parts.body.classList.add("is-down");
        parts.chart.replaceChildren(trouble(bad.error.message), button("Try again", loadBays, "button line-only"));
        return;
      }
      bays.forEach(function (bay, i) {
        parts.probe[bay.id] = answers[i * 2].days;
        parts.fits[bay.id] = answers[i * 2 + 1].days;
      });
      const any = bays.some(function (bay) { return parts.fits[bay.id].some(function (day) { return day.open; }); });
      const need = job().quote.days;
      parts.state.textContent = any ? "" : need === 1 ? "No day free in these four weeks." : "No " + WORDS[need] + " days free in these four weeks.";
      if (!any && parts.later.style.visibility !== "hidden") parts.state.append(button("Later dates", function () { turn(WEEKS * 7); }, "link"));
      fillWeeks();
      // Days picked for an earlier plan: kept if they still fit, and said so if they do not.
      if (picked.date) {
        const day = parts.fits[picked.bay].find(function (one) { return one.date === picked.date; });
        if (day && !day.open) {
          picked.date = picked.bay = picked.slot = null;
          paintSpan();
          paintFoot(need === 1 ? "That day went. Pick a new start." : "That needs " + need + " working days. Pick a new start.");
        } else if (day) pickDay(picked.bay, picked.date);
      }
    }

    function drawWeeks(first) {
      parts.cells = {};
      const weeks = [];
      for (let w = 0; w < WEEKS; w += 1) {
        const start = add(first, w * 7);
        const week = make("div", "week");
        const last = add(start, 4);
        week.append(make("h3", "", range(start, last)));
        bays.forEach(function (bay) {
          const row = make("div", "bay", [make("span", "bay-name", bay.name)]);
          for (let d = 0; d < 5; d += 1) {
            const date = add(start, d);
            const cell = make("button", "cell", "");
            cell.type = "button";
            cell.disabled = true;
            cell.addEventListener("click", function () { tap(bay.id, date); });
            parts.cells[bay.id + date] = cell;
            row.append(cell);
          }
          week.append(row);
        });
        weeks.push(week);
      }
      parts.chart.replaceChildren.apply(parts.chart, weeks);
    }

    function fillWeeks() {
      bays.forEach(function (bay) {
        parts.probe[bay.id].forEach(function (day, i) {
          const cell = parts.cells[bay.id + day.date];
          if (!cell) return;
          const fits = parts.fits[bay.id][i];
          const kind = isShut(day.date) ? "shut" : day.open ? (fits.open ? "start" : "short") : day.reason === "full" ? "taken" : "past";
          cell.className = "cell is-" + kind;
          cell.disabled = kind === "shut" || kind === "past";
          cell.textContent = kind === "start" ? String(Number(day.date.slice(8))) : kind === "shut" ? "Closed" : "";
          const words = { start: "free, start here", short: "free, but too short for this job", taken: "taken", shut: "closed", past: "not open for booking" }[kind];
          cell.setAttribute("aria-label", bay.name + ", " + label(day.date) + ", " + words);
        });
      });
      paintSpan();
    }

    function tap(bay, date) {
      const day = function (list) { return parts[list][bay].find(function (one) { return one.date === date; }); };
      if (day("fits").open) { pickDay(bay, date); return; }
      const need = job().quote.days;
      if (day("probe").open) {
        const run = span(date, need).findIndex(function (at) { const one = parts.probe[bay].find(function (two) { return two.date === at; }); return one && !one.open; });
        paintFoot("This day is free, but " + (run === 1 || run === -1 ? "the next one isn't" : "day " + WORDS[run + 1] + " isn't") + ". This job needs " + WORDS[need] + ".");
        return;
      }
      let next = null;
      bays.forEach(function (one) {
        const found = parts.fits[one.id].find(function (at) { return at.open && at.date > date; });
        if (found && (!next || found.date < next.date)) next = { date: found.date, bay: one.id };
      });
      const words = need === 1 ? "The next free day is " : "The next " + WORDS[need] + " free days start ";
      paintFoot("Taken. " + (next ? words + label(next.date) + "." : "No " + (need === 1 ? "day" : WORDS[need] + " days") + " free after it in these four weeks."), { bay: bay, date: date });
    }

    async function pickDay(bay, date) {
      const kept = picked.date === date && picked.bay === bay ? picked.slot : null;
      const at = { lines: job().lines, date: date, resourceId: bay };
      Object.assign(picked, { bay: bay, date: date, slot: kept, agreed: false, idem: null, lost: "" });
      paintSpan();
      paintFoot();
      const mine = ++asked;
      const answer = await core.slots(at);
      if (mine !== asked) return;
      if (!answer.ok || !answer.slots.length) {
        picked.date = picked.bay = picked.slot = null;
        paintSpan();
        paintFoot(answer.ok ? "Those days just went. Pick another start." : answer.error.message);
        return;
      }
      picked.slot = answer.slots[0];
      paintFoot();
    }

    function paintSpan() {
      const run = picked.date ? span(picked.date, job().quote.days) : [];
      Object.keys(parts.cells).forEach(function (key) {
        const cell = parts.cells[key];
        const at = key.startsWith(picked.bay) ? run.indexOf(key.slice(-10)) : -1;
        cell.classList.toggle("in-run", at > -1);
        cell.classList.toggle("run-first", at === 0);
        cell.classList.toggle("run-last", at > -1 && at === run.length - 1);
        if (at === 0) cell.setAttribute("aria-pressed", "true"); else cell.removeAttribute("aria-pressed");
      });
    }

    function clock(minutes) { return T.label(T.toMs(today(), minutes), "time"); }
    function minutesOf(text) { return Number(text.slice(0, 2)) * 60 + Number(text.slice(3)); }

    /* Under the chart: the days picked, or why a day can not be. */
    function paintFoot(words, wait) {
      const box = make("div", "foot-say");
      box.setAttribute("aria-live", "polite");
      const next = button("Continue", function () { if (picked.slot) go("who"); });
      if (words) {
        box.append(make("p", "", words));
        if (wait) box.append(button("Tell me if this opens up", function () { drawWait(box, wait); }, "link"));
      } else if (picked.date) {
        const service = core.shop.index.services[job().lines[0].id];
        const run = span(picked.date, job().quote.days);
        const last = run[run.length - 1];
        box.append(make("p", "", [make("span", "", "Drop off"), make("b", "", label(picked.date) + ", " + clock(minutesOf(service.dropOff)))]),
          make("p", "", [make("span", "", "Pick up"), make("b", "", label(last) + ", " + clock(minutesOf(service.pickUp)))]));
        const shutIn = [];
        let weekend = false;
        for (let at = picked.date; at < last; at = add(at, 1)) { if (isShut(at)) shutIn.push(label(at)); if (dow(at) === 6) weekend = true; }
        if (shutIn.length) box.append(make("p", "note", "We're closed " + shutIn.join(" and ") + ". Your car stays indoors."));
        else if (weekend) box.append(make("p", "note", "Indoors over the weekend."));
      } else {
        box.append(make("p", "", "No start day picked yet."));
      }
      next.setAttribute("aria-disabled", picked.date ? "false" : "true");
      if (!picked.date) next.setAttribute("aria-disabled", "true"); else next.removeAttribute("aria-disabled");
      parts.foot.replaceChildren(box, next);
    }

    /* On the list for a day that is taken. */
    function drawWait(box, wait) {
      const form = make("form", "wait");
      form.noValidate = true;
      const name = field({ id: "w-name", label: "Name", value: person.name, auto: "name" });
      const email = field({ id: "w-email", label: "Email", type: "email", value: person.email, auto: "email" });
      const send = make("button", "button line-only", "Tell me if this opens up");
      const idem = core.idem();
      form.append(make("p", "", label(wait.date) + ", drop-off"), name.node, email.node, send);
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        person.name = name.input.value.trim();
        person.email = email.input.value.trim();
        email.say(!person.name || !person.email ? "We need a name and an email to write to." : !isEmail(person.email) ? "That email doesn't look right." : "");
        if (!person.name || !isEmail(person.email)) return;
        send.setAttribute("aria-disabled", "true");
        const answer = await core.wait.join({ lines: job().lines, date: wait.date, resourceId: wait.bay, client: { name: person.name, email: person.email }, idem: idem });
        if (!form.isConnected) return;
        if (!answer.ok) { send.removeAttribute("aria-disabled"); email.say(answer.error.message); return; }
        box.replaceChildren(make("p", "", "You're on the list. We email the first person waiting."), core.shop.demo ? make("p", "note", "Demo: no email is sent.") : "");
      });
      box.replaceChildren(form);
      name.input.focus();
    }

    /* ---------- what time: a day, then a time ---------- */

    function drawTimes() {
      const service = visit();
      parts.body.append(make("p", "sheet-say", flow === "inspect" ? "We measure the paint, look at it under the lamp and tell you what it needs. 20 minutes, no card." : service.desc + " " + (service.minutes === 90 ? "90 minutes." : service.minutes / 60 + " hours.")));
      if (service.variants.length) {
        const set = make("fieldset", "choose", [make("legend", "", "Size")]);
        const box = make("div", "picks three");
        core.shop.index.variants.size.choices.forEach(function (one) {
          const input = Object.assign(document.createElement("input"), { type: "radio", name: "v-size", value: one.id, checked: one.id === picked.size });
          input.addEventListener("change", function () { picked.size = one.id; picked.idem = null; picked.agreed = false; paintTop(); });
          box.append(make("label", "pick", [input, make("span", "", one.name)]));
        });
        set.append(box);
        parts.body.append(set);
      }
      const month = make("div", "month");
      const state = make("p", "chart-state", "Checking the days");
      state.setAttribute("role", "status");
      const times = make("div", "times");
      const later = button("Later dates", function () { move(21); }, "link");
      const earlier = button("Earlier dates", function () { move(-21); }, "link");
      parts.body.append(state, month, make("div", "turns", [earlier, later]), times, make("p", "fine", "Sample openings."));
      Object.assign(parts, { month: month, state: state, times: times, later: later, earlier: earlier });
      if (!picked.from) picked.from = monday(today());
      function move(by) { picked.from = add(picked.from, by); picked.date = picked.slot = null; loadMonth(); paintVisit(); }
      loadMonth();
      paintVisit();
    }

    async function loadMonth() {
      const mine = ++asked;
      const first = picked.from;
      const width = flow === "inspect" ? 6 : 5;
      parts.month.style.setProperty("--days", width);
      parts.earlier.style.visibility = first <= monday(today()) ? "hidden" : "";
      parts.later.style.visibility = add(first, 21) > add(today(), core.shop.booking.horizonDays) ? "hidden" : "";
      parts.state.textContent = "Checking the days";
      parts.body.classList.remove("is-down");
      parts.times.replaceChildren();
      const cells = {};
      const heads = [make("h3", "", range(first, add(first, 14 + width - 1)))];
      for (let d = 1; d <= width; d += 1) heads.push(make("span", "", NAMES[d]));
      const boxes = [];
      for (let i = 0; i < 21; i += 1) {
        if (i % 7 >= width) continue;
        const date = add(first, i);
        const cell = button("", function () { pickVisitDay(date); }, "cell");
        cell.disabled = true;
        cells[date] = cell;
        boxes.push(cell);
      }
      parts.month.replaceChildren.apply(parts.month, heads.concat(boxes));
      const answer = await days({ lines: job().lines, from: first, count: 21 });
      if (mine !== asked) return;
      if (!answer.ok) {
        parts.state.textContent = "";
        parts.body.classList.add("is-down");
        parts.month.replaceChildren(trouble(answer.error.message), button("Try again", loadMonth, "button line-only"));
        return;
      }
      answer.days.forEach(function (day) {
        const cell = cells[day.date];
        if (!cell) return;
        const kind = day.open ? "start" : day.reason === "full" ? "taken" : isShut(day.date) ? "shut" : "past";
        cell.className = "cell is-" + kind;
        cell.disabled = kind !== "start";
        cell.textContent = kind === "start" ? String(Number(day.date.slice(8))) : kind === "shut" ? "Closed" : "";
        cell.setAttribute("aria-label", label(day.date) + ", " + { start: "open", taken: "full", shut: "closed", past: "not open for booking" }[kind]);
      });
      const open = answer.days.find(function (day) { return day.open && (!picked.date || day.date === picked.date); });
      parts.state.textContent = open ? "" : "No times free in these three weeks.";
      parts.monthCells = cells;
      if (open) pickVisitDay(open.date);
    }

    async function pickVisitDay(date) {
      if (picked.date !== date) Object.assign(picked, { date: date, slot: null, agreed: false, idem: null });
      Object.keys(parts.monthCells).forEach(function (key) {
        const on = key === date;
        parts.monthCells[key].classList.toggle("is-on", on);
        if (on) parts.monthCells[key].setAttribute("aria-pressed", "true"); else parts.monthCells[key].removeAttribute("aria-pressed");
      });
      paintVisit();
      const mine = ++asked;
      const answer = await core.slots({ lines: job().lines, date: date });
      if (mine !== asked) return;
      const head = make("h3", "", label(date));
      if (!answer.ok || !answer.slots.length) {
        parts.times.replaceChildren(head, make("p", "", answer.ok ? "The last time on this day just went. Pick another day." : answer.error.message));
        return;
      }
      const grid = make("div", "time-grid", answer.slots.map(function (slot) {
        const node = button(T.label(slot.start, "time"), function () {
          Object.assign(picked, { slot: slot, agreed: false, idem: null, lost: "" });
          paintTimes();
          paintVisit();
        }, "cell time");
        node.dataset.start = slot.start;
        return node;
      }));
      parts.times.replaceChildren(head, grid);
      if (picked.slot && !answer.slots.some(function (slot) { return slot.start === picked.slot.start; })) picked.slot = null;
      paintTimes();
      paintVisit();
    }

    function paintTimes() {
      parts.times.querySelectorAll(".time").forEach(function (node) {
        const on = !!picked.slot && Number(node.dataset.start) === picked.slot.start;
        node.classList.toggle("is-on", on);
        node.setAttribute("aria-pressed", String(on));
      });
    }

    function paintVisit() {
      const next = button("Continue", function () { if (picked.slot) go("who"); });
      if (!picked.slot) next.setAttribute("aria-disabled", "true");
      const box = make("div", "foot-say", [make("p", "", picked.slot ? [make("b", "", label(picked.date) + ", " + T.label(picked.slot.start, "time"))] : picked.lost || "No time picked yet.")]);
      box.setAttribute("aria-live", "polite");
      parts.foot.replaceChildren(box, next);
    }

    /* ---------- you and the car ---------- */

    function isEmail(text) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text); }

    /* A field with its label, its hint and a strip of tape for what is wrong with it. */
    function field(of) {
      const input = document.createElement(of.choices ? "select" : "input");
      input.id = of.id;
      if (of.choices) of.choices.forEach(function (words) { input.append(Object.assign(document.createElement("option"), { textContent: words, value: words === "Pick one" ? "" : words })); });
      else input.type = of.type || "text";
      input.value = of.value || "";
      if (of.auto) input.autocomplete = of.auto;
      if (of.mode) input.inputMode = of.mode;
      if (of.max) input.maxLength = of.max;
      if (!of.choices) input.enterKeyHint = "next";
      const name = make("label", "", of.label);
      name.htmlFor = of.id;
      if (of.optional) name.append(make("span", "", " optional"));
      const wrong = make("p", "wrong", "");
      wrong.id = of.id + "-wrong";
      wrong.hidden = true;
      const hint = of.hint ? make("p", "hint", of.hint) : null;
      if (hint) hint.id = of.id + "-hint";
      const node = make("div", "field" + (of.wide === false ? " half-field" : ""), [name, hint, wrong, input]);
      if (hint) input.setAttribute("aria-describedby", hint.id);
      return {
        node: node, input: input,
        say: function (words) {
          wrong.textContent = words;
          wrong.hidden = !words;
          node.classList.toggle("is-wrong", !!words);
          if (words) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
          input.setAttribute("aria-describedby", [words ? wrong.id : "", hint ? hint.id : ""].filter(Boolean).join(" "));
        }
      };
    }

    /* The sticker in the door jamb, so that people know what they are looking for. */
    function sticker() {
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      const put = function (name, more, words) {
        const node = document.createElementNS(NS, name);
        Object.keys(more).forEach(function (key) { node.setAttribute(key, more[key]); });
        if (words) node.textContent = words;
        svg.append(node);
      };
      svg.setAttribute("viewBox", "0 0 200 110");
      svg.setAttribute("class", "sticker");
      svg.setAttribute("aria-hidden", "true");
      put("rect", { x: 1, y: 1, width: 198, height: 108, rx: 4, class: "paper" });
      [[12, 13, 92], [112, 13, 40], [12, 25, 60], [80, 25, 86], [12, 37, 112], [132, 37, 28], [12, 84, 74], [94, 84, 52], [12, 96, 128]].forEach(function (bar) { put("rect", { x: bar[0], y: bar[1], width: bar[2], height: 5, class: "print" }); });
      for (let i = 0; i < 14; i += 1) put("rect", { x: 160 + i * 2.2, y: 84, width: i % 3 ? 0.9 : 1.5, height: 17, class: "ink" });
      put("rect", { x: 66, y: 50, width: 50, height: 25, class: "tape" });
      put("text", { x: 12, y: 68 }, "PAINT");
      put("text", { x: 73, y: 68 }, "475");
      return svg;
    }

    function drawPerson() {
      const long = flow === "days";
      const fields = {
        name: field({ id: "f-name", label: "Name", value: person.name, auto: "name" }),
        email: field({ id: "f-email", label: "Email", type: "email", mode: "email", value: person.email, auto: "email", hint: long ? "Your dates and the hold notice go here." : "Your time and a link to change it go here." }),
        phone: field({ id: "f-phone", label: "Phone", type: "tel", mode: "tel", value: person.phone, auto: "tel", hint: "So we can call about the car." }),
        year: field({ id: "f-year", label: "Year", mode: "numeric", max: 4, value: person.year, wide: false }),
        make: field({ id: "f-make", label: "Make", value: person.make, wide: false }),
        model: field({ id: "f-model", label: "Model", value: person.model, wide: false }),
        color: field({ id: "f-color", label: "Color", value: person.color, choices: ["Pick one"].concat(page.colors, "Another color"), wide: false }),
        paintCode: field({ id: "f-code", label: "Paint code", optional: true, max: 12, value: person.paintCode, hint: "It's on the sticker inside the driver's door. Skip it and we'll read it at drop-off." })
      };
      const form = make("form", "person");
      form.id = "person";
      form.noValidate = true;
      const car = make("div", "car-fields", ["year", "make", "model", "color"].map(function (id) { return fields[id].node; }));
      form.append(fields.name.node, fields.email.node, fields.phone.node, car);
      if (flow !== "maint-wash") {
        const code = make("div", "code-field", [fields.paintCode.node]);
        code.append(sticker());
        form.append(code);
      }
      Object.keys(fields).forEach(function (id) {
        fields[id].input.addEventListener("input", function () { person[id] = fields[id].input.value; if (fields[id].node.classList.contains("is-wrong")) fields[id].say(""); });
      });
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const bad = check();
        Object.keys(fields).forEach(function (id) { fields[id].say(bad[id] || ""); });
        const first = Object.keys(fields).find(function (id) { return bad[id]; });
        if (first) { fields[first].input.focus(); return; }
        if (flow === "inspect") commit(); else go("card");
      });
      parts.body.append(form);
      const send = make("button", "button", flow === "inspect" ? "Book this time" : "Continue");
      send.type = "submit";
      send.setAttribute("form", "person");
      parts.send = send;
      parts.place = make("div", "pay-place");
      parts.foot.append(whenLine(), make("div", "foot-go", [backButton(), send]));
    }

    function check() {
      const bad = {};
      const text = function (id) { return person[id].trim(); };
      if (!text("name")) bad.name = "We need a name and an email to hold the days.";
      if (!text("email")) bad.email = bad.name ? "And an email." : "We need a name and an email to hold the days.";
      else if (!isEmail(text("email"))) bad.email = "That email doesn't look right.";
      if (text("phone").replace(/\D/g, "").length < 10) bad.phone = text("phone") ? "That number looks too short." : "Leave a number so we can call you about the car.";
      if (text("year") && !/^(19|20)\d\d$/.test(text("year"))) bad.year = "Four digits.";
      if (!text("make")) bad.make = "Which make?";
      if (!text("model")) bad.model = "Which model?";
      if (flow !== "days" && bad.name) bad.name = "We need a name and an email to book the time.";
      if (flow !== "days" && !text("email")) bad.email = bad.name ? "And an email." : "We need a name and an email to book the time.";
      return bad;
    }

    function whenLine() {
      const words = flow === "days"
        ? "Drop off " + label(picked.date) + ". Pick up " + label(T.parts(picked.slot.end).date) + "."
        : label(picked.date) + ", " + T.label(picked.slot.start, "time");
      return make("div", "foot-say", [make("p", "", [make("b", "", words)])]);
    }

    /* ---------- your card: what is charged, when, and what canceling costs ---------- */

    function moneyLine(marks) {
      const list = make("ol", "money");
      marks.forEach(function (mark) { list.append(make("li", mark[2] || "", [make("b", "", mark[0]), make("span", "", mark[1])])); });
      return list;
    }

    function drawCard() {
      const now = job();
      const quote = core.local.quote({ kind: "booking", lines: now.lines, slot: { start: picked.slot.start, resourceId: picked.slot.resourceId } });
      if (!quote.ok) { parts.body.append(trouble(quote.error.message)); return; }
      const total = core.money(quote.totalCents);
      const words = make("div", "terms");
      let press = "Save card and book this time";
      if (flow === "days") {
        const hold = core.money(quote.holdCents);
        const first = "The hold becomes the first " + hold + ".";
        const soon = quote.policy.cancelBy - T.now() < 15.5 * 6e4;
        const drop = label(picked.date), pick = label(T.parts(picked.slot.end).date);
        if (quote.holdWhen === "later") {
          press = "Save card and hold the days";
          parts.body.append(moneyLine([["Today", "Your card is saved. Nothing is charged."], [T.label(quote.holdAt, "day").replace(",", ""), "A " + hold + " hold is placed."],
            [drop + ", drop-off", first, "in"], [pick + ", pick-up", "You pay the rest. The estimate is " + total + ".", "out"]]));
          words.append(make("p", "", "We save your card now and charge nothing. Three days before drop-off we place a " + hold + " hold. If you go ahead at drop-off, it becomes the first " + hold + " of the bill."));
        } else {
          press = "Place the " + hold + " hold";
          parts.body.append(moneyLine([["Today", "A " + hold + " hold is placed. It is not a charge."], [drop + ", drop-off", first, "in"], [pick + ", pick-up", "You pay the rest. The estimate is " + total + ".", "out"]]));
          words.append(make("p", "", "Your drop-off is close, so the " + hold + " hold goes on your card now. It is not a charge."));
        }
        words.append(make("p", soon ? "strong" : "", soon ? "Drop-off is less than three days away. You have 15 minutes to change your mind. After that, canceling or not showing up costs the " + hold + "." : quote.policy.sentences.cancel));
      } else {
        parts.body.append(moneyLine([["Today", "Your card is saved. Nothing is charged."], [label(picked.date) + ", " + T.label(picked.slot.start, "time"), "You pay " + total + " at the visit."]]));
        words.append(make("p", "", quote.policy.sentences.cancel));
      }
      const tick = Object.assign(document.createElement("input"), { type: "checkbox", id: "agree", checked: picked.agreed });
      tick.addEventListener("change", function () { picked.agreed = tick.checked; words.classList.remove("is-wrong"); wrong.hidden = true; });
      const wrong = make("p", "wrong", "Tick this first, so we know you've read it.");
      wrong.hidden = true;
      wrong.setAttribute("role", "alert");
      const agree = make("label", "pick tick", [tick, make("i", ""), make("span", "", "I've read when my card is used and what canceling costs.")]);
      const place = make("div", "pay-place");
      parts.body.append(words, wrong, agree, place);
      parts.place = place;
      const send = button(press, function () {
        if (!picked.agreed) { wrong.hidden = false; tick.focus(); return; }
        commit(quote);
      });
      parts.send = send;
      parts.foot.append(whenLine(), make("div", "foot-go", [backButton(), send]));
    }

    /* ---------- the last button ---------- */

    async function commit(quote) {
      if (parts.send.getAttribute("aria-disabled") === "true") return;
      const now = job();
      const text = function (id) { return person[id].trim(); };
      picked.idem = picked.idem || core.idem();
      parts.send.setAttribute("aria-disabled", "true");
      const answer = await root.startBooking(core, {
        flow: flow, lines: now.lines, slot: picked.slot, agreed: true, idem: picked.idem, quote: quote || now.quote,
        client: { name: text("name"), email: text("email"), phone: text("phone") },
        vehicle: { year: text("year"), make: text("make"), model: text("model"), color: text("color"), size: flow === "days" ? page.choice.size : picked.size, paintCode: text("paintCode") }
      }, { place: parts.place, title: parts.title });
      parts.send.removeAttribute("aria-disabled");
      if (answer.ok) return;
      if (answer.error.code === "slot_taken") {
        const lost = flow === "days" ? "Those days just went. Pick another start. Nothing was saved or held." : "That time just went. Pick another one. Nothing was saved.";
        Object.assign(picked, { slot: null, date: null, bay: null, idem: null, agreed: false, lost: lost });
        history.go(1 - depth);
        return;
      }
      const old = parts.foot.querySelector(".trouble");
      if (old) old.remove();
      parts.foot.prepend(trouble(answer.error.message));
    }

    return { open: open, preview: preview };
  };
})(window);
