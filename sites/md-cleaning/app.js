/* The page: facts, the four prices, the ZIP check, and the request sheet from the package to the confirmation.

   Everything the visitor has chosen is in one object, `choice`. Every screen is drawn from it, so a choice that no
   longer holds is taken out in one place. commit() makes the booking, payNow() pays for it, and what came of it is in
   `finished`. The time is only kept while the payment screen is open: leaving it lets the time go again. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const Kit = window.CoreKit;
  const site = window.SHOP.site;
  const $ = function (query, from) { return (from || document).querySelector(query); };
  const $$ = function (query, from) { return Array.from((from || document).querySelectorAll(query)); };

  /* A new element. Text goes in as text. */
  function h(tag, more, ...inside) {
    const node = document.createElement(tag);
    Object.entries(more || {}).forEach(function ([name, value]) {
      if (value === null || value === undefined || value === false) return;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else if (name in node && typeof value !== "string") node[name] = value;
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...inside.flat().filter(function (one) { return one !== null && one !== undefined && one !== false; }));
    return node;
  }

  const service = function (id) { return core.shop.services.find(function (one) { return one.id === id; }); };
  const packages = function () { return core.shop.services.filter(function (one) { return !one.hidden; }); };
  const zone = core.shop.zones[0].id;
  const tel = "tel:" + core.shop.phone;
  const phoneText = function () { return h("span", { class: "nb" }, core.shop.phoneLabel); };
  const callLink = function () { return h("a", { href: tel }, "Call"); };

  // ------------------------------------------------------------------ the page

  function paintFacts() {
    const shop = core.shop, ig = site.instagram;
    $$("[data-tel]").forEach(function (a) { a.href = tel; });
    $$("[data-sms]").forEach(function (a) { a.href = "sms:" + shop.phone; });
    $$("[data-number]").forEach(function (a) { a.textContent = a.dataset.number + shop.phoneLabel; });
    $$("[data-ig]").forEach(function (a) { a.href = "https://www.instagram.com/" + encodeURIComponent(ig) + "/"; a.replaceChildren(...("@" + ig).split("_").flatMap(function (piece, i) { return i ? ["_", h("wbr"), piece] : [piece]; })); });
  }

  /* What is only true while the site is a preview goes away by itself when it is not. */
  function paintMode() {
    const isLive = core.mode === "live";
    $$("[data-preview]").forEach(function (one) { one.hidden = !core.shop.preview; });
    $$("[data-demo]").forEach(function (one) { one.hidden = isLive; });
    if (isLive) $$("[data-open]").forEach(function (one) { one.textContent = "Book a time"; });
  }

  function paintPrices() {
    const all = packages();
    $("[data-from]").textContent = core.money(Math.min(...all.map(function (one) { return one.priceCents; })));
    $$(".rows [data-pick]").forEach(function (row) {
      const one = service(row.dataset.pick);
      row.parentNode.hidden = !one || one.hidden;
      if (!one) return;
      $(".row-n", row).textContent = one.name;
      $(".row-d", row).textContent = one.desc;
      $(".row-p", row).textContent = core.money(one.priceCents);
    });
    // What is in all of them once, and then what is only in some, with the prices it is in.
    const every = all[0].includes.filter(function (item) { return all.every(function (one) { return one.includes.includes(item); }); });
    const some = [...new Set(all.flatMap(function (one) { return one.includes; }))].filter(function (item) { return !every.includes(item); });
    $("[data-same]").replaceChildren(...every.map(function (item) { return h("li", null, item); }));
    $("[data-extra]").replaceChildren(...some.map(function (item) {
      const prices = all.filter(function (one) { return one.includes.includes(item); }).map(function (one) { return h("b", null, core.money(one.priceCents)); });
      return h("p", null, item + ": in the ", prices.flatMap(function (price, i) { return i ? [i === prices.length - 1 ? " and " : ", ", price] : [price]; }), ".");
    }));
    paintChosen();
  }

  function paintChosen() {
    $$(".rows [data-pick]").forEach(function (row) { row.setAttribute("aria-pressed", String(row.dataset.pick === choice.service)); });
  }

  const inArea = function (zip) { return !!window.CoreEngine.zoneFor(core.shop, zip); };
  const isZip = function (zip) { return /^\d{5}$/.test(zip); };

  function addZip() {
    const input = h("input", { id: "zip", type: "text", inputmode: "numeric", autocomplete: "postal-code", maxLength: 5, enterkeyhint: "go" });
    const says = h("output", { for: "zip" });
    const form = h("form", { class: "zip", noValidate: true, onsubmit: function (event) {
      event.preventDefault();
      const zip = input.value.trim(), ok = isZip(zip);
      input.toggleAttribute("aria-invalid", false);
      if (!ok) input.setAttribute("aria-invalid", "true");
      says.replaceChildren(...(!ok ? [h("span", { class: "bad" }, "A ZIP has five digits.")]
        : inArea(zip) ? [zip + " looks like our area. We confirm it from the address."]
        : ["That looks outside Los Angeles and Orange County. ", callLink(), " and ask."]));
      if (!ok) input.focus();
    } }, h("label", { for: "zip" }, "Your ZIP"), h("div", { class: "zip-r" }, input, h("button", { type: "submit", class: "btn btn-ink" }, "Check")), says);
    $("[data-area]").append(form);
  }

  /* Before and after, once the business has shared a real pair. Two photos belong together when they carry the same
     caption: nothing else says that they show the same car. */
  async function addPairs() {
    const got = await core.gallery();
    const photos = got.ok ? got.photos : [];
    const pairs = photos.filter(function (one) { return one.kind === "after" && one.caption; }).map(function (after) {
      return { after: after, before: photos.find(function (one) { return one.kind === "before" && one.caption === after.caption; }) };
    }).filter(function (pair) { return pair.before; });
    if (!pairs.length) return;
    $("#area").before(h("section", { class: "part", "aria-labelledby": "pairs-h" }, h("h2", { id: "pairs-h" }, "Before and after"),
      h("div", null, pairs.slice(0, 6).map(function (pair) {
        return h("figure", { class: "pair" }, ["before", "after"].map(function (kind) {
          const photo = pair[kind];
          return h("div", null, h("img", { src: photo.url, loading: "lazy", alt: (kind === "before" ? "Before: " : "After: ") + photo.caption }),
            h("p", null, kind === "before" ? "Before" : "After"));
        }));
      }))));
  }

  /* The film, and the words over it. data-beat is four points of its length: in from, in, out from, out. */
  function startFilm() {
    const section = $(".film"), stage = $(".stage", section), board = $(".board", section), top = $(".top");
    const lines = $$(".line", section).map(function (el) { return { el: el, beat: el.dataset.beat.split(" ").map(Number) }; });
    const between = function (x, a, b) { return b <= a ? (x >= a ? 1 : 0) : Math.min(1, Math.max(0, (x - a) / (b - a))); };
    const beside = matchMedia("(min-width: 1024px) and (min-height: 40rem)");
    const say = function (p) {
      lines.forEach(function (line) {
        const [a, b, c, d] = line.beat, on = between(p, a, b), off = between(p, c, d), shown = on * (1 - off);
        line.el.style.opacity = shown;
        line.el.style.translate = "0 " + ((1 - on) * 1.5 - off * 1.5) + "rem";
        line.el.style.visibility = shown > 0.01 ? "visible" : "hidden";
      });
      const slide = beside.matches ? between(p, 0.9, 0.975) : 1;
      board.style.setProperty("--in", 1 - Math.pow(1 - slide, 3));
      board.style.visibility = slide > 0 ? "visible" : "hidden";
      top.classList.toggle("is-beside", beside.matches && slide > 0.2);
      section.style.setProperty("--p", p);
    };
    const side = function () { section.dataset.panel = beside.matches ? Math.min(0.5, board.offsetWidth / innerWidth) : 0; };
    side();
    const film = window.Film.start(section, { on: say });
    const over = function () {
      const under = top.offsetHeight, onFilm = stage.getBoundingClientRect().bottom > under;
      top.classList.toggle("is-over", onFilm && (beside.matches || board.getBoundingClientRect().top > under));
    };
    over();
    addEventListener("scroll", over, { passive: true });
    addEventListener("resize", function () { side(); over(); });
    if (!film) return;
    const heading = $("#prices-h");
    heading.tabIndex = -1;
    const go = function (event) {
      if (!beside.matches) return;            // on a phone the prices follow the film, and the link finds them itself
      if (event) event.preventDefault();
      film.to(1);
      film.jump();
      // it can be focused once the film has drawn it onto the screen
      if (event) requestAnimationFrame(function () { requestAnimationFrame(function () { heading.focus({ preventScroll: true }); }); });
    };
    $$('a[href="#prices"]').forEach(function (a) { a.addEventListener("click", go); });
    if (location.hash === "#prices") go();
  }

  // ------------------------------------------------------------------ what was chosen

  /* start: milliseconds, and a time the van is free. part: morning or so, only when no hours are known. */
  function nothing() {
    return { service: null, date: null, start: null, resourceId: null, part: null,
      address: { line1: "", city: "", postal: "", note: "" }, vehicle: { year: "", make: "", model: "", color: "" },
      client: { name: "", phone: "", email: "" }, note: "", remember: false, recalled: "" };
  }

  let choice = nothing();
  const hasHours = Object.values(core.shop.hours || {}).some(function (ranges) { return ranges.length; });
  const linesOf = function (one) { return [{ id: one.service }]; };

  function takeMemory() {
    const me = core.recall("me");
    if (!me) return;
    ["address", "vehicle", "client"].forEach(function (part) { Object.assign(choice[part], me[part]); });
    choice.recalled = "last time";
    choice.remember = true;
  }

  /* Someone who is signed in does not type again what is in their account. */
  async function takeAccount() {
    if (!core.account.signedIn()) return;
    const me = await core.account.me();
    if (!me.ok || sheet.open) return;
    const fill = function (part, from) {
      let took = false;
      Object.keys(part).forEach(function (name) { if (!part[name] && from && from[name]) { part[name] = String(from[name]); took = true; } });
      return took;
    };
    const took = [fill(choice.client, me.client), fill(choice.address, me.client.address), fill(choice.vehicle, me.vehicles[0])];
    if (took.includes(true) && !choice.recalled) choice.recalled = "your visits";
  }

  function quoteOf(one) {
    const request = { kind: "booking", lines: linesOf(one), zone: zone };
    if (one.start) request.slot = { start: one.start, resourceId: one.resourceId };
    return core.local.quote(request);
  }

  function whenOf(one) {
    if (one.start) return core.time.label(one.start, "full");
    if (one.date && one.part) return dayName(one.date) + ", " + one.part.toLowerCase();
    return "";
  }

  const dayName = function (date) { return core.time.label(core.time.toMs(date, 720), "day"); };

  /* "$50 wash + $100 shampoo = $150" as an element, worked out from the prices. Left out when they do not add up. */
  function sumOf(id) {
    const base = service(site.base.id), one = service(id);
    const adds = (site.sums[id] || []).map(function (word) { return { word: word, cents: service(site.adds[word]).priceCents - base.priceCents }; });
    const total = adds.reduce(function (sum, add) { return sum + add.cents; }, base.priceCents);
    if (!adds.length || total !== one.priceCents || adds.some(function (add) { return add.cents <= 0; })) return null;
    const sign = function (text) { return h("i", null, " " + text + " "); };
    return h("p", { class: "sum" }, core.money(base.priceCents) + " " + site.base.word,
      adds.map(function (add) { return [sign("+"), h("span", null, core.money(add.cents) + " " + add.word)]; }).flat(), sign("="), core.money(total));
  }

  // ------------------------------------------------------------------ the sheet

  const sheet = $(".ask"), body = $("[data-body]"), title = $("#ask-h"), wrong = $("[data-error]"), next = $("[data-next]"), back = $("[data-back]");
  const WHO = 3, PAY = 4, END = 5;
  const steps = [
    { title: "Which package?", draw: drawPackage, check: checkPackage },
    { title: "When?", draw: drawWhen, check: checkWhen },
    { title: "Where is the car?", draw: drawWhere, check: checkWhere },
    { title: "Your name and number", draw: drawWho, check: checkWho },
    { title: "Deposit", draw: drawPay }
  ];
  let at = 0, turning = false;
  let busy = false;          // a booking or a payment is on its way: nothing else can be pressed
  let word = null;           // a refusal to show on the screen one is taken back to: { words, name }

  function show(n) {
    at = n;
    const step = steps[n], count = needsPay() ? 5 : 4;
    title.textContent = n === END ? endTitle() : n === PAY ? payTitle() : step.title;
    $("[data-step]").textContent = step ? "Step " + (n + 1) + " of " + count : "";
    $(".ask-line i").style.transform = "scaleX(" + Math.min(1, (n + 1) / count) + ")";
    $(".ask-foot").hidden = !step;
    back.hidden = n === 0;
    next.hidden = false;
    refuse("");
    body.replaceChildren(...(step ? step.draw() : drawEnd()));
    if (step && n > 0 && n < PAY) body.append(startOver());
    body.scrollTop = body.parentNode.scrollTop = 0;
    paintFoot();
    if (word) { refuse(word.words, input(word.name)); word = null; }
  }

  /* Is there a payment step? Only the terms decide. Without a start time nothing can be booked, so nothing is paid. */
  function needsPay() {
    if (!hasHours) return false;
    const quote = quoteOf(choice);
    return !!quote.ok && (quote.dueNowCents > 0 || quote.holdCents > 0 || quote.policy.needsCard);
  }

  function paintFoot() {
    const one = service(choice.service);
    $("[data-sum-name]").textContent = one ? one.name + (whenOf(choice) ? "," : "") : "";
    $("[data-sum-when]").textContent = whenOf(choice);
    $("[data-sum-price]").textContent = one ? core.money(quoteOf(choice).totalCents) : "";
    $(".ask-sum").hidden = at === 0 || !one;
    next.textContent = at === PAY ? payWords() : at === WHO ? goWords() : "Next";
    $(".ask-price").hidden = at >= WHO;
    next.classList.toggle("is-wide", at >= WHO);
    paintChosen();
  }

  /* The last step before the payment says what comes, with its amount. Without a payment it is the one that books. */
  function goWords() {
    if (!needsPay()) return core.mode === "demo" ? "Finish (preview, nothing is sent)" : "Book this time";
    const quote = quoteOf(choice);
    if (quote.dueNowCents) return "Next: " + core.money(quote.dueNowCents) + (quote.dueNowCents < quote.totalCents ? " deposit" : " payment");
    return quote.holdCents ? "Next: " + core.money(quote.holdCents) + " card hold" : "Next: save your card";
  }

  function payWords() {
    if (core.mode === "demo") return "Finish (preview, no charge)";
    const payment = deal.started.payment;
    if (payment.mode === "pay") return "Pay " + core.money(payment.amountCents) + " and book";
    return payment.mode === "hold" ? "Hold " + core.money(payment.holdCents) + " and book" : "Save card and book";
  }

  /* What is wrong, at the button. `words` is a sentence, or a list with a link in it. */
  function refuse(words, field) {
    wrong.replaceChildren(...[].concat(words));
    wrong.hidden = !words.length;
    if (words && field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
    return !words;
  }

  /* Runs `task` once, however often the button is pressed. Back and Close wait for it too. */
  async function working(task) {
    if (busy) return;
    busy = true;
    refuse("");
    next.textContent = "One moment";
    [next, back].forEach(function (one) { one.setAttribute("aria-disabled", "true"); });
    let then = null;
    try { then = await task(); }
    catch (err) { console.error(err); then = function () { trouble({ code: "server", message: "Something went wrong. Please try again." }); }; }
    busy = false;
    [next, back].forEach(function (one) { one.removeAttribute("aria-disabled"); });
    paintFoot();
    if (then) then();
  }

  /* The phone's Back button goes one step back, and out of the sheet from the first one. */
  function open(id, from) {
    if (sheet.open || turning) return;
    if (id && id !== choice.service) choice.service = id;
    if (!choice.service) choice.service = packages()[0].id;
    history.pushState({ sheet: 0, deep: 1 }, "");
    turning = true;
    Kit.swap(function () { turning = false; show(0); sheet.showModal(); title.focus(); },
      from ? [["price", $(".row-p", from), function () { return $("input:checked ~ .row-p", body); }]] : []);
  }

  function goTo(n) {
    turning = true;
    Kit.swap(function () { turning = false; show(n); title.focus(); }, [["edge", $(".ask-line i"), function () { return $(".ask-line i"); }]]);
  }

  /* deep: how many entries of the history belong to the sheet. After the bank's own page it is only one. */
  const deep = function () { return (history.state && history.state.deep) || 0; };

  function forward(n) {
    history.pushState({ sheet: n, deep: deep() + 1 }, "");
    goTo(n);
  }

  /* Back to an earlier screen by the history, so that the phone's Back button still leads where people expect. */
  function backTo(n, words, name) {
    if (words) word = { words: words, name: name };
    if (deep() > at - n) return history.go(n - at);
    leavePay();
    history.replaceState({ sheet: 0, deep: deep() }, "");
    goTo(0);
  }

  window.addEventListener("popstate", function (event) {
    const n = event.state && event.state.sheet;
    if (!sheet.open) return;
    if (busy) return history.pushState({ sheet: at, deep: deep() + 1 }, "");
    if (at === PAY) leavePay();
    // Once it is booked there is no way back into the form: Back leaves the sheet.
    if (typeof n === "number" && !finished) goTo(n);
    else shut();
  });
  sheet.addEventListener("close", function () {
    if (at === PAY && !finished) leavePay();
    if (deep()) history.go(-deep());
    if (!finished) return;
    finished = null;
    choice = nothing();
    takeMemory();
    paintChosen();
  });
  sheet.addEventListener("cancel", function (event) { event.preventDefault(); if (!busy) shut(); });
  $("[data-close]").addEventListener("click", function () { if (!busy) shut(); });
  back.addEventListener("click", function () { if (!busy) history.back(); });

  function shut() { Kit.swap(function () { sheet.close(); }); }

  $("form", sheet).addEventListener("submit", function (event) {
    event.preventDefault();
    if (turning || busy) return;             // pressed twice, it is still one step
    if (at === PAY) return payNow();
    $$("[aria-invalid]", body).forEach(function (field) { field.removeAttribute("aria-invalid"); });
    if (!steps[at].check()) return;
    if (at < WHO) forward(at + 1);
    else commit();
  });

  function startOver() {
    return h("p", null, h("button", { type: "button", class: "plain", onclick: function () {
      const same = choice.service;
      choice = nothing();
      choice.service = same;
      finished = null;
      // The first step again, and Back from there leaves the sheet.
      if (deep() > 1) return history.go(1 - deep());
      history.replaceState({ sheet: 0, deep: deep() }, "");
      goTo(0);
    } }, "Start over"));
  }

  // ---- 1. the package

  function drawPackage() {
    const under = h("div", { "aria-live": "polite" });
    function explain() {
      const one = service(choice.service), base = service(site.base.id);
      under.replaceChildren(...[sumOf(one.id), h("ul", { class: "in" }, one.includes.map(function (item) {
        return h("li", null, base.includes.includes(item) ? item : h("b", null, item));
      }))].filter(Boolean));
    }
    const rows = packages().map(function (one) {
      return h("label", { class: "row" },
        h("input", { type: "radio", name: "service", value: one.id, checked: one.id === choice.service, onchange: function () { choice.service = one.id; explain(); paintFoot(); } }),
        h("span", { class: "row-n" }, one.name), h("span", { class: "row-d" }, one.desc), h("b", { class: "row-p" }, core.money(one.priceCents)));
    });
    explain();
    return [h("div", { class: "picks", role: "radiogroup", "aria-labelledby": "ask-h" }, rows), under];
  }

  function checkPackage() { return refuse(choice.service ? "" : "Pick a package."); }

  // ---- 2. the day and the time

  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const addDays = window.CoreEngine.time.addDays;
  let asked = 0;                            // answers to an earlier question are dropped

  function drawWhen() {
    const mine = ++asked, today = core.time.today(), dow = core.time.parts(core.time.toMs(today, 720)).dow;
    const first = addDays(today, -dow), query = { lines: linesOf(choice), zone: zone };
    const isOld = function () { return mine !== asked; };
    const buttons = new Map();
    const heading = h("p", { class: "times-h", role: "status" }), times = h("div", { class: "times" }), more = h("div", { class: "times-m" });
    const table = h("table", { class: "cal is-asking" }, h("thead", null, h("tr", null, WEEK.map(function (name) { return h("th", { scope: "col" }, name); }))));
    const rows = h("tbody");
    table.append(rows);

    for (let week = 0; week < 4; week += 1) {
      const row = h("tr");
      for (let day = 0; day < 7; day += 1) {
        const date = addDays(first, week * 7 + day), number = Number(date.slice(8)), past = date < today;
        const isNamed = number === 1 || (date === today && number < 25);
        const button = h("button", { type: "button", class: "day", tabindex: "-1", "aria-disabled": "true", "aria-label": dayName(date) },
          isNamed && h("small", null, dayName(date).split(", ")[1].split(" ")[0]), h("span", null, String(number)));
        if (past) button.classList.add("is-gone");
        button.addEventListener("click", function () { if (button.getAttribute("aria-disabled") !== "true") pickDay(date); });
        buttons.set(date, button);
        row.append(h("td", null, button));
      }
      rows.append(row);
    }
    rows.addEventListener("keydown", function (event) {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!by) return;
      event.preventDefault();
      const all = [...buttons.values()], to = all[all.indexOf(event.target.closest("button")) + by];
      if (to) { all.forEach(function (one) { one.tabIndex = -1; }); to.tabIndex = 0; to.focus(); }
    });

    function mark() {
      buttons.forEach(function (button, date) {
        const isIt = date === choice.date;
        button.setAttribute("aria-pressed", String(isIt));
        button.tabIndex = isIt ? 0 : -1;
      });
      if (!buttons.has(choice.date)) { const free = [...buttons.values()].find(function (one) { return one.getAttribute("aria-disabled") !== "true"; }); if (free) free.tabIndex = 0; }
    }

    function trouble(words, retry) {
      heading.replaceChildren(words);
      times.classList.remove("is-asking");
      times.replaceChildren();
      more.replaceChildren(h("div", { class: "send" }, retry && h("button", { type: "button", class: "btn btn-ink", onclick: retry }, "Try again"),
        h("a", { class: "btn btn-line", href: tel }, "Call " + core.shop.phoneLabel)));
    }

    async function askDays() {
      heading.textContent = "Finding open days";
      times.replaceChildren(); more.replaceChildren();
      times.classList.add("is-asking");
      await letting;                         // a time this visitor gave up a moment ago is free again
      const got = await core.days(Object.assign({ from: today, count: 28 - dow }, query));
      if (isOld()) return;
      if (!got.ok) return trouble("The open days did not load. Check your connection.", askDays);
      table.classList.remove("is-asking");
      got.days.forEach(function (day) {
        const button = buttons.get(day.date);
        if (!button) return;
        const isShut = !window.CoreEngine.hoursOn(core.shop, day.date).length;
        button.setAttribute("aria-disabled", String(!day.open));
        button.setAttribute("aria-label", dayName(day.date) + (day.open ? "" : isShut ? ", closed" : ", no times left"));
      });
      const open = got.days.filter(function (day) { return day.open; }).map(function (day) { return day.date; });
      if (!open.length) { drop(); mark(); return trouble("No open times in these four weeks. Call and ask."); }
      const lost = open.includes(choice.date) ? null : choice.start;
      if (!open.includes(choice.date)) { drop(); choice.date = open[0]; }
      await pickDay(choice.date);
      if (lost) notFree(lost);
    }

    function notFree(start) { refuse(core.time.label(start, "full") + " is not free for this package. Pick another time."); }

    /* Nothing stays chosen that is not free any more. */
    function drop() { choice.date = choice.start = choice.resourceId = choice.part = null; paintFoot(); }

    async function pickDay(date) {
      const turn = ++asked, had = choice.date === date ? choice.start : null;
      const hadHour = choice.start && core.time.parts(choice.start).minutes;
      const isLate = function () { return turn !== asked; };
      choice.date = date;
      choice.start = choice.resourceId = null;
      mark(); refuse(""); paintFoot();
      heading.textContent = dayName(date);
      if (!hasHours) return paintParts();
      times.classList.add("is-asking");
      const got = await core.slots(Object.assign({ date: date }, query));
      if (isLate()) return;
      times.classList.remove("is-asking");
      if (!got.ok) return trouble("The times did not load. Check your connection.", function () { pickDay(date); });
      more.replaceChildren();
      if (!got.slots.length) return offerNext(turn);
      // The same hour on another day, or with another package, stays chosen while it is free.
      const kept = got.slots.find(function (slot) { return had ? slot.start === had : hadHour !== null && core.time.parts(slot.start).minutes === hadHour; });
      times.replaceChildren(...got.slots.map(slotButton));
      if (kept) pickTime(kept);
      else if (had) notFree(had);
    }

    async function offerNext(turn) {
      times.replaceChildren();
      const got = await core.next(Object.assign({ count: 3 }, query));
      if (turn !== asked) return;
      if (!got.ok || !got.slots.length) return trouble(dayName(choice.date) + " just filled up. Pick another day, or call.");
      heading.textContent = dayName(choice.date) + " just filled up. The next open times:";
      more.replaceChildren(h("div", { class: "send" }, got.slots.map(function (slot) {
        return h("button", { type: "button", class: "btn btn-line", onclick: function () { choice.date = slot.date; choice.start = slot.start; pickDay(slot.date); } }, core.time.label(slot.start, "full"));
      })));
    }

    function slotButton(slot) {
      return h("button", { type: "button", class: "time", "aria-pressed": "false", "data-start": String(slot.start), onclick: function () { pickTime(slot); } }, core.time.label(slot.start, "time"));
    }

    function pickTime(slot) {
      choice.start = slot.start;
      choice.resourceId = slot.resourceId;
      $$(".time", times).forEach(function (button) { button.setAttribute("aria-pressed", String(button.dataset.start === String(slot.start))); });
      refuse(""); paintFoot();
    }

    function paintParts() {
      times.replaceChildren(...site.windows.map(function (part) {
        return h("button", { type: "button", class: "time", "aria-pressed": String(choice.part === part), onclick: function () { choice.part = part; paintParts(); refuse(""); paintFoot(); } }, part);
      }));
    }

    if (hasHours) askDays();
    else {
      table.classList.remove("is-asking");
      buttons.forEach(function (button, date) { button.setAttribute("aria-disabled", String(date <= today)); });
      pickDay(choice.date && choice.date > today ? choice.date : addDays(today, 1));
    }
    return [core.sample.includes("hours") && h("p", { class: "note" }, "Preview: sample times until " + core.shop.name + " confirms its hours."), table, heading, times, more].filter(Boolean);
  }

  function checkWhen() {
    if (!choice.date) return refuse("Pick a day.");
    if (hasHours ? !choice.start : !choice.part) return refuse("Pick a time.", null);
    return refuse("");
  }

  // ---- 3. the car

  /* A field that writes straight into choice. */
  function field(part, name, label, more, hint) {
    const input = h(more && more.rows ? "textarea" : "input", Object.assign({ name: name, type: more && more.rows ? null : "text", oninput: function () { part[name] = input.value.trim(); if (input.hasAttribute("aria-invalid")) { input.removeAttribute("aria-invalid"); refuse(""); } } }, more));
    input.value = part[name];
    return h("label", { class: "f" }, h("span", null, label), hint && h("small", null, hint), input);
  }

  function drawWhere() {
    const a = choice.address, v = choice.vehicle, outside = h("div", { class: "outside", role: "status" });
    const zip = field(a, "postal", "ZIP", { inputmode: "numeric", autocomplete: "postal-code", maxLength: 5 });
    function look() {
      outside.replaceChildren(...(isZip(a.postal) && !inArea(a.postal) ? [h("p", { class: "bad" }, "That ZIP looks outside our area. Call ", phoneText(), " and ask."),
        h("a", { class: "btn btn-line", href: tel }, "Call")] : []));
    }
    zip.addEventListener("input", look);
    look();
    return [h("div", { class: "stack" },
      choice.recalled && h("div", { class: "back-in" }, h("p", null, "Filled in from " + choice.recalled + "."), h("button", { type: "button", class: "plain", onclick: forget }, "Clear")),
      field(a, "line1", "Street", { autocomplete: "address-line1", maxLength: 120 }),
      h("div", null, h("div", { class: "two" }, field(a, "city", "City", { autocomplete: "address-level2", maxLength: 80 }), zip), outside),
      field(a, "note", "Gate code or parking spot", { autocomplete: "off", maxLength: 300 }, "Leave it empty if there is none."),
      h("div", { class: "two" }, field(v, "year", "Year", { inputmode: "numeric", autocomplete: "off", maxLength: 4 }), field(v, "make", "Make", { autocomplete: "off", maxLength: 40 }),
        field(v, "model", "Model", { autocomplete: "off", maxLength: 40 }), field(v, "color", "Color", { autocomplete: "off", maxLength: 40 })))];
  }

  function forget() {
    core.remember("me", null);
    const fresh = nothing();
    ["address", "vehicle", "client", "remember", "recalled"].forEach(function (part) { choice[part] = fresh[part]; });
    show(at);
    $("[name=line1]", body).focus();
  }

  const input = function (name) { return name ? $("[name=" + name + "]", body) : null; };

  function checkWhere() {
    const a = choice.address, v = choice.vehicle;
    if (!a.line1) return refuse("Add the street address.", input("line1"));
    if (!a.city) return refuse("Add the city.", input("city"));
    if (!isZip(a.postal)) return refuse("A ZIP has five digits.", input("postal"));
    if (!inArea(a.postal)) return refuse("That ZIP looks outside our area.", input("postal"));
    if (v.year && !/^(19|20)\d\d$/.test(v.year)) return refuse("The year has four digits, like 2019.", input("year"));
    if (!v.make) return refuse("Add the make of the car.", input("make"));
    if (!v.model) return refuse("Add the model.", input("model"));
    return refuse("");
  }

  // ---- 4. who it is for, and the money

  function drawWho() {
    const c = choice.client, quote = quoteOf(choice);
    const moved = said;
    said = "";
    const tick = h("input", { type: "checkbox", name: "remember", checked: choice.remember, onchange: function () { choice.remember = tick.checked; } });
    return [h("div", { class: "stack" },
      moved && h("p", { role: "status" }, h("b", null, moved)),
      field(c, "name", "Name", { autocomplete: "name", maxLength: 80 }),
      field(c, "phone", "Mobile", { type: "tel", autocomplete: "tel", maxLength: 24 }),
      field(c, "email", "Email", { type: "email", autocomplete: "email", maxLength: 160 }, core.shop.live ? "Your confirmation goes here." : "For the confirmation, once the site is live."),
      field(choice, "note", "Anything else?", { rows: 2, maxLength: 500 }),
      h("label", { class: "tick" }, tick, "Remember me on this phone"),
      moneyOf(quote), termsOf(quote.policy))];
  }

  /* Label and value, one under the other. */
  function pairs(name, rows) {
    return h("dl", { class: name }, rows.filter(Boolean).map(function (row) { return h("div", null, h("dt", null, row[0]), h("dd", null, row[1])); }));
  }

  function moneyOf(quote) {
    const cash = core.money, isPart = quote.dueNowCents > 0 && quote.dueNowCents < quote.totalCents;
    return pairs("money", [[service(choice.service).name, cash(quote.totalCents)], isPart && ["Deposit now", cash(quote.dueNowCents)],
      quote.holdCents > 0 && ["Held, not charged", cash(quote.holdCents)], isPart && ["When it’s done", cash(quote.dueLaterCents)]]);
  }

  /* The terms as the core words them, with every number in them, above the button that agrees to them. */
  function termsOf(policy) {
    if (!hasHours || policy.type === "none") return null;
    const says = policy.sentences;
    return [core.sample.includes("policy") && h("p", { class: "note" }, "Preview: sample deposit and terms until the business sets its own."),
      h("div", { class: "terms" }, [says.now, says.cancel].filter(Boolean).map(function (sentence) { return h("p", null, sentence); }))];
  }

  function checkWho() {
    const c = choice.client;
    if (!c.name) return refuse("Add your name.", input("name"));
    if (c.phone.replace(/\D/g, "").length < 10) return refuse("Add a mobile number with its area code.", input("phone"));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return refuse("Add an email address, like name@example.com.", input("email"));
    return refuse("");
  }

  // ------------------------------------------------------------------ booking and paying

  let deal = null;                      // the booking being made: { key, idem, started }
  let letting = Promise.resolve();      // a time that is being given back
  let finished = null;                  // what came of it: { booking, token, waiting }
  let said = "";                        // one sentence for the top of the next form
  let isMounted = false;

  /* The words of the form in the shape core.book.start takes. An empty field is left out. */
  function argsOf(one) {
    const filled = function (part) { return Object.fromEntries(Object.entries(part).filter(function (pair) { return pair[1]; })); };
    const car = filled(one.vehicle);
    if (car.year) car.year = Number(car.year);
    return Object.assign({ lines: linesOf(one), slot: { start: one.start, resourceId: one.resourceId }, postal: one.address.postal,
      address: Object.assign({ region: "CA" }, filled(one.address)), vehicle: car, client: filled(one.client) }, one.note ? { note: one.note } : {});
  }

  function commit() {
    const one = choice;
    core.remember("me", one.remember ? { address: one.address, vehicle: one.vehicle, client: one.client } : null, { personal: true });
    if (!one.start) return land({ booking: null });          // no hours are known: the message is all there is
    if (navigator.onLine === false) return refuse("You are offline. Everything you typed is still here. Try again when you are back online.");
    return working(async function () {
      await letting;
      const args = argsOf(one), key = JSON.stringify(args);
      if (!deal || deal.key !== key) deal = { key: key, idem: core.idem() };
      const started = await core.book.start(Object.assign({ agreed: true, idem: deal.idem }, args));
      if (!started.ok) return function () { trouble(started.error); };
      deal.started = started;
      return function () { if (started.payment) forward(PAY); else land({ booking: started.booking, token: started.token }); };
    });
  }

  /* The last screen takes the place of the one before it, so Back can not send the same thing twice. */
  function land(result) {
    finished = result;
    deal = null;
    history.replaceState({ sheet: END, deep: deep() }, "");
    goTo(END);
  }

  /* Leaving the payment screen gives the time back at once, or it would be taken for ten minutes by nobody. */
  function leavePay() {
    if (isMounted) core.pay.unmount();
    isMounted = false;
    if (deal && deal.started && !finished) letting = core.manage.cancel(deal.started.token).catch(function () { /* it lapses by itself */ });
    deal = null;
  }

  // ---- 5. the payment

  function payTitle() {
    const payment = deal.started.payment;
    if (payment.mode !== "pay") return payment.mode === "hold" ? "Card hold" : "Save your card";
    return deal.started.quote && !deal.started.quote.dueLaterCents ? "Payment" : "Deposit";
  }

  function drawPay() {
    const payment = deal.started.payment, quote = deal.started.quote, place = h("div", { class: "pay" }), minutes = core.shop.booking.holdMinutes;
    mount(place);
    return [h("div", { class: "stack" },
      quote ? moneyOf(quote) : pairs("money", (payment.summary || []).map(function (row) { return [row.label, row.cents ? core.money(row.cents) : "Yes"]; })),
      core.mode === "live" && h("p", null, "We keep this time for you for " + minutes + " minutes."),
      place, termsOf({ sentences: payment.sentences || {} }))];
  }

  async function mount(place) {
    const mine = deal, payment = mine.started.payment, files = [["onest-latin-400-normal", "400"], ["onest-latin-500-normal", "500"]];
    isMounted = false;
    next.setAttribute("aria-disabled", "true");
    const answer = await core.pay.mount(place, payment, {
      summary: false, keep: { token: mine.started.token, service: choice.service, start: choice.start },
      appearance: { theme: "flat", variables: { fontFamily: "Onest, sans-serif", fontSizeBase: "17px", colorPrimary: "#0B0D10", colorText: "#0B0D10", colorBackground: "#FFFFFF", colorDanger: "#9B1C1C", borderRadius: "6px" },
        rules: { ".Input": { border: "1px solid #0B0D10" }, ".Label": { fontWeight: "500" } } },
      fonts: files.map(function (file) { return { family: "Onest", weight: file[1], src: "url(" + new URL("fonts/" + file[0] + ".woff2", document.baseURI) + ")" }; })
    });
    if (deal !== mine || at !== PAY) return;
    next.removeAttribute("aria-disabled");
    isMounted = !!answer.ok;
    if (answer.ok) return paintFoot();
    refuse(answer.error.message);
    next.textContent = "Try again";
  }

  function payNow() {
    if (next.getAttribute("aria-disabled") === "true") return;
    if (!isMounted) { refuse(""); return mount($(".pay", body)); }
    if (navigator.onLine === false) return refuse("You are offline. Nothing was charged. Try again when you are back online.");
    return working(async function () {
      const token = deal.started.token, answer = await core.pay.confirm();
      return function () {
        if (answer.ok) land({ booking: answer.booking || deal.started.booking, token: token, waiting: answer.status === "processing" });
        else trouble(answer.error);
      };
    });
  }

  // ---- what can go wrong, each with its way on

  const FIELDS = { "client.name": [WHO, "name"], "client.phone": [WHO, "phone"], "client.email": [WHO, "email"], note: [WHO, "note"], postal: [2, "postal"],
    "address.line1": [2, "line1"], "address.city": [2, "city"], "address.postal": [2, "postal"], "address.note": [2, "note"],
    "vehicle.year": [2, "year"], "vehicle.make": [2, "make"], "vehicle.model": [2, "model"], "vehicle.color": [2, "color"] };

  function trouble(error) {
    const code = error.code, spot = FIELDS[error.field];
    if (code === "slot_taken" || code === "sold_out") return offerTimes("That time was just taken.", error);
    if (["closed", "too_soon", "too_far", "paused"].includes(code)) return offerTimes("That time is not open any more.", error);
    if (code === "out_of_area") return backTo(2, error.message, "postal");
    if (code === "expired") return stuck("The time ran out.", error.message, [["Take the time again", function () { backTo(WHO); }]]);
    if (code === "payment_failed" && error.final) return stuck("The payment did not go through.", error.message, [["Start the payment again", function () { backTo(WHO); }]], true);
    if (code === "bad_request" && spot) return spot[0] === at ? refuse(error.message, input(spot[1])) : backTo(spot[0], error.message, spot[1]);
    if (["payment_failed", "needs_action", "bad_request"].includes(code)) return refuse(error.message);
    return refuse([error.message + " Or ", h("a", { href: tel }, "call ", phoneText()), "."]);
  }

  /* In place of the screen: what happened, and the buttons that lead on. Everything typed stays in `choice`. */
  function stuck(head, words, ways, withCall) {
    title.textContent = head;
    refuse("");
    next.hidden = true;
    body.replaceChildren(h("div", { class: "stack" }, h("p", { role: "alert" }, words),
      h("div", { class: "send is-list" }, ways.map(function (way, i) { return h("button", { type: "button", class: "btn " + (way[2] || (i ? "btn-line" : "btn-ink")), onclick: way[1] }, way[0]); }),
        withCall && h("a", { class: "btn btn-line", href: tel }, "Call " + core.shop.phoneLabel))));
    body.scrollTop = 0;
    title.focus();
  }

  async function offerTimes(head, error) {
    let slots = error.next || error.slots || [];
    if (!slots.length) {
      const got = await core.next({ lines: linesOf(choice), zone: zone, count: 3 });
      slots = got.ok ? got.slots : [];
    }
    // Taken while the customer was paying: what happens to the money comes first.
    const money = error.final ? error.message + " " : "";
    stuck(head, money + (slots.length ? "These are the next open times. What you typed stays." : "Pick another day. What you typed stays."), slots.map(function (slot) {
      return [core.time.label(slot.start, "full"), function () {
        choice.start = slot.start;
        choice.date = core.time.parts(slot.start).date;
        choice.resourceId = slot.resourceId;
        said = "Your time is now " + core.time.label(slot.start, "full") + ".";
        if (at === WHO) { show(WHO); title.focus(); } else backTo(WHO);
      }, "btn-line"];
    }).concat([["Pick another day", function () { drop(); backTo(1); }, slots.length ? "btn-line" : "btn-ink"]]));
    function drop() { choice.start = choice.resourceId = null; }
  }

  /* Opens the sheet somewhere else than at its first step: back from the bank, or from the customer's own page. */
  function openAt(n, depth) {
    if (!depth) history.replaceState(null, "");
    history.pushState({ sheet: n, deep: depth || 1 }, "");
    show(n);
    sheet.showModal();
    title.focus();
  }

  async function comeBack() {
    const result = await core.pay.resume();
    if (result) {
      const kept = result.kept || {};
      Object.assign(choice, { service: kept.service || packages()[0].id, start: kept.start || null });
      if (result.ok) { finished = { booking: result.booking, token: kept.token, waiting: result.status === "processing" }; return openAt(END); }
      if (result.payment) { deal = { started: { payment: result.payment, token: kept.token } }; openAt(PAY); return refuse(result.error.message); }
      finished = { booking: null, words: result.error.message, again: !!result.error.final };
      return openAt(END);
    }
    const again = core.recall("again");
    core.remember("again", null);
    if (!again || !service(again.service)) return;
    if (again.start) { choice.start = again.start; choice.date = core.time.parts(again.start).date; }
    choice.service = again.service;
    // The package is known, so it opens at the days. Back still leads to the packages.
    history.pushState({ sheet: 0, deep: 1 }, "");
    openAt(1, 2);
  }

  function messageOf(one) {
    const a = one.address, v = one.vehicle, pack = service(one.service);
    return ["Hi MD, I'd like to request a detail.", "",
      "Package: " + pack.name + " (" + core.money(pack.priceCents) + ")",
      "When: " + whenOf(one),
      "Where: " + a.line1 + ", " + a.city + " " + a.postal,
      a.note ? "Gate or parking: " + a.note : null,
      "Car: " + carOf(v),
      "Name: " + one.client.name,
      "Mobile: " + one.client.phone,
      one.note ? "Also: " + one.note : null].filter(function (line) { return line !== null; }).join("\n");
  }

  const carOf = function (v) { return [v.year, v.color, v.make, v.model].filter(Boolean).join(" "); };

  // ---- the end

  function endTitle() {
    if (finished.again) return "The payment did not go through.";
    if (finished.words || finished.waiting) return "Almost there.";
    return core.mode === "demo" ? "Your request is ready." : "You’re booked.";
  }

  function drawEnd() {
    if (finished.words) return [h("div", { class: "stack" }, h("p", null, finished.words), h("div", { class: "send is-list" },
      finished.again && h("button", { type: "button", class: "btn btn-ink", onclick: timesAgain }, "Pick a time again"), h("a", { class: "btn btn-line", href: tel }, "Call " + core.shop.phoneLabel)))];
    const isLive = core.mode === "live";
    return [h("div", { class: "stack" }, factsOf(), isLive ? drawBooked() : drawPreview(), !isLive && startOver())];
  }

  function timesAgain() {
    finished = null;
    choice.start = null;
    history.replaceState({ sheet: 1, deep: deep() }, "");
    goTo(1);
  }

  /* From the booking the core made, so that the page says what was really kept. Without one, from the form. */
  function factsOf() {
    const made = finished.booking || {}, quote = made.quote || quoteOf(choice), a = made.address || choice.address, line = (made.lines || [])[0] || service(choice.service);
    return pairs("told", [["Package", line.name + ", " + core.money(quote.totalCents)], ["When", made.start ? core.time.label(made.start, "full") : whenOf(choice)],
      ["Where", [a.line1, [a.city, a.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ")], ["Car", carOf(made.vehicle || choice.vehicle)]].filter(function (pair) { return pair[1]; }));
  }

  const linkOf = function (words, look) {
    return finished.token && h("a", { class: look, href: core.shop.links.manage + "#m=" + encodeURIComponent(finished.token) }, words);
  };

  function drawBooked() {
    const made = finished.booking, mail = choice.client.email;
    return [
      made && made.quote.dueNowCents > 0 && !finished.waiting && pairs("money", [["Paid now", core.money(made.paid)], ["When it’s done", core.money(made.due)]]),
      h("p", null, finished.waiting ? "Your payment is still going through. We will email you when it is done."
        : "The confirmation is on its way" + (mail ? " to " + mail : "") + ". The link in it moves or cancels the visit."),
      h("div", { class: "send" }, linkOf("Move or cancel", "btn btn-ink"),
        site.lengths && made && !finished.waiting && h("a", { class: "btn btn-line", href: core.ics(made), download: "md-" + made.ref + ".ics" }, "Add to calendar"),
        h("a", { class: "btn btn-line", href: "sms:" + core.shop.phone }, "Text MD a question"))
    ];
  }

  function drawPreview() {
    const text = messageOf(choice), copied = h("p", { role: "status" });
    async function copy() {
      try { await navigator.clipboard.writeText(text); copied.textContent = "Copied. Paste it into a text to " + core.shop.phoneLabel + "."; }
      catch (err) { copied.textContent = "Copying is blocked here. Use Send as text or Call."; }
    }
    return [
      h("p", { class: "note" }, "Preview. This is not sent to the shop. Nothing is booked or charged."),
      h("p", null, "To send it to MD yourself:"),
      h("div", null, h("div", { class: "send" }, h("a", { class: "btn btn-ink", href: "sms:" + core.shop.phone + "?&body=" + encodeURIComponent(text) }, "Send as text"),
        h("button", { type: "button", class: "btn btn-line", onclick: copy }, "Copy the message"), h("a", { class: "btn btn-line", href: tel }, "Call")), copied),
      finished.token && h("p", { class: "mailed" }, "Once the site is live, an email brings the link to move or cancel. ", linkOf("Open it here", ""), ".")
    ];
  }

  // ------------------------------------------------------------------ start

  try { localStorage.removeItem("md.me"); } catch (err) { /* storage is off: then there is nothing to clear */ }
  if (deep()) history.replaceState(null, "");
  takeMemory();
  paintFacts();
  paintMode();
  paintPrices();
  addZip();
  startFilm();
  core.on("catalog", function () {
    paintPrices();
    if (!sheet.open) return;
    if (at === 0) show(0);
    const money = $(".money", body);
    if (at === WHO && money) { money.replaceWith(moneyOf(quoteOf(choice))); paintFoot(); }
  });
  core.ready().then(function () { addPairs(); return takeAccount(); }).then(comeBack, function () { /* the prices are on the page, and each step asks again */ });

  $$("[data-pick],[data-open]").forEach(function (link) {
    link.setAttribute("role", "button");
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", function (event) { event.preventDefault(); open(link.dataset.pick, link.dataset.pick ? link : null); });
    link.addEventListener("keydown", function (event) { if (event.key === " ") { event.preventDefault(); link.click(); } });
  });
})();
