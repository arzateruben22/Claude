/* Shows the states of the page that are hard to meet by chance. Loaded by app.js in a demo, with ?look= in the address:

     full       every day is taken for the next weeks        closed     the shop is closed right now
     busy       the days are being looked up, and stay so    down       the diary can not be reached
     offline    the phone has no connection                  taken      someone else took the time during payment
     long       a job that needs two days                    under      a code that turns the deposit into a saved card
     again      a customer who has been here before          mistakes   box 7 sent off empty
     booked     the copy, with the fold
     card       the same for a booking with a card on file

   Nothing here books or sends anything. */
(function () {
  "use strict";

  const page = window.WorkOrder, core = page.core, look = new URLSearchParams(location.search).get("look");
  const $ = function (id) { return document.getElementById(id); };
  const order = { size: "suv", service: "full", inside: "lived", options: ["engine"], seats: 0, code: null, date: null, slot: null };
  const shut = function (days) { return days.map(function (day) { return Object.assign({}, day, { open: false, reason: day.reason || "full" }); }); };

  function firstFree(lines) {
    return core.next({ lines: lines, scan: 30 }).then(function (answer) { return answer.slots[0]; });
  }

  function pick(wanted) {
    page.change(wanted);
    return firstFree(page.lines()).then(function (slot) {
      page.change({ date: core.time.parts(slot.start).date, slot: slot });
      return slot;
    });
  }

  function type(values) {
    Object.keys(values).forEach(function (name) { $("f-" + name).value = values[name]; });
    $("f-name").dispatchEvent(new Event("input", { bubbles: true }));
  }

  function book(wanted) {
    pick(wanted).then(function (slot) {
      const quote = page.sum(), card = quote.policy.type === "card";
      const show = function () {
        page.showCopy({ manage: "account.html", booking: { ref: "K7Q4MX", status: "confirmed", start: slot.start, end: slot.end, lines: quote.lines, quote: quote, paid: 0, due: quote.totalCents } });
      };
      page.goTo($("box-8"));
      setTimeout(show, card ? 900 : 1200);
    });
  }

  const looks = {
    full: function () {
      const days = page.ask.days;
      page.ask.days = function (q) { return days(q).then(function (answer) { return Object.assign({}, answer, { days: shut(answer.days) }); }); };
      page.ask.next = function () { return Promise.resolve({ ok: true, slots: [] }); };
      page.change(order);
      page.goTo($("box-6"));
    },
    busy: function () { page.ask.days = function () { return new Promise(function () {}); }; page.change(order); page.goTo($("box-6")); },
    down: function () { page.ask.days = function () { return Promise.resolve({ ok: false, error: { code: "server", message: "Something went wrong on our side. Please try again in a minute." } }); }; page.change(order); page.goTo($("box-6")); },
    closed: function () { page.ask.open = function () { return { open: false, until: null, next: core.time.toMs(core.time.today(), 1440 + 480) }; }; page.paintShop(); },
    offline: function () { Object.defineProperty(navigator, "onLine", { get: function () { return false; } }); dispatchEvent(new Event("offline")); },
    long: function () { page.change({ size: "oversize", service: "full", inside: "rough", options: ["engine", "headlights", "odor", "ceramic-spray"], seats: 3 }); page.goTo($("box-6")); },
    under: function () { pick({ size: "car", service: "exterior", inside: null, options: [], seats: 0 }).then(function () { return page.useCode("FIRSTDETAIL"); }).then(function () { page.goTo($("box-5")); }); },
    again: function () { core.remember("last", { service: "full", size: "suv", inside: "kept", options: [], seats: 0, car: "2021 Tacoma" }); page.paintAgain(); },
    mistakes: function () { pick(order).then(function () { type({ email: "ruth@example" }); page.showFieldMistakes(); page.goTo($("box-7")); }); },
    taken: function () { pick(order).then(function () { return core.next({ lines: page.lines(), count: 3, scan: 30 }); }).then(function (answer) { page.slotTaken(answer.slots); }); },
    booked: function () { book(order); },
    card: function () { book({ size: "car", service: "wash-vac", inside: null, options: [], seats: 0, code: null }); }
  };
  if (looks[look]) core.ready().then(looks[look]);
})();
