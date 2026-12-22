/* The work order: what is ticked on the page, what it adds up to, and when the car can come in.

   `choice` holds everything the customer has picked and nothing that can be worked out from it. Every change goes
   through change(), which tidies the choice, saves it and paints the whole page from it, so no line of an earlier
   choice can stay behind. Answers that arrive late carry the number of the question they belong to, and are dropped
   when a newer question has been asked. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const Kit = window.CoreKit;
  const own = window.SHOP.site;
  const paper = window.Paper(core);
  const { MINUTE, $, all, make, shape, tickBox, set, say, dollars, exact, long, noon, dayName, clock, promised, sumRow, isEmail, field, wrongField } = paper;
  const ask = { days: core.days, next: core.next, open: core.open };      // looks.js puts others here, to show a full or a closed shop
  const PAGE = 14;                                  // days shown at a time
  const SAVED = "work-order:choice";
  const FIELDS = ["name", "email", "phone", "year", "make", "model", "color", "plate", "note"];

  const choice = {
    size: null, service: null, inside: null, options: [], seats: 0,
    code: null, giftCode: null, giftCents: 0,
    page: 0, date: null, slot: null, agreed: false,
    gone: []                                        // extras that were taken off, and why, until dismissed
  };
  let days = null;                                  // the page of days on show: [{ date, open: [bay, bay], reason }]
  let times = null;                                 // the free times of choice.date
  let asked = 0;                                    // the number of the newest question about the diary
  let diaryFor = "";                                // what the diary on show was asked for
  let codeAsked = 0;
  let codeTurned = false;                           // a code moved the order from a deposit to a saved card
  let lastRule = null;
  let booked = null;
  let step = null;                                  // the payment step while it is open: { label, busy, press(), drop(why) }

  function words(cents) { return core.money(cents).replace("$", "") + (cents === 100 ? " dollar" : " dollars"); }

  function longAloud(minutes) {
    const hours = Math.floor(minutes / 60), rest = minutes % 60;
    return [hours ? hours + (hours === 1 ? " hour" : " hours") : "", rest ? rest + " minutes" : ""].filter(Boolean).join(" ");
  }

  function longBetween(from, to) {
    if (to < 90) return from + " to " + to + " min";
    const half = function (m) { return m % 60 === 30 ? Math.floor(m / 60) + "\u00bd" : String(Math.round(m / 6) / 10); };
    return half(from) + " to " + half(to) + " hours";
  }

  function addDays(date, n) { return core.time.addDays(date, n); }

  /* ---------- the facts ---------- */

  function service(id) { return core.shop.services.find(function (one) { return one.id === id && !one.hidden; }) || null; }
  function option(id) { return core.shop.options.find(function (one) { return one.id === id; }) || null; }
  function sizes() { return core.shop.variants.find(function (one) { return one.id === "size"; }).choices; }
  function insides() { return core.shop.variants.find(function (one) { return one.id === "inside"; }).choices; }
  function hasInside(one) { return !!one && one.variants.indexOf("inside") !== -1; }
  function seatId(n) { return n ? "seat-" + n : null; }

  /* The price of a service on its own, for one size of vehicle. */
  function plainQuote(one, size) {
    const variants = { size: size };
    if (hasInside(one)) variants.inside = insides()[0].id;
    return core.local.quote({ kind: "booking", lines: [{ id: one.id, qty: 1, options: [], variants: variants }] });
  }

  const WHY = {
    odor: { short: "needs an interior service", long: "Ozone works from the inside. Tick an Interior Detail or a Full Detail first." },
    "ceramic-spray": { short: "goes over an Exterior or a Full Detail", long: "Ceramic spray goes over an Exterior Detail or a Full Detail. Tick one of those first." }
  };

  function whyNot(id) {
    if (id === "ceramic-spray" && choice.service === "polish") return "Not needed. Polish & Seal already ends with a six-month sealant.";
    return WHY[id] ? WHY[id].long : "That one doesn’t go with this service.";
  }

  function allowed(id) {
    const one = service(choice.service);
    return one ? one.options.indexOf(id) !== -1 : !WHY[id];
  }

  /* ---------- the choice ---------- */

  /* What the core is asked for. Null until there is a vehicle and a service. */
  function lines(guess) {
    const one = service(choice.service);
    if (!one || !choice.size) return null;
    const variants = { size: choice.size };
    if (hasInside(one)) {
      if (!choice.inside && !guess) return null;
      variants.inside = choice.inside || insides()[0].id;
    }
    const options = choice.options.concat(choice.seats ? [seatId(choice.seats)] : []);
    return [{ id: one.id, qty: 1, options: options, variants: variants }];
  }

  function request(guess) {
    const have = lines(guess);
    if (!have) return null;
    const wanted = { kind: "booking", lines: have };
    if (choice.code) wanted.code = choice.code;
    return wanted;
  }

  /* The sum. A gift card is known only to the store, so what it pays is laid over the engine's answer here. */
  function sum() {
    const wanted = request(true);
    if (!wanted) return null;
    let quote = core.local.quote(wanted);
    if (!quote.ok && wanted.code) { delete wanted.code; quote = core.local.quote(wanted); }
    if (!quote.ok || !choice.giftCents) return quote.ok ? quote : null;
    let now = Math.min(choice.giftCents, quote.dueNowCents);
    if (quote.dueNowCents - now > 0 && quote.dueNowCents - now < 50) now = quote.dueNowCents - 50;
    const later = Math.min(choice.giftCents - now, quote.dueLaterCents);
    return Object.assign({}, quote, { giftCents: now + later, dueNowCents: quote.dueNowCents - now, dueLaterCents: quote.dueLaterCents - later });
  }

  /* The first thing that is still missing: the number of its box. */
  function missing() {
    if (!choice.size) return 1;
    const one = service(choice.service);
    if (!one) return 2;
    if (hasInside(one) && !choice.inside) return 3;
    if (!choice.slot) return 6;
    if (fieldMistakes().length) return 7;
    if (!choice.agreed) return 8;
    return 0;
  }

  function change(next) {
    if (booked) return undefined;
    if (!free()) return paint();
    const terms = termsNow();
    Object.assign(choice, next);
    tidy();
    if (termsNow() !== terms) choice.agreed = false;           // the tick stood for the other terms
    save();
    paint();
    openDiary();
  }

  /* While the payment step is open the order in it is the one that was sent. A change closes it; during the payment
     itself nothing can be changed. */
  function free() {
    if (step && step.busy) return false;
    if (step) step.drop("That changes the order, so the payment step is closed. Nothing was charged.");
    return true;
  }

  function setStep(next) {
    step = next;
    $("order").classList.toggle("is-paying", !!step);
    paintButton(sum());
  }

  function termsNow() { const quote = sum(); return quote ? quote.policy.type + quote.policy.sentences.cancel : ""; }

  /* Takes off what no longer goes with the rest, and says so. */
  function tidy() {
    const one = service(choice.service);
    choice.gone = choice.gone.filter(function (id) { return choice.options.indexOf(id) === -1 && !allowed(id); });
    if (one) {
      choice.options = choice.options.filter(function (id) {
        if (one.options.indexOf(id) !== -1) return true;
        if (choice.gone.indexOf(id) === -1) choice.gone.push(id);
        return false;
      });
      if (choice.seats && one.options.indexOf(seatId(choice.seats)) === -1) choice.seats = 0;
    }
  }

  function save() {
    const kept = Object.assign({}, choice, { giftCents: 0, agreed: false, fields: {} });
    FIELDS.forEach(function (name) { kept.fields[name] = $("f-" + name).value; });
    try { sessionStorage.setItem(SAVED, JSON.stringify(kept)); } catch (error) { /* a private window: the page still works */ }
  }

  function restore() {
    let kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(SAVED)); } catch (error) { /* nothing usable was kept */ }
    if (!kept) return;
    FIELDS.forEach(function (name) { if (kept.fields && kept.fields[name]) $("f-" + name).value = kept.fields[name]; });
    fill(kept);
    ["code", "page", "date", "slot"].forEach(function (name) { if (kept[name]) choice[name] = kept[name]; });
    if (kept.giftCode) useCode(kept.giftCode, true);
  }

  /* Ticks from an earlier order. Anything the shop no longer sells is left out. */
  function fill(old) {
    const has = function (list, id) { return list.some(function (one) { return one.id === id; }) ? id : null; };
    choice.size = has(sizes(), old.size);
    choice.service = service(old.service) ? old.service : null;
    choice.inside = has(insides(), old.inside);
    choice.options = (old.options || []).filter(function (id) { return option(id); });
    choice.seats = Number(old.seats) || 0;
  }

  /* ---------- prices, typed over ---------- */

  let typing = 0;

  /* cells: [[price element, its new words]]. The new words are there at once. Over them the old ones are typed away
     from left to right, one row 18 ms after the row above, and it is all over in 240 ms. */
  function typeOver(cells) {
    cancelAnimationFrame(typing);
    all(".price__over").forEach(function (node) { node.remove(); });
    all(".price.is-typing").forEach(function (node) { node.classList.remove("is-typing"); });
    const jobs = cells.map(function (cell) {
      const now = cell[0].querySelector(".price__now"), before = now.textContent, wide = Math.max(before.length, cell[1].length);
      now.textContent = cell[1];
      return { price: cell[0], from: before.padStart(wide), to: cell[1].padStart(wide), wide: wide };
    });
    if (Kit.still() || !jobs.length) return;
    const last = 18 * (jobs.length - 1), each = Math.max(80, 240 - last);
    jobs.forEach(function (job, i) {
      job.start = 18 * i;
      job.done = make("span"); job.head = make("b"); job.rest = make("span", job.from);
      job.over = make("span", null, { className: "price__over" });
      job.over.setAttribute("aria-hidden", "true");
      job.over.append(job.done, job.head, job.rest);
      job.price.append(job.over);
      job.price.classList.add("is-typing");
    });
    let began = null;
    function frame(at) {
      if (began === null) began = at;
      let busy = false;
      jobs.forEach(function (job) {
        const n = Math.floor((at - began - job.start) / each * (job.wide + 1));
        if (job.over === null) return;
        if (n > job.wide) { job.over.remove(); job.over = null; job.price.classList.remove("is-typing"); return; }
        busy = true;
        if (n < 0) return;
        job.done.textContent = job.to.slice(0, n);
        job.head.textContent = n < job.wide ? "0" : "";
        job.rest.textContent = job.from.slice(n + 1);
      });
      if (busy) typing = requestAnimationFrame(frame);
    }
    typing = requestAnimationFrame(frame);
  }

  let paintedSize = null;

  /* Every price on the page, from the catalog. With a vehicle ticked, its own; without, from the smallest to the largest. */
  function paintPrices(quietly) {
    const typed = [], list = sizes();
    all("#matrix .svc").forEach(function (row) {
      const one = service(row.dataset.service);
      row.hidden = !one;
      if (!one) return;
      say(row.querySelector(".svc__name"), one.name);
      say(row.querySelector(".svc__desc"), one.desc);
      const quotes = {};
      list.forEach(function (size) { quotes[size.id] = plainQuote(one, size.id); });
      const mine = quotes[choice.size], low = quotes[list[0].id], high = quotes[list[list.length - 1].id];
      const text = mine ? dollars(mine.totalCents) : dollars(low.totalCents) + " to " + dollars(high.totalCents).replace("$", "");
      typed.push([row.querySelector(".svc__one .price"), text]);
      say(row.querySelector(".svc__one .sr"), mine ? words(mine.totalCents) : dollars(low.totalCents).replace("$", "") + " to " + words(high.totalCents));
      say(row.querySelector(".svc__one .svc__time"), mine ? long(mine.minutes) : longBetween(low.minutes, high.minutes));
      all(".svc__col", row).forEach(function (cell) {
        const quote = quotes[cell.dataset.size];
        const price = cell.querySelector(".price");
        if (cell.dataset.size === choice.size && !quietly) typed.push([price, dollars(quote.totalCents)]);
        else say(price.querySelector(".price__now"), dollars(quote.totalCents));
        say(cell.querySelector(".svc__time"), long(quote.minutes));
      });
    });
    all("#sheet-rows tr").forEach(function (row) {
      const one = service(row.dataset.service);
      row.hidden = !one;
      if (!one) return;
      say(row.querySelector("a"), one.name);
      all("td", row).forEach(function (cell) {
        const quote = plainQuote(one, cell.dataset.size);
        say(cell.querySelector(".price__now"), dollars(quote.totalCents));
        say(cell.querySelector(".sheet__time"), long(quote.minutes));
      });
    });
    all("tr[data-option], label[data-option]").forEach(function (row) {
      const one = option(row.dataset.option);
      row.hidden = !one || !!one.hidden;
      if (one) say(row.querySelector(".price__now"), dollars(one.priceCents));
    });
    all("tr[data-inside]").forEach(function (row) {
      const one = insides().find(function (inside) { return inside.id === row.dataset.inside; });
      if (one && one.addCents) say(row.querySelector(".price__now"), dollars(one.addCents));
    });
    all("[data-size]").forEach(function (cell) { cell.classList.toggle("is-size", cell.dataset.size === choice.size); });
    const at = list.findIndex(function (size) { return size.id === choice.size; });
    $("col").hidden = at < 0;
    if (at >= 0) $("matrix").style.setProperty("--at", at);
    if (quietly) typed.forEach(function (cell) { say(cell[0].querySelector(".price__now"), cell[1]); });
    else typeOver(typed);
    paintedSize = choice.size;
  }

  /* ---------- the page, painted from the choice ---------- */

  function paint() {
    const one = service(choice.service), quote = sum(), real = !!lines();
    paintTicks(one);
    if (paintedSize !== choice.size) paintPrices();
    paintSum(one, quote, real);
    paintDeposit(quote, real);
    ["6", "7", "8"].forEach(function (n) {
      $({ 6: "when", 7: "who", 8: "deposit" }[n]).hidden = !real;
      $("wait-" + n).hidden = real;
      say($("wait-" + n), one && choice.size ? "After you tick the inside." : "After you pick a service.");
    });
    paintDates();
    paintButton(quote);
    lastRule = quote && real ? quote.policy.type : null;
  }

  function paintTicks(one) {
    const at = { size: choice.size, service: choice.service, inside: choice.inside, seats: String(choice.seats) };
    all("#order input[type=radio]").forEach(function (input) { input.checked = input.value === at[input.name]; });
    all("#order input[name=option]").forEach(function (input) {
      input.checked = choice.options.indexOf(input.value) !== -1;
      const row = input.closest(".row"), about = row.querySelector(".row__desc"), extra = option(input.value);
      const covered = input.value === "ceramic-spray" && choice.service === "polish";
      if (extra) say(about, covered ? whyNot(input.value) : extra.desc || "");
    });
    $("order").elements.agree.checked = choice.agreed;
    const needed = !one || hasInside(one);
    $("inside-rows").hidden = !needed;
    $("inside-skip").hidden = needed;
    const seat = choice.seats ? option(seatId(choice.seats)) : null;
    const place = $("seats-price");
    place.replaceChildren();
    if (seat) {
      const price = make("span", null, { className: "price" });
      price.append(make("span", dollars(seat.priceCents), { className: "price__now" }));
      place.append(price, make("span", "+ " + long(seat.minutes), { className: "row__time" }));
    }
    [1, 2, 3].forEach(function (n) { if ((n === 1 && choice.size) || (n === 2 && one) || (n === 3 && choice.inside)) clearMiss(n); });
    if (choice.slot) clearMiss(6);
    if (choice.agreed) clearMiss(8);
  }

  /* ---------- box 5 ---------- */

  let shownTotal = null, fresh = 0;

  function paintSum(one, quote, real) {
    const rows = [];
    if (quote) {
      rows.push.apply(rows, paper.rowsOf(quote.lines[0], !!choice.inside));
      quote.discounts.forEach(function (d) { rows.push(["Code " + d.label, -d.cents]); });
      if (quote.giftCents) rows.push(["Gift card", -quote.giftCents]);
    } else {
      if (one) rows.push([one.name, null]);
      choice.options.concat(choice.seats ? [seatId(choice.seats)] : []).forEach(function (id) { rows.push([option(id).name, option(id).priceCents]); });
    }
    const body = $("lines");
    body.replaceChildren();
    rows.forEach(function (row) { body.append(sumRow(row[0], row[1] === null ? "" : exact(row[1]))); });
    choice.gone.forEach(function (id) {
      const row = sumRow("Removed: " + option(id).name + " (" + (WHY[id] ? WHY[id].short : "not with this service") + ")", "");
      const off = make("button", "Dismiss", { type: "button" });
      off.addEventListener("click", function () { change({ gone: choice.gone.filter(function (other) { return other !== id; }) }); });
      row.className = "is-gone";
      row.lastChild.append(off);
      body.append(row);
    });
    while (body.children.length < 3) { const blank = sumRow("", ""); blank.className = "blank"; body.append(blank); }

    const between = one && !choice.size ? sizes().map(function (z) { return plainQuote(one, z.id); }) : null;
    let total = "", aloud = "", range = false;
    if (quote) {
      total = exact(quote.totalCents - quote.giftCents);
      aloud = "Total " + words(quote.totalCents - quote.giftCents) + ", about " + longAloud(quote.minutes) + " in the shop.";
    } else if (between) {
      const top = between[between.length - 1];
      range = true;
      total = dollars(between[0].totalCents) + " to " + dollars(top.totalCents).replace("$", "");
      aloud = one.name + ", " + dollars(between[0].totalCents).replace("$", "") + " to " + words(top.totalCents) + ". Tick your vehicle for the exact price.";
    }
    say($("t-time"), quote ? long(quote.minutes) : "");
    say($("t-total"), total);
    say($("t-now"), quote && real ? exact(quote.dueNowCents) : "");
    say($("t-later"), quote && real ? exact(quote.dueLaterCents) : "");
    $("t-total").classList.toggle("is-range", range);

    const bar = $("sum");
    bar.replaceChildren();
    bar.append(quote ? dollars(quote.totalCents - quote.giftCents) : total || "$");
    if (!total) bar.append(make("i"));
    bar.classList.toggle("is-range", range);
    if (total && shownTotal !== null && total !== shownTotal) {
      clearTimeout(fresh);
      [bar, $("t-total")].forEach(function (node) { node.classList.add("is-new"); });
      fresh = setTimeout(function () { [bar, $("t-total")].forEach(function (node) { node.classList.remove("is-new"); }); }, 600);
    }
    shownTotal = total;

    const rule = quote && real ? quote.policy.type : null;
    const note = rule === "card" ? "No deposit now. We save your card." : rule === "deposit" ? "This one takes a $50 deposit now.".replace("$50", dollars(quote.policy.depositCents)) : "";
    say($("rule-note"), note);
    if (aloud) say($("speak"), aloud + (rule && lastRule && rule !== lastRule ? " " + note : ""));
  }

  /* ---------- box 8, before the commit ---------- */

  function paintDeposit(quote, real) {
    if (!quote || !real || booked || step) return;
    say($("d-total"), exact(quote.totalCents));
    say($("d-now"), exact(quote.dueNowCents));
    say($("d-later"), exact(quote.dueLaterCents));
    const card = quote.policy.type === "card";
    if (!card) codeTurned = false;
    say($("terms-now"), codeTurned && card ? "Your code brings this under " + dollars(core.shop.policy.under.cents) + ", so no deposit. We save a card instead."
      : card ? "No deposit on this one. We keep a card on file."
        : dollars(quote.policy.depositCents) + " now holds your day and comes off the bill.");
    // With a day picked the core names the hour until which it is free.
    const dated = choice.slot ? core.local.quote(Object.assign(request(), { slot: { start: choice.slot.start } })) : null;
    say($("terms-cancel"), (dated && dated.ok ? dated : quote).policy.sentences.cancel);
  }

  /* ---------- the one button: always the next thing to do ---------- */

  function commitWords(quote) {
    if (quote.dueNowCents) return "Pay " + dollars(quote.dueNowCents) + " deposit";
    return quote.policy.type === "card" ? "Save card and book" : "Book it";
  }

  function paintButton(quote) {
    if (booked) return;
    if (step) {
      all("[data-go]").forEach(function (button) {
        say(button, step.busy ? "One moment" : step.label);
        if (step.busy) button.setAttribute("aria-disabled", "true"); else button.removeAttribute("aria-disabled");
      });
      return;
    }
    const next = missing();
    const label = next === 1 ? "Next: your car" : next === 2 ? "Next: the service" : next === 3 ? "Next: the inside"
      : next === 6 ? (choice.date && times && times.length ? "Pick a time" : "Pick a day") : next === 7 ? "Your details" : commitWords(quote);
    all("[data-go]").forEach(function (button) { button.removeAttribute("aria-disabled"); say(button, button.closest("#sheet") && quote ? commitWords(quote) : label); });
  }

  const MISSING = { 1: "Tick your vehicle first.", 2: "Tick a service.", 3: "Tick the box that’s closest. We check it with you at drop-off.", 8: "Tick the box to say you’ve read the terms." };

  /* First press: go to the box. Pressed again while looking at it: say what it needs. */
  function go(fromSheet) {
    if (step) return step.press();
    const next = missing();
    if (!next) return page.onBook();
    if (next === 6 && tooLong()) return goTo($("day-says"));
    const box = $("box-" + next), place = box.getBoundingClientRect();
    const there = place.top > -40 && place.top < innerHeight * .5;
    if (next === 7) { if (there || fromSheet) showFieldMistakes(); else settle(box, $("f-name")); if (!there) goTo(box); return; }
    if (there || fromSheet || next === 8) miss(next, next === 6 ? (choice.date && times && times.length ? "Pick a drop-off time." : "Pick a day first.") : MISSING[next]);
    if (next === 8) $("agree-row").scrollIntoView({ behavior: Kit.still() ? "auto" : "smooth", block: "center" });
    else goTo(box);
    settle(box, box.querySelector(next === 6 ? "button" : "input"));
  }

  function goTo(node) { node.scrollIntoView({ behavior: Kit.still() ? "auto" : "smooth", block: "start" }); }

  /* The keyboard follows, but a phone's own keyboard is not thrown up before the box is on the screen. */
  function settle(box, node) {
    if (!node) return;
    if (matchMedia("(pointer: coarse)").matches && node.matches("input:not([type=radio]):not([type=checkbox])")) return;
    node.focus({ preventScroll: true });
  }

  function miss(n, words, isNote) {
    const node = $("miss-" + n);
    node.setAttribute("role", "alert");
    node.hidden = false;
    say(node, words);
    node.classList.toggle("is-note", !!isNote);                // not a mistake: news about the order
    if (missing() === n) $("box-" + n).classList.add("is-missed");
  }

  function clearMiss(n) {
    $("miss-" + n).hidden = true;
    say($("miss-" + n), "");
    $("box-" + n).classList.remove("is-missed");
  }

  /* ---------- box 6: the diary ---------- */

  const bays = core.shop.resources.filter(function (one) { return one.kind === "bay"; });

  function tooLong() { const quote = sum(); return !!quote && quote.minutes > own.dayMinutes; }

  /* Asks for the days when the job has changed: a longer job fits fewer of them. */
  function openDiary(force, taken) {
    const have = lines();
    if (!have || booked || step) return;
    const key = JSON.stringify(have) + choice.page;
    if (key === diaryFor && !force) return;
    diaryFor = key;
    const question = ++asked;
    if (tooLong()) {
      say($("book-line"), "");
      days = [];
      times = null;
      choice.date = choice.slot = null;
      $("days").replaceChildren();
      ["earlier", "later", "times-box"].forEach(function (id) { $(id).hidden = true; });
      document.querySelector(".key").hidden = true;
      dayWords("This one takes two days. Call " + core.shop.phoneLabel + " to set it up.");
      paintDates();
      paintButton(sum());
      return;
    }
    document.querySelector(".key").hidden = false;
    const from = addDays(core.time.today(), choice.page * PAGE);
    if (!days || !days.length || days.from !== from) paintDays(from, null);
    say($("book-line"), "Checking the book");
    const held = choice.slot;
    Promise.all(bays.map(function (bay) { return ask.days({ lines: have, from: from, count: PAGE, resourceId: bay.id }); }).concat(
      choice.date ? [core.slots({ lines: have, date: choice.date })] : [])).then(function (answers) {
      if (question !== asked) return;
      const bad = answers.find(function (answer) { return !answer.ok; });
      if (bad) return diaryFailed(bad.error);
      say($("book-line"), core.shop.demo ? "Sample openings." : "");
      days = answers[0].days.map(function (day, i) {
        return { date: day.date, open: bays.map(function (bay, b) { return answers[b].days[i].open; }), reason: day.reason, message: day.message };
      });
      days.from = from;
      if (choice.date) {
        times = answers[bays.length].slots;
        const still = held && times.find(function (slot) { return slot.start === held.start; });
        if (held && !still) {
          choice.slot = null;
          dayWords(taken ? "Someone just took " + short(held.start) + ". Pick another time."
            : "That change makes the job too long for " + dayName(choice.date) + " at " + short(held.start) + ". Pick another time.");
          say($("speak"), $("day-says").textContent);
          if (!times.length) choice.date = null;
        } else if (held) choice.slot = still;
        if (!times.length && !held) choice.date = null;
        save();
      } else dayWords("");
      paintDays(from, days);
      paintTimes();
      paintDates();
      paintButton(sum());
      if (!days.some(isOpen)) nothingHere(have, question);
    }, function () { if (question === asked) diaryFailed(null); });
  }

  function diaryFailed(error) {
    diaryFor = "";
    say($("book-line"), "");
    $("days").replaceChildren();
    dayWords(navigator.onLine === false ? OFFLINE : (error && error.message) || "We can’t reach the book right now.");
    const again = make("button", "Try again", { type: "button", className: "link" });
    again.addEventListener("click", function () { dayWords(""); openDiary(true); });
    $("day-says").append(" ", again);
  }

  function isOpen(day) { return day.open.some(Boolean); }

  /* A page without an opening: where the next one is, or that there is none for weeks. */
  function nothingHere(have, question) {
    ask.next({ lines: have, scan: 30 }).then(function (answer) {
      if (question !== asked || !answer.ok) return;
      const slot = (answer.slots || [])[0];
      if (!slot) return dayWords("Nothing open in the next four weeks. Tap the day you want most, leave your email, and we’ll write if it opens.");
      dayWords("Full these two weeks. Next open: ");
      $("day-says").append(dayLink(core.time.parts(slot.start).date), ".");
    });
  }

  function short(ms) { return clock(ms).replace(/ [AP]M/, ""); }

  function dayWords(text) { $("day-says").replaceChildren(set(text || "")); }

  function dayLink(date) {
    const link = make("button", dayName(date), { type: "button", className: "link" });
    link.addEventListener("click", function () {
      const today = noon(core.time.today());
      choice.page = Math.floor(Math.round((noon(date) - today) / (1440 * MINUTE)) / PAGE);
      pickDay(date);
    });
    return link;
  }

  function dayText(day) {
    const open = day.open.filter(Boolean).length;
    if (open) return open + (open === 1 ? " bay open" : " bays open");
    if (day.reason === "too_soon") return "Too late today";
    const hours = core.shop.hoursOn[day.date];
    if (day.reason === "short_day") return hours && hours.length ? "Closes " + clock(core.time.toMs(day.date, hours[hours.length - 1][1])).replace(":00", "") : "Too short";      // open, but not for as long as this job takes
    if (day.reason === "closed") return "Closed";
    return "Full";
  }

  function paintDays(from, list) {
    const holder = $("days"), had = document.activeElement && document.activeElement.dataset.date;
    holder.replaceChildren();
    for (let i = 0; i < PAGE; i += 1) {
      const date = addDays(from, i), day = list && list[i], parts = core.time.parts(noon(date));
      if (!core.shop.hours[parts.dow].length && !core.shop.hoursOn[date]) continue;
      const name = dayName(date).split(" "), text = day ? dayText(day) : "";
      const cell = make("button", null, { type: "button", className: "day" });
      cell.dataset.date = date;
      const head = make("span", null, { className: "day__date" });
      head.append(make("b", name[0]), name[1] + " " + name[2]);
      const left = make("span", null, { className: "day__left" });
      if (!day) {
        cell.classList.add("is-loading");
        left.append(make("i"), make("i"), make("i"));
      } else {
        const full = text === "Full";
        cell.classList.toggle("is-full", full);
        cell.classList.toggle("is-shut", !isOpen(day) && !full);
        cell.setAttribute("aria-pressed", String(choice.date === date));
        if (isOpen(day)) head.after(tickBox());
        if (isOpen(day)) {
          const squares = make("span", null, { className: "bays" });
          squares.setAttribute("aria-hidden", "true");
          day.open.forEach(function (free) { squares.append(make("span", null, { className: free ? "bay" : "bay bay--full" })); });
          left.append(squares);
        }
        left.append(text);
        cell.addEventListener("click", function () { tapDay(day, text); });
      }
      cell.append(head);
      if (day && isOpen(day)) cell.append(tickBox());
      cell.append(left);
      holder.append(cell);
      if (had === date) cell.focus({ preventScroll: true });
    }
    $("earlier").hidden = choice.page === 0;
    $("later").hidden = (choice.page + 1) * PAGE >= core.shop.booking.horizonDays;
  }

  function tapDay(day, text) {
    if (isOpen(day)) return pickDay(day.date);
    if (text === "Too late today") return dayWords("We need " + Math.round(core.shop.booking.leadMinutes / 60) + " hours. Call " + core.shop.phoneLabel + " for today.");
    if (text !== "Full") return dayWords(text === "Closed" ? "We’re closed " + dayName(day.date) + "." : day.message || "The job doesn’t fit before we close on " + dayName(day.date) + ".");
    fullDay(day.date);
  }

  /* A full day still answers: the next open one, or a note when this one frees up. */
  function fullDay(date) {
    const have = lines(), question = asked;
    dayWords("Full that day. ");
    const later = days.find(function (day) { return day.date > date && isOpen(day); });
    if (later) $("day-says").append("Next open: ", dayLink(later.date), ". ");
    const open = make("button", "Tell me if " + dayName(date) + " opens up", { type: "button", className: "link" });
    $("day-says").append(open);
    open.addEventListener("click", function () {
      if (question === asked) open.replaceWith(waitForm(have, date));
      const first = $("f-w-name");
      if (first) first.focus();
    });
  }

  function waitForm(have, date) {
    const form = make("div", null, { className: "waiting" }), pair = make("div", null, { className: "fields" });
    pair.append(field("w-name", "Name", { autocomplete: "name", value: $("f-name").value }), field("w-email", "Email", { type: "email", autocomplete: "email", inputMode: "email", value: $("f-email").value }));
    const send = make("button", "Tell me if it opens", { type: "button", className: "hollow" }), idem = core.idem();
    const line = make("div"); line.append(send);
    form.append(pair, line);
    form.addEventListener("keydown", function (event) { if (event.key === "Enter" && event.target.tagName === "INPUT") send.click(); });
    send.addEventListener("click", function () {
      const name = $("f-w-name").value.trim(), email = $("f-w-email").value.trim();
      wrongField("w-name", name ? "" : "We need a name.");
      wrongField("w-email", isEmail(email) ? "" : email ? "That email doesn’t look right." : "We need an email to write to.");
      if (!name || !isEmail(email)) return (name ? $("f-w-email") : $("f-w-name")).focus();
      if (send.getAttribute("aria-disabled") === "true") return;
      send.setAttribute("aria-disabled", "true");
      core.wait.join({ lines: have, date: date, client: { name: name, email: email }, idem: idem }).then(function (answer) {
        send.removeAttribute("aria-disabled");
        if (!form.isConnected) return;
        if (!answer.ok) { wrongField("w-email", answer.error.message); return; }
        dayWords("You’re on the list for " + dayName(date) + ". We email the first person waiting." + (core.mode === "demo" ? " In the real one your place on the list comes by email." : ""));
        if (answer.token) $("day-says").append(" ", make("a", core.mode === "demo" ? "Open it here" : "Your place on the list", { className: "link", href: core.shop.links.manage + "#w=" + encodeURIComponent(answer.token) }));
      });
    });
    return form;
  }

  function pickDay(date) {
    if (!free()) return;
    choice.date = date;
    choice.slot = null;
    times = null;
    dayWords("");
    save();
    const from = addDays(core.time.today(), choice.page * PAGE);
    if (!days || days.from !== from) return openDiary(true);
    all(".day").forEach(function (cell) { cell.setAttribute("aria-pressed", String(cell.dataset.date === date)); });
    paintTimes();
    paintDates();
    paintButton(sum());
    const question = ++asked;
    core.slots({ lines: lines(), date: date }).then(function (answer) {
      if (question !== asked) return;
      if (!answer.ok) return diaryFailed(answer.error);
      times = answer.slots;
      paintTimes();
      paintButton(sum());
    });
  }

  function paintTimes() {
    const holder = $("times");
    $("times-box").hidden = !choice.date || (times && !times.length);
    if (!choice.date) return;
    say($("times-head"), "Drop-off time, " + dayName(choice.date));
    holder.replaceChildren();
    if (!times) { holder.append(make("span", "Checking the book", { className: "time" })); return; }
    times.forEach(function (slot) {
      const cell = make("button", null, { type: "button", className: "time" });
      cell.append(tickBox(), set(clock(slot.start)));
      cell.setAttribute("aria-pressed", String(!!choice.slot && choice.slot.start === slot.start));
      cell.addEventListener("click", function () {
        if (!free()) return;
        choice.slot = slot;
        dayWords("");
        save();
        all(".time", holder).forEach(function (other) { other.setAttribute("aria-pressed", String(other === cell)); });
        clearMiss(6);
        paintDates();
        paintDeposit(sum(), !!lines());
        paintButton(sum());
        say($("speak"), "Date in " + $("date-in").textContent + ". Promised " + $("promised").textContent + ".");
      });
      holder.append(cell);
    });
  }

  function paintDates() {
    $("dates").hidden = !choice.slot;
    if (!choice.slot) return;
    say($("date-in"), dayName(core.time.parts(choice.slot.start).date) + ", " + clock(choice.slot.start));
    say($("promised"), clock(promised(choice.slot.end)));
  }

  /* Someone else took the time while this customer was paying. Three others, and everything else stays filled in. */
  function slotTaken(next) {
    const was = choice.slot;
    choice.slot = null;
    dayWords("Someone just took " + (was ? short(was.start) : "that time") + ". " + (next && next.length ? "These are the next three. " : "") + "Your order is still filled in.");
    if (next && next.length) {
      const row = make("div", null, { className: "times times--next" }), day = function (slot) { return core.time.parts(slot.start).date; };
      const oneDay = !!was && next.every(function (slot) { return day(slot) === day(was); });
      row.classList.toggle("is-one-day", oneDay);
      next.slice(0, 3).forEach(function (slot) {
        const cell = make("button", null, { type: "button", className: "time" });
        cell.append(tickBox(), (oneDay ? "" : dayName(day(slot)) + ", ") + set(clock(slot.start)));
        cell.addEventListener("click", function () {
          choice.date = day(slot);
          choice.slot = slot;
          dayWords("");
          diaryFor = "";
          change({});
        });
        row.append(cell);
      });
      $("day-says").append(row);
    }
    paintDates();
    paintButton(sum());
    openDiary(true);
    goTo($("day-says"));
  }

  /* ---------- box 5: a code or a gift card ---------- */

  function useCode(typed, quietly) {
    const code = String(typed || "").trim().toUpperCase(), question = ++codeAsked, wanted = request(true), out = $("code-say");
    out.classList.remove("is-bad");
    if (!code) { say(out, ""); return change({ code: null, giftCode: null, giftCents: 0 }); }
    if (!wanted) { if (!quietly) say(out, "Tick your vehicle and a service first."); return undefined; }
    const before = sum().policy.type;
    delete wanted.code;
    const bad = function (words) { if (quietly) return; out.classList.add("is-bad"); say(out, words); $("f-code").focus(); };
    say(out, "Looking it up");
    return core.quote(Object.assign({}, wanted, { code: code })).then(function (answer) {
      if (question !== codeAsked) return undefined;
      if (answer.ok && answer.discountCode) {
        change({ code: code });
        const now = sum();
        codeTurned = before === "deposit" && now.policy.type === "card";
        paintDeposit(now, !!lines());
        $("f-code").value = "";
        return say(out, code + " takes " + dollars(answer.discountCents) + " off.");
      }
      if (!answer.ok && answer.error.code !== "code_invalid") return bad(answer.error.message);
      return core.gift.check(code).then(function (gift) {
        if (question !== codeAsked) return undefined;
        if (!gift.ok) return bad(gift.error.code === "gift_empty" ? gift.error.message : "We don’t know that code.");
        change({ giftCode: code, giftCents: gift.balanceCents });
        $("f-code").value = "";
        return say(out, "Gift card with " + dollars(gift.balanceCents) + " on it. It pays the deposit first.");
      });
    });
  }

  /* ---------- box 7 ---------- */

  function typedIn(name) { return $("f-" + name).value.trim(); }

  function fieldMistakes() {
    const wrong = [];
    if (!typedIn("name")) wrong.push(["name", "We need a name and an email for the order. Your copy goes there."]);
    if (!typedIn("email")) wrong.push(["email", typedIn("name") ? "We need a name and an email for the order. Your copy goes there." : "An email too."]);
    else if (!isEmail(typedIn("email"))) wrong.push(["email", "That email doesn’t look right."]);
    if (typedIn("year") && !/^(19|20)\d\d$/.test(typedIn("year"))) wrong.push(["year", "Four digits."]);
    if (!typedIn("make")) wrong.push(["make", "Which make?"]);
    if (!typedIn("model")) wrong.push(["model", "Which model?"]);
    return wrong;
  }

  function showFieldMistakes() {
    const wrong = fieldMistakes(), list = $("missed-list");
    FIELDS.forEach(function (name) { const one = wrong.find(function (w) { return w[0] === name; }); wrongField(name, one ? one[1] : ""); });
    list.replaceChildren();
    wrong.forEach(function (one) {
      const item = make("li"), name = one[0][0].toUpperCase() + one[0].slice(1), link = make("a", name, { href: "#f-" + one[0] });
      link.addEventListener("click", function (event) { event.preventDefault(); $("f-" + one[0]).focus(); });
      item.append(link);
      list.append(item);
    });
    $("missed").hidden = !wrong.length;
    if (wrong.length) $("f-" + wrong[0][0]).focus();
  }

  /* What box 7 holds, in the words the core wants. */
  function contact() {
    const client = { name: typedIn("name"), email: typedIn("email") }, vehicle = { size: choice.size };
    if (typedIn("phone")) client.phone = typedIn("phone");
    ["make", "model", "color", "plate"].forEach(function (name) { if (typedIn(name)) vehicle[name] = typedIn(name); });
    if (typedIn("year")) vehicle.year = Number(typedIn("year"));
    if (vehicle.plate) vehicle.plate = vehicle.plate.toUpperCase();
    return { client: client, vehicle: vehicle, note: typedIn("note") || undefined };
  }

  /* ---------- the copy ---------- */

  /* The order is real: its number goes in the head, the copy goes on the canary, and the white sheet comes off it.
     order: { booking, manage: the link to move or cancel, waiting: words when the bank is not done yet } */
  function showCopy(order) {
    const sheet = $("sheet"), box = sheet.getBoundingClientRect(), booking = order.booking, demo = core.mode === "demo";
    booked = booking;
    step = null;
    $("order").classList.remove("is-paying");
    say($("ref"), booking.ref);
    const copy = make("div", null, { className: "copy" }), top = make("div", null, { className: "copy__top" });
    const title = make("h2", order.waiting ? "Almost done." : "You’re booked.", { id: "h-8", tabIndex: -1 }), number = make("p", null, { className: "copy__no" });
    number.append(make("span", "Work order", { className: "lab" }), make("span", "No. " + booking.ref, { className: "no" }));
    top.append(title, number);
    const act = make("p", null, { className: "copy__do" });
    if (booking.start) act.append(make("a", "Add to calendar", { className: "hollow", href: core.ics(booking), download: "work-order-" + booking.ref + ".ics" }));
    if (order.manage) act.append(make("a", "Open, move or cancel it", { href: order.manage, className: "hollow" }));
    const next = make("button", "Write up another car", { type: "button", className: "link" });
    next.addEventListener("click", function () { scrollTo(0, 0); location.reload(); });
    act.append(next);
    copy.append(top, order.waiting ? paper.stamp("Waiting", "For your bank") : paper.stampFor(booking, core.time.now()));
    const preview = paper.previewLine();
    if (preview) copy.append(preview);
    if (order.waiting) copy.append(make("p", order.waiting));
    copy.append(paper.dates(booking.start, booking.end),
      make("p", "Drop off " + paper.when(booking.start).replace(", ", " at ") + ". Ready by " + clock(promised(booking.end)) + "."),
      make("p", moneyLine(booking)),
      make("p", demo ? "In the real one this comes by email, with a link to your work order. Open it here."
        : "We email you a copy. We keep notes on the car, so next time you won’t fill this in twice."), act);
    const white = Array.from(sheet.childNodes).filter(function (node) { return !(node.classList && node.classList.contains("fold")); });
    sheet.style.minHeight = box.height + "px";                  // the same size of paper, so the page under it stays put
    sheet.replaceChildren(copy);
    sheet.classList.add("is-copy");
    $("order").classList.add("is-booked");
    all("#order input, #order textarea, #order button").forEach(function (one) { if (!sheet.contains(one)) one.disabled = true; });
    $("bar").hidden = true;
    all(".tally__go").forEach(function (button) { button.hidden = true; });
    try { sessionStorage.removeItem(SAVED); } catch (error) { /* nothing was kept */ }
    title.focus({ preventScroll: true });
    if (sheet.getBoundingClientRect().top < 0 || box.top > innerHeight * .6) sheet.scrollIntoView({ block: "start" });
    return tearOff(sheet, white);
  }

  function moneyLine(booking) {
    const gift = (booking.quote || {}).giftCents || 0, card = (booking.quote || {}).policy && booking.quote.policy.type === "card";
    const now = booking.paid ? (core.mode === "demo" ? "Today " + exact(booking.paid) + ", not charged in this demo." : "Paid today " + exact(booking.paid) + ".") : gift ? "" : card ? "No charge today. Your card is on file." : "No charge today.";
    return [now, gift ? "From the gift card " + exact(gift) + "." : "", booking.due ? "Due at pickup " + exact(booking.due) + "." : "Nothing left to pay."].filter(Boolean).join(" ");
  }

  /* One straight fold runs from the bottom right corner to past the top left. In front of it the white sheet still
     lies flat; behind it the corner is turned over, which is that corner mirrored in the line of the fold. */
  function tearOff(sheet, white) {
    if (Kit.still()) return function () {};
    const box = sheet.getBoundingClientRect(), w = box.width, h = box.height;
    const layer = make("div", null, { className: "fold" }), flat = make("div", null, { className: "fold__top" });
    const svg = shape("svg", { viewBox: "0 0 " + w + " " + h }), flap = shape("polygon");
    layer.setAttribute("aria-hidden", "true");
    layer.inert = true;
    layer.style.padding = getComputedStyle(sheet).padding;
    flat.append.apply(flat, white);
    all("[id]", flat).forEach(function (node) { node.removeAttribute("id"); });
    svg.append(flap);
    layer.append(flat, svg);
    sheet.append(layer);
    const lean = 28 * Math.PI / 180, nx = Math.cos(lean), ny = Math.sin(lean);        // across the fold, toward the corner that lifts
    const corners = [[0, 0], [w, 0], [w, h], [0, h]], far = w * nx + h * ny;
    const side = function (p, d) { return p[0] * nx + p[1] * ny - d; };
    function cut(d, keep) {
      const out = [];
      corners.forEach(function (a, i) {
        const b = corners[(i + 1) % 4], sa = side(a, d) * keep, sb = side(b, d) * keep;
        if (sa <= 0) out.push(a);
        if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      });
      return out;
    }
    const text = function (points, unit, gap) { return points.map(function (p) { return p[0].toFixed(1) + unit + " " + p[1].toFixed(1) + unit; }).join(gap); };
    function draw(part) {
      const d = far * (1 - part);
      flat.style.clipPath = "polygon(" + text(cut(d, 1), "px", ", ") + ")";
      flap.setAttribute("points", text(cut(d, -1).map(function (p) { const s = side(p, d); return [p[0] - 2 * s * nx, p[1] - 2 * s * ny]; }), "", " "));
      if (part === 1) layer.remove();
    }
    draw(0);
    return Kit.ease(320, draw, Kit.curve(.35, .1, .3, 1));
  }

  /* ---------- the gift card ---------- */

  function giftMistakes() {
    const picked = document.querySelector("#gift-form [name=amount]:checked"), rule = core.shop.gift, wrong = [];
    const cents = !picked ? 0 : picked.value === "other" ? Math.round(Number(typedIn("g-amount").replace(/[$,\s]/g, "")) * 100) : Number(picked.value);
    if (picked && !(cents >= rule.minCents && cents <= rule.maxCents)) wrong.push(["g-amount", "From " + dollars(rule.minCents) + " to " + dollars(rule.maxCents) + "."]);
    if (!typedIn("g-to")) wrong.push(["g-to", "Who is it for?"]);
    if (!isEmail(typedIn("g-to-email"))) wrong.push(["g-to-email", typedIn("g-to-email") ? "That email doesn’t look right." : "The code goes to this email."]);
    if (!typedIn("g-from")) wrong.push(["g-from", "So they know who sent it."]);
    if (!isEmail(typedIn("g-from-email"))) wrong.push(["g-from-email", typedIn("g-from-email") ? "That email doesn’t look right." : "Your receipt goes here."]);
    if (typedIn("g-day") && typedIn("g-day") < core.time.today()) wrong.push(["g-day", "Pick today or later."]);
    return { picked: !!picked, cents: cents, wrong: wrong };
  }

  function sendGift(event) {
    event.preventDefault();
    const found = giftMistakes(), out = $("miss-gift");
    out.setAttribute("role", "alert");
    out.hidden = found.picked;
    say(out, found.picked ? "" : "Pick an amount.");
    ["g-amount", "g-to", "g-to-email", "g-from", "g-from-email", "g-day"].forEach(function (name) {
      const one = found.wrong.find(function (w) { return w[0] === name; });
      wrongField(name, one ? one[1] : "");
    });
    if (!found.picked) return document.querySelector("#gift-form [name=amount]").focus();
    if (found.wrong.length) return $("f-" + found.wrong[0][0]).focus();
    const day = typedIn("g-day");
    const gift = {
      amountCents: found.cents, to: { name: typedIn("g-to"), email: typedIn("g-to-email") }, from: { name: typedIn("g-from"), email: typedIn("g-from-email") },
      message: typedIn("g-message") || undefined, design: "plain", deliverAt: day && day > core.time.today() ? core.time.toMs(day, 540) : undefined
    };
    return page.onGift(gift);
  }

  /* ---------- the head, the hours, the strip for someone who has been before ---------- */

  function paintShop() {
    const now = ask.open(), today = core.time.today(), name = own.neighborhood;
    if (now.open) say($("status"), name + " \u00b7 Open till " + clock(now.until).replace(":00", ""));
    else {
      const next = core.time.parts(now.next), when = next.date === today ? "today" : next.date === addDays(today, 1) ? "tomorrow" : "";
      const at = clock(now.next).replace(":00", ""), day = core.time.label(now.next, "full").split(",")[0];
      const long = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
      say($("status"), when ? "Closed. Opens " + at + " " + when + "." : "Closed. Opens " + long[day] + ", " + at + ".");
    }
    const parts = core.time.parts(core.time.now());
    say($("today"), [parts.m, parts.d, String(parts.y).slice(2)].map(function (n) { return String(n).padStart(2, "0"); }).join("/"));
    $("today-line").hidden = false;
    all(".hours tr").forEach(function (row) { row.classList.toggle("is-today", Number(row.dataset.dow) === parts.dow); });
    const text = function (ranges) { return ranges.length ? ranges.map(function (r) { return hour(r[0]) + " to " + hour(r[1]); }).join(", ") : "closed"; };
    const hour = function (minutes) { return clock(core.time.toMs(today, minutes)).replace(":00", ""); };
    all(".hours tr").forEach(function (row) {
      const ranges = core.shop.hours[row.dataset.dow];
      say(row.lastElementChild, ranges.length ? text(ranges) : "Closed");
    });
    const soon = addDays(today, 60), odd = {};
    (core.shop.closed || []).forEach(function (date) { odd[date] = []; });
    Object.keys(core.shop.hoursOn || {}).forEach(function (date) { odd[date] = core.shop.hoursOn[date]; });
    $("odd-days").replaceChildren();
    Object.keys(odd).sort().filter(function (date) { return date >= today && date <= soon; })
      .forEach(function (date) { $("odd-days").append(make("span", dayName(date) + ": " + text(odd[date]) + "."), " "); });
    const ranges = odd[today] || core.shop.hours[parts.dow];
    say($("tally-hours"), "Today: " + text(ranges));
  }

  /* The terms in numbers, from the same place the sums come from. */
  function paintRule() {
    const p = core.shop.policy, low = p.under;
    if (p.type !== "deposit" || !p.depositCents || !low || !low.noShow || !low.noShow.cents) return;
    say($("rule"), dollars(p.depositCents) + " deposit on any order of " + dollars(low.cents) + " or more, and it comes off the bill. Under " + dollars(low.cents) +
      " there is no deposit: we keep a card on file. Cancel free until " + p.cancelHours + " hours before drop-off, and always for " + p.graceMinutes +
      " minutes after booking. After that the deposit stays with the shop, or " + dollars(low.noShow.cents) + " is charged to the card.");
  }

  /* Only when the shop has photographs: site.photos in shop.js, [{ service, before: { src, width, height, alt }, after }]. */
  function paintPhotos() {
    if (!own.photos.length) return;
    const part = make("section", null, { className: "part", id: "photos" }), grid = make("div", null, { className: "photos" });
    part.append(make("h2", "Before and after", { className: "cap" }), grid);
    own.photos.forEach(function (one) {
      const figure = make("figure"), words = make("figcaption"), sold = service(one.service);
      [one.before, one.after].forEach(function (photo) { if (photo) figure.append(make("img", null, { src: photo.src, width: photo.width, height: photo.height, alt: photo.alt, loading: "lazy" })); });
      if (!sold) return;
      const go = make("a", "Tick this service", { href: "#box-2" });
      go.dataset.tick = one.service;
      words.append(sold.name, go);
      figure.append(words);
      grid.append(figure);
    });
    document.querySelector(".pair").after(part);
  }

  function paintAgain() {
    const last = core.recall("last"), one = last && service(last.service);
    $("again").hidden = !one;
    if (!one) return;
    const before = Object.assign({}, choice);
    fill(last);
    const quote = sum();
    Object.assign(choice, before);
    if (!quote) { $("again").hidden = true; return; }
    say($("again-line"), "Last time: " + one.name + (last.car ? " on the " + last.car : "") + ", " + dollars(quote.totalCents) + ".");
  }

  /* Kept only when the customer ticked the box: the ticks and the car, never who they are. */
  function rememberOrder() {
    if (!$("order").elements.remember.checked) return;
    core.remember("last", { service: choice.service, size: choice.size, inside: choice.inside, options: choice.options, seats: choice.seats, car: [typedIn("year"), typedIn("model") || typedIn("make")].filter(Boolean).join(" ") });
  }

  const OFFLINE = "You’re offline. Your ticks are saved on this phone. Booking needs a connection.";
  function paintLine() { say($("bar-say"), navigator.onLine === false ? OFFLINE : ""); }

  /* ---------- listening ---------- */

  $("order").addEventListener("change", function (event) {
    const input = event.target;
    say($("extras-say"), "");
    if (input.name === "size" || input.name === "service" || input.name === "inside") change({ [input.name]: input.value });
    else if (input.name === "seats") change({ seats: Number(input.value) });
    else if (input.name === "option") {
      if (input.checked && !allowed(input.value)) { input.checked = false; input.closest(".row").append($("extras-say")); say($("extras-say"), whyNot(input.value)); return; }
      change({ options: core.shop.options.map(function (o) { return o.id; }).filter(function (id) { return id === input.value ? input.checked : choice.options.indexOf(id) !== -1; }) });
    } else if (input.name === "agree") { if (!free()) return paint(); choice.agreed = input.checked; if (input.checked) clearMiss(8); paintButton(sum()); }
  });

  $("order").addEventListener("input", function (event) {
    const name = event.target.name;
    if (FIELDS.indexOf(name) === -1) return;
    if (!free()) return;
    if (event.target.getAttribute("aria-invalid")) { const one = fieldMistakes().find(function (w) { return w[0] === name; }); if (!one) wrongField(name, ""); }
    if (!fieldMistakes().length) $("missed").hidden = true;
    save();
    paintButton(sum());
  });

  /* A mistake shows when the customer leaves the field, not while they type. */
  $("order").addEventListener("focusout", function (event) {
    if (event.target.name === "email" && typedIn("email") && !isEmail(typedIn("email"))) wrongField("email", "That email doesn’t look right.");
  });

  $("order").addEventListener("submit", function (event) { event.preventDefault(); });
  $("order").addEventListener("keydown", function (event) {
    if (event.key !== "Enter" || event.target.tagName !== "INPUT") return;
    if (event.target.id === "f-code") { event.preventDefault(); useCode($("f-code").value); }
  });

  document.addEventListener("click", function (event) {
    const button = event.target.closest("button, a");
    if (!button) return;
    if (button.matches("[data-go]")) go(!!button.closest("#sheet"));
    else if (button.matches(".more")) {
      const list = $(button.getAttribute("aria-controls")), open = list.hidden;
      list.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      say(button, open ? "Close" : "What’s in it");
    } else if (button.dataset.tick) {
      change({ service: button.dataset.tick });
      setTimeout(function () { const input = document.querySelector("input[name=service]:checked"); if (input) input.focus({ preventScroll: true }); });
    }
  });

  $("code-go").addEventListener("click", function () { useCode($("f-code").value); });
  $("earlier").addEventListener("click", function () { turn(-1); });
  $("later").addEventListener("click", function () { turn(1); });
  function turn(way) { if (free()) change({ page: choice.page + way, date: null, slot: null }); }
  $("again-yes").addEventListener("click", function () {
    fill(core.recall("last"));
    $("again").hidden = true;
    change({});
    goTo($("box-6"));
  });
  $("again-no").addEventListener("click", function () { core.remember("last", null); $("again").hidden = true; $("size-car").focus(); });
  $("gift-form").addEventListener("submit", sendGift);
  addEventListener("online", function () { paintLine(); if (lines()) openDiary(true); });
  addEventListener("offline", paintLine);

  /* ---------- start ---------- */

  const page = window.WorkOrder = {
    core: core, ask: ask, choice: choice, change: change, lines: lines, request: request, sum: sum, contact: contact, missing: missing,
    showCopy: showCopy, slotTaken: slotTaken, rememberOrder: rememberOrder, say: function (words) { say($("bar-say"), words); },
    miss: miss, clearMiss: clearMiss, wrongField: wrongField, showFieldMistakes: showFieldMistakes, useCode: useCode, commitWords: commitWords,
    paintShop: paintShop, paintAgain: paintAgain, goTo: goTo, settle: settle, fill: fill, save: save, typedIn: typedIn, paper: paper,
    setStep: setStep, dayWords: dayWords, openDiary: openDiary, showTerms: function (sentence) { say($("terms-cancel"), sentence); },
    onBook: null, onGift: null                       // pay.js: what the last button does
  };

  $("f-g-day").value = $("f-g-day").min = core.time.today();
  restore();
  tidy();
  paintPrices(true);
  paintShop();
  paintRule();
  paintPhotos();
  paint();
  paintAgain();
  paintLine();
  core.ready().then(function () { paintShop(); openDiary(); });
  core.on("catalog", function () { paintPrices(true); paintShop(); paintRule(); tidy(); paint(); openDiary(true); });
  core.on("booking", function (news) { if (news && news.elsewhere) openDiary(true, true); });          // another tab, or the shop's own page
  setInterval(paintShop, 60000);

  // The states that are hard to meet by chance, to look at them: ?look=full and so on. A demo only.
  if (core.shop.demo && new URLSearchParams(location.search).has("look")) document.body.append(make("script", null, { src: "looks.js" }));
})();
