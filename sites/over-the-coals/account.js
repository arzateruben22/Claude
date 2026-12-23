/* The page behind every emailed link: a booking, an order, a gift card, a pay link, a place on the waiting list, the
   sign-in. The core’s parts do the work; this file fills the gold top and says things the way the first page says them. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP), shop = core.shop, Food = window.Food, look = Food.card();
  const byId = function (id) { return document.getElementById(id); };
  const place = byId("place");
  const wantsChange = new URLSearchParams(location.search).get("do") === "change";
  const GOOD_FOR = "Good for catering or at the counter";
  let isOpened = false;

  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function monthDay(ms) { return core.time.label(ms, "date").replace(/^\w+, /, "").replace(/, \d{4}$/, ""); }

  /* ---------- the gold top ---------- */

  function onBooking(booking) {
    const job = Food.jobOf(booking);
    if (!job) return Food.band({});
    const food = Food.amount(shop, job);
    Food.band(["cancelled", "expired"].includes(booking.status) ? { roasts: 0 } : { big: job.people, word: "people", lines: Food.lines(shop, job), roasts: food.roasts });
    const file = place.querySelector("a[download$='.ics']");
    if (file) file.href = Food.calendar(core, shop, booking);
    if (wantsChange && !isOpened) openChange();
    isOpened = true;
  }

  /* "Change the count" in the confirmation leads straight to the question. */
  function openChange() {
    const press = Array.from(place.querySelectorAll(".c-manage__actions button")).find(function (one) { return one.textContent === "Change the count"; });
    if (press) press.click();
  }

  function onOrder(order) {
    if (["cancelled", "expired"].includes(order.status)) return Food.band({ roasts: 0 });   // nothing on the grate
    const lines = order.lines.map(function (line) { return line.qty + " " + line.name; });
    Food.band({ big: order.number, word: "your order number", lines: lines.length > 4 ? lines.slice(0, 3).concat(plural(lines.length - 3, "more thing", "more things")) : lines });
  }

  function onPurchase(bought, cards) {
    const cents = (bought.detail || {}).amountCents, card = (cards || [])[0];
    if (bought.kind !== "gift" || !cents || bought.status !== "paid") return Food.band({});
    const left = card && typeof card.balanceCents === "number" ? card.balanceCents : cents;
    Food.band(left ? { big: core.money(left), word: left < cents ? "left to spend here" : "to spend here", lines: [GOOD_FOR] } : { big: core.money(cents), word: "all of it spent" });
  }

  function told(what, detail) {
    if (what === "nolink" || what === "signedout") return Food.band({});
    if (what === "status" && detail.order) return onOrder(detail.order);
    if (what === "paid") return Food.word("is paid");
    if (what !== "loaded") return;
    if (detail.booking) return onBooking(detail.booking);
    if (detail.purchase) return onPurchase(detail.purchase, detail.vouchers);
    if (detail.payment) return Food.band({ big: core.money(detail.payment.amountCents), word: detail.payment.status === "succeeded" ? "is paid" : "to pay" });
    if (detail.account) return onAccount(detail.account);
    const worth = place.querySelector(".c-gift__worth");
    if (worth) Food.band({ big: (/\$[\d,.]+/.exec(worth.textContent) || [""])[0], word: "to spend here", lines: [GOOD_FOR] });
  }

  function onAccount(me) {
    const next = (me.upcoming || [])[0];
    if (!next || !Food.jobOf(next)) return Food.band({});
    const job = Food.jobOf(next);
    Food.band({ big: job.people, word: "people on " + monthDay(next.start), lines: Food.lines(shop, job), roasts: Food.amount(shop, job).roasts });
  }

  /* ---------- the core counts "40 x Picked up, Linguica". Here it is barbecue for 40 ---------- */

  const WAYS = new RegExp("(\\d+) x (" + shop.services.map(function (one) { return one.name; }).join("|") + ")(?=,| on |$)", "g");

  function plain(words) {
    return words.replace(WAYS, function (whole, people, name) {
      return "Barbecue for " + people + ", " + shop.services.find(function (one) { return one.name === name; }).title;
    }).replace(/(\d+) x /g, "$1 ");
  }

  function sayPlainly() {
    place.querySelectorAll(".c-wait p").forEach(function (node) {
      if (/\d x /.test(node.textContent)) node.textContent = plain(node.textContent).replace("Barbecue", "barbecue").replace(" on ", ", on ");
    });
    place.querySelectorAll("[class$='__line'], [class$='__item-what']").forEach(function (node) {
      if (/\d x /.test(node.textContent)) node.textContent = plain(node.textContent);
    });
    place.querySelectorAll("[class$='__item-what']").forEach(function (node) {
      if (!node.childElementCount && / your visit/.test(node.textContent)) node.textContent = node.textContent.replace(" your visit", " your barbecue");
    });
    // Another card for a job that has its deposit: nothing is charged now, so the sentence about the deposit does not belong there.
    place.querySelectorAll(".c-manage__panel .c-pay__terms p").forEach(function (node) { if (/ is charged now\.$/.test(node.textContent)) node.remove(); });
    // A month never parts from its day at the end of a line.
    place.querySelectorAll(".c-manage__when time, .c-order__when time, .c-manage__status, .c-manage__outcome-box p").forEach(function (node) {
      if (!node.childElementCount && /[a-z] \d{1,2}(,| at)/.test(node.textContent)) node.textContent = node.textContent.replace(/([a-z]) (\d{1,2}(?:,| at))/g, "$1\u00a0$2");
    });
    // A made-up address is nowhere on a map.
    if (shop.demo && !shop.mapsUrl) place.querySelectorAll("a[href*='/maps/']").forEach(function (node) { node.remove(); });
  }

  /* ---------- a question that opened is a step: the phone’s Back button closes it ---------- */

  let deep = 0, isLeaving = false;

  function panels() { return Array.from(place.querySelectorAll("[class$='__panel']")); }

  function countPanels() {
    const open = panels().length;
    if (open > deep) history.pushState(Object.assign({}, history.state, { deep: open }), "");
    else if (open < deep && !isLeaving) { isLeaving = true; history.go(open - deep); }
    deep = open;
  }

  window.addEventListener("popstate", function () {
    if (isLeaving) { isLeaving = false; return; }
    const want = (history.state || {}).deep || 0, open = panels();
    if (open.length <= want) return;
    deep = want;
    open[want].dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });

  new MutationObserver(function () { sayPlainly(); countPanels(); }).observe(place, { childList: true, subtree: true });

  /* ---------- the same again ---------- */

  function goBook(what) {
    core.remember("again", what);
    location.href = "index.html" + (what.start ? "#date" : "");
  }

  function onAgain(answer, row) {
    if (!answer.lines.length) return notice(answer.message);
    goBook(answer.kind === "order" ? { order: answer.lines.map(function (line) { return { id: line.id, qty: line.qty || 1 }; }) } : { job: Food.jobOf({ lines: answer.lines, answers: row.answers }) });
  }

  function notice(words) {
    byId("notice").textContent = words;
    byId("notice").hidden = !words;
  }

  /* ---------- */

  const manage = { text: {
    what: "Food", change: "Change the count", change_title: "How many people?", change_count: "People, in fives", ref: "Booking number", due_card: "Same card, on {day}",
    cancel: "Cancel the job", cancel_title: "Cancel this job?", cancel_yes: "Yes, cancel it", cancel_no: "Keep it", move: "Move the date", move_title: "Pick a new date",
    move_ask: "Move it from {from} to {to}? The deposit moves with it.", moved: "It is moved to {when}.", changed_total: "The count is changed. The total is now {amount}.",
    status_past: "This job is done, so it can’t be changed."
  } };

  async function start() {
    Food.band({});
    if (history.state && history.state.deep) history.replaceState(Object.assign({}, history.state, { deep: 0 }), "");
    // First, because it also puts back which link this was: a pay link opens as the same pay link.
    const back = await core.pay.resume();
    core.parts.fromLink(place, {
      on: told, appearance: look.appearance, fonts: look.fonts, inner: { pay: look, manage: manage },
      manage: manage,
      account: { onAgain: onAgain, text: {
        title: "Find your order", past: "Past jobs", none_upcoming: "Nothing is booked right now.", again: "Order this again", signin: "Type the email you booked with and we send you a link. There is no password.",
        sample: "See a sample customer’s jobs"
      } },
      wait: { onPick: function (slot, wait) { goBook({ job: Food.jobOf(wait), start: slot.start }); }, text: { title: "Your place on the list", asked: "You asked for {what} on {day}." } },
      purchase: { text: { show: "Say this number at the counter, or type it when you book." } },
      gift: { text: { show: "Say this number at the counter, or type it when you book.", worth: "{amount} left to spend" } },
      paylink: { text: { title: "Pay for your barbecue" } }
    });
    if (back) notice(back.ok ? back.message || "Your bank approved it." : back.error.message);
  }

  start();
})();
