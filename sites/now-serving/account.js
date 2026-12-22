/* The page behind the links in the shop's emails: past orders and receipts, a gift card bought or received, a pay
   link, and buying a gift card (#gift). An order's own link goes to the front page, where the line is.

   The pieces themselves are core.parts. This page brings the wall beside them, the gift card form and the words. */
(function () {
  "use strict";

  const core = Core.init(window.SHOP);
  const { make, put, link, isEmail } = window.Bits;
  const { dollars } = window.Bits.words(core);
  const $ = function (id) { return document.getElementById(id); };
  const shop = core.shop, sells = shop.gift;
  const BRING = 30 * 60000;            // someone who asked for "your usual" a moment ago wants the order, not the page

  const WALL = {
    account: ["Your orders and receipts", "Every link in our emails opens here."],
    buy: ["A sandwich for somebody else", "The card on this wall is the one they get."],
    purchase: ["Your gift card", "Bought and paid for. The link in your email opens it again."],
    gift: ["Somebody bought you lunch", "Type the code when you order, or show it at the counter."],
    paylink: ["A payment to the shop", "This is what the counter asked for."],
    wait: ["Your place on the list", ""], manage: ["Your orders and receipts", ""]
  };
  const TEXT = {
    title: "Past orders", title_named: "Hello {name}",
    signin: "Type the email you ordered with and we send you a link. There is no password.",
    demo_none: "Nobody has ordered with that email in this demo yet. Order something first, then sign in with the same email.",
    orders: "Orders", order_again: "Order this again", details: "Your name and phone", news: "Email me when there is something new on the board"
  };

  let part = null;             // what core.parts drew
  let paying = null, idem = null, sent = "";
  let drawnFor = null;         // which card hangs on the wall: "buy", or the one a link opened

  // ---------------------------------------------------------------- which page this is

  function show() {
    const hash = location.hash;
    if (/^#o=/.test(hash)) return location.replace((shop.links.order || "index.html") + hash);
    const isBuying = hash === "#gift" && !!sells;
    if (isBuying) {
      if (part) { part.destroy(); part = null; $("part").replaceChildren(); }
    } else if (!part) {
      part = core.parts.fromLink($("part"), {
        account: { text: TEXT, onAgain: again, on: signedIn },
        purchase: { text: { sent_to: "For {name}", show: "Show it at the counter, or type the code when you order.", worth: "{amount}" }, on: function (what, detail) { if (what === "loaded") drawn(detail.purchase.detail); } },
        gift: { text: { show: "Show it at the counter, or type the code when you order." }, on: function (what) { if (what === "loaded") opened(); } }
      });
    }
    wall(isBuying ? "buy" : part.name);
    return undefined;
  }

  function wall(name) {
    const isCard = name === "buy";
    put($("says"), (WALL[name] || WALL.account)[0]);
    put($("more"), (WALL[name] || WALL.account)[1]);
    $("buy").hidden = !isCard || !!paying;
    $("paying").hidden = !isCard || !paying;
    if (drawnFor !== name) $("card").hidden = $("note").hidden = true;
    $("to-orders").hidden = ["account", "gift"].includes(name);
    $("to-gift").hidden = ["buy", "purchase", "gift", "paylink"].includes(name) || !sells;
    if (isCard) drawCard();
  }

  function card(cents, name, of) {
    drawnFor = of;
    put($("card-worth"), cents ? (cents % 100 ? dollars(cents) : "$" + cents / 100) : "$");
    put($("card-for"), name ? "for " + name : "");
    $("card").hidden = false;
  }

  /* A card someone bought. Without an address to send it to, only they can hand the code over. */
  async function drawn(detail) {
    if (!detail || !detail.amountCents) return;
    card(detail.amountCents, (detail.to || {}).name, "purchase");
    const code = document.querySelector(".c-purchase__code"), note = $("note");
    if (core.mode !== "demo" || !code) return;
    const here = link("#c=" + code.textContent, "See what they see");
    note.replaceChildren("In the real one you also get this page by email. ", here, ".");
    note.hidden = false;
  }
  async function opened() {
    const code = document.querySelector(".c-gift__code"), answer = code ? await core.gift.open(code.textContent) : null;
    $("note").hidden = true;
    if (answer && answer.ok) card(answer.balanceCents, answer.to && (answer.to.name || answer.to), "gift");
  }

  // ---------------------------------------------------------------- past orders

  function again(answer) {
    core.remember("again", { lines: answer.lines, message: answer.message || "" });
    location.href = "index.html";
  }
  async function signedIn(what, detail) {
    if (what !== "loaded" || !detail.account) return;
    const asked = core.recall("bring"), last = (detail.account.orders || [])[0];
    if (!asked) return;
    core.remember("bring", null);
    if (!last || core.time.now() - asked.at > BRING) return;
    const answer = await core.account.again(last.id);
    if (answer.ok) again(answer);
  }

  // ---------------------------------------------------------------- buying a gift card

  const typed = function (id) { return $(id).value.trim(); };
  const picked = function () { return document.querySelector("#worth input:checked").value; };
  function amount() {
    if (picked() !== "other") return Number(picked());
    const text = typed("other").replace(/^\$/, "");
    return /^\d{1,4}(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : 0;
  }
  function drawCard() {
    const cents = amount();
    card(cents, typed("to-name"), "buy");
    if ($("buy-go").getAttribute("aria-disabled") !== "true") put($("buy-go"), cents ? "Continue to payment, " + dollars(cents) : "Continue to payment");
    $("other-row").hidden = picked() !== "other";
    $("day-row").hidden = !typed("to-email");
    put($("to-note"), typed("to-email") ? "We email them the card. You get the receipt." : "Leave it empty and you get the code yourself, to print or hand over.");
  }
  function mark(id, words) {
    const field = $(id), said = $(id + "-bad");
    put(said, words);
    if (words) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
    return words ? field : null;
  }

  function check() {
    const cents = amount(), low = sells.minCents, high = sells.maxCents, to = typed("to-email"), day = $("day").value;
    const wrong = [
      mark("other", cents >= low && cents <= high ? "" : "Any amount from $" + low / 100 + " to $" + high / 100 + "."),
      mark("to-name", typed("to-name") ? "" : "Whose name goes on the card?"),
      mark("to-email", !to || isEmail(to) ? "" : "Check this email. The card goes there."),
      mark("day", !to || (day >= $("day").min && day <= $("day").max) ? "" : "Pick a day from today to a year from now."),
      mark("name", typed("name") ? "" : "Tell them who it’s from."),
      mark("email", isEmail(typed("email")) ? "" : "Check your email. The receipt goes there.")
    ].filter(Boolean)[0];
    if (wrong) wrong.focus();
    return !wrong;
  }

  function trouble(words) {
    $("bad").replaceChildren(make("p", "", words));
    $("bad").hidden = !words;
  }

  async function buy(event) {
    event.preventDefault();
    const go = $("buy-go");
    if (go.getAttribute("aria-disabled") === "true") return;
    trouble("");
    if (!check()) return;
    const to = { name: typed("to-name") }, day = $("day").value;
    if (typed("to-email")) to.email = typed("to-email");
    const args = { amountCents: amount(), to: to, from: { name: typed("name"), email: typed("email") }, message: typed("message"), design: "tile" };
    if (to.email && day > core.time.today()) args.deliverAt = core.time.toMs(day, 9 * 60);
    // Pressed twice, or sent again after "Back", it is still the same card.
    if (JSON.stringify(args) !== sent) { sent = JSON.stringify(args); idem = core.idem(); }
    core.remember("me", $("remember").checked ? Object.assign({}, core.recall("me"), args.from) : null, { personal: true });
    go.setAttribute("aria-disabled", "true");
    put(go, "One moment");
    let answer = await core.gift.start(Object.assign({ idem: idem }, args));
    if (!answer.ok && answer.error.code === "expired") { idem = core.idem(); answer = await core.gift.start(Object.assign({ idem: idem }, args)); }
    go.removeAttribute("aria-disabled");
    drawCard();
    if (answer.ok) return openPaying(answer);
    const field = { "to.name": "to-name", "to.email": "to-email", "from.name": "name", "from.email": "email", message: "message", deliverAt: "day", amountCents: "other" }[answer.error.field];
    if (field && !$(field).closest("[hidden]")) return mark(field, answer.error.message).focus();
    return trouble(answer.error.code === "server" ? "We can’t reach the counter right now. What you typed is still here. Try again, or call " + shop.phoneLabel + "." : answer.error.message);
  }

  function openPaying(started) {
    const box = $("paying"), head = make("h2", "", "Payment"), place = make("div"), back = make("button", "text", "Back to the card");
    head.tabIndex = -1;
    back.type = "button";
    back.onclick = function () { history.back(); };
    box.replaceChildren(head, place, back);
    history.pushState({ paying: true }, "");
    paying = core.parts.pay(place, started.payment, Object.assign({
      what: "gift", token: started.token, quote: started.quote,
      text: { subtotal: "Gift card", declined: "Your card said no. We didn’t take any money, and the gift card is right here.", error_payment_failed: "Your card said no. We didn’t take any money, and the gift card is right here. Try again, or use another card.", restart: "Back to the card" },
      onRestart: function () { sent = ""; history.back(); }
    }, window.Bits.pay()));
    wall("buy");
    window.scrollTo(0, 0);
    head.focus({ preventScroll: true });
    paying.promise.then(function (result) {
      if (!result || !result.ok) return;
      stop();
      sent = "";
      $("buy").reset();
      // The page of a paid card takes the place of the payment step, so Back does not lead into it.
      history.replaceState(null, "", "#g=" + started.token);
      show();
      window.scrollTo(0, 0);
      $("says").tabIndex = -1;
      $("says").focus({ preventScroll: true });
    });
  }
  function stop() {
    if (paying) paying.destroy();
    paying = null;
    $("paying").replaceChildren();
  }

  function wire() {
    const amounts = sells.amountsCents.map(function (cents) { return [cents, "$" + cents / 100]; }).concat([["other", "Other"]]);
    $("worth").append(...amounts.map(function (a, i) {
      const label = make("label"), input = make("input");
      input.type = "radio";
      input.name = "worth";
      input.value = a[0];
      input.defaultChecked = i === Math.min(1, amounts.length - 2);
      label.append(input, a[1]);
      return label;
    }));
    const day = $("day"), me = core.recall("me"), end = core.time.today().split("-");
    day.min = day.defaultValue = core.time.today();
    day.max = [Number(end[0]) + 1].concat(end.slice(1)).join("-").replace("-02-29", "-02-28");
    if (me) {
      $("name").value = me.name || "";
      $("email").value = me.email || "";
      $("remember").checked = true;
    }
    $("buy").addEventListener("input", function (event) { if (event.target.hasAttribute("aria-invalid")) mark(event.target.id, ""); drawCard(); });
    $("buy").addEventListener("submit", buy);
    window.addEventListener("popstate", function () { if (paying && location.hash === "#gift") { stop(); wall("buy"); $("buy-go").focus(); } });
    // The part on the page follows a new link by itself. It has done so by the time this runs.
    window.addEventListener("hashchange", function () { setTimeout(function () { stop(); show(); window.scrollTo(0, 0); }); });
  }

  document.documentElement.classList.toggle("large", parseFloat(getComputedStyle(document.documentElement).fontSize) >= 24);
  if (sells) wire();
  core.pay.resume().then(function (result) {
    if (result && result.ok && (result.kept || {}).token && result.purchase) history.replaceState(null, "", "#g=" + result.kept.token);
    show();
  });
})();
