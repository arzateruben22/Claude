/* What the front page and the account page share: words, times, the drawn bread, the box, and the two steps both of
   them can show, an order and a payment.

   window.Bag(core) gives all of it for one shop. Nothing here keeps a choice. */
(function (root) {
  "use strict";

  const SVG = "http://www.w3.org/2000/svg";
  const FACES = [0, 3, 1, 4, 2, 5];                // the order of the six drawings of a kind, so that no two neighbours match
  const TURN = [-4, 5, 11, -7, 3, -10, 8, -2];     // how the pieces lie on the tray, in degrees
  const DOZEN = [0, 5, 6, 3, 9, 1, 4, 10, 2, 11, 0, 6];         // the picture of a dozen, by drawing
  const WITHOUT = { "no-lard": [5, 10], "no-chocolate": [1, 10], "no-nuts": [] };
  const MINUTE = 60000;

  root.Bag = function (core) {
    const doc = root.document;

    // ---------------------------------------------------------------- words, money, times

    /* Type set by hand, for words that come from elsewhere: the curved mark, and a time that keeps its AM or PM. */
    const curl = function (words) {
      return String(words).replace(/([A-Za-z])'(?=[A-Za-z])/g, "$1\u2019").replace(/(\d) (?=[AP]M\b)/g, "$1\u00a0");
    };

    /* The same for whatever the shared parts write into a place, now and later. */
    function typeset(place) {
      const walk = function (from) {
        const texts = doc.createTreeWalker(from, 4);          // 4: text only
        for (let node = from.nodeType === 3 ? from : texts.nextNode(); node; node = texts.nextNode()) {
          const words = node.nodeValue, better = curl(words);
          if (better !== words && !/^(TEXTAREA|STYLE|SCRIPT)$/.test(node.parentNode ? node.parentNode.nodeName : "")) node.nodeValue = better;
        }
      };
      new MutationObserver(function (news) {
        news.forEach(function (one) { if (one.type === "characterData") walk(one.target); else one.addedNodes.forEach(walk); });
      }).observe(place, { childList: true, characterData: true, subtree: true });
    }

    /* An element with its words. Words only ever go on the page as text. */
    function make(tag, look, words) {
      const node = doc.createElement(tag);
      if (look) node.className = look;
      if (words !== undefined && words !== null) node.textContent = curl(words);
      return node;
    }

    function button(look, words, press) {
      const node = make("button", look, words);
      node.type = "button";
      node.addEventListener("click", press);
      return node;
    }

    function link(words, href) {
      const node = make("a", "link", words);
      node.href = href;
      return node;
    }

    const byId = function (id) { return doc.getElementById(id); };
    const money = function (cents) { return core.moneyExact(cents); };
    const short = function (cents) { return money(cents).replace(".00", ""); };      // where it is said, not added up
    const itemOf = function (id) { return core.shop.items.find(function (item) { return item.id === id; }); };
    const serviceOf = function (id) { return core.shop.services.find(function (service) { return service.id === id; }); };
    const some = function (n, item) { return n + " " + (n === 1 ? item.one : item.many); };
    const pieces = function (n) { return n + (n === 1 ? " piece" : " pieces"); };
    const phone = function () { return core.shop.phoneLabel.replace(" ", "\u00a0"); };
    const isEmail = function (text) { return /^\S+@\S+\.\S{2,}$/.test(text.trim()); };
    const hasName = function (text) { return text.trim().length > 0; };

    /* "3:00", the way a time is said at the counter. The morning says AM only where it could be mistaken. */
    function clock(ms, full) {
      const words = core.time.label(ms, "time");
      return full ? words.replace(":00", "") : words.replace(/ [AP]M$/, "");
    }

    function minutesLeft(until) { return Math.max(1, Math.round((until - core.time.now()) / MINUTE)); }

    function directions() {
      const at = core.shop.address;
      return core.shop.mapsUrl || "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(at.line1 + ", " + at.city + ", " + at.region + " " + at.postal);
    }

    // ---------------------------------------------------------------- forms

    /* Marks the first empty or wrong field, says why under it, and puts the keyboard there. */
    function checkFields(fields) {
      let first = null;
      fields.forEach(function (one) {
        const input = byId(one[0]);
        const isGood = one[1](input.value);
        markField(input, isGood ? "" : one[2]);
        if (!isGood) first = first || input;
      });
      if (first) first.focus();
      return !first;
    }

    function markField(input, words) {
      const old = input.parentNode.querySelector(".wrong");
      if (old) old.remove();
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      if (!words) return;
      const line = make("span", "wrong", words);
      line.id = input.id + "-wrong";
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", line.id);
      input.after(line);
      input.addEventListener("input", function () { markField(input, ""); }, { once: true });
    }

    /* One press, one call. It keeps the focus, says that it is working, and does nothing when pressed again. */
    async function working(node, task) {
      if (node.dataset.busy) return null;
      const words = node.textContent;
      node.dataset.busy = "yes";
      node.setAttribute("aria-disabled", "true");
      node.textContent = "One moment";
      let answer;
      try {
        answer = await task();
      } catch (err) {
        if (root.console) console.error(err);
        answer = { ok: false, error: { code: "server", message: "", field: null } };
      }
      delete node.dataset.busy;
      node.removeAttribute("aria-disabled");
      node.textContent = words;
      return answer;
    }

    /* A refusal that is about no field, in this shop's words. Whatever is not here has a good sentence of its own. */
    function sentence(error) {
      const own = {
        server: navigator.onLine === false ? "You’re offline. Nothing was sent. Try again when you’re back online."
          : "We couldn’t reach the shop just now, and nothing was charged. Try again, or call " + phone() + ".",
        rate_limited: "That was a lot of tries in a row. Wait a few minutes, or call " + phone() + ".",
        gift_empty: "There isn’t enough left on that gift card any more. Check the total and send it again.",
        expired: "That took longer than we could set it aside. Nothing was charged. Send it again."
      };
      const said = error.code === "rate_limited" && error.message ? error.message : own[error.code];
      return curl(said || error.message || own.server);
    }

    // ---------------------------------------------------------------- bread

    function face(n) { return FACES[(n + Math.floor(n / 6) * 2) % 6]; }

    function piece(item, n) {
      const node = make("i", "pc");
      node.style.setProperty("--k", item.drawing);
      node.style.setProperty("--v", face(n));
      const flat = doc.createElementNS(SVG, "svg");
      const use = doc.createElementNS(SVG, "use");
      use.setAttribute("href", "#b" + item.drawing);
      flat.setAttribute("viewBox", "0 0 100 100");
      flat.append(use);
      node.append(flat);
      return node;
    }

    /* The pieces on a tray. What already lies there stays where it is. */
    function lay(place, ids) {
      const have = Array.from(place.querySelectorAll(".pc"));
      const same = have.length <= ids.length && have.every(function (node, i) { return node.dataset.id === ids[i]; });
      if (!same) place.replaceChildren();
      ids.slice(same ? have.length : 0).forEach(function (id, i) {
        const n = (same ? have.length : 0) + i;
        const node = piece(itemOf(id), n);
        node.dataset.id = id;
        node.style.setProperty("--lie", TURN[n % TURN.length] + "deg");
        place.append(node);
      });
    }

    /* [{ id, qty }] as single pieces, the ones the shop still knows. */
    function piecesOf(lines) {
      return lines.reduce(function (every, line) {
        return itemOf(line.id) ? every.concat(Array(line.qty || 1).fill(line.id)) : every;
      }, []);
    }

    /* The box as it is packed. more: { out: option ids, writing, label: the lines on its tag once it is somebody's } */
    function carton(place, id, more) {
      const base = make("div", "base");
      const drawn = function (k, i) { return piece({ drawing: k }, i + (i > 5 ? 1 : 0)); };
      if (id === "box-dozen") {
        const no = (more.out || []).reduce(function (every, one) { return every.concat(WITHOUT[one] || []); }, []);
        const yes = DOZEN.filter(function (k) { return !no.includes(k); });
        DOZEN.forEach(function (k, i) { base.append(drawn(no.includes(k) ? yes[(i * 2 + 1) % yes.length] : k, i)); });
      } else if (id === "box-bolillos") {
        base.classList.add("dense");
        for (let i = 0; i < 24; i += 1) base.append(drawn(7, i));
      } else {
        base.classList.add("cake");
        base.append(cake(more.writing || ""));
      }
      place.replaceChildren(make("div", "lid"), base);
      if (more.label) place.append(tag(more.label));
    }

    /* The white tag the shop writes a name on. The first line is the big one. */
    function tag(lines) {
      const node = make("p", "name-tag");
      lines.filter(Boolean).forEach(function (line, i) { node.append(make(i ? "span" : "b", "", line)); });
      return node;
    }

    /* The quarter sheet: cream, a piped edge, cinnamon, and the words as they are typed. */
    function cake(words) {
      const draw = function (tag, more) {
        const node = doc.createElementNS(SVG, tag);
        Object.keys(more).forEach(function (name) { node.setAttribute(name, more[name]); });
        return node;
      };
      const svg = draw("svg", { viewBox: "0 0 360 250" });
      svg.append(draw("rect", { x: 4, y: 12, width: 352, height: 236, fill: "#D9A95E" }), draw("rect", { x: 4, y: 4, width: 352, height: 232, fill: "#FCF3E5" }));
      for (let i = 0; i < 70; i += 1) {                    // cinnamon, thicker toward the middle
        const a = i * 2.4, r = Math.sqrt(i / 70) * 98;
        svg.append(draw("circle", { cx: 180 + Math.cos(a) * r * 1.35, cy: 120 + Math.sin(a) * r * .8, r: 1 + (i * 7 % 5) * .32, fill: "#C99A72", opacity: words ? .35 : .8 }));
      }
      const dot = function (x, y) {
        svg.append(draw("circle", { cx: x + 1, cy: y + 3, r: 9, fill: "#D8C0A4" }), draw("circle", { cx: x, cy: y, r: 9, fill: "#FFFEFB" }),
          draw("path", { d: "M" + (x - 5) + " " + (y + 1) + "a5 5 0 0 0 10-1a3.4 3.4 0 0 0-6.6-.6", fill: "none", stroke: "#DCC8B0", "stroke-width": 1.5 }));
      };
      for (let i = 0; i <= 22; i += 1) { dot(15 + i * 15, 16); }
      for (let i = 1; i <= 13; i += 1) { dot(15, 16 + i * 14.9); dot(345, 16 + i * 14.9); }
      for (let i = 0; i <= 22; i += 1) { dot(15 + i * 15, 224); }
      if (words) {
        const rows = [];
        words.split(/\s+/).forEach(function (word) {
          const at = rows.length - 1;
          if (at >= 0 && (rows[at] + " " + word).length <= 15) rows[at] += " " + word; else rows.push(word);
        });
        const most = Math.max.apply(null, rows.map(function (row) { return row.length; }));
        const size = Math.min(44, 520 / most, 150 / rows.length);
        rows.forEach(function (row, i) {
          const text = draw("text", { x: 180, y: 120 + size * .34 + (i - (rows.length - 1) / 2) * size * 1.05, "text-anchor": "middle" });
          text.style.fontSize = size + "px";
          text.textContent = row;
          svg.append(text);
        });
      }
      return svg;
    }

    /* A gift card is a box with as many vanilla conchas in it as the money buys today. */
    function conchasFor(cents) { return Math.floor(cents / core.shop.items[0].priceCents); }

    function giftBox(place, cents, label) {
      const concha = core.shop.items[0];
      const n = conchasFor(cents);
      const drawn = Math.min(n, 44);                       // a box holds only so many. The words say the rest
      const base = make("div", "base gift-base");
      base.style.setProperty("--across", drawn <= 8 ? 4 : drawn <= 15 ? 5 : drawn <= 24 ? 6 : 8);
      for (let i = 0; i < drawn; i += 1) base.append(piece(concha, i));
      place.replaceChildren(make("div", "lid"), base);
      if (label) place.append(tag(label));
    }

    /* The bread with light on it, as soon as the page has time for it. */
    function light() {
      if (!root.Pan) return;
      root.Pan.light(function (address) {
        doc.documentElement.style.setProperty("--bread", "url(" + address + ")");
        doc.documentElement.classList.add("lit");
      });
    }

    // ---------------------------------------------------------------- the payment step

    /* what: "order", "booking" or "gift". started: the answer of the *.start.
       more: { title, until: how long it is set aside, still: what is kept when a card fails, back: the words of the way
       back, onBack }. Gives back the part of the core. */
    function pay(place, what, started, more) {
      const text = {
        title: more.title, pay_order: "Pay {amount}", kept: more.kept || "", paid: "{amount} is paid.", restart: more.back,
        get error_payment_failed() {
          return "That card didn’t work and you haven’t been charged." + (more.until ? " " + more.still + " for " + pieceOfTime(more.until) + "." : "") + " Try it again, or use another card.";
        },
        error_server: sentence({ code: "server" })
      };
      return core.parts.pay(place, started.payment, {
        what: what, token: started.token, text: text, level: more.level || 3, focus: true,
        appearance: { theme: "flat", variables: { colorPrimary: "#37190F", colorText: "#37190F", colorDanger: "#8E1230", colorBackground: "#FFFBF4", borderRadius: "0px", fontFamily: "Arial, sans-serif", fontSizeBase: "17px" } },
        onNext: more.onNext, onRestart: more.onBack,
        on: function (event, detail) {
          const press = place.querySelector(".c-pay__button");
          if (event === "declined" && press) setTimeout(function () { press.scrollIntoView({ block: "nearest" }); }, 0);
          if (event !== "lost") return;
          const line = place.querySelector(".c-pay__error");
          if (line && detail.error.code === "payment_failed") line.textContent = "We stopped after a few tries, and nothing was charged. " + (more.stopped || "") + " You can start again with another card, or call " + phone() + ".";
          if (more.onLost) more.onLost(detail.error);
        }
      });
    }

    function pieceOfTime(until) {
      const n = minutesLeft(until);
      return n === 1 ? "one more minute" : n + " more minutes";
    }

    // ---------------------------------------------------------------- an order, once it is paid

    const ORDER_WORDS = {
      loading: "Looking for your order",
      status_received: "We have it. Your bag will be on the shelf by the door, with your name on it.",
      status_making: "We’re bagging it now.",
      status_ready: "Your bag is on the shelf by the door. It has your name on it.",
      status_picked_up: "You have it. Enjoy.",
      status_cancelled: "This order is cancelled. The bread is back in the case.",
      status_expired: "This one was never paid, so we put the bread back. Nothing was charged.",
      pickup: "Ready about {time}", pickup_day: "Ready on {day}, about {time}",
      cancel_ask: "We put the bread back in the case and your {amount} goes back to your card.",
      cancel_ask_free: "We put the bread back in the case. What came off your gift card goes back on it.",
      cancelled_free: "Cancelled. Your gift card has its money back.",
      cancel_no: "Keep it",
      cancelled: "Cancelled. Your {amount} is on its way back to your card.",
      no_link: "Open the link in your receipt to see your order here.",
      old_link: "This link is from another day. Your receipt is in your email.",
      wrong_link: "This link doesn’t work. Use the one in your receipt, or call us."
    };

    /* The order and what happens with it, looked up again by itself. more: { level, focus, onOrder(order) } */
    function order(place, token, more) {
      const part = core.parts.order(place, token, {
        level: more.level || 2, focus: more.focus, text: ORDER_WORDS,
        on: function (what, detail) {
          const row = detail.order;
          if (!row) return;
          const title = place.querySelector(".c-order__title");
          const name = (row.contact || {}).name || (row.contact || {}).firstName;
          if (title && row.number) title.textContent = "Order " + row.number + (name ? ", for " + name.split(" ")[0] : "");
          const spoken = place.querySelector(".c-order__status");       // read out loud when it changes. Seen, it would stand there twice
          const written = place.querySelector(".c-order__state");
          if (spoken && written) spoken.classList.toggle("unseen", spoken.textContent.trim() === written.textContent.trim());
          const ways = place.querySelector(".c-order__buttons");
          if (ways && ["received", "making", "ready"].includes(row.status) && !ways.querySelector("[data-way]")) {
            const way = make("a", "c-order__link", "Get directions");
            way.href = directions();
            way.rel = "noopener noreferrer";
            way.dataset.way = "yes";
            ways.prepend(way);
          }
          if (more.onOrder) more.onOrder(row);
        }
      });
      return part;
    }

    // ---------------------------------------------------------------- the letter of a demo

    /* A demo sends nothing, so the link that would have come by email is on the page. */
    function letter(words, href) {
      if (core.mode !== "demo") return null;
      const node = make("p", "letter", "In the real one this comes by email. ");
      node.append(link(words || "Open it here", href));
      return node;
    }

    /* The box is picked up at a time of the day, so the calendar gets that half hour and not the whole day. */
    function fixCalendar(place, booking) {
      const way = place.querySelector("a[download]");
      if (way) way.href = core.ics(Object.assign({}, booking, { mode: "appointment" }));
    }

    return {
      curl: curl, typeset: typeset, short: short, make: make, button: button, link: link, byId: byId, money: money, itemOf: itemOf, serviceOf: serviceOf, some: some, pieces: pieces, phone: phone,
      isEmail: isEmail, hasName: hasName, clock: clock, minutesLeft: minutesLeft, checkFields: checkFields, markField: markField, working: working,
      sentence: sentence, piece: piece, lay: lay, piecesOf: piecesOf, carton: carton, conchasFor: conchasFor, giftBox: giftBox, light: light, pay: pay,
      order: order, letter: letter, fixCalendar: fixCalendar
    };
  };
})(window);
