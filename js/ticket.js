/* One order, from the kitchen's side: the number, where it stands, when it is ready, and what is in it. It looks again by
   itself. Under the payment it is the confirmation, and the emailed link opens the same thing.

     const ticket = Ticket(core, place, { token, lang, order, isNew, email, onChange })
       order     what is already known, so that something is there before the first look
       isNew     it was paid a moment ago
       onChange  (order) after every look that brought something new
     ticket.words()    the page changed its language          ticket.end() */
window.Ticket = function (core, place, given) {
  "use strict";

  const P = window.Pieces;
  const make = P.make;
  const speak = P.speaker(core, given.lang);
  const say = speak.say;
  const STEPS = ["received", "making", "ready"];
  const MINUTES = 15;                  // how long the time in the calendar is

  let order = given.order || null;
  let ahead = 0;
  let mayCancel = false;
  let isAsking = false;                // "Cancel this order?" is open
  let refunded = null;
  let trouble = "";
  let note = "";
  let lost = null;                     // the link does not work: "old", "wrong", or "later" when the shop could not be reached
  let shown = null;                    // the status the page shows, to see the kitchen move on
  let stop = function () {};

  paint();
  look();
  return { words: paint, end: end };

  function look() {
    stop();
    lost = null;
    stop = core.order.watch(given.token, arrived);
  }

  function end() {
    stop();
    place.replaceChildren();
  }

  function arrived(got) {
    if (!got.ok) {
      lost = got.error.code === "expired" ? "old" : ["not_found", "bad_request"].includes(got.error.code) ? "wrong" : "later";
      if (!order || lost !== "later") { order = null; paint(); }
      return;
    }
    const before = order && order.status;
    order = got.order;
    ahead = got.line ? got.line.ahead : 0;
    mayCancel = !!(got.can && got.can.cancel);
    if (!mayCancel) isAsking = false;
    if (got.line && got.line.readyAt) order = Object.assign({}, order, { readyAt: got.line.readyAt });
    paint();
    if (before && before !== order.status) heading().focus({ preventScroll: true });
    if (given.onChange) given.onChange(order);
  }

  function heading() { return place.querySelector("h2"); }

  function title() {
    if (order.number && STEPS.includes(order.status)) return say().yourNumber(order.number);
    return order.number ? say().orderNumber(order.number) : say().yourOrder;
  }

  function sentence() {
    const at = order.readyAt || order.pickupAt;
    if (order.status === "received") return say().readyAbout(speak.whenWords(at));
    if (order.status === "making") return say().making + " " + say().readyAbout(speak.whenWords(at));
    if (order.status === "cancelled" && refunded) return say().cancelledBack(core.moneyExact(refunded));
    if (order.status === "pending" && given.isNew) return say().processing;
    return say().state[order.status];
  }

  function paint() {
    if (!order) return P.redraw(place, empty());
    const isLive = STEPS.includes(order.status);
    const w = say();
    const isFresh = shown !== null && shown !== order.status;
    shown = order.status;
    P.redraw(place, [
      make("div", "told", [
        make("h2", "", title(), { tabindex: "-1" }),
        make("p", "big", sentence(), { role: "status" }),
        order.status === "received" && order.asap && ahead ? make("p", "ahead", w.ahead(ahead)) : null,
        isLive ? stand(isFresh) : null,
        given.isNew && (isLive || order.status === "pending") ? mail() : null,
        make("p", "note", note, { role: "status", hidden: !note }),
        isLive ? where() : null
      ]),
      make("div", "receipt", [
        make("ul", "", order.lines.map(speak.fixedLine)),
        make("dl", "totals", speak.totalRows(order.quote).concat(speak.moneyRows((order.paid ? [[w.paid, order.paid]] : []).concat(isLive && order.due ? [[w.due, order.due]] : [])))),
        core.shop.preview ? make("p", "sample", w.previewFull) : null,
        core.mode === "demo" ? make("p", "sample", w.nothingSent) : null
      ])
    ], heading);
  }

  function empty() {
    if (!lost) return [make("p", "big", say().looking, { role: "status" })];
    return [make("div", "told", [
      make("h2", "", say().yourOrder, { tabindex: "-1" }),
      make("p", "wrong", say().link[lost], { role: "alert" }),
      lost === "later" ? P.press("plain", say().tryAgain, "again", look) : make("a", "link", say().findOrder, { href: P.orderPage() })
    ])];
  }

  /* Three squares, and the number stands in the one the order has reached. */
  function stand(isFresh) {
    const at = STEPS.indexOf(order.status);
    return make("ol", "stand", STEPS.map(function (step, i) {
      return make("li", i === at ? "is-here" + (isFresh ? " is-fresh" : "") : "", [make("span", "", say().steps[step]), make("b", "", i === at ? String(order.number || "") : null)], { "aria-current": i === at ? "step" : null });
    }));
  }

  /* What the email does. In the preview none is sent, so its link is here. */
  function mail() {
    const w = say();
    if (core.mode !== "demo") return make("p", "mail", w.mailed(given.email || order.contact.email));
    return make("p", "mail", [w.wouldMail + " ", make("a", "link", w.openHere, { href: P.orderPage(given.token) })]);
  }

  function where() {
    const w = say();
    const address = core.shop.address;
    return make("div", "where", [
      make("address", "big", address.line1),
      make("p", "ways", [
        make("a", "link", w.directions, { href: core.shop.mapsUrl, target: "_blank", rel: "noopener" }),
        order.asap === false ? make("a", "link", w.calendar, { href: calendar(), download: "los-gueros.ics" }) : null,
        mayCancel && !isAsking ? P.press("link", w.cancel, "cancel", function () { ask(true); }) : null
      ]),
      isAsking ? make("div", "asking", [
        make("p", "", order.paid ? w.cancelAsk(core.moneyExact(order.paid)) : w.cancelFree),
        make("p", "wrong", trouble, { role: "alert", hidden: !trouble }),
        P.press("commit", w.cancelYes, "cancel-yes", cancel),
        P.press("plain", w.cancelNo, "cancel-no", function () { ask(false); })
      ], { role: "group", "aria-label": w.cancel }) : null
    ]);
  }

  function ask(isOpen) {
    isAsking = isOpen;
    trouble = "";
    paint();
    const next = place.querySelector("[data-k='" + (isOpen ? "cancel-no" : "cancel") + "']");
    if (next) next.focus({ preventScroll: true });
  }

  async function cancel() {
    if (this.getAttribute("aria-disabled") === "true") return;
    P.busy(this, say().working);
    const got = await core.order.cancel(given.token);
    if (!got.ok) {
      trouble = got.error.code === "not_allowed" ? say().tooLate : navigator.onLine ? say().errors.server : say().errors.offlineNow;
      if (got.error.code === "not_allowed") { isAsking = false; note = trouble; look(); }
      return paint();
    }
    isAsking = false;
    refunded = got.refundedCents;
    order = got.order;
    mayCancel = false;
    paint();
    heading().focus({ preventScroll: true });
    if (given.onChange) given.onChange(order);
  }

  /* The core writes calendar files for bookings. An order is a short one, and is called an order. */
  function calendar() {
    const at = order.readyAt || order.pickupAt;
    const file = core.ics({ ref: order.number + " " + speak.dayOf(at), start: at, end: at + MINUTES * 60000, status: order.status,
      lines: order.lines.map(function (line) { return { qty: line.qty, name: speak.nameOf(line.id, null, line.name) }; }) });
    return file.replace("Booking%20" + order.number, encodeURIComponent(say().orderNumber(order.number)));
  }
};
