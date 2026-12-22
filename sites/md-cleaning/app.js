/* The page: facts, the four prices, the ZIP check, and the request sheet up to the button that commits.

   Everything the visitor has chosen is in one object, `choice`. Every screen is drawn from it, so a choice that no
   longer holds is taken out in one place. The sheet ends in commit(choice): that is where a booking is made. */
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

  function startWash() {
    const figure = $(".car"), caption = $("figcaption", figure), says = $("[data-wash-says]"), again = $("[data-again]");
    const photo = $("img", figure), dirty = says.textContent;
    const gone = function () { figure.hidden = true; };
    if (photo.complete && !photo.naturalWidth) return gone();
    photo.addEventListener("error", gone);
    const wash = window.Grime.wash(figure, { on: function (isClean) {
      caption.hidden = false;
      says.textContent = isClean ? "Clean." : dirty;
      again.hidden = !isClean;
    } });
    again.addEventListener("click", function () { wash.again(); $(".car-slide").focus({ preventScroll: true, focusVisible: false }); });
  }

  // ------------------------------------------------------------------ what was chosen

  /* start: milliseconds, and a time the van is free. part: morning or so, only when no hours are known. */
  function nothing() {
    return { service: null, date: null, start: null, resourceId: null, part: null,
      address: { line1: "", city: "", postal: "", note: "" }, vehicle: { year: "", make: "", model: "", color: "" },
      client: { name: "", phone: "", email: "" }, note: "", remember: false, recalled: false };
  }

  let choice = nothing();
  const hasHours = Object.values(core.shop.hours || {}).some(function (ranges) { return ranges.length; });
  const linesOf = function (one) { return [{ id: one.service }]; };

  function takeMemory() {
    const me = core.recall("me");
    if (!me) return;
    ["address", "vehicle", "client"].forEach(function (part) { Object.assign(choice[part], me[part]); });
    choice.recalled = choice.remember = true;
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
  const steps = [
    { title: "Which package?", draw: drawPackage, check: checkPackage },
    { title: "When?", draw: drawWhen, check: checkWhen },
    { title: "Where is the car?", draw: drawWhere, check: checkWhere },
    { title: "Your name and number", draw: drawWho, check: checkWho }
  ];
  let at = 0, turning = false;

  function show(n) {
    at = n;
    const step = steps[n];
    title.textContent = step ? step.title : "Your request is ready.";
    $("[data-step]").textContent = step ? "Step " + (n + 1) + " of " + steps.length : "";
    $(".ask-line i").style.transform = "scaleX(" + Math.min(1, (n + 1) / steps.length) + ")";
    $(".ask-foot").hidden = !step;
    back.hidden = n === 0;
    refuse("");
    body.replaceChildren(...(step ? step.draw() : drawEnd()));
    if (step && n > 0) body.append(startOver());
    body.scrollTop = body.parentNode.scrollTop = 0;
    paintFoot();
  }

  function paintFoot() {
    const one = service(choice.service);
    $("[data-sum-name]").textContent = one ? one.name + (whenOf(choice) ? "," : "") : "";
    $("[data-sum-when]").textContent = whenOf(choice);
    $("[data-sum-price]").textContent = one ? core.money(quoteOf(choice).totalCents) : "";
    $(".ask-sum").hidden = at === 0 || !one;
    next.textContent = at === steps.length - 1 ? payWords() : "Next";
    $(".ask-price").hidden = at === steps.length - 1;
    next.classList.toggle("is-wide", at === steps.length - 1);
    paintChosen();
  }

  function payWords() {
    if (core.mode === "demo") return "Finish (preview, no charge)";
    const due = quoteOf(choice).dueNowCents;
    return due ? "Pay " + core.money(due) + " deposit" : "Request this time";
  }

  function refuse(words, field) {
    wrong.textContent = words;
    wrong.hidden = !words;
    if (words && field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
    return !words;
  }

  /* The phone's Back button goes one step back, and out of the sheet from the first one. */
  function open(id, from) {
    if (sheet.open || turning) return;
    if (id && id !== choice.service) choice.service = id;
    if (!choice.service) choice.service = packages()[0].id;
    history.pushState({ sheet: 0 }, "");
    turning = true;
    Kit.swap(function () { turning = false; show(0); sheet.showModal(); title.focus(); },
      from ? [["price", $(".row-p", from), function () { return $("input:checked ~ .row-p", body); }]] : []);
  }

  function goTo(n) {
    turning = true;
    Kit.swap(function () { turning = false; show(n); title.focus(); }, [["edge", $(".ask-line i"), function () { return $(".ask-line i"); }]]);
  }

  function forward(n) {
    history.pushState({ sheet: n }, "");
    goTo(n);
  }

  window.addEventListener("popstate", function (event) {
    const n = event.state && event.state.sheet;
    if (!sheet.open) return;
    if (typeof n === "number") goTo(n);
    else Kit.swap(function () { sheet.close(); });
  });
  sheet.addEventListener("close", function () {
    const n = history.state && history.state.sheet;
    if (typeof n === "number") history.go(-(n + 1));
  });
  sheet.addEventListener("cancel", function (event) { event.preventDefault(); shut(); });
  $("[data-close]").addEventListener("click", shut);
  back.addEventListener("click", function () { history.back(); });

  function shut() { Kit.swap(function () { sheet.close(); }); }

  $("form", sheet).addEventListener("submit", function (event) {
    event.preventDefault();
    if (turning) return;                     // pressed twice, it is still one step
    $$("[aria-invalid]", body).forEach(function (field) { field.removeAttribute("aria-invalid"); });
    if (!steps[at].check()) return;
    if (at < steps.length - 1) forward(at + 1);
    else commit(choice);
  });

  function startOver() {
    return h("p", null, h("button", { type: "button", class: "plain", onclick: function () {
      const same = choice.service;
      choice = nothing();
      choice.service = same;
      history.go(-at);                       // the first step again, and Back from there leaves the sheet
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
      choice.recalled && h("div", { class: "back-in" }, h("p", null, "Filled in from last time."), h("button", { type: "button", class: "plain", onclick: forget }, "Clear")),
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

  const input = function (name) { return $("[name=" + name + "]", body); };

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
    const c = choice.client, quote = quoteOf(choice), one = service(choice.service), says = quote.policy.sentences;
    const lines = [[one.name, quote.totalCents]];
    if (quote.dueNowCents) lines.push(["Deposit now", quote.dueNowCents], ["When it's done", quote.dueLaterCents]);
    const tick = h("input", { type: "checkbox", name: "remember", checked: choice.remember, onchange: function () { choice.remember = tick.checked; } });
    return [h("div", { class: "stack" },
      field(c, "name", "Name", { autocomplete: "name", maxLength: 80 }),
      field(c, "phone", "Mobile", { type: "tel", autocomplete: "tel", maxLength: 24 }),
      field(c, "email", "Email", { type: "email", autocomplete: "email", maxLength: 160 }, core.shop.live ? "Your confirmation goes here." : "For the confirmation, once the site is live."),
      field(choice, "note", "Anything else?", { rows: 2, maxLength: 500 }),
      h("label", { class: "tick" }, tick, "Remember me on this phone"),
      h("dl", { class: "money" }, lines.map(function (line) { return h("div", null, h("dt", null, line[0]), h("dd", null, core.money(line[1]))); })),
      core.sample.includes("policy") && h("p", { class: "note" }, "Preview: sample deposit and terms until the business sets its own."),
      quote.policy.type !== "none" && h("div", { class: "terms" }, h("p", null, says.now), h("p", null, says.cancel)))];
  }

  function checkWho() {
    const c = choice.client;
    if (!c.name) return refuse("Add your name.", input("name"));
    if (c.phone.replace(/\D/g, "").length < 10) return refuse("Add a mobile number with its area code.", input("phone"));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return refuse("Add an email address, like name@example.com.", input("email"));
    return refuse("");
  }

  // ------------------------------------------------------------------ the button that commits

  /* Everything is chosen and checked. one.start and one.resourceId are the slot, linesOf(one) the lines, and
     address, vehicle, client and note are in the shape core.book.start takes. */
  function commit(one) {
    core.remember("me", one.remember ? { address: one.address, vehicle: one.vehicle, client: one.client } : null, { personal: true });
    forward(steps.length);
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

  function drawEnd() {
    const text = messageOf(choice), a = choice.address, pack = service(choice.service), copied = h("p", { role: "status" });
    async function copy() {
      try { await navigator.clipboard.writeText(text); copied.textContent = "Copied. Paste it into a text to " + core.shop.phoneLabel + "."; }
      catch (err) { copied.textContent = "Copying is blocked here. Use Send as text or Call."; }
    }
    return [h("div", { class: "stack" },
      h("dl", { class: "told" }, [["Package", pack.name + ", " + core.money(pack.priceCents)], ["When", whenOf(choice)], ["Where", a.line1 + ", " + a.city + " " + a.postal], ["Car", carOf(choice.vehicle)]]
        .map(function (line) { return h("div", null, h("dt", null, line[0]), h("dd", null, line[1])); })),
      h("p", { class: "note" }, "Preview. This is not sent to the shop. Nothing is booked or charged."),
      h("p", null, "To send it to MD yourself:"),
      h("div", null, h("div", { class: "send" }, h("a", { class: "btn btn-ink", href: "sms:" + core.shop.phone + "?&body=" + encodeURIComponent(text) }, "Send as text"),
        h("button", { type: "button", class: "btn btn-line", onclick: copy }, "Copy the message"), h("a", { class: "btn btn-line", href: tel }, "Call")), copied),
      startOver())];
  }

  // ------------------------------------------------------------------ start

  try { localStorage.removeItem("md.me"); } catch (err) { /* storage is off: then there is nothing to clear */ }
  if (history.state && typeof history.state.sheet === "number") history.replaceState(null, "");
  takeMemory();
  paintFacts();
  paintPrices();
  addZip();
  startWash();
  core.on("catalog", function () { paintPrices(); if (sheet.open && at === 0) show(0); });
  core.ready().then(addPairs);

  $$("[data-pick],[data-open]").forEach(function (link) {
    link.setAttribute("role", "button");
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", function (event) { event.preventDefault(); open(link.dataset.pick, link.dataset.pick ? link : null); });
    link.addEventListener("keydown", function (event) { if (event.key === " ") { event.preventDefault(); link.click(); } });
  });
})();
