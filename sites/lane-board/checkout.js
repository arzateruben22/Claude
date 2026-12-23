/* Checkout: one screen for the four things sold here.

     Checkout.open("wash" | "month" | "book" | "gift", numeral, opener)
     numeral: the figure on the page that moves into the sheet, or null. opener: gets the focus back.

   It shows `choice` from app.js and writes to it, so the page behind it always agrees.
   When everything typed is good, pay.js gets an order: what the core's start call takes, and what to remember. */
(function () {
  "use strict";

  const S = window.Skylark, C = window.Common, core = S.core, choice = S.choice, byId = S.byId, build = S.build;
  const site = window.SHOP.site;
  const sheet = byId("sheet"), form = byId("sheet-form");
  const TITLES = { wash: "Your wash", month: "Wash all month", book: "Wash book", gift: "Gift a wash" };
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let mode = "wash";
  let opener = null;
  const HELD_FOR = 30 * 60000;
  const attempts = new Map();                  // what is being bought: the key it is sent with. The same thing twice goes on with the same payment
  let held = null;                             // the code or gift card on a payment that was left open: the core keeps it there for a while
  let code = "", gift = null;                  // a discount code that works, or a gift card: { code, balanceCents }
  let asked = 0;                               // counts the codes sent off, so a late answer is dropped
  let otherTip = false;
  let busy = false;                            // an order is on its way to the core: a second press does nothing
  let isGone = false;                          // it is bought, and the next page is on its way

  const washOf = function () { return mode === "month" ? choice.month : mode === "book" ? choice.book : choice.wash; };
  const cents = function (typed) { const n = Number(String(typed).replace(/[$,\s]/g, "")); return typed !== "" && Number.isFinite(n) ? Math.round(n * 100) : null; };

  // ---------------------------------------------------------------- what is being bought

  function request() {
    if (mode === "gift") return { kind: "gift", amountCents: choice.amount };
    if (mode === "month") return { kind: "plan", planId: S.plan(washOf(), choice.size).id };
    const ask = mode === "book" ? { kind: "pack", packId: S.book(washOf(), choice.size).id } : { kind: "code", lines: S.washLines(washOf(), choice.extras), tipCents: choice.tip };
    if (code) ask.code = code;
    return ask;
  }

  /* The total as it stands. A gift card is taken off here, and again by the core, which decides. */
  function total() {
    let quote = core.local.quote(request());
    if (!quote.ok && code) { code = ""; quote = core.local.quote(request()); }
    if (!quote.ok) return { quote: null, giftCents: 0, dueCents: 0 };
    let off = gift ? Math.min(gift.balanceCents, quote.totalCents) : 0;
    const left = quote.totalCents - off;
    if (left > 0 && left < 50) off -= 50 - left;             // a card can not be charged less than 50 cents
    return { quote: quote, giftCents: off, dueCents: quote.totalCents - off };
  }

  // ---------------------------------------------------------------- painting

  function sum(label, amount, big) {
    return build("tr", big ? { class: "is-total" } : {}, [build("th", { scope: "row", text: label }), build("td", { text: amount })]);
  }

  function paintSums() {
    const now = total(), quote = now.quote, lines = [];
    const exact = core.moneyExact;
    if (quote) {
      if (mode === "wash") {
        const wash = washOf(), size = S.sizeOf(choice.size);
        lines.push(sum("No. " + S.number(wash) + " " + S.item(wash).name + ", " + (choice.size === "suv" ? size.name : size.name.toLowerCase()), exact(S.item(wash).priceCents + size.addCents)));
        choice.extras.forEach(function (id) { lines.push(sum(S.option(id).name, exact(S.option(id).priceCents))); });
      } else if (mode === "gift") lines.push(sum("Gift card", exact(quote.totalCents)));
      else lines.push(sum(quote.lines[0].name, exact(quote.lines[0].totalCents)));
      if (quote.discountCents) lines.push(sum(quote.discountLabel, "-" + exact(quote.discountCents)));
      if (quote.tipCents) lines.push(sum("Tip", exact(quote.tipCents)));
      if (now.giftCents) lines.push(sum("Gift card", "-" + exact(now.giftCents)));
      lines.push(sum(mode === "month" ? "Total today" : "Total", exact(now.dueCents), true));
    }
    byId("sheet-sums").replaceChildren.apply(byId("sheet-sums"), lines);

    const month = mode === "month" && quote;
    byId("sheet-terms").textContent = mode === "gift" ? "It never expires. Any amount left on it stays on it."
      : month ? core.money(quote.totalCents) + " is charged now and every month on this date until you stop. One car, one wash a day. A month already started is not refunded. No sales tax on a car wash."
      : mode === "book" ? "Good any day we're open. It never expires. Full refund while nobody has used it. No sales tax on a car wash."
      : "Good any day we're open. It never expires. Full refund until it's used. No sales tax on a car wash.";
    const pay = byId("sheet-pay");
    pay.disabled = !quote;
    pay.setAttribute("aria-disabled", String(busy));
    pay.textContent = busy ? "One moment" : !quote ? "Pick an amount" : now.dueCents === 0 ? "Get my code" : "Pay " + (now.dueCents % 100 ? exact(now.dueCents) : core.money(now.dueCents)) + (month ? " and join" : "");
  }

  function paintNumbers() {
    const box = byId("sheet-numbers");
    if (!box.querySelector(".pick")) S.washes.forEach(function (one) {
      const input = build("input", { type: "radio", name: "number", value: one.id, "aria-label": "No. " + one.n + " " + S.item(one.id).name });
      input.addEventListener("change", function () { changeNumber(one.id); });
      box.append(build("label", { class: "pick" }, [input, build("span", { text: String(one.n), "aria-hidden": "true" })]));
    });
    const wash = washOf();
    S.all("input", box).forEach(function (input) { input.checked = input.value === wash; });
    byId("sheet-name").textContent = S.item(wash).name;
    const base = mode === "month" ? S.plan(wash, choice.size).priceCents : mode === "book" ? S.book(wash, choice.size).priceCents : S.item(wash).priceCents + S.sizeOf(choice.size).addCents;
    byId("sheet-price").textContent = core.money(base) + (mode === "month" ? " a month" : mode === "book" ? " for five" : "");
    const out = mode === "wash" ? S.outIn(wash, choice.extras) : null;
    byId("sheet-in").textContent = S.item(wash).desc + "." + (out === null ? "" : " Out in about " + out + " min from now.");
    const note = S.sizeOf(choice.size).desc, el = byId("sheet-size-note");
    el.hidden = !note;
    el.textContent = note ? S.sizeOf(choice.size).name + ": " + note + "." : "";
  }

  function paintExtras() {
    const box = byId("sheet-extras"), wash = washOf(), offered = S.item(wash).options;
    if (box.dataset.made !== wash) {
      box.dataset.made = wash;
      box.replaceChildren.apply(box, offered.map(function (id) {
        const one = S.option(id);
        const input = build("input", { type: "checkbox", value: id });
        input.addEventListener("change", function () {
          choice.extras = offered.filter(function (other) { return other === id ? input.checked : choice.extras.includes(other); });
          byId("sheet-extras-note").textContent = standingNote(wash);
          S.paint();
        });
        return build("label", { class: "extra" }, [input, build("span", {}, [one.name + " ", build("small", { text: "+" + one.minutes + " min" })]), build("b", { text: core.money(one.priceCents) })]);
      }));
    }
    S.all("input", box).forEach(function (input) { input.checked = choice.extras.includes(input.value); });
  }

  /* What a number already has in it, when that explains a shorter list. */
  function standingNote(wash) {
    const has = (site.included || {})[wash] || [];
    if (!has.length) return "";
    const names = has.map(function (id) { return S.option(id).name.toLowerCase(); });
    const text = names.join(" and ");
    return text.charAt(0).toUpperCase() + text.slice(1) + (has.length > 1 ? " are" : " is") + " already in a No. " + S.number(wash) + ".";
  }

  function changeNumber(id) {
    if (mode === "month") choice.month = id;
    else if (mode === "book") choice.book = id;
    else {
      const gone = choice.extras.filter(function (one) { return !S.item(id).options.includes(one); });
      choice.extras = choice.extras.filter(function (one) { return S.item(id).options.includes(one); });
      choice.wash = id;
      byId("sheet-extras-note").textContent = gone.length ? gone.map(function (one) { return S.option(one).name + " is already in a No. " + S.number(id) + ". Removed."; }).join(" ") : standingNote(id);
      S.showGlass(true);
    }
    S.paint();
  }

  function paintTips() {
    const values = site.tipChoices.map(function (one) { return [one, core.money(one)]; }).concat([["other", "Other"], [0, "No tip"]]);
    S.wordChoice(byId("sheet-tips"), "tip", values, otherTip ? "other" : choice.tip, function (value) {
      otherTip = value === "other";
      choice.tip = otherTip ? tipTyped() : value;
      paint();
      if (otherTip) byId("tip-other").focus();
    });
    byId("tip-other-field").hidden = !otherTip;
  }

  /* A tip can not be more than the wash itself: that is a slip of the finger. */
  function tipTyped() {
    const typed = cents(byId("tip-other").value);
    const most = S.item(washOf()).priceCents + S.sizeOf(choice.size).addCents;
    return typed && typed > 0 ? Math.min(typed, most) : 0;
  }

  let otherAmount = false;
  function amountTyped() {
    const typed = cents(byId("amount-other").value), rules = core.shop.gift;
    return typed !== null && typed >= rules.minCents && typed <= rules.maxCents ? typed : null;
  }
  function paintAmounts() {
    const listed = core.shop.gift.amountsCents.includes(choice.amount) && !otherAmount;
    S.wordChoice(byId("sheet-amounts"), "sheet-amount", S.amountChoices(), listed ? choice.amount : "other", function (value) {
      otherAmount = value === "other";
      choice.amount = otherAmount ? amountTyped() : value;
      S.paint();
      if (otherAmount) byId("amount-other").focus();
    });
    byId("amount-other-field").hidden = listed;
  }

  /* Their own car at the start of the Paid ahead lane, in their size, with their number on its roof. */
  function paintLane() {
    const box = byId("sheet-lane"), key = mode === "gift" ? "gift" : S.number(washOf()) + choice.size;
    if (box.dataset.shows === key) return;
    box.dataset.shows = key;
    box.replaceChildren(C.ownLane(mode === "gift" ? null : { n: S.number(washOf()), size: choice.size }, 0));
  }

  function paint() {
    if (!sheet.open) return;
    byId("sheet-title").textContent = TITLES[mode];
    S.all("[data-modes]", form).forEach(function (el) { el.hidden = !el.dataset.modes.split(" ").includes(mode); });
    byId("who-legend").textContent = mode === "gift" ? "And from you" : mode === "month" ? "Where do we email your pass?" : "Where do we email your code?";
    if (mode === "gift") paintAmounts(); else paintNumbers();
    paintLane();
    if (mode === "wash") { paintExtras(); paintTips(); }
    paintSums();
  }

  // ---------------------------------------------------------------- opening and closing

  function show(next, from) {
    mode = next;
    opener = from;
    asked += 1;
    code = "";
    gift = null;
    byId("pay-apply").textContent = "Apply";
    otherAmount = mode === "gift" && !core.shop.gift.amountsCents.includes(choice.amount);
    if (mode === "month" && !choice.month) choice.month = choice.wash || "w1";
    if (mode === "book") choice.book = choice.wash || choice.book;
    otherTip = false;
    byId("pay-code").value = "";
    S.all("[aria-invalid]", form).forEach(clearError);
    byId("pay-code-error").textContent = "";
    fail("");
    byId("sheet-extras-note").textContent = mode === "wash" ? standingNote(choice.wash) : "";
    fillPerson();
    form.hidden = false;
    byId("sheet-next").hidden = true;
    sheet.showModal();
    sheet.scrollTop = 0;
    paint();
    byId("sheet-title").focus({ preventScroll: true });
  }

  /* What this phone was told to remember, or what the account says about someone who is signed in. */
  async function fillPerson() {
    const name = byId("who-name"), email = byId("who-email");
    if (name.value || email.value) return;
    let me = core.recall("me");
    if (me) byId("who-keep").checked = true;
    else if (core.account.signedIn()) {
      const answer = await core.account.me();
      me = answer.ok ? answer.client : null;
    }
    if (!me || name.value || email.value) return;
    name.value = me.name || "";
    email.value = me.email || "";
  }

  function open(next, numeral, from) {
    if (sheet.open) return;
    history.pushState({ sheet: "form" }, "");
    CoreKit.swap(function () { show(next, from); }, numeral ? [["number", numeral, pickedNumeral]] : []);
  }

  /* The number on the roof of their car in the sheet, and that car: what is carried from step to step. */
  function pickedNumeral() { return byId("sheet-lane").querySelector(".car b"); }
  function pickedCar() { return byId("sheet-lane").querySelector(".car"); }

  function hide() {
    if (!sheet.open) return;
    leavePay();
    sheet.close();
    S.paint();
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  }

  /* The phone's Back button, Escape and Close go back in the history by as many steps as are open, so none is left behind:
     the page, the sheet, the payment. Back from the payment shows the sheet as it was. */
  const step = function () { return (history.state && history.state.sheet) || null; };
  function close() { if (step()) history.go(step() === "pay" ? -2 : -1); else hide(); }

  let away = null;                             // where to go once the steps are taken back
  window.addEventListener("popstate", function () {
    if (away) { const to = away; away = null; location.assign(to); return; }
    if (!step()) return hide();
    if (step() === "form" && !byId("sheet-next").hidden) return backToForm("Nothing was charged. " + stillPicked());
    if (step() === "pay" && byId("sheet-next").hidden) history.back();     // Forward, to a payment that was left
  });
  sheet.addEventListener("cancel", function (event) { event.preventDefault(); close(); });
  byId("sheet-close").addEventListener("click", close);
  sheet.addEventListener("click", function (event) { if (event.target === sheet && event.clientX < sheet.getBoundingClientRect().left) close(); });
  if (step()) history.replaceState(null, "");                                    // a reload with the sheet open starts on the page
  window.addEventListener("pageshow", function (event) { isGone = false; if (event.persisted && !step()) hide(); });

  /* Off to the page of the code. The steps of the sheet leave the history first, so Back from there is the page. */
  function leave(to) {
    isGone = true;
    if (!step()) return location.assign(to);
    away = to;
    history.go(step() === "pay" ? -2 : -1);
  }

  // ---------------------------------------------------------------- the payment step, inside the same sheet

  let endPay = null;
  function leavePay() {
    if (endPay) endPay();
    endPay = null;
    byId("sheet-next").hidden = true;
    byId("sheet-next").replaceChildren();
    form.hidden = false;
  }

  /* node: the drawn step. end: stops what runs in it. car: their car as the step shows it, further up the lane. */
  function showPay(node, car, end) {
    const picked = mode === "gift" ? null : pickedCar();
    if (code || gift) held = { typed: code || gift.code, gift: gift, what: "No. " + S.number(washOf()), until: core.time.now() + HELD_FOR };
    if (step() !== "pay") history.pushState({ sheet: "pay" }, "");
    CoreKit.swap(function () {
      form.hidden = true;
      byId("sheet-next").replaceChildren(node);
      byId("sheet-next").hidden = false;
      endPay = end;
      sheet.scrollTop = 0;
      const title = node.querySelector("h2");
      if (title) title.focus({ preventScroll: true });
    }, picked && car ? [["number", picked, car]] : []);
  }

  function backToForm(words, isWrong) {
    leavePay();
    paint();
    if (isWrong) fail(words); else note(words);
    byId("sheet-pay").scrollIntoView({ block: "end" });
    byId("sheet-pay").focus({ preventScroll: true });
  }

  /* "Your No. 3 is still picked.", in the words of what is being bought. */
  function stillPicked() {
    return mode === "gift" ? "Your gift card is still here." : "Your No. " + S.number(washOf()) + " is still picked.";
  }

  // ---------------------------------------------------------------- typing, and what is wrong with it

  function fail(text) { byId("sheet-error").textContent = text; byId("sheet-note").textContent = ""; }
  /* Something to know that is nobody's mistake. */
  function note(text) { fail(""); byId("sheet-note").textContent = text; }

  function setError(input, text) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", input.id + "-error");
    byId(input.id + "-error").textContent = text;
  }
  function clearError(input) {
    input.removeAttribute("aria-invalid");
    const error = byId(input.id + "-error");
    if (error) error.textContent = "";
  }
  form.addEventListener("input", function (event) {
    if (event.target.getAttribute("aria-invalid")) clearError(event.target);
    fail("");
  });
  byId("tip-other").addEventListener("input", function () { choice.tip = tipTyped(); paint(); });
  byId("amount-other").addEventListener("input", function () { choice.amount = amountTyped(); paint(); });

  /* A discount code is checked at once. Anything else may be a gift card, and the core knows those. */
  async function applyCode() {
    const field = byId("pay-code"), typed = field.value.trim().toUpperCase();
    const mine = asked += 1;
    clearError(field);
    code = "";
    gift = null;
    if (typed) {
      code = typed;
      const quote = core.local.quote(request());
      if (!quote.ok || quote.partial) {
        code = "";
        byId("pay-apply").textContent = "Checking";
        const card = await core.gift.check(typed);
        if (mine !== asked) return;
        byId("pay-apply").textContent = "Apply";
        if (card.ok && card.balanceCents > 0) gift = { code: typed, balanceCents: card.balanceCents };
        else if (held && held.typed === typed && held.until > core.time.now()) { gift = held.gift; if (!gift) code = typed; }
        else if (card.ok) setError(field, "That gift card is used up.");
        else if (quote.partial) code = typed;
        else if (card.error.code === "server") setError(field, card.error.message);
        else setError(field, "We don't know that code.");
      }
    }
    paint();
  }
  byId("pay-apply").addEventListener("click", applyCode);
  byId("pay-code").addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); applyCode(); } });

  function check() {
    const wrong = [];
    const need = function (id, text, good) {
      const input = byId(id);
      clearError(input);
      if (!(good ? good(input.value.trim()) : input.value.trim())) { setError(input, text); wrong.push(input); }
    };
    const isEmail = function (value) { return EMAIL.test(value); };
    if (mode === "gift") {
      if (choice.amount === null) need("amount-other", "Any amount from " + core.money(core.shop.gift.minCents) + " to " + core.money(core.shop.gift.maxCents) + ".", function () { return false; });
      need("to-name", "Who is it for?");
      need("to-email", "That email doesn't look right.", function (value) { return !value || isEmail(value); });
      need("to-day", "Pick today or a later day.", function (value) { return !value || value >= core.time.today(); });
    }
    if (mode === "month") {
      need("car-plate", "We need the plate. The pass is for one car.");
      need("car-make", "What car is it?");
    }
    const name = byId("who-name").value.trim(), email = byId("who-email").value.trim();
    clearError(byId("who-name"));
    clearError(byId("who-email"));
    if (!name && !email) {
      setError(byId("who-name"), "We need a name and an email to send the code to.");
      byId("who-email").setAttribute("aria-invalid", "true");
      wrong.push(byId("who-name"));
    } else {
      need("who-name", "What name is it under?");
      need("who-email", email ? "That email doesn't look right." : "We need an email to send the code to.", isEmail);
    }
    if (wrong.length) wrong[0].focus();
    return !wrong.length;
  }

  // ---------------------------------------------------------------- handing over to the payment step

  const value = function (id) { return byId(id).value.trim(); };

  /* What the core's start calls take (API.md, section 9), for the thing being bought. */
  function buildOrder() {
    const args = request(), kind = args.kind;
    delete args.kind;
    const client = { name: value("who-name"), email: value("who-email") };
    if (kind === "gift") {
      args.to = { name: value("to-name") };
      if (value("to-email")) args.to.email = value("to-email");
      args.from = client;
      if (value("to-message")) args.message = value("to-message");
      if (value("to-day") > core.time.today()) args.deliverAt = core.time.toMs(value("to-day"), 9 * 60);
      args.design = "plain";
    } else args.client = client;
    if (kind === "plan") {
      args.vehicle = { plate: value("car-plate").toUpperCase(), model: value("car-make"), size: choice.size };
      if (value("car-color")) args.vehicle.color = value("car-color");
    }
    if (kind === "code" && value("who-plate")) args.vehicle = { plate: value("who-plate").toUpperCase(), size: choice.size };
    if (gift && (kind === "code" || kind === "pack")) args.giftCode = gift.code;
    const buying = JSON.stringify([kind, args]);
    if (!attempts.has(buying)) attempts.set(buying, core.idem());
    args.idem = attempts.get(buying);
    return { kind: kind, args: args, dueCents: total().dueCents, keep: byId("who-keep").checked, mode: mode, number: mode === "gift" ? null : S.number(washOf()),
      name: mode === "gift" ? "Gift card" : S.item(washOf()).name, size: mode === "gift" ? null : choice.size, last: kind === "code" ? { wash: choice.wash, size: choice.size, extras: choice.extras.slice() } : null };
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (busy || isGone || !check()) return;
    // A code that was typed and not applied yet. The total changes with it, so it is shown before anyone pays.
    const typed = byId("pay-code").closest("[hidden]") ? "" : byId("pay-code").value.trim().toUpperCase();
    if (typed !== (code || (gift ? gift.code : ""))) {
      await applyCode();
      if (typed) return byId("pay-code-error").textContent ? byId("pay-code").focus() : undefined;
    }
    busy = true;
    fail("");
    paint();
    try { await window.SkylarkPay(buildOrder(), { title: TITLES[mode], show: showPay, back: backToForm, still: stillPicked, refuse: refuse, leave: leave, fresh: fresh }); }
    finally { busy = false; paint(); }
  });

  /* What was sent is over, one way or the other: the next press is a new attempt. */
  function fresh() { attempts.clear(); held = null; }

  /* The core says no to something in the form. True when a field could carry the sentence. */
  function refuse(error) {
    const fields = { code: "pay-code", giftCode: "pay-code", "client.name": "who-name", "client.email": "who-email", "from.name": "who-name", "from.email": "who-email", "to.name": "to-name", "to.email": "to-email", message: "to-message", "vehicle.plate": mode === "month" ? "car-plate" : "who-plate", "vehicle.model": "car-make", amountCents: "amount-other", deliverAt: "to-day" };
    const codes = ["code_invalid", "gift_invalid", "gift_empty"];
    const field = byId(codes.includes(error.code) ? "pay-code" : fields[error.field] || "");
    const isHeld = codes.includes(error.code) && held && held.typed === (code || gift.code) && held.until > core.time.now();
    if (codes.includes(error.code) && !isHeld) { code = ""; gift = null; }
    if (!field || !byId(field.id + "-error") || field.closest("[hidden]")) return false;
    setError(field, isHeld ? "That code is still on the payment you left open for " + held.what + ". Go back to " + held.what + " to use it, or wait until " + C.clockText(held.until) + "." : error.code === "gift_empty" ? "Nothing is left on that gift card." : error.message);
    paint();
    field.focus();
    return true;
  }

  window.Checkout = { open: open, close: close, paint: paint, back: backToForm, still: stillPicked, buildOrder: buildOrder };

  // The sentences a declined or canceled payment leaves here can be seen in a demo with ?look=declined and ?look=canceled.
  const look = core.shop.demo ? new URLSearchParams(location.search).get("look") : null;
  if (look === "declined" || look === "canceled") {
    choice.wash = "w3";
    S.paint();
    S.showGlass(true);
    open("wash", null, null);
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      backToForm(look === "declined" ? "That card was turned down, so you haven't paid yet. Try another one. Your No. 3 is still picked." : "Nothing was charged. Your No. 3 is still picked.", look === "declined");
    }); });
  }
})();
