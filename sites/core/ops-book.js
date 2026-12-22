/* Bookings, from the first free time to the visit (API.md section 9).

   The rules (prices, free times, fees) are in engine.js, and every cent moves
   through ops-pay.js. This file decides what is written down, and when.

   A booking made on the site
     1. make() checks what was typed, asks the engine for the quote, and in one
        transaction finds the client, takes the time, writes the booking as
        "pending" and starts the payment.
     2. The customer completes the payment step. ops-pay.js settles it and calls
        the paid hook here, which confirms the booking in the same transaction.
     3. Nobody pays: the sweep in ops-pay.js calls the expired hook here, and the
        time, the gift card money and the credits go back.

   What the other files call. "row" is a bookings row, never a view.

     await CoreOps.book.make(ctx, args, { by, pay, source, repeatOf, quiet, credits })
           -> { booking: row, quote, payment: handle or null, token, link, message }
           args: as book.start. For staff also zone, and clientId in place of client.
           by: "public" | "client" | "staff". pay: "site" | "none" | "link" | "cash" | "reader".
           by "staff": a name is enough. Without an email or a phone nobody is added to the client book, and
           client_id is null.
           link: { token, url, paymentId, amountCents } for pay "link" when something is due now, otherwise null.
           quiet: true sends no confirmation and no note to the shop (a row of repeats). Reminders are still queued.
           credits: 2 with useCredit: two visits paid with credits, or no booking at all (no_credit), also when
           somebody else takes the last ones at the same moment.
           idem may be left out at this level.
     await CoreOps.book.cancel(ctx, row, { by: "client" | "shop", fee: "policy" | "none", reason, check })
           -> { booking: row, outcome, link: { payment, token } or null, message }
           check(row, payments, outcome) is called right before anything changes, with everything as it is then. It may
           stop. Not called for a visit that is cancelled already.
     await CoreOps.book.move(ctx, row, slot, { by: "client" | "shop" })          -> { booking: row }
     await CoreOps.book.change(ctx, row, { lines, partySize }, { by: "client" | "shop", agreed })   -> { booking: row, quote, overpaidCents, step }
           by is "shop" when it is left out. A client may only change how many, and agrees when that costs more. step: the
           payment row of a hold that has to come first, or null. The booking is unchanged until then.
     await CoreOps.book.outcome(ctx, row, by)                                    -> engine.cancelOutcome (by "shop": free)
     await CoreOps.book.slots(ctx, { ...request, date, resourceId, each, all, except })     -> { date, slots, reason, message }
           except: a booking id, to leave out its own time. moving: the same from a page, by the link of the visit (for the
           desk its id). For a member of the staff the rules of the counter apply. message: only with reason "short_day".
     await CoreOps.book.forms(ctx, row)                                          -> [{ id, name, done }]
     CoreOps.book.can(ctx, row)                                                  -> { cancel, move, change, card }
     await CoreOps.book.waitSlots(ctx, wait)                                     -> [{ date, start, end, ... }]
           the free times for a row of "waits" now, on every day it still waits for, 100 at most.

   Two things kept inside the stored quote that no view shows
     quote.offer     a booking the shop made with a pay link: the terms the customer has not agreed to yet. Until they
                     pay (or add a card) the quote beside it has no fees and nothing marked as paid. Agreeing puts the
                     offer in its place.
     quote.outcome   what cancelling meant, kept so that asking again gives the same answer. On an expired booking: its
                     customer gave it up before it was paid.
     quote.change    more guests that wait for a second hold: { paymentId, lines, partySize, stake }. See askForMore.
     quote.toApply   the part of it that ops-pay.js carries out. neverOn: the shop called it off before it was paid, so
                     it is no visit the customer would look for. */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  const Engine = root.CoreEngine;
  if (!Ops || !Engine) throw new Error("ops-book.js: load engine.js and ops.js first");

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const MAX_PENDING = 2;                 // unfinished bookings one customer may have at a time (API.md section 9)
  const MAX_PENDING_IP = 5;              // and one address: customers share the shop's Wi-Fi
  const NEXT_DAYS = 14;                  // how far error.next looks
  const NEXT_COUNT = 3;
  const REMIND_BEFORE = 24 * HOUR;
  const REMIND_FROM = 26 * HOUR;         // a visit closer than this needs no reminder
  const HOLD_MARGIN = 12 * HOUR;         // a hold has to last this long past the start of the visit
  const HOLD_LIFE = 5 * DAY;             // the least a bank keeps one, when it does not say
  const DEFAULT_HOLD_LEAD = 72 * HOUR;
  const MIN_HOLD = 50;                   // cents: less than this can not be put on a card
  const MAX_MARKS = 40;                  // on a question that names its places
  const MAX_POINTS = 30;                 // on a picture the site draws itself
  const MARK_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
  const MAX_WAITS = 3;                   // places on the waiting list one customer may have at a time
  const MAX_WAIT_SPAN = 60;              // days one of them may reach
  const MAX_OPENINGS = 100;              // free times in one answer about several days
  const WAIT_TURN = 2 * HOUR;            // how long the first person told has before the next one hears of it
  const REF_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const STEP_KINDS = ["deposit", "prepay", "hold", "card_setup"];
  const COMING = ["confirmed", "arrived"];
  const OPEN_WAITS = ["waiting", "told"];
  // Messages that make no sense once a visit is cancelled. A pay link for it is closed, so its message goes too.
  const BEFORE_VISIT = ["booking_confirmed", "booking_moved", "booking_reminder", "booking_on_the_way", "booking_late", "booking_ready", "payment_link"];

  const SAY = {
    link: "This link does not work. Please open it again from the message we sent.",
    agree: "Please read the terms and agree to them before you book.",
    signInCredit: "Please sign in to use your visits.",
    fewCredits: "There are not enough prepaid visits left for this one.",
    signInCard: "Please sign in to use a saved card.",
    notHeld: "That time is not being kept any more. Nothing was charged. Please pick a time again.",
    pending: "You already have two bookings waiting to be finished. Finish one of them, or wait ten minutes.",
    pendingIp: "Too many bookings are waiting to be finished from this connection. Please wait ten minutes.",
    otherPrice: "That time has a different price, so it can not be moved there here. Please contact us and we will move it for you.",
    gaveUp: "Nothing was charged, and that time is not kept any more.",
    stands: "Your payment went through before this was given up, so your booking stands. You can cancel it here if you do not want it.",
    atBank: "Your bank is still looking at this payment, so it can not be stopped now. We will email you when it is done.",
    changeFits: "The new visit does not fit there: the time after it is taken. Move the booking first, or pick something shorter.",
    changePlaces: "There are not that many places left at that time.",
    changeTable: "There is no table free for that many people at that time.",
    paidMore: "That would cost less than you have paid already. Please contact us, so that we can change it and give the difference back."
  };

  /* ---------- small helpers ---------- */

  function given(value) {
    return value !== undefined && value !== null;
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function unique(list) {
    return Array.from(new Set(list));
  }

  function money(ctx, cents) {
    return Engine.money(cents, ctx.config);
  }

  function dateOf(ctx, ms) {
    return Engine.time.parts(ms, ctx.config.tz).date;
  }

  function serviceOf(config, id) {
    return config.index.services[id] || null;
  }

  function servicesOf(config, lines) {
    return unique((lines || []).map((line) => line.id)).map((id) => serviceOf(config, id)).filter(Boolean);
  }

  function daysBetween(from, to) {
    return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY);
  }

  /* The lock ops-pay.js takes for everything that touches the money of one booking. */
  function lockMoney(tx, bookingId) {
    return tx.lock("money:" + bookingId);
  }

  /* "24 hours", "14 days", the way the engine says it. */
  function hoursWords(hours) {
    const some = (count, word) => count + " " + word + (count === 1 ? "" : "s");
    if (hours < 48) return some(hours, "hour");
    const rest = hours % 24;
    return some(Math.floor(hours / 24), "day") + (rest ? " and " + some(rest, "hour") : "");
  }

  /* An engine refusal, as the answer of an operation. */
  function stopWith(error) {
    Ops.stop(error.code, error.message, error.field);
  }

  function isStaff(ctx) {
    return ctx.auth && ctx.auth.kind === "staff";
  }

  /* ---------- the shop's rules, as they apply to this caller ---------- */

  /* A copy of the config with every service changed. ctx.config itself is never touched. */
  function withServices(config, change) {
    const services = config.services.map((service) => Object.assign({}, service, change(service)));
    const index = Object.create(null);
    services.forEach((service) => { index[service.id] = service; });
    return Object.assign({}, config, { services: services, index: Object.assign({}, config.index, { services: index }) });
  }

  /* Something the shop has stopped showing can still be moved when it is booked already. */
  function knownConfig(config) {
    const options = config.options.map((option) => Object.assign({}, option, { hidden: false }));
    const index = Object.create(null);
    options.forEach((option) => { index[option.id] = option; });
    const out = withServices(config, () => ({ hidden: false }));
    out.options = options;
    out.index.options = index;
    return out;
  }

  /* For the person behind the counter. The engine knows what "counter" means: no lead time (a start that has just
     begun is fine for someone who walks in), no "only" window, any five minutes, up to a year ahead. */
  function deskConfig(config) {
    return Object.assign(knownConfig(config), { counter: true });
  }

  /* The customer agreed to nothing, so there are no terms. */
  function noTerms(config) {
    return Object.assign(withServices(config, () => ({ policy: { type: "none" } })), { policy: { type: "none" } });
  }

  /* Money taken at the counter leaves no card behind: the rest is paid at the visit, and a fee can only be what was paid. */
  function counterTerms(config, capFees) {
    const change = (policy) => {
      if (!policy) return policy;
      const out = Object.assign({}, policy, { balanceHours: null });
      if (capFees && policy.type !== "prepay") Object.assign(out, { lateFee: "deposit", noShow: "deposit" });
      if (policy.under) out.under = change(policy.under);
      return out;
    };
    return Object.assign(withServices(config, (service) => ({ policy: change(service.policy) })), { policy: change(config.policy) });
  }

  /* ---------- free times ---------- */

  function requestOf(args) {
    const address = args.address || {};
    return {
      kind: "booking",
      lines: args.lines,
      partySize: given(args.partySize) ? args.partySize : undefined,
      slot: args.slot || undefined,
      zone: args.zone || undefined,
      // The van goes to the address, whatever ZIP was typed first.
      postal: address.postal || args.postal || undefined
    };
  }

  /* The same request again, from a booking or a place on the waiting list. */
  function requestFrom(row, slot) {
    const isTable = row.mode === "table" || !row.mode;
    return requestOf({
      lines: row.lines, partySize: isTable || row.party_size > 1 ? row.party_size : undefined, slot: slot, zone: row.zone,
      postal: row.address ? row.address.postal : null
    });
  }

  function needOf(config, request) {
    const need = Engine.need(config, request);
    if (!need.ok) stopWith(need.error);
    return need;
  }

  /* Everything that is taken between two dates, read once. A day more on both sides, for hours past midnight
     and for buffers. A job over several days may stay in the bay over a holiday. */
  async function stateBetween(ctx, store, need, fromDate, toDate, except) {
    const tz = ctx.config.tz;
    const state = await Ops.state(ctx, store, {
      resourceIds: need.resourceIds,
      from: Engine.time.toMs(fromDate, 0, tz) - DAY,
      to: Engine.time.toMs(toDate, 0, tz) + 3 * DAY + (need.mode === "days" ? 60 * DAY : 0),
      except: except
    });
    return withoutStale(ctx, store, state, need);
  }

  /* A payment step nobody finished stops keeping its time when its minutes are up, also before the sweep has run. */
  async function withoutStale(ctx, store, state, need) {
    if (!state.reservations.length) return state;
    const stale = await staleHolds(ctx, store, need.resourceIds);
    if (!stale.rows.length) return state;
    const left = state.reservations.slice();
    stale.reservations.forEach((row) => {
      const at = left.findIndex((one) => one.resource_id === row.resource_id && one.start_at === row.start_at && one.end_at === row.end_at && one.units === row.units);
      if (at !== -1) left.splice(at, 1);
    });
    return Object.assign({}, state, { reservations: left });
  }

  /* Unfinished bookings on these people, tables or places whose time to pay is up, and what they still keep.
     One the bank is still thinking about is not among them: it keeps its place. */
  async function staleHolds(ctx, store, resourceIds) {
    const none = { rows: [], reservations: [] };
    const over = await store.find("bookings", { status: "pending", hold_until: { lt: ctx.now() } }, { order: "hold_until", limit: 100 });
    if (!over.length) return none;
    const ids = over.map((row) => row.id);
    const kept = await store.find("reservations", { booking_id: { in: ids }, active: true, resource_id: { in: resourceIds } });
    if (!kept.length) return none;
    const busy = (await store.find("payments", { booking_id: { in: ids }, status: "processing" })).map((payment) => payment.booking_id);
    const reservations = kept.filter((one) => !busy.includes(one.booking_id));
    // Always in the same order, so that two requests that end the same ones do not wait for each other.
    const rows = over.filter((row) => reservations.some((one) => one.booking_id === row.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
    return { rows: rows, reservations: reservations };
  }

  /* How many people are free is the shop's business. Places in a session are for everyone to see. A time that is
     taken (only listed when it was asked for) has 0 left in every mode. */
  function slotView(slot, mode) {
    const counted = mode === "session" || mode === "day";
    const out = { start: slot.start, end: slot.end, resourceId: slot.resourceId, left: counted || slot.left === 0 ? slot.left : null, label: slot.label };
    if (slot.name) out.name = slot.name;
    // A session: which line of the schedule it is, and what a place costs then.
    ["kind", "priceCents"].forEach((name) => { if (slot[name] !== undefined) out[name] = slot[name]; });
    return out;
  }

  /* The booking that is being moved, whose own time must not stand in its way. The customer shows its link, the desk
     names it. Everyone else, and anything that can not be moved, gets null and sees what anybody sees. */
  async function visitMoving(ctx, args) {
    if (!args.moving) return null;
    const byDesk = isStaff(ctx) && ctx.auth.staff.role !== "station";
    let row = byDesk ? await ctx.store.get("bookings", args.moving) : null;
    try {
      row = row || (await Ops.byToken(ctx, ctx.store, "manage", args.moving));
    } catch (err) {
      if (!err || !err.coreStop) throw err; // the link is over
    }
    if (!row || row.status !== "confirmed") return null;
    const ids = (lines) => unique((lines || []).map((line) => line.id)).sort().join();
    return ids(row.lines) === ids(args.lines) ? row : null;
  }

  /* The shop as it was when this visit was booked: what is on the booking counts as shown, and nothing else does. */
  function configMoving(ctx, row) {
    if (!row) return ctx.config;
    const known = knownConfig(ctx.config);
    const taken = unique(row.lines.reduce((all, line) => all.concat(line.options || []), []));
    const options = ctx.config.options.map((option) => (taken.includes(option.id) ? known.index.options[option.id] : option));
    const index = Object.create(null);
    options.forEach((option) => { index[option.id] = option; });
    return Object.assign({}, known, { options: options, index: Object.assign({}, known.index, { options: index }) });
  }

  /* The rules a question about free times is asked under. */
  async function askedBy(ctx, args) {
    const moving = await visitMoving(ctx, args);
    const config = isStaff(ctx) ? deskConfig(ctx.config) : args.known ? knownConfig(ctx.config) : configMoving(ctx, moving);
    return { config: config, except: args.except || (moving ? moving.id : null) };
  }

  /* Why there is nothing. short_day brings its own sentence: how long it takes, and until when. */
  function whyNone(reason, message) {
    return Object.assign({ reason: reason }, message ? { message: message } : {});
  }

  /* The one place that turns arguments into a question for the engine. */
  async function slotsFor(ctx, args) {
    const { config, except } = await askedBy(ctx, args);
    const request = requestOf(args);
    const need = needOf(config, request);
    const state = await stateBetween(ctx, ctx.store, need, args.date, args.date, except);
    const query = Object.assign(request, { date: args.date, resourceId: args.resourceId, each: args.each === true, all: args.all === true });
    const found = Engine.slots(config, query, state, ctx.now());
    if (found.error) stopWith(found.error);
    return Object.assign({ date: found.date, slots: found.slots.map((slot) => slotView(slot, need.mode)) }, whyNone(found.reason, found.message));
  }

  async function daysFor(ctx, args) {
    const { config, except } = await askedBy(ctx, args);
    const request = requestOf(args);
    const need = needOf(config, request);
    const last = Engine.time.addDays(args.from, args.count - 1);
    const state = await stateBetween(ctx, ctx.store, need, args.from, last, except);
    const days = Engine.days(config, Object.assign(request, { from: args.from, count: args.count, resourceId: args.resourceId }), state, ctx.now());
    if (!Array.isArray(days)) stopWith(days.error);
    const counted = need.mode === "session" || need.mode === "day";
    return { days: days.map((day) => Object.assign({ date: day.date, open: day.open, left: counted ? day.left : null }, whyNone(day.reason, day.message))) };
  }

  /* The first free times from a moment on. look.empty collects the answers for the days that have none. */
  async function nextFree(ctx, config, request, resourceId, look) {
    const need = needOf(config, request);
    // A start after midnight is listed on the evening before it.
    const first = Engine.time.addDays(dateOf(ctx, look.from), -1);
    const last = Engine.time.addDays(first, look.days + 1);
    const state = await stateBetween(ctx, ctx.store, need, first, last, look.except);
    const out = [];
    for (let date = first; date <= last && out.length < look.count; date = Engine.time.addDays(date, 1)) {
      const found = Engine.slots(config, Object.assign({}, request, { date: date, resourceId: resourceId }), state, look.nowMs);
      if (found.error) stopWith(found.error);
      if (look.empty && date > first && !found.slots.length) look.empty.push(found);
      for (const slot of found.slots) {
        if (slot.start >= look.from && out.length < look.count) out.push(Object.assign({ date: date }, slotView(slot, need.mode)));
      }
    }
    return out;
  }

  // Of several days without a free time: the reason that says the most about what to do next. A full day may open up.
  const REASONS = ["full", "short_day", "not_that_day", "out_of_area", "closed", "too_far", "too_soon"];

  async function nextFor(ctx, args) {
    const { config, except } = await askedBy(ctx, args);
    const now = ctx.now();
    const empty = [];
    const look = { from: now, days: (args.scan || NEXT_DAYS) - 1, count: args.count || NEXT_COUNT, nowMs: now, except: except, empty: empty };
    const slots = await nextFree(ctx, config, requestOf(args), args.resourceId, look);
    if (slots.length) return { slots: slots, reason: null };
    const reason = REASONS.find((one) => empty.some((day) => day.reason === one)) || null;
    const short = reason === "short_day" ? empty.filter((day) => day.reason === reason) : [];
    return Object.assign({ slots: slots }, whyNone(reason, short.length && noneLongEnough(short, empty.length)));
  }

  /* One day has its own sentence. Several do not close at the same time, so only the length is said again. */
  function noneLongEnough(short, count) {
    if (count === 1) return short[0].message;
    return short[0].message.split(", and ")[0] + ", and none of these days has that much time left.";
  }

  /* Someone else was faster. The answer says what is still free. */
  async function refuseTaken(ctx, config, request, except) {
    let next = [];
    try {
      const slot = request.slot;
      next = await nextFree(ctx, config, request, slot.resourceId, { from: slot.start, days: NEXT_DAYS, count: NEXT_COUNT, nowMs: ctx.now(), except: except });
    } catch (err) {
      if (!err || !err.coreStop) throw err; // the times are a help, the refusal is the answer
    }
    const word = ["", "one", "two", "three"][next.length];
    const message = !next.length ? "That time was just taken, and there is nothing else free in the next two weeks."
      : next.length === 1 ? "That time was just taken. Here is the next one." : "That time was just taken. Here are the next " + word + ".";
    Ops.stop("slot_taken", message, "slot", { next: next });
  }

  function isTaken(err) {
    return !!err && err.code === "slot_taken" && !(err.coreStop && err.coreStop.next);
  }

  function refusePlace(place) {
    Ops.stop(place.code, place.message, place.field, place.reason ? { reason: place.reason } : undefined);
  }

  /* ---------- what was typed ---------- */

  /* Can the shop reach this person the way it wants to? */
  function checkContact(ctx, contact) {
    const rule = ctx.config.booking.contact;
    if (!contact.name) Ops.stop("bad_request", "Please give a name.", "client.name");
    if (rule === "email" && !contact.email) Ops.stop("bad_request", "Please give an email address.", "client.email");
    if (rule === "phone" && !contact.phone) Ops.stop("bad_request", "Please give a phone number.", "client.phone");
    if (!contact.email && !contact.phone) Ops.stop("bad_request", "Please give an email address or a phone number.", "client.email");
  }

  /* Who it is for. A signed-in client only fills in what their record does not have. */
  async function readPerson(ctx, args, by) {
    const typed = args.client || {};
    let client = null;
    if (by === "client") client = ctx.auth.client;
    else if (by === "staff") client = await clientForStaff(ctx, args);
    const from = client || {};
    const contact = {
      name: typed.name || from.name || null,
      email: typed.email || from.email || null,
      phone: typed.phone || from.phone || null
    };
    const lang = typed.lang || (by === "staff" && client ? await lastLanguage(ctx, client.id) : null);
    if (lang) contact.lang = lang; // the language of the messages to them
    if (by !== "staff") checkContact(ctx, contact);
    else if (!contact.name) Ops.stop("bad_request", "Please give a name.", "client.name");
    return { client: client, contact: contact };
  }

  /* The client book holds no language. It is on what they booked: the newest one that says it. */
  async function lastLanguage(ctx, clientId) {
    const rows = await ctx.store.find("bookings", { client_id: clientId }, { order: "-created_at", limit: 20 });
    const said = rows.find((row) => row.contact && row.contact.lang);
    return said ? said.contact.lang : null;
  }

  /* The client the desk picked, or the one with this email or phone. Read only: a new one is made in the transaction. */
  async function clientForStaff(ctx, args) {
    if (args.clientId) {
      const picked = await ctx.store.get("clients", args.clientId);
      if (!picked) Ops.stop("not_found", "There is no client with that number.", "clientId");
      return picked;
    }
    const typed = args.client || {};
    if (typed.email) return (await ctx.store.find("clients", { email_lc: typed.email.trim().toLowerCase() }, { limit: 1 }))[0] || null;
    const digits = Ops.phoneDigits(ctx, typed.phone);
    if (!digits) return null;
    const rows = await ctx.store.find("clients", { phone_digits: digits }, { order: "created_at" });
    return rows.find((row) => !row.provisional) || null;
  }

  function isBlank(value) {
    if (isObject(value) || Array.isArray(value)) return !Object.keys(value).length;
    return !given(value) || (typeof value === "string" && !value.trim());
  }

  /* The places and the marks of a map question. A shop may give them with its drawing. */
  function placesOf(question) {
    const figure = question.figure || {};
    const drawn = Array.isArray(figure.views) ? figure.views.reduce((all, view) => all.concat(view.parts || []), []) : null;
    return { parts: question.parts || drawn, marks: question.marks || figure.marks || null };
  }

  /* { <part id>: <mark id> }. When the question names neither, the site drew the picture and knows its own places:
     then any ids will do, or a list of points { x, y } from 0 to 1. */
  function checkMarks(question, value, field) {
    const again = () => Ops.stop("bad_request", "Please mark the place on the picture again.", field);
    const many = (most) => Ops.stop("bad_request", "Please use " + most + " marks at most.", field);
    const known = placesOf(question);
    const isKnown = known.parts || known.marks;
    if (Array.isArray(value) && !isKnown) {
      const inside = (number) => typeof number === "number" && number >= 0 && number <= 1;
      if (value.length > MAX_POINTS) many(MAX_POINTS);
      return value.map((mark) => (isObject(mark) && Object.keys(mark).length === 2 && inside(mark.x) && inside(mark.y) ? { x: mark.x, y: mark.y } : again()));
    }
    if (!isObject(value)) again();
    const parts = Object.keys(value);
    if (parts.length > MAX_MARKS) many(MAX_MARKS);
    const fits = (list, id) => (isKnown ? (list || []).some((one) => one.id === id) : typeof id === "string" && MARK_ID.test(id));
    const out = {};
    parts.forEach((id) => {
      if (!fits(known.parts, id) || !fits(known.marks, value[id])) again();
      out[id] = value[id];
    });
    return out;
  }

  function checkAnswer(question, value, field) {
    if (question.type === "map") return checkMarks(question, value, field);
    if (question.type === "check") {
      if (typeof value !== "boolean") Ops.stop("bad_request", question.label + ": please answer yes or no.", field);
      return value;
    }
    if (question.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) Ops.stop("bad_request", question.label + ": please type a number.", field);
      return value;
    }
    if (typeof value !== "string") Ops.stop("bad_request", question.label + ": please answer again.", field);
    if (question.type === "choice") {
      const choices = (question.choices || []).map((choice) => (isObject(choice) ? choice.id : choice));
      if (!choices.includes(value)) Ops.stop("bad_request", question.label + ": please pick one of the choices.", field);
      return value;
    }
    const most = question.type === "long" ? 2000 : 200;
    if (value.length > most) Ops.stop("bad_request", question.label + ": please keep it under " + most + " characters.", field);
    return value;
  }

  /* Answers against the questions of the booked services, or against the fields of a form. */
  function checkAnswers(questions, answers) {
    const typed = answers || {};
    if (!isObject(typed)) Ops.stop("bad_request", "Please answer the questions again.", "answers");
    const known = new Map(questions.map((question) => [question.id, question]));
    Object.keys(typed).forEach((id) => {
      if (!known.has(id)) Ops.stop("bad_request", "One of these questions is not asked any more. Please reload the page and try again.", "answers." + id.slice(0, 40));
    });
    const out = {};
    known.forEach((question, id) => {
      const value = Object.prototype.hasOwnProperty.call(typed, id) ? typed[id] : null;
      const field = "answers." + id;
      if (!isBlank(value)) out[id] = checkAnswer(question, value, field);
      // A box that has to be ticked is not answered by leaving it empty.
      const missing = isBlank(value) || (question.type === "check" && value !== true);
      if (question.required && missing) Ops.stop("bad_request", "Please answer: " + question.label, field);
    });
    return out;
  }

  /* The answers of an earlier visit that these lines still ask for, and that would still be taken. */
  function answersAgain(ctx, lines, answers) {
    const out = {};
    if (!isObject(answers)) return out;
    questionsOf(servicesOf(ctx.config, lines)).forEach((question) => {
      const value = Object.prototype.hasOwnProperty.call(answers, question.id) ? answers[question.id] : null;
      if (isBlank(value)) return;
      try {
        out[question.id] = checkAnswer(question, value, "answers." + question.id);
      } catch (err) {
        if (!err || !err.coreStop) throw err; // a color that is not offered any more is asked for again
      }
    });
    return out;
  }

  function questionsOf(services) {
    const all = new Map();
    services.forEach((service) => service.questions.forEach((question) => { if (!all.has(question.id)) all.set(question.id, question); }));
    return Array.from(all.values());
  }

  /* Kept only when the work happens there. Otherwise a message would send people to the wrong place. */
  function readAddress(args, services) {
    const needed = services.some((service) => service.address);
    if (!needed && !services.some((service) => service.resourceKind === "van")) return null;
    const address = args.address;
    if (!address || !address.line1) {
      if (needed) Ops.stop("bad_request", "Please give the address where we should come.", "address.line1");
      return null;
    }
    return Object.assign({}, address, { postal: address.postal || args.postal || null });
  }

  const CAR_FIELDS = { year: "year", make: "make", model: "model", color: "color", plate: "plate", size: "size", paintCode: "paint_code" };

  /* What is kept on the booking. A saved car is looked up, and must be this client's own. */
  async function readVehicle(ctx, args, client) {
    const typed = args.vehicle;
    if (!typed) return { id: null, vehicle: null };
    let saved = null;
    if (typed.id) {
      saved = client ? await ctx.store.get("vehicles", typed.id) : null;
      if (!saved || saved.client_id !== client.id) Ops.stop("not_found", "We could not find that vehicle. Please type it in.", "vehicle.id");
    }
    const vehicle = {};
    Object.keys(CAR_FIELDS).forEach((name) => {
      const value = given(typed[name]) && typed[name] !== "" ? typed[name] : saved && saved[CAR_FIELDS[name]];
      if (given(value) && value !== "") vehicle[name] = value;
    });
    return Object.keys(vehicle).length ? { id: saved ? saved.id : null, vehicle: vehicle } : { id: null, vehicle: null };
  }

  /* Puts the car in the client book, once: the same plate, or the same car without one, is not added again. */
  async function saveVehicle(tx, clientId, vehicle) {
    const plain = (value) => String(given(value) ? value : "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const same = (row) => (vehicle.plate && row.plate ? plain(row.plate) === plain(vehicle.plate)
      : ["year", "make", "model", "color"].every((name) => plain(row[name]) === plain(vehicle[name])));
    const known = (await tx.find("vehicles", { client_id: clientId }, { order: "created_at" })).find(same);
    if (known) return known.id;
    const row = { client_id: clientId };
    Object.keys(CAR_FIELDS).forEach((name) => { if (given(vehicle[name])) row[CAR_FIELDS[name]] = vehicle[name]; });
    return (await tx.insert("vehicles", row)).id;
  }

  /* ---------- the quote ---------- */

  async function factsFor(ctx, request, client, contact) {
    if (request.useCredit && !client) Ops.stop("sign_in", SAY.signInCredit, "useCredit");
    const facts = await Ops.value.facts(ctx, ctx.store, request, client ? Object.assign({}, contact || client, { id: client.id }) : contact);
    return Object.assign({}, facts, { nowMs: ctx.now() });
  }

  function quoteFor(config, request, facts) {
    const quote = Engine.quote(config, request, facts);
    if (!quote.ok) stopWith(quote.error);
    return quote;
  }

  /* The quote with the terms that go with how it is paid. */
  function quoteFrom(config, request, facts, pay) {
    if (pay === "none") return quoteFor(noTerms(config), request, facts);
    const quote = quoteFor(config, request, facts);
    if (pay !== "cash" && pay !== "reader") return quote;
    // Nothing is due at the counter, so nothing was paid or agreed to.
    if (!quote.dueNowCents) return quoteFor(noTerms(config), request, facts);
    const paid = quote.balanceAt === null ? quote : quoteFor(counterTerms(config, false), request, facts);
    const over = Math.max(paid.policy.lateFeeCents, paid.policy.noShowFeeCents) > paid.dueNowCents + paid.giftCents;
    const out = over ? quoteFor(counterTerms(config, true), request, facts) : paid;
    return Object.assign({}, out, { policy: Object.assign({}, out.policy, { needsCard: false }) });
  }

  /* Paying the link is agreeing to the terms. Until then they are an offer: no fee, and nothing that reads as paid. */
  function asOffer(ctx, quote) {
    const policy = quote.policy;
    if (policy.type === "none") return quote;
    const offer = {};
    ["dueNowCents", "dueLaterCents", "balanceAt", "holdWhen", "holdAt", "policy"].forEach((name) => { offer[name] = quote[name]; });
    let now = "Please add a card to your booking. Nothing is charged for that.";
    if (quote.dueNowCents > 0) now = money(ctx, quote.dueNowCents) + " is due now. Please pay it with the link we sent you.";
    else if (policy.type === "hold") now = "Please add a card to your booking. " + money(ctx, quote.holdCents) + " is held on it, not charged.";
    return Object.assign({}, quote, {
      dueNowCents: 0, dueLaterCents: quote.dueNowCents + quote.dueLaterCents, balanceAt: null, holdWhen: null, holdAt: null, offer: offer,
      policy: Object.assign({}, policy, { lateFeeCents: 0, noShowFeeCents: 0, sentences: Object.assign({}, policy.sentences, { now: now }) })
    });
  }

  function asAgreed(quote) {
    if (!quote.offer) return quote;
    const out = Object.assign({}, quote, quote.offer);
    delete out.offer;
    return out;
  }

  /* What the customer has to do before the booking is confirmed, or null. */
  function stepOf(quote) {
    if (quote.dueNowCents > 0) return { kind: quote.policy.type === "deposit" ? "deposit" : "prepay", mode: "pay", amountCents: quote.dueNowCents };
    if (quote.holdWhen === "now" && quote.holdCents > 0) return { kind: "hold", mode: "hold", amountCents: quote.holdCents };
    if (quote.policy.needsCard) return { kind: "card_setup", mode: "setup", amountCents: 0 };
    return null;
  }

  /* ---------- making a booking ---------- */

  function readHow(ctx, options) {
    const how = Object.assign({ by: "public", pay: "site", source: null, repeatOf: null, quiet: false, credits: 0 }, options);
    if (!["public", "client", "staff"].includes(how.by)) throw new Error("book.make: by must be public, client or staff");
    if (!["site", "none", "link", "cash", "reader"].includes(how.pay)) throw new Error("book.make: pay must be site, none, link, cash or reader");
    if (how.by !== "staff" && how.pay !== "site") throw new Error("book.make: only staff choose how it is paid");
    if (how.by === "client" && !(ctx.auth && ctx.auth.kind === "client" && ctx.auth.client)) Ops.stop("sign_in");
    how.source = how.source || (how.by === "staff" ? "staff" : "site");
    return how;
  }

  async function make(ctx, args, options) {
    const how = readHow(ctx, options);
    const idem = args.idem ? await Ops.idem(ctx, ctx.store, "bookings", args.idem, Object.assign({}, args, { pay: how.pay })) : null;
    if (idem && idem.row) return again(ctx, idem.row);
    const plan = await planBooking(ctx, args, how, idem);
    await settleStale(ctx, plan.need.resourceIds);
    let made;
    try {
      made = await ctx.store.tx((tx) => writeBooking(ctx, tx, plan));
    } catch (err) {
      if (isTaken(err)) await refuseTaken(ctx, plan.config, plan.request);
      throw err;
    }
    if (made.twin) return again(ctx, made.twin);
    return finishMaking(ctx, plan, made);
  }

  /* Everything that can be checked before anything is written. */
  async function planBooking(ctx, args, how, idem) {
    const byStaff = how.by === "staff";
    const config = byStaff ? deskConfig(ctx.config) : ctx.config;
    const person = await readPerson(ctx, args, how.by);
    if (args.useCredit && !person.client) Ops.stop("sign_in", SAY.signInCredit, "useCredit");
    if (args.cardId && how.by !== "client") Ops.stop("sign_in", SAY.signInCard, "cardId");
    const request = Object.assign(requestOf(args), { code: args.code || undefined, giftCode: args.giftCode || undefined, useCredit: args.useCredit === true });
    if (!byStaff) delete request.zone; // the address decides which van comes
    if (!request.slot) Ops.stop("bad_request", "Please pick a time.", "slot");
    const need = needOf(config, request);
    const services = servicesOf(config, args.lines);
    const address = readAddress(args, services);
    const answers = checkAnswers(questionsOf(services), args.answers);
    const note = args.note ? String(args.note) : null;
    if (note && note.length > 500) Ops.stop("bad_request", "Please keep the note under 500 characters.", "note");
    const car = await readVehicle(ctx, args, how.by === "public" ? null : person.client);
    const facts = await factsFor(ctx, request, person.client, person.contact);
    let quote = quoteFrom(config, request, facts, how.pay);
    // Staff have a check of their own at the desk. This one is what the page showed as due now.
    if (!byStaff && given(args.expectCents) && args.expectCents !== quote.dueNowCents) {
      Ops.stop("conflict", "It is " + money(ctx, quote.dueNowCents) + " now. Please check and try again.", "expectCents", { cents: quote.dueNowCents, quote: quoteView(quote) });
    }
    if (!byStaff && quote.policy.type !== "none" && args.agreed !== true) Ops.stop("bad_request", SAY.agree, "agreed");
    // From here on the number stands: value.take() takes all of it in the transaction, or stops.
    if ((quote.creditUsed ? quote.creditUsed.count : 0) < how.credits) Ops.stop("no_credit", SAY.fewCredits);
    const step = stepOf(quote);
    const card = args.cardId && step ? await chosenCard(ctx, args.cardId) : null;
    if (how.pay === "link") quote = asOffer(ctx, quote);
    return {
      args, how, idem, config, request, need, quote, step, card, answers, address, note,
      client: person.client, contact: person.contact, vehicle: car.vehicle, vehicleId: car.id, ipHash: byStaff ? null : await Ops.ipHash(ctx)
    };
  }

  async function chosenCard(ctx, cardId) {
    const card = await ctx.store.get("cards", cardId);
    // A guest card was saved by someone who only typed this email. It may be a stranger's.
    if (!card || card.client_id !== ctx.auth.client.id || card.guest === true) Ops.stop("not_found", "We could not find that card. Please use another one.", "cardId");
    return card;
  }

  /* An unfinished booking may have been paid a second ago, before its page could say so. Ask before its time is given away. */
  async function settleStale(ctx, resourceIds) {
    for (const row of (await staleHolds(ctx, ctx.store, resourceIds)).rows) {
      for (const payment of await ctx.store.find("payments", { booking_id: row.id, status: "open" })) {
        await Ops.pay.settle(ctx, payment.id).catch((err) => ctx.log({ level: "warn", op: "book.settleStale", code: (err && err.code) || null }));
      }
    }
  }

  async function expireStale(ctx, tx, resourceIds) {
    for (const row of (await staleHolds(ctx, tx, resourceIds)).rows) {
      await lockMoney(tx, row.id);
      const now = await tx.get("bookings", row.id);
      if (now && now.status === "pending") await expire(ctx, tx, now);
    }
  }

  async function writeBooking(ctx, tx, plan) {
    const byStaff = plan.how.by === "staff";
    if (plan.ipHash) await tx.lock("ip:" + plan.ipHash);
    const client = await clientFor(ctx, tx, plan);
    // One at a time for each customer, so that two requests at once can not both pass the limits below.
    if (client) await tx.lock("bookings:" + client.id);
    const twin = plan.idem ? (await tx.find("bookings", { idem: plan.idem.hash }, { limit: 1 }))[0] : null;
    if (twin) return { twin: twin };
    await expireStale(ctx, tx, plan.need.resourceIds);
    if (!byStaff) await checkLimits(ctx, tx, plan, client);

    const date = dateOf(ctx, plan.request.slot.start);
    const state = await stateBetween(ctx, tx, plan.need, date, date);
    const place = Engine.place(plan.config, plan.request, state, ctx.now());
    if (!place.ok) refusePlace(place);
    const id = ctx.id("bk");
    let row = await insertBooking(ctx, tx, plan, client, place, id);
    await tx.reserve(place.reservations.map((one) => Object.assign({}, one, { booking_id: id })));
    if (plan.quote.giftCents || plan.quote.creditUsed || plan.quote.discountCode) {
      await Ops.value.take(ctx, tx, { quote: plan.quote, request: plan.request, client: client, booking_id: id });
    }
    const out = { row: row, payment: null, link: null };
    if (plan.how.pay === "site" && plan.step && !plan.card) {
      out.payment = await Ops.pay.start(ctx, tx, { kind: plan.step.kind, mode: plan.step.mode, amountCents: plan.step.amountCents, client: client, booking_id: id });
    } else if (plan.how.pay !== "site" || !plan.step || plan.step.mode === "setup") {
      row = await confirm(ctx, tx, row, plan.card ? { card_id: plan.card.id } : {}, plan.how.quiet);
      out.row = row;
      if (plan.step && plan.step.mode === "pay") await payAtDesk(ctx, tx, plan, client, out);
    }
    return out;
  }

  /* A walk-in who gives only a name is not someone the shop would know again, so that makes no client. */
  async function clientFor(ctx, tx, plan) {
    if (plan.args.clientId) return tx.get("clients", plan.args.clientId);
    if (plan.how.by === "staff" && !plan.contact.email && !plan.contact.phone) return null;
    return Ops.client(ctx, tx, plan.contact, { marketingOk: plan.args.marketingOk === true });
  }

  /* What is due now, for a booking the shop makes: taken at the counter, or asked for with a link. */
  async function payAtDesk(ctx, tx, plan, client, out) {
    const step = plan.step;
    if (plan.how.pay === "cash" || plan.how.pay === "reader") {
      await Ops.pay.record(ctx, tx, { kind: step.kind, mode: plan.how.pay, amountCents: step.amountCents, booking_id: out.row.id, client: client });
    }
    if (plan.how.pay === "link") {
      const made = await Ops.pay.link(ctx, tx, { kind: step.kind, amountCents: step.amountCents, booking_id: out.row.id, client: client });
      await Ops.say(ctx, tx, "payment_link", { payment_id: made.payment.id, booking_id: out.row.id }, { once: "payment_link:" + made.payment.id, data: { cents: step.amountCents, reason: step.kind } });
      out.link = { token: made.token, url: Ops.link(ctx, "pay", made.token), paymentId: made.payment.id, amountCents: step.amountCents };
    }
  }

  function newRef() {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    return Array.from(bytes, (byte) => REF_LETTERS[byte & 31]).join("");
  }

  async function insertBooking(ctx, tx, plan, client, place, id) {
    const token = await Ops.token(ctx, "manage", { id: id, link_v: 1 });
    const byStaff = plan.how.by === "staff";
    const agreed = plan.quote.policy.type !== "none" && !plan.quote.offer && plan.args.agreed === true;
    let vehicleId = plan.vehicleId;
    // A visitor's car goes into the client book when the booking is confirmed, and only if they are new.
    if (plan.vehicle && !vehicleId && plan.how.by !== "public" && client) vehicleId = await saveVehicle(tx, client.id, plan.vehicle);
    const row = {
      id: id, client_id: client ? client.id : null, contact: plan.contact, status: "pending", mode: place.mode, start_at: place.start_at, end_at: place.end_at,
      resource_id: place.resource_id, party_size: plan.request.partySize || 1, lines: plan.args.lines, quote: plan.quote,
      answers: Object.keys(plan.answers).length ? plan.answers : null, note: plan.note, zone: place.zone || null, address: plan.address,
      vehicle_id: vehicleId || null, vehicle: plan.vehicle, source: plan.how.source, repeat_of: plan.how.repeatOf || null,
      hold_until: ctx.now() + ctx.config.booking.holdMinutes * MINUTE, agreed_at: agreed ? ctx.now() : null,
      manage_hash: token.hash, link_v: 1, idem: plan.idem ? plan.idem.hash : null, idem_args: plan.idem ? plan.idem.argsHash : null,
      ip_hash: byStaff ? null : plan.ipHash
    };
    for (let tries = 0; ; tries += 1) {
      try {
        return await tx.insert("bookings", Object.assign({ ref: newRef() }, row));
      } catch (err) {
        // Six letters can meet another six. Draw again.
        if (!err || err.code !== "conflict" || err.field !== "ref" || tries >= 5) throw err;
      }
    }
  }

  function isFree(quote) {
    return !quote.dueNowCents && !quote.giftCents && !quote.creditUsed && !(quote.policy && quote.policy.needsCard);
  }

  async function checkLimits(ctx, tx, plan, client) {
    const open = { status: "pending", hold_until: { gte: ctx.now() } };
    const own = await tx.find("bookings", Object.assign({ client_id: client.id }, open));
    if (own.length >= MAX_PENDING) Ops.stop("rate_limited", SAY.pending);
    if (plan.ipHash) {
      const near = await tx.find("bookings", Object.assign({ ip_hash: plan.ipHash }, open));
      if (near.length >= MAX_PENDING_IP) Ops.stop("rate_limited", SAY.pendingIp);
    }
    if (!isFree(plan.quote)) return;
    const coming = await tx.find("bookings", { client_id: client.id, status: { in: COMING }, start_at: { gt: ctx.now() } });
    const most = ctx.config.booking.maxUpcoming;
    if (coming.filter((row) => row.source === "site" && !row.card_id && isFree(row.quote || {})).length >= most) {
      Ops.stop("not_allowed", "You already have " + most + " visits coming up. Please contact us to book more.");
    }
  }

  /* After the transaction: the gateway. */
  async function finishMaking(ctx, plan, made) {
    const id = made.row.id;
    let payment = null;
    let message = null;
    if (made.payment) payment = await Ops.pay.open(ctx, made.payment, plan.quote);
    else if (made.row.status === "pending") message = await chargeChosen(ctx, plan, id);
    const token = await Ops.token(ctx, "manage", made.row);
    return { booking: await ctx.store.get("bookings", id), quote: plan.quote, payment: payment, token: token.token, link: made.link, message: message };
  }

  /* A signed-in client picked a saved card, so there is no payment step. */
  async function chargeChosen(ctx, plan, bookingId) {
    const done = await Ops.pay.charge(ctx, {
      kind: plan.step.kind, hold: plan.step.mode === "hold", amountCents: plan.step.amountCents, booking_id: bookingId, card_id: plan.card.id
    });
    if (done.payment.status !== "failed") return done.message;
    if (done.payment.failure_code === "authentication_required") {
      Ops.stop("needs_action", "Your bank wants you to approve this payment. Please book again and use the payment step.", "cardId");
    }
    return Ops.stop("payment_failed", "That card did not go through and nothing was charged. Please book again with another card.", "cardId");
  }

  /* The same request once more: the first answer while it waits for its payment, afterwards only what it is now. */
  async function again(ctx, row) {
    if (row.status === "expired") Ops.stop("expired", SAY.notHeld);
    const out = { booking: row, quote: row.quote, payment: null, token: null, link: null, message: null };
    if (row.status !== "pending") return out;
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
    const open = payments.find((payment) => payment.status === "open" && !payment.off_session);
    if (open) out.payment = await Ops.pay.open(ctx, open, row.quote);
    out.token = (await Ops.token(ctx, "manage", row)).token;
    return out;
  }

  /* ---------- confirmed ---------- */

  async function confirm(ctx, tx, row, patch, quiet) {
    const quote = row.quote;
    const updated = await tx.update("bookings", row.id, Object.assign({
      status: "confirmed", hold_until: null, ip_hash: null,
      hold_at: quote.holdWhen === "later" ? quote.holdAt : null, balance_at: given(quote.balanceAt) ? quote.balanceAt : null
    }, patch), { status: ["pending", "expired"] });
    if (!updated) return row;
    const client = row.client_id ? await tx.get("clients", row.client_id) : null;
    let now = updated;
    if (client && client.provisional && row.vehicle && !row.vehicle_id) {
      now = await tx.update("bookings", row.id, { vehicle_id: await saveVehicle(tx, client.id, row.vehicle) });
    }
    await Ops.settled(ctx, tx, row.client_id);
    if (!quiet) {
      await Ops.say(ctx, tx, "booking_confirmed", { booking_id: row.id }, { once: "booking_confirmed:" + row.id });
      await Ops.say(ctx, tx, "owner_alert", { booking_id: row.id }, { once: "owner_alert:booking:" + row.id, data: { what: "booking" } });
    }
    await remind(ctx, tx, now);
    await endWaits(ctx, tx, now);
    return now;
  }

  /* One reminder, made for this start. It carries the start in its key, so a moved visit gets a new one and the one
     for the old time is dropped. Moved back again, the dropped one is used once more. */
  async function remind(ctx, tx, row) {
    const once = "booking_reminder:" + row.id + ":" + row.start_at;
    for (const old of await tx.find("messages", { booking_id: row.id, template: "booking_reminder", status: "queued" })) {
      if (old.once !== once) await tx.update("messages", old.id, { status: "dropped", error: "the visit was moved" }, { status: "queued" });
    }
    if (row.start_at - ctx.now() <= REMIND_FROM) return;
    const sendAfter = row.start_at - REMIND_BEFORE;
    const known = (await tx.find("messages", { once: once }, { limit: 1 }))[0];
    if (known) await tx.update("messages", known.id, { status: "queued", error: null, tries: 0, send_after: sendAfter }, { status: "dropped" });
    else await Ops.say(ctx, tx, "booking_reminder", { booking_id: row.id }, { once: once, sendAfter: sendAfter, data: { start: row.start_at } });
  }

  /* What waits to be sent about a booking and is not true any more. alerts: which notes to the shop go with it. */
  async function dropQueued(ctx, tx, bookingId, templates, why, alerts) {
    for (const old of await tx.find("messages", { booking_id: bookingId, template: { in: templates.concat("owner_alert") }, status: "queued" })) {
      if (old.template === "owner_alert" && !alerts.includes((old.data || {}).what)) continue;
      await tx.update("messages", old.id, { status: "dropped", error: why }, { status: "queued" });
    }
  }

  /* The days a start may be listed on: a table after midnight belongs to the evening before. */
  function listedOn(ctx, start) {
    const at = Engine.time.parts(start, ctx.config.tz);
    return at.minutes < 6 * 60 ? [at.date, Engine.time.addDays(at.date, -1)] : [at.date];
  }

  /* The last day that will do for someone on the waiting list. */
  function lastDay(wait) {
    return wait.until_day || wait.day;
  }

  /* They have a time on that day now, so they are not waiting any more. Someone who waits for weeks for one thing
     still waits when they come for another. */
  async function endWaits(ctx, tx, row) {
    if (!row.client_id) return;
    const days = listedOn(ctx, row.start_at);
    const same = (wait) => wait.lines.some((line) => row.lines.some((one) => one.id === line.id));
    for (const wait of await tx.find("waits", { kind: "visit", client_id: row.client_id, status: { in: OPEN_WAITS } })) {
      if (!days.some((day) => wait.day <= day && day <= lastDay(wait)) || (wait.until_day && !same(wait))) continue;
      await tx.update("waits", wait.id, { status: "booked" }, { status: OPEN_WAITS });
    }
  }

  /* ---------- the hooks ---------- */

  /* Pending to expired: the time, the gift card money and the credits go back. */
  async function expire(ctx, tx, row) {
    const updated = await tx.update("bookings", row.id, { status: "expired", ip_hash: null }, { status: "pending" });
    if (!updated) return;
    await tx.release(row.id);
    await Ops.value.giveBack(ctx, tx, { booking_id: row.id });
  }

  /* How to undo a payment for a booking that could not be kept, and what to tell the customer. */
  function undo(payment, why) {
    if (payment.mode === "hold") return { undo: "release", message: why + " The hold on your card is let go." };
    if (payment.mode === "setup") return { undo: "release", message: why + " Nothing was charged." };
    return { undo: "refund", message: why + " Your money is on its way back." };
  }

  async function onPaid(ctx, tx, payment, row) {
    const isStep = STEP_KINDS.includes(payment.kind);
    if (!isStep && payment.kind !== "balance") return null; // a tip or a fee changes nothing about the booking
    if (row.status === "cancelled" || row.status === "no_show") return undo(payment, "This booking is over, so there is nothing to pay for.");
    if (!isStep) return null;
    if (payment.kind === "hold" && !payment.off_session && COMING.includes(row.status)) {
      const wanted = row.quote.change;
      if (wanted && wanted.paymentId === payment.id) return changePaid(ctx, tx, payment, row);
      // A step for a change that they thought better of, finished in another tab.
      const others = await tx.find("payments", { booking_id: row.id, mode: "hold", status: "authorized" });
      if (others.some((one) => one.id !== payment.id)) return undo(payment, "This change was replaced by a later one, so your booking stays as it is.");
    }
    if (row.status === "expired") return takeAgain(ctx, tx, payment, row);
    if (row.status === "pending") {
      await confirm(ctx, tx, row, payment.card_id ? { card_id: payment.card_id } : {});
      return null;
    }
    await agreeLater(ctx, tx, payment, row);
    return null;
  }

  /* Paid after the minutes were up. If nobody else has the time, it is theirs after all. */
  async function takeAgain(ctx, tx, payment, row) {
    const late = "Your payment came after we stopped keeping that time, and ";
    const why = await whyNotAgain(ctx, tx, row);
    if (why) return undo(payment, late + why + " Please pick another time.");
    await confirm(ctx, tx, row, payment.card_id ? { card_id: payment.card_id } : {});
    return null;
  }

  async function whyNotAgain(ctx, tx, row) {
    const taken = "someone else has it now.";
    if (row.start_at <= ctx.now()) return "it has passed.";
    const config = deskConfig(ctx.config); // they did pick it in time, so the lead time is not asked again
    const request = requestFrom(row, { start: row.start_at, resourceId: row.resource_id });
    const need = Engine.need(config, request);
    if (!need.ok) return taken;
    await expireStale(ctx, tx, need.resourceIds);
    const date = dateOf(ctx, row.start_at);
    const place = Engine.place(config, request, await stateBetween(ctx, tx, need, date, date), ctx.now());
    if (!place.ok) return taken;
    try {
      await tx.tx(async (inner) => {
        await inner.reserve(place.reservations.map((one) => Object.assign({}, one, { booking_id: row.id })));
        // What a gift card, a credit or a code paid went back when the time ran out. It is taken once more.
        const client = row.client_id ? await inner.get("clients", row.client_id) : null;
        await Ops.value.take(ctx, inner, { quote: row.quote, request: request, client: client, booking_id: row.id });
      });
      return null;
    } catch (err) {
      if (err && err.code === "slot_taken") return taken;
      if (err && err.coreStop) return "what was to pay for a part of it was used for something else.";
      throw err;
    }
  }

  /* A booking that is confirmed already: a deposit paid through a link, or another card saved by its customer.
     The card is the booking's card for whatever is still to come. */
  async function agreeLater(ctx, tx, payment, row) {
    const offer = row.quote.offer || null;
    const agrees = !!offer && (payment.kind !== "card_setup" || !offer.dueNowCents);
    const quote = agrees ? asAgreed(row.quote) : row.quote;
    const patch = { quote: quote };
    if (payment.card_id) patch.card_id = payment.card_id;
    if (!row.agreed_at && (agrees || payment.kind !== "card_setup")) patch.agreed_at = ctx.now();
    if (patch.card_id && !quote.offer) Object.assign(patch, await stillToCome(ctx, tx, row, quote));
    await tx.update("bookings", row.id, patch, { status: COMING.concat(["done"]) });
    if (["deposit", "prepay"].includes(payment.kind)) {
      // The confirmation went out before this was paid, so it gets a receipt of its own.
      await Ops.say(ctx, tx, "receipt", { payment_id: payment.id, booking_id: row.id, client_id: row.client_id },
        { once: "receipt:" + payment.id, data: { cents: payment.captured_cents, reason: payment.kind } });
    }
  }

  /* A hold or a balance that waits for a card that works. The sweep finds it by these times. */
  async function stillToCome(ctx, tx, row, quote) {
    const patch = {};
    if (row.start_at <= ctx.now() || !COMING.includes(row.status)) return patch;
    const payments = await Ops.pay.forSubject(tx, { booking_id: row.id });
    const held = payments.some((one) => one.mode === "hold" && ["authorized", "processing", "succeeded"].includes(one.status));
    if (quote.policy.type === "hold" && quote.holdCents > 0 && !held && !row.hold_at) {
      patch.hold_at = quote.holdWhen === "later" && given(quote.holdAt) ? quote.holdAt : ctx.now();
    }
    if (given(quote.balanceAt) && !row.balance_at && Engine.due(row, payments).dueCents > 0) patch.balance_at = quote.balanceAt;
    return patch;
  }

  /* A payment that failed changes nothing here: ops-pay.js ends a pending booking with no payment left (through the
     expired hook) and tells both sides about a hold or a balance that did not go through. A refund changes no booking
     either: what is due is always worked out from the payments. */
  Ops.onPaid("booking", onPaid);
  Ops.onExpired("booking", expire);
  Ops.onFailed("booking", async () => null);
  Ops.onRefunded("booking", async () => null);

  /* ---------- what a customer may still do ---------- */

  function moveHours(ctx, row) {
    if (given(ctx.config.booking.moveHours)) return ctx.config.booking.moveHours;
    const policy = (row.quote && row.quote.policy) || {};
    return policy.cancelHours || 0;
  }

  /* In the minutes after booking in which it can be cancelled for free a visit can also be moved, however close it is:
     cancelling and booking again would do the same. Not when the shop set its own limit for moving. */
  function inTimeToMove(ctx, row) {
    const now = ctx.now();
    if (now < row.start_at - moveHours(ctx, row) * HOUR) return true;
    const policy = (row.quote && row.quote.policy) || {};
    if (given(ctx.config.booking.moveHours) || !policy.graceMinutes || !given(policy.cancelBy)) return false;
    return now <= Math.min(policy.cancelBy, row.created_at + policy.graceMinutes * MINUTE);
  }

  function can(ctx, row) {
    const before = ctx.now() < row.start_at;
    const policy = (row.quote && row.quote.policy) || {};
    const offer = (row.quote && row.quote.offer) || null;
    const waitsForLink = !!offer && offer.dueNowCents > 0;
    return {
      cancel: before && ["pending", "confirmed"].includes(row.status),
      move: before && row.status === "confirmed" && row.moves < ctx.config.booking.moves && inTimeToMove(ctx, row),
      change: before && row.status === "confirmed" && (policy.type === "none" || !given(policy.cancelBy) || ctx.now() <= policy.cancelBy),
      card: before && row.status === "confirmed" && policy.needsCard === true && !waitsForLink
    };
  }

  function whyNotMove(ctx, row) {
    if (row.status !== "confirmed" || ctx.now() >= row.start_at) return "This booking can not be moved any more.";
    if (row.moves >= ctx.config.booking.moves) {
      const most = ctx.config.booking.moves;
      return most ? "This booking was already moved " + (most === 1 ? "once" : most === 2 ? "twice" : most + " times") + ". Please contact us to move it again." : "Please contact us to move this booking.";
    }
    const hours = moveHours(ctx, row);
    return "A booking can be moved until " + hoursWords(hours) + " before it starts. Please contact us.";
  }

  /* ---------- cancelling ---------- */

  function outcomeFor(ctx, row, payments, free, card) {
    return Engine.cancelOutcome(row, payments, ctx.now(), ctx.config, free ? "shop" : "client", card);
  }

  /* The card this visit is charged to, or null. */
  async function cardFor(store, row) {
    return row.card_id ? store.get("cards", row.card_id) : null;
  }

  /* What cancelling now would mean. Nothing was paid for a pending booking, so that is always free. */
  async function outcome(ctx, row, by) {
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
    return outcomeFor(ctx, row, payments, by === "shop" || row.status === "pending", await cardFor(ctx.store, row));
  }

  function checkMayCancel(ctx, row, by) {
    if (row.status === "expired") Ops.stop("expired", SAY.notHeld);
    if (by === "shop" || isStaff(ctx)) {
      if (!["pending", "confirmed", "arrived"].includes(row.status)) Ops.stop("not_allowed", "This visit is over, so it can not be cancelled.");
      return;
    }
    if (!can(ctx, row).cancel) Ops.stop("not_allowed", "This visit has started or is over, so it can not be cancelled here. Please contact us.");
  }

  /* Somebody went back from the payment step. That is no cancellation: Ops.giveUp lets go of the time, the payment and
     what was to pay for it, as if the minutes had run out. What it meant is kept, so that asking again gives the same
     answer. Null: it was called off by the shop in the meantime. */
  async function letGo(ctx, row) {
    if (row.status === "expired") return { booking: row, outcome: row.quote.outcome || outcomeFor(ctx, row, [], true), message: SAY.gaveUp };
    if (row.status !== "pending") return row.status === "cancelled" ? null : { booking: row, outcome: null, message: SAY.stands };
    const result = await outcome(ctx, row, "client");
    const done = await Ops.giveUp(ctx, { booking_id: row.id });
    if (done.row.status === "cancelled") return null;
    if (done.state !== "gone") return { booking: done.row, outcome: null, message: done.state === "bank" ? SAY.atBank : SAY.stands };
    const kept = await ctx.store.update("bookings", row.id, { quote: Object.assign({}, done.row.quote, { outcome: result }) }, { status: "expired" });
    return { booking: kept || done.row, outcome: result, message: SAY.gaveUp };
  }

  function wasGivenUp(row) {
    return row.status === "expired" && isObject(row.quote.outcome);
  }

  /* Gift card money used when booking has no payment row. What was paid by gift card at the counter has one, and goes
     back as a refund of it. */
  function giftWithoutRow(payments, cents) {
    const inRows = payments.filter((row) => row.mode === "gift" && row.status === "succeeded")
      .reduce((sum, row) => sum + Math.max(0, row.captured_cents - row.refunded_cents), 0);
    return Math.max(0, cents - inRows);
  }

  async function cancel(ctx, row, options) {
    const by = options && options.by === "shop" ? "shop" : "client";
    const waived = !!(options && options.fee === "none");
    const done = await ctx.store.tx(async (tx) => {
      await lockMoney(tx, row.id);
      const now = await tx.get("bookings", row.id);
      if (!now) Ops.stop("not_found", "There is no booking with that number.");
      if (now.status === "cancelled") return { row: now, outcome: now.quote.outcome, toApply: now.quote.toApply };
      checkMayCancel(ctx, now, by);
      return cancelIn(ctx, tx, now, { by: by, waived: waived, reason: (options && options.reason) || null, check: options && options.check });
    });
    let paid = { link: null, message: null };
    // Decided and carried out before: whatever a crash left open is finished by the sweep.
    if (!done.row.fee_done && done.toApply) paid = await Ops.pay.apply(ctx, done.row, done.toApply, "late_cancel", { by: done.row.cancelled_by });
    return { booking: await ctx.store.get("bookings", row.id), outcome: done.outcome || null, link: paid.link || null, message: paid.message || null };
  }

  async function cancelIn(ctx, tx, row, how) {
    const wasPending = row.status === "pending";
    const payments = await Ops.pay.forSubject(tx, { booking_id: row.id });
    const result = outcomeFor(ctx, row, payments, wasPending || how.waived || how.by === "shop", await cardFor(tx, row));
    if (how.check) how.check(row, payments, result);
    // Credits and gift money go back here, with the booking. The rest is for ops-pay.js, which must not do it again.
    const gift = giftWithoutRow(payments, result.returnGiftCents);
    const toApply = Object.assign({}, result, { returnCredit: false, returnGiftCents: result.returnGiftCents - gift }, wasPending ? { neverOn: true } : {});
    const updated = await tx.update("bookings", row.id, {
      status: "cancelled", cancelled_at: ctx.now(), cancelled_by: how.by, cancel_reason: how.reason, hold_until: null, ip_hash: null,
      quote: Object.assign({}, row.quote, { outcome: result, toApply: toApply })
    }, { status: row.status });
    if (!updated) Ops.stop("conflict");
    await tx.release(row.id);
    // A free cancel also gives back a code that works once.
    if (gift > 0 || result.returnCredit || result.free) await Ops.value.giveBack(ctx, tx, { booking_id: row.id, giftCents: gift, credit: result.returnCredit === true });
    await dropQueued(ctx, tx, row.id, BEFORE_VISIT, "the visit was cancelled", ["booking", "move", "change"]);
    if (!wasPending) { // nobody was told about a booking that was never finished
      const data = { by: how.by };
      if (how.waived) data.fee = "none";
      await Ops.say(ctx, tx, "booking_cancelled", { booking_id: row.id }, { once: "booking_cancelled:" + row.id, data: data });
      await Ops.say(ctx, tx, "owner_alert", { booking_id: row.id }, { once: "owner_alert:cancel:" + row.id, data: { what: "cancel" } });
    }
    return { row: updated, outcome: result, toApply: toApply };
  }

  /* ---------- moving ---------- */

  /* A date inside one of the stored sentences. The engine wrote it with the same label, so it can be found again. */
  function swapTime(ctx, text, from, to, style) {
    if (!text || !given(from) || !given(to)) return text;
    const label = (ms) => Engine.time.label(ms, ctx.config.tz, ctx.config.locale, style);
    return text.split(label(from)).join(label(to));
  }

  /* "Free to cancel until ...", or that it is too late because the visit is so close. Moved further away after the
     time to cancel had passed, the first one is still true, with its date in the past. */
  function cancelWords(ctx, text, policy, cancelBy, start) {
    if (!text || !given(cancelBy) || !policy.cancelHours) return text;
    const until = "Free to cancel until " + Engine.time.label(cancelBy, ctx.config.tz, ctx.config.locale, "full") + ". After that ";
    const late = "Your " + Engine.visitWord(ctx.config) + " is less than " + hoursWords(policy.cancelHours) + " away, so it is too late to cancel for free. If you cancel, ";
    const words = cancelBy < ctx.now() && start - ctx.now() < policy.cancelHours * HOUR ? late : until;
    return text.replace(/^Free to cancel until .+?\. After that /, () => words).replace(/^Your .+? is less than .+? too late to cancel for free\. If you cancel, /, () => words);
  }

  function holdWords(ctx, text, cents, holdAt) {
    if (!text) return text;
    const amount = money(ctx, cents);
    const now = amount + " is held on your card, not charged.";
    const later = "Your card is saved now. On " + Engine.time.label(holdAt || 0, ctx.config.tz, ctx.config.locale, "day") + ", " + amount + " is held on it, not charged.";
    const to = holdAt === null ? now : later;
    return text.replace(/Your card is saved now\. On [^.]+?, \S+ is held on it, not charged\./, () => to).replace(now, () => to);
  }

  /* The last moment to cancel for free, by the hours that were agreed. The minutes after booking are counted from the
     booking and never from a move, so nobody gets them twice. */
  function freeUntil(policy, start, bookedAt) {
    const before = start - (policy.cancelHours || 0) * HOUR;
    return policy.graceMinutes ? Math.min(start, Math.max(before, bookedAt + policy.graceMinutes * MINUTE)) : before;
  }

  /* The agreed terms at another time. The amounts stay. `part` is the quote, or the offer kept inside it. */
  function termsAt(ctx, part, move) {
    const policy = part.policy;
    const shift = (ms) => (given(ms) ? ms + move.by : null);
    // Until its time to cancel has passed, a customer could have cancelled for free and booked again. After that the
    // old limit stays, so that moving a visit is not a way out of the fee.
    const isNew = move.byShop || ctx.now() <= policy.cancelBy;
    let cancelBy = given(policy.cancelBy) && isNew ? freeUntil(policy, move.start, move.bookedAt) : policy.cancelBy;
    // A customer who moves a visit closer picks its new limit with it. When the shop does, the moment they agreed to
    // stays good, up to the start.
    if (move.byShop && given(policy.cancelBy) && ctx.now() <= policy.cancelBy) cancelBy = Math.max(cancelBy, Math.min(policy.cancelBy, move.start));
    const sentences = Object.assign({}, policy.sentences);
    const out = { balanceAt: shift(part.balanceAt), holdAt: part.holdAt, holdWhen: part.holdWhen };
    if (policy.type === "hold" && part.holdWhen) {
      const holdAt = move.holdAt === undefined ? shift(part.holdAt) : move.holdAt;
      out.holdAt = given(holdAt) && holdAt > ctx.now() ? holdAt : null;
      out.holdWhen = out.holdAt === null ? "now" : "later";
      sentences.now = holdWords(ctx, sentences.now, policy.holdCents, out.holdAt);
    }
    sentences.later = swapTime(ctx, sentences.later, part.balanceAt, out.balanceAt, "full");
    sentences.cancel = cancelWords(ctx, sentences.cancel, policy, cancelBy, move.start);
    out.policy = Object.assign({}, policy, { cancelBy: cancelBy, sentences: sentences });
    return out;
  }

  function holdsNow(payments) {
    return payments.filter((row) => row.mode === "hold" && row.status === "authorized" && !row.failure_code);
  }

  /* The holds, when a bank would drop one of them before the new time comes. They are let go, and one for all of it is
     placed later. Null: they last. */
  function holdsTooShort(payments, start) {
    const holds = holdsNow(payments);
    const ends = (row) => (given(row.lapses_at) ? row.lapses_at : (row.settled_at || row.created_at) + HOLD_LIFE) < start + HOLD_MARGIN;
    return holds.some(ends) ? holds : null;
  }

  function holdLead(config, row) {
    const hours = servicesOf(config, row.lines).map((service) => (service.policy && service.policy.holdLeadHours) || (config.policy && config.policy.holdLeadHours));
    const lead = Math.max(0, ...hours.filter((value) => typeof value === "number")) * HOUR;
    return Math.min(lead || DEFAULT_HOLD_LEAD, 96 * HOUR);
  }

  /* The same person or table first, so that nobody is moved to someone else without being asked. */
  function placeFor(config, request, state, nowMs, keep) {
    if (given(request.slot.resourceId)) return Engine.place(config, request, state, nowMs);
    const same = Engine.place(config, Object.assign({}, request, { slot: { start: request.slot.start, resourceId: keep } }), state, nowMs);
    return same.ok ? same : Engine.place(config, request, state, nowMs);
  }

  /* A price depends on who does it and when. What the customer pays has to stay the same. A credit pays for the
     visit whatever it costs that day, so its part is left out. */
  function samePrice(ctx, config, row, slot) {
    const used = row.quote.creditUsed;
    const credit = used ? { useCredit: true } : {};
    const facts = { nowMs: ctx.now(), credits: used ? [{ serviceId: used.serviceId, left: used.count }] : [] };
    const total = (at) => {
      const quote = quoteFor(config, Object.assign(requestFrom(row, at), credit), facts);
      return quote.totalCents - quote.creditCents;
    };
    const next = total(slot);
    if (next === row.quote.totalCents - (row.quote.creditCents || 0)) return true;
    return next === total({ start: row.start_at, resourceId: row.resource_id });
  }

  /* How many visits each booking took from one plan and has not given back. A plan without a limit in a month has
     nothing to count down: its rows say 0 and are counted by their number. */
  function visitsByBooking(moves) {
    const out = new Map();
    moves.filter((one) => one.booking_id).forEach((one) => {
      const count = one.delta ? -one.delta : one.reason === "returned" ? -1 : 1;
      out.set(one.booking_id, (out.get(one.booking_id) || 0) + count);
    });
    return out;
  }

  /* A plan pays for so many visits a day (its perDay). That was checked for the day that was booked, and holds for
     the new one too, whoever moves the visit. */
  async function checkPlanDay(ctx, tx, row, start) {
    const date = dateOf(ctx, start);
    if (!row.quote.creditUsed || !row.client_id || date === dateOf(ctx, row.start_at)) return;
    const own = unique((await tx.find("credits", { booking_id: row.id })).map((one) => one.membership_id).filter(Boolean));
    if (!own.length) return; // from a pack, which has no such rule
    await tx.lock("credits:" + row.client_id); // two visits moved, or booked, at once
    for (const plan of (await Ops.value.plans(ctx, tx, row.client_id)).filter((one) => own.includes(one.id) && one.perDay)) {
      const visits = visitsByBooking(await tx.find("credits", { membership_id: plan.id }));
      const others = Array.from(visits.keys()).filter((id) => id !== row.id && visits.get(id) > 0);
      const there = (others.length ? await tx.find("bookings", { id: { in: others } }) : []).filter((one) => given(one.start_at) && dateOf(ctx, one.start_at) === date);
      const count = there.reduce((sum, one) => sum + visits.get(one.id), 0);
      if (!count || count + (visits.get(row.id) || 0) <= plan.perDay) continue;
      const some = (number) => (number === 1 ? "one" : String(number));
      Ops.stop("conflict", "This visit is paid with a plan that covers " + some(plan.perDay) + " visit" + (plan.perDay === 1 ? "" : "s") + " a day, and there " +
        (count === 1 ? "is one" : "are " + count) + " on " + Engine.time.label(start, ctx.config.tz, ctx.config.locale, "day") + " already. Please pick another day.", "slot");
    }
  }

  async function move(ctx, row, slot, options) {
    const byShop = !!(options && options.by === "shop");
    const config = byShop ? deskConfig(ctx.config) : knownConfig(ctx.config);
    const request = requestFrom(row, slot);
    const need = needOf(config, request);
    await settleStale(ctx, need.resourceIds);
    let done;
    try {
      done = await ctx.store.tx((tx) => moveIn(ctx, tx, row, { byShop, config, request, need }));
    } catch (err) {
      if (isTaken(err)) await refuseTaken(ctx, config, request, row.id);
      throw err;
    }
    for (const id of done.release || []) {
      await Ops.pay.release(ctx, id).catch((err) => ctx.log({ level: "warn", op: "book.move", code: (err && err.code) || null, message: "the old hold is let go later" }));
    }
    return { booking: await ctx.store.get("bookings", row.id) };
  }

  async function moveIn(ctx, tx, seen, plan) {
    await lockMoney(tx, seen.id);
    const row = await tx.get("bookings", seen.id);
    const slot = plan.request.slot;
    if (!row || row.status !== "confirmed") Ops.stop("not_allowed", "Only a confirmed booking can be moved.");
    // Sent twice, or moved to where it is: nothing to do.
    if (slot.start === row.start_at && (!given(slot.resourceId) || slot.resourceId === row.resource_id)) return { release: null };
    if (!plan.byShop && !can(ctx, row).move) Ops.stop("not_allowed", whyNotMove(ctx, row));
    await expireStale(ctx, tx, plan.need.resourceIds);
    const date = dateOf(ctx, slot.start);
    const state = await stateBetween(ctx, tx, plan.need, date, date, row.id);
    const place = placeFor(plan.config, plan.request, state, ctx.now(), row.resource_id);
    if (!place.ok) refusePlace(place);
    if (!plan.byShop && !samePrice(ctx, plan.config, row, { start: place.start_at, resourceId: place.resource_id })) Ops.stop("not_allowed", SAY.otherPrice, "slot");

    await checkPlanDay(ctx, tx, row, place.start_at);
    const payments = await Ops.pay.forSubject(tx, { booking_id: row.id });
    const tooShort = holdsTooShort(payments, place.start_at);
    const shift = { by: place.start_at - row.start_at, start: place.start_at, bookedAt: row.created_at, byShop: plan.byShop, holdAt: tooShort ? place.start_at - holdLead(plan.config, row) : undefined };
    const quote = Object.assign({}, row.quote, termsAt(ctx, row.quote, shift));
    if (quote.offer) quote.offer = Object.assign({}, quote.offer, termsAt(ctx, quote.offer, shift));
    await tx.release(row.id);
    await tx.reserve(place.reservations.map((one) => Object.assign({}, one, { booking_id: row.id })));
    const updated = await tx.update("bookings", row.id, {
      start_at: place.start_at, end_at: place.end_at, resource_id: place.resource_id, zone: place.zone || row.zone, quote: quote,
      hold_at: tooShort ? Math.max(shift.holdAt, ctx.now()) : given(row.hold_at) ? row.hold_at + shift.by : null,
      balance_at: given(row.balance_at) ? row.balance_at + shift.by : null,
      moves: row.moves + (plan.byShop ? 0 : 1)
    }, { status: "confirmed", start_at: row.start_at });
    if (!updated) Ops.stop("conflict");
    await sayMoved(ctx, tx, updated, plan.byShop);
    await endWaits(ctx, tx, updated);
    return { release: tooShort ? tooShort.map((one) => one.id) : null };
  }

  async function sayMoved(ctx, tx, row, byShop) {
    // A message is written when it is sent, so an older one that is still waiting would say the same thing twice.
    await dropQueued(ctx, tx, row.id, ["booking_moved"], "the visit was moved again", ["move"]);
    const key = row.id + ":" + row.start_at + ":" + ctx.now();
    await Ops.say(ctx, tx, "booking_moved", { booking_id: row.id }, { once: "booking_moved:" + key });
    await remind(ctx, tx, row);
    const alerts = ctx.config.alerts || {};
    const wanted = !Array.isArray(alerts.on) || alerts.on.includes("booking");
    if (!byShop && wanted) await Ops.say(ctx, tx, "owner_alert", { booking_id: row.id }, { once: "owner_alert:move:" + key, data: { what: "move" } });
  }

  /* ---------- other services, size or party ---------- */

  /* The discount agreed when booking, without asking again whether the code is still valid. */
  function codeAgreed(config, quote) {
    const code = quote.discountCode;
    if (!code) return null;
    const known = (config.codes || []).find((one) => one.code.toUpperCase() === String(code).toUpperCase());
    const worth = known && (given(known.percent) || given(known.cents)) ? { percent: known.percent, cents: known.cents } : { cents: quote.discountCents };
    return Object.assign({ code: code, on: "any", minCents: 0, until: null, once: false }, worth);
  }

  function swapMoney(ctx, text, from, to) {
    return text && from && from !== to ? text.split(money(ctx, from)).join(money(ctx, to)) : text;
  }

  /* New prices under the terms that were agreed. What was paid stays paid. No fee goes up, unless the customer asks for
     more (mayGrow): then what can be charged follows the new number, and changeIn makes sure that they agreed to it. */
  function requote(ctx, config, row, request, mayGrow) {
    const old = row.quote;
    const facts = { nowMs: Math.min(ctx.now(), row.start_at), bookedAt: row.created_at };
    const asked = Object.assign({}, request);
    const code = codeAgreed(config, old);
    if (code) {
      asked.code = code.code;
      facts.code = code;
    }
    if (old.creditUsed && request.lines.some((line) => line.id === old.creditUsed.serviceId)) {
      asked.useCredit = true;
      facts.credits = [{ serviceId: old.creditUsed.serviceId, left: old.creditUsed.count }];
    }
    const fresh = quoteFor(old.policy.type === "none" ? noTerms(config) : config, asked, facts);
    const now = {
      fresh: fresh, mayGrow: mayGrow === true, start: row.start_at, toPay: fresh.totalCents - fresh.creditCents, holdWaits: given(row.hold_at),
      giftCents: Math.min(old.giftCents || 0, fresh.totalCents - fresh.creditCents)
    };
    const quote = Object.assign({}, old, {
      lines: fresh.lines, minutes: fresh.minutes, days: fresh.days, subtotalCents: fresh.subtotalCents, discountCents: fresh.discountCents,
      discountLabel: fresh.discountLabel, discounts: fresh.discounts, taxCents: fresh.taxCents, tipCents: fresh.tipCents, totalCents: fresh.totalCents,
      giftCents: now.giftCents, creditCents: fresh.creditCents,
      creditUsed: fresh.creditUsed ? Object.assign({}, old.creditUsed, { count: fresh.creditUsed.count }) : null
    }, changedTerms(ctx, old, now));
    if (old.offer) quote.offer = Object.assign({}, old.offer, changedTerms(ctx, old.offer, now));
    delete quote.change; // whatever was waiting for a hold is replaced by this
    return quote;
  }

  /* `part` is the quote, or the offer kept inside it. */
  function changedTerms(ctx, part, now) {
    const policy = part.policy;
    const fresh = now.fresh.policy;
    // What was paid ahead is all that a deposit or a price paid in full puts at stake: the rest is paid at the visit.
    const isAtStake = (fee) => ["hold", "card"].includes(policy.type) || (policy.type === "deposit" && fee > policy.depositCents);
    const grows = (fee, today) => now.mayGrow && fresh.type === policy.type && today > fee && isAtStake(fee || today);
    const lower = (fee, today) => Math.min(fee, fresh.type === policy.type ? today : now.toPay, now.toPay);
    let late = policy.type === "hold" ? Math.min(policy.lateFeeCents, fresh.lateFeeCents) : lower(policy.lateFeeCents, fresh.lateFeeCents);
    let missed = policy.type === "hold" ? Math.min(policy.noShowFeeCents, fresh.noShowFeeCents) : lower(policy.noShowFeeCents, fresh.noShowFeeCents);
    const dueLater = Math.max(0, now.toPay - now.giftCents - part.dueNowCents);
    const sentences = Object.assign({}, policy.sentences);
    if (grows(policy.lateFeeCents, fresh.lateFeeCents)) late = fresh.lateFeeCents;
    if (grows(policy.noShowFeeCents, fresh.noShowFeeCents)) missed = fresh.noShowFeeCents;
    // The engine's own words for the new number, with the moment that was agreed. Amounts that go down are put into the old ones.
    if (late > policy.lateFeeCents || missed > policy.noShowFeeCents) sentences.cancel = cancelWords(ctx, fresh.sentences.cancel, policy, policy.cancelBy, now.start);
    else sentences.cancel = swapMoney(ctx, swapMoney(ctx, sentences.cancel, policy.lateFeeCents, late), policy.noShowFeeCents, missed);
    if (!dueLater) sentences.later = "";
    else if (sentences.later) sentences.later = swapMoney(ctx, sentences.later, part.dueLaterCents, dueLater);
    else sentences.later = "The remaining " + money(ctx, dueLater) + " is due at your " + Engine.visitWord(ctx.config) + ".";
    const out = { dueLaterCents: dueLater };
    const terms = { lateFeeCents: late, noShowFeeCents: missed, sentences: sentences };
    // A smaller party needs a smaller hold, as long as it was not placed yet.
    const smaller = now.holdWaits ? Math.min(policy.holdCents, fresh.holdCents) : policy.holdCents;
    const holdCents = policy.type === "hold" && grows(policy.holdCents, fresh.holdCents) ? fresh.holdCents : smaller;
    if (holdCents && holdCents !== policy.holdCents) {
      sentences.now = swapMoney(ctx, sentences.now, policy.holdCents, holdCents);
      out.holdCents = holdCents;
      terms.holdCents = holdCents;
    }
    out.policy = Object.assign({}, policy, terms);
    return out;
  }

  async function change(ctx, row, args, options) {
    const byClient = !!(options && options.by === "client");
    // The start is theirs already, whoever made it, so it is looked at with the rules of the counter.
    const config = deskConfig(ctx.config);
    const out = {};   // the step that has to come first, when there is one
    const done = await ctx.store.tx((tx) => changeIn(ctx, tx, row, args, { byClient: byClient, agreed: !!(options && options.agreed), config: config, out: out }));
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: done.id });
    return { booking: done, quote: out.quote || done.quote, step: out.step || null, overpaidCents: overpaid(done, payments) };
  }

  /* ---- more guests, more terms ----

     What can be charged grows with the number, so the customer agrees to it before the change stands. A hold that is
     still to come, and a fee, are for the card that is saved: they are told its name and what it is for, and send
     `agreed`. Is the hold on the card already, a second one for the difference comes first. The change waits for it on
     the booking (quote.change), takes no place until then, and is made by the paid hook. */

  const moneyAtStake = (quote) => [quote.policy.holdCents || 0, quote.policy.lateFeeCents || 0, quote.policy.noShowFeeCents || 0];

  function isMore(before, after) {
    const was = moneyAtStake(before);
    return moneyAtStake(after).some((cents, at) => cents > was[at]);
  }

  /* What is missing of the hold for the new number. Nothing, when it is still to come or when there is none any more. */
  function holdMissing(row, quote, payments) {
    const held = holdsNow(payments).reduce((sum, one) => sum + one.amount_cents, 0);
    if (quote.policy.type !== "hold" || given(row.hold_at) || !held) return 0;
    const missing = quote.holdCents - held;
    return missing >= MIN_HOLD ? missing : 0;
  }

  /* The new terms as they are shown before anybody agrees to them. */
  function quoteToAgree(ctx, row, quote, missing) {
    const cash = (cents) => money(ctx, cents);
    let now = "Nothing is charged now.";
    if (missing) now = cash(missing) + " more is held on your card, not charged. Together with the " + cash(quote.holdCents - missing) + " that is held already it is " + cash(quote.holdCents) + ".";
    else if (quote.policy.type === "hold" && given(row.hold_at)) now = "On " + Engine.time.label(row.hold_at, ctx.config.tz, ctx.config.locale, "day") + ", " + cash(quote.holdCents) + " is held on your card, not charged.";
    const sentences = Object.assign({}, quote.policy.sentences, { now: now });
    return Object.assign({}, quote, { policy: Object.assign({}, quote.policy, { sentences: sentences }) });
  }

  function agreeWords(ctx, row, quote, card) {
    const was = moneyAtStake(row.quote);
    const is = moneyAtStake(quote);
    const on = card && card.last4 ? Engine.cardName(card) : "your card";
    const words = [];
    if (is[0] > was[0]) words.push(money(ctx, is[0]) + " is held on " + on + " and not " + money(ctx, was[0]));
    if (is[1] > was[1]) words.push("canceling late costs " + money(ctx, is[1]));
    if (is[2] > was[2]) words.push("not coming costs " + money(ctx, is[2]));
    const list = words.length > 1 ? words.slice(0, -1).join(", ") + " and " + words[words.length - 1] : words[0];
    return "For this number " + list + (is[0] > was[0] ? "." : ", charged to " + on + ".") + " Please agree to that first.";
  }

  /* Stops until they agreed. True when a hold has to come first. */
  async function askForMore(ctx, tx, row, quote, args, plan, payments) {
    const missing = holdMissing(row, quote, payments);
    const shown = quoteToAgree(ctx, row, quote, missing);
    if (!plan.agreed) Ops.stop("bad_request", agreeWords(ctx, row, quote, await cardFor(tx, row)), "agreed", { quote: quoteView(shown) });
    if (!missing) return false;
    if (plan.paid) Ops.stop("conflict", "What we hold for that number is not the same any more.");
    const stake = moneyAtStake(quote);
    const old = row.quote.change;
    const before = old ? await tx.get("payments", old.paymentId) : null;
    const isSame = before && before.status === "open" && before.amount_cents === missing && sameLines(old.lines, args.lines, true) && old.partySize === args.partySize && old.stake.join() === stake.join();
    const step = isSame ? before : await Ops.pay.start(ctx, tx, { kind: "hold", mode: "hold", amountCents: missing, client: { id: row.client_id }, booking_id: row.id });
    if (!isSame) await tx.update("bookings", row.id, { quote: Object.assign({}, row.quote, { change: { paymentId: step.id, lines: args.lines, partySize: args.partySize, stake: stake } }) });
    Object.assign(plan.out, { step: step, quote: shown });
    return true;
  }

  /* The second hold is there, so the change is made now. Can it not be made any more, the hold is let go again and the
     booking stays as it was. */
  async function changePaid(ctx, tx, payment, row) {
    const wanted = row.quote.change;
    let why = null;
    if (row.status !== "confirmed" || row.start_at <= ctx.now()) why = "It is too late to change this booking here.";
    else if (given(row.hold_at)) why = "Your booking was moved in the meantime.";
    try {
      if (!why) await tx.tx((inner) => changeIn(ctx, inner, row, wanted, { byClient: true, agreed: true, paid: wanted, config: deskConfig(ctx.config), out: {} }));
    } catch (err) {
      if (!isTaken(err) && !(err && err.coreStop)) throw err;
      why = isTaken(err) ? SAY.changeTable : err.message;
    }
    if (!why) return null;
    const quote = Object.assign({}, row.quote);
    delete quote.change;
    await tx.update("bookings", row.id, { quote: quote });
    return undo(payment, why + " Your booking stays as it is.");
  }

  function countOf(lines) {
    return lines.reduce((sum, line) => sum + (line.qty || 1), 0);
  }

  function overpaid(row, payments) {
    const sums = Engine.due(row, payments);
    return Math.max(0, sums.paidCents + sums.giftCents + sums.creditCents - sums.totalCents);
  }

  async function changeIn(ctx, tx, seen, args, plan) {
    await lockMoney(tx, seen.id);
    const row = await tx.get("bookings", seen.id);
    if (!row || !COMING.includes(row.status)) Ops.stop("not_allowed", "Only a booking that is coming up or going on can be changed.");
    const lines = args.lines || row.lines;
    const partySize = args.partySize || row.party_size;
    if (sameLines(lines, row.lines, true) && partySize === row.party_size) return row; // sent twice
    if (plan.byClient && !plan.paid) checkMayChange(ctx, row, lines);
    const request = requestFrom(Object.assign({}, row, { lines: lines, party_size: partySize }), { start: row.start_at, resourceId: row.resource_id });
    const need = needOf(plan.config, request);
    if (need.mode !== row.mode) Ops.stop("mixed_lines", "That is booked another way. Please make a new booking for it.", "lines");
    const place = await placeChanged(ctx, tx, plan.config, row, request, need);
    // Terms the customer has not agreed to yet (a link from the shop) are no terms that could grow.
    const mayGrow = plan.byClient && !row.quote.offer && (partySize > row.party_size || countOf(lines) > countOf(row.lines));
    const quote = requote(ctx, plan.config, row, Object.assign({}, request, { slot: { start: row.start_at, resourceId: place.resource_id } }), mayGrow);
    const payments = plan.byClient ? await Ops.pay.forSubject(tx, { booking_id: row.id }) : [];
    if (plan.byClient && overpaid(Object.assign({}, row, { quote: quote }), payments)) Ops.stop("not_allowed", SAY.paidMore, "lines");
    const grows = mayGrow && isMore(row.quote, quote);
    if (plan.paid && moneyAtStake(quote).some((cents, at) => cents > plan.paid.stake[at])) Ops.stop("conflict", "The terms for that number are not the same any more.");
    if (grows && (await askForMore(ctx, tx, row, quote, { lines: lines, partySize: partySize }, plan, payments))) return tx.get("bookings", row.id);
    await tx.release(row.id);
    await tx.reserve(place.reservations.map((one) => Object.assign({}, one, { booking_id: row.id })));
    const updated = await tx.update("bookings", row.id, {
      lines: lines, party_size: partySize, end_at: place.end_at, resource_id: place.resource_id, quote: quote,
      agreed_at: grows ? ctx.now() : row.agreed_at
    }, { status: row.status, start_at: row.start_at });
    if (!updated) Ops.stop("conflict");
    await sameValue(ctx, tx, row, updated);
    const alerts = ctx.config.alerts || {};
    if (plan.byClient && (!Array.isArray(alerts.on) || alerts.on.includes("booking"))) await Ops.say(ctx, tx, "owner_alert", { booking_id: row.id }, { once: "owner_alert:change:" + row.id + ":" + ctx.now(), data: { what: "change" } });
    return updated;
  }

  /* What the gift card and the credits pay toward the visit follows its new price. The code was used and stays used. */
  async function sameValue(ctx, tx, before, row) {
    const was = before.quote;
    const now = row.quote;
    const count = (quote) => (quote.creditUsed ? quote.creditUsed.count : 0);
    if ((was.giftCents || 0) === (now.giftCents || 0) && count(was) === count(now)) return;
    await Ops.value.take(ctx, tx, {
      quote: Object.assign({}, now, { discountCode: null }), request: { lines: row.lines, slot: { start: row.start_at } },
      client: row.client_id ? { id: row.client_id } : null, booking_id: row.id
    });
  }

  /* The same things in the same order. withQty: and as many of each. */
  function sameLines(a, b, withQty) {
    const plain = (lines) => JSON.stringify(lines.map((line) => [
      line.id, withQty ? line.qty || 1 : 0, (line.options || []).slice().sort(), Object.keys(line.variants || {}).sort().map((id) => [id, line.variants[id]])
    ]));
    return plain(a) === plain(b);
  }

  function checkMayChange(ctx, row, lines) {
    if (!sameLines(lines, row.lines, false)) Ops.stop("not_allowed", "Only how many can be changed here. For something else, please contact us.", "lines");
    if (!can(ctx, row).change) Ops.stop("not_allowed", "It is too late to change this booking here. Please contact us.");
  }

  /* The same start, with the same person if they can do it. Another party may need another table. */
  async function placeChanged(ctx, tx, config, row, request, need) {
    await expireStale(ctx, tx, need.resourceIds);
    const date = dateOf(ctx, row.start_at);
    const state = await stateBetween(ctx, tx, need, date, date, row.id);
    // Seen from the moment it starts, because the visit may be going on already.
    const nowMs = Math.min(ctx.now(), row.start_at);
    let place = Engine.place(config, request, state, nowMs);
    if (!place.ok && need.mode === "table") place = Engine.place(config, Object.assign({}, request, { slot: { start: row.start_at } }), state, nowMs);
    if (place.ok) return place;
    const isTable = need.mode === "table";
    const words = isTable ? SAY.changeTable : ["session", "day"].includes(need.mode) ? SAY.changePlaces : SAY.changeFits;
    if (place.code === "slot_taken") Ops.stop("slot_taken", words, "lines", { next: [] });
    if (place.code === "closed") Ops.stop("closed", isTable ? words : "The new visit would run past closing time. Move the booking first, or pick something shorter.", "lines");
    return refusePlace(place);
  }

  /* ---------- forms ---------- */

  function formsFor(ctx, row) {
    const ids = unique(servicesOf(ctx.config, row.lines).reduce((all, service) => all.concat(service.forms || []), []));
    return ids.map((id) => ctx.config.index.forms[id]).filter(Boolean);
  }

  async function forms(ctx, row, store) {
    const wanted = formsFor(ctx, row);
    if (!wanted.length) return [];
    const filled = await (store || ctx.store).find("form_answers", { booking_id: row.id });
    return wanted.map((form) => ({ id: form.id, name: form.name, done: filled.some((one) => one.form_id === form.id) }));
  }

  async function manageForm(ctx, args) {
    const row = await byManage(ctx, args.token);
    if (!COMING.includes(row.status)) Ops.stop("not_allowed", "This booking is not coming up any more, so there is no form to fill in.");
    const form = formsFor(ctx, row).find((one) => one.id === args.formId);
    if (!form) Ops.stop("not_found", "That form is not part of this booking.", "formId");
    const answers = checkAnswers(form.fields, args.answers);
    if (form.sign && !args.signedName) Ops.stop("bad_request", "Please type your name to sign the form.", "signedName");
    const signed = args.signedName || null;
    const list = await ctx.store.tx(async (tx) => {
      await tx.lock("form:" + row.id);
      const last = (await tx.find("form_answers", { booking_id: row.id, form_id: form.id }, { order: "-created_at", limit: 1 }))[0];
      const isSame = last && last.version === form.version && last.signed_name === signed && sameJson(last.answers, answers);
      if (!isSame) {
        await tx.insert("form_answers", {
          client_id: row.client_id, booking_id: row.id, form_id: form.id, version: form.version, answers: answers, signed_name: signed, signed_at: signed ? ctx.now() : null
        });
      }
      return forms(ctx, row, tx);
    });
    return Ops.ok({ forms: list });
  }

  function sameJson(a, b) {
    const plain = (value) => JSON.stringify(Object.keys(value || {}).sort().map((key) => [key, value[key]]));
    return plain(a) === plain(b);
  }

  /* ---------- the link in the customer's email ---------- */

  async function byManage(ctx, token) {
    const row = await Ops.byToken(ctx, ctx.store, "manage", token);
    if (!row) Ops.stop("not_found", SAY.link);
    return row;
  }

  async function bookingView(ctx, row, audience) {
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
    return Ops.view.booking(row, audience || "public", { config: ctx.config, payments: payments, now: ctx.now(), card: await cardFor(ctx.store, row) });
  }

  async function manageGet(ctx, args) {
    const row = await byManage(ctx, args.token);
    const may = can(ctx, row);
    const answer = {
      booking: await bookingView(ctx, row), can: may, cancelOutcome: may.cancel ? await outcome(ctx, row) : null, forms: await forms(ctx, row)
    };
    // Only for a shop that asks for them, and only for somebody in the client book (ops-clients.js).
    const added = row.client_id && ctx.config.booking.pictures ? await Ops.people.pictures(ctx, [row]) : null;
    if (added) answer.pictures = added.get(row.id);
    return Ops.ok(answer);
  }

  async function manageCancel(ctx, args) {
    const row = await byManage(ctx, args.token);
    // unpaid: pressed at the payment step. What was paid a second ago must not be cancelled by that, with a fee.
    const gone = args.unpaid === true || row.status === "pending" || wasGivenUp(row) ? await letGo(ctx, row) : null;
    const done = gone || (await cancel(ctx, row, { by: "client", fee: "policy" }));
    return Ops.ok({ booking: await bookingView(ctx, done.booking), outcome: done.outcome, message: done.message });
  }

  async function manageMove(ctx, args) {
    const row = await byManage(ctx, args.token);
    const done = await move(ctx, row, args.slot, { by: "client" });
    return Ops.ok({ booking: await bookingView(ctx, done.booking) });
  }

  /* The same visit for more or fewer people, or in another quantity. */
  async function manageChange(ctx, args) {
    const row = await byManage(ctx, args.token);
    if (!args.lines && !args.partySize) Ops.stop("bad_request", "Please say how many.", "partySize");
    const done = await change(ctx, row, { lines: args.lines, partySize: args.partySize }, { by: "client", agreed: args.agreed === true });
    // A hold comes first: the booking is still the old one, and the quote is what it will be.
    const payment = done.step ? await Ops.pay.open(ctx, done.step, { policy: { sentences: done.quote.policy.sentences } }) : null;
    return Ops.ok({ booking: await bookingView(ctx, done.booking), quote: quoteView(done.quote), payment: payment });
  }

  /* A different card. Asked for twice, it is the same step. */
  async function manageCard(ctx, args) {
    const row = await byManage(ctx, args.token);
    if (!can(ctx, row).card) Ops.stop("not_allowed", "There is no card to change on this booking.");
    const payment = await ctx.store.tx(async (tx) => {
      await lockMoney(tx, row.id);
      const open = (await tx.find("payments", { booking_id: row.id, kind: "card_setup", status: "open" }, { order: "-created_at", limit: 1 }))[0];
      return open || Ops.pay.start(ctx, tx, { kind: "card_setup", mode: "setup", amountCents: 0, client: { id: row.client_id }, booking_id: row.id });
    });
    return Ops.ok({ payment: await Ops.pay.open(ctx, payment, await cardQuote(ctx, row)) });
  }

  /* What stands next to that step. Booked by the shop with the terms still open, saving a card is agreeing to them, so
     they are the terms. For anybody else they were agreed long ago, and "charged now" would be false: nothing is. */
  async function cardQuote(ctx, row) {
    if (row.quote.offer) return asAgreed(row.quote);
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
    return { policy: { sentences: Engine.cardTerms(row, payments, ctx.now(), ctx.config) } };
  }

  /* ---------- the waiting list ---------- */

  const NO_WAIT = {
    closed: "We are closed that day. Please pick another day.",
    too_soon: "It is too late to book for that day. Please pick another one.",
    too_far: "That is further ahead than we take bookings. Please pick an earlier day.",
    out_of_area: "We do not come to that area.",
    not_that_day: "We are not in your area that day. Please pick another day."
  };

  /* From when until when. The days before today are over, so a wait for several days starts today at the earliest. */
  function waitSpan(ctx, args) {
    const until = args.until && args.until !== args.date ? args.until : null;
    if (!until) return { from: args.date, until: null };
    if (until < args.date) Ops.stop("bad_request", "The last day is before the first one. Please pick the days again.", "until");
    if (daysBetween(args.date, until) >= MAX_WAIT_SPAN) Ops.stop("bad_request", "Please pick " + MAX_WAIT_SPAN + " days at most.", "until");
    const today = Engine.time.today(ctx.config.tz, ctx.now());
    if (args.date >= today || until < today) return { from: args.date, until: until };
    return { from: today, until: until === today ? null : until };
  }

  /* The free times on these days, each with its date, and why there are none on the others. */
  async function openingsOn(ctx, args, from, last) {
    const config = isStaff(ctx) ? deskConfig(ctx.config) : ctx.config;
    const request = requestOf(args);
    const need = needOf(config, request);
    const state = await stateBetween(ctx, ctx.store, need, from, last);
    const slots = [];
    const reasons = [];
    const short = [];
    for (let date = from; date <= last && slots.length < MAX_OPENINGS; date = Engine.time.addDays(date, 1)) {
      const found = Engine.slots(config, Object.assign({}, request, { date: date, resourceId: args.resourceId }), state, ctx.now());
      if (found.error) stopWith(found.error);
      found.slots.forEach((slot) => slots.push(Object.assign({ date: date }, slotView(slot, need.mode))));
      if (!found.slots.length) reasons.push(found.reason);
      if (found.message) short.push(found);
    }
    return { slots: from === last ? slots : slots.slice(0, MAX_OPENINGS), reasons: reasons, message: short.length ? noneLongEnough(short, reasons.length) : null };
  }

  async function waitJoin(ctx, args) {
    const idem = await Ops.idem(ctx, ctx.store, "waits", args.idem, args);
    if (idem.row) return waitAnswer(ctx, idem.row);
    const by = ctx.auth && ctx.auth.kind === "client" ? "client" : "public";
    const person = await readPerson(ctx, args, by);
    if (!person.contact.email && ctx.config.texts !== true) Ops.stop("bad_request", "Please give an email address, so that we can tell you.", "client.email");
    const span = waitSpan(ctx, args);
    const found = await openingsOn(ctx, args, span.from, span.until || span.from);
    if (found.slots.length) Ops.stop("conflict", "There are free times on " + (span.until ? "those days" : "that day") + ". You can book one now.", "date", { slots: found.slots });
    if (!found.reasons.includes("full")) {
      if (found.message) Ops.stop("closed", found.message, "date", { reason: "short_day" });
      const reason = found.reasons.includes("too_far") ? "too_far" : found.reasons[0];
      Ops.stop(reason === "not_that_day" ? "out_of_area" : reason, NO_WAIT[reason], "date");
    }
    const row = await ctx.store.tx((tx) => insertWait(ctx, tx, args, person, idem, span));
    return waitAnswer(ctx, row);
  }

  async function insertWait(ctx, tx, args, person, idem, span) {
    const client = await Ops.client(ctx, tx, person.contact);
    await tx.lock("waits:" + client.id);
    const twin = (await tx.find("waits", { idem: idem.hash }, { limit: 1 }))[0];
    if (twin) return twin;
    const today = Engine.time.today(ctx.config.tz, ctx.now());
    const open = (await tx.find("waits", { kind: "visit", client_id: client.id, status: { in: OPEN_WAITS } })).filter((row) => lastDay(row) >= today);
    if (open.some((row) => row.day <= span.from && lastDay(row) >= (span.until || span.from))) {
      Ops.stop("conflict", "You are on the list for " + (span.until ? "those days" : "that day") + " already. We will tell you when a time opens.", "date");
    }
    if (open.length >= MAX_WAITS) Ops.stop("not_allowed", "You are on the list three times already. Leave one of them first.", "date");
    const id = ctx.id("wt");
    const token = await Ops.token(ctx, "wait", { id: id, link_v: 1 });
    const need = needOf(ctx.config, requestOf(args));
    return tx.insert("waits", {
      id: id, kind: "visit", client_id: client.id, contact: person.contact, lines: args.lines, day: span.from, until_day: span.until, resource_id: args.resourceId || null,
      party_size: args.partySize || 1, zone: need.zone, token_hash: token.hash, link_v: 1, idem: idem.hash, idem_args: idem.argsHash
    });
  }

  function waitView(ctx, row) {
    return Object.assign({}, Ops.view.wait(row, "public", { config: ctx.config }), { until: row.until_day || null });
  }

  async function waitAnswer(ctx, row) {
    const open = OPEN_WAITS.includes(row.status);
    return Ops.ok({ wait: waitView(ctx, row), token: open ? (await Ops.token(ctx, "wait", row)).token : null });
  }

  /* What someone waits for, as a request. A party of 1 may simply be "not said". */
  function waitArgs(row) {
    return { lines: row.lines, partySize: row.party_size, zone: row.zone, resourceId: row.resource_id };
  }

  /* What is free for someone on the list now, on every day that will do. */
  async function waitSlots(ctx, row) {
    if (row.kind !== "visit" || !OPEN_WAITS.includes(row.status)) return [];
    const today = Engine.time.today(ctx.config.tz, ctx.now());
    if (lastDay(row) < today) return [];
    try {
      return (await openingsOn(ctx, waitArgs(row), row.until_day && row.day < today ? today : row.day, lastDay(row))).slots;
    } catch (err) {
      if (!err || !err.coreStop) throw err; // the shop does not offer it any more: there is nothing to pick from
      return [];
    }
  }

  async function byWait(ctx, token) {
    const row = await Ops.byToken(ctx, ctx.store, "wait", token);
    if (!row) Ops.stop("not_found", SAY.link);
    return row;
  }

  async function waitGet(ctx, args) {
    const row = await byWait(ctx, args.token);
    return Ops.ok({ wait: waitView(ctx, row), slots: await waitSlots(ctx, row) });
  }

  async function waitLeave(ctx, args) {
    const row = await byWait(ctx, args.token);
    await ctx.store.update("waits", row.id, { status: "gone" }, { status: OPEN_WAITS });
    return Ops.ok({});
  }

  /* ---------- the sweep: who hears about an opening ---------- */

  /* Who has waited past their last day, then who can be told. */
  async function sweepWaits(ctx) {
    const today = Engine.time.today(ctx.config.tz, ctx.now());
    let count = 0;
    for (const old of await ctx.store.find("waits", { kind: "visit", status: { in: OPEN_WAITS }, day: { lt: today } }, { limit: 500 })) {
      // A wait for several days goes on with the days that are left. Everything that asks for its day (the lifetime of
      // its link, the shop's list) then sees one that is still to come.
      const isOver = lastDay(old) < today;
      const updated = await ctx.store.update("waits", old.id, isOver ? { status: "gone" } : { day: today }, { status: OPEN_WAITS });
      if (updated && isOver) count += 1;
    }
    const rows = await ctx.store.find("waits", { kind: "visit", status: { in: OPEN_WAITS }, day: { gte: today } }, { order: "created_at", limit: 1000 });
    return count + (await tellWaiting(ctx, rows, today));
  }

  /* Whoever has waited longest is told first, about the first opening that fits. What they were told about, and the
     other openings of that day, are theirs to take for two hours: they do not count for the next person until then. */
  async function tellWaiting(ctx, rows, today) {
    const farthest = Engine.time.addDays(today, ctx.config.booking.horizonDays); // nothing can be booked after it
    const asked = rows.map((row) => ({ row: row, request: requestOf(waitArgs(row)), last: lastDay(row) < farthest ? lastDay(row) : farthest }));
    asked.forEach((one) => { one.need = Engine.need(ctx.config, one.request); });
    const known = asked.filter((one) => one.need.ok && one.row.day <= one.last);
    const waiting = known.filter((one) => one.row.status === "waiting");
    if (!waiting.length) return 0;
    const all = { mode: known.some((one) => one.need.mode === "days") ? "days" : "", resourceIds: unique(known.reduce((ids, one) => ids.concat(one.need.resourceIds), [])) };
    const first = known.reduce((day, one) => (one.row.day < day ? one.row.day : day), known[0].row.day);
    const last = known.reduce((day, one) => (one.last > day ? one.last : day), known[0].last);
    const state = await stateBetween(ctx, ctx.store, all, first, last);

    const seen = new Map(); // many people wait for the same thing
    const openings = (one, day) => {
      const key = JSON.stringify([one.request, one.row.resource_id, day]);
      if (!seen.has(key)) seen.set(key, Engine.slots(ctx.config, Object.assign({}, one.request, { date: day, resourceId: one.row.resource_id, each: true }), state, ctx.now()).slots);
      return seen.get(key).map((slot) => Object.assign({ who: one.row.id, units: one.need.units, mode: one.need.mode, day: day }, slot));
    };
    let promised = [];
    const recent = known.filter((one) => one.row.status === "told" && one.row.told_at > ctx.now() - WAIT_TURN);
    const daysTold = await whichDays(ctx, recent.map((one) => one.row));
    for (const one of recent) for (const day of daysTold.get(one.row.id)) promised = promised.concat(openings(one, day));
    let count = 0;
    for (const one of waiting) {
      for (let day = one.row.day; day <= one.last; day = Engine.time.addDays(day, 1)) {
        const free = openings(one, day);
        const opening = free.find((slot) => isUnpromised(slot, promised));
        if (!opening) continue;
        if (await tell(ctx, one.row, opening)) {
          promised = promised.concat(free);
          count += 1;
        }
        break;
      }
    }
    return count;
  }

  /* The day each of them was told about. For a wait of several days the message says when it was. */
  async function whichDays(ctx, rows) {
    const out = new Map(rows.map((row) => [row.id, [row.day]]));
    const long = rows.filter((row) => row.until_day);
    if (!long.length) return out;
    const sent = await ctx.store.find("messages", { once: { in: long.map((row) => "wait_open:" + row.id) } });
    sent.forEach((message) => {
      const row = message.data && long.find((one) => one.id === message.data.wait_id);
      if (row && given(message.data.when)) out.set(row.id, listedOn(ctx, message.data.when).filter((day) => row.day <= day && day <= row.until_day));
    });
    return out;
  }

  function isUnpromised(slot, promised) {
    // The hours of a day share its places, so any of them counts against the others.
    const meets = (other) => (slot.mode === "day" ? other.day === slot.day : other.start < slot.end && slot.start < other.end);
    const same = promised.filter((other) => other.resourceId === slot.resourceId && meets(other));
    if (slot.mode !== "session" && slot.mode !== "day") return !same.length;
    const units = new Map(same.map((other) => [other.who, other.units]));
    return slot.left - Array.from(units.values()).reduce((sum, count) => sum + count, 0) >= slot.units;
  }

  async function tell(ctx, row, slot) {
    return ctx.store.tx(async (tx) => {
      const updated = await tx.update("waits", row.id, { status: "told", told_at: ctx.now() }, { status: "waiting" });
      if (!updated) return false;
      await Ops.say(ctx, tx, "wait_open", { client_id: row.client_id }, { once: "wait_open:" + row.id, data: { wait_id: row.id, when: slot.start } });
      return true;
    });
  }

  Ops.onSweep("book.waits", 60, sweepWaits);

  /* ---------- the operations ---------- */

  const QUERY = { lines: "lines", resourceId: "id?", partySize: "int:1:1000?", postal: "postal?", zone: "id?" };
  // The link of the visit that is being moved, or for the desk its id. Plain text, because one that does not fit is no
  // mistake to report: it changes nothing.
  const FREE = Object.assign({ moving: "text:200?" }, QUERY);

  async function quoteGet(ctx, args) {
    const byClient = ctx.auth && ctx.auth.kind === "client" ? ctx.auth.client : null;
    const facts = await factsFor(ctx, args, byClient, null);
    return quoteFor(isStaff(ctx) ? deskConfig(ctx.config) : ctx.config, args, facts);
  }

  async function bookStart(ctx, args) {
    const by = ctx.auth && ctx.auth.kind === "client" ? "client" : "public";
    const made = await make(ctx, args, { by: by, pay: "site" });
    const isOwn = by === "client" && made.booking.client_id === ctx.auth.client.id;
    return Ops.ok({
      booking: await bookingView(ctx, made.booking, isOwn ? "client" : "public"), quote: Ops.book.quoteView(made.quote),
      payment: made.payment, token: made.token, message: made.message
    });
  }

  /* The quote as the page got it from quote.get, without what is kept inside it for later. */
  function quoteView(quote) {
    const out = Object.assign({}, quote);
    ["offer", "outcome", "toApply", "change"].forEach((name) => delete out[name]);
    return out;
  }

  Ops.book = {
    make: make, cancel: cancel, move: move, change: change, outcome: outcome, slots: slotsFor,
    forms: forms, can: can, days: daysFor, next: nextFor, quoteView: quoteView, waitSlots: waitSlots, answersAgain: answersAgain
  };

  Ops.register({
    "slots.day": { who: "public", limit: "read", args: Object.assign({ date: "date", each: "bool?", all: "bool?" }, FREE), run: slotsFor },
    "slots.days": { who: "public", limit: "read", args: Object.assign({ from: "date", count: "int:1:42" }, FREE), run: daysFor },
    "slots.next": { who: "public", limit: "read", args: Object.assign({ scan: "int:1:30?", count: "int:1:6?" }, FREE), run: nextFor },
    "quote.get": {
      who: "public", limit: "read", run: quoteGet,
      args: {
        kind: "enum:booking|order|gift|pack|plan|code?", lines: "lines?", partySize: "int:1:1000?", "slot?": { start: "ms?", resourceId: "id?" },
        zone: "id?", postal: "postal?", tipCents: "cents:0:5000000?", tipPercent: "int:0:100?", code: "code?", giftCode: "code?", useCredit: "bool?",
        amountCents: "cents:0:5000000?", serviceId: "id?", packId: "id?", planId: "id?"
      }
    },
    "book.start": {
      who: "public", limit: "start", writes: true, run: bookStart,
      args: {
        lines: "lines", slot: "slot", partySize: "int:1:1000?", postal: "postal?", address: "address?", client: "person?", vehicle: "vehicle?",
        answers: "json:8000?", note: "text:500?", code: "code?", giftCode: "code?", useCredit: "bool?", cardId: "id?", marketingOk: "bool?",
        agreed: "bool?", expectCents: "cents:0:5000000?", idem: "uuid"
      }
    },
    "manage.get": { who: "public", limit: "token", args: { token: "token" }, run: manageGet },
    "manage.cancel": { who: "public", limit: "token", writes: true, args: { token: "token", unpaid: "bool?" }, run: manageCancel },
    "manage.move": { who: "public", limit: "token", writes: true, args: { token: "token", slot: "slot" }, run: manageMove },
    "manage.change": { who: "public", limit: "token", writes: true, args: { token: "token", lines: "lines?", partySize: "int:1:1000?", agreed: "bool?" }, run: manageChange },
    "manage.card": { who: "public", limit: "token", writes: true, args: { token: "token" }, run: manageCard },
    "manage.form": { who: "public", limit: "token", writes: true, args: { token: "token", formId: "id", answers: "json:20000", signedName: "name?" }, run: manageForm },
    "wait.join": {
      who: "public", limit: "start", writes: true, run: waitJoin,
      args: Object.assign({ date: "date", until: "date?", client: "person?", idem: "uuid" }, QUERY)
    },
    "wait.get": { who: "public", limit: "token", args: { token: "token" }, run: waitGet },
    "wait.leave": { who: "public", limit: "token", writes: true, args: { token: "token" }, run: waitLeave }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
