/* The sheet: pick the days (or a time), say who you are, read what the card is for, save it, see what was booked.

     const sheet = BookingSheet(core, page);
     sheet.open("days" | "inspect" | "maint-wash" | "annual", fromElement, more)
       more.slot      a time that is chosen already: the sheet opens on "You and the car"
       more.person    { name, year, make, ... } to fill in
     sheet.move({ token, booking, words, then }, fromElement)     the same days and times, for a booking that exists
     sheet.back(result)     after the bank's own page: result is the answer of core.pay.resume()

   `page` is what the page around it knows: page.plan() gives the lines, the price and the words of the open plan.
   Everything picked in here is in `picked`. An answer from the core is only used if it belongs to the newest question.

   In the demo the address can ask for a look that is hard to reach by hand: ?look=full, nofit, error, offline, closed. */
(function (root) {
  "use strict";

  const DAY = 864e5;
  const WEEKS = 4;
  const WORDS = ["no", "one", "two", "three", "four", "five", "six"];
  const OFFLINE = "You’re offline. Holding days needs a connection.";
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
    let moving = null;            // the booking that is being moved, when that is what the sheet is open for
    let made = null;              // what was booked. From then on "back" closes the sheet
    let after = null;             // called once the sheet is shut
    let me = null;                // the account of someone who is signed in
    let wrongs = {};              // what the core said about a field
    const attempt = root.BookingAttempt(core);
    const picked = fresh();
    const EMPTY = { name: "", email: "", phone: "", year: "", make: "", model: "", color: "", paintCode: "", vehicleId: "" };
    const kept = core.recall("me");
    const person = Object.assign({ remember: !!kept, yearly: false }, EMPTY, kept);

    function fresh() { return { from: null, bay: null, date: null, slot: null, size: "car", agreed: false, lost: "", next: [], key: "", cardId: "", isOtherCard: false }; }

    /* ---------- what is being booked ---------- */

    function visit() { return core.shop.index.services[flow]; }
    function job() {
      if (moving) return moving;
      if (flow === "days") return page.plan();
      const sized = visit().variants.length > 0;
      const lines = [{ id: flow, qty: 1, variants: sized ? { size: picked.size } : {}, options: [] }];
      return { lines: lines, quote: core.local.quote({ kind: "booking", lines: lines }), words: visit().name };
    }
    /* The inspection is free and asks for no card. */
    function bare() { const quote = job().quote; return quote.ok && quote.policy.type === "none"; }
    function steps() { return made ? ["done"] : moving ? ["when"] : bare() ? ["when", "who"] : ["when", "who", "card"]; }

    /* ---------- questions to the core ---------- */

    async function days(asking) {
      const query = moving ? Object.assign({ moving: moving.token }, asking) : asking;
      if (preview === "error") return { ok: false, error: { code: "server", message: "The openings didn’t load. Check your connection and try again." } };
      if (preview === "offline" || navigator.onLine === false) return { ok: false, error: { code: "server", message: OFFLINE } };
      const answer = await core.days(query);
      if (!answer.ok || !preview) return answer;
      const long = query.lines[0].id !== "one-step" || query.lines[0].options.length > 0;
      if (preview === "full" || (preview === "nofit" && long)) {
        answer.days = answer.days.map(function (one) { return one.open ? Object.assign({}, one, { open: false, reason: "full" }) : one; });
      }
      return answer;
    }

    /* ---------- open, close, back ---------- */

    /* The step is one more thing in the history entry, next to what the page keeps there. */
    function mark(name) { return Object.assign({}, history.state, { sheet: name }); }

    function open(which, from, more) {
      const given = more || {};
      moving = given.moving || null;
      made = given.made || null;
      after = null;
      const plan = which === "days" ? page.plan() : null;
      const key = moving ? "move " + moving.token + moving.booking.start : which + (plan ? JSON.stringify(plan.lines) : "");
      // The same job again: the days picked before are still there. A different job: they stay only if they still fit.
      const before = picked.key && picked.key.split("{")[0] === key.split("{")[0] && which === "days" && !moving ? { bay: picked.bay, date: picked.date, from: picked.from } : null;
      if (picked.key !== key) Object.assign(picked, fresh(), { size: page.choice.size }, before);
      picked.key = key;
      flow = which;
      if (given.slot) take(given.slot);
      if (given.person) Object.assign(person, given.person);
      if (given.size) picked.size = given.size;
      if (page.choice.colorPicked || !person.color) person.color = page.choice.colorPicked ? page.plan().color : person.color;
      opener = from;
      parts = {};
      know();
      const list = steps();
      const at = given.step || (given.slot && !moving ? "who" : list[0]);
      const draw = function () {
        frame();
        show(at);
        dialog.showModal();
        document.documentElement.classList.add("has-sheet");
        parts.title.focus({ preventScroll: true });
      };
      if (from) root.CoreKit.swap(draw, which === "days" && from.matches("b") ? [["price", from, function () { return parts.price; }]] : []);
      else draw();
      depth = 0;
      list.slice(0, list.indexOf(at) + 1).forEach(function (name) {
        depth += 1;
        history.pushState(mark(name), "");
      });
    }

    /* A slot from the core, taken over whole. */
    function take(slot) {
      const date = T.parts(slot.start).date;
      Object.assign(picked, { slot: slot, date: date, bay: slot.resourceId, from: monday(date), lost: "", next: [] });
    }

    function move(of, from) {
      const booking = of.booking;
      const lines = booking.lines.map(function (line) {
        const sizes = {};
        (line.variants || []).forEach(function (one) { sizes[one.id] = one.choice; });
        return { id: line.id, qty: line.qty, variants: sizes, options: (line.options || []).map(function (one) { return one.id; }) };
      });
      const isLong = booking.mode === "days";
      open(isLong ? "days" : lines[0].id, from, {
        slot: { start: booking.start, end: booking.end, resourceId: booking.resourceId },
        moving: { token: of.token, booking: booking, lines: lines, words: of.words, quote: Object.assign({ ok: true }, booking.quote), then: of.then, color: "" }
      });
    }

    /* Someone who is signed in does not type their name again, and can use a card they saved. */
    async function know() {
      me = null;
      if (!core.account.signedIn()) return;
      const answer = await core.account.me();
      if (!answer.ok) return;
      me = answer;
      const car = me.vehicles.length === 1 && !person.make ? me.vehicles[0] : null;
      const known = { name: me.client.name, email: me.client.email, phone: me.client.phone };
      Object.keys(known).forEach(function (id) { if (!person[id]) person[id] = known[id] || ""; });
      if (car) useCar(car);
      if (step === "who" && parts.body && !parts.body.contains(document.activeElement)) show("who");
    }

    function useCar(car) {
      ["year", "make", "model", "color", "paintCode"].forEach(function (id) { person[id] = car && car[id] ? String(car[id]) : ""; });
      person.vehicleId = car ? car.id : "";
    }

    function go(next) {
      depth += 1;
      history.pushState(mark(next), "");
      show(next);
      parts.title.focus({ preventScroll: true });
    }

    function shut() { if (depth > 0 && !attempt.busy) history.go(-depth); }

    function gone() {
      depth = 0;
      asked += 1;
      if (!dialog.open) return;
      attempt.leave();
      dialog.close();
      document.documentElement.classList.remove("has-sheet");
      const back = opener && opener.isConnected ? (opener.matches("button") ? opener : opener.closest(".plan, #bar") && opener.closest(".plan, #bar").querySelector(".button")) : null;
      if (back) back.focus({ preventScroll: true });
      if (made || moving) picked.key = "";
      const next = after;
      after = null;
      if (next) next();
    }

    root.addEventListener("popstate", function (event) {
      const want = event.state && event.state.sheet;
      // The bank is being asked right now: the step stays until it has answered.
      if (attempt.busy && dialog.open) { history.pushState(mark(step), ""); return; }
      if (!want || !dialog.open) { gone(); return; }
      // It is booked: the steps before it are over, so "back" leaves the sheet.
      if (made && want !== "done") { depth = ["when", "who", "card"].indexOf(want) + 1; shut(); return; }
      depth = Math.max(1, steps().indexOf(want) + 1);
      show(want);
      parts.title.focus({ preventScroll: true });
    });
    if (history.state && history.state.sheet) history.replaceState(mark(null), "");       // reloaded with the sheet open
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
      if (step === "card" && which !== "card" && !made) attempt.leave();
      step = which;
      asked += 1;
      parts.title.textContent = which === "when" ? (flow === "days" ? "Which days?" : "What time?") : which === "who" ? "You and the car" : which === "card" ? "Your card" : flow === "days" ? "Your days are held." : "You’re booked.";
      parts.body.replaceChildren();
      parts.body.classList.remove("is-down");
      parts.foot.replaceChildren();
      parts.body.scrollTop = 0;
      paintTop();
      if (which === "when" && flow === "days") drawBays();
      else if (which === "when") drawTimes();
      else if (which === "who") drawPerson();
      else if (which === "card") drawCard();
      else drawDone();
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
      if (picked.lost) parts.foot.querySelector(".foot-say").setAttribute("role", "alert");
    }

    function turn(by) { picked.from = add(picked.from, by); picked.lost = ""; loadBays(); paintFoot(); parts.title.scrollIntoView({ block: "nearest" }); }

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
      await attempt.left;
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
        const day = (parts.fits[picked.bay] || []).find(function (one) { return one.date === picked.date; });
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
          const kind = isShut(day.date) ? "shut" : fits.open ? "start" : day.open ? "short" : day.reason === "full" ? "taken" : "past";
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
        paintFoot("This day is free, but " + (run === 1 || run === -1 ? "the next one isn’t" : "day " + WORDS[run + 1] + " isn’t") + ". This job needs " + WORDS[need] + ".");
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
      const at = Object.assign({ lines: job().lines, date: date, resourceId: bay }, moving ? { moving: moving.token } : null);
      Object.assign(picked, { bay: bay, date: date, slot: kept, lost: "", next: [] });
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
      const next = nextButton();
      if (words) {
        box.append(make("p", "", words));
        if (picked.next.length && words === picked.lost) box.append(nextOnes(function (slot) { return "Start " + label(T.parts(slot.start).date); }, function (slot) { take(slot); drawWeeks(picked.from); loadBays(); paintFoot(); }));
        if (wait) box.append(button("Tell me if this opens up", function () { drawWait(box, wait); }, "link"));
      } else if (isSame()) {
        box.append(make("p", "", [make("span", "", "Now"), make("b", "", "drop off " + label(picked.date))]), make("p", "", "Tap the day you’d rather drop off." + (core.shop.booking.moves === 1 ? " Days can be moved once here." : "")));
      } else if (picked.date) {
        const service = core.shop.index.services[job().lines[0].id];
        const run = span(picked.date, job().quote.days);
        const last = run[run.length - 1];
        box.append(make("p", "", [make("span", "", "Drop off"), make("b", "", label(picked.date) + ", " + clock(minutesOf(service.dropOff)))]),
          make("p", "", [make("span", "", "Pick up"), make("b", "", label(last) + ", " + clock(minutesOf(service.pickUp)))]));
        const shutIn = [];
        let weekend = false;
        for (let at = picked.date; at < last; at = add(at, 1)) { if (isShut(at)) shutIn.push(label(at)); if (dow(at) === 6) weekend = true; }
        if (shutIn.length) box.append(make("p", "note", "We’re closed " + shutIn.join(" and ") + ". Your car stays indoors."));
        else if (weekend) box.append(make("p", "note", "Indoors over the weekend."));
      } else {
        box.append(make("p", "", "No start day picked yet."));
      }
      if (!picked.date || isSame()) next.setAttribute("aria-disabled", "true");
      parts.foot.replaceChildren(box, next);
    }

    function isSame() { return !!moving && !!picked.slot && picked.slot.start === moving.booking.start && picked.slot.resourceId === moving.booking.resourceId; }

    function nextButton() {
      return moving ? button("Move it", moveIt) : button("Continue", function () { if (picked.slot) go("who"); });
    }

    /* The next free ones, after one was lost to somebody else. */
    function nextOnes(words, press) {
      return make("div", "next-ones", picked.next.map(function (slot) { return button(words(slot), function () { press(slot); }, "button line-only"); }));
    }

    async function moveIt(node) {
      if (node.getAttribute("aria-disabled") === "true" || !picked.slot || isSame()) return;
      node.setAttribute("aria-disabled", "true");
      const answer = await core.manage.move(moving.token, { start: picked.slot.start, resourceId: picked.slot.resourceId });
      if (!node.isConnected) return;
      node.removeAttribute("aria-disabled");
      if (answer.ok) {
        const then = moving.then;
        after = function () { then(answer.booking); };
        shut();
      } else if (LOST.includes(answer.error.code)) lose(answer.error);
      else complain(answer.error.message);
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
        email.say(!person.name || !person.email ? "We need a name and an email to write to." : !isEmail(person.email) ? "That email doesn’t look right." : "");
        if (!person.name || !isEmail(person.email)) return;
        send.setAttribute("aria-disabled", "true");
        const answer = await core.wait.join({ lines: job().lines, date: wait.date, resourceId: wait.bay, client: { name: person.name, email: person.email }, idem: idem });
        if (!form.isConnected) return;
        if (!answer.ok) { send.removeAttribute("aria-disabled"); email.say(answer.error.message); return; }
        box.replaceChildren(make("p", "", "You’re on the list. We email the first person waiting."));
        if (core.mode === "demo" && answer.token) box.append(make("p", "note", "No email was sent. This is a demo."), mailLink("w", answer.token, "Open the link it would carry"));
      });
      box.replaceChildren(form);
      name.input.focus();
    }

    /* ---------- what time: a day, then a time ---------- */

    function drawTimes() {
      const service = visit();
      parts.body.append(make("p", "sheet-say", flow === "inspect" ? "We measure the paint, look at it under the lamp and tell you what it needs. 20 minutes, no card." : service.desc + " " + (service.minutes === 90 ? "90 minutes." : service.minutes / 60 + " hours.")));
      if (service.variants.length && !moving) {
        const set = make("fieldset", "choose", [make("legend", "", "Size")]);
        const box = make("div", "picks three");
        core.shop.index.variants.size.choices.forEach(function (one) {
          const input = Object.assign(document.createElement("input"), { type: "radio", name: "v-size", value: one.id, checked: one.id === picked.size });
          input.addEventListener("change", function () { picked.size = one.id; paintTop(); });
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
      function move(by) { picked.from = add(picked.from, by); picked.date = picked.slot = null; picked.lost = ""; loadMonth(); paintVisit(); }
      loadMonth();
      paintVisit();
      if (picked.lost) parts.foot.querySelector(".foot-say").setAttribute("role", "alert");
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
      await attempt.left;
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
      const isOpen = function (day) { return day.open; };
      const open = answer.days.find(function (day) { return day.open && day.date === picked.date; }) || answer.days.find(isOpen);
      parts.state.textContent = open ? "" : "No times free in these three weeks.";
      parts.monthCells = cells;
      if (open) pickVisitDay(open.date);
    }

    async function pickVisitDay(date) {
      if (picked.date !== date) Object.assign(picked, { date: date, slot: null });
      Object.keys(parts.monthCells).forEach(function (key) {
        const on = key === date;
        parts.monthCells[key].classList.toggle("is-on", on);
        if (on) parts.monthCells[key].setAttribute("aria-pressed", "true"); else parts.monthCells[key].removeAttribute("aria-pressed");
      });
      paintVisit();
      const mine = ++asked;
      const answer = await core.slots(Object.assign({ lines: job().lines, date: date }, moving ? { moving: moving.token } : null));
      if (mine !== asked) return;
      const head = make("h3", "", label(date));
      if (!answer.ok || !answer.slots.length) {
        parts.times.replaceChildren(head, make("p", "", answer.ok ? "The last time on this day just went. Pick another day." : answer.error.message));
        return;
      }
      const grid = make("div", "time-grid", answer.slots.map(function (slot) {
        const node = button(T.label(slot.start, "time"), function () {
          Object.assign(picked, { slot: slot, lost: "", next: [] });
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
      const next = nextButton();
      const at = picked.slot ? label(picked.date) + ", " + T.label(picked.slot.start, "time") : "";
      if (!picked.slot || isSame()) next.setAttribute("aria-disabled", "true");
      const box = make("div", "foot-say", [make("p", "", isSame() ? [make("span", "", "Now"), make("b", "", at)] : at ? [make("b", "", at)] : picked.lost || "No time picked yet.")]);
      if (!at && picked.next.length) box.append(nextOnes(function (slot) { return label(T.parts(slot.start).date) + ", " + T.label(slot.start, "time"); }, function (slot) { take(slot); loadMonth(); paintVisit(); }));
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

    function tickBox(words, isOn, change) {
      const input = Object.assign(document.createElement("input"), { type: "checkbox", checked: isOn });
      input.addEventListener("change", function () { change(input.checked); });
      return { input: input, node: make("label", "pick tick", [input, make("i", ""), make("span", "", words)]) };
    }

    /* The sticker in the door jamb, so that people know what they are looking for. */
    function sticker(code) {
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      const put = function (name, more, words) {
        const node = document.createElementNS(NS, name);
        Object.keys(more).forEach(function (key) { node.setAttribute(key, more[key]); });
        if (words) node.textContent = words;
        svg.append(node);
      };
      const text = String(code || "475").slice(0, 8);
      svg.setAttribute("viewBox", "0 0 200 110");
      svg.setAttribute("class", "sticker");
      svg.setAttribute("aria-hidden", "true");
      put("rect", { x: 1, y: 1, width: 198, height: 108, rx: 4, class: "paper" });
      [[12, 13, 92], [112, 13, 40], [12, 25, 60], [80, 25, 86], [12, 37, 112], [132, 37, 28], [12, 84, 74], [94, 84, 52], [12, 96, 128]].forEach(function (bar) { put("rect", { x: bar[0], y: bar[1], width: bar[2], height: 5, class: "print" }); });
      for (let i = 0; i < 14; i += 1) put("rect", { x: 160 + i * 2.2, y: 84, width: i % 3 ? 0.9 : 1.5, height: 17, class: "ink" });
      put("rect", { x: 66, y: 50, width: 17 + text.length * 11, height: 25, class: "tape" });
      put("text", { x: 12, y: 68 }, "PAINT");
      put("text", { x: 73, y: 68 }, text);
      return svg;
    }

    function carWords(car) { return [[car.year, car.make, car.model].filter(Boolean).join(" "), car.color].filter(Boolean).join(", "); }

    /* The cars already in their record, for someone who is signed in. */
    function carPicks() {
      const cars = me ? me.vehicles.filter(function (car) { return car.make; }) : [];
      if (!cars.length) return null;
      const set = make("fieldset", "choose cars", [make("legend", "", "Which car?")]);
      const box = make("div", "picks");
      cars.concat({ id: "" }).forEach(function (car) {
        const input = Object.assign(document.createElement("input"), { type: "radio", name: "f-car", value: car.id, checked: car.id === person.vehicleId });
        input.addEventListener("change", function () { useCar(car.id ? car : null); show("who"); parts.body.querySelector('[name="f-car"]:checked').focus(); });
        box.append(make("label", "pick", [input, make("span", "", car.id ? carWords(car) : "Another car")]));
      });
      set.append(box);
      return set;
    }

    function drawPerson() {
      const long = flow === "days";
      const colors = page.colors.concat("Another color");
      if (person.color && !colors.includes(person.color)) colors.unshift(person.color);
      const fields = {
        name: field({ id: "f-name", label: "Name", value: person.name, auto: "name" }),
        email: field({ id: "f-email", label: "Email", type: "email", mode: "email", value: person.email, auto: "email", hint: long ? "Your dates and the hold notice go here." : "Your time and a link to change it go here." }),
        phone: field({ id: "f-phone", label: "Phone", type: "tel", mode: "tel", value: person.phone, auto: "tel", hint: "So we can call about the car." }),
        year: field({ id: "f-year", label: "Year", mode: "numeric", max: 4, value: person.year, wide: false }),
        make: field({ id: "f-make", label: "Make", value: person.make, wide: false }),
        model: field({ id: "f-model", label: "Model", value: person.model, wide: false }),
        color: field({ id: "f-color", label: "Color", value: person.color, choices: ["Pick one"].concat(colors), wide: false }),
        paintCode: field({ id: "f-code", label: "Paint code", optional: true, max: 12, value: person.paintCode, hint: "It’s on the sticker inside the driver’s door. Skip it and we’ll read it at drop-off." })
      };
      const form = make("form", "person");
      form.id = "person";
      form.noValidate = true;
      form.append(fields.name.node, fields.email.node, fields.phone.node);
      const known = carPicks();
      if (known) form.append(known);
      if (!known || !person.vehicleId) {
        form.append(make("div", "car-fields", ["year", "make", "model", "color"].map(function (id) { return fields[id].node; })));
        if (flow !== "maint-wash") form.append(make("div", "code-field", [fields.paintCode.node, sticker()]));
      }
      const ticks = make("div", "keep");
      if (flow === "days" || flow === "annual") ticks.append(tickBox("Email me in a year, when it’s due a check.", person.yearly, function (on) { person.yearly = on; }).node);
      ticks.append(tickBox("Remember me on this device.", person.remember, function (on) { person.remember = on; }).node);
      form.append(ticks);
      Object.keys(fields).forEach(function (id) {
        fields[id].input.addEventListener("input", function () { person[id] = fields[id].input.value; if (fields[id].node.classList.contains("is-wrong")) fields[id].say(""); });
      });
      const mark = function (bad) {
        Object.keys(fields).forEach(function (id) { fields[id].say(bad[id] || ""); });
        const first = Object.keys(fields).find(function (id) { return bad[id] && fields[id].node.isConnected; });
        if (first) fields[first].input.focus();
        return !first;
      };
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!mark(check())) return;
        if (bare()) book(); else go("card");
      });
      parts.body.append(form);
      const send = make("button", "button", bare() ? "Book this time" : "Continue");
      send.type = "submit";
      send.setAttribute("form", "person");
      parts.send = send;
      parts.foot.append(whenLine(), make("div", "foot-go", [backButton(), send]));
      if (Object.keys(wrongs).length) {
        const said = wrongs;
        wrongs = {};
        root.setTimeout(function () { mark(said); }, 0);
      }
    }

    function check() {
      const bad = {};
      const text = function (id) { return person[id].trim(); };
      const why = flow === "days" ? "We need a name and an email to hold the days." : "We need a name and an email to book the time.";
      if (!text("name")) bad.name = why;
      if (!text("email")) bad.email = bad.name ? "And an email." : why;
      else if (!isEmail(text("email"))) bad.email = "That email doesn’t look right.";
      if (text("phone").replace(/\D/g, "").length < 10) bad.phone = text("phone") ? "That number looks too short." : "Leave a number so we can call you about the car.";
      if (person.vehicleId) return bad;
      if (text("year") && !/^(19|20)\d\d$/.test(text("year"))) bad.year = "Four digits.";
      if (!text("make")) bad.make = "Which make?";
      if (!text("model")) bad.model = "Which model?";
      return bad;
    }

    function whenWords() {
      return flow === "days"
        ? "Drop off " + label(picked.date) + ". Pick up " + label(T.parts(picked.slot.end).date) + "."
        : label(picked.date) + ", " + T.label(picked.slot.start, "time");
    }
    function whenLine() { return make("div", "foot-say", [make("p", "", [make("b", "", whenWords())])]); }

    /* ---------- your card: what is charged, when, and what canceling costs ---------- */

    function moneyLine(marks) {
      const list = make("ol", "money");
      marks.forEach(function (mark) { list.append(make("li", mark[2] || "", [make("b", "", mark[0]), make("span", "", mark[1])])); });
      return list;
    }

    /* The line of a job that takes days: card, hold, drop-off, pick-up. `first` replaces the first mark once it is booked. */
    function moneyMarks(quote, start, end, first) {
      const hold = core.money(quote.holdCents);
      const day = function (at) { return label(T.parts(at).date); };
      const isNow = quote.holdWhen === "now";
      return [
        first || ["Today", isNow ? "A " + hold + " hold is placed. It is not a charge." : "Your card is saved. Nothing is charged."],
        isNow ? null : [day(quote.holdAt), "A " + hold + " hold is placed."],
        [day(start) + ", drop-off", "The hold becomes the first " + hold + ".", "in"],
        [day(end) + ", pick-up", "You pay the rest. The estimate is " + core.money(quote.totalCents) + ".", "out"]
      ].filter(Boolean);
    }

    function drawCard() {
      const now = job();
      const quote = core.local.quote({ kind: "booking", lines: now.lines, slot: { start: picked.slot.start, resourceId: picked.slot.resourceId } });
      if (!quote.ok) { parts.body.append(trouble(quote.error.message)); parts.foot.append(backButton()); return; }
      const total = core.money(quote.totalCents);
      const words = make("div", "terms");
      const hold = core.money(quote.holdCents);
      let press = "Save card and book this time", onFile = "Book this time";
      if (flow === "days") {
        const soon = quote.policy.cancelBy - T.now() < 15.5 * 6e4;
        parts.body.append(moneyLine(moneyMarks(quote, picked.slot.start, picked.slot.end)));
        if (quote.holdWhen === "later") {
          press = "Save card and hold the days";
          onFile = "Hold these days";
          words.append(make("p", "", "We save your card now and charge nothing. Three days before drop-off we place a " + hold + " hold. If you go ahead at drop-off, it becomes the first " + hold + " of the bill."));
        } else {
          press = onFile = "Place the " + hold + " hold";
          words.append(make("p", "", "Your drop-off is close, so the " + hold + " hold goes on your card now. It is not a charge."));
        }
        words.append(make("p", soon ? "strong" : "", soon ? "Drop-off is less than three days away. You have 15 minutes to change your mind. After that, canceling or not showing up costs the " + hold + "." : quote.policy.sentences.cancel));
      } else {
        parts.body.append(moneyLine([["Today", "Your card is saved. Nothing is charged."], [label(picked.date) + ", " + T.label(picked.slot.start, "time"), "You pay " + total + " at the visit."]]));
        words.append(make("p", "", quote.policy.sentences.cancel));
      }
      const wrong = make("p", "wrong", "Tick this first, so we know you’ve read it.");
      wrong.hidden = true;
      wrong.setAttribute("role", "alert");
      const place = make("div", "pay-place");
      place.setAttribute("aria-live", "polite");
      const agree = tickBox("I’ve read when my card is used and what canceling costs.", false, function (on) {
        picked.agreed = on;
        wrong.hidden = true;
        if (on) ready();
      });
      picked.agreed = false;

      const cards = me ? me.cards.filter(function (card) { return !card.expired; }) : [];
      // The card on file is what someone who came back expects, so it is chosen until they say otherwise.
      if (!cards.some(function (card) { return card.id === picked.cardId; })) picked.cardId = picked.isOtherCard || !cards.length ? "" : cards[0].id;
      const which = cards.length ? make("fieldset", "choose", [make("legend", "", "Which card?")]) : null;
      if (which) {
        const box = make("div", "picks");
        cards.concat({ id: "" }).forEach(function (card) {
          const input = Object.assign(document.createElement("input"), { type: "radio", name: "f-card", value: card.id, checked: card.id === picked.cardId });
          input.addEventListener("change", function () {
            picked.cardId = card.id;
            picked.isOtherCard = !card.id;
            attempt.leave();
            place.replaceChildren();
            isOn = false;
            send.textContent = card.id ? onFile : press;
            if (picked.agreed) ready();
          });
          box.append(make("label", "pick", [input, make("span", "", card.id ? cardWords(card) : "Another card")]));
        });
        which.append(box);
      }
      parts.body.append(words, make("div", "which-card", [which]), wrong, agree.node, place);

      let isOn = false;            // the card step is on the page and can be finished
      const send = button(picked.cardId ? onFile : press, async function () {
        if (!picked.agreed) { wrong.hidden = false; agree.input.focus(); return; }
        if (send.getAttribute("aria-disabled") === "true") return;
        if (picked.cardId) { book(); return; }
        if (!isOn) { ready(); return; }
        wait(true);
        const started = parts.started;
        const answer = await attempt.confirm();
        if (parts.place !== place) return;
        wait(false);
        if (answer.ok) { finish(started, answer); return; }
        if (answer.error.final) { isOn = false; place.replaceChildren(); }
        refused(answer.error);
      });
      const wait = function (on) {
        if (on) { send.setAttribute("aria-disabled", "true"); calm(); } else send.removeAttribute("aria-disabled");
        parts.foot.classList.toggle("is-busy", on);
      };
      /* The tick is what the customer agrees with, so only now is the time asked for and the card step drawn. */
      const ready = async function () {
        if (isOn || picked.cardId || send.getAttribute("aria-disabled") === "true") return;
        const back = parts.back;
        parts.back = null;
        if (!back && isOffline()) { complain(OFFLINE); return; }
        wait(true);
        place.replaceChildren(make("p", "pay-wait", "Getting the card step ready."));
        const asks = { what: "booking", flow: flow, choice: page.choice, job: { lines: now.lines, words: now.words }, picked: { slot: picked.slot, size: picked.size } };
        const answer = back ? await attempt.again(back.payment, back.token, place, asks) : await attempt.start(request(), place, asks);
        if (!answer || parts.place !== place) return;
        wait(false);
        if (!answer.ok) { place.replaceChildren(); refused(answer.error); return; }
        // The studio changed the price or the terms a moment ago: nobody agrees with something they did not read.
        const fresh = answer.quote;
        if (fresh && (fresh.totalCents !== quote.totalCents || fresh.holdCents !== quote.holdCents || fresh.holdWhen !== quote.holdWhen)) {
          attempt.leave();
          show("card");
          complain("The price or the terms changed while you were here. The total is " + core.money(fresh.totalCents) + " now. Read it again, then tick the box.");
          return;
        }
        parts.started = answer;
        isOn = true;
        place.scrollIntoView({ block: "nearest" });
      };
      Object.assign(parts, { place: place, send: send, agree: function () { agree.input.checked = picked.agreed = true; ready(); } });
      parts.foot.append(whenLine(), make("div", "foot-go", [backButton(), send]));
    }

    function cardWords(card) { return (card.brand ? card.brand.slice(0, 1).toUpperCase() + card.brand.slice(1) : "Card") + " ending " + card.last4; }

    /* ---------- the last button ---------- */

    function isOffline() { return navigator.onLine === false || preview === "offline"; }

    function request() {
      const text = function (id) { return person[id].trim(); };
      const car = { year: text("year"), make: text("make"), model: text("model"), color: text("color"), size: flow === "days" ? page.choice.size : picked.size, paintCode: text("paintCode") };
      if (person.vehicleId && me) car.id = person.vehicleId;
      if (flow === "inspect") delete car.size;
      Object.keys(car).forEach(function (id) { if (!car[id]) delete car[id]; });
      if (car.year) car.year = Number(car.year);
      const out = {
        lines: job().lines, slot: { start: picked.slot.start, resourceId: picked.slot.resourceId }, agreed: true, vehicle: car,
        client: { name: text("name"), email: text("email"), phone: text("phone") }
      };
      if (person.yearly && (flow === "days" || flow === "annual")) out.marketingOk = true;
      return out;
    }

    /* Booked with one press: the free inspection, or a card that is on file. */
    async function book() {
      const send = parts.send;
      if (send.getAttribute("aria-disabled") === "true") return;
      if (isOffline()) { complain(OFFLINE); return; }
      calm();
      send.setAttribute("aria-disabled", "true");
      const answer = await attempt.start(Object.assign(request(), picked.cardId && step === "card" ? { cardId: picked.cardId } : null), make("div", ""), {});
      if (!answer || !send.isConnected) return;
      send.removeAttribute("aria-disabled");
      if (!answer.ok) { refused(answer.error); return; }
      if (answer.payment) { attempt.leave(); go("card"); return; }        // the studio asks for a card here since a moment ago
      finish(answer, answer);
    }

    function finish(started, answer) {
      made = { booking: answer.booking || started.booking, token: started.token, status: answer.status, message: answer.message };
      core.remember("me", person.remember ? Object.assign({}, person, { vehicleId: "", yearly: false }) : null, { personal: true });
      history.replaceState(mark("done"), "");
      show("done");
      parts.title.focus({ preventScroll: true });
      if (page.booked) after = function () { page.booked(); };
    }

    function calm() {
      const old = parts.foot.querySelector(".trouble");
      if (old) old.remove();
    }
    function complain(words) { calm(); parts.foot.prepend(trouble(words)); }

    /* The time itself is gone, or can not be booked any more: back to the days, with the next ones. */
    const LOST = ["slot_taken", "sold_out", "closed", "too_soon", "too_far", "not_that_day"];

    function lose(error) {
      const long = flow === "days";
      const seen = [];
      const next = (error.next || error.slots || []).filter(function (slot) {
        const at = long ? T.parts(slot.start).date : slot.start;
        return !seen.includes(at) && seen.push(at);
      });
      const gone = long ? "Those days just went. Pick another start. " : "That time just went. Pick another one. ";
      const words = error.code === "slot_taken" ? gone + (moving ? "Nothing was moved." : long ? "Nothing was saved or held." : "Nothing was saved.") : error.message;
      Object.assign(picked, { slot: null, date: null, bay: null, agreed: false, lost: words, next: next.slice(0, 2) });
      if (depth > 1) history.go(1 - depth);
      else { show("when"); parts.title.focus({ preventScroll: true }); }
    }

    function refused(error) {
      if (LOST.includes(error.code)) { lose(error); return; }
      const at = String(error.field || "").split(".").pop();
      if (/^(client|vehicle)\./.test(error.field || "") && at in EMPTY) {
        wrongs = {};
        wrongs[at] = error.message;
        if (step === "card") history.back(); else show("who");
        return;
      }
      if (error.code === "payment_failed" && !error.final) {
        complain(picked.cardId ? "That card didn’t go through. Nothing is charged and nothing is held. Pick another card."
          : "Your bank turned that card down. Nothing is charged and nothing is held. Use another card to keep " + (flow === "days" ? "these days." : "this time."));
        return;
      }
      if (error.final) {
        complain(error.code === "payment_failed" ? "That card was turned down too many times. Nothing is charged and nothing is held. Press the button to start the card step again." : error.message);
        return;
      }
      complain(error.message);
    }

    /* ---------- it is booked ---------- */

    /* The weeks a job runs through, cut out of the bay chart. For a visit: its one day. */
    function strip(start, end, isLong) {
      const box = make("div", "cutout");
      box.setAttribute("aria-hidden", "true");
      const from = T.parts(start).date, to = isLong ? T.parts(end).date : from;
      const width = !isLong && dow(from) === 6 ? 6 : 5;
      for (let at = add(from, 1 - dow(from)); at <= to; at = add(at, 7)) {
        const row = make("div", "cut-week");
        row.style.setProperty("--days", width);
        for (let d = 0; d < width; d += 1) {
          const date = add(at, d);
          const isIn = date >= from && date <= to && !isShut(date);
          const cell = make("span", "cell" + (isIn ? " in-run" : "") + (date === from ? " run-first" : "") + (date === to ? " run-last" : ""), [make("i", "", NAMES[d + 1]), make("b", "", String(Number(date.slice(8))))]);
          row.append(cell);
        }
        box.append(row);
      }
      return box;
    }

    /* The two times that matter, as in the foot of the chart. */
    function times(start, end, isLong) {
      const day = function (at) { return label(T.parts(at).date) + ", " + T.label(at, "time"); };
      return make("dl", "times-two", (isLong ? [["Drop off", day(start)], ["Pick up", day(end)]] : [["Come in", day(start)]]).map(function (row) {
        return make("div", "", [make("dt", "", row[0]), make("dd", "", row[1])]);
      }));
    }

    /* In a demo nothing is sent, so the page hands over the link the email would have carried. */
    function mailLink(mark, token, words) {
      const link = make("a", "link", words);
      link.href = core.shop.links.manage + "#" + mark + "=" + encodeURIComponent(token);
      return link;
    }

    function calendarLink(booking, name) {
      const link = make("a", name || "button", "Add to calendar");
      link.href = core.ics(booking);
      link.download = "halide-" + booking.ref + ".ics";
      // The button that books stood in the same spot: the second half of a double tap is not a wish for a file.
      link.addEventListener("click", function (event) { if (event.detail > 1) event.preventDefault(); });
      return link;
    }

    function drawDone() {
      const booking = made.booking;
      const isLong = booking.mode === "days";
      const quote = booking.quote;
      const total = core.money(quote.totalCents);
      const isWaiting = made.status === "processing";
      const demo = core.mode === "demo";
      if (isWaiting) parts.title.textContent = "Your bank is still checking.";
      if (demo) parts.body.append(make("p", "c-note", "Preview. This is not sent to the shop. Nothing is booked or charged."));
      if (isWaiting && made.message) parts.body.append(make("p", "", made.message));
      parts.body.append(strip(booking.start, booking.end, isLong), times(booking.start, booking.end, isLong));
      if (isLong) {
        const hold = core.money(quote.holdCents);
        parts.body.append(make("p", "done-sum", [make("b", "", "Estimate " + total + ". "), quote.holdWhen === "now" ? hold + " held today, not charged." : "Nothing charged today."]),
          moneyLine(moneyMarks(quote, booking.start, booking.end)));
      } else {
        parts.body.append(make("p", "done-sum", flow === "inspect" ? "Free. There’s nothing to pay and nothing to bring but the car." : "You pay " + total + " at the visit. Nothing charged today."));
      }
      parts.body.append(make("p", "", "Door 9, at the back of the lot. " + core.shop.address.line1 + ", " + core.shop.address.line2 + "."));
      const mail = make("div", "mail");
      if (demo) {
        mail.append(make("p", "", "No email was sent. This is a demo. In the real one, " + (isLong && quote.holdWhen !== "now" ? "we email you now and again when the hold goes on. Both carry" : "the confirmation carries") + " the link to move or cancel."));
      } else {
        mail.append(make("p", "", "The confirmation is on its way" + (person.email ? " to " + person.email : "") + ", with a link to move or cancel." + (isLong && quote.holdWhen !== "now" ? " We email you again when the hold goes on." : "")));
      }
      if (made.token) mail.append(mailLink("m", made.token, "Move or cancel"));
      parts.body.append(mail);
      const done = make("div", "foot-go", [button("Close", shut, "button line-only")]);
      if (booking.ref && !isWaiting) done.append(calendarLink(booking));
      parts.foot.append(done);
    }

    /* Back from the bank's own page. The kept part is what was handed to the card step before the visitor left. */
    function back(result) {
      const was = result.kept;
      if (!was || was.what !== "booking") return false;
      if (page.restore) page.restore(was.choice, was.job);
      const more = { slot: was.picked.slot, size: was.picked.size };
      if (result.ok) {
        open(was.flow, null, Object.assign(more, { step: "done", made: { booking: result.booking, token: was.token, status: result.status, message: result.message } }));
        return true;
      }
      if (result.payment) {
        open(was.flow, null, Object.assign(more, { step: "card" }));
        parts.back = { payment: result.payment, token: was.token };
        parts.agree();
        complain(result.error.message + " Nothing was saved or held.");
        return true;
      }
      open(was.flow, null, Object.assign(more, { step: "when" }));
      lose(result.error.code === "slot_taken" ? result.error : { code: "closed", message: result.error.message });
      return true;
    }

    return {
      open: open, move: move, back: back, preview: preview,
      // the same pieces, for the account page
      strip: strip, times: times, moneyLine: moneyLine, moneyMarks: moneyMarks, calendarLink: calendarLink, sticker: sticker, field: field, tickBox: tickBox,
      cardWords: cardWords, carWords: carWords, label: label, trouble: trouble, button: button, isEmail: isEmail
    };
  };
})(window);
