/* The owner console: Money, Every payment, one payment, Refund, Download for the bookkeeper,
   Prices and times. console.js loads it when one of these is opened. How a screen is made is at the top of console.js.

   Every figure here is the core's own answer (admin.money, admin.payments). Where one row shows what came in as one
   number, the core's own parts of it are put together: sales, tax, tips, fees and what was sold ahead never overlap.

   Screens and what they take
     money                    the period is kept while the page is open
     money-tables   id "2027-01-01_2027-01-05"    the tables of that stretch, beside Money on a desktop
     payments                 the same period as Money
     payment, refund          id is the payment. hand { day: "2027-01-05" }, when it is known, finds it at once
     prices                   hand { open: "services.fade" } opens that row
     export
     gifts, members           only the names: they open people-gifts and people-members, which people.js draws */

(function (root) {
  "use strict";

  const CC = root.CoreConsole;
  if (!CC || !CC.add) throw new Error("money.js: load console.js first");

  const NOON = 12 * 60;
  const FAR_BACK = 399;              // the longest stretch the core reports on is 400 days
  const MOST_ITEMS = 10;
  const STRIPE = "https://dashboard.stripe.com/";
  const SOLD = { gift: "gift card", pack: "pack", code: "prepaid code" };

  function list(value) {
    return Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
  }

  function given(value) {
    return value !== undefined && value !== null;
  }

  function lower(text) {
    return String(text || "").charAt(0).toLowerCase() + String(text || "").slice(1);
  }

  /* Why money went back. Someone's own words stand in quotes. What the system wrote down by itself is said in words. */
  const BACK = {
    cancelled: "canceled", shop_cancelled: "canceled by the shop", order_cancelled: "the order was canceled", not_booked: "the time was gone",
    made_at_provider: "refunded in the Stripe dashboard", fee_waived: "the fee was let go"
  };

  function whyBack(reason) {
    return reason ? BACK[reason] || "\"" + reason + "\"" : null;
  }

  function upper(text) {
    return String(text || "").charAt(0).toUpperCase() + String(text || "").slice(1);
  }

  /* ---------- the stretch of days everything here is about ---------- */

  let period = { name: "today", from: null, to: null };

  const PERIODS = [["today", "Today"], ["yesterday", "Yesterday"], ["week", "This week"], ["month", "This month"], ["pick", "Pick dates"]];

  function noonOf(at, date) {
    return at.core.time.toMs(date, NOON);
  }

  function dayName(at, date) {
    return at.label(noonOf(at, date), "day");
  }

  function rangeOf(at) {
    const time = at.core.time;
    const today = at.today();
    if (period.name === "yesterday") return { from: time.addDays(today, -1), to: time.addDays(today, -1) };
    // A week at work starts on Monday.
    if (period.name === "week") return { from: time.addDays(today, -((time.parts(noonOf(at, today)).dow + 6) % 7)), to: today };
    if (period.name === "month") return { from: today.slice(0, 8) + "01", to: today };
    if (period.name === "pick" && period.from && period.to) return { from: period.from, to: period.to };
    return { from: today, to: today };
  }

  /* The words over a report, and the two dates under them once "Pick dates" is on. */
  function periodBar(at) {
    const ui = at.ui;
    const shown = function (name) { return at.keep.picking ? name === "pick" : period.name === name; };
    const words = ui.el("div.k-wordrow", { role: "group", "aria-label": "Which days" }, PERIODS.map(function (one) {
      return ui.word({ key: "period-" + one[0], say: one[1], on: shown(one[0]), open: function () {
        if (one[0] === "pick") { at.keep.picking = true; at.redraw(); return; }
        at.keep.picking = false;
        period = { name: one[0], from: null, to: null };
        at.keep.pages = 1;
        at.redraw();
        at.again(true);
      } });
    }));
    if (!shown("pick")) return words;
    const range = rangeOf(at);
    const today = at.today();
    const from = ui.box({ name: "from", label: "From", type: "date", value: range.from, need: "Pick the first day.", attrs: { max: today } });
    const to = ui.box({ name: "to", label: "To", type: "date", value: range.to, need: "Pick the last day.", attrs: { max: today }, check: function (value) {
      const first = from.control.value;
      if (first && value < first) return "The last day comes before the first one.";
      return first && at.core.time.addDays(first, FAR_BACK + 1) <= value ? "Pick 400 days or fewer." : null;
    } });
    const form = ui.form([from, to]);
    return [words, ui.el("div.k-dates", form, ui.buttons([{ say: "Show these days", open: function () {
      const got = form.read();
      if (!got) return;
      period = { name: "pick", from: got.from, to: got.to };
      at.keep.pages = 1;
      at.redraw();
      at.again(true);
    } }]))];
  }

  /* "Tuesday so far", "Monday", "This week so far, Jan 4 to Jan 5" */
  function periodWords(at, data) {
    const today = at.today();
    const near = data.from > at.core.time.addDays(today, -7);
    if (data.from === data.to) {
      const name = near ? at.label(noonOf(at, data.from), "weekday") : dayName(at, data.from);
      return { say: name + (data.from === today ? " so far" : ""), empty: data.from === today ? "Nothing taken yet today." : "Nothing was taken on " + name + "." };
    }
    const dates = shortDay(at, data.from) + " to " + shortDay(at, data.to);
    return { say: dates + (data.to === today ? ", so far" : ""), empty: "Nothing was taken from " + dates + "." };
  }

  /* "Jan 5": the weekday says nothing about a stretch of days. */
  function shortDay(at, date) {
    return dayName(at, date).replace(/^[^,]*, /, "");
  }

  /* ---------- the report in words and in tables ---------- */

  function takenOf(row) {
    return row.salesCents + row.taxCents + row.tipsCents + row.feesCents + row.soldCents;
  }

  function sayMoney(at, data) {
    const words = periodWords(at, data);
    const sample = at.shop.preview ? "Sample: " : "";
    if (!data.takenCents && !data.refundsCents) return at.ui.p(sample + words.empty, "k-figures");
    return at.ui.p(sample + words.say + (sample ? ", " : ": ") + at.exact(data.takenCents) + " taken." +
      (data.tipsCents ? " " + at.exact(data.tipsCents) + " of it is tips." : "") + (data.refundsCents ? " " + at.exact(data.refundsCents) + " went back." : ""), "k-figures");
  }

  const PLACES = { staff: "By person", van: "By van", table: "By table", bay: "By bay", room: "By room" };

  /* Every table adds up to the sentence above it. The last row is the core's own total. */
  function moneyTables(at, data) {
    if (!data.takenCents && !data.refundsCents) return null;
    const ui = at.ui;
    // With very large text a row has no room for its columns. The numbers then stand under each other, each with its word.
    const table = function (spec) {
      const node = ui.table(spec);
      node.querySelectorAll("tbody td").forEach(function (cell) { cell.setAttribute("data-label", spec.head[cell.cellIndex] || ""); });
      return node;
    };
    const first = at.shop.preview ? "Sample" : "";
    const back = data.refundsCents > 0;
    const head = [first, "Taken", "Tips"].concat(back ? ["Went back"] : []);
    const line = function (name, row) { return [name, takenOf(row), row.tipsCents].concat(back ? [row.refundsCents ? -row.refundsCents : at.exact(0)] : []); };
    const total = ["Total", data.takenCents, data.tipsCents].concat(back ? [-data.refundsCents] : []);
    const some = function (row) { return takenOf(row) || row.refundsCents; };
    const make = function (caption, rows) { return rows.length ? table({ caption: caption, head: head, rows: rows.concat([total]), total: true }) : null; };

    const days = data.byDay.filter(some);
    const people = data.byResource.filter(some);
    const kinds = new Set(list(at.shop.resources).filter(function (one) { return people.some(function (row) { return row.id === one.id; }); }).map(function (one) { return one.kind || "staff"; }));
    const lines = data.byLine.filter(function (row) { return row.cents || row.refundsCents; });
    const counter = ["line", "orders"].includes(at.plan.kind);
    const itemHead = [first, "Count", "Taken"].concat(back ? ["Went back"] : []);
    const item = function (name, count, cents, went) { return [name, count, cents].concat(back ? [went ? -went : at.exact(0)] : []); };

    // A deli sells forty things. On a phone the long tail is one row until somebody wants it.
    const isLong = !at.wide && !at.keep.allItems && lines.length > MOST_ITEMS + 2;
    const shown = isLong ? lines.slice(0, MOST_ITEMS) : lines;
    const rest = isLong ? lines.slice(MOST_ITEMS) : [];
    const sum = function (field) { return rest.reduce(function (all, row) { return all + (row[field] || 0); }, 0); };

    return [
      data.from !== data.to ? make("By day", days.map(function (row) { return line(dayName(at, row.date), row); })) : null,
      // One person and nothing else is the total once more.
      people.length > 1 ? make(kinds.size === 1 ? PLACES[Array.from(kinds)[0]] || "By person" : "By person and place", people.map(function (row) { return line(row.name, row); })) : null,
      lines.length ? table({ caption: "By item", head: itemHead, total: true, rows: shown.map(function (row) { return item(row.name, row.qty ? String(row.qty) : "", row.cents, row.refundsCents); })
        .concat(isLong ? [item(rest.length + " more", String(sum("qty")), sum("cents"), sum("refundsCents"))] : [], data.taxCents ? [item("Tax", "", data.taxCents, data.refunded.taxCents)] : [], data.tipsCents ? [item("Tips", "", data.tipsCents, data.refunded.tipsCents)] : [], [item("Total", "", data.takenCents, data.refundsCents)]) }) : null,
      isLong ? ui.word({ key: "all-items", say: "Show all " + lines.length, open: function () { at.keep.allItems = true; at.redraw(); } }) : null,
      make("How it was paid", data.byMethod.filter(some).map(function (row) { return line(row.name, row); })),
      counter ? make("By hour", data.byHour.filter(some).map(function (row) { return line(at.label(at.core.time.toMs(data.to, row.hour * 60), "time"), row); })) : null
    ];
  }

  function holding(at, data) {
    const ui = at.ui;
    const holds = data.holds;
    const rows = [
      data.depositsHeldCents ? ["Deposits for visits to come", data.depositsHeldCents] : null,
      holds.count ? ["Holds on cards", holds.cents, { note: at.plural(holds.count, "card") + ". Nothing is taken yet." }] : null,
      data.giftOwedCents ? ["Unspent gift cards", data.giftOwedCents] : null
    ].concat(data.creditsOwed.byService.map(function (row) { return ["Paid and not used: " + row.name, row.cents, { note: at.plural(row.count, usesOf(at, row), usesOf(at, row) === "wash" ? "washes" : undefined) }]; })).filter(Boolean);
    return [ui.head("Money you’re holding"), rows.length ? [ui.bill(rows, { total: false }), ui.soft("You still owe these visits, or a refund.")] : ui.p("Nothing. Nobody has paid ahead.")];
  }

  /* What is owed, by its own word: a haircut is a visit, a wash is a wash, a token is one. */
  function usesOf(at, row) {
    return list(at.shop.services).some(function (one) { return one.id === row.id; }) ? "visit" : /wash/i.test(row.name) ? "wash" : "use";
  }

  /* What stands on cards right now. The core has no total for it, so the open holds are read and put together. */
  async function openHolds(at) {
    const got = await at.ask("payments", { status: "authorized", from: at.core.time.addDays(at.today(), -FAR_BACK), to: at.today() });
    const rows = got.ok ? got.rows.filter(function (row) { return row.mode === "hold"; }) : [];
    return { count: rows.length, cents: rows.reduce(function (sum, row) { return sum + row.amountCents; }, 0) };
  }

  function hasCodes(shop) {
    return !!shop.gift || list(shop.packs).some(function (one) { return one.asCode; }) || list(shop.plans).some(function (one) { return one.asCode; }) || !!(shop.queue && list(shop.items).length);
  }

  const money = {
    place: "list", title: "Money", word: "money", who: "owner", getting: "the money",
    load: async function (at) {
      const got = await Promise.all([at.ask("money", rangeOf(at)), openHolds(at)]);
      return got[0].ok ? Object.assign({}, got[0], { holds: got[1] }) : got[0];
    },
    // On a desktop the sentence stands at the left and the tables have the middle to themselves.
    beside: function (at, data) { return { name: "money-tables", id: data.from + "_" + data.to }; },
    draw: function (at, data) {
      const ui = at.ui;
      const shop = at.shop;
      return {
        title: "Money",
        body: [
          ui.el("h1.k-hide", { tabindex: "-1" }, "Money"), periodBar(at), sayMoney(at, data),
          at.wide ? null : moneyTables(at, data),
          holding(at, data),
          ui.el("div.k-more", ui.rows([
            { key: "payments", name: "Every payment", note: "With the refund button", go: ["payments"] },
            hasCodes(shop) ? { key: "gifts", name: shop.gift ? "Gift cards" : "Codes and passes", go: ["people-gifts"] } : null,
            list(shop.plans).length ? { key: "members", name: "Members", go: ["people-members"] } : null,
            { key: "export", name: "Download for the bookkeeper", go: ["export"] }
          ])),
          ui.soft("Stripe takes its fee before the money reaches your bank. Fees and payouts are in Stripe."),
          shop.live ? ui.word({ say: "Open Stripe", href: STRIPE }) : null
        ]
      };
    }
  };

  const tables = {
    place: "main", under: "money", title: "Money", who: "owner", getting: "the tables",
    load: function (at) {
      const found = /^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/.exec(at.id || "");
      return at.ask("money", found ? { from: found[1], to: found[2] } : rangeOf(at));
    },
    draw: function (at, data) {
      const words = periodWords(at, data);
      const shown = moneyTables(at, data);
      return { title: "Money", body: [at.ui.el("h1", { tabindex: "-1" }, data.from === data.to ? dayName(at, data.from) : upper(words.say)), shown || at.ui.p(words.empty)] };
    }
  };

  /* ---------- every payment ---------- */

  const FILTERS = [["", "All"], ["refunded", "Refunded"], ["authorized", "Held"], ["failed", "Didn’t go through"], ["disputed", "At the bank"]];
  const NO_ROWS = { "": "No payments on these days.", refunded: "Nothing was refunded.", authorized: "Nothing is held on a card.", failed: "Every payment went through.", disputed: "The bank isn’t asking about any payment." };

  // Where a payment was last seen, so that it is found again without looking through the whole year.
  const seenOn = new Map();

  function dayOf(at, ms) {
    return at.core.time.parts(ms).date;
  }

  function mark(at, rows) {
    rows.forEach(function (row) { seenOn.set(row.id, dayOf(at, row.createdAt)); });
  }

  function howOf(row) {
    if (row.card && row.card.last4) return upper(row.card.brand || "Card") + " ending " + row.card.last4 + (row.sample ? " (sample)" : "");
    return { cash: "Cash", reader: "Card reader", gift: "Gift card", credit: "Pack or plan" }[row.mode] || "Card";
  }

  /* One line for what came in and one for each time some of it went back. */
  function moneyLines(at, rows) {
    const out = [];
    rows.forEach(function (row) {
      if (row.mode === "setup") return;      // a card was saved: no money in it
      const came = row.status === "succeeded" || row.capturedCents > 0;
      const about = [row.what, row.about].filter(Boolean).join(", ");
      out.push({
        key: row.id, ms: row.settledAt || row.createdAt, id: row.id, who: row.who, note: [about, howOf(row) + (came && row.state === "paid" ? "" : ", " + row.state)],
        right: at.exact(came ? row.capturedCents : row.amountCents), soft: !came, alert: row.status === "failed" || row.disputed
      });
      row.refunds.forEach(function (refund) {
        out.push({
          key: refund.id, ms: refund.createdAt, id: row.id, who: row.who,
          note: [refund.status === "failed" ? "Refund did not go through" : "Went back", [howOf(row), whyBack(refund.reason)].filter(Boolean).join(", ")],
          right: at.exact(-refund.amountCents), alert: refund.status === "failed"
        });
      });
    });
    return out.sort(function (a, b) { return b.ms - a.ms || (a.key < b.key ? 1 : -1); });
  }

  const payments = {
    place: "list", title: "Every payment", word: "money", under: "money", who: "owner", getting: "the payments",
    load: async function (at) {
      const wanted = Object.assign({}, rangeOf(at), at.keep.filter ? { status: at.keep.filter } : {});
      let all = null;
      for (let page = 1; page <= (at.keep.pages || 1); page += 1) {
        const got = await at.ask("payments", Object.assign({ page: page }, wanted));
        if (!got.ok) return got;
        all = all ? Object.assign(all, { rows: all.rows.concat(got.rows) }) : got;
        if (page >= got.pages) break;
      }
      mark(at, all.rows);
      return Object.assign(all, { filter: at.keep.filter || "" });
    },
    draw: function (at, data) {
      const ui = at.ui;
      const lines = moneyLines(at, data.rows);
      const days = [];
      lines.forEach(function (line) {
        const day = dayOf(at, line.ms);
        const last = days[days.length - 1];
        if (last && last.day === day) last.lines.push(line); else days.push({ day: day, lines: [line] });
      });
      return {
        title: "Every payment",
        body: [
          ui.el("h1.k-day", { tabindex: "-1" }, "Every payment"), periodBar(at),
          ui.el("div.k-wordrow", { role: "group", "aria-label": "Which payments" }, FILTERS.map(function (one) {
            return ui.word({ key: "filter-" + one[0], say: one[1], class: "k-word--short", on: (at.keep.filter || "") === one[0], open: function () { at.keep.filter = one[0]; at.keep.pages = 1; at.redraw(); at.again(true); } });
          })),
          days.length ? days.map(function (group) {
            return [ui.head(dayName(at, group.day)), ui.rows(group.lines.map(function (line) {
              return { key: line.key, left: at.label(line.ms, "time"), name: line.who || "No name", note: line.note, right: line.right, soft: line.soft, alert: line.alert, chosen: at.openId === line.id,
                go: ["payment", line.id, { hand: { day: seenOn.get(line.id) } }] };
            }))];
          }) : ui.p(NO_ROWS[data.filter]),
          data.page < data.pages && data.rows.length < data.total ? ui.buttons([{ key: "more", say: "Show " + Math.min(50, data.total - data.rows.length) + " more", open: function () { at.keep.pages = (at.keep.pages || 1) + 1; return at.again(true); } }]) : null
        ],
        none: ui.p("Pick a payment to see what it was for.")
      };
    }
  };

  /* ---------- one payment ---------- */

  /* admin.payments is the only question that answers with a payment by itself, and it goes by days. First the day it
     was seen on, then further and further back. */
  async function findPayment(at, id) {
    const time = at.core.time;
    const today = at.today();
    const known = seenOn.get(id) || (at.hand && at.hand.day);
    const looks = (known ? [[known, known]] : []).concat([[time.addDays(today, -30), today], [time.addDays(today, -130), time.addDays(today, -31)], [time.addDays(today, -FAR_BACK), time.addDays(today, -131)]]);
    for (const look of looks) {
      for (let page = 1; ; page += 1) {
        const got = await at.ask("payments", { from: look[0], to: look[1], page: page });
        if (!got.ok) return got;
        mark(at, got.rows);
        const row = got.rows.find(function (one) { return one.id === id; });
        if (row) return { ok: true, row: row };
        if (page >= got.pages) break;
      }
    }
    return { ok: false, error: { code: "not_found", message: "There is no payment with that number.", field: null } };
  }

  async function loadPayment(at) {
    const got = await findPayment(at, at.id);
    if (!got.ok || !got.row.bookingId) return got;
    const visit = await at.ask("booking.get", { id: got.row.bookingId });
    return Object.assign(got, visit.ok ? { visit: { booking: visit.booking, payments: visit.payments } } : {});
  }

  function isFee(row) {
    return ["fee_late_cancel", "fee_no_show"].includes(row.kind);
  }

  function feeName(row) {
    return row.kind === "fee_no_show" ? "no-show fee" : "late fee";
  }

  /* The words the customer said yes to, with the moment they did. */
  function agreed(at, visit) {
    const quote = visit && visit.booking.quote;
    const said = quote && quote.policy && quote.policy.sentences ? quote.policy.sentences.cancel : "";
    if (!said) return null;
    return [at.ui.head("What they agreed to"), at.ui.p("\"" + said + "\""), at.ui.soft("Agreed " + at.label(visit.booking.createdAt, "day") + ", " + at.label(visit.booking.createdAt, "time") + ".")];
  }

  function refundWords(at, row) {
    if (!row.refundedCents) return null;
    return row.refundedCents >= row.capturedCents ? "Refunded in full." : "Refunded " + at.exact(row.refundedCents) + " of " + at.exact(row.capturedCents) + ".";
  }

  const payment = {
    place: "main", under: "payments", word: "money", title: "Payment", getting: "the payment", who: "owner",
    load: loadPayment,
    draw: function (at, data) {
      const ui = at.ui;
      const row = data.row;
      const who = row.who || "No name";
      const came = row.status === "succeeded" && row.mode !== "setup";
      const bill = came ? [
        row.tipCents ? [row.what, row.amountCents - row.tipCents] : null, row.tipCents ? ["Tip", row.tipCents] : null,
        ["Paid", row.capturedCents, { note: howOf(row) }]
      ].concat(row.refunds.map(function (one) {
        return [one.status === "failed" ? "Refund did not go through" : "Went back", one.status === "failed" ? at.exact(0) : -one.amountCents, { note: [at.label(one.createdAt, "day") + ", " + at.label(one.createdAt, "time"), upper(whyBack(one.reason)) || null].filter(Boolean).join(". ") }];
      }), row.refundedCents ? [["The shop keeps", row.capturedCents - row.refundedCents]] : []) : [[upper(row.state), row.mode === "setup" ? "No charge" : row.amountCents, { note: howOf(row) }]];
      return {
        title: who,
        body: [
          ui.soft(at.label(row.settledAt || row.createdAt, "day") + ", " + at.label(row.settledAt || row.createdAt, "time") + (row.ref ? ". " + (row.orderId ? "Order " : "Booking ") + row.ref.replace("#", "") : "")),
          ui.el("h1.k-name", { tabindex: "-1" }, who), ui.p([row.what, row.about].filter(Boolean).join(", "), "k-what"), ui.slabSpot(),
          row.disputed ? ui.p("The bank is asking about this payment. The bank decides, so it can’t be refunded here.", "is-alert is-strong") : null,
          row.status === "failed" ? ui.p(row.waived ? "This fee was let go." : row.failureMessage || "It did not go through. Nothing was charged.", "is-alert") : null,
          ui.bill(bill), ui.p(refundWords(at, row) || ""),
          row.mode === "hold" && row.status === "authorized" && row.lapsesAt ? ui.p("The hold runs out " + at.label(row.lapsesAt, "day") + ", " + at.label(row.lapsesAt, "time") + ".") : null,
          ui.buttons([row.bookingId ? { say: "Open the visit", go: ["visit", row.bookingId] } : null, row.orderId ? { say: "Open the order", go: ["order", row.orderId] } : null, row.clientId ? { say: "Open the client", go: ["client", row.clientId] } : null,
            row.disputed ? { say: "Open in Stripe", href: STRIPE + "disputes" } : null]),
          agreed(at, data.visit)
        ],
        slab: paymentSlab(at, row)
      };
    }
  };

  function paymentSlab(at, row) {
    const who = at.first(row.who);
    if (row.disputed || row.waived) return null;
    if (row.mode === "hold" && row.status === "authorized" && row.bookingId) return { say: "Take it or let it go", go: ["checkout", row.bookingId] };
    if (isFee(row) && row.leftCents > 0) return { say: "Give back the " + at.exact(row.leftCents) + " " + feeName(row), open: function () { return waive(at, row); }, other: [{ say: "Give back a part of it", go: ["refund", row.id] }] };
    if (isFee(row) && ["open", "failed"].includes(row.status)) return { say: "Let the " + at.exact(row.amountCents) + " " + feeName(row) + " go", open: function () { return waive(at, row); } };
    if (row.leftCents > 0) return { say: row.who ? "Refund " + who : "Refund this payment", go: ["refund", row.id, { hand: { day: seenOn.get(row.id) } }] };
    return null;
  }

  /* A fee that was charged goes back. One that was never paid is only crossed out. */
  function waive(at, row) {
    return at.slip(async function () {
      const got = await findPayment(at, row.id);
      if (!got.ok) return got;
      const now = got.row;
      const paid = now.leftCents > 0;
      const cents = paid ? now.leftCents : now.amountCents;
      if (now.waived) return { ok: false, error: { code: "conflict", message: "This fee was let go already.", field: null } };
      return {
        head: (paid ? "Give back " + (now.who ? at.first(now.who) + "’s " : "the ") : "Let go of " + (now.who ? at.first(now.who) + "’s " : "the ")) + feeName(now), cents: cents, op: "fee.waive", args: { paymentId: now.id }, free: !paid,
        rows: [paid ? ["To", goesTo(now)] : "Nothing was paid yet. A link to pay it stops working.", "It won’t be charged again."],
        button: paid ? "Give back " + at.exact(cents) : "Let " + at.exact(cents) + " go", doing: paid ? "Giving it back" : "Letting it go", back: "Go back, change nothing",
        look: async function () { const after = await findPayment(at, now.id); return after.ok ? after.row.waived || after.row.leftCents === 0 : null; },
        done: function (answer) { return answer.message; }
      };
    });
  }

  /* ---------- a refund ---------- */

  function goesTo(row) {
    if (row.card && row.card.last4) return howOf(row) + ". Usually 5 to 10 days.";
    return { cash: "Hand back the cash. This only writes it down.", reader: "Refund it on your reader too. This only writes it down.", gift: "It goes back on the gift card.", credit: "It goes back to their pack or plan." }[row.mode] || "The card they paid with. Usually 5 to 10 days.";
  }

  const refund = {
    place: "main", under: "any", word: "money", title: "Refund", getting: "the payment", who: "owner",
    load: function (at) { return findPayment(at, at.id); },
    draw: function (at, data) {
      const ui = at.ui;
      const row = data.row;
      const who = row.who ? at.first(row.who) : "the customer";
      const top = [
        ui.soft([row.what, row.about].filter(Boolean).join(", ") + ". " + at.label(row.settledAt || row.createdAt, "day") + ", " + howOf(row) + "."),
        ui.el("h1", { tabindex: "-1" }, "Refund " + who)
      ];
      if (row.disputed || !(row.leftCents > 0)) {
        return { title: "Refund", body: [top, ui.slabSpot(), ui.p(row.disputed ? "The bank is asking about this payment. The bank decides, so a refund here could pay it twice." : row.refundedCents ? refundWords(at, row) + " Nothing is left to give back." : "Nothing was paid here, so there is nothing to give back.")],
          slab: { say: "Open the payment", go: ["payment", row.id, { replace: true }] } };
      }
      const amount = ui.box({ name: "amount", label: "How much goes back", type: "money", value: row.leftCents, big: true, need: "Type how much goes back.", help: "Up to " + at.exact(row.leftCents) + " is left on this payment.",
        check: function (cents) { return cents <= 0 ? "Type how much goes back." : cents > row.leftCents ? "That’s more than is left. " + at.exact(row.leftCents) + " is the most." : null; },
        on: function () { at.setSlab(at, slab()); } });
      const why = ui.box({ name: "why", label: "Why?", need: "Write one line, for your own books.", max: 200, help: "It stays in your books. " + upper(who) + " gets the amount and not this line." });
      const again = row.bookingId || row.orderId ? ui.box({ name: "owed", label: "They still owe it and will pay another way", type: "check", help: "Leave it off to simply give the money back." }) : null;
      const form = keepForm(at, ui.form([amount, why, again]));
      const slab = function () {
        const cents = at.cents(form().querySelector("input").value);
        return { say: cents > 0 ? "Refund " + at.exact(cents) : "Refund " + who, open: function () { return refundSlip(at, row, form().read()); } };
      };
      return {
        title: "Refund",
        body: [top, ui.slabSpot(), form.node, SOLD[row.kind] ? ui.p("The same amount also comes off the " + SOLD[row.kind] + ".") : null,
          ui.head("Where it goes"), ui.p(goesTo(row)), row.refundedCents ? ui.p(refundWords(at, row)) : null],
        slab: slab()
      };
    }
  };

  function refundSlip(at, first, typed) {
    if (!typed) return null;
    const all = typed.amount === first.leftCents;
    return at.slip(async function () {
      const got = await findPayment(at, first.id);
      if (!got.ok) return got;
      const row = got.row;
      if (!(row.leftCents > 0)) return { ok: false, error: { code: "not_allowed", message: "This payment was already refunded in full.", field: null } };
      const cents = all ? row.leftCents : Math.min(typed.amount, row.leftCents);
      const args = { paymentId: row.id, reason: typed.why };
      // A whole refund goes without an amount, so that the core notices when less is left than was shown here.
      if (cents !== row.leftCents) args.amountCents = cents;
      if (typed.owed) args.stillOwed = true;
      return {
        head: "Refund " + (row.who || "this payment"), cents: cents, op: "refund", args: args,
        rows: [["To", goesTo(row)], ["For", [row.what, row.about].filter(Boolean).join(", ")], SOLD[row.kind] ? at.exact(cents) + " also comes off the " + SOLD[row.kind] + "." : null, ["Why", typed.why], typed.owed ? "The bill stays open for this amount." : null],
        sum: [["Paid", row.capturedCents], row.refundedCents ? ["Went back before", -row.refundedCents] : null, ["Goes back now", cents]].filter(Boolean),
        button: "Refund " + at.exact(cents), doing: "Refunding", back: "Go back, refund nothing",
        done: function (answer) { return { say: answer.message, more: answer.leftCents ? at.exact(answer.leftCents) + " is left on this payment." : null }; }
      };
    }).then(function (answer) {
      if (answer) at.keep.typed = {};
      if (answer) at.again(true);
      return answer;
    });
  }

  /* The page is drawn again now and then, and a page that looks the same is not swapped: the boxes on the screen can be
     the ones of an earlier drawing. This gives back the form that is really there. */
  function keepForm(at, node) {
    const all = at.keep.forms = list(at.keep.forms).filter(function (one) { return one.isConnected; }).concat([node]);
    const live = function () { return all.concat(list(at.keep.forms)).find(function (one) { return one.isConnected; }) || node; };
    live.node = node;
    return live;
  }

  /* ---------- gift cards and members ---------- */

  /* They are drawn by people.js, beside the client they belong to. These two names are what other files link to. */
  function sentOn(title, to) {
    return {
      place: "main", under: "money", title: title, who: "owner",
      load: function (at) { at.go(to, null, { replace: true, hand: at.hand }); return { ok: true }; },
      draw: function (at) { return { title: title, body: [at.ui.buttons([{ say: "Open " + lower(title), go: [to] }])] }; }
    };
  }

  /* ---------- a file for the bookkeeper ---------- */

  const LISTS = [{ id: "payments", name: "Payments", note: "What came in and what went back, one line each" }, { id: "bookings", name: "Bookings" }, { id: "orders", name: "Orders" }, { id: "clients", name: "Clients", note: "Everybody in the book, whatever the dates" }];

  const exports_ = {
    place: "main", under: "money", title: "Download for the bookkeeper", who: "owner",
    draw: function (at) {
      const ui = at.ui;
      const today = at.today();
      const has = { bookings: list(at.shop.services).length > 0, orders: list(at.shop.items).length > 0 };
      const choices = LISTS.filter(function (one) { return has[one.id] !== false; });
      const what = (at.keep.typed || {}).what || "payments";
      const range = rangeOf(at);
      const isBook = what === "clients";
      const from = isBook ? null : ui.box({ name: "from", label: "From", type: "date", value: range.from === today && range.to === today ? today.slice(0, 8) + "01" : range.from, need: "Pick the first day." });
      const form = keepForm(at, ui.form([
        ui.box({ name: "what", label: "Which list?", type: "choice", choices: choices, value: what, on: function () { at.redraw(); } }), from,
        isBook ? null : ui.box({ name: "to", label: "To", type: "date", value: range.to, need: "Pick the last day.", check: function (value) {
          const first = from.control.value;
          return first && value < first ? "The last day comes before the first one." : first && at.core.time.addDays(first, FAR_BACK + 1) <= value ? "Pick 400 days or fewer." : null;
        } })
      ].filter(Boolean)));
      const name = lower((choices.find(function (one) { return one.id === what; }) || choices[0]).name);
      return {
        title: "Download for the bookkeeper",
        body: [ui.el("h1", { tabindex: "-1" }, "Download for the bookkeeper"), ui.slabSpot(), form.node, ui.soft("A file that opens in any spreadsheet. It has names, emails and phone numbers in it, so send it to nobody but your bookkeeper."),
          at.keep.got ? ui.p(at.keep.got) : null],
        slab: { say: "Download the " + name, doing: "Making the file", do: async function () {
          const typed = form().read();
          if (!typed) return null;
          const got = await at.ask("export", typed.what === "clients" ? { what: "clients" } : typed);
          if (!got.ok) { form().fail(got.error); return null; }
          save(at, got);
          at.keep.got = got.count ? at.plural(got.count, "line") + " in " + got.name + "." : "There is nothing on those days, so the file is empty.";
          return got;
        } }
      };
    }
  };

  function save(at, file) {
    const url = root.URL.createObjectURL(new root.Blob(["\ufeff" + file.text], { type: "text/csv;charset=utf-8" }));
    const link = at.ui.el("a", { download: file.name });
    link.href = url;
    root.document.body.appendChild(link);
    link.click();
    link.remove();
    root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 60000);
  }

  /* ---------- prices and times ---------- */

  /* Everything with a price, in one list: { path, id, name, group, priceCents, minutes, desc, hidden, more }. path is the
     name the core knows it by: "services.fade". What it leaves out can not be changed there. */
  function priced(at, config) {
    const out = [];
    const put = function (kind, group, one, fields) {
      out.push(Object.assign({ key: kind + "." + one.id, path: kind + "." + one.id, thing: one, name: one.name, group: one.group || group, price: "priceCents", minutes: null, desc: false, hide: false }, fields));
    };
    list(config.services).forEach(function (one) { put("services", "Services", one, { minutes: ["session", "days", "day", "table"].includes(one.mode) ? null : "minutes", desc: true, hide: true }); });
    list(config.variants).forEach(function (set) {
      set.choices.forEach(function (one) {
        const path = "variants." + set.id + ".choices." + one.id;
        out.push({ key: path, path: path, thing: one, name: one.name, group: set.name, price: "addCents", minutes: "addMinutes", adds: true });
      });
    });
    list(config.options).forEach(function (one) { put("options", "Added on", one, { minutes: list(config.services).length ? "minutes" : null, desc: true, hide: true, adds: true }); });
    list(config.items).forEach(function (one) { put("items", "For sale", one, { desc: true, hide: true }); });
    list(config.packs).forEach(function (one) { put("packs", "Packs", one, {}); });
    list(config.plans).forEach(function (one) { put("plans", "Monthly plans", one, {}); });
    return out;
  }

  function priceWords(at, one) {
    const cents = one.thing[one.price];
    if (!given(cents)) return "No price yet";
    if (one.thing.tiers && one.thing.tiers.length) return "from " + at.money(Math.min.apply(null, one.thing.tiers.map(function (tier) { return tier[1]; })));
    return (one.adds && cents > 0 ? "+" : "") + (cents === 0 ? "Free" : at.money(cents)) + (one.path.startsWith("plans.") ? " a " + (one.thing.interval || "month") : "");
  }

  /* The other prices of the same thing: by quantity, by the time of the week, by the person who does it. */
  function moreBoxes(at, one, config) {
    const ui = at.ui;
    const out = [];
    list(one.thing.tiers).forEach(function (tier, i) {
      out.push({ box: ui.box({ name: "tier-" + i, label: "Each, from " + tier[0] + " up", type: "money", value: tier[1], need: "Type a price." }), was: tier[1],
        put: function (set, cents) { const path = one.path + ".tiers"; set[path] = set[path] || one.thing.tiers.map(function (row) { return row.slice(); }); set[path][i][1] = cents; } });
    });
    list(one.thing.schedule).forEach(function (row, i) {
      if (!given(row.priceCents)) return;
      out.push({ box: ui.box({ name: "when-" + i, label: (row.label || "Some days") + ", its own price", type: "money", value: row.priceCents, need: "Type a price." }), was: row.priceCents,
        put: function (set, cents) { const path = one.path + ".schedule"; set[path] = set[path] || JSON.parse(JSON.stringify(one.thing.schedule)); set[path][i].priceCents = cents; } });
    });
    if (one.path.startsWith("services.")) {
      list(config.resources).forEach(function (person) {
        const cents = person.priceCents && person.priceCents[one.thing.id];
        if (!given(cents)) return;
        out.push({ box: ui.box({ name: "person-" + person.id, label: person.name + "’s own price", type: "money", value: cents, need: "Type a price." }), was: cents,
          put: function (set, value) { set["resources." + person.id + ".priceCents." + one.thing.id] = value; } });
      });
    }
    return out;
  }

  const prices = {
    place: "main", under: "shop", title: "Prices and times", getting: "the prices", who: "owner", every: 120000,
    load: async function (at) {
      const got = await Promise.all([at.ask("catalog.get", {}), at.ask("audit", { action: "catalog.changed", from: at.core.time.addDays(at.today(), -FAR_BACK), to: at.today() })]);
      if (!got[0].ok) return got[0];
      return { ok: true, config: got[0].config, changed: got[1].ok ? lastChanges(got[1].rows) : {} };
    },
    draw: function (at, data) {
      const ui = at.ui;
      if (at.keep.open === undefined) at.keep.open = at.hand.open || null;
      const all = priced(at, data.config);
      const wanted = (at.keep.look || "").toLowerCase();
      const shown = all.filter(function (one) { return !wanted || (one.name + " " + one.group).toLowerCase().includes(wanted); });
      const groups = [];
      shown.forEach(function (one) {
        const last = groups.find(function (group) { return group.name === one.group; });
        if (last) last.rows.push(one); else groups.push({ name: one.group, rows: [one] });
      });
      const open = shown.find(function (one) { return one.key === at.keep.open; }) || null;
      const editor = open ? priceEditor(at, open, data) : null;
      return {
        title: "Prices and times",
        body: [
          ui.el("h1", { tabindex: "-1" }, "Prices and times"), ui.slabSpot(),
          !all.length ? ui.p("Nothing is for sale yet.") : null,
          all.length > 15 ? ui.search({ name: "look", label: "Look for one", on: function (text) { at.keep.look = text; at.redraw(); } }) : null,
          all.length && !shown.length ? ui.p("Nothing by that name.") : null,
          groups.map(function (group, i) {
            return [groups.length > 1 ? ui.head(group.name, { plain: i === 0 }) : null, ui.rows(group.rows.map(function (one) {
              const isOpen = open === one;
              const minutes = one.minutes && one.thing[one.minutes] ? (one.adds ? "+" : "") + one.thing[one.minutes] + " min" : null;
              return { key: one.key, name: one.name, note: [minutes, one.thing.hidden ? "Not on the site" : null].filter(Boolean).join(". "), right: priceWords(at, one), soft: !!one.thing.hidden && !isOpen, expanded: isOpen,
                open: function () { at.keep.open = isOpen ? null : one.key; at.keep.typed = one.key && at.keep.look ? { look: at.keep.look } : {}; at.redraw(); }, under: isOpen ? ui.el("div.k-fold", editor.body) : null };
            }))];
          })
        ],
        slab: editor ? editor.slab() : null
      };
    }
  };

  /* The newest change of every setting: { path: { at, who, was } } */
  function lastChanges(rows) {
    const out = {};
    rows.forEach(function (row) {
      list(row.detail && row.detail.set).forEach(function (change) { if (!out[change.path]) out[change.path] = { at: row.at, who: row.who, was: change.was }; });
    });
    return out;
  }

  function priceEditor(at, one, data) {
    const ui = at.ui;
    const thing = one.thing;
    const now = thing[one.price];
    const tiers = list(thing.tiers).length > 0;
    const live = function () { at.setSlab(at, slab()); };
    const watch = function (box) { box.addEventListener("input", live); box.addEventListener("change", live); return box; };
    const boxes = [];
    const fields = [];
    const add = function (field, box, was) { boxes.push(watch(box)); fields.push({ field: field, name: box.boxName, was: was }); };
    if (!tiers) add(one.price, ui.box({ name: "price", label: one.adds ? "Adds to the price" : "Price", type: "money", value: given(now) ? now : "", big: true, help: given(now) ? "On the site now: " + at.money(now) + "." : "No price yet. The site says so until there is one.",
      need: given(now) ? "Type a price. Zero is free." : false, check: function (cents) { return cents < 0 ? "A price can’t be below zero." : null; } }), given(now) ? now : "");
    const more = moreBoxes(at, one, data.config);
    more.forEach(function (extra) { boxes.push(watch(extra.box)); });
    if (one.minutes) add(one.minutes, ui.box({ name: "minutes", label: one.adds ? "Adds minutes" : "Minutes", type: "number", value: thing[one.minutes] || 0, need: "Type the minutes.", check: function (count) { return !Number.isInteger(count) || count < (one.adds ? 0 : 5) || count > 1440 ? "Type whole minutes" + (one.adds ? "." : ", 5 or more.") : null; } }), thing[one.minutes] || 0);
    add("name", ui.box({ name: "name", label: "Name", value: one.name, need: "It needs a name.", max: 80 }), one.name);
    if (one.desc) add("desc", ui.box({ name: "desc", label: "What the site says about it", type: "long", value: thing.desc || "", max: 600 }), thing.desc || "");
    if (one.hide) add("hidden", ui.box({ name: "show", label: "Show it on the site", type: "check", value: !thing.hidden, help: thing.hidden ? "Nobody can book or buy it on the site now." : null }), !!thing.hidden);
    const names = {};
    fields.forEach(function (field) { names[one.path + "." + field.field] = field.name; });
    const form = keepForm(at, ui.form(boxes, names));
    const last = data.changed[one.path + "." + one.price];

    /* What was typed, without complaining about it yet. */
    function changes(strict) {
      const node = form();
      const got = strict ? node.read() : null;
      if (strict && !got) return null;
      const typed = Object.assign({}, at.keep.typed);
      const value = function (name, was, type) {
        if (got) return got[name];
        if (!Object.prototype.hasOwnProperty.call(typed, name)) return was;
        if (type === "money") return typed[name] === "" ? "" : at.cents(typed[name]);
        return type === "number" ? Number(typed[name]) : typed[name];
      };
      const set = {};
      fields.forEach(function (field) {
        const type = field.name === "price" ? "money" : field.name === "minutes" ? "number" : null;
        let next = field.name === "show" ? !value("show", !field.was) : value(field.name, field.was, type);
        if (typeof next === "string") next = next.trim();
        if (next !== field.was) set[one.path + "." + field.field] = next === "" && field.name === "price" ? null : next;
      });
      more.forEach(function (extra) { const next = value(extra.box.boxName, extra.was, "money"); if (next !== extra.was) extra.put(set, next); });
      return set;
    }

    function slab() {
      const set = changes(false);
      const paths = Object.keys(set);
      if (!paths.length) return null;
      const price = set[one.path + "." + one.price];
      const hidden = set[one.path + ".hidden"];
      const minutes = set[one.path + "." + one.minutes];
      const say = given(price) && typeof price === "number" ? "Put " + at.money(price) + " on the site" : hidden === true ? "Take it off the site" : hidden === false ? "Show it on the site" : given(minutes) && paths.length === 1 ? "Put " + (minutes || 0) + " minutes on the site" : "Put this on the site";
      return { say: say, doing: "Saving", do: function () { return savePrices(at, one, data, changes(true), form()); } };
    }

    return { slab: slab, body: [
      boxes.length ? form.node : null,
      last ? ui.soft(last.who + " changed this " + at.label(last.at, "day") + "." + (typeof last.was === "number" ? " It was " + at.money(last.was) + "." : "")) : null,
      ui.soft("Bookings already made keep their price.")
    ] };
  }

  function readPath(config, path) {
    let value = config;
    path.split(".").forEach(function (part) {
      if (value === null || value === undefined) return;
      value = Array.isArray(value) ? value.find(function (one) { return one && one.id === part; }) : value[part];
    });
    return value === undefined ? null : value;
  }

  async function savePrices(at, one, data, set, form) {
    if (!set || !Object.keys(set).length) return null;
    const before = {};
    Object.keys(set).forEach(function (path) { before[path] = readPath(data.config, path); });
    const got = await at.ask("catalog.save", { set: set });
    if (!got.ok) { form.fail(got.error); return null; }
    at.keep.typed = at.keep.look ? { look: at.keep.look } : {};
    const price = set[one.path + "." + one.price];
    const say = typeof price === "number" ? "On the site now: " + at.money(price) + "." : set[one.path + ".hidden"] === true ? one.name + " is off the site." : "It’s on the site now.";
    at.said(say, { word: "Undo", ms: 10000, do: function () { return at.ask("catalog.save", { set: before }); } });
    return got;
  }

  const screens = { money: money, "money-tables": tables, payments: payments, payment: payment, refund: refund, gifts: sentOn("Gift cards", "people-gifts"), members: sentOn("Members", "people-members"), export: exports_, prices: prices };

  /* The frame can ask for a drawing while the first answer is still on its way: a column opened a second time. */
  Object.keys(screens).forEach(function (name) {
    const screen = screens[name];
    const draw = screen.draw;
    if (screen.load) screen.draw = function (at, data) { return data ? draw(at, data) : { title: screen.title, body: [at.ui.soft("Getting " + (screen.getting || "it"))] }; };
  });

  CC.add({ screens: screens });
})(typeof globalThis !== "undefined" ? globalThis : this);
