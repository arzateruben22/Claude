/* What both pages need: times in the shop’s words, the sheet, form fields, the card step, one visit on its line. */
window.LayoverShared = function (core) {
  "use strict";

  const E = window.CoreEngine;
  const Kit = window.CoreKit;
  const MINUTE = 60000;
  const ME = "me";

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


  function find(list, id) { return core.shop[list].find(function (one) { return one.id === id; }) || null; }
  function person(id) { return find("resources", id); }

  /* "4:40" and "PM", from the shop’s clock. */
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
  function dayName(date) { return core.time.label(core.time.toMs(date, 720), "day").replace(",", ""); }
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

  /* "a, b or c" */
  function orList(names) { return names.length > 1 ? names.slice(0, -1).join(", ") + " or " + names[names.length - 1] : names[0] || ""; }
  function optionIds(line) { return (line.options || []).map(function (one) { return one.id || one; }); }
  function visitHref(token) { return "account.html#m=" + encodeURIComponent(token || ""); }
  function alertLine(words) {
    const line = make("p", "notice", words);
    line.setAttribute("role", "alert");
    return line;
  }
  /* The time in big figures. */
  function bigTime(ms) {
    const at = clock(ms);
    const signs = make("span", "time__signs"), half = make("span", "time__half", at.half);
    at.short.split("").forEach(function (sign) { signs.append(make("span", sign === ":" ? "time__colon" : "time__digit", sign)); });
    signs.setAttribute("aria-hidden", "true");
    half.setAttribute("aria-hidden", "true");
    return [make("span", "vh", at.short + " " + at.half), signs, half];
  }
  function dateLine(booking) {
    const date = dateOf(booking.start);
    return (isToday(date) ? "Today, " : "") + dayName(date) + ". Out by " + short(booking.end) + ".";
  }

  /* "Haircut + wash first", from the lines of a booking. */
  function linesWords(lines) {
    return (lines || []).map(function (line) {
      return [line.name].concat((line.options || []).map(function (one) { return (one.name || (find("options", one) || {}).name || "").toLowerCase(); })).join(" + ");
    }).join(", ");
  }


  const MINE = "visits";
  function mine() {
    const list = core.recall(MINE);
    return (Array.isArray(list) ? list : []).filter(function (one) { return one && one.token && one.end > core.time.now() && person(one.resourceId); })
      .sort(function (a, b) { return a.start - b.start; });
  }
  function keepMine(booking, token, theirs) {
    if (!token || !booking) return;
    const was = mine().find(function (one) { return one.token === token; });
    const list = mine().filter(function (one) { return one.token !== token; });
    if (!["pending", "cancelled", "expired", "no_show", "done"].includes(booking.status)) list.push({ token: token, start: booking.start, end: booking.end, resourceId: booking.resourceId, what: linesWords(booking.lines), theirs: was ? was.theirs : theirs });
    core.remember(MINE, list.slice(-4));
  }
  function dropMine(token) { core.remember(MINE, mine().filter(function (one) { return token ? one.token !== token : !one.theirs; })); }
  function signOut() { dropMine(); return core.account.out(); }

  /* "Five haircuts for $170 instead of $190 ..." */
  function packWords(pack, name) {
    const each = find("services", pack.serviceId);
    return (name || pack.name) + " for " + core.money(pack.priceCents) + " instead of " + core.money(each.priceCents * pack.count) + ". Any barber, " + (pack.expiresDays ? "good for " + pack.expiresDays + " days." : "no expiry.");
  }
  /* "Haircut $38. Out in 40 minutes." */
  function holdWords(what, quote, cost) {
    const minutes = lasts(quote ? quote.minutes : what.minutes).replace(/ min/, "\u00a0minutes").replace(/ hr/, "\u00a0hour").replace(/^(\d+) /, "$1\u00a0");
    return what.name + (cost.charAt(0) === "a" ? ", " : " ") + cost + ". Out in " + minutes + ".";
  }
  let first = "";
  function keepFirst() {
    const what = core.shop.services[0];
    const paid = core.account.signedIn() && (core.recall("cuts") || []).includes(what.id);
    const ask = function (who) {
      const quote = core.local.quote({ kind: "booking", lines: [{ id: what.id, qty: 1, options: [], variants: {} }], slot: who && { resourceId: who.id } });
      return quote.ok ? quote : null;
    };
    const now = JSON.stringify([holdWords(what, ask(), paid ? "a paid cut" : core.money(what.priceCents))].concat(core.shop.resources.filter(function (one) { return one.kind === "staff"; }).map(function (one) {
      return does(one, what) && ask(one) ? paid ? "Paid cut" : core.money(ask(one).totalCents) : "\u00a0";
    })));
    if (now === first) return;
    first = now;
    try { localStorage.setItem(core.shop.id + ":first", now); } catch (err) { /* then the next visit opens with the prices in the file */ }
  }

  const fetched = {};
  document.addEventListener("pointerdown", function (event) {
    const link = event.target.closest && event.target.closest("a[href^='account.html'], a[href^='index.html']");
    const page = link && link.getAttribute("href").split(/[#?]/)[0];
    if (!page || fetched[page] || location.pathname.endsWith("/" + page)) return;
    fetched[page] = true;
    [page].concat(page === "account.html" ? ["account.js"] : ["sheets.js", "app.js"]).forEach(function (href) {
      const hint = make("link");
      hint.rel = "prefetch";
      hint.href = href;
      document.head.append(hint);
    });
  }, { passive: true });


  /* One dialog for everything that opens over the page. */
  function makeSheet(dialog, backTo) {
    let opener = null;
    let depth = 0;
    let undos = [];
    let over = false;
    let closed = null;
    const sheet = { turn: 0 };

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

    /* fill(dialog) puts it together. */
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
    /* A step further inside the same sheet. */
    sheet.step = function (undo) { push(); undos.push(undo); };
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
      if (!dialog.open) { if (at) history.back(); return; }
      if (!at) { shut(); return; }
      if (over) { shut(); history.go(-at); return; }
      while (depth > at) { depth -= 1; const undo = undos.pop(); if (undo) undo(); }
    });
    dialog.addEventListener("cancel", function (event) { event.preventDefault(); sheet.close(); });
    dialog.addEventListener("click", function (event) {
      if (event.target !== dialog) return;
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


  const typed = Object.assign({}, core.recall(ME));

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
    box.append(alertLine(words));
  }

  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const RULES = {
    name: [function (text) { return text.length > 0; }, "We need a name to call."],
    toName: [function (text) { return text.length > 0; }, "Whose card is it? The name goes on it."],
    amount: [function (text) { return !!dollars(text); }, "Whole dollars, from " + core.money(((core.shop.gift || {}).minCents) || 0) + " to " + core.money(((core.shop.gift || {}).maxCents) || 0) + "."],
    email: [function (text) { return EMAIL.test(text); }, "Check the email. It’s missing something."],
    maybeEmail: [function (text) { return !text || EMAIL.test(text); }, "Check the email. It’s missing something."]
  };

  function boxOf(form, name) {
    const input = form.querySelector("[name='" + name + "']");
    return input && input.closest(".field");
  }

  /* True when every field with a rule passes. */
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
  /* "45", "$45" and "45.00" are 4500 cents. */
  function dollars(text) {
    const found = /^\$?\s*(\d{1,4})(?:\.00?)?$/.exec(String(text).trim());
    const cents = found ? Number(found[1]) * 100 : 0;
    const rules = core.shop.gift || {};
    return cents >= (rules.minCents || 100) && cents <= (rules.maxCents || cents) ? cents : 0;
  }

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
    row.append(input, make("span", "", "Remember me on this device"));
    return row;
  }
  function keepMe() {
    if (typed.keep) core.remember(ME, { name: said("name"), email: said("email"), phone: said("phone") }, { personal: true });
    else core.remember(ME, null);
  }

  function refuse(form, words, more) {
    clearRefusal(form);
    const box = make("div", "refusal");
    const line = alertLine(words);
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

  /* One press, one call. */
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

  /* What a refusal means here, in the shop’s words. */
  function errorWords(error) {
    const call = core.shop.phoneLabel ? " Or call " + core.shop.phoneLabel + "." : "";
    const own = {
      offline: "You’re offline, so nothing was sent. What you typed stays here. Try again when you’re back.",
      server: "That didn’t reach the shop, and nothing was charged. Try again." + call,
      rate_limited: "That was a lot of tries. Wait a few minutes, then try again." + call,
      gift_empty: "There’s nothing left on that gift card.",
      gift_invalid: "We don’t know that code. Check it against the card.",
      code_invalid: "We don’t know that code. Check it against the card.",
      sign_in: "You were signed out. Fill in your name and email to go on.",
      expired: "That took too long, so we let it go. Start again.",
      not_allowed: "That can’t be changed here now." + call.replace(" Or call", " Call")
    };
    if (error.code === "rate_limited" && /finish|open|waiting/i.test(error.message || "")) return error.message;
    return own[error.code] || error.message || own.server;
  }


  /* The card step, drawn by the core. */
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
    Object.defineProperties(out, Object.getOwnPropertyDescriptors(own || {}));
    return out;
  }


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

  /* The time before the visit, the time in the chair, and out. */
  function trip(booking, can) {
    const name = (person(booking.resourceId) || { name: booking.resourceName || "" }).name;
    const list = make("ol", "trip");
    const what = lasts(Math.round((booking.end - booking.start) / MINUTE));
    const steps = [
      ["trip__free", "Until " + short(booking.start), can && !can.move ? (can.cancel ? "Cancel it, free." : "Call us to change it.") : "Move it or cancel it, free."],
      ["trip__in", full(booking.start), "In " + name + "’s chair. " + linesWords(booking.lines) + ", " + what + "."],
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
  /* A made-up street has no map. */
  function directions(className) {
    const at = core.shop.address;
    if (core.shop.demo && !core.shop.mapsUrl) return link(className, "Where we are", "index.html#find");
    const node = link(className, "Directions", core.shop.mapsUrl || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([core.shop.name, at.line1, at.city, at.region].join(", ")));
    node.rel = "noopener noreferrer";
    return node;
  }

  function mailLine(words, href) {
    const box = make("div", "mail");
    if (core.mode !== "demo") { box.append(make("p", "", words)); return box; }
    const line = make("p", "", "No email was sent. This is a demo. In the real one this comes by email. ");
    line.append(link("", "Open it here.", href));
    box.append(line, make("p", "c-note c-note--preview", core.previewLine()));
    return box;
  }

  return {
    make, button, link, find, person, clock, short, full, lasts, dateOf, dayName, isToday, dayWord, when, does, same,
    linesWords, makeSheet, mine, keepMine, dropMine, dollars, typed, field, wrong, boxOf, check, said, nameField,
    emailField, sendButton, keepBox, keepMe, refuse, clearRefusal, working, errorWords, payStep, payOptions,
    cardWords, payLine, trip, calendar, directions, mailLine, optionIds, visitHref, alertLine, bigTime, dateLine,
    signOut, orList, holdWords, keepFirst, packWords
  };
};
