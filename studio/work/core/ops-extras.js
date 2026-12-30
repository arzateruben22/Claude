/* Everything that holds value (API.md sections 5, 6 and 9): gift cards, service vouchers, packs, monthly
   plans, prepaid codes, passes and discount codes.

   Where the value is kept

     vouchers        a code someone can use: balance_cents (money), uses_left (visits or washes), or both.
                     A pass with no limit has uses_left null.
     voucher_moves   every change of a voucher, in the same transaction as the change. The balance is always the
                     sum of its moves, and the uses are the sum of theirs.
     credits         visits a client has left. There is no balance anywhere: what is left is the sum of the rows
                     that have not expired. A use carries the end date of the credit it used, so that both stop
                     counting on the same day.
     memberships     who is on which plan. The end of what is paid for is on the plan's "period" rows in credits.
     code_uses       who used a discount code that works once.

   Reasons in voucher_moves

     issued                                      the starting value
     used, returned, used_worth, used_kept       paid toward a booking, an order or a purchase made online
     redeemed, redeem_returned, redeemed_worth   taken at the counter, and refunded there
     refunded, refund_undone                     taken off before the money for it went back
     cancelled, reopened                         a buyer cancelled an unused code, and that refund was refused
     period, period_end                          a pass that has a number of uses for each period
     raincheck                                   one more, for a use of the last 48 hours that went wrong
     voided:<why>, goodwill, correction, replaced, other     by the owner

   A voucher for one visit has no balance, but what it paid must be known when a booking is cancelled late and only
   a part goes back. So its use writes two rows: used_worth turns one use into the money it is worth that day, and
   used spends that money. A part that comes back stays on the voucher as money.

   What the other files call (section 9)

     await CoreOps.value.facts(ctx, store, request, client, contact) -> facts
           client: a client row or null. contact: the person as typed ({ name, email, phone }); without it the one in the
           request. Whose credits these are comes from ctx.auth, never from what was typed. A member of the staff may
           use the credits of the client they name.
     await CoreOps.value.take(ctx, tx, { quote, request, client, booking_id | order_id | purchase_id })
           Insert the booking, order or purchase first. Called again for the same subject it brings the use in line
           with the new quote. With no giftCode in the request it goes back to the card this subject used before.
     await CoreOps.value.giveBack(ctx, tx, { booking_id | order_id | purchase_id, giftCents, credit, payment_id })
           giftCents: only this much goes back. Once the booking is over, the rest stays with the shop for good. While
           it is still on (it was changed to something cheaper), the rest can go back later. credit: false keeps the
           credits. payment_id: money taken at the counter by spend(), as much as giftCents says.
     await CoreOps.value.spend(ctx, tx, { code | voucher_id, maxCents, booking_id | order_id, uses }) -> { voucher_id, cents, uses }
     await CoreOps.value.takeBack(ctx, tx, { purchase_id, cents }) -> cents that may go back
     await CoreOps.value.putBack(ctx, tx, { purchase_id, cents })     the refund after takeBack was refused
     await CoreOps.value.freeze(ctx, tx, purchaseId)
     await CoreOps.value.credits(ctx, store, clientId) -> [{ serviceId, name, left, expiresAt }]        for the account and the console
     await CoreOps.value.plans(ctx, store, clientId) -> [{ id, planId, name, status, works, left, ... }]
     await CoreOps.value.voucherState(ctx, store, voucher) -> { what, left, works, why, usedToday }

   Locks are always taken in this order: money, value (one booking, order or purchase), voucher, credits, code. */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  if (!Ops) throw new Error("ops-extras.js: load ops.js first");

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const HOLD = 30 * MINUTE;          // how long a purchase waits for its payment
  const PASS_GRACE = 5 * DAY;        // a pass whose bill failed works this long
  const RAINCHECK = 2 * DAY;         // how long after a use there may be one more for it
  const DOUBLE_SCAN = 10 * SECOND;   // the same code again this soon is the same person's second tap
  const SIGN_POINTS = 800;           // of a signature drawn with a finger
  const LINK_LIFE = 7 * DAY;         // a pay link from the shop, as in ops-pay.js
  const SIGN_IN_LIFE = 15 * MINUTE;
  const LIST_MOST = 100;             // vouchers in one answer to the console
  const PLANS_MOST = 300;
  const REASONS = "enum:goodwill|correction|replaced|other";

  // What a voucher paid toward something, and how it is written down. Online and counter are kept apart, because a
  // booking can have both and they come back by different ways.
  const ONLINE = { out: "used", worth: "used_worth", back: "returned", kept: "used_kept" };
  const COUNTER = { out: "redeemed", worth: "redeemed_worth", back: "redeem_returned", kept: null };
  const USES = [ONLINE.out, ONLINE.worth, COUNTER.out, COUNTER.worth];
  const FREE_USE = "raincheck";

  /* ---------- small helpers ---------- */

  function engine() {
    return root.CoreEngine;
  }

  function sum(rows, pick) {
    return rows.reduce((total, row) => total + (pick(row) || 0), 0);
  }

  function money(ctx, cents) {
    return engine().money(cents, ctx.config);
  }

  function dayWords(ctx, ms) {
    return engine().time.label(ms, ctx.config.tz, ctx.config.locale, "date");
  }

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many);
  }

  function byStaff(ctx) {
    return ctx.auth && ctx.auth.kind === "staff" && ctx.auth.staff ? ctx.auth.staff.id : null;
  }

  /* The client who is signed in, or null. */
  function signedIn(ctx) {
    return ctx.auth && ctx.auth.kind === "client" ? ctx.auth.client || null : null;
  }

  function known(ctx, list, id) {
    const all = (ctx.config.index || {})[list] || {};
    return id && Object.prototype.hasOwnProperty.call(all, id) ? all[id] : null;
  }

  /* The name of a service or an item that value is for. */
  function thingName(ctx, id) {
    const thing = known(ctx, "services", id) || known(ctx, "items", id);
    return thing ? thing.name : null;
  }

  /* The service a voucher is for, for a page that wants to start the booking with it. null when it can not be booked. */
  function bookableId(ctx, id) {
    const service = known(ctx, "services", id);
    return service && !service.hidden ? service.id : null;
  }

  const SUBJECTS = { booking_id: "bookings", order_id: "orders", purchase_id: "purchases" };

  /* { key: "booking_id", id, table } of what a call is about. */
  function subjectOf(ids) {
    const key = Object.keys(SUBJECTS).find((name) => ids && ids[name]);
    if (!key) throw new Error("ops-extras.js: needs booking_id, order_id or purchase_id");
    return { key, id: ids[key], table: SUBJECTS[key], ids: { [key]: ids[key] } };
  }

  /* What this booking, order or purchase has used is worked out from the ledger, so two requests about the same one wait
     for each other. Otherwise both would see it as not given back yet. */
  function lockSubject(tx, subject) {
    return tx.lock("value:" + subject.id);
  }

  /* The same day in the shop's zone, so many days on, at one minute to midnight: "use it by June 3" includes June 3. */
  function endOfDay(ctx, ms, days) {
    const time = engine().time;
    return time.toMs(time.addDays(time.today(ctx.config.tz, ms), days), 23 * 60 + 59, ctx.config.tz);
  }

  function shopDay(ctx, ms) {
    return engine().time.today(ctx.config.tz, ms);
  }

  function isOver(row, now) {
    return row.expires_at !== null && row.expires_at <= now;
  }

  /* ---------- vouchers ---------- */

  async function findVoucher(ctx, store, typed) {
    const code = typed ? await Ops.voucherCode(ctx, String(typed)) : null;
    if (!code) return null;
    return (await store.find("vouchers", { code_hash: code.hash }, { limit: 1 }))[0] || null;
  }

  /* Everything that changes a voucher takes this first, and reads the row again after it. */
  async function lockVoucher(tx, id) {
    await tx.lock("voucher:" + id);
    return tx.get("vouchers", id);
  }

  function hasLeft(voucher) {
    if (voucher.kind === "pass" && voucher.uses_left === null) return true;
    return voucher.balance_cents > 0 || voucher.uses_left > 0;
  }

  /* One change of a voucher with its row in the ledger. Call it with the lock taken and a fresh row.
     change: { cents, uses, reason, and whose booking_id, order_id or purchase_id }. */
  async function move(ctx, tx, voucher, change) {
    const cents = change.cents || 0;
    const uses = change.uses || 0;
    let row = voucher;
    if (cents) row = await tx.bump("vouchers", voucher.id, "balance_cents", cents, { min: 0 });
    if (row && uses && voucher.uses_left !== null) row = await tx.bump("vouchers", voucher.id, "uses_left", uses, { min: 0 });
    if (!row) Ops.stop("gift_empty", "There is not enough left on that.");
    await tx.insert("voucher_moves", {
      id: change.id || ctx.id("vm"), voucher_id: voucher.id, delta_cents: cents, delta_uses: uses, reason: change.reason, by_staff: byStaff(ctx),
      booking_id: change.booking_id || null, order_id: change.order_id || null, purchase_id: change.purchase_id || null
    });
    const status = hasLeft(row) ? "active" : "used";
    // Void and frozen stay what they are, whatever comes back onto the card.
    if (["active", "used"].includes(row.status) && row.status !== status) row = await tx.update("vouchers", row.id, { status });
    return row;
  }

  /* Makes a voucher: the id first, because the code is worked out from it. The code itself is never stored. */
  async function issue(ctx, tx, purchase, fields) {
    const id = ctx.id("vc");
    const code = await Ops.voucherCode(ctx, { id, link_v: 1 });
    const cents = fields.balance_cents || 0;
    const uses = fields.uses_left === undefined ? null : fields.uses_left;
    const voucher = await tx.insert("vouchers", Object.assign({
      id, link_v: 1, code_hash: code.hash, code_hint: code.hint, initial_cents: cents, status: "active", purchase_id: purchase.id, sample: purchase.sample === true
    }, fields));
    await tx.insert("voucher_moves", {
      voucher_id: id, delta_cents: cents, delta_uses: uses || 0, reason: "issued", purchase_id: purchase.id, by_staff: byStaff(ctx)
    });
    return voucher;
  }

  /* What it is, in a few words. */
  function whatIs(ctx, voucher) {
    const name = (voucher.item && voucher.item.name) || thingName(ctx, voucher.service_id);
    if (voucher.kind === "gift") return "Gift card";
    if (voucher.kind === "service") return "Gift card" + (name ? " for " + name : "");
    return name || (voucher.kind === "pass" ? "Pass" : "Prepaid code");
  }

  /* A use of a code, in the words of the shop: a wash where there is a line of cars. */
  function usesWords(ctx, count) {
    const isWash = ctx.config.trade === "carcare" && !!ctx.config.queue && (ctx.config.queue.lanes || []).length > 0;
    return isWash ? plural(count, "wash", "washes") : plural(count, "use", "uses");
  }

  /* What is left, as one sentence that can be read out at the counter. */
  function leftWords(ctx, voucher, plan) {
    const parts = [];
    if (voucher.kind === "pass" && voucher.uses_left === null) {
      return "This pass is good for " + plural(voucher.per_day || 1, "visit", "visits") + " a day" + (plan && plan.periodEnd ? ", paid until " + dayWords(ctx, plan.periodEnd) : "") + ".";
    }
    if (voucher.uses_left > 0) parts.push(usesWords(ctx, voucher.uses_left));
    if (voucher.balance_cents > 0) parts.push(money(ctx, voucher.balance_cents));
    if (!parts.length) return "Nothing is left on it.";
    const one = parts.length === 1 && (voucher.uses_left === 1 || !voucher.uses_left);
    return parts.join(" and ") + (one ? " is" : " are") + " left on it.";
  }

  /* Why this voucher can not be used now, or null. */
  function whyNot(ctx, voucher) {
    if (voucher.status === "void") return "This code was canceled and no longer works.";
    if (voucher.status === "frozen") return "This code is on hold. Please ask the shop about it.";
    if (isOver(voucher, ctx.now())) return "This code ended on " + dayWords(ctx, voucher.expires_at) + ".";
    if (!hasLeft(voucher)) return "Nothing is left on this code.";
    return null;
  }

  /* Whoever pays with a code gets the reason as an answer. */
  function checkUsable(ctx, voucher, field) {
    const why = whyNot(ctx, voucher);
    if (!why) return;
    const empty = voucher.status === "used" || (voucher.status === "active" && !isOver(voucher, ctx.now()));
    Ops.stop(empty ? "gift_empty" : "gift_invalid", why, field);
  }

  /* ---- what a voucher paid toward one booking, order or purchase ---- */

  /* Worked out from the moves alone: { voucherId, cents, uses, worth } for each voucher.
     cents is what is still with the shop, uses how many visits were turned into it and worth their value. */
  async function paidBy(tx, subject, way) {
    const moves = await tx.find("voucher_moves", { [subject.key]: subject.id });
    const byVoucher = new Map();
    for (const row of moves) {
      if (![way.out, way.worth, way.back, way.kept].includes(row.reason)) continue;
      const one = byVoucher.get(row.voucher_id) || { voucherId: row.voucher_id, cents: 0, uses: 0, worth: 0, kept: false };
      if (row.reason === way.kept) one.kept = true;
      else if (row.reason === way.worth) {
        one.uses -= row.delta_uses;
        one.worth += row.delta_cents;
      } else one.cents -= row.delta_cents;
      byVoucher.set(row.voucher_id, one);
    }
    return Array.from(byVoucher.values());
  }

  /* Money off a voucher, or visits that are worth that much. */
  async function pay(ctx, tx, voucher, subject, way, cents, uses, id) {
    let row = voucher;
    if (uses) row = await move(ctx, tx, row, Object.assign({ uses: -uses, cents, reason: way.worth }, subject.ids));
    row = await move(ctx, tx, row, Object.assign({ id, cents: -cents, reason: way.out }, subject.ids));
    return tx.update("vouchers", row.id, { last_used_at: ctx.now() });
  }

  /* The other way round. When all of what a visit was worth comes back, the visit itself comes back. */
  async function unpay(ctx, tx, paid, subject, way, cents) {
    if (cents <= 0) return 0;
    let row = await lockVoucher(tx, paid.voucherId);
    if (!row) return 0;
    row = await move(ctx, tx, row, Object.assign({ cents, reason: way.back }, subject.ids));
    if (paid.uses > 0 && cents >= paid.worth) await move(ctx, tx, row, Object.assign({ uses: paid.uses, cents: -paid.worth, reason: way.worth }, subject.ids));
    return cents;
  }

  /* ---------- credits ---------- */

  function lockCredits(tx, clientId) {
    return tx.lock("credits:" + clientId);
  }

  /* The credits of a client by where they came from, the soonest to end first. Rows of one lot end together. */
  function lotsOf(rows, now) {
    const lots = new Map();
    for (const row of rows) {
      if (isOver(row, now)) continue;
      const key = [row.service_id, row.purchase_id, row.membership_id, row.expires_at].join("|");
      const lot = lots.get(key) || {
        service_id: row.service_id, purchase_id: row.purchase_id, membership_id: row.membership_id, expires_at: row.expires_at, left: 0
      };
      lot.left += row.delta;
      lots.set(key, lot);
    }
    const end = (lot) => (lot.expires_at === null ? Infinity : lot.expires_at);
    return Array.from(lots.values()).sort((a, b) => (end(a) === end(b) ? 0 : end(a) - end(b)));
  }

  async function clientLots(ctx, store, clientId, serviceId) {
    const where = { client_id: clientId };
    if (serviceId) where.service_id = serviceId;
    return lotsOf(await store.find("credits", where), ctx.now());
  }

  /* Uses of credits by one booking that have not been given back, for each lot. A plan without a limit has nothing
     to count down, so its uses are rows with delta 0 and are counted by their number. */
  function usesOf(rows) {
    const lots = new Map();
    for (const row of rows) {
      const key = [row.service_id, row.purchase_id, row.membership_id, row.expires_at].join("|");
      const lot = lots.get(key) || {
        client_id: row.client_id, service_id: row.service_id, purchase_id: row.purchase_id, membership_id: row.membership_id, expires_at: row.expires_at, counted: 0, free: 0
      };
      if (row.delta) lot.counted -= row.delta;
      else lot.free += row.reason === "returned" ? -1 : 1;
      lots.set(key, lot);
    }
    return Array.from(lots.values()).filter((lot) => lot.counted > 0 || lot.free > 0);
  }

  /* A row in the credits ledger for a booking. The first use has the booking id as its ref, so that two requests can
     not both write it; what follows (a credit given back, a second lot) is numbered. */
  async function addCreditRow(tx, lot, delta, reason, bookingId, number) {
    return tx.insert("credits", {
      client_id: lot.client_id, service_id: lot.service_id, purchase_id: lot.purchase_id, membership_id: lot.membership_id, expires_at: lot.expires_at,
      delta, reason, booking_id: bookingId, ref: number ? bookingId + ":" + number : bookingId
    });
  }

  async function takeCredits(ctx, tx, clientId, want, bookingId, start) {
    if (!clientId || !bookingId) Ops.stop("no_credit");
    await lockCredits(tx, clientId);
    let rows = await tx.find("credits", { booking_id: bookingId });
    const have = usesOf(rows);
    const same = have.every((lot) => lot.service_id === want.serviceId) && sum(have, (lot) => lot.counted + lot.free) === want.count;
    if (have.length && same) return;
    if (have.length) {
      await returnCredits(ctx, tx, bookingId);
      rows = await tx.find("credits", { booking_id: bookingId });
    }
    let number = rows.length;
    const plan = want.source === "credits" ? null : await bestPlan(ctx, tx, clientId, [want.serviceId], start, bookingId);
    const isFull = want.source === "plan" && (!plan || (plan.left === null ? plan.dayLeft : plan.left) < want.count);
    if (isFull) Ops.stop("no_credit", "There is no visit left on your plan for that day.");
    if (plan && plan.left === null) {
      const lot = { client_id: clientId, service_id: want.serviceId, purchase_id: plan.purchaseId, membership_id: plan.id, expires_at: plan.paidUntil };
      for (let i = 0; i < want.count; i += 1) await addCreditRow(tx, lot, 0, "used", bookingId, number + i);
      return;
    }
    const lots = (await clientLots(ctx, tx, clientId, want.serviceId)).filter((lot) => (want.source === "plan" ? lot.membership_id === plan.id : lot.membership_id === null));
    if (sum(lots, (lot) => lot.left) < want.count) Ops.stop("no_credit");
    let left = want.count;
    for (const lot of lots) {
      const part = Math.min(left, lot.left);
      if (part <= 0) continue;
      await addCreditRow(tx, Object.assign({ client_id: clientId }, lot), -part, "used", bookingId, number);
      number += 1;
      left -= part;
    }
    if (left > 0) Ops.stop("no_credit");
  }

  /* Everything this booking used goes back to where it came from, with the end date it had. */
  async function returnCredits(ctx, tx, bookingId) {
    const first = (await tx.find("credits", { booking_id: bookingId }, { limit: 1 }))[0];
    if (!first) return 0;
    await lockCredits(tx, first.client_id);
    const rows = await tx.find("credits", { booking_id: bookingId });
    let number = rows.length;
    let count = 0;
    for (const lot of usesOf(rows)) {
      if (lot.counted > 0) {
        await addCreditRow(tx, lot, lot.counted, "returned", bookingId, number);
        number += 1;
      }
      for (let i = 0; i < lot.free; i += 1) {
        await addCreditRow(tx, lot, 0, "returned", bookingId, number);
        number += 1;
      }
      count += lot.counted + Math.max(0, lot.free);
      // The customer disputed the payment for these: what comes back is taken out again.
      if (lot.purchase_id && (await tx.find("credits", { purchase_id: lot.purchase_id, reason: "frozen" }, { limit: 1 })).length) await takeOutCredits(ctx, tx, lot.purchase_id, null, "frozen");
    }
    return count;
  }

  /* Credits of one purchase taken out: up to `most`, or all there are. The lock is the caller's. Gives how many. */
  async function takeOutCredits(ctx, tx, purchaseId, most, reason) {
    const rows = await tx.find("credits", { purchase_id: purchaseId });
    let number = rows.length;
    let left = most === null ? Infinity : most;
    let count = 0;
    for (const lot of lotsOf(rows, ctx.now())) {
      const part = Math.min(left, lot.left);
      if (part <= 0) continue;
      await tx.insert("credits", Object.assign({}, purchaseLot(rows, lot), { delta: -part, reason, ref: [purchaseId, reason, number].join(":") }));
      number += 1;
      left -= part;
      count += part;
    }
    return count;
  }

  function purchaseLot(rows, lot) {
    return { client_id: rows[0].client_id, service_id: lot.service_id, purchase_id: lot.purchase_id, membership_id: lot.membership_id, expires_at: lot.expires_at };
  }

  /* ---------- plans ---------- */

  /* A plan as it is in the shop now, or as it was when it was bought if the shop has taken it off the list. */
  function planTerms(ctx, membership, purchase) {
    const now = known(ctx, "plans", membership.plan_id);
    const then = purchase && purchase.detail && purchase.detail.plan;
    const plan = now || (then && then.id === membership.plan_id ? then : null);
    if (!plan) return null;
    return {
      id: plan.id, name: plan.name, serviceId: plan.serviceId || null, perPeriod: plan.perPeriod === undefined ? null : plan.perPeriod,
      perDay: plan.perDay || 1, asCode: plan.asCode === true, interval: plan.interval, priceCents: plan.priceCents
    };
  }

  /* Until when this plan is paid for, from its "period" rows. A dispute ends that period at once; the next bill that
     is paid starts a new one. */
  function paidUntil(rows) {
    const last = (reason) => Math.max(0, ...rows.filter((row) => row.reason === reason).map((row) => row.expires_at || 0));
    const paid = last("period");
    return paid > last("frozen") ? paid : 0;
  }

  /* Whether what is on the plan can be used now, and if not, why. */
  function planWorks(ctx, membership, until) {
    const now = ctx.now();
    if (membership.status === "stopping") {
      const end = membership.ends_at || membership.period_end;
      return end && now < end ? null : "This plan ended" + (end ? " on " + dayWords(ctx, end) : "") + ".";
    }
    if (membership.status === "ended") return "This plan ended" + (membership.ends_at ? " on " + dayWords(ctx, membership.ends_at) : "") + ".";
    if (membership.status !== "active" && membership.status !== "past_due") return "This plan is not paid for yet.";
    if (!until) return "This plan is on hold. Please ask the shop about it.";
    return now < until + PASS_GRACE ? null : "The last bill for this plan was not paid. It was paid until " + dayWords(ctx, until) + ".";
  }

  /* How many visits this membership already has on one day. A visit that was cancelled in time does not count. */
  async function visitsOn(ctx, store, rows, date, except) {
    const byBooking = new Map();
    for (const row of rows) if (row.booking_id && row.booking_id !== except) byBooking.set(row.booking_id, (byBooking.get(row.booking_id) || []).concat([row]));
    let count = 0;
    for (const [bookingId, own] of byBooking) {
      const used = sum(usesOf(own), (lot) => lot.counted + lot.free);
      if (!used) continue;
      const booking = await store.get("bookings", bookingId);
      if (booking && booking.start_at !== null && shopDay(ctx, booking.start_at) === date) count += used;
    }
    return count;
  }

  /* One membership with all that follows from it. start: the visit it is wanted for. */
  async function planState(ctx, store, membership, start, except) {
    const purchase = membership.purchase_id ? await store.get("purchases", membership.purchase_id) : null;
    const terms = planTerms(ctx, membership, purchase);
    const rows = await store.find("credits", { membership_id: membership.id });
    const until = paidUntil(rows);
    const why = terms ? planWorks(ctx, membership, until) : "This plan is no longer offered.";
    const periodLeft = !terms || terms.perPeriod === null || terms.asCode ? null : Math.max(0, sum(lotsOf(rows, ctx.now()), (lot) => lot.left));
    const out = {
      id: membership.id, planId: membership.plan_id, nextPlanId: membership.next_plan_id, name: terms ? terms.name : null, status: membership.status,
      serviceId: terms ? terms.serviceId : null, perPeriod: terms ? terms.perPeriod : null, perDay: terms ? terms.perDay : null, asCode: terms ? terms.asCode : false,
      periodEnd: membership.status === "stopping" ? membership.ends_at || membership.period_end : membership.period_end, endsAt: membership.ends_at, vehicleId: membership.vehicle_id,
      purchaseId: membership.purchase_id, paidUntil: until, works: !why, why, left: why ? 0 : periodLeft, periodLeft
    };
    if (!why && terms && !terms.asCode && typeof start === "number") {
      const today = Math.max(0, terms.perDay - (await visitsOn(ctx, store, rows, shopDay(ctx, start), except)));
      if (out.left !== null || today === 0) out.left = Math.min(out.left === null ? today : out.left, today);
      out.dayLeft = today;
    }
    return out;
  }

  async function plansOf(ctx, store, clientId, start, except) {
    const rows = await store.find("memberships", { client_id: clientId, status: { in: ["active", "past_due", "stopping"] } }, { order: "created_at" });
    const out = [];
    for (const row of rows) out.push(await planState(ctx, store, row, start, except));
    return out;
  }

  /* The plan to use for one of these services: the one with the most left. */
  async function bestPlan(ctx, store, clientId, serviceIds, start, except) {
    const plans = (await plansOf(ctx, store, clientId, start, except)).filter((plan) => plan.works && !plan.asCode && serviceIds.includes(plan.serviceId));
    const size = (plan) => (plan.left === null ? Infinity : plan.left);
    return plans.sort((a, b) => (size(a) === size(b) ? 0 : size(b) - size(a)))[0] || null;
  }

  /* ---------- discount codes ---------- */

  function findCode(ctx, typed) {
    const key = String(typed || "").trim().toUpperCase();
    return key ? (ctx.config.codes || []).find((code) => code.code.toUpperCase() === key) || null : null;
  }

  /* One mailbox, however it is spelled: capitals, "+something", and the dots Gmail ignores. */
  function mailbox(email) {
    const text = String(email || "").trim().toLowerCase();
    const at = text.lastIndexOf("@");
    if (at < 1) return null;
    let name = text.slice(0, at).replace(/(?!^)\+.*$/, "");
    let host = text.slice(at + 1);
    if (host === "googlemail.com") host = "gmail.com";
    if (host === "gmail.com") name = name.replace(/\./g, "") || name;
    return name + "@" + host;
  }

  /* What a person is recognised by. A phone number stands in the same column, marked as one. */
  function marksOf(ctx, people) {
    const marks = new Set();
    for (const person of people) {
      if (!person) continue;
      const email = mailbox(person.email);
      const digits = Ops.phoneDigits(ctx, person.phone);
      if (email) marks.add(email);
      if (digits) marks.add("tel:" + digits);
    }
    return Array.from(marks).sort();
  }

  async function usedCode(ctx, store, code, people, except) {
    const key = code.code.toUpperCase();
    const marks = marksOf(ctx, people);
    const own = (row) => !except || row[except.key] !== except.id;
    if (marks.length && (await store.find("code_uses", { code: key, email_lc: { in: marks } })).some(own)) return true;
    const ids = new Set(people.filter((person) => person && person.id).map((person) => person.id));
    const digits = marks.filter((mark) => mark.startsWith("tel:")).map((mark) => mark.slice(4));
    if (digits.length) for (const row of await store.find("clients", { phone_digits: { in: digits } })) ids.add(row.id);
    return ids.size > 0 && (await store.find("code_uses", { code: key, client_id: { in: Array.from(ids) } })).some(own);
  }

  async function takeCode(ctx, tx, code, people, clientId, subject) {
    if ((await tx.find("code_uses", { [subject.key]: subject.id, code: code.code.toUpperCase() }, { limit: 1 })).length) return;
    const marks = marksOf(ctx, people);
    for (const mark of marks.concat(clientId ? [clientId] : [])) await tx.lock("code:" + code.code.toUpperCase() + ":" + mark);
    if (await usedCode(ctx, tx, code, people.concat(clientId ? [{ id: clientId }] : []), subject)) Ops.stop("code_invalid", "You have already used that code.", "code");
    // One row for the email and one for the phone: either of them is enough to know the person again.
    for (const mark of marks.length ? marks : [null]) {
      await tx.insert("code_uses", Object.assign({ code: code.code.toUpperCase(), client_id: clientId || null, email_lc: mark }, subject.ids));
    }
  }

  async function returnCode(tx, subject) {
    for (const row of await tx.find("code_uses", { [subject.key]: subject.id })) await tx.remove("code_uses", row.id);
  }

  /* ---------- value.facts ---------- */

  /* Whose credits may be used: the client who is signed in, or the one a member of the staff named. */
  async function whoseCredits(ctx, store, person) {
    const auth = ctx.auth || {};
    if (auth.kind === "client" && auth.client) return auth.client.id;
    if (auth.kind !== "staff" || !person) return null;
    if (person.id && person.id.startsWith("cl_")) return (await store.get("clients", person.id)) ? person.id : null;
    const email = person.email ? String(person.email).trim().toLowerCase() : null;
    const digits = Ops.phoneDigits(ctx, person.phone);
    const where = email ? { email_lc: email } : digits ? { phone_digits: digits } : null;
    const found = where ? (await store.find("clients", where, { limit: 1 }))[0] : null;
    return found ? found.id : null;
  }

  function lineIds(request) {
    return ((request && request.lines) || []).map((line) => line && line.id).filter(Boolean);
  }

  /* A voucher for a visit is used as one when that visit is being bought. Otherwise the money on it counts. */
  function paysVisit(voucher, ids) {
    return voucher.uses_left > 0 && !!voucher.service_id && (ids.includes(voucher.service_id) || voucher.balance_cents === 0);
  }

  async function giftFacts(ctx, store, request) {
    const voucher = await findVoucher(ctx, store, request.giftCode);
    if (!voucher) Ops.stop("gift_invalid", null, "giftCode");
    if (voucher.kind === "pass") Ops.stop("gift_invalid", "That is a pass, not a gift card. Please show it at the counter.", "giftCode");
    checkUsable(ctx, voucher, "giftCode");
    if (paysVisit(voucher, lineIds(request))) return { balanceCents: voucher.balance_cents, serviceId: voucher.service_id };
    // Prepaid uses of an item (a wash) are for the counter. The engine says so in its own words, but it only knows the
    // names of services.
    if (voucher.kind === "service" && !voucher.service_id && !voucher.balance_cents) {
      Ops.stop("gift_invalid", "That gift card is for " + ((voucher.item && voucher.item.name) || "something else") + ". Please show it at the counter.", "giftCode");
    }
    if (!voucher.balance_cents) return { balanceCents: 0, serviceId: voucher.item ? voucher.item.id : "none" };
    return { balanceCents: voucher.balance_cents, serviceId: null };
  }

  /* Everything the engine needs to price a request. It reads and never writes. */
  async function facts(ctx, store, request, client, typed) {
    const asked = request || {};
    const people = [client, typed, asked.client, asked.from].filter(Boolean);
    const out = { nowMs: ctx.now(), gift: null, credits: [], plan: null, code: null, codeUsedBefore: false };
    if (asked.giftCode) out.gift = await giftFacts(ctx, store, asked);
    if (asked.code) {
      const code = findCode(ctx, asked.code);
      if (!code) Ops.stop("code_invalid", null, "code");
      out.code = Object.assign({}, code);
      if (code.once) out.codeUsedBefore = await usedCode(ctx, store, code, people.concat(signedIn(ctx) || []), null);
    }
    const clientId = await whoseCredits(ctx, store, people[0] || null);
    if (asked.useCredit === true && !clientId) Ops.stop("sign_in", "Please sign in to use your visits.", "useCredit");
    if (!clientId) return out;
    const ids = lineIds(asked);
    for (const lot of await clientLots(ctx, store, clientId)) {
      if (lot.membership_id === null && lot.left > 0) out.credits.push({ serviceId: lot.service_id, left: lot.left, expiresAt: lot.expires_at });
    }
    const start = asked.slot && typeof asked.slot.start === "number" ? asked.slot.start : null;
    const plan = ids.length ? await bestPlan(ctx, store, clientId, ids, start, null) : null;
    // No limit in a month still means so many a day.
    if (plan) out.plan = { id: plan.planId, serviceId: plan.serviceId, left: plan.left === null ? plan.dayLeft === undefined ? plan.perDay : plan.dayLeft : plan.left };
    return out;
  }

  /* ---------- value.take and value.giveBack ---------- */

  async function take(ctx, tx, args) {
    const subject = subjectOf(args);
    const quote = args.quote || {};
    const request = args.request || {};
    await lockSubject(tx, subject);
    const row = await tx.get(subject.table, subject.id);
    const clientId = (args.client && args.client.id) || (row && row.client_id) || null;
    await takeGift(ctx, tx, subject, quote, request);
    if (quote.creditUsed) {
      const start = row && typeof row.start_at === "number" ? row.start_at : request.slot ? request.slot.start : null;
      await takeCredits(ctx, tx, clientId, quote.creditUsed, args.booking_id, start);
    } else if (args.booking_id) await returnCredits(ctx, tx, args.booking_id);
    const code = quote.discountCode ? findCode(ctx, quote.discountCode) : null;
    if (quote.discountCode && !code) Ops.stop("code_invalid", null, "code");
    if (code && code.once) await takeCode(ctx, tx, code, [row && row.contact, args.client], clientId, subject);
  }

  async function takeGift(ctx, tx, subject, quote, request) {
    const cents = quote.giftCents || 0;
    const history = await paidBy(tx, subject, ONLINE);
    const before = history.filter((one) => one.cents > 0 && !one.kept);
    if (sum(before, (one) => one.cents) === cents) return;   // asked again: it is already taken
    for (const one of before) await unpay(ctx, tx, one, subject, ONLINE, one.cents);
    if (!cents) return;
    const found = request.giftCode ? await findVoucher(ctx, tx, request.giftCode) : null;
    const id = found ? found.id : !request.giftCode && history.length ? history[history.length - 1].voucherId : null;
    const voucher = id ? await lockVoucher(tx, id) : null;
    if (!voucher || voucher.kind === "pass") Ops.stop("gift_invalid", null, "giftCode");
    checkUsable(ctx, voucher, "giftCode");
    const ids = lineIds(quote).concat(lineIds(request));
    if (paysVisit(voucher, ids) && ids.includes(voucher.service_id)) {
      await pay(ctx, tx, voucher, subject, ONLINE, cents, 1);
      return;
    }
    if (voucher.balance_cents < cents) Ops.stop("gift_empty", "Only " + money(ctx, voucher.balance_cents) + " is left on that gift card. Please check the total again.", "giftCode");
    await pay(ctx, tx, voucher, subject, ONLINE, cents, 0);
  }

  const STILL_ON = ["pending", "confirmed", "arrived", "received", "making", "ready", "paid"];

  async function giveBack(ctx, tx, args) {
    const subject = subjectOf(args);
    await lockSubject(tx, subject);
    if (args.payment_id) return giveBackPayment(ctx, tx, subject, args);
    const isPart = args.giftCents !== undefined && args.giftCents !== null;
    const row = isPart ? await tx.get(subject.table, subject.id) : null;
    const goesOn = !!row && STILL_ON.includes(row.status);
    let left = args.giftCents === undefined || args.giftCents === null ? Infinity : args.giftCents;
    let back = 0;
    let kept = false;
    for (const paid of await paidBy(tx, subject, ONLINE)) {
      if (paid.kept) kept = true;
      if (paid.kept || paid.cents <= 0) continue;
      const part = Math.min(left, paid.cents);
      back += await unpay(ctx, tx, paid, subject, ONLINE, part);
      left -= part;
      if (part === paid.cents || goesOn) continue;
      // The rest went toward a fee. Written down, so that asking again does not bring it back.
      kept = true;
      await move(ctx, tx, await lockVoucher(tx, paid.voucherId), Object.assign({ reason: ONLINE.kept }, subject.ids));
    }
    const credits = args.booking_id && args.credit !== false ? await returnCredits(ctx, tx, args.booking_id) : 0;
    if (!kept && !goesOn) await returnCode(tx, subject);
    return { giftCents: back, credits };
  }

  /* A gift card used at the counter has a payment row, and a refund of that row brings back that much. */
  async function giveBackPayment(ctx, tx, subject, args) {
    if (args.credit === true) return { giftCents: 0, credits: args.booking_id ? await returnCredits(ctx, tx, args.booking_id) : 0 };
    const payment = await tx.get("payments", args.payment_id);
    const paid = (await paidBy(tx, subject, COUNTER)).find((one) => payment && one.voucherId === payment.voucher_id);
    const wanted = args.giftCents === undefined || args.giftCents === null ? Infinity : args.giftCents;
    const cents = paid ? Math.min(paid.cents, wanted) : 0;
    return { giftCents: paid ? await unpay(ctx, tx, paid, subject, COUNTER, cents) : 0, credits: 0 };
  }

  /* ---------- value.spend: at the counter ---------- */

  /* What one of a line costs without its extras. */
  function plainPrice(line) {
    const extras = sum((line.options || []).filter((option) => !option.flat), (option) => option.cents) + sum(line.variants || [], (variant) => variant.cents);
    return Math.max(0, (line.unitCents || 0) - extras);
  }

  function coveredLine(voucher, row) {
    const id = voucher.service_id || (voucher.item && voucher.item.id);
    return ((row.quote && row.quote.lines) || []).find((line) => line.id === id) || null;
  }

  /* Up to maxCents off a gift card, or a prepaid visit or item that is on this bill. The caller writes the payment row. */
  async function spend(ctx, tx, args) {
    const subject = subjectOf(args);
    if (!Number.isSafeInteger(args.maxCents) || args.maxCents <= 0) Ops.stop("bad_request", "There is nothing to pay here.", "amountCents");
    const found = args.voucher_id ? { id: args.voucher_id } : await findVoucher(ctx, tx, args.code);
    const voucher = found ? await lockVoucher(tx, found.id) : null;
    if (!voucher) Ops.stop("gift_invalid", null, "code");
    if (voucher.kind === "pass") Ops.stop("not_allowed", "That is a pass, not a gift card.", "code");
    checkUsable(ctx, voucher, "code");
    if (voucher.uses_left > 0) {
      const line = coveredLine(voucher, (await tx.get(subject.table, subject.id)) || {});
      if (line) {
        const uses = Math.min(args.uses || 1, voucher.uses_left, line.qty || 1);
        const cents = Math.min(args.maxCents, plainPrice(line) * uses);
        if (cents > 0) {
          await pay(ctx, tx, voucher, subject, COUNTER, cents, uses, args.id);
          return { voucher_id: voucher.id, cents, uses };
        }
      }
      if (!voucher.balance_cents) Ops.stop("not_allowed", "That code is for " + (thingName(ctx, voucher.service_id) || (voucher.item && voucher.item.name) || "something else") + ", which is not on this bill.", "code");
    }
    const cents = Math.min(args.maxCents, voucher.balance_cents);
    await pay(ctx, tx, voucher, subject, COUNTER, cents, 0, args.id);
    return { voucher_id: voucher.id, cents, uses: 0 };
  }

  /* ---------- value.takeBack: before a refund ---------- */

  /* How many uses on a code were given for one that went wrong. They are used first, and are worth no money. */
  function freeLeft(moves) {
    let given = 0;
    let used = 0;
    // In the same moment the use comes first: one more is only ever given for a use that is there already.
    const isFree = (row) => Number(row.reason === FREE_USE);
    for (const row of moves.slice().sort((a, b) => a.created_at - b.created_at || isFree(a) - isFree(b))) {
      if (isFree(row)) given += row.delta_uses;
      else if (USES.includes(row.reason)) used = Math.max(0, Math.min(given, used - row.delta_uses));
    }
    return given - used;
  }

  /* What a purchase bought by the piece (visits, washes), with what each lot cost. count: how many there were,
     out: how many went back to the shop in earlier refunds, left: how many are still there. */
  async function lotsBought(ctx, tx, purchase) {
    const lots = [];
    for (const seen of await tx.find("vouchers", { purchase_id: purchase.id }, { order: "id" })) {
      const voucher = await lockVoucher(tx, seen.id);
      const moves = await tx.find("voucher_moves", { voucher_id: voucher.id });
      const usesFor = (reasons) => sum(moves.filter((row) => reasons.includes(row.reason)), (row) => row.delta_uses);
      const count = voucher.kind === "pass" ? 0 : usesFor(["issued"]);
      lots.push({
        voucher, count, price: (voucher.item && voucher.item.paidCents) || 0, out: -usesFor(["refunded", "refund_undone"]),
        left: count ? Math.max(0, Math.min((voucher.uses_left || 0) - freeLeft(moves), count)) : 0,
        moneyOut: -sum(moves.filter((row) => ["refunded", "refund_undone"].includes(row.reason)), (row) => row.delta_cents)
      });
    }
    if (purchase.kind === "pack" && !lots.length) {
      if (purchase.client_id) await lockCredits(tx, purchase.client_id);
      const rows = await tx.find("credits", { purchase_id: purchase.id });
      const forReason = (reasons) => sum(rows.filter((row) => reasons.includes(row.reason)), (row) => row.delta);
      lots.push({
        voucher: null, count: forReason(["pack"]), price: (purchase.quote && purchase.quote.totalCents) || 0, out: -forReason(["refunded", "refund_undone"]),
        left: Math.max(0, sum(lotsOf(rows, ctx.now()), (lot) => lot.left)), moneyOut: 0
      });
    }
    return lots;
  }

  /* What so many pieces of a lot cost. All of them cost exactly the price. */
  function costOf(lot, pieces) {
    return lot.count > 0 ? Math.floor((lot.price * pieces) / lot.count) : 0;
  }

  /* The other way: how many whole pieces an amount pays for. */
  function piecesFor(lot, cents) {
    return lot.count > 0 && lot.price > 0 ? Math.floor((cents * lot.count) / lot.price) : 0;
  }

  async function removePieces(ctx, tx, purchase, lot, pieces) {
    if (pieces <= 0) return;
    if (lot.voucher) lot.voucher = await move(ctx, tx, lot.voucher, { uses: -pieces, reason: "refunded", purchase_id: purchase.id });
    else await takeOutCredits(ctx, tx, purchase.id, pieces, "refunded");
  }

  /* Takes value off what was bought and says how much money may go back for it.
     A gift card: the same amount, down to what is on it. Visits and washes: whole ones only. A refund of a part of one
     takes none, but such parts add up, and together they never come to more than what was not used. `counted`: this
     refund is in the payment's refunded_cents already (it was made on the provider's own site). */
  async function takeBack(ctx, tx, args) {
    const cents = args.cents;
    if (!Number.isSafeInteger(cents) || cents <= 0) return 0;
    const purchase = await tx.get("purchases", args.purchase_id);
    if (!purchase) return 0;
    // A plan is money for time that passed or is running. Refunding a bill is the owner's call and stops nothing.
    if (purchase.kind === "plan") return cents;
    const lots = await lotsBought(ctx, tx, purchase);
    let allowed = await takeBackPieces(ctx, tx, purchase, lots.filter((lot) => lot.count > 0), cents, args.counted === true);
    for (const lot of lots) {
      const part = lot.voucher ? Math.min(cents - allowed, lot.voucher.balance_cents) : 0;
      if (part <= 0) continue;
      await move(ctx, tx, lot.voucher, { cents: -part, reason: "refunded", purchase_id: purchase.id });
      allowed += part;
    }
    return allowed;
  }

  async function takeBackPieces(ctx, tx, purchase, lots, cents, counted) {
    if (!lots.length) return 0;
    const paid = await tx.find("payments", { purchase_id: purchase.id });
    const refunded = Math.max(0, sum(paid, (row) => row.refunded_cents) - (counted ? cents : 0));
    const outCost = sum(lots, (lot) => costOf(lot, lot.out));
    const parts = Math.max(0, refunded - outCost);   // refunded before, but not enough for a whole piece
    const most = Math.max(0, Math.min(sum(lots, (lot) => costOf(lot, lot.left)) - parts, sum(lots, (lot) => lot.price) - Math.max(refunded, outCost)));
    const allowed = Math.min(cents, most);
    if (allowed <= 0) return 0;
    let covers = parts + allowed;
    for (const lot of lots) {
      const pieces = allowed === most ? lot.left : Math.min(lot.left, piecesFor(lot, covers));
      await removePieces(ctx, tx, purchase, lot, pieces);
      covers -= costOf(lot, pieces);
    }
    return allowed;
  }

  /* The payment service refused the refund that takeBack made room for: the value goes back on. Call it once the
     refund has failed, so that the payment's refunded_cents no longer has it. */
  async function putBack(ctx, tx, args) {
    const purchase = await tx.get("purchases", args.purchase_id);
    if (!purchase || purchase.kind === "plan") return;
    let covers = sum(await tx.find("payments", { purchase_id: purchase.id }), (row) => row.refunded_cents);
    let cents = args.cents || 0;
    for (const lot of await lotsBought(ctx, tx, purchase)) {
      const stay = Math.min(lot.out, piecesFor(lot, covers));
      covers -= costOf(lot, stay);
      const pieces = lot.out - stay;
      if (pieces > 0 && lot.voucher) lot.voucher = await move(ctx, tx, lot.voucher, { uses: pieces, reason: "refund_undone", purchase_id: purchase.id });
      if (pieces > 0 && !lot.voucher) await putCreditsBack(tx, purchase, pieces);
      const part = lot.voucher ? Math.min(cents, lot.moneyOut) : 0;
      if (part > 0) await move(ctx, tx, lot.voucher, { cents: part, reason: "refund_undone", purchase_id: purchase.id });
      cents -= part;
    }
  }

  async function putCreditsBack(tx, purchase, pieces) {
    const rows = await tx.find("credits", { purchase_id: purchase.id });
    const grant = rows.find((row) => row.reason === "pack");
    if (!grant) return;
    // The purchase names the client. Its first row may still name a record that was joined to this one since.
    const clientId = purchase.client_id || grant.client_id;
    await tx.insert("credits", {
      client_id: clientId, service_id: grant.service_id, purchase_id: purchase.id, expires_at: grant.expires_at,
      delta: pieces, reason: "refund_undone", ref: [purchase.id, "refund_undone", rows.length].join(":")
    });
  }

  /* ---------- value.freeze: after a dispute ---------- */

  async function freeze(ctx, tx, purchaseId) {
    for (const seen of await tx.find("vouchers", { purchase_id: purchaseId }, { order: "id" })) {
      await lockVoucher(tx, seen.id);
      const frozen = await tx.update("vouchers", seen.id, { status: "frozen" }, { status: ["active", "used"] });
      if (frozen) await Ops.audit(ctx, tx, "voucher.frozen", seen.id, { why: "dispute" });
    }
    const first = (await tx.find("credits", { purchase_id: purchaseId }, { limit: 1 }))[0];
    if (!first) return;
    await lockCredits(tx, first.client_id);
    await takeOutCredits(ctx, tx, purchaseId, null, "frozen");
    const rows = await tx.find("credits", { purchase_id: purchaseId });
    const until = paidUntil(rows);
    const lot = until ? rows.find((row) => row.reason === "period" && row.expires_at === until) : rows[0];
    const marked = rows.some((row) => row.reason === "frozen" && row.expires_at === lot.expires_at);
    // The row stays as the mark that this purchase is frozen, also when there was nothing left to take out.
    if (!marked) {
      await tx.insert("credits", {
        client_id: lot.client_id, service_id: lot.service_id, purchase_id: purchaseId, membership_id: lot.membership_id, expires_at: lot.expires_at,
        delta: 0, reason: "frozen", ref: [purchaseId, "frozen", rows.length].join(":")
      });
    }
  }

  /* ---------- selling ---------- */

  function isEmailOf(person, email) {
    return !!(person && person.email && email && mailbox(person.email) === mailbox(email));
  }

  /* A gift that goes to someone else by email. The buyer of it never sees the code. */
  function goesToSomeone(purchase) {
    const to = purchase.kind === "gift" && purchase.detail ? purchase.detail.to : null;
    return !!(to && to.email && !isEmailOf(purchase.contact, to.email));
  }

  /* A person as a purchase keeps them. lang only when it was given: it is the language of the messages to them. */
  function personOf(person) {
    const kept = { name: person.name, email: person.email || null, phone: person.phone || null };
    if (person.lang) kept.lang = person.lang;
    return kept;
  }

  /* The person who buys: as typed, or the one who is signed in. */
  function buyerOf(ctx, person, field) {
    const self = signedIn(ctx);
    const typed = person || (self ? { name: self.name, email: self.email, phone: self.phone } : null);
    if (!typed || !typed.name) Ops.stop("bad_request", "Please give a name.", field + ".name");
    if (!typed.email && !typed.phone) Ops.stop("bad_request", "Please give an email address or a phone number.", field + ".email");
    return personOf(typed);
  }

  async function carOf(ctx, vehicle) {
    if (!vehicle) return null;
    if (!vehicle.id) return Object.assign({}, vehicle);
    const self = signedIn(ctx);
    const row = self ? await ctx.store.get("vehicles", vehicle.id) : null;
    if (!row || row.client_id !== self.id) Ops.stop("bad_request", "We could not find that car. Please add it again.", "vehicle.id");
    return { id: row.id };
  }

  /* The amount the page showed as due now. When it is another one, nothing happens and the page gets the new quote. */
  function checkSeen(ctx, expectCents, quote) {
    if (expectCents === undefined || expectCents === null || expectCents === quote.dueNowCents) return;
    Ops.stop("conflict", "It is " + money(ctx, quote.dueNowCents) + " now. Please check and try again.", "expectCents", { cents: quote.dueNowCents, quote });
  }

  /* The same steps for a gift card, a pack, a plan and prepaid codes (API.md section 9, "book.start, step by step"). */
  async function sell(ctx, args, sale) {
    const before = await Ops.idem(ctx, ctx.store, "purchases", args.idem, args);
    if (before.row) return sellAgain(ctx, before.row);
    if (sale.check) await sale.check();
    const quote = engine().quote(ctx.config, sale.request, await facts(ctx, ctx.store, sale.request, sale.contact));
    if (!quote.ok) return quote;
    checkSeen(ctx, args.expectCents, quote);
    const made = await ctx.store.tx(async (tx) => {
      const client = await Ops.client(ctx, tx, sale.contact, {});
      const id = ctx.id("pu");
      const token = await Ops.token(ctx, "purchase", { id, link_v: 1 });
      const purchase = await tx.insert("purchases", {
        id, kind: sale.request.kind, client_id: client.id, contact: sale.contact, detail: sale.detail(quote), quote, link_v: 1, token_hash: token.hash,
        hold_until: ctx.now() + HOLD, idem: before.hash, idem_args: before.argsHash
      });
      await take(ctx, tx, { quote, request: sale.request, client, purchase_id: id });
      if (purchase.kind === "plan") await tx.insert("memberships", { client_id: client.id, plan_id: sale.request.planId, purchase_id: id });
      if (quote.dueNowCents > 0) {
        const payment = await Ops.pay.start(ctx, tx, {
          kind: purchase.kind, mode: "pay", amountCents: quote.dueNowCents, tipCents: Math.min(quote.tipCents, quote.dueNowCents), client, purchase_id: id
        });
        return { purchase, payment, token: token.token };
      }
      await deliver(ctx, tx, purchase, null, null);
      return { purchase: await tx.get("purchases", id), payment: null, token: token.token };
    });
    const payment = made.payment ? await Ops.pay.open(ctx, made.payment, quote) : null;
    return answer(ctx, made.purchase, payment, made.token);
  }

  /* The same request again: the first answer while it waits for its payment, and only the views after that. */
  async function sellAgain(ctx, purchase) {
    if (purchase.status !== "pending") return answer(ctx, purchase, null, null);
    const open = (await Ops.pay.forSubject(ctx.store, { purchase_id: purchase.id })).find((row) => row.status === "open");
    const payment = open ? await Ops.pay.open(ctx, open, purchase.quote) : null;
    return answer(ctx, purchase, payment, (await Ops.token(ctx, "purchase", purchase)).token);
  }

  async function answer(ctx, purchase, payment, token) {
    const payments = await Ops.pay.forSubject(ctx.store, { purchase_id: purchase.id });
    return Object.assign({ purchase: Ops.view.purchase(purchase, "public", { config: ctx.config, payments }), quote: purchase.quote, payment, token }, await otherSide(ctx, purchase));
  }

  /* A demo sends no email, so nobody would ever see what the person a gift is for gets. There the answer carries the
     link they would open. Only when the code runs in the page itself: on a server the buyer never gets it. */
  async function otherSide(ctx, purchase) {
    if (ctx.demo !== true || !goesToSomeone(purchase)) return {};
    const voucher = (await ctx.store.find("vouchers", { purchase_id: purchase.id }, { limit: 1 }))[0];
    if (!voucher || ["void", "frozen"].includes(voucher.status)) return {};
    return { demoLink: Ops.link(ctx, "gift_code", (await Ops.voucherCode(ctx, voucher)).code) };
  }

  /* ---- what the customer gets once it is paid ---- */

  async function deliver(ctx, tx, purchase, payment, plan) {
    const paid = await tx.update("purchases", purchase.id, { status: "paid", ip_hash: null }, { status: ["pending", "cancelled"] });
    if (!paid) return;
    await Ops.settled(ctx, tx, purchase.client_id);
    const car = await keepCar(tx, paid);
    if (paid.kind === "gift") await deliverGift(ctx, tx, paid);
    if (paid.kind === "pack") await deliverPack(ctx, tx, paid, payment);
    if (paid.kind === "code") await deliverCodes(ctx, tx, paid);
    if (paid.kind === "plan") await startPeriod(ctx, tx, paid, payment, plan, car);
    await Ops.say(ctx, tx, "owner_alert", { purchase_id: paid.id }, { once: "owner_alert:purchase:" + paid.id, data: { what: paid.kind, cents: paid.quote.totalCents } });
  }

  function tellCode(ctx, tx, purchase, voucherId) {
    const ids = { purchase_id: purchase.id };
    if (voucherId) ids.voucher_id = voucherId;
    return Ops.say(ctx, tx, "code_ready", ids, { to: purchase.contact, once: "code_ready:" + purchase.id });
  }

  async function deliverGift(ctx, tx, purchase) {
    const detail = purchase.detail;
    const away = goesToSomeone(purchase);
    const day = away && detail.deliverAt > ctx.now() ? detail.deliverAt : null;
    const days = ctx.config.gift && ctx.config.gift.expiresDays;
    // One of an item (a wash) is held the same way, with no service to book. It is used at the counter.
    const thing = detail.serviceId || detail.itemId;
    const worth = thing
      ? { kind: "service", service_id: detail.serviceId || null, uses_left: 1, item: { id: thing, name: purchase.quote.lines[0].name, paidCents: purchase.quote.totalCents } }
      : { kind: "gift", balance_cents: detail.amountCents };
    const voucher = await issue(ctx, tx, purchase, Object.assign({
      // The buyer is not the holder: a card for someone else is not in the buyer's account.
      client_id: away ? null : purchase.client_id, recipient: detail.to || purchase.contact, message: detail.message || null, design: detail.design || null,
      deliver_at: day, expires_at: detail.expiresAt || (days ? endOfDay(ctx, day || ctx.now(), days) : null)
    }, worth));
    if (!away) return tellCode(ctx, tx, purchase, voucher.id);
    if (!day) await sendGift(ctx, tx, voucher);
    return Ops.say(ctx, tx, "gift_sent", { purchase_id: purchase.id, voucher_id: voucher.id }, { to: purchase.contact, once: "gift_sent:" + purchase.id });
  }

  /* To the person it is for. The guard makes this happen once, whoever gets here first. */
  async function sendGift(ctx, tx, voucher) {
    const sent = await tx.update("vouchers", voucher.id, { delivered_at: ctx.now() }, { delivered_at: null, status: "active" });
    if (!sent) return false;
    await Ops.say(ctx, tx, "gift_delivery", { voucher_id: sent.id, purchase_id: sent.purchase_id }, { to: { email: sent.recipient.email }, once: "gift_delivery:" + sent.id });
    return true;
  }

  async function deliverPack(ctx, tx, purchase, payment) {
    const pack = purchase.detail.pack || known(ctx, "packs", purchase.detail.packId);
    const end = pack.expiresDays ? endOfDay(ctx, ctx.now(), pack.expiresDays) : null;
    if (pack.asCode) {
      const isService = !!known(ctx, "services", pack.serviceId);
      const voucher = await issue(ctx, tx, purchase, {
        kind: "code", service_id: isService ? pack.serviceId : null, uses_left: pack.count, expires_at: end, client_id: purchase.client_id, recipient: purchase.contact,
        item: { id: pack.serviceId, name: thingName(ctx, pack.serviceId), paidCents: purchase.quote.totalCents }
      });
      return tellCode(ctx, tx, purchase, voucher.id);
    }
    await tx.insert("credits", {
      client_id: purchase.client_id, service_id: pack.serviceId, delta: pack.count, expires_at: end, purchase_id: purchase.id, reason: "pack", ref: purchase.id
    });
    // Paid by card there is a receipt already. Paid with a gift card, this is the only word they get.
    if (payment) return null;
    return Ops.say(ctx, tx, "receipt", { purchase_id: purchase.id }, { to: purchase.contact, once: "receipt:" + purchase.id, data: { cents: purchase.quote.totalCents, reason: "pack" } });
  }

  /* One voucher for each line, with its part of what was paid for all of them. */
  async function deliverCodes(ctx, tx, purchase) {
    const lines = purchase.quote.lines;
    const subtotal = sum(lines, (line) => line.totalCents);
    let left = purchase.quote.totalCents;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const share = i === lines.length - 1 ? left : subtotal ? Math.floor((purchase.quote.totalCents * line.totalCents) / subtotal) : 0;
      left -= share;
      await issue(ctx, tx, purchase, {
        kind: "code", service_id: known(ctx, "items", line.id) ? null : line.id, uses_left: line.qty, client_id: purchase.client_id, recipient: purchase.contact,
        item: { id: line.id, name: line.name, options: line.options, variants: line.variants, paidCents: share }
      });
    }
    await tellCode(ctx, tx, purchase, null);
  }

  /* The car typed with a purchase goes into the client book once it is paid. A car they have already is not added twice. */
  async function keepCar(tx, purchase) {
    const car = purchase.detail && purchase.detail.vehicle;
    if (!car || !purchase.client_id) return null;
    if (car.id) return car.id;
    const same = (a, b) => String(a || "").toLowerCase().replace(/[^a-z0-9]/g, "") === String(b || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const cars = await tx.find("vehicles", { client_id: purchase.client_id });
    const old = cars.find((row) => (car.plate ? same(row.plate, car.plate) : same(row.make, car.make) && same(row.model, car.model) && (row.year || null) === (car.year || null)));
    if (old) return old.id;
    const row = await tx.insert("vehicles", {
      client_id: purchase.client_id, year: car.year || null, make: car.make || null, model: car.model || null, color: car.color || null, plate: car.plate || null,
      size: car.size || null, paint_code: car.paintCode || null
    });
    return row.id;
  }

  /* ---- plans: one paid bill is one period ---- */

  function roughEnd(plan, from) {
    return from + (plan.interval === "week" ? 7 : plan.interval === "year" ? 365 : 30) * DAY;
  }

  /* A change of plan counts from the bill that was made at the new price. */
  function planOfBill(ctx, membership, payment) {
    const next = known(ctx, "plans", membership.next_plan_id);
    if (!next) return membership.plan_id;
    const current = known(ctx, "plans", membership.plan_id);
    const billed = payment ? payment.amount_cents : null;
    return billed === next.priceCents || !current || billed !== current.priceCents ? next.id : membership.plan_id;
  }

  async function startPeriod(ctx, tx, purchase, payment, info, vehicleId) {
    const seen = (await tx.find("memberships", { purchase_id: purchase.id }, { limit: 1 }))[0];
    if (!seen) throw new Error("ops-extras.js: a plan was paid that has no membership");
    // The invoice id makes a bill count once, whoever brings the news of it.
    const ref = (info && info.invoiceId) || (payment && payment.id) || purchase.id;
    await lockCredits(tx, seen.client_id);
    if ((await tx.find("credits", { ref }, { limit: 1 })).length) return;
    const planId = planOfBill(ctx, seen, payment);
    const patch = { plan_id: planId };
    if (planId === seen.next_plan_id) patch.next_plan_id = null;
    if (vehicleId) patch.vehicle_id = vehicleId;
    if (info && info.subscriptionId) patch.subscription_id = info.subscriptionId;
    const plan = planTerms(ctx, Object.assign({}, seen, patch), purchase);
    if (!plan) throw new Error("ops-extras.js: a bill was paid for a plan nobody knows");
    const end = (info && info.periodEnd) || roughEnd(plan, ctx.now());
    if (seen.status !== "stopping") patch.status = "active";
    if (patch.status) patch.ends_at = null;
    patch.period_end = end;
    const membership = await tx.update("memberships", seen.id, patch);
    // Several bills found at once (nobody looked for months): only one of them is for the time that is still running.
    const isOld = (await tx.find("credits", { membership_id: seen.id, reason: "period", expires_at: end }, { limit: 1 })).length > 0;
    await tx.insert("credits", {
      client_id: seen.client_id, service_id: plan.serviceId, delta: plan.asCode || plan.perPeriod === null || isOld ? 0 : plan.perPeriod, expires_at: end,
      purchase_id: purchase.id, membership_id: seen.id, reason: "period", ref
    });
    if (plan.asCode) await renewPass(ctx, tx, purchase, membership, plan);
  }

  /* The pass is made with the first bill and stays the same code for as long as the plan runs. */
  async function renewPass(ctx, tx, purchase, membership, plan) {
    const isService = !!known(ctx, "services", plan.serviceId);
    const fields = { per_day: plan.perDay, service_id: isService ? plan.serviceId : null, item: { id: plan.id, name: plan.name } };
    const old = (await tx.find("vouchers", { membership_id: membership.id }, { limit: 1 }))[0];
    if (!old) {
      const made = await issue(ctx, tx, purchase, Object.assign({
        kind: "pass", uses_left: plan.perPeriod, client_id: membership.client_id, membership_id: membership.id, recipient: purchase.contact
      }, fields));
      await tellCode(ctx, tx, purchase, made.id);
      return;
    }
    let pass = await lockVoucher(tx, old.id);
    // What was not used in the last period ends with it.
    if (pass.uses_left > 0) pass = await move(ctx, tx, pass, { uses: -pass.uses_left, reason: "period_end", purchase_id: purchase.id });
    if (pass.uses_left === null && plan.perPeriod !== null) fields.uses_left = 0;
    if (plan.perPeriod === null) fields.uses_left = null;
    pass = await tx.update("vouchers", pass.id, fields);
    if (plan.perPeriod !== null) await move(ctx, tx, pass, { uses: plan.perPeriod, reason: "period", purchase_id: purchase.id });
    else if (pass.status === "used") await tx.update("vouchers", pass.id, { status: "active" });
  }

  /* ---------- the hooks ---------- */

  Ops.onPaid("purchase", async (ctx, tx, payment, purchase, info) => {
    if (payment.kind === "card_setup") return null;                    // another card for a plan
    if (info && info.renewal) return startPeriod(ctx, tx, purchase, payment, info, null);
    if (purchase.status === "pending") return deliver(ctx, tx, purchase, payment, info);
    if (purchase.status !== "cancelled") return null;
    // It was given up a moment ago and paid all the same. Nothing is scarce here, so they get what they paid for,
    // unless the gift card that paid the other part was used for something else in the meantime.
    try {
      const quote = Object.assign({}, purchase.quote, { discountCode: null });
      await tx.tx((inner) => take(ctx, inner, { quote, request: {}, purchase_id: purchase.id }));
    } catch (err) {
      if (!err || !err.coreStop) throw err;
      return { undo: "refund", message: "The gift card was used for something else in the meantime. Your payment is on its way back." };
    }
    return deliver(ctx, tx, purchase, payment, info);
  });

  async function giveUp(ctx, tx, purchase) {
    if (purchase.status !== "pending") return;
    await giveBack(ctx, tx, { purchase_id: purchase.id });
    for (const row of await tx.find("memberships", { purchase_id: purchase.id })) await tx.update("memberships", row.id, { status: "ended", ends_at: ctx.now() }, { status: "incomplete" });
  }

  Ops.onExpired("purchase", (ctx, tx, purchase) => giveUp(ctx, tx, purchase));

  Ops.onFailed("purchase", async (ctx, tx, payment, purchase) => {
    if (payment.kind !== "card_setup") await giveUp(ctx, tx, purchase);
  });

  Ops.onRefunded("purchase", async (ctx, tx, payment, purchase, refund) => {
    if (purchase.kind === "plan" || purchase.status === "pending") return;
    // Refunds from the console take the value off first. One made on the provider's own site is seen here.
    if (refund.reason === "made_at_provider") await takeBack(ctx, tx, { purchase_id: purchase.id, cents: refund.amount_cents, counted: true });
    if (payment.captured_cents > payment.refunded_cents) return;
    const own = purchase.detail && purchase.detail.cancelledAt;
    // A gift card paid the other part of it, so what that bought is still theirs.
    if (!own && purchase.quote && purchase.quote.giftCents > 0) return;
    await tx.update("purchases", purchase.id, { status: "refunded" }, { status: ["paid", "cancelled"] });
    if (own) await giveBack(ctx, tx, { purchase_id: purchase.id });
  });

  /* ---------- operations for customers ---------- */

  const WEB_ADDRESS = /https?:|:\/\/|\bwww\.|\.[a-z]{2,}\//i;

  async function giftStart(ctx, args) {
    const gift = ctx.config.gift;
    const contact = buyerOf(ctx, args.from, "from");
    // A card for someone else goes to them. The buyer has to be reached too: with the code, or to say it was sent.
    if (!contact.email) Ops.stop("bad_request", "Please give your email address, so that we can send you the gift card.", "from.email");
    if ((args.amountCents === undefined || args.amountCents === null) === !args.serviceId) Ops.stop("bad_request", "Please choose an amount or a service.", "amountCents");
    const to = args.to ? { name: args.to.name, email: args.to.email || null } : null;
    const elsewhere = !!(to && to.email && !isEmailOf(contact, to.email));
    const message = args.message || null;
    if (message && WEB_ADDRESS.test(message)) Ops.stop("bad_request", "Please leave web addresses out of the message.", "message");
    const sign = checkSign(args.sign);
    if (args.design && !((gift && gift.designs) || []).some((one) => one.id === args.design)) Ops.stop("bad_request", "That design is not on the list. Please pick another one.", "design");
    const request = { kind: "gift" };
    if (args.serviceId) request.serviceId = args.serviceId;
    else request.amountCents = args.amountCents;
    return sell(ctx, args, {
      request, contact,
      check: () => checkDeliverAt(ctx, args.deliverAt, elsewhere),
      detail: () => ({
        amountCents: args.serviceId ? null : args.amountCents, serviceId: args.serviceId || null, to, from: { name: contact.name, email: contact.email }, message,
        sign, design: args.design || null, deliverAt: elsewhere && args.deliverAt > ctx.now() ? args.deliverAt : null
      })
    });
  }

  function checkDeliverAt(ctx, deliverAt, elsewhere) {
    if (!deliverAt || deliverAt <= ctx.now()) return;
    if (!elsewhere) Ops.stop("bad_request", "Please give the email address of the person it is for, or leave the day out.", "to.email");
    const time = engine().time;
    const today = shopDay(ctx, ctx.now());
    const last = time.toMs((Number(today.slice(0, 4)) + 1) + today.slice(4), 24 * 60, ctx.config.tz);
    if (deliverAt > last) Ops.stop("too_far", "We can send a gift card up to a year ahead. Please pick an earlier day.", "deliverAt");
  }

  /* A signature drawn with a finger: strokes of [x, y] points. Numbers only, so nothing else can be hidden in it. */
  function checkSign(strokes) {
    if (!strokes || !strokes.length) return null;
    const points = strokes.reduce((total, stroke) => total + stroke.length, 0);
    if (points > SIGN_POINTS || strokes.some((stroke) => stroke.some((point) => point.length !== 2))) {
      Ops.stop("bad_request", "That signature could not be read. Please draw it again, a little shorter.", "sign");
    }
    return strokes;
  }

  /* What the person who got the card sees when they open it. Whoever has the code may see all of the card. */
  async function giftOpen(ctx, args) {
    const voucher = await findVoucher(ctx, ctx.store, args.code);
    if (!voucher || !["gift", "service"].includes(voucher.kind) || ["void", "frozen"].includes(voucher.status)) Ops.stop("gift_invalid", null, "code");
    const purchase = voucher.purchase_id ? await ctx.store.get("purchases", voucher.purchase_id) : null;
    const detail = (purchase && purchase.detail) || {};
    const state = await voucherState(ctx, ctx.store, voucher);
    const isVisit = voucher.kind === "service" && (voucher.uses_left > 0 || !voucher.balance_cents);
    return {
      from: (detail.from && detail.from.name) || null, to: (voucher.recipient && voucher.recipient.name) || null, message: voucher.message, sign: detail.sign || null,
      design: voucher.design, service: isVisit ? thingName(ctx, voucher.service_id) || (voucher.item && voucher.item.name) || null : null,
      serviceId: isVisit ? bookableId(ctx, voucher.service_id) : null, balanceCents: voucher.balance_cents, usesLeft: voucher.uses_left, expiresAt: voucher.expires_at, shown: (await Ops.voucherCode(ctx, voucher)).shown,
      works: state.works, left: state.left, why: state.why
    };
  }

  /* What is on a card, for whoever holds the code. */
  async function giftCheck(ctx, args) {
    const voucher = await findVoucher(ctx, ctx.store, args.code);
    if (!voucher || ["void", "frozen"].includes(voucher.status)) Ops.stop("gift_invalid", null, "code");
    const state = await voucherState(ctx, ctx.store, voucher);
    const isFor = voucher.uses_left > 0 || voucher.kind !== "gift";
    return {
      kind: voucher.kind, balanceCents: voucher.balance_cents, service: isFor ? (voucher.item && voucher.item.name) || thingName(ctx, voucher.service_id) : null,
      serviceId: isFor ? bookableId(ctx, voucher.service_id) : null, usesLeft: voucher.uses_left, expiresAt: voucher.expires_at, works: state.works, left: state.left, why: state.why
    };
  }

  /* What was agreed is kept with the purchase, in case the shop changes the pack or the plan later. */
  function packDetail(pack, vehicle) {
    return { packId: pack.id, pack: { serviceId: pack.serviceId, count: pack.count, expiresDays: pack.expiresDays, asCode: pack.asCode }, vehicle };
  }

  function planDetail(plan, vehicle) {
    return {
      planId: plan.id, vehicle,
      plan: { id: plan.id, name: plan.name, serviceId: plan.serviceId, perPeriod: plan.perPeriod, perDay: plan.perDay, asCode: plan.asCode, interval: plan.interval, priceCents: plan.priceCents }
    };
  }

  /* Visits at the customer's place are only sold where the shop goes. Asked before any money, by the rules of the engine
     for a booking there: a van without days of its own goes everywhere. */
  function checkArea(ctx, serviceIds, postal) {
    const config = ctx.config;
    for (const service of serviceIds.map((id) => known(ctx, "services", id)).filter(Boolean)) {
      const vans = config.resources.filter((one) => one.kind === "van" && one.kind === service.resourceKind &&
        (!service.resources || service.resources.includes(one.id)) && (!one.services || one.services.includes(service.id)));
      if (!(config.zones || []).length || vans.every((van) => !van.zoneDays)) continue;
      if (!postal) Ops.stop("bad_request", "Enter your ZIP code so we can check that we come to you.", "postal");
      const zone = engine().zoneFor(config, postal);
      const goes = (van) => !van.zoneDays || (zone !== null && Object.values(van.zoneDays).some((zones) => zones.includes(zone)));
      if (!vans.some(goes)) Ops.stop("out_of_area", null, "postal");
    }
  }

  async function packStart(ctx, args) {
    const pack = known(ctx, "packs", args.packId);
    const contact = buyerOf(ctx, args.client, "client");
    const vehicle = await carOf(ctx, args.vehicle);
    return sell(ctx, args, {
      request: { kind: "pack", packId: args.packId, tipCents: args.tipCents || 0, code: args.code || null, giftCode: args.giftCode || null }, contact,
      check: () => checkArea(ctx, [pack && pack.serviceId], args.postal),
      detail: () => packDetail(pack, vehicle)
    });
  }

  async function planStart(ctx, args) {
    const plan = known(ctx, "plans", args.planId);
    const contact = buyerOf(ctx, args.client, "client");
    if (!contact.email) Ops.stop("bad_request", "Please give an email address. We use it for your bills and to sign you in.", "client.email");
    const vehicle = await carOf(ctx, args.vehicle);
    return sell(ctx, args, {
      request: { kind: "plan", planId: args.planId, tipCents: args.tipCents || 0, code: args.code || null, giftCode: args.giftCode || null }, contact,
      check: () => {
        checkArea(ctx, [plan && plan.serviceId], args.postal);
        return checkOnePlan(ctx, plan);
      },
      detail: () => planDetail(plan, vehicle)
    });
  }

  /* The same plan twice is a mistake, except for a pass: that can be for a second car. Someone who is not signed in is
     not told, because that would say what the owner of that email has. The shop sees both. */
  async function checkOnePlan(ctx, plan) {
    const self = signedIn(ctx);
    if (!self || !plan || plan.asCode) return;
    const running = await plansOf(ctx, ctx.store, self.id);
    if (running.some((one) => one.planId === plan.id && one.status !== "stopping")) Ops.stop("conflict", "You already have this plan. You can see it in your account.", "planId");
  }

  async function codeStart(ctx, args) {
    const contact = buyerOf(ctx, args.client, "client");
    const vehicle = await carOf(ctx, args.vehicle);
    return sell(ctx, args, {
      request: { kind: "code", lines: args.lines, tipCents: args.tipCents || 0, code: args.code || null, giftCode: args.giftCode || null }, contact,
      check: () => checkArea(ctx, args.lines.map((line) => line.id), args.postal),
      detail: (quote) => ({ lines: quote.lines, vehicle })
    });
  }

  async function purchaseByToken(ctx, token) {
    const purchase = await Ops.byToken(ctx, ctx.store, "purchase", token);
    if (!purchase) Ops.stop("not_found", "This link does not work. Please open it again from the message we sent.");
    return purchase;
  }

  /* When it was paid, for a plan its newest bill. With nothing to pay by card it was theirs the moment it was made. */
  function paidAt(purchase, payments) {
    const paid = payments.filter((row) => row.kind === purchase.kind && row.status === "succeeded" && row.failure_code !== "undo");
    if (paid.length) return Math.max(...paid.map((row) => row.settled_at || row.created_at));
    const wasTheirs = ["paid", "refunded"].includes(purchase.status) || !!(purchase.detail && purchase.detail.cancelledAt);
    return wasTheirs ? purchase.created_at : null;
  }

  async function purchaseGet(ctx, args) {
    const purchase = await purchaseByToken(ctx, args.token);
    const payments = await Ops.pay.forSubject(ctx.store, { purchase_id: purchase.id });
    const vouchers = await ctx.store.find("vouchers", { purchase_id: purchase.id }, { order: "created_at" });
    const away = goesToSomeone(purchase);
    const out = {
      purchase: Object.assign(Ops.view.purchase(purchase, "public", { config: ctx.config, payments }), { paidAt: paidAt(purchase, payments) }),
      vouchers: [], plan: null, canCancel: false,
      // What the buyer drew on a gift card, so that the page that prints it can show it. In this answer and gift.open only.
      sign: (purchase.kind === "gift" && purchase.detail && purchase.detail.sign) || null
    };
    const queue = vouchers.length && root.CoreOps.line ? ((await ctx.store.get("shops", ctx.shopId)) || {}).live_queue || null : null;
    for (const voucher of vouchers) out.vouchers.push(away ? sentGiftView(ctx, voucher) : await ownVoucherView(ctx, voucher, queue));
    if (purchase.kind === "plan") {
      const membership = (await ctx.store.find("memberships", { purchase_id: purchase.id }, { limit: 1 }))[0];
      const plan = membership ? await planState(ctx, ctx.store, membership) : null;
      if (plan) out.plan = { name: plan.name, status: plan.status, works: plan.works, why: plan.why, periodEnd: plan.periodEnd, endsAt: plan.endsAt };
    }
    out.canCancel = (await whyNotCancel(ctx, ctx.store, purchase)) === null;
    return Object.assign(out, await otherSide(ctx, purchase));
  }

  /* The buyer of a gift for someone else: that it was sent, and four characters to tell it from another one. Not
     whether it was used either: that is between the shop and the person who has it. */
  function sentGiftView(ctx, voucher) {
    return {
      kind: voucher.kind, hint: voucher.code_hint, serviceId: voucher.service_id, serviceName: thingName(ctx, voucher.service_id), design: voucher.design,
      code: null, shown: null, qr: null, balanceCents: null, usesLeft: null, item: null, status: null, place: null,
      lastUsedAt: null, usedToday: null, delivered: voucher.delivered_at !== null, deliveredAt: voucher.delivered_at, deliverAt: voucher.deliver_at, expiresAt: voucher.expires_at
    };
  }

  async function ownVoucherView(ctx, voucher, queue) {
    const code = await Ops.voucherCode(ctx, voucher);
    const state = await voucherState(ctx, ctx.store, voucher);
    const place = queue && root.CoreOps.line.place ? await root.CoreOps.line.place(ctx, queue, voucher.id) : null;
    const isCounted = voucher.uses_left !== null || voucher.kind === "pass"; // money has no number of uses
    return Object.assign(Ops.view.voucher(voucher, "public", { config: ctx.config, code }), {
      // For a pass that is opened on another phone: "Washed today at 10:40".
      lastUsedAt: voucher.last_used_at, usedToday: isCounted ? await usesToday(ctx, ctx.store, voucher) : null,
      qr: code.code, design: voucher.design, what: state.what, left: state.left, works: state.works, why: state.why, place: place || null, delivered: null
    });
  }

  /* ---- a full refund of prepaid codes nobody used ---- */

  /* The sentence that says why not, or null. */
  async function whyNotCancel(ctx, store, purchase) {
    if (purchase.kind !== "code") return "This can not be canceled here. Please ask the shop.";
    if (!ctx.config.passes || ctx.config.passes.selfRefund !== true) return "Please ask the shop about a refund.";
    if (purchase.status === "refunded") return "This was refunded already.";
    if (purchase.status !== "paid") return "There is nothing to refund here.";
    const vouchers = await store.find("vouchers", { purchase_id: purchase.id });
    const shop = root.CoreOps.line && root.CoreOps.line.place ? await store.get("shops", ctx.shopId) : null;
    for (const voucher of vouchers) {
      const moves = await store.find("voucher_moves", { voucher_id: voucher.id });
      const issued = moves.find((row) => row.reason === "issued");
      if (voucher.status !== "active" || !issued || moves.some((row) => row.reason === FREE_USE) || voucher.uses_left !== issued.delta_uses || voucher.balance_cents > 0) return "A part of this was used, so it can not be canceled here. Please ask the shop.";
      if (shop && shop.live_queue && (await root.CoreOps.line.place(ctx, shop.live_queue, voucher.id))) return "You are in line now. Please talk to the person at the counter.";
    }
    return null;
  }

  const GIVEN_UP = {
    gone: "Nothing was charged, and nothing is kept for you any more.",
    late: "This was not kept. What you paid goes back to you.",
    stands: "Your payment went through before this was given up, so your purchase stands.",
    bank: "Your bank is still looking at this payment, so it can not be stopped now. We will let you know when it is done.",
    refunded: "This was refunded already."
  };

  /* It never came about. A purchase its buyer cancelled after paying has the time of that in its detail. */
  function wasNeverPaid(purchase) {
    return purchase.status === "cancelled" && !(purchase.detail && purchase.detail.cancelledAt);
  }

  /* Somebody went back from the payment step. That is no cancellation: Ops.giveUp ends the purchase as if its minutes had
     run out, and the money, if it was faster, makes it stand. Null: it was paid once and its buyer cancelled it. */
  async function letGo(ctx, purchase) {
    const done = purchase.status === "pending" ? await Ops.giveUp(ctx, { purchase_id: purchase.id }) : { row: purchase, state: wasNeverPaid(purchase) ? "gone" : "stands" };
    const row = done.row;
    if (row.detail && row.detail.cancelledAt) return null;
    const isGone = done.state === "gone";
    const payments = await Ops.pay.forSubject(ctx.store, { purchase_id: row.id });
    const isLate = isGone && payments.some((payment) => payment.captured_cents > 0); // paid after its minutes ran out
    return {
      purchase: Ops.view.purchase(row, "public", { config: ctx.config, payments }), refundedCents: sum(payments, (payment) => payment.refunded_cents),
      giftReturnedCents: isGone ? (row.quote && row.quote.giftCents) || 0 : 0, message: GIVEN_UP[row.status === "refunded" ? "refunded" : isLate ? "late" : done.state]
    };
  }

  async function purchaseCancel(ctx, args) {
    const purchase = await purchaseByToken(ctx, args.token);
    // unpaid: pressed at the payment step. What was paid a second ago must not be cancelled by that.
    const gone = args.unpaid === true || purchase.status === "pending" || wasNeverPaid(purchase) ? await letGo(ctx, purchase) : null;
    if (gone) return gone;
    const started = await ctx.store.tx(async (tx) => {
      await tx.lock("purchase:" + purchase.id);
      const row = await tx.get("purchases", purchase.id);
      if (row.detail && row.detail.cancelledAt && ["cancelled", "refunded"].includes(row.status)) return row;   // pressed twice
      const vouchers = await tx.find("vouchers", { purchase_id: row.id }, { order: "id" });
      for (const voucher of vouchers) await lockVoucher(tx, voucher.id);
      const why = await whyNotCancel(ctx, tx, row);
      if (why) Ops.stop("not_allowed", why);
      // First the codes, then the money. The other way round, a code could be used while its refund is on the way.
      for (const seen of vouchers) {
        const voucher = await tx.get("vouchers", seen.id);
        await move(ctx, tx, voucher, { uses: -voucher.uses_left, reason: "cancelled", purchase_id: row.id });
        await tx.update("vouchers", voucher.id, { status: "void" });
      }
      return tx.update("purchases", row.id, { status: "cancelled", detail: Object.assign({}, row.detail, { cancelledAt: ctx.now() }) }, { status: "paid" });
    });
    return finishCancel(ctx, started);
  }

  /* The money part. Also run by the sweep, for a cancellation that stopped half way. */
  async function finishCancel(ctx, purchase) {
    let message = null;
    const payments = (await Ops.pay.forSubject(ctx.store, { purchase_id: purchase.id })).filter((row) => row.status === "succeeded" && row.mode !== "setup");
    for (const payment of payments) {
      const left = payment.captured_cents - payment.refunded_cents;
      if (left <= 0) continue;
      const done = await tryRefund(ctx, payment, left);
      if (done.refused) {
        await reopen(ctx, purchase);
        Ops.stop("not_ready", "The refund did not go through, so your codes still work. Please try again later or ask the shop.");
      }
      message = done.message || message;
    }
    // Paid with a gift card only, there is no payment whose refund would finish this.
    if (!payments.length) {
      await ctx.store.tx(async (tx) => {
        const row = await tx.update("purchases", purchase.id, { status: "refunded" }, { status: "cancelled" });
        if (row) await giveBack(ctx, tx, { purchase_id: purchase.id });
      });
    }
    const row = await ctx.store.get("purchases", purchase.id);
    const now = await Ops.pay.forSubject(ctx.store, { purchase_id: purchase.id });
    return {
      purchase: Ops.view.purchase(row, "public", { config: ctx.config, payments: now }),
      refundedCents: sum(now, (payment) => payment.refunded_cents), giftReturnedCents: (purchase.quote && purchase.quote.giftCents) || 0, message
    };
  }

  async function tryRefund(ctx, payment, cents) {
    try {
      const done = await Ops.pay.refund(ctx, payment.id, cents, "cancelled");
      return { refused: done.refund.status === "failed", message: done.message };
    } catch (err) {
      if (!err || !err.coreStop) throw err;
      // Pressed twice at the same moment: the other one is refunding it.
      const now = await ctx.store.get("payments", payment.id);
      return { refused: now.refunded_cents < now.captured_cents, message: null };
    }
  }

  async function reopen(ctx, purchase) {
    await ctx.store.tx(async (tx) => {
      await tx.lock("purchase:" + purchase.id);
      const row = await tx.get("purchases", purchase.id);
      const detail = Object.assign({}, row.detail);
      delete detail.cancelledAt;
      if (!(await tx.update("purchases", row.id, { status: "paid", detail }, { status: "cancelled" }))) return;
      for (const seen of await tx.find("vouchers", { purchase_id: row.id }, { order: "id" })) {
        const voucher = await lockVoucher(tx, seen.id);
        const moves = await tx.find("voucher_moves", { voucher_id: voucher.id });
        const uses = -sum(moves.filter((one) => ["cancelled", "reopened"].includes(one.reason)), (one) => one.delta_uses);
        if (uses <= 0) continue;
        await tx.update("vouchers", voucher.id, { status: "active" }, { status: "void" });
        await move(ctx, tx, await tx.get("vouchers", voucher.id), { uses, reason: "reopened", purchase_id: row.id });
      }
    });
  }

  // expectCents: what the page showed as due now.
  const BUY_ARGS = {
    client: "person?", vehicle: "vehicle?", tipCents: "cents:0:5000000?", code: "code?", giftCode: "code?", postal: "postal?", expectCents: "cents:0:5000000?", idem: "uuid"
  };

  Ops.register({
    "gift.start": {
      who: "public", limit: "start", writes: true, run: giftStart,
      args: {
        amountCents: "cents:0:5000000?", serviceId: "id?", "to?": { name: "name", email: "email?" }, "from?": "person", message: "text:300?",
        "sign?": [[["int:0:1000", 2], SIGN_POINTS], 40], deliverAt: "ms?", design: "id?", expectCents: "cents:0:5000000?", idem: "uuid"
      }
    },
    "gift.open": { who: "public", limit: "guess", args: { code: "code" }, run: giftOpen },
    "gift.check": { who: "public", limit: "guess", args: { code: "code" }, run: giftCheck },
    "pack.start": {
      who: "public", limit: "start", writes: true, run: packStart,
      args: Object.assign({ packId: "id" }, BUY_ARGS)
    },
    "plan.start": {
      who: "public", limit: "start", writes: true, run: planStart,
      args: Object.assign({ planId: "id" }, BUY_ARGS)
    },
    "code.start": {
      who: "public", limit: "start", writes: true, run: codeStart,
      args: Object.assign({ lines: "lines" }, BUY_ARGS)
    },
    "purchase.get": { who: "public", limit: "token", args: { token: "token" }, run: purchaseGet },
    "purchase.cancel": { who: "public", limit: "token", writes: true, args: { token: "token", unpaid: "bool?" }, run: purchaseCancel }
  });

  /* ---------- at the counter ---------- */

  /* Uses on the shop's day, less what was taken back. A pass is only ever used at the counter, a code online too. */
  async function usesToday(ctx, store, voucher) {
    const time = engine().time;
    const today = shopDay(ctx, ctx.now());
    const from = time.toMs(today, 0, ctx.config.tz);
    const to = time.toMs(time.addDays(today, 1), 0, ctx.config.tz);
    const moves = await store.find("voucher_moves", { voucher_id: voucher.id, created_at: { gte: from, lt: to } });
    return Math.max(0, -sum(moves.filter((row) => USES.includes(row.reason) || row.reason === FREE_USE), (row) => row.delta_uses));
  }

  /* One voucher in words: { what, left, works, why, usedToday, plan }. */
  async function voucherState(ctx, store, voucher) {
    const membership = voucher.membership_id ? await store.get("memberships", voucher.membership_id) : null;
    const plan = membership ? await planState(ctx, store, membership) : null;
    const usedToday = voucher.per_day ? await usesToday(ctx, store, voucher) : null;
    const why = whyNot(ctx, voucher) || (plan ? plan.why : null);
    return { what: whatIs(ctx, voucher), left: leftWords(ctx, voucher, plan), works: !why, why: why || null, usedToday, plan };
  }

  /* By its code, or by its id from the client's page, for someone whose phone is dead. A counter tablet has no client
     pages, so there it takes the code. */
  async function counterVoucher(ctx, store, args) {
    if (!args.code === !args.voucherId) Ops.stop("bad_request", "Please scan or type one code.", "code");
    if (args.voucherId) {
      if (ctx.auth.staff.role === "station") Ops.stop("not_allowed", "Please scan or type the code here.", "code");
      return voucherById(store, args.voucherId);
    }
    const voucher = await findVoucher(ctx, store, args.code);
    if (!voucher) Ops.stop("gift_invalid", "There is no card, code or pass like that. Please check it and try again.", "code");
    return voucher;
  }

  /* What staff see of a voucher. Never the code: they have it in front of them, or they should not. */
  async function staffVoucher(ctx, store, voucher) {
    const state = await voucherState(ctx, store, voucher);
    const purchase = voucher.purchase_id ? await store.get("purchases", voucher.purchase_id) : null;
    return Object.assign(Ops.view.voucher(voucher, "staff", { config: ctx.config }), {
      what: state.what, left: state.left, works: state.works, why: state.why, usedToday: state.usedToday,
      boughtBy: purchase && purchase.contact ? purchase.contact.name || null : null, boughtAt: purchase ? purchase.created_at : null,
      plan: state.plan ? { name: state.plan.name, status: state.plan.status, periodEnd: state.plan.periodEnd } : null
    });
  }

  /* What the person at the car needs to do it right: { preferences: [{ id, label }], car }. The choices are those the
     holder said yes to. The car is the one a plan is for, or the one a pack or a code was bought for, and when only its
     size was asked for, that. A counter tablet gets it too: it stands where the car is. */
  async function atTheCar(ctx, voucher) {
    const client = voucher.client_id ? await ctx.store.get("clients", voucher.client_id) : null;
    const prefs = (client && client.prefs) || {};
    return {
      preferences: (ctx.config.preferences || []).filter((choice) => prefs[choice.id] === true).map((choice) => ({ id: choice.id, label: choice.label })),
      car: carView(ctx, await carFor(ctx, voucher))
    };
  }

  async function carFor(ctx, voucher) {
    // A plan can be moved to another car, so what was typed when it was bought does not count for it.
    const membership = voucher.membership_id ? await ctx.store.get("memberships", voucher.membership_id) : null;
    if (membership) return membership.vehicle_id ? ctx.store.get("vehicles", membership.vehicle_id) : null;
    const purchase = voucher.purchase_id ? await ctx.store.get("purchases", voucher.purchase_id) : null;
    const typed = (purchase && purchase.detail && purchase.detail.vehicle) || null;
    if (typed) return typed.id ? ctx.store.get("vehicles", typed.id) : typed;
    const priced = voucher.item && Array.isArray(voucher.item.variants) ? voucher.item.variants.find((one) => one.id === "size") : null;
    return priced && priced.choice ? { size: priced.choice } : null;
  }

  function carView(ctx, car) {
    if (!car) return null;
    const out = {};
    for (const name of ["year", "make", "model", "color", "plate", "size"]) out[name] = car[name] || null;
    const sizes = known(ctx, "variants", "size");
    const size = sizes ? sizes.choices.find((choice) => choice.id === out.size) : null;
    out.sizeName = size ? size.name : null;
    return Object.values(out).some(Boolean) ? out : null;
  }

  async function voucherLook(ctx, args) {
    const voucher = await counterVoucher(ctx, ctx.store, args);
    const view = await staffVoucher(ctx, ctx.store, voucher);
    return Object.assign({ voucher: view, left: view.works ? view.left : view.why }, await atTheCar(ctx, voucher));
  }

  /* The row id of a move made with an idem, so that the same request can be known again: the ledger has no idem column. */
  async function moveId(ctx, voucherId, idem) {
    if (!idem) return null;
    const hash = await ctx.hash(["move", voucherId, idem].join("|"));
    return "vm_" + hash.slice(0, 20).replace(/[0189]/g, (digit) => "wxyz"["0189".indexOf(digit)]);
  }

  async function voucherRedeem(ctx, args) {
    if (args.bookingId && args.orderId) Ops.stop("bad_request", "Please pick one bill, not two.", "orderId");
    const seen = await counterVoucher(ctx, ctx.store, args);
    const id = await moveId(ctx, seen.id, args.idem);
    const done = await ctx.store.tx(async (tx) => {
      const bill = args.bookingId || args.orderId || null;
      if (bill) await tx.lock("money:" + bill);
      const voucher = await lockVoucher(tx, seen.id);
      const before = id ? await tx.get("voucher_moves", id) : null;
      if (before) return redeemedBefore(ctx, tx, before, args);
      const why = (await voucherState(ctx, tx, voucher)).why;
      if (why) Ops.stop(voucher.status === "used" ? "gift_empty" : "not_allowed", why, "code");
      await refuseDouble(ctx, tx, voucher);
      const out = bill ? await redeemOnBill(ctx, tx, voucher, args, id) : await redeemLoose(ctx, tx, voucher, args, id);
      out.entry = args.lane ? await joinLine(ctx, tx, voucher, args.lane) : null;
      return out;
    });
    const voucher = await ctx.store.get("vouchers", seen.id);
    const view = await staffVoucher(ctx, ctx.store, voucher);
    return Object.assign({
      voucher: view, uses: done.uses, cents: done.cents, entry: done.entry, payment: done.payment ? Ops.view.payment(done.payment, "staff") : null, again: done.again === true,
      left: usedWords(ctx, done) + " " + leftAfter(voucher, view)
    }, await atTheCar(ctx, voucher));
  }

  const SENT_BEFORE = "This was already sent with different details. Please start again.";

  /* The same press of the button again: what it did then, and nothing more. */
  async function redeemedBefore(ctx, tx, row, args) {
    const cents = Math.max(0, -row.delta_cents);
    // A visit that paid a bill is two rows, and the uses are on the other one (see the top of this file).
    const near = await tx.find("voucher_moves", { voucher_id: row.voucher_id, reason: COUNTER.worth, created_at: row.created_at, booking_id: row.booking_id, order_id: row.order_id });
    const uses = Math.max(0, -row.delta_uses) || -sum(near, (one) => one.delta_uses);
    const same = row.booking_id === (args.bookingId || null) && row.order_id === (args.orderId || null) && (!args.uses || args.uses >= uses) && (!args.amountCents || args.amountCents >= cents);
    if (!same || (args.amountCents && !cents)) Ops.stop("conflict", SENT_BEFORE, "idem");
    return { cents, uses, entry: null, payment: null, again: true };
  }

  function usedWords(ctx, done) {
    if (done.cents > 0) return money(ctx, done.cents) + " taken.";
    return usesWords(ctx, done.uses) + " taken.";
  }

  function leftAfter(voucher, view) {
    if (voucher.kind !== "pass") return view.left;
    const today = Math.max(0, (voucher.per_day || 1) - view.usedToday);
    const inPeriod = voucher.uses_left === null ? "" : " " + view.left;
    return (today ? plural(today, "more visit", "more visits") + " today." : "That is all for today.") + inPeriod;
  }

  /* A scanner that beeps twice, or a finger that taps twice. Two real uses in a row are one request with uses: 2. */
  async function refuseDouble(ctx, tx, voucher) {
    const last = await tx.find("voucher_moves", { voucher_id: voucher.id, reason: COUNTER.out, created_at: { gt: ctx.now() - DOUBLE_SCAN } }, { limit: 1 });
    if (last.length) Ops.stop("conflict", "This code was used a few seconds ago. Look at what is left before using it again.", "code");
  }

  /* Uses or money taken at the counter with no bill in the system. */
  async function redeemLoose(ctx, tx, voucher, args, id) {
    if (args.amountCents) {
      if (args.uses) Ops.stop("bad_request", "Please take uses or money, not both.", "uses");
      if (voucher.balance_cents < args.amountCents) {
        Ops.stop(voucher.balance_cents ? "gift_empty" : "bad_request", voucher.balance_cents ? "Only " + money(ctx, voucher.balance_cents) + " is left on this card." : "This code holds uses, not money.", "amountCents");
      }
      const row = await move(ctx, tx, voucher, { id, cents: -args.amountCents, reason: COUNTER.out });
      await tx.update("vouchers", row.id, { last_used_at: ctx.now() });
      return { cents: args.amountCents, uses: 0, payment: null };
    }
    const isPass = voucher.kind === "pass";
    if (!isPass && !voucher.uses_left) Ops.stop("bad_request", "Say how much to take. " + money(ctx, voucher.balance_cents) + " is left on this card.", "amountCents");
    const uses = args.uses || 1;
    if (voucher.per_day) {
      const today = await usesToday(ctx, tx, voucher);
      if (today + uses > voucher.per_day) {
        Ops.stop("not_allowed", today ? "This pass was already used today. It works again tomorrow." : "This pass is good for " + plural(voucher.per_day, "visit", "visits") + " a day.", "code");
      }
    }
    if (voucher.uses_left !== null && voucher.uses_left < uses) Ops.stop("gift_empty", "Only " + usesWords(ctx, voucher.uses_left) + " left on this code.", "uses");
    const row = await move(ctx, tx, voucher, { id, uses: -uses, reason: COUNTER.out });
    await tx.update("vouchers", row.id, { last_used_at: ctx.now() });
    // A shop with a line takes no bookings: this is how it knows that somebody came.
    if (voucher.client_id && voucher.kind !== "gift") await tx.update("clients", voucher.client_id, { last_visit_at: ctx.now() });
    return { cents: 0, uses, payment: null };
  }

  /* Toward a booking or an order: never more than is due, with a payment row, so the bill knows about it. */
  async function redeemOnBill(ctx, tx, voucher, args, id) {
    const ids = args.bookingId ? { booking_id: args.bookingId } : { order_id: args.orderId };
    const subject = subjectOf(ids);
    const field = args.bookingId ? "bookingId" : "orderId";
    const row = await tx.get(subject.table, subject.id);
    if (!row) Ops.stop("not_found", "There is no " + (args.bookingId ? "booking" : "order") + " with that number.", field);
    if (["cancelled", "expired", "no_show", "pending"].includes(row.status)) Ops.stop("not_allowed", "That " + (args.bookingId ? "booking" : "order") + " is not open, so nothing can be paid on it.", field);
    const due = engine().due(row, await tx.find("payments", ids)).dueCents;
    if (due <= 0) Ops.stop("not_allowed", "Nothing is due on that any more.", field);
    const spent = await spend(ctx, tx, Object.assign({ id, voucher_id: voucher.id, uses: args.uses, maxCents: Math.min(due, args.amountCents || due) }, ids));
    const payment = await Ops.pay.record(ctx, tx, Object.assign({ kind: "balance", mode: "gift", amountCents: spent.cents, voucher_id: spent.voucher_id }, ids));
    return { cents: spent.cents, uses: spent.uses, payment };
  }

  /* ---- one more, for one that went wrong ---- */

  /* What was used on this code in the last two days, the newest first: { key, count }. A visit counts from the time it
     began, so one that is still to come has not gone wrong yet, and one that was cancelled was never used. */
  async function usedLately(ctx, tx, moves) {
    const uses = new Map();
    for (const row of moves.filter((one) => USES.includes(one.reason) && one.delta_uses)) {
      const key = row.booking_id || row.order_id || row.id;
      const one = uses.get(key) || { key, count: 0, at: row.created_at, bookingId: row.booking_id, orderId: row.order_id };
      one.count -= row.delta_uses;
      uses.set(key, one);
    }
    const out = [];
    for (const one of uses.values()) {
      if (one.count <= 0) continue;
      const booking = one.bookingId ? await tx.get("bookings", one.bookingId) : null;
      const order = one.orderId ? await tx.get("orders", one.orderId) : null;
      if (booking && !["confirmed", "arrived", "done"].includes(booking.status)) continue;
      if (order && ["pending", "expired", "cancelled"].includes(order.status)) continue;
      const at = booking ? booking.start_at : one.at;
      if (at <= ctx.now() && at > ctx.now() - RAINCHECK) out.push(Object.assign(one, { at }));
    }
    return out.sort((a, b) => b.at - a.at);
  }

  /* It rained an hour later, or the machine stopped. The row in the ledger has an id made from the use it is for, so
     there can only be one for each, whoever presses. */
  async function voucherRaincheck(ctx, args) {
    const seen = await counterVoucher(ctx, ctx.store, args);
    const hash = await ctx.hash("raincheck|" + args.idem);
    await ctx.store.tx(async (tx) => {
      const voucher = await lockVoucher(tx, seen.id);
      const before = (await tx.find("audit", { action: "voucher.raincheck", created_at: { gte: ctx.now() - RAINCHECK } })).find((row) => row.detail.idem === hash);
      if (before) {
        if (before.target !== voucher.id || before.detail.reason !== args.reason) Ops.stop("conflict", SENT_BEFORE, "idem");
        return;
      }
      if (voucher.status === "void" || voucher.status === "frozen" || isOver(voucher, ctx.now())) Ops.stop("not_allowed", whyNot(ctx, voucher), "code");
      const plan = (await voucherState(ctx, tx, voucher)).plan;
      if (plan && plan.why) Ops.stop("not_allowed", plan.why, "code");
      const moves = await tx.find("voucher_moves", { voucher_id: voucher.id });
      const lately = await usedLately(ctx, tx, moves);
      if (!lately.length) Ops.stop("not_allowed", "This code was not used in the last 48 hours, so there is nothing to give again.", "code");
      const given = new Set(moves.map((row) => row.id));
      let id = null;
      for (const use of lately) {
        for (let n = 0; n < use.count && !id; n += 1) {
          const next = await moveId(ctx, voucher.id, "raincheck|" + use.key + "|" + n);
          if (!given.has(next)) id = next;
        }
      }
      if (!id) Ops.stop("not_allowed", "There was one more for that already.", "code");
      await move(ctx, tx, voucher, { id, uses: 1, reason: FREE_USE });
      await Ops.audit(ctx, tx, "voucher.raincheck", voucher.id, { reason: args.reason, move: id, idem: hash });
    });
    const voucher = await ctx.store.get("vouchers", seen.id);
    const view = await staffVoucher(ctx, ctx.store, voucher);
    return { voucher: view, left: "One more given. " + leftAfter(voucher, view) };
  }

  async function joinLine(ctx, tx, voucher, lane) {
    const line = root.CoreOps.line;
    const lanes = (ctx.config.queue && ctx.config.queue.lanes) || [];
    if (!line || !line.add || !lanes.some((one) => one.id === lane)) Ops.stop("bad_request", "There is no lane by that name.", "lane");
    const name = String((voucher.recipient && voucher.recipient.name) || "").trim().split(/\s+/)[0];
    const itemId = voucher.item && known(ctx, "items", voucher.item.id) ? voucher.item.id : null;
    return line.add(ctx, tx, { lane, itemId, label: name || "Code ending in " + voucher.code_hint, voucherId: voucher.id, note: null });
  }

  /* ---- a pack, prepaid codes or a plan sold at the counter ---- */

  function saleRequest(args) {
    const picked = [args.packId, args.planId, args.lines && args.lines.length].filter(Boolean);
    if (picked.length !== 1) Ops.stop("bad_request", "Please pick one thing to sell: a pack, a plan or prepaid codes.", "packId");
    if (args.packId) return { kind: "pack", packId: args.packId };
    return args.planId ? { kind: "plan", planId: args.planId } : { kind: "code", lines: args.lines };
  }

  /* An erased or joined record is an empty row. Nothing may be hung on it again. */
  async function pickedClient(store, id) {
    const row = await store.get("clients", id);
    if (!row || (!row.name && !row.email && !row.phone)) Ops.stop("not_found", "There is no client with that number.", "clientId");
    return row;
  }

  /* Someone from the client book, or a new person as typed. */
  async function counterBuyer(ctx, args) {
    if (!args.clientId === !args.client) Ops.stop("bad_request", "Please say who it is for.", "client");
    if (!args.clientId) return personOf(args.client);
    const row = await pickedClient(ctx.store, args.clientId);
    return { name: row.name, email: row.email, phone: row.phone };
  }

  function saleDetail(ctx, request, quote) {
    if (request.kind === "pack") return packDetail(known(ctx, "packs", request.packId), null);
    return request.kind === "plan" ? planDetail(known(ctx, "plans", request.planId), null) : { lines: quote.lines };
  }

  /* Paid at the counter it is theirs at once. With a link it waits for the payment, like one bought on the site. */
  async function purchaseNew(ctx, args) {
    const request = saleRequest(args);
    const isLink = args.pay === "link";
    if (request.kind === "plan" && !isLink) Ops.stop("not_allowed", "A plan is paid from a card, so send a link for it.", "pay");
    const before = await Ops.idem(ctx, ctx.store, "purchases", args.idem, args);
    if (before.row) return sold(ctx, before.row);
    const contact = await counterBuyer(ctx, args);
    if (request.kind === "plan" && !contact.email) Ops.stop("bad_request", "A plan needs an email address, for the bills.", "client.email");
    if (isLink && !contact.email && !contact.phone) Ops.stop("bad_request", "To send a link we need an email address or a phone number.", "client.email");
    const quote = engine().quote(ctx.config, request, { nowMs: ctx.now() });
    if (!quote.ok) return quote;
    const made = await ctx.store.tx(async (tx) => {
      const client = args.clientId ? await pickedClient(tx, args.clientId) : await Ops.client(ctx, tx, contact, {});
      const id = ctx.id("pu");
      const token = await Ops.token(ctx, "purchase", { id, link_v: 1 });
      const row = await tx.insert("purchases", {
        id, kind: request.kind, client_id: client.id, contact, detail: saleDetail(ctx, request, quote), quote: isLink ? quote : Object.assign({}, quote, { dueNowCents: 0 }),
        link_v: 1, token_hash: token.hash, hold_until: isLink ? ctx.now() + LINK_LIFE + HOUR : null, idem: before.hash, idem_args: before.argsHash
      });
      if (row.kind === "plan") await tx.insert("memberships", { client_id: client.id, plan_id: request.planId, purchase_id: id });
      if (isLink) {
        const link = await Ops.pay.link(ctx, tx, { kind: row.kind, amountCents: quote.totalCents, client, purchase_id: id });
        await Ops.say(ctx, tx, "payment_link", { payment_id: link.payment.id, purchase_id: id, client_id: client.id }, {
          to: contact, once: "payment_link:" + link.payment.id, data: { cents: quote.totalCents, reason: row.kind }
        });
        return row;
      }
      await Ops.pay.record(ctx, tx, { kind: row.kind, mode: args.pay, amountCents: quote.totalCents, purchase_id: id, client });
      await deliver(ctx, tx, row, null, null);
      return tx.get("purchases", id);
    });
    return sold(ctx, made);
  }

  /* The answer to the person at the counter: the link to show or send, or the codes to hand over. */
  async function sold(ctx, purchase) {
    const payments = await Ops.pay.forSubject(ctx.store, { purchase_id: purchase.id });
    const open = payments.find((row) => row.status === "open" && row.due_at > ctx.now());
    const link = purchase.status === "pending" && open ? Ops.link(ctx, "pay", (await Ops.token(ctx, "pay", open)).token) : null;
    const handed = await handOver(ctx, purchase);
    return {
      purchase: Ops.view.purchase(purchase, "staff", { config: ctx.config, payments }), quote: purchase.quote, link,
      sentTo: link || handed.emailed ? Ops.maskEmail(purchase.contact.email) || Ops.maskPhone(purchase.contact.phone) : null,
      emailed: handed.emailed, vouchers: handed.vouchers
    };
  }

  /* What came of a sale, for staff. A code is shown to hand it over, when it was not emailed to anyone. A repeat of the
     request a few minutes later is the same press of the button; after that the code is only on the card. */
  async function handOver(ctx, purchase) {
    const emailed = purchase.status === "paid" && (goesToSomeone(purchase) || !!(purchase.contact && purchase.contact.email));
    const vouchers = [];
    for (const voucher of await ctx.store.find("vouchers", { purchase_id: purchase.id }, { order: "created_at" })) {
      const isFresh = ctx.now() - voucher.created_at < 10 * MINUTE && voucher.link_v === 1;
      const code = !emailed && isFresh ? await Ops.voucherCode(ctx, voucher) : null;
      vouchers.push(Object.assign(await staffVoucher(ctx, ctx.store, voucher), { shown: code ? code.shown : null, qr: code ? code.code : null }));
    }
    return { emailed, vouchers };
  }

  /* ---- who has a plan ---- */

  const RUNNING = ["active", "past_due", "stopping"];

  async function planLine(ctx, membership) {
    const state = await planState(ctx, ctx.store, membership, ctx.now());
    const client = await ctx.store.get("clients", membership.client_id);
    const car = membership.vehicle_id ? await ctx.store.get("vehicles", membership.vehicle_id) : null;
    const pass = (await ctx.store.find("vouchers", { membership_id: membership.id }, { limit: 1 }))[0] || null;
    const next = known(ctx, "plans", membership.next_plan_id || membership.plan_id);
    const ends = membership.ends_at !== null;
    return {
      id: membership.id, clientId: membership.client_id, clientName: client ? client.name : null, planId: state.planId, name: state.name, nextPlanId: state.nextPlanId,
      status: ends && membership.status === "active" ? "stopping" : membership.status, works: state.works, why: state.why,
      nextBillAt: ends || !RUNNING.includes(membership.status) ? null : membership.period_end, nextBillCents: ends || !next ? null : next.priceCents,
      endsAt: membership.ends_at, perPeriod: state.perPeriod, left: pass ? pass.uses_left : state.works ? state.periodLeft : 0, perDay: state.perDay,
      usedToday: pass ? await usesToday(ctx, ctx.store, pass) : state.dayLeft === undefined ? 0 : state.perDay - state.dayLeft,
      vehicle: Ops.view.vehicle(car, "staff"), voucherId: pass ? pass.id : null, hint: pass ? pass.code_hint : null, startedAt: membership.created_at
    };
  }

  async function planList(ctx, args) {
    const rows = await ctx.store.find("memberships", { status: args.status ? args.status : { in: RUNNING } }, { order: "-created_at", limit: PLANS_MOST + 1 });
    const shown = [];
    for (const row of rows.slice(0, PLANS_MOST)) shown.push(await planLine(ctx, row));
    return { rows: shown, more: rows.length > PLANS_MOST };
  }

  /* ---------- for the owner ---------- */

  /* A free visit, or one taken back. Taken from what ends first, and never more than there is. */
  async function creditAdjust(ctx, args) {
    if (!args.delta) Ops.stop("bad_request", "Say how many visits to add or take back.", "delta");
    if (!thingName(ctx, args.serviceId)) Ops.stop("bad_request", "Please pick a service.", "serviceId");
    const ref = "adjust:" + (await ctx.hash(args.idem));
    await ctx.store.tx(async (tx) => {
      await pickedClient(tx, args.clientId);
      await lockCredits(tx, args.clientId);
      const before = (await tx.find("credits", { ref }, { limit: 1 }))[0];
      if (before) {
        const all = (await tx.find("credits", { client_id: before.client_id })).filter((row) => String(row.ref).startsWith(ref));
        if (before.client_id !== args.clientId || before.service_id !== args.serviceId || sum(all, (row) => row.delta) !== args.delta) Ops.stop("conflict", SENT_BEFORE, "idem");
        return;
      }
      const lots = args.delta > 0
        ? [{ service_id: args.serviceId, purchase_id: null, membership_id: null, expires_at: null, left: 0 }]
        : (await clientLots(ctx, tx, args.clientId, args.serviceId)).filter((lot) => lot.membership_id === null && lot.left > 0);
      const there = sum(lots, (lot) => lot.left);
      if (args.delta < 0 && there < -args.delta) Ops.stop("not_allowed", there ? "They have only " + plural(there, "visit", "visits") + " left." : "They have no visits left to take back.", "delta");
      let left = Math.abs(args.delta);
      let number = 0;
      for (const lot of lots) {
        const part = args.delta > 0 ? left : Math.min(left, lot.left);
        if (part <= 0) continue;
        await tx.insert("credits", {
          client_id: args.clientId, service_id: args.serviceId, purchase_id: lot.purchase_id, expires_at: lot.expires_at,
          delta: args.delta > 0 ? part : -part, reason: args.reason, ref: number ? ref + ":" + number : ref
        });
        number += 1;
        left -= part;
      }
      await Ops.audit(ctx, tx, "credit.adjusted", args.clientId, { service_id: args.serviceId, delta: args.delta, reason: args.reason });
    });
    const credits = await creditsOf(ctx, ctx.store, args.clientId);
    return { credits, left: sum(credits.filter((row) => row.serviceId === args.serviceId), (row) => row.left) };
  }

  async function planById(ctx, id) {
    const membership = await ctx.store.get("memberships", id);
    if (!membership) Ops.stop("not_found", "There is no plan with that number.", "id");
    if (!RUNNING.includes(membership.status)) Ops.stop("not_allowed", membership.status === "ended" ? "This plan has ended already." : "This plan was never paid for, so there is nothing running.");
    return membership;
  }

  /* The payment service first: a plan that says it is ending must never be billed again. */
  async function planStop(ctx, args) {
    const membership = await planById(ctx, args.id);
    if (membership.ends_at === null) {
      if (!membership.sample) await stopBills(ctx, membership);
      await ctx.store.tx(async (tx) => {
        const row = await tx.get("memberships", membership.id);
        const patch = { ends_at: row.period_end || ctx.now(), next_plan_id: null };
        if (row.status === "active") patch.status = "stopping";
        const saved = await tx.update("memberships", row.id, patch, { status: ["active", "past_due"], ends_at: null });
        if (saved) await Ops.audit(ctx, tx, "plan.stopped", row.id, { ends_at: patch.ends_at });
      });
    }
    const plan = await planLine(ctx, await ctx.store.get("memberships", membership.id));
    return { plan, message: "The plan ends on " + dayWords(ctx, plan.endsAt) + "." + (membership.status === "past_due" ? " The last bill is still unpaid." : " Nothing more is charged.") };
  }

  async function stopBills(ctx, membership) {
    try {
      await Ops.pay.unsubscribe(ctx, membership.subscription_id, { atPeriodEnd: true });
    } catch (err) {
      if (!err || err.code !== "gateway") throw err;
      ctx.log({ level: "warn", op: "admin.plan.stop", code: err.code, message: "gateway status " + (err.status || 0) });
      Ops.stop("not_ready", "We could not reach the payment service, so the plan goes on. Please try again in a minute.");
    }
  }

  /* A card is changed by its owner, in their account. So what goes out is a link that signs them in there, only ever to
     the address in the client book, and nobody at the shop gets to see it. */
  async function planCardLink(ctx, args) {
    const membership = await planById(ctx, args.id);
    const client = await ctx.store.get("clients", membership.client_id);
    if (!client || !client.email) Ops.stop("not_allowed", "There is no email address for this client. Add one first.");
    const sessionId = ctx.id("ss");
    const made = await Ops.token(ctx, "sign_in", { id: sessionId });
    await ctx.store.tx(async (tx) => {
      await tx.lock("sign_in:" + client.id);
      const last = await tx.find("sessions", { kind: "sign_in", subject_id: client.id, created_at: { gt: ctx.now() - MINUTE } }, { limit: 1 });
      if (last.length) Ops.stop("conflict", "A link went out less than a minute ago. Please wait for it to arrive.");
      await tx.insert("sessions", { id: sessionId, kind: "sign_in", subject_id: client.id, token_hash: made.hash, expires_at: ctx.now() + SIGN_IN_LIFE });
      await Ops.say(ctx, tx, "sign_in", { session_id: sessionId }, { to: { email: client.email } });
    });
    const out = { sentTo: Ops.maskEmail(client.email), message: "We sent them a link to their account. It works for 15 minutes. There they can use a different card for the plan." };
    // A demo sends no email, so the page shows the link instead.
    if (ctx.demo === true) out.demoLink = Ops.link(ctx, "account", made.token);
    return out;
  }

  async function voucherById(store, id) {
    const voucher = await store.get("vouchers", id);
    if (!voucher) Ops.stop("not_found", "There is no gift card or code with that number.", "id");
    return voucher;
  }

  /* The newest first. q: the last four characters of a code, or a name. */
  async function voucherList(ctx, args) {
    const q = (args.q || "").trim();
    const where = args.kind ? { kind: args.kind } : {};
    let rows;
    if (q) {
      const byHint = await ctx.store.find("vouchers", Object.assign({ code_hint: q.replace(/[^a-z0-9]/gi, "").slice(-4).toUpperCase() }, where));
      const text = q.toLowerCase();
      // Names are in a json column, which a store can not search. 2000 cards back is far enough to look.
      const recent = await ctx.store.find("vouchers", where, { order: "-created_at", limit: 2000 });
      const byName = recent.filter((row) => String((row.recipient && row.recipient.name) || "").toLowerCase().includes(text));
      const all = new Map(byHint.filter(() => q.length === 4 || /[-\s]/.test(q)).concat(byName).map((row) => [row.id, row]));
      rows = Array.from(all.values()).sort((a, b) => b.created_at - a.created_at);
    } else rows = await ctx.store.find("vouchers", where, { order: "-created_at", limit: LIST_MOST + 1 });
    const shown = [];
    for (const row of rows.slice(0, LIST_MOST)) shown.push(await staffVoucher(ctx, ctx.store, row));
    return { rows: shown, more: rows.length > LIST_MOST };
  }

  /* What the shop gives is priced like any other gift card, but the shop may go below its own smallest amount. */
  function issueQuote(ctx, args) {
    const gift = ctx.config.gift || { maxCents: 50000 };
    // The engine knows gifts of services. An item stands in their place, so that it is checked and priced the same way.
    const things = args.itemId ? ctx.config.items || [] : ctx.config.services || [];
    const index = args.itemId ? Object.assign({}, ctx.config.index, { services: ctx.config.index.items }) : ctx.config.index;
    const config = Object.assign({}, ctx.config, { index, gift: Object.assign({}, gift, { minCents: 1, services: things.map((one) => one.id) }) });
    const thing = args.serviceId || args.itemId;
    const request = thing ? { kind: "gift", serviceId: thing } : { kind: "gift", amountCents: args.amountCents };
    if (args.pay !== "none" || thing || args.amountCents >= 50) {
      const quote = engine().quote(config, request, { nowMs: ctx.now() });
      if (!quote.ok) return args.itemId && quote.error.field === "serviceId" ? Ops.fail(quote.error.code, quote.error.message, "itemId") : quote;
      return args.pay === "none" ? freeQuote(quote) : Object.assign(quote, { dueNowCents: 0 });
    }
    return Ops.fail("bad_request", "A gift card starts at 50 cents.", "amountCents");
  }

  function freeQuote(quote) {
    return Object.assign(quote, {
      discountCents: quote.subtotalCents, discountLabel: "Given by the shop", totalCents: 0, dueNowCents: 0,
      policy: Object.assign({}, quote.policy, { sentences: { now: "Nothing to pay.", later: "", cancel: "" } })
    });
  }

  async function voucherIssue(ctx, args) {
    const picked = [args.amountCents !== undefined && args.amountCents !== null, !!args.serviceId, !!args.itemId].filter(Boolean);
    if (picked.length !== 1) Ops.stop("bad_request", "Please choose an amount, a service or an item.", "amountCents");
    const before = await Ops.idem(ctx, ctx.store, "purchases", args.idem, args);
    if (before.row) return issued(ctx, before.row);
    if (args.expiresAt && args.expiresAt <= ctx.now()) Ops.stop("bad_request", "Please pick an end date that is still ahead.", "expiresAt");
    const quote = issueQuote(ctx, args);
    if (!quote.ok) return quote;
    const purchase = await ctx.store.tx(async (tx) => {
      const buyer = args.client || args.to;
      const client = buyer.email || buyer.phone ? await Ops.client(ctx, tx, buyer, {}) : null;
      const contact = personOf(buyer);
      const id = ctx.id("pu");
      const token = await Ops.token(ctx, "purchase", { id, link_v: 1 });
      const row = await tx.insert("purchases", {
        id, kind: "gift", client_id: client ? client.id : null, contact, quote, link_v: 1, token_hash: token.hash, idem: before.hash, idem_args: before.argsHash,
        detail: {
          amountCents: args.serviceId || args.itemId ? null : args.amountCents, serviceId: args.serviceId || null, message: args.message || null, design: null, deliverAt: null,
          to: Object.assign({ name: args.to.name, email: args.to.email || null }, args.to.lang ? { lang: args.to.lang } : {}), from: args.client ? { name: args.client.name, email: args.client.email || null } : { name: ctx.config.name, email: null },
          expiresAt: args.expiresAt || null, byShop: true, itemId: args.itemId || null
        }
      });
      if (args.pay !== "none") await Ops.pay.record(ctx, tx, { kind: "gift", mode: args.pay, amountCents: quote.totalCents, purchase_id: id, client });
      await deliver(ctx, tx, row, null, null);
      return tx.get("purchases", id);
    });
    return issued(ctx, purchase);
  }

  async function issued(ctx, purchase) {
    const handed = await handOver(ctx, purchase);
    const voucher = handed.vouchers[0];
    return Object.assign({ voucher, emailed: handed.emailed, shown: voucher.shown, qr: voucher.qr }, await otherSide(ctx, purchase));
  }

  async function voucherAdjust(ctx, args) {
    const cents = args.amountCents || 0;
    const uses = args.uses || 0;
    if (!cents === !uses) Ops.stop("bad_request", "Say how much to add or take off: money or uses.", "amountCents");
    const id = await moveId(ctx, args.id, args.idem);
    await ctx.store.tx(async (tx) => {
      await voucherById(tx, args.id);
      const voucher = await lockVoucher(tx, args.id);
      const before = id ? await tx.get("voucher_moves", id) : null;
      if (before && (before.delta_cents !== cents || before.delta_uses !== uses || before.reason !== args.reason)) Ops.stop("conflict", SENT_BEFORE, "idem");
      if (before) return;
      if (!["active", "used"].includes(voucher.status)) Ops.stop("not_allowed", whyNot(ctx, voucher));
      if (uses && voucher.uses_left === null) Ops.stop("not_allowed", voucher.kind === "pass" ? "This pass has no number of uses to change." : "This card holds money, not uses.", "uses");
      if (cents && ["code", "pass"].includes(voucher.kind)) Ops.stop("not_allowed", "This code holds uses, not money.", "amountCents");
      if (voucher.balance_cents + cents < 0) Ops.stop("not_allowed", "Only " + money(ctx, voucher.balance_cents) + " is on this card. It can not go below zero.", "amountCents");
      if (uses && voucher.uses_left + uses < 0) Ops.stop("not_allowed", "Only " + plural(voucher.uses_left, "use is", "uses are") + " on this code. It can not go below zero.", "uses");
      await move(ctx, tx, voucher, { id, cents, uses, reason: args.reason });
    });
    return { voucher: await staffVoucher(ctx, ctx.store, await voucherById(ctx.store, args.id)) };
  }

  async function voucherVoid(ctx, args) {
    await ctx.store.tx(async (tx) => {
      await voucherById(tx, args.id);
      const voucher = await lockVoucher(tx, args.id);
      if (voucher.status === "void") return;
      // The value leaves the ledger too, so that what the shop owes on gift cards is right.
      await move(ctx, tx, voucher, { cents: -voucher.balance_cents, uses: -(voucher.uses_left || 0), reason: "voided:" + args.reason });
      await tx.update("vouchers", voucher.id, { status: "void" });
    });
    return { voucher: await staffVoucher(ctx, ctx.store, await voucherById(ctx.store, args.id)) };
  }

  /* Only ever to the first recipient, so that the button can not be used to send a card to someone else. */
  async function voucherResend(ctx, args) {
    const sentTo = await ctx.store.tx(async (tx) => {
      await voucherById(tx, args.id);
      let voucher = await lockVoucher(tx, args.id);
      const why = whyNot(ctx, voucher);
      if (why) Ops.stop("not_allowed", why);
      const purchase = voucher.purchase_id ? await tx.get("purchases", voucher.purchase_id) : null;
      const away = purchase ? goesToSomeone(purchase) : false;
      const email = away ? voucher.recipient && voucher.recipient.email : purchase && purchase.contact ? purchase.contact.email : null;
      const waits = away && voucher.delivered_at === null;
      if (!args.newCode && waits) Ops.stop("not_allowed", "This has not gone out yet. It will be sent on " + dayWords(ctx, voucher.deliver_at) + ".");
      if (!email) Ops.stop("not_allowed", "There is no email address on this card.");
      if (args.newCode) {
        const link_v = voucher.link_v + 1;
        const code = await Ops.voucherCode(ctx, { id: voucher.id, link_v });
        voucher = await tx.update("vouchers", voucher.id, { link_v, code_hash: code.hash, code_hint: code.hint }, { link_v: voucher.link_v });
      }
      // A new code for a card that goes out later is simply the one that will be sent.
      if (!waits) {
        await Ops.say(ctx, tx, away ? "gift_delivery" : "code_ready", { voucher_id: voucher.id, purchase_id: voucher.purchase_id }, {
          to: { email }, once: ["resend", voucher.id, voucher.link_v, Math.floor(ctx.now() / MINUTE)].join(":")
        });
      }
      return waits ? null : email;
    });
    return { voucher: await staffVoucher(ctx, ctx.store, await voucherById(ctx.store, args.id)), sentTo: Ops.maskEmail(sentTo) };
  }

  Ops.register({
    "admin.voucher.look": { who: "staff", station: true, args: { code: "code?", voucherId: "id?" }, run: voucherLook },
    "admin.voucher.redeem": {
      who: "staff", station: true, writes: true, run: voucherRedeem,
      args: { code: "code?", voucherId: "id?", uses: "int:1:50?", amountCents: "cents:1:5000000?", bookingId: "id?", orderId: "id?", lane: "id?", idem: "uuid?" }
    },
    "admin.voucher.raincheck": {
      who: "staff", station: true, writes: true, run: voucherRaincheck, args: { code: "code?", voucherId: "id?", reason: "enum:rain|again", idem: "uuid" }
    },
    "admin.purchase.new": {
      who: "staff", writes: true, run: purchaseNew,
      args: { packId: "id?", planId: "id?", "lines?": "lines", clientId: "id?", client: "person?", pay: "enum:cash|reader|link", idem: "uuid" }
    },
    "admin.plans": { who: "staff", args: { status: "enum:incomplete|active|past_due|stopping|ended?" }, run: planList },
    "admin.credit.adjust": {
      who: "owner", writes: true, run: creditAdjust,
      args: { clientId: "id", serviceId: "id", delta: "int:-100:100", reason: "enum:goodwill|correction|other", idem: "uuid" }
    },
    "admin.plan.stop": { who: "owner", writes: true, args: { id: "id" }, run: planStop },
    "admin.plan.cardLink": { who: "owner", writes: true, args: { id: "id" }, run: planCardLink },
    "admin.vouchers": { who: "owner", args: { q: "text:80?", kind: "enum:gift|service|code|pass?" }, run: voucherList },
    "admin.voucher.issue": {
      who: "owner", writes: true, run: voucherIssue,
      args: {
        amountCents: "cents:1:5000000?", serviceId: "id?", itemId: "id?", to: "person", client: "person?", message: "text:300?", expiresAt: "ms?", pay: "enum:none|cash|reader", idem: "uuid"
      }
    },
    "admin.voucher.adjust": {
      who: "owner", writes: true, args: { id: "id", amountCents: "cents:-5000000:5000000?", uses: "int:-1000:1000?", reason: REASONS, idem: "uuid?" }, run: voucherAdjust
    },
    "admin.voucher.void": { who: "owner", writes: true, args: { id: "id", reason: REASONS }, run: voucherVoid },
    "admin.voucher.resend": { who: "owner", writes: true, args: { id: "id", newCode: "bool?" }, run: voucherResend }
  });

  /* ---------- the sweep ---------- */

  async function each(ctx, where, rows, fn) {
    let count = 0;
    for (const row of rows) {
      try {
        if (await fn(row)) count += 1;
      } catch (err) {
        ctx.log({ where: "ops-extras." + where, code: (err && err.code) || null, message: String((err && err.message) || err) });
      }
    }
    return count;
  }

  /* Gift cards whose day has come. One that was cancelled before its day is not sent. */
  async function sweepGifts(ctx) {
    const due = await ctx.store.find("vouchers", { deliver_at: { lte: ctx.now() }, delivered_at: null, status: "active" }, { order: "deliver_at", limit: 200 });
    return each(ctx, "gifts", due, (voucher) => ctx.store.tx((tx) => sendGift(ctx, tx, voucher)));
  }

  /* A buyer cancelled unused codes and the page or the server stopped before the refund was asked for. */
  async function sweepCancelled(ctx) {
    const rows = await ctx.store.find("purchases", { kind: "code", status: "cancelled", updated_at: { gte: ctx.now() - 2 * DAY, lte: ctx.now() - 5 * MINUTE } }, { limit: 200 });
    return each(ctx, "cancelled", rows.filter((row) => row.detail && row.detail.cancelledAt && !row.sample), async (purchase) => {
      await finishCancel(ctx, purchase);
      return true;
    });
  }

  Ops.onSweep("extras.cancelled", 26, sweepCancelled);
  Ops.onSweep("extras.gifts", 60, sweepGifts);

  /* ---------- what the other files use ---------- */

  /* Pack credits by service, the soonest to end first. */
  async function creditsOf(ctx, store, clientId) {
    return (await clientLots(ctx, store, clientId)).filter((lot) => lot.membership_id === null && lot.left > 0).map((lot) => ({
      serviceId: lot.service_id, name: thingName(ctx, lot.service_id), left: lot.left, expiresAt: lot.expires_at, purchaseId: lot.purchase_id
    }));
  }

  Object.assign(Ops.value, {
    facts, take, giveBack, spend, takeBack, putBack, freeze,
    credits: creditsOf, plans: (ctx, store, clientId) => plansOf(ctx, store, clientId), voucherState
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
