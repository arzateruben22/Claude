/* La Vitrina, the page behind every link the shop sends: a box or a cake, an order, a gift card, a pay link, the list of
   one's own orders, and buying a gift card (#gift). The parts of the shared core do the work, this page gives them the
   shop's words and draws the bread that goes with them. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const bag = window.Bag(core);
  const byId = bag.byId, make = bag.make;
  const picture = byId("picture"), view = byId("view"), form = byId("gift-form"), step = byId("step"), elsewhere = byId("elsewhere");
  const amounts = core.shop.gift.amountsCents;
  const card = { cents: amounts[1], idem: null, print: "", part: null };
  let shown = null;                                  // the part on the page

  // ---------------------------------------------------------------- the pictures

  function drawTray(ids) {
    const round = make("div", "round"), plate = make("div", "on-tray");
    round.append(make("span", "disc"), plate);
    picture.replaceChildren(round);
    bag.lay(plate, ids.slice(0, 40), true);
  }

  function drawCarton(draw) {
    const place = make("div", "carton");
    picture.replaceChildren(place);
    draw(place);
  }

  function drawBooking(booking) {
    const line = booking.lines[0];
    const answers = booking.answers || {};
    drawCarton(function (place) {
      bag.carton(place, line.id, {
        out: (line.options || []).map(function (one) { return one.id; }), writing: answers.writing || "",
        label: [answers["name-on-box"] || (booking.contact || {}).firstName, core.time.label(booking.start, "full")]
      });
    });
  }

  function drawGift(cents, label) { drawCarton(function (place) { bag.giftBox(place, cents, label); }); }

  // ---------------------------------------------------------------- what the parts say here

  const LOST = { no_link: "Open the link in your email to see it here.", wrong_link: "This link doesn’t work. Use the one in your email, or find your order with your email address." };
  const WORDS = {
    manage: Object.assign({}, LOST, {
      title: "Your box", title_past: "Your box", title_cancelled: "This box is canceled", title_expired: "This box was never paid for",
      loading: "Looking for your box", to_account: "Find my order", old_link: "This link is from another day. Find your order with your email address.",
      status_pending: "It isn’t paid yet, so we only set it aside for a few minutes.", status_expired: "Nothing was booked and nothing was charged.",
      status_past: "This one was picked up, so it can’t be changed any more.", status_no_show: "Nobody came for this box. If that’s wrong, please call us.",
      status_cancelled: "There’s nothing more to do.", place: "Pick it up at", ref: "Number", what: "In the box", due: "To pay at pickup",
      move: "Move it", move_title: "Pick another morning", move_ask: "Move it from {from} to {to}? You can move it once.", moved: "It’s moved to {when}.",
      change: "Change how many", cancel: "Cancel it", cancel_title: "Cancel it?", cancel_no: "Keep it", cancelled: "It’s canceled.", directions: "Get directions",
      closed_online: "This one can’t be changed online any more. Call us and we’ll see what we can do."
    }),
    account: {
      title: "Your orders", title_named: "Hello {name}", loading: "Looking for your orders",
      signin: "Type the email you ordered with and we’ll send you a link. No password.",
      sample: "See a sample customer’s orders",
      sent: "If {email} has ordered here, a link is on its way. It works once, for 15 minutes.",
      demo_sent: "In the real one this comes by email. Open it here.", demo_none: "Nobody with that email has ordered here yet. Order something first, then come back with the same email.",
      upcoming: "Boxes coming up", none_upcoming: "No box is booked right now.", change: "Move or cancel", past: "Boxes you picked up", again: "Order it again", order_again: "Order it again",
      orders: "Bread from the case", receipts: "Receipts", passes: "Gift cards you bought", color: "Color", plate: "License plate"
    },
    purchase: Object.assign({}, LOST, {
      hint: "The code ends in {hint}. Only the person it’s for gets the whole code.", show: "Show it at the register, or type the code when you order here.",
      print: "Print it", cancel_title: "Cancel this gift card?", worth: "{amount} for bread, cakes and coffee"
    }),
    gift: Object.assign({}, LOST, { title: "Bread, from {from}", to: "For {name}", show: "Show it at the register, or type the code when you order here.", print: "Print it" }),
    paylink: { title: "Pay La Vitrina", paid: "This is paid. There’s nothing more to do." }
  };

  /* What is drawn next to a part, each time the part has something new to say. */
  const DRAW = {
    manage: function (what, detail) {
      if (!detail.booking) return;
      const isOver = ["cancelled", "expired"].includes(detail.booking.status);
      if (isOver) drawGift(0, null); else drawBooking(detail.booking);          // the box, with nothing in it
      const title = view.querySelector(".c-manage__title");
      if (title && detail.booking.lines[0].id === "cake-tres-leches") title.textContent = title.textContent.replace("box", "cake");
      bag.fixCalendar(view, detail.booking);
    },
    purchase: function (what, detail) {
      const bought = detail.purchase;
      if (!bought || bought.kind !== "gift") return;
      const about = bought.detail || {};
      drawGift(about.amountCents, [(about.to || {}).name, bag.short(about.amountCents)]);
    },
    gift: function () {
      const worth = view.querySelector(".c-gift__worth");
      const cents = Number(((worth && worth.textContent.match(/[\d.]+/)) || [0])[0]) * 100;
      if (!cents) return;
      const name = view.querySelector(".c-gift__to");
      drawGift(cents, [name ? name.textContent.replace(/^For /, "") : null, bag.short(cents)]);
      worth.append(". Today that’s " + bag.conchasFor(cents) + " vanilla conchas");
    },
    account: function (what, detail) {
      if (what === "signedout") return drawEmpty();
      const me = detail.account;
      if (!me) return;
      const next = (me.upcoming || [])[0];
      if (next && next.lines && next.start) drawBooking(next);
      else if ((me.orders || [])[0] && me.orders[0].lines) drawTray(bag.piecesOf(me.orders[0].lines));
    }
  };

  function drawEmpty() { drawTray(["concha-vainilla", "bolillo", "concha-fresa", "puerquito"].filter(bag.itemOf)); }

  function optionsFor(name) {
    return { level: 1, text: WORDS[name], on: function (what, detail) { DRAW[name](what, detail || {}); } };
  }

  /* The same things again: the choice waits on this device, and the front page picks it up. */
  function orderAgain(answer, row) {
    const lines = (answer.lines || []).map(function (line) { return { id: line.id, qty: line.qty || 1, options: (line.options || []).map(function (one) { return one.id || one; }) }; });
    if (!lines.length) return;
    core.remember("again", { kind: bag.itemOf(lines[0].id) ? "order" : "box", lines: lines });
    location.href = "index.html";
  }

  // ---------------------------------------------------------------- which page this is

  function show(isLater) {
    const wantsGift = location.hash === "#gift";
    form.hidden = !wantsGift;
    view.hidden = wantsGift;
    step.hidden = true;
    if (card.part) { card.part.destroy(); card.part = null; }
    elsewhere.hidden = false;
    elsewhere.replaceChildren(wantsGift ? bag.link("Find my order", "account.html#orders") : bag.link("Buy a gift card", "account.html#gift"), bag.link("See what’s in the case", "index.html"));
    document.title = (wantsGift ? "Gift cards" : "Your orders") + ", La Vitrina";
    if (byId("gift-title")) byId("gift-title").remove();         // one main heading at a time
    if (wantsGift) {
      const title = make("h1", "", "Give somebody bread");
      title.id = "gift-title";
      title.tabIndex = -1;
      form.prepend(title);
      paintGift();
      if (isLater) title.focus();
      return;
    }
    if (!shown) {
      drawEmpty();
      shown = core.parts.fromLink(view, {
        level: 1, account: Object.assign(optionsFor("account"), { onAgain: orderAgain }), manage: Object.assign(optionsFor("manage"), { inner: { times: { short: true } } }),
        purchase: optionsFor("purchase"), gift: optionsFor("gift"), paylink: Object.assign(optionsFor("manage"), { text: WORDS.paylink })
      });
    }
  }

  window.addEventListener("hashchange", function () { show(true); });

  function offline() { byId("offline").hidden = navigator.onLine !== false; }
  window.addEventListener("online", offline);
  window.addEventListener("offline", offline);

  // ---------------------------------------------------------------- buying a gift card

  function conchas(cents) {
    const n = bag.conchasFor(cents);
    return bag.short(cents) + ", that’s " + n + (n === 1 ? " vanilla concha" : " vanilla conchas") + " today.";
  }

  function paintGift() {
    const name = byId("to-name").value.trim();
    byId("gift-worth").textContent = card.cents ? conchas(card.cents) : "Pick an amount.";
    drawGift(card.cents || 0, card.cents ? [name || null, bag.short(card.cents)] : null);
    byId("send-on-field").hidden = !byId("to-email").value.trim();
    byId("gift-pay").textContent = card.cents ? "Continue to payment, " + bag.short(card.cents) : "Continue to payment";
  }

  amounts.forEach(function (cents) {
    const label = make("label", "", bag.short(cents));
    const input = make("input");
    Object.assign(input, { type: "radio", name: "gift-amount", value: String(cents), checked: cents === card.cents });
    input.addEventListener("change", function () {
      card.cents = cents;
      byId("gift-other").value = "";
      bag.markField(byId("gift-other"), "");
      paintGift();
    });
    label.prepend(input);
    byId("amounts").append(label);
  });

  byId("gift-other").addEventListener("input", function (event) {
    const typed = event.target.value.trim().replace(/^\$/, "").replace(/\.00$/, "");
    const dollars = /^\d{1,3}$/.test(typed) ? Number(typed) : 0;
    const isGood = dollars * 100 >= core.shop.gift.minCents && dollars * 100 <= core.shop.gift.maxCents;
    Array.from(form.querySelectorAll("[name=gift-amount]")).forEach(function (input) { input.checked = !typed && Number(input.value) === amounts[1]; });
    card.cents = !typed ? amounts[1] : isGood ? dollars * 100 : 0;
    paintGift();
  });
  byId("to-name").addEventListener("input", paintGift);
  byId("to-email").addEventListener("input", paintGift);

  const today = core.time.today();
  byId("send-on").min = today;
  byId("send-on").max = core.time.addDays ? core.time.addDays(today, 364) : "";

  function problem(words) {
    byId("gift-problem").hidden = !words;
    byId("gift-problem").textContent = bag.curl(words);
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    problem("");
    const optional = function (test) { return function (text) { return !text.trim() || test(text); }; };
    if (!bag.checkFields([
      ["gift-other", function () { return card.cents > 0; }, "Whole dollars, from $10 to $200."],
      ["to-name", bag.hasName, "We write it on the card. A first name is enough."],
      ["to-email", optional(bag.isEmail), "Check this email, or leave it empty and print the card."],
      ["from-name", bag.hasName, "So they know who it’s from."],
      ["from-email", bag.isEmail, "We need an email for the receipt, like maria@example.com."]
    ])) return;
    const to = { name: byId("to-name").value.trim() };
    const from = { name: byId("from-name").value.trim(), email: byId("from-email").value.trim() };
    const asked = { amountCents: card.cents, to: to, from: from, design: core.shop.gift.designs[0].id };
    if (byId("gift-words").value.trim()) asked.message = byId("gift-words").value.trim();
    if (byId("to-email").value.trim()) {
      to.email = byId("to-email").value.trim();
      if (byId("send-on").value && byId("send-on").value > today) asked.deliverAt = core.time.toMs(byId("send-on").value, 540);     // at nine in the morning
    }
    const print = JSON.stringify(asked);
    if (card.print !== print) Object.assign(card, { print: print, idem: core.idem() });
    let answer = await bag.working(byId("gift-pay"), function () { return core.gift.start(Object.assign({ idem: card.idem }, asked)); });
    if (!answer) return;
    if (!answer.ok) {
      card.print = "";
      const field = { "to.email": "to-email", "to.name": "to-name", "from.email": "from-email", "from.name": "from-name", message: "gift-words", deliverAt: "send-on", amountCents: "gift-other" }[answer.error.field];
      if (!field) return problem(bag.sentence(answer.error));
      bag.markField(byId(field), answer.error.message);
      return byId(field).focus();
    }
    if (byId("gift-remember").checked) core.remember("contact", from, { personal: true });
    else core.remember("contact", null);
    payGift(answer, to);
  });

  function payGift(started, to) {
    const place = make("div");
    history.pushState({ step: "gift" }, "");
    step.replaceChildren(bag.button("link", "Back to the gift card", function () { history.back(); }), make("p", "step-lead", "A gift card for " + to.name + (to.email ? ", sent to " + to.email : ", to print") + "."), place);
    form.hidden = true;
    step.hidden = false;
    card.part = bag.pay(place, "gift", started, { title: "Pay for the gift card", level: 1, back: "Start again", onBack: function () { card.print = ""; history.back(); }, onLost: function () { card.print = ""; } });
    step.scrollIntoView();
    card.part.promise.then(function (result) { if (result && result.ok) giftIsPaid(started.token, result.purchase); });
  }

  function giftIsPaid(token, purchase) {
    card.part = null;
    card.print = "";
    history.replaceState(null, "", location.pathname + location.search + "#gift");
    form.hidden = view.hidden = true;
    step.hidden = false;
    const place = make("div");
    step.replaceChildren(place);
    let isTold = false;
    core.parts.purchase(place, token, { level: 1, focus: true, text: Object.assign({}, WORDS.purchase, { title_gift: "It’s paid. Here’s the card" }), on: function (what, detail) {
      DRAW.purchase(what, detail);
      const code = ((detail.purchase || {}).voucher || {}).code || ((place.querySelector(".c-purchase__code") || {}).textContent || "").trim();
      if (isTold || !code || !/^[A-Z2-9-]{16,19}$/.test(code)) return;
      isTold = true;
      const line = make("p", "step-lead", "Or send them this page: ");
      line.append(bag.link("the card on its own", "account.html#c=" + encodeURIComponent(code)));
      place.after(line);
    } });
    const letter = bag.letter("Open your receipt", "account.html#g=" + encodeURIComponent(token));
    if (letter) step.append(letter);
  }

  window.addEventListener("popstate", function (event) {
    if (!card.part || (event.state || {}).step === "gift") return;
    card.part.destroy();
    card.part = null;
    step.hidden = true;
    form.hidden = false;
    byId("gift-pay").focus();
  });

  // ---------------------------------------------------------------- the start

  [view, step].forEach(bag.typeset);
  core.ready().then(async function () {
    const known = core.recall("contact");
    if (known) {
      byId("from-name").value = known.name || "";
      byId("from-email").value = known.email || "";
      byId("gift-remember").checked = true;
    }
    const back = await core.pay.resume();                  // home from the bank's own page
    offline();
    show(false);
    const kept = (back || {}).kept || {};
    if (back && kept.what === "gift" && back.ok) giftIsPaid(kept.token, back.purchase);
    else if (back && !back.ok) { elsewhere.before(make("p", "problem", bag.sentence(back.error))); }
  });
})();
