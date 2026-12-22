/* The owner console: the line of a car wash, or of any shop with lanes. What the public sees, the lanes with their
   cars, a car that is added at the window, and the page for codes. Loaded by console.js for a shop whose shop.js has
   queue.lanes.

   Screens   line, codes, line-add (at.hand { lane, free: true, label }).
   scan.js   the camera and what a code says. It is loaded together with this file, because it also hears the hand
             scanner, and that has to work on every screen. */
(function (root) {
  "use strict";

  const MINUTE = 60000;
  const COLOURS = /^(white|black|silver|gr[ae]y|red|blue|green|gold|brown|beige|tan|orange|yellow|purple|maroon|navy|teal|bronze)\s+(?=\S)/i;

  function list(value) { return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]; }
  function given(value) { return value !== undefined && value !== null; }

  if (!root.CoreConsole.readCode) {
    const tag = root.document.createElement("script");
    tag.src = new URL("scan.js", root.document.currentScript ? root.document.currentScript.src : new URL("../core/console/line.js", root.document.baseURI)).href;
    root.document.head.appendChild(tag);
  }

  // ---------------------------------------------------------- words

  /* The number a wash has on the menu board: its place in shop.items. Null for something that isn't on the menu. */
  function numberOf(at, itemId) {
    const place = list(at.shop.items).filter(function (item) { return !item.hidden; }).findIndex(function (item) { return item.id === itemId; });
    return place < 0 ? null : place + 1;
  }

  /* "the RAV4" for a white RAV4. A person's first name, which is what a scanned code brings, stays as it is. */
  function carOf(entry) {
    const label = String(entry.label || "").trim();
    return COLOURS.test(label) ? "the " + label.replace(COLOURS, "") : label || "the car";
  }

  function upper(text) { return text.charAt(0).toUpperCase() + text.slice(1); }

  /* Two lanes may have the same name on the sign. Here they have to be told apart. */
  function laneName(at, id) {
    const lanes = list(at.shop.queue && at.shop.queue.lanes);
    const lane = lanes.find(function (one) { return one.id === id; });
    if (!lane) return "";
    const same = lanes.filter(function (one) { return one.name === lane.name; });
    return same.length > 1 ? lane.name + " " + (same.indexOf(lane) + 1) : lane.name;
  }

  /* The lane of those who have paid already: the first one, unless one says so itself. */
  function paidLane(at) {
    const lanes = list(at.shop.queue && at.shop.queue.lanes);
    return (lanes.find(function (lane) { return /paid|ahead|express/i.test(lane.id + " " + lane.name); }) || lanes[0] || { id: null }).id;
  }

  function clock(at, ms) { return at.label(ms, "time").replace(/\s?[AP]M$/i, ""); }

  /* The camera can read here, as far as anybody knows before it is opened. */
  function canScan() {
    const scan = root.CoreConsole.scan || {};
    return !scan.blocked && !!(root.navigator.mediaDevices && root.navigator.mediaDevices.getUserMedia);
  }

  function scanSlab() { return canScan() ? { say: "Scan a code", go: ["scan"] } : { say: "Type a code", go: ["code"] }; }

  // ---------------------------------------------------------- slower, stopped, back to normal

  function untilMidnight(at) { return Math.max(1, Math.min(1440, Math.ceil((at.core.time.toMs(at.core.time.addDays(at.today(), 1), 0) - at.now()) / MINUTE))); }

  function normal(at) { return at.ask("queue.pause", { on: false, addMinutes: 0 }); }

  function pauseSheet(at, data) {
    const change = function (args) { return function () {
      const why = String((at.keep.typed || {})["why-slow"] || "").trim();
      delete (at.keep.typed || {})["why-slow"];
      return at.ask("queue.pause", Object.assign({}, args, why && args.on ? { reason: why } : {}));
    }; };
    at.sheet({
      head: "Slow down or stop", close: "Go back",
      body: at.ui.box({ name: "why-slow", label: "Why?", help: "Customers read this word for word while the line is stopped. You can leave it empty.", max: 200 }),
      rows: [
        { key: "slow", say: "15 minutes longer", do: change({ on: false, addMinutes: 15 }) },
        { key: "stop", say: "Stop for 15 minutes", do: change({ on: true, minutes: 15 }) },
        { key: "rain", say: "Rain, stopped for today", do: change({ on: true, minutes: untilMidnight(at), reason: "Stopped for today because of the rain." }) },
        { key: "close", say: "Close early", do: change({ on: true, minutes: untilMidnight(at), reason: "Closed early today." }) },
        data.paused || data.addMinutes ? { key: "normal", say: "Back to normal", do: function () { return normal(at); } } : null
      ]
    });
  }

  function calmLine(at, data) {
    if (!data.paused && !data.addMinutes) return null;
    const isToday = data.until && at.core.time.parts(data.until).date === at.today();
    const words = data.paused ? "The line is stopped" + (!data.until ? "." : isToday ? " until " + clock(at, data.until) + "." : " for today.") : "Every wait is " + data.addMinutes + " minutes longer.";
    return at.ui.el("div.k-first.k-slowed", at.ui.el("p", words), data.reason ? at.ui.el("p.k-slowed__why", "Customers read: " + data.reason) : null,
      at.ui.word({ key: "normal", say: data.paused ? "Start again now" : "Back to normal", do: function () { return normal(at); } }));
  }

  // ---------------------------------------------------------- one car

  const NEXT = { in_line: "working", working: "ready" };
  const BACK = { working: "in_line", ready: "working" };

  function step(at, entry, status) {
    return async function () {
      const got = await at.ask("queue.step", { id: entry.id, status: status });
      if (got.ok) at.said(upper(carOf(entry)) + { in_line: " is back in the line.", working: entry.status === "ready" ? " is back in the wash." : " is in the wash.", ready: " is ready." }[status], { word: "Undo", do: function () { return at.ask("queue.step", { id: entry.id, status: entry.status }); } });
      return got;
    };
  }

  function carSlab(at, entry) {
    const car = carOf(entry);
    const number = numberOf(at, entry.itemId);
    const remove = function (words) { return async function () { const got = await at.ask("queue.remove", { id: entry.id }); if (got.ok) { at.keep.car = null; at.said(upper(car) + words); } return got; }; };
    const main = entry.status === "in_line" ? { say: "Start " + car + (number ? ", number " + number : ""), doing: "Starting", do: step(at, entry, NEXT.in_line) }
      : entry.status === "working" ? { say: upper(car) + " is ready", doing: "Marking it", do: step(at, entry, NEXT.working) }
        : { say: "Picked up", doing: "Taking it out of the line", do: remove(" is picked up.") };
    const again = function (reason, words) { return { key: reason, say: words, open: function () { rainCheck(at, entry, reason, words); } }; };
    return Object.assign(main, { otherHead: entry.label || "This car", other: [
      BACK[entry.status] ? { key: "back", say: entry.status === "ready" ? "Put it back in the wash" : "Put it back in the line", do: step(at, entry, BACK[entry.status]) } : null,
      entry.voucherId ? again("rain", "It rained. Give this wash back") : null,
      entry.voucherId ? again("again", "Do it over. One more on their code") : null,
      { key: "scan", say: canScan() ? "Scan a code" : "Type a code", go: [canScan() ? "scan" : "code"] },
      { key: "add", say: "Add a car", go: ["line-add"] },
      entry.status !== "ready" ? { key: "out", say: "Take it out of the line", note: "They drove off. A code that was used stays used.", do: remove(" is out of the line.") } : null
    ] });
  }

  async function rainCheck(at, entry, reason, words) {
    at.keep.rain = at.keep.rain || {};
    // The same request for a second try, so that one wash is given back and never two.
    const idem = at.keep.rain[entry.id + reason] = at.keep.rain[entry.id + reason] || at.core.idem();
    const got = await at.ask("voucher.raincheck", { voucherId: entry.voucherId, reason: reason, idem: idem });
    at.said(got.ok ? "One more wash is on their code." : got.error.message, { alert: !got.ok });
    return words;
  }

  function carBlock(at, entry) {
    const number = numberOf(at, entry.itemId);
    const isChosen = at.keep.car === entry.id;
    const said = { in_line: "in line", working: "in the wash", ready: "ready" }[entry.status];
    return at.ui.act(at.ui.el("button.k-car", { type: "button", class: [entry.status === "working" ? "is-in" : entry.status === "ready" ? "is-ready" : null, isChosen ? "is-picked" : null].filter(Boolean).join(" ") || null, "aria-pressed": String(isChosen), "data-key": "car-" + entry.id, "aria-label": [entry.label || "A car", number ? "number " + number : null, said].filter(Boolean).join(", ") },
      at.ui.el("span.k-car__number", number || "\u00a0"), at.ui.el("span.k-car__label", entry.status === "ready" ? "Ready" : entry.label || "A car")), { open: function () { at.keep.car = isChosen ? null : entry.id; at.redraw(); } });
  }

  /* What there is to know about the chosen car, right under its lane. */
  function carWords(at, entry) {
    const el = at.ui.el;
    const since = entry.status === "ready" ? "Ready since " + clock(at, entry.readyAt || entry.at) : entry.status === "working" ? "In the wash since " + clock(at, entry.startedAt || entry.at) : "In line since " + clock(at, entry.at);
    return el("div.k-carwords", { role: "status" }, el("p.is-strong", [entry.label, entry.itemName].filter(Boolean).join(", ")), el("p", since + "." + (entry.voucherId ? " Paid with a code." : "")), entry.note ? el("p.is-strong", entry.note) : null);
  }

  // ---------------------------------------------------------- the line

  async function loadLine(at) { return at.ask("queue", {}); }

  function drawLine(at, data) {
    const ui = at.ui;
    const el = ui.el;
    const cars = list(data.lanes).reduce(function (sum, lane) { return sum + lane.cars; }, 0);
    const wait = list(data.lanes).reduce(function (most, lane) { return Math.max(most, lane.waitMinutes); }, 0);
    const inWash = data.entries.filter(function (entry) { return entry.status !== "in_line"; }).sort(function (a, b) { return (a.status === "ready" ? 0 : 1) - (b.status === "ready" ? 0 : 1) || (a.startedAt || 0) - (b.startedAt || 0); });
    const chosen = data.entries.find(function (entry) { return entry.id === at.keep.car; }) || null;
    const lane = function (key, name, right, entries, empty) {
      return el("section.k-qlane", { "data-row": "lane-" + key, class: key === "wash" ? "is-wash" : null }, el("div.k-qlane__head", el("h2", name), el("span.k-soft", right)),
        entries.length ? el("div.k-cars", entries.map(function (entry) { return carBlock(at, entry); })) : ui.p(empty, "k-none"), chosen && entries.includes(chosen) ? carWords(at, chosen) : null);
    };
    return {
      title: "Line", class: "k-page--line",
      body: [
        el("div.k-public", el("h1", { tabindex: "-1" }, data.paused ? "The line is stopped" : cars ? at.plural(cars, "car") + ", " + wait + " min" : "No cars, no wait"), el("p", "The site is showing this right now.")),
        calmLine(at, data),
        el("div.k-wordrow.k-orderwords", ui.word({ key: "slow", say: "Slow down or stop", open: function () { pauseSheet(at, data); } }), ui.word({ key: "add", say: "Add a car", go: ["line-add"] })),
        ui.slabSpot(),
        el("div.k-qlanes", lane("wash", "In the wash", at.plural(inWash.length, "car"), inWash, "Nobody is in the wash."),
          list(data.lanes).map(function (one) {
            const entries = data.entries.filter(function (entry) { return entry.lane === one.id && entry.status === "in_line"; });
            return lane(one.id, laneName(at, one.id) || one.name, at.plural(entries.length, "car") + ", " + one.waitMinutes + " min", entries, "Nobody is waiting here.");
          }))
      ],
      slab: chosen ? carSlab(at, chosen) : Object.assign(scanSlab(), at.wide ? { also: [{ say: "Add a car", go: ["line-add"] }] } : { beside: { say: "Add a car", go: ["line-add"] } })
    };
  }

  // ---------------------------------------------------------- a car without a code

  /* What can be sold at the window: every item that is not marked sell: false. */
  function washes(at) { return list(at.shop.items).filter(function (item) { return !item.hidden && item.sell !== false; }); }

  function typedOf(at) { return at.keep.typed = at.keep.typed || {}; }

  function washLine(at) {
    const typed = typedOf(at);
    const item = washes(at).find(function (one) { return one.id === typed.wash; });
    if (!item) return null;
    const variants = {};
    for (const id of list(item.variants)) { if (!typed["size-" + id]) return null; variants[id] = typed["size-" + id]; }
    return { id: item.id, qty: 1, options: list(item.options).filter(function (id) { return typed["add-" + id] === true; }), variants: variants };
  }

  async function loadAdd(at) {
    const typed = typedOf(at);
    if (at.hand && !at.keep.started) { at.keep.started = true; Object.assign(typed, at.hand.label ? { label: at.hand.label } : {}, at.hand.free ? { pays: "free" } : {}, at.hand.lane ? { lane: at.hand.lane } : {}); }
    const line = washLine(at);
    const quote = line && typed.pays !== "free" ? await at.core.quote({ kind: "order", lines: [line] }) : null;
    return { ok: true, quote: quote };
  }

  function drawAdd(at, data) {
    const ui = at.ui;
    const typed = typedOf(at);
    const items = washes(at);
    const item = items.find(function (one) { return one.id === typed.wash; });
    const again = function () { at.again(true); };
    const lanes = list(at.shop.queue && at.shop.queue.lanes);
    const pay = lanes.find(function (lane) { return lane.id !== paidLane(at); }) || lanes[0];
    const isFree = typed.pays === "free";
    if (!typed.lane) typed.lane = isFree ? paidLane(at) : pay.id;
    if (!typed.pays) typed.pays = "now";
    const variantOf = function (id) { return at.shop.variants.find(function (one) { return one.id === id; }); };
    const plus = function (cents) { return cents ? " +" + at.money(cents) : ""; };
    const boxes = [
      ui.box({ name: "label", label: "Which car?", help: "Like White RAV4. It is what you call it in the line.", need: "Say which car it is.", max: 60, attrs: { autocapitalize: "words" } }),
      ui.box({ name: "wash", label: "What are they getting?", type: "choice", need: "Choose one.", choices: items.map(function (one) { return { id: one.id, name: numberOf(at, one.id) + ". " + one.name + ", " + at.money(one.priceCents) }; }), on: again })
    ].concat(list(item && item.variants).map(function (id) {
      return ui.box({ name: "size-" + id, label: variantOf(id).name, type: "choice", need: "Choose one.", choices: variantOf(id).choices.map(function (one) { const own = ((item.variantAdds || {})[one.id] || {}).addCents; return { id: one.id, name: one.name + plus(given(own) ? own : one.addCents) }; }), on: again });
    }), isFree ? [] : list(item && item.options).map(function (id) { const option = at.shop.options.find(function (one) { return one.id === id; }); return option ? ui.box({ name: "add-" + id, label: option.name + plus(option.priceCents), type: "check", on: again }) : null; }).filter(Boolean),
    lanes.length > 1 ? ui.box({ name: "lane", label: "Which lane?", type: "choice", choices: lanes.map(function (lane) { return { id: lane.id, name: laneName(at, lane.id) }; }), on: function () { at.redraw(); } }) : [],
    ui.box({ name: "pays", label: "How are they paying?", type: "choice", choices: [{ id: "now", name: "Here, with a card or cash" }, { id: "free", name: "Nothing to pay" }], on: again }),
    isFree ? ui.box({ name: "why", label: "Why?", help: "It stands on the car in the line.", need: "Say why, like a missed spot on the hood.", max: 200 }) : []);
    const form = ui.form([].concat.apply([], boxes));
    const holder = ui.el("div.k-addcar", form);
    holder.form_ = form;
    const quote = data.quote && data.quote.ok ? data.quote : null;
    return {
      title: "Add a car",
      body: [ui.el("h1", { tabindex: "-1" }, "Add a car"), holder, data.quote && !data.quote.ok ? ui.el("p.k-box__error", { role: "alert" }, data.quote.error.message) : null, ui.slabSpot()],
      slab: isFree ? { say: "Put it in " + laneName(at, typed.lane), doing: "Putting it in the line", do: function () { return putIn(at); } }
        : { say: quote ? "Take " + at.exact(quote.totalCents) + " for it" : "Take the payment", open: function () { takeSlip(at); } }
    };
  }

  /* The boxes on the page now, all filled in, or null after showing what is missing. */
  function readAdd() {
    const node = root.document.querySelector(".k-addcar");
    const values = node ? node.form_.read() : null;
    const wrong = node && !values ? node.querySelector(".is-wrong") : null;
    if (wrong) wrong.scrollIntoView({ block: "center" });      // its sentence stands under it, maybe behind the slab
    return values;
  }

  async function putIn(at) {
    const values = readAdd();
    if (!values) return null;
    at.keep.idem = at.keep.idem || at.core.idem();
    const got = await at.ask("queue.add", { lane: values.lane || paidLane(at), itemId: values.wash, label: values.label, note: "Nothing to pay. " + values.why, idem: at.keep.idem });
    if (!got.ok) { if (got.error.code !== "server") at.keep.idem = null; return got; }
    done(at, values.label);
    return null;
  }

  function done(at, label) {
    Object.assign(at.keep, { typed: {}, idem: null, started: true });
    at.said(label + " is in the line.");
    at.go("line", null, { replace: true });
  }

  function cashPart(at, cents, state, slip, ui) {
    const notes = [1000, 2000, 5000, 10000].map(function (note) { return Math.ceil(cents / note) * note; }).concat([Math.ceil(cents / 500) * 500]);
    const picks = [cents].concat(Array.from(new Set(notes)).filter(function (value) { return value > cents; }).sort(function (a, b) { return a - b; }).slice(0, 4));
    const got = given(state.given) ? state.given : cents;
    return ui.el("div.k-cash", ui.el("p.k-soft", { id: "k-cash" }, "Cash given"),
      ui.el("div.k-wordrow", { role: "group", "aria-labelledby": "k-cash" }, picks.map(function (value) { return ui.button({ say: value % 100 ? at.exact(value) : at.money(value), on: got === value, key: "cash-" + value, open: function () { state.given = value; again(slip, "cash-" + value); } }); })),
      ui.el(got > cents ? "p.k-change" : "p.k-soft", { role: "status" }, got > cents ? "Give back " + at.exact(got - cents) : "No change to give back."));
  }

  function again(slip, key) {
    slip.redraw();
    const node = root.document.querySelector(".k-slip [data-key='" + key + "']");
    if (node) node.focus();
  }

  /* The money first, then the car goes into the line. What was paid is an order that is over at once: the car in the
     line is the work, and the kitchen's queue has nothing to do with it. */
  async function takeSlip(at) {
    const values = readAdd();
    const line = washLine(at);
    if (!values || !line) return;
    const idem = at.core.idem();
    let isIn = false;
    const answer = await at.slip(async function (what) {
      const quote = await at.core.quote({ kind: "order", lines: [line] });
      if (!quote.ok) return quote;
      const cents = given(what.cents) ? what.cents : quote.totalCents;
      const wash = quote.lines && quote.lines[0];
      return {
        head: "Payment for " + values.label, cents: cents, op: "order.new",
        args: function (state) { return { lines: [line], pickup: "asap", client: { name: values.label }, pay: state.how, expectCents: cents }; },
        draw: function (state, slip, ui) {
          state.how = state.how || "reader";
          return [ui.el("div.k-btns.k-ways", { role: "group", "aria-label": "How are they paying?" }, [["reader", "Card reader"], ["cash", "Cash"]].map(function (way) { return ui.button({ say: way[1], on: state.how === way[0], key: "way-" + way[0], open: function () { state.how = way[0]; again(slip, "way-" + way[0]); } }); })),
            state.how === "cash" ? cashPart(at, cents, state, slip, ui) : ui.p("Take " + at.exact(cents) + " on your reader first. This screen can’t see the reader, so only tap when it says approved.")];
        },
        rows: [["For", wash ? [wash.name, wash.text || list(wash.variants).concat(list(wash.options)).map(function (one) { return one.name; }).join(", ")].filter(Boolean).join(", ") : values.wash], ["Then", "It goes into " + laneName(at, values.lane || paidLane(at)) + "."]],
        sum: quote.taxCents || quote.discountCents ? [["The wash", quote.subtotalCents], quote.discountCents ? [quote.discountLabel || "Discount", -quote.discountCents] : null, quote.taxCents ? ["Tax", quote.taxCents] : null, ["Total", cents]].filter(Boolean) : null,
        button: function (state) { return state.how === "cash" ? "I have " + at.exact(cents) + " in cash" : "The reader took " + at.exact(cents); }, doing: "Writing it down",
        done: async function (got, state) {
          const how = state.how === "cash" ? "in cash" : "on the reader";
          const entry = await at.ask("queue.add", { lane: values.lane || paidLane(at), itemId: values.wash, label: values.label, note: "Paid " + at.exact(cents) + " " + how + ".", idem: idem });
          isIn = entry.ok;
          for (const status of ["making", "ready", "picked_up"]) { const moved = await at.ask("order.status", { id: got.order.id, status: status }); if (!moved.ok) break; }
          return isIn ? { say: "Paid. " + at.exact(cents) + " " + how + ".", more: values.label + " is in " + laneName(at, values.lane || paidLane(at)) + "." }
            : { say: "Paid, but the car isn’t in the line.", more: [entry.error.message, "Add it once more with Nothing to pay."], alert: true };
        }
      };
    });
    if (!answer) return;
    if (isIn) done(at, values.label);
    else { typedOf(at).pays = "free"; typedOf(at).why = "Paid at the window."; at.again(true); }
  }

  // ---------------------------------------------------------- codes

  function drawCodes(at, data) {
    const ui = at.ui;
    const box = ui.box({ name: "code", label: "Type a code", type: "code", big: true, need: "Type the 16 letters and numbers.", max: 80 });
    const used = data.entries.filter(function (entry) { return entry.voucherId; });
    return {
      title: "Codes",
      body: [
        ui.el("h1", { tabindex: "-1" }, "Codes"), ui.slabSpot(),
        ui.el("form.k-form", { novalidate: true, onsubmit: function (event) { event.preventDefault(); const code = box.read(); if (code === undefined) return; delete at.keep.typed.code; at.go("code", null, { hand: { code: code } }); } }, box, ui.el("button.k-btn.k-btn--main", { type: "submit" }, ui.el("span", "Look it up"))),
        ui.soft("A hand scanner works too, on every screen."),
        at.me.role === "station" ? null : ui.rows([{ key: "find", name: "Find them by plate or name", note: "For a phone that is dead.", tall: true, go: ["clients"] }]),
        ui.head("In the line with a code"),
        ui.rows(used.length ? used.map(function (entry) { return { key: entry.id, name: entry.label, note: [entry.itemName, entry.status === "in_line" ? laneName(at, entry.lane) : entry.status === "ready" ? "Ready" : "In the wash"], right: clock(at, entry.at), go: ["code", entry.voucherId] }; }) : [{ key: "none", name: "Nobody right now.", soft: true }])
      ],
      slab: canScan() ? { say: "Scan a code", go: ["scan"] } : null
    };
  }

  root.CoreConsole.add({ screens: {
    line: { place: "wide", title: "Line", getting: "the line", every: 10000, clock: true, load: loadLine, draw: drawLine },
    codes: { place: "wide", title: "Codes", getting: "the codes", load: loadLine, draw: drawCodes },
    "line-add": { place: "wide", under: "line", title: "Add a car", getting: "the prices", load: loadAdd, draw: drawAdd }
  } });
})(typeof globalThis !== "undefined" ? globalThis : this);
