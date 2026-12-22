/* What the first screen and the page behind the emailed links both need: times and names in the shop's words, the sheet
   that opens over the page, its form fields, the payment step, and the line that shows one visit.
   window.LayoverShared(core) gives them back. Nothing in here knows which page it is on. */
window.LayoverShared = function (core) {
  "use strict";

  const E = window.CoreEngine;
  const Kit = window.CoreKit;
  const MINUTE = 60000;
  const ME = "me";                // on this device, and only when the box was ticked

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function button(className, words, press) {
    const node = make("button", className, words);
    node.type = "button";
    if (press) node.addEventListener("click", function () { press(node); });
    return node;
  }
  function link(className, words, href) {
    const node = make("a", className, words);
    node.href = href;
    return node;
  }

  // ---------------------------------------------------------------- times and names

  function find(list, id) { return core.shop[list].find(function (one) { return one.id === id; }) || null; }
  function person(id) { return find("resources", id); }

  /* "4:40" and "PM", from the shop's clock. */
  function clock(ms) {
    const at = core.time.parts(ms).minutes;
    const hour = Math.floor(at / 60) % 24;
    return { short: (hour % 12 || 12) + ":" + String(at % 60).padStart(2, "0"), half: hour < 12 ? "AM" : "PM", hour: hour % 12 || 12, minutes: ":" + String(at % 60).padStart(2, "0"), whole: at % 60 === 0 };
  }
  function short(ms) { return clock(ms).short; }
  function full(ms) { const at = clock(ms); return at.short + " " + at.half; }
  function lasts(minutes) {
    if (minutes % 60) return minutes < 60 ? minutes + " min" : Math.floor(minutes / 60) + " hr " + (minutes % 60) + " min";
    return minutes === 60 ? "1 hour" : minutes / 60 + " hours";
  }
  function dateOf(ms) { return core.time.parts(ms).date; }
  function dayName(date) { return core.time.label(core.time.toMs(date, 720), "day").replace(",", ""); }   // Wed Dec 23
  function isToday(date) { return date === core.time.today(); }
  function dayWord(date) {
    if (isToday(date)) return "today";
    return date === E.time.addDays(core.time.today(), 1) ? "tomorrow" : dayName(date);
  }
  /* "4:40" today, "Thu Dec 24, 8:00" on any other day. */
  function when(ms) { return isToday(dateOf(ms)) ? short(ms) : dayName(dateOf(ms)) + ", " + short(ms); }
  function does(one, what) {
    return (!one.services || one.services.includes(what.id)) && (!what.resources || !what.resources.length || what.resources.includes(one.id));
  }
  function same(a, b) { return !!a && !!b && a.start === b.start && a.resourceId === b.resourceId; }

  /* "Haircut + wash first", from the lines of a booking. */
  function linesWords(lines) {
    return (lines || []).map(function (line) {
      return [line.name].concat((line.options || []).map(function (one) { return (one.name || (find("options", one) || {}).name || "").toLowerCase(); })).join(" + ");
    }).join(", ");
  }

  // ---------------------------------------------------------------- the sheet

  /* One dialog for everything that opens over the page. The phone's Back button undoes the last step and then closes
     it, like Close and Escape do. backTo() is where the keyboard goes when what opened it is gone. */
  function makeSheet(dialog, backTo) {
    let opener = null;
    let depth = 0;           // how many entries the sheet has put in the history
    let undos = [];
    let over = false;        // what it was opened for is done: Back closes it and does not walk through the steps again
    let closed = null;
    const sheet = { turn: 0 };   // grows with every sheet, so that a late answer for an older one is dropped

    if (history.state && history.state.sheet) history.replaceState(null, "");

    function push() { depth += 1; history.pushState({ sheet: depth }, ""); }
    function shut() {
      if (!dialog.open) return;
      sheet.turn += 1;
      dialog.close();
      dialog.replaceChildren();
      depth = 0;
      undos = [];
      const tell = closed;
      closed = null;
      if (tell) tell();
      const back = opener && opener.isConnected && opener.offsetParent ? opener : backTo();
      if (back) back.focus({ preventScroll: true });
    }

    /* fill(dialog) puts it together. more: { carry: an element whose time moves into the heading, closed() } */
    sheet.open = function (kind, fill, more) {
      const opts = more || {};
      const wasOpen = dialog.open;
      if (!wasOpen) opener = document.activeElement;
      sheet.turn += 1;
      if (closed) closed();
      closed = opts.closed || null;
      over = false;
      const show = function () {
        dialog.className = "sheet sheet--" + kind;
        dialog.style.removeProperty("--c");
        dialog.replaceChildren();
        fill(dialog);
        if (!dialog.open) dialog.showModal();
        sheet.top();
      };
      if (!wasOpen) push();
      if (opts.carry) return Kit.swap(show, [["time", opts.carry, function () { return dialog.querySelector(".sheet__time"); }]]);
      show();
      if (!wasOpen && !Kit.still()) dialog.animate([{ transform: getComputedStyle(dialog).getPropertyValue("--from") }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" });
      return Promise.resolve();
    };
    /* A step further inside the same sheet. undo() puts the one before back. */
    sheet.step = function (undo) { push(); undos.push(undo); };
    /* Back to its first step, without undoing the others one by one. */
    sheet.rewind = function () {
      if (depth < 2) return Promise.resolve();
      const back = depth - 1;
      depth = 1;
      undos = [];
      return new Promise(function (resolve) {
        window.addEventListener("popstate", function () { resolve(); }, { once: true });
        history.go(-back);
      });
    };
    sheet.over = function () { over = true; };
    sheet.top = function () {
      dialog.scrollTop = 0;
      const title = dialog.querySelector("h2");
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    };
    sheet.close = function () {
      const back = depth;
      shut();
      if (back) history.go(-back);
    };
    sheet.isOpen = function () { return dialog.open; };

    window.addEventListener("popstate", function () {
      const at = (history.state && history.state.sheet) || 0;
      if (!dialog.open) { if (at) history.back(); return; }        // an entry of a sheet that is gone
      if (!at) { shut(); return; }
      if (over) { shut(); history.go(-at); return; }
      while (depth > at) { depth -= 1; const undo = undos.pop(); if (undo) undo(); }
    });
    dialog.addEventListener("cancel", function (event) { event.preventDefault(); sheet.close(); });
    dialog.addEventListener("click", function (event) {
      if (event.target !== dialog) return;                     // a press on the page behind it
      const box = dialog.getBoundingClientRect();
      if (event.clientY < box.top || event.clientX > box.right || event.clientX < box.left) sheet.close();
    });

    sheet.head = function (words, below) {
      const node = make("header", "sheet__head");
      const title = make("h2");
      title.id = "sheet-h";
      title.append.apply(title, [].concat(words));
      node.append(title, button("text-button sheet__close", "Close", sheet.close));
      if (below) node.append(below);
      return node;
    };
    return sheet;
  }

  // ---------------------------------------------------------------- forms

  const typed = Object.assign({}, core.recall(ME));   // what was typed, kept while this page is open and no longer

  function field(name, label, more) {
    const opts = more || {};
    const box = make("div", "field");
    const input = make(opts.long ? "textarea" : "input");
    const title = make("label", "", label);
    input.id = title.htmlFor = "f-" + name;
    input.name = name;
    if (!opts.long) input.type = opts.type || "text"; else input.rows = 2;
    if (opts.autocomplete) input.autocomplete = opts.autocomplete;
    if (opts.inputMode) input.inputMode = opts.inputMode;
    if (opts.max) input.maxLength = opts.max;
    if (opts.min) input.min = opts.min;
    if (opts.plain) { input.autocapitalize = "characters"; input.spellcheck = false; }
    input.enterKeyHint = opts.enter || "next";
    input.value = typed[name] || "";
    input.addEventListener("input", function () { typed[name] = input.value; if (box.classList.contains("is-wrong")) wrong(box, ""); });
    box.append(title);
    if (opts.hint) {
      const hint = make("p", "field__hint", opts.hint);
      hint.id = input.id + "-hint";
      input.setAttribute("aria-describedby", hint.id);
      box.append(hint);
    }
    box.append(input);
    return box;
  }

  function wrong(box, words) {
    const input = box.querySelector("input, textarea");
    const old = box.querySelector(".notice");
    if (old) old.remove();
    box.classList.toggle("is-wrong", !!words);
    input.setAttribute("aria-invalid", String(!!words));
    if (!words) return;
    const line = make("p", "notice", words);
    line.setAttribute("role", "alert");
    box.append(line);
  }

  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const RULES = {
    name: [function (text) { return text.length > 0; }, "We need a name to call."],
    email: [function (text) { return EMAIL.test(text); }, "Check the email. It's missing something."],
    maybeEmail: [function (text) { return !text || EMAIL.test(text); }, "Check the email. It's missing something."]
  };

  function boxOf(form, name) {
    const input = form.querySelector("[name='" + name + "']");
    return input && input.closest(".field");
  }

  /* True when every field with a rule passes. If not, the first one that does not gets the keyboard. */
  function check(form, names) {
    let firstWrong = null;
    names.forEach(function (one) {
      const pair = Array.isArray(one) ? one : [one, one];
      const box = boxOf(form, pair[0]);
      const input = box.querySelector("input, textarea");
      const ok = RULES[pair[1]][0](input.value.trim());
      wrong(box, ok ? "" : RULES[pair[1]][1]);
      if (!ok && !firstWrong) firstWrong = input;
    });
    if (firstWrong) firstWrong.focus();
    return !firstWrong;
  }
  function said(name) { return (typed[name] || "").trim(); }

  function nameField(label) { return field("name", label || "Name", { autocomplete: "name", max: 80 }); }
  function emailField(hint, label) { return field("email", label || "Email", { type: "email", inputMode: "email", autocomplete: "email", max: 254, hint: hint }); }
  function sendButton(words) {
    const node = make("button", "button button--main", words);
    node.type = "submit";
    return node;
  }

  function keepBox() {
    const row = make("label", "tick");
    const input = make("input");
    input.type = "checkbox";
    input.checked = !!core.recall(ME);
    typed.keep = input.checked;
    input.addEventListener("change", function () { typed.keep = input.checked; });
    row.append(input, make("span", "", "Remember my name and email on this device"));
    return row;
  }
  /* Only after something was really booked or bought, and only what the box said. */
  function keepMe() {
    if (typed.keep) core.remember(ME, { name: said("name"), email: said("email"), phone: said("phone") }, { personal: true });
    else core.remember(ME, null);
  }

  /* An error that belongs to the whole form stands right above its button. more: buttons that lead on. */
  function refuse(form, words, more) {
    clearRefusal(form);
    const box = make("div", "refusal");
    const line = make("p", "notice", words);
    line.setAttribute("role", "alert");
    line.tabIndex = -1;
    box.append.apply(box, [line].concat(more || []));
    form.querySelector(".button--main").before(box);
    box.scrollIntoView({ block: "nearest" });
    line.focus({ preventScroll: true });
  }
  function clearRefusal(form) {
    const old = form.querySelector(".refusal");
    if (old) old.remove();
  }

  /* One press, one call. The button says that it works, and can not be pressed again until the answer is in. */
  async function working(node, task) {
    if (node.getAttribute("aria-disabled") === "true") return null;
    const words = node.textContent;
    node.setAttribute("aria-disabled", "true");
    node.textContent = "One moment";
    let answer;
    try {
      answer = navigator.onLine ? await task() : { ok: false, error: { code: "offline", message: "" } };
    } catch (err) {
      answer = { ok: false, error: { code: "server", message: "" } };
    }
    node.removeAttribute("aria-disabled");
    node.textContent = words;
    return answer;
  }

  /* What a refusal means here, in the shop's words. The core's own sentence is fine for the rest. */
  function errorWords(error) {
    const call = core.shop.phoneLabel ? " Or call " + core.shop.phoneLabel + "." : "";
    const own = {
      offline: "You're offline, so nothing was sent. What you typed stays here. Try again when you're back.",
      server: "That didn't reach the shop, and nothing was charged. Try again." + call,
      rate_limited: "That was a lot of tries. Wait a few minutes, then try again." + call,
      gift_empty: "There's nothing left on that gift card.",
      gift_invalid: "We don't know that code. Check it against the card.",
      code_invalid: "We don't know that code. Check it against the card.",
      sign_in: "You were signed out. Fill in your name and email to go on.",
      expired: "That took too long, so we let it go. Start again."
    };
    // A limit of its own ("You already have 3 visits coming up") says more than ours.
    if (error.code === "rate_limited" && /finish|open|waiting/i.test(error.message || "")) return error.message;
    return own[error.code] || error.message || own.server;
  }

  // ---------------------------------------------------------------- the payment step

  /* Drawn by the core: a labelled preview here, Stripe's own field on a live site. This gives it the words, and the
     type and colors Stripe needs to know. The promise answers when it is paid, or when it can not be paid any more. */
  function payStep(place, payment, more) {
    return core.parts.pay(place, payment, Object.assign(payOptions({ level: 3, focus: true }), more, { text: payWords((more || {}).text) }));
  }
  function payOptions(more) {
    const ink = "#17202B";
    const font = new URL("fonts/special-gothic.woff2", document.baseURI).href;
    return Object.assign({
      appearance: { theme: "flat", variables: { colorPrimary: ink, colorText: ink, colorBackground: "#ffffff", colorDanger: ink, borderRadius: "0px", fontFamily: "'Special Gothic', sans-serif", fontSizeBase: "16px" }, rules: { ".Input": { border: "2px solid " + ink }, ".Label": { fontWeight: "700" } } },
      fonts: [{ family: "Special Gothic", src: "url(" + font + ")", weight: "400 700" }],
      text: payWords()
    }, more);
  }
  function payWords(own) {
    const out = {
      title: "Card", title_setup: "Card", loading: "Opening the card step",
      preview_title: "Card, a preview",
      saved: "Your card is saved.", paid: "{amount} is paid.",
      declined: "Your bank said no, so nothing was charged. Try again, or use another card."
    };
    Object.defineProperties(out, Object.getOwnPropertyDescriptors(own || {}));   // a sentence may be a getter: it counts minutes
    return out;
  }

  // ---------------------------------------------------------------- one visit, on its barber's line

  function cardWords(card) { const brand = card.brand || "card"; return brand.charAt(0).toUpperCase() + brand.slice(1) + " ending " + card.last4; }
  function quoteOf(booking) { return booking.quote || {}; }

  /* What is left to pay, in one sentence. */
  function payLine(booking) {
    const quote = quoteOf(booking);
    const due = typeof booking.due === "number" ? booking.due : quote.dueLaterCents || 0;
    const out = [];
    if (quote.creditUsed) out.push("One of your paid cuts covers it.");
    if (quote.giftCents) out.push(core.money(quote.giftCents) + " comes off your gift card.");
    if (booking.paid) out.push(core.money(booking.paid) + " is paid.");
    if (due > 0) out.push("You pay " + core.money(due) + " at the shop.");
    return out.length ? out.join(" ") : "Nothing left to pay.";
  }

  /* The time before the visit, the time in the chair, and out. The middle part is as long as the visit. */
  function trip(booking) {
    const name = (person(booking.resourceId) || { name: booking.resourceName || "" }).name;
    const list = make("ol", "trip");
    const what = lasts(Math.round((booking.end - booking.start) / MINUTE));
    const steps = [
      ["trip__free", "Until " + short(booking.start), "Move it or cancel it, free."],
      ["trip__in", full(booking.start), "In " + name + "'s chair. " + linesWords(booking.lines) + ", " + what + "."],
      ["trip__out", full(booking.end), "Out. " + payLine(booking)]
    ];
    list.style.setProperty("--n", Math.max(1, Math.round((booking.end - booking.start) / (20 * MINUTE))));
    if (booking.start <= core.time.now()) steps.shift();
    steps.forEach(function (step) {
      const item = make("li", step[0]);
      item.append(make("b", "", step[1]), make("p", "", step[2]));
      list.append(item);
    });
    return list;
  }

  function calendar(booking, className) {
    const node = link(className, "Add to calendar", core.ics(booking));
    node.download = "layover-" + (booking.ref || "visit").toLowerCase() + ".ics";
    return node;
  }
  function directions(className) {
    const at = core.shop.address;
    const node = link(className, "Directions", core.shop.mapsUrl || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([core.shop.name, at.line1, at.city, at.region].join(", ")));
    node.rel = "noopener noreferrer";
    return node;
  }

  /* There is no email in a demo, so the page hands over the link that would have been in it. */
  function mailLine(words, href) {
    const box = make("div", "mail");
    if (core.mode !== "demo") { box.append(make("p", "", words)); return box; }
    const line = make("p", "", "No email was sent. This is a demo. In the real one this comes by email. ");
    line.append(link("", "Open it here.", href));
    box.append(line, make("p", "c-note c-note--preview", core.previewLine()));
    return box;
  }

  return {
    make: make, button: button, link: link, find: find, person: person, clock: clock, short: short, full: full, lasts: lasts, dateOf: dateOf,
    dayName: dayName, isToday: isToday, dayWord: dayWord, when: when, does: does, same: same, linesWords: linesWords, makeSheet: makeSheet,
    typed: typed, field: field, wrong: wrong, boxOf: boxOf, check: check, said: said, nameField: nameField, emailField: emailField,
    sendButton: sendButton, keepBox: keepBox, keepMe: keepMe, refuse: refuse, clearRefusal: clearRefusal, working: working, errorWords: errorWords,
    payStep: payStep, payOptions: payOptions, cardWords: cardWords, payLine: payLine, trip: trip, calendar: calendar, directions: directions, mailLine: mailLine
  };
};
