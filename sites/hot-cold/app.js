/* The session board.

   shop.js holds the facts and the core holds the places. Here is what a visitor does with them: pick a day, open a
   session, say how many, and pay. All of that lives in one object, `choice`. Everything on the page is drawn from it
   again after each tap, so nothing of an earlier choice can stay behind.

   The open session is at one of three steps, `step`: "choose", "pay" (the places are held and the payment step is open)
   and, once it is booked, whatever `mine` knows about it. startBooking() goes from the first to the second, booked() to
   the last. A pack or a plan is bought in startPurchase(). */
(function () {
  "use strict";

  const SHOP = window.SHOP;
  const { make, put, show, link, timeInto, wall } = window.Rounds;
  const { dowOf, long: longDate, short: shortDate, NAMES: DAYS } = window.Rounds.days;
  const MINUTE = 60000, HOUR = 60 * MINUTE;
  const SHOWN = 7;                 // days on the board
  const FEW = 5;                   // with fewer sessions than this left today, tomorrow follows underneath
  const ORDER = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];
  const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

  // A demo can be looked at in every state with ?look=. See README.md.
  const asked = new URLSearchParams(SHOP.demo ? location.search : "");
  const look = asked.get("look") || "";
  const core = Core.init(SHOP);
  const Kit = window.CoreKit;
  const byId = (id) => document.getElementById(id);
  const wide = matchMedia("(min-width: 68.75rem)");

  const choice = { day: null, start: null, want: 1, robe: false, code: "", codeError: null, pay: "card" };
  const board = new Map();         // date -> { state: "asking" | "known" | "failed", left: Map(start -> places) }
  const wallet = { signedIn: false, credits: 0, plan: false, name: "", email: "" };
  const mine = new Map();          // start -> { places, robes, token, booking, byPlan }: what this visitor has booked
  let today = core.time.today();
  let isOnline = navigator.onLine !== false && look !== "offline";
  let justFilled = false;          // the open session lost its last place while it was open
  let sending = false;
  let step = "choose";             // of the open session: "choose" or "pay"
  let held = null;                 // { start, places, robes, token, until, order }: kept for this visitor while they pay
  let attempt = null;              // { key, idem }: pressed twice, or sent again after a lost connection, it is one booking
  let offered = null;              // the next session with room, as the core named it when it refused this one

  function start() {
    history.replaceState({ depth: 0 }, "");
    choice.day = today;
    wall.build(byId("wall"), session().capacity);
    wire();
    fillIn(core.recall("me"));
    paintFacts();
    paintPhotos();
    paint();
    document.documentElement.classList.add("on");
    if (core.mode !== "demo") document.querySelector("a[href='owner.html']").remove();     // on a live site the owner keeps the address
    core.ready().then(() => window.RoundsSample && RoundsSample.fill(core)).catch(() => {}).then(askAll).then(pickUp);
    core.on("catalog", () => { paintFacts(); paint(); });
    core.on("booking", () => { askAll(); lookAfterMine(); });
    core.on("account", readWallet);
    readWallet();
    // The places are asked for again once a minute and when somebody comes back to the page.
    setInterval(() => { if (!document.hidden) askAll(); }, MINUTE);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) askAll(); });
  }

  /* What a visitor brings along: a payment that went through the bank's own page, places still held from before a
     reload, or a session picked on the account page. */
  async function pickUp() {
    const back = await core.pay.resume();
    if (back) return afterBank(back);
    await letGoOfOld();
    const again = core.recall("again");
    if (!again) return;
    core.remember("again", null);
    const wanted = ahead(week()).filter((one) => again.start ? one.start === again.start : one.minute === again.minute && dowOf(one.date) === again.dow);
    choice.want = again.places || 1;
    choice.robe = !!again.robe;
    const one = wanted.find((other) => other.left) || nextWithRoom(0, choice.want);
    if (one) goTo(one.start);
  }

  /* ---------- what the shop sells and when ---------- */

  function session() { return core.shop.services.find((one) => one.id === "session"); }
  function minuteOf(hhmm) { const at = String(hhmm).split(":"); return typeof hhmm === "number" ? hhmm : at[0] * 60 + Number(at[1]); }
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
      // Places held for this visitor are still theirs to take, so for them they are not gone.
      const kept = left !== null && held && held.start === at ? held.places : 0;
      return Object.assign({ date, start: at, left: left === null ? null : left + kept, isOver: at <= core.time.now(), mine: mine.has(at) ? mine.get(at).places : 0 }, one);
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
  function whenWords(one) { return one.date === choice.day && !wide.matches ? clock(one.start) : one.date === today ? clock(one.start) + " today" : clock(one.start) + (dayWord(one.date) === "tomorrow" ? " tomorrow" : " on " + DAYS[dowOf(one.date)]); }

  /* ---------- the places ---------- */

  async function askAll() {
    const now = core.time.today();
    if (now !== today) { today = now; if (choice.day < today) choice.day = today; }
    await Promise.all(week().map(ask));
    const one = chosen();
    if (!one && choice.start !== null) choice.start = null;           // it has begun
    if (!one && step === "pay") leavePay();
    if (one && one.left === 0 && !one.mine) justFilled = true;
    paint();
  }

  let turn = 0;                    // goes up when places are taken or let go here: an older answer does not know about it
  async function ask(date) {
    if (!board.has(date)) board.set(date, { state: "asking", left: new Map() });
    if (isShut(date) || look === "loading") return;
    const asked = turn;
    const answer = look === "error" ? { ok: false } : await core.slots({ lines: [{ id: "session", qty: 1 }], date, all: true });
    const known = board.get(date);
    if (asked !== turn) return ask(date);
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
    else if (!core.account.signedIn()) {
      if (wallet.signedIn) mine.clear();                              // somebody else may be next on this device
      Object.assign(wallet, { signedIn: false, credits: 0, plan: false, name: "", email: "" });
    }
    else {
      const me = await core.account.me();
      if (!me.ok) return;
      wallet.signedIn = true;
      wallet.name = me.client.name || "";
      wallet.email = me.client.email || "";
      wallet.credits = (me.credits || []).filter((one) => one.serviceId === "session").reduce((sum, one) => sum + (one.left || 0), 0);
      wallet.plan = !!me.plan && me.plan.status !== "ended" && me.plan.status !== "past_due";
      mine.clear();
      (me.upcoming || []).filter((one) => one.mode === "session" && one.status !== "pending").forEach((one) => keepMine(one, one.token));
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
  function hasPlanOn(one) { return wallet.plan && !Array.from(mine.keys()).some((at) => mine.get(at).byPlan && core.time.parts(at).date === one.date); }

  function keepMine(booking, token) {
    const lines = booking.lines || [], used = (booking.quote || {}).creditUsed;
    const places = lines.reduce((sum, line) => sum + (line.qty || 1), 0), old = mine.get(booking.start);
    mine.set(booking.start, {
      places: places + (old && old.booking.ref !== booking.ref ? old.places : 0), token, booking,
      robes: lines.some((line) => (line.options || []).length > 0), byPlan: !!used && used.source === "plan"
    });
  }

  /* Moved or canceled on another page: the board follows. */
  async function lookAfterMine() {
    if (wallet.signedIn || sending) return;
    for (const [at, own] of Array.from(mine)) {
      const now = await core.manage.get(own.token);
      if (now.ok && now.booking.status === "confirmed" && now.booking.start === at) continue;
      if (!now.ok && now.error.code !== "not_found") continue;
      mine.delete(at);
      if (now.ok && now.booking.status === "confirmed") keepMine(now.booking, own.token);
      paint();
    }
  }

  /* ---------- the total ---------- */

  function requestFor(one) {
    const line = { id: "session", qty: partyFor(one) };
    if (choice.robe) line.options = ["robe"];
    const request = { kind: "booking", lines: [line], slot: { start: one.start } };
    if (choice.code && !choice.codeError) request.code = choice.code;
    if (choice.pay !== "card") request.useCredit = true;
    return request;
  }

  /* What the button says, there at once. What a code or a credit takes off is for the core to say, so then its answer
     takes the place of this one as soon as it is in. */
  const prices = new Map();        // a request as text -> the core's answer, or null while it is asked
  function totalFor(one) {
    const request = requestFor(one), places = partyFor(one), free = covered(one, places);
    const isPlain = !request.code && !request.useCredit;
    const known = isPlain ? null : priceOf(request);
    if (known && !known.ok) { choice.codeError = known.error; return totalFor(one); }   // booked without it, if they go on
    if (known) return { ok: true, quote: known, free, cents: known.totalCents - known.creditCents - known.giftCents };
    let quote = core.local.quote(request);
    if (!quote.ok && request.code) quote = core.local.quote(Object.assign({}, request, { code: undefined }));
    if (!quote.ok) return { ok: false, error: quote.error };
    return { ok: true, quote, free, isWaiting: !isPlain, cents: Math.max(0, quote.totalCents - free * one.priceCents) };
  }

  function priceOf(request) {
    if (look) return null;                                             // a state that is only dressed up is not in the store
    const key = JSON.stringify(request);
    if (!prices.has(key)) {
      prices.set(key, null);
      core.quote(request).then((answer) => {
        if (answer.ok || answer.error.code === "code_invalid") prices.set(key, answer); else prices.delete(key);
        if (prices.get(key)) paint();
      });
    }
    return prices.get(key);
  }

  /* ---------- drawing ---------- */

  /* Puts the children in this order and leaves alone what already stands right, so typing and motion go on. */
  function settle(parent, wanted) {
    wanted.forEach((node, i) => { if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] || null); });
    while (parent.children.length > wanted.length) parent.lastElementChild.remove();
  }

  function paint() {
    paintHead();
    if (wide.matches) paintWeek(); else paintDay();
    paintPanel();
    paintBuy();
    layer("session", choice.start !== null && closeSession);
    layer("pay", step === "pay" && leavePay);
    layer("buy", buying && closeBuy);
    layer("buy-pay", buying && buying.step === "pay" && leaveBuyPay);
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
    timeInto(when.firstChild, clock(one.start));
    const word = isNext && !isOpen ? "Book" : one.kind, kind = when.lastChild, says = word + ", " + money(one.priceCents);
    if (kind.textContent !== says) kind.replaceChildren(word + ", ", make("b", "", money(one.priceCents)));
    paintCount(count, one, isOpen);
    paintStrip(strip, one, isOpen);
    li.style.setProperty("--i", i);
    hit.setAttribute("aria-expanded", isOpen);
    if (isOpen) hit.setAttribute("aria-controls", "panel"); else hit.removeAttribute("aria-controls");
    hit.setAttribute("aria-label", spoken(one, isNext));
  }

  function afterYou(one, isOpen) { return one.left === null ? null : isOpen && one.left > 0 && !one.mine ? one.left - partyFor(one) : one.left; }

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
      timeInto(at, clock(core.time.toMs(today, minute)));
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

  function paintPanel() {
    const panel = byId("panel"), one = chosen();
    if (!one) { panel.hidden = true; if (panel.parentNode !== document.body) document.body.append(panel); return; }
    const place = wide.matches ? grid.lines.get(one.minute).line : rows.find((row) => row.start === one.start).li;
    if (panel.parentNode !== place) place.append(panel);
    panel.hidden = false;
    const isFull = one.left === 0 && !one.mine;
    byId("choose").hidden = isFull || !!one.mine;
    byId("full").hidden = !isFull;
    byId("booked").hidden = !one.mine;
    byId("choose").classList.toggle("is-paying", step === "pay");
    paintWall(one);
    put(byId("panel-title"), DAYS[dowOf(one.date)] + " " + clock(one.start) + ", " + lower(one.kind) + " session");
    if (isFull) return paintFull(one);
    if (one.mine) return paintBooked(one);
    put(byId("order"), step === "pay" ? orderWords() : "");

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
    if (!choice.code || (total.isWaiting && !total.quote.discountCents)) return show(byId("code-says"), "");
    if (total.ok && total.quote.discountCents) return show(byId("code-says"), choice.code + " takes " + money(total.quote.discountCents) + " off.");
    if (choice.codeError) show(byId("code-says"), codeWords(choice.codeError));
  }

  function paintWall(one) {
    const all = session().capacity, taken = one.left === null ? 0 : all - one.left;
    const yours = one.mine || (one.left > 0 ? partyFor(one) : 0);
    byId("wall").classList.toggle("with-robes", choice.robe);
    wall.paint(byId("wall"), one.mine ? taken - yours : taken, yours, !!one.mine);   // booked places are part of what is taken
  }

  /* What stands beside the payment step: nothing here can be changed any more, only gone back from. */
  function orderWords() {
    const client = held.order.client || wallet;
    return withRobes(held.places, held.robes) + ". For " + client.name + ", " + client.email + ".";
  }

  function withRobes(places, robes) { return many(places) + (!robes ? "" : places === 1 ? " and a robe" : " with robes"); }

  function paintBooked(one) {
    const own = mine.get(one.start), by = one.start - core.shop.arriveMinutes * MINUTE, shut = one.start + core.shop.doorsCloseMinutes * MINUTE;
    const page = core.shop.links.manage + "#m=" + encodeURIComponent(own.token);
    put(byId("booked-when"), DAYS[dowOf(one.date)] + " " + clock(one.start) + ", " + withRobes(one.mine, own.robes) + ". Arrive by " + clock(by).split(" ")[0] + ". Doors close at " + clock(shut).split(" ")[0] + ".");
    if (byId("booked").dataset.ref === own.booking.ref + own.places) return;
    byId("booked").dataset.ref = own.booking.ref + own.places;
    fillMail(byId("booked-mail"), "Your booking is in your email, with the link to move or cancel it.", page);
    byId("booked-rules").lastElementChild.href = page + "&do=rules";
    byId("booked-rules").hidden = rulesDone(own);
    const file = link("Add to calendar", core.ics(own.booking)), way = link("Get directions", core.shop.mapsUrl);
    file.download = "rounds-" + own.booking.ref + ".ics";
    way.target = "_blank";
    way.rel = "noopener";
    byId("booked-next").replaceChildren(...[file, link("Move this booking", page + "&do=move"), link("Cancel this booking", page + "&do=cancel"), way].map((node) => { const item = make("li"); item.append(node); return item; }));
    show(byId("booked-preview"), PREVIEW);
  }

  function rulesDone(own) { return Array.isArray(own.booking.forms) && !own.booking.forms.length; }

  /* A demo sends no email, so what would be in it is a link right here. */
  const PREVIEW = core.mode === "demo" ? "Preview. This is not sent to the shop. Nothing is booked or charged." : "";
  function fillMail(place, words, href) {
    place.hidden = false;
    if (core.mode !== "demo") return put(place, words);
    place.replaceChildren(...(href ? ["In the real one this comes by email. ", link("Open it here", href), "."] : ["In the real one this comes by email."]));
  }

  function paintFull(one) {
    const next = ahead(week()).find((other) => offered === other.start && other.left !== 0) || nextWithRoom(one.start) || nextWithRoom();
    put(byId("full-says"), (justFilled ? "That session just filled. " : "This one is full. ") + (next ? "The next one with room is " + whenWords(next).replace(/ (?=[AP]M)/, "\u00a0") + "." : "Nothing else is open this week."));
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
    return Math.min(panel.bottom + 12 - innerHeight, row.top - headHeight());
  }
  function headHeight() { return wide.matches ? 12 : byId("tabs").offsetHeight + 8; }

  /* After a step the open session is as tall as it needs to be now: its row to the top, or its end into view. */
  function bringIntoView() {
    if (byId("panel").hidden) return;
    const by = outOfView();
    if (Math.abs(by) > 4 && (by > 0 || byId("panel").parentNode.getBoundingClientRect().top < headHeight())) window.scrollBy({ top: by, behavior: Kit.still() ? "instant" : "smooth" });
  }

  /* ---------- doing ---------- */

  function openSession(startAt, row) {
    if (isBusy()) return;
    if (step === "pay") leavePay();
    moveBoard(() => {
      const isSame = choice.start === startAt;
      clearTalk();
      choice.start = isSame ? null : startAt;
      focused = startAt;
      paint();
    }, row);
    if (choice.start !== null) core.parts.load();                      // so that the payment step is there when it is needed
  }

  function isBusy() { return sending || !!document.querySelector(".c-pay__button.is-busy"); }

  function hitOf(startAt) { return document.querySelector((wide.matches ? ".slot" : ".hit") + "[data-start='" + startAt + "']"); }

  function closeSession() {
    const startAt = choice.start;
    if (startAt === null || isBusy()) return;
    const hit = hitOf(startAt);
    openSession(startAt, hit);
    if (hit) hit.focus({ preventScroll: true });
  }

  /* What was said about one session does not stay for the next. */
  function clearTalk() {
    justFilled = false;
    offered = null;
    ["wrong", "name-wrong", "email-wrong", "wait-wrong", "wait-says", "wait-mail"].forEach((id) => show(byId(id), ""));
    byId("wait").hidden = true;
    byId("wait-open").setAttribute("aria-expanded", "false");
  }

  function showDay(date) {
    if (date === choice.day || isBusy()) return;
    if (step === "pay") leavePay();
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
    if (step === "pay") leavePay();
    clearTalk();
    if (!wide.matches) choice.day = date;
    choice.start = startAt;
    focused = startAt;
    moveBoard(paint);
    const hit = hitOf(startAt);
    if (hit) hit.focus({ preventScroll: true });
  }

  function addPeople(more) {
    const one = chosen();
    if (!one || one.mine || sending || step !== "choose") return;
    const next = partyFor(one) + more;
    if (next < 1 || next > session().qty.max || (one.left !== null && next > one.left)) return;
    choice.want = next;
    paint();
  }

  /* ---------- the fields ---------- */

  /* Somebody who asked to be remembered on this device does not type it again. */
  function fillIn(person) {
    if (!person) return;
    ["who", "buy", "wait"].forEach((who) => { byId(who + "-name").value = person.name || ""; byId(who + "-email").value = person.email || ""; });
    byId("keep").checked = true;
  }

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
    if (!one || step !== "choose" || byId("book").getAttribute("aria-disabled") === "true") return;
    let person = null;                                                 // signed in, the core knows who it is
    if (!wallet.signedIn) {
      const read = readPerson("who-name", "who-email");
      sayWrong([["who-name", "name-wrong"], ["who-email", "email-wrong"]], read.wrong);
      if (read.wrong.length) return;
      person = read.person;
      core.remember("me", byId("keep").checked ? person : null, { personal: true });
    }
    show(byId("wrong"), "");
    startBooking({ request: requestFor(one), start: one.start, places: partyFor(one), robes: choice.robe, client: person });
  }

  /* ---------- booking ----------
     order: { request, start, places, robes, client: { name, email } or null when signed in } */

  async function startBooking(order) {
    if (look === "filled") return refuse({ code: "slot_taken" });
    const key = JSON.stringify([order.request, order.client]);
    if (!attempt || attempt.key !== key) attempt = { key, idem: core.idem() };
    const args = Object.assign({}, order.request, { client: order.client, agreed: true, idem: attempt.idem });
    delete args.kind;
    setSending(true);
    const answer = await core.book.start(args);
    setSending(false);
    if (!answer.ok) return refuse(answer.error);
    takePlaces(order.start, order.places);
    if (!answer.payment) return booked(answer.booking, answer.token);
    held = { start: order.start, places: order.places, robes: order.robes, token: answer.token, order, until: core.time.now() + core.shop.booking.holdMinutes * MINUTE };
    keepHeld(answer.token);
    step = "pay";
    paint();
    payFor(answer);
  }

  /* The count on the board follows at once. The next answer of the core says the same. */
  function takePlaces(startAt, places) {
    const known = board.get(core.time.parts(startAt).date);
    turn += 1;
    if (known && known.left.has(startAt)) known.left.set(startAt, Math.max(0, known.left.get(startAt) - places));
  }

  function payFor(answer) {
    const now = held, at = core.time.parts(now.start).date;
    const words = many(now.places) + ", " + (at === today ? "today" : DAYS[dowOf(at)]) + " " + clock(now.start) + ", " + money(answer.payment.amountCents);
    showPay(byId("pay-step"), answer, "booking", {
      title: words, onRestart: leavePay, kept: keptWords,
      onNext: (slot) => goTo(slot.start)
    }).then((result) => {
      if (!result || held !== now) return;
      now.isOver = true;                                               // paid, on its way or lost: there is nothing left to let go of
      if (result.ok && result.status !== "processing") booked(result.booking || answer.booking, answer.token);
    });
  }

  /* ----- the payment step, for a session, a pack and a plan ----- */

  let payPart = null;
  let keptLine = () => "";
  const CARD_LOOK = {
    theme: "flat",
    variables: { colorPrimary: "#0F222D", colorBackground: "#F6FBFA", colorText: "#0F222D", colorDanger: "#0F222D", fontFamily: "Epilogue, sans-serif", fontSizeBase: "17px", borderRadius: "0px" },
    rules: { ".Input": { border: "1.5px solid #0F222D" }, ".Input--invalid": { boxShadow: "none", backgroundColor: "#E65A34" }, ".Label": { fontWeight: "500" } }
  };
  const CARD_FONTS = [{ family: "Epilogue", src: "url(" + new URL("fonts/epilogue.woff2", document.baseURI).href + ")", weight: "100 900" }];

  function showPay(place, answer, what, more) {
    keptLine = more.kept;
    payPart = core.parts.pay(place, answer.payment, {
      what, token: answer.token, level: 3, appearance: CARD_LOOK, fonts: CARD_FONTS, onNext: more.onNext, onRestart: more.onRestart,
      text: {
        title: more.title, pay_booking: "Pay {amount}", pay_plan: "Pay {amount} a month", kept: more.kept(), restart: "Start again",
        lost_next: "These still have room:", error_expired: "The time to pay ran out, so the places went back on the board. You haven't been charged."
      },
      on: (event) => { if (event === "declined") sayDeclined(); }
    });
    // The card field takes a moment to come, and the step is only then as tall as it stays.
    const grown = new MutationObserver(() => {
      if (!place.querySelector(".c-pay__button--main:not([aria-disabled])")) return;
      grown.disconnect();
      if (what === "booking") bringIntoView(); else byId("buy").scrollIntoView({ block: "nearest" });
    });
    grown.observe(place, { subtree: true, attributes: true, childList: true });
    return payPart.promise;
  }

  function endPayPart() {
    if (payPart) payPart.destroy();
    payPart = null;
  }

  function keptMinutes() { return Math.max(0, Math.ceil((held.until - core.time.now()) / MINUTE)); }
  function keptWords() {
    if (!held) return "";
    const left = keptMinutes(), are = held.places === 1 ? "Your place is" : "Your " + held.places + " places are";
    return left ? are + " held for " + left + (left === 1 ? " more minute." : " more minutes.") : "The time to pay has run out. Go back and book again, if there's still room.";
  }
  function sayKept() {
    const line = document.querySelector(".c-pay__kept");
    if (line && keptLine()) put(line, keptLine());
  }
  /* The bank's reason stays. What it means for the places is added to it. */
  function sayDeclined() {
    const line = document.querySelector(".c-pay__error");
    if (line && held && keptMinutes()) line.append(" " + keptWords());
    // The reason and the button to try again with belong on one screen.
    const again = document.querySelector(".c-pay__button--main");
    if (again) again.scrollIntoView({ block: "nearest" });
  }

  /* Back to the choice with everything as it was. The places go back on the board for others. */
  function leavePay() {
    if (step !== "pay") return;
    const old = held;
    step = "choose";
    held = null;
    attempt = null;
    endPayPart();
    keepHeld(null);
    if (old && !old.isOver) {
      takePlaces(old.start, -old.places);
      core.manage.cancel(old.token);
    }
    paint();
    if (old && choice.start === old.start) byId("book").focus({ preventScroll: true });
  }

  /* The link of what is being paid for, for this tab only: after a reload the places are let go and not blocked. */
  function keepHeld(token) {
    try { if (token) sessionStorage.setItem("rounds:held", token); else sessionStorage.removeItem("rounds:held"); } catch (err) { /* without storage they are let go when the time is up */ }
  }
  async function letGoOfOld() {
    let token = null;
    try { token = sessionStorage.getItem("rounds:held"); } catch (err) { return; }
    const came = (performance.getEntriesByType("navigation")[0] || {}).type;
    if (!token) return;
    keepHeld(null);
    if (came !== "reload" && came !== "back_forward") return;          // a copy of the tab: the first one is still paying
    const old = await core.manage.get(token);
    if (old.ok && old.booking.status === "pending") await core.manage.cancel(token);
    else if (old.ok && old.booking.status === "confirmed") { keepMine(old.booking, token); paint(); }
  }

  /* The customer was on their bank's page. The payment is done, or can be tried again. */
  async function afterBank(result) {
    const kept = result.kept || {};
    keepHeld(null);
    if (result.ok && result.booking) { booked(result.booking, kept.token); goTo(result.booking.start); byId("booked-title").focus(); return; }
    if (result.ok && result.purchase) { put(byId("say"), "Paid. Thank you."); return; }
    const now = kept.what === "booking" && kept.token ? await core.manage.get(kept.token) : null;
    if (!result.payment || !now || !now.ok || now.booking.status !== "pending") return sayAbove((result.error || {}).message);
    const line = now.booking.lines[0];
    choice.want = line.qty || 1;
    choice.robe = (line.options || []).length > 0;
    held = {
      start: now.booking.start, places: choice.want, robes: choice.robe, token: kept.token, until: core.time.now() + 5 * MINUTE,
      order: { client: { name: now.booking.contact.firstName, email: now.booking.contact.email } }
    };
    goTo(held.start);
    step = "pay";
    paint();
    payFor({ payment: result.payment, token: kept.token, booking: now.booking });
    sayAbove((result.error || {}).message);
  }

  function setSending(isSending) { sending = isSending; paint(); }

  function booked(booking, token) {
    step = "choose";
    held = null;
    attempt = null;
    offered = null;
    keepHeld(null);
    endPayPart();
    choice.code = byId("code").value = "";
    choice.codeError = null;
    prices.clear();
    keepMine(booking, token);
    paint();
    if (wallet.signedIn) readWallet();
    byId("booked-title").focus({ preventScroll: true });
    bringIntoView();
  }

  /* ---------- when it does not work ---------- */

  const WORDS = {
    offline: "You're offline. Booking needs a connection.",
    expired: "The places weren't held any more, and nothing was charged. Press the button to try again."
  };
  function codeWords(error) {
    const plain = "That code isn't one of ours.";
    return !error || !error.message || /does not work/.test(error.message) ? plain : error.message;
  }

  /* A sentence over the board, for what is not about the open session. */
  function sayAbove(words) { show(byId("above"), words); }

  function askWhoAgain(place) {
    Object.assign(wallet, { signedIn: false, credits: 0, plan: false });
    choice.pay = "card";
    paint();
    show(byId(place), "You've been signed out. Sign in again to use your credits or plan, or pay by card here.");
  }

  /* Every refusal has a name. What was typed stays, and the next step is on the same screen. */
  async function refuse(error) {
    const code = (error && error.code) || "server", now = choice.start;
    if (code !== "server" && code !== "offline") attempt = null;       // those two may have been booked after all
    if (["slot_taken", "sold_out", "full"].includes(code)) {
      if (look === "filled") board.get(chosen().date).left.set(now, 0); else await askAll();
      if (choice.start !== now) return;
      const one = chosen();
      if (one && one.left > 0) return show(byId("wrong"), "Somebody was quicker. " + (one.left === 1 ? "There is 1 place" : "There are " + one.left + " places") + " left, and that is what's chosen now.");
      const next = (error.next || []).find((slot) => slot.start !== now);
      offered = next ? next.start : null;
      justFilled = true;
      paint();
      byId("full-next").focus({ preventScroll: true });
      return put(byId("say"), byId("full-says").textContent);
    }
    if (["closed", "too_soon", "too_far", "not_found"].includes(code)) {
      const next = nextWithRoom(now, choice.want) || nextWithRoom(0, 1);
      await askAll();
      if (next) goTo(next.start);
      return next ? show(byId("wrong"), "That session can't be booked any more. This is the next one with room.") : sayAbove(error.message);
    }
    if (code === "code_invalid") {
      byId("code-row").hidden = false;
      byId("code-open").setAttribute("aria-expanded", "true");
      choice.codeError = error;
      paint();
      return byId("code").focus();
    }
    if (code === "sign_in") return askWhoAgain("wrong");
    if (code === "bad_request" && /name|email/.test(error.field || "") && !wallet.signedIn) {
      const isName = /name/.test(error.field);
      return sayWrong([["who-name", "name-wrong"], ["who-email", "email-wrong"]], [[isName ? "who-name" : "who-email", error.message]]);
    }
    show(byId("wrong"), WORDS[code] || (error && error.message) || "That didn't work. Try again in a moment.");
  }

  /* ---------- a pack or a plan ---------- */

  let buying = null;               // { button, kind, thing, step: "ask" | "pay" | "done", idem, key }

  function openBuy(button) {
    const isSame = buying && buying.button === button;
    if (isBusy()) return;
    if (buying) closeBuy();
    if (isSame) return;
    const five = core.shop.packs.find((one) => one.id === button.dataset.buy), plan = core.shop.plans.find((one) => one.id === button.dataset.buy);
    const thing = five || plan, form = byId("buy");
    buying = { button, thing, kind: five ? "pack" : "plan", step: "ask" };
    ["buy-name-wrong", "buy-email-wrong", "buy-wrong"].forEach((id) => show(byId(id), ""));
    button.setAttribute("aria-expanded", "true");
    button.closest("li").append(form);
    put(byId("buy-pay"), "Pay " + money(thing.priceCents));
    put(byId("buy-terms"), five ? COUNT[thing.count] + " sessions to use until " + lastDay(thing) + ". " + (wallet.signedIn ? "They're yours to book with as soon as it's paid." : "We email you a link that puts them on this phone.")
      : money(thing.priceCents) + " today and on the same date each month. Stop whenever you like, and it runs to the end of the month you've paid for.");
    if (wallet.signedIn) { byId("buy-name").value = wallet.name; byId("buy-email").value = wallet.email; }
    paint();
    core.parts.load();
    byId("buy-name").focus({ preventScroll: true });
    form.scrollIntoView({ block: "nearest" });
  }

  function lastDay(pack) { const date = core.time.addDays(today, pack.expiresDays); return longDate(date) + ", " + date.slice(0, 4); }

  function paintBuy() {
    const form = byId("buy");
    form.hidden = !buying;
    if (!buying) return;
    form.classList.toggle("is-paying", buying.step === "pay");
    form.classList.toggle("is-done", buying.step === "done");
    byId("bought").hidden = buying.step !== "done";
    const pay = byId("buy-pay");
    pay.setAttribute("aria-disabled", !isOnline || sending);
    put(pay, !isOnline ? "Offline." : sending ? "One moment" : "Pay " + money(buying.thing.priceCents));
  }

  function closeBuy() {
    const button = buying.button;
    if (buying.step === "pay") leaveBuyPay();
    buying = null;
    button.setAttribute("aria-expanded", "false");
    paint();
    button.focus({ preventScroll: true });
  }

  function leaveBuyPay() {
    if (!buying || buying.step !== "pay") return;
    buying.step = "ask";
    endPayPart();
    paint();
    byId("buy-pay").focus({ preventScroll: true });
  }

  async function pressBuy(event) {
    event.preventDefault();
    if (!buying || buying.step !== "ask" || sending || !isOnline) return;
    const read = readPerson("buy-name", "buy-email");
    sayWrong([["buy-name", "buy-name-wrong"], ["buy-email", "buy-email-wrong"]], read.wrong);
    if (read.wrong.length) return;
    show(byId("buy-wrong"), "");
    const now = buying, key = now.thing.id + JSON.stringify(read.person);
    if (now.key !== key) Object.assign(now, { key, idem: core.idem() });
    setSending(true);
    const more = { client: wallet.signedIn ? null : read.person, idem: now.idem };
    const answer = await (now.kind === "pack" ? core.pack.start(Object.assign({ packId: now.thing.id }, more)) : core.plan.start(Object.assign({ planId: now.thing.id }, more)));
    setSending(false);
    if (buying !== now) return;
    if (!answer.ok) {
      now.key = null;
      if (answer.error.code === "sign_in") return askWhoAgain("buy-wrong");
      return show(byId("buy-wrong"), WORDS[answer.error.code] || answer.error.message);
    }
    now.email = read.person.email;
    if (!answer.payment) return bought(now);
    now.step = "pay";
    paint();
    showPay(byId("buy-step"), answer, now.kind, {
      title: now.thing.name + ", " + money(now.thing.priceCents) + (now.kind === "plan" ? " a month" : ""), onRestart: leaveBuyPay,
      kept: () => ""
    }).then((result) => { if (result && result.ok && result.status !== "processing" && buying === now) bought(now); });
  }

  /* Paid. The credits or the plan belong to an email, so a phone that is not signed in is told how to get them. */
  async function bought(now) {
    now.step = "done";
    endPayPart();
    const isPack = now.kind === "pack", box = byId("bought-mail");
    put(byId("bought-title"), isPack ? COUNT[now.thing.count] + " sessions are yours." : "Monthly has started.");
    put(byId("bought-says"), isPack ? "Good until " + lastDay(now.thing) + "." : "One session a day, any time. It renews on the same date each month.");
    show(byId("bought-preview"), PREVIEW);
    box.hidden = true;
    paint();
    byId("bought-title").focus({ preventScroll: true });
    byId("buy").scrollIntoView({ block: "nearest" });
    if (wallet.signedIn) { readWallet(); box.replaceChildren(link("Pick a session", "#sessions")); box.hidden = false; return; }
    const sent = await core.account.link(now.email);
    if (!sent.ok) { box.replaceChildren("To use " + (isPack ? "them" : "it") + ", ", link("sign in with your email", "account.html"), "."); box.hidden = false; return; }
    const words = "We've emailed you a link. Open it once and this phone can use " + (isPack ? "them." : "your plan.");
    if (core.mode === "demo" && sent.demoLink) box.replaceChildren("Your credits come with a sign-in link. In the real one it's in your email. ", link("Open it here", sent.demoLink), "."); else put(box, words);
    if (!isPack && core.mode === "demo") box.firstChild.data = "Your plan comes with a sign-in link. In the real one it's in your email. ";
    box.hidden = false;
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
    core.remember("me", byId("keep").checked ? read.person : core.recall("me"), { personal: true });
    const answer = look === "full" ? { ok: true } : await core.wait.join({ lines: [{ id: "session", qty: Math.max(1, choice.want) }], date: one.date, client: read.person, idem: core.idem() });
    button.removeAttribute("aria-disabled");
    if (!answer.ok) return show(byId("wait-wrong"), answer.error.message);
    byId("wait").hidden = byId("wait-open").hidden = true;
    show(byId("wait-says"), "We'll email you if a place opens " + (one.date === today ? "today." : "on " + DAYS[dowOf(one.date)] + "."));
    if (core.mode === "demo" && answer.token) fillMail(byId("wait-mail"), "", core.shop.links.manage + "#w=" + encodeURIComponent(answer.token));
  }

  /* ---------- the Back button ----------
     Everything that is open is one step of the history, so Back closes it and does not leave the site. */

  const layers = [];               // { name, close }
  let goingBack = false;

  function depth() { return (history.state && history.state.depth) || 0; }

  function layer(name, close) {
    const at = layers.findIndex((one) => one.name === name);
    if (close && at < 0) layers.push({ name, close });
    if (!close && at >= 0) layers.splice(at, 1);
    followLayers();
  }

  function followLayers() {
    if (goingBack) return;
    const gap = layers.length - depth();
    if (gap > 0) history.scrollRestoration = "manual";                 // closing something must not move the page
    for (let i = 0; i < gap; i += 1) history.pushState({ depth: depth() + 1 }, "");
    if (gap < 0) { goingBack = true; history.go(gap); }
  }

  function walkBack() {
    if (goingBack) { goingBack = false; return followLayers(); }
    // A link within the page made this step, and what is open stays open.
    if (!history.state) return history.replaceState({ depth: layers.length }, "");
    while (layers.length > depth() && !isBusy()) { const top = layers.pop(); top.close(); }
    followLayers();
    if (!layers.length) history.scrollRestoration = "auto";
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
      if (!door || door.classList.contains("is-taken")) return;
      addPeople(door.classList.contains("is-mine") ? -1 : 1);
    });
    byId("robe").addEventListener("change", (event) => { choice.robe = event.target.checked; paint(); });
    byId("pay-ways").addEventListener("change", (event) => { choice.pay = event.target.value; paint(); });
    byId("choose").addEventListener("submit", pressBook);
    // Through the history, so that the button on the page and the one on the phone do the same.
    ["pay-back", "buy-back"].forEach((id) => byId(id).addEventListener("click", () => { if (!isBusy()) history.back(); }));
    window.addEventListener("popstate", walkBack);
    document.addEventListener("click", (event) => { if (event.target.closest("a[href^='#']")) history.scrollRestoration = "auto"; });
    byId("code-open").addEventListener("click", () => {
      const row = byId("code-row");
      row.hidden = !row.hidden;
      byId("code-open").setAttribute("aria-expanded", !row.hidden);
      if (!row.hidden) byId("code").focus();
    });
    const takeCode = () => { const typed = byId("code").value.trim().toUpperCase(); if (typed !== choice.code) Object.assign(choice, { code: typed, codeError: null }); paint(); };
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
    setInterval(sayKept, 5000);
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
