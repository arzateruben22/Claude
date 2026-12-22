/* Your number, once you have paid. It hangs beside the red one and follows the line until the bag is in your hand.

     const ticket = Ticket.make(core, box, changed)      box: where the slip under the sentence is drawn
     ticket.open(token, { result, saw })                 result: what paying answered. saw: { number, at }, what the
                                                         page had promised before
     ticket.on, ticket.isOver                            is there one, and is there nothing left to wait for
     ticket.number, ticket.day, ticket.isReady           what the sign needs
     ticket.words()                                      { says: the sentence as pieces, more: the line under it }
     ticket.close()                                      put it away. The link in the email still opens it

   changed() is called whenever the sign has something new to say. */
(function () {
  "use strict";

  const { make, put, link, press, words, sums } = window.Bits;
  const LIVE = ["pending", "received", "making", "ready"];
  const SOON = 45 * 60000;             // nearer than this, nobody needs it in a calendar

  function make_(core, box, changed) {
    const say = words(core), shop = core.shop, at = words(core).clock;
    let token = null, order = null, place = null, can = {}, error = null, saw = null, back = null, stop = null;
    let shown = "", isAsking = false, isWaiting = false;

    const isLive = function () { return !!token && !error && (!order || LIVE.includes(order.status)); };
    const due = function () { return (place && place.readyAt) || order.readyAt || order.pickupAt; };
    const directions = function () {
      const a = shop.address;
      return shop.mapsUrl || "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent([a.line1, a.city, a.region + " " + a.postal].join(", "));
    };

    function open(key, more) {
      if (stop) stop();
      token = key;
      order = place = error = back = null;
      can = {};
      shown = "";
      isAsking = false;
      saw = (more && more.saw) || null;
      const result = (more && more.result) || {};
      isWaiting = result.status === "processing";
      if (result.order) order = result.order;
      stop = core.order.watch(key, arrived);
      draw();
    }

    function arrived(answer) {
      if (!answer.ok) {
        if (order && !["expired", "not_found", "bad_request"].includes(answer.error.code)) return;   // keep what is on the page
        error = answer.error;
        order = null;
      } else {
        const was = order && order.status;
        order = answer.order;
        place = answer.line || null;
        can = answer.can || {};
        error = null;
        if (order.status !== "pending") isWaiting = false;
        // The kitchen began while the question stood open. It is answered in place, not swept away.
        if (isAsking && was !== order.status && !can.cancel) tooLate("We have started on it, so it can’t be cancelled here any more. If something is wrong, call the counter.");
      }
      draw();
      changed();
    }

    function close() {
      if (stop) stop();
      token = order = error = stop = null;
      box.hidden = true;
      box.replaceChildren();
    }

    /* The sentence. A piece that is not text yet is a line as wide as what will stand there. */
    function sentence() {
      if (error) {
        const old = error.code === "expired";
        return { isBad: true, says: [old ? "That order is over, and so is its link. Your receipt is in your email." : ["not_found", "bad_request"].includes(error.code) ? "That link doesn’t open an order. Use the one in your email, or call " + shop.phoneLabel + "." : "We can’t reach the counter right now. Your order is safe. Call " + shop.phoneLabel + " if you need us."] };
      }
      if (!order || (order.status === "pending" && isWaiting)) {
        return { says: ["You’re number ", null, ". Ready about ", null, "."], more: isWaiting ? "Your payment is still going through. We’ll email you when it’s done." : "" };
      }
      const n = order.number, when = due(), today = say.isToday(when), time = at(when);
      if (order.status === "pending") return { says: ["This order isn’t paid yet."], more: "If you don’t pay, it closes by itself in a few minutes." };
      if (order.status === "expired") return { says: ["The payment wasn’t finished in time."], more: "Nothing was ordered and nothing was charged." };
      if (order.status === "picked_up") return { says: ["Order " + n + " is picked up. Thank you."] };
      if (order.status === "cancelled") return { says: ["Order " + n + " is cancelled."], more: back || (order.paid ? "Your money is on its way back to your card." : "") };
      if (order.status === "ready") return { says: [n + " is ready. It’s on the pickup shelf at the end of the counter."], more: "Walk past the line. Your bag has your number on it." };
      if (order.status === "making") return { says: ["We’re making it. Ready about " + time + "."], more: "We’ll email you when it’s on the shelf. This page updates too." };
      const tell = "We’ll email you when it’s on the shelf. This page updates too.";
      if (!today) return { says: ["You’re number " + n + " on " + say.dayOf(when) + ". Ready at " + time + "."], more: tell };
      const isLater = saw && saw.number && saw.number !== n, same = isLater && saw.at && at(saw.at) === time;
      const ready = (same ? "Still ready about " : order.asap ? "Ready about " : "Ready at ") + time + ".";
      const ahead = !place || !order.asap ? "" : place.ahead ? place.ahead + " ahead of you. " : "You’re next. ";
      return { says: ["You’re number " + n + ". " + (isLater ? "Somebody paid a moment before you. " : "") + ready], more: ahead + tell };
    }

    // ---------------------------------------------------------------- the slip

    function draw() {
      const next = JSON.stringify([error, order, can, back, isWaiting]);
      box.hidden = !token || (!order && !error);
      if (next === shown || isAsking || !order || error) { if (error) box.hidden = true; return; }
      const held = box.contains(document.activeElement) ? document.activeElement.dataset.at : null;
      shown = next;
      const list = make("ul", "lines");
      list.append(...order.lines.map(row));
      const table = make("table", "sums"), body = make("tbody"), cap = make("caption", "sr", "What you paid");
      table.append(cap, body);
      sums(core, body, order.quote, "Paid by card");
      const who = order.contact || {};
      box.replaceChildren(acts(), make("div", "ask-box"), list, table,
        make("p", "note", "For " + who.firstName + (who.email ? ". Number and receipt to " + who.email : "") + "."), ...demo());
      if (held) { const again = box.querySelector('[data-at="' + held + '"]'); if (again) again.focus({ preventScroll: true }); }
    }

    function row(line) {
      const li = make("li"), size = (line.variants[0] || {}).name;
      li.append(make("p", "what", (line.qty > 1 ? line.qty + " × " : "") + line.name + (size ? ", " + size.toLowerCase() : "")), make("p", "sum", say.plain(line.totalCents)));
      if (line.options.length) li.append(make("p", "how", line.options.map(function (o, i) { return i ? o.name.charAt(0).toLowerCase() + o.name.slice(1) : o.name; }).join("; ")));
      return li;
    }

    function acts() {
      const all = make("p", "acts"), when = due();
      if (!LIVE.includes(order.status)) return all;
      all.append(link("tel:" + shop.phone, "Call the counter"));
      if (["received", "making"].includes(order.status) && when - core.time.now() > SOON) {
        const day = core.time.parts(when).date;
        const file = link(core.ics({ ref: order.number + ", " + day, start: when, end: when + 10 * 60000, lines: order.lines }), "Add to calendar");
        file.download = "ostuni-order-" + order.number + ".ics";
        all.append(file);
      }
      if (can.cancel) {
        const ask = press("Cancel this order", "text", askCancel);
        ask.dataset.at = "cancel";
        all.append(ask);
      }
      return all;
    }

    /* What cancelling gives back stands above the button that does it. */
    function askCancel() {
      const place_ = box.querySelector(".ask-box"), q = order.quote, wrong = make("p", "wrong");
      isAsking = true;
      const head = make("h2", "", "Cancel order " + order.number + "?");
      head.tabIndex = -1;
      const card = order.paid ? dollars(order.paid) + " goes back to your card" : "", gift = q.giftCents ? dollars(q.giftCents) + " goes back on your gift card" : "";
      const yes = press("Yes, cancel it", "go", async function () {
        if (yes.getAttribute("aria-disabled") === "true") return;
        yes.setAttribute("aria-disabled", "true");
        put(yes, "One moment");
        const answer = await core.order.cancel(token);
        isAsking = false;
        if (answer.ok) {
          const came = [answer.refundedCents ? dollars(answer.refundedCents) + " is on its way back to your card." : "", q.giftCents ? dollars(q.giftCents) + " is back on your gift card." : ""].filter(Boolean).join(" ");
          back = came || "Nothing was charged.";
          order = answer.order;
          can = {};
          draw();
          changed(true);
          return;
        }
        isAsking = true;
        tooLate(answer.error.message);
      });
      const no = press("Keep my order", "text", shut);
      place_.replaceChildren(head, make("p", "", (card && gift ? card + ", and " + gift : card || gift || "Nothing was charged") + "."), wrong, yes, no);
      place_.onkeydown = function (event) { if (event.key === "Escape") { event.stopPropagation(); shut(); } };
      head.focus({ preventScroll: true });
      place_.scrollIntoView({ block: "nearest" });
    }
    function tooLate(words) {
      const wrong = make("p", "wrong", words);
      wrong.setAttribute("role", "alert");
      box.querySelector('[data-at="cancel"]').hidden = true;
      box.querySelector(".ask-box").replaceChildren(wrong, press("Close", "text", shut));
    }
    function shut() {
      isAsking = false;
      box.querySelector(".ask-box").replaceChildren();
      shown = "";
      draw();
      const ask = box.querySelector('[data-at="cancel"]');
      if (ask) ask.focus({ preventScroll: true });
      changed();
    }
    const dollars = say.dollars;

    /* Only in a demo: nothing is emailed, and nobody stands at the counter. */
    function demo() {
      if (core.mode !== "demo") return [];
      const out = [];
      if (isLive()) {
        const mail = make("p"), shopSide = make("p"), here = link((shop.links.order || "") + "#o=" + token, "Open it here"), owner = link("owner.html", "owner’s page");
        here.target = owner.target = "_blank";
        here.rel = owner.rel = "noopener";
        mail.append("In the real one a link to this page comes by email. ", here, ".");
        shopSide.append("Nobody is at the counter in a demo. Start this order yourself on the ", owner, " (PIN " + shop.demoPin + ") and watch the number here.");
        out.push(mail, shopSide);
      }
      out.push(make("p", "", core.previewLine()));
      const note = make("div", "demo-note");
      note.append(...out);
      return [note];
    }

    return {
      open: open, close: close, words: sentence, directions: directions,
      get on() { return !!token; },
      get token() { return token; },
      get isOver() { return !!token && !isLive(); },
      get isReady() { return !!order && order.status === "ready"; },
      get isWaiting() { return isLive() && (!order || order.status === "pending"); },
      get number() { return order ? order.number : null; },
      get day() { return order && !say.isToday(due()) ? due() : null; }
    };
  }

  window.Ticket = { make: make_ };
})();
