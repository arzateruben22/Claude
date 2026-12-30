/* The card: writing it, lining it, signing it, and saying where it goes.

   What is being given is one plain object, `gift`. Every change goes into it and then paint() puts the whole of it on
   the page, so nothing from an earlier choice can stay behind.

   This file ends where money starts: Continue calls Marchbank.startGift(args, gift) (checkout.js), and what comes back is
   shown with Marchbank.giving.pay(), .sent() and .failed(). visit.js does the same for a booking. */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank = root.Marchbank || {};
  const core = Marchbank.core = root.Core.init(root.SHOP);
  const Kit = root.CoreKit;
  const DAY = 86400000;

  /* ---------- small helpers, shared with the other files ---------- */

  const $ = function (id) { return document.getElementById(id); };

  /* make("p", { class: "a", onclick: fn }, "words", node). Words are always text, never markup. */
  function make(tag, props) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(function (pair) {
      const name = pair[0], value = pair[1];
      if (value === null || value === undefined || value === false) return;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else if (name === "checked" || name === "value") node[name] = value;
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...Array.prototype.slice.call(arguments, 2).flat().filter(function (kid) { return kid !== null && kid !== undefined && kid !== false; }));
    return node;
  }

  /* A labelled field with room for its correction. */
  function field(label, props, tag) {
    const id = props.id;
    const input = make(tag || "input", Object.assign({ name: id, "aria-describedby": id + "-problem" }, props));
    const problem = make("p", { class: "problem", id: id + "-problem", role: "alert", hidden: true });
    return { input: input, problem: problem, nodes: [make("div", { class: "field" }, make("label", { for: id }, label), input), problem] };
  }

  /* wrong(input, sentence) marks a field and says why. wrong(input) takes it back. */
  function wrong(input, sentence, problem) {
    const place = input.closest(".card__line") || input;
    const words = problem || $(input.id + "-problem");
    place.classList.toggle("is-wrong", !!sentence);
    input.toggleAttribute("aria-invalid", !!sentence);
    if (sentence) input.setAttribute("aria-invalid", "true");
    if (words) { words.textContent = sentence || ""; words.hidden = !sentence; }
  }

  function goodEmail(text) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text.trim()); }
  function dollars(cents) { return core.money(cents); }
  function service(id) { return core.shop.services.find(function (one) { return one.id === id; }) || null; }
  function room(id) { return core.shop.resources.find(function (one) { return one.id === id; }) || null; }

  /* Tuesday, January 5 */
  function longDay(date) {
    return new Intl.DateTimeFormat(core.shop.locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z"));
  }
  /* 2:30 PM */
  function clock(ms) {
    return (new Intl.DateTimeFormat(core.shop.locale, { hour: "numeric", minute: "2-digit", timeZone: core.shop.tz }).format(ms).replace(/\u202f/g, " ")).replace(/ (?=[AP]M\b)/, "\u00a0");
  }
  /* The sentence of an answer that is not one of ours, without the ones that only make sense to a machine. */
  function sayError(error) {
    return ((error && error.message) || "That did not go through. Try again, or call us at " + core.shop.phoneLabel + ".").replace(/(\w)'(\w)/g, "$1\u2019$2");
  }

  function bringUp(node) {
    const box = node.getBoundingClientRect();
    if (box.top < 0 || box.top > root.innerHeight * .5) root.scrollTo(0, box.top + root.scrollY - 8);
  }

  /* The strip over the page, for a sentence that belongs to no field. */
  function say(text) { $("offline").textContent = text || ""; $("offline").hidden = !text; }

  /* ---------- the steps in the browser's history ----------
     A step that opens is a place in the history, so the phone's Back button closes it and leaves the page alone.
     The state holds { pocket, visit } for the open steps and { sent, booked } for what is done, so that coming back from
     the print page shows the confirmation again. Marchbank.trail.on(fn) hears about every move. */
  const trail = (function () {
    const hears = [];
    let now = Object.assign({}, root.history.state, { pocket: null, visit: null });
    root.history.replaceState(now, "");
    root.addEventListener("popstate", function () {
      // A link to another part of the page is a new place too. The steps that are open stay open.
      if (!root.history.state) return root.history.replaceState(now, "");
      now = root.history.state;
      hears.forEach(function (fn) { fn(now); });
    });
    return {
      get now() { return now; },
      on: function (fn) { hears.push(fn); },
      open: function (more) { now = Object.assign({}, now, more); root.history.pushState(now, ""); },
      set: function (more) { now = Object.assign({}, now, more); root.history.replaceState(now, ""); },
      /* The page's own way back does what the phone's does. isOpen() says whether the step is still there after it. */
      back: function (isOpen, close) { root.history.back(); setTimeout(function () { if (isOpen()) close(); }, 250); }
    };
  })();

  Object.assign(Marchbank, { say: say, trail: trail, make: make, field: field, wrong: wrong, goodEmail: goodEmail, dollars: dollars, service: service, room: room,
    longDay: longDay, clock: clock, sayError: sayError, bringUp: bringUp });

  /* ---------- what is being given ---------- */

  const papers = core.shop.gift.designs.map(function (one) { return one.id; });
  const amounts = core.shop.gift.amountsCents;

  function blank() {
    return { to: "", words: "", from: "", sign: null, cents: amounts[1], own: null /* the text in "Other", when that is open */, serviceId: null,
      paper: papers[0], how: "now", toEmail: "", day: "", email: (core.recall("me") || {}).email || "", touched: false };
  }
  let gift = blank();

  function them() { return gift.to.trim() || "them"; }
  function theirs() { return gift.to.trim() ? gift.to.trim() + "’s" : "Their"; }
  function worthCents() { return gift.serviceId ? service(gift.serviceId).priceCents : ownCents() === null ? gift.cents : ownCents(); }
  function worthWords() { return gift.serviceId ? service(gift.serviceId).name : dollars(worthCents()); }
  function ownCents() {
    if (gift.own === null) return null;
    const number = Number(gift.own.replace(/[^\d.]/g, ""));
    return gift.own.trim() && Number.isFinite(number) ? Math.round(number * 100) : 0;
  }
  function inRange(cents) { return cents >= core.shop.gift.minCents && cents <= core.shop.gift.maxCents; }
  function written() { return !!(gift.to || gift.words || gift.from || gift.sign || gift.serviceId); }

  /* Kept on this phone so that a reload loses nothing. No email address is in it. */
  function keep() {
    if (!written()) return core.remember("draft", null);
    core.remember("draft", { at: core.time.now(), to: gift.to, words: gift.words, from: gift.from, sign: gift.sign, cents: gift.cents, own: gift.own, serviceId: gift.serviceId, paper: gift.paper });
  }
  let keeping = 0;
  function keepSoon() { clearTimeout(keeping); keeping = setTimeout(keep, 250); }

  function takeUpDraft() {
    const draft = core.recall("draft");
    if (!draft) return;
    if (!(core.time.now() - draft.at < DAY)) return core.remember("draft", null);
    Object.keys(draft).forEach(function (name) { if (name in gift) gift[name] = draft[name]; });
    if (!papers.includes(gift.paper)) gift.paper = papers[0];
    if (gift.serviceId && !canGive(gift.serviceId)) gift.serviceId = null;
  }
  function canGive(id) { return core.shop.gift.services.includes(id) && service(id) && !service(id).hidden; }

  /* ---------- the card on the page ---------- */

  const to = $("to"), words = $("words"), from = $("from"), worth = $("worth");
  const radios = Array.from(document.querySelectorAll("#amounts input[type=radio]"));

  function paint() {
    if (to.value !== gift.to) to.value = gift.to;
    if (words.value !== gift.words) words.value = gift.words;
    if (from.value !== gift.from) from.value = gift.from;
    grow();
    paintWorth();
    paintPaper(false);
    paintSign();
    $("over").hidden = !written();
    paintNames();
  }

  function paintWorth() {
    const given = gift.serviceId ? service(gift.serviceId) : null, cents = worthCents();
    worth.textContent = given ? given.name : cents ? dollars(cents) : "$";
    worth.classList.toggle("is-treatment", !!given);
    worth.setAttribute("aria-label", given ? given.name + ". Change it" : (cents ? dollars(cents) : "No amount yet") + ". Next amount");
    radios.forEach(function (radio) {
      radio.checked = !given && (gift.own !== null ? radio.value === "other" : radio.value === String(gift.cents));
      if (radio.value !== "other") radio.nextElementSibling.textContent = dollars(Number(radio.value));
    });
    $("other-own").hidden = gift.own === null || !!given;
    $("other-word").hidden = !$("other-own").hidden;
    if (gift.own !== null && $("own").value !== gift.own) $("own").value = gift.own;
    const help = given ? given.name + ", " + dollars(given.priceCents) + "." : gift.touched && inRange(cents) ? helpFor(cents) : "";
    $("help").textContent = help;
    $("help").hidden = !help;
    $("instead").textContent = given ? "Give a different treatment" : "Give one treatment instead";
  }

  /* What an amount comes to, in terms of the price list as it is today. */
  function helpFor(cents) {
    const list = core.shop.gift.services.filter(canGive).map(service).filter(function (one) { return one.say; }).sort(function (a, b) { return a.priceCents - b.priceCents; });
    if (!list.length) return "";
    const cap = function (text) { return text.charAt(0).toUpperCase() + text.slice(1); };
    const over = list.find(function (one) { return one.priceCents > cents; });
    const under = list.filter(function (one) { return one.priceCents <= cents; });
    const exact = under.find(function (one) { return one.priceCents === cents; });
    if (exact) return "Exactly " + exact.say + ".";
    if (over && (over.priceCents - cents <= 1000 || !under.length)) return dollars(over.priceCents - cents) + " less than " + over.say + ", which is " + dollars(over.priceCents) + ".";
    // The treatment most people come for, when it is near enough. Otherwise the dearest one that fits.
    const first = core.shop.services[0];
    const fits = under.includes(first) && cents - first.priceCents <= first.priceCents * .3 ? first : under[under.length - 1];
    const left = cents - fits.priceCents;
    return cap(fits.say) + " is " + dollars(fits.priceCents) + ". That leaves " + dollars(left) + (left <= fits.priceCents * .25 ? " toward the tip." : " for another day.");
  }

  /* The next sheet comes up from inside the envelope. */
  function paintPaper(moving) {
    const box = $("paper"), name = room(gift.paper).name;
    const top = box.lastElementChild;
    if (top.dataset.paper !== gift.paper) {
      const sheet = make("span", { class: "paper" + (moving ? " is-coming" : ""), "data-paper": gift.paper });
      box.append(sheet);
      const settle = function () { while (box.firstElementChild !== sheet && sheet.parentNode) box.firstElementChild.remove(); };
      if (moving && !Kit.still()) sheet.addEventListener("animationend", settle, { once: true }); else settle();
    }
    $("lined").textContent = "Lined with " + name + " paper";
    document.querySelectorAll(".door").forEach(function (door) {
      const lit = door.dataset.room === gift.paper;
      door.classList.toggle("is-lit", lit);
      door.querySelector("[data-line]").textContent = lit ? "It lines your card" : "Line the card with it";
    });
    $("change").setAttribute("aria-label", "Envelope lining: " + name + " paper. Change it");
  }
  function changePaper(id) {
    gift.paper = id || papers[(papers.indexOf(gift.paper) + 1) % papers.length];
    paintPaper(true);
    keepSoon();
  }

  /* The message grows a line at a time, from three to six. The card and the envelope grow with it. */
  /* A long name is written smaller, the way a hand does it near the edge of a card. Never under 16 px: a phone would zoom in on it. */
  function tighten() {
    [to, from].forEach(function (field) {
      field.style.fontSize = "";
      const has = field.clientWidth, needs = field.scrollWidth;
      if (has && needs > has) field.style.fontSize = Math.max(16, Math.floor(parseFloat(getComputedStyle(field).fontSize) * has / needs * 9.8) / 10) + "px";
    });
  }
  function grow() {
    tighten();
    words.style.height = "0";
    const line = parseFloat(getComputedStyle(words).lineHeight);
    const lines = Math.max(Number(getComputedStyle(words).getPropertyValue("--lines")) || 3, Math.min(6, Math.round(words.scrollHeight / line)));
    words.style.height = lines * line + "px";
    words.style.overflowY = words.scrollHeight > lines * line + 2 ? "auto" : "";
    const left = core.shop.gift.messageMax - words.value.length;
    $("left").hidden = left > 40;
    $("left").textContent = left + " left";
  }

  /* The name is used as it is typed, wherever the page speaks of the person. */
  function paintNames() {
    if (step !== "where") return;
    const set = function (id, text) { if ($(id)) $(id).textContent = text; };
    set("how-now", "Email it to " + them() + " now");
    const label = panel("where").querySelector("label[for=their-email]");
    if (label) label.textContent = theirs() + " email";
  }

  to.addEventListener("input", function () { gift.to = to.value; tighten(); if (gift.to.trim()) cardProblem(to); changed(); });
  from.addEventListener("input", function () { gift.from = from.value; tighten(); if (gift.from.trim()) cardProblem(from); changed(); });
  words.addEventListener("input", function () { gift.words = words.value; grow(); changed(); });
  function changed() { $("over").hidden = !written(); paintNames(); keepSoon(); }

  $("card").addEventListener("submit", function (event) { event.preventDefault(); });
  to.addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); words.focus(); } });
  from.addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); $("next").focus({ preventScroll: true }); } });

  function setAmount(value) {
    gift.serviceId = null;
    gift.touched = true;
    if (value === "other") gift.own = gift.own === null ? "" : gift.own;
    else { gift.own = null; gift.cents = Number(value); }
    amountProblem("");
    paintWorth();
    changed();
  }
  radios.forEach(function (radio) {
    radio.addEventListener("change", function () {
      setAmount(radio.value);
      if (radio.value === "other") $("own").focus();
    });
  });
  $("own").addEventListener("input", function () { gift.own = $("own").value; amountProblem(""); paintWorth(); keepSoon(); });
  $("own").addEventListener("change", checkAmount);
  $("own").addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); $("next").click(); } });
  worth.addEventListener("click", function () {
    if (step !== "write") return;
    if (gift.serviceId) return void $("instead").click();
    const at = gift.own === null ? amounts.indexOf(gift.cents) : -1;
    setAmount(String(amounts[(at + 1) % amounts.length]));
  });

  function amountProblem(text) {
    $("amount-problem").textContent = text;
    $("amount-problem").hidden = !text;
    $("other-own").classList.toggle("is-wrong", !!text);
  }
  function checkAmount() {
    const good = inRange(worthCents()) || !!gift.serviceId;
    amountProblem(good ? "" : "Gift cards run from " + dollars(core.shop.gift.minCents) + " to " + dollars(core.shop.gift.maxCents) + ". For more, call us.");
    if (!good) { $("help").hidden = true; }
    return good;
  }

  $("change").addEventListener("click", function () { changePaper(); });
  $("paper-tap").addEventListener("click", function () { changePaper(); });
  document.querySelectorAll("[data-line]").forEach(function (button) {
    button.addEventListener("click", function () {
      gift.paper = button.dataset.line;
      keep();
      Kit.swap(function () { paintPaper(false); showStep("write"); root.scrollTo(0, 0); }).then(function () { $("change").focus({ preventScroll: true }); });
    });
  });

  $("over").addEventListener("click", function () { startOver(); });
  /* byBack: the phone's Back button brought them here, so the page does not take the reader anywhere. */
  function startOver(byBack) {
    if (step === "pay") core.pay.unmount();
    if (byBack !== true) trail.set({ pocket: null, sent: null });
    gift = blank();
    core.remember("draft", null);
    closePad();
    cardProblem(to); cardProblem(from); amountProblem("");
    document.querySelectorAll(".sent__fold").forEach(function (one) { one.remove(); });
    $("write-title").textContent = firstWords[0];
    document.querySelector(".write__line").textContent = firstWords[1];
    showStep("write");
    paint();
    if (byBack !== true) to.focus({ preventScroll: true });
    if (byBack !== true) bringUp($("write"));
  }

  /* A treatment in place of an amount, from its row in the price list. */
  function give(id, nameOnRow) {
    gift.serviceId = id; gift.own = null;
    amountProblem("");
    keep();
    Kit.swap(function () { showStep("write"); paintWorth(); $("over").hidden = false; root.scrollTo(0, 0); }, [["treatment", nameOnRow, function () { return worth; }]])
      .then(function () { $("card").focus({ preventScroll: true }); });
  }

  /* ---------- signing ---------- */

  let pad = null;

  function openPad() {
    const canvas = make("canvas", { "aria-label": "Sign here with your finger", role: "img" });
    const hint = make("p", { class: "pad__hint" }, "Sign with your finger");
    const use = make("button", { class: "link", type: "button", onclick: function () { if (!pad.isEmpty()) { gift.sign = pad.strokes(); keep(); } closePad(); paintSign(); $("over").hidden = !written(); $("sign").focus({ preventScroll: true }); } }, "Use this");
    const clear = make("button", { class: "link", type: "button", onclick: function () { pad.clear(); hint.hidden = false; } }, "Clear");
    $("pad").className = "pad";
    const leave = make("button", { class: "link", type: "button", onclick: function () { closePad(); paintSign(); $("sign").focus({ preventScroll: true }); } }, "Keep the typed name");
    $("pad").replaceChildren(make("div", { class: "pad__sheet" }, canvas, hint), make("div", { class: "pad__buttons" }, clear, leave, use));
    $("pad").hidden = false;
    pad = Marchbank.sign.pad(canvas, function () { hint.hidden = true; });
    $("sign").hidden = true;
    leave.focus({ preventScroll: true });
  }
  function closePad() {
    if (pad) pad.end();
    pad = null;
    $("pad").hidden = true;
    $("pad").replaceChildren();
    $("sign").hidden = false;
  }
  function paintSign() {
    if (pad) return;
    $("sign").textContent = gift.sign ? "Take it off" : "Sign by hand";
    $("pad").hidden = !gift.sign;
    if (!gift.sign) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Your signature");
    Marchbank.sign.draw(svg, gift.sign);
    $("pad").className = "pad is-signed";
    $("pad").replaceChildren(make("div", { class: "pad__sheet" }, svg));
  }
  $("sign").addEventListener("click", function () {
    if (gift.sign) { gift.sign = null; keep(); return paintSign(); }
    openPad();
  });
  $("card").addEventListener("keydown", function (event) { if (event.key === "Escape" && pad) { closePad(); paintSign(); $("sign").focus(); } });

  /* ---------- the steps in the pocket ---------- */

  const firstWords = [$("write-title").textContent, document.querySelector(".write__line").textContent];
  let step = "write";
  function panel(name) { return document.querySelector("[data-panel=" + name + "]"); }

  function showStep(name) {
    step = name;
    document.querySelectorAll("[data-panel]").forEach(function (one) { one.hidden = one.dataset.panel !== name; });
    $("write").dataset.step = name;
    // Past the first step the card is only looked at, except that a typing mistake can still be put right.
    $("paper-tap").hidden = name !== "write";
    // While it is being paid for, the card is what is being paid for.
    [to, words, from].forEach(function (input) { input.readOnly = name === "pay"; });
    $("sign").disabled = name === "pay";
  }

  /* Moves to a step, keeps the card where it is, and puts the reader at the new heading. */
  function goTo(name, build, quiet) {
    if (!quiet && name !== "write") trail.open({ pocket: name });
    return Kit.swap(function () {
      if (build) panel(name).replaceChildren.apply(panel(name), build());
      showStep(name);
    }).then(function () {
      const title = panel(name).querySelector(".panel-title");
      if (title) { title.focus({ preventScroll: true }); if (title.getBoundingClientRect().top > root.innerHeight * .75 || title.getBoundingClientRect().top < 0) bringUp($("card")); }
    });
  }
  trail.on(function (now) {
    if (step === "sent") { if (!now.sent) startOver(true); return; }
    if (now.sent) return void Marchbank.giving.sent(now.sent.links, now.sent.card, true);
    if (step === "write" || now.pocket === step || (step === "where" && now.pocket)) return;
    if (step === "pay") core.pay.unmount();
    if (now.pocket === "where" || now.pocket === "pay") return void goTo("where", buildWhere, true);
    toCard();
  });
  function toCard() { return goTo("write", null, true).then(function () { $("next").focus({ preventScroll: true }); }); }
  function backToCard() { trail.back(function () { return step === "where"; }, function () { trail.set({ pocket: null }); toCard(); }); }
  function backToWhere() { trail.back(function () { return step === "pay"; }, function () { core.pay.unmount(); trail.set({ pocket: "where" }); goTo("where", buildWhere, true); }); }

  function cardProblem(input, text) {
    const id = input.id + "-problem";
    let line = $(id);
    if (text && !line) { line = make("p", { class: "problem", id: id, role: "alert" }); input.closest(".card__row").after(line); input.setAttribute("aria-describedby", id); }
    if (!text && line) line.remove();
    wrong(input, text || "", line || make("p"));
  }

  /* The name first, then who it is from, then the amount. */
  function checkCard() {
    if (!gift.to.trim()) { cardProblem(to, "Who is it for? Put a name on the card."); to.focus(); return false; }
    if (!gift.from.trim()) { cardProblem(from, "Who is it from? " + them() + " will want to know."); from.focus(); return false; }
    if (!checkAmount()) { $("own").focus(); return false; }
    return true;
  }
  $("next").addEventListener("click", function () { if (checkCard()) { if (pad) { closePad(); paintSign(); } goTo("where", buildWhere); } });

  function buildWhere() {
    const first = core.time.addDays(core.time.today(), 1), last = core.time.addDays(core.time.today(), core.shop.gift.sendDays);
    const theirEmail = field(theirs() + " email", { id: "their-email", type: "email", inputmode: "email", autocomplete: "off", autocapitalize: "none", spellcheck: "false", value: gift.toEmail });
    const day = field("Which day? It goes at 8 in the morning.", { id: "send-day", type: "date", min: first, max: last, value: gift.day });
    const email = field("Your email, for the receipt", { id: "your-email", type: "email", inputmode: "email", autocomplete: "email", autocapitalize: "none", spellcheck: "false", value: gift.email });
    const said = make("p", { class: "pocket__note", "aria-live": "polite" });
    const failed = make("p", { class: "problem", id: "where-problem", role: "alert", hidden: true });
    const theirs_ = make("div", {}, theirEmail.nodes), days = make("div", {}, day.nodes, said);

    const ways = [["now", "Email it to " + them() + " now"], ["later", "Email it on a day I pick"], ["print", "I’ll print it and hand it over"]];
    const choices = make("fieldset", { class: "choices", "aria-labelledby": "where-title" }, ways.map(function (way) {
      return make("label", { class: "choices__one" },
        make("input", { type: "radio", name: "how", value: way[0], checked: gift.how === way[0], onchange: function () { gift.how = way[0]; fit(); } }),
        make("span", { id: "how-" + way[0] }, way[1]));
    }));
    function fit() {
      theirs_.hidden = gift.how === "print";
      days.hidden = gift.how !== "later";
      said.textContent = gift.day && !dayProblem() ? "It goes to " + them() + " on " + longDay(gift.day) + "." : "";
      said.hidden = !said.textContent;
    }
    function dayProblem() {
      if (!gift.day) return "Which day should it go?";
      return gift.day < first || gift.day > last ? "Pick a day from tomorrow to " + longDay(last) + "." : "";
    }
    theirEmail.input.addEventListener("input", function () { gift.toEmail = theirEmail.input.value; wrong(theirEmail.input); });
    email.input.addEventListener("input", function () { gift.email = email.input.value; wrong(email.input); });
    day.input.addEventListener("input", function () { gift.day = day.input.value; wrong(day.input); fit(); });

    const go = make("button", { class: "main", type: "submit" }, "Continue, " + dollars(worthCents()));
    const form = make("form", { novalidate: true, onsubmit: function (event) {
      event.preventDefault();
      const bad = [
        gift.how !== "print" && !goodEmail(gift.toEmail) && [theirEmail.input, "That email looks unfinished."],
        gift.how === "later" && dayProblem() && [day.input, dayProblem()],
        !goodEmail(gift.email) && [email.input, "That email looks unfinished."]
      ].filter(Boolean);
      [theirEmail.input, day.input, email.input].forEach(function (input) { wrong(input); });
      failed.hidden = true;
      if (!checkCard()) return;
      if (bad.length) { bad.forEach(function (one) { wrong(one[0], one[1]); }); return bad[0][0].focus(); }
      if (go.getAttribute("aria-disabled") === "true") return;
      go.setAttribute("aria-disabled", "true");
      Promise.resolve(Marchbank.startGift(giftArgs(), gift)).finally(function () { go.removeAttribute("aria-disabled"); });
    } }, choices, theirs_, days, email.nodes, failed, go);
    fit();
    return [make("h2", { class: "panel-title", id: "where-title", tabindex: "-1" }, "Where should it go?"), form,
      make("div", { class: "pocket__links" }, make("button", { class: "link", type: "button", onclick: function () { backToCard(); } }, "Back to the card"),
        make("button", { class: "link", type: "button", onclick: function () { startOver(); } }, "Start over"))];
  }

  /* The gift as core.gift.start() takes it (without the idem key, which belongs to the attempt). */
  function giftArgs() {
    const byEmail = gift.how !== "print";
    return Object.assign(gift.serviceId ? { serviceId: gift.serviceId } : { amountCents: worthCents() }, {
      to: byEmail ? { name: gift.to.trim(), email: gift.toEmail.trim() } : { name: gift.to.trim() },
      from: { name: gift.from.trim(), email: gift.email.trim() },
      message: gift.words.trim(),
      deliverAt: gift.how === "later" ? core.time.toMs(gift.day, minutesOf(core.shop.gift.sendAt)) : null,
      design: gift.paper
    }, gift.sign ? { sign: gift.sign } : {});
  }
  function minutesOf(text) { return Number(text.slice(0, 2)) * 60 + Number(text.slice(3)); }

  /* ---------- what checkout.js uses ---------- */

  Marchbank.giving = {
    get gift() { return gift; },
    args: giftArgs,
    worthWords: worthWords,
    give: give,
    startOver: startOver,
    repaint: paint,

    /* The payment step. -> { el: where to draw it, label: the words for its button, shown: when it is on the page } */
    pay: function () {
      const place = make("div", { id: "pay-place" });
      const label = "Gift card for " + them() + (gift.serviceId ? ", " + service(gift.serviceId).name : "");
      const shown = new Promise(function (done) {
        goTo("pay", function () {
          setTimeout(done);
          return [make("h2", { class: "panel-title", tabindex: "-1" }, "Pay for the card"),
            make("p", { class: "sum" }, make("span", {}, label), make("b", {}, dollars(worthCents()))),
            place, make("div", { class: "pocket__links" }, make("button", { class: "link", type: "button", onclick: backToWhere }, "Go back"))];
        });
      });
      return { el: place, label: "Pay " + dollars(worthCents()), shown: shown };
    },

    /* A refusal. "declined" has its own words. Anything else brings its own sentence. */
    failed: function (error) {
      const field = error && error.field === "to.email" ? $("their-email") : error && error.field === "from.email" ? $("your-email") : null;
      if (field) { wrong(field, sayError(error)); return field.focus(); }
      const text = error && error.code === "payment_failed"
        ? "Your bank said no, so nothing was charged and nothing was sent. " + theirs() + " card is still here, just as you wrote it." : sayError(error);
      let line = panel(step).querySelector(".problem.is-shown");
      if (!line) {
        line = make("p", { class: "problem is-shown", role: "alert" });
        const main = panel(step).querySelector(".main") || $("pay-place");
        if (main) main.before(line); else panel(step).append(line);
      }
      line.textContent = text;
      line.scrollIntoView({ block: "nearest" });
    },
    clear: function () { document.querySelectorAll("#pocket .problem.is-shown").forEach(function (line) { line.remove(); }); },
    /* This payment is closed for good. Back to the step before it, where Continue starts a new one. */
    over: function (error) {
      const refused = error.code === "payment_failed";
      trail.set({ pocket: "where" });
      goTo("where", buildWhere, true).then(function () {
        Marchbank.giving.failed({ message: (refused ? "Your bank said no, and that payment is closed now." : "That took too long, so the payment has closed.") + " Nothing was charged. Press Continue to start it again." });
      });
    },
    /* The card as it was before the bank opened its own page. */
    restore: function (card) {
      gift = Object.assign(blank(), card);
      paint();
    },

    /* It is paid. links.own: the buyer's own page of the card (gift.html). links.waiting: the bank is still busy with it.
       card: what was given. quiet: it was sent before, and the reader has come back to this page. */
    sent: function (links, card, quiet) {
      const to_ = links || {}, done = Object.assign({}, card || gift), who = done.to.trim(), demo = core.mode === "demo", print = done.how === "print";
      const day = done.how === "later" ? longDay(done.day) : "";
      const title = to_.waiting ? "Almost there." : print ? "Here’s your card." : demo ? who + "’s card is ready." : day ? who + "’s card is waiting." : "Sent to " + who + ".";
      const line = to_.waiting ? "Your bank is still working on it. We’ll email you when it’s done, and " + who + "’s card goes out then." : print ? "Print it, fold it twice." : demo ? "No email was sent. This is a demo."
        : day ? "It goes to " + who + " on " + day + ", at 8 in the morning." : "We emailed it to " + who + ". Your receipt is on its way to you.";
      const place = make("div", { class: "sent__fold", "aria-hidden": "true" });
      const link = function (href, words, main) { return make("a", { class: main ? "main" : "link", href: href }, words); };
      let fold = null;
      core.remember("draft", null);
      trail.set({ pocket: null, sent: { links: { own: to_.own || null, waiting: !!to_.waiting }, card: done } });
      const draw = function () {
        document.querySelectorAll(".sent__fold").forEach(function (one) { one.remove(); });
        $("write-title").textContent = title;
        document.querySelector(".write__line").textContent = line;
        $("envelope").after(place);
        fold = Marchbank.fold(place, { paper: done.paper, name: who, message: done.words, from: done.from, sign: done.sign, open: !quiet, fixed: true });
        panel("sent").replaceChildren(
          make("div", { class: "sent__links" },
            print && to_.own ? link(to_.own, "Print the card", true) : "",
            !print && demo && !to_.waiting ? make("a", { class: "link", href: "gift.html#look", onclick: function () { root.sessionStorage.setItem(core.shop.id + ":look", JSON.stringify(Object.assign({}, done, { worth: done.worth || worthOf(done) }))); } }, "See what " + who + " would get") : "",
            make("button", { class: "link", type: "button", onclick: function () { startOver(); } }, "Write another")),
          make("p", { class: "pocket__note" }, (demo && day ? "On the live site it goes on " + day + ", at 8 in the morning. " : "") + (print ? "" : day || to_.waiting ? "Want something changed before it goes? Call us." : who + " can’t find it? Call us and we’ll send it again.")),
          !demo || !to_.own ? "" : make("p", { class: "pocket__note" }, "In the real one your receipt comes by email, with a link to your own copy. ", link(to_.own, "Open it here")),
          demo ? make("p", { class: "pocket__note" }, core.previewLine()) : "");
        showStep("sent");
      };
      if (quiet) return void draw();
      return Kit.swap(function () { draw(); root.scrollTo(0, 0); })
        .then(function () { $("write-title").focus({ preventScroll: true }); fold.close(); return fold; });
    }
  };
  function worthOf(card) { return card.serviceId && service(card.serviceId) ? service(card.serviceId).name : dollars(card.own ? Math.round(Number(card.own.replace(/[^\d.]/g, "")) * 100) : card.cents); }

  /* ---------- facts, from the shop ---------- */

  function paintShop() {
    document.querySelectorAll("#list .row").forEach(function (row) {
      const one = service(row.dataset.service);
      row.hidden = !one || !!one.hidden;
      if (row.hidden) return;
      const inName = one.name.includes(one.minutes + " minutes");
      row.querySelector(".row__price").textContent = dollars(one.priceCents);
      row.querySelector(".row__name").textContent = one.name;
      row.querySelector(".row__what").textContent = (inName ? "" : one.minutes + " minutes. ") + one.desc;
      let doing = row.querySelector(".row__do");
      if (!doing) { doing = make("p", { class: "row__do" }); row.append(doing); }
      const had = document.activeElement && doing.contains(document.activeElement) ? document.activeElement.dataset.do : null;
      doing.replaceChildren(
        canGive(one.id) ? make("button", { class: "link", type: "button", "data-do": "give", "aria-label": "Give " + one.name, onclick: function () { give(one.id, row.querySelector(".row__name")); } }, "Give") : "",
        make("button", { class: "link", type: "button", "data-do": "book", "aria-label": "Book " + one.name, onclick: function () { Marchbank.visiting.choose(one.id, row.querySelector(".row__name")); } }, "Book"));
      if (had) doing.querySelector("[data-do=" + had + "]").focus({ preventScroll: true });
    });
    document.querySelectorAll("#list .group").forEach(function (group) { group.hidden = !group.querySelector(".row:not([hidden])"); });

    if (gift.serviceId && !canGive(gift.serviceId)) { gift.serviceId = null; keep(); }
    paintWorth();
    paintHours();
  }

  function paintHours() {
    const now = core.open(), today = core.time.parts(core.time.now());
    document.querySelectorAll("[data-open]").forEach(function (node) { node.textContent = now.label ? now.label + "." : ""; });
    document.querySelectorAll("#hours tr").forEach(function (row) { row.classList.toggle("is-today", Number(row.dataset.day) === today.dow); });
    // The next two weeks, when a day is not like the others.
    const odd = [];
    for (let i = 0; i < 14; i += 1) {
      const date = core.time.addDays(core.time.today(), i), one = core.shop.hoursOn[date];
      if (core.shop.closed.includes(date)) odd.push("Closed " + longDay(date) + ".");
      else if (one && one.length) odd.push(longDay(date) + ": " + one.map(function (r) { return hourText(date, r[0]) + " to " + hourText(date, r[1]); }).join(" and ") + ".");
    }
    $("soon").textContent = odd.join(" ");
    $("soon").hidden = !odd.length;
  }
  function hourText(date, minutes) { return clock(core.time.toMs(date, minutes)).replace(":00", ""); }

  /* Somebody who is signed in: the treatment they had last, one tap from the top of the list. */
  async function paintAgain() {
    if (!core.account.signedIn()) return;
    const me = await core.account.me();
    if (!me.ok) return;
    Marchbank.me = me.client;
    const last = me.past.concat(me.upcoming).find(function (visit) { const one = visit.status !== "cancelled" && visit.lines[0] && service(visit.lines[0].id); return one && !one.hidden; });
    if (!last) return;
    const one = service(last.lines[0].id), options = (last.lines[0].options || []).map(function (option) { return option.id || option; });
    $("again").replaceChildren(make("button", { class: "link", type: "button", onclick: function () { Marchbank.visiting.choose(one.id, null, false, { options: options }); } }, "Same again: " + one.name));
    $("again").hidden = false;
  }

  /* ---------- offline ---------- */

  Marchbank.offline = paintOffline;
  function paintOffline(as) {
    const off = as === true || root.navigator.onLine === false;
    say(off ? "You’re offline. What you’ve written is safe on this device. Sending it needs a connection." : "");
  }
  root.addEventListener("offline", paintOffline);
  root.addEventListener("online", paintOffline);

  /* ---------- start ---------- */

  takeUpDraft();
  paint();
  paintShop();
  if (trail.now.sent) Marchbank.giving.sent(trail.now.sent.links, trail.now.sent.card, true);
  paintAgain();
  paintOffline();
  core.on("catalog", paintShop);
  setInterval(function () { if (!document.hidden) paintHours(); }, 60000);
  document.fonts.ready.then(grow);
  new ResizeObserver(function () { $("write").style.setProperty("--env-tall", $("envelope").offsetHeight + "px"); }).observe($("envelope"));
  let wide = root.innerWidth;
  root.addEventListener("resize", function () { if (root.innerWidth !== wide) { wide = root.innerWidth; grow(); } });
  if (core.mode !== "demo") document.querySelector('.foot a[href="owner.html"]').remove();
  else if (/[?&]show=/.test(root.location.search)) root.addEventListener("load", function () { document.head.append(make("script", { src: "states.js" })); });
  root.addEventListener("pagehide", function () { if (step !== "sent") keep(); });
})(window);
