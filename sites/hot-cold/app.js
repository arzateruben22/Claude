/* The session board.

   shop.js holds the facts and the core holds the places. Here is what a visitor does with them: pick a day, open a
   session, say how many, and go to the payment step. All of that lives in one object, `choice`. Everything on the
   page is drawn from it again after each tap, so nothing of an earlier choice can stay behind.

   The booking itself starts in startBooking(order), and a pack or a plan in startPurchase(order). */
(function () {
  "use strict";

  const SHOP = window.SHOP;
  const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 1440;
  const SHOWN = 7;                 // days on the board
  const FEW = 5;                   // with fewer sessions than this left today, tomorrow follows underneath
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const ORDER = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];
  const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

  // A demo can be looked at in every state: ?at=21:30 sets the clock, ?look= sets the board. See README.md.
  const asked = new URLSearchParams(SHOP.demo ? location.search : "");
  const look = asked.get("look") || "";
  const core = Core.init(SHOP, clockFor(asked.get("at")));
  const Kit = window.CoreKit;
  const byId = (id) => document.getElementById(id);
  const wide = matchMedia("(min-width: 68.75rem)");

  const choice = { day: null, start: null, want: 1, robe: false, code: "", pay: "card" };
  const board = new Map();         // date -> { state: "asking" | "known" | "failed", left: Map(start -> places) }
  const wallet = { signedIn: false, credits: 0, plan: false, name: "", email: "", booked: new Map() };
  let today = core.time.today();
  let isOnline = navigator.onLine !== false && look !== "offline";
  let justFilled = false;          // the open session lost its last place while it was open
  let sending = false;
  let done = null;                 // the session that has just been booked here

  function clockFor(hhmm) {
    const at = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
    if (!at) return undefined;
    const E = window.CoreEngine;
    const shift = E.time.toMs(E.time.today(SHOP.tz, Date.now()), at[1] * 60 + Number(at[2]), SHOP.tz) - Date.now();
    return { now: () => Date.now() + shift };
  }

  function start() {
    choice.day = today;
    buildWall();
    wire();
    paintFacts();
    paintPhotos();
    paint();
    document.documentElement.classList.add("on");
    core.ready().then(() => window.RoundsSample && RoundsSample.fill(core)).catch(() => {}).then(askAll);
    core.on("catalog", () => { paintFacts(); paint(); });
    core.on("booking", askAll);
    core.on("account", readWallet);
    readWallet();
    // The places are asked for again once a minute and when somebody comes back to the page.
    setInterval(() => { if (!document.hidden) askAll(); }, MINUTE);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) askAll(); });
  }

  /* ---------- what the shop sells and when ---------- */

  function session() { return core.shop.services.find((one) => one.id === "session"); }
  function minuteOf(hhmm) { const at = String(hhmm).split(":"); return typeof hhmm === "number" ? hhmm : at[0] * 60 + Number(at[1]); }
  function dowOf(date) { return new Date(date + "T12:00:00Z").getUTCDay(); }
  function money(cents) { return core.money(cents); }
  function clock(ms) { return core.time.label(ms, "time"); }
  function lower(word) { return word.toLowerCase(); }
  function many(n) { return n === 1 ? "1 place" : n + " places"; }

  function isShut(date) { return (look === "closed" && date === core.time.addDays(today, 1)) || !window.CoreEngine.hoursOn(core.shop, date).length; }

  /* Every start of one weekday, first to last: { minute, kind, priceCents }. */
  function startsOn(dow) {
    const service = session(), out = [];
    service.schedule.forEach((row) => {
      if (row.days.includes(dow)) row.starts.forEach((at) => out.push({ minute: minuteOf(at), kind: row.label || "", priceCents: row.priceCents == null ? service.priceCents : row.priceCents }));
    });
    return out.sort((a, b) => a.minute - b.minute);
  }

  /* The sessions of one date with what is known about their places. `left` is null while it is not known. */
  function sessionsOn(date) {
    if (isShut(date)) return [];
    const known = board.get(date);
    return startsOn(dowOf(date)).map((one) => {
      const at = core.time.toMs(date, one.minute);
      const left = known && known.left.has(at) ? known.left.get(at) : null;
      return Object.assign({ date, start: at, left, isOver: at <= core.time.now(), mine: wallet.booked.get(at) || 0 }, one);
    });
  }

  function week() { return Array.from({ length: SHOWN }, (none, i) => core.time.addDays(today, i)); }
  function ahead(dates) { return dates.flatMap(sessionsOn).filter((one) => !one.isOver); }
  function nextWithRoom(after, places) { return ahead(week()).find((one) => one.left >= (places || 1) && one.left > 0 && one.start > (after || 0)) || null; }
  function chosen() { return choice.start === null ? null : ahead(week()).find((one) => one.start === choice.start) || null; }

  /* The number of people asked for is kept from session to session, and never above the places there are. */
  function partyFor(one) {
    const most = Math.min(session().qty.max, one.left === null ? session().qty.max : one.left);
    return Math.max(1, Math.min(choice.want, most));
  }

  /* "today", "tomorrow", "Thursday" */
  function dayWord(date) {
    return date === today ? "today" : date === core.time.addDays(today, 1) ? "tomorrow" : DAYS[dowOf(date)];
  }
  function longDate(date) { const at = date.split("-").map(Number); return MONTHS[at[1] - 1] + " " + at[2]; }
  function shortDate(date) { const at = date.split("-").map(Number); return DAYS[dowOf(date)].slice(0, 3) + " " + MONTHS[at[1] - 1].slice(0, 3) + " " + at[2]; }
  function whenWords(one) { return one.date === choice.day && !wide.matches ? clock(one.start) : one.date === today ? clock(one.start) + " today" : clock(one.start) + (dayWord(one.date) === "tomorrow" ? " tomorrow" : " on " + DAYS[dowOf(one.date)]); }

  /* ---------- the places ---------- */

  async function askAll() {
    const now = core.time.today();
    if (now !== today) { today = now; if (choice.day < today) choice.day = today; }
    await Promise.all(week().map(ask));
    const one = chosen();
    if (!one && choice.start !== null) choice.start = null;           // it has begun
    if (one && one.left === 0 && !done) justFilled = true;
    paint();
  }

  async function ask(date) {
    if (!board.has(date)) board.set(date, { state: "asking", left: new Map() });
    if (isShut(date) || look === "loading") return;
    const answer = look === "error" ? { ok: false } : await core.slots({ lines: [{ id: "session", qty: 1 }], date, all: true });
    const known = board.get(date);
    if (!answer.ok) { if (known.state === "asking") known.state = "failed"; return; }
    known.state = "known";
    known.left = new Map(answer.slots.map((slot) => [slot.start, pretend(date, slot.left)]));
  }

  function pretend(date, left) {
    if (look === "full" && date === today) return 0;
    if (look === "short") return Math.min(left, 2);
    return left;
  }

  /* A signed-in customer: what is left of a pack, the plan, and the sessions they have. */
  async function readWallet() {
    if (look === "credits" || look === "plan") Object.assign(wallet, { signedIn: true, credits: look === "credits" ? 5 : 0, plan: look === "plan", name: "Sample Guest", email: "guest@example.com" });
    else if (!core.account.signedIn()) Object.assign(wallet, { signedIn: false, credits: 0, plan: false, booked: new Map() });
    else {
      const me = await core.account.me();
      if (!me.ok) return;
      wallet.signedIn = true;
      wallet.name = me.client.name || "";
      wallet.email = me.client.email || "";
      wallet.credits = (me.credits || []).filter((one) => one.serviceId === "session").reduce((sum, one) => sum + (one.left || 0), 0);
      wallet.plan = !!me.plan && me.plan.status !== "ended" && me.plan.status !== "past_due";
      wallet.booked = new Map((me.upcoming || []).filter((one) => one.mode === "session").map((one) => [one.start, one.lines[0].qty]));
    }
    choice.pay = wallet.plan ? "plan" : wallet.credits ? "credits" : "card";
    paint();
  }

  /* On a plan one place a day is covered. A second session on the same day is paid. */
  function covered(one, places) {
    if (choice.pay === "credits") return Math.min(places, wallet.credits);
    if (choice.pay === "plan") return hasPlanOn(one) ? 1 : 0;
    return 0;
  }
  function hasPlanOn(one) { return wallet.plan && !Array.from(wallet.booked.keys()).some((at) => core.time.parts(at).date === one.date); }

  /* ---------- the total ---------- */

  function requestFor(one) {
    const line = { id: "session", qty: partyFor(one) };
    if (choice.robe) line.options = ["robe"];
    const request = { kind: "booking", lines: [line], slot: { start: one.start } };
    if (choice.code) request.code = choice.code;
    if (choice.pay !== "card") request.useCredit = true;
    return request;
  }

  /* What the button says. The core works it out again before anything is charged. */
  function totalFor(one) {
    const quote = core.local.quote(requestFor(one));
    if (!quote.ok) return { ok: false, error: quote.error };
    const places = partyFor(one), free = covered(one, places);
    return { ok: true, quote, free, cents: Math.max(0, quote.totalCents - free * one.priceCents) };
  }

  /* ---------- drawing ---------- */

  function make(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function put(node, text) { if (node.textContent !== text) node.textContent = text; }
  function show(node, text) { put(node, text || ""); node.hidden = !text; }

  /* Puts the children in this order and leaves alone what already stands right, so typing and motion go on. */
  function settle(parent, wanted) {
    wanted.forEach((node, i) => { if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] || null); });
    while (parent.children.length > wanted.length) parent.lastElementChild.remove();
  }

  function timeInto(place, ms) {
    const at = clock(ms).split(" "), parts = at[0].split(":");
    if (place.dataset.at === String(ms)) return;
    place.dataset.at = ms;
    const figures = make("b", "", parts[0]);
    figures.append(make("i", "", ":"), parts[1]);
    place.replaceChildren(figures, " ", make("small", "", at[1]));
  }

  function paint() {
    paintHead();
    if (wide.matches) paintWeek(); else paintDay();
    paintPanel();
  }

  function paintHead() {
    byId("offline").hidden = isOnline;
    show(byId("title-day"), choice.day === today ? "today" : DAYS[dowOf(choice.day)].slice(0, 3) + " " + Number(choice.day.slice(8)));
    put(byId("open-now"), openWords());
    const link = byId("sign-in");
    put(link, wallet.signedIn ? "My sessions" : "Sign in");
    byId("have-credits").hidden = byId("new-here").hidden = wallet.signedIn;    // who has a login has been here
    paintTabs();
  }

  function openWords() {
    const now = core.open(), left = ahead([today]), last = sessionsOn(today).pop();
    if (now.open && last) return ", open until " + clock(last.start + session().minutes * MINUTE) + ".";
    const first = left[0] || ahead(week())[0];
    return first ? ", closed now. First session " + dayWord(first.date) + ", " + clock(first.start) + "." : ", closed now.";
  }

  function paintTabs() {
    const tabs = byId("tabs");
    settle(tabs, week().map((date, i) => {
      const tab = tabs.children[i] || make("button", "tab");
      if (!tab.firstChild) { tab.type = "button"; tab.setAttribute("role", "tab"); tab.append(make("span"), make("b")); tab.setAttribute("aria-controls", "rows"); }
      const isOn = date === choice.day, shut = isShut(date);
      put(tab.firstChild, i ? DAYS[dowOf(date)].slice(0, 3) : "Today");
      put(tab.lastChild, String(Number(date.slice(8))));
      tab.dataset.date = date;
      tab.id = "tab-" + i;
      tab.setAttribute("aria-selected", isOn);
      tab.setAttribute("aria-label", (i ? DAYS[dowOf(date)] : "Today") + ", " + longDate(date) + (shut ? ", closed" : ""));
      tab.classList.toggle("is-shut", shut);
      tab.tabIndex = isOn ? 0 : -1;
      return tab;
    }));
  }

  /* ----- one day, as rows ----- */

  let rows = [];                   // { li, start }: kept and used again, so an orange run can move from day to day
  function paintDay() {
    const list = byId("rows"), day = choice.day, dayAfter = core.time.addDays(day, 1);
    const left = ahead([day]), nodes = [], sessions = [];
    const known = board.get(day);
    const between = (date) => make("li", "between", (date === core.time.addDays(today, 1) ? "Tomorrow, " : "") + shortDate(date));
    const add = (items) => items.forEach((one) => { sessions.push(one); nodes.push(one); });
    if (known && known.state === "failed") nodes.push(troubleNode());
    add(left);
    if (!left.length) {
      const first = ahead(week()).find((one) => one.date > day);
      const why = isShut(day) ? "Closed on " + DAYS[dowOf(day)] + ", " + longDate(day) + "." : "No sessions left today.";
      nodes.unshift(make("li", "note", why + (first ? " " + capital(dayWord(first.date)) + " starts at " + clock(first.start) + "." : "")));
      if (first) { nodes.push(between(first.date)); add(ahead([first.date])); }
    } else if (day === today && left.length < FEW && !isShut(dayAfter)) {
      nodes.push(between(dayAfter));
      add(ahead([dayAfter]));
    }
    const next = sessions.find((one) => one.left > 0);
    const spare = rows.filter((row) => !sessions.some((one) => one.start === row.start));
    const used = sessions.map((one, i) => {
      const row = rows.find((old) => old.start === one.start) || spare.shift() || { li: newRow() };
      row.start = one.start;
      paintRow(row.li, one, one === next, i);
      return row;
    });
    rows = used.concat(spare);
    settle(list, nodes.map((node) => node.nodeType ? node : used[sessions.indexOf(node)].li));
  }

  function capital(word) { return word.charAt(0).toUpperCase() + word.slice(1); }

  function troubleNode() {
    const node = make("li", "trouble", "We couldn't load " + (choice.day === today ? "today" : DAYS[dowOf(choice.day)]) + "'s places. ");
    const again = make("button", "", "Try again");
    again.type = "button";
    again.addEventListener("click", askAll);
    node.append(again);
    return node;
  }

  function newRow() {
    const li = make("li", "row"), hit = make("button", "hit"), when = make("span", "when"), strip = make("span", "strip");
    hit.type = "button";
    when.append(make("span", "time"), make("span", "kind"));
    strip.append(make("i", "run"), make("i", "mine"));
    hit.append(when, make("span", "count"), strip);
    li.append(hit);
    li.style.setProperty("--t", 0);
    return li;
  }

  function paintRow(li, one, isNext, i) {
    const hit = li.firstChild, when = hit.children[0], count = hit.children[1], strip = hit.children[2];
    const isOpen = one.start === choice.start;
    li.dataset.start = hit.dataset.start = one.start;
    li.classList.toggle("is-next", isNext && !isOpen);
    li.classList.toggle("is-open", isOpen);
    timeInto(when.firstChild, one.start);
    const word = isNext && !isOpen ? "Book" : one.kind, kind = when.lastChild, says = word + ", " + money(one.priceCents);
    if (kind.textContent !== says) kind.replaceChildren(word + ", ", make("b", "", money(one.priceCents)));
    paintCount(count, one, isOpen);
    paintStrip(strip, one, isOpen);
    li.style.setProperty("--i", i);
    hit.setAttribute("aria-expanded", isOpen);
    if (isOpen) hit.setAttribute("aria-controls", "panel"); else hit.removeAttribute("aria-controls");
    hit.setAttribute("aria-label", spoken(one, isNext));
  }

  function afterYou(one, isOpen) { return one.left === null ? null : isOpen && one.left > 0 && !done ? one.left - partyFor(one) : one.left; }

  function paintCount(count, one, isOpen) {
    const left = afterYou(one, isOpen);
    const says = one.mine ? "Yours" : left === null ? "" : one.left === 0 ? "Full" : left + " left";
    if (count.textContent === says) return;
    if (!one.mine && left !== null && one.left > 0) count.replaceChildren(make("b", "", String(left)), " left"); else count.textContent = says;
  }

  function paintStrip(strip, one, isOpen) {
    const all = session().capacity, taken = one.left === null ? 0 : all - one.left;
    const yours = one.mine || (isOpen && one.left > 0 ? partyFor(one) : 0);
    strip.classList.toggle("is-waiting", one.left === null);
    strip.style.setProperty("--t", taken);
    strip.style.setProperty("--q", yours);
    strip.style.setProperty("--from", one.mine ? all - taken : all - taken - yours);
    strip.lastChild.hidden = !yours;
  }

  function spoken(one, isNext) {
    const left = one.left === null ? "places not known yet" : one.left === 0 ? "full" : many(one.left) + " left";
    return clock(one.start) + ", " + lower(one.kind) + " session, " + one.priceCents / 100 + " dollars, " + left + "." + (one.mine ? " You have " + many(one.mine) + "." : "") + (isNext ? " Next with room. Book." : "");
  }

  /* ----- the week, as a grid ----- */

  let grid = null;                 // { key, lines: Map(minute -> { line, cells }) }
  let focused = null;              // the start that holds the one tab stop of the grid
  function paintWeek() {
    const place = byId("week"), dates = week(), all = dates.map(sessionsOn);
    const minutes = Array.from(new Set(dates.flatMap((date) => startsOn(dowOf(date)).map((one) => one.minute)))).sort((a, b) => a - b);
    const key = dates.join() + minutes.join() + dates.map(isShut).join();
    if (!grid || grid.key !== key) buildWeek(place, key, dates, minutes);
    const next = nextWithRoom();
    const canPick = all.flat().filter((one) => !one.isOver);
    if (!canPick.some((one) => one.start === focused)) focused = (next || canPick[0] || {}).start;
    all.forEach((sessions, column) => sessions.forEach((one) => paintCell(grid.lines.get(one.minute).cells[column], one, next && one.start === next.start)));
    grid.lines.forEach((line) => line.line.classList.toggle("is-open", !!line.line.querySelector(".is-chosen")));
    const trouble = Array.from(board.values()).some((one) => one.state === "failed");
    if (trouble !== !!place.querySelector(".trouble")) {
      if (!trouble) place.querySelector(".trouble").remove();
      else { const node = troubleNode(); const row = make("div", "trouble"); row.append("We couldn't load this week's places. ", node.lastChild); place.insertBefore(row, place.children[1]); }
    }
  }

  function buildWeek(place, key, dates, minutes) {
    const heads = make("div", "heads");
    heads.setAttribute("role", "row");
    heads.append(roleOf(make("span", "vh", "Start"), "columnheader"));
    dates.forEach((date, i) => {
      const head = roleOf(make("div", "head" + (i ? "" : " is-today"), DAYS[dowOf(date)].slice(0, 3) + " " + Number(date.slice(8))), "columnheader");
      head.style.gridColumn = i + 2;
      if (isShut(date)) head.append(make("small", "", ", closed"));
      heads.append(head);
    });
    grid = { key, lines: new Map() };
    document.body.append(byId("panel"));
    place.replaceChildren(heads);
    minutes.forEach((minute, i) => {
      const line = make("div", "line"), row = roleOf(make("div", "hours-row"), "row"), at = roleOf(make("div", "at time"), "rowheader");
      timeInto(at, core.time.toMs(today, minute));
      row.append(at);
      const cells = dates.map(() => { const cell = roleOf(make("div", "cell"), "gridcell"); cell.style.setProperty("--i", i); row.append(cell); return cell; });
      line.append(row);
      place.append(line);
      grid.lines.set(minute, { line, cells });
    });
  }

  function roleOf(node, role) { node.setAttribute("role", role); return node; }

  function paintCell(cell, one, isNext) {
    let slot = cell.firstChild;
    if (one.isOver) { if (slot) cell.replaceChildren(); cell.className = "cell"; return; }
    if (!slot) {
      slot = make("button", "slot");
      slot.type = "button";
      const strip = make("span", "strip");
      strip.append(make("i", "run"), make("i", "mine"));
      slot.append(make("span", "left"), strip);
      slot.style.setProperty("--t", 0);
      cell.append(slot);
    }
    const isOpen = one.start === choice.start, left = afterYou(one, isOpen), words = slot.firstChild;
    cell.classList.toggle("is-next", isNext && !isOpen);
    cell.classList.toggle("is-chosen", isOpen);
    const says = one.mine ? "Yours" : left === null ? "" : one.left === 0 ? "Full" : isOpen ? left + " left" : String(left);
    const full = says + (isNext && !isOpen ? "Book" : "");
    if (words.textContent !== full) { words.textContent = says; if (isNext && !isOpen) words.append(make("small", "", "Book")); }
    paintStrip(slot.lastChild, one, isOpen);
    slot.dataset.start = one.start;
    slot.tabIndex = one.start === focused ? 0 : -1;
    slot.setAttribute("aria-expanded", isOpen);
    slot.setAttribute("aria-label", DAYS[dowOf(one.date)] + " " + spoken(one, isNext));
  }

  /* ----- the open session ----- */

  function buildWall() {
    const wall = byId("wall"), NS = "http://www.w3.org/2000/svg";
    for (let i = 0; i < session().capacity; i += 1) {
      const door = make("span", "door"), inside = make("span", "inside"), svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 20 120");
      svg.setAttribute("preserveAspectRatio", "xMidYMin");
      const draw = (name, d) => { const path = document.createElementNS(NS, "path"); path.setAttribute("class", name); path.setAttribute("d", d); svg.append(path); };
      draw("towels", "M3 22.500h13v4.500H3zM4 28h13v4.500H4z");
      draw("shelf", "M0 33.500h20");
      draw("robe hook", "M10 33.500v7.500M5 43.500l5-3 5 3");
      draw("robe", "M7 42.500l3 1.500 3-1.500 3.500 3 1.500 28-3.200.5-.9-14 1.300 45H4.800L6.100 60l-.9 14-3.200-.5 1.500-28z");
      draw("robe seam", "M7.200 42.500l3.300 22.500 2.300-22.500M12.800 69.500l1 35M6 60l-.9 14M14 60l.9 14");
      draw("robe belt", "M5.900 65.500h8.300v3.500h-2v10.500h-1.800v-10.500h-.6v8h-1.800v-8H5.800z");
      inside.append(svg);
      door.append(inside, make("span", "leaf"));
      wall.append(door);
    }
  }

  function paintPanel() {
    const panel = byId("panel"), one = chosen();
    if (!one) { panel.hidden = true; if (panel.parentNode !== document.body) document.body.append(panel); return; }
    const place = wide.matches ? grid.lines.get(one.minute).line : rows.find((row) => row.start === one.start).li;
    if (panel.parentNode !== place) place.append(panel);
    panel.hidden = false;
    const isFull = one.left === 0 && !one.mine && !done;
    byId("choose").hidden = isFull;
    byId("full").hidden = !isFull;
    paintWall(one);
    put(byId("panel-title"), DAYS[dowOf(one.date)] + " " + clock(one.start) + ", " + lower(one.kind) + " session");
    if (isFull) return paintFull(one);

    byId("quiet").hidden = lower(one.kind) !== "quiet";
    const places = partyFor(one), most = session().qty.max, total = totalFor(one);
    put(byId("people"), String(places));
    byId("less").setAttribute("aria-disabled", places <= 1);
    byId("more").setAttribute("aria-disabled", places >= Math.min(most, one.left === null ? most : one.left));
    paintHint(one, places, most);
    byId("robe").checked = choice.robe;
    put(byId("robe-label"), "Add a robe, " + money(core.shop.options.find((option) => option.id === "robe").priceCents) + " each");
    paintWays(one, places);
    byId("fields").hidden = wallet.signedIn;
    paintCode(total);
    const book = byId("book");
    book.setAttribute("aria-disabled", !isOnline || sending || !total.ok || one.left === null);
    put(book, bookWords(one, places, total));
    put(byId("terms"), termsFor(one, places, total));
  }

  function bookWords(one, places, total) {
    if (!isOnline) return "Offline.";
    if (sending) return "One moment";
    const at = "Book " + clock(one.start);
    if (!total.ok) return at;
    if (total.cents === 0 && choice.pay === "credits") return at + " with " + total.free + (total.free === 1 ? " credit" : " credits");
    if (total.cents === 0 && choice.pay === "plan") return at + ", included";
    return at + ", " + money(total.cents);
  }

  /* Free until some hours before the start. Booked later than that, there are still a few minutes to change your mind. */
  function termsFor(one, places, total) {
    const policy = core.shop.policy, by = one.start - policy.cancelHours * HOUR;
    const it = places === 1 ? "your place" : "your places";
    if (by - core.time.now() > policy.graceMinutes * MINUTE) {
      const date = core.time.parts(by).date, word = dayWord(date);
      return "Free to cancel or move until " + clock(by) + (word === "today" || word === "tomorrow" ? " " : " on ") + word + ". After that there is no refund, but you can give " + it + " to someone else.";
    }
    return "This starts in less than " + policy.cancelHours + " hours. You can cancel free for " + policy.graceMinutes + " minutes after you book. After that there is no refund, but you can give " + it + " to someone else.";
  }

  function paintHint(one, places, most) {
    const hint = byId("hint");
    let words = "", call = false;
    if (one.left !== null && one.left < choice.want && one.left < most) {
      const other = nextWithRoom(one.start, choice.want);
      words = "Only " + many(one.left) + " left in this one. Book " + one.left + (other ? ", or try " + whenWords(other) + ", which has " + other.left + "." : ".");
    } else if (one.left === places) words = "That's every place left.";
    else if (places === most) { words = "Online we book up to " + most + ". Bigger group? "; call = true; }
    if (hint.textContent !== words + (call ? "Call us." : "")) {
      hint.textContent = words;
      if (call) { const link = make("a", "", "Call us."); link.href = "tel:" + core.shop.phone; hint.append(link); }
    }
    hint.hidden = !words;
  }

  function paintWays(one, places) {
    const box = byId("pay-ways"), ways = [];
    if (wallet.signedIn && (wallet.plan || wallet.credits)) {
      const card = core.local.quote(Object.assign(requestFor(one), { useCredit: false }));
      if (wallet.plan) ways.push(["plan", hasPlanOn(one) ? "Included in your plan" : "On your plan", planWords(one, places)]);
      if (wallet.credits) {
        const use = Math.min(places, wallet.credits), rest = wallet.credits - use;
        ways.push(["credits", "Use " + use + (use === 1 ? " credit" : " credits") + " (" + rest + " left after)", use < places ? "The other " + (places - use === 1 ? "place is " : places - use + " are ") + money((places - use) * one.priceCents) + "." : ""]);
      }
      ways.push(["card", "Pay " + money(card.ok ? card.totalCents : 0) + " now", ""]);
    }
    const key = JSON.stringify([ways, choice.pay]);
    box.hidden = !ways.length;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    const had = document.activeElement && document.activeElement.name === "pay";
    box.replaceChildren(box.firstElementChild, ...ways.map((way) => {
      const label = make("label", "way"), input = make("input"), words = make("span", "", way[1]);
      input.type = "radio"; input.name = "pay"; input.value = way[0]; input.checked = way[0] === choice.pay;
      if (way[2]) words.append(make("br"), make("small", "", way[2]));
      label.append(input, words);
      return label;
    }));
    if (had) box.querySelector("input:checked").focus();
  }

  function planWords(one, places) {
    if (!hasPlanOn(one)) return "Your plan covers one session a day. This one would be " + money(one.priceCents) + ".";
    if (places === 1) return "";
    return "Your place is included. " + (places === 2 ? "The second is " + money(one.priceCents) : "The other " + (places - 1) + " are " + money(one.priceCents) + " each") + ".";
  }

  function paintCode(total) {
    if (!choice.code) return show(byId("code-says"), "");
    if (total.ok && total.quote.discountCents) return show(byId("code-says"), choice.code + " takes " + money(total.quote.discountCents) + " off.");
    show(byId("code-says"), "That code isn't one of ours.");
  }

  function paintWall(one) {
    const wall = byId("wall"), all = session().capacity, taken = one.left === null ? 0 : all - one.left;
    const yours = done ? done.places : one.left > 0 ? partyFor(one) : one.mine;
    const run = done || one.mine ? taken - yours : taken;             // booked places are part of what is taken
    wall.classList.toggle("with-robes", choice.robe);
    Array.from(wall.children).forEach((door, i) => {
      const fromRight = all - 1 - i;
      const isMine = fromRight >= run && fromRight < run + yours;
      door.classList.toggle("is-taken", fromRight < run);
      door.classList.toggle("is-mine", isMine && !done && !one.mine);
      door.classList.toggle("is-paid", isMine && !!(done || one.mine));
    });
  }

  function paintFull(one) {
    const next = nextWithRoom(one.start) || nextWithRoom();
    put(byId("full-says"), (justFilled ? "That session just filled. " : "This one is full. ") + (next ? "The next one with room is " + whenWords(next) + "." : "Nothing else is open this week."));
    const button = byId("full-next");
    button.hidden = !next;
    if (next) { put(button, "Show " + whenWords(next)); button.dataset.start = next.start; }
    // The waiting list is for a day, so it is only offered when nothing else is open on it.
    const isDayFull = !ahead([one.date]).some((other) => other.left > 0);
    byId("wait-open").hidden = !isDayFull || !byId("wait-says").hidden;
  }

  /* ----- prices and hours in the words of the page ----- */

  function paintFacts() {
    const prices = session().schedule.map((row) => row.priceCents), low = Math.min(...prices), high = Math.max(...prices);
    const find = (list, id) => core.shop[list].find((one) => one.id === id);
    const five = find("packs", "five"), monthly = find("plans", "monthly");
    const facts = { low, high, five: five.priceCents, "five-each": five.priceCents / five.count, monthly: monthly.priceCents, robe: find("options", "robe").priceCents };
    document.querySelectorAll("[data-price]").forEach((node) => put(node, money(Math.round(facts[node.dataset.price]))));
    const pays = Math.ceil(monthly.priceCents / high);
    if (ORDER[pays]) put(document.querySelector("[data-text=pays-off]"), COUNT[pays] + " evenings cost " + money(pays * high) + ", so it pays from the " + ORDER[pays] + ".");
    paintHours();
  }

  function paintHours() {
    const dow = dowOf(today);
    byId("hours").replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map((day) => {
      const row = make("tr", day === dow ? "is-today" : ""), name = make("th", "", DAYS[day]), starts = startsOn(day);
      name.scope = "row";
      if (day === dow) name.append(make("span", "vh", ", today"));
      row.append(name);
      if (starts.length) row.append(...[starts[0], starts[starts.length - 1]].map((one) => make("td", "", clock(core.time.toMs(today, one.minute)))));
      else { const none = make("td", "", "Closed"); none.colSpan = 2; row.append(none); }
      return row;
    }));
    const shut = core.shop.closed.filter((date) => date >= today);
    show(byId("closed-days"), shut.length ? "Closed " + shut.map(longDate).join(" and ") + "." : "");
  }

  /* Real photos, once shop.js lists some. Until then there is nothing in their place. */
  function paintPhotos() {
    (SHOP.photos || []).forEach((photo) => {
      const image = make("img", "photo");
      Object.assign(image, { loading: "lazy", decoding: "async", width: photo.width, height: photo.height, alt: photo.alt || "", src: photo.src });
      document.querySelector(photo.place === "find" ? ".where" : ".rooms").append(image);
    });
  }

  /* ---------- moving: what stays goes from its old place to its new one, and can be cut short at any moment ---------- */

  let moving = [];
  const GLIDE = { duration: 260, easing: "cubic-bezier(.2, .8, .3, 1)" };

  function glide(node, dx, dy, sx, sy) {
    const from = "translate(" + dx + "px, " + dy + "px)" + (sx === undefined ? "" : " scale(" + sx + ", " + sy + ")");
    const run = node.animate([{ transform: from }, { transform: "none" }], GLIDE);
    moving.push(run);
  }

  function stripOf(startAt) {
    const slot = document.querySelector((wide.matches ? ".slot" : ".hit") + "[data-start='" + startAt + "']");
    return slot && slot.querySelector(".strip");
  }
  function flow() { return Array.from(document.querySelectorAll(wide.matches ? ".line" : "#rows > li")).concat(byId("rest")); }

  /* Runs change() and keeps `held`, the row under the finger, where it is on the screen. */
  function moveBoard(change, held) {
    const top = (node) => node.getBoundingClientRect().top;
    const still = Kit.still(), before = new Map(flow().map((node) => [node, top(node)])), heldAt = held ? top(held) : 0;
    const wasOpen = choice.start, stood = byId("panel").parentNode, wall = byId("wall").getBoundingClientRect();
    moving.splice(0).forEach((run) => run.cancel());
    change();
    if (held && held.isConnected) {
      const slip = top(held) - heldAt;
      if (Math.abs(slip) > .5) window.scrollBy({ top: slip, behavior: "instant" });
    }
    const over = choice.start === null ? 0 : outOfView();              // measured before anything is on its way
    if (!still) {
      flow().forEach((node) => {
        const slip = before.has(node) ? before.get(node) - top(node) : 0;
        if (Math.abs(slip) > .5 && top(node) < innerHeight * 1.5) glide(node, 0, slip);
      });
      if (choice.start !== null && choice.start !== wasOpen && !(wide.matches && byId("panel").parentNode === stood)) growWall();
      else if (choice.start === null && wasOpen !== null && !wide.matches) shrinkWall(wasOpen, wall);
    }
    if (over > 4) window.scrollBy({ top: over, behavior: still ? "instant" : "smooth" });
  }

  /* The twelve blocks of the row become the twelve doors. */
  function growWall() {
    const strip = stripOf(choice.start), doors = Array.from(byId("wall").children);
    if (!strip) return;
    const from = strip.getBoundingClientRect(), each = from.width / doors.length;
    doors.map((door) => door.getBoundingClientRect()).forEach((to, i) => {
      if (wide.matches) glide(doors[i], 0, 0, 1, .2);
      else glide(doors[i], from.left + i * each - to.left, from.top - to.top, (each - 2) / to.width, from.height / to.height);
    });
  }

  function shrinkWall(startAt, wall) {
    const strip = stripOf(startAt);
    if (!strip || !wall.height) return;
    const to = strip.getBoundingClientRect();
    strip.style.transformOrigin = "0 0";
    glide(strip, wall.left - to.left, wall.top - to.top, wall.width / to.width, wall.height / to.height);
  }

  /* An open session that runs off the bottom of the screen comes into view, but never pushes its own row out at the top. */
  function outOfView() {
    const panel = byId("panel").getBoundingClientRect(), row = byId("panel").parentNode.getBoundingClientRect();
    const head = wide.matches ? 12 : byId("tabs").offsetHeight + 8;
    return Math.min(panel.bottom + 12 - innerHeight, row.top - head);
  }

  /* ---------- doing ---------- */

  function openSession(startAt, held) {
    if (sending) return;
    moveBoard(() => {
      const isSame = choice.start === startAt;
      clearTalk();
      choice.start = isSame ? null : startAt;
      focused = startAt;
      paint();
    }, held);
  }

  function closeSession() {
    const startAt = choice.start;
    if (startAt === null || sending) return;
    const hit = document.querySelector((wide.matches ? ".slot" : ".hit") + "[data-start='" + startAt + "']");
    openSession(startAt, hit);
    if (hit) hit.focus({ preventScroll: true });
  }

  /* What was said about one session does not stay for the next. */
  function clearTalk() {
    justFilled = false;
    done = null;
    ["wrong", "name-wrong", "email-wrong", "wait-wrong", "wait-says"].forEach((id) => show(byId(id), ""));
    byId("wait").hidden = true;
    byId("wait-open").setAttribute("aria-expanded", "false");
    byId("pay-step").replaceChildren();
  }

  function showDay(date) {
    if (date === choice.day || sending) return;
    const wasOpen = choice.start !== null;
    const change = () => { clearTalk(); choice.day = date; choice.start = null; paint(); };
    if (wasOpen) moveBoard(change); else change();
    // Far down a long day, the new one starts from its first session.
    const mark = byId("top-mark").getBoundingClientRect().top;
    if (mark < 0) window.scrollBy({ top: mark, behavior: "instant" });
  }

  /* From a link or a message to a session on any day. */
  function goTo(startAt) {
    const date = core.time.parts(startAt).date;
    clearTalk();
    if (!wide.matches) choice.day = date;
    choice.start = startAt;
    focused = startAt;
    moveBoard(paint);
    const hit = document.querySelector((wide.matches ? ".slot" : ".hit") + "[data-start='" + startAt + "']");
    if (hit) hit.focus({ preventScroll: true });
  }

  function addPeople(step) {
    const one = chosen();
    if (!one || sending || done) return;
    const next = partyFor(one) + step;
    if (next < 1 || next > session().qty.max || (one.left !== null && next > one.left)) return;
    choice.want = next;
    paint();
  }

  /* ---------- the fields ---------- */

  function readPerson(nameId, emailId) {
    const name = byId(nameId).value.trim(), email = byId(emailId).value.trim();
    const wrong = [];
    if (!name) wrong.push([nameId, "Type your name."]);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) wrong.push([emailId, email ? "That email doesn't look right. Check it for a typo." : "Type your email. The booking goes there."]);
    return { person: { name, email }, wrong };
  }
  function sayWrong(ids, wrong) {
    ids.forEach((pair) => {
      const found = wrong.find((one) => one[0] === pair[0]), input = byId(pair[0]);
      show(byId(pair[1]), found ? found[1] : "");
      if (found) { input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", pair[1]); } else { input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); }
    });
    if (wrong.length) byId(wrong[0][0]).focus();
  }

  function pressBook(event) {
    event.preventDefault();
    const one = chosen();
    if (!one || byId("book").getAttribute("aria-disabled") === "true") return;
    let person = { name: wallet.name, email: wallet.email };
    if (!wallet.signedIn) {
      const read = readPerson("who-name", "who-email");
      sayWrong([["who-name", "name-wrong"], ["who-email", "email-wrong"]], read.wrong);
      if (read.wrong.length) return;
      person = read.person;
    }
    show(byId("wrong"), "");
    startBooking({ request: requestFor(one), start: one.start, places: partyFor(one), cents: totalFor(one).cents, client: person, step: byId("pay-step"), button: byId("book") });
  }

  /* ---------- where the booking begins ----------

     order: { request, start, places, cents, client: { name, email }, step, button }
       request   lines, slot, code and useCredit, ready for core.quote and core.book.start
       step      the empty element under the button, for the payment step
     Say what went wrong with refuse(error). When it is paid: booked({ places }) closes the doors. */
  async function startBooking(order) {
    if (look === "filled") return refuse({ code: "slot_taken" });
    if (look === "declined") return refuse({ code: "payment_failed" });
    setSending(true);
    const answer = await core.quote(order.request);
    setSending(false);
    if (!answer.ok) refuse(answer.error);
  }

  function setSending(isSending) { sending = isSending; paint(); }

  function booked(result) { done = { places: result.places }; paint(); }

  /* The core's reasons in this shop's words. */
  function refuse(error) {
    const one = chosen(), code = error && error.code;
    if (one && ["slot_taken", "sold_out"].includes(code)) {
      const known = board.get(one.date);
      if (look === "filled") known.left.set(one.start, 0);
      justFilled = true;
      paint();
      if (look !== "filled") askAll();
      byId("full-next").focus({ preventScroll: true });
      put(byId("say"), byId("full-says").textContent);
      return;
    }
    const kept = one ? (partyFor(one) === 1 ? "your place is" : "your " + partyFor(one) + " places are") : "";
    const words = {
      payment_failed: "The card didn't go through. You haven't been charged, and " + kept + " held for a few more minutes.",
      code_invalid: "That code isn't one of ours.",
      offline: "You're offline. Booking needs a connection."
    };
    show(byId("wrong"), words[code] || (error && error.message) || "That didn't work. Try again in a moment.");
  }

  /* ---------- a pack or a plan ---------- */

  let buying = null;               // { button, kind, thing }

  function openBuy(button) {
    const form = byId("buy"), isSame = buying && buying.button === button;
    if (buying) buying.button.setAttribute("aria-expanded", "false");
    ["buy-name-wrong", "buy-email-wrong", "buy-wrong"].forEach((id) => show(byId(id), ""));
    byId("buy-step").replaceChildren();
    if (isSame) { buying = null; form.hidden = true; return; }
    const five = core.shop.packs.find((one) => one.id === button.dataset.buy), plan = core.shop.plans.find((one) => one.id === button.dataset.buy);
    const thing = five || plan;
    buying = { button, thing, kind: five ? "pack" : "plan" };
    button.setAttribute("aria-expanded", "true");
    button.closest("li").append(form);
    form.hidden = false;
    put(byId("buy-pay"), "Pay " + money(thing.priceCents));
    const until = core.time.addDays(today, five ? five.expiresDays : 0);
    put(byId("buy-terms"), five ? COUNT[thing.count] + " sessions to use until " + longDate(until) + ", " + until.slice(0, 4) + ". We email you a link that puts them on this phone."
      : money(thing.priceCents) + " today and on the same date each month. Stop whenever you like, and it runs to the end of the month you've paid for.");
    if (wallet.signedIn) { byId("buy-name").value = wallet.name; byId("buy-email").value = wallet.email; }
    byId("buy-name").focus({ preventScroll: true });
    form.scrollIntoView({ block: "nearest" });
  }

  function pressBuy(event) {
    event.preventDefault();
    const read = readPerson("buy-name", "buy-email");
    sayWrong([["buy-name", "buy-name-wrong"], ["buy-email", "buy-email-wrong"]], read.wrong);
    if (read.wrong.length || !buying) return;
    startPurchase({ kind: buying.kind, id: buying.thing.id, cents: buying.thing.priceCents, client: read.person, step: byId("buy-step"), button: byId("buy-pay") });
  }

  /* order: { kind: "pack" | "plan", id, cents, client, step, button }. For core.pack.start and core.plan.start. */
  async function startPurchase(order) {
    const answer = await core.quote({ kind: order.kind, lines: [{ id: order.id, qty: 1 }] });
    if (!answer.ok) show(byId("buy-wrong"), answer.error.message);
  }

  /* ---------- the waiting list of a full day ---------- */

  async function pressWait(event) {
    event.preventDefault();
    const one = chosen(), read = readPerson("wait-name", "wait-email");
    show(byId("wait-wrong"), read.wrong.length ? read.wrong[0][1] : "");
    if (read.wrong.length) return byId(read.wrong[0][0]).focus();
    const button = byId("wait-send");
    if (button.getAttribute("aria-disabled") === "true") return;
    button.setAttribute("aria-disabled", "true");
    const answer = look === "full" ? { ok: true } : await core.wait.join({ lines: [{ id: "session", qty: Math.max(1, choice.want) }], date: one.date, client: read.person, idem: core.idem() });
    button.removeAttribute("aria-disabled");
    if (!answer.ok) return show(byId("wait-wrong"), answer.error.message);
    byId("wait").hidden = byId("wait-open").hidden = true;
    show(byId("wait-says"), "We'll email you if a place opens " + (one.date === today ? "today." : "on " + DAYS[dowOf(one.date)] + "."));
  }

  /* ---------- fingers and keys ---------- */

  function wire() {
    byId("rows").addEventListener("click", (event) => { const hit = event.target.closest("button.hit"); if (hit) openSession(Number(hit.dataset.start), hit); });
    byId("week").addEventListener("click", (event) => { const slot = event.target.closest("button.slot"); if (slot) openSession(Number(slot.dataset.start), slot); });
    byId("week").addEventListener("keydown", walkWeek);
    byId("tabs").addEventListener("click", (event) => { const tab = event.target.closest(".tab"); if (tab) showDay(tab.dataset.date); });
    byId("tabs").addEventListener("keydown", (event) => {
      const tabs = Array.from(byId("tabs").children), at = tabs.indexOf(document.activeElement);
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (to === undefined || !tabs[to]) return;
      event.preventDefault();
      tabs[to].focus();
    });
    byId("less").addEventListener("click", () => addPeople(-1));
    byId("more").addEventListener("click", () => addPeople(1));
    // A free door is one more person, and your own last door is one fewer. The same job as the buttons.
    byId("wall").addEventListener("click", (event) => {
      const door = event.target.closest(".door");
      if (!door || door.classList.contains("is-taken") || done) return;
      addPeople(door.classList.contains("is-mine") ? -1 : 1);
    });
    byId("robe").addEventListener("change", (event) => { choice.robe = event.target.checked; paint(); });
    byId("pay-ways").addEventListener("change", (event) => { choice.pay = event.target.value; paint(); });
    byId("choose").addEventListener("submit", pressBook);
    byId("code-open").addEventListener("click", () => {
      const row = byId("code-row");
      row.hidden = !row.hidden;
      byId("code-open").setAttribute("aria-expanded", !row.hidden);
      if (!row.hidden) byId("code").focus();
    });
    const takeCode = () => { choice.code = byId("code").value.trim().toUpperCase(); paint(); };
    byId("code").addEventListener("change", takeCode);
    byId("code").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); takeCode(); } });
    byId("full-next").addEventListener("click", (event) => goTo(Number(event.currentTarget.dataset.start)));
    byId("wait-open").addEventListener("click", (event) => {
      const form = byId("wait");
      form.hidden = !form.hidden;
      event.currentTarget.setAttribute("aria-expanded", !form.hidden);
      if (!form.hidden) byId("wait-name").focus();
    });
    byId("wait").addEventListener("submit", pressWait);
    document.querySelectorAll("[data-buy]").forEach((button) => button.addEventListener("click", () => openBuy(button)));
    byId("buy").addEventListener("submit", pressBuy);
    document.querySelectorAll(".to-board").forEach((link) => link.addEventListener("click", () => { if (choice.day !== today) showDay(today); }));
    byId("board").addEventListener("keydown", (event) => { if (event.key === "Escape") closeSession(); });
    ["who-name", "who-email", "buy-name", "buy-email"].forEach((id) => byId(id).addEventListener("input", () => {
      const says = byId({ "who-name": "name-wrong", "who-email": "email-wrong" }[id] || id + "-wrong");
      if (!says.hidden) { show(says, ""); byId(id).removeAttribute("aria-invalid"); }
    }));
    wide.addEventListener("change", () => { if (!wide.matches && choice.start !== null) choice.day = core.time.parts(choice.start).date; paint(); });
    window.addEventListener("online", () => { isOnline = look !== "offline"; askAll(); });
    window.addEventListener("offline", () => { isOnline = false; paint(); });
    // The line under the day tabs is only there once they are held at the top.
    new IntersectionObserver((seen) => byId("tabs").classList.toggle("is-stuck", !seen[0].isIntersecting && seen[0].boundingClientRect.top < 0)).observe(byId("top-mark"));
  }

  /* The grid is one stop for Tab. The arrows go from session to session. */
  function walkWeek(event) {
    const slot = event.target.closest("button.slot");
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    if (!slot || !step) return;
    event.preventDefault();
    const lines = Array.from(grid.lines.values());
    let y = lines.findIndex((line) => line.cells.includes(slot.parentNode)), x = lines[y].cells.indexOf(slot.parentNode);
    for (;;) {
      y += step[0]; x += step[1];
      if (!lines[y] || !lines[y].cells[x]) return;
      const to = lines[y].cells[x].querySelector("button.slot");
      if (!to) continue;
      slot.tabIndex = -1;
      to.tabIndex = 0;
      focused = Number(to.dataset.start);
      return to.focus();
    }
  }

  start();
})();
