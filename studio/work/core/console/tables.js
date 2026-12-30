/* The owner console for a dining room: who sits, who comes, and the room itself. The drawing is made from the facts
   in shop.js and from nothing else. Without them the tables stand in a row by number. */

(function (root) {
  "use strict";

  const MINUTE = 60 * 1000;
  const SOON = 60 * MINUTE;
  const Console = root.CoreConsole;

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  /* "Tuesday, January 5" */
  function longDay(date) {
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
  }

  function tablesOf(at) {
    return list(at.shop.resources).filter(function (one) { return one.kind === "table"; });
  }

  function hasRoom(at) {
    const room = at.shop.room;
    return !!room && room.w > 0 && room.h > 0 && tablesOf(at).some(function (one) { return one.plan; });
  }

  function shortName(table) {
    return String(table.name).replace(/^table\s+/i, "");
  }

  function serviceFor(at, table) {
    return list(at.shop.services).find(function (one) { return one.mode === "table" && !one.hidden && (!list(one.resources).length || one.resources.includes(table.id)) && (!list(table.services).length || table.services.includes(one.id)); }) || null;
  }

  function partyWords(at, row) {
    return (row.name || "Walk-in") + (row.partySize ? ", " + row.partySize : "");
  }

  function sitting(at, row) {
    return Math.max(0, Math.round((at.now() - (row.arrivedAt || row.start)) / MINUTE)) + " min";
  }

  /* Who is at a table now, and who comes next. */
  function stateOf(at, day, table) {
    const rows = list(day.bookings).filter(function (row) { return row.mode === "table" && row.resourceId === table.id; });
    return { here: rows.find(function (row) { return row.status === "arrived"; }) || null, next: rows.find(function (row) { return row.status === "confirmed"; }) || null };
  }

  function floor5(ms) {
    return Math.floor(ms / (5 * MINUTE)) * 5 * MINUTE;
  }

  // ---------------------------------------------------------------------
  // 1. Seating, clearing, walking in
  // ---------------------------------------------------------------------

  async function seat(at, row) {
    const got = await at.ask("booking.status", { id: row.id, status: "arrived" });
    if (!got.ok) return got;
    const policy = at.shop.policy || {};
    let hold = "";
    if (row.heldCents && policy.releaseOn === "arrived") {
      const after = await at.ask("today", {});
      const now = after.ok ? after.bookings.find(function (one) { return one.id === row.id; }) : null;
      hold = now && !now.heldCents ? " The " + at.exact(row.heldCents) + " hold was let go at " + at.label(at.now(), "time") + "." : "";
    }
    at.keep.chosen = null;
    at.said(partyWords(at, row) + ", at " + lower(row.resourceName) + "." + hold, { word: "Undo", ms: hold ? 12000 : null, do: function () { return at.ask("booking.status", { id: row.id, status: "confirmed" }); } });
    return got;
  }

  function lower(name) {
    return String(name || "the table").replace(/^Table/, "table");
  }

  /* To another table: the visit moves there and the party sits down. A party that already sits gets up first, as far
     as the book knows, because only a visit that has not begun can move. */
  async function seatAt(at, row, table) {
    if (table.id === row.resourceId) return row.status === "arrived" ? null : seat(at, row);
    const wasHere = row.status === "arrived";
    if (wasHere) {
      const up = await at.ask("booking.status", { id: row.id, status: "confirmed" });
      if (!up.ok) return up;
    }
    let got = await at.ask("booking.move", { id: row.id, slot: { start: row.start, resourceId: table.id } });
    // Their hour has begun: at the other table it begins now.
    if (!got.ok && row.start < at.now()) got = await at.ask("booking.move", { id: row.id, slot: { start: floor5(at.now()), resourceId: table.id } });
    if (!got.ok) {
      if (wasHere) await at.ask("booking.status", { id: row.id, status: "arrived" });
      return got.error.code === "slot_taken" || got.error.code === "conflict" ? { ok: false, error: { code: "slot_taken", message: table.name + " is not free long enough for them." } } : got;
    }
    return seat(at, Object.assign({}, row, { resourceId: table.id, resourceName: table.name }));
  }

  async function clearTable(at, row) {
    const got = await at.ask("booking.status", { id: row.id, status: "done" });
    if (got.ok) {
      at.keep.chosen = null;
      at.said(row.resourceName + " is clear.", { word: "Undo", do: async function () { const back = await at.ask("booking.status", { id: row.id, status: "confirmed" }); return back.ok ? at.ask("booking.status", { id: row.id, status: "arrived" }) : back; } });
    }
    return got;
  }

  async function walkIn(at, table, count) {
    const service = serviceFor(at, table);
    if (!service) return { ok: false, error: { code: "invalid", message: table.name + " is not booked here." } };
    const start = floor5(at.now());
    // Something has to be asked first: that needs boxes, so it goes on where a booking is made.
    if (list(service.questions).some(function (one) { return one.required; })) { at.go("book", null, { hand: { walkIn: true, start: start, resourceId: table.id, partySize: count, lines: [{ id: service.id, qty: 1 }] } }); return null; }
    const args = { lines: [{ id: service.id, qty: 1 }], slot: { start: start, resourceId: table.id }, partySize: count, client: { name: "Walk-in" }, pay: "none", source: "walk_in" };
    const text = JSON.stringify(args);
    if (!at.keep.idem || at.keep.idem.text !== text) at.keep.idem = { text: text, id: at.core.idem() };
    const got = await at.ask("booking.new", Object.assign({ idem: at.keep.idem.id }, args));
    if (!got.ok) return got;
    at.keep.idem = null;
    return seat(at, { id: got.booking.id, name: null, partySize: count, resourceId: table.id, resourceName: table.name, start: start, status: "confirmed" });
  }

  // ---------------------------------------------------------------------
  // 2. The list
  // ---------------------------------------------------------------------

  function chosenRow(at, day) {
    const chosen = at.keep.chosen;
    return chosen && chosen.party ? list(day.bookings).find(function (row) { return row.id === chosen.party && ["confirmed", "arrived"].includes(row.status); }) || null : null;
  }

  function chosenTable(at) {
    const chosen = at.keep.chosen;
    return chosen && chosen.table ? tablesOf(at).find(function (one) { return one.id === chosen.table; }) || null : null;
  }

  /* picks: a tap chooses the party for the room beside the list. Otherwise it opens the visit. */
  function partyRows(at, day, picks) {
    const ui = at.ui;
    const rows = list(day.bookings).filter(function (row) { return row.mode === "table"; });
    const here = rows.filter(function (row) { return row.status === "arrived"; });
    const open = rows.filter(function (row) { return row.status === "confirmed" || row.status === "pending"; });
    const over = rows.filter(function (row) { return row.status === "done" || row.status === "no_show"; });
    const others = list(day.bookings).filter(function (row) { return row.mode !== "table"; });
    const chosen = chosenRow(at, day);
    const line = function (row) {
      const isHere = row.status === "arrived";
      const isLate = row.status === "confirmed" && row.start < at.now() - 5 * MINUTE;
      const spec = {
        key: "party-" + row.id, left: isHere ? sitting(at, row) : at.label(row.start, "time"), name: partyWords(at, row),
        note: [row.resourceName + (isHere ? ". Since " + at.label(row.arrivedAt || row.start, "time") : "") + (isLate ? ". Not here yet" : ""), row.status === "no_show" ? "Didn’t show up" : row.status === "pending" ? "Booking right now" : row.note || null].filter(Boolean),
        right: row.dueCents ? at.money(row.dueCents) : null, soft: ["done", "no_show"].includes(row.status), chosen: chosen ? chosen.id === row.id : at.wide && at.openId === row.id
      };
      if (picks && ["confirmed", "arrived"].includes(row.status)) {
        spec.open = function () { at.keep.chosen = chosen && chosen.id === row.id ? null : { party: row.id }; at.redraw(); };
        if (spec.chosen) spec.word = { say: "Open", key: "party-open-" + row.id, label: "Open " + partyWords(at, row), go: ["visit", row.id] };
      } else spec.go = ["visit", row.id];
      return spec;
    };
    const out = [];
    if (here.length) out.push(ui.head("Seated", { plain: true }), ui.rows(here.map(line)));
    if (open.length) out.push(ui.head("Coming", { plain: !here.length }), ui.rows(open.map(line)));
    else if (!here.length || !over.length) out.push(ui.p(rows.length ? "Nobody else is booked today." : "Nobody booked today."));
    if (others.length) out.push(ui.head("Also today"), ui.rows(others.map(function (row) { return { key: "also-" + row.id, left: at.core.time.parts(row.start).minutes ? at.label(row.start, "time") : "All day", name: row.name || "Walk-in", note: list(row.lines).map(function (one) { return (one.qty > 1 ? one.qty + " " : "") + one.name; }).join(", "), right: row.dueCents ? at.money(row.dueCents) : null, soft: row.status === "done", go: ["visit", row.id] }; })));
    if (over.length) out.push(ui.rows([ui.fold({ key: "over", name: "Earlier today", note: at.plural(over.length, "party", "parties"), body: function () { return ui.rows(over.map(line)); } })]));
    return out;
  }

  // ---------------------------------------------------------------------
  // 3. The room
  // ---------------------------------------------------------------------

  function percent(part, whole) {
    return Math.round(part / whole * 100000) / 1000 + "%";
  }

  function stand(node, styles) {
    Object.keys(styles).forEach(function (name) { node.style.setProperty(name, styles[name]); });
    return node;
  }

  /* Where the chairs are: "lr" one at the left and one at the right. Without it they go round as far as they fit. */
  function seatsOf(table) {
    const plan = table.plan;
    if (typeof plan.chairs === "string") return plan.chairs.split("");
    const count = Math.min((table.seats && table.seats.max) || 2, 12);
    return Array.from({ length: count }, function (_, i) { return "lrtb"[i % 4]; });
  }

  function seatLines(ui, table, unit) {
    const plan = table.plan;
    const seats = seatsOf(table);
    const count = {};
    seats.forEach(function (side) { count[side] = (count[side] || 0) + 1; });
    const done = {};
    return seats.map(function (side) {
      done[side] = (done[side] || 0) + 1;
      const isUpright = side === "l" || side === "r";
      const along = (isUpright ? plan.h : plan.w) * done[side] / (count[side] + 1);
      const x = side === "l" ? plan.x - unit : side === "r" ? plan.x + plan.w + unit : plan.x + along;
      const y = side === "t" ? plan.y - unit : side === "b" ? plan.y + plan.h + unit : plan.y + along;
      const half = unit * 1.4;
      return ui.svg("line", isUpright ? { class: "is-seat", x1: x, x2: x, y1: y - half, y2: y + half } : { class: "is-seat", x1: x - half, x2: x + half, y1: y, y2: y });
    });
  }

  function roomDrawing(at, day, tap) {
    const ui = at.ui;
    const room = at.shop.room;
    const walls = room.walls || { x: room.w * 0.01, y: room.h * 0.01, w: room.w * 0.98, h: room.h * 0.98 };
    const unit = room.w / 60;
    const parts = [ui.svg("rect", { class: "is-wall", x: walls.x, y: walls.y, width: walls.w, height: walls.h })];
    const door = room.door;
    if (door) {
      const size = door.w || room.w / 10;
      const isUpright = door.side === "left" || door.side === "right";
      parts.push(ui.svg("line", isUpright ? { class: "is-gap", x1: door.x, x2: door.x, y1: door.y, y2: door.y + size } : { class: "is-gap", x1: door.x, x2: door.x + size, y1: door.y, y2: door.y }));
      const into = { top: [0, size], bottom: [0, -size], left: [size, 0], right: [-size, 0] }[door.side || "top"];
      parts.push(ui.svg("line", { class: "is-thin", x1: door.x, y1: door.y, x2: door.x + into[0], y2: door.y + into[1] }));
    }
    list(room.windows).forEach(function (one) { const y = one.y === undefined ? walls.y : one.y; parts.push(ui.svg("line", { class: "is-thin", x1: one.x, x2: one.x + (one.w || 0), y1: y + unit * 0.6, y2: y + unit * 0.6 })); });
    list(room.benches).concat(list(room.marks)).forEach(function (one) { parts.push(ui.svg("rect", { class: "is-thin", x: one.x, y: one.y, width: one.w, height: one.h })); });
    list(room.stools).forEach(function (one) { parts.push(ui.svg("circle", { class: "is-thin", cx: one.x, cy: one.y, r: one.r || unit })); });
    const tables = tablesOf(at).filter(function (one) { return one.plan; });
    tables.forEach(function (one) { parts.push.apply(parts, seatLines(ui, one, unit)); });
    return stand(ui.el("div.k-room", { role: "group", "aria-label": "The room" },
      ui.svg("svg", { viewBox: "0 0 " + room.w + " " + room.h, "aria-hidden": "true", focusable: "false" }, parts),
      list(room.marks).filter(function (one) { return one.name; }).map(function (one) { return stand(ui.el("span.k-room__mark", { "aria-hidden": "true" }, one.name), { left: percent(one.x, room.w), top: percent(one.y, room.h), width: percent(one.w, room.w), height: percent(one.h, room.h) }); }),
      tables.map(function (one) {
        const plan = one.plan;
        return stand(tableButton(at, day, one, tap), { left: percent(plan.x + plan.w / 2, room.w), top: percent(plan.y + plan.h / 2, room.h), width: percent(plan.w, room.w), height: percent(plan.h, room.h), translate: "-50% -50%" });
      })), { "--shape": String(Math.round(room.w / room.h * 1000) / 1000) });
  }

  function tableButton(at, day, table, tap) {
    const ui = at.ui;
    const state = stateOf(at, day, table);
    const isSoon = !state.here && state.next && state.next.start - at.now() <= SOON;
    const chosen = chosenRow(at, day);
    const isOn = (chosenTable(at) || {}).id === table.id || !!(chosen && chosen.status === "arrived" && chosen.resourceId === table.id);
    const words = [table.name, state.here ? partyWords(at, state.here) + ", " + sitting(at, state.here) : isSoon ? "due at " + at.label(state.next.start, "time") + ", " + partyWords(at, state.next) : "free"].join(", ");
    const inside = [ui.el("b", shortName(table))];
    if (state.here) { if (at.wide) inside.push(ui.el("span.k-table-box__who.is-cut", (at.last(state.here.name) || state.here.name || "Walk-in") + (state.here.partySize ? ", " + state.here.partySize : ""))); inside.push(ui.el("span", sitting(at, state.here).split(" ")[0], ui.el("span.k-table-box__min", " min"))); }
    else if (isSoon) inside.push(ui.el("span", at.label(state.next.start, "time").replace(/\s?[AP]M$/i, "")));
    return ui.el("button.k-table-box", {
      type: "button", "data-key": "table-" + table.id, "data-table": table.id, "aria-label": words, "aria-pressed": String(isOn), title: words,
      class: [table.plan && table.plan.round && "is-round", state.here && "is-taken", isSoon && "is-soon"].filter(Boolean).join(" ") || null, onclick: function () { tap(table, state); }
    }, inside);
  }

  /* A party is chosen: the table is where they sit. Nobody is chosen: a taken table chooses its party, a free one waits
     for somebody who walks in. */
  function tapTable(at, day) {
    return async function (table, state) {
      const party = chosenRow(at, day);
      if (party && !state.here && !(party.status === "arrived" && party.resourceId === table.id)) {
        if (at.keep.busy) return;
        at.keep.busy = true;
        const got = await seatAt(at, party, table);
        at.keep.busy = false;
        if (got && !got.ok) at.said(got.error.message, { alert: true });
        at.again(true);
        return;
      }
      if (state.here) at.keep.chosen = party && party.id === state.here.id ? null : { party: state.here.id };
      else at.keep.chosen = (chosenTable(at) || {}).id === table.id ? null : { table: table.id };
      at.redraw();
    };
  }

  function allTables(at, day) {
    const tables = tablesOf(at).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "en", { numeric: true }); });
    return at.ui.el("div.k-tables", { role: "group", "aria-label": "The tables" }, tables.map(function (one) { return tableButton(at, day, one, tapTable(at, day)); }));
  }

  /* The free table that was tapped: how many people, and until when it is free. */
  function freeTable(at, day) {
    const table = chosenTable(at);
    if (!table) return null;
    const ui = at.ui;
    const next = stateOf(at, day, table).next;
    const service = serviceFor(at, table) || {};
    const most = Math.max(1, Math.min((table.seats && table.seats.max) || service.partyMax || 8, 14));
    const least = Math.min(service.partyMin || 1, most);
    const count = Math.min(Math.max(at.keep.count || 2, least), most);
    at.keep.count = count;
    const all = [];
    for (let n = least; n <= most; n += 1) all.push(n);
    return ui.el("section", ui.head(table.name + " is free" + (next ? " until " + at.label(next.start, "time") : ""), { plain: true }), ui.p("How many people?"),
      ui.el("div.k-numbers", all.map(function (n) { return ui.button({ say: String(n), label: at.plural(n, "person", "people"), key: "count-" + n, on: n === count, open: function () { at.keep.count = n; at.redraw(); } }); })));
  }

  // ---------------------------------------------------------------------
  // 4. The slab and the two screens
  // ---------------------------------------------------------------------

  /* The party the slab speaks of: the chosen one, then whoever is due, then a table whose time is up. */
  function firstUp(at, day) {
    const rows = list(day.bookings).filter(function (row) { return row.mode === "table"; });
    const coming = rows.filter(function (row) { return row.status === "confirmed"; });
    const here = rows.filter(function (row) { return row.status === "arrived"; }).sort(function (a, b) { return a.end - b.end; });
    return coming.find(function (row) { return row.start <= at.now() + 15 * MINUTE; }) || here.find(function (row) { return row.end <= at.now(); }) || coming[0] || here[0] || null;
  }

  function slabOf(at, day) {
    const other = [
      { say: "Someone walked in", open: function () { const service = list(at.shop.services).find(function (one) { return one.mode === "table" && !one.hidden; }); at.go("book", null, { hand: { walkIn: true, start: floor5(at.now()), lines: service ? [{ id: service.id, qty: 1 }] : [] } }); } },
      { say: "Add a booking", go: ["book"] }, { say: "Another day", go: ["calendar"] }, { say: "Who’s waiting", go: ["waits"] }, { say: "Block a table", go: ["block", null, { hand: { date: at.today() } }] }
    ];
    const table = chosenTable(at);
    if (table) return { say: "Walk-in, " + (at.keep.count || 2), doing: "Seating", do: function () { return walkIn(at, table, at.keep.count || 2); }, other: other };
    const row = chosenRow(at, day) || firstUp(at, day);
    if (!row) return { say: "Add a booking", go: ["book"], other: other.filter(function (one) { return one.say !== "Add a booking"; }) };
    if (row.status === "arrived" && !(row.dueCents > 0)) other.unshift({ say: "Add to the bill", note: partyWords(at, row) + ", " + lower(row.resourceName), go: ["checkout", row.id] });
    const now = Console.step(at.shop, row, { told: [], money: function (cents) { return at.exact(cents); } });
    const spec = { say: now ? now.say : "Open " + partyWords(at, row), doing: now ? now.doing : null, other: other };
    if (now && now.step === "arrive") spec.do = function () { return seat(at, row); };
    else if (now && now.step === "pay") spec.go = ["checkout", row.id];
    else if (now && now.step === "finish") spec.do = function () { return clearTable(at, row); };
    else spec.go = ["visit", row.id];
    return spec;
  }

  function needs(at, day) {
    return list(day.alerts).length ? at.ui.rows([{ key: "needs", alert: true, name: at.plural(day.alerts.length, "thing") + (day.alerts.length === 1 ? " needs you" : " need you"), right: "Show", go: ["needs"] }]) : null;
  }

  function dayLine(at, day) {
    const rows = list(day.bookings).filter(function (row) { return row.mode === "table" && ["confirmed", "arrived"].includes(row.status); });
    const guests = rows.reduce(function (sum, row) { return sum + (row.partySize || 1); }, 0);
    return rows.length ? at.ui.soft(at.plural(rows.length, "party", "parties") + " here or coming, " + at.plural(guests, "guest") + ".") : null;
  }

  function closedWords(at, day) {
    const isOpen = list(day.bookings).length || !at.shop.closed || !list(at.shop.closed).includes(at.today());
    return isOpen ? null : at.ui.p("Closed today." + (day.next ? " Next is " + at.label(day.next.start, "day") + "." : ""));
  }

  function drawList(at, day) {
    const ui = at.ui;
    const canSee = hasRoom(at) && !at.wide;
    const isRoom = canSee && at.keep.view === "room";
    if (!isRoom) at.keep.chosen = null;
    const turn = canSee ? ui.word({ say: isRoom ? "See the list" : "See the room", key: "turn", open: function () { at.keep.view = isRoom ? "list" : "room"; at.keep.chosen = null; at.redraw(); } }) : null;
    const party = chosenRow(at, day);
    const waiting = list(day.bookings).filter(function (row) { return row.mode === "table" && row.status === "confirmed"; }).slice(0, 6);
    return {
      title: "Tables", slab: slabOf(at, day),
      body: [
        ui.el("div.k-bar.k-bar--road", ui.el("h1.k-day", { tabindex: "-1" }, longDay(at.today())), turn), ui.slabSpot(), needs(at, day), closedWords(at, day),
        isRoom ? [
          waiting.length ? ui.el("div.k-wordrow", { role: "group", "aria-label": "Who sits down?" }, waiting.map(function (row) { return ui.word({ say: at.label(row.start, "time").replace(/\s?[AP]M$/i, "") + " " + (at.last(row.name) || "Walk-in") + ", " + (row.partySize || 1), key: "sit-" + row.id, on: !!party && party.id === row.id, open: function () { at.keep.chosen = party && party.id === row.id ? null : { party: row.id }; at.redraw(); } }); })) : null,
          ui.p(party ? (party.status === "arrived" ? partyWords(at, party) + ". " + party.resourceName + ", " + sitting(at, party) + ". Tap a free table to move them." : "Tap a table for " + partyWords(at, party) + ". They have " + lower(party.resourceName) + ".") : waiting.length ? "Tap a party, then a table. Or a free table for someone who walked in." : "Tap a free table for someone who walked in."),
          party ? ui.word({ say: "Open their visit", key: "open-party", go: ["visit", party.id] }) : null, freeTable(at, day), roomDrawing(at, day, tapTable(at, day))
        ] : [dayLine(at, day), partyRows(at, day, false)]
      ]
    };
  }

  function drawRoom(at, day) {
    const ui = at.ui;
    const party = chosenRow(at, day);
    return {
      title: "Tables", class: "k-page--wide", slab: slabOf(at, day),
      body: [ui.slabSpot(), ui.el("div.k-hall",
        ui.el("section", ui.el("h1.k-day", { tabindex: "-1" }, longDay(at.today())),
          ui.el("p", { "aria-live": "polite" }, party ? (party.status === "arrived" ? partyWords(at, party) + ", at " + lower(party.resourceName) + " for " + sitting(at, party) + ". Tap a free table to move them." : "Tap a table for " + partyWords(at, party) + ". They have " + lower(party.resourceName) + ".") : chosenTable(at) ? "Tap it again to let go of it." : "Tap a party, then a table. Or a free table for someone who walked in."),
          hasRoom(at) ? roomDrawing(at, day, tapTable(at, day)) : allTables(at, day)),
        ui.el("section", needs(at, day), closedWords(at, day), freeTable(at, day), dayLine(at, day), partyRows(at, day, true)))]
    };
  }

  const load = function (at) { return at.ask("today", {}); };

  Console.add({ screens: {
    tables: { place: "list", wide: "room", title: "Tables", getting: "the tables", clock: true, load: load, draw: drawList },
    room: { place: "wide", title: "Tables", getting: "the tables", word: "tables", clock: true, load: load, draw: drawRoom }
  } });
})(typeof globalThis !== "undefined" ? globalThis : this);
