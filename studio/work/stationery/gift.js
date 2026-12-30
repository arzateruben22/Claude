/* The page a card opens.

     gift.html#c=CODE     the person it was written for: the envelope, the words, the code, "Book with it"
     gift.html#g=TOKEN    the person who bought it: who it went to and when, or the sheet to print
     gift.html#look       demo only: the card that was just written, as the person it is for would see it

   Both are drawn from plain objects by Marchbank.gift.show(card) and .bought(card), so the look can be seen without a store. */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank = root.Marchbank || {};
  const core = Marchbank.core = root.Core.init(root.SHOP);
  const $ = function (id) { return document.getElementById(id); };

  function make(tag, props) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(function (pair) {
      if (pair[0].startsWith("on")) node.addEventListener(pair[0].slice(2), pair[1]);
      else if (pair[1] !== null && pair[1] !== undefined && pair[1] !== false) node.setAttribute(pair[0], pair[1]);
    });
    node.append(...Array.prototype.slice.call(arguments, 2).flat().filter(function (kid) { return kid !== null && kid !== undefined && kid !== false; }));
    return node;
  }
  function nameOf(who) { return (who && (who.name || who)) || ""; }
  function serviceName(one) {
    if (!one) return "";
    const found = core.shop.services.find(function (s) { return s.id === (one.id || one); });
    return found ? found.name : one.name || String(one);
  }
  function papers() { return core.shop.gift.designs.map(function (one) { return one.id; }); }

  /* A name longer than a line gets smaller letters, and one longer than that gets a second line. */
  function title(text) {
    $("title").textContent = text;
    $("title").classList.toggle("is-long", text.length > 44);
  }

  /* card: what core.gift.open() answers, or the same shape made by hand. */
  function show(card) {
    const from = nameOf(card.from), to = nameOf(card.to);
    const thing = serviceName(card.service);
    const gone = card.service ? card.usesLeft === 0 || card.status === "used" : !card.balanceCents;
    document.title = from ? "A card for you from " + from : "A card for you, from Marchbank";
    title((to ? to + ", this is from " : "This is from ") + (from || "Marchbank") + ".");

    const toggle = make("button", { class: "link gift__open", type: "button", onclick: function () { envelope.toggle(); } }, "Open the envelope");
    const place = make("div", {});
    place.id = "fold"; place.className = "gift__envelope";
    $("fold").replaceWith(place);
    const envelope = Marchbank.fold(place, {
      paper: papers().includes(card.design) ? card.design : papers()[0], name: to, message: card.message, from: from, sign: card.sign,
      onChange: function (open) { toggle.textContent = open ? "Close it" : "Open the envelope"; }
    });
    toggle.textContent = envelope.isOpen() ? "Close it" : "Open the envelope";
    // The words are on the page as text from the start. The drawing is for the eyes only.
    place.setAttribute("aria-hidden", "true");
    const spoken = make("p", { class: "unseen" }, (card.message ? card.message + " " : "") + (from ? "From " + from + "." : ""));

    const code = card.shown || card.code;
    $("facts").replaceChildren(spoken,
      make("dl", { class: "facts" },
        make("div", {}, make("dt", {}, "Gift card"), make("dd", {}, card.worth || thing || core.money(card.balanceCents || 0))),
        code ? make("div", {}, make("dt", {}, "Code"), make("dd", { class: "facts__code" }, code)) : null),
      card.look ? make("p", { class: "gift__say" }, "On the live site " + to + "’s code stands here, with a button to book with it. To try that part, print a card in place of emailing it: then the code is yours.")
        : gone ? make("p", { class: "gift__gone" }, "This card has been used up." + (from ? " " + from + "’s words are still here." : ""))
        : make("a", { class: "main", href: "index.html#c=" + encodeURIComponent(code) }, "Book with it"),
      make("div", { class: "gift__links" }, toggle, make("a", { class: "link", href: gone || card.look ? "index.html#prices" : "index.html#c=" + encodeURIComponent(code) }, "See the treatments")));
    $("gift").dataset.view = "card";
    return envelope;
  }

  /* card: { to, from, message, sign, design, service, cents, how: "sent" | "later" | "print", when (ms), shown } */
  function bought(card) {
    const to = nameOf(card.to), from = nameOf(card.from), print = !!card.shown && card.how === "print";
    const worth = serviceName(card.service) || core.money(card.cents || 0);
    document.title = "The card you sent " + to;
    title(print ? "Here’s your card." : card.how === "later" ? to + "’s card is waiting." : "The card you sent " + to + ".");
    const day = card.when ? core.time.label(card.when, "date") : "";
    const place = make("div", {});
    place.id = "fold"; place.className = "gift__envelope";
    $("fold").replaceWith(place);
    place.setAttribute("aria-hidden", "true");
    if (print) place.remove();
    else Marchbank.fold(place, { paper: card.design, name: to, message: card.message, from: from, sign: card.sign });
    $("facts").replaceChildren(
      print ? make("p", { class: "gift__say" }, "Print it, fold it twice.") : null || "",
      make("dl", { class: "facts" },
        make("div", {}, make("dt", {}, "Gift card for " + to), make("dd", {}, worth)),
        print ? make("div", {}, make("dt", {}, "Code"), make("dd", { class: "facts__code" }, card.shown)) : "",
        print || !day ? "" : make("div", {}, make("dt", {}, card.how === "later" ? "Goes out" : "Went out"), make("dd", {}, day))),
      print ? make("button", { class: "main", type: "button", onclick: function () { root.print(); } }, "Print the card") : make("p", { class: "gift__say" }, card.how === "later" ? "The code goes to " + to + " only. Want something changed before then? Call us." : "The code went to " + to + " only. " + to + " can’t find it? Call us and we’ll send it again."),
      make("div", { class: "gift__links" }, make("a", { class: "link", href: "index.html" }, "Write another")));
    if (print) {
      Marchbank.sheet($("sheet-place"), Object.assign({}, card, { worth: worth, to: to, from: from, core: core }));
      $("sheet-place").hidden = false;
      $("title").after($("sheet-place"));
    }
    $("gift").dataset.view = print ? "print" : "bought";
  }

  /* Nothing to show, and what to do about it. */
  /* instead: [title, words] for a card that is not to be used, which is not a link that went wrong. */
  function lost(error, instead) {
    const code = error && error.code;
    title(instead ? instead[0] : code === "server" ? "We could not open it." : code === "rate_limited" ? "Too many tries." : error ? "We don’t know that card." : "Open the link in your email.");
    const words = instead ? instead[1] : code === "server" ? "Check your connection and try again." : code === "rate_limited" ? "Wait ten minutes, or call us and read the code out."
      : error ? "The link may have lost its end on the way. Open it from the email again, or type the code from the card." : "It brings your card to this page. Or type the code from the card.";
    $("facts").replaceChildren(make("p", { class: "gift__say" }, words),
      code === "server" ? make("button", { class: "main", type: "button", onclick: function () { root.location.reload(); } }, "Try again") : make("a", { class: "main", href: instead ? "index.html" : "index.html#use" }, instead ? "Write a card" : "Type the code"),
      make("div", { class: "gift__links" }, make("a", { class: "link", href: "tel:" + core.shop.phone }, "Call " + core.shop.phoneLabel)));
    $("fold").replaceChildren();
    $("fold").hidden = true;
    $("gift").dataset.view = "lost";
  }

  Marchbank.gift = { show: show, bought: bought, lost: lost };

  /* No email is sent in a demo, and the code of a card belongs to the person who gets it: not even its buyer is told.
     So this shows the card itself, and says in words what would stand under it. */
  function look() {
    let card = null;
    try { card = JSON.parse(root.sessionStorage.getItem(core.shop.id + ":look")); } catch (none) { /* nothing was kept */ }
    if (core.mode !== "demo" || !card) return false;
    show({ to: card.to.trim(), from: card.from.trim(), message: card.words, sign: card.sign, design: card.paper, service: card.serviceId || null, balanceCents: 1, worth: card.worth, look: true });
    return true;
  }

  // Another card's link, opened while this one is still on the screen.
  root.addEventListener("hashchange", function () { if (/^#(c|g)=/.test(root.location.hash)) root.location.reload(); });

  async function start() {
    if (root.location.hash === "#look" && look()) return;
    const code = core.token("c"), token = core.token("g");
    if (code) {
      const answer = await core.gift.open(code);
      return answer.ok ? show(answer) : lost(answer.error);
    }
    if (token) return Marchbank.openPurchase ? Marchbank.openPurchase(token) : openPurchase(token);
    if (!Marchbank.states) lost(null);
  }

  async function openPurchase(token) {
    const answer = await core.purchase.get(token);
    if (!answer.ok) return lost(answer.error);
    const off = { pending: ["This card isn’t paid for yet.", "If you just paid, your bank may still be working on it. We’ll email you when it’s done."],
      cancelled: ["This card was not bought.", "The payment wasn’t finished, and nothing was charged."],
      refunded: ["This card was given back.", "The money went back to your card, and the code doesn’t work any more."] }[answer.purchase.status];
    if (off) return lost(null, off);
    const detail = answer.purchase.detail || {}, first = (answer.vouchers || [])[0] || {};
    const own = first.code ? await core.gift.open(first.code) : null;          // a card that is printed is the buyer's to read
    const later = detail.deliverAt && detail.deliverAt > core.time.now();
    bought({ to: detail.to, from: detail.from, message: detail.message, sign: own && own.ok ? own.sign : null, design: detail.design, service: detail.serviceId || first.serviceId || null,
      cents: answer.purchase.totalCents || (answer.purchase.quote && answer.purchase.quote.totalCents), how: detail.to && detail.to.email ? (later ? "later" : "sent") : "print",
      when: first.deliveredAt || first.deliverAt || detail.deliverAt || null, shown: first.shown || null });
  }

  if (/[?&]show=/.test(root.location.search)) {
    const script = document.createElement("script");
    script.src = "states.js";
    document.head.append(script);
  } else start();
})(window);
