/* The customer's side of the counter: every link in the shop's emails opens here.

     #m=   one work order: see it, move it, cancel it, put another card on it
     #in=  the emailed sign-in link, and all of a customer's orders after it
     #g=   the receipt of a gift card, for the person who bought it      #c=  the gift card itself, for the person who got it
     #p=   a pay link from the shop                                      #w=  a place on the waiting list

   The slip of a work order is this shop's own. Gift cards, pay links and the waiting list are the core's parts in this
   shop's words. */
(function () {
  "use strict";

  const core = Core.init(window.SHOP);
  const paper = window.Paper(core);
  const Kit = window.CoreKit;
  const { $, make, say, button, exact, dollars, clock, when, shortDay, dateOf, dayName, promised, field, wrongField } = paper;
  const place = $("place"), tel = { className: "keep", href: "tel:" + core.shop.phone };

  let shown = null;                 // what stands in the page: { reload(), end() }
  let panel = null;                 // the open box under a slip: { close(), busy }

  /* ---------- which link was opened ---------- */

  /* The core takes the token out of the address at once. Which link it was stays in the history entry, so a reload and
     the Back button find the same page again. */
  function currentMark() {
    const found = /^#(?:.*&)?(m|in|g|c|p|w)=/.exec(location.hash), state = history.state || {}, mark = found ? found[1] : state.mark || null;
    if (mark && mark !== state.mark) history.replaceState(Object.assign({}, state, { mark: mark }), "");
    return mark;
  }

  function show() {
    const mark = currentMark(), token = mark ? core.token(mark) : null;
    if (shown) shown.end();
    shown = null;
    panel = null;
    if (mark === "m") return showOrder(token);
    if (mark === "g") return showPart("purchase", token);
    if (mark === "c") return showPart("gift");
    if (mark === "p") return showPart("paylink");
    if (mark === "w") return showPart("wait");
    return showAccount(mark === "in" ? token : null);
  }

  function toAccount() {
    history.pushState({ mark: null }, "");
    show();
    scrollTo(0, 0);
  }

  function big(words) { return make("h1", words, { className: "big", tabIndex: -1 }); }
  function head(words) { return make("h2", words, { className: "cap" }); }
  function text(words, className) { return make("p", words, { className: className || "" }); }
  function row(nodes, className) { const box = make("div", null, { className: className || "do" }); box.append.apply(box, nodes.filter(Boolean)); return box; }
  function link(words, href, className) { return make("a", words, { href: href, className: className || "hollow" }); }
  function announce(words) { say($("speak"), ""); setTimeout(function () { say($("speak"), words); }, 60); }

  function complain(line, words) { line.hidden = !words; say(line, words || ""); }
  function errorLine() { const line = make("p", null, { className: "miss", hidden: true }); line.setAttribute("role", "alert"); return line; }

  /* "Looking it up", after a moment only: on a good connection nobody sees it. */
  function waiting(host, words) {
    const line = make("p", words, { className: "looking", hidden: true });
    host.append(line);
    const timer = setTimeout(function () { line.hidden = false; }, 250);
    return function () { clearTimeout(timer); line.remove(); };
  }

  function notReached(error, again) {
    return [text(paper.problem(error)), row([button("Try again", "hollow", again), make("a", "Call " + core.shop.phoneLabel, tel)])];
  }

  /* ---------- a slip ---------- */

  const sizeNames = { car: "car", suv: "small SUV", large: "large", oversize: "oversize" };

  function tally(booking) {
    const quote = booking.quote, table = make("table", null, { className: "tally" }), cols = make("colgroup"), body = make("tbody"), sums = make("tbody", null, { className: "tally__sum" });
    cols.append(make("col"), make("col"));
    booking.lines.forEach(function (line) {
      paper.rowsOf(line, true).forEach(function (one) { body.append(paper.sumRow(one[0], exact(one[1]))); });
    });
    (quote.discounts || []).forEach(function (one) { body.append(paper.sumRow(one.label || "Discount", exact(-one.cents))); });
    sums.append(paper.sumRow("Total", exact(quote.totalCents)));
    if (quote.giftCents) sums.append(paper.sumRow("Gift card", exact(-quote.giftCents)));
    if (booking.paid) sums.append(paper.sumRow("Paid", exact(booking.paid)));
    if (["pending", "confirmed", "arrived"].indexOf(booking.status) !== -1) sums.append(paper.sumRow("Due at pickup", exact(booking.due)));
    table.append(cols, body, sums);
    return table;
  }

  /* booking as the core shows it. more: { receipts, stamp, photos } */
  function slip(booking, more) {
    const sheet = make("article", null, { className: "slip" }), top = make("div", null, { className: "slip__top" }), number = make("p", null, { className: "copy__no" });
    number.append(make("span", "Work order", { className: "lab" }), make("span", "No. " + booking.ref, { className: "no" }));
    top.append(number, more.stamp || paper.stampFor(booking));
    sheet.append(top, paper.dates(booking.start, booking.end));
    const car = booking.vehicle;
    if (car) {
      const line = make("p", null, { className: "slip__car" });
      line.append(make("span", "Vehicle", { className: "lab" }), " ", make("span", [paper.carName(car) || sizeNames[car.size], car.plate ? "plate " + car.plate : ""].filter(Boolean).join(", "), { className: "typed" }));
      sheet.append(line);
    }
    sheet.append(tally(booking));
    (booking.visit || []).forEach(function (one) {
      const line = make("p", null, { className: "slip__note" });
      line.append(make("span", one.label, { className: "lab" }), make("span", String(one.value), { className: "typed" }));
      sheet.append(line);
    });
    const photos = (booking.photos || []).filter(function (one) { return one.url; });
    if (photos.length) {
      const strip = make("div", null, { className: "slip__photos" });
      photos.forEach(function (one) { strip.append(make("img", null, { src: one.url, alt: one.caption || one.label || "Photo of the car", loading: "lazy" })); });
      sheet.append(strip);
    }
    const money = receiptList(more.receipts || []);
    if (money) sheet.append(money);
    return sheet;
  }

  function receiptWords(one) {
    const by = one.how ? ", " + one.how.replace(/^./, function (letter) { return letter.toLowerCase(); }).replace(/^(visa|mastercard|discover|amex)/, function (name) { return name[0].toUpperCase() + name.slice(1); }) : "";
    return (one.type === "refund" ? "Refunded " : "Paid ") + exact(one.cents) + " on " + shortDay(one.at) + by + (one.tipCents ? ", with a " + exact(one.tipCents) + " tip" : "") + (one.status === "done" ? "" : ", on its way");
  }

  function receiptList(list) {
    if (!list.length) return null;
    const out = make("ul", null, { className: "slip__money" });
    list.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (one) { out.append(make("li", receiptWords(one))); });
    return out;
  }

  /* The red box for a slip whose payments are known: money that went back is said first. */
  function stampWith(booking, receipts) {
    const back = receipts.filter(function (one) { return one.type === "refund"; });
    if (back.length) return paper.stamp("Refunded", exact(back.reduce(function (sum, one) { return sum + one.cents; }, 0)) + ", " + shortDay(back[back.length - 1].at));
    const first = receipts.find(function (one) { return one.type === "payment"; });
    return paper.stampFor(booking, first ? first.at : null);
  }

  /* ---------- one work order, with what can still be changed ---------- */

  /* The box that a button under a slip opens. It has a place in the history, so Back closes it. */
  function openPanel(host, opener, title, fill) {
    if (panel) { if (panel.opener === opener) return; panel.shut(false); }
    const box = make("section", null, { className: "panel" }), name = make("h3", title, { className: "lab", tabIndex: -1 });
    box.append(name);
    const mine = panel = { opener: opener, busy: false, ends: [], shut: function (giveBack) {
      mine.ends.forEach(function (end) { end(); });
      box.remove();
      opener.setAttribute("aria-expanded", "false");
      if (panel === mine) panel = null;
      if (giveBack && opener.isConnected) opener.focus();
    }, close: function () { if ((history.state || {}).panel) history.back(); else mine.shut(true); } };
    if (!(history.state || {}).panel) history.pushState(Object.assign({}, history.state, { panel: true }), "");
    opener.setAttribute("aria-expanded", "true");
    host.replaceChildren(box);
    fill(box, mine);
    name.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest", behavior: Kit.still() ? "auto" : "smooth" });
  }

  /* Something was done: the box goes, and its entry in the history stays behind for the next one. */
  function donePanel() {
    if (!panel) return;
    panel.shut(false);
    history.replaceState(Object.assign({}, history.state, { panel: false }), "");
  }

  /* One order from its token, in `host`. more: { receipts } where the account knows them. */
  function order(host, token, more) {
    let news = null, isNew = false, stamp = null, dead = false;
    load(true);
    return { reload: function () { return panel ? null : load(false); }, end: function () { dead = true; } };

    async function load(isFirst) {
      const found = isFirst ? waiting(host, "Looking up your work order") : null;
      const answer = await core.manage.get(token);
      if (found) found();
      if (dead || (panel && !isFirst)) return;
      if (!answer.ok) return refused(answer.error);
      draw(answer);
    }

    function refused(error) {
      const lost = ["not_found", "expired", "bad_request", "sign_in"].indexOf(error.code) !== -1;
      host.replaceChildren.apply(host, lost
        ? [text("This link doesn’t work any more. Type your email and we’ll send you a new one."), row([button("Get a new link", "ink", toAccount), make("a", "Call " + core.shop.phoneLabel, tel)])]
        : notReached(error, function () { host.replaceChildren(); return load(true); }));
    }

    function draw(answer) {
      const booking = answer.booking, may = answer.can, open = booking.status === "confirmed" && booking.start > core.time.now();
      const under = make("div", null, { className: "under" }), line = make("p", null, { className: "news", hidden: !news }), acts = row([]);
      if (news) say(line, news);
      line.setAttribute("role", "status");
      if (may.move) acts.append(opener("Move it", under, function (box, mine) { movePanel(box, mine, booking); }, "Pick a new time"));
      if (may.cancel) acts.append(opener("Cancel it", under, function (box, mine) { cancelPanel(box, mine, booking, answer.cancelOutcome); }, "Cancel No. " + booking.ref + "?"));
      if (may.card) acts.append(opener("Use another card", under, cardPanel, "Another card for this order"));
      if (open) acts.append(make("a", "Add to calendar", { className: "hollow", href: core.ics(booking), download: "work-order-" + booking.ref + ".ics" }));
      const sheet = slip(booking, { receipts: more.receipts, stamp: stamp || (more.receipts ? stampWith(booking, more.receipts) : null) });
      host.replaceChildren.apply(host, [line, sheet].concat(stateWords(booking, may, open), acts.childNodes.length ? [acts] : [], [under]));
      if (isNew) { isNew = false; line.tabIndex = -1; line.focus({ preventScroll: true }); if (line.getBoundingClientRect().top < 0) line.scrollIntoView({ block: "start" }); }
    }

    function stateWords(booking, may, open) {
      const call = function (words) { const line = text(words + " "); line.append(make("a", "Call " + core.shop.phoneLabel, tel), "."); return [line]; };
      if (booking.status === "pending") return [text("The card step isn’t finished, so this time is only kept for a few minutes.")];
      if (booking.status === "expired") return [text("The card step wasn’t finished in time. Nothing was booked and nothing was charged.")];
      if (booking.status === "no_show") return call("This one is marked as missed. If that’s wrong, tell us.");
      if (booking.status === "arrived") return [text("We have the car. We email you when it’s done.")];
      if (booking.status === "cancelled" || !open) return [];
      if (may.move) return [];
      return call(booking.start - core.time.now() < 24 * 60 * paper.MINUTE ? "Drop-off is inside 24 hours, so it can’t be moved here." : "It can’t be moved here again.");
    }

    function opener(words, under, fill, title) {
      const node = make("button", words, { type: "button", className: "hollow" });
      node.setAttribute("aria-expanded", "false");
      node.addEventListener("click", function () { openPanel(under, node, title, fill); });
      return node;
    }

    function finish(words) {
      donePanel();
      news = words;
      isNew = true;
      return load(false);
    }

    /* ---- move ---- */

    function movePanel(box, mine, booking) {
      const line = errorLine(), days = make("div"), ask = make("div", null, { className: "ask", hidden: true });
      const lines = booking.lines.map(function (one) {
        const variants = {};
        one.variants.forEach(function (v) { variants[v.id] = v.choice; });
        return { id: one.id, qty: one.qty, options: one.options.map(function (o) { return o.id; }), variants: variants };
      });
      box.append(text("Now " + when(booking.start) + ". The job and the price stay the same."), line, days, ask, row([button("Keep it as it is", "link", mine.close)]));
      const times = core.parts.times(days, { lines: lines, moving: token }, {
        heading: false, short: true, level: 3, without: booking.start, text: { free: "", loading: "Reading the diary", morning: "In the morning", afternoon: "In the afternoon" },
        onPick: function (slot) { confirmMove(slot); }
      });
      mine.ends.push(times.destroy);

      function confirmMove(slot) {
        complain(line, "");
        ask.hidden = false;
        const yes = button("Move it", "ink", async function () {
          mine.busy = true;
          const answer = await core.manage.move(token, { start: slot.start, resourceId: slot.resourceId });
          mine.busy = false;
          if (answer.ok) return finish("Moved to " + when(answer.booking.start) + ". Ready by " + clock(promised(answer.booking.end)) + ".");
          ask.hidden = true;
          complain(line, answer.error.code === "slot_taken" ? "Someone just took " + clock(slot.start) + ". Pick another time." : paper.problem(answer.error));
          line.scrollIntoView({ block: "center" });
          return times.refresh();
        });
        ask.replaceChildren(paper.dates(slot.start, slot.end), row([yes]));
        ask.scrollIntoView({ block: "nearest", behavior: Kit.still() ? "auto" : "smooth" });
        yes.focus({ preventScroll: true });
      }
    }

    /* ---- cancel ---- */

    /* What happens to the money, before anything is done. `done` says it afterwards. */
    function outcomeWords(out) {
      if (!out) return "";
      const words = [];
      if (out.fromDepositCents) words.push("It’s inside 24 hours, so the " + dollars(out.fromDepositCents) + " deposit stays with the shop.");
      if (out.fromGiftCents) words.push("It’s inside 24 hours, so " + dollars(out.fromGiftCents) + " of the gift card stays with the shop.");
      if (out.chargeCents) words.push("It’s inside 24 hours, so " + dollars(out.chargeCents) + " is charged to the card on file.");
      if (out.refundCents) words.push("Your " + dollars(out.refundCents) + " goes back to your card. Banks usually take 5 to 10 days to show it.");
      if (out.returnGiftCents) words.push(dollars(out.returnGiftCents) + " goes back on the gift card.");
      return words.join(" ") || "It’s free to cancel. Nothing is charged.";
    }

    function cancelPanel(box, mine, booking, out) {
      const line = errorLine();
      const yes = button("Cancel it", "ink", async function () {
        mine.busy = true;
        complain(line, "");
        const answer = await core.manage.cancel(token);
        mine.busy = false;
        if (!answer.ok) return complain(line, paper.problem(answer.error));
        const real = answer.outcome || out;
        const kept = real ? (real.fromDepositCents || 0) + (real.fromGiftCents || 0) : 0;
        if (kept) stamp = paper.stamp("Canceled", exact(kept) + " kept");
        else if (real && real.chargeCents) stamp = paper.stamp("Canceled", exact(real.chargeCents) + " fee");
        else if (real && real.refundCents) stamp = paper.stamp("Refunded", exact(real.refundCents) + ", " + shortDay(core.time.now()));
        return finish("No. " + booking.ref + " is canceled. " + outcomeWords(real));
      });
      box.append(text(outcomeWords(out)), line, row([yes, button("Keep it", "hollow", mine.close)]));
    }

    /* ---- another card ---- */

    function cardPanel(box, mine) {
      const step = make("div"), line = errorLine(), acts = row([]);
      const gone = waiting(step, "One moment");
      box.append(step, line, acts);
      acts.append(button("Keep the card you gave us", "link", mine.close));
      mine.ends.push(function () { core.pay.unmount(); });
      core.manage.card(token).then(function (answer) {
        gone();
        if (panel !== mine) return undefined;
        if (!answer.ok) return complain(line, paper.problem(answer.error));
        return paper.step(step, answer.payment, { what: "card", token: token }).then(function (ready) {
          if (panel !== mine) return;
          if (!ready.ok) return complain(line, ready.error.message);
          acts.prepend(button(core.mode === "demo" ? "Finish (preview, no charge)" : "Save this card", "ink", async function () {
            complain(line, "");
            mine.busy = true;
            const done = await core.pay.confirm();
            mine.busy = false;
            if (!done.ok) return complain(line, done.error.code === "payment_failed" ? "Your bank said no to that card. The card you gave us before stays on this order." : paper.payWords(done.error));
            return finish("Your new card is on this order.");
          }));
        });
      });
    }
  }

  function showOrder(token) {
    const host = make("div", null, { className: "one" }), title = big("Your work order");
    place.replaceChildren(title, host, row([button("See all your work orders", "link", toAccount)]));
    shown = order(host, token, {});
  }

  /* ---------- all of a customer's orders ---------- */

  function showAccount(token) {
    let dead = false, live = [];
    shown = { reload: function () { if (!panel && !dead && !place.contains(document.activeElement)) load(); }, end: function () { dead = true; live.forEach(function (one) { one.end(); }); } };
    if (token) return enter(token);
    if (core.account.signedIn()) return load();
    return signIn();

    async function enter(key) {
      place.replaceChildren(big("Your work orders"));
      const gone = waiting(place, "Opening your work orders");
      const answer = await core.account.open(key);
      gone();
      if (dead) return undefined;
      history.replaceState(Object.assign({}, history.state, { mark: null }), "");
      if (answer.ok) return load();
      if (answer.error.code === "server" || navigator.onLine === false) return place.append.apply(place, notReached(answer.error, function () { return enter(key); }));
      return signIn("This link has run out. Get a new one below.");
    }

    function signIn(words) {
      const form = make("form", null, { className: "ask-email", noValidate: true }), line = errorLine(), answer = make("div", null, { className: "sent" });
      const fields = make("div", null, { className: "fields" }), send = make("button", "Email me a link", { type: "submit", className: "ink" });
      fields.append(field("email", "Email", { type: "email", autocomplete: "email", inputMode: "email", enterKeyHint: "send" }, "w12"));
      form.append(fields, line, send);
      if (words) complain(line, words);
      place.replaceChildren(big("Your work orders"), text("Type your email and we’ll send you a link to them. There is no password.", "lead"), form, answer);
      form.addEventListener("input", function () { wrongField("email", ""); });
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const email = $("f-email").value.trim();
        complain(line, "");
        if (!paper.isEmail(email)) { wrongField("email", email ? "That email looks incomplete." : "We need an email to send the link to."); $("f-email").focus(); return; }
        paper.working(send, async function () {
          const sent = await core.account.link(email);
          if (dead) return;
          if (!sent.ok) { complain(line, paper.problem(sent.error)); return; }
          const note = text("Check your email. The link works once and for 15 minutes.", "news");
          note.tabIndex = -1;
          answer.replaceChildren(note);
          if (sent.demoLink) answer.append(text("In the real one this comes by email. Open it here."), row([link("Open the link", sent.demoLink, "hollow")]));
          else if (core.mode === "demo") answer.append(text("This is a demo, and nobody has booked here with that email yet. Write up a car first, then use the same email."));
          note.focus({ preventScroll: true });
          answer.scrollIntoView({ block: "nearest" });
        });
      });
    }

    async function load() {
      const gone = place.querySelector(".orders") ? null : waiting(place, "Opening your work orders");
      const me = await core.account.me();
      if (gone) gone();
      if (dead || panel) return undefined;
      if (me.ok) return draw(me);
      if (me.error.code === "sign_in") return signIn("You were signed out because it has been a while. Get a new link below.");
      return place.replaceChildren.apply(place, [big("Your work orders")].concat(notReached(me.error, load)));
    }

    function draw(me) {
      live.forEach(function (one) { one.end(); });
      live = [];
      const paidFor = function (one) { return me.receipts.filter(function (receipt) { return receipt.bookingId === one.id; }); };
      // An order that was let go at the card step never was one: nothing was paid and nothing was done.
      const past = me.past.filter(function (one) { return one.status !== "cancelled" || one.paid || paidFor(one).length; });
      const all = make("div", null, { className: "orders" }), side = make("div", null, { className: "orders__side" }), main = make("div", null, { className: "orders__main" });
      if (!me.upcoming.length && !past.length) main.append(text("No work orders yet under this email.", "lead"), row([link("Write up a car", "index.html", "ink")]));
      if (me.upcoming.length) {
        main.append(head(me.upcoming.length === 1 ? "Next in the shop" : "Coming up"));
        me.upcoming.forEach(function (one) {
          const host = make("div", null, { className: "one" });
          main.append(host);
          live.push(order(host, one.token, { receipts: paidFor(one) }));
        });
      }
      if (past.length) main.append(head("Earlier orders"), pastList(past, paidFor));
      side.append.apply(side, [].concat(details(me), cars(me), cards(me), giftCards(me)));
      all.append(main, side);
      place.replaceChildren(big("Your work orders"), all);
    }

    /* ---- past orders ---- */

    function pastList(list, paidFor) {
      const out = make("ul", null, { className: "past" });
      list.forEach(function (one) {
        const item = make("li"), open = make("button", null, { type: "button", className: "past__row" }), host = make("div");
        const no = make("span", "No. " + one.ref, { className: "no" }), what = make("span", one.lines.map(function (line) { return line.name; }).join(", ") + (paper.carName(one.vehicle) ? ", " + paper.carName(one.vehicle) : ""), { className: "past__what" });
        open.append(make("span", shortDay(one.start) + ", " + core.time.parts(one.start).date.slice(0, 4), { className: "typed" }), no, what, make("span", exact(one.quote.totalCents), { className: "typed past__sum" }));
        open.setAttribute("aria-expanded", "false");
        open.addEventListener("click", function () {
          const isOpen = open.getAttribute("aria-expanded") === "true";
          Kit.swap(function () {
            open.setAttribute("aria-expanded", String(!isOpen));
            if (isOpen) return host.replaceChildren();
            const sheet = slip(one, { receipts: paidFor(one), stamp: stampWith(one, paidFor(one)) });
            sheet.append(again(one));
            return host.replaceChildren(sheet);
          }, [["order-no", function () { return isOpen ? host.querySelector(".no") : no; }, function () { return isOpen ? no : host.querySelector(".no"); }]]);
        });
        item.append(open, host);
        out.append(item);
      });
      return out;
    }

    function again(one) {
      const line = errorLine(), box = make("div", null, { className: "slip__again" });
      box.append(button("Same again", "ink", async function () {
        const answer = await core.account.again(one.id);
        if (!answer.ok) return complain(line, paper.problem(answer.error));
        if (!answer.lines.length) return complain(line, answer.message);
        toOrder(answer.lines[0], { message: answer.message });
        return undefined;
      }), line);
      return box;
    }

    /* ---- what the shop keeps ---- */

    function details(me) {
      const form = make("form", null, { noValidate: true }), fields = make("div", null, { className: "fields" }), line = make("p", null, { className: "news", hidden: true });
      fields.append(field("name", "Name", { value: me.client.name || "", autocomplete: "name", autocapitalize: "words", maxLength: 80 }, "w12"),
        field("phone", "Mobile", { type: "tel", value: me.client.phone || "", autocomplete: "tel", inputMode: "tel", maxLength: 30 }, "w12"));
      const save = make("button", "Save", { type: "submit", className: "hollow" });
      const out = button("Sign out", "link", async function () { await core.account.out(); show(); scrollTo(0, 0); });
      form.append(fields, line, row([save, out]));
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        ["name", "phone"].forEach(function (name) { wrongField(name, ""); });
        const name = $("f-name").value.trim(), phone = $("f-phone").value.trim(), digits = phone.replace(/\D/g, "").length;
        if (!name) { wrongField("name", "We need a name."); return $("f-name").focus(); }
        if (phone && digits < 10) { wrongField("phone", "That number looks short."); return $("f-phone").focus(); }
        return paper.working(save, async function () {
          const answer = await core.account.save({ name: name, phone: phone || null });
          line.hidden = false;
          say(line, answer.ok ? "Saved." : paper.problem(answer.error));
          announce(line.textContent);
        });
      });
      return [head("You"), text(me.client.email || "", "typed who"), form];
    }

    /* A list with a "Take it off" that asks once more. */
    function keptList(rows, empty) {
      if (!rows.length) return text(empty);
      const list = make("ul", null, { className: "kept" });
      rows.forEach(function (one) {
        const item = make("li"), line = errorLine(), acts = row([]);
        const off = make("button", "Remove", { type: "button", className: "link" });
        const plain = function () { acts.replaceChildren(off); };
        off.setAttribute("aria-label", "Remove " + one.words);
        off.addEventListener("click", function () {
          const yes = button("Yes, remove it", "hollow", async function () {
            const answer = await one.remove();
            if (!answer.ok) return complain(line, paper.problem(answer.error));
            document.activeElement.blur();
            announce("Removed.");
            return load();
          });
          acts.replaceChildren(yes, button("Keep it", "link", function () { plain(); off.focus(); }));
          yes.focus();
        });
        plain();
        item.append(make("span", one.words, { className: "typed" }), acts, line);
        list.append(item);
      });
      return list;
    }

    function cars(me) {
      if (!me.vehicles.length) return [];
      return [head("Your cars"), keptList(me.vehicles.map(function (car) {
        return { words: [paper.carName(car) || sizeNames[car.size] || "Car", car.plate].filter(Boolean).join(", "), remove: function () { return core.account.removeVehicle(car.id); } };
      }))];
    }

    function cards(me) {
      return [head("Cards on file"), keptList(me.cards.map(function (card) {
        const name = String(card.brand || "card");
        return {
          words: name[0].toUpperCase() + name.slice(1) + " ending in " + card.last4 + (card.expired ? ", run out" : ""),
          remove: function () { return core.account.forgetCard(card.id); }
        };
      }), "None. A card you use while you’re signed in is kept here, and you can take it off again.")];
    }

    function giftCards(me) {
      const form = make("form", null, { noValidate: true, className: "code" }), box = make("div", null, { className: "code__line" }), out = make("p", null, { className: "code__say" });
      const input = make("input", null, { id: "f-check", autocomplete: "off", autocapitalize: "characters", spellcheck: false, maxLength: 40 }), go = make("button", "Check", { type: "submit", className: "hollow" });
      out.setAttribute("role", "status");
      box.append(input, go);
      form.append(make("label", "Code on the card", { htmlFor: "f-check", className: "lab" }), box, out);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const code = input.value.trim();
        if (!code) return input.focus();
        return paper.working(go, async function () {
          const answer = await core.gift.check(code);
          out.classList.toggle("is-bad", !answer.ok);
          say(out, !answer.ok ? (answer.error.code === "gift_invalid" ? "We don’t know that code. Check the letters and try again." : paper.problem(answer.error)) : answer.balanceCents ? exact(answer.balanceCents) + " is left on it." : "There’s nothing left on it.");
        });
      });
      const bought = receiptList(me.receipts.filter(function (one) { return !one.bookingId; }));
      return [head("Gift cards"), text("See what is left on one.")].concat(form, bought ? [text("Gift cards you bought:"), bought] : []);
    }
  }

  /* Fills the form on the other page with these lines, and a time when there is one. */
  function toOrder(line, more) {
    const variants = line.variants || {}, seats = (line.options || []).map(function (id) { return /^seats?-(\d)$/.exec(id); }).find(Boolean);
    core.remember("next", {
      service: line.id, size: variants.size, inside: variants.inside || null, seats: seats ? Number(seats[1]) : 0,
      options: (line.options || []).filter(function (id) { return !/^seats?-\d$/.test(id); }), slot: more.slot || null, message: more.message || null
    });
    location.href = "index.html";
  }

  /* ---------- gift cards, pay links and the waiting list ---------- */

  const WORDS = {
    purchase: {
      title_gift: "The gift card you bought", worth: "{amount}", sent_to: "For {name}", deliver: "We email the code to them on {day}.", delivered: "The code went to {email}.",
      hint: "It ends in {hint}. Only they get the whole code.", show: "They type this code in box 5 of the work order, or show it at the counter.", balance: "{amount} is left on it", total: "Total"
    },
    gift: {
      title: "{from} got you a detail", title_plain: "Your gift card", worth: "{amount} to spend at Hilltop",
      show: "Type the code in box 5 of the work order. It pays the deposit first, then the rest at pickup. What’s left stays on the card."
    },
    paylink: { title: "To pay", thanks: "Thank you. {amount} is paid.", paid: "This is paid. Nothing more is due.", old_link: "This link is closed. Ask us for a new one.", tip: "Add a tip for the crew?", tip_line: "{percent}%, {amount}" },
    wait: {
      title: "You’re on the list", asked: "You asked for {what} on {day}.", none: "Nothing is open on {day} yet. We email you when something is.", free: "Open on {day} right now. Pick one and finish the order:",
      gone: "You’re off the list.", booked: "You’ve booked a time, so you’re off the list."
    }
  };

  function showPart(name, token) {
    const host = make("div", null, { className: "kit" }), payText = { title: "Card", title_setup: "Card", declined: "Your bank said no to that card. You haven’t been charged. Try it again or use another one." };
    place.replaceChildren(host);
    const options = Object.assign({ level: 1, text: WORDS[name], inner: { pay: { text: payText, appearance: paper.look().appearance, fonts: paper.look().fonts } } }, name === "wait" ? {
      onPick: function (slot, entry) { toOrder(entry.lines[0], { slot: { start: slot.start, end: slot.end, resourceId: slot.resourceId, label: slot.label || clock(slot.start) } }); }
    } : {});
    const part = name === "purchase" ? core.parts.purchase(host, token, options) : core.parts[name](host, options);
    if (name === "gift") place.append(row([link("Write up a car", "index.html", "ink")]));
    shown = { reload: function () { if (name === "wait" && part.refresh) part.refresh(); }, end: part.destroy };
  }

  /* ---------- the page ---------- */

  addEventListener("hashchange", function () { if (/^#(?:.*&)?(m|in|g|c|p|w)=/.test(location.hash)) { show(); scrollTo(0, 0); } });
  addEventListener("popstate", function (event) {
    const state = event.state || {};
    if (panel && !state.panel) {
      if (panel.busy) { history.pushState(Object.assign({}, state, { panel: true }), ""); return; }   // the shop is being asked: wait for its answer
      panel.shut(true);
      return;
    }
    if (!/=/.test(location.hash) && !panel) show();
  });
  addEventListener("online", function () { if (shown) shown.reload(); });

  let timer = 0;
  ["booking", "account"].forEach(function (what) {
    // Moved, refunded or booked from another place: the slip on the screen should not go on saying the old thing.
    core.on(what, function () { clearTimeout(timer); timer = setTimeout(function () { if (shown) shown.reload(); }, 300); });
  });

  // Asking for an email needs nothing from the shop's book, so it does not wait for it.
  if (!currentMark() && !core.account.signedIn()) show();
  core.ready().then(function () { return core.pay.resume(); }).then(function (back) {
    if (!shown) show();
    if (back && back.kept && back.kept.what === "card") announce(back.ok ? "Your new card is on this order." : paper.payWords(back.error));
  });
})();
