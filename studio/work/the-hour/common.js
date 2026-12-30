/* What the page with the clock and the page behind the emailed links have in common: the shop, its words for a time and
   for its terms, small helpers, the button with the ring, and the questions before a peel. Everything is on window.Hour. */
window.Hour = (function () {
  "use strict";

  // Read before the core takes the token out of the address: what a "Move it" or "Cancel it" link came for.
  const wants = (/[#&]do=(move|cancel)\b/.exec(location.hash) || [])[1] || null;
  const core = window.Core.init(window.SHOP);
  const LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const $ = function (id) { return document.getElementById(id); };

  // Between two pages the browser may give up on the cross-fade. The page is there either way.
  ["pageswap", "pagereveal"].forEach(function (name) {
    window.addEventListener(name, function (event) {
      const fade = event.viewTransition;
      if (fade) [fade.ready, fade.finished].forEach(function (one) { if (one) one.catch(function () {}); });
    });
  });

  /* ---------- the shop ---------- */

  function byId(list, id) { return (core.shop[list] || []).find(function (one) { return one.id === id; }); }
  function facial(id) { return byId("services", id); }
  function step(id) { return byId("steps", id); }
  function person(id) { return byId("resources", id); }

  /* ---------- words ---------- */

  /* A time and its AM stay on one line. */
  function fullTime(ms) { return core.time.label(ms, "time").replace(" ", "\u00a0"); }
  function clockTime(ms) { return core.time.label(ms, "time").replace(/\s?[AP]M$/i, ""); }
  function noonOf(date) { return core.time.toMs(date, 720); }
  function dateOf(ms) { return core.time.parts(ms).date; }
  function daysAway(ms) { return Math.round((noonOf(dateOf(ms)) - noonOf(core.time.today())) / 86400000); }
  function capital(text) { return text.charAt(0).toUpperCase() + text.slice(1); }
  function monthDay(ms) { return core.time.label(ms, "date").replace(/, \d{4}$/, ""); }
  function longDate(ms) { return LONG_DAYS[core.time.parts(ms).dow] + ", " + monthDay(ms); }

  /* "today", "tomorrow", "Thursday", and with its date once the weekday could mean two days. */
  function dayWord(ms) {
    const away = daysAway(ms);
    return away === 0 ? "today" : away === 1 ? "tomorrow" : away > 1 && away < 7 ? LONG_DAYS[core.time.parts(ms).dow] : core.time.label(ms, "day");
  }

  /* "Tuesday at 12:15 PM", with the date when it is most of a week away. */
  function fullWhen(ms) {
    const away = daysAway(ms);
    return LONG_DAYS[core.time.parts(ms).dow] + (away > 5 || away < 0 ? ", " + monthDay(ms) + "," : "") + " at " + fullTime(ms);
  }

  /* "tomorrow at 12:15", and only the time when it is today. */
  function shortWhen(ms) { return (daysAway(ms) ? dayWord(ms) + " at " : "") + clockTime(ms); }

  /* "Extraction facial with red light and hand massage" */
  function lineWords(line) {
    const added = (line.options || []).map(function (one) { return (one.name || (byId("options", one) || {}).name || "").toLowerCase(); }).filter(Boolean);
    return (line.name || (facial(line.id) || {}).name || "") + (added.length ? " with " + added.join(" and ") : "");
  }

  function count(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  function stepWords(id, service) {
    const part = service.steps.find(function (one) { return one[0] === id; });
    return step(id).name + ", " + part[1] + " minutes. " + step(id).line;
  }

  function untilWords(ms) { return fullTime(ms) + (daysAway(ms) ? " " + (dayWord(ms) === "tomorrow" ? "tomorrow" : "on " + dayWord(ms)) : ""); }

  /* The shop's own words for its terms. Every number comes from the quote. `booked`: the minutes to change your mind are
     already running, so it is the hour they end that counts. */
  function termsOf(quote, start, booked) {
    const terms = quote.policy, hours = terms.cancelHours, now = core.time.now();
    const after = " After that the " + core.money(terms.lateFeeCents) + " stays with us.";
    const until = booked ? terms.cancelBy : start - hours * 3600000;
    if (until > now) return "Free to cancel until " + untilWords(until) + "." + after;
    if (booked) return "It’s too late to cancel for free. If you do, the " + core.money(terms.lateFeeCents) + " stays with us.";
    return "This is less than " + (hours === 2 ? "two" : hours) + " hours away. You can cancel free for "
      + core.shop.policy.graceMinutes + " minutes after you book." + after;
  }

  /* True when this phone keeps another time than the shop at that moment. */
  function elsewhere(ms) {
    const here = new Date(ms);
    return here.getHours() * 60 + here.getMinutes() !== core.time.parts(ms).minutes;
  }

  /* ---------- small helpers ---------- */

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function put(node, text) { if (node.textContent !== text) node.textContent = text; }

  /* A list that changes its words and keeps its elements, so the one that was pressed keeps the focus. */
  function fill(box, things, build, write) {
    while (box.children.length > things.length) box.lastElementChild.remove();
    things.forEach(function (thing, i) {
      if (!box.children[i]) box.append(build(thing));
      write(box.children[i], thing, i);
    });
  }

  function linkButton(text, press) {
    const button = make("button", "link", text);
    button.type = "button";
    button.addEventListener("click", press);
    return button;
  }

  function link(href, text, className) {
    const a = make("a", className || "", text);
    a.href = href;
    return a;
  }

  const NS = "http://www.w3.org/2000/svg";

  function draw(tag, attributes, inside) {
    const node = document.createElementNS(NS, tag);
    Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    node.append.apply(node, inside || []);
    return node;
  }

  /* The sign for "this can not be used": five minutes, crossed out the way time is on the clock. */
  function crossedSlice() {
    return draw("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" },
      [draw("path", { "class": "cut", d: "M12 22L2 5A20 20 0 0 1 22 5ZM4.4 9L9.6 3.8M7 13.5L15.8 4.6M9.6 17.8L20.6 6.8" })]);
  }

  /* `ways`: what to press next, on a line of its own under the words. */
  function wrong(box, text, ways) {
    const words = make("span", "", text);
    if (ways && ways.length) {
      const line = make("span", "ways");
      line.append.apply(line, ways);
      words.append(line);
    }
    box.replaceChildren(crossedSlice(), words);
    box.hidden = false;
  }

  /* ---------- the button that commits ---------- */

  /* A clock hand going round, and a full circle once it is closed. */
  function ring(closed) {
    const circle = { cx: 12, cy: 12, r: 10, pathLength: 100 };
    return draw("svg", { viewBox: "0 0 24 24", "class": closed ? "ring is-closed" : "ring", "aria-hidden": "true" }, [draw("circle", circle), draw("circle", circle)]);
  }

  function mainButton(text, more, press) {
    const button = make("button", "main");
    button.type = press ? "button" : "submit";
    button.append(make("span", "", text), " ", make("span", "", more || ""));
    if (press) button.addEventListener("click", press);
    return button;
  }

  /* "busy": the ring goes round. "done": it closes. "idle": as it was. */
  function showButton(button, state, words) {
    const old = button.querySelector(".ring");
    if (state === "idle") {
      if (old) old.remove();
      if (button.was) { button.children[0].textContent = button.was[0]; button.children[1].textContent = button.was[1]; button.was = null; }
      button.classList.remove("is-busy", "is-done");
      return button.removeAttribute("aria-disabled");
    }
    if (!button.was) button.was = [button.children[0].textContent, button.children[1].textContent];
    button.classList.toggle("is-busy", state === "busy");
    button.classList.toggle("is-done", state === "done");
    button.setAttribute("aria-disabled", "true");
    put(button.children[0], words || (state === "busy" ? "Confirming" : "Booked"));
    put(button.children[1], "");
    if (!old) button.append(ring());
  }

  function isBusy(button) { return button.getAttribute("aria-disabled") === "true"; }

  /* ---------- the fields ---------- */

  function fieldError(input, text) {
    const id = input.id + "-wrong";
    let box = $(id);
    if (!text) { if (box) box.remove(); input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); return; }
    if (!box) { box = make("span", "wrong"); box.id = id; box.setAttribute("role", "alert"); input.after(box); }
    wrong(box, text);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", id);
  }

  function checkField(input) {
    const text = input.value.trim();
    let problem = "";
    if (input.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) problem = "That email looks unfinished.";
    if (input.name === "name" && !text) problem = "Whose chair is it? A first name is enough.";
    if (input.tagName === "TEXTAREA" && !text) problem = "Write none if there are none.";
    fieldError(input, problem);
    return !problem;
  }

  /* Checked on the way out of a field that has something in it, and all of them at the button. */
  function watchFields(form) {
    form.addEventListener("focusout", function (event) { if (event.target.required && event.target.value.trim()) checkField(event.target); });
    form.addEventListener("input", function (event) { if (event.target.getAttribute("aria-invalid")) checkField(event.target); });
  }

  function checkForm(form) {
    const bad = Array.from(form.querySelectorAll("input[required], textarea[required]"))
      .filter(function (one) { return one.form === form && one.offsetParent && !checkField(one); });
    if (bad.length) bad[0].focus();
    return !bad.length;
  }

  function tickBox(type, name, words, more) {
    const label = make("label", "tick-box"), input = make("input");
    input.type = type;
    input.name = name;
    label.append(input, make("i"), make("span", "", words), make("em", "", more));
    return label;
  }

  /* ---------- the questions before a peel ---------- */

  const NO_PEEL = "Thanks. We may use a mask in place of the peel, at the same price. We’ll ask you at the chair.";
  const ANSWERED = "Thanks. That’s all we need.";

  /* Four questions, sent with the booking's own token. Ends in a sentence in the same place. */
  function questions(box, token) {
    const asked = byId("forms", "skin"), form = make("form", "questions"), send = mainButton("Send"), error = make("p", "wrong");
    form.noValidate = true;
    asked.fields.forEach(function (field) {
      if (field.type === "check") {
        const label = tickBox("checkbox", field.id, field.label);
        return form.append(label);
      }
      const line = make("p", "field"), label = make("label", "", field.label), input = make("textarea");
      label.htmlFor = input.id = "skin-" + field.id;
      Object.assign(input, { name: field.id, rows: 2, maxLength: 500, required: !!field.required });
      line.append(label, input);
      form.append(line);
    });
    error.hidden = true;
    error.setAttribute("role", "alert");
    form.append(error, send);
    watchFields(form);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (isBusy(send) || !checkForm(form)) return;
      const answers = {};
      form.querySelectorAll("input").forEach(function (one) { answers[one.name] = one.checked; });
      form.querySelectorAll("textarea").forEach(function (one) { answers[one.name] = one.value.trim(); });
      error.hidden = true;
      showButton(send, "busy", "Sending");
      const answer = await core.manage.form(token, asked.id, answers);
      showButton(send, "idle");
      if (!answer.ok) return wrong(error, answer.error.message);
      const ticked = asked.fields.some(function (field) { return field.type === "check" && answers[field.id]; });
      const done = make("p", "strong", ticked ? NO_PEEL : ANSWERED);
      done.tabIndex = -1;
      box.replaceChildren(done);
      done.focus();
    });
    box.replaceChildren(form);
    form.querySelector("input, textarea").focus();
  }

  /* A demo sends no email, so the link that would be in it stands here. */
  function mailed(href, what) {
    const line = make("p", "mailed", (what || "In the real one this comes by email.") + " ");
    line.append(link(href, "Open it here", "link"), ".");
    return core.mode === "demo" ? line : null;
  }

  /* The type and colors of this site, for the card fields of the live payment step. */
  const LOOKS = {
    appearance: {
      theme: "flat", labels: "above",
      variables: { colorPrimary: "#3A1230", colorText: "#3A1230", colorTextSecondary: "#6B3A55", colorBackground: "#FFF4E6", colorDanger: "#3A1230", fontFamily: "\"Reddit Sans\", Arial, sans-serif", fontSizeBase: "17px", borderRadius: "0px" },
      rules: { ".Input": { border: "2px solid #3A1230", boxShadow: "none" }, ".Input:focus": { boxShadow: "0 0 0 1px #3A1230" }, ".Tab": { border: "2px solid #3A1230" }, ".Label": { fontWeight: "600" }, ".Error": { fontWeight: "700" } }
    },
    fonts: [{ family: "Reddit Sans", src: "url(" + new URL("fonts/reddit-sans.woff2", document.baseURI).href + ")", weight: "200 900" }]
  };

  return {
    core: core, wants: wants, $: $, LONG_DAYS: LONG_DAYS, NO_PEEL: NO_PEEL, ANSWERED: ANSWERED, LOOKS: LOOKS,
    facial: facial, step: step, person: person,
    fullTime: fullTime, clockTime: clockTime, noonOf: noonOf, dateOf: dateOf, daysAway: daysAway, capital: capital, monthDay: monthDay,
    longDate: longDate, dayWord: dayWord, fullWhen: fullWhen, shortWhen: shortWhen, lineWords: lineWords, count: count,
    stepWords: stepWords, termsOf: termsOf, elsewhere: elsewhere,
    make: make, put: put, fill: fill, linkButton: linkButton, link: link, wrong: wrong, ring: ring, mainButton: mainButton,
    showButton: showButton, isBusy: isBusy, tickBox: tickBox, fieldError: fieldError, watchFields: watchFields, checkForm: checkForm,
    questions: questions, mailed: mailed
  };
})();
