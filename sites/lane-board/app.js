/* The page: prices, the live line, the four numbers, the monthly rows and the gift amounts.
   Checkout is in checkout.js. The drawn windshield is in glass.js.

   Everything the visitor has picked is in one object, `choice`. Every paint function reads it and
   writes the page from it, so nothing from an earlier pick can stay behind. */
(function () {
  "use strict";

  const C = window.Common, core = C.core, site = C.site, build = C.build, byId = C.byId, clockText = C.clockText, sizeOf = C.sizeOf, drawCar = C.drawCar, CARS = C.CARS, MINE = C.MINE;
  const all = function (selector, from) { return Array.from((from || document).querySelectorAll(selector)); };

  /* wash: the number that is open on the board, or in checkout. null: none yet.
     month: the number that is open in "Wash all month".
     book: the number in checkout for a wash book.
     extras, tip, amount: what checkout adds. Tip and amount are cents, null while an amount is still to be typed. */
  const choice = { wash: null, month: null, size: "car", extras: [], tip: 0, book: "w1", amount: core.shop.gift.amountsCents[1] };

  /* What is known about the line. at: when the last good answer came. */
  const live = { lanes: null, paused: false, at: 0, failed: false };

  const washes = Object.keys(site.numbers).map(function (id) { return { id: id, n: site.numbers[id] }; }).sort(function (a, b) { return a.n - b.n; });
  const LINE_EVERY = 20000;
  const LINE_LIFE = 5 * 60000;
  const HOUR = 3600000;

  /* A figure that changes is seen to change. The new one is there at once and fades up. */
  function say(el, text, quiet) {
    if (el.textContent === text) return;
    const had = el.textContent;
    el.textContent = text;
    if (!quiet && had && el.animate && !CoreKit.still()) el.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 150, easing: "linear" });
  }

  // ---------------------------------------------------------------- facts and sums

  const item = function (id) { return core.shop.items.find(function (one) { return one.id === id; }); };
  const option = function (id) { return core.shop.options.find(function (one) { return one.id === id; }); };
  const number = function (id) { return site.numbers[id]; };
  const plan = function (wash, size) { return core.shop.plans.find(function (one) { return one.id === "month-" + number(wash) + "-" + size; }); };
  const book = function (wash, size) { return core.shop.packs.find(function (one) { return one.id === "book-" + number(wash) + "-" + size; }); };

  function washLines(wash, extras) {
    return [{ id: wash, qty: 1, variants: { size: choice.size }, options: extras || [] }];
  }

  /* What this wash costs if it is bought now, with the early bird price when the clock says so. */
  function priceNow(wash, extras) {
    const quote = core.local.quote({ kind: "code", lines: washLines(wash, extras) });
    return quote.ok ? quote.totalCents : item(wash).priceCents + sizeOf(choice.size).addCents;
  }

  function workMinutes(wash, extras) {
    return (extras || []).reduce(function (sum, id) { return sum + (option(id).minutes || 0); }, item(wash).prepMinutes);
  }

  // ---------------------------------------------------------------- the line and the clock

  /* Every row asks whether the shop is open. One answer lasts a second. */
  let hoursKept = null, hoursAt = 0;
  function hoursNow() {
    const now = core.time.now();
    if (!hoursKept || Math.abs(now - hoursAt) > 1000) { hoursKept = core.open(); hoursAt = now; }
    return hoursKept;
  }

  const minutesText = function (minutes) { return minutes < 3 ? "no wait" : minutes + " min"; };

  /* counting, open, empty, closed, paused, stale, offline: one word for how the line stands. */
  function standing() {
    const now = core.time.now(), hours = hoursNow();
    if (live.look) return live.look;
    if (live.paused) return "paused";
    if (hours.open === false || (hours.until && now > hours.until - site.lastCarMinutes * 60000)) return "closed";
    if (navigator.onLine === false && core.mode === "live") return "offline";
    if (!live.at) return live.failed ? "stale" : "counting";
    if (now - live.at > LINE_LIFE) return "stale";
    return live.lanes.some(function (lane) { return lane.cars > 0; }) ? "open" : "empty";
  }

  const payLanes = function () { return live.lanes.filter(function (lane) { return lane.id !== "paid"; }); };
  const shortest = function (lanes) { return Math.min.apply(null, lanes.map(function (lane) { return lane.waitMinutes; })); };

  /* The wait at the pay window plus the work, or null when there is no line to add it to. */
  function outIn(wash, extras) {
    const how = standing();
    if ((how !== "open" && how !== "empty") || worksIsOver(wash)) return null;
    return shortest(payLanes()) + workMinutes(wash, extras);
  }

  function minutesSaved() {
    if (standing() !== "open") return 0;
    const paid = live.lanes.find(function (lane) { return lane.id === "paid"; });
    return shortest(payLanes()) - paid.waitMinutes;
  }

  /* The last No. 4 goes in an hour before closing. Its closing time, when that has passed today. */
  function worksIsOver(wash) {
    const hours = hoursNow();
    return number(wash) === 4 && !!hours.open && !!hours.until && core.time.now() > hours.until - site.lastWorksMinutes * 60000 ? hours.until - site.lastWorksMinutes * 60000 : null;
  }

  function opensText() {
    const hours = hoursNow();
    if (!hours.next) return "Closed.";
    const next = core.time.parts(hours.next), now = core.time.parts(core.time.now());
    const day = next.date === now.date ? "" : core.time.label(hours.next, "weekday") + " ";
    return (hours.open && live.look !== "closed" ? "The last car has gone in. Opens " : "Closed. Opens ") + day + clockText(hours.next) + ".";
  }

  async function readLine() {
    if (live.look) return;
    const answer = await core.line();
    if (answer.ok && answer.lanes) Object.assign(live, { lanes: answer.lanes, paused: answer.paused, at: core.time.now(), failed: false });
    else live.failed = true;
    paintLive();
  }

  // ---------------------------------------------------------------- the lanes

  /* Each lane keeps its own cars, front of the line first, so one that moves up is the same car. */
  const lanes = {};
  all(".lane").forEach(function (el, i) {
    lanes[el.dataset.lane] = { el: el, road: el.querySelector(".lane__road"), min: el.querySelector(".lane__min"), say: el.querySelector("[data-say]"), name: el.querySelector(".lane__name"), cars: [], first: i * 3, next: i * 3, more: null, mine: null };
  });

  const GAP = 0.85, NOSE = 0.55;               // metres between two cars, and how far the first is under the roof
  const longOf = function (kind) { return CARS[kind][1]; };

  /* Puts a car so many metres behind the front of the line. They start one after the other, as cars in a line do. */
  function place(car, back, ppm, turn) {
    car.el.style.setProperty("--ppm", ppm + "px");
    car.el.style.transitionDelay = turn ? Math.min(turn, 6) * 140 + "ms" : "";
    car.el.style.transform = "translateX(" + -Math.round(back * ppm * 10) / 10 + "px)";
    return back + car.long;
  }

  /* How many cars this lane has room for, in metres, from the ones that stand there and the ones that would come next. */
  function roomFor(lane, count, room) {
    let used = -NOSE, n = 0, next = lane.next;
    while (n < count) {
      const long = n < lane.cars.length ? lane.cars[n].long : longOf(next++ % CARS.length);
      if (used + long > room) break;
      used += long + GAP;
      n += 1;
    }
    return n;
  }

  function paintLane(id, count, mine) {
    const lane = lanes[id], width = lane.road.clientWidth;
    if (!width) return;
    const ppm = parseFloat(getComputedStyle(lane.road).getPropertyValue("--ppm")) || 13;
    const own = mine ? MINE[choice.size] + GAP : 0, room = width / ppm - own;
    let shown = roomFor(lane, count, room);
    // The "+3" at the back needs its place too.
    if (count > shown) shown = Math.max(1, roomFor(lane, count, room - 34 / ppm));

    const served = lane.count > count;
    while (lane.cars.length > shown) {
      const gone = served ? lane.cars.shift() : lane.cars.pop();                 // served: from the front. Too narrow: from the back
      const el = gone.el;
      if (CoreKit.still() || !served) { el.remove(); continue; }
      el.classList.add("is-leaving");
      el.style.transitionDelay = "";
      el.style.transform = "translateX(" + (gone.long + 1.5) * ppm + "px)";      // on, in under the roof
      setTimeout(function () { el.remove(); }, 1500);
    }
    const added = [];
    while (lane.cars.length < shown) {
      const kind = lane.next % CARS.length;
      lane.next += 1;
      const car = { el: drawCar(kind, ppm), long: longOf(kind) };
      lane.cars.push(car);
      added.push(car);
      lane.road.append(car.el);
    }
    let back = -NOSE;
    lane.cars.forEach(function (car, i) { back = place(car, back, ppm, served ? i + 1 : 0) + GAP; });
    const key = mine ? mine + choice.size : "";
    if (lane.mine && lane.mine.key !== key) { lane.mine.el.remove(); lane.mine = null; }
    if (count > shown) {
      if (!lane.more) { lane.more = build("span", { class: "lane__more" }); lane.road.append(lane.more); }
      lane.more.textContent = "+" + (count - shown);
      lane.more.style.right = (back * ppm) + "px";
    } else if (lane.more) { lane.more.remove(); lane.more = null; }
    if (mine) {
      const fresh = !lane.mine;
      if (fresh) { lane.mine = { el: drawCar(null, ppm, { n: mine, size: choice.size }), long: MINE[choice.size], key: key }; lane.road.append(lane.mine.el); }
      place(lane.mine, count > shown ? back + 34 / ppm : back, ppm, served ? shown + 1 : 0);
      if (fresh) added.push(lane.mine);
    }
    // Only a car that really joined drives in, from the street. One that is drawn again because the page got wider is just there.
    if (lane.count !== undefined) added.forEach(function (car) {
      if (car !== lane.mine && count <= lane.count) return;
      const from = -(lane.road.getBoundingClientRect().left + width + 40);
      if (car.el.animate && !CoreKit.still()) car.el.animate([{ transform: "translateX(" + from + "px)" }, { transform: car.el.style.transform }], { duration: car === lane.mine ? 900 : 1500, easing: "cubic-bezier(.16,.68,.24,1)" });
    });
    lane.count = count;
  }

  function emptyLane(id) {
    const lane = lanes[id];
    lane.road.replaceChildren();
    Object.assign(lane, { cars: [], next: lane.first, more: null, mine: null, count: undefined });
    lane.min.textContent = "";
  }

  function lineWords(how) {
    const call = build("a", { href: "tel:" + core.shop.phone, text: core.shop.phoneLabel });
    if (how === "empty") return [build("b", { text: "No line. Drive in." })];
    if (how === "closed") return [build("b", {}, opensText().split(/(?<=\.) (?=Opens)/).map(function (part) { return build("span", { text: part + " " }); })), build("p", { text: "You can still buy. Codes are good any day." })].concat(sampleButton());
    if (how === "paused") return [build("b", { text: "We've stopped for now." }), build("p", {}, ["Codes are good any day. Call ", call, " to ask when we start again."])];
    if (how === "offline") return [build("b", { text: "You're offline." }), build("p", { text: "Prices still work. The line count and buying need a connection." })];
    const since = live.at ? "The line count stopped updating at " + clockText(live.at) + "." : "We can't get the line count right now.";
    return [build("b", { text: since }), build("p", {}, ["Call ", call, " and we'll tell you how long it is."])];
  }

  /* At night a demo has no line to show, so it offers one. */
  function sampleButton() {
    if (!core.shop.demo || live.look) return [];
    const button = build("button", { type: "button", class: "link", text: "Show a sample afternoon" });
    button.addEventListener("click", function () { useLook("busy"); paintLive(); });
    return [button];
  }

  let wordsShown = "";
  function paintLine() {
    const how = standing(), moving = how === "open" || how === "counting";
    const time = byId("line-time"), list = byId("lanes"), words = byId("line-say");
    const clock = clockText(live.at || core.time.now());
    time.textContent = how === "closed" ? core.time.label(core.time.now(), "weekday") + " " + clockText(core.time.now())
      : (core.shop.queue.sample ? "Sample line · " : "as of ") + clock;
    list.hidden = !moving;
    words.hidden = moving;
    if (moving) wordsShown = "";
    else {
      const made = build("div", {}, lineWords(how)), key = how + made.textContent;
      if (key !== wordsShown) { words.replaceChildren.apply(words, Array.from(made.childNodes)); wordsShown = key; }
      words.classList.toggle("line__say--long", how === "stale" || how === "offline");
    }
    if (how === "counting") return;
    if (!moving) { Object.keys(lanes).forEach(emptyLane); return; }
    live.lanes.forEach(function (lane) {
      const view = lanes[lane.id];
      if (!view) return;
      const waiting = view.road.querySelector(".lane__wait");
      if (waiting) waiting.remove();
      view.name.textContent = lane.name;
      view.say.textContent = lane.name + " lane: " + (lane.cars === 1 ? "1 car" : lane.cars + " cars") + ", " + (lane.waitMinutes < 3 ? "no wait" : "about " + lane.waitMinutes + " minutes");
      say(view.min, minutesText(lane.waitMinutes));
      paintLane(lane.id, lane.cars, lane.id === "paid" && choice.wash ? number(choice.wash) : null);
    });
  }

  // ---------------------------------------------------------------- the board

  const rows = {};
  const months = {};

  /* The plain row becomes a button. Same boxes, same place: nothing moves. */
  function buttonFrom(row, panel) {
    const head = row.querySelector(".row__head");
    const button = build("button", { type: "button", class: "row__head", "aria-expanded": "false", "aria-controls": panel });
    button.append.apply(button, Array.from(head.childNodes));
    head.replaceWith(button);
    return button;
  }

  all("[data-wash]").forEach(function (el) {
    const id = el.dataset.wash, n = number(id);
    const more = el.querySelector(".row__more"), text = el.querySelector(".row__text");
    more.id = "more-" + n;
    const host = build("div", { class: "glass" });
    more.prepend(build("div", { class: "paintwork" }, [host]));
    const buy = build("button", { type: "button", class: "buy" });
    buy.addEventListener("click", function () { window.Checkout.open("wash", rows[id].button.querySelector(".row__n"), buy); });
    const late = build("p", { class: "row__over row__late", hidden: "" });
    text.querySelector(".row__over").after(late, buy);
    rows[id] = {
      el: el, button: buttonFrom(el, more.id), more: more, host: host, glass: null, buy: buy, late: late,
      name: el.querySelector(".row__name"), what: el.querySelector(".row__in"), price: el.querySelector(".row__now .row__price"), out: el.querySelector(".row__now .row__out"),
      month: el.querySelector(".row__all .row__price"), over: el.querySelector(".row__over"), add: el.querySelector(".row__add"), link: el.querySelector(".row__month a")
    };
    rows[id].button.addEventListener("click", function () { pick(choice.wash === id ? null : id); });
    rows[id].link.addEventListener("click", function () { openMonth(id); });
  });

  function outWords(el, wash) {
    const extras = choice.wash === wash ? choice.extras : [];
    const out = outIn(wash, extras);
    const key = worksIsOver(wash) ? "over" : out === null ? "work" + workMinutes(wash, extras) : "out" + out;
    if (el.dataset.key === key) return;
    const first = !el.dataset.key;
    el.dataset.key = key;
    if (key === "over") el.replaceChildren("no more ", build("span", { class: "row__min", text: "today" }));
    else if (out === null) el.replaceChildren(build("span", { class: "row__min", text: "about " + workMinutes(wash, extras) + " min" }), " ", build("small", { text: "once it's your turn" }));
    else el.replaceChildren("out in about ", build("span", { class: "row__min", text: out + " min" }));
    if (!first && el.animate && !CoreKit.still()) el.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 150, easing: "linear" });
  }

  function extrasText(wash) {
    return item(wash).options.map(function (id) { return option(id).name.toLowerCase() + " " + core.money(option(id).priceCents); }).join(" · ");
  }

  function paintBoard() {
    washes.forEach(function (one) {
      const row = rows[one.id], facts = item(one.id), open = choice.wash === one.id;
      const extras = open ? choice.extras : [];
      say(row.name, facts.name, true);
      say(row.what, facts.desc, true);
      say(row.price, core.money(priceNow(one.id)));
      say(row.month, core.money(plan(one.id, choice.size).priceCents));
      outWords(row.out, one.id);
      row.el.classList.toggle("is-open", open);
      row.button.setAttribute("aria-expanded", String(open));
      row.buy.textContent = "Buy No. " + one.n + ", " + core.money(priceNow(one.id, extras));
      row.over.textContent = site.over[one.id];
      row.add.textContent = extras.length ? "With " + extras.map(function (id) { return option(id).name.toLowerCase(); }).join(", ") + "." : "Add at checkout: " + extrasText(one.id);
      row.link.textContent = "Or wash all month for " + core.money(plan(one.id, choice.size).priceCents);
      const over = worksIsOver(one.id);
      row.late.hidden = !over;
      if (over) row.late.textContent = "Today's last No. 4 went in at " + core.time.label(over, "time").replace(":00", "") + ". Buy one now and use it any day.";
    });
    all("[data-size]").forEach(function (input) { input.checked = input.value === choice.size; });
    paintCars();
    paintEarly();
  }

  /* The yellow car on the board is the visitor's: the size they picked, in the middle of each wash. */
  let sizeDrawn = "car";
  function paintCars() {
    if (sizeDrawn === choice.size) return;
    sizeDrawn = choice.size;
    byId("board").dataset.drives = sizeDrawn;
    all(".row__car").forEach(function (box, i) {
      box.querySelector("source").srcset = "img/bay-" + sizeDrawn + "-" + (i + 1) + ".webp";
      box.querySelector("img").src = "img/row-" + sizeDrawn + "-" + (i + 1) + ".webp";
    });
  }

  /* The other two sizes are fetched once the page is there, so the change is at once. */
  function fetchSizes() {
    const way = matchMedia("(min-width: 62rem)").matches ? "bay-" : "row-";
    ["suv", "oversize"].forEach(function (size) { washes.forEach(function (one) { new Image().src = "img/" + way + size + "-" + one.n + ".webp"; }); });
  }

  /* A deal that runs by the clock and is running now. */
  function paintEarly() {
    const now = core.time.parts(core.time.now()), el = byId("early");
    const minutes = function (text) { const p = text.split(":"); return p[0] * 60 + Number(p[1]); };
    const deal = core.shop.deals.find(function (one) { return one.cents && one.days && one.from && one.days.includes(now.dow) && now.minutes >= minutes(one.from) && now.minutes < minutes(one.to); });
    el.hidden = !deal;
    if (deal) el.textContent = deal.name + " till " + core.time.label(core.time.toMs(now.date, minutes(deal.to)), "time").replace(":00", "") + ": " + core.money(deal.cents) + " off any number.";
  }

  /* What the last visit bought on this phone, or null. checkout.js writes it. */
  function lastTime() {
    const last = core.recall("last");
    return last && item(last.wash) && sizeOf(last.size) ? last : null;
  }

  function paintAgain() {
    const last = lastTime(), box = byId("again");
    box.hidden = !last;
    if (!last) return box.replaceChildren();
    const size = choice.size;
    choice.size = last.size;
    const extras = (last.extras || []).filter(function (id) { return item(last.wash).options.includes(id); });
    const cents = priceNow(last.wash, extras);
    choice.size = size;
    const buy = build("button", { type: "button", class: "buy", text: "No. " + number(last.wash) + " again, " + core.money(cents) });
    buy.addEventListener("click", function () {
      Object.assign(choice, { wash: last.wash, size: last.size, extras: extras, tip: 0 });
      paint();
      showGlass(true);
      window.Checkout.open("wash", null, buy);
    });
    const forget = build("button", { type: "button", class: "link", text: "Not me" });
    forget.addEventListener("click", function () { core.remember("last", null); core.remember("me", null); paintAgain(); byId("board").querySelector("input").focus({ preventScroll: true }); });
    box.replaceChildren(buy, forget);
  }

  // ---------------------------------------------------------------- opening a row

  let nudge = null;                            // a scroll this page made to show the Buy button, and where it came from

  function showGlass(now) {
    washes.forEach(function (one) {
      const row = rows[one.id];
      if (choice.wash !== one.id) return;
      if (!row.glass) row.glass = window.SkylarkGlass(row.host);
      row.glass.write(one.n, { now: now });
    });
  }

  /* Runs `change` and keeps `el` where it is on the screen, whatever opened or closed above it. */
  function keepPlace(el, change) {
    const before = el.getBoundingClientRect().top;
    change();
    const moved = el.getBoundingClientRect().top - before;
    if (moved) window.scrollBy({ top: moved, behavior: "instant" });
  }

  function pick(id) {
    const row = rows[id || choice.wash];
    keepPlace(row.button, function () {
      choice.wash = id;
      choice.extras = [];
      choice.tip = 0;
      paint();
      showGlass(false);
    });
    if (!id) {
      if (nudge && Math.abs(window.scrollY - nudge.to) < 4) window.scrollTo({ top: nudge.from, behavior: CoreKit.still() ? "instant" : "smooth" });
      nudge = null;
      return;
    }
    const out = outIn(id, []);
    byId("announce").textContent = "No. " + number(id) + " " + item(id).name + ", " + priceNow(id) / 100 + " dollars" + (out === null ? "" : ", out in about " + out + " minutes");
    showBuy(row);
  }

  /* On a small screen a row near the bottom opens below the edge. Move just enough to show its button. */
  function showBuy(row) {
    const box = row.buy.getBoundingClientRect(), head = row.button.getBoundingClientRect();
    const foot = Math.max(box.bottom, row.host.getBoundingClientRect().bottom);
    const under = Math.min(foot + 14 - window.innerHeight, head.top - 4);
    if (under <= 0) { nudge = null; return; }
    nudge = { from: window.scrollY, to: window.scrollY + under };
    window.scrollTo({ top: nudge.to, behavior: CoreKit.still() ? "instant" : "smooth" });
  }

  // ---------------------------------------------------------------- by the month, books, gifts

  all("[data-month]").forEach(function (el) {
    const id = el.dataset.month, n = number(id);
    const join = build("button", { type: "button", class: "buy" });
    join.addEventListener("click", function () { window.Checkout.open("month", months[id].button.querySelector(".row__no"), join); });
    const more = build("div", { class: "row__more", id: "join-" + n }, [build("div", { class: "row__text" }, [join])]);
    el.append(more);
    months[id] = { el: el, button: buttonFrom(el, more.id), join: join, name: el.querySelector(".row__name"), what: el.querySelector(".row__in"), prices: all(".by-size", el) };
    months[id].button.addEventListener("click", function () {
      const next = choice.month === id ? null : id;
      keepPlace(months[id].button, function () { choice.month = next; paintMonth(); });
    });
  });

  function openMonth(id) { choice.month = id; paintMonth(); }

  function paintMonth() {
    washes.forEach(function (one) {
      const row = months[one.id], open = choice.month === one.id, cents = plan(one.id, choice.size).priceCents;
      row.el.classList.toggle("is-open", open);
      row.button.setAttribute("aria-expanded", String(open));
      say(row.name, item(one.id).name, true);
      // From which wash on the month is the cheaper way, at today's price for this size.
      const from = Math.floor(cents / (item(one.id).priceCents + sizeOf(choice.size).addCents)) + 1;
      say(row.what, "Costs less from your " + from + (["", "st", "nd", "rd"][from] || "th") + " wash", true);
      row.prices.forEach(function (el) {
        const size = el.dataset.for;
        el.classList.toggle("is-on", size === choice.size);
        el.querySelector(".row__price").textContent = core.money(plan(one.id, size).priceCents);
      });
      row.el.style.setProperty("--col", core.shop.variants[0].choices.indexOf(sizeOf(choice.size)) + 1);
      row.join.textContent = "Join for " + core.money(cents) + " a month";
    });
    all("[data-book]").forEach(function (cell) {
      const at = cell.dataset.book.indexOf("-");
      cell.lastChild.textContent = core.money(book(cell.dataset.book.slice(0, at), cell.dataset.book.slice(at + 1)).priceCents);
    });
  }

  function paintAhead() {
    const saved = minutesSaved();
    byId("ahead-n").textContent = choice.wash ? number(choice.wash) : "";
    say(byId("ahead-now"), saved >= 3 ? "use the Paid ahead lane. Right now that's about " + saved + " minutes sooner." : "skip the pay window.", true);
  }

  /* Words to choose from, one picked. Used for the gift amounts and the tip. values: [[value, label], ...] */
  function wordChoice(box, name, values, picked, onPick) {
    if (box.dataset.made !== String(values)) {
      box.dataset.made = String(values);
      all(".word", box).forEach(function (el) { el.remove(); });
      values.forEach(function (pair) {
        const input = build("input", { type: "radio", name: name, value: pair[0] });
        input.addEventListener("change", function () { onPick(pair[0]); });
        box.append(build("label", { class: "word" }, [input, build("span", { text: pair[1] })]));
      });
    }
    all("input", box).forEach(function (input) { input.checked = input.value === String(picked); });
  }

  /* The amounts of the shop, then "Other", which checkout asks about. */
  function amountChoices() {
    return core.shop.gift.amountsCents.map(function (cents) { return [cents, core.money(cents)]; }).concat([["other", "Other"]]);
  }

  function paintGift() {
    const listed = core.shop.gift.amountsCents.includes(choice.amount);
    wordChoice(byId("gift-amounts"), "gift-amount", amountChoices(), listed ? choice.amount : "other", function (value) {
      choice.amount = value === "other" ? null : value;
      paintGift();
    });
  }

  // ---------------------------------------------------------------- photos of the lot, when there are some

  function paintLot() {
    if (!site.photos.length || byId("lot")) return;
    const lot = build("section", { class: "lot", id: "lot", "aria-labelledby": "lot-title" }, [build("h2", { class: "band", id: "lot-title", text: "On the lot" })]);
    site.photos.forEach(function (photo) {
      const figure = build("figure", { style: "margin:0" }, [build("img", { src: photo.src, alt: photo.alt, width: photo.w, height: photo.h, loading: "lazy", decoding: "async" })]);
      if (photo.wash) figure.append(build("figcaption", { class: "band" }, [build("a", { href: "#no-" + number(photo.wash), text: "This is a No. " + number(photo.wash) })]));
      lot.append(figure);
    });
    byId("gift").after(lot);
  }

  /* The yellow car comes down its lane once, the first time it is seen. */
  (function () {
    const lane = byId("ahead-lane"), car = lane.querySelector(".ahead__car");
    if (!window.IntersectionObserver || !car.animate || CoreKit.still()) return;
    const seen = new IntersectionObserver(function (entries) {
      if (!entries.some(function (one) { return one.isIntersecting; })) return;
      seen.disconnect();
      car.animate([{ transform: "translateX(-100vw)" }, { transform: "none" }], { duration: 1900, easing: "cubic-bezier(.12,.62,.2,1)" });
    }, { threshold: 0.35 });
    seen.observe(lane);
  })();

  // ---------------------------------------------------------------- painting

  /* What moves with the clock and the line. */
  function paintLive() {
    paintLine();
    paintBoard();
    paintAhead();
    if (window.Checkout) window.Checkout.paint();
  }

  function paint() {
    paintLive();
    paintMonth();
    paintGift();
  }

  all("[data-size]").forEach(function (input) {
    input.addEventListener("change", function () { choice.size = input.value; paint(); });
  });
  all("[data-open]").forEach(function (button) {
    button.addEventListener("click", function () {
      const mode = button.dataset.open;
      window.Checkout.open(mode, null, button);
    });
  });

  // ---------------------------------------------------------------- looks: every state of the line, on request

  /* In a demo, index.html?look=busy shows a longer line, and long, empty, closed, paused, stale, offline
     and counting show the states a visitor meets on other days. */
  function useLook(name) {
    const cars = { busy: [1, 4, 3], long: [3, 9, 17], empty: [0, 0, 0] }[name];
    const words = { busy: "open", long: "open" };
    if (!cars && !["closed", "paused", "stale", "offline", "counting"].includes(name)) return;
    live.look = words[name] || name;
    live.at = core.time.now() - (name === "stale" ? 6 * 60000 : 0);
    if (cars) live.lanes = core.shop.queue.lanes.map(function (lane, i) { return { id: lane.id, name: lane.name, cars: cars[i], waitMinutes: cars[i] * core.shop.queue.perItemMinutes }; });
  }

  window.Skylark = {
    core: core, choice: choice, live: live, washes: washes, build: build, byId: byId, all: all, say: say,
    item: item, option: option, number: number, sizeOf: sizeOf, plan: plan, book: book, washLines: washLines, outIn: outIn, extrasText: extrasText,
    wordChoice: wordChoice, amountChoices: amountChoices, paint: paint, paintAgain: paintAgain, showGlass: showGlass
  };

  const asked = core.shop.demo ? new URLSearchParams(location.search).get("look") : null;
  if (asked) useLook(asked);
  paint();
  paintAgain();
  paintLot();

  window.addEventListener("load", function () { setTimeout(fetchSizes, 1200); });

  let width = 0;
  if (window.ResizeObserver) new ResizeObserver(function () {
    const now = byId("lanes").clientWidth;
    if (now !== width) { width = now; if (live.lanes) paintLine(); }
  }).observe(byId("lanes"));

  core.ready().then(readLine, function () { live.failed = true; paintLive(); });
  core.on("catalog", function () { paint(); paintAgain(); });
  // In a demo the owner's page may be open in another tab: follow it at once. Live, the timer below is enough.
  if (core.mode === "demo") core.on("line", readLine);
  setInterval(function () { if (!document.hidden) readLine(); }, LINE_EVERY);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) readLine(); });
  window.addEventListener("online", readLine);
  window.addEventListener("offline", paintLive);
})();
