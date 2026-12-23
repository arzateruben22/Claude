/* The page a code opens on.

   #g= is the buyer's link: a wash, a book, a month or a gift card they bought.
   #c= is a gift card's own code, in the email to the person who got it.

   Before the wash it shows the number and the code. Once the greeter has scanned it, the same page follows the car. */
(function () {
  "use strict";

  const C = window.Common, core = C.core, build = C.build, byId = C.byId;
  const LOOK_AGAIN = 20000, LOOK_SOON = 8000;  // soon: while the car is in the lane
  const side = byId("side"), body = byId("body");
  const glass = window.SkylarkGlass(byId("glass"));
  const address = core.shop.address.line1.replace("Boulevard", "Blvd");

  let token = null, card = null;
  let now = null, me = null, drawn = "", timer = 0;
  let isAsking = false, isShown = false;       // isAsking: the refund question is open. isShown: the code was asked for while in line

  // ---------------------------------------------------------------- what the page says, worked out before anything is drawn

  /* The answer of the core as the words and figures of the page. Without a name, an email or a plate: it is kept
     on the phone, so that the code opens without a signal. */
  function viewOf(answer) {
    const bought = answer.purchase, voucher = answer.vouchers[0] || null, detail = bought.detail || {};
    const view = { kind: bought.kind, status: bought.status, paid: bought.paid || 0, fromGift: (bought.quote || {}).giftCents || 0, canCancel: answer.canCancel };
    if (voucher) Object.assign(view, { qr: voucher.qr, shown: voucher.shown, left: voucher.usesLeft, works: voucher.works, why: voucher.why, place: voucher.place, state: voucher.status, balance: voucher.balanceCents });
    if (bought.kind === "gift") {
      view.cents = detail.amountCents || (bought.quote || {}).totalCents;
      view.isAway = !!voucher && !voucher.shown;
      view.message = detail.message || "";
      if (voucher) Object.assign(view, { deliverAt: voucher.deliverAt, wasSent: voucher.delivered });
      return view;
    }
    const good = C.goodFor(voucher && voucher.item || (detail.lines || [])[0], detail);
    if (good) Object.assign(view, { n: good.n, name: good.name, size: good.size, extras: good.extras, wash: good.wash });
    if (bought.kind === "pack") view.of = (core.shop.packs.find(function (one) { return one.id === detail.packId; }) || {}).count || view.left;
    if (bought.kind === "plan" && answer.plan) {
      const plan = core.shop.plans.find(function (one) { return one.id === detail.planId; });
      Object.assign(view, { plan: answer.plan.status, nextAt: answer.plan.periodEnd, endsAt: answer.plan.endsAt, price: plan ? plan.priceCents : bought.quote.totalCents, works: answer.plan.works && view.works, why: answer.plan.why || view.why });
    }
    return view;
  }

  /* What only the account knows about this code: the car on a plan, and when it was last used. */
  async function askAccount() {
    if (!core.account.signedIn()) return;
    const answer = await core.account.me();
    if (answer.ok) { me = answer; draw(); }
  }

  function known(view) {
    if (!me || !view.shown) return {};
    const pass = me.passes.find(function (one) { return one.shown === view.shown; });
    if (!pass) return {};
    const plans = view.kind === "plan" ? me.plans.filter(function (one) { return one.name && pass.item && one.planId === pass.item.id; }) : [];
    const plan = plans.length === 1 ? plans[0] : null;
    const car = plan ? me.vehicles.find(function (one) { return one.id === plan.vehicleId; }) : null;
    return { usedAt: pass.lastUsedAt, plate: car ? car.plate : null, isDone: plan ? plan.left.today === 0 : false, nextCents: plan ? plan.nextBillCents : null };
  }

  // ---------------------------------------------------------------- drawing

  const p = function (text, look) { return build("p", look ? { class: look, text: text } : { text: text }); };
  const link = function (text, href, look) { return build("a", { href: href, class: look || "", text: text }); };
  const more = function (nodes) { return build("div", { class: "pass__more" }, nodes); };
  const doing = function (nodes) { return build("p", { class: "pass__do" }, nodes); };

  function draw() {
    if (!now || isAsking) return;
    const saved = C.kept.find(token || card) || {};
    const key = JSON.stringify([now, known(now), saved.at, isShown, navigator.onLine, core.time.today()]);
    if (key === drawn) return;                                              // nothing moved: leave the reader where they are
    drawn = key;
    const nodes = now.kind === "gift" ? giftNodes(now) : now.kind === "card" ? cardNodes(now) : washNodes(now, saved);
    if (core.mode === "demo") nodes.unshift(p(C.demoLine, "preview"));
    if (navigator.onLine === false) nodes.unshift(p(now.shown && now.works ? "Offline. Your code still works at the lane. The live status is paused." : "Offline. This is what we knew last.", "pass__off"));
    const had = document.activeElement && body.contains(document.activeElement) ? document.activeElement.textContent : null;
    body.replaceChildren.apply(body, nodes.filter(Boolean));
    if (had) { const same = Array.from(body.querySelectorAll("a, button")).find(function (one) { return one.textContent === had; }); if (same) same.focus({ preventScroll: true }); }
    document.title = body.querySelector("h1").textContent + ", Skylark Hand Car Wash" + (core.shop.demo ? " (demo)" : "");
  }

  /* The left side: a windshield with the number on it, or the car with a bow and the amount for a gift card. */
  function showSide(n, cents) {
    side.classList.toggle("pass__side--money", !n && !!cents);
    if (n) return glass.write(n, { now: true });
    if (cents && !side.querySelector(".pass__sum")) side.append(build("img", { class: "pass__car", src: "img/gift.webp", width: 988, height: 546, alt: "" }), build("b", { class: "pass__sum", "aria-hidden": "true" }));
    if (cents) side.querySelector(".pass__sum").textContent = C.dollars(cents);
  }

  function washNodes(view, saved) {
    showSide(view.n);
    const extra = known(view), size = C.sizeOf(view.size);
    const title = view.kind === "plan" ? "No. " + view.n + " all month" : view.name + (size ? " · " + size.name : "");
    const nodes = [build("h1", { text: title })];
    const sub = [];
    if (view.kind === "plan" && size) sub.push(size.name + (extra.plate ? ", plate " + extra.plate : ""));
    if ((view.extras || []).length) sub.push("With " + C.joined(view.extras) + ".");
    if (sub.length) nodes.push(p(sub.join(" "), "pass__sub"));

    if (view.status !== "paid" || !view.shown) return nodes.concat(statusNodes(view));

    const place = view.place && !(view.place.status === "ready" && saved.readyOn && saved.readyOn !== core.time.today()) ? view.place : null;
    const washedToday = view.kind === "plan" && (extra.isDone || saved.usedOn === core.time.today());
    const isLast = view.kind !== "plan" && !view.works;
    if (place) nodes.push(tracker(view, place, isLast));
    if (view.kind === "pack") nodes.push(build("p", { class: "pass__left" }, [build("b", { text: view.left + " of " + view.of + " left" }), view.left ? " Anyone with this code can use what's left." : ""]));

    if (!place && washedToday) nodes.push(p("Washed today" + (extra.usedAt ? " at " + C.clockText(extra.usedAt) : "") + ". See you tomorrow.", "pass__say"));
    else if (!view.works && !place) nodes.push(p(failWords(view, extra), "pass__say"), view.plan && view.plan !== "ended" ? link("Change card", "account.html", "buy") : null);
    else if (view.works && !washedToday && (!place || isShown)) {
      nodes.push(p(place ? "Your code, for the next wash." : "Show this at the Paid ahead lane.", "pass__say"), C.codeBox(view.qr, view.shown));
    } else if (view.works && place && !washedToday && !isLast) nodes.push(doing([C.button("Show my code", "link", function () { isShown = true; draw(); })]));

    const facts = [];
    if (view.kind === "plan") facts.push(planWords(view, extra));
    else if (view.works) facts.push(p("Good any day we're open. It never expires."));
    facts.push(p(paidWords(view, saved)));
    const acts = [];
    if (view.works && view.kind !== "plan") acts.push(C.button("Share the code", "link", function (el) { C.share(el, "Good for a No. " + view.n + " at Skylark, " + address + ". Show it in the Paid ahead lane. " + view.shown); }));
    if (view.kind === "plan") acts.push(link("Change number, car or card, or stop", "account.html"));
    if (view.canCancel) acts.push(C.button("Refund this code", "link", function (el) { askRefund(view, el); }));
    if (!view.works && !place && view.kind !== "plan") acts.push(link("No. " + view.n + " again", "index.html#board"));
    return nodes.concat(more(facts), doing(acts), mailNote(view));
  }

  /* The car on the paid lane: those before it, and itself in yellow with its number. */
  function tracker(view, place, isLast) {
    const box = build("div", { class: "track", role: "status" });
    if (place.status === "in_line") {
      const lane = build("div", { class: "track__lane", "aria-hidden": "true" });
      const ppm = matchMedia("(min-width: 62rem)").matches ? 22 : 13;
      for (let i = 0; i < Math.min(place.ahead, 6); i += 1) lane.append(C.drawCar(i, ppm));
      lane.append(C.drawCar(null, ppm, { n: view.n, size: view.size || "car" }));
      const line = core.shop.queue.lanes.find(function (one) { return one.id === place.lane; });
      box.append(build("p", { class: "track__name", text: line ? line.name : "" }), lane, build("p", { class: "track__say" }, [
        build("b", { text: place.ahead ? "You're car " + (place.ahead + 1) + " in line." : "You're next." }), place.waitMinutes ? " About " + place.waitMinutes + " minutes." : ""]));
    } else {
      const isReady = place.status === "ready";
      box.append(build("p", { class: "track__say" }, [build("b", { text: isReady ? "Ready." : "In the wash." }), isReady ? " Look for the " + view.n + " on your glass." : ""]));
      if (isReady && isLast) box.append(build("p", {}, [link("No. " + view.n + " again", "index.html#board")]));
    }
    return box;
  }

  function failWords(view, extra) {
    if (view.plan === "past_due") return "Your card didn't go through" + (view.nextAt && view.nextAt <= core.time.now() ? " on " + C.dayText(view.nextAt) : "") + ". Change it here to keep washing.";
    if (view.state === "used") return "This code was used" + (extra.usedAt ? " on " + C.dayText(extra.usedAt) + " at " + C.clockText(extra.usedAt) : "") + ". Nothing is left on it.";
    return view.why || "This code doesn't work any more. Call us and we'll look at it.";
  }

  function planWords(view, extra) {
    if (view.endsAt || view.plan === "stopping") return p("Stopped. It works until " + C.dayText(view.endsAt || view.nextAt) + ", and nothing more is charged.");
    if (view.plan === "past_due") return p(view.works ? failWords(view, extra) : "One car, one wash a day.");
    return p("Next bill " + C.dayText(view.nextAt) + ", " + C.dollars(extra.nextCents || view.price) + ". One car, one wash a day.");
  }

  function paidWords(view, saved) {
    const paid = view.paid ? "Paid " + core.moneyExact(view.paid) : "Paid " + core.moneyExact(view.fromGift) + " with a gift card";
    return paid + (view.paid && view.fromGift ? ", and " + core.moneyExact(view.fromGift) + " from a gift card" : "") + (saved.at ? " on " + C.dayText(saved.at) + " at " + C.clockText(saved.at) : "") + ".";
  }

  /* Bought, but there is no code: not paid yet, given back, or never finished. */
  function statusNodes(view) {
    const words = {
      pending: "The payment isn't through yet. The code shows here as soon as it is. You can leave this page open.",
      refunded: "Refunded. This code no longer works.", cancelled: "The refund is on its way. This code no longer works.",
      expired: "This was never paid, so there is no code. Nothing was charged.", failed: "The payment didn't go through, so there is no code. Nothing was charged."
    };
    return [p(words[view.status] || "This code is on hold. Call us and we'll look at it.", "pass__say"), doing([link("Prices and the line", "index.html#board"), link("Call " + core.shop.phoneLabel, "tel:" + core.shop.phone)])];
  }

  /* In a demo nothing is mailed, so the link in the email is put here. */
  function mailNote(view) {
    if (core.mode !== "demo" || !token || view.status !== "paid") return null;
    return build("p", { class: "pass__mail" }, ["On the real site this page also comes by email. In a demo nothing is sent, so here is the link from that email: ", build("a", { href: "pass.html#g=" + token, target: "_blank", rel: "noopener", text: "open it here" }), "."]);
  }

  // ---------------------------------------------------------------- gift cards

  /* What the buyer sees. The code of a card that was mailed to someone else is not theirs to see. */
  function giftNodes(view) {
    showSide(null, view.isAway || view.status !== "paid" ? view.cents : view.balance || view.cents);
    const to = (now.to || {}), name = to.name || "them";
    const nodes = [build("h1", { text: C.dollars(view.cents) + " gift card" })];
    if (view.status !== "paid") return nodes.concat(statusNodes(view));
    if (view.isAway) {
      const later = view.deliverAt && !view.wasSent;
      nodes.push(p(later ? "We email it to " + name + " on " + C.dayText(view.deliverAt) + "." : "Emailed to " + name + (to.email ? " at " + to.email : "") + ".", "pass__say"));
      nodes.push(more([view.message ? p("Your line: " + view.message) : null, p("Only " + name + " gets the code. It never expires, and what isn't spent stays on it."), p(paidWords(view, C.kept.find(token) || {}))]));
      nodes.push(doing([link("Send another one", "index.html#gift")]));
      return nodes.concat(core.mode === "demo" ? p("On the real site that email goes out. In a demo nothing is sent.", "pass__mail") : null);
    }
    nodes.push(p(view.works ? "Hand it over, or send it yourself." : view.why, "pass__say"));
    if (view.works) nodes.push(C.codeBox(view.qr, view.shown));
    const url = new URL("pass.html#c=" + view.qr, location.href).href;
    nodes.push(more([view.message ? p("Your line: " + view.message) : null, p((view.balance === view.cents ? "" : C.dollars(view.balance || 0) + " is left on it. ") + "It never expires, and what isn't spent stays on it."), p(paidWords(view, C.kept.find(token) || {}))]));
    nodes.push(doing(view.works ? [C.button("Share the code", "link", function (el) { C.share(el, C.dollars(view.balance) + " to spend at Skylark, " + address + ".", url); }), C.button("Print it", "link", function () { window.print(); }), link("See it the way " + name + " will", url)] : []));
    return nodes.concat(mailNote(view));
  }

  /* What the person sees who got it. A rain check from the shop is a gift for one wash. */
  function cardNodes(view) {
    const isFree = !!view.n && view.from === core.shop.name;
    showSide(view.n, view.balance);
    const nodes = [build("h1", { text: isFree ? "Free No. " + view.n + ". On us." : view.n ? "A No. " + view.n + " from " + view.from : view.from ? C.dollars(view.balance) + " from " + view.from : C.dollars(view.balance) + " gift card" })];
    if (view.message) nodes.push(p(view.message, "pass__line"));
    if (!view.works) return nodes.concat(p(view.why || "Nothing is left on this card.", "pass__say"), doing([link("Prices and the line", "index.html#board")]));
    nodes.push(p(view.n ? "Show this at the Paid ahead lane." : "Show this at any lane, or type the code when you pay here.", "pass__say"), C.codeBox(view.shown, view.shown));
    nodes.push(more([p(view.n ? "Good any day we're open. It never expires." : "Good for any number. It never expires, and what you don't spend stays on it.")]));
    nodes.push(doing([link("Pick a number", "index.html#board"), C.button("Print it", "link", function () { window.print(); })]));
    return nodes;
  }

  // ---------------------------------------------------------------- refund

  function askRefund(view, opener) {
    isAsking = true;
    const toCard = view.paid ? core.moneyExact(view.paid) + " to the card you paid with" : "";
    const toGift = view.fromGift ? core.moneyExact(view.fromGift) + " to your gift card" : "";
    const amount = core.moneyExact(view.paid + (view.paid ? 0 : view.fromGift));
    const error = build("p", { class: "sheet__error", role: "alert" });
    const box = build("div", { class: "ask" }, [
      build("h2", { tabindex: "-1", text: "Refund " + [toCard, toGift].filter(Boolean).join(", and ") + "?" }),
      p("The code stops working."), error,
      C.button("Refund " + amount, "buy", async function (el) {
        const answer = await C.working(el, function () { return core.purchase.cancel(token); });
        if (!answer) return;
        if (!answer.ok) { error.textContent = answer.error.message; return; }
        isAsking = false;
        now.status = "refunded";
        core.remember("last", null);
        drawn = "";
        await ask();
        const say = body.querySelector(".pass__say");
        if (say) { say.textContent = "Refunded " + [toCard, toGift].filter(Boolean).join(", and ") + ". This code no longer works."; say.setAttribute("tabindex", "-1"); say.focus(); }
      }),
      C.button("Keep my code", "link", function () { isAsking = false; box.replaceWith(row); opener.focus(); draw(); })
    ]);
    const row = opener.parentNode;
    row.replaceWith(box);
    box.querySelector("h2").focus();
  }

  // ---------------------------------------------------------------- asking the core

  async function ask() {
    if (!isAsking) await askNow();
    clearTimeout(timer);
    timer = setTimeout(function () { if (!document.hidden) ask(); }, now && now.place ? LOOK_SOON : LOOK_AGAIN);
  }

  async function askNow() {
    const asked = token || card;
    const answer = token ? await core.purchase.get(token) : await core.gift.open(card);
    if (asked !== (token || card)) return;
    if (!answer.ok) return failed(answer.error);
    if (token) {
      const view = viewOf(answer), before = C.kept.find(token) || {}, today = core.time.today();
      const seen = { view: view, n: view.n || null };
      if (view.kind === "plan" && view.place && view.place.status !== "ready") seen.usedOn = today;
      if (view.place && view.place.status === "ready") seen.readyOn = before.view && before.view.place && before.view.place.status === "ready" && before.readyOn ? before.readyOn : today;
      if (view.kind !== "gift") C.kept.save(token, seen);
      now = Object.assign({ to: (answer.purchase.detail || {}).to }, view);
    } else {
      const wash = core.shop.items.find(function (one) { return answer.service && one.name === answer.service; });
      now = { kind: "card", n: wash ? C.site.numbers[wash.id] : null, from: answer.from, message: answer.message, balance: answer.balanceCents, shown: answer.shown, works: answer.works, why: answer.why };
    }
    draw();
  }

  function failed(error) {
    const lost = ["not_found", "expired", "gift_invalid"].includes(error.code);
    if (now && !lost) return draw();
    const saved = token && C.kept.find(token);
    if (saved && saved.view && !lost) { now = saved.view; return draw(); }  // no connection: the code as it was seen last
    const isNew = !lost && error.code !== "rate_limited";
    nothing(lost ? "This link doesn't work any more" : "We can't get your code right now", lost ? "Open it again from the email we sent you, or sign in to see everything you bought." : isNew ? "Check your connection. The code is also written in the email, and the greeter can type it in." : error.message);
  }

  function nothing(title, words) {
    side.hidden = true;
    body.parentNode.classList.add("pass--empty");
    body.replaceChildren(build("h1", { text: title }), p(words), doing([link("Your washes and plan", "account.html"), link("Prices and the line", "index.html"), link("Call " + core.shop.phoneLabel, "tel:" + core.shop.phone)]));
  }

  function start() {
    // Two kinds of link can be opened one after the other in one tab. The last one counts, also after a reload.
    const opened = /[#&]([gc])=([^&]*)/.exec(location.hash), raw = opened ? decodeURIComponent(opened[2]) : "";
    if (opened) history.replaceState({ link: opened[1] }, "");
    const kind = (history.state || {}).link || "g";
    token = kind === "g" ? core.token("g") : null;
    card = kind === "c" ? core.token("c") : null;
    if (!opened && !token && !card) return nothing("Your code", "Open the link in the email we sent you. Or sign in with your email to see everything you bought.");
    // A link that was cut off when it was copied. The core does not read it, and the one before it is not what was asked for.
    if (opened && raw !== (token || card)) return nothing("This link doesn't work", "A part of it may be missing. Open it again from the email we sent you, or sign in to see everything you bought.");
    side.hidden = false;
    const saved = token && C.kept.find(token);
    if (saved && saved.n) showSide(saved.n);
    core.ready().then(ask, ask);
    askAccount();
  }

  start();
  window.addEventListener("hashchange", function () { if (/[#&][gc]=/.test(location.hash)) location.reload(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && (token || card)) ask(); });
  if (core.mode === "demo") core.on("line", ask);
  window.addEventListener("online", ask);
  window.addEventListener("offline", draw);
})();
