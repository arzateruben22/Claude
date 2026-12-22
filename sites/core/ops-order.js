/* What a page reads, orders, stock and the live line (API.md section 9).

   Both sides of all four are here: the customer's operations and the console's
   are thin wrappers over the same functions, so an order taken by phone follows
   the same rules as one made on the site.

   What the other files call

     await CoreOps.order.make(ctx, args, { by, pay }) -> { order, quote, payment, token, link }
           order is the row. payment is the handle of the payment step (pay "site"), else null.
           link (pay "link") is { token, url, amountCents }.
     await CoreOps.order.cancel(ctx, row, { by, refund, reason }) -> { order, refundedCents }
     await CoreOps.line.add(ctx, tx, { lane, itemId, label, voucherId, note }) -> entry      lane left out: the first one
     CoreOps.line.place(ctx, liveQueue, voucherId) -> { status, lane, ahead, waitMinutes } | null     answers at once

   How an order stays right

   1. One lock ("orders") covers everything that is counted for the kitchen: the
      places in a pickup time, the stock and the numbers. Two customers who want
      the last piece run one after the other, and the second is told.
   2. Locks are always taken in the same order: the money of one order first,
      then "orders", then everything else. That is what keeps two people from
      waiting for each other.
   3. An unpaid order is "pending". It holds its stock and its time until
      hold_until and is never on the kitchen screen. It gets its number, its day
      and its final time when it is received.
   4. giveUp() is the only way an unpaid order ends. It moves the status first
      and gives the stock and the gift money back only if that worked, so nothing
      comes back twice. A customer who goes back from the payment step
      (order.cancel on an unpaid order) ends it the same way: see letGo().
   5. Cancelling moves the order in one transaction and sends the money back after
      it. If something stops in between, the sweep finishes it.

   What an order counts as "today": the day it is picked up, in the shop's zone.

   What "ahead" counts, in the line a page reads and on an order's own page (countAhead): the paid orders that are
   made before this one, so those that are due earlier, and those due at the same time with a lower number. The one in
   the cook's hands is not finished, so it counts. One that is ready does not, and neither does one that is not paid.
   Example, three orders to a pickup time: number 41 is being made and 42 waits, both for 12:50, and 43 is for 7 PM.
   Someone who orders now reads "2 ahead of you, ready about 12:50" and gets number 44. On the kitchen screen 41 and 42
   stand above it. */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  const Engine = root.CoreEngine;
  if (!Ops || !Engine) throw new Error("ops-order.js: load engine.js and ops.js first");

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const KITCHEN = "orders";                                       // the lock of point 1 above
  const LINE = "line";                                            // the lock around shops.live_queue
  const STEPS = ["received", "making", "ready", "picked_up"];     // the way of an order, one step at a time
  const ACTIVE = ["received", "making", "ready"];
  const REASON_LONG = 140;                                        // why the shop paused, as everyone may read it
  const PUBLIC_LEFT = 5;                                          // a count is shown when it is this low, or when the shop says so
  const MAX_PENDING = 2;                                          // unpaid orders at one time, for one customer
  const MAX_PENDING_IP = 5;                                       // and for one address: customers share the shop's Wi-Fi
  const STAFF_MAX_PIECES = 500;                                   // the online limits say "please call us", so staff go above them
  const STAFF_MAX_CENTS = 5000000;
  const STAFF_AHEAD_DAYS = 366;
  const MAX_ENTRIES = 200;
  const MAX_STOCK_WAITS = 5;                                      // sold-out things one person waits for on one day
  const STOCK_TURN = HOUR;                                        // how long whoever was told has the first go
  const READY_LIFE = 2 * HOUR;                                    // a car that is ready leaves the line after this
  const ENTRY_LIFE = 14 * HOUR;
  const UNDO_TIME = 20 * 1000;                                    // a status message waits this long, in case it was a mistap
  const STATION_LOOK = 12 * HOUR;                                 // so long after an order is over a counter tablet still shows how to reach the person
  const EARLY_LOOK = 3 * HOUR;                                    // orders just after midnight show on the screen the evening before

  /* ---------- small helpers ---------- */

  function given(value) {
    return value !== undefined && value !== null;
  }

  function sum(list, pick) {
    return list.reduce((total, entry) => total + pick(entry), 0);
  }

  function joinWords(words) {
    if (words.length < 2) return words.join("");
    return words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
  }

  function dateOf(ctx, ms) {
    return Engine.time.parts(ms, ctx.config.tz).date;
  }

  function dayStart(ctx, date) {
    return Engine.time.toMs(date, 0, ctx.config.tz);
  }

  function daysBetween(from, to) {
    return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY);
  }

  /* A shop that takes no online orders has no order rules. It still has a stock list and a live line, and it sells
     across the counter: whatever is bought there is ready at once. */
  const COUNTER_ONLY = {
    leadMinutes: 0, slotMinutes: 10, perSlot: 1000, baseMinutes: 0, perItemMinutes: 0, perAheadMinutes: 0, minCents: 0, maxCents: 0, maxQty: 0,
    holdMinutes: 5, aheadDays: 0, firstNumber: null, hours: null
  };

  function rulesOf(config) {
    return config.order || COUNTER_ONLY;
  }

  function itemOf(ctx, id) {
    return ctx.config.items.find((item) => item.id === id) || null;
  }

  function poolOf(ctx, id) {
    return ctx.config.pools.find((pool) => pool.id === id) || null;
  }

  function show(ctx, cents) {
    return Engine.money(cents, ctx.config);
  }

  function callUs(ctx) {
    const phone = ctx.config.phoneLabel || ctx.config.phone;
    return phone ? "Please call us at " + phone + "." : "Please contact us.";
  }

  /* Everything about the money of one order waits for the same lock ops-pay.js uses. */
  function lockMoney(tx, orderId) {
    return tx.lock("money:" + orderId);
  }

  /* ---------- stock ---------- */

  const OPTION = "option:"; // a choice that has run out is in the stock table under this and its id

  function optionOf(ctx, stockId) {
    return stockId.startsWith(OPTION) ? ctx.config.options.find((option) => option.id === stockId.slice(OPTION.length)) || null : null;
  }

  /* The item, the pool or the choice a stock row counts. */
  function countedThing(ctx, stockId) {
    return itemOf(ctx, stockId) || poolOf(ctx, stockId) || optionOf(ctx, stockId);
  }

  /* What an order takes from the count: each item, the pool it shares, and the choices with it. */
  function stockLines(ctx, lines) {
    const totals = new Map();
    const add = (id, qty) => totals.set(id, (totals.get(id) || 0) + qty);
    for (const line of lines) {
      const item = itemOf(ctx, line.id);
      if (!item) continue;
      const qty = given(line.qty) ? line.qty : 1;
      add(item.id, qty);
      if (item.pool) add(item.pool, qty);
      for (const id of line.options || []) {
        const option = optionOf(ctx, OPTION + id);
        if (option) add(OPTION + id, option.flat ? 1 : qty);
      }
    }
    return Array.from(totals, (entry) => ({ id: entry[0], qty: entry[1] }));
  }

  /* The count is what the shop has now and is baking next. An order the staff take
     for a day weeks away is not made from it. */
  function isCounted(ctx, placedAt, date) {
    return daysBetween(dateOf(ctx, placedAt), date) <= rulesOf(ctx.config).aheadDays;
  }

  /* What the order took, and so what comes back. It must come out the same later, when the time may have been moved. */
  function stockOfOrder(ctx, order) {
    const isNow = order.source === "site" || order.asap;
    return isNow || isCounted(ctx, order.created_at, order.day || dateOf(ctx, order.pickup_at)) ? stockLines(ctx, order.lines) : [];
  }

  function leftIn(stock, id) {
    const row = stock[id];
    if (!row) return null;
    return row.sold_out ? 0 : row.left;
  }

  /* The exact count is the shop's own business until little is left. */
  function mayShowLeft(ctx, stockId, left) {
    const thing = countedThing(ctx, stockId);
    return left <= PUBLIC_LEFT || !!(thing && thing.showLeft);
  }

  /* Everything there is not enough of, by stock row: { id, items, left, nextAt }. */
  function findShort(ctx, lines, stock) {
    const short = [];
    for (const want of stockLines(ctx, lines)) {
      const left = leftIn(stock, want.id);
      if (!given(left) || left >= want.qty) continue;
      const option = optionOf(ctx, want.id);
      const items = option ? [{ id: want.id, name: option.name }]
        : lines.map((line) => itemOf(ctx, line.id)).filter((item) => item && (item.id === want.id || item.pool === want.id));
      short.push({ id: want.id, items: Array.from(new Set(items)), left: Math.max(0, left), nextAt: stock[want.id].next_at || null });
    }
    return short;
  }

  function namesOf(entry) {
    return entry.items.map((item) => item.name);
  }

  function shortWords(ctx, short, seesAll) {
    const gone = short.filter((entry) => entry.left === 0);
    const words = [];
    if (gone.length) {
      const names = Array.from(new Set([].concat(...gone.map(namesOf))));
      words.push(joinWords(names) + (names.length === 1 ? " is" : " are") + " sold out.");
      if (short.length === 1 && gone[0].nextAt) {
        const isToday = dateOf(ctx, gone[0].nextAt) === dateOf(ctx, ctx.now());
        words.push("More is ready " + (isToday ? "at " : "") + Engine.time.label(gone[0].nextAt, ctx.config.tz, ctx.config.locale, isToday ? "time" : "full") + ".");
      }
    }
    for (const entry of short.filter((one) => one.left > 0)) {
      const names = joinWords(namesOf(entry)) + (entry.items.length > 1 ? " together" : "");
      const shown = seesAll || mayShowLeft(ctx, entry.id, entry.left);
      words.push(shown ? "Only " + entry.left + " left of " + names + "." : "We do not have that many of " + names + " left.");
    }
    return words.join(" ");
  }

  /* For the page: every item that is short, once, with what is left of it when that may be shown. */
  function shortItems(ctx, short, seesAll) {
    const out = new Map();
    for (const entry of short) {
      for (const item of entry.items) {
        const known = out.get(item.id);
        if (known && known.count <= entry.left) continue;
        const shown = seesAll || mayShowLeft(ctx, entry.id, entry.left);
        out.set(item.id, { id: item.id, name: item.name, count: entry.left, left: shown ? entry.left : null, nextAt: entry.nextAt });
      }
    }
    return Array.from(out.values(), (item) => ({ id: item.id, name: item.name, left: item.left, nextAt: item.nextAt }));
  }

  function refuseShort(ctx, short, seesAll) {
    Ops.stop("sold_out", shortWords(ctx, short, seesAll), "lines", { items: shortItems(ctx, short, seesAll) });
  }

  /* One item as the public page may know it. An item with a pool gets the pool's numbers, and when both
     are counted the smaller one decides. */
  function publicStock(ctx, item, stock) {
    const rows = [item.id, item.pool].filter((id) => id && stock[id]).map((id) => ({ id, left: leftIn(stock, id), nextAt: stock[id].next_at || null }));
    const seen = rows.map((row) => stock[row.id].counted_at).filter(given);
    const countedAt = seen.length ? Math.min(...seen) : null;
    if (!rows.length) return { soldOut: false, left: null, nextAt: null, countedAt };
    const gone = rows.filter((row) => row.left === 0);
    if (gone.length) {
      // Both have to be back before it can be sold again. If one has no time, there is no time to give.
      const times = gone.map((row) => row.nextAt);
      return { soldOut: true, left: 0, nextAt: times.every(given) ? Math.max(...times) : null, countedAt };
    }
    const counted = rows.filter((row) => given(row.left)).sort((a, b) => a.left - b.left)[0];
    const next = rows.map((row) => row.nextAt).filter(given);
    const shown = counted && (counted.left <= PUBLIC_LEFT || rows.some((row) => mayShowLeft(ctx, row.id, row.left)));
    return { soldOut: false, left: shown ? counted.left : null, nextAt: next.length ? Math.min(...next) : null, countedAt };
  }

  /* The stock of the whole menu by item id, and the choices that have run out by "option:<id>". */
  async function publicShelf(ctx, store, stock) {
    // Ops.state leaves out when a row last changed.
    for (const row of await store.find("stock")) if (stock[row.id]) stock[row.id].counted_at = row.updated_at;
    const out = {};
    for (const item of ctx.config.items) if (!item.hidden) out[item.id] = publicStock(ctx, item, stock);
    for (const id of Object.keys(stock)) if (optionOf(ctx, id)) out[id] = publicStock(ctx, { id }, stock);
    return out;
  }

  /* ---------- the kitchen's times ---------- */

  async function stateBetween(ctx, store, firstDate, lastDate) {
    const state = await Ops.state(ctx, store, { from: dayStart(ctx, firstDate), to: dayStart(ctx, Engine.time.addDays(lastDate, 1)) });
    state.live_queue = inForce(state.live_queue, ctx.now());
    return state;
  }

  /* A pause or a busy hour whose time is over counts no more, also before the sweep comes by to tidy it. */
  function inForce(queue, now) {
    return queue && isOverdue(queue, now) ? Object.assign({}, queue, CALM) : queue;
  }

  /* Text on one line and not too long. Letters are never cut in two. */
  function oneLine(text, most) {
    const letters = Array.from(String(text || "").replace(/\s+/g, " ").trim());
    return (letters.length > most ? letters.slice(0, most - 1).join("").trim() + "\u2026" : letters.join("")) || null;
  }

  /* What everyone may know about a pause: why, in the words that were typed for it, and until when. */
  function pauseTold(queue) {
    const isPaused = !!queue && queue.paused === true;
    return { reason: isPaused ? oneLine(queue.reason, REASON_LONG) : null, until: isPaused && given(queue.until) ? queue.until : null };
  }

  /* The busy hour without the pause. The counter goes on during a pause, but the kitchen is as busy for everyone. */
  function onlyBusy(state) {
    return state.live_queue ? { addMinutes: state.live_queue.addMinutes || 0 } : null;
  }

  /* Yesterday's hours may run past midnight, so the day before is part of today. */
  function stateNow(ctx, store) {
    const today = dateOf(ctx, ctx.now());
    return stateBetween(ctx, store, Engine.time.addDays(today, -1), Engine.time.addDays(today, rulesOf(ctx.config).aheadDays + 1));
  }

  function refusePickup(plan) {
    const more = {};
    for (const name of ["slots", "items", "days", "dates", "opensAt", "until", "reason"]) if (plan[name] !== undefined) more[name] = plan[name];
    Ops.stop(plan.code, plan.message, plan.field, more);
  }

  /* When a customer can have it: { readyAt, earliest, slots }. Refuses with the engine's words, except that what is
     left is only told when it may be. own: an unpaid order of theirs that does not count. */
  async function customerTime(ctx, tx, lines, wanted, own) {
    const now = await stateNow(ctx, tx);
    const state = own ? stateWithout(ctx, now, own) : now;
    const plan = Engine.pickup(ctx.config, lines, state, ctx.now(), wanted);
    if (plan.ok) return plan;
    // plan.days: it is not sold out but not sold on that weekday. The engine's sentence says so.
    if (plan.code === "sold_out" && !plan.days) refuseShort(ctx, findShort(ctx, lines, state.stock), false);
    if (plan.code === "paused") Object.assign(plan, pauseTold(state.live_queue));
    return refusePickup(plan);
  }

  function withOrder(config, changes) {
    return Object.assign({}, config, { order: Object.assign({}, rulesOf(config), changes) });
  }

  /* The shop's rules as they are at the counter: also what is not sold online, in any amount, with no lead time. */
  function deskConfig(config, changes) {
    return Object.assign(withOrder(config, Object.assign({ maxQty: STAFF_MAX_PIECES, maxCents: STAFF_MAX_CENTS, minCents: 0, leadMinutes: 0 }, changes)), { counter: true });
  }

  function makingMinutes(config, lines) {
    const pieces = sum(lines, (line) => (given(line.qty) ? line.qty : 1));
    const longest = lines.map((line) => ((config.items.find((item) => item.id === line.id) || {}).prepMinutes) || 0);
    const rules = rulesOf(config);
    return Math.max(rules.baseMinutes + rules.perItemMinutes * pieces, ...longest);
  }

  /* The shop with the kitchen's own hours, when it has them. */
  function kitchenConfig(ctx) {
    const hours = rulesOf(ctx.config).hours;
    return hours ? Object.assign({}, ctx.config, { hours }) : ctx.config;
  }

  function kitchenIsOpen(ctx, at) {
    return Engine.open(kitchenConfig(ctx), at).open === true;
  }

  /* When the kitchen is open on a date: [{ start, end }]. The end may be after midnight. */
  function openingsOn(ctx, date) {
    return Engine.hoursOn(kitchenConfig(ctx), date).map((range) => ({ start: Engine.time.toMs(date, range[0], ctx.config.tz), end: Engine.time.toMs(date, range[1], ctx.config.tz) }));
  }

  /* At the counter there is no lead time and a pause does not count. */
  async function staffSoon(ctx, tx, lines) {
    const state = await stateNow(ctx, tx);
    state.live_queue = onlyBusy(state);
    const short = findShort(ctx, lines, state.stock);
    if (short.length) refuseShort(ctx, short, true);
    const plan = Engine.pickup(deskConfig(ctx.config), lines, state, ctx.now(), "asap");
    if (plan.ok) return plan.readyAt;
    // Minutes before closing no pickup time is left on the grid. The person at the counter can still say yes.
    if (plan.code === "closed" && kitchenIsOpen(ctx, ctx.now())) {
      const busy = state.live_queue ? state.live_queue.addMinutes : 0;
      return ctx.now() + (makingMinutes(ctx.config, lines) + busy) * MINUTE;
    }
    return refusePickup(plan);
  }

  /* A time the staff pick: any five minutes the kitchen is open and has a place left, up to a year ahead. The engine is
     asked as if it were noon of the day before, so that lead and making time do not get in the way. */
  async function staffChosen(ctx, tx, lines, wanted) {
    if (!Number.isSafeInteger(wanted)) Ops.stop("bad_request", "Pick a pickup time.", "pickup");
    const size = rulesOf(ctx.config).slotMinutes * MINUTE;
    const isOver = (at) => at + size <= ctx.now();
    if (isOver(wanted)) Ops.stop("too_soon", "That time has passed. Pick a later time.", "pickup");
    if (wanted > ctx.now() + STAFF_AHEAD_DAYS * DAY) Ops.stop("too_far", "That is more than a year ahead. Pick an earlier day.", "pickup");
    const date = dateOf(ctx, wanted);
    const state = await stateBetween(ctx, tx, Engine.time.addDays(date, -2), Engine.time.addDays(date, 1));
    if (isCounted(ctx, ctx.now(), date)) {
      const short = findShort(ctx, lines, state.stock);
      if (short.length) refuseShort(ctx, short, true);
    }
    const config = deskConfig(ctx.config, { aheadDays: 1, perAheadMinutes: 0 });
    const ask = (at) => Engine.pickup(config, lines, { orders: state.orders }, dayStart(ctx, date) - 12 * HOUR, at);
    const plan = ask(wanted);
    if (plan.ok) return wanted;
    // Between two of the shop's times: it takes a place in the one it falls into.
    if (wanted % (5 * MINUTE) === 0 && kitchenIsOpen(ctx, wanted)) {
      for (let at = wanted - 5 * MINUTE; at > wanted - size; at -= 5 * MINUTE) {
        const near = ask(at);
        if (near.ok) return wanted;
        if (near.code === "slot_taken") return refusePickup(near);
      }
    }
    if (plan.slots) plan.slots = plan.slots.filter((slot) => !isOver(slot.start));
    return refusePickup(plan);
  }

  /* ---------- views ---------- */

  /* What is still to pay. The engine knows which refunds are owed again (goodwill_cents), so nothing is taken off here.
     Nothing is owed for an order that is cancelled, and money that came in twice and went back paid for nothing. */
  function stillDue(order, payments) {
    if (["cancelled", "expired"].includes(order.status)) return 0;
    return Engine.due(order, payments.filter((payment) => payment.failure_code !== "undo")).dueCents;
  }

  function orderView(ctx, order, audience, payments) {
    const view = Ops.view.order(order, audience, { config: ctx.config, payments });
    view.due = stillDue(order, payments);
    return view;
  }

  async function viewOf(ctx, order, audience) {
    return orderView(ctx, order, audience, await Ops.pay.forSubject(ctx.store, { order_id: order.id }));
  }

  function isStation(ctx) {
    return ctx.auth.kind === "staff" && !!ctx.auth.staff && ctx.auth.staff.role === "station";
  }

  /* A tablet on the counter is in anybody's reach. It shows who an order is for and how to reach them, not the way into
     the client book or what they pay with, and of an order that is long over only the name. */
  function forStation(ctx, view) {
    const { clientId, receipts, ...out } = view;
    const over = view.doneAt || view.cancelledAt;
    if (over && over < ctx.now() - STATION_LOOK && out.contact) out.contact = Object.assign({}, out.contact, { email: null, phone: null });
    return out;
  }

  /* An order as the kitchen reads it: the choices of each line in one piece of text, and when to start. */
  function kitchenView(ctx, order, payments) {
    const view = orderView(ctx, order, "staff", payments);
    view.name = (order.contact && order.contact.name) || null;
    view.startBy = order.pickup_at - makingMinutes(ctx.config, order.lines) * MINUTE;
    for (const line of view.lines) {
      line.text = (line.variants || []).concat(line.options || []).map((choice) => choice.name).filter(Boolean).join(", ");
    }
    return isStation(ctx) ? forStation(ctx, view) : view;
  }

  /* ---------- making an order ---------- */

  function personOf(ctx, args) {
    const signedIn = ctx.auth && ctx.auth.kind === "client" ? ctx.auth.client : null;
    if (args.client) {
      const person = { name: args.client.name, email: args.client.email || null, phone: args.client.phone || null };
      return args.client.lang ? Object.assign(person, { lang: args.client.lang }) : person; // the language of the messages
    }
    if (!signedIn) Ops.stop("bad_request", "Please give a name.", "client.name");
    return { name: signedIn.name, email: signedIn.email, phone: signedIn.phone };
  }

  /* What the shop asks for, so that it can say when the order is ready. */
  function checkContact(ctx, person) {
    const wants = ctx.config.booking.contact;
    if (wants === "email" && !person.email) Ops.stop("bad_request", "Please give an email address.", "client.email");
    if (wants === "phone" && !person.phone) Ops.stop("bad_request", "Please give a phone number.", "client.phone");
  }

  function requestOf(args, person) {
    return {
      kind: "order", lines: args.lines, tipCents: args.tipCents, tipPercent: args.tipPercent,
      code: args.code, giftCode: args.giftCode, client: person
    };
  }

  async function quoteFor(ctx, request, isStaff) {
    const client = ctx.auth && ctx.auth.kind === "client" ? ctx.auth.client : null;
    const facts = await Ops.value.facts(ctx, ctx.store, request, client);
    const quote = Engine.quote(isStaff ? deskConfig(ctx.config) : ctx.config, request, facts);
    if (!quote.ok) Ops.stop(quote.error.code, quote.error.message, quote.error.field);
    return quote;
  }

  /* An order that is made before it is paid: nothing was charged, and the words say so. */
  function payLater(ctx, quote, pay) {
    const cents = quote.dueNowCents;
    const policy = Object.assign({}, quote.policy);
    if (pay === "none") policy.type = "none";
    const gift = quote.giftCents ? show(ctx, quote.giftCents) + " is paid from your gift card. " : "";
    policy.sentences = {
      now: gift + (cents ? "Nothing is charged now." : "Nothing more to pay."),
      later: !cents ? "" : pay === "link" ? show(ctx, cents) + " is paid with the link we send you." : show(ctx, cents) + " is paid when you pick it up.",
      cancel: quote.policy.sentences.cancel
    };
    return Object.assign({}, quote, { dueNowCents: 0, dueLaterCents: cents, policy });
  }

  /* The amount the person was shown, at the counter or on the page. When it is another one now, nothing happens.
     quote: the new one, so that a page can show at once what has changed. */
  function checkSeen(ctx, expectCents, cents, quote) {
    if (!given(expectCents) || expectCents === cents) return;
    Ops.stop("conflict", "It is " + show(ctx, cents) + " now. Please check and try again.", "expectCents", quote ? { cents, quote } : { cents });
  }

  /* An unpaid order ends: the status first, and only whoever moved it gives things back. */
  async function giveUp(ctx, tx, order) {
    await tx.lock(KITCHEN);
    const moved = await tx.update("orders", order.id, { status: "expired", ip_hash: null }, { status: "pending" });
    if (!moved) return false;
    await tx.giveStock(stockOfOrder(ctx, moved));
    await Ops.value.giveBack(ctx, tx, { order_id: order.id });
    return true;
  }

  /* Orders nobody paid in time still hold their stock until the sweep comes by. Someone who wants the same
     things now does not wait for that. A payment the bank is still working on keeps its place. */
  async function freeStale(ctx, tx, lines) {
    const wanted = new Set(stockLines(ctx, lines).map((line) => line.id));
    const stale = await tx.find("orders", { status: "pending", hold_until: { lt: ctx.now() } }, { order: "hold_until", limit: 50 });
    for (const order of stale) {
      if (!stockLines(ctx, order.lines).some((line) => wanted.has(line.id))) continue;
      const working = await tx.find("payments", { order_id: order.id, status: "processing" }, { limit: 1 });
      if (!working.length) await giveUp(ctx, tx, order);
    }
  }

  async function checkPending(ctx, tx, client, ipHash) {
    const open = { status: "pending", hold_until: { gte: ctx.now() } };
    const message = " Please pay for one of them first, or wait a few minutes.";
    const own = await tx.find("orders", Object.assign({ client_id: client.id }, open), { limit: MAX_PENDING });
    if (own.length >= MAX_PENDING) Ops.stop("rate_limited", "You have " + MAX_PENDING + " orders waiting to be paid." + message);
    if (!ipHash) return;
    const near = await tx.find("orders", Object.assign({ ip_hash: ipHash }, open), { limit: MAX_PENDING_IP });
    if (near.length >= MAX_PENDING_IP) Ops.stop("rate_limited", "There are " + MAX_PENDING_IP + " orders from here waiting to be paid." + message);
  }

  /* Staff may take an order from someone who gives only a name. That is not enough to know them by, so it makes no client. */
  async function clientFor(ctx, tx, person, isStaff) {
    if (isStaff && !person.email && !person.phone) return null;
    return Ops.client(ctx, tx, person, {});
  }

  /* The tip is part of what is paid. When a gift card pays most of it, the tip on the payment can not be more than the payment. */
  function amountsOf(quote) {
    return { amountCents: quote.dueNowCents, tipCents: Math.min(quote.tipCents, quote.dueNowCents) };
  }

  function numberOf(ctx, count) {
    return (rulesOf(ctx.config).firstNumber || 1) - 1 + count;
  }

  /* Paid, or it does not have to be paid now: the order gets its number and goes to the kitchen. */
  async function receive(ctx, tx, order, pickupAt) {
    const day = dateOf(ctx, pickupAt);
    const count = await tx.next("order:" + day);
    const updated = await tx.update("orders", order.id, {
      status: "received", number: numberOf(ctx, count), day, pickup_at: pickupAt, hold_until: null, ip_hash: null
    }, { status: order.status });
    if (!updated) Ops.stop("conflict");
    await Ops.settled(ctx, tx, updated.client_id);
    await Ops.say(ctx, tx, "order_received", { order_id: order.id }, { once: "order_received:" + order.id });
    // The person at the counter knows about the order they just typed.
    if (updated.source === "site") await Ops.say(ctx, tx, "owner_alert", { order_id: order.id }, { once: "owner_alert:order:" + order.id, data: { what: "order" } });
    return updated;
  }

  /* The payment, in the same transaction as the order. */
  async function addPayment(ctx, tx, order, client, quote, pay) {
    if (!quote.dueNowCents) return { payment: null, link: null };
    const want = Object.assign({ kind: "order", client, order_id: order.id }, amountsOf(quote));
    if (pay === "site") return { payment: await Ops.pay.start(ctx, tx, Object.assign({ mode: "pay" }, want)), link: null };
    if (pay === "link") return { payment: null, link: await Ops.pay.link(ctx, tx, want) };
    if (pay === "cash" || pay === "reader") await Ops.pay.record(ctx, tx, Object.assign({ mode: pay }, want));
    return { payment: null, link: null };
  }

  function linkView(ctx, link) {
    return link ? { token: link.token, url: Ops.link(ctx, "pay", link.token), amountCents: link.payment.amount_cents } : null;
  }

  async function insertOrder(ctx, tx, plan) {
    const { args, person, isStaff, pay, idem, id, token } = plan;
    await tx.lock(KITCHEN);
    await freeStale(ctx, tx, args.lines);
    const client = await clientFor(ctx, tx, person, isStaff);
    const ipHash = isStaff ? null : await Ops.ipHash(ctx);
    if (!isStaff) await checkPending(ctx, tx, client, ipHash);

    const asap = !given(args.pickup) || args.pickup === "asap";
    const wanted = asap ? "asap" : args.pickup;
    const pickupAt = !isStaff ? (await customerTime(ctx, tx, args.lines, wanted)).readyAt
      : asap ? await staffSoon(ctx, tx, args.lines) : await staffChosen(ctx, tx, args.lines, wanted);

    const quote = pay === "none" || pay === "link" ? payLater(ctx, plan.quote, pay) : plan.quote;
    let order = await tx.insert("orders", {
      id, client_id: client ? client.id : null, contact: person, status: "pending", pickup_at: pickupAt, asap,
      lines: args.lines, quote, note: args.note || null, token_hash: token.hash, link_v: 1,
      hold_until: isStaff ? null : ctx.now() + ctx.config.order.holdMinutes * MINUTE,
      idem: idem.hash, idem_args: idem.argsHash, source: isStaff ? "counter" : "site", ip_hash: ipHash
    });
    await tx.takeStock(stockOfOrder(ctx, order));
    await Ops.value.take(ctx, tx, { quote: plan.quote, request: plan.request, client, order_id: id });
    const paid = await addPayment(ctx, tx, order, client, plan.quote, pay);
    if (!paid.payment) order = await receive(ctx, tx, order, pickupAt);
    if (paid.link) {
      await Ops.say(ctx, tx, "payment_link", { payment_id: paid.link.payment.id, order_id: id }, {
        once: "payment_link:" + paid.link.payment.id, data: { cents: paid.link.payment.amount_cents, reason: "order" }
      });
    }
    return { order, quote, payment: paid.payment, link: paid.link };
  }

  /* args are those of order.start. how.by: "public" | "client" | "staff". how.pay: "site" | "none" | "cash" | "reader" | "link". */
  async function make(ctx, args, how) {
    const isStaff = how.by === "staff";
    const pay = how.pay || "site";
    const known = await Ops.idem(ctx, ctx.store, "orders", args.idem, args);
    if (known.row) return madeBefore(ctx, known.row);

    const person = personOf(ctx, args);
    if (!isStaff) checkContact(ctx, person);
    const request = requestOf(args, person);
    const quote = await quoteFor(ctx, request, isStaff);
    if (pay !== "none") checkSeen(ctx, args.expectCents, quote.dueNowCents, quote);
    const id = ctx.id("od");
    const token = await Ops.token(ctx, "order", { id, link_v: 1 });
    const made = await ctx.store.tx((tx) => insertOrder(ctx, tx, { args, person, request, quote, isStaff, pay, idem: known, id, token }));
    // Outside the transaction. If the payment service does not answer, ops-pay.js closes the payment and the order with it.
    const payment = made.payment ? await Ops.pay.open(ctx, made.payment, made.quote) : null;
    return { order: made.order, quote: made.quote, payment, token: token.token, link: linkView(ctx, made.link) };
  }

  /* The same request sent again. While it waits to be paid it gets its first answer again, token and payment step
     included. Afterwards only what the order is now. */
  async function madeBefore(ctx, order) {
    // "ok" without a payment step means "we have your order", and that would not be true.
    if (order.status === "expired") Ops.stop("expired", "This order was not paid in time, so it was closed. Please start again.", "idem");
    const out = { order, quote: order.quote, payment: null, token: null, link: null };
    const open = (await ctx.store.find("payments", { order_id: order.id, status: "open", mode: "pay" }, { order: "-created_at", limit: 1 }))[0];
    if (order.status === "pending") {
      out.token = (await Ops.token(ctx, "order", order)).token;
      if (open) out.payment = await Ops.pay.open(ctx, open, order.quote);
    } else if (open && ctx.auth.kind === "staff") {
      out.link = linkView(ctx, { payment: open, token: (await Ops.token(ctx, "pay", open)).token });
    }
    return out;
  }

  /* ---------- what a payment does to its order ---------- */

  /* The other orders in the kitchen's times. Ops.state counts this one too while it is pending. */
  function withoutOwn(ctx, orders, order) {
    if (order.status !== "pending" || order.hold_until < ctx.now()) return orders;
    const own = orders.findIndex((row) => row.status === "pending" && row.pickup_at === order.pickup_at);
    return orders.filter((row, at) => at !== own);
  }

  /* The kitchen as it would be without this unpaid order: its place in the pickup time is free, and so is what it took. */
  function stateWithout(ctx, state, order) {
    const stock = Object.assign({}, state.stock);
    for (const line of stockOfOrder(ctx, order)) {
      if (stock[line.id] && given(stock[line.id].left)) stock[line.id] = Object.assign({}, stock[line.id], { left: stock[line.id].left + line.qty });
    }
    return Object.assign({}, state, { orders: withoutOwn(ctx, state.orders, order), stock });
  }

  /* As soon as possible, counted from now: the customer may have taken minutes to pay. A pause that began
     meanwhile does not count, and neither does the stock, which this order already has. */
  function timeNow(ctx, state, order) {
    const config = deskConfig(ctx.config, { leadMinutes: ctx.config.order.leadMinutes });
    const others = { orders: withoutOwn(ctx, state.orders, order), live_queue: onlyBusy(state) };
    return Engine.pickup(config, order.lines, others, ctx.now(), "asap");
  }

  function moneyBack(words) {
    return { undo: "refund", message: words + " Your money is on its way back." };
  }

  /* Paid while its hold was good. It is kept whatever happened to the times since. */
  async function paidInTime(ctx, tx, order) {
    if (!order.asap) return receive(ctx, tx, order, order.pickup_at);
    const plan = timeNow(ctx, await stateNow(ctx, tx), order);
    return receive(ctx, tx, order, plan.ok ? plan.readyAt : order.pickup_at);
  }

  /* Paid after the order was given up: its stock, its time and its gift card have to be had once more. */
  async function paidTooLate(ctx, tx, order) {
    const state = await stateNow(ctx, tx);
    const short = findShort(ctx, order.lines, state.stock);
    if (short.length) {
      const names = Array.from(new Set([].concat(...short.map(namesOf))));
      return moneyBack(joinWords(names) + " sold out before your payment came through.");
    }
    let pickupAt = order.pickup_at;
    if (order.asap || pickupAt <= ctx.now()) {
      const plan = timeNow(ctx, state, order);
      if (!plan.ok) return moneyBack("Your payment came through too late for a pickup time.");
      pickupAt = plan.readyAt;
    }
    try {
      // A transaction of its own, so that nothing of it stays when the gift card turns out to be empty.
      await tx.tx(async (part) => {
        await part.takeStock(stockOfOrder(ctx, order));
        await Ops.value.take(ctx, part, { quote: order.quote, request: { kind: "order", lines: order.lines }, client: await part.get("clients", order.client_id), order_id: order.id });
        await receive(ctx, part, order, pickupAt);
      });
    } catch (err) {
      if (!err || !err.coreStop) throw err;
      return moneyBack("This order could not be kept, because the gift card or code on it was used for something else.");
    }
    return null;
  }

  /* A pay link of an order the kitchen already has. Paid twice (the link, and cash at the counter) goes back. */
  async function linkPaid(ctx, tx, payment, order) {
    if (payment.kind === "tip") return null; // never owed, always welcome
    const others = (await tx.find("payments", { order_id: order.id })).filter((row) => row.id !== payment.id);
    if (stillDue(order, others) === 0) return moneyBack("This order was already paid.");
    if (payment.kind !== "order") return null; // ops-pay.js sends the receipt of every other kind
    await Ops.say(ctx, tx, "receipt", { payment_id: payment.id, order_id: order.id }, {
      once: "receipt:" + payment.id, data: { cents: payment.captured_cents, tipCents: payment.tip_cents, reason: "order" }
    });
    return null;
  }

  Ops.onPaid("order", async function (ctx, tx, payment, seen) {
    await tx.lock(KITCHEN);
    const order = await tx.get("orders", seen.id); // it may have been given up while this waited for the lock
    if (order.status === "cancelled") return moneyBack("This order was cancelled.");
    if (order.status === "expired") return paidTooLate(ctx, tx, order);
    if (order.status !== "pending") return linkPaid(ctx, tx, payment, order);
    await paidInTime(ctx, tx, order);
    return null;
  });

  /* A declined card ends in onExpired too: ops-pay.js calls it when no payment is left that could still come.
     So onFailed only has work when a payment fails and the order is over already, and then there is none. */
  Ops.onExpired("order", function (ctx, tx, order) {
    return giveUp(ctx, tx, order).then(() => null);
  });

  /* ---------- cancelling ---------- */

  /* Status messages wait a moment before they go out. One that is not true any more is taken back. */
  async function dropQueued(tx, orderId, templates) {
    for (const message of await tx.find("messages", { order_id: orderId, template: { in: templates }, status: "queued", tries: 0 })) await tx.remove("messages", message.id);
  }

  /* What the customer paid and has not had back, by payment. A gift card used online is not in here: it has no payment
     row and goes back through CoreOps.value. One used at the counter has a row, and refunding that fills the card again. */
  function refundable(payments) {
    return payments.filter((row) => row.status === "succeeded" && row.mode !== "setup" && row.captured_cents > row.refunded_cents);
  }

  function isMoney(payment) {
    return payment.mode !== "gift" && payment.mode !== "credit";
  }

  function refundedOf(payments) {
    return sum(payments.filter((row) => row.failure_code !== "undo" && isMoney(row)), (row) => row.refunded_cents);
  }

  function refuseCancel(ctx, order, by) {
    if (order.status === "pending") Ops.stop("not_ready", "This order is not paid yet. Nothing was charged, and it closes by itself in a few minutes.");
    if (order.status === "expired") Ops.stop("not_allowed", "This order was never paid, so there is nothing to cancel.");
    if (order.status === "picked_up") Ops.stop("not_allowed", by === "shop" ? "This order was picked up. Refund the payment instead." : "This order was already picked up.");
    Ops.stop("not_allowed", "We have started on your order, so it can not be cancelled here. " + callUs(ctx));
  }

  async function cancelRow(ctx, tx, id, how) {
    await lockMoney(tx, id);
    await tx.lock(KITCHEN);
    const order = await tx.get("orders", id);
    if (order.status === "cancelled") return order;
    const isShop = how.by === "shop";
    const may = isShop ? ACTIVE.includes(order.status) : order.status === "received" && !order.started_at;
    if (!may) refuseCancel(ctx, order, how.by);
    const refund = how.refund !== false;
    const updated = await tx.update("orders", id, { status: "cancelled", cancelled_at: ctx.now(), cancel_reason: how.reason || null }, { status: order.status });
    if (!updated) Ops.stop("conflict");
    // Once the kitchen has started, the pieces are used.
    if (order.status === "received") await tx.giveStock(stockOfOrder(ctx, order));
    if (refund) await Ops.value.giveBack(ctx, tx, { order_id: id });
    await dropQueued(tx, id, ["order_late", "order_ready"]);
    // The sweep reads this row to know whether money still has to go back (see sweepRefunds).
    await Ops.audit(ctx, tx, "order.cancelled", id, { by: how.by, refund });

    const payments = await tx.find("payments", { order_id: id });
    const back = refundedOf(payments) + (refund ? sum(refundable(payments).filter(isMoney), (row) => row.captured_cents - row.refunded_cents) : 0);
    await Ops.say(ctx, tx, "order_cancelled", { order_id: id }, { once: "order_cancelled:" + id, data: { cents: back, reason: isShop ? "shop_cancelled" : null } });
    if (!isShop) await tellShop(ctx, tx, updated, refundable(payments));
    return updated;
  }

  async function tellShop(ctx, tx, order, payments) {
    const cash = sum(payments.filter((row) => row.mode === "cash" || row.mode === "reader"), (row) => row.captured_cents - row.refunded_cents);
    if (cash) await Ops.say(ctx, tx, "owner_alert", { order_id: order.id }, { once: "owner_alert:give_back_cash:" + order.id, data: { what: "give_back_cash", cents: cash } });
    await Ops.say(ctx, tx, "owner_alert", { order_id: order.id }, { once: "owner_alert:order_cancel:" + order.id, data: { what: "order_cancel" } });
  }

  async function wasKept(store, orderId) {
    const rows = await store.find("audit", { target: orderId, action: "order.cancelled" }, { limit: 1 });
    return !!(rows[0] && rows[0].detail && rows[0].detail.refund === false);
  }

  const BACK = "order_cancelled"; // the reason on the refund rows

  /* Sends back what a cancelled order still has, and says how many payments that was. Safe at the same time as
     anything else: ops-pay.js never gives back more than was paid, and if someone else is giving it back now, that is
     just as good. onlyNew: leave a payment alone that this was tried for before. */
  async function giveMoneyBack(ctx, order, onlyNew) {
    if (await wasKept(ctx.store, order.id)) return 0;
    let count = 0;
    for (const payment of refundable(await Ops.pay.forSubject(ctx.store, { order_id: order.id }))) {
      if (onlyNew && (await ctx.store.find("refunds", { payment_id: payment.id, reason: BACK }, { limit: 1 })).length) continue;
      try {
        await Ops.pay.refund(ctx, payment.id, payment.captured_cents - payment.refunded_cents, BACK);
        count += 1;
      } catch (err) {
        if (!err || !err.coreStop) throw err;
      }
    }
    return count;
  }

  /* how: { by: "client" | "shop", refund: true | false, reason }. A customer's own cancellation is always refunded. */
  async function cancel(ctx, row, how) {
    const plan = { by: how.by === "shop" ? "shop" : "client", refund: how.by === "shop" ? how.refund !== false : true, reason: how.reason };
    const order = await ctx.store.tx((tx) => cancelRow(ctx, tx, row.id, plan));
    await giveMoneyBack(ctx, order);
    return { order, refundedCents: refundedOf(await Ops.pay.forSubject(ctx.store, { order_id: order.id })) };
  }

  /* ---------- the customer's operations ---------- */

  /* The line as everyone may see it. A shop can have both: lanes for who stands there, numbers for what was ordered. */
  function lineNow(ctx, state) {
    const lanes = lanesOf(ctx).length ? Engine.line(ctx.config, state, ctx.now()) : null;
    const numbers = !lanes || ctx.config.order ? Engine.line(Object.assign({}, ctx.config, { queue: null }), state, ctx.now()) : null;
    // The engine counts up to the time the kitchen could have it. When that pickup time is full, the promise is a later
    // one, and the orders in between are made first as well.
    if (numbers && given(numbers.readyAt)) numbers.ahead = countAhead(ctx, state.orders, numbers.readyAt, null);
    return Object.assign({}, numbers, lanes, pauseTold(state.live_queue));
  }

  /* The engine counts the next number from the orders it sees. The counter knows it better: cancelled orders had one too. */
  async function lineFor(ctx) {
    const state = await stateNow(ctx, ctx.store);
    const counter = await ctx.store.get("counters", "order:" + dateOf(ctx, ctx.now()));
    state.next_number = numberOf(ctx, (counter ? counter.value : 0) + 1);
    return { state, line: lineNow(ctx, state) };
  }

  async function catalogOp(ctx) {
    const now = await lineFor(ctx);
    const stock = await publicShelf(ctx, ctx.store, now.state.stock);
    return { shop: Engine.publicConfig(ctx.config), stock, line: now.line, pay: ctx.gateway.public() };
  }

  async function queueOp(ctx) {
    return (await lineFor(ctx)).line;
  }

  /* When an order placed now would be ready, before anybody types a name. token: the order they are paying for. While it
     is unpaid it is left out, the way a booking does not stand in the way of its own move. */
  async function timesOp(ctx, args) {
    if (!ctx.config.order) Ops.stop("not_ready", "Online orders are not taken here.");
    const own = args.token ? await orderByToken(ctx, args.token) : null;
    const plan = await customerTime(ctx, ctx.store, args.lines, given(args.wanted) ? args.wanted : "asap", own && own.status === "pending" ? own : null);
    return { readyAt: plan.readyAt, earliest: plan.earliest, slots: plan.slots };
  }

  async function startOp(ctx, args) {
    const by = ctx.auth && ctx.auth.kind === "client" ? "client" : "public";
    const made = await make(ctx, args, { by, pay: "site" });
    return { order: await viewOf(ctx, made.order, by), quote: made.quote, payment: made.payment, token: made.token };
  }

  /* From when on orders count as before one that is due at this moment: from midnight, and in a kitchen open past
     midnight from the start of that evening. The same as in engine.line, so that the number a customer reads before they
     order is the one they read after. An order that nobody closed last night makes no one wait. */
  function countsFrom(ctx, at) {
    const date = dateOf(ctx, at);
    const evening = openingsOn(ctx, Engine.time.addDays(date, -1)).find((range) => range.start <= at && at < range.end);
    return Math.min(dayStart(ctx, date), evening ? evening.start : Infinity);
  }

  /* How many are made before an order that is due at this moment: see the top of this file. own: the order itself, or
     null for one that would be placed now and get the highest number. */
  function countAhead(ctx, orders, at, own) {
    const since = countsFrom(ctx, at);
    const isBefore = (row) => row.pickup_at < at || (row.pickup_at === at && (!own || (row.day === own.day && row.number < own.number)));
    return orders.filter((row) => ["received", "making"].includes(row.status) && row.pickup_at >= since && isBefore(row)).length;
  }

  /* Where this order stands: how many are made before it, and when it is ready. */
  async function placeOf(ctx, order) {
    if (!ACTIVE.includes(order.status)) return null;
    const readyAt = order.ready_at || order.pickup_at;
    if (order.status === "ready") return { ahead: 0, readyAt };
    const others = await ctx.store.find("orders", { status: { in: ["received", "making"] }, pickup_at: { gte: countsFrom(ctx, order.pickup_at), lte: order.pickup_at } });
    return { ahead: countAhead(ctx, others, order.pickup_at, order), readyAt };
  }

  async function orderByToken(ctx, token) {
    const order = await Ops.byToken(ctx, ctx.store, "order", token);
    if (!order) Ops.stop("not_found", "We could not find that order.");
    return order;
  }

  async function getOp(ctx, args) {
    const order = await orderByToken(ctx, args.token);
    return {
      order: await viewOf(ctx, order, "public"), line: await placeOf(ctx, order),
      can: { cancel: order.status === "received" && !order.started_at }
    };
  }

  const GIVEN_UP = {
    gone: "Nothing was charged, and nothing is kept for you any more.",
    paid: "This order was not kept. What you paid goes back to you.",
    stands: "Your payment went through before this was given up, so your order stands. You can cancel it until we start on it.",
    bank: "Your bank is still looking at this payment, so it can not be stopped now. We will let you know when it is done."
  };

  /* Somebody went back from the payment step. That is no cancellation: Ops.giveUp ends the order as if its minutes had
     run out, and the money, if it was faster, makes the order stand. Null: it was paid once and is cancelled by now. */
  async function letGo(ctx, row) {
    const done = row.status === "pending" ? await Ops.giveUp(ctx, { order_id: row.id }) : { row, state: row.status === "expired" ? "gone" : "stands" };
    if (done.row.status === "cancelled") return null;
    if (done.state !== "gone") return { order: done.row, refundedCents: 0, message: GIVEN_UP[done.state] };
    // Paid after its minutes ran out, when what it was for was gone.
    const late = (await Ops.pay.forSubject(ctx.store, { order_id: row.id })).filter((payment) => isMoney(payment) && payment.captured_cents > 0);
    return { order: done.row, refundedCents: sum(late, (payment) => payment.refunded_cents), message: late.length ? GIVEN_UP.paid : GIVEN_UP.gone };
  }

  async function cancelOp(ctx, args) {
    const row = await orderByToken(ctx, args.token);
    // unpaid: pressed at the payment step. What was paid a second ago must not be cancelled by that.
    const gone = args.unpaid === true || ["pending", "expired"].includes(row.status) ? await letGo(ctx, row) : null;
    const done = gone || (await cancel(ctx, row, { by: "client", refund: true }));
    return { order: await viewOf(ctx, done.order, "public"), refundedCents: done.refundedCents, message: done.message || null };
  }

  /* ---------- tell me when it is back ---------- */

  function isBack(stock, item) {
    return [item.id, item.pool].every((id) => !id || leftIn(stock, id) !== 0);
  }

  function isSoldOn(item, date) {
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    const span = item.dates || {};
    return (!item.days || item.days.includes(dow)) && (!span.from || span.from <= date) && (!span.until || date <= span.until);
  }

  /* The kitchen is still open at some time of this date, and the item is sold then. */
  function canBeBackOn(ctx, item, date) {
    return isSoldOn(item, date) && openingsOn(ctx, date).some((range) => range.end > ctx.now());
  }

  /* The day somebody waits for: today, or after closing and for something not sold today the next day it can be had. */
  function waitDay(ctx, item) {
    const today = dateOf(ctx, ctx.now());
    for (let ahead = 0; ahead <= 7; ahead += 1) {
      const date = Engine.time.addDays(today, ahead);
      if (canBeBackOn(ctx, item, date)) return date;
    }
    return today;
  }

  /* Who to tell. A name is nice to have; what the message goes to is not: an email address, or a phone when the shop
     sends texts. */
  function waiterOf(ctx, args) {
    const signedIn = ctx.auth && ctx.auth.kind === "client" ? ctx.auth.client : null;
    const from = args.client || signedIn || {};
    const person = { name: from.name || null, email: from.email || null, phone: from.phone || null };
    if (args.client && args.client.lang) person.lang = args.client.lang;
    if (person.email || (person.phone && ctx.config.texts === true)) return person;
    return Ops.stop("bad_request", ctx.config.texts === true ? "Please give an email address or a phone number, so that we can tell you."
      : "Please give an email address, so that we can tell you.", "client.email");
  }

  /* One message, that day, when a sold-out item can be ordered again. Asking twice is asking once. */
  async function stockWaitOp(ctx, args) {
    const item = itemOf(ctx, args.id);
    if (!item || item.hidden || item.sell === false) Ops.stop("not_found", "We could not find that.", "id");
    const known = await Ops.idem(ctx, ctx.store, "waits", args.idem, args);
    if (known.row) return Ops.ok();
    const person = waiterOf(ctx, args);
    const id = ctx.id("wt");
    const token = await Ops.token(ctx, "wait", { id, link_v: 1 });
    await ctx.store.tx(async (tx) => {
      if (isBack((await Ops.state(ctx, tx, {})).stock, item)) Ops.stop("not_allowed", item.name + " is not sold out. You can order it now.", "id");
      const client = await Ops.client(ctx, tx, person, {});
      const day = waitDay(ctx, item);
      const same = await tx.find("waits", { kind: "stock", client_id: client.id, day, status: "waiting" });
      if (same.some((row) => row.lines[0].id === item.id)) return;
      if (same.length >= MAX_STOCK_WAITS) Ops.stop("rate_limited", "You are already waiting for " + MAX_STOCK_WAITS + " things that day.");
      await tx.insert("waits", { id, kind: "stock", client_id: client.id, contact: person, lines: [{ id: item.id, name: item.name, qty: 1 }], day, token_hash: token.hash, idem: known.hash, idem_args: known.argsHash });
    });
    return Ops.ok();
  }

  /* Tells who has waited longest first, and not more people than there are pieces. Runs when staff change the count,
     and in the sweep for what comes back by itself. ops-book.js closes the waits of days that have passed. */
  async function tellStockBack(ctx) {
    const today = dateOf(ctx, ctx.now());
    const mine = { kind: "stock", day: today, sample: false };
    const rows = await ctx.store.find("waits", Object.assign({ status: "waiting" }, mine), { order: "created_at", limit: 200 });
    if (!rows.length) return 0;
    const state = await Ops.state(ctx, ctx.store, {});
    const lately = await ctx.store.find("waits", Object.assign({ status: "told", told_at: { gt: ctx.now() - STOCK_TURN } }, mine));
    let count = 0;
    // What is counted after closing is for tomorrow, and nobody hears about it in the middle of the night: only from
    // the first opening of the day to the last closing is "back today" true and of use.
    if (!openingsOn(ctx, today).some((range) => range.start <= ctx.now())) return 0;
    for (const item of ctx.config.items.filter((one) => isBack(state.stock, one) && canBeBackOn(ctx, one, today))) {
      const isFor = (row) => row.lines[0].id === item.id;
      const lefts = [item.id, item.pool].map((id) => (id ? leftIn(state.stock, id) : null)).filter(given);
      const places = Math.max(0, Math.min(200, ...lefts) - lately.filter(isFor).length);
      for (const row of rows.filter(isFor).slice(0, places)) count += (await tellOne(ctx, row, item)) ? 1 : 0;
    }
    return count;
  }

  function tellOne(ctx, row, item) {
    return ctx.store.tx(async (tx) => {
      if (!(await tx.update("waits", row.id, { status: "told", told_at: ctx.now() }, { status: "waiting" }))) return false;
      const to = { email: row.contact.email || null, phone: row.contact.phone || null };
      await Ops.say(ctx, tx, "stock_back", { client_id: row.client_id }, { to, once: "stock_back:" + row.id, data: { wait_id: row.id, service: item.id } });
      return true;
    });
  }

  const START_ARGS = {
    lines: "lines", pickup: "json:40?", client: "person?", tipCents: "cents:0:5000000?", tipPercent: "int:0:100?",
    code: "code?", giftCode: "code?", note: "text:500?", expectCents: "cents:0:5000000?", idem: "uuid"
  };

  Ops.register({
    "catalog.get": { who: "public", args: {}, run: catalogOp },
    "queue.get": { who: "public", args: {}, run: queueOp },
    "order.times": { who: "public", limit: "read", args: { lines: "lines", wanted: "json:40?", token: "token?" }, run: timesOp },
    "order.start": { who: "public", limit: "start", writes: true, args: START_ARGS, run: startOp },
    "stock.wait": { who: "public", limit: "start", writes: true, args: { id: "id", "client?": { name: "name?", email: "email?", phone: "phone?", lang: "lang?" }, idem: "uuid" }, run: stockWaitOp },
    "order.get": { who: "public", limit: "token", args: { token: "token" }, run: getOp },
    "order.cancel": { who: "public", limit: "token", writes: true, args: { token: "token", unpaid: "bool?" }, run: cancelOp }
  });

  /* ---------- the counter: orders ---------- */

  async function paymentsByOrder(ctx, orders) {
    const byId = new Map(orders.map((order) => [order.id, []]));
    if (orders.length) {
      for (const row of await ctx.store.find("payments", { order_id: { in: Array.from(byId.keys()) } }, { order: "created_at" })) byId.get(row.order_id).push(row);
    }
    return byId;
  }

  /* The orders of one day. Today also has what is open from around midnight: last night's orders nobody picked up
     yet, and those due just after twelve, which are made before it. */
  async function ordersOf(ctx, date) {
    const rows = await ctx.store.find("orders", { day: date, status: { in: STEPS.concat(["cancelled"]) } });
    if (date !== dateOf(ctx, ctx.now())) return rows;
    const near = await ctx.store.find("orders", { status: { in: ACTIVE }, pickup_at: { gte: ctx.now() - DAY, lte: ctx.now() + EARLY_LOOK } });
    return rows.concat(near.filter((row) => row.day !== date));
  }

  function inOrder(a, b) {
    return a.pickupAt - b.pickupAt || a.number - b.number;
  }

  /* An order for a time that is still far off waits in "later". One for as soon as possible is always for now. */
  function groupOf(ctx, view) {
    if (view.status === "received") return !view.asap && view.startBy > ctx.now() ? "later" : "received";
    return view.status === "picked_up" ? "done" : view.status;
  }

  async function ordersOp(ctx, args) {
    const date = args.date || dateOf(ctx, ctx.now());
    const orders = await ordersOf(ctx, date);
    const payments = await paymentsByOrder(ctx, orders);
    const out = { date, later: [], received: [], making: [], ready: [], done: [], cancelled: [] };
    for (const order of orders) {
      const view = kitchenView(ctx, order, payments.get(order.id));
      out[groupOf(ctx, view)].push(view);
    }
    for (const name of ["later", "received", "making", "ready"]) out[name].sort(inOrder);
    out.done.sort((a, b) => b.doneAt - a.doneAt);
    out.cancelled.sort((a, b) => b.cancelledAt - a.cancelledAt);
    return out;
  }

  async function newOp(ctx, args) {
    if (!args.client) Ops.stop("bad_request", "Please give a name.", "client.name");
    const made = await make(ctx, args, { by: "staff", pay: args.pay });
    const payments = await Ops.pay.forSubject(ctx.store, { order_id: made.order.id });
    return { order: kitchenView(ctx, made.order, payments), quote: made.quote, payment: null, token: made.token, link: made.link };
  }

  /* What changes on the row with each step, forward or back. */
  function stepPatch(ctx, from, to) {
    const isBack = STEPS.indexOf(to) < STEPS.indexOf(from);
    const patch = { status: to };
    if (to === "making") Object.assign(patch, isBack ? { ready_at: null } : { started_at: ctx.now() });
    if (to === "ready") Object.assign(patch, isBack ? { done_at: null } : { ready_at: ctx.now() });
    if (to === "received") patch.started_at = null;
    if (to === "picked_up") patch.done_at = ctx.now();
    return patch;
  }

  /* "Your order is ready" goes out once. A mistap that is undone before it was sent takes it back, and so does a
     customer who has the order in hand by then. */
  async function readyMessage(ctx, tx, order, from) {
    if (order.status === "ready" || order.status === "picked_up") await dropQueued(tx, order.id, ["order_late"]);
    if (order.status === "picked_up" || from === "ready") await dropQueued(tx, order.id, ["order_ready"]);
    if (order.status === "ready" && from === "making") await Ops.say(ctx, tx, "order_ready", { order_id: order.id }, { once: "order_ready:" + order.id, sendAfter: ctx.now() + UNDO_TIME });
  }

  /* What is still to pay, taken at the counter. */
  async function payAtCounter(ctx, tx, order, mode, expectCents) {
    const cents = stillDue(order, await tx.find("payments", { order_id: order.id }));
    const payments = await tx.find("payments", { order_id: order.id, status: "succeeded" });
    if (!cents) {
      // The same button pressed twice, or paid by link a moment ago. In the second case the person at the counter may
      // have taken the money already and has to hear it.
      const again = payments.some((row) => row.mode === mode && row.amount_cents === expectCents);
      if (expectCents && !again) Ops.stop("conflict", "This order is already paid. Nothing more is owed.", "expectCents", { cents: 0 });
      return;
    }
    checkSeen(ctx, expectCents, cents);
    const tipLeft = Math.max(0, ((order.quote || {}).tipCents || 0) - sum(payments, (row) => row.tip_cents));
    const payment = await Ops.pay.record(ctx, tx, { kind: "order", mode, amountCents: cents, tipCents: Math.min(tipLeft, cents), order_id: order.id });
    await Ops.say(ctx, tx, "receipt", { payment_id: payment.id, order_id: order.id }, { once: "receipt:" + payment.id, data: { cents, tipCents: payment.tip_cents, reason: "order" } });
  }

  async function moveOrder(ctx, tx, args) {
    await lockMoney(tx, args.id);
    const order = await tx.get("orders", args.id);
    // An order nobody paid for does not exist for the kitchen.
    if (!order || ["pending", "expired"].includes(order.status)) Ops.stop("not_found", "We could not find that order.");
    if (order.status === "cancelled") Ops.stop("conflict", "This order was cancelled.");
    const away = STEPS.indexOf(args.status) - STEPS.indexOf(order.status);
    if (Math.abs(away) > 1) Ops.stop("conflict", "An order moves one step at a time. This one is at \"" + order.status.replace("_", " ") + "\" now.", "status");
    if (args.pay) await payAtCounter(ctx, tx, order, args.pay, args.expectCents);
    if (away === 0) return order; // the button was pressed twice, or it was only paid
    if (args.status === "picked_up") {
      const due = stillDue(order, await tx.find("payments", { order_id: order.id }));
      if (due) Ops.stop("conflict", show(ctx, due) + " is still to pay. Take the payment first.", "pay", { dueCents: due });
    }
    const updated = await tx.update("orders", order.id, stepPatch(ctx, order.status, args.status), { status: order.status });
    if (!updated) Ops.stop("conflict");
    await readyMessage(ctx, tx, updated, order.status);
    return updated;
  }

  async function statusOp(ctx, args) {
    const order = await ctx.store.tx((tx) => moveOrder(ctx, tx, args));
    return { order: kitchenView(ctx, order, await Ops.pay.forSubject(ctx.store, { order_id: order.id })) };
  }

  async function orderById(ctx, store, id) {
    const order = await store.get("orders", id);
    if (!order) Ops.stop("not_found", "We could not find that order.");
    return order;
  }

  /* One order with everything about it. One that was never paid is only for the owner to look at. */
  async function oneOp(ctx, args) {
    const order = await orderById(ctx, ctx.store, args.id);
    const isOwner = ctx.auth.staff && ctx.auth.staff.role === "owner";
    if (["pending", "expired"].includes(order.status) && !isOwner) Ops.stop("not_found", "We could not find that order.");
    const payments = await Ops.pay.forSubject(ctx.store, { order_id: order.id });
    const onTablet = isStation(ctx);
    const client = order.client_id && !onTablet ? await ctx.store.get("clients", order.client_id) : null;
    const paymentView = (row) => (onTablet ? Object.assign(Ops.view.payment(row, "public"), { card: null }) : Ops.view.payment(row, "staff"));
    return {
      order: kitchenView(ctx, order, payments), client: client ? Ops.view.client(client, "staff") : null,
      payments: payments.map(paymentView), timeline: await timelineOf(ctx, order, payments)
    };
  }

  const PAID_BY = { cash: "in cash", reader: "with the card reader", gift: "with a gift card" };

  /* What happened, in plain words, made from the rows: [{ at, kind, text, by }]. */
  async function timelineOf(ctx, order, payments) {
    const people = new Map((await ctx.store.find("staff")).map((person) => [person.id, person.name]));
    const marks = await ctx.store.find("audit", { target: order.id }, { order: "created_at" });
    const refunds = payments.length ? await ctx.store.find("refunds", { payment_id: { in: payments.map((row) => row.id) } }) : [];
    const events = [];
    const add = (at, kind, text, by) => { if (at) events.push({ at, kind, text, by: people.get(by) || null }); };
    add(order.created_at, "ordered", order.source === "site" ? "Ordered on the website" : "Ordered at the counter or by phone");
    for (const row of payments.filter((one) => one.status === "succeeded")) {
      add(row.settled_at || row.created_at, "paid", "Paid " + show(ctx, row.captured_cents) + " " + (PAID_BY[row.mode] || "by card"), row.by_staff);
    }
    for (const row of refunds.filter((one) => one.status !== "failed")) {
      add(row.created_at, "refunded", "Refunded " + show(ctx, row.amount_cents) + (row.status === "pending" ? ", on its way" : ""), row.by_staff);
    }
    add(order.started_at, "making", "Started");
    for (const mark of marks.filter((one) => one.action === "order.late")) {
      add(mark.created_at, "late", "Moved to " + Engine.time.label(mark.detail.to, ctx.config.tz, ctx.config.locale, "time"), mark.staff_id);
    }
    add(order.ready_at, "ready", "Ready");
    add(order.done_at, "picked_up", "Picked up");
    const ended = marks.find((mark) => mark.action === "order.cancelled");
    const who = ended && ended.detail.by === "client" ? "Cancelled by the customer" : "Cancelled by the shop";
    add(order.cancelled_at, "cancelled", who + (order.cancel_reason ? ": " + order.cancel_reason : ""), ended && ended.staff_id);
    return events.sort((a, b) => a.at - b.at);
  }

  /* Later than promised. Counted from the promise, or from now when that has passed already. from: the time the person
     saw, so that a second tap does not add the minutes twice. */
  async function moveTime(ctx, tx, args) {
    const order = await orderById(ctx, tx, args.id);
    if (!["received", "making"].includes(order.status)) Ops.stop("conflict", "Only an order that is still being made can get a new time.");
    if (given(args.from) && args.from !== order.pickup_at) Ops.stop("conflict", "The time of this order was changed a moment ago. Look again.", "from", { pickupAt: order.pickup_at });
    const to = Math.max(order.pickup_at, Math.ceil(ctx.now() / MINUTE) * MINUTE) + args.minutes * MINUTE;
    const updated = await tx.update("orders", order.id, { pickup_at: to }, { status: order.status, pickup_at: order.pickup_at });
    if (!updated) Ops.stop("conflict");
    await Ops.audit(ctx, tx, "order.late", order.id, { from: order.pickup_at, to });
    // Two changes in a row make one message, with the last time.
    await dropQueued(tx, order.id, ["order_late"]);
    await Ops.say(ctx, tx, "order_late", { order_id: order.id }, { once: "order_late:" + order.id + ":" + to, sendAfter: ctx.now() + UNDO_TIME });
    return updated;
  }

  async function timeOp(ctx, args) {
    const order = await ctx.store.tx(async (tx) => {
      await tx.lock(KITCHEN);
      return moveTime(ctx, tx, args);
    });
    return { order: kitchenView(ctx, order, await Ops.pay.forSubject(ctx.store, { order_id: order.id })) };
  }

  /* A number for someone who orders at the counter by word of mouth, from the same row of numbers. */
  async function numberOp(ctx) {
    const day = dateOf(ctx, ctx.now());
    return { number: numberOf(ctx, await ctx.store.next("order:" + day)), day };
  }

  async function ownerCancelOp(ctx, args) {
    const row = await orderById(ctx, ctx.store, args.id);
    if (args.refund !== false && given(args.expectCents)) {
      const cents = sum(refundable(await Ops.pay.forSubject(ctx.store, { order_id: row.id })).filter(isMoney), (one) => one.captured_cents - one.refunded_cents);
      if (row.status !== "cancelled" && cents !== args.expectCents) Ops.stop("conflict", "The refund would be " + show(ctx, cents) + " now. Please check and try again.", "expectCents", { cents });
    }
    const done = await cancel(ctx, row, { by: "shop", refund: args.refund !== false, reason: args.reason });
    const payments = await Ops.pay.forSubject(ctx.store, { order_id: row.id });
    return { order: kitchenView(ctx, done.order, payments), refundedCents: done.refundedCents };
  }

  /* ---------- the counter: stock ---------- */

  /* Every item, pool and choice, the counted ones first. What is not counted is in the list too: any dish can run out,
     and this is where it is marked. */
  async function stockOp(ctx) {
    const state = await Ops.state(ctx, ctx.store, {});
    const sold = await soldToday(ctx);
    const used = new Set([].concat(...ctx.config.items.map((item) => item.options.concat(...item.groups.map((group) => group.options)))));
    const options = ctx.config.options.filter((option) => used.has(option.id)).map((option) => Object.assign({}, option, { id: OPTION + option.id }));
    const rows = ctx.config.items.map((item) => stockView(state.stock, item, "item", sold))
      .concat(ctx.config.pools.map((pool) => stockView(state.stock, pool, "pool", sold)), options.map((option) => stockView(state.stock, option, "option", sold)));
    for (const row of rows) {
      if (row.kind === "pool") row.items = ctx.config.items.filter((item) => item.pool === row.id).map((item) => item.id);
    }
    return { items: rows.filter((row) => row.counted).concat(rows.filter((row) => !row.counted)) };
  }

  function stockView(stock, thing, kind, sold) {
    const row = stock[thing.id] || null;
    return {
      id: thing.id, kind, name: thing.name, group: thing.group || null, pool: thing.pool || null,
      counted: !!row || given(thing.stock), left: row ? row.left : null, soldOut: !!row && (row.sold_out || row.left === 0),
      nextAt: row ? row.next_at : null, soldToday: sold.get(thing.id) || 0
    };
  }

  /* Pieces in today's orders that are paid or being made. */
  async function soldToday(ctx) {
    const orders = await ctx.store.find("orders", { day: dateOf(ctx, ctx.now()), status: { in: STEPS } });
    const totals = new Map();
    for (const order of orders) {
      for (const line of stockLines(ctx, order.lines)) totals.set(line.id, (totals.get(line.id) || 0) + line.qty);
    }
    return totals;
  }

  function stockPatch(ctx, args) {
    const patch = {};
    if (args.left !== undefined) patch.left = args.left; // null: stop counting
    if (given(args.soldOut)) patch.sold_out = args.soldOut;
    if (args.nextAt !== undefined) {
      if (given(args.nextAt) && args.nextAt <= ctx.now()) Ops.stop("bad_request", "Pick a time that is still to come.", "nextAt");
      patch.next_at = args.nextAt;
    }
    if (!Object.keys(patch).length) Ops.stop("bad_request", "Say how many there are, that it is sold out, or when there is more.", "left");
    // A new count means it is on the shelf again.
    if (args.left > 0 && !given(args.soldOut)) {
      patch.sold_out = false;
      if (args.nextAt === undefined) patch.next_at = null;
    }
    return patch;
  }

  async function stockSetOp(ctx, args) {
    const id = args.id;
    if (!countedThing(ctx, id)) Ops.stop("not_found", "There is nothing to count by that name.", "id");
    const patch = stockPatch(ctx, args);
    await ctx.store.tx(async (tx) => {
      await tx.lock(KITCHEN); // an order that is being made now is counted before or after, never over it
      const row = await tx.update("stock", id, patch);
      if (!row) await tx.insert("stock", Object.assign({ id }, patch));
    });
    await tellStockBack(ctx); // whoever asked hears it now, not at the next sweep
    return { item: (await stockOp(ctx)).items.find((row) => row.id === id) };
  }

  /* ---------- the live line ---------- */

  function lanesOf(ctx) {
    return (ctx.config.queue && ctx.config.queue.lanes) || [];
  }

  function blankQueue(queue) {
    return Object.assign({ paused: false, reason: null, until: null, addMinutes: 0, entries: [] }, queue);
  }

  async function readQueue(store, ctx) {
    const shop = await store.get("shops", ctx.shopId);
    return { shop, queue: blankQueue(shop && shop.live_queue) };
  }

  /* Reads, changes and saves the line, one at a time. fn gets the queue and gives back the new one, or null to
     leave it as it is. */
  async function changeQueue(ctx, tx, fn) {
    await tx.lock(LINE);
    const now = await readQueue(tx, ctx);
    const next = fn(now.queue);
    if (!next) return now.queue;
    next.updatedAt = ctx.now();
    if (now.shop) await tx.update("shops", ctx.shopId, { live_queue: next });
    else await tx.insert("shops", { id: ctx.shopId, live_queue: next });
    return next;
  }

  function isWaiting(entry) {
    return entry.status === "in_line" || entry.status === "working";
  }

  /* Anything a place in the line can be for: a wash, a service, or what a pass or a pack stands for. */
  function soldThing(ctx, id) {
    const config = ctx.config;
    return config.items.concat(config.services, config.plans, config.packs).find((thing) => thing.id === id) || null;
  }

  /* Puts a car at the end of a lane. Call it inside a transaction. id: a name of its own, so that the same
     request sent twice adds one. */
  async function addEntry(ctx, tx, want) {
    const lanes = lanesOf(ctx);
    const lane = want.lane ? lanes.find((one) => one.id === want.lane) : lanes[0];
    if (!lanes.length) Ops.stop("not_allowed", "This shop has no live line.");
    if (!lane) Ops.stop("bad_request", "Pick one of the lanes.", "lane");
    let entry = null;
    await changeQueue(ctx, tx, (queue) => {
      entry = queue.entries.find((one) => want.id && one.id === want.id) || null;
      if (entry) return null;
      if (queue.entries.length >= MAX_ENTRIES) Ops.stop("conflict", "The line is full. Remove the ones that are gone first.");
      entry = {
        id: want.id || ctx.id("ln"), lane: lane.id, itemId: soldThing(ctx, want.itemId) ? want.itemId : null, label: want.label || null,
        status: "in_line", at: ctx.now(), startedAt: null, readyAt: null, voucherId: want.voucherId || null, note: want.note || null
      };
      return Object.assign({}, queue, { entries: queue.entries.concat([entry]) });
    });
    return entry;
  }

  function add(ctx, tx, want) {
    return addEntry(ctx, tx, { lane: want.lane, itemId: want.itemId, label: want.label, voucherId: want.voucherId, note: want.note });
  }

  /* Cars before this one in its lane, and what that means in minutes. */
  function waitOf(ctx, queue, entry) {
    if (entry.status !== "in_line") return { ahead: 0, waitMinutes: 0 };
    const before = queue.entries.slice(0, queue.entries.indexOf(entry)).filter((one) => one.lane === entry.lane && isWaiting(one)).length;
    return { ahead: before, waitMinutes: before * (ctx.config.queue ? ctx.config.queue.perItemMinutes : 0) };
  }

  /* The place of whoever holds a pass. Never the label, the note or the voucher. */
  function place(ctx, liveQueue, voucherId) {
    const queue = blankQueue(liveQueue);
    if (!voucherId) return null;
    const own = queue.entries.filter((entry) => entry.voucherId === voucherId);
    const entry = own.find(isWaiting) || own[own.length - 1];
    if (!entry) return null;
    const wait = waitOf(ctx, queue, entry);
    return { status: entry.status, lane: entry.lane, ahead: wait.ahead, waitMinutes: wait.waitMinutes };
  }

  const CALM = { paused: false, reason: null, until: null, addMinutes: 0 };

  /* A pause or a busy hour that was given an end, and the end has come. */
  function isOverdue(queue, now) {
    return given(queue.until) && queue.until <= now;
  }

  /* The whole line, for the console. */
  function queueView(ctx, queue) {
    const now = inForce(queue, ctx.now());
    const line = Engine.line(ctx.config, { live_queue: now }, ctx.now());
    return {
      lanes: line.lanes || [], paused: now.paused, reason: pauseTold(now).reason, until: now.until, addMinutes: now.addMinutes, updatedAt: queue.updatedAt || null,
      entries: queue.entries.map((entry) => {
        const thing = soldThing(ctx, entry.itemId);
        const lane = lanesOf(ctx).find((one) => one.id === entry.lane);
        return Object.assign({}, entry, { laneName: lane ? lane.name : null, itemName: thing ? thing.name : null }, waitOf(ctx, queue, entry));
      })
    };
  }

  async function adminQueueOp(ctx) {
    return queueView(ctx, (await readQueue(ctx.store, ctx)).queue);
  }

  async function queueAddOp(ctx, args) {
    if (args.itemId && !soldThing(ctx, args.itemId)) Ops.stop("bad_request", "Pick what the car is here for.", "itemId");
    const id = args.idem ? "ln_" + (await ctx.hash("line|" + args.idem)).slice(0, 20) : null;
    const entry = await ctx.store.tx((tx) => addEntry(ctx, tx, Object.assign({}, args, { id })));
    const view = await adminQueueOp(ctx);
    return Object.assign({ entry: view.entries.find((one) => one.id === entry.id) || null }, view);
  }

  const LINE_STEPS = ["in_line", "working", "ready"];

  function stepEntry(ctx, entry, status) {
    const away = LINE_STEPS.indexOf(status) - LINE_STEPS.indexOf(entry.status);
    if (Math.abs(away) > 1) Ops.stop("conflict", "A car moves one step at a time.", "status");
    const patch = { status };
    if (status === "in_line") patch.startedAt = null;
    if (status === "working" && away === 1) patch.startedAt = ctx.now();
    patch.readyAt = status === "ready" ? entry.readyAt || ctx.now() : null;
    return Object.assign({}, entry, patch);
  }

  /* Changes one entry. fn gives back the new one, or null to take it out. */
  async function changeEntry(ctx, id, fn) {
    const queue = await ctx.store.tx((tx) => changeQueue(ctx, tx, (now) => {
      const at = now.entries.findIndex((entry) => entry.id === id);
      if (at === -1) Ops.stop("not_found", "That one is not in the line any more.");
      const changed = fn(now.entries[at]);
      const entries = now.entries.slice();
      entries.splice(at, 1, ...(changed ? [changed] : []));
      return Object.assign({}, now, { entries });
    }));
    return queueView(ctx, queue);
  }

  function queueStepOp(ctx, args) {
    return changeEntry(ctx, args.id, (entry) => stepEntry(ctx, entry, args.status));
  }

  function queueRemoveOp(ctx, args) {
    return changeEntry(ctx, args.id, () => null);
  }

  /* Stops online orders too: engine.pickup reads the same fields. on: false with addMinutes is a busy hour: open, but
     every new order takes that much longer. minutes says how long either lasts. reason is for everyone to read ("The oven
     is down"), so the console shows it back the way it will be read. */
  async function pauseOp(ctx, args) {
    const addMinutes = args.on ? 0 : args.addMinutes || 0;
    const until = (args.on || addMinutes) && args.minutes ? ctx.now() + args.minutes * MINUTE : null;
    const next = { paused: args.on, reason: args.on ? oneLine(args.reason, REASON_LONG) : null, until, addMinutes };
    const queue = await ctx.store.tx((tx) => changeQueue(ctx, tx, (now) => Object.assign({}, now, next)));
    return queueView(ctx, queue);
  }

  // station: a tablet on the counter or the kitchen screen works with these. Cancelling sends money back, so it is not one of them.
  Ops.register({
    "admin.orders": { who: "staff", station: true, args: { date: "date?" }, run: ordersOp },
    "admin.order.new": { who: "staff", station: true, writes: true, args: Object.assign({ pay: "enum:none|cash|reader|link" }, START_ARGS), run: newOp },
    "admin.order.get": { who: "staff", station: true, args: { id: "id" }, run: oneOp },
    "admin.order.time": { who: "staff", station: true, writes: true, args: { id: "id", minutes: "int:1:240", from: "ms?" }, run: timeOp },
    "admin.order.number": { who: "staff", station: true, writes: true, args: {}, run: numberOp },
    "admin.order.status": { who: "staff", station: true, writes: true, args: { id: "id", status: "enum:received|making|ready|picked_up", pay: "enum:cash|reader?", expectCents: "cents:0:5000000?" }, run: statusOp },
    "admin.order.cancel": { who: "owner", writes: true, args: { id: "id", refund: "bool?", reason: "text:200?", expectCents: "cents:0:5000000?" }, run: ownerCancelOp },
    "admin.stock": { who: "staff", station: true, args: {}, run: stockOp },
    "admin.stock.set": { who: "staff", station: true, writes: true, args: { id: "id", left: "int:0:100000?", soldOut: "bool?", nextAt: "ms?" }, run: stockSetOp },
    "admin.queue": { who: "staff", station: true, args: {}, run: adminQueueOp },
    "admin.queue.add": { who: "staff", station: true, writes: true, args: { lane: "id?", itemId: "id?", label: "text:60?", note: "text:200?", idem: "uuid?" }, run: queueAddOp },
    "admin.queue.step": { who: "staff", station: true, writes: true, args: { id: "id", status: "enum:in_line|working|ready" }, run: queueStepOp },
    "admin.queue.remove": { who: "staff", station: true, writes: true, args: { id: "id" }, run: queueRemoveOp },
    "admin.queue.pause": { who: "staff", station: true, writes: true, args: { on: "bool", reason: "text:200?", minutes: "int:1:1440?", addMinutes: "int:0:240?" }, run: pauseOp }
  });

  /* ---------- the sweep ---------- */

  /* An order was cancelled, and then the page or the server stopped before the money went back. A refund that is
     written down is finished by ops-pay.js, and one the bank refused is told to the shop: trying that again every
     few minutes would only tell them again. */
  async function sweepRefunds(ctx) {
    const orders = await ctx.store.find("orders", { status: "cancelled", sample: false, cancelled_at: { gte: ctx.now() - 2 * DAY, lte: ctx.now() - MINUTE } }, { limit: 200 });
    let count = 0;
    for (const order of orders) count += await giveMoneyBack(ctx, order, true);
    return count;
  }

  function isOver(entry, now) {
    if (now - entry.at > ENTRY_LIFE) return true;
    return entry.status === "ready" && now - (entry.readyAt || entry.startedAt || entry.at) > READY_LIFE;
  }

  /* The queue without what is over, or null when there is nothing to do. */
  function tidied(queue, now) {
    const entries = queue.entries.filter((entry) => !isOver(entry, now));
    const ends = isOverdue(queue, now);
    if (entries.length === queue.entries.length && !ends) return null;
    return Object.assign({}, queue, { entries }, ends ? CALM : {});
  }

  async function sweepLine(ctx) {
    const seen = (await readQueue(ctx.store, ctx)).queue;
    if (!tidied(seen, ctx.now())) return 0; // most of the time: no lock, no write
    let count = 0;
    await ctx.store.tx((tx) => changeQueue(ctx, tx, (queue) => {
      const next = tidied(queue, ctx.now());
      count = next ? queue.entries.length - next.entries.length + (isOverdue(queue, ctx.now()) ? 1 : 0) : 0;
      return next;
    }));
    return count;
  }

  Ops.onSweep("order.refunds", 26, sweepRefunds);
  Ops.onSweep("line.tidy", 60, sweepLine);
  Ops.onSweep("stock.waits", 61, tellStockBack);

  Ops.order = { make, cancel };
  Ops.line = { add, place };
})(typeof globalThis !== "undefined" ? globalThis : this);
