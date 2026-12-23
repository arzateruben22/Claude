/* What the front page and the bookings page have in common: building pieces of page, dates in words, the row of arrivals,
   a labelled field and the payment step. Bits(core) gives the functions; nothing here keeps anything. */
(function () {
  "use strict";

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  window.Bits = function (core) {
    const site = window.SHOP.site;

    /* make("p.note", "words", { onclick }, child, child). Words only ever go on the page as text. */
    /* The words stand in the files, and come from the core, with the typewriter's apostrophe. People read the curved one. */
    function typeset(text) { return typeof text === "string" ? text.replace(/([A-Za-z0-9])'(?=[A-Za-z\s]|$)/g, "$1\u2019") : text; }
    function make(what, text, props) {
      const bits = what.split("."), node = document.createElement(bits[0]);
      if (bits.length > 1) node.className = bits.slice(1).join(" ");
      if (text !== null && text !== undefined && text !== "") node.textContent = typeset(text);
      Object.keys(props || {}).forEach(function (key) {
        const value = props[key];
        if (value === null || value === undefined) return;
        if (key.indexOf("on") === 0) node.addEventListener(key.slice(2), value);
        else if (key in node && typeof value !== "string") node[key] = value;
        else node.setAttribute(key, value);
      });
      for (let i = 3; i < arguments.length; i += 1) if (arguments[i]) node.append(typeset(arguments[i]));
      return node;
    }
    function button(look, text, key, act, props) {
      return make("button." + look, text, Object.assign({ type: "button", "data-key": key, onclick: act }, props));
    }
    function digits(text) { return String(text).replace(/\D/g, "").slice(0, 5); }
    function isEmail(text) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text.trim()); }

    /* One choice out of a few: arrow keys move along it, one stop in the tab order. */
    function group(tag, label, picks) {
      const box = make(tag, "", { role: "radiogroup", "aria-label": label });
      const chosen = picks.find(function (one) { return one.getAttribute("aria-checked") === "true"; }) || picks[0];
      picks.forEach(function (one) { one.setAttribute("role", "radio"); one.tabIndex = one === chosen ? 0 : -1; box.append(one); });
      box.addEventListener("keydown", function (event) {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        const at = picks.indexOf(document.activeElement);
        if (!step || at < 0) return;
        event.preventDefault();
        const next = picks[(at + step + picks.length) % picks.length];
        picks.forEach(function (one) { one.tabIndex = one === next ? 0 : -1; });
        next.focus();
        if (!next.classList.contains("time") && !next.classList.contains("date")) next.click();     // a time and a date wait for Enter
      });
      return box;
    }

    /* ---------- dates, times, words ---------- */

    function dow(date) { return new Date(date + "T12:00:00Z").getUTCDay(); }
    function short(date) { return MONTHS[Number(date.slice(5, 7)) - 1] + " " + Number(date.slice(8, 10)); }
    function long(date) { return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z")); }
    function dateOf(ms) { return core.time.parts(ms).date; }
    function clock(minutes) {
      const h = Math.floor(minutes / 60) % 24, m = minutes % 60;
      return (h % 12 || 12) + ":" + String(m).padStart(2, "0");
    }
    function minutesOf(ms) { return core.time.parts(ms).minutes; }
    function span(minutes) {
      const h = Math.floor(minutes / 60), m = minutes % 60;
      return !h ? m + " min" : h + " h" + (m ? " " + String(m).padStart(2, "0") : "");
    }
    /* The customer sees the half hour in which the van arrives, and the time the work is done counted from the end of it. */
    function arrival(slot) { const from = minutesOf(slot.start); return clock(from) + " to " + clock(from + site.windowMinutes); }
    function doneBy(slot, minutes) { return clock(minutesOf(slot.start) + site.windowMinutes + minutes); }
    function list(words) { return words.length > 1 ? words.slice(0, -1).join(", ") + " and " + words[words.length - 1] : words[0] || ""; }

    /* "Inside & Out, SUV" and what was added to it. */
    function lineName(line) {
      const size = (line.variants || []).map(function (one) { return one.name; }).join(", ");
      return line.name + (size ? ", " + size : "");
    }
    function carWords(car) { return car ? [car.year, car.make, car.model].filter(Boolean).join(" ") : ""; }
    function phoneWords(text) { const d = text.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) : text; }
    function addressWords(a) { return a ? [a.line1, a.line2, a.city, a.postal].filter(Boolean).join(", ") : ""; }

    /* ---------- pieces ---------- */

    function bill(rows) {
      const table = make("table.bill"), body = make("tbody");
      rows.filter(Boolean).forEach(function (one) {
        const row = make("tr" + (one[2] ? "." + one[2] : ""));
        row.append(make("th", one[0], { scope: "row" }), make("td", one[1]));
        body.append(row);
      });
      table.append(body);
      return table;
    }

    /* The arrival that was picked, as it looked when it was pressed: green, beside the road. */
    function stop(slot, minutes) {
      const box = make("div.time.is-kept", "", {}, make("b", arrival(slot)), minutes ? make("span", "done by " + doneBy(slot, minutes)) : null);
      return make("div.times", "", {}, make("ul", "", {}, make("li", "", {}, box)));
    }

    /* A label, the field, and the sentence about a mistake above it, where a thumb does not cover it. */
    function input(id, label, value, props, says, hint) {
      const more = Object.assign({}, props), tall = more.tall, box = make("div.field"), name = make("label", label, { for: id });
      if (more.optional) name.append(make("i", " (optional)"));
      delete more.optional;
      delete more.tall;
      const field = make(tall ? "textarea" : "input", "", Object.assign({ id: id, "data-key": id }, tall ? {} : { type: "text" }, more));
      if (tall) field.rows = 2;
      field.value = value || "";
      const about = [];
      box.append(name);
      if (says) {
        box.append(make("div.is-wrong", says, { id: id + "-wrong", role: "alert" }));
        field.setAttribute("aria-invalid", "true");
        about.push(id + "-wrong");
      }
      box.append(field);
      if (hint) { box.append(make("p.hint", hint, { id: id + "-hint" })); about.push(id + "-hint"); }
      if (about.length) field.setAttribute("aria-describedby", about.join(" "));
      return box;
    }
    function tick(id, words, on, act) {
      const box = make("label.agree"), field = make("input", "", { type: "checkbox", id: id, "data-key": id });
      field.checked = !!on;
      field.addEventListener("change", function () { act(field.checked); });
      box.append(field, make("span", words));
      return box;
    }

    /* While an answer is on its way the button keeps its place and says so, and a second press does nothing. */
    async function working(node, task) {
      if (node.getAttribute("aria-disabled") === "true") return null;
      const words = node.textContent;
      node.setAttribute("aria-disabled", "true");
      node.textContent = "One moment";
      let answer;
      try { answer = await task(); } catch (error) { answer = { ok: false, error: { code: "server", message: "That didn’t get through. Try again, or text us." } }; }
      node.removeAttribute("aria-disabled");
      node.textContent = typeset(words);
      return answer;
    }

    /* ---------- the payment step ----------
       The core draws it, in this site's colours: Stripe's own form when the shop is live, a labelled stand-in in the demo. */

    function mount(place, payment, keep) {
      const font = function (weight) {
        return { family: "Barlow", weight: weight, src: "url(" + new URL("fonts/barlow-latin-" + weight + "-normal.woff2", location.href).href + ")" };
      };
      return core.pay.mount(place, payment, {
        summary: false, keep: keep || null, fonts: [font("400"), font("600")],
        appearance: {
          theme: "flat", labels: "above",
          variables: { fontFamily: "Barlow, Arial, sans-serif", fontSizeBase: "17px", colorPrimary: "#0C5A3C", colorBackground: "#ffffff", colorText: "#1C1D1A", colorDanger: "#A3241C", borderRadius: "0px" },
          rules: { ".Input": { border: "2px solid #1C1D1A", boxShadow: "none" }, ".Input:focus": { outline: "3px solid #1C1D1A", outlineOffset: "2px" }, ".Label": { fontWeight: "600" }, ".Tab": { border: "2px solid #1C1D1A" } }
        }
      });
    }
    /* A refusal of the payment step in this shop's words. */
    function payWords(error) {
      if (error.code === "payment_failed" && !error.final) return "That card didn’t work, and no money moved. Try it again or use another.";
      if (error.code === "server" && navigator.onLine === false) return "You’re offline, so nothing was sent. Try again when you’re back.";
      return error.message;
    }

    /* In the demo no email goes out, so the page shows the link it would have carried. */
    function mailed(words, links) {
      if (core.mode !== "demo") return null;
      const box = make("div.mailed", "", {}, make("p", words || "In the real one this comes by email."));
      links.forEach(function (one) { box.append(make("a.in", one[0], { href: one[1] })); });
      return box;
    }
    function preview() {
      return core.mode === "demo" ? make("p.c-note", "Preview. This is not sent to the shop. Nothing is booked or charged.") : null;
    }

    return {
      DAYS: DAYS, make: make, button: button, digits: digits, isEmail: isEmail, group: group, dow: dow, short: short, long: long, dateOf: dateOf, clock: clock,
      typeset: typeset, minutesOf: minutesOf, span: span, arrival: arrival, doneBy: doneBy, list: list, lineName: lineName, carWords: carWords, addressWords: addressWords, phoneWords: phoneWords,
      bill: bill, stop: stop, input: input, tick: tick, working: working, mount: mount, payWords: payWords, mailed: mailed, preview: preview
    };
  };
})();
