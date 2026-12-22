/* The front desk (API.md section 9, "Staff"): signing in, the day, the calendar,
   bookings taken by phone, time off, taking money at the chair, the waiting list.

   What is here and what is not
     The rules for a booking (free times, prices, fees) are in ops-book.js and
     engine.js, and every cent moves through ops-pay.js. This file puts them
     together for the person behind the counter, and checks what that person may do.

   Three roles. "staff" runs the desk. "owner" may also let a fee go, close a day
   and add an extra above $200 or below zero. A "station" (a tablet on the counter)
   is nobody in particular, so it may do nothing here but say what it is and sign out.
   The registry already refuses anyone who is not signed in.

   Taking a payment twice
     admin.checkout.pay writes its idem key in the events table, which can not be
     changed or emptied, before it asks for money. The same key again gives the
     first answer, whatever happened in between.

   How a time is shown to the desk: "the shop's day" runs until the last closing
   time, so a table at half past midnight belongs to the evening before. */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  const Engine = root.CoreEngine;
  if (!Ops || !Engine) throw new Error("ops-staff.js: load engine.js and ops.js first");

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  const DAY_MINUTES = 24 * 60;

  const CODE_LIFE = 10 * MINUTE;            // a staff sign-in code (API.md section 6)
  const CODE_TRIES = 5;
  const SAY_GAP = 10 * MINUTE;              // one "we are late" is enough for a while
  const UNDO_TIME = 20 * 1000;              // a status message waits this long, in case it was a mistap
  const OWN_PHONE_LIFE = 14 * DAY;          // "keep me signed in", on the person's own phone
  const OWN_PHONE_IDLE = 3 * DAY;
  const CALENDAR_DAYS = 42;
  const LONGEST_BLOCK = 400 * DAY;
  const BIG_EXTRA_CENTS = 20000;            // above this an extra needs the owner
  const MIN_CARD_CENTS = 50;                // a card can not be charged less
  const LOW_STOCK = 3;
  const FEE_KINDS = ["fee_late_cancel", "fee_no_show"];
  const MONEY_MODES = ["pay", "saved", "hold", "cash", "reader"];   // money that came in. A gift card was paid for earlier
  const OPEN_VISIT = ["confirmed", "arrived"];
  const PAYABLE = ["confirmed", "arrived", "done"];
  const WAITING = ["waiting", "told"];

  /* ---------- small helpers ---------- */

  function sum(list, pick) {
    return list.reduce((total, entry) => total + pick(entry), 0);
  }

  function unique(list) {
    return Array.from(new Set(list.filter((entry) => entry !== null && entry !== undefined)));
  }

  function groupBy(rows, field) {
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row[field])) groups.set(row[field], []);
      groups.get(row[field]).push(row);
    }
    return groups;
  }

  function money(ctx, cents) {
    return Engine.money(cents, ctx.config);
  }

  function timeText(ctx, ms, style) {
    return Engine.time.label(ms, ctx.config.tz, ctx.config.locale, style || "full");
  }

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many);
  }

  function isOwner(ctx) {
    return ctx.auth.staff.role === "owner";
  }

  function needOwner(ctx, message) {
    if (!isOwner(ctx)) Ops.stop("not_allowed", message);
  }

  /* The amount the person saw, when the page sends it along. If it is another one by now, nothing happens. */
  function checkSeen(ctx, expected, cents) {
    if (expected === undefined || expected === null || expected === cents) return;
    Ops.stop("conflict", "The amount changed. It is " + money(ctx, cents) + " now.", "expectCents", { cents });
  }

  async function findBooking(store, id) {
    const row = await store.get("bookings", id);
    if (!row) Ops.stop("not_found", "There is no booking with that number.");
    return row;
  }

  /* An erased or joined record is an empty row. Nothing new may be hung on it. */
  function isGone(client) {
    return !client || (!client.name && !client.email && !client.phone);
  }

  function nameOf(row, client) {
    return (row && row.contact && row.contact.name) || (client && client.name) || "Walk-in";
  }

  function resourceName(ctx, id) {
    const resource = ctx.config.index.resources[id];
    if (resource) return resource.name;
    const place = placesOf(ctx.config).find((entry) => entry.id === id);
    return place ? place.name : null;
  }

  function serviceNames(row) {
    return Ops.view.booking(row, "staff").lines.map((line) => line.name || line.id);
  }

  /* The lock ops-pay.js takes for everything that touches the money of one booking. */
  function lockMoney(tx, bookingId) {
    return tx.lock("money:" + bookingId);
  }

  /* Rows of `table` for many ids at once. */
  function findIn(store, table, field, ids, more) {
    if (!ids.length) return Promise.resolve([]);
    return store.find(table, Object.assign({ [field]: { in: ids } }, more));
  }

  /* ---------- the shop's day ---------- */

  function dowOf(date) {
    return new Date(date + "T00:00:00Z").getUTCDay();
  }

  function overlapOf(some, others) {
    const out = [];
    for (const a of some) {
      for (const b of others) {
        const from = Math.max(a[0], b[0]);
        const to = Math.min(a[1], b[1]);
        if (from < to) out.push([from, to]);
      }
    }
    return out;
  }

  /* When a person, table, van or bay can be booked on a date, in minutes. The same rule the
     engine plans with: their own hours replace the shop's, a closed day is closed for everyone. */
  function hoursOf(config, resource, date) {
    if (resource.off && resource.off.includes(date)) return [];
    const shop = Engine.hoursOn(config, date);
    if (!resource.hours) return shop;
    if (config.closed.includes(date)) return [];
    const own = resource.hours[dowOf(date)] || [];
    return Object.prototype.hasOwnProperty.call(config.hoursOn, date) ? overlapOf(own, shop) : own;
  }

  /* How many minutes past midnight the last one closes. */
  function lateMinutes(config, date) {
    const all = [Engine.hoursOn(config, date)].concat(config.resources.map((resource) => hoursOf(config, resource, date)));
    return Math.max(0, ...all.map((ranges) => (ranges.length ? ranges[ranges.length - 1][1] - DAY_MINUTES : 0)));
  }

  function dayRange(config, date) {
    const before = Engine.time.addDays(date, -1);
    return {
      date,
      midnight: Engine.time.toMs(date, 0, config.tz),
      from: Engine.time.toMs(date, lateMinutes(config, before), config.tz),
      to: Engine.time.toMs(date, DAY_MINUTES + lateMinutes(config, date), config.tz)
    };
  }

  /* The day a moment belongs to. At one in the morning, with the kitchen still open, that is yesterday. */
  function shopDate(config, ms) {
    const date = Engine.time.today(config.tz, ms);
    return ms < dayRange(config, date).from ? Engine.time.addDays(date, -1) : date;
  }

  /* Is this booking on that day? A job over several days is on each of them. */
  function isOnDay(config, row, range) {
    if (row.mode === "days") return row.start_at < range.to && row.end_at > range.from;
    if (row.mode === "day") return Engine.time.parts(row.start_at, config.tz).date === range.date;
    return row.start_at >= range.from && row.start_at < range.to;
  }

  /* ---------- signing in ---------- */

  async function signedIn(ctx, tx, staff, keep) {
    const session = await Ops.signIn(ctx, tx, "staff", staff.id);
    if (keep) {
      const row = (await tx.find("sessions", { token_hash: await ctx.hash(session.token) }, { limit: 1 }))[0];
      session.expiresAt = ctx.now() + OWN_PHONE_LIFE;
      await tx.update("sessions", row.id, { expires_at: session.expiresAt, idle_minutes: OWN_PHONE_IDLE / MINUTE });
    }
    return Ops.ok({ session, staff: Ops.view.staff(staff, "staff") });
  }

  /* The PIN of a demo. The registry already refuses this outside one; it is checked again because it opens the console. */
  async function pinOp(ctx, args) {
    if (ctx.demo !== true) Ops.stop("not_allowed", "That only works in a demo.");
    if (!ctx.config.demoPin || args.pin !== String(ctx.config.demoPin)) return Ops.fail("code_invalid", "That PIN is not right. Please try again.", "pin");
    return ctx.store.tx(async (tx) => {
      await tx.lock("staff:owner");
      const known = (await tx.find("staff", { role: "owner", active: true }, { order: "created_at", limit: 1 }))[0];
      const owner = known || (await tx.insert("staff", { name: "Owner", role: "owner", active: true }));
      return signedIn(ctx, tx, owner, false);
    });
  }

  /* A code by email. The answer never says whether we know the address. Only the newest code works. */
  async function linkOp(ctx, args) {
    const staff = await staffByEmail(ctx, args.email);
    // The same sums are done for an unknown address, so that the time it takes does not give it away either.
    if (!staff) await Ops.signInCode(ctx, { id: ctx.id("ss") });
    if (staff) {
      await ctx.store.tx(async (tx) => {
        for (const old of await tx.find("sessions", { kind: "staff_code", subject_id: staff.id })) await tx.remove("sessions", old.id);
        const id = ctx.id("ss");
        const code = await Ops.signInCode(ctx, { id });
        await tx.insert("sessions", { id, kind: "staff_code", subject_id: staff.id, token_hash: code.hash, expires_at: ctx.now() + CODE_LIFE });
        await Ops.say(ctx, tx, "staff_code", { session_id: id }, { to: { email: staff.email }, once: "staff_code:" + id });
      });
    }
    return Ops.ok({ sent: true });
  }

  async function staffByEmail(ctx, email) {
    const row = (await ctx.store.find("staff", { email: email.toLowerCase(), active: true }, { limit: 1 }))[0];
    return row || null;
  }

  async function openOp(ctx, args) {
    const refuse = () => Ops.fail("code_invalid", "That code is not right, or it is older than 10 minutes. Check it, or ask for a new one.", "code");
    const staff = await staffByEmail(ctx, args.email);
    const waiting = staff ? (await ctx.store.find("sessions", { kind: "staff_code", subject_id: staff.id }, { order: "-created_at", limit: 1 }))[0] : null;
    if (!waiting || waiting.used_at || ctx.now() >= waiting.expires_at) return refuse();
    // The try is counted before the code is looked at, so many guesses at the same moment can not slip past.
    const counted = await ctx.store.bump("sessions", waiting.id, "tries", 1);
    if (!counted || counted.tries > CODE_TRIES) return refuse();
    if (!(await Ops.signInCode(ctx, waiting, args.code)).matches) return refuse();
    return ctx.store.tx(async (tx) => {
      const used = await tx.update("sessions", waiting.id, { used_at: ctx.now() }, { used_at: null });
      const now = await tx.get("staff", staff.id);
      if (!used || !now || !now.active) return refuse();
      return signedIn(ctx, tx, now, args.keep === true);
    });
  }

  /* What the console shows and hides. The server checks each of these again when it is asked. */
  function meOp(ctx) {
    const owner = isOwner(ctx);
    const can = { desk: ctx.auth.staff.role !== "station" };
    for (const name of ["waiveFee", "bigExtra", "refund", "cancelOrder", "sharePhoto", "closeDay", "catalog", "vouchers", "money", "messages", "staff", "audit", "clientFiles"]) can[name] = owner;
    return Ops.ok({ staff: Ops.view.staff(ctx.auth.staff, "staff"), role: ctx.auth.staff.role, can });
  }

  /* This device, or with `everywhere` every device this person is signed in on. */
  async function outOp(ctx, args) {
    const everywhere = args.everywhere === true && ctx.auth.staff.role !== "station";
    await ctx.store.tx((tx) => Ops.signOut(ctx, tx, everywhere ? { subjectId: ctx.auth.staff.id } : { sessionId: ctx.auth.session.id }));
    return Ops.ok({});
  }


  /* ---------- what the desk should know about a person ---------- */

  const NOTHING_TO_SAY = /^(?:no|none|nope|nothing|n\/?a|not? any|-|no allergies|none known)?[.\s]*$/i;

  /* The notes to read before the visit, shortest list that keeps people safe: what staff pinned,
     the line about the client, the choices they keep, and any allergy they wrote on a form. */
  function careNotes(ctx, client, pinned, answers) {
    if (!client) return [];
    const notes = [];
    const add = (kind, text) => { if (text) notes.push({ kind, text: String(text) }); };
    allergiesIn(ctx.config, answers).forEach((text) => add("allergies", text));
    pinned.forEach((note) => add("pinned", note.body));
    add("summary", client.summary);
    const prefs = client.prefs || {};
    ctx.config.preferences.filter((pref) => prefs[pref.id] === true).forEach((pref) => add("preference", pref.label));
    return notes;
  }

  /* From the newest answer to each form. */
  function allergiesIn(config, answers) {
    const newest = new Map();
    for (const row of answers) {
      const known = newest.get(row.form_id);
      if (!known || known.created_at <= row.created_at) newest.set(row.form_id, row);
    }
    const out = [];
    for (const row of newest.values()) {
      const form = config.index.forms[row.form_id];
      for (const field of (form && form.fields) || []) {
        const said = (row.answers || {})[field.id];
        if (!/allerg/i.test(field.id + " " + field.label)) continue;
        if (said === true) out.push(field.label);
        else if (typeof said === "string" && !NOTHING_TO_SAY.test(said.trim())) out.push(said.trim());
      }
    }
    return unique(out);
  }

  /* The forms this visit asks for, and which are filled in. Answers belong to one booking. */
  function formsOf(config, row, answers) {
    const wanted = [];
    for (const line of row.lines || []) {
      const service = config.index.services[line.id];
      wanted.push(...((service && service.forms) || []));
    }
    return unique(wanted).map((id) => {
      const form = config.index.forms[id];
      const filled = answers.filter((answer) => answer.form_id === id && answer.booking_id === row.id).sort((a, b) => b.created_at - a.created_at)[0] || null;
      return { id, name: (form && form.name) || id, done: filled !== null, filled };
    });
  }

  /* Everything the rows of a day need, read once for all of them. */
  async function loadAround(ctx, bookings) {
    const store = ctx.store;
    const ids = bookings.map((row) => row.id);
    const clientIds = unique(bookings.map((row) => row.client_id));
    const [payments, clients, pinned, answers, visits, marks] = [
      await findIn(store, "payments", "booking_id", ids),
      await findIn(store, "clients", "id", clientIds),
      await findIn(store, "client_notes", "client_id", clientIds, { pinned: true }),
      await findIn(store, "form_answers", "client_id", clientIds),
      await findIn(store, "bookings", "client_id", clientIds, { status: "done" }),
      await findIn(store, "audit", "target", ids, { action: "booking.status" })
    ];
    return {
      payments: groupBy(payments, "booking_id"), clients: new Map(clients.map((row) => [row.id, row])), pinned: groupBy(pinned, "client_id"),
      answers: groupBy(answers, "client_id"), visits: groupBy(visits, "client_id"), marks: groupBy(marks, "target")
    };
  }

  /* When the booking was last marked arrived, from the record of who pressed what. */
  function arrivedAt(row, marks) {
    if (!["arrived", "done"].includes(row.status)) return null;
    const times = marks.filter((mark) => mark.detail && mark.detail.to === "arrived").map((mark) => mark.created_at);
    return times.length ? Math.max(...times) : null;
  }

  /* What is still to pay. Nothing is due on a visit that will not happen. */
  function dueOf(row, payments) {
    const sums = Engine.due(row, payments);
    return PAYABLE.includes(row.status) || row.status === "pending" ? sums : Object.assign({}, sums, { dueCents: 0 });
  }

  /* How many people a booking brings, in one number for every kind of booking. A table and an appointment say it
     themselves. In a session, a ticketed event and a catering day it is the places or guests on the lines. A day can
     also be for things, like 6 boxes to pick up: then it is whoever comes for them. */
  const COUNTS_PEOPLE = /guest|people|person|place|seat|ticket|adult|kid|child|plate|head/i;

  function peopleOf(ctx, row) {
    const services = ctx.config.index.services;
    const lines = ["session", "day"].includes(row.mode) ? ((row.quote && row.quote.lines) || []).filter((line) => services[line.id]) : [];
    const counted = lines.filter((line) => {
      const label = (services[line.id].qty || {}).label;
      return !label || COUNTS_PEOPLE.test(label);
    });
    return sum(counted, (line) => line.qty || 1) || row.party_size || 1;
  }

  function dayRow(ctx, row, around) {
    const now = ctx.now();
    const view = Ops.view.booking(row, "staff", { config: ctx.config });
    const client = around.clients.get(row.client_id) || null;
    const answers = around.answers.get(row.client_id) || [];
    const sums = dueOf(row, around.payments.get(row.id) || []);
    const visits = client ? (around.visits.get(client.id) || []).filter((visit) => visit.id !== row.id && visit.start_at < row.start_at).length : null;
    const arrived = arrivedAt(row, around.marks.get(row.id) || []);
    return {
      id: row.id, ref: row.ref, status: row.status, mode: row.mode, start: row.start_at, end: row.end_at,
      resourceId: row.resource_id, resourceName: resourceName(ctx, row.resource_id),
      clientId: row.client_id, name: nameOf(row, client), phone: view.contact ? view.contact.phone : null,
      services: view.lines.map((line) => line.name || line.id), lines: view.lines,
      people: peopleOf(ctx, row), partySize: row.party_size, vehicle: view.vehicle, address: view.address, zone: row.zone, note: row.note,
      totalCents: sums.totalCents, paidCents: sums.paidCents, heldCents: sums.heldCents, dueCents: sums.dueCents,
      missingForms: OPEN_VISIT.includes(row.status) ? formsOf(ctx.config, row, answers).filter((form) => !form.done).map((form) => ({ id: form.id, name: form.name })) : [],
      visits, first: visits === 0,
      notes: careNotes(ctx, client, around.pinned.get(row.client_id) || [], answers), tags: (client && client.tags) || [],
      arrivedAt: arrived,
      waitMinutes: row.status === "arrived" && arrived !== null ? Math.max(0, Math.floor((now - arrived) / MINUTE)) : null,
      lateMinutes: row.status === "confirmed" && row.start_at < now ? Math.floor((now - row.start_at) / MINUTE) : 0,
      source: row.source, sample: row.sample
    };
  }

  /* The next one to look out for: not here yet, and their time is not over. */
  function nextOf(ctx, rows) {
    const now = ctx.now();
    const row = rows.find((entry) => entry.status === "confirmed" && entry.end > now);
    if (!row) return null;
    return { id: row.id, start: row.start, name: row.name, services: row.services, resourceId: row.resourceId, resourceName: row.resourceName, lateMinutes: row.lateMinutes };
  }

  /* ---------- today ---------- */

  async function bookingsOfDay(ctx, range) {
    const rows = await ctx.store.find("bookings", {
      status: { in: ["pending", "confirmed", "arrived", "done", "no_show"] }, start_at: { lt: range.to }, end_at: { gt: range.midnight }
    }, { order: "start_at" });
    // Someone is paying for a pending one right now. After hold_until it is over, whether or not the sweep has been by.
    return rows.filter((row) => isOnDay(ctx.config, row, range) && (row.status !== "pending" || row.hold_until > ctx.now()));
  }

  /* Money that came in twice, or for an order that could not be kept, paid for nothing. ops-order.js leaves it out as well. */
  const paidOnce = (payments) => payments.filter((row) => row.failure_code !== "undo");

  async function ordersOfDay(ctx, range) {
    if (!ctx.config.items.length) return [];
    const rows = await ctx.store.find("orders", {
      status: { in: ["received", "making", "ready", "picked_up"] }, pickup_at: { gte: range.from, lt: range.to }
    }, { order: "pickup_at" });
    const payments = groupBy(await findIn(ctx.store, "payments", "order_id", rows.map((row) => row.id)), "order_id");
    return rows.map((row) => {
      const view = Ops.view.order(row, "staff", { config: ctx.config });
      const sums = Engine.due(row, paidOnce(payments.get(row.id) || []));
      return {
        id: row.id, number: row.number, status: row.status, pickupAt: row.pickup_at, readyAt: row.ready_at, asap: row.asap, name: nameOf(row),
        lines: view.lines, note: row.note, totalCents: sums.totalCents, paidCents: sums.paidCents, dueCents: sums.dueCents, sample: row.sample
      };
    });
  }

  async function todayOp(ctx, args) {
    const date = args.date || shopDate(ctx.config, ctx.now());
    const range = dayRange(ctx.config, date);
    const bookings = await bookingsOfDay(ctx, range);
    const around = await loadAround(ctx, bookings);
    const rows = bookings.map((row) => dayRow(ctx, row, around));
    const orders = await ordersOfDay(ctx, range);
    return Ops.ok({
      date, next: nextOf(ctx, rows), bookings: rows, orders,
      alerts: await alertsFor(ctx, date, rows),
      totals: isOwner(ctx) ? await totalsFor(ctx, range, rows, orders) : null
    });
  }

  /* expected: what the day's visits and orders come to. taken: money that came in that day, tips and
     refunds shown on their own, whatever visit it was for. A gift card used is not money coming in. */
  async function totalsFor(ctx, range, rows, orders) {
    // A hold settles when it is taken, which can be days after it was placed.
    const taken = await ctx.store.find("payments", { status: "succeeded", mode: { in: MONEY_MODES }, settled_at: { gte: range.from, lt: range.to } });
    const refunds = await ctx.store.find("refunds", { created_at: { gte: range.from, lt: range.to }, status: { ne: "failed" } });
    return {
      expectedCents: sum(rows.filter((row) => PAYABLE.includes(row.status)), (row) => row.totalCents) + sum(orders, (order) => order.totalCents),
      takenCents: sum(taken, (row) => row.captured_cents - row.tip_cents),
      tipsCents: sum(taken, (row) => row.tip_cents),
      refundedCents: sum(refunds, (row) => row.amount_cents)
    };
  }

  /* ---------- what needs a look ---------- */

  const ALERT_ORDER = ["charge_failed", "refund_returned", "refund_waiting", "dispute", "hold_lapsing", "balance_due", "form_missing", "wait", "stock_low", "message_failed", "message_held"];

  function alert(kind, text, ids, at) {
    return { kind, text, bookingId: ids.booking_id || null, orderId: ids.order_id || null, paymentId: ids.payment_id || null, at: at || null };
  }

  async function alertsFor(ctx, date, rows) {
    const found = [].concat(
      await moneyAlerts(ctx), await unpaidAlerts(ctx),
      rows.filter((row) => row.missingForms.length).map((row) => alert("form_missing", row.name + " has not filled in: " + row.missingForms.map((form) => form.name).join(", ") + ".", { booking_id: row.id }, row.start)),
      await waitAlerts(ctx, date), await stockAlerts(ctx), await messageAlerts(ctx)
    );
    return found.sort((a, b) => ALERT_ORDER.indexOf(a.kind) - ALERT_ORDER.indexOf(b.kind) || (a.at || 0) - (b.at || 0));
  }

  /* The bookings, orders and payments behind some payment rows. */
  async function loadSubjects(ctx, payments) {
    const bookingIds = unique(payments.map((row) => row.booking_id));
    const orderIds = unique(payments.map((row) => row.order_id));
    const subjects = new Map();
    for (const row of await findIn(ctx.store, "bookings", "id", bookingIds)) subjects.set(row.id, { row, payments: [] });
    for (const row of await findIn(ctx.store, "orders", "id", orderIds)) subjects.set(row.id, { row, payments: [] });
    const all = (await findIn(ctx.store, "payments", "booking_id", bookingIds)).concat(await findIn(ctx.store, "payments", "order_id", orderIds));
    for (const payment of all) {
      const subject = subjects.get(payment.booking_id || payment.order_id);
      if (subject) subject.payments.push(payment);
    }
    return subjects;
  }

  async function moneyAlerts(ctx) {
    const now = ctx.now();
    const failed = (await ctx.store.find("payments", { status: "failed", waived: false, created_at: { gte: now - 14 * DAY } }, { order: "-created_at" }))
      // A customer whose own card was declined on the page has seen it there. These nobody has seen.
      .filter((row) => row.off_session || (row.due_at && row.tries >= 3));
    const holds = (await ctx.store.find("payments", { status: "authorized", mode: "hold", lapses_at: { lte: now + DAY } }))
      .filter((row) => !row.failure_code);   // one that is being taken or let go right now carries a mark
    const disputed = await ctx.store.find("payments", { disputed: true, created_at: { gte: now - 120 * DAY } });
    const returned = await sentBack(ctx, now);
    const waiting = await waitingRefunds(ctx);
    const subjects = await loadSubjects(ctx, failed.concat(holds, disputed, returned.concat(waiting).map((one) => one.payment)));
    const who = (payment) => {
      const subject = subjects.get(payment.booking_id || payment.order_id);
      return subject ? nameOf(subject.row) : "a customer";
    };
    const idsOf = (payment) => ({ booking_id: payment.booking_id, order_id: payment.order_id, payment_id: payment.id });
    const seen = new Set();
    const out = [];
    for (const payment of failed) {
      const key = (payment.booking_id || payment.order_id || payment.id) + ":" + payment.kind;
      if (seen.has(key) || isSolved(payment, subjects.get(payment.booking_id || payment.order_id))) continue;
      seen.add(key);   // the newest try speaks for the ones before it
      out.push(alert("charge_failed", failedText(ctx, payment, who(payment)), idsOf(payment), payment.updated_at));
    }
    for (const { payment, refund, cents, why } of returned) {
      const text = "A refund of " + money(ctx, cents) + " for " + who(payment) + (why === "insufficient_funds"
        ? " did not go out. Your Stripe balance did not cover it, so try it again once it does, or give it back another way."
        : " did not arrive. The customer's bank sent it back, so give it back another way, in cash or by hand.");
      out.push(alert("refund_returned", text, idsOf(payment), refund.updated_at));
    }
    for (const { payment, refund } of waiting) {
      out.push(alert("refund_waiting", "A refund of " + money(ctx, refund.amount_cents) + " for " + who(payment) + ". " + Ops.pay.SAY.waitsForBalance, idsOf(payment), refund.created_at));
    }
    for (const payment of holds) {
      const text = "The " + money(ctx, payment.amount_cents) + " hold for " + who(payment) + " ends " + timeText(ctx, payment.lapses_at) + ". Take what is due before then, or let it go.";
      out.push(alert("hold_lapsing", text, idsOf(payment), payment.lapses_at));
    }
    for (const payment of disputed) {
      out.push(alert("dispute", capital(who(payment)) + " disputed a payment of " + money(ctx, payment.captured_cents) + " with their bank. Answer it in your Stripe account.", idsOf(payment), payment.updated_at));
    }
    return out;
  }

  /* Refunds of the last two weeks that came back and are not with the customer yet: { refund, payment, cents, why }.
     What was given back since, to the card or by hand, is dealt with. Of a disputed payment the bank decides. */
  async function sentBack(ctx, now) {
    const failed = await ctx.store.find("refunds", { status: "failed", refund_ref: { ne: null }, updated_at: { gte: now - 14 * DAY } });
    if (!failed.length) return [];
    const recent = new Set(failed.map((row) => row.id));
    const payments = (await findIn(ctx.store, "payments", "id", unique(failed.map((row) => row.payment_id)))).filter((row) => !row.disputed);
    const returns = await Ops.pay.returns(ctx.store, payments);
    const stories = await Ops.pay.stories(ctx.store, failed);
    const out = [];
    for (const payment of payments) {
      for (const { refund, cents } of (returns.get(payment.id) || { refunds: [] }).refunds) {
        if (recent.has(refund.id)) out.push({ refund, payment, cents, why: stories.get(refund.id).why });
      }
    }
    return out;
  }

  /* Refunds that wait until the shop's balance covers them. Stripe tries for 45 days. */
  async function waitingRefunds(ctx) {
    const rows = await ctx.store.find("refunds", { status: "pending", refund_ref: { ne: null } });
    const stories = await Ops.pay.stories(ctx.store, rows);
    const waiting = rows.filter((row) => stories.get(row.id).waiting);
    const payments = new Map((await findIn(ctx.store, "payments", "id", unique(waiting.map((row) => row.payment_id)))).map((row) => [row.id, row]));
    return waiting.map((refund) => ({ refund, payment: payments.get(refund.payment_id) })).filter((one) => one.payment);
  }

  function capital(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function failedText(ctx, payment, who) {
    const why = payment.failure_code === "authentication_required" ? "The bank wants the customer to approve it."
      : payment.failure_code === "no_card" ? "There is no card on file." : "The card was declined.";
    const what = payment.mode === "hold" ? "A hold of " : "A charge of ";
    return what + money(ctx, payment.amount_cents) + " for " + who + " did not go through. " + why;
  }

  /* Paid another way since, or not needed any more. */
  function isSolved(payment, subject) {
    if (!subject) return false;
    const { row, payments } = subject;
    const later = payments.some((other) => other.id !== payment.id && other.kind === payment.kind && other.created_at >= payment.created_at && ["succeeded", "authorized"].includes(other.status));
    if (later) return true;
    if (FEE_KINDS.includes(payment.kind)) return payments.some((other) => other.kind === payment.kind && other.waived);
    if (payment.kind === "hold") return !OPEN_VISIT.includes(row.status);
    if (["cancelled", "expired", "no_show"].includes(row.status)) return true;
    return payment.kind !== "tip" && Engine.due(row, payments).dueCents === 0;
  }

  /* Visits that are over and not paid, balances that were due before the visit, and fees with a link nobody paid. */
  async function unpaidAlerts(ctx) {
    const now = ctx.now();
    const done = await ctx.store.find("bookings", { status: "done", end_at: { gte: now - 30 * DAY } });
    const early = await ctx.store.find("bookings", { status: { in: OPEN_VISIT }, balance_at: { lte: now } });
    const picked = await ctx.store.find("orders", { status: "picked_up", pickup_at: { gte: now - 30 * DAY } });
    const payments = groupBy(await findIn(ctx.store, "payments", "booking_id", done.concat(early).map((row) => row.id)), "booking_id");
    const orderPayments = groupBy(await findIn(ctx.store, "payments", "order_id", picked.map((row) => row.id)), "order_id");
    const out = [];
    const check = (row, own, ids, at) => {
      const due = Engine.due(row, own).dueCents;
      if (due > 0) out.push(alert("balance_due", nameOf(row) + " still owes " + money(ctx, due) + ".", ids, at));
    };
    for (const row of done.concat(early)) check(row, payments.get(row.id) || [], { booking_id: row.id }, row.balance_at || row.end_at);
    for (const row of picked) check(row, paidOnce(orderPayments.get(row.id) || []), { order_id: row.id }, row.pickup_at);
    const fees = await ctx.store.find("payments", { status: "open", kind: { in: FEE_KINDS }, waived: false, due_at: { gt: now } });
    const subjects = await loadSubjects(ctx, fees);
    for (const fee of fees) {
      const subject = subjects.get(fee.booking_id);
      const text = nameOf(subject && subject.row) + " has not paid the " + money(ctx, fee.amount_cents) + (fee.kind === "fee_no_show" ? " no-show fee" : " late fee") + " yet. They have a pay link.";
      out.push(alert("balance_due", text, { booking_id: fee.booking_id, payment_id: fee.id }, fee.created_at));
    }
    return out;
  }

  async function stockAlerts(ctx) {
    const rows = await ctx.store.find("stock", { left: { lte: LOW_STOCK } });
    const out = [];
    for (const row of rows) {
      const thing = ctx.config.index.items[row.id] || ctx.config.pools.find((pool) => pool.id === row.id);
      if (!thing) continue;
      out.push(alert("stock_low", capital(thing.name) + (row.left === 0 ? ": sold out." : ": " + row.left + " left."), {}, row.updated_at));
    }
    return out;
  }

  /* One line for all of them: when the mail service is not connected, every message is held. */
  async function messageAlerts(ctx) {
    const rows = await ctx.store.find("messages", { status: { in: ["held", "failed"] }, created_at: { gte: ctx.now() - 2 * DAY } }, { order: "-created_at" });
    const out = [];
    for (const status of ["failed", "held"]) {
      // Sample messages are never sent, and in a demo nothing is. Neither is something to fix.
      const mine = rows.filter((row) => row.status === status && !row.sample && !(ctx.demo && status === "held"));
      if (!mine.length) continue;
      const first = mine[0];
      const why = first.error ? ": " + first.error : "";
      const text = plural(mine.length, "message was", "messages were") + " not sent" + why + ".";
      const ids = mine.length === 1 ? { booking_id: first.booking_id, order_id: first.order_id, payment_id: first.payment_id } : {};
      out.push(alert(status === "failed" ? "message_failed" : "message_held", text, ids, first.created_at));
    }
    return out;
  }

  /* ---------- the waiting list ---------- */

  /* The free times that would suit someone who is waiting, as ops-book.js sees them now: on one day, or without a date
     on every day they wait for. */
  async function slotsForWait(ctx, wait, date) {
    let answer;
    try {
      if (!date && wait.until_day) answer = { slots: await Ops.book.waitSlots(ctx, wait) };
      else answer = await Ops.book.slots(ctx, {
        lines: requestLines(wait.lines), date: date || wait.day, resourceId: wait.resource_id || undefined,
        partySize: wait.party_size || undefined, zone: wait.zone || undefined
      });
    } catch (err) {
      if (!err || !err.coreStop) throw err;
      return [];   // the shop does not offer it any more
    }
    return (answer.slots || []).filter((slot) => slot.start > ctx.now()).slice(0, 3)
      .map((slot) => ({ start: slot.start, end: slot.end, resourceId: slot.resourceId, label: slot.label }));
  }

  /* Who waits for a day, those who wait over several days included. Without a date: everyone whose last day is to come. */
  async function waitsOn(ctx, date) {
    const from = date || shopDate(ctx.config, ctx.now());
    const find = (where) => ctx.store.find("waits", Object.assign({ kind: "visit", status: { in: WAITING } }, where), { order: "created_at", limit: 200 });
    const rows = (await find({ day: date || { gte: from } })).concat(await find({ day: { lt: from }, until_day: { gte: from } }));
    return rows.sort((a, b) => a.created_at - b.created_at).slice(0, 200);
  }

  async function waitAlerts(ctx, date) {
    if (date < shopDate(ctx.config, ctx.now())) return [];
    const out = [];
    for (const wait of (await waitsOn(ctx, date)).slice(0, 10)) {
      const slots = await slotsForWait(ctx, wait, date);
      if (!slots.length) continue;
      out.push(alert("wait", nameOf(wait) + " is waiting for " + waitNames(ctx, wait) + ". " + timeText(ctx, slots[0].start, "time") + " is free.", {}, slots[0].start));
    }
    return out;
  }

  function waitNames(ctx, wait) {
    const names = (wait.lines || []).map((line) => line.name || (ctx.config.index.services[line.id] || {}).name).filter(Boolean);
    return names.join(", ") || "a time";
  }

  async function waitsOp(ctx, args) {
    const today = shopDate(ctx.config, ctx.now());
    const waits = [];
    const asked = new Map();   // many people wait for the same thing: it is looked up once
    const freeFor = (row) => {
      const key = JSON.stringify([requestLines(row.lines), row.resource_id, row.party_size, row.zone, args.date ? null : [row.day, row.until_day]]);
      if (!asked.has(key)) asked.set(key, slotsForWait(ctx, row, args.date));
      return asked.get(key);
    };
    for (const row of await waitsOn(ctx, args.date)) {
      const view = Ops.view.wait(row, "staff", { config: ctx.config });
      const isOver = (args.date || row.until_day || row.day) < today;
      const slots = isOver ? [] : await freeFor(row);
      waits.push(Object.assign(view, { until: row.until_day || null, name: nameOf(row), services: waitNames(ctx, row), slots }));
    }
    return Ops.ok({ waits });
  }

  /* Taken off the list. Doing it again changes nothing. */
  async function waitRemoveOp(ctx, args) {
    const row = await ctx.store.get("waits", args.id);
    if (!row) Ops.stop("not_found", "There is nobody on the list with that number.");
    await ctx.store.update("waits", row.id, { status: "gone" }, { status: WAITING });
    return Ops.ok({ id: row.id });
  }

  /* ---------- the calendar ---------- */

  /* Sessions and catering days take places, not people. The engine gives them these ids. */
  function placesOf(config) {
    const known = new Set();
    // Services with the same dayPool share their places, so they are one line in the calendar.
    const idOf = (service) => service.mode + ":" + ((service.mode === "day" && service.dayPool) || service.id);
    const isFirst = (service) => !known.has(idOf(service)) && known.add(idOf(service));
    return config.services.filter((service) => ["session", "day"].includes(service.mode)).filter(isFirst).map((service) => ({
      id: idOf(service), kind: service.mode, name: service.name, color: null,
      capacity: service.mode === "session" ? service.capacity : service.perDay, hours: null, off: [], zoneDays: null
    }));
  }

  function allResources(config) {
    return config.resources.map((resource) => Object.assign({ capacity: 1 }, resource)).concat(placesOf(config));
  }

  function datesBetween(from, to) {
    const dates = [];
    for (let date = from; date <= to && dates.length <= CALENDAR_DAYS; date = Engine.time.addDays(date, 1)) dates.push(date);
    return dates;
  }

  /* Open hours as moments, so the console never has to do time zone sums. */
  function calendarResource(config, resource, dates) {
    return {
      id: resource.id, kind: resource.kind, name: resource.name, color: resource.color || null, capacity: resource.capacity,
      days: dates.map((date) => ({
        date,
        open: hoursOf(config, resource, date).map((range) => ({ start: Engine.time.toMs(date, range[0], config.tz), end: Engine.time.toMs(date, range[1], config.tz) })),
        zones: resource.zoneDays ? resource.zoneDays[dowOf(date)] || [] : null
      }))
    };
  }

  async function calendarOp(ctx, args) {
    const config = ctx.config;
    if (args.to < args.from) Ops.stop("bad_request", "The last day is before the first one.", "to");
    const dates = datesBetween(args.from, args.to);
    if (dates.length > CALENDAR_DAYS) Ops.stop("bad_request", "The calendar shows " + CALENDAR_DAYS + " days at most.", "to");
    const all = allResources(config);
    const shown = args.resourceId ? all.filter((resource) => resource.id === args.resourceId) : all;
    if (!shown.length && args.resourceId) Ops.stop("not_found", "There is nobody and nothing with that name to show.", "resourceId");
    const from = dayRange(config, args.from).midnight;
    const to = dayRange(config, args.to).to;
    const inTime = { start_at: { lt: to }, end_at: { gt: from } };
    const only = args.resourceId ? { resource_id: args.resourceId } : {};
    const bookings = await ctx.store.find("bookings", Object.assign({ status: { in: ["pending", "confirmed", "arrived", "done", "no_show"] } }, inTime, only), { order: "start_at" });
    const blocks = await ctx.store.find("reservations", Object.assign({ kind: "block", active: true }, inTime, only), { order: "start_at" });
    return Ops.ok({
      from: args.from, to: args.to,
      resources: shown.map((resource) => calendarResource(config, resource, dates)),
      bookings: bookings.filter((row) => row.status !== "pending" || row.hold_until > ctx.now()).map((row) => smallRow(ctx, row)),
      blocks: blocks.map((row) => blockView(ctx, row))
    });
  }

  function smallRow(ctx, row) {
    return {
      id: row.id, ref: row.ref, status: row.status, start: row.start_at, end: row.end_at, resourceId: row.resource_id,
      name: nameOf(row), services: serviceNames(row), people: peopleOf(ctx, row), partySize: row.party_size, sample: row.sample
    };
  }

  function blockView(ctx, row) {
    return { id: row.id, resourceId: row.resource_id, resourceName: resourceName(ctx, row.resource_id), start: row.start_at, end: row.end_at, note: row.note };
  }

  /* ---------- time off ---------- */

  async function blockAddOp(ctx, args) {
    const resource = allResources(ctx.config).find((entry) => entry.id === args.resourceId);
    if (!resource) Ops.stop("not_found", "There is nobody and nothing with that name.", "resourceId");
    if (args.end <= args.start) Ops.stop("bad_request", "The end has to be after the start.", "end");
    if (args.end <= ctx.now()) Ops.stop("bad_request", "That time is already over.", "end");
    if (args.end - args.start > LONGEST_BLOCK) Ops.stop("bad_request", "Time off can be up to a year at once. Add the rest separately.", "end");
    try {
      return await ctx.store.tx(async (tx) => {
        const taken = await tx.find("reservations", { resource_id: resource.id, active: true, start_at: { lt: args.end }, end_at: { gt: args.start } }, { order: "start_at" });
        // A second press finds what the first one made.
        const same = taken.find((row) => row.kind === "block" && row.start_at === args.start && row.end_at === args.end);
        if (same) return Ops.ok({ block: blockView(ctx, same) });
        if (taken.length) await refuseBlock(ctx, tx, resource, taken);
        const row = (await tx.reserve([{
          resource_id: resource.id, start_at: args.start, end_at: args.end, units: resource.capacity, capacity: resource.capacity,
          kind: "block", note: args.note || null
        }]))[0];
        return Ops.ok({ block: blockView(ctx, row) });
      });
    } catch (err) {
      if (!err || err.code !== "slot_taken" || err.coreStop) throw err;
      // Someone booked it between our look and our try.
      const taken = await ctx.store.find("reservations", { resource_id: resource.id, active: true, start_at: { lt: args.end }, end_at: { gt: args.start } }, { order: "start_at" });
      return refuseBlock(ctx, ctx.store, resource, taken);
    }
  }

  async function refuseBlock(ctx, store, resource, taken) {
    const ids = unique(taken.map((row) => row.booking_id));
    const bookings = (await findIn(store, "bookings", "id", ids)).sort((a, b) => a.start_at - b.start_at).map((row) => smallRow(ctx, row));
    const message = bookings.length
      ? resource.name + " has " + plural(bookings.length, "booking", "bookings") + " then. Move or cancel " + (bookings.length === 1 ? "it" : "them") + " first."
      : resource.name + " already has time off then.";
    Ops.stop("conflict", message, null, { bookings });
  }

  /* The time is free again. Doing it again changes nothing. */
  async function blockRemoveOp(ctx, args) {
    const row = await ctx.store.get("reservations", args.id);
    if (!row || row.kind !== "block") Ops.stop("not_found", "There is no time off with that number.");
    await ctx.store.update("reservations", row.id, { active: false }, { active: true });
    return Ops.ok({ id: row.id });
  }

  /* ---------- one booking ---------- */

  function bookingView(ctx, row, payments) {
    return Ops.view.booking(row, "staff", { config: ctx.config, payments });
  }

  async function freshBooking(ctx, id) {
    const row = await ctx.store.get("bookings", id);
    return bookingView(ctx, row, await Ops.pay.forSubject(ctx.store, { booking_id: id }));
  }

  /* The person, with how often they came and what happened the last three times. No spending figures: those are the owner's. */
  async function clientSummary(ctx, row) {
    const client = row.client_id ? await ctx.store.get("clients", row.client_id) : null;
    if (!client) return null;
    const all = await ctx.store.find("bookings", { client_id: client.id }, { order: "-start_at" });
    const count = (statuses) => all.filter((visit) => statuses.includes(visit.status)).length;
    const pinned = await ctx.store.find("client_notes", { client_id: client.id, pinned: true }, { order: "created_at" });
    const answers = await ctx.store.find("form_answers", { client_id: client.id });
    return Object.assign(Ops.view.client(client, "staff"), {
      counts: {
        visits: count(["done"]), noShows: count(["no_show"]), cancelled: count(["cancelled"]),
        upcoming: all.filter((visit) => OPEN_VISIT.includes(visit.status) && visit.end_at > ctx.now()).length
      },
      notes: careNotes(ctx, client, pinned, answers),
      lastVisits: all.filter((visit) => visit.status === "done" && visit.id !== row.id).slice(0, 3).map((visit) => ({
        id: visit.id, ref: visit.ref, start: visit.start_at, services: serviceNames(visit), resourceName: resourceName(ctx, visit.resource_id), visitNotes: visit.visit_notes
      }))
    });
  }

  function formViews(ctx, row, answers) {
    return formsOf(ctx.config, row, answers).map((form) => ({
      id: form.id, name: form.name, done: form.done,
      version: form.filled ? form.filled.version : null, answers: form.filled ? form.filled.answers : null,
      signedName: form.filled ? form.filled.signed_name : null, signedAt: form.filled ? form.filled.signed_at || form.filled.created_at : null
    }));
  }

  async function getOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
    const messages = await ctx.store.find("messages", { booking_id: row.id }, { order: "created_at" });
    const answers = await ctx.store.find("form_answers", { booking_id: row.id }, { order: "created_at" });
    return Ops.ok({
      booking: bookingView(ctx, row, payments),
      client: await clientSummary(ctx, row),
      payments: payments.map((payment) => Ops.view.payment(payment, "staff")),
      forms: formViews(ctx, row, answers),
      messages: messages.map((message) => Ops.view.message(message, "staff")),
      timeline: await timelineOf(ctx, row, payments, messages, answers),
      outcomes: outcomesOf(ctx, row, payments)
    });
  }

  /* What each button would mean in money right now, with its sentence. Null for what can not be done now. */
  function outcomesOf(ctx, row, payments) {
    const mayCancel = CANCELLABLE.includes(row.status);
    const mayMiss = row.status === "confirmed" && row.start_at <= ctx.now();
    return {
      cancelByClient: mayCancel ? outcomeFor(ctx, row, payments, "cancel", "client", "policy") : null,
      cancelByShop: mayCancel ? outcomeFor(ctx, row, payments, "cancel", "shop", "policy") : null,
      noShow: mayMiss ? outcomeFor(ctx, row, payments, "noShow", "client", "policy") : null
    };
  }

  /* ---------- the timeline: what happened, in plain words, made from the rows ---------- */

  const BOOKED_HOW = { site: "Booked on the website", phone: "Booked by phone", walk_in: "Walked in", counter: "Booked at the counter", repeat: "Booked again, the same as an earlier visit" };
  const STATUS_WORDS = { arrived: "Arrived", done: "Visit finished", confirmed: "Set back to not arrived", no_show: "Did not show up" };
  const TOLD_WORDS = { on_the_way: "that you are on the way", late: "that you are running late", ready: "that you are ready" };
  const SENT_WORDS = { confirmation: "Confirmation sent again", forms: "Asked to fill in the forms", pay: "Pay link sent" };
  const PAID_FOR = {
    deposit: "deposit", prepay: "in full", balance: "toward the visit", tip: "tip", hold: "from the hold", fee_late_cancel: "late fee", fee_no_show: "no-show fee"
  };

  const FIRST_KINDS = ["booked", "confirmed", "card", "held", "paid"];   // the order of what happened at the same moment

  async function timelineOf(ctx, row, payments, messages, answers) {
    const people = new Map((await ctx.store.find("staff")).map((person) => [person.id, person.name]));
    const marks = await ctx.store.find("audit", { target: row.id }, { order: "created_at" });
    const refunds = await findIn(ctx.store, "refunds", "payment_id", payments.map((payment) => payment.id));
    const stories = await Ops.pay.stories(ctx.store, refunds);
    const customer = nameOf(row);
    const events = [];
    const add = (at, kind, text, by) => { if (at) events.push({ at, kind, text, by: by || null }); };
    const staffName = (id) => people.get(id) || null;

    const made = marks.find((mark) => mark.action === "booking.made");
    add(row.created_at, "booked", BOOKED_HOW[row.source] || "Booked", made ? staffName(made.staff_id) : row.source === "site" ? customer : null);
    const confirmation = messages.find((message) => message.template === "booking_confirmed");
    if (confirmation) add(confirmation.created_at, "confirmed", "Confirmed");
    for (const mark of marks) addMark(ctx, add, mark, staffName(mark.staff_id) || (mark.actor === "client" || mark.actor === "public" ? customer : null));
    for (const extra of row.extras || []) {
      if (extra.kind !== "tax") add(extra.at, "extra", "Added " + extra.name + (extra.qty > 1 ? " x " + extra.qty : "") + ", " + money(ctx, extra.cents * extra.qty), staffName(extra.by_staff));
    }
    for (const message of messages) {
      if (message.template === "booking_reminder" && message.status === "sent") add(message.sent_at, "reminded", "Reminder sent");
      // A move by the customer leaves no other trace than the message about it, which carries the new time in its key.
      const byDesk = marks.some((mark) => mark.action === "booking.moved" && Math.abs(mark.created_at - message.created_at) < MINUTE);
      if (message.template === "booking_moved" && !byDesk) add(message.created_at, "moved", "Moved to " + timeText(ctx, Number(String(message.once).split(":")[2])), customer);
    }
    for (const answer of answers) add(answer.signed_at || answer.created_at, "form", "Filled in " + ((ctx.config.index.forms[answer.form_id] || {}).name || "a form"), customer);
    for (const payment of payments) {
      const own = refunds.filter((refund) => refund.payment_id === payment.id);
      addPayment(ctx, add, payment, staffName(payment.by_staff));
      for (const refund of own) {
        const cents = money(ctx, refund.amount_cents);
        // Without a number from the payment service it was refused at once and never left. With one it did, and came back.
        const { byHand, waiting, cameBack, why } = stories.get(refund.id);
        if (refund.status === "failed" && !cameBack) continue;
        const state = waiting ? ", waiting for your Stripe balance" : refund.status === "pending" ? ", on its way" : "";
        add(refund.created_at, "refunded", byHand ? "Gave " + cents + " back by hand" : "Refunded " + cents + state, staffName(refund.by_staff));
        if (cameBack) add(refund.updated_at, "failed", "The " + cents + (why === "insufficient_funds" ? " refund did not go out: your Stripe balance did not cover it" : " refund did not arrive: the customer's bank sent it back"));
      }
    }
    if (row.cancelled_at) {
      const byCustomer = ["client", "customer", "public"].includes(row.cancelled_by);
      const who = marks.filter((mark) => mark.action === "admin.booking.cancel" && !(mark.detail || {}).failed).pop();
      add(row.cancelled_at, "cancelled", (byCustomer ? "Cancelled for the customer" : "Cancelled by the shop") + (row.cancel_reason ? ": " + row.cancel_reason : ""), who ? staffName(who.staff_id) : byCustomer ? customer : null);
    }
    const rank = (event) => (FIRST_KINDS.includes(event.kind) ? FIRST_KINDS.indexOf(event.kind) : FIRST_KINDS.length);
    return events.sort((a, b) => a.at - b.at || rank(a) - rank(b));
  }

  function addMark(ctx, add, mark, by) {
    const detail = mark.detail || {};
    if (mark.action === "booking.status") add(mark.created_at, detail.to === "confirmed" ? "undone" : detail.to, STATUS_WORDS[detail.to] || detail.to, by);
    if (mark.action === "booking.moved") add(mark.created_at, "moved", "Moved from " + timeText(ctx, detail.from) + " to " + timeText(ctx, detail.to), by);
    if (mark.action === "booking.changed") add(mark.created_at, "changed", "Services changed", by);
    if (mark.action === "booking.edited") add(mark.created_at, "edited", "Corrected: " + (detail.what || []).join(", "), by);
    if (mark.action === "booking.sent") add(mark.created_at, "sent", SENT_WORDS[detail.what] || "Message sent", by);
    if (mark.action === "booking.told") {
      add(mark.created_at, "told", "Told the customer " + (TOLD_WORDS[detail.what] || "something") + (detail.minutes ? ", about " + plural(detail.minutes, "minute", "minutes") : ""), by);
    }
  }

  function addPayment(ctx, add, payment, by) {
    const how = howPaid(payment);
    const amount = money(ctx, payment.amount_cents);
    if (payment.mode === "setup") {
      if (payment.status === "succeeded") add(payment.settled_at, "card", "Card saved: " + how, by);
      return;
    }
    if (payment.mode === "hold" && payment.settled_at) {
      add(payment.created_at, "held", "Held " + amount + " on " + how, by);
      if (payment.status === "canceled") add(payment.updated_at, "released", payment.failure_code === "lapsed" ? "The " + amount + " hold ended by itself" : "Let go of the " + amount + " hold");
    }
    if (payment.status === "succeeded") {
      const tip = payment.tip_cents && payment.kind !== "tip" ? ", tip " + money(ctx, payment.tip_cents) : "";
      add(payment.settled_at, "paid", "Paid " + money(ctx, payment.captured_cents) + " " + (PAID_FOR[payment.kind] || "") + tip + ", " + how, by);
    }
    if (payment.status === "failed" && payment.off_session) add(payment.updated_at, "failed", "A charge of " + amount + " did not go through", by);
  }

  /* "Visa ending 4242", "Cash". */
  function howPaid(payment) {
    if (payment.mode === "cash") return "Cash";
    if (payment.mode === "reader") return "Card reader";
    if (payment.mode === "gift") return "Gift card";
    if (payment.mode === "credit") return "Prepaid visit";
    return payment.card_last4 ? capital(payment.card_brand || "card") + " ending " + payment.card_last4 : "card";
  }

  /* ---------- bookings made and changed at the desk ---------- */

  async function newOp(ctx, args) {
    const wanted = Object.assign({}, args);
    delete wanted.pay;
    delete wanted.source;
    if (!args.client && !args.clientId) Ops.stop("bad_request", "Say who it is for.", "client");
    if (args.clientId && isGone(await ctx.store.get("clients", args.clientId))) Ops.stop("not_found", "There is no client with that number.", "clientId");
    const source = args.source || "phone";
    const made = await Ops.book.make(ctx, wanted, { by: "staff", pay: args.pay, source });
    const seen = await ctx.store.find("audit", { target: made.booking.id, action: "booking.made" }, { limit: 1 });
    if (!seen.length) await Ops.audit(ctx, ctx.store, "booking.made", made.booking.id, { source, pay: args.pay });
    return Ops.ok({
      booking: await freshBooking(ctx, made.booking.id), quote: Ops.book.quoteView(made.quote), message: made.message,
      link: made.link ? await linkView(ctx, made.link.paymentId, made.link.url) : null
    });
  }

  /* A pay link, to show as a code or read out. */
  async function linkView(ctx, paymentId, url) {
    const payment = await ctx.store.get("payments", paymentId);
    return { paymentId, cents: payment.amount_cents, until: payment.due_at, url };
  }

  const FROM = { arrived: ["confirmed"], done: ["confirmed", "arrived"], confirmed: ["arrived", "done"] };
  const STATE_WORDS = {
    pending: "The customer has not finished booking this yet.", expired: "This booking was never finished.", cancelled: "This booking is cancelled.",
    no_show: "This booking is marked as a no-show.", confirmed: "This customer has not arrived yet.", arrived: "This customer has arrived.", done: "This visit is finished."
  };

  function notNow(row) {
    Ops.stop("conflict", STATE_WORDS[row.status] || "This booking has changed. Look at it again.");
  }

  /* Arrived, done, or back again on the same day. A visit with money still due can be done: it stays in the alerts. */
  async function statusOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (row.status === args.status) return Ops.ok({ booking: await freshBooking(ctx, row.id) });
    if (!FROM[args.status].includes(row.status)) notNow(row);
    if (args.status === "confirmed") await checkSameDay(ctx, row);
    else if (row.start_at >= dayRange(ctx.config, shopDate(ctx.config, ctx.now())).to) Ops.stop("not_allowed", "That visit is on " + timeText(ctx, row.start_at, "day") + ". Move it first if they are here now.");
    await ctx.store.tx(async (tx) => {
      // The lock that cancelling, moving and paying take: whoever comes second sees what the first one did.
      await lockMoney(tx, row.id);
      const was = (await tx.get("bookings", row.id)).status;
      if (was === args.status) return;   // pressed by both of them
      const updated = FROM[args.status].includes(was) ? await tx.update("bookings", row.id, { status: args.status }, { status: was }) : null;
      if (!updated) notNow(await tx.get("bookings", row.id));
      await Ops.audit(ctx, tx, "booking.status", row.id, { from: was, to: args.status });
      if (args.status === "done") await afterVisit(ctx, tx, updated);
      if (args.status === "confirmed" && was === "done") await undoVisit(ctx, tx, updated);
      if (args.status === "confirmed") await dropSaid(ctx, tx, row.id, "it was undone");
    });
    if (args.status !== "confirmed" && letsGoEarly(row)) await letGoOnArrival(ctx, row.id);
    return Ops.ok({ booking: await freshBooking(ctx, row.id) });
  }

  /* "Your car is ready", pressed by mistake: not sent if it is undone in time. */
  async function dropSaid(ctx, tx, bookingId, why) {
    const waiting = await tx.find("messages", { booking_id: bookingId, template: { in: ["booking_on_the_way", "booking_late", "booking_ready"] }, status: "queued" });
    for (const message of waiting) await tx.update("messages", message.id, { status: "dropped", error: why }, { status: "queued" });
  }

  /* A shop can promise that the hold is let go when the guests sit down. Also one that was only planned. */
  function letsGoEarly(row) {
    return ((row.quote || {}).policy || {}).releaseOn === "arrived";
  }

  async function letGoOnArrival(ctx, bookingId) {
    const row = await ctx.store.get("bookings", bookingId);
    if (row.hold_at) await ctx.store.update("bookings", row.id, { hold_at: null }, { hold_at: row.hold_at });
    return releaseHolds(ctx, openHolds(await Ops.pay.forSubject(ctx.store, { booking_id: row.id })));
  }

  /* The bank did not answer when they arrived, or the page stopped in between. */
  async function sweepArrivals(ctx) {
    const holds = await ctx.store.find("payments", { status: "authorized", mode: "hold", sample: false, failure_code: null }, { limit: 500 });
    let count = 0;
    for (const row of await findIn(ctx.store, "bookings", "id", unique(holds.map((hold) => hold.booking_id)), { status: { in: ["arrived", "done"] } })) {
      if (!letsGoEarly(row)) continue;
      await letGoOnArrival(ctx, row.id);
      count += 1;
    }
    return count;
  }

  async function checkSameDay(ctx, row) {
    const marks = await ctx.store.find("audit", { target: row.id, action: "booking.status" }, { order: "-created_at" });
    const last = marks.find((mark) => mark.detail && mark.detail.to === row.status);
    const at = last ? last.created_at : row.updated_at;
    if (shopDate(ctx.config, at) !== shopDate(ctx.config, ctx.now())) Ops.stop("not_allowed", "That was on an earlier day, so it can not be set back any more.");
  }

  /* What a finished visit sets in motion: the client book, a thank-you the next morning, and a reminder to come back. */
  async function afterVisit(ctx, tx, row) {
    const config = ctx.config;
    const payments = await tx.find("payments", { booking_id: row.id });
    // A balance that is paid is off the list. One that is not stays due.
    if (row.balance_at && Engine.due(row, payments).dueCents === 0) await tx.update("bookings", row.id, { balance_at: null });
    const client = await Ops.settled(ctx, tx, row.client_id);
    const today = shopDate(config, ctx.now());
    const ids = { booking_id: row.id, client_id: row.client_id };
    if (config.reviewUrl) {
      await Ops.say(ctx, tx, "thanks", ids, { sendAfter: tenOclock(config, Engine.time.addDays(today, 1)), once: "thanks:" + row.id });
    }
    const again = comeBack(config, row);
    if (again && client && client.marketing_ok) {
      await Ops.say(ctx, tx, "come_back", ids, { sendAfter: tenOclock(config, Engine.time.addDays(today, again.days)), once: "come_back:" + row.id, data: { service: again.service } });
    }
  }

  function tenOclock(config, date) {
    return Engine.time.toMs(date, 10 * 60, config.tz);
  }

  /* The service that asks for the soonest return. */
  function comeBack(config, row) {
    const wishes = (row.lines || []).map((line) => config.index.services[line.id]).filter((service) => service && service.againDays)
      .map((service) => ({ days: service.againDays, service: service.id }));
    return wishes.sort((a, b) => a.days - b.days)[0] || null;
  }

  async function undoVisit(ctx, tx, row) {
    // Taken away, not dropped: when the visit is finished again they are queued again.
    for (const message of await tx.find("messages", { booking_id: row.id, template: { in: ["thanks", "come_back"] }, status: "queued" })) await tx.remove("messages", message.id);
    if (!row.client_id) return;
    const last = (await tx.find("bookings", { client_id: row.client_id, status: "done" }, { order: "-start_at", limit: 1 }))[0];
    await tx.update("clients", row.client_id, { last_visit_at: last ? last.start_at : null });
  }

  /* A reminder to come back is dropped at the last moment when it makes no sense any more: they have
     something booked, came in the meantime, or took back their yes. */
  async function sweepComeBack(ctx) {
    const due = await ctx.store.find("messages", { template: "come_back", status: "queued", send_after: { lte: ctx.now() } }, { limit: 200 });
    let count = 0;
    for (const message of due) {
      const visit = message.booking_id ? await ctx.store.get("bookings", message.booking_id) : null;
      const client = message.client_id ? await ctx.store.get("clients", message.client_id) : null;
      const later = client ? await ctx.store.find("bookings", { client_id: client.id, status: { in: ["pending", "confirmed", "arrived", "done"] }, start_at: { gt: visit ? visit.start_at : ctx.now() } }, { limit: 1 }) : [];
      const why = !client || !client.marketing_ok ? "no reminders wanted" : later.length ? "already booked again" : null;
      if (why && (await ctx.store.update("messages", message.id, { status: "dropped", error: why }, { status: "queued" }))) count += 1;
    }
    return count;
  }

  /* ---------- cancelling, no-shows, and the sentence that says what it means ---------- */

  /* What pressing the button would do. fee "none" is what happens when the shop cancels: everything goes back. */
  const CANCELLABLE = ["pending", "confirmed", "arrived"];

  function outcomeFor(ctx, row, payments, kind, by, fee) {
    // Nothing was paid or agreed for one that was never finished.
    if (by === "shop" || fee === "none" || row.status === "pending") return Engine.cancelOutcome(row, payments, ctx.now(), ctx.config, "shop");
    if (kind === "noShow") return Engine.noShowOutcome(row, payments, ctx.config);
    return Engine.cancelOutcome(row, payments, ctx.now(), ctx.config, "client");
  }

  function snapshot(payments) {
    return new Map(payments.map((row) => [row.id, row]));
  }

  /* What really happened with the money, from the rows before and after. */
  function moneyMoved(ctx, before, after, outcome) {
    const was = (row, field) => (before.get(row.id) || {})[field] || 0;
    const given = after.filter((row) => ["gift", "credit"].includes(row.mode));
    const real = after.filter((row) => !given.includes(row));
    const moved = {
      chargedCents: sum(real, (row) => row.captured_cents - was(row, "captured_cents")),
      refundedCents: sum(real, (row) => row.refunded_cents - was(row, "refunded_cents")),
      releasedCents: sum(real.filter((row) => row.mode === "hold" && row.status === "canceled" && was(row, "status") === "authorized"), (row) => row.amount_cents),
      giftBackCents: outcome.returnGiftCents || 0,
      keptCents: (outcome.fromDepositCents || 0) + (outcome.fromGiftCents || 0),
      linkCents: sum(real.filter((row) => row.status === "open" && FEE_KINDS.includes(row.kind)), (row) => row.amount_cents),
      waitingCents: sum(real.filter((row) => row.status === "processing"), (row) => row.amount_cents)
    };
    const cash = (cents) => money(ctx, cents);
    const words = [];
    if (moved.keptCents) words.push("Kept " + cash(moved.keptCents) + " of what was paid.");
    if (moved.chargedCents) words.push("Charged " + cash(moved.chargedCents) + ".");
    if (moved.refundedCents) words.push("Refunded " + cash(moved.refundedCents) + ".");
    if (moved.releasedCents) words.push("Let go of the " + cash(moved.releasedCents) + " hold.");
    if (moved.giftBackCents) words.push("Put " + cash(moved.giftBackCents) + " back on the gift card.");
    if (moved.linkCents) words.push("The card did not go through, so the customer got a pay link for " + cash(moved.linkCents) + ".");
    if (moved.waitingCents) words.push("A charge of " + cash(moved.waitingCents) + " is still being checked.");
    moved.text = words.join(" ") || "No money moved.";
    return moved;
  }

  /* "Refunded $40." is only half of it while the shop's balance does not cover it. */
  async function andWaiting(ctx, payments, moved) {
    if (!moved.refundedCents) return moved;
    const refunds = await findIn(ctx.store, "refunds", "payment_id", payments.map((row) => row.id), { status: "pending" });
    const stories = await Ops.pay.stories(ctx.store, refunds);
    if (refunds.some((row) => stories.get(row.id).waiting)) moved.text += " " + Ops.pay.SAY.waitsForBalance;
    return moved;
  }

  /* How the payments stood at a moment, for a cancellation that is asked for a second time. */
  async function paymentsAt(ctx, bookingId, at, outcome) {
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: bookingId });
    const refunds = await findIn(ctx.store, "refunds", "payment_id", payments.map((row) => row.id), { created_at: { gte: at }, status: { ne: "failed" } });
    return payments.filter((row) => row.created_at < at || !FEE_KINDS.includes(row.kind)).map((row) => {
      const back = sum(refunds.filter((refund) => refund.payment_id === row.id), (refund) => refund.amount_cents);
      const was = Object.assign({}, row, { refunded_cents: Math.max(0, row.refunded_cents - back) });
      const ended = row.mode === "hold" && row.updated_at >= at && (row.status === "canceled" || (row.status === "succeeded" && outcome.fromHoldCents > 0));
      return ended ? Object.assign(was, { status: "authorized", captured_cents: 0 }) : was;
    });
  }

  async function cancelOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    const again = row.status === "cancelled" && args.preview !== true && !!(row.quote && row.quote.outcome);
    if (!CANCELLABLE.includes(row.status) && !again) notNow(row);
    const fee = args.fee || "policy";
    let payments = again ? await paymentsAt(ctx, row.id, row.cancelled_at, row.quote.outcome) : await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
    const checked = (now, paid, outcome) => {
      const byPolicy = outcomeFor(ctx, now, paid, "cancel", args.by, "policy");
      if (fee === "none" && byPolicy.feeCents > 0) needOwner(ctx, "Only the owner can let the " + money(ctx, byPolicy.feeCents) + " late fee go.");
      if (args.preview !== true) checkSeen(ctx, args.expectCents, outcome.feeCents);
      payments = paid;   // what is told afterwards about the money starts from here
    };
    if (args.preview === true) {
      const outcome = outcomeFor(ctx, row, payments, "cancel", args.by, fee);
      checked(row, payments, outcome);
      return Ops.ok({ preview: true, booking: bookingView(ctx, row, payments), outcome, money: null, link: null });
    }
    // Looked at with the booking as it is at that moment: someone may have moved it closer since this screen was opened.
    // Asked again, ops-book.js gives the first outcome and only finishes what a crash left undone.
    const done = await Ops.book.cancel(ctx, row, { by: args.by, fee, reason: args.reason || null, check: checked });
    await ctx.store.tx((tx) => dropSaid(ctx, tx, row.id, "the visit was cancelled"));
    return settledAnswer(ctx, row.id, payments, done.outcome, done.link);
  }

  /* What a cancellation or a no-show came to: the booking now, the sentence, and where the money went. */
  async function settledAnswer(ctx, bookingId, before, outcome, link) {
    const after = await Ops.pay.forSubject(ctx.store, { booking_id: bookingId });
    return Ops.ok({
      preview: false, booking: await freshBooking(ctx, bookingId), outcome, money: await andWaiting(ctx, after, moneyMoved(ctx, snapshot(before), after, outcome)),
      link: link ? await linkView(ctx, link.payment.id, Ops.link(ctx, "pay", link.token)) : null
    });
  }

  /* Marks a no-show and applies the fee the person at the desk was shown. The choice is written down
     with the status, so that a crash before the money moved can be finished by pressing again or by the sweep. */
  async function noShowOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (row.status === "no_show" && args.preview !== true) return noShowAgain(ctx, row);
    if (args.preview === true) {
      const payments = await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
      return Ops.ok({ preview: true, booking: bookingView(ctx, row, payments), outcome: noShowOutcome(ctx, row, payments, args), money: null, link: null });
    }
    const marked = await ctx.store.tx(async (tx) => {
      // Worked out under the lock: someone may be taking money for this visit, or cancelling it, at this moment.
      await lockMoney(tx, row.id);
      const now = await tx.get("bookings", row.id);
      if (now.status === "no_show") return { again: now };
      const payments = await tx.find("payments", { booking_id: row.id }, { order: "created_at" });
      const outcome = noShowOutcome(ctx, now, payments, args);
      checkSeen(ctx, args.expectCents, outcome.feeCents);
      const updated = await tx.update("bookings", row.id, { status: "no_show", quote: Object.assign({}, now.quote, { outcome }) }, { status: "confirmed" });
      if (!updated) Ops.stop("conflict");
      await tx.release(row.id);
      await dropSaid(ctx, tx, row.id, "they did not show up");
      await Ops.audit(ctx, tx, "booking.status", row.id, { from: "confirmed", to: "no_show", fee: args.fee || "policy" });
      return { row: updated, payments, outcome };
    });
    if (marked.again) return noShowAgain(ctx, marked.again);
    const done = await Ops.pay.apply(ctx, marked.row, marked.outcome, "fee_no_show", { by: args.fee === "none" ? "shop" : "client" });
    return settledAnswer(ctx, row.id, marked.payments, marked.outcome, done.link);
  }

  /* What a no-show means for this visit now, or a refusal when it can not be one. */
  function noShowOutcome(ctx, row, payments, args) {
    if (row.status !== "confirmed") notNow(row);
    if (row.start_at > ctx.now()) Ops.stop("not_allowed", "That visit has not started yet. It is at " + timeText(ctx, row.start_at) + ".");
    const byPolicy = outcomeFor(ctx, row, payments, "noShow", "client", "policy");
    if (args.fee !== "none") return byPolicy;
    if (byPolicy.feeCents > 0) needOwner(ctx, "Only the owner can let the " + money(ctx, byPolicy.feeCents) + " no-show fee go.");
    return outcomeFor(ctx, row, payments, "noShow", "shop", "none");
  }

  /* Pressed twice: the first answer, and whatever was not finished then is finished now. */
  async function noShowAgain(ctx, row) {
    const mark = await noShowMark(ctx, row.id);
    const outcome = row.quote && row.quote.outcome;
    if (!mark || !outcome) return notNow(row);
    const before = await paymentsAt(ctx, row.id, mark.created_at, outcome);
    const done = await Ops.pay.apply(ctx, row, outcome, "fee_no_show", { by: mark.detail.fee === "none" ? "shop" : "client" });
    return settledAnswer(ctx, row.id, before, outcome, done.link);
  }

  async function noShowMark(ctx, bookingId) {
    const marks = await ctx.store.find("audit", { target: bookingId, action: "booking.status" }, { order: "-created_at" });
    return marks.find((mark) => mark.detail && mark.detail.to === "no_show") || null;
  }

  /* A no-show whose money was never dealt with, because the page or the server stopped in between. */
  async function sweepNoShows(ctx) {
    const now = ctx.now();
    const rows = await ctx.store.find("bookings", { status: "no_show", fee_done: false, sample: false, updated_at: { gte: now - 2 * DAY, lte: now - 5 * MINUTE } }, { limit: 200 });
    let count = 0;
    for (const row of rows) {
      const outcome = row.quote && row.quote.outcome;
      if (!outcome) continue;
      const mark = await noShowMark(ctx, row.id);
      await Ops.pay.apply(ctx, row, outcome, "fee_no_show", { by: mark && mark.detail.fee === "none" ? "shop" : "client" });
      count += 1;
    }
    return count;
  }

  /* ---------- moving, changing, repeating, telling ---------- */

  /* Refused because someone else was a moment faster: say what they did, not only that it can not be done. */
  async function orWhatHappened(ctx, id, statuses, task) {
    try {
      return await task();
    } catch (err) {
      const row = err && err.coreStop && err.coreStop.code === "not_allowed" ? await ctx.store.get("bookings", id) : null;
      if (row && !statuses.includes(row.status)) notNow(row);
      throw err;
    }
  }

  async function moveOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (row.status !== "confirmed") notNow(row);
    const now = (await orWhatHappened(ctx, row.id, ["confirmed"], () => Ops.book.move(ctx, row, args.slot, { by: "shop" }))).booking;
    if (now.start_at !== row.start_at || now.resource_id !== row.resource_id) await Ops.audit(ctx, ctx.store, "booking.moved", row.id, { from: row.start_at, to: now.start_at });
    return Ops.ok({ booking: await freshBooking(ctx, row.id) });
  }

  async function changeOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (!OPEN_VISIT.includes(row.status)) notNow(row);
    if (!args.lines && !args.partySize) Ops.stop("bad_request", "Say what should change.", "lines");
    const changed = await orWhatHappened(ctx, row.id, OPEN_VISIT, () => Ops.book.change(ctx, row, { lines: args.lines || requestLines(row.lines), partySize: args.partySize || row.party_size }));
    await Ops.audit(ctx, ctx.store, "booking.changed", row.id, { services: changed.booking.lines.map((line) => line.id) });
    return Ops.ok({ booking: await freshBooking(ctx, row.id), quote: Ops.book.quoteView(changed.quote), overpaidCents: changed.overpaidCents });
  }

  /* The lines as they were asked for. Prices are never taken from here. */
  function requestLines(lines) {
    return (lines || []).map((line) => {
      const out = { id: line.id, qty: line.qty || 1, options: (line.options || []).map((option) => (typeof option === "string" ? option : option.id)), variants: {} };
      if (Array.isArray(line.variants)) line.variants.forEach((variant) => { out.variants[variant.id] = variant.choice; });
      else Object.assign(out.variants, line.variants);
      if (line.note) out.note = line.note;
      return out;
    });
  }

  /* A key made from the visit and the new time: pressing twice makes one booking, not two. */
  async function repeatIdem(ctx, row, start, again) {
    const hash = await ctx.hash(["repeat", row.id, start, again].join("|"));
    return [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16), hash.slice(16, 20), hash.slice(20, 32)].join("-");
  }

  async function repeatOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (["pending", "expired"].includes(row.status)) notNow(row);
    if (row.client_id && isGone(await ctx.store.get("clients", row.client_id))) Ops.stop("not_allowed", "The client of this visit was erased, so there is nobody to repeat it for.");
    const first = Engine.time.parts(row.start_at, ctx.config.tz);
    const made = [];
    const clashes = [];
    for (let n = 1; n <= args.count; n += 1) {
      const date = Engine.time.addDays(first.date, 7 * args.everyWeeks * n);
      const start = Engine.time.toMs(date, first.minutes, ctx.config.tz);   // the same time on the clock, whatever happened to the clocks
      const result = await repeatOnce(ctx, row, start);
      if (result.ok) made.push(result.booking);
      else clashes.push({ date, start, why: result.error.code, code: result.error.code, message: result.error.message });
    }
    return Ops.ok({ made, clashes });
  }

  async function repeatOnce(ctx, row, start) {
    // One made before and cancelled since does not count as made.
    const known = await ctx.store.find("bookings", { repeat_of: row.id, start_at: start });
    const live = known.find((entry) => ["confirmed", "arrived", "done"].includes(entry.status));
    if (live) return Ops.ok({ booking: smallRow(ctx, live) });
    const contact = row.contact || {};
    const args = {
      lines: requestLines(row.lines), slot: { start, resourceId: row.resource_id }, partySize: row.party_size || undefined,
      clientId: row.client_id || undefined, client: { name: contact.name || "Walk-in", email: contact.email || undefined, phone: contact.phone || undefined, lang: contact.lang || undefined },
      zone: row.zone || undefined, useCredit: row.quote.creditUsed ? true : undefined,
      postal: (row.address && row.address.postal) || undefined, address: row.address || undefined, vehicle: vehicleArgs(row), answers: row.answers || undefined,
      idem: await repeatIdem(ctx, row, start, known.length)
    };
    try {
      // As many credits as the first visit took, or no visit: nobody is asked to pay for one their plan covers.
      const credits = args.useCredit ? row.quote.creditUsed.count : 0;
      const made = await Ops.book.make(ctx, args, { by: "staff", pay: "none", source: "repeat", repeatOf: row.id, credits });
      const fresh = await ctx.store.get("bookings", made.booking.id);
      await Ops.audit(ctx, ctx.store, "booking.made", fresh.id, { source: "repeat", pay: "none" });
      return Ops.ok({ booking: smallRow(ctx, fresh) });
    } catch (err) {
      if (err && err.coreStop) return { ok: false, error: err.coreStop };
      throw err;
    }
  }

  function vehicleArgs(row) {
    if (!row.vehicle) return undefined;
    const vehicle = Object.assign({}, row.vehicle);
    if (row.vehicle_id) vehicle.id = row.vehicle_id;
    return vehicle;
  }

  /* "We are on the way", "we are running late", "we are ready". One of a kind in ten minutes. */
  async function sayOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (!OPEN_VISIT.includes(row.status)) notNow(row);
    if (row.start_at >= dayRange(ctx.config, shopDate(ctx.config, ctx.now())).to) Ops.stop("not_allowed", "That visit is not today. It is on " + timeText(ctx, row.start_at, "day") + ".");
    const template = "booking_" + args.what;
    return ctx.store.tx(async (tx) => {
      await tx.lock("say:" + row.id);
      const recent = await tx.find("messages", { booking_id: row.id, template, created_at: { gt: ctx.now() - SAY_GAP } }, { limit: 1 });
      if (recent.length) Ops.stop("rate_limited", "You told them that less than 10 minutes ago. Wait a little before telling them again.");
      const sent = await Ops.say(ctx, tx, template, { booking_id: row.id, client_id: row.client_id }, { sendAfter: ctx.now() + UNDO_TIME, data: args.minutes ? { minutes: args.minutes } : {} });
      if (!sent) Ops.stop("not_allowed", "There is no email or phone number for this customer, so nothing was sent.");
      await Ops.audit(ctx, tx, "booking.told", row.id, args.minutes ? { what: args.what, minutes: args.minutes } : { what: args.what });
      return Ops.ok({ message: Ops.view.message(sent, "staff") });
    });
  }

  /* ---------- putting right what was typed ---------- */

  /* Other details for a booking: where, which car, a note, answers, how to reach them. No price and no time changes here. */
  async function editOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (!OPEN_VISIT.includes(row.status)) notNow(row);
    const change = {};
    if (args.address) change.address = checkedAddress(ctx, row, args.address);
    if (args.vehicle) change.vehicle = await checkedVehicle(ctx, row, args.vehicle);
    if (args.note !== undefined) change.note = args.note || null;
    if (args.answers) change.answers = checkedAnswers(ctx, row, args.answers);
    if (args.contact) change.contact = { name: args.contact.name || nameOf(row), email: args.contact.email || null, phone: args.contact.phone || null };
    // The form at the desk does not ask for the language, so leaving it out does not take it away.
    const lang = args.contact && (args.contact.lang || (row.contact || {}).lang);
    if (lang) change.contact.lang = lang;
    const what = Object.keys(change);
    if (!what.length) Ops.stop("bad_request", "Say what should change.");
    if (args.vehicle) change.vehicle_id = args.vehicle.id || null;
    await ctx.store.tx(async (tx) => {
      await lockMoney(tx, row.id);
      const now = await tx.get("bookings", row.id);
      if (!OPEN_VISIT.includes(now.status)) notNow(now);
      // Two people may each put another answer right: both count.
      if (args.answers) change.answers = checkedAnswers(ctx, now, args.answers);
      if (change.contact) Object.assign(change, await newContact(ctx, tx, now, change.contact));
      if (!(await tx.update("bookings", row.id, change, { status: now.status }))) Ops.stop("conflict");
      if (change.link_v) await sayConfirmed(ctx, tx, now, now.id + ":v" + change.link_v);
      await Ops.audit(ctx, tx, "booking.edited", row.id, { what });
    });
    return Ops.ok({ booking: await freshBooking(ctx, row.id) });
  }

  /* Another email gets the confirmation, with a link of its own. The link that went to the wrong address stops working,
     and what was still waiting to be sent goes to the right one. */
  async function newContact(ctx, tx, row, contact) {
    const old = row.contact || {};
    for (const message of await tx.find("messages", { booking_id: row.id, status: "queued" })) await readdress(tx, message, contact);
    const same = String(old.email || "").toLowerCase() === String(contact.email || "").toLowerCase();
    if (same || !contact.email) return {};
    const linkV = (row.link_v || 1) + 1;
    return { link_v: linkV, manage_hash: (await Ops.token(ctx, "manage", Object.assign({}, row, { link_v: linkV }))).hash };
  }

  async function readdress(tx, message, contact) {
    if (message.template === "owner_alert" || message.template.startsWith("gift_")) return;
    const to = { to_email: contact.email, to_phone: contact.phone };
    if (!to.to_email && !to.to_phone) await tx.update("messages", message.id, { status: "dropped", error: "there is nowhere to send it" }, { status: "queued" });
    else await tx.update("messages", message.id, Object.assign(to, { channel: contact.email ? "email" : "sms" }), { status: "queued" });
  }

  function sayConfirmed(ctx, tx, row, once) {
    return Ops.say(ctx, tx, "booking_confirmed", { booking_id: row.id }, { once: "booking_confirmed:" + once });
  }

  /* The van was planned for one part of town. Another part may be another day. */
  function checkedAddress(ctx, row, address) {
    if (!row.address) Ops.stop("not_allowed", "This visit is at the shop, so it has no other address.", "address");
    if (row.zone && address.postal && Engine.zoneFor(ctx.config, address.postal) !== row.zone) {
      Ops.stop("out_of_area", "That address is in another part of town, where the van may not go that day. Cancel this booking and make a new one.", "address.postal");
    }
    return Object.assign({}, address, { postal: address.postal || row.address.postal || null });
  }

  async function checkedVehicle(ctx, row, typed) {
    const saved = typed.id ? await ctx.store.get("vehicles", typed.id) : null;
    if (typed.id && (!saved || saved.client_id !== row.client_id)) Ops.stop("not_found", "That vehicle is not in this client's book.", "vehicle.id");
    const names = { year: "year", make: "make", model: "model", color: "color", plate: "plate", size: "size", paintCode: "paint_code" };
    const vehicle = {};
    for (const name of Object.keys(names)) {
      const value = typed[name] !== undefined && typed[name] !== null && typed[name] !== "" ? typed[name] : saved && saved[names[name]];
      if (value) vehicle[name] = value;
    }
    return vehicle;
  }

  /* Only the questions that belong to the booked services. What is not sent stays as it was; null clears it. */
  function checkedAnswers(ctx, row, typed) {
    if (typeof typed !== "object" || Array.isArray(typed)) Ops.stop("bad_request", "Give the answers by question.", "answers");
    const asked = new Map();
    for (const line of row.lines || []) for (const question of (ctx.config.index.services[line.id] || {}).questions || []) asked.set(question.id, question);
    const answers = Object.assign({}, row.answers);
    for (const id of Object.keys(typed)) {
      if (!asked.has(id)) Ops.stop("bad_request", "That question is not part of this booking.", "answers");
      if (typed[id] === null || typed[id] === "") delete answers[id];
      else answers[id] = checkedAnswer(asked.get(id), typed[id]);
    }
    return Object.keys(answers).length ? answers : null;
  }

  function checkedAnswer(question, value) {
    const choices = (question.choices || []).map((choice) => (choice && choice.id) || choice);
    const fits = {
      check: () => typeof value === "boolean", number: () => Number.isFinite(value), choice: () => choices.includes(value),
      map: () => value !== null && typeof value === "object" && (Array.isArray(value) ? value : Object.keys(value)).length <= 40
    }[question.type] || (() => typeof value === "string" && value.length <= 2000);
    if (!fits()) Ops.stop("bad_request", question.label + ": that answer does not fit the question.", "answers." + question.id);
    return value;
  }

  /* ---------- sending something again ---------- */

  /* Sends it and answers with the link, so that it can also be shown as a code or read out. A second press within a
     minute shows the link and does not send twice. */
  async function sendOp(ctx, args) {
    const row = await findBooking(ctx.store, args.id);
    if (args.what === "pay") return sendPayLink(ctx, row);
    if (!OPEN_VISIT.includes(row.status)) notNow(row);
    if (args.what === "forms") {
      const missing = formsOf(ctx.config, row, await ctx.store.find("form_answers", { booking_id: row.id })).filter((form) => !form.done);
      if (!missing.length) Ops.stop("not_allowed", "There is no form left to fill in.");
    }
    const minute = Math.floor(ctx.now() / MINUTE);
    const message = await ctx.store.tx(async (tx) => {
      const recent = await tx.find("messages", { booking_id: row.id, template: "booking_confirmed", created_at: { gt: ctx.now() - MINUTE }, status: { in: ["queued", "sent"] } }, { limit: 1 });
      if (recent.length) return recent[0];
      const made = await sayConfirmed(ctx, tx, row, row.id + ":again:" + minute);   // it names the forms that are missing, and links to them
      if (made) await Ops.audit(ctx, tx, "booking.sent", row.id, { what: args.what });
      return made;
    });
    return sentAnswer(ctx, message, Ops.link(ctx, "manage", (await Ops.token(ctx, "manage", row)).token), null);
  }

  async function sendPayLink(ctx, row) {
    if (!PAYABLE.includes(row.status)) Ops.stop("not_allowed", STATE_WORDS[row.status]);
    const payment = await ctx.store.tx(async (tx) => {
      await lockMoney(tx, row.id);
      const now = await tx.get("bookings", row.id);
      const payments = await tx.find("payments", { booking_id: row.id });
      // A deposit that was asked for with a link is still that deposit, not the whole bill.
      const open = openLink(ctx, payments);
      const free = freeCents(now, payments);
      if (!open && free <= 0) Ops.stop("not_allowed", NOTHING_DUE);
      if (!open && free < MIN_CARD_CENTS) Ops.stop("not_allowed", "Less than 50 cents can not be paid with a card.");
      const made = open || (await Ops.pay.link(ctx, tx, { kind: "balance", amountCents: free, booking_id: row.id })).payment;
      const isNew = await sayPayLink(ctx, tx, now, made, MINUTE);
      if (isNew) await Ops.audit(ctx, tx, "booking.sent", row.id, { what: "pay" });
      return made;
    });
    const message = (await ctx.store.find("messages", { payment_id: payment.id, template: "payment_link" }, { order: "-created_at", limit: 1 }))[0] || null;
    return sentAnswer(ctx, message, Ops.link(ctx, "pay", (await Ops.token(ctx, "pay", payment)).token), payment.amount_cents);
  }

  function sentAnswer(ctx, message, url, cents) {
    const view = message ? Ops.view.message(message, "staff") : null;
    const words = view ? "Sent to " + view.to + "." : "There is no email or phone number for this customer. Show them the link.";
    return Ops.ok({ sent: !!message, url, cents, message: view, text: words });
  }

  /* ---------- closing a day ---------- */

  /* No new bookings that day, for everyone or for one person. It is a setting like any other, so it goes the way of
     admin.catalog.save. The visits that are booked stay, or are cancelled by the shop with everything given back. */
  async function dayCloseOp(ctx, args) {
    const config = ctx.config;
    const person = args.resourceId ? config.index.resources[args.resourceId] : null;
    if (args.resourceId && !person) Ops.stop("not_found", "There is nobody and nothing with that name.", "resourceId");
    if (args.date < Engine.time.today(config.tz, ctx.now())) Ops.stop("bad_request", "That day is over.", "date");
    const hash = args.idem ? await ctx.hash("day.close|" + args.idem) : null;
    const known = hash ? await closedBefore(ctx, args, hash) : null;
    if (known) return known;
    const visits = await visitsToCancel(ctx, args);
    if (args.preview === true) return closedAnswer(ctx, args, visits.map((visit) => visit.view), [], true);
    checkSeen(ctx, args.expectCents, sum(visits, (visit) => visit.view.returnsCents));
    await closeInSettings(ctx, args, person);
    const failed = [];
    const done = [];
    for (const visit of visits) {
      if (args.then === "keep") { done.push(visit.view); continue; }
      try {
        const now = await Ops.book.cancel(ctx, visit.row, { by: "shop", fee: "policy", reason: args.reason || null });
        done.push(now.outcome ? Object.assign(visit.view, { returnsCents: givenBack(now.outcome) }) : visit.view);
      } catch (err) {
        if (!err || !err.coreStop) ctx.log({ level: "warn", op: "admin.day.close", code: (err && err.code) || null, message: "a visit could not be cancelled" });
        failed.push(visit.view);   // the others still have to be told
      }
    }
    if (args.then === "cancel") {
      // Someone may have booked between the list and the closing. The owner never saw that visit, so it is theirs to decide.
      const seen = new Set(visits.map((visit) => visit.row.id));
      for (const visit of await visitsToCancel(ctx, args)) if (!seen.has(visit.row.id)) failed.push(visit.view);
    }
    // This log is never changed, so it takes ids and amounts. A name in it would outlive the client's own record.
    const short = (view) => ({ id: view.id, start: view.start, returnsCents: view.returnsCents });
    await Ops.audit(ctx, ctx.store, "day.closed", args.date, {
      resourceId: args.resourceId || null, then: args.then, idem: hash, bookings: done.map(short), failed: failed.map(short)
    });
    return closedAnswer(ctx, args, done, failed, false);
  }

  /* The same press again: the first answer, with the names as they are in the bookings now. */
  async function closedBefore(ctx, args, hash) {
    const mark = (await ctx.store.find("audit", { action: "day.closed" })).find((row) => row.detail.idem === hash);
    if (!mark) return null;
    const first = mark.detail;
    if (mark.target !== args.date || first.then !== args.then || first.resourceId !== (args.resourceId || null)) {
      Ops.stop("conflict", "This was sent before with another day or another choice. Please reload the page.", "idem");
    }
    const ids = first.bookings.concat(first.failed).map((view) => view.id);
    const rows = new Map((ids.length ? await ctx.store.find("bookings", { id: { in: ids } }) : []).map((row) => [row.id, row]));
    const named = (view) => ({ id: view.id, start: view.start, client: nameOf(rows.get(view.id)), returnsCents: view.returnsCents });
    return closedAnswer(ctx, args, first.bookings.map(named), first.failed.map(named), false);
  }

  function givenBack(outcome) {
    return outcome.refundCents + outcome.returnGiftCents;
  }

  async function visitsToCancel(ctx, args) {
    const range = dayRange(ctx.config, args.date);
    const rows = await ctx.store.find("bookings", Object.assign(
      { status: { in: ["pending", "confirmed"] }, start_at: { gte: range.from, lt: range.to } }, args.resourceId ? { resource_id: args.resourceId } : {}
    ), { order: "start_at" });
    const out = [];
    for (const row of rows.filter((entry) => entry.end_at > ctx.now() && (entry.status !== "pending" || entry.hold_until > ctx.now()))) {
      // Visits that stay give nothing back.
      const returnsCents = args.then === "keep" ? 0
        : givenBack(outcomeFor(ctx, row, await Ops.pay.forSubject(ctx.store, { booking_id: row.id }), "cancel", "shop", "policy"));
      out.push({ row, view: { id: row.id, start: row.start_at, client: nameOf(row), returnsCents } });
    }
    return out;
  }

  async function closeInSettings(ctx, args, person) {
    const path = person ? "resources." + person.id + ".off" : "closed";
    const shop = Ops.configFrom ? await currentConfig(ctx) : ctx.config;
    const days = person ? (shop.index.resources[person.id] || {}).off || [] : shop.closed;
    if (days.includes(args.date)) return;
    const saved = await Ops.call(ctx, "admin.catalog.save", { set: { [path]: days.concat([args.date]).sort() } });
    if (!saved.ok) Ops.stop(saved.error.code, saved.error.message, saved.error.field);
  }

  /* As it is stored now: two days closed one after the other from the same open page must both stay. */
  async function currentConfig(ctx) {
    const catalog = await Ops.call(ctx, "admin.catalog.get", {});
    if (!catalog.ok) return ctx.config;
    const index = { resources: {} };
    for (const resource of catalog.config.resources) index.resources[resource.id] = resource;
    return Object.assign({}, catalog.config, { index });
  }

  function closedAnswer(ctx, args, bookings, failed, preview) {
    const who = args.resourceId ? ctx.config.index.resources[args.resourceId].name + " has no new bookings" : "No new bookings";
    const day = timeText(ctx, Engine.time.toMs(args.date, 12 * 60, ctx.config.tz), "day");
    const count = plural(bookings.length, "visit", "visits");
    const words = [who + " on " + day + "."];
    if (args.then === "cancel" && bookings.length) words.push(count + (preview ? " would be cancelled." : bookings.length === 1 ? " was cancelled." : " were cancelled."));
    if (args.then === "keep" && bookings.length) words.push(count + (bookings.length === 1 ? " stays booked." : " stay booked."));
    if (failed.length) words.push(plural(failed.length, "visit", "visits") + " could not be cancelled. Cancel " + (failed.length === 1 ? "it" : "them") + " by hand.");
    return Ops.ok({ preview, date: args.date, resourceId: args.resourceId || null, then: args.then, bookings, returnsCents: sum(bookings, (visit) => visit.returnsCents), failed, message: words.join(" ") });
  }

  /* ---------- the bill ---------- */

  function extraCents(extra) {
    return extra.cents * (extra.qty || 1);
  }

  function isTaxRow(extra) {
    return extra.kind === "tax";
  }

  /* Tax on what was added at the chair is a line of its own among the extras, so that
     everything that adds a booking up (engine.due) counts it. Worked out new after every change. */
  function withTax(config, extras) {
    const own = extras.filter((extra) => !isTaxRow(extra));
    const taxable = sum(own.filter((extra) => extra.taxable), extraCents);
    const cents = config.tax.percent ? Math.round((taxable * Math.round(config.tax.percent * 10000)) / 1000000) : 0;
    return cents > 0 ? own.concat({ id: "tax", kind: "tax", name: "Tax", cents, qty: 1, taxable: false }) : own;
  }

  /* Money that is being taken at this moment counts as paid, so that two people can not both ask for it. */
  function onTheWay(payments) {
    return sum(payments, (row) => {
      if (row.status === "processing" && row.mode === "saved" && !FEE_KINDS.includes(row.kind)) return row.amount_cents - row.tip_cents;
      const mark = row.status === "authorized" && /^capture:(\d+)$/.exec(row.failure_code || "");
      return mark ? Number(mark[1]) - row.tip_cents : 0;
    });
  }

  function freeCents(row, payments) {
    return Math.max(0, Engine.due(row, payments).dueCents - onTheWay(payments));
  }

  /* What a tip percentage is worked out from: the services and extras, without tax. */
  function tipBase(row, withoutTax) {
    const quote = row.quote || {};
    const extras = (row.extras || []).filter((extra) => !withoutTax || !isTaxRow(extra));
    return Math.max(0, (quote.subtotalCents || 0) - (quote.discountCents || 0) + sum(extras, extraCents));
  }

  function tipPercents(config) {
    return ((config.tips || {}).percents || []).filter((percent) => percent > 0);
  }

  /* The most that may be added as tips to a card the customer is not holding. All of them together, not each. */
  function tipCap(ctx, row) {
    const percents = tipPercents(ctx.config);
    return percents.length ? Math.round((tipBase(row, false) * Math.max(...percents)) / 100) : 0;
  }

  function tipsOnCard(payments) {
    return sum(payments.filter((row) => ["saved", "hold"].includes(row.mode) && ["succeeded", "processing"].includes(row.status)), (row) => row.tip_cents);
  }

  function openHolds(payments) {
    return payments.filter((row) => row.mode === "hold" && row.status === "authorized" && !row.failure_code).sort((a, b) => b.amount_cents - a.amount_cents);
  }

  function openLink(ctx, payments) {
    return payments.find((row) => row.status === "open" && row.mode === "pay" && row.due_at > ctx.now() && !FEE_KINDS.includes(row.kind)) || null;
  }

  function cardOf(payment) {
    return payment.card_last4 ? { brand: payment.card_brand, last4: payment.card_last4 } : null;
  }

  async function cardState(ctx, row, dueCents) {
    const saved = row.card_id ? await ctx.store.get("cards", row.card_id) : null;
    const out = { brand: saved ? saved.brand : null, last4: saved ? saved.last4 : null, mayCharge: false, why: null };
    if (!saved) out.why = "There is no card on file for this booking. Send a pay link instead.";
    else if (!PAYABLE.includes(row.status)) out.why = STATE_WORDS[row.status];
    else if (dueCents === 0) out.why = "Nothing is due. Only a tip can still be charged.";
    else if (dueCents < MIN_CARD_CENTS) out.why = "A card can not be charged less than 50 cents.";
    else out.mayCharge = true;
    return out;
  }

  /* What the checkout screen shows. Read from the rows every time, never remembered. */
  async function checkoutView(ctx, bookingId) {
    const row = await ctx.store.get("bookings", bookingId);
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: bookingId });
    const quote = row.quote || {};
    const sums = dueOf(row, payments);
    const extras = row.extras || [];
    const link = openLink(ctx, payments);
    const base = tipBase(row, true);
    const live = PAYABLE.includes(row.status);
    return {
      bookingId: row.id, ref: row.ref, status: row.status, name: nameOf(row),
      lines: Ops.view.booking(row, "staff").lines,
      extras: extras.filter((extra) => !isTaxRow(extra)).map((extra) => ({ id: extra.id, itemId: extra.item_id || null, kind: extra.kind, name: extra.name, cents: extra.cents, qty: extra.qty, totalCents: extraCents(extra) })),
      subtotalCents: quote.subtotalCents || 0, discountCents: quote.discountCents || 0, discountLabel: quote.discountLabel || null,
      extrasCents: sum(extras.filter((extra) => !isTaxRow(extra)), extraCents),
      taxCents: (quote.taxCents || 0) + sum(extras.filter(isTaxRow), extraCents),
      tipCents: quote.tipCents || 0, totalCents: sums.totalCents, creditCents: sums.creditCents, giftCents: sums.giftCents,
      paid: payments.filter((payment) => payment.status === "succeeded" && payment.mode !== "setup").map((payment) => ({
        paymentId: payment.id, kind: payment.kind, mode: payment.mode, how: capital(howPaid(payment)), cents: payment.captured_cents - payment.tip_cents,
        tipCents: payment.tip_cents, refundedCents: payment.refunded_cents, at: payment.settled_at || payment.created_at
      })),
      paidCents: sums.paidCents,
      held: openHolds(payments).map((payment) => ({ paymentId: payment.id, cents: payment.amount_cents, lapsesAt: payment.lapses_at, card: cardOf(payment) })),
      heldCents: sum(openHolds(payments), (payment) => payment.amount_cents),
      waitingCents: onTheWay(payments),
      dueCents: Math.max(0, sums.dueCents - onTheWay(payments)),
      tips: live ? tipPercents(ctx.config).map((percent) => ({ percent, cents: Math.round((base * percent) / 100) })) : [],
      maxCardTipCents: live ? Math.max(0, tipCap(ctx, row) - tipsOnCard(payments)) : 0,
      card: await cardState(ctx, row, Math.max(0, sums.dueCents - onTheWay(payments))),
      link: link ? await linkView(ctx, link.id, Ops.link(ctx, "pay", (await Ops.token(ctx, "pay", link)).token)) : null
    };
  }

  async function checkoutOp(ctx, args) {
    const row = await findBooking(ctx.store, args.bookingId);
    return Ops.ok(await checkoutView(ctx, row.id));
  }

  /* ---------- extras: something added at the chair ---------- */

  /* An item or an option from the shop's own list, at its own price. */
  function listedExtra(ctx, args, qty) {
    if (args.name !== undefined && args.name !== null) Ops.stop("bad_request", "Give an item from the list, or a name and a price, not both.", "name");
    if (args.cents !== undefined && args.cents !== null) Ops.stop("bad_request", "Things from the list have their own price.", "cents");
    const config = ctx.config;
    const item = config.index.items[args.id];
    const thing = item || config.index.options[args.id];
    if (!thing) Ops.stop("not_found", "That is not on the list.", "id");
    let cents = thing.priceCents;
    for (const tier of (item && item.tiers) || []) if (qty >= tier[0]) cents = tier[1];
    if (!Number.isSafeInteger(cents)) Ops.stop("not_ready", "The price of " + thing.name + " is not set yet.", "id");
    const taxable = config.tax.on.includes(item ? "items" : "services") && thing.taxable !== false;
    return { item_id: thing.id, kind: item ? "item" : "option", name: thing.name, cents, qty, taxable };
  }

  /* A name and a price typed by hand. What was typed is what is charged, so no tax is added. */
  function typedExtra(args, qty) {
    if (!args.name) Ops.stop("bad_request", "Say what it is.", "name");
    if (!args.cents) Ops.stop("bad_request", "Say what it costs.", "cents");
    return { item_id: null, kind: "custom", name: args.name, cents: args.cents, qty, taxable: false };
  }

  /* Above $200, all typed extras of a booking together: pressing twice must not get around it. */
  function checkTyped(ctx, extra, known) {
    if (extra.kind !== "custom") return;
    if (extra.cents < 0) needOwner(ctx, "Only the owner can take money off the bill.");
    const typed = sum(known.filter((one) => one.kind === "custom" && one.cents > 0), extraCents) + extraCents(extra);
    if (typed > BIG_EXTRA_CENTS) needOwner(ctx, "Only the owner can add more than " + money(ctx, BIG_EXTRA_CENTS) + " by hand.");
  }

  function stockLines(ctx, extra) {
    const item = extra.kind === "item" ? ctx.config.index.items[extra.item_id] : null;
    return item ? [{ id: item.pool || item.id, qty: extra.qty }] : [];
  }

  function checkOpen(row) {
    if (!PAYABLE.includes(row.status)) Ops.stop("not_allowed", STATE_WORDS[row.status] || "This booking has changed. Look at it again.");
  }

  async function extraOp(ctx, args) {
    const row = await findBooking(ctx.store, args.bookingId);
    checkOpen(row);
    const qty = args.qty || 1;
    const extra = args.id ? listedExtra(ctx, args, qty) : typedExtra(args, qty);
    // With an idem the extra gets its id from it, so a double press finds the first one.
    const id = args.idem ? "ex_" + (await ctx.hash("extra|" + row.id + "|" + args.idem)).slice(0, 20) : ctx.id("ex");
    await ctx.store.tx(async (tx) => {
      await lockMoney(tx, row.id);
      const fresh = await tx.get("bookings", row.id);
      checkOpen(fresh);
      const known = fresh.extras || [];
      if (known.some((one) => one.id === id)) return;
      if (known.length >= 40) Ops.stop("not_allowed", "That is a lot of extras. Add up some of them.");
      checkTyped(ctx, extra, known);
      const extras = withTax(ctx.config, known.concat(Object.assign({ id, by_staff: ctx.auth.staff.id, at: ctx.now() }, extra)));
      if (((fresh.quote || {}).totalCents || 0) + sum(extras, extraCents) < 0) Ops.stop("bad_request", "That takes off more than the whole bill.", "cents");
      await tx.takeStock(stockLines(ctx, extra));
      await tx.update("bookings", row.id, { extras });
    });
    return Ops.ok(await checkoutView(ctx, row.id));
  }

  async function extraRemoveOp(ctx, args) {
    const row = await findBooking(ctx.store, args.bookingId);
    checkOpen(row);
    await ctx.store.tx(async (tx) => {
      await lockMoney(tx, row.id);
      const known = (await tx.get("bookings", row.id)).extras || [];
      const gone = known.find((extra) => extra.id === args.id && !isTaxRow(extra));
      if (!gone) Ops.stop("not_found", "That is not on the bill any more.");
      const extras = withTax(ctx.config, known.filter((extra) => extra.id !== gone.id));
      if (((row.quote || {}).totalCents || 0) + sum(extras, extraCents) < 0) Ops.stop("not_allowed", "Take the discount off first. It would be more than the whole bill.");
      await tx.giveStock(stockLines(ctx, gone));
      await tx.update("bookings", row.id, { extras });
    });
    return Ops.ok(await checkoutView(ctx, row.id));
  }

  /* ---------- a press of the pay button, counted once ----------

     Every press carries an idem. It is written to the events table as "desk:<hash>:<n>" before any
     money is asked for, with a fingerprint of the arguments. When it is over a second row says how it
     ended: the payment's id, or "refused" when nothing was done and the same press may be tried again. */

  async function claimPress(ctx, tx, args) {
    const { hash, argsHash } = await fingerprint(ctx, args);
    for (let n = 0; n < 50; n += 1) {
      const key = "desk:" + hash + ":" + n;
      const row = await tx.get("events", key);
      if (!row) {
        await tx.insert("events", { id: key, type: argsHash });
        return { key, paymentId: null };
      }
      if (row.type !== argsHash) Ops.stop("conflict", "This was already sent with different details. Look at the bill again and start over.", "idem");
      const ended = await tx.get("events", key + ":end");
      if (!ended) Ops.stop("not_ready", "This payment is being taken right now. Wait a moment, then look at the bill again.");
      if (ended.type !== "refused") return { key, paymentId: ended.type };
    }
    return Ops.stop("conflict", "This was tried too often. Look at the bill again and start over.", "idem");
  }

  async function fingerprint(ctx, args) {
    const parts = [args.bookingId, args.method, args.tipCents || 0, args.amountCents || 0, args.code || ""];
    return { hash: (await ctx.hash(args.idem)).slice(0, 40), argsHash: (await ctx.hmac("desk|" + parts.join("|"))).slice(0, 43) };
  }

  function endPress(tx, claim, result) {
    return tx.insert("events", { id: claim.key + ":end", type: result });
  }

  /* ---------- taking money ---------- */

  const NOTHING_DUE = "Nothing is due any more.";

  /* What this press should take: `bill` toward the visit and `tip` on top of it. */
  function readAmounts(ctx, row, payments, args) {
    const free = freeCents(row, payments);
    const tip = args.tipCents || 0;
    const asked = args.amountCents === undefined || args.amountCents === null ? null : args.amountCents;
    if (asked !== null && asked > free && free > 0) checkSeen(ctx, args.expectCents, free + tip);
    if (asked !== null && asked > free) Ops.stop("not_allowed", free > 0 ? "That is more than what is still due, which is " + money(ctx, free) + "." : NOTHING_DUE, "amountCents");
    const bill = asked === null ? free : asked;
    if (bill + tip <= 0) Ops.stop("not_allowed", waitingWords(payments) || NOTHING_DUE);
    checkSeen(ctx, args.expectCents, bill + tip);
    return { bill, tip, all: bill + tip, kind: bill > 0 ? "balance" : "tip" };
  }

  function waitingWords(payments) {
    return onTheWay(payments) > 0 ? "A charge is still being checked. Wait a moment, then look at the bill again." : null;
  }

  function checkCardTip(ctx, row, payments, tip) {
    if (!tip) return;
    const left = tipCap(ctx, row) - tipsOnCard(payments);
    if (tip > left) Ops.stop("not_allowed", left > 0 ? "The most that can be added as a tip on this card is " + money(ctx, left) + ". For more, send a pay link." : "No more tip can be added on this card. Send a pay link instead.", "tipCents");
  }

  /* A customer may have paid their link a second ago, and the news is still on its way. Ask before taking more. */
  async function bringUpToDate(ctx, bookingId) {
    for (const payment of await Ops.pay.forSubject(ctx.store, { booking_id: bookingId })) {
      if (!payment.intent_id || !["open", "processing"].includes(payment.status)) continue;
      try {
        await Ops.pay.settle(ctx, payment.id);
      } catch (err) {
        ctx.log({ level: "warn", op: "checkout", code: (err && err.code) || null, message: "could not look at an open payment" });
      }
    }
  }

  /* Cash and the shop's own card reader: the money is in the drawer, we write it down. */
  function takeByHand(ctx, tx, row, payments, args) {
    const amounts = readAmounts(ctx, row, payments, args);
    return Ops.pay.record(ctx, tx, { kind: amounts.kind, mode: args.method, amountCents: amounts.all, tipCents: amounts.tip, booking_id: row.id });
  }

  /* As much of the bill as the gift card has. The rest stays due. */
  async function takeGift(ctx, tx, row, payments, args) {
    if (!args.code) Ops.stop("bad_request", "Type the code on the gift card.", "code");
    if (args.tipCents) Ops.stop("bad_request", "A gift card pays the bill, not the tip. Take the tip another way.", "tipCents");
    const amounts = readAmounts(ctx, row, payments, args);
    const spent = await Ops.value.spend(ctx, tx, { code: args.code, maxCents: amounts.bill, booking_id: row.id });
    return Ops.pay.record(ctx, tx, { kind: "balance", mode: "gift", amountCents: spent.cents, booking_id: row.id, voucher_id: spent.voucher_id });
  }

  async function takeByLink(ctx, tx, row, payments, args) {
    const amounts = readAmounts(ctx, row, payments, args);
    const made = await Ops.pay.link(ctx, tx, { kind: amounts.kind, amountCents: amounts.all, tipCents: amounts.tip, booking_id: row.id });
    await sayPayLink(ctx, tx, row, made.payment, SAY_GAP);
    return made.payment;
  }

  /* The same link again after a while is a reminder. Within `gap` it was a second press. */
  async function sayPayLink(ctx, tx, row, payment, gap) {
    const sent = await tx.find("messages", { payment_id: payment.id, template: "payment_link" });
    if (sent.some((message) => message.created_at > ctx.now() - gap)) return null;
    return Ops.say(ctx, tx, "payment_link", { payment_id: payment.id, booking_id: row.id, client_id: row.client_id }, {
      once: "payment_link:" + payment.id + (sent.length ? ":" + sent.length : ""), data: { cents: payment.amount_cents, reason: payment.kind }
    });
  }

  const AT_THE_DESK = { cash: takeByHand, reader: takeByHand, gift: takeGift, link: takeByLink };

  /* Nothing here talks to the gateway, so the claim, the money and the end of the claim are one transaction. */
  async function payAtDesk(ctx, bookingId, args) {
    return ctx.store.tx(async (tx) => {
      await lockMoney(tx, bookingId);
      const claim = await claimPress(ctx, tx, args);
      if (claim.paymentId) return claim.paymentId;
      const row = await tx.get("bookings", bookingId);
      checkOpen(row);
      const payment = await AT_THE_DESK[args.method](ctx, tx, row, await tx.find("payments", { booking_id: bookingId }), args);
      await endPress(tx, claim, payment.id);
      return payment.id;
    });
  }

  /* The saved card and the hold go through the gateway: first the claim is written down, then the money
     is asked for. If we stop in between, the claim stays, and a second press can not charge again. */
  async function payByCard(ctx, bookingId, args) {
    const plan = await ctx.store.tx(async (tx) => {
      await lockMoney(tx, bookingId);
      const claim = await claimPress(ctx, tx, args);
      if (claim.paymentId) return { claim };
      const row = await tx.get("bookings", bookingId);
      checkOpen(row);
      const payments = await tx.find("payments", { booking_id: bookingId });
      return Object.assign({ claim }, args.method === "saved_card" ? planSaved(ctx, row, payments, args) : planHold(ctx, row, payments, args));
    });
    if (plan.claim.paymentId) return plan.claim.paymentId;
    let done;
    try {
      done = plan.holdId
        ? await Ops.pay.capture(ctx, plan.holdId, plan.all, { tipCents: plan.tip })
        : await Ops.pay.charge(ctx, { kind: plan.kind, amountCents: plan.all, tipCents: plan.tip, booking_id: bookingId });
    } catch (err) {
      // Refused before anything was sent: the same press may be tried again. Anything else is not known, and stays claimed.
      if (err && err.coreStop) await endPress(ctx.store, plan.claim, "refused");
      throw err;
    }
    await endPress(ctx.store, plan.claim, done.payment.id);
    return done.payment.id;
  }

  function planSaved(ctx, row, payments, args) {
    if (!row.card_id) Ops.stop("not_allowed", "There is no card on file for this booking. Send a pay link instead.");
    const amounts = readAmounts(ctx, row, payments, args);
    if (amounts.all < MIN_CARD_CENTS) Ops.stop("bad_request", "A card can not be charged less than 50 cents.", "amountCents");
    checkCardTip(ctx, row, payments, amounts.tip);
    return amounts;
  }

  /* The bank lets go of whatever is not taken. When the bill is more than the hold, the rest stays due. */
  function planHold(ctx, row, payments, args) {
    const hold = openHolds(payments)[0];
    if (!hold) Ops.stop("not_allowed", "There is no hold on a card for this booking.");
    const tip = args.tipCents || 0;
    const room = Math.max(0, hold.amount_cents - tip);
    const free = freeCents(row, payments);
    if (args.amountCents > room || room === 0) Ops.stop("not_allowed", "That is more than the " + money(ctx, hold.amount_cents) + " held.", "amountCents");
    const amounts = readAmounts(ctx, row, payments, Object.assign({}, args, { amountCents: args.amountCents || (free ? Math.min(free, room) : undefined) }));
    if (amounts.bill === 0) Ops.stop("not_allowed", NOTHING_DUE + " Let the hold go instead.");
    if (amounts.all < MIN_CARD_CENTS) Ops.stop("bad_request", "A card can not be charged less than 50 cents.", "amountCents");
    checkCardTip(ctx, row, payments, tip);
    return Object.assign(amounts, { holdId: hold.id });
  }

  /* A hold has done its work when nothing is due any more. */
  async function letGoIfPaid(ctx, bookingId) {
    const row = await ctx.store.get("bookings", bookingId);
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: bookingId });
    if (Engine.due(row, payments).dueCents > 0) return 0;
    if (row.balance_at) await ctx.store.update("bookings", row.id, { balance_at: null }, { balance_at: row.balance_at });
    return releaseHolds(ctx, openHolds(payments));
  }

  async function releaseHolds(ctx, holds) {
    let cents = 0;
    for (const hold of holds) {
      const done = await Ops.pay.release(ctx, hold.id);
      if (done.payment.status === "canceled") cents += hold.amount_cents;
    }
    return cents;
  }

  /* Answers what happened, not only whether it worked: a declined card is an answer too.
     status: "paid" | "processing" | "link_sent" | "failed". */
  async function payOp(ctx, args) {
    const booking = await findBooking(ctx.store, args.bookingId);
    await bringUpToDate(ctx, booking.id);
    const onCard = args.method === "saved_card" || args.method === "capture_hold";
    const paymentId = await (onCard ? payByCard : payAtDesk)(ctx, booking.id, args);
    const payment = await ctx.store.get("payments", paymentId);
    const releasedCents = payment.status === "succeeded" ? await letGoIfPaid(ctx, booking.id) : 0;
    const checkout = await checkoutView(ctx, booking.id);
    const answer = await sayHow(ctx, booking, payment, checkout);
    if (releasedCents) answer.message = [answer.message, "The " + money(ctx, releasedCents) + " hold was let go."].filter(Boolean).join(" ");
    return Ops.ok(Object.assign(answer, { payment: Ops.view.payment(payment, "staff"), releasedCents, checkout }));
  }

  async function sayHow(ctx, booking, payment, checkout) {
    if (payment.status === "succeeded") {
      const rest = checkout.dueCents ? " " + money(ctx, checkout.dueCents) + " is still due." : "";
      return { status: "paid", message: "Paid " + money(ctx, payment.captured_cents) + ", " + howPaid(payment).replace(/^C(?=ash|ard)/, "c") + "." + rest };
    }
    if (payment.status === "processing") return { status: "processing", message: "The payment service is slow to answer. We are checking, and will finish this for you. Do not charge again." };
    if (payment.status === "authorized") return { status: "failed", message: "The bank did not let us take the hold. It still stands. Try again, or send a pay link." };
    const sent = checkout.link ? await wasSent(ctx, checkout.link.paymentId) : false;
    const how = !checkout.link ? "" : sent ? " We sent the customer a pay link for " + money(ctx, checkout.link.cents) + "."
      : " There is no email or phone number for this customer, so show them the pay link for " + money(ctx, checkout.link.cents) + ".";
    if (payment.status === "open") return { status: "link_sent", message: how.trim() };
    const why = payment.failure_code === "authentication_required" ? "The bank wants the customer to approve this payment."
      : payment.failure_code === "no_card" ? "There is no card on file any more." : payment.mode === "hold" ? "The hold on the card has ended." : "The card was declined.";
    return { status: checkout.link ? "link_sent" : "failed", message: why + " Nothing was charged." + how };
  }

  async function wasSent(ctx, paymentId) {
    return (await ctx.store.find("messages", { payment_id: paymentId, template: "payment_link" }, { limit: 1 })).length > 0;
  }

  /* Let the hold go before anything is taken. Also one that was only planned. Doing it again changes nothing. */
  async function releaseOp(ctx, args) {
    const row = await findBooking(ctx.store, args.bookingId);
    const payments = await Ops.pay.forSubject(ctx.store, { booking_id: row.id });
    const holds = openHolds(payments);
    const planned = row.hold_at ? await ctx.store.update("bookings", row.id, { hold_at: null }, { hold_at: row.hold_at }) : null;
    if (!holds.length && !planned && !payments.some((payment) => payment.mode === "hold" && payment.status === "canceled")) Ops.stop("not_allowed", "There is no hold on a card for this booking.");
    const releasedCents = await releaseHolds(ctx, holds);
    return Ops.ok({ releasedCents, checkout: await checkoutView(ctx, row.id) });
  }

  /* ---------- the operations ---------- */

  function staff(args, run, writes) {
    return { who: "staff", writes: writes === true, args, run };
  }

  /* A tablet on the counter takes orders and scans codes. The day, the clients and the money are for people, so here
     only the two about the device itself are open to a station. */
  Ops.register({
    "staff.pin": { who: "public", limit: "guess", demo: true, writes: true, args: { pin: "text:12" }, run: pinOp },
    "staff.link": { who: "public", limit: "link", writes: true, args: { email: "email" }, run: linkOp },
    "staff.open": { who: "public", limit: "guess", writes: true, args: { email: "email", code: "code", keep: "bool?" }, run: openOp },
    "staff.me": { who: "staff", station: true, args: {}, run: meOp },
    "staff.out": { who: "staff", station: true, args: { everywhere: "bool?" }, run: outOp },

    "admin.today": staff({ date: "date?" }, todayOp),
    "admin.calendar": staff({ from: "date", to: "date", resourceId: "id?" }, calendarOp),
    "admin.booking.get": staff({ id: "id" }, getOp),
    "admin.booking.new": staff({
      lines: "lines", slot: "slot", partySize: "int:1:500?", postal: "postal?", zone: "id?", address: "address?", client: "person?", clientId: "id?", vehicle: "vehicle?",
      answers: "json:8000?", note: "text:500?", code: "code?", giftCode: "code?", useCredit: "bool?", marketingOk: "bool?", agreed: "bool?",
      pay: "enum:none|link|cash|reader", source: "enum:phone|walk_in|counter?", idem: "uuid"
    }, newOp, true),
    "admin.booking.edit": staff({ id: "id", address: "address?", vehicle: "vehicle?", note: "text:500?", answers: "json:8000?", contact: "person?" }, editOp, true),
    "admin.booking.send": staff({ id: "id", what: "enum:confirmation|forms|pay" }, sendOp, true),
    "admin.booking.status": staff({ id: "id", status: "enum:arrived|done|confirmed" }, statusOp, true),
    "admin.booking.cancel": staff({ id: "id", by: "enum:shop|client", fee: "enum:policy|none?", reason: "text:300?", preview: "bool?", expectCents: "cents:0:5000000?" }, cancelOp, true),
    "admin.booking.noShow": staff({ id: "id", fee: "enum:policy|none?", preview: "bool?", expectCents: "cents:0:5000000?" }, noShowOp, true),
    "admin.booking.move": staff({ id: "id", slot: "slot" }, moveOp, true),
    "admin.booking.change": staff({ id: "id", lines: "lines?", partySize: "int:1:500?" }, changeOp, true),
    "admin.booking.repeat": staff({ id: "id", everyWeeks: "int:1:26", count: "int:1:12" }, repeatOp, true),
    "admin.booking.say": staff({ id: "id", what: "enum:on_the_way|late|ready", minutes: "int:1:240?" }, sayOp, true),
    "admin.block.add": staff({ resourceId: "id", start: "ms", end: "ms", note: "text:200?" }, blockAddOp, true),
    "admin.block.remove": staff({ id: "id" }, blockRemoveOp, true),
    "admin.day.close": { who: "owner", writes: true, args: { date: "date", resourceId: "id?", then: "enum:keep|cancel", reason: "text:300?", preview: "bool?", expectCents: "cents:0:1000000000?", idem: "uuid?" }, run: dayCloseOp },

    "admin.checkout.get": staff({ bookingId: "id" }, checkoutOp),
    "admin.checkout.extra": staff({ bookingId: "id", id: "id?", name: "name?", cents: "cents:-1000000:1000000?", qty: "int:1:100?", idem: "uuid?" }, extraOp, true),
    "admin.checkout.extra.remove": staff({ bookingId: "id", id: "id" }, extraRemoveOp, true),
    "admin.checkout.pay": staff({
      bookingId: "id", method: "enum:saved_card|capture_hold|cash|reader|link|gift", tipCents: "cents:0:1000000?", amountCents: "cents:1:10000000?", code: "code?", expectCents: "cents:0:15000000?", idem: "uuid"
    }, payOp, true),
    "admin.checkout.release": staff({ bookingId: "id" }, releaseOp, true),

    "admin.waits": staff({ date: "date?" }, waitsOp),
    "admin.wait.remove": staff({ id: "id" }, waitRemoveOp, true)
  });

  Ops.onSweep("desk.no_shows", 26, sweepNoShows);
  Ops.onSweep("desk.arrivals", 27, sweepArrivals);
  Ops.onSweep("desk.come_back", 85, sweepComeBack);
})(typeof globalThis !== "undefined" ? globalThis : this);
