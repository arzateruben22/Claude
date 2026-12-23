/* La Vitrina, the front page.

   Two choices live here, each in one plain object, and everything on the page is drawn from them:
     tray   what the visitor took from the case, for today
     box    a box or a cake for another morning
   Nothing else remembers a choice, so changing one can not leave a piece of the old one behind.

   Order of this file
     1. small things     4. taking a piece     7. today's bakes, all the bread, hours
     3. the case         5. the tray           8. paying, for the tray and for the box
                         6. a box              9. what the page follows

   What the account page needs too is in bag.js. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const bag = window.Bag(core);
  const MOST_DRAWN = 16;             // more than this is said in words
  const MOST_GAPS = 6;               // on a pan with more than is drawn, this many places can stand empty
  const STALE = 2 * 60 * 60000;      // a count older than this is not called a count any more
  // For showing the rare days: ?show=empty, full, counting, offline, again, problem. In a demo only.
  const show = core.shop.demo ? new URLSearchParams(location.search).get("show") : null;

  const tray = { pieces: [], pickup: "asap" };       // pieces: ids, in the order they were taken
  const box = { id: "box-dozen", qty: 1, out: [], date: null, start: null, label: null };      // label: whose it is, once it is booked
  // The code or gift card on each of the two, and what the shop said it comes to: { print, quote }.
  const coupons = { tray: { code: "", giftCode: "", balance: 0, seen: null }, box: { code: "", giftCode: "", balance: 0, seen: null } };
  let stock = null;                  // { id: { left, soldOut, nextAt, countedAt } } once it was counted
  let isBare = false;                // every pan is empty
  const holes = {};                  // by kind, the places the visitor took from: they stay empty until one is put back
  let fresh = "";                    // the bake that has just landed

  let mode = "fill";                 // what the tray shows: "fill" the choice, "pay" its payment, "order" what was paid
  let paying = null;                 // the payment step that is open: { which: "tray" | "box", part, ... }
  let isSending = false;             // the order is on its way to the shop, so the tray holds still
  let hold = null;                   // { lines, until }: set aside for a payment that is not finished
  let placed = null;                 // the last order: { token, number, pieces, status, at }

  // ---------------------------------------------------------------- 1. small things

  const make = bag.make, button = bag.button, byId = bag.byId, money = bag.money, clock = bag.clock, piece = bag.piece, lay = bag.lay;
  const itemOf = bag.itemOf, serviceOf = bag.serviceOf, some = bag.some, pieces = bag.pieces, isEmail = bag.isEmail, hasName = bag.hasName;
  const all = function (query, from) { return Array.from((from || document).querySelectorAll(query)); };
  const quiet = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wide = window.matchMedia("(min-width: 1200px)");
  const lower = function (words) { return words.charAt(0).toLowerCase() + words.slice(1); };
  const listed = function (names) { return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]; };

  function minutesOf(time) {
    const parts = time.split(":").map(Number);
    return parts[0] * 60 + parts[1];
  }

  let saying = 0;
  function say(words) {              // one sentence for a screen reader, the last one when several come at once
    clearTimeout(saying);
    saying = setTimeout(function () { byId("say").textContent = words; }, 250);
  }

  // ---------------------------------------------------------------- 3. the case

  function taken(id) { return tray.pieces.filter(function (one) { return one === id; }).length; }
  function lines() {
    const order = [];
    tray.pieces.forEach(function (id) { if (!order.includes(id)) order.push(id); });
    return order.map(function (id) { return { id: id, qty: taken(id) }; });
  }

  function weekday() { return core.time.parts(core.time.now()).dow; }
  function sellsToday(item) { return !item.days || item.days.includes(weekday()); }
  function isOpen() { return core.open().open; }
  function isOffline() { return show === "offline" || navigator.onLine === false; }

  /* How many can still be taken. Infinity: made as it is ordered. */
  function room(id) {
    const item = itemOf(id);
    const row = stock && stock[id];
    if (!item || !row || !sellsToday(item) || !isOpen()) return 0;
    if (row.soldOut) return 0;
    return row.left === null ? Infinity : Math.max(0, row.left - taken(id));
  }

  /* The price of one now, with the last hour's price when it runs. */
  function priceNow(item) {
    const quote = isOpen() ? core.local.quote({ kind: "order", lines: [{ id: item.id, qty: 1 }] }) : null;
    return quote && quote.ok ? quote.subtotalCents - quote.discountCents : item.priceCents;
  }

  function paintPrice(node, item, isGone) {
    const now = isGone ? item.priceCents : priceNow(item);
    node.replaceChildren();
    if (now < item.priceCents) {
      const was = make("s", "was", money(item.priceCents));
      was.setAttribute("aria-label", "was " + money(item.priceCents));
      node.append(was, make("span", "now-price", money(now)));
    } else node.textContent = money(item.priceCents);
  }

  /* The next time this bread comes out today, or null. */
  function nextBake(item) {
    const row = stock && stock[item.id];
    const today = core.time.today();
    const now = core.time.now();
    if (row && row.nextAt) return core.time.parts(row.nextAt).date === today ? row.nextAt : null;
    if (!sellsToday(item)) return null;
    return (item.bakes || []).map(function (time) { return core.time.toMs(today, minutesOf(time)); })
      .filter(function (at) { return at > now; }).sort(function (a, b) { return a - b; })[0] || null;
  }

  function daysWords(days) {
    return days.length === 2 && days.includes(0) && days.includes(6) ? "Saturdays and Sundays"
      : "Only on " + listed(days.map(function (day) { return ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][day]; }));
  }

  function countWords(item, left, mine) {
    if (left === null) return mine ? mine + " on your tray" : "All day";
    const have = left > 3 ? left + " left" : left > 1 ? "last " + left : left === 1 ? "last one" : "";
    if (!mine) return have;
    if (have) return have + ", " + mine + " on your tray";
    return mine === 1 ? "the last one is on your tray" : "all " + mine + " on your tray";
  }

  /* A shelf the owner added after the page was written. */
  function shelfOf(item) {
    const known = byId("s-" + item.id);
    if (known) return known;
    const shelf = make("li", "shelf");
    shelf.id = "s-" + item.id;
    shelf.dataset.id = item.id;
    const tag = make("div", "tag"), what = make("div", "what");
    tag.append(make("h3", "", item.name), make("p", "price"));
    what.append(make("p", "desc", item.desc), make("p", "left"));
    shelf.append(tag, what, make("div", "bread"));
    byId("shelves").append(shelf);
    return shelf;
  }

  function paintShelf(item) {
    const shelf = shelfOf(item);
    const at = function (look) { return shelf.querySelector("." + look); };
    const mine = taken(item.id);
    shelf.hidden = item.hidden === true || item.sell === false;
    paintPrice(at("price"), item, stock && !room(item.id) && !mine);
    if (!stock) return;

    const row = stock[item.id] || { left: null };
    const count = row.soldOut ? 0 : row.left;
    const left = count === null ? null : Math.max(0, count - mine);
    const closed = !isOpen();
    const isGone = !closed && (!sellsToday(item) || (left === 0 && !mine));
    const bread = at("bread");
    shelf.classList.add("set");

    // the words
    let words = countWords(item, left, mine);
    if (closed) words = item.days ? daysWords(item.days) : opening(item);
    if (isGone) words = "";
    at("left").textContent = words;
    paintGone(shelf, item, isGone);

    // the bread: one for one, up to sixteen. An empty pan keeps its crumbs
    shelf.classList.toggle("is-gone", isGone);
    if (isGone) bread.replaceChildren.apply(bread, [0, 1, 2, 3].map(crumbs));
    else {
      let full = 3, gaps = 0;                       // closed, or made to order: a sample, and no count
      if (!closed && left !== null) {
        gaps = left + mine > MOST_DRAWN ? Math.min(mine, Math.max(MOST_GAPS, MOST_DRAWN - left)) : mine;
        full = Math.min(MOST_DRAWN - gaps, left);
      }
      const empty = (holes[item.id] || []).filter(function (i) { return i < full + gaps; });
      for (let i = full + gaps - 1; empty.length < gaps; i -= 1) if (!empty.includes(i)) empty.unshift(i);
      holes[item.id] = empty.slice(empty.length - gaps);
      const cells = [];
      for (let i = 0; i < full + gaps; i += 1) cells.push(holes[item.id].includes(i) ? crumbs(i) : piece(item, i));
      bread.replaceChildren.apply(bread, cells);
    }

    // the buttons
    const free = room(item.id);
    let take = at("take");
    if (free > 0 && !isOffline()) {
      if (!take) {
        take = button("take", null, function (event) { takeFrom(item.id, 1, under(event)); });
        take.addEventListener("pointermove", reach);
        take.addEventListener("pointerleave", reach);
        shelf.prepend(take);
      }
      take.setAttribute("aria-label", "Take one " + item.one + ", " + money(priceNow(item)) + ", " + words);
    } else if (take) {
      const had = document.activeElement === take;
      take.remove();
      if (had) { const back = shelf.querySelector(".back"); if (back) back.focus(); }
    }
    let extras = at("extras");
    const isBagful = item.byTheBag && free >= item.byTheBag && !isOffline();
    if (isBagful || mine) {
      if (!extras) { extras = make("div", "extras"); shelf.append(extras); }
      keep(extras, "six", isBagful, function () {
        return button("link six", "Take " + item.byTheBag, function () { takeFrom(item.id, item.byTheBag); });
      });
      keep(extras, "back", mine > 0, function () { return button("link back", "Put one back", function () { putBack(item.id); }); });
      all("button", extras).forEach(function (one) { one.setAttribute("aria-label", one.textContent + ", " + item.many); });
    } else if (extras) extras.remove();
  }

  /* What is left on the paper where a piece lay. */
  function crumbs(i) { const node = make("i", "gap"); node.style.setProperty("--v", i % 4); return node; }

  /* The piece the hand is over: the nearest one, so that two quick taps on one place take two neighbors. */
  function under(event, reachable) {
    if (!event.clientX && !event.clientY) return null;                       // the keyboard has no hand
    let best = null;
    all(".bread .pc", event.currentTarget.parentNode).forEach(function (node) {
      const box = node.getBoundingClientRect();
      const far = Math.hypot((event.clientX - box.left) / box.width - .5, (event.clientY - box.top) / box.height - .5);
      if (far < (reachable || Infinity) && (!best || far < best.far)) best = { node: node, far: far };
    });
    return best && best.node;
  }

  /* With a mouse, the piece under the tongs comes up a little. */
  function reach(event) {
    if (event.pointerType !== "mouse") return;
    const on = event.type === "pointerleave" ? null : under(event, .42);
    all(".is-under", event.currentTarget.parentNode).forEach(function (node) { if (node !== on) node.classList.remove("is-under"); });
    if (on) on.classList.add("is-under");
  }

  function keep(parent, look, wanted, build) {
    const have = parent.querySelector("." + look);
    if (wanted && !have) parent.append(build());
    if (!wanted && have) {
      const had = document.activeElement === have;
      have.remove();
      if (had) { const next = parent.querySelector("button") || parent.parentNode.querySelector(".take"); if (next) next.focus(); }
    }
  }

  /* "When does it come out", for the night: every bread says when it is on the shelf tomorrow. */
  function opening(item) {
    if (!item.bakes || !item.bakes.length) return "All day";
    const next = core.open().next;
    const first = core.time.toMs(core.time.parts(next).date, minutesOf(item.bakes[0]));
    return first <= next ? "On the shelf at " + clock(next, true) : "Out at " + clock(first, true);
  }

  /* An empty shelf says when more comes, and offers one email. The field opens in the place of the offer. */
  function paintGone(shelf, item, isGone) {
    let out = shelf.querySelector(".out");
    if (!isGone) { if (out) out.remove(); return; }
    const more = nextBake(item);
    const words = !sellsToday(item) ? daysWords(item.days) : more ? "Gone. More at " + clock(more) + "." : "Gone for today.";
    if (out) { out.querySelector(".wait-gone").textContent = words; return; }
    out = make("div", "out");
    const row = make("div", "row");
    row.append(make("p", "wait-gone", words));
    out.append(row);
    shelf.querySelector(".bread").after(out);                // it stands on the paper of the empty pan
    if (!sellsToday(item)) return;
    const offer = button("link", "Email me when they’re back", function () {
      const form = make("form"), problem = make("p", "problem");
      problem.hidden = true;
      problem.setAttribute("role", "alert");
      form.noValidate = true;
      const ask = function (what, words, type, fill) {
        const field = make("p", "field"), label = make("label", "", words), input = make("input");
        Object.assign(input, { type: type, id: "tell-" + what + item.id, autocomplete: fill, enterKeyHint: what ? "next" : "send" });
        label.htmlFor = input.id;
        field.append(label, input);
        form.append(field);
        return input;
      };
      // Who has already told the page a name is only asked for the email.
      const known = byId("tray-name").value.trim() || byId("box-name").value.trim();
      const called = known ? null : ask("name-", "First name", "text", "given-name");
      const input = ask("", "Your email", "email", "email");
      input.value = byId("tray-email").value.trim() || byId("box-email").value.trim();
      const send = make("button", "link", "Send");
      form.append(send);
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        problem.hidden = true;
        [called, input].filter(Boolean).forEach(function (one) { one.removeAttribute("aria-invalid"); });
        if (called && !hasName(called.value)) return refuse("We need a first name for the email.", called);
        if (!isEmail(input.value)) return refuse("Check the email address. It needs an @ and a dot.");
        const answer = await bag.working(send, function () { return core.stockWait(item.id, { name: known || called.value.trim(), email: input.value.trim() }); });
        if (!answer) return;
        if (!answer.ok) return refuse(bag.sentence(answer.error));
        const done = make("p", "", "We’ll email you once, when the " + item.many + " are out.");
        done.tabIndex = -1;
        done.style.padding = "4px 0 6px";
        form.replaceWith(done);
        problem.remove();
        done.focus({ preventScroll: true });
      });
      function refuse(words, where) {
        problem.textContent = words;
        problem.hidden = false;
        (where || input).setAttribute("aria-invalid", "true");
        (where || input).focus();
      }
      offer.remove();
      out.append(form, problem);
      (called || input).focus();
    });
    offer.setAttribute("aria-label", "Email me when the " + item.many + " are back");
    row.append(offer);
  }

  function paintCase() {
    core.shop.items.forEach(paintShelf);
    const items = core.shop.items.filter(function (item) { return !item.hidden; });
    const counted = stock ? items.filter(function (item) { return stock[item.id] && stock[item.id].left !== null; }) : [];
    isBare = isOpen() && counted.length > 0 && !tray.pieces.length && counted.every(function (item) { return stock[item.id].soldOut || !stock[item.id].left; });
    byId("shelves").hidden = isBare;
    byId("allgone").hidden = !isBare;
    paintCount();
    if (isBare) {
      byId("allgone").textContent = "The case is empty. We bake again at " + clock(firstBakeAfter(core.time.now()), false) + ".";
      byId("case").after(byId("morning"));
    } else byId("day").after(byId("morning"));
  }

  function firstBakeAfter(now) {
    const times = core.shop.items.reduce(function (every, item) { return every.concat(item.bakes || []); }, []).map(minutesOf).sort(function (a, b) { return a - b; });
    for (let ahead = 0; ahead < 8; ahead += 1) {
      const date = core.time.addDays(core.time.today(), ahead);
      const next = times.map(function (time) { return core.time.toMs(date, time); }).find(function (at) { return at > now; });
      if (next && !(core.shop.closed || []).includes(date)) return next;
    }
    return now;
  }

  /* One line under the heading: when it was counted, and what comes next. */
  function paintCount() {
    const line = byId("count");
    const title = byId("case-title");
    const state = core.open();
    line.replaceChildren();
    if (!state.open) {
      const day = core.time.parts(state.next).date;
      const isTomorrow = day === core.time.addDays(core.time.today(), 1);
      const when = clock(state.next, true);
      const at = day === core.time.today() ? when : isTomorrow ? when + " tomorrow" : when + " on " + core.time.label(state.next, "day");
      title.textContent = "In the case at " + (isTomorrow ? when.replace(/ [AP]M$/, "") + " tomorrow" : at);
      const pick = make("a", "", "Pick a morning");
      pick.href = "#morning";
      line.append("We’re closed until " + (isTomorrow ? when : at) + ". You can order a box for another morning. ", pick);
      return;
    }
    title.textContent = "In the case right now";
    const last = priceNow({ id: core.shop.items[0].id, priceCents: core.shop.items[0].priceCents }) < core.shop.items[0].priceCents;
    if (!stock) { line.textContent = "Counting."; return; }
    if (last) {
      const deal = core.shop.deals.find(function (one) { return one.percent; });
      line.append(make("b", "", "Last hour. Everything left is " + deal.percent + " percent off."));
      return;
    }
    if (fresh) { line.append(make("b", "", fresh + " just came out.")); return; }
    const seen = Object.keys(stock).map(function (id) { return stock[id].countedAt; }).filter(Boolean);
    const counted = seen.length ? Math.min.apply(null, seen) : null;
    if (counted && core.time.now() - counted > STALE) {
      line.textContent = "Last counted at " + clock(counted) + ". Call if you’re coming for one thing.";
      return;
    }
    if (counted) line.append("Counted at " + clock(counted) + ". ");
    if (isBare) return;
    const next = core.shop.items.map(function (item) { return { item: item, at: nextBake(item) }; })
      .filter(function (one) { return one.at; }).sort(function (a, b) { return a.at - b.at; })[0];
    line.append(next ? make("b", "", next.item.bakeName + " come out at " + clock(next.at) + ".") : "That was the last bake today.");
  }

  // ---------------------------------------------------------------- 4. taking a piece

  const flying = [];

  /* The choice changes at once. The flight is only on top of it, and can be cut short at any moment.
     node: the piece itself, when one was pointed at. Otherwise the last ones go. */
  function takeFrom(id, howMany, node) {
    if (isSending) return;
    toTheTray();
    const item = itemOf(id);
    const limit = core.shop.order.maxQty;
    if (tray.pieces.length + howMany > limit) {
      note("That’s more than one bag can hold. For over " + limit + " pieces, order boxes for another morning.", "Pick a morning", function () {
        closeTray();
        byId("morning").scrollIntoView();
      });
      return;
    }
    if (room(id) < howMany) return;
    const shelf = byId("s-" + id);
    const lying = all(".bread .pc", shelf);
    const gone = node && howMany === 1 ? [node] : lying.slice(room(id) === Infinity ? -1 : -howMany).reverse();
    const from = gone.slice(0, 3).map(spot);
    if (room(id) !== Infinity) {
      const places = Array.from(shelf.querySelector(".bread").children);
      holes[id] = (holes[id] || []).concat(gone.map(function (one) { return places.indexOf(one); }));
    }
    for (let i = 0; i < howMany; i += 1) tray.pieces.push(id);
    note("");
    paintShelf(item);
    paintTray();
    const landed = landing().slice(-Math.min(howMany, 3));
    from.forEach(function (one, i) { fly(one, landed[landed.length - 1 - i] || byId("strip-words"), i * 45); });
    const now = countWords(item, room(id) === Infinity ? null : room(id), 0);
    say("Took " + (howMany === 1 ? "one " + item.one : some(howMany, item)) + ". " + (now === "All day" ? "" : (now || "None left") + ". ") + "Tray: " + pieces(tray.pieces.length) + ", " + money(total()) + ".");
  }

  function putBack(id) {
    if (isSending) return;
    toTheTray();
    const at = tray.pieces.lastIndexOf(id);
    if (at < 0) return;
    const item = itemOf(id);
    const seen = landing(), on = seen[at - tray.pieces.length + seen.length];
    const from = on ? spot(on) : null;
    const place = (holes[id] || []).pop();
    tray.pieces.splice(at, 1);
    note("");
    paintShelf(item);
    paintTray();
    const home = byId("s-" + id).querySelector(".bread").children[place] || all(".bread .pc", byId("s-" + id)).pop();
    if (from && home && !byId("sheet").open) fly(from, home, 0);
    say("Put one " + item.one + " back. Tray: " + pieces(tray.pieces.length) + ", " + money(total()) + ".");
  }

  /* The pieces as they lie on the tray that is in sight now. */
  function landing() { return all(".pc", byId(wide.matches || byId("sheet").open ? "on-tray" : "strip-pieces")); }

  /* The number a piece on the tray had on its pan: the last one taken left the last hole. */
  function sameLook(i) {
    const id = tray.pieces[i], from = holes[id] || [];
    const later = tray.pieces.slice(i + 1).filter(function (one) { return one === id; }).length;
    const at = from[from.length - 1 - later];
    return at === undefined ? i : at;
  }

  /* Where a piece lies. The box around a turned piece is bigger than the piece, so its own width counts. */
  function spot(node) {
    const box = node.getBoundingClientRect();
    return { look: (node.className.match(/k\d+/) || [""])[0], v: node.style.getPropertyValue("--v"), size: node.offsetWidth, turn: parseFloat(getComputedStyle(node).rotate) || 0,
      x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  function fly(from, target, wait) {
    if (quiet.matches || !target || !document.body.animate || !from.size || byId("sheet").open) return;
    if (from.y < 0 || from.y > window.innerHeight) return;
    while (flying.length > 2) flying[0]();
    const to = spot(target);
    if (!to.size || to.y < 0 || to.y > window.innerHeight + 40) return;
    const isPiece = target.classList.contains("pc") || target.classList.contains("gap");
    const body = make("i", "pc fly " + from.look);
    body.style.cssText = "--v:" + from.v + ";width:" + from.size + "px;left:" + (from.x - from.size / 2) + "px;top:" + (from.y - from.size / 2) + "px";
    document.body.append(body);
    if (isPiece) target.classList.add("landing");
    const x = to.x - from.x, y = to.y - from.y;
    const move = body.animate([
      { transform: "rotate(" + from.turn + "deg)", easing: "cubic-bezier(.3, 0, .6, 1)" },
      { transform: "translate(" + x * .05 + "px," + (y * .02 - 24) + "px) rotate(" + (from.turn + 5) + "deg) scale(1.1)", offset: .3, easing: "cubic-bezier(.45, 0, .3, 1)" },
      { transform: "translate(" + x + "px," + y + "px) rotate(" + (isPiece ? to.turn : 12) + "deg) scale(" + (isPiece ? to.size : 30) / from.size + ")", opacity: isPiece ? 1 : 0 }
    ], { duration: 280, delay: wait, fill: "both" });
    function land() {
      const at = flying.indexOf(land);
      if (at < 0) return;
      flying.splice(at, 1);
      move.cancel();
      body.remove();
      target.classList.remove("landing");
      const next = target.previousElementSibling;
      if (isPiece && next && next.classList.contains("pc") && next.animate) {      // it settles against its neighbour
        next.animate([{ transform: "translateX(-4px)" }, { transform: "none" }], { duration: 140, easing: "ease-out" });
      }
    }
    flying.push(land);
    move.onfinish = land;
  }

  function landAll() { flying.slice().forEach(function (land) { land(); }); }

  // ---------------------------------------------------------------- 5. the tray

  /* What is asked for: "tray" or "box". */
  function request(which) {
    const mine = coupons[which];
    const asked = which === "tray" ? { kind: "order", lines: lines() } : { kind: "booking", lines: boxLines() };
    if (which === "box" && box.start) asked.slot = { start: box.start };
    if (mine.code) asked.code = mine.code;
    if (mine.giftCode) asked.giftCode = mine.giftCode;
    return asked;
  }

  /* The total in the same frame. With a code or a gift card the shop has the last word: its answer is used as soon as it
     is there, and until then the page does the sum itself. */
  function quoteFor(which) {
    const asked = request(which);
    const mine = coupons[which];
    const print = JSON.stringify(asked);
    if (mine.seen && mine.seen.print === print) return mine.seen.quote;
    if (mine.code || mine.giftCode) askShop(which, asked, print);
    delete asked.giftCode;
    let quote = core.local.quote(asked);
    if (!quote.ok) { delete asked.code; quote = core.local.quote(asked); }       // a code that no longer fits must not take the total away
    if (!quote.ok || !mine.giftCode) return quote;
    const gift = Math.min(mine.balance, quote.dueNowCents);
    return Object.assign({}, quote, { giftCents: gift, dueNowCents: quote.dueNowCents - gift });
  }

  let asking = "";
  async function askShop(which, asked, print) {
    if (asking === print) return;
    asking = print;
    const answer = await core.quote(JSON.parse(print));
    if (asking === print) asking = "";
    if (JSON.stringify(request(which)) !== print) return;
    if (answer.ok) coupons[which].seen = { print: print, quote: answer };
    else if (/^(code|gift)_/.test(answer.error.code)) {      // it was good a moment ago, for more bread
      dropCoupon(which);
      byId(which + "-code-note").textContent = answer.error.message;
    } else return;
    repaint(which);
  }

  function repaint(which) { if (which === "tray") paintTray(); else paintBoxSum(); }

  function dropCoupon(which) { coupons[which] = { code: "", giftCode: "", balance: 0, seen: null }; }

  function quoteNow() { return tray.pieces.length ? quoteFor("tray") : null; }

  function total() {
    const quote = quoteNow();
    return quote && quote.ok ? quote.dueNowCents : 0;
  }

  function paintTray() {
    landAll();
    const isPlaced = mode === "order" && !tray.pieces.length;
    const isBagged = isPlaced && !["", "cancelled", "expired", "pending"].includes(placed.status);        // what is paid is in a bag, and what is not is back in the case
    const lying = isPlaced ? (isBagged ? placed.pieces : []) : tray.pieces;
    const n = tray.pieces.length;
    const quote = quoteNow();
    const strip = byId("strip");
    const words = byId("strip-words");
    if (stock) core.remember("tray", tray.pieces);         // not before the last visit's tray is back

    // closed: the strip along the bottom of a phone
    const before = Math.max(0, lying.length - 4);
    lay(byId("strip-pieces"), lying.slice(-4), false, isPlaced ? null : function (i) { return sameLook(i + before); });
    strip.classList.toggle("is-empty", !lying.length);
    strip.classList.toggle("is-bagged", isBagged);
    words.replaceChildren();
    if (isPlaced) words.append(make("b", "", placed.number ? "Order " + placed.number : "Your order"), placedWords());
    else if (isOffline()) words.textContent = "You’re offline. You can’t order yet.";
    else if (!n) words.textContent = isBare ? "Nothing to take right now." : isOpen() ? "Your tray is empty. Tap a shelf." : "The case opens at " + clock(core.open().next, true) + ".";
    else words.append(make("b", "", money(quote.dueNowCents)), "Pay for " + n);
    strip.setAttribute("aria-label", isPlaced ? words.firstChild.textContent + ". " + placedWords() + ". Open it" : n ? "Your tray: " + pieces(n) + ", " + money(quote.dueNowCents) + ". Open it to pay" : words.textContent);

    // open: the sheet, or the side of a wide page
    const big = byId("on-tray");
    const m = lying.length;
    lay(big, lying, true, isPlaced ? null : sameLook);
    byId("tray").classList.toggle("has-bread", m > 0);
    byId("tray").classList.toggle("is-bagged", isBagged);
    byId("sack").hidden = !isBagged;
    if (isBagged) bag.sack(byId("sack"), [placed.name || "Your bag", placed.number ? "Order " + placed.number : ""]);
    byId("tray").dataset.mode = mode;
    byId("tray-none").hidden = m > 0 || mode === "order";
    byId("tray-none").textContent = isBare ? "Nothing to take right now." : isOpen() ? "Your tray is empty. Tap a shelf." : "We’re closed. The case opens at " + clock(core.open().next, true) + ".";
    byId("tray-form").hidden = n === 0 || mode !== "fill";
    byId("tray-step").hidden = mode === "fill";
    byId("tray-title").classList.toggle("unseen", mode === "order");
    byId("tray-close").textContent = mode === "pay" ? "Back to your tray" : mode === "order" && wide.matches ? "Start another tray" : "Back to the case";
    byId("tray-last").hidden = !placed || mode !== "fill";
    if (placed) byId("tray-last").textContent = "See order " + (placed.number || "") + " again";
    if (n && mode === "fill") { paintLines(quote); paintSums(quote); }
    if (mode === "fill" && (wide.matches || byId("sheet").open)) refreshTimes();
  }

  function paintLines(quote) {
    const list = byId("tray-lines");
    const wanted = lines();
    all("li", list).forEach(function (row) { if (!taken(row.dataset.id)) row.remove(); });
    wanted.forEach(function (line, i) {
      const item = itemOf(line.id);
      let row = all("li", list).find(function (one) { return one.dataset.id === line.id; });
      if (!row) {
        row = make("li");
        row.dataset.id = line.id;
        const step = make("div", "step");
        const input = make("input");
        input.type = "text";
        input.inputMode = "numeric";
        input.autocomplete = "off";
        input.setAttribute("aria-label", "How many " + item.many);
        input.addEventListener("focus", function () { input.select(); });
        input.addEventListener("change", function () { setTaken(line.id, Number(input.value)); });
        const less = button("less", "\u2212", function () { setTaken(line.id, taken(line.id) - 1); });
        const more = button("more", "+", function () { setTaken(line.id, taken(line.id) + 1); });
        less.setAttribute("aria-label", "One " + item.one + " less");
        more.setAttribute("aria-label", "One " + item.one + " more");
        step.append(less, input, more);
        row.append(make("p", "what-is", item.name), step, make("p", "price"));
        list.append(row);
      }
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] || null);
      row.querySelector("input").value = line.qty;
      rest(row.querySelector(".more"), room(line.id) < 1);
      const priced = quote.lines.find(function (one) { return one.id === line.id; });
      row.querySelector(".price").textContent = money(priced ? priced.totalCents : 0);
    });
  }

  /* At its end a plus or minus rests but keeps the focus: a disabled button would drop it. */
  function rest(node, isDone) {
    if (isDone) node.setAttribute("aria-disabled", "true"); else node.removeAttribute("aria-disabled");
  }

  function setTaken(id, wanted) {
    if (isSending) return paintLines(quoteNow());
    const have = taken(id);
    const goal = Number.isFinite(wanted) ? Math.max(0, Math.min(Math.round(wanted), have + room(id))) : have;
    if (goal < wanted) say("There are no more than " + goal + ".");
    if (goal > have) { takeFrom(id, goal - have); paintLines(quoteNow()); return; }
    const row = all("#tray-lines li").find(function (one) { return one.dataset.id === id; });
    const next = row && (row.nextElementSibling || row.previousElementSibling);
    for (let i = goal; i < have; i += 1) {
      tray.pieces.splice(tray.pieces.lastIndexOf(id), 1);
      if (holes[id]) holes[id].pop();
    }
    paintShelf(itemOf(id));
    paintTray();
    if (goal === 0) (next && next.isConnected ? next.querySelector("input") : byId("tray")).focus({ preventScroll: true });
  }

  /* The rows of a sum. The one with the total is big. */
  function sumRows(which, quote, first) {
    const rows = [];
    const row = function (name, cents, look) { rows.push(make("dt", look, name), make("dd", look, cents < 0 ? "\u2212" + money(-cents) : money(cents))); };
    if (quote.discountCents || quote.taxCents || quote.giftCents) row(first, quote.subtotalCents);
    quote.discounts.forEach(function (one) { row(one.kind === "code" ? coupons[which].code.toUpperCase() : one.label, -one.cents); });
    if (quote.taxCents) row("Tax", quote.taxCents);
    if (quote.giftCents) row("Gift card", -quote.giftCents);
    row("Total", quote.dueNowCents, "whole");
    return rows;
  }

  function paintSums(quote) {
    const sums = byId("tray-sums");
    sums.replaceChildren.apply(sums, sumRows("tray", quote, pieces(tray.pieces.length)));
    paintPay();
    const pay = byId("tray-pay");
    if (!pay.dataset.busy) pay.textContent = isOffline() ? "You can’t order while offline" : quote.dueNowCents ? "Continue to payment, " + money(quote.dueNowCents) : "Place the order";
    const deal = quote.discounts.find(function (one) { return one.kind === "deal"; });
    if (coupons.tray.code && deal && !quote.discountCode) byId("tray-code-note").textContent = deal.label + " is the better deal, so we used that.";
  }

  /* When it can be picked up. The answer is only used when the tray is still the same. */
  let timesFor = "";
  let isTooLate = false;

  function paintPay() { if (!isSending) rest(byId("tray-pay"), isTooLate || isOffline()); }

  async function refreshTimes() {
    if (!tray.pieces.length || !stock) return;
    const wanted = lines();
    const print = JSON.stringify(wanted);
    if (print === timesFor) return;
    timesFor = print;
    const answer = await core.pickup({ lines: wanted });
    if (print !== timesFor) return;
    timesFor = answer.ok ? timesFor : "";
    const words = byId("asap-words");
    if (!answer.ok) {
      // Anything else (no answer, or bread that is in this visitor's own unfinished payment) is told when it is sent.
      if (!["closed", "paused", "too_soon", "too_far"].includes(answer.error.code)) return;
      problem("tray", answer.error.code === "closed" ? "It’s too late to order for today. You can still come in until we close, or order a box for another morning." : answer.error.message);
      isTooLate = true;
      paintPay();
      return;
    }
    problem("tray", "");
    isTooLate = false;
    paintPay();
    const first = answer.slots[0];
    const start = first ? first.start : answer.readyAt;
    const away = Math.max(5, Math.floor((start - core.time.now()) / 60000 / 5) * 5);
    words.textContent = "In about " + (away > 60 ? "an hour or more" : away + " minutes") + ", " + core.time.label(start, "time");
    const later = byId("later");
    const rest = answer.slots.slice(1);
    later.replaceChildren.apply(later, rest.map(function (slot) { return new Option(core.time.label(slot.start, "time"), slot.start); }));
    byId("later-row").hidden = !rest.length;
    if (typeof tray.pickup === "number") {
      if (rest.some(function (slot) { return slot.start === tray.pickup; })) later.value = tray.pickup;
      else {
        note(core.time.label(tray.pickup, "time") + " doesn’t work for this tray any more. It’s set to as soon as we can.", "OK");
        tray.pickup = "asap";
        paintPickup();
      }
    }
  }

  function paintPickup() {
    const isLater = tray.pickup !== "asap";
    all("input[name=pickup]").forEach(function (one) { one.checked = (one.value === "later") === isLater; });
    byId("later-field").hidden = !isLater;
  }

  const GIFT_CODE = /^([A-Z2-9]{4}[- ]?){3}[A-Z2-9]{4}$/i;

  /* A code or a gift card in one field. A gift card is known by its sixteen characters. */
  async function applyCoupon(which) {
    const input = byId(which + "-code");
    const words = byId(which + "-code-note");
    const typed = input.value.trim();
    dropCoupon(which);
    words.textContent = "";
    repaint(which);
    if (!typed) return;
    const isGift = GIFT_CODE.test(typed);
    const answer = await bag.working(byId(which + "-use"), function () {
      return isGift ? core.gift.check(typed) : core.quote(Object.assign(request(which), { code: typed }));
    });
    if (!answer || input.value.trim() !== typed) return;
    if (!answer.ok) words.textContent = answer.error.code === "server" ? bag.sentence(answer.error) : answer.error.message;
    else if (!isGift) {
      coupons[which].code = typed;
      if (answer.discountCode) words.textContent = "Your code is used.";
    } else if (!answer.balanceCents) words.textContent = "That gift card has nothing left on it.";
    else {
      Object.assign(coupons[which], { giftCode: typed, balance: answer.balanceCents });
      words.textContent = bag.short(answer.balanceCents) + " on this gift card.";
    }
    repaint(which);
    words.scrollIntoView({ block: "nearest" });
  }

  function clearCoupon(which) {
    dropCoupon(which);
    byId(which + "-code").value = byId(which + "-code-note").textContent = "";
    byId(which + "-coupon").hidden = true;
    byId(which + "-have").hidden = false;
  }

  /* A message on the tray: the empty place, what happened, and one thing to do about it. */
  function note(words, action, press) {
    const node = byId("tray-note");
    const isOver = !wide.matches && !byId("sheet").open;
    node.hidden = !words;
    node.replaceChildren();
    if (!words) return;
    (isOver ? document.body : byId("tray")).append(node);
    if (!isOver) byId("tray").querySelector(".tray-head").after(node);
    node.classList.toggle("over", isOver);
    node.append(make("p", "", words), button("link", action || "Close", function () { note(""); if (press) press(); }));
  }

  function problem(where, words) {
    const node = byId(where + "-problem");
    node.textContent = bag.curl(words);
    node.hidden = !words;
  }

  // ---- the sheet on a phone

  function placeTray() {
    const isWide = wide.matches;
    const sheet = byId("sheet");
    if (isWide && sheet.open) sheet.close();
    byId("side").hidden = !isWide;
    byId("strip").hidden = isWide;
    (isWide ? byId("side") : sheet).append(byId("tray"));
    byId("tray").hidden = false;
    paintTray();
  }

  function openTray() {
    const sheet = byId("sheet");
    if (wide.matches || sheet.open) return;
    landAll();
    note("");
    sheet.showModal();
    paintTray();
    history.pushState({ tray: true }, "");
    sheet.scrollTop = 0;
    byId("tray").focus({ preventScroll: true });
    if (!quiet.matches) sheet.animate([{ transform: "translateY(60%)" }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2, .7, .2, 1)" });
    refreshTimes();
  }

  function closeTray() {
    if (byId("sheet").open) history.back();      // the same way out as the phone's own Back button
  }

  /* The way back closes one thing at a time: a payment first, then the tray. */
  window.addEventListener("popstate", function (event) {
    const state = event.state || {};
    const sheet = byId("sheet");
    if (paying && state.step !== paying.which) return leavePayment();
    if (!sheet.open || (state.tray && mode !== "order")) return;
    sheet.close();
    note("");
    if (mode === "order" && state.tray) history.back();        // past the tray that was paid
    byId("strip").focus({ preventScroll: true });
  });

  /* An order or a payment is in the place of the tray, and the visitor is taking bread again. */
  function toTheTray() {
    if (paying && paying.which === "tray") { history.replaceState(null, ""); leavePayment(); }
    mode = "fill";
  }

  function sendTray(event) {
    event.preventDefault();
    if (byId("tray-pay").getAttribute("aria-disabled") === "true" || isOffline()) return;
    if (!bag.checkFields([
      ["tray-name", hasName, "We write it on the bag. A first name is enough."],
      ["tray-email", isEmail, "We need an email for the receipt, like maria@example.com."]
    ])) return;
    startOrder();
  }

  /* "Last time: 6 conchas, 4 bolillos." Fills the tray with what is still there. */
  function paintAgain() {
    const place = byId("again");
    const last = show === "again" ? { lines: [{ id: "concha-vainilla", qty: 6 }, { id: "bolillo", qty: 4 }, { id: "oreja", qty: 2 }] } : core.recall("lastOrder");
    const known = last && Array.isArray(last.lines) ? last.lines.filter(function (line) { return itemOf(line.id); }) : [];
    if (!known.length || tray.pieces.length || !isOpen()) { place.hidden = true; return; }
    const words = known.map(function (line) { return some(line.qty, itemOf(line.id)); });
    const again = button("link", "Same again", function () {
      const gone = [];
      known.forEach(function (line) {
        const n = Math.min(line.qty, room(line.id));
        if (n < line.qty) gone.push(n ? "There are only " + some(n, itemOf(line.id)) + "." : "The " + itemOf(line.id).many + " are gone, so we left them off.");
        for (let i = 0; i < n; i += 1) tray.pieces.push(line.id);
      });
      place.hidden = true;
      toTheTray();
      paintCase();
      paintTray();
      openTray();
      if (gone.length) note(gone.join(" "));
    });
    if (isBare) again.hidden = true;
    place.replaceChildren(make("p", "", "Last time: " + words.join(", ") + "."), again);
    place.hidden = false;
  }

  // ---------------------------------------------------------------- 6. a box for another morning

  function boxLines() {
    const line = { id: box.id, qty: box.qty };
    if (box.id === "box-dozen" && box.out.length) line.options = box.out.slice();
    return [line];
  }

  function paintCarton() {
    bag.carton(byId("carton"), box.id, { out: box.out, writing: byId("writing").value.trim(), label: box.label });
  }

  function paintBox() {
    const service = serviceOf(box.id);
    const isCake = box.id === "cake-tres-leches";
    const unit = service.qty.label === "cakes" ? "cakes" : "boxes";
    box.qty = Math.max(service.qty.min, Math.min(service.qty.max, box.qty));
    all("input[name=box]").forEach(function (one) {
      const its = serviceOf(one.value);
      one.checked = one.value === box.id;
      one.parentNode.querySelector(".price").textContent = money(its.priceCents);
    });
    byId("leave-out").hidden = box.id !== "box-dozen";
    all("input[name=out]").forEach(function (one) { one.checked = box.out.includes(one.value); });
    byId("writing-field").hidden = !isCake;
    byId("many-label").textContent = "How many " + unit + "?";
    byId("many").value = box.qty;
    rest(byId("fewer"), box.qty <= service.qty.min);
    rest(byId("more"), box.qty >= service.qty.max);
    byId("box-tier").textContent = isCake ? "Two cakes at most."
      : service.tiers ? "Five boxes or more are " + money(service.tiers[service.tiers.length - 1][1]) + " each." : "";
    paintCarton();
    paintBoxSum();
  }

  function paintBoxSum() {
    const quote = quoteFor("box");
    const pay = byId("box-pay"), terms = byId("box-terms"), sums = byId("box-sums");
    if (pay.dataset.busy) return;
    terms.replaceChildren();
    sums.replaceChildren();
    if (!quote.ok) { pay.textContent = "Continue to payment"; return; }
    const words = quote.policy.sentences;
    pay.textContent = quote.dueNowCents ? "Continue to payment, " + core.money(quote.dueNowCents) : "Book it";
    if (quote.discountCents || quote.giftCents) sums.append.apply(sums, sumRows("box", quote, box.qty > 1 ? box.qty + " boxes" : serviceOf(box.id).name));
    if (box.start) {
      const when = core.time.label(box.start, "full");
      terms.append(make("p", "", (box.qty > 1 ? box.qty + " x " : "") + serviceOf(box.id).name + ", " + when + "."));
      [words.now, words.later, words.cancel].filter(Boolean).forEach(function (one) { terms.append(make("p", "", one)); });
    } else terms.append(make("p", "", words.now + " Pick a morning and we’ll show until when you can cancel."));
    byId("box-agree").closest(".tick").hidden = !box.start;
  }

  /* The mornings with room, for the next thirty days, as the weeks they are in. */
  let daysFor = 0;
  async function refreshDays() {
    const turn = daysFor += 1;
    const answer = await core.days({ lines: boxLines(), from: core.time.today(), count: 31 });
    if (turn !== daysFor) return;
    const place = byId("mornings");
    if (!answer.ok) { place.replaceChildren(make("p", "problem", answer.error.message)); return; }
    const days = answer.days.map(function (day) { return show === "full" ? Object.assign({}, day, { open: false, left: 0, reason: day.reason || "full" }) : day; });
    const chosen = days.find(function (day) { return day.date === box.date; });
    const lost = box.date && !(chosen && chosen.open) ? box.date : null;
    if (lost) box.date = box.start = null;
    paintDays(days);
    paintRule(days.find(function (day) { return day.open; }));
    byId("day-note").replaceChildren();
    if (lost) byId("day-note").append(core.time.label(core.time.toMs(lost, 720), "day") + " doesn’t work for this one. Pick another morning.");
    if (!days.some(function (day) { return day.open; })) byId("day-note").replaceChildren("Every morning is full for the next 30 days. Call ", make("span", "phone", core.shop.phoneLabel), " and we’ll see what we can do.");
    if (box.date) refreshHours(); else { byId("times-field").hidden = true; paintBoxSum(); }
  }

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function paintDays(days) {
    const place = byId("mornings");
    const had = document.activeElement && document.activeElement.dataset.date;
    const cal = make("div", "cal");
    const start = core.time.parts(core.time.toMs(days[0].date, 720));
    WEEK.forEach(function (name) { const head = make("abbr", "", name.slice(0, 2)); head.title = name; cal.append(head); });
    for (let i = 0; i < start.dow; i += 1) cal.append(make("span"));
    days.forEach(function (day) {
      const at = core.time.parts(core.time.toMs(day.date, 720));
      const name = WEEK[at.dow] + ", " + MONTHS[at.m - 1] + " " + at.d;
      if (!day.open) {
        const off = make("span", day.reason === "full" ? "is-full" : "", at.d);
        off.title = name + (day.reason === "closed" ? ", closed" : day.reason === "full" ? ", full" : ", too soon");
        cal.append(off);
        return;
      }
      const pick = button("", null, function () {
        box.date = day.date;
        box.start = null;
        byId("day-note").replaceChildren();
        all("button", cal).forEach(function (one) { one.setAttribute("aria-pressed", String(one === pick)); });
        refreshHours(true);
      });
      pick.append(make("i", "", at.d));
      pick.dataset.date = day.date;
      pick.setAttribute("aria-pressed", String(day.date === box.date));
      pick.setAttribute("aria-label", name + (day.left !== null && day.left < 6 ? ", last " + day.left : ""));
      cal.append(pick);
    });
    const last = core.time.parts(core.time.toMs(days[days.length - 1].date, 720));
    place.replaceChildren(make("p", "month", MONTHS[start.m - 1] + (last.m !== start.m ? " and " + MONTHS[last.m - 1] : "")), cal);
    if (had) { const same = cal.querySelector("[data-date='" + had + "']"); if (same) same.focus(); }
  }

  async function refreshHours() {
    const date = box.date;
    const print = JSON.stringify(boxLines()) + date;
    const answer = await core.slots({ lines: boxLines(), date: date });
    if (box.date !== date || JSON.stringify(boxLines()) + date !== print) return;
    const place = byId("times");
    const slots = answer.ok ? answer.slots : [];
    byId("times-field").hidden = false;
    const lost = box.start && !slots.some(function (slot) { return slot.start === box.start; }) ? box.start : null;
    if (lost) {
      box.start = null;
      if (slots.length) problem("box", clock(lost, true) + " doesn’t have room for this. Pick another time.");
    }
    place.replaceChildren.apply(place, slots.map(function (slot) {
      const pick = button("", clock(slot.start), function () {
        box.start = slot.start;
        all("button", place).forEach(function (one) { one.setAttribute("aria-pressed", String(one === pick)); });
        problem("box", "");
        paintBoxSum();
      });
      pick.setAttribute("aria-pressed", String(slot.start === box.start));
      pick.setAttribute("aria-label", core.time.label(slot.start, "time"));
      return pick;
    }));
    if (!slots.length) place.append(make("p", "", answer.ok ? "That morning has just filled up. Pick another one." : answer.error.message));
    paintBoxSum();
  }

  /* "Boxes need 18 hours. For 6:30 tomorrow morning, order by 12:30 today." */
  async function paintRule(day) {
    const service = serviceOf(box.id);
    const hours = core.shop.booking.leadMinutes / 60;
    const line = byId("box-rule");
    const head = (service.leadDays > 1 ? "Cakes need two days. " : "Boxes need " + hours + " hours. ");
    if (!day) { line.textContent = head.trim(); return; }
    const answer = await core.slots({ lines: boxLines(), date: day.date });
    if (!answer.ok || !answer.slots.length || service.id !== box.id) return;
    const start = answer.slots[0].start;
    const by = start - core.shop.booking.leadMinutes * 60000;
    const today = core.time.today(), tomorrow = core.time.addDays(today, 1);
    const at = core.time.parts(start), byDay = core.time.parts(by);
    const which = day.date === tomorrow ? "tomorrow morning" : WEEK[at.dow] + " morning";
    if (service.leadDays > 1) { line.textContent = head + "The first one can be ready " + WEEK[at.dow] + " at " + clock(start) + "."; return; }
    line.textContent = head + "For " + clock(start) + " " + which + ", order by " + clock(by) + " " +
      (byDay.date === today ? "today" : byDay.date === tomorrow ? "tomorrow" : "on " + WEEK[byDay.dow]) + ".";
  }

  function setBox(change) {
    Object.assign(box, change, { label: null });
    const limit = serviceOf(box.id).qty;
    box.qty = Math.max(limit.min, Math.min(limit.max, box.qty));
    problem("box", "");
    paintBox();
    refreshDays();
  }

  function sendBox(event) {
    event.preventDefault();
    problem("box", "");
    if (!box.start) {
      problem("box", box.date ? "Pick a time first." : "Pick a morning first.");
      const next = byId(box.date ? "times" : "mornings").querySelector("button");
      if (next) next.focus();
      return;
    }
    if (!bag.checkFields([
      ["box-name", hasName, "We need a name for the order."],
      ["box-email", isEmail, "We need an email for the receipt, like maria@example.com."]
    ])) return;
    if (!byId("box-agree").checked) { problem("box", "Read when you can cancel, and tick the box."); byId("box-agree").focus(); return; }
    startBooking();
  }

  // ---------------------------------------------------------------- 7. today's bakes, all the bread, hours

  const cellOf = function (minutes) { return Math.floor((minutes - 300) / 30) + 1; };       // the day starts at 5, in half hours

  function paintBakes() {
    const items = core.shop.items.filter(function (item) { return !item.hidden; });
    const times = Array.from(new Set(items.reduce(function (every, item) { return every.concat(item.bakes || []); }, []))).sort();
    const list = byId("bakes");
    list.replaceChildren.apply(list, times.map(function (time, i) {
      const row = make("li"), words = make("div", "words"), pile = make("div", "pile"), names = make("p");
      const out = items.filter(function (item) { return item.bakes.includes(time); });
      const called = Array.from(new Set(out.map(function (item) { return item.bakeName || item.name; })));
      row.style.setProperty("--at", cellOf(minutesOf(time)));
      row.style.setProperty("--to", i + 1 < times.length ? cellOf(minutesOf(times[i + 1])) : 31);
      row.style.setProperty("--wide", Math.ceil(out.length / 2));
      pile.setAttribute("aria-hidden", "true");
      out.forEach(function (item, n) { pile.append(piece(item, n)); });
      called.forEach(function (name, n) { names.append(make("span", "", (n ? lower(name) : name) + (n < called.length - 1 ? "," : "")), " "); });
      words.append(make("h3", "", core.time.label(core.time.toMs(core.time.today(), minutesOf(time)), "time")), names);
      row.append(pile, words);
      return row;
    }));
    paintNow();
  }

  /* The mark for now, between the hours. Not there while the shop is closed. */
  function paintNow() {
    const line = byId("line");
    const old = line.querySelector(".tip");
    if (old) old.remove();
    const now = core.time.parts(core.time.now()).minutes;
    if (!isOpen() || now < 300 || now >= 1200) return;
    const tip = make("span", "tip");
    const part = ((now - 300) % 30) / 30;
    tip.setAttribute("aria-hidden", "true");
    tip.style.setProperty("--at", cellOf(now));
    tip.style.setProperty("--part", part * 100 + "%");
    tip.append(make("b", "", clock(core.time.now())));
    line.append(tip);
  }

  function paintAll() {
    all("#kinds a").forEach(function (row) {
      const item = itemOf(row.dataset.to);
      row.closest("li").hidden = !item || item.hidden === true;
      if (item) paintPrice(row.querySelector(".price"), item);
    });
  }

  function paintHours() {
    const state = core.open();
    const today = core.time.today();
    all("#week tr").forEach(function (row) { row.classList.toggle("today", Number(row.dataset.dow) === weekday()); });
    byId("open-now").textContent = state.label + ".";
    byId("open-now").hidden = false;
    const odd = Object.keys(core.shop.hoursOn || {}).concat(core.shop.closed || []).sort()
      .filter(function (date) { return date >= today && date <= core.time.addDays(today, 21); });
    byId("odd-days").textContent = odd.map(function (date) {
      const ranges = (core.shop.hoursOn || {})[date] || [];
      const name = core.time.label(core.time.toMs(date, 720), "day").replace(/ /g, "\u00a0");
      return name + ": " + (ranges.length ? ranges.map(function (range) {
        return clock(core.time.toMs(date, range[0]), true) + " to " + clock(core.time.toMs(date, range[1]), true);
      }).join(", ") : "closed") + ".";
    }).join(" ");
    byId("demo-open").hidden = state.open || !core.shop.demo;
  }

  // ---------------------------------------------------------------- 8. paying, for the tray and for the box

  const PAID = ["received", "making", "ready", "picked_up"];
  const tries = { tray: {}, box: {} };       // the last request of each: { print, idem, started, until }

  /* The same request keeps its number, so a second press or a way back never makes a second order. */
  function tryFor(which, print) {
    if (tries[which].print !== print) tries[which] = { print: print, idem: core.idem(), before: tries[which].started };
    return tries[which];
  }

  function clientOf(which) { return { name: byId(which + "-name").value.trim(), email: byId(which + "-email").value.trim() }; }

  /* The price once more, from the shop. If it is not the one on the button, nothing is sent and the page says so. */
  async function priceHolds(which) {
    const shown = quoteFor(which);
    const answer = await core.quote(request(which));
    if (!answer.ok) return answer;
    if (shown.ok && answer.dueNowCents === shown.dueNowCents) return { ok: true };
    coupons[which].seen = { print: JSON.stringify(request(which)), quote: answer };
    return { ok: false, error: { code: "conflict", message: "The price changed while you were here. It’s " + money(answer.dueNowCents) + " now. Check it and send it again." } };
  }

  async function startOrder() {
    const asked = request("tray");
    delete asked.kind;
    Object.assign(asked, { pickup: tray.pickup, client: clientOf("tray") });
    const print = JSON.stringify(asked);
    problem("tray", "");
    isSending = true;
    let mine = tryFor("tray", print);
    const answer = await bag.working(byId("tray-pay"), async function () {
      const done = await paidAnyway(mine.started);
      if (done) return done;
      const price = mine.started ? { ok: true } : await priceHolds("tray");
      if (!price.ok) return price;
      const first = await core.order.start(Object.assign({ idem: mine.idem }, asked));
      if (first.ok || first.error.code !== "expired") return first;
      tries.tray = {};                                     // the first try ran out: the same thing, once more
      mine = tryFor("tray", print);
      return core.order.start(Object.assign({ idem: mine.idem }, asked));
    });
    isSending = false;
    if (!answer) return;
    if (!answer.ok) return refuseOrder(answer.error);
    keepContact(asked.client, byId("tray-remember").checked);
    mine.started = answer;
    if (!answer.payment) return orderIsIn(answer.order, answer.token);
    mine.until = answer.order.holdUntil || core.time.now() + core.shop.order.holdMinutes * 60000;
    hold = { lines: asked.lines, until: mine.until };
    openOrderPayment(mine);
  }

  /* Left while the bank was still busy, and it went through after all. */
  async function paidAnyway(started) {
    if (!started || !started.token) return null;
    const now = await core.order.get(started.token);
    return now.ok && PAID.includes(now.order.status) ? { ok: true, order: now.order, payment: null, token: started.token } : null;
  }

  function openOrderPayment(mine) {
    const order = mine.started.order;
    const n = tray.pieces.length;
    mode = "pay";
    history.pushState({ tray: byId("sheet").open, step: "tray" }, "");
    const lead = byId("tray-name").value.trim().split(" ")[0];
    const place = make("div");
    byId("tray-step").replaceChildren(make("p", "step-lead", "For " + lead + ", about " + core.time.label(order.readyAt || order.pickupAt, "time") + ". Your bread is set aside until " + clock(mine.until) + "."), place);
    paintTray();
    const part = bag.pay(place, "order", mine.started, {
      title: "Pay for " + pieces(n), until: mine.until, still: "Your tray is still here", stopped: "Your tray is still here.", back: "Back to your tray",
      onBack: function () { history.back(); },
      onLost: function () { hold = null; tries.tray = {}; follow(); }
    });
    paying = { which: "tray", part: part };
    byId("sheet").scrollTop = byId("side").scrollTop = 0;
    part.promise.then(function (result) {
      if (result && result.ok) orderIsIn(result.order || order, mine.started.token);
    });
  }

  /* The way back out of a payment. What was chosen and typed is all still there. */
  function leavePayment() {
    const was = paying;
    paying = null;
    was.part.destroy();
    byId(was.which + "-step").replaceChildren();
    if (was.which === "tray") {
      mode = "fill";
      paintTray();
      if (wide.matches || byId("sheet").open) byId("tray-pay").focus({ preventScroll: true });
      return paidAnyway(tries.tray.started).then(function (done) { if (done && mode === "fill") orderIsIn(done.order, done.token); });
    }
    showBoxForm(true);
    byId("box-pay").focus({ preventScroll: true });
    byId("box-pay").scrollIntoView({ block: "center" });
  }

  /* It is paid: the tray shows the order, and the page is ready for the next one. */
  function orderIsIn(order, token) {
    paying = null;
    hold = null;
    tries.tray = {};
    core.remember("lastOrder", { lines: order.lines.map(function (line) { return { id: line.id, qty: line.qty }; }) });
    tray.pieces = [];
    tray.pickup = "asap";
    paintPickup();
    clearCoupon("tray");
    byId("again").hidden = true;
    history.replaceState({ tray: byId("sheet").open, step: "order", order: token }, "");
    showOrder(token, false, order);
    follow();
  }

  /* An order in the place of the tray, from its link or right after paying. */
  function showOrder(token, isLinked, order) {
    const place = make("div");
    mode = "order";
    placed = { token: token, number: null, pieces: [], status: "", at: null };
    if (order) learn(order);
    byId("tray-step").replaceChildren(place);
    const letter = bag.letter("Open your order", "#o=" + encodeURIComponent(token));
    if (letter && !isLinked) byId("tray-step").append(letter);
    history.replaceState(Object.assign({}, history.state, { order: token }), "");
    bag.order(place, token, { level: 2, focus: !!order, onOrder: function (row) { learn(row); paintTray(); } });
    paintTray();
    if (isLinked) openTray();
    byId("sheet").scrollTop = byId("side").scrollTop = 0;
  }

  function learn(order) {
    Object.assign(placed, { number: order.number, name: ((order.contact || {}).name || (order.contact || {}).firstName || (order.client || {}).name || placed.name || "").split(" ")[0], pieces: bag.piecesOf(order.lines), status: order.status, at: order.readyAt || order.pickupAt });
  }

  function placedWords() {
    return { ready: "It’s on the shelf by the door", making: "We’re bagging it now", picked_up: "Picked up", cancelled: "Cancelled", expired: "Never paid", pending: "Waiting for the payment" }[placed.status] ||
      (placed.at ? "Ready about " + core.time.label(placed.at, "time") : "One moment");
  }

  /* Every refusal says what happened and what to do, next to the button. What was typed stays. */
  async function refuseOrder(error) {
    const before = tray.pieces.length;
    tries.tray = Object.assign({}, tries.tray, { print: "" });
    if (error.code === "sold_out") {
      await follow();
      if (tray.pieces.length < before) { byId("tray-note").scrollIntoView({ block: "nearest" }); return; }      // the note says what is gone
      const old = tries.tray.before;
      if (old && hold && hold.until > core.time.now()) {
        problem("tray", "Some of this is still set aside for the payment you started.");
        const back = bag.button("link", "Go back to that payment", function () { problem("tray", ""); reopen(old); });
        byId("tray-problem").append(" It’s free again at " + clock(hold.until + 60000) + ". ", back);
        return;
      }
      return problem("tray", error.message);
    }
    if (["too_soon", "slot_taken", "too_far"].includes(error.code)) {
      tray.pickup = "asap";
      paintPickup();
      timesFor = "";
      await refreshTimes();
      return problem("tray", "That pickup time is gone. It’s set to as soon as we can, or pick another one.");
    }
    if (error.code === "closed" || error.code === "paused") {
      problem("tray", error.message);
      isTooLate = true;
      return paintPay();
    }
    if (/^(code|gift)_/.test(error.code)) return refuseCoupon("tray", error);
    if (error.field === "client.email" || error.field === "client.name") {
      const input = byId(error.field === "client.email" ? "tray-email" : "tray-name");
      bag.markField(input, error.message);
      return input.focus();
    }
    if (error.code === "conflict") paintTray();
    problem("tray", bag.sentence(error));
  }

  /* Back to a payment that was left, with the bread it was for. */
  function reopen(started) {
    tray.pieces = bag.piecesOf(started.order.lines);
    tries.tray = { print: "", started: started, until: hold.until };
    paintCase();
    openOrderPayment(tries.tray);
  }

  function refuseCoupon(which, error) {
    dropCoupon(which);
    repaint(which);
    byId(which + "-have").hidden = true;
    byId(which + "-coupon").hidden = false;
    byId(which + "-code-note").textContent = "";
    problem(which, error.code === "gift_empty" ? "There isn’t enough left on that gift card. We took it off, so check the total." : error.message);
    byId(which + "-code").focus();
  }

  // ---- the box

  async function startBooking() {
    const name = byId("box-name").value.trim();
    const asked = request("box");
    delete asked.kind;
    asked.client = clientOf("box");
    asked.answers = { "name-on-box": name };
    if (box.id === "cake-tres-leches" && byId("writing").value.trim()) asked.answers.writing = byId("writing").value.trim();
    asked.agreed = true;
    const mine = tryFor("box", JSON.stringify(asked));
    isSending = true;
    const answer = await bag.working(byId("box-pay"), async function () {
      if (mine.before) await core.manage.cancel(mine.before.token);      // the one that was not paid for makes room for this one
      mine.before = null;
      const price = mine.started ? { ok: true } : await priceHolds("box");
      if (!price.ok) return price;
      return core.book.start(Object.assign({ idem: mine.idem }, asked));
    });
    isSending = false;
    if (!answer) return;
    if (!answer.ok) return refuseBooking(answer.error);
    keepContact(asked.client, byId("box-remember").checked);
    if (!answer.payment) return boxIsBooked(answer.booking, answer.token || (mine.started || {}).token);
    mine.started = answer;
    openBoxPayment(answer);
  }

  function showBoxForm(isShown) {
    byId("box-form").hidden = !isShown;
    byId("box-step").hidden = isShown;
  }

  function openBoxPayment(started) {
    const booking = started.booking;
    const until = core.time.now() + core.shop.booking.holdMinutes * 60000;
    history.pushState({ step: "box" }, "");
    const place = make("div");
    const back = bag.button("link", "Back to the box", function () { history.back(); });
    byId("box-step").replaceChildren(back, make("p", "step-lead", (box.qty > 1 ? box.qty + " x " : "") + serviceOf(box.id).name + ", " + core.time.label(booking.start, "full") + ", for " + byId("box-name").value.trim() + "."), place);
    showBoxForm(false);
    const part = bag.pay(place, "booking", started, {
      title: "Pay for it now", kept: "It’s set aside for you until " + clock(until) + ".", until: until, still: "It’s still set aside", stopped: "", back: "Back to the box",
      onBack: function () { history.back(); },
      onNext: function (slot) { tries.box = {}; history.back(); setBox({ date: core.time.parts(slot.start).date, start: slot.start }); },
      onLost: function () { tries.box = {}; refreshDays(); }
    });
    paying = { which: "box", part: part };
    byId("box-step").scrollIntoView({ behavior: "instant" });
    part.promise.then(function (result) {
      if (result && result.ok) boxIsBooked(result.booking || booking, started.token);
    });
  }

  function boxIsBooked(booking, token) {
    const name = byId("box-name").value.trim() || (booking.contact || {}).firstName || "";
    paying = null;
    tries.box = {};
    history.replaceState(null, "");
    box.label = [name, core.time.label(booking.start, "full")];
    paintCarton();
    clearCoupon("box");
    const place = make("div");
    byId("box-step").replaceChildren(place);
    showBoxForm(false);
    core.parts.done(place, { booking: booking }, { token: token, level: 3, text: {
      title_booking: booking.lines[0].id === "cake-tres-leches" ? "Your cake is booked" : "It’s booked", manage: "Move or cancel it", calendar: "Add to calendar", place: "Pick it up at", ref: "Number", paid: "Paid"
    } });
    whenDrawn(place, ".c-done__links", function () { bag.fixCalendar(place, booking); });
    const letter = token ? bag.letter("Open your booking", "account.html#m=" + encodeURIComponent(token)) : null;
    byId("box-step").append(make("p", "step-lead", "Come in and say your name. It’s behind the register, already paid."));
    if (letter) byId("box-step").append(letter);
    byId("box-step").append(bag.button("link", "Order another box", function () {
      byId("box-agree").checked = false;
      byId("writing").value = "";
      showBoxForm(true);
      byId("box-step").replaceChildren();
      setBox({ id: "box-dozen", qty: 1, out: [], date: null, start: null });
      byId("morning").scrollIntoView();
      byId("box-form").querySelector("input").focus({ preventScroll: true });
    }));
    byId("morning").scrollIntoView({ behavior: "instant" });
  }

  /* The core draws a part a moment later when its file is still on the way. */
  function whenDrawn(place, look, then) {
    if (place.querySelector(look)) return then();
    const watch = new MutationObserver(function () {
      if (!place.querySelector(look)) return;
      watch.disconnect();
      then();
    });
    watch.observe(place, { childList: true, subtree: true });
  }

  async function refuseBooking(error) {
    tries.box = {};
    if (["slot_taken", "closed", "too_soon", "too_far", "sold_out"].includes(error.code)) {
      const lost = box.start;
      box.start = null;
      await refreshDays();
      problem("box", error.code === "slot_taken" ? core.time.label(lost, "full") + " was just taken." + ((error.next || []).length ? " These still have room:" : " Pick another time.") : error.message);
      (error.next || []).slice(0, 3).forEach(function (slot) {
        byId("box-problem").append(bag.button("link", core.time.label(slot.start, "full"), function () { setBox({ date: core.time.parts(slot.start).date, start: slot.start }); byId("box-pay").focus(); }));
      });
      return;
    }
    if (/^(code|gift)_/.test(error.code)) return refuseCoupon("box", error);
    if (error.field === "client.email" || error.field === "client.name" || error.field === "answers.writing") {
      const input = byId({ "client.email": "box-email", "client.name": "box-name" }[error.field] || "writing");
      bag.markField(input, error.message);
      return input.focus();
    }
    if (error.code === "conflict") paintBoxSum();
    problem("box", bag.sentence(error));
  }

  // ---- from elsewhere

  /* Home from the bank's own page. `kept` is what the payment step was told before the visitor left. */
  function afterBank(result) {
    const kept = result.kept || {};
    if (result.ok && result.order) return orderIsIn(result.order, kept.token), openTray();
    if (result.ok && result.booking) return boxIsBooked(result.booking, kept.token);
    if (!result.payment) return note(bag.sentence(result.error || {}));
    const started = { payment: result.payment, token: kept.token, quote: null };
    const part = kept.what === "booking" ? "box" : "tray";
    if (part === "tray") mode = "pay";
    const place = make("div");
    byId(part + "-step").replaceChildren(make("p", "step-lead", result.error.message), place);
    if (part === "box") showBoxForm(false); else { paintTray(); openTray(); }
    paying = { which: part, part: bag.pay(place, kept.what, started, { title: "Payment wasn’t finished", still: "It’s still set aside", back: "Back", onBack: function () { leavePayment(); } }) };
    paying.part.promise.then(function (done) {
      if (!done || !done.ok) return;
      if (part === "box") boxIsBooked(done.booking, kept.token); else orderIsIn(done.order, kept.token);
    });
  }

  /* "Order again" on the account page: the choice waits on this device for this page. */
  function startAgain() {
    const again = core.recall("again");
    if (!again) return;
    core.remember("again", null);
    const line = (again.lines || [])[0] || {};
    if (again.kind === "order") {
      again.lines.forEach(function (one) { for (let i = 0; i < one.qty && room(one.id) > 0 && tray.pieces.length < core.shop.order.maxQty; i += 1) tray.pieces.push(one.id); });
      byId("again").hidden = true;
      paintCase();
      paintTray();
      if (tray.pieces.length) openTray();
      const wanted = again.lines.reduce(function (sum, one) { return sum + one.qty; }, 0);
      if (tray.pieces.length < wanted) note(tray.pieces.length ? "Not everything from last time is in the case right now. This is what there is." : "Nothing from last time is in the case right now.");
    } else if (serviceOf(line.id)) {
      setBox({ id: line.id, qty: line.qty || 1, out: line.options || [], date: null, start: null });
      byId("morning").scrollIntoView();
    }
  }

  // ---------------------------------------------------------------- 9. what the page follows

  function readStock(answer) {
    const next = {};
    core.shop.items.forEach(function (item) {
      const row = answer.stock[item.id] || {};
      const isCounted = typeof row.left === "number" || row.soldOut;
      next[item.id] = { left: isCounted ? row.left || 0 : null, soldOut: row.soldOut === true, nextAt: row.nextAt || null, countedAt: row.countedAt || null };
      if (show === "empty" && isCounted) Object.assign(next[item.id], { left: 0, soldOut: true });
    });
    // What this visitor is paying for right now is out of the count, and still on this visitor's tray.
    if (hold && hold.until > core.time.now()) hold.lines.forEach(function (line) {
      const row = next[line.id];
      if (row && row.left !== null) Object.assign(row, { left: row.left + line.qty, soldOut: false });
    });
    return next;
  }

  /* Four or more at once, around the time it is baked. Bread that comes back from a cancelled order is not news. */
  function isBake(item, before) {
    if ((stock[item.id].left || 0) < (before[item.id].left || 0) + 4) return false;
    const now = core.time.now();
    return (item.bakes || []).some(function (time) { return Math.abs(core.time.toMs(core.time.today(), minutesOf(time)) - now) < 60 * 60000; });
  }

  async function follow() {
    const answer = await core.catalog();
    if (!answer.ok || show === "counting") return;
    const before = stock;
    stock = readStock(answer);
    const landed = [];
    core.shop.items.forEach(function (item) {
      const over = taken(item.id) - (stock[item.id].left === null ? Infinity : stock[item.id].left);
      if (over > 0) dropFrom(item, over);
      if (before && isBake(item, before)) landed.push(item);
    });
    if (landed.length) fresh = landed[0].bakeName || landed[0].name;
    paintCase();
    paintTray();
    if (landed.length) land(landed);
  }

  /* Someone was faster. The tray corrects itself and says so. */
  function dropFrom(item, n) {
    for (let i = 0; i < n; i += 1) tray.pieces.splice(tray.pieces.lastIndexOf(item.id), 1);
    note("Someone took the last " + (n === 1 ? item.one : n === 2 ? "two " + item.many : some(n, item)) + " while you were choosing. We took " + (n === 1 ? "it" : "them") + " off your tray.");
  }

  /* A bake lands: the shelf fills from left to right, once. */
  function land(items) {
    setTimeout(function () { fresh = ""; paintCount(); }, 10 * 60000);
    if (quiet.matches) return;
    items.forEach(function (item) {
      all(".bread .pc", byId("s-" + item.id)).forEach(function (node, i) {
        node.animate([{ opacity: 0, transform: "translateY(-14px)" }, { opacity: 1, transform: "none" }], { duration: 200, delay: i * 25, fill: "backwards", easing: "ease-out" });
      });
    });
  }

  function paintNet() {
    byId("offline").hidden = !isOffline();
    paintCase();
    paintTray();
  }

  function fitText() {
    const isRoomy = parseFloat(getComputedStyle(document.documentElement).fontSize) >= 25;
    document.documentElement.classList.toggle("roomy", isRoomy);
    if (isRoomy) byId("case").after(byId("strip")); else byId("sheet").before(byId("strip"));
  }

  /* Name and email, only for someone who asked to be remembered. */
  function restoreContact() {
    const known = core.recall("contact");
    if (!known) return;
    if (known.name) bag.sack(byId("sack-here"), [known.name.split(" ")[0]]);
    ["tray", "box"].forEach(function (which) {
      byId(which + "-name").value = known.name || "";
      byId(which + "-email").value = known.email || "";
      byId(which + "-remember").checked = true;
    });
  }

  function keepContact(client, isWanted) {
    if (isWanted) core.remember("contact", client, { personal: true });
    else core.remember("contact", null);
  }

  function restore() {
    const saved = core.recall("tray");
    if (!Array.isArray(saved) || !isOpen()) return;
    saved.forEach(function (id) { if (itemOf(id) && room(id) > 0 && tray.pieces.length < core.shop.order.maxQty) tray.pieces.push(id); });
  }

  // first, everything shop.js already knows
  [byId("tray"), byId("morning")].forEach(bag.typeset);
  all(".shelf .left").forEach(function (node) { node.textContent = "counting"; });
  fitText();
  core.shop.items.forEach(paintShelf);
  paintCount();
  paintHours();
  paintBakes();
  paintBox();
  placeTray();
  byId("offline").hidden = !isOffline();
  restoreContact();
  bag.giftBox(byId("gift-here"), 2500, ["Dolores", "$25"]);

  // then, what is in the case
  core.ready().then(async function () {
    const back = await core.pay.resume();                  // home from the bank's own page
    const answer = await core.catalog();
    if (answer.ok && show !== "counting") stock = readStock(answer);
    if (stock) restore();
    paintCase();
    paintTray();
    const linked = /[#&]o=/.test(location.hash) ? core.token("o") : null;
    const known = linked || (history.state || {}).order;
    if (back) afterBank(back);
    else if (known) showOrder(known, !!linked);
    paintAgain();
    startAgain();
    refreshDays();
    refreshTimes();
    if (show === "problem") note("Someone took the last two cuernitos while you were choosing. We took them off your tray.");
  }).catch(function (error) {
    byId("count").textContent = "We couldn’t get today’s count. Call " + bag.phone() + " and we’ll tell you what’s in the case.";
    all(".shelf .left").forEach(function (node) { node.textContent = ""; });
    if (window.console) console.error(error);
  });

  core.on("stock", follow);
  core.on("catalog", function () { paintCase(); paintAll(); paintBox(); paintBakes(); paintHours(); paintTray(); });
  let wasOpen = isOpen();
  function everyMinute() {
    if (document.hidden) return;
    paintCount();
    paintNow();
    timesFor = "";
    if (wide.matches || byId("sheet").open) refreshTimes();
    if (wasOpen === isOpen()) return;
    wasOpen = isOpen();
    if (!wasOpen && !paying) tray.pieces = [];
    paintCase();
    paintTray();
    paintHours();
  }
  setInterval(everyMinute, 60000);
  document.addEventListener("visibilitychange", everyMinute);

  window.addEventListener("online", paintNet);
  window.addEventListener("offline", paintNet);
  window.addEventListener("resize", fitText);
  wide.addEventListener("change", placeTray);
  byId("strip").addEventListener("click", function () {
    if (mode === "order" || (tray.pieces.length && !isOffline())) openTray();
    else byId("case").scrollIntoView();
  });
  byId("tray-close").addEventListener("click", function () {
    if (mode === "pay") history.back();
    else if (wide.matches) { toTheTray(); paintTray(); byId("tray").focus({ preventScroll: true }); }
    else closeTray();
  });
  byId("tray-last").addEventListener("click", function () { mode = "order"; paintTray(); byId("tray").focus({ preventScroll: true }); });
  byId("sheet").addEventListener("cancel", function (event) { event.preventDefault(); closeTray(); });
  byId("sheet").addEventListener("click", function (event) { if (event.target === byId("sheet")) closeTray(); });
  document.querySelector(".skip").addEventListener("click", function (event) {
    event.preventDefault();
    if (wide.matches) byId("tray").focus(); else byId("strip").focus();
  });
  byId("tray-form").addEventListener("submit", sendTray);
  all("input[name=pickup]").forEach(function (one) {
    one.addEventListener("change", function () {
      tray.pickup = one.value === "asap" ? "asap" : Number(byId("later").value);
      paintPickup();
    });
  });
  byId("later").addEventListener("change", function () { tray.pickup = Number(byId("later").value); });
  ["tray", "box"].forEach(function (which) {
    byId(which + "-use").addEventListener("click", function () { applyCoupon(which); });
    byId(which + "-have").addEventListener("click", function () {
      byId(which + "-have").hidden = true;
      byId(which + "-coupon").hidden = false;
      byId(which + "-code").focus();
    });
    byId(which + "-code").addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); applyCoupon(which); } });
  });

  all("input[name=box]").forEach(function (one) { one.addEventListener("change", function () { setBox({ id: one.value, out: [], qty: 1 }); }); });
  all("input[name=out]").forEach(function (one) {
    one.addEventListener("change", function () { setBox({ out: all("input[name=out]:checked").map(function (tick) { return tick.value; }) }); });
  });
  byId("fewer").addEventListener("click", function () { setBox({ qty: box.qty - 1 }); });
  byId("more").addEventListener("click", function () { setBox({ qty: box.qty + 1 }); });
  byId("many").addEventListener("change", function () { setBox({ qty: Math.round(Number(byId("many").value)) || 1 }); });
  byId("writing").addEventListener("input", paintCarton);
  byId("box-agree").addEventListener("change", function () { problem("box", ""); });
  byId("box-form").addEventListener("submit", sendBox);
})();
