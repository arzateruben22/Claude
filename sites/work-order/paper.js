/* What the work order and the customer's own page draw the same way: small elements, dates and sums in the shop's words,
   a field of the form, the red box, and the payment step.

     const paper = Paper(core);     paper.make("p", "text"), paper.dates(start, end), paper.step(place, payment, keep) ... */
window.Paper = function (core) {
  "use strict";

  const MINUTE = 60000;
  const own = window.SHOP.site;

  /* ---------- elements ---------- */

  const $ = function (id) { return document.getElementById(id); };
  const all = function (query, from) { return Array.from((from || document).querySelectorAll(query)); };

  function make(tag, text, more) {
    const node = Object.assign(document.createElement(tag), more);
    if (text !== undefined && text !== null && text !== "") node.textContent = set(text);
    return node;
  }

  /* Words as a printer would set them: a curved apostrophe, and a time that keeps its AM or PM on the same line.
     The core writes both plainly, because the same sentences go into emails and texts. */
  function set(words) {
    return String(words).replace(/(\w)'(\w)/g, "$1\u2019$2").replace(/(\d) ([AP]M)\b/g, "$1\u00a0$2");
  }

  function shape(tag, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attributes || {}).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    return node;
  }

  function mark() {
    const x = shape("svg", { viewBox: "0 0 24 24", class: "x", "aria-hidden": "true" });
    x.append(shape("path", { d: "M5 5 19 19" }), shape("path", { d: "M19 5 5 19" }));
    return x;
  }

  function tickBox() {
    const box = make("span", null, { className: "tick" });
    box.append(mark());
    return box;
  }

  function say(node, words) {
    const text = set(words || "");
    if (node.textContent !== text) node.textContent = text;
  }

  /* A button that answers one press at a time. While it works it says so, and a second press does nothing. */
  function button(words, className, press) {
    const node = make("button", words, { type: "button", className: className });
    node.addEventListener("click", function () { working(node, press); });
    return node;
  }

  function working(node, task) {
    if (node.getAttribute("aria-disabled") === "true") return undefined;
    const answer = task();
    if (!answer || typeof answer.then !== "function") return answer;
    const words = node.textContent;
    node.setAttribute("aria-disabled", "true");
    say(node, "One moment");
    const back = function () { node.removeAttribute("aria-disabled"); if (node.textContent === "One moment") say(node, words); };
    return answer.then(function (result) { back(); return result; }, function (error) { back(); throw error; });
  }

  /* ---------- sums and dates in the shop's words ---------- */

  function dollars(cents) { return core.money(cents); }
  function exact(cents) { return cents < 0 ? "-" + core.moneyExact(-cents) : core.moneyExact(cents); }

  function long(minutes) {
    if (minutes < 60) return minutes + " min";
    const rest = minutes % 60;
    return Math.floor(minutes / 60) + " h" + (rest ? " " + String(rest).padStart(2, "0") : "");
  }

  function noon(date) { return core.time.toMs(date, 720); }
  function dateOf(ms) { return core.time.parts(ms).date; }
  function dayName(date) { return core.time.label(noon(date), "day").replace(",", ""); }            // Tue Jan 5
  function shortDay(ms) { return dayName(dateOf(ms)).split(" ").slice(1).join(" "); }               // Jan 5
  function clock(ms) { return core.time.label(ms, "time"); }                                         // 8:30 AM
  function when(ms) { return dayName(dateOf(ms)) + ", " + clock(ms); }

  /* The car is promised a while after the work should be done, on a half hour. */
  function promised(end) {
    const half = 30 * MINUTE;
    return Math.ceil((end + own.marginMinutes * MINUTE) / half) * half;
  }

  function dates(start, end) {
    const list = make("dl", null, { className: "dates" });
    [["Date in", when(start)], ["Promised", clock(promised(end))]].forEach(function (row) {
      const line = make("div");
      line.append(make("dt", row[0]), make("dd", row[1], { className: "typed" }));
      list.append(line);
    });
    return list;
  }

  /* One row for the service, one for the inside, one for each extra: together they are the price of the line. */
  function rowsOf(line, withInside) {
    const inside = line.variants.find(function (one) { return one.id === "inside"; });
    const size = line.variants.find(function (one) { return one.id === "size"; });
    const cents = function (list) { return list.reduce(function (sum, one) { return sum + one.cents; }, 0); };
    const named = !size ? "" : ", " + (size.choice === "suv" ? "small SUV" : size.name.toLowerCase());
    const rows = [[line.name + named, line.unitCents - cents(line.options) - (inside && withInside ? inside.cents : 0)]];
    if (inside && withInside) rows.push(["Inside: " + inside.name.toLowerCase(), inside.cents]);
    return rows.concat(line.options.map(function (one) { return [one.name, one.cents]; }));
  }

  function sumRow(name, amount) {
    const row = make("tr");
    row.append(make("th", name, { scope: "row" }), make("td", amount));
    return row;
  }

  function carName(car) {
    return car ? [car.year, car.color, car.make, car.model].filter(Boolean).join(" ") : "";
  }

  /* ---------- the red box ---------- */

  function stamp(words, line) {
    const box = make("p", null, { className: "paid" });
    box.append(make("b", words), make("span", line));
    return box;
  }

  /* What the box says about a booking. A demo has taken no money, and says that instead. */
  function stampFor(booking, paidAt) {
    const quote = booking.quote || {}, day = paidAt ? ", " + shortDay(paidAt) : "";
    if (booking.status === "cancelled") return stamp("Canceled", booking.paid ? exact(booking.paid) + " kept" : "Nothing owed");
    if (booking.status === "no_show") return stamp("Missed", booking.paid ? exact(booking.paid) + " kept" : dayName(dateOf(booking.start)));
    if (core.mode === "demo" && booking.status !== "done") return stamp("Preview", "Not charged");
    if (!booking.due) return stamp("Paid in full", exact(booking.paid || quote.giftCents || quote.totalCents) + day);
    if (booking.paid) return stamp("Deposit paid", exact(booking.paid) + day);
    if (quote.giftCents) return stamp("Deposit paid", "Gift card");
    return stamp("Card on file", "No charge today");
  }

  function previewLine() {
    const words = core.previewLine();
    return words ? make("p", words, { className: "preview" }) : null;
  }

  /* ---------- a field of the form ---------- */

  function isEmail(text) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text); }

  function field(name, label, more, width) {
    const box = make("div", null, { className: "field " + (width || "w6") }), tag = make("label", label, { htmlFor: "f-" + name });
    const wrong = make("p", null, { className: "field__miss", id: "e-" + name, hidden: true });
    box.append(tag, make("input", null, Object.assign({ id: "f-" + name, name: name, maxLength: 120 }, more)), wrong);
    return box;
  }

  /* The shop's mark for a box that was missed: a red cross and the reason under it. No words: the mark goes. */
  function wrongField(name, words) {
    const input = $("f-" + name), box = input.closest(".field"), line = $("e-" + name), had = box.querySelector(".x");
    box.classList.toggle("is-bad", !!words);
    line.hidden = !words;
    say(line, words);
    if (words) { input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-errormessage", line.id); if (!had) box.append(mark()); }
    else { input.removeAttribute("aria-invalid"); input.removeAttribute("aria-errormessage"); if (had) had.remove(); }
  }

  /* ---------- the payment step ---------- */

  /* Stripe draws its own fields in a frame of its own, so it has to be told what this paper looks like. */
  function look() {
    const css = getComputedStyle(document.documentElement), color = function (name) { return css.getPropertyValue("--" + name).trim(); };
    return {
      appearance: {
        theme: "flat", labels: "above",
        variables: { colorPrimary: color("ink"), colorBackground: color("blank"), colorText: color("ink"), colorDanger: color("stamp"), borderRadius: "0px", fontFamily: "Sofia Sans, Arial, sans-serif", fontSizeBase: "16px" },
        rules: { ".Input": { border: "1.5px solid " + color("ink") }, ".Tab": { border: "1.5px solid " + color("ink") } }
      },
      fonts: [{ family: "Sofia Sans", src: "url(" + new URL("fonts/sofia-sans-latin-wght-normal.woff2", document.baseURI).href + ")", weight: "400" }]
    };
  }

  /* Puts the step in `place`. `keep` comes back from core.pay.resume() after a bank's own page. -> { ok } or { ok: false, error } */
  function step(place, payment, keep) {
    return core.pay.mount(place, payment, Object.assign(look(), {
      summary: false, keep: keep,
      text: { preview_title: "Card", preview_note: "Nothing to type here. On the live site, Stripe’s own card form takes this place." }
    }));
  }

  /* Why a payment did not go through, and what to do. */
  function payWords(error) {
    if (!error) return "The payment did not go through. You haven’t been charged. Try again.";
    if (error.code === "payment_failed" && !error.final) return "Your bank said no to that card. You haven’t been charged. Try it again or use another one.";
    return problem(error);
  }

  /* A refusal of the core in the shop's words, where the shop says it differently. */
  function problem(error) {
    if (navigator.onLine === false) return "You’re offline. Nothing was sent. Try again when you have a connection.";
    if (!error || error.code === "server") return "Something went wrong on our side. Nothing was lost. Try again, or call " + core.shop.phoneLabel + ".";
    return error.message;
  }

  return {
    MINUTE: MINUTE, $: $, all: all, make: make, shape: shape, mark: mark, tickBox: tickBox, set: set, say: say, button: button, working: working,
    dollars: dollars, exact: exact, long: long, noon: noon, dateOf: dateOf, dayName: dayName, shortDay: shortDay, clock: clock, when: when, promised: promised,
    dates: dates, rowsOf: rowsOf, sumRow: sumRow, carName: carName, stamp: stamp, stampFor: stampFor, previewLine: previewLine,
    isEmail: isEmail, field: field, wrongField: wrongField, step: step, look: look, payWords: payWords, problem: problem
  };
};
