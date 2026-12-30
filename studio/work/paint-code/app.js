/* The page: the color of the car, what its owner sees in the sun, and the plan that follows from both.

   Everything the visitor has picked is in `choice`. Each change goes through change(), which works the rest out again and
   writes all of it, so nothing from an earlier pick can stay behind. The sheet with the dates is in sheet.js. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const site = window.SHOP.site;
  const $ = function (id) { return document.getElementById(id); };
  const roomy = window.matchMedia("(min-width: 1024px)");

  const choice = {
    color: site.openOn,
    colorPicked: false,             // false: the page is only showing a color, the visitor has not said it is theirs
    line: null,                     // what they see in the sun: an id from site.lines
    step: null,                     // "one-step" or "two-step" when they went against the page's advice
    size: "car",
    protect: null,
    extras: []
  };

  /* What each half of the panel shows: marks, haze, gloss, and the kind of problem (0 swirls, 1 spots, 2 dull, 3 scratch). */
  const BEFORE = { swirls: [1, 0.25, 0.7, 0], spots: [1, 0.15, 0.75, 1], dull: [0.4, 0.9, 0.3, 2], scratch: [1, 0.1, 0.8, 3], new: [0.3, 0.05, 0.85, 0] };
  const AFTER = { "one-step": [0.35, 0.05, 0.9, 0], spots: [0.1, 0.05, 0.9, 1], "two-step": [0.05, 0, 1, 0], coated: [0.05, 0, 1.15, 0], scratch: [0.6, 0, 1, 3] };
  const LEFT_WORDS = { swirls: "with swirl marks", spots: "with water spots", dull: "dull, with no clear reflection", scratch: "with one deep scratch", new: "new, with light marks from the dealer’s wash" };

  /* The first sentence of a plan, where the color of the car changes the answer. */
  const COLOR_WORDS = {
    black: ["Black shows every pass of a wash mitt. It also shows the biggest change.", ["swirls", "new"]],
    blue: ["Dark metallics show swirls in direct sun and hide them in shade.", ["swirls", "new"]],
    green: ["Dark metallics show swirls in direct sun and hide them in shade.", ["swirls", "new"]],
    red: ["Red shows haze early. Polishing clears it.", ["swirls", "dull"]],
    gray: ["Gray hides light swirls. You mostly see them under a lamp or a gas station canopy.", ["swirls"]],
    silver: ["Silver hides swirls better than any color. A one-step is usually all it needs.", ["swirls"]],
    white: ["Swirls barely show on white. What you notice is dullness and a gray film.", ["swirls", "dull"]],
    pearl: ["Swirls barely show on white. What you notice is dullness and a gray film.", ["swirls", "dull"]]
  };
  const PROBLEM_WORDS = {
    "two-step": "Two passes: a compound takes out the marks, a polish clears the haze the compound leaves.",
    "one-step": "One pass with a finishing polish clears the light marks. Deeper ones soften.",
    spots: "If the spots have etched into the clear coat, it may need a second pass. The test spot tells us.",
    dull: "Dull paint needs both passes. If the clear coat is peeling or turning white, polishing can’t save that panel, and we’ll say so before we start.",
    scratch: "If your fingernail catches, the scratch is through the clear coat. Polish won’t remove it. It rounds the edges so it catches less light. Bring it in and we’ll look.",
    new: "New paint usually arrives with light marks from the dealer’s wash. A light polish clears them before the coating locks the finish in."
  };
  const EXTRA_WORDS = { wheels: "Wheel faces", glass: "All glass", trim: "Outside plastic trim", inside: "Leather and fabric" };

  /* ---------- small helpers ---------- */

  /* make("p", "why", "Text") or make("p", "why", [nodes]). Words only ever go on the page as text. */
  function make(tag, name, inside) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (Array.isArray(inside)) node.append.apply(node, inside.filter(Boolean));
    else if (inside !== undefined && inside !== null) node.textContent = String(inside).replace(/(\w)'(\w)/g, "$1\u2019$2");     // the core's sentences carry the straight mark
    return node;
  }

  /* The page is written with links and plain rows, so that it reads without this script. Here they become buttons. */
  function toButton(node, press) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = node.className;
    button.append.apply(button, Array.from(node.childNodes));
    button.addEventListener("click", function () { press(button); });
    node.replaceWith(button);
    return button;
  }

  /* ---------- the facts, out of the shop ---------- */

  function colorNow() { return site.colors.find(function (one) { return one.id === choice.color; }); }
  function lineNow() { return site.lines.find(function (one) { return one.id === choice.line; }) || null; }
  function advised(line) { return line[colorNow().light ? "light" : "dark"]; }

  function serviceNow() {
    const line = lineNow() || site.lines[0];
    return line.id === "swirls" && choice.step ? choice.step : advised(line);
  }

  /* A service at a size, without what goes on top. */
  function priceOf(id, size) {
    const at = core.shop.index;
    if (at.options[id]) return at.options[id].priceCents;
    const service = at.services[id];
    if (!service || !size) return service ? service.priceCents : null;
    const own = service.variantAdds && service.variantAdds[size];
    const shared = at.variants.size.choices.find(function (one) { return one.id === size; });
    return service.priceCents + (own || shared).addCents;
  }

  function bookingLines() {
    return [{ id: serviceNow(), qty: 1, variants: { size: choice.size }, options: [choice.protect].concat(choice.extras).filter(Boolean) }];
  }

  function quoteNow() { return core.local.quote({ kind: "booking", lines: bookingLines() }); }

  function daysWords(count) {
    return (count === 1 ? "1 day" : count + " days") + " in the studio";
  }

  /* "Two-step and a 3-year coating" */
  function planWords() {
    const service = { "one-step": "One-step polish", "two-step": "Two-step correction", prep: "Prep polish" }[serviceNow()];
    const coat = choice.protect ? core.shop.index.options[choice.protect].name.match(/(\d+) year/) : null;
    return coat ? service.replace(" correction", "") + " and a " + coat[1] + "-year coating" : service;
  }

  /* ---------- prices on the page ---------- */

  function paintPrices() {
    document.querySelectorAll("[data-price]").forEach(function (cell) {
      const want = cell.dataset.price.split(" ");
      const cents = priceOf(want[0], want[1]);
      if (cents !== null) cell.textContent = core.money(cents);
    });
    paintRows();
  }

  /* The five lines. Once the visitor has said which color is theirs, the first one stops saying "one or two". */
  function paintRows() {
    site.lines.forEach(function (line) {
      const row = document.querySelector('[data-line="' + line.id + '"]');
      const from = row.querySelector(".cost b");
      if (!from) return;
      const settled = line.id === "swirls" && choice.colorPicked;
      const services = settled ? [advised(line)] : [line.dark, line.light];
      const cents = Math.min.apply(null, services.map(function (id) { return priceOf(id, "car"); })) + (line.protect ? priceOf(line.protect) : 0);
      from.textContent = core.money(cents);
      if (line.id === "swirls") {
        row.querySelector(".fix").textContent = !settled ? "One-step or two-step"
          : (advised(line) === "two-step" ? "On " + colorNow().name.toLowerCase() + ", a two-step" : "On " + colorNow().name.toLowerCase() + ", a one-step");
      }
    });
  }

  /* ---------- the panel ---------- */

  function rightState() {
    const line = lineNow();
    if (line && line.id === "scratch") return { state: AFTER.scratch, words: ["Softer, still there", ""], said: "the same scratch, softer but still there" };
    const service = serviceNow();
    if (choice.protect) {
      const first = { "two-step": "correction", "one-step": "polish", prep: "prep" }[service];
      return { state: AFTER.coated, words: ["After " + first + " and coating", ""], said: "the same paint after " + first + " and a coating" };
    }
    if (service === "two-step") return { state: AFTER["two-step"], words: ["After a two-step", " correction"], said: "the same paint after a two-step correction" };
    return { state: line && line.id === "spots" ? AFTER.spots : AFTER["one-step"], words: ["After a one-step", " polish"], said: "the same paint after a one-step polish" };
  }

  const panel = window.LacquerPanel($("panel"), {
    plain: core.shop.demo && new URLSearchParams(location.search).get("look") === "plain",
    color: colorNow(), left: BEFORE.swirls, right: AFTER["two-step"],
    onMove: function (x) {
      const box = $("panel"), out = Math.abs(x - 0.5) * box.clientWidth / (box.clientHeight * 2.4);   // 2.4: the picture is that much wider than high
      const words = out > 0.31 ? "On the floor, " + (x < 0.5 ? "left" : "right") + " of the car" : x < 0.47 ? "Over the left half, as it is" : x > 0.53 ? "Over the right half, " + ($("cap-right").textContent.replace(/^After/, "after").replace(/^Softer/, "softer"))
        : "Over the tape, both halves lit";
      $("lamp").setAttribute("aria-valuetext", words);
    }
  });
  const shown = { color: choice.color, sides: "" };

  function paintPanel() {
    const right = rightState();
    const left = BEFORE[choice.line || "swirls"];
    const cap = $("cap-right");
    cap.replaceChildren(right.words[0], make("span", "wide", right.words[1]));
    if (shown.color !== choice.color) {
      shown.color = choice.color;
      panel.color(colorNow());
      document.documentElement.style.setProperty("--paint", colorNow().hex);
    }
    const sides = JSON.stringify([left, right.state]);
    if (shown.sides && shown.sides !== sides) {
      panel.sides(left, right.state);
      const x = panel.at()[0];
      if (x < 0.4 || x > 0.6) panel.rest(restAt());         // a new plan changes the right half: light both, so it shows
    }
    shown.sides = sides;
    const say = "Left: " + colorNow().name.toLowerCase() + " paint " + LEFT_WORDS[choice.line || "swirls"] + ". Right: " + right.said + ".";
    if ($("panel-says").textContent !== say) $("panel-says").textContent = say;
  }

  /* Next to an open plan only the lower part of the panel stays in view, so the lamp hangs lower there. */
  let isStuck = false;
  const STUCK = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--stuck"));
  function restAt() { return isStuck ? 1 - (STUCK / 2 + 14) / $("panel").offsetHeight : 0.5; }

  /* ---------- the open plan ---------- */

  let plan = null;                  // the parts of the open plan that change

  function radios(name, words, options, now, pick, more) {
    const set = make("fieldset", "choose", [make("legend", "", words)]);
    const box = make("div", "picks" + (more ? " " + more : ""));
    options.forEach(function (one) {
      const input = Object.assign(document.createElement("input"), { type: "radio", name: name, value: one.id || "", checked: one.id === now });
      input.addEventListener("change", function () { pick(one.id); });
      box.append(make("label", "pick", [input, make("span", "", one.name), one.price ? make("em", "", one.price) : null]));
    });
    set.append(box);
    return set;
  }

  function buildPlan() {
    const line = lineNow();
    const node = make("div", "plan");
    const why = make("div", "why");
    if (line.id === "scratch") {
      const look = make("button", "button", "Book a free inspection");
      look.type = "button";
      look.addEventListener("click", function () { sheet.open("inspect", look); });
      node.classList.add("plan-look");
      node.append(why, look);
      return { node: node, why: why };
    }

    const steps = make("ol", "steps");
    const what = make("div", "plan-what", [why, steps]);
    const index = core.shop.index;
    const groups = make("div", "plan-pick");
    let step = null;
    if (line.id === "swirls") {
      step = make("div", "");
      groups.append(step);
    }
    groups.append(radios("size", "Size", index.variants.size.choices, choice.size, function (id) { change({ size: id }); }, "three"));
    const coats = ["coat-3", "coat-7"].map(function (id) { return { id: id, name: index.options[id].name, price: core.money(index.options[id].priceCents) }; });
    const none = { id: null, name: "Six-month sealant, included" };
    const protect = radios("protect", "Then protect it", line.protect ? coats : [none].concat(coats), choice.protect, function (id) { change({ protect: id }); });
    protect.append(make("p", "hint", "A coating is one price for any size."));
    groups.append(protect);

    const also = make("fieldset", "choose", [make("legend", "", "Also coat")]);
    const ticks = make("div", "picks ticks");
    Object.keys(EXTRA_WORDS).forEach(function (id) {
      if (!index.options[id]) return;
      const input = Object.assign(document.createElement("input"), { type: "checkbox", value: id, checked: choice.extras.includes(id) });
      input.addEventListener("change", function () {
        change({ extras: input.checked ? choice.extras.concat(id) : choice.extras.filter(function (one) { return one !== id; }) });
      });
      ticks.append(make("label", "pick tick", [input, make("i", ""), make("span", "", EXTRA_WORDS[id]), make("em", "", core.money(index.options[id].priceCents))]));
    });
    also.append(ticks);

    const price = make("b", "");
    const days = make("span", "");
    const total = make("p", "total", [price, days]);
    total.setAttribute("aria-live", "polite");
    const hold = make("button", "button", "Hold these days");
    hold.type = "button";
    hold.addEventListener("click", function () { sheet.open("days", price); });
    const look = make("button", "link second", "Book a free inspection first");
    look.type = "button";
    look.addEventListener("click", function () { sheet.open("inspect", look); });
    const sum = make("div", "plan-sum", [total,
      make("p", "estimate", "This is an estimate. The firm price comes after we measure your paint at drop-off. If you’d rather not go ahead, we release the hold and you take the car home."),
      hold, look]);
    node.append(what, groups, also, sum);
    also.classList.add("plan-also");
    return { node: node, why: why, steps: steps, step: step, price: price, days: days, hold: hold };
  }

  function paintPlan() {
    const line = lineNow();
    if (!plan || !line) return;
    const service = serviceNow();
    const ofColor = COLOR_WORDS[choice.color];
    const first = ofColor && ofColor[1].includes(line.id) ? make("p", "", ofColor[0]) : null;
    plan.why.replaceChildren.apply(plan.why, [first, make("p", "", PROBLEM_WORDS[line.id === "swirls" ? service : line.id])].filter(Boolean));
    if (line.id === "scratch") return;

    const steps = { "two-step": ["Wash and decontaminate", "Compound", "Polish"], "one-step": ["Wash and decontaminate", "Polish"], prep: ["Wash and decontaminate", "Light polish"] }[service];
    plan.steps.replaceChildren.apply(plan.steps, steps.concat(choice.protect ? core.shop.index.options[choice.protect].name : "Six-month sealant").map(function (words) { return make("li", "", words); }));

    if (plan.step && plan.step.dataset.for !== choice.color + choice.size) {
      plan.step.dataset.for = choice.color + choice.size;
      const had = plan.step.contains(document.activeElement);
      plan.step.replaceChildren(radios("step", "How far to take it", ["two-step", "one-step"].map(function (id) {
        return { id: id, name: id === "two-step" ? "Two-step, takes the marks out" : "One-step, clears light marks", price: core.money(priceOf(id, choice.size)) };
      }), service, function (id) { change({ step: id }); }));
      if (had) plan.step.querySelector("input:checked").focus();
    }

    const quote = quoteNow();
    plan.price.textContent = quote.ok ? core.money(quote.totalCents) : "";
    plan.days.textContent = quote.ok ? daysWords(quote.days) : quote.error.message;
    $("bar-price").textContent = plan.price.textContent;
    $("bar-plan").textContent = plan.days.textContent;
  }

  /* ---------- one change, one repaint ---------- */

  function change(next) {
    if ("color" in next) { choice.colorPicked = true; choice.step = null; }
    Object.assign(choice, next);
    if ("color" in next) {
      $("showing").textContent = "Showing " + colorNow().name.toLowerCase() + ".";
      $("closest").textContent = "";
    }
    paintPanel();
    paintRows();
    paintPlan();
  }

  function openLine(id) {
    const before = document.querySelector('[data-line="' + id + '"]');
    const top = before.getBoundingClientRect().top;
    const old = document.querySelector(".line.is-open");
    if (old) {
      old.classList.remove("is-open");
      old.querySelector(".row").setAttribute("aria-expanded", "false");
      plan.node.remove();
      plan = null;
    }
    const line = site.lines.find(function (one) { return one.id === id; });
    const closing = choice.line === id;
    change({ line: closing ? null : id, step: null, protect: closing ? null : line.protect, extras: [] });
    $("spot").classList.toggle("has-plan", !closing);
    if (!closing) {
      plan = buildPlan();
      before.classList.add("is-open");
      before.append(plan.node);
      before.querySelector(".row").setAttribute("aria-expanded", "true");
      paintPlan();
    }
    // Closing a plan further up would pull the page away from under the finger.
    const moved = before.getBoundingClientRect().top - top;
    if (Math.abs(moved) > 1) window.scrollBy({ top: moved, behavior: "instant" });
    watchHold();
  }

  /* The bar at the bottom of a phone: only while a priced plan is open and its own button is out of view. */
  let holdInView = false;
  const holdWatch = new IntersectionObserver(function (entries) {
    holdInView = entries[entries.length - 1].isIntersecting;
    paintBar();
  }, { rootMargin: "0px 0px -20px 0px" });
  function watchHold() {
    holdWatch.disconnect();
    holdInView = false;
    if (plan && plan.hold) holdWatch.observe(plan.hold);
    paintBar();
  }
  /* Large text, or a phone on its side: a pinned bar would take the page away. */
  function cramped() { return window.innerHeight < 30 * parseFloat(getComputedStyle(document.documentElement).fontSize); }
  function paintBar() {
    const priced = !!(plan && plan.hold) && !cramped();
    $("bar").hidden = !priced || holdInView || roomy.matches;
    document.body.classList.toggle("has-bar", priced && !roomy.matches);
  }
  roomy.addEventListener("change", paintBar);

  /* ---------- the parts of the page that depend on today ---------- */

  function paintToday() {
    const now = core.time.parts(core.time.now());
    document.querySelectorAll("#hours tr").forEach(function (row) { row.classList.toggle("today", Number(row.dataset.dow) === now.dow); });
    const open = sheet.preview === "closed" ? { open: false, label: "Closed. Opens Monday at 8:30 AM" } : core.open();
    $("open-now").textContent = open.label || "Hours";
    $("lot").classList.toggle("is-open", !!open.open);                     // door 9 is up and the lights are on
  }

  /* An example with real dates: the first free start for this plan that is far enough off for the hold to come later. */
  async function paintMoney() {
    const from = core.time.parts(core.time.now() + 7 * 864e5).date;
    const lines = [{ id: "two-step", qty: 1, variants: { size: "car" }, options: ["coat-3"] }];
    const free = await core.days({ lines: lines, from: from, count: 21 });
    const day = free.ok && free.days.find(function (one) { return one.open; });
    if (!day) return;
    const found = await core.slots({ lines: lines, date: day.date });
    if (!found.ok || !found.slots.length) return;
    const slot = found.slots[0];
    const dates = { today: core.time.now(), hold: slot.start - core.shop.policy.holdLeadHours * 36e5, drop: slot.start, pick: slot.end };
    Object.keys(dates).forEach(function (key) {
      const mark = document.querySelector('[data-when="' + key + '"]');
      const word = { today: "Today", hold: "", drop: ", drop-off", pick: ", pick-up" }[key];
      mark.textContent = key === "today" ? word : core.time.label(dates[key], "day") + word;
    });
    $("money-for").textContent = "for a two-step and a coating, if you drop off on " + core.time.label(slot.start, "day");
  }

  function paintOffline() {
    const off = navigator.onLine === false || sheet.preview === "offline";
    $("offline").textContent = off ? "You’re offline. The prices and stages still work. Holding days needs a connection." : "";
    $("offline").hidden = !off;
  }

  /* ---------- start ---------- */

  const sheet = window.BookingSheet(core, {
    make: make,
    cramped: cramped,
    choice: choice,
    plan: function () { return { lines: bookingLines(), quote: quoteNow(), words: planWords(), color: colorNow().name }; },
    colors: site.colors.map(function (one) { return one.name; }),
    /* Back from the bank's own page: the plan that was open, with everything that was picked in it. */
    restore: function (was) {
      if (was.line && choice.line !== was.line) openLine(was.line);
      change(was.colorPicked ? { color: was.color } : {});
      change({ step: was.step, size: was.size, protect: was.protect, extras: was.extras });
      if (plan) { plan.node.remove(); plan = buildPlan(); document.querySelector(".line.is-open").append(plan.node); paintPlan(); watchHold(); }
    }
  });

  document.querySelectorAll(".prices td[data-price]").forEach(function (cell) {
    cell.dataset.size = { car: "Car", suv: "SUV or truck", large: "Large" }[cell.dataset.price.split(" ")[1]];
  });
  document.querySelectorAll("[data-line]").forEach(function (item) {
    toButton(item.querySelector(".row"), function () { openLine(item.dataset.line); }).setAttribute("aria-expanded", "false");
  });
  document.querySelectorAll("[data-book]").forEach(function (link) {
    const flow = link.dataset.book;
    toButton(link, function (button) { sheet.open(flow, button); });
  });
  $("paint").addEventListener("change", function (event) { change({ color: event.target.value }); });

  // The browser may bring a color back after a reload. The page follows it.
  const kept = document.querySelector("#paint input:checked");
  if (kept && kept.value !== choice.color) change({ color: kept.value });

  const edge = make("div", "edge");
  $("spot").prepend(edge);
  new IntersectionObserver(function (entries) {
    const last = entries[entries.length - 1];
    const stuck = !last.isIntersecting && last.boundingClientRect.top < 0;
    if (stuck === isStuck) return;
    isStuck = stuck;
    if ($("spot").classList.contains("has-plan")) panel.rest(restAt());
  }).observe(edge);

  paintPanel();
  paintPrices();
  paintToday();
  paintOffline();
  window.addEventListener("online", paintOffline);
  window.addEventListener("offline", paintOffline);
  core.on("catalog", function () { paintPrices(); paintPlan(); });
  $("bar-hold").addEventListener("click", function () { sheet.open("days", $("bar-price")); });
  core.ready().then(function () { paintPrices(); paintToday(); return paintMoney(); }).catch(function () { /* the page stands without it */ });
  core.pay.resume().then(function (result) { if (result) sheet.back(result); });
})();
