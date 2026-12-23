/* The host's desk: what the guest page and the booking page both need.

   Desk(core) gives the words for days, times, tables and holds, small helpers to build the page, the payment step in
   this restaurant's words, and the lit plan with one table on it. */
(function (root) {
  "use strict";

  const WORDS = ["none", "one", "two", "three", "four", "five", "six"];
  const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  root.Desk = function (core) {
    // ---- building the page. Text goes in as text.

    function curl(text) { return typeof text === "string" ? text.replace(/(\w)'(?=\w)/g, "$1\u2019").replace(/(\d) (?=[AP]M\b)/g, "$1\u00a0") : text; }
    function make(tag, more, inside) {
      const node = document.createElement(tag);
      Object.assign(node, more || {});
      if (inside !== undefined) node.append.apply(node, [].concat(inside).filter(function (one) { return one !== null && one !== undefined; }).map(curl));
      return node;
    }
    function put(node, text) { if (node && node.textContent !== curl(text)) node.textContent = curl(text); }
    function button(words, act, more) { return make("button", Object.assign({ type: "button", onclick: act }, more), words); }
    function anchor(words, href, more) { return make("a", Object.assign({ className: "link", href: href }, more), words); }
    function lines(list) { return list.filter(Boolean).map(function (text) { return make("p", {}, text); }); }
    function aim(node) { if (!node) return; if (!node.hasAttribute("tabindex")) node.tabIndex = -1; node.focus({ preventScroll: true }); }

    /* One press, one call. The button keeps its size and can not be pressed again until the answer is in. */
    async function working(node, task) {
      if (node.getAttribute("aria-disabled") === "true") return null;
      const words = node.textContent;
      node.setAttribute("aria-disabled", "true");
      node.textContent = "One moment";
      try { return await task(); }
      finally { node.removeAttribute("aria-disabled"); if (node.textContent === "One moment") node.textContent = words; }
    }

    // ---- days and times

    function dayNumber(date) { return Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8)) / 86400000; }
    function ahead(date) { return dayNumber(date) - dayNumber(core.time.today()); }
    function weekday(date) { return WEEK[new Date(dayNumber(date) * 86400000).getUTCDay()]; }
    function calendarDay(date) { return core.time.label(core.time.toMs(date, 720), "date").replace(/, \d{4}$/, ""); }
    function isNear(date) { const n = ahead(date); return n >= 0 && n < 7; }
    /* "tonight" "tomorrow" "Saturday" "January 9" */
    function dayWord(date) {
      const n = ahead(date);
      return n === 0 ? "tonight" : n === 1 ? "tomorrow" : isNear(date) ? weekday(date) : calendarDay(date);
    }
    /* the day by its name in a sentence: "Thursday", "January 9" */
    function dayName(date) { return isNear(date) ? weekday(date) : calendarDay(date); }
    function bare(ms) { return core.time.label(ms, "time").replace(/\s?[AP]M$/i, ""); }
    function dateOf(ms) { return core.time.parts(ms).date; }
    function whenOf(ms) { return dayName(dateOf(ms)) + " at " + bare(ms); }
    function minutesTo(ms) { return Math.max(1, Math.round((ms - core.time.now()) / 60000)); }
    function minuteWords(n) { return n + (n === 1 ? " minute" : " minutes"); }

    // ---- tables and guests

    function tables() { return core.shop.resources.filter(function (one) { return one.kind === "table"; }); }
    function tableOf(id) { return tables().find(function (one) { return one.id === id; }) || null; }
    function guests(n) { return n === 1 ? "one guest" : (WORDS[n] || n) + "\u00a0guests"; }
    function capital(text) { return text.charAt(0).toUpperCase() + text.slice(1); }

    // ---- the hold, in words. Every number comes from the quote.

    function untilWords(ms, start) {
      const time = core.time.label(ms, "time"), day = dateOf(ms);
      if (day === core.time.today()) return time;
      return day === dateOf(start) ? time + " that day" : core.time.label(ms, "full");
    }
    /* The free time of someone who books late is the few minutes of grace after booking. */
    function lateWords(quote, start) {
      const terms = quote.policy, hours = terms.cancelHours;
      if (!terms.cancelBy || start - core.time.now() > hours * 3600000 || terms.cancelBy <= core.time.now()) return "";
      return "This is inside " + hours + " hours. You can still cancel free until " + bare(terms.cancelBy) + ". After that the " + core.money(terms.lateFeeCents) + " is charged.";
    }
    function holdWords(quote) {
      const cents = core.money(quote.holdCents);
      return quote.holdWhen === "later" && quote.holdAt > core.time.now()
        ? "Your card is saved now. On " + core.time.label(quote.holdAt, "day") + ", " + cents + " is held on it, not charged."
        : cents + " is held on your card, not charged.";
    }

    // ---- the payment step

    /* what: "booking", "card", "gift". about: { table, until (ms), cents }. -> { promise, destroy } */
    function pay(place, payment, what, about) {
      const demo = core.mode === "demo", table = about.table ? about.table.name : "";
      const cents = core.money(payment.mode === "hold" ? payment.holdCents : payment.amountCents);
      const refused = function () {
        if (what !== "booking") return "The bank said no. Nothing was charged. Try again, or use another card.";
        const left = about.until - core.time.now();
        return "The bank refused the hold. Nothing was held and nothing was charged. " +
          (left > 30000 ? table + " is still yours for " + minuteWords(minutesTo(about.until)) + ", so try another card." : "Try another card.");
      };
      const bank = "Your bank wants to check it\u2019s you. Finish that step and we\u2019ll " + (what === "booking" ? "hold the table." : "do the rest.") + (demo ? " In this preview, press the button again." : "");
      const text = {
        title: "Payment", title_hold: "The hold", title_setup: "Your card", loading: "Opening the card step",
        hold_booking: "Hold " + cents + " for " + table.toLowerCase(), setup_booking: "Save my card for " + table.toLowerCase(),
        setup: "Save this card", pay: "Pay " + cents,
        kept: table + " is yours for {minutes} minutes while you finish.",
        held: cents + " is held, not charged.", saved: "Your card is saved.", restart: "Go back",
        error_needs_action: bank
      };
      // Asked for at the moment of the refusal, so that the minutes are right.
      ["declined", "error_payment_failed"].forEach(function (key) { Object.defineProperty(text, key, { enumerable: true, get: refused }); });
      return core.parts.pay(place, payment, {
        what: what, token: about.token, level: 3, text: text,
        appearance: { theme: "flat", variables: { colorPrimary: "#6b1d2e", colorBackground: "#fffdf8", colorText: "#2b0a12", colorDanger: "#2b0a12", borderRadius: "0px", fontSizeBase: "17px" } }
      });
    }

    // ---- one table on the plan, for a booking that is made

    /* The whole room, dark but for this table, and the sun where it will be. */
    function roomWith(table, start) {
      const canvas = make("canvas"), svg = root.Room.make("svg", { role: "img", "aria-label": table.name + ", " + table.where + ", on the floor plan" });
      canvas.setAttribute("aria-hidden", "true");
      root.Room.draw(svg, core.shop);
      const mine = svg.querySelector('[data-id="' + table.id + '"]');
      mine.setAttribute("class", "table is-free is-chosen");
      mine.querySelector(".time").textContent = bare(start);
      const box = make("div", { className: "plan mine-plan" }, make("div", { className: "floor" }, [canvas, svg]));
      requestAnimationFrame(function () {
        const lamp = box.isConnected && root.Room.light(canvas, core.shop), level = {};
        level[table.id] = 1.5;
        if (lamp) lamp.show({ level: level, at: start, hush: true }, 900);
      });
      return box;
    }

    /* A table by lamplight, cut from the picture of the room. w and h in rem, wide: how many units of the plan are to be seen. */
    function look(table, w, h, wide) {
      const node = make("span", { className: "look" }), spot = root.Room.spot(table.plan), view = root.Room.view, k = w / wide;
      const x = Math.max(view.x, Math.min(spot.x + spot.w / 2 - wide / 2, view.x + view.w - wide)), tall = h / k, y = Math.max(view.y, Math.min(spot.y + spot.h / 2 - tall / 2, view.y + view.h - tall));
      Object.assign(node.style, { width: w + "rem", height: h + "rem", backgroundSize: view.w * k + "rem auto", backgroundPosition: (view.x - x) * k + "rem " + (view.y - y) * k + "rem" });
      node.setAttribute("aria-hidden", "true");
      return node;
    }

    /* The gift card itself, as it stands on the page where it is bought. */
    function giftCard(to, cents) {
      const node = make("div", { className: "gift-card" }, [make("span", {}, to ? "For " + to : "Damson"), make("span", {}, core.money(cents))]);
      node.setAttribute("aria-hidden", "true");
      return node;
    }

    function chip(ms) { return make("span", { className: "chip" }, bare(ms)); }

    function calendar(booking, words) {
      return anchor(words || "Add to calendar", core.ics(booking), { download: "damson-" + booking.ref + ".ics" });
    }
    function directions() {
      const a = core.shop.address;
      const where = [a.line1, a.city, a.region + " " + a.postal].join(", ");
      return anchor("Get directions", core.shop.mapsUrl || "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(where), { rel: "noopener" });
    }
    function phone(words) { return anchor((words === undefined ? "Call " : words) + core.shop.phoneLabel, "tel:" + core.shop.phone); }
    function preview() { return core.mode === "demo" ? make("p", { className: "c-note" }, core.previewLine()) : null; }
    /* A link the restaurant would have sent. In a demo there is no email, so it is on the page. */
    function wouldEmail(href, words) {
      return core.mode === "demo" ? make("p", { className: "letter" }, ["On the real site this comes by email. ", anchor(words || "Open it here", href)]) : null;
    }

    return {
      WORDS: WORDS, curl: curl, make: make, put: put, button: button, anchor: anchor, lines: lines, aim: aim, working: working,
      dayNumber: dayNumber, ahead: ahead, weekday: weekday, calendarDay: calendarDay, dayWord: dayWord, dayName: dayName, bare: bare, dateOf: dateOf, whenOf: whenOf,
      minutesTo: minutesTo, minuteWords: minuteWords, tables: tables, tableOf: tableOf, guests: guests, capital: capital,
      untilWords: untilWords, lateWords: lateWords, holdWords: holdWords, pay: pay, roomWith: roomWith, look: look, giftCard: giftCard, chip: chip,
      calendar: calendar, directions: directions, phone: phone, preview: preview, wouldEmail: wouldEmail
    };
  };
})(window);
