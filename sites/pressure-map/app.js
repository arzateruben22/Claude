/* Rhomboid: the chart, the session it adds up to, the times, and holding one with a card.

   Everything a visitor chose is in one object, `choice`. Nothing else is remembered between two clicks: every change
   goes into it, and render() paints the page from it. An answer that comes in for an earlier choice is dropped.

   Order of this file
     1. the choice        4. painting            7. holding a time: details, the card, booked
     2. small things      5. times               8. what stays on this phone, and who is signed in
     3. marks to minutes  6. what people press   9. start

   To see the rarer states in the demo, add to the address:
     ?show=full     every therapist is booked for two weeks       ?show=away   Dana is away until later
     ?show=closed   today is closed                                ?show=slow   the times take six seconds
     ?show=error    the times do not load the first time           ?show=taken  the time goes while you press the button
     ?show=offline  no connection                                  ?outcomes     the card step can be declined */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const QUESTION = window.SHOP.services[0].questions[0];
  const FIGURE = QUESTION.figure;
  const PARTS = QUESTION.parts;
  const RULE = window.SHOP.map;
  const LONGEST = "massage-120";
  const DAYS_AHEAD = 14, CELLS = 9;           // how far ahead the page looks; how many times a day shows before "more"
  const show = core.mode === "demo" ? new URLSearchParams(location.search).get("show") : null;

  /* ---------- 1. the choice ---------- */

  const choice = {
    brush: "firm",
    side: "back",
    marks: {},            // { neck: "firm", feet: "avoid" }
    length: null,         // a length picked by hand. null: the one the marks add up to
    other: null,          // "prenatal-60" or "stretch-30" instead of a massage from the chart
    adds: [],
    note: "",
    who: "",              // "" is first available
    slot: null,           // { start, end, resourceId, date }
    wait: null,           // { date, until }: no time was free, tell me when one is
    name: "",
    email: "",
    otherCard: false      // signed in, but not with the saved card
  };

  /* Where the sheet beside the times stands. form: name and email. card: the time is held while the card is saved.
     done: booked, or on the list; it stays until another time is picked. */
  const sheet = { step: "form", busy: false, token: null, until: 0, isOld: false };
  let me = null;          // signed in: { name, email, card }

  /* ---------- 2. small things ---------- */

  const $ = function (id) { return document.getElementById(id); };
  const all = function (selector, from) { return Array.from((from || document).querySelectorAll(selector)); };
  const markOf = function (id) { return FIGURE.marks.find(function (mark) { return mark.id === id; }); };
  const nameOf = function (id) { return PARTS.find(function (part) { return part.id === id; }).name; };
  const service = function (id) { return core.shop.services.find(function (one) { return one.id === id; }); };
  const person = function (id) { return core.shop.resources.find(function (one) { return one.id === id; }); };
  const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  const count = function (n) { return COUNT[n] || String(n); };
  const DAY = 86400000;

  function make(tag, words, name) {
    const node = document.createElement(tag);
    if (words) node.textContent = words;
    if (name) node.className = name;
    return node;
  }

  function drawn(tag, set) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(set || {}).forEach(function (key) { node.setAttribute(key, set[key]); });
    return node;
  }

  /* The small sign of a pressure, as in the key. */
  function sign(id) {
    const node = drawn("svg", { "class": "mk", width: 20, height: 20, "aria-hidden": "true" });
    node.append(drawn("use", { href: "#m-" + id }));
    return node;
  }

  function put(node, words) {
    const text = words.replace(/(\d) (AM|PM)\b/g, "$1\u00a0$2");      // a time is never cut in two
    if (node.textContent !== text) node.textContent = text;
  }

  /* Days are "2026-12-24" everywhere, in the studio's own zone. */
  function dayWords(date, options) {
    return new Intl.DateTimeFormat("en-US", Object.assign({ timeZone: "UTC" }, options)).format(new Date(date + "T12:00:00Z"));
  }
  const weekday = function (date) { return dayWords(date, { weekday: "long" }); };
  const monthDay = function (date) { return dayWords(date, { month: "long", day: "numeric" }); };
  const clock = function (ms) { return core.time.label(ms, "time"); };
  const dateOf = function (ms) { return core.time.parts(ms).date; };
  const daysTo = function (date) { return Math.round((Date.parse(date) - Date.parse(core.time.today())) / DAY); };
  const isSoon = function (date) { return daysTo(date) < 7; };      // then the weekday alone is enough

  function longWhen(ms) {
    const date = dateOf(ms);
    return (isSoon(date) ? weekday(date) + " " : weekday(date) + ", " + monthDay(date) + ", ") + clock(ms);
  }

  function shortWhen(ms) {
    const date = dateOf(ms), away = daysTo(date);
    if (away === 0) return "Today " + clock(ms);
    if (away < 7) return dayWords(date, { weekday: "short" }) + " " + clock(ms);
    return dayWords(date, { month: "short", day: "numeric" }) + ", " + clock(ms);
  }

  function listed(words) {
    return words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
  }

  /* ---------- 3. marks to minutes ---------- */

  function plan() {
    const ids = Object.keys(choice.marks);
    const worked = ids.filter(function (id) { return markOf(choice.marks[id]).minutes > 0; });
    const work = worked.reduce(function (sum, id) { return sum + markOf(choice.marks[id]).minutes; }, 0);
    const fit = RULE.fits.find(function (row) { return row[0] === null || work <= row[0]; });
    const asked = worked.length ? fit[1] : RULE.none;
    const id = choice.other || choice.length || asked;
    const adds = service(id).options.length ? choice.adds : [];
    const lines = [{ id: id, options: adds }];
    const quote = core.local.quote({ kind: "booking", lines: lines, slot: choice.slot ? { start: choice.slot.start, resourceId: choice.slot.resourceId } : undefined });
    return { ids: ids, worked: worked, work: work, asked: asked, id: id, service: service(id), minutes: service(id).minutes, lines: lines,
             cents: quote.ok ? quote.totalCents : service(id).priceCents, policy: quote.ok ? quote.policy : null };
  }

  /* "Two areas at firm", "Three areas, one of them deep" */
  function areas(p) {
    const kinds = p.worked.map(function (id) { return choice.marks[id]; });
    const deep = kinds.filter(function (kind) { return kind === "deep"; }).length;
    const some = count(p.worked.length) + (p.worked.length === 1 ? " area" : " areas");
    if (deep && deep < kinds.length) return some + ", " + (deep === 1 ? "one" : count(deep).toLowerCase()) + " of them deep,";
    if (kinds.every(function (kind) { return kind === kinds[0]; })) return some + " at " + kinds[0];
    return some + ", some light and some firm,";
  }

  function reason(p) {
    if (choice.other) return p.service.name + ". " + p.service.desc;
    if (!p.ids.length) return p.id === RULE.none ? "Nothing marked. A " + p.minutes + " covers the whole body at an even pressure." : "Nothing marked. " + alone(p.minutes);
    if (!p.worked.length) return "We stay off what you marked. A " + p.minutes + " covers the rest at an even pressure.";
    const longest = service(LONGEST).minutes;
    if (p.work > longest) return "That is more than fits in two hours. We'd start with the deep areas. Tell us below what matters most.";
    const work = areas(p) + " is about " + p.work + " minutes of close work. ";
    const left = p.minutes - p.work;
    const book = p.id === p.asked ? "" : "We'd book " + service(p.asked).minutes + " minutes. ";
    if (left > 0) return book + work + "A " + p.minutes + " leaves " + left + " minutes for everywhere else.";
    if (left === 0) return book + work + "A " + p.minutes + " covers that and nothing else.";
    return book + work + "A " + p.minutes + " is not enough for all of it.";
  }

  function alone(minutes) {
    if (minutes < 60) return "Time for one or two areas.";
    if (minutes < 90) return "The whole body, once over.";
    if (minutes < 120) return "The whole body, with time to go back.";
    return "The whole body, slowly.";
  }

  /* The session as one line, drawn to scale: a mark for each part, then what is left for everywhere else. */
  function paintMinutes(p) {
    const box = $("minutes"), pieces = [];
    let used = 0;
    const piece = function (kind, minutes, mark) {
      const node = make("i", "", kind);
      node.style.setProperty("--m", minutes);
      if (mark) node.append(sign(mark));
      pieces.push(node);
    };
    box.hidden = !!choice.other;
    PARTS.forEach(function (part) {
      if (!p.worked.includes(part.id)) return;
      const mark = markOf(choice.marks[part.id]);
      used += mark.minutes;
      piece(used > p.minutes ? "work over" : "work", mark.minutes, mark.id);
    });
    if (used < p.minutes) piece("rest", p.minutes - used);
    box.classList.toggle("is-tight", pieces.length > 9);
    box.replaceChildren.apply(box, pieces);
  }

  /* What a length that is not chosen would leave. */
  function leaves(minutes, p) {
    if (!p.worked.length) return alone(minutes);
    const left = minutes - p.work;
    if (left > 0) return "Leaves " + left + " minutes for the rest.";
    return left === 0 ? "The marked areas and nothing else." : "Not enough for everything you marked.";
  }

  const marksInWords = function (marks) { return window.marksInWords(QUESTION, marks || choice.marks); };

  /* ---------- 4. painting ---------- */

  const bodies = {};

  function buildFigures() {
    FIGURE.views.forEach(function (view) {
      const figure = $("figure-" + view.id);
      const shapes = figure.querySelector(".shapes");
      view.parts.forEach(function (part) {
        part.at.forEach(function (at) {
          const spot = drawn("g", { transform: "translate(" + at[0] + " " + at[1] + ")", "data-spot": part.id });
          spot.append(drawn("g", { "class": "spot" }));
          shapes.append(spot);
        });
      });
      all("button", figure).forEach(function (button) { button.disabled = false; });
      bodies[view.id] = window.pressable(figure.querySelector(".body-box"), view, FIGURE.marks);
    });
  }

  function drawSpot(spot, id) {
    if (spot.dataset.mark === (id || "")) return;
    spot.dataset.mark = id || "";
    spot.classList.toggle("on", !!id);
    if (id) window.drawSpot(spot, markOf(id));         // cleared, it fades with its old drawing still in it
  }

  function paintChart() {
    $("figures").dataset.side = choice.side;
    all("[data-turn]").forEach(function (button) { button.setAttribute("aria-pressed", String(button.dataset.turn === choice.side)); });
    all("#key input").forEach(function (input) { input.checked = input.value === choice.brush; });
    all("[data-spot]").forEach(function (group) { drawSpot(group.firstChild, choice.marks[group.dataset.spot]); });
    all("[data-lead]").forEach(function (line) { line.classList.toggle("on", !!choice.marks[line.dataset.lead]); });
    all("[data-name]").forEach(function (button) {
      const id = button.dataset.name, mark = choice.marks[id];
      button.setAttribute("aria-pressed", String(!!mark));
      button.setAttribute("aria-label", nameOf(id) + (mark ? ", marked " + mark : ""));
      if ((button.dataset.mark || "") === (mark || "")) return;
      button.dataset.mark = mark || "";
      all("small, svg", button).forEach(function (node) { node.remove(); });
      if (mark) button.append(make("small", mark), sign(mark));
    });
    Object.keys(bodies).forEach(function (view) { bodies[view].set(choice.marks); });
    $("kept").hidden = !Object.keys(choice.marks).length || core.account.signedIn();
  }

  function paintSession(p) {
    const price = p.minutes + " minutes, " + core.money(p.cents);
    put($("total"), price);
    put($("why"), reason(p));
    paintMinutes(p);
    $("marked").hidden = !p.ids.length || !!choice.other;
    $("marked-list").replaceChildren.apply($("marked-list"), PARTS.filter(function (part) { return choice.marks[part.id]; }).map(function (part) {
      const row = make("li"), word = make("span", choice.marks[part.id]);
      word.prepend(sign(choice.marks[part.id]));
      row.append(make("b", part.name), word);
      return row;
    }));
    $("lengths").hidden = $("adds").hidden = !!choice.other;
    $("other-back").hidden = !choice.other;
    all("#lengths label").forEach(function (label) {
      const input = label.querySelector("input"), one = service(input.value);
      input.checked = one.id === p.id;
      put(label.querySelector("b"), one.minutes + " minutes");
      put(label.querySelector("small"), one.id === p.id ? "" : leaves(one.minutes, p));
    });
    all("#adds input").forEach(function (input) { input.checked = choice.adds.includes(input.value); });
    const see = "See times for " + sessionWords(p);
    put($("go"), see);
    put($("go-narrow"), see);
    paintBar(p, price);
  }

  function paintBar(p, price) {
    const top = $("bar-top"), go = $("bar-go");
    put($("bar-main"), price);
    if (choice.slot) put(top, shortWhen(choice.slot.start) + " with " + person(choice.slot.resourceId).name);
    else if (choice.other) put(top, p.service.name);
    else if (!p.ids.length) put(top, "Nothing marked yet");
    else {
      put(top, marksInWords());
      if (p.ids.length > 2 && top.scrollWidth > top.clientWidth) put(top, p.ids.length + " parts marked");
    }
    put(go, isOffline() ? "Offline" : choice.slot ? (me && me.card && !choice.otherCard ? "Book it" : "Hold it") : "See times");
    go.disabled = isOffline();
  }

  function paintHold(p) {
    const slot = choice.slot, isCard = sheet.step === "card", isDone = sheet.step === "done", isOn = !isDone && !!(slot || choice.wait);
    $("hold").classList.toggle("is-empty", !isOn && !isDone);
    $("hold").dataset.step = sheet.step;
    $("hold-empty").hidden = isOn || isDone;
    $("hold-on").hidden = !isOn;
    $("done").hidden = !isDone;
    $("hold-head").hidden = isDone;
    $("fields").hidden = isCard || !!me;
    $("until").hidden = $("card-step").hidden = $("go-back").hidden = !isCard;
    $("for-whom").hidden = !isCard && !me;
    put($("hold-head"), choice.wait ? "Tell me first" : "Hold it");
    paintBarAway();
    const now = choice.other ? "" : marksInWords();
    put($("hold-now"), p.minutes + " minutes, " + core.money(p.cents));
    put($("hold-marks"), choice.other ? p.service.name + "." : now ? now + "." : "Nothing marked yet.");
    if (!isOn) return ["summary", "summary-marks", "terms"].forEach(function (id) { put($(id), ""); });
    const card = !choice.wait && !isCard && me && me.card;
    put($("for-whom"), forWhom(card));
    $("other-card").hidden = !card;
    put($("other-card"), choice.otherCard ? "Use the saved card" : "Use another card");
    put($("terms"), choice.wait || !p.policy ? "" : terms(p.policy, slot.start));
    if (!sheet.busy) put($("commit"), choice.wait ? "Put me on the list" : isCard ? "Save the card and book" : card && !choice.otherCard ? "Book it" : "Hold it with a card");
    if (choice.wait) {
      put($("summary"), "If " + sessionWords(p) + (choice.who ? " with " + person(choice.who).name : "") + " opens " + waitDays(choice.wait) + ", we email you once.");
      return put($("summary-marks"), "Whoever books it first gets it.");
    }
    put($("summary"), sentence(p, slot) + " " + core.money(p.cents) + ", paid after your session.");
    put($("summary-marks"), now && now + ".");
  }

  /* "Thursday 2:30 PM, 60 minutes with Dana." */
  function sentence(p, slot) {
    const what = choice.other ? p.service.name.toLowerCase() + ", " + p.minutes + " minutes" : p.minutes + " minutes";
    return longWhen(slot.start) + ", " + what + " with " + person(slot.resourceId).name + ".";
  }

  /* "a 60", "a prenatal massage" */
  function sessionWords(p) {
    return !choice.other ? "a " + p.minutes : p.id === "prenatal-60" ? "a prenatal massage" : "a table stretch";
  }

  function waitDays(wait) {
    const day = function (date) { return isSoon(date) ? weekday(date) : weekday(date) + ", " + monthDay(date); };
    return wait.until ? "between now and " + monthDay(wait.until) : wait.date === core.time.today() ? "today" : "on " + day(wait.date);
  }

  function forWhom(card) {
    const who = me || { name: choice.name.trim(), email: choice.email.trim() };
    const name = [who.name, who.email].filter(Boolean).join(", ");
    return name && "For " + name + "." + (card && !choice.otherCard ? " With your " + cardWords(card) + "." : "");
  }

  function cardWords(card) {
    return (card.brand || "card").replace(/^./, function (letter) { return letter.toUpperCase(); }) + " ending " + card.last4;
  }

  /* The bar repeats the button of the sheet, so it leaves while that button is on the screen, and while a card is saved. */
  let isCommitSeen = false;
  function paintBarAway() {
    $("bar").classList.toggle("is-away", sheet.step === "card" || (sheet.step === "done" && !sheet.isOld) || isCommitSeen);
  }

  /* The same numbers as the core's own sentences, said the way the studio says them. */
  function terms(policy, start) {
    const fees = "After that we charge " + core.money(policy.lateFeeCents) + ". If you don't come, " + core.money(policy.noShowFeeCents) + ".";
    const late = start - policy.cancelHours * 3600000 <= core.time.now();
    if (late) return "Nothing is charged today. This is less than " + policy.cancelHours + " hours away, so you can cancel free for " + policy.graceMinutes + " minutes after you book. " + fees;
    return "Nothing is charged today. Free to move or cancel until " + longWhen(policy.cancelBy) + ". " + fees;
  }

  function paintSlots() {
    all(".slots button[data-start]").forEach(function (button) {
      button.setAttribute("aria-pressed", String(!!choice.slot && Number(button.dataset.start) === choice.slot.start));
    });
    all("#who input").forEach(function (input) { input.checked = input.value === choice.who; });
  }

  function render() {
    const p = plan();
    paintChart();
    paintSession(p);
    paintHold(p);
    paintSlots();
  }

  /* The sheet turned into its next step: its top comes back when it is off the screen. */
  function renderSheet() {
    render();
    const box = $("hold").getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight) $("hold").scrollIntoView({ behavior: "instant" });
  }

  /* What the owner can change in the console: prices, names, hours, who works when. */
  function paintFacts() {
    const shop = core.shop;
    all("[data-price]").forEach(function (node) {
      const one = service(node.dataset.price);
      put(node, core.money(one.priceCents));
      if (node.dataset.length) node.setAttribute("aria-label", core.money(one.priceCents) + ", see times for " + one.minutes + " minutes");
      if (node.dataset.other) node.setAttribute("aria-label", core.money(one.priceCents) + ", see times for " + one.name.toLowerCase());
    });
    all("[data-option]").forEach(function (node) { put(node, core.money(shop.options.find(function (one) { return one.id === node.dataset.option; }).priceCents)); });
    all("[data-fee]").forEach(function (row) {
      const quote = core.local.quote({ kind: "booking", lines: [{ id: row.dataset.fee }], slot: { start: core.time.now() + 5 * DAY } });
      if (!quote.ok) return;
      put(row.cells[1], core.money(quote.policy.lateFeeCents));
      put(row.cells[2], core.money(quote.policy.noShowFeeCents));
    });
    all("[data-person]").forEach(function (row) {
      const one = person(row.dataset.person);
      if (one) put(row.querySelector("[data-days]"), workDays(one.hours) + ".");
    });
    const today = core.time.parts(core.time.now()).dow;
    all("[data-day]").forEach(function (row) {
      const ranges = shop.hours[row.dataset.day] || [];
      put(row.cells[1], ranges.map(function (r) { return hour(r[0]) + " to " + hour(r[1]); }).join(", ") || "Closed");
      row.classList.toggle("today", Number(row.dataset.day) === today);
      if (Number(row.dataset.day) === today) row.setAttribute("aria-current", "date"); else row.removeAttribute("aria-current");
    });
    const now = core.open();
    put($("now"), now.label.replace(/\.?$/, "."));
    $("now").hidden = false;
    const soon = shop.closed.filter(function (date) { const away = daysTo(date); return away >= 0 && away < 30; });
    put($("closed-days"), soon.length ? "Closed " + listed(soon.map(monthDay)) + "." : "");
  }

  function hour(minutes) {
    return core.time.label(core.time.toMs(core.time.today(), minutes), "time");
  }

  function workDays(hours) {
    const week = [1, 2, 3, 4, 5, 6, 0].filter(function (day) { return (hours[day] || []).length; });
    const names = week.map(function (day) { return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day]; });
    const last = week.length - 1;
    const isRun = week.every(function (day, i) { return !i || (day || 7) === week[i - 1] + 1; });
    return isRun && last > 1 ? names[0] + " to " + names[last] : listed(names);
  }

  /* ---------- 5. times ---------- */

  const times = { key: "", turn: 0, days: [], known: {}, showing: matchMedia("(min-width: 73.75em)").matches ? 4 : 3, open: new Set() };
  let failures = 0;

  const ask = {
    days: function (query) { return through(core.days(query), function (answer) { if (show === "full") answer.days.forEach(function (day) { day.left = 0; }); return answer; }); },
    slots: function (query) {
      return through(core.slots(query), function (answer) {
        if (show === "full") return Object.assign(answer, { slots: [], reason: "full" });
        if (show === "closed" && query.date === core.time.today()) return Object.assign(answer, { slots: [], reason: "closed" });
        return answer;
      });
    },
    next: function (query) {
      return through(core.next(query), function (answer) {
        if (show === "full") answer.slots = [];
        if (show === "away" && query.resourceId === "dana") answer.slots = [{ start: core.time.now() + 13 * DAY, resourceId: "dana" }];
        return answer;
      });
    }
  };

  /* The rarer states of the demo pass through here. Without ?show it only waits for the core. */
  async function through(waiting, change) {
    const answer = await waiting;
    if (show === "slow") await new Promise(function (done) { setTimeout(done, 6000); });
    if (show === "error" && failures < 1) return { ok: false, error: { code: "server" } };
    return answer.ok ? change(answer) : answer;
  }

  function isOffline() {
    return show === "offline" || navigator.onLine === false;
  }

  function query(more) {
    const p = plan();
    return Object.assign({ lines: p.lines, resourceId: choice.who || undefined }, more);
  }

  /* Asks again only when the length, the add-ons or the person changed. */
  async function loadTimes(again) {
    const key = JSON.stringify([plan().lines, choice.who]);
    if (key === times.key && !again) return;
    times.key = key;
    const turn = times.turn += 1;
    const isOld = function () { return turn !== times.turn; };
    times.known = {};
    times.days = [];
    for (let i = 0; i < DAYS_AHEAD; i += 1) times.days.push({ date: core.time.addDays(core.time.today(), i), left: null });
    paintDays();
    paintWho(turn);
    if (isOffline()) return;
    const answer = await ask.days(query({ from: core.time.today(), count: DAYS_AHEAD }));
    if (isOld()) return;
    if (!answer.ok) return paintFailure();
    times.days = answer.days;
    await fillDays(isOld);
  }

  /* The times of every day that is on the page, and of the next day that has any: an empty day names it. */
  async function fillDays(isOld) {
    let wanted = shownDays().map(function (day) { return day.date; });
    const after = times.days.find(function (day) { return day.left > 0 && !wanted.includes(day.date) && day.date > wanted[wanted.length - 1]; });
    if (after) wanted = wanted.concat(after.date);
    const missing = wanted.filter(function (date) { return !times.known[date]; });
    const answers = await Promise.all(missing.map(function (date) { return ask.slots(query({ date: date })); }));
    if (isOld()) return;
    if (answers.some(function (one) { return !one.ok; })) return paintFailure();
    missing.forEach(function (date, i) { times.known[date] = answers[i]; });
    paintDays();
  }

  /* Days from today on, until enough of them have room. A closed or full day in between keeps its place and says so. */
  function shownDays() {
    const out = [];
    let withRoom = 0;
    for (const day of times.days) {
      if (withRoom === times.showing) break;
      out.push(day);
      if (day.left !== 0) withRoom += 1;
    }
    return out;
  }

  function paintDays() {
    const box = $("days"), days = shownDays();
    const isFull = times.days.every(function (day) { return day.left === 0; });
    $("more").hidden = isFull || days.length >= times.days.length;
    if (isOffline()) return paintNone("The times need a connection. They load by themselves when you are back.", callUs());
    if (isFull) {
      const list = tellMe({ date: core.time.today(), until: core.time.addDays(core.time.today(), DAYS_AHEAD - 1) });
      return paintNone(choice.who ? person(choice.who).name + " has nothing in the next two weeks. The others may." : "Every time in the next two weeks is taken. Call us and we'll find you one.", callUs(), list);
    }
    // Whoever stands on a time with the keyboard stays there when the times are painted again.
    const stood = box.contains(document.activeElement) ? document.activeElement.dataset.start : null;
    box.replaceChildren.apply(box, days.map(paintDay));
    paintSlots();
    if (stood) (box.querySelector('[data-start="' + stood + '"]') || $("who").querySelector("input:checked")).focus({ preventScroll: true });
  }

  /* A way onto the waiting list, under a day that is full. The sheet beside the times takes the name. */
  function tellMe(wait) {
    const button = make("button", "Email me if one opens", "link");
    button.type = "button";
    if (!wait.until) button.setAttribute("aria-label", "Email me if a time opens " + (wait.date === core.time.today() ? "today" : "on " + weekday(wait.date)));
    button.addEventListener("click", async function () {
      await leaveCard();
      choice.slot = null;
      choice.wait = wait;
      openSheet();
      render();
      $("hold").scrollIntoView();
      (me ? $("commit") : $("name")).focus({ preventScroll: true });
    });
    return button;
  }

  /* One sentence and one button in place of the days. */
  function paintNone(words, button, more) {
    const wrap = make("div", "", "day is-none");
    wrap.append(make("p", words), button);
    if (more) wrap.append(more);
    $("days").replaceChildren(wrap);
    $("more").hidden = true;
  }

  function callUs() {
    const call = make("a", "Call " + core.shop.phoneLabel, "btn quiet");
    call.href = "tel:" + core.shop.phone;
    return call;
  }

  function dayHead(date) {
    const away = daysTo(date);
    return (away === 0 ? "Today, " : away === 1 ? "Tomorrow, " : "") + dayWords(date, { weekday: "short" }) + " " + dayWords(date, { month: "short", day: "numeric" });
  }

  function paintDay(day) {
    const box = make("div", "", "day"), known = times.known[day.date];
    box.dataset.date = day.date;
    box.append(make("h3", dayHead(day.date)));
    if (!known) box.append(make("p", "Finding times."));
    else if (!known.slots.length) {
      box.append(make("p", nothing(day.date, known.reason)));
      if (known.reason === "full") box.append(tellMe({ date: day.date }));
    }
    else box.append(paintTimes(day.date, known.slots));
    return box;
  }

  function paintTimes(date, slots) {
    const list = make("ul", "", "slots");
    const isOpen = times.open.has(date) || slots.length <= CELLS;
    const seen = isOpen ? slots : slots.slice(0, CELLS - 1);
    seen.forEach(function (slot) {
      const button = make("button", clock(slot.start));
      button.type = "button";
      button.dataset.start = slot.start;
      if (!choice.who) button.append(make("small", person(slot.resourceId).name));
      button.addEventListener("click", function () { pickSlot(Object.assign({ date: date }, slot)); });
      list.append(make("li"));
      list.lastChild.append(button);
    });
    if (!isOpen) {
      const more = make("button", slots.length - seen.length + " more", "rest");
      more.type = "button";
      more.append(make("small", "to " + clock(slots[slots.length - 1].start)));
      more.addEventListener("click", function () {
        times.open.add(date);
        const fresh = paintTimes(date, slots);
        list.replaceWith(fresh);
        paintSlots();
        fresh.children[CELLS - 1].firstChild.focus();
      });
      list.append(make("li"));
      list.lastChild.append(more);
    }
    return list;
  }

  /* A day with nothing on it says why, and where to look instead. */
  function nothing(date, why) {
    const name = daysTo(date) === 0 ? "today" : weekday(date);
    const who = choice.who && !(person(choice.who).hours[core.time.parts(core.time.toMs(date, 720)).dow] || []).length;
    const start = why === "closed" && !who ? "Closed " + name + "." : who ? person(choice.who).name + " is off " + name + "." : "Nothing left " + name + " for a " + plan().minutes + ".";
    // Of several empty days in a row only the last one points on.
    const next = times.days[daysTo(date) + 1], there = next && times.known[next.date];
    if (who || !there || !there.slots.length) return start;
    const slots = there.slots.map(function (slot) { return clock(slot.start); });
    return start + " " + (daysTo(next.date) === 1 ? "Tomorrow" : weekday(next.date)) + " has " + (slots.length < 4 ? listed(slots) : slots.length + ", from " + slots[0] + " to " + slots[slots.length - 1]) + ".";
  }

  function paintFailure() {
    const again = make("button", "Try again", "btn quiet");
    again.type = "button";
    again.addEventListener("click", function () { failures += 1; loadTimes(true); });
    paintNone("We couldn't load the times.", again);
  }

  /* Under each name: when that person is next free. */
  function paintWho(turn) {
    const p = plan();
    all("#who input").forEach(async function (input) {
      const label = input.closest("label"), small = label.querySelector("small");
      const only = p.service.resources;
      label.hidden = !!input.value && !!only && !only.includes(input.value);
      if (label.hidden || isOffline()) return put(small, "");
      const answer = await ask.next({ lines: p.lines, resourceId: input.value || undefined, scan: 30, count: 1 });
      if (turn !== times.turn) return;
      const slot = answer.ok && answer.slots[0];
      put(small, !slot ? (answer.ok ? "Fully booked" : "") : isSoon(dateOf(slot.start)) ? shortWhen(slot.start) : "from " + monthDay(dateOf(slot.start)));
    });
  }

  async function pickSlot(slot) {
    const isSame = choice.slot && choice.slot.start === slot.start;
    const left = leaveCard();
    choice.slot = isSame ? null : { start: slot.start, end: slot.end, resourceId: slot.resourceId, date: slot.date || dateOf(slot.start) };
    choice.wait = null;
    openSheet();
    trouble("");
    refuse(null);
    render();
    // With a card on file the next press books. So the sheet, with what they agree to, comes to them.
    if (choice.slot && me && me.card && !choice.otherCard && getComputedStyle($("bar")).display !== "none") $("hold").scrollIntoView();
    if (await left) loadTimes(true);
  }

  /* The length or the person changed after a time was chosen. The time stays when it still fits. */
  async function keepSlot() {
    const slot = choice.slot;
    if (!slot) return;
    const p = plan(), key = JSON.stringify([p.lines, choice.who]);
    const answer = await ask.slots(query({ date: slot.date, resourceId: choice.who || slot.resourceId }));
    if (choice.slot !== slot || key !== JSON.stringify([plan().lines, choice.who]) || !answer.ok) return;
    const same = answer.slots.find(function (one) { return one.start === slot.start; });
    if (same) {
      choice.slot = Object.assign({ date: slot.date }, same);
    } else {
      choice.slot = null;
      const isBusy = choice.who && choice.who !== slot.resourceId;
      trouble(isBusy ? person(choice.who).name + " isn't free at " + clock(slot.start) + ". Pick a new time." : "A " + p.minutes + " doesn't fit at " + clock(slot.start) + ". Pick a new time.");
    }
    render();
  }

  function trouble(words) {
    const box = $("trouble");
    box.hidden = !words;
    box.replaceChildren.apply(box, words ? [make("p", words)] : []);
  }

  /* ---------- 6. what people press ---------- */

  async function changed() {
    // The time that was held for the old choice goes back first. Otherwise it would stand in its own way.
    const left = leaveCard();
    choice.wait = null;
    sheet.isOld = sheet.step === "done";
    trouble("");
    refuse(null);
    render();
    save();
    const wasHeld = await left;
    loadTimes(wasHeld);
    keepSlot();
  }

  function mark(id, brush) {
    const before = plan().id;
    const isOff = !brush || choice.marks[id] === brush;
    if (isOff) delete choice.marks[id]; else choice.marks[id] = brush;
    choice.other = null;
    // A longer session somebody chose stays. A shorter one gives way: the new mark may need the time.
    const p = plan();
    if (choice.length && service(choice.length).minutes < service(p.asked).minutes) choice.length = null;
    changed();
    const after = plan();
    say(nameOf(id) + (isOff ? " cleared." : " marked " + brush + ".") + (after.id === before ? "" : " Now " + after.minutes + " minutes, " + core.money(after.cents) + "."));
  }

  function say(words) { put($("status"), words); }

  function pickBrush(id) {
    choice.brush = id;
    all("#key input").forEach(function (input) { input.checked = input.value === id; });
    say(markOf(id).says);
    save();
  }

  let turning = null;

  /* Turned over: squeezed to a line, the other side opens from it. The buttons answer at once, and a second tap takes over. */
  function turn(side) {
    if (side === choice.side) return;
    choice.side = side;
    save();
    all("[data-turn]").forEach(function (button) { button.setAttribute("aria-pressed", String(button.dataset.turn === side)); });
    if (turning) turning.cancel();
    const swap = function () {
      $("figures").dataset.side = side;
      bodies[side].fit();
      return $("figure-" + side).querySelector(".body-box");
    };
    const from = $("figure-" + $("figures").dataset.side).querySelector(".body-box");
    if (window.CoreKit.still() || !from.animate || !from.clientWidth) { swap(); return; }
    turning = from.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: 110, easing: "cubic-bezier(.5, 0, .9, .5)" });
    turning.onfinish = function () {
      turning = swap().animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 130, easing: "cubic-bezier(.1, .5, .4, 1)" });
    };
    turning.oncancel = function () { if (choice.side === side) swap(); };
  }

  /* A finger on the body presses at once, where it is, and the lines follow it from part to part. The mark is made where it
     lets go; let go beside the body and nothing is marked. Scrolling with a thumb on the body lets go by itself.
     A mouse that only passes over presses very lightly. */
  function listenToBody() {
    FIGURE.views.forEach(function (view) {
      const shapes = $("figure-" + view.id).querySelector(".shapes"), body = bodies[view.id];
      let isDown = false, held = null;
      const partAt = function (event) {
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        const part = hit && shapes.contains(hit) && hit.closest("[data-part]");
        return part ? part.dataset.part : null;
      };
      const press = function (event, part, share) {
        const box = shapes.getBoundingClientRect(), k = 390 / box.width;
        body.press(part, (event.clientX - box.left) * k, (event.clientY - box.top) * k, choice.brush, share);
      };
      const follow = function (event) {
        const part = partAt(event);
        if (isDown) held = part;
        if (part && isDown) press(event, part, 0.75);
        else if (part && event.pointerType === "mouse" && !choice.marks[part]) press(event, part, 0.3);
        else body.release();
      };
      const letGo = function () { isDown = false; held = null; body.release(); };
      shapes.addEventListener("pointerdown", function (event) {
        if (event.button || !event.isPrimary) return letGo();
        isDown = true;
        follow(event);
      });
      shapes.addEventListener("pointermove", follow);
      shapes.addEventListener("pointerup", function () {
        const part = held;
        letGo();
        if (part) mark(part, choice.brush);
      });
      shapes.addEventListener("pointercancel", letGo);
      shapes.addEventListener("pointerleave", letGo);
    });
  }

  function listen() {
    listenToBody();
    all("#key input").forEach(function (input) { input.addEventListener("change", function () { pickBrush(input.value); }); });
    all("[data-name]").forEach(function (button) {
      button.addEventListener("click", function () { mark(button.dataset.name, choice.brush); });
      button.addEventListener("keydown", function (event) {
        if ((event.key === "Delete" || event.key === "Backspace") && choice.marks[button.dataset.name]) { event.preventDefault(); mark(button.dataset.name, null); }
      });
    });
    $("chart").addEventListener("keydown", function (event) {
      const brush = !event.ctrlKey && !event.metaKey && !event.altKey && FIGURE.marks[Number(event.key) - 1];
      if (brush) pickBrush(brush.id);
    });
    all("[data-turn]").forEach(function (button) { button.addEventListener("click", function () { turn(button.dataset.turn); }); });
    $("clear").addEventListener("click", function () {
      choice.marks = {};
      choice.length = null;
      $("left-on").hidden = true;
      changed();
      say("All marks cleared.");
      $("key").querySelector("input:checked").focus();
    });

    all("#lengths input").forEach(function (input) { input.addEventListener("change", function () { choice.length = input.value; changed(); }); });
    all("#adds input").forEach(function (input) {
      input.addEventListener("change", function () { choice.adds = all("#adds input:checked").map(function (one) { return one.value; }); changed(); });
    });
    $("note").addEventListener("input", function () {
      choice.note = $("note").value;
      const left = 140 - choice.note.length;
      put($("note-left"), left > 40 ? "Your therapist reads this before you come." : left + " letters left.");
    });
    $("use-map").addEventListener("click", function () { choice.other = null; changed(); $("lengths").querySelector("input:checked").focus(); });
    // Without a script a price leads to the phone number. With one it leads to the times.
    all("[data-length], [data-other]").forEach(function (link) { link.setAttribute("href", "#times"); });
    all("[data-length]").forEach(function (link) { link.addEventListener("click", function () { choice.other = null; choice.length = link.dataset.length; changed(); }); });
    all("[data-other]").forEach(function (link) {
      link.addEventListener("click", function () {
        choice.other = link.dataset.other;
        const only = service(choice.other).resources;
        if (choice.who && only && !only.includes(choice.who)) choice.who = "";
        changed();
      });
    });
    all("[data-who]").forEach(function (link) { link.addEventListener("click", function () { pickWho(link.dataset.who); }); });
    all("#who input").forEach(function (input) { input.addEventListener("change", function () { pickWho(input.value); }); });
    $("more").addEventListener("click", function () {
      const before = shownDays().length;
      times.showing += 3;
      paintDays();
      const turnNow = times.turn;
      fillDays(function () { return turnNow !== times.turn; });
      const first = $("days").children[before];
      if (first) { first.firstChild.tabIndex = -1; first.firstChild.focus({ preventScroll: true }); }
    });

    $("bar-go").addEventListener("click", function () {
      if (!choice.slot) return $("times").scrollIntoView();
      // Never straight to booking: the terms are in the sheet, right above the button that agrees to them.
      const empty = !me && [$("name"), $("email")].find(function (input) { return !input.value.trim(); });
      $("hold").scrollIntoView();
      (empty || $("commit")).focus({ preventScroll: true });
    });
    $("hold").addEventListener("submit", function (event) { event.preventDefault(); hold(); });
    ["name", "email"].forEach(function (id) {
      $(id).addEventListener("input", function () { choice[id] = $(id).value; if ($(id).getAttribute("aria-invalid")) check(id); });
    });
    $("go-back").addEventListener("click", function () { if (!sheet.busy) history.back(); });
    $("other-card").addEventListener("click", function () { choice.otherCard = !choice.otherCard; refuse(null); render(); });
    window.addEventListener("popstate", async function (event) {
      if (sheet.step !== "card" || sheet.busy || !(event.state || {}).beforeCard) return;
      const left = leaveCard();
      refuse(null);
      render();
      $("commit").focus({ preventScroll: true });
      await left;
    });
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (seen) { isCommitSeen = seen[seen.length - 1].isIntersecting; paintBarAway(); }).observe($("commit"));
    }
    ["online", "offline"].forEach(function (name) { window.addEventListener(name, paintLine); });
  }

  function pickWho(id) {
    choice.who = id;
    const only = plan().service.resources;
    if (id && only && !only.includes(id)) choice.other = null;
    changed();
  }

  function paintLine() {
    $("offline").hidden = !isOffline();
    render();
    if (!isOffline()) loadTimes(true);
  }

  /* ---------- 7. the hand-over ---------- */

  function check(id) {
    const value = $(id).value.trim(), wrong = $(id + "-wrong");
    const words = id === "name" ? (value ? "" : "Who is it for?") : /^\S+@\S+\.\S{2,}$/.test(value) ? "" : value ? "That email looks unfinished." : "We send the details there.";
    put(wrong, words);
    wrong.hidden = !words;
    if (words) { $(id).setAttribute("aria-invalid", "true"); $(id).setAttribute("aria-describedby", wrong.id); }
    else { $(id).removeAttribute("aria-invalid"); $(id).removeAttribute("aria-describedby"); }
    return !words;
  }

  let attempt = { of: "", idem: "" };

  function openSheet() {
    if (sheet.step === "done") sheet.step = "form";
  }

  /* One press at a time. The button says what it is doing and keeps its place. */
  async function working(words, task) {
    sheet.busy = true;
    $("commit").setAttribute("aria-disabled", "true");
    put($("commit"), words);
    let answer;
    try {
      answer = await task();
    } catch (error) {
      answer = null;
    }
    sheet.busy = false;
    $("commit").removeAttribute("aria-disabled");
    return answer || { ok: false, error: { code: "server", message: "We couldn't reach the studio. Try again, or call " + core.shop.phoneLabel + "." } };
  }

  async function hold() {
    if (sheet.busy) return;
    if (isOffline()) return refuse({ code: "offline" });
    if (sheet.step === "card") return saveCard();
    const bad = me ? [] : ["name", "email"].filter(function (id) { return !check(id); });
    if (bad.length) return $(bad[0]).focus();
    refuse(null);
    const p = plan(), slot = choice.slot, answers = {};
    const client = me ? undefined : { name: choice.name.trim(), email: choice.email.trim() };
    if (!me) core.remember("me", $("keep-me").checked ? client : null, { personal: true });
    if (choice.wait) return joinList(p, client);
    if (!choice.other && p.ids.length) answers.map = Object.assign({}, choice.marks);
    if (choice.note.trim()) answers.note = choice.note.trim();
    const request = { lines: p.lines, slot: { start: slot.start, resourceId: slot.resourceId }, client: client, answers: answers, agreed: true };
    if (me && me.card && !choice.otherCard) request.cardId = me.card.id;
    if (show === "taken") {
      const near = await core.next({ lines: p.lines, resourceId: slot.resourceId, scan: 7, count: 3 });
      return refuse({ code: "slot_taken", next: near.slots.filter(function (one) { return one.start !== slot.start; }) });
    }
    const answer = await working(request.cardId ? "Booking it" : "Holding it", function () { return core.book.start(once(request)); });
    if (!answer.ok) return refuse(answer.error);
    if (!answer.payment) return booked(answer.booking, answer.token);
    openCard(answer.payment, answer.token);
  }

  /* Sent twice it is still one booking. Something else is a new one. */
  function once(request) {
    const of = JSON.stringify(request);
    if (attempt.of !== of) attempt = { of: of, idem: core.idem() };
    return Object.assign({ idem: attempt.idem }, request);
  }

  /* ---- the card ---- */

  function openCard(payment, token) {
    Object.assign(sheet, { step: "card", token: token, until: core.time.now() + core.shop.booking.holdMinutes * 60000 });
    sessionStorage.setItem("rhomboid:held", token);
    history.replaceState({ beforeCard: true }, "");
    history.pushState({ card: true }, "");
    put($("until"), person(choice.slot.resourceId).name + "'s " + clock(choice.slot.start) + " is held for you until " + clock(sheet.until) + ".");
    window.CoreKit.swap(renderSheet).then(function () {
      if (sheet.step === "card") $("until").focus({ preventScroll: true });
    });
    showCard(payment, token);
  }

  async function showCard(payment, token) {
    const file = function (name) { return new URL("fonts/" + name + ".woff2", location.href).href; };
    const answer = await core.pay.mount($("card-step"), payment, {
      summary: false, keep: { token: token },
      fonts: [{ family: "Albert Sans", src: "url(" + file("albert-sans-latin-wght-normal") + ")", weight: "100 900" }],
      appearance: {
        theme: "flat",
        variables: { fontFamily: "Albert Sans, Arial, sans-serif", fontSizeBase: "17px", borderRadius: "0px", colorPrimary: "#1B1D1F", colorText: "#1B1D1F", colorTextSecondary: "#33403A", colorBackground: "#FBFCFD", colorDanger: "#8F1B15" },
        rules: { ".Input": { border: "1.5px solid #1B1D1F" }, ".Tab": { border: "1.5px solid #1B1D1F" }, ".Tab--selected": { backgroundColor: "#1B1D1F", color: "#FBFCFD" }, ".Input:focus": { outline: "3px solid #1B1D1F" } }
      }
    });
    if (sheet.step !== "card" || sheet.token !== token || answer.ok) return;
    const again = make("button", "Load it again", "btn quiet");
    again.type = "button";
    again.addEventListener("click", function () { refuse(null); showCard(payment, token); });
    refuse(answer.error);
    $("next-step").append(again);
  }

  async function saveCard() {
    refuse(null);
    const answer = await working("Saving the card", function () { return core.pay.confirm(); });
    if (answer.ok) return booked(answer.booking, sheet.token, answer);
    if (!answer.error.final && !["slot_taken", "expired", "not_found", "conflict"].includes(answer.error.code)) return refuse(answer.error);
    // Over: the time went to someone else, or the ten minutes did. The form is back, with everything still in it.
    await leaveCard();
    render();
    refuse(Object.assign({ next: answer.next }, answer.error));
  }

  /* Out of the card step without a card: the held time is free again at once, for them and for everyone else.
     Resolves to true when there was one. */
  async function leaveCard() {
    if (sheet.step !== "card") return false;
    const token = sheet.token;
    core.pay.unmount();
    Object.assign(sheet, { step: "form", token: null });
    attempt = { of: "", idem: "" };
    await letGo(token);
    return true;
  }

  async function letGo(token) {
    sessionStorage.removeItem("rhomboid:held");
    try { await core.manage.cancel(token); } catch (error) { /* it lapses by itself in ten minutes */ }
  }

  /* ---- done ---- */

  function booked(booking, token, answer) {
    const p = plan(), slot = choice.slot || { start: booking.start, resourceId: booking.resourceId };
    const isWaiting = !!answer && answer.status === "processing";
    const who = person(slot.resourceId).name;
    const map = !choice.other && window.smallMap(QUESTION, choice.marks);
    const box = finish(isWaiting ? "Almost booked." : "Booked.", sentence(p, slot) + (map ? " " + who + " sees your chart before you come." : ""));
    box.append(make("p", isWaiting ? "Your bank is still checking the card. We email you when it is done." : "Come five minutes early. You pay after the session."));
    const page = token && core.shop.links.manage + "#m=" + encodeURIComponent(token), row = make("ul", "", "done-links");
    const add = function (words, href, more) {
      const link = Object.assign(make("a", words, "link"), { href: href }, more), item = make("li");
      item.append(link);
      row.append(item);
    };
    if (booking && booking.ref && !isWaiting) {
      box.append(Object.assign(make("a", "Add to calendar", "btn"), { href: core.ics(booking), download: "rhomboid-" + booking.ref + ".ics" }));
    }
    if (page && !isWaiting) {
      add("Move this booking", page.replace("#", "?do=move#"));
      add("Cancel this booking", page.replace("#", "?do=cancel#"));
    }
    add("Get directions", core.shop.mapsUrl, { target: "_blank", rel: "noopener" });
    box.append(row);
    if (map) box.append(map);
    box.append(theLink(page, "Open your booking"));
    sessionStorage.removeItem("rhomboid:held");
    // Nothing of this session is left for the next one, except where it hurts.
    attempt = { of: "", idem: "" };
    Object.assign(choice, { slot: null, length: null, other: null, adds: [], note: "", otherCard: false });
    $("note").value = "";
    showDone();
  }

  async function joinList(p, client) {
    const wait = choice.wait;
    const request = { lines: p.lines, date: wait.date, until: wait.until, resourceId: choice.who || undefined, client: client };
    const answer = await working("One moment", function () { return core.wait.join(once(request)); });
    if (!answer.ok) return refuse(answer.error);
    attempt = { of: "", idem: "" };
    const box = finish("You're on the list.", $("summary").textContent + " Whoever books it first gets it.");
    box.append(theLink(answer.token && core.shop.links.manage + "#w=" + encodeURIComponent(answer.token), "See your place, or leave the list"));
    choice.wait = null;
    showDone();
  }

  function finish(title, words) {
    const box = $("done"), head = make("h3", title);
    head.id = "done-head";
    head.tabIndex = -1;
    box.replaceChildren(head, make("p", words, "summary"));
    return box;
  }

  /* Where the emailed link leads. A demo sends no email, so it hands the link over here. */
  function theLink(href, words) {
    const box = make("p", "", "by-mail");
    if (core.mode === "live") {
      box.textContent = "The link to see it again is on its way to " + (me ? me.email : choice.email.trim()) + ".";
      return box;
    }
    box.textContent = core.previewLine() + " In the real one a link comes by email. Open it here: ";
    if (href) box.append(Object.assign(make("a", words), { href: href }));
    return box;
  }

  function showDone() {
    core.pay.unmount();
    Object.assign(sheet, { step: "done", token: null, isOld: false });
    window.CoreKit.swap(renderSheet).then(function () { $("done-head").focus({ preventScroll: true }); });
    save();
    loadTimes(true);
    takeAccount();
  }

  /* ---- no ---- */

  /* The words come out of the button, on a line. A time that is gone brings the next ones as buttons. */
  async function refuse(error) {
    const wrong = $("hold-wrong"), step = $("next-step");
    wrong.hidden = !error;
    step.replaceChildren();
    if (!error) return put(wrong, "");
    const slot = choice.slot, code = error.code;
    if (code === "sign_in") me = null;
    render();
    if (code === "conflict") attempt = { of: "", idem: "" };
    let next = error.next || error.slots || [];
    if (!next.length && slot && GONE.includes(code)) {
      const found = await core.next({ lines: plan().lines, resourceId: choice.who || undefined, scan: 14, count: 3 });
      next = (found.ok && found.slots) || [];
    }
    next = next.filter(function (one) { return !slot || one.start !== slot.start || one.resourceId !== slot.resourceId; }).slice(0, 3);
    const inShort = function (one) { return slot && dateOf(one.start) === slot.date ? clock(one.start) : shortWhen(one.start); };
    const near = next.length ? " The nearest " + (next.length > 1 ? "are " : "is ") + listed(next.map(inShort)) + "." : " Pick a new time.";
    put(wrong, !slot ? error.message : code === "slot_taken" || code === "sold_out" ? clock(slot.start) + " just went." + near : GONE.includes(code) ? error.message + near : inOurWords(error));
    wrong.scrollIntoView({ block: "center" });
    const row = make("div", "", "near");
    next.forEach(function (one) {
      const button = make("button", inShort(one), "btn quiet");
      button.type = "button";
      button.addEventListener("click", function () { choice.slot = null; pickSlot(one); loadTimes(true); $("commit").focus(); });
      row.append(button);
    });
    if (code === "rate_limited" || code === "not_allowed") row.append(callUs());
    if (row.childNodes.length) step.append(row);
    if (slot && GONE.includes(code)) loadTimes(true);
  }

  const GONE = ["slot_taken", "sold_out", "closed", "too_soon", "too_far"];

  function inOurWords(error) {
    const slot = choice.slot, held = person(slot.resourceId).name + "'s " + clock(slot.start);
    if (error.code === "offline") return "You're offline. Your marks are kept on this phone. Booking needs a connection.";
    if (error.code === "expired" || error.code === "not_found") return "The ten minutes ran out, so " + held + " is open to everyone again. Nothing was charged. Hold it once more if you still want it.";
    if (error.code === "payment_failed" && sheet.step === "card") {
      const left = Math.max(1, Math.floor((sheet.until - core.time.now()) / 60000));
      return "The bank didn't accept that card. Nothing was charged, and " + held + " is still held for " + left + (left === 1 ? " minute" : " minutes") + ". Try another card.";
    }
    return error.message;
  }

  /* Back from a bank's own page, which a few cards ask for. */
  async function afterBank(result) {
    const token = (result.kept || {}).token;
    const now = token ? await core.manage.get(token) : { ok: false };
    if (now.ok) takeBooking(now.booking);
    if (result.ok) return booked(result.booking || now.booking, token, result);
    if (result.payment && now.ok) openCard(result.payment, token);
    if (choice.slot) refuse(result.error); else trouble(result.error.message);
  }

  /* The choice, read back from a booking. */
  function takeBooking(booking) {
    takeLines(booking.lines);
    choice.slot = { start: booking.start, end: booking.end, resourceId: booking.resourceId, date: dateOf(booking.start) };
    choice.name = (booking.contact || {}).name || "";
    choice.email = (booking.contact || {}).email || "";
  }

  function takeLines(lines) {
    const line = lines[0], one = line && service(line.id);
    if (!one) return;
    choice.other = one.options.length ? null : one.id;
    choice.length = choice.other ? null : one.id;
    choice.adds = (line.options || []).map(function (option) { return option.id || option; });
  }

  /* ---------- 8. what stays on this phone, and who is signed in ---------- */

  function save() {
    const has = Object.keys(choice.marks).length;
    // Signed in, an empty chart is worth keeping too: it was cleared, so the marks of the last visit stay away.
    core.remember("map", has || core.account.signedIn() ? { at: core.time.now(), marks: choice.marks } : null);
    core.remember("chart", { side: choice.side, brush: choice.brush });
  }

  /* Only parts and pressures the chart still has. */
  function known(marks) {
    const out = {};
    PARTS.forEach(function (part) { if (marks && markOf(marks[part.id])) out[part.id] = marks[part.id]; });
    return out;
  }

  function takeMarks(marks, at) {
    choice.marks = known(marks);
    const date = dateOf(at);
    if (!Object.keys(choice.marks).length || date === core.time.today()) return;
    put($("left-on"), "Marked as you left it on " + monthDay(date) + ".");
    $("left-on").hidden = false;
  }

  function takeKept() {
    const map = core.recall("map"), chart = core.recall("chart");
    if (chart && markOf(chart.brush)) choice.brush = chart.brush;
    if (chart && bodies[chart.side]) choice.side = chart.side;
    if (!map) return;
    if (core.time.now() - map.at > RULE.keepDays * DAY) core.remember("map", null);
    else takeMarks(map.marks, map.at);
  }

  /* What somebody asked not to touch stays marked from visit to visit, and says so. */
  function sayAvoided() {
    const names = PARTS.filter(function (part) { return choice.marks[part.id] === "avoid"; }).map(function (part) { return part.name; });
    if (names.length && !$("left-on").hidden) say(listed(names.map(function (name, i) { return i ? name.toLowerCase() : name; })) + " on avoid, kept from last time. Tap to clear.");
  }

  /* Signed in: who they are, their card, and the last map they booked with, unless this phone has a newer one. */
  async function takeAccount() {
    all("[data-account]").forEach(function (link) { put(link, core.account.signedIn() ? "My visits" : "Sign in"); });
    if (!core.account.signedIn()) {
      if (me) { me = null; render(); }
      return;
    }
    const answer = await core.account.me();
    if (!answer.ok) return;
    me = { name: answer.client.name, email: answer.client.email, card: answer.cards.filter(function (card) { return !card.expired; })[0] || null };
    const mine = answer.upcoming.concat(answer.past).filter(function (one) { return one.answers && one.answers.map && one.status !== "cancelled"; })
      .sort(function (a, b) { return b.start - a.start; })[0];
    const isFresh = !core.recall("map");
    if (mine && isFresh) takeMarks(mine.answers.map, Math.min(mine.start, core.time.now()));
    render();
    sayAvoided();
    if (mine && isFresh) { loadTimes(); keepSlot(); }
  }

  /* "Book again" and a free time from the waiting list come from the account page and wait on this device. */
  function takeAgain() {
    const again = core.recall("again");
    if (!again) return;
    core.remember("again", null);
    takeLines(again.lines || []);
    if (again.who && person(again.who)) choice.who = again.who;
    if (again.slot) choice.slot = Object.assign({ date: dateOf(again.slot.start) }, again.slot);
  }

  function takeMe() {
    const kept = core.recall("me");
    if (!kept) return;
    ["name", "email"].forEach(function (id) { choice[id] = $(id).value = kept[id] || ""; });
    $("keep-me").checked = true;
  }

  /* The page was loaded again in the middle of the card step: the time it held must not stand in the way. */
  async function takeHeld() {
    const token = sessionStorage.getItem("rhomboid:held"), entry = performance.getEntriesByType("navigation")[0];
    if (token && entry && entry.type === "reload") {
      await letGo(token);
      loadTimes(true);
    }
  }

  /* ---------- 9. start ---------- */

  buildFigures();
  takeKept();
  takeAgain();
  takeMe();
  say(markOf(choice.brush).says);
  sayAvoided();
  paintFacts();
  $("offline").hidden = !isOffline();
  listen();
  render();
  loadTimes();
  core.on("catalog", function () { paintFacts(); render(); loadTimes(true); });
  core.on("account", takeAccount);
  core.on("booking", function (event) { if (event.elsewhere) loadTimes(true); });
  core.ready().then(async function () {
    const back = await core.pay.resume();
    if (back) await afterBank(back); else await takeHeld();
    await takeAccount();
  }).catch(paintFailure);
})();
