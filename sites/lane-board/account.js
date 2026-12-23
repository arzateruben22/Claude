/* The customer's own page. Sign in by emailed link (#in=), then: codes to use, the month and what can be changed
   about it, what was paid, the two things the crew should know. A pay link the shop sent (#p=) opens here too. */
(function () {
  "use strict";

  const C = window.Common, core = C.core, build = C.build, button = C.button;
  const page = C.byId("acct");
  const p = function (text, look) { return build("p", look ? { class: look, text: text } : { text: text }); };
  const band = function (look, nodes) { return build("div", { class: "band " + look }, nodes); };

  let me = null;
  let said = "";                               // what just happened, on top of the page after it is drawn again
  let openCode = null;                         // the code that is open
  let step = null;                             // the payment step for a new card, while it is open

  function top(title, nodes) {
    return band("acct__top", [core.mode === "demo" ? p(C.demoLine, "preview") : null, build("h1", { tabindex: "-1", text: title })].concat(nodes || []));
  }
  function show(nodes, toTitle) {
    page.replaceChildren.apply(page, nodes.filter(Boolean));
    if (toTitle) { window.scrollTo({ top: 0, behavior: "instant" }); page.querySelector("h1").focus({ preventScroll: true }); }
  }

  // ---------------------------------------------------------------- signing in

  function drawSignIn(words, toTitle) {
    const input = build("input", { id: "in-email", type: "email", inputmode: "email", autocomplete: "email", enterkeyhint: "send", maxlength: "160", required: "" });
    const wrong = build("span", { class: "field__error", id: "in-email-error", role: "alert" });
    const send = build("button", { type: "submit", class: "buy", text: "Email me a link" });
    const known = core.recall("me");
    if (known) input.value = known.email || "";
    const form = build("form", { class: "acct__form", novalidate: "" }, [build("p", { class: "field" }, [build("label", { for: "in-email", text: "Email" }), input, wrong]), send]);
    input.addEventListener("input", function () { wrong.textContent = ""; input.removeAttribute("aria-invalid"); });
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const email = input.value.trim();
      const fail = function (text) { wrong.textContent = text; input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", wrong.id); input.focus(); };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(email ? "That email doesn’t look right." : "Which email did you use when you bought?");
      const answer = await C.working(send, function () { return core.account.link(email); });
      if (!answer) return;
      if (!answer.ok) return fail(answer.error.message);
      drawSent(email, answer.demoLink);
    });
    show([top("Your washes and plan", [words ? p(words, "acct__said") : null, p("Give us the email you bought with and we’ll send you a link. There is no password."), form,
      core.mode === "demo" ? build("p", { class: "pass__do" }, [button("See a sample member’s page", "link", asSample)]) : null])], toTitle);
  }

  /* A demo only: what a member sees here, for a visitor who hasn’t bought anything. */
  async function asSample(el) {
    const answer = await C.working(el, function () { return core.account.sample(); });
    if (answer && answer.ok) load(true); else if (answer) drawSignIn(answer.error.message, true);
  }

  function drawSent(email, demoLink) {
    show([top("Check your email", [
      p("If " + email + " has bought here, a link is on its way. It works once, for 15 minutes."),
      core.mode !== "demo" ? null : demoLink
        ? build("div", {}, [p("On the real site this comes by email. In a demo nothing is sent, so here is the link."), build("a", { class: "buy", href: demoLink, text: "Open it here" })])
        : p("In this demo nobody has bought with that email yet. Buy a number first, then use the same email.", "acct__said"),
      build("p", { class: "pass__do" }, [button("Use another email", "link", function () { drawSignIn("", true); })])
    ])], true);
  }

  // ---------------------------------------------------------------- the page of someone who is signed in

  async function load(toTitle) {
    const answer = await core.account.me();
    if (!answer.ok) {
      if (["sign_in", "expired", "not_allowed"].includes(answer.error.code)) return drawSignIn(me ? "You were signed out because it has been a while." : "", toTitle);
      return show([top("Your washes and plan", [p(answer.error.message, "acct__said"), button("Try again", "buy", function () { load(true); })])], toTitle);
    }
    me = answer;
    draw(toTitle);
  }

  /* An action answered. Either say what it did and draw the page again, or put what is wrong where it was pressed. */
  async function after(answer, error, words) {
    if (!answer) return;
    if (!answer.ok) { error.textContent = answer.error.message; return; }
    said = words || answer.message || "";
    await load(true);
    said = "";
  }

  function draw(toTitle) {
    const plans = me.plans || [], passes = (me.passes || []).slice();
    // A plan is shown with its own code. Two cars on the same plan have two codes, both newest first.
    const pairs = plans.map(function (plan) {
      const at = passes.findIndex(function (one) { return one.kind === "pass" && one.item && one.item.id === plan.planId; });
      return { plan: plan, pass: at < 0 ? null : passes.splice(at, 1)[0] };
    });
    const nothing = !plans.length && !passes.length && !me.receipts.length;
    show([
      top("Your washes and plan", [
        said ? build("p", { class: "acct__said", role: "status", text: said }) : null,
        build("p", { class: "acct__who" }, [me.client.name + ", " + me.client.email + ". ", button("Sign out", "link", async function (el) { await C.working(el, function () { return core.account.out(); }); me = null; drawSignIn("You are signed out.", true); })]),
        nothing ? p("No washes under this email yet.", "pass__say") : null,
        nothing ? build("a", { class: "buy", href: "index.html#board", text: "Pick a number" }) : null
      ]),
      pairs.length ? band("acct__head", [build("h2", { text: "Wash all month" })]) : null,
      pairs.length ? build("ol", { class: "rows" }, pairs.map(function (one) { return planRow(one.plan, one.pass); })) : null,
      passes.length ? band("acct__head", [build("h2", { text: "Ready to use" })]) : null,
      passes.length ? build("ol", { class: "rows" }, passes.map(codeRow)) : null,
      nothing ? null : receipts(),
      crew(),
      cars(),
      cards()
    ], toTitle);
  }

  /* The same row as on the board. Pressing it opens the windshield with the number, and the code under it. */
  function row(good, name, what, right, small, pass, extra, isPlan) {
    const key = pass ? pass.id : null, id = "open-" + (key || Math.random().toString(36).slice(2));
    const cells = [
      build("span", { class: "row__no", text: good ? String(good.n) : "" }),
      build("span", { class: "row__what" }, [build("b", { class: "row__name", text: name }), build("span", { class: "row__in", text: what })]),
      build("span", { class: "row__now" }, [build("b", { class: "row__price", text: right }), build("span", { class: "row__out", text: small })])
    ];
    const li = build("li", { class: "row row--mine" + (isPlan ? " row--plan" : "") });
    if (!pass || !pass.shown) { li.append(build("div", { class: "row__head" }, cells)); if (extra) li.append(extra); return li; }
    const head = build("button", { type: "button", class: "row__head", "aria-expanded": "false", "aria-controls": id }, cells);
    const host = build("div", { class: "glass" });
    const more = build("div", { class: "row__more", id: id }, [build("div", { class: "paintwork" }, [host]), build("div", { class: "row__text" }, [
      p(isPlan === "done" ? "Good again tomorrow, at the Paid ahead lane." : "Show this at the Paid ahead lane.", "row__over"), C.codeBox(pass.code, pass.shown),
      pass.kind === "code" ? build("p", { class: "pass__do" }, [button("Share the code", "link", function (el) { C.share(el, "Good for a No. " + good.n + " at Skylark, " + core.shop.address.line1.replace("Boulevard", "Blvd") + ". Show it in the Paid ahead lane. " + pass.shown); })]) : null
    ])]);
    let glass = null;
    const set = function (isOpen, still) {
      li.classList.toggle("is-open", isOpen);
      head.setAttribute("aria-expanded", String(isOpen));
      const shower = li.querySelector(".shower");
      if (shower) shower.textContent = isOpen ? "Hide my code" : "Show my code";
      if (!isOpen) return;
      if (!glass) glass = window.SkylarkGlass(host);
      glass.write(good.n, { now: still });
    };
    head.addEventListener("click", function () { const isOpen = !li.classList.contains("is-open"); openCode = isOpen ? key : null; set(isOpen, false); });
    li.append(head, more);
    if (extra) li.append(extra);
    if (openCode === key) requestAnimationFrame(function () { set(true, true); });
    return li;
  }

  function codeRow(pass) {
    const good = C.goodFor(pass.item, null), pack = good && !pass.item.variants && bookSize(pass);
    const size = good && good.size ? C.sizeOf(good.size).name : pack ? pack : "";
    const isBook = pass.initialUses > 1 || pass.usesLeft > 1 || !good || !good.size;
    if (pass.status === "frozen") return row(good, pass.item.name, "On hold. Call us and we’ll look at it.", "", "", null);
    return row(good, good ? good.name : pass.item.name, [size, good && good.extras.length ? "with " + C.joined(good.extras) : "", isBook ? "book of five" : ""].filter(Boolean).join(", "), isBook ? pass.usesLeft + " left" : "1 wash", "Show code", pass);
  }

  /* A book's code does not say which size it is for. The receipt of the same moment does. */
  function bookSize(pass) {
    const receipt = me.receipts.find(function (one) { return Math.abs(one.at - pass.createdAt) < 5000 && /^Five No\. \d washes, /.test(one.what); });
    return receipt ? receipt.what.replace(/^Five No\. \d washes, /, "").replace(/^\w/, function (first) { return first.toUpperCase(); }) : "";
  }

  // ---------------------------------------------------------------- the month

  function carWords(car) {
    return car ? [car.plate, [car.color, car.make, car.model].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  }

  function planRow(plan, pass) {
    const good = C.goodFor({ id: plan.planId }, null);
    const car = me.vehicles.find(function (one) { return one.id === plan.vehicleId; });
    const isStopped = !!plan.endsAt, isBehind = plan.status === "past_due", day = C.dayText(plan.endsAt || plan.nextBillAt);
    const box = build("div", { class: "acct__box" });
    const lines = [];
    if (isBehind) lines.push(p("Your card didn’t go through" + (plan.nextBillAt <= core.time.now() ? " on " + day : "") + ". Change it here to keep washing.", "acct__bad"));
    else if (isStopped) lines.push(p("Stopped. It works until " + day + ", and nothing more is charged."));
    if (plan.nextPlan) { const next = C.goodFor({ id: plan.nextPlan.planId }, null); lines.push(p("From " + day + " it’s No. " + next.n + " all month, " + C.sizeWord(next.size) + ", " + C.dollars(plan.nextPlan.priceCents) + ".")); }
    if (plan.left.today === 0 && !isBehind) lines.push(p("Washed today" + (pass && pass.lastUsedAt ? " at " + C.clockText(pass.lastUsedAt) : "") + ". See you tomorrow."));
    if (plan.card) lines.push(p("Paid with " + cardWords(plan.card) + "."));
    const acts = isStopped ? [] : [
      isBehind ? null : button("Change number", "link", function (el) { ask(box, el, changeNumber(plan, good, day)); }),
      isBehind ? null : button("Change car", "link", function (el) { ask(box, el, changeCar(plan, good, day)); }),
      button("Change card", "link", function (el) { changeCard(box, el, plan); }),
      button("Stop my plan", "link", function (el) { ask(box, el, stopPlan(plan, good, day)); })
    ];
    if (pass && pass.shown) acts.unshift(button("Show my code", "link shower", function (el) { el.closest(".row").querySelector(".row__head").click(); }));
    const extra = build("div", { class: "row__text row__text--always" }, [build("div", { class: "acct__facts" }, lines), acts.length ? build("p", { class: "pass__do" }, acts) : null, box]);
    return row(good, "No. " + good.n + " all month", [C.sizeOf(good.size).name, carWords(car)].filter(Boolean).join(". "), isStopped ? "Ends" : C.dollars(isBehind ? plan.priceCents : plan.nextBillCents || plan.priceCents), isStopped ? day : isBehind ? "open" : "on " + day, pass, extra, plan.left.today === 0 ? "done" : "yes");
  }

  /* One question at a time, under the links. The first thing in it gets the keyboard. */
  function ask(box, opener, nodes) {
    if (step) { step.destroy(); step = null; }
    if (box.dataset.for === opener.textContent) { box.dataset.for = ""; box.replaceChildren(); return; }
    box.dataset.for = opener.textContent;
    box.replaceChildren.apply(box, [build("div", { class: "ask" }, nodes)]);
    box.querySelector("h3").focus();
    box.scrollIntoView({ block: "nearest" });
  }
  function shut(el, words) {
    return button(words, "link", function () { const box = el().closest(".acct__box"); const was = box.dataset.for; box.dataset.for = ""; box.replaceChildren(); const back = Array.from(box.parentNode.querySelectorAll("button")).find(function (one) { return one.textContent === was; }); if (back) back.focus(); });
  }
  const question = function (text) { return build("h3", { tabindex: "-1", text: text }); };
  const errorLine = function () { return build("p", { class: "sheet__error", role: "alert" }); };
  const planFor = function (n, size) { return core.shop.plans.find(function (one) { return one.id === "month-" + n + "-" + size; }); };

  function changeNumber(plan, good, day) {
    let n = plan.nextPlan ? C.goodFor({ id: plan.nextPlan.planId }, null).n : good.n;
    const from = n, size = plan.nextPlan ? C.goodFor({ id: plan.nextPlan.planId }, null).size : good.size, error = errorLine();
    const picks = build("div", { class: "picks", role: "radiogroup", "aria-label": "Number" });
    const words = p("");
    const go = button("", "buy", async function (el) {
      const answer = await C.working(el, function () { return core.account.changePlan({ id: plan.id, planId: planFor(n, size).id }); });
      await after(answer, error, n === good.n ? "Your plan stays No. " + n + " all month." : "From " + day + " it’s No. " + n + " all month, " + C.dollars(planFor(n, size).priceCents) + ".");
    });
    const paint = function () {
      const next = planFor(n, size), wash = core.shop.items.find(function (one) { return C.site.numbers[one.id] === n; });
      words.textContent = wash.name + ", " + C.dollars(next.priceCents) + " a month. " + (n === from ? "That’s what you have now." : "Today’s pass stays a No. " + good.n + " until " + day + ".");
      go.textContent = n === from ? "Keep No. " + n : "Change to No. " + n + " from " + day;
      go.disabled = n === from;
    };
    Object.values(C.site.numbers).sort().forEach(function (one) {
      const input = build("input", { type: "radio", name: "to-number", value: one, "aria-label": "No. " + one });
      input.checked = one === n;
      input.addEventListener("change", function () { n = one; paint(); });
      picks.append(build("label", { class: "pick" }, [input, build("span", { "aria-hidden": "true", text: String(one) })]));
    });
    paint();
    return [question("Which number from " + day + "?"), picks, words, error, go, shut(function () { return go; }, "Leave it as it is")];
  }

  function changeCar(plan, good, day) {
    const later = plan.nextPlan ? C.goodFor({ id: plan.nextPlan.planId }, null) : good;     // a number change that is already on its way stays
    const error = errorLine(), others = me.vehicles.filter(function (one) { return one.id !== plan.vehicleId && one.plate; });
    let picked = others.length ? others[0].id : "new";
    const field = function (id, label, attributes) { return build("p", { class: "field field--short" }, [build("label", { for: id, text: label }), build("input", Object.assign({ id: id, autocomplete: "off", maxlength: "40" }, attributes))]); };
    const sizes = build("div", { class: "words words--size", role: "radiogroup", "aria-label": "What do you drive?" }, core.shop.variants[0].choices.map(function (one) {
      const input = build("input", { type: "radio", name: "new-size", value: one.id });
      input.checked = one.id === good.size;
      input.addEventListener("change", paint);
      return build("label", { class: "word" }, [input, build("span", { text: one.name })]);
    }));
    const fields = build("div", {}, [field("new-plate", "Plate", { autocapitalize: "characters", spellcheck: "false", maxlength: "16" }), field("new-model", "Make and model", {}), field("new-color", "Color", {}), sizes]);
    const list = build("div", {}, others.length ? others.concat([null]).map(function (one) {
      const input = build("input", { type: "radio", name: "which-car", value: one ? one.id : "new" });
      input.checked = picked === input.value;
      input.addEventListener("change", function () { picked = input.value; paint(); });
      return build("label", { class: "tick tick--one" }, [input, build("span", { text: one ? carWords(one) : "Another car" })]);
    }) : []);
    const words = p("");
    const sizeNow = function () {
      const car = others.find(function (one) { return one.id === picked; });
      return car ? car.size || good.size : fields.querySelector("[name=new-size]:checked").value;
    };
    function paint() {
      fields.hidden = picked !== "new";
      const next = planFor(later.n, sizeNow());
      words.textContent = "The pass moves to this car today." + (sizeNow() === later.size ? "" : " From " + day + " it’s the " + C.sizeWord(sizeNow()) + " price, " + C.dollars(next.priceCents) + " a month.");
    }
    const go = button("Use this car", "buy", async function (el) {
      const plate = fields.querySelector("#new-plate"), model = fields.querySelector("#new-model"), size = sizeNow();
      if (picked === "new" && !plate.value.trim()) { error.textContent = "We need the plate. The pass is for one car."; plate.focus(); return; }
      const answer = await C.working(el, async function () {
        let id = picked;
        if (id === "new") {
          const car = { plate: plate.value.trim().toUpperCase(), size: size };
          if (model.value.trim()) car.model = model.value.trim();
          if (fields.querySelector("#new-color").value.trim()) car.color = fields.querySelector("#new-color").value.trim();
          const saved = await core.account.saveVehicle(car);
          if (!saved.ok) return saved;
          id = saved.vehicle.id;
        }
        const change = { id: plan.id, vehicleId: id }, next = planFor(later.n, size);
        if (next.id !== (plan.nextPlan ? plan.nextPlan.planId : plan.planId)) change.planId = next.id;
        return core.account.changePlan(change);
      });
      await after(answer, error, "The pass is for that car now." + (size === later.size ? "" : " From " + day + " it’s " + C.dollars(planFor(later.n, size).priceCents) + " a month."));
    });
    fields.addEventListener("input", function () { error.textContent = ""; });
    paint();
    return [question("Which car is it for?"), list, fields, words, error, go, shut(function () { return go; }, "Leave it as it is")];
  }

  function stopPlan(plan, good, day) {
    const error = errorLine();
    const go = button("Stop my plan", "buy", async function (el) {
      after(await C.working(el, function () { return core.account.stopPlan({ id: plan.id }); }), error, "Your plan is stopped. It works until " + day + ".");
    });
    return [question("Stop No. " + good.n + " all month?"), p("It works until " + day + ". After that it ends and nothing more is charged. This month is not refunded."), error, go, shut(function () { return go; }, "Keep my plan")];
  }

  /* The core's own step: a new card for the plan, nothing charged unless a bill is open. */
  async function changeCard(box, opener, plan) {
    if (box.dataset.for === opener.textContent) return ask(box, opener, []);
    const answer = await C.working(opener, function () { return core.account.planCard({ id: plan.id }); });
    if (!answer) return;
    const place = build("div", {}), error = errorLine();
    ask(box, opener, [question("A new card for the plan"), p(plan.status === "past_due" ? "The open bill of " + C.dollars(plan.priceCents) + " goes to this card." : "Nothing is charged now. The next bill, " + C.dollars(plan.nextBillCents || plan.priceCents) + " on " + C.dayText(plan.nextBillAt) + ", goes to this card."), error, place, shut(function () { return place; }, "Keep the card I have")]);
    if (!answer.ok) { error.textContent = answer.error.message; return; }
    step = core.parts.pay(place, answer.payment, { what: "setup", focus: false, level: 4, appearance: C.cardLook.appearance, fonts: C.cardLook.fonts,
      text: { title_setup: "Card", setup: core.mode === "demo" ? "Save this card (preview)" : "Save this card", error_payment_failed: "That card was turned down. The one you had is still in use. Try another one." }, onRestart: function () { load(true); } });
    const result = await step.promise;
    if (!result || !result.ok) return;
    step = null;
    await after({ ok: true }, error, "The plan uses your new card from now on.");
  }

  // ---------------------------------------------------------------- the rest

  /* "Full Service" is a No. 3 everywhere else on the site, so it is one here. */
  function receiptName(one) {
    const wash = core.shop.items.find(function (item) { return one.what === item.name || one.what === "Money back: " + item.name.charAt(0).toLowerCase() + item.name.slice(1); });
    const text = one.type === "refund" ? "Refund: " : "";
    return wash ? text + "No. " + C.site.numbers[wash.id] + " " + wash.name : one.what.replace(/^Money back: (\w)/, function (all, first) { return "Refund: " + first.toUpperCase(); });
  }

  function receipts() {
    if (!me.receipts.length) return null;
    const rows = me.receipts.map(function (one) {
      const isBack = one.type === "refund";
      return build("tr", {}, [
        build("th", { scope: "row" }, [build("b", { text: receiptName(one) }), build("small", { text: C.dayText(one.at) + " at " + C.clockText(one.at) + ". " + (isBack && one.status === "on_its_way" ? "On its way back to " : "") + one.how + (one.tipCents ? ". With a " + C.dollars(one.tipCents) + " tip" : "") + "." })]),
        build("td", { text: (isBack ? "-" : "") + core.moneyExact(one.cents) })
      ]);
    });
    const some = 6, table = build("table", { class: "paid" }, [build("caption", { class: "vh", text: "What you paid" }), build("tbody", {}, rows.slice(0, some))]);
    const all = rows.length > some ? button("Show all " + rows.length, "link", function (el) { table.tBodies[0].append.apply(table.tBodies[0], rows.slice(some)); el.remove(); }) : null;
    return band("acct__part", [build("h2", { text: "What you paid" }), build("div", {}, [table, all])]);
  }

  function crew() {
    const state = build("p", { class: "sheet__soft", role: "status" });
    const ticks = core.shop.preferences.map(function (one) {
      const input = build("input", { type: "checkbox" });
      input.checked = !!(me.client.prefs && me.client.prefs[one.id]);
      input.addEventListener("change", async function () {
        state.textContent = "Saving";
        const answer = await core.account.save({ prefs: { [one.id]: input.checked } });
        if (!answer.ok) input.checked = !input.checked;
        state.textContent = answer.ok ? "Saved." : answer.error.message;
      });
      return build("label", { class: "tick" }, [input, build("span", { text: one.label })]);
    });
    return band("acct__part", [build("h2", { text: "For the crew" }), build("div", {}, ticks.concat(state))]);
  }

  function cars() {
    if (!me.vehicles.length) return null;
    const error = errorLine();
    return band("acct__part", [build("h2", { text: "Your cars" }), build("div", {}, [build("ul", { class: "acct__cars" }, me.vehicles.map(function (car) {
      const inUse = me.plans.some(function (one) { return one.vehicleId === car.id; }), name = carWords(car) || "A car without a plate";
      return build("li", {}, [build("span", {}, [name + " ", build("small", { text: car.size && C.sizeOf(car.size) ? C.sizeOf(car.size).name : "" })]),
        inUse ? build("small", { text: "On your plan" }) : button("Remove", "link", async function (el) { el.setAttribute("aria-label", "Remove " + name); after(await C.working(el, function () { return core.account.removeVehicle(car.id); }), error, "Removed."); })]);
    })), error])]);
  }

  function cardWords(card) {
    const brand = card.brand || "card";
    return brand.charAt(0).toUpperCase() + brand.slice(1) + " ending in " + card.last4;
  }

  function cards() {
    if (!(me.cards || []).length) return null;
    const error = errorLine();
    return band("acct__part", [build("h2", { text: "Saved cards" }), build("div", {}, [build("ul", { class: "acct__cars" }, me.cards.map(function (card) {
      return build("li", {}, [build("span", { text: cardWords(card) + (card.expired ? ", expired" : "") }), button("Remove", "link", async function (el) { after(await C.working(el, function () { return core.account.forgetCard(card.id); }), error, "Removed."); })]);
    })), error])]);
  }

  // ---------------------------------------------------------------- which of the three this visit is

  function payLink(token) {
    const place = build("div", { class: "acct__form" });
    show([band("acct__top", [place])]);
    core.parts.paylink(place, { token: token, level: 1, text: { title: "Pay Skylark" }, inner: { pay: { appearance: C.cardLook.appearance, fonts: C.cardLook.fonts, text: { title: "Card", pay: core.mode === "demo" ? "Pay {amount} (preview, no charge)" : "Pay {amount}" } } } });
  }

  async function start() {
    const opened = /[#&](in|p)=/.exec(location.hash);
    if (opened) history.replaceState({ link: opened[1] }, "");
    const pay = (history.state || {}).link === "p" ? core.token("p") : null;
    const signIn = opened && opened[1] === "in" ? core.token("in") : null;
    const isBad = opened && !pay && !signIn;                              // the link was cut off when it was copied
    if (isBad && !core.account.signedIn()) return drawSignIn(opened[1] === "p" ? "That payment link doesn’t work. A part of it may be missing. Call us on " + core.shop.phoneLabel + "." : "That link doesn’t work. A part of it may be missing. Ask for a new one.");
    if (!pay && !signIn && !core.account.signedIn()) drawSignIn();
    await core.ready();
    const back = await core.pay.resume();                                  // from the bank's own page, with a new card
    if (pay) return payLink(pay);
    if (back) said = back.ok ? "The plan uses your new card from now on." : back.error.message;
    if (signIn) {
      const answer = await core.account.open(signIn);
      history.replaceState(null, "");
      if (!answer.ok && !core.account.signedIn()) return drawSignIn("That link was used already or is too old. Ask for a new one.", true);
    }
    if (core.account.signedIn()) await load(false);
    said = "";
  }

  window.addEventListener("hashchange", function () { if (/[#&](in|p)=/.test(location.hash)) location.reload(); });
  // The day is over, a wash was scanned, or a price changed in the meantime. Not while a question is open.
  document.addEventListener("visibilitychange", function () { if (!document.hidden && me && !page.querySelector(".ask")) load(false); });
  start();
})();
