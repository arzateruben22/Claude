/* The owner console: orders. The queue on a phone, the three columns of a kitchen tablet, one order opened, an order
   taken at the counter or by phone, and what is sold out. Loaded by console.js the first time one of these is opened.

   Screens   orders, kitchen (what orders becomes from 1024 px up), order/<id>, orders-day/<date>, take-order, sold-out.
   at.hand   take-order { name, phone, email } from a client's page.

   Money: only the slip moves any, and what is on it is the core's own answer. */
(function (root) {
  "use strict";

  const MINUTE = 60000;
  const REST = 700;               // a button inside a ticket takes no tap for this long after its words change, like the slab
  const NEXT = { received: "making", making: "ready", ready: "picked_up" };
  const BACK = { making: "received", ready: "making" };
  const TABS = [["received", "New"], ["making", "Making"], ["ready", "Ready"], ["later", "Later"]];
  const NONE = { received: "No new orders.", making: "Nothing is being made.", ready: "Nothing is waiting to be picked up.", later: "Nothing is ordered for later today." };

  function list(value) { return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]; }
  function given(value) { return value !== undefined && value !== null; }
  function upper(text) { return String(text || "").charAt(0).toUpperCase() + String(text || "").slice(1); }

  /* scan.js hears the hand scanner on every screen, once it is there. A shop with orders needs it for gift cards. */
  if (!root.CoreConsole.readCode) {
    const tag = root.document.createElement("script");
    tag.src = new URL("scan.js", root.document.currentScript ? root.document.currentScript.src : new URL("../core/console/orders.js", root.document.baseURI)).href;
    root.document.head.appendChild(tag);
  }

  // ---------------------------------------------------------- words

  /* "12:20": on a ticket nobody needs to be told that it is not the night. */
  function clock(at, ms) { return at.label(ms, "time").replace(/\s?[AP]M$/i, ""); }

  function who(order) { return order.name || (order.contact && order.contact.name) || "Counter"; }

  function firstOf(at, order) { return at.first(who(order)); }

  /* What everybody calls it: 41, or "Kofi's order" in a shop that gives no numbers. */
  function called(at, order) {
    if (given(order.number)) return String(order.number);
    const name = firstOf(at, order);
    return upper(name) + (/s$/i.test(name) ? "’" : "’s") + " order";
  }

  function titled(at, order) { return (given(order.number) ? "Order " : "") + called(at, order); }

  function long(minutes) {
    if (minutes < 60) return minutes + " min";
    const left = minutes % 60;
    return Math.floor(minutes / 60) + " hr" + (left ? " " + left + " min" : "");
  }

  /* -> [words, is it late] */
  function dueWords(at, order) {
    if (order.status === "cancelled") return ["Canceled " + clock(at, order.cancelledAt)];
    if (order.status === "picked_up") return ["Picked up " + clock(at, order.doneAt)];
    if (order.status === "ready") return ["Ready since " + clock(at, order.readyAt)];
    if (!order.pickupAt) return [""];
    const late = Math.floor((at.now() - order.pickupAt) / MINUTE);
    return late >= 1 ? ["Due " + clock(at, order.pickupAt) + ", " + long(late) + " late", true] : ["Due " + clock(at, order.pickupAt)];
  }

  function emailOf(order) { return (order.contact && order.contact.email) || null; }

  function linesOf(at, order) {
    const el = at.ui.el;
    return el("ul.k-lines", list(order.lines).map(function (line) {
      return el("li", el("span.k-lines__qty", line.qty), el("span.k-lines__what", line.name,
        line.text ? el("span.k-lines__how", line.text) : null, line.note ? el("span.k-lines__note", "They wrote: " + line.note) : null));
    }));
  }

  function noteOf(at, order) { return order.note ? at.ui.el("p.is-strong.k-ticket__note", "They wrote: " + order.note) : null; }

  function shortLines(order) {
    return list(order.lines).map(function (line) { return line.qty + " " + line.name; }).join(", ");
  }

  // ---------------------------------------------------------- one step

  /* The next thing to do with an order, for the slab and for the button inside a kitchen ticket. */
  function stepOf(at, order, short) {
    const name = called(at, order);
    const to = NEXT[order.status];
    if (!to) return null;
    if (to === "picked_up" && order.due > 0) return { say: "Take " + at.exact(order.due) + (short ? "" : " for " + name), open: function () { paySlip(at, order, true); } };
    const words = { making: ["Start " + name, "Starting"], ready: [name + " is ready", emailOf(order) ? "Telling " + firstOf(at, order) : "Marking it"], picked_up: [short ? "Picked up" : name + " picked up", "Handing it over"] }[to];
    return { say: words[0], doing: words[1], do: function () { return move(at, order, to); } };
  }

  async function move(at, order, to) {
    const got = await at.ask("order.status", { id: order.id, status: to });
    if (!got.ok) return got;
    const name = called(at, order);
    const back = function (word) { return { word: word, do: function () { return at.ask("order.status", { id: order.id, status: order.status }); } }; };
    if (to === "ready" && emailOf(order) && order.status === "making") at.said(name + " is ready. " + firstOf(at, order) + " gets the email in 20 seconds.", back("Stop it"));
    else at.said(name + { received: " is back under New.", making: order.status === "ready" ? " is back in Making." : " is started.", ready: order.status === "picked_up" ? " is back under Ready." : " is ready.", picked_up: " is picked up." }[to], back("Undo"));
    return got;
  }

  function otherRows(at, order, inside) {
    const name = called(at, order);
    const phone = order.contact && order.contact.phone;
    const isOpen = !!NEXT[order.status];
    const isMade = ["received", "making"].includes(order.status);
    return [
      BACK[order.status] ? { key: "back", say: "Put " + name + " back", note: order.status === "ready" ? "Into Making." : "Under New.", do: function () { return move(at, order, BACK[order.status]); } } : null,
      isMade && order.pickupAt ? { key: "late", say: name + " will be late", open: function () { later(at, order); } } : null,
      isOpen && order.due > 0 && order.status !== "ready" ? { key: "pay", say: "Take " + at.exact(order.due) + " for " + name + " now", open: function () { paySlip(at, order, false); } } : null,
      isOpen && order.due > 0 && at.shop.gift ? { key: "gift", say: "Pay with a gift card", go: ["scan", null, { hand: { orderId: order.id } }] } : null,
      inside ? null : { key: "open", say: "Open " + name, go: ["order", order.id] },
      phone ? { key: "call", say: "Call " + firstOf(at, order), note: phone, href: "tel:" + String(phone).replace(/[^\d+]/g, "") } : null,
      { key: "print", say: "Print the ticket", open: function () { at.print(ticketPaper(at, order)); } },
      at.isOwner && isOpen ? { key: "cancel", say: "Cancel " + name, open: function () { cancelSlip(at, order); } } : null
    ].filter(Boolean);
  }

  async function later(at, order) {
    const mail = emailOf(order);
    const minutes = await at.minutes({ head: called(at, order) + " will be late", say: "How many minutes? " + (mail ? firstOf(at, order) + " gets the new time by email." : "There is no email on this order, so nobody is told."), minutes: [5, 10, 15, 20] });
    if (!minutes) return;
    // `from` is the time this person saw: a second tap can't add the minutes twice.
    const got = await at.ask("order.time", { id: order.id, minutes: minutes, from: order.pickupAt });
    if (!got.ok) { at.said(got.error.message, { alert: true }); at.again(true); return; }
    at.said(called(at, order) + " is now due " + clock(at, got.order.pickupAt) + "." + (mail ? " " + firstOf(at, order) + " gets an email." : ""));
    at.again(true);
  }

  /* 72 mm wide, black on white, no logo. */
  function ticketPaper(at, order) {
    const el = at.ui.el;
    return el("div.k-paper",
      el("p.k-paper__number", called(at, order)), el("p", who(order)), el("p.is-strong", dueWords(at, order)[0].replace(/,.*$/, "")),
      el("ul", list(order.lines).map(function (line) { return el("li", el("b", line.qty + "  "), line.name, line.text ? el("p.k-paper__how", line.text) : null, line.note ? el("p.k-paper__how", "They wrote: " + line.note) : null); })),
      order.note ? el("p.k-paper__how", "They wrote: " + order.note) : null, order.due > 0 ? el("p.is-strong", "Not paid, " + at.exact(order.due)) : null);
  }

  // ---------------------------------------------------------- money: both ways to be paid at the counter, on one slip

  function cashPart(at, cents, state, slip, ui) {
    const notes = [1000, 2000, 5000, 10000].map(function (note) { return Math.ceil(cents / note) * note; }).concat([Math.ceil(cents / 500) * 500]);
    const picks = [cents].concat(Array.from(new Set(notes)).filter(function (value) { return value > cents; }).sort(function (a, b) { return a - b; }).slice(0, 4));
    const got = given(state.given) ? state.given : cents;
    return ui.el("div.k-cash", ui.el("p.k-soft", { id: "k-cash" }, "Cash given"),
      ui.el("div.k-wordrow", { role: "group", "aria-labelledby": "k-cash" }, picks.map(function (value) { return ui.button({ say: value % 100 ? at.exact(value) : at.money(value), on: got === value, key: "cash-" + value, open: function () { state.given = value; again(slip, "cash-" + value); } }); })),
      ui.el(got > cents ? "p.k-change" : "p.k-soft", { role: "status" }, got > cents ? "Give back " + at.exact(got - cents) : "No change to give back."));
  }

  /* Draws the slip again and leaves the keyboard on the button that was pressed. */
  function again(slip, key) {
    slip.redraw();
    const node = root.document.querySelector(".k-slip [data-key='" + key + "']");
    if (node) node.focus();
  }

  /* ways: [["reader", "Card reader"], ["cash", "Cash"], ...]. state.how is the chosen one. */
  function howPart(at, ways, cents) {
    return function (state, slip, ui) {
      state.how = state.how || ways[0][0];
      return [
        ui.el("div.k-btns.k-ways", { role: "group", "aria-label": "How are they paying?" }, ways.map(function (way) {
          return ui.button({ say: way[1], on: state.how === way[0], key: "way-" + way[0], open: function () { state.how = way[0]; again(slip, "way-" + way[0]); } });
        })),
        state.how === "cash" ? cashPart(at, cents, state, slip, ui) : null,
        state.how === "reader" ? ui.p("Take " + at.exact(cents) + " on your reader first. This screen can’t see the reader, so only tap when it says approved.") : null
      ];
    };
  }

  function takenWords(at, how, cents) { return how === "cash" ? "I have " + at.exact(cents) + " in cash" : "The reader took " + at.exact(cents); }

  /* An order nobody has paid for. hands: it is handed over with the same tap. */
  function paySlip(at, order, hands) {
    const id = order.id;
    return at.slip(async function (what) {
      const got = await at.ask("order.get", { id: id });
      if (!got.ok) return got;
      const now = got.order;
      const cents = given(what.cents) ? what.cents : now.due;
      if (!(cents > 0)) return { ok: false, error: { message: titled(at, now) + " is already paid." } };
      const to = hands ? "picked_up" : now.status;
      const mail = emailOf(now);
      return {
        head: titled(at, now) + ", not paid yet", cents: cents, op: "order.status",
        args: function (state) { return { id: id, status: to, pay: state.how }; },
        draw: howPart(at, [["reader", "Card reader"], ["cash", "Cash"]], cents),
        rows: [["For", shortLines(now)], ["Receipt", mail ? "By email to " + mail : "No email, so no receipt goes out."], hands ? "The order is handed over with the same tap." : null],
        button: function (state) { return takenWords(at, state.how || "reader", cents); }, doing: "Writing it down",
        look: async function () { const seen = await at.ask("order.get", { id: id }); return !!seen.ok && !seen.order.due; },
        done: function (answer, state) { return { say: "Paid. " + at.exact(cents) + (state.how === "cash" ? " in cash, " : " on the reader, ") + at.label(at.now(), "time") + ".", more: hands ? called(at, now) + " is picked up." : null }; }
      };
    });
  }

  /* What can still go back on a payment. A gift card's part goes back on the card, so it isn't in the amount. */
  function leftOn(payment) {
    if (!["succeeded", "authorized"].includes(payment.status) || payment.mode === "setup") return 0;
    return Math.max(0, (payment.capturedCents || payment.amountCents || 0) - (payment.refundedCents || 0));
  }

  function cancelSlip(at, order) {
    const id = order.id;
    return at.slip(async function (what) {
      const got = await at.ask("order.get", { id: id });
      if (!got.ok) return got;
      const now = got.order;
      const name = called(at, now);
      const isOnCard = function (payment) { return !["gift", "credit"].includes(payment.mode); };
      const sum = function (rows) { return rows.reduce(function (total, payment) { return total + leftOn(payment); }, 0); };
      const cents = given(what.cents) ? what.cents : sum(list(got.payments).filter(isOnCard));
      const gift = sum(list(got.payments).filter(function (payment) { return !isOnCard(payment); }));
      const hand = sum(list(got.payments).filter(function (payment) { return payment.mode === "cash"; }));
      let box = null;
      return {
        head: "Cancel " + (given(now.number) ? "order " + now.number : name) + (cents ? ". Goes back" : ""), cents: cents || null, expect: cents, op: "order.cancel",
        args: function () { const reason = box.read(); return reason === undefined ? null : { id: id, refund: true, reason: reason || undefined }; },
        rows: [["For", shortLines(now)], now.status !== "received" ? "The kitchen has started this one." : null, cents ? ["To", list(got.payments).filter(function (one) { return leftOn(one) && isOnCard(one); }).map(function (one) { return payWords(one) + ", " + at.exact(leftOn(one)); })] : "Nothing was paid, so nothing goes back.",
          hand ? "Hand back the cash. This only writes it down." : null, gift ? at.exact(gift) + " goes back on the gift card." : null, ["Told", emailOf(now) ? firstOf(at, now) + " gets an email." : "Nobody. There is no email on this order."]],
        draw: function (state, slip, ui) { box = ui.box({ name: "why-cancel", label: "Why?", help: emailOf(now) ? firstOf(at, now) + " reads it in the email. You can leave it empty." : "For your own books. You can leave it empty.", max: 200 }); return box; },
        free: !cents, back: cents ? "Go back, change nothing" : "Go back, keep the order",
        button: "Cancel " + name + (cents ? " and return " + at.exact(cents) : ""), doing: "Canceling",
        look: async function () { const seen = await at.ask("order.get", { id: id }); return !!seen.ok && seen.order.status === "cancelled"; },
        done: function (answer) { delete at.keep.typed["why-cancel"]; return { say: upper(name) + " is canceled.", more: answer.refundedCents ? at.exact(answer.refundedCents) + " went back." : null }; }
      };
    });
  }

  function payWords(payment) {
    if (payment.card && payment.card.last4) return upper(payment.card.brand) + " ending " + payment.card.last4;
    return { cash: "Cash", reader: "Card reader", gift: "Gift card", credit: "Session", link: "Pay link" }[payment.mode] || "Card";
  }

  // ---------------------------------------------------------- the bell: two notes, made here

  const bell = { audio: null };

  /* A browser plays no sound before somebody has touched the page. That touch is "Turn on the bell". */
  function bellRings(at) { return !!at.prefs.bell && !!bell.audio && bell.audio.state === "running"; }

  function ring() {
    const audio = bell.audio;
    if (!audio || audio.state !== "running") return;
    [[880, 0], [660, 0.28]].forEach(function (note) {
      const tone = audio.createOscillator();
      const loud = audio.createGain();
      const from = audio.currentTime + note[1];
      tone.frequency.value = note[0];
      loud.gain.setValueAtTime(0.0001, from);
      loud.gain.exponentialRampToValueAtTime(0.4, from + 0.02);
      loud.gain.exponentialRampToValueAtTime(0.0001, from + 0.7);
      tone.connect(loud).connect(audio.destination);
      tone.start(from);
      tone.stop(from + 0.75);
    });
    bell.rang = (bell.rang || 0) + 1;
  }

  function bellWord(at) {
    if (bellRings(at) || !(root.AudioContext || root.webkitAudioContext)) return null;
    return { key: "bell", say: "Turn on the bell", open: async function () {
      const Audio_ = root.AudioContext || root.webkitAudioContext;
      bell.audio = bell.audio || new Audio_();
      try { await bell.audio.resume(); } catch (err) { /* the word stays, for another try */ }
      at.setPref("bell", true);
      ring();
      if (bellRings(at)) at.said("New orders ring like that. Turn it off under This phone.");
      at.redraw();
    } };
  }

  /* Something came in from elsewhere. One ring, however many orders. */
  function news(at, old, data) {
    const known = new Set([].concat.apply([], TABS.map(function (tab) { return list(old[tab[0]]); }).concat([list(old.done), list(old.cancelled)])).map(function (order) { return order.id; }));
    const fresh = list(data.received).concat(list(data.later)).filter(function (order) { return !known.has(order.id); });
    if (fresh.length && at.prefs.bell) ring();
  }

  // ---------------------------------------------------------- taking orders, slower, or not at all

  function lineWords(at, data) {
    const line = data.queue;
    if (line.paused) return "Not taking orders" + (line.until ? " until " + clock(at, line.until) : "") + ".";
    if (line.addMinutes) return "Taking orders, " + line.addMinutes + " minutes longer.";
    if (!data.readyAt) return "Not open for orders now.";
    return "Taking orders, " + long(Math.max(1, Math.round((data.readyAt - at.now()) / MINUTE))) + " wait.";
  }

  function normal(at) { return at.ask("queue.pause", { on: false, addMinutes: 0 }); }

  function pauseSheet(at, data) {
    const typed = at.keep.typed = at.keep.typed || {};
    if (!given(typed["why-slow"]) && data.queue.reason) typed["why-slow"] = data.queue.reason;
    const change = function (args) { return async function () { const reason = String(typed["why-slow"] || "").trim(); const got = await at.ask("queue.pause", reason ? Object.assign({ reason: reason }, args) : args); if (got.ok) delete typed["why-slow"]; return got; }; };
    at.sheet({
      head: "Slow down or stop", body: at.ui.box({ name: "why-slow", label: "Why?", help: "Customers read this word for word while orders are stopped. Leave it empty and the site gives no reason.", max: 200 }),
      rows: [
        { key: "10", say: "Every order takes 10 minutes longer", do: change({ on: false, addMinutes: 10 }) },
        { key: "20", say: "20 minutes longer", do: change({ on: false, addMinutes: 20 }) },
        { key: "15", say: "Stop for 15 minutes", do: change({ on: true, minutes: 15 }) },
        { key: "stop", say: "Stop until I say", do: change({ on: true }) },
        data.queue.paused || data.queue.addMinutes ? { key: "normal", say: "Back to normal", do: function () { delete typed["why-slow"]; return normal(at); } } : null
      ], close: "Go back"
    });
  }

  /* The next number for somebody at the counter, big enough to hold up. */
  async function giveNumber(at) {
    const got = await at.ask("order.number", {});
    if (got.ok) at.sheet({ head: "Next in line. Give them this number.", big: true, body: at.ui.el("p.k-huge", got.number), rows: [{ key: "more", say: "Give out another one", do: function () { return giveNumber(at); } }], close: "Done" });
    return got;
  }

  function takesOrders(at) { return list(at.shop.items).some(function (item) { return !item.hidden || item.sell !== false; }); }

  function headWords(at, data) {
    return [
      takesOrders(at) ? { key: "take", say: "Take an order", go: ["take-order"] } : null,
      at.shop.order && given(at.shop.order.firstNumber) ? { key: "number", say: "Give out the next number", do: function () { return giveNumber(at); } } : null,
      { key: "slow", say: "Slow down or stop", open: function () { pauseSheet(at, data); } }, bellWord(at)
    ].filter(Boolean);
  }

  function wordRow(at, words) { return at.ui.el("div.k-wordrow.k-orderwords", words.map(function (one) { return at.ui.word(one); })); }

  /* Slower or stopped is the one thing about the queue that must not be forgotten. */
  function calmLine(at, data) {
    if (!data.queue.paused && !data.queue.addMinutes) return null;
    return at.ui.el("div.k-first.k-slowed", at.ui.el("p", lineWords(at, data)), data.queue.reason ? at.ui.el("p.k-slowed__why", "Customers read: " + data.queue.reason) : null,
      at.ui.word({ key: "normal", say: data.queue.paused ? "Start again now" : "Back to normal", do: function () { return normal(at); } }));
  }

  // ---------------------------------------------------------- the queue

  async function loadOrders(at) {
    const mayAskDay = at.me.role !== "station" && list(at.shop.services).some(function (service) { return service.mode === "day" && !service.hidden; });
    const [orders, queue, stock, catalog, today] = await Promise.all([at.ask("orders", {}), at.ask("queue", {}), at.ask("stock", {}), at.core.catalog(), mayAskDay ? at.ask("today", {}) : null]);
    if (!orders.ok) return orders;
    if (!queue.ok) return queue;
    return Object.assign({}, orders, {
      queue: { paused: queue.paused, reason: queue.reason, until: queue.until, addMinutes: queue.addMinutes || 0 },
      out: stock.ok ? stock.items.filter(function (item) { return item.soldOut; }).length : null,
      readyAt: catalog.ok && catalog.line ? catalog.line.readyAt : null,
      catering: today && today.ok ? today.bookings.filter(function (row) { return row.mode === "day" && ["confirmed", "arrived", "done"].includes(row.status); }) : []
    });
  }

  /* The jobs of today and what the shop has to have ready, for a shop that also cooks for parties. */
  function dayLines(at, data) {
    const ui = at.ui;
    const prep = root.CoreConsole.prep(at.shop, data.catering, [].concat(data.later, data.received, data.making));
    if (!data.catering.length && !prep.length) return null;
    return ui.el("div.k-jobs", data.catering.map(function (row) {
      const guests = list(row.lines).reduce(function (sum, line) { return Math.max(sum, line.qty || 1); }, 1);
      return ui.el("p", ui.word({ key: "job-" + row.id, say: "Catering today: " + at.last(row.name) + ", " + guests + " guests, " + at.label(row.start, "time"), go: ["visit", row.id] }));
    }), prep.length ? ui.p("To prepare today: " + prep.map(function (part) { return part.name + " " + part.amount + (part.unit ? " " + part.unit : ""); }).join(", ")) : null);
  }

  function ticketTop(at, order, tag) {
    const el = at.ui.el;
    const due = dueWords(at, order);
    return el("div.k-ticket__top", el(tag + ".k-ticket__number", { class: given(order.number) ? null : "is-name" }, given(order.number) ? order.number : firstOf(at, order)), el("span.k-ticket__who", given(order.number) ? who(order) : null), el("span.k-ticket__due", { class: due[1] ? "is-alert" : null }, due[0]));
  }

  function unpaid(at, order) { return order.due > 0 && order.status !== "cancelled" ? at.ui.el("p.is-strong.k-ticket__note", "Not paid, " + at.exact(order.due)) : null; }

  /* A ticket on the phone: the whole of it is one button that makes it the slab's. */
  function ticket(at, order, isChosen) {
    const button = at.ui.act(at.ui.el("button.k-ticket__hit", { type: "button", "aria-pressed": String(isChosen), "data-key": "pick-" + order.id }, ticketTop(at, order, "span"), linesOf(at, order), noteOf(at, order), unpaid(at, order)),
      at.wide ? { go: ["order", order.id] } : { open: function () { at.keep.chosen = order.id; at.redraw(); } });
    return at.ui.el("li.k-ticket", { "data-row": order.id, class: isChosen ? "is-picked" : null }, button);
  }

  function doneRows(at, data) {
    const ui = at.ui;
    const row = function (order) { const due = dueWords(at, order); return { key: "over-" + order.id, name: called(at, order) + (given(order.number) ? " " + who(order) : ""), note: due[0], right: at.exact(order.quote.totalCents), go: ["order", order.id] }; };
    return ui.rows([
      data.done.length ? ui.fold({ key: "done", name: data.done.length + " picked up today", body: function () { return ui.rows(data.done.map(row)); } }) : null,
      data.cancelled.length ? ui.fold({ key: "cancelled", name: data.cancelled.length + " canceled today", body: function () { return ui.rows(data.cancelled.map(row)); } }) : null
    ].filter(Boolean));
  }

  function anotherDay(at) { return { key: "days", name: "Orders for another day", go: ["orders-day", at.core.time.addDays(at.today(), 1)] }; }

  function drawOrders(at, data) {
    const ui = at.ui;
    const el = ui.el;
    // On a desktop this is the column beside an opened order: it shows the tab that order is under.
    const open = at.wide ? at.openId : null;
    const from = open && TABS.find(function (tab) { return data[tab[0]].some(function (order) { return order.id === open; }); });
    if (from && at.keep.followed !== open + from[0]) { at.keep.followed = open + from[0]; at.keep.tab = from[0]; }
    const tab = at.keep.tab || "received";
    const orders = data[tab];
    const chosen = at.wide ? orders.find(function (order) { return order.id === open; }) : orders.find(function (order) { return order.id === at.keep.chosen; }) || orders[0];
    const step = chosen && !at.wide ? stepOf(at, chosen) : null;
    return {
      title: "Orders", class: "k-page--orders",
      body: [
        el("h1.k-hide", { tabindex: "-1" }, "Orders"),
        el("div.k-tabs", { role: "group", "aria-label": "Which orders" }, TABS.map(function (one) {
          return ui.act(el("button", { type: "button", "aria-pressed": String(one[0] === tab), "data-key": "tab-" + one[0] }, one[1] + " " + data[one[0]].length), { open: function () { at.keep.tab = one[0]; at.keep.chosen = null; at.redraw(); } });
        })),
        calmLine(at, data), at.wide ? null : wordRow(at, headWords(at, data)), dayLines(at, data),
        orders.length ? el("ul.k-tickets", orders.map(function (order) { return ticket(at, order, order === chosen); })) : ui.p(NONE[tab], "k-none"),
        ui.slabSpot(),
        tab === "ready" ? doneRows(at, data) : tab === "later" ? ui.rows([anotherDay(at)]) : null
      ],
      slab: step ? Object.assign(step, { otherHead: titled(at, chosen), other: otherRows(at, chosen) }) : { say: "Take an order", go: ["take-order"] },
      none: ui.p("Choose an order.")
    };
  }

  // ---------------------------------------------------------- the kitchen: three columns, a button in every ticket

  /* After any change of the words on the tickets no button in them takes a tap for a moment. The ticket that moves up
     into the place of a started one must not be started by the second half of a double tap. */
  function restsNow(at, sign) {
    if (at.keep.sign !== sign) { at.keep.sign = sign; at.keep.rest = Date.now() + REST; }
  }

  function kitchenButton(at, order) {
    const step = stepOf(at, order, order.status === "ready");
    const node = at.ui.el("button.k-ticket__go", { type: "button", "data-key": "go-" + order.id, "data-does": step.do ? true : null, class: order.status === "ready" && !(order.due > 0) ? "is-plain" : null, "aria-label": step.say === "Picked up" ? called(at, order) + " picked up" : null }, at.ui.el("span", step.say));
    return at.ui.act(node, { open: async function () {
      if (Date.now() < (at.keep.rest || 0)) return;
      if (!step.do) { step.open(); return; }
      at.keep.rest = Infinity;
      try { await at.act(at, step, node); } finally { at.keep.rest = Date.now() + REST; }
    } });
  }

  function kitchenTicket(at, order) {
    const el = at.ui.el;
    const isReady = order.status === "ready";
    return el("li.k-ticket", { "data-row": order.id }, ticketTop(at, order, "h3"), isReady ? null : linesOf(at, order), noteOf(at, order), unpaid(at, order),
      el("div.k-ticket__foot", kitchenButton(at, order), at.ui.act(el("button.k-ticket__other", { type: "button", "aria-haspopup": "dialog", "data-key": "other-" + order.id, "aria-label": "Other, for " + called(at, order) }, "Other"), { open: function () { at.sheet({ head: titled(at, order), rows: otherRows(at, order) }); } })));
  }

  function laterSheet(at, data) {
    at.sheet({ head: "Later today", say: data.later.length ? null : NONE.later, rows: data.later.map(function (order) {
      return { key: order.id, say: called(at, order) + (given(order.number) ? " " + who(order) : ""), note: [dueWords(at, order)[0] + ", start at " + clock(at, order.startBy), shortLines(order)], go: ["order", order.id] };
    }).concat([Object.assign(anotherDay(at), { say: "Orders for another day" })]) });
  }

  function drawKitchen(at, data) {
    const ui = at.ui;
    const el = ui.el;
    // Asked for once: whoever turns it off under This phone is not overruled.
    if (!at.prefs.kitchen) { at.setPref("kitchen", true); at.setPref("awake", true); }
    restsNow(at, TABS.slice(0, 3).map(function (tab) { return data[tab[0]].map(function (order) { return order.id + order.status + order.due; }).join(); }).join("|"));
    const words = headWords(at, data);
    return {
      title: "Orders", class: "k-page--kitchen",
      body: [
        el("h1.k-hide", { tabindex: "-1" }, "Orders"),
        el("div.k-kbar",
          el("div.k-kbar__words", ui.word({ key: "later", say: "Later: " + data.later.length, open: function () { laterSheet(at, data); } }), given(data.out) ? ui.word({ key: "out", say: "Sold out: " + data.out, go: ["sold-out"] }) : null, words.filter(function (one) { return one.key !== "slow"; }).map(function (one) { return ui.word(one); })),
          el("div.k-kbar__now", el("p", { class: data.queue.paused || data.queue.addMinutes ? "is-strong" : null }, at.label(at.now(), "time") + ". " + lineWords(at, data)), data.queue.paused || data.queue.addMinutes ? ui.word({ key: "normal", say: data.queue.paused ? "Start again now" : "Back to normal", do: function () { return normal(at); } }) : ui.word({ key: "slow", say: "Pause", label: "Pause, slow down or stop", open: function () { pauseSheet(at, data); } }))),
        dayLines(at, data),
        el("div.k-kitchen", TABS.slice(0, 3).map(function (tab) {
          const orders = data[tab[0]];
          return el("section", { "aria-label": tab[1] }, el("h2", tab[1] + ", " + orders.length),
            orders.length ? el("ul.k-tickets", orders.map(function (order) { return kitchenTicket(at, order); })) : ui.p(NONE[tab[0]], "k-none"),
            tab[0] === "ready" ? doneRows(at, data) : null);
        }))
      ]
    };
  }

  // ---------------------------------------------------------- one order

  function drawOrder(at, data) {
    const ui = at.ui;
    const el = ui.el;
    const order = data.order;
    const quote = order.quote;
    const step = stepOf(at, order);
    const rest = otherRows(at, order, true);
    const due = dueWords(at, order);
    const others = rest.filter(function (row) { return row.key !== "print" && row.key !== "call"; });
    const payments = list(data.payments).filter(function (payment) { return payment.mode !== "setup"; });
    const name = titled(at, order);
    return {
      title: name, class: "k-page--order",
      body: [
        el("h1.k-name", { tabindex: "-1" }, name),
        el("p.k-what", who(order) + (order.status === "received" && !order.asap ? ", for " + at.label(order.pickupAt, "day") : "")),
        el("p.k-what.is-strong", { class: due[1] ? "is-alert" : null }, due[0]),
        unpaid(at, order), noteOf(at, order), ui.slabSpot(), linesOf(at, order),
        ui.buttons([order.contact && order.contact.phone ? { say: "Call " + firstOf(at, order), href: "tel:" + String(order.contact.phone).replace(/[^\d+]/g, "") } : null, { say: "Print the ticket", open: function () { at.print(ticketPaper(at, order)); } },
          data.client ? { say: "Open " + firstOf(at, order) + "’s book", go: ["client", data.client.id] } : null]),
        ui.head("The bill"),
        ui.bill([["The order", quote.subtotalCents], quote.discountCents ? [quote.discountLabel || "Discount", -quote.discountCents] : null, quote.taxCents ? ["Tax", quote.taxCents] : null, quote.tipCents ? ["Tip", quote.tipCents] : null, ["Total", quote.totalCents]].filter(Boolean)),
        ui.head("Payments"),
        ui.rows(payments.length ? payments.map(function (payment) {
          const left = leftOn(payment);
          const back = payment.refundedCents ? "Refunded " + at.exact(payment.refundedCents) + " of " + at.exact(payment.amountCents) + "." : null;
          return { key: payment.id, name: payWords(payment), note: [at.label(payment.settledAt || payment.createdAt, "time"), payment.status === "open" ? "Not paid yet." : payment.status === "failed" ? "The bank said no. Nothing was charged." : null, back], right: at.exact(payment.amountCents),
            word: at.isOwner && left > 0 && payment.status === "succeeded" ? { say: "Refund", label: "Refund " + payWords(payment) + ", " + at.exact(left), go: ["refund", payment.id] } : null };
        }) : [{ key: "none", name: "Nothing is paid yet.", soft: true }]),
        ui.head("What happened"),
        el("ul.k-story", list(data.timeline).map(function (event) { return el("li", el("b", at.label(event.at, "time")), " " + event.text + (event.by ? ", " + at.first(event.by) : "")); }))
      ],
      slab: step ? Object.assign(step, { otherHead: titled(at, order), other: rest, also: others.filter(function (row) { return row.key === "late"; }) }) : null
    };
  }

  /* Orders of one day, for what was ordered ahead and for looking something up. */
  function drawDay(at, data) {
    const ui = at.ui;
    const all = [].concat(data.later, data.received, data.making, data.ready, data.done, data.cancelled).sort(function (a, b) { return (a.pickupAt || a.createdAt || 0) - (b.pickupAt || b.createdAt || 0); });
    const day = function (n) { return at.core.time.addDays(data.date, n); };
    return {
      title: "Orders for " + at.label(at.core.time.toMs(data.date, 720), "day"),
      body: [
        ui.el("h1", { tabindex: "-1" }, "Orders for " + at.label(at.core.time.toMs(data.date, 720), "day")),
        ui.el("div.k-wordrow.k-orderwords", ui.word({ key: "before", say: "The day before", go: ["orders-day", day(-1), { replace: true }] }), ui.word({ key: "after", say: "The day after", go: ["orders-day", day(1), { replace: true }] })),
        ui.rows(all.length ? all.map(function (order) { return { key: order.id, left: order.pickupAt ? clock(at, order.pickupAt) : "", name: called(at, order) + (given(order.number) ? " " + who(order) : ""), note: [shortLines(order), order.status === "cancelled" ? "Canceled" : order.due > 0 ? "Not paid, " + at.exact(order.due) : null], right: at.exact(order.quote.totalCents), go: ["order", order.id] }; })
          : [{ key: "none", name: "No orders for this day.", soft: true }])
      ]
    };
  }

  // ---------------------------------------------------------- taking an order at the counter or by phone

  function cartOf(at) { return at.keep.cart = at.keep.cart || []; }

  function wantedOf(line) { return { id: line.id, qty: line.qty, options: line.options, variants: line.variants, note: line.note || undefined }; }

  async function loadTake(at) {
    const cart = cartOf(at);
    if (at.hand.name && !at.keep.typed) at.keep.typed = { name: at.hand.name, phone: at.hand.phone || "", email: at.hand.email || "" };
    const lines = cart.map(wantedOf);
    const [stock, quote, pickup] = await Promise.all([at.ask("stock", {}), cart.length ? at.core.quote({ kind: "order", lines: lines }) : null, cart.length ? at.core.pickup({ lines: lines }) : null]);
    if (!stock.ok) return stock;
    const off = {};
    stock.items.forEach(function (item) { if (item.soldOut) off[item.id] = true; });
    return { ok: true, off: off, quote: quote, pickup: pickup };
  }

  function nameOfLine(at, line) {
    const item = list(at.shop.items).find(function (one) { return one.id === line.id; }) || { name: line.id };
    const how = Object.keys(line.variants).map(function (id) { const variant = at.shop.variants.find(function (one) { return one.id === id; }); const choice = variant && variant.choices.find(function (one) { return one.id === line.variants[id]; }); return choice ? choice.name : null; })
      .concat(line.options.map(function (id) { const option = at.shop.options.find(function (one) { return one.id === id; }); return option ? option.name : null; })).filter(Boolean);
    return [item.name, how.join(", ")];
  }

  function changeQty(at, i, by) {
    const cart = cartOf(at);
    cart[i].qty += by;
    if (cart[i].qty < 1) cart.splice(i, 1);
    return at.again(true);
  }

  function addToCart(at, line) {
    const cart = cartOf(at);
    const key = function (one) { return JSON.stringify([one.id, one.options, one.variants, one.note]); };
    const same = cart.find(function (one) { return key(one) === key(line); });
    if (same) same.qty += line.qty; else cart.push(line);
    at.said(nameOfLine(at, line)[0] + " is on the order.", { word: "Undo", open: function () { if (same) same.qty -= line.qty; else cart.splice(cart.indexOf(line), 1); at.again(true); } });
    return at.again(true);
  }

  /* An item with nothing to choose goes straight on the order. The others ask, in the order the site asks. */
  function pickItem(at, item, off) {
    const own = list(item.options).filter(function (id) { return !list(item.groups).some(function (group) { return group.options.includes(id); }); });
    if (!list(item.variants).length && !own.length && !list(item.groups).length) { addToCart(at, { id: item.id, qty: 1, options: [], variants: {}, note: "" }); return; }
    const ui = at.ui;
    const typed = at.keep.typed = at.keep.typed || {};
    Object.keys(typed).forEach(function (name) { if (name.startsWith("it-")) delete typed[name]; });
    const optionOf = function (id) { const option = at.shop.options.find(function (one) { return one.id === id; }); return option && !option.hidden && !off["option:" + id] ? option : null; };
    const plus = function (cents) { return cents ? " +" + at.money(cents) : ""; };
    const variants = list(item.variants).map(function (id) { const variant = at.shop.variants.find(function (one) { return one.id === id; }); return { id: id, box: ui.box({ name: "it-v-" + id, label: variant.name, type: "choice", need: "Choose one.", choices: variant.choices.map(function (one) { const add = (item.variantAdds || {})[one.id]; return { id: one.id, name: one.name + plus(add && given(add.addCents) ? add.addCents : one.addCents) }; }) }) }; });
    const checks = [];
    const check = function (id) { const option = optionOf(id); if (!option) return null; const box = ui.box({ name: "it-o-" + id, label: option.name + plus(option.priceCents), type: "check" }); checks.push({ id: id, box: box }); return box; };
    // One of several is a question with one answer. Everything else is a list to tick.
    const isOne = function (group) { return group.min === 1 && group.max === 1; };
    const ones = list(item.groups).filter(isOne).map(function (group) {
      return ui.box({ name: "it-g-" + group.id, label: group.name, type: "choice", need: "Choose one.", choices: group.options.map(optionOf).filter(Boolean).map(function (option) { return { id: option.id, name: option.name + plus(option.priceCents) }; }) });
    });
    const groups = list(item.groups).filter(function (group) { return !isOne(group); }).map(function (group) {
      const problem = ui.el("p.k-box__error", { role: "alert", hidden: true });
      const boxes = group.options.map(check).filter(Boolean);
      const rule = group.min && group.min === group.max ? "Choose " + group.min + "." : group.min ? "Choose at least " + group.min + "." : group.max ? "Up to " + group.max + "." : null;
      return { group: group, problem: problem, node: ui.el("fieldset.k-box.k-ticks", ui.el("legend", group.name), rule ? ui.el("p.k-box__help", rule) : null, boxes, problem) };
    });
    const extra = own.map(check).filter(Boolean);
    const note = ui.box({ name: "it-note", label: "Anything else?", max: 200 });
    const layer = at.sheet({ head: item.name, close: "Go back", body: ui.el("form.k-pickitem", { novalidate: true, onsubmit: function (event) {
      event.preventDefault();
      const line = { id: item.id, qty: 1, options: checks.filter(function (one) { return one.box.read(); }).map(function (one) { return one.id; }), variants: {}, note: note.read() };
      for (const one of variants) { const value = one.box.read(); if (value === undefined) return; line.variants[one.id] = value; }
      for (const box of ones) { const value = box.read(); if (value === undefined) return; line.options.push(value); }
      let isRight = true;
      groups.forEach(function (one) {
        const count = one.group.options.filter(function (id) { return line.options.includes(id); }).length;
        const wrong = count < one.group.min ? "Choose at least " + one.group.min + "." : given(one.group.max) && count > one.group.max ? "At most " + one.group.max + "." : null;
        one.problem.textContent = wrong || "";
        one.problem.hidden = !wrong;
        if (wrong && isRight) one.node.scrollIntoView({ block: "center" });
        if (wrong) isRight = false;
      });
      if (!isRight) return;
      layer.close();
      addToCart(at, line);
    } }, variants.map(function (one) { return one.box; }), ones, groups.map(function (one) { return one.node; }), extra.length ? ui.el("fieldset.k-box.k-ticks", ui.el("legend", "Add to it"), extra) : null, note, ui.el("button.k-btn.k-btn--main", { type: "submit" }, ui.el("span", "Put it on the order"))) });
  }

  function whenWords(at, data) {
    const pickup = data.pickup;
    if (at.keep.when) return at.label(at.keep.when, "time") + (at.core.time.parts(at.keep.when).date === at.today() ? "" : ", " + at.label(at.keep.when, "day"));
    return "As soon as possible" + (pickup && pickup.ok && pickup.earliest ? ", about " + at.label(pickup.earliest, "time") : "");
  }

  function whenSheet(at, data) {
    const pickup = data.pickup;
    const pick = function (ms) { return function () { at.keep.when = ms; at.redraw(); }; };
    at.sheet({ head: "When do they want it?", say: pickup && !pickup.ok ? pickup.error.message : null, close: "Go back", rows: [{ key: "asap", say: "As soon as possible", chosen: !at.keep.when, open: pick(null) }].concat(list(pickup && pickup.slots).map(function (slot) {
      return { key: "t" + slot.start, say: slot.label || at.label(slot.start, "time"), note: slot.date !== at.today() ? at.label(slot.start, "day") : null, chosen: at.keep.when === slot.start, open: pick(slot.start) };
    })) });
  }

  /* The boxes that are on the page now. The slab may come from a later drawing that was the same and was not used. */
  function liveForm(selector) { const node = root.document.querySelector(selector); return node ? node.form_ : null; }

  function takeSlip(at) {
    const values = liveForm(".k-take") && liveForm(".k-take").read();
    if (!values) return null;
    const lines = cartOf(at).map(wantedOf);
    const pickup = at.keep.when || "asap";
    return at.slip(async function (what) {
      const quote = await at.core.quote({ kind: "order", lines: lines });
      if (!quote.ok) return quote;
      const cents = given(what.cents) ? what.cents : quote.totalCents;
      const ways = [["reader", "Card reader"], ["cash", "Cash"], ["none", "At pickup"], ["link", "Pay link"]];
      const how = howPart(at, ways, cents);
      const client = { name: values.name };
      if (values.email) client.email = values.email;
      if (values.phone) client.phone = values.phone;
      const told = { none: "Nothing is paid now. The ticket says so, and the big button asks for it when they come.", link: values.email ? "The link goes to " + values.email + ". You can also show it here." : "There is no email, so show them the link here." };
      return {
        head: "New order for " + values.name, cents: cents, op: "order.new",
        args: function (state) { return Object.assign({ lines: lines, pickup: pickup, client: client, note: values.note || undefined, pay: state.how }, state.how === "none" ? {} : { expectCents: cents }); },
        draw: function (state, slip, ui) { const nodes = how(state, slip, ui); return [nodes, told[state.how] ? ui.p(told[state.how]) : null]; },
        rows: [["For", lines.map(function (line) { return line.qty + " " + nameOfLine(at, line).filter(Boolean).join(", "); })], ["Due", whenWords(at, at.data())]],
        sum: [["The order", quote.subtotalCents], quote.discountCents ? [quote.discountLabel || "Discount", -quote.discountCents] : null, quote.taxCents ? ["Tax", quote.taxCents] : null, ["Total", cents]].filter(Boolean),
        button: function (state) { return state.how === "none" ? "Take the order, paid later" : state.how === "link" ? (values.email ? "Send" : "Make") + " the " + at.exact(cents) + " link" : takenWords(at, state.how || "reader", cents); },
        doing: "Writing it down", back: "Go back, change nothing",
        done: async function (answer, state) {
          const order = answer.order;
          const drawn = answer.link && answer.link.url ? await at.core.qr(answer.link.url) : null;
          Object.assign(at.keep, { cart: [], when: null, typed: {} });
          return { say: titled(at, order) + " is in.", more: [order.pickupAt ? "Due " + at.label(order.pickupAt, "time") + "." : null, state.how === "none" ? "Not paid, " + at.exact(cents) + "." : state.how === "link" ? "Nothing is paid until they pay it." : "Paid, " + at.exact(cents) + (state.how === "cash" ? " in cash." : " on the reader.")],
            body: drawn ? at.ui.el("div.k-code", drawn, at.ui.el("p", at.first(values.name) + " can scan this to pay.")) : null };
        }
      };
    }).then(function (answer) { if (answer) at.go("orders", null, { replace: true }); return answer; });
  }

  function drawTake(at, data) {
    const ui = at.ui;
    const el = ui.el;
    const cart = cartOf(at);
    const quote = data.quote && data.quote.ok ? data.quote : null;
    const groups = [];
    list(at.shop.items).filter(function (item) { return item.sell !== false; }).forEach(function (item) {
      const name = item.group || "Menu";
      const group = groups.find(function (one) { return one.name === name; }) || (groups.push({ name: name, items: [] }), groups[groups.length - 1]);
      group.items.push(item);
    });
    const itemRow = function (item) {
      const isOff = data.off[item.id] || (item.pool && data.off[item.pool]);
      return { key: "item-" + item.id, name: item.name, right: isOff ? "Sold out" : at.money(item.priceCents), soft: isOff, open: isOff ? null : function () { pickItem(at, item, data.off); } };
    };
    const form = ui.form([
      ui.box({ name: "name", label: "Name for the order", need: "Type a name to call out.", max: 80, attrs: { autocapitalize: "words" } }), ui.box({ name: "phone", label: "Phone", type: "tel", max: 30 }),
      ui.box({ name: "email", label: "Email", type: "email", help: "For the receipt, and to say it’s ready.", max: 120 }), ui.box({ name: "note", label: "Anything the kitchen should know?", type: "long", rows: 2, max: 300 })
    ]);
    const holder = el("div.k-take", form);
    holder.form_ = form;
    return {
      title: "Take an order",
      body: [
        el("h1", { tabindex: "-1" }, "Take an order"),
        cart.length ? el("ul.k-cart", cart.map(function (line, i) {
          const words = nameOfLine(at, line);
          const cents = quote && quote.lines && quote.lines[i] ? quote.lines[i].totalCents : null;
          return el("li", { "data-row": "cart-" + i }, el("div.k-cart__what", el("b", words[0]), words[1] ? el("span.k-row__note", words[1]) : null, line.note ? el("span.k-row__note", line.note) : null),
            el("span.k-cart__cents", given(cents) ? at.exact(cents) : ""),
            el("div.k-cart__qty", ui.button({ say: line.qty === 1 ? "Take off" : "One less", label: (line.qty === 1 ? "Take off " : "One less ") + words[0], key: "less-" + i, open: function () { return changeQty(at, i, -1); } }), el("b", { "aria-label": line.qty + " of them" }, line.qty), ui.button({ say: "One more", label: "One more " + words[0], key: "more-" + i, open: function () { return changeQty(at, i, 1); } })));
        })) : ui.soft("Nothing on it yet. Pick from the menu."),
        data.quote && !data.quote.ok ? el("p.k-box__error", { role: "alert" }, data.quote.error.message) : null,
        quote ? ui.bill([quote.discountCents ? [quote.discountLabel || "Discount", -quote.discountCents] : null, quote.taxCents ? ["Tax", quote.taxCents] : null, ["Total", quote.totalCents]].filter(Boolean)) : null,
        ui.slabSpot(),
        cart.length ? [ui.head("Who is it for?"), holder, ui.rows([{ key: "when", name: whenWords(at, data), note: data.pickup && !data.pickup.ok ? data.pickup.error.message : null, right: "Change", tall: true, open: function () { whenSheet(at, data); } }])] : null,
        ui.head("The menu"),
        // A short menu lies open. A long one opens a group at a time.
        list(at.shop.items).length <= 12 ? groups.map(function (group) { return [groups.length > 1 ? el("h3.k-cart__group", group.name) : null, ui.rows(group.items.map(itemRow))]; })
          : ui.rows(groups.map(function (group, i) { return ui.fold({ key: "g-" + i, name: group.name, right: at.plural(group.items.length, "item"), body: function () { return ui.rows(group.items.map(itemRow)); } }); }))
      ],
      slab: quote ? { say: "Take the order, " + at.exact(quote.totalCents), open: function () { takeSlip(at); }, otherHead: "Other", other: [{ key: "empty", say: "Start over", note: "Takes everything off.", open: function () { Object.assign(at.keep, { cart: [], when: null, typed: {} }); at.again(true); } }] } : null
    };
  }

  // ---------------------------------------------------------- sold out

  async function loadStock(at) {
    const [stock, catalog] = await Promise.all([at.ask("stock", {}), at.core.catalog()]);
    if (!stock.ok) return stock;
    const seen = catalog.ok ? catalog.stock || {} : {};
    return { ok: true, items: stock.items.map(function (item) { return Object.assign({ countedAt: seen[item.id] ? seen[item.id].countedAt || null : null }, item); }) };
  }

  function nextBake(at, id) {
    const item = list(at.shop.items).find(function (one) { return one.id === id; });
    const now = at.now();
    return list(item && item.bakes).map(function (time) { const parts = time.split(":"); return at.core.time.toMs(at.today(), Number(parts[0]) * 60 + Number(parts[1])); }).filter(function (ms) { return ms > now; }).sort(function (a, b) { return a - b; })[0] || null;
  }

  function leftWords(row) { return given(row.left) ? row.left + " left" : null; }

  function backWords(at, row) {
    if (!row.nextAt) return "Off until you say.";
    const date = at.core.time.parts(row.nextAt).date;
    return date === at.today() ? "Back at " + at.label(row.nextAt, "time") + "." : date === at.core.time.addDays(at.today(), 1) ? "Back tomorrow." : "Back " + at.label(row.nextAt, "day") + ".";
  }

  /* "Rolls are", "Torta is". */
  function offWords(row) { return row.kind === "pool" && /s$/i.test(row.name) ? " are" : " is"; }

  function turnOff(at, row, nextAt) {
    return async function () {
      const got = await at.ask("stock.set", { id: row.id, soldOut: true, nextAt: nextAt });
      if (!got.ok) return got;
      at.keep.asking = null;
      at.said(upper(row.name) + offWords(row) + " off the site.", { word: "Undo", do: function () { return at.ask("stock.set", { id: row.id, soldOut: false, nextAt: null }); } });
      return got;
    };
  }

  function stockRow(at, row, pools, counted) {
    const ui = at.ui;
    const el = ui.el;
    const pool = row.pool ? pools[row.pool] : null;
    const key = "stock-" + row.id;
    const isAsking = at.keep.asking === row.id;
    const isOpen = !!(at.keep.folds || {})[key];
    const bake = isAsking ? nextBake(at, row.id) : null;
    const lacks = !row.soldOut && pool && pool.soldOut ? pool.name : null;
    const isOff = row.soldOut || !!lacks;
    // The present state is what the button says, and a tap changes it.
    const button = lacks ? { open: function () { at.said(upper(row.name) + " needs " + lacks + ". Sell " + lacks + " again first.", { alert: true }); } } : row.soldOut
      ? (row.left === 0 ? { open: function () { countSheet(at, row.id, counted); } } : { doing: "Putting it back", do: async function () { const got = await at.ask("stock.set", { id: row.id, soldOut: false, nextAt: null }); if (got.ok) at.said(upper(row.name) + offWords(row) + " on the site again."); return got; } })
      : { open: function () { at.keep.asking = isAsking ? null : row.id; at.redraw(); } };
    const notes = [row.soldOut ? backWords(at, row) : lacks ? "No " + lacks + "." : null, given(row.left) ? leftWords(row) + (row.countedAt ? ", counted at " + at.label(row.countedAt, "time") : "") : null, pool && given(pool.left) ? upper(pool.name) + ": " + pool.left + " left" : null];
    return el("li.k-row.k-stock", { "data-row": key },
      ui.act(el("button.k-row__hit", { type: "button", "aria-expanded": String(isOpen), "data-key": key }, el("span.k-row__mid", el("span.k-row__name", upper(row.name)), notes.filter(Boolean).map(function (text) { return el("span.k-row__note", text); }))), { open: function () { at.keep.folds = Object.assign({}, at.keep.folds, { [key]: !isOpen }); at.redraw(); } }),
      ui.act(el("button.k-stock__state", { type: "button", class: isOff ? "is-off" : null, "data-key": "state-" + row.id, "data-does": row.soldOut && row.left !== 0 ? true : null, "aria-label": row.name + ": " + (isOff ? "sold out. Sell it again" : "selling. Mark it sold out") }, el("span", isOff ? "Sold out" : "Selling")), button),
      isAsking ? el("div.k-fold", { role: "group", "aria-label": "Until when?" }, el("p.is-strong", "Until when?"), ui.buttons([
        { say: "Tomorrow", class: "is-first", key: "until-tomorrow", doing: "Taking it off", do: turnOff(at, row, at.core.time.toMs(at.core.time.addDays(at.today(), 1), 0)) },
        bake ? { say: at.label(bake, "time") + ", next bake", key: "until-bake", doing: "Taking it off", do: turnOff(at, row, bake) } : null,
        { say: "Until I say", key: "until-me", doing: "Taking it off", do: turnOff(at, row, null) }
      ])) : null,
      isOpen ? el("div.k-fold", row.soldToday ? ui.soft(row.soldToday + " sold today.") : null, ui.buttons([{ say: given(row.left) ? "Set the count" : "Count it", open: function () { countSheet(at, row.id, counted); } },
        given(row.left) ? { say: "Stop counting", doing: "Stopping", do: function () { return at.ask("stock.set", { id: row.id, left: null, soldOut: false, nextAt: null }); } } : null])) : null);
  }

  /* One box that stays where it is while the words around it change, so the number pad of a phone never closes. */
  function countSheet(at, id, rows) {
    const ui = at.ui;
    const el = ui.el;
    const all = rows.some(function (row) { return row.id === id; }) ? rows : at.data().items.filter(function (row) { return row.id === id; }).concat(rows);
    let i = all.findIndex(function (row) { return row.id === id; });
    const name = el("label.k-count__name", { for: "k-count" });
    const now = el("p.k-soft", { id: "k-count-now" });
    const input = el("input.k-count__box", { id: "k-count", type: "text", inputmode: "numeric", pattern: "[0-9]*", autocomplete: "off", maxlength: "5", "aria-describedby": "k-count-now k-count-error" });
    const problem = el("p.k-box__error", { id: "k-count-error", role: "alert", hidden: true });
    const word = el("span");
    const button = el("button.k-btn.k-btn--main", { type: "submit", "data-does": true }, word);
    const show = function () {
      const row = all[i];
      name.textContent = upper(row.name);
      now.textContent = (given(row.left) ? row.left + " left now." : "Not counted yet.") + (row.countedAt ? " Counted at " + at.label(row.countedAt, "time") + "." : "");
      input.value = given(row.left) ? String(row.left) : "";
      word.textContent = i < all.length - 1 ? "Save, next item" : "Save";
      problem.hidden = true;
      input.focus();
      input.select();
    };
    const layer = at.sheet({ head: "Set the count", close: "Done", body: el("form.k-count", { novalidate: true, onsubmit: async function (event) {
      event.preventDefault();
      if (button.getAttribute("aria-busy")) return;
      const left = /^\d{1,5}$/.test(input.value.trim()) ? Number(input.value) : null;
      if (left === null) { problem.textContent = "Type how many there are."; problem.hidden = false; return; }
      button.setAttribute("aria-busy", "true");
      const got = await at.ask("stock.set", { id: all[i].id, left: left });
      button.removeAttribute("aria-busy");
      if (!got.ok) { problem.textContent = got.error.message; problem.hidden = false; return; }
      Object.assign(all[i], { left: left, countedAt: at.now() });
      if (i === all.length - 1) { layer.close(); at.said("Counted at " + at.label(at.now(), "time") + "."); at.again(true); return; }
      i += 1;
      show();
    } }, name, now, input, problem, button) });
    const close = layer.close;
    layer.close = function () { close(); at.again(true); };
    show();
  }

  function drawStock(at, data) {
    const ui = at.ui;
    const pools = {};
    data.items.forEach(function (row) { if (row.kind === "pool") pools[row.id] = row; });
    const items = list(at.shop.items);
    const inOrder = function (kind) { return data.items.filter(function (row) { return row.kind === kind; }).sort(function (a, b) { return items.findIndex(function (one) { return one.id === a.id; }) - items.findIndex(function (one) { return one.id === b.id; }); }); };
    const groups = [{ name: "Counted together", rows: inOrder("pool") }];
    inOrder("item").forEach(function (row) {
      const name = row.group || "Menu";
      const group = groups.find(function (one) { return one.name === name; }) || (groups.push({ name: name, rows: [] }), groups[groups.length - 1]);
      group.rows.push(row);
    });
    groups.push({ name: "Choices", rows: inOrder("option") });
    const shown = groups.filter(function (group) { return group.rows.length; });
    const counted = [].concat.apply([], shown.map(function (group) { return group.rows; })).filter(function (row) { return given(row.left); });
    const off = data.items.filter(function (row) { return row.soldOut; });
    return {
      title: "Sold out", class: "k-page--stock",
      body: [
        ui.el("h1", { tabindex: "-1" }, "Sold out"),
        ui.p(off.length ? off.length + (off.length === 1 ? " is" : " are") + " off the site now: " + off.map(function (row) { return upper(row.name); }).join(", ") + "." : "Everything is on the site."),
        counted.length ? ui.buttons([{ say: "Set the counts", open: function () { countSheet(at, counted[0].id, counted); } }]) : null,
        shown.length ? shown.map(function (group) { return [ui.head(group.name), ui.el("ul.k-rows", group.rows.map(function (row) { return stockRow(at, row, pools, counted); }))]; }) : ui.p("There is nothing on the menu yet. Add it under Shop.", "k-none")
      ]
    };
  }

  root.CoreConsole.add({ screens: {
    orders: { place: "list", wide: "kitchen", title: "Orders", getting: "the orders", every: 10000, clock: true, load: loadOrders, draw: drawOrders, news: news },
    kitchen: { place: "wide", word: "orders", title: "Orders", getting: "the orders", every: 10000, clock: true, load: loadOrders, draw: drawKitchen, news: news },
    order: { place: "main", under: "orders", title: "", getting: "the order", every: 10000, clock: true, load: function (at) { return at.ask("order.get", { id: at.id }); }, draw: drawOrder },
    "orders-day": { place: "main", under: "orders", title: "Orders for another day", getting: "the orders", load: function (at) { return at.ask("orders", { date: at.id || at.today() }); }, draw: drawDay },
    "take-order": { place: "main", under: "orders", title: "Take an order", getting: "the menu", load: loadTake, draw: drawTake },
    "sold-out": { place: "wide", title: "Sold out", getting: "the menu", load: loadStock, draw: drawStock }
  } });
  root.CoreConsole.bell = bell;   // for the walks: how often it rang
})(typeof globalThis !== "undefined" ? globalThis : this);
