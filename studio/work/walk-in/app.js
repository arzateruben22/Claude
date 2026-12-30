/* The page of the shop and the client's page. shop.js holds the facts, the core knows the rules, parts.js draws the
   times, the fields and the payment. What is here: the next open chair, and the receipt a visit is booked on.

   A booking is one receipt. The cut, its extras and the time stand at the top and stay there; under them is the step
   that is open: a time, who it is for, the payment, or what was booked. Back leaves the receipt and gives up what
   was waiting for its money. */
(function () {
  "use strict";
  const core = window.Core.init(window.SHOP), parts = window.CoreParts.make(core);
  const $ = function (id) { return document.getElementById(id); };
  const place = $("place");
  let open = null, unpaid = null, opener = null, shopReady = null, turn = 0;
  let want = null;         // what is on the receipt: { id, options, who, slot }
  let soon = null;         // the next open chair

  core.on("notice", say);
  if (document.body.dataset.page === "account") startAccount(); else startIndex();

  /* ---------- small helpers ---------- */

  function make(tag, text, more) {
    const node = Object.assign(document.createElement(tag), more);
    if (text) node.textContent = text;
    return node;
  }
  function say(words) {
    $("notice").textContent = words || "";
    $("notice").hidden = !words;
  }
  function press(words, task, look) {
    const node = make("button", words, { type: "button", className: look || "" });
    node.addEventListener("click", function () { task(node); });
    return node;
  }
  async function working(button, task) {
    if (button.getAttribute("aria-disabled") === "true") return null;
    const words = button.textContent;
    button.setAttribute("aria-disabled", "true");
    button.textContent = "One moment";
    const answer = await task();
    button.removeAttribute("aria-disabled");
    button.textContent = words;
    return answer;
  }
  function service(id) { return core.shop.services.find(function (one) { return one.id === id; }); }
  function nameOf(id) { const one = core.shop.resources.find(function (each) { return each.id === id; }); return one ? one.name : ""; }
  function clock(ms) { return core.time.label(ms, "time"); }
  function dayOf(ms) {
    const date = core.time.parts(ms).date, today = core.time.today();
    if (date === today) return "Today";
    if (date === core.time.parts(core.time.now() + 86400000).date) return "Tomorrow";
    return core.time.label(ms, "day").split(",")[0];
  }

  /* ---------- the page ---------- */

  /* The buttons first: a press on a page that is still loading is not lost. */
  async function startIndex() {
    addEventListener("popstate", closeStep);
    $("back").addEventListener("click", function () { history.back(); });
    document.querySelectorAll("[data-book]").forEach(function (button) {
      button.addEventListener("click", function () { opener = button; begin({ id: button.dataset.book }); });
    });
    document.querySelectorAll("[data-crew]").forEach(function (button) {
      button.addEventListener("click", function () { opener = button; begin({ id: core.shop.services[0].id, who: button.dataset.crew }); });
    });
    document.querySelector("[data-take]").addEventListener("click", function (event) {
      if (!soon) return;                                       // then it is a link to the prices
      event.preventDefault();
      opener = event.currentTarget;
      begin({ id: core.shop.services[0].id, slot: soon });
    });
    const resumed = core.pay.resume();                         // back from the bank's own page
    shopReady = resumed.then(function () { return core.catalog(); });
    const back = await resumed, ready = await shopReady;
    if (!ready.ok) say(ready.error.message);
    fill();
    core.on("catalog", fill);
    if (back) return afterBank(back);
    const again = core.recall("again");
    if (!again || !$("step").hidden) return;
    core.forget("again");
    begin(Object.assign(fromBooking(again.booking), { slot: again.slot || null }), again.message);
  }

  async function fill() {
    const answer = await core.catalog();
    if (!answer.ok) return;
    document.querySelectorAll("[data-price]").forEach(function (node) {
      const one = answer.shop.services.find(function (each) { return each.id === node.dataset.price; });
      if (one) node.textContent = core.money(one.priceCents);
    });
    document.querySelector("[data-open]").textContent = core.open().label;
    const today = document.querySelector('[data-day="' + core.time.parts(core.time.now()).dow + '"]');
    if (today) today.setAttribute("aria-current", "date");
    findChairs();
  }

  /* The chair at the end of the walk is the next one that is free. */
  async function findChairs() {
    const lines = [{ id: core.shop.services[0].id }];
    const first = await core.next({ lines: lines, count: 1, scan: 21 });
    soon = first.ok ? first.slots[0] || null : null;
    const take = document.querySelector("[data-take]");
    if (soon) {
      document.querySelector("[data-soon-top]").textContent = "Next open chair, with " + nameOf(soon.resourceId);
      document.querySelector("[data-soon]").textContent = dayOf(soon.start) + " " + clock(soon.start);
      take.textContent = "Take it";
      take.setAttribute("aria-label", "Take the chair with " + nameOf(soon.resourceId) + ", " + dayOf(soon.start) + " at " + clock(soon.start));
    }
    core.shop.resources.forEach(async function (one) {
      const spot = document.querySelector('[data-next="' + one.id + '"]');
      if (!spot) return;
      const found = await core.next({ lines: lines, resourceId: one.id, count: 1, scan: 21 });
      const slot = found.ok ? found.slots[0] : null;
      spot.textContent = slot ? dayOf(slot.start) + " " + clock(slot.start) : "";
    });
  }

  /* ---------- the receipt ---------- */

  async function begin(wanted, words) {
    want = { id: wanted.id, options: wanted.options || [], who: wanted.who || "", slot: wanted.slot || null };
    if ($("step").hidden) history.pushState({ step: true }, "");
    $("shop").hidden = true;
    $("step").hidden = false;
    document.body.classList.add("has-step");
    say(words);
    scrollTo(0, 0);
    fresh("One moment");
    await shopReady;
    if ($("step").hidden) return;
    if (want.slot) details(); else pickTime(true);
  }

  /* A new step. An answer that comes in for an older one is ignored. */
  function fresh(words) {
    endPart();
    turn += 1;
    const inside = make("div");
    if (words) inside.append(make("p", words, { className: "wait" }));
    place.replaceChildren(inside);
    return inside;
  }
  function endPart() {
    if (unpaid) giveUp(unpaid);
    unpaid = null;
    if (open) open.destroy();
    open = null;
  }
  async function giveUp(started) {
    const answer = await core.pay.leave(started);
    if (!answer.ok) return say(answer.error.message);
    if (answer.paid && $("step").hidden) return showDone(Object.assign({}, started, answer.paid), started.token);
    if (answer.message) say(answer.message);
    if (!$("shop").hidden) findChairs();
  }
  function closeStep() {
    endPart();
    turn += 1;
    want = null;
    place.replaceChildren();
    $("lines").replaceChildren();
    $("step").hidden = true;
    $("shop").hidden = false;
    document.body.classList.remove("has-step");
    if (opener) { opener.focus(); opener.scrollIntoView({ block: "center" }); }
    findChairs();
  }

  function booking() {
    const out = { lines: [{ id: want.id, options: want.options }] };
    if (want.who) out.resourceId = want.who;
    return out;
  }
  function fromBooking(row) {
    const line = row.lines[0];
    return { id: line.id, options: line.options || [], who: row.resourceId || "" };
  }
  function minutes() {
    return want.options.reduce(function (sum, id) { return sum + core.shop.options.find(function (one) { return one.id === id; }).minutes; }, service(want.id).minutes);
  }

  function row(what, cost, more) {
    const node = make("div", "", { className: "line " + (more || "") });
    node.append(what.nodeType ? what : make("span", what));
    if (cost) node.append(cost.nodeType ? cost : make("span", cost));
    return node;
  }

  /* While a time is being chosen the extras and the barbers can be pressed. After that only what was chosen stands there. */
  function drawLines(isOpen, quote) {
    const one = service(want.id), box = $("lines"), all = [];
    all.push(row(make("h2", one.name), core.money(one.priceCents), "line--big"));
    if (isOpen) {
      if (one.options.length) {
        const extras = make("div", "", { className: "ticks" });
        extras.setAttribute("role", "group");
        extras.setAttribute("aria-label", "Add to it");
        one.options.forEach(function (id) {
          const extra = core.shop.options.find(function (each) { return each.id === id; });
          const label = make("label", "", { className: "line" }), input = make("input", "", { type: "checkbox", checked: want.options.includes(id) });
          input.addEventListener("change", function () {
            want.options = one.options.filter(function (each) { return each === id ? input.checked : want.options.includes(each); });
            sum(all[all.length - 1]);
            pickTime(false);
          });
          label.append(input, make("span", extra.name), make("span", "+" + core.money(extra.priceCents)));
          extras.append(label);
        });
        all.push(extras);
      }
      const who = make("div", "", { className: "who" });
      who.setAttribute("role", "group");
      who.setAttribute("aria-label", "With");
      [{ id: "", name: "Anyone" }].concat(core.shop.resources).forEach(function (each) {
        const pick = press(each.name, function () {
          want.who = each.id;
          who.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === pick)); });
          pickTime(false);
        });
        pick.setAttribute("aria-pressed", String(want.who === each.id));
        who.append(pick);
      });
      all.push(who);
    } else {
      want.options.forEach(function (id) {
        const extra = core.shop.options.find(function (each) { return each.id === id; });
        all.push(row(extra.name, core.money(extra.priceCents)));
      });
      const when = make("p");
      when.append(make("b", dayOf(want.slot.start) + (/^To/.test(dayOf(want.slot.start)) ? "" : ", " + core.time.label(want.slot.start, "day").split(", ")[1]) + " " + clock(want.slot.start)), make("span", " with " + nameOf(want.slot.resourceId)));
      all.push(row(when, unpaid ? null : press("Change", function () { want.slot = null; pickTime(true); }, "text"), "line--when"));
    }
    const total = make("div", "", { className: "line line--total" });
    all.push(total);
    box.replaceChildren.apply(box, all);
    sum(total, quote);
  }

  function sum(node, quote) {
    const all = quote || core.local.quote({ kind: "booking", lines: booking().lines });
    const cents = all.ok === false ? service(want.id).priceCents : all.totalCents;
    node.replaceChildren(make("span", "Total, " + minutes() + " min"), make("span", core.money(cents)));
  }

  /* ---------- the steps ---------- */

  function pickTime(isNew) {
    if (isNew) drawLines(true);
    say("");
    const what = booking();
    open = parts.times(fresh(), what, {
      focus: false,
      short: true,
      onPick: function (slot) { want.slot = slot; details(); },
      waitUntil: true,
      onWait: function (date, until) { joinWaitingList(what, date, until); }
    });
    if (isNew) $("step").querySelector(".paper__name").scrollIntoView({ block: "nearest" });
  }

  async function details() {
    const inside = fresh("One moment"), mine = turn, what = booking(), slot = want.slot;
    const wanted = { kind: "booking", lines: what.lines, slot: { start: slot.start, resourceId: slot.resourceId } };
    drawLines(false);
    let quote = await core.quote(wanted);
    if (mine !== turn) return;
    if (!quote.ok) return refused(quote.error);
    inside.replaceChildren();
    drawLines(false, quote);
    const form = detailsForm(inside, "Who is it for?", "Pay " + core.money(quote.dueNowCents) + " and book");
    form.terms(quote.policy.sentences);
    const idem = core.idem();
    form.onSend(async function (typed) {
      const answer = await core.book.start({ lines: what.lines, slot: wanted.slot, client: form.person(typed), agreed: true, quote: quote, idem: idem });
      if (answer.ok) return answer.payment && mine !== turn ? giveUp(answer) : pay(answer);
      if (mine !== turn) return null;
      quote = form.newPrice(answer.error) || quote;
      return form.refuse(answer.error);
    });
  }

  function joinWaitingList(what, date, until) {
    const form = detailsForm(fresh(), "Tell me if a chair opens", "Put me on the list"), idem = core.idem();
    form.onSend(async function (typed) {
      const answer = await core.wait.join(Object.assign({}, what, { date: date, until: until || undefined, client: form.person(typed), idem: idem }));
      if (!answer.ok) return form.refuse(answer.error);
      const head = make("h3", "You’re on the list. We’ll email you when a chair opens.", { tabIndex: -1 });
      fresh().append(head);
      head.focus();
    });
  }

  async function pay(started, kept) {
    if (!started.payment) return showDone(started, started.token);
    const inside = fresh();
    unpaid = Object.assign({ kept: { what: "booking", token: started.token } }, started);
    if (want && want.slot) drawLines(false, started.quote);
    open = parts.pay(inside, started.payment, {
      what: "booking", token: started.token, quote: started.quote, focus: true,
      onNext: want ? function (slot) { want.slot = slot; details(); } : null,
      onRestart: function () { if (want) { want.slot = null; pickTime(true); } else history.back(); }
    });
    const result = await open.promise;
    if (!result || !result.ok) return;
    unpaid = null;
    showDone(Object.assign({}, started, result), started.token);
  }

  function showDone(result, token) {
    if ($("step").hidden) { history.pushState({ step: true }, ""); $("shop").hidden = true; $("step").hidden = false; document.body.classList.add("has-step"); }
    $("lines").replaceChildren();                              // what was booked says it all itself
    open = parts.done(fresh(), result, { token: token });
    scrollTo(0, 0);
  }

  function afterBank(result) {
    const kept = result.kept || {};
    if (result.ok) return showDone(result, kept.token);
    if (result.payment && kept.what) {
      history.pushState({ step: true }, "");
      $("shop").hidden = true; $("step").hidden = false; document.body.classList.add("has-step");
      pay({ payment: result.payment, token: kept.token });
    }
    say(result.error.message);
  }

  function refused(error) {
    open = parts.problem(fresh(), error, {
      onNext: function (slot) { want.slot = slot; details(); },
      onRestart: function () { want.slot = null; pickTime(true); }
    });
  }

  function detailsForm(inside, words, sendWords) {
    const isKnown = core.account.signedIn();
    const head = make("h3", isKnown ? "You’re signed in" : words, { tabIndex: -1 }), form = make("form", "", { noValidate: true });
    const asks = make("div"), terms = make("div", "", { className: "terms" }), error = make("p", "", { hidden: true, className: "wrong" }), send = make("button", sendWords, { type: "submit", className: "main" });
    error.setAttribute("role", "alert");
    form.append(asks, terms, error, send);
    inside.append(head, form);
    const asked = parts.fields(asks, isKnown ? [] : [
      { id: "name", type: "name", label: "Name", required: true },
      { id: "email", type: "email", label: "Email", required: true }
    ]);
    head.focus({ preventScroll: true });
    if (inside.getBoundingClientRect().top > innerHeight * .6) inside.scrollIntoView();
    function complain(text) { error.textContent = text; error.hidden = !text; }
    return {
      person: function (typed) { return isKnown ? null : { name: typed.name, email: typed.email }; },
      terms: function (sentences) {
        terms.replaceChildren();
        ["now", "later", "cancel"].forEach(function (name) { if ((sentences || {})[name]) terms.append(make("p", sentences[name])); });
      },
      newPrice: function (problem) {
        if (problem.field !== "expectCents" || !problem.quote) return null;
        this.terms((problem.quote.policy || {}).sentences);
        drawLines(false, problem.quote);
        send.textContent = "Pay " + core.money(problem.quote.dueNowCents) + " and book";
        return problem.quote;
      },
      onSend: function (task) {
        form.addEventListener("submit", async function (event) {
          event.preventDefault();
          complain("");
          if (asked.check()) await working(send, function () { return task(asked.read()); });
        });
      },
      refuse: function (problem) {
        if (asked.showError(problem)) return;
        if (problem.slots || problem.next || ["slot_taken", "closed", "full", "too_soon", "too_far"].includes(problem.code)) return refused(problem);
        complain(problem.message);
        send.focus();
      }
    };
  }

  /* ---------- the page behind the emailed links ---------- */

  async function startAccount() {
    const back = await core.pay.resume();
    parts.fromLink(place, {
      text: {}, manage: { short: true }, account: { short: true, onAgain: function (answer) { if (answer.lines.length) goBook({ booking: answer, message: answer.message }); else say(answer.message); } },
      wait: { onPick: function (slot, wait) { goBook({ booking: wait, slot: slot }); } }
    });
    if (back) say(back.ok ? back.message || "Your bank approved it." : back.error.message);
  }
  function goBook(choice) {
    core.remember("again", { booking: { lines: choice.booking.lines, resourceId: choice.booking.resourceId || null }, slot: choice.slot || null, message: choice.message || "" });
    location.href = "index.html";
  }
})();
