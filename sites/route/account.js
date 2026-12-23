/* The page behind every link the shop sends.

   A link carries a mark after the #: m a visit, in a sign-in, p something to pay, w a place on the waiting list,
   g a gift card that was bought, c the card itself for the person who got it. #gift is where one is bought, and with
   no mark it is the customer's own page. The browser's history keeps { page, step }, so Back goes back one step.

   PAGES has one function for each. It asks the core, and gives show() the pieces of the page. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP), Kit = window.CoreKit, site = window.SHOP.site, Bits = window.Bits(core);
  const { DAYS, typeset, make, button, digits, isEmail, group, dow, short, long, clock, minutesOf, dateOf, span, arrival, bill, input, tick, stop, mailed, working, lineName, carWords, addressWords, phoneWords, payWords } = Bits;
  const NEXT = "route:next";                       // what the front page should open
  const SIZES = core.shop.variants[0].choices;
  const box = document.getElementById("view"), live = document.getElementById("live");

  let turn = 0;                                    // a late answer to an old page is dropped
  let typed = {};                                  // what was filled in on this page, kept through a mistake or a step back
  let wrong = {};
  let said = null;                                 // one sentence about what just happened, above the page
  let landed = null;                               // a payment that was finished at the bank, for the page that asked for it

  /* ---------- where the page stands ---------- */

  function markIn(hash) { const found = /^#(?:.*&)?(p|m|w|g|c|in)=/.exec(hash || ""); return found ? found[1] : null; }
  function at() { return Object.assign({ page: "home", step: "" }, history.state); }
  function read() {
    const mark = markIn(location.hash) || (location.hash === "#gift" ? "gift" : null);
    if (mark) {
      if (!history.state || history.state.page !== mark || markIn(location.hash)) typed = {};
      history.replaceState({ page: mark, step: at().page === mark && mark === "gift" ? at().step : "" }, "");
    }
    return at();
  }
  function step(name, more) {
    history.pushState(Object.assign({ page: at().page, step: name }, more), "");
    wrong = {};
    said = null;
    draw();
  }
  function back() { history.back(); }
  function goPage(page, words) { history.replaceState({ page: page, step: "" }, "", location.pathname + location.search); typed = {}; wrong = {}; said = words || null; draw(); }

  async function draw() {
    const now = read(), mine = turn += 1, page = PAGES[now.page] || PAGES.home;
    core.pay.unmount();
    const slow = setTimeout(function () { if (mine === turn) show("One moment", [make("p.note", "Looking it up.")]); }, 350);
    let out;
    try { out = await page(now, function () { return mine === turn; }); } catch (error) { out = problem({ code: "server" }, draw); }
    clearTimeout(slow);
    if (mine !== turn || !out) return;
    show(out.title, out.parts, out.place);
    if (out.after) out.after();
  }

  /* The coast stays beside the words. It is shaped like the shore of the day that is booked, and while a visit is coming up
     the van stands in the driveway, level with the arrival time. Without WebGL the plain strip of the style sheet stays. */
  const page_ = document.querySelector(".alone__in");
  let coast = null, scene = null, place = { day: 1, van: false };
  function shore() {
    if (!coast) return;
    const kept = place.van && box.querySelector(".time.is-kept"), spot = kept && kept.getBoundingClientRect();
    coast.show(place.day, spot ? spot.top + spot.height / 2 - scene.getBoundingClientRect().top : undefined);
  }
  if (window.Model && !(navigator.connection && navigator.connection.saveData)) {
    const on = function (yes) { document.body.classList.toggle("is-live", yes); };
    scene = make("canvas.scene", "", { "aria-hidden": "true" });
    document.body.prepend(scene);
    coast = window.Model.strip({ canvas: scene, words: function () { return parseFloat(getComputedStyle(page_).paddingLeft); }, live: function () { on(true); shore(); }, lost: function () { on(false); coast = null; scene.remove(); } });
    if (coast) new ResizeObserver(shore).observe(page_); else scene.remove();
  }

  function show(title, parts, where) {
    const heading = make("h1", title, { tabIndex: -1 });
    const first = !box.dataset.drawn;
    Kit.swap(function () {
      box.dataset.drawn = "1";
      box.replaceChildren.apply(box, [heading, said ? make("p.said", said, { role: "status" }) : null].concat(parts).filter(Boolean));
      document.title = typeset(title) + ", Marea Mobile Detail (demo)";
      place = where || { day: place.day, van: false };
      shore();
      if (!first) { window.scrollTo(0, 0); heading.focus({ preventScroll: true }); }
      live.textContent = first ? "" : typeset(title);
    });
  }
  /* The same page again after a mistake: the sentence appears beside the field, and the field takes the focus. */
  async function again() {
    await draw();
    const spot = box.querySelector("[aria-invalid]");
    if (spot) { spot.focus({ preventScroll: true }); spot.scrollIntoView({ block: "center" }); }
  }

  /* An answer that is not what was hoped for, with the way on. */
  function problem(error, retry) {
    const code = error.code, off = code === "server" && navigator.onLine === false;
    const title = off ? "You’re offline" : code === "expired" ? "That link has ended" : ["not_found", "gift_invalid"].includes(code) ? "We can’t find that" : code === "rate_limited" ? "One moment" : "That didn’t get through";
    const words = off ? "Your bookings need a connection. Nothing has changed." : code === "server" ? "Nothing has changed. Try again, or text us." : error.message;
    const parts = [make("p.lead", words)];
    if (["server", "rate_limited"].includes(code) || off) parts.push(button("go-on", "Try again", "retry", retry));
    else parts.push(make("p.note", "Your email opens all your bookings."), button("go-on", "Email me a link", "to-link", function () { goPage("home"); }));
    return { title: title, parts: parts.concat(textUs()) };
  }
  function textUs() { return make("p.note", "Or text ", {}, make("a.in", core.shop.phoneLabel.replace(" ", "\u00a0"), { href: "sms:" + core.shop.phone }), "."); }

  function field(id, label, props, hint) {
    const node = input(id, label, typed[id], props, wrong[id], hint);
    node.querySelector("input, textarea").addEventListener("input", function (event) { typed[id] = event.target.value; });
    return node;
  }
  function part(title, parts) { return make.apply(null, ["section.piece", "", {}, make("h2", title)].concat(parts)); }
  function ways() { return make.apply(null, ["div.ways", "", {}].concat(Array.from(arguments))); }
  function when(ms) { const date = dateOf(ms); return DAYS[dow(date)] + ", " + short(date); }
  function pickCard(card) { return card.brand.charAt(0).toUpperCase() + card.brand.slice(1) + " ending " + card.last4; }
  function hand(what) { try { sessionStorage.setItem(NEXT, JSON.stringify(what)); } catch (error) { /* the front page opens as it is */ } location.href = "index.html"; }

  /* ---------- the payment step ---------- */

  /* { title of the button, payment, what the page needs to remember, done(result) }. Gives the box to put on the page. */
  function pay(label, start, keep, done) {
    const place = make("div.pay-here"), says = make("p.is-wrong", "", { role: "alert" });
    const go = button("go-on", label, "pay", async function () {
      says.textContent = "";
      const result = await working(go, function () { return core.pay.confirm(); });
      if (!result) return;
      if (result.ok) { core.pay.unmount(); done(result); return; }
      says.textContent = typeset(payWords(result.error));
      if (result.error.final || ["expired", "conflict", "not_found"].includes(result.error.code)) { go.remove(); core.pay.unmount(); says.after(button("plain", "Start again", "restart", draw)); }
    }, { "aria-disabled": "true" });
    const whole = make("div.paying", "", {}, place, says, go);
    whole.begin = async function () {
      const up = await Bits.mount(place, start, keep);
      if (up.ok) go.removeAttribute("aria-disabled"); else says.textContent = typeset(payWords(up.error));
    };
    return whole;
  }

  /* ---------- a visit ---------- */

  function visitTitle(b) {
    const day = DAYS[dow(dateOf(b.start))];
    return { cancelled: "This visit is canceled", expired: "This booking wasn’t finished", no_show: "We missed you", done: "All done", pending: "Not finished yet" }[b.status] || (b.start > core.time.now() ? "We’ll see you " + day : "Your visit on " + day);
  }
  /* What a card of that size buys, from the price list. */
  function worth() {
    const two = core.shop.services.slice(0, 2);
    return core.money(two[0].priceCents) + " is a " + two[0].name + " and " + core.money(two[1].priceCents) + " an " + two[1].name + ", for a car.";
  }
  /* b.paid is what the shop still has. The bill shows both ways, so that it adds up. */
  function visitBill(b) {
    const q = b.quote, line = b.lines[0], back = (b.receipts || []).reduce(function (all, one) { return all + (one.refundedCents || 0); }, 0);
    return bill([[[lineName(line)].concat(line.options.map(function (one) { return one.name; })).join(", "), core.money(q.totalCents)],
      q.creditCents ? ["On your plan", "\u2212" + core.money(q.creditCents)] : null, q.giftCents ? ["Gift card", "\u2212" + core.money(q.giftCents)] : null,
      ["Paid", core.money(b.paid + back), "is-sum"], back ? ["Refunded", "\u2212" + core.money(back)] : null, b.due > 0 && ["confirmed", "arrived", "started", "done"].includes(b.status) ? ["When it’s done", core.money(b.due)] : null]);
  }
  /* What cancelling does, said before it is done. */
  function cancelWords(o) {
    if (o.free && o.refundCents > 0) return "Your " + core.money(o.refundCents) + " goes back to your card. Banks usually take 5 to 10 days to show it.";
    if (!o.free && !o.chargeCents && o.fromDepositCents > 0) return "It’s inside 24 hours, so the " + core.money(o.fromDepositCents) + " deposit stays with us.";
    if (o.returnCredit) return "The wash goes back on your plan, to use on another day this month.";
    return o.sentence;
  }

  /* token opens one visit. From the customer's own page the same steps run with the token that page has. */
  async function visit(now, fresh, token, home) {
    if (!token) return problem({ code: "not_found", message: "This page opens from the link in your email." });
    const found = await core.manage.get(token);
    if (!fresh()) return null;
    if (!found.ok) return problem(found.error, draw);
    const b = found.booking, may = found.can, coming = b.start > core.time.now() && b.status === "confirmed";
    if (now.step === "cancel" && may.cancel) return cancelStep(b, found.cancelOutcome, token);
    if (now.step === "move" && may.move) return moveStep(b, token, fresh);
    if (now.step === "card" && may.card) return cardStep(token);
    const parts = [], q = b.quote;
    if (coming || b.status === "pending") parts.push(make("p.lead", short(dateOf(b.start)) + ". We arrive between " + arrival(b).replace(" to ", " and ") + "."), stop(b, q.minutes));
    else parts.push(make("p.lead", when(b.start) + ", " + arrival(b) + "."));
    parts.push(visitBill(b), make("div.terms", "", {}, make("p", [addressWords(b.address), carWords(b.vehicle)].filter(Boolean).join(". ") + "."), coming ? make("p", "We email you when we’re 20 minutes out. If it rains, we move you free.") : null));
    const acts = [];
    if (coming && may.move) acts.push(button("go-on", "Move it", "move", function () { step("move"); }));
    if (may.cancel) acts.push(button("plain", "Cancel it", "cancel", function () { step("cancel"); }));
    if (coming) acts.push(make("a.plain", "Add to calendar", { href: core.ics(b), download: "marea.ics" }));
    if (acts.length) parts.push(ways.apply(null, acts));
    if (coming && !may.move) parts.push(make("p.note", "It’s too late to move this one here, or it was moved twice already. Text us and we’ll look."));
    if (may.card) parts.push(button("link", "Use another card for the rest", "card", function () { step("card"); }));
    if (coming && q.policy.sentences.cancel) parts.push(make("p.note", q.policy.sentences.cancel));
    if (!coming) parts.push(ways(make("a.go-on", "Pick another day", { href: "index.html" })));
    parts.push(textUs());
    if (!home) parts.push(button("link", "All your visits, receipts and cards", "home", function () { goPage("home"); }));
    return { title: visitTitle(b), parts: [Bits.preview()].concat(parts), place: { day: dow(dateOf(b.start)), van: coming } };
  }

  function cancelStep(b, outcome, token) {
    const says = make("p.is-wrong", "", { role: "alert" });
    const go = button("plain", "Cancel it", "cancel-now", async function () {
      const done = await working(go, function () { return core.manage.cancel(token); });
      if (!done) return;
      if (!done.ok) { says.textContent = typeset(done.error.message); return; }
      said = "Canceled. " + cancelWords(done.outcome);
      history.replaceState({ page: at().page, step: "", token: at().token }, "");
      draw();
    });
    return { title: "Cancel " + DAYS[dow(dateOf(b.start))] + "?", parts: [
      make("p.lead", cancelWords(outcome)), make("p.note", when(b.start) + ", " + arrival(b) + ". " + lineName(b.lines[0]) + "."),
      ways(button("go-on", "Keep it", "keep", back), go), says] };
  }

  /* The days the van is in the same area again, then the arrivals of one of them. */
  async function moveStep(b, token, fresh) {
    const lines = b.lines.map(function (line) {
      return { id: line.id, qty: 1, variants: line.variants.reduce(function (all, one) { all[one.id] = one.choice; return all; }, {}), options: line.options.map(function (one) { return one.id; }) };
    });
    const ask = { lines: lines, postal: b.address.postal, moving: token };
    const days = await core.days(Object.assign({ from: core.time.today(), count: 42 }, ask));
    if (!fresh()) return null;
    if (!days.ok) return problem(days.error, draw);
    const open = days.days.filter(function (one) { return one.open; });
    const place = make("div.times"), sure = make("div.sure"), from = Math.max(0, typed.movePage || 0);
    if (!open.length) return { title: "Move it", parts: [make("p.lead", "No other day is open for this one in the next six weeks."), ways(button("go-on", "Keep it", "keep", back)), textUs()] };
    const shown = open.slice(from, from + 6);
    const picks = shown.map(function (one) {
      const pick = button("", "", "to-" + one.date, function () { choose(one.date); }, { "aria-checked": String(typed.moveDate === one.date) });
      pick.append(make("b", DAYS[dow(one.date)].slice(0, 3) + " " + short(one.date)), make("span", one.date === dateOf(b.start) ? "Same day" : "Open"));
      return pick;
    });
    async function choose(date) {
      typed.moveDate = date;
      picks.forEach(function (one) { one.setAttribute("aria-checked", String(one.dataset.key === "to-" + date)); });
      sure.replaceChildren();
      place.replaceChildren(make("p.waiting", "Looking"));
      const answer = await core.slots(Object.assign({ date: date }, ask));
      if (!fresh() || typed.moveDate !== date) return;
      const free = answer.ok ? answer.slots.filter(function (one) { return one.left !== 0 && one.start !== b.start; }) : [];
      if (!free.length) { place.replaceChildren(make("p.note", answer.ok ? "Nothing else is open on " + short(date) + "." : answer.error.message)); return; }
      const list = make("ul", "", { role: "radiogroup", "aria-label": "Arrivals on " + short(date) });
      free.forEach(function (slot) {
        const pick = button("time", "", "slot-" + slot.start, function () {
          list.querySelectorAll(".time").forEach(function (one) { one.setAttribute("aria-checked", String(one === pick)); });
          confirm(slot, date);
        }, { role: "radio", "aria-checked": "false" });
        pick.append(make("b", arrival(slot)), make("span", "done by " + Bits.doneBy(slot, b.quote.minutes)));
        list.append(make("li", "", {}, pick));
      });
      place.replaceChildren(list);
    }
    function confirm(slot, date) {
      const says = make("p.is-wrong", "", { role: "alert" });
      const go = button("go-on", "Move it to " + short(date) + ", " + arrival(slot), "move-now", async function () {
        const done = await working(go, function () { return core.manage.move(token, { start: slot.start, resourceId: slot.resourceId }); });
        if (!done) return;
        if (!done.ok) {
          says.textContent = typeset(done.error.code === "slot_taken" ? "That time just went. You still have the one you had. Pick another." : done.error.message);
          if (done.error.code === "slot_taken") choose(date);
          return;
        }
        said = "Moved. We emailed you the new time.";
        typed = {};
        history.replaceState({ page: at().page, step: "", token: at().token }, "");
        draw();
      });
      sure.replaceChildren(make("p.note", "Moving is free. Your deposit moves with it."), go, says);
      sure.scrollIntoView({ block: "nearest", behavior: Kit.still() ? "instant" : "smooth" });
    }
    const more = make("div.turn", "", {}, from ? button("link", "Earlier dates", "earlier", function () { typed.movePage = from - 6; draw(); }) : make("span"), open.length > from + 6 ? button("link", "Later dates", "later", function () { typed.movePage = from + 6; draw(); }) : null);
    return { title: "Move it", parts: [make("p.lead", "Now it’s " + when(b.start) + ", " + arrival(b) + "."), group("div.six", "New day", picks), more, place, sure, button("link", "Keep it as it is", "keep", back)],
      after: function () { if (typed.moveDate && shown.some(function (one) { return one.date === typed.moveDate; })) choose(typed.moveDate); } };
  }

  async function cardStep(token) {
    const made = await core.manage.card(token);
    if (!made.ok) return problem(made.error, draw);
    const step = pay("Save this card", made.payment, { page: at() }, function () { history.replaceState({ page: at().page, step: "", token: at().token }, ""); said = "The rest of this visit goes on the new card."; draw(); });
    return { title: "Another card", parts: [make("p.note", "Nothing is charged now. The rest is charged when the car is done."), step], after: step.begin };
  }

  /* ---------- the customer's own page ---------- */

  function linkForm(lead) {
    const says = make("div.says", "", { role: "status" });
    const form = make("form.fields", "", { noValidate: true }, field("email", "Email", { type: "email", inputmode: "email", autocomplete: "email", enterkeyhint: "send" }));
    const go = make("button.go-on", "Email me a link", { type: "submit", "data-key": "link" });
    form.append(go);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const email = (typed.email || "").trim();
      wrong = isEmail(email) ? {} : { email: email ? "That email doesn’t look right." : "Type the email you booked with." };
      if (wrong.email) { again(); return; }
      const sent = await working(go, function () { return core.account.link(email); });
      if (!sent) return;
      says.replaceChildren(make("p" + (sent.ok ? "" : ".is-wrong"), sent.ok ? "Look for our email. If you’ve booked with us under that address, the link is in it." : sent.error.message));
      if (sent.ok && core.mode === "demo") {
        const link = sent.demoLink;
        says.append(link ? mailed("In the real one this comes by email.", [["Open it here", "account.html" + link.slice(link.indexOf("#"))]]) : make("p", "In this demo, only bookings made on this device are found."));
      }
    });
    return { title: "Your bookings", parts: [make("p.lead", lead || "Enter your email and look for our link."), form, says, make("p.note", "No password. The link opens your visits, receipts, plan and cards."),
      ways(make("a.plain", "Book a visit", { href: "index.html" }), button("plain", "Buy a gift card", "to-gift", function () { history.pushState({ page: "gift", step: "" }, ""); draw(); }),
        core.mode === "demo" ? button("plain", "See a sample client’s bookings", "sample", asSample) : null)] };
  }

  /* A demo only: what a regular sees here, for a visitor who hasn’t booked anything. */
  async function asSample(event) {
    const answer = await working(event.currentTarget, function () { return core.account.sample(); });
    if (answer && answer.ok) goPage("home", ""); else if (answer) goPage("home", answer.error.message);
  }

  async function home(now, fresh) {
    if (!core.account.signedIn()) return linkForm(now.step === "ended" ? "You’ve been signed out. We can send another link." : null);
    const me = await core.account.me();
    if (!fresh()) return null;
    if (!me.ok) return ["sign_in", "expired"].includes(me.error.code) ? linkForm("That sign-in has ended. We can send another link.") : problem(me.error, draw);
    if (now.step === "details") return detailsStep(me);
    if (now.step === "car") return carStep();
    if (now.step.indexOf("plan") === 0) return planStep(now.step, me);
    if (now.step === "wash") return washStep(me, now, fresh);
    if (["move", "cancel", "card"].includes(now.step)) return visit(now, fresh, now.token, true);

    const parts = [], ready = me.plans.filter(function (one) { return one.left.period > 0; });
    ready.forEach(function (one) { parts.push(readyWash(me, one)); });
    me.upcoming.forEach(function (b, n) { parts.push(comingVisit(b, n)); });
    if (!me.upcoming.length && !ready.length) parts.push(make("div.piece", "", {}, make("p.lead", me.past.length ? "Nothing coming up." : "Nothing booked under this email."), ways(make("a.go-on", "Pick a day", { href: "index.html" }))));
    me.plans.forEach(function (one) { parts.push(planPart(one, me)); });
    if (me.past.length) parts.push(part("Before", me.past.map(function (b) { return pastVisit(b, me); })));
    if (me.photos.length) parts.push(part("Photos", [photos(me.photos)]));
    if (me.receipts.length) parts.push(receipts(me.receipts));
    parts.push(cars(me), cards(me), details(me));
    parts.push(ways(button("plain", "Sign out", "out", async function () { await core.account.out(); goPage("home", "You’re signed out on this device."); })));
    return { title: "Your bookings", parts: [make("p.who", me.client.name ? me.client.name + ", " + me.client.email : me.client.email)].concat(parts) };
  }

  function comingVisit(b, n) {
    const open = function (name) { return function () { step(name, { token: b.token }); }; };
    const inTime = b.quote.policy.moveBy === undefined || b.quote.policy.moveBy === null || core.time.now() <= b.quote.policy.moveBy;
    return part((n ? "Then " : "Next: ") + when(b.start), [stop(b, b.quote.minutes), visitBill(b), make("p.note", [addressWords(b.address), carWords(b.vehicle)].filter(Boolean).join(". ") + "."),
      ways(inTime ? button("go-on", "Move it", "move-" + b.ref, open("move")) : null, button("plain", "Cancel it", "cancel-" + b.ref, open("cancel")), make("a.plain", "Add to calendar", { href: core.ics(b), download: "marea.ics" }))]);
  }
  function pastVisit(b, me) {
    const line = b.lines[0], money = paidWords(b);
    const row = make("div.past", "", {}, make("h3", when(b.start)), make("p", [lineName(line)].concat(line.options.map(function (one) { return one.name; })).join(", ") + ". " + ({ cancelled: "Canceled.", no_show: "The car wasn’t there." }[b.status] || core.money(b.quote.totalCents) + ".")));
    if (money) row.append(make("p", money));
    (b.visit || []).forEach(function (one) { row.append(make("p", "", {}, make("b", one.label + ": "), String(one.value))); });
    if (b.photos && b.photos.length) row.append(photos(b.photos));
    row.append(button("link", "Book again", "again-" + b.ref, function (event) { bookAgain(b, me, event.currentTarget); }));
    return row;
  }
  /* "On your plan. Tip $16.25." or "Paid $78, $13 of it a tip." What was paid has the tip in it. */
  function paidWords(b) {
    const sum = function (key) { return (b.receipts || []).reduce(function (all, one) { return all + (one[key] || 0); }, 0); };
    const paid = sum("amountCents"), tip = sum("tipCents"), back = sum("refundedCents"), onPlan = (b.quote || {}).creditCents > 0 && b.status !== "cancelled";
    const out = [];
    if (onPlan) out.push("On your plan.");
    if (onPlan && tip === paid && tip) out.push("Tip " + core.money(tip) + ".");
    else if (paid) out.push("Paid " + core.money(paid) + (tip ? ", " + core.money(tip) + " of it a tip." : "."));
    if (back) out.push("Refunded " + core.money(back) + ".");
    return out.join(" ");
  }
  async function bookAgain(b, me, node) {
    const last = await working(node, function () { return core.account.again(b.id); });
    if (!last) return;
    const line = last.ok && last.lines[0];
    if (!line) { said = last.ok ? last.message : last.error.message; draw(); return; }
    const isPlan = /^reg-wash/.test(line.id);
    hand({ job: { service: line.id, size: isPlan ? line.id.split("-").pop() : (line.variants || {}).size, options: line.options || [], credit: isPlan, day: dow(dateOf(b.start)), minutes: minutesOf(b.start), zip: (last.address || b.address || {}).postal || "" } });
  }
  function photos(list) {
    return make.apply(null, ["div.photos", "", {}].concat(list.map(function (one) { return make("img", "", { src: one.url, alt: one.caption || "The car after the visit", loading: "lazy" }); })));
  }
  function receipts(list) {
    const body = list.slice(0, 12).map(function (one) {
      return [one.what + ". " + short(dateOf(one.at)) + (one.card ? ", " + pickCard(one.card) : "") + ".", (one.type === "refund" ? "\u2212" : "") + core.moneyExact(one.cents)];
    });
    return part("Receipts", [bill(body), list.some(function (one) { return one.status === "on_its_way"; }) ? make("p.note", "Money back takes the bank 5 to 10 days to show.") : null]);
  }

  /* ---------- the monthly plan ---------- */

  function monthOf(ms) { return long(dateOf(ms)).split(" ")[0]; }
  /* The wash of the month that is paid for. The same weekday and time as last time is one press away. */
  function readyWash(me, plan) {
    const last = me.past.concat(me.upcoming).filter(function (b) { return b.lines[0].id === plan.serviceId && b.status !== "cancelled"; }).sort(function (a, b) { return b.start - a.start; })[0];
    const zip = (lastAddress(me) || {}).postal || "";
    const other = function () { hand({ job: { service: plan.serviceId, size: plan.serviceId.split("-").pop(), options: [], credit: true, zip: zip, day: last ? dow(dateOf(last.start)) : dayOf(zip) || undefined } }); };
    const place = make("div.ways", "", {}, button("go-on", last ? "Pick a day" : "Pick your first wash", "wash", other));
    const whole = part(monthOf(core.time.now()) + "'s wash is ready to book.", [plan.left.period > 1 ? make("p.note", plan.left.period + " washes are left this month.") : null, place, make("p.note", plan.nextBillAt ? "Use it by " + short(dateOf(plan.nextBillAt)) + ". Washes don’t carry over." : "Washes don’t carry over.")]);
    if (last) likeLastTime(last, plan).then(function (slot) {
      if (!slot) return;
      const date = dateOf(slot.start);
      place.replaceChildren(button("go-on", DAYS[dow(date)] + " " + short(date) + " at " + clock(minutesOf(slot.start)) + ", like last time", "wash-same", function () { step("wash", { slot: { start: slot.start, resourceId: slot.resourceId }, from: last.id, plan: plan.id }); }), button("plain", "Another day", "wash-other", other));
    });
    return whole;
  }
  function dayOf(zip) {
    const zone = core.shop.zones.find(function (one) { return one.zips.includes(zip); }), day = zone && site.week.find(function (one) { return one.zone === zone.id; });
    return zone ? (day ? day.day : 6) : 0;
  }
  async function likeLastTime(last, plan) {
    const ask = { lines: [{ id: plan.serviceId, qty: 1 }], postal: last.address && last.address.postal }, wanted = dow(dateOf(last.start)), minutes = minutesOf(last.start);
    const days = await core.days(Object.assign({ from: core.time.today(), count: 40 }, ask));
    if (!days.ok) return null;
    const end = plan.nextBillAt || plan.endsAt || Infinity;
    const fits = days.days.filter(function (one) { return one.open && dow(one.date) === wanted && core.time.toMs(one.date, 0) < end; }).slice(0, 4);
    for (const day of fits) {
      const slots = await core.slots(Object.assign({ date: day.date }, ask));
      const same = slots.ok && slots.slots.find(function (one) { return minutesOf(one.start) === minutes && one.left !== 0; });
      if (same) return same;
    }
    return null;
  }
  async function washStep(me, now, fresh) {
    const last = me.past.concat(me.upcoming).find(function (b) { return b.id === now.from; }), plan = me.plans.find(function (one) { return one.id === now.plan; });
    if (!last || !plan) { history.replaceState({ page: "home", step: "" }, ""); return home(at(), fresh); }
    const says = make("p.is-wrong", "", { role: "alert" });
    typed.idem = typed.idem || core.idem();
    const go = button("go-on", "Book the wash", "wash-now", async function () {
      const a = last.address, car = me.vehicles.find(function (one) { return one.id === plan.vehicleId; });
      const args = { lines: [{ id: plan.serviceId, qty: 1 }], slot: now.slot, postal: a.postal, address: a, answers: last.answers || undefined, useCredit: true, agreed: true, idem: typed.idem };
      if (car) args.vehicle = { id: car.id }; else if (last.vehicle) args.vehicle = last.vehicle;
      const done = await working(go, function () { return core.book.start(args); });
      if (!done) return;
      if (!done.ok) {
        says.textContent = typeset(done.error.code === "slot_taken" ? "That time just went. Nothing was booked." : done.error.code === "no_credit" ? "This month’s wash is used." + (plan.nextBillAt ? " The next one lands on " + short(dateOf(plan.nextBillAt)) + "." : "") : done.error.message);
        if (done.error.code !== "server") typed.idem = null;
        return;
      }
      typed = {};
      history.replaceState({ page: "home", step: "" }, "");
      said = "Booked, on your plan. We emailed you the time.";
      draw();
    });
    return { title: when(now.slot.start), parts: [make("p.lead", "We arrive between " + arrival(now.slot).replace(" to ", " and ") + "."), stop(now.slot, 0), make("p.note", addressWords(last.address) + ". " + carWords(last.vehicle) + "."),
      bill([[plan.name, "On your plan"], ["Now", core.money(0), "is-now is-sum"]]), make("p.note", "Move or cancel it free until 24 hours before."), ways(go, button("plain", "Back", "keep", back)), says] };
  }

  function planPart(plan, me) {
    const out = [make("p.lead", plan.name + ", " + core.money(plan.priceCents) + " a month.")];
    if (plan.status === "stopping") out.push(make("p.note", "It ends on " + short(dateOf(plan.endsAt)) + ". Until then your washes are yours."));
    else if (plan.nextBillAt) out.push(make("p.note", "Next bill " + short(dateOf(plan.nextBillAt)) + ", " + core.money(plan.nextBillCents) + (plan.nextPlan ? ", for " + plan.nextPlan.name.toLowerCase().replace("suv", "SUV").replace("xl", "XL") : "") + (plan.card ? ", on " + pickCard(plan.card) : "") + "."));
    if (plan.left.period === 0) out.push(make("p.note", "This month’s wash is used or booked." + (plan.nextBillAt ? " The next one lands on " + short(dateOf(plan.nextBillAt)) + "." : "")));
    if (plan.status === "past_due") out.push(make("p.is-wrong", "The last bill didn’t go through. Change the card and we’ll try again."));
    if (plan.status !== "stopping") out.push(ways(button("plain", "Change plan", "plan-change", function () { step("plan-change", { plan: plan.id }); }), button("plain", "Change card", "plan-card", function () { step("plan-card", { plan: plan.id }); }), button("plain", "Stop the plan", "plan-stop", function () { step("plan-stop", { plan: plan.id }); })));
    return part("Regulars", out);
  }
  async function planStep(name, me) {
    const plan = me.plans.find(function (one) { return one.id === at().plan; }) || me.plans[0], says = make("p.is-wrong", "", { role: "alert" });
    if (!plan) { goPage("home"); return null; }
    const run = function (label, look, task, words) {
      const node = button(look, label, "do-" + label, async function () {
        const done = await working(node, task);
        if (!done) return;
        if (!done.ok) { says.textContent = typeset(done.error.message); return; }
        history.replaceState({ page: "home", step: "" }, "");
        said = done.message || words;
        draw();
      });
      return node;
    };
    if (name === "plan-card") {
      const made = await core.account.planCard({ id: plan.id });
      if (!made.ok) return problem(made.error, draw);
      const box = pay("Save this card", made.payment, { page: { page: "home", step: "" } }, function () { goPage("home", "Your plan is billed to the new card from now on."); });
      return { title: "Change card", parts: [make("p.note", "Nothing is charged now. The next bill goes on this card."), box], after: box.begin };
    }
    if (name === "plan-stop") return { title: "Stop the plan?", parts: [make("p.lead", "No more bills." + (plan.nextBillAt ? " What you’ve paid for is yours until " + short(dateOf(plan.nextBillAt)) + "." : "")), ways(button("go-on", "Keep it", "keep", back), run("Stop the plan", "plain", function () { return core.account.stopPlan({ id: plan.id }); }, "Your plan is stopped.")), says] };
    const others = core.shop.plans.map(function (one) {
      const mine = one.id === (plan.nextPlan ? plan.nextPlan.planId : plan.planId);
      return make("li", "", {}, make("span", one.name), make("b", core.money(one.priceCents)), mine ? make("span", "Yours") : run("Change", "plain", function () { return core.account.changePlan({ planId: one.id, id: plan.id }); }, "Changed. It starts with your next bill."));
    });
    others.forEach(function (row) { const act = row.querySelector("button"); if (act) act.setAttribute("aria-label", "Change to " + row.firstChild.textContent); });
    return { title: "Change plan", parts: [make("p.lead", plan.nextBillAt ? "The new one starts with your next bill, " + short(dateOf(plan.nextBillAt)) + "." : "The new one starts with your next bill."), make.apply(null, ["ul.plan-list", "", {}].concat(others)), says, button("link", "Keep it as it is", "keep", back)] };
  }

  /* ---------- cars, cards, address ---------- */

  /* A row with one thing to do at its end. Removing asks once more, in the same place. */
  function row(words, small, label, sure, act) {
    const line = make("li", "", {}, make("span", words, {}, small ? make("small", small) : null));
    const ask = button("link", label, "row-" + words, function () {
      ask.replaceWith(make("span.sure", sure, {}, yes, button("link", "Keep", "keep-" + words, draw)));
      yes.focus();
    }, { "aria-label": label + " " + words });
    const yes = button("link", label, "yes-" + words, async function () { const done = await working(yes, act); if (done && !done.ok) said = done.error.message; draw(); });
    line.append(ask);
    return line;
  }
  function cars(me) {
    return part("Your cars", [me.vehicles.length ? make.apply(null, ["ul.rows", "", {}].concat(me.vehicles.map(function (one) {
      const size = SIZES.find(function (s) { return s.id === one.size; });
      return row(carWords(one) || "A car", [one.color, size && size.name].filter(Boolean).join(", "), "Remove", "Remove it?", function () { return core.account.removeVehicle(one.id); });
    }))) : make("p.note", "The car you book with is kept here."), button("link", "Add a car", "add-car", function () { step("car"); })]);
  }
  function cards(me) {
    return part("Your cards", [me.cards.length ? make.apply(null, ["ul.rows", "", {}].concat(me.cards.map(function (one) {
      return row(pickCard(one), one.expired ? "Expired" : "Good until " + one.expMonth + "/" + String(one.expYear).slice(-2), "Remove", "Remove it?", function () { return core.account.forgetCard(one.id); });
    }))) : make("p.note", "A card you pay with while you’re signed in is kept here, at the payment company. We never see the number.")]);
  }
  /* The address they saved, or the one of their last visit. */
  function lastAddress(me) { const last = me.upcoming.concat(me.past)[0]; return me.client.address || (last && last.address) || null; }
  function details(me) {
    const c = Object.assign({}, me.client, { address: lastAddress(me) });
    return part("Your details", [make("p.note", [c.name, c.phone && phoneWords(c.phone), addressWords(c.address)].filter(Boolean).join(". ") + "."), button("link", "Change", "details", function () { step("details"); })]);
  }
  function save(form, go, says, task, words) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const done = await working(go, task);
      if (!done) return;
      if (!done.ok) { says.textContent = typeset(done.error.message); return; }
      typed = {};
      history.replaceState({ page: "home", step: "" }, "");
      said = words;
      draw();
    });
  }
  function detailsStep(me) {
    const c = me.client, a = lastAddress(me) || {}, says = make("p.is-wrong", "", { role: "alert" });
    if (!typed.details) typed = { details: true, name: c.name, phone: c.phone, line1: a.line1, line2: a.line2, city: a.city, zip: a.postal, note: a.note };
    const go = make("button.go-on", "Save", { type: "submit", "data-key": "save" });
    const form = make("form.fields", "", { noValidate: true }, field("name", "Name", { autocomplete: "name" }), field("phone", "Phone", { type: "tel", autocomplete: "tel" }), field("line1", "Street address", { autocomplete: "address-line1" }), field("line2", "Unit", { optional: true, autocomplete: "address-line2" }),
      make("div.pair", "", {}, field("city", "City", { autocomplete: "address-level2" }), field("zip", "ZIP", { inputmode: "numeric", autocomplete: "postal-code", maxLength: 5 })), field("note", "Gate code, or anything we should know", { optional: true, tall: true, maxLength: 300 }), says, ways(go, button("plain", "Back", "keep", back)));
    save(form, go, says, function () {
      const t = typed, out = { name: (t.name || "").trim() || undefined, phone: (t.phone || "").trim() || undefined };
      if ((t.line1 || "").trim()) out.address = { line1: t.line1.trim(), line2: (t.line2 || "").trim() || undefined, city: (t.city || "").trim() || undefined, region: "CA", postal: digits(t.zip || "") || undefined, note: (t.note || "").trim() || undefined };
      return core.account.save(out);
    }, "Saved. The next booking starts with these.");
    return { title: "Your details", parts: [make("p.note", "Visits you’ve already booked keep the address they have. Text us to change one."), form] };
  }
  function carStep() {
    const says = make("p.is-wrong", "", { role: "alert" }), go = make("button.go-on", "Save", { type: "submit", "data-key": "save" });
    const sizes = group("div.parks", "Size", SIZES.map(function (one) {
      return button("park", one.name, "size-" + one.id, function (event) { typed.size = one.id; sizes.querySelectorAll("button").forEach(function (each) { each.setAttribute("aria-checked", String(each === event.currentTarget)); }); }, { "aria-checked": String((typed.size || "car") === one.id) });
    }));
    const form = make("form.fields", "", { noValidate: true }, field("make", "Make"), field("model", "Model"), make("div.pair", "", {}, field("color", "Color", { optional: true }), field("year", "Year", { inputmode: "numeric", maxLength: 4 })), make("div.field", "", {}, make("p.legend", "Size"), sizes), says, ways(go, button("plain", "Back", "keep", back)));
    save(form, go, says, function () {
      const t = typed;
      if (!(t.make || "").trim() || !(t.model || "").trim()) return Promise.resolve({ ok: false, error: { message: "Which car? We need the make and the model." } });
      return core.account.saveVehicle({ year: Number(t.year) || undefined, make: t.make.trim(), model: t.model.trim(), color: (t.color || "").trim() || undefined, size: t.size || "car" });
    }, "Saved.");
    return { title: "Add a car", parts: [form] };
  }

  /* ---------- something to pay ---------- */

  async function payLink(now, fresh) {
    const token = core.token("p"), found = token ? await core.pay.link(token) : { ok: false, error: { code: "not_found", message: "This page opens from the link in your email." } };
    if (!fresh()) return null;
    if (!found.ok) return problem(found.error, draw);
    if (found.paid) return { title: "It’s paid", parts: [Bits.preview(), make("p.lead", (landed || found.message) + ""), bill([["Paid", core.money(found.payment.amountCents), "is-sum"], found.payment.tipCents ? ["Of that, tip", core.money(found.payment.tipCents)] : null]), ways(button("go-on", "See your bookings", "home", function () { goPage("home"); })), textUs()] };
    const base = found.payment.amountCents - found.payment.tipCents, tips = found.tips, terms = Object.values(found.sentences || {}).filter(Boolean);
    const parts = [bill(found.summary.map(function (one) { return [one.label, core.money(one.cents)]; }))];
    terms.forEach(function (words) { parts.push(make("p.note", words)); });
    const place = make("div.link-pay");
    let asked = 0;
    async function begin(tip) {
      const mine = asked += 1;
      core.pay.unmount();
      place.replaceChildren(make("p.waiting", "One moment"));
      const made = await core.pay.linkStart(token, tip);
      if (mine !== asked || !fresh()) return;
      if (made.ok && !made.payment) { draw(); return; }
      if (!made.ok) { place.replaceChildren(make("p.is-wrong", made.error.message, { role: "alert" }), button("plain", "Try again", "retry", function () { begin(tip); })); return; }
      const step = pay("Pay " + core.money(base + tip), made.payment, { page: { page: "p", step: "" } }, function () { landed = "Thank you." + (tip ? " The tip goes to the person who did the work." : ""); draw(); });
      place.replaceChildren(step);
      step.begin();
    }
    if (tips.length) {
      const other = field("tip", "Another amount, in dollars", { inputmode: "decimal" });
      other.hidden = true;
      const set = function (value) { picks.forEach(function (one) { one.setAttribute("aria-checked", String(one.dataset.key === "tip-" + value)); }); other.hidden = value !== "other"; if (value === "other") { asked += 1; core.pay.unmount(); place.replaceChildren(button("go-on", "Add it", "tip-go", function () {
        const cents = Math.round(Number(String(typed.tip || "").replace(/[^\d.]/g, "")) * 100);
        if (!(cents > 0)) { other.querySelector("input").focus(); return; }
        begin(cents);
      })); other.querySelector("input").focus(); } else begin(value); };
      const picks = [button("park", "No tip", "tip-0", function () { set(0); }, { "aria-checked": "false" })].concat(tips.map(function (one) {
        return button("park", one.percent + "%, " + core.moneyExact(one.cents), "tip-" + one.cents, function () { set(one.cents); }, { "aria-checked": "false" });
      }), button("park", "Another amount", "tip-other", function () { set("other"); }, { "aria-checked": "false" }));
      parts.push(make("div.field", "", {}, make("p.legend", "Add a tip?"), group("div.parks", "Tip", picks)), other);
    }
    parts.push(place, textUs());
    return { title: "Pay " + core.money(base), parts: parts, after: tips.length ? null : function () { begin(0); } };
  }

  /* ---------- a place on the waiting list ---------- */

  async function waiting(now, fresh) {
    const token = core.token("w"), found = token ? await core.wait.get(token) : { ok: false, error: { code: "not_found", message: "This page opens from the link in your email." } };
    if (!fresh()) return null;
    if (!found.ok) return problem(found.error, draw);
    // The list keeps what was asked for as ids, not as names.
    const w = found.wait, line = w.lines[0], wanted = line.variants || {}, what = core.shop.services.find(function (one) { return one.id === line.id; }), size = SIZES.find(function (one) { return one.id === wanted.size; }), open = ["waiting", "told"].includes(w.status);
    if (!open) return { title: "You’re off the list", parts: [make("p.lead", w.status === "booked" ? "You got a time for " + short(w.date) + "." : "We won’t write to you about " + short(w.date) + "."), ways(make("a.go-on", "Pick a day", { href: "index.html" }))] };
    const says = make("p.is-wrong", "", { role: "alert" });
    const leave = button("plain", "Take me off the list", "leave", async function () { const done = await working(leave, function () { return core.wait.leave(token); }); if (!done) return; if (done.ok) draw(); else says.textContent = typeset(done.error.message); });
    const list = make("ul");
    found.slots.filter(function (one) { return one.left !== 0; }).slice(0, 8).forEach(function (slot) {
      const pick = button("time", "", "slot-" + slot.start, function () {
        hand({ slot: { start: slot.start, end: slot.end, resourceId: slot.resourceId }, job: { service: line.id, size: wanted.size || "car", options: line.options || [] } });
      });
      pick.append(make("b", arrival(slot)));
      list.append(make("li", "", {}, pick));
    });
    const has = list.children.length > 0;
    return { title: has ? short(w.date) + " has an opening" : "You’re on the list", parts: [
      make("p.lead", has ? "First to book it gets it." : DAYS[dow(w.date)] + ", " + short(w.date) + " is full. We email the first person waiting."), make("p.note", (what ? what.name : "A visit") + (size ? ", " + size.name : "") + "."),
      has ? make("div.times", "", {}, list) : null, ways(has ? null : make("a.go-on", "See other days", { href: "index.html" }), leave), says] };
  }

  /* ---------- gift cards: buying one, the buyer's page, and the page of who got it ---------- */

  async function buyGift(now, fresh) {
    const rules = core.shop.gift, today = core.time.today();
    if (now.step === "pay") {
      if (!typed.args) { history.replaceState({ page: "gift", step: "" }, ""); return buyGift(at(), fresh); }
      const cents = typed.args.amountCents, made = await core.gift.start(typed.args);
      if (!fresh()) return null;
      if (!made.ok) {
        const map = { "to.name": "toName", "to.email": "toEmail", "from.name": "fromName", "from.email": "fromEmail", deliverAt: "day", amountCents: "other", message: "message" }, spot = map[made.error.field];
        if (made.error.code !== "server") typed.args = null;
        if (spot) { wrong = {}; wrong[spot] = made.error.message; history.replaceState({ page: "gift", step: "" }, ""); return buyGift(at(), fresh); }
        return problem(made.error, draw);
      }
      const box = pay("Pay " + core.money(cents), made.payment, { page: { page: "gift", step: "" }, gift: made.token }, function () { bought(made.token); });
      return { title: "A gift card, " + core.money(cents), parts: [bill([["For " + typed.toName.trim(), core.money(cents)], [typed.toEmail ? "Emailed " + (typed.day && typed.day > today ? "on " + short(typed.day) : "today") : "You print it or send it on", ""], ["Now", core.money(cents), "is-now is-sum"]]), make("p.note", "Gift cards don’t expire."), box], after: box.begin };
    }
    const custom = typed.amount === "other";
    if (typed.amount === undefined) typed.amount = String(rules.amountsCents[1]);
    const amounts = rules.amountsCents.map(function (cents) { return button("park", core.money(cents), "amount-" + cents, function () { typed.amount = String(cents); draw(); }, { "aria-checked": String(typed.amount === String(cents)) }); })
      .concat(button("park", "Another amount", "amount-other", async function () { typed.amount = "other"; await draw(); box.querySelector("#other").focus(); }, { "aria-checked": String(custom) }));
    const go = make("button.go-on", "Continue", { type: "submit", "data-key": "gift-next" });
    const form = make("form.fields", "", { noValidate: true },
      make("div.field", "", {}, make("p.legend", "How much?"), group("div.parks", "Amount", amounts), make("p.hint", worth())),
      custom ? field("other", "Amount in dollars", { inputmode: "decimal" }, "From " + core.money(rules.minCents) + " to " + core.money(rules.maxCents) + ".") : null,
      field("toName", "Who’s it for?", { autocomplete: "off" }), field("toEmail", "Their email", { optional: true, type: "email", inputmode: "email", autocomplete: "off" }, "Leave it empty and we send the card to you, to print or pass on."),
      field("message", "A few words", { optional: true, tall: true, maxLength: 300 }), field("day", "Send it on", { optional: true, type: "date", min: today }, "Empty means today."),
      field("fromName", "Your name", { autocomplete: "name" }), field("fromEmail", "Your email", { type: "email", inputmode: "email", autocomplete: "email" }, "For the receipt."), go);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const t = typed, cents = custom ? Math.round(Number(String(t.other || "").replace(/[^\d.]/g, "")) * 100) : Number(t.amount), text = function (key) { return (t[key] || "").trim(); };
      wrong = {};
      if (!(cents >= rules.minCents && cents <= rules.maxCents)) wrong.other = "Pick an amount from " + core.money(rules.minCents) + " to " + core.money(rules.maxCents) + ".";
      if (!text("toName")) wrong.toName = "Whose name goes on the card?";
      if (text("toEmail") && !isEmail(text("toEmail"))) wrong.toEmail = "That email doesn’t look right.";
      if (text("day") && text("day") < today) wrong.day = "That day has passed.";
      if (!text("fromName")) wrong.fromName = "Who is it from?";
      if (!isEmail(text("fromEmail"))) wrong.fromEmail = text("fromEmail") ? "That email doesn’t look right." : "We need an email for the receipt.";
      if (Object.keys(wrong).length) { again(); return; }
      const args = { amountCents: cents, to: { name: text("toName"), email: text("toEmail") || undefined }, from: { name: text("fromName"), email: text("fromEmail") }, message: text("message") || undefined, design: rules.designs[0].id,
        deliverAt: text("day") > today ? core.time.toMs(text("day"), 9 * 60) : undefined };
      // The same card asked for twice is one card.
      if (!t.args || JSON.stringify(Object.assign({}, t.args, { idem: undefined })) !== JSON.stringify(Object.assign({}, args, { idem: undefined }))) t.args = Object.assign(args, { idem: core.idem() });
      step("pay");
    });
    return { title: "Buy a gift card", parts: [make("p.lead", "Good for any visit. It pays the deposit first, then the rest."), form, ways(button("link", "What does a visit cost?", "prices", function () { location.href = "index.html#prices"; }))] };
  }
  function bought(token) { typed = {}; said = null; location.hash = "g=" + token; }

  async function purchase(now, fresh) {
    const token = core.token("g"), found = token ? await core.purchase.get(token) : { ok: false, error: { code: "not_found", message: "This page opens from the link in your email." } };
    if (!fresh()) return null;
    if (!found.ok) return problem(found.error, draw);
    const p = found.purchase, d = p.detail || {}, v = found.vouchers[0], to = (d.to && d.to.name) || "you";
    if (p.kind === "plan") return { title: "Your plan has started", parts: [Bits.preview(), make("p.lead", (found.plan ? found.plan.name + ". " : "") + "Now pick your first wash."), ways(button("go-on", "Open your page", "home", function () { goPage("home"); }))] };
    if (!v) return { title: p.status === "refunded" ? "This card was refunded" : "Not paid yet", parts: [make("p.lead", p.status === "refunded" ? "The money went back to the card you paid with." : "As soon as the payment is through, the card is here."), ways(button("go-on", "Look again", "retry", draw))] };
    if (v.code) return { title: "Your gift card", parts: [Bits.preview(), giftCard(p.quote.totalCents, to, d.from && d.from.name, d.message, v.shown, v.code), ways(button("go-on", "Print it", "print", function () { window.print(); }), to !== "you" ? make("a.plain", "What " + to + " sees", { href: "#c=" + v.code }) : null), giftUse()] };
    const sent = v.delivered ? "We emailed it to " + to + "." : "We email it to " + to + " on " + short(dateOf(v.deliverAt || core.time.now())) + ".";
    return { title: v.delivered ? "It’s on its way" : "It’s set", parts: [Bits.preview(), make("p.lead", sent), bill([["Gift card for " + to, core.money(p.quote.totalCents)], ["Paid", core.money(p.paid), "is-sum"]]),
      make("p.note", "Its code ends in " + v.hint + ". Only " + to + " gets the whole code. Your receipt is in your email."), ways(make("a.plain", "Back to the week", { href: "index.html" })), textUs()] };
  }
  /* The card itself: the coast road, the amount and the code. This is what gets printed. */
  function giftCard(cents, to, from, message, shown, code) {
    const card = make("div.gift-card", "", {}, make("p.gift-card__shop", "Marea Mobile Detail"), make("p.gift-card__sum", core.money(cents)), make("p", "For " + to + (from ? ", from " + from : "")), message ? make("p.gift-card__words", message) : null, make("p.gift-card__code", shown));
    const qr = core.qr(code, { title: "The code of this card" });
    card.append(qr);
    return card;
  }
  function giftUse() { return make("p.note", "Type the code on the last step of a booking, or show it to us at the car. It doesn’t expire."); }

  async function received(now, fresh) {
    const code = core.token("c"), found = code ? await core.gift.open(code) : { ok: false, error: { code: "gift_invalid", message: "This page opens from the link in your email." } };
    if (!fresh()) return null;
    if (!found.ok) return problem(found.error, draw);
    const left = found.balanceCents;
    return { title: found.from ? "From " + found.from : "Your gift card", parts: [
      make("p.lead", left > 0 ? "A car wash at your place, on whichever day we’re near you." : "This card has been used up."), giftCard(left, found.to || "you", found.from, found.message, found.shown, code),
      found.works === false && found.why ? make("p.note", found.why) : null,
      left > 0 ? ways(button("go-on", "Use it on a visit", "use", function () { hand({ gift: code }); }), button("plain", "Print it", "print", function () { window.print(); })) : ways(make("a.go-on", "Pick a day", { href: "index.html" })), left > 0 ? giftUse() : null] };
  }

  /* ---------- a sign-in link ---------- */

  async function signIn(now, fresh) {
    const token = core.token("in");
    if (token && !(typed.opened === token)) {
      typed.opened = token;
      const done = await core.account.open(token);
      if (!done.ok && !core.account.signedIn()) {
        if (done.error.code === "server") { typed.opened = null; return problem(done.error, draw); }
        history.replaceState({ page: "home", step: "" }, "");
        return linkForm("That link was used or has ended. We can send another.");
      }
    }
    history.replaceState({ page: "home", step: "" }, "");
    return home(at(), fresh);
  }

  const PAGES = {
    m: function (now, fresh) { return visit(now, fresh, core.token("m")); },
    p: payLink, w: waiting, g: purchase, c: received, "in": signIn, gift: buyGift, home: home
  };

  window.addEventListener("popstate", function () { said = null; wrong = {}; draw(); });
  window.addEventListener("hashchange", function () { if (markIn(location.hash)) draw(); });

  /* Some banks open a page of their own. Afterwards this page stands where it stood, and says how it went. */
  core.ready().then(async function () {
    const back = await core.pay.resume();
    if (back) {
      const kept = back.kept || {}, page = kept.page || at();
      history.replaceState(Object.assign({ page: "home", step: "" }, page), "", location.pathname + location.search);
      if (back.ok && kept.gift) { bought(kept.gift); return; }
      said = back.ok ? "Done. Thank you." : back.error.code === "payment_failed" ? "Nothing was charged. You can try again here." : back.error.message;
    }
    draw();
  });
})();
