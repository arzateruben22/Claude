/* The client's own account (API.md section 9, "Client (signed in)").

   Signing in by an emailed link, and everything a client sees and changes about
   themselves: visits, receipts, saved cards, prepaid visits, a plan, vehicles.

   How it stays safe

   1. Holding the link is the only way in. account.link does the same work and
      gives the same answer whether or not the email is known, so nobody can use
      it to find out who is a client here.
   2. Every row is looked up by the signed-in client, never only by an id they
      sent. Someone else's id answers not_found, the same as an id that does not
      exist.
   3. The email is the key to the account, so a client can not change it here.
      That is staff work (admin.client.save).
   4. Money goes through ops-pay.js. This file never calls the gateway.

   The file also holds what the client's page and the shop's client book both
   need, on CoreOps.people. ops-clients.js uses it:

     people.rowId(ctx, prefix, idem)            the id a row gets when it is made with an idem, so that sending it twice makes one row
     people.saveVehicle(ctx, tx, clientId, v)   make or change a vehicle that belongs to this client
     people.readPrefs(ctx, given, known)        only the choices of config.preferences
     people.formsFor(config, booking)           the forms its services ask for: [{ id, name }]
     people.visitFields(config, booking, all)   what staff filled in: [{ id, label, type, value }]. Without all: only what the client may see
     people.receipts(ctx, rows)                 payments and refunds in plain words
     people.lotsOf(ctx, creditRows)             what is left of each grant that has not ended
     people.credits(ctx, creditRows)            visits bought and not used yet by service, with the next expiry
     people.planOf(ctx, rows), plansOf          the running plan or null, all of them
     people.unpaid(ctx, rows)                   what is still to be paid, by visit or order
     people.photoViews(ctx, photos, audience)   photos with an address to load them from
     people.rowsOf(ctx, store, clientId)        everything of one client, each table read once
     people.findIn(store, table, field, ids)    rows whose field is one of these ids
     people.isComing, isPast(ctx, booking)      a visit that is agreed and ahead, one that is over
     people.readMarketing, cleanAddress, formsLeft, purchaseName, atProvider, dateWords, timeWords, group: see below */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  if (!Ops) throw new Error("ops-account.js: load ops.js first");

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const SIGN_IN_LIFE = 15 * MINUTE;
  const MAX_VEHICLES = 30;
  const DAY = 24 * 60 * 60 * 1000;
  const PAST_SHOWN = 30;
  const USES_SHOWN = 20;    // of a plan, a pack or a code: the last times it was used
  const ORDERS_SHOWN = 20;

  const FEE_KINDS = ["fee_late_cancel", "fee_no_show"];
  const KEPT = ["confirmed", "arrived"];                 // a visit that is agreed and not finished
  const RUNNING = ["active", "past_due", "stopping"];    // a plan that is not over
  const COUNTER_USE = ["redeemed", "redeemed_worth", "raincheck"];    // ops-extras.js: a pass shown at the counter, and one given again
  const OPEN_ORDERS = ["received", "making", "ready"];
  const FOR_THE_YOUNG = /\b(kids?|child(ren)?|teens?|under \d+)\b/i;    // only for picking a sample client to show

  /* ---------- small helpers ---------- */

  function engine() {
    return root.CoreEngine;
  }

  function given(value) {
    return value !== undefined && value !== null;
  }

  function group(rows, field) {
    const out = new Map();
    for (const row of rows) {
      if (!out.has(row[field])) out.set(row[field], []);
      out.get(row[field]).push(row);
    }
    return out;
  }

  function inList(ctx, list, id) {
    const all = (ctx.config.index && ctx.config.index[list]) || {};
    return typeof id === "string" && Object.prototype.hasOwnProperty.call(all, id) ? all[id] : null;
  }

  /* "January 5, 2027" and "Tue, Jan 5 at 2:30 PM", in the shop's own time zone. */
  function dateWords(ctx, ms) {
    return engine().time.label(ms, ctx.config.tz, ctx.config.locale, "date");
  }

  function timeWords(ctx, ms) {
    return engine().time.label(ms, ctx.config.tz, ctx.config.locale, "full");
  }

  function money(ctx, cents) {
    return engine().money(cents, ctx.config);
  }

  /* The signed-in client as the row is now. ctx.auth holds it as it was when the request came in. */
  async function self(ctx, store) {
    const client = await store.get("clients", ctx.auth.client.id);
    if (!client) Ops.stop("sign_in");
    return client;
  }

  const ID_LETTERS = "abcdefghijklmnopqrstuvwxyz234567";

  /* Rows without an idem column (a vehicle, a note, a photo) are safe to send twice in another way: their id is worked
     out from the idem and from who is asking, so a second try finds the row the first one made. */
  async function rowId(ctx, prefix, idem) {
    if (!idem) return ctx.id(prefix);
    const auth = ctx.auth || {};
    const who = (auth.staff && auth.staff.id) || (auth.client && auth.client.id) || "none";
    const text = await ctx.hash(["row", ctx.shopId, prefix, who, idem].join("|"));
    let out = prefix + "_";
    for (let at = 0; at < 40; at += 2) out += ID_LETTERS[parseInt(text.slice(at, at + 2), 16) & 31];
    return out;
  }

  /* ---------- signing in ---------- */

  const DECOY = "account.link: nobody by that email";

  /* The answer never says whether the email is known, and the work is the same: for an unknown one the same rows are
     written and then thrown away with the transaction. So the time it takes says nothing either. */
  async function accountLink(ctx, args) {
    const emailLc = args.email.toLowerCase();
    const sessionId = ctx.id("ss");
    const made = await Ops.token(ctx, "sign_in", { id: sessionId });
    let known = false;
    try {
      await ctx.store.tx(async (tx) => {
        const client = (await tx.find("clients", { email_lc: emailLc }, { limit: 1 }))[0] || null;
        const real = !!client && !client.provisional;
        await tx.insert("sessions", {
          id: sessionId, kind: "sign_in", subject_id: real ? client.id : ctx.id("cl"),
          token_hash: made.hash, expires_at: ctx.now() + SIGN_IN_LIFE
        });
        await Ops.say(ctx, tx, "sign_in", { session_id: sessionId }, { to: { email: real ? client.email : args.email } });
        if (!real) throw new Error(DECOY);
      });
      known = true;
    } catch (err) {
      if (!err || err.message !== DECOY) throw err;
    }
    if (ctx.demo !== true) return { sent: true };
    // A demo sends no email, so the page shows the link instead.
    return { sent: true, demoLink: known ? Ops.link(ctx, "account", made.token) : null };
  }

  /* Only in a demo: the sign-in link of the sample client with the most on their page, so that a visitor can see what
     a regular sees without knowing an email. */
  async function accountSample(ctx) {
    const client = await fullest(ctx);
    return client ? accountLink(ctx, { email: client.email }) : { sent: false, demoLink: null };
  }

  async function fullest(ctx) {
    const [clients, bookings, orders, plans, credits, passes, cards] = await Promise.all(
      ["clients", "bookings", "orders", "memberships", "credits", "vouchers", "cards"].map((table) => ctx.store.find(table, {})));
    const points = new Map();
    // Each kind of thing counts, more of the same only so far.
    const count = (rows, each, most) => {
      for (const [id, own] of group(rows.filter((row) => row.client_id), "client_id")) points.set(id, (points.get(id) || 0) + Math.min(own.length * each, most));
    };
    count(bookings.filter((row) => isComing(ctx, row)).concat(orders.filter((row) => OPEN_ORDERS.includes(row.status))), 6, 6);
    count(bookings.filter((row) => row.status === "done").concat(orders.filter((row) => row.status === "picked_up")), 1, 5);
    count(bookings.filter((row) => row.status === "no_show" || row.status === "cancelled"), -2, 0);
    count(running(plans), 4, 4);
    count(credits.filter((row) => !row.membership_id && row.delta > 0).concat(passes.filter((row) => row.kind === "code")), 2, 2);
    count(cards.filter((row) => row.guest !== true), 1, 1);
    // Sample people come as they are needed. Somebody who keeps to one service, at a steady pace, looks like a regular.
    const comes = bookings.filter((row) => row.client_id && (row.status === "done" || isComing(ctx, row))).map((row) => ({ client_id: row.client_id, at: row.start_at, what: row.lines[0].id }))
      .concat(orders.filter((row) => row.client_id && row.status === "picked_up").map((row) => ({ client_id: row.client_id, at: row.created_at, what: null })));
    for (const [id, own] of group(comes, "client_id")) {
      const times = own.map((one) => one.at).sort((a, b) => a - b);
      const near = times.filter((at, i) => i > 0 && at - times[i - 1] < (own[0].what ? 8 : 1) * DAY).length;
      const kinds = own.map((one) => one.what).filter(Boolean);
      const same = Math.max(0, ...kinds.map((what) => kinds.filter((other) => other === what).length));
      const young = kinds.filter((what) => FOR_THE_YOUNG.test((inList(ctx, "services", what) || {}).name || "")).length;
      points.set(id, (points.get(id) || 0) - 2 * near + Math.min(same, 3) - (young ? 6 : 0));
    }
    return clients.filter((row) => row.email && !row.provisional && points.get(row.id) > 0)
      .sort((a, b) => points.get(b.id) - points.get(a.id) || a.created_at - b.created_at || (a.id < b.id ? -1 : 1))[0] || null;
  }

  const LINK_OVER = "This sign-in link was already used or is too old. Please ask for a new one.";

  async function accountOpen(ctx, args) {
    return ctx.store.tx(async (tx) => {
      const link = await Ops.byToken(ctx, tx, "sign_in", args.token);
      if (!link || link.kind !== "sign_in") Ops.stop("not_found", "This sign-in link does not work. Please ask for a new one.");
      // The guard is what makes it single use: of two pages opening it at once, one gets nothing here.
      const used = await tx.update("sessions", link.id, { used_at: ctx.now() }, { kind: "sign_in", used_at: null });
      const client = used ? await tx.get("clients", link.subject_id) : null;
      if (!client || client.provisional) Ops.stop("expired", LINK_OVER);
      // Other links on their way to the same person are not needed any more.
      for (const other of await tx.find("sessions", { subject_id: client.id, kind: "sign_in", used_at: null })) {
        await tx.remove("sessions", other.id);
      }
      const session = await Ops.signIn(ctx, tx, "client", client.id);
      return { session, client: Ops.view.client(client, "client") };
    });
  }

  async function accountOut(ctx, args) {
    const session = ctx.auth.session;
    const ended = args.everywhere === true || !session || !session.id
      ? await ctx.store.tx((tx) => Ops.signOut(ctx, tx, { subjectId: ctx.auth.client.id }))
      : await ctx.store.tx((tx) => Ops.signOut(ctx, tx, { sessionId: session.id }));
    return { ended };
  }

  /* ---------- forms and the visit record ---------- */

  function formsFor(config, booking) {
    const ids = new Set();
    for (const line of booking.lines || []) {
      const service = config.index.services[line.id];
      for (const id of (service && service.forms) || []) ids.add(id);
    }
    return Array.from(ids).map((id) => {
      const form = config.index.forms[id];
      return form ? { id, name: form.name || id } : null;
    }).filter(Boolean);
  }

  function formsLeft(config, booking, answers) {
    const filled = new Set((answers || []).map((row) => row.form_id));
    return formsFor(config, booking).filter((form) => !filled.has(form.id)).map((form) => Object.assign({}, form, { done: false }));
  }

  /* What staff wrote down about a visit, in the order of config.visitFields. `_private` is set when the shop keeps the
     whole record of one visit to itself (admin.visit.save with toClient false). */
  function visitFields(config, booking, all) {
    const data = booking.visit_data || {};
    if (!all && data._private === true) return [];
    return config.visitFields.filter((field) => (all || field.toClient) && given(data[field.id]) && data[field.id] !== "").map((field) => {
      const out = { id: field.id, label: field.label, type: field.type, value: data[field.id] };
      if (all) out.toClient = field.toClient === true && data._private !== true;
      return out;
    });
  }

  /* ---------- receipts ---------- */

  function aboutVisit(ctx, booking) {
    return booking && booking.start_at ? " on " + dateWords(ctx, booking.start_at) : "";
  }

  function purchaseName(ctx, purchase) {
    const names = { gift: "Gift card", pack: "Pack", plan: "Plan", code: "Prepaid code" };
    if (!purchase) return "Purchase";
    const line = ((purchase.quote || {}).lines || [])[0];
    if (purchase.kind === "gift") return "Gift card";
    return (line && line.name) || names[purchase.kind] || "Purchase";
  }

  /* What a payment was for, in words: "Deposit for your visit on January 5, 2027". */
  function whatFor(ctx, payment, booking, order, purchase) {
    if (order) return payment.kind === "tip" ? "Tip for order " + order.number : "Order " + order.number;
    if (payment.purchase_id) return purchaseName(ctx, purchase);
    const day = aboutVisit(ctx, booking);
    // A hold that was taken after a cancellation or a missed visit was taken as the fee.
    const fee = payment.kind === "hold" && booking ? { cancelled: "fee_late_cancel", no_show: "fee_no_show" }[booking.status] : null;
    const visit = "our " + engine().visitWord(ctx.config);
    const words = {
      deposit: "Deposit for y" + visit + day, prepay: "Y" + visit + day + ", paid ahead", hold: "Y" + visit + day + ", taken from the hold",
      balance: "The rest of y" + visit + day, tip: "Tip for y" + visit + day,
      fee_late_cancel: "Late cancellation fee for y" + visit + day, fee_no_show: "Missed visit fee for y" + visit + day
    };
    return words[fee || payment.kind] || "Payment";
  }

  function cardOf(payment) {
    return payment.card_last4 ? { brand: payment.card_brand || null, last4: payment.card_last4 } : null;
  }

  function howPaid(payment) {
    const names = { cash: "Cash", reader: "Card, at the shop", gift: "Gift card", credit: "Prepaid visit" };
    if (names[payment.mode]) return names[payment.mode];
    if (!payment.card_last4) return "Card";
    const brand = payment.card_brand || "card";
    return brand.slice(0, 1).toUpperCase() + brand.slice(1) + " ending in " + payment.card_last4;
  }

  /* Money that moved, both ways, newest first. A hold is not money taken, so it is not a receipt until it is.
     rows: { payments, refunds, bookings, orders, purchases }. */
  function receipts(ctx, rows) {
    const byId = (list) => new Map((list || []).map((row) => [row.id, row]));
    const bookings = byId(rows.bookings);
    const orders = byId(rows.orders);
    const purchases = byId(rows.purchases);
    const refunds = group(rows.refunds || [], "payment_id");
    const out = [];
    for (const payment of rows.payments) {
      if (payment.status !== "succeeded" || payment.captured_cents <= 0) continue;
      const booking = bookings.get(payment.booking_id) || null;
      const order = orders.get(payment.order_id) || null;
      const what = whatFor(ctx, payment, booking, order, purchases.get(payment.purchase_id) || null);
      const about = {
        how: howPaid(payment), card: cardOf(payment), bookingId: payment.booking_id, orderId: payment.order_id, purchaseId: payment.purchase_id
      };
      out.push(Object.assign({
        id: payment.id, type: "payment", what, cents: payment.captured_cents, tipCents: payment.tip_cents,
        at: payment.settled_at || payment.created_at, status: "done"
      }, about));
      for (const refund of refunds.get(payment.id) || []) {
        if (refund.status === "failed") continue;
        out.push(Object.assign({
          id: refund.id, type: "refund", what: "Money back: " + what.slice(0, 1).toLowerCase() + what.slice(1), cents: refund.amount_cents, tipCents: 0,
          at: refund.created_at, status: refund.status === "succeeded" ? "done" : "on_its_way"
        }, about));
      }
    }
    return out.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
  }

  /* The same for the client's own page: what they bought opens from its receipt, a gift card for somebody else too, so
     that it can be printed again. Not in receipts(), which the shop reads as well. */
  async function ownReceipts(ctx, rows) {
    return Promise.all(receipts(ctx, rows).map(async (row) => Object.assign(row, { token: await pageToken(ctx, rows, row.purchaseId) })));
  }

  /* ---------- what is still to be paid ---------- */

  /* A finished visit or an order that was handed over with money still open, and a fee whose card did not work.
     rows: { bookings, orders, payments }. Gives [{ booking or order, cents, words }]. */
  function unpaid(ctx, rows) {
    const byBooking = group(rows.payments, "booking_id");
    const byOrder = group(rows.payments, "order_id");
    const out = [];
    for (const booking of rows.bookings) {
      const payments = byBooking.get(booking.id) || [];
      const isOver = booking.status === "done" || (KEPT.includes(booking.status) && booking.end_at <= ctx.now());
      const cents = isOver ? engine().due(booking, payments).dueCents : openFees(payments);
      if (cents > 0) out.push({ booking, order: null, cents, words: "The visit on " + dateWords(ctx, booking.start_at) + " still has " + money(ctx, cents) + " to pay." });
    }
    for (const order of rows.orders) {
      if (order.status !== "picked_up") continue;
      const cents = engine().due(order, byOrder.get(order.id) || []).dueCents;
      if (cents > 0) out.push({ booking: null, order, cents, words: "Order " + order.number + " still has " + money(ctx, cents) + " to pay." });
    }
    return out;
  }

  function openFees(payments) {
    return payments.filter((row) => FEE_KINDS.includes(row.kind) && ["open", "processing"].includes(row.status) && !row.waived)
      .reduce((sum, row) => sum + row.amount_cents, 0);
  }

  /* ---------- prepaid visits and the plan ---------- */

  /* What is left of each grant that has not ended, counted the way ops-extras.js does it: a use carries the end date
     and the source of the credit it used, so rows that belong together have the same four fields. */
  function lotsOf(ctx, rows) {
    const lots = new Map();
    for (const row of rows) {
      if (given(row.expires_at) && row.expires_at <= ctx.now()) continue;
      const key = [row.service_id, row.purchase_id, row.membership_id, row.expires_at].join("|");
      if (!lots.has(key)) {
        lots.set(key, { service_id: row.service_id, purchase_id: row.purchase_id, membership_id: row.membership_id, expires_at: row.expires_at, left: 0 });
      }
      lots.get(key).left += row.delta;
    }
    return Array.from(lots.values());
  }

  /* Visits that were bought. Those of a plan are on the plan itself.
     [{ serviceId, serviceName, left, expiresAt, expiring }]: expiresAt is the next moment some of it ends, expiring how many end then. */
  function credits(ctx, rows) {
    const out = [];
    for (const [serviceId, lots] of group(lotsOf(ctx, rows).filter((lot) => lot.left > 0 && !lot.membership_id), "service_id")) {
      const left = lots.reduce((sum, lot) => sum + lot.left, 0);
      const ends = lots.filter((lot) => given(lot.expires_at)).map((lot) => lot.expires_at);
      const next = ends.length ? Math.min(...ends) : null;
      const service = inList(ctx, "services", serviceId) || inList(ctx, "items", serviceId);
      out.push({
        serviceId, serviceName: service ? service.name : null, left, expiresAt: next,
        expiring: next === null ? 0 : lots.filter((lot) => lot.expires_at === next).reduce((sum, lot) => sum + lot.left, 0)
      });
    }
    return out.sort((a, b) => (a.expiresAt || Infinity) - (b.expiresAt || Infinity));
  }

  /* Every plan that is not over, the one to act on first. Someone with two cars can have two.
     rows: { memberships, cards, credits, bookings, vouchers, voucher_moves }. */
  function plansOf(ctx, rows) {
    return running(rows.memberships).map((membership) => planView(ctx, rows, membership));
  }

  function planOf(ctx, rows) {
    return plansOf(ctx, rows)[0] || null;
  }

  function planView(ctx, rows, membership) {
    const plan = inList(ctx, "plans", membership.plan_id);
    const next = membership.next_plan_id ? inList(ctx, "plans", membership.next_plan_id) : null;
    const card = (rows.cards || []).find((row) => row.id === membership.card_id) || null;
    // Once it was told to stop it has an end, whatever the last bill did.
    const ends = given(membership.ends_at);
    return {
      id: membership.id, planId: membership.plan_id, name: plan ? plan.name : null, priceCents: plan ? plan.priceCents : null,
      interval: plan ? plan.interval : null, includes: (plan && plan.includes) || [], serviceId: plan ? plan.serviceId || null : null,
      status: ends && membership.status === "active" ? "stopping" : membership.status,
      nextBillAt: ends ? null : membership.period_end, nextBillCents: ends ? null : ((next || plan || {}).priceCents || null),
      endsAt: membership.ends_at, nextPlan: next ? { planId: next.id, name: next.name, priceCents: next.priceCents } : null,
      left: plan ? planLeft(ctx, rows, membership, plan) : { period: null, today: null },
      // Named, as on the receipts of the plan. Without an id it is not one of their cards to choose or to remove.
      card: card ? { id: card.guest === true ? null : card.id, brand: card.brand, last4: card.last4 } : null, vehicleId: membership.vehicle_id
    };
  }

  function running(memberships) {
    const ending = (row) => (given(row.ends_at) ? 1 : 0);
    return memberships.filter((row) => RUNNING.includes(row.status)).sort((a, b) => ending(a) - ending(b) || b.created_at - a.created_at);
  }

  /* Uses left in the time that is paid for (null: no limit) and today. A plan that is used by its code counts on the
     pass, any other one on the credits of each bill. */
  function planLeft(ctx, rows, membership, plan) {
    const own = (rows.credits || []).filter((row) => row.membership_id === membership.id);
    const perDay = plan.perDay || 1;
    const day = (ms) => engine().time.today(ctx.config.tz, ms);
    const today = day(ctx.now());
    let period;
    let used;
    if (plan.asCode) {
      const pass = (rows.vouchers || []).find((row) => row.membership_id === membership.id);
      if (!pass || pass.status !== "active") return { period: 0, today: 0 };
      period = pass.uses_left;
      used = (rows.voucher_moves || []).filter((row) => row.voucher_id === pass.id && COUNTER_USE.includes(row.reason) && day(row.created_at) === today)
        .reduce((sum, row) => sum - row.delta_uses, 0);
    } else {
      period = given(plan.perPeriod) ? Math.max(0, lotsOf(ctx, own).reduce((sum, lot) => sum + lot.left, 0)) : null;
      const visits = (rows.bookings || []).filter((row) => given(row.start_at) && day(row.start_at) === today).map((row) => row.id);
      used = visits.reduce((sum, id) => sum + usedBy(own.filter((row) => row.booking_id === id)), 0);
    }
    const left = Math.max(0, perDay - Math.max(0, used));
    return { period, today: period === null ? left : Math.min(left, period) };
  }

  /* How many visits one booking used and did not give back. Without a limit there is nothing to count down, so those uses are rows of 0. */
  function usedBy(rows) {
    return rows.reduce((sum, row) => sum + (row.delta ? -row.delta : row.reason === "returned" ? -1 : 1), 0);
  }

  /* ---------- everything on the client's page ---------- */

  /* A photo's address comes from the photo storage, one question each, all asked at once. */
  async function photoViews(ctx, photos, audience) {
    return Promise.all(photos.map(async (photo) => {
      const url = ctx.files && photo.path ? await ctx.files.url(photo.path) : null;
      return Ops.view.photo(photo, audience, { url });
    }));
  }

  /* Postgres takes long lists, but not endless ones. */
  async function findIn(store, table, field, ids, more) {
    const out = [];
    for (let at = 0; at < ids.length; at += 500) {
      out.push(...await store.find(table, Object.assign({ [field]: { in: ids.slice(at, at + 500) } }, more)));
    }
    return out;
  }

  /* Every row about one client that both pages need. Each table is read once. */
  async function rowsOf(ctx, store, clientId) {
    const mine = { client_id: clientId };
    const tables = ["bookings", "orders", "purchases", "payments", "cards", "vehicles", "photos", "form_answers", "credits", "memberships", "vouchers"];
    const found = await Promise.all(tables.map((table) => store.find(table, mine, { order: "-created_at" })));
    const rows = {};
    tables.forEach((table, at) => { rows[table] = found[at]; });
    [rows.refunds, rows.voucher_moves] = await Promise.all([
      findIn(store, "refunds", "payment_id", rows.payments.map((row) => row.id)),
      findIn(store, "voucher_moves", "voucher_id", rows.vouchers.filter((row) => ["code", "pass"].includes(row.kind)).map((row) => row.id))
    ]);
    return rows;
  }

  function isComing(ctx, booking) {
    return KEPT.includes(booking.status) && booking.end_at > ctx.now();
  }

  function isPast(ctx, booking) {
    return ["done", "no_show", "cancelled"].includes(booking.status) || (KEPT.includes(booking.status) && booking.end_at <= ctx.now());
  }

  /* Called off by the shop while the customer was still at the payment step. They never had a visit to look back on. */
  function neverOn(booking) {
    return !!(booking.quote && booking.quote.toApply && booking.quote.toApply.neverOn);
  }

  async function accountMe(ctx) {
    const client = await self(ctx, ctx.store);
    const rows = await rowsOf(ctx, ctx.store, client.id);
    const paid = { booking: group(rows.payments, "booking_id"), order: group(rows.payments, "order_id") };
    const coming = rows.bookings.filter((row) => isComing(ctx, row)).sort((a, b) => a.start_at - b.start_at);
    const past = rows.bookings.filter((row) => isPast(ctx, row) && !neverOn(row)).sort((a, b) => b.start_at - a.start_at).slice(0, PAST_SHOWN);
    const photos = await photoViews(ctx, rows.photos.filter((row) => row.to_client), "client");
    const plans = await Promise.all(running(rows.memberships).map((row) => ownPlanView(ctx, rows, row)));
    const shownPast = new Set(past.map((row) => row.id));
    return {
      client: Ops.view.client(client, "client"),
      upcoming: await Promise.all(coming.map((row) => upcomingView(ctx, row, paid.booking.get(row.id) || [], rows.form_answers, rows.cards.find((card) => card.id === row.card_id) || null))),
      past: past.map((row) => pastView(ctx, row, paid.booking.get(row.id) || [], photos)),
      photos: photos.filter((photo) => !shownPast.has(photo.bookingId)),
      receipts: await ownReceipts(ctx, rows),
      // Anyone can type an email, so a card that was saved without signing in may be a stranger's.
      cards: rows.cards.filter((row) => row.guest !== true).map((row) => cardView(ctx, row)),
      credits: await ownCredits(ctx, rows),
      plan: plans[0] || null,
      plans,
      vehicles: rows.vehicles.map((row) => Ops.view.vehicle(row, "client")),
      orders: await Promise.all(rows.orders.filter((row) => !["pending", "expired"].includes(row.status)).slice(0, ORDERS_SHOWN)
        .map((row) => orderView(ctx, row, paid.order.get(row.id) || []))),
      passes: await passesOf(ctx, rows)
    };
  }

  async function upcomingView(ctx, booking, payments, answers, card) {
    const own = answers.filter((row) => row.booking_id === booking.id);
    return Object.assign(Ops.view.booking(booking, "client", { config: ctx.config, payments, now: ctx.now(), card }), {
      token: (await Ops.token(ctx, "manage", booking)).token,
      held: engine().due(booking, payments).heldCents,
      forms: formsLeft(ctx.config, booking, own)
    });
  }

  function pastView(ctx, booking, payments, photos) {
    return Object.assign(Ops.view.booking(booking, "client", { config: ctx.config, payments }), {
      // The date of a visit that was called off can still be to come, so the page needs to say why it stands here.
      cancelledAt: booking.status === "cancelled" ? booking.cancelled_at : null,
      visit: visitFields(ctx.config, booking),
      photos: photos.filter((photo) => photo.bookingId === booking.id)
    });
  }

  /* An order that is still being made comes with its link, so the page can follow it. */
  async function orderView(ctx, order, payments) {
    const token = OPEN_ORDERS.includes(order.status) ? (await Ops.token(ctx, "order", order)).token : null;
    return Object.assign(Ops.view.order(order, "client", { config: ctx.config, payments }), { token });
  }

  function cardView(ctx, card) {
    const today = engine().time.parts(ctx.now(), ctx.config.tz);
    const over = card.exp_year < today.y || (card.exp_year === today.y && card.exp_month < today.m);
    return Object.assign(Ops.view.card(card, "client"), { expired: given(card.exp_year) && over });
  }

  /* The plan or the pack this code came with. Codes that were bought one by one belong to neither. */
  function belongsTo(ctx, rows, voucher) {
    const membership = voucher.membership_id ? (rows.memberships || []).find((row) => row.id === voucher.membership_id) : null;
    const purchase = (rows.purchases || []).find((row) => row.id === voucher.purchase_id) || null;
    const planId = membership ? membership.plan_id : null;
    const packId = purchase && purchase.kind === "pack" ? (purchase.detail || {}).packId || null : null;
    const thing = planId ? inList(ctx, "plans", planId) : packId ? inList(ctx, "packs", packId) : null;
    return { planId, packId, name: thing ? thing.name : planId || packId ? purchaseName(ctx, purchase) : null };
  }

  /* The link to the page of something they bought (purchase.get). For the signed-in buyer only: everything here is
     theirs. Null when that link would not open any more. */
  async function pageToken(ctx, rows, purchaseId) {
    const purchase = purchaseId ? (rows.purchases || []).find((row) => row.id === purchaseId) : null;
    if (!purchase || !["paid", "refunded"].includes(purchase.status)) return null;
    const runs = purchase.kind === "plan" && (rows.memberships || []).some((row) => row.purchase_id === purchase.id && RUNNING.includes(row.status));
    if (!runs && ctx.now() >= purchase.created_at + 365 * DAY) return null;
    return (await Ops.token(ctx, "purchase", purchase)).token;
  }

  const USED = ["used", "used_worth", "redeemed", "redeemed_worth"];           // ops-extras.js, ONLINE and COUNTER
  const GIVEN_BACK = ["returned", "redeem_returned", "raincheck"];

  /* The last times it was used, newest first: [{ at, uses, bookingId }]. A use that was given back is not one. Used by
     booking online, it counts on the day of the visit, so a visit still to come is not here yet.
     moves: [{ at, uses, reason, bookingId }], uses below zero when they came back. */
  function usesOf(ctx, rows, moves) {
    const out = [];
    const isBack = (move) => (GIVEN_BACK.includes(move.reason) ? 1 : 0); // in the same moment the use came first
    for (const move of moves.slice().sort((a, b) => a.at - b.at || isBack(a) - isBack(b))) {
      const bookingId = move.bookingId || null;
      if (USED.includes(move.reason)) out.push({ at: move.at, uses: Math.max(1, move.uses), bookingId });
      let back = GIVEN_BACK.includes(move.reason) ? Math.max(1, -move.uses) : 0;
      for (let i = out.length - 1; i >= 0 && back > 0; i -= 1) {
        if (out[i].bookingId !== bookingId) continue;
        const part = Math.min(back, out[i].uses);
        out[i].uses -= part;
        back -= part;
      }
    }
    const visits = new Map((rows.bookings || []).map((row) => [row.id, row]));
    return out.filter((use) => use.uses > 0).map((use) => {
      const visit = use.bookingId ? visits.get(use.bookingId) : null;
      return visit && given(visit.start_at) ? Object.assign(use, { at: visit.start_at }) : use;
    }).filter((use) => use.at <= ctx.now()).sort((a, b) => b.at - a.at).slice(0, USES_SHOWN);
  }

  function usesOfVoucher(ctx, rows, voucher) {
    return usesOf(ctx, rows, (rows.voucher_moves || []).filter((move) => voucher && move.voucher_id === voucher.id)
      .map((move) => ({ at: move.created_at, uses: -(move.delta_uses || 0), reason: move.reason, bookingId: move.booking_id })));
  }

  function usesOfCredits(ctx, rows, own) {
    return usesOf(ctx, rows, own.map((row) => ({ at: row.created_at, uses: -(row.delta || 0), reason: row.reason, bookingId: row.booking_id })));
  }

  /* A plan on the client's own page: with the link to its page, and when it was used. */
  async function ownPlanView(ctx, rows, row) {
    const plan = inList(ctx, "plans", row.plan_id);
    const pass = plan && plan.asCode ? (rows.vouchers || []).find((voucher) => voucher.membership_id === row.id) : null;
    return Object.assign(planView(ctx, rows, row), {
      token: await pageToken(ctx, rows, row.purchase_id),
      used: plan && plan.asCode ? usesOfVoucher(ctx, rows, pass) : usesOfCredits(ctx, rows, rows.credits.filter((one) => one.membership_id === row.id))
    });
  }

  /* Visits that were bought, with the packs they came from, the one that ends first in front. */
  async function ownCredits(ctx, rows) {
    return Promise.all(credits(ctx, rows.credits).map(async (row) => {
      const lots = lotsOf(ctx, rows.credits).filter((lot) => lot.service_id === row.serviceId && !lot.membership_id && lot.purchase_id && lot.left > 0)
        .sort((a, b) => (a.expires_at || Infinity) - (b.expires_at || Infinity));
      const packs = await Promise.all(lots.map(async (lot) => {
        const about = belongsTo(ctx, rows, lot);
        return { packId: about.packId, name: about.name, left: lot.left, expiresAt: lot.expires_at, token: await pageToken(ctx, rows, lot.purchase_id) };
      }));
      return Object.assign(row, { packs, used: usesOfCredits(ctx, rows, rows.credits.filter((one) => one.service_id === row.serviceId && !one.membership_id)) });
    }));
  }

  /* Prepaid codes and a plan's pass, with the code itself: this is the person who paid for them. A gift card is not
     here, because its code belongs to whoever it was given to. */
  async function passesOf(ctx, rows) {
    const usable = rows.vouchers.filter((row) => ["code", "pass"].includes(row.kind) && ["active", "frozen"].includes(row.status)
      && (row.uses_left === null || row.uses_left > 0) && (!given(row.expires_at) || row.expires_at > ctx.now()));
    return Promise.all(usable.map(async (row) => {
      const code = row.status === "active" ? await Ops.voucherCode(ctx, row) : null;
      return Object.assign(Ops.view.voucher(row, "client", { config: ctx.config, code }), belongsTo(ctx, rows, row), {
        token: await pageToken(ctx, rows, row.purchase_id), used: usesOfVoucher(ctx, rows, row)
      });
    }));
  }

  /* ---------- changing their own details ---------- */

  /* What a client chose of config.preferences. Only those ids, only yes or no. Laid over what was chosen before. */
  function readPrefs(ctx, wanted, known) {
    if (!wanted || typeof wanted !== "object" || Array.isArray(wanted)) Ops.stop("bad_request", null, "prefs");
    const out = {};
    for (const choice of ctx.config.preferences) {
      if (known && known[choice.id] === true) out[choice.id] = true;
    }
    for (const id of Object.keys(wanted)) {
      if (!ctx.config.preferences.some((choice) => choice.id === id)) Ops.stop("bad_request", "That choice is not offered here.", "prefs");
      if (typeof wanted[id] !== "boolean") Ops.stop("bad_request", "Please answer yes or no.", "prefs");
      if (wanted[id]) out[id] = true;
      else delete out[id];
    }
    return Object.keys(out).length ? out : null;
  }

  /* The day somebody agreed is the shop's evidence, so saying yes twice keeps the first one. */
  function readMarketing(ctx, client, wanted, source) {
    if (!given(wanted) || wanted === (client.marketing_ok === true)) return {};
    return { marketing_ok: wanted, marketing_at: ctx.now(), marketing_source: source };
  }

  const ADDRESS = ["line1", "line2", "city", "region", "postal", "note"];

  function cleanAddress(address) {
    if (!address) return null;
    const out = {};
    for (const name of ADDRESS) if (address[name]) out[name] = address[name];
    return out;
  }

  async function accountSave(ctx, args) {
    return ctx.store.tx(async (tx) => {
      const client = await self(ctx, tx);
      const patch = readMarketing(ctx, client, args.marketingOk, "account");
      if (given(args.name)) patch.name = args.name;
      if (args.phone !== undefined) {
        if (args.phone === null && !client.email) Ops.stop("bad_request", "Please leave us a phone number or an email address.", "phone");
        Object.assign(patch, { phone: args.phone, phone_digits: args.phone === null ? null : Ops.phoneDigits(ctx, args.phone) });
      }
      if (args.address !== undefined) patch.address = cleanAddress(args.address);
      if (given(args.prefs)) patch.prefs = readPrefs(ctx, args.prefs, client.prefs);
      const saved = Object.keys(patch).length ? await tx.update("clients", client.id, patch) : client;
      return { client: Ops.view.client(saved, "client") };
    });
  }

  /* ---------- vehicles ---------- */

  const CAR = { year: "year", make: "make", model: "model", color: "color", plate: "plate", size: "size", paintCode: "paint_code" };

  /* A field that was not sent stays as it was; an empty one is cleared. */
  function carPatch(ctx, vehicle) {
    const patch = {};
    for (const name of Object.keys(CAR)) {
      if (vehicle[name] === undefined) continue;
      patch[CAR[name]] = vehicle[name] === "" ? null : vehicle[name];
    }
    const sizes = inList(ctx, "variants", "size");
    if (given(patch.size) && sizes && !sizes.choices.some((choice) => choice.id === patch.size)) {
      Ops.stop("bad_request", "Please pick one of the sizes.", "vehicle.size");
    }
    return patch;
  }

  function needsWords(row) {
    if (!row.make && !row.model && !row.plate) Ops.stop("bad_request", "Please give the make, the model or the plate.", "vehicle");
  }

  /* Someone else's vehicle answers the same as one that does not exist. more: fields only staff may write. */
  async function saveVehicle(ctx, tx, clientId, vehicle, options) {
    const settings = options || {};
    const patch = Object.assign(carPatch(ctx, vehicle), settings.more);
    if (vehicle.id) {
      const known = await tx.get("vehicles", vehicle.id);
      if (!known || known.client_id !== clientId) Ops.stop("not_found", "We could not find that vehicle.");
      needsWords(Object.assign({}, known, patch));
      return Object.keys(patch).length ? tx.update("vehicles", known.id, patch) : known;
    }
    needsWords(patch);
    await tx.lock("vehicles:" + clientId);
    const all = await tx.find("vehicles", { client_id: clientId });
    // The same car sent twice, by a double tap or by someone who forgot it is there, is one car.
    const fields = Object.values(CAR);
    const twin = all.find((row) => fields.every((field) => (row[field] || null) === (given(patch[field]) ? patch[field] : null)));
    if (twin) return settings.more && Object.keys(settings.more).length ? tx.update("vehicles", twin.id, settings.more) : twin;
    if (all.length >= MAX_VEHICLES) Ops.stop("not_allowed", "That is a lot of vehicles. Please remove one first.");
    return tx.insert("vehicles", Object.assign({ client_id: clientId }, patch));
  }

  async function vehicleSave(ctx, args) {
    return ctx.store.tx(async (tx) => {
      const client = await self(ctx, tx);
      return { vehicle: Ops.view.vehicle(await saveVehicle(ctx, tx, client.id, args.vehicle), "client") };
    });
  }

  async function vehicleRemove(ctx, args) {
    return ctx.store.tx(async (tx) => {
      const client = await self(ctx, tx);
      const vehicle = await tx.get("vehicles", args.id);
      if (!vehicle || vehicle.client_id !== client.id) Ops.stop("not_found", "We could not find that vehicle.");
      const onPlan = (await tx.find("memberships", { client_id: client.id, vehicle_id: vehicle.id })).some((row) => RUNNING.includes(row.status));
      if (onPlan) Ops.stop("conflict", "Your plan is for this vehicle. Choose another one for the plan first.");
      // A booking keeps its own copy of what the vehicle was, so visits still say which one it was.
      for (const photo of await tx.find("photos", { client_id: client.id, vehicle_id: vehicle.id })) await tx.update("photos", photo.id, { vehicle_id: null });
      await tx.remove("vehicles", vehicle.id);
      return { removed: true };
    });
  }

  /* ---------- a saved card ---------- */

  /* The sentence that says what still needs this card, or null. API.md section 9, "Which card". */
  async function cardNeededFor(ctx, store, card) {
    const mine = { client_id: card.client_id };
    const bookings = await store.find("bookings", Object.assign({ card_id: card.id }, mine), { order: "start_at" });
    const payments = await store.find("payments", mine);
    const waiting = (row) => row.status === "pending" && given(row.hold_until) && row.hold_until > ctx.now();
    const coming = bookings.find((row) => isComing(ctx, row) || waiting(row));
    if (coming) {
      return "This card is kept for your visit on " + dateWords(ctx, coming.start_at) + ". You can remove it after that, or choose another card for that visit first.";
    }
    const open = unpaid(ctx, { bookings, orders: [], payments })[0];
    if (open) {
      return "This card is kept for your visit on " + dateWords(ctx, open.booking.start_at) + ", which still has " + money(ctx, open.cents) + " to pay. You can remove it after that.";
    }
    const moving = payments.find((row) => row.card_id === card.id && row.status === "processing");
    if (moving) return "A payment of " + dateWords(ctx, moving.created_at) + " with this card is still going through. Please try again later.";
    const plans = await store.find("memberships", mine);
    if (plans.some((row) => row.card_id === card.id && ["active", "past_due"].includes(row.status) && !given(row.ends_at))) {
      return "Your plan is paid with this card. Choose another card for the plan first.";
    }
    return null;
  }

  async function ownCard(ctx, store, id) {
    const card = await store.get("cards", id);
    if (!card || card.client_id !== ctx.auth.client.id || card.guest === true) Ops.stop("not_found", "We could not find that card.");
    const why = await cardNeededFor(ctx, store, card);
    if (why) Ops.stop("conflict", why);
    return card;
  }

  /* The provider first, our row second. If it stops in between, the card is still in the list and removing it again
     finishes the job. The other way round the provider would keep a card nobody can see any more. */
  async function cardForget(ctx, args) {
    const client = await self(ctx, ctx.store);
    const card = await ownCard(ctx, ctx.store, args.id);
    if (!client.sample) await atProvider(ctx, "account.card.forget", () => Ops.pay.forget(ctx, card.pm));
    await ctx.store.tx(async (tx) => {
      await tx.remove("cards", card.id);
      const left = (await tx.find("cards", { client_id: client.id }, { order: "-created_at" })).filter((row) => row.guest !== true);
      if (left.length && !left.some((row) => row.is_default)) await tx.update("cards", left[0].id, { is_default: true });
      await Ops.audit(ctx, tx, "account.card.forget", client.id, { card_id: card.id });
    });
    return { removed: true };
  }

  const NO_ANSWER = "We could not reach the payment service. Please try again in a minute.";

  /* A question to the payment provider, through ops-pay.js. refused: what to say when it answers no. */
  async function atProvider(ctx, where, ask, refused) {
    try {
      return await ask();
    } catch (err) {
      if (!err || err.code !== "gateway") throw err;
      ctx.log({ level: "warn", op: where, code: err.code, message: "gateway status " + (err.status || 0) });
      const saidNo = err.status >= 400 && err.status < 500 && err.status !== 409 && err.status !== 429;
      return Ops.stop("not_ready", (saidNo && refused) || NO_ANSWER);
    }
  }

  /* ---------- a plan ---------- */

  /* id is only needed by someone with more than one plan. Without it, the newest one that is not ending. */
  async function ownPlan(ctx, store, id) {
    const all = await store.find("memberships", { client_id: ctx.auth.client.id });
    const membership = running(id ? all.filter((row) => row.id === id) : all)[0];
    if (!membership) Ops.stop("not_found", "There is no plan running on your account.");
    return membership;
  }

  async function planAnswer(ctx, membershipId, message, more) {
    const membership = await ctx.store.get("memberships", membershipId);
    const rows = await rowsOf(ctx, ctx.store, membership.client_id);
    return Object.assign({ plan: await ownPlanView(ctx, rows, membership), message }, more);
  }

  function endWords(ctx, membership) {
    const unpaidBill = membership.status === "past_due" ? " The last bill is still unpaid, so we may try your card again before then." : " Nothing more is charged.";
    return "Your plan ends on " + dateWords(ctx, membership.ends_at) + "." + unpaidBill;
  }

  /* The provider first: a plan that says it is ending must never be billed again. */
  async function planStop(ctx, args) {
    const membership = await ownPlan(ctx, ctx.store, args.id);
    if (given(membership.ends_at)) return planAnswer(ctx, membership.id, endWords(ctx, membership));
    if (!membership.sample) {
      await atProvider(ctx, "account.plan.stop", () => Ops.pay.unsubscribe(ctx, membership.subscription_id, { atPeriodEnd: true }));
    }
    const stopped = await ctx.store.tx(async (tx) => {
      const row = await tx.get("memberships", membership.id);
      const patch = { ends_at: row.period_end || ctx.now(), next_plan_id: null };
      if (row.status === "active") patch.status = "stopping";
      const saved = await tx.update("memberships", row.id, patch, { status: ["active", "past_due"] });
      if (saved) await Ops.audit(ctx, tx, "account.plan.stop", row.client_id, { membership_id: row.id });
      return saved || row;
    });
    return planAnswer(ctx, stopped.id, endWords(ctx, stopped));
  }

  function mayChange(ctx, membership) {
    if (given(membership.ends_at)) {
      Ops.stop("not_allowed", "Your plan ends on " + dateWords(ctx, membership.ends_at) + ". You can start another one after that.");
    }
    if (membership.status !== "active") {
      Ops.stop("not_ready", "The last bill for your plan did not go through. Please change the card for the plan first.");
    }
  }

  /* Another plan from the next bill on, another vehicle at once. */
  async function planChange(ctx, args) {
    if (!args.planId && !args.vehicleId) Ops.stop("bad_request", "Please choose a plan or a vehicle.", "planId");
    const membership = await ownPlan(ctx, ctx.store, args.id);
    mayChange(ctx, membership);
    if (args.vehicleId) {
      const vehicle = await ctx.store.get("vehicles", args.vehicleId);
      if (!vehicle || vehicle.client_id !== membership.client_id) Ops.stop("not_found", "We could not find that vehicle.", "vehicleId");
    }
    const plan = args.planId ? wantedPlan(ctx, membership, args.planId) : null;
    // Asking for the plan they have now takes back an earlier change.
    const nextId = plan && plan.id !== membership.plan_id ? plan.id : null;
    if (plan && nextId !== membership.next_plan_id && !membership.sample) {
      await atProvider(ctx, "account.plan.change", () => Ops.pay.changeSubscription(ctx, membership.subscription_id, { plan }),
        "This plan can not be changed to that one. Please stop it and start the other one when it ends.");
    }
    await ctx.store.tx(async (tx) => {
      const patch = {};
      if (plan) patch.next_plan_id = nextId;
      if (args.vehicleId) patch.vehicle_id = args.vehicleId;
      const saved = await tx.update("memberships", membership.id, patch, { status: "active" });
      if (!saved) Ops.stop("conflict");
      await Ops.audit(ctx, tx, "account.plan.change", membership.client_id, { membership_id: membership.id, plan_id: plan ? plan.id : null, vehicle_id: args.vehicleId || null });
    });
    return planAnswer(ctx, membership.id, changeWords(ctx, membership, plan, nextId, args.vehicleId));
  }

  function wantedPlan(ctx, membership, planId) {
    const plan = inList(ctx, "plans", planId);
    if (!plan || plan.hidden) Ops.stop("not_found", "That plan is not offered any more.", "planId");
    const now = inList(ctx, "plans", membership.plan_id);
    if (now && now.interval !== plan.interval) {
      Ops.stop("not_allowed", "That plan is billed at another rhythm. Please stop this one first, and start the other one when it ends.", "planId");
    }
    return plan;
  }

  function changeWords(ctx, membership, plan, nextId, vehicleId) {
    const words = [];
    if (plan && nextId) words.push("From " + dateWords(ctx, membership.period_end) + " your plan is " + plan.name + ", " + money(ctx, plan.priceCents) + " each " + plan.interval + ".");
    if (plan && !nextId) words.push("Your plan stays " + plan.name + ", " + money(ctx, plan.priceCents) + " each " + plan.interval + ".");
    if (vehicleId) words.push("The plan is now for the vehicle you chose.");
    return words.join(" ");
  }

  /* A setup step: a card for the plan from now on. ops-pay.js moves the plan to it when the step is done. */
  async function planCard(ctx, args) {
    const client = await self(ctx, ctx.store);
    const membership = await ownPlan(ctx, ctx.store, args.id);
    if (!membership.purchase_id) Ops.stop("not_allowed", "The card for this plan can not be changed here. Please contact us.");
    if (given(membership.ends_at) && membership.status !== "past_due") mayChange(ctx, membership);
    const payment = await ctx.store.tx(async (tx) => {
      await tx.lock("plan-card:" + membership.id);
      // Pressing the button twice opens the same step again.
      const open = await tx.find("payments", { purchase_id: membership.purchase_id, kind: "card_setup", status: "open", created_at: { gt: ctx.now() - HOUR } }, { order: "-created_at", limit: 1 });
      return open[0] || Ops.pay.start(ctx, tx, { kind: "card_setup", mode: "setup", client, purchase_id: membership.purchase_id });
    });
    return { payment: await cardStep(ctx, membership, payment) };
  }

  /* That step with its terms: nothing is sold here, so what the purchase said ("$69 is charged now.") would be false.
     With another card the provider tries an unpaid bill again at once, and then the page says that. */
  async function cardStep(ctx, membership, payment) {
    const plan = inList(ctx, "plans", membership.plan_id);
    if (!plan) return Ops.pay.open(ctx, payment, { policy: { sentences: { now: "Nothing is charged now.", later: "", cancel: "" } } });
    const next = (membership.next_plan_id && inList(ctx, "plans", membership.next_plan_id)) || plan;
    const unpaid = membership.status === "past_due";
    const sentences = engine().planCardTerms({
      priceCents: plan.priceCents, nextCents: next.priceCents, interval: next.interval, nextAt: given(membership.ends_at) || unpaid ? null : membership.period_end, unpaid
    }, ctx.config);
    if (given(membership.ends_at)) sentences.later = sentences.cancel = "";
    const step = await Ops.pay.open(ctx, payment, { policy: { sentences } });
    return unpaid ? Object.assign({}, step, { summary: [{ label: "Unpaid bill, charged now", cents: plan.priceCents }] }) : step;
  }

  /* ---------- the same again ---------- */

  function sameLine(kind, line, priced) {
    const ids = (line.options || (priced && priced.options) || []).map((option) => (typeof option === "string" ? option : option.id));
    let variants = line.variants || (priced && priced.variants) || {};
    if (Array.isArray(variants)) variants = Object.fromEntries(variants.map((variant) => [variant.id, variant.choice]));
    const out = { id: line.id, qty: line.qty || 1, options: ids, variants };
    if (line.note) out.note = line.note;
    return out;
  }

  /* One old line against what the shop offers now. Gives { line or null, dropped: [{ id, name }] }. */
  function lineNow(ctx, row, kind, old, priced) {
    const line = sameLine(kind, old, priced);
    const thing = inList(ctx, kind === "order" ? "items" : "services", line.id);
    const whole = { line: null, dropped: [{ id: line.id, name: (thing && thing.name) || (priced && priced.name) || "One thing" }] };
    if (!thing || thing.hidden || (kind === "order" && thing.sell === false)) return whole;
    const allowed = new Set(thing.options);
    for (const choice of thing.groups) for (const id of choice.options) allowed.add(id);
    const dropped = [];
    line.options = line.options.filter((id) => {
      const option = inList(ctx, "options", id);
      if (option && !option.hidden && allowed.has(id)) return true;
      const before = ((priced && priced.options) || []).find((entry) => entry.id === id);
      dropped.push({ id, name: (option && option.name) || (before && before.name) || "An extra" });
      return false;
    });
    line.variants = Object.fromEntries(Object.entries(line.variants).filter((entry) => thing.variants.includes(entry[0])));
    // The engine has the last word: a size that is gone, a quantity that is not sold any more, a price that is not set.
    const request = { kind: kind === "order" ? "order" : "booking", lines: [line], partySize: row.party_size || undefined };
    const quote = engine().quote(ctx.config, request, { nowMs: ctx.now() });
    if (!quote.ok && ["bad_request", "not_ready", "not_found"].includes(quote.error.code)) return whole;
    return { line, dropped };
  }

  /* The same person, when they still do all of it. */
  function samePerson(ctx, row, lines) {
    const resource = inList(ctx, "resources", row.resource_id);
    if (!resource || resource.hidden || !lines.length) return null;
    const work = engine().need(ctx.config, { kind: "booking", lines, partySize: row.party_size || undefined, zone: row.zone || undefined });
    return work && Array.isArray(work.resourceIds) && work.resourceIds.includes(resource.id) ? resource : null;
  }

  async function accountAgain(ctx, args) {
    const kind = args.orderId ? "order" : "booking";
    if (!args.orderId === !args.bookingId) Ops.stop("bad_request", "Please choose one visit or one order.");
    const row = await ctx.store.get(kind === "order" ? "orders" : "bookings", args.orderId || args.bookingId);
    if (!row || row.client_id !== ctx.auth.client.id) Ops.stop("not_found", "We could not find that " + (kind === "order" ? "order." : "visit."));
    const priced = (row.quote && row.quote.lines) || [];
    const checked = (row.lines || []).map((line, at) => lineNow(ctx, row, kind, line, priced[at] && priced[at].id === line.id ? priced[at] : null));
    const lines = checked.map((entry) => entry.line).filter(Boolean);
    const dropped = [].concat(...checked.map((entry) => entry.dropped));
    const out = { kind, lines, dropped, lastCents: (row.quote && row.quote.totalCents) || 0, message: againWords(lines, dropped) };
    if (kind === "order") return out;
    out.answers = Ops.book.answersAgain(ctx, lines, row.answers);
    const person = samePerson(ctx, row, lines);
    const vehicle = row.vehicle_id ? await ctx.store.get("vehicles", row.vehicle_id) : null;
    return Object.assign(out, {
      resourceId: person ? person.id : null, resourceName: person ? person.name : null, partySize: row.party_size,
      vehicleId: vehicle && vehicle.client_id === row.client_id ? vehicle.id : null,
      address: Ops.view.booking(row, "client").address
    });
  }

  function againWords(lines, dropped) {
    if (!lines.length) return "None of that is offered any more. Please choose something else.";
    if (!dropped.length) return null;
    const names = Array.from(new Set(dropped.map((entry) => entry.name)));
    const one = names.length === 1;
    const list = one ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    return list + (one ? " is" : " are") + " not offered any more, so we left " + (one ? "it" : "them") + " out.";
  }

  /* ---------- registered ---------- */

  Ops.people = {
    rowId, saveVehicle, readPrefs, readMarketing, cleanAddress, formsFor, formsLeft, visitFields, receipts, lotsOf, credits, planOf,
    plansOf, unpaid, group, findIn, rowsOf, photoViews, isComing, isPast, purchaseName, atProvider, dateWords, timeWords
  };

  Ops.register({
    "account.link": { who: "public", limit: "link", writes: true, args: { email: "email" }, run: accountLink },
    "account.sample": { who: "public", limit: "link", writes: true, args: {}, demo: true, run: accountSample },
    "account.open": { who: "public", limit: "token", writes: true, args: { token: "token" }, run: accountOpen },
    "account.me": { who: "client", args: {}, run: accountMe },
    "account.save": {
      who: "client", writes: true, run: accountSave,
      args: { name: "name?", phone: "phone?", address: "address?", prefs: "json:4000?", marketingOk: "bool?" }
    },
    "account.vehicle.save": { who: "client", writes: true, args: { vehicle: "vehicle" }, run: vehicleSave },
    "account.vehicle.remove": { who: "client", writes: true, args: { id: "id" }, run: vehicleRemove },
    "account.card.forget": { who: "client", writes: true, args: { id: "id" }, run: cardForget },
    "account.plan.stop": { who: "client", writes: true, args: { id: "id?" }, run: planStop },
    "account.plan.change": { who: "client", writes: true, args: { planId: "id?", vehicleId: "id?", id: "id?" }, run: planChange },
    "account.plan.card": { who: "client", writes: true, args: { id: "id?" }, run: planCard },
    "account.again": { who: "client", args: { bookingId: "id?", orderId: "id?" }, run: accountAgain },
    "account.out": { who: "client", writes: true, args: { everywhere: "bool?" }, run: accountOut }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
